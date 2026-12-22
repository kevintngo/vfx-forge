(() => {
  'use strict';
  const FX = window.FX;
  const { v3 } = FX;

  const DC = [0, -0.7, 0];
  const DR = 3.9;
  const RC = Math.sqrt(DR * DR - DC[1] * DC[1]);
  const LN = 11;
  const SUN = v3.norm([-0.9, 0.165, -0.4]);
  const ORB = [0, 0.64, -0.25];

  const PHI = (1 + Math.sqrt(5)) / 2;
  const tilt = (p) => {
    const ax = 0.23, ay = 0.41;
    const q = [p[0], p[1] * Math.cos(ax) - p[2] * Math.sin(ax), p[1] * Math.sin(ax) + p[2] * Math.cos(ax)];
    return [q[0] * Math.cos(ay) + q[2] * Math.sin(ay), q[1], -q[0] * Math.sin(ay) + q[2] * Math.cos(ay)];
  };
  const IV = [[-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0], [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI], [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1]]
    .map((p) => tilt(v3.norm(p)));
  const FACES = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
    .map(([a, b, c]) => (v3.dot(IV[a], v3.cross(IV[b], IV[c])) > 0 ? [a, b, c] : [a, c, b]));
  const THETA = Math.acos(v3.dot(IV[FACES[0][0]], IV[FACES[0][1]]));
  const DET = v3.dot(IV[FACES[0][0]], v3.cross(IV[FACES[0][1]], IV[FACES[0][2]]));
  const LS = Array.from({ length: LN + 1 }, (_, i) => Math.sin((i * THETA) / LN));
  const PENT = [];
  for (let i = 0; i < 12; i++) {
    const nb = new Set();
    for (const f of FACES) if (f.includes(i)) for (const j of f) if (j !== i) nb.add(j);
    for (const j of nb) PENT.push(v3.norm(v3.add(v3.scale(IV[i], LS[LN - 1]), v3.scale(IV[j], LS[1]))));
  }
  const gf = (x) => (Number.isInteger(x) ? x.toFixed(1) : x.toFixed(8));
  const gv = (a) => `vec3(${gf(a[0])},${gf(a[1])},${gf(a[2])})`;

  const dirOf = (az, el) => {
    const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
    return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
  };
  const sqr = (x) => x * x;
  const HEAVY_T = 6.9;
  const SEAL_T = 3.2;
  const GRAV = 1.5;
  const LOOP = 12;
  const SHOTS = [
    { t: 0.94, az: -40, el: 36, s: 0.85, flight: 1.65, from: [-17, 9, -1], arc: 0.2, grain: 0 },
    { t: 1.68, az: 50, el: 28, s: 0.7, flight: 1.5, from: [15, 14, -5], arc: 0.2, grain: 3 },
    { t: 2.4, az: -5, el: 70, s: 0.65, flight: 1.35, from: [-13, 9, 1], arc: 0.2, grain: 4 },
    { t: 2.62, az: -55, el: 66, s: 0.55, flight: 1.5, from: [-14, 8, 6], arc: 0.2, skip: true, grain: 5 },
    { t: 3.4, az: -72, el: 24, s: 0.95, flight: 1.5, from: [-16, 16, -10], arc: 0.2, grain: 6 },
    { t: 3.86, az: 30, el: 46, s: 0.45, flight: 1.5, from: [18, 13, -5], arc: 0.2, grain: 7 },
    { t: 4.62, az: 80, el: 58, s: 0.7, flight: 1.2, from: [13, 14, -5], arc: 0.2, grain: 2 },
    { t: 4.98, az: -16, el: 52, s: 0.8, flight: 1.5, from: [-14, 11, -1], arc: 0.2, grain: 1 },
    { t: 5.65, az: -80, el: 58, s: 0.65, flight: 1.2, from: [-16, 10, -4], arc: 0.2, grain: 0 },
    { t: HEAVY_T, az: 55, el: 42, s: 1.9, flight: 1.35, from: [12, 9, -7], arc: 0.2, heavy: true },
    { t: 10.7, az: 25, el: 55, s: 0.7, flight: 1.35, from: [9, 12, -5], arc: 0.2, grain: 0 },
    { t: 12.94, az: -40, el: 36, s: 0.85, flight: 1.65, from: [-17, 9, -1], arc: 0.2, grain: 0 },
  ];
  const MISSES = [
    { t: 2.2, hit: [-9.3, 0, -8.5], from: [-8, 9, -1], flight: 1.2, s: 0.9, grain: 28, neck: true, fling: [1.2, 1.9] },
    { t: 4.95, hit: [8.8, 0, -5.5], from: [15, 15, -14], flight: 1.2, s: 0.8, tall: 0.68, brief: [1.3, 2.15], grain: 2 },
    { t: 8.45, hit: [-7.5, 0, -12.5], from: [-11, 13, 1], flight: 1.2, s: 0.95, tall: 0.78, brief: [2.0, 3.4], grain: 1 },
  ];
  SHOTS.forEach((s, i) => { s.seed = (i * 0.317) % 1; });
  SHOTS.find((s) => s.t === 12.94).seed = SHOTS[0].seed;
  const late = SHOTS.find((s) => s.t === 10.7);
  SHOTS.push({ ...late, t: late.t - LOOP });
  for (const s of SHOTS) {
    s.dir = dirOf(s.az, s.el);
    s.hit = v3.add(DC, v3.scale(s.dir, DR));
    s.t0 = s.t - s.flight;
    s.ground = false;
    s.width = s.heavy ? 1.55 : (0.75 + 0.35 * s.s) * (s.seed === 0 ? 1.0 : 0.7 + 0.6 * ((s.seed * 5.71 + 0.13) % 1));
  }
  MISSES.forEach((s, i) => {
    s.t0 = s.t - s.flight;
    s.arc = 0.25;
    s.ground = true;
    s.width = 1.0;
    s.seed = 0.19 + 0.31 * i;
  });
  const driveOf = (s) => {
    if (s.ground) return [1, 0, 0];
    const a = pathAt(s, 0.99), b = pathAt(s, 1);
    const v = v3.sub(b, a);
    return v3.norm(v3.sub(v, v3.scale(s.dir, v3.dot(v, s.dir))));
  };
  const HEAVY = SHOTS.find((s) => s.heavy);
  const AFTER = [[3.75, 2.75, 0.34], [4.6, 1.9, 0.42], [3.2, 3.7, 0.26], [4.25, 3.35, 0.17], [5.0, 1.15, 0.21]];

  const ROAD = [[-0.5, 3.6], [-1.0, 5.0], [-2.0, 6.3], [-2.55, 7.9], [-2.6, 9.8], [-2.2, 12.0]];
  const MARKERS = [[-0.19, 4.66], [-1.28, 6.5], [-1.71, 7.52], [-2.09, 10.0]];
  const WALL_LAMPS = [[[-1.72, 0.68, 0.57], 0.55], [[1.63, 0.46, -0.3], -0.22], [[-0.8, 0.55, -1.8], -0.3], [[-2.33, 0.62, 0.86], 0.55]];
  const pathAt = (s, u) => [
    s.from[0] + (s.hit[0] - s.from[0]) * u,
    s.from[1] + (s.hit[1] - s.from[1]) * u + s.arc * 4 * u * (1 - u),
    s.from[2] + (s.hit[2] - s.from[2]) * u,
  ];

  const RICO = (() => {
    const s = SHOTS.find((x) => x.skip);
    const n = s.dir;
    const v = v3.norm(v3.sub(pathAt(s, 1), pathAt(s, 0.99))), vn = v3.dot(v, n);
    const out = v3.norm(v3.add(v3.sub(v, v3.scale(n, vn)), v3.scale(n, -vn * 0.6)));
    const v0 = v3.scale(out, 3);
    const T = 1.2;
    const end = [s.hit[0] + v0[0] * T, s.hit[1] + v0[1] * T - 0.5 * GRAV * T * T, s.hit[2] + v0[2] * T];
    return { t: s.t + T, t0: s.t, flight: T, from: s.hit, hit: end, vEnd: [v0[0], v0[1] - GRAV * T, v0[2]], arc: (GRAV * T * T) / 8, s: 0.32, ground: false, air: true, ricochet: true, width: 0.55, seed: 0.73 };
  })();
  const ALL = [...SHOTS, ...MISSES, RICO];
  const sinceWrapped = (t, at) => ((((t - at) % LOOP) + LOOP) % LOOP);

  const NI1 = LN + 1, NFACE = NI1 * NI1;
  function latticeSphere() {
    const cells = [], byFace = new Int16Array(20 * NFACE).fill(-1);
    FACES.forEach(([a, b, c], f) => {
      for (let i = 0; i <= LN; i++) {
        for (let j = 0; j <= LN - i; j++) {
          const d = v3.norm(v3.add(v3.add(v3.scale(IV[a], LS[i]), v3.scale(IV[b], LS[j])), v3.scale(IV[c], LS[LN - i - j])));
          let id = cells.findIndex((x) => v3.dot(x.c, d) > 0.99995);
          if (id < 0) { id = cells.length; cells.push({ c: d }); }
          byFace[f * NFACE + i * NI1 + j] = id;
        }
      }
    });
    const near = Math.cos((THETA / LN) * 1.55);
    for (const cell of cells) {
      const c = cell.c;
      cell.nb = [];
      for (let j = 0; j < cells.length; j++) if (cells[j] !== cell && v3.dot(cells[j].c, c) > near) cell.nb.push(j);
      const tx = v3.norm(v3.cross(c, [0.3, 0.9, 0.31])), ty = v3.cross(c, tx);
      const ang = (j) => Math.atan2(v3.dot(cells[j].c, ty), v3.dot(cells[j].c, tx));
      cell.nb.sort((p, q) => ang(p) - ang(q));
      cell.corners = cell.nb.map((j, k) => {
        const p = cells[j].c, q = cells[cell.nb[(k + 1) % cell.nb.length]].c;
        const n = v3.norm(v3.cross(v3.sub(p, c), v3.sub(q, c)));
        return v3.dot(n, c) < 0 ? v3.scale(n, -1) : n;
      });
    }
    return { cells, byFace };
  }
  const LAT = latticeSphere();
  const NC = LAT.cells.length;
  const nearestCell = (d) => {
    let best = 0, bd = -2;
    for (let i = 0; i < NC; i++) {
      const x = v3.dot(LAT.cells[i].c, d);
      if (x > bd) { bd = x; best = i; }
    }
    return best;
  };
  const turnAbout = (h, axis, ang) => v3.add(v3.scale(h, Math.cos(ang)), v3.scale(v3.cross(axis, h), Math.sin(ang)));
  const tangents = (n) => {
    const a = v3.norm(v3.cross(n, [0.3, 0.9, 0.31]));
    return [a, v3.cross(n, a)];
  };
  function walkPanes(r, start, heading, len, visit) {
    let cur = start, prev = -1, h = heading;
    for (let s = 1; s <= len; s++) {
      const here = LAT.cells[cur].c;
      let best = -1, bs = -1e9;
      for (const j of LAT.cells[cur].nb) {
        if (j === prev) continue;
        const score = v3.dot(v3.norm(v3.sub(LAT.cells[j].c, here)), h) + (r() - 0.5) * 0.9;
        if (score > bs) { bs = score; best = j; }
      }
      prev = cur;
      cur = best;
      const n = LAT.cells[cur].c;
      h = v3.norm(v3.add(v3.scale(h, 0.7), v3.scale(v3.norm(v3.sub(n, here)), 0.3)));
      h = v3.norm(v3.sub(h, v3.scale(n, v3.dot(h, n))));
      h = turnAbout(h, n, (r() - 0.5) * 0.9);
      visit(cur, s, h);
    }
  }

  function cascade(dir, seed, o) {
    const r = FX.rng(seed);
    const out = new Float32Array(NC * 4);
    for (let i = 0; i < NC; i++) { out[i * 4] = 99; out[i * 4 + 2] = 99; }
    const set = (i, t, a) => {
      const k = i * 4;
      if (out[k] > 90) { out[k] = t; out[k + 1] = a; }
      else if (t > out[k] + 0.09 && out[k + 2] > 90) { out[k + 2] = t; out[k + 3] = a * 0.7; }
    };
    const origin = nearestCell(dir);
    const finger = (from, heading, len, t, amp, depth) => {
      walkPanes(r, from, heading, len, (cell, s, h) => {
        t += o.step * (0.4 + 1.2 * r()) + (r() < 0.1 ? 0.06 : 0);
        const a = amp * (1 - (0.6 * s) / len) * (0.6 + 0.7 * r());
        set(cell, t, a);
        if (depth < 1 && r() < o.fork) finger(cell, turnAbout(h, LAT.cells[cell].c, (r() < 0.5 ? -1 : 1) * (0.9 + 0.5 * r())), Math.ceil((len - s) * 0.7), t, a * 0.7, depth + 1);
      });
    };
    set(origin, 0, o.amp * 1.25);
    for (const j of LAT.cells[origin].nb) if (r() < o.core) set(j, 0.008 + 0.035 * r(), o.amp * (0.6 + 0.6 * r()));
    const [t1, t2] = tangents(LAT.cells[origin].c);
    let ang = r() * 6.2832;
    for (let b = 0; b < o.branches; b++) {
      ang += (6.2832 / o.branches) * (0.25 + 1.5 * r());
      const h = v3.add(v3.scale(t1, Math.cos(ang)), v3.scale(t2, Math.sin(ang)));
      finger(origin, h, Math.round(o.min + (o.max - o.min) * Math.pow(r(), 1.6)), 0.01 + 0.05 * r(), o.amp * (0.7 + 0.5 * r()), 0);
    }
    for (let i = 0; i < NC; i++) {
      if (out[i * 4] < 90 && out[i * 4 + 2] > 90 && r() < 0.18) {
        out[i * 4 + 2] = out[i * 4] + 0.1 + 0.3 * r();
        out[i * 4 + 3] = out[i * 4 + 1] * (0.16 + 0.22 * r());
      }
    }
    return out;
  }

  function woundOf(dir, seed) {
    const r = FX.rng(seed);
    const brk = new Float32Array(NC * 4), crk = new Float32Array(NC * 4);
    for (let i = 0; i < NC; i++) { brk[i * 4] = 99; brk[i * 4 + 1] = -1; crk[i * 4] = 99; }
    const origin = nearestCell(dir);
    const [t1, t2] = tangents(LAT.cells[origin].c);
    const ph = [r() * 6.3, r() * 6.3, r() * 6.3];
    const shatter = (i, tb) => { brk[i * 4] = Math.min(brk[i * 4], tb); };
    const fracture = (i, t, a) => {
      if (t < crk[i * 4]) crk[i * 4] = t;
      crk[i * 4 + 1] = Math.max(crk[i * 4 + 1], a);
    };
    for (let i = 0; i < NC; i++) {
      const c = LAT.cells[i].c;
      const ang = Math.acos(FX.clamp(v3.dot(c, dir), -1, 1));
      const az = Math.atan2(v3.dot(c, t2), v3.dot(c, t1));
      const R = 0.25 * (1 + 0.36 * Math.sin(2 * az + ph[0]) + 0.3 * Math.sin(3 * az + ph[1]) + 0.2 * Math.sin(5 * az + ph[2]));
      if (ang < R * (0.8 + 0.45 * r())) shatter(i, 0.065 + 0.11 * r() * r() + 0.05 * r() * FX.sat(ang / 0.3));
      else if (ang < R * 1.7 && r() < 0.6) fracture(i, 0.04 + 0.2 * r(), 0.4 + 0.5 * r());
    }
    let a0 = r() * 6.2832;
    for (let k = 0; k < 5; k++) {
      a0 += (6.2832 / 5) * (0.45 + 1.1 * r());
      const h = v3.add(v3.scale(t1, Math.cos(a0)), v3.scale(t2, Math.sin(a0)));
      const len = 4 + Math.floor(r() * 7);
      walkPanes(r, origin, h, len, (cell, s) => {
        const tc = 0.055 + 0.03 * s + 0.035 * r();
        if (s <= Math.ceil(len * 0.6)) {
          shatter(cell, tc + 0.02);
          if (r() < 0.25) shatter(LAT.cells[cell].nb[Math.floor(r() * LAT.cells[cell].nb.length)], tc + 0.08);
        }
        fracture(cell, tc, 1.25 - (0.6 * s) / len);
      });
    }
    for (let i = 0; i < NC; i++) {
      if (brk[i * 4] > 90) continue;
      const ang = Math.acos(FX.clamp(v3.dot(LAT.cells[i].c, dir), -1, 1));
      brk[i * 4 + 1] = 1.15 + 1.7 * FX.sat(1 - ang / 0.45) + 0.45 * r();
      brk[i * 4 + 2] = ang;
      fracture(i, brk[i * 4], 1);
      for (const j of LAT.cells[i].nb) if (r() < 0.7) fracture(j, brk[i * 4] + 0.02 + 0.05 * r(), 0.55 + 0.5 * r());
    }
    return { brk, crk };
  }

  const BREAK_ROW = SHOTS.length, CRACK_ROW = SHOTS.length + 1;

  const BLAST_AZ = Math.atan2(HEAVY.dir[0], HEAVY.dir[2]);
  const FANS = [
    [-47, -14, 0.25, 1.25, 0.17, 0.1, 0.17, 0.8],
    [-23, 5, 0.6, 2.9, 0.38, 0.18, 0.08, 1.0],
    [2, 38, 0.2, 1.1, 0.1, 0.055, 0.3, 0.55],
    [24, 16, 0.85, 2.3, 0.28, 0.15, 0.11, 0.95],
    [50, -4, 0.15, 0.95, 0.19, 0.09, 0.22, 0.75],
  ].map(([daz, jit, gap, reach, width, height, delay, strength], i) => {
    const a = BLAST_AZ + (daz * Math.PI) / 180, h = a + (jit * Math.PI) / 180, r = RC + 0.1 + gap;
    return { x: Math.sin(a) * r, z: Math.cos(a) * r, dx: Math.sin(h), dz: Math.cos(h), reach, width: width * 1.55, height: height * 1.95, delay, strength, seed: (i * 0.371) % 1 };
  });
  const WOUND = woundOf(HEAVY.dir, 9127);
  const woundRadius = (th) => {
    let r = 0;
    for (let i = 0; i < NC; i++) if (WOUND.brk[i * 4] <= th && th < WOUND.brk[i * 4 + 1]) r = Math.max(r, WOUND.brk[i * 4 + 2]);
    return r;
  };
  function cascadeTexels() {
    const W = 20 * NFACE, rows = SHOTS.length + 2;
    const data = new Float32Array(W * rows * 4);
    const put = (row, perCell) => {
      for (let x = 0; x < W; x++) {
        const id = LAT.byFace[x];
        if (id >= 0) data.set(perCell.subarray(id * 4, id * 4 + 4), (row * W + x) * 4);
      }
    };
    SHOTS.forEach((s, i) => {
      const seed = 101 + Math.floor(s.seed * 100003);
      put(i, cascade(s.dir, seed, s.heavy
        ? { amp: 1.15, branches: 7, min: 2, max: 11, step: 0.032, fork: 0.09, core: 0.85 }
        : { amp: s.s * 1.3, branches: 3 + Math.round(s.s * 3), min: 1, max: 2 + Math.round(s.s * 6), step: 0.022, fork: 0.1, core: 0.55 }));
    });
    put(BREAK_ROW, WOUND.brk);
    put(CRACK_ROW, WOUND.crk);
    return { data, w: W, h: rows };
  }
  const SKY_LOOK = {
    top: [0.002, 0.044, 0.122], horizon: [0.066, 0.19, 0.272], sunHorizon: [1.42, 0.63, 0.19],
    band: [0.0, 0.0, 0.0], emberFall: 8.0, belt: 0.0,
  };
  const AIR = { density: 0.0036, falloff: 0.09 };
  const SKY = `
#include <air>
uniform vec3 uSunDir;
vec3 skyGrad(vec3 rd){
  if (uWAir.x > 0.5) return _airSky(normalize(vec3(rd.x, max(rd.y, 0.004), rd.z)), uSunDir) + vec3(0.8, 0.45, 0.2) * pow(max(dot(rd, uSunDir), 0.0), 220.0);
  float y = max(rd.y, 0.0);
  float toward = 0.5 + 0.5 * dot(normalize(rd.xz + 1e-5), normalize(uSunDir.xz));
  float level = saturate(1.0 - y * y);
  vec3 hor = mix(${gv(SKY_LOOK.horizon)}, ${gv(SKY_LOOK.sunHorizon)}, toward * toward * toward * level * exp(-y * ${gf(SKY_LOOK.emberFall)}));
  vec3 c = mix(hor, ${gv(SKY_LOOK.top)}, pow(y, 0.42));
  c += ${gv(SKY_LOOK.band)} * exp(-sq((y - 0.17) / 0.13)) * (0.25 + 0.75 * toward * toward) * level;
  float s = max(dot(rd, uSunDir), 0.0);
  c += vec3(1.0, 0.45, 0.14) * (0.1 * pow(s, 10.0) + 1.0 * pow(s, 180.0)) * (1.0 - smoothstep(0.0, 0.45, y));
  return c;
}
`;

  const LATTICE = `
#define LN ${LN}
const float THETA = ${gf(THETA)};
const vec3 IV[12] = vec3[12](${IV.map(gv).join(',')});
const ivec3 IF[20] = ivec3[20](${FACES.map((f) => `ivec3(${f.join(',')})`).join(',')});
const vec3 IFC[20] = vec3[20](${FACES.map((f) => gv(v3.norm(v3.add(v3.add(IV[f[0]], IV[f[1]]), IV[f[2]])))).join(',')});
const vec3 IPN[60] = vec3[60](${PENT.map(gv).join(',')});
const float LS[LN + 1] = float[LN + 1](${LS.map(gf).join(',')});
const ivec3 OFFS[6] = ivec3[6](ivec3(1,-1,0), ivec3(-1,1,0), ivec3(1,0,-1), ivec3(-1,0,1), ivec3(0,1,-1), ivec3(0,-1,1));
vec3 latDir(vec3 A, vec3 B, vec3 C, ivec3 c){ return normalize(LS[c.x] * A + LS[c.y] * B + LS[c.z] * C); }
vec3 latNb(vec3 A, vec3 B, vec3 C, ivec3 c){
  if (c.z < 0){ vec3 d = latDir(A, B, C, ivec3(c.x - 1, c.y - 1, 1)); vec3 m = normalize(cross(A, B)); return d - 2.0 * dot(d, m) * m; }
  if (c.x < 0){ vec3 d = latDir(A, B, C, ivec3(1, c.y - 1, c.z - 1)); vec3 m = normalize(cross(B, C)); return d - 2.0 * dot(d, m) * m; }
  if (c.y < 0){ vec3 d = latDir(A, B, C, ivec3(c.x - 1, 1, c.z - 1)); vec3 m = normalize(cross(C, A)); return d - 2.0 * dot(d, m) * m; }
  return latDir(A, B, C, c);
}
struct Cell { vec3 c; vec3 nb; float edge; int id; };
ivec3 latCell(vec3 p, vec3 A, vec3 B, vec3 C){
  vec3 g = max(vec3(dot(p, cross(B, C)), dot(p, cross(C, A)), dot(p, cross(A, B))) / ${gf(DET)}, vec3(0.0));
  float k = 0.89;
  for (int i = 0; i < 2; i++){
    vec3 x = min(k * g, vec3(0.999));
    k -= (asin(x.x) + asin(x.y) + asin(x.z) - THETA) / dot(g, inversesqrt(1.0 - x * x));
  }
  vec3 q = asin(min(k * g, vec3(0.999)));
  q *= float(LN) / (q.x + q.y + q.z);
  vec3 r = floor(q + 0.5);
  vec3 dr = abs(r - q);
  if (dr.x > dr.y && dr.x > dr.z) r.x = float(LN) - r.y - r.z;
  else if (dr.y > dr.z) r.y = float(LN) - r.x - r.z;
  else r.z = float(LN) - r.x - r.y;
  return ivec3(max(r, vec3(0.0)));
}
int faceOf(vec3 p){
  int f = 0; float best = -2.0;
  for (int i = 0; i < 20; i++){ float d = dot(p, IFC[i]); if (d > best){ best = d; f = i; } }
  return f;
}
int cellIndex(vec3 p){
  int f = faceOf(p);
  ivec3 c = latCell(p, IV[IF[f].x], IV[IF[f].y], IV[IF[f].z]);
  return (f * (LN + 1) + c.x) * (LN + 1) + c.y;
}
Cell lattice(vec3 p){
  int f = faceOf(p);
  vec3 A = IV[IF[f].x], B = IV[IF[f].y], C = IV[IF[f].z];
  ivec3 c = latCell(p, A, B, C);
  int v = c.x == LN ? IF[f].x : c.y == LN ? IF[f].y : c.z == LN ? IF[f].z : -1;
  Cell o;
  float e = 10.0;
  if (v >= 0){
    o.c = IV[v];
    for (int i = 0; i < 5; i++){ vec3 b = IPN[v * 5 + i]; float d = dot(p, normalize(o.c - b)); if (d < e){ e = d; o.nb = b; } }
  } else {
    o.c = latDir(A, B, C, c);
    for (int i = 0; i < 6; i++){ vec3 b = latNb(A, B, C, c + OFFS[i]); float d = dot(p, normalize(o.c - b)); if (d < e){ e = d; o.nb = b; } }
  }
  o.id = (f * (LN + 1) + c.x) * (LN + 1) + c.y;
  if (e < 0.0){ vec3 tmp = o.c; o.c = o.nb; o.nb = tmp; e = -e; o.id = cellIndex(o.c); }
  o.edge = e;
  return o;
}
`;

  const SURFACE = `
#define NI 10
uniform vec4 uImp[NI];
uniform vec4 uImpS[NI];
uniform vec3 uImpT[NI];
uniform int uNI;
const vec3 DC = vec3(${DC.map(gf).join(',')});
const float DR = ${gf(DR)};
float domeDisp(vec3 n){
  float h = 0.0;
  for (int i = 0; i < NI; i++){
    if (i >= uNI) break;
    float tau = uTime - uImp[i].w;
    if (tau < 0.0 || tau > 1.3) continue;
    float c = dot(n, uImp[i].xyz);
    float s = uImpS[i].x;
    float sig = 0.14 + 0.08 * s;
    if (c < cos(sig * 3.0)) continue;
    float a = acos(min(c, 1.0));
    float seed = uImpS[i].z, heavy = uImpS[i].y;
    vec3 ax = normalize(cross(uImp[i].xyz, vec3(0.31, 0.86, 0.4))), ay = cross(uImp[i].xyz, ax);
    vec2 pl = vec2(dot(n, ax), dot(n, ay));
    float phi = atan(pl.y, pl.x + 1e-6);
    a *= 1.0 + smoothstep(0.02, 0.12, a) * (0.26 * sin(3.0 * phi + seed * 19.0) + 0.18 * sin(5.0 * phi - seed * 31.0));
    h += -0.085 * s * (1.0 - 0.3 * heavy) * exp(-sq(a / sig)) * exp(-tau * 3.4) * cos(tau * 17.0) * smoothstep(0.0, 0.035, tau);
  }
  return h;
}
vec3 domeNormal(vec3 n){
  if (uNI == 0) return n;
  vec3 t1 = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 t2 = cross(n, t1);
  const float e = 0.01;
  float h0 = domeDisp(n), h1 = domeDisp(normalize(n + t1 * e)), h2 = domeDisp(normalize(n + t2 * e));
  return normalize(n - t1 * (h1 - h0) / (e * DR) - t2 * (h2 - h0) / (e * DR));
}
`;

  const LIGHTING = `
#define NL 28
uniform vec4 uLP[NL];
uniform vec3 uLC[NL];
uniform int uNL;
vec3 lampLights(vec3 p, vec3 n, vec3 v, vec3 alb, float rough, vec3 f0){
  vec3 sum = vec3(0.0);
  for (int i = 0; i < NL; i++){
    if (i >= uNL) break;
    vec3 L = uLP[i].xyz - p;
    float d2 = dot(L, L) + sq(uLP[i].w);
    if (maxc(uLC[i]) / d2 < 0.002) continue;
    sum += shadeGGX(n, v, normalize(L), alb, rough, f0) * uLC[i] / d2;
  }
  return sum;
}
const vec3 SHIELD_COL = vec3(0.1, 0.55, 1.0);
`;
  const ANCH = (() => { const ar = FX.rng(4471); return Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * Math.PI * 2 + 0.11 + (ar() - 0.5) * 0.24 + (i === 5 ? 0.21 : 0); ar(); return a; }); })();
  const FOOT = `
const float ANCH[18] = float[18](${ANCH.map((a) => a.toFixed(5)).join(', ')});
float footLive(float az, float t){
  float w = t * 0.5235988;
  vec3 q = vec3(cos(az) * 4.3, sin(az) * 4.3, 0.0);
  float n = gnoise(q + vec3(0.0, 0.0, 0.8 * sin(w))) + 0.55 * gnoise(q * 2.7 + vec3(5.0, 0.0, 0.9 * cos(w)));
  float near_ = 0.0;
  for (int i = 0; i < 18; i++){ float dA = mod(az - ANCH[i] + 3.14159265, 6.28318531) - 3.14159265; near_ = max(near_, exp(-dA * dA / 0.011)); }
  return smoothstep(0.02, 0.34, n) * (0.04 + 0.96 * near_);
}
`;

  const CRATERS = [
    [MISSES[0].hit[0], MISSES[0].hit[2], 1.7, 0.13], [MISSES[1].hit[0], MISSES[1].hit[2], 1.4, 0.57], [MISSES[2].hit[0], MISSES[2].hit[2], 1.6, 0.81],
    [-3.7, 6.1, 1.3, 0.31], [4.3, 5.5, 1.05, 0.92], [-6.2, -0.8, 1.35, 0.36], [6.5, 1.4, 1.15, 0.71], [13.5, -15, 4.2, 0.44], [-20, -27, 6.5, 0.67], [4, -33, 5.0, 0.22], [24, -8, 3.2, 0.74], [-17, 1, 2.0, 0.05],
  ];
  const NEAR_BLOCKS = [[-4, 5.35, 0.55, 2], [3.45, 5.3, 0.45, 1], [2.75, 5.95, 0.24, 0], [2.4, 4.35, 0.14, 0]];
  const NEAR_STONES = [[-3.35, 4.35, 0.22], [-2.95, 5.05, 0.12], [0.45, 4.75, 0.17], [0.75, 4.95, 0.09], [1.75, 5.35, 0.2], [3.55, 4.0, 0.19], [0.1, 5.65, 0.13]];
  const FRAMING = [[5.85, 3.05, 0.7, 1, 'boulder'], [5.6, 6.3, 0.34, 0, 'block'], [6.9, 2.6, 0.4, 2, 'slab'], [7.4, 5.7, 0.6, 2, 'boulder'], [7.9, 4.4, 0.36, 1, 'slab']];
  const ROCK_FEET = [...NEAR_BLOCKS, [-3.2, 5.9, 0.35], ...NEAR_STONES.filter((q) => q[2] >= 0.15), ...FRAMING];
  const ROCK_DRIFTS = ROCK_FEET.map(([x, z, sz]) => [x + 0.96 * sz * 0.9, z + 0.28 * sz * 0.9, sz]);
  const HEIGHT = `
float craterH(vec2 p, vec2 c, float R, float seed, inout float floorM){
  vec2 q = p - c;
  if (dot(q, q) > R * R * 9.0) return 0.0;
  float a = seed * 6.2832;
  q = mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
  q.y *= 1.18;
  q += R * 0.22 * vec2(tfbm(q * 1.4 / R + seed * 7.0, 4), tfbm(q * 1.4 / R + seed * 13.0, 4));
  float r = length(q) / R;
  float broken = 0.45 + 1.0 * smoothstep(-0.25, 0.35, tfbm(q * 1.6 / R + seed * 31.0, 3));
  floorM = max(floorM, smoothstep(1.05, 0.55, r));
  float bowl = -0.27 * R * sq(max(1.0 - r * r, 0.0)) - 0.05 * R * max(1.0 - r * r, 0.0);
  float rim = 0.11 * R * broken * mix(exp(-sq((r - 1.05) / (0.22 + 0.08 * broken))), exp(-abs(r - 1.04) / 0.13), 0.55);
  float spoil = 0.04 * R * max(tridge(q * 2.6 / R + seed * 3.0, 3) - 0.35, 0.0) * smoothstep(2.3, 1.2, r) * smoothstep(0.85, 1.2, r) * broken;
  return bowl + rim + spoil;
}
float fxHeight(vec2 p){
  float r = length(p);
  float outM = smoothstep(4.5, 7.6, r);
  float nearM = smoothstep(4.25, 5.3, r);
  float big = tfbm(p * 0.055 + 3.1, 5) * 1.1 + 0.12;
  float sh = tfbm(p * 0.12 + 11.0, 5) + 0.04 * tfbm(p * 1.3, 3);
  float shelf = smoothstep(0.05, 0.075, sh) * 0.2 + smoothstep(0.22, 0.245, sh) * 0.3 - smoothstep(-0.2, -0.23, sh) * 0.18;
  shelf *= 1.0 - smoothstep(25.0, 45.0, r);
  float floorM = 0.0, hits = 0.0;
  ${CRATERS.map((c) => `hits += craterH(p, vec2(${gf(c[0])}, ${gf(c[1])}), ${gf(c[2])}, ${gf(c[3])}, floorM);`).join('\n  ')}
  float small = tfbm(p * 0.85, 4) * 0.09 + 0.025 * tridge(p * 2.6, 3);
  float fg = 1.0 - 0.6 * smoothstep(4.5, 8.0, p.y) * smoothstep(12.0, 6.0, abs(p.x));
  float h = (big + shelf) * fg * outM + small * (outM * (1.0 - 0.75 * floorM) + 0.08 * (1.0 - outM));
  float rift = abs(p.y + 25.0 + 9.0 * tfbm(vec2(p.x * 0.05, 3.0), 4) + 2.0 * tfbm(p * 0.3, 3) - 0.12 * p.x);
  float wid = 2.0 + 2.2 * max(tfbm(vec2(p.x * 0.09, 9.0), 3) + 0.3, 0.0);
  h -= 3.4 * smoothstep(wid + 0.5, wid - 0.5, rift) + 0.9 * smoothstep(wid + 2.4, wid + 1.9, rift) * step(rift, wid + 3.0);
  float ring = tstage(p, 40.0, 75.0);
  if (ring > 0.0){
    float farK = smoothstep(43.0, 52.0, r);
    vec2 w = p + 6.0 * mix(vec2(tfbm(p * 0.045 + 2.0, 4), tfbm(p * 0.045 + 8.0, 4)), vec2(tfbm(p * 0.045 + 2.0, 3), tfbm(p * 0.045 + 8.0, 3)), farK);
    float m = mix(tfbm(w * 0.021 + 9.0, 5), tfbm(w * 0.021 + 9.0, 4), farK) + 0.03 * (mix(tridge(w * 0.17, 3), tridge(w * 0.17, 1) + 0.16, farK) - 0.5);
    float talus = smoothstep(-0.08, 0.072, m);
    float wall = smoothstep(0.058 - 0.01 * farK, 0.102 + 0.012 * farK, m), bench = smoothstep(0.102, 0.196, m), cap = smoothstep(0.19 - 0.008 * farK, 0.228 + 0.01 * farK, m);
    float crown = (bench * 0.45 + cap) * (mix(tridge(w * 0.085, 4), tridge(w * 0.085, 3) + 0.03, farK) - 0.5) * 3.6;
    h += ring * (talus * talus * 2.4 + wall * 3.6 + bench * 0.7 + cap * 3.4 + 0.9 * mix(tridge(p * 0.045, 4), tridge(p * 0.045, 2) + 0.06, farK) * (1.0 - 0.75 * wall) + crown);
  }
  h -= 1.9 * exp(-dot(p - vec2(-34.3, -40.8), p - vec2(-34.3, -40.8)) / 15.0);
  h += hits * nearM;
  float cutM = smoothstep(5.6, 8.0, r) * (1.0 - smoothstep(17.0, 27.0, r));
  if (cutM > 0.0){
    vec2 q = p + 0.45 * vec2(tfbm(p * 0.6 + 4.0, 3), tfbm(p * 0.6 + 9.0, 3));
    h += cutM * 0.11 * (tridge(q * 0.85, 2) - 0.33) * (0.35 + 0.65 * smoothstep(-0.25, 0.3, tfbm(p * 0.23 + 2.0, 3)));
  }
  vec2 g = floor(p / 5.0);
  vec3 hh = hashI3(ivec3(ivec2(g), 77));
  if (hh.z > 0.62) h += 0.45 * craterH(p, (g + 0.3 + 0.4 * hh.xy) * 5.0, 0.3 + 0.55 * fract(hh.z * 9.0), fract(hh.z * 23.0), floorM) * outM * (1.0 - smoothstep(22.0, 34.0, r));
  float lee = smoothstep(-0.3, 0.8, -p.x / max(r, 1e-3) + 0.3 * tfbm(p * 0.9, 3));
  h += 0.05 * lee * smoothstep(${gf(RC + 1.0)}, ${gf(RC + 0.12)}, r) * smoothstep(${gf(RC - 0.2)}, ${gf(RC + 0.12)}, r) * smoothstep(0.42, 0.66, tfbm(p * 0.95, 3)) * 1.4;
  float ripple = 0.75 + 0.5 * tfbm(p * 3.1, 3);
  ${ROCK_DRIFTS.map(([x, z, sz]) => `{
    vec2 q = p - vec2(${gf(x)}, ${gf(z)});
    vec2 w = vec2(dot(q, vec2(0.96, 0.28)) / ${gf(sz * 1.9)}, dot(q, vec2(-0.28, 0.96)) / ${gf(sz * 1.05)});
    h += ${gf(sz * 0.24)} * exp(-dot(w, w) * 1.4) * ripple;
  }`).join('\n  ')}
  return h;
}`;

  const BLAST_OCC = [
    [[0, 0.1, -0.25], [0, 0.34, -0.25], 0.52],
    [[-2.43, 0.46, 0.71], [-1.27, 0.46, -0.01], 0.3],
    [[-1.32, 0.38, -2.18], [-0.18, 0.38, -1.82], 0.25],
    [[1.75, 0.1, -0.85], [1.75, 0.7, -0.85], 0.54],
    [[1.17, 0.25, 1.56], [1.57, 0.25, 1.45], 0.14],
    [[-1.02, 0.18, 2.01], [-0.68, 0.18, 1.89], 0.13],
    [[-2.4, 0.1, -1.15], [-2.4, 0.66, -1.15], 0.19],
    [[-2.0, 0.1, -1.55], [-2.0, 0.66, -1.55], 0.19],
    ...[...NEAR_BLOCKS, [-3.2, 5.9, 0.35], ...NEAR_STONES.filter((q) => q[2] >= 0.17), ...FRAMING]
      .map(([x, z, r]) => [[x, 0.3 * r, z], [x + 0.01, 0.45 * r, z], 0.72 * r]),
  ];
  const BLAST_P = v3.add(HEAVY.hit, v3.scale(HEAVY.dir, 0.45)), BLAST_Q = v3.add(HEAVY.hit, v3.scale(HEAVY.dir, 1.7));
  const ROCK_TINTS = [[1.02, 0.86, 0.8], [0.76, 0.66, 0.66], [0.94, 0.82, 0.74]];

  FX.defineMaterial('shieldsand', {
    tile: 1.25, relief: 0.02,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float big = pfbm(uv, 4, 5, 601u), mid = pfbm(uv, 19, 4, 603u), fine = pfbm(uv, 97, 3, 607u);
  vec4 grit = pcell(pwarp(uv, 31, 0.008, 609u), 67, 611u, 1.0);
  vec4 speck = pcell(uv, 223, 613u, 1.0);
  float g = smoothstep(0.42, 0.22, grit.x) * step(0.7, grit.z);
  float sp = smoothstep(0.42, 0.18, speck.x) * step(0.72, speck.z);
  height = 0.45 + big * 0.24 + mid * 0.16 + fine * 0.07 + g * (0.34 - 0.3 * grit.x) + sp * 0.07;
  float v = 0.5 + big * 0.14 + mid * 0.11 + fine * 0.2;
  v = mix(v, fract(grit.z * 13.0) < 0.55 ? 0.24 : 0.74, g);
  v = mix(v, fract(speck.z * 7.0) < 0.6 ? 0.3 : 0.86, sp * 0.75);
  albedo = vec3(v);
  rough = 0.9 - 0.08 * g;
  ao = 1.0 - 0.22 * smoothstep(0.12, -0.2, mid) * (1.0 - g) - 0.14 * (1.0 - g) * smoothstep(0.55, 0.4, grit.x) * step(0.7, grit.z);
}`,
  });

  const GROUND_SHADOW = `
float fxGroundShadow(vec3 p){ return 1.0 - 0.93 * gStoneShade; }
`;

  const ENV_MAP = { x: -32, z: -46, size: 64, res: 1536 };
  const ENV_FIELDS = `
void craterMark(vec2 p, vec2 c, float R, float seed, inout vec2 m){
  vec2 q = p - c;
  if (dot(q, q) > R * R * 12.0) return;
  float a = seed * 6.2832;
  q = mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
  q.y *= 1.3;
  q += R * 0.3 * vec2(gfbm(vec3(q * 1.4 / R + seed * 7.0, 1.0), 4), gfbm(vec3(q * 1.4 / R + seed * 13.0, 2.0), 4));
  float r = length(q) / R;
  vec2 d = q / max(length(q), 1e-4);
  float ray = gfbm(vec3(d * 2.6 + seed * 11.0, r * 0.7), 4);
  m.x = max(m.x, 1.0 - smoothstep(0.35, 1.0, r));
  m.y = max(m.y, smoothstep(0.7, 1.05, r) * (1.0 - smoothstep(0.9, 1.2 + 2.8 * saturate(ray + 0.15), r)) * smoothstep(-0.12, 0.25, ray));
}
void rockFoot(vec2 p, vec2 c, float r, inout vec2 m){
  vec2 q = p - c;
  if (dot(q, q) > r * r * 16.0) return;
  float along = dot(q, vec2(0.94, 0.34)), across = abs(dot(q, vec2(-0.34, 0.94))) + 0.3 * r * gfbm(vec3(q * 3.0 / r, 3.0), 2);
  m.x = max(m.x, 1.0 - smoothstep(0.75 * r, 1.55 * r, length(q)));
  m.y = max(m.y, (1.0 - smoothstep(0.35 * r, 0.95 * r * (1.0 - 0.22 * max(along, 0.0) / r), across)) * smoothstep(-0.3 * r, 0.6 * r, along) * (1.0 - smoothstep(1.2 * r, 3.4 * r, along)));
}
vec4 aegisMarks(vec2 p){
  float r = length(p);
  vec2 cm = vec2(0.0), foot0 = vec2(0.0);
  if (r > 4.0){
    ${CRATERS.map((c) => `craterMark(p, vec2(${gf(c[0])}, ${gf(c[1])}), ${gf(c[2])}, ${gf(c[3])}, cm);`).join('\n    ')}
  }
  if (r > 4.0 && r < 11.0){
    ${ROCK_FEET.map((q) => `rockFoot(p, vec2(${gf(q[0])}, ${gf(q[1])}), ${gf(q[2])}, foot0);`).join('\n    ')}
  }
  return vec4(cm, foot0);
}
void aegisFields(vec2 p, out vec4 a, out vec4 b){
  vec2 w = p + 1.7 * vec2(gfbm(vec3(p * 0.3, 1.0), 3), gfbm(vec3(p * 0.3, 9.0), 3));
  a = vec4(gfbm(vec3(p * 1.4, 2.0), 4),
           gfbm(vec3(w * 0.15, 2.0), 4),
           gfbm(vec3(w * 0.52, 4.0), 4),
           gfbm(vec3(p * 2.3, 21.0), 3));
  b = vec4(gfbm(vec3(p.x * 0.13 + 0.05 * p.y, p.y * 0.34, 2.0), 5) + 0.3 * gfbm(vec3(p * 1.2, 5.0), 3),
           gfbm(vec3(p * 0.33 + 4.0, 8.0), 4) + 0.25 * gfbm(vec3(p * 1.3, 1.0), 3),
           gfbm(vec3(p * 0.3 + 31.0, 1.0), 4),
           0.045 * gfbm(vec3(p * 2.6, 3.0), 3) + 0.2 * gfbm(vec3(p * 0.9, 5.0), 3) + 0.25 * gfbm(vec3(p * 0.35, 7.0), 2));
}`;
  const ENV_BAKE = `
#include <common>
#include <noise>
${ENV_FIELDS}
layout(location = 0) out vec4 outA;
layout(location = 1) out vec4 outB;
layout(location = 2) out vec4 outC;
void main(){
  vec2 p = vec2(${gf(ENV_MAP.x)}, ${gf(ENV_MAP.z)}) + gl_FragCoord.xy * ${gf(ENV_MAP.size / ENV_MAP.res)};
  aegisFields(p, outA, outB);
  outC = aegisMarks(p);
}`;

  const SPLAT = `
uniform float uTime, uShieldFlash;
uniform sampler2D uAO;
uniform sampler2D uEnvA, uEnvB, uEnvC;
${ENV_FIELDS}
uniform vec4 uRingF[8];
uniform vec4 uScorch[6];
uniform vec4 uScorchD[6];
uniform vec4 uFanS[5];
${LIGHTING}
const float RC = ${gf(RC)};
const vec2 ROADP[6] = vec2[6](${ROAD.map((a) => `vec2(${gf(a[0])},${gf(a[1])})`).join(',')});
const vec2 SUNXZ = vec2(${gf(SUN[0] / Math.hypot(SUN[0], SUN[2]))}, ${gf(SUN[2] / Math.hypot(SUN[0], SUN[2]))});
const float SUNTAN = ${gf(SUN[1] / Math.hypot(SUN[0], SUN[2]))};
float gStoneShade = 0.0;
float segD(vec2 p, vec2 a, vec2 b){ vec2 ab = b - a; float h = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0); return length(p - a - ab * h); }
vec4 road(vec2 p){
  float best = 1e3, along = 0.0, run = 0.0; vec2 away = vec2(1.0, 0.0);
  for (int i = 0; i < 5; i++){
    vec2 a = ROADP[i], b = ROADP[i + 1], ab = b - a;
    float h = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0);
    vec2 off = p - a - ab * h; float d = length(off);
    if (d < best){ best = d; along = run + h * length(ab); away = off / max(d, 1e-4); }
    run += length(ab);
  }
  return vec4(best, along, away);
}
vec3 stoneColor(float k, float j){
  vec3 c = k < 0.3 ? vec3(0.085, 0.045, 0.034) : k < 0.68 ? vec3(0.2, 0.078, 0.038) : k < 0.95 ? vec3(0.23, 0.095, 0.046) : vec3(0.27, 0.16, 0.1);
  return c * (0.78 + 0.44 * j);
}
void stoneLayer(vec2 wp, float ang, float cell, float keep, vec2 radius, uint lay, float foot, inout vec4 top, inout vec2 grad, inout vec2 sc){
  float fade = 1.0 - smoothstep(0.35, 1.1, foot / radius.y);
  if (fade <= 0.0 || keep <= 0.0) return;
  float ca = cos(ang), sa = sin(ang); mat2 M = mat2(ca, sa, -sa, ca);
  vec2 q = M * wp, s = M * SUNXZ;
  ivec2 own = ivec2(floor(q / cell));
  ivec2 base = ivec2(floor((q + s * cell * 0.6) / cell - 0.5));
  for (int k = 0; k < 5; k++){
    ivec2 id = k < 4 ? base + ivec2(k & 1, k >> 1) : own;
    if (k == 4 && all(greaterThanEqual(own, base)) && all(lessThanEqual(own, base + 1))) break;
    vec4 a = hashI4(uvec4(uvec2(id + 16384), lay, 1u));
    if (a.x > keep) continue;
    float size = mix(radius.x, radius.y, a.y * a.y * a.y);
    vec2 c = (vec2(id) + 0.5 + (a.zw - 0.5) * max(1.0 - 2.7 * size / cell, 0.0)) * cell;
    vec2 dr = q - c;
    float along = -dot(dr, s), side = abs(dr.x * s.y - dr.y * s.x), reach = size * 1.5;
    if (side > reach || along < -reach || along > reach + size * 5.0) continue;
    vec4 b = hashI4(uvec4(uvec2(id + 16384), lay, 2u));
    float t = b.x * 6.2832;
    vec2 n0 = vec2(cos(t), sin(t)), n1 = vec2(cos(t + 1.15 + 0.6 * b.y), sin(t + 1.15 + 0.6 * b.y)), n2 = vec2(cos(t + 2.25 + 0.5 * b.z), sin(t + 2.25 + 0.5 * b.z));
    vec3 h3 = size * vec3(1.0, 0.68 + 0.3 * b.w, 0.76 + 0.24 * b.y);
    float high = size * (0.45 + 0.5 * b.z);
    vec3 e = vec3(dot(dr, n0), dot(dr, n1), dot(dr, n2)), m = abs(e) / h3;
    float d = max(m.x, max(m.y, m.z));
    float aa = clamp(foot / size, 0.03, 0.6);
    float inside = (1.0 - smoothstep(1.0 - aa, 1.0 + aa, d)) * fade;
    if (inside > 0.0){
      vec2 nk = m.x >= m.y && m.x >= m.z ? n0 * sign(e.x) / h3.x : m.y >= m.z ? n1 * sign(e.y) / h3.y : n2 * sign(e.z) / h3.z;
      vec2 lq = dr / size * 1.9 + a.zw * 13.0;
      vec2 rough_ = vec2(vnoise2(lq), vnoise2(lq + 7.3)) - 0.5 + 0.5 * (vec2(vnoise2(lq * 2.7 + 3.1), vnoise2(lq * 2.7 + 9.9)) - 0.5);
      vec2 g = -nk * high * smoothstep(0.12, 0.9, d) * 1.7 + (b.xy - 0.5) * 0.55 + rough_ * 2.6 * (1.0 - smoothstep(0.3, 0.8, foot / size));
      grad = mix(grad, transpose(M) * g, inside);
      top.rgb = mix(top.rgb, stoneColor(b.w, fract(b.x * 57.0)) * (0.45 + 1.1 * vnoise2(lq * 1.6 + 1.7)), inside);
      top.a = max(top.a, inside);
    }
    if (inside < 1.0){
      sc.y = max(sc.y, (1.0 - smoothstep(1.0, 1.45, d)) * fade);
      vec3 sr = vec3(dot(s, n0), dot(s, n1), dot(s, n2)), Rr = h3 * 0.9;
      float t0 = 0.0, t1 = high * 0.9 / SUNTAN;
      for (int i = 0; i < 3; i++){
        float bb = abs(sr[i]) < 1e-3 ? 1e-3 : sr[i];
        float u = (-Rr[i] - e[i]) / bb, v = (Rr[i] - e[i]) / bb;
        t0 = max(t0, min(u, v)); t1 = min(t1, max(u, v));
      }
      float soft = max(foot, size * 0.12);
      sc.x = max(sc.x, smoothstep(-0.3 * soft, soft, t1 - t0) * fade * (1.0 - inside));
    }
  }
}
vec3 plates(vec2 q){
  vec2 i = floor(q), f = fract(q);
  float d1 = 8.0, d2 = 8.0; vec2 id = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    vec2 g = vec2(float(x), float(y));
    vec3 h = hashI3(ivec3(ivec2(i + g) + 4096, 41));
    vec2 r = g + h.xy - f; float d = dot(r, r);
    if (d < d1){ d2 = d1; d1 = d; id = h.zy; } else if (d < d2) d2 = d;
  }
  return vec3(sqrt(d2) - sqrt(d1), id);
}
Surface fxSplat(vec3 p, vec3 ng, vec3 dpdx, vec3 dpdy){
  float r = length(p.xz);
  float foot = sqrt(length(dpdx) * length(dpdy));
  vec4 ea, eb, ec;
  vec2 euv = (p.xz - vec2(${gf(ENV_MAP.x)}, ${gf(ENV_MAP.z)})) / ${gf(ENV_MAP.size)};
  if (all(greaterThan(euv, vec2(0.001))) && all(lessThan(euv, vec2(0.999)))){
    float lod = max(0.0, log2(foot * ${gf(ENV_MAP.res / ENV_MAP.size)}) - 0.5);
    ea = textureLod(uEnvA, euv, lod); eb = textureLod(uEnvB, euv, lod); ec = textureLod(uEnvC, euv, lod);
  } else { aegisFields(p.xz, ea, eb); ec = aegisMarks(p.xz); }
  float wob = ea.x;
  float level = smoothstep(0.74, 0.92, ng.y);

  Surface s = fxGround(MAT_SHIELDSAND, p, ng, 1.0, dpdx, dpdy);
  float grain = s.albedo.r * 2.0;
  float n1 = ea.y, n2 = ea.z;
  vec3 soil = vec3(0.29, 0.11, 0.048);
  soil = mix(soil, vec3(0.45, 0.212, 0.096), smoothstep(-0.02, 0.22, n1));
  float mott = ea.w;
  soil = mix(soil, vec3(0.2, 0.08, 0.042), smoothstep(0.04, 0.26, n2 * 0.65 - n1 + 0.3 * mott) * 0.85);
  soil = mix(soil, vec3(0.55, 0.34, 0.18), smoothstep(0.16, 0.36, n2 - 0.5 * n1 + 0.35 * mott) * 0.55);
  float ash = smoothstep(0.02, 0.3, gfbm(vec3(p.xz * vec2(0.17, 0.42) + 0.25 * mott, 5.0), 4));
  soil = mix(soil, vec3(0.1, 0.07, 0.085), ash * 0.75 * smoothstep(3.9, 5.5, length(p.xz)));
  s.albedo = soil * mix(1.0, grain, 0.9);
  s.rough = 0.92;

  vec2 cm = ec.xy;

  float drift = smoothstep(-0.17, 0.29, eb.x - 0.2 * p.y) * level;
  float lee = smoothstep(-0.3, 0.8, -p.x / max(r, 1e-3) + 0.3 * wob);
  float banked = smoothstep(-0.2, 0.42, gfbm(vec3(p.xz * 0.95, 51.0), 4));
  drift = max(drift, lee * banked * 0.9 * (1.0 - smoothstep(RC + 0.2, RC + 0.95, r + 0.6 * wob)) * step(RC - 0.1, r + 0.3 * wob));
  drift = max(drift, cm.x * 0.85);
  vec2 foot0 = ec.zw;
  drift = max(drift, foot0.y * 0.9);
  if (drift > 0.001){
    s.albedo = mix(s.albedo, vec3(0.47, 0.212, 0.09) * mix(1.0, grain, 0.45), drift * 0.8);
    s.n = normalize(mix(s.n, ng, drift * 0.7));
    s.height = mix(s.height, 0.45, drift);
    const float WL = 0.11;
    vec2 wd = vec2(0.94, 0.34);
    float fr = abs(dot(dpdx.xz, wd)) + abs(dot(dpdy.xz, wd));
    float keep = drift * (1.0 - smoothstep(0.25, 0.65, fr / WL)) * smoothstep(4.7, 5.6, r);
    if (keep > 0.0) keep *= 0.7 * smoothstep(0.02, 0.32, gfbm(vec3(p.xz * 0.8, 11.0), 3));
    if (keep > 0.0){
      float along = dot(p.xz, vec2(-wd.y, wd.x));
      float ph = (dot(p.xz, wd) + eb.w
                + 0.14 * (vnoise2(vec2(dot(p.xz, wd) * 2.6, along * 3.7)) - 0.5) + 0.25 * gfbm(vec3(p.xz * 0.9, 29.0), 3)) / WL;
      float f = fract(ph);
      keep *= 0.15 + 1.05 * smoothstep(0.25, 0.75, vnoise2(vec2(floor(ph) * 13.17, along * 2.1)));
      float u = f < 0.68 ? f / 0.68 : (1.0 - f) / 0.32;
      float slope = (f < 0.68 ? 1.0 / 0.68 : -1.0 / 0.32) * 6.0 * u * (1.0 - u) * 0.026;
      s.n = normalize(s.n - vec3(wd.x, 0.0, wd.y) * slope * keep);
      s.albedo *= 1.0 + 0.065 * (u - 0.5) * keep;
    }
  }

  float bed = smoothstep(0.07, 0.28, eb.y) * (1.0 - drift * 0.85) * level;
  if (bed > 0.001){
    Surface b = fxGround(MAT_ROCK, p, ng, 0.9, dpdx, dpdy);
    float tex = clamp(0.35 + luma(b.albedo) * 3.2, 0.55, 1.5);
    vec2 q = p.xz * 2.1 + 0.35 * vec2(gfbm(vec3(p.xz * 2.0, 1.0), 3), gfbm(vec3(p.xz * 2.0, 7.0), 3));
    vec3 pl = plates(q);
    float jw = max(0.045, foot * 2.1);
    float joint = (1.0 - smoothstep(jw * 0.35, jw, pl.x)) * min(1.0, 0.07 / jw) * smoothstep(-0.18, 0.12, gfbm(vec3(p.xz * 0.45, 13.0), 3));
    b.albedo = mix(vec3(0.35, 0.152, 0.072), vec3(0.45, 0.232, 0.12), pl.y) * tex * (1.0 - 0.34 * joint);
    b.n = normalize(b.n + vec3(pl.y - 0.5, 0.0, pl.z - 0.5) * 0.22 * (1.0 - smoothstep(0.02, 0.08, foot)));
    b.ao *= 1.0 - 0.34 * joint;
    b.height = 0.72 - 0.4 * joint;
    s = fxLerp(s, b, bed * 0.92);
  }

  float track = 9.0;
  if (p.z > 3.2 && abs(p.x) < 5.0){
    vec4 rw = road(p.xz + vec2(wob, gfbm(vec3(p.xz * 2.0, 6.0), 3)) * 0.07);
    track = rw.x;
    float bedR = 1.0 - smoothstep(0.3, 0.5, rw.x);
    if (bedR > 0.0 || rw.x < 0.62){
      s.albedo = mix(s.albedo, vec3(0.34, 0.165, 0.085) * mix(1.0, grain, 0.55), bedR * 0.8);
      s.n = normalize(mix(s.n, ng, bedR * 0.75));
      float u = rw.x;
      float g1 = exp(-sq((u - 0.17) / 0.05)), g2 = exp(-sq((u - 0.265) / 0.03)), g3 = exp(-sq((u - 0.45) / 0.07));
      float dh = -0.016 * g1 * (-2.0 * (u - 0.17) / 0.0025) + 0.009 * g2 * (-2.0 * (u - 0.265) / 0.0009) + 0.018 * g3 * (-2.0 * (u - 0.45) / 0.0049);
      float worn = smoothstep(-0.22, 0.28, gfbm(vec3(p.xz * 1.25, 23.0), 4));
      float fill = smoothstep(0.02, 0.3, gfbm(vec3(p.xz * 0.8 + 3.0, 29.0), 3));
      dh *= 0.2 + 0.8 * worn * (1.0 - 0.6 * fill);
      float fw = 1.0 - smoothstep(0.02, 0.07, foot);
      s.n = normalize(s.n - vec3(rw.z, 0.0, rw.w) * dh * fw);
      float tread = smoothstep(0.32, 0.68, abs(fract(rw.y * 12.0 + abs(u - 0.17) * 9.0 + 0.45 * gnoise(vec3(p.xz * 6.0, 0.5))) - 0.5) * 2.0);
      float cleats = g1 * (1.0 - smoothstep(0.02, 0.045, foot)) * smoothstep(-0.12, 0.24, gfbm(vec3(p.xz * 3.3 + 8.0, 41.0), 3));
      s.albedo *= 1.0 - (g1 * 0.14 + cleats * 0.34 * tread) * (0.25 + 0.75 * worn) * (1.0 - 0.75 * fill);
      s.n = normalize(s.n + vec3(rw.z, 0.0, rw.w) * cleats * (tread - 0.5) * 0.25 * worn);
      s.albedo *= 1.0 + 0.14 * (g2 + g3) * (1.0 - bedR) * worn;
      s.height = mix(s.height, 0.4, bedR);
    }
  }

  float amount = smoothstep(4.55, 5.3, r) * smoothstep(0.42, 0.66, track)
               * (1.0 - 0.75 * drift) * (1.0 - 0.45 * bed) * level * (1.0 - cm.x) * step(foot, 0.18);
  amount *= 0.18 + 1.15 * smoothstep(-0.2, 0.26, eb.z);
  if (amount > 0.01){
    vec4 top = vec4(0.0); vec2 grad = vec2(0.0), sc = vec2(0.0);
    stoneLayer(p.xz, 2.93, 0.055, 0.6 * amount, vec2(0.008, 0.022), 3u, foot, top, grad, sc);
    stoneLayer(p.xz, 1.71, 0.16, 0.6 * amount, vec2(0.018, 0.062), 2u, foot, top, grad, sc);
    stoneLayer(p.xz, 0.37, 0.5, 0.34 * amount, vec2(0.04, 0.16), 1u, foot, top, grad, sc);
    s.ao *= 1.0 - 0.4 * sc.y * (1.0 - top.a);
    s.albedo *= 1.0 - 0.15 * sc.y * (1.0 - top.a);
    if (top.a > 0.0){
      vec3 sn = normalize(vec3(-grad.x + ng.x, 1.0, -grad.y + ng.z));
      s.n = normalize(mix(s.n, sn, top.a));
      s.albedo = mix(s.albedo, top.rgb * mix(1.0, grain, 0.65), top.a);
      s.height = mix(s.height, 0.86, top.a);
      s.rough = mix(s.rough, 0.8, top.a);
      s.ao = mix(s.ao, 1.0, top.a);
    }
    gStoneShade = sc.x * (1.0 - top.a) * level * (1.0 - 0.75 * smoothstep(0.012, 0.04, foot));
  }

  if (r > 4.0){
    s.albedo *= 1.0 - 0.3 * cm.x;
    s.albedo = mix(s.albedo, vec3(0.45, 0.22, 0.12) * (0.45 + 0.6 * grain), cm.y * 0.6);
  }

  s.ao *= 1.0 - 0.5 * foot0.x;
  s.albedo *= 1.0 - 0.18 * foot0.x * (1.0 - foot0.y);

  float work = gfbm(vec3(p.xz * 0.55, 17.0), 4);
  float graded = smoothstep(RC + 0.02, RC + 0.3, r) * (1.0 - smoothstep(4.1, 5.4, r + 1.4 * work + 0.25 * wob));
  if (graded > 0.001){
    s.n = normalize(mix(s.n, ng, graded * 0.5));
    s.albedo = mix(s.albedo, vec3(0.34, 0.16, 0.085) * mix(1.0, grain, 0.6), graded * 0.45 * (1.0 - lee) * smoothstep(-0.2, 0.22, work));
    gStoneShade *= 1.0 - graded;
  }
  if (r > 4.2 && r < 16.0){
    vec2 q = p.xz + 0.12 * vec2(wob, gfbm(vec3(p.xz * 1.3, 31.0), 3));
    float d1 = min(min(segD(q, vec2(-1.3, 5.4), vec2(0.7, 6.3)), segD(q, vec2(0.7, 6.3), vec2(3.3, 6.0))), segD(q, vec2(3.3, 6.0), vec2(8.5, 3.2)));
    float d2 = min(min(segD(q, vec2(-2.3, 7.0), vec2(-4.4, 6.4)), segD(q, vec2(-4.4, 6.4), vec2(-6.0, 4.2))), segD(q, vec2(-6.0, 4.2), vec2(-10.0, 3.1)));
    float d = min(d1, d2);
    if (d < 0.3){
      float u = abs(d - 0.11);
      float rut = exp(-sq(u / 0.032));
      float tread = smoothstep(0.3, 0.7, abs(fract(dot(q, vec2(5.3, 3.1))) - 0.5) * 2.0);
      float worn = 0.35 + 0.65 * smoothstep(-0.2, 0.2, gfbm(vec3(p.xz * 0.9, 41.0), 3));
      s.albedo *= 1.0 - (0.16 + 0.1 * tread) * rut * worn;
      s.albedo *= 1.0 + 0.1 * exp(-sq((d - 0.2) / 0.035)) * worn;
      s.n = normalize(mix(s.n, ng, 0.6 * (1.0 - smoothstep(0.1, 0.22, d))));
    }
  }

  float flatness = ng.y > 0.975 ? 1.0 : smoothstep(0.7, 0.92, ng.y + 0.09 * gfbm(p * 0.9, 3));
  if (flatness < 0.999){
    Surface c = fxTriplanar(MAT_ROCK, p, ng, 1.1, dpdx, dpdy);
    if (r > 26.0) c = fxLerp(c, fxTriplanar(MAT_ROCK, p, ng, 5.3, dpdx, dpdy), smoothstep(26.0, 42.0, r) * 0.7);
    float bend = 11.0 * gfbm(vec3(p.xz * 0.055, 11.0), 4) + 2.0 * gfbm(vec3(p.xz * 0.12, 3.0), 3);
    float run = (p.x + p.z) * 0.085;
    float sharp = 1.0 - smoothstep(0.015, 0.06, foot);
    float thick = vnoise2(vec2(p.y * 1.25 + bend * 0.3, 3.0 + run));
    float band = mix(0.5, vnoise2(vec2(p.y * 4.5 + bend, 7.0 + run)), 1.0 - 0.7 * smoothstep(0.035, 0.1, foot));
    float fine = mix(0.5, vnoise2(vec2(p.y * 17.0 + bend * 2.6 + 4.0 * gfbm(vec3(p.xz * 0.5, 4.0), 3), 2.0 + run * 2.7)), sharp);
    vec3 tint = mix(vec3(0.6, 0.3, 0.24), vec3(1.2, 0.72, 0.48), smoothstep(0.25, 0.75, thick * 0.65 + band * 0.35));
    tint = mix(tint, vec3(1.35, 0.98, 0.7), smoothstep(0.74, 0.86, thick) * 0.55);
    c.albedo *= tint * (0.74 + 0.52 * fine);
    float streak = smoothstep(0.08, 0.45, gnoise(vec3((p.x + p.z * 0.6) * 2.3, p.y * 0.22, (p.z - p.x * 0.6) * 2.3)));
    c.albedo *= 1.0 - 0.45 * streak * saturate(1.0 - ng.y * 1.4) * (1.0 - 0.65 * smoothstep(0.03, 0.09, foot));
    s = fxBlend(c, s, flatness);
    gStoneShade *= flatness;
  }

  float away = smoothstep(22.0, 34.0, r) * smoothstep(0.9995, 0.985, ng.y);
  if (away > 0.001){
    float bend2 = 5.0 * gfbm(vec3(p.xz * 0.05, 21.0), 3) + 1.2 * gfbm(vec3(p.xz * 0.23, 7.0), 3);
    float bed = vnoise2(vec2(p.y * 2.3 + bend2, 5.0 + (p.x + p.z) * 0.03)), ledge = smoothstep(0.56, 0.72, vnoise2(vec2(p.y * 4.6 + bend2 * 2.1, 9.0)));
    float flute = smoothstep(-0.3, 0.3, gfbm(vec3(p.x * 0.55, p.y * 0.12, p.z * 0.55), 3));
    s.albedo *= mix(vec3(1.0), mix(vec3(0.89, 0.86, 0.86), vec3(1.1, 1.03, 0.95), bed) * (1.0 - 0.12 * ledge) * (0.7 + 0.54 * flute), away);
  }

  float inside = 1.0 - smoothstep(RC - 0.6, RC + 0.32, r + 0.3 * wob);
  if (inside > 0.001){
    Surface c = fxGround(MAT_CONCRETE, p, ng, 0.8, dpdx, dpdy);
    c.albedo *= vec3(1.3, 1.08, 0.86);
    vec2 cell = p.xz / 0.9 + vec2(0.13, 0.31), g = abs(fract(cell) - 0.5) * 0.9;
    float joint = smoothstep(0.421, 0.445, max(g.x, g.y)) * smoothstep(-0.12, 0.3, gfbm(vec3(p.xz * 2.3, 61.0), 3));
    c.albedo *= (0.84 + 0.3 * hashI3(ivec3(ivec2(floor(cell)), 3)).x) * (1.0 - 0.34 * joint);
    c.ao *= 1.0 - 0.2 * joint;
    float slab = 1.0 - smoothstep(2.3, 3.2, r + 0.75 * gfbm(vec3(p.xz * 0.8, 9.0), 4) + 0.3 * gfbm(vec3(p.xz * 3.1, 19.0), 3));
    Surface ground = s;
    ground.albedo *= 0.9; ground.n = normalize(mix(s.n, ng, 0.6));
    c = fxLerp(ground, c, slab);
    float wide = textureLod(uAO, p.xz / 24.0 + 0.5, 4.0).r, near = textureLod(uAO, p.xz / 24.0 + 0.5, 1.0).r;
    float streaks = smoothstep(-0.08, 0.3, gfbm(vec3(p.x * 1.1 + 0.4 * p.z, p.z * 2.7, 4.0), 4));
    float bank = saturate(smoothstep(0.01, 0.1, wide) * (1.0 - smoothstep(0.05, 0.4, near)) * (0.55 + 0.9 * streaks) + streaks * 0.35 * smoothstep(1.4, 3.6, r) + 0.45 * streaks * smoothstep(0.9, 0.2, abs(slab - 0.5) * 2.0));
    c.albedo = mix(c.albedo, soil * mix(1.0, grain, 0.7), bank * 0.85);
    c.n = normalize(mix(c.n, ng, bank * 0.5));
    vec2 q = p.xz + 0.07 * vec2(wob, gfbm(vec3(p.xz * 2.0, 6.0), 3));
    float trk = min(min(segD(q, vec2(-0.45, 3.4), vec2(-0.85, 2.3)), segD(q, vec2(-0.85, 2.3), vec2(-1.45, 1.35))),
                    min(segD(q, vec2(-0.85, 2.3), vec2(0.0, 1.7)), segD(q, vec2(0.0, 1.7), vec2(0.75, 0.75))));
    float tread = step(0.5, fract(dot(q, vec2(6.0, 9.0))));
    c.albedo *= 1.0 - 0.36 * exp(-sq(abs(trk - 0.09) / 0.024)) * (0.55 + 0.45 * tread);
    s = fxLerp(s, c, inside);
    gStoneShade *= 1.0 - inside;
  }
  s.n = normalize(s.n);
  return s;
}`;

  const GROUND_MOD = `
uniform vec3 uHitP, uHitC;
uniform vec4 uOccA[${BLAST_OCC.length}];
uniform vec3 uOccB[${BLAST_OCC.length}];
uniform vec3 uOccF[${BLAST_OCC.length}];
uniform vec3 uBlN, uBlF;
uniform float uAfter;
float blastCap(vec3 p, vec3 rd, vec3 a, vec3 b, float r, float k){
  vec3 ba = b - a, oa = p - a;
  float oad = dot(oa, rd), dba = dot(rd, ba), baba = dot(ba, ba), oaba = dot(oa, ba);
  vec2 th = vec2(dba * oaba - oad * baba, oaba - oad * dba) / max(baba - dba * dba, 1e-5);
  float t = max(th.x, 1e-3);
  vec3 c = a + ba * saturate(th.y);
  float d = length(p + rd * t - c) - r;
  float s = saturate(k * d / t + 0.5);
  return mix(1.0, s * s * (3.0 - 2.0 * s), smoothstep(0.3 * r, 1.1 * r, t));
}
${FOOT}void fxGroundMod(inout Surface s, vec3 p, vec3 n, inout vec3 emission){
  float r = length(p.xz);
  float pxg = length(fwidth(p));
  vec3 v = normalize(uCamPos - p);
  float occ = textureLod(uAO, p.xz / 24.0 + 0.5, 2.2).r * step(r, 8.0);
  float under = textureLod(uAO, p.xz / 24.0 + 0.5, 0.8).r * step(r, 8.0);
  s.ao *= 1.0 - 0.75 * max(occ, under);
  s.albedo *= (1.0 - 0.45 * occ) * (1.0 - 0.4 * under);
  {
    vec2 dq = p.xz - vec2(-0.85, 1.95);
    if (dot(dq, dq) < 0.7){
      vec2 l = vec2(dq.x * ${gf(Math.cos(0.35))} - dq.y * ${gf(Math.sin(0.35))}, dq.x * ${gf(Math.sin(0.35))} + dq.y * ${gf(Math.cos(0.35))});
      float body = exp(-length(max(abs(l) - vec2(0.21, 0.15), 0.0)) / 0.085);
      float wheels = 0.0;
      for (int k = 0; k < 6; k++){
        vec2 e = (l - vec2(float(k / 2) * 0.18 - 0.18, (k % 2 == 0) ? -0.16 : 0.16)) / vec2(0.075, 0.05);
        wheels = max(wheels, exp(-dot(e, e)));
      }
      float sh = max(0.6 * body, 0.88 * wheels);
      s.albedo *= 1.0 - sh;
      s.ao *= 1.0 - 0.75 * sh;
    }
  }
  for (int i = 0; i < 6; i++){
    vec4 sc = uScorch[i];
    if (sc.w <= 0.0) continue;
    vec2 D = uScorchD[i].xy, q = p.xz - sc.xy;
    if (dot(q, q) > 49.0) continue;
    vec2 a = vec2(dot(q, D), dot(q, vec2(-D.y, D.x))) / sc.w;
    a += 0.55 * vec2(gfbm(vec3(p.xz * 1.1, 4.0), 4), gfbm(vec3(p.xz * 1.1, 14.0), 4));
    float along = a.x > 0.0 ? a.x / 2.3 : a.x / 0.6;
    float spread = 0.3 + 0.55 * saturate(a.x * 0.6);
    float fingers = gfbm(vec3(a.y / spread * 2.6, a.x * 0.5, sc.x), 4);
    float mask = smoothstep(1.15, 0.2, length(vec2(along, a.y / spread)) - fingers * 1.5);
    float rr = length(q) / sc.w;
    float az = atan(q.y, q.x + 1e-5);
    float ray = gfbm(vec3(cos(az) * 3.1, sin(az) * 3.1, sc.x * 3.0), 4);
    float speck = gfbm(vec3(p.xz * 4.6, 7.0), 3);
    float ejecta = smoothstep(2.1 + 2.4 * ray, 0.4, rr + speck * 0.6) * smoothstep(-0.2, 0.2, ray + speck * 0.7);
    float fresh = smoothstep(0.0, 0.1, sc.z) * (1.0 - smoothstep(8.5, 11.6, sc.z));
    s.albedo *= mix(vec3(1.0), vec3(0.6, 0.47, 0.45), ejecta * mix(0.45, 0.9, fresh));
    s.albedo *= 1.0 - mix(0.32, 0.78, fresh) * mask;
    s.rough = mix(s.rough, 0.9, max(mask, ejecta * 0.6));
    float em = smoothstep(0.1, 0.3, gfbm(vec3(p.xz * 3.3, 2.0), 4)) * mask * smoothstep(0.75, 0.2, s.height);
    emission += vec3(1.0, 0.25, 0.04) * em * 4.5 * exp(-sc.z * 1.1);
    emission += vec3(1.0, 0.36, 0.07) * smoothstep(0.8, 0.1, rr + speck * 0.45) * exp(-sc.z * 2.4) * 1.2;
  }
  emission += lampLights(p + n * 0.02, s.n, v, s.albedo, max(s.rough, 0.6), vec3(0.03)) * s.ao;
  ${MARKERS.map(([x, z], i) => `{ vec2 q = (p.xz - vec2(${gf(x)}, ${gf(z + 0.17)})) * vec2(1.3, 0.85); emission += (s.albedo + 0.012) * vec3(1.0, 0.52, 0.14) * ${gf([2.2, 1.8, 2.1, 1.6][i])} * exp(-dot(q, q) / 0.028) * s.ao; }`).join('\n  ')}
  emission += s.albedo * vec3(0.34, 0.19, 0.12) * smoothstep(34.0, 48.0, r) * (0.4 + 0.6 * s.ao);
  if (r > 34.0){
    float away = 1.0 - smoothstep(0.0, 0.3, dot(n, vec3(${SUN.map(gf).join(',')})));
    float bed = smoothstep(-0.25, 0.3, gfbm(vec3(p.x * 0.16, p.y * 1.3, p.z * 0.16), 4));
    emission += s.albedo * vec3(0.3, 0.16, 0.11) * away * smoothstep(34.0, 44.0, r) * (0.25 + 1.1 * bed);
  }
  for (int i = 0; i < 5; i++){
    vec4 f = uFanS[i];
    if (f.w <= 0.0) continue;
    vec2 d = p.xz - f.xy, sd2 = normalize(-vec2(${gf(SUN[0])}, ${gf(SUN[2])}));
    float al = dot(d, sd2), ac = dot(d, vec2(-sd2.y, sd2.x));
    float k = exp(-(al * al / (f.z * f.z * 3.0) + ac * ac / (f.z * f.z)) * 1.4);
    s.albedo *= 1.0 - 0.34 * f.w * k;
  }
  float d = r - RC;
  if (d < 7.0){
    float patchy = 0.45 + 1.1 * textureLod(uNoise, vec3(p.xz * 0.45, 0.2), 0.0).r;
    float spill = (d < 0.0 ? 0.01 + 0.44 * exp(d * 3.4) : 0.38 / (1.0 + d * d * 9.0) + 0.07 * exp(-d * 1.2)) * patchy;
    float face = 0.55 + 0.45 * saturate(dot(s.n, normalize(vec3(-p.x * sign(d), 0.6, -p.z * sign(d)))) + 0.2);
    if (abs(d) < 0.45){
      vec2 sq_ = p.xz * 2.3;
      float w = (textureLod(uNoise, vec3(sq_ * 0.5, 0.31), 0.0).b - 0.5) * 0.16;
      float groove = exp(-sq((d + w) / 0.055)) * smoothstep(0.32, 0.62, textureLod(uNoise, vec3(sq_ * 0.37, 0.71), 0.0).r);
      float grit = exp(-sq((d + w - 0.14) / 0.07)) * smoothstep(0.45, 0.7, textureLod(uNoise, vec3(sq_ * 1.7, 0.13), 0.0).a);
      s.albedo *= 1.0 - 0.45 * groove;
      s.albedo = mix(s.albedo, vec3(0.36, 0.22, 0.13), 0.35 * grit);
      s.rough = mix(s.rough, 0.95, groove);
    }
    vec3 spillAlb = mix(s.albedo, vec3(dot(s.albedo, vec3(0.333)) + 0.07), 0.6);
    float ang = atan(p.z, p.x);
    spill *= mix(1.0, 0.35 + 0.65 * footLive(ang, uTime), smoothstep(-0.25, 0.1, d) * (1.0 - smoothstep(1.2, 2.2, d)));
    emission += spillAlb * SHIELD_COL * spill * face * s.ao * (1.0 + uShieldFlash * 0.65);
    vec2 dirxz = p.xz / max(r, 1e-3);
    float cr = textureLod(uNoise, vec3(cos(ang) * 1.3 + 0.2, sin(ang) * 1.3, uTime * 0.25 + 0.3), 0.0).a;
    float cr2 = textureLod(uNoise, vec3(cos(ang) * 3.1 + 0.4, sin(ang) * 3.1, uTime * 0.5 + 0.8), 0.0).r;
    float wob = (textureLod(uNoise, vec3(ang * 3.023944, uTime / 3.0, 0.5), 0.0).b - 0.5) * 0.17;
    float fat = textureLod(uNoise, vec3(ang * 9.071831, uTime * 0.25, 0.9), 0.0).a;
    float lw = 0.008 + 0.03 * fat * fat, lwa = max(lw, pxg * 0.8);
    float line = exp(-sq((d + wob * 0.4) / lwa)) * (0.45 + 1.1 * fat) * (lw / lwa);
    float glow = exp(-abs(d) / 0.16);
    float boost = 1.0;
    for (int i = 0; i < 8; i++){
      vec4 f = uRingF[i];
      if (f.z <= 0.0) continue;
      float a = acos(clamp(dot(dirxz, f.xy), -1.0, 1.0));
      boost += f.z * exp(-sq(a / (0.22 + 0.25 * f.w))) * 3.0;
    }
    float fl = abs(d) < 1.4 ? footLive(ang, uTime) : 0.0;
    float live = abs(d) < 0.6 ? 0.015 + 0.985 * fl : 1.0;
    line *= live * live;
    float earth = smoothstep(0.38, 0.66, cr) * smoothstep(0.2, 0.55, cr2);
    float dustLit = exp(-abs(d) / 0.24) * (0.05 + 0.035 * cr) * (0.45 + 0.55 * patchy) * (0.06 + 0.94 * fl) * (1.0 - smoothstep(1.1, 1.4, abs(d)));
    float pool = exp(-abs(d + (patchy - 1.0) * 0.06) / 0.13) * (0.25 + 1.1 * smoothstep(0.35, 0.75, cr)) * (0.04 + 0.96 * fl);
    emission += spillAlb * SHIELD_COL * pool * 1.75 * face * s.ao * (1.0 + uShieldFlash * 0.65);
    emission += SHIELD_COL * (line * earth * 2.3 + glow * 0.008 * (0.3 + 1.4 * cr) * (0.2 + 0.8 * fl) + dustLit) * boost;
    if (d > -0.05 && d < 0.7){
      float bolt = abs(textureLod(uNoise, vec3(p.xz * 0.85, uTime * 6.0 / 12.0), 0.0).b - 0.5);
      float bw = max(0.016, pxg * 7.0);
      float arc = smoothstep(bw, 0.0, bolt) * sqrt(0.016 / bw) * exp(-max(d, 0.0) / 0.18) * smoothstep(0.6, 0.8, cr);
      emission += vec3(0.35, 0.75, 1.0) * arc * 1.1 * boost;
    }
  }
  {
    ${AFTER.map(([x, z, sz], i) => `{
      float rr = length(p.xz - vec2(${gf(x)}, ${gf(z)})) / ${gf(sz * 1.9)};
      if (rr < 2.2){
        float grain = gfbm(vec3(p.xz * 5.5, ${gf(3 + i)}), 3);
        float m = smoothstep(1.35, 0.25, rr + grain * 1.1);
        float fr_ = smoothstep(${gf(0.3 + 0.08 * i)}, ${gf(1.1 + 0.08 * i)}, uAfter) * (1.0 - smoothstep(3.9, 4.95, uAfter));
        s.albedo *= mix(vec3(1.0), mix(vec3(0.66, 0.6, 0.58), vec3(0.3, 0.26, 0.25), fr_), m);
        s.rough = mix(s.rough, 0.92, m);
        if (uAfter > 0.0){
          float bits = smoothstep(0.31, 0.53, gfbm(vec3(p.xz * 13.0 + 2.0 * vec2(gfbm(vec3(p.xz * 5.0, 1.0), 2), gfbm(vec3(p.xz * 5.0, 8.0), 2)), ${gf(9 + i)}), 3)) * smoothstep(1.25, 0.2, rr + grain * 0.7);
          float heat = smoothstep(0.3, 0.75, vnoise2(p.xz * 6.5 + ${gf(2.3 * i)}));
          float live = smoothstep(0.12, 0.3, uAfter - ${gf(0.07 * i)}) * exp(-uAfter * (0.55 - 0.35 * heat)) * (1.0 - smoothstep(4.0, 4.95, uAfter));
          float breathe = 0.7 + 0.3 * sin(uAfter * (5.0 + 4.0 * heat) + p.x * 23.0 + p.z * 17.0);
          emission += mix(vec3(0.7, 0.07, 0.005), vec3(1.0, 0.4, 0.07), heat * heat) * bits * live * breathe * (0.9 + 6.0 * heat * heat * heat);
          emission += s.albedo * vec3(1.0, 0.3, 0.05) * smoothstep(1.3, 0.25, rr) * live * 0.25;
        }
      }
    }`).join('\n    ')}
    {
      vec2 w = p.xz - vec2(${gf(Math.sin(BLAST_AZ) * (RC + 0.55))}, ${gf(Math.cos(BLAST_AZ) * (RC + 0.55))});
      vec2 o_ = vec2(${gf(Math.sin(BLAST_AZ))}, ${gf(Math.cos(BLAST_AZ))});
      float al = dot(w, o_), lat = dot(w, vec2(-o_.y, o_.x));
      if (abs(al) < 1.8 && abs(lat) < 2.2){
        float tongues = gfbm(vec3(atan(lat, al + 1.3) * 6.0, al * 1.1, 5.0), 3);
        float grain = gfbm(vec3(p.xz * 3.7, 2.0), 4);
        float e = length(vec2(al * 0.95 - 0.1, lat * 0.8)) + tongues * 0.85 + grain * 0.55;
        float m = smoothstep(1.25, 0.35, e) * smoothstep(RC - 0.05, RC + 0.15, length(p.xz));
        float fresh = smoothstep(0.25, 1.5, uAfter) * (1.0 - smoothstep(3.9, 4.95, uAfter));
        s.albedo *= mix(vec3(1.0), mix(vec3(0.62, 0.56, 0.55), vec3(0.4, 0.34, 0.33), fresh), m);
        float charred = smoothstep(0.1, 0.7, m) * fresh * (0.6 + 0.4 * smoothstep(0.35, 0.7, grain + tongues * 0.6));
        s.albedo = mix(s.albedo, vec3(0.04, 0.028, 0.022) * (0.4 + 1.4 * smoothstep(0.3, 0.75, grain)) + vec3(0.09, 0.066, 0.05) * smoothstep(0.52, 0.8, gfbm(vec3(p.xz * 11.0, 21.0), 3)), charred * 0.72);
        s.rough = mix(s.rough, 0.93, m);
        s.ao *= 1.0 - 0.18 * charred;
        gStoneShade = max(gStoneShade, 0.3 * charred);
        float warm = gfbm(vec3(p.xz * 3.1, 14.0), 3);
        vec2 jig = 1.7 * vec2(gfbm(vec3(p.xz * 6.0, 2.0), 2), gfbm(vec3(p.xz * 6.0, 9.0), 2));
        float bits = smoothstep(0.41, 0.6, gfbm(vec3(p.xz * 14.0 + jig, 4.0), 3)) * m * smoothstep(-0.2, 0.25, warm);
        emission += mix(vec3(0.6, 0.06, 0.004), vec3(1.0, 0.38, 0.06), smoothstep(0.05, 0.4, warm)) * bits * smoothstep(0.05, 0.25, uAfter) * exp(-max(uAfter, 0.0) * 0.4) * (1.0 - smoothstep(4.0, 4.95, uAfter)) * (0.7 + 4.5 * smoothstep(0.18, 0.48, warm));
      }
    }
  }
  if (uHitC.r + uHitC.g + uHitC.b > 1.0){
    vec3 L = uHitP - p; float D = length(L); vec3 ld = L / D;
    float vis = 1.0, k = D / 0.34;
    for (int i = 0; i < 8; i++){
      vec2 q = p.xz - uOccA[i].xz;
      if (dot(q, q) > 20.0) continue;
      vis *= blastCap(p, ld, uOccA[i].xyz, uOccB[i], uOccA[i].w, k);
    }
    if (vis < 0.999) emission -= s.albedo * (1.0 - s.metal) * (0.75 / PI) * max(dot(s.n, ld), 0.0) * uHitC / (D * D + 0.81) * (1.0 - vis) * mix(1.0, s.ao, 0.5);
  }
  if (uBlN.r > 0.05){
    vec3 L = vec3(${BLAST_P.map(gf).join(', ')}) - p;
    float D = length(L); vec3 ld = L / D;
    float vis = 1.0, k = D / 0.42;
    for (int i = 0; i < ${BLAST_OCC.length}; i++){
      vec2 q = p.xz - uOccF[i].xy;
      if (dot(q, q) > uOccF[i].z) continue;
      vis *= blastCap(p, ld, uOccA[i].xyz, uOccB[i], uOccA[i].w, k);
    }
    if (vis < 0.999){
      vec3 L2 = vec3(${BLAST_Q.map(gf).join(', ')}) - p; float d2 = dot(L2, L2);
      vec3 lost = max(dot(s.n, ld), 0.0) * uBlN / (D * D + 0.3025)
        + 0.7 * max(dot(s.n, L2) / sqrt(d2), 0.0) * uBlF / (d2 + 6.76);
      emission -= s.albedo * (1.0 - s.metal) * (0.95 / PI) * lost * (1.0 - vis) * mix(1.0, s.ao, 0.5);
    }
  }
}`;

  const FINS = [
    [-12.6, -12.0, 2.3, 0.1, 'slab', [1.02, 2.3, 1.0], -2.0, 1], [-11.0, -14.6, 1.9, 0.08, 'slab', [1.1, 2.0, 1.1], 1.35, 1],
    [-14.6, -10.6, 1.5, 0.22, 'slab', [0.95, 1.9, 1.1], 0.45, 0], [-9.6, -16.6, 0.95, -0.14, 'block', [1.3, 1.08, 1.35], -0.75, 1],
    [13.0, -16.5, 2.25, 0.18, 'outcrop', [0.8, 1.55, 0.9], 1.9, 2], [11.2, -18.6, 1.4, 0.45, 'block', [0.52, 2.0, 1.35], 0.95, 1],
    [-8.0, -40, 4.6, 0.12, 'outcrop', [0.85, 1.4, 0.95], 3.62, 0], [-3.2, -43, 3.2, 0.14, 'slab', [1.05, 1.55, 1.2], 0.4, 2], [1.0, -45, 2.4, -0.18, 'block', [0.85, 1.5, 0.7], 0.75, 0],
  ];
  const finSpec = ([x, z, size, , kind, squash, yaw, variant], i) => ({
    kind, pos: [x, z], scale: size, squash, yaw, tilt: 0, sink: 0.24, variant, tint: i % 3 === 0 ? [1.06, 0.9, 0.82] : i % 3 === 1 ? [0.88, 0.76, 0.76] : [1.0, 0.94, 0.86],
    ...(kind === 'block' || kind === 'slab' ? { strata: -1.15 } : {}),
    ...(i >= 6 ? { lod: 0, texScale: 0.6, strata: kind === 'block' || kind === 'slab' ? -1.6 : 1.6 } : { lod: 0, texScale: 0.46, ...(i < 4 ? { strata: -2.2 } : {}) }),
  });
  const SUNK = [[[0.95, 1.12, 1.0], 1.2, 1], [[1.05, 0.95, 1.0], 1.35, 2]];
  const finRocks = () => FINS.map((f, i) => {
    if (i >= SUNK.length) return finSpec(f, i);
    const [x, z, size] = f, [squash, yaw, variant] = SUNK[i];
    return { ...finSpec([x, z, size, 0, 'outcrop', squash, yaw, variant], i), pos: [x, -200, z] };
  });
  const standFins = (rocks) => SUNK.forEach((_, i) => {
    const spec = finSpec(FINS[i], i);
    rocks.add(spec.kind, { ...spec, fixed: true, apron: false, talus: false });
  });
  function cantFins(rocks) {
    FINS.forEach(([x, z, , lean, kind, , yaw]) => {
      const info = rocks.placed.find((o) => o.fixed && o.kind === kind && o.x === x && o.z === z);
      const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cz = Math.cos(-lean / 2), sz = Math.sin(-lean / 2);
      info.data.splice(4, 4, -sz * sy, cz * sy, sz * cy, cz * cy);
    });
  }
  const JOINTS = [
    [0.12, 0.2, 0.86, [0.95, 1.15, 0.75], 0.55], [0.47, 0.06, 0.62, [1.1, 0.8, 0.8], -0.45], [0.79, 0.22, 0.78, [0.8, 1.25, 0.8], 0.3],
    [0.31, 0.95, 0.4, [1.15, 0.8, 1.0], 0.9], [0.58, 0.72, 0.28, [1.2, 0.75, 0.9], -0.7], [0.94, 0.55, 0.38, [1.0, 0.85, 1.2], 0.4],
    [0.24, -0.8, 0.44, [1.1, 0.8, 0.9], 0.5], [0.63, -0.9, 0.3, [0.9, 0.9, 1.1], -0.4],
  ];
  function jointFins(rocks) {
    const [fx, fz, , , , , yaw] = FINS[0], A = [-12.03, -9.16], B = [-10.08, -13.43], N = [0.909, 0.416];
    const ledge = rocks.placed.find((o) => o.fixed && o.kind === 'slab' && o.x === fx && o.z === fz);
    JOINTS.forEach(([s, out, scale, squash, dy], i) => {
      const x = A[0] + (B[0] - A[0]) * s + N[0] * out, z = A[1] + (B[1] - A[1]) * s + N[1] * out, onTop = out < 0;
      rocks.add('block', {
        pos: onTop ? [x, ledge.top - 0.3 + 0.3 * scale * squash[1], z] : [x, z], scale, squash, yaw: yaw + dy, variant: i % 3,
        tilt: out > 0.5 || onTop ? 0.45 : 0.08, sink: out > 0.5 ? 0.3 : 0.12, tint: [1.03 - 0.04 * (i % 3), 0.87, 0.8],
        strata: -2.2, texScale: 0.6, lod: 0, fixed: true, apron: false, talus: false,
      });
    });
  }
  const FEET = [[-12.3, -12.4, 2.6], [-10.2, -15.8, 1.9], [12.4, -17.4, 2.6], [-19, -20, 4.2], [18.5, -23, 4.2], [-3, -41.5, 4.5], [-25, -39, 6.0], [23, -43, 6.5]];
  const feetScatter = () => FEET.flatMap(([x, z, r], i) => [
    { kind: 'block', center: [x, z], count: 9, ring: [r * 0.5, r * 1.25], scale: [r * 0.05, r * 0.14], cluster: 3, spread: 1.6, spacing: 0.25, squash: [1.2, 0.62, 1.0], sink: 0.42, tilt: 0.55, tint: [0.6, 0.45, 0.4] },
    { kind: 'scree', center: [x, z], count: i < 3 ? 46 : 26, ring: [r * 0.55, r * 1.7], scale: [0.05, 0.16], cluster: 7, spread: 5, tint: [0.64, 0.49, 0.43] },
  ]);
  function placeNear(rocks) {
    NEAR_BLOCKS.forEach(([x, z, s, v], i) => rocks.add(i < 2 ? 'boulder' : 'block', { pos: [x, z], scale: s * (i < 2 ? 0.76 : 0.82), variant: i < 2 ? 3 + i : v, tint: ROCK_TINTS[i % 3], fixed: true, squash: i < 2 ? [1.18, 0.76, 0.94] : [1.25, 0.66, 0.95], sink: 0.36, tilt: 0.55, texScale: 0.85 }));
    rocks.add('slab', { pos: [-3.2, 5.9], scale: 0.35, variant: 1, fixed: true, sink: 0.22 });
    NEAR_STONES.forEach(([x, z, s], i) => rocks.add(s >= 0.16 ? 'boulder' : 'stone', { pos: [x, z], scale: s * (s >= 0.16 ? 0.76 : 0.85), variant: i % 6, tint: ROCK_TINTS[(i * 2 + 1) % 3], fixed: true, squash: [1.2, 0.76, 0.9], sink: 0.34, tilt: 0.55, texScale: 0.85 }));
    const Q = FX.rng(3301);
    for (const [x, z, s] of ROCK_FEET) {
      for (let i = 0; i < 6; i++) {
        const a = Q() * Math.PI * 2, d = s * (1.05 + 1.1 * Q() * Q());
        rocks.add(i < 2 ? 'stone' : 'scree', { pos: [x + Math.cos(a) * d, z + Math.sin(a) * d], scale: s * (0.07 + 0.16 * Q() * Q()), variant: Math.floor(Q() * 4), fixed: true, sink: 0.2 });
      }
    }
    const R = FX.rng(9127);
    for (const [cx, cz, cr] of CRATERS.filter((c) => c[2] < 2 && Math.hypot(c[0], c[1]) < 22)) {
      const n = 4 + Math.floor(R() * 5);
      for (let i = 0; i < n; i++) {
        const a = R() * Math.PI * 2, d = cr * (1.0 + 0.85 * R() * R()), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        if (Math.hypot(x, z) < 5.0 || (z > 3.2 && x > -3.4 && x < 0.4)) continue;
        R();
        rocks.add('stone', { pos: [x, z], scale: 0.035 + 0.1 * R() * R(), variant: 2 * Math.floor(R() * 3), fixed: true, sink: 0.18 });
      }
    }
    const M = FX.rng(2063);
    const clear = (x, z) => PIPE_PATH.slice(1, 7).every(([bx, bz], i) => {
      const [ax, az] = PIPE_PATH[i], u = FX.clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1);
      return Math.hypot(x - ax - (bx - ax) * u, z - az - (bz - az) * u) > 0.9;
    });
    for (const [cx, cz, cr] of CRATERS.filter((c) => c[2] >= 2)) {
      for (let i = 0; i < 26; i++) {
        const a = M() * Math.PI * 2, d = cr * (0.92 + 0.7 * M() * M()), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        const sc = 0.06 + 0.3 * M() * M() * M(), v = Math.floor(M() * 4);
        if (Math.hypot(x, z) < 6.0 || !clear(x, z)) continue;
        rocks.add(sc > 0.18 ? 'boulder' : sc >= 0.14 ? 'block' : 'stone', { pos: [x, z], scale: sc, variant: sc < 0.14 ? (v % 3) * 2 : v, fixed: true, squash: [1.15, 0.7, 1.0], sink: 0.28, tilt: 0.5, lod: sc < 0.25 ? 1 : 0 });
      }
    }
  }
  const PIPE_PATH = [[14.5, 3.0], [11.4, -3.6], [9.7, -10], [8.0, -18], [9.4, -26], [11.6, -32], [15.8, -38.5], [21, -45], [28, -55]];
  const PIPE_CLEAR = PIPE_PATH.slice(0, 7).flatMap(([x, z], i) => [[x, z, 0.9], [(x + PIPE_PATH[i + 1][0]) / 2, (z + PIPE_PATH[i + 1][1]) / 2, 0.9]]);
  const WORLD = () => ({
    preset: 'alien',
    sky: {
      sunDir: SUN, sun: [5.1, 2.6, 1.45], ...SKY_LOOK, below: [0.14, 0.075, 0.05],
      ambSky: [0.16, 0.19, 0.245], ambGround: [0.17, 0.095, 0.066],
      air: { haze: 1.8, dust: 1, warm: 0.9, elevation: 3, albedo: 0.3, gain: 0.36 }, weather: { kind: 'cumulus', cover: 0.36, seed: 7, high: 0.55, scraps: 0, rough: 0.7 },
      cloudCol: [0.2, 0.17, 0.15], cloudType: 'stratocu', clouds: 0.26, cirrus: 0.5, cloudBank: 0.45, cloudScale: 1.45, cloudSunY: 0.02, cloudSun: 1.08, cloudSeed: 3,
      stars: 0, galaxy: 0,
      ridge: [0.085, 0.05, 0.0, 0.68], ridgeCol: [0.09, 0.052, 0.048], ridgeStyle: 'mesa', ridgeSeed: 4, ridgeAmb: [0.34, 0.25, 0.34], fog: [AIR.density, AIR.falloff, 0, 0.85], exposure: 1.05,
      plain: [0.2, 0.085, 0.048], plainB: [0.34, 0.17, 0.09], wood: [0.1, 0.05, 0.035], forest: 0.0, lakes: 0,
      planet: null,
    },
    materials: ['metalplate', 'rust', 'concrete', 'basalt', 'rock', 'shieldsand'],
    shadowRadius: 34, shadowCenter: [6, 0, -19.5],
    terrain: { size: 500, inner: 28, grid: 512, mapRes: 1536, height: HEIGHT, splat: SPLAT, mod: GROUND_MOD + GROUND_SHADOW, layers: { base: 'shieldsand', cliff: 'rock' }, macro: 0.16 },
    clutter: { center: [0, 6.5], radius: 9.5, count: 3200, size: [0.024, 0.13], stone: 'rock', seed: 41, avoid: [[0, 0, 4.2]] },
    rocks: {
      style: 'iron', dirtColor: [0.21, 0.103, 0.058], density: 0.7, stage: 6.2, seed: 5, tint: [1.02, 0.86, 0.8], strata: 1.15,
      avoid: [[-1.0, 5.0, 0.7], [-2.3, 7.5, 0.8], [-2.4, 10.5, 1.2]],
      place: [
        ...finRocks(),
        { kind: 'outcrop', pos: [-19, -20], scale: 3.8, variant: 0, tint: [0.92, 0.8, 0.78], lod: 0 },
        { kind: 'outcrop', pos: [18.5, -23], scale: 3.8, variant: 1, squash: [1.0, 1.15, 1.0], lod: 0 }, { kind: 'block', pos: [9.6, -18.0], scale: 1.1, variant: 1, lod: 0 },
        { kind: 'cliff', pos: [-27, -43], scale: 8.5, yaw: -0.3, tint: [1.12, 0.96, 0.88], texScale: 0.55, strata: 1.6, lod: 0, apron: false }, { kind: 'cliff', pos: [26, -50], scale: 8.0, yaw: -0.15, variant: 2, texScale: 0.55, strata: 1.6, lod: 0, apron: false },
        { kind: 'outcrop', pos: [-22, -38], scale: 4.5, variant: 2, yaw: 3.1, squash: [0.88, 1.36, 0.92], texScale: 0.42, strata: 1.6, lod: 0 },
        { kind: 'outcrop', pos: [21, -41], scale: 5.0, variant: 1, squash: [0.9, 1.85, 0.92], yaw: 0.5, tint: [1.02, 0.88, 0.8], texScale: 0.4, lod: 0 },
        { kind: 'outcrop', pos: [28.5, -42], scale: 3.8, variant: 1, squash: [0.84, 1.3, 1.0], yaw: -1.1, tint: [0.88, 0.78, 0.8], texScale: 0.4, lod: 0 },
        { kind: 'block', pos: [-13.5, -33], scale: 2.1, squash: [1.7, 0.55, 1.2], yaw: 0.35, variant: 1, tilt: 0 },
        { kind: 'slab', pos: [8.5, -35.5], scale: 2.6, squash: [1.5, 0.9, 1.1], yaw: -0.6, variant: 0 },
        { kind: 'block', pos: [13.5, -31], scale: 1.3, squash: [1.6, 0.6, 1.3], yaw: 1.2, variant: 2, tilt: 0 },
        { kind: 'slab', pos: [-31, -24], scale: 3.0, squash: [1.4, 1.0, 1.1], yaw: 0.8, variant: 2 },
        ...FRAMING.map(([x, z, scale, variant, kind], i) => ({ kind, pos: [x, z], scale, variant, tint: ROCK_TINTS[(i + 1) % 3], squash: [1.18, 0.74, 1.0], sink: 0.4, tilt: 0.5, texScale: 0.9 })),
      ],
      scatter: [
        ...feetScatter(),
        { kind: 'stone', count: 26, ring: [6.4, 10], arc: [-1.1, 1.1], scale: [0.1, 0.26], bias: 1.6, cluster: 3, spread: 2.2 },
        { kind: 'block', count: 12, ring: [6.6, 10], arc: [-1.1, 1.1], scale: [0.12, 0.34], cluster: 3, spread: 1.6, spacing: 0.5, squash: [1.25, 0.64, 1.0], sink: 0.38, tilt: 0.5 },
        { kind: 'boulder', count: 22, ring: [8, 26], scale: [0.2, 0.9], cluster: 3, spread: 1.8, sink: 0.42 },
        { kind: 'slab', count: 14, ring: [8, 30], scale: [0.25, 1.1], cluster: 2 },
        { kind: 'block', count: 20, ring: [7, 20], scale: [0.12, 0.45], cluster: 4, sink: 0.4 },
        { kind: 'stone', count: 60, ring: [5.6, 20], scale: [0.05, 0.18], cluster: 4, spread: 3 },
        { kind: 'scree', count: 260, ring: [5.0, 17], scale: [0.018, 0.075], cluster: 9, spread: 7, sink: 0.48, tint: [0.78, 0.66, 0.62] },
        { kind: 'stone', count: 46, ring: [5.2, 9.5], arc: [-1.0, 1.0], scale: [0.04, 0.14], bias: 2.6, cluster: 4, spread: 2.5 },
        { kind: 'scree', count: 170, ring: [5.0, 10.5], arc: [-1.1, 1.1], scale: [0.012, 0.05], cluster: 8, spread: 8, sink: 0.52, tint: [0.76, 0.64, 0.6] },
        { kind: 'stone', count: 110, ring: [9.5, 27], scale: [0.07, 0.3], bias: 2.6, cluster: 6, spread: 4, sink: 0.3, avoid: PIPE_CLEAR },
        { kind: 'scree', count: 420, ring: [9, 22], scale: [0.03, 0.11], cluster: 12, spread: 7, sink: 0.42, tint: [0.84, 0.72, 0.68], avoid: PIPE_CLEAR },
      ],
    },
  });

  const MESH_VS = `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aData;
uniform mat4 uMat;
uniform float uTop;
out vec3 vW; out vec3 vN; out vec4 vD; out vec4 vL;
void main(){
  vW = aPos; vN = aNormal; vD = aData; vL = vec4(0.0);
  gl_Position = uTop > 0.5 ? vec4(aPos.x / 12.0, aPos.z / 12.0, 0.0, 1.0) : uMat * vec4(aPos, 1.0);
}
`;
  const CHUNK_VS = `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 iPos;
layout(location = 3) in vec4 iRot;
layout(location = 4) in vec4 iHot;
layout(location = 5) in vec4 iSeed;
uniform mat4 uViewProj;
out vec3 vW; out vec3 vN; out vec4 vD; out vec4 vL;
vec3 turn(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  vec3 h = fract(sin(vec3(12.9898, 78.233, 37.719) * (iSeed.x * 17.31 + 0.37)) * 43758.5453);
  vec3 sq_ = mix(vec3(0.5), vec3(1.45), h);
  float bump = 1.0 + 0.14 * sin(dot(aPos, 9.0 * h - 4.5) * 1.6 + h.x * 6.28);
  vec3 off = turn(iRot, aPos * sq_ * bump * iPos.w);
  if (dot(off, iHot.xyz) < 0.0) off -= iHot.xyz;
  vW = iPos.xyz + off;
  vec4 c0 = uViewProj * vec4(iPos.xyz, 1.0), c1 = uViewProj * vec4(iPos.xyz + vec3(0.0, iPos.w, 0.0), 1.0);
  float seen = c0.w > 0.05 && c1.w > 0.05 ? length(c1.xy / c1.w - c0.xy / c0.w) : 1.0;
  vN = normalize(turn(iRot, aNormal / sq_)) * clamp(seen, 0.001, 4.0);
  vD = vec4(13.0 + 0.4 * fract(h.x + h.z), aPos);
  vL = iHot;
  gl_Position = uViewProj * vec4(vW, 1.0);
}
`;
  const SHADOW_FS = `void main(){}`;
  const DEPTH_FS = `
in vec3 vW; in vec3 vN; in vec4 vD;
out vec4 o;
uniform float uTop;
void main(){ o = vec4(uTop > 0.5 ? clamp(vW.y * 4.0, 0.0, 1.0) : 1.0); }
`;
  const MESH_FS = `
#include <worldlight>
#include <color>
uniform float uTime;
uniform float uShieldFlash;
uniform float uBasePower, uSpool;
uniform vec3 uBlI;
${SKY}
${LIGHTING}
float sdRB(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
in vec3 vW; in vec3 vN; in vec4 vD; in vec4 vL;
out vec4 o;
vec3 bump(vec3 n, vec3 dpdx, vec3 dpdy, float hx, float hy){
  vec3 r1 = cross(dpdy, n), r2 = cross(n, dpdx);
  float det = dot(dpdx, r1);
  return normalize(abs(det) * n - sign(det) * (hx * r1 + hy * r2));
}
void main(){
  vec3 v = normalize(uCamPos - vW);
  vec3 ng = normalize(vN);
  if (dot(ng, v) < 0.0) ng = -ng;
  vec3 dpdx = dFdx(vW), dpdy = dFdy(vW);
  int mat = int(vD.x + 0.5);
  vec2 uv = vD.yz;
  float ao = mat == 13 ? 0.85 : mat == 7 ? 0.95 : vD.w;
  vec3 mp0 = mat == 13 ? vD.yzw * 0.45 : vW;
  Surface pl = fxTriplanar(MAT_METALPLATE, vW, ng, 0.5, dpdx, dpdy);
  Surface ru = fxTriplanar(MAT_RUST, vW, ng, 0.8, dpdx, dpdy);
  Surface cn = fxTriplanar(MAT_CONCRETE, vW, ng, 0.45, dpdx, dpdy);
  float grime = textureLod(uNoise, vW * 0.83, 0.0).r;
  float fine = textureLod(uNoise, vW * 3.7, 0.0).a;
  Surface s = Surface(vec3(0.3), ng, 0.5, 0.55, ao, 0.0);
  vec3 em = vec3(0.0);
  float dusty = 1.0;
  float murk = 0.0;
  if (mat == 0 || mat == 2 || mat == 8){
    vec2 pu = uv / vec2(0.23, 0.17);
    pu.x += 0.5 * mod(floor(pu.y), 2.0);
    vec2 cell = floor(pu), fr = fract(pu);
    vec3 h = hashI3(ivec3(cell, 5));
    vec2 ed = min(fr, 1.0 - fr) * vec2(0.23, 0.17);
    float e = min(ed.x, ed.y);
    float aa = length(fwidth(uv)) * 0.7 + 1e-4;
    float seam = (1.0 - smoothstep(0.0025 - aa, 0.0025 + aa, e)) * min(1.0, 0.004 / aa);
    vec2 rv = (ed - 0.016);
    float rivet = 1.0 - smoothstep(0.0035, 0.0035 + aa, length(rv));
    float hgt = smoothstep(0.0, 0.012, e) * 0.0035 + rivet * 0.0022;
    s.n = bump(normalize(mix(ng, pl.n, 0.18)), dpdx, dpdy, dFdx(hgt), dFdy(hgt));
    vec3 paint = mix(vec3(0.36, 0.35, 0.34), vec3(0.5, 0.47, 0.42), h.x) * (h.y > 0.86 ? 0.55 : 1.0);
    if (h.z > 0.9) paint = vec3(0.45, 0.15, 0.035);
    float chip = smoothstep(0.62, 0.74, textureLod(uNoise, vW * 2.9, 0.0).g + 0.25 * (1.0 - smoothstep(0.0, 0.02, e)));
    float streak = smoothstep(0.52, 0.8, textureLod(uNoise, vec3(uv.x * 7.0, uv.y * 0.7, 0.4), 0.0).b);
    float weep = saturate(streak * 0.9 + smoothstep(0.16, 0.0, vW.y) * 0.6) * smoothstep(0.3, 0.62, grime);
    s.albedo = paint * (0.78 + 0.45 * grime) * (0.9 + 0.2 * fine);
    s.albedo = mix(s.albedo, ru.albedo * 1.1, weep * 0.75);
    float drip = smoothstep(0.58, 0.86, textureLod(uNoise, vec3(uv.x * 23.0, uv.y * 1.4, 0.7), 0.0).r) * (1.0 - smoothstep(0.02, 0.075, fr.y * 0.17));
    float splash = smoothstep(0.2, 0.0, vW.y + 0.09 * (fine - 0.5)) * (0.55 + 0.6 * grime);
    s.albedo = mix(s.albedo, s.albedo * vec3(0.55, 0.42, 0.34), drip * 0.7);
    s.albedo = mix(s.albedo, vec3(0.3, 0.15, 0.085), saturate(splash) * 0.75);
    s.albedo *= 1.0 - 0.6 * seam;
    s.rough = 0.4 + 0.25 * grime + 0.3 * weep;
    s.metal = chip * (1.0 - weep);
    s.albedo = mix(s.albedo, vec3(0.45, 0.45, 0.47), s.metal);
    s.ao = ao * (1.0 - 0.35 * seam);
    if (mat == 2){
      vec2 wc = vec2(uv.x / 0.12, uv.y / 0.13);
      vec2 wi = floor(wc), wf = fract(wc) - 0.5;
      float band = step(abs(wi.y), 0.0);
      vec3 wh = hashI3(ivec3(wi, 23));
      float frame = 1.0 - smoothstep(0.0, 0.03, sdRB(wf, vec2(0.34, 0.3), 0.14));
      float pane = 1.0 - smoothstep(-0.03, 0.0, sdRB(wf, vec2(0.27, 0.23), 0.1));
      s.albedo = mix(s.albedo, vec3(0.05, 0.05, 0.055), frame * band);
      float lit = step(wh.x, 0.6);
      float blind = 0.75 + 0.25 * step(0.0, sin(wf.y * 40.0 + wh.y * 6.0));
      em += vec3(1.0, 0.58, 0.24) * pane * band * lit * (0.3 + 1.6 * wh.y * wh.y) * blind * uBasePower;
      s.albedo = mix(s.albedo, vec3(0.02), pane * band);
      s.rough = mix(s.rough, 0.08, pane * band);
      s.n = normalize(mix(s.n, ng, pane * band));
      dusty = 1.0 - pane * band;
    }
  } else if (mat == 1){
    float rib = smoothstep(0.3, 0.5, abs(fract(uv.y * 18.0) - 0.5));
    s.albedo = mix(vec3(0.2, 0.2, 0.22) * (0.6 + 1.2 * luma(pl.albedo)), ru.albedo * 0.7, smoothstep(0.45, 0.75, grime)) * (0.75 + 0.5 * rib);
    s.n = normalize(mix(pl.n, ru.n, 0.5));
    s.rough = 0.34 + 0.4 * grime; s.metal = 0.85 * (1.0 - smoothstep(0.45, 0.75, grime));
  } else if (mat == 3){
    float pulse = 0.7 + 0.3 * sin(uTime * TAU - vW.y * 7.0);
    vec2 gq = vW.xz - vec2(0.0, -0.25);
    float seg = length(gq) < 0.48 ? smoothstep(0.14, 0.2, abs(fract(atan(gq.y, gq.x) * 7.0 / TAU + vW.y * 3.0) - 0.5)) : 1.0;
    s.albedo = vec3(0.02); em = vec3(0.1, 0.55, 1.0) * 2.1 * pulse * seg * (1.0 + uShieldFlash) * uBasePower * (1.0 + 0.7 * uSpool); dusty = 0.0;
  } else if (mat == 4){
    float blink = step(0.72, fract(uTime * 11.0 / 12.0 + uv.x));
    s.albedo = vec3(0.05, 0.0, 0.0); em = vec3(1.0, 0.06, 0.02) * (0.25 + 7.0 * blink); dusty = 0.0;
  } else if (mat == 5){
    float stripe = step(0.5, fract((uv.x + uv.y) * 11.0));
    s.albedo = mix(vec3(0.55, 0.2, 0.035), vec3(0.04), stripe) * (0.6 + 0.8 * grime);
    s.albedo = mix(s.albedo, ru.albedo, smoothstep(0.55, 0.75, fine) * 0.6);
    s.n = pl.n; s.rough = 0.5;
  } else if (mat == 6){
    vec2 g = abs(fract(uv * 13.0) - 0.5);
    s.albedo = vec3(0.012, 0.018, 0.035) + vec3(0.12) * step(0.45, max(g.x, g.y)); s.rough = 0.12; s.metal = 0.4; dusty = 0.35;
  } else if (mat == 7){
    float r = length(uv);
    vec2 au = abs(uv);
    float paint = (step(abs(au.x + au.y - 0.74), 0.022) + step(abs(au.x + au.y - 0.86), 0.022)) * step(0.22, min(au.x, au.y))
      + step(abs(uv.x), 0.028) * step(abs(uv.y), 0.2) + step(abs(uv.y), 0.028) * step(abs(uv.x), 0.2);
    s = cn; s.ao *= ao;
    s.albedo *= vec3(1.55, 1.36, 1.12) * (0.75 + 0.5 * grime);
    s.albedo = mix(s.albedo, vec3(0.55, 0.36, 0.05), saturate(paint) * smoothstep(0.25, 0.55, fine + grime * 0.3));
    s.albedo *= 1.0 - 0.5 * smoothstep(0.4, 0.05, length(uv + (vec2(grime, fine) - 0.5) * 0.45));
    vec2 j1 = uv - vec2(-0.034, 0.323), j2 = uv - vec2(0.336, -0.267);
    s.albedo *= 1.0 - 0.6 * max(exp(-dot(j1, j1) / 0.014), exp(-dot(j2, j2) / 0.014)) * (0.6 + 0.7 * grime);
    s.albedo = mix(s.albedo, vec3(0.3, 0.155, 0.085), smoothstep(0.56, 0.76, r + 0.34 * (grime - 0.5) + 0.12 * (fine - 0.5)) * 0.85);
    {
      const float SC = ${gf(Math.cos(-0.62))}, SS = ${gf(Math.sin(-0.62))};
      vec3 rad = vec3(0.34, 0.11, 0.17);
      vec3 w = vW - vec3(1.35, 0.296, 1.48), u = vec3(${SUN.map(gf).join(', ')});
      vec3 q = vec3(w.x * SC - w.z * SS, w.y, w.x * SS + w.z * SC) / rad, d = vec3(u.x * SC - u.z * SS, u.y, u.x * SS + u.z * SC) / rad;
      float tc = max(-dot(q, d) / dot(d, d), 0.0);
      float cast_ = smoothstep(1.35, 0.75, length(q + d * tc));
      float under = exp(-dot(q.xz, q.xz) * 0.9);
      s.albedo *= (1.0 - 0.5 * cast_) * (1.0 - 0.45 * under);
      s.ao *= 1.0 - 0.5 * under;
    }
    dusty = 0.5;
  } else if (mat == 9){
    s.albedo = vec3(0.1); em = vec3(1.0, 0.66, 0.3) * 3.2 * uBasePower; dusty = 0.0;
  } else if (mat == 16){
    float seam = 1.0 - smoothstep(0.002, 0.008, abs(fract(uv.x / 0.178 + 0.5) - 0.5) * 0.178);
    float worn = smoothstep(0.4, 0.6, textureLod(uNoise, vW * 0.85 + 0.37, 0.0).r);
    s.albedo = vec3(0.26, 0.22, 0.175) * (0.7 + 0.55 * grime) * (0.9 + 0.2 * fine) * (1.0 - 0.3 * seam) * mix(0.7, 1.12, worn);
    s.albedo = mix(s.albedo, ru.albedo, max(smoothstep(0.62, 0.8, grime) * 0.55, (1.0 - worn) * smoothstep(0.45, 0.65, fine) * 0.6));
    float sect = textureLod(uNoise, vec3(floor((vW.x - vW.z) * 1.3) * 0.137 + 0.05, 0.21, 0.63), 0.0).g;
    s.albedo *= 0.5 + 0.95 * smoothstep(0.25, 0.75, sect);
    s.albedo = mix(s.albedo, ru.albedo * 0.9, smoothstep(0.42, 0.28, sect));
    s.albedo *= 0.62 + 0.38 * smoothstep(-0.55, 0.25, ng.y);
    s.rough = 0.74; s.metal = 0.0; s.n = normalize(mix(ng, pl.n, 0.08)); dusty = 1.0;
  } else if (mat == 15){
    s = cn; s.ao *= ao; s.albedo *= vec3(0.85, 0.74, 0.62) * (0.75 + 0.5 * grime); dusty = 0.8;
  } else if (mat == 10){
    float ang = uv.x / max(uv.y, 0.004), rr = uv.y / 0.25;
    float seam = 1.0 - smoothstep(0.02, 0.05, abs(fract(ang * 12.0 / TAU) - 0.5) * TAU / 12.0 * uv.y * 4.0);
    seam *= step(0.05, rr);
    s.albedo = vec3(0.33, 0.3, 0.27) * (0.55 + 0.45 * smoothstep(0.0, 1.0, rr)) * (0.8 + 0.4 * grime) * (1.0 - 0.45 * seam);
    s.albedo = mix(s.albedo, ru.albedo, smoothstep(0.62, 0.8, fine) * 0.35);
    s.rough = 0.62; s.n = normalize(mix(ng, pl.n, 0.15)); dusty = 0.6;
  } else if (mat == 14){
    float k = exp(-sq((fract(uTime * 3.0 / 12.0 + uv.x) - 0.5) / 0.08));
    s.albedo = vec3(0.04, 0.0, 0.0); em = vec3(1.0, 0.07, 0.03) * (0.5 + 9.0 * k); dusty = 0.0;
  } else if (mat == 12){
    s.albedo = vec3(0.05); em = vec3(1.0, 0.45, 0.08) * (1.45 + 0.35 * fract(floor(vD.z + 0.01) * 0.618)) * (0.5 + 0.5 * uBasePower); dusty = 0.0;
  } else if (mat >= 20){
    vec3 h = hashI3(ivec3(mat, 7, 3));
    float k = h.x < 0.2 ? 0.02 : 0.25 + 0.9 * h.y;
    float fl = 0.88 + 0.12 * step(0.6, h.y) * sin(uTime * TAU * floor(7.0 + h.z * 13.0) / 12.0 + h.z * 40.0);
    s.albedo = vec3(0.02); em = vec3(0.12, 0.65, 1.0) * 1.4 * k * fl * (1.0 + uShieldFlash) * uBasePower; dusty = 0.0;
  } else if (mat == 17){
    s.albedo = vec3(0.012, 0.016, 0.022); s.rough = 0.05; s.metal = 0.0; dusty = 0.12;
    vec3 gr = reflect(-v, ng);
    em = skyGrad(normalize(vec3(gr.x, abs(gr.y) * 0.8 + 0.05, gr.z))) * (0.1 + 0.55 * pow(1.0 - saturate(dot(ng, v)), 3.0)) + vec3(0.015, 0.045, 0.06) * uBasePower;
  } else if (mat == 18){
    float seam = 1.0 - smoothstep(0.0015, 0.0045, abs(fract(uv.x / 0.082 + 0.5) - 0.5) * 0.082);
    float band = smoothstep(-0.128, -0.124, uv.x) * (1.0 - smoothstep(-0.056, -0.052, uv.x));
    s.albedo = mix(vec3(0.56, 0.54, 0.5), vec3(0.66, 0.22, 0.035), band) * (0.82 + 0.3 * grime) * (0.92 + 0.16 * fine) * (1.0 - 0.45 * seam);
    s.albedo *= 1.0 - 0.45 * smoothstep(0.45, 0.75, grime) * smoothstep(-0.14, -0.24, uv.x);
    s.albedo *= 0.82 + 0.34 * hashI3(ivec3(floor(uv.x / 0.082 + 0.5), floor(uv.y), 41)).x;
    s.albedo *= 1.0 - 0.3 * smoothstep(0.55, 0.8, textureLod(uNoise, vec3(uv.x * 9.0, uv.y * 0.6, 0.3), 0.0).b);
    s.albedo *= mix(0.45, 1.0, smoothstep(-0.55, 0.25, ng.y));
    s.n = normalize(mix(ng, pl.n, 0.12)); s.rough = 0.38 + 0.25 * grime; s.metal = 0.08; s.ao = ao; dusty = 0.3;
  } else if (mat == 19){
    s.albedo = vec3(0.02); em = vec3(0.16, 0.55, 1.0) * (2.4 + 0.5 * sin(uTime * TAU * 3.0 + uv.y * 40.0)) * uBasePower; dusty = 0.0;
  } else if (mat == 13){
    vec3 op = vD.yzw;
    float big = smoothstep(0.014, 0.04, length(vN));
    Surface b = fxTriplanar(MAT_BASALT, mp0, ng, 0.6, dpdx, dpdy);
    float vein = smoothstep(0.13, 0.0, abs(textureLod(uNoise, op * 0.55 + 0.31, 0.0).b - 0.5));
    float pit = mix(0.5, textureLod(uNoise, op * 1.3, 0.0).a, big);
    bool clod = vL.w < -0.5;
    float shade = saturate((vD.x - 13.0) / 0.4);
    s.albedo = (clod ? mix(vec3(0.17, 0.082, 0.046), vec3(0.4, 0.2, 0.1), shade) : vec3(0.22, 0.12, 0.072) * (0.7 + 0.6 * shade)) * (0.5 + 1.05 * pit); s.rough = 0.85; s.n = normalize(mix(ng, b.n, 0.6 * big));
    float lead = smoothstep(0.15, 0.95, dot(ng, vL.xyz / max(length(vL.xyz), 1e-5)));
    float side13 = smoothstep(-0.45, 0.45, op.x + 0.7 * op.y - 0.4 * op.z);
    vec3 bp = vW - vec3(${BLAST_P.map(gf).join(', ')}), bq = vec3(${BLAST_Q.map(gf).join(', ')}) - vec3(${BLAST_P.map(gf).join(', ')});
    bp -= bq * clamp(dot(bp, bq) / dot(bq, bq), 0.0, 1.0);
    murk = smoothstep(${gf(HEAVY_T)}, ${gf(HEAVY_T + 0.1)}, uTime) * (1.0 - smoothstep(8.6, 9.4, uTime)) * exp(-dot(bp, bp) * 0.12);
    float crust = mix((0.4 + 0.3 * lead) * (0.45 + 1.1 * side13), saturate(vein * 0.85 + lead * (0.3 + 1.3 * pit * pit)), big);
    s.albedo *= mix(0.55 + 0.9 * side13, 1.0, big);
    float headOn = smoothstep(0.6, 0.85, dot(vL.xyz / max(length(vL.xyz), 1e-5), v));
    float hot = max(vL.w, 0.0) * crust * (1.0 - 0.75 * murk) * (1.0 - 0.85 * headOn);
    em = blackbodyColor(950.0 + 1400.0 * hot) * hot * hot * 4.0;
    em += s.albedo * (clod ? vec3(0.24, 0.15, 0.12) : vec3(0.2, 0.15, 0.16)) * smoothstep(0.0, 0.004, length(vL.xyz)) * (1.0 - 0.9 * murk);
    float inFire = smoothstep(${gf(HEAVY_T)}, ${gf(HEAVY_T + 0.02)}, uTime) * (1.0 - smoothstep(${gf(HEAVY_T + 0.38)}, ${gf(HEAVY_T + 0.62)}, uTime)) * exp(-dot(bp, bp) * 0.22);
    em += vec3(0.55, 0.14, 0.015) * inFire * (0.6 + 0.8 * side13);
    s.albedo *= 1.0 - 0.6 * murk;
    dusty = 0.0;
  } else if (mat == 11){
    float pulse = 0.85 + 0.15 * sin(uTime * 1.5 * TAU);
    float limb = pow(saturate(dot(ng, v)), 2.0);
    float swirl = textureLod(uNoise, vW * 5.0 + vec3(0.0, -uTime, 0.0), 0.0).r;
    vec3 q = vW - vec3(0.0, 0.47, -0.25);
    float rq = length(q.xz);
    float rib = 1.0 - smoothstep(0.007, 0.012, abs(fract(atan(q.z, q.x) * 8.0 / TAU + 0.5) - 0.5) * TAU / 8.0 * rq);
    float belt = 1.0 - smoothstep(0.007, 0.012, abs(q.y - 0.085));
    float frame = max(rib * step(0.05, rq), belt);
    s.albedo = mix(vec3(0.02), vec3(0.15, 0.15, 0.17), frame); s.rough = 0.25; s.metal = frame * 0.8;
    em = mix(vec3(0.015, 0.17, 0.7), vec3(0.4, 0.85, 1.0), limb * smoothstep(0.35, 0.8, swirl)) * (0.6 + 2.6 * limb * swirl) * pulse * (1.0 + uShieldFlash * 0.7) * (1.0 - 0.93 * frame) * (0.45 + 0.55 * uBasePower + 0.45 * uSpool);
    dusty = 0.0;
  }
  float settle = dusty * saturate(smoothstep(0.45, 0.95, s.n.y) * smoothstep(0.34, 0.7, grime + 0.3 * fine) * 0.75 + smoothstep(0.14, 0.0, vW.y) * 0.6 * step(mat == 13 ? 2.0 : 0.0, 1.0));
  s.albedo = mix(s.albedo, vec3(0.2, 0.1, 0.075) * (0.7 + 0.6 * fine), settle);
  s.rough = mix(s.rough, 0.92, settle); s.metal *= 1.0 - settle;
  float sh = fxSunShadow(vW, ng);
  vec3 col = fxWorldLight(s, vW, v, sh);
  vec3 f0 = mix(vec3(0.04), s.albedo, s.metal);
  col += lampLights(vW, s.n, v, s.albedo * (1.0 - s.metal), s.rough, f0) * s.ao;
  if (uBlI.r > 0.05){
    vec3 Lb = vec3(${BLAST_P.map(gf).join(', ')}) - vW; float D2 = dot(Lb, Lb);
    float ndl = max(dot(s.n, Lb * inversesqrt(D2)), 0.0);
    if (mat == 13) col *= 1.0 - 0.55 * exp(-D2 * 0.45) * smoothstep(0.05, 0.8, uBlI.r);
    if (mat == 13) col += s.albedo * vec3(1.0, 0.45, 0.16) * uBlI.r * 0.9 * exp(-D2 * 0.45) * (1.0 - 0.8 * murk);
    col += (s.albedo * (1.0 - s.metal) + f0 * s.metal * 2.0) * uBlI * (0.34 * ndl * ndl + 0.06 * ndl) / (D2 + 1.0) * s.ao * (1.0 - 0.8 * murk);
  }
  float r = length(vW.xz);
  vec3 outw = normalize(vec3(vW.x, 0.3, vW.z));
  if (r < 4.4) col += (s.albedo * (1.0 - s.metal) + f0 * s.metal) * SHIELD_COL * (0.021 + 0.155 * saturate(dot(s.n, outw) * 0.5 + 0.5) * smoothstep(1.0, 3.9, r)) * (1.0 + uShieldFlash) * s.ao;
  float fres = pow(1.0 - saturate(dot(s.n, v)), 4.0);
  vec3 refl = reflect(-v, s.n);
  col += skyGrad(normalize(vec3(refl.x, abs(refl.y), refl.z))) * fres * 0.25 * (1.0 - s.rough) * ao;
  col += em;
  o = vec4(fxAtmos(col, uCamPos, vW), 1.0);
}
`;

  FX.worldItem('aegisOutpost', {
    order: 2.5,
    create: (world, o) => ({ drawShadow: (w, f) => o.shadow(w, f), draw: (w, f) => o.draw(w, f) }),
  });

  const HAZE_VS = `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aData;
uniform mat4 uViewProj;
out vec4 vData;
void main(){ vData = aData; gl_Position = uViewProj * vec4(aPos, 1.0); }
`;
  const HAZE_FS = `
in vec4 vData;
uniform float uTime;
uniform vec3 uCol;
out vec4 o;
#include <noise>
float drifting(float x, float y, int per){
  float i = floor(x), f = x - i, j = floor(y), g = y - j;
  f = f * f * (3.0 - 2.0 * f); g = g * g * (3.0 - 2.0 * g);
  int a = int(mod(i, float(per))), b = (a + 1) % per, c = int(j);
  return mix(mix(hashI3(ivec3(a, c, 53)).x, hashI3(ivec3(b, c, 53)).x, f), mix(hashI3(ivec3(a, c + 1, 53)).x, hashI3(ivec3(b, c + 1, 53)).x, f), g);
}
void main(){
  float s = vData.x, v = vData.y, k = vData.z;
  float d = drifting(s * 0.35 - uTime * 0.25 + v * 0.7, v * 2.2 + k * 9.0, 3) * 0.65 + drifting(s * 0.9 - uTime * 0.5, v * 5.0 + k * 21.0, 6) * 0.35;
  float a = vData.w * pow(saturate(1.0 - v), 1.5) * smoothstep(0.0, 0.12, v) * (0.35 + 0.9 * d) * 0.064;
  o = vec4(uCol * a, a);
}`;
  const GUST_VS = `
layout(location = 0) in vec4 aPath;
layout(location = 1) in vec4 aPuff;
uniform mat4 uViewProj;
uniform vec3 uRight;
uniform float uTime;
uniform sampler2D uGndTex;
uniform vec3 uGndMap;
out vec2 vQ;
out vec3 vK;
out vec3 vLit;
const vec2 WIND = vec2(0.96, 0.28);
void main(){
  vec2 c = vec2(gl_VertexID == 1 || gl_VertexID == 2 || gl_VertexID == 4 ? 1.0 : -1.0, gl_VertexID == 2 || gl_VertexID == 4 || gl_VertexID == 5 ? 1.0 : -1.0);
  float u = fract(aPath.w + uTime * aPuff.z / 12.0), d = u * aPath.z;
  vec2 p = aPath.xy + WIND * d + vec2(-WIND.y, WIND.x) * 0.2 * sin(d * 1.3 + aPuff.w * 6.28);
  ivec2 size = textureSize(uGndTex, 0);
  float gy = texelFetch(uGndTex, clamp(ivec2((p - uGndMap.xy) / uGndMap.z * vec2(size)), ivec2(0), size - 1), 0).r;
  vec3 pos = vec3(p.x, gy + aPuff.y * 0.45, p.y) + uRight * c.x * aPuff.x + vec3(0.0, c.y * aPuff.y, 0.0);
  vQ = c;
  vK = vec3(aPuff.w, pow(max(sin(3.14159265 * u), 0.0), 0.7), u);
  float th = uTime - ${gf(HEAVY_T)};
  vec3 toBlast = pos - vec3(${HEAVY.hit.map(gf).join(',')});
  float lit = th > 0.0 && th < 3.0 ? (0.78 * exp(-th * 3.4) + 0.22 * exp(-th * 1.1)) * smoothstep(0.0, 0.05, th) : 0.0;
  vLit = vec3(9.0, 4.4, 1.6) * lit / (1.0 + 0.12 * dot(toBlast, toBlast));
  gl_Position = uViewProj * vec4(pos, 1.0);
}`;
  const GUST_FS = `
in vec2 vQ;
in vec3 vK;
in vec3 vLit;
uniform vec3 uCol;
out vec4 o;
#include <noise>
void main(){
  vec2 q = vQ;
  float body = exp(-q.x * q.x * 3.0) * smoothstep(1.0, 0.7, abs(q.x));
  float rise = smoothstep(-1.0, -0.5, q.y) * exp(-sq(max(q.y + 0.45, 0.0)) * 2.4) * smoothstep(1.0, 0.7, q.y);
  vec2 n = vec2(q.x * 2.4 + vK.z * 6.0 + vK.x * 13.0, q.y * 1.8 + vK.x * 7.0);
  float tex = vnoise2(n) * 0.62 + vnoise2(n * 2.7 + 3.1) * 0.38;
  float a = body * rise * vK.y * smoothstep(0.24, 0.8, tex) * 0.2;
  o = vec4(uCol * (1.0 + vLit) * a, a);
}`;
  FX.worldItem('aegisSand', {
    order: 9,
    create: (world) => {
      const G = world.G, gl = G.gl;
      let seed = 29;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const P = [];
      for (let made = 0, tries = 0; made < 30 && tries < 900; tries++) {
        const x0 = -13 + rnd() * 18, z0 = -10 + rnd() * 18, len = 5 + rnd() * 4, ph = rnd(), passes = 1 + Math.floor(rnd() * 2);
        let ok = true;
        for (let i = 0; i <= 16 && ok; i++) {
          const d = (len * i) / 16;
          if (Math.hypot(x0 + 0.96 * d, z0 + 0.28 * d) < 4.9) ok = false;
        }
        if (!ok) continue;
        made++;
        for (let j = 0; j < 5; j++) P.push(x0, z0 + (rnd() - 0.5) * 0.3, len, ph + j * (0.035 + 0.02 * rnd()), 0.25 + rnd() * 0.4, 0.045 + rnd() * 0.06, passes, rnd());
      }
      const line = [];
      for (let x = -30; x <= 34; x += 1.6) {
        let best = 1e9, bz = -25;
        for (let z = -38; z <= -14; z += 0.5) {
          const h = world.heightAt(x, z);
          if (h < best) { best = h; bz = z; }
        }
        line.push([x, bz, best]);
      }
      const H = [];
      for (const [dz, k] of [[0.9, 0.3], [-0.9, 0.8]]) {
        for (let i = 0; i + 1 < line.length; i++) {
          const q = [line[i], line[i + 1]].map(([x, z, h]) => {
            const lo = Math.min(h, -1.0) - 0.1, hi = 0.75, endFade = Math.min(1, Math.min(x + 30, 34 - x) / 8) * FX.smoothstep(-15, -5, x);
            return [[x, lo, z + dz, x, 0, k, endFade], [x, hi, z + dz, x, 1, k, endFade]];
          });
          for (const v of [q[0][0], q[1][0], q[1][1], q[0][0], q[1][1], q[0][1]]) H.push(...v);
        }
      }
      const mesh = (data, layout, stride, divisor) => {
        const vao = gl.createVertexArray(), vbo = gl.createBuffer();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
        for (const [loc, size, off] of layout) {
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off);
          gl.vertexAttribDivisor(loc, divisor);
        }
        gl.bindVertexArray(null);
        return vao;
      };
      const haze = mesh(H, [[0, 3, 0], [1, 4, 12]], 28, 0), gusts = mesh(P, [[0, 4, 0], [1, 4, 16]], 32, 1);
      const hazeProg = G.program(HAZE_FS, { vs: HAZE_VS, name: 'shield/haze' });
      const gustProg = G.program(GUST_FS, { vs: GUST_VS, name: 'shield/gust' });
      return {
        draw: (w, f) => {
          G.bind(f.scene);
          G.setState({ depthTest: true, depthWrite: false, blend: 'premult' });
          G.use(hazeProg, { uViewProj: f.camera.viewProj, uTime: f.time, uCol: [0.5, 0.24, 0.16] });
          gl.bindVertexArray(haze);
          gl.drawArrays(gl.TRIANGLES, 0, H.length / 7);
          G.use(gustProg, { uViewProj: f.camera.viewProj, uRight: f.camera.right, uTime: f.time, uCol: [0.78, 0.4, 0.2], uGndTex: w.terrain.near.tex, uGndMap: w.terrain.near.map });
          gl.bindVertexArray(gusts);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, P.length / 8);
          gl.bindVertexArray(null);
          G.setState({});
        },
      };
    },
  });

  function buildStatic(groundAt) {
    const V = [];
    const vert = (p, n, m, u, w, ao) => V.push(p[0], p[1], p[2], n[0], n[1], n[2], m, u, w, ao);
    const aoAt = (y) => 0.42 + 0.58 * FX.sat(y / 0.32);
    const rotY = (p, a) => [p[0] * Math.cos(a) + p[2] * Math.sin(a), p[1], -p[0] * Math.sin(a) + p[2] * Math.cos(a)];
    const quad = (p, n, m, uv) => {
      const nn = Array.isArray(n[0]) ? n : [n, n, n, n];
      for (const i of [0, 1, 2, 0, 2, 3]) vert(p[i], nn[i], m, uv[i][0], uv[i][1], aoAt(p[i][1]));
    };
    const box = (c, h, yaw, m, pitch = 0) => {
      const xf = (l) => {
        const q = [l[0], l[1] * Math.cos(pitch) - l[2] * Math.sin(pitch), l[1] * Math.sin(pitch) + l[2] * Math.cos(pitch)];
        return v3.add(c, rotY(q, yaw));
      };
      const faces = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]];
      for (const [ax, s] of faces) {
        const u = (ax + 1) % 3, w = (ax + 2) % 3;
        const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
          const l = [0, 0, 0];
          l[ax] = s * h[ax];
          l[u] = a * h[u];
          l[w] = b * h[w];
          return l;
        });
        const nl = [0, 0, 0];
        nl[ax] = s;
        const n = v3.sub(xf(nl), c);
        const uv = pts.map((l) => (ax === 1 ? [l[0], l[2]] : ax === 0 ? [l[2], l[1]] : [l[0], l[1]]));
        quad(pts.map(xf), v3.norm(n), m, uv);
      }
    };
    const cyl = (a, b, r0, r1, seg, m, o = {}) => {
      const axis = v3.norm(v3.sub(b, a));
      const len = v3.len(v3.sub(b, a));
      let tx = v3.cross(axis, Math.abs(axis[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0]);
      tx = v3.norm(tx);
      const ty = v3.cross(axis, tx);
      const phase = o.phase || 0;
      const ring = (i) => {
        const ang = (i / seg) * Math.PI * 2 + phase;
        return v3.add(v3.scale(tx, Math.cos(ang)), v3.scale(ty, Math.sin(ang)));
      };
      for (let i = 0; i < seg; i++) {
        const d0 = ring(i), d1 = ring(i + 1), dm = v3.norm(v3.add(d0, d1));
        const p = [v3.add(a, v3.scale(d0, r0)), v3.add(a, v3.scale(d1, r0)), v3.add(b, v3.scale(d1, r1)), v3.add(b, v3.scale(d0, r1))];
        const slope = (r0 - r1) / Math.max(len, 1e-4);
        const nm = (d) => v3.norm(v3.add(d, v3.scale(axis, slope)));
        const rm = (r0 + r1) * 0.5;
        const u0 = (i / seg) * Math.PI * 2 * rm, u1 = ((i + 1) / seg) * Math.PI * 2 * rm;
        const n = o.flat ? nm(dm) : [nm(d0), nm(d1), nm(d1), nm(d0)];
        const vv = o.v0 || 0;
        quad(p, n, m, [[u0, vv], [u1, vv], [u1, vv + len], [u0, vv + len]]);
        if (o.cap !== false) {
          for (const [c, r, s, q0, q1] of [[a, r0, -1, p[0], p[1]], [b, r1, 1, p[3], p[2]]]) {
            if (r <= 0.001) continue;
            const nn = v3.scale(axis, s);
            const cm = o.capMat ?? m;
            vert(c, nn, cm, 0, 0, aoAt(c[1]));
            vert(q0, nn, cm, r * Math.cos((i / seg) * 6.283), r * Math.sin((i / seg) * 6.283), aoAt(q0[1]));
            vert(q1, nn, cm, r * Math.cos(((i + 1) / seg) * 6.283), r * Math.sin(((i + 1) / seg) * 6.283), aoAt(q1[1]));
          }
        }
      }
    };
    const ball = (c, r, m, o = {}) => {
      const seg = o.seg || 12, rings = o.rings || 8;
      const sc = o.scale || [1, 1, 1];
      const from = o.hemi ? 0 : -Math.PI / 2;
      const at = (i, j) => {
        const a = (i / seg) * Math.PI * 2, b = from + (j / rings) * (Math.PI / 2 - from);
        const n = [Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a)];
        return { p: v3.add(c, [n[0] * r * sc[0], n[1] * r * sc[1], n[2] * r * sc[2]]), n: v3.norm([n[0] / sc[0], n[1] / sc[1], n[2] / sc[2]]), uv: [a * r, b * r] };
      };
      for (let i = 0; i < seg; i++) {
        for (let j = 0; j < rings; j++) {
          const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
          quad(q.map((x) => x.p), q.map((x) => x.n), m, q.map((x) => x.uv));
        }
      }
    };
    const tube = (pts, r, m, seg = 6) => {
      for (let i = 0; i + 1 < pts.length; i++) cyl(pts[i], pts[i + 1], r, r, seg, m, { cap: false });
    };
    const torus = (c, R, r, m, seg = 24) => {
      const pts = [];
      for (let i = 0; i <= seg; i++) pts.push([c[0] + Math.cos((i / seg) * 6.2832) * R, c[1], c[2] + Math.sin((i / seg) * 6.2832) * R]);
      tube(pts, r, m, 6);
    };
    const arcsOfLight = (c, R, r, n, span, phase) => {
      torus(c, R - r * 0.6, r * 0.9, 1, 32);
      for (let k = 0; k < n; k++) {
        const a0 = phase + (k / n) * 6.2832, pts = [];
        for (let i = 0; i <= 4; i++) {
          const a = a0 + (span * i) / 4;
          pts.push([c[0] + Math.cos(a) * R, c[1], c[2] + Math.sin(a) * R]);
        }
        tube(pts, r, 3, 6);
      }
    };

    const G0 = [0, 0, -0.25];
    const at = (p) => v3.add(G0, p);
    const HEXP = Math.PI / 6;
    cyl(at([0, -0.05, 0]), at([0, 0.09, 0]), 0.82, 0.76, 6, 1, { flat: true, phase: HEXP });
    cyl(at([0, 0.09, 0]), at([0, 0.2, 0]), 0.66, 0.6, 6, 0, { flat: true, phase: HEXP });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const rad = [Math.sin(a), 0, Math.cos(a)];
      const tan = [Math.cos(a), 0, -Math.sin(a)];
      box(at(v3.add(v3.scale(rad, 0.54), [0, 0.145, 0])), [0.17, 0.012, 0.008], a, 3);
      for (const dy of [-0.021, 0.021]) box(at(v3.add(v3.scale(rad, 0.546), [0, 0.145 + dy, 0])), [0.186, 0.008, 0.017], a, 1);
      for (const k of [-1, 0, 1]) box(at(v3.add(v3.add(v3.scale(rad, 0.66), v3.scale(tan, k * 0.11)), [0, 0.105, 0])), [0.038, 0.018, 0.07], a, 1);
    }
    cyl(at([0, 0.2, 0]), at([0, 0.44, 0]), 0.36, 0.38, 12, 0, { flat: true });
    torus(at([0, 0.245, 0]), 0.43, 0.042, 1, 32);
    arcsOfLight(at([0, 0.308, 0]), 0.445, 0.012, 6, 0.4, HEXP + 0.32);
    for (const y of [0.284, 0.332]) torus(at([0, y, 0]), 0.452, 0.011, 1, 40);
    torus(at([0, 0.372, 0]), 0.42, 0.034, 1, 32);
    cyl(at([0, 0.42, 0]), at([0, 0.53, 0]), 0.45, 0.5, 12, 1, { flat: true, cap: false });
    cyl(at([0, 0.4, 0]), at([0, 0.445, 0]), 0.4, 0.4, 12, 1, { flat: true });
    torus(at([0, 0.53, 0]), 0.5, 0.022, 0, 28);
    arcsOfLight(at([0, 0.497, 0]), 0.36, 0.012, 3, 0.55, 0.9);
    ball([ORB[0], 0.47, ORB[2]], 0.27, 11, { hemi: true, scale: [1, 0.66, 1], seg: 24, rings: 8 });
    const capsule = (c, yaw, half, r, m) => {
      const d = rotY([1, 0, 0], yaw);
      const a = v3.add(c, v3.scale(d, -half)), b = v3.add(c, v3.scale(d, half));
      cyl(a, b, r, r, 18, m, { cap: false, v0: -half, phase: 0.1 });
      ball(a, r, 0, { seg: 18, rings: 10, scale: [1, 1, 1] });
      ball(b, r, 0, { seg: 18, rings: 10 });
      for (const s of [-0.93, -0.24 / half, 0.24 / half, 0.93]) {
        const p = v3.add(c, v3.scale(d, s * half));
        cyl(v3.add(p, v3.scale(d, -0.022)), v3.add(p, v3.scale(d, 0.022)), r * 1.045, r * 1.045, 18, 1, { cap: true });
      }
      for (const s of [-0.65, 0.65]) {
        const p = v3.add(c, v3.scale(d, s * half));
        box([p[0], (c[1] - r) * 0.5, p[2]], [0.03, (c[1] - r) * 0.5 + 0.01, r * 0.5], yaw, 1);
        box([p[0], 0.02, p[2]], [0.07, 0.02, r * 0.95], yaw, 0);
        const side = rotY([0, 0, 1], yaw), cradle = [];
        for (let i = 0; i <= 8; i++) {
          const a = -0.95 + (1.9 * i) / 8;
          cradle.push(v3.add(p, v3.add(v3.scale(side, Math.sin(a) * r * 1.04), [0, -Math.cos(a) * r * 1.04, 0])));
        }
        tube(cradle, 0.03, 1, 6);
        for (const e of [cradle[0], cradle[8]]) box(e, [0.036, 0.03, 0.036], yaw, 0);
      }
    };
    const porthole = (c, yaw, half, r) => {
      const d = rotY([1, 0, 0], yaw), side = rotY([0, 0, 1], yaw);
      for (const s of [-1, 1]) {
        const n = v3.norm(v3.add(v3.scale(side, s), [0, 0.18, 0]));
        const up = v3.norm(v3.sub([0, 1, 0], v3.scale(n, n[1])));
        const o = v3.add(c, v3.scale(n, r * 1.012));
        const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => v3.add(v3.add(o, v3.scale(d, a * half * 0.84)), v3.scale(up, b * 0.064)));
        quad(p, n, 2, [[-half * 0.84, 0.001], [half * 0.84, 0.001], [half * 0.84, 0.129], [-half * 0.84, 0.129]]);
      }
    };
    capsule([-1.85, 0.46, 0.35], 0.55, 0.68, 0.31, 0);
    porthole([-1.85, 0.46, 0.35], 0.55, 0.571, 0.31);
    capsule([-0.75, 0.38, -2.0], -0.3, 0.6, 0.26, 0);
    porthole([-0.75, 0.38, -2.0], -0.3, 0.429, 0.26);
    box([-1.95, 0.82, 0.42], [0.2, 0.07, 0.14], 0.55, 1);
    box([-1.55, 0.8, 0.14], [0.1, 0.05, 0.12], 0.55, 0);
    tube([[-1.4, 0.34, 0.05], [-1.2, 0.34, -0.9], [-0.95, 0.34, -1.85]], 0.085, 0, 10);

    const B = [1.75, 0, -0.85];
    cyl(v3.add(B, [0, -0.02, 0]), v3.add(B, [0, 0.1, 0]), 0.72, 0.68, 6, 1, { flat: true, phase: 0.3 });
    cyl(v3.add(B, [0, 0.1, 0]), v3.add(B, [0, 0.5, 0]), 0.62, 0.62, 6, 0, { flat: true, phase: 0.3 });
    cyl(v3.add(B, [0, 0.5, 0]), v3.add(B, [0, 0.57, 0]), 0.66, 0.62, 6, 1, { flat: true, phase: 0.3 });
    cyl(v3.add(B, [0, 0.57, 0]), v3.add(B, [0, 0.9, 0]), 0.45, 0.42, 6, 0, { flat: true, phase: 0.3 });
    cyl(v3.add(B, [0, 0.9, 0]), v3.add(B, [0, 0.96, 0]), 0.46, 0.4, 6, 1, { flat: true, phase: 0.3 });
    ball(v3.add(B, [0, 0.95, 0]), 0.27, 6, { hemi: true, scale: [1, 0.55, 1], seg: 16 });
    for (let i = 0; i < 6; i++) {
      for (const [y, R, h] of [[0.31, 0.62, 0.064], [0.73, 0.436, 0.064]]) {
        if (i === 2 && y < 0.5) continue;
        const a0 = (i / 6) * Math.PI * 2 + 0.3, a1 = ((i + 1) / 6) * Math.PI * 2 + 0.3, am = (a0 + a1) / 2;
        const axis = [0, 1, 0];
        const tx = v3.norm(v3.cross(axis, [1, 0, 0])), ty = v3.cross(axis, tx);
        const dirA = (a) => v3.add(v3.scale(tx, Math.cos(a)), v3.scale(ty, Math.sin(a)));
        const nm = dirA(am), ed = v3.norm(v3.sub(dirA(a1), dirA(a0)));
        const o = v3.add(B, v3.add(v3.scale(nm, R * Math.cos(Math.PI / 6) + 0.006), [0, y, 0]));
        const w = R * 0.4;
        const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => v3.add(v3.add(o, v3.scale(ed, a * w)), [0, b * h, 0]));
        const u0 = i * 0.71;
        quad(p, nm, 2, [[u0, 0.001], [u0 + 2 * w, 0.001], [u0 + 2 * w, 0.129], [u0, 0.129]]);
      }
    }
    cyl(v3.add(B, [0.18, 1.0, 0.05]), v3.add(B, [0.18, 1.55, 0.05]), 0.01, 0.006, 5, 1);
    for (const [y, w] of [[1.52, 0.11], [1.43, 0.075]]) tube([v3.add(B, [0.18 - w, y, 0.05]), v3.add(B, [0.18 + w, y, 0.05])], 0.006, 1, 4);

    const M0 = [2.45, 0, 0.55];
    const leg = (i, y) => {
      const a = (i / 4) * Math.PI * 2 + 0.6, r = 0.2 * (1 - y / 2.15);
      return [M0[0] + Math.cos(a) * r, y, M0[2] + Math.sin(a) * r];
    };
    for (let i = 0; i < 4; i++) {
      tube([leg(i, 0), leg(i, 1.75)], 0.012, 1, 5);
      for (let k = 0; k < 6; k++) {
        tube([leg(i, k * 0.29), leg(i + 1, (k + 1) * 0.29)], 0.0055, 1, 4);
        tube([leg(i, (k + 1) * 0.29), leg(i + 1, (k + 1) * 0.29)], 0.0055, 1, 4);
      }
    }
    box([M0[0] + 0.06, 1.76, M0[2]], [0.24, 0.008, 0.012], 0.5, 1);
    box([M0[0] + 0.06 + 0.23 * Math.cos(0.5), 1.775, M0[2] - 0.23 * Math.sin(0.5)], [0.018, 0.012, 0.018], 0.5, 4);
    {
      const c = [M0[0] - 0.1, 1.33, M0[2] + 0.12];
      const axis = v3.norm([-0.7, 0.45, 0.55]);
      const tx = v3.norm(v3.cross(axis, [0, 1, 0])), ty = v3.cross(tx, axis);
      const DR2 = 0.25, NS = 24;
      const ring = (a) => v3.add(v3.scale(tx, Math.cos(a)), v3.scale(ty, Math.sin(a)));
      const at2 = (i, r, back) => {
        const a = (i / NS) * Math.PI * 2, d = ring(a);
        const p = v3.add(v3.add(c, v3.scale(d, r)), v3.scale(axis, r * r * 1.7 - (back ? 0.014 : 0)));
        const n = v3.norm(v3.sub(axis, v3.scale(d, r * 3.4)));
        return { p, n: back ? v3.scale(n, -1) : n, uv: [a * r, r] };
      };
      for (let i = 0; i < NS; i++) for (let k = 0; k < 5; k++) {
        const r0 = (k / 5) * DR2, r1 = ((k + 1) / 5) * DR2;
        for (const back of [false, true]) {
          const q = [at2(i, r0, back), at2(i + 1, r0, back), at2(i + 1, r1, back), at2(i, r1, back)];
          quad(q.map((x) => x.p), q.map((x) => x.n), back ? 0 : 10, q.map((x) => x.uv));
        }
      }
      const rim = [];
      for (let i = 0; i <= NS; i++) rim.push(at2(i, DR2, false).p);
      tube(rim, 0.009, 1, 6);
      const feed = v3.add(c, v3.scale(axis, 0.19));
      for (let i = 0; i < 3; i++) tube([at2(i * 8 + 3, DR2 * 0.96, false).p, feed], 0.0045, 1, 4);
      cyl(v3.add(feed, v3.scale(axis, -0.01)), v3.add(feed, v3.scale(axis, 0.035)), 0.016, 0.028, 8, 1);
      const hub = v3.add(c, v3.scale(axis, -0.06));
      cyl(v3.add(c, v3.scale(axis, -0.014)), hub, 0.06, 0.045, 10, 1);
      for (const k of [-1, 1]) tube([v3.add(hub, v3.scale(tx, k * 0.05)), [M0[0] - 0.02, 1.33 - 0.02, M0[2] + 0.02 + k * 0.01]], 0.012, 1, 5);
      box([M0[0] - 0.02, 1.31, M0[2] + 0.02], [0.04, 0.05, 0.04], 0.6, 0);
    }

    const PAD = [1.35, 0, 1.55];
    cyl(v3.add(PAD, [0, -0.02, 0]), v3.add(PAD, [0, 0.07, 0]), 0.84, 0.8, 8, 1, { flat: true, phase: 0.39, capMat: 7 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.39;
      const lc = [PAD[0] + Math.cos(a) * 0.73, 0.07, PAD[2] + Math.sin(a) * 0.73];
      cyl(lc, v3.add(lc, [0, 0.016, 0]), 0.026, 0.022, 8, 1);
      ball(v3.add(lc, [0, 0.014, 0]), 0.015, i % 2 ? 9 : 3, { seg: 8, rings: 4, hemi: true });
    }
    {
      const K = 1.2, yaw = -0.62, L = [PAD[0] + 0.0, 0.07 + 0.188 * K, PAD[2] - 0.07];
      const lx = (l) => v3.add(L, rotY(v3.scale(l, K), yaw));
      const face = (q, m, uv, inward) => {
        let n = v3.norm(v3.cross(v3.sub(q[1], q[0]), v3.sub(q[3], q[0])));
        if (v3.len(v3.cross(v3.sub(q[1], q[0]), v3.sub(q[3], q[0]))) < 1e-7) n = v3.norm(v3.cross(v3.sub(q[2], q[1]), v3.sub(q[0], q[1])));
        const mid = v3.scale(v3.add(v3.add(q[0], q[1]), v3.add(q[2], q[3])), 0.25);
        if (v3.dot(n, v3.sub(mid, inward)) < 0) n = v3.scale(n, -1);
        quad(q, n, m, uv);
      };
      const loft = (secs, m) => {
        const ring = ([x, w, yt, yb]) => {
          const h = yt - yb;
          return [[x, yt, -0.5 * w], [x, yt, 0.5 * w], [x, yt - 0.3 * h, w], [x, yb + 0.28 * h, w], [x, yb, 0.62 * w], [x, yb, -0.62 * w], [x, yb + 0.28 * h, -w], [x, yt - 0.3 * h, -w]];
        };
        const mid = ([x, , yt, yb]) => [x, (yt + yb) * 0.5, 0];
        for (let i = 0; i + 1 < secs.length; i++) {
          const a = ring(secs[i]), b = ring(secs[i + 1]), c = lx(v3.lerp(mid(secs[i]), mid(secs[i + 1]), 0.5));
          for (let k = 0; k < 8; k++) {
            const j = (k + 1) % 8;
            face([a[k], a[j], b[j], b[k]].map(lx), m, [[secs[i][0], k], [secs[i][0], k + 1], [secs[i + 1][0], k + 1], [secs[i + 1][0], k]], c);
          }
        }
        for (const [sec, dir] of [[secs[0], -1], [secs[secs.length - 1], 1]]) {
          const r = ring(sec), c = lx(v3.add(mid(sec), [-dir * 0.05, 0, 0]));
          for (let k = 1; k < 7; k += 2) face([r[0], r[k], r[k + 1], r[(k + 2) % 8]].map(lx), m, [[sec[0], 0], [sec[0], 1], [sec[0], 2], [sec[0], 3]], c);
        }
      };
      loft([[-0.245, 0.058, 0.052, -0.032], [-0.175, 0.098, 0.085, -0.07], [0.07, 0.102, 0.09, -0.072], [0.18, 0.078, 0.062, -0.062], [0.295, 0.028, -0.002, -0.044]], 18);
      loft([[0.06, 0.048, 0.092, 0.07], [0.125, 0.06, 0.124, 0.07], [0.2, 0.05, 0.102, 0.04], [0.272, 0.022, 0.032, -0.008]], 17);
      const slab = (top, t, m) => {
        const bot = top.map((p) => v3.add(p, t)), c = lx(v3.scale(top.concat(bot).reduce((a, p) => v3.add(a, p), [0, 0, 0]), 1 / 8));
        const uv = [[0.3, 0], [0.4, 0], [0.4, 0.1], [0.3, 0.1]];
        face(top.map(lx), m, uv, c);
        face(bot.map(lx), m, uv, c);
        for (let k = 0; k < 4; k++) face([top[k], top[(k + 1) % 4], bot[(k + 1) % 4], bot[k]].map(lx), m, uv, c);
      };
      box(lx([-0.035, -0.072, 0]), v3.scale([0.165, 0.016, 0.07], K), yaw, 1);
      box(lx([-0.085, 0.096, 0]), v3.scale([0.085, 0.01, 0.028], K), yaw, 1);
      for (const s of [-1, 1]) {
        slab([[0.01, 0.034, s * 0.09], [-0.17, 0.034, s * 0.09], [-0.15, 0.028, s * 0.212], [-0.03, 0.028, s * 0.212]], [0, -0.015, 0], 18);
        const C = [-0.085, 0.036, s * 0.29], FR = 0.086;
        const nA = v3.norm([0.34, 0.76, 0.55 * s]), e1 = v3.norm(v3.cross(nA, [0, 0, 1])), e2 = v3.cross(nA, e1);
        const at = (dy, r = 0, a = 0) => lx(v3.add(C, v3.add(v3.scale(nA, dy), v3.add(v3.scale(e1, Math.cos(a) * r), v3.scale(e2, Math.sin(a) * r)))));
        cyl(at(-0.03), at(0.026), FR * 0.93 * K, FR * K, 18, 18, { cap: false });
        cyl(at(-0.03), at(0.026), (FR - 0.014) * K, (FR - 0.012) * K, 18, 1, { cap: false });
        for (const [dy, r, t, m] of [[0.027, FR - 0.006, 0.0085, 0], [-0.03, FR * 0.93 - 0.007, 0.007, 1]]) {
          const pts = [];
          for (let i = 0; i <= 18; i++) pts.push(at(dy, r, (i / 18) * 6.2832));
          tube(pts, t * K, m, 6);
        }
        cyl(at(-0.022), at(-0.02), (FR - 0.012) * K, (FR - 0.012) * K, 18, 6, {});
        cyl(at(-0.02), at(0.016), 0.02 * K, 0.008 * K, 10, 0, {});
        for (let q = 0; q < 6; q++) {
          const ang = (q / 6) * 6.2832 + 0.4 * s;
          tube([at(-0.002, 0.014, ang), at(-0.006, FR - 0.018, ang + 0.34)], 0.0062 * K, 1, 4);
        }
        cyl(at(-0.046), at(-0.031), 0.022 * K, 0.028 * K, 12, 1, { cap: false });
        cyl(at(-0.045), at(-0.043), 0.018 * K, 0.018 * K, 12, 19, {});
        slab([[-0.125, 0.076, s * 0.066], [-0.236, 0.076, s * 0.066], [-0.284, 0.2, s * 0.104], [-0.222, 0.2, s * 0.104]], [0, 0, s * 0.01], 18);
        slab([[-0.222, 0.2, s * 0.104], [-0.284, 0.2, s * 0.104], [-0.3, 0.232, s * 0.114], [-0.254, 0.232, s * 0.114]], [0, 0, s * 0.01], 5);
        tube([lx([-0.2, -0.176, s * 0.105]), lx([0.16, -0.176, s * 0.105]), lx([0.205, -0.152, s * 0.105])], 0.014 * K, 1, 6);
        for (const x of [-0.13, 0.09]) tube([lx([x, -0.066, s * 0.068]), lx([x + 0.012, -0.17, s * 0.105])], 0.012 * K, 1, 6);
      }
      for (const s of [-1, 1]) {
        cyl(lx([-0.2, 0.062, s * 0.052]), lx([-0.29, 0.062, s * 0.052]), 0.036 * K, 0.028 * K, 12, 1, { cap: false });
        cyl(lx([-0.272, 0.062, s * 0.052]), lx([-0.268, 0.062, s * 0.052]), 0.024 * K, 0.024 * K, 10, 19, {});
      }
      box(lx([-0.246, 0.006, 0]), v3.scale([0.004, 0.036, 0.046], K), yaw, 6);
      face([[-0.242, -0.028, -0.048], [-0.242, -0.028, 0.048], [-0.37, -0.182, 0.056], [-0.37, -0.182, -0.056]].map(lx), 1, [[0, 0], [0.11, 0], [0.128, 0.2], [0, 0.2]], lx([-0.2, -0.2, 0]));
      ball(lx([-0.105, 0.028, -0.322]), 0.012, 4, { seg: 8, rings: 4 });
      ball(lx([-0.105, 0.028, 0.322]), 0.011, 19, { seg: 8, rings: 4 });
      ball(lx([-0.16, 0.108, 0]), 0.01, 9, { seg: 8, rings: 4 });
    }
    {
      const R = [-0.85, 0.0, 1.95];
      const yaw = 0.35;
      const lx = (l) => v3.add(R, rotY(l, yaw));
      box(lx([0, 0.135, 0]), [0.25, 0.035, 0.12], yaw, 1);
      box(lx([-0.12, 0.215, 0]), [0.095, 0.045, 0.108], yaw, 18);
      box(lx([-0.105, 0.285, 0]), [0.072, 0.028, 0.098], yaw, 18);
      box(lx([-0.185, 0.278, 0]), [0.008, 0.024, 0.082], yaw, 6);
      for (const z of [-0.099, 0.099]) box(lx([-0.105, 0.29, z]), [0.052, 0.016, 0.004], yaw, 6);
      box(lx([-0.105, 0.318, 0]), [0.08, 0.008, 0.102], yaw, 1);
      box(lx([-0.218, 0.195, 0]), [0.008, 0.028, 0.11], yaw, 5);
      box(lx([-0.229, 0.325, 0]), [0.008, 0.007, 0.078], yaw, 9);
      box(lx([0.11, 0.18, 0]), [0.13, 0.012, 0.12], yaw, 0);
      for (const z of [-0.052, 0.052]) {
        cyl(lx([0.015, 0.24, z]), lx([0.195, 0.24, z]), 0.046, 0.046, 12, z > 0 ? 0 : 18, {});
        for (const x of [0.055, 0.155]) cyl(lx([x - 0.006, 0.24, z]), lx([x + 0.006, 0.24, z]), 0.049, 0.049, 12, 5, { cap: false });
      }
      tube([lx([0.225, 0.19, -0.09]), lx([0.225, 0.37, -0.09]), lx([0.08, 0.41, -0.09]), lx([0.035, 0.36, -0.09])], 0.012, 5, 6);
      for (const x of [-0.18, 0.0, 0.18]) for (const z of [-0.16, 0.16]) {
        cyl(lx([x, 0.07, z - 0.03]), lx([x, 0.07, z + 0.03]), 0.068, 0.068, 12, 1, { capMat: 1 });
        cyl(lx([x, 0.07, z - 0.033]), lx([x, 0.07, z + 0.033]), 0.026, 0.026, 8, 0);
      }
    }

    for (const [x, z] of [[-2.4, -1.15], [-2.0, -1.55]]) {
      cyl([x, 0.08, z], [x, 0.66, z], 0.19, 0.19, 16, 0, { cap: false });
      ball([x, 0.66, z], 0.19, 0, { hemi: true, scale: [1, 0.6, 1], seg: 16 });
      torus([x, 0.24, z], 0.198, 0.014, 5, 18);
      torus([x, 0.52, z], 0.198, 0.012, 1, 18);
      cyl([x, -0.02, z], [x, 0.08, z], 0.15, 0.15, 10, 1);
      box([x, 0.73, z], [0.03, 0.016, 0.03], 0, 1);
    }
    tube([[-2.4, 0.72, -1.15], [-2.4, 0.82, -1.15], [-2.05, 0.82, -0.95], [-2.05, 0.46, -0.95], [-1.6, 0.46, 0.1]], 0.018, 1, 6);
    tube([[-2.0, 0.72, -1.55], [-2.0, 0.82, -1.55], [-1.65, 0.82, -1.8], [-1.65, 0.38, -1.8], [-1.33, 0.38, -2.17]], 0.018, 1, 6);
    const crate = (x, y, z, s, yaw) => {
      const at3 = (u, v, w) => v3.add([x, y + v, z], rotY([u, 0, w], yaw));
      box(at3(0, s * 0.98, 0), [s * 1.18, s * 0.9, s * 0.93], yaw, 0);
      for (const u of [-1, 1]) for (const w of [-1, 1]) box(at3(u * s * 1.19, s, w * s * 0.94), [s * 0.1, s, s * 0.1], yaw, 1);
      for (const v of [0.07, 1.93]) {
        for (const w of [-1, 1]) box(at3(0, s * v, w * s * 0.94), [s * 1.19, s * 0.07, s * 0.08], yaw, 1);
        for (const u of [-1, 1]) box(at3(u * s * 1.19, s * v, 0), [s * 0.08, s * 0.07, s * 0.94], yaw, 1);
      }
      box(at3(0, s * 2.02, 0), [s * 1.02, s * 0.06, s * 0.76], yaw, 18);
      for (const u of [-0.55, 0.55]) box(at3(u * s, s * 1.62, s * 0.97), [s * 0.11, s * 0.17, s * 0.05], yaw, 1);
      box(at3(0, s * 0.92, 0), [s * 1.2, s * 0.17, s * 0.95], yaw, 5);
    };
    const drum = (x, z, r, h, m) => {
      cyl([x, 0, z], [x, h, z], r, r, 12, m, {});
      for (const v of [0.1, 0.5, 0.9]) cyl([x, h * v - 0.006, z], [x, h * v + 0.006, z], r * 1.08, r * 1.08, 12, 1, { cap: false });
      cyl([x + r * 0.4, h, z], [x + r * 0.4, h + 0.012, z], r * 0.18, r * 0.18, 8, 1, {});
    };
    crate(0.62, 0, 0.98, 0.085, 0.2);
    crate(0.83, 0, 0.82, 0.08, -0.4);
    crate(0.7, 0.17, 0.91, 0.07, 0.7);
    crate(-1.0, 0, 1.25, 0.09, 1.1);
    drum(-1.22, 1.08, 0.058, 0.17, 0);
    drum(-1.26, 1.2, 0.055, 0.16, 18);
    drum(-1.15, 0.97, 0.052, 0.155, 0);
    crate(2.5, 0, -0.1, 0.1, -0.2);

    MARKERS.forEach(([x, z], i) => {
      const y = groundAt(x, z);
      cyl([x, y - 0.03, z], [x, y + 0.012, z], 0.056, 0.048, 10, 1);
      cyl([x, y, z], [x, y + 0.09, z], 0.035, 0.035, 10, 1);
      cyl([x, y + 0.034, z], [x, y + 0.052, z], 0.037, 0.037, 10, 0, { cap: false });
      cyl([x, y + 0.09, z], [x, y + 0.101, z], 0.046, 0.043, 10, 1);
      const lz = z + 0.0362;
      quad([[x - 0.014, y + 0.064, lz], [x + 0.014, y + 0.064, lz], [x + 0.014, y + 0.081, lz], [x - 0.014, y + 0.081, lz]], [0, 0, 1], 12, [[0, i], [0, i], [0, i], [0, i]]);
    });

    for (const [p, yaw] of WALL_LAMPS) {
      const n = rotY([0, 0, 1], yaw);
      box(p, [0.05, 0.016, 0.016], yaw, 1);
      box(v3.add(p, v3.add(v3.scale(n, 0.012), [0, -0.012, 0])), [0.038, 0.006, 0.008], yaw, 9);
    }
    const NA = 18;
    const ar = FX.rng(4471), av = FX.rng(6173);
    for (let i = 0; i < NA; i++) {
      const a = (i / NA) * Math.PI * 2 + 0.11 + (ar() - 0.5) * 0.24 + (i === 5 ? 0.21 : 0);
      const R = RC - 0.16 + (ar() - 0.5) * 0.2;
      const c = [Math.cos(a) * R, 0, Math.sin(a) * R];
      const out = [Math.cos(a), 0, Math.sin(a)], tan = [-out[2], 0, out[0]];
      const wide = 0.88 + 0.26 * av(), tall = 0.82 + 0.42 * av(), turn = a + (av() - 0.5) * 0.9, kit = av(), dull = av() < 0.3 ? 1 : 0;
      cyl(v3.add(c, [0, -0.06, 0]), v3.add(c, [0, 0.012, 0]), 0.175 * wide, 0.165 * wide, kit > 0.7 ? 8 : 6, 15, { flat: true, phase: turn });
      cyl(v3.add(c, [0, 0.012, 0]), v3.add(c, [0, 0.012 + 0.04 * tall, 0]), 0.118, 0.104, 6, 1, { flat: true, phase: turn });
      const top = 0.012 + 0.04 * tall;
      cyl(v3.add(c, [0, top, 0]), v3.add(c, [0, top + 0.022, 0]), 0.086, 0.07, 6, dull, { flat: true, phase: turn });
      for (let k = 0; k < 6; k++) {
        const fa = turn + (k + 0.5) * (Math.PI / 3);
        if (kit < 0.25 && k === 2) continue;
        box(v3.add(c, [Math.cos(fa) * 0.112, 0.012 + 0.021 * tall, Math.sin(fa) * 0.112]), [0.024, 0.017 * tall, 0.006], -fa, 1);
      }
      torus(v3.add(c, [0, top + 0.025, 0]), 0.056, 0.008, 1, 12);
      ball(v3.add(c, [0, top + 0.022, 0]), 0.048, 20 + i, { hemi: true, seg: 12, rings: 4, scale: [1, 0.62, 1] });
      for (const k of [-1, 1]) if (kit > 0.15 || k > 0) box(v3.add(c, v3.add(v3.scale(tan, k * 0.135 * wide), [0, 0.022, 0])), [0.02, 0.022, 0.02], a, 1);
      if (kit > 0.45 && kit < 0.8) {
        const side = v3.add(c, v3.add(v3.scale(out, 0.15), v3.scale(tan, (kit - 0.62) * 0.5)));
        box(v3.add(side, [0, 0.026, 0]), [0.036, 0.028, 0.026], -a, 1);
      }
    }

    const airlock = (p, yaw, depth) => {
      const n = rotY([0, 0, 1], yaw), side = rotY([1, 0, 0], yaw);
      const at3 = (u, y, w) => v3.add(p, v3.add(v3.add(v3.scale(side, u), v3.scale(n, w)), [0, y, 0]));
      if (depth > 0) box(at3(0, 0.165, -depth), [0.115, 0.165, depth], yaw, 0);
      box(at3(0, 0.145, 0.004), [0.064, 0.135, 0.004], yaw, 1);
      for (const k of [-1, 1]) box(at3(k * 0.076, 0.15, 0.008), [0.012, 0.15, 0.01], yaw, 5);
      box(at3(0, 0.296, 0.008), [0.09, 0.012, 0.012], yaw, 5);
      box(at3(0, 0.318, 0.012), [0.05, 0.006, 0.006], yaw, 9);
      box(at3(0, 0.19, 0.009), [0.02, 0.028, 0.002], yaw, 6);
      box(at3(0, 0.012, 0.06), [0.095, 0.012, 0.055], yaw, 1);
    };
    {
      const c = [-1.85, 0.46, 0.35], d = rotY([1, 0, 0], 0.55), side = rotY([0, 0, 1], 0.55);
      const base = v3.add(v3.add(c, v3.scale(d, -0.36)), v3.scale(side, 0.37));
      airlock([base[0], 0, base[2]], 0.55, 0.11);
      const am = 0.3 + (2.5 / 6) * Math.PI * 2, dir = [-Math.sin(am), 0, -Math.cos(am)];
      airlock([B[0] + dir[0] * 0.545, 0.1, B[2] + dir[2] * 0.545], Math.atan2(dir[0], dir[2]), 0);
    }
    {
      const am = 0.3 + (1.5 / 6) * Math.PI * 2, dir = [-Math.sin(am), 0, -Math.cos(am)], tan = [-dir[2], 0, dir[0]];
      for (const [y0, y1, R] of [[0.02, 0.6, 0.555], [0.58, 0.97, 0.39]]) {
        for (const k of [-1, 1]) {
          const q = v3.add(B, v3.add(v3.scale(dir, R + 0.012), v3.scale(tan, k * 0.035)));
          tube([[q[0], y0, q[2]], [q[0], y1 + 0.06, q[2]]], 0.006, 1, 4);
        }
        for (let y = y0 + 0.04; y < y1; y += 0.042) {
          const a = v3.add(B, v3.add(v3.scale(dir, R + 0.012), v3.scale(tan, -0.035))), b = v3.add(B, v3.add(v3.scale(dir, R + 0.012), v3.scale(tan, 0.035)));
          tube([[a[0], y, a[2]], [b[0], y, b[2]]], 0.0038, 1, 4);
        }
      }
      const rail = [];
      for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        rail.push([B[0] + Math.cos(a) * 0.6, 0.68, B[2] + Math.sin(a) * 0.6]);
      }
      tube(rail, 0.0055, 1, 4);
      tube(rail.map((q) => [q[0], 0.625, q[2]]), 0.0035, 1, 4);
      for (let i = 0; i < 24; i += 2) tube([[rail[i][0], 0.56, rail[i][2]], rail[i]], 0.0055, 1, 4);
    }
    for (const [pts, r, m] of [
      [[[0.66, 0.05, -0.42], [0.95, 0.05, -0.62], [1.16, 0.05, -0.72]], 0.035, 1],
      [[[0.62, 0.035, -0.22], [1.2, 0.035, -0.2], [1.55, 0.035, -0.28]], 0.022, 0],
      [[[-0.4, 0.05, -0.95], [-0.62, 0.05, -1.45], [-0.7, 0.05, -1.75]], 0.04, 1],
      [[[-0.78, 0.03, -0.05], [-1.1, 0.03, 0.02], [-1.45, 0.03, -0.14]], 0.02, 1],
      [[[2.05, 0.04, -0.3], [2.35, 0.04, 0.1], [2.42, 0.04, 0.42]], 0.024, 1],
    ]) {
      tube(pts, r, m, 8);
      for (let i = 0; i + 1 < pts.length; i++) {
        const q = v3.scale(v3.add(pts[i], pts[i + 1]), 0.5);
        box([q[0], q[1] * 0.5, q[2]], [r * 1.3, q[1] * 0.5 + 0.004, 0.018], Math.atan2(pts[i + 1][0] - pts[i][0], pts[i + 1][2] - pts[i][2]), 1);
      }
    }
    const aoCount = V.length / 10;
    {
      const path = PIPE_PATH;
      const pts = [];
      for (let i = 0; i + 1 < path.length; i++) {
        const [x0, z0] = path[i], [x1, z1] = path[i + 1], len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 1.1));
        for (let k = 0; k < n; k++) pts.push([x0 + (x1 - x0) * (k / n), z0 + (z1 - z0) * (k / n)]);
      }
      pts.push(path[path.length - 1]);
      for (let pass = 0; pass < 8; pass++) for (let i = 1; i + 1 < pts.length; i++) pts[i] = [0, 1].map((k) => (pts[i - 1][k] + 2 * pts[i][k] + pts[i + 1][k]) / 4);
      const g = pts.map(([x, z]) => groundAt(x, z));
      let level = g.map((h, i) => {
        let top = h + 0.2;
        for (let k = -5; k <= 5; k++) top = Math.max(top, (g[Math.min(g.length - 1, Math.max(0, i + k))] || 0) + 0.2 - 0.025 * Math.abs(k));
        return top;
      });
      for (let pass = 0; pass < 6; pass++) level = level.map((h, i) => Math.max(g[i] + 0.19, (level[Math.max(0, i - 1)] + 2 * h + level[Math.min(level.length - 1, i + 1)]) / 4));
      const line = pts.map(([x, z], i) => [x, level[i], z]);
      const R = FX.rng(6151);
      const acrossAt = (i) => {
        const q = line[Math.min(line.length - 1, i + 1)], o = line[Math.max(0, i - 1)];
        const run = v3.norm([q[0] - o[0], 0, q[2] - o[2]]);
        return [-run[2], 0, run[0]];
      };
      tube(line, 0.085, 16, 12);
      tube(line.map((p, i) => v3.add(p, v3.add(v3.scale(acrossAt(i), 0.19), [0, -0.05, 0]))), 0.034, 1, 8);
      let since = 0, gapNext = 0.6, joint = 0.9;
      for (let i = 0; i < line.length; i++) {
        const p = line[i], q = line[Math.min(line.length - 1, i + 1)], o = line[Math.max(0, i - 1)];
        const run = v3.norm([q[0] - o[0], 0, q[2] - o[2]]), across = [-run[2], 0, run[0]], yaw = Math.atan2(run[0], run[2]);
        const step = Math.hypot(p[0] - o[0], p[2] - o[2]);
        since += step; joint -= step;
        if (joint <= 0) {
          joint = 0.8 + 2.2 * R();
          cyl(v3.add(p, v3.scale(run, -0.026)), v3.add(p, v3.scale(run, 0.026)), 0.11, 0.11, 12, 1);
          if (R() < 0.22) {
            box(v3.add(p, [0, 0.11, 0]), [0.05, 0.05, 0.06], yaw, 1);
            cyl(v3.add(p, [0, 0.16, 0]), v3.add(p, [0, 0.24, 0]), 0.008, 0.008, 5, 1);
            torus(v3.add(p, [0, 0.245, 0]), 0.07, 0.008, 5, 14);
          }
        }
        if (since < gapNext) continue;
        since = 0; gapNext = 0.7 + 1.5 * R() * R();
        const gap = p[1] - 0.085 - g[i], kind = R();
        if (gap < 0.62) {
          const hh = Math.max(0.05, gap * 0.5 + 0.08);
          if (kind < 0.55) {
            box([p[0] + across[0] * 0.06, g[i] - 0.08 + hh, p[2] + across[2] * 0.06], [0.14 + 0.1 * R(), hh, 0.05 + 0.06 * R()], yaw + (R() - 0.5) * 0.25, 15);
          } else {
            for (const k of [-0.11, 0.26]) {
              const f = [p[0] + across[0] * k, g[i] - 0.06, p[2] + across[2] * k];
              box(f, [0.085, 0.11, 0.085], yaw, 15);
              tube([f, [f[0], p[1] - 0.085, f[2]]], 0.056, 1, 8);
            }
            tube([v3.add(p, v3.add(v3.scale(across, -0.15), [0, -0.105, 0])), v3.add(p, v3.add(v3.scale(across, 0.3), [0, -0.105, 0]))], 0.052, 1, 8);
          }
          cyl(v3.add(p, v3.scale(run, -0.008)), v3.add(p, v3.scale(run, 0.008)), 0.096, 0.096, 12, 1);
          continue;
        }
        const foot = g[i] - 0.25, hgt = p[1] - 0.085 - foot, spread = 0.12 + hgt * 0.16;
        const L = [p[0] + across[0] * spread, foot, p[2] + across[2] * spread], Rr = [p[0] - across[0] * spread, foot, p[2] - across[2] * spread];
        const tl = v3.add(p, v3.add(v3.scale(across, 0.11), [0, -0.085, 0])), tr = v3.add(p, v3.add(v3.scale(across, -0.11), [0, -0.085, 0]));
        tube([L, tl], 0.062, 1, 8);
        tube([Rr, tr], 0.062, 1, 8);
        tube([tl, v3.add(p, v3.add(v3.scale(across, 0.24), [0, -0.085, 0]))], 0.044, 1, 6);
        tube([tl, tr], 0.052, 1, 8);
        tube([L, tr], 0.028, 1, 5);
        tube([Rr, tl], 0.028, 1, 5);
        for (const q of [L, Rr]) box([q[0], g[i] - 0.02, q[2]], [0.075, 0.075, 0.075], yaw, 15);
        for (let k = 1; k * 0.55 < hgt - 0.25; k++) {
          const a = v3.add(L, v3.scale(v3.sub(tl, L), (k * 0.55) / hgt)), b = v3.add(Rr, v3.scale(v3.sub(tr, Rr), (k * 0.55) / hgt));
          const a0 = v3.add(L, v3.scale(v3.sub(tl, L), ((k - 1) * 0.55) / hgt));
          tube([a, b], 0.034, 1, 5);
          tube([a0, b], 0.03, 1, 5);
        }
      }
    }
    for (const [x, z, h, phase] of [[-15, -58, 4.2, 0.0], [17, -68, 5.6, 0.37], [33, -47, 3.0, 0.71]]) {
      const y = groundAt(x, z) - 0.3;
      const foot = (i) => {
        const a = (i / 3) * Math.PI * 2 + 0.4;
        return [Math.cos(a), Math.sin(a)];
      };
      const leg = (i, t) => {
        const [cx, cz] = foot(i), r = 0.45 * (1 - t) + 0.08 * t;
        return [x + cx * r, y + h * t, z + cz * r];
      };
      for (let i = 0; i < 3; i++) {
        tube([leg(i, 0), leg(i, 1)], 0.045, 1, 4);
        for (let k = 0; k < 6; k++) tube([leg(i, k / 6), leg(i + 1, (k + 1) / 6)], 0.022, 1, 3);
      }
      cyl([x, y + h, z], [x, y + h + 0.5, z], 0.04, 0.025, 6, 1);
      ball([x, y + h + 0.56, z], 0.11, 14, { seg: 8, rings: 6 });
      for (let k = V.length - 10; k >= 0 && V[k + 6] === 14; k -= 10) V[k + 7] = phase;
      box([x + 0.12, y + h * 0.72, z], [0.02, 0.16, 0.16], 0.5, 0);
    }

    const out = new Float32Array(V);
    out.aoCount = aoCount;
    return out;
  }

  const NTRAIL = 12, NBURST = 10, NLOBE = 96;
  const SMOKE = `
#include <common>
#include <color>
#include <camera>
#include <scenedepth>
#include <noisetex>
#include <strata>
#include <sdf>
${SKY}
#define NT ${NTRAIL}
#define NB ${NBURST}
#define NLOBE ${NLOBE}
#define NFAN 6
#define NIV 56
#define NSTEP 208
uniform float uStride;
uniform float uTime, uFrame;
uniform vec4 uTA[NT], uTB[NT], uTC[NT];
uniform int uNT;
uniform vec4 uBH[NB];
uniform vec4 uBS[NB];
uniform vec4 uBN[NB];
uniform float uBG[NB];
uniform int uNB;
uniform vec4 uLo[NLOBE];
uniform vec4 uLm[NLOBE];
uniform vec4 uFA[NFAN];
uniform vec4 uFB[NFAN];
uniform vec4 uFC[NFAN];
uniform int uNFan;
uniform float uBlast;
uniform vec2 uBlastDir;
uniform vec3 uHit;
uniform sampler2D uFireVol, uFireAux;
uniform float uFireOn;
const vec3 DC = vec3(${DC.map(gf).join(',')});
const float DR = ${gf(DR)};
const float HT = ${gf(HEAVY_T)};
layout(location = 0) out vec4 oF;
layout(location = 1) out vec4 oB;

float lump(vec4 a){ return linstep(0.3, 0.68, a.g) * 0.62 + linstep(0.6, 0.88, a.r) * 0.38; }
vec3 pathAt(int i, float s){ return mix(uTA[i].xyz, uTB[i].xyz, s) + vec3(0.0, uTC[i].x * 4.0 * s * (1.0 - s), 0.0); }
const vec3 WIND = vec3(0.16, 0.05, 0.05);
vec3 shearAt(float y){ return vec3(0.22 * sin(y * 0.83 + 1.1), 0.0, 0.14 * cos(y * 0.57 + 0.4)); }

float fanReach(int i){ float a = uFA[i].w; return uFB[i].z * (1.0 - exp(-a * 5.5)) + 0.18 * a; }
float fanDens(int i, vec3 p, bool fine, out float lum, out float side){
  lum = 0.5; side = 0.0;
  float a = uFA[i].w;
  vec3 rel = p - uFA[i].xyz - vec3(-0.22, 0.012, -0.07) * a;
  vec2 D = uFB[i].xy, N = vec2(-D.y, D.x);
  float al = dot(rel.xz, D), lat = dot(rel.xz, N), y = rel.y;
  float reach = fanReach(i);
  float wid = uFB[i].w, hgt = uFC[i].x;
  if (al < -0.75 || al > reach * 1.2 + 0.95 || abs(lat) > wid * 1.6 + 0.9 || y < -0.04 || y > hgt * 2.0 + 1.05) return 0.0;
  float seed = uFC[i].y;
  int si = int(seed * 97.0);
  float grow = 0.5 + 0.5 * smoothstep(0.0, 0.45, a) + 0.45 * min(a, 1.8);
  float d = 10.0, W = 0.0;
  vec3 C = vec3(0.0);
  for (int j = 0; j < 5; j++){
    vec3 h = hashI3(ivec3(j, si, 71));
    float f = (float(j) + 0.15 + 0.85 * h.x) / 5.0;
    float lift = hgt * (0.3 + 1.2 * h.z) * (1.15 - 0.7 * f) * (1.0 - exp(-a * 4.5)) - 0.07 * a * a;
    vec3 c = vec3(reach * f, max(lift, 0.02), (h.y - 0.5) * wid * (0.5 + 1.5 * f));
    float rj = (0.1 + 0.09 * h.x + 0.16 * f) * grow;
    vec3 q = vec3(al, y, lat) - c;
    q.y *= 1.2;
    q.x *= 0.72;
    float dj = length(q) / rj;
    d = smin(d, dj, 0.3);
    float w = exp(-dj * dj * 0.8);
    W += w; C += w * c;
  }
  if (d > 2.0) return 0.0;
  C = W > 1e-4 ? C / W : vec3(al, y, lat);
  vec3 q = (vec3(al, y, lat) - C * vec3(0.0, 0.4, 0.2)) * vec3(0.85, 1.0, 1.0) / grow + seed * 9.0 + vec3(0.0, -a * 0.25, 0.0);
  q += (textureLod(uNoise, q * 0.6 + 0.29, 0.0).gba - 0.5) * 0.12;
  vec4 n0 = textureLod(uNoise, q * 1.25, 0.0);
  vec4 n1 = textureLod(uNoise, q * 3.0 + 0.37, 0.0);
  vec4 n2 = fine ? textureLod(uNoise, q * 7.2 + 0.71, 0.0) : vec4(0.5);
  float relief = lump(n0) * 0.46 + lump(n1) * 0.34 + (fine ? lump(n2) : 0.5) * 0.2;
  float torn = smoothstep(0.45, 1.5, a);
  float hung = smoothstep(0.8, 2.0, a);
  float dens = smoothstep(0.0, 0.25 + 0.6 * hung, 1.42 - d - (1.05 + 0.3 * torn) * (1.0 - relief));
  vec3 ray = normalize(vec3(al + 0.12, y * 1.5, lat) + (n0.gbr - 0.5) * (0.12 + 0.5 * length(vec2(al, lat))));
  float jet = textureLod(uNoise, ray * 2.4 + seed * 3.1 + vec3(0.0, 0.0, -a * 0.1), 0.0).g;
  dens *= mix(1.0, 0.42 + 1.3 * smoothstep(0.38, 0.62, jet), smoothstep(0.12, 0.55, length(vec2(al, lat)) / max(reach, 0.05)));
  float uc = clamp(al / max(reach, 0.05), 0.0, 1.0);
  float ends = max(max(-uc * 5.0, (al / max(reach, 0.05) - 1.02) * 4.0), 0.0);
  float skirt = length(vec2(lat / (wid * (1.05 + uc)), max(y, 0.0) / (0.07 + 0.16 * uc))) + ends + (0.72 - n1.r) * (2.0 - 0.9 * hung) + (0.5 - n2.a) * (0.35 - 0.25 * hung);
  dens = max(dens, 0.85 * smoothstep(1.0 + 0.2 * hung, 0.62 - 0.3 * hung, skirt));
  vec3 off = vec3(al - C.x, y - C.y, lat - C.z);
  side = dot(vec3(D.x * off.x + N.x * off.z, off.y, D.y * off.x + N.y * off.z), uSunDir) / (0.16 * grow) + (n0.g - 0.45) * 1.2;
  lum = mix(0.36 + 0.34 * relief, 0.52, 0.5 * hung);
  float fade = smoothstep(0.0, 0.3, a) * exp(-a * 0.6) * (1.0 - smoothstep(1.35, 2.55, a));
  float clip = smoothstep(-0.02, 0.06, y) * smoothstep(DR - 0.02, DR + 0.08, length(p - DC));
  return dens * fade * clip * uFC[i].z * (0.55 + 0.45 * smoothstep(0.05, 0.35, a));
}

uniform sampler2DShadow uShadowMap;
uniform mat4 uShadowVP;
uniform vec4 uShadowInfo;
float sunOn(vec3 p){
  vec4 c = uShadowVP * vec4(p, 1.0);
  vec3 q = c.xyz / c.w * 0.5 + 0.5;
  if (any(lessThan(q.xy, vec2(0.004))) || any(greaterThan(q.xy, vec2(0.996))) || q.z > 1.0) return 1.0;
  return mix(1.0, texture(uShadowMap, vec3(q.xy, q.z - uShadowInfo.z * 2.0)), uShadowInfo.w);
}
float gOver = 0.0;
float trailRad(float w, float age){ return w * (0.018 + 0.112 * sqrt(age + 0.003) + 0.15 * age); }
float trailDens(int i, int k, vec3 p, out float glow, out float lum, out float side){
  glow = 0.0; lum = 0.5; side = 0.0;
  float t0 = uTA[i].w, t1 = uTB[i].w;
  float sa = float(k) / 3.0, sb = float(k + 1) / 3.0;
  float carve = 1.0;
  if (uBlast < 3.0 && t0 < HT){
    vec3 h = p - uHit; float dh = length(h);
    float R = (0.55 + 0.95 * smoothstep(0.08, 0.9, uBlast)) * smoothstep(0.0, 0.08, uBlast);
    dh += (textureLod(uNoise, p * 0.9 + 0.3, 0.0).b - 0.5) * 0.9 * R;
    carve = smoothstep(0.7 * R, 1.35 * R + 0.001, dh);
    if (carve <= 0.0) return 0.0;
    p -= h / max(dh, 1e-3) * min(R * 0.6, dh * 0.5) * exp(-max(dh - R, 0.0) / max(R, 0.1));
  }
  vec3 a = pathAt(i, sa), b = pathAt(i, sb), ab = b - a;
  float head = clamp((uTime - t0) / (t1 - t0), 0.0, 1.0);
  vec3 wind = WIND + shearAt(p.y) + vec3(0.04, 0.0, 0.012) * clamp(p.y - 3.0, -1.5, 7.0);
  float s = mix(sa, sb, clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0));
  float age = max(uTime - mix(t0, t1, min(s, head)), 0.0);
  s = mix(sa, sb, clamp(dot(p - wind * age - a, ab) / dot(ab, ab), 0.0, 1.0));
  float behind = 0.0;
  if (s > head){ behind = s - head; s = head; }
  if (behind > 0.012) return 0.0;
  age = max(uTime - mix(t0, t1, s), 0.0);
  float w = uTC[i].y, seed = uTC[i].z;
  float arc = s * length(uTB[i].xyz - uTA[i].xyz);
  vec3 c = pathAt(i, s) + wind * age;
  float lim = trailRad(w, age) * 3.75 + 1.2 * w * min(age, 2.2) + 0.12;
  if (dot(p - c, p - c) > lim * lim) return 0.0;
  float kw = max(w, 1.0), kb = sqrt(kw);
  vec3 k1 = curlT(vec3(arc * 0.07 / kw + seed, age * 0.07, seed * 3.1));
  vec3 k2 = curlT(vec3(arc * 0.17 / kw + seed * 5.0, age * 0.19, 0.5));
  vec3 disp = (k1 * 0.8 + k2 * 0.13) * w * min(age, 2.2) * 0.52 * (0.55 + 1.0 * fract(seed * 7.31 + 0.13));
  disp += curlT(vec3(arc * 0.33 / kw + seed * 2.0, age * 0.4, 0.21)) * w * min(sqrt(age) * 0.9, 0.7) * 0.11;
  vec3 T = normalize(ab);
  c += disp - T * dot(disp, T);
  vec3 rel = p - c;
  float r = trailRad(w, age);
  float arcN = arc + (textureLod(uNoise, vec3(arc * 0.29 + seed * 5.0, 0.63, 0.19), 0.0).b - 0.5) * 1.3;
  float lo = textureLod(uNoise, vec3(arcN * 0.43 / kb + seed * 7.0, arcN * 0.167 / kb + 0.13, arcN * 0.059 + 0.51), 0.0).b;
  float hi = textureLod(uNoise, vec3(arcN * 0.9 + seed * 3.0, arcN * 0.233 + age * 0.1, arcN * 0.117 + 0.27), 0.0).b;
  r *= (0.91 + 0.18 * lo) * (0.95 + 0.1 * hi);
  float knot = textureLod(uNoise, vec3(arcN * 0.71 / kb + seed * 4.0, arcN * 0.283 / kb + age * 0.25, arcN * 0.119 / kb + 0.61), 0.0).g;
  float swell = textureLod(uNoise, vec3(arc * 0.11 / kb + seed * 11.0, 0.29, 0.83), 0.0).b;
  r *= mix(1.0, 0.95 + 0.1 * smoothstep(0.22, 0.66, knot), smoothstep(0.36, 0.62, textureLod(uNoise, vec3(arc * 0.19 / kb + seed * 6.0, 0.77, 0.41), 0.0).b) * 0.8 + 0.2);
  r *= mix(0.8, 1.16, smoothstep(0.36, 0.64, swell));
  if (uTC[i].w == 0.0) r *= 1.0 + 0.9 * smoothstep(1.3, 0.1, (1.0 - s) * length(uTB[i].xyz - uTA[i].xyz)) * smoothstep(0.0, 0.7, uTime - t1);
  float d = length(rel);
  if (d > r * 2.3) return 0.0;
  vec3 e1 = normalize(cross(T, vec3(0.0, 1.0, 0.0)) + vec3(1e-4, 0.0, 0.0)), e2 = cross(T, e1);
  vec2 cs = vec2(dot(rel, e1), dot(rel, e2)) / r;
  float tw = arcN * 0.35 / kb + seed * 5.0;
  vec2 tcs = mat2(cos(tw), sin(tw), -sin(tw), cos(tw)) * cs;
  float rw = 0.2 * kb;
  vec3 nq = vec3(arc, tcs * rw) + vec3(seed * 3.7, seed * 9.0, seed * 5.3) + vec3(0.0, age * 0.03, -age * 0.04);
  nq += (textureLod(uNoise, nq * 0.31 + 0.17, 0.0).gba - 0.5) * 0.36 * kb;
  vec4 n0 = textureLod(uNoise, nq * vec3(0.83, 1.0, 1.0) / kb, 0.0);
  vec4 n1 = textureLod(uNoise, nq * 2.3 / kb + 0.31, 0.0);
  vec4 n3 = textureLod(uNoise, nq * 5.6 / kb + 0.13, 0.0);
  float n2 = n3.a;
  float la = lump(n0), lb = lump(n1), lc = lump(n3);
  float relief = la * 0.48 + lb * 0.33 + lc * 0.19;
  float hung = smoothstep(0.25, 1.7, age);
  float deep = 1.28 - d / r - (0.95 + 0.25 * hung) * (1.0 - relief);
  float dens = smoothstep(0.0, mix(0.2, 0.85, hung), deep) * mix(1.0, 0.45 + 1.0 * n0.b, hung);
  dens *= smoothstep(DR - 0.01, DR + 0.08, length(p - DC));
  if (dens <= 0.0) return 0.0;
  float thin = min(0.12 / (0.05 + r), 1.0);
  float heavyT = max(uTC[i].w, 0.0);
  float lead = uTC[i].w < 0.0 ? 0.05 : 0.3;
  float foot = uTC[i].w < 0.0 ? 0.0 : smoothstep(2.2, 0.4, (1.0 - s) * length(uTB[i].xyz - uTA[i].xyz));
  float life = smoothstep(0.0, 0.012, age) * exp(-age * (0.95 - 0.35 * heavyT - 0.35 * foot * (1.0 - heavyT)))
    * (1.0 - smoothstep(0.35 + 0.45 * heavyT + 0.35 * foot * (1.0 - heavyT), 1.05 + 1.35 * heavyT + 0.65 * foot * (1.0 - heavyT), uTime - t1)) * smoothstep(0.02, lead, s);
  float gap = textureLod(uNoise, vec3(arc * 0.23 + seed * 2.0, arc * 0.071 + age * 0.05, arc * 0.031 + 0.77), 0.0).b;
  life *= mix(1.0, exp(-max(uTime - t1, 0.0) * 5.5), gOver * smoothstep(3.2, 1.2, length(p - DC) - DR));
  dens *= thin * life * carve * mix(1.0, 0.45 + 0.95 * smoothstep(0.36, 0.66, gap), smoothstep(0.15, 0.9, age));
  dens *= smoothstep(0.012, 0.0, behind) * mix(1.0, 0.7, smoothstep(0.3, 1.3, age));
  glow = exp(-max(uTime - t1, 0.0) / 0.1) * (exp(-age / 0.045) + 0.2 * exp(-age / 0.17) * (0.55 + 0.9 * hi)) * (1.0 - smoothstep(0.2, 1.1, d / r));
  if (uTime > t1) glow += 0.55 * exp(-(1.0 - s) * length(uTB[i].xyz - uTA[i].xyz) / 0.9) * exp(-(uTime - t1) / 0.32)
    * smoothstep(0.35, 0.68, hi * 0.6 + n0.g * 0.4) * (1.0 - smoothstep(0.15, 0.9, d / r));
  if (uTime > t1) glow += 0.75 * exp(-sq((1.0 - s) * length(uTB[i].xyz - uTA[i].xyz) / 0.55)) * exp(-(uTime - t1) / 0.2)
    * (0.75 + 0.5 * n2) * (1.0 - smoothstep(0.05, 0.7, d / r));
  side = dot(rel, uSunDir) / r;
  lum = 0.4 + 0.42 * relief;
  return dens;
}

float cloudDens(int b, vec3 p, bool fine, out float heat, out float lum, out float side, out float high, out float soot){
  heat = 0.0; lum = 0.5; side = 0.0; high = 0.0; soot = 0.0;
  vec4 H = uBH[b];
  int first = int(H.x + 0.5), cnt = int(H.y + 0.5);
  float tau = H.w;
  vec3 N = uBN[b].xyz;
  float d = 10.0, W = 0.0, Wd = 0.0, Wh = 0.0, Ws = 0.0, R = 0.0;
  vec3 C = vec3(0.0);
  for (int j = 0; j < 18; j++){
    if (j >= cnt) break;
    vec4 L = uLo[first + j];
    vec4 M = uLm[first + j];
    vec3 q = p - L.xyz;
    q += N * dot(q, N) * M.z;
    float dj = length(q) / L.w;
    if (dj > 2.4) continue;
    d = smin(d, dj, 0.45);
    float w = 1.0 - dj / 2.4; w = w * w * w + 1e-4;
    W += w; C += w * L.xyz; R += w * L.w; Wd += w * M.x; Wh += w * M.y; Ws += w * M.w;
  }
  if (W <= 0.0 || d > 2.1) return 0.0;
  C /= W; R /= W; Wd /= W; Wh /= W; Ws /= W;
  vec3 l = (p - C) / R;
  side = dot(l, uSunDir);
  high = p.y - uBN[b].w;
  bool earth = H.z > 0.5;
  vec3 nq = (p - uBS[b].xyz) * (1.75 / max(uBS[b].w, 0.1)) + vec3(uBG[b] * 0.173, -tau * 0.11, uBG[b] * 0.39);
  nq += (textureLod(uNoise, nq * 0.41 + 0.23, 0.0).gba - 0.5) * 0.16;
  vec4 n0 = textureLod(uNoise, nq, 0.0);
  vec4 n1 = textureLod(uNoise, nq * 2.4 + vec3(0.19, -tau * 0.05, 0.57), 0.0);
  float la = lump(n0), lb = lump(n1), lc = fine ? lump(textureLod(uNoise, nq * 5.7 + 0.83, 0.0)) : 0.5;
  float relief = la * 0.46 + lb * 0.34 + lc * 0.2;
  float bite = earth ? 1.2 + 0.25 * smoothstep(0.7, 3.0, tau) : Wh < -0.5 ? 1.6 : 1.05;
  float soft = earth ? mix(0.22, 0.75, smoothstep(0.4, 2.4, tau)) : mix(0.3, 0.85, smoothstep(0.15, 1.3, tau));
  d += bite * (1.0 - relief) - 0.45;
  float dens = smoothstep(0.0, soft, 1.05 - d) * Wd;
  dens *= H.z > 0.5 ? smoothstep(-0.03, 0.09, p.y - uBN[b].w) : smoothstep(DR - 0.02, DR + 0.07, length(p - DC));
  heat = Wh * saturate(1.45 - d * 1.15 + (n1.g - 0.55) * 1.6);
  soot = Ws;
  lum = 0.47 + 0.42 * relief;
  return dens;
}
float cloudShade(int b, vec3 p){
  vec4 H = uBH[b];
  int first = int(H.x + 0.5), cnt = int(H.y + 0.5);
  float od = 0.0;
  for (int j = 0; j < 18; j++){
    if (j >= cnt) break;
    vec4 L = uLo[first + j];
    vec4 M = uLm[first + j];
    vec3 oc = L.xyz - p;
    float tc = dot(oc, uSunDir), r = L.w * 0.8;
    float d2 = max(dot(oc, oc) - tc * tc, 0.0);
    od += M.x * exp(-d2 / (r * r)) * smoothstep(-1.1, 1.1, tc / r) * r * 1.77;
  }
  return od;
}

void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 ro = uCamPos, rd = rayDir(gl_FragCoord.xy);
  float sd = sceneDistance(uv);
  oF = vec4(0.0, 0.0, 0.0, 1.0); oB = vec4(0.0, 0.0, 0.0, 1.0);
  vec3 oc = ro - DC; float bq = dot(oc, rd); float hq = bq * bq - dot(oc, oc) + DR * DR;
  float tDome = hq > 0.0 ? -bq + sqrt(hq) : 1e9;
  gOver = smoothstep(0.0, 2.6, hq);

  float iA[NIV], iB[NIV]; int iK[NIV]; int n = 0;
  for (int i = 0; i < NT; i++){
    if (i >= uNT) break;
    float t0 = uTA[i].w, t1 = uTB[i].w;
    float head = clamp((uTime - t0) / (t1 - t0), 0.0, 1.0);
    for (int k = 0; k < 3; k++){
      if (n >= NIV) break;
      float sa = float(k) / 3.0, sb = float(k + 1) / 3.0;
      if (head < sa) break;
      float age = max(uTime - mix(t0, t1, sa), 0.0), ageB = max(uTime - mix(t0, t1, min(sb, head)), 0.0);
      vec3 a = pathAt(i, sa), b = pathAt(i, min(sb, head + 0.01));
      a += (WIND + shearAt(a.y)) * age; b += (WIND + shearAt(b.y)) * ageB;
      float rad = trailRad(uTC[i].y, age) * 2.7 + abs(uTC[i].x) * 0.12 + 0.1 * age + min(age, 2.2) * 0.98 * uTC[i].y + 0.08;
      vec3 ab = b - a, ao = ro - a;
      float abab = dot(ab, ab), abrd = dot(ab, rd), abao = dot(ab, ao), rdao = dot(rd, ao);
      float den = abab - abrd * abrd;
      float h = den > 1e-5 ? clamp((abao - rdao * abrd) / den, 0.0, 1.0) : 0.0;
      float tc = dot(a + ab * h - ro, rd);
      float dist = length(ro + rd * tc - a - ab * h);
      if (dist > rad || tc < 0.0) continue;
      float sinA = sqrt(max(den / max(abab, 1e-5), 0.04));
      float half_ = sqrt(rad * rad - dist * dist) / sinA;
      iA[n] = max(tc - half_, 0.0); iB[n] = min(tc + half_, sd); iK[n] = i * 3 + k;
      if (iB[n] > iA[n]) n++;
    }
  }
  for (int i = 0; i < NB; i++){
    if (i >= uNB || n >= NIV) break;
    vec3 o = ro - uBS[i].xyz; float R = uBS[i].w;
    float b = dot(o, rd); float h = b * b - dot(o, o) + R * R;
    if (h <= 0.0) continue;
    h = sqrt(h);
    iA[n] = max(-b - h, 0.0); iB[n] = min(-b + h, sd); iK[n] = 100 + i;
    if (iB[n] > iA[n]) n++;
  }
  for (int i = 0; i < NFAN; i++){
    if (i >= uNFan || n >= NIV) break;
    float reach = fanReach(i);
    vec3 c = uFA[i].xyz + vec3(uFB[i].x, 0.0, uFB[i].y) * reach * 0.55 + vec3(0.0, uFC[i].x * 0.7, 0.0) + vec3(-0.22, 0.012, -0.07) * uFA[i].w;
    float R = length(vec2(reach * 0.65 + 0.35, max(uFB[i].w * 1.6, uFC[i].x * 2.0))) + 0.95;
    vec3 o = ro - c; float b = dot(o, rd); float h = b * b - dot(o, o) + R * R;
    if (h <= 0.0) continue;
    h = sqrt(h);
    iA[n] = max(-b - h, 0.0); iB[n] = min(-b + h, sd); iK[n] = 200 + i;
    if (iB[n] > iA[n]) n++;
  }
  if (n == 0) return;
  float t0 = 1e9, t1 = 0.0;
  for (int i = 0; i < n; i++){ t0 = min(t0, iA[i]); t1 = max(t1, iB[i]); }

  float jit = fxStratum(gl_FragCoord.xy, uFrame);
  float t = t0;
  float fireT = 1.0, fireD = 1e9;
  if (uFireOn > 0.5){ fireT = textureLod(uFireVol, uv, 0.0).a; fireD = textureLod(uFireAux, uv, 0.0).r; }
  float mu = dot(rd, uSunDir);
  float phase = 0.55 + 0.9 * pow(max(mu, 0.0), 3.0);
  const vec3 SUNC = vec3(1.7, 0.88, 0.56);
  vec3 airCol = skyGrad(normalize(vec3(rd.x, max(rd.y, 0.015), rd.z)));
  float airK = ${gf(AIR.falloff)} * rd.y;
  vec3 colF = vec3(0.0), colB = vec3(0.0);
  float TF = 1.0, TB = 1.0;
  bool first = true;
  for (int it = 0; it < NSTEP; it++){
    if (t >= t1) break;
    bool inside = false; float next = 1e9; float ds = 0.14 * uStride; float left = 0.0;
    for (int i = 0; i < NIV; i++){
      if (i >= n) break;
      if (t >= iA[i] && t <= iB[i]){ inside = true; ds = min(ds, max((iB[i] - iA[i]) / 16.0, 0.03) * uStride); }
      else if (iA[i] > t) next = min(next, iA[i]);
      left += max(iB[i] - max(iA[i], t), 0.0);
    }
    if (!inside){ if (next > 1e8) break; t = next + 0.001; first = true; continue; }
    ds = max(ds, min(left, t1 - t) / max(float(NSTEP - 6 - it), 1.0));
    float tt = t + (first ? ds * jit : 0.0);
    first = false;
    vec3 p = ro + rd * tt;
    bool far_ = tt > tDome && hq > 0.0;
    float Tnow = far_ ? TB : TF;
    float dd = max(length(p - DC) - DR, 0.0);
    vec3 underLight = vec3(0.004, 0.035, 0.075) * exp(-dd * 2.2);
    float sunV = sunOn(p);
    vec3 blastLight = uBlast < 3.0 ? vec3(2.6, 1.1, 0.36) * exp(-uBlast * 3.0) / (1.0 + 0.12 * dot(p - uHit, p - uHit)) : vec3(0.0);
    float sum = 0.0, glow = 0.0;
    vec3 Sacc = vec3(0.0), E = vec3(0.0);
    float seen[NT];
    for (int i = 0; i < NT; i++) seen[i] = 0.0;
    float trail = 0.0, tShadow = 0.0, tLum = 0.5, tSide = 0.0, lw = 0.0;
    float grit = 0.0, gritShadow = 0.0, gritLum = 0.5, gritSide = 0.0;
    for (int i = 0; i < NIV; i++){
      if (i >= n) break;
      if (tt < iA[i] || tt > iB[i]) continue;
      int k = iK[i];
      if (k >= 200){
        float l, sd_;
        float d = fanDens(k - 200, p, true, l, sd_);
        if (d > 0.0){
          grit += d * 12.0; gritLum = l; gritSide = sd_;
          float l2, s2;
          if (d > 0.08 && grit * Tnow > 0.2) gritShadow += fanDens(k - 200, p + uSunDir * 0.13, false, l2, s2) * 3.2 + fanDens(k - 200, p + uSunDir * 0.42, false, l2, s2) * 3.6;
        }
      } else if (k < 100){
        int ti = k / 3, seg = k - ti * 3;
        float g, l, sd_;
        float d = trailDens(ti, seg, p, g, l, sd_);
        float add = max(d - seen[ti], 0.0);
        seen[ti] = max(seen[ti], d);
        trail += add * 13.0;
        if (add > 0.0){ float w = add / (add + lw); tLum = mix(tLum, l, w); tSide = mix(tSide, sd_, w); lw += add; }
        glow = max(glow, g);
        if (add > 0.08 && Tnow > 0.15){ float g2, l2, s2; tShadow += trailDens(ti, seg, p + uSunDir * 0.13, g2, l2, s2) * 4.6; }
      } else {
        int b = k - 100;
        float heat, l, sd_, high, soot;
        float d = cloudDens(b, p, true, heat, l, sd_, high, soot);
        if (d <= 0.0) continue;
        bool ground = uBH[b].z > 0.5;
        bool isCol = uBH[b].z > 0.2 && !ground;
        float K = ground ? 7.5 : isCol ? 8.2 : 7.0;
        float dens = d * K;
        float od = 0.0;
        if (Tnow * d > 0.02){
          od = cloudShade(b, p) * K * 0.42;
          float h2, l2, s2, y2, o2;
          od += cloudDens(b, p + uSunDir * 0.1, false, h2, l2, s2, y2, o2) * K * (ground ? 0.24 : isCol ? 0.28 : 0.13);
        }
        float lit = (exp(-od) + 0.4 * exp(-od * 0.2)) / 1.4;
        float crease = smoothstep(0.55, 0.86, l);
        vec3 alb = ground ? mix(vec3(0.4, 0.2, 0.135), vec3(0.075, 0.058, 0.054), soot) : mix(vec3(0.36, 0.26, 0.2), vec3(0.085, 0.064, 0.058), soot);
        alb *= 0.7 + 0.6 * crease;
        vec3 amb = mix(vec3(0.175, 0.125, 0.125), vec3(0.13, 0.165, 0.235), saturate(high * 0.55 + 0.25));
        float hemi = 0.65 + 0.7 * crease, rake = 0.12 + 0.95 * smoothstep(-0.55, 0.7, sd_);
        if (ground){
          hemi *= (0.3 + 0.7 * exp(-od * 0.45)) * (0.45 + 0.55 * smoothstep(0.02, 0.45, high));
          rake = 0.04 + 1.55 * smoothstep(-0.3, 0.75, sd_);
          alb *= 0.55 + 0.8 * crease;
        }
        if (isCol){
          rake = 0.12 + 1.45 * smoothstep(-0.35, 0.75, sd_);
          alb *= 0.78 + 0.5 * crease;
          lit = mix(lit, 1.0, 0.1);
          hemi *= 1.05 + 0.45 * exp(-od * 0.45);
        }
        vec3 S = alb * (SUNC * sunV * lit * phase * rake + amb * hemi + blastLight);
        S += underLight * (0.25 + crease) * (1.0 - 0.6 * soot);
        Sacc += S * dens; sum += dens;
        if (heat > 0.02){
          float tk = saturate(heat);
          E += blackbodyColor(mix(1150.0, 2500.0, tk * tk)) * tk * tk * (0.3 + 1.6 * sq(1.0 - crease)) * 9.0 * dens;
        }
      }
    }
    if (trail > 0.001 || glow > 0.01){
      float shade = exp(-tShadow * 1.25) * (0.06 + 0.94 * smoothstep(-0.15, 0.65, tSide));
      float crease = smoothstep(0.42, 0.78, tLum);
      vec3 alb = vec3(0.175, 0.155, 0.148) * (0.32 + 1.35 * crease);
      vec3 amb = mix(vec3(0.19, 0.14, 0.14), vec3(0.15, 0.185, 0.265), saturate(p.y * 0.3 + 0.25));
      vec3 S = alb * (vec3(4.9, 2.45, 1.5) * sunV * shade * phase + amb * (0.7 + 0.5 * crease) + blastLight) + underLight * (0.3 + crease);
      Sacc += S * trail; sum += trail;
      E += vec3(1.0, 0.42, 0.1) * glow * 9.0 * (trail + 3.0);
    }
    if (grit > 0.001){
      float gc = smoothstep(0.42, 0.64, gritLum);
      vec3 dAlb = mix(vec3(0.12, 0.055, 0.038), vec3(0.36, 0.18, 0.118), gc) * (0.5 + 0.85 * gc);
      vec3 S = dAlb * (SUNC * sunV * exp(-gritShadow * 1.7) * phase * (0.06 + 1.45 * smoothstep(-0.2, 0.7, gritSide)) + vec3(0.09, 0.14, 0.2) * (0.55 + 0.55 * saturate(p.y)) * (0.5 + 0.5 * exp(-gritShadow * 0.6)));
      S += underLight * (0.4 + gc) + dAlb * blastLight * saturate(dot(p.xz / max(length(p.xz), 1e-3), uBlastDir) + 0.3);
      Sacc += S * grit; sum += grit;
    }
    if (sum > 0.001){
      float se = sum;
      vec3 S = Sacc / se;
      float run = abs(airK) < 1e-4 ? tt : (1.0 - exp(-airK * tt)) / airK;
      float haze = 1.0 - exp(-${gf(AIR.density)} * exp(-${gf(AIR.falloff)} * ro.y) * max(run, 0.0));
      S = mix(S, airCol * mix(0.3, 1.0, sunV), haze);
      E *= 1.0 - haze;
      float tr = exp(-se * ds * mix(1.0, fireT, smoothstep(-0.25, 0.25, tt - fireD)));
      vec3 add = (S * se + E) * (1.0 - tr) / se;
      if (far_){ colB += TB * add; TB *= tr; }
      else { colF += TF * add; TF *= tr; }
    }
    if (TF * TB < 0.02) break;
    t = tt + ds;
  }
  oF = vec4(colF, TF);
  oB = vec4(colB, TB);
}
`;
  const DOME = `
#include <common>
#include <noise>
#include <camera>
#include <scenedepth>
#include <noisetex>
uniform float uTime;
${SKY}
${LATTICE}
${SURFACE}
${FOOT}
uniform sampler2D uVolF, uVolB;
uniform float uTent;
uniform sampler2D uFireVol, uFireAux;
uniform float uFireOn;
uniform vec3 uRayF, uRayR, uRayU;
uniform vec2 uTanHalf;
uniform float uUseBasis;
uniform float uPixAng;
uniform vec4 uSkid;
uniform vec3 uSkidN;
uniform vec4 uHeavy;
uniform float uPower;
const float SEAL = ${gf(SEAL_T)};
#define BREAK_ROW ${BREAK_ROW}
#define CRACK_ROW ${CRACK_ROW}
uniform sampler2D uCasc;
out vec4 o;

float missing(int id, out float since, out float soon){
  since = -1.0; soon = 1e3;
  float th = uTime - uHeavy.w;
  if (th < 0.0) return 0.0;
  vec2 b = texelFetch(uCasc, ivec2(id, BREAK_ROW), 0).xy;
  if (b.x > 90.0 || th < b.x) return 0.0;
  if (th < b.y){ soon = b.y - th; return 1.0; }
  since = th - b.y;
  return 0.0;
}
float flick(float seed, float rate){ return textureLod(uNoise, vec3(seed, seed * 1.73, uTime * rate / 12.0), 0.0).b; }

struct Hit { float fill; float edge; float hot; float crack; float pane; float foot; float footH; };
void catchPane(inout Hit f, float amp, float since, vec3 hk, vec3 ek){
  float rise = smoothstep(-0.02, 0.05, since);
  float white = exp(-since * 14.0) * rise;
  float body = exp(-since * 7.0) * rise;
  float tail = exp(-since * 2.6) * rise;
  float fl = mix(1.0, 0.3 + 0.9 * smoothstep(0.38, 0.62, flick(hk.z * 7.3, 30.0)), smoothstep(0.03, 0.16, since));
  f.pane += amp * (white * 0.6 * step(0.4, hk.z) + body * 0.4 * fl * step(0.66, hk.x));
  f.fill += amp * body * fl * step(0.25, hk.y) * (0.3 + 0.9 * hk.x * hk.x);
  f.edge += amp * (white * 0.5 + body * 0.85 + tail * 0.2 * fl) * (0.45 + 0.8 * hk.y);
  float on = smoothstep(0.55, 0.68, flick(ek.y * 9.1, 36.0));
  f.edge += on * amp * exp(-since * 4.0) * rise * 1.1;
}
Hit impacts(vec3 ns, int id, vec3 hk, vec3 ek){
  Hit f = Hit(0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
  for (int i = 0; i < NI; i++){
    if (i >= uNI) break;
    float tau = uTime - uImp[i].w;
    if (tau < 0.0) continue;
    float s = uImpS[i].x, heavy = uImpS[i].y;
    if (tau < 3.0){
      vec4 cs = texelFetch(uCasc, ivec2(id, int(uImpS[i].w + 0.5)), 0);
      if (tau >= cs.x) catchPane(f, cs.y, tau - cs.x, hk, ek);
      if (tau >= cs.z) catchPane(f, cs.w, tau - cs.z, hk, ek);
    }
    float a = acos(clamp(dot(ns, uImp[i].xyz), -1.0, 1.0));
    if (a < 0.45){
      float grain = textureLod(uNoise, ns * 9.0 + vec3(uImpS[i].z * 5.0, tau * 0.6, 0.0), 0.0).r;
      vec3 rel = ns - uImp[i].xyz;
      float along = dot(rel, uImpT[i]), across = length(rel - uImpT[i] * along - uImp[i].xyz * dot(rel, uImp[i].xyz));
      float aw = length(vec2(across * 1.15, along > 0.0 ? along * (0.3 + 0.18 * uImpS[i].z) : along * 1.3));
      if (tau < 0.25){
        float g = 0.2 + 1.6 * smoothstep(0.35, 0.75, grain);
        f.hot += exp(-sq(aw / (0.014 * s + 0.004))) * exp(-tau * 24.0) * 2.6 * s * g;
        f.hot += exp(-aw / (0.024 * s + 0.008)) * exp(-tau * 14.0) * 0.45 * s * g;
      }
      if (tau < 2.2){
        float mott = textureLod(uNoise, ns * 4.3 + vec3(uImpS[i].z * 7.0), 0.0).b;
        float rr = length(vec2(across, along > 0.0 ? along * 0.7 : along * 1.15)) * (1.0 + (mott - 0.5) * 2.4) / (0.075 + 0.06 * s);
        float m = s * exp(-rr * rr) * exp(-tau * 1.6) * (1.0 - smoothstep(1.7, 2.2, tau)) * smoothstep(0.0, 0.03, tau) * (0.45 + 1.1 * grain);
        f.foot += m;
        f.footH += m * exp(-tau * 2.2);
      }
    }
    if (heavy > 0.5){
      vec4 cr = texelFetch(uCasc, ivec2(id, CRACK_ROW), 0);
      if (tau >= cr.x) f.crack += cr.y * (exp(-(tau - cr.x) * 1.6) + 0.14 * exp(-(tau - cr.x) * 0.45)) * smoothstep(0.0, 0.03, tau - cr.x);
    }
  }
  return f;
}
vec3 viewRay(){
  if (uUseBasis < 0.5) return rayDir(gl_FragCoord.xy);
  vec2 nd = gl_FragCoord.xy / uViewport * 2.0 - 1.0;
  return normalize(uRayF + uRayR * nd.x * uTanHalf.x + uRayU * nd.y * uTanHalf.y);
}
vec2 sph(vec3 ro, vec3 rd, float r){
  vec3 oc = ro - DC; float b = dot(oc, rd); float h = b * b - dot(oc, oc) + r * r;
  if (h < 0.0) return vec2(1e9, -1e9);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}
vec3 struckLattice(vec3 n){
  vec3 w = vec3(0.0);
  for (int i = 0; i < NI; i++){
    if (i >= uNI) break;
    float tau = uTime - uImp[i].w;
    if (tau < 0.0 || tau > 1.0) continue;
    float heavy = uImpS[i].y, s = min(uImpS[i].x, 1.6);
    float sig = mix(0.12, 0.32, heavy);
    float c = dot(n, uImp[i].xyz);
    if (c < cos(sig * 2.8)) continue;
    vec3 away = n - uImp[i].xyz * c;
    float x = acos(min(c, 1.0)) / sig;
    float amp = mix(0.016, 0.044, heavy) * s * exp(-tau * mix(5.5, 3.0, heavy)) * smoothstep(0.0, 0.025, tau);
    w += away / max(length(away), 1e-4) * x * exp(-x * x * 0.8) * amp * (0.7 + 0.3 * cos(tau * 29.0 + uImpS[i].z * 6.0));
  }
  return normalize(n + w);
}
vec4 shell(vec3 p, vec3 rd, float tHit, bool back, float sd){
  vec3 q = p - DC; vec3 ns = normalize(q);
  vec3 n = back ? ns : domeNormal(ns);
  vec3 v = -rd;
  float cv = min(abs(dot(n, v)), 1.0);
  float fr = pow(1.0 - cv, 2.6);
  float pxA = tHit * uPixAng / DR / max(abs(dot(ns, v)), 0.12);

  Cell c = lattice(struckLattice(ns));
  vec3 hk = hashI3(ivec3(floor(c.c * 97.0 + 0.5)) + 200);
  vec3 ek = hashI3(ivec3(floor((c.c + c.nb) * 61.0 + 0.5)) + 300);
  float cellA = THETA / float(LN);

  float lw = (back ? 0.0032 : 0.0021) * (0.86 + 0.28 * textureLod(uNoise, ns * 3.3 + 0.57, 0.0).a);
  float aa = max(lw, pxA * (back ? 1.6 : 0.7));
  float line = (1.0 - smoothstep(aa * 0.45, aa * 1.55, c.edge)) * (0.0021 / aa);
  float halo = exp(-c.edge / (cellA * 0.085));
  float bevel = smoothstep(0.0, cellA * 0.2, c.edge);

  float since, soon, sinceN = -1.0, soonN = 1e3;
  float th = uTime - uHeavy.w;
  float seamN = 0.16 + 1.5 * smoothstep(0.38, 0.66, textureLod(uNoise, ns * 7.5 + vec3(0.0, -uTime * 6.0 / 12.0, 0.0), 0.0).g);
  float miss = missing(c.id, since, soon);
  float missN = 0.0;
  if (th > 0.0 && th < SEAL && dot(c.c, uHeavy.xyz) > 0.35) missN = missing(cellIndex(c.nb), sinceN, soonN);

  Hit e = impacts(ns, c.id, hk, ek);
  float skid = 0.0, skidH = 0.0;
  float sk = uTime - uSkid.w;
  if (!back && sk >= 0.0 && sk < 1.6){
    vec3 rel = (ns - uSkidN) * DR;
    float along = dot(rel, uSkid.xyz);
    vec3 side = rel - uSkid.xyz * along; side -= uSkidN * dot(side, uSkidN);
    float nz = textureLod(uNoise, ns * 9.0, 0.0).r;
    float w = 0.022 + 0.05 * smoothstep(0.0, 0.7, along);
    skid = exp(-sq(length(side) / w)) * smoothstep(-0.07, 0.02, along) * (1.0 - smoothstep(0.3, 0.55 + 0.6 * nz, along))
      * (0.35 + 1.3 * nz) * exp(-sk * 1.5) * smoothstep(0.0, 0.03, sk);
    skidH = exp(-sk * 2.4) * (1.0 - smoothstep(0.0, 0.8, along));
  }
  float struck = 0.0, struckNear = 0.0, charged = 0.0;
  for (int i = 0; i < NI; i++){
    if (i >= uNI) break;
    float tau = uTime - uImp[i].w;
    if (tau > -0.02 && tau < 0.6) charged += min(uImpS[i].x, 1.2) * smoothstep(-0.02, 0.016, tau) * exp(-tau * 6.5) * exp(-sq(acos(clamp(dot(ns, uImp[i].xyz), -1.0, 1.0)) / (cellA * 1.55)));
    if (tau > -0.02 && tau < 0.45 && dot(normalize(c.c), uImp[i].xyz) > cos(cellA * 0.62)){
      float k = min(uImpS[i].x, 1.2) * smoothstep(-0.02, 0.016, tau) * exp(-tau * 10.0);
      struck += k;
      struckNear += k * exp(-acos(clamp(dot(ns, uImp[i].xyz), -1.0, 1.0)) / (cellA * 0.4));
    }
  }
  const vec3 CY = vec3(0.07, 0.5, 1.0);
  const vec3 DEEP = vec3(0.02, 0.1, 0.62);
  const vec3 VIOLET = vec3(0.07, 0.055, 0.55);
  const vec3 ICE = vec3(0.6, 0.88, 1.0);

  float wl = uTime * TAU / 12.0;
  vec3 fp = ns * 1.25 + vec3(0.26 * sin(wl), -0.3 * cos(wl), 0.24 * sin(wl + 1.7));
  float flow = textureLod(uNoise, fp * 0.55, 0.0).b + 0.45 * textureLod(uNoise, fp * 1.5 + 0.3, 0.0).b;
  float cur = smoothstep(0.73, 0.93, flow);
  float quiet = smoothstep(0.55, 0.8, flow);
  float run1 = textureLod(uNoise, ns * 2.3 + vec3(uTime * 2.0 / 12.0, -uTime / 12.0, 0.0), 0.0).b;
  float runs = smoothstep(0.38, 0.72, run1);

  if (miss > 0.5){
    vec3 col = vec3(0.0);
    float torn = 1.0 - missN;
    float fk = 0.35 + 0.65 * smoothstep(0.4, 0.6, flick(ek.x * 9.0, 24.0));
    vec3 hot = mix(vec3(0.08, 0.45, 1.0), vec3(1.0, 0.4, 0.1), exp(-th * 1.1));
    float rimRun = smoothstep(0.42, 0.62, textureLod(uNoise, ns * 6.5 + hk * 4.0 + vec3(0.0, -uTime * 9.0 / 12.0, 0.0), 0.0).b);
    col += hot * torn * (line * 2.8 * seamN * (0.12 + 1.25 * rimRun) + halo * 0.25 * exp(-th)) * fk;
    float nz = textureLod(uNoise, ns * 5.0 + vec3(0.0, -uTime * 7.0 / 12.0, 0.0), 0.0).b;
    float fringe = smoothstep(cellA * 0.45, 0.0, c.edge + (nz - 0.5) * cellA * 1.6) * torn;
    float filH = max(0.035, pxA * 36.0);
    float fil = (1.0 - smoothstep(0.0, filH, abs(textureLod(uNoise, ns * 3.4 + vec3(uTime * 5.0 / 12.0, 0.0, uTime * 3.0 / 12.0), 0.0).b - 0.5))) * sqrt(0.035 / filH);
    col += hot * fringe * (0.02 + 0.45 * fil) * fk * (0.35 + exp(-th * 1.2));
    vec3 lipC = mix(vec3(0.3, 0.62, 1.0), vec3(1.0, 0.72, 0.42), exp(-th * 1.3));
    col += lipC * torn * smoothstep(pxA * 1.9, pxA * 0.6, c.edge) * (0.1 + 1.0 * rimRun) * (0.5 + 0.45 * exp(-th * 1.4)) * fk * smoothstep(0.08, 0.3, th);
    if (soon < 0.4){
      float ang = atan(dot(ns - c.c, vec3(0.0, 1.0, 0.0)), dot(ns - c.c, normalize(cross(vec3(0.0, 1.0, 0.0), c.c))));
      float draw = 1.0 - soon / 0.4;
      col += mix(CY, ICE, draw * draw) * line * step(fract(ang / TAU + hk.x), draw) * 2.2 * (0.25 + 0.9 * rimRun);
      col += CY * smoothstep(cellA * 0.55, 0.0, c.edge) * pow(draw, 3.0) * (0.03 + 0.75 * fil);
    }
    return vec4(col, min(torn * line * 0.6, 1.0));
  }

  float zone = smoothstep(0.36, 0.64, textureLod(uNoise, fp * 0.85 + vec3(0.71, -0.12 * sin(wl + 0.8), 0.13), 0.0).r);
  vec3 col = mix(VIOLET, DEEP, 0.82) * (0.004 + 0.23 * fr);
  float blotch = smoothstep(0.36, 0.64, textureLod(uNoise, ns * 2.2 + vec3(0.17, uTime / 12.0, 0.4), 0.0).g);
  float tract = smoothstep(0.25, 0.85, zone * (0.3 + 0.9 * blotch));
  float footL = smoothstep(0.75, 0.1, p.y);
  float lineAmp = (0.005 * tract + (0.8 * fr + 0.02 * tract + 0.008 * footL) * (0.35 + 1.0 * zone) * (0.65 + 0.55 * runs) + 0.4 * cur) * (0.45 + 1.0 * blotch) * (back ? 0.28 : 1.0);
  col += CY * line * lineAmp * mix(0.78 + 0.44 * hk.x, 0.72 + 0.56 * ek.x, 0.5) * (0.6 + 0.55 * quiet);
  float pool = smoothstep(0.5, 0.72, textureLod(uNoise, ns * 1.55 + vec3(0.0, -uTime / 12.0, 0.31), 0.0).b);
  col += mix(CY, VIOLET * 4.0, blotch) * pool * (0.001 + 0.03 * fr) * (0.35 + 1.1 * zone) * (back ? 0.6 : 1.0);
  vec3 across = c.nb - c.c; across -= ns * dot(across, ns); across = normalize(across + vec3(1e-5, 0.0, 0.0));
  vec3 sunT = normalize(uSunDir - ns * dot(uSunDir, ns) + vec3(1e-5, 0.0, 0.0));
  float lip = back ? 0.0 : smoothstep(max(pxA * 2.4, cellA * 0.06), 0.0, c.edge);
  float facing = dot(across, sunT);
  col += vec3(1.0, 0.6, 0.36) * lip * max(facing, 0.0) * (0.01 + 0.085 * fr) * (0.3 + 1.2 * zone);
  float lipShade = lip * max(-facing, 0.0) * 0.11;
  col += CY * halo * (0.0015 + 0.05 * fr * (0.5 + runs) + 0.03 * cur);
  float charge = pow(saturate(sin(uTime * TAU * floor(1.0 + hk.y * 4.0) / 12.0 + hk.z * TAU) * 1.02), 24.0) * step(0.72, hk.x);
  float brkC = charge > 0.01 ? smoothstep(0.44, 0.6, textureLod(uNoise, ns * 7.0 + hk * 5.0 + vec3(0.0, -uTime * 9.0 / 12.0, 0.0), 0.0).b) : 0.0;
  col += (DEEP * charge * bevel * 0.035 + CY * charge * line * 0.17 * (0.06 + 1.3 * brkC)) * (0.2 + 1.6 * textureLod(uNoise, ns * 5.3 + vec3(0.0, -uTime * 6.0 / 12.0, 0.0), 0.0).r);
  vec3 pn = normalize(n + ((ns - c.c) * 0.55 + (hk - 0.5) * 0.028) * smoothstep(0.08, 0.4, cv));
  vec3 rf = reflect(rd, pn);
  float F = 0.02 + 0.98 * pow(1.0 - min(abs(dot(pn, v)), 1.0), 5.0);
  vec3 world = skyGrad(normalize(vec3(rf.x, max(rf.y, 0.02), rf.z)));
  world = mix(world, vec3(0.09, 0.039, 0.019), smoothstep(0.0, -0.22, rf.y));
  col += world * F * mix(0.5, 0.72, smoothstep(0.1, 0.55, ns.y)) * mix(0.85, 0.7 + 0.3 * bevel, smoothstep(0.1, 0.4, cv)) * (back ? 0.3 : 1.0);
  float brk = e.edge + e.pane > 0.02 ? smoothstep(0.43, 0.6, textureLod(uNoise, ns * 7.5 + hk * 3.0 + vec3(0.0, -uTime * 9.0 / 12.0, 0.0), 0.0).b) : 0.0;
  float pane = 1.0 - exp(-e.pane * 1.3);
  float filW = max(0.03, pxA * 30.0);
  float weave = mix(textureLod(uNoise, ns * 4.2 + hk * 3.0 + vec3(0.0, -uTime * 7.0 / 12.0, 0.0), 0.0).r, 0.55, smoothstep(0.005, 0.015, pxA));
  float fil = (1.0 - smoothstep(0.0, filW, abs(textureLod(uNoise, ns * 2.8 + hk + vec3(uTime * 5.0 / 12.0, 0.0, 0.0), 0.0).b - 0.5))) * sqrt(0.03 / filW);
  vec3 paneCol = mix(vec3(0.02, 0.22, 0.85), vec3(0.3, 0.7, 1.0), smoothstep(0.55, 1.0, pane));
  col += paneCol * pane * pane * bevel * sq(smoothstep(0.45, 0.85, weave)) * 0.26;
  col += paneCol * pane * (line * 2.2 * (0.2 + 1.2 * brk) + halo * 0.25 + fil * 0.55 * bevel);
  col += vec3(0.08, 0.36, 1.0) * struck * (0.02 + 0.12 * bevel * weave * weave + 0.36 * line * seamN + 0.14 * halo + 0.3 * fil * bevel * struck);
  col += mix(vec3(0.16, 0.55, 1.0), vec3(0.75, 0.9, 1.0), saturate(struckNear)) * struckNear * (0.05 + 0.9 * fil * bevel + 0.35 * bevel * weave * weave + 0.46 * line * seamN + 0.24 * halo);
  col += mix(CY, ICE, saturate(charged)) * charged * (line * 1.15 * (0.3 + 0.7 * seamN) + halo * 0.2 + bevel * 0.02) * (0.45 + 1.1 * blotch);
  float fill = 1.0 - exp(-e.fill * 0.9);
  float edge = 2.2 * (1.0 - exp(-e.edge * 0.55));
  col += mix(DEEP, CY, fill) * fill * (0.06 * bevel * sq(smoothstep(0.4, 0.75, weave)) + 0.55 * halo + 0.55 * fil * bevel);
  col += mix(CY, ICE, saturate((edge - 1.35) * 1.4)) * line * edge * 1.6 * (0.12 + 0.88 * saturate(seamN * 0.75)) * (0.14 + 1.25 * brk) + CY * halo * edge * 0.1 * (0.4 + 0.9 * brk);
  col += mix(vec3(0.25, 0.65, 1.0), vec3(0.95, 0.95, 1.0), saturate(e.hot * 0.13 - 0.1)) * e.hot;
  if (e.foot > 0.001){
    float young = saturate(e.footH / e.foot);
    vec3 fc = mix(vec3(0.5, 0.035, 0.004), vec3(1.0, 0.33, 0.05), smoothstep(0.04, 0.4, young));
    vec3 fw = mix(fc, vec3(1.0, 0.82, 0.6), smoothstep(0.55, 0.95, young));
    float mk = smoothstep(0.45, 0.72, textureLod(uNoise, ns * 5.0 + hk, 0.0).b);
    col += fw * e.foot * line * 1.5 * (0.35 + 0.65 * min(seamN, 1.3)) + fc * vec3(1.0, 0.75, 0.55) * e.foot * (halo * 0.2 + bevel * (0.04 + 0.2 * mk));
  }
  col += mix(vec3(0.12, 0.45, 1.0), vec3(1.0, 0.42, 0.09), saturate(e.crack * 1.3 - 0.35)) * e.crack * (line * 2.0 * seamN + halo * 0.12) * (0.45 + 1.0 * blotch);
  col += mix(vec3(0.7, 0.07, 0.008), vec3(1.0, 0.62, 0.28), skidH) * skid * 2.4;
  if (th > 0.0 && th < 2.2){
    float ah = acos(clamp(dot(ns, uHeavy.xyz), -1.0, 1.0));
    float gl = 0.75 + 0.5 * textureLod(uNoise, ns * 2.3 - vec3(uTime * 11.0 / 12.0), 0.0).r;
    col += vec3(1.0, 0.3, 0.05) * exp(-ah / 0.24) * exp(-th * 2.2) * smoothstep(0.02, 0.12, th) * gl * (line * 0.35 + halo * 0.16 + bevel * 0.05 + fr * 0.1);
  }
  float soot = 0.0;
  if (!back && th > 0.0 && th < 1.7){
    float ah = acos(clamp(dot(ns, uHeavy.xyz), -1.0, 1.0)) * DR;
    if (ah < 3.8){
      vec3 away = ns - uHeavy.xyz * dot(ns, uHeavy.xyz);
      vec3 way = away / max(length(away), 1e-4);
      float tongue = smoothstep(0.4, 0.64, textureLod(uNoise, way * 0.32 + 0.31, 0.0).b);
      float down = saturate(-way.y);
      float reach = (1.1 + 2.3 * tongue + 1.0 * down) * (1.0 - exp(-th * 13.0)) * (1.0 + 0.35 * th * down);
      float streak = textureLod(uNoise, way * 1.5 + vec3(0.0, 0.0, ah * 0.16 - th * 0.35), 0.0).b;
      float face = smoothstep(0.15, 0.7, abs(dot(ns, v)));
      float clot = textureLod(uNoise, ns * 3.6 - away * th * 0.8 + 0.19, 0.0).b + mix(0.22, 0.45 * textureLod(uNoise, ns * 7.0 - away * th * 1.6, 0.0).b, face);
      float u = ah / max(reach, 0.05) + (0.5 - streak) * 0.9;
      float gap = smoothstep(0.08, 1.1, th);
      float dens = (1.0 - smoothstep(0.3, 1.05, u)) * smoothstep(0.53 + 0.22 * gap, 0.82 + 0.14 * gap, clot) * (1.0 - smoothstep(2.8, 3.75, ah)) * mix(0.15, 1.0, face);
      float lickN = textureLod(uNoise, way * 4.6 + vec3(ah * 1.1 - th * 3.2) + 0.53, 0.0).b + mix(0.25, 0.5 * textureLod(uNoise, ns * 6.0 - away * th * 1.2 + 0.37, 0.0).b, face);
      float lick = mix(0.35, smoothstep(0.62, 0.9, lickN), face), licking = exp(-th * 2.6);
      dens *= mix(1.0, 0.12 + 1.5 * lick, licking);
      float heat = exp(-th * 2.1) * (1.0 - 0.55 * saturate(u)) * smoothstep(0.0, 0.03, th) * mix(1.0, 0.7 + 0.45 * lick, licking);
      vec3 hotC = mix(mix(vec3(0.3, 0.025, 0.004), vec3(1.0, 0.3, 0.035), smoothstep(0.1, 0.55, heat)), vec3(1.0, 0.72, 0.32), smoothstep(0.6, 0.95, heat));
      col += hotC * dens * heat * 3.3 * (0.6 + 0.7 * streak) * smoothstep(0.08, 0.26, heat);
      soot = dens * 0.55 * smoothstep(0.08, 0.4, th) * (1.0 - smoothstep(0.9, 1.7, th));
    }
  }
  if (missN > 0.5){
    float fk = 0.35 + 0.65 * smoothstep(0.4, 0.6, flick(ek.x * 9.0, 24.0));
    vec3 hot = mix(vec3(0.08, 0.45, 1.0), vec3(1.0, 0.4, 0.1), exp(-th * 1.1));
    float run = smoothstep(0.55, 0.95, textureLod(uNoise, ns * 3.1 + vec3(0.0, -uTime * 8.0 / 12.0, 0.0), 0.0).b + 0.3 * flow);
    col += hot * (line * 1.9 * (0.1 + 1.7 * run) * seamN + halo * (0.04 + 0.25 * run + 0.6 * exp(-th * 1.6))) * fk;
    vec3 lipC = mix(vec3(0.3, 0.62, 1.0), vec3(1.0, 0.72, 0.42), exp(-th * 1.3));
    col += lipC * smoothstep(pxA * 1.9, pxA * 0.6, c.edge) * (0.1 + 1.0 * run) * (0.5 + 0.45 * exp(-th * 1.4)) * fk * smoothstep(0.08, 0.3, th);
  }
  if (since >= 0.0 && since < 1.2){
    float run = smoothstep(0.55, 0.95, textureLod(uNoise, ns * 3.1 + vec3(0.0, -uTime * 8.0 / 12.0, 0.0), 0.0).b + 0.3 * flow);
    float web = smoothstep(0.38, 0.7, weave);
    float rise = smoothstep(0.0, 0.12, since);
    col += mix(CY, ICE, exp(-since * 9.0)) * exp(-since * 6.0) * (0.14 * bevel * web + 0.35 * halo) * rise;
    col += mix(CY, ICE, exp(-since * 4.0) * run) * line * exp(-since * 2.6) * 1.3 * (0.15 + 1.6 * run) * rise;
    col += DEEP * exp(-since * 1.9) * 0.13 * bevel * web * web;
  }

  if (th > -0.6 && th < 1.6){
    float ah = acos(clamp(dot(ns, uHeavy.xyz), -1.0, 1.0));
    float k = th < 0.0 ? sq(smoothstep(-0.6, 0.0, th)) : exp(-th * 22.0) + 1.6 * exp(-th * 4.0) * smoothstep(0.0, 0.05, th);
    col += vec3(1.0, 0.34, 0.05) * exp(-sq(ah / 0.42)) * k * (line * (th < 0.0 ? 1.2 : 0.45) + halo * 0.18 + bevel * 0.04 + fr * 0.1);
  }
  if (th > -0.65 && th < 0.12){
    float ah = acos(clamp(dot(c.c, uHeavy.xyz), -1.0, 1.0));
    float near = step(ah + (hk.x - 0.5) * 0.4, 0.34) * step(0.4, hk.z);
    float fl = smoothstep(0.42, 0.6, flick(hk.y * 9.0, 20.0));
    float run = near > 0.0 ? smoothstep(0.42, 0.62, textureLod(uNoise, ns * 6.5 + hk * 4.0 + vec3(0.0, -uTime * 9.0 / 12.0, 0.0), 0.0).b) : 0.0;
    col += CY * (line * 1.2 * (0.12 + 1.25 * run) + halo * 0.12) * near * smoothstep(-0.65, -0.08, th) * (1.0 - smoothstep(0.0, 0.12, th)) * (0.3 + 0.7 * fl);
  }

  float seal = th - SEAL;
  if (seal > 0.0 && seal < 1.3){
    float near = 1.0 - saturate(acos(clamp(dot(c.c, uHeavy.xyz), -1.0, 1.0)) / 2.1);
    if (hk.x < 0.1 + 0.75 * near * near){
      float s1 = seal - (0.35 * hk.y + 0.18 * fract(hk.x * 7.31) + 0.1 * (1.0 - near));
      if (s1 > 0.0){
        float g = exp(-s1 * 9.0) * smoothstep(0.0, 0.05, s1);
        float run = smoothstep(0.42, 0.62, textureLod(uNoise, ns * 6.5 + hk * 4.0 + vec3(0.0, -uTime * 9.0 / 12.0, 0.0), 0.0).b);
        col += mix(CY, ICE, 0.55 * g) * g * (line * (0.55 + 0.9 * near) * (0.07 + 1.25 * run) + halo * (0.08 + 0.2 * near) * (0.3 + run) + bevel * 0.05 * step(0.6, hk.z));
      }
    }
  }

  float azm = atan(q.z, q.x);
  float live = p.y < 0.9 ? 0.02 + 0.98 * footLive(azm, uTime) : 1.0;
  float footFade = mix(live, 1.0, smoothstep(0.02, 0.5, p.y));
  col *= 0.2 + 0.8 * footFade;
  if (p.y < 0.9){
    float az = azm;
    float cr = textureLod(uNoise, vec3(cos(az) * 1.3 + 0.2, sin(az) * 1.3, uTime * 0.25 + 0.3), 0.0).a;
    float lick = textureLod(uNoise, vec3(az * 7.002817, p.y * 2.0 - uTime * 1.25, 0.6), 0.0).r;
    float up = max(p.y, 0.0);
    col += live * CY * exp(-up / 0.17) * (0.012 + 0.22 * smoothstep(0.58, 0.82, cr) + 0.16 * smoothstep(0.62, 0.87, lick));
    col += live * live * ICE * exp(-up / 0.07) * 0.14 * smoothstep(0.55, 0.82, cr);
  }
  col += CY * exp(-abs(sd - tHit) * 5.0) * 0.13 * live * live;

  float alpha = 0.015 + 0.15 * fr + 0.08 * line * (0.3 + fr) + 0.08 * saturate(e.fill) + lipShade + soot;
  col *= uPower;
  if (back){ col *= 0.5; alpha *= 0.34; }
  return vec4(col, saturate(alpha));
}

float behindFire(vec2 uv, float t){
  if (uFireOn < 0.5) return 1.0;
  float Tf = textureLod(uFireVol, uv, 0.0).a;
  float df = textureLod(uFireAux, uv, 0.0).r;
  return mix(1.0, Tf, smoothstep(-0.7, 0.3, t - df));
}
float seamHaze(vec3 ro, vec3 rd, float sd){
  if (abs(rd.y) < 1e-4) return 0.0;
  float ta = (-0.05 - ro.y) / rd.y, tb = (0.7 - ro.y) / rd.y;
  float a = max(min(ta, tb), 0.0), b = min(max(ta, tb), sd);
  float RCf = sqrt(DR * DR - DC.y * DC.y);
  float A = dot(rd.xz, rd.xz), B = dot(ro.xz, rd.xz), C = dot(ro.xz, ro.xz) - sq(RCf + 0.9);
  float h = B * B - A * C;
  if (h <= 0.0 || A < 1e-6) return 0.0;
  h = sqrt(h);
  a = max(a, (-B - h) / A); b = min(b, (-B + h) / A);
  if (b <= a) return 0.0;
  float ds = (b - a) / 14.0, sum = 0.0;
  float j = ign(gl_FragCoord.xy);
  for (int i = 0; i < 14; i++){
    vec3 p = ro + rd * (a + (float(i) + j) * ds);
    float d = length(p.xz) - RCf;
    if (d < -0.02 || d > 0.9) continue;
    float wisp = textureLod(uNoise, vec3(p.xz * 0.6 + vec2(0.0, -uTime / 12.0), p.y * 1.4 + uTime / 12.0), 0.0).b;
    sum += exp(-d / 0.27) * exp(-max(p.y, 0.0) / 0.19) * smoothstep(0.4, 0.74, wisp) * smoothstep(-0.02, 0.05, d)
      * (0.04 + 0.96 * footLive(atan(p.z, p.x), uTime));
  }
  return sum * ds;
}
vec4 smokeAt(sampler2D s, vec2 uv){
  if (uTent < 0.5) return textureLod(s, uv, 0.0);
  vec2 d = 0.5 / vec2(textureSize(s, 0)), e = vec2(d.x, -d.y);
  return 0.25 * (textureLod(s, uv + d, 0.0) + textureLod(s, uv - d, 0.0) + textureLod(s, uv + e, 0.0) + textureLod(s, uv - e, 0.0));
}
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 ro = uCamPos, rd = viewRay();
  float pxAng = length(fwidth(rd));
  float sd = sceneDistance(uv);
  vec4 vf = smokeAt(uVolF, uv), vb = smokeAt(uVolB, uv);
  vec3 col = vf.rgb;
  float T = vf.a;

  col += T * vec3(0.09, 0.34, 0.82) * seamHaze(ro, rd, sd) * 0.6 * uPower;

  vec3 oc = DC - ro; float tc = dot(oc, rd); float bd = length(oc - rd * tc);
  if (bd < DR && tc > 0.0){
    float cov = saturate((DR - bd) / max(pxAng * tc * 0.8, 1e-4));
    vec2 h0 = sph(ro, rd, DR);
    float tf = h0.x;
    if (tf > 0.0 && tf < sd){
      vec3 p = ro + rd * tf;
      if (p.y > -0.02){
        float bf = behindFire(uv, tf);
        vec4 s = shell(p, rd, tf, false, sd) * bf * cov;
        col += T * s.rgb;
        T *= 1.0 - s.a;
      }
    }
    vec2 h = sph(ro, rd, DR);
    if (h.x < h.y){
      float a = max(h.x, 0.0), b = min(h.y, sd);
      if (b > a){
        vec3 m = ro + rd * mix(a, b, 0.5) - vec3(0.0, 0.0, -0.25);
        float drift = textureLod(uNoise, m * 0.19 + vec3(0.0, -uTime / 12.0, 0.0), 0.0).b;
        float core = exp(-dot(m.xz, m.xz) * 0.7) * smoothstep(2.6, 0.4, m.y);
        col += T * vec3(0.0045, 0.018, 0.062) * (b - a) * (0.03 + 0.1 * drift * drift + 0.12 * core) * smoothstep(3.6, 0.3, m.y) * uPower;
      }
    }
    if (h.y > 0.0 && h.x < h.y && h.y < sd){
      vec3 p = ro + rd * h.y;
      if (p.y > -0.02){
        vec4 s = shell(p, rd, h.y, true, sd) * behindFire(uv, h.y) * cov;
        col += T * s.rgb;
        T *= 1.0 - s.a;
      }
    }
  }
  if (tc > 0.0){
    float x = bd - DR;
    vec3 cp = ro + rd * tc;
    float above = smoothstep(-0.3, 0.6, cp.y) * step(tc - DR * 0.3, sd);
    col += T * vec3(0.07, 0.2, 0.75) * (exp(-abs(x) / 0.035) * 0.075 + exp(-max(x, 0.0) / 0.3) * step(0.0, x) * 0.015) * above * uPower * behindFire(uv, tc);
  }
  col += T * vb.rgb;
  T *= vb.a;
  o = vec4(col, 1.0 - T);
}
`;
  const SHARD_VS = `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aEdge;
layout(location = 2) in vec4 aData;
layout(location = 3) in vec3 aLocal;
uniform mat4 uViewProj;
out vec3 vW; out vec3 vE; out vec4 vD; out vec3 vL;
void main(){ vW = aPos; vE = aEdge; vD = aData; vL = aLocal; gl_Position = uViewProj * vec4(aPos, 1.0); }
`;
  const SHARD_FS = `
#include <common>
#include <scenedepth>
#include <noisetex>
${SKY}
uniform vec4 uBlastL;
uniform sampler2D uFireVol, uFireAux;
uniform float uFireOn;
in vec3 vW; in vec3 vE; in vec4 vD; in vec3 vL;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  float dist = length(vW - uCamPos);
  if (dist > sceneDistance(uv)) discard;
  float vis = 1.0, clearSky = 1.0, open_ = 1.0;
  if (uFireOn > 0.5){
    float Tf = textureLod(uFireVol, uv, 0.0).a;
    open_ = Tf;
    clearSky = mix(0.04, 1.0, Tf * Tf);
    float df = textureLod(uFireAux, uv, 0.0).r;
    vis = mix(1.0, Tf * Tf, smoothstep(-0.8, 0.15, dist - df));
    vis *= 0.08 + 0.92 * Tf * Tf;
  }
  float burn = 0.0;
  if (vD.z > 0.0){
    float grain = textureLod(uNoise, vL * 0.9, 0.0).g * 0.7 + textureLod(uNoise, vL * 3.1, 0.0).a * 0.3;
    if (grain < vD.z) discard;
    burn = smoothstep(vD.z + 0.035, vD.z, grain);
  }
  vec3 v = normalize(uCamPos - vW);
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)) + v * 1e-9);
  if (dot(n, v) < 0.0) n = -n;
  vec3 bow = textureLod(uNoise, vL * 2.0 + 0.53, 0.0).rgb - 0.5;
  n = normalize(n + (vD.w > 0.5 ? vec3(0.0) : bow * 0.3));
  vec3 r = reflect(-v, n);
  float e = min(vE.x, min(vE.y, vE.z));
  if (vD.w < 0.5 && e < (textureLod(uNoise, vL * 5.0 + 0.2, 0.0).b - 0.4) * 0.3 + vD.z * 0.2) discard;
  float fres = 0.04 + 0.96 * pow(1.0 - saturate(dot(n, v)), 5.0);
  float charge = 0.65 + 0.7 * textureLod(uNoise, vL * 0.23 + 0.4, 0.0).b;
  float grain = textureLod(uNoise, vL * 1.6 + 0.2, 0.0).b;
  float catches = smoothstep(0.43, 0.66, textureLod(uNoise, vL * 2.2 + 0.7, 0.0).b);
  float ew = max(0.022, fwidth(e) * 1.1);
  float edge = (1.0 - smoothstep(0.0, ew, e)) * catches * sqrt(0.022 / ew);
  vec3 sky = mix(vec3(0.05, 0.02, 0.012), skyGrad(normalize(vec3(r.x, max(r.y, 0.0) + 0.03, r.z))), smoothstep(-0.18, 0.08, r.y));
  float face = textureLod(uNoise, vL * 1.5 + 0.33, 0.0).r;
  float fireK = 0.0, firePath = 0.0;
  vec3 L = vec3(0.0);
  if (uBlastL.w > 0.001){
    L = uBlastL.xyz - vW; float d2 = dot(L, L);
    L *= inversesqrt(d2 + 1e-5);
    fireK = uBlastL.w / (1.0 + d2 * 0.35);
  }
  float cool = 1.0 - saturate(fireK * 1.6);
  vec3 col = vec3(0.002, 0.016, 0.056) * charge * (0.4 + 1.3 * smoothstep(0.3, 0.75, grain)) * cool * (0.2 + 0.8 * open_);
  col += sky * (0.018 + 0.42 * fres) * (0.4 + 0.9 * smoothstep(0.35, 0.72, face)) * clearSky;
  float patchN = textureLod(uNoise, vL * 7.0 + 0.61, 0.0).b;
  col += vec3(1.0, 0.55, 0.24) * pow(max(dot(r, uSunDir), 0.0), 18.0) * 0.32 * (0.05 + 0.6 * smoothstep(0.52, 0.72, patchN)) * (0.1 + 0.9 * open_);
  col += vec3(1.0, 0.55, 0.24) * pow(max(dot(r, uSunDir), 0.0), 220.0) * (2.2 * edge + 0.7 * smoothstep(0.66, 0.8, textureLod(uNoise, vL * 11.0 + 0.1, 0.0).b)) * (0.25 + 0.75 * open_);
  col += vec3(0.12, 0.52, 1.0) * edge * 0.55 * charge * (0.3 + 0.7 * cool) * (0.12 + 0.88 * open_);
  if (vD.w > 0.5) col = vec3(0.05, 0.3, 0.9) * 0.08 * charge * catches * cool + sky * 0.03 * clearSky;
  float hotM = max((1.0 - smoothstep(0.0, 0.03, e)) * catches, step(0.5, vD.w) * 0.06);
  col += vec3(1.0, 0.3, 0.04) * vD.y * (0.004 + 0.55 * hotM) * (0.3 + 0.9 * charge) * smoothstep(0.3, 0.6, grain);
  col += vec3(0.12, 0.4, 1.0) * burn * 0.3 * cool;
  if (fireK > 0.0){
    float through = pow(max(dot(-v, L), 0.0), 5.0);
    col += vec3(1.0, 0.34, 0.05) * fireK * (pow(max(dot(r, L), 0.0), 30.0) * (0.03 + 0.22 * smoothstep(0.52, 0.72, patchN) + 1.0 * edge)
      + (0.02 + 0.32 * edge) * smoothstep(-0.2, 0.8, abs(dot(n, L))) * (0.3 + 1.3 * face) + through * (0.03 + 0.3 * smoothstep(0.55, 0.75, face))) * (vD.w > 0.5 ? 0.25 : 1.0);
  }
  float alpha = vD.w > 0.5 ? 0.18 : (0.04 + 0.42 * fres) * (0.85 + 0.3 * smoothstep(0.3, 0.75, face));
  alpha *= 0.15 + 0.85 * open_;
  vis *= 1.0 - smoothstep(3.0, 4.1, vW.y);
  o = vec4(min(col, vec3(1.6)) * vD.x * 0.72, vD.x * alpha * 0.6) * vis;
}`;
  const PLANET = `
#include <camera>
#include <sky>
const vec3 PL = vec3(${SUN.map(gf).join(',')});
const vec3 PC = vec3(${v3.norm([0.24, 0.135, -0.94]).map(gf).join(',')});
const vec3 PA = vec3(${v3.norm([0.2, 0.9, 0.42]).map(gf).join(',')});
const float PR = 0.074;
out vec4 o;
vec3 faceAt(vec3 rd){
  float mu = dot(rd, PC);
  float R = sin(PR);
  float off = min(sqrt(max(1.0 - mu * mu, 0.0)), R * 0.999);
  float tS = mu - sqrt(max(R * R - off * off, 0.0));
  vec3 N = normalize(rd * tS - PC);
  vec3 X = normalize(cross(PA, vec3(0.0, 0.0, 1.0))), Z = cross(X, PA);
  vec3 s = vec3(dot(N, X), dot(N, PA), dot(N, Z));
  float turb = gfbm(s * 2.6 + 4.0, 5);
  vec3 eddy = vec3(gfbm(s * 7.0, 4), gfbm(s * 7.0 + 5.0, 4), gfbm(s * 7.0 + 9.0, 4));
  float lat = s.y + turb * 0.035 + 0.024 * gfbm(s * vec3(5.0, 15.0, 5.0) + eddy * 3.4, 3)
    + 0.008 * gfbm(s * 11.0 + eddy * 5.0, 2) * smoothstep(0.0, 0.5, gfbm(s * 3.3 + 7.0, 2) + 0.2);
  float band = vnoise2(vec2(lat * 8.0, 2.0)) * 0.55 + vnoise2(vec2(lat * 17.0 + 5.0, 7.0)) * 0.34 + vnoise2(vec2(lat * 27.0, 3.0)) * 0.11;
  vec3 ca = vec3(0.2, 0.062, 0.04), cb = vec3(0.5, 0.29, 0.16), cc = vec3(0.07, 0.058, 0.15);
  vec3 albedo = mix(ca, cb, smoothstep(0.3, 0.72, band));
  albedo = mix(albedo, cc, smoothstep(0.55, 0.75, vnoise2(vec2(lat * 13.0 + 11.0, 4.0))) * 0.65);
  albedo = mix(albedo, cc * 0.8, smoothstep(0.45, 0.92, abs(s.y) + turb * 0.2));
  vec2 st = vec2(atan(s.x, s.z) + 0.6, (lat + 0.27) * 3.4);
  float storm = exp(-dot(st * vec2(2.2, 2.0), st * vec2(2.2, 2.0)));
  albedo = mix(albedo, cb * 1.15 * (0.7 + 0.6 * vnoise(s * 16.0 + vec3(turb * 4.0))), storm * 0.85);
  albedo *= 0.85 + 0.32 * gfbm(s * vec3(11.0, 24.0, 11.0) + eddy * 3.0, 2);
  for (int k = 0; k < 2; k++){
    vec3 cs = normalize(k == 0 ? vec3(-0.45, 0.24, 0.86) : vec3(-0.8, -0.42, 0.43));
    vec3 d = (s - cs) * vec3(1.0, 2.4, 1.0);
    float o2 = dot(d, d) / (k == 1 ? 0.0034 : 0.006);
    albedo = mix(albedo, cb * (k == 1 ? vec3(1.35, 1.3, 1.25) : vec3(1.1, 0.95, 0.9)), exp(-o2 * o2) * 0.75);
  }
  float NoL = dot(N, PL), NoV = saturate(dot(N, -rd));
  float lit = smoothstep(-0.06, 0.4, NoL) * pow(saturate(NoL * 0.85 + 0.15), 0.85);
  vec3 body = albedo * (lit * 1.3 + 0.012) * (0.22 + 0.78 * pow(NoV, 0.55)) * (0.72 + 0.28 * smoothstep(0.0, 0.35, NoV));
  body *= mix(vec3(1.12, 0.82, 0.66), vec3(1.0), smoothstep(-0.02, 0.45, NoL));
  body = mix(body, body * vec3(0.82, 0.92, 1.14) + vec3(0.004, 0.006, 0.01) * lit, pow(1.0 - NoV, 2.5));
  body += vec3(0.007, 0.009, 0.017) * pow(1.0 - NoV, 2.2) * smoothstep(-0.2, 0.35, NoL);
  return body;
}
void main(){
  vec3 rd = rayDir(gl_FragCoord.xy);
  float px = max(length(fwidth(rd)), 3e-4);
  float mu = dot(rd, PC);
  float R = sin(PR);
  float off = sqrt(max(1.0 - mu * mu, 0.0));
  if (mu < 0.0 || off > R * 1.14){ o = vec4(0.0); return; }
  float cover = smoothstep(-2.0 * px, 2.2 * px, R - off);
  vec3 body = vec3(0.0);
  if (cover > 0.0) body = 0.25 * (faceAt(rayDir(gl_FragCoord.xy + vec2(-0.375, -0.125))) + faceAt(rayDir(gl_FragCoord.xy + vec2(0.125, -0.375)))
    + faceAt(rayDir(gl_FragCoord.xy + vec2(0.375, 0.125))) + faceAt(rayDir(gl_FragCoord.xy + vec2(-0.125, 0.375))));
  body *= cover;
  vec3 Nl = normalize(rd * mu - PC);
  float sunward = smoothstep(-0.05, 0.7, dot(Nl, PL));
  float over = (off - R) / (R * 0.035);
  body += vec3(0.028, 0.043, 0.078) * sunward * exp(-max(over, 0.0)) * smoothstep(-3.5, 0.0, over) * mix(1.0, 0.25, smoothstep(-0.3, 0.5, over));
  body *= mix(0.62, 1.0, smoothstep(0.02, 0.2, rd.y));
  vec4 cloud = _clouds(rd, fxSkyBase(rd) + _slot(rd));
  vec4 ridge = _ridges(rd);
  float air = smoothstep(-0.01, 0.2, rd.y);
  float thru = (1.0 - 0.3 * smoothstep(0.0, 0.5, cloud.a)) * (1.0 - cloud.a) * (1.0 - ridge.a);
  float glare = saturate(luma(uWSkyHorizon) * 7.0);
  vec3 stars = rd.y > -0.05 ? _stars(rd, px, 0.0) * uWSkyA.y * smoothstep(0.17 * glare, 0.25 + 0.25 * glare, rd.y) : vec3(0.0);
  o = vec4((body - stars * cover) * air * thru, 0.0);
}`;
  const ARC_VS = `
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
  if (rmax < uMinPx){ float k = rmax / uMinPx; col.rgb *= k; ra = max(ra, uMinPx * 0.5); rb = max(rb, uMinPx * 0.5); }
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
  const ARC_FS = `
#include <common>
#include <scenedepth>
uniform float uSoft, uHaloGain;
uniform sampler2D uFireVol, uFireAux, uFrontSmoke;
uniform float uFireOn;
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
  vec2 uv = gl_FragCoord.xy / uViewport;
  float dist = mix(vDist.x, vDist.y, h);
  float fade = saturate((sceneDistance(uv) - dist) / max(uSoft, 1e-4));
  if (uFireOn > 0.5){
    float Tf = textureLod(uFireVol, uv, 0.0).a;
    float df = textureLod(uFireAux, uv, 0.0).r;
    fade *= mix(1.0, Tf * Tf, smoothstep(-0.25, 0.15, dist - df));
  }
  fade *= mix(1.0, textureLod(uFrontSmoke, uv, 0.0).a, 0.85);
  o = vec4(vColor.rgb * (core + halo) * fade, 0.0);
}`;
  const SPARK_UPDATE = `
#define NS 16
#define NFLY 10
uniform sampler2D uGndTex;
uniform vec3 uGndMap;
uniform vec4 uShot[NS];
uniform vec4 uShotN[NS];
uniform vec4 uShotT[NS];
uniform int uNS, uHeavyIdx;
uniform vec4 uFly[NFLY];
uniform vec4 uFlyV[NFLY];
uniform int uNF;
const vec3 DC = vec3(${DC.map(gf).join(',')});
const float DR = ${gf(DR)};
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  if (id < uCount * 4 / 5){
    int slot = id % 24;
    int k = slot < uNS ? slot : uHeavyIdx;
    float th = uShot[k].w;
    float wave = float((id / 24) % 4);
    bool big = k == uHeavyIdx;
    int seg = big ? (id / 24) % 2 : 0;
    int sid = big ? (id / 48) * 48 + slot : id;
    vec4 jit = rnd4(sid, 5);
    float when = th + (big ? 0.2 * jit.x * jit.x + 0.011 * float(seg) : wave * wave * 0.012);
    if (t >= when && t < when + dt * 1.01){
      if (big && jit.y > 0.62) return;
      vec4 h = rnd4(sid, 1), g = rnd4(sid, 2);
      vec3 n = uShotN[k].xyz;
      float s = abs(uShotN[k].w);
      bool ground = uShotN[k].w < 0.0;
      bool heavy = k == uHeavyIdx;
      vec3 T = uShotT[k].xyz, B = cross(n, T);
      float facing = uShotT[k].w;
      float pick = g.w;
      int j = pick < 0.36 ? 0 : pick < 0.6 ? 1 : pick < 0.76 ? 2 : pick < 0.87 ? 3 : pick < 0.94 ? 4 : 5;
      vec3 jh = hashI3(ivec3(j, k, 19));
      float a = j == 0 ? (h.x - 0.5) * 0.55 : jh.x * TAU + (h.x - 0.5) * (0.1 + 0.45 * jh.y);
      if (j == 5) a = h.x * TAU;
      vec3 tang = T * cos(a) + B * sin(a);
      float drive = j == 0 ? 1.35 : 0.5 + 0.95 * jh.z;
      float lift = h.y < 0.65 ? h.y * 0.3 : 0.2 + (h.y - 0.65) * 2.4;
      lift = mix(lift, 0.3 * h.y, facing);
      float sp = (heavy ? 1.6 + 12.5 * h.z * h.z * h.z + 2.2 * jit.z : 3.6 + 10.0 * h.z * h.z) * (0.7 + 0.3 * drive) * (0.75 + 0.25 * s) * (1.0 - 0.12 * facing);
      vel = normalize(tang + n * lift + (heavy ? sphereDir(jit.zw) * 0.28 : vec3(0.0))) * sp;
      bool fleck = !ground && !heavy && g.z > 0.78;
      if (ground){
        int gj = int(g.w * 3.99);
        vec3 jj = hashI3(ivec3(gj, k, 41));
        float ga = TAU * jj.x, el = mix(0.27, 1.3, jj.y);
        vec3 axis = vec3(cos(ga) * cos(el), sin(el), sin(ga) * cos(el));
        vel = normalize(axis + sphereDir(g.xy) * (0.2 + 0.4 * jj.z)) * (0.6 + 5.0 * h.z * h.z) * (0.5 + 0.9 * jj.z);
      }
      pos = uShot[k].xyz + n * (0.03 + 0.06 * g.z) + tang * 0.14 * g.y * g.y;
      if (heavy) pos = DC + normalize(uShot[k].xyz + tang * (0.06 + 0.9 * g.y) + B * (h.w - 0.5) * 0.5 - DC) * (DR + 0.03 + 0.35 * g.z * g.z);
      age = 0.0;
      life = heavy ? (0.2 + 1.85 * g.x * g.x * g.x) * (0.3 + 0.7 * smoothstep(2.2, 6.0, sp)) : 0.06 + smoothstep(3.6, 10.0, sp) * (0.12 + 1.1 * g.x * g.x);
      if (fleck){ life = 0.03 + 0.065 * g.x; vel *= 0.45; }
      if (!heavy && !ground && !fleck && g.x > 0.74){
        vec3 down = vec3(0.0, -1.0, 0.0) + n * n.y;
        vel = normalize(tang + normalize(down + 1e-4) * (0.1 + 0.5 * jit.x) + n * 0.1 * h.y) * (1.3 + 2.4 * jit.z);
        life = 0.5 + 0.95 * jit.w * jit.w;
      }
      life *= 1.0 - (heavy ? 0.25 : 0.18) * facing;
      if (heavy) life *= 1.0 - 0.6 * smoothstep(0.55, 0.9, abs(dot(normalize(vel), normalize(vec3(${HEAVY.hit.map(gf).join(',')}) - vec3(0.0, 2.6, 12.7)))));
      data = vec4(h.w, g.z, ground ? 1.0 : fleck ? 0.5 : heavy ? 0.1 : 0.0, heavy ? 0.9 * float(seg) : clamp(facing, 0.0, 1.0));
      return;
    }
    if (life <= 0.0 || age >= life) return;
    if (data.w > 1.5) return;
    bool lump = data.z > 0.05 && data.z < 0.25;
    vel.y -= (data.z > 0.25 && data.z < 0.75 ? 3.6 : lump ? 8.5 : 6.5) * dt;
    vel *= exp(-(0.3 + 2.6 / (1.0 + 0.45 * length(vel))) * (lump ? 0.35 + 2.4 * data.x * data.x : 1.0) * dt);
    vel += curlT(pos * 0.9 + data.x * 7.0) * (0.9 + 4.2 * data.x) * dt;
    pos += vel * dt;
    vec3 q = pos - DC; float r = length(q);
    if (data.z > 0.25 && data.z < 0.75){
      vec3 n = q / r; pos = DC + n * (DR + 0.02); vel -= n * dot(vel, n);
    } else if (r < DR + 0.018 && data.z < 0.25){
      vec3 n = q / r; pos = DC + n * (DR + 0.018);
      float vn = dot(vel, n);
      if (vn < 0.0) vel -= n * vn * (1.4 + 0.3 * data.x);
    }
    float gy = texelFetch(uGndTex, clamp(ivec2((pos.xz - uGndMap.xy) / uGndMap.z * vec2(textureSize(uGndTex, 0))), ivec2(0), textureSize(uGndTex, 0) - 1), 0).r + 0.012;
    if (pos.y < gy){
      pos.y = gy;
      if (vel.y < -0.8 && data.z < 0.75){ vel = vec3(vel.x * 0.55, -vel.y * (0.3 + 0.2 * data.x), vel.z * 0.55); age += life * 0.12; }
      else { vel = vec3(0.0); data.w = 2.0; age = max(age, life - 0.034); }
    }
    return;
  }
  int k = id % NFLY;
  int si = uStepIndex % 720;
  vec4 h = rnd4(id, 3 + si % 97);
  if (life > 0.0 && age < life){
    vel *= exp(-3.0 * dt);
    vel.y -= 0.6 * dt;
    vel += curlT(pos * 1.4) * 1.5 * dt;
    pos += vel * dt;
    return;
  }
  if (k >= uNF || uFly[k].w < 0.5 || h.x > 0.11) return;
  vec3 v = uFlyV[k].xyz;
  vec4 g = rnd4(id, 11 + si % 89);
  bool soft = h.w > 0.9;
  pos = uFly[k].xyz - v * dt * h.y + sphereDir(h.zw) * (soft ? 0.025 : 0.012) * uFlyV[k].w;
  vel = v * (soft ? 0.04 : 0.08 + 0.34 * g.w * g.w) + sphereDir(g.xy) * (0.2 + 1.8 * h.y * h.y * h.y) * uFlyV[k].w;
  age = 0.0;
  life = soft ? 0.07 + 0.09 * g.z : 0.04 + 0.32 * g.z * g.z * g.z;
  data = vec4(fract(h.w * 7.3), 0.9, soft ? 3.0 : 2.0, 0.0);
}`;
  const SPARK_LOOK = `
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float u = age / life;
  float flick = 0.6 + 0.4 * sin(age * (30.0 + 50.0 * data.x) + data.y * 40.0) * sin(age * (13.0 + 17.0 * data.y) + data.x * 23.0);
  float b2 = data.y * data.y;
  float bright = 0.16 + 4.6 * b2 * b2 * b2 * data.y;
  float fast = 0.3 + 0.7 * saturate(length(vel) / 6.0);
  if (data.w > 1.5){
    color = blackbodyColor(2200.0) * 7.0 * bright; size = 0.01; stretch = 0.1;
    return;
  }
  if (data.z > 2.5){
    color = blackbodyColor(mix(2100.0, 1200.0, u)) * mix(0.85, 0.08, u);
    size = 0.01 + 0.022 * data.x * data.x + 0.03 * u; stretch = 0.8;
  } else if (data.z > 1.5){
    float e1 = fract(data.x * 13.7), e2 = fract(data.x * 31.3);
    color = blackbodyColor(mix(2600.0, 1250.0, u)) * mix(9.0, 0.8, sqrt(u)) * flick * (0.06 + 3.2 * e2 * e2 * e2 * e2);
    float th_ = t - ${gf(HEAVY_T)};
    color *= 1.0 - smoothstep(0.5, 0.68, th_) * (1.0 - smoothstep(1.6, 2.0, th_)) * smoothstep(3.6, 2.4, length(pos - vec3(${HEAVY.hit.map(gf).join(',')})));
    size = 0.0022 + 0.014 * e1 * e1 * e1 * e1;
    stretch = 0.8 + 7.0 * pow(fract(data.x * 7.9), 2.0);
  } else if (data.z > 0.75 || data.z < 0.25){
    color = blackbodyColor(mix(2500.0, 1100.0, pow(u, 0.6))) * mix(17.0, 0.8, pow(u, 0.45)) * bright * flick * fast;
    float x2 = data.x * data.x;
    size = 0.0045 + 0.022 * x2 * x2 * x2;
    float st = fract(data.y * 7.3);
    stretch = 0.4 + 3.4 * st * st * st;
    color *= 1.0 - 0.2 * data.w; stretch *= 1.0 - 0.3 * data.w; size *= 1.0 - 0.1 * data.w;
    if (data.z < 0.05){ float fresh = exp(-age * 9.0); color *= 1.0 + 3.0 * fresh; size *= 1.0 + 0.35 * fresh; stretch *= 1.0 + 0.6 * fresh; }
    if (data.z > 0.05){
      float near_ = smoothstep(7.5, 4.5, length(pos - vec3(0.0, 2.6, 12.7)));
      color *= 1.0 - 0.75 * near_; stretch *= 1.0 - 0.6 * near_; size *= 1.0 - 0.45 * near_;
      float headOn = smoothstep(0.62, 0.8, -dot(normalize(vel + 1e-4), normalize(pos - vec3(1.0, 2.6, 13.6))));
      color *= mix(1.1, 2.1, smoothstep(0.05, 0.35, age)) * (1.0 - headOn) * (1.0 + 2.2 * b2 * data.y); size *= 0.95 * (1.0 - 0.7 * headOn); stretch *= 1.7;
      float kind = fract(data.x * 19.7 + data.y * 3.1);
      if (kind > 0.55){
        stretch *= 0.12 + 0.2 * fract(data.y * 11.3); size = 0.0042 + 0.0095 * sq(fract(data.x * 5.3));
        color = max(color, blackbodyColor(mix(2150.0, 1250.0, u)) * (4.6 * (1.0 - u) * flick * (1.0 - headOn)));
      } else stretch *= 0.3 + 1.1 * sq(fract(data.x * 2.9));
      float inside = 1.0 - smoothstep(0.5, 1.3, length(pos - vec3(${HEAVY.hit.map(gf).join(',')})));
      color *= 1.0 - 0.82 * inside * (1.0 - smoothstep(0.12, 0.4, age));
      color *= 1.0 - smoothstep(0.45, 0.7, t - ${gf(HEAVY_T)});
      color *= mix(1.0, smoothstep(0.9, 2.6, length(vel)), smoothstep(0.2, 0.45, t - ${gf(HEAVY_T)}));
    }
  } else {
    color = vec3(0.3, 0.68, 1.0) * 6.0 * bright * flick;
    size = 0.0045 + 0.006 * data.x * data.x;
    stretch = 1.5;
  }
  color *= 1.0 - smoothstep(0.7, 1.0, u);
}`;
  const DUST_TAILS = 4800, DUST_PUFF = 20, DUST_BLOCKS = 80;
  const DUST_UPDATE = `
#define NDT 24
#define NDP 12
#define TAILS ${DUST_TAILS}
#define PER ${DUST_PUFF}
uniform vec4 uDust[NDT], uDustV[NDT];
uniform int uNDT;
uniform vec4 uPuff[NDP], uPuffB[NDP];
uniform int uNDP;
uniform sampler2D uGndTex;
uniform vec3 uGndMap;
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  if (id >= TAILS){
    int blk = (id - TAILS) / PER;
    for (int i = 0; i < NDP; i++){
      if (i >= uNDP) break;
      if (blk != int(uPuffB[i].x + 0.5)) continue;
      vec4 h = rnd4(id, 21), g = rnd4(id, 22);
      float str = uPuff[i].w;
      float bs = float(blk) * 2.39996;
      vec3 axis = normalize(vec3(cos(bs) * 0.8, 0.7 + 0.6 * fract(bs * 0.618), sin(bs) * 0.8));
      vec3 d = sphereDir(h.xy); d.y = abs(d.y) * 0.4;
      float run = g.x * g.x;
      pos = uPuff[i].xyz + axis * run * (0.1 + 0.22 * str) + d * 0.04 * h.w;
      vel = (axis * (0.2 + 1.8 * run) + d * (0.12 + 0.6 * h.z * h.z)) * (0.35 + str) + vec3(0.1, 0.12, 0.02);
      age = 0.0; life = 0.6 + 1.2 * g.y;
      data = vec4(h.w, (0.4 + 1.2 * g.w * g.w) * (0.6 + 0.8 * str), 1.0, 0.0);
      return;
    }
  } else {
    int k = id % NDT;
    if ((life <= 0.0 || age >= life) && k < uNDT){
      int si = uStepIndex % 720;
      vec4 h = rnd4(id, 23 + si % 89), g = rnd4(id, 41 + si % 61);
      if (h.x < 0.024 * uDust[k].w){
        vec3 v = uDustV[k].xyz;
        pos = uDust[k].xyz - v * dt * h.y + sphereDir(h.zw) * 0.02;
        vel = v * 0.1 + sphereDir(g.xy) * 0.12;
        age = 0.0; life = 0.35 + 0.95 * g.z * g.z;
        data = vec4(g.w, 0.5 + 0.7 * min(uDust[k].w, 1.0), 0.0, uDustV[k].w);
        return;
      }
    }
  }
  if (life <= 0.0 || age >= life) return;
  vel *= exp(-2.6 * dt);
  vel += (vec3(0.14, 0.09, 0.03) + curlT(pos * 1.7 + data.x * 5.0) * 0.9) * dt;
  pos += vel * dt;
  float gy = texelFetch(uGndTex, clamp(ivec2((pos.xz - uGndMap.xy) / uGndMap.z * vec2(textureSize(uGndTex, 0))), ivec2(0), textureSize(uGndTex, 0) - 1), 0).r + 0.02;
  if (pos.y < gy){ pos.y = gy; vel.y = abs(vel.y) * 0.2; }
}`;
  const DUST_LOOK = `
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float u = age / life;
  bool puff = data.z > 0.5;
  size = ((puff ? 0.016 : 0.036) + (puff ? 0.17 : 0.155) * sqrt(u)) * data.y;
  alpha = (puff ? 0.14 : 0.105) * smoothstep(0.0, puff ? 0.2 : 0.1, u) * (1.0 - u);
  vec3 c = mix(vec3(0.2, 0.097, 0.052), vec3(0.11, 0.07, 0.068), data.x * data.x);
  c = mix(c, vec3(0.05, 0.036, 0.036), data.w);
  float flank = dot(normalize(vel - vec3(0.08, 0.06, 0.02) + 1e-4), vec3(${SUN.map(gf).join(',')}));
  c *= mix(1.0, 0.5 + 1.05 * smoothstep(-0.7, 0.75, flank), data.z > 0.5 ? 0.85 : 0.4);
  float th = t - ${gf(HEAVY_T)};
  if (th > 0.0 && th < 3.0){
    vec3 h = pos - vec3(${HEAVY.hit.map(gf).join(',')});
    c *= 1.0 + (0.78 * exp(-th * 3.4) + 0.22 * exp(-th * 1.1)) * smoothstep(0.0, 0.05, th) * (1.0 - 0.85 * smoothstep(0.45, 0.85, th))
      * vec3(11.0, 5.4, 2.0) / (1.0 + 0.12 * dot(h, h));
  }
  color = c * alpha;
  stretch = 0.6;
}`;

  const DIST = `
#include <common>
#include <camera>
#include <scenedepth>
#include <noisetex>
uniform float uTime;
${LATTICE}
${SURFACE}
uniform vec3 uRight, uUp;
uniform vec4 uHeavy;
uniform float uWoundR;
uniform sampler2D uFireVol, uFireAux, uFrontSmoke;
uniform float uFireOn;
uniform vec4 uHeat[8];
uniform vec4 uHeatK[8];
uniform int uNH;
out vec4 o;
float farAt(vec2 uv, float t){ return smoothstep(6.5, 11.0, sceneDistance(uv) - t); }
float rayNear(vec3 ro, vec3 rd, vec3 a, vec3 b){
  vec3 ab = b - a, ao = ro - a;
  float abrd = dot(ab, rd);
  float h = clamp((dot(ab, ao) - dot(rd, ao) * abrd) / max(dot(ab, ab) - abrd * abrd, 1e-5), 0.0, 1.0);
  vec3 q = a + ab * h - ro;
  return length(q - rd * dot(q, rd));
}
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 ro = uCamPos, rd = rayDir(gl_FragCoord.xy);
  float sd = sceneDistance(uv);
  vec2 off = vec2(0.0);
  vec3 oc = ro - DC; float b = dot(oc, rd); float h = b * b - dot(oc, oc) + DR * DR;
  if (h > 0.0){
    float t = -b - sqrt(h);
    vec3 p = ro + rd * t;
    if (t > 0.0 && t < sd && p.y > 0.0){
      vec3 ns = normalize(p - DC);
      vec3 dn = domeNormal(ns) - ns;
      Cell c = lattice(ns);
      vec3 facet = (ns - c.c) * smoothstep(0.0, 0.028, c.edge);
      float there = 1.0;
      if (uWoundR > 0.0){
        float aw = acos(clamp(dot(ns, uHeavy.xyz), -1.0, 1.0));
        there = 1.0 - (1.0 - smoothstep(uWoundR - 0.04, uWoundR + 0.14, aw)) * smoothstep(0.0, 0.08, uWoundR);
      }
      float fr = pow(1.0 - abs(dot(ns, rd)), 2.0);
      vec2 shim = textureLod(uNoise, ns * 2.6 + vec3(0.0, -uTime / 6.0, 0.0), 0.0).bg - 0.5;
      vec2 bow = vec2(dot(ns, uRight), dot(ns, uUp)) * pow(1.0 - abs(dot(ns, rd)), 2.0);
      vec2 ripple = textureLod(uNoise, ns * 1.7 + vec3(uTime * 2.0 / 12.0, -uTime * 3.0 / 12.0, 0.0), 0.0).bg - 0.5;
      float farW = farAt(uv, t);
      if (farW > 0.0){
        vec2 reach = vec2(uViewport.y / uViewport.x, 1.0) * 0.012;
        float round_ = 0.0;
        for (int k = 0; k < 8; k++){ float a = 0.7853982 * float(k); round_ += farAt(uv + vec2(cos(a), sin(a)) * reach, t); }
        farW *= sq(round_ / 8.0);
      }
      off = (vec2(dot(facet, uRight), dot(facet, uUp)) * 0.045 - bow * 0.026 + shim * (0.0003 + 0.0009 * fr) * smoothstep(0.004, 0.03, c.edge)) * farW;
      off += ripple * 0.011 * fr * (0.12 + 0.88 * farW);
      off *= there;
      off += vec2(dot(dn, uRight), dot(dn, uUp)) * 0.016;
      for (int i = 0; i < NI; i++){
        if (i >= uNI) break;
        float tau = uTime - uImp[i].w;
        if (tau < 0.0 || tau > 0.7) continue;
        float d = acos(clamp(dot(ns, uImp[i].xyz), -1.0, 1.0)) * DR;
        if (d > 1.4) continue;
        {
          float heavy = uImpS[i].y;
          vec3 away = ns - uImp[i].xyz * dot(ns, uImp[i].xyz);
          float x = d / mix(0.42, 1.0, heavy);
          vec2 dir = vec2(dot(away, uRight), dot(away, uUp));
          off += dir / max(length(dir), 1e-4) * x * exp(-x * x) * mix(0.012, 0.02, heavy) * min(uImpS[i].x, 1.5)
            * exp(-tau * mix(5.0, 3.0, heavy)) * smoothstep(0.0, 0.025, tau) * (0.75 + 0.25 * cos(tau * 29.0));
        }
        vec2 nz = textureLod(uNoise, ns * 7.0 + vec3(uImpS[i].z * 3.0, -tau * 2.0, 0.0), 0.0).bg - 0.5;
        off += nz * 0.014 * uImpS[i].x * mix(1.0, 0.2, uImpS[i].y) * exp(-sq(d / (0.2 + 0.14 * uImpS[i].x))) * exp(-tau * 5.5);
        float facing = smoothstep(0.35, 0.65, dot(uImp[i].xyz, normalize(ro - (DC + uImp[i].xyz * DR))));
        if (facing > 0.0 && tau < 0.3){
          vec3 ax = normalize(cross(uImp[i].xyz, vec3(0.31, 0.86, 0.4))), ay = cross(uImp[i].xyz, ax);
          vec2 q = vec2(dot(ns - uImp[i].xyz, ax), dot(ns - uImp[i].xyz, ay)) * DR;
          float patchy = smoothstep(0.5, 0.66, textureLod(uNoise, vec3(q * 0.5 + uImpS[i].z * 7.0, tau * 0.8), 0.0).b);
          float env = exp(-dot(q, q) / 0.7) * (1.0 - smoothstep(0.1, 0.3, tau)) * smoothstep(0.0, 0.03, tau);
          vec2 jig = textureLod(uNoise, vec3(q * 1.3, tau * 3.0 + uImpS[i].z), 0.0).bg - 0.5;
          off += jig * 0.028 * mix(1.0, 0.4, uImpS[i].y) * facing * env * patchy * min(uImpS[i].x, 1.0);
        }
      }
      off *= smoothstep(0.12, 0.42, abs(dot(ns, rd))) * smoothstep(0.0, 0.25, p.y);
      float mast = min(min(rayNear(ro, rd, vec3(2.45, 0.3, 0.55), vec3(2.45, 1.76, 0.55)) - 0.08,
        rayNear(ro, rd, vec3(2.29, 1.76, 0.67), vec3(2.73, 1.78, 0.43)) - 0.02),
        rayNear(ro, rd, vec3(2.35, 1.33, 0.67), vec3(2.35, 1.33, 0.67)) - 0.25);
      off *= smoothstep(0.12, 0.75, mast);
      if (uFireOn > 0.5){
        float Tf = textureLod(uFireVol, uv, 0.0).a, df = textureLod(uFireAux, uv, 0.0).r;
        off *= mix(1.0, Tf * Tf * Tf, smoothstep(-0.9, 0.3, t - df));
      }
      off *= textureLod(uFrontSmoke, uv, 0.0).a;
    }
  }
  for (int i = 0; i < 8; i++){
    if (i >= uNH) break;
    vec3 cc = uHeat[i].xyz - ro; float tc = dot(cc, rd);
    vec3 q3 = (cc - rd * tc) / uHeat[i].w;
    float bb = length(q3) * (0.6 + 1.1 * textureLod(uNoise, q3 * 0.6 + uHeatK[i].y, 0.0).b);
    if (bb > 1.0 || tc > sd + uHeat[i].w) continue;
    vec2 q = uv * vec2(uViewport.x / uViewport.y, 1.0) * 30.0 + vec2(0.0, -uTime * 5.5555556);
    vec2 nz = vec2(textureLod(uNoise, vec3(q * 0.075, 0.0), 0.0).b, textureLod(uNoise, vec3(q * 0.075 + 0.47, 0.5), 0.0).b) - 0.5;
    off += nz * (1.0 - bb * bb) * 0.0065 * uHeatK[i].x;
  }
  float l = length(off);
  if (l > 0.015) off *= 0.015 / l;
  o = vec4(off, 0.0, 0.0);
}
`;
  const BURST_TUNE = {
    a: [1.35, 1.15, 0.22, 1.9], b: [5.5, 1.0, 0.45, 8.0], m: [2.9, 3.6, 0.7, 5.5],
    density: 46, soot: 0.05, buoy: [0.18, 0.95],
  };
  const BURST_SOURCE = `
uniform float uBlastT;
uniform vec3 uBlastC, uBlastN, uBlastD;
uniform vec4 uTuneA;
uniform vec4 uTuneB;
const vec3 FDC = vec3(${DC.map(gf).join(',')});
const float FDR = ${gf(DR)};
vec3 onSkin(vec3 q, float h){ return FDC + normalize(q - FDC) * (FDR + h); }
const vec4 TG[6] = vec4[6](vec4(-0.18, 1.3, 0.0, 1.0), vec4(1.42, 0.95, 0.02, 0.7), vec4(-1.52, 1.05, 0.05, 0.75),
  vec4(0.64, 1.15, 0.035, 0.65), vec4(-2.3, 1.45, 0.1, 0.65), vec4(2.55, 1.0, 0.07, 0.55));
const vec4 BL[6] = vec4[6](vec4(0.15, 0.05, 0.55, 0.02), vec4(0.3, 0.85, 0.22, 0.0), vec4(-0.2, -0.95, 0.16, 0.035),
  vec4(1.0, -0.25, 0.18, 0.015), vec4(-0.85, 0.35, 0.28, 0.06), vec4(0.55, -0.7, 0.34, 0.085));
void fxSource(vec3 p, float t, float dt, vec3 vel, inout vec4 s, inout vec3 addVel, inout float expand){
  vec3 q = p - FDC; float r = length(q); vec3 n = q / r;
  float tau = uBlastT;
  vec3 N = uBlastN, T = uBlastD, B = cross(N, T);
  if (tau >= 0.0 && tau < 0.65){
    float n1 = gnoise(p * 4.3 + 3.1), n2 = gnoise(p * 4.3 + 17.7), n3 = gnoise(p * 4.3 + 41.3);
    if (tau < 0.23){
      vec3 d = p - (uBlastC + T * 0.12);
      vec3 dp = d - n * dot(d, n);
      float h = r - FDR;
      float R = mix(0.45, 0.95, smoothstep(0.0, 0.16, tau));
      float dist = length(vec3(dot(dp, T) * 0.85, (h - 0.12) * uTuneA.x, dot(dp, B) * uTuneA.y)) - R * (1.0 + 0.48 * n1 + uTuneA.z * gnoise(p * 11.0));
      float m = smoothstep(0.09, -0.09, dist);
      if (m > 0.0){
        float clump = smoothstep(-0.3, 0.35, gnoise(p * 7.5 + 7.0));
        s.y = max(s.y, mix(1.15, 2.4, clump) * m);
        s.x = max(s.x, mix(2.25, 3.2, clump) * m);
        s.z = max(s.z, mix(0.6, 0.15, clump) * m);
        vec3 dir = dp + T * 0.2 + B * clamp(dot(dp, B) * 3.0, -0.6, 0.6) + 0.3 * vec3(n1, n2, n3);
        dir = normalize(dir - n * dot(dir, n) + 1e-4);
        addVel += (dir * (4.4 + 4.2 * max(n2, -0.2)) + n * (0.05 + 0.3 * max(n3, 0.0))) * m * dt / 0.12;
        expand += uTuneA.w * 0.6 * m;
      }
    }
    for (int i = 0; i < 6; i++){
      float u = (tau - BL[i].w) / 0.09;
      if (u < 0.0 || u > 1.0) continue;
      vec3 h = hashI3(ivec3(i, 57, 13));
      vec3 way = normalize(T * BL[i].x + B * BL[i].y + N * BL[i].z);
      vec3 c = onSkin(uBlastC + way * (0.34 + 0.45 * u + 0.15 * h.x), 0.14 + 0.16 * h.z * BL[i].z + 0.1 * BL[i].z);
      vec3 d = p - c;
      float rr = (0.17 + 0.09 * h.y) * (0.75 + 0.35 * u);
      float dist = length(d) - rr * (1.0 + 0.55 * gnoise(p * 6.5 + float(i) * 3.7));
      float m = smoothstep(0.06, -0.06, dist);
      if (m > 0.0){
        float clump = smoothstep(-0.25, 0.35, gnoise(p * 9.0 + 11.0 + float(i)));
        s.y = max(s.y, mix(0.8, 2.2, clump) * m);
        s.x = max(s.x, mix(2.0, 3.0, clump) * m);
        s.z = max(s.z, mix(0.55, 0.2, clump) * m);
        vec3 run = way - n * dot(way, n);
        run = normalize(run + n * 0.22 + 1e-4);
        addVel += (run * (3.0 + 2.4 * h.z) + d / max(length(d), 0.05) * 1.3) * m * dt / 0.05;
        expand += uTuneA.w * 0.55 * m;
      }
    }
    for (int i = 0; i < 6; i++){
      float u = (tau - TG[i].z) / 0.18;
      if (u < 0.0 || u > 1.0) continue;
      vec3 h = hashI3(ivec3(i, 31, 7));
      vec3 dirT = T * cos(TG[i].x) + B * sin(TG[i].x);
      vec3 side = cross(N, dirT);
      float go = TG[i].y * uTuneB.y * (0.15 + 1.05 * u);
      vec3 lc = onSkin(uBlastC + dirT * go + side * 0.13 * sin(u * 7.0 + h.x * 6.0), 0.11 + 0.06 * h.z);
      vec3 d = p - lc;
      float dist = length(vec3(dot(d, dirT) * 0.45, dot(d, side) * 1.15, dot(d, n) * 1.6)) - (0.23 + 0.17 * n1) * (1.0 - 0.68 * u) * (0.7 + 0.4 * TG[i].w);
      float m = smoothstep(0.045, -0.045, dist + 0.09 * gnoise(p * 14.0));
      if (m > 0.0){
        s.y = max(s.y, 1.6 * TG[i].w * m * smoothstep(-0.25, 0.15, gnoise(p * 8.5 + 3.0)));
        s.x = max(s.x, mix(2.4, 1.4, u) * m);
        s.z = max(s.z, mix(0.15, 0.55, h.y) * m);
        vec3 run = dirT - n * dot(dirT, n);
        addVel += normalize(run + 1e-4) * (2.4 + 2.8 * TG[i].w) * m * dt / 0.05;
      }
    }
    vec3 d = p - (uBlastC + N * 0.12 + T * 0.1);
    float m = smoothstep(0.34, 0.05, length(d) + 0.12 * n2) * (1.0 - smoothstep(0.3, 0.65, tau));
    if (m > 0.0){
      s.y += 3.2 * m * dt * smoothstep(-0.3, 0.3, n1);
      s.x = max(s.x, 1.35 * m);
      s.z += 2.0 * m * dt * smoothstep(0.08, 0.3, tau);
      addVel += (N * uTuneB.z + T * 1.2 + B * 1.3 * sin(uBlastT * 23.0) + vec3(n1, n2, n3) * 1.7) * m * dt * 4.0;
    }
  }
  if (tau >= 0.55 && tau < 2.0){
    vec3 d = p - (uBlastC + N * 0.14 + T * 0.05);
    float m = smoothstep(0.3, 0.06, length(d) + 0.14 * gnoise(p * 5.0 + vec3(0.0, -tau * 3.0, 0.0))) * (1.0 - smoothstep(1.3, 2.0, tau));
    if (m > 0.0){
      s.z = max(s.z, 0.75 * m);
      addVel += (vec3(0.35, 1.0, 0.1) + 0.8 * vec3(gnoise(p * 3.0 + tau * 5.0), 0.0, gnoise(p * 3.0 + 9.0 - tau * 4.0))) * m * dt * 2.2;
    }
  }
  float hh = r - FDR;
  if (tau > 0.01 && tau < 0.5 && hh < 1.3){
    vec3 dp = p - uBlastC; vec3 tg = dp - n * dot(dp, n); float dd = length(tg);
    vec3 dir = tg / max(dd, 0.05);
    float lumpy = smoothstep(-0.3, 0.35, gnoise(dir * 2.1 + 5.0 + tau * 1.5));
    float k = smoothstep(1.3, 0.2, hh) * smoothstep(0.15, 0.55, dd) * smoothstep(2.6, 1.3, dd)
      * smoothstep(0.01, 0.05, tau) * (1.0 - smoothstep(0.2, 0.5, tau));
    vec3 down = vec3(0.0, -1.0, 0.0) - n * -n.y;
    addVel += (dir * (0.35 + 1.1 * lumpy) * (1.0 + 0.4 * dot(dir, T)) + down * 0.22) * k * uTuneB.w * dt;
  }
  if (tau > 0.0 && tau < 0.8 && r > FDR + 0.2){
    float vn = dot(vel, n);
    float soft = 0.8 + 0.4 * gnoise(p * 3.1 + 5.0);
    if (vn > 0.0) addVel -= n * vn * min(dt * uTuneB.x * soft, 0.6) * smoothstep(0.2, 0.75, r - FDR) * (1.0 - smoothstep(0.3, 0.75, tau));
  }
  if (tau > 0.3 && tau < 0.9){
    vec3 cq = p - (uBlastC + N * 0.7 + vec3(0.0, 0.45 + 0.9 * (tau - 0.3), 0.0));
    float cd = length(cq);
    addVel += cq / max(cd, 0.05) * smoothstep(1.6, 0.5, cd) * 2.0 * dt * smoothstep(0.3, 0.45, tau) * (1.0 - smoothstep(0.65, 0.9, tau));
  }
  if (tau > 0.4 && tau < 3.0){
    float up = smoothstep(0.5, 2.2, p.y - uBlastC.y + (gnoise(p * 1.6) * 0.6));
    addVel += vec3(-0.8, 0.0, -0.2) * up * dt * smoothstep(0.35, 0.9, tau);
  }
  if (r < FDR + 0.12){
    if (r < FDR - 0.02){ s = vec4(0.0); }
    float vn = dot(vel, n);
    if (vn < 0.0) addVel -= n * vn;
  }
}
`;
  const BURST_MEDIUM = `
#include <fxdetail>
#include <noisetex>
uniform float uDensity;
uniform vec3 uAlbedo;
uniform vec2 uTempRange;
uniform vec2 uKelvin;
uniform float uEmit;
uniform float uFlame;
uniform float uAge;
uniform vec4 uTuneM;
const vec3 BHIT = ${gv(HEAVY.hit)}, BDIR = ${gv(HEAVY.dir)};
float lump(vec4 a){ return linstep(0.3, 0.68, a.g) * 0.62 + linstep(0.6, 0.88, a.r) * 0.38; }
void fxMedium(vec4 s, vec3 p, float n, out float sigmaT, out vec3 albedo, out vec3 emission){
  float age = uAge;
  vec3 bc = BHIT + BDIR * 0.3 + vec3(-0.12, 0.5, 0.0) * smoothstep(0.1, 0.9, age) + vec3(0.06, 0.3, 0.0) * age;
  float R = 0.3 + 0.62 * (1.0 - exp(-age / 0.065)) + 1.15 * (1.0 - exp(-age / 0.8));
  vec3 bq = (p - bc) / R;
  bq += (textureLod(uNoise, bq * 0.29 + vec3(0.63, -age * 0.2, 0.29), 0.0).gba - 0.5) * 0.24;
  bq += (textureLod(uNoise, bq * 0.93 + vec3(0.21, -age * 0.4, 0.71), 0.0).bga - 0.5) * 0.13;
  bq += (vec3(fxDetail.x, fxDetail.y, fxDetail.w) - 0.5) * 0.05;
  vec4 A = textureLod(uNoise, bq * 0.31 + vec3(0.11, 0.11 - age * 0.12, 0.11), 0.0);
  vec4 B = textureLod(uNoise, bq * 0.77 + vec3(0.57, 0.57 - age * 0.3, 0.57), 0.0);
  vec4 C = textureLod(uNoise, bq * 1.9 + vec3(0.29, 0.29 - age * 0.6, 0.29), 0.0);
  float la = lump(A), lb = lump(B), lc = lump(C);
  float relief = la * 0.46 + lb * 0.34 + lc * 0.2;
  float tract = A.b;

  float T = s.x + min(s.w, 2.0) * 0.18;
  float x = saturate((T - uTempRange.x) / (uTempRange.y - uTempRange.x));
  float young = 1.0 - smoothstep(0.06, 0.3, age);
  float burnt = smoothstep(0.06, 0.95, age);
  float open = mix(relief, 1.0 - relief, smoothstep(0.1, 0.34, age));
  float dying = smoothstep(0.38, 0.58, age);
  float fork = 1.0 - smoothstep(0.0, 0.34, abs(B.b - 0.5) * 3.2 + abs(C.b - 0.5) * 1.3);
  open = mix(open, fork, 0.8 * dying);
  float cover = 0.5 + (0.5 - open) * mix(0.95, 1.5, dying) + (0.5 - tract) * mix(1.7, 0.35, dying) + (0.62 - x) * mix(0.45, 0.2, dying) + (0.5 - fxDetail.y) * 0.22;
  float th = mix(0.86, 0.14, smoothstep(0.02, 0.8, age));
  float crust = smoothstep(th - 0.2, th + 0.16, cover) * (1.0 - 0.75 * young * (1.0 - smoothstep(0.0, 0.1, age)));
  float heart = (1.0 - smoothstep(0.03, 0.16, age)) * smoothstep(1.05, 0.15, length(p - (BHIT + BDIR * 0.2)) + (0.5 - lb) * 0.5);
  float hot = x * mix(1.0, 0.36, crust) * (1.0 - 0.7 * smoothstep(0.42, 1.25, age));
  float broken = mix(0.35, 1.0, smoothstep(0.1, 0.32, age));
  hot = saturate(hot * mix(1.0, mix(0.58, 1.14, lb), broken) * mix(1.0, mix(0.78, 1.14, lc), broken * 0.8) * mix(0.9, 1.0, broken) + 0.3 * heart);
  float white = smoothstep(0.78, 1.0, hot);
  vec3 L = blackbodyColor(mix(880.0, 1330.0, hot) + 850.0 * white + 500.0 * heart) * exp(uTuneM.w * (hot - 1.0)) * smoothstep(0.03, 0.2, hot) * (uTuneM.x * (1.0 + 2.4 * white) + uTuneM.y * heart);
  L *= 0.55 + 0.9 * smoothstep(0.2, 0.8, lc * 0.5 + fxDetail.y * 0.5);
  L *= 1.0 - smoothstep(0.9, 1.45, age);

  vec3 fromDome = p - vec3(${DC.map(gf).join(',')});
  float alt = length(fromDome) - ${gf(DR)};
  float clip = smoothstep(-0.1, 0.07, alt);
  vec3 boxE = p - ${gv(v3.sub(BLAST_P, [3.0, 1.95, 1.9]))};
  boxE = min(boxE, vec3(4.66, 5.25, 4.0) - boxE);
  clip *= smoothstep(0.03, 0.55, min(boxE.x, min(boxE.y, boxE.z)) + (relief - 0.5) * 0.34);
  float grow = smoothstep(0.0, 0.4, age);
  vec3 ec = p - (BHIT + mix(BDIR * 0.2, BDIR * 0.45 + vec3(-0.1, 0.35, 0.0), grow) + vec3(-0.4, 0.9, -0.12) * max(age - 0.45, 0.0) * (1.0 - 0.16 * max(age - 0.45, 0.0)));
  float edge = length(ec / (vec3(ec.x < 0.0 ? 1.5 - 0.42 * smoothstep(0.35, 0.9, age) : 1.5, 1.65, 1.6) * (0.66 + 0.42 * grow + 0.26 * max(age - 0.45, 0.0))));
  float slant = dot(ec, vec3(0.676, -0.718, 0.161));
  edge = max(edge, max(slant / mix(1.5, 1.15, smoothstep(0.5, 1.15, age)), -slant / mix(1.6, 2.2, smoothstep(0.6, 1.4, age))));
  clip *= 1.0 - smoothstep(0.7, 1.02, edge + (0.5 - la) * 0.5 + (0.5 - lb) * 0.26 + (0.5 - lc) * 0.1);
  float lift = mix(0.82, 4.4, smoothstep(0.2, 0.8, age));
  clip *= 1.0 - smoothstep(lift * 0.45, lift * 1.15, alt + (0.5 - relief) * (0.9 - 0.3 * smoothstep(0.3, 0.6, age)));

  float old = smoothstep(0.7, 2.3, age);
  float z = max(s.z, 0.35 * x * young);
  float bite = (0.3 + 0.55 * saturate(z - 0.3)) * mix(0.55, 1.0, smoothstep(0.03, 0.14, age)) * (1.0 - 0.45 * old);
  z -= 0.3 * smoothstep(0.62, 0.1, z) * smoothstep(0.25, 0.6, age);
  float d = z - bite * (1.0 - relief) - 0.12 * old * (1.0 - A.b * 1.3) - 0.05 * (0.5 - fxDetail.x);
  float body = smoothstep(0.0, mix(0.11, 0.8, old), d) * (0.45 + min(max(d, 0.0), 1.1));
  float gone = 1.0 - smoothstep(1.35, 2.8, age + (0.5 - A.b) * 1.0);
  gone *= gone;
  sigmaT = uDensity * body * clip * gone;
  vec3 foot = BHIT + BDIR * 0.15;
  float up = saturate((p.y - foot.y) / max(bc.y - foot.y, 0.3));
  float stem = smoothstep(0.95, 0.35, length(p.xz - mix(foot.xz, bc.xz, up)) + (relief - 0.5) * 0.4) * smoothstep(0.3, 0.7, age);
  sigmaT *= 1.0 - smoothstep(0.0, 0.7, bc.y - mix(1.35, 0.45, smoothstep(0.8, 1.8, age)) - p.y + (relief - 0.5) * 0.7) * smoothstep(0.5, 1.1, age) * (1.0 - stem);

  vec3 ash = mix(vec3(0.066, 0.059, 0.055), vec3(0.092, 0.088, 0.086), old);
  albedo = mix(uAlbedo * uTuneM.z, ash, smoothstep(0.45, 1.05, age));
  albedo *= 0.5 + 0.75 * smoothstep(0.12, 0.85, relief * 0.8 + fxDetail.x * 0.2);
  vec3 sq_ = bq + vec3(${SUN.map(gf).join(',')}) * 0.16;
  float toSun = lump(textureLod(uNoise, sq_ * 0.31 + vec3(0.11, 0.11 - age * 0.12, 0.11), 0.0)) * 0.5
              + lump(textureLod(uNoise, sq_ * 0.77 + vec3(0.57, 0.57 - age * 0.3, 0.57), 0.0)) * 0.5;
  albedo *= clamp(1.0 + (la * 0.5 + lb * 0.5 - toSun) * 1.5, 0.45, 1.6);
  emission = L * uEmit * (sigmaT + 0.6 * uDensity * 0.02 * x) * clip;
}
`;
  FX.register({
    id: 'shield',
    title: 'Aegis shield',
    order: 8,
    blurb: 'An energy dome weathers shellfire over a desert outpost, then knits shut after a heavy round tears it open.',
    duration: 12,
    simRate: 60,
    preroll: 1.5,
    ao: { radius: 0.7, strength: 1, contact: 0.4, reach: 0.45, fade: [14, 30] },
    create(ctx) {
      const G = ctx.G, gl = G.gl;
      const noise = ctx.noise;

      const groundU = { uScorch: new Float32Array(6 * 4), uScorchD: new Float32Array(6 * 4), uRingF: new Float32Array(8 * 4), uFanS: new Float32Array(5 * 4), uShieldFlash: 0, uHitP: [0, 3, 0], uHitC: [0, 0, 0], uNL: 0, uLP: new Float32Array(12 * 4), uLC: new Float32Array(12 * 3), uAO: null };
      const outpost = { shadow: () => {}, draw: () => {} };
      const spec = WORLD();
      spec.terrain.uniforms = groundU;
      spec.terrain.grid = ctx.pick({ low: 384, medium: 512, high: 768, ultra: 768 });
      spec.aegisOutpost = outpost;
      spec.aegisSand = {};
      const world = ctx.world(spec);
      placeNear(world.rocks);
      standFins(world.rocks);
      cantFins(world.rocks);
      jointFins(world.rocks);
      const groundAt = (x, z) => world.heightAt(x, z);
      for (const o of world.rocks.placed) {
        if (o.kind !== 'cliff' || !o.fixed) continue;
        for (const d of o.debris) if (d.data) d.data[1] = groundAt(d.x, d.z) - 0.12 * d.scale;
      }
      for (const m of MISSES) m.hit[1] = groundAt(m.hit[0], m.hit[2]);

      const envTex = [0, 1, 2].map(() => G.tex2D(ENV_MAP.res, ENV_MAP.res, { format: 'rgba16f', filter: 'mipmap' }));
      G.pass(G.program(ENV_BAKE, { name: 'shield/ground-fields' }), G.fbo(envTex), {});
      for (const t of envTex) G.generateMipmap(t);
      groundU.uEnvA = envTex[0];
      groundU.uEnvB = envTex[1];
      groundU.uEnvC = envTex[2];

      const verts = buildStatic(groundAt);
      const nVerts = verts.length / 10;
      const vao = gl.createVertexArray();
      const vbo = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
      for (const [loc, size, off] of [[0, 3, 0], [1, 3, 12], [2, 4, 24]]) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 40, off);
      }
      gl.bindVertexArray(null);
      const withWorld = (src) => world.defines + src;
      const meshProg = ctx.program(withWorld(MESH_FS), { vs: MESH_VS, name: 'shield/mesh' });
      const depthProg = ctx.program(DEPTH_FS, { vs: MESH_VS, name: 'shield/depth' });
      const meshShadow = ctx.program(SHADOW_FS, { vs: MESH_VS, name: 'shield/mesh-shadow' });

      const ao = G.tex2D(512, 512, { format: 'rgba8', filter: 'mipmap' });
      const aoFbo = G.fbo([ao]);
      G.clear(aoFbo, [0, 0, 0, 0]);
      G.bind(aoFbo);
      G.setState({});
      G.use(depthProg, { uTop: 1 });
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, 0, verts.aoCount);
      gl.bindVertexArray(null);
      G.generateMipmap(ao);
      groundU.uAO = ao;

      {
        const n = BLAST_OCC.length;
        const A = new Float32Array(n * 4), B = new Float32Array(n * 3), F = new Float32Array(n * 3);
        BLAST_OCC.forEach(([a, b, r], i) => {
          const g = i < 8 ? 0 : groundAt(a[0], a[2]);
          const pa = [a[0], a[1] + g, a[2]], pb = [b[0], b[1] + g, b[2]];
          A.set([...pa, r], i * 4);
          B.set(pb, i * 3);
          const pts = [];
          for (const e of [pa, pb]) {
            const top = e[1] + r;
            const t = Math.min((BLAST_P[1] - g) / Math.max(BLAST_P[1] - top, 0.05), 3.5);
            pts.push([e[0], e[2]], [BLAST_P[0] + (e[0] - BLAST_P[0]) * t, BLAST_P[2] + (e[2] - BLAST_P[2]) * t]);
          }
          const cx = pts.reduce((q, v) => q + v[0], 0) / pts.length, cz = pts.reduce((q, v) => q + v[1], 0) / pts.length;
          const R = Math.max(...pts.map((v) => Math.hypot(v[0] - cx, v[1] - cz))) + r * 1.8 + 0.3;
          F.set([cx, cz, R * R], i * 3);
        });
        Object.assign(groundU, { uOccA: A, uOccB: B, uOccF: F, uBlN: [0, 0, 0], uBlF: [0, 0, 0], uAfter: -1 });
      }

      const casc = cascadeTexels();
      const cascTex = G.tex2D(casc.w, casc.h, { format: 'rgba32f', filter: 'nearest', data: casc.data });

      const bN = HEAVY.dir;
      const bC = v3.add(HEAVY.hit, v3.scale(bN, 0.45));
      const fsize = ctx.pick({ low: [56, 64, 48], medium: [76, 84, 64], high: [112, 128, 96], ultra: [132, 148, 112] });
      const fvox = 4.0 / fsize[2];
      const fluid = ctx.fluid({
        size: fsize, voxel: fvox, floor: false, source: BURST_SOURCE, medium: BURST_MEDIUM,
        min: [bC[0] - 3.0, bC[1] - 1.95, bC[2] - 1.9],
        params: {
          buoyancy: 1.0, weight: 0.04, vorticity: 18, turbulence: 3.6, turbFreq: 2.4, turbScroll: 0.25, damping: 1.05,
          ignition: 0.45, burnRate: 2.7, heat: 2.1, soot: 0.5, expansion: 1.7, flameDecay: 6,
          cooling: 0.68, coolingLinear: 0.1, insulation: 1.0, smokeDissipation: 0.28, tempRef: 2.0, restPeriod: 0.3,
          maxSpeed: 10, wind: [-0.7, 0.75, -0.45], windRate: 0.8,
        },
      });
      const vol = ctx.volume(fluid, {
        medium: { uNoise: noise.noise, uDensity: 62, uAlbedo: [0.038, 0.027, 0.024], uTempRange: [0.2, 3.3], uKelvin: [800, 2200], uEmit: 7.0, uFlame: 3.0, uAge: 0 },
        params: {
          sunDir: SUN, sunColor: [3.9, 1.85, 1.02], skyColor: [0.16, 0.32, 0.42], groundColor: [0.25, 0.14, 0.09],
          detailScale: 1.05, detail: 1.0, erodeRef: 0.92, warp: 0.035, tempDetail: -0.15, fireScatter: 0.55, stepVoxels: 0.85, resolution: 0.66,
        },
      });
      const burstOn = (t) => t >= HEAVY_T - 0.001 && t < HEAVY_T + 2.95;
      const BT = BURST_TUNE;
      const blastDrive = driveOf(HEAVY);
      const SKID = SHOTS.find((s) => s.skip);
      const TRACER_G = 9.0;
      const TRACERS = (() => {
        const r = FX.rng(3907), n = HEAVY.dir, T = blastDrive, B = v3.cross(n, T);
        return Array.from({ length: 84 }, (_, i) => {
          const a = r() * Math.PI * 2, el = 0.04 + 1.2 * Math.pow(r(), 1.5);
          const flat = v3.add(v3.scale(T, Math.cos(a)), v3.scale(B, Math.sin(a)));
          const d = v3.norm(v3.add(v3.add(v3.scale(n, Math.sin(el)), v3.scale(flat, Math.cos(el))), v3.scale(T, 0.3)));
          const sp = 3.5 + 9 * Math.pow(r(), 1.6), big = Math.pow(r(), 4);
          const o = v3.add(v3.scale(flat, 0.08 + 0.3 * r()), v3.scale(v3.norm([r() - 0.5, r() - 0.5, r() - 0.5]), 0.18 * r()));
          const lump = r() < 0.16;
          return { o, v: v3.scale(d, lump ? sp * 0.55 : sp), drag: lump ? 0.5 + 0.5 * r() : 1.3 + 2.4 * r(), life: (lump ? 0.55 : 0.22) + 1.1 * r() * r(), t0: 0.08 * r() * r(), w: lump ? 0.016 + 0.012 * r() : 0.004 + 0.012 * big, bright: (lump ? 0.55 : 0.25) + 1.3 * big + 0.45 * r(), seed: i * 1.7 };
        });
      })();

      const EYE = (th, d) => 1 - FX.smoothstep(0.45, 0.62, th) * (1 - FX.smoothstep(1.9, 2.7, d));
      const COMETS = (() => {
        const r = FX.rng(6211), n = HEAVY.dir, T = blastDrive, B = v3.cross(n, T);
        return Array.from({ length: 13 }, (_, i) => {
          const a = r() * Math.PI * 2;
          const flat = v3.add(v3.scale(T, Math.cos(a)), v3.scale(B, Math.sin(a)));
          const d = v3.norm(v3.add(v3.add(v3.scale(n, 0.3 + 0.9 * r()), v3.scale(flat, 0.85)), [0, 0.5 * r(), 0]));
          const sp = 2.4 + 3.4 * r() * r() + 0.7 * r();
          return { o: v3.scale(flat, 0.15 + 0.35 * r()), v: v3.scale(d, sp), drag: 0.3 + 0.45 * r(), t0: 0.02 + 0.12 * r(), life: 0.75 + 0.95 * r(), w: 0.01 + 0.014 * r() * r(), trail: 0.17 + 0.15 * r(), bright: 0.6 + 0.8 * r(), seed: i * 3.1 };
        });
      })();

      const smokeProg = ctx.program(SMOKE, { name: 'shield/smoke' });
      const domeProg = ctx.program(DOME, { name: 'shield/dome' });
      const shardProg = ctx.program(SHARD_FS, { vs: SHARD_VS, name: 'shield/shards' });
      const distProg = ctx.program(DIST, { name: 'shield/distortion' });
      const segs = ctx.segments(2048);
      const arcs = ctx.segments(2048);
      const arcProg = ctx.program(ARC_FS, { vs: ARC_VS, name: 'shield/arcs' });
      const planetProg = ctx.program(PLANET, { name: 'shield/planet' });
      const sparks = ctx.particles({
        count: ctx.pick({ low: 8000, medium: 14000, high: 22000, ultra: 30000 }),
        update: SPARK_UPDATE, look: SPARK_LOOK, shutter: 1 / 90, soft: 0.02, fluid, occlusion: 14,
      });

      const rotate = (p, axis, ang) => {
        const c = Math.cos(ang), s = Math.sin(ang);
        return v3.add(v3.add(v3.scale(p, c), v3.scale(v3.cross(axis, p), s)), v3.scale(axis, v3.dot(axis, p) * (1 - c)));
      };
      const onDome = (p, lift) => {
        const q = v3.sub(p, DC), r = v3.len(q);
        return r < DR + lift ? v3.add(DC, v3.scale(q, (DR + lift) / r)) : p;
      };
      const brokenAt = (id, th) => WOUND.brk[id * 4] <= th && th < WOUND.brk[id * 4 + 1];
      const rimSet = new Set();
      for (let id = 0; id < NC; id++) if (WOUND.brk[id * 4] < 90) { rimSet.add(id); for (const j of LAT.cells[id].nb) rimSet.add(j); }
      const rimCells = [...rimSet], inCell = Math.cos((THETA / LN) * 0.7);
      const overHole = (d, th) => {
        if (!(th > 0 && th < 5)) return false;
        let best = -1, bd = inCell;
        for (const id of rimCells) { const x = v3.dot(LAT.cells[id].c, d); if (x > bd) { bd = x; best = id; } }
        return best >= 0 && brokenAt(best, th);
      };
      const PDT = 1 / 60;
      const flight = (g, vel, tb, radius, maxT) => {
        const steps = Math.ceil(maxT / PDT) + 2;
        const path = new Float32Array(steps * 3);
        let p = g.slice(), v = vel.slice(), rest = 1e3, bounces = 0;
        let outside = v3.dot(v, v3.sub(p, DC)) >= 0;
        for (let i = 0; i < steps; i++) {
          path.set(p, i * 3);
          if (rest < 1e3) continue;
          const u = i * PDT;
          v = v3.scale(v, Math.exp(-0.5 * PDT));
          v[1] -= 1.8 * PDT;
          p = v3.add(p, v3.scale(v, PDT));
          const q = v3.sub(p, DC), r = v3.len(q), h = 0.03 + radius * 0.2;
          if (u > 0.12 && Math.abs(r - DR) < h) {
            const nn = v3.scale(q, 1 / r);
            if (!brokenAt(nearestCell(nn), tb + u)) {
              p = v3.add(DC, v3.scale(nn, DR + (outside ? h : -h)));
              const vn = v3.dot(v, nn);
              if (outside ? vn < 0 : vn > 0) v = v3.add(v3.scale(v3.sub(v, v3.scale(nn, vn)), 0.92), v3.scale(nn, -vn * 0.3));
            } else outside = r >= DR;
          } else if (Math.abs(r - DR) >= h) outside = r >= DR;
          const floor = groundAt(p[0], p[2]) + 0.02;
          if (p[1] < floor) {
            p[1] = floor;
            bounces++;
            v = [v[0] * 0.5, Math.abs(v[1]) * 0.32, v[2] * 0.5];
            if (bounces > 2 || v3.len(v) < 0.35) rest = u;
          }
        }
        return { path, rest };
      };
      const pathPoint = (path, u) => {
        const x = Math.max(0, u) / PDT, n = path.length / 3;
        const k = Math.min(Math.floor(x), n - 1), j = Math.min(k + 1, n - 1), f = Math.min(x - k, 1);
        return [path[k * 3] + (path[j * 3] - path[k * 3]) * f, path[k * 3 + 1] + (path[j * 3 + 1] - path[k * 3 + 1]) * f, path[k * 3 + 2] + (path[j * 3 + 2] - path[k * 3 + 2]) * f];
      };
      const splinters = [];
      {
        const r = FX.rng(977);
        const hitW = v3.add(DC, v3.scale(HEAVY.dir, DR));
        const travel = v3.norm(v3.sub(pathAt(HEAVY, 1), pathAt(HEAVY, 0.99)));
        const scatter = () => [r() - 0.5, r() - 0.5, r() - 0.5];
        const at = (d) => v3.add(DC, v3.scale(d, DR));
        const addPiece = (tris, sides, g, n, tb, tr, fleck, part = [0, 0, 0], core = 0) => {
          const radius = tris.reduce((m, [vs]) => Math.max(m, ...vs.map((q) => v3.len(q))), 0);
          const flat = (d) => v3.sub(d, v3.scale(n, v3.dot(d, n)));
          const away = v3.norm(flat(v3.add(v3.sub(g, hitW), v3.scale(travel, 0.35))));
          const inward = r() < 0.27;
          const boost = r() < 0.17 ? 2.3 : 1;
          let vel = inward ? v3.add(v3.scale(n, -(0.5 + 1.2 * r())), v3.scale(away, 0.1 + 0.7 * r()))
            : v3.add(v3.scale(n, (0.3 + 2.4 * Math.pow(r(), 1.7)) * (1 - 0.55 * core)), v3.scale(away, 0.2 + 1.5 * r()));
          if (core > 0.15) {
            const [e1, e2] = tangents(n), a = r() * 6.2832;
            vel = v3.add(vel, v3.scale(v3.add(v3.scale(e1, Math.cos(a)), v3.scale(e2, Math.sin(a))), core * (1.0 + 1.6 * r())));
          }
          vel = v3.add(v3.scale(v3.add(vel, v3.scale(scatter(), 1.2)), boost * (fleck ? 1.5 : 1)), v3.scale(part, 2.5));
          const { path, rest } = flight(g, vel, tb, radius, fleck ? 1.2 : 4.0);
          const life = fleck ? 0.25 + 0.3 * r() : 0.6 + 1.3 * r();
          const cool = fleck ? 0.15 : 0.8 + r();
          const fadeAir = fleck ? 0.2 : 0.45 + 0.35 * r();
          const lands = rest < life;
          splinters.push({
            tris, sides, g, n, tb, tr, path, rest: lands ? rest : 1e3, fleck, life, cool, fadeAir,
            end: lands ? rest + (fleck ? 0.15 : 0.12 + 0.35 * cool) : life,
            axis: v3.norm(scatter()), spin: (r() < 0.5 ? -1 : 1) * (0.5 + 0.9 * r()) / (radius + 0.04),
            seed: r(), radius,
            home: v3.add(v3.scale(n, 0.22 + 0.4 * r()), v3.scale(scatter(), 0.3)), turn: (r() - 0.5) * 3,
          });
        };
        const cut = (poly, c, m, jag) => {
          const A = [], B = [], X = [];
          for (let i = 0; i < poly.length; i++) {
            const p = poly[i], q = poly[(i + 1) % poly.length];
            const dp = (p[0] - c[0]) * m[0] + (p[1] - c[1]) * m[1], dq = (q[0] - c[0]) * m[0] + (q[1] - c[1]) * m[1];
            (dp >= 0 ? A : B).push(p);
            if ((dp >= 0) !== (dq >= 0)) {
              const k = dp / (dp - dq);
              const x = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
              A.push(x); B.push(x); X.push(x);
            }
          }
          if (X.length !== 2 || A.length < 3 || B.length < 3) return [poly];
          const mid = [(X[0][0] + X[1][0]) / 2 + m[0] * jag, (X[0][1] + X[1][1]) / 2 + m[1] * jag];
          const kink = (P) => {
            const out = [];
            for (let i = 0; i < P.length; i++) {
              out.push(P[i]);
              const q = P[(i + 1) % P.length];
              if ((P[i] === X[0] && q === X[1]) || (P[i] === X[1] && q === X[0])) out.push(mid);
            }
            return out;
          };
          return [kink(A), kink(B)];
        };
        const area = (P) => Math.abs(P.reduce((a, p, i) => { const q = P[(i + 1) % P.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
        const broken = [];
        for (let id = 0; id < NC; id++) if (WOUND.brk[id * 4] < 90) broken.push(id);
        broken.sort((a, b) => WOUND.brk[a * 4 + 2] - WOUND.brk[b * 4 + 2]);
        for (const id of broken) {
          const cell = LAT.cells[id], hub = at(cell.c), n = v3.norm(cell.c);
          const [t1, t2] = tangents(n);
          const poly = cell.corners.map((c) => { const d = v3.sub(at(c), hub); return [v3.dot(d, t1), v3.dot(d, t2)]; });
          const size = poly.reduce((m, q) => Math.max(m, Math.hypot(q[0], q[1])), 0);
          let parts = [poly];
          const core = Math.exp(-sqr(v3.len(v3.sub(hub, hitW)) / 0.85));
          const cuts = core > 0.4 ? (r() < 0.55 ? 3 : 4) : r() < 0.1 ? 1 : r() < 0.45 ? 2 : r() < 0.8 ? 3 : 4;
          for (let k = 0; k < cuts; k++) {
            let big = 0;
            for (let q = 1; q < parts.length; q++) if (area(parts[q]) > area(parts[big])) big = q;
            const P = parts[big];
            const cen = P.reduce((a, q) => [a[0] + q[0] / P.length, a[1] + q[1] / P.length], [0, 0]);
            const a = r() * 6.2832;
            parts.splice(big, 1, ...cut(P, [cen[0] + (r() - 0.5) * size * 0.4, cen[1] + (r() - 0.5) * size * 0.4], [Math.cos(a), Math.sin(a)], (r() - 0.5) * size * 0.35));
          }
          const tb = WOUND.brk[id * 4], tr = WOUND.brk[id * 4 + 1];
          parts.forEach((P, k) => {
            const cen = P.reduce((a, q) => [a[0] + q[0] / P.length, a[1] + q[1] / P.length], [0, 0]);
            const g = v3.add(hub, v3.add(v3.scale(t1, cen[0]), v3.scale(t2, cen[1])));
            const verts3 = P.map((q) => v3.sub(v3.add(hub, v3.add(v3.scale(t1, q[0]), v3.scale(t2, q[1]))), g));
            const tris = [], sides = [];
            for (let q = 0; q < verts3.length; q++) {
              const a = verts3[q], b = verts3[(q + 1) % verts3.length];
              tris.push([[[0, 0, 0], a, b], true]);
              sides.push([a, b]);
            }
            addPiece(tris, sides, g, n, tb + 0.02 * r() + 0.012 * k, tr - 0.08 * r(), false, v3.sub(g, hub), core);
          });
        }
        for (let i = 0; i < 80 && broken.length; i++) {
          const c = broken[Math.floor(r() * broken.length)], cell = LAT.cells[c];
          const k = Math.floor(r() * cell.corners.length);
          const g = v3.lerp(at(cell.corners[k]), at(cell.corners[(k + 1) % cell.corners.length]), r());
          const [t1, t2] = tangents(cell.c);
          const size = 0.014 + 0.038 * r() * r(), a0 = r() * 6.28;
          const vs = [0, 1, 2].map((j) => {
            const b = a0 + j * 2.1 + r() * 0.9, rr = size * (0.5 + r());
            return v3.add(v3.scale(t1, Math.cos(b) * rr), v3.scale(t2, Math.sin(b) * rr));
          });
          addPiece([[vs, true]], [], g, cell.c, WOUND.brk[c * 4] + 0.02 * r(), 99, true);
        }
      }
      const chips = [];
      for (const sh of SHOTS) {
        if (sh.heavy) continue;
        const r = FX.rng(1201 + Math.floor(sh.seed * 100003));
        const [t1, t2] = tangents(sh.dir);
        const count = 2 + Math.floor(r() * 2);
        for (let i = 0; i < count; i++) {
          const a = r() * 6.2832, side = v3.add(v3.scale(t1, Math.cos(a)), v3.scale(t2, Math.sin(a)));
          const size = (0.028 + 0.045 * r()) * (0.6 + 0.5 * sh.s);
          const vs = [0, 1, 2].map((j) => {
            const b = j * 2.1 + r() * 1.2, rr = size * (0.45 + 1.0 * r());
            return v3.add(v3.scale(t1, Math.cos(b) * rr), v3.scale(t2, Math.sin(b) * rr));
          });
          chips.push({
            tris: [[vs, true]], sides: [], n: sh.dir, g: v3.add(sh.hit, v3.add(v3.scale(sh.dir, 0.06), v3.scale(side, 0.08 + 0.16 * r()))),
            vel: v3.add(v3.scale(sh.dir, 0.5 + 1.0 * r()), v3.scale(side, 0.6 + 1.4 * r())),
            axis: v3.norm([r() - 0.5, r() - 0.5, r() - 0.5]), spin: (r() < 0.5 ? -1 : 1) * (8 + 14 * r()),
            t0: sh.t + 0.07 + 0.03 * r(), life: 0.3 + 0.35 * r(), seed: r(), radius: size,
          });
        }
      }
      const holes = [];
      for (let id = 0; id < NC; id++) if (WOUND.brk[id * 4] < 90) holes.push({ corners: LAT.cells[id].corners, tb: WOUND.brk[id * 4], tr: WOUND.brk[id * 4 + 1] });
      const SHARD_STRIDE = 13;
      const vertsOf = (s) => 6 * s.tris.length + 6 * s.sides.length;
      const shardData = new Float32Array((splinters.reduce((a, s) => a + 2 * vertsOf(s), 0) + chips.reduce((a, s) => a + vertsOf(s), 0)) * SHARD_STRIDE);
      const shardVao = gl.createVertexArray();
      const shardVbo = gl.createBuffer();
      gl.bindVertexArray(shardVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, shardVbo);
      gl.bufferData(gl.ARRAY_BUFFER, shardData.byteLength, gl.DYNAMIC_DRAW);
      for (const [loc, size, off] of [[0, 3, 0], [1, 3, 12], [2, 4, 24], [3, 3, 40]]) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, SHARD_STRIDE * 4, off);
      }
      gl.bindVertexArray(null);

      function buildShards(t, eye) {
        const th = t - HEAVY_T;
        const live = [];
        for (const s of chips) {
          const u = t - s.t0;
          if (u <= 0 || u >= s.life) continue;
          const k = (1 - Math.exp(-1.6 * u)) / 1.6, w = u / s.life;
          let p = v3.add(s.g, v3.scale(s.vel, k));
          p[1] = Math.max(p[1] - 0.8 * u * u, groundAt(p[0], p[2]) + 0.02);
          p = onDome(p, 0.03);
          live.push({
            s, p, angle: s.spin * u, size: 1 - 0.6 * FX.smoothstep(0.3, 1, w), alpha: FX.smoothstep(0, 0.02, u) * (1 - 0.6 * w), heat: Math.exp(-u * 10) * 0.8,
            diss: FX.smoothstep(0.55, 1.0, w) * 0.8, smear: v3.add(v3.scale(s.vel, Math.exp(-1.6 * u)), [0, -1.6 * u, 0]), flat: 0,
          });
        }
        for (const s of th < 0 || th > 6.0 ? [] : splinters) {
          const u = th - s.tb;
          if (u > 0 && u < s.end) {
            const p = pathPoint(s.path, u), q = pathPoint(s.path, u + PDT);
            const lands = s.rest < 1e3;
            const stopped = lands ? FX.smoothstep(s.rest - 0.06, s.rest + 0.03, u) : 0;
            const diss = lands ? FX.smoothstep(s.rest + (s.fleck ? 0.0 : 0.04), s.end, u) : FX.smoothstep(s.life - s.fadeAir, s.life, u);
            const size = s.fleck ? 1 - 0.7 * FX.smoothstep(0.3, 1, u / s.end) : 1;
            const air = Math.min(u, s.rest);
            const spent = FX.smoothstep(0.2, 1.0, v3.len(v3.sub(p, DC)) - DR);
            live.push({
              s, p, flat: stopped, angle: s.spin * air * Math.exp(-0.25 * air), size: size * (1 - 0.3 * spent), alpha: FX.smoothstep(0, 0.02, u) * (1 - 0.8 * stopped) * (1 - 0.75 * FX.smoothstep(0.3, 1.2, u)) * (1 - 0.6 * spent) * (1 - FX.smoothstep(0.9, 1.8, u)),
              heat: Math.exp(-u * (s.fleck ? 7 : 2.6)), diss: diss * 0.85, smear: v3.scale(v3.sub(q, p), (1 - stopped) / PDT),
            });
          }
        }
        if (!live.length) return 0;
        for (const e of live) e.d = v3.len(v3.sub(e.p, eye));
        live.sort((a, b) => b.d - a.d);
        let n = 0;
        const cap = shardData.length / SHARD_STRIDE;
        for (const e of live) {
          const s = e.s;
          if (e.alpha <= 0.003 || n + vertsOf(s) > cap) continue;
          const speed = v3.len(e.smear), dir = speed > 0.01 ? v3.scale(e.smear, 1 / speed) : [0, 0, 0];
          const drag = Math.min(speed, 5) * 0.008;
          const alpha = e.alpha * (s.radius + 0.03) / (s.radius + 0.03 + drag * 0.6);
          const thick = rotate(v3.scale(s.n, (s.fleck ? 0.0018 : 0.0026) * e.size), s.axis, e.angle);
          const place = (q) => {
            const w = rotate(v3.scale(q, e.size), s.axis, e.angle);
            const back = v3.dot(w, dir) < 0 ? -drag : 0;
            if (e.flat) w[1] *= 1 - 0.9 * e.flat;
            return v3.add(e.p, v3.add(w, v3.scale(dir, back)));
          };
          const push = (p, a, b, c, side, q) => {
            shardData.set([p[0], p[1], p[2], a, b, c, alpha, e.heat, e.diss, side, q[0] + s.seed * 13, q[1] + s.seed * 7, q[2]], n * SHARD_STRIDE);
            n++;
          };
          for (const [vs, outline] of s.tris) {
            const [h, a, b] = vs.map(place);
            const k = outline ? 0 : 1;
            for (const sgn of [-1, 1]) {
              const off = v3.scale(thick, sgn);
              push(v3.add(h, off), 1, 1, 1, 0, vs[0]);
              push(v3.add(a, off), k, 1, 1, 0, vs[1]);
              push(v3.add(b, off), k, 1, 1, 0, vs[2]);
            }
          }
          for (const [a, b] of s.sides) {
            const pa = place(a), pb = place(b);
            const fa = v3.add(pa, thick), fb = v3.add(pb, thick), ra = v3.sub(pa, thick), rb = v3.sub(pb, thick);
            for (const [p, q] of [[fa, a], [fb, b], [rb, b], [fa, a], [rb, b], [ra, a]]) push(p, 1, 1, 1, 1, q);
          }
        }
        return n;
      }
      const chunkGeo = FX.geom.rock(5, 2, 0.22);
      const CHUNKS = 460;
      const chunkMesh = ctx.mesh(chunkGeo, { attribs: [4, 4, 4, 4], max: CHUNKS });
      const chunkProg = ctx.program(withWorld(MESH_FS), { vs: CHUNK_VS, name: 'shield/chunks' });
      const chunkShadow = ctx.program(SHADOW_FS, { vs: CHUNK_VS, name: 'shield/chunk-shadow' });
      const debris = [], landings = [];
      const ROCK_G = 1.8;
      const fling = (rnd, o) => {
        const dt = 1 / 60;
        const steps = Math.ceil((o.stay ? 5.5 : o.life) * 60) + 2;
        const path = new Float32Array(steps * 3);
        let p = o.from.slice(), v = o.vel.slice(), rest = 1e3, touch = 1e3, hits = 0;
        for (let i = 0; i < steps; i++) {
          path.set(p, i * 3);
          if (rest < 1e3) continue;
          v = v3.scale(v, Math.exp(-0.3 * dt));
          v[1] -= ROCK_G * dt;
          p = v3.add(p, v3.scale(v, dt));
          if (o.skip) {
            const q = v3.sub(p, DC), r = v3.len(q);
            if (r < DR + o.size) {
              if (touch > 999) touch = i * dt;
              const nn = v3.scale(q, 1 / r);
              p = v3.add(DC, v3.scale(nn, DR + o.size));
              const vn = v3.dot(v, nn);
              if (vn < 0) v = v3.add(v3.scale(v3.sub(v, v3.scale(nn, vn)), 0.93), v3.scale(nn, -vn * 0.55));
            }
          }
          const floor = groundAt(p[0], p[2]) + o.size * 0.45;
          if (p[1] < floor) {
            p = [p[0], floor, p[2]];
            const speed = v3.len(v);
            if (speed > 0.7 && hits < 2) { landings.push({ t: o.t0 + i * dt, pos: p.slice(), str: Math.min(speed / 3, 1) * Math.min(o.size / 0.07, 1.2) }); hits++; }
            v = [v[0] * 0.5, Math.abs(v[1]) * 0.28, v[2] * 0.5];
            if (v3.len(v) < 0.4) rest = i * dt;
          }
        }
        debris.push({ t0: o.t0, life: o.life, size: o.size, heat: o.heat, cool: o.cool ?? 1.2, stay: !!o.stay, skip: !!o.skip, crumble: !!o.crumble, dust: o.dust ?? 1, path, rest, touch, axis: v3.norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]), spin: 4 + 12 * rnd(), phase: rnd() * 6, seed: (debris.length * 0.618034 + 0.13) % 1, trail: !!o.trail });
      };
      const debrisAt = (d, u) => {
        const x = Math.max(0, u) * 60, P = d.path, n = P.length / 3 - 1;
        const i = Math.min(Math.floor(x), n), f = Math.min(x - i, 1);
        const j = Math.min(i + 1, n);
        return [P[i * 3] + (P[j * 3] - P[i * 3]) * f, P[i * 3 + 1] + (P[j * 3 + 1] - P[i * 3 + 1]) * f, P[i * 3 + 2] + (P[j * 3 + 2] - P[i * 3 + 2]) * f];
      };
      for (const s of SHOTS) {
        if (s.t < -1.5 || s.t > 12.5) continue;
        const r = FX.rng((s.heavy ? 359 : 331) + Math.floor(s.seed * 100003));
        const T = driveOf(s), B = v3.cross(s.dir, T);
        const count = s.heavy ? 11 : 3;
        for (let i = 0; i < count; i++) {
          const a = s.heavy && i > 7 ? r() * 6.2832 : (r() - 0.5) * (s.heavy ? 2.4 : 1.7);
          const tang = v3.add(v3.scale(T, Math.cos(a)), v3.scale(B, Math.sin(a)));
          const size = s.heavy ? 0.022 + 0.042 * r() * r() : 0.008 + 0.014 * r() * s.s;
          fling(r, {
            t0: s.t + (s.heavy ? 0.08 : 0.075) + 0.05 * r(), from: v3.add(s.hit, v3.scale(s.dir, 0.12)),
            vel: v3.add(v3.scale(tang, 0.6 + (s.heavy ? 2.8 : 1.8) * r()), v3.scale(s.dir, 0.3 + (s.heavy ? 1.8 : 1.0) * r())),
            life: (s.heavy ? 0.5 : 0.42) + (s.heavy ? 0.24 : 0.3) * r(), size, heat: (s.heavy ? 0.8 : 0.75) + 0.7 * ((i * 0.618) % 1), cool: (s.heavy ? 6.5 : 1.4) + 1.4 * ((i * 0.381) % 1), skip: true, trail: s.heavy && i < 5, dust: 0.6,
          });
        }
      }
      for (const F of FANS) {
        const r = FX.rng(577 + Math.floor(F.seed * 9973));
        for (let i = 0; i < 30; i++) {
          const side = (r() - 0.5) * F.width * 2.6;
          const up = 0.3 + 1.7 * Math.pow(r(), 1.5) * F.strength;
          fling(r, {
            t0: HEAVY_T + F.delay + 0.04 * r(),
            from: [F.x - F.dz * side * 0.2, groundAt(F.x, F.z) + 0.04, F.z + F.dx * side * 0.2],
            vel: [F.dx * (0.3 + 1.9 * r()) * F.reach * 0.7 - F.dz * side, up, F.dz * (0.3 + 1.9 * r()) * F.reach * 0.7 + F.dx * side],
            life: 1.4 + 0.9 * r(), size: 0.008 + 0.014 * r() + 0.055 * Math.pow(r(), 5), heat: 0, stay: true, crumble: true, dust: 0.7,
          });
        }
      }
      for (const s of MISSES) {
        const r = FX.rng(733 + Math.floor(s.t * 100));
        for (let i = 0; i < 40; i++) {
          const a = r() * 6.2832, out = 0.3 + 2.4 * r() * r(), up = 0.55 + 1.75 * Math.pow(r(), 1.3);
          const size = (0.015 + 0.12 * Math.pow(r(), 3)) * s.s;
          fling(r, {
            t0: s.t + 0.02 * r(), from: [s.hit[0] + Math.cos(a) * 0.15, s.hit[1] + 0.12, s.hit[2] + Math.sin(a) * 0.15],
            vel: [Math.cos(a) * out, up * s.s, Math.sin(a) * out],
            life: 2.6 + 0.6 * r(), size, heat: r() < 0.18 ? 1 : 0, cool: 1.6, stay: true,
          });
        }
      }
      {
        const r = FX.rng(811);
        for (let i = 0; i < 5; i++) {
          const v = v3.add(v3.scale(RICO.vEnd, 0.55 + 0.5 * r()), [1.1 * (r() - 0.5), 0.9 * (r() - 0.4), 1.1 * (r() - 0.5)]);
          fling(r, { t0: RICO.t + 0.02 * r(), from: v3.add(RICO.hit, v3.scale(v, 0.02)), vel: v, life: 0.26 + 0.2 * r(), size: 0.008 + 0.012 * r() * r(), heat: 1.1 - 0.12 * i, cool: 1.2, trail: i < 3, dust: 0 });
        }
      }
      {
        const r = FX.rng(2939), P0 = v3.add(HEAVY.hit, v3.scale(HEAVY.dir, 0.12));
        for (const s of TRACERS) {
          let prev = null;
          for (let w = 0.02; w < Math.min(s.life, 0.9); w += 0.01) {
            const e = Math.exp(-s.drag * w), k = (1 - e) / s.drag;
            const q = [P0[0] + s.o[0] + s.v[0] * k, P0[1] + s.o[1] + s.v[1] * k - TRACER_G * (w - k) / s.drag, P0[2] + s.o[2] + s.v[2] * k];
            const gy = groundAt(q[0], q[2]);
            if (q[1] < gy + 0.015 && Math.hypot(q[0], q[2]) > RC + 0.05) {
              if (prev && v3.len(v3.sub(q, prev)) / 0.01 > 1.2) {
                const str = Math.min(1, 0.45 + s.w * 40);
                for (let j = 0; j < 2; j++) landings.push({ t: HEAVY_T + s.t0 + w + 0.012 * j, pos: [q[0] + (r() - 0.5) * 0.12, gy + 0.02 + 0.03 * j, q[2] + (r() - 0.5) * 0.12], str });
              }
              break;
            }
            prev = q;
          }
        }
        for (let i = 0; i < 22; i++) {
          const a = BLAST_AZ + (r() - 0.5) * 1.15, rr = RC + 0.2 + 1.9 * Math.pow(r(), 0.8);
          const x = Math.sin(a) * rr, z = Math.cos(a) * rr;
          const d = v3.len(v3.sub([x, 0, z], HEAVY.hit));
          landings.push({ t: HEAVY_T + 0.015 + d * 0.028 + 0.05 * r(), pos: [x, groundAt(x, z) + 0.02, z], str: 0.35 + 0.65 * r() * r() });
        }
      }
      landings.sort((a, b) => a.t - b.t);
      landings.forEach((l, i) => { l.block = i % DUST_BLOCKS; });

      function buildChunks(t, flying) {
        const D = chunkMesh.data;
        let n = 0;
        const put = (p, size, axis, ang, smear, heat, seed) => {
          if (n >= CHUNKS || size <= 0.002) return;
          const h = Math.sin(ang / 2);
          D.set([p[0], p[1], p[2], size, axis[0] * h, axis[1] * h, axis[2] * h, Math.cos(ang / 2), smear[0], smear[1], smear[2], heat, seed, 0, 0, 0], n++ * 16);
        };
        for (const d of debris) {
          const u = d.stay ? sinceWrapped(t, d.t0) : t - d.t0;
          if (u < 0 || (!d.stay && u > d.life)) continue;
          let size = d.size;
          if (d.skip) size *= (1 - FX.smoothstep(d.touch + 0.25, d.touch + 0.6, u)) * (1 - FX.smoothstep(0.75 * d.life, d.life, u));
          if (d.skip && d.t0 > HEAVY_T && d.t0 < HEAVY_T + 0.2) size *= 0.55;
          if (d.crumble) size *= 1 - FX.smoothstep(Math.min(d.rest, d.life) + 0.1, Math.min(d.rest, d.life) + 0.7, u);
          const p = debrisAt(d, u);
          const smear = u < d.rest ? v3.scale(v3.sub(debrisAt(d, u + 1 / 60), p), 60 / 90) : [0, 0, 0];
          put(p, d.crumble ? size * 0.72 : size, d.axis, d.phase + d.spin * Math.min(u, d.rest), smear, d.crumble ? -1 : d.heat * Math.exp(-u * d.cool), d.seed);
        }
        return n;
      }

      const dust = ctx.particles({
        count: DUST_TAILS + DUST_PUFF * DUST_BLOCKS, update: DUST_UPDATE, look: DUST_LOOK, blend: 'alpha', shutter: 1 / 90, soft: 0.12, fluid, occlusion: 3,
      });
      const uDust = new Float32Array(24 * 4), uDustV = new Float32Array(24 * 4), uPuffP = new Float32Array(12 * 4), uPuffB = new Float32Array(12 * 4);
      function dustUniforms(t, dt) {
        uDust.fill(0); uDustV.fill(0); uPuffP.fill(0); uPuffB.fill(0);
        const movers = [];
        for (const d of debris) {
          const u = d.stay ? sinceWrapped(t, d.t0) : t - d.t0;
          if (u < 0 || u > 2.6 || u >= d.rest || (!d.stay && u > Math.min(d.life, d.touch + 0.4))) continue;
          const p = debrisAt(d, u), v = v3.scale(v3.sub(debrisAt(d, u + 1 / 60), p), 60);
          const sp = v3.len(v);
          if (sp < 0.6) continue;
          if (d.skip && d.t0 > HEAVY_T && d.t0 < HEAVY_T + 0.1 && v3.dot(v3.norm(v), v3.norm(v3.sub(p, [1.0, 2.6, 13.6]))) < -0.65) continue;
          movers.push({ p, v, k: Math.min(1.4, sp / 2.2) * Math.min(1.3, d.size / 0.045) * d.dust * (1 - u / 2.6) * FX.smoothstep(0.08, 0.3, u)
            * (1 - FX.smoothstep(0.7, 0.92, Math.abs(v3.dot(v3.norm(v), v3.norm(v3.sub(p, [1.0, 2.6, 13.6])))))), smoky: d.heat * Math.exp(-u * d.cool) > 0.25 ? 0.8 : 0 });
        }
        movers.sort((a, b) => b.k - a.k);
        const nd = Math.min(movers.length, 24);
        for (let i = 0; i < nd; i++) {
          const m = movers[i];
          uDust.set([...m.p, m.k], i * 4);
          uDustV.set([...m.v, m.smoky], i * 4);
        }
        let np = 0;
        for (const l of landings) {
          if (np >= 12 || sinceWrapped(t, l.t) >= dt * 1.01) continue;
          uPuffP.set([...l.pos, l.str], np * 4);
          uPuffB.set([l.block, 0, 0, 0], np * 4);
          np++;
        }
        return { uDust, uDustV, uNDT: nd, uPuff: uPuffP, uPuffB, uNDP: np };
      }
      const arcPlan = [];
      {
        const r = FX.rng(4021);
        const order = holes.slice().sort((a, b) => a.tr - b.tr);
        for (let j = 0; j < 4 && order.length; j++) {
          const end = 3.2 + 0.1 * j + 0.03 * r();
          for (let th = 0.92 + 0.13 * j; th < end;) {
            const open = order.filter((c) => c.tb < th && c.tr > th + 0.05);
            const c = open.length ? open[Math.floor(r() * Math.min(open.length, 14))] : order[order.length - 1 - (j % order.length)];
            const hold = 0.24 + 0.26 * r();
            arcPlan.push({ j, t0: th, t1: Math.min(th + hold, end), c, k: Math.floor(r() * c.corners.length), seed: 3 + Math.floor(r() * 97), end });
            th += hold;
          }
        }
      }
      const arcsAt = (th) => {
        const out = [];
        for (const a of arcPlan) {
          if (th < a.t0 || th >= a.t1) continue;
          let k = FX.smoothstep(0, 0.05, th - a.t0) * (a.t1 >= a.end ? 1 - FX.smoothstep(a.end - 0.1, a.end, th) : 1);
          if (th > a.c.tr) k *= Math.exp(-(th - a.c.tr) / 0.08);
          k *= FX.smoothstep(0.9, 1.3, th);
          if (k < 0.02) continue;
          const rs = Math.floor((th + 0.019 * a.j) / 0.072), R = FX.rng(8803 + rs * 37 + a.seed * 11);
          const kd = k * (0.45 + 0.9 * R());
          out.push({ end: v3.add(DC, v3.scale(a.c.corners[a.k], DR)), k: k * 0.9, kd, seed: a.seed + 1 + Math.floor(R() * 89), j: a.j });
        }
        return out;
      };

      const EYE0 = [0, 2.6, 12.7];
      const facing = (s) => (s.ground ? 0 : FX.smoothstep(0.1, 0.55, v3.dot(s.dir, v3.norm(v3.sub(EYE0, s.hit)))));
      const onShell = (n, off, lift) => v3.add(DC, v3.scale(v3.norm(v3.add(n, v3.scale(off, 1 / DR))), DR + lift));
      function airLobes(s, tau, out) {
        const n = s.dir, T = driveOf(s), B = v3.cross(n, T);
        const r = FX.rng(4409 + Math.floor(s.seed * 100003));
        const cf = facing(s);
        const size = 0.5 * s.s * (n[2] < -0.2 ? 0.75 : 1.0);
        const E = 1 - Math.exp(-tau * 10);
        const flat = 1.5 + 2.6 * cf;
        const fade = FX.smoothstep(0, 0.02, tau) * Math.exp(-tau * (0.95 + 0.9 * cf)) * (1 - FX.smoothstep(1.7, 2.7, tau));
        const heat = Math.exp(-tau * 10) * 1.3;
        const down = v3.norm(v3.add([0, -1, 1e-3], v3.scale(n, n[1])));
        const creep = 0.2 * size * Math.max(tau - 0.12, 0) * (1 + 0.25 * tau);
        const lob = (p, rad, dens, h, sq_, soot) => {
          const q = v3.sub(v3.add(p, v3.scale(down, creep)), DC), h0 = v3.len(v3.sub(p, DC));
          const c = v3.add(DC, v3.scale(v3.norm(q), h0));
          out.push([c[0] + 0.14 * tau, c[1] + 0.02 * tau, c[2] + 0.04 * tau, rad, dens * 1.2, h, sq_, soot]);
        };
        lob(onShell(n, v3.scale(T, 0.12 * size * E), 0.04 + size * 0.2 * (1 - cf) * E), size * (0.36 + 0.34 * E + 0.22 * Math.sqrt(tau)), fade * (1 + cf * (0.25 - 0.55 * FX.smoothstep(0.08, 0.45, tau))), heat, flat, 0.12);
        const a0 = (r() - 0.5) * 0.7;
        const angs = [a0, a0 + 1.4 + 0.9 * r(), a0 - 1.3 - 0.9 * r(), a0 + 3.1 + (r() - 0.5) * 0.8];
        const jets = angs.map((a) => ({ a, reach: 0.8 + 1.5 * r(), thick: 0.2 + 0.12 * r(), lift: r() }));
        jets.forEach((jet, j) => {
          const last = j === 3 ? 1 - FX.smoothstep(0.8, 1.2, tau) : 1;
          const dir = v3.add(v3.scale(T, Math.cos(jet.a)), v3.scale(B, Math.sin(jet.a)));
          const reach = size * jet.reach * (j === 0 ? 1.5 : 1) * (1 + 0.8 * cf) * E * (1 + 0.25 * tau);
          const thick = size * jet.thick * (0.55 + 0.45 * E + 0.25 * Math.sqrt(tau));
          for (let k = 0; k < 2; k++) {
            const f = k ? 1.0 : 0.52;
            lob(onShell(n, v3.scale(dir, reach * f), 0.05 + 0.06 * f + size * 0.2 * f * (1 - cf) * jet.lift), thick * (k ? 0.75 : 1.15) * Math.sqrt(last), fade * (k ? 0.65 : 0.9) * last, heat * (k ? 0.5 : 0.8), flat, 0.1);
          }
        });
        const rise = (0.09 + 0.1 * tau) * (1 - 0.5 * cf);
        lob(v3.add(s.hit, v3.add(v3.scale(n, rise), [0, 0.07 * tau * (1 - 0.6 * cf), 0])), size * (0.28 + 0.24 * tau) * FX.smoothstep(0, 0.2, tau), fade * 0.5 * FX.smoothstep(0.06, 0.4, tau) * (1 - FX.smoothstep(1.2, 2.0, tau)), 0, 0.3 * flat, 0.05);
      }
      function groundLobes(s, tau, out) {
        const r = FX.rng(9001 + Math.floor(s.t * 977));
        const big = !s.ricochet;
        const size = 1.55 * s.s;
        const X = s.hit;
        const R = size * (0.26 + 0.95 * (1 - Math.exp(-tau * 7)) + 0.15 * tau);
        const thin = Math.exp(-tau * 0.34) * (1 - 0.45 * FX.smoothstep(2.0, 4.0, tau)) * (1 - FX.smoothstep(big ? 2.5 : 1.8, big ? 4.6 : 3.0, tau)) * FX.smoothstep(0, 0.04, tau)
          * (s.brief ? 1 - FX.smoothstep(s.brief[0], s.brief[1], tau) : 1);
        const H = size * (1.75 * (1 - Math.exp(-tau * 6)) + 0.36 * tau) * (s.tall || 1);
        const wx = -0.24 * tau, wz = -0.07 * tau;
        const lob = (x, y, z, rad, dens, heat, sq_, soot) => out.push([x, y, z, rad, dens, heat, sq_, soot]);
        (big ? [0.1, 0.32, 0.55, 0.8, 1.02] : [0.2, 0.6, 0.95]).forEach((f0, k) => {
          const f = f0 * (0.8 + 0.4 * r()), ox = (r() - 0.5) * R * (0.7 + 0.8 * f0), oz = (r() - 0.5) * R * (0.7 + 0.8 * f0), rr = r();
          const sh = Math.pow(f, 1.6) * size;
          lob(X[0] + ox + wx * sh * 2.4 - 0.42 * f * f * size, X[1] + 0.08 + H * f, X[2] + oz + wz * sh, R * (0.36 - 0.1 * f + 0.13 * rr), thin * (1.22 - 0.74 * f), k === 0 ? Math.exp(-tau * 7) * 1.1 : 0, 0, k === 0 ? 0.75 * Math.exp(-tau * 0.6) : 0.1);
        });
        if (s.neck) {
          const a = out[2], b = out[3];
          lob((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, (a[3] + b[3]) / 2 * 0.75, (a[4] + b[4]) / 2 * 0.4, 0, 0, 0.1);
        }
        if (big) {
          lob(X[0] + wx * 0.3, X[1] + 0.04, X[2] + wz * 0.3, R * (0.82 + 0.12 * Math.min(tau, 3)), thin * 1.35, 0, 2.8, 0.3);
          for (const sx of [-1, 1]) lob(X[0] + sx * R * (0.55 + 0.22 * Math.min(tau, 3)) + wx * 0.5, X[1] + 0.03, X[2] + sx * 0.3 * R, R * 0.42, thin * 0.95, 0, 2.2, 0.15);
        }
        let a = r() * 6.2832;
        const ns = big ? 4 : 2;
        for (let j = 0; j < ns; j++) {
          a += (6.2832 / ns) * (0.5 + r());
          const k1 = r(), k2 = r();
          const reach = size * (0.45 + 1.6 * k1 * k1) * (1 - Math.exp(-tau * 3)) + 0.14 * tau;
          lob(X[0] + Math.cos(a) * reach + wx * 0.4, X[1] + 0.05 + 0.1 * size * (1 - Math.exp(-tau * 2)), X[2] + Math.sin(a) * reach + wz * 0.4, R * (0.3 + 0.24 * k2), thin * 0.85, 0, 1.9, 0.05);
        }
        const fling = s.fling || [0.85, 1.3];
        const spent = 1 - FX.smoothstep(fling[0], fling[1], tau);
        for (let j = 0; j < (big ? 2 : 0); j++) {
          const az = r() * 6.2832, el = 0.55 + 0.45 * r(), v = size * (2.6 + 1.8 * r());
          const d0 = v * (1 - Math.exp(-2.2 * tau)) / 2.2;
          for (const f of [0.55, 1.0]) {
            const d = d0 * f;
            lob(X[0] + Math.cos(az) * Math.cos(el) * d, Math.max(X[1] + 0.1 + Math.sin(el) * d - 0.6 * tau * tau * f, X[1] + 0.05), X[2] + Math.sin(az) * Math.cos(el) * d, R * (0.17 - 0.06 * (f - 0.55)) * (1 + 0.5 * tau) * Math.sqrt(spent), thin * Math.exp(-tau * 1.4) * 1.2 * spent, 0, 0, 0.1);
          }
        }
      }
      function columnLobes(c, tau, out) {
        const root = c.hit, r = FX.rng(2207);
        const H = 0.4 + 1.55 * (1 - Math.exp(-tau * 1.15)) + 0.16 * tau;
        const drift = 0.45 * tau + 0.09 * tau * tau;
        const fade = FX.smoothstep(0, 0.45, tau) / (1 + 0.22 * Math.max(tau - 1.2, 0));
        const N = 10;
        for (let i = 0; i < N; i++) {
          const f = i / (N - 1), jx = r() - 0.5, jy = r() - 0.5, jz = r() - 0.5, jr = r();
          const wob = 0.16 * Math.sin(f * 7.3 - tau * 1.3 + i * 1.7) * f;
          const side = Math.sin(i * 2.3 + 0.7) * 0.2 * f * f;
          const x = root[0] - (1.35 * drift + 0.5) * Math.pow(f, 1.7) + jx * 0.5 * (0.2 + f) + wob + 0.6 * side;
          const y = root[1] + H * Math.pow(f, 0.72) * (1.0 - 0.12 * f * f) + jy * 0.3 * f + side;
          const z = root[2] - 0.25 * drift * f * f + jz * 0.34 * (0.25 + f);
          const rad = (0.17 + 0.2 * f + 0.06 * tau * (0.35 + f)) * (0.62 + 0.76 * jr);
          const gone = 1 - FX.smoothstep(1.05 + 0.75 * (1 - f), 1.75 + 0.8 * (1 - f), tau);
          out.push([x, y, z, rad, fade * gone * (1.15 - 0.7 * f), i < 2 ? 0.55 * Math.exp(-tau * 3) : 0, 0.12, 0.24 - 0.13 * f]);
        }
      }
      const COLUMN = { column: true, ground: false, dir: [0, 1, 0], hit: v3.add(HEAVY.hit, v3.scale(HEAVY.dir, 0.12)), grain: 0 };
      function wispLobes(w, tau, out) {
        const [x, z, sz] = w.wisp, y = w.hit[1];
        const fade = FX.smoothstep(0.1, 0.8, tau) * (1 - FX.smoothstep(2.0, 3.05, tau));
        for (let k = 0; k < 3; k++) {
          const h = ((k + 0.45) / 3) * Math.min(0.2 + tau * 0.5, 1.4);
          const lean = h * h * (0.25 + 0.12 * tau);
          out.push([x - lean + 0.035 * Math.sin(tau * 2.3 + k * 2.1 + x), y + 0.05 + h, z - 0.3 * lean, sz * (0.22 + 0.26 * h + 0.03 * tau), fade * (0.36 - 0.2 * k / 3), 0, 0, 0.55]);
        }
      }
      const WISPS = AFTER.map(([x, z, sz], i) => ({ ground: true, wisp: [x, z, sz], hit: [x, groundAt(x, z), z], delay: 0.18 + 0.11 * i, grain: 2 + i }));
      const LUMPS = (() => {
        const r = FX.rng(8191), out = [];
        AFTER.forEach(([x, z, sz], i) => {
          for (let k = 0; k < 3; k++) {
            const px = x + (r() - 0.5) * sz * 2.0, pz = z + (r() - 0.5) * sz * 2.0, a = r() * 6.28, len = 0.03 + 0.07 * r() * sz * 2;
            const y = groundAt(px, pz) + 0.015;
            out.push({ a: [px, y, pz], b: [px + Math.cos(a) * len, y + 0.01 * r(), pz + Math.sin(a) * len], r: (0.012 + 0.02 * r()) * (0.6 + sz), delay: 0.18 + 0.1 * i + 0.1 * r(), cool: 0.4 + 0.6 * r(), rate: 5 + 7 * r(), ph: r() * 6 });
          }
        });
        return out;
      })();
      const cloudH = new Float32Array(NBURST * 4), cloudS = new Float32Array(NBURST * 4), cloudN = new Float32Array(NBURST * 4);
      const cloudG = new Float32Array(NBURST);
      const lobeP = new Float32Array(NLOBE * 4), lobeM = new Float32Array(NLOBE * 4);
      function buildClouds(t) {
        cloudH.fill(0); cloudS.fill(0); cloudN.fill(0); cloudG.fill(0); lobeP.fill(0); lobeM.fill(0);
        const list = [];
        for (const s of ALL) {
          if (s.heavy || s.air) continue;
          const tau = s.ground ? sinceWrapped(t, s.t) : t - s.t;
          if (tau < 0 || tau > (s.brief ? s.brief[1] : s.ground ? 4.6 : 3.0)) continue;
          list.push([tau, s]);
        }
        list.sort((a, b) => a[0] - b[0]);
        
        for (const w of WISPS.slice(0, 3)) { const tau = t - HEAVY_T - w.delay; if (tau > 0.1 && tau < 3.05) list.push([tau, w]); }

        let nb = 0, nl = 0;
        for (const [tau, s] of list) {
          if (nb >= NBURST) break;
          const L = [];
          (s.wisp ? wispLobes : s.column ? columnLobes : s.ground ? groundLobes : airLobes)(s, tau, L);
          if (!L.length || nl + L.length > NLOBE) continue;
          let cx = 0, cy = 0, cz = 0, rad = 0;
          for (const l of L) { cx += l[0]; cy += l[1]; cz += l[2]; }
          cx /= L.length; cy /= L.length; cz /= L.length;
          L.forEach((l, i) => {
            lobeP.set([l[0], l[1], l[2], Math.max(l[3], 1e-4)], (nl + i) * 4);
            lobeM.set([l[4], l[5], l[6], l[7]], (nl + i) * 4);
            rad = Math.max(rad, Math.hypot(l[0] - cx, l[1] - cy, l[2] - cz) + l[3] * 2.1);
          });
          const ground = !!s.ground;
          cloudH.set([nl, L.length, s.column ? 0.3 : ground ? 1 : 0, tau], nb * 4);
          cloudS.set([cx, cy, cz, rad], nb * 4);
          cloudG[nb] = s.grain;
          const axis = ground ? [0, 1, 0] : s.dir;
          cloudN.set([axis[0], axis[1], axis[2], ground ? s.hit[1] : 0], nb * 4);
          nb++; nl += L.length;
        }
        return nb;
      }

      const impA = new Float32Array(10 * 4), impB = new Float32Array(10 * 4), impT = new Float32Array(10 * 3);
      const tA = new Float32Array(NTRAIL * 4), tB = new Float32Array(NTRAIL * 4), tC = new Float32Array(NTRAIL * 4);
      const NLAMP = 28;
      groundU.uLP = new Float32Array(NLAMP * 4);
      groundU.uLC = new Float32Array(NLAMP * 3);
      const lp = groundU.uLP, lc = groundU.uLC;
      const fA = new Float32Array(6 * 4), fB = new Float32Array(6 * 4), fC = new Float32Array(6 * 4);
      const ringF = groundU.uRingF, scorch = groundU.uScorch, scorchD = groundU.uScorchD;
      const heat = new Float32Array(8 * 4), heatK = new Float32Array(8 * 4);
      const surgeAt = (th) => (th > 0.9 && th < 3.7 ? FX.smoothstep(0.9, 1.4, th) * (1 - FX.smoothstep(3.3, 3.65, th)) : 0);
      const powerAt = (th) => (th < 0 ? 1 : 1 - 0.55 * FX.smoothstep(0.03, 0.09, th) * Math.exp(-Math.max(th - 0.55, 0) * 4));
      const spoolAt = (th) => FX.smoothstep(0.4, 0.95, th) * (1 - FX.smoothstep(1.2, 1.6, th));

      function frameState(t) {
        const S = {};
        const imps = SHOTS.filter((s) => t >= s.t && t - s.t < 4.5).sort((a, b) => (b.heavy ? 1 : 0) - (a.heavy ? 1 : 0) || b.t - a.t).slice(0, 10);
        impA.fill(0); impB.fill(0); impT.fill(0);
        imps.forEach((s, i) => {
          impT.set(driveOf(s), i * 3);
          impA.set([...s.dir, s.t], i * 4);
          impB.set([s.s, s.heavy ? 1 : 0, s.seed, SHOTS.indexOf(s)], i * 4);
        });
        S.nImp = imps.length;

        const trails = ALL.filter((s) => t > s.t0 && t < s.t + 2.3)
          .sort((a, b) => b.t - a.t).slice(0, NTRAIL);
        tA.fill(0); tB.fill(0); tC.fill(0);
        trails.forEach((s, i) => {
          tA.set([...s.from, s.t0], i * 4);
          tB.set([...s.hit, s.t], i * 4);
          tC.set([s.arc, s.width, s.seed, s.heavy ? 1 : s.ricochet ? -1 : 0], i * 4);
        });
        S.nTrail = trails.length;

        S.nBurst = buildClouds(t);

        fA.fill(0); fB.fill(0); fC.fill(0);
        groundU.uFanS.fill(0);
        let nfan = 0;
        for (const F of FANS) {
          const age = t - HEAVY_T - F.delay;
          if (age <= 0 || age > 2.85) continue;
          fA.set([F.x, groundAt(F.x, F.z) - 0.02, F.z, age], nfan * 4);
          {
            const reach = F.reach * (1 - Math.exp(-age * 5.5)) + 0.18 * age;
            const den = F.strength * FX.smoothstep(0, 0.3, age) * Math.exp(-age * 0.6) * (1 - FX.smoothstep(1.35, 2.55, age));
            const lift = F.height * 1.2 + 0.1;
            groundU.uFanS.set([F.x + F.dx * reach * 0.55 - 0.22 * age + 0.91 * lift * 3.0, F.z + F.dz * reach * 0.55 - 0.07 * age + 0.4 * lift * 3.0, 0.25 + reach * 0.35, den], nfan * 4);
          }
          fB.set([F.dx, F.dz, F.reach, F.width], nfan * 4);
          fC.set([F.height, F.seed, F.strength, 0], nfan * 4);
          nfan++;
        }
        S.nFan = nfan;

        lp.fill(0); lc.fill(0);
        let nl = 0;
        const lamp = (p, r, c) => {
          if (nl >= NLAMP) return;
          lp.set([p[0], p[1], p[2], r], nl * 4);
          lc.set(c, nl * 3);
          nl++;
        };
        const big = [];
        const light = (p, r, c, shadow, air) => big.push({ pos: p, radius: r, color: c, shadow: !!shadow, air });
        const th = t - HEAVY_T;
        const surge = surgeAt(th);
        const pw = powerAt(th), spool = spoolAt(th);
        S.power = pw; S.spool = spool;
        const orbK = 0.55 * pw + 3.2 * surge + 5.0 * FX.pulse(t, HEAVY_T + SEAL_T, 0.05, 0.3) + 1.5 * spool;
        light(ORB, 0.2, [0.12 * orbK, 0.55 * orbK, 1.0 * orbK]);
        const dim = (c, k = pw) => c.map((x) => x * k);
        for (const [p, yaw] of WALL_LAMPS) lamp([p[0] + Math.sin(yaw) * 0.1, p[1] - 0.06, p[2] + Math.cos(yaw) * 0.1], 0.1, dim([0.06, 0.035, 0.0144]));
        lamp([-1.55, 0.45, 0.85], 0.2, dim([0.048, 0.025, 0.0078]));
        lamp([1.45, 0.4, -0.15], 0.2, dim([0.048, 0.025, 0.0078]));
        lamp([1.35, 0.13, 1.55], 0.25, dim([0.021, 0.048, 0.066]));
        for (const [x, z] of MARKERS) lamp([x, groundAt(x, z) + 0.09, z], 0.16, dim([0.04, 0.02, 0.005], 0.5 + 0.5 * pw));
        const arcs = arcsAt(th);
        for (const a of arcs) {
          const k = (surge / Math.max(arcs.length, 1)) * Math.min(a.k * 1.6, 1);
          lamp(v3.lerp(ORB, a.end, 0.62), 0.41, [2.7 * k, 8.4 * k, 16.5 * k]);
        }
        for (const a of arcs) {
          const k = (surge / Math.max(arcs.length, 1)) * Math.min(a.k * 1.6, 1);
          lamp(v3.add(a.end, v3.scale(v3.norm(v3.sub(a.end, DC)), -0.4)), 0.29, [2.6 * k, 8.0 * k, 16.5 * k]);
        }
        for (const a of arcs) {
          const k = (surge / Math.max(arcs.length, 1)) * Math.min(a.k * 1.6, 1) * (0.7 + 0.3 * FX.noise1(th * 29.0 + a.seed * 2.0, 27));
          const ab = v3.sub(a.end, ORB), u = FX.sat(v3.dot(v3.sub([2.35, 1.55, 0.67], ORB), ab) / v3.dot(ab, ab));
          lamp(v3.lerp(v3.lerp(ORB, a.end, u), [2.35, 1.55, 0.67], 0.45), 0.2, [0.9 * k, 2.9 * k, 6.4 * k]);
        }
        for (const a of arcs) {
          const k = (surge / Math.max(arcs.length, 1)) * Math.min(a.k * 1.6, 1) * (0.75 + 0.25 * FX.noise1(th * 23.0 + a.seed, 27));
          const m = v3.lerp(ORB, a.end, 0.45);
          lamp([m[0], Math.min(m[1], 1.05), m[2]], 0.44, [2.6 * k, 8.1 * k, 16 * k]);
        }
        for (const d of debris) {
          const u = t - d.t0;
          if (!d.trail || d.size < 0.045 || u < 0 || u > Math.min(0.55, d.touch + 0.4)) continue;
          const k = Math.exp(-u * 3.4) * (1 - FX.smoothstep(0.35, 0.55, u));
          light(debrisAt(d, u), 0.15, [0.5 * k, 0.18 * k, 0.042 * k]);
        }
        const flying = ALL.filter((s) => t > s.t0 && t < s.t).sort((a, b) => (b.heavy ? 1 : 0) - (a.heavy ? 1 : 0) || a.t - b.t).slice(0, 6);
        S.flying = flying.map((s) => {
          const u = (t - s.t0) / s.flight;
          const p = pathAt(s, u);
          const q = pathAt(s, Math.min(u + 0.01, 1));
          const prev = pathAt(s, Math.max(u - 0.01, 0));
          const vel = v3.scale(v3.sub(q, prev), 1 / ((Math.min(u + 0.01, 1) - Math.max(u - 0.01, 0)) * s.flight));
          light(p, 0.35, s.heavy ? [9, 3.4, 0.9] : s.ricochet ? [0.5, 0.2, 0.05] : [3.4, 1.3, 0.34]);
          return { p, vel, s, u };
        });
        if (th > -0.6 && th < 0.6) {
          const k = th < 0 ? sqr(FX.smoothstep(-0.6, 0, th)) : Math.exp(-th / 0.15);
          light(v3.add(HEAVY.hit, v3.scale(HEAVY.dir, 0.9)), 1.1, [11 * k, 4.2 * k, 1.1 * k]);
        }
        let flashAll = 0;
        S.hitK = 0; S.hitP = [0, 3, 0]; S.hitC = [0, 0, 0];
        for (const s of ALL) {
          const tau = t - s.t;
          if (tau < 0 || tau > 2.2 || s.heavy || s.air) continue;
          const k = s.s;
          const at = s.ground ? [s.hit[0], s.hit[1] + 0.8, s.hit[2]] : v3.add(s.hit, v3.scale(s.dir, 0.35));
          const a = Math.exp(-tau * 9) * FX.smoothstep(-0.018, 0.018, tau), b = Math.exp(-tau * 3.0) * FX.smoothstep(-0.018, 0.04, tau);
          const ka = Math.min(k, 0.9);
          const white = s.ground ? [18, 9, 3] : [8.4, 14, 29];
          light(at, s.ground ? 0.55 : 0.9, [ka * (white[0] * a + 4.2 * b), ka * (white[1] * a + 2.6 * b), ka * (white[2] * a + 2.0 * b)]);
          if (!s.ground){
            flashAll += k * Math.exp(-tau * 5);
            const inner = [ka * (7.0 * a + 1.9 * b), ka * (9.2 * a + 1.9 * b), ka * (15.0 * a + 1.8 * b)];
            light(v3.add(s.hit, v3.scale(s.dir, -0.55)), 0.5, inner);
            const hk = ka * (a + 0.25 * b);
            if (hk > S.hitK){
              S.hitK = hk;
              S.hitP = v3.add(s.hit, v3.scale(s.dir, -0.1));
              S.hitC = [ka * (white[0] * a + 4.2 * b) + inner[0], ka * (white[1] * a + 2.6 * b) + inner[1], ka * (white[2] * a + 2.0 * b) + inner[2]];
            }
          }
        }
        for (const s of MISSES) {
          const tau = t - s.t;
          if (tau < 0 || tau > 3.2) continue;
          const g = s.s * Math.exp(-tau * 0.75) * FX.smoothstep(0, 0.12, tau) * (1 - FX.smoothstep(2.4, 3.2, tau));
          light([s.hit[0], groundAt(s.hit[0], s.hit[2]) + 0.3, s.hit[2]], 0.35, [3.2 * g, 1.0 * g, 0.22 * g]);
          const fk = s.s * Math.exp(-tau / 0.06) * FX.smoothstep(0, 0.012, tau);
          if (fk > 0.02) light([s.hit[0], groundAt(s.hit[0], s.hit[2]) + 1.0, s.hit[2]], 1.4, [90 * fk, 46 * fk, 16 * fk], false, 0.12);
        }
        S.blastN = [0, 0, 0];
        S.blastF = [0, 0, 0];
        if (th >= 0 && th < 3.0) {
          const a = Math.exp(-th * 9), b = (0.72 * Math.exp(-th * 2.8) + 0.28 * Math.exp(-th * 1.0)) * FX.smoothstep(0, 0.05, th) * (1 - FX.smoothstep(2.4, 3.0, th));
          const fl = 1.55 * (1 + 0.07 * FX.noise1(t * 9.0, 91));
          light(v3.add(HEAVY.hit, v3.scale(HEAVY.dir, 0.45)), 0.55, [(18 * a + 13 * b) * fl, (9 * a + 4.8 * b) * fl, (3 * a + 1.35 * b) * fl], true);
          const far = Math.max(b, 0.45 * a);
          S.blastN = [(18 * a + 13 * b) * fl, (9 * a + 4.8 * b) * fl, (3 * a + 1.35 * b) * fl];
          S.blastF = [43 * far * fl, 17.5 * far * fl, 5.6 * far * fl];
          light(v3.add(HEAVY.hit, v3.scale(HEAVY.dir, 1.7)), 2.6, S.blastF, true);
          flashAll += 2.4 * Math.exp(-th * 6);
        }
        S.nl = nl;
        const power = (l) => l.color[0] + l.color[1] + l.color[2];
        big.sort((a, b) => power(b) - power(a));
        if (big.length > 8) {
          const cut = power(big[8]);
          for (let i = 0; i < 8; i++) {
            const k = FX.sat((power(big[i]) - cut) / (0.5 * cut + 1e-6));
            big[i].color = big[i].color.map((c) => c * k);
          }
        }
        S.lights = big.slice(0, 8);
        S.flash = Math.min(flashAll * 0.3, 1.5) + 0.9 * FX.pulse(t, HEAVY_T + SEAL_T, 0.08, 0.35);

        ringF.fill(0);
        let nr = 0;
        for (const s of imps) {
          if (nr >= 8) break;
          const tau = t - s.t;
          const low = FX.sat(1.25 - s.hit[1] / 2.2);
          const d = Math.hypot(s.dir[0], s.dir[2]) || 1;
          const amp = (low + (s.heavy ? 0.8 : 0.1)) * s.s * Math.exp(-tau * 2.4);
          ringF.set([s.dir[0] / d, s.dir[2] / d, amp, s.heavy ? 1 : 0], nr++ * 4);
        }
        scorch.fill(0); scorchD.fill(0);
        MISSES.forEach((s, i) => {
          scorch.set([s.hit[0], s.hit[2], sinceWrapped(t, s.t), s.s], i * 4);
          const dx = s.hit[0] - s.from[0], dz = s.hit[2] - s.from[2], l = Math.hypot(dx, dz) || 1;
          scorchD.set([dx / l, dz / l, 0, 0], i * 4);
        });

        heat.fill(0); heatK.fill(0);
        let nh = 0;
        for (const s of [...ALL].sort((a, b) => b.t - a.t)) {
          const tau = t - s.t;
          if (tau < 0 || tau > 1.4 || nh >= 8 || s.air) continue;
          const c = s.ground ? [s.hit[0], s.hit[1] + 0.7, s.hit[2]] : v3.add(s.hit, v3.scale(s.dir, 0.4));
          heat.set([...c, s.heavy ? 1.7 : 0.7], nh * 4);
          heatK.set([FX.smoothstep(0, 0.08, tau) * (1 - FX.smoothstep(0.5, 1.4, tau)) * (s.heavy ? 0.3 + 0.7 * FX.smoothstep(0.15, 0.6, tau) : 1), (s.t * 0.37) % 1, 0, 0], nh * 4);
          nh++;
        }
        S.nHeat = nh;
        return S;
      }

      let smokeT = null;

      const shotList = [...SHOTS.filter((s) => s.t > -0.5 && s.t < 12.5), ...MISSES];
      const lateSlot = shotList.indexOf(late);
      const uShot = new Float32Array(16 * 4), uShotN = new Float32Array(16 * 4), uShotT = new Float32Array(16 * 4);
      shotList.forEach((s, i) => {
        if (s.ground) {
          uShot.set([s.hit[0], s.hit[1] + 0.1, s.hit[2], s.t], i * 4);
          uShotN.set([0, 1, 0, -s.s], i * 4);
        } else {
          uShot.set([...s.hit, s.t], i * 4);
          uShotN.set([...s.dir, s.s], i * 4);
        }
        uShotT.set([...driveOf(s), facing(s)], i * 4);
      });
      const heavyIdx = shotList.findIndex((s) => s.heavy);
      const fly = new Float32Array(40), flyV = new Float32Array(40);

      return {
        reset() {
          sparks.reset();
          dust.reset();
          fluid.reset();
          vol.reset();
          world.reset();
        },
        step(t, dt) {
          world.step(t, dt);
          const tn = t + dt;
          fly.fill(0); flyV.fill(0);
          let n = 0;
          for (const d of debris) {
            const u = tn - d.t0;
            if (!d.trail || u < 0 || u > Math.min(0.48, d.touch + 0.3) || n >= 5) continue;
            const p = debrisAt(d, u), v = v3.scale(v3.sub(debrisAt(d, u + 1 / 60), p), 60);
            if (v3.dot(v3.norm(v), v3.norm(v3.sub(p, [1.0, 2.6, 13.6]))) < -0.65) continue;
            fly.set([...p, 1], n * 4);
            flyV.set([...v, 0.5 * (1 - u / 0.62)], n * 4);
            n++;
          }
          for (const s of ALL) {
            if (n >= 10 || tn <= s.t0 || tn >= s.t) continue;
            const u = (tn - s.t0) / s.flight;
            const p = pathAt(s, u), q = pathAt(s, Math.min(u + 0.01, 1));
            const vel = v3.scale(v3.sub(q, p), 1 / (0.01 * s.flight));
            fly.set([...p, 1], n * 4);
            flyV.set([...vel, s.heavy ? 2.4 : s.ricochet ? 0.45 : 1.0], n * 4);
            n++;
          }
          if (burstOn(t)) {
            const tau = t - HEAVY_T;
            fluid.params.soot = 0.7 + 1.7 * FX.smoothstep(0.12, 0.6, tau);
            fluid.params.vorticity = 18 - 5 * FX.smoothstep(0.2, 0.5, tau) + 7 * FX.smoothstep(0.7, 1.3, tau);
            fluid.params.buoyancy = (BT.buoy[0] + BT.buoy[1] * FX.smoothstep(0.25, 0.8, tau)) * (1 - 0.8 * FX.smoothstep(0.75, 1.5, tau));
            const calm = 1 - 0.6 * FX.smoothstep(0.8, 1.8, tau);
            fluid.params.damping = 1.05 + 1.1 * FX.smoothstep(0.8, 1.6, tau);
            fluid.params.wind = [-0.5 * calm, 0.75 * calm, -0.2 * calm];
            fluid.step(t, dt, { uBlastT: tau, uBlastC: v3.add(HEAVY.hit, v3.scale(HEAVY.dir, 0.02)), uBlastN: HEAVY.dir, uBlastD: blastDrive, uTuneA: BT.a, uTuneB: BT.b });
          }
          if (lateSlot >= 0) uShot[lateSlot * 4 + 3] = t < 6 ? late.t - LOOP : late.t;
          const gnd = { uGndTex: world.terrain.near.tex, uGndMap: world.terrain.near.map };
          sparks.step(t, dt, { ...gnd, uShot, uShotN, uShotT, uNS: shotList.length, uHeavyIdx: heavyIdx, uFly: fly, uFlyV: flyV, uNF: n });
          dust.step(t, dt, { ...gnd, ...dustUniforms(t, dt) });
        },
        camera(t) {
          const w = (t / 12) * Math.PI * 2;
          const th = t - HEAVY_T;
          const pull = FX.smoothstep(-0.9, 0.5, th) * (1 - FX.smoothstep(2.6, 5.0, th));
          const a = -0.02 - 0.15 * Math.cos(w);
          const R = 12.7 - 0.55 * Math.sin(w) + 0.85 * pull;
          const pose = {
            eye: [Math.sin(a) * R, 2.12 + 0.19 * Math.sin(w + 1.0) + 0.27 * pull, Math.cos(a) * R],
            target: [0.1 * Math.sin(w), 1.7 + 0.11 * pull, 0],
            fov: 37,
          };
          const px = (37 * Math.PI) / 180 / 1080, TAU = Math.PI * 2;
          let pitch = 0, yaw = 0, roll = 0;
          for (const s of SHOTS) {
            const tau = t - s.t - (s.heavy ? 0.17 : 0.08);
            if (tau <= 0 || tau > (s.heavy ? 1.8 : 0.5)) continue;
            const env = (1 - Math.exp(-tau / 0.03)) * Math.exp(-(s.heavy ? 4.2 : 9) * tau) * (s.heavy ? 9 : 1.1 * s.s) * px;
            pitch += env * (Math.sin(TAU * 8.6 * tau) + 0.35 * Math.sin(TAU * 13.1 * tau + 1.3)) / 1.2;
            yaw += env * 0.6 * (Math.sin(TAU * 9.7 * tau + 2.1) + 0.3 * Math.sin(TAU * 12.2 * tau)) / 1.2;
            roll += env * 0.45 * Math.sin(TAU * 8.1 * tau + 0.6);
          }
          if (pitch || yaw || roll) {
            const d = v3.sub(pose.target, pose.eye), dist = v3.len(d), f = v3.norm(d);
            const right = v3.norm(v3.cross(f, [0, 1, 0])), up = v3.cross(right, f);
            const nf = v3.norm(v3.add(f, v3.add(v3.scale(up, pitch), v3.scale(right, yaw))));
            pose.target = v3.add(pose.eye, v3.scale(nf, dist));
            pose.up = v3.norm(v3.add([0, 1, 0], v3.scale(right, roll)));
          }
          return pose;
        },
        render(f) {
          const t = f.time;
          const S = frameState(t);
          const cam = f.camera;
          const burst = burstOn(t);
          if (burst) {
            const tau = t - HEAVY_T;
            vol.medium.uAge = tau;
            vol.medium.uDensity = BT.density / (1 + 0.5 * FX.smoothstep(0.3, 0.9, tau) + 1.3 * FX.smoothstep(0.9, 2.4, tau));
            vol.medium.uTuneM = BT.m;
            vol.medium.uEmit = 1 + 0.4 * Math.exp(-tau / 0.12);
            const lift = FX.smoothstep(0.45, 1.1, tau);
            vol.medium.uAlbedo = [BT.soot + 0.04 * lift, BT.soot * 0.74 + 0.03 * lift, BT.soot * 0.66 + 0.026 * lift];
            vol.medium.uKelvin = [920, 2100 + 320 * (1 - FX.smoothstep(0.1, 0.55, tau))];
            vol.params.stepVoxels = f.capture ? 0.7 : 1.25;
            vol.params.detail = 0.35 + 0.25 * FX.smoothstep(0.15, 0.6, tau) - 0.2 * FX.smoothstep(1.2, 2.2, tau);
            vol.params.warp = 0.01 + 0.014 * FX.smoothstep(0.12, 0.5, tau) + 0.04 * FX.smoothstep(0.45, 1.3, tau);
            vol.params.densityCut = 0.008;
            const shade = 1;
            vol.params.sunColor = [3.9 * shade, 1.85 * shade, 1.02 * shade];
            vol.params.fireScatter = 0.24 + 0.25 * FX.smoothstep(0.08, 0.2, tau) - 0.16 * FX.smoothstep(0.25, 0.5, tau) * (1 - FX.smoothstep(0.9, 1.4, tau));
            fluid.ensurePrepared({ sunDir: vol.params.sunDir, medium: vol.medium });
          }
          groundU.uShieldFlash = S.flash;
          groundU.uHitP = S.hitP;
          groundU.uHitC = S.hitC;
          groundU.uNL = S.nl;
          groundU.uAfter = t - HEAVY_T;
          groundU.uBlN = S.blastN;
          groundU.uBlF = S.blastF;
          world.lights = S.lights;
          world.fluid = burst ? fluid : null;
          world.lightGain = 1.4;
          const nChunk = buildChunks(t, S.flying);
          const lit = () => ({ ...f.cameraUniforms(), ...world.uniforms(), uTime: t, uShieldFlash: S.flash, uSunDir: SUN, uLP: lp, uLC: lc, uNL: S.nl, uTop: 0, uBasePower: S.power, uSpool: S.spool, uBlI: S.blastN });
          outpost.shadow = (w) => {
            G.use(meshShadow, { uMat: w.shadow.vp, uTop: 0 });
            gl.bindVertexArray(vao);
            gl.drawArrays(gl.TRIANGLES, 0, nVerts);
            gl.bindVertexArray(null);
            chunkMesh.drawShadow(w.shadow, chunkShadow, {}, nChunk);
          };
          outpost.draw = () => {
            G.bind(f.scene);
            G.setState({ depthTest: true, depthWrite: true });
            G.use(meshProg, { ...lit(), uMat: cam.viewProj });
            gl.bindVertexArray(vao);
            gl.drawArrays(gl.TRIANGLES, 0, nVerts);
            gl.bindVertexArray(null);
            G.setState({});
          };
          world.render(f, {
            environment: () => {
              world.drawSky(f);
              G.pass(planetProg, f.scene, { ...world.uniforms(), ...f.cameraUniforms() }, { blend: 'add' });
            },
          });
          chunkMesh.draw(f, chunkProg, lit(), nChunk, { cull: false });

          if (burst) f.volume(vol);

          const res = f.capture ? 0.85 : 0.42;
          const w2 = Math.max(2, Math.ceil(f.width * res)), h2 = Math.max(2, Math.ceil(f.height * res));
          if (!smokeT || smokeT.w !== w2 || smokeT.h !== h2) {
            if (smokeT) G.destroyTarget(smokeT);
            smokeT = G.target(w2, h2, ['rgba16f', 'rgba16f']);
          }
          G.pass(smokeProg, smokeT, {
            ...cam.uniforms(w2, h2), uSceneDepth: f.depth, uTime: t, uFrame: f.noiseFrame, uFxStrata: FX.strata, uNoise: noise.noise, uCurl: noise.curl, uSunDir: SUN, ...world.airUniforms(), ...world.shadow.uniforms(),
            uTA: tA, uTB: tB, uTC: tC, uNT: S.nTrail, uBH: cloudH, uBS: cloudS, uBN: cloudN, uBG: cloudG, uNB: S.nBurst, uLo: lobeP, uLm: lobeM,
            uFA: fA, uFB: fB, uFC: fC, uNFan: S.nFan, uStride: f.capture ? 1 : 1.35, uBlast: t >= HEAVY_T ? t - HEAVY_T : 99, uBlastDir: [Math.sin(BLAST_AZ), Math.cos(BLAST_AZ)], uHit: HEAVY.hit,
            uFireVol: burst ? vol.result : null, uFireAux: burst ? vol.aux : null, uFireOn: burst ? 1 : 0,
          });

          const impacts = { uImp: impA, uImpS: impB, uImpT: impT, uNI: S.nImp, uSkid: [...driveOf(SKID), SKID.t], uSkidN: SKID.dir };
          const tanY = Math.tan(cam.fovy / 2), tanX = tanY * (f.width / f.height);
          f.overlay(domeProg, {
            ...impacts, uNoise: noise.noise, uSunDir: SUN, ...world.airUniforms(), uCasc: cascTex, uVolF: smokeT.colors[0], uVolB: smokeT.colors[1], uTent: f.capture ? 0 : 1,
            uRayF: cam.forward, uRayR: cam.right, uRayU: cam.upVec, uTanHalf: [tanX, tanY], uUseBasis: f.capture ? 0 : 1,
            uPixAng: (2 * tanY) / f.height, uHeavy: [...HEAVY.dir, HEAVY_T], uPower: FX.smoothstep(-1, 0, t) * (0.65 + 0.35 * S.power),
            uFireVol: burst ? vol.result : null, uFireAux: burst ? vol.aux : null, uFireOn: burst ? 1 : 0,
          }, 'premult');

          const nShard = buildShards(t, cam.eye);
          if (nShard) {
            gl.bindBuffer(gl.ARRAY_BUFFER, shardVbo);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, shardData, 0, nShard * SHARD_STRIDE);
            G.bind(f.transparent());
            G.setState({ blend: 'premult' });
            const bt = t - HEAVY_T;
            const blastI = bt >= 0 && bt < 2.0 ? 1.4 * Math.exp(-bt * 1.6) * FX.smoothstep(0, 0.05, bt + 0.01) : 0;
            G.use(shardProg, {
              ...f.cameraUniforms(), uSceneDepth: f.depth, uTime: t, uSunDir: SUN, ...world.airUniforms(), uNoise: noise.noise, uBlastL: [...v3.add(HEAVY.hit, v3.scale(HEAVY.dir, 0.25)), blastI],
              uFireVol: burst ? vol.result : null, uFireAux: burst ? vol.aux : null, uFireOn: burst ? 1 : 0,
            });
            gl.bindVertexArray(shardVao);
            gl.drawArrays(gl.TRIANGLES, 0, nShard);
            gl.bindVertexArray(null);
          }

          segs.clear();
          arcs.clear();
          for (const fl of S.flying) {
            const { p, vel, s, u } = fl;
            const sp = v3.len(vel);
            const dir = v3.scale(vel, 1 / sp);
            const ramp = FX.smoothstep(0, 0.08, u) * (s.ricochet ? 0.35 : 1);
            const R = s.heavy ? 0.075 : s.ricochet ? 0.02 : 0.028 + 0.008 * s.s;
            const blur = sp / 120;
            const back = (d) => v3.sub(p, v3.scale(dir, d));
            segs.push(back(R + blur * 0.6), v3.add(p, v3.scale(dir, R * 0.7)), R * 0.45, R, [36 * ramp, 22 * ramp, 10 * ramp], 2.4);
            segs.push(back(R * 2.6 + blur * 1.4), v3.add(p, v3.scale(dir, R * 0.3)), R * 0.3, R * 1.6, [7 * ramp, 2.3 * ramp, 0.42 * ramp], 3.2);
            segs.push(back(R * (s.heavy ? 9 : 7) + blur), back(R * 2.0), R * 0.2, R * 0.9, [1.5 * ramp, 0.4 * ramp, 0.06 * ramp], 3.2);
            if (s.heavy) {
              const [e1, e2] = tangents(dir);
              const fk = 0.8 + 0.22 * FX.noise1(t * 37, 5) + 0.16 * FX.noise1(t * 83, 6);
              segs.push(back(R * 17 * (0.85 + 0.3 * fk) + blur), v3.add(p, v3.scale(dir, R * 1.1)), R * 0.25, R * 2.1, [3.4 * fk * ramp, 1.25 * fk * ramp, 0.3 * fk * ramp], 2.3);
              const h = FX.rng(7001 + Math.floor(t * 30));
              for (let j = 0; j < 6; j++) {
                const off = v3.add(v3.scale(e1, (h() - 0.5) * R * 2.6), v3.scale(e2, (h() - 0.5) * R * 2.6));
                const len = R * (5 + 11 * h()), k = (0.5 + h()) * ramp;
                segs.push(v3.add(back(len), v3.scale(off, 1.6)), v3.add(back(-R * 0.3), v3.scale(off, 0.45)), R * 0.04, R * 0.34, [7 * k, 2.5 * k, 0.55 * k], 2.5);
              }
              for (let i = 0; i < 9; i++) {
                const lag = 0.022 + 0.024 * i + 0.011 * ((i * 7) % 3);
                if (u - lag <= 0) continue;
                const a = i * 2.4 + t * 2.0;
                const q = v3.add(pathAt(s, u - lag), v3.add(v3.scale(e1, Math.cos(a) * lag * 2.4), v3.scale(e2, Math.sin(a) * lag * 2.4)));
                const k = (0.6 + 0.4 * Math.sin(t * (41 + 7 * i) + i * 1.7)) * (1 - i / 11) * ramp;
                segs.push(v3.sub(q, v3.scale(dir, 0.14 + 0.018 * i)), q, 0.002, 0.014 - 0.0008 * i, [10 * k, 3.8 * k, 1.0 * k], 2.6);
              }
            }
          }
          {
            const th = t - HEAVY_T;
            if (th > 0.15 && th < 4.9) for (const l of LUMPS) {
              const u = th - l.delay;
              if (u <= 0) continue;
              const k = FX.smoothstep(0, 0.08, u) * Math.exp(-u * l.cool) * (1 - FX.smoothstep(3.8, 4.85, th)) * (0.82 + 0.18 * Math.sin(th * l.rate + l.ph));
              segs.push(l.a, l.b, l.r, l.r * 0.7, [5.5 * k, 1.35 * k, 0.18 * k], 1.5);
            }
          }
          const th = t - HEAVY_T;
          const crown = v3.add(DC, [0, DR, 0]);
          const LENS = [ORB[0], 0.47, ORB[2]];
          const root = (to) => {
            const d = v3.sub(to, LENS), m = v3.norm([d[0], Math.max(d[1], 0.35 * v3.len(d)) / 0.66, d[2]]);
            return [LENS[0] + m[0] * 0.266, LENS[1] + m[1] * 0.176, LENS[2] + m[2] * 0.266];
          };
          const jag = (a, b, n, amp, seed, r0, r1, col, halo) => {
            let prev = a;
            const pts = [a];
            const [e1, e2] = tangents(v3.norm(v3.sub(b, a)));
            for (let i = 1; i <= n; i++) {
              const u = i / n;
              const env = Math.pow(Math.sin(u * Math.PI), 0.7) * amp;
              const o1 = 0.6 * FX.noise1(u * 4.3 + th * 2.6 + seed * 7.1, 11) + 0.62 * FX.noise1(u * 11.0 - th * 4.7 + seed, 12) + 0.44 * FX.noise1(u * 27.0 + th * 9.0, 14) + 0.2 * FX.noise1(u * 53.0 - th * 13.0, 18);
              const o2 = 0.6 * FX.noise1(u * 4.9 - th * 2.2 + seed * 3.7, 13) + 0.62 * FX.noise1(u * 12.5 + th * 5.3 + seed, 15) + 0.44 * FX.noise1(u * 25.0 - th * 8.2, 16) + 0.2 * FX.noise1(u * 49.0 + th * 12.0, 19);
              const pt = v3.add(v3.lerp(a, b, u), v3.add(v3.scale(e1, o1 * env), v3.scale(e2, o2 * env)));
              const k = (1 - 0.35 * u) * (0.2 + 1.8 * sqr(Math.max(0, 0.5 + 0.95 * FX.noise1(u * 8.0 - th * 17.0 + seed * 5.0, 17))));
              const fat = 0.45 + 0.85 * sqr(Math.max(0, 0.6 + 0.8 * FX.noise1(u * 13.0 + th * 11.0 + seed * 2.0, 20)));
              const hz = halo * (0.7 + 0.45 * sqr(Math.max(0, 0.55 + 0.7 * FX.noise1(u * 6.0 - th * 9.0 + seed * 3.0, 21))));
              arcs.push(prev, pt, (r0 + (r1 - r0) * u) * fat, (r0 + (r1 - r0) * (u + 1 / n)) * fat, [col[0] * k, col[1] * k, col[2] * k], hz);
              prev = pt;
              pts.push(pt);
            }
            return pts;
          };
          const surge = th > 0.9 && th < 3.7 ? FX.smoothstep(0.9, 1.4, th) * (1 - FX.smoothstep(3.3, 3.65, th)) : 0;
          if (surge > 0) {
            const feed = 0.9 * surge * (1 - FX.smoothstep(2.4, 2.9, th)) * (0.9 + 0.1 * FX.noise1(th * 7, 7));
            if (feed > 0.02) jag(root(crown), crown, 30, 0.13, 1, 0.0072, 0.0032, [0.35 * feed, 1.2 * feed, 2.2 * feed], 4.2);
            for (let q = 0; q < 4; q++) {
              const clock = th * 3.1 + q * 0.83, k0 = Math.floor(clock), u = clock - k0;
              const R = FX.rng(5003 + k0 * 71 + q * 13);
              const a = R() * 6.2832;
              const from = root(v3.add(LENS, [Math.cos(a) * 0.5, 0.15 + 0.3 * R(), Math.sin(a) * 0.5]));
              const tip = v3.add(from, [Math.cos(a) * (0.08 + 0.09 * R()), 0.05 + 0.1 * R(), Math.sin(a) * (0.08 + 0.09 * R())]);
              const k = surge * (0.5 + 0.7 * R()) * Math.sin(Math.PI * Math.min(u * 1.1, 1));
              if (k > 0.03) jag(from, tip, 10, 0.035, 301 + q + (k0 % 17), 0.0028, 0.0006, [0.55 * k, 1.8 * k, 3.4 * k], 3);
            }
          }
          for (const a of arcsAt(th)) {
            const k = a.kd;
            const from = root(a.end);
            const fine = jag(from, a.end, 96, 0.165, a.seed, 0.0042, 0.0016, [3.4 * k, 7.4 * k, 11.5 * k], 2.8);
            const pts = [];
            for (let i = 0; i <= 64; i++) pts.push(fine[Math.round(i * 1.5)]);
            arcs.push(from, v3.add(from, v3.scale(v3.norm(v3.sub(a.end, from)), 0.004)), 0.0075, 0.0075, [2.4 * k, 6 * k, 10.5 * k], 2.6);
            const along = v3.norm(v3.sub(a.end, from));
            const [f1, f2] = tangents(along);
            for (let b = 0; b < 3; b++) {
              const i = 13 + b * 15 + (a.seed % 8);
              const q = a.seed * 13 + b * 7;
              const ang = a.seed * 2.4 + b * 2.3 + 0.9 * FX.noise1(th * 1.3 + q, 5);
              const side = v3.add(v3.scale(f1, Math.cos(ang)), v3.scale(f2, Math.sin(ang)));
              const len = 0.36 + 0.22 * FX.noise1(q * 1.7 + th * 1.9, 6) + 0.08 * b;
              const tip = v3.add(pts[i], v3.add(v3.scale(along, len * 0.55), v3.scale(side, len * 0.8)));
              const sub = jag(pts[i], tip, 20, 0.07, a.seed + 3 + b, 0.0033, 0.0006, [0.55 * k, 1.7 * k, 3.2 * k], 3.2);
              const s2 = v3.add(v3.scale(f1, Math.cos(ang + 1.9)), v3.scale(f2, Math.sin(ang + 1.9)));
              const tip2 = v3.add(sub[11], v3.add(v3.scale(along, len * 0.28), v3.scale(s2, len * 0.34)));
              jag(sub[11], tip2, 8, 0.045, a.seed + 9 + b, 0.0015, 0.0004, [0.3 * k, 0.9 * k, 1.8 * k], 2.8);
            }
            for (let h = 0; h < 10; h++) {
              const clock = th * 9 + h * 0.37, k0 = Math.floor(clock), u = clock - k0;
              const R = FX.rng(1543 + k0 * 97 + h * 31 + a.seed);
              const j = 4 + Math.floor(R() * 56);
              const ang = R() * 6.2832, len = 0.05 + 0.13 * R() * R();
              const tip = v3.add(pts[j], v3.add(v3.scale(along, len * (R() - 0.3)), v3.add(v3.scale(f1, Math.cos(ang) * len), v3.scale(f2, Math.sin(ang) * len))));
              const kk = k * (0.35 + 0.65 * R()) * (1 - u);
              if (kk > 0.03) jag(pts[j], tip, 5, 0.018, 401 + h + (k0 % 31), 0.0013, 0.0004, [0.45 * kk, 1.4 * kk, 2.8 * kk], 2.5);
            }
            {
              const d0 = v3.norm(v3.sub(a.end, DC));
              const [e1, e2] = tangents(d0);
              for (let q = 0; q < 3; q++) {
                const ang = a.seed * 1.7 + q * 2.2 + 1.3 * FX.noise1(th * 9.0 + q * 3.1 + a.seed, 23);
                const reach = 0.05 + 0.04 * Math.max(0, FX.noise1(th * 13.0 + q * 7.7, 24) + 0.4);
                const tip = v3.add(DC, v3.scale(v3.norm(v3.add(d0, v3.add(v3.scale(e1, Math.cos(ang) * reach), v3.scale(e2, Math.sin(ang) * reach)))), DR + 0.015));
                jag(a.end, tip, 8, 0.035, a.seed + 21 + q, 0.0028, 0.0006, [1.1 * k, 3.2 * k, 5.8 * k], 3);
              }
              arcs.push(a.end, v3.add(a.end, v3.scale(d0, 0.002)), 0.0045, 0.0045, [2.2 * k, 6 * k, 11 * k], 3);
            }
          }
          const torn = th > 0.012 && th < 1.4 ? Math.exp(-th * 1.9) * FX.smoothstep(0.012, 0.04, th) * (1 - FX.smoothstep(1.0, 1.4, th)) : 0;
          if (torn > 0.03) {
            const rim = [];
            for (const id of rimCells) {
              if (!brokenAt(id, th)) continue;
              for (const j of LAT.cells[id].nb) if (!brokenAt(j, th)) rim.push(v3.norm(v3.add(LAT.cells[id].c, LAT.cells[j].c)));
            }
            const lip = (d) => v3.add(DC, v3.scale(d, DR + 0.03));
            if (rim.length > 4) {
              for (let q = 0; q < 3; q++) {
                const clock = th * (8 + q * 1.3) + q * 0.37, k0 = Math.floor(clock), u = clock - k0;
                const R = FX.rng(911 + k0 * 131 + q * 17);
                const a = rim[Math.floor(R() * rim.length)];
                let b = a, far = 1;
                for (let n = 0; n < 4; n++) { const c = rim[Math.floor(R() * rim.length)], x = v3.dot(a, c); if (x < far) { far = x; b = c; } }
                const k = torn * Math.max(0, 1 - 1.15 * u) * (0.45 + R());
                if (k < 0.04 || far > 0.99) continue;
                const pts = jag(lip(a), lip(b), 32, 0.17, 71 + q * 7 + k0 % 50, 0.0042, 0.0015, [1.9 * k, 5.4 * k, 10.5 * k], 2.8);
                const tip = v3.add(v3.lerp(pts[9], lip(b), 0.35), [(R() - 0.5) * 0.5, (R() - 0.3) * 0.5, (R() - 0.5) * 0.5]);
                jag(pts[9], tip, 10, 0.06, 133 + q + k0 % 50, 0.0026, 0.001, [0.8 * k, 2.4 * k, 4.6 * k], 3);
              }
              for (let q = 0; q < 10; q++) {
                const clock = th * 15 + q * 0.29, k0 = Math.floor(clock);
                const R = FX.rng(2707 + k0 * 53 + q * 29);
                const a = rim[Math.floor(R() * rim.length)];
                let b = null, best = 0.9;
                for (let n = 0; n < rim.length; n++) { const x = v3.dot(a, rim[n]); if (x < 0.9993 && x > best) { best = x; b = rim[n]; } }
                const k = torn * (0.25 + R()) * (1 - 0.6 * (clock - k0));
                if (!b || k < 0.04) continue;
                jag(lip(a), lip(b), 8, 0.04, 211 + q * 3 + k0 % 50, 0.0026, 0.0012, [0.9 * k, 2.8 * k, 5.4 * k], 2.4);
              }
            }
          }
          const crawl = (from, head, len, steps, seed, w, col) => {
            let d = from, h = head;
            let prev = v3.add(DC, v3.scale(d, DR + 0.022));
            for (let i = 1; i <= steps; i++) {
              const turn = (FX.noise1(i * 3.11 + seed * 7.7 + t * 5.5, 31) + 0.5 * FX.noise1(i * 7.3 - t * 11.0 + seed, 32)) * 1.3;
              const side = v3.norm(v3.cross(d, h));
              h = v3.norm(v3.add(v3.scale(h, Math.cos(turn)), v3.scale(side, Math.sin(turn))));
              d = v3.norm(v3.add(d, v3.scale(h, len / steps)));
              h = v3.norm(v3.sub(h, v3.scale(d, v3.dot(h, d))));
              const q = v3.add(DC, v3.scale(d, DR + 0.022));
              if (q[1] < 0.02) break;
              const taper = 1 - (0.82 * i) / steps;
              if (!overHole(d, th)) arcs.push(prev, q, w * taper, w * taper * 0.85, [col[0] * taper, col[1] * taper, col[2] * taper], 4);
              prev = q;
              if (i === 4 && steps > 9) crawl(d, v3.norm(v3.add(h, v3.scale(side, turn > 0 ? -0.9 : 0.9))), len * 0.45, 7, seed + 41, w * 0.6, col);
            }
          };
          for (const s of SHOTS) {
            const tau = t - s.t;
            if (tau < 0 || tau > 0.7) continue;
            const n = s.dir;
            const tx = v3.norm(v3.cross(n, [0.3, 0.9, 0.31])), ty = v3.cross(n, tx);
            const count = s.heavy ? 7 : 3;
            const r0 = FX.rng(Math.floor(s.t * 1000) + 71);
            const reach = (s.heavy ? 1.6 : 0.68 * s.s) * (1 - Math.exp(-tau * 14));
            const T = driveOf(s);
            const lean = Math.atan2(v3.dot(T, ty), v3.dot(T, tx));
            for (let j = 0; j < count; j++) {
              const a = j === 0 ? lean + (r0() - 0.5) * 0.6 : lean + (r0() - 0.5) * 5.6, lk = 0.3 + 1.2 * r0() * r0(), life = 0.1 + 0.3 * r0() * r0();
              const fade = Math.exp(-tau / life) * (0.25 + 0.75 * FX.smoothstep(-0.45, 0.05, FX.noise1(t * 17 + j * 5.3 + s.t * 3.1, 17)));
              if (fade < 0.03) continue;
              const head = v3.add(v3.scale(tx, Math.cos(a)), v3.scale(ty, Math.sin(a)));
              crawl(n, head, reach * lk, 12, j + Math.floor(s.t * 10), 0.0052 * (s.heavy ? 1.4 : s.s) * (0.35 + 0.65 * fade), [1.1 * fade, 3.3 * fade, 6.4 * fade]);
            }
          }
          for (const s of SHOTS) {
            const tau = t - s.t;
            if (tau < 0 || tau > 0.16) continue;
            const n = s.dir, T = driveOf(s), B = v3.cross(n, T);
            const c = v3.add(s.hit, v3.scale(n, 0.05));
            const S1 = s.heavy ? 1.8 : s.s;
            const core = tau < 0.03 ? 1 : Math.exp(-(tau - 0.03) * 55);
            if (core > 0.04) {
              segs.push(c, v3.add(c, v3.scale(n, 0.001)), 0.0095 * S1, 0.0095 * S1, [21 * core, 17 * core, 12 * core], 2.6);
              const rs = FX.rng(Math.floor(s.t * 1000) + 33);
              for (let j = 0; j < 6; j++) {
                const a0 = (rs() - 0.5) * 2.0, bend = (rs() < 0.5 ? -1 : 1) * (3 + 7 * rs());
                const len = (0.04 + 0.34 * rs() * rs() * rs()) * S1 * (s.heavy ? 0.35 : 1), k = core * (0.3 + 1.2 * rs()), wd = (0.0035 + 0.005 * rs()) * S1;
                const at = (u) => {
                  const x = 0.008 + len * u, a = a0 + bend * x;
                  const d = v3.add(v3.scale(T, Math.cos(a)), v3.scale(B, Math.sin(a)));
                  return v3.add(DC, v3.scale(v3.norm(v3.add(n, v3.scale(d, x / DR))), DR + 0.02 + 0.09 * x * u));
                };
                segs.push(at(0), at(0.4), wd, wd * 0.8, [22 * k, 17 * k, 10 * k], 2.8);
                segs.push(at(0.4), at(0.72), wd * 0.8, wd * 0.45, [13 * k, 9 * k, 5 * k], 3);
                segs.push(at(0.72), at(1), wd * 0.45, 0.0004, [6 * k, 4 * k, 2.6 * k], 3.2);
              }
              segs.push(v3.add(c, v3.scale(T, -0.04 * S1)), v3.add(c, v3.scale(T, 0.13 * S1)), 0.013 * S1, 0.002, [15 * core, 13 * core, 11 * core], 2.6);
            }
            const r0 = FX.rng(Math.floor(s.t * 1000) + 5);
            for (let j = 0; j < (s.heavy ? 14 : 10); j++) {
              const a = (r0() - 0.5) * (r0() < 0.68 ? 2.1 : 6.28);
              const off = r0() * r0() * (s.heavy ? 0.5 : 0.14), bright = 0.3 + 1.4 * r0() * r0();
              const sp = 2.5 + 11 * r0() * r0();
              const life = (0.035 + 0.11 * r0() * (1 - (sp - 2.5) / 14)) * (s.heavy ? 1.7 : 1);
              const lift = 0.02 + 0.18 * r0() * r0();
              const bend = (((j * 7) % 11) / 11 - 0.5) * 1.6;
              if (tau >= life) continue;
              const x0 = 0.03 + off + sp * tau * (0.55 + 0.45 * S1), x1 = x0 + 0.02 + sp * (s.heavy ? 0.008 : 0.008);
              const on = (x) => {
                const aa = a + bend * x, d = v3.add(v3.scale(T, Math.cos(aa)), v3.scale(B, Math.sin(aa)));
                return v3.add(DC, v3.scale(v3.norm(v3.add(n, v3.scale(d, x / DR))), DR + 0.03 + lift * x));
              };
              const k = (1 - tau / life) * (0.4 + 0.6 * S1) * bright;
              const hot = s.heavy && j % 2 === 0;
              const dim = s.heavy && !hot ? 1 - 0.8 * FX.smoothstep(0.035, 0.085, tau) : 1;
              segs.push(on(x0), on((x0 + x1) / 2), 0.0035, 0.0055, hot ? [14 * k, 7 * k, 2.4 * k] : [5 * k * dim, 9 * k * dim, 16 * k * dim], 3);
              segs.push(on((x0 + x1) / 2), on(x1), 0.0055, 0.0015, hot ? [34 * k, 20 * k, 8 * k] : [10 * k * dim, 16 * k * dim, 24 * k * dim], 3);
            }
          }
          for (const s of MISSES) {
            const tau = t - s.t;
            if (tau < 0.08 || tau > 3.0) continue;
            const r = FX.rng(Math.floor(s.t * 100) + 7);
            for (let j = 0; j < 11; j++) {
              const a = r() * 6.2832, d = 0.08 + 0.7 * s.s * r() * r(), len = 0.02 + 0.05 * r();
              const x = s.hit[0] + Math.cos(a) * d, z = s.hit[2] + Math.sin(a) * d, y = groundAt(x, z) + 0.035;
              const k = Math.exp(-tau * (0.5 + 1.1 * r())) * (0.65 + 0.35 * FX.noise1(t * 7 + j * 3.1, 29)) * FX.smoothstep(0.08, 0.3, tau) * (1 - FX.smoothstep(2.4, 3.0, tau));
              const b = r() * 6.2832;
              segs.push([x, y, z], [x + Math.cos(b) * len, y + 0.004, z + Math.sin(b) * len], 0.012 + 0.018 * r(), 0.006, [10 * k, 2.8 * k, 0.45 * k], 3);
            }
          }
          if (th >= 0 && th < 1.5) {
            const P0 = v3.add(HEAVY.hit, v3.scale(HEAVY.dir, 0.12));
            const g = -TRACER_G;
            for (const s of TRACERS) {
              const u = th - s.t0;
              if (u <= 0 || u >= s.life) continue;
              const at = (w) => {
                const e = Math.exp(-s.drag * w), k = (1 - e) / s.drag;
                let q = [P0[0] + s.o[0] + s.v[0] * k, P0[1] + s.o[1] + s.v[1] * k + g * (w - k) / s.drag, P0[2] + s.o[2] + s.v[2] * k];
                const d = v3.sub(q, DC), r = v3.len(d);
                if (r < DR + 0.025) q = v3.add(DC, v3.scale(d, (DR + 0.025 + 0.45 * (DR + 0.025 - r)) / r));
                const gy = groundAt(q[0], q[2]) + 0.015;
                if (q[1] < gy) q[1] = gy + 0.3 * (gy - q[1]);
                return q;
              };
              const sk = (s.seed * 0.618) % 1;
              const head = at(u), dt0 = s.w > 0.0155 ? 0.07 + 0.09 * sk : 0.014 + 0.08 * sk * sk * sk, speed = v3.len(v3.sub(head, at(u - 0.008))) / 0.008;
              const dt = Math.min(u, Math.max(dt0, 7 * s.w / Math.max(speed, 0.3))), tail = at(u - dt);
              const vel = v3.sub(head, tail), toEye = v3.sub(cam.eye, head);
              if (v3.len(vel) < 1e-4 || v3.dot(v3.norm(vel), v3.norm(toEye)) > 0.8) continue;
              const hide = 0.75 * (1 - FX.smoothstep(0.15, 0.42, th));
              const out = FX.smoothstep(hide, hide + 0.65, v3.len(v3.sub(head, P0)));
              const eyeN = v3.norm(toEye), across = v3.len(v3.sub(vel, v3.scale(eyeN, v3.dot(vel, eyeN))));
              const age = u / s.life, fade = EYE(th, v3.len(v3.sub(head, P0))) * Math.pow(1 - age, 1.4) * s.bright * out * FX.smoothstep(0, 0.02, u) * (0.75 + 0.25 * FX.noise1(th * 31 + s.seed, 37)) * (1 - FX.smoothstep(0.55, 0.85, th))
                * FX.smoothstep(2.5, 5.5, across / s.w) * Math.sqrt(Math.min(1, dt0 / Math.max(dt, 1e-4)));
              const hot = Math.exp(-u * 3.2);
              const col = [(8 + 19 * hot) * fade, (2.0 + 12 * hot * hot) * fade, (0.28 + 5 * hot * hot * hot) * fade];
              let prev = tail;
              for (let i = 1; i <= 6; i++) {
                const p = at(u - dt * (1 - i / 6));
                const k = i / 6;
                segs.push(prev, p, s.w * (0.35 + 0.65 * (i - 1) / 6), s.w * (0.35 + 0.65 * k), [col[0] * k * k, col[1] * k * k, col[2] * k * k], 2.6);
                prev = p;
              }
            }
          }
          if (th >= 0 && th < 2.0) {
            const P0 = v3.add(HEAVY.hit, v3.scale(HEAVY.dir, 0.12));
            for (const s of COMETS) {
              const u = th - s.t0;
              if (u <= 0 || u >= s.life) continue;
              const at = (w) => {
                const e = Math.exp(-s.drag * w), k = (1 - e) / s.drag;
                let q = [P0[0] + s.o[0] + s.v[0] * k, P0[1] + s.o[1] + s.v[1] * k - TRACER_G * (w - k) / s.drag, P0[2] + s.o[2] + s.v[2] * k];
                const d = v3.sub(q, DC), r = v3.len(d);
                if (r < DR + 0.025) q = v3.add(DC, v3.scale(d, (DR + 0.025 + 0.45 * (DR + 0.025 - r)) / r));
                const gy = groundAt(q[0], q[2]) + 0.015;
                if (q[1] < gy) q[1] = gy + 0.3 * (gy - q[1]);
                return q;
              };
              const head = at(u), span = Math.min(0.6 * u, s.trail), toEye = v3.sub(cam.eye, head);
              const vel = v3.sub(head, at(u - Math.min(u, 0.03)));
              if (v3.len(vel) < 1e-4 || v3.dot(v3.norm(vel), v3.norm(toEye)) > 0.82) continue;
              const out = FX.smoothstep(0.35, 0.95, v3.len(v3.sub(head, P0)));
              const fade = EYE(th, v3.len(v3.sub(head, P0))) * Math.pow(1 - u / s.life, 1.2) * s.bright * out * FX.smoothstep(0, 0.03, u) * (0.72 + 0.28 * FX.noise1(th * 23 + s.seed, 41));
              if (fade < 0.01) continue;
              const hot = Math.exp(-u * 1.7);
              let prev = at(u - span);
              for (let i = 1; i <= 10; i++) {
                const k = i / 10, p = at(u - span * (1 - k)), kk = k * k * fade * FX.smoothstep(0.5, 1.2, v3.len(v3.sub(p, P0)));
                segs.push(prev, p, s.w * (0.2 + 0.8 * (i - 1) / 10), s.w * (0.2 + 0.8 * k), [(2.6 + 9 * hot) * kk, (0.55 + 3.4 * hot * hot) * kk, (0.06 + 0.9 * hot * hot * hot) * kk], 2.6);
                prev = p;
              }
            }
          }
          segs.draw(f, { soft: 0.08, haloGain: 0.14 });
          if (arcs.n) {
            gl.bindBuffer(gl.ARRAY_BUFFER, arcs.buf);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, arcs.data, 0, arcs.n * 12);
            G.bind(f.transparent());
            G.setState({ blend: 'add' });
            G.use(arcProg, {
              ...cam.uniforms(f.width, f.height), uPixelScale: cam.pixelScale, uSceneDepth: f.depth, uSoft: 0.08, uHaloGain: 0.14, uMinPx: 1.0,
              uFireVol: burst ? vol.result : null, uFireAux: burst ? vol.aux : null, uFireOn: burst ? 1 : 0, uFrontSmoke: smokeT.colors[0],
            });
            gl.bindVertexArray(arcs.vao);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, arcs.n);
            gl.bindVertexArray(null);
            G.setState({});
          }

          dust.draw(f);
          sparks.draw(f);

          f.distortion(distProg, {
            ...impacts, uNoise: noise.noise, uRight: cam.right, uUp: cam.upVec, uHeat: heat, uHeatK: heatK, uNH: S.nHeat,
            uHeavy: [...HEAVY.dir, HEAVY_T], uWoundR: woundRadius(t - HEAVY_T),
            uFireVol: burst ? vol.result : null, uFireAux: burst ? vol.aux : null, uFireOn: burst ? 1 : 0, uFrontSmoke: smokeT.colors[0],
          });
        },
        look(t) {
          const th = t - HEAVY_T;
          const flash = th >= 0 && th < 0.25 ? Math.exp(-Math.max(th - 0.02, 0) * 45) : 0;
          const glare = th >= 0 && th < 1.5 ? Math.exp(-th * 4) * FX.smoothstep(-0.01, 0.02, th) : 0;
          return {
            exposure: 0.82 * (1 - 0.1 * FX.pulse(t, HEAVY_T, 0.07, 0.4)),
            tonemap: 'film',
            saturation: 1.0,
            contrast: 1.0,
            lift: [-0.005, -0.004, 0.001],
            bloom: 0.085 + 0.03 * glare,
            streak: 0.045 + 0.015 * glare,
            streakThreshold: 5.0,
            streakTint: [0.5, 0.68, 1.0],
            flash: [0.014 * flash, 0.012 * flash, 0.009 * flash],
            vignette: 0.28,
            aberration: 0.0005,
          };
        },
      };
    },
  });
})();
