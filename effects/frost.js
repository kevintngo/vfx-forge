(() => {
  'use strict';
  const FX = window.FX;
  const { v3 } = FX;
  const TAU = Math.PI * 2;
  const DEG = Math.PI / 180;
  const sq = (x) => x * x;

  const DURATION = 12;
  const T_BURST = 1.5;
  const T_SHATTER = 7.45;
  const T_HEART = 8.0;
  const T_GATHER = 10.75;
  const FROST_EXT = 14;
  const CRACK_EXT = 32;
  const ARR_T0 = 0.5, ARR_SPAN = 10.0;
  const MAX_PLANES = 28;
  const MAX_CLUS = 16;
  const AMB_NIGHT = [0.014, 0.03, 0.06];
  const MOON = v3.norm([-0.94, 0.33, 0.08]);
  const MOON_COL = [0.32, 0.46, 0.59];
  const SQUALL = { t0: 10.25, v: 9.6, x0: -7.0 };
  const squallX = (t) => SQUALL.x0 + SQUALL.v * (t - SQUALL.t0);
  const buried = (x, seed, t) => {
    const hit = Math.min(11.66, SQUALL.t0 + (x - SQUALL.x0) / SQUALL.v + 0.1 + 0.08 * seed);
    return { dust: FX.smoothstep(hit - 0.14, hit + 0.06, t), sink: FX.smoothstep(hit, hit + 0.3, t) };
  };

  const ARMS = [
    [[0, 0], [-0.55, 0.16], [-1.42, 0.64], [-1.98, 0.68], [-2.62, 1.1], [-3.12, 1.04], [-3.72, 1.38], [-4.75, 2.1]],
    [[0, 0], [0.48, -0.46], [1.4, -0.95], [1.82, -1.44], [2.52, -1.76], [3.06, -2.36], [3.8, -2.64], [4.75, -3.55]],
    [[0, 0], [0.6, 0.1], [1.22, 0.52], [1.9, 0.76], [2.44, 1.18], [3.05, 1.2], [3.85, 1.7]],
  ];
  const BACK_CRACK = [[0, 0], [-0.22, -0.58], [-0.55, -1.25], [-1.08, -1.6]];
  const SATELLITES = [
    [-1.42, 0.64, 0.74, 0.095, 5], [-2.62, 1.1, 1.42, 0.155, 6], [-3.72, 1.38, 0.46, 0.07, 3],
    [1.4, -0.95, 0.58, 0.08, 4], [2.52, -1.76, 1.62, 0.165, 6], [3.8, -2.64, 0.7, 0.09, 4],
    [1.9, 0.76, 0.86, 0.105, 4], [3.05, 1.2, 0.34, 0.055, 3],
    [-0.55, -1.25, 0.36, 0.055, 3],
  ];
  const SECOND = [
    { x: -3.6, z: -0.95, t: 3.3, h: 1.22, r: 0.135, kids: 6, start: 1.95, path: [[-1.42, 0.64], [-2.05, -0.02], [-2.85, -0.4], [-3.6, -0.95]] },
    { x: 1.45, z: -3.2, t: 4.6, h: 1.65, r: 0.17, kids: 6, start: 2.2, path: [[1.4, -0.95], [1.02, -1.62], [1.52, -2.34], [1.45, -3.2]] },
    { x: 3.45, z: 0.12, t: 5.5, h: 1.12, r: 0.125, kids: 5, start: 2.5, path: [[1.9, 0.76], [2.36, 0.3], [2.92, 0.42], [3.45, 0.12]] },
  ];
  const SURGES = [
    [0.44, 0.32, 0.45, 0.9, 0.56, 0.19, 2.3, 0, 4.0],
    [-0.46, 0.24, -0.4, -0.92, 0.62, 0.175, 1.6, 7, 5.95],
  ];
  const TUFTS = [[-4.4, 1.9], [-3.05, 1.92], [-1.98, 1.42], [-3.12, 0.2], [4.5, -3.3], [2.98, -1.06],
    [0.62, -2.18], [3.62, 1.82], [1.02, 1.02], [-1.0, -1.72], [-1.08, 0.92]];

  const seedGrow = (t) => (t >= T_GATHER ? 0.25 * FX.smoothstep(T_GATHER, DURATION - 0.45, t)
    : t < T_BURST ? 0.25 + 0.75 * FX.smoothstep(0, 1.15, t) : 0);
  const seedPos = (t) => {
    const x = t < T_BURST ? FX.sat((t - (T_BURST - 0.205)) / 0.19) : 0;
    return [0, FX.lerp(0.74 + 0.035 * Math.sin(t * Math.PI), 0.1, x * x * x), 0];
  };
  const dissolve = (t) => (t < T_BURST ? 0 : FX.smoothstep(9.6, 11.75, t));
  const shatterFlash = (t) => {
    const u = t - (T_HEART - 0.05);
    return u < 0 ? 0 : FX.smoothstep(0, 0.045, u) * Math.exp(-u * 6.0);
  };

  const gathered = (t) => (t >= T_GATHER ? FX.smoothstep(T_GATHER + 0.2, DURATION - 0.3, t) : 1 - FX.smoothstep(0, 0.7, t));

  const coreLight = (t) => {
    if (t < T_BURST || t >= T_GATHER) {
      const g = seedGrow(t), k = FX.smoothstep(0.25, 1.0, g);
      const flick = 1 + 0.1 * Math.sin((t * TAU * 37) / DURATION) * Math.sin((t * TAU * 101) / DURATION);
      const c = (0.6 * g + 2.0 * k * k) * flick;
      return { p: seedPos(t), c: [0.45 * c, 0.82 * c, 1.0 * c] };
    }
    const u = t - T_BURST;
    const flash = 22 * Math.exp(-u * 34.0) + 4.2 * Math.exp(-u * 7.5);
    const hold = (1.7 * Math.exp(-u * 1.0) + 0.14) * (1 - FX.smoothstep(T_HEART - 0.1, T_HEART + 0.4, t));
    const wob = 1 + 0.12 * Math.sin(t * 2.3) * FX.smoothstep(3, 4, t);
    const s = 1.1 * shatterFlash(t);
    const hot = Math.exp(-u * 14.0);
    const y = FX.lerp(0.22 + 0.68 * FX.smoothstep(0.05, 0.6, u), 0.15, FX.smoothstep(T_HEART - 0.1, T_HEART + 0.2, t));
    return { p: [0, y, 0], c: [(flash * (0.42 + 0.35 * hot) + 0.36 * hold + 0.4 * s) * wob, (0.78 * (flash + hold) + 0.85 * s) * wob, (1.0 * (flash + hold) + 1.0 * s) * wob] };
  };

  const plane = (n, p) => {
    const u = v3.norm(n);
    return [u[0], u[1], u[2], v3.dot(u, p)];
  };

  function polytope(planes) {
    const verts = [];
    const n = planes.length;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++)
        for (let k = j + 1; k < n; k++) {
          const a = planes[i], b = planes[j], c = planes[k];
          const bc = v3.cross(b, c), det = v3.dot(a, bc);
          if (Math.abs(det) < 1e-7) continue;
          const ca = v3.cross(c, a), ab = v3.cross(a, b);
          const p = [0, 1, 2].map((m) => (a[3] * bc[m] + b[3] * ca[m] + c[3] * ab[m]) / det);
          if (!planes.every((pl) => v3.dot(pl, p) <= pl[3] + 1e-6)) continue;
          if (!verts.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 1e-5)) verts.push(p);
        }
    const faces = [], used = [];
    for (const pl of planes) {
      const on = [];
      verts.forEach((p, i) => { if (Math.abs(v3.dot(pl, p) - pl[3]) < 1e-5) on.push(i); });
      if (on.length < 3) continue;
      const c = [0, 0, 0];
      for (const i of on) for (let m = 0; m < 3; m++) c[m] += verts[i][m] / on.length;
      const u = v3.norm(v3.sub(verts[on[0]], c)), w = v3.cross([pl[0], pl[1], pl[2]], u);
      const ang = (i) => { const d = v3.sub(verts[i], c); return Math.atan2(v3.dot(d, w), v3.dot(d, u)); };
      on.sort((i, j) => ang(i) - ang(j));
      faces.push(on);
      used.push(pl);
    }
    return { geo: FX.geom.flatten(verts, faces), planes: used.slice(0, MAX_PLANES) };
  }

  function crystalPlanes(rnd, { sides, H, kind, theta, slant, phi, flat }) {
    const P = [[0, -1, 0, 0.45]];
    const a0 = rnd() * TAU;
    const ang = [], rad = [];
    for (let i = 0; i < sides; i++) {
      ang.push(a0 + ((i + (rnd() - 0.5) * 0.5) / sides) * TAU);
      rad.push(0.78 + rnd() * 0.36);
    }
    const taper = 0.026 + rnd() * 0.034;
    for (let i = 0; i < sides; i++) {
      const c = Math.cos(ang[i]), s = Math.sin(ang[i]);
      P.push(plane([c, taper, s], [c * rad[i], 0, s * rad[i]]));
    }
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      let d = ang[j] - ang[i];
      if (d < 0) d += TAU;
      const m = ang[i] + d / 2;
      const corner = (rad[i] + rad[j]) / 2 / Math.cos(d / 2);
      const k = corner * (0.905 + rnd() * 0.05);
      P.push(plane([Math.cos(m), taper + (rnd() - 0.5) * 0.04, Math.sin(m)], [Math.cos(m) * k, 0, Math.sin(m) * k]));
    }
    if (kind === 'point') {
      const tip = [(rnd() - 0.5) * 0.5, H, (rnd() - 0.5) * 0.5];
      for (let i = 0; i < sides; i++) {
        const th = theta + (rnd() - 0.5) * 0.2;
        const am = ang[i] + (rnd() - 0.5) * 0.25;
        P.push(plane([Math.cos(am) * Math.sin(th), Math.cos(th), Math.sin(am) * Math.sin(th)],
          [tip[0], tip[1] - (rnd() < 0.45 ? rnd() * 0.3 : 0), tip[2]]));
      }
    } else if (kind === 'broken') {
      if (slant) {
        P.push(plane([Math.cos(phi) * slant, 1, Math.sin(phi) * slant], [0, H - 0.45, 0]));
        const am = phi + Math.PI + (rnd() - 0.5) * 0.6;
        P.push(plane([Math.cos(am) * 0.8, 0.6, Math.sin(am) * 0.8], [Math.cos(am) * 0.72, H - 0.5 + slant * 0.62, Math.sin(am) * 0.72]));
      } else {
        P.push(plane([(rnd() - 0.5) * 0.7, 1, (rnd() - 0.5) * 0.7], [0, H, 0]));
        for (let i = 0; i < 3; i++) {
          const am = rnd() * TAU;
          P.push(plane([Math.cos(am) * 0.75, 0.66, Math.sin(am) * 0.75], [Math.cos(am) * 0.55, H - 0.25 - rnd() * 0.35, Math.sin(am) * 0.55]));
        }
      }
    } else {
      P.push(plane([0.5, 0.75, (rnd() - 0.5) * 0.5], [0, H * 0.72, 0]));
      for (let i = 0; i < 7; i++) {
        const am = ((i + rnd() * 0.8) / 7) * TAU, tilt = 0.45 + rnd() * 0.6;
        P.push(plane([Math.cos(am) * Math.sin(tilt), Math.cos(tilt), Math.sin(am) * Math.sin(tilt)],
          [Math.cos(am) * 0.5, H * (0.35 + rnd() * 0.75), Math.sin(am) * 0.5]));
      }
    }
    if (flat) for (const p of P) {
      const nz = p[2] / flat, l = Math.hypot(p[0], p[1], nz);
      p[0] /= l; p[1] /= l; p[2] = nz / l; p[3] /= l;
    }
    return P;
  }

  function shardPlanes(rnd, flat) {
    const P = [];
    const k = 5 + Math.floor(rnd() * 2);
    for (let i = 0; i < k; i++) {
      const a = ((i + rnd() * 0.7) / k) * TAU;
      const r = (0.45 + rnd() * 0.55) * (1 - flat * sq(Math.sin(a)));
      P.push(plane([Math.cos(a), (rnd() - 0.5) * 0.7, Math.sin(a)], [Math.cos(a) * r, 0, Math.sin(a) * r]));
    }
    for (const s of [1, -1])
      for (let j = 0; j < 3; j++) {
        const a = (j + rnd() * 0.9) * (TAU / 3);
        P.push(plane([Math.cos(a) * (0.35 + rnd() * 0.8), s * 0.7, Math.sin(a) * (0.35 + rnd() * 0.8)], [0, s * (0.75 + rnd() * 1.1), 0]));
      }
    return P;
  }

  const CUTS = [
    { at: [0.2, 0.42, 0.64, 0.85], split: [] },
    { at: [0.22, 0.43, 0.64, 0.84], split: [] },
    { at: [0.25, 0.46, 0.69], split: [] },
    { at: [0.17, 0.35, 0.53, 0.71, 0.87], split: [] },
    null,
    { at: [0.16, 0.31, 0.46, 0.61, 0.79], split: [] },
    { at: [0.2, 0.39, 0.6], split: [] },
    { at: [0.22, 0.44, 0.66, 0.86], split: [] },
  ];
  const HALF_CUT = { at: [0.4], split: [] };

  const cutLevels = (rnd, H, at) => at.map((f) => [f * H, 0.3 + rnd() * 0.45, rnd() * TAU, 0.16 + rnd() * 0.12, rnd() * TAU, 0.035 + rnd() * 0.03, rnd() * TAU]);
  const levelAt = (L, th) => L[0] + L[1] * Math.cos(th - L[2]) + L[3] * Math.cos(3 * th - L[4]) + L[5] * Math.cos(7 * th - L[6]);

  const soup = () => {
    const pos = [], nor = [];
    return {
      pos, nor,
      tri(a, b, c, out, broken) {
        let n = v3.cross(v3.sub(b, a), v3.sub(c, a));
        const l = v3.len(n);
        if (l < 1e-9) return;
        n = v3.scale(n, 1 / l);
        if (v3.dot(n, out) < 0) { const s = b; b = c; c = s; n = v3.scale(n, -1); }
        const k = broken === true ? 2 : broken || 1;
        for (const p of [a, b, c]) { pos.push(p[0], p[1], p[2]); nor.push(n[0] * k, n[1] * k, n[2] * k); }
      },
      geo(off = [0, 0, 0]) {
        const P = new Float32Array(pos.length);
        for (let i = 0; i < pos.length; i += 3) { P[i] = pos[i] - off[0]; P[i + 1] = pos[i + 1] - off[1]; P[i + 2] = pos[i + 2] - off[2]; }
        const indices = new Uint32Array(pos.length / 3);
        for (let i = 0; i < indices.length; i++) indices[i] = i;
        return { positions: P, normals: new Float32Array(nor), indices };
      },
      centroid() {
        const c = [0, 0, 0], n = pos.length / 3 || 1;
        for (let i = 0; i < pos.length; i += 3) { c[0] += pos[i]; c[1] += pos[i + 1]; c[2] += pos[i + 2]; }
        return v3.scale(c, 1 / n);
      },
    };
  };

  const extremes = (pos, off) => {
    const dirs = [];
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) dirs.push(v3.norm([x, y, z]));
    const out = [];
    for (const d of dirs) {
      let best = -1e9, at = null;
      for (let i = 0; i < pos.length; i += 3) {
        const s = pos[i] * d[0] + pos[i + 1] * d[1] + pos[i + 2] * d[2];
        if (s > best) { best = s; at = [pos[i] - off[0], pos[i + 1] - off[1], pos[i + 2] - off[2]]; }
      }
      if (at && !out.some((q) => Math.hypot(q[0] - at[0], q[1] - at[1], q[2] - at[2]) < 0.04)) out.push(at);
    }
    return out;
  };

  function spearGeometry(seed, P, v) {
    const rnd = FX.rng(seed);
    const { sides, H, kind } = v;
    const point = kind === 'point';
    const body = point ? P.slice(1) : P.slice(1, 1 + 2 * sides);
    let apex = [0, H, 0];
    if (point) {
      const g = polytope(P).geo.positions;
      let top = -1;
      for (let i = 0; i < g.length; i += 3) if (g[i + 1] > top) { top = g[i + 1]; apex = [g[i], g[i + 1], g[i + 2]]; }
    }
    const bend = [(rnd() - 0.5) * 0.22, (rnd() - 0.5) * 0.22];
    const centre = (h) => {
      const k = point ? FX.smoothstep(apex[1] - 1.7, apex[1], h) : 0;
      return [apex[0] * k, h, apex[2] * k];
    };
    const radial = (th, h) => {
      const c = centre(h), cs = Math.cos(th), sn = Math.sin(th);
      let r = 3, face = 0;
      for (let i = 0; i < body.length; i++) {
        const p = body[i], den = p[0] * cs + p[2] * sn;
        if (den <= 1e-4) continue;
        const d = (p[3] - p[0] * c[0] - p[1] * c[1] - p[2] * c[2]) / den;
        if (d < r) { r = d; face = i; }
      }
      return [Math.max(r, 0), face];
    };

    const corners = [];
    let was = radial(0, H * 0.35)[1];
    for (let i = 1; i <= 720; i++) {
      const th = (i / 720) * TAU, f = radial(th, H * 0.35)[1];
      if (f !== was) { corners.push(th - TAU / 1440); was = f; }
    }
    const angles = [], flank = [];
    for (let i = 0; i < corners.length; i++) {
      const a = corners[i], b = corners[(i + 1) % corners.length];
      const d = ((b - a) % TAU + TAU) % TAU;
      angles.push(a + 0.02);
      const extra = d > 0.5 ? 2 : d > 0.22 ? 1 : 0;
      for (let k = 1; k <= extra; k++) angles.push(a + (d * k) / (extra + 1) + (rnd() - 0.5) * 0.08);
      if (d > 0.08) { flank.push(angles.length); angles.push(a + d - 0.02); }
    }
    const n = angles.length;
    const faceOf = angles.map((a) => radial(a, H * 0.35)[1]);

    const steps = new Map();
    for (const f of new Set(faceOf)) if (rnd() < 0.55) steps.set(f, { h: H * (0.18 + rnd() * 0.55), k: 0.9 + rnd() * 0.06 });
    const top = point ? apex[1] : H;
    const rings = [-0.45, 0.02];
    for (let h = Math.max(H / 17, 0.22); h < top - (point ? 1.7 : 0.3); h += Math.max(H / 17, 0.22) * (0.75 + rnd() * 0.5)) rings.push(h);
    for (const s of steps.values()) rings.push(s.h - 0.03, s.h + 0.03);
    if (point) for (let i = 0; i <= 5; i++) rings.push(top - 1.7 + (1.7 * i) / 6);
    else rings.push(top - 0.3);
    rings.sort((a, b) => a - b);
    for (let i = rings.length - 1; i > 0; i--) if (rings[i] - rings[i - 1] < 0.05) rings.splice(i, 1);

    const bites = [];
    for (let i = 0; i < 12 + sides * 2; i++) {
      const col = rnd() < 0.7 ? Math.floor(rnd() * corners.length) : -1;
      bites.push({ th: col >= 0 ? corners[col] + (rnd() - 0.5) * 0.12 : rnd() * TAU, h: rnd() * top * 0.95, r: 0.16 + rnd() * rnd() * 0.5, d: 0.028 + rnd() * rnd() * 0.12 });
    }
    const flute = angles.map(() => 1 + (rnd() - 0.5) * 0.06);
    const twin = angles.map(() => -1);
    for (const k of flank) { const m = (k + 1) % n; twin[k] = twin[m] = k; flute[m] = flute[k]; }
    const wob = (k, h) => { const x = Math.sin(k * 12.9898 + h * 78.233) * 43758.5453; return x - Math.floor(x) - 0.5; };
    const spikes = angles.map(() => (rnd() - 0.55) * 0.55);
    for (let k = 0; k < 2; k++) { const j = Math.floor(rnd() * n); spikes[j] += 0.55 + rnd() * 0.9; spikes[(j + 1) % n] += 0.2 + rnd() * 0.3; }
    const turn = rnd() * TAU, tilt = v.slant ? v.phi + Math.PI : turn;
    const capH = angles.map((a, j) => (point ? top : H - 0.45 + (v.slant || 0.3) * Math.cos(a - tilt) + spikes[j] * (v.slant ? 0.3 : 1)));

    const surface = (j, h) => {
      const th = angles[j];
      let r = radial(th, Math.min(h, point ? top - 0.002 : H))[0];
      const s = steps.get(faceOf[j]);
      if (s && h > s.h) r *= s.k;
      const u = rnd() - 0.5;
      r *= flute[j] * (1 + (twin[j] < 0 ? u : wob(twin[j], h)) * 0.03);
      for (const b of bites) {
        let da = Math.abs(((th - b.th) % TAU + TAU) % TAU);
        if (da > Math.PI) da = TAU - da;
        const d = Math.hypot(da * 0.9, h - b.h) / b.r;
        if (d < 1) r *= 1 - b.d * (1 - d * d);
      }
      if (!point) r *= 1 - 0.18 * FX.smoothstep(H - 0.9, H + 0.6, h);
      const c = centre(Math.min(h, top)), k = sq(FX.sat(h / H));
      return [c[0] + Math.cos(th) * r + bend[0] * k, h, c[2] + Math.sin(th) * r + bend[1] * k];
    };
    const cols = angles.map((_, j) => {
      const list = rings.filter((h) => h < capH[j] - 0.04).map((h) => ({ h, p: surface(j, h) }));
      list.push({ h: capH[j], p: point ? [apex[0] + bend[0], apex[1], apex[2] + bend[1]] : surface(j, capH[j]) });
      return list;
    });
    const at = (j, h) => {
      const c = cols[j];
      if (h <= c[0].h) return c[0].p;
      for (let i = 1; i < c.length; i++) if (h <= c[i].h) return v3.lerp(c[i - 1].p, c[i].p, (h - c[i - 1].h) / Math.max(c[i].h - c[i - 1].h, 1e-5));
      return c[c.length - 1].p;
    };
    const slice = (j, lo, hi) => {
      const out = [{ h: lo, p: at(j, lo) }];
      for (const e of cols[j]) if (e.h > lo + 1e-3 && e.h < hi - 1e-3) out.push(e);
      out.push({ h: hi, p: at(j, hi) });
      return out;
    };
    const zip = (S, A, B, th) => {
      let i = 0, k = 0;
      const out = [Math.cos(th), point ? 0.15 : 0.05, Math.sin(th)];
      while (i < A.length - 1 || k < B.length - 1) {
        if (k >= B.length - 1 || (i < A.length - 1 && A[i + 1].h <= B[k + 1].h)) { S.tri(A[i].p, B[k].p, A[i + 1].p, out); i++; }
        else { S.tri(A[i].p, B[k].p, B[k + 1].p, out); k++; }
      }
    };
    const midAngle = (j) => angles[j] + (((angles[(j + 1) % n] - angles[j]) % TAU + TAU) % TAU) / 2;
    let caps = 0;
    const capRing = (hAt, depth, tight) => {
      const q = angles.map((_, j) => at(j, hAt(j)));
      const mean = q.reduce((s, p) => s + p[1], 0) / n;
      const c0 = centre(Math.min(mean, top)), c = [c0[0], mean + depth, c0[2]];
      let sx = 0, sz = 0, rr = 1e-6;
      for (const p of q) { const dx = p[0] - c[0], dz = p[2] - c[2]; sx += (p[1] - mean) * dx; sz += (p[1] - mean) * dz; rr += dx * dx + dz * dz; }
      const gx = FX.clamp((2 * sx) / rr, -0.7, 0.7), gz = FX.clamp((2 * sz) / rr, -0.7, 0.7);
      const off = FX.rng(seed + 7919 * ++caps), start = q[Math.floor(off() * n) % n], lean = 0.4 + off() * 0.25;
      const dx0 = (start[0] - c[0]) * lean, dz0 = (start[2] - c[2]) * lean;
      c[0] += dx0; c[2] += dz0; c[1] += gx * dx0 + gz * dz0;
      let ledge = 0;
      const m = q.map((p) => {
        const w = v3.lerp(p, c, tight ? 0.07 + rnd() * 0.22 : 0.12 + rnd() * 0.6);
        const u = rnd();
        if (u < 0.34) ledge = (u / 0.34 - 0.5) * (tight ? 0.05 : 0.34);
        return [w[0], c[1] + gx * (w[0] - c[0]) + gz * (w[2] - c[2]) + ledge, w[2]];
      });
      return { q, m, c: tight ? c : [c[0], c[1] + (m[0][1] - m[Math.floor(n / 2)][1]) * 0.3, c[2]] };
    };
    const capInto = (S, ring, from, count, out) => {
      for (let i = 0; i < count; i++) {
        const j = (from + i) % n, k = (j + 1) % n;
        S.tri(ring.q[j], ring.q[k], ring.m[k], out, 3);
        S.tri(ring.q[j], ring.m[k], ring.m[j], out, 3);
        S.tri(ring.m[j], ring.m[k], ring.c, out, 3);
      }
    };
    const tip = point ? null : capRing((j) => capH[j], -0.35);
    const endH = (j) => (point ? capH[j] : Math.min(capH[j], H - 0.45 + (v.slant || 0.3) * Math.cos(angles[j] - tilt) + 0.4));

    const whole = soup();
    for (let j = 0; j < n; j++) zip(whole, cols[j], cols[(j + 1) % n], midAngle(j));
    if (tip) capInto(whole, tip, 0, n, [0, 1, 0]);

    const chunk = (spec) => {
      const levels = cutLevels(rnd, H, spec.at);
      const K = levels.length;
      const tl = levels[K - 1];
      tl[1] = 0.25 + 0.4 * tl[1]; tl[3] *= 0.3; tl[5] *= 0.5;
      const lv = levels.map(() => new Array(n));
      for (let j = 0; j < n; j++) {
        let below = -0.3;
        for (let k = 0; k < K; k++) {
          lv[k][j] = FX.clamp(levelAt(levels[k], angles[j]), below + 0.2, capH[j] - 0.25 * (K - k));
          below = lv[k][j];
        }
      }
      const jag = FX.rng(seed * 31 + 7), torn = levels.map(() => jag() * TAU);
      for (let j = 0; j < n; j++) {
        let below = -0.3;
        for (let k = 0; k < K; k++) {
          let up = jag() < 0.55 ? 0.07 + jag() * jag() * 0.34 : 0;
          up *= FX.smoothstep(0.4, 0.9, Math.cos(angles[j] - torn[k]));
          if (k === K - 1) up *= 0.3;
          lv[k][j] = Math.max(Math.min(lv[k][j] + up, capH[j] - 0.22 * (K - k)), below + 0.1);
          below = lv[k][j];
        }
      }
      const cutsAt = lv.map((h) => capRing((j) => h[j], (rnd() - 0.5) * 0.15, true));
      const splits = levels.map(() => null);
      splits.push(null);
      const topH = (j) => Math.max(endH(j), lv[K - 1][j] + 0.12);
      const end = point ? null : capRing(topH, -0.35);
      for (const b of spec.split) { const s0 = Math.floor(rnd() * n); splits[b] = [s0, (s0 + Math.floor(n / 2) + Math.floor(rnd() * 3) - 1) % n]; }
      const out = [];
      for (let b = 0; b <= K; b++) {
        const lo = (j) => (b === 0 ? -0.45 : lv[b - 1][j]), hi = (j) => (b === K ? (point ? capH[j] : topH(j)) : lv[b][j]);
        const sectors = splits[b] ? [[splits[b][0], splits[b][1]], [splits[b][1], splits[b][0]]] : [null];
        for (const sec of sectors) {
          const S = soup();
          const from = sec ? sec[0] : 0, count = sec ? ((sec[1] - sec[0]) % n + n) % n : n;
          for (let i = 0; i < count; i++) {
            const j = (from + i) % n, k = (j + 1) % n;
            zip(S, slice(j, lo(j), hi(j)), slice(k, lo(k), hi(k)), midAngle(j));
          }
          if (b > 0) capInto(S, cutsAt[b - 1], from, count, [0, -1, 0]);
          if (b < K) capInto(S, cutsAt[b], from, count, [0, 1, 0]);
          else if (end) capInto(S, end, from, count, [0, 1, 0]);
          if (sec) {
            for (const [j, way] of [[sec[0], -1], [sec[1], 1]]) {
              const side = slice(j, lo(j), hi(j)), th = angles[j];
              const face = [-Math.sin(th) * way, 0, Math.cos(th) * way];
              const axis = side.map((e) => centre(Math.min(e.p[1], top)));
              const core = [];
              const mid = side.map((e, i) => {
                const w = v3.lerp(axis[i], e.p, 0.5), j2 = (rnd() - 0.5) * 0.24;
                core.push([axis[i][0] - face[0] * j2 * 0.6, axis[i][1], axis[i][2] - face[2] * j2 * 0.6]);
                return [w[0] + face[0] * j2, w[1] + (rnd() - 0.5) * 0.12, w[2] + face[2] * j2];
              });
              for (let i = 0; i + 1 < side.length; i++) {
                S.tri(side[i].p, side[i + 1].p, mid[i + 1], face, true);
                S.tri(side[i].p, mid[i + 1], mid[i], face, true);
                S.tri(mid[i], mid[i + 1], core[i + 1], face, true);
                S.tri(mid[i], core[i + 1], core[i], face, true);
              }
            }
          }
          if (!S.pos.length) continue;
          const c = S.centroid();
          let tall = 0;
          for (let i = 0; i < count; i++) { const j = (from + i) % n; tall += hi(j) - Math.max(lo(j), 0); }
          out.push({ geo: S.geo(c), centroid: c, support: extremes(S.pos, c), band: b, rooted: b === 0, hf: FX.sat(c[1] / H), share: Math.max(tall / (n * H), 0.02) });
        }
      }
      const uA = new Float32Array(24), uB = new Float32Array(24), uS = new Float32Array(24);
      levels.forEach((L, k) => { uA.set([L[0], L[1], L[2], L[3]], k * 4); uB.set([L[4], L[5], L[6], 0], k * 4); });
      let ns = 0;
      splits.forEach((s, b) => {
        if (!s || ns >= 6) return;
        for (const j of s) if (ns < 6) uS.set([angles[j], b === 0 ? -0.45 : levels[b - 1][0], b === K ? H : levels[b][0], 1], ns++ * 4);
      });
      return { chunks: out, uCutA: uA, uCutB: uB, uCuts: K, uSplit: uS };
    };

    return { geo: whole.geo(), chunk };
  }

  function slabGeometry(seed) {
    const rnd = FX.rng(seed);
    const corners = 4 + Math.floor(rnd() * 3), turn = rnd() * TAU;
    const C = Array.from({ length: corners }, (_, k) => {
      const a = turn + ((k + (rnd() - 0.5) * 0.7) / corners) * TAU, r = 0.52 + rnd() * 0.8;
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
    const outline = [];
    for (let k = 0; k < corners; k++) {
      const [ax, az] = C[k], [bx, bz] = C[(k + 1) % corners];
      outline.push(C[k]);
      for (const f of [0.34 + rnd() * 0.12, 0.62 + rnd() * 0.14]) {
        const nick = (rnd() - 0.5) * 0.17, L = Math.hypot(bx - ax, bz - az) || 1;
        outline.push([ax + (bx - ax) * f + ((bz - az) / L) * nick, az + (bz - az) * f - ((bx - ax) / L) * nick]);
      }
    }
    const n = outline.length;
    const top = [], mid = [], bot = [];
    const tx = (rnd() - 0.5) * 0.24, tz = (rnd() - 0.5) * 0.24;
    const up = (x, z) => [x, Math.max(0.19 + tx * x + tz * z, 0.09), z];
    const i0 = Math.floor(rnd() * n), span = Math.round(n * (0.35 + rnd() * 0.25)), i1 = (i0 + span) % n;
    const drop = 0.1 + rnd() * 0.06, low = (i) => (i - i0 + n) % n < span;
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(outline[i][1], outline[i][0]), r = Math.hypot(outline[i][0], outline[i][1]);
      top.push(up(Math.cos(a) * r, Math.sin(a) * r));
      const rm = r * (0.78 + rnd() * 0.42);
      mid.push([Math.cos(a + 0.12) * rm, (rnd() - 0.5) * 0.17 - (low(i) ? drop * 0.5 : 0), Math.sin(a + 0.12) * rm]);
      const rb = r * (0.5 + rnd() * 0.5);
      bot.push([Math.cos(a - 0.1) * rb, -0.17 + (rnd() - 0.5) * 0.09, Math.sin(a - 0.1) * rb]);
    }
    const S = soup();
    const ct = up((rnd() - 0.5) * 0.2, (rnd() - 0.5) * 0.2), cb = [0, -0.17, 0];
    const sunk = (q) => [q[0], q[1] - drop, q[2]];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const out = [top[i][0] + top[j][0], 0, top[i][2] + top[j][2]];
      const [c, a, b] = low(i) ? [sunk(ct), sunk(top[i]), sunk(top[j])] : [ct, top[i], top[j]];
      S.tri(c, a, b, [0, 1, 0]);
      S.tri(cb, bot[i], bot[j], [0, -1, 0]);
      S.tri(a, b, mid[j], out, true);
      S.tri(a, mid[j], mid[i], out, true);
      S.tri(mid[i], mid[j], bot[j], out, true);
      S.tri(mid[i], bot[j], bot[i], out, true);
    }
    for (const [k, way] of [[i0, 1], [i1, -1]]) {
      const dx = top[k][0] - ct[0], dz = top[k][2] - ct[2];
      S.tri(ct, top[k], sunk(top[k]), [-dz * way, 0, dx * way], true);
      S.tri(ct, sunk(top[k]), sunk(ct), [-dz * way, 0, dx * way], true);
      S.tri(top[k], sunk(top[k]), mid[k], [dx, 0, dz], true);
    }
    return { geo: S.geo(), support: extremes(S.pos, [0, 0, 0]) };
  }

  function lumpGeometry(seed, jitter) {
    const g = FX.geom.rock(seed, 1, jitter);
    const pos = Array.from(g.positions);
    return { geo: g, support: extremes(pos, [0, 0, 0]) };
  }

  const VARIANTS = [
    { sides: 6, H: 6.6, kind: 'point', theta: 0.93, seed: 11 },
    { sides: 6, H: 4.3, kind: 'point', theta: 1.08, seed: 23 },
    { sides: 5, H: 3.3, kind: 'broken', theta: 0.9, seed: 37 },
    { sides: 6, H: 8.4, kind: 'point', theta: 1.17, seed: 41 },
    { sides: 6, H: 1.6, kind: 'stump', theta: 0.9, seed: 53 },
    { sides: 6, H: 6.6, kind: 'broken', slant: 0.85, phi: 2.4, seed: 11 },
    { sides: 6, H: 5.4, kind: 'broken', theta: 0.9, seed: 67 },
    { sides: 6, H: 6.2, kind: 'point', theta: 1.02, flat: 0.55, seed: 71 },
  ];
  const STUMP = 4;

  const qAxis = (ax, a) => {
    const u = v3.norm(ax), s = Math.sin(a / 2);
    return [u[0] * s, u[1] * s, u[2] * s, Math.cos(a / 2)];
  };
  const qMul = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
  const qRot = (q, v) => {
    const t = v3.cross(q, v);
    const u = [t[0] + q[3] * v[0], t[1] + q[3] * v[1], t[2] + q[3] * v[2]];
    const w = v3.cross(q, u);
    return [v[0] + 2 * w[0], v[1] + 2 * w[1], v[2] + 2 * w[2]];
  };
  const qLean = (dx, dz, lean, yaw) => qMul(qAxis([dz, 0, -dx], lean), qAxis([0, 1, 0], yaw));

  function rasteriser(S, ext) {
    const px = S / ext;
    return (ax, ay, bx, by, wa, wb, soft, put) => {
      const X0 = (ax / ext + 0.5) * S, Y0 = (ay / ext + 0.5) * S, X1 = (bx / ext + 0.5) * S, Y1 = (by / ext + 0.5) * S;
      const ra = wa * px, rb = wb * px;
      const reach = (soft > 0 ? soft * px * 2.6 : Math.max(ra, rb, 0.5)) + 1;
      const x0 = Math.max(0, Math.floor(Math.min(X0, X1) - reach)), x1 = Math.min(S - 1, Math.ceil(Math.max(X0, X1) + reach));
      const y0 = Math.max(0, Math.floor(Math.min(Y0, Y1) - reach)), y1 = Math.min(S - 1, Math.ceil(Math.max(Y0, Y1) + reach));
      const dx = X1 - X0, dy = Y1 - Y0, L2 = dx * dx + dy * dy || 1e-6;
      const is2 = soft > 0 ? 1 / (2 * soft * px * soft * px) : 0;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const qx = x + 0.5 - X0, qy = y + 0.5 - Y0;
          let h = (qx * dx + qy * dy) / L2;
          h = h < 0 ? 0 : h > 1 ? 1 : h;
          const ex = qx - dx * h, ey = qy - dy * h;
          const d2 = ex * ex + ey * ey;
          if (soft > 0) {
            const c = Math.exp(-d2 * is2);
            if (c > 0.02) put(y * S + x, c, h, 0);
          } else {
            const r = ra + (rb - ra) * h;
            let c = Math.max(r, 0.5) - Math.sqrt(d2) + 0.5;
            if (c <= 0) continue;
            if (c > 1) c = 1;
            put(y * S + x, c * Math.min(1, r / 0.5), h, r);
          }
        }
      }
    };
  }

  const encodeT = (t) => Math.round(Math.min(Math.max((t - ARR_T0) / ARR_SPAN, 0), 1) * 255);
  const pathLength = (p) => p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);

  function buildFrostMap(S) {
    const cov = new Float32Array(S * S), arr = new Float32Array(S * S);
    const H = S >> 2, halo = new Float32Array(H * H), harr = new Float32Array(H * H);
    const C = 224, cellW = FROST_EXT / C, first = new Float32Array(C * C).fill(1e9), mass = new Float32Array(C * C);
    const rnd = FX.rng(2029);
    const px = S / FROST_EXT, hpx = H / FROST_EXT;

    const capsule = (ax, ay, bx, by, wa, wb, da, db, k) => {
      const X0 = (ax / FROST_EXT + 0.5) * S, Y0 = (ay / FROST_EXT + 0.5) * S, X1 = (bx / FROST_EXT + 0.5) * S, Y1 = (by / FROST_EXT + 0.5) * S;
      const ra = wa * px * 1.65, rb = wb * px * 1.65, reach = Math.max(ra, rb, 0.5) + 0.5;
      const x0 = Math.max(0, Math.floor(Math.min(X0, X1) - reach)), x1 = Math.min(S - 1, Math.floor(Math.max(X0, X1) + reach));
      const y0 = Math.max(0, Math.floor(Math.min(Y0, Y1) - reach)), y1 = Math.min(S - 1, Math.floor(Math.max(Y0, Y1) + reach));
      const dx = X1 - X0, dy = Y1 - Y0, inv = 1 / (dx * dx + dy * dy || 1e-6);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const qx = x + 0.5 - X0, qy = y + 0.5 - Y0;
          let h = (qx * dx + qy * dy) * inv;
          h = h < 0 ? 0 : h > 1 ? 1 : h;
          const ex = qx - dx * h, ey = qy - dy * h;
          const r = ra + (rb - ra) * h, rr = r > 0.5 ? r : 0.5;
          const d2 = ex * ex + ey * ey;
          if (d2 >= (rr + 0.5) * (rr + 0.5)) continue;
          let c = rr - Math.sqrt(d2) + 0.5;
          if (c > 1) c = 1;
          c *= k * (r < 0.5 ? r * 2 : 1);
          const i = y * S + x, a = da + (db - da) * h;
          if (c > cov[i]) { if (cov[i] < 0.3 || a < arr[i]) arr[i] = a; cov[i] = c; }
          else if (c > 0.3 && a < arr[i]) arr[i] = a;
        }
      }
    };
    const soft = (ax, ay, bx, by, sigma, k, da, db) => {
      const X0 = (ax / FROST_EXT + 0.5) * H, Y0 = (ay / FROST_EXT + 0.5) * H, X1 = (bx / FROST_EXT + 0.5) * H, Y1 = (by / FROST_EXT + 0.5) * H;
      const sg = sigma * hpx, reach = sg * 2.4 + 0.5, is2 = 1 / (2 * sg * sg);
      const x0 = Math.max(0, Math.floor(Math.min(X0, X1) - reach)), x1 = Math.min(H - 1, Math.floor(Math.max(X0, X1) + reach));
      const y0 = Math.max(0, Math.floor(Math.min(Y0, Y1) - reach)), y1 = Math.min(H - 1, Math.floor(Math.max(Y0, Y1) + reach));
      const dx = X1 - X0, dy = Y1 - Y0, inv = 1 / (dx * dx + dy * dy || 1e-6);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const qx = x + 0.5 - X0, qy = y + 0.5 - Y0;
          let h = (qx * dx + qy * dy) * inv;
          h = h < 0 ? 0 : h > 1 ? 1 : h;
          const ex = qx - dx * h, ey = qy - dy * h;
          const v = k * Math.exp(-(ex * ex + ey * ey) * is2);
          const i = y * H + x;
          if (v > halo[i]) { halo[i] = v; harr[i] = da + (db - da) * h; }
        }
      }
    };
    const cellOf = (x, y) => {
      const i = Math.floor((x / FROST_EXT + 0.5) * C), j = Math.floor((y / FROST_EXT + 0.5) * C);
      return i < 0 || j < 0 || i >= C || j >= C ? -1 : j * C + i;
    };
    const note = (x, y, t, area) => {
      const k = cellOf(x, y);
      if (k < 0) return;
      if (t < first[k]) first[k] = t;
      mass[k] += area;
    };

    const N = 700, occ = new Int32Array(N * N), cs = FROST_EXT / N;
    const at = (x, y) => {
      const i = Math.floor((x / FROST_EXT + 0.5) * N), j = Math.floor((y / FROST_EXT + 0.5) * N);
      return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i;
    };
    const mark = (ax, ay, bx, by, id) => {
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (cs * 0.6)));
      for (let k = 0; k <= n; k++) {
        const c = at(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n);
        if (c >= 0 && !occ[c]) occ[c] = id;
      }
    };

    const heap = [];
    const push = (t) => {
      let i = heap.length;
      heap.push(t);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p].t <= t.t) break;
        heap[i] = heap[p];
        i = p;
      }
      heap[i] = t;
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1].t < heap[c].t) c++;
          if (heap[c].t >= last.t) break;
          heap[i] = heap[c];
          i = c;
        }
        heap[i] = last;
      }
      return top;
    };

    let nextId = 1;
    const tip = (o) => push({
      curl: 0, path: null, seg: 0, s: 0, s0: 0, steps: 0, parent: 0, fixed: 0, v0: 1, vm: 0.2, L: 1, kidV0: 1, kidVm: 0.15, silent: false, k: 1,
      side: rnd() < 0.5 ? 1 : -1, next: o.depth === 0 ? 0.05 + rnd() * 0.08 : 0.02 + rnd() * 0.04, id: nextId++, ...o,
    });
    const speedAt = (p) => p.fixed || p.v0 * Math.exp(-(p.s0 + p.s) / p.L) + p.vm;

    let budget = 260000;
    const grow = () => {
      while (heap.length && budget-- > 0) {
        const t = pop();
        const step = t.depth === 0 ? 0.05 : t.depth === 1 ? 0.032 : 0.018;
        if (t.path) {
          const [wx, wy] = t.path[t.seg];
          const d = Math.atan2(wy - t.y, wx - t.x) - t.a;
          t.a += Math.atan2(Math.sin(d), Math.cos(d)) * 0.45 + (rnd() - 0.5) * 0.22;
          if (Math.hypot(wx - t.x, wy - t.y) < 0.14 && ++t.seg >= t.path.length) t.len = Math.min(t.len, t.s + step);
        } else t.a += t.curl * step + (rnd() - 0.5) * (t.depth === 0 ? 0.2 : 0.24);
        const nx = t.x + Math.cos(t.a) * step, ny = t.y + Math.sin(t.a) * step;
        if (!t.path && !t.silent && t.steps > (t.depth === 0 ? 3 : 1)) {
          const gap = t.depth === 0 ? 0.075 : t.depth === 1 ? 0.028 : 0.016;
          let blocked = false;
          for (const off of t.depth === 0 ? [0, 0.6, -0.6] : [0]) {
            const c = at(nx + Math.cos(t.a + off) * gap, ny + Math.sin(t.a + off) * gap);
            if (c < 0) continue;
            const o = occ[c];
            if (o && o !== t.id && o !== t.parent) { blocked = true; break; }
          }
          if (blocked) continue;
        }
        const speed = speedAt(t), t1 = t.t + step / speed;
        const f0 = 1 - Math.min(t.s / t.len, 1) * 0.8, f1 = 1 - Math.min((t.s + step) / t.len, 1) * 0.8;
        const slim = t.depth === 0 ? 0.5 : 0.75;
        capsule(t.x, t.y, nx, ny, t.w * f0 * slim, t.w * f1 * slim, t.t, t1, (t.depth === 0 ? 1 : t.depth === 1 ? 0.9 : 0.72) * t.k);
        if (t.depth === 0) soft(t.x, t.y, nx, ny, 0.07 * f0 + 0.03, 0.85 * t.k, t.t, t1);
        else if (t.depth === 1) soft(t.x, t.y, nx, ny, 0.038, 0.55, t.t, t1);
        note(nx, ny, t1, step * t.w * 2 + (t.depth >= 1 ? step * 0.05 : 0));
        if (t.depth < 2 && !t.silent) mark(t.x, t.y, nx, ny, t.id);
        if (t.depth >= 1) {
          for (const sd of [1, -1]) {
            if (rnd() < 0.34) continue;
            const na = t.a + sd * (0.95 + (rnd() - 0.5) * 0.95);
            const nl = (0.008 + rnd() * rnd() * 0.085) * f0 * (t.depth === 1 ? 1 : 0.6);
            capsule(nx, ny, nx + Math.cos(na) * nl, ny + Math.sin(na) * nl, t.w * 0.45 * f0, 0.0012, t1, t1 + nl / speed, 0.6);
          }
        }
        t.x = nx;
        t.y = ny;
        t.s += step;
        t.t = t1;
        t.steps++;
        if (t.depth < 2 && t.s >= t.next && t.s < t.len - step) {
          const left = t.len - t.s;
          const kid = { x: nx, y: ny, t: t1, parent: t.id, silent: t.silent, k: t.k, v0: t.kidV0, vm: t.kidVm, L: t.L, s0: t.path ? 0 : t.s0 + t.s, kidV0: t.kidV0 * 0.8, kidVm: t.kidVm * 0.85 };
          if (t.depth === 0) {
            for (const sd of rnd() < 0.7 ? [1, -1] : [t.side]) {
              const bl = Math.min(left * 0.55 + 0.08, t.path ? 0.9 : 1.15) * (0.55 + rnd() * 0.6);
              tip({ ...kid, a: t.a + sd * (0.7 + rnd() * 0.6), curl: (rnd() - 0.5 - 0.25 * sd) * 0.45, len: bl * (0.45 + rnd() * 0.75), w: t.w * f0 * 0.55, depth: 1 });
            }
            t.next = t.s + 0.035 + rnd() * rnd() * 0.24 + (t.path ? rnd() * 0.09 : 0);
          } else {
            const sd = t.side;
            tip({ ...kid, a: t.a + sd * (0.65 + rnd() * 0.7), curl: (rnd() - 0.5) * 0.8, len: Math.min(left * 0.5, 0.22) * (0.25 + rnd() * 1.0), w: t.w * f0 * 0.6, depth: 2 });
            t.next = t.s + 0.055 + rnd() * 0.05;
          }
          t.side = -t.side;
        }
        if (t.s < t.len) push(t);
      }
    };

    for (let i = 0; i < 7; i++) {
      const a = ((i + rnd() * 0.8) / 7) * TAU;
      tip({ x: Math.cos(a) * 0.07, y: Math.sin(a) * 0.07, a, curl: (rnd() - 0.5) * 2.4, len: 0.18 + rnd() * rnd() * 0.5, w: 0.007, depth: 0,
        t: 0.6 + rnd() * 0.45, v0: 0.45, vm: 0.16, L: 1, kidV0: 0.35, kidVm: 0.12, silent: true });
    }
    for (let i = 0; i < 8; i++) {
      const a = ((i + rnd() * 0.7) / 8) * TAU, r0 = 0.8 + rnd() * 0.8;
      tip({ x: Math.cos(a) * r0, y: Math.sin(a) * r0, a: a + Math.PI + (rnd() - 0.5) * 0.7, curl: (rnd() - 0.5) * 1.4, len: r0 - 0.14 - rnd() * 0.15,
        w: 0.006 + rnd() * 0.004, depth: 0, k: Math.sin(a) > 0.4 ? 0.2 : 1, t: 0.55 + rnd() * 0.25, v0: 1.7, vm: 0.9, L: 0.9, kidV0: 0.7, kidVm: 0.25, silent: true });
    }
    for (const [mid, spread, n, l0, l1] of [[155, 30, 5, 1.5, 4.0], [-36, 30, 4, 1.4, 3.6], [24, 20, 3, 0.9, 2.4]]) {
      for (let i = 0; i < n; i++) {
        const a = (mid + ((i + 0.5) / n - 0.5) * 2 * spread + (rnd() - 0.5) * 16) * DEG;
        const m = 0.35 + 1.35 * Math.pow(rnd(), 1.3);
        tip({ x: Math.cos(a) * 0.2, y: Math.sin(a) * 0.2, a: a + (rnd() - 0.5) * 0.4, curl: (rnd() - 0.5) * 0.55, len: l0 + rnd() * (l1 - l0),
          w: 0.018 + rnd() * 0.013, depth: 0, t: T_BURST + rnd() * rnd() * 0.7, v0: 8 * m, vm: 0.22 * m, L: 1.15, kidV0: 3.4 * m, kidVm: 0.19 * m });
      }
    }
    for (let i = 0; i < 7; i++) {
      const a = rnd() * TAU, m = 0.35 + rnd();
      tip({ x: Math.cos(a) * 0.22, y: Math.sin(a) * 0.22, a, curl: (rnd() - 0.5) * 1.6, len: 0.25 + rnd() * rnd() * 0.9, w: 0.012, depth: 0,
        t: T_BURST + rnd() * 0.45, v0: 4 * m, vm: 0.14 * m, L: 0.8, kidV0: 2 * m, kidVm: 0.12 * m });
    }
    [...ARMS, BACK_CRACK].forEach((path, k) => {
      const [x, y] = path[1];
      const a = Math.atan2(y, x);
      tip({ x: Math.cos(a) * 0.12, y: Math.sin(a) * 0.12, a, path: path.slice(1), len: pathLength(path) + 0.15, w: [0.03, 0.028, 0.026, 0.016][k], depth: 0,
        t: T_BURST + [0.0, 0.08, 0.17, 0.3][k], v0: [13, 10, 8, 4][k], vm: [1.1, 0.8, 0.65, 0.3][k], L: 2.6, kidV0: [3.0, 2.5, 2.1, 1.2][k], kidVm: 0.2 });
    });
    for (const s of SECOND) {
      const [x0, y0] = s.path[0], [x1, y1] = s.path[1];
      const len = pathLength(s.path);
      tip({ x: x0, y: y0, a: Math.atan2(y1 - y0, x1 - x0), path: s.path.slice(1), fixed: len / (s.t - 0.1 - s.start), len: len + 0.12, w: 0.022, depth: 0,
        t: s.start, L: 1, kidV0: 1.1, kidVm: 0.14 });
      for (let j = 0; j < 7; j++) {
        const a = ((j + rnd() * 0.9) / 7) * TAU, long = rnd();
        tip({ x: s.x + Math.cos(a) * 0.09, y: s.z + Math.sin(a) * 0.09, a, curl: (rnd() - 0.5) * 1.6, len: 0.2 + long * long * 0.85, w: 0.012, depth: 0,
          t: s.t - 0.12 + rnd() * 0.25, v0: 2.6, vm: 0.14, L: 0.6, kidV0: 1.2, kidVm: 0.11 });
      }
    }
    grow();

    for (let k = 0, placed = 0; k < 1200 && placed < 90; k++) {
      const path = ARMS[k % 3], u = Math.pow(rnd(), 0.85) * (path.length - 1.001), i = Math.floor(u), f = u - i;
      const cx = path[i][0] + (path[i + 1][0] - path[i][0]) * f + (rnd() - 0.5) * 2.0;
      const cy = path[i][1] + (path[i + 1][1] - path[i][1]) * f + (rnd() - 0.5) * 2.0;
      let near = 1e9, dense = 0;
      for (let dj = -6; dj <= 6; dj += 2) for (let di = -6; di <= 6; di += 2) {
        const c = cellOf(cx + di * cellW, cy + dj * cellW);
        if (c < 0) continue;
        if (first[c] < near) near = first[c];
        if (Math.abs(di) <= 2 && Math.abs(dj) <= 2) dense += mass[c];
      }
      if (near > 6.0 || dense < 0.0022) continue;
      placed++;
      const arms = 5 + Math.floor(rnd() * 3), phase = rnd() * TAU, size = 0.07 + rnd() * rnd() * 0.17, born = near + 0.1 + rnd() * 0.85;
      for (let j = 0; j < arms; j++) {
        tip({ x: cx, y: cy, a: phase + (j / arms) * TAU + (rnd() - 0.5) * 0.8, curl: (rnd() - 0.5) * 1.2, len: size * (0.3 + rnd() * 1.1),
          w: 0.008, depth: 1, k: 0.6, t: born, v0: 1.3, vm: 0.14, L: 0.5, kidV0: 0.9, kidVm: 0.1 });
      }
    }
    grow();

    {
      const far = FX.rng(77);
      const tongue = (x, y, a, len, born) => {
        const m = 0.6 + far() * 0.9;
        tip({ x, y, a, curl: (far() - 0.5) * 0.9, len, w: 0.011 + far() * 0.008, depth: 0, t: born, v0: 2.6 * m, vm: 0.24 * m, L: 0.9, kidV0: 1.5 * m, kidVm: 0.16 * m });
      };
      for (let i = 0; i < 10; i++) {
        const a = (48 + (i + far() * 0.9) * 8.6) * DEG, r = 0.5 + far() * 0.3;
        tongue(Math.cos(a) * r, Math.sin(a) * r, a + (far() - 0.5) * 0.5, 0.25 + Math.pow(far(), 1.7) * 1.35, T_BURST + 0.12 + far() * 0.5);
      }
      for (const [arm, from, to, n, mid] of [[0, 1.0, 4.6, 9, 98], [2, 0.9, 3.9, 8, 74]]) {
        for (let i = 0; i < n; i++) {
          const at_ = from + ((i + far()) / n) * (to - from), [x, y] = along(ARMS[arm], at_);
          tongue(x, y + 0.05, (mid + (far() - 0.5) * 62) * DEG, 0.25 + Math.pow(far(), 1.6) * 1.25, T_BURST + 0.2 + at_ * 0.16 + far() * 0.5);
        }
      }
      grow();
    }

    const near = first.slice();
    for (let it = 0; it < 8; it++) {
      for (let j = 0; j < C; j++) {
        for (let i = 0; i < C; i++) {
          const k = j * C + i;
          let m = near[k];
          if (i > 0 && near[k - 1] + 0.03 < m) m = near[k - 1] + 0.03;
          if (i < C - 1 && near[k + 1] + 0.03 < m) m = near[k + 1] + 0.03;
          if (j > 0 && near[k - C] + 0.03 < m) m = near[k - C] + 0.03;
          if (j < C - 1 && near[k + C] + 0.03 < m) m = near[k + C] + 0.03;
          near[k] = m;
        }
      }
    }
    const blur = (src, R) => {
      const tmp = new Float32Array(C * C), out = new Float32Array(C * C);
      for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
        let s = 0;
        for (let d = -R; d <= R; d++) s += src[j * C + Math.min(C - 1, Math.max(0, i + d))];
        tmp[j * C + i] = s / (2 * R + 1);
      }
      for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
        let s = 0;
        for (let d = -R; d <= R; d++) s += tmp[Math.min(C - 1, Math.max(0, j + d)) * C + i];
        out[j * C + i] = s / (2 * R + 1);
      }
      return out;
    };
    const dense = blur(blur(mass, 4), 3).map((m) => 1 - Math.exp((-m / (cellW * cellW)) * 3.2));
    const bilinear = (a, x, y) => {
      const gx = Math.min(Math.max((x / FROST_EXT + 0.5) * C - 0.5, 0), C - 1.001), gy = Math.min(Math.max((y / FROST_EXT + 0.5) * C - 0.5, 0), C - 1.001);
      const i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j, k = j * C + i;
      return (a[k] * (1 - fx) + a[k + 1] * fx) * (1 - fy) + (a[k + C] * (1 - fx) + a[k + C + 1] * fx) * fy;
    };

    const data = new Uint8Array(S * S * 4);
    for (let y = 0; y < S; y++) {
      const wz = ((y + 0.5) / S - 0.5) * FROST_EXT;
      const gy = Math.min(Math.max((y + 0.5) / 4 - 0.5, 0), H - 1.001), y0 = Math.floor(gy), fy = gy - y0;
      for (let x = 0; x < S; x++) {
        const i = y * S + x;
        const wx = ((x + 0.5) / S - 0.5) * FROST_EXT;
        const gx = Math.min(Math.max((x + 0.5) / 4 - 0.5, 0), H - 1.001), x0 = Math.floor(gx), fx = gx - x0;
        const j = y0 * H + x0;
        const hv = (halo[j] * (1 - fx) + halo[j + 1] * fx) * (1 - fy) + (halo[j + H] * (1 - fx) + halo[j + H + 1] * fx) * fy;
        const h0 = halo[j] * (1 - fx) * (1 - fy), h1 = halo[j + 1] * fx * (1 - fy), h2 = halo[j + H] * (1 - fx) * fy, h3 = halo[j + H + 1] * fx * fy;
        const a = cov[i] > 0.02 ? arr[i] : hv > 0.03 ? (h0 * harr[j] + h1 * harr[j + 1] + h2 * harr[j + H] + h3 * harr[j + H + 1]) / hv : bilinear(near, wx, wz);
        data[i * 4] = Math.round(cov[i] * 255);
        data[i * 4 + 1] = encodeT(a);
        data[i * 4 + 2] = Math.round(Math.min(hv, 1) * 255);
        data[i * 4 + 3] = Math.round(bilinear(dense, wx, wz) * 255);
      }
    }
    return { data, arrivalAt: (x, z) => bilinear(near, x, z) };
  }

  function buildImpactMap(S, crystals, clusters) {
    const line = new Float32Array(S * S), lt = new Float32Array(S * S).fill(99);
    const foot = new Float32Array(S * S), ft = new Float32Array(S * S).fill(99);
    const raster = rasteriser(S, FROST_EXT);
    const rnd = FX.rng(8123);
    const stroke = (ax, ay, bx, by, wa, wb, t) => {
      raster(ax, ay, bx, by, wa + 0.03, wb + 0.03, 0, (i) => { if (t < lt[i]) lt[i] = t; });
      raster(ax, ay, bx, by, wa, wb, 0, (i, c) => { if (c > line[i]) line[i] = c; });
    };
    const split = (pts, w, t0, speed, forks) => {
      const total = pathLength(pts) || 1;
      let s = 0, x = pts[0][0], y = pts[0][1];
      for (let k = 1; k < pts.length; k++) {
        const [bx, by] = pts[k];
        const sx = x, sy = y, L = Math.hypot(bx - sx, by - sy) || 1e-3, n = Math.max(1, Math.round(L / 0.09));
        for (let i = 1; i <= n; i++) {
          const f = i / n, off = i < n ? (rnd() - 0.5) * 0.13 * (rnd() < 0.16 ? 2.4 : 1) : 0;
          const nx = sx + (bx - sx) * f - ((by - sy) / L) * off, ny = sy + (by - sy) * f + ((bx - sx) / L) * off;
          const s1 = s + Math.hypot(nx - x, ny - y);
          const w0 = w * (1 - 0.78 * Math.min(s / total, 1)), w1 = w * (1 - 0.78 * Math.min(s1 / total, 1));
          stroke(x, y, nx, ny, w0, w1, t0 + s / speed);
          if (rnd() < forks) {
            const a = Math.atan2(ny - y, nx - x) + (rnd() < 0.5 ? -1 : 1) * (0.45 + rnd() * 0.9), fl = 0.1 + rnd() * rnd() * 0.75;
            const a2 = a + (rnd() - 0.5) * 0.9, mx = nx + Math.cos(a) * fl * 0.55, my = ny + Math.sin(a) * fl * 0.55;
            split([[nx, ny], [mx, my], [mx + Math.cos(a2) * fl * 0.45, my + Math.sin(a2) * fl * 0.45]], w1 * 0.6, t0 + s1 / speed + (speed > 100 ? 0.03 + rnd() * 0.12 : 0), speed * 0.8, 0);
          }
          x = nx;
          y = ny;
          s = s1;
        }
      }
    };
    const ray = (x, y, a, len) => {
      const b = a + (rnd() - 0.5) * 0.9, mx = x + Math.cos(a) * len * 0.55, my = y + Math.sin(a) * len * 0.55;
      return [[x, y], [mx, my], [mx + Math.cos(b) * len * 0.45, my + Math.sin(b) * len * 0.45]];
    };
    ARMS.forEach((path, k) => split(path, [0.02, 0.018, 0.016][k], T_BURST, 420, 0.22));
    split(BACK_CRACK, 0.013, T_BURST, 360, 0.2);
    for (let i = 0; i < 11; i++) split(ray(0, 0, rnd() * TAU, 0.45 + rnd() * rnd() * 1.4), 0.024 + 0.016 * sq(Math.sin(i * 2.4)), T_BURST + rnd() * 0.04, 300, 0.15);
    for (let i = 0; i < 18; i++) {
      const a = rnd() * TAU, r = rnd() * 0.32;
      split(ray(Math.cos(a) * r, Math.sin(a) * r, a + (rnd() - 0.5) * 2.2, 0.07 + rnd() * 0.26), 0.0045, 0.72 + rnd() * 0.65, 1.4, 0.1);
    }
    for (const c of clusters.slice(1)) {
      const n = 4 + Math.floor(rnd() * 3), phase = rnd() * TAU;
      for (let j = 0; j < n; j++) split(ray(c.x, c.z, phase + (j / n) * TAU + (rnd() - 0.5) * 1.3, (0.18 + rnd() * 0.55) * (0.6 + c.h * 0.35)), 0.008, c.born > 3 ? c.born - 0.25 : c.born, 6, 0.12);
    }
    for (const c of crystals) {
      if (c.melt || c.height < 0.09) continue;
      const k = Math.min(0.35 + c.radius * 4.5, 1);
      raster(c.base[0], c.base[2], c.base[0], c.base[2], 0, 0, Math.max(0.04, c.radius * 1.45), (i, v) => {
        if (v * k > foot[i]) foot[i] = v * k;
        if (c.birth < ft[i]) ft[i] = c.birth;
      });
    }
    const data = new Uint8Array(S * S * 4);
    for (let i = 0; i < S * S; i++) {
      data[i * 4] = Math.round(line[i] * 255);
      data[i * 4 + 1] = encodeT(lt[i]);
      data[i * 4 + 2] = Math.round(foot[i] * 255);
      data[i * 4 + 3] = encodeT(ft[i]);
    }
    return data;
  }

  function buildCrackMap(S) {
    const line = new Float32Array(S * S), wide = new Float32Array(S * S), depth = new Float32Array(S * S);
    const raster = rasteriser(S, CRACK_EXT);
    const rnd = FX.rng(5011);
    const crack = (x, y, dir, len, width, deep, gen) => {
      let s = 0, a = dir;
      const sd = Math.floor(rnd() * 900) + 400;
      while (s < len) {
        const step = 0.12 + rnd() * 0.22;
        a += (rnd() - 0.5) * 0.5 + (rnd() < 0.07 ? (rnd() - 0.5) * 1.4 : 0);
        a += (dir - a) * 0.08;
        const nx = x + Math.cos(a) * step, ny = y + Math.sin(a) * step;
        const k = Math.min(1, (len - s) / (len * 0.45) + 0.12) * Math.min(1, (s + 0.2) / 0.8);
        const open = k * (0.3 + 1.4 * rnd());
        const sx = -Math.sin(a), sy = Math.cos(a), ns = Math.ceil(step / 0.05);
        let px = x, py = y;
        for (let j = 1; j <= ns; j++) {
          const u = j / ns, at = s + u * step;
          const off = j === ns ? 0 : FX.noise1(at * 13.0, sd) * 0.028 + FX.noise1(at * 31.0, sd + 1) * 0.01;
          const qx = x + (nx - x) * u + sx * off, qy = y + (ny - y) * u + sy * off;
          const show = 0.12 + 0.88 * FX.smoothstep(-0.3, 0.15, FX.noise1(at * 2.4, sd + 2));
          const w = width * open * (0.65 + 0.7 * Math.abs(FX.noise1(at * 7.0, sd + 3)));
          raster(px, py, qx, qy, w, w, 0, (i, c) => {
            const v = c * (0.35 + 0.65 * k) * show;
            if (v > line[i]) { line[i] = v; depth[i] = deep; }
          });
          raster(px, py, qx, qy, 0, 0, 0.03 + width * 1.6, (i, c) => {
            const v = c * k * (0.45 + 0.55 * show);
            if (v > wide[i]) { wide[i] = v; if (line[i] < 0.1) depth[i] = deep; }
          });
          px = qx;
          py = qy;
        }
        if (gen < 2 && rnd() < 0.09) crack(nx, ny, a + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.9), (len - s) * (0.3 + rnd() * 0.4), width * 0.62, deep * 0.7, gen + 1);
        x = nx;
        y = ny;
        s += step;
      }
    };
    for (let i = 0; i < 46; i++) {
      const a = rnd() * TAU, r = Math.sqrt(rnd()) * 13;
      crack(Math.cos(a) * r, Math.sin(a) * r, rnd() * TAU, 2 + rnd() * rnd() * 9, 0.008 + rnd() * 0.016, 0.3 + rnd() * 0.7, 0);
    }
    for (let i = 0; i < 260; i++) {
      const a = rnd() * TAU, r = Math.sqrt(rnd()) * 12;
      crack(Math.cos(a) * r, Math.sin(a) * r, rnd() * TAU, 0.2 + rnd() * 1.1, 0.0035, 0.12 + rnd() * 0.2, 2);
    }
    const main = new Float32Array(S * S), striae = new Float32Array(S * S);
    const fissure = (pts, width, deep, seed) => {
      let s = 0, px = pts[0][0], py = pts[0][1];
      const hop = (n) => { const q = Math.sin(n * 127.1 + seed * 31.7) * 43758.5453; return q - Math.floor(q) - 0.5; };
      const kink = (v) => { const i = Math.floor(v); return hop(i) + (hop(i + 1) - hop(i)) * (v - i); };
      for (let i = 0; i + 1 < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
        const L = Math.hypot(bx - ax, by - ay), n = Math.ceil(L / 0.035), nx = -(by - ay) / L, ny = (bx - ax) / L;
        for (let k = 1; k <= n; k++) {
          const u = k / n;
          s += L / n;
          const off = (FX.noise1(s * 0.8, seed) * 0.09 + kink(s * 2.3) * 0.19 + kink(s * 6.7 + 40.0) * 0.06 + FX.noise1(s * 17.0, seed + 2) * 0.01)
            * Math.pow(Math.sin(Math.PI * Math.min(0.995, u)), 0.25);
          const x = ax + (bx - ax) * u + nx * off, y = ay + (by - ay) * u + ny * off;
          const w = width * (0.55 + 0.45 * (FX.noise1(s * 2.3, seed + 3) * 0.5 + 0.5) + 0.3 * Math.max(0, FX.noise1(s * 9.0, seed + 4)));
          const st = 0.3 + 0.7 * Math.pow(Math.abs(FX.noise1(s * 13.0, seed + 5) * 0.65 + FX.noise1(s * 41.0, seed + 6) * 0.35), 0.6);
          raster(px, py, x, y, w, w, 0, (j, c) => { if (c > line[j]) { line[j] = c; depth[j] = deep; } if (c > main[j]) main[j] = c; });
          raster(px, py, x, y, 0, 0, 0.022, (j, c) => { if (c * 0.8 > wide[j]) { wide[j] = c * 0.8; depth[j] = deep; striae[j] = st; } });
          if (rnd() < 0.012) crack(x, y, Math.atan2(by - ay, bx - ax) + (rnd() < 0.5 ? -1 : 1) * (0.7 + rnd() * 0.8), 0.25 + rnd() * 0.9, width * 0.45, deep * 0.6, 2);
          px = x;
          py = y;
        }
      }
    };
    fissure([[-7.6, 6.8], [-3.3, 4.7], [-1.2, 4.1], [1.2, 2.3], [2.3, -0.1], [4.8, -2.7], [6.6, -5.6]], 0.0045, 0.95, 301);
    fissure([[0.5, 9.2], [1.05, 5.5], [2.3, 4.0], [4.4, 3.0], [6.2, 1.7], [10.4, 1.2]], 0.004, 0.85, 311);
    fissure([[-1.2, 4.1], [-2.6, 1.5], [-5.2, -0.6], [-8.9, -1.3]], 0.0035, 0.75, 321);
    fissure([[2.3, 4.0], [1.9, 6.1], [3.2, 8.8]], 0.003, 0.6, 331);
    fissure([[-10.0, -3.6], [-4.4, -7.3], [-0.6, -8.2], [2.4, -10.8]], 0.005, 0.9, 341);
    const data = new Uint8Array(S * S * 4);
    for (let i = 0; i < S * S; i++) {
      data[i * 4] = Math.round(line[i] * 255);
      data[i * 4 + 1] = Math.round(wide[i] * 255);
      data[i * 4 + 2] = Math.round(depth[i] * 255);
      data[i * 4 + 3] = Math.round(Math.max(striae[i], main[i] > 0.05 ? 0.3 : 0) * 255);
    }
    return data;
  }

  const BREAK_PATHS = [...ARMS, BACK_CRACK];
  const armOf = (x, z) => {
    let best = 0, near = 1e9;
    BREAK_PATHS.forEach((path, k) => {
      for (let i = 1; i < path.length; i++) {
        const [ax, az] = path[i - 1], bx = path[i][0] - ax, bz = path[i][1] - az;
        const h = FX.sat(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1));
        const d = Math.hypot(x - ax - bx * h, z - az - bz * h);
        if (d < near) { near = d; best = k; }
      }
    });
    return best;
  };
  const breakAt = (x, z, j) => T_SHATTER + [0.0, 0.07, 0.12, 0.05][armOf(x, z)] + 0.33 * (1 - FX.sat(Math.hypot(x, z) / 4.6)) + 0.05 * j;

  function makeCrystals(arrivalAt) {
    const rnd = FX.rng(1337);
    const list = [], clusters = [];
    const add = (o) => {
      const v = VARIANTS[o.variant];
      const out = o.lean > 1e-3 ? v3.norm([o.dir[0], 0, o.dir[1]]) : [1, 0, 0];
      const quat = qMul(qAxis(v3.cross([0, 1, 0], out), o.lean), qAxis([0, 1, 0], rnd() * TAU));
      const c = {
        variant: o.variant, base: [o.x, -0.02, o.z], quat, radius: o.radius, axial: o.height / v.H, height: o.height,
        birth: o.birth, grow: o.grow, glow: o.glow, frost: o.frost ?? 1, phase: rnd(), melt: 0, cluster: o.cluster ?? -1,
        shatter: o.shatter ?? (o.cluster === 0 ? T_HEART - 0.14 + 0.14 * rnd() : breakAt(o.x, o.z, rnd())),
        stand: o.stand ?? 0,
      };
      list.push(c);
      return c;
    };
    const settle = (from) => {
      const near = (p1, d1, p2, d2) => {
        const r = v3.sub(p1, p2), a = v3.dot(d1, d1), e = v3.dot(d2, d2), f = v3.dot(d2, r), c = v3.dot(d1, r), b = v3.dot(d1, d2), den = a * e - b * b;
        let u = den > 1e-9 ? FX.clamp((b * f - c * e) / den, 0, 1) : 0, w = (b * u + f) / e;
        if (w < 0) { w = 0; u = FX.clamp(-c / a, 0, 1); } else if (w > 1) { w = 1; u = FX.clamp((b - c) / a, 0, 1); }
        return Math.hypot(r[0] + d1[0] * u - d2[0] * w, r[1] + d1[1] * u - d2[1] * w, r[2] + d1[2] * u - d2[2] * w);
      };
      const run = (c, low) => {
        const k = FX.clamp((low - c.p[1]) / Math.max(c.up[1] * c.h, 1e-3), 0, 0.88);
        return [v3.add(c.p, v3.scale(c.up, c.h * k)), v3.scale(c.up, c.h * (0.93 - k))];
      };
      const meet = (a, b) => {
        const low = 0.07 + 0.85 * Math.min(a.r, b.r), A = run(a, low), B = run(b, low);
        return near(A[0], A[1], B[0], B[1]) < (a.r + b.r) * 0.97;
      };
      const put = [], todo = [];
      list.forEach((c, i) => { if (!c.offshoot) (i < from ? put : todo).push({ c, p: c.base, up: qRot(c.quat, [0, 1, 0]), h: c.height, r: c.height > 0.9 ? c.radius : Math.min(c.radius, 0.012 + 0.17 * c.height) }); });
      todo.sort((a, b) => b.h - a.h);
      for (const o of todo) {
        const fits = (q) => (q.h > 0.9 || q.r < 0.045 || q.up[2] * 0.98 + q.up[1] * 0.15 < 0.62) && !put.some((b) => meet(q, b));
        if (!fits(o)) {
          const yaw = Math.atan2(o.up[2], o.up[0]), lean = Math.acos(FX.clamp(o.up[1], -1, 1));
          let best = null;
          search: for (const cut of [1, 0.88, 0.76, 0.64, 0.52, 0.4]) for (const push of [0, 0.04, 0.09, 0.15, 0.22]) for (const dl of [0, 0.14, -0.14, 0.28, -0.28]) {
            for (const dy of [0, 0.18, -0.18, 0.36, -0.36, 0.55, -0.55, 0.8, -0.8, 1.1, -1.1]) {
              const l = FX.clamp(lean + dl, 0.08, 1.2), y = yaw + dy, r = o.r * (0.45 + 0.55 * cut);
              const q = { p: [o.p[0] + Math.cos(y) * push, o.p[1], o.p[2] + Math.sin(y) * push], up: [Math.cos(y) * Math.sin(l), Math.cos(l), Math.sin(y) * Math.sin(l)], h: o.h * cut, r };
              if (fits(q)) { best = q; break search; }
            }
          }
          if (!best) best = { p: o.p, up: o.up, h: o.h * 0.25, r: o.r * 0.5 };
          const ax = v3.cross(o.up, best.up), sn = v3.len(ax);
          if (sn > 1e-5) o.c.quat = qMul(qAxis(v3.scale(ax, 1 / sn), Math.atan2(sn, v3.dot(o.up, best.up))), o.c.quat);
          o.c.base = best.p; o.c.axial *= best.h / o.h; o.c.height = best.h; o.c.radius = best.r;
          Object.assign(o, best);
        }
        o.c.radius = o.r;
        put.push(o);
      }
    };
    const cluster = (x, z, h, born, r, power) => {
      const a = Math.atan2(z, x) + (rnd() - 0.5) * 2.2;
      clusters.push({ x, z, h, born, r, power, sh: breakAt(x, z, rnd()), push: [Math.cos(a), Math.sin(a)] });
      return clusters.length - 1;
    };
    const c0 = cluster(0, 0, 2.6, T_BURST, 0.62, 1.0);
    clusters[c0].sh = T_HEART - 0.08;
    add({ variant: 5, x: 0.02, z: 0.0, dir: [-0.6, -0.2], lean: 0.12, radius: 0.282, height: 2.8, birth: T_BURST, grow: 0.44, glow: 1.25, frost: 0.55, cluster: c0, shatter: T_HEART, stand: 0.36 });
    for (const [x, z, dx, dz, lean, radius, height, variant, late] of [
      [-0.3, 0.13, -0.5, 0.87, 0.42, 0.178, 1.98, 3, 0.04], [0.29, -0.13, 0.55, -0.83, 0.27, 0.18, 1.55, 6, 0.13],
      [-0.1, -0.3, -0.5, -1, 0.4, 0.14, 1.28, 3, 0.09], [-0.22, 0.34, -0.7, 0.75, 0.66, 0.12, 0.96, 1, 0.2]]) {
      add({ variant, x, z, dir: [dx, dz], lean, radius, height, birth: T_BURST + 0.01 + late * 0.5, grow: 0.4, glow: 1.0, frost: 0.65, cluster: c0, shatter: clusters[c0].sh + rnd() * 0.12 });
    }
    const around = (i, share) => (i % 3 < share ? 155 * DEG + (rnd() - 0.5) * 2.1 : rnd() * TAU);
    for (let i = 0; i < 11; i++) {
      const a = around(i, 2), r = 0.27 + rnd() * 0.23;
      add({ variant: 1 + (i % 3), x: Math.cos(a) * r, z: Math.sin(a) * r, dir: [Math.cos(a), Math.sin(a)], lean: 0.52 + rnd() * 0.45,
        radius: 0.075 + rnd() * 0.07, height: 0.42 + rnd() * rnd() * 0.85, birth: T_BURST + 0.02 + rnd() * 0.12, grow: 0.3, glow: 0.8, cluster: c0 });
    }
    for (let i = 0; i < 22; i++) {
      const a = around(i, 2), r = 0.42 + rnd() * 0.45;
      add({ variant: 1 + (i % 2), x: Math.cos(a) * r, z: Math.sin(a) * r, dir: [Math.cos(a), Math.sin(a)], lean: 0.68 + rnd() * 0.55,
        radius: 0.032 + rnd() * 0.05, height: 0.16 + rnd() * 0.34, birth: T_BURST + 0.035 + rnd() * 0.22, grow: 0.3, glow: 0.55, cluster: c0 });
    }
    for (let i = 0; i < 14; i++) {
      const a = around(i, 1) + i * 0.7, r = 0.3 + rnd() * 0.5;
      add({ variant: 1 + (i % 3), x: Math.cos(a) * r, z: Math.sin(a) * r, dir: [Math.cos(a), Math.sin(a)], lean: 0.45 + rnd() * 0.5,
        radius: 0.045 + rnd() * 0.055, height: 0.3 + rnd() * 0.45, birth: 2.45 + (i / 14) * 3.3 + rnd() * 0.25, grow: 0.7, glow: 0.7, cluster: c0 });
    }
    for (const [x, z, dx, dz, lean, radius, height, variant, born] of SURGES) {
      const ci = cluster(x, z, height, born, 0.34, 0.45);
      clusters[ci].sh = clusters[c0].sh - 0.04 + rnd() * 0.05;
      add({ variant, x, z, dir: [dx, dz], lean, radius, height, birth: born, grow: -0.5, glow: 1.2, frost: 0.6, cluster: ci, shatter: clusters[ci].sh + 0.04 });
      for (let i = 0; i < 7; i++) {
        const a = Math.atan2(dz, dx) + (rnd() - 0.5) * 2.6, rr = radius * (1.0 + rnd() * 1.6);
        add({ variant: 1 + (i % 3), x: x + Math.cos(a) * rr, z: z + Math.sin(a) * rr, dir: [Math.cos(a), Math.sin(a)], lean: 0.5 + rnd() * 0.55,
          radius: 0.04 + rnd() * 0.06, height: 0.25 + rnd() * 0.6, birth: born + 0.03 + rnd() * 0.22, grow: 0.42, glow: 0.7, cluster: ci, shatter: clusters[ci].sh + rnd() * 0.1 });
      }
    }
    SATELLITES.forEach(([x, z, h, r, kids], s) => {
      const d = Math.hypot(x, z), out = [x / d, z / d];
      const born = FX.clamp(arrivalAt(x, z) + 0.1 + rnd() * 0.14, T_BURST + 0.16, 2.9);
      const ci = cluster(x, z, h, born, Math.max(0.2, h * 0.3), 0.3 + h * 0.28);
      const sh = clusters[ci].sh;
      add({ variant: s === 1 ? 6 : s === 6 ? 7 : s % 3 === 1 ? 3 : 0, x, z, dir: out, lean: 0.14 + rnd() * 0.24, radius: r, height: h, birth: born, grow: 0.46, glow: 0.85, cluster: ci, shatter: sh + 0.08, stand: s === 1 ? 0.34 : s === 4 ? 0.34 : 0 });
      for (let i = 0; i < kids; i++) {
        const a = rnd() * TAU, rr = r * (1.1 + rnd() * 1.7);
        add({ variant: 1 + Math.floor(rnd() * 3), x: x + Math.cos(a) * rr, z: z + Math.sin(a) * rr,
          dir: [Math.cos(a) + out[0] * 0.8, Math.sin(a) + out[1] * 0.8], lean: 0.35 + rnd() * 0.65, radius: r * (0.3 + rnd() * 0.45),
          height: h * (0.18 + rnd() * 0.42), birth: born + 0.04 + rnd() * 0.24, grow: 0.4, glow: 0.55, cluster: ci, shatter: sh + rnd() * 0.12 });
      }
    });
    SECOND.forEach((s, k) => {
      const d = Math.hypot(s.x, s.z), out = [s.x / d, s.z / d];
      const ci = cluster(s.x, s.z, s.h, s.t, Math.max(0.2, s.h * 0.3), 0.35 + s.h * 0.3);
      const sh = clusters[ci].sh;
      add({ variant: [6, 3, 7][k], x: s.x, z: s.z, dir: out, lean: 0.12 + rnd() * 0.2, radius: s.r, height: s.h, birth: s.t, grow: -0.5, glow: 1.0, frost: 0.65, cluster: ci, shatter: sh + 0.08, stand: k === 2 ? 0.32 : 0 });
      for (let i = 0; i < s.kids; i++) {
        const a = rnd() * TAU, rr = s.r * (1.1 + rnd() * 1.8);
        add({ variant: 1 + Math.floor(rnd() * 3), x: s.x + Math.cos(a) * rr, z: s.z + Math.sin(a) * rr,
          dir: [Math.cos(a) + out[0] * 0.5, Math.sin(a) + out[1] * 0.5], lean: 0.35 + rnd() * 0.65, radius: s.r * (0.32 + rnd() * 0.45),
          height: s.h * (0.18 + rnd() * 0.45), birth: s.t + 0.03 + rnd() * 0.3, grow: 0.42, glow: 0.6, cluster: ci, shatter: sh + rnd() * 0.12 });
      }
    });
    settle(0);
    const tall = list.filter((c) => c.height >= 0.9 && c.birth < 2.6);
    for (let i = 0; i < 22; i++) {
      const p = tall[Math.floor(rnd() * tall.length)];
      const axis = qRot(p.quat, [0, 1, 0]);
      const f = 0.14 + rnd() * 0.46;
      const side = v3.norm(v3.cross(axis, [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]));
      const dir = v3.norm(v3.add(side, v3.scale(axis, 0.6 + rnd() * 0.7)));
      const c = add({ variant: 1 + (i % 3), x: 0, z: 0, dir: [1, 0], lean: 0, radius: 0.012 + rnd() * 0.012, height: 0.09 + rnd() * 0.07,
        birth: 2.55 + (i / 22) * 4.2 + rnd() * 0.15, grow: 0.12, glow: 0.7, frost: 0.9, cluster: p.cluster, shatter: p.shatter });
      c.base = v3.add(v3.add(p.base, v3.scale(axis, f * p.height)), v3.scale(side, p.radius * 0.7));
      c.quat = qMul(qAxis(v3.cross([0, 1, 0], dir), Math.acos(FX.clamp(dir[1], -1, 1))), qAxis([0, 1, 0], rnd() * TAU));
      c.offshoot = true;
    }
    const lone = list.length;
    for (const [x, z] of TUFTS) {
      const born = FX.clamp(arrivalAt(x, z) + 0.05, T_BURST + 0.25, 6.0);
      const n = 5 + Math.floor(rnd() * 4), d = Math.hypot(x, z), a0 = rnd() * TAU;
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * TAU + (rnd() - 0.5), rr = 0.02 + rnd() * 0.13, h = 0.08 + rnd() * rnd() * 0.26;
        add({ variant: 1 + (i % 3), x: x + Math.cos(a) * rr, z: z + Math.sin(a) * rr, dir: [Math.cos(a) + (0.5 * x) / d, Math.sin(a) + (0.5 * z) / d],
          lean: 0.5 + rnd() * 0.65, radius: 0.016 + rnd() * 0.02 + h * 0.08, height: h, birth: born + rnd() * 0.25, grow: 0.34, glow: 0.4 });
      }
    }
    settle(lone);
    return { list, clusters };
  }

  function makeRubble(clusters, arrivalAt, crystals) {
    const rnd = FX.rng(4242);
    const plates = [[], []], spikes = [];
    const piece = (x, z, size, a, born) => {
      if (rnd() < 0.66) {
        const tilt = 0.18 + rnd() * 0.75;
        plates[rnd() < 0.5 ? 0 : 1].push({ p: [x, size * 0.2, z], q: qLean(-Math.cos(a), -Math.sin(a), tilt, rnd() * TAU),
          s: [size, size * (0.95 + rnd() * 0.85), size * (0.55 + rnd() * 0.45)], born, phase: rnd() });
      } else {
        spikes.push({ p: [x, size * 0.15, z], q: qLean(Math.cos(a), Math.sin(a), 0.4 + rnd() * 0.75, rnd() * TAU),
          s: [size * 0.36, size * (0.8 + rnd() * 0.7), size * 0.36], born, phase: rnd() });
      }
    };
    clusters.forEach((c, i) => {
      const heart = i === 0;
      const base = heart ? 0.64 : 0.14 + c.h * 0.17;
      const n = heart ? 46 : Math.round(7 + c.h * 7);
      const lop = rnd() * TAU;
      const born = c.born > 3 ? c.born - 0.25 : c.born;
      for (let k = 0; k < n; k++) {
        const a = k % 2 ? lop + (rnd() - 0.5) * 2.4 : rnd() * TAU;
        const d = base * (0.55 + rnd() * rnd() * (heart ? 1.2 : 1.8));
        const size = (0.042 + rnd() * rnd() * 0.15) * (heart ? 1.35 : 0.6 + c.h * 0.32);
        piece(c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, size, a, born + 0.02 + rnd() * 0.16);
      }
    });
    for (const [x, z] of TUFTS) {
      const born = FX.clamp(arrivalAt(x, z) + 0.05, T_BURST + 0.25, 6.0);
      for (let k = 0; k < 4; k++) {
        const a = rnd() * TAU;
        piece(x + Math.cos(a) * (0.1 + rnd() * 0.12), z + Math.sin(a) * (0.1 + rnd() * 0.12), 0.022 + rnd() * 0.035, a, born + rnd() * 0.3);
      }
    }
    for (const c of crystals) {
      if (c.melt || c.height < 0.45 || Math.hypot(c.base[0], c.base[2]) < 0.45) continue;
      const n = 4 + Math.floor(rnd() * 4), turn = rnd() * TAU;
      for (let k = 0; k < n; k++) {
        const a = turn + ((k + rnd() * 0.8) / n) * TAU;
        const d = c.radius * (1.0 + rnd() * 0.75);
        piece(c.base[0] + Math.cos(a) * d, c.base[2] + Math.sin(a) * d, Math.max(0.016, c.radius * (0.3 + rnd() * rnd() * 0.7)), a, c.birth + 0.02 + rnd() * 0.12);
      }
    }
    const big = [];
    const headings = [...ARMS, BACK_CRACK].map((a) => Math.atan2(a[1][1], a[1][0]));
    clusters.forEach((c, i) => {
      const heart = i === 0;
      if (!heart && c.h < 1.2) return;
      const born = c.born > 3 ? c.born - 0.2 : c.born;
      const n = heart ? 9 : 4;
      for (let k = 0; k < n; k++) {
        const a = heart ? headings[k % 4] + (rnd() - 0.5) * 0.9 : Math.atan2(c.z, c.x) + (rnd() - 0.5) * 3.2;
        const d = heart ? 0.84 + 0.68 * rnd() : 0.32 + 0.42 * rnd();
        const size = (heart ? 0.17 : 0.11) + rnd() * rnd() * 0.2;
        const x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, tilt = 0.4 + rnd() * 0.5, at = born + (heart ? rnd() * 0.07 : 0.03 + rnd() * 0.13), yaw = rnd() * TAU;
        plates[rnd() < 0.5 ? 0 : 1].push({ p: [x, size * Math.sin(tilt) * 0.45, z], q: qLean(-Math.cos(a), -Math.sin(a), tilt, yaw),
          s: [size, 0.24 + rnd() * 0.11, size * (0.65 + rnd() * 0.35)], born: at, phase: rnd(), tip: [-Math.cos(a), -Math.sin(a), tilt, yaw] });
        big.push({ x, z, r: size, born: at });
      }
    });
    return { plates, spikes, big };
  }

  const reachOf = (sup, s) => {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const p of sup) for (let m = 0; m < 3; m++) { const v = p[m] * s[m]; if (v < lo[m]) lo[m] = v; if (v > hi[m]) hi[m] = v; }
    return [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
  };

  const FAN = [1.6, 1.411];
  function makeShards(crystals, clusters, kit) {
    const rnd = FX.rng(90210);
    const list = [];
    const anyAxis = () => v3.norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]);
    const fling = () => { const k = rnd(); return k < 0.2 ? 1.6 + rnd() * 2.6 : k < 0.32 ? -(0.9 + rnd() * 1.8) : 0; };
    const add = (o) => {
      const s = { rest: false, spin: 0, axis: [0, 1, 0], v: [0, 0, 0], vt: null, glow: 0, frost: 0.4, seed: rnd(), mat: 0, jitter: rnd(), rooted: false, big: false, down: false, from: null, ...o };
      s.go = s.go ?? s.born;
      const ext = reachOf(s.mesh.support, s.s);
      s.long = ext[1] > (s.kind === 'chunk' ? 0.92 : 1.25) * Math.max(ext[0], ext[2]);
      s.bound = 0.5 * Math.hypot(ext[0], ext[1], ext[2]) + 0.02;
      s.girth = 0.5 * Math.max(ext[0], ext[2]);
      list.push(s);
      return s;
    };
    for (const c of crystals) {
      if (c.melt) continue;
      const set = c.height >= 0.45 ? kit.full[c.variant] : c.height >= 0.17 ? kit.half[c.variant] : null;
      const up = qRot(c.quat, [0, 1, 0]);
      const cl = c.cluster >= 0 ? clusters[c.cluster] : null;
      const d = Math.hypot(c.base[0], c.base[2]) || 1;
      const out = cl ? cl.push : [c.base[0] / d, c.base[2] / d];
      const R = c.radius, Y = c.axial;
      if (set) {
        for (const ch of set.chunks) {
          const at = v3.add(c.base, qRot(c.quat, [ch.centroid[0] * R, ch.centroid[1] * Y, ch.centroid[2] * R]));
          const rel = v3.sub(at, c.base);
          let o = v3.sub(rel, v3.scale(up, v3.dot(rel, up)));
          o = v3.len(o) > 0.004 ? v3.norm(o) : v3.norm([rnd() - 0.5, 0, rnd() - 0.5]);
          const heft = FX.sat(R * R * Y * ch.share * 90);
          const sp = (0.5 + rnd() * 1.15) * (1.2 - 0.65 * heft);
          const drive = c.height > 2.5 ? 5.0 * ch.hf : 0;
          let thrown = 0;
          const vt = [o[0] * sp * 0.8 + out[0] * sp * 0.6, -0.2 + rnd() * 0.5 - drive, o[2] * sp * 0.8 + out[1] * sp * 0.6 + (rnd() - 0.42) * 1.9 * (1 - 0.5 * heft) + (thrown = fling() * (1 - 0.6 * heft))];
          if (thrown > 0 && R <= 0.095) vt[0] += thrown * FAN[0] * (((c.phase * 57.31 + ch.hf * 91.7) * FAN[1]) % 1 - 0.5);
          if (R > (thrown > 0 ? 0.095 : 0.14) && vt[2] > 0) vt[2] *= 0.3;
          const axis = v3.norm(v3.add(v3.cross([0, 1, 0], [vt[0], 0, vt[2] + 1e-4]), v3.scale(anyAxis(), 0.45)));
          const rooted = ch.rooted || ch.hf < c.stand - 0.06;
          add({
            kind: 'chunk', mesh: ch.mesh, p: at, q: c.quat, vt, axis, spin: rooted ? 0 : (0.5 + rnd() * 3.0) * (1.25 - 0.8 * heft),
            s: [R, Y, R], born: c.shatter, go: c.shatter + (rooted ? 0 : 0.012 + 0.075 * ch.hf + rnd() * 0.018), rest: rooted, rooted, bed: rooted ? 0 : undefined,
            restAt: c.shatter + 0.25,
            glow: c.glow, birth: c.birth, frost: c.frost, seed: c.phase, big: heft > 0.15, lone: thrown > 0 && R <= 0.095 && !rooted,
            keep: rooted ? null : { x: c.base[0], z: c.base[2], r: R * 0.9, y: Math.max(up[1], 0.2) * c.height * Math.max(set.levels[0], c.stand) },
          });
        }
      }
      const n = Math.min(20, Math.round(c.height * c.radius * 60) + (c.height > 0.3 ? 3 : 1));
      for (let i = 0; i < n; i++) {
        const f = set ? FX.sat(set.levels[Math.floor(rnd() * set.levels.length)] + (rnd() - 0.5) * 0.09) : rnd();
        const side = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5];
        const p = [0, 1, 2].map((m) => c.base[m] + up[m] * f * c.height + side[m] * c.radius * 1.8);
        if (p[1] < 0.02) p[1] = 0.02;
        const sp = 0.9 + rnd() * rnd() * 3.4;
        const big = c.radius * (0.07 + Math.pow(rnd(), 3) * 0.36) + 0.007;
        const loft = rnd() < 0.09 ? 2.4 + rnd() * 3.2 : rnd() * 1.0 + side[1] * 0.7;
        const size = loft > 2.4 ? Math.min(big, 0.012 + big * 0.35) : big;
        const wide = c.height > 2.5 ? 4.0 : 2.2;
        add({
          kind: 'chip', mesh: kit.splinters[i % kit.splinters.length], p, v: [out[0] * sp * 0.5 + side[0] * wide, loft, out[1] * sp * 0.5 + side[2] * 2.2 + fling()],
          q: qAxis(anyAxis(), rnd() * 6), axis: anyAxis(), spin: 4 + rnd() * 12, s: [size * (0.7 + rnd() * 0.6), size * (0.55 + rnd() * rnd() * 2.8), size * (0.35 + rnd() * 0.75)],
          born: c.shatter + 0.08 * f + rnd() * 0.03, frost: 0.3 + rnd() * 0.5,
        });
      }
    }
    clusters.forEach((c, ci) => {
      const n = ci === 0 ? 30 : Math.round(2 + c.h * 4.5);
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, rr = c.r * (0.15 + 0.6 * rnd());
        const size = (0.028 + Math.pow(rnd(), 2.4) * 0.1) * (ci === 0 ? 1.25 : 0.65 + c.h * 0.28);
        const out = 0.2 + rnd() * 1.4;
        const loft = rnd() < 0.24 ? 2.2 + rnd() * 2.6 : -0.3 + rnd() * 1.2;
        const high = loft > 2.2 ? 0.62 : 1;
        add({
          kind: 'lump', mesh: kit.splinters[(ci + i) % kit.splinters.length],
          p: [c.x + Math.cos(a) * rr, 0.06 + Math.pow(rnd(), 1.4) * c.h * 0.5, c.z + Math.sin(a) * rr],
          v: [Math.cos(a) * out + c.push[0] * 0.35, loft, Math.sin(a) * out + c.push[1] * 0.35],
          q: qAxis(anyAxis(), rnd() * 6), axis: anyAxis(), spin: 1.5 + rnd() * 7,
          s: high < 1 ? [size * (0.55 + rnd() * 0.3), size * (0.2 + rnd() * 0.18), size * (0.8 + rnd() * 0.8)]
                      : [size * 1.12, size * (0.28 + rnd() * 0.4), size * (0.62 + rnd() * 0.55)],
          born: c.sh + 0.03 + rnd() * 0.12, frost: (high < 1 ? 0.6 : 0.3) + rnd() * 0.35, mat: 0, big: size * high > 0.06,
        });
      }
    });
    clusters.forEach((c, ci) => {
      const n = ci === 0 ? 110 : Math.round(7 + c.h * 15);
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, rr = c.r * (0.2 + rnd() * rnd() * 1.6), sp = 0.15 + rnd() * rnd() * 1.6;
        const size = 0.006 + Math.pow(rnd(), 2.0) * 0.011;
        add({
          kind: 'chip', mesh: kit.splinters[(i + ci) % kit.splinters.length],
          p: [c.x + Math.cos(a) * rr, 0.03 + Math.pow(rnd(), 2.0) * 0.45, c.z + Math.sin(a) * rr],
          v: [Math.cos(a) * sp + c.push[0] * (0.2 + rnd() * 1.1), 0.2 + rnd() * 0.9, Math.sin(a) * sp + c.push[1] * (0.2 + rnd() * 1.1)],
          q: qAxis(anyAxis(), rnd() * 6), axis: anyAxis(), spin: 3 + rnd() * 9, s: [size * (0.8 + rnd() * 0.5), size * (0.6 + rnd() * 0.8), size * (0.6 + rnd() * 0.6)],
          born: c.sh + 0.02 + rnd() * 0.18, frost: 0.85 + rnd() * 0.15,
        });
      }
    });
    for (const c of clusters) {
      if (c.born <= 3) continue;
      for (let i = 0; i < 18; i++) {
        const a = rnd() * TAU, sp = 0.5 + rnd() * rnd() * 2.2, size = 0.009 + Math.pow(rnd(), 2.2) * 0.03;
        add({
          kind: 'chip', mesh: kit.splinters[i % kit.splinters.length], p: [c.x + Math.cos(a) * c.r * 0.5, 0.05 + rnd() * 0.08, c.z + Math.sin(a) * c.r * 0.5],
          v: [Math.cos(a) * sp, 1.2 + rnd() * 2.2, Math.sin(a) * sp], q: qAxis(anyAxis(), rnd() * 6), axis: anyAxis(), spin: 4 + rnd() * 10,
          s: [size, size * (0.6 + rnd() * 1.4), size * (0.4 + rnd() * 0.6)], born: c.born + rnd() * 0.3, frost: 0.4 + rnd() * 0.4,
        });
      }
    }
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + rnd() * 1.4, sp = 1.0 + rnd() * 3.4, size = 0.008 + rnd() * 0.012;
      add({
        kind: 'chip', mesh: kit.splinters[(i * 3 + 1) % kit.splinters.length], p: [Math.cos(a) * 0.04, 0.09 + rnd() * 0.08, Math.sin(a) * 0.04], v: [Math.cos(a) * sp, 0.8 + rnd() * 3.6, Math.sin(a) * sp],
        q: qAxis(anyAxis(), rnd() * 6), axis: anyAxis(), spin: 8 + rnd() * 18, s: [size * 1.1, size * (1.6 + rnd() * 1.6), size * 0.8], born: T_BURST, glow: 0.4, frost: 0.5,
      });
    }
    for (let i = 0; i < 74; i++) {
      const [jx, jy, jz, delay] = JETS[i % JETS.length];
      const d = v3.norm([jx + (rnd() - 0.5) * 0.7, jy * (0.6 + rnd() * 0.8) + 0.12, jz + (rnd() - 0.5) * 0.7]);
      const sp = 1.6 + Math.pow(rnd(), 1.6) * 5.6;
      const size = (0.014 + Math.pow(rnd(), 3) * 0.075) * (sp > 5 ? 0.7 : 1);
      add({
        kind: 'lump', mesh: kit.lumps[i % kit.lumps.length], p: [d[0] * 0.22, 0.04 + d[1] * 0.14, d[2] * 0.22], v: [d[0] * sp, d[1] * sp + 0.6, d[2] * sp],
        q: qAxis(anyAxis(), rnd() * 6), axis: anyAxis(), spin: 3 + rnd() * 11, s: [size * (0.6 + 0.6 * ((i * 0.618) % 1)), size * (0.2 + rnd() * 0.5), size * (1.0 + 0.8 * ((i * 0.414) % 1))], born: T_BURST + delay * 0.5 + rnd() * 0.02,
        frost: 0.5 + rnd() * 0.45, mat: 2, big: size > 0.055,
      });
    }
    const bunch = [2.75, -0.55, 0.62, 2.2, -2.3];
    for (let i = 0; i < 17; i++) {
      const a = bunch[[0, 1, 2, 0, 1, 3, 0, 4][i % 8]] + (rnd() - 0.5) * 0.9;
      const size = 0.095 + Math.pow(rnd(), 1.6) * 0.26;
      const r0 = 0.2 + rnd() * 0.45;
      const sp = 0.5 + rnd() * rnd() * 2.4;
      const q = qMul(qAxis([Math.sin(a), 0, -Math.cos(a)], rnd() * 0.3), qAxis([0, 1, 0], rnd() * TAU));
      add({
        kind: 'slab', mesh: kit.slabs[i % kit.slabs.length], p: [Math.cos(a) * r0, 0.03, Math.sin(a) * r0], v: [Math.cos(a) * sp, 1.6 + rnd() * 2.9 - size * 3.0, Math.sin(a) * sp],
        q, axis: v3.norm([Math.sin(a) + (rnd() - 0.5) * 0.9, (rnd() - 0.5) * 0.3, -Math.cos(a) + (rnd() - 0.5) * 0.9]), spin: 1.5 + rnd() * 5.5,
        s: [size, size * (0.62 + rnd() * 0.45), size * (0.55 + rnd() * 0.3)], born: T_BURST + rnd() * 0.025, frost: 0.4 + rnd() * 0.5, mat: 1, big: true,
      });
    }
    const fine = FX.rng(424243);
    const fineAxis = () => v3.norm([fine() - 0.5, fine() - 0.5, fine() - 0.5]);
    clusters.forEach((c, ci) => {
      const n = ci === 0 ? 170 : Math.round(8 + c.h * 22);
      for (let i = 0; i < n; i++) {
        const a = fine() * TAU, rr = c.r * (0.2 + fine() * 1.2), sp = 0.3 + fine() * fine() * 2.6;
        const size = 0.006 + Math.pow(fine(), 2.6) * 0.02;
        const q = qAxis(fineAxis(), fine() * 6), axis = fineAxis(), spin = 5 + fine() * 16, born = c.sh + 0.01 + fine() * 0.16, seed = fine(), jitter = fine();
        add({
          kind: 'chip', mesh: kit.splinters[(i * 5 + ci) % kit.splinters.length],
          p: [c.x + Math.cos(a) * rr, 0.05 + Math.pow(fine(), 1.3) * c.h * 0.7, c.z + Math.sin(a) * rr],
          v: [Math.cos(a) * sp + c.push[0] * (0.2 + fine() * 1.4), 0.1 + fine() * 1.4, Math.sin(a) * sp + c.push[1] * (0.2 + fine() * 1.4)],
          q, axis, spin, born, seed, jitter, s: [size * (0.7 + fine() * 0.6), size * (1.0 + fine() * 2.2), size * (0.25 + fine() * 0.35)], frost: 0.1 + fine() * 0.45,
        });
      }
    });
    return list;
  }

  const layDown = (s, amount) => {
    const up = qRot(s.q, [0, 1, 0]);
    let tx = up[0], tz = up[2], l = Math.hypot(tx, tz);
    if (l < 0.2) { tx = Math.cos(s.seed * TAU); tz = Math.sin(s.seed * TAU); l = 1; }
    const axis = v3.cross(up, [tx / l, 0, tz / l]);
    const al = v3.len(axis);
    if (al < 1e-4) return;
    s.q = qMul(qAxis(axis, Math.atan2(al, v3.dot(up, [tx / l, 0, tz / l])) * amount), s.q);
  };

  const layFlat = (s, amount) => {
    const up = qRot(s.q, [0, 1, 0]);
    const to = [0, up[1] < 0 ? -1 : 1, 0];
    const axis = v3.cross(up, to), al = v3.len(axis);
    if (al < 1e-4) return;
    s.q = qMul(qAxis(axis, Math.atan2(al, v3.dot(up, to)) * amount), s.q);
  };

  const lakeR = (th) => 13.1 + 1.25 * Math.sin(3 * th + 1.3) + 0.7 * Math.sin(7 * th + 0.4) + 0.35 * Math.sin(13 * th + 2.0);
  const armD = (x, z) => {
    const zc = FX.clamp(z, -86, -9);
    const cx = 0.2 + 0.03 * (zc + 10) + 2.4 * Math.sin(zc * 0.075 + 0.6) + 0.9 * Math.sin(zc * 0.21 + 2.0);
    const w = 5.4 + 1.3 * Math.sin(zc * 0.16 + 1.7) + 0.7 * Math.sin(zc * 0.37) + 3.0 * FX.smoothstep(-24, -11, zc) - 2.6 * FX.smoothstep(-58, -86, zc);
    return Math.hypot(x - cx, z - zc) - w;
  };
  const shoreD = (x, z) => {
    const a = Math.hypot(x, z) - lakeR(Math.atan2(x, -z)), b = armD(x, z), k = 2.5;
    const h = FX.sat(0.5 + (0.5 * (b - a)) / k);
    return b + (a - b) * h - k * h * (1 - h);
  };
  const LAKE_GLSL = `
float lakeR(float th){ return 13.1 + 1.25 * sin(3.0 * th + 1.3) + 0.7 * sin(7.0 * th + 0.4) + 0.35 * sin(13.0 * th + 2.0); }
float armD(vec2 p){
  float z = clamp(p.y, -86.0, -9.0);
  float cx = 0.2 + 0.03 * (z + 10.0) + 2.4 * sin(z * 0.075 + 0.6) + 0.9 * sin(z * 0.21 + 2.0);
  float w = 5.4 + 1.3 * sin(z * 0.16 + 1.7) + 0.7 * sin(z * 0.37) + 3.0 * smoothstep(-24.0, -11.0, z) - 2.6 * smoothstep(-58.0, -86.0, z);
  return length(p - vec2(cx, z)) - w;
}
float shoreD(vec2 p){
  float a = length(p) - lakeR(atan(p.x, -p.y)), b = armD(p), h = clamp(0.5 + 0.5 * (b - a) / 2.5, 0.0, 1.0);
  return mix(b, a, h) - 2.5 * h * (1.0 - h);
}
`;
  const CABIN = { x: -13.0, z: -27.0, yaw: -0.3, scale: 1.85 };
  const cabinPoint = (x, y, z) => {
    const c = Math.cos(CABIN.yaw), s = Math.sin(CABIN.yaw), k = CABIN.scale;
    return [CABIN.x + (c * x + s * z) * k, y * k, CABIN.z + (-s * x + c * z) * k];
  };
  const CAB_BASE = 0.07;
  const CAB_WIN = v3.add(cabinPoint(0, 0.68, 1.25), [0, CAB_BASE, 0]);
  const CAB_LAMP = v3.add(cabinPoint(0, 0.7, 0.55), [0, CAB_BASE, 0]);
  const CHIMNEY = v3.add(cabinPoint(0.55, 2.46, -0.2), [0, CAB_BASE, 0]);
  const YARD_A = [-7.0, -11.2], YARD_B = [CABIN.x, CABIN.z];
  const yardDist = (x, z) => {
    const ax = x - YARD_A[0], az = z - YARD_A[1], bx = YARD_B[0] - YARD_A[0], bz = YARD_B[1] - YARD_A[1];
    const h = FX.sat((ax * bx + az * bz) / (bx * bx + bz * bz));
    return Math.hypot(ax - bx * h, az - bz * h);
  };
  const ICE_ROCKS = [
    [-6.5, -3.9, 0.95, 1, 'boulder'], [-7.4, -2.9, 0.42, 2, 'stone'], [-5.75, -4.3, 0.3, 0, 'stone'],
    [6.9, -4.7, 0.8, 3, 'boulder', 1.3], [7.7, -3.6, 0.36, 1, 'stone'],
    [-2.62, 2.62, 0.27, 2, 'stone'], [-2.3, 2.93, 0.13, 0, 'stone'], [2.82, 2.32, 0.2, 1, 'stone'],
  ];

  const HEAVE = [[6.4, -11.8], [4.9, -13.1], [3.6, -13.3], [2.5, -14.9], [0.8, -14.6], [-0.3, -16.2], [-2.3, -17.0], [-3.9, -16.8], [-5.6, -18.2]];

  function cabinGeometry(baseY) {
    const v = [], idx = [], rnd = FX.rng(6203);
    let n = 0;
    const vert = (p, nr, mat, a) => { v.push(p[0], p[1], p[2], nr[0], nr[1], nr[2], mat, a[0], a[1], a[2]); return n++; };
    const quad = (a, b, c, d) => idx.push(a, b, c, a, c, d);
    const box = (c, h, mat) => {
      for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) {
        const u = (ax + 1) % 3, w = (ax + 2) % 3, nr = [0, 0, 0];
        nr[ax] = s;
        const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
          const p = c.slice();
          p[ax] += s * h[ax]; p[u] += i * h[u] * s; p[w] += j * h[w];
          return vert(p, nr, mat, [i, j, c[0] * 7 + c[1] * 13 + c[2]]);
        });
        quad(q[0], q[1], q[2], q[3]);
      }
    };
    const tube = (a, b, ra, rb, sides, mat, capMat) => {
      const d = v3.norm(v3.sub(b, a)), side = v3.norm(v3.cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), up = v3.cross(side, d);
      const len = v3.len(v3.sub(b, a)), seed = rnd();
      const ring = (p, r, along) => Array.from({ length: sides + 1 }, (_, i) => {
        const ang = (i / sides) * TAU, nr = v3.add(v3.scale(side, Math.cos(ang)), v3.scale(up, Math.sin(ang)));
        return vert(v3.add(p, v3.scale(nr, r)), nr, mat, [along, ang * ra, seed]);
      });
      const A = ring(a, ra, 0), B = ring(b, rb, len);
      for (let i = 0; i < sides; i++) quad(A[i], A[i + 1], B[i + 1], B[i]);
      if (capMat === undefined) return;
      for (const [p, r, nr] of [[a, ra, v3.scale(d, -1)], [b, rb, d]]) {
        const mid = vert(p, nr, capMat, [0, 0, seed]);
        const rim = Array.from({ length: sides + 1 }, (_, i) => {
          const ang = (i / sides) * TAU, o = v3.add(v3.scale(side, Math.cos(ang)), v3.scale(up, Math.sin(ang)));
          return vert(v3.add(p, v3.scale(o, r)), nr, capMat, [Math.cos(ang), Math.sin(ang), seed]);
        });
        for (let i = 0; i < sides; i++) idx.push(mid, rim[i], rim[i + 1]);
      }
    };
    const W = 1.05, D = 0.72, WALL = 1.17, R = 0.066, RIDGE = 1.86, EAVE = 1.2;
    const noise2 = (x, z, seed) => {
      const iz = Math.floor(z), f = z - iz, u = f * f * (3 - 2 * f);
      return FX.lerp(FX.noise1(x, seed + iz * 17), FX.noise1(x, seed + (iz + 1) * 17), u);
    };
    for (let i = 0; i < 10; i++) {
      const y = R + i * R * 1.86;
      for (const s of [1, -1]) {
        const j = () => 0.12 + rnd() * 0.028, r = R * (0.94 + rnd() * 0.1);
        tube([-W - j(), y, s * D], [W + j(), y, s * D], r, r, 10, 0, 1);
        const e = i > 6 ? 0.02 : j();
        if (i < 9) tube([s * W, y + R * 0.9, -D - e], [s * W, y + R * 0.9, D + e], r, r * 0.96, 10, 0, 1);
      }
    }
    for (const s of [1, -1]) {
      for (let i = 0; i < 12; i++) {
        const z0 = -D + (i / 12) * 2 * D, z1 = z0 + (2 * D) / 12 - 0.012;
        const top = (z) => EAVE + (RIDGE - 0.06 - EAVE) * (1 - Math.abs(z) / D);
        const x = s * (W + 0.02), nr = [s, 0, 0];
        const a = vert([x, WALL, z0], nr, 2, [0, 0, i]), b = vert([x, WALL, z1], nr, 2, [1, 0, i]);
        const c = vert([x, Math.max(top(z1), WALL), z1], nr, 2, [1, 1, i]), d = vert([x, Math.max(top(z0), WALL), z0], nr, 2, [0, 1, i]);
        quad(a, b, c, d);
      }
    }
    const OX = W + 0.24, OZ = D + 0.24, pitch = (RIDGE - EAVE) / D;
    const roofY = (z) => RIDGE - Math.abs(z) * pitch;
    const sheet = (NX, NZ, f, mat, flip, wrap) => {
      let turn = 0;
      if (wrap) {
        const e = 0.004, du = v3.sub(f(0.5 + e, 0.3), f(0.5 - e, 0.3)), dw = v3.sub(f(0.5, 0.3 + e), f(0.5, 0.3 - e));
        turn = v3.cross(dw, du)[1] < 0 ? -1 : 1;
      }
      const at = [];
      for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
        const u = i / NX, w = j / NZ, e = 0.004;
        const p = f(u, w), du = v3.sub(f(Math.min(u + e, 1), w), f(Math.max(u - e, 0), w)), dw = v3.sub(f(u, Math.min(w + e, 1)), f(u, Math.max(w - e, 0)));
        let nr = v3.norm(v3.cross(dw, du));
        if (turn) nr = v3.scale(nr, turn);
        else if ((nr[1] < 0) !== flip) nr = v3.scale(nr, -1);
        at.push(vert(p, nr, mat, [u, w, 0.3]));
      }
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
        const k = j * (NX + 1) + i;
        quad(at[k], at[k + 1], at[k + NX + 2], at[k + NX + 1]);
      }
    };
    for (const s of [1, -1]) {
      sheet(2, 2, (u, w) => [(u * 2 - 1) * OX, roofY(w * OZ) - 0.02, s * w * OZ], 7, true);
      tube([-OX, roofY(OZ) - 0.052, s * OZ], [OX, roofY(OZ) - 0.052, s * OZ], 0.028, 0.028, 6, 7, 7);
      for (const sx of [1, -1]) tube([sx * OX, roofY(OZ) - 0.052, s * OZ], [sx * OX, RIDGE - 0.057, 0], 0.03, 0.03, 6, 7, 7);
      sheet(72, 34, (u, w) => {
        const RIM = 0.16;
        const gx = u < 0.09 ? -1 : u > 0.91 ? 1 : 0;
        const ax = gx ? (Math.abs(u - 0.5) - 0.41) / 0.09 * Math.PI : 0;
        const az = w > 1 - RIM ? (w - 1 + RIM) / RIM * Math.PI : 0;
        const x0 = gx ? gx * (OX - 0.015) : (u - 0.5) / 0.41 * (OX - 0.015);
        const z0 = Math.min(w / (1 - RIM), 1) * (OZ - 0.01);
        const lump = noise2(x0 * 2.6 + s * 7, z0 * 3.1, 31) * 0.03 + noise2(x0 * 6.5, z0 * 7.0 + s * 3, 32) * 0.012;
        const lip = 0.165 + noise2(x0 * 4.3 + s * 5, z0 * 2.0, 35) * 0.04 + noise2(x0 * 11.0, z0 * 9.0, 36) * 0.01;
        const th = lip + lump * 0.6 + 0.012;
        const R = th / 2;
        const x = x0 + gx * Math.sin(ax) * R * 0.85;
        const z = z0 + Math.sin(az) * R * (0.95 + FX.noise1(x0 * 8.0 + s, 37) * 0.35);
        const h = R * (1 + Math.cos(Math.max(ax, az)));
        const sag = az > 0 ? Math.max(0, FX.noise1(x0 * 5.0, 34 + s)) * 0.035 * Math.sin(az) : 0;
        return [x, roofY(z) + 0.002 + h - sag, s * z];
      }, 3, false, true);
      for (let x = -OX + 0.06; x < OX - 0.04; x += 0.026 + Math.pow(rnd(), 2) * 0.11) {
        if (FX.noise1(x * 3.1 + s * 9, 49) < -0.25) continue;
        const L = 0.02 + Math.pow(rnd(), 2.6) * 0.3 * (0.6 + 0.4 * FX.noise1(x * 2.3, 50)), y = roofY(OZ) - 0.04;
        tube([x, y, s * (OZ + 0.01)], [x + (rnd() - 0.5) * 0.01, y - L, s * (OZ + 0.012)], 0.008 + L * 0.045, 0.0006, 5, 6);
      }
    }
    box([0.55, 1.74, -0.2], [0.13, 0.6, 0.13], 4);
    box([0.55, 2.37, -0.2], [0.165, 0.035, 0.165], 4);
    box([0.55, 2.425, -0.2], [0.15, 0.022, 0.15], 3);
    const win = (cx, cy, hw, hh, face) => {
      const put = (du, dv, dd, su, sv, sd, mat) => {
        if (face === 'front') box([cx + du, cy + dv, D + R + dd], [su, sv, sd], mat);
        else box([face * (W + R + dd), cy + dv, cx + du], [sd, sv, su], mat);
      };
      put(0, 0, -0.012, hw, hh, 0.012, 5);
      for (const s of [1, -1]) { put(s * (hw + 0.026), 0, 0.018, 0.026, hh + 0.05, 0.034, 2); put(0, s * (hh + 0.024), 0.018, hw, 0.026, 0.034, 2); }
      put(0, hh + 0.062, 0.028, hw + 0.07, 0.013, 0.04, 7);
      put(0, hh + 0.082, 0.03, hw + 0.055, 0.012, 0.038, 3);
      put(0, 0, 0.004, 0.009, hh, 0.008, 7);
      put(0, 0.01, 0.004, hw, 0.009, 0.008, 7);
      put(0, -hh - 0.052, 0.028, hw + 0.06, 0.012, 0.04, 2);
      put(0, -hh - 0.028, 0.03, hw + 0.04, 0.014, 0.036, 3);
    };
    win(-0.57, 0.72, 0.24, 0.22, 'front');
    win(0.6, 0.72, 0.22, 0.22, 'front');
    win(0.0, 0.76, 0.2, 0.19, 1);
    win(0.0, 0.76, 0.2, 0.19, -1);
    for (let i = 0; i < 4; i++) box([-0.103 + i * 0.069, 0.48, D + R + 0.004], [0.032, 0.46, 0.014], 2);
    for (const s of [1, -1]) box([s * 0.17, 0.485, D + R + 0.012], [0.028, 0.485, 0.028], 7);
    box([0, 0.97, D + R + 0.012], [0.2, 0.028, 0.03], 7);
    box([0, 1.008, D + R + 0.026], [0.21, 0.012, 0.046], 3);
    box([0.08, 0.45, D + R + 0.03], [0.012, 0.012, 0.012], 4);
    box([0, 0.035, D + 0.24], [0.3, 0.035, 0.14], 2);
    for (let row = 0; row < 5; row++) for (let i = 0; i < 8 - (row > 3 ? 3 : 0); i++) {
      const z = -0.52 + i * 0.125 + (row % 2) * 0.06 + (rnd() - 0.5) * 0.025, y = 0.06 + row * 0.11, r = 0.048 + rnd() * 0.016;
      tube([W + 0.12, y, z], [W + 0.44 + rnd() * 0.07, y, z], r, r, 9, 0, 1);
    }
    sheet(24, 40, (u, w) => {
      const a = u * 2 - 1, b = w * 2 - 1;
      const z = -0.09 + b * 0.57, x = W + 0.3 + a * (0.24 + noise2(z * 9.0, 0.5, 47) * 0.035);
      const top = 0.565 - 0.095 * FX.smoothstep(0.34, 0.6, Math.abs(b));
      const dome = Math.pow(Math.max(0, 1 - a ** 4), 0.45) * Math.pow(Math.max(0, 1 - b ** 6), 0.45);
      const lump = noise2(z * 4.0, x * 5.0, 44) * 0.07 + noise2(z * 13.0, x * 15.0, 45) * 0.024;
      const slump = a > 0.6 ? Math.max(0, FX.noise1(z * 11.0, 48)) * 0.07 * (a - 0.6) / 0.4 : 0;
      return [x, top - 0.045 + Math.max(0.02, 0.095 + lump) * dome - slump, z];
    }, 3, false);
    for (const s of [1, -1]) sheet(48, 7, (u, w) => {
      const x = (u * 2 - 1) * (W + 0.42);
      const h = (0.17 + FX.noise1(x * 3.3 + s * 11, 40) * 0.09 + FX.noise1(x * 9.0, 46 + s) * 0.025) * Math.min(1, Math.min(u, 1 - u) * 7);
      return [x, h * (1 - w) * (1 - w) - 0.03, s * (D + 0.02 + w * (0.44 + FX.noise1(x * 4.0, 41 + s) * 0.16))];
    }, 3, false);
    for (const s of [1, -1]) sheet(36, 7, (u, w) => {
      const z = (u * 2 - 1) * (D + 0.3);
      const base = s < 0 ? 0.34 : 0.1;
      const h = (base + FX.noise1(z * 3.7 + s * 5, 47) * 0.08) * Math.min(1, Math.min(u, 1 - u) * 5);
      return [s * (W + 0.02 + w * (0.5 + FX.noise1(z * 4.0, 48 + s) * 0.14)) + (s > 0 ? 0.46 : 0), h * (1 - w) * (1 - w) - 0.03, z];
    }, 3, false);
    const cy = Math.cos(CABIN.yaw), sy = Math.sin(CABIN.yaw);
    const toLoc = (w) => [(cy * (w[0] - CABIN.x) - sy * (w[2] - CABIN.z)) / CABIN.scale, (w[1] - baseY) / CABIN.scale, (sy * (w[0] - CABIN.x) + cy * (w[2] - CABIN.z)) / CABIN.scale];
    const toDir = (d) => [cy * d[0] - sy * d[2], d[1], sy * d[0] + cy * d[2]];
    const slab = (C, e1, e2, e3, r, th) => {
      const k = 7 + Math.floor(rnd() * 4), seed = rnd();
      const poly = Array.from({ length: k }, (_, i) => {
        const a = (i + (rnd() - 0.5) * 0.7) / k * TAU, q = r * (0.5 + rnd() * 0.75) * (rnd() < 0.2 ? 0.6 : 1);
        return [Math.cos(a) * q, Math.sin(a) * q * 0.72];
      });
      const at = ([x, y], h) => v3.add(C, v3.add(v3.scale(e1, x), v3.add(v3.scale(e2, y), v3.scale(e3, h))));
      const inner = poly.map((q) => [q[0] * 0.8, q[1] * 0.8]);
      for (const top of [1, -1]) {
        const nr = toDir(v3.scale(e3, top));
        const mid = vert(toLoc(at([0, 0], top * th * 0.56)), nr, 8, [0, 0, seed]);
        const rim = inner.map((q) => vert(toLoc(at(q, top * th * 0.5)), nr, 8, [q[0], q[1], seed]));
        for (let i = 0; i < k; i++) top > 0 ? idx.push(mid, rim[i], rim[(i + 1) % k]) : idx.push(mid, rim[(i + 1) % k], rim[i]);
      }
      for (let i = 0; i < k; i++) {
        const j = (i + 1) % k, a = poly[i], b = poly[j];
        const out = v3.norm(v3.cross(v3.sub(at(b, 0), at(a, 0)), e3));
        const side = toDir(out);
        const q = [at(a, th * 0.22), at(a, -th * 0.3), at(b, -th * 0.3), at(b, th * 0.22)].map((w) => vert(toLoc(w), side, 8, [1, 0, seed]));
        quad(q[0], q[1], q[2], q[3]);
        for (const [top, lip] of [[1, 0.22], [-1, -0.3]]) {
          const nr = toDir(v3.norm(v3.add(out, v3.scale(e3, top))));
          const c = [at(inner[i], top * th * 0.5), at(a, lip * th), at(b, lip * th), at(inner[j], top * th * 0.5)].map((w) => vert(toLoc(w), nr, 8, [0.6, 0, seed]));
          quad(c[0], c[1], c[2], c[3]);
        }
      }
    };
    const rot = (u, a, ang) => {
      const c = Math.cos(ang), s_ = Math.sin(ang);
      return v3.add(v3.add(v3.scale(u, c), v3.scale(v3.cross(a, u), s_)), v3.scale(a, v3.dot(a, u) * (1 - c)));
    };
    for (let seg = 0; seg + 1 < HEAVE.length; seg++) {
      const [ax, az] = HEAVE[seg], [bx, bz] = HEAVE[seg + 1], len = Math.hypot(bx - ax, bz - az);
      const T = [(bx - ax) / len, 0, (bz - az) / len], P = v3.cross([0, 1, 0], T);
      for (let d = 0.06; d < len; d += 0.1 + rnd() * 0.12) {
        const along = seg + d / len, clot = FX.noise1(along * 1.7, 67);
        if (clot < -0.08 && rnd() < 0.85) continue;
        if (rnd() < 0.12) d += 0.12 + rnd() * 0.2;
        const great = rnd() < 0.055 && clot > -0.1;
        const swell = 0.5 + 0.9 * Math.max(0, FX.noise1(along * 2.3, 61)) + 0.5 * Math.max(0, clot) + (rnd() < 0.09 ? 0.45 : 0);
        const fade = Math.min(1, Math.min(along, HEAVE.length - 1 - along) * 0.9 + 0.25);
        const side = rnd() < 0.5 ? 1 : -1, tilt = great ? 0.45 + rnd() * 0.45 : 0.18 + rnd() * 0.62, r = (great ? 0.3 + rnd() * 0.14 : 0.1 + rnd() * rnd() * 0.22) * swell * fade;
        const yaw = (rnd() - 0.5) * 0.9, th = (great ? 0.11 : 0.062) + rnd() * 0.07 * Math.min(1, 0.4 + r * 3);
        const e1 = rot(T, [0, 1, 0], yaw), e2 = rot(P, [0, 1, 0], yaw);
        const e2t = rot(e2, e1, -side * tilt), e3t = rot([0, 1, 0], e1, -side * tilt);
        const off = side * r * 0.42 * Math.cos(tilt) + (rnd() - 0.5) * 0.42;
        const C = [ax + T[0] * d + P[0] * off, Math.max(0, r * 0.62 * Math.sin(tilt)) - 0.045, az + T[2] * d + P[2] * off];
        slab(C, e1, e2t, e3t, r, th);
        for (let j = 0; j < 3; j++) {
          if (rnd() < 0.5) continue;
          const o = (rnd() - 0.5) * 1.5, rr = 0.025 + rnd() * rnd() * 0.09, w = rnd() * TAU, lean = (rnd() - 0.5) * 1.1;
          const f1 = [Math.cos(w), 0, Math.sin(w)], f2 = rot(v3.cross(f1, [0, 1, 0]), f1, lean), f3 = v3.cross(f1, f2);
          slab([ax + T[0] * (d + rnd() * 0.2) + P[0] * o, rr * 0.25, az + T[2] * (d + rnd() * 0.2) + P[2] * o], f1, f2, f3, rr, rr * 0.55);
        }
      }
    }
    return { v: new Float32Array(v), idx: new Uint32Array(idx) };
  }

  const CABIN_VS = `
#include <common>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in float aMat;
layout(location = 3) in vec3 aAux;
uniform mat4 uViewProj;
uniform vec4 uCab;
uniform float uBaseY;
out vec3 vPos, vLoc, vNor;
flat out vec3 vNl;
out vec3 vAux;
flat out float vMat;
void main(){
  float c = cos(uCab.z), s = sin(uCab.z);
  vec3 p = aPos * uCab.w;
  vec3 w = vec3(uCab.x + c * p.x + s * p.z, p.y + uBaseY, uCab.y - s * p.x + c * p.z);
  vPos = w; vLoc = aPos; vNl = aNor; vAux = aAux; vMat = aMat;
  vNor = vec3(c * aNor.x + s * aNor.z, aNor.y, -s * aNor.x + c * aNor.z);
  gl_Position = uViewProj * vec4(w, 1.0);
}`;

  const CABIN_FS = `
#include <worldlight>
uniform float uTime;
uniform vec4 uCab;
in vec3 vPos, vLoc, vNor;
flat in vec3 vNl;
in vec3 vAux;
flat in float vMat;
out vec4 o;
vec3 turn(vec3 n){ float c = cos(uCab.z), s = sin(uCab.z); return vec3(c * n.x + s * n.z, n.y, -s * n.x + c * n.z); }
#define D_WALL 0.72
float boxD(vec2 q, vec2 h){ return length(max(abs(q) - h, 0.0)); }
void main(){
  int m = int(vMat + 0.5);
  vec3 ng = normalize(vNor), nl = normalize(vec3(cos(uCab.z) * ng.x - sin(uCab.z) * ng.z, ng.y, sin(uCab.z) * ng.x + cos(uCab.z) * ng.z));
  vec3 v = normalize(uCamPos - vPos);
  vec3 emission = vec3(0.0);
  Surface s;
  vec3 dx = dFdx(vLoc), dy = dFdy(vLoc);
  if (m == 0){
    vec3 q = vec3(vAux.y * 1.3, vAux.x + vAux.z * 7.0, vAux.z * 3.0);
    s = fxGround(MAT_BARK, q.xzy, vec3(0.0, 1.0, 0.0), 1.6, dFdx(q.xzy), dFdy(q.xzy));
    s.albedo *= mix(vec3(1.5, 1.05, 0.75), vec3(1.0, 0.85, 0.75), vAux.z) * 1.15;
    s.n = normalize(ng + (s.n - vec3(0.0, 1.0, 0.0)) * 0.35);
  } else if (m == 1){
    float r = length(vAux.xy), a = atan(vAux.y, vAux.x);
    float rings = 0.5 + 0.5 * sin(r * 34.0 + vnoise2(vAux.xy * 3.0 + vAux.z * 17.0) * 5.0);
    float check = smoothstep(0.86, 0.95, vnoise2(vec2(a * 5.0 + vAux.z * 31.0, r * 2.0))) * smoothstep(0.15, 0.5, r);
    s = fxGround(MAT_BARK, vLoc, vec3(0.0, 1.0, 0.0), 2.0, dx, dy);
    s.albedo = mix(vec3(0.19, 0.11, 0.055), vec3(0.34, 0.22, 0.11), rings) * (1.0 - 0.6 * check) * (0.7 + 0.6 * vAux.z);
    s.albedo = mix(s.albedo, vec3(0.045, 0.03, 0.02), smoothstep(0.82, 0.94, r));
    s.n = ng; s.rough = 0.8;
  } else if (m == 3){
    vec3 q = vPos * 7.0;
    float n1 = vnoise(q), n2 = vnoise(q * 3.3 + 4.0);
    s.albedo = vec3(0.76, 0.8, 0.86) * (0.9 + 0.14 * n1);
    s.rough = 0.62; s.metal = 0.0; s.ao = 0.92 + 0.08 * n2; s.height = 0.0;
    vec3 bump = vec3(vnoise(q + vec3(0.6, 0.0, 0.0)) - vnoise(q - vec3(0.6, 0.0, 0.0)), 0.0,
                     vnoise(q + vec3(0.0, 0.0, 0.6)) - vnoise(q - vec3(0.0, 0.0, 0.6)));
    s.n = normalize(ng - bump * 0.22 + (hash33(floor(vPos * 90.0)) - 0.5) * 0.08 * (1.0 - smoothstep(0.004, 0.02, length(fwidth(vPos)))));
  } else if (m == 4){
    s = fxTriplanar(MAT_MASONRY, vLoc, nl, 2.4, dx, dy);
    s.albedo *= vec3(0.7, 0.66, 0.62);
    s.n = turn(s.n);
  } else if (m == 5){
    vec2 q = vAux.xy;
    float room = 0.55 + 0.45 * vnoise2(q * 2.3 + vAux.z) - 0.18 * q.y;
    float curtain = smoothstep(0.45, 0.95, abs(q.x) + 0.18 * q.y + 0.06 * sin(q.y * 14.0));
    float fold = 0.6 + 0.4 * sin(q.x * 31.0 + sin(q.y * 4.0));
    vec3 lamp = vec3(1.0, 0.52, 0.17) * room * (1.0 + 0.9 * exp(-dot(q - vec2(-0.2, -0.45), q - vec2(-0.2, -0.45)) * 3.0));
    emission = mix(lamp, vec3(0.34, 0.07, 0.02) * fold, curtain) * 1.55 * (0.96 + 0.04 * sin(uTime * 11.0 + vAux.z));
    float rime = smoothstep(0.55, 0.95, max(abs(q.x), abs(q.y)) * 0.75 + 0.5 * vnoise2(q * 9.0));
    emission = mix(emission, vec3(0.3, 0.22, 0.16), rime * 0.75);
    o = vec4(fxAtmos(emission, uCamPos, vPos), 1.0);
    return;
  } else if (m == 6){
    vec3 r = reflect(-v, ng);
    float F = 0.04 + 0.96 * pow(1.0 - saturate(dot(ng, v)), 4.0);
    vec3 col = fxSkyBase(r) * F * 2.0 + vec3(0.025, 0.06, 0.09) + uWSunColor * pow(max(dot(r, uWSunDir), 0.0), 60.0) * 0.35;
    col += vec3(0.16, 0.07, 0.015) * exp(-max(vLoc.y - 0.6, 0.0) * 2.0) * step(0.0, vLoc.z);
    o = vec4(fxAtmos(col, uCamPos, vPos), 1.0);
    return;
  } else if (m == 8){
    float snowOn = smoothstep(0.3, 0.7, ng.y + (vnoise(vPos * 3.5 + vAux.z * 7.0) - 0.5) * 0.5 + (vnoise(vPos * 13.0) - 0.5) * 0.1);
    snowOn = max(snowOn, 0.85 * smoothstep(0.1, 0.0, vPos.y + (vnoise(vPos * 7.0) - 0.5) * 0.08));
    snowOn = max(snowOn, 0.4 * smoothstep(0.42, 0.8, vnoise(vPos * vec3(1.8, 15.0, 1.8) + vAux.z * 13.0)));
    vec3 glass = mix(vec3(0.1, 0.19, 0.27), vec3(0.34, 0.5, 0.63), vnoise(vPos * vec3(2.5, 6.0, 2.5) + vAux.z * 31.0));
    s.albedo = mix(glass, vec3(0.74, 0.8, 0.9), snowOn);
    s.rough = mix(0.14, 0.66, snowOn); s.metal = 0.0; s.ao = mix(0.55, 1.0, smoothstep(0.0, 0.16, vPos.y)); s.height = 0.0;
    s.n = normalize(ng + (hash33(floor(vPos * 45.0)) - 0.5) * 0.16 * (1.0 - smoothstep(0.01, 0.04, length(fwidth(vPos)))));
    emission = vec3(0.001, 0.007, 0.011) * (1.0 - snowOn) * (0.4 + 1.2 * vnoise(vPos * 4.0 + vAux.z * 9.0));
  } else {
    vec3 q = m == 2 ? vLoc : vLoc.yxz;
    vec3 qn = m == 2 ? nl : nl.yxz;
    s = fxTriplanar(MAT_PLANKS, q, qn, 2.2, dFdx(q), dFdy(q));
    s.albedo *= m == 7 ? vec3(0.34, 0.26, 0.2) : vec3(0.85, 0.66, 0.5);
    s.n = turn(m == 2 ? s.n : s.n.yxz);
  }
  s.ao *= mix(1.0, 0.45, smoothstep(0.96, 1.24, vLoc.y) * (1.0 - smoothstep(1.2, 1.3, vLoc.y)) * float(m != 3));
  vec3 col = fxWorldLight(s, vPos, v, fxSunShadow(vPos, ng)) + emission;
  col += fxAmbient(s, v, uWAmbSky, uWAmbGround) * 0.3;
  float warm = 0.0;
  if (vLoc.z > D_WALL - 0.02){
    warm = max(exp(-boxD(vLoc.xy - vec2(-0.57, 0.72), vec2(0.24, 0.22)) * 11.0), exp(-boxD(vLoc.xy - vec2(0.6, 0.72), vec2(0.22, 0.22)) * 11.0));
  } else if (abs(vLoc.x) > 1.05 && abs(vLoc.z) < 0.75){
    warm = exp(-boxD(vLoc.zy - vec2(0.0, 0.76), vec2(0.2, 0.19)) * 11.0);
  }
  float below = 1.0 - 0.6 * smoothstep(0.55, 0.9, vLoc.y);
  col += s.albedo * vec3(0.55, 0.23, 0.055) * warm * below * (m == 3 ? 0.7 : 1.3) + vec3(0.012, 0.0045, 0.001) * warm * warm;
  o = vec4(fxAtmos(col, uCamPos, vPos), 1.0);
}`;

  FX.worldItem('frostCabin', {
    order: 3,
    materials: () => ['bark', 'planks', 'masonry', 'snow'],
    create(world) {
      const G = world.G, gl = G.gl;
      const geo = cabinGeometry(Math.max(world.heightAt(CABIN.x, CABIN.z) - 0.06, 0));
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const vb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.bufferData(gl.ARRAY_BUFFER, geo.v, gl.STATIC_DRAW);
      [[0, 3, 0], [1, 3, 3], [2, 1, 6], [3, 3, 7]].forEach(([loc, size, off]) => {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 40, off * 4);
      });
      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.idx, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      const draw = G.program(world.defines + CABIN_FS, { vs: CABIN_VS, name: 'frost/cabin' });
      const depth = G.program('void main(){}', { vs: CABIN_VS, name: 'frost/cabin-depth' });
      const u = () => ({ uCab: [CABIN.x, CABIN.z, CABIN.yaw, CABIN.scale], uBaseY: Math.max(world.heightAt(CABIN.x, CABIN.z) - 0.06, 0) });
      const issue = () => {
        gl.bindVertexArray(vao);
        gl.drawElements(gl.TRIANGLES, geo.idx.length, gl.UNSIGNED_INT, 0);
        gl.bindVertexArray(null);
      };
      return {
        drawShadow(w) { G.use(depth, { ...u(), uViewProj: w.shadow.vp }); issue(); },
        draw(w, f) {
          G.bind(f.scene);
          G.setState({ depthTest: true, depthWrite: true });
          G.use(draw, { ...f.camera.uniforms(f.width, f.height), ...w.uniforms(), ...u(), uTime: f.time });
          issue();
          G.setState({});
        },
      };
    },
  });

  function worldOptions() {
    const height = `${LAKE_GLSL}
float fxHeight(vec2 p){
  float d = shoreD(p) + 0.9 * tfbm(p * 0.45, 4);
  float ring = tstage(p, 30.0, 130.0);
  float bank = 0.34 + 0.3 * tfbm(p * 0.22, 5) + 0.34 * tdunes(p * 0.21, vec2(1.0, 0.35)) * smoothstep(0.3, 2.5, d)
             + 0.11 * tfbm(p * 1.1, 3) + 1.6 * smoothstep(2.0, 20.0, d) * (0.4 + terode(p * 0.06, 6)) + ring * ring * 15.0 * tridge(p * 0.018, 7);
  float lip = 0.09 * smoothstep(-0.25, 0.25, d) * (1.0 + tfbm(p * 2.3, 3));
  vec2 ya = p - vec2(${YARD_A[0].toFixed(2)}, ${YARD_A[1].toFixed(2)}), yb = vec2(${(YARD_B[0] - YARD_A[0]).toFixed(2)}, ${(YARD_B[1] - YARD_A[1]).toFixed(2)});
  float yd = length(ya - yb * clamp(dot(ya, yb) / dot(yb, yb), 0.0, 1.0));
  yd = min(yd, length(p - vec2(${CABIN.x.toFixed(2)}, ${CABIN.z.toFixed(2)})) - 1.6);
  float yard = smoothstep(4.6, 2.0, yd + 0.9 * tfbm(p * 0.5, 3));
  bank = mix(bank, 0.11 + 0.035 * tfbm(p * 1.3, 3), yard);
  return mix(-0.1, max(bank, 0.06), smoothstep(-0.15, 2.4, d)) + lip * (1.0 - yard);
}`;
    const splat = `#include <terrainnoise>
${LAKE_GLSL}
Surface fxSplat(vec3 p, vec3 ng, vec3 dpdx, vec3 dpdy){
  Surface s = fxGround(LAYER_BASE, p, ng, 1.25, dpdx, dpdy);
  float d = shoreD(p.xz);
  float bare = smoothstep(0.9, 0.72, ng.y + 0.13 * gfbm(p * 1.3, 4));
  bare = max(bare, smoothstep(0.34, 0.6, gfbm(vec3(p.xz * 0.34, 8.0), 5)) * smoothstep(0.93, 0.83, ng.y) * smoothstep(1.5, 4.5, d));
  float head_ = smoothstep(-48.0, -66.0, p.z) * smoothstep(22.0, 10.0, abs(p.x));
  bare *= 1.0 - 0.8 * head_;
  if (bare > 0.001){
    Surface r = fxTriplanar(LAYER_CLIFF, p, ng, 1.4, dpdx, dpdy);
    r.albedo *= vec3(1.6, 1.75, 2.05);
    s = fxBlend(s, r, bare * (0.45 + 0.4 * smoothstep(-0.15, 0.3, gfbm(p * 5.0 + 4.0, 3))));
  }
  if (head_ > 0.001){
    float clump = smoothstep(0.05, 0.34, gfbm(vec3(p.xz * 0.42, 3.0), 3));
    float brush = smoothstep(0.02, 0.3, gfbm(p * 1.7 + 11.0, 3)) * clump * head_;
    s.albedo = mix(s.albedo, vec3(0.028, 0.038, 0.05), brush * 0.82);
    s.ao *= 1.0 - 0.35 * brush;
  }
  float shin = smoothstep(0.17, 0.02, p.y + 0.09 * gfbm(vec3(p.xz * 1.9, 2.0), 4)) * smoothstep(0.0, 0.35, gfbm(vec3(p.xz * 0.7, 5.0), 4))
             * smoothstep(-0.25, 0.25, gfbm(vec3(p.xz * 3.1, 7.0), 3)) * 0.85;
  if (shin > 0.001){
    Surface g = fxGround(LAYER_PATCH, p, ng, 1.6, dpdx, dpdy);
    g.albedo *= vec3(0.55, 0.65, 0.8);
    g.rough *= 0.55;
    s = fxBlend(s, g, shin);
  }
  return s;
}`;
    const mod = `uniform vec3 uAurFill;
uniform vec4 uWells[24];
uniform float uWellN;
float sastr(vec2 q){
  vec2 st = vec2(q.x * 2.1, q.y * 0.52);
  float n1 = vnoise2(st), r = 1.0 - abs(2.0 * n1 - 1.0);
  return r * r + 0.35 * vnoise2(st * 2.6 + 4.0);
}
void fxGroundMod(inout Surface s, vec3 p, vec3 n, inout vec3 emission){
  vec3 v = normalize(uCamPos - p);
  float fw = length(fwidth(p.xz));
  float snowy = smoothstep(0.45, 0.7, s.albedo.g) * smoothstep(0.7, 0.86, n.y);
  float soft = saturate(1.0 - fw * 13.0);
  if (snowy > 0.01 && soft > 0.0){
    vec2 wd = vec2(0.35, 0.94), cr = vec2(wd.y, -wd.x);
    vec2 q = vec2(dot(p.xz, cr) + (vnoise2(p.xz * 0.55) - 0.5) * 1.3, dot(p.xz, wd));
    float ha = sastr(q), hb = sastr(q + vec2(0.035, 0.0)), hc = sastr(q + vec2(0.0, 0.14));
    float patchy = 0.35 + 0.65 * smoothstep(0.3, 0.65, vnoise2(p.xz * 0.21 + 9.0));
    vec2 gr = vec2((hb - ha) / 0.035, (hc - ha) / 0.14) * 0.085 * soft * snowy * patchy;
    s.n = normalize(s.n - vec3(cr.x * gr.x + wd.x * gr.y, 0.0, cr.y * gr.x + wd.y * gr.y));
    s.albedo *= 1.0 + (ha - 0.6) * 0.1 * snowy * patchy * soft;
  }
  for (int i = 0; i < 24; i++){
    if (float(i) >= uWellN) break;
    vec4 w = uWells[i];
    vec2 d = p.xz - w.xy; float r = length(d);
    if (r > w.z * 1.5) continue;
    r += (vnoise2(p.xz * 5.0) - 0.5) * 0.35;
    float inside = smoothstep(w.z * 1.25, w.z * 0.2, r);
    s.n = normalize(s.n + vec3(-d.x, 0.0, -d.y) / max(length(d), 0.05) * 0.45 * inside * (1.0 - inside * 0.5));
    float litter = smoothstep(0.66, 0.8, vnoise2(p.xz * 31.0 + 3.0)) * smoothstep(w.z, w.z * 0.15, r);
    s.albedo = mix(s.albedo, vec3(0.085, 0.055, 0.032), litter * 0.75);
    s.ao *= 1.0 - 0.4 * inside;
  }
  emission += s.albedo * uAurFill * saturate(dot(s.n, vec3(0.25, 0.6, -0.76)) * 0.95 + 0.05) * s.ao;
  vec2 g2 = p.xz * 7.0;
  vec3 h2 = hashI3(ivec3(ivec2(floor(g2)), 133));
  vec3 m2 = normalize(vec3(h2.x - 0.5, 0.55, h2.y - 0.5));
  float far_ = pow(max(dot(reflect(-v, m2), uWSunDir), 0.0), 220.0) * step(0.86, h2.z) * smoothstep(0.2, 0.04, length(fract(g2) - 0.3 - 0.4 * h2.xy))
             * smoothstep(9.0, 16.0, length(uCamPos - p)) * saturate(1.6 - fw * 8.0) * snowy;
  emission += uWSunColor * far_ * 1.1;
  vec2 g = p.xz * 26.0;
  vec3 h = hashI3(ivec3(ivec2(floor(g)), 91));
  vec3 m = normalize(vec3(h.x - 0.5, 0.5, h.y - 0.5));
  float glint = pow(max(dot(reflect(-v, m), uWSunDir), 0.0), 160.0) * smoothstep(0.45, 0.1, length(fract(g) - 0.5))
              * step(0.6, h.z) * saturate(0.6 / (fw * 30.0 + 0.3)) * smoothstep(0.55, 0.75, s.albedo.g);
  emission += uWSunColor * glint * 0.55;
  vec2 d = p.xz - vec2(${CABIN.x.toFixed(2)}, ${CABIN.z.toFixed(2)});
  float cc = cos(${CABIN.yaw.toFixed(3)}), ss = sin(${CABIN.yaw.toFixed(3)});
  vec2 c = vec2(cc * d.x - ss * d.y, ss * d.x + cc * d.y) / ${CABIN.scale.toFixed(3)};
  if (dot(c, c) < 16.0){
    float spill = 0.0;
    for (int i = 0; i < 4; i++){
      float out_ = i < 2 ? c.y - 0.82 : abs(c.x) - 1.15;
      float side = i < 2 ? c.x - (i == 0 ? -0.57 : 0.6) * (1.0 + 0.25 * out_) : c.y;
      if (i >= 2 && (c.x > 0.0) != (i == 2)) continue;
      float wide = 0.2 + 0.26 * out_;
      float bars = 1.0 - 0.45 * exp(-sq(side / (0.05 * (1.0 + out_))));
      spill += smoothstep(wide + 0.16, wide - 0.1, abs(side)) * smoothstep(0.02, 0.3, out_) * exp(-out_ * 0.95) * bars * (i < 2 ? 1.0 : 0.7);
    }
    emission += vec3(1.0, 0.46, 0.12) * s.albedo * spill * 0.75;
  }
}`;
    return {
      preset: 'night', shadowRadius: 29, shadowCenter: [0, 0, -10],
      sky: {
        sunDir: MOON, sun: [0.54, 0.78, 0.95], ambSky: [0.062, 0.126, 0.178], ambGround: [0.02, 0.036, 0.048],
        top: [0.0016, 0.003, 0.01], horizon: [0.019, 0.042, 0.056], clouds: 0, cirrus: 0, galaxy: 0.3, stars: 1.1,
        ridge: [0.275, 0.095, 0.012, 0.8], ridgeStyle: 'mountains', ridgeSeed: 3, snow: 1, forest: 0, lakes: 0,
        ridgeCol: [0.0108, 0.015, 0.023], ridgeAmb: [0.056, 0.092, 0.122], ridgeLit: 0.75,
        plain: [0.55, 0.62, 0.72], plainB: [0.34, 0.4, 0.5], wood: [0.02, 0.032, 0.036], fog: [0.0125, 0.07, 0, 0.86],
      },
      terrain: { size: 440, inner: 30, grid: 384, height, splat, mod, layers: { base: 'snow', patch: 'gravel', cliff: 'rock' }, macro: 0.08, castShadow: true },
      rocks: {
        style: 'granite', cover: 'snow', coverAmount: 1.02, tint: [1.55, 1.72, 2.0], layout: 'none', seed: 7, dirt: 0.1, split: 0.3,
        place: [
          ...ICE_ROCKS.map(([x, z, scale, variant, kind, snow = 0.9]) => ({ kind, pos: [x, -0.11 * scale, z], scale, variant, apron: false, talus: false, coverAmount: snow, tint: [1.75, 1.95, 2.3], wet: 0.2 })),
          { kind: 'boulder', pos: [13.2, -11.2], scale: 2.45, variant: 0, yaw: 0.7, coverAmount: 1.15 }, { kind: 'boulder', pos: [14.9, -9.1], scale: 1.45, variant: 4, yaw: 2.6 },
          { kind: 'boulder', pos: [12.0, -8.7], scale: 0.8, variant: 5, yaw: 4.1 }, { kind: 'boulder', pos: [15.8, -12.6], scale: 2.0, variant: 1, yaw: 5.3 },
          { kind: 'boulder', pos: [-12.9, -8.2], scale: 1.35, variant: 3, coverAmount: 1.25 }, { kind: 'slab', pos: [-11.6, -10.3], scale: 0.8, variant: 1 },
          { kind: 'outcrop', pos: [-18, -9], scale: 3.0, variant: 2 }, { kind: 'boulder', pos: [5.6, -15.6], scale: 1.0, variant: 0 },
          { kind: 'boulder', pos: [7.2, -14.4], scale: 0.6, variant: 1 }, { kind: 'stone', pos: [-11.0, -14.4], scale: 0.5, variant: 2, coverAmount: 1.35 },
          { kind: 'outcrop', pos: [21, -24], scale: 4.2, variant: 1 }, { kind: 'boulder', pos: [-17.4, -20.5], scale: 1.0, variant: 2 },
          { kind: 'boulder', pos: [14.8, -3.5], scale: 1.2, variant: 1 }, { kind: 'boulder', pos: [-14.6, -1.2], scale: 1.1, variant: 0 },
          { kind: 'boulder', pos: [9.5, 10.2], scale: 1.3, variant: 3 }, { kind: 'boulder', pos: [-10.5, 9.4], scale: 1.0, variant: 2 },
          { kind: 'outcrop', pos: [1.6, -70], scale: 2.6, variant: 2, coverAmount: 0.6 }, { kind: 'outcrop', pos: [-3.4, -79], scale: 3.2, variant: 0, yaw: 1.1, coverAmount: 0.55 },
          { kind: 'boulder', pos: [-1.1, -63], scale: 1.2, variant: 3, coverAmount: 0.75 }, { kind: 'boulder', pos: [3.4, -82], scale: 2.2, variant: 4, yaw: 2.2, coverAmount: 0.7 },
          { kind: 'outcrop', pos: [-2.8, -97], scale: 3.4, variant: 1, yaw: 0.4, coverAmount: 0.6 }, { kind: 'outcrop', pos: [5.2, -108], scale: 4.0, variant: 2, yaw: 2.9, coverAmount: 0.55 },
        ],
      },
      grass: {
        species: 'reeds', density: 1.6, height: 0.82, width: 1.25, follow: false, sparse: 0, dryness: 0.95, radius: 34, seed: 5,
        broken: 0.22, head: [0.16, 0.11, 0.075], lean: 0.34,
        colors: { root: [0.07, 0.05, 0.03], mid: [0.33, 0.24, 0.12], tip: [0.66, 0.6, 0.5], dry: [0.56, 0.44, 0.25] },
        mask: (x, z) => {
          const d = shoreD(x, z);
          const clump = FX.noise1(x * 0.9 + z * 0.23, 51) + FX.noise1(z * 0.8 - x * 0.31, 52);
          return d > -0.15 && d < 1.8 && clump > 0.18 && Math.hypot(x - CABIN.x, z - CABIN.z) > 4.0 && yardDist(x, z) > 2.4 ? 1 : 0;
        },
      },
      plants: {
        set: { deadshrub: 0.1 }, radius: 40,
        mask: (x, z) => {
          const d = shoreD(x, z);
          return d > 0.9 && d < 9 && yardDist(x, z) > 3.2 && Math.hypot(x - CABIN.x, z - CABIN.z) > 5.5
            && FX.noise1(x * 0.31 - z * 0.17, 91) + 0.6 * FX.noise1(z * 0.29 + x * 0.11, 92) > 0.35 ? 1 : 0;
        },
      },
      trees: {
        species: { spruce: 6, pine: 1.05 }, snow: 0.74, saplings: false, inner: 18.5, radius: 150, spacing: 3.3, coverage: 0.5, seed: 3, scale: 0.6,
        corridor: { from: [0.3, 14], to: [-1.5, -100], width: 6 }, avoid: [[CABIN.x, CABIN.z, 5.6]],
        mask: (x, z) => (shoreD(x, z) > 1.1 && yardDist(x, z) > 4.2
          && FX.noise1(x * 0.11 + z * 0.037, 71) + 0.7 * FX.noise1(z * 0.13 - x * 0.05, 72) > -0.3 ? 1 : 0),
        positions: [[-13.6, -12.4, 'spruce', 0.52], [-20.5, -31.5, 'spruce', 0.82], [-16.8, -34.5, 'spruce', 0.62], [-9.6, -35.5, 'spruce', 0.7],
          [-9.2, -31.6, 'spruce', 0.52], [-24.0, -26.0, 'spruce', 0.72], [-18.6, -23.0, 'pine', 0.55], [-7.4, -22.4, 'spruce', 0.34],
          [11.9, -13.6, 'spruce', 0.46], [15.6, -12, 'spruce', 0.62], [13.8, -15.8, 'pine', 0.5], [14.0, -7.6, 'spruce', 0.3], [17.0, -9.4, 'spruce', 0.46], [11.2, -12.6, 'spruce', 0.3],
          [62.0, 34.0, 'log', 0.62, 0.35], [10.6, -27.0, 'spruce', 0.86, 2.32], [13.4, -31.0, 'spruce', 0.62, 3.628], [17.5, -37.0, 'spruce', 0.95, 4.254], [9.0, -41.0, 'spruce', 0.5, 3.799], [23.0, -30.0, 'spruce', 0.74, 5.335],
          [-4.8, -68.0, 'spruce', 0.92, 0.6], [-6.2, -72.0, 'spruce', 1.15, 2.1], [-3.4, -74.5, 'spruce', 0.84, 4.4], [3.6, -71.0, 'spruce', 0.9, 1.3], [4.8, -77.0, 'spruce', 1.08, 5.2],
          [-3.6, -90.5, 'spruce', 0.74, 0.3], [-1.9, -93.0, 'spruce', 1.02, 2.8], [3.1, -90.0, 'spruce', 0.66, 4.9], [4.6, -92.5, 'spruce', 0.95, 1.7], [2.2, -99.0, 'spruce', 0.8, 3.3],
          [-5.4, -99.5, 'spruce', 0.9, 5.6], [-0.4, -105.0, 'spruce', 0.7, 0.9], [6.8, -103.0, 'spruce', 1.08, 4.0], [0.9, -111.0, 'spruce', 0.92, 2.0]],
      },
      frostCabin: {},
    };
  }

  FX.glsl.frost_sky = `
#include <sky>
uniform sampler2D uAurora;
vec3 frostSky(vec3 d){
  vec3 col = fxSky(d);
  if (d.y > -0.01){
    float az = atan(d.x, -d.z), el = asin(clamp(d.y, -1.0, 1.0));
    float land = fxRidges(d).a, open = 1.0 - land;
    if (land > 0.01){
      vec3 side = normalize(vec3(-d.z, 0.0, d.x)) * 0.0028, rise = vec3(0.0, 0.0021, 0.0);
      vec4 r1 = fxRidges(normalize(d + side + rise)), r2 = fxRidges(normalize(d - side - rise)), r3 = fxRidges(normalize(d + side - rise)), r4 = fxRidges(normalize(d - side + rise));
      vec4 all_ = vec4(col * land, land) * 0.26 + (vec4(r1.rgb * r1.a, r1.a) + vec4(r2.rgb * r2.a, r2.a) + vec4(r3.rgb * r3.a, r3.a) + vec4(r4.rgb * r4.a, r4.a)) * 0.185;
      float crisp_ = 0.12 + 0.5 * smoothstep(0.4, 0.62, noiseT(d * vec3(2.7, 4.3, 2.7) + 0.3).b);
      col = mix(col, mix(all_.rgb / max(all_.a, 1e-3), col, crisp_), land);
      col = mix(col, vec3(0.017, 0.043, 0.052), land * mix(0.46, 0.2, smoothstep(0.02, 0.2, el)));
    }
    col += textureLod(uAurora, vec2(az / TAU + 0.5, sqrt(clamp((el + 0.02) / 1.37, 0.0, 1.0))), 0.0).rgb * open;
    float dz = az - 0.55;
    col += vec3(0.026, 0.006, 0.026) * exp(-max(d.y, 0.0) * 9.0) * (0.3 + 0.7 * exp(-dz * dz * 1.4)) * open;
    col += vec3(0.006, 0.03, 0.027) * exp(-max(d.y, 0.0) * 13.0) * open;
  }
  return col;
}
`;
  const SKY = `
#include <frost_sky>
#include <camera>
out vec4 o;
void main(){ o = vec4(frostSky(rayDir(gl_FragCoord.xy)), 1.0); gl_FragDepth = 1.0; }`;

  const HEARTH = `
#include <common>
#include <noise>
#include <camera>
#include <scenedepth>
uniform float uPhaseT;
uniform vec3 uChimney, uWin, uFogCol;
out vec4 o;
${LAKE_GLSL}
float fogAt(vec3 p){
  float r = length(p.xz);
  if (p.y >= 3.9 || p.z >= -10.0 || r >= 118.0) return 0.0;
  float land = max(smoothstep(0.6, 5.0, shoreD(p.xz)), smoothstep(26.0, 44.0, r));
  float band = land * smoothstep(-10.0, -19.0, p.z) * smoothstep(118.0, 70.0, r);
  if (band <= 0.0) return 0.0;
  vec2 q = p.xz * vec2(0.07, 0.11) + 0.22 * vec2(cos(uPhaseT), sin(uPhaseT));
  float n = fbm2(q, 4) + 0.35 * fbm2(q * 3.1 + 7.0, 3) - 0.175;
  return band * smoothstep(0.3, 0.66, n) * exp(-max(p.y - 0.15, 0.0) / (0.75 + 1.1 * smoothstep(20.0, 80.0, r))) * smoothstep(3.9, 2.2, p.y);
}
float puffs(vec2 uv){
  float a = fract(uPhaseT / TAU * 3.0), b = fract(a + 0.5), wa = 1.0 - abs(2.0 * a - 1.0);
  float na = fbm(vec3(uv.x, uv.y - a * 3.4, 3.0), 4), nb = fbm(vec3(uv.x + 5.3, uv.y - b * 3.4 + 1.7, 9.0), 4);
  return mix(nb, na, wa);
}
void main(){
  vec3 rd = rayDir(gl_FragCoord.xy);
  float surf = sceneDistance(gl_FragCoord.xy / uViewport);
  vec3 col = vec3(0.0); float alpha = 0.0;

  float top = 3.9, t1 = surf;
  if (rd.y > 1e-4) t1 = min(t1, (top - uCamPos.y) / rd.y);
  t1 = min(t1, 110.0);
  float t0 = rd.z < -1e-3 ? max((-10.0 - uCamPos.z) / rd.z, 0.0) : 1e5;
  if (t1 > t0){
    float seg = t1 - t0, ds = max(seg / 22.0, min(seg / 6.0, 4.5)), od = 0.0;
    for (int i = 0; i < 22; i++){
      float from = ds * float(i), len = min(ds, seg - from);
      if (len <= 1e-3) break;
      od += fogAt(uCamPos + rd * (t0 + from + len * 0.5)) * len;
    }
    float a = (1.0 - exp(-od * 0.19)) * 0.85;
    if (a > 0.001){
      vec3 w = uWin - uCamPos; float wt = dot(w, rd); float wh = length(w - rd * wt);
      vec3 fc = uFogCol + vec3(0.09, 0.04, 0.008) * exp(-wh * 0.45) * step(0.0, wt);
      col = fc * a; alpha = a;
    }
  }

  float st = dot((uChimney - uCamPos).xz, rd.xz) / max(dot(rd.xz, rd.xz), 1e-4);
  if (st > 0.0 && st < surf){
    vec3 sp = uCamPos + rd * st - uChimney;
    float hh = sp.y;
    if (hh > -0.05 && hh < 4.6){
      float side = dot(sp.xz, normalize(vec2(-rd.z, rd.x)));
      float lean = hh * hh * 0.14 + 0.13 * sin(hh * 2.1 - uPhaseT * 6.0) * hh;
      float wd = 0.1 + hh * 0.25;
      vec2 uv = vec2((side - lean) / (0.22 + hh * 0.12), hh * 1.6);
      float puff = puffs(uv);
      float a = exp(-sq((side - lean) / wd)) * smoothstep(-0.05, 0.25, hh) * smoothstep(4.6, 1.0, hh) * smoothstep(0.26, 0.74, puff);
      a = saturate(a * 0.9);
      vec3 sc = uFogCol * 1.4 + vec3(0.035, 0.038, 0.045) + vec3(0.12, 0.048, 0.01) * exp(-hh * 3.5);
      col = sc * a + col * (1.0 - a);
      alpha = a + alpha * (1.0 - a);
    }
  }
  vec3 wdir = uWin - uCamPos; float wt = dot(wdir, rd);
  float wh = length(wdir - rd * wt);
  col += vec3(0.03, 0.012, 0.0025) * exp(-wh * 1.7) * step(0.0, wt) * smoothstep(wt - 2.0, wt + 0.6, surf);
  o = vec4(col, alpha);
}`;

  const AURORA = `
#include <common>
#include <noise>
uniform vec2 uViewport;
uniform float uPhaseT;
out vec4 o;
vec3 auroraTint(float h, float layer){
  vec3 g = vec3(0.16, 0.9, 0.42), c = vec3(0.07, 0.48, 0.74), m = vec3(0.52, 0.24, 0.7);
  vec3 col = mix(mix(g, c, smoothstep(0.08, 0.45, h) * 0.75), m, smoothstep(0.3, 0.85, h) * 0.9);
  if (layer == 2.0) col = mix(col, m, 0.45);
  if (layer == 1.0) col = mix(col, c, 0.3);
  return col;
}
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  float az = (uv.x - 0.5) * TAU;
  float el = uv.y * uv.y * 1.37 - 0.02;
  vec2 loopv = vec2(cos(uPhaseT), sin(uPhaseT));
  vec3 col = vec3(0.0);
  az += el * 0.22 * sin(az - 0.6);
  for (int i = 0; i < 4; i++){
    float fi = float(i);
    float base = i == 0 ? 0.135 : (i == 1 ? 0.215 : (i == 2 ? 0.34 : 0.095));
    float amp = i == 0 ? 0.13 : (i == 1 ? 0.12 : (i == 2 ? 0.1 : 0.07));
    float str = i == 0 ? 0.42 : (i == 1 ? 0.3 : (i == 2 ? 0.14 : 0.16));
    vec2 c = vec2(cos(az), sin(az));
    float warp = fbm2(c * (2.3 + fi * 0.7) + fi * 13.1 + loopv * 0.12, 4) - 0.47;
    float a2 = az + warp * 0.35 + 0.05 * sin(az * (7.0 + fi * 2.0) + uPhaseT * (1.0 + fi) + fi * 2.0);
    vec2 c2 = vec2(cos(a2), sin(a2));
    float e0 = base + (fbm2(c2 * (1.6 + 0.45 * fi) + vec2(fi * 7.7, 3.0) + loopv.yx * 0.09, 4) - 0.47) * amp * 2.0;
    e0 += (vnoise(vec3(c2 * 11.0 + fi * 3.0, loopv.x * 1.5)) - 0.5) * 0.03 + (vnoise(vec3(c2 * 31.0 + fi * 7.0, loopv.y * 2.0)) - 0.5) * 0.012;
    float y = el - e0;
    if (y < -0.4 || y > 0.55) continue;
    float a3 = a2 + (vnoise(vec3(c2 * 9.0 + fi * 5.0, loopv.x)) - 0.5) * 0.09 + (vnoise(vec3(c2 * 23.0 + fi, loopv.y)) - 0.5) * 0.032;
    vec2 c3 = vec2(cos(a3), sin(a3));
    float n1 = vnoise(vec3(c3 * 42.0 + fi * 19.0, el * 1.6 + loopv.x * 0.5));
    float n2 = vnoise(vec3(c3 * 118.0 + fi * 41.0, el * 2.5 + loopv.y * 0.8));
    float rays = n1 * 0.62 + n2 * 0.38;
    rays = smoothstep(0.2, 0.85, rays) * (0.6 + 0.7 * smoothstep(0.2, 0.8, vnoise(vec3(c2 * 13.0 + fi * 23.0, loopv.y * 1.3))));
    float len = 0.035 + 0.115 * fbm2(c3 * 5.0 + fi * 3.0 + loopv * 0.2, 3) * (0.6 + 0.7 * rays);
    float softHem = i == 0 || i == 3 ? 0.026 : 0.085;
    float prof = smoothstep(-softHem, softHem * 0.45, y) * exp(-max(y, 0.0) / len);
    float rim = (i == 0 || i == 3 ? 1.0 : 0.15) * exp(-sq((y - 0.006) / 0.017)) * smoothstep(0.28, 0.72, vnoise(vec3(c2 * 6.0 + fi * 11.0, loopv.x * 2.0)));
    float patchy = smoothstep(0.28, 0.68, fbm2(c2 * 1.7 + fi * 5.0 + loopv * 0.14, 3));
    if (i == 1) patchy = 0.1 + 0.9 * patchy;
    float fold = 1.0 + 0.75 * pow(abs(sin(a2 * (5.0 + fi) + warp * 9.0)), 5.0);
    float broad = 0.52 + 1.2 * smoothstep(0.32, 0.7, vnoise(vec3(c2 * 3.4 + fi * 3.1, loopv.x * 0.9)));
    float I = (prof * (0.26 + 0.98 * rays) + rim * (0.4 + 0.6 * rays)) * patchy * fold * str * (broad * 1.35 - 0.3);
    col += auroraTint(saturate(y / (len * 2.6)), fi) * I;
    col += vec3(0.004, 0.03, 0.026) * str * (0.2 + 0.8 * patchy) * exp(-abs(y - 0.03) / (y < 0.03 ? 0.13 : 0.08)) * smoothstep(-0.4, -0.14, y);
    col += vec3(0.085, 0.022, 0.125) * str * (0.1 + 0.9 * patchy) * broad * (0.35 + 0.75 * rays) * smoothstep(0.015, 0.12, y) * exp(-max(y - 0.09, 0.0) / 0.12);
    col += vec3(0.3, 0.05, 0.16) * (i == 0 ? 1.0 : 0.2) * str * exp(-sq((y + 0.005) / 0.0075)) * rays * patchy * smoothstep(0.4, 0.72, fbm2(c2 * 3.1 + fi * 2.0 - loopv * 0.2, 3)) * 2.0;
  }
  col *= smoothstep(-0.01, 0.07, el);
  o = vec4(col, 1.0);
}`;

  const SKY_MIX = `
uniform sampler2D uA, uB;
uniform float uMix;
uniform vec2 uViewport;
out vec4 o;
void main(){ vec2 uv = gl_FragCoord.xy / uViewport; o = mix(textureLod(uA, uv, 0.0), textureLod(uB, uv, 0.0), uMix); }`;

  const ENVMAP = `
#include <noise>
#include <frost_sky>
uniform vec2 uViewport;
uniform vec3 uCoreCol, uGroundGlow, uMoonDir, uMoonCol;
out vec4 o;
vec3 shore(vec3 d){
  vec3 col = frostSky(d);
  float az = atan(d.x, -d.z), el = asin(clamp(d.y, -1.0, 1.0));
  float top = 0.05 + 0.07 * vnoise2(vec2(az * 9.0, 1.0)) * vnoise2(vec2(az * 47.0, 5.0));
  col = mix(col, vec3(0.008, 0.02, 0.031), smoothstep(top + 0.035, top - 0.02, el));
  col = mix(col, vec3(0.03, 0.055, 0.085) * (0.8 + 0.4 * fbm2(vec2(az * 14.0 + el * 23.0, el * 31.0 - az * 5.0), 4)), smoothstep(0.045, -0.01, el));
  float dc = az + 0.53;
  col += vec3(0.22, 0.13, 0.06) * exp(-dc * dc * 250.0 - sq(el - 0.03) * 900.0);
  return col;
}
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  float az = (uv.x - 0.5) * TAU, el = (uv.y - 0.5) * PI;
  vec3 d = vec3(sin(az) * cos(el), sin(el), -cos(az) * cos(el));
  vec3 col;
  if (el >= 0.0) col = shore(d);
  else {
    float f = 0.04 + 0.96 * pow(1.0 - saturate(-d.y), 4.0);
    col = frostSky(normalize(vec3(d.x, max(-d.y, 0.16), d.z))) * f * smoothstep(0.03, 0.34, -d.y) + vec3(0.002, 0.008, 0.013);
    col += vec3(0.022, 0.04, 0.06) * smoothstep(0.16, 0.0, -d.y);
    col += uGroundGlow * smoothstep(0.0, -0.7, d.y);
  }
  float moon = max(dot(d, uMoonDir), 0.0);
  col += uMoonCol * (pow(moon, 700.0) * 7.0 + pow(moon, 60.0) * 0.55);
  float k1 = max(dot(d, normalize(vec3(-0.78, 0.32, 0.54))), 0.0);
  col += vec3(0.5, 0.72, 0.9) * smoothstep(0.82, 0.98, k1) * 0.5;
  float k2 = max(dot(d, normalize(vec3(0.86, 0.12, 0.5))), 0.0);
  col += vec3(0.2, 0.55, 0.55) * smoothstep(0.86, 0.99, k2) * 0.28;
  float k4 = max(dot(d, normalize(vec3(-0.95, 0.06, -0.1))), 0.0);
  col += vec3(1.0, 0.45, 0.16) * pow(k4, 40.0) * 0.45;
  o = vec4(col, 1.0);
}`;

  const BREACH = (() => {
    const rnd = FX.rng(2718);
    return Array.from({ length: 13 }, (_, i) => {
      const a = ((i + (rnd() - 0.5) * 0.75) / 13) * TAU, r = 0.46 + rnd() * 0.34 + (rnd() < 0.25 ? 0.2 : 0);
      return `vec2(${(Math.cos(a) * r).toFixed(3)}, ${(Math.sin(a) * r * 0.85).toFixed(3)})`;
    });
  })();
  const EVENT_ICE = `
uniform vec4 uBreach;
uniform vec4 uSpireA[10];
uniform vec4 uSpireB[10];
uniform vec4 uScratch[16];
const vec2 BR[13] = vec2[13](${BREACH.join(', ')});
float holeSD(vec2 p){
  float d = dot(p - BR[0], p - BR[0]), s = 1.0;
  for (int i = 0, j = 12; i < 13; j = i, i++){
    vec2 e = BR[j] - BR[i], w = p - BR[i];
    vec2 b = w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
    d = min(d, dot(b, b));
    bvec3 c = bvec3(p.y >= BR[i].y, p.y < BR[j].y, e.x * w.y > e.y * w.x);
    if (all(c) || all(not(c))) s = -s;
  }
  return s * sqrt(d);
}
float spireShade(vec3 p){
  float sh = 0.0;
  for (int i = 0; i < 10; i++){
    vec4 A = uSpireA[i], B = uSpireB[i];
    if (B.w <= 0.0) continue;
    vec3 ax = B.xyz - A.xyz, w0 = p - A.xyz;
    float far = ax.y * 3.5 + 1.0;
    if (dot(w0.xz, w0.xz) > far * far) continue;
    float b = dot(uMoonDir, ax), c = dot(ax, ax), d = dot(uMoonDir, w0), e = dot(ax, w0);
    float den = c - b * b;
    float u = den > 1e-5 ? clamp((e - b * d) / den, 0.0, 1.0) : 0.0;
    float s = max(b * u - d, 0.0);
    float dist = length(w0 + uMoonDir * s - ax * u);
    float R = A.w * (1.0 - 0.6 * u);
    sh = max(sh, B.w * smoothstep(R * 1.7 + s * 0.02, R * 0.45, dist) * smoothstep(0.03, 0.15, s));
  }
  return sh;
}
vec3 eventIce(vec3 col, vec3 p, vec3 rd, float t, float fw, vec3 v){
  vec3 Lc = uCorePos - p; float dc2 = dot(Lc, Lc); vec3 L = Lc * inversesqrt(dc2);
  float r = length(p.xz);
  vec3 onIce = uMoonCol * max(uMoonDir.y, 0.0) * 1.4 + AMB * 3.5 + clusterLight(p, vec3(0.0, 1.0, 0.0));
  float mark = 0.0;
  for (int i = 0; i < 16; i++){
    vec4 s = uScratch[i];
    if (s == vec4(0.0)) continue;
    vec2 ab = s.zw - s.xy;
    float h = clamp(dot(p.xz - s.xy, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    float along = h * length(ab);
    float sway = (vnoise2(vec2(along * 7.0, float(i) * 7.3)) - 0.5) * 0.05 + (vnoise2(vec2(along * 29.0, float(i) * 3.1)) - 0.5) * 0.014;
    float d = length(p.xz - s.xy - ab * h + vec2(ab.y, -ab.x) / max(length(ab), 1e-4) * sway);
    float on = 1.0 - smoothstep(0.004, 0.013 + fw * 0.8, d);
    if (on > 0.0) mark = max(mark, on * smoothstep(0.34, 0.66, vnoise2(p.xz * 23.0 + float(i))) * smoothstep(0.3, 0.55, vnoise2(vec2(along * 4.5, float(i) * 11.0))) * (0.35 + 0.65 * h));
  }
  col += vec3(0.62, 0.77, 0.93) * onIce * 0.24 * mark * uScar;
  float shade = spireShade(p);
  col *= 1.0 - 0.48 * shade;
  for (int i = 0; i < 10; i++){
    vec4 A = uSpireA[i];
    if (uSpireB[i].w <= 0.0) continue;
    vec2 d = p.xz - A.xz;
    col *= 1.0 - 0.34 * uSpireB[i].w * exp(-dot(d, d) / sq(A.w * 1.7));
  }
  if (shade > 0.02){
    vec2 md = normalize(uMoonDir.xz), mp = vec2(dot(p.xz, md), dot(p.xz, vec2(-md.y, md.x)));
    float thread = 1.0 - abs(vnoise2(vec2(mp.x * 2.2, mp.y * 17.0) + (vnoise2(p.xz * 5.0) - 0.5) * 1.4) * 2.0 - 1.0);
    col += vec3(0.16, 0.6, 0.72) * uMoonCol * smoothstep(0.78, 0.97, thread) * smoothstep(0.02, 0.35, shade) * smoothstep(0.35, 0.7, vnoise2(p.xz * 2.7 + 9.0)) * 0.32;
  }
  if (uBreach.w > 0.001 && uBreach.z < 0.0 && r < 2.6){
    float nz = fbm2(p.xz * 3.7 + 11.0, 5);
    float grow = smoothstep(0.03, -0.09, r * 0.55 + (nz - 0.5) * 2.4 - uBreach.w * 0.66);
    float grain = smoothstep(0.35, 0.75, fbm2(p.xz * 31.0, 4));
    vec3 hoar = vec3(0.6, 0.76, 0.92) / PI * (onIce + uCoreCol / (1.0 + dc2 * 1.3) * 0.45);
    col = mix(col, hoar * (0.45 + 1.0 * grain), grow * (0.04 + 0.28 * grain) * uBreach.w);
  }
  if (uBreach.x > 0.001 && r < 1.9){
    float open = max(uBreach.x, 0.05);
    float sd = holeSD(p.xz / open) * open + (fbm2(p.xz * 8.0, 3) - 0.5) * 0.13 + (vnoise2(p.xz * 37.0) - 0.5) * 0.035;
    float aa = fw * 1.1 + 0.004, pres = uBreach.y;
    float water = smoothstep(aa, -aa, sd) * pres;
    if (water > 0.001){
      float amp = 0.07 + 0.36 * exp(-max(uBreach.z, 0.0) * 0.7);
      vec2 g = vec2(vnoise(vec3(p.xz * 8.0, uTime * 2.4)), vnoise(vec3(p.xz * 8.0 + 5.2, uTime * 2.4))) - 0.5;
      g += (vec2(vnoise(vec3(p.xz * 19.0 + 3.1, uTime * 4.1)), vnoise(vec3(p.xz * 19.0 + 9.7, uTime * 4.1))) - 0.5) * 0.6;
      vec3 nw = normalize(vec3(g.x * amp * 1.7, 1.0, g.y * amp * 1.7));
      float NoV = max(dot(nw, v), 1e-3);
      float F = 0.02 + 0.98 * pow(1.0 - NoV, 5.0);
      vec2 ruv = gl_FragCoord.xy / uViewport;
      vec2 wuv = vec2(ruv.x, 1.0 - ruv.y) + nw.xz * vec2(0.16, -0.26) / (1.0 + t * 0.08);
      vec3 refl = textureLod(uReflW, wuv, 0.0).rgb;
      vec4 cr = textureLod(uRefl, ruv + nw.xz * 0.14 / (1.0 + t * 0.08), 0.0);
      refl = refl * (1.0 - cr.a) + cr.rgb;
      vec3 w = vec3(0.0002, 0.0012, 0.0022) + refl * min(F * 1.3 + 0.012, 1.0);
      w += shadeGGX(nw, v, L, vec3(0.0), 0.09, vec3(0.02)) * uCoreCol / (1.0 + dc2 * 0.6) * 0.16;
      w += shadeGGX(nw, v, uMoonDir, vec3(0.0), 0.09, vec3(0.02)) * uMoonCol * 1.4;
      float sl = fbm2(p.xz * 13.0 + vec2(uTime * 0.09, -uTime * 0.05) + g * 0.5, 4);
      float brash = smoothstep(0.585, 0.64, sl) * smoothstep(-0.005, -0.06, sd);
      vec3 wetIce = vec3(0.55, 0.7, 0.86) * (0.35 + 1.0 * vnoise2(p.xz * 61.0)) / PI * (onIce + uCoreCol / (1.0 + dc2 * 2.0) * 0.5);
      col = mix(col, mix(w, wetIce + w * 0.4, brash * 0.85), water);
    }
    float lip = smoothstep(0.085, 0.0, sd) * smoothstep(-aa * 2.0, 0.012, sd);
    float crumb = smoothstep(0.32, 0.7, fbm2(p.xz * 22.0, 4));
    vec3 crushed = vec3(0.62, 0.76, 0.92) * (0.3 + 1.0 * vnoise2(p.xz * 68.0)) / PI * (onIce + uCoreCol / (1.0 + dc2 * 1.5) * 0.3);
    col = mix(col, crushed * 1.15, lip * (0.3 + 0.7 * crumb) * pres);
    col *= 1.0 - 0.3 * smoothstep(0.42, 0.07, sd) * smoothstep(0.02, 0.06, sd) * pres;
  }
  return col;
}
`;

  const MEDIUM = `
#include <fxdetail>
uniform float uDensity;
uniform vec3 uAlbedo;
uniform vec3 uGlowPos, uGlowCol;
void fxMedium(vec4 s, vec3 p, float n, out float sigmaT, out vec3 albedo, out vec3 emission){
  float m = smoothstep(0.02, 0.55, s.z);
  float low = smoothstep(0.66, 0.03, p.y);
  float wisp = mix(0.0, 2.3, smoothstep(0.38, 0.72, fxDetail.x)) * (0.4 + 1.2 * smoothstep(0.2, 0.75, fxDetail.y));
  sigmaT = uDensity * m * (0.15 + min(s.z, 1.2)) * (0.1 + 0.9 * low) * wisp * (1.0 - 0.6 * smoothstep(1.6, 4.0, p.z));
  albedo = uAlbedo * (0.82 + 0.36 * fxDetail.w);
  vec3 L = p - uGlowPos;
  emission = uGlowCol / (1.0 + dot(L, L) * 1.1) * sigmaT * (0.25 + 1.5 * fxDetail.x * fxDetail.x);
}
`;

  const SOURCE = `
uniform vec4 uEmA[16];
uniform vec4 uEmB[16];
void fxSource(vec3 p, float t, float dt, vec3 vel, inout vec4 s, inout vec3 addVel, inout float expand){
  if (p.y > 1.3) return;
  float n = gnoise(vec3(p.xz * 2.9, t * 1.6));
  float n2 = gnoise(vec3(p.xz * 6.7 + 7.0, p.y * 5.0 + t * 2.3));
  float patchy = smoothstep(-0.22, 0.45, n + 0.7 * n2);
  for (int i = 0; i < 16; i++){
    vec4 A = uEmA[i];
    if (A.w <= 0.0) continue;
    vec3 d = (p - A.xyz) / A.w;
    d.y *= 1.5;
    float q = dot(d, d);
    if (q > 3.0) continue;
    float m = exp(-q * 1.5) * patchy;
    vec4 B = uEmB[i];
    s.z += m * B.w * dt * 9.0;
    addVel += (B.xyz + vec3(n2, 0.0, n) * 0.35 - vel) * m * min(1.0, dt * 9.0);
  }
}
`;

  const ENV = `
#include <worldlight>
#include <color>
${MEDIUM}
#include <volumeview>
${LAKE_GLSL}
uniform float uTime, uPhaseT;
uniform vec3 uMoonDir, uMoonCol;
uniform sampler2D uFrost, uCrack, uImpact, uRefl, uReflW;
uniform vec4 uDebris[48];
uniform vec4 uFeet[${MAX_CLUS}];
uniform vec4 uFall[${MAX_CLUS}];
uniform vec4 uRocks[${ICE_ROCKS.length}];
uniform float uPixAng, uDissolve, uScar, uAO, uMistOn, uNova, uCharge, uCreak;
uniform vec2 uPowder;
uniform vec3 uCorePos, uCoreCol;
uniform vec4 uClus[${MAX_CLUS}];
uniform vec4 uClusCol[${MAX_CLUS}];

const float FROST_EXT = ${FROST_EXT.toFixed(1)};
const float CRACK_EXT = ${CRACK_EXT.toFixed(1)};
const float ARR_T0 = ${ARR_T0.toFixed(2)}, ARR_SPAN = ${ARR_SPAN.toFixed(2)};
uniform vec3 uAmbLake;
#define AMB uAmbLake
uniform float uScourAmt;
uniform vec2 uSquall;
uniform vec3 uAurFill;

vec3 clusterLight(vec3 p, vec3 n){
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${MAX_CLUS}; i++){
    vec4 c = uClus[i];
    if (c.w <= 0.0) continue;
    vec3 L = vec3(c.x, 0.35 + c.z, c.y) - p;
    float d2 = dot(L, L);
    sum += uClusCol[i].rgb * c.w * max(dot(n, L) / sqrt(d2), 0.0) / (1.0 + d2 * 5.0);
  }
  return sum;
}
float clusterAO(vec2 q){
  float ao = 1.0;
  for (int i = 0; i < ${MAX_CLUS}; i++){
    vec4 c = uClus[i];
    if (c.w <= 0.0) continue;
    vec2 d = q - c.xy;
    ao *= 1.0 - 0.45 * c.w * exp(-dot(d, d) / (c.z * c.z * 1.6));
  }
  return ao;
}
float sparkle(vec2 p, float cells, vec3 v, vec3 l, float fw){
  vec2 g = p * cells;
  vec3 h = hashI3(ivec3(ivec2(floor(g)), 77));
  vec3 m = normalize(vec3(h.x - 0.5, 0.42, h.y - 0.5));
  float s = pow(max(dot(reflect(-v, m), l), 0.0), 260.0);
  float dotm = smoothstep(0.5, 0.12, length(fract(g) - 0.5));
  return s * dotm * step(0.55, h.z) * saturate(1.0 / (fw * cells * 1.2 + 0.4));
}

float tuft(vec2 p, float cell, float chance, int seed, float fw, out vec2 lean){
  lean = vec2(0.0);
  vec2 g = p / cell, ci = floor(g);
  vec3 h = hashI3(ivec3(ivec2(ci), seed));
  float aa = fw / cell * 1.4, mean = chance * 0.09;
  if (aa > 0.55) return mean;
  if (h.x > chance) return mix(0.0, mean, smoothstep(0.3, 0.55, aa));
  vec3 h2 = hashI3(ivec3(ivec2(ci), seed + 1));
  vec2 e = g - ci - (0.32 + 0.36 * h.yz) + (vec2(vnoise2(p / cell * 4.0), vnoise2(p / cell * 4.0 + 19.0)) - 0.5) * 0.2 + 1e-4;
  float ang = 0.62 + (h2.x - 0.5) * 3.4;
  vec2 ax = vec2(cos(ang), sin(ang));
  float len = 0.2 + 0.42 * h2.y * h2.y;
  float a = dot(e, ax) + len * 0.45, b = dot(e, vec2(-ax.y, ax.x));
  float u = a / len;
  float wide = len * (0.04 + 0.42 * saturate(u)) * (0.45 + 1.1 * vnoise2(vec2(u * 4.0, h.y * 37.0)));
  float tip = 1.0 + (vnoise2(vec2(b / len * 11.0, h.z * 53.0)) - 0.5) * 0.75;
  float body = smoothstep(-aa, aa, wide - abs(b)) * smoothstep(-aa, aa + 0.03, a) * smoothstep(tip + aa / len, tip - 0.3, u);
  float barb = smoothstep(0.34, 0.68, vnoise2(vec2((a - abs(b) * 1.1) / len * 10.0 + h.y * 29.0, sign(b) * 3.7 + h.z * 11.0)));
  float spine = smoothstep(0.02 + aa, 0.004, abs(b)) * step(0.0, a) * smoothstep(0.95, 0.5, u);
  float grain = smoothstep(0.66, 0.86, vnoise2(p * 95.0 + h.yz * 7.0)) * smoothstep(len * 0.95, len * 0.3, length(e)) * 0.7;
  float c = saturate(max(body * (0.22 + 0.78 * barb), spine * 0.85) + grain);
  lean = e / max(len * 0.6, 0.05);
  return mix(c, mean, smoothstep(0.3, 0.55, aa));
}
vec3 methane(vec2 pxz, vec2 par, float fw){
  vec3 sum = vec3(0.0);
  float through = 1.0;
  for (int l = 0; l < 4; l++){
    float fl = float(l);
    vec2 at = pxz + par * (0.012 + fl * 0.085);
    vec2 q = rot2(0.4) * (at + (vec2(vnoise2(at * 1.7), vnoise2(at * 1.7 + 31.0)) - 0.5) * 0.3) * 5.2;
    ivec2 ci = ivec2(floor(q));
    float aa = fw * 5.2 * 1.2 + 0.008;
    float layerA = 0.0, layerL = 0.0;
    float k7 = saturate(1.8 - fw * 5.2 * 7.0 * 4.0), k23 = saturate(1.6 - fw * 5.2 * 23.0 * 2.0);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
      ivec2 cc = ci + ivec2(i, j);
      vec3 h = hashI3(ivec3(cc, 31));
      if (h.x > 0.6) continue;
      vec3 hl = hashI3(ivec3(cc, 67 + l));
      vec2 c = vec2(cc) + 0.15 + 0.7 * h.yz + (hl.xy - 0.5) * 0.2;
      float big = fract(h.x * 13.7 + hl.z * 0.45);
      float rad = 0.03 + 0.42 * big * big * big * big + 0.05 * hl.z;
      vec2 e = q - c;
      if (dot(e, e) > sq(rad * 1.35 + aa)) continue;
      vec2 mid = rot2(-0.4) * c / 5.2;
      float clus = vnoise2(mid * 0.8 + 5.0) * 0.75 + vnoise2(mid * 2.6) * 0.4 - 0.1
                 + 0.3 * exp(-dot(mid - vec2(-1.1, 3.0), mid - vec2(-1.1, 3.0)) * 0.9) + 0.28 * exp(-dot(mid - vec2(1.4, 2.8), mid - vec2(1.4, 2.8)) * 0.8);
      if (h.x > smoothstep(0.5, 0.76, clus) * 0.6) continue;
      vec2 es = rot2(hl.x * 6.2831853) * e * vec2(1.0, 1.0 + 0.55 * hl.y);
      float d = length(es) + (vnoise2(q * 4.5 + fl * 9.0) - 0.5) * rad * 0.95 + (vnoise2(q * 11.0 + fl * 5.0) - 0.5) * rad * 0.5 + (vnoise2(q * 19.0 + fl) - 0.5) * 0.016;
      float soft = aa + rad * (0.34 + 0.16 * fl);
      float disc = smoothstep(rad + soft, rad - soft, d) * saturate(rad / aa * 1.5);
      float core = 0.45 + 0.75 * smoothstep(rad, rad * 0.1, d);
      float milk = (0.12 + 1.45 * mix(0.45, smoothstep(0.2, 0.85, vnoise2(q * 7.0 + fl * 3.0 + h.z * 9.0)), k7))
                 * (0.82 + 0.45 * mix(0.27, smoothstep(0.55, 0.75, vnoise2(q * 23.0 + fl)), k23));
      float v_ = 0.46 * milk * core * disc;
      if (v_ > layerL){ layerL = v_; layerA = disc; }
    }
    sum += through * layerL * mix(vec3(0.95, 0.98, 1.0), vec3(0.18, 0.48, 0.95), fl / 3.0) * (1.0 - fl * 0.19);
    through *= 1.0 - 0.55 * layerA;
  }
  return sum;
}
float gFoot = 0.0;
float rimeTop(vec2 q, float c, float fw){
  float a = vnoise2(q * 13.0 + 3.0) * 0.4 + vnoise2(rot2(0.7) * q * 41.0 + 9.0) * 0.34
          + mix(0.5, vnoise2(rot2(1.9) * q * 108.0), saturate(1.7 - fw * 110.0)) * 0.26;
  return saturate((a - 0.72 + 0.5 * c) / 0.46);
}
float driftCover(vec2 q, vec2 wp, out float drift){
  float fine = saturate(1.0 - gFoot * 5.0);
  vec2 dp = rot2(0.62) * wp * vec2(0.62, 1.0) + 2.0;
  drift = fine > 0.0 ? fbm2(dp, 5) : 0.0;
  if (fine < 1.0) drift = mix(fbm2(dp, 3) + 0.047, drift, fine);
  float farW = smoothstep(-7.0, -18.0, q.y);
  if (farW > 0.0) drift = mix(drift, fbm2(wp * vec2(0.16, 0.22) + vec2(4.0, 1.0), 4) + 0.035, farW);
  float edge = drift + 0.13 * fine * (fbm2(wp * 6.0, 4) - 0.4) + 0.03 * fine * (vnoise2(rot2(0.85) * wp * vec2(9.0, 13.0)) - 0.5)
             + 0.14 * saturate(1.0 - gFoot * 2.0) * (fbm2(q * 1.5 + 31.0, 3) - 0.49)
             + fine * (0.13 * (vnoise2(q * vec2(9.0, 2.0) + vec2(3.0, 5.0)) - 0.5) + 0.075 * (vnoise2(q * vec2(23.0, 5.0) + vec2(0.0, 9.0)) - 0.5));
  float soft = min(gFoot * 0.12, 0.045);
  float cov = smoothstep(0.577 - soft, 0.63 + soft, edge) * (0.66 + 0.34 * smoothstep(0.62, 0.71, edge)) * smoothstep(2.2, 5.0, length(q) + drift)
            * (1.0 - smoothstep(2.9, 3.7, q.y + (drift - 0.5) * 1.5));
  float zone = (1.0 - smoothstep(0.62, 0.74, edge)) * saturate(1.0 - gFoot * 3.0);
  if (cov > 0.0 && zone > 0.0) cov *= 1.0 - 0.85 * zone * (1.0 - smoothstep(0.36, 0.52, fbm2(rot2(0.62) * q * vec2(1.6, 7.5) + 8.0, 3)));
  return cov;
}
float driftAt(vec2 q, out vec2 wp, out float drift){
  wp = q + (vec2(fbm2(q * 0.33, 3), fbm2(q * 0.33 + 7.0, 3)) - 0.45) * 2.4;
  wp += (vec2(vnoise2(q * 2.6 + vec2(16.0, 3.0)), vnoise2(q * 2.6 + vec2(24.0, 11.0))) - 0.5) * 0.3
      + (vec2(vnoise2(q * 6.1 + vec2(18.0, 0.0)), vnoise2(q * 6.1 + vec2(22.0, 2.0))) - 0.5) * 0.14;
  return driftCover(q, wp, drift);
}
float scourAt(vec2 q){
  if (uScourAmt <= 0.0) return 0.0;
  float rr = length(q) + (vnoise2(q * 1.3 + 3.0) - 0.5) * 2.8 + (vnoise2(q * 4.1) - 0.5) * 0.8;
  return uScourAmt * smoothstep(4.4, 2.4, rr);
}
float heaveD(vec2 q){
  float d = 1e3;
  vec2 a, ba;
${HEAVE.slice(1).map((b, i) => `  a = vec2(${HEAVE[i][0].toFixed(2)}, ${HEAVE[i][1].toFixed(2)}); ba = vec2(${b[0].toFixed(2)}, ${b[1].toFixed(2)}) - a;\n  d = min(d, length(q - a - ba * saturate(dot(q - a, ba) / dot(ba, ba))));`).join('\n')}
  return d;
}
float gRidge = 1.0;
vec3 shadeSnow(vec3 p, vec3 rd, float t, float shadow){
  vec3 v = -rd;
  vec2 gd = normalize(rd.xz + vec2(1e-6));
  float fw = t * uPixAng;
  vec3 dpx = vec3(gd.x, 0.0, gd.y) * fw / max(-rd.y, 0.05), dpy = vec3(-gd.y, 0.0, gd.x) * fw;
  Surface s = fxGround(MAT_SNOW, p, vec3(0.0, 1.0, 0.0), 1.25, dpx, dpy);
  vec2 sq_ = p.xz + (vec2(fbm2(p.xz * 1.3, 3), fbm2(p.xz * 1.3 + 5.0, 3)) - 0.45) * 0.45;
  sq_ = gRidge < 1.0 ? rot2(0.85) * sq_ * vec2(3.2, 4.6) : sq_ * vec2(1.5, 6.0);
  float h0 = fbm2(sq_, 3);
  vec2 slope = vec2(fbm2(sq_ + vec2(0.06, 0.0), 3) - h0, fbm2(sq_ + vec2(0.0, 0.12), 3) - h0);
  float soft = saturate(1.0 - max(fw * 14.0, gFoot * 4.0));
  s.n = normalize(s.n + vec3(-slope.x * 6.0, 0.0, -slope.y * 9.0) * soft * gRidge);
  s.albedo *= mix(1.05, 0.72 + 0.6 * smoothstep(0.25, 0.7, h0), soft * gRidge);
  vec3 col = fxWorldLight(s, p, v, shadow);
  col += vec3(0.6, 0.8, 1.0) * sparkle(p.xz, 34.0, v, uMoonDir, fw) * 1.2 * shadow;
  col += s.albedo * uAurFill * saturate(dot(s.n, vec3(0.25, 0.6, -0.76)) * 0.95 + 0.05) * s.ao;
  return col;
}

${EVENT_ICE}
vec3 shadeIce(vec3 p, vec3 rd, float t){
  float r = length(p.xz);
  vec3 v = -rd;
  float fw = t * uPixAng;
  vec2 gd = normalize(rd.xz + vec2(1e-6));
  vec2 dPx = gd * fw / max(-rd.y, 0.035), dPy = vec2(-gd.y, gd.x) * fw;
  gFoot = fw / max(-rd.y, 0.05);
  vec2 w = p.xz * 0.85;
  vec3 n = normalize(vec3((vnoise2(w + 3.0) - 0.5) * 0.02 + (vnoise2(w * 6.0) - 0.5) * 0.0028, 1.0,
                          (vnoise2(w + 9.0) - 0.5) * 0.02 + (vnoise2(w * 6.0 + 4.0) - 0.5) * 0.0028));
  vec3 rt = refract(rd, n, 1.0 / 1.31);
  vec2 par = rt.xz / max(-rt.y, 0.3);
  vec3 Lc = uCorePos - p; float dc2 = dot(Lc, Lc);
  vec3 novaIn = uCoreCol / (1.0 + dc2 * 0.8);
  novaIn = mix(novaIn, vec3(dot(novaIn, vec3(0.25, 0.55, 0.2))) * vec3(0.8, 1.0, 1.1), 0.5);
  vec3 inLight = vec3(0.028, 0.058, 0.072) + uMoonCol * 0.035 + novaIn * 0.22 + clusterLight(p, vec3(0.0, 1.0, 0.0)) * 0.25;
  vec3 evIn = inLight - vec3(0.028, 0.058, 0.072) - uMoonCol * 0.035;
  vec3 inSoft = inLight - evIn * (1.0 - 1.0 / (1.0 + 7.0 * max(evIn.g, evIn.b)));

  vec3 ice = vec3(0.0009, 0.0034, 0.0058);
  float murk = fbm2((p.xz + par * 0.5) * 0.62, 4);
  float murk2 = fbm2((p.xz + par * 1.1) * 1.35 + 31.0, 4);
  ice += vec3(0.0016, 0.0085, 0.012) * smoothstep(0.42, 0.8, murk) * (0.6 + 2.0 * novaIn.g);
  ice += vec3(0.001, 0.004, 0.008) * smoothstep(0.48, 0.75, murk2);
  float sheet = 0.0, lineC = 0.0, walls = 0.0, trace = 0.0;
  vec2 jag = (vec2(vnoise2(p.xz * 6.0), vnoise2(p.xz * 6.0 + 7.0)) - 0.5) * 0.085
           + (vec2(vnoise2(p.xz * 23.0 + 3.0), vnoise2(p.xz * 23.0 + 11.0)) - 0.5) * 0.03 * saturate(1.5 - fw * 30.0);
  for (int k = 0; k < 9; k++){
    float fk = float(k) / 9.0;
    float dk = float(k) * 0.034;
    vec2 q = (p.xz + par * dk + (k > 0 ? jag * 1.4 : vec2(0.0))) / CRACK_EXT + 0.5;
    float inMap = smoothstep(0.497, 0.47, max(abs(q.x - 0.5), abs(q.y - 0.5)));
    vec4 c = textureGrad(uCrack, q, dPx / CRACK_EXT, (dPy + (k > 0 ? par * 0.036 : vec2(0.0))) / CRACK_EXT) * inMap;
    vec2 qw = p.xz + par * dk;
    float ragged = c.g > 0.01 ? vnoise2(qw * 4.3 + 3.0) * 0.65 + vnoise2(qw * 13.0) * 0.35 : 0.5;
    float deepest = c.b * (0.1 + 1.6 * ragged);
    float fall = smoothstep(deepest + 0.02, deepest - 0.3, fk) * (1.0 - fk * 0.75);
    if (k == 0){
      lineC = c.r * smoothstep(0.3, 0.75, vnoise2(p.xz * 1.7));
      vec4 cj = textureGrad(uCrack, (p.xz + jag) / CRACK_EXT + 0.5, dPx / CRACK_EXT, dPy / CRACK_EXT) * inMap;
      trace = smoothstep(0.3, 0.95, cj.r) * smoothstep(0.05, 0.25, cj.a);
    } else {
      sheet += max(c.r * 0.75, c.g * 0.028) * fall;
      float feather = c.g > 0.01 ? smoothstep(0.34, 0.74, vnoise2(rot2(0.7) * qw * vec2(14.0, 9.0) + 9.0) * 0.62 + vnoise2(rot2(2.1) * qw * 31.0) * 0.38) : 0.0;
      float stria = c.g > 0.01 ? smoothstep(0.3, 0.75, vnoise2(vec2(fk * 23.0 + vnoise2(qw * 2.2) * 3.0, dot(qw, vec2(1.3, 0.9))))) : 0.5;
      walls += c.g * smoothstep(0.2, 0.4, c.a) * c.a * fall * (0.4 + 1.35 * feather) * (0.35 + 1.3 * stria);
    }
  }
  sheet /= 4.0;
  walls *= (0.12 + 1.5 * smoothstep(0.38, 0.66, vnoise2(p.xz * 3.3 + 5.0))) / 3.0;
  float breakup = 0.45 + 1.1 * vnoise2(p.xz * 3.1 + par * 0.3);
  ice += mix(inSoft, inLight, 0.3) * vec3(0.72, 0.92, 1.0) * (sheet * 1.6 * breakup + lineC * 0.3);
  ice += (inSoft + vec3(0.004, 0.014, 0.02)) * vec3(0.7, 0.92, 1.0) * walls * (0.5 + 0.7 * breakup) * 0.15 * (0.3 + 1.1 * smoothstep(0.32, 0.68, vnoise2(p.xz * 1.4 + 9.0)));
  if (t < 18.0) ice += (inSoft * 1.05 + vec3(0.008, 0.02, 0.027)) * methane(p.xz, par, fw) * smoothstep(18.0, 11.0, t) * mix(0.45, 1.0, smoothstep(0.1, 0.32, v.y));

  vec4 I0 = vec4(0.0, 1.0, 0.0, 1.0);
  float crackLine = 0.0, crackFresh = 0.0;
  vec2 iuv = p.xz / FROST_EXT + 0.5;
  if (all(greaterThan(iuv, vec2(0.002))) && all(lessThan(iuv, vec2(0.998)))){
    I0 = textureGrad(uImpact, iuv, dPx / FROST_EXT, dPy / FROST_EXT);
    float tc = ARR_T0 + I0.g * ARR_SPAN;
    crackLine = I0.r * smoothstep(tc - 0.02, tc + 0.02, uTime) * uScar * mix(0.65, 1.0, smoothstep(tc, tc + 0.15, uTime));
    crackFresh = exp(-max(uTime - tc, 0.0) * 4.5);
    float planes = 0.0;
    for (int k = 1; k <= 4; k++){
      float fk = float(k);
      vec4 I = textureGrad(uImpact, iuv + par * (fk * 0.055 / FROST_EXT), dPx / FROST_EXT, dPy / FROST_EXT);
      float flake = smoothstep(0.3, 0.7, vnoise2(p.xz * (5.0 + fk * 1.7) + fk * 13.0)) * (0.35 + 1.3 * vnoise2(p.xz * 27.0 + fk * 5.0));
      planes += smoothstep(0.02, 0.45, I.r) * step(ARR_T0 + I.g * ARR_SPAN, uTime) * flake * (1.0 - fk * 0.18);
    }
    float flare = 1.0 + 0.6 * crackFresh * uNova + uCreak * 0.35 * (0.5 + 0.5 * sin(uTime * 23.0 + vnoise2(p.xz * 2.0) * 20.0));
    ice += (inLight * vec3(0.8, 0.93, 1.0) + uMoonCol * 0.03 + vec3(0.006, 0.019, 0.03)) * planes * 0.55 * flare * uScar;
  }

  float NoV = max(dot(n, v), 1e-3);
  float fres = 0.022 + 0.978 * pow(1.0 - NoV, 5.0);
  vec3 rr = reflect(rd, n);
  rr.y = abs(rr.y);
  vec2 ruv = gl_FragCoord.xy / uViewport;
  vec2 wuv = vec2(ruv.x, 1.0 - ruv.y) + n.xz * vec2(0.09, -0.13) / (1.0 + t * 0.08);
  vec2 wpx = vec2(1.0, 2.2) / uViewport;
  vec3 refl = textureLod(uReflW, wuv, 0.0).rgb * 0.5 + textureLod(uReflW, wuv + vec2(wpx.x * 0.5, wpx.y), 0.0).rgb * 0.25
            + textureLod(uReflW, wuv - vec2(wpx.x * 0.5, wpx.y), 0.0).rgb * 0.25;
  vec2 gx = vec2(0.0, 0.0034);
  refl = mix(refl, textureLod(uReflW, wuv + gx, 1.4).rgb * 0.5 + textureLod(uReflW, wuv - gx, 1.4).rgb * 0.5, 0.32);
  float rough = smoothstep(0.52, 0.66, fbm2(rot2(0.62) * p.xz * vec2(0.45, 0.6) + vec2(5.0, 9.0), 4) + 0.22 * (vnoise2(p.xz * 2.3) - 0.5) + 0.02 * smoothstep(5.0, 2.0, r));
  rough *= 1.0 - 0.7 * smoothstep(4.6, 2.0, abs(p.x)) * smoothstep(0.0, 1.2, p.z) * smoothstep(7.0, 5.0, p.z);
  float crust_ = 0.0;
  if (rough > 0.01){
    vec2 cp = rot2(0.57) * p.xz * vec2(1.0, 0.7);
    float fr_ = fbm2(cp * 4.3 + 3.0, 4) + 0.2 * (vnoise2(rot2(1.1) * cp * 19.0) - 0.5) * saturate(1.4 - fw * 18.0);
    crust_ = smoothstep(0.4, 0.76, fr_);
    vec2 bx = vec2(0.0, 6.0) / uViewport;
    vec3 soft = textureLod(uReflW, wuv, 2.2).rgb * 0.4 + textureLod(uReflW, wuv + bx, 2.2).rgb * 0.3 + textureLod(uReflW, wuv - bx, 2.2).rgb * 0.3;
    refl = mix(refl, soft, rough * (0.1 + 0.45 * crust_));
  }
  vec2 waver = vec2(vnoise2(p.xz * vec2(1.1, 1.6)), vnoise2(p.xz * vec2(0.9, 2.1) + 17.0)) - 0.5;
  vec2 suv = gl_FragCoord.xy / uViewport + n.xz * 0.06 / (1.0 + t * 0.08) + waver * vec2(0.0018, 0.0042) / (1.0 + t * 0.04);
  vec2 px = vec2(0.45, 1.25) / uViewport;
  vec4 cr = textureLod(uRefl, suv, 0.0) * 0.4 + textureLod(uRefl, suv + vec2(px.x, px.y), 0.0) * 0.1 + textureLod(uRefl, suv + vec2(-px.x, px.y), 0.0) * 0.1
          + textureLod(uRefl, suv + vec2(px.x, -px.y), 0.0) * 0.1 + textureLod(uRefl, suv - vec2(px.x, px.y), 0.0) * 0.1
          + textureLod(uRefl, suv + vec2(0.0, px.y * 2.8), 0.0) * 0.1 + textureLod(uRefl, suv - vec2(0.0, px.y * 2.8), 0.0) * 0.1;
  float crF = cr.a;
  refl = refl * (1.0 - crF) + cr.rgb;
  if (uMistOn > 0.0){
    vec4 vv = fxVolumeView(p + vec3(0.0, 0.004, 0.0), rr, 12.0, 16, vec3(0.025, 0.06, 0.07));
    refl = refl * vv.a + vv.rgb;
  }
  refl *= min(fres * mix(1.35, 1.25, crF) + 0.012, 1.0) / min(fres * 1.35 + 0.012 + crF * 0.16, 1.0);
  vec3 col = ice * (1.0 - fres) + refl * min(fres * 1.35 + 0.012 + crF * 0.16, 1.0) * mix(1.0, 0.74, rough * (1.0 - 0.8 * crF));
  vec3 L = normalize(Lc);

  if (rough > 0.01){
    vec3 hoar = vec3(0.6, 0.75, 0.9) / PI * (uMoonCol * max(uMoonDir.y, 0.0) * 1.6 + AMB * 3.2 + clusterLight(p, vec3(0.0, 1.0, 0.0)) * 0.5 + uCoreCol * 0.03 / (1.0 + dc2 * 0.2));
    float grain_ = vnoise2(rot2(0.35) * p.xz * 41.0) * 0.6 + vnoise2(rot2(1.2) * p.xz * 97.0) * 0.4;
    hoar *= 1.0 + 0.8 * (grain_ - 0.5) * saturate(1.5 - fw * 30.0);
    col = mix(col, hoar + col * 0.25, rough * (0.02 + 0.4 * crust_));
  }

  float scour = scourAt(p.xz);
  vec2 wp; float drift;
  float cover = driftAt(p.xz, wp, drift) * (1.0 - scour);
  vec2 mdir = normalize(uMoonDir.xz);
  float dTo, dAway, dTop;
  float toMoon = driftCover(p.xz + mdir * 0.09, wp + mdir * 0.09, dTo) * (1.0 - scour);
  float awayM = driftCover(p.xz - mdir * 0.09, wp - mdir * 0.09, dAway) * (1.0 - scour);
  vec2 up = -rd.xz * (0.03 / max(-rd.y, 0.08));
  float nearF = smoothstep(16.0, 7.0, t);
  float face = driftCover(p.xz + up, wp + up, dTop) * (1.0 - scour) * (1.0 - cover) * nearF;
  float speck = smoothstep(0.68, 0.9, fbm2(p.xz * 17.0, 3)) * smoothstep(0.46, 0.62, drift) * (1.0 - scour) * nearF;
  float striae = mix(0.45, fbm2(rot2(0.85) * wp * vec2(6.0, 7.5), 4), saturate(1.0 - gFoot * 8.0));
  float grains = fbm2(p.xz * 13.0 + 3.0, 4), fineS = saturate(1.0 - gFoot * 7.0);
  float snowA = saturate(cover * (0.82 + 0.45 * striae) * mix(1.0, smoothstep(0.2, 0.56, grains + cover * cover * 0.5), fineS)
                         + speck * 0.45 * (1.0 - cover));
  float sd = shoreD(p.xz);
  snowA = max(snowA, smoothstep(-2.1, -0.1, sd + (drift - 0.5) * 2.6 + (fbm2(p.xz * 2.7, 3) - 0.5) * 0.7));
  if (uSquall.y > 0.001 && r < 5.5){
    float streaks = fbm2(rot2(0.18) * vec2(p.x, p.z + 0.25 * sin(p.x * 1.3)) * vec2(2.0, 3.4) + 3.0, 4) + 0.55 * (fbm2(p.xz * 9.0, 3) - 0.5);
    float left = uSquall.y * smoothstep(0.5, 0.74, streaks) * smoothstep(5.2, 1.6, length(p.xz * vec2(0.8, 1.0))) * smoothstep(0.3, 1.6, uSquall.x - p.x);
    snowA = max(snowA, left * 0.62);
  }
  float moonSh = fxSunShadow(p, vec3(0.0, 1.0, 0.0));
  col *= mix(0.72, 1.0, moonSh);
  col = mix(col, vec3(0.62, 0.8, 0.96) / PI * (uMoonCol * 1.1 * moonSh + AMB * 5.0) + inSoft * 0.2,
            saturate(trace * (0.08 + 1.6 * smoothstep(0.34, 0.8, vnoise2(p.xz * 19.0))) * smoothstep(0.3, 0.7, vnoise2(p.xz * 2.1 + 13.0))) * (1.0 - snowA) * 0.6);
  col *= 1.0 - 0.55 * toMoon * (1.0 - cover) * nearF;
  if (snowA > 0.002 || face > 0.002){
    gRidge = 0.35;
    vec3 sn = shadeSnow(p, rd, t, moonSh);
    gRidge = 1.0;
    sn = mix(sn, vec3(dot(sn, vec3(0.25, 0.55, 0.2))) * vec3(0.88, 1.0, 1.1), 0.45 * nearF);
    float lip = cover * (1.0 - toMoon) * nearF, back = cover * (1.0 - awayM) * nearF;
    sn *= 1.0 + 0.85 * lip * moonSh - 0.3 * back + 0.24 * (1.0 - nearF);
    sn *= mix(1.0, 0.7 + 0.62 * smoothstep(0.3, 0.66, fbm2(p.xz * 5.5 + 9.0, 4)) + 0.3 * (vnoise2(p.xz * 41.0) - 0.5), fineS);
    sn *= 1.0 - 0.8 * saturate(maxc(uCoreCol) * 0.25) * smoothstep(0.8, 3.2, r);
    col = mix(col, sn, snowA);
    col = mix(col, sn * vec3(0.52, 0.6, 0.72), face * 0.6);
  }

  if (t < 17.0 && snowA < 0.95){
    float patches = smoothstep(0.55, 0.74, fbm2(p.xz * 0.85 + vec2(11.0, 3.0), 4));
    float along = smoothstep(0.03, 0.3, textureGrad(uCrack, p.xz / CRACK_EXT + 0.5, dPx / CRACK_EXT, dPy / CRACK_EXT).a);
    float clump = smoothstep(0.42, 0.7, vnoise2(p.xz * 3.1 + 17.0) * 0.6 + vnoise2(p.xz * 7.7) * 0.4);
    float chance = saturate(patches * (0.3 + 0.9 * clump) + along * smoothstep(0.45, 0.75, vnoise2(p.xz * 2.3 + 17.0)) * 0.4 + rough * crust_ * 0.35) * (1.0 - scour);
    float veil = patches * smoothstep(0.38, 0.75, fbm2(p.xz * 6.0 + 2.0, 4)) * (1.0 - snowA) * (1.0 - scour) * smoothstep(17.0, 9.0, t);
    col = mix(col, vec3(0.6, 0.76, 0.92) / PI * (uMoonCol * 0.6 * moonSh + AMB * 3.0), veil * 0.32);
    if (chance > 0.01){
      vec2 l1, l2, lm;
      float fade = smoothstep(17.0, 9.0, t);
      float c1 = tuft(p.xz, 0.21, chance * 0.8, 41, fw, l1), c2 = tuft(p.xz + 0.037, 0.085, chance * clump, 43, fw, l2);
      float cov = max(c1, c2 * 0.85) * (1.0 - snowA) * fade;
      float sh = tuft(p.xz + mdir * 0.022, 0.21, chance * 0.8, 41, fw, lm) * (1.0 - c1) * (1.0 - snowA) * fade;
      col *= 1.0 - 0.45 * sh;
      vec2 lean = c1 > c2 ? l1 : l2;
      vec3 nf = normalize(vec3(lean.x * 0.9, 0.6, lean.y * 0.9));
      vec3 fc = vec3(0.66, 0.8, 0.95) / PI * (uMoonCol * max(dot(nf, uMoonDir), 0.0) * 2.0 * moonSh + AMB * 3.4)
              + uCoreCol * 0.012 / (1.0 + dc2 * 0.3) + clusterLight(p, nf) * 0.22;
      col = mix(col, fc, cov * 0.88);
      col += vec3(0.7, 0.88, 1.0) * sparkle(p.xz + 7.0, 80.0, v, uMoonDir, fw) * cov * 3.0 * moonSh;
    }
  }

  vec2 fuv = p.xz / FROST_EXT + 0.5;
  vec4 F = vec4(0.0, 1.0, 0.0, 0.0);
  float fx = 0.0, fz = 0.0;
  if (all(greaterThan(fuv, vec2(0.002))) && all(lessThan(fuv, vec2(0.998)))){
    F = textureGrad(uFrost, fuv, dPx / FROST_EXT, dPy / FROST_EXT);
    float e = max(fw * 0.8, 0.012);
    fx = textureGrad(uFrost, fuv + vec2(e, 0.0) / FROST_EXT, dPx / FROST_EXT, dPy / FROST_EXT).r - F.r;
    fz = textureGrad(uFrost, fuv + vec2(0.0, e) / FROST_EXT, dPx / FROST_EXT, dPy / FROST_EXT).r - F.r;
  }
  float tArr = ARR_T0 + F.g * ARR_SPAN;
  float grown = saturate((uTime - tArr) * (tArr < 1.4 ? 1.8 : 7.0));
  float age = max(uTime - tArr, 0.0);
  float subN = vnoise2(p.xz * 1.6) * 0.62 + vnoise2(p.xz * 6.5) * 0.38;
  float keep = saturate((subN + 0.3 - uDissolve * 1.5 + F.a * 0.14) * 5.0);
  float needle = pow(F.r, 0.62) * grown * keep;
  float halo = F.b * saturate(age * 1.4) * keep;
  vec2 pf = p.xz;
  float tuftK = 0.0, raked = 1.0, cover_ = 0.0;
  if (grown > 0.0 && F.a > 0.02){
    cover_ = saturate(F.a * 0.4 + F.b * 0.7 - 0.05 + (fbm2(p.xz * vec2(1.7, 1.1) + 4.0, 4) - 0.47) * 0.85) * smoothstep(0.02, 0.16, F.a) * saturate(age * 1.8) * keep;
    if (cover_ > 0.03){
      const float TALL = 0.026;
      vec2 run = -rd.xz / max(-rd.y, 0.12) * TALL;
      int n_ = uFxStrata.z > 1.5 ? 12 : 6;
      float k0 = 1.0, gap0 = 1.0 - rimeTop(p.xz + run, cover_, fw);
      for (int i = 1; i <= 12; i++){
        if (i > n_) break;
        float k = 1.0 - float(i) / float(n_), gap_ = k - rimeTop(p.xz + run * k, cover_, fw);
        if (gap_ <= 0.0){ tuftK = mix(k0, k, gap0 / max(gap0 - gap_, 1e-4)); break; }
        k0 = k; gap0 = gap_;
      }
      pf = p.xz + run * tuftK;
      float h1 = rimeTop(pf + mdir * 0.013, cover_, fw), h2 = rimeTop(pf + mdir * 0.034, cover_, fw);
      raked = (1.0 - smoothstep(-0.05, 0.22, max(h1 - tuftK - 0.17, h2 - tuftK - 0.45))) * saturate(0.55 + 1.1 * (tuftK - h1));
    }
  }
  float tufts = smoothstep(0.015, 0.17, tuftK);
  float gr = fbm2(pf * 26.0, 3), fine = vnoise2(pf * 88.0);
  float massN = F.a + (fbm2(p.xz * 2.4, 4) - 0.5) * 0.8 + (fbm2(p.xz * 7.0, 3) - 0.5) * 0.3;
  float crust = smoothstep(0.74, 1.18, massN) * saturate((uTime - tArr - 0.1) * 1.6) * keep;
  float grainy = smoothstep(0.24, 0.72, vnoise2(p.xz * vec2(61.0, 21.0)) * 0.55 + vnoise2(p.xz * vec2(23.0, 7.0) + 3.0) * 0.45);
  needle *= (0.8 + 0.45 * smoothstep(0.2, 0.75, gr) + 0.2 * (fine - 0.5)) * mix(0.1 + 1.45 * grainy, 1.0, saturate(fw * 25.0));
  float film = saturate(max(needle * (0.3 + 0.3 * gr), halo * (0.16 + 0.4 * gr)) + crust * 0.2 * gr);
  film = max(film, cover_ * 0.62 * smoothstep(0.4, 0.72, vnoise2(p.xz * vec2(97.0, 36.0)) * 0.5 + vnoise2(p.xz * vec2(41.0, 15.0) + 5.0) * 0.5));
  float frostA = max(film, tufts * (0.84 + 0.16 * fine));
  if (frostA > 0.002){
    vec3 nf = normalize(vec3(-fx * 0.22 + (vnoise2(pf * 31.0) - 0.5) * 0.8, 1.0, -fz * 0.22 + (vnoise2(pf * 31.0 + 5.0) - 0.5) * 0.8));
    vec3 albedo = mix(vec3(0.64, 0.79, 0.92), vec3(0.8, 0.86, 0.9), max(saturate(needle * 1.1 + crust * gr), tufts)) * (0.88 + 0.24 * fine);
    float key = mix(max(dot(nf, uMoonDir), 0.0), 0.06 + 0.8 * raked, tufts), open_ = mix(0.8, 0.36 + 0.8 * tuftK, tufts);
    vec3 fc = albedo / PI * (uMoonCol * key * 2.6 * moonSh + AMB * 7.5 * open_) + albedo * vec3(0.006, 0.021, 0.034) * open_;
    fc += albedo * uCoreCol * 0.036 / (1.0 + dc2 * 0.16) * open_;
    fc += albedo * uCoreCol * max(dot(nf, L), 0.0) / (PI * (1.3 + dc2 * 0.8)) * open_;
    vec3 cl = clusterLight(p, nf);
    fc += albedo * mix(cl, vec3(0.85, 1.0, 1.12) * dot(cl, vec3(0.25, 0.55, 0.2)), 0.55) * 0.6 * open_ * (0.55 + 0.9 * vnoise2(p.xz * 8.0 + 5.0));
    fc += shadeGGX(nf, v, L, vec3(0.0), 0.32, vec3(0.04)) * uCoreCol / (1.0 + dc2 * 0.4);
    col = mix(col, fc, frostA * 0.94);
    float sp = sparkle(pf, 62.0, v, uMoonDir, fw) * 2.6 + sparkle(pf + 3.1, 47.0, v, L, fw) * 3.5 * saturate(maxc(uCoreCol) * 0.4);
    col += vec3(0.7, 0.88, 1.0) * sp * saturate(frostA * 2.0) * (0.4 + 0.6 * raked);
  }
  float fresh = grown * exp(-age * 22.0) * keep * uNova;
  col += vec3(0.3, 0.78, 1.0) * fresh * (F.r * F.r * 0.5 + F.b * 0.05) * (0.4 + 1.2 * vnoise2(p.xz * 3.7)) * (0.15 + 1.4 * grainy);

  if (uPowder.x + uPowder.y > 0.001 && r < 5.6 && snowA < 0.9){
    float lob = r + (vnoise2(p.xz * 0.9 + 7.0) - 0.5) * 2.6 + (vnoise2(p.xz * 2.7) - 0.5) * 0.9;
    float feet = smoothstep(0.015, 0.16, textureLod(uImpact, iuv, 5.0).b);
    float amt = uPowder.x * max(smoothstep(2.3, 0.7, lob) * 0.7, feet * 0.55 * smoothstep(5.0, 2.4, lob)) + uPowder.y * max(smoothstep(4.0, 1.1, lob) * 0.85, feet * smoothstep(5.0, 2.0, lob));
    amt *= smoothstep(5.6, 4.4, r);
    if (amt > 0.002){
      vec2 wd = rot2(0.62) * p.xz;
      float streak = fbm2(wd * vec2(2.2, 4.6) + 3.0, 4);
      float clot = fbm2(p.xz * 6.5 + 21.0, 4) + 0.22 * (vnoise2(p.xz * 23.0 + 3.0) - 0.5) * saturate(1.0 - fw * 30.0);
      float body = smoothstep(0.52, 0.7, streak * 0.45 + clot * 0.7 + amt * 0.2 - 0.14);
      float grain = smoothstep(0.7, 0.86, vnoise2(p.xz * 47.0)) * saturate(1.0 - fw * 40.0);
      float pw = saturate(amt * (body * (0.55 + 0.6 * clot) + grain * 0.6)) * (1.0 - uDissolve);
      vec3 alb = vec3(0.66, 0.79, 0.93) * (0.72 + 0.56 * vnoise2(p.xz * 23.0));
      vec3 nc = normalize(vec3((vnoise2(p.xz * 17.0) - 0.5) * 0.9, 1.0, (vnoise2(p.xz * 17.0 + 7.0) - 0.5) * 0.9));
      vec3 pc = alb / PI * (uMoonCol * max(dot(nc, uMoonDir), 0.0) * 1.6 * moonSh + AMB * 4.2);
      pc += alb * uCoreCol * 0.03 / (1.0 + dc2 * 0.2) + alb * clusterLight(p, nc) * 0.55;
      col = mix(col, pc, pw * 0.82);
      col += vec3(0.7, 0.88, 1.0) * sparkle(p.xz + 9.0, 70.0, v, uMoonDir, fw) * pw * 2.2 * moonSh;
    }
  }

  float apron = 0.0;
  if (r < 6.5 && uScar > 0.001){
    for (int i = 0; i < ${MAX_CLUS}; i++){
      vec4 k = uFeet[i];
      if (k.z <= 0.0) continue;
      vec2 d = p.xz - k.xy;
      if (dot(d, d) > sq(k.z * 2.9)) continue;
      float born = smoothstep(k.w - 0.02, k.w + 0.3, uTime);
      if (born <= 0.0) continue;
      vec2 out_ = normalize(k.xy + vec2(0.07, 0.04));
      float ragged = (fbm2(p.xz * 2.4 + k.xy * 3.1, 4) - 0.47) * 2.1 + (vnoise2(p.xz * 9.0) - 0.5) * 0.45;
      float q = length(d - out_ * k.z * 0.28) / k.z + ragged;
      apron = max(apron, smoothstep(1.25, 0.6, q) * born);
      float down = smoothstep(uFall[i].z, uFall[i].z + 0.6, uTime);
      if (down > 0.0){
        vec2 e = vec2(dot(d, uFall[i].xy), dot(d, vec2(-uFall[i].y, uFall[i].x)));
        float tq = length(vec2((e.x - k.z * 1.1) / (k.z * 1.5), e.y / (k.z * 0.55))) + ragged * 0.55;
        apron = max(apron, smoothstep(1.15, 0.5, tq) * down * 0.85);
      }
    }
    apron *= uScar;
  }
  if (apron > 0.003){
    vec2 g = rot2(0.5) * p.xz * 15.0 + (vec2(vnoise2(p.xz * 11.0), vnoise2(p.xz * 11.0 + 31.0)) - 0.5) * 2.4;
    vec3 h = hashI3(ivec3(ivec2(floor(g)), 57));
    float fine = saturate(1.6 - fw * 24.0);
    vec2 f = fract(g) - 0.5;
    float seam = smoothstep(0.28, 0.5, max(abs(f.x), abs(f.y))) * fine;
    vec3 nc = normalize(vec3((h.x - 0.5) * 1.6 * fine, 1.0, (h.y - 0.5) * 1.6 * fine));
    vec3 alb = vec3(0.62, 0.77, 0.92) * mix(0.9, 0.4 + 1.05 * h.z, fine) * (0.65 + 0.7 * vnoise2(p.xz * 43.0));
    vec3 pc = alb / PI * (uMoonCol * max(dot(nc, uMoonDir), 0.0) * 2.0 * moonSh + AMB * 4.0 + clusterLight(p, nc) * 0.5 + uCoreCol * 0.03 / (1.0 + dc2 * 0.2));
    float clot = smoothstep(0.3, 0.66, fbm2(p.xz * 5.5 + 5.0, 4) + apron * 0.3 - 0.1);
    float cover = apron * (0.3 + 0.7 * clot);
    col = mix(col, pc * (1.0 - 0.45 * seam), saturate(cover * 0.92));
    col += vec3(0.7, 0.88, 1.0) * sparkle(p.xz + 2.2, 80.0, v, uMoonDir, fw) * cover * 2.5 * moonSh;
  }

  float tf = ARR_T0 + I0.a * ARR_SPAN;
  float stood = I0.b * smoothstep(tf, tf + 0.3, uTime) * uScar;
  if (stood > 0.004){
    float cn = fbm2(p.xz * 9.0, 4);
    float rimeC = smoothstep(0.14, 0.62, stood + (cn - 0.55) * 0.8);
    vec3 alb = vec3(0.46, 0.64, 0.82) * (0.45 + 1.1 * vnoise2(p.xz * 31.0));
    vec3 nc = normalize(vec3((vnoise2(p.xz * 23.0) - 0.5) * 1.6, 1.0, (vnoise2(p.xz * 23.0 + 7.0) - 0.5) * 1.6));
    vec3 fc = alb / PI * (uMoonCol * max(dot(nc, uMoonDir), 0.0) * 1.6 + AMB * 3.6);
    fc += alb * uCoreCol * 0.025 / (1.0 + dc2 * 0.3) + alb * clusterLight(p, nc) * 0.6;
    col = mix(col, fc, rimeC * 0.82);
    col += vec3(0.7, 0.88, 1.0) * sparkle(p.xz + 5.0, 55.0, v, uMoonDir, fw) * rimeC * 2.0;
    col *= 1.0 - 0.74 * uAO * smoothstep(0.3, 0.86, stood);
  }
  if (uScar > 0.001 && I0.g < 0.999 && r < 6.0){
    float tc = ARR_T0 + I0.g * ARR_SPAN;
    float opened = smoothstep(tc - 0.02, tc + 0.03, uTime) * uScar;
    vec3 crushed = vec3(0.6, 0.75, 0.92) * (0.4 + 1.0 * vnoise2(p.xz * 47.0)) / PI
                 * (uMoonCol * max(uMoonDir.y, 0.0) * 1.5 + AMB * 3.5 + uCoreCol / (1.0 + dc2 * 1.5) * 0.3 + clusterLight(p, vec3(0.0, 1.0, 0.0)));
    float spill = textureLod(uImpact, iuv, 3.3).r * (0.25 + 2.6 * sq(fbm2(p.xz * 12.0, 4)));
    col = mix(col, crushed * 0.85, smoothstep(0.035, 0.22, spill) * opened * smoothstep(3.6, 0.8, r) * 0.55);
    vec2 jag = (vec2(vnoise2(p.xz * 8.0 + 2.0), vnoise2(p.xz * 8.0 + 9.0)) - 0.5) * 0.06
             + (vec2(vnoise2(p.xz * 29.0), vnoise2(p.xz * 29.0 + 17.0)) - 0.5) * 0.024 * saturate(1.5 - fw * 36.0);
    vec4 Ij = textureGrad(uImpact, iuv + jag / FROST_EXT, dPx / FROST_EXT, dPy / FROST_EXT);
    float tj = ARR_T0 + Ij.g * ARR_SPAN;
    float kinked = Ij.r * smoothstep(tj - 0.02, tj + 0.02, uTime) * uScar * mix(0.65, 1.0, smoothstep(tj, tj + 0.15, uTime));
    float mouth = smoothstep(0.34, 0.9, kinked * (0.55 + 0.9 * vnoise2(p.xz * 13.0))) * (0.3 + 0.75 * smoothstep(0.25, 0.75, vnoise2(p.xz * 2.6 + 4.0)));
    mouth *= 0.14 + 0.86 * smoothstep(0.34, 0.66, vnoise2(p.xz * 1.35 + 21.0));
    vec3 cl = clusterLight(p, vec3(0.0, 1.0, 0.0)) * vec3(0.6, 0.75, 0.92) * (0.4 + 1.0 * vnoise2(p.xz * 47.0)) / PI;
    vec3 cc = (crushed - cl * 0.7 + vec3(dot(cl, vec3(0.3, 0.5, 0.2))) * 0.2) * 0.85 + vec3(0.45, 0.8, 1.0) * crackFresh * uNova * 0.5 + inLight * vec3(0.5, 0.72, 0.9) * 0.24;
    cc *= 1.0 + uCreak * 0.22 * max(sin(uTime * 19.0 + vnoise2(p.xz * 3.0) * 25.0), 0.0);
    mouth *= 0.35 + 0.65 * smoothstep(0.25, 0.7, vnoise2(p.xz * 17.0 + 3.0));
    col = mix(col, cc, mouth * (0.62 + 0.3 * crackFresh));
  }
  if (r < 7.5){
    float under = 1.0;
    for (int i = 0; i < 48; i++){
      vec4 d = uDebris[i];
      if (d.w <= 0.0) break;
      vec2 e = p.xz - d.xy;
      float q = dot(e, e) / (d.z * d.z);
      if (q < 4.0) under *= 1.0 - d.w * 0.5 * exp(-q * 1.4) * (1.0 - q * 0.25);
    }
    col *= max(under, 0.3);
  }

  if (uCharge > 0.001){
    float inward = pow(0.5 + 0.5 * sin(r * 5.5 + uTime * 11.0 + vnoise2(p.xz * 1.3) * 13.0), 5.0);
    float patchy = smoothstep(0.25, 0.7, vnoise2(p.xz * 1.1 + 13.0));
    float vein = textureGrad(uCrack, p.xz / CRACK_EXT + 0.5, dPx / CRACK_EXT, dPy / CRACK_EXT).r;
    vein *= 0.2 + 0.8 * smoothstep(0.3, 0.72, vnoise2(p.xz * 4.3 + 2.0) * 0.7 + vnoise2(p.xz * 13.0) * 0.3);
    col += vec3(0.28, 0.6, 0.78) * uCharge * vein * (0.08 + 1.3 * inward * patchy) * exp(-r * 0.42) * smoothstep(3.6, 1.5, r + (vnoise2(p.xz * 1.9) - 0.5) * 0.8);
    col += vec3(0.055, 0.105, 0.145) * uCharge * exp(-r * r * 0.9) * (0.15 + 1.5 * sq(vnoise2(p.xz * 3.0 + 5.0)));
  }
  if ((uTime < ${T_BURST.toFixed(3)} || uTime >= ${T_GATHER.toFixed(3)}) && r < 2.5){
    float hh = max(uCorePos.y, 0.14);
    col += vec3(0.09, 0.165, 0.2) * maxc(uCoreCol) * 0.085 * pow(hh * hh / (hh * hh + r * r), 1.5) * (0.4 + 1.2 * sq(fbm2(p.xz * 7.0, 4)));
  }
  if (r < 7.0 && snowA < 0.9)
    col += clusterLight(vec3(p.x, -0.2, p.z), vec3(0.0, 1.0, 0.0)) * (0.05 + 0.22 * sq(vnoise2(p.xz * 2.3 + 11.0)) + 0.08 * vnoise2(p.xz * 9.0)) * (1.0 - snowA);
  col = eventIce(col, p, rd, t, fw, v);

  vec2 lee_ = -normalize(uMoonDir.xz);
  for (int i = 0; i < ${ICE_ROCKS.length}; i++){
    vec4 k = uRocks[i];
    vec2 d = p.xz - k.xy;
    if (dot(d, d) > sq(k.z * 3.6)) continue;
    float trail = clamp(dot(d, lee_), 0.0, k.z * 0.9);
    float q = length(d - lee_ * trail * 0.62) / k.z;
    float ragged = (fbm2(p.xz * 3.2 + k.xy, 4) - 0.47) * 2.2 + (vnoise2(p.xz * 17.0 + k.xy) - 0.5) * 0.6;
    float collar = smoothstep(1.38, 1.02, q + ragged) * smoothstep(0.34, 0.6, vnoise2(p.xz * 7.0 + k.xy * 3.0) + 0.3 * (q < 1.1 ? 1.0 : 0.0));
    if (collar > 0.001) col = mix(col, shadeSnow(p, rd, t, moonSh), collar * (0.08 + 0.42 * sq(vnoise2(p.xz * 19.0))));
    float crust = smoothstep(1.16, 0.98, length(d) / k.z + ragged * 0.35) * smoothstep(0.5, 0.74, vnoise2(p.xz * 31.0));
    col = mix(col, vec3(0.62, 0.78, 0.95) / PI * (uMoonCol * moonSh + AMB * 4.0), crust * 0.55);
    col += vec3(0.7, 0.88, 1.0) * sparkle(p.xz + 3.7, 70.0, v, uMoonDir, fw) * crust * 2.0 * moonSh;
    col *= 1.0 - 0.62 * smoothstep(1.28, 0.86, length(d) / k.z + ragged * 0.18);
  }
  float heave = heaveD(p.xz);
  if (heave < 1.4){
    float rag = (fbm2(p.xz * 2.3 + 11.0, 4) - 0.47) * 1.3 + (vnoise2(p.xz * 9.0) - 0.5) * 0.25;
    float band = smoothstep(1.02, 0.28, heave + rag);
    if (band > 0.001) col = mix(col, shadeSnow(p, rd, t, moonSh), band * 0.9);
    col *= 1.0 - 0.35 * smoothstep(0.3, 0.05, heave);
  }

  col *= mix(1.0, clusterAO(p.xz), 0.65);
  col += clusterLight(p + vec3(0.0, 0.02, 0.0), vec3(0.0, 1.0, 0.0)) * vec3(0.01, 0.03, 0.04);
  return col;
}

out vec4 o;
void main(){
  vec3 ro = uCamPos, rd = rayDir(gl_FragCoord.xy);
  if (rd.y > -1e-4) discard;
  float tg = -ro.y / rd.y;
  vec3 p = ro + rd * tg;
  if (tg <= 0.0 || length(p.xz) > 96.0) discard;
  p.y = 0.0;
  o = vec4(fxAtmos(shadeIce(p, rd, tg), ro, p), 1.0);
  gl_FragDepth = depthOf(p);
}
`;

  const CRYSTAL_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 iPos;
layout(location = 3) in vec4 iQuat;
layout(location = 4) in vec4 iShape;
layout(location = 5) in vec4 iExtra;
uniform float uTime, uMirror, uAspect;
out vec3 vLocal;
out vec3 vWorld;
flat out vec3 vNormalW;
flat out vec4 vQuat;
flat out vec3 vScale;
flat out vec4 vInfo;
flat out vec4 vState;
flat out float vDust;
flat out float vCleft;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  vDust = 0.0;
  vCleft = iExtra.w;
  float age = uTime - iShape.z;
  float u = clamp(age / abs(iExtra.y), 0.0, 1.0);
  float alive = step(0.0, age) * step(uTime, iShape.w);
  float k = 1.0 - u;
  float g = 1.0 - k * k * k;
  if (iExtra.y < 0.0){
    float s = u * 4.0, j = floor(s);
    g = u >= 1.0 ? 1.0 : (j + smoothstep(0.0, 0.3, s - j)) * 0.25;
  }
  float fat = mix(0.8, 1.0, g);
  vec3 scale = max(vec3(iShape.x * fat, iShape.y, iShape.x * fat), vec3(1e-4));
  vec3 up = qrot(iQuat, vec3(0.0, 1.0, 0.0));
  float after = age - abs(iExtra.y), shake = after > 0.0 && iExtra.y > 0.0 ? exp(-after * 8.0) : 0.0;
  g += iExtra.y > 0.0 ? 0.022 * sin(u * 3.14159) * u * u + 0.012 * sin(after * 43.0) * shake : 0.0;
  vec3 base = iPos.xyz - up * (1.0 - g) * (uAspect + 0.9) * iShape.y;
  float stress = saturate(1.0 - (iShape.w - uTime) / 1.3);
  base.xz += vec2(sin(uTime * 61.0 + iPos.w * 40.0), sin(uTime * 53.0 + iPos.w * 70.0)) * stress * stress * stress * 0.006;
  base.xz += vec2(sin(after * 51.0 + iPos.w * 9.0), sin(after * 47.0 + iPos.w * 23.0)) * 0.008 * shake;
  vec3 w = base + qrot(iQuat, aPos * scale * alive);
  vWorld = w; vLocal = aPos; vScale = scale; vQuat = iQuat;
  vec3 nl = normalize(aNormal / scale);
  if (length(aNormal) > 2.5) nl = normalize(mix(nl, vec3(0.0, sign(aNormal.y + aPos.y * 0.001), 0.0), 0.8));
  vNormalW = qrot(iQuat, nl);
  vInfo = vec4(iPos.w, iExtra.x, age, iExtra.z);
  vState = vec4(stress, step(1.5, length(aNormal)), -1.0, 0.0);
  vec3 wp = w;
  if (uMirror > 0.5) wp.y = -wp.y;
  gl_Position = uViewProj * vec4(wp, 1.0);
}`;

  const CHUNK_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 iPos;
layout(location = 3) in vec4 iQuat;
layout(location = 4) in vec4 iShape;
layout(location = 5) in vec4 iExtra;
uniform float uTime, uMirror;
uniform vec3 uCentroid;
out vec3 vLocal;
out vec3 vWorld;
flat out vec3 vNormalW;
flat out vec4 vQuat;
flat out vec3 vScale;
flat out vec4 vInfo;
flat out vec4 vState;
flat out float vDust;
flat out float vCleft;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  vDust = iExtra.w;
  vCleft = 0.0;
  vec3 scale = max(vec3(iShape.x, iShape.y, iShape.x), vec3(1e-4));
  vec3 w = iPos.xyz + qrot(iQuat, aPos * scale);
  vWorld = w; vLocal = aPos + uCentroid; vScale = scale; vQuat = iQuat;
  vec3 nl = normalize(aNormal / scale);
  if (length(aNormal) > 2.5) nl = normalize(mix(nl, vec3(0.0, sign(aNormal.y + aPos.y * 0.001), 0.0), 0.8));
  vNormalW = qrot(iQuat, nl);
  vInfo = vec4(iPos.w, iExtra.x, uTime - iExtra.y, iExtra.z);
  float loose = uTime - iShape.z;
  vState = iShape.w < -0.5 ? vec4(0.0, step(1.5, length(aNormal)), -1.0, 0.0)
                          : vec4(exp(-max(loose, 0.0) * 9.0), step(1.5, length(aNormal)), max(loose, 0.0), iShape.w);
  vec3 wp = w;
  if (uMirror > 0.5) wp.y = -wp.y;
  gl_Position = uViewProj * vec4(wp, 1.0);
}`;

  const CRYSTAL_FS = `
#include <common>
#include <noise>
#include <camera>
#include <pbr>
uniform sampler2D uEnvMap, uBehind;
uniform float uHasBehind;
uniform vec4 uPlanes[${MAX_PLANES}];
uniform int uPlaneCount;
uniform int uBounces;
uniform int uCuts;
uniform float uFlatTop;
uniform vec4 uCutA[6], uCutB[6], uSplit[6];
uniform float uMirror, uTime, uAspect;
uniform vec3 uViewPos, uCorePos, uCoreCol, uMoonDir, uMoonCol;
in vec3 vLocal;
in vec3 vWorld;
flat in vec3 vNormalW;
flat in vec4 vQuat;
flat in vec3 vScale;
flat in vec4 vInfo;
flat in vec4 vState;
flat in float vDust;
flat in float vCleft;
out vec4 o;

vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec3 env(vec3 d, float lod){
  vec2 uv = vec2(atan(d.x, -d.z) / TAU + 0.5, clamp(asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5, 0.002, 0.998));
  return textureLod(uEnvMap, uv, lod).rgb;
}
float fresnelIce(float c){ float m = 1.0 - saturate(c); float m2 = m * m; return 0.018 + 0.982 * m2 * m2 * m; }
const mat3 TURN = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);
const vec3 ABSORB = vec3(0.9, 0.25, 0.14);
float exitHit(vec3 ro, vec3 rd, out int id, out int id2, out float gap){
  float tm = 1e5, tm2 = 1e5; id = 0; id2 = 0;
  bool open_ = uFlatTop > 0.5;
  for (int i = 0; i < ${MAX_PLANES}; i++){
    if (i >= uPlaneCount) break;
    vec4 p = uPlanes[i];
    if (open_ && p.y / vScale.y > 0.4 * length(p.xyz / vScale)) continue;
    float dn = dot(p.xyz, rd);
    if (dn > 1e-5){
      float t = (p.w - dot(p.xyz, ro)) / dn;
      if (t > 0.0 && t < tm){ tm2 = tm; id2 = id; tm = t; id = i; }
      else if (t > 0.0 && t < tm2){ tm2 = t; id2 = i; }
    }
  }
  gap = tm2 - tm;
  return tm > 1e4 ? 0.0 : tm;
}
float axisDist(vec3 ro, vec3 rd, float len, float h, out float yAt){
  vec2 b2 = rd.xz;
  float t = clamp(-dot(ro.xz, b2) / max(dot(b2, b2), 1e-6), 0.0, len);
  vec3 p = ro + rd * t;
  yAt = clamp(p.y, 0.0, h);
  return length(p - vec3(0.0, yAt, 0.0));
}
vec2 behindUv(vec3 from, vec3 dir, out float trust){
  float D = dir.y < -0.06 ? clamp((from.y + 0.02) / -dir.y, 0.05, 6.0) : 6.0;
  vec4 c = uViewProj * vec4(from + dir * D, 1.0);
  vec2 here = gl_FragCoord.xy / uViewport;
  if (c.w < 0.05){ trust = 0.0; return here; }
  vec2 uv = here + clamp(c.xy / c.w * 0.5 + 0.5 - here, vec2(-0.11, -0.16), vec2(0.11, 0.16));
  trust = smoothstep(0.0, 0.04, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)));
  return uv;
}

void main(){
  vec3 lpx = dFdx(vLocal) * vScale, lpy = dFdy(vLocal) * vScale;
  if (vWorld.y < 0.0005) discard;
  float seed = vInfo.x;
  vec3 lp = vLocal * vScale;
  float gone = vState.w;
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(uViewPos - vWorld);
  float fracture = vState.y * (vState.z < 0.0 ? 0.7 : smoothstep(0.0, 0.12, vState.z));
  if (fracture > 0.0){
    vec3 ax = qrot(vQuat, vec3(0.0, 1.0, 0.0));
    float along = dot(N, ax);
    N = normalize(mix(N, ax * sign(along), 0.92 * fracture * smoothstep(0.02, 0.2, abs(along))));
  }
  float cleft = vCleft * smoothstep(0.15, 0.45, dot(N, qrot(vQuat, vec3(0.0, 1.0, 0.0))));
  if (dot(N, V) < 0.0){ if (uMirror < 0.5) N = normalize(N + V * (0.02 - dot(N, V))); }
  float yn = saturate(vLocal.y / uAspect);
  float tip = smoothstep(0.6, 0.9, yn) * (1.0 - fracture);
  vec4 qi = vec4(-vQuat.xyz, vQuat.w);
  float pix = length(uViewPos - vWorld) * 0.001;

  float d1 = 1e5, d2 = 1e5; int nearest = 0, second = 0;
  for (int i = 0; i < ${MAX_PLANES}; i++){
    if (i >= uPlaneCount) break;
    vec4 p = uPlanes[i];
    if (uFlatTop > 0.5 && p.y / vScale.y > 0.4 * length(p.xyz / vScale)) continue;
    float dd = (p.w - dot(p.xyz, vLocal)) / length(p.xyz / vScale);
    if (dd < d1){ d2 = d1; d1 = dd; second = nearest; nearest = i; } else if (dd < d2){ d2 = dd; second = i; }
  }
  float lean_ = dot(normalize(uPlanes[nearest].xyz / vScale), normalize(uPlanes[second].xyz / vScale));
  float across_ = max(d2 - d1 * lean_, 0.0) / max(sqrt(max(1.0 - lean_ * lean_, 0.0)), 0.1);
  float loose_ = smoothstep(0.05, 0.7, vState.z);
  if (fracture <= 0.0){
    N = normalize(mix(normalize(qrot(vQuat, uPlanes[nearest].xyz / vScale)), N, 0.07 + 0.5 * loose_));
    if (dot(N, V) < 0.02) N = normalize(N + V * (0.02 - dot(N, V)));
  }
  float brk = max(fracture, cleft);
  if (cleft > 0.0){
    vec3 capN = normalize(qrot(vQuat, vec3(${(Math.cos(2.4) * 0.85).toFixed(4)}, 1.0, ${(Math.sin(2.4) * 0.85).toFixed(4)}) / vScale));
    if (dot(capN, V) < 0.02) capN = normalize(capN + V * (0.02 - dot(capN, V)));
    N = normalize(mix(N, capN, 0.9 * cleft));
    fracture *= 1.0 - 0.8 * cleft;
  }
  float bend_ = 0.16 + 0.84 * smoothstep(0.98, 0.8, lean_);
  float rim_ = across_;
  if (fracture > 0.0){
    float slant_ = dot(qrot(qi, normalize(vNormalW)), normalize(uPlanes[nearest].xyz / vScale));
    rim_ = max(d1, 0.0) / max(sqrt(max(1.0 - slant_ * slant_, 0.0)), 0.12);
    bend_ = 1.0;
  }
  float edge = exp(-rim_ / (0.0014 + pix * 0.75)) * bend_;

  float fn = fbm(lp * 13.0 + seed * 37.0, 4);
  float front = (1.0 - exp(-max(vInfo.z, 0.0) * 0.55)) * (0.16 + 0.3 * vInfo.w);
  float hoarN = fn * 0.64 + vnoise(TURN * lp * 43.0 + seed * 5.0) * 0.24 + mix(0.5, vnoise(TURN * lp * 110.0), saturate(1.6 - pix * 110.0)) * 0.12;
  float want = 0.98 * (1.0 - smoothstep(0.0, 1.0, yn / max(front, 1e-3)));
  float aged = smoothstep(0.2, 2.6, vInfo.z);
  want += 0.42 * exp(-across_ / 0.018) * smoothstep(0.42, 0.7, vnoise(lp * 8.0 + seed * 23.0) + 0.3 * (0.45 - yn)) * aged * vInfo.w;
  want += 0.5 * smoothstep(0.12, 0.7, N.y) * aged * vInfo.w * (1.0 - fracture) * (1.0 - cleft);
  float shed = 1.0 - smoothstep(0.0, 0.4, vState.z) * smoothstep(0.32, 0.6, vnoise(TURN * lp * 11.0 + seed * 4.0));
  float rime = smoothstep(-0.01, 0.06, want * (1.0 - 0.35 * loose_) - hoarN) * (0.72 + 0.28 * vInfo.w) * shed;
  float wav = fbm(lp * vec3(5.0, 2.2, 5.0) + seed * 11.0, 3);
  vec3 tp_ = TURN * lp;
  vec3 bumpN = vec3(vnoise(tp_ * 17.0 + 1.0), vnoise(tp_ * 17.0 + 5.0), vnoise(tp_ * 17.0 + 9.0)) - 0.5;
  vec3 sp_ = TURN * (lp * vec3(1.3, 0.34, 1.3));
  vec3 sweep = vec3(vnoise(sp_ * 3.4 + seed * 5.0), vnoise(sp_ * 3.4 + 40.0), vnoise(sp_ * 3.4 + 80.0)) - 0.5;
  float stri = (vnoise2(vec2(lp.y * 70.0 + wav * 4.0, seed * 9.0)) - 0.5) * (1.0 - smoothstep(0.02, 0.4, vState.z));
  vec3 axisW = qrot(vQuat, vec3(0.0, 1.0, 0.0));
  float calm = 1.0 - 0.95 * (vState.z < -0.5 ? exp(-max(vInfo.z, 0.0) * 1.5) : 0.0);
  vec3 Nm = normalize(N + sweep * 0.035 * calm + bumpN * (0.01 + 0.6 * rime) * (0.4 + 0.6 * calm) + axisW * stri * 0.035 * calm);
  vec3 cut = normalize(vec3(hash11(seed * 5.1) - 0.5, 0.8 * (hash11(seed * 9.7) - 0.5), hash11(seed * 2.3) - 0.5));
  float rip = sin(dot(lp, cut) * 60.0 + 6.0 * vnoise(lp * 11.0 + seed)) * (1.0 - smoothstep(0.6, 2.0, pix * 90.0))
            * smoothstep(0.45, 0.72, vnoise(TURN * lp * 4.0 + seed * 3.0));
  Nm = normalize(Nm + cross(N, cut) * rip * 0.007 * calm);
  float rad_ = vScale.x;
  float capF = smoothstep(0.4, 0.68, abs(dot(N, axisW))) * (1.0 - fracture) * (1.0 - cleft);
  Nm = normalize(Nm + (bumpN * 0.35 + sweep * 0.2) * capF);
  rime = max(rime, capF * smoothstep(0.34, 0.7, vnoise(TURN * lp * 13.0 + seed * 5.0)) * (0.35 + 0.45 * smoothstep(0.2, 2.6, vInfo.z)) * vInfo.w);
  rime *= 1.0 - saturate(brk * 1.5);
  float cleftShell = 0.0;
  if (cleft > 0.0){
    vec3 from_ = lp - vec3(rad_ * 0.7, uAspect * vScale.y * 0.9, -rad_ * 0.4);
    float run_ = length(from_) * 105.0 + 4.0 * vnoise(TURN * lp * 9.0 + seed);
    vec3 across = from_ - N * dot(from_, N);
    Nm = normalize(Nm + normalize(across + 1e-5) * sin(run_ * 0.45) * 0.07 * cleft * (1.0 - smoothstep(0.7, 2.2, pix * 105.0)));
    cleftShell = pow(max(sin(run_ * 0.5 + 0.7), 0.0), 6.0) * (1.0 - smoothstep(0.7, 2.2, pix * 52.0)) * cleft;
  }
  float shell_ = 0.0, hackle = 0.0, crush_ = 0.0;
  if (fracture > 0.0){
    float at_ = hash11(seed * 91.7 + 0.37) * TAU;
    vec2 in_ = -vec2(cos(at_), sin(at_));
    vec2 q_ = lp.xz + in_ * rad_ * 0.85;
    float r_ = length(q_) / rad_;
    float arc = sqrt(r_) * 17.0 + 0.7 * vnoise(lp * 6.0 + seed);
    float fade_ = 1.0 - smoothstep(0.5, 1.6, pix * 8.5 / (rad_ * sqrt(max(r_, 0.1))));
    vec3 radial = qrot(vQuat, vec3(q_.x, 0.0, q_.y) / max(length(q_), 1e-4));
    radial -= N * dot(radial, N);
    N = normalize(N + radial * (min(r_, 1.7) - 0.85) * 0.24 * fracture);
    Nm = normalize(mix(Nm, N + radial * cos(arc) * 0.1 * fade_ + sweep * 0.12 + bumpN * 0.05, fracture));
    shell_ = pow(max(sin(arc + 0.6), 0.0), 5.0) * fade_ * smoothstep(0.08, 0.3, r_);
    float fan = atan(dot(q_, vec2(-in_.y, in_.x)), dot(q_, in_)) * 19.0 + 0.5 * vnoise(lp * 9.0 + 4.0);
    hackle = smoothstep(0.6, 0.85, vnoise2(vec2(fan, r_ * 1.7 + seed * 13.0))) * smoothstep(0.35, 1.3, r_)
           * (1.0 - smoothstep(0.5, 1.6, pix * 19.0 / (rad_ * max(r_, 0.35)))) * exp(-rim_ / (0.006 + 0.16 * rad_));
    crush_ = smoothstep(0.44, 0.62, vnoise(TURN * lp * 27.0 + seed) * 0.55 + vnoise(TURN * lp * 79.0) * 0.45) * exp(-rim_ / (0.004 + 0.05 * rad_));
  }
  if (loose_ > 0.0){
    vec3 tq = TURN * lp * 9.0 + seed * 17.0, tf = TURN * lp * 26.0 + seed * 5.0;
    vec3 dent = (vec3(vnoise(tq + 3.0), vnoise(tq + 23.0), vnoise(tq + 43.0)) - 0.5) * 0.3
              + (vec3(vnoise(tf + 7.0), vnoise(tf + 31.0), vnoise(tf + 53.0)) - 0.5) * 0.12 * (1.0 - smoothstep(0.6, 1.8, pix * 26.0));
    Nm = normalize(Nm + dent * loose_ * (1.0 - fracture));
  }
  float NoV = max(dot(Nm, V), 0.0);
  float F = fresnelIce(NoV);
  float dull_ = max(fracture, capF);
  F = mix(F, min(F, 0.13), dull_);
  float cloud = fbm(TURN * lp * 6.0 + seed * 9.0, 3);
  float fresh_ = saturate(1.0 - calm);
  vec3 refl = env(reflect(-V, Nm), 0.3 + rime * 4.0 + dull_ * 3.6 + tip * 0.6 + loose_ * 2.0 + fresh_ * 2.6);
  refl = mix(refl, min(refl, vec3(0.75)), dull_);
  refl = mix(refl, vec3(dot(refl, vec3(0.25, 0.55, 0.2))) * vec3(0.86, 1.0, 1.12), 0.35 * loose_);

  float rad = vScale.x;
  float axH = uAspect * vScale.y * 0.82;
  float stress = vState.x;
  vec3 fracN[3]; float fracD[3];
  vec3 imp = vec3((hash11(seed * 3.1) - 0.5) * rad, axH * (0.1 + 0.22 * hash11(seed * 7.7)), (hash11(seed * 5.3) - 0.5) * rad);
  for (int k = 0; k < 3; k++){
    float fk = float(k);
    float a = hash11(seed * 13.0 + fk * 1.7) * TAU, ny = (hash11(seed * 17.0 + fk * 2.9) - 0.5) * 1.5;
    fracN[k] = normalize(vec3(cos(a), ny, sin(a)));
    fracD[k] = dot(fracN[k], imp + vec3(0.0, (fk - 1.0) * axH * 0.13, 0.0));
  }

  vec3 Ns = normalize(qrot(vQuat, vec3(vLocal.x, 0.12 * rad, vLocal.z)));
  vec3 Nr = normalize(mix(Nm, N, max(max(0.8 * loose_ * (1.0 - fracture), 0.82 * fracture), 0.9 * capF)));
  vec3 Tw = refract(-V, normalize(mix(Nr, Ns, mix(0.95, 0.06, calm) * (1.0 - fracture) * (1.0 - 0.6 * loose_))), 1.0 / 1.31);
  if (dot(Tw, Tw) < 0.5) Tw = -V;
  vec3 ro = vLocal + normalize(uPlanes[nearest].xyz / vScale) * max(d1, 0.0) * 0.92 * step(brk, 0.01) / vScale;
  vec3 rd = qrot(qi, Tw) / vScale;
  ro += rd * 0.0015;
  vec3 thr = vec3(1.0);
  vec3 trans = vec3(0.0), caught = vec3(0.0);
  float glowAcc = 0.0, milk = 0.0, beads = 0.0, split = 0.0, path = 0.0;
  float hs = hash11(seed * 91.7 + 0.37);
  vec3 moonL = qrot(qi, uMoonDir);
  vec2 moonH = moonL.xz / max(length(moonL.xz), 1e-3);
  vec3 Lc = uCorePos - vWorld; float dc2 = dot(Lc, Lc); vec3 L = Lc / sqrt(dc2);
  vec3 white = vec3(0.8, 0.9, 0.98) * (uMoonCol * (0.35 + 0.65 * max(dot(N, uMoonDir), 0.0)) * 0.78 + vec3(0.07, 0.15, 0.185) + uCoreCol * 0.06 / (1.0 + dc2 * 1.5));
  for (int b = 0; b < 4; b++){
    if (b >= uBounces) break;
    int id, id2;
    float gap;
    float t = exitHit(ro, rd, id, id2, gap);
    path += t;
    vec3 sro = ro * vScale, srd = rd * vScale;
    float yAt;
    float ad = axisDist(sro, srd, t, axH, yAt);
    float yf = yAt / max(axH, 1e-3);
    float core = exp(-ad * ad / (rad * rad * 0.055)) * saturate(t / (rad * 1.2)) * (1.0 - smoothstep(0.42, 0.97, yf));
    glowAcc += core * 0.8 * mix(1.15, 0.4, yf) * luma(thr);
    if (b < 1){
      float through = 1.0, sound = smoothstep(0.05, 0.11, rad) * (1.0 - loose_ * (1.0 - fracture)) * smoothstep(0.15, 1.1, vInfo.z);
      for (int k = 0; k < 3; k++){
        if (sound <= 0.0) break;
        float fk = float(k);
        float h1 = hash11(seed * 53.1 + fk * 1.93), h2 = hash11(seed * 27.7 + fk * 3.17), h3 = hash11(seed * 71.3 + fk * 2.41);
        float az = h3 * TAU, tl = 0.4 + 0.7 * h2;
        vec3 pn = vec3(cos(az) * sin(tl), cos(tl), sin(az) * sin(tl)), dip = vec3(cos(az) * cos(tl), -sin(tl), sin(az) * cos(tl)), lie = cross(pn, dip);
        vec3 from_ = (sro - vec3(0.0, axH * (0.1 + 0.27 * fk + 0.24 * h1), 0.0)) / rad;
        float off_ = dot(from_, pn);
        vec2 e_ = vec2(dot(from_, dip), dot(from_, lie));
        float opens = smoothstep(0.5, 0.72, vnoise(vec3(e_ * 1.5, seed * 5.0 + fk * 3.0)));
        float line_ = off_ * rad + (vnoise(lp * 41.0) - 0.5) * 0.005;
        caught += white * (1.0 - smoothstep(0.3, 1.25, abs(line_) / max(abs(dot(lpx, pn)) + abs(dot(lpy, pn)), 1e-5))) * opens * 0.46 * sound;
        float dn = dot(srd, pn);
        if (abs(dn) < 0.02) continue;
        float tp = -off_ * rad / dn;
        if (tp <= 0.0 || tp >= t) continue;
        vec3 q_ = from_ + srd * tp / rad;
        vec2 uv_ = vec2(dot(q_, dip), dot(q_, lie));
        float n1 = vnoise(vec3(uv_ * 1.15 + 11.0, seed * 9.0 + fk * 5.0)), n2 = vnoise(vec3(uv_ * vec2(1.6, 5.3), seed * 3.0 + fk)), n3 = vnoise(vec3(uv_ * vec2(3.9, 14.0), seed * 7.0 + fk));
        float reach_ = smoothstep(0.42, 0.85, n1 - 0.2 * uv_.x);
        reach_ *= smoothstep(0.24, 0.5, abs(dn));
        float w_ = reach_ * (0.1 + 0.9 * smoothstep(0.38, 0.8, n2 * 0.62 + n3 * 0.38));
        float glance = reach_ * (0.3 + 0.7 * n2) * (1.0 - smoothstep(0.3, 0.72, abs(dn)));
        vec3 seen_ = env(qrot(vQuat, reflect(srd, pn)), 3.0);
        seen_ = mix(seen_, vec3(dot(seen_, vec3(0.25, 0.55, 0.2))) * vec3(0.92, 1.0, 1.06), 0.6);
        caught += through * exp(-tp * ABSORB) * (white * w_ * 0.32 + seen_ * glance * 0.26) * sound;
        through *= 1.0 - saturate(w_ * 0.35 + glance * 0.2) * sound;
      }
      float along2 = max(dot(srd.xz, srd.xz), 1e-6);
      float tc = clamp(-dot(sro.xz, srd.xz) / along2, 0.0, t);
      vec3 mid = sro + srd * tc;
      float off = length(mid.xz) / rad;
      float cn = vnoise(TURN * vec3(mid.x, mid.y * 0.4, mid.z) * (2.6 / rad) + seed * 7.0);
      float dens = smoothstep(0.36, 0.0, mid.y / max(axH, 1e-3) + (cn - 0.5) * 0.42) * (1.0 - smoothstep(0.3, 0.85, off + (cn - 0.5) * 0.5));
      if (dens > 0.0){
        vec2 tq = vec2(dot(mid.xz, vec2(-srd.z, srd.x)), mid.y);
        float threads = vnoise2(vec2(tq.x * 150.0 + cn * 3.0, tq.y * 7.0 + seed * 40.0)) * 0.6 + vnoise2(vec2(tq.x * 61.0 + 7.0, tq.y * 4.0 + seed * 11.0)) * 0.4;
        milk = dens * (0.18 + 0.82 * smoothstep(0.38, 0.72, threads));
        float deep = 1.0 - dot(mid.xz, moonH) / rad;
        caught += through * white * milk * (0.12 + 1.0 * exp(-deep * 1.5));
        through *= 1.0 - 0.75 * milk;
      }
      for (int k = 0; k < 3; k++){
        float fk = float(k);
        float a = hs * 31.0 + fk * 2.2;
        vec2 at = vec2(cos(a), sin(a)) * rad * (0.18 + 0.32 * fract(hs * 9.0 + fk * 0.6));
        float tc = -dot(sro.xz - at, srd.xz) / max(dot(srd.xz, srd.xz), 1e-6);
        if (tc <= 0.0 || tc >= t) continue;
        float y = sro.y + srd.y * tc;
        float cell = y * 31.0 + fk * 0.37 + hs * 5.0;
        float id = floor(cell) + fk * 17.0 + hs * 100.0;
        float hb = hash11(id), hj = hash11(id * 1.7 + 3.1), hl = hash11(id * 2.9 + 7.7);
        float size = 0.0016 + 0.0062 * hb * hb * hb;
        at += (vec2(hj, hl) - 0.5) * rad * 0.1;
        tc = -dot(sro.xz - at, srd.xz) / max(dot(srd.xz, srd.xz), 1e-6);
        vec2 e = vec2(length(sro.xz + srd.xz * tc - at), (fract(cell) - 0.5 + (hl - 0.5) * 0.5) / 31.0);
        float run = smoothstep(0.42, 0.62, vnoise2(vec2(y * 5.0 + fk * 7.3, hs * 13.0 + fk)));
        beads += (1.0 - smoothstep(size * 0.5, size + pix * 0.7, length(e))) * step(0.3, hj) * run * step(y, axH * 0.75) * step(0.0, y) * min(size / (pix + 1e-4), 1.0);
      }
      thr *= through;
    }
    if (stress > 0.001 && b < 1){
      for (int k = 0; k < 3; k++){
        float dn = dot(srd, fracN[k]);
        float tf = (fracD[k] - dot(sro, fracN[k])) / (abs(dn) < 1e-4 ? 1e-4 : dn);
        if (tf > 0.0 && tf < t){
          vec3 hit = sro + srd * tf;
          float reach = stress * axH * 1.35;
          split += smoothstep(reach, reach - 0.25, length(hit - imp)) * smoothstep(0.46, 0.72, fbm(TURN * hit * 11.0 + float(k) * 5.0, 3)) * luma(thr);
        }
      }
    }
    thr *= exp(-t * ABSORB);
    vec3 p1 = ro + rd * t;
    float capX = smoothstep(0.35, 0.65, abs(normalize(uPlanes[id].xyz / vScale).y));
    vec3 nl = mix(normalize(uPlanes[id].xyz / vScale), normalize(uPlanes[id2].xyz / vScale), 0.5 * (1.0 - smoothstep(0.0, 0.012 + 0.1 * capX, gap)));
    if (id == 0){
      trans += thr * white * (0.05 + 0.12 * vnoise(TURN * p1 * vScale * 14.0 + seed * 3.0));
      thr = vec3(0.0);
      break;
    }
    vec3 nw = normalize(qrot(vQuat, nl));
    vec3 Tc = normalize(qrot(vQuat, rd * vScale));
    vec3 ripl = vec3(0.0);
    if (b < 2){
      vec3 wp = TURN * (p1 * vScale * vec3(1.1, 0.6, 1.1)) * 9.0;
      ripl = vec3(vnoise(wp + 2.0), vnoise(wp + 6.0), vnoise(wp + 10.0)) - 0.5;
    }
    nw = normalize(nw + (sweep * 0.008 + ripl * 0.01) * calm);
    nw = normalize(mix(nw, Tc, 0.82 * capX) + ripl * 0.25 * capX * (1.0 - 0.85 * max(brk, loose_)));
    vec3 Tg = refract(Tc, -nw, 1.31);
    float ex = 0.0;
    if (dot(Tg, Tg) > 0.5){
      float lod = 0.25 + rime * 3.0 + fracture * 0.8 + tip * 0.9 + float(b) * 1.1 + capX * (1.2 + 1.4 * brk) + loose_ * (1.2 - 0.6 * fracture) + 0.7 * exp(-across_ / 0.009);
      ex = (1.0 - fresnelIce(dot(Tg, nw))) * smoothstep(0.0, 0.4, dot(Tg, nw));
      vec3 e = env(Tg, lod + 1.3 + fresh_ * 1.2 + loose_ * 1.5);
      if (uHasBehind > 0.5 && b < 2){
        vec3 from = vWorld + Tc * t * step(0.5, float(b));
        if (b == 0) from = vWorld + Tw * t;
        float trust;
        vec2 uv = behindUv(from, Tg, trust) + sweep.xy * 0.004 * calm;
        vec3 seen = textureLod(uBehind, uv, lod).rgb;
        float hot = smoothstep(0.25, 1.2, seen.r - seen.b * 0.5);
        if (hot > 0.0) seen = mix(seen, textureLod(uBehind, uv, lod + 3.6).rgb * 0.7, hot);
        e = mix(e, seen * 1.05, trust);
      }
      e /= 1.0 + max(luma(e) - 0.22, 0.0) * 1.6;
      if (b > 0) e = mix(e, vec3(dot(e, vec3(0.25, 0.55, 0.2))) * vec3(0.84, 1.0, 1.06), 0.3) * 0.78;
      if (uHasBehind < 0.5) e = mix(e, vec3(dot(e, vec3(0.25, 0.55, 0.2))) * vec3(0.8, 1.0, 1.08), 0.55) * 0.6;
      trans += thr * ex * e;
    }
    thr *= 1.0 - ex;
    vec3 Ri = reflect(Tc, -nw);
    ro = p1;
    rd = qrot(qi, Ri) / vScale;
    ro += rd * 0.0008;
    if (maxc(thr) < 0.03) break;
  }
  trans += thr * env(normalize(qrot(vQuat, rd * vScale)), 2.2 + fresh_ * 1.4) * 0.8 + caught;
  trans = mix(trans, vec3(dot(trans, vec3(0.25, 0.55, 0.2))) * vec3(0.72, 1.0, 1.13), 0.55 * loose_);
  trans /= 1.0 + max(luma(trans) - 0.2, 0.0) * 2.2 * max(fracture, cleft);

  float thick = saturate(path / (rad * 4.0 + 0.02));
  float lit_ = exp(-(1.0 - dot(lp.xz, moonH) / rad) * 1.1);
  vec3 body = (vec3(0.0015, 0.008, 0.014) + uMoonCol * vec3(0.01, 0.026, 0.036) * lit_) * (0.25 + thick);
  body += vec3(0.012, 0.05, 0.085) * pow(max(dot(-V, uMoonDir), 0.0), 3.0);
  body += vec3(0.04, 0.17, 0.27) * maxc(uCoreCol) / (1.0 + dc2 * 2.2) * 0.1 * (0.3 + thick);
  float key = 0.82 + 0.36 * saturate(dot(N, normalize(vec3(-0.62, 0.45, 0.64))));
  vec3 col = refl * F * (1.2 - 0.3 * loose_) + (trans * key + body) * (1.0 - F);
  col += white * beads * 0.6 * (1.0 - smoothstep(0.02, 0.4, vState.z)) * (1.0 - F);

  col += white * cleftShell * 0.05 * (1.0 - F);

  float throb = stress * stress * (0.5 + 0.5 * sin(uTime * 17.0 + seed * 31.0));
  float glow = vInfo.y * (0.012 + 1.15 * exp(-max(vInfo.z, 0.0) * 2.6) * (0.3 + 0.7 * smoothstep(0.03, 0.22, vInfo.z)) + stress * stress * 0.3 + throb * 0.1);
  vec3 glowCol = mix(vec3(0.1, 0.37, 0.62), vec3(0.42, 0.8, 0.88), saturate(glowAcc * 0.7)) * 0.72;
  col += glowCol * glowAcc * glow * (1.0 - F);
  col += vec3(0.5, 0.82, 1.0) * milk * glow * 0.14;
  col += vec3(0.6, 0.85, 1.0) * split * stress * 0.3 * (1.0 - F);
  if (fracture > 0.0){
    vec3 alb = mix(vec3(0.82, 0.94, 1.02), vec3(0.72, 0.88, 1.0), loose_);
    vec3 fc = alb / PI * (uMoonCol * max(dot(Nm, uMoonDir) * 0.8 + 0.2, 0.0) * 1.8 + vec3(0.02, 0.055, 0.07) * 2.6 + vec3(0.04, 0.11, 0.19) * (1.0 + 0.5 * Nm.y))
            + alb * uCoreCol * max(dot(Nm, L), 0.0) / (PI * (1.0 + dc2)) * 0.6;
    col = mix(col, fc + col * 0.3, fracture * saturate(0.06 + 0.03 * loose_ + 0.05 * shell_ + 0.34 * hackle + 0.45 * edge + 0.6 * crush_));
  }
  if (rime > 0.001){
    vec3 step_ = qrot(qi, uMoonDir) * 0.011;
    vec3 hp = TURN * lp * vec3(41.0) + seed * 7.0, hq = TURN * (lp + step_) * vec3(41.0) + seed * 7.0;
    float fine_ = saturate(1.7 - pix * 105.0);
    float here_ = vnoise(hp) * 0.6 + mix(0.5, vnoise(hp * 2.3), fine_) * 0.4, there_ = vnoise(hq) * 0.6 + mix(0.5, vnoise(hq * 2.3), fine_) * 0.4;
    float relief = saturate(0.55 + (here_ - there_) * 1.1), pit = smoothstep(0.15, 0.6, here_);
    vec3 alb = vec3(0.84, 0.91, 0.97);
    vec3 rc = alb / PI * (uMoonCol * max(dot(N, uMoonDir) * 0.6 + 0.4, 0.0) * 3.6 * relief + (vec3(0.085, 0.17, 0.22) + vec3(0.03, 0.08, 0.11) * N.y) * (0.62 + 0.5 * pit));
    rc += alb * uCoreCol * max(dot(Nm, L) * 0.7 + 0.3, 0.0) / (PI * (1.0 + dc2 * 1.6)) * 0.4 * (0.5 + 0.5 * pit);
    rc += glowCol * glow * 0.08;
    col = mix(col, rc, rime * (0.8 + 0.16 * pit));
  }
  float newly = vState.z < -0.5 ? exp(-max(vInfo.z, 0.0) * 8.0) : 0.0;
  if (newly > 0.01){
    float lines = vnoise2(vec2(dot(lp.xz, vec2(38.0, 21.0)), seed * 13.0)) * 0.65 + vnoise2(vec2(dot(lp.xz, vec2(-47.0, 83.0)), seed * 5.0 + lp.y * 2.0)) * 0.35;
    float sl = lines * 0.56 + vnoise(TURN * lp * 27.0 + seed) * 0.3 + vnoise(lp * 71.0) * 0.14;
    float side_ = saturate(dot(N, normalize(vec3(-0.62, 0.45, 0.64))));
    vec3 wet = white * (0.3 + 0.65 * sl) * (0.12 + 1.6 * side_ * side_) + glowCol * glow * 0.04;
    col = mix(col, wet, newly * saturate(0.08 + 0.8 * smoothstep(0.42, 0.7, sl)) * smoothstep(2.4, 0.2, vWorld.y) * (1.0 - 0.8 * edge));
    col += vec3(0.75, 0.9, 1.0) * edge * newly * (0.25 + 0.5 * sl);
    col *= mix(1.0, (0.55 + 0.9 * side_) * (0.78 + 0.44 * smoothstep(0.32, 0.68, lines)), newly * (1.0 - edge));
  }
  float fallen = smoothstep(0.05, 0.7, vState.z);
  if (fallen > 0.0){
    float craze = smoothstep(0.46, 0.84, fbm(TURN * lp * 5.5 + seed * 13.0, 3)) * (0.85 + 0.3 * vnoise(TURN * lp * 61.0));
    float up = smoothstep(0.1, 0.9, N.y);
    vec3 skyUp = env(normalize(vec3(N.x * 0.4, 1.0, N.z * 0.4)), 5.5);
    vec3 wF = white * vec3(0.66, 0.8, 0.92);
    col += fallen * (wF * craze * (0.05 + 0.08 * up) + skyUp * up * (0.05 + 0.05 * cloud));
    float haze_ = smoothstep(0.3, 0.75, fbm(TURN * lp * 5.0 + seed * 31.0, 3));
    col = mix(col, wF * (0.3 + 0.26 * up) + col * 0.5, fallen * haze_ * 0.2 * (1.0 - 0.6 * fracture) * (1.0 - F));
    float veils = 0.0;
    for (int k = 0; k < 2; k++){
      float fk = float(k);
      vec3 vn = normalize(vec3(hash11(seed * 13.1 + fk * 0.71), hash11(seed * 7.7 + fk * 1.37), hash11(seed * 3.3 + fk * 2.11)) - 0.5);
      float dv = dot(lp - vec3(0.0, uAspect * vScale.y * (0.15 + 0.7 * hash11(seed * 29.0 + fk * 0.93)), 0.0), vn)
               + (vnoise(lp * 57.0 + fk * 9.0) - 0.5) * 0.004;
      veils += (1.0 - smoothstep(0.3, 1.25, abs(dv) / max(abs(dot(lpx, vn)) + abs(dot(lpy, vn)), 1e-5))) * smoothstep(0.4, 0.66, vnoise(TURN * lp * 13.0 + fk * 11.0 + seed * 5.0));
    }
    col += fallen * wF * min(veils, 1.0) * 0.36 * (1.0 - F);
    col = mix(col, max(col, wF * (0.05 + 0.05 * up)), fallen * (1.0 - 0.65 * fracture));
  }
  vec3 Rf = reflect(-V, normalize(N + sweep * 0.1));
  float facet = pow(max(dot(Rf, normalize(vec3(-0.74, 0.34, 0.58))), 0.0), 110.0) * 0.55
              + pow(max(dot(Rf, normalize(vec3(0.52, 0.45, 0.72))), 0.0), 150.0) * 0.4
              + pow(max(dot(Rf, uMoonDir), 0.0), 70.0) * 0.7;
  float patch_ = smoothstep(0.25, 0.85, vnoise(TURN * (lp * vec3(6.0, 1.2, 6.0)) + seed * 3.0));
  float arris = exp(-rim_ / (0.002 + pix * 1.2)) * bend_;
  col += vec3(0.72, 0.9, 1.0) * min(facet, 0.45) * (1.0 - rime) * (0.15 + 0.85 * patch_) * (0.1 + 1.5 * arris);
  col += shadeGGX(Nm, V, uMoonDir, vec3(0.0), 0.055 + 0.32 * rime, vec3(0.022)) * uMoonCol * 2.2;
  col += shadeGGX(Nm, V, L, vec3(0.0), 0.09 + 0.3 * rime, vec3(0.022)) * uCoreCol / (1.0 + dc2 * 0.8) * 0.8;
  vec3 R = reflect(-V, Nm);
  vec3 edgeCol = env(normalize(R + bumpN * 0.15), 2.8) * 1.6 + env(normalize(-V + Nm * 0.6), 2.8) * 0.5 + vec3(0.04, 0.13, 0.2) * (0.3 + glow * 0.4) + uMoonCol * 0.16;
  edgeCol = mix(edgeCol, vec3(dot(edgeCol, vec3(0.25, 0.55, 0.2))) * vec3(0.92, 1.0, 1.05), 0.6);
  float edgeVar = 0.08 + 2.2 * sq(smoothstep(0.3, 0.82, vnoise(TURN * (lp * vec3(11.0, 3.0, 11.0)) + seed * 61.0)));
  col += edgeCol * edge * edgeVar * 0.72 * (1.0 + 0.95 * smoothstep(0.05, 0.7, vState.z));
  vec3 cell = floor(lp * 85.0 + seed * 53.0);
  vec3 h = hashI3(ivec3(cell));
  vec3 mn = normalize(N + (h - 0.5) * 0.7);
  float gl = pow(max(dot(reflect(-V, mn), uMoonDir), 0.0), 420.0) + pow(max(dot(reflect(-V, mn), normalize(vec3(-0.7, 0.35, 0.6))), 0.0), 420.0);
  col += vec3(0.85, 0.95, 1.0) * gl * step(0.93, h.z) * smoothstep(0.55, 0.2, length(fract(lp * 85.0 + seed * 53.0) - 0.5 - (h - 0.5) * 0.5)) * 5.0
       * saturate(0.012 / (pix * 5.0)) * (1.0 - smoothstep(0.02, 0.4, vState.z));

  if (stress > 0.001 && vState.z < 0.0){
    float reach = stress * axH * 1.35;
    float grow = smoothstep(reach, reach - 0.12, length(lp - imp) + (vnoise(lp * 9.0) - 0.5) * 0.3);
    float line = 0.0, gap = 0.0, flank = 0.0;
    for (int k = 0; k < 3; k++){
      float fk = float(k);
      float sd = dot(fracN[k], lp) - fracD[k] + (vnoise(lp * 17.0 + fk * 5.0) - 0.5) * 0.02 + (vnoise(lp * 57.0 + fk) - 0.5) * 0.006;
      float d = abs(sd);
      float part = smoothstep(0.42, 0.62, vnoise(lp * 5.0 + fk * 11.0 + seed * 3.0));
      line = max(line, (1.0 - smoothstep(pix * 0.6, pix * 2.4, d)) * part * smoothstep(0.3, 0.65, vnoise(lp * 23.0 + fk * 3.0)));
      flank = max(flank, exp(-d / 0.014) * step(0.0, sd) * part * smoothstep(0.2, 0.8, vnoise(lp * vec3(31.0, 9.0, 31.0) + fk)));
      gap = max(gap, (1.0 - smoothstep(0.012, 0.036 + pix * 3.0, d)) * part * step(sd, 0.0));
    }
    col *= 1.0 - 0.6 * saturate(gap - line) * grow * stress;
    col += vec3(0.56, 0.8, 1.0) * (line * (0.08 + 0.3 * stress) + flank * (0.05 + 0.16 * stress)) * grow;
    float run = smoothstep(0.45, 0.97, stress);
    if (run > 0.0){
      float th = atan(vLocal.z, vLocal.x);
      float sheet = 0.0, glint = 0.0, dark = 0.0;
      float jag = (abs(vnoise(lp * 9.0 + seed) * 2.0 - 1.0) - 0.4) * 0.11 + (abs(vnoise(lp * 29.0) * 2.0 - 1.0) - 0.4) * 0.045 + (vnoise(lp * 91.0) - 0.5) * 0.018;
      for (int k = 0; k < 6; k++){
        if (k >= uCuts) break;
        vec4 a = uCutA[k], c = uCutB[k];
        float y = a.x + a.y * cos(th - a.z) + a.w * cos(3.0 * th - c.x) + c.y * cos(7.0 * th - c.z);
        float fk = float(k);
        float side = fract(fk * 0.618 + seed) < 0.5 ? 1.0 : -1.0;
        float dy = ((vLocal.y - y) * vScale.y + jag) * side;
        float show = smoothstep(fk / float(uCuts), fk / float(uCuts) + 0.2, run * 1.2);
        float patchw = vnoise(lp * 6.0 + fk * 7.0 + seed);
        float wide = 0.002 + 0.028 * sq(smoothstep(0.42, 0.85, patchw));
        float runs = smoothstep(0.34, 0.54, vnoise(lp * 5.0 + fk * 13.0 + seed * 7.0));
        sheet = max(sheet, smoothstep(-pix, pix, dy) * exp(-max(dy, 0.0) / wide) * smoothstep(0.42, 0.62, patchw) * show * runs);
        glint = max(glint, (1.0 - smoothstep(pix * 0.7, pix * 2.6, abs(dy))) * show * smoothstep(0.42, 0.7, vnoise(lp * 19.0 + fk * 5.0 + seed)) * runs);
        dark = max(dark, (1.0 - smoothstep(0.006 + pix, 0.022 + pix * 3.0, abs(dy + 0.018 + pix * 2.0))) * show * smoothstep(0.35, 0.6, patchw) * runs);
      }
      for (int k = 0; k < 6; k++){
        vec4 s = uSplit[k];
        if (s.w <= 0.0 || vLocal.y < s.y || vLocal.y > s.z) continue;
        float dd = atan(sin(th - s.x), cos(th - s.x)) * length(lp.xz) + jag * 1.6;
        float patchw = vnoise(lp * 7.0 + float(k) * 11.0 + seed * 5.0);
        float ends = smoothstep(0.0, 0.3, vLocal.y - s.y) * smoothstep(0.0, 0.3, s.z - vLocal.y);
        sheet = max(sheet, smoothstep(-pix, pix, dd) * exp(-max(dd, 0.0) / (0.004 + 0.06 * patchw)) * smoothstep(0.45, 0.65, patchw) * ends * run);
        glint = max(glint, (1.0 - smoothstep(pix * 0.35, pix * 1.5, abs(dd))) * run * ends * smoothstep(0.55, 0.75, vnoise(lp * 23.0 + float(k))));
      }
      sheet *= 0.35 + 0.65 * smoothstep(0.25, 0.75, vnoise(lp * vec3(58.0, 11.0, 58.0) + seed * 9.0));
      col *= 1.0 - 0.55 * dark * run;
      col = mix(col, vec3(0.66, 0.86, 1.0) * (0.3 + 0.3 * luma(white) * 3.0 + glow * 0.35), saturate(sheet * 0.3 + glint * 0.28));
    }
  }
  if (vDust > 0.001){
    float lay = smoothstep(0.3, 0.85, Nm.y + (vnoise(lp * 17.0 + seed) - 0.5) * 0.3) * min(vDust, 1.0)
              * (0.7 + 0.3 * smoothstep(0.3, 0.6, vnoise(lp * 13.0 + seed * 3.0) + 0.15));
    lay = max(lay, saturate(vDust - 1.0) * smoothstep(-0.6, 0.35, Nm.y + (vnoise(lp * vec3(19.0, 19.0, 6.0) + seed * 5.0) - 0.5) * 0.5));
    col = mix(col, white * (0.45 + 0.3 * vnoise(lp * 61.0)), lay * 0.62);
  }
  if (gone > 0.001){
    float patchy = vnoise(lp * 21.0 + seed * 7.0) * 0.65 + vnoise(lp * 67.0) * 0.35;
    col = mix(col, white * (0.12 + 0.75 * vnoise(lp * 50.0) * vnoise(lp * 137.0 + 7.0)), smoothstep(0.0, 0.5, gone + patchy - 0.55) * 0.6);
  }
  if (vState.z < -0.5){
    float hw = vWorld.y + (vnoise(vec3(vWorld.x * 21.0, 0.0, vWorld.z * 21.0)) - 0.5) * 0.07 + (vnoise(vWorld * 61.0) - 0.5) * 0.028;
    float meet = smoothstep(0.075, 0.012, hw);
    if (meet > 0.001) col = mix(col, white * (0.3 + 0.85 * sq(vnoise(vWorld * 47.0 + 5.0))) + vec3(0.02, 0.05, 0.07), meet * 0.82);
  }
  col /= 1.0 + max(col - 0.85, vec3(0.0)) * 0.4;
  o = vec4(col, 1.0);
}`;

  const SHARD_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 iPos;
layout(location = 3) in vec4 iQuat;
layout(location = 4) in vec4 iScale;
layout(location = 5) in vec4 iExtra;
uniform float uMirror;
uniform vec3 uSweep;
out vec3 vLocal;
out vec3 vWorld;
flat out vec3 vNormalW;
flat out vec3 vNormalL;
flat out vec3 vScale;
flat out vec4 vInfo;
flat out vec3 vState;
out vec3 vBary;
out vec3 vRound;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  vec3 scale = max(iScale.xyz, vec3(1e-4));
  vec3 off = qrot(iQuat, aPos * scale);
  off += uSweep * (dot(off, uSweep) > 0.0 ? 0.5 : -0.5);
  vec3 w = iPos.xyz + off;
  vWorld = w; vLocal = aPos; vScale = scale;
  vNormalW = qrot(iQuat, normalize(aNormal / scale));
  vNormalL = normalize(aNormal);
  vInfo = vec4(iPos.w, iScale.w, iExtra.x, iExtra.y);
  vState = vec3(step(1.5, length(aNormal)), iExtra.z, iExtra.w);
  int corner = gl_VertexID % 3;
  vBary = vec3(corner == 0 ? 1.0 : 0.0, corner == 1 ? 1.0 : 0.0, corner == 2 ? 1.0 : 0.0);
  vRound = qrot(iQuat, normalize(vec3(aPos.x, 12.0 * aPos.y, aPos.z) / scale));
  vec3 wp = w;
  if (uMirror > 0.5) wp.y = -wp.y;
  gl_Position = uViewProj * vec4(wp, 1.0);
}`;

  const SHARD_FS = `
#include <common>
#include <noise>
#include <camera>
#include <pbr>
uniform sampler2D uEnvMap, uBehind;
uniform float uHasBehind;
uniform vec4 uPlanes[${MAX_PLANES}];
uniform int uPlaneCount;
uniform vec3 uViewPos, uCorePos, uCoreCol, uMoonDir, uMoonCol;
in vec3 vLocal;
in vec3 vWorld;
flat in vec3 vNormalW;
flat in vec3 vNormalL;
flat in vec3 vScale;
flat in vec4 vInfo;
flat in vec3 vState;
in vec3 vBary;
in vec3 vRound;
out vec4 o;
vec3 env(vec3 d, float lod){
  vec2 uv = vec2(atan(d.x, -d.z) / TAU + 0.5, clamp(asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5, 0.002, 0.998));
  return textureLod(uEnvMap, uv, lod).rgb;
}
vec3 behind(vec3 from, vec3 dir, float lod, vec3 fallback){
  if (uHasBehind < 0.5) return fallback;
  float D = dir.y < -0.06 ? clamp((from.y + 0.02) / -dir.y, 0.03, 4.0) : 4.0;
  vec4 c = uViewProj * vec4(from + dir * D, 1.0);
  if (c.w < 0.05) return fallback;
  vec2 here = gl_FragCoord.xy / uViewport;
  vec2 uv = here + clamp(c.xy / c.w * 0.5 + 0.5 - here, vec2(-0.07, -0.1), vec2(0.07, 0.1));
  float trust = smoothstep(0.0, 0.04, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)));
  return mix(fallback, textureLod(uBehind, uv, lod).rgb, trust);
}
void main(){
  vec3 border = vBary / max(fwidth(vBary), vec3(1e-5));
  if (vWorld.y < 0.0005) discard;
  float seed = vInfo.x, frost = vInfo.y, kind = vInfo.w;
  vec3 lp = vLocal * vScale;
  float little = 1.0 - smoothstep(0.03, 0.075, max(vScale.x, max(vScale.y, vScale.z)));
  float gone = vState.y;
  vec3 cut = normalize(vec3(hash11(seed * 5.1) - 0.5, hash11(seed * 9.7) - 0.5, hash11(seed * 2.3) - 0.5));
  float phase = dot(lp, cut) * 55.0 + 5.0 * vnoise(lp * 13.0 + seed);
  float ripple = sin(phase) * (1.0 - smoothstep(0.6, 2.0, fwidth(phase)));
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(uViewPos - vWorld);
  bool sheet_ = kind > 0.5 && kind < 1.5;
  if (sheet_ && vState.x > 0.5) N = normalize(mix(N, normalize(vRound), 0.16));
  if (dot(N, V) < 0.0) N = normalize(N + V * (0.02 - dot(N, V)));
  float pix = length(uViewPos - vWorld) * 0.001;
  float edge = 0.0;
  if (sheet_) edge = vState.x > 0.5 ? 0.9 * exp(-max(min(border.x, min(border.y, border.z)) - 0.3, 0.0)) : 1.7 * exp(-max(border.x - 0.4, 0.0) * 0.8);
  if (uPlaneCount > 0){
    float d1 = 1e5, d2 = 1e5;
    for (int i = 0; i < ${MAX_PLANES}; i++){
      if (i >= uPlaneCount) break;
      vec4 p = uPlanes[i];
      float dd = (p.w - dot(p.xyz, vLocal)) / length(p.xyz / vScale);
      if (dd < d1){ d2 = d1; d1 = dd; } else if (dd < d2) d2 = dd;
    }
    edge = exp(-max(d2, 0.0) / (0.0018 + pix * 0.8));
  }
  float fh = hash13(floor(vNormalL * 5.0 + 0.5) + seed * 71.0);
  float broken = vState.x;
  float matte = kind < 0.5 ? step(1.0 - frost * 0.6, fh) : (kind < 1.5 ? broken * 0.12 : (kind < 2.5 ? 0.3 + 0.6 * step(0.45, fh) : 0.6));
  if (kind > 0.5 && kind < 1.5){
    float dust = smoothstep(0.24, 0.66, vnoise(lp * 7.0 + seed * 3.0) * 0.75 + vnoise(lp * 29.0) * 0.25) * smoothstep(0.6, 0.9, vNormalL.y);
    matte = max(matte, dust * 0.7);
  }
  float grainy = mix(0.5, vnoise(lp * 55.0 + seed * 9.0), saturate(1.6 - pix * 90.0));
  vec3 bump = vec3(vnoise(lp * 16.0 + 1.0), vnoise(lp * 16.0 + 5.0), vnoise(lp * 16.0 + 9.0)) - 0.5;
  float amp = kind > 0.5 && kind < 1.5 ? mix(0.05, 0.15, broken) : 0.1 + 0.4 * matte;
  vec3 Nm = normalize(N + bump * amp + cross(N, cut) * ripple * (kind < 0.5 ? 0.02 : 0.055) * (1.0 - broken));
  float NoV = max(dot(Nm, V), 0.0);
  float F = 0.018 + 0.982 * pow(1.0 - NoV, 5.0);
  vec3 refl = min(env(reflect(-V, Nm), 0.8 + matte * 3.5), vec3(1.4));
  float thick = min(min(vScale.x, vScale.y), vScale.z) * (kind > 0.5 && kind < 1.5 ? 0.45 : 1.4);
  vec3 T = refract(-V, Nm, 1.0 / 1.31);
  vec3 bent = normalize(mix(-V, T, 0.7) + bump * (0.08 + 0.2 * step(kind, 0.5) * little));
  vec3 tint = exp(-(thick * 4.0 + 0.04) * vec3(1.2, 0.4, 0.24));
  vec3 trans = behind(vWorld + T * thick * 2.0, bent, 0.4 + matte * 4.0, env(normalize(T + bump * 0.15 + vec3(0.0, 0.25, 0.0)), 1.2 + matte * 3.0)) * tint;
  vec3 Lc = uCorePos - vWorld; float dc2 = dot(Lc, Lc); vec3 L = Lc * inversesqrt(dc2);
  vec3 moonAmb = uMoonCol * max(dot(Nm, uMoonDir) * 0.75 + 0.25, 0.0) * 0.9 + vec3(0.072, 0.135, 0.175) * (0.75 + 0.25 * Nm.y);
  vec3 col = refl * F * 1.2 + (trans + vec3(0.002, 0.010, 0.017) * (0.5 + grainy)) * (1.0 - F);
  float tone_ = kind > 0.5 && kind < 1.5 ? 0.8 + 0.18 * vnoise(lp * 5.0 + seed * 2.0) : 0.66 + 0.4 * vnoise(lp * 17.0 + seed * 2.0);
  vec3 alb = vec3(0.75, 0.81, 0.86) * (tone_ + 0.28 * grainy);
  vec3 coreSoft = uCoreCol / (1.0 + 0.4 * max(maxc(uCoreCol) - 2.0, 0.0));
  if (kind > 0.5 && kind < 2.5) coreSoft /= 1.0 + 0.7 * max(maxc(uCoreCol) - 0.8, 0.0);
  vec3 rc = alb / PI * moonAmb * (kind > 1.5 && kind < 2.5 ? 2.1 : 1.25) + alb * coreSoft * max(dot(Nm, L) * 0.7 + 0.3, 0.0) / (PI * (1.0 + dc2 * 1.3)) * 0.45;
  col = mix(col, rc + refl * F * 0.6 + trans * 0.25, saturate(matte * (0.62 + 0.28 * smoothstep(0.2, 0.8, vnoise(lp * mix(6.0, 17.0, little) + seed)))) * (kind < 0.5 ? 0.82 : 1.0));
  if (kind > 0.5 && kind < 1.5 && broken > 0.5){
    vec3 round_ = uMoonCol * (0.4 + 0.3 * dot(Nm, uMoonDir)) + vec3(0.07, 0.13, 0.16) * (0.8 + 0.2 * Nm.y);
    vec3 torn = vec3(0.84, 0.9, 0.93) / PI * (round_ * 2.1 + vec3(0.06, 0.1, 0.115) + coreSoft * 0.2 / (1.0 + dc2));
    mat3 turn_ = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);
    float col_ = vnoise(vec3(lp.x * 34.0, lp.y * 3.0, lp.z * 34.0) + seed * 5.0) * 0.6 + vnoise(vec3(lp.x * 83.0, lp.y * 7.0, lp.z * 83.0) + seed) * 0.4;
    col = mix(col, (round_ * vec3(0.19, 0.27, 0.29) + vec3(0.004, 0.014, 0.018)) * (0.2 + 1.5 * col_), 0.35);
    float layer_ = smoothstep(0.105, 0.15, vLocal.y + (vnoise(turn_ * lp * 9.0 + seed) - 0.5) * 0.06 + (vnoise(turn_ * lp * 43.0) - 0.5) * 0.05);
    col = mix(col, torn * (0.45 + 1.1 * grainy), max(0.68 * layer_, 0.2 * smoothstep(0.58, 0.8, col_)));
    col += vec3(0.005, 0.021, 0.024) * smoothstep(0.06, 0.17, abs(vLocal.y) + (vnoise(lp * 37.0 + seed) - 0.5) * 0.16) * (0.1 + 1.5 * smoothstep(0.3, 0.75, vnoise(lp * 29.0)));
  }
  if (kind > 2.5){
    col = col * 0.55 + vec3(0.55, 0.85, 1.0) * vInfo.z * (0.25 + 0.75 * grainy);
  } else {
    col += vec3(0.28, 0.68, 1.0) * vInfo.z * (0.3 + 0.9 * grainy) * (kind < 0.5 ? (0.2 + 1.3 * fh) * (0.55 + 0.9 * smoothstep(0.35, 0.7, vnoise(lp * vec3(34.0, 9.0, 34.0) + seed))) : 1.0);
  }
  float back = max(dot(-V, L), 0.0);
  col += coreSoft * vec3(0.25, 0.65, 1.0) * (0.08 + 0.15 * grainy + 0.1 * matte) * back * back * back / (1.0 + dc2 * 1.5);
  if (kind > 1.5 && kind < 2.5){
    vec3 soft = uCoreCol / (1.0 + 0.55 * maxc(uCoreCol));
    col += soft * vec3(0.25, 0.65, 1.0) * ((0.05 + 0.55 * grainy * grainy) * back * back / (1.0 + dc2 * 1.5) + (0.05 + 0.2 * grainy) / (1.0 + dc2 * 4.0));
  }
  col += shadeGGX(Nm, V, uMoonDir, vec3(0.0), 0.07 + 0.3 * matte, vec3(0.022)) * uMoonCol * 1.8;
  col += shadeGGX(Nm, V, L, vec3(0.0), 0.1 + 0.3 * matte, vec3(0.022)) * uCoreCol / (1.0 + dc2 * 0.8) * 0.75;
  if (kind > 0.5 && kind < 1.5){
    float vein = smoothstep(0.6, 0.85, vnoise(vec3(lp.x * 7.0, lp.y * 26.0, lp.z * 7.0) + seed * 5.0));
    float arris = broken * smoothstep(0.11, 0.17, vLocal.y) * (0.35 + 0.9 * sq(vnoise(lp * 23.0 + seed)));
    float shocked = smoothstep(0.5, 0.95, length(vLocal.xz) + (vnoise(lp * 31.0) - 0.5) * 0.35) * (0.2 + 0.8 * vnoise(lp * 17.0 + seed)) * (1.0 - broken);
    float cloudy = smoothstep(0.3, 0.85, vnoise(lp * 9.0 + seed * 7.0) * 0.7 + vnoise(lp * 29.0 + seed) * 0.3) * (1.0 - broken);
    float bubble = smoothstep(0.8, 0.92, vnoise(lp * 90.0 + seed * 3.0)) * (1.0 - broken) * saturate(1.5 - pix * 110.0);
    col += (moonAmb * 0.5 + vec3(0.012, 0.035, 0.06)) * (vein * (1.0 - broken) * 0.3 + arris * 1.1 + shocked * 0.32 + cloudy * 0.2 + bubble * 0.45);
    col += coreSoft * vec3(0.2, 0.55, 0.9) * (0.08 + 0.3 * cloudy + 0.16 * shocked) * back * back / (1.0 + dc2 * 1.5);
  }
  col += (env(normalize(reflect(-V, Nm) + bump), 2.0) * 1.3 + vec3(0.04, 0.12, 0.19) + uMoonCol * 0.12) * edge * (0.25 + 1.3 * fh) * 0.45 * (0.15 + 1.9 * sq(vnoise(lp * 18.0 + seed * 7.0)));
  vec3 cell = floor(lp * 75.0 + seed * 53.0);
  vec3 h = hashI3(ivec3(cell));
  vec3 mn = normalize(N + (h - 0.5) * 0.8);
  float gl = pow(max(dot(reflect(-V, mn), uMoonDir), 0.0), 300.0) + pow(max(dot(reflect(-V, mn), normalize(vec3(-0.7, 0.35, 0.6))), 0.0), 300.0);
  col += vec3(0.85, 0.95, 1.0) * gl * step(0.8, h.z) * smoothstep(0.55, 0.2, length(fract(lp * 75.0 + seed * 53.0) - 0.5)) * 4.5 * saturate(0.012 / (pix * 5.0));
  if (vState.z > 0.001){
    float lay = smoothstep(0.35, 0.85, Nm.y + (vnoise(lp * 31.0 + seed) - 0.5) * 0.5) * min(vState.z, 1.0)
              * (0.7 + 0.3 * smoothstep(0.3, 0.6, vnoise(lp * 13.0 + seed * 3.0) + 0.15));
    lay = max(lay, saturate(vState.z - 1.0) * smoothstep(-0.6, 0.35, Nm.y + (vnoise(lp * vec3(19.0, 19.0, 6.0) + seed * 5.0) - 0.5) * 0.5));
    if (kind > 0.5 && kind < 1.5)
      lay = max(lay, min(vState.z, 1.0) * smoothstep(0.55, 0.85, Nm.y) * (0.6 + 0.4 * smoothstep(0.3, 0.66, vnoise(lp * vec3(8.0, 8.0, 3.5) + seed * 9.0) * 0.75 + 0.25 * vnoise(lp * 33.0))));
    if (kind > 0.5 && kind < 1.5){
      vec3 tq = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64) * lp;
      lay *= 0.1 + 0.8 * smoothstep(0.4, 0.62, vnoise(tq * 6.0 + seed * 4.0) * 0.72 + 0.28 * vnoise(tq * 27.0));
    }
    vec3 snowy = vec3(0.66, 0.79, 0.93) / PI * (moonAmb * 1.15 + uCoreCol / (1.0 + dc2 * 1.3) * 0.2) * (0.75 + 0.5 * grainy);
    col = mix(col, snowy, lay * 0.85);
  }
  if (gone > 0.001){
    float patchy = vnoise(lp * 24.0 + seed * 7.0) * 0.65 + vnoise(lp * 77.0) * 0.35;
    col = mix(col, rc * (0.35 + 2.2 * vnoise(lp * 77.0) * vnoise(lp * 190.0 + 7.0)), smoothstep(0.0, 0.5, gone + patchy - 0.55) * 0.6);
  }
  col /= 1.0 + max(col - 0.85, vec3(0.0)) * 0.4;
  o = vec4(col, 1.0);
}`;

  const ARM_PTS = [], ARM_RANGE = [];
  for (const a of ARMS) { ARM_RANGE.push(`ivec2(${ARM_PTS.length}, ${a.length})`); for (const p of a) ARM_PTS.push(`vec2(${p[0].toFixed(3)}, ${p[1].toFixed(3)})`); }
  const JETS = [[-0.93, 0.3, 0.2, 0.0], [0.6, 0.76, -0.25, 0.028], [-0.3, 0.95, -0.1, 0.06], [0.82, 0.2, 0.54, 0.012], [-0.3, 0.3, 0.9, 0.045]];

  const GLITTER_UPDATE = `
uniform vec3 uSeed;
uniform vec4 uClus[${MAX_CLUS}];
uniform vec4 uBirth[${MAX_CLUS}];
const float T_BURST = ${T_BURST.toFixed(3)}, T_SHATTER = ${T_SHATTER.toFixed(3)}, T_GATHER = ${T_GATHER.toFixed(3)}, DURATION = ${DURATION.toFixed(3)};
const vec3 JETS[${JETS.length}] = vec3[${JETS.length}](${JETS.map((j) => `vec3(${j[0]}, ${j[1]}, ${j[2]})`).join(', ')});
const float JET_DELAY[${JETS.length}] = float[${JETS.length}](${JETS.map((j) => j[3].toFixed(3)).join(', ')});
const vec2 PTS[${ARM_PTS.length}] = vec2[${ARM_PTS.length}](${ARM_PTS.join(', ')});
const ivec2 ARMR[3] = ivec2[3](${ARM_RANGE.join(', ')});
vec2 armPoint(int k, float u){
  ivec2 r = ARMR[k];
  float f = u * float(r.y - 1);
  int i = min(int(f), r.y - 2);
  return mix(PTS[r.x + i], PTS[r.x + i + 1], f - float(i));
}
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  if (id < 2600){
    if (life <= 0.0 || age >= life){
      vec4 h = rnd4(id, 1 + uStepIndex), g = rnd4(id, 7777 + uStepIndex);
      if (t > 0.02 && t < T_BURST - 0.24 && h.w < 0.008 + 0.015 * t){
        vec3 d = sphereDir(h.xy); d.y *= 0.7;
        pos = uSeed + normalize(d) * (1.0 + 2.6 * h.z);
        if (pos.y < 0.02) pos.y = 0.02 + 0.3 * g.x;
        vel = cross(vec3(0.0, 1.0, 0.0), normalize(d)) * (1.0 + g.y);
        age = 0.0; life = 0.45 + 0.6 * g.z;
        data = vec4(g.x, g.y, g.w, 1.0);
      } else if (id < 800 && t > 2.3 && t < T_SHATTER && h.w < 0.012){
        float a = h.x * 6.2831853, rr = sqrt(h.y) * 3.0;
        pos = vec3(cos(a) * rr, 0.1 + 2.4 * h.z * h.z, sin(a) * rr * 0.8);
        vel = vec3(g.x - 0.5, g.y * 0.35, g.z - 0.5) * 0.16;
        age = 0.0; life = 1.2 + 2.2 * g.w;
        data = vec4(g.x, g.y, g.w, 4.0);
      } else if (age >= life) { life = 0.0; age = 0.0; }
      return;
    }
    if (data.w > 3.5 && data.w < 4.5){
      vel += curlT(pos * 0.8 + data.x * 3.0) * 0.14 * dt; vel *= exp(-0.4 * dt); pos += vel * dt;
      return;
    }
    if (data.w > 1.1 && data.w < 1.4){
      vel *= exp(-3.0 * dt); vel.y -= 3.5 * dt; pos += vel * dt;
      return;
    }
    if (data.w < 1.1 && t > T_BURST - 0.015 && t < T_GATHER){
      if (length(pos - uSeed) > 0.6){ age = life; return; }
      vec4 q = rnd4(id, 91);
      vec3 away = normalize(pos - vec3(0.0, 0.05, 0.0) + (q.xyz - 0.5) * 0.7);
      vel = away * (1.6 + 3.2 * q.w) + vec3(0.0, 1.1, 0.0);
      life = age + 0.3;
      data.w = 1.2;
      return;
    }
    vec3 to = uSeed - pos; float d = length(to) + 1e-4; to /= d;
    vel += (to * (5.0 + 2.5 / (d + 0.3)) + cross(vec3(0.0, 1.0, 0.0), to) * 7.5) * dt;
    vel += curlT(pos * 1.6 + data.x * 4.0) * 2.0 * dt;
    vel *= exp(-2.4 * dt);
    pos += vel * dt;
    if (d < 0.1) age = life;
    return;
  }
  if (id < 3700){
    if (life <= 0.0){
      vec4 h = rnd4(id, 8), g = rnd4(id, 9);
      float when = T_BURST + 0.008 + 0.26 * h.z * h.z;
      if (t >= when && t < when + dt * 1.5){
        int bunch = int(h.x * h.x * 16.999);
        vec4 q = rnd4(7000 + bunch, 5);
        float a = q.x * 6.2831853 + (g.z - 0.5) * (0.25 + 0.6 * q.w), rr = 0.1 + 0.5 * q.y + (h.y - 0.5) * 0.2;
        float up = (1.2 + 4.6 * q.z) * (0.35 + 0.85 * g.x) * (1.0 - 0.4 * rr);
        pos = vec3(cos(a) * rr, 0.02, sin(a) * rr);
        vel = vec3(cos(a), 0.0, sin(a)) * (0.2 + (1.2 + 1.8 * q.w) * g.y * g.y) + vec3(g.z - 0.5, 0.0, g.w - 0.5) * 0.9 + vec3(0.0, up, 0.0);
        age = 0.0; life = 2.0;
        data = vec4(h.w, g.x, g.y, 7.0);
      }
      return;
    }
  } else if (id < 5000){
    if (life <= 0.0){
      int j = id % ${JETS.length};
      vec4 h = rnd4(id, 2), g = rnd4(id, 3);
      float when = T_BURST + JET_DELAY[j] + 0.01 + 0.17 * h.z * h.z;
      if (t >= when && t < when + dt * 1.5){
        vec3 d = JETS[j] + sphereDir(g.xy) * (h.w < 0.3 ? 1.25 : 0.55) * sqrt(g.z);
        d.y = abs(d.y) + 0.3 * g.w * g.w;
        d = normalize(d);
        pos = vec3(0.0, 0.1, 0.0) + d * 0.35 * g.w + sphereDir(h.xw) * 0.2;
        vel = d * (1.0 + 9.5 * h.x * h.x * h.x);
        age = 0.0; life = 0.45 + 2.3 * h.y * h.y;
        data = vec4(h.w, g.x, g.y, 2.0);
      }
      return;
    }
  } else if (id < 8400){
    if (life <= 0.0){
      vec4 h = rnd4(id, 4), g = rnd4(id, 5);
      int c = 1 + int(h.x * ${SATELLITES.length + SECOND.length + SURGES.length}.0 - 0.001);
      vec4 cl = uClus[c], b = uBirth[c];
      float when = b.x + h.w * h.w * 0.1;
      if (b.z > 0.0 && t >= when && t < when + dt * 1.5){
        vec3 d = sphereDir(g.xy); d.y = abs(d.y) * 0.9 + 0.25; d = normalize(d);
        pos = vec3(cl.x, 0.03, cl.y) + vec3(d.x, 0.0, d.z) * cl.z * 0.6 * g.z;
        vel = d * (0.4 + 3.2 * g.w * g.w) * (0.55 + b.z * 0.35);
        age = 0.0; life = 0.5 + 1.3 * h.y;
        data = vec4(h.z, g.x, g.y, 3.0);
      }
      return;
    }
  } else {
    if (life <= 0.0){
      vec4 h = rnd4(id, 6), g = rnd4(id, 7);
      int c = int(h.x * h.x * ${1 + SATELLITES.length + SECOND.length + SURGES.length}.0 - 0.001);
      vec4 cl = uClus[c], b = uBirth[c];
      float when = b.y + 0.09 * h.w;
      if (b.z > 0.0 && t >= when && t < when + dt * 1.5){
        vec3 d = sphereDir(g.xy);
        pos = vec3(cl.x, h.y * b.z * 0.95, cl.y) + d * cl.z * 0.45;
        vel = d * (0.25 + 2.6 * g.z * g.z) + vec3(cos(b.w), 0.0, sin(b.w)) * (0.4 + 1.2 * h.z) + vec3(0.0, 0.5 + 1.5 * h.z * h.y, 0.0);
        age = 0.0; life = 0.7 + 2.2 * g.w;
        data = vec4(h.z, g.x, g.y, 6.0);
      }
      return;
    }
  }
  if (age >= life) return;
  if (data.w > 6.5){
    vel.y -= 9.81 * dt; vel *= exp(-0.3 * dt); pos += vel * dt;
    if (pos.y < 0.0 && vel.y < 0.0) age = life;
    return;
  }
  if (pos.y <= 0.0085 && vel.y <= 0.0){
    vel.y = 0.0; vel.xz *= exp(-2.4 * dt);
    pos.xz += vel.xz * dt;
    return;
  }
  vec3 wind = fluidVel(pos);
  vel += (wind - vel) * (inFluid(pos) ? 0.5 : 0.08) * dt;
  bool heavy = data.w > 5.5 && data.x < 0.4;
  bool jet = data.w > 1.5 && data.w < 2.5;
  vel *= exp(-(jet ? mix(3.0, 0.6, data.z) : (heavy ? 0.9 : 1.3)) * dt);
  vel.y -= (jet ? 9.81 : (data.w < 3.5 ? 3.8 : (heavy ? 6.0 : 2.2)) * (0.6 + 0.8 * data.y)) * dt;
  vel += curlT(pos * 0.7 + data.x * 3.0) * 0.8 * dt;
  pos += vel * dt;
  if (pos.y < 0.008){ pos.y = 0.008; vel.y = 0.0; }
}`;

  const GLITTER_LOOK = `
uniform vec3 uSeed, uCorePos, uCoreCol;
uniform float uImage;
const float STRIKE = ${T_BURST.toFixed(3)};
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float u = age / life;
  float tw = pow(max(sin(age * (5.0 + 17.0 * data.x) + data.y * 40.0), 0.0), 22.0);
  float fade = (1.0 - smoothstep(0.65, 1.0, u)) * smoothstep(0.0, 0.04, age);
  vec3 tint = mix(vec3(0.5, 0.8, 1.0), vec3(0.88, 0.95, 1.0), step(0.8, data.z));
  float near = 1.0 / (1.0 + dot(pos - vec3(0.0, 0.8, 0.0), pos - vec3(0.0, 0.8, 0.0)) * 0.25);
  if (data.w < 1.5){
    float lit = 1.0 / (1.0 + 1.4 * dot(pos - uSeed, pos - uSeed));
    color = vec3(0.42, 0.74, 0.95) * (0.05 + 0.3 * lit + 2.6 * tw * (0.3 + lit)) * smoothstep(0.0, 0.2, age) * fade;
    size = 0.0022 + 0.008 * data.z * data.z * data.z;
    stretch = 0.6 + 0.45 * min(length(vel), 3.0);
    if (data.w < 1.1 && t < STRIKE) color *= 1.0 - smoothstep(STRIKE - 0.34, STRIKE - 0.08, t) * smoothstep(0.15, 0.55, length(pos - uSeed));
    if (data.w < 1.1 && t < STRIKE) color *= 1.0 - 0.85 * smoothstep(STRIKE - 0.2, STRIKE - 0.09, t);
    if (data.w > 1.1 && data.w < 1.4){ color *= 0.3 * smoothstep(0.02, 0.26, life - age); size *= 0.8; stretch = 0.35; }
  } else if (data.w < 3.5){
    float big = step(0.93, data.x);
    float jet = data.w < 2.5 ? 1.0 : 0.0;
    color = tint * (0.05 + mix(0.16, 0.2, jet) * near + mix(1.4, 1.1, jet) * tw * (0.4 + near) + mix(0.2, 0.2, jet) * exp(-age * (4.0 - 1.6 * jet))) * fade * (1.0 + mix(0.3, 0.35, jet) * big) * mix(1.0, 0.25 + 1.4 * data.y * data.y, jet);
    size = 0.0016 + 0.0062 * data.z * data.z * data.z + big * mix(0.004, 0.0045, jet) + jet * 0.0006;
    size *= mix(1.0, 0.6 + 1.1 * sq(fract(data.x * 13.7 + data.y * 5.3)), jet);
    size = min(size, 0.0095);
    color *= smoothstep(1.2, 3.2, length(pos - uCamPos));
    stretch = mix(0.4 + min(length(vel), 6.0) * 0.05, 0.08 + min(length(vel), 6.0) * 0.008, jet);
    float young = (1.0 - smoothstep(0.14, 0.42, age)) * smoothstep(1.2, 4.0, length(vel));
    float r1 = fract(data.x * 7.31 + data.y * 3.17);
    stretch += young * 0.14 * r1 * r1;
    color *= 0.45 + 1.1 * sq(max(sin(age * (23.0 + 40.0 * data.y) + data.x * 50.0), 0.0));
  } else if (data.w < 4.5){
    color = vec3(0.6, 0.8, 1.0) * (0.03 + 3.2 * tw) * smoothstep(0.0, 0.3, u) * (1.0 - smoothstep(0.7, 1.0, u));
    size = 0.002 + 0.004 * data.z * data.z;
    stretch = 1.0;
  } else if (data.w > 6.5){
    vec3 L = uCorePos - pos;
    color = vec3(0.14, 0.23, 0.34) * (0.4 + 1.1 * data.z) + uCoreCol * 0.045 / (1.0 + dot(L, L) * 0.8) + vec3(0.7, 0.85, 1.0) * tw * 0.9;
    size = 0.0024 + 0.009 * data.z * data.z * data.z;
    float r1 = fract(data.x * 7.31 + data.y * 3.17);
    stretch = 0.08 + min(length(vel), 8.0) * 0.008 + (1.0 - smoothstep(0.14, 0.45, age)) * smoothstep(1.2, 4.0, length(vel)) * 0.14 * r1 * r1;
  } else {
    float grain = step(data.x, 0.4);
    float seen = step(0.55, fract(data.y * 17.31 + data.z * 5.7));
    color = tint * (0.02 + 0.13 * near + mix(3.4, 0.7, grain) * tw * (0.4 + near)) * fade * mix(0.2, 0.2 + 0.9 * data.z * data.z, grain) * seen;
    size = 0.0012 + 0.002 * data.z * data.z + 0.012 * grain * data.z * data.z * data.z * data.z * data.z;
    stretch = 0.5 + min(length(vel), 5.0) * 0.04;
    color *= mix(1.0, 0.16, smoothstep(0.15, 0.75, age));
  }
  color *= smoothstep(1.2, 3.4, length(pos - uCamPos));
  if (uImage > 0.5){ color *= data.w < 1.5 ? 0.16 : 0.3; size *= 1.5; stretch *= 0.5; }
}`;

  const SNOW_UPDATE = `
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  if (life <= 0.0 || pos.y < 0.01){
    vec4 h = rnd4(id, 11 + uStepIndex), g = rnd4(id, 12 + uStepIndex);
    bool first = life <= 0.0;
    pos = vec3((h.x - 0.5) * 17.0, first ? h.y * 5.0 : 4.6 + h.y * 0.8, (h.z - 0.5) * 17.0 - 0.5);
    vel = vec3(0.0, -0.3, 0.0);
    age = 0.0; life = 1000.0;
    data = vec4(g.x, g.y, g.z, h.w);
    return;
  }
  vec3 target = vec3(0.16, -0.22 - 0.3 * data.x, 0.05) + curlT(pos * 0.35 + data.y * 2.0 + vec3(0.0, t * 0.05, 0.0)) * 0.35;
  if (inFluid(pos)) target += fluidVel(pos) * 0.8;
  vel += (target - vel) * min(1.0, 2.5 * dt);
  pos += vel * dt;
}`;

  const SNOW_LOOK = `
uniform vec3 uCorePos, uCoreCol;
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  vec3 L = uCorePos - pos;
  float tw = pow(max(sin(t * (2.0 + 6.0 * data.x) + data.y * 40.0), 0.0), 30.0);
  color = (vec3(0.05, 0.08, 0.115) * (0.35 + data.z) + uCoreCol * 0.08 / (1.0 + dot(L, L) * 0.9) + vec3(0.6, 0.8, 1.0) * tw * 0.7) * smoothstep(6.8, 5.2, pos.z);
  size = 0.003 + 0.0075 * data.w * data.w * data.w;
  stretch = 1.6;
  color *= smoothstep(1.4, 4.0, length(pos - uCamPos));
}`;

  const FLAKE_VS = `
#include <common>
#include <camera>
uniform float uTime, uPix;
uniform vec3 uCamRight, uCamUp, uCorePos, uCoreCol;
out vec2 vUv;
out vec3 vWorld;
flat out vec3 vCol;
flat out float vA;
void main(){
  uint id = uint(gl_InstanceID);
  vec4 h = hashI4(uvec4(id, 11u, 7u, 3u)), g = hashI4(uvec4(id, 29u, 17u, 5u));
  float ph = uTime / ${DURATION.toFixed(1)};
  float H = mix(3.2, 5.6, h.z);
  vec3 pos = vec3((h.x - 0.5) * 17.0, fract(h.y - ph) * H, (h.w - 0.5) * 17.0 - 0.5);
  float a1 = TAU * (ph * 2.0 + g.x), a2 = TAU * (ph * 5.0 + g.y);
  pos.x += 0.24 * sin(a1) + 0.07 * sin(a2 + g.w * 6.0);
  pos.z += 0.2 * cos(a1 + g.w * 3.0) + 0.06 * cos(a2);
  float u = uTime - ${T_BURST.toFixed(2)};
  float kick = u > 0.0 ? smoothstep(0.0, 0.3, u) * exp(-max(u - 0.3, 0.0) * 0.8) : 0.0;
  float d2 = dot(pos.xz, pos.xz);
  pos.xz += normalize(pos.xz + 1e-4) * 1.7 * exp(-d2 / 7.0) * kick;
  pos.y += 0.6 * exp(-d2 / 5.0) * kick;
  float size = 0.003 + 0.0078 * g.w * g.w * g.w;
  float dist = length(pos - uCamPos), least = dist * uPix * 0.75;
  float blur = 0.007 * smoothstep(3.6, 1.2, dist);
  float thin = sq(size / (size + blur)) * smoothstep(1.2, 2.8, dist);
  size += blur;
  float grow = max(least / size, 1.0);
  size = max(size, least);
  vec2 c = vec2(gl_VertexID == 1 || gl_VertexID == 2 || gl_VertexID == 4 ? 1.0 : -1.0,
                gl_VertexID == 2 || gl_VertexID == 4 || gl_VertexID == 5 ? 1.0 : -1.0);
  vec3 w = pos + uCamRight * c.x * size + uCamUp * c.y * size * mix(1.5, 1.0, saturate(blur / 0.003));
  vUv = c; vWorld = w;
  float tw = pow(max(sin(TAU * ph * floor(5.0 + 11.0 * g.x) + g.y * 40.0), 0.0), 30.0);
  vec3 L = uCorePos - pos;
  float charging = uTime < ${T_BURST.toFixed(2)} || uTime >= ${T_GATHER.toFixed(2)} ? 1.0 : 0.0;
  vec3 lit = uCoreCol * 0.08 * (1.0 - 0.8 * charging) / (1.0 + dot(L, L) * 0.9);
  lit /= 1.0 + max(max(lit.r, lit.g), lit.b) * 5.0;
  vCol = vec3(0.05, 0.08, 0.115) * (0.35 + g.z) + lit + vec3(0.6, 0.8, 1.0) * tw * 0.7 * smoothstep(2.5, 5.5, dist);
  vCol *= 1.0 - 0.6 * charging * exp(-dot(L, L) * 0.9);
  float across = size / (dist * uPix);
  vA = smoothstep(6.8, 5.2, pos.z) / (grow * grow) * thin * min(1.0, sq(1.5 / across));
  gl_Position = uViewProj * vec4(w, 1.0);
}`;
  const FLAKE_FS = `
#include <common>
#include <scenedepth>
in vec2 vUv;
in vec3 vWorld;
flat in vec3 vCol;
flat in float vA;
out vec4 o;
void main(){
  float a = smoothstep(1.0, 0.3, length(vUv)) * vA;
  if (a < 0.002) discard;
  a *= saturate((sceneDistance(gl_FragCoord.xy / uViewport) - length(vWorld - uCamPos)) / 0.05);
  o = vec4(vCol * a, 0.0);
}`;

  const PUFF_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 2) in vec4 aCentre;
layout(location = 3) in vec4 aParams;
layout(location = 4) in vec4 aAxis;
uniform vec3 uCamRight, uCamUp;
uniform vec4 uClus[${MAX_CLUS}];
uniform vec4 uClusCol[${MAX_CLUS}];
out vec2 vUv;
out vec3 vWorld;
flat out vec4 vParams;
flat out float vRadius;
flat out vec3 vGlow;
flat out vec3 vE1;
flat out vec3 vE2;
void main(){
  vec3 glow = vec3(0.0);
  for (int i = 0; i < ${MAX_CLUS}; i++){
    vec4 c = uClus[i];
    if (c.w <= 0.0) continue;
    vec3 L = vec3(c.x, 0.35 + c.z, c.y) - aCentre.xyz;
    glow += uClusCol[i].rgb * c.w / (1.0 + dot(L, L) * 5.0);
  }
  vGlow = glow;
  vec3 view = normalize(aCentre.xyz - uCamPos);
  vec3 ax = aAxis.xyz - view * dot(aAxis.xyz, view);
  float al = length(ax);
  vec3 e1 = al > 1e-3 ? ax / al : uCamRight;
  vec3 e2 = normalize(cross(e1, view));
  float st = 1.0 + aAxis.w * al;
  vE1 = e1; vE2 = e2;
  vec3 wp = aCentre.xyz + (e1 * aPos.x * st + e2 * aPos.y / sqrt(st)) * aCentre.w;
  vUv = aPos.xy; vWorld = wp; vParams = aParams; vRadius = aCentre.w;
  gl_Position = uViewProj * vec4(wp, 1.0);
}`;

  const PUFF_FS = `
#include <common>
#include <noisetex>
#include <scenedepth>
uniform vec3 uMoonDir, uMoonCol, uCorePos, uCoreCol;
uniform float uTime;
in vec2 vUv;
in vec3 vWorld;
flat in vec4 vParams;
flat in float vRadius;
flat in vec3 vGlow;
flat in vec3 vE1;
flat in vec3 vE2;
out vec4 o;
float body(vec2 uv, float seed, float rot){
  vec2 ruv = rot2(rot) * uv;
  vec3 q = vec3(ruv * 0.6 + seed * vec2(1.73, 3.11), seed * 0.77 + uTime * 0.09);
  float n0 = textureLod(uNoise, q, 0.0).r, n1 = textureLod(uNoise, q * 1.7 + 0.37, 0.0).g;
  return (1.0 - length(uv)) * 1.7 - (1.0 - n0) * 1.5 - (1.0 - n1) * 0.8 + 0.62;
}
void main(){
  float r2 = dot(vUv, vUv);
  if (r2 > 1.0) discard;
  float seed = vParams.z;
  float full = body(vUv, seed, vParams.y);
  if (full <= -0.09) discard;
  vec2 ruv = rot2(vParams.y) * vUv;
  vec3 q = vec3(ruv * 0.6 + seed * vec2(1.73, 3.11), seed * 0.77 + uTime * 0.09);
  vec4 n1 = textureLod(uNoise, q * 2.6 + 0.37, 0.0), n2 = textureLod(uNoise, q * 1.6 + 0.71, 0.0);
  float strand = textureLod(uNoise, vec3(vUv * vec2(0.55, 2.3) + seed * vec2(3.7, 1.3), seed * 1.9 + uTime * 0.13), 0.0).r;
  float soft = step(1.5, vParams.w) * step(vParams.w, 1.67);
  float lobe = textureLod(uNoise, q * 1.35 + 0.19, 0.0).r;
  float shape = full - (1.0 - n2.b) * mix(0.1, 0.05, soft) - (1.0 - strand) * mix(0.62, 0.16, soft) - smoothstep(0.58, 0.3, lobe) * mix(0.55, 0.3, soft) + mix(0.2, -0.04, soft);
  if (soft > 0.5) shape -= smoothstep(0.58, 0.34, textureLod(uNoise, vWorld * 1.05 + seed * 3.0 + vec3(0.0, uTime * 0.35, 0.0), 0.0).r) * 0.42;
  float dens = smoothstep(0.04, 0.62 + 0.3 * soft, shape);
  float a = dens * vParams.x;
  if (a < 0.004) discard;
  vec3 view = vWorld - uCamPos; float dist = length(view);
  float sd = sceneDistance(gl_FragCoord.xy / uViewport);
  a *= saturate((sd - dist + vRadius * 0.35) / (vRadius * 0.8 + 0.02)) * saturate((dist - 0.6) / 1.0);
  if (a < 0.006) discard;
  vec2 md = vec2(dot(uMoonDir, vE1), dot(uMoonDir, vE2));
  float occ = dens * 1.1;
  if (a > 0.07){
    occ = 0.0;
    for (int k = 1; k <= 2; k++) occ += smoothstep(0.0, 0.85, body(vUv + md * 0.27 * float(k), seed, vParams.y));
  }
  float sun = exp(-occ * 1.3);
  vec3 toCam = -view / dist;
  vec3 n = normalize(vE1 * (vUv.x + (n1.g - 0.5) * 0.45) + vE2 * (vUv.y + (n1.b - 0.5) * 0.55) + toCam * sqrt(max(1.0 - r2, 0.0)));
  vec3 light = uMoonCol * (0.07 + 0.95 * sun * saturate(dot(n, uMoonDir) * 0.5 + 0.6)) + vec3(0.03, 0.065, 0.098) * (0.75 + 0.45 * n.y);
  vec3 Lc = uCorePos - vWorld; float d2 = dot(Lc, Lc);
  light += uCoreCol * saturate(0.55 - dot(n, Lc * inversesqrt(d2)) * -0.45) / (1.0 + d2 * 1.5) * 0.3;
  float fwd = saturate(dot(Lc * inversesqrt(d2), -toCam));
  light += uCoreCol * fwd * fwd * fwd * (1.0 - dens * 0.5) / (1.0 + d2 * 1.2) * 0.16;
  light += vGlow * (0.55 - 0.3 * n.y) * 0.16;
  vec3 col = vec3(0.635, 0.765, 0.765) * (0.55 + 0.45 * vParams.w) * light * (0.86 + 0.28 * n2.r) * 0.62;
  o = vec4(col * a, a);
}`;

  const HALO = `
#include <common>
#include <scenedepth>
uniform vec3 uPos, uColor;
uniform float uFront;
uniform float uTight;
uniform float uTall;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 rd = rayDir(gl_FragCoord.xy);
  float tmax = sceneDistance(uv);
  vec3 oc = uPos - uCamPos;
  if (uTall > 1.0){ oc.y /= uTall; rd.y /= uTall; rd = normalize(rd); }
  float tc = dot(oc, rd);
  if (uFront > 0.0) tmax = max(tmax, tc + uFront);
  vec3 perp = rd * tc - oc;
  float h = max(length(perp), 0.035);
  float I = (atan((tmax - tc) / h) + atan(tc / h)) / h * exp(-h * uTight);
  o = vec4(uColor * I, 1.0);
}`;

  const COPY_FS = `
uniform sampler2D uTex;
uniform vec2 uViewport;
out vec4 o;
void main(){ o = textureLod(uTex, gl_FragCoord.xy / uViewport, 0.0); }`;

  const SHIMMER = `
#include <common>
#include <noise>
#include <camera>
uniform vec4 uA[10];
uniform vec4 uB[10];
uniform float uTime;
out vec4 o;
void main(){
  float asp = uViewport.x / uViewport.y;
  vec2 p = gl_FragCoord.xy / uViewport * vec2(asp, 1.0);
  vec2 off = vec2(0.0);
  for (int i = 0; i < 10; i++){
    if (uB[i].w <= 0.0) continue;
    vec4 ca = uViewProj * vec4(uA[i].xyz, 1.0), cb = uViewProj * vec4(uB[i].xyz, 1.0);
    if (ca.w < 0.2 || cb.w < 0.2) continue;
    vec2 a = (ca.xy / ca.w * 0.5 + 0.5) * vec2(asp, 1.0), b = (cb.xy / cb.w * 0.5 + 0.5) * vec2(asp, 1.0);
    float h = clamp(dot(p - a, b - a) / max(dot(b - a, b - a), 1e-6), 0.0, 1.0);
    float d = length(p - a - (b - a) * h) / (uA[i].w * 1.45 / ca.w);
    if (d > 1.0) continue;
    float m = (1.0 - d * d) * sin(3.14159 * clamp(h * 0.9 + 0.05, 0.0, 1.0));
    vec2 q = p * 46.0 + vec2(float(i) * 7.3, -uTime * 5.5);
    off += (vec2(vnoise2(q), vnoise2(q + 31.0)) - 0.5) * m * uB[i].w;
  }
  o = vec4(off, 0.0, 0.0);
}`;

  function makePuffs(clusters, sites = [], crystals = []) {
    const rnd = FX.rng(3131);
    const list = [];
    const add = (born, p, v, o) => {
      const r = Math.hypot(p[0], p[2]) || 1, out = 0.1 + rnd() * 0.18;
      list.push({ born, p, v, k: o.k ?? 2.4, r0: o.r0 ?? 0.08, r1: o.r1 ?? 0.3, a: o.a ?? 0.5, life: o.life ?? 1.8, rot: rnd() * TAU, spin: (rnd() - 0.5) * 0.8, seed: rnd(), white: o.white ?? 1, rise: o.rise ?? 0.03, fall: o.fall ?? 0,
        dx: (p[0] / r) * out + (rnd() - 0.5) * 0.14, dz: (p[2] / r) * out + (rnd() - 0.5) * 0.14 });
    };
    for (const [jx, jy, jz, delay] of JETS) {
      const len = Math.hypot(jx, jy, jz);
      for (let i = 0; i < 12; i++) {
        const sp = 0.5 + Math.pow(rnd(), 1.6) * 5.2;
        const d = v3.norm([jx / len + (rnd() - 0.5) * 0.45, (jy / len) * (0.45 + rnd() * 0.6), jz / len + (rnd() - 0.5) * 0.45]);
        add(T_BURST + delay + rnd() * 0.04, [d[0] * 0.25, 0.08 + d[1] * 0.2, d[2] * 0.25], v3.scale(d, sp), { k: 2.6, r0: 0.08 + rnd() * 0.07, r1: 0.17 + rnd() * rnd() * 0.46, a: 0.46 + rnd() * 0.22, life: 0.9 + rnd() * 1.4 });
      }
    }
    for (const [ax, az, tall, n] of [[-0.42, -0.2, 8.8, 15], [0.5, -0.08, 6.4, 13], [0.08, -0.55, 4.4, 10]]) {
      const axis = v3.norm([ax, 1, az]);
      for (let i = 0; i < n; i++) {
        const dir = v3.norm([axis[0] + (rnd() - 0.5) * 0.42, axis[1], axis[2] + (rnd() - 0.5) * 0.42]);
        const k = 2.1, sp = tall * (0.18 + Math.pow(rnd(), 0.8) * 0.86);
        add(T_BURST + 0.02 + rnd() * rnd() * 0.16, [(rnd() - 0.5) * 0.4, 0.12, -0.25 + (rnd() - 0.5) * 0.3], v3.scale(dir, sp),
          { k, r0: 0.08 + rnd() * 0.06, r1: 0.2 + Math.pow(rnd(), 1.5) * 0.38, a: 0.31 + rnd() * 0.22, life: 1.0 + rnd() * 1.1, white: 1.55, rise: -0.04, fall: 1.2 + rnd() * 1.3 });
      }
    }
    for (const arm of ARMS) {
      for (let i = 0; i < 5; i++) {
        const [tx, tz] = arm[3];
        const a = Math.atan2(tz, tx) + (rnd() - 0.5) * 0.7, sp = 0.8 + rnd() * 3.2;
        add(T_BURST + 0.02 + rnd() * 0.1, [Math.cos(a) * 0.35, 0.07, Math.sin(a) * 0.35], [Math.cos(a) * sp, 0.12 + rnd() * 0.25, Math.sin(a) * sp], { k: 1.9, r0: 0.1, r1: 0.2 + rnd() * 0.26, a: 0.34, life: 1.4 + rnd() * 1.4 });
      }
    }
    [[0, 0.75, 2.6, 0.0], [0, 2.0, 1.5, 0.06], [1, 1.25, 2.3, 0.02], [2, 0.85, 1.9, 0.0], [2, 2.6, 0.7, 0.14], [1, 2.6, 1.0, 0.13]].forEach(([arm, at, high, delay]) => {
      const [x, z, dx, dz] = along(ARMS[arm], at);
      const tall = high * (0.45 + rnd() * 0.9);
      const axis = v3.norm([dx * (0.35 + rnd() * 0.75) + (rnd() - 0.5) * 0.7, 1, dz * (0.35 + rnd() * 0.75) + (rnd() - 0.5) * 0.7]);
      const e1 = v3.norm(v3.cross(axis, [0.3, 0.1, 0.95])), e2 = v3.cross(axis, e1);
      for (let i = 0; i < 15; i++) {
        const th = Math.acos(1 - rnd() * (1 - Math.cos(42 * DEG))), ph = rnd() * TAU, k = 2.5;
        const dir = v3.add(v3.scale(axis, Math.cos(th)), v3.add(v3.scale(e1, Math.sin(th) * Math.cos(ph)), v3.scale(e2, Math.sin(th) * Math.sin(ph))));
        const sp = tall * k * (0.18 + Math.pow(rnd(), 1.2) * 0.95);
        const heavy = rnd();
        add(T_BURST + delay + rnd() * rnd() * 0.12, [x + (rnd() - 0.5) * 0.35, 0.06, z + (rnd() - 0.5) * 0.35], v3.scale(dir, sp),
          { k, r0: 0.04 + 0.05 * rnd(), r1: 0.09 + rnd() * rnd() * 0.34, a: 0.22 + 0.26 * rnd(), life: 0.8 + rnd() * 1.1, white: 1.66, rise: -0.05, fall: 0.7 + 1.2 * heavy });
      }
    });
    for (const c of clusters.slice(1)) {
      const late = c.born > 3;
      const n = Math.round(3 + c.h * 3) * (late ? 2 : 1), big = late ? 1.7 : 1;
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, sp = (0.35 + rnd() * 1.5) * (late ? 1.3 : 1);
        add(c.born + rnd() * 0.1, [c.x + Math.cos(a) * c.r * 0.6, 0.06, c.z + Math.sin(a) * c.r * 0.6],
          [Math.cos(a) * sp, (0.25 + rnd() * 0.9 * (0.4 + c.h * 0.4)) * (late ? 1.35 : 1), Math.sin(a) * sp], { r0: 0.05, r1: (0.09 + rnd() * 0.18 + c.h * 0.05) * big, a: late ? 0.28 : 0.4, life: 0.8 + rnd() * 1.1 });
      }
    }
    clusters.forEach((c, ci) => {
      const n = Math.round(5 + c.h * 5) + (ci === 0 ? 10 : 0);
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, sp = 0.3 + rnd() * rnd() * 2.2, y = rnd() * c.h * 0.75;
        const out = ci === 0 ? 0.55 : 0.22;
        add(c.sh + rnd() * 0.09, [c.x + Math.cos(a) * out * rnd(), 0.08 + y, c.z + Math.sin(a) * out * rnd()],
          [Math.cos(a) * sp + c.push[0] * (0.3 + rnd() * 1.3), 0.1 + rnd() * 1.0, Math.sin(a) * sp + c.push[1] * (0.3 + rnd() * 1.3)],
          { k: 2.2, r0: 0.07, r1: 0.13 + rnd() * rnd() * 0.24 + c.h * 0.045, a: 0.27 + rnd() * 0.16, life: 1.0 + rnd() * 1.5, rise: -0.05, fall: 0.4 + 0.75 * ((i * 0.618) % 1) });
      }
    });
    for (const c of clusters) {
      const n = Math.round(1 + c.h * 1.6);
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, rr = c.r * (0.3 + rnd() * 1.8), sp = 0.15 + rnd() * 0.5;
        add(c.sh + 0.2 + rnd() * 0.25, [c.x + Math.cos(a) * rr, 0.07 + rnd() * 0.08, c.z + Math.sin(a) * rr],
          [Math.cos(a) * sp + c.push[0] * 0.5, 0.02 + rnd() * 0.08, Math.sin(a) * sp + c.push[1] * 0.5],
          { k: 1.1, r0: 0.1, r1: 0.24 + rnd() * 0.18, a: 0.13 + rnd() * 0.09, life: 1.6 + rnd() * 1.0, white: 1.25, rise: 0 });
      }
    }
    for (const c of crystals) {
      if (c.melt || c.height < 1.0) continue;
      const up = qRot(c.quat, [0, 1, 0]), e1 = v3.norm(v3.cross(up, [0.3, 0.1, 0.95])), e2 = v3.cross(up, e1);
      for (const f of CUTS[c.variant] ? CUTS[c.variant].at : [0.4]) {
        if (f < c.stand) continue;
        for (let i = 0; i < 2; i++) {
          const a = rnd() * TAU, side = v3.add(v3.scale(e1, Math.cos(a)), v3.scale(e2, Math.sin(a)));
          const p = v3.add(c.base, v3.add(v3.scale(up, f * c.height), v3.scale(side, c.radius * 0.8)));
          const sp = 0.6 + rnd() * 1.6;
          add(c.shatter + 0.01 + rnd() * 0.05, p, [side[0] * sp, side[1] * sp + rnd() * 0.5, side[2] * sp],
            { k: 3.4, r0: c.radius * 0.45, r1: c.radius * (1.1 + rnd() * 0.9), a: 0.42 + rnd() * 0.2, life: 0.55 + rnd() * 0.6, white: 1.6, rise: -0.1, fall: 0.6 });
        }
      }
    }
    [[0, 2.3, 0.0], [0, 1.0, 0.22], [1, 2.8, 0.08], [1, 1.3, 0.3], [2, 2.0, 0.04], [2, 0.9, 0.36], [0, 3.4, 0.14]].forEach(([arm, at, delay], j) => {
      const [x, z] = along(ARMS[arm], at);
      const bend = (rnd() - 0.5) * 1.5, lift = 0.15 + rnd() * 0.5;
      for (let i = 0; i < 16; i++) {
        const born = T_GATHER - 0.15 + delay * 0.8 + i * 0.038 + rnd() * 0.05;
        add(born, [x + (rnd() - 0.5) * 0.4, 0.05, z + (rnd() - 0.5) * 0.4], [0, 0, 0],
          { r0: 0.07 + rnd() * 0.12, r1: 0.025 + rnd() * 0.04, a: 0.2 + rnd() * 0.24, life: Math.max(DURATION - 0.04 - born - rnd() * 0.2, 0.3), white: 1.5 });
        list[list.length - 1].home = { bend: bend + (rnd() - 0.5) * 0.35, lift: lift + (rnd() - 0.5) * 0.25, wig: j * 1.7 + i * 0.9 };
      }
    });
    for (const c of clusters.slice(1)) {
      if (c.born <= 3) continue;
      for (let j = 0; j < 4; j++) {
        for (let i = 0; i < 3; i++) {
          const a = rnd() * TAU, sp = 0.4 + rnd() * 0.8;
          add(c.born + j * 0.125 + rnd() * 0.02, [c.x + Math.cos(a) * c.r * 0.7, 0.05, c.z + Math.sin(a) * c.r * 0.7], [Math.cos(a) * sp, 0.3 + rnd() * 0.7, Math.sin(a) * sp], { r0: 0.05, r1: 0.18 + rnd() * 0.17, a: 0.3, life: 0.6 + rnd() * 0.8 });
        }
      }
    }
    for (const s of sites) {
      const born = T_BURST + s.d / 343 + 0.08 + rnd() * 0.3;
      for (let i = 0; i < 10; i++) {
        const y = s.y + s.h * (0.3 + 0.62 * rnd()), taper = 1 - (y - s.y) / s.h;
        const x = s.x + (rnd() - 0.5) * s.r * 2.0 * (0.3 + taper), z = s.z + s.r * (0.3 + 0.5 * taper) * (0.6 + rnd() * 0.6);
        add(born + rnd() * 0.3, [x, y, z], [(rnd() - 0.5) * 0.3, -0.5 - rnd() * 0.7, rnd() * 0.2], { k: 0.8, r0: 0.05, r1: 0.1 + rnd() * 0.16, a: 0.2 + rnd() * 0.2, life: 1.1 + rnd() * 1.2, white: 1.9, rise: -0.5 });
      }
    }
    for (let i = 0; i < 18; i++) {
      const p = v3.add(cabinPoint(-1.2 + rnd() * 2.4, 0.97, 0.98), [0, CAB_BASE, 0]);
      const born = T_BURST + Math.hypot(p[0], p[2]) / 343 + 0.12 + rnd() * rnd() * 0.6;
      add(born, p, [(rnd() - 0.5) * 0.2, -0.7 - rnd() * 0.8, 0.05 + rnd() * 0.15], { k: 0.8, r0: 0.03, r1: 0.05 + rnd() * 0.07, a: 0.22 + rnd() * 0.16, life: 0.4 + rnd() * 0.5, white: 1.9, rise: -0.9 });
    }
    return list;
  }

  const TONGUES = [
    [0, 1.52, 4.2, 4.3, 0.34, 1.0, 2.0], [1, 1.62, 3.2, 4.6, 0.3, 0.85, 2.2], [2, 1.8, 2.2, 3.5, 0.27, 0.75, 1.9], [3, 2.1, 1.1, 1.6, 0.22, 0.6, 1.8],
    [0, 3.3, 1.3, 3.0, 0.24, 0.55, 2.0], [1, 4.3, 1.0, 4.0, 0.22, 0.5, 2.2], [2, 5.2, 1.1, 3.4, 0.22, 0.5, 1.9],
  ];

  const along = (path, s) => {
    let i = 1, d = s;
    for (; i < path.length; i++) {
      const L = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
      if (d <= L || i === path.length - 1) {
        const f = Math.min(d / L, 1), dx = (path[i][0] - path[i - 1][0]) / L, dz = (path[i][1] - path[i - 1][1]) / L;
        return [path[i - 1][0] + dx * f * L, path[i - 1][1] + dz * f * L, dx, dz];
      }
      d -= L;
    }
    return [path[0][0], path[0][1], 1, 0];
  };

  FX.register({
    id: 'frost',
    title: 'Frost nova',
    order: 9,
    blurb: 'A seed of cold strikes a frozen lake under an aurora. Frost spreads, crystals burst through the ice, then shatter.',
    duration: DURATION,
    simRate: 60,
    lens: { radius: 0.006 },
    orbit: { zoomMax: 1.5 },
    ao: { radius: 0.5, strength: 0.7, contact: 0.3, reach: 0.3 },
    create(ctx) {
      const G = ctx.G, gl = G.gl;

      const size = ctx.pick({ low: [96, 24, 96], medium: [128, 32, 128], high: [144, 32, 144], ultra: [192, 48, 192] });
      const fluid = ctx.fluid({
        size, voxel: 11 / size[0], source: SOURCE, medium: MEDIUM,
        params: {
          buoyancy: 0.0, cooling: 0.0, coolingLinear: 0.0, weight: 1.5, vorticity: 6.0, turbulence: 0.75, turbFreq: 1.7, turbScroll: 0.3, damping: 0.42,
          smokeDissipation: 0.2, maxSpeed: 6.0, restPeriod: 2.0, vcycles: 1, coarseIters: 16,
        },
      });
      const vol = ctx.volume(fluid, {
        medium: { uDensity: 1.05, uAlbedo: [0.48, 0.55, 0.56], uGlowPos: [0, 0.3, 0], uGlowCol: [0, 0, 0] },
        params: {
          sunDir: MOON, sunColor: [0.29, 0.45, 0.54], skyColor: [0.011, 0.026, 0.036], groundColor: [0.008, 0.01, 0.022],
          g1: 0.55, g2: -0.15, detailScale: 2.2, detail: 1.15, erodeRef: 0.32, warp: 0.1, tempDetail: 0.0,
          stepVoxels: 0.95, resolution: 0.6, fireScatter: 0.6, densityCut: 0.006,
        },
      });

      const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
      const mapTexture = (S, data) => {
        const tex = G.tex2D(S, S, { format: 'rgba8', filter: 'mipmap', data });
        G.generateMipmap(tex);
        if (aniso) { gl.bindTexture(gl.TEXTURE_2D, tex.tex); gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
        return tex;
      };
      const mapS = ctx.pick({ low: 1024, medium: 1536, high: 2048, ultra: 2048 });
      const frost = buildFrostMap(mapS);
      const frostTex = mapTexture(mapS, frost.data);
      const { list: crystals, clusters } = makeCrystals(frost.arrivalAt);
      const impactTex = mapTexture(mapS, buildImpactMap(mapS, crystals.filter((c) => !c.offshoot), clusters));
      const crackTex = mapTexture(mapS, buildCrackMap(mapS));

      const auroraProg = ctx.program(AURORA, { name: 'frost/aurora' });
      const skyK = ctx.pick({ low: 0.5, medium: 0.75, high: 1, ultra: 1 });
      const auroraMap = G.target(1536 * skyK, 384 * skyK, ['rgba16f'], { wrap: 'repeat' });
      const envProg = ctx.program(ENVMAP, { name: 'frost/envmap' });
      const envMap = G.target(1024 * skyK, 512 * skyK, ['rgba16f'], { filter: 'mipmap', wrap: 'repeat' });
      const skyBake = [0, 1, 2].map(() => ({ k: -1e9, done: 0, aurora: G.target(1536 * skyK, 384 * skyK, ['rgba16f'], { wrap: 'repeat' }), env: G.target(1024 * skyK, 512 * skyK, ['rgba16f'], { wrap: 'repeat' }) }));
      const skyMix = ctx.program(SKY_MIX, { name: 'frost/skymix' });
      let skyTime = null;

      const AMB_STEPS = 48;
      const auroraAmb = (() => {
        const w = 128, h = 64, out = [];
        const tg = G.target(w, h, ['rgba32f'], { filter: 'nearest' });
        for (let k = 0; k < AMB_STEPS; k++) {
          G.pass(auroraProg, tg, { uViewport: [w, h], uPhaseT: (k / AMB_STEPS) * TAU });
          const px = G.readFloat(tg);
          const sum = [0, 0, 0];
          for (let y = 0; y < h; y++) {
            const vv = (y + 0.5) / h, el = vv * vv * 1.37 - 0.02;
            if (el <= 0) continue;
            const wgt = (Math.cos(el) * Math.sin(el) * 2.74 * vv * (TAU / w)) / h / Math.PI;
            for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) sum[c] += px[(y * w + x) * 4 + c] * wgt;
          }
          out.push(sum);
        }
        G.destroyTarget(tg);
        const tint = [0.62, 1.26, 0.92];
        const mean = [0, 1, 2].map((c) => out.reduce((a, o) => a + o[c] * tint[c], 0) / out.length);
        const k = 0.078 / Math.max(mean[1], 1e-6);
        return out.map((o) => o.map((v, c) => v * tint[c] * k));
      })();
      const ambAt = (t) => {
        const x = ((((t / DURATION) % 1) + 1) % 1) * AMB_STEPS, i = Math.floor(x);
        return v3.lerp(auroraAmb[i % AMB_STEPS], auroraAmb[(i + 1) % AMB_STEPS], x - i);
      };

      const world = ctx.world(worldOptions());
      const skyProg = ctx.program(SKY, { name: 'frost/sky' });
      const iceProg = ctx.program(world.defines + ENV, { name: 'frost/ice' });
      const hearth = ctx.program(HEARTH, { name: 'frost/hearth' });
      const flakes = ctx.program(FLAKE_FS, { vs: FLAKE_VS, name: 'frost/flakes' });
      const wells = new Float32Array(24 * 4);
      let wellN = 0;
      for (const tr of world.trees?.trees || []) {
        if (wellN >= 24 || Math.hypot(tr.x, tr.z) > 40 || tr.h < 2.5 || !['spruce', 'pine'].includes(world.trees.variants[tr.vi].species)) continue;
        wells.set([tr.x, tr.z, Math.min(tr.r * 0.55, 1.6), 0], wellN++ * 4);
      }
      if (world.terrain) Object.assign(world.terrain.uniforms, { uWells: wells, uWellN: wellN, uAurFill: [0, 0, 0] });
      const flakeCount = ctx.pick({ low: 900, medium: 1400, high: 1900, ultra: 2600 }), flakeVao = gl.createVertexArray();
      const drawFlakes = (f, { uCorePos, uCoreCol }) => {
        G.bind(f.transparent());
        G.setState({ blend: 'add' });
        G.use(flakes, { ...f.camera.uniforms(f.width, f.height), uSceneDepth: f.depth, uCamRight: f.camera.right, uCamUp: f.camera.upVec, uTime: f.time, uPix: 1 / f.camera.pixelScale, uCorePos, uCoreCol });
        gl.bindVertexArray(flakeVao);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, flakeCount);
        gl.bindVertexArray(null);
        G.setState({});
      };
      const mirror = new FX.Camera();
      const clipUnderIce = (cam) => {
        const V = cam.view, P = cam.proj.slice();
        const c = [V[4], V[5], V[6], 0.004 - (V[4] * V[12] + V[5] * V[13] + V[6] * V[14])];
        const q = [(Math.sign(c[0]) + P[8]) / P[0], (Math.sign(c[1]) + P[9]) / P[5], -1, (1 + P[10]) / P[14]];
        const k = 2 / (c[0] * q[0] + c[1] * q[1] + c[2] * q[2] + c[3] * q[3]);
        P[2] = c[0] * k; P[6] = c[1] * k; P[10] = c[2] * k + 1; P[14] = c[3] * k;
        cam.proj = P;
        cam.viewProj = FX.mat4.mul(P, V);
        cam.invViewProj = FX.mat4.invert(cam.viewProj);
      };
      const uRocks = new Float32Array(ICE_ROCKS.length * 4);
      ICE_ROCKS.forEach(([x, z, sc], i) => uRocks.set([x, z, sc * 0.86, 0], i * 4));

      const planeData = (planes) => {
        const a = new Float32Array(MAX_PLANES * 4);
        planes.forEach((p, i) => a.set(p, i * 4));
        return a;
      };
      const crystalProg = ctx.program(CRYSTAL_FS, { vs: CRYSTAL_VS, name: 'frost/crystal' });
      const shardProg = ctx.program(SHARD_FS, { vs: SHARD_VS, name: 'frost/shard' });
      const mk = (shape, max) => ({
        mesh: ctx.mesh(shape.geo, { attribs: [4, 4, 4, 4], max }), max, planes: planeData(shape.planes), count: shape.planes.length, H: shape.H ?? 1, n: 0,
      });
      const chunkProg = ctx.program(CRYSTAL_FS, { vs: CHUNK_VS, name: 'frost/chunk' });
      const copyProg = ctx.program(COPY_FS, { name: 'frost/behind' });
      const sized = (c) => (c.height >= 0.45 ? 'full' : c.height >= 0.17 ? 'half' : null);
      const counts = (k, size) => Math.max(1, crystals.filter((c) => c.variant === k && (!size || sized(c) === size)).length);
      const kit = { full: [], half: [] };
      const chunkMeshes = [];
      const crystalMeshes = VARIANTS.map((v, k) => {
        const P = crystalPlanes(FX.rng(v.seed * 7717), v);
        const planes = polytope(P).planes;
        if (k === STUMP) return { ...mk({ ...polytope(P), H: v.H }, 1), cut: null };
        const spear = spearGeometry(v.seed * 131 + 5, P, v);
        let full = null;
        for (const [size, spec] of [['full', CUTS[k]], ['half', HALF_CUT]]) {
          const set = spear.chunk(spec);
          if (size === 'full') full = set;
          kit[size][k] = {
            levels: spec.at,
            chunks: set.chunks.map((ch) => {
              const mesh = { ...mk({ geo: ch.geo, planes, H: v.H }, counts(k, size)), centroid: ch.centroid, support: ch.support, flat: v.kind === 'broken' ? 1 : 0 };
              chunkMeshes.push(mesh);
              return { ...ch, mesh };
            }),
          };
        }
        return { ...mk({ geo: spear.geo, planes, H: v.H }, counts(k)), cut: full, flat: v.kind === 'broken' ? 1 : 0 };
      });
      for (const c of crystals) {
        const m = crystalMeshes[c.variant];
        m.mesh.data.set([...c.base, c.phase, ...c.quat, c.radius, c.axial, c.birth, c.shatter, c.glow, c.grow, c.frost, c.variant === 5 ? 1 : 0], m.n * 16);
        m.n++;
      }
      const supportOf = (geo) => extremes(geo.positions, [0, 0, 0]);
      const splinterShapes = [[3, 0], [5, 0.35], [8, 0.15], [13, 0.3], [17, 0.25], [29, 0.2], [31, 0.0], [43, 0.1]].map(([s, flat]) => polytope(shardPlanes(FX.rng(s * 6151), flat)));
      const shardMeshes = splinterShapes.map((s) => ({ ...mk(s, 760), support: supportOf(s.geo) }));
      const lumpMeshes = [11, 23, 37].map((s) => { const g = lumpGeometry(s, 0.4); return { ...mk({ geo: g.geo, planes: [] }, 160), support: g.support }; });
      const slabs = [101, 211, 307, 419].map((s) => slabGeometry(s));
      const slabMeshes = slabs.map((g) => ({ ...mk({ geo: g.geo, planes: [] }, 8), support: g.support }));
      const needleShape = polytope([1, -1].flatMap((s) => [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, z]) => plane([x, s, z], [x, 0, 0]))));
      const needleMesh = { ...mk(needleShape, 128), support: supportOf(needleShape.geo) };
      const coreMesh = { ...mk(splinterShapes[5], 8), support: supportOf(splinterShapes[5].geo) };
      const debrisMeshes = [...chunkMeshes, ...shardMeshes, ...lumpMeshes, ...slabMeshes, needleMesh, coreMesh];
      kit.splinters = shardMeshes;
      kit.lumps = lumpMeshes;
      kit.slabs = slabMeshes;
      kit.needle = needleMesh;
      const rubble = makeRubble(clusters, frost.arrivalAt, crystals);
      const plateMeshes = rubble.plates.map((list, k) => mk({ geo: slabs[k].geo, planes: [] }, Math.max(1, list.length)));
      const spikeMesh = mk(splinterShapes[2], Math.max(1, rubble.spikes.length));
      let shards = makeShards(crystals, clusters, kit);
      const impacts = [];
      const pile = new Float32Array(100 * 100);
      const smokers = crystals.filter((c) => !c.melt && c.height >= 0.9 && c.height < 2.3).sort((a, b) => b.height - a.height).slice(0, 9)
        .map((c) => ({ c, tip: v3.add(c.base, v3.scale(qRot(c.quat, [0, 1, 0]), c.height * 0.97)) }));
      const spires = crystals.filter((c) => !c.melt && c.height >= 0.85).sort((a, b) => b.height - a.height).slice(0, 10)
        .map((c) => ({ c, tip: v3.add(c.base, v3.scale(qRot(c.quat, [0, 1, 0]), c.height)) }));
      const uSpireA = new Float32Array(40), uSpireB = new Float32Array(40), uScratch = new Float32Array(64), uBreach = new Float32Array(4);
      const uFeet = new Float32Array(MAX_CLUS * 4), uFall = new Float32Array(MAX_CLUS * 4);
      clusters.forEach((c, i) => {
        if (i < MAX_CLUS && (i === 0 || c.h >= 0.4)) {
          uFeet.set([c.x, c.z, i === 0 ? 0.98 : 0.24 + c.h * 0.2, c.born > 3 ? c.born - 0.2 : c.born + 0.02], i * 4);
          uFall.set([c.push[0], c.push[1], c.sh + 0.25, 0], i * 4);
        }
      });
      const NEEDLES = (() => {
        const rnd = FX.rng(6607);
        const unit = () => v3.norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]);
        return Array.from({ length: 84 }, (_, i) => {
          const base = i < 54;
          const o = unit(), r = Math.pow(rnd(), 0.85) * (base ? 0.085 : 0.11);
          const c = [[0.005, 0, 0], [0.058, 0.024, -0.018], [-0.05, -0.03, 0.026]][i % 3];
          const dir = v3.norm(v3.add(unit(), v3.scale(o, 0.12)));
          return {
            o: [c[0] + o[0] * r * 1.15, c[1] + o[1] * r * 0.85, c[2] + o[2] * r],
            q: qMul(qAxis(v3.cross([0, 1, 0], dir), Math.acos(FX.clamp(dir[1], -1, 1))), qAxis([0, 1, 0], rnd() * TAU)),
            axis: unit(), spin: (rnd() - 0.5) * 1.4, len: 0.024 + rnd() * rnd() * 0.072, rad: 0.0055 + rnd() * 0.0065,
            at: base ? 0.22 + rnd() * 0.78 : 1.12 + rnd() * 0.86, seed: rnd(),
          };
        });
      })();
      const NOCUT = new Float32Array(24);

      const uClus = new Float32Array(MAX_CLUS * 4), uClusCol = new Float32Array(MAX_CLUS * 4);
      const setClusters = (t) => {
        clusters.forEach((c, i) => {
          const u = t - c.sh;
          const on = FX.smoothstep(c.born, c.born + 0.35, t) * (1 - FX.smoothstep(c.sh + 0.1, c.sh + 0.75, t));
          const pop = u < 0 ? 0 : FX.smoothstep(0, 0.045, u) * Math.exp(-u * 8.0);
          const k = c.power * (0.7 + 1.8 * Math.exp(-Math.max(t - c.born, 0) * 2.4) + (u < 0 ? 1.1 * FX.smoothstep(c.sh - 0.9, c.sh, t) : 0) + 3.4 * pop);
          uClus.set([c.x, c.z, c.r, on], i * 4);
          uClusCol.set([0.1 * k, 0.52 * k, 0.85 * k, 0], i * 4);
        });
      };
      const pClus = new Float32Array(MAX_CLUS * 4), pBirth = new Float32Array(MAX_CLUS * 4);
      clusters.forEach((c, i) => {
        pClus.set([c.x, c.z, c.r, 1], i * 4);
        pBirth.set([c.born, c.sh, c.h, Math.atan2(c.push[1], c.push[0])], i * 4);
      });
      const paths = [...ARMS, BACK_CRACK];
      const pours = clusters.filter((c) => c.h >= 1.1).map((c, i) => ({ ...c, a0: i * 2.4, str: i === 0 ? 0.26 : 0.2 }));
      const tall = clusters.filter((c) => c.h >= 1.3);

      const glitter = ctx.particles({ count: ctx.pick({ low: 9000, medium: 12000, high: 15000, ultra: 18000 }), update: GLITTER_UPDATE, look: GLITTER_LOOK, fluid, shutter: 1 / 100, occlusion: 2.5, soft: 0.02, minPx: 1.1 });
      const snow = ctx.particles({ count: ctx.pick({ low: 900, medium: 1400, high: 1900, ultra: 2600 }), update: SNOW_UPDATE, look: SNOW_LOOK, fluid, shutter: 1 / 100, occlusion: 2.0, soft: 0.02 });
      const arcs = ctx.segments(4096);
      const haloProg = ctx.program(HALO, { name: 'frost/halo' });
      const shimmerProg = ctx.program(SHIMMER, { name: 'frost/shimmer' });
      const puffProg = ctx.program(PUFF_FS, { vs: PUFF_VS, name: 'frost/powder' });
      const quad = { positions: new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), normals: new Float32Array(12), indices: new Uint16Array([0, 1, 2, 0, 2, 3]) };
      const PUFF_MAX = 700;
      const puffMesh = ctx.mesh(quad, { attribs: [4, 4, 4], max: PUFF_MAX });
      const sites = (world.trees?.trees || []).map((s) => ({ x: s.x, y: s.y, z: s.z, h: s.h, r: s.r, d: Math.hypot(s.x, s.z) }))
        .filter((s) => s.d > 9 && s.d < 25 && s.z < 2 && s.h > 1.6).sort((a, b) => a.d - b.d).filter((_, i) => i % 2 === 0).slice(0, 16);
      const puffs = makePuffs(clusters, sites, crystals);

      let refl = null, reflW = null, dummy = null, behind = null, flatDepth = null;

      const lightWorld = (t, core) => {
        const L = [
          { pos: [core.p[0], core.p[1] + 0.25, core.p[2]], color: v3.scale(core.c, 2.6), radius: 0.5 },
          { pos: CAB_LAMP, color: [2.0, 0.86, 0.22], radius: 0.6 },
          { pos: v3.add(cabinPoint(1.9, 0.62, 0), [0, CAB_BASE, 0]), color: [0.4, 0.16, 0.035], radius: 0.3 },
        ];
        const lit = clusters.map((c, i) => ({ c, on: uClus[i * 4 + 3], k: uClusCol[i * 4 + 2] / 0.85 })).filter((e) => e.on > 0.01).sort((a, b) => b.on * b.k - a.on * a.k);
        lit.slice(0, 2).forEach(({ c, on, k }) => L.push({ pos: [c.x, 0.35 + c.h * 0.4, c.z], color: [0.1 * k * on * 1.5, 0.52 * k * on * 1.5, 0.85 * k * on * 1.5], radius: 0.4 }));
        const spill = lit.reduce((a, e) => a + e.on * e.k, 0) / 6 + 0.9 * shatterFlash(t);
        if (spill > 0.01) L.push({ pos: [0.2, 2.6, -3.4], color: [0.07 * 40 * spill, 0.46 * 40 * spill, 0.72 * 40 * spill], radius: 3.5 });
        const u = t - T_BURST;
        if (u >= 0 && u < 1.6) {
          const k = Math.exp(-u * 17) + 0.09 * Math.exp(-u * 3.5);
          L.push({ pos: [0, 0.75, 0], color: [70 * k, 145 * k, 235 * k], radius: 0.35 });
          const far = Math.exp(-u * 9) + 0.14 * Math.exp(-u * 2.2) * (1 - FX.smoothstep(1.0, 1.6, u));
          if (far > 0.02) L.push({ pos: [0, 7, -6.5], color: [76 * far, 160 * far, 262 * far], radius: 1.5 });
        }
        world.lights = L;
      };
      const BEDS = (() => {
        const rnd = FX.rng(818);
        return Array.from({ length: 16 }, (_, i) => {
          const th = -1.5 + (i / 15) * 3.0 + (rnd() - 0.5) * 0.14, r = lakeR(th) + (rnd() - 0.4) * 0.7;
          return { x: Math.sin(th) * r, z: -Math.cos(th) * r, r: 0.9 + rnd() * 1.1, lag: 0.22 + rnd() * 0.22, k: 0.55 + rnd() * 0.45, seed: i + 3 };
        });
      })();
      const blowVegetation = (t) => {
        if (!world.veg) return;
        const gust = (from, rise, fall) => (t < from ? 0 : FX.smoothstep(0, rise, t - from) * Math.exp(-(t - from) * fall));
        const strike = gust(T_BURST + 0.2, 0.1, 1.5), broke = gust(T_HEART + 0.1, 0.15, 1.7);
        world.veg.wind = { dir: [1, 0.25], strength: 0.3 + 1.7 * strike + 1.0 * broke, gust: 0.6 + 1.4 * strike + broke };
        world.veg.patches = BEDS.map((b) => ({ pos: [b.x, b.z], radius: b.r, seed: b.seed, dir: [b.x, b.z],
          flatten: Math.min(1, b.k * (1.15 * gust(T_BURST + b.lag, 0.08, 1.3) + 0.6 * gust(T_HEART - 0.2 + b.lag, 0.1, 1.6))) })).filter((p) => p.flatten > 0.01);
      };

      const lowest = (s) => {
        const [x, y, z, w] = s.q;
        const r0 = 2 * (x * y + w * z), r1 = 1 - 2 * (x * x + z * z), r2 = 2 * (y * z - w * x);
        let lo = 0;
        for (const p of s.mesh.support) { const v = r0 * p[0] * s.s[0] + r1 * p[1] * s.s[1] + r2 * p[2] * s.s[2]; if (v < lo) lo = v; }
        return lo;
      };
      const topple = (s, most) => {
        const [x, y, z, w] = s.q, a = 1 - 2 * (y * y + z * z), b = 2 * (x * y - w * z), c = 2 * (x * z + w * y), d = 2 * (x * y + w * z), e = 1 - 2 * (x * x + z * z), f = 2 * (y * z - w * x), g = 2 * (x * z - w * y), h = 2 * (y * z + w * x), i = 1 - 2 * (x * x + y * y);
        let lo = 1e9, lx = 0, lz = 0;
        for (const p of s.mesh.support) {
          const px = p[0] * s.s[0], py = p[1] * s.s[1], pz = p[2] * s.s[2], v = d * px + e * py + f * pz;
          if (v < lo) { lo = v; lx = a * px + b * py + c * pz; lz = g * px + h * py + i * pz; }
        }
        const off = Math.hypot(lx, lz);
        if (off > 0.002) s.q = qMul(qAxis([-lz / off, 0, lx / off], Math.min(most, (0.5 * off) / Math.max(-lo, 0.01))), s.q);
      };
      const cellAt = (x, z) => {
        const i = Math.floor(x / 0.14) + 50, j = Math.floor(z / 0.14) + 50;
        return i >= 0 && i < 100 && j >= 0 && j < 100 ? j * 100 + i : -1;
      };
      const stepShards = (t, dt) => {
        for (const s of shards) {
          if (s.rest || t + dt < s.go) continue;
          const age = t + dt - s.go;
          if (s.vt && age < 0.1 + dt) {
            const k = FX.clamp(Math.min(age, 0.1) - Math.max(age - dt, 0), 0, dt) / 0.1;
            s.v = [s.v[0] + s.vt[0] * k, s.v[1] + s.vt[1] * k, s.v[2] + s.vt[2] * k];
          }
          const drag = Math.exp(-(s.kind === 'chip' ? 0.8 : 0.14) * dt);
          s.v = [s.v[0] * drag, s.v[1] * drag - 9.81 * dt, s.v[2] * drag];
          s.p = [s.p[0] + s.v[0] * dt, s.p[1] + s.v[1] * dt, s.p[2] + s.v[2] * dt];
          if (s.spin > 1e-3) s.q = qMul(qAxis(s.axis, s.spin * dt), s.q);
          const kp = s.keep;
          if (kp && !s.down && s.p[1] < kp.y + s.bound * 0.5) {
            const dx = s.p[0] - kp.x, dz = s.p[2] - kp.z, d = Math.hypot(dx, dz) || 1e-3;
            if (d < kp.r + s.girth * 0.6) { s.v[0] += (dx / d) * 10 * dt; s.v[2] += (dz / d) * 10 * dt; }
          }
          const snow = shoreD(s.p[0], s.p[2]) > 0;
          const ci = cellAt(s.p[0], s.p[2]);
          const bed = snow ? Math.max(world.heightAt(s.p[0], s.p[2]), 0) : 0;
          const ground = bed + (ci >= 0 ? pile[ci] : 0);
          if (s.p[1] > ground + s.bound) continue;
          const floor = ground - lowest(s) * 0.9;
          if (s.p[1] > floor) continue;
          s.p[1] = floor;
          s.bed = bed;
          const settle = s.long ? layDown : layFlat;
          if (!s.from && !snow) s.from = [s.p[0], s.p[2]];
          if (s.v[1] < -0.9) {
            if (s.v[1] < -2.2 && s.big && impacts.length < 80) impacts.push({ t: t + dt, p: [s.p[0], ground + 0.02, s.p[2]], v: [s.v[0] * 0.3, 0, s.v[2] * 0.3], r: s.bound });
            s.v = [s.v[0] * 0.74, -s.v[1] * 0.17, s.v[2] * 0.74];
            s.spin *= 0.55;
            settle(s, 0.22);
            continue;
          }
          s.v[1] = 0;
          if (!s.down) { s.down = true; s.downAt = t; s.axis = [0, s.seed < 0.5 ? -1 : 1, 0]; s.spin = Math.min(s.spin * 0.6, 7); }
          const sp = Math.hypot(s.v[0], s.v[2]);
          const mu = snow ? 1.3 : (s.kind === 'chip' ? 0.16 : 0.075) + 0.3 * FX.smoothstep(3.6, 4.6, s.p[2]);
          const ns = Math.max(0, sp - mu * 9.81 * dt);
          const k = sp > 1e-6 ? ns / sp : 0;
          s.v[0] *= k;
          s.v[2] *= k;
          s.spin *= Math.exp(-(snow ? 7 : ns < 0.06 ? 6 : 0.8) * dt);
          if (s.lone && t - s.downAt > 0.2) topple(s, 3.2 * dt);
          else settle(s, 1 - Math.exp(-15 * dt));
          if (ns < 0.015 && s.spin < 0.2) {
            if (s.lone) for (let k = 0; k < 40; k++) topple(s, 0.05 * (1 - k / 40)); else settle(s, 1);
            const low = lowest(s);
            s.p[1] = ground - low * 0.9;
            s.rest = true;
            s.restAt = t + dt;
            s.v = [0, 0, 0];
            if (s.big && !snow) {
              const h = (ci >= 0 ? pile[ci] : 0) + Math.min(-low * 1.3, 0.14), n = Math.floor((s.girth * 0.7) / 0.14);
              for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) {
                const c = cellAt(s.p[0] + a * 0.14, s.p[2] + b * 0.14);
                if (c >= 0) pile[c] = Math.min(Math.max(pile[c], h), 0.3);
              }
            }
          }
        }
      };

      const sourceA = new Float32Array(64), sourceB = new Float32Array(64);
      const sourceUniforms = (t) => {
        let n = 0;
        const em = (x, y, z, r, vx, vy, vz, s) => {
          if (n >= 16 || s <= 0.01) return;
          sourceA.set([x, y, z, r], n * 4);
          sourceB.set([vx, vy, vz, s], n * 4);
          n++;
        };
        if (t > 0.25 && t < T_BURST - 0.15) {
          const k = FX.smoothstep(0.25, 0.8, t);
          for (let i = 0; i < 3; i++) {
            const a = i * 2.2 + t * 1.3, r = 1.9 - 0.7 * k + 0.2 * i;
            const x = Math.cos(a) * r, z = Math.sin(a) * r;
            em(x, 0.06, z, 0.32, -x * 0.9 - z * 0.6, 0.02, -z * 0.9 + x * 0.6, 0.2 * k);
          }
        }
        if (t >= T_BURST && t < T_BURST + 0.2) {
          for (const [x, z, vx, vz] of [[-0.45, 0.3, -2.4, 1.2], [0.5, -0.3, 2.0, -1.5], [0.15, 0.45, 0.6, 1.8]]) em(x, 0.14, z, 0.32, vx, 0.35, vz, 0.8);
        }
        TONGUES.forEach(([arm, t0, v, reach, rad, str, life], i) => {
          const u = t - t0;
          if (u <= 0 || u >= life + 0.5 || t > T_SHATTER) return;
          const run = Math.exp((-u * v) / reach);
          const [x, z, dx, dz] = along(paths[arm], 0.35 + reach * (1 - run));
          const wig = Math.sin(t * 2.3 + i * 2.7) * 0.2;
          const sp = 0.3 + v * 0.45 * run;
          em(x - dz * wig, 0.07, z + dx * wig, rad * (0.9 + 0.35 * FX.noise1(t * 1.7, i + 3)), dx * sp - dz * wig * 2, 0.03, dz * sp + dx * wig * 2,
            str * FX.smoothstep(0, 0.12, u) * (1 - FX.smoothstep(life, life + 0.5, u)));
        });
        pours.forEach((c, i) => {
          const on = FX.smoothstep(c.born + 0.25, c.born + 0.8, t) * (1 - FX.smoothstep(c.sh - 0.1, c.sh, t));
          const way = c.a0 + 2.4 * Math.sin(t * 0.37 + i), ax = Math.atan2(c.z, c.x) + (i === 0 ? way : 0.35 * Math.sin(way * 2.0));
          const sw = Math.sin(t * 1.9 + i * 2.1), u = sw * (0.4 + c.r), side = sw < 0 ? -1 : 1;
          const dx = Math.cos(ax), dz = Math.sin(ax);
          em(c.x + dx * u, 0.36, c.z + dz * u, 0.16 + 0.02 * c.h, dx * side * 0.95, -0.5, dz * side * 0.95, on * c.str);
        });
        for (const c of clusters) {
          const u = t - c.sh;
          if (u < 0 || u > 0.2) continue;
          em(c.x + c.push[0] * 0.15, 0.28 + c.h * 0.12, c.z + c.push[1] * 0.15, 0.22 + c.h * 0.08, c.push[0] * 1.9, 0.5, c.push[1] * 1.9, 0.65);
        }
        const open = FX.smoothstep(T_BURST + 0.25, T_BURST + 1.1, t) * (1 - FX.smoothstep(T_GATHER - 0.7, T_GATHER, t));
        for (let i = 0; i < 5; i++) {
          const a = i * 1.27 + 0.4, r = 0.45 + 0.35 * FX.noise1(i * 3.1, 7), wig = FX.noise1(t * 0.8 + i * 5.3, 21);
          em(Math.cos(a) * r + wig * 0.18, 0.05, Math.sin(a) * r * 0.8, 0.2, 0.36 + wig * 0.22, 0.16 + 0.1 * FX.noise1(t * 1.3 + i, 3), -0.05 + wig * 0.14, open * (0.09 + 0.08 * FX.noise1(t * 2.1 + i * 7, 5)));
        }
        for (let i = n; i < 16; i++) sourceA[i * 4 + 3] = 0;
        return { uEmA: sourceA, uEmB: sourceB };
      };

      const uDebris = new Float32Array(48 * 4), contacts = [];
      const touch = (s, k) => {
        const R = s.kind === 'chunk' ? Math.max(s.s[0] * 1.25, s.s[1] * 0.3) : s.kind === 'slab' ? s.s[0] * 1.05 : Math.max(s.s[0], s.s[1]) * 1.1;
        if (R < 0.045) return;
        const on = s.rest ? 1 : FX.sat(1 - (s.p[1] - 0.02) / (2.2 * R));
        if (on > 0.05) contacts.push([R, s.p[0], s.p[2], R, on * k]);
      };
      const fillShards = (t, lag = 0) => {
        for (const m of debrisMeshes) m.n = 0;
        contacts.length = 0;
        for (const s of shards) {
          if (t < s.born) continue;
          const snowed = buried(s.p[0], s.jitter, t);
          if (snowed.sink >= 0.999) continue;
          const gone = 0, k = 1;
          const m = s.mesh;
          if (m.n >= m.max) continue;
          const d = s.rest || t < s.go ? 0 : lag;
          const x = s.p[0] + s.v[0] * d, z = s.p[2] + s.v[2] * d;
          const y = s.p[1] + s.v[1] * d - snowed.sink * s.bound * 2.2;
          const settled = s.rest && s.restAt !== undefined ? FX.smoothstep(s.restAt, s.restAt + 1.2, t) : 0;
          const dust = Math.max(settled, snowed.dust) + snowed.dust;
          if (s.kind === 'chunk') m.mesh.data.set([x, y, z, s.seed, ...s.q, s.s[0] * k, s.s[1] * k, s.go, s.rooted ? -1 : gone, s.glow * Math.exp(-Math.max(t - s.go, 0) * 2.4), s.birth, s.frost, s.rooted ? dust * 0.55 : dust], m.n * 16);
          else m.mesh.data.set([x, y, z, s.seed, ...s.q, s.s[0] * k, s.s[1] * k, s.s[2] * k, s.frost, s.glow * Math.exp(-(t - s.born) * 1.8), s.mat, gone, dust], m.n * 16);
          m.n++;
          touch(s, 1 - snowed.sink);
        }
        for (const b of rubble.big) if (t >= b.born + 0.08) contacts.push([b.r, b.x, b.z, b.r * 1.15, 0.85 * (1 - buried(b.x, 0.5, t).sink)]);
        contacts.sort((a, b) => b[0] - a[0]);
        uDebris.fill(0);
        for (let i = 0; i < Math.min(48, contacts.length); i++) uDebris.set(contacts[i].slice(1), i * 4);
      };
      const fillOrbit = (t) => {
        if (t >= T_BURST + 0.3) return;
        const m = shardMeshes[0];
        const rnd = FX.rng(555);
        const tc = Math.min(t, T_BURST - 0.01), after = Math.max(t - tc, 0);
        const sp = seedPos(tc);
        for (let i = 0; i < 46; i++) {
          const start = 0.05 + rnd() * 0.75, dur = 0.45 + rnd() * 0.55;
          const a0 = rnd() * TAU, r0 = 0.55 + rnd() * 1.6, y0 = rnd() * 1.5 - 0.95, w = 2.0 + rnd() * 2.5, sz = 0.01 + rnd() * rnd() * 0.03;
          const ax = rnd() - 0.5, az = rnd() - 0.5, seed = rnd();
          const u = (tc - start) / dur;
          if (u <= 0 || u >= 1 || m.n >= m.max) continue;
          const k = u * u;
          const rr = r0 * (1 - k) + 0.04;
          const a = a0 + w * u + 3 * k;
          let p = [sp[0] + Math.cos(a) * rr, Math.max(0.03, sp[1] + y0 * (1 - k)), sp[2] + Math.sin(a) * rr];
          const way = (v) => { const kk = v * v, r1 = r0 * (1 - kk) + 0.04, b = a0 + w * v + 3 * kk; return [Math.cos(b) * r1, y0 * (1 - kk), Math.sin(b) * r1]; };
          const go = v3.norm(v3.add(v3.sub(way(u + 0.01), way(u - 0.01)), [ax * 1e-4, 1e-5, az * 1e-4]));
          const q = qMul(qAxis(v3.add(v3.cross([0, 1, 0], go), [1e-6, 0, 0]), Math.acos(FX.clamp(go[1], -1, 1))), qAxis([0, 1, 0], seed * TAU + t * 3));
          let s = sz * Math.min(1, u * 4) * (1 - FX.smoothstep(0.85, 1, u)) * (1 - FX.smoothstep(T_BURST - 0.2, T_BURST - 0.11, tc));
          if (after > 0) {
            const d = v3.norm(v3.sub(p, sp));
            p = [p[0] + d[0] * after * 3.2, Math.max(0.02, p[1] + (d[1] * 2 + 1.4) * after - 4.9 * after * after), p[2] + d[2] * after * 3.2];
            s *= 1 - FX.smoothstep(0, 0.3, after);
          }
          m.mesh.data.set([...p, seed, ...q, s * 0.45, s * 2.3, s * 0.45, 0.9, 0.03 + 0.12 * k, 0, 0, 0], m.n * 16);
          m.n++;
        }
      };
      const fillRubble = (t) => {
        const set = (mesh, list, frosty, mat) => {
          mesh.n = 0;
          for (const p of list) {
            const u = t - p.born;
            if (u <= 0) continue;
            const snowed = buried(p.p[0], p.phase, t);
            if (snowed.sink >= 0.999) continue;
            const gone = 0, dust = Math.max(0.75 * FX.smoothstep(p.born + 0.6, p.born + 2.4, t), snowed.dust) + snowed.dust;
            const g = 1 - sq(1 - Math.min(u / (p.tip ? 0.2 : 0.14), 1)), k = 1;
            const y = (p.tip ? p.p[1] * g - 0.02 * (1 - g) : p.p[1] - (1 - g) * Math.max(p.s[0], p.s[1]) * 1.3) - snowed.sink * (p.tip ? p.s[0] : Math.max(p.s[0], p.s[1])) * 2.2;
            const q = p.tip && u < 0.6 ? qLean(p.tip[0], p.tip[1], p.tip[2] * (g + 0.22 * Math.sin(Math.PI * Math.min(u / 0.36, 1)) * (u > 0.12 ? 1 : u / 0.12)), p.tip[3]) : p.q;
            mesh.mesh.data.set([p.p[0], y, p.p[2], p.phase, ...q, p.s[0] * k, p.s[1] * k, p.s[2] * k, frosty, 0.1 * Math.exp(-u * 1.8), mat, gone, dust], mesh.n * 16);
            mesh.n++;
          }
        };
        set(plateMeshes[0], rubble.plates[0], 0.9, 1);
        set(plateMeshes[1], rubble.plates[1], 0.7, 1);
        set(spikeMesh, rubble.spikes, 0.6, 0);
      };
      let seedSweep = [0, 0, 0];
      const fillSeed = (t, eye, slice) => {
        seedSweep = [0, 0, 0];
        const g = seedGrow(t);
        if (g <= 0) return;
        const sp = seedPos(t);
        const tt = t >= T_GATHER ? t - DURATION : t;
        const amount = t >= T_GATHER ? FX.smoothstep(T_GATHER + 0.1, DURATION - 0.2, t) : 1 + FX.smoothstep(0, 1.15, t);
        const K = 1.1 + 0.85 * g;
        const qk = qMul(qAxis([0.3, 1, 0.15], 0.8 * tt), qAxis([1, 0, 0], 0.25 * Math.sin((tt * TAU * 5) / DURATION)));
        const m = needleMesh;
        const go = v3.scale(v3.sub(seedPos(t + 0.003), seedPos(t - 0.003)), slice / 0.006);
        const run = t < T_BURST ? v3.len(go) : 0;
        if (run > 0) seedSweep = go;
        const lined = FX.smoothstep(0.004, 0.018, run);
        const fall = t < T_BURST ? FX.smoothstep(T_BURST - 0.21, T_BURST - 0.1, t) : 0;
        for (const nd of NEEDLES) {
          const k = FX.smoothstep(nd.at - 0.22, nd.at, amount);
          if (k <= 0 || m.n >= m.max) continue;
          let q = qMul(qk, qMul(qAxis(nd.axis, nd.spin * tt), nd.q));
          if (fall > 0) {
            const a = qRot(q, [0, 1, 0]), up = a[1] < 0 ? -1 : 1;
            const d = v3.norm(v3.lerp(v3.scale(a, up), [0, 1, 0], fall * 0.25));
            q = qMul(qAxis(v3.cross([0, 1, 0], d), Math.acos(FX.clamp(d[1], -1, 1))), qAxis([0, 1, 0], nd.seed * TAU));
          }
          const off0 = v3.scale(qRot(qk, nd.o), 1 - 0.3 * lined - 0.3 * fall);
          const off = [off0[0] * (1 - 0.07 * fall), off0[1] * (1 + 0.08 * fall) + 0.02 * fall, off0[2] * (1 - 0.07 * fall)];
          const p = [sp[0] + off[0] * K, sp[1] + off[1] * K, sp[2] + off[2] * K];
          const end = 1 - 0.85 * FX.smoothstep(0.75, 0.97, Math.abs(v3.dot(qRot(q, [0, 1, 0]), v3.norm(v3.sub(p, eye)))));
          const near = 1 - FX.sat(v3.len(nd.o) / 0.12);
          const thick = 1 + 0.85 * fall, short_ = 1 - 0.28 * fall;
          m.mesh.data.set([...p, nd.seed, ...q, nd.rad * 1.3 * k * thick, nd.len * K * k * end * short_, nd.rad * 1.3 * k * thick, 0.9, (0.03 + 0.2 * g * g) * (0.12 + 1.5 * near * near) * (0.35 + 1.3 * nd.seed * nd.seed) * (1 + 0.3 * fall), 3, 0, 0], m.n * 16);
          m.n++;
        }
        const ck = FX.smoothstep(0.35, 1.35, amount);
        if (ck > 0.01 && coreMesh.n < coreMesh.max) {
          const tumble = qMul(qk, qAxis([0, 0, 1], 0.5));
          const aim = qMul(qAxis([0, 0, 1], 0.2), qAxis([0, 1, 0], 1.3 + 0.8 * tt));
          let q = tumble;
          if (fall > 0) {
            const a = qRot(tumble, [0, 1, 0]), b = qRot(aim, [0, 1, 0]), up = v3.dot(a, b) < 0 ? -1 : 1;
            const d = v3.norm(v3.lerp(v3.scale(a, up), b, fall));
            q = qMul(qAxis(v3.cross([0, 1, 0], d), Math.acos(FX.clamp(d[1], -1, 1))), qAxis([0, 1, 0], 1.3 + 0.8 * tt));
          }
          const grow = (0.4 + 0.6 * ck) * (0.85 + 0.15 * g);
          coreMesh.mesh.data.set([sp[0], sp[1] + 0.03 * fall, sp[2], 0.37, ...q, 0.072 * grow, 0.108 * grow * (1 + 0.12 * fall), 0.072 * grow, 0.35, (0.05 + 0.32 * g * g) * (1 + 0.6 * fall), 0, 0, 0], coreMesh.n * 16);
          coreMesh.n++;
          for (const [ang, ax, off, len, sd] of [[0.85, [1, 0.2, 0.35], [-0.036, 0.018, 0.012], 0.082, 0.61], [-1.05, [0.3, 0.1, 1], [0.034, -0.03, -0.014], 0.074, 0.83]]) {
            if (coreMesh.n >= coreMesh.max) break;
            const qs = qMul(q, qMul(qAxis(v3.norm(ax), ang), qAxis([0, 1, 0], sd * TAU)));
            const at = v3.add(sp, v3.scale(qRot(q, off), grow));
            coreMesh.mesh.data.set([at[0], at[1] + 0.03 * fall, at[2], sd, ...qs, 0.053 * grow, len * grow, 0.053 * grow, 0.6, (0.03 + 0.2 * g * g) * (1 + 0.6 * fall), 0, 0, 0], coreMesh.n * 16);
            coreMesh.n++;
          }
        }
      };

      const drawSolids = (frame, t, mirror, state, eye, behind) => {
        const core = coreLight(t);
        const base = {
          uTime: t, uMirror: mirror ? 1 : 0, uViewPos: mirror ? [eye[0], -eye[1], eye[2]] : eye,
          uEnvMap: envMap.tex, uCorePos: core.p, uCoreCol: core.c, uMoonDir: MOON, uMoonCol: MOON_COL,
          uBehind: behind ? behind.tex : envMap.tex, uHasBehind: behind ? 1 : 0,
        };
        const cuts = (c) => ({ uCuts: c ? c.uCuts : 0, uCutA: c ? c.uCutA : NOCUT, uCutB: c ? c.uCutB : NOCUT, uSplit: c ? c.uSplit : NOCUT });
        const crystal = (m, prog, more) => {
          if (m.n) m.mesh.draw(frame, prog, { ...base, uPlanes: m.planes, uPlaneCount: m.count, uAspect: m.H, uFlatTop: m.flat || 0, ...more }, m.n, state);
        };
        const many = (lists, prog, common, own) => {
          let first = true;
          for (const list of lists) for (const m of list) {
            if (!m.n) continue;
            const mesh = m.mesh;
            gl.bindBuffer(gl.ARRAY_BUFFER, mesh.ibuf);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh.data, 0, m.n * mesh.stride);
            if (first) {
              G.bind(frame.scene);
              G.setState({ depthTest: true, depthWrite: true, cull: true, ...state });
              G.use(prog, { ...frame.camera.uniforms(frame.width, frame.height), ...base, ...common, ...own(m) });
              first = false;
            } else G.use(prog, { uEnvMap: base.uEnvMap, uBehind: base.uBehind, ...own(m) });
            gl.bindVertexArray(mesh.vao);
            gl.drawElementsInstanced(gl.TRIANGLES, mesh.indexCount, mesh.indexType, 0, m.n);
          }
          if (!first) { gl.bindVertexArray(null); G.setState({}); }
        };
        if (t > T_BURST && t < 11.6) for (const m of crystalMeshes) crystal(m, crystalProg, { uBounces: mirror ? 2 : 3, ...cuts(m.cut) });
        many([chunkMeshes], chunkProg, { uBounces: mirror ? 1 : 2, ...cuts(null) },
          (m) => ({ uPlanes: m.planes, uPlaneCount: m.count, uAspect: m.H, uCentroid: m.centroid, uFlatTop: m.flat || 0 }));
        many([shardMeshes, lumpMeshes, slabMeshes, [needleMesh], plateMeshes, [spikeMesh], [coreMesh]], shardProg, {},
          (m) => ({ uPlanes: m.planes, uPlaneCount: m.count, uSweep: m === needleMesh || m === coreMesh ? seedSweep : [0, 0, 0] }));
      };

      const order = [];
      const squall = (() => {
        const rnd = FX.rng(5150);
        return Array.from({ length: 190 }, () => {
          const z = -3.8 + 7.8 * rnd(), back = rnd() * rnd() * 3.2 + rnd() * 0.25;
          return { z, back: back + 0.55 * FX.noise1(z * 1.3, 71), y: 0.04 + Math.pow(rnd(), 2.0) * (0.34 + 0.2 * back),
            r: 0.17 + rnd() * 0.22 + 0.08 * back, a: 0.34 + rnd() * 0.3, v: 0.94 + rnd() * 0.1, ph: rnd() * TAU, seed: rnd() };
        });
      })();
      const gatherPuffs = (t, eye) => {
        order.length = 0;
        for (const p of puffs) {
          const u = t - p.born;
          if (u <= 0 || u >= p.life) continue;
          const run = (1 - Math.exp(-p.k * u)) / p.k;
          let x = p.p[0] + p.v[0] * run + p.dx * u, z = p.p[2] + p.v[2] * run + p.dz * u;
          let r = p.r0 + (p.r1 - p.r0) * (1 - Math.exp(-2.4 * u));
          let y = Math.max(p.p[1] + p.v[1] * run + p.rise * u - p.fall * (u - run), r * 0.35);
          let a = p.a * Math.min(1, u / 0.07) * (1 - FX.smoothstep(0.3, 1.0, u / p.life));
          const fast = Math.exp(-p.k * u), vx = p.v[0] * fast, vy = p.v[1] * fast - p.fall * (1 - fast), vz = p.v[2] * fast, speed = Math.hypot(vx, vy, vz) || 1;
          let ax = vx / speed, ay = vy / speed, az = vz / speed, stretch = Math.min(speed / (48 * r), p.white >= 1.5 && p.white <= 1.67 ? 0.35 : 1.0);
          if (p.white === 1.66) a *= 0.3 + 0.7 * FX.smoothstep(0.1, 0.6, u);
          if (p.white === 1.6) a *= 1 - 0.4 * FX.smoothstep(0.2, 0.6, u);
          if (!p.home && p.white === 1 && p.born < T_BURST + 0.2) stretch = Math.max(stretch, Math.min(speed / (13 * r), 1.6) * (1 - FX.smoothstep(0.15, 0.65, u)));
          if (!p.home && p.born < T_BURST + 0.3 && p.white < 1.8) {
            const s = FX.smoothstep(T_BURST + 0.3, T_BURST + 1.0, t);
            if (s > 0) {
              y *= 1 - 0.5 * s;
              a *= 1 - 0.55 * s;
              const h = Math.hypot(ax, az) || 1;
              ax += (ax / h - ax) * s; az += (az / h - az) * s; ay *= 1 - s;
              stretch += (0.75 - stretch) * s;
            }
          }
          if (p.home) {
            const w = u / p.life, sp = seedPos(t), h = p.home;
            const path = (s) => {
              const k = s * s * (1.5 - 0.5 * s), side = Math.sin(Math.PI * k) * (h.bend + 0.22 * Math.sin(h.wig + s * 11));
              const dx = sp[0] - p.p[0], dz = sp[2] - p.p[2], L = Math.hypot(dx, dz) || 1;
              return [p.p[0] + dx * k - (dz / L) * side, FX.lerp(p.p[1], sp[1], Math.pow(k, 1.6)) + Math.sin(Math.PI * k) * h.lift, p.p[2] + dz * k + (dx / L) * side];
            };
            const at = path(w), next = path(Math.min(w + 0.04, 1)), d = v3.sub(next, at), L = v3.len(d) || 1;
            [x, y, z] = at;
            r = p.r0 + (p.r1 - p.r0) * w;
            a = p.a * FX.smoothstep(0, 0.2, w) * (1 - FX.smoothstep(0.82, 1.0, w));
            ax = d[0] / L; ay = d[1] / L; az = d[2] / L;
            stretch = 0.5;
          }
          if (p.white === 1.9) { ax = 0; ay = -1; az = 0; stretch = 1.9; }
          if (!p.home) a *= 1 - 0.84 * FX.smoothstep(0.6, 1.0, y) * FX.smoothstep(T_SHATTER - 0.3, T_SHATTER + 0.4, t);
          if (a < 0.006) continue;
          order.push({ d: sq(x - eye[0]) + sq(y - eye[1]) + sq(z - eye[2]), x, y, z, r, a, rot: p.rot + p.spin * u, seed: p.seed, white: p.white, ax, ay, az, stretch });
        }
        for (let j = 0; j < smokers.length; j++) {
          const { c, tip } = smokers[j];
          if (t < c.birth + 0.6 || t > c.shatter + 0.05) continue;
          const on = FX.smoothstep(c.birth + 0.6, c.birth + 1.6, t) * (1 - FX.smoothstep(c.shatter - 0.3, c.shatter, t));
          for (let k = 0; k < 4; k++) {
            const cyc = t * 0.55 + k * 0.25 + j * 0.37, u = cyc - Math.floor(cyc), seed = (j * 0.173 + k * 0.291 + Math.floor(cyc) * 0.619) % 1;
            const x = tip[0] + u * (0.16 + 0.3 * u) + (seed - 0.5) * 0.08, y = tip[1] - 0.06 + u * 0.22 - u * u * 0.2, z = tip[2] + u * 0.07 + (seed - 0.5) * 0.06;
            const a = 0.2 * on * Math.sin(Math.PI * u) * (0.5 + seed);
            if (a < 0.006) continue;
            order.push({ d: sq(x - eye[0]) + sq(y - eye[1]) + sq(z - eye[2]), x, y, z, r: 0.035 + 0.15 * u, a, rot: seed * 6 + t * 0.3, seed, white: 1.6, ax: 1, ay: 0.3, az: 0, stretch: 0.9 });
          }
        }
        for (const [t0, depth] of [[3.72, -1.9], [5.6, -1.7], [9.05, 1.1]]) {
          if (t < t0 || t > t0 + 2.2) continue;
          for (let i = 0; i < squall.length; i += 3) {
            const q = squall[i];
            const x = -6.5 + 6.2 * q.v * (t - t0) - q.back * 1.3, z = depth + q.z * 0.32;
            const a = 0.13 * q.a * FX.smoothstep(-6.8, -5.0, x) * (1 - FX.smoothstep(4.5, 7.0, x));
            if (a < 0.006) continue;
            const r = q.r * 0.62, y = Math.max(q.y * 0.5, r * 0.3);
            order.push({ d: sq(x - eye[0]) + sq(y - eye[1]) + sq(z - eye[2]), x, y, z, r, a, rot: q.ph, seed: q.seed, white: 1.7, ax: 1, ay: 0.02, az: 0, stretch: 1.6 });
          }
        }
        if (t > SQUALL.t0 - 0.05) {
          const out = 1 - FX.smoothstep(11.62, 11.97, t);
          for (let i = 0; i < squall.length; i++) {
            const q = squall[i];
            const x = SQUALL.x0 + SQUALL.v * q.v * (t - SQUALL.t0) - q.back + 0.25;
            const a = 1.08 * q.a * FX.smoothstep(-7.8, -6.0, x) * (1 - FX.smoothstep(5.8, 8.0, x)) * out * Math.max(0.35, 1 - q.back * 0.18);
            if (a < 0.006) continue;
            const r = q.r * 0.58, y = Math.max(q.y * 0.8 + 0.07 * Math.sin(t * 7.0 + q.ph), r * 0.3), z = q.z + 0.12 * Math.sin(t * 5.0 + q.ph * 2.0);
            order.push({ d: sq(x - eye[0]) + sq(y - eye[1]) + sq(z - eye[2]), x, y, z, r, a, rot: q.ph, seed: q.seed, white: 1.7, ax: 1, ay: 0.03, az: 0, stretch: 2.0 });
            if (i % 2) continue;
            const bx = x - 0.45 - 1.4 * q.r, bz = z + 0.3 * Math.sin(q.ph * 3.0), by = Math.max(y * 0.6, r * 0.2);
            order.push({ d: sq(bx - eye[0]) + sq(by - eye[1]) + sq(bz - eye[2]), x: bx, y: by, z: bz, r: r * 0.62, a: a * 0.7, rot: q.ph * 1.7, seed: (q.seed * 7.31) % 1, white: 1.7, ax: 1, ay: 0.02, az: 0, stretch: 3.0 });
          }
        }
        for (const h of impacts) {
          const u = t - h.t;
          if (u <= 0 || u >= 0.9) continue;
          const r = Math.min(h.r, 0.28) * (0.6 + 1.5 * (1 - Math.exp(-5 * u)));
          const x = h.p[0] + h.v[0] * u, y = h.p[1] + r * 0.4 + 0.12 * u, z = h.p[2] + h.v[2] * u;
          const a = 0.45 * Math.min(1, u / 0.04) * (1 - FX.smoothstep(0.2, 0.9, u));
          order.push({ d: sq(x - eye[0]) + sq(y - eye[1]) + sq(z - eye[2]), x, y, z, r, a, rot: h.t * 7.3, seed: (h.t * 13.7 + h.p[0] + 100) % 1, white: 1, ax: 0, ay: 1, az: 0, stretch: 0 });
        }
        const late = t - T_BURST, gv = late < 0 ? seedGrow(t) : late < 0.35 ? 1 : seedGrow(t);
        if (gv > 0.02) {
          const sp = seedPos(late >= 0 && late < 0.35 ? T_BURST - 1e-3 : t), tt = t >= T_GATHER ? t - DURATION : t;
          const blown = late >= 0 && late < 0.35 ? late : 0, keep = 1 - FX.smoothstep(0, 0.35, blown);
          for (let i = 0; i < 11; i++) {
            const a = i * 2.39996 + tt * (0.45 + 0.11 * (i % 5)), el = Math.sin(i * 1.7 + tt * 0.9);
            const rr = (0.05 + 0.13 * ((i * 0.618) % 1)) * (0.6 + 0.75 * gv) * (1 + blown * 9);
            const x = sp[0] + Math.cos(a) * rr, y = Math.max(sp[1] + el * rr * 0.75, 0.05), z = sp[2] + Math.sin(a) * rr * 0.65;
            const r = (0.065 + 0.085 * ((i * 0.377) % 1)) * (0.6 + 0.7 * gv) * (1 + blown * 4);
            const al = 0.2 * FX.smoothstep(0.02, 0.8, gv) * keep * (0.55 + 0.45 * ((i * 0.734) % 1));
            if (al < 0.006) continue;
            order.push({ d: sq(x - eye[0]) + sq(y - eye[1]) + sq(z - eye[2]), x, y, z, r, a: al, rot: i * 1.9 + tt * (i % 2 ? 0.7 : -0.6), seed: (i * 0.1371 + 0.21) % 1, white: 1, ax: 0, ay: 1, az: 0, stretch: 0 });
          }
        }
        order.sort((q, w) => w.d - q.d);
        const n = Math.min(order.length, PUFF_MAX);
        for (let i = 0; i < n; i++) {
          const q = order[i];
          puffMesh.data.set([q.x, q.y, q.z, q.r, q.a, q.rot, q.seed, q.white, q.ax, q.ay, q.az, q.stretch], i * 12);
        }
        return n;
      };
      const drawPuffs = (f, count, uniforms) => {
        if (!count) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, puffMesh.ibuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, puffMesh.data, 0, count * puffMesh.stride);
        G.bind(f.transparent());
        G.setState({ blend: 'premult' });
        G.use(puffProg, { ...f.camera.uniforms(f.width, f.height), uSceneDepth: f.depth, uCamRight: f.camera.right, uCamUp: f.camera.upVec, uTime: f.time, uNoise: ctx.noise.noise, ...uniforms });
        gl.bindVertexArray(puffMesh.vao);
        gl.drawElementsInstanced(gl.TRIANGLES, puffMesh.indexCount, puffMesh.indexType, 0, count);
        gl.bindVertexArray(null);
        G.setState({});
      };

      const buildArcs = (t) => {
        arcs.clear();
        if (t <= 0.12 || t >= T_BURST) return;
        const k = FX.smoothstep(0.12, 1.3, t) * (1 - FX.smoothstep(T_BURST - 0.18, T_BURST - 0.02, t));
        const sp = seedPos(t);
        const h = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
        for (let j = 0; j < 7; j++) {
          const life = 0.55 + 0.4 * h(j * 3.7);
          const ph = t / life + h(j * 9.1);
          const cyc = Math.floor(ph), u = ph - cyc;
          const id = j * 17 + cyc * 5;
          const tilt = (h(id) - 0.5) * 2.6, yaw = h(id + 1) * TAU, dir = h(id + 2) < 0.5 ? 1 : -1;
          const a0 = h(id + 3) * TAU, r0 = (0.5 + 1.0 * h(id + 4)) * (1.15 - 0.45 * k);
          const n = v3.norm([Math.sin(tilt) * Math.cos(yaw), Math.cos(tilt), Math.sin(tilt) * Math.sin(yaw)]);
          const e1 = v3.norm(v3.cross(n, [0.31, 0.12, 0.94])), e2 = v3.cross(n, e1);
          const headS = Math.pow(u, 1.4) * 1.35;
          let prev = null;
          for (let i = 0; i <= 18; i++) {
            const q = i / 18;
            const s = FX.clamp(headS - 0.5 * (1 - q), 0, 1);
            const rad = r0 * Math.pow(1 - s, 1.3) + 0.04;
            const a = a0 + dir * 2.1 * s * s;
            const wa = 0.14 * (1 - s) + 0.015;
            const p = v3.add(sp, v3.add(v3.scale(e1, Math.cos(a) * rad + FX.noise1(i * 0.33 + t * 2.1, j + 11) * wa),
              v3.add(v3.scale(e2, Math.sin(a) * rad + FX.noise1(i * 0.33 + t * 1.8, j + 31) * wa), v3.scale(n, FX.noise1(i * 0.33 + t * 2.4, j + 53) * wa))));
            if (p[1] < 0.02) p[1] = 0.02;
            if (prev && headS - 0.5 * (1 - q) > 0 && s < 1) {
              const patchy = sq(FX.sat(0.5 + 1.6 * FX.noise1(i * 0.45 - t * 3, j + 71)));
              const c = k * (0.3 + 0.7 * k) * Math.sin(Math.PI * Math.min(q * 0.94 + 0.03, 1)) * Math.min(1, u * 4) * patchy * 0.028;
              const w = 0.03 + 0.1 * q * (1 - 0.5 * q);
              arcs.push(prev, p, w, w, [c * 0.6, c * 0.86, c], 2.5);
            }
            prev = p;
          }
        }
      };

      const shimA = new Float32Array(40), shimB = new Float32Array(40);
      const shimmer = (f, t) => {
        let n = 0;
        const strip = (a, b, w, s) => {
          if (n >= 10 || s <= 2e-4) return;
          shimA.set([a[0], a[1], a[2], w], n * 4);
          shimB.set([b[0], b[1], b[2], s], n * 4);
          n++;
        };
        const u = t - T_BURST;
        if (u > 0 && u < 0.8) {
          const reach = 2.7 * (1 - Math.exp(-u * 6));
          for (const [x, y, z, delay] of JETS) {
            const ju = u - delay;
            if (ju <= 0) continue;
            const L = Math.hypot(x, y, z);
            strip([(x / L) * 0.25, (y / L) * 0.25 + 0.1, (z / L) * 0.25], [(x / L) * reach, (y / L) * reach * 0.65 + 0.1, (z / L) * reach], 0.16 + ju * 0.3, 0.0016 * Math.exp(-ju * 4));
          }
        }
        for (const c of tall) {
          const on = FX.smoothstep(c.born + 0.4, c.born + 1.0, t) * (1 - FX.smoothstep(c.sh - 0.2, c.sh, t));
          strip([c.x, c.h * 0.55, c.z], [c.x + 0.12, c.h + 0.75, c.z], 0.24, 0.0007 * on);
        }
        for (let i = n; i < 10; i++) shimB[i * 4 + 3] = 0;
        if (n) f.distortion(shimmerProg, { uA: shimA, uB: shimB });
      };

      return {
        fluid,
        world,
        reset() {
          fluid.reset();
          fluid.params.smokeDissipation = 0.2;
          vol.reset();
          glitter.reset();
          snow.reset();
          shards = makeShards(crystals, clusters, kit);
          impacts.length = 0;
          pile.fill(0);
          for (const b of rubble.big) {
            const n = Math.floor((b.r * 0.75) / 0.14);
            for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
              const c = cellAt(b.x + i * 0.14, b.z + j * 0.14);
              if (c >= 0) pile[c] = Math.max(pile[c], b.r * 0.28);
            }
          }
          world.reset();
          skyTime = null;
        },
        step(t, dt) {
          fluid.params.smokeDissipation = t < T_HEART + 0.4 ? 0.2 : t < T_GATHER ? 0.85 : 2.2;
          fluid.step(t, dt, sourceUniforms(t));
          glitter.step(t, dt, { uSeed: seedPos(t), uClus: pClus, uBirth: pBirth });
          snow.step(t, dt);
          world.step(t, dt);
          stepShards(t, dt);
        },
        camera(t) {
          const ph = (t / DURATION) * TAU;
          const a = 0.02 + 0.17 * Math.sin(ph - 0.7);
          const lean = FX.smoothstep(0.0, 1.45, t) * (1 - FX.smoothstep(T_BURST, T_BURST + 1.6, t));
          const R = 8.05 - 0.55 * Math.sin(ph - 1.5) - 1.15 * lean;
          const lift = FX.smoothstep(1.45, 2.4, t) * (1 - FX.smoothstep(8.2, 11.2, t));
          const pose = {
            eye: [Math.sin(a) * R, 1.34 + 0.07 * Math.sin(ph) - 0.1 * lean, Math.cos(a) * R],
            target: [0, 1.06 + 0.1 * lift, 0],
            fov: 38,
          };
          const kick = (t0, k, decay) => (t > t0 ? k * FX.smoothstep(0, 0.1, t - t0) * Math.exp(-(t - t0) * decay) : 0);
          let amp = kick(T_BURST, 0.16, 3.6) + kick(T_HEART, 0.045, 3.6);
          for (const s of SECOND) amp += kick(s.t, 0.012, 5);
          for (const s of SURGES) amp += kick(s[8], 0.014, 5);
          if (t < T_HEART) amp += 0.005 * FX.smoothstep(T_SHATTER - 1.2, T_SHATTER, t);
          if (amp > 1e-5) {
            const dx = FX.noise1(t * 11.0, 4) * amp * 0.6, dy = FX.noise1(t * 11.0, 9) * amp * 0.6;
            pose.target = [pose.target[0] + Math.cos(a) * dx, pose.target[1] + dy, pose.target[2] - Math.sin(a) * dx];
          }
          return pose;
        },
        render(f) {
          const t = f.time;
          const core = coreLight(t);
          setClusters(t);
          const uPhaseT = (t / DURATION) * TAU;

          const sx = f.frameTime * 20 + 1e-4;
          if (skyTime !== sx) {
            if (skyTime === null) for (const b of skyBake) b.k = -1e9;
            skyTime = sx;
            const k = Math.floor(sx);
            const slot = (at) => {
              let b = skyBake.find((c) => c.k === at);
              if (!b) {
                b = skyBake.find((c) => c.k < k || c.k > k + 2);
                b.k = at;
                b.done = 0;
              }
              return b;
            };
            const bake = (b, upto) => {
              if (b.done >= upto) return b;
              const skyT = (b.k % (DURATION * 20)) / 20, uSkyPhase = (skyT / DURATION) * TAU;
              if (b.done === 0) {
                G.pass(auroraProg, b.aurora, { uViewport: [b.aurora.w, b.aurora.h], uPhaseT: uSkyPhase });
                b.done = 1;
              }
              if (b.done >= upto) return b;
              const skyCore = coreLight(skyT).c, half = b.env.w / 2;
              world.time = skyT;
              world.look.ambSky = v3.add(AMB_NIGHT, ambAt(skyT));
              gl.enable(gl.SCISSOR_TEST);
              for (; b.done < upto; b.done++) {
                gl.scissor((b.done - 1) * half, 0, half, b.env.h);
                G.pass(envProg, b.env, {
                  ...world.uniforms(), uViewport: [b.env.w, b.env.h], uPhaseT: uSkyPhase, uAurora: b.aurora.tex, uMoonDir: MOON, uMoonCol: MOON_COL, uCoreCol: skyCore,
                  uGroundGlow: [0.02 + skyCore[0] * 0.05, 0.05 + skyCore[1] * 0.09, 0.07 + skyCore[2] * 0.12],
                });
              }
              gl.disable(gl.SCISSOR_TEST);
              return b;
            };
            world._ensureSky();
            const a = bake(slot(k), 3), b = bake(slot(k + 1), 3);
            bake(slot(k + 2), Math.min(3, 1 + Math.floor((sx - k) * 3)));
            const uMix = Math.min(1, Math.max(0, sx - k));
            G.pass(skyMix, auroraMap, { uViewport: [auroraMap.w, auroraMap.h], uA: a.aurora.tex, uB: b.aurora.tex, uMix });
            G.pass(skyMix, envMap, { uViewport: [envMap.w, envMap.h], uA: a.env.tex, uB: b.env.tex, uMix });
            G.generateMipmap(envMap.tex);
          }

          fillShards(t, f.time - f.frameTime);
          fillOrbit(t);
          fillRubble(t);
          fillSeed(t, f.camera.eye, f.slice || 0);

          const g = seedGrow(t);
          const haloK = t < T_BURST || t >= T_GATHER
            ? (0.0009 * FX.smoothstep(0, 0.25, g) + (t < T_BURST - 0.1 || t >= T_GATHER ? 0.0042 * gathered(t) : 0) + 0.0008 * sq(FX.smoothstep(0.35, 1.0, g)))
              * (t < T_BURST ? 1 - 0.86 * FX.smoothstep(T_BURST - 0.2, T_BURST - 0.08, t) : 1)
            : (0.0017 * Math.exp(-(t - T_BURST) * 7.0) + 0.0011 * Math.exp(-(t - T_BURST) * 2.0)) * FX.lerp(0.34, 1, FX.smoothstep(0.06, 0.24, t - T_BURST)) + 0.0005 * (1 - FX.smoothstep(T_HEART - 0.1, T_HEART + 0.4, t)) + 0.0028 * shatterFlash(t);
          const haloTight = 1.6 + (t >= T_BURST ? 2.2 * Math.exp(-(t - T_BURST) * 5.0) : 0);
          const nPuff = gatherPuffs(t, f.camera.eye);
          buildArcs(t);

          const rw = Math.max(1, Math.ceil(f.width * 0.5)), rh = Math.max(1, Math.ceil(f.height * 0.5));
          if (!refl || refl.w !== rw || refl.h !== rh) {
            if (refl) G.destroyTarget(refl);
            refl = G.target(rw, rh, ['rgba16f'], { depth: true });
          }
          if (!flatDepth) flatDepth = G.target(4, 4, ['rgba8'], { depth: true });
          G.clear(flatDepth, [0, 0, 0, 0], 1.0);
          G.clear(refl, [0, 0, 0, 0], 1.0);
          drawSolids({ scene: refl, camera: f.camera, width: rw, height: rh }, t, true, { cull: false }, f.camera.eye, null);
          const puffU = { uMoonDir: MOON, uMoonCol: MOON_COL, uCorePos: core.p, uCoreCol: core.c, uClus, uClusCol };
          const sparkU = { uSeed: seedPos(t), uCorePos: core.p, uCoreCol: core.c, uImage: 1 };
          {
            const vp = Float32Array.from(f.camera.viewProj);
            for (let i = 4; i < 8; i++) vp[i] = -vp[i];
            const camera = { uniforms: (w, h) => ({ uViewProj: vp, uInvViewProj: f.camera.invViewProj, uCamPos: f.camera.eye, uViewport: [w, h] }),
              pixelScale: f.camera.pixelScale * (rh / f.height), right: f.camera.right, upVec: f.camera.upVec };
            const image = { transparent: () => refl, camera, width: rw, height: rh, depth: flatDepth.depth, time: t };
            drawPuffs(image, nPuff, puffU);
            gl.colorMask(true, true, true, false);
            glitter.draw(image, sparkU);
            arcs.draw(image, { haloGain: 0.1, soft: 0.05 });
            const seen = t < T_BURST || t >= T_GATHER ? 1 : Math.exp(-(t - T_BURST) * 40.0);
            if (haloK > 1e-5 && seen > 0.02) G.pass(haloProg, refl, { ...f.camera.uniforms(rw, rh), uSceneDepth: flatDepth.depth, uPos: [core.p[0], -core.p[1], core.p[2]], uColor: v3.scale(core.c, haloK * (t < T_BURST || t >= T_GATHER ? 1.1 : 0.7) * seen), uFront: 0, uTall: t < T_BURST || t >= T_GATHER ? 5 : 1, uTight: t < T_BURST || t >= T_GATHER ? 4.5 : haloTight }, { blend: 'add' });
            gl.colorMask(true, true, true, true);
          }

          {
            const tau = t - T_BURST;
            uBreach.set([tau >= 0 ? FX.lerp(0.3, 1, FX.smoothstep(0, 0.07, tau)) : 0, t < T_BURST ? 1 : 1 - FX.smoothstep(10.2, 11.75, t), tau, t < T_BURST ? FX.smoothstep(0.2, T_BURST - 0.05, t) : 0]);
            uSpireA.fill(0);
            uSpireB.fill(0);
            spires.forEach(({ c, tip }, i) => {
              const on = FX.smoothstep(c.birth, c.birth + 0.25, t) * (t < c.shatter ? 1 : 0);
              uSpireA.set([c.base[0], c.base[1], c.base[2], c.radius * 1.05], i * 4);
              uSpireB.set([tip[0], tip[1], tip[2], on], i * 4);
            });
            const marks = [];
            for (const s of shards) {
              if (!s.from || !s.big || s.kind === 'chunk' && s.rooted) continue;
              const L = Math.hypot(s.p[0] - s.from[0], s.p[2] - s.from[1]);
              if (L > 0.3) marks.push([L, s.from[0], s.from[1], s.p[0], s.p[2]]);
            }
            marks.sort((a, b) => b[0] - a[0]);
            uScratch.fill(0);
            marks.slice(0, 16).forEach((m, i) => uScratch.set(m.slice(1), i * 4));
          }

          vol.medium.uGlowPos = [0, 0.35, 0];
          vol.medium.uGlowCol = [core.c[0] * 0.075 + 0.001, core.c[1] * 0.075 + 0.004, core.c[2] * 0.075 + 0.007];
          fluid.ensurePrepared({ sunDir: v3.norm(vol.params.sunDir), medium: vol.medium });
          const lit = {
            ...fluid.uniforms(), ...vol.medium,
            uTime: t, uPhaseT, uAurora: auroraMap.tex, uMoonDir: MOON, uMoonCol: MOON_COL,
            uFrost: frostTex, uCrack: crackTex, uImpact: impactTex, uRefl: refl.tex,
            uPixAng: 1 / f.camera.pixelScale, uDissolve: dissolve(t),
            uScar: t < T_BURST ? 1 : 1 - FX.smoothstep(10.2, 11.75, t),
            uAO: 1 - 0.62 * FX.smoothstep(T_SHATTER + 0.3, T_HEART + 0.4, t),
            uCharge: t < T_BURST ? FX.smoothstep(0.2, T_BURST, t) : Math.exp(-(t - T_BURST) * 7.0),
            uNova: t < T_BURST ? 0.25 : 1.0,
            uCreak: FX.smoothstep(T_SHATTER - 1.2, T_SHATTER - 0.05, t) * (1 - FX.smoothstep(T_HEART, T_HEART + 0.6, t)),
            uPowder: [FX.smoothstep(T_BURST + 0.4, T_BURST + 1.6, t), FX.smoothstep(T_SHATTER + 0.5, T_HEART + 1.2, t)],
            uMistOn: t > 0.2 ? 1 : 0, uCorePos: core.p, uCoreCol: core.c, uClus, uClusCol,
            uBreach, uSpireA, uSpireB, uScratch, uDebris, uFeet, uFall,
          };

          world.time = t;
          const aur = ambAt(t);
          world.look.ambSky = v3.add(AMB_NIGHT, aur);
          world.look.ambGround = v3.add([0.014, 0.024, 0.04], v3.scale(aur, 0.45));
          snow.draw = drawFlakes;
          G.use(hearth, { uFogCol: v3.add([0.016, 0.03, 0.046], v3.scale(aur, 0.56)) });
          if (world.terrain) world.terrain.uniforms.uAurFill = v3.scale(aur, 0.3);
          lightWorld(t, core);
          blowVegetation(t);
          world._ensureSky();
          world.drawShadows(f);
          if (!reflW || reflW.w !== rw || reflW.h !== rh) {
            if (reflW) { G.destroyTarget(reflW); G.destroyTarget(dummy); }
            reflW = G.target(rw, rh, ['rgba16f'], { depth: true, filter: 'mipmap' });
            dummy = G.target(rw, rh, ['rgba16f']);
          }
          mirror.set({ eye: [f.camera.eye[0], -f.camera.eye[1], f.camera.eye[2]], target: [f.camera.target[0], -f.camera.target[1], f.camera.target[2]], fov: f.camera.fov });
          mirror.update(rw, rh);
          G.pass(skyProg, reflW, { ...mirror.uniforms(rw, rh), ...world.uniforms(), uAurora: auroraMap.tex }, { depthTest: true, depthWrite: true, depthFunc: 'always' });
          clipUnderIce(mirror);
          for (const it of world.items) it.draw(world, { scene: reflW, hdr: dummy, depth: f.depth, camera: mirror, width: rw, height: rh, time: t });
          G.generateMipmap(reflW.colors[0]);
          f.environment(skyProg, { ...world.uniforms(), uAurora: auroraMap.tex });
          const scour = FX.smoothstep(T_BURST, T_BURST + 0.45, t) * (1 - FX.smoothstep(10.2, 11.75, t));
          f.environment(iceProg, { ...world.uniforms(), ...lit, uReflW: reflW.colors[0], uRocks, uScourAmt: scour,
            uSquall: [t >= SQUALL.t0 ? squallX(t) : 100, t >= 10.4 ? FX.smoothstep(10.4, 11.4, t) : t < 1.45 ? 1 - FX.smoothstep(0.1, 1.4, t) : 0],
            uAmbLake: v3.scale(v3.add(AMB_NIGHT, ambAt(t)), 0.22), uAurFill: v3.scale(ambAt(t), 0.3) });
          world.drawItems(f);

          const bw = Math.max(1, Math.ceil(f.width * 0.5)), bh = Math.max(1, Math.ceil(f.height * 0.5));
          if (!behind || behind.w !== bw || behind.h !== bh) {
            if (behind) G.destroyTarget(behind);
            behind = G.target(bw, bh, ['rgba16f'], { filter: 'mipmap' });
          }
          G.pass(copyProg, behind, { uViewport: [bw, bh], uTex: f.hdr.colors[0] });
          G.generateMipmap(behind.colors[0]);

          drawSolids(f, t, false, {}, f.camera.eye, behind);

          f.volume(vol);
          f.overlay(hearth, { uPhaseT, uChimney: CHIMNEY, uWin: CAB_WIN }, 'premult');
          drawPuffs(f, nPuff, puffU);

          arcs.draw(f, { haloGain: 0.1, soft: 0.05 });
          snow.draw(f, { uCorePos: core.p, uCoreCol: core.c });
          glitter.draw(f, { uSeed: seedPos(t), uImage: 0 });

          if (haloK > 1e-5) {
            if (t < T_BURST || t >= T_GATHER) {
              for (const [ox, oy, oz, w] of [[0.035, 0.018, -0.01, 0.5], [-0.04, -0.022, 0.025, 0.3], [0.006, 0.05, 0.02, 0.2]])
                f.overlay(haloProg, { uPos: [core.p[0] + ox, core.p[1] + oy, core.p[2] + oz], uColor: v3.scale(core.c, haloK * w), uFront: 0.22, uTight: 4.5, uTall: 1 }, 'add');
            } else f.overlay(haloProg, { uPos: core.p, uColor: v3.scale(core.c, haloK), uFront: 0, uTight: haloTight, uTall: 1 }, 'add');
          }

          shimmer(f, t);
        },
        motion(t) {
          const w = FX.smoothstep(T_BURST - 0.06, T_BURST, t) * (1 - FX.smoothstep(T_BURST + 0.24, T_BURST + 0.45, t));
          if (w > 0.001) return { samples: 24, shutter: 0.5 - 0.41 * w };
          const s = FX.smoothstep(T_SHATTER - 0.05, T_SHATTER + 0.1, t) * (1 - FX.smoothstep(T_HEART + 0.8, T_HEART + 1.2, t));
          return s > 0.001 ? { samples: 24, shutter: 0.5 - 0.22 * s } : null;
        },
        look(t) {
          const u = t - T_BURST;
          const sf = shatterFlash(t);
          const g = seedGrow(t);
          return {
            exposure: 1.18 * (1 - 0.05 * sf),
            tonemap: 'film',
            bloom: 0.055 + (u > 0 ? 0.07 * Math.exp(-u * 11) + 0.012 * Math.exp(-u * 2.4) : 0) + 0.015 * sf,
            streak: 0.012 + (u > 0 ? 0.045 * Math.exp(-u * 11) : 0) + 0.018 * sf + 0.018 * FX.smoothstep(0.35, 1.0, g),
            streakThreshold: 2.6,
            streakTint: [0.4, 0.7, 1.0],
            flash: [0, 0, 0],
            saturation: 1.0,
            contrast: 1.0,
            lift: [0.0032, 0.0036, 0.0058],
            vignette: 0.38,
            aberration: 0.0007,
          };
        },
      };
    },
  });
})();
