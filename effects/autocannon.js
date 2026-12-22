(() => {
  'use strict';
  const FX = window.FX;
  const { v3, clamp, lerp, smoothstep, sat } = FX;
  const TAU = Math.PI * 2;
  const FLASH_T = 0.07;
  const FLASH_VIS = 0.052;
  const DUR = 12;
  const PAD_TOP = 0.12;
  const PIVOT_H = 1.27;
  const BORE_DY = 0.11;
  const boreY = (b) => PIVOT_H + (b ? -BORE_DY : BORE_DY);
  const MUZZLE_Z = -2.46;
  const SHELL_V = 130;
  const TAIL = 1.7;
  const T_A = 0.9, T_B = 3.3, T_W = 5.7, T_C = 8.9, T_D = 10.1;
  const STEP_S = 0.115, STEP_W = 0.098, N_WALK = 24;
  const SUN = [-0.7, 0.18, 0.69];
  const mod = (a, n) => ((a % n) + n) % n;
  const age = (t, t0) => mod(t - t0, DUR);
  const easeIO = (x) => { x = sat(x); return x * x * x * (x * (x * 6 - 15) + 10); };

  const mul = (a, b) => {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  };
  const Tm = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
  const RY = (a) => new Float32Array([Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1]);
  const RX = (a) => new Float32Array([1, 0, 0, 0, 0, Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1]);
  const xform = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
  const xdir = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2], m[1] * p[0] + m[5] * p[1] + m[9] * p[2], m[2] * p[0] + m[6] * p[1] + m[10] * p[2]];

  const hash2 = (x, y, s) => {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2246822519)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const vn = (x, y, s) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy);
    return lerp(lerp(hash2(ix, iy, s), hash2(ix + 1, iy, s), u), lerp(hash2(ix, iy + 1, s), hash2(ix + 1, iy + 1, s), u), w);
  };
  const blockLayer = (x, y, w, h, s) => {
    const row = Math.floor(y / h);
    const xx = x / w + hash2(row, 3, s) * 7;
    const col = Math.floor(xx);
    const fx = xx - col, fy = y / h - row;
    const d = hash2(col, row, s + 1) - 0.5 + (hash2(col, row, s + 2) - 0.5) * (fx - 0.5) * 1.1 + (hash2(col, row, s + 3) - 0.5) * (fy - 0.5) * 0.9;
    const ex = Math.min(fx, 1 - fx) * w, ey = Math.min(fy, 1 - fy) * h;
    const joint = smoothstep(0.0, 0.13, Math.min(ex, ey));
    return { d, joint };
  };
  const BEDS = [
    [0.45, 0.02, 1, 0.42], [0.72, 0.3, 0, 0.12], [1.9, 0.06, 1, 0.72], [2.12, 0.32, 0, 0.22],
    [3.18, 0.1, 1, 0.55], [3.42, 0.3, 0, 0.06], [5.05, -0.02, 1, 0.86], [5.27, 0.28, 0, 0.18],
    [6.55, 0.04, 1, 0.34], [6.82, 0.38, 0, 0.14], [8.8, -0.3, 1, 0.64], [9.25, 0.25, 0, 0.2],
    [11.4, -0.1, 1, 0.92], [11.85, 0.3, 0, 0.3], [15.2, -0.15, 1, 0.48], [15.75, 0.55, 0, 0.1],
    [19.6, -0.4, 1, 0.76], [20.3, 0.5, 0, 0.26], [25.0, -0.3, 1, 0.4], [25.9, 0.65, 0, 0.1],
    [32.0, -0.3, 1, 0.84], [33.1, 0.7, 0, 0.2], [90.0, -0.5, 1, 0.6],
  ];
  const sq = (x) => x * x;
  const columnAt = (u, i, w, s) => {
    const g = u / w + hash2(i, 2, s) * 7;
    let c = Math.floor(g);
    const edge = (k) => k + (hash2(k, i, s + 1) - 0.5) * 0.7;
    if (g < edge(c)) c--; else if (g >= edge(c + 1)) c++;
    const a = edge(c), b = edge(c + 1);
    return { c, e: Math.min(g - a, b - g) * w, f: (g - a) / (b - a) };
  };
  const spallAt = (u, h, s, k) => {
    const cw = 1.7 * k, ch = 1.15 * k, ci = Math.floor(u / cw), cj = Math.floor(h / ch);
    let best = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const a = ci + di, b = cj + dj;
      if (hash2(a, b, s) < 0.8) continue;
      const px = u - (a + hash2(a, b, s + 1)) * cw, py = h - (b + hash2(a, b, s + 2)) * ch;
      const turn = hash2(a, b, s + 3) * TAU, r0 = (0.2 + 0.34 * hash2(a, b, s + 4)) * k;
      if (Math.abs(px) > r0 * 3 || Math.abs(py) > r0 * 3) continue;
      let d = -1e9;
      for (let j = 0; j < 5; j++) {
        const an = turn + j * 1.2566 + (hash2(a, b, s + 10 + j) - 0.5) * 0.7;
        d = Math.max(d, px * Math.cos(an) + py * Math.sin(an) * 1.3 - r0 * (0.65 + 0.7 * hash2(a, b, s + 20 + j)));
      }
      d += (vn(u * 6 / k, h * 6 / k, s + 30) - 0.5) * 0.09 * k;
      if (d < 0.04 * k) best = Math.max(best, smoothstep(0.035 * k, -0.02 * k, d) * (0.6 + 0.4 * hash2(a, b, s + 5)));
    }
    return best;
  };
  const strata = (u, y, seed, k, out) => {
    const h = y + (vn(u * 0.21 / k, y * 0.9, seed + 90) - 0.5) * 0.44 + (vn(u * 1.3 / k, y * 0.8, seed + 89) - 0.5) * 0.12
      + (vn(u * 0.07 / k, y * 0.26, seed + 88) - 0.5) * 1.6 * smoothstep(0.5, 3.0, y);
    let i = 0;
    while (i < BEDS.length - 1 && h >= BEDS[i][0]) i++;
    const [top, setb, massive, tone] = BEDS[i];
    const foot = i ? BEDS[i - 1][0] : -3;
    const th = top - foot, dTop = top - h, dBot = h - foot;
    const j = massive ? i : Math.min(i + 1, BEDS.length - 1);
    const near_ = k < 1.1;
    const col = columnAt(u + (vn(h * (near_ ? 0.6 : 1.7) / k, u * 0.37 / k, seed + 83) - 0.5) * (near_ ? 0.42 : 0.9) * k, j, (1.05 + hash2(j, 1, seed + 33) * 2.1) * k, seed + 34);
    let off = (hash2(col.c, j, seed + 35) - 0.5) * 0.56 * k + (hash2(col.c, j, seed + 36) - 0.5) * 0.34 * k * (col.f - 0.5);
    let fresh = 0;
    if (massive) {
      const rel = dBot / th;
      off += (hash2(col.c, j, seed + 37) - 0.5) * 0.3 * k * (rel - 0.5);
      if (th > 0.9 && hash2(col.c, j, seed + 38) > 0.4) {
        const cut = 0.32 + 0.36 * hash2(col.c, j, seed + 39);
        off -= Math.max(0, 1 - Math.abs(rel - cut) * th / (0.09 * k)) * 0.13 * k;
        if (rel > cut) off += (hash2(col.c, j, seed + 40) - 0.6) * 0.18 * k;
      }
      const open = (hash2(col.c, j, seed + 41) < 0.8 ? 1 : 0.3) * (near_ ? lerp(0.25, 1.15, smoothstep(0.3, 0.65, vn(col.c * 3.71 + 0.5, h * 1.9, seed + 97))) : 1);
      off -= Math.pow(Math.max(0, 1 - col.e / (0.13 * k)), 1.4) * 0.26 * k * open;
      off -= 0.09 * k * sq(1 - smoothstep(0, 0.24 * k, Math.min(col.e, dTop, dBot)));
      off -= 0.13 * k * sq(1 - smoothstep(0, 0.22 * k, dTop));
      fresh = spallAt(u, h, seed + 120, k) * smoothstep(0, 0.12, Math.min(dTop, dBot));
      off -= fresh * 0.21 * k;
      const rid = 1 - Math.abs(vn(u * 2.3 / k, h * 3.1 / k, seed + 93) * 2 - 1);
      off -= smoothstep(0.82, 1.0, rid) * 0.07 * k;
    } else {
      off = off * 0.5 + (vn(u * 1.4 / k, h * 6, seed + 91) - 0.5) * 0.17 * k + (vn(u * 4.6 / k, h * 9, seed + 92) - 0.5) * 0.045;
    }
    const gn = vn(u * 0.4 / k + (vn(y * 0.33, u * 0.11, seed + 87) - 0.5) * 0.9, y * 0.055, seed + 86);
    const gully = smoothstep(0.84, 0.99, 1 - Math.abs(gn * 2 - 1));
    off -= gully * (0.55 + 0.8 * vn(y * 0.6, u * 0.2, seed + 85)) * k * smoothstep(0.7, 2.4, y);
    off += (vn(u * 3.1 / k, y * 3.1 / k, seed + 61) - 0.5) * 0.14 * k + (vn(u * 6.5, y * 6.5, seed + 62) - 0.5) * 0.045;
    if (k < 1.5) off += (vn(u * 17, y * 17, seed + 63) - 0.5) * 0.018;
    if (out) {
      out[0] = massive ? 0.06 + tone * 0.94 : -(0.06 + tone * 0.94);
      out[1] = fresh;
      out[2] = Math.max(0, massive ? dTop : dTop + 0.3);
    }
    const seam = setb > 0.15 ? 0.3 + 1.4 * vn(u * 0.31 / k, i * 1.37, seed + 84) : 1;
    return off - setb * seam * (k > 1.5 ? 1.6 : 1);
  };
  const faceZ = (x, y, out) => {
    const wx = x + (vn(x * 0.45, y * 0.45, 11) - 0.5) * 0.9 + (vn(x * 1.7, y * 1.7, 12) - 0.5) * 0.24;
    const wy = y + x * 0.028 + (vn(x * 0.33, y * 0.6, 13) - 0.5) * 0.45;
    let z = -25.3;
    z += (vn(x * 0.17, y * 0.05, 21) - 0.5) * 3.4 + (vn(x * 0.43, y * 0.12, 22) - 0.5) * 1.1;
    const cleft = 1 - Math.abs(vn(x * 0.31 + 4, y * 0.07, 23) * 2 - 1);
    z -= smoothstep(0.82, 1.0, cleft) * 1.3 * smoothstep(0.7, 1.7, Math.hypot(x + 3.6, (y - 3.8) * 0.6));
    z += strata(wx, wy, 0, 1, out);
    z += smoothstep(1.4, -0.5, y) * (0.55 + 0.6 * (vn(x * 0.6, 3, 63) - 0.5));
    const g = wx / 1.9 + 0.3, gi = Math.floor(g);
    const cap = lerp(hash2(gi, 5, 73), hash2(gi + 1, 5, 73), smoothstep(0.66, 1.0, g - gi));
    const top = 7.55 + (vn(x * 0.23, 1, 71) - 0.5) * 2.8 + (vn(x * 0.9, 2, 72) - 0.5) * 0.5 + (cap - 0.5) * 0.7;
    const over = Math.max(0, y - top);
    if (over > 0) {
      const n = Math.floor(over / 0.55), o = (n + smoothstep(0.3, 1, over / 0.55 - n)) * 0.55;
      z -= o * o * 0.6 + o * 0.8 + over * 0.15;
    }
    const side = Math.max(0, Math.abs(x + 3.5) - 9.5);
    z -= side * side * 0.11 + side * 0.25;
    return z;
  };

  const PLATES = [
    { c: [-6.0, 1.48, -15.6], w: 0.74, h: 0.52, shape: 0 },
    { c: [-3.65, 1.42, -15.6], w: 0.6, h: 0.6, shape: 1 },
    { c: [-1.45, 1.58, -15.6], w: 0.5, h: 0.5, shape: 2 },
  ];
  const RAIL_Y = 2.72, RAIL_Z = -15.6;

  const walkLine = (u) => [lerp(-7.6, 0.4, u), 3.75 + Math.sin(u * 4.6) * 0.75 + u * 0.7];

  const SHOTS = [];
  {
    const rnd = FX.rng(8117);
    let n = 0;
    const burst = (t0, count, step, kind, pick) => {
      for (let i = 0; i < count; i++) {
        const target = pick(i / (count - 1), rnd);
        SHOTS.push({ t: t0 + i * step, barrel: n++ & 1, kind, target, seed: rnd(), i, n: count });
      }
    };
    const onPlate = (k) => (u, r) => {
      const p = PLATES[k];
      return { plate: k, lu: (r() - 0.5) * p.w * 1.35, lv: (r() - 0.5) * p.h * 1.3 };
    };
    burst(T_A, 8, STEP_S, 'steel', onPlate(0));
    burst(T_B, 8, STEP_S, 'steel', onPlate(1));
    burst(T_W, N_WALK, STEP_W, 'rock', (u, r) => {
      const [lx, ly] = walkLine(u);
      const x = lx + (r() - 0.5) * 0.45, y = ly + (r() - 0.5) * 1.15;
      return { pos: [x, y, faceZ(x, y) + 0.02] };
    });
    burst(T_C, 4, 0.12, 'steel', onPlate(2));
    burst(T_D, 4, STEP_S, 'steel', onPlate(1));
    SHOTS.slice(-4).forEach((s, i) => {
      s.late = true;
      const [u, v] = [[-0.5, 0.36], [-0.2, 0.14], [0.12, -0.16], [0.44, -0.4]][i];
      s.target.lu = u * PLATES[1].w; s.target.lv = v * PLATES[1].h;
    });
    SHOTS.filter((s) => s.target.plate === 0)[4].target.lv = -0.04 * PLATES[0].h;
    SHOTS.filter((s) => s.target.plate === 2).forEach((s, i) => {
      const [u, v] = [[-0.5, -0.42], [-0.2, -0.16], [0.2, 0.36], [0.52, 0.5]][i];
      s.target.lu = u * PLATES[2].w; s.target.lv = v * PLATES[2].h;
    });
  }
  const BURSTS = [];
  for (const s of SHOTS) {
    if (s.i === 0) BURSTS.push({ t0: s.t, t1: s.t, kind: s.kind });
    BURSTS[BURSTS.length - 1].t1 = s.t;
  }
  const hitPoint = (tg) => {
    if (tg.pos) return tg.pos;
    const p = PLATES[tg.plate];
    return [p.c[0] + tg.lu, p.c[1] + tg.lv, p.c[2] + 0.055];
  };
  const faceNormal = (x, y) => {
    const e = 0.14;
    const dx = (faceZ(x + e, y) - faceZ(x - e, y)) / (2 * e), dy = (faceZ(x, y + e) - faceZ(x, y - e)) / (2 * e);
    const n = v3.norm([-dx, -dy, 1]);
    return v3.norm([n[0] * 0.6, n[1] * 0.6, n[2] * 0.6 + 0.4]);
  };

  const aimAt = (q) => {
    const d = [q[0], q[1] - (PAD_TOP + PIVOT_H), q[2]];
    return [Math.atan2(-d[0], -d[2]), Math.atan2(d[1], Math.hypot(d[0], d[2]))];
  };
  const REST = aimAt([6.0, 2.5, -16]);
  const A0 = aimAt(PLATES[0].c), A1 = aimAt(PLATES[1].c), A2 = aimAt(PLATES[2].c);
  const rockShots = SHOTS.filter((s) => s.kind === 'rock');
  const walkAim = (v) => { const [x, y] = walkLine(v); return aimAt([x, y, -25]); };
  const W0 = walkAim(0), W1 = walkAim(1);
  const WALK_END = T_W + (N_WALK - 1) * STEP_W;
  const KEYS = [[0, REST], [0.12, REST], [0.76, A0], [1.95, A0], [2.9, A1], [4.35, A1], [5.45, W0], [T_W, W0], [WALK_END, W1], [8.1, W1], [8.72, A2], [9.45, A2], [10.0, A1], [10.6, A1], [11.6, REST], [12, REST]];
  const aim = (t) => {
    t = mod(t, DUR);
    if (t >= T_W && t <= WALK_END) {
      const k = clamp((t - T_W) / STEP_W, 0, rockShots.length - 1);
      const i = Math.min(Math.floor(k), rockShots.length - 2);
      const u = i / (N_WALK - 1), u2 = (i + 1) / (N_WALK - 1), f = k - i;
      const a = walkAim(u), b = walkAim(u2);
      return [lerp(a[0], b[0], f), lerp(a[1], b[1], f)];
    }
    let i = 0;
    while (i < KEYS.length - 2 && KEYS[i + 1][0] <= t) i++;
    const [ta, a] = KEYS[i], [tb, b] = KEYS[i + 1];
    const f = easeIO((t - ta) / (tb - ta));
    return [lerp(a[0], b[0], f), lerp(a[1], b[1], f)];
  };
  const recoil = (t, barrel) => {
    let r = 0;
    for (const s of SHOTS) {
      if (s.barrel !== barrel) continue;
      const a = age(t, s.t);
      if (a < 0.4) r = Math.max(r, a < 0.022 ? a / 0.022 : Math.exp(-(a - 0.022) * 13));
    }
    return r * 0.17;
  };
  const kick = (t) => {
    let k = 0;
    for (const s of SHOTS) {
      const a = age(t, s.t);
      if (a < 0.5) k += Math.exp(-a * 14) * Math.sin(a * 46);
    }
    return k;
  };
  const pose = (t) => {
    const [yaw0, pit0] = aim(t);
    let hunt = 0;
    for (const ts of [0.76, 2.9, 5.45, 8.72, 10.0, 11.6]) {
      const a = age(t, ts);
      if (a < 1.2) hunt += Math.exp(-a * 6) * Math.sin(a * 24) * 0.008;
    }
    const k = kick(t);
    const yaw = yaw0 + hunt + k * 0.0022;
    const pitch = pit0 + hunt * 0.5 + k * 0.02;
    const base = Tm(0, PAD_TOP, 0);
    const Y = mul(base, RY(yaw));
    const rl = recoil(t, 0), rr = recoil(t, 1);
    const C = mul(mul(Tm(0, PIVOT_H, 0), mul(RX(pitch), Tm(0, -PIVOT_H, 0))), Tm(0, 0, 0.25 * (rl + rr)));
    const P = mul(Y, C);
    return { yaw, pitch, base, Y, C, P, B0: mul(P, Tm(0, 0, rl)), B1: mul(P, Tm(0, 0, rr)) };
  };
  const muzzleOf = (q, barrel) => xform(barrel ? q.B1 : q.B0, [0, boreY(barrel), MUZZLE_Z]);

  for (const s of SHOTS) {
    const q = pose(s.t);
    s.muzzle = xform(q.P, [0, boreY(s.barrel), MUZZLE_Z]);
    s.hit = hitPoint(s.target);
    const d = v3.sub(s.hit, s.muzzle);
    s.dist = v3.len(d);
    s.dir = v3.scale(d, 1 / s.dist);
    s.th = mod(s.t + s.dist / SHELL_V, DUR);
    s.pose = q;
    s.nrm = s.kind === 'rock' ? faceNormal(s.hit[0], s.hit[1]) : [0, 0, 1];
  }
  const RZ = (a) => new Float32Array([Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const plateShots = SHOTS.filter((s) => s.kind === 'steel');
  const plateSwing = (t, k) => {
    const p = PLATES[k];
    let a = 0, tw = 0, roll = 0, jolt = 0;
    for (const s of plateShots) {
      if (s.target.plate !== k) continue;
      const u = age(t, s.th);
      const env = Math.exp(-u / 2.6) * (1 - smoothstep(8, 11, u));
      const lever = s.target.lu / p.w;
      a += Math.sin(u * 3.4) * env * 0.3;
      tw += Math.sin(u * 4.2) * env * 0.55 * lever;
      roll -= Math.sin(u * 5.3) * env * 0.1 * lever;
      if (u < 0.2) jolt += Math.sin(u * TAU * 8) * Math.exp(-u * 11);
    }
    a = 0.68 * Math.tanh(a / 0.68); tw = 0.8 * Math.tanh(tw / 0.8); roll = 0.17 * Math.tanh(roll / 0.17);
    const R = mul(RY(tw + jolt * 0.11 * (k - 1)), mul(RZ(roll + jolt * 0.03), RX(a + jolt * 0.11)));
    return mul(Tm(p.c[0], RAIL_Y, p.c[2] - jolt * 0.12), mul(R, Tm(-p.c[0], -RAIL_Y, -p.c[2])));
  };
  {
    const moved = plateShots.map((s) => {
      const m = plateSwing(s.th, s.target.plate);
      return { hit: xform(m, s.hit), nrm: v3.norm(xdir(m, [0, 0, 1])) };
    });
    plateShots.forEach((s, i) => {
      s.hit = moved[i].hit; s.nrm = moved[i].nrm;
      const d = v3.sub(s.hit, s.muzzle);
      s.dist = v3.len(d);
      s.dir = v3.scale(d, 1 / s.dist);
    });
  }
  {
    const r = FX.rng(3319);
    for (const s of SHOTS) {
      s.splat = [0.65 + r() * 0.9, r() * TAU, 0.65 + r() * 0.35];
      s.tracer = true;
    }
  }

  const M_PAINT = 0, M_GUN = 1, M_BOLT = 2, M_RUBBER = 3, M_GLASS = 4, M_BRASS = 5, M_CONCRETE = 6, M_HAZARD = 7, M_PLATE = 8, M_RUST = 9, M_LED = 10, M_DARK = 11, M_HOLE = 12;

  class Builder {
    constructor() { this.v = []; this.part = 0; }
    vert(p, n, m, edge = 0, aux = 0) { this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], m, this.part, edge, aux); }
    tri(a, b, c, m) { for (const q of [a, b, c]) this.vert(q[0], q[1], m, q[2] || 0, q[3] || 0); }
    quad(a, b, c, d, m) {
      const fn = v3.cross(v3.sub(b[0], a[0]), v3.sub(d[0], a[0]));
      let ref = v3.add(v3.add(a[1], b[1]), v3.add(c[1], d[1]));
      if (v3.dot(fn, ref) < 0 || (v3.len(fn) < 1e-9 && v3.dot(v3.cross(v3.sub(c[0], b[0]), v3.sub(d[0], b[0])), ref) < 0)) { this.tri(a, c, b, m); this.tri(a, d, c, m); } else { this.tri(a, b, c, m); this.tri(a, c, d, m); }
    }
    box(c, h, ch, m, rot, aux = 0) {
      const A = rot || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      ch = Math.min(ch, h[0] * 0.7, h[1] * 0.7, h[2] * 0.7);
      const P = (l) => [c[0] + A[0][0] * l[0] + A[1][0] * l[1] + A[2][0] * l[2], c[1] + A[0][1] * l[0] + A[1][1] * l[1] + A[2][1] * l[2], c[2] + A[0][2] * l[0] + A[1][2] * l[1] + A[2][2] * l[2]];
      const N = (ax, s) => v3.scale(A[ax], s);
      const pt = (s, ax) => [0, 1, 2].map((i) => s[i] * (i === ax ? h[i] : h[i] - ch));
      const V = (s, ax, e) => [P(pt(s, ax)), N(ax, s[ax]), e, aux];
      for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
        const u = (ax + 1) % 3, w = (ax + 2) % 3;
        const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const s = [0, 0, 0]; s[ax] = sg; s[u] = a; s[w] = b; return V(s, ax, 0); });
        this.quad(q[0], q[1], q[2], q[3], m);
      }
      for (let ax = 0; ax < 3; ax++) {
        const u = (ax + 1) % 3, w = (ax + 2) % 3;
        for (const su of [-1, 1]) for (const sw of [-1, 1]) {
          const s0 = [0, 0, 0], s1 = [0, 0, 0];
          s0[u] = s1[u] = su; s0[w] = s1[w] = sw; s0[ax] = -1; s1[ax] = 1;
          this.quad(V(s0, u, 1), V(s1, u, 1), V(s1, w, 1), V(s0, w, 1), m);
        }
      }
      for (let i = 0; i < 8; i++) {
        const s = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1];
        const a = V(s, 0, 1), b = V(s, 1, 1), d = V(s, 2, 1);
        const fn = v3.cross(v3.sub(b[0], a[0]), v3.sub(d[0], a[0]));
        if (v3.dot(fn, v3.add(a[1], v3.add(b[1], d[1]))) < 0) this.tri(a, d, b, m); else this.tri(a, b, d, m);
      }
    }
    lathe(o, axis, profile, seg, m, opts = {}) {
      const a = v3.norm(axis);
      const t1 = v3.norm(v3.cross(Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], a)), t2 = v3.cross(a, t1);
      const dir = (i) => { const g = (i / seg) * TAU + (opts.phase || 0); return v3.add(v3.scale(t1, Math.cos(g)), v3.scale(t2, Math.sin(g))); };
      for (let k = 0; k + 1 < profile.length; k++) {
        const [r0, s0, x0 = 0] = profile[k], [r1, s1, x1 = 0] = profile[k + 1];
        const dr = r1 - r0, ds = s1 - s0, L = Math.hypot(dr, ds);
        if (L < 1e-5) continue;
        const nr = ds / L, na = -dr / L;
        const edge = L < 0.016 ? 1 : 0;
        const mm = opts.mats ? opts.mats(k) : m;
        for (let i = 0; i < seg; i++) {
          const d0 = dir(i), d1 = dir(i + 1);
          const n0 = opts.flat ? dir(i + 0.5) : d0, n1 = opts.flat ? dir(i + 0.5) : d1;
          const P = (d, r, s) => v3.add(o, v3.add(v3.scale(a, s), v3.scale(d, r)));
          const N = (d) => v3.add(v3.scale(d, nr), v3.scale(a, na));
          const q = [[P(d0, r0, s0), N(n0), edge, x0], [P(d1, r0, s0), N(n1), edge, x0], [P(d1, r1, s1), N(n1), edge, x1], [P(d0, r1, s1), N(n0), edge, x1]];
          if (r0 < 1e-5) this.tri(q[0], q[2], q[3], mm);
          else if (r1 < 1e-5) this.tri(q[0], q[1], q[2], mm);
          else this.quad(q[0], q[1], q[2], q[3], mm);
        }
      }
    }
    cyl(a, b, r, m, seg = 24, ch = 0.012, aux = 0) {
      const d = v3.sub(b, a), L = v3.len(d);
      ch = Math.min(ch, r * 0.4, L * 0.3);
      this.lathe(a, d, [[0, 0, aux], [r - ch, 0, aux], [r, ch, aux], [r, L - ch, aux], [r - ch, L, aux], [0, L, aux]], seg, m);
    }
    prism(o, ax, ay, az, pts, half, ch, m) {
      const n = pts.length;
      const P = (p, z) => [o[0] + ax[0] * p[0] + ay[0] * p[1] + az[0] * z, o[1] + ax[1] * p[0] + ay[1] * p[1] + az[1] * z, o[2] + ax[2] * p[0] + ay[2] * p[1] + az[2] * z];
      const en = (i) => { const a = pts[i], b = pts[(i + 1) % n], d = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(d[0], d[1]); return [d[1] / L, -d[0] / L]; };
      const inner = pts.map((p, i) => {
        const n0 = en((i + n - 1) % n), n1 = en(i), k = ch / (1 + n0[0] * n1[0] + n0[1] * n1[1]);
        return [p[0] - (n0[0] + n1[0]) * k, p[1] - (n0[1] + n1[1]) * k];
      });
      const N2 = (e) => v3.norm(v3.add(v3.scale(ax, e[0]), v3.scale(ay, e[1])));
      for (const s of [-1, 1]) {
        const nz = v3.scale(az, s);
        for (let i = 1; i + 1 < n; i++) {
          const q = [inner[0], inner[i], inner[i + 1]].map((p) => [P(p, s * half), nz, 0, 0]);
          const fn = v3.cross(v3.sub(q[1][0], q[0][0]), v3.sub(q[2][0], q[0][0]));
          if (v3.dot(fn, nz) < 0) this.tri(q[0], q[2], q[1], m); else this.tri(q[0], q[1], q[2], m);
        }
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n, e = N2(en(i));
          this.quad([P(inner[i], s * half), nz, 1], [P(inner[j], s * half), nz, 1], [P(pts[j], s * (half - ch)), e, 1], [P(pts[i], s * (half - ch)), e, 1], m);
        }
      }
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, e = N2(en(i));
        this.quad([P(pts[i], -half + ch), e, 0], [P(pts[j], -half + ch), e, 0], [P(pts[j], half - ch), e, 0], [P(pts[i], half - ch), e, 0], m);
      }
    }
    tube(path, r, m, seg = 10, aux = 0) {
      let up = [0, 1, 0];
      const rings = path.map((p, i) => {
        const tan = v3.norm(v3.sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]));
        let s = v3.cross(tan, up);
        if (v3.len(s) < 0.1) s = v3.cross(tan, [1, 0, 0]);
        s = v3.norm(s);
        up = v3.norm(v3.cross(s, tan));
        const u = up;
        return Array.from({ length: seg + 1 }, (_, k) => {
          const g = (k / seg) * TAU, d = v3.add(v3.scale(s, Math.cos(g)), v3.scale(u, Math.sin(g)));
          return [v3.add(p, v3.scale(d, r)), d, 0, aux];
        });
      });
      for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < seg; k++) this.quad(rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k], m);
    }
    bolt(p, n, r, m = M_BOLT) {
      const a = v3.norm(n);
      this.lathe(p, a, [[r * 1.45, 0], [r * 1.45, r * 0.25], [r, r * 0.3], [r, r * 0.9], [r * 0.75, r * 1.1], [0, r * 1.1]], 6, m, { flat: true });
    }
  }

  const bez = (p0, p1, p2, p3, n) => Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n, v = 1 - u;
    return [0, 1, 2].map((k) => v * v * v * p0[k] + 3 * v * v * u * p1[k] + 3 * v * u * u * p2[k] + u * u * u * p3[k]);
  });

  const M_CAN = 13, M_WOOD = 14, M_SIGN = 15, M_CLOTH = 16, M_INK = 17, M_CHROME = 18;
  const SAND_BANKS = [];
  const SOCK = { verts: [], idx: [], ring: [0, 0, 0] };
  function corrugatedHose(B, path, r, m, pitch = 0.022, seg = 14) {
    const pts = [path[0]];
    let acc = 0;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], L = v3.len(v3.sub(b, a)), step = pitch / 6;
      for (let t = step - acc; t <= L; t += step) pts.push(v3.add(a, v3.scale(v3.sub(b, a), t / L)));
      acc = (acc + L) % step;
    }
    let up = [1, 0, 0];
    const rings = pts.map((p, i) => {
      const tan = v3.norm(v3.sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]));
      const side = v3.norm(v3.cross(tan, up));
      up = v3.norm(v3.cross(side, tan));
      const u = up, g = (i / 6) * TAU;
      const rr = r * (1 + 0.15 * smoothstep(-0.5, 0.5, Math.sin(g))), slope = Math.abs(Math.sin(g)) < 0.5 ? Math.cos(g) * r * 0.15 * TAU / pitch : 0;
      return Array.from({ length: seg + 1 }, (_, k) => {
        const a = (k / seg) * TAU, d = v3.add(v3.scale(side, Math.cos(a)), v3.scale(u, Math.sin(a)));
        return [v3.add(p, v3.scale(d, rr)), v3.norm(v3.sub(d, v3.scale(tan, slope))), 0, 0];
      });
    });
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < seg; k++) B.quad(rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k], m);
  }
  function label(B, p, R, U, N, text, w, h) {
    const at = (u, v) => [v3.add(p, v3.add(v3.scale(R, u), v3.add(v3.scale(U, v), v3.scale(N, 0.0016)))), N, u + text * 10, v];
    B.quad(at(-0.01, -0.01), at(w + 0.01, -0.01), at(w + 0.01, h + 0.01), at(-0.01, h + 0.01), M_INK);
  }
  function ammoCan(B, c, yaw, open = 0, R = null) {
    const ax = [Math.cos(yaw), 0, Math.sin(yaw)], az = [-Math.sin(yaw), 0, Math.cos(yaw)], Y = [0, 1, 0];
    const at = (x, y, z) => v3.add(c, v3.add(v3.scale(ax, x), v3.add(v3.scale(Y, y), v3.scale(az, z))));
    const rot = [ax, Y, az];
    B.box(at(0, 0.13, 0), [0.23, 0.128, 0.1], 0.016, M_CAN, rot);
    for (const s of [-1, 1]) for (const y of [0.04, 0.215]) B.box(at(0, y, s * 0.101), [0.2, 0.007, 0.004], 0.002, M_CAN, rot);
    if (open > 0) {
      B.box(at(0, 0.252, 0), [0.215, 0.006, 0.086], 0.003, M_HOLE, rot);
      const a = open, lid = [at(0, 0.264 + Math.sin(a) * 0.104, -0.104 - Math.cos(a) * 0.104)];
      B.box(lid[0], [0.236, 0.016, 0.106], 0.008, M_CAN, [ax, v3.add(v3.scale(Y, Math.cos(a)), v3.scale(az, Math.sin(a))), v3.add(v3.scale(az, Math.cos(a)), v3.scale(Y, -Math.sin(a)))]);
      for (let i = 0; i < 9; i++) {
        const x = -0.18 + i * 0.045, lift = 0.015 * ((i * 7) % 3);
        B.lathe(at(x, 0.2 + lift, 0), Y, [[0.0, 0], [0.017, 0.002], [0.017, 0.07], [0.012, 0.085], [0.012, 0.094], [0, 0.094]], 10, M_BRASS);
        B.lathe(at(x, 0.294 + lift, 0), Y, [[0.0115, 0, 1], [0.009, 0.02, 1], [0.004, 0.036, 1], [0, 0.04, 1]], 10, M_BRASS);
      }
    } else {
      B.box(at(0, 0.272, 0), [0.237, 0.018, 0.106], 0.009, M_CAN, rot);
      for (const s of [-1, 1]) B.box(at(s * 0.09, 0.298, 0), [0.012, 0.014, 0.01], 0.004, M_GUN, rot);
      B.tube([at(-0.09, 0.305, 0), at(-0.07, 0.33, 0), at(0.07, 0.33, 0), at(0.09, 0.305, 0)], 0.008, M_GUN, 8);
    }
    B.box(at(0.236, 0.19, 0), [0.008, 0.055, 0.03], 0.003, M_GUN, rot);
    B.cyl(at(-0.236, 0.25, -0.07), at(-0.236, 0.25, 0.07), 0.011, M_GUN, 10, 0.002);
    label(B, at(-0.12, 0.1, 0.1), ax, Y, az, 0, 0.19, 0.05);
    label(B, at(0.12, 0.1, -0.1), v3.scale(ax, -1), Y, v3.scale(az, -1), 0, 0.19, 0.05);
  }
  function beltCrate(B, groundAt, x, z, yaw) {
    const gy = Math.min(groundAt(x - 0.4, z), groundAt(x + 0.4, z), groundAt(x, z - 0.3), groundAt(x, z + 0.3)) - 0.02;
    const ax = [Math.cos(yaw), 0, Math.sin(yaw)], az = [-Math.sin(yaw), 0, Math.cos(yaw)], Y = [0, 1, 0];
    const at = (u, y, w) => [x + ax[0] * u + az[0] * w, gy + y, z + ax[2] * u + az[2] * w];
    const rot = [ax, Y, az];
    B.box(at(0, 0.03, 0), [0.46, 0.022, 0.3], 0.006, M_WOOD, rot);
    for (let k = 0; k < 3; k++) {
      const y = 0.1 + k * 0.102;
      for (const s of [-1, 1]) {
        B.box(at(0, y, s * 0.29), [0.46, 0.047, 0.016], 0.005, M_WOOD, rot);
        B.box(at(s * 0.445, y, 0), [0.016, 0.047, 0.28], 0.005, M_WOOD, rot);
        for (const u of [-0.4, 0.4]) for (const dy of [-0.022, 0.022]) B.bolt(at(u, y + dy, s * 0.307), v3.scale(az, s), 0.0055, M_RUST);
      }
    }
    for (const u of [-0.43, 0.43]) for (const w of [-0.3, 0.3]) B.box(at(u, 0.2, w), [0.035, 0.19, 0.03], 0.008, M_WOOD, rot);
    for (const u of [-0.3, 0.3]) for (const w of [-0.31, 0.31]) {
      B.box(at(u, 0.2, w), [0.022, 0.19, 0.004], 0.002, M_RUST, rot);
      for (const y of [0.05, 0.33]) B.bolt(at(u, y, w * 1.012), v3.scale(az, Math.sign(w)), 0.008, M_RUST);
    }
    label(B, at(-0.2, 0.17, 0.309), ax, Y, az, 0, 0.19, 0.05);
    label(B, at(0.2, 0.17, -0.309), v3.scale(ax, -1), Y, v3.scale(az, -1), 0, 0.19, 0.05);
    const tip = 0.36, lx = v3.norm(v3.add(v3.scale(ax, Math.cos(tip)), v3.scale(Y, Math.sin(tip)))), ly = v3.norm(v3.cross(az, lx));
    const lid = [lx, ly[1] < 0 ? v3.scale(ly, -1) : ly, az];
    const lc = at(-0.9, 0.165, 0.03);
    B.box(lc, [0.47, 0.014, 0.3], 0.006, M_WOOD, lid);
    for (const v of [-0.28, 0.28]) B.box(v3.add(lc, v3.add(v3.scale(lid[0], v), v3.scale(lid[1], 0.024))), [0.028, 0.011, 0.29], 0.003, M_WOOD, lid);
    const round = (p, dir, up) => {
      B.lathe(p, dir, [[0, 0, 0.05], [0.019, 0, 0.05], [0.0225, 0.003, 0.05], [0.0225, 0.011, 0.05], [0.017, 0.014, 0.05], [0.0218, 0.019, 0.05], [0.0218, 0.098, 0.05], [0.0148, 0.118, 0.05], [0.0148, 0.136, 0.05], [0, 0.136, 0.05]], 12, M_BRASS);
      B.lathe(v3.add(p, v3.scale(dir, 0.135)), dir, [[0.0146, 0, 1], [0.0152, 0.009, 1]], 12, M_BRASS);
      B.lathe(v3.add(p, v3.scale(dir, 0.144)), dir, [[0.0142, 0, 1], [0.0138, 0.01, 1], [0.0112, 0.03, 1], [0.0062, 0.047, 1], [0.0024, 0.053, 1]], 12, M_BRASS);
      B.lathe(v3.add(p, v3.scale(dir, 0.196)), dir, [[0.0026, 0], [0.0014, 0.004], [0, 0.0048]], 8, M_DARK);
      const side = v3.norm(v3.cross(dir, up));
      for (const k of [0.034, 0.088]) B.box(v3.add(p, v3.scale(dir, k)), [0.0235, 0.0235, 0.0055], 0.004, M_DARK, [side, v3.norm(v3.cross(side, dir)), dir]);
    };
    for (let i = 0; i < 46; i++) {
      const t = i / 46, a = t * TAU * 2.2 + 0.4, rx = 0.3 - 0.08 * t, rz = 0.18 - 0.05 * t;
      const p = at(Math.cos(a) * rx, 0.085 + 0.09 * t + 0.008 * Math.sin(i * 2.3), Math.sin(a) * rz);
      const tan = v3.norm(v3.add(v3.scale(ax, -Math.sin(a) * rx), v3.scale(az, Math.cos(a) * rz)));
      const dir = v3.norm(v3.cross(tan, Y));
      round(v3.sub(p, v3.scale(dir, 0.09)), dir, Y);
    }
    const tail = [];
    {
      const legs = [
        bez(at(0.05, 0.22, 0.1), at(0.07, 0.33, 0.18), at(0.09, 0.385, 0.26), at(0.1, 0.379, 0.305), 24),
        bez(at(0.1, 0.379, 0.305), at(0.11, 0.374, 0.344), at(0.115, 0.33, 0.336), at(0.12, 0.26, 0.333), 16),
        bez(at(0.12, 0.26, 0.333), at(0.13, 0.17, 0.4), at(0.14, 0.06, 0.41), at(0.19, 0.024, 0.43), 24),
        bez(at(0.19, 0.024, 0.43), at(0.27, 0.022, 0.49), at(0.36, 0.022, 0.64), at(0.52, 0.022, 0.74), 24),
        bez(at(0.52, 0.022, 0.74), at(0.74, 0.022, 0.87), at(0.98, 0.022, 0.72), at(0.82, 0.022, 0.56), 24),
      ];
      let carry = 0;
      for (const leg of legs) for (let i = 0; i + 1 < leg.length; i++) {
        const a = leg[i], b = leg[i + 1], L = v3.len(v3.sub(b, a));
        for (let t = 0.054 - carry; t <= L; t += 0.054) tail.push(v3.add(a, v3.scale(v3.sub(b, a), t / L)));
        carry = (carry + L) % 0.054;
      }
    }
    let prev = null;
    for (let i = 0; i < tail.length; i++) {
      const tan = v3.norm(v3.sub(tail[Math.min(i + 1, tail.length - 1)], tail[Math.max(i - 1, 0)]));
      const p = [tail[i][0], Math.max(tail[i][1], groundAt(tail[i][0], tail[i][2]) + 0.022), tail[i][2]];
      const flat = v3.norm(v3.cross(tan, Math.abs(tan[1]) > 0.95 ? az : Y));
      const jig = Math.sin(i * 12.99) * 0.5 + Math.sin(i * 4.31 + 1.7) * 0.5;
      const tw = 0.55 * smoothstep(5, 11, i) * (1 - smoothstep(13, 19, i)) - 0.22 * smoothstep(14, 22, i) * (1 - smoothstep(24, 30, i));
      const flatT = v3.add(v3.scale(flat, Math.cos(tw)), v3.scale(v3.cross(tan, flat), Math.sin(tw)));
      const slew = v3.norm(v3.add(flatT, v3.scale(tan, jig * 0.16 * smoothstep(6, 16, i) + 0.2 * Math.sin(i * 2.71 + 0.6))));
      const up = v3.norm(v3.cross(slew, tan));
      const low = smoothstep(0.08, 0.03, p[1] - groundAt(p[0], p[2]));
      const roll_ = low * (Math.sin(i * 0.63) * 0.5 + Math.sin(i * 0.27 + 2.0) * 0.35);
      const upr = v3.norm(v3.add(v3.scale(up, Math.cos(roll_)), v3.scale(v3.cross(slew, up), Math.sin(roll_))));
      const base = v3.sub(v3.add(p, v3.scale(flat, 0.012 * Math.sin(i * 7.7) + 0.02 * low * Math.sin(i * 1.9))), v3.scale(slew, 0.085));
      round(base, slew, upr);
      if (prev) for (const k of [0.034, 0.088]) {
        const A = v3.add(prev.base, v3.scale(prev.slew, k)), Bp = v3.add(base, v3.scale(slew, k)), lift = v3.scale(up[1] < 0 ? v3.scale(up, -1) : up, 0.02);
        B.tube([v3.add(A, lift), v3.add(v3.scale(v3.add(A, Bp), 0.5), v3.scale(lift, 0.6)), v3.add(Bp, lift)], 0.0032, M_DARK, 6);
      }
      prev = { base, slew };
    }
    const R = FX.rng(77);
    for (let i = 0; i < 22; i++) {
      const p = at(0.2 + R() * 0.9, 0, 0.3 + R() * 0.7), a = R() * TAU;
      p[1] = groundAt(p[0], p[2]) + 0.008;
      B.box(p, [0.024, 0.008, 0.012], 0.004, M_DARK, [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]]);
    }
    SAND_BANKS.push([x + az[0] * -0.42, z + az[2] * -0.42, 0.75], [x - ax[0] * 0.5, z - ax[2] * 0.5, 0.55]);
  }
  function buildDressing(B, groundAt) {
    B.part = 0;
    const Y = [0, 1, 0];
    SAND_BANKS.length = 0;
    for (const x of [-7.65, -0.05]) SAND_BANKS.push([x + 0.1, RAIL_Z + 0.72, 0.5], [x - 0.12, RAIL_Z - 0.66, 0.48], [x, RAIL_Z + 0.05, 0.34]);
    const gy = (x, z) => groundAt(x, z) - 0.015;
    for (const [x, z, yaw, lift, open] of [[-6.15, -3.75, -1.2, 0, 0], [-6.42, -4.02, -1.1, 0, 0], [-6.29, -3.9, -1.3, 0.292, 0], [-5.55, -4.45, -0.7, 0, 1.9], [-7.0, -3.4, -1.55, 0, 0]]) {
      ammoCan(B, [x, gy(x, z) + lift, z], yaw, open);
      if (!lift) SAND_BANKS.push([x - 0.15, z - 0.12, 0.42]);
    }
    beltCrate(B, groundAt, 3.15, -6.3, 0.12);
    for (const [x, z, lean] of [[-9.6, -8.6, 0.05], [-10.8, -14.4, -0.03], [3.3, -13.2, 0.07], [3.9, -18.0, -0.05]]) {
      const g = gy(x, z);
      for (let k = 0; k < 6; k++) {
        const y = 0.09 + k * 0.18;
        B.box([x + lean * y, g + y, z], [0.032, 0.09, 0.032], 0.006, M_SIGN, [[1, -lean, 0], [lean, 1, 0], [0, 0, 1]], k % 2 === 0 ? 0.2 : 0.8);
      }
      SAND_BANKS.push([x, z, 0.3]);
    }
    {
      const x = -7.4, z = -13.0, yaw = Math.atan2(7.4, 13.0), g = gy(x, z);
      const ax = [Math.cos(yaw), 0, -Math.sin(yaw)], n = [Math.sin(yaw), 0, Math.cos(yaw)];
      const at = (u, y, w) => [x + ax[0] * u + n[0] * w, g + y, z + ax[2] * u + n[2] * w];
      for (const s of [-1, 1]) B.box(at(s * 0.3, 0.55, -0.03), [0.028, 0.56, 0.025], 0.006, M_WOOD, [ax, Y, n]);
      for (let k = 0; k < 3; k++) B.box(at(0.0 + (k - 1) * 0.012, 0.77 + k * 0.152, 0), [0.4 - (k === 2 ? 0.01 : 0), 0.072, 0.012], 0.005, M_SIGN, [ax, Y, n], 0.7);
      label(B, at(-0.29, 0.77, 0.012), ax, Y, n, 1, 0.57, 0.27);
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) B.bolt(at(s * 0.362, 0.77 + k * 0.152, 0.013), n, 0.009, M_RUST);
      SAND_BANKS.push([x - n[0] * 0.2, z - n[2] * 0.2, 0.6]);
    }
    {
      const x = 3.0, z = -19.5, g = gy(x, z), h = 3.3;
      for (let k = 0; k < 6; k++) B.cyl([x, g + (h * k) / 6, z], [x, g + (h * (k + 1)) / 6, z], 0.052 - 0.002 * k, M_SIGN, 12, 0.004, k % 2 === 0 ? 0.2 : 0.8);
      for (let k = 0; k < 6; k++) B.cyl([x, g + (h * k) / 6 - 0.012, z], [x, g + (h * k) / 6 + 0.012, z], 0.06 - 0.002 * k, M_RUST, 12, 0.003);
      B.bolt([x, g + h, z], Y, 0.04, M_RUST);
      const wind = v3.norm([1, 0, -0.7]), ring = [x + wind[0] * 0.06, g + h - 0.05, z + wind[2] * 0.06];
      const ringPts = Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * TAU; return v3.add(ring, v3.add(v3.scale([-wind[2], 0, wind[0]], Math.cos(a) * 0.17), [0, Math.sin(a) * 0.17, 0])); });
      B.tube(ringPts, 0.0045, M_SIGN, 5);
      const centers = [ring];
      for (let k = 0; k < 5; k++) {
        const droop = 0.12 + 0.11 * k;
        centers.push(v3.add(centers[k], v3.scale([wind[0] * Math.cos(droop), -Math.sin(droop), wind[2] * Math.cos(droop)], 0.25)));
      }
      SOCK.ring = ring; SOCK.verts = []; SOCK.idx = [];
      const S = 24, K = 30;
      for (let k = 0; k <= K; k++) {
        const u = (k / K) * 5, i = Math.min(4, Math.floor(u)), c = v3.add(centers[i], v3.scale(v3.sub(centers[i + 1], centers[i]), u - i));
        const tan = v3.norm(v3.sub(centers[i + 1], centers[i])), side = v3.norm(v3.cross(tan, Y)), upv = v3.cross(side, tan);
        const r = (0.165 - 0.021 * u) * (1 + 0.07 * Math.sin(u * 6.3 + 0.8) * smoothstep(0.3, 1.2, u));
        const fold = smoothstep(0.25, 1.6, u);
        const rad = (a) => r * (1 + fold * (0.2 * Math.sin(3 * a + u * 1.7 + 0.6) + 0.09 * Math.sin(7 * a - u * 3.1) - 0.16 * Math.max(0, -Math.sin(a)) * Math.sin(u * 2.3 + 0.4)));
        for (let j = 0; j <= S; j++) {
          const a = (j / S) * TAU, ca = Math.cos(a), sa = Math.sin(a);
          const out_ = v3.add(v3.scale(side, ca), v3.scale(upv, sa)), around = v3.add(v3.scale(side, -sa), v3.scale(upv, ca));
          const R = rad(a), dR = (rad(a + 0.05) - rad(a - 0.05)) / 0.1;
          const n = v3.norm(v3.sub(out_, v3.scale(around, dR / R)));
          SOCK.verts.push(...v3.add(c, v3.scale(out_, R)), ...n, 1, 1, Math.floor(Math.min(u, 4.9)) % 2, k / K, 4);
        }
      }
      for (let k = 0; k < K; k++) for (let j = 0; j < S; j++) {
        const a = k * (S + 1) + j, b = a + 1, c = a + S + 1, d = c + 1;
        SOCK.idx.push(a, c, b, b, c, d);
      }
      {
        const tip = SOCK.verts.length / 11, tan = v3.norm(v3.sub(centers[5], centers[4]));
        SOCK.verts.push(...v3.sub(centers[5], v3.scale(tan, 0.07)), ...tan, 1, 1, 0, 1, 4);
        for (let j = 0; j < S; j++) SOCK.idx.push(K * (S + 1) + j, K * (S + 1) + j + 1, tip);
      }
      SAND_BANKS.push([x, z, 0.35]);
    }
  }

  function buildSet(groundAt) {
    const B = new Builder();
    const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
    B.part = 0;
    const PH = 1.95;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      B.box([sx * (PH / 2 + 0.006), PAD_TOP - 0.2, sz * (PH / 2 + 0.006)], [PH / 2 - 0.004, 0.2, PH / 2 - 0.004], 0.028, M_CONCRETE);
    }
    for (const s of [-1, 1]) {
      B.box([s * (PH - 0.16), PAD_TOP + 0.001, 0], [0.065, 0.002, PH - 0.12], 0.001, M_HAZARD);
      B.box([0, PAD_TOP + 0.001, s * (PH - 0.16)], [PH - 0.25, 0.002, 0.065], 0.001, M_HAZARD);
    }
    const oct = Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) / 8) * TAU; return [Math.cos(a) * 0.98, Math.sin(a) * 0.98]; });
    B.prism([0, PAD_TOP + 0.045, 0], X, [0, 0, -1], Y, oct, 0.045, 0.02, M_DARK);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.02, c = Math.cos(a), s = Math.sin(a);
      B.cyl([c * 0.8, PAD_TOP + 0.085, s * 0.8], [c * 0.8, PAD_TOP + 0.105, s * 0.8], 0.062, M_DARK, 20, 0.006);
      B.bolt([c * 0.8, PAD_TOP + 0.105, s * 0.8], Y, 0.036);
      B.prism([c * 0.6, PAD_TOP + 0.09, s * 0.6], [c, 0, s], Y, [-s, 0, c], [[-0.05, 0], [0.14, 0], [-0.05, 0.2]], 0.014, 0.004, M_PAINT);
    }
    B.lathe([0, PAD_TOP + 0.085, 0], Y, [[0.63, 0], [0.63, 0.03], [0.615, 0.045], [0.555, 0.05], [0.53, 0.07], [0.5, 0.25], [0.56, 0.27], [0.575, 0.285], [0.575, 0.315], [0.56, 0.33], [0.4, 0.33]], 56, M_PAINT);
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; B.bolt([Math.cos(a) * 0.595, PAD_TOP + 0.13, Math.sin(a) * 0.595], Y, 0.014); }
    for (const a of [0.55, 2.3, 4.1, 5.5]) {
      const c = Math.cos(a), s = Math.sin(a), rot = [[-s, 0, c], Y, [c, 0, s]];
      B.box([c * 0.525, PAD_TOP + 0.235, s * 0.525], [0.13, 0.072, 0.015], 0.008, M_PAINT, rot);
      for (const u of [-0.11, 0.11]) for (const w of [-0.052, 0.052]) B.bolt([c * 0.54 - s * u, PAD_TOP + 0.235 + w, s * 0.54 + c * u], [c, 0, s], 0.008);
    }
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * TAU, c = Math.cos(a), s = Math.sin(a);
      B.box([c * 0.574, PAD_TOP + 0.445, s * 0.574], [0.012, 0.027, 0.0108], 0.0035, M_GUN, [[c, 0, s], Y, [-s, 0, c]]);
    }
    B.cyl([0, PAD_TOP + 0.41, 0], [0, PAD_TOP + 0.48, 0], 0.565, M_GUN, 64, 0.008);
    const coupling = (a, b, r) => {
      B.cyl(a, b, r * 1.5, M_GUN, 18, r * 0.25);
      const mid = v3.add(a, v3.scale(v3.sub(b, a), 0.62)), tip = v3.add(a, v3.scale(v3.sub(b, a), 1.12));
      B.cyl(mid, tip, r * 1.22, M_BOLT, 6, r * 0.15);
    };
    for (const [az, r, c2, c3, end] of [
      [[0.3, 0.47], 0.036, [0.72, 1.3], [-0.45, 0.98], [-1.2, 1.25]],
      [[0.14, 0.54], 0.022, [0.45, 1.58], [-0.5, 1.66], [-1.2, 1.42]],
    ]) {
      const L = Math.hypot(az[0], az[1]), d = [az[0] / L, 0, az[1] / L];
      const at = (rad, y) => [d[0] * rad, y, d[2] * rad];
      const top = PAD_TOP + 0.215, plate = PAD_TOP + 0.09 + r, floor = PAD_TOP + r * 0.9;
      coupling(at(0.49, top), at(0.57, top), r);
      const path = bez(at(0.56, top), at(0.75, top), at(0.68, plate), at(0.84, plate), 16)
        .concat(bez(at(0.84, plate), at(0.97, plate), at(1.02, floor), at(1.14, floor), 12).slice(1))
        .concat(bez(at(1.14, floor), [c2[0], floor, c2[1]], [c3[0], floor, c3[1]], [end[0], PAD_TOP + 0.05, end[1]], 30).slice(1));
      B.tube(path, r, M_RUBBER, 10);
    }
    B.box([-1.42, PAD_TOP + 0.17, 1.38], [0.24, 0.17, 0.2], 0.022, M_PAINT);
    for (let i = 0; i < 6; i++) B.box([-1.42 - 0.12 + i * 0.048, PAD_TOP + 0.345, 1.38], [0.012, 0.008, 0.14], 0.004, M_DARK);
    B.box([-1.2, PAD_TOP + 0.2, 1.38], [0.03, 0.1, 0.14], 0.008, M_DARK);
    for (const z of [1.3, 1.46]) B.bolt([-1.17, PAD_TOP + 0.25, z], X, 0.012);

    B.part = 1;
    B.lathe([0, 0.48, 0], Y, [[0.55, 0], [0.585, 0.02], [0.585, 0.085], [0.565, 0.105], [0.36, 0.11], [0.34, 0.15], [0, 0.15]], 56, M_PAINT);
    for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; B.bolt([Math.cos(a) * 0.52, 0.588, Math.sin(a) * 0.52], Y, 0.013); }
    for (const s of [-1, 1]) {
      const cheek = [[-0.34, 0.58], [0.42, 0.58], [0.34, 1.02], [0.16, 1.43], [-0.1, 1.45], [-0.28, 1.18]];
      B.prism([s * 0.4, 0, 0], [0, 0, 1], Y, [s, 0, 0], cheek, 0.045, 0.018, M_PAINT);
      B.prism([s * 0.455, 0, 0], [0, 0, 1], Y, [s, 0, 0], [[-0.25, 0.66], [0.31, 0.66], [0.27, 0.86], [-0.2, 0.9]], 0.016, 0.008, M_PAINT);
      const oct = (r, k) => [[-r, -r * k], [-r * k, -r], [r * k, -r], [r, -r * k], [r, r * k], [r * k, r], [-r * k, r], [-r, r * k]];
      B.prism([s * 0.485, PIVOT_H, 0], [0, 0, 1], Y, [s, 0, 0], oct(0.125, 0.55), 0.045, 0.014, M_PAINT);
      for (const [z, y] of [[-0.085, -0.085], [0.085, -0.085], [-0.085, 0.085], [0.085, 0.085]]) B.bolt([s * 0.53, PIVOT_H + y, z], [s, 0, 0], 0.014);
      {
        const ax = [0, Math.sin(0.5), Math.cos(0.5)], ay = [0, Math.cos(0.5), -Math.sin(0.5)];
        B.box([s * 0.54, PIVOT_H, 0], [0.01, 0.024, 0.085], 0.007, M_GUN, [[1, 0, 0], ay, ax]);
        for (const u of [-0.058, 0.058]) B.bolt([s * 0.55, PIVOT_H + ax[1] * u, ax[2] * u], [s, 0, 0], 0.011);
        B.box([s * 0.546, PIVOT_H + 0.062, -0.028], [0.01, 0.012, 0.012], 0.003, M_BRASS);
      }
      for (const [z, y] of [[-0.27, 0.63], [0.34, 0.63], [0.27, 0.99], [-0.2, 1.14], [0, 0.63], [0.13, 1.37], [-0.08, 1.39]]) B.bolt([s * 0.445, y, z], [s, 0, 0], 0.013);
      for (const [z0, y0, z1, y1] of [[-0.3, 0.6, -0.24, 1.12], [0.37, 0.6, 0.31, 0.98]]) {
        const dz = z1 - z0, dy = y1 - y0, L = Math.hypot(dz, dy), a = [0, dy / L, dz / L], b = [0, -dz / L, dy / L];
        B.box([s * 0.452, (y0 + y1) / 2, (z0 + z1) / 2], [0.014, L / 2, 0.016], 0.006, M_PAINT, [[1, 0, 0], a, b]);
      }
      B.box([s * 0.25, 0.645, 0.49], [0.062, 0.022, 0.058], 0.01, M_PAINT);
      B.cyl([s * 0.205, 0.67, 0.49], [s * 0.295, 0.67, 0.49], 0.046, M_GUN, 20, 0.008);
      B.part = 9;
      B.cyl([s * 0.25, 0.69, 0.495], [s * 0.25, 0.9, 0.52], 0.055, M_PAINT, 24, 0.01);
      B.cyl([s * 0.25, 0.875, 0.517], [s * 0.25, 0.915, 0.522], 0.064, M_GUN, 24, 0.008);
      B.cyl([s * 0.25, 0.915, 0.5243], [s * 0.25, 0.932, 0.527], 0.035, M_RUBBER, 18, 0.004);
      for (const x of [-0.05, 0.05]) B.bolt([s * 0.25 + x, 0.9, 0.52], [x, 0, 0.3], 0.01);
      B.part = 1;
    }
    B.box([0, 0.66, -0.26], [0.36, 0.05, 0.07], 0.015, M_PAINT);
    B.box([0, 0.665, 0.33], [0.36, 0.045, 0.05], 0.014, M_PAINT);
    {
      const py = PIVOT_H - 0.585;
      B.box([0, 0.652, 0.02], [0.14, 0.03, 0.14], 0.012, M_DARK);
      for (const s of [-1, 1]) {
        B.box([s * 0.078, 0.69, 0], [0.014, 0.062, 0.07], 0.012, M_PAINT);
        for (const [y, z] of [[0.655, -0.05], [0.655, 0.05], [0.725, -0.045], [0.725, 0.045]]) B.bolt([s * 0.092, y, z], [s, 0, 0], 0.009);
      }
      B.cyl([-0.05, py, 0], [0.05, py, 0], 0.07, M_GUN, 24, 0.006);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU, c = Math.cos(a), sn = Math.sin(a);
        B.box([0, py + c * 0.078, sn * 0.078], [0.044, 0.012, 0.008], 0.004, M_GUN, [[1, 0, 0], [0, c, sn], [0, -sn, c]]);
      }
      B.lathe([0.092, py, 0], X, [[0, 0], [0.052, 0], [0.058, 0.012], [0.05, 0.02], [0.066, 0.022], [0.066, 0.034], [0.052, 0.036], [0.052, 0.048], [0.066, 0.05], [0.066, 0.062], [0.052, 0.064], [0.052, 0.076], [0.066, 0.078], [0.066, 0.09], [0.052, 0.092], [0.052, 0.104], [0.066, 0.106], [0.066, 0.12], [0.056, 0.13], [0.056, 0.17], [0.03, 0.18], [0, 0.18]], 28, M_DARK);
      B.box([0.29, py, 0], [0.024, 0.05, 0.05], 0.012, M_PAINT);
    }
    B.lathe([-0.99, 0.9, 0.1], X, [[0, 0], [0.19, 0], [0.22, 0.02], [0.285, 0.03], [0.3, 0.05], [0.3, 0.09], [0.285, 0.1], [0.285, 0.36], [0.3, 0.37], [0.3, 0.41], [0.285, 0.43], [0.2, 0.44], [0.16, 0.46], [0, 0.46]], 48, M_PAINT);
    B.cyl([-1.03, 0.9, 0.1], [-0.98, 0.9, 0.1], 0.075, M_GUN, 24, 0.01);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; B.bolt([-0.99, 0.9 + Math.cos(a) * 0.16, 0.1 + Math.sin(a) * 0.16], [-1, 0, 0], 0.014); }
    for (const x of [-0.92, -0.6]) B.lathe([x, 0.9, 0.1], X, [[0.3, 0], [0.312, 0.008], [0.312, 0.035], [0.3, 0.043]], 48, M_DARK);
    B.lathe([-0.81, 0.9, 0.1], X, [[0.285, 0, 1], [0.291, 0.004, 1], [0.291, 0.076, 1], [0.285, 0.08, 1]], 56, M_PAINT);
    B.box([-0.5, 0.82, 0.1], [0.07, 0.08, 0.14], 0.018, M_DARK);
    B.box([0.64, 0.86, -0.04], [0.16, 0.14, 0.24], 0.035, M_PAINT);
    B.box([0.64, 1.012, -0.08], [0.17, 0.016, 0.27], 0.007, M_DARK);
    B.box([0.5, 0.86, 0.02], [0.05, 0.06, 0.1], 0.012, M_DARK);
    B.lathe([0.685, 0.855, -0.28], [0, 0, -1], [[0.092, -0.02], [0.092, 0.05], [0.082, 0.06], [0.07, 0.055], [0.066, 0.015], [0, 0.015]], 36, M_DARK, { mats: (k) => (k >= 4 ? M_GLASS : M_DARK) });
    B.box([0.545, 0.895, -0.285], [0.032, 0.052, 0.012], 0.006, M_DARK);
    B.box([0.545, 0.895, -0.298], [0.022, 0.042, 0.002], 0.001, M_GLASS);
    for (const y of [0.76, 0.96]) for (const z of [-0.2, 0.0, 0.13]) B.bolt([0.8, y, z], X, 0.011);
    label(B, [0.8, 0.806, 0.155], [0, 0, -1], Y, X, 2, 0.37, 0.03);
    for (const [a, b, end, r] of [
      [[0.66, 0.78, 0.2], [0.72, 0.6, 0.42], [0.43, 0.63, 0.34], 0.02],
      [[-0.5, 0.78, 0.2], [-0.6, 0.6, 0.45], [-0.42, 0.63, 0.34], 0.026],
    ]) {
      coupling([end[0], 0.575, end[2]], [end[0], 0.645, end[2]], r);
      B.tube(bez(a, b, [end[0], end[1] + 0.17, end[2] + 0.05], end, 24), r, M_RUBBER);
    }
    {
      corrugatedHose(B, bez([-0.1, 0.64, 0.42], [-0.1, 0.7, 0.76], [-0.1, 0.98, 0.82], [-0.1, 1.16, 0.66], 40), 0.034, M_RUBBER);
      B.tube(bez([0.02, 0.64, 0.42], [0.04, 0.72, 0.7], [0.0, 0.96, 0.78], [-0.02, 1.16, 0.66], 24), 0.013, M_RUBBER, 8);
      for (const [p, q] of [[[-0.1, 0.6, 0.415], [-0.1, 0.66, 0.43]], [[-0.1, 1.15, 0.67], [-0.1, 1.19, 0.64]]]) B.cyl(p, q, 0.047, M_GUN, 18, 0.008);
    }

    B.part = 2;
    B.box([0, 1.27, 0.14], [0.31, 0.155, 0.56], 0.038, M_PAINT);
    B.box([0, 1.445, 0.3], [0.25, 0.028, 0.34], 0.018, M_PAINT);
    B.box([0, 1.482, 0.32], [0.17, 0.012, 0.26], 0.008, M_DARK);
    B.box([0, 1.44, -0.22], [0.27, 0.02, 0.13], 0.012, M_DARK);
    for (let i = 0; i < 6; i++) B.box([0, 1.466, -0.32 + i * 0.04], [0.23, 0.008, 0.009], 0.004, M_PAINT);
    B.box([0, 1.11, 0.2], [0.24, 0.035, 0.42], 0.018, M_DARK);
    B.box([0, 1.28, 0.75], [0.26, 0.12, 0.06], 0.03, M_DARK);
    B.box([-0.07, 1.27, 0.815], [0.15, 0.085, 0.012], 0.006, M_PAINT);
    for (const [x, y] of [[-0.2, 1.205], [0.06, 1.205], [-0.2, 1.335], [0.06, 1.335]]) B.bolt([x, y, 0.827], Z, 0.009);
    B.tube([[-0.13, 1.27, 0.83], [-0.12, 1.27, 0.865], [0.0, 1.27, 0.865], [0.01, 1.27, 0.83]], 0.011, M_GUN, 8);
    for (let i = 0; i < 5; i++) B.box([0.175, 1.21 + i * 0.03, 0.82], [0.055, 0.007, 0.012], 0.003, M_DARK);
    for (const s of [-1, 1]) {
      for (const z of [-0.34, -0.12, 0.34, 0.66]) for (const y of [1.17, 1.37]) B.bolt([s * 0.31, y, z], [s, 0, 0], 0.012);
      B.tube([[s * 0.335, 1.32, -0.3], [s * 0.35, 1.34, -0.24], [s * 0.35, 1.34, 0.18], [s * 0.335, 1.32, 0.24]], 0.014, M_GUN, 8);
    }
    B.box([-0.322, 1.27, 0.48], [0.012, 0.09, 0.15], 0.006, M_PAINT);
    for (const y of [1.2, 1.34]) for (const z of [0.36, 0.6]) B.bolt([-0.334, y, z], [-1, 0, 0], 0.01);
    for (const x of [-0.19, 0.19]) for (const z of [0.02, 0.58]) B.bolt([x, 1.472, z], Y, 0.012);
    B.box([0.3112, 1.23, 0.48], [0.0025, 0.064, 0.12], 0.001, M_GUN);
    B.box([0.3136, 1.268, 0.49], [0.0015, 0.006, 0.11], 0.001, M_HOLE);
    B.part = 8;
    B.lathe([0.294, 1.228, 0.36], Z, [[0, 0], [0.02, 0], [0.022, 0.012], [0.015, 0.016], [0.015, 0.022], [0.03, 0.026], [0.03, 0.05], [0.025, 0.053], [0.025, 0.06], [0.03, 0.063], [0.03, 0.105], [0.026, 0.108], [0.026, 0.114], [0.03, 0.117], [0.03, 0.135], [0.02, 0.14], [0, 0.14]], 24, M_BOLT);
    B.box([0.318, 1.232, 0.47], [0.012, 0.009, 0.016], 0.003, M_GUN);
    B.box([0.323, 1.2, 0.45], [0.004, 0.006, 0.05], 0.0015, M_GUN);
    B.part = 2;
    for (const [y, z, hy, hz] of [[1.303, 0.48, 0.012, 0.14], [1.157, 0.48, 0.012, 0.14], [1.23, 0.352, 0.074, 0.012], [1.23, 0.608, 0.074, 0.012]]) B.box([0.318, y, z], [0.012, hy, hz], 0.004, M_GUN);
    B.box([0.343, 1.327, 0.48], [0.045, 0.01, 0.15], 0.005, M_GUN, [[0.87, -0.49, 0], [0.49, 0.87, 0], Z]);
    B.box([0.33, 1.23, 0.632], [0.022, 0.085, 0.012], 0.005, M_GUN);
    B.box([0.2, 1.485, 0.6], [0.022, 0.012, 0.03], 0.006, M_DARK);
    B.box([0.2, 1.5, 0.6], [0.012, 0.005, 0.018], 0.003, M_LED);
    {
      const Ro = 0.5, Ri = 0.4, A = 0.96, N = 20;
      const web = [[-0.37, 1.1]];
      for (let i = 0; i <= 10; i++) { const a = -A + (2 * A * i) / 10; web.push([(Ri + 0.012) * Math.sin(a), PIVOT_H - (Ri + 0.012) * Math.cos(a)]); }
      web.push([0.37, 1.1]);
      for (const x of [-0.022, 0.022]) B.prism([x, 0, 0], Z, Y, X, web, 0.006, 0.003, M_DARK);
      for (let i = 0; i < N; i++) {
        const am = -A + (2 * A * (i + 0.5)) / N, c = Math.cos(am), s = Math.sin(am), rm = (Ro + Ri) / 2;
        const tan = [0, s, c], rad = [0, -c, s];
        B.box([0, PIVOT_H - rm * c, rm * s], [(rm * A) / N + 0.004, (Ro - Ri) / 2, 0.04], 0.01, M_PAINT, [tan, rad, X]);
        if (i % 4 === 1) for (const x of [-0.04, 0.04]) B.bolt([x, PIVOT_H - rm * c, rm * s], [x, 0, 0], 0.011);
      }
      for (let i = 0; i < 30; i++) {
        const am = -A + (2 * A * (i + 0.5)) / 30, c = Math.cos(am), s = Math.sin(am), r = Ro + 0.012;
        B.box([0, PIVOT_H - r * c, r * s], [0.01, 0.014, 0.03], 0.004, M_GUN, [[0, s, c], [0, -c, s], X]);
      }
      for (const a of [-0.55, 0.55]) {
        const c = Math.cos(a), s = Math.sin(a);
        B.box([0, PIVOT_H - 0.24 * c, 0.24 * s], [0.02, 0.16, 0.052], 0.008, M_DARK, [[0, s, c], [0, -c, s], X]);
      }
    }
    for (const s of [-1, 1]) {
      B.box([s * 0.25, 1.115, 0.555], [0.05, 0.035, 0.05], 0.012, M_PAINT);
      B.part = 10;
      B.cyl([s * 0.25, 0.828, 0.5128], [s * 0.25, 1.105, 0.553], 0.029, M_CHROME, 18, 0.004);
      B.part = 2;
      B.cyl([s * 0.195, 1.105, 0.553], [s * 0.305, 1.105, 0.553], 0.04, M_GUN, 18, 0.007);
      B.bolt([s * 0.306, 1.105, 0.553], [s, 0, 0], 0.016);
    }
    B.box([0, 1.0, -0.55], [0.2, 0.012, 0.17], 0.008, M_PAINT, [X, [0, Math.cos(0.12), Math.sin(0.12)], [0, -Math.sin(0.12), Math.cos(0.12)]]);
    for (const x of [-0.19, 0.19]) {
      B.box([x, 1.05, -0.4], [0.008, 0.055, 0.022], 0.004, M_PAINT);
      B.bolt([x, 1.015, -0.66], Y, 0.009);
    }

    for (let b = 0; b < 2; b++) {
      const y = boreY(b), side = b ? -0.15 : 0.15;
      const coil = Array.from({ length: 241 }, (_, i) => { const u = i / 240, g = u * TAU * 15; return [side + Math.cos(g) * 0.04, y + Math.sin(g) * 0.04, -0.44 - 0.47 * u]; });
      B.tube(coil, 0.0088, M_GUN, 6);
      B.lathe([0, y, -0.4], [0, 0, -1], [[0.105, 0], [0.105, 0.05], [0.096, 0.065], [0.09, 0.07], [0.09, 0.34], [0.096, 0.345], [0.102, 0.355], [0.102, 0.39], [0.094, 0.402], [0.078, 0.405]], 36, M_PAINT);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; B.bolt([Math.cos(a) * 0.089, y + Math.sin(a) * 0.089, -0.805], [0, 0, -1], 0.0075); }
      B.cyl([side, y, -0.42], [side, y, -0.95], 0.027, M_CHROME, 14, 0.005);
      B.box([side * 0.62, y, -0.945], [0.062, 0.022, 0.022], 0.008, M_DARK);
      B.lathe([0, y, -0.915], [0, 0, -1], [[0.079, 0], [0.093, 0.006], [0.093, 0.052], [0.079, 0.058]], 32, M_DARK);
      B.bolt([side * 1.12, y, -0.945], [Math.sign(side), 0, 0], 0.011);
      B.lathe([0, y, -1.47], [0, 0, -1], [[0.075, 0], [0.094, 0], [0.101, 0.012], [0.101, 0.07], [0.094, 0.082], [0.075, 0.082]], 32, M_DARK);
    }
    for (const x of [-0.066, 0.066]) {
      B.box([x, PIVOT_H, -1.51], [0.014, 0.07, 0.034], 0.008, M_DARK);
      for (const y of [PIVOT_H - 0.05, PIVOT_H + 0.05]) B.bolt([Math.sign(x) * 0.08, y, -1.51], [Math.sign(x), 0, 0], 0.008);
    }

    for (let b = 0; b < 2; b++) {
      B.part = 3 + b;
      const y = boreY(b);
      const at = (s) => s / 1.66;
      const prof = [[0.092, 0], [0.092, 0.1], [0.082, 0.115], [0.072, 0.13], [0.072, 0.17],
        [0.079, 0.185], [0.079, 0.6], [0.072, 0.615], [0.086, 0.63], [0.086, 0.7], [0.07, 0.715],
        [0.059, 0.73], [0.052, 1.5], [0.068, 1.515], [0.068, 1.555], [0.052, 1.565],
        [0.09, 1.6], [0.098, 1.612], [0.098, 1.65], [0.05, 1.662], [0.05, 1.708], [0.098, 1.72], [0.098, 1.757], [0.05, 1.769],
        [0.05, 1.8], [0.096, 1.81], [0.096, 1.84], [0.082, 1.856], [0.03, 1.856], [0.03, 1.7], [0, 1.7]];
      B.lathe([0, y, MUZZLE_Z + 1.84], [0, 0, -1], prof.map(([r, s]) => [r, s, s > 1.55 || s > 0.5 ? at(Math.min(s, 1.66)) : at(s) * 0.5]), 32, M_GUN);
      for (const z of [-1.62, -1.86]) B.lathe([0, y, z], [0, 0, -1], [[0.058, 0, 0.75], [0.066, 0.004, 0.75], [0.066, 0.04, 0.75], [0.056, 0.046, 0.75]], 28, M_GUN);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + 0.5, c = Math.cos(a), s = Math.sin(a);
        B.box([c * 0.056, y + s * 0.056, -1.74], [0.007, 0.008, 0.36], 0.0035, M_GUN, [[c, s, 0], [-s, c, 0], Z], 0.72);
      }
      for (const sy of [-1, 1]) B.box([0, y + sy * 0.082, MUZZLE_Z + 0.125], [0.03, 0.017, 0.135], 0.007, M_GUN, undefined, 1);
    }

    B.part = 0;
    const gx0 = -7.65, gx1 = -0.05;
    for (const x of [gx0, gx1]) {
      const gy = groundAt(x, RAIL_Z);
      B.box([x, (gy + RAIL_Y) / 2, RAIL_Z], [0.065, (RAIL_Y - gy) / 2 + 0.02, 0.065], 0.018, M_RUST);
      for (const s of [-1, 1]) {
        B.tube([[x, RAIL_Y - 0.7, RAIL_Z], [x, gy - 0.03, RAIL_Z + s * 0.85]], 0.038, M_RUST, 8);
        B.prism([x, RAIL_Y - 0.7, RAIL_Z], [0, 0, s], Y, X, [[0.02, 0.06], [0.02, -0.36], [0.24, -0.29]], 0.012, 0.004, M_RUST);
      }
      B.box([x, gy + 0.02, RAIL_Z], [0.16, 0.05, 1.0], 0.015, M_RUST, undefined, 1);
      const inward = x < -3 ? 1 : -1;
      B.tube([[x, RAIL_Y - 0.62, RAIL_Z], [x + inward * 0.58, RAIL_Y + 0.02, RAIL_Z]], 0.034, M_RUST, 8);
      B.prism([x, RAIL_Y + 0.0, RAIL_Z + 0.07], [inward, 0, 0], Y, Z, [[0, 0.1], [0, -0.24], [0.06, -0.24], [0.3, 0.02], [0.3, 0.1]], 0.008, 0.003, M_RUST);
      for (const [u, v] of [[0.035, -0.19], [0.035, -0.02], [0.19, 0.045]]) B.bolt([x + inward * u, RAIL_Y + v, RAIL_Z + 0.078], Z, 0.016);
    }
    B.box([(gx0 + gx1) / 2, RAIL_Y + 0.06, RAIL_Z], [(gx1 - gx0) / 2 + 0.2, 0.065, 0.065], 0.02, M_RUST);
    for (let k = 0; k < 3; k++) {
      const p = PLATES[k];
      B.part = 5 + k;
      const hw = p.w, hh = p.h;
      const shape = p.shape === 0 ? [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]
        : p.shape === 1 ? Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * TAU) * hw * 1.08, Math.sin((i / 6) * TAU) * hh * 1.08])
          : [[-hw, -hh * 0.6], [-hw * 0.6, -hh], [hw * 0.6, -hh], [hw, -hh * 0.6], [hw, hh * 0.6], [hw * 0.6, hh], [-hw * 0.6, hh], [-hw, hh * 0.6]];
      B.prism(p.c, X, Y, Z, shape, 0.05, 0.02, M_PLATE);
      for (const s of [-1, 1]) {
        const x = p.c[0] + s * hw * 0.5, y0 = p.c[1] + hh * (p.shape === 1 ? 0.92 : 1.0), y1 = RAIL_Y;
        B.box([x, y0 - 0.015, p.c[2]], [0.035, 0.05, 0.064], 0.012, M_DARK);
        for (const f of [-1, 1]) B.bolt([x, y0 - 0.05, p.c[2] + f * 0.064], [0, 0, f], 0.018);
        const links = Math.max(3, Math.round((y1 - y0) / 0.1));
        for (let i = 0; i < links; i++) {
          const y = lerp(y0 + 0.04, y1, i / links) + 0.02, flat = i & 1;
          const ring = Array.from({ length: 13 }, (_, j) => {
            const a = (j / 12) * TAU, u = Math.cos(a) * 0.032, v = Math.sin(a) * 0.062;
            return [x + (flat ? 0 : u), y + v, p.c[2] + (flat ? u : 0)];
          });
          B.tube(ring, 0.012, M_GUN, 6);
        }
      }
    }
    buildDressing(B, groundAt);
    return new Float32Array(B.v);
  }

  const SET_VS = `
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNrm;
layout(location = 2) in vec4 aInfo;
uniform mat4 uPart[11];
out vec3 vPos, vLocal, vLN, vN;
out mat3 vTurn;
flat out int vMat, vPart;
out vec2 vInfo;
const vec3 MID = vec3(${PLATES.map((p) => p.c[0].toFixed(3)).join(', ')});
const vec3 SPREAD = vec3(${PLATES.map((p) => (p.w * 0.5).toFixed(3)).join(', ')});
const vec3 LUG = vec3(${PLATES.map((p) => (p.c[1] + p.h * (p.shape === 1 ? 0.92 : 1.0)).toFixed(3)).join(', ')});
void main(){
  int part = int(aInfo.y + 0.5);
  mat4 M = uPart[part];
  vec4 w = M * vec4(aPos, 1.0);
  mat3 turn = mat3(M);
  if (part >= 5 && part < 8 && int(aInfo.x + 0.5) == ${M_GUN}){
    int k = part - 5;
    vec3 top = vec3(MID[k] + (aPos.x < MID[k] ? -SPREAD[k] : SPREAD[k]), ${RAIL_Y.toFixed(3)}, ${RAIL_Z.toFixed(3)});
    vec3 run = (M * vec4(top.x, LUG[k], top.z, 1.0)).xyz - top;
    float f = (top.y - aPos.y) / (top.y - LUG[k]);
    vec3 d = normalize(run), v = cross(vec3(0.0, -1.0, 0.0), d);
    mat3 X = mat3(0.0, v.z, -v.y, -v.z, 0.0, v.x, v.y, -v.x, 0.0);
    float tw = atan(-M[0].z, M[0].x) * clamp(f, 0.0, 1.0);
    turn = (mat3(1.0) + X + X * X / (1.0 - d.y)) * mat3(cos(tw), 0.0, -sin(tw), 0.0, 1.0, 0.0, sin(tw), 0.0, cos(tw));
    w = vec4(top + run * f + turn * vec3(aPos.x - top.x, 0.0, aPos.z - top.z), 1.0);
  }
  vPos = w.xyz; vLocal = aPos; vLN = aNrm; vN = turn * aNrm; vTurn = turn;
  vMat = int(aInfo.x + 0.5); vPart = part; vInfo = aInfo.zw;
  gl_Position = uViewProj * w;
}`;
  const SHADOW_FS = `void main(){}`;

  function sageGeometry(seed, form = 'sage') {
    const R = FX.rng(seed), V = [];
    const rabbit = form === 'rabbit', gaunt = form === 'gaunt';
    const rx = rabbit ? 0.34 + R() * 0.08 : 0.44 + R() * 0.12, ry = rabbit ? 0.34 + R() * 0.07 : 0.27 + R() * 0.08, c = [0, ry * 0.74 + 0.05, 0];
    const push = (p, n, kind, tone, ao, sway) => V.push(p[0], p[1], p[2], n[0], n[1], n[2], kind, tone, ao, sway);
    const crownN = (p) => v3.norm([(p[0] - c[0]) / (rx * rx), (p[1] - c[1]) / (ry * ry) + 0.8, (p[2] - c[2]) / (rx * rx)]);
    const aoAt = (p) => clamp(0.16 + 0.84 * smoothstep(0.3, 1.05, Math.hypot((p[0] - c[0]) / rx, (p[1] - c[1]) / ry, (p[2] - c[2]) / rx)) * (0.6 + 0.4 * smoothstep(c[1] - ry, c[1] + ry * 0.6, p[1])), 0.14, 1);
    const rand3 = () => v3.norm([R() - 0.5, R() - 0.5, R() - 0.5]);
    const limb = (pts, r0, r1, tone, kind = 0) => {
      const rings = pts.map((p, i) => {
        const t = v3.norm(v3.sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]));
        const a = v3.norm(v3.cross(t, Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), b = v3.cross(t, a);
        const r = lerp(r0, r1, i / (pts.length - 1));
        return [0, 1, 2].map((k) => { const g = (k / 3) * TAU, n = v3.add(v3.scale(a, Math.cos(g)), v3.scale(b, Math.sin(g))); return [v3.add(p, v3.scale(n, r)), n]; });
      });
      for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < 3; k++) {
        const q = [rings[i][k], rings[i][(k + 1) % 3], rings[i + 1][(k + 1) % 3], rings[i + 1][k]];
        for (const j of [0, 1, 2, 0, 2, 3]) push(q[j][0], q[j][1], kind, tone, aoAt(q[j][0]) * 0.9, kind === 2 ? 0.8 : 0.25 * clamp(q[j][0][1] / 0.4, 0, 1));
      }
    };
    const leaf = (b, d, len, w, tone, kind, sway) => {
      const side = v3.norm(v3.cross(d, rand3())), t = v3.add(b, v3.scale(d, len)), m = v3.add(b, v3.scale(d, len * 0.6));
      const l = v3.add(m, v3.scale(side, w)), r = v3.sub(m, v3.scale(side, w));
      let fn = v3.norm(v3.cross(side, d));
      if (v3.dot(fn, crownN(m)) < 0) fn = v3.scale(fn, -1);
      const n = v3.norm(v3.add(v3.scale(fn, 0.45), v3.scale(crownN(m), 0.65)));
      const ao = aoAt(m);
      for (const [p, k] of [[b, 0.8], [l, 1], [t, 1.05], [b, 0.8], [t, 1.05], [r, 1]]) push(p, n, kind, tone, ao * k, sway);
    };
    const clumps = [];
    const nc = rabbit ? 24 : gaunt ? 13 : 20;
    for (let i = 0; i < nc; i++) {
      const a = i * 2.39996 + R() * 0.6, u = 1 - (i + 0.5) / nc * 1.75;
      const h = Math.max(-0.7, u), s_ = Math.sqrt(Math.max(0, 1 - h * h)), k = 0.6 + R() * 0.38;
      clumps.push({ p: [c[0] + Math.cos(a) * s_ * rx * k, Math.max(0.07, c[1] + h * ry * k), c[2] + Math.sin(a) * s_ * rx * k], r: (0.085 + R() * 0.052) * (h < -0.3 ? 0.85 : 1), tone: R() });
    }
    for (const q of clumps) {
      const root = [(R() - 0.5) * 0.08, -0.03, (R() - 0.5) * 0.08];
      const mid = v3.add([q.p[0] * 0.3 + root[0], q.p[1] * 0.55, q.p[2] * 0.3 + root[2]], v3.scale(rand3(), 0.06));
      const knee = v3.add([q.p[0] * 0.7, q.p[1] * 0.8, q.p[2] * 0.7], v3.scale(rand3(), 0.04));
      limb([root, mid, knee, q.p], 0.009 + R() * 0.006, 0.0028, R());
      for (let k = 0; k < 5; k++) {
        const d = v3.norm(v3.add(v3.sub(q.p, c), v3.scale(rand3(), 0.9))), tip = v3.add(q.p, v3.scale(d, q.r * (0.7 + 0.6 * R())));
        limb([v3.add(knee, v3.scale(v3.sub(q.p, knee), 0.5 + 0.4 * R())), v3.add(q.p, v3.scale(d, q.r * 0.4)), tip], 0.0026, 0.0011, R());
      }
      const nl = Math.round((rabbit ? 90 : gaunt ? 80 : 165) * (q.r / 0.11) ** 1.5);
      for (let i = 0; i < nl; i++) {
        const d = rand3(), k = 0.45 + 0.6 * Math.pow(R(), 0.6);
        const b = [q.p[0] + d[0] * q.r * k, Math.max(0.015, q.p[1] + d[1] * q.r * k * 0.8), q.p[2] + d[2] * q.r * k];
        const dir = v3.norm([d[0] * 0.7 + (R() - 0.5) * 0.8, 0.55 + d[1] * 0.4 + (R() - 0.5) * 0.8, d[2] * 0.7 + (R() - 0.5) * 0.8]);
        leaf(b, dir, 0.024 + R() * 0.022, 0.0036 + R() * 0.0028, clamp(q.tone * 0.7 + R() * 0.45 - 0.05, 0, 1), 1, 0.5 + 0.5 * R());
      }
      if (rabbit && q.p[1] > c[1] - 0.05) for (let i = 0; i < 46; i++) {
        const d = rand3(), b = [q.p[0] + d[0] * q.r * 0.9, q.p[1] + q.r * 0.55 + d[1] * q.r * 0.35, q.p[2] + d[2] * q.r * 0.9];
        leaf(b, v3.norm([d[0] * 0.6, 0.8 + 0.4 * R(), d[2] * 0.6]), 0.013 + R() * 0.012, 0.0052 + R() * 0.003, R(), 3, 0.8);
      }
    }
    for (let i = 0; i < (gaunt ? 22 : 5); i++) {
      const a = R() * TAU, L = rx * (0.75 + 0.45 * R()), y1 = c[1] + R() * ry * (gaunt ? 1.25 : 0.7);
      limb([[0, 0.04, 0], [Math.cos(a) * L * 0.45, y1 * 0.7, Math.sin(a) * L * 0.45], [Math.cos(a) * L, y1 + (R() - 0.3) * 0.08, Math.sin(a) * L]], 0.0045, 0.0012, 1.6);
    }
    for (let i = 0; i < 14; i++) {
      const q = clumps[Math.floor(R() * 7)], lean = [(R() - 0.5) * 0.35, 1, (R() - 0.5) * 0.35];
      const a = v3.add(q.p, v3.scale(rand3(), q.r * 0.5)), L = 0.1 + R() * 0.16, b = v3.add(a, v3.scale(v3.norm(lean), L));
      limb([a, v3.add(v3.scale(v3.add(a, b), 0.5), v3.scale(rand3(), 0.012)), b], 0.0035, 0.0015, R(), 2);
      for (let k = 0; k < 12; k++) {
        const at = v3.add(a, v3.scale(v3.sub(b, a), 0.35 + 0.65 * R()));
        leaf(at, v3.norm(v3.add(lean, rand3())), 0.012 + R() * 0.012, 0.0028, R(), 2, 0.9);
      }
    }
    return { data: new Float32Array(V), n: V.length / 10 };
  }
  const SAGE_VS = `
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNrm;
layout(location = 2) in vec4 aInfo;
layout(location = 3) in vec4 iPos;
layout(location = 4) in vec4 iRot;
uniform float uTime, uPress;
uniform vec4 uBlast;
out vec3 vPos, vN;
out vec4 vInfo;
flat out float vSeed;
void main(){
  mat2 R = mat2(iRot.x, iRot.y, -iRot.y, iRot.x);
  vec3 grow = vec3(1.0 + 0.2 * sin(iRot.w * 3.1), 0.7 + 0.64 * fract(iRot.w * 1.37 + iRot.z * 2.9), 1.0 - 0.18 * sin(iRot.w * 5.7));
  vec3 p = aPos * iPos.w * grow, n = aNrm / grow;
  p.xz = R * p.xz; n.xz = R * n.xz;
  float w = uTime * 6.2831853 / 12.0;
  float gust = 0.6 + 0.4 * sin(w * 3.0 - iPos.x * 0.21 - iPos.z * 0.13);
  float k = aInfo.w * iPos.w * gust;
  p.x += k * (0.012 * sin(w * 11.0 + iRot.w + aPos.y * 5.0) + 0.004 * sin(w * 37.0 + aPos.x * 60.0 + aPos.z * 47.0));
  p.z += k * (0.008 * sin(w * 13.0 + iRot.w * 1.7 + aPos.x * 7.0) + 0.003 * sin(w * 41.0 + aPos.y * 55.0));
  if (uPress > 0.001){
    vec2 d = iPos.xz - uBlast.xy; float r = length(d); vec2 away = d / max(r, 0.1);
    float hit = uPress * exp(-r / 5.0) * (0.35 + 0.65 * clamp(dot(away, uBlast.zw), 0.0, 1.0)) * aInfo.w * iPos.w;
    float shake = 0.75 + 0.25 * sin(w * 104.0 - r * 2.2 + iRot.w * 1.3 + aPos.y * 9.0);
    p.xz += away * hit * shake * 0.3;
    p.y -= hit * shake * 0.1;
  }
  vPos = iPos.xyz + p; vN = n; vInfo = aInfo; vSeed = iRot.z;
  gl_Position = uViewProj * vec4(vPos, 1.0);
}`;
  const SAGE_FS = `
#include <worldlight>
uniform vec3 uFlashP;
uniform float uFlashK;
in vec3 vPos, vN;
in vec4 vInfo;
flat in float vSeed;
out vec4 o;
void main(){
  vec3 n = normalize(vN), v = normalize(uCamPos - vPos);
  float kind = vInfo.x, tone = vInfo.y, ao = saturate(vInfo.z);
  vec3 alb = kind < 0.5 ? mix(vec3(0.15, 0.11, 0.082), vec3(0.24, 0.2, 0.16), saturate(tone - 0.4)) * (0.6 + 0.6 * saturate(tone))
           : kind < 1.5 ? mix(vec3(0.07, 0.092, 0.058), vec3(0.2, 0.215, 0.152), tone)
           : vec3(0.3, 0.2, 0.09) * (0.7 + 0.5 * tone);
  if (kind > 0.5 && kind < 1.5) alb *= vSeed < 0.33 ? vec3(0.9, 1.02, 0.9) : vSeed > 0.75 ? vec3(1.14, 1.04, 0.86) : vec3(1.0);
  if (kind > 2.5) alb = mix(vec3(0.34, 0.19, 0.01), vec3(0.56, 0.38, 0.03), tone);
  Surface s = Surface(alb, n, 0.5, 0.85, ao, 0.0);
  float sh = fxSunShadow(vPos, n, 1.5);
  vec3 col = fxWorldLight(s, vPos, v, sh);
  if (kind > 0.5) col += alb * uWSunColor * sh * ao * pow(saturate(dot(-v, uWSunDir) * 0.5 + 0.5), 5.0) * 0.45 * vec3(1.0, 1.05, 0.7);
  if (uFlashK > 0.0){
    vec3 L = uFlashP - vPos; float d2 = dot(L, L);
    float cast_ = 1.0; if (uFlashK > 0.04) cast_ = fxPointShadow(0, vPos, n);
    col += alb * uFlashK * vec3(9.6, 4.5, 1.6) / (d2 + 0.5) * saturate((dot(n, L * inversesqrt(d2)) + 0.6) / 1.6) * ao * cast_;
  }
  o = vec4(fxAtmos(col, uCamPos, vPos), 1.0);
}`;

  const SET_FS = `
#include <worldlight>
#include <color>
uniform mat4 uPart[11];
uniform float uHeat, uTime;
uniform vec4 uHits[48];
uniform vec4 uHitsB[48];
uniform float uNHits;
uniform vec3 uLed;
uniform vec3 uFlashP;
uniform float uFlashK;
in vec3 vPos, vLocal, vLN, vN;
in mat3 vTurn;
flat in int vMat, vPart;
in vec2 vInfo;
out vec4 o;

const vec4 GONG[3] = vec4[3](${PLATES.map((p) => `vec4(${p.c[0].toFixed(3)}, ${p.c[1].toFixed(3)}, ${p.w.toFixed(3)}, ${(p.shape === 1 ? p.h * 0.92 : p.h).toFixed(3)})`).join(', ')});

vec2 crackSeg(vec2 p, vec2 a, vec2 b, float wa, float wb, vec2 best){
  vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  float w = mix(wa, wb, h), d = length(pa - ba * h) - w * 0.5;
  return d < best.x ? vec2(d, w) : best;
}
vec2 padCracks(vec2 p){
  vec2 c = vec2(1e3, 0.0);
  c = crackSeg(p, vec2(1.98, 0.62), vec2(1.48, 0.47), 0.012, 0.008, c);
  c = crackSeg(p, vec2(1.48, 0.47), vec2(1.12, 0.15), 0.008, 0.005, c);
  c = crackSeg(p, vec2(1.12, 0.15), vec2(0.88, 0.19), 0.005, 0.002, c);
  c = crackSeg(p, vec2(1.48, 0.47), vec2(1.38, 0.9), 0.004, 0.0015, c);
  c = crackSeg(p, vec2(-1.99, -1.14), vec2(-1.46, -0.98), 0.014, 0.008, c);
  c = crackSeg(p, vec2(-1.46, -0.98), vec2(-1.02, -0.56), 0.008, 0.003, c);
  c = crackSeg(p, vec2(0.34, 1.99), vec2(0.52, 1.44), 0.009, 0.006, c);
  c = crackSeg(p, vec2(0.52, 1.44), vec2(0.38, 0.96), 0.006, 0.002, c);
  c = crackSeg(p, vec2(0.52, 1.44), vec2(0.9, 1.2), 0.003, 0.001, c);
  c = crackSeg(p, vec2(-0.28, -1.99), vec2(0.16, -1.42), 0.011, 0.006, c);
  c = crackSeg(p, vec2(0.16, -1.42), vec2(0.02, -1.02), 0.006, 0.002, c);
  c = crackSeg(p, vec2(1.3, -1.99), vec2(1.55, -1.62), 0.006, 0.002, c);
  return c;
}
float cableSeg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
float cableNear(vec2 p){
  float d = cableSeg(p, vec2(0.34, 0.53), vec2(0.6, 0.94));
  d = min(d, cableSeg(p, vec2(0.6, 0.94), vec2(0.38, 1.13)));
  d = min(d, cableSeg(p, vec2(0.38, 1.13), vec2(-0.45, 1.02)));
  d = min(d, cableSeg(p, vec2(-0.45, 1.02), vec2(-1.2, 1.25)));
  d = min(d, cableSeg(p, vec2(0.18, 0.68), vec2(0.34, 1.3)));
  d = min(d, cableSeg(p, vec2(0.34, 1.3), vec2(0.12, 1.6)));
  d = min(d, cableSeg(p, vec2(0.12, 1.6), vec2(-0.55, 1.62)));
  d = min(d, cableSeg(p, vec2(-0.55, 1.62), vec2(-1.2, 1.42)));
  return d;
}
const vec4 SG[63] = vec4[63](
  vec4(0.10, 0.25, 0.10, 0.75),
  vec4(0.10, 0.75, 0.22, 0.95),
  vec4(0.22, 0.95, 0.44, 0.95),
  vec4(0.44, 0.95, 0.56, 0.75),
  vec4(0.56, 0.75, 0.56, 0.25),
  vec4(0.56, 0.25, 0.44, 0.05),
  vec4(0.44, 0.05, 0.22, 0.05),
  vec4(0.22, 0.05, 0.10, 0.25),
  vec4(0.18, 0.74, 0.36, 0.95),
  vec4(0.36, 0.95, 0.36, 0.05),
  vec4(0.16, 0.05, 0.54, 0.05),
  vec4(0.10, 0.76, 0.22, 0.95),
  vec4(0.22, 0.95, 0.45, 0.95),
  vec4(0.45, 0.95, 0.56, 0.79),
  vec4(0.56, 0.79, 0.54, 0.60),
  vec4(0.54, 0.60, 0.10, 0.05),
  vec4(0.10, 0.05, 0.57, 0.05),
  vec4(0.10, 0.95, 0.55, 0.95),
  vec4(0.55, 0.95, 0.28, 0.57),
  vec4(0.28, 0.57, 0.47, 0.54),
  vec4(0.47, 0.54, 0.57, 0.37),
  vec4(0.57, 0.37, 0.55, 0.17),
  vec4(0.55, 0.17, 0.41, 0.05),
  vec4(0.41, 0.05, 0.10, 0.08),
  vec4(0.44, 0.05, 0.44, 0.95),
  vec4(0.44, 0.95, 0.07, 0.30),
  vec4(0.07, 0.30, 0.60, 0.30),
  vec4(0.54, 0.95, 0.14, 0.95),
  vec4(0.14, 0.95, 0.11, 0.54),
  vec4(0.11, 0.54, 0.43, 0.58),
  vec4(0.43, 0.58, 0.57, 0.41),
  vec4(0.57, 0.41, 0.55, 0.18),
  vec4(0.55, 0.18, 0.41, 0.05),
  vec4(0.41, 0.05, 0.10, 0.08),
  vec4(0.08, 0.95, 0.57, 0.95),
  vec4(0.57, 0.95, 0.24, 0.05),
  vec4(0.05, 0.05, 0.33, 0.95),
  vec4(0.33, 0.95, 0.61, 0.05),
  vec4(0.15, 0.34, 0.51, 0.34),
  vec4(0.57, 0.80, 0.44, 0.95),
  vec4(0.44, 0.95, 0.22, 0.95),
  vec4(0.22, 0.95, 0.10, 0.75),
  vec4(0.10, 0.75, 0.10, 0.25),
  vec4(0.10, 0.25, 0.22, 0.05),
  vec4(0.22, 0.05, 0.44, 0.05),
  vec4(0.44, 0.05, 0.57, 0.20),
  vec4(0.06, 0.05, 0.06, 0.95),
  vec4(0.06, 0.95, 0.33, 0.48),
  vec4(0.33, 0.48, 0.60, 0.95),
  vec4(0.60, 0.95, 0.60, 0.05),
  vec4(0.15, 0.50, 0.50, 0.50),
  vec4(0.10, 0.05, 0.10, 0.95),
  vec4(0.10, 0.95, 0.56, 0.05),
  vec4(0.56, 0.05, 0.56, 0.95),
  vec4(0.16, 0.15, 0.16, 0.44),
  vec4(0.16, 0.44, 0.27, 0.55),
  vec4(0.27, 0.55, 0.42, 0.55),
  vec4(0.42, 0.55, 0.52, 0.44),
  vec4(0.52, 0.44, 0.52, 0.15),
  vec4(0.52, 0.15, 0.42, 0.05),
  vec4(0.42, 0.05, 0.27, 0.05),
  vec4(0.27, 0.05, 0.16, 0.15),
  vec4(0.06, 0.07, 0.06, 0.071));
const ivec2 SR[18] = ivec2[18](ivec2(0, 8), ivec2(8, 3), ivec2(11, 6), ivec2(17, 7), ivec2(24, 3), ivec2(27, 7), ivec2(34, 0), ivec2(34, 2), ivec2(36, 0), ivec2(36, 0), ivec2(36, 3), ivec2(39, 7), ivec2(46, 4), ivec2(50, 1), ivec2(51, 0), ivec2(51, 3), ivec2(54, 8), ivec2(62, 1));
float stencil(vec2 p, float h, int text[16], int n, float bridge){
  float aa = max(fwidth(p.y) / h, 0.02);
  vec2 r = p / h;
  int k = int(floor(r.x / 0.86));
  if (k < 0 || k >= n || r.y < -0.15 || r.y > 1.15) return 0.0;
  vec2 uv = vec2(r.x - float(k) * 0.86, r.y);
  ivec2 rg = SR[text[k]];
  float d = 1e3;
  for (int i = rg.x; i < rg.x + rg.y; i++){
    vec4 s = SG[i];
    vec2 ba = s.zw - s.xy, pa = uv - s.xy;
    d = min(d, length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)));
  }
  float cover = 1.0 - smoothstep(0.075 - aa, 0.075 + aa, d);
  return cover * (1.0 - bridge * smoothstep(0.035, 0.015, abs(uv.y - 0.5)) * step(0.2, uv.x) * step(uv.x, 0.46));
}
float n3(vec3 p){ return vnoise(p); }
vec3 bump(vec3 n, vec3 p, float freq, float amp){
  vec3 q = p * freq;
  float c = n3(q);
  vec3 g = vec3(n3(q + vec3(0.35, 0.0, 0.0)) - c, n3(q + vec3(0.0, 0.35, 0.0)) - c, n3(q + vec3(0.0, 0.0, 0.35)) - c);
  return normalize(n - (g - n * dot(g, n)) * amp);
}
void main(){
  vec3 ng = normalize(vN), ln = normalize(vLN), q = vLocal;
  vec3 v = normalize(uCamPos - vPos);
  vec3 dpx = dFdx(vLocal), dpy = dFdy(vLocal);
  float foot = max(length(dpx), length(dpy));
  float near_ = smoothstep(0.02, 0.003, foot);
  Surface s = Surface(vec3(0.1), ln, 0.5, 0.5, 1.0, 0.0);
  vec3 emis = vec3(0.0);
  float bevel = vInfo.x;
  float big = n3(q * 3.1) * 0.6 + n3(q * 8.7) * 0.4;
  float mid = n3(q * 23.0) * 0.65 + n3(q * 61.0) * 0.35;
  float grain = n3(q * 190.0);
  vec3 up = ng;
  float dustTop = smoothstep(0.55, 0.95, ng.y) * smoothstep(0.3, 0.72, big + (mid - 0.5) * 0.6);
  float wear = 0.0, envAmt = 0.0;

  if (vMat == ${M_PAINT} || vMat == ${M_DARK}){
    vec3 base = vMat == ${M_PAINT} ? vec3(0.102, 0.112, 0.078) : vec3(0.036, 0.038, 0.043);
    if (vMat == ${M_PAINT} && vInfo.y > 0.5){
      float stripe = step(0.5, fract(atan(q.z - 0.1, q.y - 0.9) * 2.9 + q.x * 9.0));
      base = mix(vec3(0.36, 0.2, 0.018), vec3(0.016, 0.015, 0.014), stripe);
    }
    base *= 0.8 + 0.4 * big + 0.12 * (grain - 0.5) * near_;
    base = mix(base, base * vec3(1.5, 1.42, 1.22), smoothstep(0.55, 0.8, n3(q * 1.7 + 7.0)) * 0.5);
    float knocked = smoothstep(0.5, 0.75, n3(q * 3.5 + 8.0));
    wear = smoothstep(0.42, 0.62, mid + bevel * 0.3 - 0.14 + (big - 0.5) * 0.3) * bevel * knocked;
    float chips = smoothstep(0.782, 0.815, n3(q * 37.0 + 3.0) * 0.6 + n3(q * 97.0) * 0.4 + (big - 0.5) * 0.3);
    chips *= smoothstep(0.45, 0.75, n3(q * 4.0 + 21.0)) * mix(0.15, 1.0, bevel);
    wear = max(wear, chips);
    float scratch = smoothstep(0.87, 0.93, n3(vec3(q.x * 14.0, q.y * 220.0, q.z * 14.0) + big * 6.0)) * smoothstep(0.5, 0.75, n3(q * 5.0 + 11.0));
    wear = max(wear, scratch * 0.75);
    wear = max(wear, smoothstep(0.55, 0.9, bevel) * smoothstep(0.56, 0.68, n3(q * 11.0 + 2.0)) * smoothstep(0.4, 0.6, n3(q * 2.3 + 19.0)) * 0.62);
    s.albedo = mix(base, vec3(0.13, 0.072, 0.042), smoothstep(0.02, 0.3, wear));
    s.albedo = mix(s.albedo, vec3(0.125, 0.115, 0.105), smoothstep(0.45, 0.75, wear));
    s.metal = smoothstep(0.45, 0.75, wear);
    s.rough = mix(0.36 + 0.22 * mid + 0.3 * smoothstep(0.3, 0.7, n3(q * 6.5 + 31.0)), 0.42 + 0.2 * grain, s.metal);
    vec2 warp = vec2(n3(q * 3.0), n3(q * 3.0 + 7.3)) * 6.0;
    float streak = smoothstep(0.55, 0.8, n3(vec3(q.x * 30.0 + warp.x, q.y * 2.2, q.z * 30.0 + warp.y))) * (1.0 - abs(ln.y));
    s.albedo *= 1.0 - 0.12 * streak;
    if ((vPart >= 1 && vPart < 5) || vPart >= 8){
      float src = max(smoothstep(0.2, 0.02, length(q.yz - vec2(${PIVOT_H.toFixed(3)} - 0.14, 0.0))), smoothstep(0.24, 0.04, length(q.yz - vec2(1.1, 0.5))));
      float run = src * smoothstep(0.52, 0.72, n3(vec3(q.x * 9.0, q.y * 3.0, q.z * 55.0))) * (1.0 - abs(ln.y));
      s.albedo *= 1.0 - 0.55 * run;
      s.rough = mix(s.rough, 0.22, run);
    }
    float grime = smoothstep(0.85, 0.15, q.y) * smoothstep(0.35, 0.65, big);
    float film = smoothstep(0.38, 0.72, n3(q * 2.7 + 13.0) * 0.7 + n3(q * 19.0) * 0.3) * smoothstep(-0.4, 0.4, ng.y + 0.25) * (0.45 + 0.55 * smoothstep(1.6, 0.4, q.y));
    float runs = smoothstep(0.62, 0.82, n3(vec3(q.x * 42.0, q.y * 3.0, q.z * 42.0) + big * 2.0)) * (1.0 - smoothstep(0.5, 0.9, abs(ln.y)));
    s.albedo = mix(s.albedo, vec3(0.16, 0.105, 0.065), max(dustTop * 0.6, grime * 0.45) * (1.0 - s.metal * 0.6));
    s.albedo = mix(s.albedo, vec3(0.21, 0.145, 0.09), max(film * 0.34, runs * 0.22) * (1.0 - s.metal * 0.7));
    s.rough = mix(s.rough, 0.85, max(max(dustTop, grime) * 0.7, max(film, runs) * 0.55));
    s.n = bump(ln, q, 55.0, 0.11 * near_ + 0.03);
    s.ao = mix(0.62, 1.0, smoothstep(0.05, 0.9, q.y)) * (ln.y < -0.5 ? 0.6 : 1.0);
    envAmt = 0.12 + 0.5 * s.metal;
  } else if (vMat == ${M_GUN}){
    s.albedo = vec3(0.075, 0.074, 0.077) * (0.65 + 0.7 * big + 0.2 * grain);
    s.metal = 1.0; s.rough = 0.42 + 0.24 * mid;
    wear = bevel * smoothstep(0.4, 0.7, mid) * smoothstep(0.45, 0.72, n3(q * 3.5 + 8.0));
    s.albedo = mix(s.albedo, vec3(0.22, 0.21, 0.195), wear);
    float barrel_ = smoothstep(0.3, 0.45, vInfo.y);
    float dm = q.z - (${MUZZLE_Z.toFixed(3)});
    float tc = barrel_ * smoothstep(0.75, 0.25, dm + (big - 0.5) * 0.25);
    s.albedo *= mix(vec3(1.0), mix(vec3(0.72, 0.84, 1.3), vec3(1.18, 1.0, 0.8), smoothstep(0.28, 0.08, dm)), tc * 0.2);
    float soot = barrel_ * smoothstep(0.16, 0.0, dm) * (0.5 + 0.5 * mid);
    s.albedo *= 1.0 - 0.6 * soot; s.rough = mix(s.rough, 0.7, soot);
    vec2 bp = vec2(q.x, abs(q.y - ${PIVOT_H.toFixed(3)}) - ${BORE_DY.toFixed(3)});
    float axis = length(bp);
    float bore = smoothstep(0.034, 0.029, axis);
    if ((vPart == 3 || vPart == 4) && axis > 0.074 && axis < 0.084){
      float row = (-0.81 - q.z) / 0.102;
      if (row > 0.0 && row < 4.0){
        float ang = atan(bp.y, bp.x);
        float fz = (fract(row) - 0.5) * 0.102, fa = (fract(ang * 6.0 / TAU + 0.5 * mod(floor(row), 2.0)) - 0.5) * 0.083;
        float d = length(max(vec2(abs(fz) - 0.019, abs(fa) - 0.004), 0.0)) - 0.014;
        float slot = smoothstep(0.002, -0.002, d), lip = smoothstep(0.008, 0.001, abs(d - 0.003));
        s.albedo *= 1.0 - 0.9 * slot; s.ao *= 1.0 - 0.75 * slot; s.rough = mix(s.rough, 0.9, slot);
        s.albedo += vec3(0.05, 0.047, 0.043) * lip * (0.5 + mid);
      }
    }
    float prof = (0.3 + 0.7 * smoothstep(0.12, 0.42, dm)) * smoothstep(1.12, 0.42, dm);
    float h = barrel_ * prof * uHeat * (0.56 + 0.62 * big * (0.4 + n3(q * 31.0 + 3.0)) + 0.34 * (n3(q * vec3(6.0, 6.0, 9.0) + 1.0) - 0.4));
    float hot = saturate((h - 0.24) * 1.8);
    float temper = barrel_ * prof * (0.9 + 0.35 * (n3(q * vec3(5.0, 5.0, 2.5) + 3.0) - 0.5));
    s.albedo *= mix(vec3(1.0), vec3(1.2, 1.02, 0.72), smoothstep(0.42, 0.62, temper) * (1.0 - smoothstep(0.7, 0.86, temper)));
    s.albedo *= mix(vec3(1.0), vec3(0.74, 0.8, 1.14), smoothstep(0.76, 0.94, temper));
    s.rough = mix(s.rough, 0.55, hot);
    emis = blackbodyColor(850.0 + 380.0 * h) * pow(saturate(h - 0.25), 1.6) * 0.13 * vec3(1.0, 0.82, 0.6) * smoothstep(0.58, 0.82, uHeat);
    float deep = smoothstep(0.1, 0.95, axis / 0.03);
    float lands = 0.75 + 0.25 * cos(atan(bp.y, bp.x) * 6.0 + axis * 90.0);
    emis += blackbodyColor(980.0 + 330.0 * uHeat + 120.0 * deep) * bore * barrel_ * smoothstep(0.2, 0.05, dm) * uHeat * uHeat * (0.04 + 0.26 * deep * deep * lands);
    emis += blackbodyColor(880.0) * (1.0 - bore) * barrel_ * smoothstep(0.24, 0.0, dm) * uHeat * uHeat * uHeat * 0.05 * (0.5 + mid);
    s.n = bump(ln, q, 120.0, 0.018 * near_);
    envAmt = 0.6 * (1.0 - 0.4 * hot);
  } else if (vMat == ${M_BOLT}){
    s.albedo = vec3(0.32, 0.29, 0.25) * (0.55 + 0.7 * big);
    s.metal = 1.0; s.rough = 0.3 + 0.3 * mid;
    if (vPart == 8) s.albedo = vec3(0.13, 0.13, 0.135) * (0.8 + 0.4 * big);
    float rust = smoothstep(0.55, 0.75, n3(q * 17.0 + 5.0)) * step(float(vPart), 7.5);
    s.albedo = mix(s.albedo, vec3(0.16, 0.075, 0.035), rust); s.metal = 1.0 - rust * 0.8; s.rough = mix(s.rough, 0.8, rust);
    envAmt = 0.6 * s.metal;
  } else if (vMat == ${M_CHROME}){
    float film = smoothstep(0.55, 0.85, n3(q * vec3(40.0, 9.0, 40.0)));
    s.albedo = vec3(0.34, 0.335, 0.33) * (1.0 - 0.35 * film);
    s.metal = 1.0; s.rough = 0.09 + 0.2 * film;
    envAmt = 1.0;
  } else if (vMat == ${M_RUBBER}){
    float rib = 0.5 + 0.5 * sin((q.x + q.z + q.y) * 190.0);
    s.albedo = vec3(0.017, 0.017, 0.018) * (0.8 + 0.5 * mid);
    s.rough = 0.55 + 0.2 * grain; s.n = bump(ln, q, 80.0, 0.1);
    s.albedo = mix(s.albedo, vec3(0.13, 0.09, 0.06), dustTop * 0.6 + smoothstep(0.25, 0.1, q.y) * 0.4);
    s.albedo *= 0.85 + 0.3 * rib * near_;
    envAmt = 0.1;
  } else if (vMat == ${M_GLASS}){
    s.albedo = vec3(0.004, 0.006, 0.01); s.rough = 0.06; s.metal = 0.0;
    envAmt = 1.0;
  } else if (vMat == ${M_BRASS}){
    float copper = step(0.5, vInfo.y), tarn = step(0.2, vInfo.y) * (1.0 - copper);
    s.albedo = mix(vec3(0.66, 0.43, 0.16), vec3(0.55, 0.24, 0.13), copper) * (0.7 + 0.5 * big);
    s.albedo *= mix(vec3(1.0), vec3(0.92, 0.86, 0.74) * (0.8 + 0.4 * n3(q * 23.0)), tarn);
    s.metal = 1.0; s.rough = 0.3 + 0.25 * mid + 0.16 * tarn;
    envAmt = 0.55;
  } else if (vMat == ${M_CONCRETE} || vMat == ${M_HAZARD}){
    s = fxTriplanar(MAT_CONCRETE, q, ln, 1.0, dpx, dpy);
    s.albedo *= vec3(0.73, 0.71, 0.66) * (0.9 + 0.16 * hash12(vec2(step(0.0, q.x), step(0.0, q.z)) * 3.7 + 1.3));
    float pored = smoothstep(0.62, 0.46, s.ao) * (1.0 - 0.85 * smoothstep(0.55, 0.75, n3(q * 1.7 + 41.0)));
    s.albedo *= 1.0 + 0.9 * pored; s.ao = mix(s.ao, 1.0, pored);
    s.n = bump(normalize(mix(s.n, ln, 0.6)), q, 38.0, 0.07 * near_);
    s.n = bump(s.n, q, 130.0, 0.05 * near_);
    s.albedo *= 0.84 + 0.32 * n3(q * vec3(0.9, 2.0, 0.9) + 2.0);
    float mot = n3(q * 6.3 + 5.0) * 0.6 + n3(q * 17.0 + 9.0) * 0.4;
    s.albedo *= 0.78 + 0.44 * mot;
    float pit_ = smoothstep(0.72, 0.8, n3(q * 44.0 + 2.0)) * near_;
    s.albedo *= 1.0 - 0.45 * pit_; s.ao *= 1.0 - 0.3 * pit_;
    s.albedo = mix(s.albedo, s.albedo * 1.35 + 0.02, smoothstep(0.62, 0.74, n3(q * 3.3 + 23.0) * 0.7 + n3(q * 27.0) * 0.3) * 0.6);
    float st = n3(q * vec3(1.3, 1.0, 1.3)) * 0.65 + n3(q * 4.7) * 0.35;
    s.albedo *= mix(1.0, 0.66, smoothstep(0.55, 0.75, st));
    float thin = smoothstep(0.42, 0.66, n3(q * 2.1 + 13.0));
    float grit_ = n3(q * 76.0);
    s.albedo *= 1.0 + thin * near_ * (0.45 * smoothstep(0.66, 0.8, grit_) - 0.3 * smoothstep(0.34, 0.2, grit_));
    vec3 sandC = vec3(0.29, 0.168, 0.088) * (0.8 + 0.34 * n3(q * 190.0) * near_ + 0.17 * (1.0 - near_)) * (0.86 + 0.28 * n3(q * 7.0));
    if (ln.y > 0.6){
      vec2 p2 = q.xz;
      vec2 jig = (vec2(n3(vec3(p2 * 8.0, 1.0)), n3(vec3(p2 * 8.0, 7.0))) - 0.5) * 0.07 + (vec2(n3(vec3(p2 * 29.0, 2.0)), n3(vec3(p2 * 29.0, 5.0))) - 0.5) * 0.022;
      vec2 ck = padCracks(p2 + jig);
      if (ck.x < 0.03){
        float inside = smoothstep(max(foot, 0.0012), -max(foot, 0.0012), ck.x);
        float lip = smoothstep(0.013, 0.0, ck.x) * (1.0 - inside);
        vec2 g = vec2(padCracks(p2 + jig + vec2(0.003, 0.0)).x, padCracks(p2 + jig + vec2(0.0, 0.003)).x) - ck.x;
        g /= max(length(g), 1e-6);
        s.albedo = mix(s.albedo, sandC * 0.62, inside * 0.92);
        s.albedo *= 1.0 + 0.16 * lip * smoothstep(0.35, 0.75, n3(q * 23.0));
        s.ao *= 1.0 - 0.6 * inside * smoothstep(0.002, 0.007, ck.y);
        s.n = normalize(s.n - vec3(g.x, 0.0, g.y) * (lip * 0.55 + inside * 0.25));
      }
      float od = length((p2 - vec2(-0.74, 0.24)) * vec2(1.0, 1.25)) + (n3(q * 6.0) - 0.5) * 0.22 + (n3(q * 19.0) - 0.5) * 0.08;
      s.albedo *= 1.0 - 0.4 * smoothstep(0.34, 0.18, od);
      s.albedo *= 1.0 - 0.45 * smoothstep(0.17, 0.1, od);
      s.rough = mix(s.rough, 0.24, smoothstep(0.17, 0.1, od));
      for (int i = 0; i < 5; i++){
        vec2 c = vec2(-0.6, 0.45) + (vec2(hash12(vec2(float(i), 3.0)), hash12(vec2(float(i), 9.0))) - 0.5) * vec2(0.8, 0.5);
        float dr = smoothstep(0.02 + 0.014 * hash11(float(i) * 7.0), 0.008, length(p2 - c) + (n3(q * 60.0) - 0.5) * 0.012);
        s.albedo *= 1.0 - 0.6 * dr; s.rough = mix(s.rough, 0.3, dr);
      }
      vec2 m = p2 - vec2(0.02, -2.25);
      float fan = smoothstep(2.2, 0.15, length(m * vec2(1.3, 0.8)) + (n3(q * 3.7) - 0.5) * 0.9 + (n3(q * 11.0) - 0.5) * 0.4);
      float ray = n3(vec3(atan(m.x, m.y) * 13.0, length(m) * 1.2, 0.0)) * 0.7 + n3(vec3(atan(m.x, m.y) * 34.0, length(m) * 2.6, 3.0)) * 0.3;
      s.albedo *= 1.0 - 0.74 * fan * (0.45 + 0.55 * smoothstep(0.4, 0.6, ray));
      s.albedo = mix(s.albedo, s.albedo * 1.35 + 0.02, smoothstep(0.5, 0.34, ray) * fan * (1.0 - fan) * 2.0);
      s.rough = mix(s.rough, 0.7, fan * 0.5);
      float where_ = smoothstep(0.1, 0.5, p2.x) * smoothstep(1.95, 1.5, p2.x) * smoothstep(-0.2, 0.3, p2.y);
      if (where_ > 0.001){
        vec2 cell = floor(p2 * 9.0);
        for (int yy = -1; yy <= 0; yy++) for (int xx = -1; xx <= 0; xx++){
          vec2 cc = cell + vec2(float(xx), float(yy)) + step(0.5, fract(p2 * 9.0));
          float h = hash12(cc * 1.7 + 0.31);
          if (h < 0.55) continue;
          vec2 a = (cc + hash22(cc) ) / 9.0, dir = vec2(cos(h * 40.0), sin(h * 40.0)) * (0.015 + 0.04 * fract(h * 13.0));
          vec2 pa = p2 - a; float t = clamp(dot(pa, dir) / dot(dir, dir), 0.0, 1.0);
          float line_ = smoothstep(0.0028, 0.0006, length(pa - dir * t)) * sin(t * PI) * where_;
          if (fract(h * 29.0) > 0.5){ s.albedo = mix(s.albedo, vec3(0.46, 0.31, 0.12), line_ * 0.8); s.metal = max(s.metal, line_ * 0.7); s.rough = mix(s.rough, 0.38, line_); }
          else s.albedo *= 1.0 - 0.5 * line_;
        }
      }
      float rr = length(p2) + (n3(q * 9.0) - 0.5) * 0.16;
      s.albedo = mix(s.albedo, s.albedo * vec3(1.25, 0.72, 0.42), smoothstep(1.2, 1.02, rr) * smoothstep(0.45, 0.7, n3(q * 3.1 + 4.0)) * 0.8);
      float corner = length(abs(p2) - vec2(1.95)) + (n3(q * 13.0) - 0.5) * 0.14;
      float seam = min(abs(p2.x), abs(p2.y)) + (n3(q * 23.0) - 0.5) * 0.03;
      float broken = max(smoothstep(0.24, 0.17, corner), smoothstep(0.028, 0.012, seam) * smoothstep(0.55, 0.75, n3(q * 5.0 + 3.0)));
      if (broken > 0.001){
        vec3 w = worley2(p2 * 38.0);
        vec3 stone = mix(vec3(0.07, 0.06, 0.05), vec3(0.36, 0.27, 0.18), fract(w.z * 7.0)) * (0.8 + 0.4 * n3(q * 160.0));
        float pebble = smoothstep(0.55, 0.35, w.x);
        s.albedo = mix(s.albedo, mix(vec3(0.14, 0.1, 0.07), stone, pebble), broken);
        s.ao *= 1.0 - 0.3 * broken * (1.0 - pebble);
        s.n = bump(s.n, q, 90.0, 0.35 * broken);
        s.rough = mix(s.rough, 0.95, broken);
      }
      float e1 = (1.95 - p2.x) - (0.16 + 0.6 * smoothstep(0.42, 0.75, n3(vec3(p2.y * 1.9, 0.0, 4.0))));
      float e2 = (p2.y + 1.95) - (0.1 + 0.4 * smoothstep(0.45, 0.72, n3(vec3(p2.x * 2.3, 0.0, 9.0))));
      float e3 = (1.95 - max(abs(p2.x), abs(p2.y))) - 0.05;
      float ed = min(min(e1, e2), e3) + (n3(q * 9.0) - 0.5) * 0.12 + (n3(q * 29.0) - 0.5) * 0.05;
      float drift = smoothstep(0.08, -0.06, ed);
      drift = max(drift, smoothstep(0.018, 0.004, seam + (mid - 0.5) * 0.02));
      drift = max(drift, smoothstep(1.2, 1.02, length(p2) + (big - 0.5) * 0.4 + (mid - 0.5) * 0.15) * smoothstep(0.5, 0.72, n3(q * 2.3 + 31.0)));
      float grains = smoothstep(0.2, -0.02, ed) * step(0.7, n3(q * 120.0));
      drift = max(drift, grains * 0.85);
      s.albedo = mix(s.albedo, sandC, drift);
      s.rough = mix(s.rough, 0.93, drift);
      s.ao = mix(s.ao, 1.0, drift * 0.8);
      s.n = normalize(mix(s.n, bump(ln, q, 60.0, 0.45 * near_), drift));
      float scuff = smoothstep(0.64, 0.86, n3(vec3(p2.x * 2.0 + p2.y * 9.0, 0.0, p2.y * 2.0 - p2.x * 9.0))) * smoothstep(0.45, 0.7, n3(q * 1.1 + 17.0));
      s.albedo *= 1.0 + 0.3 * scuff * (1.0 - drift);
      s.ao *= 1.0 - 0.5 * smoothstep(1.25, 0.75, length(p2));
      s.ao *= 1.0 - 0.5 * smoothstep(0.09, 0.012, cableNear(p2));
    }
    if (vMat == ${M_HAZARD}){
      float stripe = step(0.5, fract((q.x + q.z) * 3.4));
      float wearN = n3(q * 9.0) * 0.45 + n3(q * 31.0) * 0.35 + n3(q * 2.2 + 5.0) * 0.45 + (grain - 0.5) * 0.2 * near_;
      float kept = smoothstep(0.7, 0.62, wearN);
      vec3 paint = mix(vec3(0.52, 0.29, 0.018), vec3(0.018), stripe) * (0.75 + 0.4 * mid) * (0.9 + 0.2 * n3(q * 90.0) * near_);
      s.albedo = mix(s.albedo, paint, kept * 0.95);
      s.rough = mix(s.rough, 0.6, kept);
      s.albedo *= 1.0 + 0.3 * smoothstep(0.6, 0.66, wearN) * smoothstep(0.7, 0.66, wearN);
    }
    envAmt = 0.05;
  } else if (vMat == ${M_PLATE}){
    int ki = vPart - 5;
    vec4 PG = GONG[ki];
    vec2 cq = q.xy - PG.xy;
    float front = step(0.5, ln.z);
    Surface st = fxTriplanar(MAT_RUST, q + vec3(float(ki) * 0.93, float(ki) * 0.37, 0.0), ln, 0.5, dpx, dpy);
    float edgeN = n3(q * 14.0 + 5.0) * 0.5 + n3(q * 41.0) * 0.32 + n3(q * 113.0) * 0.18;
    vec3 paint = ki == 1 ? vec3(0.25, 0.038, 0.018) : vec3(0.33, 0.31, 0.265);
    paint *= 0.82 + 0.22 * n3(q * 5.3) + 0.14 * n3(q * 19.0) + 0.06 * (grain - 0.5) * near_;
    float aim = smoothstep(0.128, 0.121, abs(cq.x) + abs(cq.y) + (edgeN - 0.5) * 0.012) * front;
    paint = mix(paint, (ki == 1 ? vec3(0.33, 0.31, 0.265) : vec3(0.27, 0.04, 0.018)) * (0.84 + 0.26 * n3(q * 9.0)), aim);
    float blot = n3(q * 4.3 + float(ki) * 5.0) * 0.6 + n3(q * 11.0 + 3.0) * 0.4;
    paint *= 1.0 - 0.42 * smoothstep(0.45, 0.72, blot);
    float lugs = length(vec2(abs(cq.x) - PG.z * 0.5, (cq.y - PG.w) * 0.7)) + (n3(q * 13.0) - 0.5) * 0.12;
    paint *= 1.0 - (cq.x < 0.0 ? 0.5 : 0.2) * smoothstep(0.24, 0.04, lugs);
    float spat = smoothstep(1.05, 0.15, length(cq / PG.zw) + (n3(q * 6.0) - 0.5) * 0.7);
    paint = mix(paint, vec3(0.13, 0.125, 0.122), spat * smoothstep(0.52, 0.74, n3(q * 23.0 + 9.0) * 0.6 + n3(q * 57.0) * 0.4) * 0.8);
    float rim_ = smoothstep(0.55, 1.0, max(abs(cq.x) / PG.z, abs(cq.y) / PG.w) + (n3(q * 9.0) - 0.5) * 0.25);
    float w0 = edgeN + bevel * 0.34 + rim_ * 0.07 - 0.035 + (n3(q * 2.6 + 9.0) - 0.5) * 0.14;
    float worn = smoothstep(0.69, 0.735, w0), primer = smoothstep(0.63, 0.675, w0) - worn;
    vec3 steel = mix(vec3(0.27, 0.265, 0.262), st.albedo * 1.15, 0.55) * (0.88 + 0.24 * grain);
    s.albedo = mix(paint, vec3(0.15, 0.062, 0.03), primer * 0.85);
    s.metal = 0.0; s.rough = 0.66 + 0.16 * n3(q * 11.0);
    s.albedo = mix(s.albedo, steel, worn);
    s.metal = worn * 0.7;
    s.rough = mix(s.rough, mix(0.36, 0.7, smoothstep(0.4, 0.85, st.rough)), worn);
    for (int j = -1; j <= 1; j += 2){
      float side_ = float(j);
      float lx = side_ * PG.z * 0.5, dy = PG.w - cq.y;
      float wob = (n3(vec3(cq.y * 9.0, side_, float(ki))) - 0.5) * 0.035;
      float wid = 0.024 + 0.05 * n3(vec3(cq.y * 4.5, side_ * 3.0, float(ki) + 2.0));
      float len = 0.26 + 0.44 * n3(vec3(side_ * 1.7, float(ki) * 3.1, 1.0));
      float run = smoothstep(wid, wid * 0.25, abs(cq.x - lx + wob)) * smoothstep(len, len * 0.2, dy) * step(-0.1, dy) * front;
      run *= 0.5 + 0.5 * n3(q * vec3(70.0, 13.0, 70.0));
      s.albedo = mix(s.albedo, vec3(0.19, 0.072, 0.022) * (0.75 + 0.5 * grain), run * 0.92);
      s.rough = mix(s.rough, 0.78, run); s.metal *= 1.0 - run * 0.8;
    }
    float lip = smoothstep(-PG.w * 0.5, -PG.w, cq.y + (n3(q * 17.0) - 0.5) * 0.14);
    s.albedo = mix(s.albedo, vec3(0.23, 0.15, 0.088), lip * 0.5);
    int nOld = ki == 0 ? 15 : 9;
    for (int i = 0; i < 15; i++){
      if (i >= nOld) break;
      float fi = float(i) + float(ki) * 17.0;
      float along = hash11(fi * 3.1 + 0.5) * 2.0 - 1.0, side_ = hash11(fi * 7.7 + 1.5) - 0.5;
      vec2 c = vec2(along * 0.72, along * (ki == 1 ? -0.5 : 0.55) + side_ * 0.42) * PG.zw;
      vec2 d = cq - c;
      float R = 0.012 + 0.022 * pow(hash11(fi * 11.3 + 2.5), 2.0);
      if (dot(d, d) > 30.0 * R * R) continue;
      vec2 e = rot2(hash11(fi * 2.3) * TAU) * d; e.x *= 0.45;
      float r = length(e) / R + (n3(q * 70.0 + fi) - 0.5) * 1.5 + (n3(q * 160.0 + fi) - 0.5) * 0.7;
      float smear = smoothstep(2.2, 0.7, r) * smoothstep(0.42, 0.66, n3(q * 46.0 + fi * 3.0));
      s.albedo = mix(s.albedo, ki == 0 ? vec3(0.085, 0.082, 0.085) : vec3(0.13, 0.13, 0.136), smear * 0.6 * front);
      float chip = smoothstep(0.95, 0.55, r) * front;
      s.albedo = mix(s.albedo, hash11(fi * 5.9) > (ki == 0 ? 0.3 : 0.55) ? vec3(0.17, 0.07, 0.03) : steel * 0.8, chip * (ki == 0 ? 0.85 : 0.7));
      s.metal = mix(s.metal, 0.4, chip); s.rough = mix(s.rough, 0.55, chip);
    }
    for (int i = 0; i < 48; i++){
      if (float(i) >= uNHits) break;
      vec4 H = uHits[i], B = uHitsB[i];
      if (abs(H.z - float(ki)) > 0.5) continue;
      vec2 d = q.xy - H.xy;
      float R = B.x, vis = B.w * front;
      if (vis <= 0.0 || dot(d, d) > 0.0256 * R * R) continue;
      float fr = H.w;
      float weight = mix(0.35, 1.0, fr) * vis * B.z;
      vec2 e = rot2(B.y) * d; e.y *= 1.0 + 0.3 * hash11(B.y * 7.0);
      float len = length(e), r = len / R;
      vec2 dirn = e / max(len, 1e-5);
      float jag = n3(vec3(dirn * 2.6, float(i) * 1.7 + B.y)), jag2 = n3(vec3(dirn * 9.0, float(i) * 2.3));
      vec2 sm = d - vec2(hash11(B.y * 3.1) - 0.5, -0.5) * 0.036 * R;
      float soot = smoothstep(0.085, 0.015, length(sm * vec2(1.0, 0.8)) / R + (n3(q * 47.0 + B.y) - 0.5) * 0.06);
      s.albedo *= 1.0 - (0.28 + 0.32 * fr) * soot * vis;
      s.rough = mix(s.rough, 0.85, soot * vis * 0.6);
      float spallR = (0.032 + 0.105 * jag * jag) * (1.0 + 0.35 * fr) * (0.75 + 0.5 * jag2);
      float spall = smoothstep(spallR + 0.005, spallR - 0.004, r + (n3(q * 85.0) - 0.5) * 0.042 + (n3(q * 210.0) - 0.5) * 0.018);
      vec3 bare = mix(steel * 0.9, vec3(0.27, 0.264, 0.255), (0.35 + 0.65 * fr) * smoothstep(spallR, spallR * 0.2, r)) * (0.8 + 0.4 * n3(q * 140.0));
      s.albedo = mix(s.albedo, bare, spall * vis * 0.95);
      s.metal = mix(s.metal, 0.55, spall * vis); s.rough = mix(s.rough, 0.5, spall * vis);
      float reach = 0.05 + 0.28 * jag2 * jag2 * jag2 + 0.025 * max(dirn.x, 0.0);
      float streak = smoothstep(reach, reach * 0.3, r) * smoothstep(0.46, 0.68, n3(vec3(dirn * 19.0, r * 7.0 + float(i))));
      float lead = max(smoothstep(0.02, 0.004, r + (jag2 - 0.5) * 0.026), streak * 0.85);
      vec3 leadC = mix(vec3(0.105, 0.105, 0.112), vec3(0.27, 0.265, 0.262), fr) * (0.7 + 0.6 * n3(q * 120.0)) * (ki == 1 ? 1.0 : 0.62);
      s.albedo = mix(s.albedo, leadC, lead * weight);
      s.metal = mix(s.metal, 0.22, lead * weight); s.rough = mix(s.rough, 0.8, lead * weight);
      float cw = 0.5 + 0.45 * hash11(B.y * 17.1);
      vec2 off_ = (vec2(hash11(B.y * 23.0), hash11(B.y * 29.0)) - 0.5) * 0.008;
      float rc = length(e - off_) / R;
      float crater = smoothstep(0.048 * cw, 0.018 * cw, rc + (n3(q * 90.0) - 0.5) * 0.034 + (jag2 - 0.5) * 0.02);
      vec2 pdir = vec2(cos(B.y * 3.7), sin(B.y * 3.7));
      float pa = atan(e.y, e.x) * (3.0 + floor(hash11(B.y * 5.3) * 4.0)) / TAU + jag;
      float petalL = (0.008 + 0.022 * n3(vec3(floor(pa) * 7.3, float(i), 1.0))) * (0.15 + 1.2 * hash11(B.y * 11.7));
      float petal = smoothstep(petalL, petalL * 0.4, r - 0.052 * cw) * step(0.048 * cw, r) * smoothstep(0.52, 0.2, abs(fract(pa) - 0.5)) * smoothstep(0.1, 0.6, dot(dirn, pdir));
      s.albedo = mix(s.albedo, vec3(0.28, 0.265, 0.25), petal * vis * 0.85);
      s.metal = mix(s.metal, 0.55, petal * vis); s.rough = mix(s.rough, 0.52, petal * vis);
      float lipR = smoothstep(0.076 * cw, 0.052 * cw, rc + (jag2 - 0.5) * 0.05) * (1.0 - crater) * smoothstep(0.46, 0.72, jag);
      s.albedo = mix(s.albedo, vec3(0.34, 0.33, 0.31), lipR * vis * 0.85);
      s.metal = mix(s.metal, 0.8, lipR * vis); s.rough = mix(s.rough, 0.34, lipR * vis);
      s.albedo = mix(s.albedo, vec3(0.17, 0.158, 0.148), crater * vis * 0.62);
      s.rough = mix(s.rough, 0.6, crater * vis); s.metal *= 1.0 - 0.6 * crater * vis;
      s.ao *= 1.0 - 0.34 * crater * vis;
      vec2 dn2 = d / max(length(d), 1e-5);
      s.n = normalize(s.n + vec3(dn2, 0.0) * (smoothstep(0.094, 0.064, rc) * smoothstep(0.036, 0.064, rc) * 0.16 - smoothstep(0.06, 0.01, rc + (jag - 0.5) * 0.02) * 0.5) * vis);
      emis += blackbodyColor(1350.0) * smoothstep(0.026, 0.004, r) * pow(fr, 20.0) * 1.1 * front;
    }
    s.n = normalize(bump(s.n, q, 30.0, 0.05) + (st.n - ln) * worn * 0.3);
    envAmt = 0.14 + 0.4 * s.metal;
  } else if (vMat == ${M_RUST}){
    s = fxTriplanar(MAT_RUST, q, ln, 0.6, dpx, dpy);
    s.albedo *= 0.7;
    if (vInfo.y > 0.5){
      float on = max(smoothstep(0.6, 0.9, ln.y) * smoothstep(0.34, 0.62, n3(q * 3.3) * 0.6 + n3(q * 14.0) * 0.4), smoothstep(0.55, 0.75, n3(q * 6.0 + 4.0)) * 0.7);
      s.albedo = mix(s.albedo * 0.8, vec3(0.3, 0.16, 0.078) * (0.85 + 0.3 * grain), on);
      s.metal *= 1.0 - on;
      s.rough = mix(s.rough, 0.93, on);
    }
    s.albedo = mix(s.albedo, vec3(0.3, 0.28, 0.25), bevel * smoothstep(0.5, 0.75, mid));
    envAmt = 0.15 * s.metal;
  } else if (vMat == ${M_LED}){
    s.albedo = vec3(0.02);
    emis = uLed;
  } else if (vMat == ${M_HOLE}){
    s.albedo = vec3(0.006); s.rough = 0.9; s.ao = 0.2;
  } else if (vMat == ${M_CAN}){
    vec3 base = vec3(0.082, 0.09, 0.042) * (0.8 + 0.4 * big + 0.12 * (grain - 0.5) * near_);
    base = mix(base, base * vec3(1.6, 1.45, 1.2), smoothstep(0.5, 0.8, n3(q * 2.3 + 4.0)) * 0.6);
    float chip = smoothstep(0.72, 0.77, n3(q * 19.0) * 0.6 + n3(q * 47.0) * 0.4 + bevel * 0.1);
    float scuff = smoothstep(0.66, 0.8, n3(q * vec3(30.0, 190.0, 30.0))) * smoothstep(0.5, 0.75, n3(q * 6.0 + 2.0));
    s.albedo = mix(base, vec3(0.2, 0.17, 0.11), scuff * 0.5);
    s.albedo = mix(s.albedo, vec3(0.14, 0.06, 0.025) * (0.6 + 0.8 * grain), chip);
    s.rough = 0.48 + 0.24 * mid;
    float dust = max(dustTop * 0.75, smoothstep(0.55, 0.8, n3(q * vec3(13.0, 4.0, 13.0))) * 0.4);
    s.albedo = mix(s.albedo, vec3(0.22, 0.13, 0.068), dust);
    s.rough = mix(s.rough, 0.9, dust);
    s.n = bump(ln, q, 70.0, 0.08 * near_);
    envAmt = 0.14;
  } else if (vMat == ${M_WOOD}){
    bool wall = abs(ln.y) < 0.7;
    vec3 t = wall ? normalize(vec3(-ln.z, 0.0, ln.x) + 1e-4) : vec3(1.0, 0.0, 0.0);
    float al = dot(q, t), ac = wall ? q.y : q.z;
    float g = mix(0.5, vnoise2(vec2(al * 2.2, ac * 60.0 + vnoise2(vec2(al * 5.0, ac * 9.0)) * 2.0)), smoothstep(0.02, 0.006, foot));
    vec3 c = mix(vec3(0.058, 0.036, 0.022), vec3(0.14, 0.096, 0.06), smoothstep(0.3, 0.7, g)) * (0.85 + 0.3 * mix(0.5, vnoise2(vec2(al * 7.0, ac * 160.0)), near_));
    c *= (0.84 + 0.32 * n3(q * vec3(6.0, 14.0, 6.0) + 3.0)) * (0.86 + 0.28 * hash12(vec2(floor(q.y * 9.5), floor(dot(q, t) * 1.3))));
    vec2 kn = vec2(al * 7.0, ac * 22.0), kc = floor(kn);
    float knot = step(0.82, hash12(kc + 17.0)) * smoothstep(0.34, 0.14, length((kn - kc - 0.5) * vec2(1.0, 1.3))) * near_;
    c = mix(c, vec3(0.04, 0.022, 0.012), knot * 0.75);
    c = mix(c, vec3(luma(c)) * vec3(1.12, 1.07, 1.03), smoothstep(0.35, 0.75, n3(q * 3.0 + 9.0)) * 0.85);
    float check = smoothstep(0.035, 0.008, abs(vnoise2(vec2(al * 3.0, ac * 40.0 + 11.0)) - 0.5)) * smoothstep(0.52, 0.68, n3(q * 6.0)) * near_;
    s.albedo = c * (1.0 - 0.7 * check);
    s.ao *= 1.0 - 0.45 * check;
    s.rough = 0.86;
    s.n = bump(ln, q, 70.0, 0.14 * near_);
    s.albedo = mix(s.albedo, vec3(0.24, 0.14, 0.07), dustTop * 0.6);
  } else if (vMat == ${M_SIGN}){
    bool board = vInfo.y > 0.65 && vInfo.y < 0.75;
    vec3 paint = (vInfo.y < 0.5 ? vec3(0.36, 0.045, 0.02) : board ? vec3(0.34, 0.29, 0.21) : vec3(0.56, 0.51, 0.4)) * (0.82 + 0.3 * n3(q * 7.0));
    float g = vnoise2(vec2((q.x + q.z) * 4.0, q.y * 95.0));
    float flake = smoothstep(0.6, 0.65, n3(q * 13.0) * 0.55 + n3(q * 41.0) * 0.3 + g * 0.25 + bevel * 0.14 - (vInfo.y > 0.5 ? 0.07 : 0.0));
    if (board) flake = max(flake, smoothstep(0.71, 0.77, n3(q * 5.0 + 7.0)));
    s.albedo = mix(paint, vec3(0.2, 0.15, 0.105) * (0.55 + 0.9 * g), flake);
    s.albedo = mix(s.albedo, vec3(0.2, 0.11, 0.055), smoothstep(0.55, 0.85, n3(q * vec3(19.0, 2.5, 19.0))) * 0.4);
    if (board){
      float hole = smoothstep(0.81, 0.85, n3(q * 17.0 + 3.0));
      s.albedo = mix(s.albedo, vec3(0.012, 0.008, 0.006), hole);
      s.ao *= 1.0 - 0.6 * hole;
    }
    s.rough = mix(0.6, 0.9, flake);
    s.n = bump(ln, q, 60.0, 0.12 * near_);
  } else if (vMat == ${M_CLOTH}){
    vec3 c = (vInfo.y < 0.5 ? vec3(0.6, 0.12, 0.012) : vec3(0.62, 0.56, 0.45)) * (0.84 + 0.32 * n3(q * vec3(9.0, 30.0, 9.0)));
    c = mix(c, vec3(0.24, 0.14, 0.075), smoothstep(0.5, 0.82, n3(q * 4.0)) * 0.4);
    s.albedo = c; s.rough = 0.82;
    s.n = bump(ln, q, 34.0, 0.4);
    emis = c * uWSunColor * 0.035 * saturate(dot(-ln, uWSunDir));
  } else if (vMat == ${M_INK}){
    int text = int(floor((vInfo.x + 1.0) / 10.0));
    vec2 uv = vec2(vInfo.x - float(text) * 10.0, vInfo.y);
    float cover; vec3 ink;
    if (text == 0){
      int t[16] = int[16](3, 0, 12, 12, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14);
      cover = stencil(uv - vec2(0.009, 0.0), 0.05, t, 4, 0.0); ink = vec3(0.27, 0.2, 0.07);
    } else if (text == 1){
      int t[16] = int[16](2, 5, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14);
      cover = stencil(uv - vec2(0.115, 0.025), 0.22, t, 2, 0.0); ink = vec3(0.022, 0.017, 0.015);
    } else {
      int t[16] = int[16](10, 11, 13, 3, 0, 14, 15, 16, 17, 14, 0, 4, 1, 7, 14, 14);
      cover = stencil(uv - vec2(0.002, 0.0), 0.03, t, 14, 0.0); ink = vec3(0.4, 0.38, 0.3);
    }
    float wear = smoothstep(0.56, 0.74, n3(q * 23.0) * 0.6 + n3(q * 71.0) * 0.4);
    cover *= 1.0 - (text == 1 ? 0.45 : 0.0) * wear;
    if (cover < 0.35) discard;
    if (text != 1 && n3(q * 57.0) * 0.6 + n3(q * 130.0) * 0.4 > (text == 2 ? 0.72 : 0.66)) discard;
    s.albedo = ink * (0.8 + 0.4 * n3(q * 31.0)) * (text == 1 ? 1.0 : 1.0 - 0.55 * wear); s.rough = 0.6;
    bevel = 0.0;
  }
  vec3 nx_ = dFdx(vN), ny_ = dFdy(vN);
  float kv = (dot(nx_, nx_) + dot(ny_, ny_)) / max(dot(vN, vN), 1e-6);
  s.rough = sqrt(s.rough * s.rough + min(0.45, 2.2 * kv));

  s.n = normalize(vTurn * s.n);
  float sh = fxSunShadow(vPos, ng, 1.8);
  vec3 col = fxWorldLight(s, vPos, v, sh) + emis;
  if (((vPart >= 1 && vPart <= 4) || vPart >= 8) && uWPointCol[0].r > 0.0){
    vec3 L0 = uWPointPos[0].xyz - vPos; float w0 = uWPointPos[0].w, d20 = dot(L0, L0) + w0 * w0 + 1e-4;
    float wide = sqrt(saturate(s.rough * s.rough + w0 / (2.0 * sqrt(d20))));
    float sh0 = fxPointShadow(0, vPos, s.n);
    col -= (sh0 - 0.25 * mix(1.0, sh0, smoothstep(0.8, 2.4, length(L0)))) * shadeGGX(s.n, v, normalize(L0), s.albedo * (1.0 - s.metal), wide, mix(vec3(0.04), s.albedo, s.metal)) * uWPointCol[0].rgb / d20 * mix(1.0, s.ao, 0.5);
  }
  if (envAmt > 0.0){
    vec3 r = reflect(-v, s.n);
    vec3 env = r.y > -0.05 ? fxSkyBase(normalize(vec3(r.x, max(r.y, 0.02), r.z))) : uWAmbGround * 0.9;
    if (vMat == ${M_CHROME}){
      env = mix(uWAmbGround * 0.55, vec3(0.075, 0.032, 0.022), smoothstep(-0.3, -0.04, r.y));
      env = mix(env, fxSkyBase(normalize(vec3(r.x, max(r.y, 0.05), r.z))) * 0.85, smoothstep(0.2, 0.36, r.y));
    }
    env = mix(env, (uWAmbSky + uWAmbGround) * 0.6, saturate(s.rough * 1.2));
    vec3 f0 = mix(vec3(0.04), s.albedo, s.metal);
    vec3 F = f0 + (max(vec3(1.0 - s.rough), f0) - f0) * pow(1.0 - saturate(dot(s.n, v)), 5.0);
    col += env * F * envAmt * s.ao;
  }
  if (vMat == ${M_CHROME}){
    vec3 rc = reflect(-v, s.n);
    vec2 hc = rc.xz / max(length(rc.xz), 1e-4);
    vec2 sd = uWSunDir.xz / max(length(uWSunDir.xz), 1e-4);
    float toSun = dot(hc, sd), aside = hc.x * sd.y - hc.y * sd.x;
    float stripe = smoothstep(0.45, 0.95, toSun) + 0.55 * smoothstep(0.55, 0.97, 0.95 * aside - 0.31 * toSun);
    col *= 0.42 + 1.3 * stripe;
  }
  if (uFlashK > 0.0 && ((vPart >= 1 && vPart <= 4) || vPart >= 8)){
    vec3 L = uFlashP - vPos; float d2 = dot(L, L); vec3 l = L * inversesqrt(d2);
    float cast_ = 1.0; if (uFlashK > 0.04) cast_ = mix(1.0, fxPointShadow(0, vPos, s.n), smoothstep(0.08, 0.4, dot(s.n, l)) * smoothstep(0.8, 2.4, sqrt(d2)));
    vec3 E = uFlashK * vec3(19.0, 8.8, 3.0) / (d2 + 0.9) * (0.62 + 0.38 * cast_);
    float glint = 0.25 + 0.75 * smoothstep(0.05, 0.9, d2);
    vec3 f0 = mix(vec3(0.04), s.albedo, s.metal);
    float nl_ = dot(s.n, l);
    float w = saturate((nl_ + 0.08) / 1.08) + 0.035 * saturate(0.6 - 0.6 * s.n.y);
    col += (s.albedo * (1.0 - s.metal) + f0 * s.metal * 0.32) * E * w * s.ao;
    col += shadeGGX(s.n, v, l, vec3(0.0), max(s.rough, 0.34), f0) * E * 1.4 * glint;
    col += f0 * E * pow(1.0 - saturate(dot(s.n, v)), 4.0) * saturate(nl_ * 0.95 + 0.05) * (0.6 + 0.9 * bevel * smoothstep(0.012, 0.003, foot)) * s.ao * glint * saturate(1.0 - 2.5 * min(kv, 0.4));
  }
  float graze = 1.0 - saturate(dot(s.n, v));
  col += uWAmbSky * pow(graze, 4.0) * 0.13 * s.ao * (1.0 - 0.6 * saturate(bevel));
  float sunLit = saturate(dot(s.n, uWSunDir) * 0.6 + 0.4);
  col += uWSunColor * sunLit * pow(graze, 4.0) * (0.01 + s.albedo * 0.1) * s.ao * sh * (1.0 - 0.8 * saturate(bevel));
  col += s.albedo * vec3(0.34, 0.19, 0.11) * saturate(dot(s.n, vec3(0.74, -0.12, 0.66))) * s.ao * (1.0 - s.metal) * 0.9;
  if (vPart >= 1 && vPart <= 4 || vPart >= 8)
    col += vec3(0.5, 0.26, 0.12) * 0.42 * pow(graze, 3.0) * s.ao * (1.0 - 0.7 * saturate(bevel));
  if ((vPart < 5 || vPart >= 8) && vMat != ${M_CONCRETE} && vMat != ${M_HAZARD}){
    float fill = saturate(dot(s.n, vec3(0.6, 0.68, 0.42)) * 0.8 + 0.2);
    col += s.albedo * (1.0 - s.metal) * vec3(0.045, 0.06, 0.1) * fill * fill * s.ao;
  }
  o = vec4(fxAtmos(col, uCamPos, vPos), 1.0);
}`;

  const NMARK = 40;
  const STRATA_GLSL = `
vec3 bedColor(float t){
  vec3 c = mix(vec3(0.17, 0.052, 0.033), vec3(0.37, 0.112, 0.046), smoothstep(0.02, 0.36, t));
  c = mix(c, vec3(0.5, 0.2, 0.074), smoothstep(0.34, 0.62, t));
  return mix(c, vec3(0.6, 0.37, 0.19), smoothstep(0.7, 0.96, t));
}
void canyonRock(inout Surface s, vec3 p, vec3 ng, vec3 aux, float grain, float far_){
  float shale = step(aux.x, 0.0), tk = abs(aux.x);
  float su = p.x + p.z * 0.83;
  vec3 c = bedColor(tk + 0.26 * (vnoise(p * vec3(0.23, 0.6, 0.23)) - 0.5) + 0.34 * (vnoise(vec3(su * 0.62 / far_, p.y * 0.95, su * 0.11 + 13.0)) - 0.5));
  c *= 0.84 + 0.32 * smoothstep(0.25, 0.75, vnoise(vec3(su * 0.19, p.y * 0.42, 8.0)));
  c = mix(c, c * vec3(1.18, 0.82, 0.62), smoothstep(0.55, 0.82, vnoise(p * 0.37 + 4.0)) * 0.7);
  c = mix(c, vec3(luma(c)) * vec3(1.34, 1.2, 1.04), smoothstep(0.64, 0.88, vnoise(p * 0.61 + 9.0)) * 0.34);
  float tilt = step(0.5, fract(tk * 7.3)) * 0.24 - 0.12;
  float lam = vnoise2(vec2((p.y + su * tilt) * 15.0 / far_, su * 0.7 / far_));
  c *= mix(0.87 + 0.26 * lam, 0.66 + 0.7 * vnoise2(vec2(p.y * 29.0 / far_, su * 2.1 / far_)), shale);
  float vert = 1.0 - smoothstep(0.4, 0.8, abs(ng.y));
  float sw = su + ((vnoise(vec3(su * 2.6, p.y * 1.9, 7.0)) - 0.5) * 0.42 + (vnoise(vec3(su * 9.0, p.y * 4.4, 2.0)) - 0.5) * 0.11) * far_;
  float run = vnoise(vec3(sw * 1.6 / far_, p.y * 0.14, 3.0)) * 0.6 + vnoise(vec3(sw * 5.8 / far_, p.y * 0.36, 1.0)) * 0.4;
  float drip = (0.5 + 3.6 * smoothstep(0.2, 0.8, vnoise(vec3(sw * 3.1 / far_, p.y * 0.05, 9.0)))) * far_;
  float streak = smoothstep(0.45, 0.76, run + 0.14 * smoothstep(1.4, 0.0, aux.z)) * smoothstep(drip, 0.05 * drip, aux.z) * vert * (1.0 - shale);
  streak *= 0.55 + 0.45 * smoothstep(0.25, 0.65, vnoise(vec3(su * 7.0, p.y * 2.3, 4.0) / far_));
  c = mix(c, vec3(0.05, 0.024, 0.018), streak * 0.8);
  s.rough = mix(s.rough, 0.58, streak);
  c = mix(c, vec3(0.66, 0.33, 0.14) * (0.84 + 0.32 * vnoise(p * 9.0)), aux.y * 0.62);
  float cr = smoothstep(0.024, 0.006, abs(vnoise(vec3(su * 2.3 / far_, p.y * 0.2 / far_, 5.0)) - 0.5)) * smoothstep(0.46, 0.66, vnoise(p * 0.9 / far_)) * smoothstep(0.4, 0.62, vnoise(p * vec3(2.6, 1.1, 2.6) / far_ + 17.0));
  c *= 1.0 - (far_ > 1.5 ? 0.16 : 0.5) * cr * (1.0 - shale);
  vec3 wp = p / far_ + 0.13 * vec3(vnoise(p * 3.1 / far_), vnoise(p * 3.7 / far_ + 5.0), vnoise(p * 2.9 / far_ + 9.0));
  float fine_ = smoothstep(52.0, 26.0, length(p - uCamPos) / far_);
  float web = smoothstep(0.022, 0.004, abs(vnoise(wp * vec3(3.6, 5.2, 3.6)) - 0.5)) * smoothstep(0.42, 0.62, vnoise(wp * 1.3 + 2.0)) * smoothstep(0.34, 0.58, vnoise(wp * 5.7 + 29.0)) * (far_ > 1.5 ? 0.15 : 1.0);
  float pits = smoothstep(0.7, 0.82, vnoise(wp * 9.0)) * smoothstep(0.6, 0.78, vnoise(wp * 0.9 + 7.0)) * (0.35 + 0.65 * fine_) * (far_ > 1.5 ? 0.4 : 1.0);
  float paleK = smoothstep(0.22, 0.5, luma(c));
  c *= (1.0 - 0.32 * web) * (1.0 - (0.3 - 0.17 * paleK) * pits);
  c *= 1.0 + 0.26 * (vnoise(wp * 13.0) - 0.5) * fine_;
  vec3 bq = wp * 6.0;
  float b0 = vnoise(bq);
  vec3 bg = vec3(vnoise(bq + vec3(0.35, 0.0, 0.0)), vnoise(bq + vec3(0.0, 0.35, 0.0)), vnoise(bq + vec3(0.0, 0.0, 0.35))) - b0;
  s.n = normalize(s.n - (bg - ng * dot(bg, ng)) * (0.25 + 0.55 * smoothstep(0.35, 0.72, vnoise(wp * 1.1 + 4.0))));
  vec3 fq = wp * vec3(1.5, 2.3, 1.5) + 31.0;
  float r0 = abs(vnoise(fq) - 0.5);
  vec3 rg = vec3(abs(vnoise(fq + vec3(0.07, 0.0, 0.0)) - 0.5), abs(vnoise(fq + vec3(0.0, 0.07, 0.0)) - 0.5), abs(vnoise(fq + vec3(0.0, 0.0, 0.07)) - 0.5)) - r0;
  float facet = smoothstep(0.3, 0.65, vnoise(wp * 0.8 + 11.0)) * (far_ > 1.5 ? 0.5 : 1.0);
  s.n = normalize(s.n - (rg - ng * dot(rg, ng)) * (11.0 * facet));
  c *= 1.0 - 0.34 * facet * smoothstep(0.035, 0.005, r0) * smoothstep(0.42, 0.62, vnoise(wp * 2.1 + 3.0));
  s.albedo = c * grain;
  s.ao *= 1.0 - 0.22 * shale - (far_ > 1.5 ? 0.08 : 0.22) * cr - 0.2 * web - (0.25 - 0.13 * paleK) * pits;
}
`;
  const ROCK_VS = `
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNrm;
layout(location = 2) in vec4 aInfo;
out vec3 vPos, vN;
out float vCav;
out vec3 vBed;
void main(){ vPos = aPos; vN = aNrm; vCav = aInfo.x; vBed = aInfo.yzw; gl_Position = uViewProj * vec4(aPos, 1.0); }`;
  const ROCK_FS = `
#include <worldlight>
#include <color>
uniform vec4 uMark[${NMARK}];
uniform vec4 uMarkA[${NMARK}];
uniform float uNMark;
float scarDepth(vec2 e, float seed, float R, out float spall, out float pit){
  float h1 = hash11(seed * 13.7), h2 = hash11(seed * 29.3), h3 = hash11(seed * 41.9), h4 = hash11(seed * 57.1);
  vec2 q = rot2((h1 - 0.5) * 0.8) * (e - vec2(h2 - 0.5, h3 - 0.5) * R * 0.2);
  q += (vec2(vnoise2(q * 11.0 + seed * 7.0), vnoise2(q * 11.0 + seed * 13.0)) - 0.5) * 0.085;
  vec2 ab = R * vec2(0.5 + 0.2 * h4, 0.3 + 0.14 * h2);
  float dd = length(q / ab) + (vnoise2(q * 21.0 + seed * 3.0) - 0.5) * 0.55 + (vnoise2(q * 57.0) - 0.5) * 0.18;
  spall = smoothstep(1.05, 0.92, dd);
  float rp = h3 < 0.15 ? 0.0 : 0.046 + 0.04 * h2;
  float dp = length(q - vec2(h4 - 0.5, h1 - 0.5) * ab * 0.6) * (1.0 + (vnoise2(q * 37.0 + seed) - 0.5) * 0.6);
  pit = smoothstep(max(rp, 0.001) * 1.2, max(rp, 0.001) * 0.4, dp) * step(0.001, rp);
  return spall * (0.013 + 0.016 * smoothstep(1.0, 0.2, dd)) + pit * (0.022 + rp * 0.7);
}
in vec3 vPos, vN;
in float vCav;
in vec3 vBed;
out vec4 o;
${STRATA_GLSL}
void main(){
  vec3 p = vPos;
  vec3 ng = normalize(vN);
  vec3 v = normalize(uCamPos - p);
  vec3 dpx = dFdx(p), dpy = dFdy(p);
  Surface s = fxTriplanar(MAT_SANDSTONE, p, ng, 1.15, dpx, dpy);
  Surface big = fxTriplanar(MAT_ROCK, p, ng, 3.4, dpx, dpy);
  s.n = normalize(s.n + (big.n - ng) * 0.7);
  float grain = clamp(luma(s.albedo) / 0.24, 0.6, 1.36) * clamp(0.55 + 0.45 * luma(big.albedo) / 0.17, 0.72, 1.14);
  canyonRock(s, p, ng, vBed, grain, 1.0);
  float shelf = smoothstep(0.55, 0.85, ng.y + (s.height - 0.5) * 0.3);
  float foot = smoothstep(1.5, 0.2, p.y + (vnoise(p * 1.9) - 0.5) * 0.9);
  s.albedo = mix(s.albedo, vec3(0.36, 0.17, 0.075) * (0.8 + 0.4 * vnoise(p * 9.0)), max(shelf, foot * mix(0.45, 1.0, smoothstep(0.2, 0.65, ng.y))) * 0.8);
  s.ao *= vCav;
  vec3 emis = vec3(0.0);
  vec3 tx = normalize(cross(vec3(0.0, 1.0, 0.0), ng) + vec3(1e-4, 0.0, 0.0)), ty = cross(ng, tx);
  vec3 L3 = vec3(dot(uWSunDir, tx), dot(uWSunDir, ty), dot(uWSunDir, ng));
  for (int i = 0; i < ${NMARK}; i++){
    if (float(i) >= uNMark) break;
    vec4 M = uMark[i];
    vec3 d = p - M.xyz;
    float R = M.w;
    if (dot(d, d) > R * R * 8.0 || abs(dot(d, ng)) > R) continue;
    vec4 A = uMarkA[i];
    float vis = A.w;
    vec2 e = vec2(dot(d, tx), dot(d, ty));
    float below = -e.y - 0.05;
    float lean = e.x - (A.z - 0.5) * below * 0.7 + (vnoise(vec3(below * 5.0, A.z * 23.0, 0.0)) - 0.5) * 0.14 * (0.4 + below);
    float fallLen = R * (1.2 + 1.8 * fract(A.z * 7.3));
    float fall = step(0.0, below) * smoothstep(fallLen, fallLen * 0.25, below) * smoothstep(0.045 + below * 0.2, 0.008, abs(lean))
      * (0.3 + 0.9 * vnoise(vec3(e.x * 34.0, e.y * 3.0, A.z * 9.0)));
    s.albedo = mix(s.albedo, s.albedo * 1.3 + vec3(0.045, 0.024, 0.01), saturate(fall) * (0.2 + 0.4 * A.x) * vis);
    if (dot(e, e) > R * R * 0.75) continue;
    float paleBed = smoothstep(0.26, 0.36, luma(s.albedo));
    {
      float ln_ = length(e), th_ = atan(e.y, e.x) + A.z * TAU;
      float tongue = vnoise(vec3(cos(th_) * 2.6, sin(th_) * 2.6, A.z * 17.0));
      float side_ = 0.65 + 0.35 * cos(th_ * 1.0 - 1.7);
      float ray = vnoise(vec3(cos(th_) * 5.5, sin(th_) * 5.5, ln_ * 4.0 + A.z * 9.0));
      float splash = smoothstep(R * (0.3 + 0.75 * tongue * side_), R * 0.12, ln_) * smoothstep(0.45, 0.72, ray * 0.65 + tongue * 0.45);
      s.albedo = mix(s.albedo, mix(s.albedo * 1.55 + vec3(0.085, 0.052, 0.03), s.albedo * vec3(0.82, 0.62, 0.46), paleBed), splash * (0.25 + 0.45 * A.x) * vis);
    }
    float spall, pit, s2, p2;
    float D = scarDepth(e, A.z, R, spall, pit);
    scarDepth(e + vec2(0.0, 0.035), A.z, R, s2, p2);
    s.albedo = mix(s.albedo, s.albedo * 1.3 + vec3(0.07, 0.04, 0.02), s2 * (1.0 - spall) * paleBed * 0.8 * vis);
    float len = length(e), th = atan(e.y, e.x), crack = 0.0;
    for (int k = 0; k < 2; k++){
      float tk = hash11(A.z * 91.0 + float(k) * 7.7) * TAU;
      float da = atan(sin(th - tk), cos(th - tk)) * len + (vnoise(vec3(len * 23.0, float(k), A.z * 5.0)) - 0.5) * 0.055;
      crack = max(crack, smoothstep(0.009, 0.002, abs(da)) * smoothstep(R * 0.66, R * 0.3, len));
    }
    s.albedo *= 1.0 - 0.45 * crack * (1.0 - spall) * vis;
    if (D <= 0.0004) continue;
    float Dx = scarDepth(e + vec2(0.008, 0.0), A.z, R, s2, p2), Dy = scarDepth(e + vec2(0.0, 0.008), A.z, R, s2, p2);
    vec3 fw = worley2(e * 14.0 + A.z * 31.0);
    vec2 facet = (vec2(hash11(fw.z * 7.3 + 0.1), hash11(fw.z * 13.1 + 0.7)) - 0.5) * spall * (1.0 - pit);
    s.n = normalize(mix(s.n, ng, spall * 0.65 * vis) + (tx * ((Dx - D) / 0.008 + facet.x * 0.9) + ty * ((Dy - D) / 0.008 + facet.y * 0.9)) * vis);
    float occ = 0.0;
    if (L3.z > 0.02){
      float lxy = max(length(L3.xy), 1e-4); vec2 ld = L3.xy / lxy; float rise = L3.z / lxy;
      for (int k = 1; k <= 4; k++){
        float sk = 0.011 * float(k);
        occ = max(occ, smoothstep(0.0, 0.005, D - sk * rise - scarDepth(e + ld * sk, A.z, R, s2, p2)));
      }
    }
    vec3 inner = (s.albedo * vec3(2.05, 1.78, 1.48) + vec3(0.08, 0.042, 0.018)) * (0.68 + 0.55 * fw.z) * (0.8 + 0.4 * vnoise2(e * 47.0 + A.z * 9.0));
    inner = mix(inner, vec3(0.34, 0.135, 0.055) * (0.7 + 0.55 * fw.z), paleBed);
    s.albedo = mix(s.albedo, inner, spall * vis * mix(0.48 + 0.48 * A.x, 0.76 + 0.22 * A.x, paleBed));
    s.albedo *= 1.0 - min(0.42 + 0.22 * paleBed, (0.3 + 0.25 * paleBed) * occ + (0.2 + 0.3 * paleBed) * pit) * vis;
    s.albedo = mix(s.albedo, s.albedo * 1.35 + vec3(0.05, 0.03, 0.016), pit * (1.0 - occ) * smoothstep(0.0, 0.02, -e.y + 0.02) * 0.6 * vis);
    s.rough = mix(s.rough, 0.92, spall * vis);
    s.ao = mix(s.ao, 1.0, spall * vis * 0.5) * (1.0 - 0.28 * pit * vis);
  }
  float sh = fxSunShadow(p, ng, 3.0);
  vec3 col = fxWorldLight(s, p, v, sh) + emis;
  o = vec4(fxAtmos(col, uCamPos, p), 1.0);
}`;

  const wallDisp = (u, y, sd, out) => (vn(u * 0.17, y * 0.05, 121 + sd) - 0.5) * 3.4 + (vn(u * 0.43, y * 0.12, 122 + sd) - 0.5) * 1.3
    - smoothstep(0.82, 1.0, 1 - Math.abs(vn(u * 0.31 + 4, y * 0.07, 123 + sd) * 2 - 1)) * 1.3
    + strata(u, y, 200 + sd * 40, 1, out) + smoothstep(2.2, -0.4, y) * 1.5 - Math.max(0, y - 7.6) * 0.75;
  function buildFace() {
    const x0 = -21, x1 = 14, y0 = -0.8, y1 = 12;
    const verts = [], idx = [];
    const grid = (nu, nv, at, out, cavity) => {
      const base = verts.length / 10;
      const pos = new Float32Array((nu + 1) * (nv + 1) * 3), info = new Float32Array((nu + 1) * (nv + 1) * 3), aux = [0.6, 0, 1];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        pos.set(at(i / nu, j / nv, aux), (j * (nu + 1) + i) * 3);
        info.set(aux, (j * (nu + 1) + i) * 3);
      }
      const id = (i, j) => (clamp(j, 0, nv) * (nu + 1) + clamp(i, 0, nu)) * 3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const k = id(i, j), a = id(i - 1, j), b = id(i + 1, j), c = id(i, j - 1), d = id(i, j + 1);
        let n = v3.norm(v3.cross([pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]], [pos[d] - pos[c], pos[d + 1] - pos[c + 1], pos[d + 2] - pos[c + 2]]));
        if (!(n[0] === n[0])) n = out;
        if (v3.dot(n, out) < -0.35) n = v3.scale(n, -1);
        let cav = 1;
        if (cavity) {
          let around = 0;
          for (const [di, dj] of [[7, 0], [-7, 0], [0, 5], [0, -5], [4, 4], [-4, -4], [4, -4], [-4, 4]]) around += pos[id(i + di, j + dj) + 2];
          cav = clamp(1 - Math.max(0, around / 8 - pos[k + 2]) * 1.6, 0.4, 1);
        }
        verts.push(pos[k], pos[k + 1], pos[k + 2], n[0], n[1], n[2], cav, info[k], info[k + 1], info[k + 2]);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
        const len = (p, q) => { const m = (p - base) * 3, n = (q - base) * 3; return (pos[m] - pos[n]) ** 2 + (pos[m + 1] - pos[n + 1]) ** 2 + (pos[m + 2] - pos[n + 2]) ** 2; };
        if (len(a, d) < len(b, c)) idx.push(a, b, d, a, d, c);
        else idx.push(a, b, c, b, d, c);
      }
    };
    grid(560, 236, (u, v, aux) => { const x = lerp(x0, x1, u), y = lerp(y0, y1, v); return [x, y, faceZ(x, y, aux)]; }, [0, 0, 1], true);
    for (const [xe, sd] of [[x0, -1], [x1, 1]]) {
      grid(110, 100, (u, v, aux) => {
        const y = lerp(y0, y1, v), back = faceZ(xe, y1), zf = Math.max(faceZ(xe, y), back);
        const z = lerp(zf, back, Math.pow(u, 1.35));
        return [xe + sd * wallDisp(z, y, sd + 1, aux) * smoothstep(0, 1.8, zf - z), y, z];
      }, [sd, 0, 0], false);
    }
    grid(70, 30, (u, v) => { const x = lerp(x0, x1, u), y = lerp(y0, y1, v); return [x, y, faceZ(x, y1)]; }, [0, 0, -1], false);
    return { verts: new Float32Array(verts), idx: new Uint32Array(idx) };
  }

  const PIECE_VS = `
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNrm;
layout(location = 2) in vec4 iPos;
layout(location = 3) in vec4 iQuat;
layout(location = 4) in vec4 iInfo;
out vec3 vPos, vN, vLocal;
out vec4 vInfo;
vec3 rot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  vec3 squash = vec3(1.0, iInfo.z > 0.0 ? iInfo.z : 1.0, iInfo.w > 0.0 ? iInfo.w : 1.0);
  vPos = iPos.xyz + rot(iQuat, aPos * squash * iPos.w);
  vN = rot(iQuat, aNrm / squash); vLocal = aPos; vInfo = iInfo;
  gl_Position = uViewProj * vec4(vPos, 1.0);
}`;
  const CASE_FS = `
#include <worldlight>
uniform vec3 uFlashP;
uniform float uFlashK;
in vec3 vPos, vN, vLocal;
in vec4 vInfo;
out vec4 o;
void main(){
  vec3 n = normalize(vN), v = normalize(uCamPos - vPos);
  float tarn = vnoise(vec3(vLocal.xy * 62.0, vLocal.z * 11.0) + vInfo.y * 30.0), fine = vnoise(vec3(vLocal.xy * 210.0, vLocal.z * 38.0) + vInfo.y * 7.0);
  float foot = length(fwidth(vLocal));
  fine = mix(0.5, fine, smoothstep(0.0036, 0.0014, foot));
  tarn = mix(0.5, tarn, smoothstep(0.0095, 0.0045, foot));
  float old_ = step(vInfo.x, -0.5) * clamp(0.02 + 1.4 * fract(vInfo.y * 7.0), 0.0, 1.0);
  Surface s = Surface(vec3(0.74, 0.5, 0.2), n, 0.5, 0.3, 1.0, 1.0);
  float lot = fract(vInfo.y * 3.7);
  s.albedo *= lot < 0.22 ? vec3(0.92, 0.74, 0.62) : lot > 0.82 ? vec3(0.9, 1.02, 1.14) : vec3(1.0);
  s.albedo *= mix(vec3(0.74, 0.66, 0.58), vec3(1.04), smoothstep(0.3, 0.68, tarn)) * (0.93 + 0.14 * fine);
  s.albedo *= 1.0 - 0.3 * step(vLocal.z, -0.078) * step(0.5, fract(vLocal.z * 260.0)) * smoothstep(0.0016, 0.0008, fwidth(vLocal.z));
  float band = smoothstep(0.014, 0.004, abs(vLocal.z + 0.064 + (tarn - 0.5) * 0.012)) + smoothstep(0.026, 0.008, abs(vLocal.z - 0.03 + (tarn - 0.5) * 0.03)) * 0.45;
  s.albedo *= 1.0 - 0.36 * saturate(band);
  float soot = smoothstep(0.06, 0.105, vLocal.z) * (0.45 + 0.55 * tarn);
  float own = vInfo.x >= 0.0 ? fract(vInfo.y * 13.71) : 1.0, film = 0.0;
  if (vInfo.x >= 0.0){
    s.albedo *= mix(vec3(0.46, 0.39, 0.33), vec3(1.1, 1.06, 1.0), own);
    film = smoothstep(0.35, 0.95, n.y * 0.6 + tarn * 0.8 - 0.25) * step(0.55, fract(vInfo.y * 7.31));
    s.albedo = mix(s.albedo, vec3(0.24, 0.15, 0.085), film * 0.55);
  }
  float bore = step(length(vLocal.xy), 0.0195) * step(0.05, vLocal.z);
  float live_ = step(vInfo.x, -0.1) * step(-0.5, vInfo.x);
  soot *= 1.0 - live_; bore *= 1.0 - live_;
  s.albedo *= (1.0 - 0.7 * soot) * (1.0 - 0.85 * bore);
  s.albedo = mix(s.albedo, s.albedo * vec3(0.46, 0.35, 0.25), old_ * 0.85);
  float verd = smoothstep(0.66, 0.8, vnoise(vec3(vLocal.xy * 90.0, vLocal.z * 30.0) + vInfo.y * 11.0)) * old_ * smoothstep(0.011, 0.006, foot);
  s.albedo = mix(s.albedo, vec3(0.045, 0.085, 0.066), verd * 0.7);
  float dusty = smoothstep(0.1, 0.9, n.y + (tarn - 0.5) * 0.8) * old_;
  s.albedo = mix(s.albedo, vec3(0.2, 0.13, 0.08), dusty * 0.6);
  float litter = step(vInfo.x, -0.5);
  float powder = litter * smoothstep(-0.2, 0.9, n.y + (fine - 0.5) * 1.2) * (0.35 + 0.65 * fract(vInfo.y * 5.3));
  s.albedo = mix(s.albedo, vec3(0.21, 0.135, 0.08), powder * 0.62);
  s.metal = 1.0 - 0.65 * dusty - 0.5 * verd - 0.3 * powder;
  s.rough = 0.22 + 0.16 * fine + 0.14 * (1.0 - own) + 0.3 * film + 0.3 * soot + 0.4 * old_ + 0.3 * bore + litter * (0.1 + 0.16 * fract(vInfo.y * 11.3));
  vec3 nx_ = dFdx(n), ny_ = dFdy(n);
  s.rough = sqrt(s.rough * s.rough + min(0.3, 1.5 * (dot(nx_, nx_) + dot(ny_, ny_))));
  float sh = fxSunShadow(vPos, n, 1.5);
  vec3 col = fxWorldLight(s, vPos, v, sh);
  vec3 r = reflect(-v, n);
  vec3 sk = fxSkyBase(normalize(vec3(r.x, max(r.y, 0.04), r.z)));
  sk = mix(sk, vec3(luma(sk)), 0.55);
  vec3 env = mix(uWAmbGround * 0.7, sk * 1.25, smoothstep(-0.12, 0.3, r.y));
  col += env * s.albedo * 0.4 * (1.0 - 0.8 * old_) * (1.0 - 0.45 * litter) * (1.0 - bore);
  float polish = (1.0 - old_) * (1.0 - 0.6 * litter) * (1.0 - bore) * (1.0 - soot) * (1.0 - 0.6 * film);
  col *= mix(1.0, 0.5 + 0.5 * sqrt(saturate(dot(n, v))), polish);
  col += fxSkyBase(normalize(vec3(r.x, 0.03, r.z))) * s.albedo * 1.1 * exp(-sq((r.y - 0.09) / 0.1)) * polish;
  col += vec3(1.0, 0.3, 0.05) * max(vInfo.x, 0.0) * max(vInfo.x, 0.0) * 0.04 * soot;
  if (uFlashK > 0.0){
    vec3 L = uFlashP - vPos; float d2 = dot(L, L); vec3 l = L * inversesqrt(d2);
    float cast_ = 1.0; if (uFlashK > 0.04) cast_ = mix(1.0, fxPointShadow(0, vPos, n), smoothstep(0.08, 0.4, dot(n, l)));
    vec3 E = uFlashK * vec3(9.6, 4.5, 1.6) / (d2 + 0.5) * (0.35 + 0.65 * cast_);
    vec3 f0 = mix(vec3(0.04), s.albedo, s.metal);
    col += (s.albedo * (1.0 - s.metal) + f0 * s.metal * 0.5) * E * sq(saturate((dot(n, l) + 0.35) / 1.35)) * (1.0 - bore);
    col += shadeGGX(n, v, l, vec3(0.0), max(s.rough, 0.22), f0) * E * 1.2 * (1.0 - bore);
  }
  o = vec4(fxAtmos(col, uCamPos, vPos), 1.0);
}`;
  const CHIP_FS = `
#include <worldlight>
in vec3 vPos, vN, vLocal;
in vec4 vInfo;
out vec4 o;
void main(){
  vec3 n = normalize(vN), v = normalize(uCamPos - vPos);
  vec3 dpx = dFdx(vPos), dpy = dFdy(vPos);
  if (vInfo.x > -0.5){
    vec3 flat_ = normalize(cross(dpx, dpy));
    n = normalize(mix(n, dot(flat_, v) < 0.0 ? -flat_ : flat_, 0.7));
  }
  Surface s = fxTriplanar(MAT_SANDSTONE, vPos * 1.0 + vInfo.y * 3.0, n, 0.35, dpx, dpy);
  if (vInfo.x > 1.5){
    float steps_ = floor((vInfo.x - 2.0) * 0.5), t = vInfo.x - 2.0 - 2.0 * steps_;
    vec3 c = mix(vec3(0.17, 0.052, 0.033), vec3(0.37, 0.112, 0.046), smoothstep(0.02, 0.36, t));
    c = mix(c, vec3(0.5, 0.2, 0.074), smoothstep(0.34, 0.62, t));
    c = mix(c, vec3(0.5, 0.29, 0.14), smoothstep(0.7, 0.96, t));
    float grain_ = clamp(luma(s.albedo) / 0.17, 0.65, 1.25);
    float fresh = smoothstep(0.3, 0.6, vnoise(vLocal * 2.6 + vInfo.y * 17.0));
    s.albedo = c * min(grain_, 1.05) * (0.72 + 0.3 * vInfo.y) * (1.0 + 0.22 * fresh);
    s.albedo = mix(s.albedo, vec3(0.3, 0.15, 0.07) * grain_, steps_ / 8.0 * 0.45);
    s.rough = 0.9; s.metal = 0.0;
  } else if (vInfo.x > -0.5){
    float grain_ = clamp(luma(s.albedo) / 0.17, 0.6, 1.3);
    s.albedo = mix(vec3(0.2, 0.082, 0.038), vec3(0.37, 0.17, 0.075), vInfo.y * vInfo.y) * grain_ * (1.0 + vInfo.x * 0.35);
    float fresh = smoothstep(0.3, 0.6, vnoise(vLocal * 2.6 + vInfo.y * 17.0)) * smoothstep(0.15, 0.55, vInfo.x);
    s.albedo = mix(s.albedo, vec3(0.55, 0.28, 0.13) * grain_, fresh * 0.6);
    float pale = smoothstep(0.55, 0.75, fract(vInfo.y * 7.31)) * smoothstep(0.15, 0.55, vInfo.x);
    s.albedo = mix(s.albedo, vec3(0.68, 0.45, 0.27) * grain_, pale * (0.45 + 0.35 * fresh));
    s.rough = 0.9; s.metal = 0.0;
  } else {
    vec3 c = vInfo.x > -1.5 ? vec3(0.2, 0.2, 0.21) : vInfo.x > -2.5 ? vec3(0.36, 0.075, 0.028) : vec3(0.45, 0.43, 0.37);
    s.albedo = c * (0.7 + 0.6 * vInfo.y);
    s.metal = vInfo.x > -1.5 ? 0.75 : 0.0;
    s.rough = 0.42;
  }
  s.n = normalize(s.n);
  vec3 col = fxWorldLight(s, vPos, v, fxSunShadow(vPos, n, 1.5));
  o = vec4(fxAtmos(col, uCamPos, vPos), 1.0);
}`;

  function caseGeometry() {
    const B = new Builder();
    B.lathe([0, 0, -0.11], [0, 0, 1], [[0, 0], [0.028, 0], [0.031, 0.004], [0.031, 0.012], [0.024, 0.016], [0.024, 0.026], [0.03, 0.03], [0.03, 0.15], [0.022, 0.176], [0.022, 0.214], [0.024, 0.218], [0.017, 0.218], [0.017, 0.17], [0, 0.17]], 20, 0);
    const n = B.v.length / 10, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), idx = new Uint32Array(n);
    for (let i = 0; i < n; i++) { pos.set(B.v.slice(i * 10, i * 10 + 3), i * 3); nor.set(B.v.slice(i * 10 + 3, i * 10 + 6), i * 3); idx[i] = i; }
    return { positions: pos, normals: nor, indices: idx };
  }

  const BELT_PITCH = 0.068;
  const BELT = (() => {
    const pts = bez([-0.56, 0.95, 0.07], [-0.56, 1.62, 0.07], [-0.4, 1.68, 0.09], [-0.25, 1.43, 0.11], 96);
    const len = [0];
    for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + v3.len(v3.sub(pts[i], pts[i - 1])));
    const at = (d) => {
      let i = 1;
      while (i < pts.length - 1 && len[i] < d) i++;
      const f = sat((d - len[i - 1]) / (len[i] - len[i - 1]));
      return [[0, 1, 2].map((k) => lerp(pts[i - 1][k], pts[i][k], f)), v3.norm(v3.sub(pts[i], pts[i - 1]))];
    };
    return { at, length: len[len.length - 1] };
  })();
  function beltGeometry(phase) {
    const B = new Builder();
    B.part = 2;
    const Z = [0, 0, 1];
    for (let i = 0; i < 64 && (i + phase) * BELT_PITCH <= BELT.length; i++) {
      const [p, tan] = BELT.at((i + phase) * BELT_PITCH);
      const side = v3.norm(v3.cross(Z, tan));
      B.lathe([p[0], p[1], p[2] - 0.114], [0, 0, -1], [[0.021, 0, 1], [0.021, 0.014, 1], [0.019, 0.034, 1], [0.013, 0.058, 1], [0.005, 0.074, 1], [0, 0.077, 1]], 14, M_BRASS);
      for (const dz of [-0.06, 0.045]) {
        B.lathe([p[0], p[1], p[2] + dz], [0, 0, -1], [[0.0305, 0], [0.0345, 0.002], [0.0345, 0.022], [0.0305, 0.024]], 14, M_GUN);
        B.box(v3.add(v3.add(p, v3.scale(tan, BELT_PITCH * 0.5)), v3.add(v3.scale(side, -0.012), [0, 0, dz - 0.012])), [0.007, BELT_PITCH * 0.5, 0.01], 0.003, M_GUN, [side, tan, Z]);
      }
    }
    return new Float32Array(B.v);
  }
  function beltChute() {
    const B = new Builder();
    B.part = 2;
    const Z = [0, 0, 1];
    for (const dz of [-0.082, 0.072]) {
      const rail = [];
      for (let i = 0; i <= 24; i++) {
        const [p, tan] = BELT.at((0.2 + 0.76 * (i / 24)) * BELT.length);
        rail.push(v3.add(v3.add(p, v3.scale(v3.norm(v3.cross(Z, tan)), -0.038)), [0, 0, dz]));
      }
      B.tube(rail, 0.0085, M_GUN, 8);
    }
    for (let d = BELT_PITCH * 0.5; d < BELT.length - 0.03; d += BELT_PITCH) {
      const [p, tan] = BELT.at(d);
      if (p[1] < 1.3) continue;
      const side = v3.norm(v3.cross(Z, tan)), u = [side, tan, Z];
      for (const o of [0.046, -0.044]) B.box(v3.add(p, v3.add(v3.scale(side, o), [0, 0, -0.022])), [0.006, 0.019, 0.138], 0.003, M_PAINT, u);
      for (const dz of [-0.163, 0.119]) B.box(v3.add(p, [0, 0, dz]), [0.049, 0.019, 0.007], 0.003, M_PAINT, u);
    }
    B.box([-0.56, 1.2, 0.07], [0.048, 0.035, 0.17], 0.012, M_PAINT);
    B.box([-0.27, 1.45, 0.09], [0.055, 0.045, 0.17], 0.012, M_DARK);
    return new Float32Array(B.v);
  }

  const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const qaxis = (ax, ang) => { const s = Math.sin(ang / 2), n = v3.norm(ax); return [n[0] * s, n[1] * s, n[2] * s, Math.cos(ang / 2)]; };
  const qnorm = (q) => { const l = Math.hypot(...q); return q.map((x) => x / l); };
  const beltQuat = (m) => {
    const cx = v3.scale(xdir(m, [1, 0, 0]), -1), cy = xdir(m, [0, 1, 0]), cz = v3.scale(xdir(m, [0, 0, 1]), -1);
    const [m00, m10, m20] = cx, [m01, m11, m21] = cy, [m02, m12, m22] = cz, tr = m00 + m11 + m22;
    let q;
    if (tr > 0) { const k = 2 * Math.sqrt(tr + 1); q = [(m21 - m12) / k, (m02 - m20) / k, (m10 - m01) / k, k / 4]; }
    else if (m00 > m11 && m00 > m22) { const k = 2 * Math.sqrt(1 + m00 - m11 - m22); q = [k / 4, (m01 + m10) / k, (m02 + m20) / k, (m21 - m12) / k]; }
    else if (m11 > m22) { const k = 2 * Math.sqrt(1 + m11 - m00 - m22); q = [(m01 + m10) / k, k / 4, (m12 + m21) / k, (m02 - m20) / k]; }
    else { const k = 2 * Math.sqrt(1 + m22 - m00 - m11); q = [(m02 + m20) / k, (m12 + m21) / k, k / 4, (m10 - m01) / k]; }
    return qnorm(q);
  };
  const rot = (q, v) => {
    const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
    return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
  };
  const qnlerp = (a, b, f) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; return qnorm(a.map((x, i) => lerp(x, b[i] * s, f))); };

  function flight(rnd, p, v, spin, floorAt, radius, bounce, restQ, q0 = null, grip = 0.62) {
    const path = [];
    let q = q0 ? qnorm(q0) : qnorm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]);
    let w = spin.slice(), still = 0;
    const dt = 1 / 240;
    for (let i = 0; i < 240 * 3.2; i++) {
      v[1] -= 9.8 * dt;
      p = v3.add(p, v3.scale(v, dt));
      const floor = floorAt(p[0], p[2]) + radius;
      if (p[1] <= floor) {
        p[1] = floor;
        if (v[1] < -0.6) {
          v = [v[0] * grip + (rnd() - 0.5) * 0.5, -v[1] * bounce, v[2] * grip + (rnd() - 0.5) * 0.5];
          w = [(rnd() - 0.5) * 16, (rnd() - 0.5) * 12, (rnd() - 0.5) * 16];
        } else {
          v = [v[0] * 0.975, 0, v[2] * 0.975];
          w = v3.scale(w, 0.96);
          still++;
        }
      }
      const wl = v3.len(w);
      if (wl > 0.01) q = qnorm(qmul(qaxis(w, wl * dt), q));
      if (still > 0) q = qnlerp(q, restQ, Math.min(1, still / 260) * 0.09);
      if (still > 110) { v = v3.scale(v, 0.95); w = v3.scale(w, 0.95); }
      if (i % 4 === 0) path.push([p[0], p[1], p[2], q[0], q[1], q[2], q[3]]);
    }
    const end = path[path.length - 1];
    end[3] = restQ[0]; end[4] = restQ[1]; end[5] = restQ[2]; end[6] = restQ[3];
    for (let k = 1; k < 30; k++) {
      const s = path[path.length - 1 - k], f = 1 - k / 30, qq = qnlerp([s[3], s[4], s[5], s[6]], restQ, f);
      s[3] = qq[0]; s[4] = qq[1]; s[5] = qq[2]; s[6] = qq[3];
    }
    return path;
  }
  const sample = (path, a) => {
    const k = a * 60, i = Math.min(Math.floor(k), path.length - 1), j = Math.min(i + 1, path.length - 1), f = Math.min(1, k - i);
    const A = path[i], B = path[j];
    return { p: [lerp(A[0], B[0], f), lerp(A[1], B[1], f), lerp(A[2], B[2], f)], q: qnlerp([A[3], A[4], A[5], A[6]], [B[3], B[4], B[5], B[6]], f) };
  };

  const WN = 96, WLIFE = 2.4;
  const WISP_VS = `
#include <camera>
layout(location = 0) in vec4 iPos;
layout(location = 1) in vec2 iData;
uniform vec3 uRight, uUp;
out vec3 vPos;
out vec2 vUV;
flat out vec3 vD;
void main(){
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vPos = iPos.xyz + (uRight * c.x + uUp * c.y) * iPos.w;
  vUV = c; vD = vec3(iData, iPos.w);
  gl_Position = uViewProj * vec4(vPos, 1.0);
}`;
  const WISP_FS = `
#include <common>
#include <camera>
#include <scenedepth>
uniform mediump sampler3D uPuffNoise;
uniform vec3 uSunDir, uSunCol, uAmbSky, uFlashPos, uFlashCol;
uniform float uT;
in vec3 vPos;
in vec2 vUV;
flat in vec3 vD;
out vec4 o;
void main(){
  float r2 = dot(vUV, vUV);
  if (r2 > 1.0) discard;
  vec3 q = (vPos - vec3(0.125, 0.25, 0.0) * uT) * 2.0;
  vec4 n1 = texture(uPuffNoise, q + vD.y * 0.37);
  vec4 n2 = texture(uPuffNoise, q * 2.0 + (n1.gbg - 0.5) * 1.3);
  vec4 n3 = texture(uPuffNoise, q * 4.7 + (n2.gbg - 0.5) * 2.2);
  float grain = mix(0.6, smoothstep(0.34, 0.82, n2.r * 0.5 + n1.r * 0.2 + n3.r * 0.3), smoothstep(0.02, 0.09, vD.z));
  float d = exp(-r2 * 2.6) * (1.0 - smoothstep(0.65, 1.0, r2)) * grain * 1.8;
  float soft = saturate((sceneDistance(gl_FragCoord.xy / uViewport) - length(vPos - uCamPos)) / 0.15);
  float alpha = saturate(d * vD.x) * soft;
  if (alpha < 0.002) discard;
  vec3 V = normalize(vPos - uCamPos);
  float scatter = pow(saturate(dot(V, uSunDir)), 3.0);
  vec3 F = uFlashPos - vPos;
  vec3 sun_ = mix(vec3(dot(uSunCol, vec3(0.3, 0.6, 0.1))), uSunCol, 0.6);
  vec3 col = vec3(0.19, 0.17, 0.152) * (uAmbSky * 0.9 + sun_ * (0.4 + 1.1 * scatter) + uFlashCol * 0.011 / (dot(F, F) + 0.5));
  o = vec4(col * alpha, alpha);
}`;

  const PN = 64;
  function bakePuffNoise() {
    const rnd = FX.rng(90211);
    const lattice = (n) => Float32Array.from({ length: n * n * n }, () => rnd());
    const sampler = (n) => {
      const L = lattice(n), at = (x, y, z) => L[((z % n) * n + (y % n)) * n + (x % n)];
      const sm = (t) => t * t * (3 - 2 * t);
      return (u, v, w) => {
        const x = u * n, y = v * n, z = w * n, i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
        const a = sm(x - i), b = sm(y - j), c = sm(z - k);
        return lerp(lerp(lerp(at(i, j, k), at(i + 1, j, k), a), lerp(at(i, j + 1, k), at(i + 1, j + 1, k), a), b),
          lerp(lerp(at(i, j, k + 1), at(i + 1, j, k + 1), a), lerp(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), a), b), c);
      };
    };
    const octs = [sampler(4), sampler(8), sampler(16), sampler(32)], g = sampler(3), h = sampler(3);
    const raw = new Float32Array(PN * PN * PN * 3);
    let sum = 0, sq_ = 0;
    for (let k = 0, m = 0; k < PN; k++) for (let j = 0; j < PN; j++) for (let i = 0; i < PN; i++, m++) {
      const u = i / PN, v = j / PN, w = k / PN;
      const n = octs[0](u, v, w) * 0.53 + octs[1](u, v, w) * 0.27 + octs[2](u, v, w) * 0.13 + octs[3](u, v, w) * 0.07;
      raw[m * 3] = n; raw[m * 3 + 1] = g(u, v, w); raw[m * 3 + 2] = h(u, v, w);
      sum += n; sq_ += n * n;
    }
    const count = PN * PN * PN, mean = sum / count, dev = Math.sqrt(sq_ / count - mean * mean);
    const data = new Uint8Array(count * 4);
    for (let m = 0; m < count; m++) {
      data[m * 4] = Math.round(clamp(0.5 + (raw[m * 3] - mean) / dev * 0.15, 0, 1) * 255);
      data[m * 4 + 1] = Math.round(raw[m * 3 + 1] * 255);
      data[m * 4 + 2] = Math.round(raw[m * 3 + 2] * 255);
      data[m * 4 + 3] = 255;
    }
    return data;
  }
  const PUFF_VS = `
#include <camera>
layout(location = 0) in vec4 iPos;
layout(location = 1) in vec4 iCol;
layout(location = 2) in vec4 iInfo;
layout(location = 3) in vec4 iAxis;
layout(location = 4) in vec4 iGround;
uniform float uPxScale;
out vec3 vPos;
flat out vec3 vC, vM0, vM1, vM2;
flat out vec4 vCol, vInfo;
flat out float vRad, vWisp, vPix, vFloor;
void main(){
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  float R = iPos.w;
  bool long_ = dot(iAxis.xyz, iAxis.xyz) > 0.25;
  vec3 e0 = long_ ? normalize(iAxis.xyz) : vec3(0.0, 1.0, 0.0);
  float st = long_ ? max(abs(iInfo.w), 1.0) : 1.0;
  float flat_ = iInfo.w < 0.0 ? 0.55 : 1.0;
  vec3 e1 = normalize(cross(e0, abs(e0.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 e2 = cross(e0, e1);
  vM0 = e0 / (R * st); vM1 = e1 / R; vM2 = e2 / (R * flat_);
  vec3 toCam = uCamPos - iPos.xyz; float dist = length(toCam); vec3 n = toCam / max(dist, 1e-4);
  vec3 ax = e0 - n * dot(e0, n); float al = length(ax);
  vec3 r = al > 0.05 ? ax / al : normalize(cross(n, vec3(0.0, 1.0, 0.0)) + vec3(1e-4, 0.0, 0.0));
  vec3 u = cross(n, r);
  float big = R * st;
  float grow = min(2.5, dist / sqrt(max(dist * dist - big * big, dist * dist * 0.16)));
  vPos = iPos.xyz + (r * c.x * R * mix(1.0, st, al) + u * c.y * R) * grow * 1.08;
  vC = iPos.xyz; vCol = iCol; vInfo = iInfo; vRad = R; vWisp = iAxis.w;
  vFloor = iGround.x;
  vPix = R * uPxScale / max(dist, 0.3);
  gl_Position = uViewProj * vec4(vPos, 1.0);
}`;
  const PUFF_FS = `
#include <common>
#include <camera>
#include <scenedepth>
uniform mediump sampler3D uNoise, uCurl;
uniform vec3 uSunDir, uSunCol, uAmbSky, uAmbGround;
uniform vec4 uLPos[3], uLCol[3];
in vec3 vPos;
flat in vec3 vC, vM0, vM1, vM2;
flat in vec4 vCol, vInfo;
flat in float vRad, vWisp, vPix, vFloor;
out vec4 o;
uniform highp sampler2DShadow uShadowMap;
uniform mat4 uShadowVP;
uniform vec4 uShadowInfo;
uniform float uPuffJit;
float sunAt(vec3 p){
  vec4 c = uShadowVP * vec4(p, 1.0);
  vec3 q = c.xyz / c.w * 0.5 + 0.5;
  if (uShadowInfo.w <= 0.0 || any(lessThan(q.xy, vec2(0.0))) || any(greaterThan(q.xy, vec2(1.0))) || q.z > 1.0) return 1.0;
  return textureLod(uShadowMap, vec3(q.xy, q.z - uShadowInfo.z), 0.0);
}

vec3 gSeed;
float gWisp; bool gRough, gDust, gGas;
vec3 gWorld;
float gSt;
uniform float uClock;
float dens(vec3 u, bool fine){
  float r2 = dot(u, u);
  if (r2 >= 1.0) return 0.0;
  float age_ = smoothstep(0.0, 2.4, vInfo.y);
  vec3 q = u * 0.3 + gSeed;
  vec3 w = textureLod(uCurl, q * 0.8 + vec3(0.0, -vInfo.y * (gDust ? 0.13 : 0.03), 0.0), 0.0).xyz - 0.5;
  vec3 uw = u + w * (0.6 + 0.35 * gWisp + 0.25 * age_) * (gGas ? 1.95 : gRough ? 1.45 : gDust ? 0.85 : 1.0);
  vec3 un = gDust ? vec3(uw.x * gSt, uw.yz) : uw;
  float b = textureLod(uNoise, un * 0.4 + gSeed.zxy + vec3(0.0, -vInfo.y * (gDust ? 0.09 : 0.02), 0.0), 0.0).g - 0.48;
  float d = (1.0 - length(uw)) * (1.12 - 0.4 * age_ - 0.3 * gWisp) + b * (3.5 + 1.4 * age_ + 0.8 * gWisp) - 0.08 * age_;
  if (gRough) d += (textureLod(uNoise, uw * 2.1 + gSeed.yxz, 0.0).r - 0.56) * (gGas ? 0.75 : 2.2);
  if (gDust) d += (textureLod(uNoise, un * 2.4 + gSeed.yxz, 0.0).r - 0.54) * 1.25;
  if (fine) d += gGas ? (textureLod(uNoise, uw * 1.25 + gSeed.yzx, 0.0).b - 0.5) * 0.65 : (textureLod(uNoise, un * 1.25 + gSeed.yzx, 0.0).g - 0.48) * (1.5 + 0.6 * age_);
  if (fine && !gGas && (vInfo.z >= 1.5 || gRough)) d += (textureLod(uNoise, uw * 3.3 + gSeed, 0.0).g - 0.48) * 1.5;
  if (fine && gDust) d += (textureLod(uNoise, un * 5.1 + gSeed, 0.0).g - 0.48) * 0.9;
  float thread = 1.0;
  if (gGas){
    vec3 q_ = vec3(0.646 * gWorld.x - 0.763 * gWorld.z, gWorld.y, (-0.763 * gWorld.x - 0.646 * gWorld.z) * 0.25);
    vec3 sw = textureLod(uCurl, q_ * 0.55 + vec3(0.0, -uClock / 12.0, uClock / 12.0), 0.0).xyz - 0.5;
    vec3 g1 = q_ * 0.9 + sw * 0.75 - vec3(0.0, uClock / 6.0, 0.0);
    float s1 = 1.0 - abs(textureLod(uNoise, g1, 0.0).b - 0.5) * 5.5;
    float s2 = fine ? 1.0 - abs(textureLod(uNoise, g1 * 1.6 + 0.37, 0.0).b - 0.5) * 5.5 : 0.56;
    thread = mix(0.42, 1.52, saturate(0.36 + (saturate(s1) - 0.55) * 1.6 + (saturate(s2) - 0.5) * 0.5));
  }
  return clamp(d * (gGas ? 1.5 : gRough ? 2.7 : gDust ? 1.45 : 1.6), 0.0, 1.0) * thread * smoothstep(1.0, gDust ? 0.35 : gGas ? 0.3 : 0.6, r2);
}
void main(){
  vec3 ro = uCamPos - vC, rd = normalize(vPos - uCamPos);
  vec3 o_ = vec3(dot(ro, vM0), dot(ro, vM1), dot(ro, vM2));
  vec3 d_ = vec3(dot(rd, vM0), dot(rd, vM1), dot(rd, vM2));
  float A = dot(d_, d_), B = dot(o_, d_), h = B * B - A * (dot(o_, o_) - 1.0);
  if (h <= 0.0) discard;
  h = sqrt(h);
  float scene = sceneDistance(gl_FragCoord.xy / uViewport);
  float t0 = max((-B - h) / A, 0.05), t1 = min((-B + h) / A, scene);
  if (t1 <= t0) discard;
  bool stone = vInfo.z > 1.5 && vInfo.z < 3.5, ownCloud = vInfo.z > 3.5;
  float share = mod(vInfo.z, 2.0);
  float softR = vRad * (stone ? 0.12 : 0.36);
  gDust = vWisp > 3.5; gRough = !gDust && vWisp > 1.5; gWisp = gDust ? vWisp - 4.0 : gRough ? vWisp - 2.0 : vWisp;
  gGas = gRough && ownCloud;
  gSeed = fract(vec3(vInfo.x * 17.31, vInfo.x * 5.77 + 0.31, vInfo.x * 9.13 + 0.67));
  gSt = clamp(length(vM1) / max(length(vM0), 1e-6), 1.0, 2.2);
  int steps = int(clamp((6.0 + vPix * 0.1) * mix(0.7, 1.0, smoothstep(0.04, 0.2, vCol.a)), 6.0, 16.0));
  float dt = (t1 - t0) / float(steps);
  float sig = vCol.a * 2.7 / vRad;
  if (vInfo.w < 0.0) sig *= mix(1.0, clamp(vRad * sqrt(A), 0.25, 1.0), 0.85);
  vec3 sl = vec3(dot(uSunDir, vM0), dot(uSunDir, vM1), dot(uSunDir, vM2)); sl /= length(sl);
  float mu = dot(rd, uSunDir) * 0.5 + 0.5;
  float phase = 0.8 + 0.7 * mu * mu * mu;
  vec3 pl = vec3(0.0);
  for (int i = 0; i < 3; i++){
    vec3 L = uLPos[i].xyz - vC;
    pl += uLCol[i].rgb / (dot(L, L) + uLPos[i].w) * 0.3 * share;
  }
  float body = ownCloud ? 0.55 : max(vCol.a, max(stone ? 0.55 : 0.0, gRough || gDust ? 0.5 : 0.0));
  float jit = 0.1 + 0.8 * fract(vInfo.x * 61.7 + uPuffJit);
  float sunK = -1.0, deep = -1.0;
  bool fine = vPix > 9.0;
  vec3 acc = vec3(0.0);
  float tr = 1.0;
  for (int i = 0; i < 16; i++){
    if (i >= steps) break;
    float t = t0 + dt * (float(i) + jit);
    vec3 u = o_ + d_ * t;
    gWorld = uCamPos + rd * t;
    float dn = dens(u, fine) * smoothstep(0.0, softR, scene - t);
    if (dn < 0.01) continue;
    float a = 1.0 - exp(-dn * sig * dt);
    vec3 wp = gWorld;
    bool tap_ = sunK < 0.0 || (i & 1) == 0;
    if (tap_) sunK = mix(1.0, sunAt(wp), uShadowInfo.w);
    float low = gDust ? smoothstep(vFloor, vFloor + 0.4, wp.y) : 1.0;
    float b = dot(u, sl), out_ = -b + sqrt(max(b * b - dot(u, u) + 1.0, 0.0));
    if (tap_){
      gWorld += uSunDir * (0.3 * vRad);
      deep = dens(u + sl * 0.3, false) * (gRough ? 4.0 : 2.2);
    }
    float od = body * (deep + out_ * 0.75);
    float up = clamp((ro.y + rd.y * t) / vRad * 0.6 + 0.5, 0.0, 1.0);
    vec3 light = uSunCol * sunK * (exp(-od) * phase + 0.12 * exp(-od * 0.25)) + mix(uAmbGround, uAmbSky, up) * (1.05 - 0.45 * min(dn, 1.0)) * (gRough ? 0.85 : 1.0) + pl;
    light *= mix(0.72, 1.05, low);
    acc += tr * a * vCol.rgb * light;
    tr *= 1.0 - a;
    if (tr < 0.03) break;
  }
  if (tr > 0.997) discard;
  o = vec4(acc, 1.0 - tr) * smoothstep(0.25, 1.1, length(vC - uCamPos));
}`;
  const COMP_FS = `
#include <scenedepth>
uniform sampler2D uSrc;
uniform vec2 uHalf;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  float d0 = min(sceneDistance(uv), 1e4);
  vec2 hp = uv * uHalf - 0.5, base = floor(hp), f = hp - base;
  vec4 sum = vec4(0.0); float ws = 0.0, near_ = 0.0;
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++){
    vec2 c = clamp(base + vec2(float(i), float(j)), vec2(0.0), uHalf - 1.0);
    float di = min(sceneDistance((c + 0.5) / uHalf), 1e4);
    float rel = (di - d0) / max(d0, 1.0);
    float w = ((i == 1 ? f.x : 1.0 - f.x) * (j == 1 ? f.y : 1.0 - f.y) + 0.002) / (0.05 + abs(rel) * 18.0);
    sum += texelFetch(uSrc, ivec2(c), 0) * w; ws += w;
    near_ = max(near_, 1.0 - smoothstep(0.02, 0.07, rel));
  }
  o = sum / ws * mix(0.02, 1.0, near_);
}`;

  const MUZ_VS = `
#include <camera>
layout(location = 0) in vec4 iPos;
layout(location = 1) in vec4 iFwd;
layout(location = 2) in vec4 iUp;
layout(location = 3) in vec4 iInfo;
layout(location = 4) in vec4 iShot;
uniform vec3 uRight, uUpCam;
out vec3 vPos;
flat out vec4 vO, vF, vU, vI, vS;
void main(){
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  float k_ = iPos.w * iShot.z;
  vec3 C = iPos.xyz + iFwd.xyz * 0.72 * k_;
  vPos = C + ((uRight * c.x + uUpCam * c.y) * 2.0 + normalize(uCamPos - C) * 0.35) * k_;
  vO = iPos; vF = iFwd; vU = iUp; vI = iInfo; vS = iShot;
  gl_Position = uViewProj * vec4(vPos, 1.0);
}`;
  const MUZ_FS = `
#include <common>
#include <camera>
#include <scenedepth>
uniform mediump sampler3D uNoise;
uniform float uJit;
uniform vec3 uSoot;
in vec3 vPos;
flat in vec4 vO, vF, vU, vI, vS;
out vec4 o;

vec3 gRo, gRd;
float gScene;
vec3 gAcc = vec3(0.0);
float gHide = 1.0;

float nz(vec3 p){ return textureLod(uNoise, p, 0.0).g - 0.48; }

vec3 flameCol(float h){
  vec3 c = mix(vec3(0.4, 0.02, 0.0016), vec3(0.95, 0.14, 0.004), smoothstep(0.08, 0.42, h));
  c = mix(c, vec3(1.0, 0.42, 0.035), smoothstep(0.36, 0.68, h));
  c = mix(c, vec3(1.0, 0.82, 0.44), smoothstep(0.78, 1.12, h));
  return c * (0.34 + 1.05 * h + 2.7 * h * h * h);
}

void petal(vec3 A, vec3 ax, vec3 wd, float L, vec2 W, vec2 T, float heat, float rag, float seed, float gain){
  ax = normalize(ax);
  wd = normalize(wd - ax * dot(wd, ax));
  vec3 th = cross(ax, wd);
  vec3 r = gRo - A;
  float kw = 0.5 * (W.x + W.y), kt = 0.5 * (T.x + T.y);
  vec3 p = vec3(dot(r, ax), dot(r, wd) / kw, dot(r, th) / kt);
  vec3 v = vec3(dot(gRd, ax), dot(gRd, wd) / kw, dot(gRd, th) / kt);
  float a2 = dot(v.yz, v.yz);
  float t = a2 > 1e-6 ? -dot(p.yz, v.yz) / a2 : -dot(r, gRd);
  float sx = p.x + v.x * t;
  if (sx < 0.0 || sx > L) t = -dot(r - ax * clamp(sx, 0.0, L), gRd);
  if (t <= 0.0 || t > gScene + 0.03) return;
  vec3 q = r + gRd * t;
  float along = dot(q, ax), s = clamp(along, 0.0, L), u = s / L;
  float a = dot(q, wd), b = dot(q, th);
  float belly = smoothstep(0.0, 0.42, u), pinch = 1.0 - 0.72 * smoothstep(0.5, 1.02, u);
  float w = mix(W.x, W.y, belly) * pinch, h = mix(T.x, T.y, belly) * pinch;
  float D = length(vec2(a / w, b / h)) + max(max(-along, along - L), 0.0) / max(w, h);
  if (D > 1.0 + 1.3 * rag) return;
  float run = s * 2.4 + seed - vS.y * 30.0;
  D += (nz(vec3(run * 1.2, a * 7.0, b * 7.0)) * 1.6 + nz(vec3(run * 3.2, a * 9.0, b * 9.0)) * 0.8) * rag;
  float tip = L * (0.66 + 0.5 * saturate(0.5 + 2.4 * nz(vec3(a / w * 0.23 + seed * 0.71, b / h * 0.23, seed * 1.3))));
  float dens = smoothstep(1.04, 0.62, D) * smoothstep(tip, tip * 0.45, s);
  if (dens <= 0.0) return;
  float vt = length(vec2(dot(gRd, wd) / w, dot(gRd, th) / h));
  float chord = min(2.0 * sqrt(max(1.0 - 0.75 * D * D, 0.1)) / max(vt, 1e-3), L * 0.55);
  float fil = 0.8 + 0.75 * saturate(0.5 + 2.4 * nz(vec3(run * 1.5, a * 8.0, b * 8.0)));
  float hot = heat * (1.0 - 0.66 * u) * (0.62 + 0.38 * saturate(1.0 - D));
  float soft = saturate((gScene - t) / 0.05 + 0.5);
  gAcc += flameCol(hot) * dens * sqrt(chord * 14.0) * fil * gain * soft;
  gHide *= 1.0 - dens * soft * (1.0 - saturate(hot)) * 0.3;
}

float smin_(float a, float b, float k){ float h = saturate(0.5 + 0.5 * (b - a) / k); return mix(b, a, h) - k * h * (1.0 - h); }

void jet(float age, float shot){
  #define RS(k) hash11(shot * 1.37 + float(k) * 7.91 + 3.1)
  float u = saturate(age / 0.05);
  float g = vI.y * (0.7 + 0.3 * (1.0 - pow(1.0 - saturate(age / 0.026), 2.0)));
  float Ln = 1.68 * g, R = 0.195 * g * (0.86 + 0.3 * RS(1));
  float heat = 1.0 - 0.42 * smoothstep(0.1, 1.0, u), soot = smoothstep(0.25, 1.0, u) * 0.85;
  vec2 kink = (vec2(RS(2), RS(3)) - vec2(0.5, 0.3)) * vec2(0.1, 0.05);
  vec3 bmin = vec3(-R * 2.4, -R * 2.2, -0.06), bmax = vec3(R * 2.4, R * 2.5, Ln * 1.25);
  vec3 inv = 1.0 / mix(gRd, vec3(1e-4), vec3(lessThan(abs(gRd), vec3(1e-4))));
  vec3 t0v = (bmin - gRo) * inv, t1v = (bmax - gRo) * inv;
  vec3 mn = min(t0v, t1v), mx = max(t0v, t1v);
  float t0 = max(max(mn.x, mn.y), max(mn.z, 0.02)), t1 = min(min(mx.x, mx.y), min(mx.z, gScene + 0.02));
  if (t1 <= t0) return;
  vec3 off = vec3(RS(20), RS(21), RS(22));
  float ph = RS(4) * TAU;
  const int N = 52;
  float dt = (t1 - t0) / float(N);
  vec3 acc = vec3(0.0);
  float tr = 1.0;
  for (int i = 0; i < N; i++){
    float t = t0 + dt * (float(i) + uJit);
    vec3 p = gRo + gRd * t;
    float z = p.z / Ln;
    if (z > 1.25 || p.z < -0.06) continue;
    float z_ = saturate(z);
    vec2 q = p.xy - kink * z_ * z_ - vec2(0.0, 0.05 * z_ * z_ * (0.3 + u));
    q.y *= q.y < 0.0 ? 1.0 + 0.45 * smoothstep(0.05, 0.35, z_) : 1.0;
    float r = length(q);
    float prof = mix(0.035, R, smoothstep(0.0, 0.34, z_)) * (1.0 - 0.6 * smoothstep(0.55, 1.15, z))
      * (1.0 + 0.22 * sin(z_ * 11.0 + ph) * smoothstep(0.1, 0.4, z_));
    if (r > prof + 0.9 * R + 0.04) continue;
    vec3 pn = vec3(q, (p.z - age * 11.0) * 0.45) / R;
    float n1 = textureLod(uNoise, pn * 0.19 + off, 0.0).r;
    float n2 = textureLod(uNoise, pn * 0.31 + off.zxy, 0.0).b - 0.5;
    float n3 = textureLod(uNoise, pn * vec3(0.74, 0.74, 0.6) + off.yzx, 0.0).b - 0.5;
    float drawn = smoothstep(0.18, 0.75, z_);
    vec3 pl_ = vec3(pn.xy, pn.z * 0.34);
    n2 = mix(n2, textureLod(uNoise, pl_ * 0.42 + off.zxy, 0.0).b - 0.5, drawn);
    n3 = mix(n3, textureLod(uNoise, pl_ * vec3(1.05, 1.05, 0.7) + off.yzx, 0.0).b - 0.5, drawn) * (1.0 - 0.45 * drawn);
    float d = r - prof + R * ((0.74 - n1) * 3.0 * smoothstep(0.02, 0.3, z_) - n2 * 2.2 * smoothstep(0.03, 0.3, z_)
      - n3 * 0.9 * smoothstep(0.05, 0.4, z_));
    float dens = smoothstep(0.03 + 0.05 * drawn, -0.05 - 0.13 * drawn, d);
    if (dens <= 0.0) continue;
    float torn = max(smoothstep(0.5, 1.1, z), smoothstep(0.4, 0.9, u));
    dens *= mix(1.0, smoothstep(0.46, 0.86, n1 + 0.5 * n2), torn) * (1.0 - smoothstep(0.75, 1.0, u)) * (1.0 - smoothstep(1.0, 1.25, z))
      * saturate((gScene - t) / 0.04 + 0.5);
    if (dens <= 0.0) continue;
    float core = saturate(-d / (0.75 * R));
    float f = (0.3 + 1.25 * core) * (1.1 - 0.45 * z_) * (1.0 + 2.9 * n2 + 1.7 * n3);
    float skin = exp(-sq((f - 0.48) / (0.15 + 0.2 * drawn))) * (1.0 - 0.4 * drawn), heart = smoothstep(0.45, 1.35, f);
    float T = heat * (0.36 + 0.5 * heart + 0.2 * skin + 0.35 * n3) * (1.0 - 0.32 * smoothstep(0.2, 1.0, z_));
    T += heat * 0.42 * saturate(1.0 - r / (prof + 0.02)) * exp(-p.z * p.z / (0.085 * g * g));
    float sk = soot * smoothstep(0.5, 0.2, T);
    float Th = T < 0.8 ? T : 0.8 + 0.3 * (1.0 - exp(-(T - 0.8) / 0.3));
    float a = 1.0 - exp(-dens * 15.0 * dt);
    acc += tr * a * mix(flameCol(Th) * (0.42 + 0.9 * skin + 0.75 * heart) * (1.0 - 0.5 * sk), uSoot, sk * 0.3);
    tr *= 1.0 - a;
    gHide *= 1.0 - a * (0.3 + 0.5 * sk) * (1.0 - 0.3 * u);
    if (tr < 0.02) break;
  }
  gAcc += acc * 1.55;
}

void main(){
  float shot = vS.x, age = vS.y;
  vec3 fwd = vF.xyz, up = vU.xyz, side = cross(fwd, up);
  vec3 rd = normalize(vPos - uCamPos), ro = uCamPos - vO.xyz;
  float sc = vO.w * vS.z;
  gRo = vec3(dot(ro, side), dot(ro, up), dot(ro, fwd)) / sc;
  gRd = vec3(dot(rd, side), dot(rd, up), dot(rd, fwd));
  gScene = sceneDistance(gl_FragCoord.xy / uViewport) / sc;
  #define RN(k) hash11(shot * 2.11 + float(k) * 5.17 + 1.7)
  vec3 Y = vec3(0.0, 1.0, 0.0);
  float g = 0.6 + 0.4 * smoothstep(0.0, 0.016, age);
  float early = 1.0 - smoothstep(0.028, 0.051, age);
  jet(age, shot);
  if (early > 0.0){
    petal(vec3(0.0), vec3((RN(1) - 0.5) * 0.05, (RN(2) - 0.5) * 0.05, 1.0), vec3(1.0, 0.0, 0.0), vI.y * 0.7 * (1.0 + 0.6 * g),
      vec2(0.034, 0.085), vec2(0.034, 0.085), 1.1, 0.45, shot, 0.95 * early);
    float by = vS.w;
    for (int k = 0; k < 4; k++){
      float sx = k < 2 ? -1.0 : 1.0;
      bool lead = k == 1 || k == 3;
      float len = (lead ? 0.4 + 0.18 * RN(10 + k) : 0.22 + 0.1 * RN(10 + k)) * (k < 2 ? vI.z * 0.8 : vI.w) * g;
      bool near_ = sx * gRo.x > 0.0;
      vec3 ax = normalize(lead ? vec3(sx, by * (near_ && by > 0.0 ? 0.4 + 0.2 * RN(20 + k) : 0.06 + 0.1 * RN(20 + k)), (near_ && by > 0.0 ? 0.46 : 0.74) + 0.18 * RN(30 + k))
        : vec3(sx, by * 0.05 + (RN(20 + k) - 0.5) * 0.08, 0.52 + 0.2 * RN(30 + k)));
      petal(vec3(sx * 0.05, by * 0.015, lead ? -0.03 : -0.06), ax, cross(ax, gRd) + vec3(0.0, 1e-4, 0.0), len,
        vec2(0.015, lead ? 0.046 + 0.022 * RN(50 + k) : 0.04), vec2(0.012, 0.034),
        1.24 - 0.3 * smoothstep(0.0, 0.04, age), 0.52, shot + float(k) * 5.3, (lead ? 1.5 : 1.0) * early);
    }
  }
  float hk = 1.0 - smoothstep(0.01, 0.042, age);
  if (hk > 0.0){
    vec3 pts[3] = vec3[3](vec3(0.0, 0.0, 0.09), vec3(-0.078, vS.w * 0.028, -0.07), vec3(0.078, vS.w * 0.028, -0.07));
    for (int k = 0; k < 3; k++){
      vec3 oc = gRo - pts[k];
      float tc = -dot(oc, gRd), d2 = dot(oc, oc) - tc * tc, R = k == 0 ? 0.044 : 0.032;
      if (tc > 0.0) gAcc += vec3(1.0, 0.8, 0.42) * exp(-d2 / (R * R)) * (k == 0 ? 3.9 : 1.7) * hk * saturate((gScene - tc) / 0.05 + 0.5);
    }
  }
  o = vec4(gAcc * vI.x, saturate((1.0 - gHide) * 0.95));
}`;

  const CONTACT_VS = `
#include <camera>
layout(location = 0) in vec4 iA;
layout(location = 1) in vec4 iB;
uniform vec3 uRight, uUpCam;
flat out vec4 vA, vB;
void main(){
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec3 mid = (iA.xyz + iB.xyz) * 0.5;
  float R = length(iB.xyz - iA.xyz) * 0.5 + iA.w * 3.6;
  vec3 at = mid + normalize(uCamPos - mid) * R;
  vA = iA; vB = iB;
  gl_Position = uViewProj * vec4(at + (uRight * c.x + uUpCam * c.y) * R * 1.15, 1.0);
}`;
  const CONTACT_FS = `
#include <camera>
uniform sampler2D uSceneDepth;
flat in vec4 vA, vB;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  float z = textureLod(uSceneDepth, uv, 0.0).r;
  if (z >= 0.999999) discard;
  vec3 P = worldFromNdc(vec3(uv, z) * 2.0 - 1.0);
  vec3 ab = vB.xyz - vA.xyz;
  float h = clamp(dot(P - vA.xyz, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
  vec3 d = P - (vA.xyz + ab * h);
  float r = vA.w, dh = length(d.xz);
  float occ = vB.w * (1.0 - smoothstep(r * 0.3, r * 3.0, dh)) * smoothstep(r * 0.05, -r * 0.65, d.y) * smoothstep(-r * 3.5, -r * 1.6, d.y);
  if (occ < 0.004) discard;
  o = vec4(0.0, 0.0, 0.0, occ);
}`;

  const FLASH_VS = `
#include <camera>
layout(location = 0) in vec4 iPos;
layout(location = 1) in vec4 iAxis;
layout(location = 2) in vec4 iInfo;
out vec2 vUV;
flat out vec4 vInfo;
out float vDist;
void main(){
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec3 o = iPos.xyz;
  vec3 toCam = normalize(uCamPos - o);
  vec3 r = normalize(cross(toCam, vec3(0.0, 1.0, 0.0))), u = cross(r, toCam);
  vec3 p = o + (r * (c.x * 2.0 - 1.0) + u * (c.y * 2.0 - 1.0)) * iAxis.w + toCam * 0.08;
  vUV = c * 2.0 - 1.0;
  vInfo = iInfo;
  vDist = length(p - uCamPos);
  gl_Position = uViewProj * vec4(p, 1.0);
}`;
  const FLASH_FS = `
#include <common>
#include <camera>
#include <scenedepth>
#include <noisetex>
in vec2 vUV;
flat in vec4 vInfo;
in float vDist;
out vec4 o;
void main(){
  float seed = vInfo.x, I = vInfo.z;
  float soft = saturate((sceneDistance(gl_FragCoord.xy / uViewport) - vDist) / 0.12 + 0.3);
  vec2 q = vUV * vec2(1.0, 1.25);
  q += (noiseT(vec3(vUV * 0.9 + seed * 5.0, seed)).gb - 0.48) * 0.9 + (noiseT(vec3(vUV * 2.6 - seed * 3.0, seed * 1.7)).gb - 0.48) * 0.45;
  q.y += 0.1 * (1.0 - smoothstep(-0.6, 0.2, q.y));
  float ang = atan(q.y, q.x);
  float reach = 0.55 + 1.3 * sq(saturate(noiseT(vec3(cos(ang) * 1.1 + seed * 7.0, sin(ang) * 1.1, seed * 2.3)).g * 2.0 - 0.45));
  float r = length(q) / reach;
  float core = exp(-dot(q, q) * 60.0);
  float body = exp(-r * r * 14.0) * (0.25 + 1.5 * sq(noiseT(vec3(vUV * 2.1 + seed * 11.0, seed * 4.0)).g));
  vec3 col = vec3(1.0, 0.8, 0.5) * core * 2.2 + mix(vec3(1.0, 0.58, 0.2), vec3(0.85, 0.24, 0.04), smoothstep(0.15, 0.75, r)) * body * 0.75;
  o = vec4(col * smoothstep(1.0, 0.65, length(vUV)) * I * soft, 1.0);
}`;

  const HAZE_FS = `
#include <common>
#include <camera>
#include <scenedepth>
#include <noisetex>
uniform vec3 uA, uB;
uniform float uHeatH, uT;
out vec4 o;
void main(){
  vec3 rd = rayDir(gl_FragCoord.xy);
  vec2 uv = gl_FragCoord.xy / uViewport;
  float scene = sceneDistance(uv);
  float w = 0.0;
  for (int k = 0; k < 5; k++){
    float f = float(k) / 4.0;
    vec3 c = mix(uA, uB, f);
    for (int j = 0; j < 3; j++){
      vec3 q = c + vec3(0.0, 0.25 + 0.2 * float(j), 0.0);
      float t = dot(q - uCamPos, rd);
      if (t <= 0.0 || t > scene - 0.12) continue;
      float d = length(uCamPos + rd * t - q);
      w = max(w, exp(-d * d / (0.006 + 0.012 * float(j))) * (1.0 - 0.28 * float(j)));
    }
  }
  w *= uHeatH;
  if (w < 0.002) discard;
  vec3 p = uCamPos + rd * length(uA - uCamPos);
  vec3 n = curlT(vec3(p.x * 0.75 + p.z * 0.35, p.y * 0.75 - uT * 1.25, p.z * 0.75)) * 0.82 + curlT(vec3(p.x * 1.75, p.y * 1.75 - uT * 3.0, p.z * 1.75)) * 0.18;
  o = vec4(n.xy * w * 0.0042, 0.0, 1.0);
}`;

  const PATHS_GLSL = `
vec3 lineNear(vec2 p, vec2 a, vec2 b, float at, vec3 best){
  vec2 pa = p - a, ba = b - a; float L = length(ba), h = clamp(dot(pa, ba) / (L * L), 0.0, 1.0);
  float d = length(pa - ba * h);
  return d < best.x ? vec3(d, sign(ba.x * pa.y - ba.y * pa.x), at + h * L) : best;
}
vec3 washNear(vec2 p){
  p += vec2(vnoise2(p * 0.21 + 3.0) - 0.5, vnoise2(p * 0.21 + 11.0) - 0.5) * 2.2 + (vec2(vnoise2(p * 0.8), vnoise2(p * 0.8 + 5.0)) - 0.5) * 0.5;
  vec3 b = vec3(1e3, 1.0, 0.0);
  b = lineNear(p, vec2(17.0, -5.0), vec2(7.0, -10.8), 0.0, b);
  b = lineNear(p, vec2(7.0, -10.8), vec2(-2.0, -12.6), 11.6, b);
  b = lineNear(p, vec2(-2.0, -12.6), vec2(-10.8, -12.2), 20.8, b);
  b = lineNear(p, vec2(-10.8, -12.2), vec2(-18.0, -17.0), 29.6, b);
  b = lineNear(p, vec2(-18.0, -17.0), vec2(-32.0, -24.0), 38.3, b);
  b = lineNear(p, vec2(-32.0, -24.0), vec2(-64.0, -36.0), 53.9, b);
  return b;
}
vec3 trackNear(vec2 p){
  p += (vec2(vnoise2(p * 0.3 + 17.0), vnoise2(p * 0.3 + 23.0)) - 0.5) * 0.5;
  vec3 b = vec3(1e3, 1.0, 0.0);
  b = lineNear(p, vec2(10.0, 8.0), vec2(5.6, -0.8), 0.0, b);
  b = lineNear(p, vec2(5.6, -0.8), vec2(2.0, -5.4), 9.8, b);
  b = lineNear(p, vec2(2.0, -5.4), vec2(-3.6, -7.6), 15.6, b);
  b = lineNear(p, vec2(-3.6, -7.6), vec2(-11.0, -8.4), 21.6, b);
  b = lineNear(p, vec2(-11.0, -8.4), vec2(-20.0, -11.6), 29.1, b);
  b = lineNear(p, vec2(-20.0, -11.6), vec2(-36.0, -20.0), 38.6, b);
  b = lineNear(p, vec2(-36.0, -20.0), vec2(-64.0, -31.0), 56.7, b);
  return b;
}
`;

  const GROUND_SCALE = 0.55, GROUND_MACRO = 0.15, GROUND_TINT = [1.75, 1.38, 1.1];
  const GROUND_MOD = PATHS_GLSL + `
vec3 wallBreaks(float u, float y, float py){
  u += 1.4 * vnoise2(vec2(py * 0.4, 3.0 + u * 0.07)) + 0.35 * vnoise2(vec2(y * 2.0, u * 0.5));
  float bed = floor(y * 0.55);
  float panel = vnoise2(vec2(u * 0.7 + bed * 3.7, bed * 1.3 + 0.5));
  float g = abs(vnoise2(vec2(u * 0.75, py * 0.06 + 2.0)) - 0.5);
  float gully = smoothstep(0.13, 0.01, g) * (0.6 + 0.8 * vnoise2(vec2(u, py * 0.7)));
  float flute = vnoise2(vec2(u * 1.9, py * 0.25)) - 0.5 + (vnoise2(vec2(u * 4.7, py * 0.8)) - 0.5) * 0.5;
  return vec3(panel, saturate(gully), flute);
}
void fxStones(inout Surface s, vec2 q, float cell, float density, float fade, int salt){
  if (fade <= 0.001) return;
  vec2 g = q / cell, f = fract(g);
  ivec2 i = ivec2(floor(g));
  const vec2 away = vec2(0.723, -0.691);
  float shade = 0.0, on = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    vec3 h = hashI3(ivec3(i + ivec2(x, y), salt));
    if (h.z > density) continue;
    float k = fract(h.z * 57.0 + h.x * 13.0);
    float r = 0.1 + (cell > 0.2 ? 0.22 : 0.34) * k * k * k;
    vec2 d = f - (vec2(x, y) + h.xy);
    float a = h.y * 43.0, ca = cos(a), sa = sin(a);
    vec2 e = vec2(ca * d.x + sa * d.y, (-sa * d.x + ca * d.y) * (1.0 + 0.7 * fract(h.x * 31.0)));
    float rr = length(e) / r + (vnoise2(q * 2.6 / cell) - 0.5) * 0.8 + (vnoise2(q * 7.0 / cell) - 0.5) * 0.3;
    if (rr < 1.0){
      float dome = sqrt(max(1.0 - rr * rr * 0.85, 0.0));
      vec3 n = normalize(vec3(d.x / r * 0.8, dome * 0.75 + 0.2, d.y / r * 0.8) + vec3(vnoise2(q * 6.0 / cell), 0.0, vnoise2(q * 6.0 / cell + 7.0)) * 0.7 - vec3(0.35, 0.0, 0.35));
      float t = fract(h.x * 91.0 + h.z * 7.0);
      vec3 c = t < 0.55 ? vec3(0.27, 0.11, 0.056) : t < 0.8 ? vec3(0.36, 0.18, 0.085) : t < 0.93 ? vec3(0.42, 0.29, 0.17) : vec3(0.19, 0.13, 0.095);
      c *= 0.8 + 0.45 * fract(h.y * 17.0) + 0.3 * (vnoise2(q * 9.0 / cell) - 0.5);
      c *= (1.0 + 0.5 * clamp(-dot(d, away) / r, -1.0, 1.0)) * (1.0 - 0.45 * smoothstep(0.6, 1.0, rr));
      float pit = vnoise2(q * 31.0 / cell);
      c *= (0.72 + 0.56 * vnoise2(q * 17.0 / cell)) * (1.0 - 0.45 * smoothstep(0.62, 0.8, pit));
      n = normalize(n + vec3(vnoise2(q * 23.0 / cell + 3.0) - 0.5, 0.0, vnoise2(q * 23.0 / cell + 11.0) - 0.5) * 0.9);
      float w = fade * smoothstep(1.0, 0.82, rr);
      s.albedo = mix(s.albedo, c, w);
      s.n = normalize(mix(s.n, n, w));
      s.rough = mix(s.rough, 0.82, w);
      s.ao = mix(s.ao, 0.7 + 0.3 * dome, w);
      on = max(on, w);
    } else {
      float run_ = (cell < 0.06 ? 1.1 : cell < 0.2 ? 1.8 : 2.6) * (0.6 + 0.8 * fract(h.y * 11.0));
      vec2 aw = normalize(away + (vec2(fract(h.x * 7.0), fract(h.y * 5.0)) - 0.5) * 0.35);
      float along = clamp(dot(d, aw), 0.0, r * run_);
      float off = length(d - aw * along) / (r * (1.0 - 0.25 * along / (r * run_)));
      shade = max(shade, smoothstep(1.05, 0.7, off) * (1.0 - 0.35 * along / (r * run_)) * (cell < 0.06 ? 0.55 : cell < 0.2 ? 0.82 : 1.0));
      s.ao *= 1.0 - 0.3 * fade * smoothstep(1.5, 1.0, rr);
    }
  }
  float k = shade * (1.0 - on) * fade;
  s.albedo *= 1.0 - 0.34 * k;
  s.ao *= 1.0 - 0.15 * k;
}
void fxTalus(inout Surface s, vec3 p, float mask){
  if (mask <= 0.001) return;
  vec2 uv = vec2(p.x + 0.35 * p.z, p.z - 1.5 * p.y);
  uv += 0.34 * vec2(vnoise2(uv * 1.3 + 2.0), vnoise2(uv * 1.3 + 11.0)) + 0.1 * vec2(vnoise2(uv * 4.1 + 5.0), vnoise2(uv * 4.1 + 17.0));
  float held = 0.0;
  float near_ = smoothstep(34.0, 16.0, length(uCamPos - p));
  for (int o = 0; o < 2; o++){
    float sc = o == 0 ? 1.45 : 3.3;
    vec2 g = uv * sc + float(o) * 5.7;
    ivec2 i = ivec2(floor(g)); vec2 f = fract(g);
    float f1 = 8.0, f2 = 8.0; vec3 id = vec3(0.0); vec2 at = vec2(0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
      vec3 h = hashI3(ivec3(i + ivec2(x, y), 61 + o));
      vec2 d = f - vec2(x, y) - h.xy;
      vec2 e = vec2(d.x + (h.z - 0.5) * 0.5 * d.y, d.y - (h.z - 0.5) * 0.35 * d.x);
      float r = max(abs(e.x) * 0.9 + abs(e.y) * 0.25, abs(e.y) * 1.12 + abs(e.x) * 0.15);
      if (r < f1){ f2 = f1; f1 = r; id = hashI3(ivec3(i + ivec2(x, y), 71 + o)); at = e; } else if (r < f2) f2 = r;
    }
    float stone = step(o == 0 ? 0.3 : 0.55, id.z) * mask * (1.0 - held);
    float crev = smoothstep(0.13, 0.01, f2 - f1) * mask * (1.0 - held);
    if (stone > 0.001){
      float top = smoothstep(0.1, -0.25, at.y);
      vec3 tn = vec3((id.x - 0.5) * 1.1, top * 0.7, (id.y - 0.45) * 0.9) * mix(0.45, 1.0, near_);
      s.n = normalize(mix(s.n, normalize(s.n + tn), stone));
      float t = fract(id.z * 7.7 + id.x);
      vec3 c = (t < 0.5 ? vec3(0.34, 0.135, 0.056) : t < 0.82 ? vec3(0.43, 0.2, 0.088) : vec3(0.47, 0.29, 0.16)) * (0.75 + 0.5 * id.y);
      c *= 0.82 + 0.36 * vnoise2(uv * 9.0 + float(o) * 3.0);
      s.albedo = mix(s.albedo, c, stone * mix(0.32, 0.48, near_));
      s.ao *= mix(1.0, mix(0.82, 1.05, top), stone);
      s.rough = mix(s.rough, 0.92, stone);
    }
    s.albedo *= 1.0 - mix(0.2, 0.34, near_) * crev * (0.5 + vnoise2(uv * 2.3 + 9.0));
    s.ao *= 1.0 - mix(0.2, 0.36, near_) * crev;
    held = max(held, stone);
  }
}
void fxGroundMod(inout Surface s, vec3 p, vec3 n, inout vec3 emission){
  vec2 q = p.xz;
  float flatg = smoothstep(0.75, 0.93, n.y);
  float grain = vnoise2(q * 23.0);
  vec2 w = vec2(q.x * 0.89 + q.y * 0.45, q.y * 0.89 - q.x * 0.45);
  float drift = vnoise2(w * vec2(0.24, 0.8) + 3.0) * 0.55 + vnoise2(w * vec2(0.8, 2.3)) * 0.3 + vnoise2(q * 5.5) * 0.15;
  s.n = normalize(mix(s.n, n, 0.12 * flatg));
  float sand = smoothstep(0.24, 0.44, drift - (s.height - 0.5) * 0.4) * flatg;
  float pd = max(abs(q.x), abs(q.y)) + (vnoise2(q * 2.2) - 0.5) * 0.6;
  sand = max(sand, smoothstep(2.85, 2.1, pd) * smoothstep(0.02, 0.42, vnoise2(q * 1.1 + 9.0) - (s.height - 0.5) * 0.45) * flatg);
  sand = max(sand, smoothstep(2.5, 2.04, pd + 0.45 * (vnoise2(q * 4.7) - 0.5)) * smoothstep(0.65, 0.85, n.y) * smoothstep(0.24, 0.62, vnoise2(q * 1.5 + 3.0) - (s.height - 0.5) * 0.25));
  vec3 sandCol = vec3(0.32, 0.19, 0.098) * (0.84 + 0.22 * vnoise2(q * 2.7) + 0.16 * grain);
  s.albedo = mix(s.albedo, sandCol, sand * 0.88);
  s.ao = mix(s.ao, 1.0, sand * 0.85);
  float ripple = cos(w.y * 34.0 + vnoise2(w * 1.4) * 8.0 + vnoise2(w * 5.0) * 1.5);
  float near_ = smoothstep(11.0, 3.0, length(uCamPos - p));
  vec3 sn = normalize(n + vec3(-0.45, 0.0, 0.89) * ripple * 0.05 * near_ * smoothstep(0.35, 0.65, vnoise2(q * 0.9 + 9.0)));
  sn = normalize(sn + vec3(vnoise2(q * 4.3 + 2.0) - 0.5, 0.0, vnoise2(q * 4.3 + 8.0) - 0.5) * 0.2);
  s.n = normalize(mix(s.n, sn, sand * 0.85));
  s.rough = mix(s.rough, 0.9, sand);
  vec3 wn_ = washNear(q);
  float wd = wn_.x + 0.45 * (vnoise2(q * 0.9) - 0.5) + 0.18 * (vnoise2(q * 3.1) - 0.5);
  float bed_ = smoothstep(1.15, 0.6, wd) * flatg * smoothstep(1.0, 1.6, max(abs(q.x), abs(q.y)) - 1.0);
  if (bed_ > 0.001){
    float bar = smoothstep(0.5, 0.15, wd) * smoothstep(0.35, 0.65, vnoise2(vec2(wn_.z * 0.35, 1.0)));
    float silt = bed_ * (1.0 - bar);
    float flow = vnoise2(vec2(wn_.z * 0.8, wd * 6.0));
    vec3 siltC = vec3(0.4, 0.24, 0.13) * (0.82 + 0.26 * flow + 0.14 * grain);
    s.albedo = mix(s.albedo, siltC, silt * 0.82);
    s.n = normalize(mix(s.n, n, silt * 0.6));
    s.ao = mix(s.ao, 1.0, silt * 0.7);
    float deep = silt * smoothstep(0.6, 0.15, wd) * smoothstep(0.45, 0.62, vnoise2(q * 0.33 + 4.0));
    if (deep > 0.001){
      vec3 w = worley2(q * 3.3 + 0.3 * vec2(vnoise2(q * 5.0), vnoise2(q * 5.0 + 7.0)));
      float crack = smoothstep(0.06, 0.0, w.y - w.x);
      s.albedo = mix(s.albedo, s.albedo * vec3(1.12, 1.08, 1.02) * (0.9 + 0.2 * w.z), deep);
      s.albedo *= 1.0 - 0.55 * crack * deep;
      s.ao *= 1.0 - 0.3 * crack * deep;
    }
  }
  float bank = smoothstep(2.6, 1.6, wd) * smoothstep(1.0, 1.5, wd) * flatg;
  s.albedo *= 1.0 - 0.14 * bank * smoothstep(0.35, 0.65, vnoise2(q * 2.4 + 8.0));
  vec3 tk = trackNear(q);
  float off = abs(tk.x - 0.82) + 0.08 * (vnoise2(q * 3.3) - 0.5) + 0.05 * (vnoise2(q * 9.0 + 2.0) - 0.5) + 0.06 * (vnoise2(q * 6.3 + 29.0) - 0.5);
  float kept_ = smoothstep(0.34, 0.6, vnoise2(vec2(tk.z * 0.7, 3.0 + 3.0 * tk.y)) * 0.6 + vnoise2(vec2(tk.z * 2.3, 5.0 + 3.0 * tk.y)) * 0.4);
  float run = smoothstep(2.0, 3.6, length(q)) * flatg * (0.2 + 0.8 * kept_);
  float slump = smoothstep(0.3, 0.62, vnoise2(vec2(tk.z * 2.9 + 11.0, off * 7.0)) * 0.7 + vnoise2(q * 6.5) * 0.3);
  float rut = smoothstep(0.25, 0.11, off + 0.09 * (vnoise2(q * 9.0) - 0.5) + 0.07 * (1.0 - slump)) * run * (0.4 + 0.6 * slump);
  float lug = smoothstep(0.34, 0.5, abs(fract(tk.z * 5.6 + abs(tk.x - 0.82) * 2.6) - 0.5)) * smoothstep(0.22, 0.5, vnoise2(q * 1.3 + 31.0));
  s.albedo = mix(s.albedo, vec3(0.32, 0.18, 0.09) * (0.85 + 0.3 * grain), rut * 0.4);
  s.albedo *= 1.0 - 0.3 * rut * lug;
  s.ao = mix(s.ao, 1.0, rut * 0.6) * (1.0 - 0.24 * rut * lug);
  float edge_ = smoothstep(0.12, 0.02, abs(off - 0.27)) * run;
  s.albedo *= 1.0 + 0.16 * edge_;
  float crumb = vnoise2(q * 27.0) * 0.65 + vnoise2(q * 61.0) * 0.35;
  float spill = smoothstep(0.2, 0.05, abs(off - 0.24)) * run;
  s.albedo *= 1.0 - 0.42 * spill * smoothstep(0.6, 0.72, crumb) + 0.3 * spill * smoothstep(0.42, 0.3, crumb);
  s.albedo *= 1.0 - 0.3 * rut * smoothstep(0.58, 0.76, crumb) + 0.14 * rut * smoothstep(0.4, 0.26, crumb);
  float wall = smoothstep(0.08, 0.18, off) * smoothstep(0.32, 0.18, off) * run;
  if (wall + rut > 0.001){
    vec2 g = vec2(trackNear(q + vec2(0.05, 0.0)).x - tk.x, trackNear(q + vec2(0.0, 0.05)).x - tk.x) / 0.05;
    s.n = normalize(s.n - vec3(g.x, 0.0, g.y) * sign(tk.x - 0.82) * wall * 0.5 + vec3(g.y, 0.0, -g.x) * (lug - 0.5) * 1.05 * rut);
  }
  float cz_ = saturate(spill * 1.2 + 0.55 * wall + 0.3 * rut) * smoothstep(16.0, 5.0, length(uCamPos - p));
  if (cz_ > 0.01){
    const float ce = 0.011;
    #define CLOD(P) (smoothstep(0.4, 0.66, vnoise2((P) * 15.0 + 3.0)) * 0.6 + smoothstep(0.42, 0.7, vnoise2((P) * 34.0 + 9.0)) * 0.4)
    float c0 = CLOD(q), cx_ = CLOD(q + vec2(ce, 0.0)), cy_ = CLOD(q + vec2(0.0, ce));
    s.n = normalize(s.n - vec3(cx_ - c0, 0.0, cy_ - c0) * (0.019 / ce) * cz_);
    s.albedo *= 1.0 + cz_ * (c0 - 0.45) * 0.34;
    s.ao *= 1.0 - 0.3 * cz_ * (1.0 - c0);
  }
  float dcam = length(uCamPos - p);
  float clump = smoothstep(0.42, 0.72, vnoise2(q * 0.55 + 21.0) * 0.6 + vnoise2(q * 1.7 + 5.0) * 0.4);
  float gravel_ = max(smoothstep(0.5, 0.15, wd) * smoothstep(0.35, 0.65, vnoise2(vec2(wn_.z * 0.35, 1.0))), bank);
  float stony = max(mix(0.08, 0.62, clump) * (1.0 - 0.55 * sand), gravel_ * 0.9);
  stony = max(stony, edge_ * 0.55);
  stony *= (1.0 - 0.45 * rut) * flatg * smoothstep(2.02, 2.3, max(abs(q.x), abs(q.y)));
  vec2 m = q - vec2(-0.55, -2.05);
  vec2 dir = vec2(-0.25, -0.968);
  float al = dot(m, dir), ac = dot(m, vec2(-dir.y, dir.x)) + (vnoise2(q * 0.9 + 4.0) - 0.5) * 0.7;
  float ang = atan(ac, max(al, 0.0) + 1.6);
  float reach = 6.0 + (vnoise2(vec2(ang * 6.0, 2.0)) - 0.5) * 3.8;
  float fan = smoothstep(-0.25, 0.35, al) * smoothstep(reach, reach * 0.3, al) * smoothstep(0.95 + al * 0.55, 0.2, abs(ac));
  stony *= 1.0 - 0.8 * fan;
  fxStones(s, q, 0.25, stony * 0.32, smoothstep(30.0, 18.0, dcam) * smoothstep(3.2, 4.6, length(q)), 3);
  fxStones(s, q + 7.31, 0.12, stony, smoothstep(22.0, 12.0, dcam), 11);
  fxStones(s, q + 3.77, 0.047, stony * 0.8 + 0.1, smoothstep(9.0, 4.5, dcam), 19);
  if (fan > 0.001){
    float grit_ = vnoise2(q * 9.0 + 3.0) * 0.6 + vnoise2(q * 24.0) * 0.4;
    float streak = vnoise2(vec2(ang * 13.0, al * 0.9) + 6.0) * 0.6 + grit_ * 0.4;
    float swept = smoothstep(0.52, 0.7, streak), burnt = smoothstep(0.5, 0.33, streak);
    s.albedo = mix(s.albedo, s.albedo * 1.6 + vec3(0.065, 0.042, 0.02), fan * swept);
    s.albedo = mix(s.albedo, s.albedo * vec3(0.6, 0.55, 0.53), fan * burnt);
    float soot = smoothstep(6.0, 0.9, al + 1.4 * abs(ac) + (vnoise2(q * 2.3) - 0.5) * 2.4) * smoothstep(-0.3, 0.2, al);
    float spoke = smoothstep(0.34, 0.66, vnoise2(vec2(ang * 10.0, al * 0.35) + 1.0));
    soot *= smoothstep(0.22, 0.6, vnoise2(q * 4.3 + 9.0) * 0.35 + grit_ * 0.3 + spoke * 0.45 + 0.12 * burnt - 0.08 * swept);
    s.albedo = mix(s.albedo, vec3(0.036, 0.027, 0.021), soot * 0.52);
    s.rough = mix(s.rough, 0.96, soot);
    s.n = normalize(mix(s.n, n, fan * 0.5));
  }
  float shelf = smoothstep(0.66, 0.9, n.y + 0.14 * (vnoise2(q * 1.9) - 0.5)) * smoothstep(0.6, 1.1, p.y);
  if (shelf > 0.001){
    s.albedo = mix(s.albedo, vec3(0.3, 0.135, 0.062) * (0.8 + 0.32 * vnoise2(q * 1.3 + 4.0) + 0.14 * grain), shelf * 0.85);
    s.rough = mix(s.rough, 0.93, shelf);
  }
  float steep = smoothstep(0.8, 2.4, p.y) * (1.0 - smoothstep(0.72, 0.95, n.y));
  if (steep > 0.001){
    vec2 k = pow(abs(n.xz) + 1e-4, vec2(4.0)); k /= k.x + k.y;
    float y = p.y + 0.02 * p.x + 0.7 * vnoise2(q * 0.06) + 0.16 * vnoise2(q * 0.4) + 0.22 * (vnoise2(q * 1.3) - 0.5);
    float by = y * 0.95 + 0.9 * vnoise2(vec2(y * 0.6, 4.0));
    float id = floor(by), fr = fract(by);
    float hard = fract(sin(id * 91.7) * 4375.85), above = fract(sin((id + 1.0) * 91.7) * 4375.85);
    float thin = vnoise2(vec2(y * 5.0 + 1.3 * vnoise2(q * 0.8), 2.1));
    vec3 tone = mix(vec3(0.62, 0.47, 0.42), vec3(1.24, 1.13, 0.98), smoothstep(0.15, 0.85, hard)) * (0.82 + 0.36 * smoothstep(0.3, 0.7, thin));
    float under = smoothstep(0.68, 0.98, fr) * smoothstep(0.3, 0.75, above);
    float lip = smoothstep(0.22, 0.02, fr) * smoothstep(0.3, 0.75, hard);
    vec3 wb = wallBreaks(q.y, y, p.y) * k.x + wallBreaks(q.x + 17.0, y, p.y) * k.y;
    tone *= (0.74 + 0.52 * wb.x) * (1.0 - 0.34 * wb.y) * (1.0 - 0.42 * under);
    s.albedo *= mix(vec3(1.0), tone, steep);
    float tilt = (wb.x - 0.5) * 1.1 + wb.z * 1.35;
    s.n = normalize(s.n + (vec3(sign(n.z) * k.y, 0.0, -sign(n.x) * k.x) * tilt + vec3(0.0, lip * 0.9 - under * 0.7, 0.0)) * steep);
    s.ao *= 1.0 - steep * (0.45 * under + 0.3 * wb.y);
  }
  float fallen = smoothstep(0.985, 0.93, n.y) * smoothstep(0.56, 0.68, n.y) * smoothstep(0.18, 0.55, p.y)
    * smoothstep(-19.6, -21.0, q.y) * smoothstep(-42.0, -33.0, q.y) * smoothstep(16.0, 11.0, q.x) * smoothstep(-34.0, -28.0, q.x)
    * smoothstep(55.0, 40.0, length(uCamPos - p)) * (0.35 + 0.65 * smoothstep(0.3, 0.6, vnoise2(q * 0.45 + 13.0)));
  fxTalus(s, p, fallen);
}`;

  const RIMS = [
    { path: [[-46, -38], [-32, -50], [-17, -46], [-3, -52.5], [12, -49], [27, -38]], h: 15.6, vary: 3.6, talus: 0.34, k: 2.1, seed: 300, roof: 70, notch: [[35.5, 45.5, 2.1]] },
    { path: [[-55, -26], [-46, -17], [-41, -2], [-45, 14], [-38, 33]], h: 11.2, vary: 3.6, talus: 0.4, k: 1.25, seed: 330, chimneys: 2.4, tuck: [[4, 11, 6.4, 7.6, 1.4], [4, 11, 8.6, 10.2, 1.7]] },
  ];
  const BUTTES = [
    { c: [-164, -84], r: 22, h: 43, talus: 0.42, k: 2.8, seed: 360 },
    { c: [-119, -84], r: 10.5, h: 27, talus: 0.5, k: 2.2, seed: 390 },
    { c: [-216, -87], r: 39, h: 38, talus: 0.4, k: 3.2, seed: 420 },
  ];
  const wallRelief = (w, s, y, L, aux) => {
    const sd = w.seed;
    const butt = (vn(s * 0.072, 0.5, sd) - 0.5) * 7.5 + (vn(s * 0.21, 1.5, sd + 1) - 0.5) * 2.6;
    const endk = smoothstep(0, 16, Math.min(s, L - s)), e_ = endk * 4 + vn(s * 0.4, 6.5, sd + 11) * 0.98;
    const step_ = (Math.floor(e_) + smoothstep(0.55, 1.0, e_ - Math.floor(e_))) / 4;
    const gq = s / 4.6, gi = Math.floor(gq), cap = lerp(hash2(gi, 3, sd + 3), hash2(gi + 1, 3, sd + 3), smoothstep(0.3, 1.0, gq - gi));
    let Hs = (w.h + (vn(s * 0.085, 2.5, sd + 2) - 0.5) * 2 * w.vary) * lerp(0.45, 1, clamp(step_, 0, 1)) + (cap - 0.5) * 1.1;
    if (w.notch) for (const [sa, sb, drop] of w.notch) Hs -= drop * smoothstep(sa - 2.0, sa, s) * (1 - smoothstep(sb, sb + 2.0, s)) * (0.55 + 0.9 * vn(s * 0.7, 3.5, sd + 61));
    const yb = w.chimneys ? y * (0.86 + 0.3 * vn(s * 0.055, 1.5, sd + 42)) + (vn(s * 0.1, 0.5, sd + 40) - 0.5) * 2.2 * smoothstep(1.0, 5.0, y) : y;
    let d = butt + (vn(s * 0.13, y * 0.17, sd + 14) - 0.5) * 3.4 + (vn(s * 0.37, y * 0.45, sd + 15) - 0.5) * 1.3 + strata(s, yb, sd + 10, w.k, aux);
    if (w.chimneys) {
      const gn = vn(s * 0.19 + (vn(y * 0.3, s * 0.07, sd + 30) - 0.5) * 0.7, y * 0.035, sd + 31);
      d -= smoothstep(0.8, 0.98, 1 - Math.abs(gn * 2 - 1)) * w.chimneys;
    }
    if (w.joints) {
      const jq = s / w.joints + (vn(s * 0.31, y * 0.12, sd + 51) - 0.5) * 0.5 + (vn(y * 0.55, s * 0.07, sd + 52) - 0.5) * 0.14;
      const ji = Math.floor(jq), jf = jq - ji, bq = yb / 2.3 + (vn(s * 0.2, 3.5, sd + 55) - 0.5) * 0.4, bi = Math.floor(bq);
      const set_ = (i) => (hash2(i, bi, sd + 53) - 0.5) * 1.3 + (hash2(i, 7, sd + 56) - 0.5) * 1.4;
      d += lerp(set_(ji), set_(ji + 1), smoothstep(0.9, 1.0, jf));
      d -= smoothstep(0.42, 0.05, Math.min(jf, 1 - jf) * w.joints) * (0.35 + 0.9 * hash2(ji + (jf > 0.5 ? 1 : 0), 9, sd + 54)) * smoothstep(0.25, 0.6, vn(y * 0.45, s * 0.1, sd + 57));
    }
    const over = Math.max(0, y - Hs);
    if (over > 0) { const n = Math.floor(over / 0.9), o = (n + smoothstep(0.3, 1, over / 0.9 - n)) * 0.9; d -= Math.min(w.roof || 16, o * o * 0.7 + o * 1.25 + over * 0.2); }
    if (w.tuck) for (const [sa, sb, ya, yc, am] of w.tuck) d -= am * smoothstep(sa - 2.5, sa, s) * (1 - smoothstep(sb, sb + 3, s)) * smoothstep(ya - 1.0, ya, y) * (1 - smoothstep(yc, yc + 1.0, y));
    const Ht = w.h * w.talus * (0.68 + 0.64 * vn(s * 0.11, 4.5, sd + 8)) * lerp(0.55, 1, endk);
    let kind = 0;
    if (y < Ht + 1) {
      const td = butt * 0.6 + (Ht - y) * 1.36 * (0.74 + 0.52 * vn(s * 0.13, 0.5, sd + 4)) - 1.1 * smoothstep(0.22, 0.0, Math.abs(vn(s * 0.34, y * 0.07, sd + 5) - 0.5))
        + (vn(s * 0.45, y * 0.45, sd + 9) - 0.5) * 1.5 + (vn(s * 1.2, y * 1.2, sd + 6) - 0.5) * 0.7 + (vn(s * 3.1, y * 3.1, sd + 7) - 0.5) * 0.22
        + blockLayer(s + (vn(y * 2.1, s * 0.3, sd + 23) - 0.5), y * 1.6, 1.3, 0.95, sd + 21).d * 0.8 + blockLayer(s + 3.1, y * 1.7 + (vn(s * 0.9, 2.5, sd + 24) - 0.5) * 0.6, 0.62, 0.45, sd + 22).d * 0.34;
      if (td > d) { d = td; kind = 1; }
    }
    d -= sq(Math.max(0, 1 - s / 5)) * 6 + sq(Math.max(0, 1 - (L - s) / 5)) * 6;
    aux[3] = kind; aux[4] = Hs;
    return d;
  };
  const butteRadius = (b, a, y, aux) => {
    const sd = b.seed, ca = Math.cos(a), sa = Math.sin(a), r = b.r;
    const foot = r * (1 + 0.2 * Math.cos(2 * a + hash2(sd, 1, 1) * TAU) + 0.12 * Math.cos(3 * a + hash2(sd, 2, 1) * TAU) + 0.22 * (vn(ca * 2.2 + 5, sa * 2.2 + 5, sd) - 0.5));
    const flute = (vn(ca * r * 0.24 + 9, sa * r * 0.24 + 9, sd + 1) - 0.5) * r * 0.2 + (vn(ca * r * 0.62 + 3, sa * r * 0.62 + 3, sd + 2) - 0.5) * 2.2;
    const u = a * r, ui = Math.floor(u / 7), cap = lerp(hash2(ui, 4, sd + 4), hash2(ui + 1, 4, sd + 4), smoothstep(0.75, 1.0, u / 7 - ui));
    const Hs = b.h + (vn(ca * 3 + 7, sa * 3 + 7, sd + 3) - 0.5) * b.h * 0.09 + (cap - 0.5) * 1.6;
    let rr = foot + flute + strata(u, y, sd + 10, b.k, aux)
      + (vn(u * 0.075 + 31, y * 0.085, sd + 8) - 0.5) * r * 0.24 + (vn(u * 0.26, y * 0.3, sd + 9) - 0.5) * 2.4;
    rr -= r * 0.07 * smoothstep(b.h * b.talus, b.h * 0.8, y) - 1.2 * smoothstep(b.h * 0.86, b.h * 0.9, y);
    const Ht = b.h * b.talus;
    let kind = 0;
    if (y < Ht + 1.5) {
      const wob = (vn(ca * r * 0.14 + 5, y * 0.13, sd + 11) - 0.5) * 2.6 + (vn(sa * r * 0.33 + 2, y * 0.31, sd + 13) - 0.5) * 0.9;
      const deep = 0.3 + 1.6 * vn(ca * r * 0.17 + 3, sa * r * 0.17 + 7, sd + 12);
      const td = foot + flute * 0.4 + (Ht - y) * 1.36 * (0.78 + 0.44 * vn(ca * r * 0.3, sa * r * 0.3, sd + 5))
        - 2.0 * deep * smoothstep(0.22, 0.0, Math.abs(vn(ca * r * 0.5 + 1 + wob, sa * r * 0.5 + 1 - wob * 0.6, sd + 6) - 0.5)) + (vn(u * 0.7, y * 0.7, sd + 7) - 0.5) * 0.9;
      if (td > rr) { rr = td; kind = 1; }
    }
    aux[3] = kind; aux[4] = Hs;
    return Math.max(rr, 0.5);
  };

  function buildLand(groundAt) {
    const stage = [0, -10];
    const sun = v3.norm(SUN);
    const rims = RIMS.map((w) => {
      const P = w.path, pts = [];
      for (let i = 0; i + 1 < P.length; i++) {
        const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
        const n = Math.max(8, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 0.25));
        for (let j = 0; j < n; j++) {
          const t = j / n, t2 = t * t, t3 = t2 * t;
          const cr = (k) => 0.5 * (2 * b[k] + (-a[k] + c[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * t3);
          pts.push([cr(0), cr(1)]);
        }
      }
      pts.push(P[P.length - 1]);
      let L = 0;
      const S = pts.map((p, i) => { if (i) L += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); return L; });
      const nor = pts.map((p, i) => {
        const a = pts[Math.max(0, i - 3)], b = pts[Math.min(pts.length - 1, i + 3)];
        let nx = -(b[1] - a[1]), nz = b[0] - a[0];
        const l = Math.hypot(nx, nz) || 1;
        nx /= l; nz /= l;
        if (nx * (stage[0] - p[0]) + nz * (stage[1] - p[1]) < 0) { nx = -nx; nz = -nz; }
        return [nx, nz];
      });
      const H = w.h + w.vary + 2.6, y0 = -1.2, ny = Math.round((H - y0) / 0.13), ns = pts.length - 1;
      const D = new Float32Array((ns + 1) * (ny + 1)), tone = new Float32Array((ns + 1) * (ny + 1)), ledge = new Float32Array((ns + 1) * (ny + 1)), kind = new Uint8Array((ns + 1) * (ny + 1)), top = new Float32Array(ns + 1);
      const aux = [0, 0, 0, 0, 0];
      for (let i = 0; i <= ns; i++) {
        for (let j = 0; j <= ny; j++) {
          const k = j * (ns + 1) + i, y = y0 + (H - y0) * j / ny;
          D[k] = wallRelief(w, S[i], y, L, aux);
          tone[k] = aux[0]; ledge[k] = aux[2]; kind[k] = aux[3]; top[i] = aux[4];
        }
      }
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
      x0 -= 14; x1 += 14; z0 -= 14; z1 += 14;
      const cell = 0.6, mw = Math.ceil((x1 - x0) / cell) + 1, mh = Math.ceil((z1 - z0) / cell) + 1;
      const mapI = new Int16Array(mw * mh).fill(-1), mapD = new Float32Array(mw * mh);
      for (let b = 0; b < mh; b++) for (let a = 0; a < mw; a++) {
        const x = x0 + a * cell, z = z0 + b * cell;
        let best = 1e9, bi = -1;
        for (let i = 0; i <= ns; i += 2) { const dd = (x - pts[i][0]) ** 2 + (z - pts[i][1]) ** 2; if (dd < best) { best = dd; bi = i; } }
        if (best > 200) continue;
        mapI[b * mw + a] = bi;
        mapD[b * mw + a] = (x - pts[bi][0]) * nor[bi][0] + (z - pts[bi][1]) * nor[bi][1];
      }
      const inside = (x, y, z) => {
        const a = Math.round((x - x0) / cell), b = Math.round((z - z0) / cell);
        if (a < 0 || b < 0 || a >= mw || b >= mh) return false;
        const i = mapI[b * mw + a];
        if (i < 0 || y > top[i]) return false;
        const j = Math.max(0, Math.min(ny, Math.round((y - y0) / (H - y0) * ny)));
        const d = mapD[b * mw + a];
        return d < D[j * (ns + 1) + i] - 0.25 && d > -12;
      };
      return { pts, nor, S, D, tone, ledge, kind, ns, ny, y0, H, inside };
    });
    const buttes = BUTTES.map((b) => {
      const na = Math.max(160, Math.round(b.r * 11)), y0 = -3, H = b.h + b.h * 0.05 + 1.2, ny = Math.round((H - y0) / Math.max(0.3, b.h / 110)), cap = 10;
      const a0 = Math.atan2(b.c[1] - stage[1], b.c[0] - stage[0]);
      const R = new Float32Array((na + 1) * (ny + 1)), tone = new Float32Array((na + 1) * (ny + 1)), ledge = new Float32Array((na + 1) * (ny + 1)), kind = new Uint8Array((na + 1) * (ny + 1)), top = new Float32Array(na + 1);
      const aux = [0, 0, 0, 0, 0];
      for (let i = 0; i <= na; i++) {
        const a = (i / na) * TAU - Math.PI;
        for (let j = 0; j <= ny; j++) {
          const k = j * (na + 1) + i, y = y0 + (H - y0) * j / ny;
          R[k] = butteRadius(b, a, y, aux);
          tone[k] = aux[0]; ledge[k] = aux[2]; kind[k] = aux[3]; top[i] = aux[4];
        }
      }
      const inside = (x, y, z) => {
        const dx = x - b.c[0], dz = z - b.c[1], rr = Math.hypot(dx, dz);
        if (rr > b.r * 2.6) return false;
        let a = Math.atan2(dz, dx) - a0;
        a -= Math.floor((a + Math.PI) / TAU) * TAU;
        const i = Math.round((a + Math.PI) / TAU * na);
        if (y > top[i]) return false;
        const j = Math.max(0, Math.min(ny, Math.round((y - y0) / (H - y0) * ny)));
        return rr < R[j * (na + 1) + i] - 0.6;
      };
      return { b, na, ny, cap, y0, H, a0, R, tone, ledge, kind, top, inside };
    });
    const solids = [...rims, ...buttes];
    const sunAt = (x, y, z, nx, ny_, nz) => {
      if (nx * sun[0] + ny_ * sun[1] + nz * sun[2] < -0.1) return 0;
      let t = 0.45;
      while (t < 130) {
        const qx = x + sun[0] * t + nx * 0.2, qy = y + sun[1] * t + ny_ * 0.2, qz = z + sun[2] * t + nz * 0.2;
        if (qy > 48) break;
        for (const m of solids) if (m.inside(qx, qy, qz)) return 0;
        t += Math.max(0.35, t * 0.11);
      }
      return 1;
    };

    const verts = [], idx = [];
    const grid = (nu, nv, pos, depth, info, facing, wrap) => {
      const base = verts.length / 11;
      const id = (i, j) => Math.max(0, Math.min(nv, j)) * (nu + 1) + (wrap ? ((i % nu) + nu) % nu : Math.max(0, Math.min(nu, i)));
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const k = id(i, j), a = id(i - 1, j) * 3, b = id(i + 1, j) * 3, c = id(i, j - 1) * 3, d = id(i, j + 1) * 3, p = k * 3;
        let n = v3.norm(v3.cross([pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]], [pos[d] - pos[c], pos[d + 1] - pos[c + 1], pos[d + 2] - pos[c + 2]]));
        const f = facing(i, j);
        if (!(n[0] === n[0]) || (!n[0] && !n[1] && !n[2])) n = f;
        if (v3.dot(n, f) < 0) n = v3.scale(n, -1);
        let ao = 1;
        if (depth) {
          const around = (depth[id(i + 6, j)] + depth[id(i - 6, j)] + depth[id(i, j + 7)] + depth[id(i, j - 7)]) / 4;
          const wide = (depth[id(i + 17, j)] + depth[id(i - 17, j)] + depth[id(i + 12, j + 14)] + depth[id(i - 12, j + 14)]) / 4;
          const slot = wrap ? 0 : Math.max(0, (depth[id(i + 2, j)] + depth[id(i - 2, j)]) / 2 - depth[k]);
          ao = clamp(1 - Math.max(0, around - depth[k]) * 0.3 - Math.max(0, wide - depth[k]) * 0.1 - slot * 0.55, 0.3, 1);
        }
        const q = info(i, j);
        verts.push(pos[p], pos[p + 1], pos[p + 2], n[0], n[1], n[2], sunAt(pos[p], pos[p + 1], pos[p + 2], n[0], n[1], n[2]), ao, q[0], q[1], q[2]);
      }
      const lit = new Float32Array((nu + 1) * (nv + 1));
      for (let k = 0; k < lit.length; k++) lit[k] = verts[(base + k) * 11 + 6];
      const tmp = new Float32Array(lit.length);
      for (let pass = 0; pass < 6; pass++) {
        for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) tmp[j * (nu + 1) + i] = 0.25 * lit[id(i - 1, j)] + 0.5 * lit[id(i, j)] + 0.25 * lit[id(i + 1, j)];
        for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) lit[j * (nu + 1) + i] = 0.25 * tmp[id(i, j - 1)] + 0.5 * tmp[id(i, j)] + 0.25 * tmp[id(i, j + 1)];
      }
      for (let k = 0; k < lit.length; k++) verts[(base + k) * 11 + 6] = lit[k];
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
        const L_ = (k) => verts[k * 11 + 6] + 0.5 * verts[k * 11 + 7];
        if (Math.abs(L_(a) - L_(d)) < Math.abs(L_(b) - L_(c))) idx.push(a, b, d, a, d, c);
        else idx.push(a, b, c, b, d, c);
      }
    };
    const stepBack = (y, side_) => {
      let c = 0, h = 0.8;
      for (let b = 0; b < 18 && h < y + 0.2; b++) {
        c += (0.08 + Math.pow(hash2(b, side_, 173), 2) * 0.85) * smoothstep(h - 0.14, h + 0.14, y);
        h += 0.9 + hash2(b, side_ + 7, 174) * 1.6;
      }
      return c;
    };
    for (const r of rims) {
      const nu = r.ns, nv = r.ny, pos = new Float32Array((nu + 1) * (nv + 1) * 3);
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const k = j * (nu + 1) + i, y = r.y0 + (r.H - r.y0) * j / nv, d = r.D[k];
        const s0 = r.S[i], near = s0 < r.S[nu] - s0, sE = Math.min(s0, r.S[nu] - s0);
        const cut = stepBack(y, near ? 1 : 4) * smoothstep(10, 0, sE) * (near ? 1 : -1);
        const i0 = Math.max(i - 1, 0), i1 = Math.min(i + 1, nu), tx = r.pts[i1][0] - r.pts[i0][0], tz = r.pts[i1][1] - r.pts[i0][1], tl = Math.hypot(tx, tz) || 1;
        pos.set([r.pts[i][0] + r.nor[i][0] * d + (tx / tl) * cut, y, r.pts[i][1] + r.nor[i][1] * d + (tz / tl) * cut], k * 3);
      }
      grid(nu, nv, pos, r.D, (i, j) => { const k = j * (nu + 1) + i; return [r.tone[k], r.ledge[k], r.kind[k]]; }, (i, j) => v3.norm([r.nor[i][0], 0.35, r.nor[i][1]]), false);
    }
    for (const t of buttes) {
      const { b, na, ny, cap, y0, H, a0 } = t;
      const nv = ny + cap, pos = new Float32Array((na + 1) * (nv + 1) * 3), depth = new Float32Array((na + 1) * (nv + 1));
      const axisDir = [];
      for (let i = 0; i <= na; i++) axisDir.push([Math.cos((i / na) * TAU - Math.PI + a0), Math.sin((i / na) * TAU - Math.PI + a0)]);
      for (let i = 0; i <= na; i++) {
        const top = t.top[i], jt = Math.max(0, Math.min(ny, Math.floor((top - y0) / (H - y0) * ny))), rimR = t.R[jt * (na + 1) + i];
        for (let j = 0; j <= nv; j++) {
          let y, r;
          if (j <= ny) { y = y0 + (H - y0) * j / ny; r = t.R[j * (na + 1) + i]; if (y > top) { y = top + (y - top) * 0.12; r = rimR - (y - top) * 3.5 - 0.4; } }
          else { const v = (j - ny) / cap; y = top + 0.3 + 1.6 * v * (2 - v) * (0.6 + 0.8 * vn(v * 3, i * 0.07, b.seed)); r = Math.max(0, (rimR - 1.2) * (1 - v)); }
          const k = j * (na + 1) + i;
          depth[k] = r;
          pos.set([b.c[0] + axisDir[i][0] * r, y, b.c[1] + axisDir[i][1] * r], k * 3);
        }
      }
      const tone = (i, j) => { const k = Math.min(j, ny) * (na + 1) + i; return [t.tone[k], t.ledge[k], j > ny ? 1 : t.kind[k]]; };
      grid(na, nv, pos, depth, tone, (i, j) => (j > ny ? [0, 1, 0] : v3.norm([axisDir[i][0], 0.25, axisDir[i][1]])), true);
    }
    return { verts: new Float32Array(verts), idx: new Uint32Array(idx) };
  }

  function buildMounds(plantSets, groundAt) {
    const verts = [], idx = [], R = FX.rng(4417);
    const push = (p, n, ao, rad, kind) => { verts.push(p[0], p[1], p[2], n[0], n[1], n[2], 1, ao, 0.5, rad, kind); return verts.length / 11 - 1; };
    for (const set of plantSets) {
      for (const it of set.items) {
        if (Math.hypot(it.x, it.z + 9) > 34) continue;
        const v = set.variants[it.vi], rad = Math.min(1.1, v.radius * it.scale * (0.85 + 0.3 * R()));
        const hm = 0.035 + 0.06 * rad * R(), lean = R() * TAU, ex = 1 + 0.3 * R();
        const at = (u, a) => {
          const x = it.x + Math.cos(a) * rad * u * ex + Math.cos(lean) * rad * 0.12 * u, z = it.z + Math.sin(a) * rad * u + Math.sin(lean) * rad * 0.12 * u;
          return [x, groundAt(x, z) + hm * Math.max(0, 1 - u * u * 0.9) - 0.012 * u + (vn(x * 13, z * 13, 5) - 0.5) * 0.014, z];
        };
        const S = 16, RINGS = [0.34, 0.66, 0.92, 1.15];
        const centre = push(at(0, 0), [0, 1, 0], 0.55, 0, 2);
        const rings = RINGS.map((u) => Array.from({ length: S }, (_, k) => {
          const a = (k / S) * TAU + u, p = at(u, a), slope = hm * 1.8 * u / rad;
          return push(p, v3.norm([Math.cos(a) * slope, 1, Math.sin(a) * slope]), 0.55 + 0.45 * Math.min(1, u * 1.1), u, 2);
        }));
        for (let k = 0; k < S; k++) {
          idx.push(centre, rings[0][(k + 1) % S], rings[0][k]);
          for (let r = 0; r + 1 < rings.length; r++) idx.push(rings[r][k], rings[r][(k + 1) % S], rings[r + 1][k], rings[r][(k + 1) % S], rings[r + 1][(k + 1) % S], rings[r + 1][k]);
        }
        const twigs = Math.round(10 + 22 * rad);
        for (let t = 0; t < twigs; t++) {
          const u = Math.pow(R(), 0.7) * 1.15, a = R() * TAU, p = at(u, a), dir = R() * TAU, len = 0.025 + 0.06 * R(), wid = 0.003 + 0.006 * R() * R();
          const c = Math.cos(dir), s = Math.sin(dir), lift = 0.006 + 0.012 * R();
          const q = [[p[0] - c * len - s * wid, p[1] + lift, p[2] - s * len + c * wid], [p[0] - c * len + s * wid, p[1] + lift, p[2] - s * len - c * wid],
            [p[0] + c * len + s * wid, p[1] + lift + (R() - 0.5) * 0.02, p[2] + s * len - c * wid], [p[0] + c * len - s * wid, p[1] + lift, p[2] + s * len + c * wid]];
          const tone = 0.3 + 0.7 * R(), b = verts.length / 11;
          for (const pt of q) push(pt, [0, 1, 0], tone, u, 3);
          idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
        }
      }
    }
    for (const [bx, bz, br] of SAND_BANKS) {
      const hm = 0.03 + 0.05 * br * (0.5 + R()), lean = R() * TAU, S = 24, RINGS = [0.3, 0.55, 0.78, 0.98, 1.2];
      const at = (u, a) => {
        const lob = 1 + 0.55 * vn(a * 1.3, br * 7, 3) - 0.25, x = bx + (Math.cos(a) * lob + Math.cos(lean) * 0.35 * u) * br * u, z = bz + (Math.sin(a) * lob + Math.sin(lean) * 0.35 * u) * br * u;
        return [x, groundAt(x, z) + hm * Math.max(0, 1 - u * u * 0.85) - 0.014 * u + (vn(x * 9, z * 9, 15) - 0.5) * 0.018, z];
      };
      const bank = (p, n, ao, u) => { verts.push(p[0], p[1], p[2], n[0], n[1], n[2], 1, ao, 0, u, 2); return verts.length / 11 - 1; };
      const centre = bank(at(0, 0), [0, 1, 0], 0.55, 0);
      const rings = RINGS.map((u) => Array.from({ length: S }, (_, k) => {
        const a = (k / S) * TAU + u, slope = hm * 1.7 * u / br;
        return bank(at(u, a), v3.norm([Math.cos(a) * slope, 1, Math.sin(a) * slope]), 0.6 + 0.4 * Math.min(1, u * 1.2), Math.min(1.1, u));
      }));
      for (let k = 0; k < S; k++) {
        idx.push(centre, rings[0][(k + 1) % S], rings[0][k]);
        for (let r = 0; r + 1 < rings.length; r++) idx.push(rings[r][k], rings[r][(k + 1) % S], rings[r + 1][k], rings[r][(k + 1) % S], rings[r + 1][(k + 1) % S], rings[r + 1][k]);
      }
    }
    return { verts: new Float32Array(verts), idx: new Uint32Array(idx) };
  }

  const LAND_VS = `
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNrm;
layout(location = 2) in vec4 aInfo;
layout(location = 3) in float aKind;
uniform float uTime;
uniform vec3 uRing;
out vec3 vPos, vNrm;
out vec4 vInfo;
out float vKind;
void main(){
  vec3 pos = aPos;
  if (aKind > 3.5){
    float s = aInfo.w, w = 6.2831853 / ${DUR.toFixed(1)};
    vec3 rel = aPos - uRing;
    float yaw = s * (0.28 * sin(uTime * w * 4.0) + 0.14 * sin(uTime * w * 11.0 + 1.3));
    float dip = s * (0.18 * sin(uTime * w * 3.0 + 2.0) + 0.07 * sin(uTime * w * 13.0));
    rel.xz = mat2(cos(yaw), sin(yaw), -sin(yaw), cos(yaw)) * rel.xz;
    rel.y -= dip * length(rel.xz);
    pos = uRing + rel + aNrm * (0.042 * s * sin(s * 17.0 - uTime * w * 29.0 + aPos.y * 8.0) + 0.02 * s * sin(s * 41.0 - uTime * w * 67.0 + aPos.x * 23.0));
    pos.y += 0.035 * s * s * sin(s * 11.0 - uTime * w * 37.0);
  }
  vPos = pos; vNrm = aNrm; vInfo = aInfo; vKind = aKind; gl_Position = uViewProj * vec4(pos, 1.0);
}`;
  const LAND_FS = () => `
#include <worldlight>
#include <color>
in vec3 vPos, vNrm;
in vec4 vInfo;
in float vKind;
out vec4 o;
${STRATA_GLSL}
#ifdef FX_MOUNDS
${GROUND_MOD}
#endif
vec4 blockCell(vec2 p){
  ivec2 i = ivec2(floor(p)); vec2 f = fract(p); float f1 = 8.0, f2 = 8.0, id = 0.0, up = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    vec3 h = hashI3(ivec3(i + ivec2(x, y), 29)); vec2 d = vec2(x, y) + h.xy - f; float r = abs(d.x) * 0.9 + abs(d.y) * 0.8 + 0.3 * length(d);
    if (r < f1){ f2 = f1; f1 = r; id = h.z; up = -d.y + 0.35 * d.x * (h.x - 0.5); } else if (r < f2) f2 = r;
  }
  return vec4(f1 * 0.62, f2 * 0.62, id, up);
}
vec4 brokenStone(vec2 p, float bare){
  ivec2 i = ivec2(floor(p)); vec2 f = fract(p); float best = -1.0, under = 0.0; vec3 hit = vec3(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    vec3 h = hashI3(ivec3(i + ivec2(x, y), 41)), g = hashI3(ivec3(i + ivec2(x, y), 43));
    if (h.z < bare) continue;
    vec2 d = f - vec2(x, y) - h.xy;
    float a = (g.x - 0.5) * 1.5, c = cos(a), sn = sin(a);
    mat2 R = mat2(c, -sn, sn, c);
    vec2 sz = vec2(0.3 + 0.34 * g.y, 0.2 + 0.24 * g.z), q = R * d / sz, k = normalize(vec2(g.z - 0.45, g.y - 0.55) + 1e-3);
    float e = max(max(abs(q.x), abs(q.y)) - 1.0, max(dot(q, k) - 0.86, abs(q.x) + abs(q.y) - 1.6));
    if (e < 0.0 && h.z > best){ best = h.z; hit = vec3(smoothstep(0.0, -0.12, e), fract(h.z * 17.31 + g.x), q.y + q.x * (g.x - 0.5) * 0.9); }
    vec2 q2 = R * (d + vec2(0.0, 0.14)) / sz;
    under = max(under, smoothstep(0.1, -0.1, max(max(abs(q2.x), abs(q2.y)) - 1.0, dot(q2, k) - 0.86)));
  }
  return vec4(hit, under);
}
void main(){
  vec3 p = vPos, ng = normalize(vNrm);
  vec3 v = normalize(uCamPos - p);
  if (!gl_FrontFacing && vKind > 2.5) ng = -ng;
  vec3 dpx = dFdx(p), dpy = dFdy(p);
  Surface s = Surface(vec3(0.2), ng, 0.9, 0.5, 1.0, 0.0);
  vec3 glow = vec3(0.0);
  float sun = vInfo.x;
  if (vKind < 1.5){
    s = fxTriplanar(MAT_SANDSTONE, p, ng, 5.5, dpx, dpy);
    Surface big = fxTriplanar(MAT_ROCK, p, ng, 17.0, dpx, dpy);
    s.n = normalize(s.n + (big.n - ng) * 1.1);
    float grain = clamp(luma(s.albedo) / 0.25, 0.7, 1.28) * clamp(0.5 + 0.5 * luma(big.albedo) / 0.17, 0.72, 1.18);
    float scree = step(0.5, vKind);
    if (scree < 0.5){
      canyonRock(s, p, ng, vec3(vInfo.z, 0.0, vInfo.w), grain, mix(1.6, 2.4, smoothstep(55.0, 90.0, length(p - uCamPos))));
      float nearJ = smoothstep(80.0, 60.0, length(p - uCamPos)) * (1.0 - smoothstep(0.45, 0.75, ng.y));
      if (nearJ > 0.0){
        float al = p.x + p.z * 0.83 + 0.6 * vnoise(p * vec3(0.35, 0.6, 0.35)) + 0.09 * vnoise(p * vec3(1.3, 2.0, 1.3) + 4.0);
        float tier = floor((p.y + 1.3 * vnoise2(vec2(al * 0.11, 2.0))) / 2.6);
        float seg = al * 0.33 + fract(sin(tier * 127.1) * 43758.5) * 5.0;
        float cid = floor(seg);
        vec3 h = hashI3(ivec3(int(cid), int(tier), 83));
        float dj = (seg - cid - 0.3 - 0.4 * h.x) / 0.33;
        float wj = (0.07 + 0.2 * h.y * h.y) * (0.6 + 0.8 * vnoise(p * 2.1));
        float open_ = step(0.22, h.z) * nearJ * (0.3 + 0.7 * smoothstep(0.25, 0.65, vnoise(vec3(p.y * 0.9, cid * 3.7, tier * 5.1))));
        float crev = smoothstep(wj * 1.25, wj * 0.1, abs(dj)) * open_;
        float lip = smoothstep(wj * 3.2, wj, abs(dj)) * open_ * (1.0 - crev);
        vec3 along = normalize(vec3(1.0, 0.0, 0.83));
        s.albedo *= 1.0 - 0.36 * crev;
        s.ao *= 1.0 - 0.4 * crev;
        s.n = normalize(s.n + along * sign(dj) * lip * 0.75);
        s.albedo *= mix(1.0, 0.84 + 0.32 * h.x, 0.6 * nearJ);
      }
      float nearW = smoothstep(75.0, 45.0, length(p - uCamPos));
      if (nearW > 0.0){
        float a_ = vnoise(p * vec3(3.4, 5.0, 3.4) + 3.0), b_ = vnoise(p * vec3(9.0, 13.0, 9.0) + 11.0);
        float bed_ = smoothstep(0.09, 0.02, abs(vnoise2(vec2(p.y * 4.2 + 0.8 * vnoise(p * 0.6), (p.x + p.z * 0.83) * 0.17)) - 0.5));
        float part_ = vnoise2(vec2(p.y * 9.5 + 1.4 * vnoise(p * 0.9), (p.x + p.z * 0.83) * 0.45));
        s.albedo *= mix(1.0, (0.68 + 0.42 * a_ + 0.26 * b_) * (1.0 - 0.3 * bed_) * (1.0 - 0.32 * smoothstep(0.1, 0.02, abs(part_ - 0.5)) + 0.14 * smoothstep(0.1, 0.02, abs(part_ - 0.62))), nearW);
        s.ao *= 1.0 - 0.3 * nearW * smoothstep(0.62, 0.8, b_) * smoothstep(0.35, 0.6, a_);
        float grit_ = vnoise(p * vec3(11.0, 15.0, 11.0) + 7.0) - 0.5, peb_ = vnoise(p * vec3(6.0, 8.0, 6.0) + 31.0);
        s.albedo *= 1.0 + (0.34 * grit_ - 0.22 * smoothstep(0.72, 0.86, peb_)) * nearW;
        vec2 ju = vec2(p.x + p.z * 0.83 + 1.3 * vnoise(p * 0.45), p.y * 0.4 + 0.3 * vnoise(p * 0.9 + 5.0));
        vec4 c = blockCell(ju * 1.15), c2 = blockCell(ju * 3.1 + 17.0);
        vec3 lean = hash33(vec3(c.z * 91.0, 1.0, 4.0)) - 0.5, lean2 = hash33(vec3(c2.z * 53.0, 2.0, 7.0)) - 0.5;
        s.n = normalize(s.n + (lean * vec3(1.0, 0.6, 1.0) * 0.66 + lean2 * 0.44) * nearW);
        float open_ = smoothstep(0.38, 0.62, vnoise(p * 0.8 + 21.0));
        float joint = smoothstep(0.08, 0.008, c.y - c.x) * open_ + 0.35 * smoothstep(0.06, 0.01, c2.y - c2.x) * (1.0 - open_) * step(0.7, c2.z);
        joint *= smoothstep(0.2, 0.75, vnoise(p * vec3(2.3, 3.1, 2.3) + 41.0)) * (0.55 + 0.9 * vnoise(p * 7.0));
        s.albedo *= 1.0 - 0.24 * joint * nearW;
        s.ao *= 1.0 - 0.32 * joint * nearW;
        s.albedo *= mix(1.0, 0.86 + 0.28 * fract(c.z * 13.0), 0.7 * nearW);
      }
      float midW = smoothstep(150.0, 80.0, length(p - uCamPos));
      if (midW > 0.0){
        float along = p.x + p.z * 0.83;
        float run = vnoise2(vec2(along * 1.25 + 0.6 * vnoise(p * 0.35), p.y * 0.07));
        float patchy_ = smoothstep(0.38, 0.66, vnoise2(vec2(along * 0.21 + 7.0, p.y * 0.23)));
        float varnish = smoothstep(0.56, 0.76, run) * patchy_ * (1.0 - saturate(ng.y * 1.6));
        s.albedo *= mix(vec3(1.0), vec3(0.55, 0.48, 0.47), varnish * midW);
        float g_ = vnoise(p * vec3(1.3, 2.3, 1.3) + 9.0) * 0.6 + vnoise(p * vec3(3.1, 4.6, 3.1) + 4.0) * 0.4;
        s.albedo *= mix(1.0, 0.74 + 0.52 * g_, midW * (1.0 - nearW * 0.6));
        s.n = normalize(s.n + (vec3(vnoise(p * 1.7), vnoise(p * 1.7 + 13.0), vnoise(p * 1.7 + 29.0)) - 0.5) * 0.45 * midW);
      }
      float scrubW = smoothstep(70.0, 100.0, length(p - uCamPos)) * smoothstep(0.45, 0.75, ng.y);
      if (scrubW > 0.0){
        float clump = smoothstep(0.46, 0.68, vnoise(p * 0.1 + 3.0));
        float dots = smoothstep(0.62, 0.71, vnoise(p * vec3(0.55, 0.7, 0.55) + 17.0)) * clump;
        s.albedo = mix(s.albedo, vec3(0.035, 0.045, 0.02), dots * scrubW * 0.85);
      }
      float farC = smoothstep(80.0, 130.0, length(p - uCamPos)) * (1.0 - saturate(ng.y * 1.6));
      if (farC > 0.0){
        float along = p.x + p.z * 0.83;
        float jv = vnoise2(vec2(along * 0.5 + 0.5 * vnoise(p * 0.11), p.y * 0.03 + 3.0));
        float jv2 = vnoise2(vec2(along * 1.3 + 9.0, p.y * 0.11));
        float split_ = smoothstep(0.07, 0.0, abs(jv - 0.5)) * smoothstep(0.3, 0.6, vnoise(p * 0.17 + 5.0));
        s.albedo *= (1.0 - 0.4 * split_ * farC) * mix(1.0, 0.8 + 0.4 * jv2, farC);
        s.ao *= 1.0 - 0.3 * split_ * farC;
      }
      s.rough = 1.0;
      s.n = normalize(s.n + v * max(0.2 - dot(s.n, v), 0.0));
    }
    else {
      vec2 uv = vec2(p.x + p.z * 0.83, p.y * 1.75);
      vec3 grit = vec3(0.27, 0.105, 0.048) * (0.72 + 0.56 * vnoise(p * 2.7)) * (0.85 + 0.3 * vnoise(p * 9.0));
      s.albedo = grit;
      vec3 n = ng;
      float held = 0.0;
      float farW = smoothstep(75.0, 130.0, length(p - uCamPos));
      vec2 warp = vec2(vnoise(p * 1.3), vnoise(p * 1.3 + 3.0)) * 0.16;
      for (int o_ = 0; o_ < 3; o_++){
        float sc = o_ == 0 ? 0.34 : o_ == 1 ? 0.85 : 2.1;
        vec4 c = brokenStone(uv * sc + float(o_) * 7.3 + warp * sc, o_ == 0 ? mix(0.5, 0.86, farW) : mix(0.36, 0.66, farW));
        float blk = c.x * (1.0 - held);
        if (blk > 0.001){
          vec3 h = hash33(vec3(c.y * 91.0, float(o_), 2.0)) - 0.5;
          float blk_ = blk * (1.0 - 0.62 * farW);
          float top = smoothstep(0.05, 0.3, c.z);
          n = normalize(mix(n, normalize(ng + h * 1.3 + vec3(0.0, 0.95 * top, 0.0)), blk_));
          float t_ = fract(c.y * 7.7);
          vec3 bc = bedColor(t_ * t_ * 0.92) * (0.72 + 0.5 * fract(c.y * 23.0)) * (0.8 + 0.3 * grain);
          bc *= mix(1.0, mix(0.78, 1.45, top), 1.0 - 0.6 * farW);
          s.albedo = mix(s.albedo, mix(grit, bc, 0.85), blk_);
          s.ao *= mix(1.0, mix(0.72, 1.08, top), blk_);
          held = max(held, blk);
        }
        s.ao *= 1.0 - 0.45 * c.w * (1.0 - held) * (1.0 - 0.75 * farW);
      }
      s.ao *= mix(0.68, 1.05, held);
      s.albedo *= mix(0.82, 1.08, held) * (0.72 + 0.56 * vnoise(p * 2.3 + 5.0)) * (0.84 + 0.32 * vnoise(p * 5.6));
      vec3 rough_ = vec3(vnoise(p * 3.7), vnoise(p * 3.7 + 11.0), vnoise(p * 3.7 + 23.0)) - 0.5;
      s.n = normalize(n + (s.n - ng) * 0.6 + rough_ * 0.9);
      s.rough = 0.93;
      if (farW > 0.0){
        float clump = smoothstep(0.42, 0.66, vnoise(p * 0.09 + 3.0));
        float dots = smoothstep(0.6, 0.69, vnoise(p * vec3(0.48, 0.62, 0.48) + 17.0)) * clump;
        s.albedo = mix(s.albedo, vec3(0.032, 0.042, 0.019), dots * farW * 0.9);
        float big = smoothstep(0.79, 0.83, vnoise(p * 0.42 + 41.0));
        s.albedo = mix(s.albedo, vec3(0.46, 0.26, 0.13) * (0.85 + 0.3 * vnoise(p * 1.7)), big * farW * 0.8);
        float along = (p.x + p.z * 0.83) * 0.55 + 1.6 * vnoise(p * 0.16) + 0.5 * vnoise(p * 0.7);
        float gully = vnoise2(vec2(along * 1.4, p.y * 0.05)) * 0.65 + vnoise2(vec2(along * 3.3 + 9.0, p.y * 0.16)) * 0.35;
        float band = vnoise2(vec2(along * 0.3 + 4.0, p.y * 0.42 + 0.4 * vnoise(p * 0.3)));
        float fine = vnoise2(vec2(along * 7.0 + 3.0 + 2.6 * vnoise(p * 0.45), p.y * 0.55));
        float fineOn = smoothstep(0.38, 0.66, vnoise(p * 0.23 + 8.0));
        s.albedo *= mix(1.0, (0.66 + 0.6 * gully) * (0.86 + 0.3 * band) * (1.0 + (0.34 * fine - 0.17) * fineOn), farW);
        s.ao *= 1.0 - 0.3 * farW * smoothstep(0.45, 0.25, gully);
      }
    }
    s.ao *= vInfo.y;
    s.n = normalize(mix(ng, s.n, 0.9));
  } else if (vKind < 2.5){
#ifdef FX_MOUNDS
    if (vInfo.w > 0.72 + 0.4 * vnoise(vec3(p.xz * 11.0, 1.0))) discard;
    s = fxGround(MAT_SOIL, p, ng, ${GROUND_SCALE.toFixed(2)}, dpx, dpy);
    float m1 = gfbm(vec3(p.xz * 0.031, 7.0), 4), m2 = gfbm(vec3(p.xz * 0.19, 3.0), 3);
    s.albedo *= vec3(${GROUND_TINT.join(', ')}) * max(1.0 + ${GROUND_MACRO.toFixed(2)} * (m1 * 1.1 + m2 * 0.45), 0.35);
    vec3 noEmit = vec3(0.0);
    fxGroundMod(s, p, ng, noEmit);
    float litter = smoothstep(0.55, 0.0, vInfo.w + (vnoise2(p.xz * 23.0) - 0.5) * 0.5) * step(0.25, vInfo.z);
    s.albedo = mix(s.albedo, vec3(0.13, 0.085, 0.05) * (0.6 + 0.9 * step(0.55, vnoise2(p.xz * 61.0))), litter * 0.75);
    s.ao *= vInfo.y;
    sun = fxSunShadow(p, ng);
#endif
  } else if (vKind < 3.5){
    s.albedo = mix(vec3(0.062, 0.028, 0.013), vec3(0.25, 0.135, 0.06), vInfo.y) * (0.8 + 0.4 * vnoise(p * 80.0));
    s.ao = 0.55;
    s.rough = 1.0;
    sun = fxSunShadow(p, vec3(0.0, 1.0, 0.0));
  } else {
    if (!gl_FrontFacing) ng = -ng;
    vec3 c = vInfo.z < 0.5 ? vec3(0.66, 0.16, 0.018) : vec3(0.58, 0.52, 0.42);
    c *= 0.97 + 0.06 * vnoise(p * 3.0);
    c = mix(c, vec3(0.3, 0.19, 0.11), 0.5 * smoothstep(0.42, 0.8, vnoise(p * 7.0 + 3.0) * 0.7 + 0.35 * vInfo.w));
    float seam = smoothstep(0.022, 0.008, abs(fract(vInfo.w * 5.0 + 0.5) - 0.5));
    c *= 1.0 - 0.18 * seam;
    s.albedo = c; s.rough = 0.55;
    float fold = sin(vInfo.w * 74.0 + 5.0 * vnoise(p * 5.0 + 2.0)) * (0.08 + 0.34 * vInfo.w);
    s.n = normalize(ng + vec3(0.0, fold * 0.28, 0.0) + (vec3(vnoise(p * 5.0), vnoise(p * 5.0 + 3.0), vnoise(p * 5.0 + 7.0)) - 0.5) * 0.08);
    s.ao *= 0.92 + 0.08 * fold;
    sun = 1.0;
    glow = c * uWSunColor * 0.15 * saturate(dot(-ng, uWSunDir) + 0.2);
  }
#ifdef FX_MOUNDS
  vec3 col = fxWorldLight(s, p, v, sun) + glow;
#else
  vec3 col = fxSunLight(s, v, uWSunDir, uWSunColor) * sun + fxAmbient(s, v, uWAmbSky, uWAmbGround) + glow;
  if (vKind < 1.5) col += s.albedo * vec3(0.116, 0.056, 0.028) * saturate(dot(s.n, vec3(0.83, -0.22, -0.51)) * 0.7 + 0.3) * s.ao;
#endif
  o = vec4(fxAtmos(col, uCamPos, p), 1.0);
}`;

  class Land {
    constructor(world) {
      this.world = world;
      const G = world.G;
      this.prog = world.ctx.program(world.defines + LAND_FS(), { vs: LAND_VS, name: 'autocannon/land' });
      this.moundProg = world.ctx.program(world.defines + '\n#define FX_MOUNDS\n' + LAND_FS(), { vs: LAND_VS, name: 'autocannon/mounds' });
      this.rock = this.upload(buildLand((x, z) => world.heightAt(x, z)));
      this.mounds = null;
    }
    upload(mesh) {
      const gl = this.world.G.gl, vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, mesh.verts, gl.STATIC_DRAW);
      for (const [loc, size, off] of [[0, 3, 0], [1, 3, 3], [2, 4, 6], [3, 1, 10]]) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 44, off * 4); }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.idx, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      return { vao, count: mesh.idx.length };
    }
    draw(w, f) {
      if (!this.sock) this.sock = this.upload({ verts: new Float32Array(SOCK.verts), idx: new Uint32Array(SOCK.idx) });
      if (!this.mounds) this.mounds = this.upload(buildMounds(w.items.filter((it) => it && Array.isArray(it.items) && it.variants && it.items.length && it.items[0].vi !== undefined), (x, z) => w.heightAt(x, z)));
      const G = this.world.G, gl = G.gl;
      G.bind(f.scene);
      G.setState({ depthTest: true, depthWrite: true });
      const uni = { ...f.cameraUniforms(), ...w.uniforms(), uTime: mod(f.time, DUR), uRing: SOCK.ring };
      for (const [prog, m] of [[this.prog, this.rock], [this.moundProg, this.mounds], [this.prog, this.sock]]) {
        if (!m.count) continue;
        G.use(prog, uni);
        gl.bindVertexArray(m.vao);
        gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
      }
      gl.bindVertexArray(null);
      G.setState({});
    }
  }
  FX.worldItem('autocannonLand', { order: 3.6, create: (world) => new Land(world) });

  FX.worldItem('autocannonSet', {
    order: 2.6,
    create: (world, o) => ({ drawShadow: (w, f) => o.shadow(w, f), draw: (w, f) => o.draw(w, f) }),
  });

  const screeRocks = () => {
    const R = FX.rng(911), out = [];
    const add = (x, z0, sz) => {
      const z = Math.max(z0, faceZ(x, 0.7) + 0.15);
      out.push({ kind: sz > 0.3 ? 'block' : sz > 0.13 ? 'stone' : 'scree', pos: [x, z], scale: sz, yaw: R() * TAU, tilt: 0.6, sink: 0.2 + 0.28 * R(), variant: Math.floor(R() * 4),
        tint: sz > 0.3 ? [0.96, 0.84, 0.76] : sz > 0.13 ? [0.84, 0.72, 0.64] : [0.72, 0.6, 0.53], squash: ((a, b) => (sz > 0.3 ? [1, 0.5 + 0.7 * a, 0.75 + 0.5 * b] : [0.8 + 0.45 * b, 0.8 + 0.55 * a, 0.75 + 0.5 * b]))(R(), R()), apron: false, talus: false });
    };
    for (let c = 0; c < 24; c++) {
      const cx = -21 + 31 * ((c + R()) / 24), u = Math.pow(R(), 0.9), cz = lerp(-20.6, faceZ(cx, 0.7) + 0.15, u);
      const head = (0.1 + 0.62 * Math.pow(R(), 2.6)) * (1.25 - 0.5 * u);
      add(cx, cz, head);
      const n = 2 + Math.floor(R() * R() * 14);
      for (let i = 0; i < n; i++) {
        const a = R() * TAU, d = head * (0.9 + 2.8 * R() * R()) + 0.1;
        add(cx + Math.cos(a) * d, cz + Math.sin(a) * d * 0.7, 0.04 + head * 0.42 * Math.pow(R(), 1.8));
      }
    }
    for (let i = 0; i < 60; i++) {
      const x = -21 + 31 * R();
      add(x, lerp(-21.0, faceZ(x, 0.7) + 0.15, R()), 0.04 + 0.09 * Math.pow(R(), 3));
    }
    out.push({ kind: 'block', pos: [-12.95, -24.0], scale: 0.85, yaw: 2.0, tilt: 0.45, sink: 0.18, variant: 3, tint: [0.96, 0.84, 0.76], squash: [1, 1.1, 1], apron: false, talus: false });
    return out;
  };
  const leftRocks = () => {
    const R = FX.rng(1733), out = [];
    for (let i = 0; i < 80; i++) {
      const x = lerp(-28.5, -39.5, Math.pow(R(), 0.8)), z = lerp(-26, 6, R());
      const sz = 0.2 + 1.1 * Math.pow(R(), 3);
      out.push({ kind: sz > 0.55 ? 'block' : 'stone', pos: [x, z], scale: sz, yaw: R() * TAU, tilt: 0.6, sink: 0.3 + 0.2 * R(), variant: 2 * Math.floor(R() * 2),
        tint: [0.93, 0.8, 0.72], squash: [1, 0.7 + 0.45 * R(), 1], apron: false, talus: false });
    }
    return out;
  };
  const toeBlocks = () => {
    const R = FX.rng(4021), out = [];
    for (let i = 0; i < 42; i++) {
      const x = -19.5 + 28 * ((i + R()) / 42);
      const z = Math.max(lerp(-20.7, -23.0, Math.pow(R(), 0.8)), faceZ(x, 0.7) + 0.25);
      const sz = 0.17 + 0.55 * Math.pow(R(), 2.4);
      const k = 0.76 + 0.3 * R();
      out.push({ kind: R() < 0.07 ? 'slab' : 'block', count: 1, ring: [0, 0.01], center: [x, z], scale: [sz, sz], yaw: R() * TAU, tilt: 0.85,
        sink: 0.3 + 0.18 * R(), variant: Math.floor(R() * 3), spacing: 0, tint: [0.92 * k, 0.72 * k, 0.61 * k], apron: false, talus: false });
    }
    return out;
  };
  const washAway = (x, z) => {
    const L = [[17, -5], [7, -10.8], [-2, -12.6], [-10.8, -12.2], [-18, -17], [-32, -24], [-64, -36]];
    let d = 1e3;
    for (let i = 0; i + 1 < L.length; i++) {
      const [ax, az] = L[i], [bx, bz] = L[i + 1], dx = bx - ax, dz = bz - az;
      const h = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      d = Math.min(d, Math.hypot(x - ax - dx * h, z - az - dz * h));
    }
    return d;
  };
  const KEEP = [[3.15, -6.3, 1.2], [2.25, -6.4, 0.8], [3.7, -4.9, 1.1], [3.9, -3.9, 0.8], [-6.3, -3.9, 1.1], [-5.55, -4.45, 0.8], [-8.6, -11.6, 1.0], [-9.4, -6.0, 0.6]];
  const patchy = (x, z) => clamp(0.05 + 1.35 * smoothstep(0.43, 0.62, vn(x * 0.27, z * 0.27, 91) * 0.65 + vn(x * 0.9, z * 0.9, 92) * 0.35), 0, 1);
  const blasted = (x, z) => {
    const al = (x + 0.55) * -0.25 + (z + 2.05) * -0.968, ac = (x + 0.55) * 0.968 + (z + 2.05) * -0.25 + (vn(x * 0.9, z * 0.9, 93) - 0.5) * 0.9;
    return al > -0.6 && al < 4.6 + (vn(x * 1.7, z * 1.7, 94) - 0.5) * 2.4 && Math.abs(ac) < 0.85 + 0.42 * Math.max(al, 0);
  };
  const maskWith = (fill) => (x, z) => (Math.max(Math.abs(x), Math.abs(z)) < 2.12 ? 0 : KEEP.some(([kx, kz, r]) => (x - kx) * (x - kx) + (z - kz) * (z - kz) < r * r) ? 0 : blasted(x, z) ? 0 : washAway(x, z) < 1.05 ? 0.06 : fill(x, z));
  const growMask = maskWith(patchy);
  const bushMask = maskWith((x, z) => clamp(0.34 + 1.25 * smoothstep(0.4, 0.66, vn(x * 0.27, z * 0.27, 91) * 0.65 + vn(x * 0.9, z * 0.9, 92) * 0.35), 0, 1));

  const GRASS_CLEAR = [[0, 0, 3.6, 0], [3, 2.5, 1.8, 0], [5.8, 1.6, 2.6, 0], [-2, -8, 4, 0], [-4, -17, 5, 0.2], [-1.1, -3.7, 1.7, 0], [-1.7, -5.5, 1.6, 0.25]];
  const WORLD = () => ({
    preset: 'dusk', lightShadows: true,
    sky: { sunDir: SUN, sun: [4.7, 2.55, 1.15], ambSky: [0.158, 0.216, 0.335], ambGround: [0.112, 0.074, 0.056], exposure: 1.27,
      air: { haze: 1.6, dust: 0.7, warm: 0.9, elevation: 3.5, albedo: 0.3, gain: 0.45, tint: [1.02, 0.98, 1.02] }, weather: { kind: 'cumulus', cover: 0.38, seed: 6, high: 0.4 }, clouds: 0.285, cloudType: 'stratocu', cloudScale: 1.55, cirrus: 0.34, cloudSeed: 58, snow: 0, stars: 0, ridgeStyle: 'mesa', ridge: [0.092, 0.05, 0.006, 0.7], ridgeLit: 0.9, ridgeCol: [0.12, 0.055, 0.045], ridgeAmb: [0.11, 0.1, 0.18], lakes: 0, forest: 0.1, plain: [0.22, 0.12, 0.06], plainB: [0.14, 0.08, 0.045],
      top: [0.032, 0.09, 0.3], horizon: [0.18, 0.28, 0.45], sunHorizon: [1.05, 0.5, 0.17], band: [0, 0, 0], belt: 0, emberFall: 5.0, cloudCol: [0.47, 0.32, 0.29], cloudSun: 1.12, cloudAmb: 0.92, cloudSunY: 0.07,
      fog: [0.0029, 0.04, 0, 0.8] },
    shadowRadius: 17, shadowCenter: [-2, 1, -9],
    autocannonLand: {},
    materials: ['metalplate', 'rust', 'concrete', 'sandstone', 'rock'],
    terrain: {
      size: 500, inner: 36,
      height: PATHS_GLSL + `float ledges(float y, float step_){ float k = y / step_; return step_ * (floor(k) + mix(fract(k), smoothstep(0.42, 0.62, fract(k)), 0.95)); }
      float ledgesSoft(float y, float step_){ float k = y / step_; return step_ * (floor(k) + mix(fract(k), smoothstep(0.22, 0.82, fract(k)), 0.85)); }
      float fxHeight(vec2 p){
        float lane = 1.0 - smoothstep(9.0, 15.0, abs(p.x + 3.0));
        float open = mix(smoothstep(6.0, 16.0, length(p)), smoothstep(10.0, 15.0, abs(p.x + 3.0)), step(p.y, 0.0) * step(-24.0, p.y));
        float h = (0.32 * tfbm(p * 0.14, 5) + 0.06 * tfbm(p * 0.7, 3)) * open;
        h += 0.025 * tfbm(p * 0.9, 3) * smoothstep(2.3, 3.4, max(abs(p.x), abs(p.y))) - 0.01;
        float pd = max(abs(p.x), abs(p.y)) + 0.16 * tfbm(p * 2.2 + 4.0, 3);
        h += 0.16 * smoothstep(2.85, 2.02, pd) * smoothstep(1.66, 1.93, pd) * smoothstep(-0.25, 0.3, tfbm(p * 0.8 + 9.0, 3));
        vec2 cv = p - vec2(5.6, 1.6);
        float corr = smoothstep(0.34, 0.14, abs(atan(cv.x, cv.y) + 2.08 + 0.12 * (vnoise2(p * 0.04) - 0.5) + 0.16 * (vnoise2(p * 0.13 + 7.0) - 0.5))) * smoothstep(20.0, 40.0, length(cv));
        float hill = smoothstep(-27.0, -36.0, p.y + 2.5 * tfbm(p * 0.09 + 5.0, 4) + 0.014 * (p.x + 3.0) * (p.x + 3.0)) * (1.0 - corr);
        float bed = 0.55 * tfbm(p * 0.11, 3);
        float hw = smoothstep(-27.0, -36.0, p.y + 2.5 * tfbm(p * 0.09 + 5.0, 4) + 0.014 * (p.x + 3.0) * (p.x + 3.0));
        float top_ = min(5.2 + 2.4 * terode(p * 0.05 + 2.0, 6) + 0.8 * tridge(p * 0.16, 4), 6.0 + 0.7 * vnoise2(p * 0.3 + 9.0));
        h += ledges(hill * (top_ + 0.9 * (vnoise2(p * 0.45) - 0.5) * hw) + bed, 1.7) - ledges(bed, 1.7);
        float side = smoothstep(17.0, 34.0, abs(p.x + 3.0 + 3.0 * tfbm(p * 0.05, 3))) * smoothstep(12.0, -16.0, p.y) * smoothstep(-95.0, -50.0, p.y);
        side *= (1.0 - corr) * mix(1.0, 0.5, smoothstep(-14.0, -30.0, p.x)) * (1.0 - 0.85 * smoothstep(0.0, 0.5, hill));
        float warp_ = bed + 1.7 * (vnoise2(p * 0.17) - 0.5) + 0.6 * (vnoise2(p * 0.6 + 3.0) - 0.5);
        float hs = side * (3.0 + 7.0 * tridge(p * 0.045 + 1.0, 6)) + warp_;
        h += mix(ledgesSoft(hs, 1.6) - ledgesSoft(warp_, 1.6), ledgesSoft(hs, 3.7) - ledgesSoft(warp_, 3.7), smoothstep(0.38, 0.62, vnoise2(p * 0.11 + 5.0)));
        float ring = tstage(p, 60.0, 180.0) * (1.0 - 0.86 * corr);
        h += ledges(ring * ring * 16.0 * (0.25 + terode(p * 0.014, 6)), 2.6);
        float gul = 1.0 - abs(tfbm(p * 0.11 + 13.0, 3));
        h -= (ring * 2.6 + side * mix(0.9, 2.4, smoothstep(-10.0, -18.0, p.x)) + hill * 0.5) * gul * gul * gul * gul;
        float bz = p.y - 13.5 - 2.2 * tfbm(p * 0.13 + 3.0, 3);
        h += exp(-bz * bz / 3.4) * smoothstep(17.0, 9.0, abs(p.x + 2.0) + 4.0 * tfbm(p * 0.2, 3)) * (1.35 + 0.9 * tridge(p * 0.23, 4));
        h += smoothstep(17.0, 30.0, p.y) * (1.6 * tridge(p * 0.07 + 7.0, 5));
        float toe = -21.4 - 2.0 * (vnoise2(vec2(p.x * 0.27, 3.0)) - 0.5) - 0.9 * (vnoise2(vec2(p.x * 0.9, 9.0)) - 0.5);
        float scree = clamp((toe - p.y) * 0.6, 0.0, 2.3) * smoothstep(13.0, 9.0, p.x) * smoothstep(-25.0, -20.0, p.x) * smoothstep(-34.0, -30.0, p.y);
        h = max(h, scree * (0.86 + 0.28 * vnoise2(p * 1.3)) + 0.06 * tfbm(p * 2.3, 3) * step(0.01, scree));
        vec3 wn_ = washNear(p);
        float wd = wn_.x + 0.45 * (vnoise2(p * 0.9) - 0.5);
        float clear_ = smoothstep(2.6, 3.6, max(abs(p.x), abs(p.y)));
        h -= 0.3 * smoothstep(1.7, 0.55, wd) * clear_;
        h += (0.08 * smoothstep(1.3, 1.85, wd) * smoothstep(2.8, 2.0, wd) + 0.1 * smoothstep(0.55, 0.1, wd) * smoothstep(0.35, 0.65, vnoise2(vec2(wn_.z * 0.35, 1.0)))) * clear_;
        vec3 tk = trackNear(p);
        float off = abs(tk.x - 0.82) + 0.08 * (vnoise2(p * 3.3) - 0.5) + 0.05 * (vnoise2(p * 9.0 + 2.0) - 0.5) + 0.06 * (vnoise2(p * 6.3 + 29.0) - 0.5);
        float deep_ = smoothstep(0.25, 0.75, vnoise2(vec2(tk.z * 0.7, 3.0)));
        float rag_ = 0.45 + 1.1 * vnoise2(p * 4.3 + 17.0);
        float kept_ = smoothstep(0.34, 0.6, vnoise2(vec2(tk.z * 0.7, 3.0 + 3.0 * tk.y)) * 0.6 + vnoise2(vec2(tk.z * 2.3, 5.0 + 3.0 * tk.y)) * 0.4);
        float clod_ = smoothstep(0.6, 0.82, vnoise2(p * 7.0 + 3.0)) * smoothstep(0.24, 0.06, abs(off - 0.24));
        h += (0.026 * smoothstep(0.16, 0.02, abs(off - 0.28)) * (0.4 + 1.2 * vnoise2(p * 2.1 + 9.0)) * rag_ + 0.022 * clod_
          - (0.016 + 0.036 * deep_) * smoothstep(0.3, 0.08, off + 0.08 * (vnoise2(p * 6.0 + 4.0) - 0.5)) * (0.55 + 0.9 * vnoise2(p * 3.1 + 2.0)) * (0.3 + 0.7 * kept_)) * clear_;
        return h; }`,
      layers: { base: 'soil', cliff: 'sandstone' },
      mod: GROUND_MOD,
      cliff: [0.6, 0.86], scale: [GROUND_SCALE, 0.5, 2.4, 1], macro: GROUND_MACRO,
      tint: GROUND_TINT,
    },
    rocks: {
      style: 'sandstone', cover: 'sand', coverAmount: 0.4, layout: 'none', stage: 4,
      place: [
        ...[[-13.5, -22.6, 1.9, 1], [-10.8, -23.3, 0.8, 2], [-9.1, -22.5, 0.5, 0], [-7.2, -23.6, 0.7, 3], [-5.4, -23.2, 0.42, 1], [-3.0, -23.5, 0.85, 2], [-0.9, -23.0, 0.55, 0], [0.9, -23.4, 1.0, 3], [3.0, -22.2, 1.7, 2], [5.6, -21.0, 2.4, 0], [9.5, -18, 2.0, 1]]
          .map(([x, z, scale, variant], i) => ({ kind: 'block', pos: [x, z], scale: i === 0 ? 1.4 : scale, variant: x === 3.0 ? 1 : variant, tilt: 0.45, ...(x === 3.0 ? { yaw: 2.9 } : x === 5.6 ? { yaw: 5.88 } : {}) })),
        { kind: 'block', pos: [4.3, -19.4], scale: 1.0, variant: 2, yaw: 2.5 }, { kind: 'block', pos: [7.6, -19.6], scale: 0.85, variant: 3, yaw: 2.2 },
        { kind: 'block', pos: [7.45, -6.5], scale: 1.0, variant: 1, squash: [1, 0.72, 1], tilt: 0.5 }, { kind: 'boulder', pos: [-10.5, -5], scale: 0.9, variant: 1 },
        { kind: 'outcrop', pos: [-25.5, -5.5], scale: 3.0, variant: 1, yaw: 1.1, apron: false }, { kind: 'outcrop', pos: [14, -24], scale: 4.2, variant: 0, apron: false },
        ...screeRocks(),
        ...[['block', -8.45, -21.25, 0.72, 1, 5.6, 0.6], ['slab', -7.2, -21.0, 0.52, 2, 1.1, 0.5], ['block', -6.2, -21.85, 0.44, 3, 2.4, 0.9],
          ['block', -4.75, -21.15, 0.6, 0, 4.0, 0.7], ['block', -3.85, -21.9, 0.38, 2, 0.8, 1.0], ['slab', -9.6, -21.9, 0.55, 0, 2.9, 0.4], ['block', -1.8, -21.5, 0.5, 3, 1.9, 0.8]]
          .map(([kind, x, z, scale, variant, yaw, tilt]) => ({ kind, pos: [x, z], scale, variant, yaw, tilt, sink: 0.22, apron: false, talus: false, tint: [0.96, 0.84, 0.76] })),
        ...[[-33, -12, 1.6, 1], [-31, -8, 0.9, 2], [-35.5, -17, 2.2, 0], [-32, 3, 1.2, 3], [-36, -3, 0.8, 1], [-37, -24, 1.4, 2], [-30.5, -20, 0.7, 0], [-42, -30, 2.4, 3], [-38, -33, 1.1, 1]]
          .map(([x, z, scale, variant]) => ({ kind: 'block', pos: [x, z], scale, variant, tilt: 0.5, sink: 0.3, apron: false, talus: false, tint: [0.95, 0.82, 0.74] })),
        { kind: 'block', pos: [3.7, -2.55], scale: 0.2, sink: 0.55, yaw: 1.1, variant: 1, tilt: 0.5, texScale: 0.5, lod: 0, tint: [0.9, 0.76, 0.68], apron: false, talus: false },
        { kind: 'block', pos: [4.05, -2.3], scale: 0.09, sink: 0.45, yaw: 2.6, variant: 3, tilt: 0.7, texScale: 0.5, lod: 0, tint: [0.84, 0.72, 0.66], apron: false, talus: false },
        { kind: 'block', pos: [4.75, -3.55], scale: 0.2, sink: 0.6, yaw: 2.3, variant: 0, tilt: 0.7, texScale: 0.5, lod: 0, tint: [0.78, 0.66, 0.6], apron: false, talus: false },
        { kind: 'block', pos: [3.0, -4.1], scale: 0.14, sink: 0.5, yaw: 4.2, variant: 2, tilt: 0.6, texScale: 0.5, lod: 0, tint: [0.86, 0.73, 0.66], apron: false, talus: false },
        { kind: 'block', pos: [2.75, -4.3], scale: 0.07, sink: 0.45, yaw: 0.9, variant: 0, tilt: 0.8, texScale: 0.5, lod: 0, apron: false, talus: false },
        { kind: 'outcrop', pos: [-21, 23], scale: 3.0, variant: 0 }, { kind: 'outcrop', pos: [9, 19], scale: 3.6, variant: 1 },
        { kind: 'boulder', pos: [-4.5, 13.2], scale: 1.5, variant: 0 }, { kind: 'block', pos: [-1.6, 13.8], scale: 0.9, variant: 2 }, { kind: 'boulder', pos: [3.4, 13.0], scale: 1.2, variant: 3 },
      ],
      scatter: [
        { kind: 'block', count: 34, ring: [20, 30], arc: [1.0, 2.2], scale: [0.5, 1.7], bias: 1.6, cluster: 4, spread: 2.4, apron: false, talus: false },
        { kind: 'block', count: 26, ring: [18, 30], arc: [-1.85, -1.0], scale: [0.4, 1.6], bias: 1.6, cluster: 4, spread: 2.4, apron: false, talus: false },
        { kind: 'scree', count: 760, ring: [3.4, 20], scale: [0.016, 0.085], bias: 2.6, cluster: 11, spread: 2.6 },
        { kind: 'stone', count: 70, ring: [6, 24], scale: [0.09, 0.32], bias: 2.4, cluster: 3, spread: 2.5, avoid: [[0, -6, 3], [-3, -10, 4], [-4, -18, 4.6], [-7.9, -9.2, 2.2]] },
        { kind: 'boulder', count: 12, ring: [19, 36], scale: [0.5, 1.5], cluster: 3, avoid: [[0, -6, 6], [-3, -12, 8], [-4, -19, 9], [-15, -19, 6], [-17, -21, 4], [-30, -18, 12]] },
        { kind: 'stone', count: 90, ring: [8, 24], arc: [-1.3, 1.3], scale: [0.1, 0.5], bias: 2.2, cluster: 5, spread: 2.6, avoid: [[-7.9, -9.2, 2.2]] },
        { kind: 'block', count: 18, ring: [4.4, 9.5], arc: [1.2, 2.7], scale: [0.06, 0.24], bias: 2.0, cluster: 3, spread: 1.8, sink: 0.56, tilt: 0.9, texScale: 0.45, lod: 0, tint: [0.76, 0.66, 0.6], talus: false, apron: false },
        { kind: 'slab', count: 5, ring: [6, 12], arc: [1.1, 2.6], scale: [0.25, 0.5], cluster: 2, spread: 1.4, sink: 0.55, talus: false, apron: false },
        { kind: 'stone', count: 28, ring: [0.8, 3.2], center: [5.6, -21], scale: [0.12, 0.42], bias: 1.8, cluster: 4, spread: 1.6 },
        ...leftRocks(),
        { kind: 'block', count: 11, ring: [0.2, 1.7], center: [-8.7, -21.6], scale: [0.1, 0.46], bias: 2.4, cluster: 4, spread: 0.8, sink: 0.36, tilt: 0.8, apron: false, talus: false },
        { kind: 'block', count: 8, ring: [0.2, 1.4], center: [-4.8, -21.5], scale: [0.08, 0.38], bias: 2.2, cluster: 3, spread: 0.7, sink: 0.36, tilt: 0.8, apron: false, talus: false },
        ...toeBlocks(),
      ],
    },
    props: {
      stage: 4, emit: 0,
      place: [
        { kind: 'barrel', pos: [-8.6, -2.4], type: 'steel', count: 3, color: [0.09, 0.075, 0.045], apron: false },
        { kind: 'barrier', pos: [-13.4, 3.2], yaw: 1.3, count: 3, style: 'hazard' },
        { kind: 'barrier', pos: [8.4, -12.2], yaw: 1.7, count: 3, style: 'hazard' },
      ],
    },
    clutter: { center: [1.5, -3], radius: 13, count: 3600, size: [0.026, 0.15], stone: 'sandstone', seed: 23, mask: (x, z) => (Math.max(Math.abs(x), Math.abs(z)) < 2.25 ? 0 : 1) },
    grass: [
      { species: 'savanna', density: 0.3, height: 0.66, radius: 34, clearing: GRASS_CLEAR, follow: false, sparse: 0.6, mask: growMask, litter: 0.9, vary: 0.8, shade: 0.2 },
      { species: 'ash', density: 0.16, height: 1.5, width: 0.8, radius: 30, seed: 29, clearing: GRASS_CLEAR, follow: false, sparse: 0.6, mask: growMask, vary: 0.9, litter: 0.5,
        colors: { root: [0.07, 0.05, 0.028], mid: [0.19, 0.14, 0.075], tip: [0.36, 0.29, 0.16], dry: [0.42, 0.34, 0.2], trans: [0.25, 0.18, 0.06] } },
    ],
    plants: [
      { set: { sage: 0.1, agave: 0.02 }, clearing: [[0, 0, 4.5, 0], [3, 2.5, 2.2, 0], [5.6, 1.5, 6.5, 0], [-3, -7, 13.5, 0], [-4, -18, 6, 0]], mask: bushMask, tint: [0.84, 0.86, 0.84] },
      { set: { deadshrub: 0.05 }, seed: 19, clearing: [[0, 0, 4.5, 0], [3, 2.5, 2.2, 0], [5.6, 1.5, 6.5, 0], [-2, -8, 5, 0], [-4, -18, 6, 0]], mask: bushMask, tint: [2.9, 3.1, 3.4] },
      { set: { sage: 0.3, shrub: 0.05 }, seed: 7, areas: [[-15.5, -17.5, 3], [-23, -21, 4], [-32, -22, 6], [-42, -30, 7], [9.5, -12.6, 2.2]], mask: bushMask, tint: [0.88, 0.86, 0.76], radius: 56, maxDist: 70 },
      { set: { deadshrub: 0.12 }, seed: 7, areas: [[-15.5, -17.5, 3], [-23, -21, 4], [-32, -22, 6], [-42, -30, 7], [9.5, -12.6, 2.2]], mask: bushMask, tint: [2.7, 2.9, 3.1], radius: 56, maxDist: 70 },
    ],
    trees: { species: { juniper: 3 }, inner: 16, radius: 40, spacing: 5.5, coverage: 0.3, center: [-3, -20], corridor: { from: [0, 4], to: [-4, -28], width: 18 } },
  });

  FX.register({
    id: 'autocannon', title: 'Autocannon', order: 16,
    blurb: 'An unmanned twin-barrel turret works through steel gongs and a sandstone face late in the day: muzzle gas, tracers, bouncing brass, sparks, chips and dust, and barrels that glow and smoke afterward.',
    duration: DUR, simRate: 60, taa: 0.8,
    lens: { radius: 0.012, focus: (t) => { const u = t % DUR; return lerp(6, 26, smoothstep(4.2, 5.9, u) * (1 - smoothstep(8.3, 10.6, u))); } },
    ao: { radius: 0.55, strength: 1, contact: 0.5, reach: 0.35 },
    create(ctx) {
      const G = ctx.G, gl = G.gl;
      const out = { shadow: () => {}, draw: () => {} };
      const spec = WORLD();
      spec.autocannonSet = out;
      const world = ctx.world(spec);
      if (world.veg) world.veg.wind = { dir: [1, 0.3], strength: 0.35, gust: 0.5 };
      world.glow = [0.1, 0.05, 0.02, Math.atan2(SUN[0], SUN[2])];
      const groundAt = (x, z) => world.heightAt(x, z);
      const floorAt = (x, z) => (Math.abs(x) < 1.95 && Math.abs(z) < 1.95 ? PAD_TOP : groundAt(x, z));

      const mkVAO = (data, stride, attribs, idx, divisor = 0) => {
        const vao = gl.createVertexArray(), vbo = gl.createBuffer();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.bufferData(gl.ARRAY_BUFFER, data, divisor ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
        for (const [loc, size, off] of attribs) {
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, off * 4);
          if (divisor) gl.vertexAttribDivisor(loc, divisor);
        }
        if (idx) {
          const ib = gl.createBuffer();
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
          gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
        }
        gl.bindVertexArray(null);
        return { vao, vbo };
      };
      const setVerts = buildSet(groundAt);
      const nSet = setVerts.length / 10;
      const setVAO = mkVAO(setVerts, 10, [[0, 3, 0], [1, 3, 3], [2, 4, 6]]);
      const beltVAOs = [], chuteVerts = beltChute();
      for (let k = 0; k < 10; k++) {
        const v = beltGeometry(k / 10);
        beltVAOs.push({ vao: mkVAO(v, 10, [[0, 3, 0], [1, 3, 3], [2, 4, 6]]).vao, n: v.length / 10 });
      }
      const chuteVAO = { vao: mkVAO(chuteVerts, 10, [[0, 3, 0], [1, 3, 3], [2, 4, 6]]).vao, n: chuteVerts.length / 10 };
      const face = buildFace();
      const faceVAO = mkVAO(face.verts, 10, [[0, 3, 0], [1, 3, 3], [2, 4, 6]], face.idx);
      const wd = (s) => world.defines + s;
      const setProg = ctx.program(wd(SET_FS), { vs: SET_VS, name: 'autocannon/set' });
      const setDepth = ctx.program(SHADOW_FS, { vs: SET_VS, name: 'autocannon/set-shadow' });
      const rockProg = ctx.program(wd(ROCK_FS), { vs: ROCK_VS, name: 'autocannon/face' });
      const rockDepth = ctx.program(SHADOW_FS, { vs: ROCK_VS, name: 'autocannon/face-shadow' });
      const caseProg = ctx.program(wd(CASE_FS), { vs: PIECE_VS, name: 'autocannon/case' });
      const chipProg = ctx.program(wd(CHIP_FS), { vs: PIECE_VS, name: 'autocannon/chip' });
      const pieceDepth = ctx.program(SHADOW_FS, { vs: PIECE_VS, name: 'autocannon/piece-shadow' });

      const mainRnd = FX.rng(5521), lateRnd = FX.rng(6143);
      let rnd = mainRnd;
      const rndFor = (s) => { rnd = s && s.late ? lateRnd : mainRnd; };
      const CASE_S = 0.72;
      const lying = (yaw) => qaxis([0, 1, 0], yaw);
      for (const s of SHOTS) {
        rndFor(s);
        const P = s.pose.P;
        const port = xform(P, [0.4, 1.21, 0.48]);
        const right = xdir(s.pose.Y, [1, 0, 0]), back = xdir(s.pose.Y, [0, 0, 1]), upv = xdir(P, [0, 1, 0]);
        const aim_ = [2.1 + (rnd() - 0.5) * 1.1, 0.03, -0.1 + (rnd() - 0.5) * 1.0], T = 0.36 + rnd() * 0.07;
        const v = [(aim_[0] - port[0]) / T, (aim_[1] - port[1]) / T + 4.9 * T, (aim_[2] - port[2]) / T];
        const q0 = qmul(qmul(qaxis([0, 1, 0], s.pose.yaw), qaxis([1, 0, 0], s.pose.pitch)), qmul(qaxis([0, 1, 0], Math.PI), qaxis([1, 0, 0], (rnd() - 0.5) * 0.3)));
        const spin = v3.add(v3.scale(right, (rnd() < 0.5 ? -1 : 1) * (8 + rnd() * 9)), v3.add(v3.scale(upv, (rnd() - 0.5) * 6), v3.scale(back, (rnd() - 0.5) * 5)));
        s.port = port; s.portIn = v3.add(port, v3.scale(right, -0.08)); s.q0 = q0;
        s.brass = flight(rnd, port.slice(), v, spin, floorAt, 0.031, 0.36, lying(rnd() * TAU), q0, 0.22 + rnd() * 0.3);
      }
      rndFor(null);
      const casePose = (s, a) => {
        const out_ = 1 / 60;
        if (a >= out_) return sample(s.brass, a - out_);
        const k = a / out_;
        return { p: [lerp(s.portIn[0], s.port[0], k), lerp(s.portIn[1], s.port[1], k), lerp(s.portIn[2], s.port[2], k)], q: s.q0 };
      };
      const cx = 2.3, cz = -0.12;
      const OLD = [];
      for (let i = 0; i < 90; i++) {
        const stray = i % 7 === 0 || i % 7 === 3, second = !stray && i % 3 === 1;
        const a = rnd() * TAU, u = stray ? 0.6 + rnd() * 1.2 : Math.pow(rnd(), 1.7) * (second ? 0.4 : 0.68);
        const ox = second ? -0.32 : 0.14, oz = second ? 0.42 : -0.32;
        const x = cx + ox + Math.cos(a) * u * (stray ? 1.15 : 0.95), z = cz + oz + Math.sin(a) * u * (second ? 0.75 : 1.05);
        if (Math.hypot(x, z) < 1.12) continue;
        OLD.push({ p: [x, floorAt(x, z) + 0.03, z], q: lying(rnd() * TAU), seed: rnd(), sunk: rnd() < 0.55 ? rnd() * 0.03 : 0 });
      }
      for (const c of OLD) {
        c.p[0] = cx + 0.1 + (c.p[0] - cx - 0.1) * 0.84; c.p[2] = cz - 0.2 + (c.p[2] - cz + 0.2) * 0.84;
        c.p[1] = floorAt(c.p[0], c.p[2]) + 0.03;
      }
      const onPad = (x, z) => Math.abs(x) < 1.985 && Math.abs(z) < 1.985;
      const restUnder = (x, z, ax, az) => Math.max(floorAt(x, z), floorAt(x + ax * 0.1, z + az * 0.1), floorAt(x - ax * 0.1, z - az * 0.1)) + (onPad(x, z) ? 0.03 : 0.022);
      {
        const bodies = [];
        const add = (p, q, set) => { const ax = rot(q, [0, 0, 1]), L = Math.hypot(ax[0], ax[2]) || 1; bodies.push({ x: p[0], z: p[2], x0: p[0], z0: p[2], ax: ax[0] / L, az: ax[2] / L, set }); };
        for (const s of SHOTS) {
          const e = s.brass[s.brass.length - 1];
          add(e, [e[3], e[4], e[5], e[6]], (dx, dz, y) => {
            const n = s.brass.length, dy = y - e[1];
            for (let k = Math.max(0, n - 70); k < n; k++) { const w = smoothstep(n - 70, n - 1, k); s.brass[k][0] += dx * w; s.brass[k][1] += dy * w; s.brass[k][2] += dz * w; }
          });
        }
        for (const c of OLD) add(c.p, c.q, (dx, dz, y) => { c.p = [c.p[0] + dx, y, c.p[2] + dz]; });
        const H = 0.082 * CASE_S, D = 0.064 * CASE_S;
        for (let it = 0; it < 40; it++) {
          for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
            const A = bodies[i], B = bodies[j];
            if (Math.abs(A.x - B.x) > 0.25 || Math.abs(A.z - B.z) > 0.25) continue;
            const rx = B.x - A.x, rz = B.z - A.z, c = A.ax * B.ax + A.az * B.az;
            const da = A.ax * rx + A.az * rz, db = B.ax * rx + B.az * rz, den = 1 - c * c;
            let s = den > 1e-4 ? clamp((da - c * db) / den, -H, H) : 0;
            const u = clamp(c * s - db, -H, H);
            s = clamp(da + c * u, -H, H);
            let dx = rx + B.ax * u - A.ax * s, dz = rz + B.az * u - A.az * s, d = Math.hypot(dx, dz);
            if (d >= D) continue;
            let depth = D - d;
            if (d < 1e-4) { dx = -A.az; dz = A.ax; d = 1; depth = D; }
            const push = (depth * 0.4) / d;
            A.x -= dx * push; A.z -= dz * push; B.x += dx * push; B.z += dz * push;
          }
          for (const b of bodies) {
            const h_ = 0.11 * CASE_S, e1 = onPad(b.x + b.ax * h_, b.z + b.az * h_), e2 = onPad(b.x - b.ax * h_, b.z - b.az * h_);
            if (e1 === e2) continue;
            const inward = onPad(b.x, b.z) ? -0.012 : 0.012;
            if (Math.abs(b.x) > Math.abs(b.z)) b.x += Math.sign(b.x) * inward; else b.z += Math.sign(b.z) * inward;
          }
        }
        const lifts = bodies.map(() => 0);
        for (let i = 0; i < bodies.length; i++) for (let j = 0; j < i; j++) {
          const A = bodies[i], B = bodies[j];
          const rx = B.x - A.x, rz = B.z - A.z;
          if (Math.abs(rx) > 0.25 || Math.abs(rz) > 0.25) continue;
          const c = A.ax * B.ax + A.az * B.az, da = A.ax * rx + A.az * rz, db = B.ax * rx + B.az * rz, den = 1 - c * c;
          let s = den > 1e-4 ? clamp((da - c * db) / den, -H, H) : 0;
          const u = clamp(c * s - db, -H, H);
          s = clamp(da + c * u, -H, H);
          if (Math.hypot(rx + B.ax * u - A.ax * s, rz + B.az * u - A.az * s) < D * 0.7) lifts[i] = Math.max(lifts[i], lifts[j] + 0.05 * CASE_S);
        }
        bodies.forEach((b, i) => b.set(b.x - b.x0, b.z - b.z0, restUnder(b.x, b.z, b.ax, b.az) + Math.min(lifts[i], 0.1)));
        for (const c of OLD) if (c.sunk && Math.max(Math.abs(c.p[0]), Math.abs(c.p[2])) > 2.05) c.p = [c.p[0], c.p[1] - c.sunk, c.p[2]];
        const br = FX.rng(8861), core = OLD.filter((c) => Math.hypot(c.p[0] - cx - 0.12, c.p[2] - cz + 0.24) < 0.4);
        for (let i = 0; i < 30 && core.length; i++) {
          const b = core[Math.floor(br() * br() * core.length)];
          const p = [b.p[0] + (br() - 0.5) * 0.06, b.p[1] + 0.032 + br() * 0.022, b.p[2] + (br() - 0.5) * 0.06];
          OLD.push({ p, q: qmul(lying(br() * TAU), qaxis([1, 0, 0], (br() - 0.5) * 0.6)), seed: br() });
        }
      }
      const caseMesh = ctx.mesh(caseGeometry(), { attribs: [4, 4, 4], max: SHOTS.length + OLD.length + 30 });

      const rockGeoms = [0, 1, 2].map((v) => FX.rockGeometry('scree', v, 0));
      const chipScale = rockGeoms.map((g) => 1 / (g.radius || 1));
      const restHeight = (gi, size, sy, sz, q) => {
        const pos = rockGeoms[gi].positions, k = size * chipScale[gi];
        let lo = 0;
        for (let i = 0; i < pos.length; i += 3) lo = Math.min(lo, rot(q, [pos[i] * k, pos[i + 1] * k * sy, pos[i + 2] * k * sz])[1]);
        return -lo;
      };
      const talus = (x, z) => groundAt(x, z) + Math.max(0, faceZ(x, 0.4) - z + 0.3) * 0.5;
      const chips = [], grit = [], thuds = [];
      for (const s of rockShots) {
        const n = s.nrm, t1 = v3.norm(v3.cross([0, 1, 0], n)), t2 = v3.cross(n, t1);
        const base = v3.add(s.hit, v3.scale(n, 0.16));
        const spray = (spread, lift) => v3.norm(v3.add(n, v3.add(v3.scale(t1, (rnd() - 0.5) * spread), v3.scale(t2, rnd() * spread * 0.7 - spread * 0.25 + lift))));
        const bedT = [0, 0, 0];
        faceZ(s.hit[0], s.hit[1], bedT);
        const bed = 2 + clamp(Math.abs(bedT[0]), 0.01, 0.99);
        for (let k = 0; k < 17; k++) {
          const big = k < 5;
          const size = big ? 0.11 + Math.pow(rnd(), 1.5) * 0.12 : 0.028 + Math.pow(rnd(), 3) * 0.062;
          const gi = chips.length % 3, sy = 0.66 + rnd() * 0.5, sz = 0.6 + rnd() * 0.7;
          const rq = qmul(qaxis([0, 1, 0], rnd() * TAU), qaxis([1, 0, 0], (rnd() - 0.5) * 1.1));
          const h = restHeight(gi, size, sy, sz, rq);
          const v = v3.scale(spray(1.9, 0.25), big ? 2.6 + rnd() * 3 : 3.2 + rnd() * 5);
          const p = v3.add(base, [(rnd() - 0.5) * 0.14, (rnd() - 0.5) * 0.14, 0]);
          const path = flight(rnd, p, v, [(rnd() - 0.5) * 18, (rnd() - 0.5) * 18, (rnd() - 0.5) * 18], talus, h, 0.28, rq);
          chips.push({ t0: s.th, size, seed: rnd(), sy, sz, gi, path, tone: bed });
          if (big) {
            const hit = path.findIndex((q, i) => i > 3 && q[1] - talus(q[0], q[2]) < h + 0.03);
            if (hit > 0) thuds.push({ t: s.th + hit / 60, p: path[hit], size });
          }
        }
        for (let k = 0; k < 2; k++) {
          const size = 0.12 + Math.pow(rnd(), 1.4) * 0.14;
          const gi = chips.length % 3, sy = 0.35 + rnd() * 0.25, sz = 0.65 + rnd() * 0.55;
          const rq = qmul(qaxis([0, 1, 0], rnd() * TAU), qaxis([1, 0, 0], (rnd() - 0.5) * 0.5));
          const h = restHeight(gi, size, sy, sz, rq);
          const v = v3.scale(spray(1.4, 0.15), 1.2 + rnd() * 1.8);
          const p = v3.add(base, [(rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.24, 0]);
          const path = flight(rnd, p, v, [(rnd() - 0.5) * 9, (rnd() - 0.5) * 9, (rnd() - 0.5) * 9], talus, h, 0.22, rq);
          chips.push({ t0: s.th, size, seed: 0.55 + rnd() * 0.35, sy, sz, gi, path, tone: bed, slab: true });
          const hit = path.findIndex((q, i) => i > 6 && q[1] - talus(q[0], q[2]) < h + 0.04);
          if (hit > 0) thuds.push({ t: s.th + hit / 60, p: path[hit], size });
        }
        for (let k = 0; k < 24; k++) {
          const v = v3.scale(spray(2.3, 0.15), 3.5 + Math.pow(rnd(), 1.5) * 11);
          grit.push({ t0: s.th, p: v3.add(base, [(rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.1, 0]), v, size: 0.009 + Math.pow(rnd(), 3) * 0.03, seed: 0.75 + rnd() * 0.25, life: 0.45 + rnd() * 0.85, gi: grit.length % 3, tone: bed });
        }
      }
      for (const s of SHOTS) {
        if (s.kind !== 'steel') continue;
        rndFor(s);
        for (let k = 0; k < 7; k++) {
          const size = 0.012 + Math.pow(rnd(), 2) * 0.016;
          const gi = chips.length % 3, sy = 0.2 + rnd() * 0.2, sz = 0.7 + rnd() * 0.5;
          const rq = qaxis([0, 1, 0], rnd() * TAU);
          const h = restHeight(gi, size, sy, sz, rq);
          const an = rnd() * TAU, sp = 1.2 + rnd() * 3.5;
          const v = [Math.cos(an) * sp, Math.sin(an) * sp * 0.7 + 0.5, 0.6 + rnd() * 2.6];
          const path = flight(rnd, v3.add(s.hit, [0, 0, 0.06]), v, [(rnd() - 0.5) * 30, (rnd() - 0.5) * 30, (rnd() - 0.5) * 30], groundAt, h, 0.3, rq);
          const paint = s.target.plate === 1 ? -2 : -3;
          chips.push({ t0: s.th, size, seed: rnd(), sy, sz, gi, path, tone: k < 4 ? -1 : paint });
        }
      }
      rndFor(null);
      {
        const R = FX.rng(4421);
        for (const s of SHOTS) {
          if (s.kind !== 'steel') continue;
          for (let k = 0; k < 6; k++) {
            const size = 0.01 + Math.pow(R(), 2) * 0.014, gi = chips.length % 3, sy = 0.2 + R() * 0.2, sz = 0.7 + R() * 0.5;
            const rq = qaxis([0, 1, 0], R() * TAU), h = restHeight(gi, size, sy, sz, rq);
            const an = R() * TAU, sp = 2.5 + R() * 5;
            const v = [Math.cos(an) * sp, Math.sin(an) * sp * 0.6 + 1.0, 0.8 + R() * 3.0];
            const path = flight(R, v3.add(s.hit, [0, 0, 0.06]), v, [(R() - 0.5) * 30, (R() - 0.5) * 30, (R() - 0.5) * 30], groundAt, h, 0.3, rq);
            chips.push({ t0: s.th, size, seed: R(), sy, sz, gi, path, tone: k < 3 ? -1 : s.target.plate === 1 ? -2 : -3 });
          }
        }
      }
      {
        const gr = FX.rng(7731);
        for (const s of SHOTS) {
          const fwd = xdir(s.pose.P, [0, 0, -1]), side = xdir(s.pose.Y, [1, 0, 0]);
          const gx = s.muzzle[0] + fwd[0] * 0.5, gz = s.muzzle[2] + fwd[2] * 0.5;
          for (let k = 0; k < 44; k++) {
            const an = -0.7 + gr() * (Math.PI + 1.4), ca = Math.cos(an), sa = Math.sin(an);
            const dx = side[0] * ca + fwd[0] * sa, dz = side[2] * ca + fwd[2] * sa, sp = 1.8 + gr() * gr() * 7.0;
            const x = gx + dx * (0.15 + gr() * 0.7), z = gz + dz * (0.15 + gr() * 0.7);
            grit.push({ t0: s.t + 0.005 + gr() * 0.02, p: [x, floorAt(x, z) + 0.02, z], v: [dx * sp, 0.9 + gr() * 3.0, dz * sp], size: 0.008 + Math.pow(gr(), 3) * 0.032, seed: gr() * 0.6, tone: 0.06 + gr() * 0.12, life: 0.34 + gr() * 0.55, gi: grit.length % 3 });
          }
        }
      }
      {
        const R = FX.rng(5309);
        for (const s of SHOTS) {
          const fwd = xdir(s.pose.P, [0, 0, -1]), side = xdir(s.pose.Y, [1, 0, 0]);
          const gx = s.muzzle[0] + fwd[0] * 0.5, gz = s.muzzle[2] + fwd[2] * 0.5;
          for (let k = 0; k < 3; k++) {
            const an = -0.4 + R() * (Math.PI + 0.8), ca = Math.cos(an), sa = Math.sin(an);
            const dx = side[0] * ca + fwd[0] * sa, dz = side[2] * ca + fwd[2] * sa, sp = 3.0 + R() * 4.5, d0 = 0.2 + R() * 0.6;
            const x = gx + dx * d0, z = gz + dz * d0;
            grit.push({ t0: s.t + 0.006 + R() * 0.02, p: [x, floorAt(x, z) + 0.03, z], v: [dx * sp, 1.8 + R() * 2.8, dz * sp], size: 0.024 + R() * R() * 0.03, seed: R() * 0.6, tone: 0.05 + R() * 0.09, life: 0.5 + R() * 0.5, gi: k });
          }
        }
      }
      const pebbles = [];
      for (let i = 0; i < 36; i++) {
        const front = rnd() < 0.6;
        const x = front ? -1.5 + rnd() * 3.35 : 1.9 - Math.pow(rnd(), 2) * 0.4;
        const z = front ? -1.9 + Math.pow(rnd(), 2) * 0.45 : -1.85 + rnd() * 1.4;
        const size = 0.012 + Math.pow(rnd(), 2) * 0.022;
        const gi = i % 3, sy = 0.5 + rnd() * 0.3, sz = 0.7 + rnd() * 0.5;
        const rq = qaxis([0, 1, 0], rnd() * TAU);
        pebbles.push({ p: [x, PAD_TOP + restHeight(gi, size, sy, sz, rq) * 0.8, z], q: rq, size, gi, sy, sz, seed: rnd(), v: 0.6 + rnd() * 0.85, ax: [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], turns: rnd() < 0.5 ? 1 : -1, late: rnd() * 0.02 });
      }
      for (const g of pebbles) {
        const ax_ = g.p[0], az_ = g.p[2] + 2.4, al = Math.hypot(ax_, az_) || 1;
        let sx = 0, sz = 0;
        g.moves = BURSTS.map((b, bi) => {
          let dx = -sx, dz = -sz;
          if (bi < BURSTS.length - 1) {
            rnd = bi >= 3 ? lateRnd : mainRnd;
            const d = 0.01 + rnd() * 0.02, side = (rnd() - 0.5) * 1.4;
            dx = ((ax_ - az_ * side) / al) * d; dz = ((az_ + ax_ * side) / al) * d;
            sx += dx; sz += dz;
          }
          rnd = bi >= 4 ? lateRnd : mainRnd;
          return { t0: b.t0 + 0.02 + rnd() * 0.08, dx, dz, h: 0.01 + rnd() * 0.01, T: 0.1 + rnd() * 0.07, turn: (rnd() - 0.5) * 2.6 };
        });
        rnd = mainRnd;
      }
      {
        const L = FX.rng(6271);
        for (let i = 0; i < 44; i++) {
          const a = L() * TAU, u = Math.pow(L(), 1.3) * 0.85;
          const x = 2.42 + Math.cos(a) * u * 0.9, z = -0.34 + Math.sin(a) * u;
          if (Math.hypot(x, z) < 1.14) continue;
          const size = 0.017 + L() * 0.009, gi = i % 3;
          const rq = qmul(qaxis([0, 1, 0], L() * TAU), qaxis([1, 0, 0], (L() - 0.5) * 0.7));
          pebbles.push({ p: [x, floorAt(x, z) + size * 0.22, z], q: rq, size, gi, sy: 0.2, sz: 0.5, seed: L(), tone: -1, moves: [], v: 1, ax: [0, 1, 0] });
        }
      }
      const chipMeshes = [0, 1, 2].map((gi) => ctx.mesh(rockGeoms[gi], { attribs: [4, 4, 4], max: chips.filter((c) => c.gi === gi).length * 2 + grit.filter((g) => g.gi === gi).length + pebbles.filter((g) => g.gi === gi).length }));

      const sages = [];
      {
        const R = FX.rng(5150), at = [];
        const taken = [[-1.2, -4.2, 2.2], [-6.0, -15.6, 2.4], [-3.65, -15.6, 2.4], [-1.45, -15.6, 2.4], [5.6, 1.5, 6.6], [6.9, 2.5, 6.6], [0, 0, 3.4], [-4, -18, 5]];
        for (let i = 0; i < 1400 && at.length < 34; i++) {
          const x = lerp(-15, 7, R()), z = lerp(-21, 1, R());
          if (Math.hypot(x + 3, z + 7) > 13.5) continue;
          if (bushMask(x, z) <= 0 || R() > bushMask(x, z) * 0.9) continue;
          if (taken.some(([tx, tz, tr]) => Math.hypot(x - tx, z - tz) < tr)) continue;
          if (at.some(([ax, az]) => Math.hypot(x - ax, z - az) < 1.05)) continue;
          at.push([x, z]);
        }
        const variants = [911, 1213, 1517, 1819, 2131, 2423].map((seed, k) => sageGeometry(seed, k === 2 ? 'rabbit' : k === 4 ? 'gaunt' : 'sage'));
        variants.forEach((g, k) => {
          const mine = at.filter((_, i) => i % 6 === k);
          const inst = new Float32Array(mine.length * 8);
          mine.forEach(([x, z], j) => {
            const yaw = R() * TAU, sc = 0.62 + Math.pow(R(), 1.6) * 0.6;
            inst.set([x, groundAt(x, z) - 0.02 * sc, z, sc, Math.cos(yaw), Math.sin(yaw), R(), R() * TAU], j * 8);
          });
          const vao = gl.createVertexArray();
          gl.bindVertexArray(vao);
          const vb = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, vb);
          gl.bufferData(gl.ARRAY_BUFFER, g.data, gl.STATIC_DRAW);
          for (const [loc, size, off] of [[0, 3, 0], [1, 3, 3], [2, 4, 6]]) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 40, off * 4); }
          const ib = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, ib);
          gl.bufferData(gl.ARRAY_BUFFER, inst, gl.STATIC_DRAW);
          for (const [loc, off] of [[3, 0], [4, 4]]) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 32, off * 4); gl.vertexAttribDivisor(loc, 1); }
          gl.bindVertexArray(null);
          sages.push({ vao, n: g.n, count: mine.length });
        });
      }
      const sageProg = ctx.program(SAGE_FS, { vs: SAGE_VS, name: 'autocannon/sage' });
      const sageDepth = ctx.program(SHADOW_FS, { vs: SAGE_VS, name: 'autocannon/sage-shadow' });
      const drawSage = () => {
        for (const g of sages) { gl.bindVertexArray(g.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, g.n, g.count); }
        gl.bindVertexArray(null);
      };

      const OLD_MARKS = [];
      for (let i = 0; i < 60 && OLD_MARKS.length < 8; i++) {
        const x = -8 + rnd() * 10, y = 1.9 + rnd() * 4.2;
        if (Math.abs(y - walkLine(clamp((x + 7.6) / 8, 0, 1))[1]) < 1.25) continue;
        OLD_MARKS.push({ pos: [x, y, faceZ(x, y)], r: 0.16 + rnd() * 0.12, seed: rnd() });
      }

      const puffs = [];
      const puff = (o) => puffs.push({ drag: 3, rise: 0.05, fall: 0, wind: 0.12, grow: 1.6, seed: rnd(), curl: 0.05, lit: 1, axis: null, stretch: 1, wisp: 0, ...o });
      const jitter = (k) => [(rnd() - 0.5) * k, (rnd() - 0.5) * k, (rnd() - 0.5) * k];
      const offCorner = () => { const p = puffs[puffs.length - 1]; for (let k = 0.3; k <= 1.01; k += 0.35) if (Math.hypot(p.p0[0] + (p.v[0] / p.drag) * k - 2.0, p.p0[2] + (p.v[2] / p.drag) * k + 1.95) < 0.7) { puffs.pop(); return; } };
      const sandTone = () => { const k = 0.8 + rnd() * 0.4; return [0.27 * k, 0.17 * k, 0.104 * k]; };
      const smokeRnd = FX.rng(3119), dirtRnd = FX.rng(8831), streakRnd = FX.rng(9157);
      const jetRnd = FX.rng(6007), hazeRnd = FX.rng(7019), frayRnd = FX.rng(4441), chipRnd = FX.rng(5279), spurtRnd = FX.rng(2203);
      const puffOwn = (R, o) => puffs.push({ drag: 3, rise: 0.05, fall: 0, wind: 0.12, grow: 1.6, seed: R(), curl: 0.05, lit: 1, axis: null, stretch: 1, wisp: 0, ...o });
      const burstOf = (s) => BURSTS.findIndex((b) => s.t <= b.t1 + 1e-3);
      for (const s of SHOTS) {
        rndFor(s);
        const fwd = xdir(s.pose.P, [0, 0, -1]), side = xdir(s.pose.Y, [1, 0, 0]);
        const rk = s.kind === 'rock' ? 0.55 : 1;
        const gas = (g) => [0.153 * g, 0.176 * g, 0.242 * g];
        for (let k = 0; k < 3; k++) {
          const v = v3.add(v3.add(v3.scale(fwd, 7 + rnd() * 4.5 - k * 1.5), v3.scale(side, (rnd() - 0.5) * 1.1)), jitter(0.8));
          const p0 = v3.add(v3.add(s.muzzle, v3.scale(fwd, 0.18 + k * 0.2 + rnd() * 0.15)), jitter(0.06));
          puff({ t0: s.t + 0.012 + rnd() * 0.015, life: 0.45 + rnd() * 0.75, p0, v, drag: 5.5 + 3.1 * mod(s.seed * 7.31 + k * 0.37, 1), r0: 0.07, r1: 0.2 + rnd() * 0.22, fin: 0.02,
            col: gas(0.88 + rnd() * 0.24), a: (0.13 + rnd() * 0.07) * rk * (k === 2 ? 0.6 : 1), rise: 0.14 + rnd() * 0.5, wind: 0.2, curl: 0.16, lit: 0.3, grow: 2.6, axis: v3.norm(v), stretch: 2.2, wisp: 0.9, rough: true, grp: 1 });
        }
        {
          const v = v3.add(v3.scale(fwd, 3.2 + rnd() * 1.2), jitter(0.35));
          puff({ t0: s.t + 0.008, life: 0.26 + rnd() * 0.12, p0: v3.add(s.muzzle, v3.scale(fwd, 0.08)), v, drag: 5, r0: 0.06, r1: 0.19 + rnd() * 0.07, fin: 0.01, col: gas(1.05), a: 0.26 * rk, rise: 0.1, wind: 0.05, curl: 0.06, lit: 0.3, grow: 3, axis: v3.norm(v), stretch: 3.6, wisp: 0.7, rough: true, grp: 1 });
        }
        for (const sg of [-1, 1]) {
          const v = v3.add(v3.add(v3.scale(side, sg * (3.6 + rnd() * 2.4)), v3.scale(fwd, -0.3 + rnd() * 0.9)), jitter(0.5));
          const p0 = v3.add(s.muzzle, v3.add(v3.scale(fwd, -0.12), v3.scale(side, sg * 0.12)));
          puff({ t0: s.t + 0.01, life: 0.45 + rnd() * 0.45, p0, v, drag: 6, r0: 0.045, r1: 0.16 + rnd() * 0.1, fin: 0.015,
            col: gas(1), a: 0.12 * rk, rise: 0.22, wind: 0.08, curl: 0.14, lit: 0.3, grow: 3, axis: v3.norm(v), stretch: 2.5, wisp: 0.95, rough: true, grp: 1 });
        }
        for (let k = 0; k < 1; k++) {
          const R = smokeRnd;
          const v = v3.add(v3.scale(fwd, 1.0 + R() * 1.8), v3.add(v3.scale(side, (R() - 0.5) * 0.9), [0, (R() - 0.35) * 0.5, 0]));
          const p0 = v3.add(s.muzzle, v3.add(v3.scale(fwd, 0.05 + R() * 0.28), v3.scale(side, (R() - 0.5) * 0.14)));
          puffs.push({ t0: s.t + 0.01 + R() * 0.03, life: 0.9 + R() * 1.0, p0, v, drag: 3, r0: 0.09, r1: 0.28 + R() * 0.22, fin: 0.03,
            col: gas(0.9 + R() * 0.2), a: (0.16 + R() * 0.07) * (s.kind === 'rock' ? 0.8 : 1), rise: 0.1 + R() * 0.12, fall: 0, wind: 0.2,
            grow: 1.5, seed: R(), curl: 0.12, lit: 0.3, axis: v3.norm(v), stretch: 1.5, wisp: 1.1, hold: true, rough: true, grp: 1 });
        }
        if (s.i % 2 === 0) puff({ t0: s.t + 0.05, life: 1.2 + rnd() * 1.3, p0: v3.add(s.muzzle, v3.scale(fwd, 0.1 + rnd() * 0.35 + 0.4 * mod(s.seed * 13.7, 1))), v: v3.add(v3.add(v3.scale(fwd, 0.5 + rnd() * 0.8), v3.scale(side, (rnd() - 0.5) * 1.2)), jitter(0.5)), drag: 2.0, r0: 0.1, r1: 0.26 + rnd() * 0.16, col: gas(1), a: s.kind === 'rock' ? 0.13 : 0.12, rise: 0.18 + rnd() * 0.14, wind: 0.16 + 0.14 * mod(s.seed * 3.1, 1), lit: 0.3, wisp: 1.4, rough: true, curl: 0.22, axis: v3.norm(v3.add(v3.add(v3.scale(fwd, 0.8), [0.3, 0.35, 0]), jitter(0.5))), stretch: 1.4, hold: true, grp: 1 });
        {
          const v = v3.add(v3.scale(side, 1.3 + rnd() * 0.6), [0, 0.1 + rnd() * 0.3, 0]);
          puff({ t0: s.t + 0.006, life: 0.11 + rnd() * 0.08, p0: xform(s.pose.P, [0.41, 1.22, 0.48]), v, drag: 7, r0: 0.01, r1: 0.032 + rnd() * 0.018, col: gas(1), a: 0.05, rise: 0, wind: 0, lit: 0.3, curl: 0.08, axis: v3.norm(v), stretch: 2.6, wisp: 1.0 });
        }
        const gx = s.muzzle[0] + fwd[0] * 0.45, gz = s.muzzle[2] + fwd[2] * 0.45;
        const nb = s.kind === 'rock' ? 4 : 7;
        const early_ = 0.6 + 0.4 * smoothstep(0, 0.25, s.t - BURSTS[burstOf(s)].t0);
        for (let k = 0; k < nb; k++) {
          const u_ = rnd();
          const an = k % 3 === 2 ? -0.3 + u_ * 1.8 : [1.2, 0.7, 0.85, 1.55, 2.9][burstOf(s) % 5] + (u_ - 0.5) * 1.1;
          const ca = Math.cos(an), sa = Math.sin(an);
          const dx = side[0] * ca + fwd[0] * sa, dz = side[2] * ca + fwd[2] * sa;
          const sp = (1.3 + Math.pow(rnd(), 1.6) * 7.6) * (0.8 + 0.45 * Math.max(0, sa));
          const out_ = 0.1 + rnd() * 0.45, x = gx + dx * out_, z = gz + dz * out_;
          const k_ = 0.8 + rnd() * 0.4, up_ = 0.15 + Math.pow(rnd(), 2) * 1.4;
          puff({ t0: s.t + 0.006 + rnd() * 0.06, life: 0.55 + rnd() * 0.85, p0: [x, floorAt(x, z) + 0.04, z], v: [dx * sp, up_, dz * sp], drag: 3.8, r0: 0.09, r1: 0.1 + Math.pow(rnd(), 1.5) * 0.34, fin: 0.1, col: [0.25 * k_, 0.172 * k_, 0.11 * k_], a: (0.135 + rnd() * 0.11) * early_, rise: 0.07 + rnd() * 0.14, fall: 0.12, wind: 0.22, curl: 0.26, lit: 0.1, grow: 2.8, axis: v3.norm([dx + (rnd() - 0.5) * 0.5, 0.1 + rnd() * 0.7, dz + (rnd() - 0.5) * 0.5]), stretch: 1.5 + Math.pow(rnd(), 1.6) * 1.3, hold: true, wisp: 1.1, dust: true, rough: true, grp: 2 });
          offCorner();
        }
        {
          const R = streakRnd, lead = [1.2, 0.7, 0.85, 1.55, 2.9][burstOf(s) % 5];
          for (let k = 0; k < 3; k++) {
            const an = k === 0 ? lead + (R() - 0.5) * 0.5 : lead + (k === 1 ? -1 : 1) * (0.45 + R() * 0.7);
            let dx = side[0] * Math.cos(an) + fwd[0] * Math.sin(an), dz = side[2] * Math.cos(an) + fwd[2] * Math.sin(an);
            const at_ = -0.74 * dx - 0.67 * dz;
            if (Math.abs(at_) > 0.68) {
              const sd = 0.67 * dx - 0.74 * dz >= 0 ? 1 : -1, fb = Math.sign(at_) * 0.62;
              dx = -0.74 * fb + 0.67 * sd * 0.785; dz = -0.67 * fb - 0.74 * sd * 0.785;
            }
            const sp = 4.5 + R() * 4.5, d0 = 0.15 + R() * 0.35, x = gx + dx * d0, z = gz + dz * d0;
            const t0 = s.t + 0.006 + R() * 0.02, life = 0.24 + R() * 0.3, up = 0.12 + R() * 0.25, r1 = 0.1 + R() * 0.08, a = (0.15 + R() * 0.09) * early_;
            R();
            for (let m = 0; m < 7; m++) {
              const F = frayRnd, w = (m + F() * 0.9) / 7;
              const off = (F() - 0.5) * (0.3 + 0.5 * w), ex = dx - dz * off, ez = dz + dx * off;
              const px = x + ex * 0.35 * w + (F() - 0.5) * 0.16, pz = z + ez * 0.35 * w + (F() - 0.5) * 0.16, k_ = sp * (0.2 + 1.05 * w);
              puffOwn(F, { t0: t0 + F() * 0.02, life: life * (0.7 + 0.55 * F()), p0: [px, floorAt(px, pz) + 0.03 + 0.08 * F(), pz], v: [ex * k_, up * (0.2 + 1.8 * F()), ez * k_], drag: 4.0, r0: 0.02, r1: r1 * (0.35 + 0.35 * w) * (0.65 + 0.9 * F()), fin: 0.05, col: [0.3, 0.208, 0.132], a: a * (0.55 - 0.3 * w) * (0.55 + 0.9 * F()), rise: 0.02 + 0.1 * F(), wind: 0.1, curl: 0.11, lit: 0.1, grow: 3, axis: v3.norm([ex + (F() - 0.5) * 0.4, 0.05 + F() * 0.22, ez + (F() - 0.5) * 0.4]), stretch: 2.2 + 1.3 * F(), hold: true, wisp: 1.45, dust: true, grp: 2 });
              offCorner();
            }
          }
        }
        for (let k = 0; k < 3; k++) {
          const x = gx + side[0] * (rnd() - 0.5) * 1.7 + fwd[0] * (rnd() * 2.1 - 0.3), z = gz + side[2] * (rnd() - 0.5) * 1.7 + fwd[2] * (rnd() * 2.1 - 0.3);
          const big = rnd();
          puff({ t0: s.t + 0.07 + rnd() * 0.12, life: 1.0 + rnd() * 1.1 + 0.35 * (BURSTS[burstOf(s)].t1 - s.t), p0: [x, floorAt(x, z) + 0.08, z], v: [side[0] * (rnd() - 0.5) * 2.4 + fwd[0] * rnd() * 1.6, 0.32 + rnd() * 0.75, side[2] * (rnd() - 0.5) * 2.4 + fwd[2] * rnd() * 1.6], drag: 2.3, r0: 0.05, r1: 0.14 + big * big * 0.4, fin: 0.06, col: [0.235, 0.165, 0.112], a: 0.064 + rnd() * 0.046, rise: 0.05 + rnd() * 0.14, fall: 0.07, wind: 0.34 + 0.5 * big, curl: 0.24, lit: 0.2, grow: 2.4, axis: v3.norm([side[0] + fwd[0] * (0.35 + rnd() * 0.6), 0.35, side[2] + fwd[2] * (0.35 + rnd() * 0.6)]), stretch: 1.5 + rnd() * 0.6, wisp: 1.45, rough: true, dust: true, grp: 2 });
        }
        if (s.kind === 'rock') {
          const n = s.nrm, t1 = v3.norm(v3.cross([0, 1, 0], n)), t2 = v3.cross(n, t1);
          const at = v3.add(s.hit, v3.scale(n, 0.16));
          const off = (an, sp) => v3.norm(v3.add(n, v3.add(v3.scale(t1, Math.cos(an) * sp), v3.scale(t2, Math.sin(an) * sp * 0.8))));
          const h_ = s.hit;
          const rockTone = (k) => { const c = sandTone(); return [c[0] * k * 1.08, c[1] * k * 0.92, c[2] * k * 0.86]; };
          const jd = v3.norm([n[0] + (mod(s.seed * 5.31, 1) - 0.5) * 1.8, n[1] + 0.05 + mod(s.seed * 9.17, 1) * 0.45, n[2] * 0.9]);
          puff({ t0: s.th, life: 0.35 + rnd() * 0.15, p0: at, v: v3.scale(jd, 4.5 + rnd() * 2.5), drag: 9, r0: 0.1, r1: 0.3 + rnd() * 0.12, col: rockTone(1.22), a: 0.85, rise: 0, grow: 8, wisp: 1.2, axis: jd, stretch: 1.9, hit: h_ });
          puff({ t0: s.th, life: 1.1 + rnd() * 0.5, p0: v3.add(at, v3.scale(n, 0.08)), v: v3.scale(jd, 6 + rnd() * 3), drag: 5.8, r0: 0.14, r1: 0.56 + rnd() * 0.34, col: rockTone(1.08), a: 0.4, rise: 0.03, fall: 0.2, wind: 0.14, grow: 5, wisp: 1.4, axis: jd, stretch: 2.1, hit: h_ });
          const nl = 3 + (rnd() < 0.5 ? 1 : 0), base = rnd() * TAU;
          for (let j = 0; j < nl; j++) {
            const dir = off(base + ((j + (rnd() - 0.5) * 0.5) * TAU) / nl, 0.7 + rnd() * 0.8);
            puff({ t0: s.th + rnd() * 0.03, life: 1.0 + rnd() * 1.0, p0: v3.add(at, v3.scale(dir, 0.1)), v: v3.scale(dir, 2.6 + rnd() * 3.2), drag: 5.4, r0: 0.07, r1: 0.17 + rnd() * 0.2, col: rockTone(1.0), a: 0.32, rise: 0, fall: 0.2 + rnd() * 0.45, wind: 0.1, grow: 3, axis: dir, stretch: 3.1, wisp: 1.45, hit: h_ });
          }
          const nj = rnd() < 0.55 ? 2 : 1, used = [];
          for (let j = 0; j < nj; j++) {
            let dir = n;
            for (let tries = 0; tries < 10; tries++) {
              dir = off(rnd() * TAU, 0.55 + rnd() * 1.1);
              if (dir[1] < 0.55 && used.every((d) => v3.dot(d, dir) < 0.85)) break;
            }
            used.push(dir);
            const vmax = j === 0 ? 8 + rnd() * 6 : 3.5 + rnd() * 2.5;
            const count = 8 + Math.floor(rnd() * 3);
            for (let k = 0; k < count; k++) {
              const w_ = (k + rnd() * 0.7) / count;
              const d = v3.norm(v3.add(dir, jitter(0.14 + 0.42 * w_)));
              puff({ t0: s.th + rnd() * 0.02, life: 0.3 + rnd() * 0.5 + (1 - w_) * 0.4, p0: v3.add(at, v3.scale(d, 0.05)), v: v3.scale(d, 2 + (vmax - 2) * w_), drag: 5, r0: 0.035, r1: 0.09 + 0.15 * w_ + 0.07 * rnd(), col: rockTone(1.14), a: 0.52 - 0.4 * w_, rise: 0, fall: 0.5 + rnd() * 1.1, wind: 0.15, grow: 4, axis: d, stretch: 2.3 + 1.4 * w_, wisp: 1.0, hit: h_ });
            }
          }
          {
            const R = jetRnd, tone_ = () => { const k = 0.9 + R() * 0.3; return [0.3 * k, 0.175 * k, 0.102 * k]; };
            const eye_ = [6.9, 2.1, 2.55], fw_ = v3.norm(v3.sub([-3.42, 1.55, -8.74], eye_)), rt_ = v3.norm(v3.cross(fw_, [0, 1, 0])), up_ = v3.cross(rt_, fw_);
            const seen = (p) => { const e = v3.sub(p, eye_), z = v3.dot(e, fw_); return [v3.dot(e, rt_) / z, v3.dot(e, up_) / z]; };
            const lean = (d) => { const a = seen(at), b = seen(v3.add(at, v3.scale(d, 0.8))); return Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; };
            const jets = [];
            for (let j = 0; j < 4; j++) {
              const an = ((j + R() * 0.7) * TAU) / 4 + s.seed * TAU, sp = 9 + R() * 9;
              const d = v3.norm(v3.add(v3.scale(n, 0.9), v3.add(v3.scale(t1, Math.cos(an) * (0.55 + R() * 0.85)), v3.scale(t2, Math.sin(an) * (0.4 + R() * 0.6)))));
              const t0 = s.th + R() * 0.012, life = 0.24 + R() * 0.24, r1 = 0.085 + R() * 0.06, col = tone_(), a = 0.55 + R() * 0.2;
              R();
              jets.push({ d, sp, t0, life, r1, col, a });
            }
            const climbs = (d) => { const a_ = lean(d); return a_ > 16 && a_ < 164; };
            const long_ = (d) => { const a_ = seen(at), b_ = seen(v3.add(at, v3.scale(d, 0.8))); return Math.hypot(b_[0] - a_[0], b_[1] - a_[1]) * (lean(d) >= 100 ? 2 : 1); };
            const keep = jets.filter((J) => climbs(J.d)).sort((p, q) => long_(q.d) - long_(p.d))[0];
            for (const J of jets) {
              let { d, sp, t0, life, r1, col, a } = J;
              if (J === keep) { sp *= 0.9; for (let i = 0; i < 16 && lean(d) < 122 && lean(d) > 0; i++) d = v3.norm(v3.add(d, v3.scale(rt_, -0.15))); }
              else for (let i = 0; i < 12 && climbs(d); i++) d = v3.norm(v3.add(d, [0, -0.2, 0]));
              const b1 = v3.norm(v3.cross(d, [0, 0, 1])), b2 = v3.cross(d, b1);
              for (let m = 0; m < 9; m++) {
                const F = chipRnd, w = (m + F() * 0.9) / 9, off = (0.015 + 0.28 * w) * (F() - 0.5) * 2, turn = F() * TAU;
                const ax_ = v3.norm(v3.add(d, v3.add(v3.scale(b1, (F() - 0.5) * 0.9), v3.scale(b2, (F() - 0.5) * 0.9))));
                const o_ = v3.add(v3.scale(b1, off * Math.cos(turn)), v3.scale(b2, off * Math.sin(turn)));
                puffOwn(F, { t0: t0 + F() * 0.02, life: life * (1.15 - 0.4 * w) * (0.8 + 0.4 * F()), p0: v3.add(at, v3.add(o_, v3.scale(d, 0.04 + 0.1 * w))), v: v3.add(v3.scale(d, sp * (0.2 + 1.0 * w)), v3.scale(o_, 3.0)), drag: 6.5, r0: 0.025, r1: r1 * (0.85 - 0.15 * w) * (0.55 + 0.9 * F()), fin: 0.02, col: v3.scale(col, 0.9 + 0.2 * F()), a: a * (1.05 - 0.85 * w) * (0.55 + 0.9 * F()), rise: 0, fall: 0.2 + (0.4 + 0.8 * w) * F(), wind: 0.06, grow: 6, curl: 0.04 + 0.1 * w, wisp: 1.3, axis: ax_, stretch: 2.1 - 0.4 * w + 0.7 * F(), hit: h_ });
              }
            }
          }
          {
            const c = rockTone(1.0);
            puff({ t0: s.th + 0.08 + rnd() * 0.1, life: 3.2 + rnd() * 1.6, p0: v3.add(at, v3.add(v3.scale(n, 0.2), [(rnd() - 0.5) * 0.5, (rnd() - 0.6) * 0.3, 0])), v: v3.add(v3.scale(n, 0.7 + rnd() * 0.7), [(rnd() - 0.5) * 0.7, -0.1 - rnd() * 0.2, 0]), drag: 1.3, r0: 0.25, r1: 0.8 + rnd() * 0.55, col: v3.scale(c, 1.3), a: (0.062 + rnd() * 0.034) * (s.i % 3 === 0 ? 0.85 : 0.5), rise: 0, fall: 0.16 + rnd() * 0.14, wind: 0.18, grow: 0.7, wisp: 1.3, hit: h_,
              axis: v3.norm([(mod(s.seed * 13.7, 1) - 0.5) * 1.4, -1, 0.15]), stretch: 1.7 });
          }
          for (let k = 0; k < 3; k++) {
            const off_ = v3.add(v3.scale(t1, (rnd() - 0.5) * 1.3), [0, -0.05 - rnd() * 0.5, 0]);
            puff({ t0: s.th + 0.15 + rnd() * 0.4, life: 1.3 + rnd() * 0.9, p0: v3.add(at, v3.add(off_, v3.scale(n, 0.05))), v: [(rnd() - 0.5) * 0.6, -0.3 - rnd() * 0.7, 0.15 + rnd() * 0.2], drag: 0.9, r0: 0.05, r1: 0.18 + rnd() * 0.22, col: rockTone(1.0), a: (0.18 + rnd() * 0.2) * (s.i % 3 === 0 ? 0.75 : 0.5), rise: 0, fall: 0.4 + rnd() * 0.8, wind: 0.1, axis: [0, 1, 0], stretch: 1.6 + rnd() * 1.0, hold: true, wisp: 0.75, hit: h_ });
          }
          if (s.i % 4 === 1) puff({ t0: s.th + 0.25, life: 3.6, p0: v3.add(at, [0, -0.3, 0.3]), v: [(rnd() - 0.5) * 0.8, 0.1 + rnd() * 0.25, 0.5 + rnd() * 0.5], drag: 1.2, r0: 0.3, r1: 0.8 + rnd() * 0.3, col: [0.25, 0.17, 0.11], a: 0.055, rise: 0.06, wind: 0.3, wisp: 1.3, hit: h_, axis: v3.norm([1, 0.25 + 0.3 * mod(s.seed * 7.3, 1), 0]), stretch: 1.6 });
        } else {
          const base = rnd() * TAU;
          for (let k = 0; k < 4; k++) {
            const an = base + ((k + (rnd() - 0.5) * 0.8) * TAU) / 4, sp = 2.2 + Math.pow(rnd(), 2) * 5;
            const v = [Math.cos(an) * sp, Math.sin(an) * sp * 0.85, 0.2 + rnd() * 0.5];
            puff({ t0: s.th, life: 0.13 + rnd() * 0.1, p0: v3.add(s.hit, [0, 0, 0.05]), v, drag: 7, r0: 0.012, r1: 0.04 + rnd() * 0.045, col: [0.25, 0.245, 0.245], a: 0.46, rise: 0, lit: 0.35, axis: v3.norm(v), stretch: 3.6, wisp: 1.0 });
          }
          const pv_ = [(rnd() - 0.5) * 2.8, 0.7 + rnd() * 1.1, 0.7 + rnd() * 0.9];
          puff({ t0: s.th, life: 1.1 + rnd() * 0.7, p0: v3.add(s.hit, [0, 0, 0.1]), v: pv_, drag: 4.2, r0: 0.07, r1: 0.36 + rnd() * 0.2, col: s.target.plate === 1 ? [0.21, 0.17, 0.16] : [0.19, 0.182, 0.178], a: s.target.plate === 1 ? 0.42 : 0.46, rise: 0.55, wind: 0.24, lit: 0.4, grow: 4, wisp: 1.75, rough: true, curl: 0.3, axis: v3.norm(pv_), stretch: 2.4 });
          puff({ t0: s.th + 0.008, life: 0.16 + rnd() * 0.1, p0: v3.add(s.hit, [0, 0, 0.06]), v: [(rnd() - 0.5) * 2.4, (rnd() - 0.5) * 1.6, 0.8 + rnd()], drag: 6, r0: 0.03, r1: 0.08 + rnd() * 0.05, col: [0.24, 0.225, 0.21], a: 0.34, rise: 0.1, lit: 0.4, grow: 7, wisp: 1.0, rough: true });
          {
            const R = hazeRnd, x = s.hit[0] + (R() - 0.5) * 1.8, z = s.hit[2] - 0.6 - R() * 1.0;
            puffOwn(R, { t0: s.th + 0.08 + R() * 0.15, life: 2.8 + R() * 1.4, p0: [x, groundAt(x, z) + 0.2 + R() * 0.4, z], v: [(R() - 0.5) * 0.5, 0.16 + R() * 0.2, -0.3 - R() * 0.5], drag: 1.1, r0: 0.2, r1: 0.7 + R() * 0.45, col: [0.26, 0.18, 0.118], a: 0.05 + R() * 0.025, rise: 0.03, wind: 0.22, grow: 1.4, axis: v3.norm([1, 0.3, 0]), stretch: 1.6, wisp: 1.35, lit: 0.1 });
          }
          {
            const R = s.i % 2 === 1 ? rnd : dirtRnd, add = s.i % 2 === 1 ? puff : (o) => puffOwn(dirtRnd, o);
            const x = s.hit[0] + (R() - 0.5) * 1.6, z = s.hit[2] + (R() - 0.3) * 1.4;
            const an = (R() - 0.5) * 1.3 + (R() < 0.5 ? 0 : Math.PI), dir = [Math.cos(an), 0.05, Math.sin(an) * 0.6], sp = 0.8 + R() * 1.6;
            add({ t0: s.th + 0.1, life: 1.6 + R() * 1.6, p0: [x, groundAt(x, z) + 0.05, z], v: [dir[0] * sp, 0.3 + R() * 0.6, dir[2] * sp], drag: 2.4, r0: 0.04, r1: 0.18 + R() * 0.24, col: [0.24, 0.158, 0.098], a: s.i % 2 === 1 ? 0.2 : 0.11, rise: 0.08, axis: v3.norm([dir[0] * 0.6, 0.6, dir[2] * 0.6]), stretch: 1.6, wisp: 1.2, dust: true, rough: true });
          }
        }
      }
      rndFor(null);
      for (const c of chips) {
        if (!c.slab) continue;
        for (let j = 1; j <= 4; j++) {
          const q = c.path[Math.min(j * 6, c.path.length - 1)];
          puff({ t0: c.t0 + j * 0.1, life: 0.7 + rnd() * 0.7, p0: [q[0], q[1], q[2]], v: [(rnd() - 0.5) * 0.5, -0.2 - rnd() * 0.3, (rnd() - 0.5) * 0.4], drag: 2, r0: 0.05, r1: 0.14 + rnd() * 0.16 + c.size * 0.6, col: v3.scale(sandTone(), 0.85), a: 0.28, rise: 0, fall: 0.35, wind: 0.1, wisp: 0.85 });
        }
      }
      for (let k = 0; k < 9; k++) {
        const u = (k + rnd() * 0.8) / 9;
        const [lx, ly] = walkLine(u);
        const x = lx + (rnd() - 0.5) * 0.7, y = ly - 0.5 - rnd() * 0.9;
        const t0 = WALK_END + 0.15 + rnd() * 1.6 + (k % 3) * 0.3, run = 0.7 + rnd() * 1.1, sway = rnd() * TAU;
        for (let j = 0; j < 30; j++) {
          const jt = (j / 30) * run + rnd() * 0.06;
          const c = sandTone();
          const fit = Math.max(0, 0.55 + 0.45 * Math.sin(jt * 11 + sway) + (rnd() - 0.5) * 0.8);
          puff({ t0: t0 + jt, life: 0.8 + rnd() * 0.6, p0: [x + Math.sin(jt * 5 + sway) * 0.05 + (rnd() - 0.5) * 0.08, y - rnd() * 0.08, faceZ(x, y) + 0.14 + j * 0.002], v: [(rnd() - 0.5) * 0.34, -0.2 - rnd() * 0.5, 0.06 + rnd() * 0.16], drag: 0.8, r0: 0.018, r1: 0.05 + rnd() * 0.07 + 0.08 * (j / 30) * rnd(), col: v3.scale(c, 0.78), lit: 0.45, a: 0.3 * fit * (1 - 0.4 * j / 30), rise: 0, fall: 1.8 + rnd() * 1.3, wind: 0.09, grow: 1.2, curl: 0.045, axis: [0, 1, 0], stretch: 2.0, hold: true, wisp: 1.0 });
        }
      }
      for (const s of SHOTS) {
        if (s.i > 2) continue;
        rndFor(s);
        for (let k = 0; k < 4 - s.i; k++) {
          const front = rnd() < 0.65;
          const x = front ? -1.6 + rnd() * 3.5 : 1.97 + rnd() * 0.12;
          const z = front ? -1.97 - rnd() * 0.12 : -1.95 + rnd() * 0.9;
          const v = [(front ? (rnd() - 0.5) * 1.6 : 0.25 + rnd() * 0.6), 0.18 + rnd() * 0.45, (front ? -0.6 - rnd() * 1.4 : -0.7 - rnd() * 1.3)];
          const c = sandTone();
          const t0 = s.t + 0.01 + rnd() * 0.05, life = 0.4 + rnd() * 0.55, r1 = 0.09 + rnd() * 0.2, a = 0.034 + rnd() * 0.064, st = 2.2 + rnd() * 1.6;
          rnd();
          if (!front) continue;
          const F = spurtRnd, v1 = [0.2 + 0.75 * (v[0] + 0.8), v[1] * 0.65, v[2]];
          const sp = Math.hypot(...v1) * 1.25, d = v3.norm(v1), side_ = v3.norm(v3.cross(d, [0, 1, 0])), up_ = v3.cross(side_, d);
          for (let m = 0; m < 7; m++) {
            const w = (m + F() * 0.9) / 7;
            const v_ = v3.add(v3.scale(d, sp * (0.3 + 1.0 * w)), v3.add(v3.scale(side_, (F() - 0.5) * sp * 0.4), v3.scale(up_, (F() - 0.5) * sp * 0.2)));
            const o_ = 0.02 + 0.32 * w;
            puffOwn(F, { t0: t0 + F() * 0.02, life: life * (0.7 + 0.55 * F()), p0: [x + d[0] * o_ + (F() - 0.5) * 0.06, PAD_TOP + 0.02 + 0.03 * F() + d[1] * o_ * 0.5, z + d[2] * o_ + (F() - 0.5) * 0.06], v: v_, drag: 3.5, r0: 0.015, r1: r1 * (0.25 + 0.45 * w) * (0.6 + 0.8 * F()), fin: 0.08, col: v3.scale(c, 1.05), a: a * (0.75 - 0.45 * w) * (0.55 + 0.9 * F()), rise: 0, fall: 0.3, wind: 0.14, axis: v3.norm(v_), stretch: st * (0.55 + 0.4 * F()), lit: 0.2, hold: true, wisp: 1.4, dust: true });
          }
        }
      }
      rndFor(null);
      for (const h of thuds) puff({ t0: h.t, life: 0.8 + rnd(), p0: [h.p[0], h.p[1] + 0.03, h.p[2]], v: [(rnd() - 0.5) * 2.2, 0.1 + rnd() * 0.3, 0.3 + rnd() * 0.6], drag: 3, r0: 0.03, r1: 0.07 + h.size, col: v3.scale(sandTone(), 0.8), a: 0.24, rise: 0.03, axis: v3.norm([rnd() < 0.5 ? -1 : 1, 0.08, (rnd() - 0.5) * 0.7]), stretch: 3.2, hold: true, flat: true, wisp: 0.9 });
      for (let i = 0; i < 26; i++) {
        const near = i < 9;
        const x = near ? -9 + rnd() * 11 : -10 + rnd() * 12;
        const z = near ? -23.5 + rnd() * 2 : -6 - rnd() * 16;
        puffs.push({ loop: true, lane: !near, t0: rnd() * DUR, life: DUR, p0: [x, groundAt(x, z) + (near ? 0.5 + rnd() * 1.9 : 0.15), z], v: [1.4 + rnd(), 0, 0], r1: near ? 1.3 + rnd() : 0.7 + rnd() * 0.8, col: [0.3, 0.215, 0.16], a: near ? 0.055 : 0.032, seed: rnd() });
      }
      const MAXP = 1600;
      const puffData = new Float32Array(MAXP * 20);
      const puffVAO = mkVAO(puffData, 20, [[0, 4, 0], [1, 4, 4], [2, 4, 8], [3, 4, 12], [4, 4, 16]], null, 1);
      const puffProg = ctx.program(PUFF_FS, { vs: PUFF_VS, name: 'autocannon/puff' });
      const compProg = ctx.program(COMP_FS, { name: 'autocannon/composite' });
      let puffT = null;
      const puffNoise = G.tex3D(PN, PN, PN, { format: 'rgba8', filter: 'linear', wrap: 'repeat', data: bakePuffNoise() });

      const SMOKE_HZ = 120;
      const smokeTable = new Float32Array(DUR * SMOKE_HZ);
      for (let i = 0; i < smokeTable.length; i++) {
        const t = i / SMOKE_HZ;
        let k = 0, firing = 0;
        BURSTS.forEach((b) => {
          const a = age(t, b.t1), len = b.t1 - b.t0;
          k = Math.max(k, 1 - smoothstep(0.3, b.kind === 'rock' ? 3.4 : 2.6, a));
          const a0 = age(t, b.t0);
          if (a0 <= len) { k = Math.max(k, 0.22 * smoothstep(0, 0.4, a0)); firing = 1; }
          else if (a0 < len + 0.4) firing = Math.max(firing, 1 - smoothstep(0.02, 0.4, a0 - len));
        });
        smokeTable[i] = (0.1 + 0.9 * k) * (1 - 0.75 * firing);
      }
      const smokeAt = (t) => {
        const x = mod(t, DUR) * SMOKE_HZ, i = Math.floor(x);
        return lerp(smokeTable[i % smokeTable.length], smokeTable[(i + 1) % smokeTable.length], x - i);
      };
      const wispData = new Float32Array(4 * WN * 6);
      const wispVAO = mkVAO(wispData, 6, [[0, 4, 0], [1, 2, 4]], null, 1);
      const wispProg = ctx.program(WISP_FS, { vs: WISP_VS, name: 'autocannon/wisp' });
      const buildWisps = (t) => {
        const w1 = (TAU * 17) / DUR, w2 = (TAU * 11) / DUR, w3 = (TAU * 29) / DUR;
        const w4 = (TAU * 43) / DUR, w5 = (TAU * 31) / DUR, w6 = (TAU * 19) / DUR;
        let n = 0;
        let since = DUR;
        for (const bu of BURSTS) since = Math.min(since, age(t, bu.t0));
        const gone = smoothstep(0.0, 0.2, since), flung = 1 - Math.exp(-since * 14);
        let quiet = DUR, firing_ = false;
        for (const bu of BURSTS) {
          if (age(t, bu.t0) <= bu.t1 - bu.t0) firing_ = true;
          else quiet = Math.min(quiet, age(t, bu.t1));
        }
        const idleOld = smoothstep(0.6, 1.5, firing_ ? quiet - since : quiet), idleNew = firing_ ? 0 : idleOld;
        for (let b = 0; b < 4; b++) {
          const slot = b >= 2, br_ = b & 1;
          const pts = [];
          for (let i = 0; i < WN; i++) {
            const a = Math.pow(i / (WN - 1), 1.25) * WLIFE, te = t - a, old = a > since + 0.01 ? 1 : 0;
            const q = pose(mod(te, DUR));
            const m = xform(q.P, slot ? [0.09, boreY(br_), MUZZLE_Z + 0.13] : [0, boreY(br_), MUZZLE_Z]), fwd = xdir(q.P, slot ? [0.9, 0.1, -0.3] : [0, 0, -1]);
            const out = 0.02 + (0.3 * (1 - Math.exp(-3 * a))) / 3;
            const A = (0.008 + 0.06 * a + 0.022 * a * a) * (b ? 1.6 : 1.0), ph = b * 4.1, lift = b ? 0.17 : 0.28;
            const T = 0.035 * Math.min(a, 1.4);
            const push_ = old * flung * 1.4;
            const T2 = 0.022 * Math.min(a, 1.6);
            pts.push({
              old,
              p: [
                m[0] + fwd[0] * (out + push_) + (0.14 * a * a) / (a + 0.5) + A * (Math.sin(te * w1 + a * 2.2 + ph) + 0.45 * Math.sin(te * w3 - a * 3.1 + ph * 2)) + T * Math.sin(te * w4 + a * 7.0 + ph) + T2 * Math.sin(te * w6 + a * 13.0 + ph * 2),
                m[1] + fwd[1] * (out + push_) + lift * a + 0.09 * a * a + 0.3 * A * Math.sin(te * w3 + ph) + T * 0.8 * Math.sin(te * w5 - a * 5.0) + T2 * 0.8 * Math.sin(te * w4 - a * 11.0 + ph),
                m[2] + fwd[2] * (out + push_) + A * Math.cos(te * w2 + a * 1.7 + ph) + T * Math.cos(te * w4 - a * 6.0 + ph) + T2 * Math.cos(te * w5 + a * 12.0),
              ],
              r: (1.15 * (0.024 + 0.13 * a + 0.045 * a * a) + 0.1 * Math.max(0, a - 0.4)) * (slot ? 0.7 : 1) * (1 + 0.35 * smoothstep(0.1, 0.6, a) * Math.sin(te * w5 + ph * 3)) * (1 + 1.5 * old * flung),
              al: 0.7 * Math.min(smokeAt(te), 1.15 * smokeAt(t) + 0.02) * (1 - (old ? idleOld : idleNew) * smoothstep(0.02, 0.36, a)) * smoothstep(0, 0.03, a) * (1 - smoothstep(0.16, 0.86, a / WLIFE)) * (slot ? 0.45 * (1 - smoothstep(0.12, 0.5, a / WLIFE)) : br_ ? 0.9 : 1.05) * (1 - 0.75 * smoothstep(0.05, 0.35, a) * (0.5 - 0.5 * Math.sin(te * w5 + ph) * Math.sin(te * w6 + 0.7))) * (1 - old * gone),
            });
          }
          for (let i = WN - 1; i >= 0; i--) {
            const c = pts[i], q0 = pts[Math.max(i - 1, 0)], q1 = pts[Math.min(i + 1, WN - 1)];
            const p0 = q0.old === c.old ? q0.p : c.p, p1 = q1.old === c.old ? q1.p : c.p;
            const step = v3.len(v3.sub(p1, p0)) * 0.5;
            const rr = Math.min(Math.max(c.r, step * 0.85), c.r * 2.5 + 0.02);
            const al = c.al * clamp(step / (0.5 * rr), 0.08, 1) * Math.sqrt(c.r / rr);
            if (al < 0.003) continue;
            wispData.set([c.p[0], c.p[1], c.p[2], rr, al, b], n * 6);
            n++;
          }
        }
        return n;
      };

      const contactData = new Float32Array(1200 * 8);
      const contactVAO = mkVAO(contactData, 8, [[0, 4, 0], [1, 4, 4]], null, 1);
      const contactProg = ctx.program(CONTACT_FS, { vs: CONTACT_VS, name: 'autocannon/contact' });
      const flashData = new Float32Array(64 * 12);
      const flashVAO = mkVAO(flashData, 12, [[0, 4, 0], [1, 4, 4], [2, 4, 8]], null, 1);
      const flashProg = ctx.program(FLASH_FS, { vs: FLASH_VS, name: 'autocannon/glint' });
      const muzData = new Float32Array(8 * 20);
      const muzVAO = mkVAO(muzData, 20, [[0, 4, 0], [1, 4, 4], [2, 4, 8], [3, 4, 12], [4, 4, 16]], null, 1);
      const muzProg = ctx.program(MUZ_FS, { vs: MUZ_VS, name: 'autocannon/muzzle' });
      const hazeProg = ctx.program(HAZE_FS, { name: 'autocannon/haze' });
      const segs = ctx.segments(16384);

      const sparkSets = [];
      const sparkRnd = FX.rng(2719), longRnd = FX.rng(6271);
      for (const s of SHOTS) {
        rndFor(s);
        const steel = s.kind === 'steel';
        const n = steel ? 260 : Math.floor(rnd() * 4);
        const list = [];
        const skew = [(rnd() - 0.5) * 1.4, (rnd() - 0.3) * 1.0];
        const jets = Array.from({ length: 5 }, (_, j) => {
          const a = (j < 3 ? -Math.PI * 0.5 + (rnd() - 0.5) * 3.6 : rnd() * TAU);
          return { a, w: 0.3 + rnd() * rnd(), spread: 0.12 + rnd() * 0.5, speed: 0.45 + rnd() * 0.9 };
        });
        const total = jets.reduce((t, j) => t + j.w, 0);
        for (let i = 0; i < n; i++) {
          let d;
          const ember = steel && i % 9 === 1;
          if (steel) {
            let pick = rnd() * total, jet = jets[0];
            for (const j of jets) { jet = j; pick -= j.w; if (pick <= 0) break; }
            const stray = rnd() < 0.22;
            const a = stray ? rnd() * TAU : jet.a + (rnd() - 0.5 + (rnd() - 0.5) * rnd() * 3) * jet.spread;
            d = v3.norm([Math.cos(a), Math.sin(a) * (Math.sin(a) > 0 ? 0.6 : 1.0) - 0.22, 0.05 + rnd() * rnd() * 1.4]);
            d = v3.scale(d, ember ? 0.8 + Math.pow(rnd(), 1.5) * 4.5 : (stray ? 1 : jet.speed) * (1.2 + Math.pow(rnd(), 2.5) * 28));
          } else {
            d = v3.scale(v3.norm([skew[0] + (rnd() - 0.5) * 1.6, skew[1] + 0.4 + (rnd() - 0.5) * 1.5, 0.4 + rnd()]), 2 + Math.pow(rnd(), 2) * 9);
          }
          list.push({ v: d, life: !steel ? 0.06 + rnd() * rnd() * 0.18 : ember ? 0.25 + Math.pow(rnd(), 1.6) * 0.6 : 0.06 + Math.pow(rnd(), 2.0) * 0.36, k: ember ? 1.0 + rnd() * 1.5 : 2.2 + rnd() * 4.5, w: !steel ? 0.0024 + Math.pow(rnd(), 3) * 0.0058 : ember ? 0.009 + rnd() * 0.008 : 0.007 + Math.pow(rnd(), 3) * 0.015, b: 0.7 + 2.6 * Math.pow(rnd(), 2.0),
            dt: steel ? Math.pow(rnd(), 1.3) * 0.06 : 0, o: steel ? [(rnd() - 0.5) * 0.24, (rnd() - 0.5) * 0.2, 0.01] : [0, 0, 0] });
        }
        if (steel) {
          const R = sparkRnd;
          const fans = [-0.45 + (R() - 0.5) * 0.7, Math.PI + 0.45 + (R() - 0.5) * 0.7, -1.57 + (R() - 0.5) * 0.9]
            .map((a) => ({ a: a + (R() - 0.5) * 1.1, speed: 0.45 + R() * 0.95, w: 0.06 + Math.pow(R(), 3) * 2.2 }));
          fans.push({ a: 0.7 + R() * 1.8, speed: 0.5 + R() * 0.7, w: 0.15 + R() * 0.55 });
          const wsum = fans.reduce((t, f) => t + f.w, 0);
          list.length = 0;
          for (let i = 0; i < 200; i++) {
            let pick = R() * wsum, fan = fans[0];
            for (const f of fans) { fan = f; pick -= f.w; if (pick <= 0) break; }
            const slow = i % 5 === 1, skate = i % 19 === 4;
            const a = i % 13 === 0 ? R() * TAU : fan.a + (R() - 0.5 + (R() - 0.5) * R()) * (skate ? 0.5 : 0.3 + R() * 1.5);
            const sp = slow ? 1.2 + R() * 3.6 : skate ? 10 + R() * 9 : fan.speed * (2.6 + Math.pow(R(), 1.8) * 12.5);
            const d = v3.scale(v3.norm([Math.cos(a), Math.sin(a) - (slow ? 0.35 : 0.16), 0.04 + (i & 1 ? 0.5 + R() * 1.6 : R() * R() * 1.1)]), sp);
            list.push({ v: d, life: slow ? 0.45 + R() * 0.5 : skate ? 0.16 + R() * 0.28 : 0.05 + Math.pow(R(), 2.0) * 0.34,
              k: slow ? 0.5 + R() * 0.7 : skate ? 1.0 + R() * 1.3 : 1.6 + R() * 3,
              w: slow ? 0.007 + R() * 0.007 : skate ? 0.008 + R() * 0.007 : 0.005 + Math.pow(R(), 3) * 0.012,
              b: slow ? 1.2 + R() : skate ? 2.0 + R() * 1.8 : 0.7 + 4.3 * Math.pow(R(), 3),
              dt: Math.pow(R(), 1.3) * 0.06, o: [(R() - 0.5) * 0.42, (R() - 0.62) * 0.3, 0.01] });
          }
          const L = longRnd;
          for (let i = 0; i < 26; i++) {
            const side = L() < 0.5 ? -1 : 1;
            const a = i % 6 === 0 ? L() * Math.PI : -Math.PI / 2 + side * (0.2 + Math.pow(L(), 0.8) * 1.3);
            const d = v3.scale(v3.norm([Math.cos(a), Math.sin(a), 0.03 + L() * L() * 0.35]), 7 + Math.pow(L(), 1.5) * 15);
            list.push({ v: d, life: 0.13 + L() * 0.3, k: 1.0 + L() * 1.6, w: 0.006 + L() * 0.008, b: 1.6 + Math.pow(L(), 2) * 3.4,
              dt: L() * 0.03, o: [(L() - 0.5) * 0.2, (L() - 0.5) * 0.14, 0.012], per: 0.008 + Math.pow(L(), 2.2) * 0.022 });
          }
        }
        const globs = [];
        if (steel) {
          for (let i = 0; i < 3; i++) {
            const sp = 1.5 + rnd() * 2.5;
            const d = v3.norm([(rnd() - 0.5) * 2.2, rnd() * 1.1 - 0.35, 0.35 + rnd() * 0.9]);
            globs.push({ v: v3.scale(d, sp), life: 0.2 + rnd() * 0.2, k: 0.5 + rnd() * 0.6, w: 0.005 + rnd() * 0.005, b: 0.6 + rnd() * 0.6 });
          }
        }
        sparkSets.push({ s, list, globs, floor: groundAt(s.hit[0], s.hit[2] + 0.8) });
        if (steel ? s.i % 3 === 1 : s.i % 6 === 3) {
          const side = rnd() < 0.5 ? -1 : 1, el = steel ? 0.12 + rnd() * 0.4 : 0.05 + rnd() * 0.25;
          const h_ = v3.norm([side * (0.45 + rnd() * 0.8), 0, 0.2 + rnd() * 0.7]);
          const d = v3.norm([h_[0], Math.tan(el) * 0.8, h_[2]]);
          sparkSets[sparkSets.length - 1].rico = { v: v3.scale(d, 24 + rnd() * 18), life: 0.3 + rnd() * 0.22, ph: rnd() * TAU };
        }
      }
      rndFor(null);

      const sparkPos = (p0, v, k, g, a, floor) => {
        const e = (1 - Math.exp(-k * a)) / k;
        const y = p0[1] + v[1] * e - (g / k) * (a - e);
        return [p0[0] + v[0] * e, y < floor ? floor + (floor - y) * 0.28 : y, p0[2] + v[2] * e];
      };
      const landAt = (y0, vy, k, floor, life) => {
        const y = (a) => { const e = (1 - Math.exp(-k * a)) / k; return y0 + vy * e - (9.8 / k) * (a - e); };
        if (y(life) >= floor) return Infinity;
        let lo = 0, hi = life;
        for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (y(m) < floor) hi = m; else lo = m; }
        return hi;
      };
      const sparkAt = (p0, p, floor, a) => {
        if (!(a > p.th)) return sparkPos(p0, p.v, p.k, 9.8, a, -1e9);
        const e = Math.exp(-p.k * p.th), vy = p.v[1] * e - (9.8 / p.k) * (1 - e);
        const P = sparkPos(p0, p.v, p.k, 9.8, p.th, -1e9);
        const q = sparkPos([P[0], floor, P[2]], [p.v[0] * e * 0.35, Math.min(1.2, -0.25 * vy), p.v[2] * e * 0.35], p.k, 9.8, a - p.th, -1e9);
        return [q[0], Math.max(floor, q[1]), q[2]];
      };
      for (const set of sparkSets) {
        for (const p of set.list) p.th = landAt(set.s.hit[1] + p.o[1], p.v[1], p.k, set.floor, p.life);
        for (const p of set.globs) p.th = landAt(set.s.hit[1], p.v[1], p.k, set.floor + p.w, p.life);
      }

      const M = [null, null, null, null, null, null, null, null, null, null, null];
      const parts = new Float32Array(11 * 16);
      const heatOf = (t) => {
        let h = 0;
        for (const s of SHOTS) h += Math.exp(-age(t, s.t) / 3.2) * smoothstep(0, 0.25, age(t, s.t) + 0.06);
        return 1 - Math.exp(-h * 0.11);
      };
      const burstEnv = (t) => {
        let e = 0;
        for (const b of BURSTS) {
          const a = age(t, b.t0);
          const len = b.t1 - b.t0;
          if (a < len + 0.3) e = Math.max(e, a > len ? Math.exp(-(a - len) * 25) : 1);
        }
        return e;
      };
      const flashShape = (a) => (a < 0.02 ? 1 : a < 0.048 ? 0.62 : a < FLASH_T ? 0.26 * (1 - (a - 0.048) / (FLASH_T - 0.048)) : 0);
      const flashK = (t) => {
        let k = 0;
        for (const s of SHOTS) k = Math.max(k, flashShape(age(t, s.t)));
        return k;
      };

      const rockU = { uMark: new Float32Array(NMARK * 4), uMarkA: new Float32Array(NMARK * 4), uNMark: 0 };
      const hitsU = new Float32Array(48 * 4), hitsB = new Float32Array(48 * 4);
      const OLD_HITS = [];
      for (let k = 0; k < 3; k++) OLD_HITS.push({ lu: (0.2 + rnd() * 0.4) * PLATES[k].w, lv: (0.15 + rnd() * 0.35) * PLATES[k].h, k, size: 0.6 + rnd() * 0.3, turn: rnd() * TAU });
      const rockMarked = rockShots.map((s) => ({ s, pos: s.hit, r: 0.39 + s.seed * 0.14 }));
      return {
        reset() { world.reset(); },
        step() {},
        motion: (t) => (SHOTS.some((s) => age(mod(t, DUR), s.t) < 0.55) ? { shutter: 0.55, samples: 32 } : { shutter: 0.55 }),
        camera(t) {
          t = mod(t, DUR);
          const w = smoothstep(4.2, 5.9, t) * (1 - smoothstep(8.3, 10.6, t));
          const drift = Math.sin((t / DUR) * TAU), drift2 = Math.cos((t / DUR) * TAU);
          const mix3 = (a, b) => [0, 1, 2].map((i) => lerp(a[i], b[i], w));
          const eye = mix3([5.6, 1.55, 1.5], [6.9, 2.1, 2.55]);
          const target = mix3([-3.6, 0.98, -6.3], [-3.42, 1.55, -8.74]);
          eye[0] += drift * 0.14; eye[1] += drift2 * 0.04; eye[2] += drift2 * 0.1;
          const across = v3.norm(v3.cross(v3.sub(target, eye), [0, 1, 0]));
          eye[0] += across[0] * drift * 0.32; eye[2] += across[2] * drift * 0.32;
          let jv = 0, jh = 0, roll = 0;
          SHOTS.forEach((s, i) => {
            const a = age(t, s.t);
            if (a > 0.4) return;
            const h = (n) => { const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
            const ring = (0.6 + 0.8 * h(1)) * Math.exp(-a * 14) * Math.sin(a * TAU * (18 + 4 * h(2))), dir = (h(3) - 0.5) * 1.4;
            jv += ring * Math.cos(dir); jh += ring * Math.sin(dir); roll += ring * (h(4) > 0.5 ? 1 : -1);
          });
          const fw = v3.norm(v3.sub(target, eye)), right = v3.norm(v3.cross(fw, [0, 1, 0]));
          const aim_ = v3.add(target, v3.add([0, jv * 0.022, 0], v3.scale(right, jh * 0.022)));
          return { eye: [eye[0], eye[1] + jv * 0.0035, eye[2]], target: aim_, fov: lerp(45, 47.5, w), up: v3.norm(v3.add([0, 1, 0], v3.scale(right, roll * 0.0022))) };
        },
        render(f) {
          const t = mod(f.time, DUR);
          const cam = f.camera;
          const q = pose(t);
          M[0] = Tm(0, 0, 0); M[1] = q.Y; M[2] = q.P; M[3] = q.B0; M[4] = q.B1;
          for (let k = 0; k < 3; k++) M[5 + k] = plateSwing(t, k);
          {
            let back = 0;
            for (const s of SHOTS) { const a = age(t, s.t); if (a < 0.09) back = Math.max(back, smoothstep(0.0, 0.018, a) * (1 - smoothstep(0.035, 0.085, a))); }
            M[8] = mul(q.P, Tm(0, 0, 0.1 * back));
          }
          {
            const L = [0, 0.67, 0.49], U0 = [0, 1.105, 0.553];
            const U = xform(q.C, U0);
            const d = Math.atan2(U[2] - L[2], U[1] - L[1]) - Math.atan2(U0[2] - L[2], U0[1] - L[1]);
            M[9] = mul(q.Y, mul(Tm(0, L[1], L[2]), mul(RX(d), Tm(0, -L[1], -L[2]))));
            M[10] = mul(q.Y, mul(Tm(0, U[1], U[2]), mul(RX(d), Tm(0, -U0[1], -U0[2]))));
          }
          M.forEach((m, i) => parts.set(m, i * 16));
          const heat = heatOf(t);

          const ex = 1.25 / world.look.exposure;
          const env = burstEnv(t), fk = flashK(t);
          const mz = v3.scale(v3.add(muzzleOf(q, 0), muzzleOf(q, 1)), 0.5);
          const dRef = f.capture ? 7.1 : 9;
          const near = (p) => Math.max(0.02, Math.min(1, Math.hypot(cam.eye[0] - p[0], cam.eye[1] - p[1], cam.eye[2] - p[2]) / dRef));
          const nearK = near(mz) ** 2;
          const mzL = v3.add(mz, xdir(q.P, [0, 0.2, -0.3]));
          const impR = [0, 0, 0, 0], impS = [0, 0, 0, 0];
          for (const s of SHOTS) {
            const a = age(t, s.th);
            if (a > 0.2) continue;
            const steel = s.kind === 'steel';
            const w = steel ? 2.1 * Math.exp(-a * 22) : 0.16 * Math.exp(-a * 40);
            const I = steel ? impS : impR, o = steel ? v3.add(s.hit, [0, -0.5, 0.4]) : v3.add(s.hit, v3.scale(s.nrm, 0.15));
            I[0] += o[0] * w; I[1] += o[1] * w; I[2] += o[2] * w; I[3] += w;
          }
          const impL = (I, radius) => {
            const k = Math.min(I[3], 3.6) * ex;
            return { pos: I[3] > 0 ? [I[0] / I[3], I[1] / I[3], I[2] / I[3]] : [-3, 2, -20], color: [k * 3.0, k * 1.65, k * 0.6], radius };
          };
          const ml = ex * (env * 2.4 + fk * 7.5 * nearK);
          world.lights = [
            { pos: mzL, color: [ml * 1.0, ml * 0.5, ml * 0.16], radius: 0.45, shadow: 2 },
            impL(impR, 0.1),
            { ...impL(impS, 0.3), shadow: 1, shadowFar: 30 },
          ];
          let press = 0;
          for (const b of BURSTS) {
            const a = age(t, b.t0), len = b.t1 - b.t0;
            if (a < len) press = Math.max(press, 1 - Math.exp(-a / 0.06));
            else if (a < len + 1.2) press = Math.max(press, Math.exp(-(a - len) / 0.2) * (0.75 + 0.25 * Math.cos((a - len) * TAU * 5)));
          }
          const fx_ = xdir(q.Y, [0, 0, -1]);
          if (world.veg) world.veg.patches = press < 0.02 ? [] : [0, 2, 4.5].map((d, i) => ({ pos: [mz[0] + fx_[0] * d, mz[2] + fx_[2] * d], radius: 2.5, flatten: 0.32 * press, dir: [fx_[0], fx_[2]], seed: 3 + i }));
          const blast = { uBlast: [mz[0], mz[2], fx_[0], fx_[2]], uPress: press };

          let nh = 0;
          const plateHit = (lu, lv, k, fresh, size, turn, weight, vis) => {
            if (nh >= 48 || vis <= 0.001) return;
            hitsU.set([PLATES[k].c[0] + lu, PLATES[k].c[1] + lv, k, fresh], nh * 4);
            hitsB.set([size, turn, weight, vis], nh * 4);
            nh++;
          };
          for (const h of OLD_HITS) plateHit(h.lu, h.lv, h.k, 0, h.size, h.turn, 0.45, 1);
          for (const s of plateShots) {
            const a = age(t, s.th);
            plateHit(s.target.lu, s.target.lv, s.target.plate, Math.exp(-a / 3.5), s.splat[0], s.splat[1], s.splat[2], 0.15 + 0.85 * Math.exp(-a / 8));
          }
          let nm = 0;
          const addMark = (pos, r, fresh, hot, seed, vis) => {
            if (nm >= NMARK || vis <= 0.001) return;
            rockU.uMark.set([pos[0], pos[1], pos[2], r], nm * 4);
            rockU.uMarkA.set([fresh, hot, seed, vis], nm * 4);
            nm++;
          };
          for (const m of OLD_MARKS) addMark(m.pos, m.r, 0.05, 0, m.seed, 0.6);
          for (const m of rockMarked) {
            const a = age(t, m.s.th);
            addMark(m.pos, m.r, 0.36 + 0.64 * Math.exp(-a / 4.0), a < 1.5 ? Math.exp(-a * 3.5) : 0, m.s.seed, 0.25 + 0.75 * (1 - smoothstep(4.0, 10.0, a)));
          }
          rockU.uNMark = nm;

          let nc = 0, ns = 0;
          const contact = (p, qq, half, r, k) => {
            if (ns >= 1200) return;
            const ax = rot(qq, [0, 0, 1]);
            contactData.set([p[0] - ax[0] * half, p[1] - ax[1] * half, p[2] - ax[2] * half, r, p[0] + ax[0] * half, p[1] + ax[1] * half, p[2] + ax[2] * half, k], ns++ * 8);
          };
          const putCase = (p0, qq, heatC, seed, ground = true, size = CASE_S * (0.9 + 0.2 * mod(seed * 9.7, 1))) => {
            const p = [p0[0], p0[1] - 0.031 * (1 - size), p0[2]];
            const spent = heatC !== -0.25;
            const dent = spent && mod(seed * 17.3, 1) < (heatC < -0.5 ? 0.32 : 0.14) ? 0.84 + 0.1 * mod(seed * 5.1, 1) : 1;
            const long_ = spent ? 0.93 + 0.11 * mod(seed * 23.7, 1) : 1;
            caseMesh.data.set([p[0], p[1], p[2], size, qq[0], qq[1], qq[2], qq[3], heatC, seed, dent, long_], nc++ * 12);
            if (ground) contact(p, qq, 0.072 * size, 0.031 * size, 0.45);
          };
          for (const s of SHOTS) {
            const a = age(t, s.t), r = casePose(s, a);
            putCase(r.p, r.q, Math.exp(-a * 1.2), s.seed, r.p[1] < floorAt(r.p[0], r.p[2]) + 0.12);
          }
          for (const c of OLD) putCase(c.p, c.q, -1, c.seed);
          let since = DUR;
          for (const s of SHOTS) since = Math.min(since, age(t, s.t));
          const beltK = Math.min(9, Math.floor(smoothstep(0, 0.04, since) * 10));
          const qb = beltQuat(q.P);
          for (let i = 0; i < 24 && (i + beltK / 10) * BELT_PITCH <= BELT.length; i++) {
            const [p] = BELT.at((i + beltK / 10) * BELT_PITCH);
            putCase(xform(q.P, [p[0], p[1], p[2] - 0.01]), qb, -0.25, 0.37, false, 1);
          }
          const counts = [0, 0, 0];
          const putChip = (gi, p, qq, size, pale, seed, sy, sz, ground = true) => {
            const m = chipMeshes[gi];
            if (counts[gi] < m.max) m.data.set([p[0], p[1], p[2], size * chipScale[gi], qq[0], qq[1], qq[2], qq[3], pale, seed, sy, sz], counts[gi]++ * 12);
            if (ground && size > 0.055) contact(p, qq, 0, size * sy * 0.62, 0.36);
          };
          for (const c of chips) {
            const a = age(t, c.t0);
            const l = c.path[c.path.length - 1];
            const bed_ = c.tone >= 2, dust = smoothstep(0.45, 1.5, a);
            const rest = bed_ ? c.tone + 16 : c.tone > 0 ? 0.12 : c.tone, tone = bed_ ? c.tone + 2 * Math.round(dust * 8) : lerp(c.tone, rest, dust);
            putChip(c.gi, l, [l[3], l[4], l[5], l[6]], c.size, rest, c.seed, c.sy, c.sz);
            if (a >= 3.1) continue;
            const r = sample(c.path, a), was = sample(c.path, Math.max(0, a - 1 / 60)).p;
            const vel = [(r.p[0] - was[0]) * 60, (r.p[1] - was[1]) * 60, (r.p[2] - was[2]) * 60];
            const sp = v3.len(vel), st = 1 + Math.min(0.4, Math.max(0, sp - 3.5) * 0.09);
            if (st < 1.08 || f.samples > 1) { putChip(c.gi, r.p, r.q, c.size, tone, c.seed, c.sy, c.sz, a < 1.2); continue; }
            const d = v3.scale(vel, 1 / sp);
            const qq = d[0] < -0.999 ? [0, 1, 0, 0] : qnorm([0, -d[2], d[1], 1 + d[0]]);
            putChip(c.gi, r.p, qq, c.size * st, tone, c.seed, c.sy / st, c.sz / st, a < 1.2);
          }
          for (const g of grit) {
            const a = age(t, g.t0);
            if (a >= g.life) continue;
            const k = 1.6, decay = Math.exp(-k * a), e = (1 - decay) / k;
            const pos = [g.p[0] + g.v[0] * e, g.p[1] + g.v[1] * e - (9.8 / k) * (a - e), g.p[2] + g.v[2] * e];
            if (pos[1] < talus(pos[0], pos[2])) continue;
            const vel = [g.v[0] * decay, g.v[1] * decay - 9.8 * e, g.v[2] * decay];
            const sp = v3.len(vel) || 1, st = f.samples > 1 ? 1 : 1 + Math.min(1.0, sp * 0.14);
            const d = v3.scale(vel, 1 / sp);
            const qq = d[0] < -0.999 ? [0, 1, 0, 0] : qnorm([0, -d[2], d[1], 1 + d[0]]);
            const size = g.size * (1 - smoothstep(0.7, 1, a / g.life));
            putChip(g.gi, pos, qq, size * st, g.tone ?? 1.1, g.seed, 1 / st, 1 / st);
          }

          for (const g of pebbles) {
            let px = g.p[0], pz = g.p[2], lift = 0, turn = 0;
            for (const m of g.moves) {
              const u = (t - m.t0) / m.T;
              if (u <= 0) continue;
              const slide = 1 - Math.pow(1 - Math.min(1, u / 1.4), 2);
              px += m.dx * slide; pz += m.dz * slide;
              if (u < 1) { lift = 4 * m.h * u * (1 - u); turn = m.turn * Math.sin(u * Math.PI); }
              else if (u < 1.45) { const v_ = (u - 1) / 0.45; lift = 0.8 * m.h * v_ * (1 - v_); }
            }
            const qq = turn ? qnorm(qmul(qaxis(g.ax, turn), g.q)) : g.q;
            putChip(g.gi, [px, g.p[1] + lift, pz], qq, g.size, g.tone ?? 0.6, g.seed, g.sy, g.sz, false);
            contact([px, g.p[1], pz], qq, 0, g.size * 0.75, 0.55);
          }

          const lit = () => ({ ...f.cameraUniforms(), ...world.uniforms(), uPart: parts, uHeat: heat, uTime: t, uFlashP: mz, uFlashK: (fk * 1.35 + env * 0.16) * ex * nearK });
          const belt = beltVAOs[beltK];
          out.shadow = (w) => {
            const u = { uViewProj: w.shadow.vp, uPart: parts };
            G.use(setDepth, u);
            gl.bindVertexArray(setVAO.vao);
            gl.drawArrays(gl.TRIANGLES, 0, nSet);
            for (const b of [belt, chuteVAO]) { gl.bindVertexArray(b.vao); gl.drawArrays(gl.TRIANGLES, 0, b.n); }
            G.use(rockDepth, u);
            gl.bindVertexArray(faceVAO.vao);
            gl.drawElements(gl.TRIANGLES, face.idx.length, gl.UNSIGNED_INT, 0);
            gl.bindVertexArray(null);
            caseMesh.drawShadow(w.shadow, pieceDepth, {}, nc);
            chipMeshes.forEach((m, k) => m.drawShadow(w.shadow, pieceDepth, {}, counts[k]));
            G.use(sageDepth, { uViewProj: w.shadow.vp, uTime: t, ...blast });
            drawSage();
          };
          out.draw = () => {
            G.bind(f.scene);
            G.setState({ depthTest: true, depthWrite: true });
            const laying = BURSTS.some((b) => { const a = age(t, b.t0 - 0.9); return a < 0.9; });
            const led = env > 0.1 ? [1.6, 0.12, 0.04] : laying ? (mod(t * 6, 1) < 0.6 ? [1.5, 0.75, 0.05] : [0.16, 0.08, 0.01]) : mod(t * 1.5, 1) < 0.5 ? [0.08, 1.1, 0.35] : [0.01, 0.12, 0.04];
            G.use(setProg, { ...lit(), uHits: hitsU, uHitsB: hitsB, uNHits: nh, uLed: led });
            gl.bindVertexArray(setVAO.vao);
            gl.drawArrays(gl.TRIANGLES, 0, nSet);
            for (const b of [belt, chuteVAO]) { gl.bindVertexArray(b.vao); gl.drawArrays(gl.TRIANGLES, 0, b.n); }
            G.use(rockProg, { ...lit(), ...rockU });
            gl.bindVertexArray(faceVAO.vao);
            gl.drawElements(gl.TRIANGLES, face.idx.length, gl.UNSIGNED_INT, 0);
            gl.bindVertexArray(null);
            G.setState({ depthTest: true, depthWrite: true, cull: false });
            G.use(sageProg, { ...lit(), ...blast });
            drawSage();
            G.setState({});
          };
          world.render(f);
          caseMesh.draw(f, caseProg, lit(), nc);
          chipMeshes.forEach((m, k) => m.draw(f, chipProg, lit(), counts[k]));
          if (ns) {
            gl.bindBuffer(gl.ARRAY_BUFFER, contactVAO.vbo);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, contactData, 0, ns * 8);
            G.bind(f.hdr);
            G.setState({ blend: 'premult' });
            G.use(contactProg, { ...cam.uniforms(f.width, f.height), uSceneDepth: f.depth, uRight: cam.right, uUpCam: cam.upVec });
            gl.bindVertexArray(contactVAO.vao);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, ns);
            gl.bindVertexArray(null);
            G.setState({});
          }

          const eye = cam.eye, right = cam.right, up = cam.upVec;
          const live = [];
          for (const p of puffs) {
            let a = age(t, p.t0), pos, r, alpha;
            if (p.loop) {
              const u = a / DUR;
              pos = [p.p0[0] + p.v[0] * (u - 0.5), p.p0[1] + Math.sin(u * TAU) * 0.15, p.p0[2]];
              r = p.r1 * (0.8 + 0.4 * u);
              alpha = p.a * Math.sin(u * Math.PI) ** 2;
              live.push({ pos, r, alpha, col: p.col, seed: p.seed, a: u * 2 + 1, lit: 0.3, axis: null, stretch: 1, wisp: p.lane ? 2.9 : 0.9 });
              continue;
            }
            if (a >= p.life) continue;
            const e = (1 - Math.exp(-p.drag * a)) / p.drag;
            const wig = p.curl * Math.min(a, 1.5);
            r = lerp(p.r0, p.r1, 1 - Math.exp(-a * p.grow * 1.6)) + a * 0.035;
            pos = [
              p.p0[0] + p.v[0] * e + p.wind * a * a / (a + 0.6) + wig * Math.sin(a * 3.1 + p.t0 * 9.0),
              p.p0[1] + p.v[1] * e + p.rise * a - p.fall * (a - (1 - Math.exp(-2 * a)) / 2) + wig * 0.4 * Math.sin(a * 4.3 + p.t0 * 7.0),
              p.p0[2] + p.v[2] * e + wig * Math.cos(a * 2.7 + p.t0 * 11.0),
            ];
            if (pos[1] < 2.2) pos[1] = Math.max(pos[1], floorAt(pos[0], pos[2]) + r * 0.35);
            alpha = p.a * smoothstep(0, p.fin || 0.04, a) * (1 - smoothstep(p.life * 0.3, p.life, a));
            const st = p.axis ? (p.hold ? p.stretch : lerp(p.stretch, 1.15, smoothstep(0, 1.3, a))) : 1;
            let col = p.col;
            if (p.hit) {
              const sd = world.look.sunDir;
              const k = (0.45 + 0.8 * sat(0.5 + ((pos[0] - p.hit[0]) * sd[0] + (pos[1] - p.hit[1]) * sd[1] + (pos[2] - p.hit[2]) * sd[2]) / 0.85))
                * (0.62 + 0.5 * sat(0.5 + (pos[1] - p.hit[1]) / 0.7));
              col = [col[0] * k, col[1] * k, col[2] * k];
            }
            live.push({ pos, r, alpha, col, seed: p.seed, a, lit: p.hit ? p.lit + 2 : p.grp ? p.lit + 4 : p.lit, grp: p.grp, axis: p.axis, stretch: p.flat ? -st : st, wisp: p.dust ? p.wisp + 4 : p.rough ? p.wisp + 2 : p.wisp });
          }
          for (const grp of [1, 2]) {
            const g = live.filter((l) => l.grp === grp), c = [0, 0, 0], sd = world.look.sunDir;
            let w = 0;
            for (const l of g) { w += l.alpha; for (let j = 0; j < 3; j++) c[j] += l.pos[j] * l.alpha; }
            if (w <= 0) continue;
            for (const l of g) {
              const dx = l.pos[0] - c[0] / w, dy = l.pos[1] - c[1] / w, dz = l.pos[2] - c[2] / w;
              const k = (0.68 + 0.5 * sat(0.5 + (dx * sd[0] + dy * sd[1] + dz * sd[2]) / 1.8)) * (0.86 + 0.22 * sat(0.5 + dy / 0.9));
              l.col = [l.col[0] * k, l.col[1] * k, l.col[2] * k];
            }
          }
          for (const l of live) l.d = (l.pos[0] - eye[0]) * cam.forward[0] + (l.pos[1] - eye[1]) * cam.forward[1] + (l.pos[2] - eye[2]) * cam.forward[2];
          live.sort((a, b) => b.d - a.d);
          let np = 0;
          for (const l of live) {
            if (np >= MAXP || l.alpha < 0.01 || l.d < 0.2) continue;
            const ax = l.axis || [0, 0, 0];
            puffData.set([l.pos[0], l.pos[1], l.pos[2], l.r, l.col[0], l.col[1], l.col[2], l.alpha, l.seed, l.a, l.lit, l.stretch, ax[0], ax[1], ax[2], l.wisp, floorAt(l.pos[0], l.pos[2]), 0, 0, 0], np++ * 20);
          }
          const half = f.capture ? 1 : 0.5;
          const w2 = Math.max(2, Math.ceil(f.width * half)), h2 = Math.max(2, Math.ceil(f.height * half));
          if (!puffT || puffT.w !== w2 || puffT.h !== h2) {
            if (puffT) G.destroyTarget(puffT);
            puffT = G.target(w2, h2, ['rgba16f']);
          }
          const target = f.transparent();
          G.clear(puffT, [0, 0, 0, 0]);
          if (np) {
            const lp = new Float32Array(12), lc = new Float32Array(12);
            world.lights.slice(0, 3).forEach((l, i) => { const g = i ? 0.6 : 0.45; lp.set([l.pos[0], l.pos[1], l.pos[2], 0.6], i * 4); lc.set([l.color[0] * g, l.color[1] * g, l.color[2] * g, 1], i * 4); });
            const gm = ex * (env * 1.5 + fk * 4.5);
            lc.set([gm, gm * 0.5, gm * 0.16, 1], 0);
            gl.bindBuffer(gl.ARRAY_BUFFER, puffVAO.vbo);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, puffData, 0, np * 20);
            G.bind(puffT);
            G.setState({ blend: 'premult' });
            const wu = world.uniforms();
            G.use(puffProg, { uShadowMap: wu.uShadowMap, uShadowVP: wu.uShadowVP, uShadowInfo: wu.uShadowInfo, uPuffJit: f.samples > 1 ? (FX.sampleIndex(f.sample, f.samples, 5) + 0.5) / f.samples : 0.5, ...cam.uniforms(w2, h2), uSceneDepth: f.depth, uNoise: ctx.noise.noise, uCurl: ctx.noise.curl, uPxScale: (cam.pixelScale * h2) / f.height, uSunDir: world.look.sunDir, uSunCol: world.look.sun, uAmbSky: world.look.ambSky, uAmbGround: v3.scale(world.look.ambGround, 0.9), uLPos: lp, uLCol: lc, uClock: t });
            gl.bindVertexArray(puffVAO.vao);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, np);
            gl.bindVertexArray(null);
            G.setState({});
            f.overlay(compProg, { uSrc: puffT.colors[0], uHalf: [w2, h2] }, 'premult');
          }

          const nw = buildWisps(t);
          gl.bindBuffer(gl.ARRAY_BUFFER, wispVAO.vbo);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, wispData);
          G.bind(target);
          G.setState({ blend: 'premult' });
          G.use(wispProg, { ...cam.uniforms(f.width, f.height), uSceneDepth: f.depth, uPuffNoise: puffNoise, uSunDir: world.look.sunDir, uSunCol: world.look.sun, uAmbSky: v3.scale(world.look.ambSky, 1.6), uFlashPos: mzL, uFlashCol: world.lights[0].color, uRight: right, uUp: up, uT: t });
          gl.bindVertexArray(wispVAO.vao);
          if (nw) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nw);
          gl.bindVertexArray(null);
          G.setState({});

          segs.clear();
          const at3 = (o, d, k) => [o[0] + d[0] * k, o[1] + d[1] * k, o[2] + d[2] * k];
          const open = f.samples > 1 ? ((f.time - f.frameTime) * f.samples) / (f.sample + 0.5) : 1 / 120;
          const slice = f.samples > 1 ? open / f.samples : open;
          const us = f.samples > 1 ? (f.sample + 0.5) / f.samples : 0.75;
          const ramp = f.samples > 1 ? 0.3 + 2.1 * us * us : 1, wr = f.samples > 1 ? 0.6 + 0.5 * us : 1;
          const tracerCol = (w) => { const h = w * w * w * w; return [(0.2 + 1.4 * w * w + 7.6 * h) * ex, (0.01 + 0.08 * w * w + 1.05 * h) * ex, (0.001 + 0.003 * w * w + 0.12 * h * h) * ex]; };
          const pxAt = (p) => Math.hypot(p[0] - cam.eye[0], p[1] - cam.eye[1], p[2] - cam.eye[2]) / cam.pixelScale;
          for (const s of SHOTS) {
            const a = age(t, s.t);
            if (s.tracer) {
              const len = Math.max(SHELL_V * slice, TAIL), gain = f.samples === 1 ? len / (len + SHELL_V * open) : Math.max(1, (SHELL_V * open) / len);
              const head = a * SHELL_V, h1 = Math.min(head, s.dist), t1 = Math.max(2.5, head - len);
              const spent = Math.exp(-Math.max(0, head - s.dist) * 1.8);
              if (h1 > t1 && spent > 0.03) {
                const K = 9;
                const sideV = v3.norm(v3.cross(s.dir, [0, 1, 0])), upV = v3.cross(sideV, s.dir);
                const along = (d) => {
                  const w = 0.011 * smoothstep(1.8, 4, d), ph = s.seed * 40;
                  const du = Math.sin(d * 2.3 + ph) * w, dv = Math.sin(d * 3.7 + ph * 1.7) * w * 0.7;
                  return at3(v3.add(s.muzzle, v3.add(v3.scale(sideV, du), v3.scale(upV, dv))), s.dir, d);
                };
                for (let i = 0; i < K; i++) {
                  const u0 = i / K, u1 = (i + 1) / K;
                  const q0 = clamp(head - len * (1 - u0), t1, h1), q1 = clamp(head - len * (1 - u1), t1, h1);
                  if (q1 - q0 < 1e-3) continue;
                  const c = tracerCol((u0 + u1) * 0.5), qm = (q0 + q1) * 0.5;
                  const sputter = (1 - 0.75 * (1 - u1 * u1) * (0.5 + 0.5 * Math.sin(qm * 9.1 + s.seed * 91) * Math.sin(qm * 3.3 + s.seed * 17))) * spent * smoothstep(2.3, 3.4, qm);
                  const a0 = along(q0), a1 = along(q1);
                  const gs = gain * sputter * ramp;
                  segs.push(a0, a1, wr * Math.max(0.0012 + 0.009 * Math.pow(u0, 3), 0.55 * pxAt(a0) * u0), wr * Math.max(0.0012 + 0.009 * Math.pow(u1, 3), 0.55 * pxAt(a1) * u1), [c[0] * gs, c[1] * gs, c[2] * gs], 3.0);
                }
                if (head < s.dist + 0.3) {
                  const g_ = gain * ramp * ex * spent * smoothstep(2.3, 3.1, head);
                  const hl = Math.max(0.2, SHELL_V * slice * 1.05), hk_ = Math.pow(0.2 / hl, 0.6);
                  const tip = along(h1), rt = wr * Math.max(0.024, 0.85 * pxAt(tip));
                  segs.push(along(Math.max(t1, h1 - hl)), tip, rt * 0.75, rt, [8.5 * g_ * hk_, 1.65 * g_ * hk_, 0.18 * g_ * hk_], 3.5);
                  if (head < s.dist) segs.push(tip, along(h1 + 0.16), rt * 0.85, rt * 0.2, [3.4 * g_ * hk_, 0.6 * g_ * hk_, 0.07 * g_ * hk_], 2.0);
                  segs.push(along(Math.max(t1, h1 - Math.max(0.2, hl * 0.8))), along(h1), 0.07, 0.11, [0.21 * g_, 0.042 * g_, 0.003 * g_], 0);
                }
              }
            }
            if (s.tracer && s.i % 2 === 0 && a < 0.45) {
              const headD = Math.min(a * SHELL_V, s.dist), NT = 28;
              const along = (d) => {
                const u = Math.max(0, a - d / SHELL_V), k = Math.min(u * 6, 1);
                const p_ = at3(s.muzzle, s.dir, d);
                const wob = k * (1 + 5 * u);
                return [p_[0] + (Math.sin(d * 1.9 + s.seed * 31) * 0.03 + Math.sin(d * 0.53 + s.seed * 7) * 0.06) * wob + 0.3 * u * u,
                  p_[1] + 0.22 * u + (Math.sin(d * 2.7 + s.seed * 17) * 0.022 + Math.sin(d * 0.81 + s.seed * 5) * 0.04) * wob, p_[2]];
              };
              for (let i = 0; i < NT; i++) {
                const d0 = lerp(2.4, headD, i / NT), d1 = lerp(2.4, headD, (i + 1) / NT);
                const u = a - (d0 + d1) / 2 / SHELL_V;
                if (d1 <= d0 || u < 0.003 || u > 0.34) continue;
                const broken = smoothstep(-0.25, 0.45, Math.sin(d0 * 1.7 + s.seed * 53) + 0.6 * Math.sin(d0 * 0.61 + s.seed * 11));
                const fade = (1 - u / 0.34) * (1 - u / 0.34) * smoothstep(0.02, 0.09, u) * ex * broken;
                const w = 0.02 + 0.16 * u;
                segs.push(along(d0), along(d1), w, w, [0.028 * fade, 0.025 * fade, 0.022 * fade], 0.0);
              }
            }
            if (a < 0.8 && f.samples === 1) {
              const p1 = casePose(s, a).p, p0 = casePose(s, Math.max(0, a - 1 / 60)).p;
              const sm = v3.len(v3.sub(p1, p0));
              if (sm > 0.018) { const k = smoothstep(0.018, 0.08, sm); segs.push(p0, p1, 0.015 * CASE_S, 0.024 * CASE_S, [0.1 * k, 0.064 * k, 0.026 * k], 1.0); }
            }
          }
          const cool = (u, k) => (u < 0.3
            ? [lerp(6.5, 3.8, u / 0.3) * k, lerp(3.8, 1.3, u / 0.3) * k, lerp(1.1, 0.14, u / 0.3) * k]
            : [lerp(3.8, 0.8, (u - 0.3) / 0.7) * k, lerp(1.3, 0.09, (u - 0.3) / 0.7) * k, lerp(0.14, 0.006, (u - 0.3) / 0.7) * k]);
          const streak = (s, p, age_, u, c, r, floor) => {
            const h_ = mod(p.w * 7919, 1), PERSIST = p.per || (s.kind === 'steel' ? 0.003 + 0.017 * h_ * h_ * h_ : 0.016);
            const a = age_ - (p.dt || 0);
            if (a <= 0) return;
            const from = p.o ? v3.add(s.hit, p.o) : s.hit;
            let prev = sparkAt(from, p, floor, a);
            const gut = 0.55 + 0.45 * Math.abs(Math.sin(a * (140 + 260 * mod(p.w * 977, 1)) + p.w * 4177));
            for (let i = 1; i <= 3; i++) {
              const ai = Math.max(0, a - (PERSIST * i) / 3);
              const q_ = sparkAt(from, p, floor, ai);
              const h = 1 - (i - 1) * 0.3;
              segs.push(q_, prev, r * (h - 0.3), r * h, cool(Math.min(1, u + 0.12 * (i - 1)), c * gut * (1 - 0.28 * (i - 1))), i === 1 ? 2.0 : 1.2);
              if (ai <= 0) break;
              prev = q_;
            }
          };
          for (const set of sparkSets) {
            const s = set.s;
            const a = age(t, s.th);
            if (a < 1.6) {
              for (const p of set.globs) {
                if (a >= p.life) continue;
                const u = a / p.life;
                streak(s, p, a, 0.3 + 0.7 * u, (1 - u * u * 0.8) * p.b * ex, p.w, set.floor + p.w);
              }
              for (const p of set.list) {
                if (a >= p.life) continue;
                const u = a / p.life;
                streak(s, p, a, u, (1 - u * u * 0.75) * p.b * ex, p.w, set.floor);
              }
            }
            if (set.rico) {
              const r = set.rico, L = 0.03;
              if (a < r.life + L) {
                const at = (u) => { const q_ = sparkPos(s.hit, r.v, 1.6, 9.8, u, -5), w = Math.min(u * 8, 1) * 0.009; return [q_[0], q_[1] + Math.sin(u * 97 + r.ph) * w, q_[2] + Math.cos(u * 97 + r.ph) * w * 0.6]; };
                const hi = Math.min(a, r.life), lo = Math.max(0, a - L);
                const fade = 1 - (hi / r.life) * 0.75;
                for (let i = 0; i < 10 && hi > lo; i++) {
                  const h0 = i / 10, h = (i + 1) / 10, c = 0.55 * fade * ex * (0.06 + 0.94 * h * h) * (0.4 + 0.6 * Math.abs(Math.sin(lerp(lo, hi, h) * 210 + r.ph)));
                  segs.push(at(lerp(lo, hi, h0)), at(lerp(lo, hi, h)), 0.004 + 0.016 * h0, 0.004 + 0.016 * h, [3.4 * c, (0.3 + 0.75 * h * h) * c, (0.01 + 0.18 * h * h * h) * c], 3.0);
                }
                if (a < r.life) segs.push(at(Math.max(lo, hi - 0.004)), at(hi), 0.022, 0.024, [3.3 * fade * ex, 1.3 * fade * ex, 0.25 * fade * ex], 4.0);
              }
            }
          }
          segs.draw(f, { soft: 0.05, haloGain: 0.08, minPx: 0.9 });

          let nf = 0, nz = 0;
          const glint = (o, wid, seed, a, I) => { if (nf < 64) flashData.set([o[0], o[1], o[2], 0, 0, 0, 0, wid * near(o), seed, a, I * ex, 0], nf++ * 12); };
          for (const s of SHOTS) {
            let a = age(t, s.t);
            if (f.samples > 1) {
              const a0 = age(f.frameTime, s.t), open_ = ((f.time - f.frameTime) * f.samples) / (f.sample + 0.5);
              a = a0 > DUR - open_ ? 0.004 : Math.max(a0, 0.004);
            }
            if (a < FLASH_VIS && nz < 8) {
              const fwd = xdir(q.P, [0, 0, -1]), upv = xdir(q.P, [0, 1, 0]);
              const m = muzzleOf(q, s.barrel);
              const h = (k) => mod(s.seed * k, 1);
              const hc = h(41), cls = hc < 0.33 ? 0.94 : hc < 0.8 ? 1.1 : 1.26;
              muzData.set([m[0], m[1], m[2], near(m), fwd[0], fwd[1], fwd[2], 0, upv[0], upv[1], upv[2], 0,
                ex, 0.94 + h(13) * 0.24, 0.85 + h(29) * 0.4, 0.85 + h(7) * 0.4, h(53.7) * 31, a, cls, s.barrel === 0 ? 1 : -1], nz++ * 20);
            }
            const ah = age(t, s.th), GL = s.kind === 'steel' ? 0.05 : 0.042;
            if (ah < GL) {
              const u = ah / GL;
              const steel = s.kind === 'steel';
              glint(v3.add(s.hit, v3.scale(s.nrm, 0.12)), steel ? 0.33 : 0.5, s.seed, u, (1 - u) * (1 - u) * (steel ? 2.5 : 3.4));
            }
          }
          G.bind(f.transparent());
          if (nz) {
            G.setState({ blend: 'premult' });
            gl.bindBuffer(gl.ARRAY_BUFFER, muzVAO.vbo);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, muzData, 0, nz * 20);
            const uJit = f.samples > 1 ? (FX.sampleIndex(f.sample, f.samples, 5) + 0.5) / f.samples : 0.5;
            const uSoot = v3.add(v3.scale(world.look.sun, 0.028), v3.scale(world.look.ambSky, 0.16));
            G.use(muzProg, { ...cam.uniforms(f.width, f.height), uSceneDepth: f.depth, uNoise: ctx.noise.noise, uRight: right, uUpCam: up, uJit, uSoot });
            gl.bindVertexArray(muzVAO.vao);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nz);
          }
          G.setState({ blend: 'add' });
          if (nf) {
            gl.bindBuffer(gl.ARRAY_BUFFER, flashVAO.vbo);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, flashData, 0, nf * 12);
            G.use(flashProg, { ...cam.uniforms(f.width, f.height), uSceneDepth: f.depth, uNoise: ctx.noise.noise, uCurl: ctx.noise.curl });
            gl.bindVertexArray(flashVAO.vao);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nf);
          }
          gl.bindVertexArray(null);
          G.setState({});

          if (heat > 0.05) {
            const m = muzzleOf(q, 0);
            const A = v3.add(m, xdir(q.P, [0, 0, -0.15])), B = v3.add(m, xdir(q.P, [0, 0, 1.1]));
            f.distortion(hazeProg, { uA: A, uB: B, uHeatH: smoothstep(0.05, 0.7, heat), uT: t, uNoise: ctx.noise.noise, uCurl: ctx.noise.curl });
          }
        },
        look() {
          return { exposure: world.look.exposure, bloom: 0.055, bloomThreshold: 0.9, aberration: 0, vignette: 0.2, saturation: 0.97, contrast: 1.0 };
        },
      };
    },
  });
})();
