(() => {
  'use strict';
  const FX = window.FX;
  const { v3 } = FX;

  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const smax = (a, b, k) => { const h = clamp01(0.5 + 0.5 * (a - b) / k); return b + (a - b) * h + k * h * (1 - h); };
  const smin = (a, b, k) => { const h = clamp01(0.5 + 0.5 * (b - a) / k); return b + (a - b) * h - k * h * (1 - h); };
  const randDir = (R) => { const z = R() * 2 - 1, a = R() * Math.PI * 2, s = Math.sqrt(1 - z * z); return [s * Math.cos(a), z, s * Math.sin(a)]; };

  const GRAD = new Float32Array([1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 1, 1, 0, 0, -1, 1, -1, 1, 0, 0, -1, -1]);
  function makeNoise(seed) {
    const R = FX.rng(seed * 7561 + 17);
    const P = new Uint8Array(512);
    for (let i = 0; i < 256; i++) P[i] = i;
    for (let i = 255; i > 0; i--) { const j = (R() * (i + 1)) | 0, t = P[i]; P[i] = P[j]; P[j] = t; }
    for (let i = 0; i < 256; i++) P[i + 256] = P[i];
    const dot = (h, x, y, z) => { const k = (h & 15) * 3; return GRAD[k] * x + GRAD[k + 1] * y + GRAD[k + 2] * z; };
    const noise = (x, y, z) => {
      let X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
      x -= X; y -= Y; z -= Z;
      X &= 255; Y &= 255; Z &= 255;
      const u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10), w = z * z * z * (z * (z * 6 - 15) + 10);
      const A = P[X] + Y, AA = P[A] + Z, AB = P[A + 1] + Z, B = P[X + 1] + Y, BA = P[B] + Z, BB = P[B + 1] + Z;
      const x1 = x - 1, y1 = y - 1, z1 = z - 1;
      let a = dot(P[AA], x, y, z), b = dot(P[BA], x1, y, z), c = dot(P[AB], x, y1, z), d = dot(P[BB], x1, y1, z);
      const l1 = a + u * (b - a), l2 = c + u * (d - c);
      a = dot(P[AA + 1], x, y, z1); b = dot(P[BA + 1], x1, y, z1); c = dot(P[AB + 1], x, y1, z1); d = dot(P[BB + 1], x1, y1, z1);
      const l3 = a + u * (b - a), l4 = c + u * (d - c);
      const m1 = l1 + v * (l2 - l1), m2 = l3 + v * (l4 - l3);
      return m1 + w * (m2 - m1);
    };
    const fbm = (x, y, z, oct) => {
      let s = 0, a = 0.5;
      for (let i = 0; i < oct; i++) { s += a * noise(x, y, z); x = x * 2.03 + 11.3; y = y * 2.03 + 5.1; z = z * 2.03 + 7.7; a *= 0.5; }
      return s;
    };
    const ridged = (x, y, z, oct) => {
      let s = 0, a = 0.5, w = 1;
      for (let i = 0; i < oct; i++) { let n = 1 - Math.abs(noise(x, y, z)); n *= n * w; w = clamp01(n * 2); s += a * n; x = x * 2.1 + 3.1; y = y * 2.1 + 9.2; z = z * 2.1 + 1.9; a *= 0.5; }
      return s;
    };
    return { noise, fbm, ridged };
  }

  function makeFacets(seed) {
    const h = (x, y, z, s) => {
      let v = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(seed * 31 + s + 1, 0x2545f491);
      v = Math.imul(v ^ (v >>> 13), 1103515245);
      return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
    };
    return (x, y, z, border = 0.1) => {
      const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
      const ox = x - X < 0.5 ? -1 : 0, oy = y - Y < 0.5 ? -1 : 0, oz = z - Z < 0.5 ? -1 : 0;
      let f1 = 9, f2 = 9, v1 = 0, v2 = 0;
      for (let k = 0; k < 8; k++) {
        const cx = X + ox + (k & 1), cy = Y + oy + ((k >> 1) & 1), cz = Z + oz + (k >> 2);
        const dx = x - (cx + 0.2 + 0.6 * h(cx, cy, cz, 0)), dy = y - (cy + 0.2 + 0.6 * h(cx, cy, cz, 1)), dz = z - (cz + 0.2 + 0.6 * h(cx, cy, cz, 2));
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d >= f2) continue;
        const val = (h(cx, cy, cz, 3) - 0.5) + dx * (h(cx, cy, cz, 4) - 0.5) * 1.3 + dy * (h(cx, cy, cz, 5) - 0.5) * 1.3 + dz * (h(cx, cy, cz, 6) - 0.5) * 1.3;
        if (d < f1) { f2 = f1; v2 = v1; f1 = d; v1 = val; } else { f2 = d; v2 = val; }
      }
      const t = Math.min((f2 - f1) / border, 1), k = t * t * (3 - 2 * t);
      return 0.5 * (v1 + v2) * (1 - k) + v1 * k;
    };
  }

  const EDGE_A = [0, 2, 4, 6, 0, 1, 4, 5, 0, 1, 2, 3], EDGE_B = [1, 3, 5, 7, 2, 3, 6, 7, 4, 5, 6, 7];
  function surfaceNets(vals, nx, ny, nz, ox, oy, oz, cell) {
    const cx = nx - 1, cy = ny - 1, cz = nz - 1;
    const vmap = new Int32Array(cx * cy * cz).fill(-1);
    const pos = [], tris = [];
    const corner = new Float64Array(8);
    for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
      const b = i + nx * (j + ny * k);
      corner[0] = vals[b]; corner[1] = vals[b + 1]; corner[2] = vals[b + nx]; corner[3] = vals[b + nx + 1];
      corner[4] = vals[b + nx * ny]; corner[5] = vals[b + nx * ny + 1]; corner[6] = vals[b + nx * ny + nx]; corner[7] = vals[b + nx * ny + nx + 1];
      let mask = 0;
      for (let c = 0; c < 8; c++) if (corner[c] < 0) mask |= 1 << c;
      if (mask === 0 || mask === 255) continue;
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (let e = 0; e < 12; e++) {
        const a = EDGE_A[e], q = EDGE_B[e];
        if (((mask >> a) & 1) === ((mask >> q) & 1)) continue;
        const t = corner[a] / (corner[a] - corner[q]);
        const ax = a & 1, ay = (a >> 1) & 1, az = a >> 2;
        sx += ax + ((q & 1) - ax) * t; sy += ay + (((q >> 1) & 1) - ay) * t; sz += az + ((q >> 2) - az) * t; n++;
      }
      vmap[i + cx * (j + cy * k)] = pos.length / 3;
      pos.push(ox + (i + sx / n) * cell, oy + (j + sy / n) * cell, oz + (k + sz / n) * cell);
    }
    const V = (i, j, k) => vmap[i + cx * (j + cy * k)];
    const d2 = (p, q) => (pos[p * 3] - pos[q * 3]) ** 2 + (pos[p * 3 + 1] - pos[q * 3 + 1]) ** 2 + (pos[p * 3 + 2] - pos[q * 3 + 2]) ** 2;
    const quad = (a, b, c, d, flip) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      if (flip) { const t = b; b = d; d = t; }
      if (d2(a, c) <= d2(b, d)) tris.push(a, b, c, a, c, d);
      else tris.push(a, b, d, b, c, d);
    };
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const b = i + nx * (j + ny * k), in0 = vals[b] < 0;
      if (i < cx && j > 0 && k > 0 && j < cy && k < cz && in0 !== (vals[b + 1] < 0)) quad(V(i, j - 1, k - 1), V(i, j, k - 1), V(i, j, k), V(i, j - 1, k), !in0);
      if (j < cy && i > 0 && k > 0 && i < cx && k < cz && in0 !== (vals[b + nx] < 0)) quad(V(i - 1, j, k - 1), V(i - 1, j, k), V(i, j, k), V(i, j, k - 1), !in0);
      if (k < cz && i > 0 && j > 0 && i < cx && j < cy && in0 !== (vals[b + nx * ny] < 0)) quad(V(i - 1, j - 1, k), V(i, j - 1, k), V(i, j, k), V(i - 1, j, k), !in0);
    }
    return { pos, tris };
  }

  function dropStrays(pos, tris) {
    const root = new Int32Array(pos.length / 3);
    for (let i = 0; i < root.length; i++) root[i] = i;
    const find = (i) => { while (root[i] !== i) { root[i] = root[root[i]]; i = root[i]; } return i; };
    for (let f = 0; f < tris.length; f += 3) {
      const a = find(tris[f]);
      root[find(tris[f + 1])] = a;
      root[find(tris[f + 2])] = a;
    }
    const parts = new Map();
    for (let f = 0; f < tris.length; f += 3) {
      const r = find(tris[f]);
      let p = parts.get(r);
      if (!p) parts.set(r, p = { n: 0, lo: 1e9, hi: -1e9 });
      p.n++;
      for (let k = 0; k < 3; k++) { const y = pos[tris[f + k] * 3 + 1]; p.lo = Math.min(p.lo, y); p.hi = Math.max(p.hi, y); }
    }
    let main = null;
    for (const p of parts.values()) if (!main || p.n > main.n) main = p;
    if (!main) return tris;
    const foot = main.lo + 0.08 * (main.hi - main.lo);
    const keep = [];
    for (let f = 0; f < tris.length; f += 3) {
      const p = parts.get(find(tris[f]));
      if (p === main || (p.lo <= foot && p.n >= main.n * 0.012)) keep.push(tris[f], tris[f + 1], tris[f + 2]);
    }
    return keep;
  }

  function shadeMesh(pos, tris, crease) {
    const nv = pos.length / 3, nf = tris.length / 3;
    const fn = new Float64Array(nf * 3), fu = new Float64Array(nf * 3), smooth = new Float64Array(nv * 3);
    const head = new Int32Array(nv).fill(-1), next = new Int32Array(nf * 3);
    for (let f = 0; f < nf; f++) {
      const a = tris[f * 3] * 3, b = tris[f * 3 + 1] * 3, c = tris[f * 3 + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
      const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
      fn[f * 3] = x; fn[f * 3 + 1] = y; fn[f * 3 + 2] = z;
      fu[f * 3] = x / l; fu[f * 3 + 1] = y / l; fu[f * 3 + 2] = z / l;
      for (let k = 0; k < 3; k++) {
        const v = tris[f * 3 + k];
        smooth[v * 3] += x; smooth[v * 3 + 1] += y; smooth[v * 3 + 2] += z;
        next[f * 3 + k] = head[v]; head[v] = f * 3 + k;
      }
    }
    for (let v = 0; v < nv; v++) {
      const l = Math.hypot(smooth[v * 3], smooth[v * 3 + 1], smooth[v * 3 + 2]) || 1;
      smooth[v * 3] /= l; smooth[v * 3 + 1] /= l; smooth[v * 3 + 2] /= l;
    }
    const curv = new Float64Array(nv), cn = new Int32Array(nv);
    for (let f = 0; f < nf; f++) for (let k = 0; k < 3; k++) {
      const a = tris[f * 3 + k], b = tris[f * 3 + ((k + 1) % 3)];
      const dx = pos[b * 3] - pos[a * 3], dy = pos[b * 3 + 1] - pos[a * 3 + 1], dz = pos[b * 3 + 2] - pos[a * 3 + 2], l = Math.hypot(dx, dy, dz) || 1;
      curv[a] -= (smooth[a * 3] * dx + smooth[a * 3 + 1] * dy + smooth[a * 3 + 2] * dz) / l; cn[a]++;
      curv[b] += (smooth[b * 3] * dx + smooth[b * 3 + 1] * dy + smooth[b * 3 + 2] * dz) / l; cn[b]++;
    }
    const outPos = [], outNor = [], outCurv = [], idx = new Uint32Array(tris.length);
    const cosC = Math.cos(crease);
    for (let v = 0; v < nv; v++) {
      const made = [];
      for (let c = head[v]; c >= 0; c = next[c]) {
        const f = (c / 3) | 0;
        let x = 0, y = 0, z = 0;
        for (let d = head[v]; d >= 0; d = next[d]) {
          const g = (d / 3) | 0;
          if (fu[f * 3] * fu[g * 3] + fu[f * 3 + 1] * fu[g * 3 + 1] + fu[f * 3 + 2] * fu[g * 3 + 2] >= cosC) { x += fn[g * 3]; y += fn[g * 3 + 1]; z += fn[g * 3 + 2]; }
        }
        const l = Math.hypot(x, y, z) || 1;
        x /= l; y /= l; z /= l;
        let id = -1;
        for (const m of made) if (m[0] * x + m[1] * y + m[2] * z > 0.998) { id = m[3]; break; }
        if (id < 0) {
          id = outPos.length / 3;
          outPos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
          outNor.push(x, y, z);
          outCurv.push(cn[v] ? curv[v] / cn[v] : 0);
          made.push([x, y, z, id]);
        }
        idx[c] = id;
      }
    }
    return { pos: outPos, nor: outNor, curv: outCurv, idx };
  }

  function meshSDF(shape, res, crease = 0.7) {
    const [hx, hy, hz] = shape.half;
    const cell = (Math.max(hx, hy, hz) * 2) / res;
    const nx = Math.ceil((hx * 2) / cell) + 3, ny = Math.ceil((hy * 2) / cell) + 3, nz = Math.ceil((hz * 2) / cell) + 3;
    const ox = -((nx - 1) * cell) / 2, oy = -((ny - 1) * cell) / 2, oz = -((nz - 1) * cell) / 2;
    const vals = new Float32Array(nx * ny * nz);
    const B = 3, shell = shape.amp + cell * 1.5, skip = shell + cell * 3.2;
    for (let bk = 0; bk < nz; bk += B) for (let bj = 0; bj < ny; bj += B) for (let bi = 0; bi < nx; bi += B) {
      const mid = shape.coarse(ox + (bi + 1) * cell, oy + (bj + 1) * cell, oz + (bk + 1) * cell);
      const far = Math.abs(mid) > skip;
      for (let k = bk; k < Math.min(bk + B, nz); k++) for (let j = bj; j < Math.min(bj + B, ny); j++) for (let i = bi; i < Math.min(bi + B, nx); i++) {
        let d = mid;
        if (!far) {
          const x = ox + i * cell, y = oy + j * cell, z = oz + k * cell;
          d = shape.coarse(x, y, z);
          if (Math.abs(d) <= shell) d = shape.fine(x, y, z, d);
        }
        vals[i + nx * (j + ny * k)] = d === 0 ? 1e-5 : d;
      }
    }
    const net = surfaceNets(vals, nx, ny, nz, ox, oy, oz, cell);
    const m = shadeMesh(net.pos, dropStrays(net.pos, net.tris), crease);
    const field = (x, y, z) => {
      const fx = Math.min(Math.max((x - ox) / cell, 0), nx - 1.001), fy = Math.min(Math.max((y - oy) / cell, 0), ny - 1.001), fz = Math.min(Math.max((z - oz) / cell, 0), nz - 1.001);
      const i = fx | 0, j = fy | 0, k = fz | 0, u = fx - i, v = fy - j, w = fz - k, b = i + nx * (j + ny * k), s = nx * ny;
      const a = vals[b] + (vals[b + 1] - vals[b]) * u, c = vals[b + nx] + (vals[b + nx + 1] - vals[b + nx]) * u;
      const e = vals[b + s] + (vals[b + s + 1] - vals[b + s]) * u, g = vals[b + s + nx] + (vals[b + s + nx + 1] - vals[b + s + nx]) * u;
      const l = a + (c - a) * v, m2 = e + (g - e) * v;
      return l + (m2 - l) * w;
    };
    const n = m.pos.length / 3, data = new Float32Array(n * 4);
    const rs = shape.aoScale || 1;
    const steps = [0.07 * rs, 0.17 * rs, 0.34 * rs], weights = [0.4, 0.35, 0.25];
    for (let i = 0; i < n; i++) {
      const px = m.pos[i * 3], py = m.pos[i * 3 + 1], pz = m.pos[i * 3 + 2], ux = m.nor[i * 3], uy = m.nor[i * 3 + 1], uz = m.nor[i * 3 + 2];
      let occ = 0;
      for (let s = 0; s < 3; s++) { const t = steps[s]; occ += weights[s] * clamp01((t - field(px + ux * t, py + uy * t, pz + uz * t)) / t); }
      data[i * 4] = clamp01(1 - occ * 1.2);
      data[i * 4 + 1] = Math.max(-1, Math.min(1, m.curv[i] * 3.2));
    }
    return finishGeo(m.pos, m.nor, data, m.idx);
  }

  function finishGeo(pos, nor, data, idx) {
    let minY = 1e9, maxY = -1e9, rad = 0, minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (let i = 0; i < pos.length; i += 3) {
      minX = Math.min(minX, pos[i]); maxX = Math.max(maxX, pos[i]); minY = Math.min(minY, pos[i + 1]); maxY = Math.max(maxY, pos[i + 1]);
      minZ = Math.min(minZ, pos[i + 2]); maxZ = Math.max(maxZ, pos[i + 2]); rad = Math.max(rad, Math.hypot(pos[i], pos[i + 2]));
    }
    for (let i = 0; i < pos.length / 3; i++) data[i * 4 + 2] = (pos[i * 3 + 1] - minY) / Math.max(1e-5, maxY - minY);
    return {
      pos: Float32Array.from(pos), nor: Float32Array.from(nor), data, idx: idx instanceof Uint32Array ? idx : Uint32Array.from(idx),
      smooth: weldedNormals(pos, idx), min: [minX, minY, minZ], max: [maxX, maxY, maxZ], radius: rad,
    };
  }

  function weldedNormals(pos, idx) {
    const n = pos.length / 3, at = new Int32Array(n), seen = new Map(), sum = new Float64Array(n * 3);
    const q = (v) => Math.round(v * 2000) + 4096;
    for (let i = 0; i < n; i++) {
      const key = (q(pos[i * 3]) * 8192 + q(pos[i * 3 + 1])) * 8192 + q(pos[i * 3 + 2]);
      let j = seen.get(key);
      if (j === undefined) seen.set(key, j = i);
      at[i] = j;
    }
    for (let f = 0; f < idx.length; f += 3) {
      const a = idx[f] * 3, b = idx[f + 1] * 3, c = idx[f + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
      const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (let k = 0; k < 3; k++) { const v = at[idx[f + k]] * 3; sum[v] += x; sum[v + 1] += y; sum[v + 2] += z; }
    }
    const unit = (a) => { for (let v = 0; v < n * 3; v += 3) { const l = Math.hypot(a[v], a[v + 1], a[v + 2]) || 1; a[v] /= l; a[v + 1] /= l; a[v + 2] /= l; } return a; };
    let m = unit(sum);
    for (let round = 0; round < 16; round++) {
      const acc = m.slice();
      for (let f = 0; f < idx.length; f += 3) {
        const a = at[idx[f]] * 3, b = at[idx[f + 1]] * 3, c = at[idx[f + 2]] * 3;
        for (let k = 0; k < 3; k++) { acc[a + k] += m[b + k] + m[c + k]; acc[b + k] += m[c + k] + m[a + k]; acc[c + k] += m[a + k] + m[b + k]; }
      }
      m = unit(acc);
    }
    const out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const v = at[i] * 3; out[i * 3] = m[v]; out[i * 3 + 1] = m[v + 1]; out[i * 3 + 2] = m[v + 2]; }
    return out;
  }

  const sdEllipsoid = (x, y, z, a, b, c) => {
    const k0 = Math.hypot(x / a, y / b, z / c), k1 = Math.hypot(x / (a * a), y / (b * b), z / (c * c));
    return k1 < 1e-9 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1;
  };
  const sdBoxR = (x, y, z, a, b, c, r) => {
    const qx = Math.abs(x) - a + r, qy = Math.abs(y) - b + r, qz = Math.abs(z) - c + r;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
  };
  function cutPlanes(R, count, support, lo, hi, upBias = 0) {
    const out = [];
    for (let i = 0; i < count; i++) {
      let n = randDir(R);
      if (i < upBias) n = v3.norm([n[0] * 0.5, Math.abs(n[1]) + 0.9, n[2] * 0.5]);
      out.push([n[0], n[1], n[2], support(n) * (lo + R() * (hi - lo))]);
    }
    return out;
  }
  const applyPlanes = (d, x, y, z, planes, k) => {
    for (let i = 0; i < planes.length; i++) { const p = planes[i]; d = smax(d, x * p[0] + y * p[1] + z * p[2] - p[3], k); }
    return d;
  };
  function makeStrata(R, y0, y1, thick, inset, groove) {
    const N = 1024, table = new Float32Array(N);
    const bounds = [];
    for (let y = y0; y < y1; ) { const t = thick * (0.4 + 1.3 * R() * R() + 0.3 * R()); bounds.push([y, y + t, R() < 0.3 ? inset * 0.05 : R() * inset]); y += t; }
    for (let i = 0; i < N; i++) {
      const y = y0 + ((y1 - y0) * i) / (N - 1);
      let v = 0;
      for (const [a, b, s] of bounds) {
        if (y >= a && y < b) v += s;
        const e = (y - a) / (thick * 0.11);
        v += groove * Math.exp(-e * e);
      }
      table[i] = v;
    }
    return (y) => { const f = clamp01((y - y0) / (y1 - y0)) * (N - 1.001), i = f | 0; return table[i] + (table[i + 1] - table[i]) * (f - i); };
  }
  function makeCracks(R, N, count, spread, width, depth, vertical = false) {
    const list = [];
    for (let i = 0; i < count; i++) {
      let n = randDir(R);
      if (vertical) n = v3.norm([n[0], n[1] * 0.18, n[2]]);
      list.push([n[0], n[1], n[2], (R() - 0.5) * 2 * spread, R() * 40]);
    }
    return (x, y, z) => {
      let s = 0;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        const raw = x * c[0] + y * c[1] + z * c[2] - c[3];
        if (Math.abs(raw) > 0.14 + width) continue;
        const t = Math.abs(raw + 0.11 * N.noise(x * 3.1 + c[4], y * 3.1, z * 3.1) + 0.035 * N.noise(x * 11 + c[4], y * 11, z * 11));
        if (t >= width) continue;
        s += depth * (1 - t / width) * sstep(-0.35, 0.25, N.noise(x * 1.7 + c[4] * 3, y * 1.7, z * 1.7));
      }
      return s;
    };
  }

  const supBox = (h) => (n) => Math.abs(n[0]) * h[0] + Math.abs(n[1]) * h[1] + Math.abs(n[2]) * h[2];
  const SHAPES = {
    boulder(R, N, F, i) {
      const ax = [0.9 + R() * 0.25, 0.56 + R() * 0.32 + (i % 3 === 2 ? 0.3 : 0), 0.72 + R() * 0.3];
      const planes = cutPlanes(R, 12, (n) => Math.hypot(n[0] * ax[0], n[1] * ax[1], n[2] * ax[2]), 0.68, 0.96, 2);
      const cracks = makeCracks(R, N, 3, 0.45, 0.05, 0.055);
      const o = R() * 50;
      const chips = cutPlanes(R, 10, (n) => Math.hypot(n[0] * ax[0], n[1] * ax[1], n[2] * ax[2]), 0.9, 0.98);
      const coarse = (x, y, z) => {
        const wx = x + 0.07 * N.noise(x * 1.4 + o, y * 1.4, z * 1.4), wy = y + 0.06 * N.noise(x * 1.4, y * 1.4 + o, z * 1.4), wz = z + 0.07 * N.noise(x * 1.4, y * 1.4, z * 1.4 + o);
        const d = applyPlanes(applyPlanes(sdEllipsoid(wx, wy, wz, ax[0], ax[1], ax[2]), wx, wy, wz, planes, 0.012), wx, wy, wz, chips, 0.006);
        return d + 0.13 * N.fbm(x * 1.7 + o, y * 1.7, z * 1.7, 2);
      };
      const fine = (x, y, z, d) => d + 0.065 * F(x * 2.4 + o, y * 2.4, z * 2.4) - 0.07 * (N.ridged(x * 3.1, y * 4.2 + o, z * 3.1, 3) - 0.4)
        + 0.022 * F(x * 7, y * 7 + o, z * 7, 0.18) + 0.022 * N.fbm(x * 8 + o, y * 8, z * 8, 3) + cracks(x, y, z);
      return { half: [1.32, ax[1] + 0.34, 1.2], coarse, fine, amp: 0.14 };
    },
    block(R, N, F) {
      const h = [0.72 + R() * 0.22, 0.42 + R() * 0.26, 0.55 + R() * 0.25];
      const planes = cutPlanes(R, 9, supBox(h), 0.66, 0.93);
      const cracks = makeCracks(R, N, 3, 0.4, 0.045, 0.05);
      const o = R() * 50;
      const chips = cutPlanes(R, 10, supBox(h), 0.9, 0.98);
      const coarse = (x, y, z) => {
        const wx = x + 0.05 * N.noise(x * 2 + o, y * 2, z * 2), wy = y + 0.05 * N.noise(x * 2, y * 2 + o, z * 2), wz = z + 0.05 * N.noise(x * 2, y * 2, z * 2 + o);
        const d = applyPlanes(applyPlanes(sdBoxR(wx, wy, wz, h[0], h[1], h[2], 0.05), wx, wy, wz, planes, 0.012), wx, wy, wz, chips, 0.006);
        return d + 0.055 * N.fbm(x * 2.2 + o, y * 2.2, z * 2.2, 2);
      };
      const fine = (x, y, z, d) => d + 0.07 * F(x * 2.7, y * 2.7 + o, z * 2.7) + 0.022 * F(x * 6.5 + o, y * 6.5, z * 6.5, 0.15) + 0.016 * N.fbm(x * 10, y * 10 + o, z * 10, 3) + cracks(x, y, z);
      return { half: [h[0] + 0.2, h[1] + 0.2, h[2] + 0.2], coarse, fine, amp: 0.1 };
    },
    slab(R, N, F) {
      const h = [1.0, 0.24 + R() * 0.12, 0.66 + R() * 0.16];
      const planes = cutPlanes(R, 8, supBox(h), 0.72, 0.95);
      for (const p of planes) { const n = v3.norm([p[0], p[1] * 0.25, p[2]]); p[0] = n[0]; p[1] = n[1]; p[2] = n[2]; p[3] = (Math.abs(n[0]) * h[0] + Math.abs(n[2]) * h[2]) * (0.68 + R() * 0.24); }
      const strata = makeStrata(R, -h[1] - 0.2, h[1] + 0.2, 0.11, 0.1, 0.035);
      const cracks = makeCracks(R, N, 4, 0.7, 0.045, 0.06, true);
      const o = R() * 50;
      const top = cutPlanes(R, 3, supBox(h), 0.8, 0.98, 3);
      const bx = (R() - 0.5) * 0.8, bz = (R() - 0.5) * 0.4, bw = 0.3 + R() * 0.3, bd = 0.22 + R() * 0.2, ba = R() * 3;
      const bc = Math.cos(ba), bs = Math.sin(ba);
      const coarse = (x, y, z) => {
        const yy = y - (y > 0 ? 0.11 * N.fbm(x * 1.5 + o, 2.2, z * 1.5, 2) : 0);
        let d = applyPlanes(applyPlanes(sdBoxR(x, yy, z, h[0], h[1], h[2], 0.04), x, yy, z, planes, 0.02), x, yy, z, top, 0.015);
        const px = x - bx, pz = z - bz;
        d = smin(d, sdBoxR(bc * px + bs * pz, yy - h[1] * 0.82, -bs * px + bc * pz, bw, 0.1, bd, 0.03), 0.015);
        return d + strata(y + 0.035 * N.noise(x * 1.3 + o, y, z * 1.3));
      };
      const fine = (x, y, z, d) => d + 0.06 * N.fbm(x * 2 + o, y * 4, z * 2, 3) + 0.035 * F(x * 3, y * 7, z * 3) - 0.03 * (N.ridged(x * 4.2, y * 4, z * 4.2 + o, 3) - 0.4)
        + 0.014 * N.fbm(x * 11, y * 11 + o, z * 11, 3) + cracks(x, y, z);
      return { half: [h[0] + 0.16, h[1] + 0.26, h[2] + 0.16], coarse, fine, amp: 0.1 };
    },
    outcrop(R, N, F, i) {
      const blocks = [];
      const sharp = i >= 3;
      const dipA = (i % 2 ? -1 : 1) * [0.15, 0.08, 0.45, 0.3, 0.4][i % 5];
      const wide = [1, 1.3, 1, 1.1, 0.95][i % 5], tall = [1.1, 0.62, 1, 1, 1.15][i % 5];
      const add = (cx, cy, cz, a, b, c) => {
        const yaw = (R() - 0.5) * (sharp ? 0.45 : 0.9), tilt = dipA + (R() - 0.5) * 0.14;
        cx *= Math.min(wide, 1.15); cy = -0.4 + (cy + 0.4) * tall - cx * Math.tan(dipA) * 0.35;
        a *= wide; b *= tall;
        if (sharp) { b *= 0.62; a *= 1.12; }
        blocks.push({ cx, cy, cz, a, b, c, cyw: Math.cos(yaw), syw: Math.sin(yaw), ct: Math.cos(tilt), st: Math.sin(tilt), planes: cutPlanes(R, 6, supBox([a, b, c]), 0.72, 0.96), r: Math.hypot(a, b, c) });
      };
      for (let k = 0; k < 4; k++) add(-0.62 + k * 0.42 + (R() - 0.5) * 0.2, -0.32 + R() * 0.1, (R() - 0.5) * 0.42, 0.22 + R() * 0.24, 0.28 + R() * 0.24, 0.3 + R() * 0.2);
      for (let k = 0; k < (i === 1 ? 2 : 3); k++) add(-0.4 + k * (0.32 + R() * 0.14) + (R() - 0.5) * 0.24, 0.02 + R() * 0.34, (R() - 0.5) * 0.3, 0.16 + R() * 0.24, 0.2 + R() * 0.3, 0.18 + R() * 0.2);
      if (i !== 1) add((R() - 0.5) * 0.7, 0.4 + R() * 0.2, (R() - 0.5) * 0.2, 0.14 + R() * 0.18, 0.14 + R() * 0.18, 0.16 + R() * 0.16);
      if (sharp) for (let k = 0; k < 4; k++) add((R() - 0.5) * 1.1, -0.1 + R() * 0.55, (R() - 0.5) * 0.35, 0.14 + R() * 0.2, 0.1 + R() * 0.08, 0.16 + R() * 0.16);
      const strata = makeStrata(R, -1.1, 1.2, sharp ? 0.09 : 0.19, sharp ? 0.024 : 0.03, sharp ? 0.013 : 0.017);
      const cracks = makeCracks(R, N, 7, 0.7, 0.035, 0.07, true);
      const o = R() * 50, dip = -Math.tan(dipA);
      const coarse = (x, y, z) => {
        const wx = x + 0.04 * N.noise(x * 2.3, y * 2.3, z * 2.3 + o), wz = z + 0.04 * N.noise(x * 2.3 + o, y * 2.3, z * 2.3);
        let d = 1e9;
        for (let k = 0; k < blocks.length; k++) {
          const B = blocks[k];
          const px = wx - B.cx, py = y - B.cy, pz = wz - B.cz;
          if (Math.sqrt(px * px + py * py + pz * pz) - B.r > d + 0.05) continue;
          const qx = B.cyw * px + B.syw * pz, qz = -B.syw * px + B.cyw * pz;
          const rx = B.ct * qx + B.st * py, ry = -B.st * qx + B.ct * py;
          d = smin(d, applyPlanes(sdBoxR(rx, ry, qz, B.a, B.b, B.c, sharp ? 0.004 : 0.02), rx, ry, qz, B.planes, sharp ? 0.002 : 0.01), sharp ? 0.006 : 0.022);
        }
        return d + strata(y + x * dip + 0.05 * N.noise(x * 1.5 + o, y, z * 1.5));
      };
      const fine = (x, y, z, d) => {
        const yw = y + x * dip;
        d += 0.042 * N.fbm(x * 2.6 + o, yw * 3.4, z * 2.6, 3) + 0.066 * F(x * 4.2, yw * 6, z * 4.2, 0.07) + 0.019 * F(x * 11 + o, y * 14, z * 11, 0.14);
        d -= 0.035 * (N.ridged(x * 5, y * 2.2 + o, z * 5, 3) - 0.4);
        return d + 0.012 * N.fbm(x * 18, y * 18, z * 18, 2) + cracks(x, y, z);
      };
      return { half: [1.45, 1.25, 1.05], coarse, fine, amp: 0.13, aoScale: 0.7 };
    },
    cliff(R, N, F, i) {
      const cols = [];
      const box = (cx, cy, cz, a, b, c, yaw, lean = 0) => cols.push({ cx, cy, cz, a, b, c, cyw: Math.cos(yaw), syw: Math.sin(yaw), ct: Math.cos(lean), st: Math.sin(lean) });
      const stems = [];
      for (let x = -0.84; x <= 0.84; x += 0.11 + R() * 0.08) {
        const edge = Math.max(0, Math.abs(x) - 0.45);
        stems.push({ x, top: 0.2 + 0.62 * N.noise(x * 2.1 + i * 7, 0.5, 0.5) + 0.22 * N.noise(x * 6.3, i * 3 + 0.5, 1.5) + (R() - 0.5) * 0.34 - 1.7 * edge * edge });
      }
      for (let pass = 0; pass < 2; pass++) for (let k = 0; k < stems.length; k++) {
        const l = stems[k - 1] ? stems[k - 1].top : -1, r = stems[k + 1] ? stems[k + 1].top : -1;
        stems[k].top = Math.min(stems[k].top, Math.max(l, r) + 0.11);
      }
      for (const { x, top } of stems) box(x, (top - 0.7) / 2, (R() - 0.5) * 0.2, (top > 0.4 ? 0.13 : 0.1) + R() * 0.07, Math.max(0.15, (top + 0.7) / 2), 0.11 + R() * 0.14, (R() - 0.5) * 0.45, (R() - 0.5) * 0.1);
      const skyline = (x) => {
        let k = 0;
        while (k < stems.length - 1 && stems[k + 1].x < x) k++;
        const a = stems[k], b = stems[Math.min(k + 1, stems.length - 1)], t = clamp01((x - a.x) / (b.x - a.x || 1));
        return a.top + (b.top - a.top) * sstep(0.25, 0.75, t);
      };
      box(0, -0.3, -0.04, 0.82, 0.5, 0.17, 0);
      for (let k = 0; k < 9; k++) box((R() - 0.5) * 1.8, -0.62 + R() * 0.12, (R() < 0.5 ? -1 : 1) * (0.15 + R() * 0.12), 0.05 + R() * 0.09, 0.05 + R() * 0.09, 0.05 + R() * 0.08, R() * 3, (R() - 0.5) * 0.9);
      const strata = makeStrata(R, -0.75, 0.85, 0.17, 0.038, 0.014);
      const cracks = makeCracks(R, N, 14, 0.85, 0.02, 0.034, true);
      const o = R() * 50;
      const coarse = (x, y, z) => {
        const wx = x + 0.04 * N.noise(x * 5, y * 5, z * 5 + o), wz = z + 0.07 * N.noise(x * 3.5 + o, y * 2, z * 3.5);
        let d = 1e9;
        for (let k = 0; k < cols.length; k++) {
          const B = cols[k];
          const px = wx - B.cx, py = y - B.cy;
          if (Math.abs(px) - B.a - B.b - B.c > d + 0.05) continue;
          const pz = wz - B.cz;
          const qx = B.cyw * px + B.syw * pz, qz = -B.syw * px + B.cyw * pz;
          d = smin(d, sdBoxR(B.ct * qx + B.st * py, -B.st * qx + B.ct * py, qz, B.a, B.b, B.c, 0.016), 0.034);
        }
        const sky = skyline(x);
        d = smin(d, Math.max(Math.abs(x) - 0.76, Math.abs(wz + 0.03) - 0.12, y - (sky - 0.11), -y - 0.6), 0.04);
        d = smax(d, y - (sky + 0.055 * N.noise(x * 6 + o, 0.3, z * 6) - 0.25 * z * z * 4), 0.03);
        return d + strata(y + 0.05 * N.noise(x * 2.2 + o, y * 1.5, z * 2.2) + 0.07 * x) * sstep(0.05, 0.45, sky - y);
      };
      const fine = (x, y, z, d) => {
        const yw = y + 0.07 * x;
        d += 0.045 * N.fbm(x * 5 + o, yw * 4, z * 5, 3) + 0.018 * F(x * 6, yw * 5, z * 6, 0.22) + 0.012 * F(x * 19 + o, y * 21, z * 19, 0.2);
        return d - 0.028 * (N.ridged(x * 8, y * 2.5 + o, z * 8, 3) - 0.4) * 0.8 + cracks(x, y, z) * 0.75;
      };
      return { half: [1.1, 0.86, 0.46], coarse, fine, amp: 0.095, aoScale: 0.4 };
    },
    stone(R, N, F, i) {
      const h = [0.82 + R() * 0.2, 0.45 + R() * 0.25, 0.6 + R() * 0.25];
      const planes = cutPlanes(R, 8, supBox(h), 0.6, 0.9);
      const o = R() * 50, round = 0.12 + (i % 2) * 0.16;
      const chips = cutPlanes(R, 10, (n) => supBox([h[0] - round, h[1] - round, h[2] - round])(n) + round, 0.9, 0.98);
      const coarse = (x, y, z) => applyPlanes(applyPlanes(sdBoxR(x, y, z, h[0], h[1], h[2], round), x, y, z, planes, 0.012), x, y, z, chips, 0.008)
        + 0.1 * N.fbm(x * 1.8 + o, y * 1.8, z * 1.8, 2);
      const fine = (x, y, z, d) => d + 0.075 * F(x * 2.6, y * 2.6 + o, z * 2.6) + 0.02 * N.fbm(x * 8, y * 8, z * 8 + o, 2);
      return { half: [h[0] + 0.2, h[1] + 0.2, h[2] + 0.2], coarse, fine, amp: 0.08 };
    },
    scree(R, N, F) {
      const h = [0.85 + R() * 0.2, 0.3 + R() * 0.35, 0.5 + R() * 0.35];
      const planes = cutPlanes(R, 7, supBox(h), 0.52, 0.86);
      const o = R() * 50;
      const coarse = (x, y, z) => applyPlanes(sdBoxR(x, y, z, h[0], h[1], h[2], 0.08), x, y, z, planes, 0.03);
      const fine = (x, y, z, d) => d + 0.09 * N.noise(x * 2.4 + o, y * 2.4, z * 2.4) + 0.05 * F(x * 3, y * 3 + o, z * 3);
      return { half: [h[0] + 0.16, h[1] + 0.16, h[2] + 0.16], coarse, fine, amp: 0.12 };
    },
  };

  function columnsGeo(seed) {
    const R = FX.rng(seed * 911 + 5), N = makeNoise(seed + 3);
    const pos = [], tris = [], ao = [], id = [];
    const r = [0.128, 0.108, 0.15][(seed - 41) % 3] || 0.122;
    const clusterX = (R() - 0.5) * 0.18, clusterZ = (R() - 0.5) * 0.14;
    const cells = new Map();
    const dir = R() * 6.283, gx = Math.cos(dir), gz = Math.sin(dir) * 0.6;
    for (let q = -11; q <= 11; q++) for (let s = -11; s <= 11; s++) {
      const x = r * 1.74 * (q + s * 0.5), z = r * 1.5 * s;
      const d = Math.hypot(x * 0.95, z * 1.55);
      if (d > 0.9 + 0.3 * N.noise(q * 0.45, s * 0.45, 0.3)) continue;
      const h = Math.max(0.1, 0.72 + 0.55 * (x * gx + z * gz) + 0.75 * N.noise(x * 1.7 + 3.1, z * 1.7, 1.7) + (R() - 0.5) * 0.2 - 1.6 * Math.max(0, d - 0.68));
      const outer = d + 0.18 * N.noise(q * 0.7, s * 0.7, 4.5);
      const hh = outer > 0.56 ? Math.max(0.06, Math.min(h, 0.12 + 0.42 * R() * R() + 0.9 * Math.max(0, 0.78 - outer))) : h;
      cells.set(q + ',' + s, { q, s, x, z, h: hh });
    }
    let tone = 0.5;
    const vert = (x, y, z, a) => { pos.push(x, y, z); ao.push(a); id.push(tone); return pos.length / 3 - 1; };
    const NEXT = [[0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1], [1, 0]];
    const prism = (corners, rings, place, shade, jag) => {
      const lip = [], foot = [];
      for (let k = 0; k < 6; k++) {
        const k2 = (k + 1) % 6, A = corners[k], B = corners[k2];
        let prev = null;
        for (let i = 0; i < rings.length; i++) {
          const [y, scale] = rings[i];
          const ya = y + (i >= rings.length - 2 ? jag[k] : 0), yb = y + (i >= rings.length - 2 ? jag[k2] : 0);
          const swell = 1.0 + 0.09 * N.noise(y * 5, k * 1.7, A[0] * 40);
          const a = vert(...place(A[0] * scale, ya, A[1] * scale, y), shade(y, k));
          const m = vert(...place((A[0] + B[0]) * 0.5 * scale * swell, (ya + yb) * 0.5, (A[1] + B[1]) * 0.5 * scale * swell, y), shade(y, k));
          const b = vert(...place(B[0] * scale, yb, B[1] * scale, y), shade(y, k));
          if (prev) tris.push(prev[0], a, m, prev[0], m, prev[1], prev[1], m, b, prev[1], b, prev[2]);
          else foot.push(a, m);
          prev = [a, m, b];
        }
        lip.push(prev[0], prev[1]);
      }
      return { lip, foot };
    };
    const cap = (lip, up, light) => {
      let cx = 0, cy = 0, cz = 0;
      for (const i of lip) { cx += pos[i * 3] / lip.length; cy += pos[i * 3 + 1] / lip.length; cz += pos[i * 3 + 2] / lip.length; }
      const bulge = (R() - 0.4) * 0.05;
      const mid = vert(cx + (R() - 0.5) * r * 0.5 + up[0] * bulge, cy + up[1] * bulge, cz + (R() - 0.5) * r * 0.5 + up[2] * bulge, light * 0.95);
      const rim = lip.map((i) => vert(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], light));
      for (let k = 0; k < rim.length; k++) tris.push(rim[k], mid, rim[(k + 1) % rim.length]);
    };
    const hexagon = (rr) => {
      const out = [];
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + Math.PI / 6 + (R() - 0.5) * 0.18, d = rr * (0.92 + R() * 0.12);
        out.push([Math.cos(a) * d, Math.sin(a) * d]);
      }
      return out;
    };
    let tallest = 0.1;
    for (const c of cells.values()) {
      tone = 0.02 + 0.98 * R();
      tallest = Math.max(tallest, c.h);
      const corners = hexagon(r * (0.93 + R() * 0.06));
      const tiltX = (R() - 0.5) * 0.9, tiltZ = (R() - 0.5) * 0.9, leanX = clusterX + (R() - 0.5) * 0.05, leanZ = clusterZ + (R() - 0.5) * 0.05;
      const around = NEXT.map(([dq, ds]) => cells.get((c.q + dq) + ',' + (c.s + ds))?.h ?? -1);
      const joints = [];
      for (let y = -0.55 + R() * 0.3; y < c.h - 0.08; y += 0.2 + R() * 0.45) joints.push(y);
      const rings = [[-0.6, 1]];
      for (const y of joints) { if (y <= -0.56) continue; rings.push([y - 0.022, 1], [y, 0.86 + R() * 0.06], [y + 0.022, 0.99 - R() * 0.06]); }
      rings.push([c.h - 0.035, 1], [c.h, 0.9]);
      const place = (dx, y, dz, level) => {
        const top = level > c.h - 0.05 ? dx * tiltX + dz * tiltZ : 0;
        const ja = 0.012 * N.noise((c.x + dx) * 9, y * 7, (c.z + dz) * 9);
        return [c.x + dx + ja + leanX * y, y + top, c.z + dz + ja + leanZ * y];
      };
      const shade = (y, k) => (0.55 + 0.45 * sstep(-0.3, 0.35, y)) * (y < around[k] ? 0.42 + 0.4 * sstep(around[k] - 0.3, around[k], y) : 1);
      const rough = R() < 0.3 ? 0.2 : 0.08;
      const jag = corners.map(() => (R() - 0.5) * rough);
      cap(prism(corners, rings, place, shade, jag).lip, [0, 1, 0], 1);
    }
    const ground = -0.6 + 0.2 * (tallest + 0.6);
    const edge = [...cells.values()].filter((c) => NEXT.some(([dq, ds]) => !cells.has((c.q + dq) + ',' + (c.s + ds))));
    for (let i = 0; i < 34 && edge.length; i++) {
      tone = 0.02 + 0.98 * R();
      const c = edge[Math.floor(R() * edge.length)];
      const out = Math.hypot(c.x, c.z) || 1, reach = r * (0.9 + R() * R() * 3.8);
      const x = c.x + (c.x / out) * reach, z = c.z + (c.z / out) * reach;
      const rr = r * (0.55 + R() * 0.42), len = rr * (1.2 + R() * 2.4);
      const yaw = R() * 6.283, dip = (R() - 0.5) * 0.5;
      const ax = [Math.cos(yaw) * Math.cos(dip), Math.sin(dip), Math.sin(yaw) * Math.cos(dip)];
      const bx = [-Math.sin(yaw), 0, Math.cos(yaw)], by = v3.cross(bx, ax);
      const cy = ground + rr * (0.35 + R() * 0.3) + (i < 12 ? rr * 0.7 * R() : 0);
      const place = (dx, y, dz) => [x + ax[0] * y + bx[0] * dx + by[0] * dz, cy + ax[1] * y + bx[1] * dx + by[1] * dz, z + ax[2] * y + bx[2] * dx + by[2] * dz];
      const corners = hexagon(rr), rings = [[-len / 2, 0.9], [-len / 2 + 0.02, 1], [len / 2 - 0.02, 1], [len / 2, 0.9]];
      const jag = corners.map(() => (R() - 0.5) * 0.07);
      const shade = () => 0.72;
      const ends = prism(corners, rings, place, shade, jag);
      cap(ends.lip, ax, 0.8);
      const base = ends.foot.map((j) => vert(pos[j * 3], pos[j * 3 + 1], pos[j * 3 + 2], 0.8));
      const hub = vert(...place(0, -len / 2, 0), 0.75);
      for (let k = 0; k < base.length; k++) tris.push(base[(k + 1) % base.length], hub, base[k]);
    }
    const m = shadeMesh(pos, tris, 0.6);
    const n = m.pos.length / 3, data = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) data[i * 4 + 1] = Math.max(-1, Math.min(1, m.curv[i] * 2.4));
    for (let c = 0; c < tris.length; c++) { data[m.idx[c] * 4] = ao[tris[c]]; data[m.idx[c] * 4 + 3] = id[tris[c]]; }
    return finishGeo(m.pos, m.nor, data, m.idx);
  }

  const RES = { boulder: 68, block: 54, slab: 60, outcrop: 96, cliff: 112, stone: 24, scree: 12 };
  const VARIANTS = { boulder: 6, block: 4, slab: 3, outcrop: 5, cliff: 3, stone: 6, scree: 8, columns: 3 };
  const GEO = new Map();
  const PLACE_R = {
    boulder: [[1.0585, 1.084, 1.1625, 1.0435, 1.0266, 1.017], [1.0548, 1.0766, 1.129, 1.0305, 1.016, 0.9975]],
    block: [[1.0292, 0.9402, 0.9185, 1.0822], [1.0184, 0.9151, 0.8968, 1.0637]],
    stone: [[1.1526, 1.0555, 1.2627, 1.1407, 1.2221, 1.1143], [1.1318, 1.0562, 1.2258, 1.116, 1.183, 1.0821]],
  };
  function rockGeo(kind, i, lod = 0) {
    const key = `${kind}/${i}/${lod}`;
    let g = GEO.get(key);
    if (g) return g;
    if (kind === 'columns') g = columnsGeo(41 + i);
    else {
      const make = SHAPES[kind];
      if (!make) throw new Error(`rocks: unknown kind "${kind}" (have: ${Object.keys(VARIANTS).join(', ')})`);
      const seed = 1009 * (Object.keys(SHAPES).indexOf(kind) + 1) + i * 131;
      const shape = make(FX.rng(seed), makeNoise(seed), makeFacets(seed), i);
      g = meshSDF(shape, Math.max(10, Math.round(RES[kind] * (lod ? 0.46 : 1))), kind === 'scree' ? 0.6 : 0.55);
    }
    GEO.set(key, g);
    return g;
  }

  class Batch {
    constructor(G, attribs, idx, inst) {
      const gl = G.gl;
      this.G = G;
      this.vao = gl.createVertexArray();
      gl.bindVertexArray(this.vao);
      let loc = 0;
      for (const [data, size] of attribs) {
        const b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
        loc++;
      }
      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      this.indexCount = idx.length;
      this.stride = inst.reduce((a, b) => a + b, 0);
      this.ibuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.ibuf);
      let off = 0;
      for (const size of inst) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, this.stride * 4, off * 4);
        gl.vertexAttribDivisor(loc, 1);
        off += size;
        loc++;
      }
      gl.bindVertexArray(null);
      this.list = [];
      this.dirty = true;
    }
    push(values) { this.list.push(values); this.dirty = true; }
    clear() { this.list.length = 0; this.dirty = true; }
    get triangles() { return (this.indexCount / 3) * this.list.length; }
    destroy() {
      const gl = this.G.gl;
      gl.bindVertexArray(this.vao);
      for (let i = 0; i < 12; i++) { const b = gl.getVertexAttrib(i, gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING); if (b) gl.deleteBuffer(b); }
      gl.deleteBuffer(gl.getParameter(gl.ELEMENT_ARRAY_BUFFER_BINDING));
      gl.bindVertexArray(null);
      gl.deleteVertexArray(this.vao);
    }
    upload() {
      if (!this.dirty) return;
      const data = new Float32Array(this.list.length * this.stride);
      this.list.forEach((v, i) => data.set(v, i * this.stride));
      const gl = this.G.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.ibuf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      this.dirty = false;
    }
    draw(prog, uniforms) {
      if (!this.list.length) return;
      this.upload();
      const G = this.G, gl = G.gl;
      G.use(prog, uniforms);
      gl.bindVertexArray(this.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_INT, 0, this.list.length);
      gl.bindVertexArray(null);
    }
  }

  const GROUND = `
uniform sampler2D uKNear, uKFar;
uniform vec3 uKNearMap, uKFarMap;
uniform vec2 uKGround;
float kTexH(sampler2D s, vec3 m, vec2 xz){
  ivec2 size = textureSize(s, 0);
  vec2 t = (xz - m.xy) / m.z * vec2(size) - 0.5;
  ivec2 i = ivec2(floor(t)); vec2 f = t - vec2(i); ivec2 lim = size - 1;
  float a = texelFetch(s, clamp(i, ivec2(0), lim), 0).r, b = texelFetch(s, clamp(i + ivec2(1, 0), ivec2(0), lim), 0).r;
  float c = texelFetch(s, clamp(i + ivec2(0, 1), ivec2(0), lim), 0).r, d = texelFetch(s, clamp(i + ivec2(1, 1), ivec2(0), lim), 0).r;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float kGroundH(vec2 xz){
  if (uKGround.x < 0.5) return uKGround.y;
  vec2 q = abs((xz - uKNearMap.xy) / uKNearMap.z - 0.5) * 2.0;
  float w = smoothstep(0.86, 0.97, max(q.x, q.y));
  if (w <= 0.0) return kTexH(uKNear, uKNearMap, xz);
  if (w >= 1.0) return kTexH(uKFar, uKFarMap, xz);
  return mix(kTexH(uKNear, uKNearMap, xz), kTexH(uKFar, uKFarMap, xz), w);
}
`;

  const SHADING = `
#include <noisetex>
uniform vec3 uKDirt;
uniform float uKEmit;
const mat3 kRot = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);
float kNa(vec3 q){ return (textureLod(uNoise, q * 0.25, 0.0).b - 0.5) * 1.5; }
float kN(vec3 q){ return kNa(kRot * q); }
float kV1(float x, int row){ float i = floor(x), f = x - i; return mix(hashI3(ivec3(int(i), row, 5)).x, hashI3(ivec3(int(i) + 1, row, 5)).x, f * f * (3.0 - 2.0 * f)); }
Surface kDetail(int m, vec3 p, vec3 ng, float scale, vec3 dpdx, vec3 dpdy){
  float k = 1.0 / (uMatInfo[m].x * scale);
  vec3 w = pow(abs(ng), vec3(4.0)); w /= w.x + w.y + w.z;
  w = max(w - 0.03, 0.0); w /= w.x + w.y + w.z;
  Surface r = Surface(vec3(0.0), vec3(0.0), 0.0, 0.0, 0.0, 0.0);
  if (w.x > 0.0){ Surface s = fxTexel(m, p.zy * k + 0.37, dpdx.zy * k, dpdy.zy * k); r.albedo += s.albedo * w.x; r.height += s.height * w.x; r.ao += s.ao * w.x; r.n += vec3(s.n.z * ng.x, s.n.y + ng.y, s.n.x + ng.z) * w.x; }
  if (w.y > 0.0){ Surface s = fxTexel(m, p.xz * k + 0.71, dpdx.xz * k, dpdy.xz * k); r.albedo += s.albedo * w.y; r.height += s.height * w.y; r.ao += s.ao * w.y; r.n += vec3(s.n.x + ng.x, s.n.z * ng.y, s.n.y + ng.z) * w.y; }
  if (w.z > 0.0){ Surface s = fxTexel(m, p.xy * k + 0.13, dpdx.xy * k, dpdy.xy * k); r.albedo += s.albedo * w.z; r.height += s.height * w.z; r.ao += s.ao * w.z; r.n += vec3(s.n.x + ng.x, s.n.y + ng.y, s.n.z * ng.z) * w.z; }
  r.n = normalize(r.n);
  return r;
}
void kFace(inout Surface s, vec3 v){
  float nv = dot(s.n, v);
  if (nv < 0.08) s.n = normalize(s.n + v * (0.08 - nv));
}
void kCalm(inout Surface s){
  vec3 dx = dFdx(s.n), dy = dFdy(s.n);
  float a = s.rough * s.rough;
  s.rough = sqrt(sqrt(min(a * a + min(0.5 * (dot(dx, dx) + dot(dy, dy)), 0.18), 1.0)));
}
void kCover(inout Surface s, vec3 p, vec3 ng, vec3 ns, int cm, float amt, float cavity, float hg, vec3 dpdx, vec3 dpdy){
  if (amt <= 0.0) return;
  float n1 = kN(p * 1.35 + 17.0), n2 = kN(p * 6.5);
  float up = mix(ng.y, s.n.y, 0.45), face = ng.y;
  float creep = 0.0, snow = 0.0;
  vec3 rough_ = vec3(0.55, 0.3, 0.5);
#ifdef MAT_MOSS
  if (cm == MAT_MOSS) creep = 0.4;
#endif
#ifdef MAT_SNOW
  if (cm == MAT_SNOW){ snow = 1.0; face = ns.y; up = ns.y; rough_ = vec3(0.08, 0.1, 0.05); }
#endif
  float k = up + n1 * rough_.x + n2 * rough_.y + cavity * creep - (s.height - 0.5) * rough_.z + (1.0 - smoothstep(0.0, 0.55, hg)) * 0.3 * amt - (1.0 - creep * 2.5) * (1.0 - smoothstep(0.25, 0.6, face)) * 0.35;
  k += kN(p * 0.6 + 9.0) * (creep > 0.0 ? 1.25 : snow > 0.0 ? 0.06 : 0.3) - (creep > 0.0 ? 0.24 : 0.0);
  if (creep > 0.0) k += kN(p * 23.0) * 0.1;
  if (snow > 0.0) k += kN(p * 23.0) * 0.025 + max(cavity, 0.0) * 0.8 * smoothstep(0.45, 0.7, ns.y);
  float lo = 1.08 - amt * 0.95, hi = 1.26 - amt * 0.8;
  if (snow > 0.0){ lo = 0.92 - amt * 0.38; hi = lo + 0.1; }
  float mask = smoothstep(lo, hi, k);
  if (mask <= 0.001 && k < lo - 0.25) return;
  float big = kN(p * 0.7 + 3.0);
#ifdef MAT_MOSS
  if (cm == MAT_MOSS){
    float halo = smoothstep(lo - 0.25, lo + 0.05, k) * (1.0 - mask);
    s.albedo = mix(s.albedo, s.albedo * vec3(0.6, 0.63, 0.42), halo * 0.85);
  }
#endif
  if (snow > 0.0){
    float under = smoothstep(lo - 0.12, lo, k) * (1.0 - mask);
    s.albedo *= 1.0 - 0.18 * under;
    s.ao *= 1.0 - 0.18 * under;
  }
  if (mask <= 0.001) return;
  Surface c = fxTriplanar(cm, p, ng, 0.8, dpdx, dpdy);
  float depth = smoothstep(lo, lo + 0.22, k);
  vec3 side = normalize(vec3(ns.x, 0.0, ns.z) + vec3(1e-4, 0.0, 0.0));
#ifdef MAT_MOSS
  if (cm == MAT_MOSS){
    c.albedo *= mix(vec3(0.78, 0.66, 0.5), vec3(0.62, 0.74, 0.72), smoothstep(-0.2, 0.2, big + 0.4 * n2)) * 0.92;
    c.albedo = mix(c.albedo, vec3(0.075, 0.055, 0.025), smoothstep(0.12, 0.35, n1 * n2 * 6.0 + big * 0.5) * 0.6);
    vec3 heap = vec3(kN(p * 11.0), kN(p * 11.0 + 31.0), kN(p * 11.0 + 57.0));
    c.n = normalize(mix(c.n + heap * 0.4, side + vec3(0.0, 0.3, 0.0), (1.0 - depth) * 0.4));
    c.ao *= 1.0 - 0.3 * saturate(-heap.y * 2.5);
  } else
#endif
  c.albedo *= 1.0 + mix(0.25, 0.08, snow) * big;
#ifdef MAT_SAND
  if (cm == MAT_SAND) c.albedo *= vec3(0.92, 0.82, 0.7);
#endif
  if (snow > 0.0){
    c.n = normalize(c.n - ng + normalize(mix(mix(ns, ng, 0.4), vec3(0.0, 1.0, 0.0), 0.3)));
    c.n = normalize(mix(c.n, side + vec3(0.0, 0.25, 0.0), (1.0 - depth) * 0.65));
    c.ao = mix(c.ao * 0.82, 1.0, depth);
  }
  s = fxBlend(s, c, mask);
}
void kContact(inout Surface s, vec3 p, float hg, float dirt, float size){
  float splash = 1.0 - smoothstep(0.0, 0.14 + 0.12 * clamp(size, 0.0, 2.0), hg + 0.09 * kN(p * 3.7));
  s.albedo = mix(s.albedo, s.albedo * 0.45 + uKDirt * 0.55, splash * dirt);
  s.rough = mix(s.rough, 0.92, splash * dirt * 0.6);
  s.ao *= mix(0.3, 1.0, smoothstep(-0.05, 0.12 + 0.3 * clamp(size, 0.1, 2.0), hg));
}
`;

  const ROCK_VERTEX = `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec4 aData;
layout(location = 3) in vec3 aSmooth;
layout(location = 4) in vec4 iPos;
layout(location = 5) in vec4 iRot;
layout(location = 6) in vec4 iAxis;
layout(location = 7) in vec4 iLook;
layout(location = 8) in vec4 iTint;
layout(location = 9) in vec4 iMore;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void kTransform(out vec3 wp, out vec3 wn){
  wp = qrot(iRot, aPos * iAxis.xyz * iPos.w) + iPos.xyz;
  wn = normalize(qrot(iRot, aNor / iAxis.xyz));
  float up = normalize(qrot(iRot, aSmooth / iAxis.xyz)).y;
  wp.y += iMore.z * smoothstep(0.55, 0.92, up) * 0.85;
}
`;

  const ROCK_VS = `
#include <camera>
${ROCK_VERTEX}
out vec3 vPos, vNor, vSmooth;
out vec4 vData;
out vec3 vLocal;
flat out vec4 vLook, vTint, vMore;
flat out float vSeed;
void main(){
  vec3 wp, wn; kTransform(wp, wn);
  vPos = wp; vNor = wn; vData = aData; vLocal = aPos * iAxis.xyz * iPos.w; vLook = iLook; vTint = iTint; vMore = iMore; vSeed = iAxis.w;
  vSmooth = qrot(iRot, aSmooth / iAxis.xyz);
  gl_Position = uViewProj * vec4(wp, 1.0);
}`;

  const ROCK_FS = `
#include <worldlight>
${GROUND}
${SHADING}
in vec3 vPos, vNor, vSmooth;
in vec4 vData;
in vec3 vLocal;
flat in vec4 vLook, vTint, vMore;
flat in float vSeed;
out vec4 o;
void main(){
  vec3 ng = normalize(vNor), ns = normalize(vSmooth);
  if (!gl_FrontFacing){ ng = -ng; ns = -ns; }
  vec3 v = normalize(uCamPos - vPos);
  vec3 dpdx = dFdx(vPos), dpdy = dFdy(vPos);
  int mat = int(vLook.x + 0.5);
  float col_ = vData.w;
  vec3 tp = vPos + vec3(vSeed * 13.7, vSeed * 5.3, vSeed * 9.1) + vec3(col_ * 31.0, col_ * 17.0, col_ * 23.0);
  float ts = vMore.y;
  Surface s = fxTriplanar(mat, tp, ng, ts, dpdx, dpdy);
  float dist = length(uCamPos - vPos);
  float close = 1.0 - smoothstep(9.0, 30.0, dist);
  if (close > 0.0){
    Surface d = kDetail(mat, tp, ng, ts * 0.23, dpdx, dpdy);
    s.n = normalize(s.n + (d.n - ng) * mix(0.6, 0.22, saturate(vLook.w * 4.0)) * close);
    s.albedo *= mix(1.0, clamp(luma(d.albedo) / max(luma(s.albedo), 0.03), 0.65, 1.5), 0.4 * close);
    s.ao *= mix(1.0, d.ao, 0.45 * close);
  }
  if (col_ <= 0.0 && vMore.w > 0.35){
    vec4 form = vec4(2.3, 1.15, 0.16, 0.05); float soft = 0.55;
#ifdef MAT_SANDSTONE
    if (mat == MAT_SANDSTONE){ form = vec4(2.7, 0.62, 0.2, 0.035); soft = 0.6; }
#endif
#ifdef MAT_LIMESTONE
    if (mat == MAT_LIMESTONE){ form = vec4(2.0, 0.55, 0.15, 0.04); soft = 0.5; }
#endif
#ifdef MAT_SLATE
    if (mat == MAT_SLATE){ form = vec4(1.5, 0.2, 0.08, 0.012); soft = 0.1; }
#endif
#ifdef MAT_VBASALT
    if (mat == MAT_VBASALT){ form = vec4(1.7, 1.0, 0.13, 0.03); soft = 0.3; }
#endif
    form *= clamp(0.35 + 0.16 * vMore.w, 0.3, 1.25);
    float split = smoothstep(0.35, 1.0, vMore.w);
#ifdef ROCK_SPLIT
    split *= ROCK_SPLIT;
#endif
    fxFracture(s, vTint.a > 0.0 ? vLocal + vSeed * 19.0 : tp, ng, form, soft, split, uWSunDir, dpdx, dpdy);
  }
  float m1 = kN(tp * 0.45) * 0.75 + kN(tp * 0.127 + 3.1) * 0.6, m2 = kN(tp * 1.7 + 7.0);
  s.albedo *= max(1.0 + 0.55 * m1 + 0.25 * m2, 0.35);
  float iron = smoothstep(0.1, 0.42, kN(tp * 0.33 + 3.0)), rust = 0.55;
#ifdef MAT_SNOW
  if (int(vLook.y + 0.5) == MAT_SNOW) rust = 0.15;
#endif
  s.albedo = mix(s.albedo, s.albedo * vec3(1.35, 0.93, 0.64), iron * 0.55 * (rust / 0.55));
  float pale = smoothstep(0.18, 0.45, kN(tp * 0.8 + 41.0) + 0.4 * kN(tp * 5.0));
  s.albedo = mix(s.albedo, vec3(luma(s.albedo)) * vec3(1.25, 1.25, 1.18) + 0.02, pale * 0.45);
  if (vTint.a != 0.0){
    float bedrock = vTint.a < 0.0 ? 1.0 : 0.0;
    float h = mix(vLocal.y + vSeed * 9.0, vPos.y, bedrock);
    float yy = h * 2.6 + 0.19 * mix(vLocal.x, vPos.x, bedrock) + 1.3 * kN(tp * 0.2) + 0.5 * kN(tp * 0.8) + 0.18 * kN(tp * 3.0);
    float a = kV1(yy * 0.7, 3), b = kV1(yy * 2.1, 11), c = kV1(yy * 7.3, 5);
    vec3 band = mix(vec3(0.82, 0.72, 0.66), vec3(1.16, 1.07, 0.94), smoothstep(0.25, 0.75, a));
    band = mix(band, vec3(1.1, 0.85, 0.68), smoothstep(0.55, 0.85, b) * 0.8);
    band = mix(band, vec3(1.22, 1.17, 1.08), smoothstep(0.68, 0.88, kV1(yy * 1.3, 23)) * 0.8);
    float patchy = smoothstep(-0.22, 0.2, kN(tp * 0.31 + 11.0));
    s.albedo *= mix(vec3(1.0), band * (0.88 + 0.24 * c), abs(vTint.a) * (0.25 + 0.75 * patchy));
  }
  float edge = saturate(vData.y), cav = saturate(-vData.y);
  edge *= smoothstep(-0.2, 0.25, kN(tp * 7.0 + 5.0));
  s.albedo = mix(s.albedo, s.albedo * 1.15 + 0.006, edge * 0.35);
  s.albedo *= 1.0 - 0.42 * cav;
  s.rough = clamp(s.rough - edge * 0.1 + cav * 0.08, 0.05, 1.0);
  s.ao *= mix(1.0, vData.x, 0.8);
  s.albedo *= vTint.rgb;
  if (col_ > 0.0){
    s.albedo *= 0.72 + 0.56 * fract(col_ * 7.31);
    float crown = smoothstep(0.6, 0.95, ng.y);
    s.albedo = mix(s.albedo, s.albedo * vec3(1.5, 1.34, 1.12) + 0.012, crown * (0.35 + 0.65 * fract(col_ * 3.7)));
  }
  float hg = vPos.y - kGroundH(vPos.xz);
  float hollow = cav;
#ifdef MAT_SNOW
  if (int(vLook.y + 0.5) == MAT_SNOW && vMore.z <= 0.0) hollow = 0.0;
#endif
  kCover(s, vPos, ng, ns, int(vLook.y + 0.5), vLook.z, hollow, hg, dpdx, dpdy);
  kContact(s, vPos, hg, vMore.x, vMore.w);
  fxWet(s, ng, vLook.w, -1.0);
  if (col_ <= 0.0) s.n = normalize(s.n + (ns - ng) * 0.55 * saturate(vLook.w * 3.0));
  kFace(s, v);
  kCalm(s);
  float sh = fxSunShadow(vPos, ng);
  vec3 col = fxWorldLight(s, vPos, v, sh);
#ifdef MAT_SNOW
  if (int(vLook.y + 0.5) == MAT_SNOW) col += s.albedo * uWAmbSky * (1.0 - s.n.y) * 0.85 * s.ao;
#endif
  o = vec4(fxAtmos(col, uCamPos, vPos), 1.0);
}`;

  const DEPTH_FS = 'void main(){}';

  const BAKE_FS = `
${GROUND}
in vec3 vPos;
flat in float vSize;
out vec4 o;
void main(){
  float hg = vPos.y - kGroundH(vPos.xz);
  float v = hg < -0.15 ? 0.0 : mix(1.0, 0.22, smoothstep(0.03, 0.15 + 0.3 * max(vSize, 0.0), hg));
  if (vSize < 0.0) v *= 0.18;
  o = vec4(v, v, v, 1.0);
}`;
  const ROCK_TOP_VS = `
uniform vec3 uCMap;
${ROCK_VERTEX}
out vec3 vPos;
flat out float vSize;
void main(){
  vec3 wp, wn; kTransform(wp, wn);
  vPos = wp; vSize = iMore.w;
  gl_Position = vec4((wp.xz - uCMap.xy) / uCMap.z * 2.0 - 1.0, 0.0, 1.0);
}`;

  const BLUR_FS = `
uniform sampler2D uSrc, uTight;
uniform vec2 uStep;
uniform float uFinal;
out vec4 o;
void main(){
  vec2 size = vec2(textureSize(uSrc, 0)), uv = gl_FragCoord.xy / size;
  float s = 0.0, w = 0.0;
  for (int i = -8; i <= 8; i++){
    float g = exp(-float(i * i) / 18.0);
    s += texture(uSrc, uv + uStep * float(i) / size).r * g;
    w += g;
  }
  s /= w;
  if (uFinal > 0.5) o = vec4(texture(uTight, uv).r, s, 0.0, 1.0);
  else o = vec4(s, s, s, 1.0);
}`;

  const CONTACT_FS = `
#include <common>
#include <camera>
uniform sampler2D uSceneDepth, uContact;
uniform vec3 uCMap;
uniform vec4 uWFog;
uniform float uStrength;
${GROUND}
out vec4 o;
void main(){
  float z = texelFetch(uSceneDepth, ivec2(gl_FragCoord.xy), 0).r;
  if (z >= 0.999999) discard;
  vec3 p = worldFromNdc(vec3(gl_FragCoord.xy / uViewport, z) * 2.0 - 1.0);
  vec2 uv = (p.xz - uCMap.xy) / uCMap.z;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) discard;
  vec2 c = texture(uContact, uv).rg;
  float near_ = 1.0 - smoothstep(0.08, 0.4, abs(p.y - kGroundH(p.xz)));
  float a = (1.0 - (1.0 - saturate(c.r * 1.25) * 0.66) * (1.0 - saturate(c.g * 1.6) * 0.45)) * near_;
  if (uWFog.x > 0.0){
    vec3 d = p - uCamPos; float len = length(d), k = max(uWFog.y, 1e-4), dy = d.y / max(len, 1e-4);
    float run = abs(dy) < 1e-4 ? len : (1.0 - exp(-k * dy * len)) / (k * dy);
    a *= 1.0 - min(1.0 - exp(-uWFog.x * exp(-k * (uCamPos.y - uWFog.z)) * max(run, 0.0)), uWFog.w);
  }
  o = vec4(0.0, 0.0, 0.0, a * uStrength);
}`;

  const APRON_HEAD = `
uniform sampler2D uKNear, uKFar;
uniform vec3 uKNearMap, uKFarMap;
uniform vec2 uKGround;
float kTexH(sampler2D s, vec3 m, vec2 xz){
  ivec2 size = textureSize(s, 0);
  vec2 t = (xz - m.xy) / m.z * vec2(size) - 0.5;
  ivec2 i = ivec2(floor(t)); vec2 f = t - vec2(i); ivec2 lim = size - 1;
  float a = texelFetch(s, clamp(i, ivec2(0), lim), 0).r, b = texelFetch(s, clamp(i + ivec2(1, 0), ivec2(0), lim), 0).r;
  float c = texelFetch(s, clamp(i + ivec2(0, 1), ivec2(0), lim), 0).r, d = texelFetch(s, clamp(i + ivec2(1, 1), ivec2(0), lim), 0).r;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float kGroundH(vec2 xz){
  vec2 q = abs((xz - uKNearMap.xy) / uKNearMap.z - 0.5) * 2.0;
  float w = smoothstep(0.86, 0.97, max(q.x, q.y));
  if (w <= 0.0) return kTexH(uKNear, uKNearMap, xz);
  if (w >= 1.0) return kTexH(uKFar, uKFarMap, xz);
  return mix(kTexH(uKNear, uKNearMap, xz), kTexH(uKFar, uKFarMap, xz), w);
}
`;
  const apronVS = (displace) => `
#include <common>
#include <noise>
#include <camera>
${APRON_HEAD}
${displace}
layout(location = 0) in vec2 aDisc;
layout(location = 1) in vec4 iA;
layout(location = 2) in vec4 iB;
layout(location = 3) in vec4 iC;
out vec3 vPos, vNor;
out float vR;
flat out float vCover;
vec3 kMound(float r, float th){
  vec2 d = vec2(cos(th), sin(th));
  float se = pow(pow(abs(d.x), iC.x) + pow(abs(d.y), iC.x), -1.0 / iC.x);
  float warp = 1.0 + 0.55 * gnoise(vec3(d * 1.7, iB.w * 37.0)) + 0.3 * gnoise(vec3(d * 4.6, iB.w * 91.0));
  vec2 l = d * se * r * warp * iA.zw;
  vec2 w = iA.xy + vec2(iB.x * l.x + iB.y * l.y, -iB.y * l.x + iB.x * l.y);
  float fall = 1.0 - smoothstep(0.42, 1.0, r);
  float soil = iC.y < 0.0 ? 1.0 : 0.3;
  float h = iB.z * fall * (0.85 + 0.9 * soil * gnoise(vec3(w * 1.9, 1.0))) + iB.z * 0.45 * soil * gnoise(vec3(w * 6.5, 2.0)) * (1.0 - smoothstep(0.6, 0.95, r));
  return vec3(w.x, max(h, 0.0) + 0.008 - 0.05 * smoothstep(0.78, 1.0, r), w.y);
}
void main(){
  float r = max(aDisc.x, 0.05), th = aDisc.y;
  vec3 p = kMound(r, th);
  vec3 m = cross(kMound(r, th + 0.06) - p, kMound(r + 0.03, th) - p);
  m = dot(m, m) < 1e-12 ? vec3(0.0, 1.0, 0.0) : normalize(m);
  if (m.y < 0.0) m = -m;
  vec2 out_ = p.xz - iA.xy;
  float last = kGroundH(iA.xy), keep = 0.0, run = length(out_) * 0.2;
  for (int i = 1; i <= 5; i++){
    float h = kGroundH(iA.xy + out_ * (float(i) * 0.2));
    if (abs(h - last) > 0.65 * run + 0.06) break;
    last = h; keep = float(i) * 0.2;
  }
  p.xz = iA.xy + out_ * keep;
  float e = 0.12;
  vec2 xz = p.xz;
  vec3 nt = normalize(vec3(kGroundH(xz - vec2(e, 0)) - kGroundH(xz + vec2(e, 0)), 2.0 * e, kGroundH(xz - vec2(0, e)) - kGroundH(xz + vec2(0, e))));
  vNor = normalize(nt + (m - vec3(0.0, 1.0, 0.0)));
  vPos = vec3(p.x, kGroundH(xz) + fxDisplace(xz) + p.y, p.z);
  vR = r; vCover = iC.y;
  gl_Position = uViewProj * vec4(vPos, 1.0);
}`;
  const APRON_SPLAT = `
Surface fxSplat(vec3 p, vec3 ng, vec3 dpdx, vec3 dpdy){
  Surface s = fxGround(LAYER_BASE, p, ng, uTScale.x, dpdx, dpdy);
#ifdef LAYER_PATCH
  float n = gfbm(vec3(p.xz * uTPatch.x, 11.0), 5) + 0.25 * gfbm(vec3(p.xz * uTPatch.x * 6.0, 3.0), 3);
  float k = smoothstep(-uTPatch.z, uTPatch.z, n + uTPatch.y);
  if (k > 0.001) s = fxBlend(s, fxGround(LAYER_PATCH, p, ng, uTScale.y, dpdx, dpdy), k);
#endif
#ifdef LAYER_PEAK
  float high = smoothstep(uTPeak.x, uTPeak.x + uTPeak.y, p.y + uTPeak.y * 1.4 * gfbm(vec3(p.xz * 0.06, 2.0), 4)) * smoothstep(0.45, 0.82, ng.y);
  if (high > 0.001) s = fxBlend(s, fxGround(LAYER_PEAK, p, ng, uTScale.w, dpdx, dpdy), high);
#endif
  return s;
}
`;
  const apronFS = (splat, hooks) => `
#include <worldlight>
uniform vec4 uTScale, uTPatch;
uniform vec2 uTCliff, uTPeak;
uniform vec3 uTFlood, uTTint;
uniform float uTMacro, uTWet;
uniform vec2 uTDetail;
in vec3 vPos, vNor;
in float vR;
flat in float vCover;
out vec4 o;
${splat}
${hooks}
void main(){
  vec3 ng = normalize(vNor);
  vec3 dpdx = dFdx(vPos), dpdy = dFdy(vPos);
  float flood = uTFlood.x + uTFlood.z * gfbm(vec3(vPos.xz * uTFlood.y, 9.0), 4);
  float sunSeen = fxSunShadow(vPos, ng);
  float direct = sunSeen * max(dot(uWSunDir, ng), 0.0) * luma(uWSunColor) / PI;
  fxGroundDetail(vPos, ng, dpdx, dpdy, uWSunDir, direct / max(direct + luma(uWAmbSky), 1e-5), flood, uTDetail);
  Surface s = fxSplat(vPos, ng, dpdx, dpdy);
  float m1 = gfbm(vec3(vPos.xz * 0.031, 7.0), 4), m2 = gfbm(vec3(vPos.xz * 0.19, 3.0), 3);
  s.albedo *= uTTint * max(1.0 + uTMacro * (m1 * 1.1 + m2 * 0.45), 0.35);
  float dist = length(vPos - uCamPos);
  float far = smoothstep(18.0, 110.0, dist);
  s.n = normalize(mix(s.n, ng, far * 0.6));
  s.rough = mix(s.rough, max(s.rough, 0.72), far);
  fxWet(s, ng, uTWet, flood);
  if (vCover >= 0.0){
    Surface c = fxTriplanar(int(vCover + 0.5), vPos, ng, 0.8, dpdx, dpdy);
    float k = 1.0 - smoothstep(0.62, 1.02, vR + 0.5 * gfbm(vPos * 2.3, 3) + 0.2 * gfbm(vPos * 9.0, 2));
    s = fxBlend(s, c, k);
  }
  vec3 emission = vec3(0.0);
  fxGroundMod(s, vPos, ng, emission);
  vec3 v = normalize(uCamPos - vPos);
  float sh = sunSeen * fxGroundShadow(vPos);
  o = vec4(fxAtmos(fxWorldLight(s, vPos, v, sh) + emission, uCamPos, vPos), 1.0);
}`;

  const CLUTTER_BED = (displace) => `
#include <common>
#include <noise>
${APRON_HEAD}
${displace}
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;
  const clutterVS = (displace) => `
#include <camera>
${CLUTTER_BED(displace)}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec2 aOcc;
layout(location = 3) in vec4 iA;
layout(location = 4) in vec4 iB;
layout(location = 5) in vec4 iC;
uniform float uKPixel;
uniform vec3 uKEye;
out vec3 vPos, vNor, vGround, vObj;
out vec2 vOcc;
out float vH, vFine;
flat out vec4 vTint;
flat out vec3 vBed;
void main(){
  float gy = kGroundH(iA.xy) + fxDisplace(iA.xy);
  vec3 c = vec3(iA.x, gy + iA.w, iA.y);
  float across = iA.z / max(length(c - uKEye) * uKPixel, 1e-6);
  float keep = smoothstep(1.8, 3.2, across);
  vFine = smoothstep(6.0, 18.0, across);
  vPos = c + qrot(iB, aPos) * iA.z * keep;
  vNor = qrot(iB, aNor);
  vObj = aPos * 2.0 + fract(vec3(iA.x * 7.31, iA.z * 113.7, iA.y * 5.17)) * 17.0;
  vOcc = aOcc;
  float e = 0.1;
  vec2 xz = iA.xy;
  vGround = vec3(kGroundH(xz - vec2(e, 0)) - kGroundH(xz + vec2(e, 0)), 2.0 * e, kGroundH(xz - vec2(0, e)) - kGroundH(xz + vec2(0, e)));
  vBed = vec3(iA.x, gy, iA.y);
  vH = clamp((vPos.y - gy) / max(iA.z * 0.45, 1e-4), 0.0, 1.0);
  vTint = iC;
  gl_Position = uViewProj * vec4(vPos, 1.0);
}`;
  const clutterTopVS = (displace) => `
uniform vec3 uCMap;
${CLUTTER_BED(displace)}
layout(location = 0) in vec3 aPos;
layout(location = 3) in vec4 iA;
layout(location = 4) in vec4 iB;
out vec3 vPos;
flat out float vSize;
void main(){
  vPos = vec3(iA.x, kGroundH(iA.xy) + fxDisplace(iA.xy) + iA.w, iA.y) + qrot(iB, aPos) * iA.z * 2.0;
  vSize = -1.0;
  gl_Position = vec4((vPos.xz - uCMap.xy) / uCMap.z * 2.0 - 1.0, 0.0, 1.0);
}`;
  const clutterFS = (splat, hooks) => `
#include <worldlight>
#include <noisetex>
uniform vec4 uTScale, uTPatch;
uniform vec2 uTCliff, uTPeak;
uniform vec3 uTFlood, uTTint;
uniform float uTMacro, uTWet;
uniform vec3 uKStone;
in vec3 vPos, vNor, vGround, vObj;
in vec2 vOcc;
in float vH, vFine;
flat in vec4 vTint;
flat in vec3 vBed;
out vec4 o;
${splat}
${hooks}
float kc(vec3 p){ return textureLod(uNoise, p, 0.0).b - 0.5; }
void main(){
  vec3 ng = normalize(vNor);
  vec3 nt = normalize(vGround);
  Surface s = fxSplat(vBed, nt, vec3(0.35, 0.0, 0.0), vec3(0.0, 0.0, 0.35));
  float m1 = gfbm(vec3(vBed.xz * 0.031, 7.0), 4), m2 = gfbm(vec3(vBed.xz * 0.19, 3.0), 3);
  s.albedo *= uTTint * max(1.0 + uTMacro * (m1 * 1.1 + m2 * 0.45), 0.35);
  float flood = uTFlood.x + uTFlood.z * gfbm(vec3(vBed.xz * uTFlood.y, 9.0), 4);
  fxWet(s, nt, uTWet, flood);
  vec3 emission = vec3(0.0);
  fxGroundMod(s, vBed, nt, emission);
  vec3 soil = s.albedo;
  float snowy = smoothstep(0.3, 0.46, luma(soil));
  vec3 bare = uKStone * min(1.0, luma(soil) / max(luma(uKStone), 0.02));
  vec3 col = mix(soil, bare, vTint.a * 0.5);
  col = mix(col, uKStone * 0.6, snowy);
  float g1 = kc(vObj * 0.21), g2 = kc(vObj * 0.83), g3 = kc(vObj * 2.9);
  float grain = mix(0.25, 1.0, vFine);
  col *= vTint.rgb * max(0.5, 1.0 + 0.55 * g1 + (0.45 * g2 + 0.4 * g3) * grain);
  s.albedo = col;
  s.metal = 0.0;
  s.rough = 0.88;
  vec3 bump = vec3(kc(vObj * 0.7 + 3.1), kc(vObj * 0.7 + 11.7), kc(vObj * 0.7 + 23.9));
  s.n = normalize(mix(ng, vec3(0.0, 1.0, 0.0), 0.2) + bump * 0.7 * grain);
  s.ao = mix(0.6, 1.0, smoothstep(0.0, 0.7, vH)) * mix(0.75, 1.0, vOcc.x) * (1.0 + 0.5 * min(vOcc.y, 0.0));
  vec3 v = normalize(uCamPos - vPos);
  float sh = fxSunShadow(vPos + vec3(0.0, 0.04, 0.0), ng) * fxGroundShadow(vPos);
  vec3 lit = fxWorldLight(s, vPos, v, sh) + s.albedo * uWAmbGround * (1.0 - s.n.y) * 0.6 * s.ao;
  o = vec4(fxAtmos(lit + emission * 0.6, uCamPos, vPos), 1.0);
}`;
  const shadeVS = (displace) => `
#include <camera>
${CLUTTER_BED(displace)}
layout(location = 0) in vec2 aQ;
layout(location = 1) in vec4 iA;
layout(location = 2) in vec4 iB;
layout(location = 3) in vec4 iC;
uniform float uKPixel;
uniform vec3 uKEye, uKSunDir;
flat out vec4 vC;
void main(){
  float gy = kGroundH(iA.xy) + fxDisplace(iA.xy);
  vec3 c = vec3(iA.x, gy + iA.w, iA.y);
  float keep = smoothstep(2.8, 5.0, iA.z / max(length(c - uKEye) * uKPixel, 1e-6));
  float r = iA.z * 0.5 * keep;
  float flat_ = length(uKSunDir.xz), reach = min(r * flat_ / max(uKSunDir.y, 0.08), r * 3.5);
  vec2 along = flat_ > 1e-3 ? uKSunDir.xz / flat_ : vec2(1.0, 0.0), across = vec2(-along.y, along.x);
  vec2 p = iA.xy - along * reach * 0.5 + along * aQ.x * (reach * 0.5 + r * 1.6) + across * aQ.y * r * 1.6;
  vC = vec4(c, r);
  gl_Position = uViewProj * vec4(p.x, gy + r * 0.2, p.y, 1.0);
}`;
  const SHADE_FS = `
#include <common>
#include <camera>
uniform sampler2D uSceneDepth;
uniform vec3 uKSunDir;
uniform float uKSun;
flat in vec4 vC;
out vec4 o;
void main(){
  float z = texelFetch(uSceneDepth, ivec2(gl_FragCoord.xy), 0).r;
  float r = vC.w;
  if (z >= 0.999999 || r <= 0.0) discard;
  vec3 p = worldFromNdc(vec3(gl_FragCoord.xy / uViewport, z) * 2.0 - 1.0);
  vec3 d = p - vC.xyz;
  if (abs(d.y) > r * 2.0 + 0.012) discard;
  float seat = (1.0 - smoothstep(r * 0.5, r * 1.6, length(d.xz))) * 0.5;
  float t = dot(-d, uKSunDir), cast_ = 0.0;
  if (t > 0.0) cast_ = 1.0 - smoothstep(r * 0.6, r * 1.1 + t * 0.04, length(d + uKSunDir * t));
  float f = (1.0 - seat) * (1.0 - cast_ * uKSun);
  if (f > 0.995) discard;
  o = vec4(f, f, f, 1.0);
}`;
  function chipMesh(v) {
    const R = FX.rng(v * 7919 + 31), N = makeNoise(v * 131 + 9);
    const t = (1 + Math.sqrt(5)) / 2;
    const P = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(v3.norm);
    let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const mids = new Map();
    const mid = (a, b) => {
      const key = Math.min(a, b) * 64 + Math.max(a, b);
      if (!mids.has(key)) { mids.set(key, P.length); P.push(v3.norm([P[a][0] + P[b][0], P[a][1] + P[b][1], P[a][2] + P[b][2]])); }
      return mids.get(key);
    };
    F = F.flatMap(([a, b, c]) => { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]; });
    const sq = [[1.25, 0.52, 0.95], [1.0, 0.72, 0.84], [1.4, 0.56, 0.68], [1.05, 0.62, 1.0], [0.92, 0.46, 1.18]][v];
    const breaks = Array.from({ length: 6 }, () => ({ n: randDir(R), d: 0.21 + R() * 0.17 }));
    const pos = [];
    for (const u of P) {
      let r = 0.5 * (1 + 0.38 * N.noise(u[0] * 1.6 + v, u[1] * 1.6, u[2] * 1.6) + 0.18 * N.noise(u[0] * 3.7, u[1] * 3.7 + v, u[2] * 3.7));
      let p = [u[0] * r, u[1] * r, u[2] * r];
      for (const b of breaks) { const o = v3.dot(p, b.n) - b.d; if (o > 0) p = v3.sub(p, v3.scale(b.n, o)); }
      pos.push(p[0] * sq[0], p[1] * sq[1], p[2] * sq[2]);
    }
    const m = shadeMesh(pos, F.flat(), 0.48);
    const n = m.pos.length / 3, occ = new Float32Array(n * 2);
    let lo = 1e9, hi = -1e9;
    for (let i = 0; i < n; i++) { lo = Math.min(lo, m.pos[i * 3 + 1]); hi = Math.max(hi, m.pos[i * 3 + 1]); }
    for (let i = 0; i < n; i++) { occ[i * 2] = sstep(lo, lo + (hi - lo) * 0.75, m.pos[i * 3 + 1]); occ[i * 2 + 1] = Math.max(-1, Math.min(1, m.curv[i] * 3)); }
    return { pos: Float32Array.from(m.pos), nor: Float32Array.from(m.nor), occ, idx: m.idx, half: (hi - lo) * 0.5 };
  }

  function snowBed(world, geo, place, amount, cell, N) {
    const { at, scale, q, sq } = place;
    const nv = geo.pos.length / 3, W = new Float32Array(nv * 3), up = new Float32Array(nv);
    const turn = (x, y, z) => {
      const tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x);
      return [x + q[3] * tx + q[1] * tz - q[2] * ty, y + q[3] * ty + q[2] * tx - q[0] * tz, z + q[3] * tz + q[0] * ty - q[1] * tx];
    };
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < nv; i++) {
      const a = turn(geo.pos[i * 3] * sq[0] * scale, geo.pos[i * 3 + 1] * sq[1] * scale, geo.pos[i * 3 + 2] * sq[2] * scale);
      W[i * 3] = a[0] + at[0]; W[i * 3 + 1] = a[1] + at[1]; W[i * 3 + 2] = a[2] + at[2];
      up[i] = v3.norm(turn(geo.smooth[i * 3] / sq[0], geo.smooth[i * 3 + 1] / sq[1], geo.smooth[i * 3 + 2] / sq[2]))[1];
      x0 = Math.min(x0, W[i * 3]); x1 = Math.max(x1, W[i * 3]); z0 = Math.min(z0, W[i * 3 + 2]); z1 = Math.max(z1, W[i * 3 + 2]);
    }
    x0 -= cell; z0 -= cell;
    const nx = Math.ceil((x1 - x0) / cell) + 2, nz = Math.ceil((z1 - z0) / cell) + 2, size = nx * nz;
    if (size > 70000) return null;
    const H = new Float32Array(size).fill(-1e9), U = new Float32Array(size);
    for (let f = 0; f < geo.idx.length; f += 3) {
      const a = geo.idx[f], b = geo.idx[f + 1], c = geo.idx[f + 2];
      const ax = W[a * 3], az = W[a * 3 + 2], bx = W[b * 3], bz = W[b * 3 + 2], cx = W[c * 3], cz = W[c * 3 + 2];
      const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(det) < 1e-10) continue;
      const i0 = Math.ceil((Math.min(ax, bx, cx) - x0) / cell), i1 = Math.floor((Math.max(ax, bx, cx) - x0) / cell);
      const j0 = Math.ceil((Math.min(az, bz, cz) - z0) / cell), j1 = Math.floor((Math.max(az, bz, cz) - z0) / cell);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = x0 + i * cell, z = z0 + j * cell;
        const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det;
        if (u < -0.02 || v < -0.02 || u + v > 1.02) continue;
        const y = u * W[a * 3 + 1] + v * W[b * 3 + 1] + (1 - u - v) * W[c * 3 + 1], k = i + nx * j;
        if (y > H[k]) { H[k] = y; U[k] = u * up[a] + v * up[b] + (1 - u - v) * up[c]; }
      }
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = i + nx * j;
      if (H[k] > -1e8 && H[k] - world.heightAt(x0 + i * cell, z0 + j * cell) < 0.07) H[k] = -1e9;
    }
    const valid = (k) => H[k] > -1e8;
    const filter = (src, r, op, use = valid) => {
      let a = src;
      for (const step of [1, nx]) {
        const out = Float32Array.from(a);
        for (let k = 0; k < size; k++) {
          if (!use(k)) continue;
          const i = step === 1 ? k % nx : (k / nx) | 0, len = step === 1 ? nx : nz;
          let s = 0, w = 0, m = a[k];
          for (let d = Math.max(-r, -i); d <= Math.min(r, len - 1 - i); d++) {
            const o = k + d * step;
            if (!use(o)) continue;
            if (op === 0) { const g = Math.exp((-2 * d * d) / (r * r)); s += a[o] * g; w += g; } else m = op > 0 ? Math.max(m, a[o]) : Math.min(m, a[o]);
          }
          out[k] = op === 0 ? s / w : m;
        }
        a = out;
      }
      return a;
    };
    const cells = (m) => Math.max(1, Math.round(m / cell));
    const spread = (dist) => {
      const relax = (k, o, d) => { if (dist[o] + d < dist[k]) dist[k] = dist[o] + d; };
      for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = i + nx * j; relax(k, k - 1, cell); relax(k, k - nx, cell); relax(k, k - nx - 1, 1.414 * cell); relax(k, k - nx + 1, 1.414 * cell); }
      for (let j = nz - 2; j > 0; j--) for (let i = nx - 2; i > 0; i--) { const k = i + nx * j; relax(k, k + 1, cell); relax(k, k + nx, cell); relax(k, k + nx + 1, 1.414 * cell); relax(k, k + nx - 1, 1.414 * cell); }
      return dist;
    };
    const lo = 1.01 - amount * 0.4, Ub = filter(U, cells(0.08), 0);
    const phi = new Float32Array(size).fill(-0.05), mask = new Uint8Array(size);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = i + nx * j;
      if (!valid(k)) continue;
      const x = x0 + i * cell, z = z0 + j * cell;
      phi[k] = Ub[k] + 0.13 * N.noise(x * 2.1, H[k] * 2.1, z * 2.1) + 0.06 * N.noise(x * 6.5, H[k] * 6.5, z * 6.5) - lo;
      mask[k] = phi[k] > 0 ? 1 : 0;
    }
    const R = Math.max(0.1, cell * 1.5);
    const near = spread(Float32Array.from(mask, (m) => (m ? 0 : 1e6)));
    const far = spread(Float32Array.from(near, (d) => (d > R ? 0 : 1e6)));
    for (let k = 0; k < size; k++) if (!mask[k] && far[k] > R && valid(k)) { mask[k] = 1; phi[k] = 0.05; }
    const around = (k) => [k - 1, k + 1, k - nx, k + nx];
    const seen = new Uint8Array(size);
    const body = (k0, inside) => {
      const list = [k0];
      let closed = true;
      seen[k0] = 1;
      for (let m = 0; m < list.length; m++) {
        const k = list[m], i = k % nx, j = (k / nx) | 0;
        if (i < 1 || j < 1 || i > nx - 2 || j > nz - 2) { closed = false; continue; }
        for (const o of around(k)) {
          if (!valid(o)) { closed = false; continue; }
          if (!seen[o] && mask[o] === inside) { seen[o] = 1; list.push(o); }
        }
      }
      return { list, closed };
    };
    for (let k = 0; k < size; k++) {
      if (seen[k] || mask[k] || !valid(k)) continue;
      const hole = body(k, 0);
      if (hole.closed && hole.list.length * cell * cell < 0.25) for (const o of hole.list) { mask[o] = 1; phi[o] = 0.05; }
    }
    const rh = cells(0.11);
    const Hc = filter(filter(H, rh, 1), rh, -1);
    let Hb = filter(Hc, cells(0.07), 0, (k) => mask[k] === 1);
    const depth = Math.min(0.11 * (0.55 + amount), scale * 0.11), lipW = Math.max(0.07, Math.min(0.2, depth * 1.5));
    for (let k = 0; k < size; k++) if (mask[k] && Hb[k] - Hc[k] > Math.max(0.07, 0.8 * depth)) mask[k] = 0;
    seen.fill(0);
    let any = false;
    for (let k = 0; k < size; k++) {
      if (seen[k] || !mask[k]) continue;
      const bed = body(k, 1);
      if (bed.list.length * cell * cell < Math.min(0.07, 0.3 * scale * scale)) for (const o of bed.list) mask[o] = 0; else any = true;
    }
    if (!any) return null;
    const soften = (src, r) => {
      let a = src;
      for (const step of [1, nx]) {
        const out = new Float32Array(size);
        for (let k = 0; k < size; k++) {
          const i = step === 1 ? k % nx : (k / nx) | 0, len = step === 1 ? nx : nz;
          let s = 0, w = 0;
          for (let d = -r; d <= r; d++) {
            const g = Math.exp((-2.5 * d * d) / (r * r));
            w += g;
            if (i + d >= 0 && i + d < len) s += a[k + d * step] * g;
          }
          out[k] = s / w;
        }
        a = out;
      }
      return a;
    };
    const M = Float32Array.from(mask);
    const F = soften(M, Math.max(2, cells(0.06))), Gm = soften(M, Math.max(2, cells(lipW)));
    const er = Math.max(3, cells(0.12));
    const ev = soften(Float32Array.from(M, (m, k) => (m ? Hc[k] : 0)), er), ew = soften(M, er);
    const S = new Float32Array(size), T = new Float32Array(size), live = new Uint8Array(size);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = i + nx * j;
      if (ew[k] < 1e-4) continue;
      const x = x0 + i * cell, z = z0 + j * cell;
      const E = ev[k] / ew[k];
      const rest = valid(k) && H[k] > E ? E + 0.4 * (H[k] - E) : E;
      const e = clamp01((Gm[k] - 0.45) / 0.42);
      T[k] = Math.sqrt(1 - (1 - e) * (1 - e));
      const lump = 0.95 + 0.95 * N.noise(x * 1.9, z * 1.9, 3.1) + 0.45 * N.noise(x * 4.8, z * 4.8, 7.7) + 0.1 * N.noise(x * 13, z * 13, 1.3);
      S[k] = rest + T[k] * depth * Math.max(0.25, Math.min(2, lump)) - (1 - T[k]) * 0.012;
      if (F[k] > 0.12 && F[k] < 0.88) F[k] += 0.2 * N.noise(x * 7, z * 7, 5.9) + 0.08 * N.noise(x * 17, z * 17, 2.2);
      live[k] = 1;
    }
    const step = Math.max(0.2, cell * 4);
    const joined = (a, b) => live[a] && live[b] && Math.abs(S[a] - S[b]) < step;
    const inBed = (k) => live[k] === 1 && F[k] > 0.5;
    const normal = (k) => {
      const i = k % nx, j = (k / nx) | 0;
      const v = (o, ok) => (ok && joined(k, o) ? [S[o], 1] : [S[k], 0]);
      const [l, wl] = v(k - 1, i > 0), [r, wr] = v(k + 1, i < nx - 1), [d, wd] = v(k - nx, j > 0), [u, wu] = v(k + nx, j < nz - 1);
      return v3.norm([(l - r) / Math.max(1, wl + wr), cell, (d - u) / Math.max(1, wd + wu)]);
    };
    const pos = [], nor = [], data = [], idx = [], id = new Map();
    const emit = (key, p, n, t) => {
      let v = id.get(key);
      if (v === undefined) {
        id.set(key, v = pos.length / 3);
        pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); data.push(t, 0);
      }
      return v;
    };
    const vert = (k) => emit(k, [x0 + (k % nx) * cell, S[k], z0 + ((k / nx) | 0) * cell], normal(k), T[k]);
    const cut = (a, b) => {
      const t = clamp01((F[a] - 0.5) / Math.max(1e-5, F[a] - F[b]));
      const xa = x0 + (a % nx) * cell, za = z0 + ((a / nx) | 0) * cell, xb = x0 + (b % nx) * cell, zb = z0 + ((b / nx) | 0) * cell;
      const yb = joined(a, b) ? S[b] : S[a] - 0.02;
      const gx = F[a - 1] - F[a + 1] + F[b - 1] - F[b + 1], gz = F[a - nx] - F[a + nx] + F[b - nx] - F[b + nx];
      const o = v3.norm([gx || 0, 0, gz || 0]), n = normal(a);
      return emit(size + Math.min(a, b) * size + Math.max(a, b), [xa + (xb - xa) * t, S[a] + (yb - S[a]) * t - 0.01, za + (zb - za) * t],
        v3.norm([n[0] + o[0] * 0.8, n[1] * 0.8, n[2] + o[2] * 0.8]), T[a] * (1 - t) * 0.5);
    };
    const tri = (a, b, c) => {
      const t = [a, b, c];
      const inside = t.filter(inBed);
      if (!inside.length || inside.some((k) => !joined(k, inside[0]))) return;
      const poly = [];
      for (let e = 0; e < 3; e++) {
        const p = t[e], r = t[(e + 1) % 3];
        if (inBed(p)) poly.push(vert(p));
        if (inBed(p) !== inBed(r)) poly.push(inBed(p) ? cut(p, r) : cut(r, p));
      }
      for (let m = 2; m < poly.length; m++) idx.push(poly[0], poly[m - 1], poly[m]);
    };
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = i + nx * j, b = a + 1, c = a + nx, d = c + 1;
      tri(a, c, b); tri(b, c, d);
    }
    return idx.length ? { pos: new Float32Array(pos), nor: new Float32Array(nor), data: new Float32Array(data), idx: new Uint32Array(idx) } : null;
  }

  const CAP_VS = `
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec2 aData;
out vec3 vPos, vNor;
out float vT;
flat out float vMat;
void main(){
  vPos = aPos; vNor = aNor; vT = aData.x; vMat = aData.y;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;
  const CAP_FS = `
#include <worldlight>
#include <noisetex>
in vec3 vPos, vNor;
in float vT;
flat in float vMat;
out vec4 o;
void main(){
  vec3 ng = normalize(vNor);
  if (!gl_FrontFacing) ng = -ng;
  int m = int(vMat + 0.5);
  bool stone = m >= 64;
  if (stone) m -= 64;
  Surface s = fxTriplanar(m, vPos, ng, stone ? 0.8 : 0.7, dFdx(vPos), dFdy(vPos));
  float big = (textureLod(uNoise, vPos * 0.19, 0.0).b - 0.5) * 1.5, fine = (textureLod(uNoise, vPos * 1.7, 0.0).b - 0.5) * 1.5;
  s.albedo *= 1.0 + (stone ? 0.12 : 0.25) * big + (stone ? 0.06 : 0.12) * fine;
#ifdef MAT_SAND
  if (m == MAT_SAND) s.albedo *= vec3(0.9, 0.8, 0.68);
#endif
#ifdef MAT_ASH
  if (m == MAT_ASH) s.albedo *= 0.7;
#endif
  float crumb = textureLod(uNoise, vPos * (stone ? 9.0 : 5.5), 0.0).b - 0.5;
  if (stone ? vT + 0.7 * crumb < 0.06 : vT + 0.75 * crumb < 0.2) discard;
  float lip = smoothstep(0.0, 0.55, vT + 0.2 * fine);
  s.albedo *= mix(0.82, 1.0, lip);
  s.ao *= mix(0.82, 1.0, lip);
  s.n = normalize(mix(ng, s.n, 0.75));
  vec3 v = normalize(uCamPos - vPos);
  o = vec4(fxAtmos(fxWorldLight(s, vPos, v, fxSunShadow(vPos, ng)), uCamPos, vPos), 1.0);
}`;

  const qAxis = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
  const qMul = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
  const qUp = (n, amount) => {
    const l = Math.hypot(n[2], n[0]);
    if (l < 1e-5 || !amount) return [0, 0, 0, 1];
    return qAxis(n[2] / l, 0, -n[0] / l, Math.acos(FX.clamp(n[1], -1, 1)) * amount);
  };
  function groundNormal(world, x, z, r) {
    const e = Math.max(r, 0.25);
    return v3.norm([world.heightAt(x - e, z) - world.heightAt(x + e, z), 2 * e, world.heightAt(x, z - e) - world.heightAt(x, z + e)]);
  }
  function groundUnder(world, x, z, r) {
    let min = world.heightAt(x, z), sum = min;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, h = world.heightAt(x + Math.cos(a) * r, z + Math.sin(a) * r);
      min = Math.min(min, h);
      sum += h;
    }
    return min * 0.7 + (sum / 9) * 0.3;
  }
  const matIndex = (world, name) => {
    const i = world.materials ? world.materials.names.indexOf(name) : -1;
    return i < 0 ? 0 : i;
  };

  class Kit {
    constructor(world) {
      const G = world.G;
      this.world = world;
      this.G = G;
      this.batches = new Map();
      this.owner = null;
      this.dirty = true;
      this.map = null;
      this.size = world.ctx.pick({ low: 512, medium: 768, high: 1024, ultra: 1536 });
      const half = Math.max(world.shadowRadius * 1.7, 30);
      this.cmap = [world.shadowCenter[0] - half, world.shadowCenter[2] - half, half * 2];
      this.strength = 1.12;
      this.aprons = [];
      this.caps = [];
      this.apronBatch = null;
      this.dirtColor = [0.075, 0.052, 0.034];
      this.emit = 1;
      this.programs = new Map();
      this.blur = G.program(BLUR_FS, { name: 'kit/blur' });
      this.contactProg = G.program(CONTACT_FS, { name: 'kit/contact' });
    }
    groundParts() {
      const t = this.world.terrain;
      const layers = { base: 'rock', ...(t.o.layers || {}) };
      const defines = Object.entries(layers).filter(([, n]) => n).map(([role, n]) => `#define LAYER_${role.toUpperCase()} MAT_${n.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`).join('\n') + '\n';
      const mod = t.o.mod || '', has = (fn) => new RegExp(`\\b${fn}\\s*\\(`).test(mod);
      const displace = (t.o.displace || 'float fxDisplace(vec2 p){ return 0.0; }') + '\n';
      const hooks = displace + (has('fxGroundMod') ? '' : 'void fxGroundMod(inout Surface s, vec3 p, vec3 n, inout vec3 emission){}\n') +
        (has('fxGroundShadow') ? '' : 'float fxGroundShadow(vec3 p){ return 1.0; }\n') + mod;
      return { defines, displace, hooks, splat: t.o.splat || APRON_SPLAT };
    }
    progs(type) {
      let p = this.programs.get(type);
      if (p) return p;
      const G = this.G, d = this.world.defines;
      if (type === 'clutter') {
        const g = this.groundParts();
        p = { draw: G.program(d + g.defines + clutterFS(g.splat, g.hooks), { vs: d + clutterVS(g.displace), name: 'clutter/draw' }), top: G.program(BAKE_FS, { vs: d + clutterTopVS(g.displace), name: 'clutter/top' }) };
      } else p = type === 'rock'
        ? { draw: G.program(d + (this.splitDef || '') + ROCK_FS, { vs: ROCK_VS, name: 'rocks/draw' }), depth: G.program(DEPTH_FS, { vs: ROCK_VS, name: 'rocks/depth' }), top: G.program(BAKE_FS, { vs: ROCK_TOP_VS, name: 'rocks/top' }) }
        : { draw: G.program(d + PROP_FS, { vs: PROP_VS, name: 'props/draw' }), depth: G.program(DEPTH_FS, { vs: PROP_VS, name: 'props/depth' }), top: G.program(BAKE_FS, { vs: PROP_TOP_VS, name: 'props/top' }) };
      this.programs.set(type, p);
      return p;
    }
    ground() {
      const t = this.world.terrain;
      return t
        ? { uKNear: t.near.tex, uKFar: t.far.tex, uKNearMap: t.near.map, uKFarMap: t.far.map, uKGround: [1, 0] }
        : { uKGround: [0, 0] };
    }
    batch(key, type, make) {
      let b = this.batches.get(key);
      if (!b) { b = make(); b.type = type; this.batches.set(key, b); }
      this.dirty = true;
      return b;
    }
    bake() {
      const G = this.G, gl = G.gl, size = this.size;
      const raw = G.target(size, size, ['rgba8']), a = G.target(size, size, ['rgba8']), b = G.target(size, size, ['rgba8']);
      if (!this.map) this.map = G.target(size, size, ['rgba8']);
      G.clear(raw, [0, 0, 0, 0]);
      G.bind(raw);
      G.setState({});
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.MAX);
      gl.blendFunc(gl.ONE, gl.ONE);
      const u = { ...this.ground(), uCMap: this.cmap };
      for (const batch of this.batches.values()) batch.draw(this.progs(batch.type).top, u);
      gl.blendEquation(gl.FUNC_ADD);
      gl.disable(gl.BLEND);
      const step = size / 1024;
      G.pass(this.blur, a, { uSrc: raw.tex, uStep: [0.8 * step, 0], uFinal: 0 });
      G.pass(this.blur, b, { uSrc: a.tex, uStep: [0, 0.8 * step], uFinal: 0 });
      G.pass(this.blur, a, { uSrc: b.tex, uStep: [3.6 * step, 0], uFinal: 0 });
      G.pass(this.blur, this.map, { uSrc: a.tex, uTight: b.tex, uStep: [0, 3.6 * step], uFinal: 1 });
      G.destroyTarget(raw); G.destroyTarget(a); G.destroyTarget(b);
      this.dirty = false;
    }
    drawAprons(world, f) {
      const t = world.terrain, G = this.G, gl = G.gl;
      if (!t || !this.aprons.length) return;
      if (!this.apronProg) {
        const g = this.groundParts();
        this.apronProg = G.program(world.defines + g.defines + apronFS(g.splat, g.hooks), { vs: world.defines + apronVS(g.displace), name: 'kit/apron' });
      }
      if (!this.apronBatch) {
        if (!this.apronMesh) {
          const radii = [0, 0.25, 0.42, 0.54, 0.64, 0.73, 0.81, 0.89, 0.96, 1.02], S = 48, disc = [], idx = [];
          for (const r of radii) for (let k = 0; k <= S; k++) disc.push(r, (k / S) * Math.PI * 2);
          for (let j = 0; j + 1 < radii.length; j++) for (let k = 0; k < S; k++) {
            const a = j * (S + 1) + k, b = a + 1, c = a + S + 1, d = c + 1;
            idx.push(a, b, c, b, d, c);
          }
          this.apronMesh = { disc: new Float32Array(disc), idx: new Uint32Array(idx) };
        }
        if (this.apronOld) this.apronOld.destroy();
        const b = new Batch(G, [[this.apronMesh.disc, 2]], this.apronMesh.idx, [4, 4, 4]);
        for (const a of this.aprons) b.push([a.x, a.z, a.rx, a.rz, Math.cos(a.yaw), Math.sin(a.yaw), a.h, a.seed, a.power, a.cover, 0, 0]);
        this.apronBatch = this.apronOld = b;
      }
      const tu = t._uniforms();
      G.bind(f.scene);
      G.setState({ depthTest: true, depthWrite: true });
      this.apronBatch.draw(this.apronProg, { ...f.camera.uniforms(f.width, f.height), ...world.uniforms(), ...tu, ...this.ground(), uTime: f.time });
      G.setState({});
    }
    _capBatch(c) {
      if (!c.batch) { c.batch = new Batch(this.G, [[c.pos, 3], [c.nor, 3], [c.data, 2]], c.idx, [1]); c.batch.push([0]); }
      return c.batch;
    }
    drawCaps(world, f, type) {
      const list = this.caps.filter((c) => c.type === type);
      if (!list.length) return;
      const G = this.G;
      if (!this.capProg) this.capProg = G.program(world.defines + CAP_FS, { vs: CAP_VS, name: 'kit/cap' });
      G.bind(f.scene);
      G.setState({ depthTest: true, depthWrite: true });
      const u = { ...f.camera.uniforms(f.width, f.height), ...world.uniforms() };
      for (const c of list) this._capBatch(c).draw(this.capProg, u);
      G.setState({});
    }
    drawShadow(world, type) {
      const u = { uViewProj: world.shadow.vp };
      for (const b of this.batches.values()) if (b.type === type) b.draw(this.progs(type).depth, u);
      for (const c of this.caps) {
        if (c.type !== 'rock' || type !== 'rock') continue;
        if (!this.capDepth) this.capDepth = this.G.program(DEPTH_FS, { vs: CAP_VS, name: 'kit/capdepth' });
        this._capBatch(c).draw(this.capDepth, u);
      }
    }
    draw(world, f, type) {
      const G = this.G;
      if (this.owner === type && this.batches.size) {
        if (this.dirty) this.bake();
        this.drawAprons(world, f);
        G.pass(this.contactProg, f.hdr, {
          ...f.camera.uniforms(f.width, f.height), ...this.ground(), uSceneDepth: f.depth, uContact: this.map.tex, uCMap: this.cmap,
          uWFog: world.look.fog, uStrength: this.strength,
        }, { blend: 'alpha' });
        this.marker?.mark(world, f);
      }
      const u = { ...f.camera.uniforms(f.width, f.height), ...world.uniforms(), ...this.ground(), uKDirt: this.dirtColor, uKEmit: this.emit,
        uKPixel: 1 / f.camera.pixelScale, uKEye: f.camera.eye };
      if (type === 'clutter' && world.terrain) Object.assign(u, world.terrain._uniforms(), { uTime: f.time, uKStone: this.stone || [0.16, 0.15, 0.14] });
      G.bind(f.scene);
      G.setState({ depthTest: true, depthWrite: true, cull: true });
      for (const b of this.batches.values()) if (b.type === type) b.draw(this.progs(type).draw, u);
      G.setState({});
      this.drawCaps(world, f, type);
    }
    clear(type) {
      for (const b of this.batches.values()) if (b.type === type) b.clear();
      this.aprons = this.aprons.filter((a) => a.type !== type);
      this.apronBatch = null;
      for (const c of this.caps) if (c.type === type) c.batch?.destroy();
      this.caps = this.caps.filter((c) => c.type !== type);
      this.dirty = true;
    }
  }
  const kitOf = (world, type) => {
    if (!world._kit) { world._kit = new Kit(world); world._kit.owner = type; }
    return world._kit;
  };

  FX.defineMaterial('granite', {
    tile: 2.4, relief: 0.05,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float form = pfbm(uv, 3, 6, 201u), mid = pfbm(uv, 13, 5, 203u), grain = pfbm(uv, 90, 3, 207u);
  vec4 a = pcell(pwarp(uv, 40, 0.004, 209u), 150, 211u, 1.0), b = pcell(uv, 64, 213u, 1.0), pit = pcell(pwarp(uv, 18, 0.015, 215u), 30, 217u, 1.0);
  float hole = smoothstep(0.24, 0.06, pit.x) * step(0.9, pit.z) * smoothstep(-0.15, 0.25, mid);
  float scale_ = smoothstep(0.02, 0.09, pfbm(uv, 6, 5, 219u));
  float seam = smoothstep(0.02, 0.0, pcell(pwarp(uv, 5, 0.09, 221u), 3, 223u, 1.0).w) * smoothstep(0.7, 0.85, pvalue(uv, 7, 227u));
  height = 0.5 + form * 0.5 + mid * 0.15 + (pridge(pwarp(uv, 4, 0.07, 225u), 5, 4, 228u) - 0.55) * 0.22 + grain * 0.025 + (a.z - 0.5) * 0.008 - hole * 0.07 - scale_ * 0.07 - seam * 0.05;
  vec3 c = mix(vec3(0.17, 0.155, 0.14), vec3(0.29, 0.268, 0.242), saturate(0.5 + form * 1.3 + mid * 0.7));
  c = mix(c, vec3(0.265, 0.2, 0.17), smoothstep(0.55, 0.75, b.z) * smoothstep(0.62, 0.3, b.x) * 0.8);
  c = mix(c, vec3(0.42, 0.41, 0.39), step(0.88, a.z) * smoothstep(0.65, 0.25, a.x) * 0.6);
  c = mix(c, vec3(0.055, 0.05, 0.045), step(a.z, 0.14) * smoothstep(0.65, 0.2, a.x) * 0.55);
  c *= 0.9 + 0.25 * grain;
  c = mix(c, c * vec3(0.62, 0.6, 0.57), smoothstep(0.03, 0.3, pfbm(uv, 5, 6, 229u)) * 0.7);
  c = mix(c, vec3(0.23, 0.14, 0.075), smoothstep(0.14, 0.42, pfbm(uv, 4, 5, 231u)) * 0.45);
  float lichen = smoothstep(0.2, 0.3, pfbm(uv, 8, 5, 233u) + 0.45 * pfbm(uv, 34, 3, 239u) - 0.05);
  c = mix(c, mix(vec3(0.24, 0.27, 0.16), vec3(0.44, 0.45, 0.39), pvalue(uv, 46, 241u)), lichen * 0.72);
  c *= 1.0 - 0.3 * hole - 0.12 * seam;
  albedo = c;
  rough = 0.82 - 0.2 * step(0.86, a.z) + 0.08 * lichen;
  ao = 1.0 - 0.3 * hole - 0.1 * seam;
}`,
  });

  FX.defineMaterial('sandstone', {
    tile: 2.4, relief: 0.045,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float form = pfbm(uv, 3, 6, 251u), mid = pfbm(uv, 14, 4, 253u), grain = pfbm(uv, 110, 3, 257u);
  vec2 w = pwarp(uv, 4, 0.035, 259u);
  float bed = pfbm(w, ivec2(4, 18), 4, 263u), lam = pfbm(w, ivec2(6, 56), 3, 269u);
  vec4 alv = pcell(pwarp(uv, 16, 0.02, 271u), ivec2(16, 24), 277u, 1.0), pit = pcell(uv, 70, 281u, 1.0), sand = pcell(uv, 200, 283u, 1.0);
  float cup = smoothstep(0.36, 0.08, alv.x) * step(0.84, alv.z) * smoothstep(0.05, 0.3, pfbm(uv, 4, 4, 293u)) * 0.6;
  float hole = smoothstep(0.2, 0.06, pit.x) * step(0.93, pit.z) * 0.6;
  height = 0.53 + form * 0.44 + mid * 0.12 + bed * 0.3 + lam * 0.07 + grain * 0.035 - cup * 0.16 - hole * 0.07;
  vec3 c = mix(vec3(0.33, 0.17, 0.085), vec3(0.5, 0.32, 0.18), saturate(0.5 + form * 1.1 + bed * 0.9));
  c = mix(c, vec3(0.56, 0.42, 0.27), smoothstep(0.1, 0.32, pfbm(w, ivec2(2, 9), 4, 307u)) * 0.55);
  c = mix(c, vec3(0.22, 0.09, 0.05), smoothstep(0.12, 0.34, pfbm(w, ivec2(3, 14), 4, 311u)) * 0.45);
  c *= (0.9 + 0.3 * grain + 0.12 * lam) * (1.0 + (step(0.8, sand.z) - step(sand.z, 0.2)) * smoothstep(0.55, 0.2, sand.x) * 0.22);
  c = mix(c, c * vec3(0.55, 0.46, 0.4), smoothstep(0.08, 0.36, pfbm(uv, 6, 5, 313u)) * 0.55);
  c *= 1.0 - 0.22 * cup - 0.2 * hole;
  albedo = c;
  rough = 0.9 - 0.06 * grain;
  ao = 1.0 - 0.35 * cup - 0.25 * hole;
}`,
  });

  FX.defineMaterial('limestone', {
    tile: 2.4, relief: 0.05,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float form = pfbm(uv, 3, 6, 331u), mid = pfbm(uv, 11, 5, 337u), grain = pfbm(uv, 80, 3, 347u);
  vec2 w = pwarp(uv, 6, 0.03, 349u);
  float bed = pfbm(w, ivec2(4, 18), 4, 353u), runnel = pridge(w + vec2(mid, 0.0) * 0.02, ivec2(20, 3), 4, 359u);
  vec4 p1 = pcell(pwarp(uv, 14, 0.025, 367u), 22, 373u, 1.0), p2 = pcell(w, 70, 379u, 1.0);
  float area = smoothstep(-0.05, 0.25, pfbm(uv, 4, 4, 383u));
  float big = smoothstep(0.3, 0.07, p1.x) * step(0.66, p1.z) * area, small = smoothstep(0.24, 0.07, p2.x) * step(0.7, p2.z);
  height = 0.55 + form * 0.44 + mid * 0.16 + bed * 0.16 + grain * 0.025 + (runnel - 0.6) * 0.16 - big * 0.18 - small * 0.05;
  vec3 c = mix(vec3(0.23, 0.215, 0.175), vec3(0.44, 0.41, 0.33), saturate(0.5 + form * 1.2 + mid * 0.6 + bed * 0.5));
  c = mix(c, vec3(0.4, 0.3, 0.17), smoothstep(0.12, 0.4, pfbm(uv, 5, 5, 389u)) * 0.5);
  c = mix(c, c * vec3(0.5, 0.5, 0.48), smoothstep(0.55, 0.75, runnel) * smoothstep(-0.1, 0.2, pfbm(uv, ivec2(7, 2), 4, 397u)) * 0.6);
  c = mix(c, c * 0.45, smoothstep(0.14, 0.34, pfbm(uv, 8, 5, 401u) + 0.3 * pfbm(uv, 36, 3, 409u)) * 0.65);
  c = mix(c, vec3(0.5, 0.5, 0.44), smoothstep(0.22, 0.32, pfbm(uv, 9, 5, 419u)) * 0.6);
  c *= (0.9 + 0.24 * grain) * (1.0 - 0.3 * big - 0.2 * small);
  albedo = c;
  rough = 0.84 - 0.05 * grain;
  ao = 1.0 - 0.4 * big - 0.2 * small;
}`,
  });

  FX.defineMaterial('slate', {
    tile: 2.0, relief: 0.035,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float form = pfbm(uv, 3, 6, 431u), grain = pfbm(uv, 90, 3, 433u);
  float y = uv.y * 30.0 + pfbm(uv, ivec2(3, 5), 4, 439u) * 2.6 + pfbm(uv, ivec2(11, 16), 3, 443u) * 0.9;
  float id = mod(floor(y), 30.0), f = fract(y);
  vec4 h = phash(ivec2(int(id), int(floor(uv.x * 5.0 + pvalue(uv, ivec2(9, 12), 449u) * 2.0)) % 5), 457u);
  float fine = pfbm(uv, ivec2(4, 90), 3, 461u);
  float lip = smoothstep(0.0, 0.14, f);
  height = 0.5 + form * 0.3 + (h.x - 0.5) * 0.34 * lip + f * 0.08 + fine * 0.22 + grain * 0.06;
  vec3 c = mix(vec3(0.075, 0.084, 0.097), vec3(0.165, 0.175, 0.188), saturate(0.45 + form * 1.3 + (h.y - 0.5) * 0.6));
  c = mix(c, vec3(0.17, 0.105, 0.06), smoothstep(0.1, 0.36, pfbm(uv, ivec2(4, 11), 4, 463u)) * 0.6);
  c *= (0.9 + 0.3 * grain + 0.35 * fine) * mix(0.62, 1.0, lip) * (1.0 + 0.18 * smoothstep(0.82, 1.0, f));
  c = mix(c, vec3(0.3, 0.32, 0.25), smoothstep(0.24, 0.36, pfbm(uv, 9, 5, 467u) + 0.4 * pfbm(uv, 36, 3, 479u)) * 0.6);
  albedo = c;
  rough = 0.66 + 0.18 * grain + 0.14 * h.z;
  ao = mix(0.72, 1.0, lip);
}`,
  });

  FX.defineMaterial('vbasalt', {
    tile: 2.0, relief: 0.045,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float form = pfbm(uv, 3, 6, 487u), mid = pfbm(uv, 16, 4, 491u), grain = pfbm(uv, 96, 3, 499u);
  vec4 v1 = pcell(pwarp(uv, 30, 0.008, 503u), 110, 509u, 1.0), v2 = pcell(pwarp(uv, 12, 0.02, 521u), 44, 523u, 1.0);
  float area = smoothstep(-0.12, 0.2, pfbm(uv, 4, 4, 541u));
  float ves = smoothstep(0.26, 0.1, v1.x) * step(0.68, v1.z) * area * 0.8 + smoothstep(0.18, 0.06, v2.x) * step(0.9, v2.z) * area * 0.6;
  height = 0.6 + form * 0.4 + mid * 0.16 + grain * 0.04 - ves * 0.13;
  vec3 c = mix(vec3(0.036, 0.034, 0.034), vec3(0.105, 0.098, 0.092), saturate(0.5 + form * 1.3 + mid * 0.8));
  c = mix(c, vec3(0.12, 0.066, 0.035), smoothstep(0.1, 0.4, pfbm(uv, 5, 5, 547u)) * 0.6);
  c *= (0.85 + 0.45 * grain) * (1.0 - 0.45 * saturate(ves));
  c = mix(c, vec3(0.25, 0.26, 0.2), smoothstep(0.26, 0.38, pfbm(uv, 10, 5, 557u) + 0.4 * pfbm(uv, 40, 3, 563u)) * 0.45);
  albedo = c;
  rough = 0.72 + 0.2 * saturate(ves) + 0.1 * grain;
  ao = 1.0 - 0.5 * saturate(ves);
}`,
  });

  const STYLES = {
    granite: { material: 'granite', tint: [1.0, 0.99, 0.97], strata: 0, texScale: 1.0 },
    sandstone: { material: 'sandstone', tint: [1.08, 0.96, 0.86], strata: 0.8, texScale: 1.3 },
    limestone: { material: 'limestone', tint: [1.02, 1.0, 0.95], strata: 0.3, texScale: 1.2 },
    slate: { material: 'slate', tint: [0.98, 1.0, 1.04], strata: 0.25, texScale: 0.9 },
    iron: { material: 'sandstone', tint: [0.88, 0.72, 0.66], strata: 0.55, texScale: 1.1 },
    basalt: { material: 'vbasalt', tint: [1.12, 1.1, 1.08], strata: 0, texScale: 1.0 },
    lava: { material: 'vbasalt', tint: [0.92, 0.9, 0.9], strata: 0, texScale: 0.85 },
  };
  const COVERS = { moss: { dirt: [0.06, 0.045, 0.03], lift: 0 }, snow: { dirt: [0.55, 0.6, 0.68], lift: 0.11 }, ash: { dirt: [0.1, 0.094, 0.09], lift: 0.04 }, sand: { dirt: [0.34, 0.23, 0.12], lift: 0.07 } };
  const SINK = { boulder: 0.22, block: 0.16, slab: 0.3, outcrop: 0.3, cliff: 0.2, stone: 0.22, scree: 0.25, columns: 0.2 };
  const TILT = { boulder: 0.3, block: 0.35, slab: 0.14, outcrop: 0.04, cliff: 0.02, stone: 0.5, scree: 0.8, columns: 0.02 };

  class RockSet {
    constructor(kit, o) {
      this.kit = kit;
      this.o = o;
      const world = kit.world;
      this.R = FX.rng((o.seed ?? 1) * 7717 + 3);
      this.style = STYLES[o.style || 'granite'];
      if (!this.style) throw new Error(`rocks: unknown style "${o.style}" (have: ${Object.keys(STYLES).join(', ')})`);
      this.cover = o.cover || null;
      if (this.cover && !COVERS[this.cover]) throw new Error(`rocks: unknown cover "${this.cover}" (have: ${Object.keys(COVERS).join(', ')})`);
      this.coverAmount = o.coverAmount ?? 0.55;
      this.center = o.center || [0, 0];
      this.stage = o.stage ?? 5;
      this.avoid = o.avoid || [];
      this.lodDistance = o.lodDistance ?? 22;
      this.placed = [];
      if (this.cover) kit.dirtColor = o.dirtColor || COVERS[this.cover].dirt;
      else if (o.dirtColor) kit.dirtColor = o.dirtColor;
      if (o.split != null) kit.splitDef = `#define ROCK_SPLIT ${Number(o.split).toFixed(3)}\n`;
      for (const p of o.place || []) this.add(p.kind, { ...p, fixed: true });
      const scatter = o.scatter ?? (o.place && !o.layout ? [] : o.layout || 'natural');
      if (typeof scatter === 'string') this.layout(scatter, o.density ?? 1);
      else for (const s of scatter) this.scatter(s);
    }

    add(kind = 'boulder', p = {}) {
      const R = this.R, kit = this.kit, world = kit.world, variants = VARIANTS[kind];
      if (!variants) throw new Error(`rocks: unknown kind "${kind}" (have: ${Object.keys(VARIANTS).join(', ')})`);
      const rv = R(), rs = R(), ry = R(), ra = R(), rt = R(), rh = R();
      const styleName = p.style || this.o.style || 'granite';
      let variant = p.variant ?? Math.floor(rv * variants) % variants;
      if (kind === 'outcrop' && p.variant === undefined) variant = styleName === 'slate' ? 3 + (variant % 2) : variant % 3;
      const scale = p.scale ?? 1;
      let sq = p.squash;
      if (!sq) {
        if (p.fixed || kind === 'scree' || kind === 'stone') sq = [1, 1, 1];
        else {
          const s3 = () => R();
          sq = kind === 'cliff' || kind === 'columns' ? [0.9 + 0.22 * s3(), 0.85 + 0.32 * s3(), 0.9 + 0.2 * s3()] : [0.8 + 0.45 * s3(), 0.7 + 0.65 * s3(), 0.8 + 0.45 * s3()];
        }
      }
      const pos = p.pos || [0, 0];
      const x = pos[0], z = pos.length === 3 ? pos[2] : pos[1];
      const dist = Math.hypot(x - this.center[0], z - this.center[1]);
      const lod = p.lod ?? (dist > this.lodDistance + scale * 3 || (scale < 0.14 && kind !== 'scree') ? 1 : 0);
      const geo = rockGeo(kind, variant, lod), radius = PLACE_R[kind]?.[lod]?.[variant] ?? geo.radius;
      const big = kind !== 'scree' && kind !== 'stone';
      let q = qAxis(0, 1, 0, p.yaw ?? ry * Math.PI * 2);
      const tilt = p.tilt ?? TILT[kind], ta = ra * Math.PI * 2;
      q = qMul(qAxis(Math.cos(ta), 0, Math.sin(ta), (rt - 0.5) * 2 * tilt), q);
      const align = p.align ?? (kind === 'cliff' || kind === 'outcrop' || kind === 'columns' ? 0.15 : 0.7);
      q = qMul(qUp(groundNormal(world, x, z, radius * scale * 0.6), align), q);
      const minY = geo.min[1] * sq[1] * scale, H = (geo.max[1] - geo.min[1]) * sq[1] * scale;
      const foot = radius * scale * Math.max(sq[0], sq[2]);
      let seat = pos.length === 3 ? 0 : groundUnder(world, x, z, foot * 0.72), fallen = false;
      if (pos.length !== 3 && !p.fixed && kind !== 'cliff' && kind !== 'outcrop' && kind !== 'columns') {
        let lo = 1e9, hi = -1e9;
        for (let k = 0; k < 8; k++) { const h = world.heightAt(x + Math.cos(k * 0.785) * foot, z + Math.sin(k * 0.785) * foot); lo = Math.min(lo, h); hi = Math.max(hi, h); }
        if (hi - lo > H * 1.2) { seat = lo; fallen = true; }
      }
      const y = pos.length === 3 ? pos[1] : seat - minY - (p.sink ?? SINK[kind]) * H;
      const style = p.style ? STYLES[p.style] : this.style;
      const cover = p.cover !== undefined ? p.cover : this.cover;
      const amount = cover ? (p.coverAmount ?? this.coverAmount) * (cover === 'moss' ? 0.45 + 0.55 * sstep(0.08, 0.7, scale) : 1) : 0;
      const tint = p.tint || this.o.tint || [1, 1, 1];
      const vary = 1 + (rh - 0.5) * 0.24, hue = (R() - 0.5) * 0.08;
      const texScale = style.texScale * FX.clamp(Math.pow(Math.max(scale, 0.05), 0.3), 0.55, 2.2) * (p.texScale ?? this.o.texScale ?? 1);
      let lift = cover ? Math.min(COVERS[cover].lift * (0.5 + amount), scale * 0.12) : 0, dusting = amount;
      let bed = null;
      if (cover === 'snow' && p.cap !== false && scale >= 0.35 && kind !== 'scree' && kind !== 'columns') {
        const cell = Math.min(0.14, Math.max(0.03, 0.0035 * dist, (2 * foot) / 150));
        const mesh = snowBed(world, geo, { at: [x, y, z], scale, q, sq }, amount, cell, this.snowNoise || (this.snowNoise = makeNoise((this.o.seed ?? 1) * 31 + 5)));
        if (mesh) {
          for (let k = 1; k < mesh.data.length; k += 2) mesh.data[k] = matIndex(world, cover) + 64;
          bed = { type: 'rock', ...mesh };
          kit.caps.push(bed);
          lift = 0;
          dusting = amount * 0.5;
        }
      }
      const batch = kit.batch(`rock/${kind}/${variant}/${lod}`, 'rock', () => new Batch(kit.G, [[geo.pos, 3], [geo.nor, 3], [geo.data, 4], [geo.smooth, 3]], geo.idx, [4, 4, 4, 4, 4, 4]));
      const data = [
        x, y, z, scale,
        q[0], q[1], q[2], q[3],
        sq[0], sq[1], sq[2], rs,
        matIndex(world, style.material), cover ? matIndex(world, cover) : 0, dusting, p.wet ?? this.o.wet ?? 0,
        style.tint[0] * tint[0] * vary * (1 + hue), style.tint[1] * tint[1] * vary, style.tint[2] * tint[2] * vary * (1 - hue), (p.strata ?? this.o.strata ?? style.strata) * (kind === 'cliff' || kind === 'outcrop' || kind === 'columns' ? -1 : 1),
        p.dirt ?? this.o.dirt ?? 0.75, texScale, lift, Math.min(H * 0.6, 3),
      ];
      batch.push(data);
      const info = { x, y, z, scale, radius: foot, height: H, top: y + geo.max[1] * sq[1] * scale, kind, variant, big, fixed: !!p.fixed, batch, data, apron: null, debris: [], bed };
      this.placed.push(info);
      const bedrock = kind === 'cliff' || kind === 'outcrop' || kind === 'columns';
      if (!fallen && p.apron !== false && this.o.apron !== false && (bedrock || (big && scale > 0.28) || (kind === 'stone' && scale > 0.3))) {
        const ax = v3.norm([1 - 2 * (q[1] * q[1] + q[2] * q[2]), 0, 2 * (q[0] * q[2] - q[3] * q[1])]);
        const hx = Math.max(-geo.min[0], geo.max[0]) * sq[0] * scale, hz = Math.max(-geo.min[2], geo.max[2]) * sq[2] * scale;
        const yaw = Math.atan2(-ax[2], ax[0]);
        info.apron = {
          type: 'rock', x, z, yaw, power: kind === 'cliff' ? 3 : 2, cover: -1,
          rx: hx * (kind === 'cliff' ? 1.2 : 1.42), rz: hz * (kind === 'cliff' ? 2.1 : 1.42),
          h: Math.min(kind === 'cliff' ? 0.085 * scale : kind === 'columns' ? 0.065 * scale : 0.11 * scale, 0.85), seed: rs,
        };
        kit.aprons.push(info.apron);
        kit.apronBatch = null;
      }
      if (this.o.talus !== false && p.talus !== false) {
        if (bedrock) this._talus(info, q, p);
        else if (big && scale > 0.4) this._skirt(info, p);
      }
      return info;
    }

    _onApron(a, x, z) {
      if (!a) return 0;
      const dx = x - a.x, dz = z - a.z, c = Math.cos(a.yaw), s = Math.sin(a.yaw);
      const u = Math.abs((c * dx - s * dz) / a.rx), w = Math.abs((s * dx + c * dz) / a.rz);
      const r = Math.pow(Math.pow(u, a.power) + Math.pow(w, a.power), 1 / a.power);
      return a.h * (1 - sstep(0.55, 1.0, r));
    }

    _chip(info, px, pz, sc, p, lift = 0) {
      const R = this.R;
      const kind = sc > 0.17 ? 'stone' : 'scree';
      const y = this.kit.world.heightAt(px, pz) + lift + this._onApron(info.apron, px, pz) * 0.8 + sc * (kind === 'scree' ? 0.02 : 0.06);
      const k = 0.62 + R() * 0.26, own = this._inherits(p), base = (own && (p.tint || this.o.tint)) || [1, 1, 1];
      info.debris.push(this.add(kind, { pos: [px, y - sc * 0.1, pz], scale: sc, style: p.style, cover: p.cover, tint: [k * base[0], k * 0.96 * base[1], k * 0.9 * base[2]], wet: own ? p.wet : undefined, dirt: 1, tilt: 0.45, lod: kind === 'scree' || sc < 0.25 ? 1 : undefined, squash: [1, 0.6 + R() * 0.4, 1], apron: false, talus: false }));
    }

    _inherits(p) { return p.talusInherit !== false && this.o.talusInherit !== false; }

    _skirt(info, p) {
      const R = this.R, { x, z, radius, scale } = info, a0 = R() * 6.283;
      const far = Math.hypot(x - this.center[0], z - this.center[1]) > this.lodDistance;
      const count = Math.round(Math.min(far ? 12 : 46, 14 + radius * 20) * (this.o.density ?? 1) * (far ? 0.45 : 1));
      for (let i = 0; i < count; i++) {
        const lobe = a0 + [0, 2.1, 3.9][i % 3];
        const a = i % 4 === 3 ? R() * 6.283 : lobe + (R() - 0.5) * (R() + 0.35) * 1.7;
        const d = radius * (0.74 + Math.pow(R(), 1.8) * (i % 9 === 8 ? 1.1 : 0.5));
        const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        const sc = Math.max(0.022, Math.min(0.24, scale * (0.022 + 0.11 * Math.pow(R(), 3.2))));
        if (Math.hypot(px - this.center[0], pz - this.center[1]) < this.stage * (sc > 0.09 ? 0.75 : 0.35)) continue;
        this._chip(info, px, pz, sc, p);
      }
    }

    _talus(info, q, p) {
      const R = this.R, { x, z, scale, kind } = info;
      const rot = (v) => { const t = [q[1] * v[2] - q[2] * v[1] + q[3] * v[0], q[2] * v[0] - q[0] * v[2] + q[3] * v[1], q[0] * v[1] - q[1] * v[0] + q[3] * v[2]];
        return [v[0] + 2 * (q[1] * t[2] - q[2] * t[1]), v[1] + 2 * (q[2] * t[0] - q[0] * t[2]), v[2] + 2 * (q[0] * t[1] - q[1] * t[0])]; };
      const along = rot([1, 0, 0]);
      let face = rot([0, 0, 1]);
      if (face[0] * (this.center[0] - x) + face[2] * (this.center[1] - z) < 0) face = [-face[0], -face[1], -face[2]];
      const cliff = kind === 'cliff';
      const depth = cliff ? 0.27 : kind === 'columns' ? 0.6 : 0.62, span = cliff ? 0.98 : 0.95;
      const tiers = cliff
        ? [{ n: 22, out: [0.1, 0.34], size: [0.035, 0.075], lift: 0 }, { n: 34, out: [0.03, 0.16], size: [0.022, 0.045], lift: 0.035 }, { n: 60, out: [-0.02, 0.09], size: [0.009, 0.026], lift: 0.07 }]
        : [{ n: 6, out: [0.08, 0.45], size: [0.05, 0.13], lift: 0 }, { n: 10, out: [0.02, 0.2], size: [0.03, 0.07], lift: 0.02 }, { n: 22, out: [0.0, 0.5], size: [0.012, 0.035], lift: 0 }];
      const far = Math.hypot(x - this.center[0], z - this.center[1]) > this.lodDistance + scale * 2;
      let ti = 0;
      for (const t of tiers) {
        const count = Math.round(t.n * (this.o.density ?? 1) * (far && ti === 2 ? 0.3 : 1));
        const heaps = [R() * 2 - 1, R() * 2 - 1, R() * 2 - 1];
        for (let i = 0; i < count; i++) {
          const u = i % 3 ? FX.clamp(heaps[(R() * 3) | 0] + (R() - 0.5) * 0.7, -1, 1) * span : (R() * 2 - 1) * span;
          const out = (depth + t.out[0] + (t.out[1] - t.out[0]) * Math.pow(R(), 1.6)) * scale;
          const px = x + along[0] * u * scale + face[0] * out, pz = z + along[2] * u * scale + face[2] * out;
          const sc = Math.max(0.07, scale * (t.size[0] + (t.size[1] - t.size[0]) * Math.pow(R(), 1.8)));
          if (Math.hypot(px - this.center[0], pz - this.center[1]) < this.stage * 0.8 + sc) continue;
          const lift = t.lift * scale * (0.4 + 0.6 * R()) * (1 - Math.abs(u) * 0.4);
          if (sc > 0.3) {
            const y = this.kit.world.heightAt(px, pz) + lift + this._onApron(info.apron, px, pz) * 0.7 + sc * 0.08;
            const own = this._inherits(p);
            info.debris.push(this.add(i % 3 === 0 ? 'block' : 'stone', { pos: [px, y, pz], scale: sc, style: p.style, tint: own ? p.tint : undefined, wet: own ? p.wet : undefined, tilt: 0.4, apron: false, talus: false }));
          } else this._chip(info, px, pz, sc, p, lift);
        }
        ti++;
      }
    }

    _free(x, z, r, kind, spacing, avoid) {
      const small = kind === 'scree' || kind === 'stone';
      if (Math.hypot(x - this.center[0], z - this.center[1]) < this.stage * (kind === 'scree' ? 0.7 : 1) + r * (small ? 1 : 1.1)) return false;
      for (const [ax, az, ar] of this.avoid) if (Math.hypot(x - ax, z - az) < ar + r) return false;
      for (const [ax, az, ar] of avoid) if (Math.hypot(x - ax, z - az) < ar + r) return false;
      if (!small) for (const o of this.placed) if (o.big && Math.hypot(x - o.x, z - o.z) < (r + o.radius) * spacing) return false;
      return true;
    }

    scatter(s = {}) {
      const { kind = 'boulder', count = 10, ring = [6, 30], arc, scale = [0.3, 1.2], bias = 2.4, cluster = 1, spread = 2.2, spacing = 0.75, avoid = [] } = s;
      const center = s.center || this.center, R = this.R, out = [];
      let tries = 0;
      while (out.length < count && tries < count * 14 + 20) {
        tries++;
        const a = arc ? arc[0] + R() * (arc[1] - arc[0]) : R() * Math.PI * 2;
        const rr = Math.sqrt(ring[0] * ring[0] + R() * (ring[1] * ring[1] - ring[0] * ring[0]));
        const cx = center[0] + Math.sin(a) * rr, cz = center[1] + Math.cos(a) * rr;
        const lead = scale[0] + (scale[1] - scale[0]) * Math.pow(R(), cluster > 1 ? bias * 0.6 : bias);
        if (!this._free(cx, cz, lead, kind, spacing, avoid)) continue;
        const yaw = s.face ? a + (R() - 0.5) * 0.7 : s.yaw;
        out.push(this.add(kind, { ...s, pos: [cx, cz], scale: lead, yaw }));
        for (let m = 1; m < cluster && out.length < count; m++) {
          const b = R() * Math.PI * 2, d = lead * (0.75 + R() * spread), sc = Math.max(scale[0] * 0.6, lead * (0.18 + 0.45 * R()));
          const x = cx + Math.cos(b) * d, z = cz + Math.sin(b) * d;
          if (this._free(x, z, sc, 'stone', spacing, avoid)) out.push(this.add(kind, { ...s, pos: [x, z], scale: sc }));
        }
      }
      return out;
    }

    layout(name, density = 1) {
      const n = (k) => Math.max(1, Math.round(k * density)), stage = this.stage;
      const back = [Math.PI * 0.45, Math.PI * 1.55], sides = [Math.PI * 0.3, Math.PI * 1.7];
      const debris = (style) => {
        this.scatter({ kind: 'stone', count: n(46), ring: [stage * 0.9, stage + 17], scale: [0.08, 0.34], bias: 2.6, cluster: 3, spread: 2.5, style });
        this.scatter({ kind: 'scree', count: n(300), ring: [stage * 0.7, stage + 13], scale: [0.022, 0.1], bias: 2.4, cluster: 9, spread: 7, style });
      };
      if (name === 'natural') {
        const [cx, cz] = this.center, far = 39 + this.R() * 3;
        for (let i = -2; i <= 2; i++) {
          const a = Math.PI + i * 0.23 + (this.R() - 0.5) * 0.07, rr = far + Math.abs(i) * 0.9 + (this.R() - 0.5) * 4;
          const sc = 9.6 - Math.abs(i) * 1.5 + this.R() * 1.3;
          this.add('cliff', { pos: [cx + Math.sin(a) * rr, cz + Math.cos(a) * rr], scale: sc, yaw: a + (this.R() - 0.5) * 0.4 });
        }
        this.scatter({ kind: 'outcrop', count: n(4), ring: [stage + 10, 30], arc: back, scale: [2.2, 4.6], bias: 1.3 });
        this.scatter({ kind: 'boulder', count: n(34), ring: [stage + 5, 32], arc: sides, scale: [0.45, 1.9], cluster: 3 });
        this.scatter({ kind: 'boulder', count: n(12), ring: [stage + 1.5, stage + 9], scale: [0.25, 0.85], cluster: 3, spread: 1.6 });
        this.scatter({ kind: 'slab', count: n(9), ring: [stage + 1, 20], scale: [0.45, 1.4], cluster: 2 });
        this.scatter({ kind: 'block', count: n(20), ring: [stage + 2, 24], scale: [0.2, 0.8], cluster: 4 });
        debris();
      } else if (name === 'boulders') {
        this.scatter({ kind: 'boulder', count: n(12), ring: [stage + 1, stage + 8], scale: [0.45, 1.3], bias: 2, cluster: 3, spread: 1.4 });
        this.scatter({ kind: 'boulder', count: n(52), ring: [stage + 6, 36], scale: [0.4, 2.4], bias: 2.6, cluster: 4 });
        this.scatter({ kind: 'outcrop', count: n(3), ring: [22, 36], arc: back, scale: [2.0, 3.6] });
        this.scatter({ kind: 'slab', count: n(8), ring: [stage + 1, 24], scale: [0.4, 1.4] });
        debris();
      } else if (name === 'canyon') {
        for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
          const z = 6 - i * 12.5 + this.R() * 3, x = side * (stage + 10 + this.R() * 5 + i * 1.2);
          this.add('cliff', { pos: [x, z], scale: 7.5 + this.R() * 2.5, yaw: side * Math.PI * 0.5 + (this.R() - 0.5) * 0.35, sink: 0.18 });
        }
        this.add('cliff', { pos: [-7, -46], scale: 11, yaw: 0.12 });
        this.add('cliff', { pos: [12, -50], scale: 10, yaw: -0.25 });
        this.scatter({ kind: 'outcrop', count: n(3), ring: [stage + 6, 20], arc: sides, scale: [1.6, 2.8] });
        this.scatter({ kind: 'block', count: n(26), ring: [stage + 1, 20], scale: [0.25, 1.1], cluster: 4 });
        this.scatter({ kind: 'boulder', count: n(12), ring: [stage + 2, 26], scale: [0.4, 1.4], cluster: 3 });
        debris();
      } else if (name === 'basalt') {
        this.scatter({ kind: 'columns', count: n(7), ring: [stage + 8, 26], arc: back, scale: [2.0, 4.2], bias: 1.2, spacing: 0.7 });
        this.scatter({ kind: 'columns', count: n(5), ring: [stage + 3, 14], arc: sides, scale: [0.8, 1.6], bias: 1 });
        this.scatter({ kind: 'cliff', count: 2, ring: [36, 48], arc: [Math.PI * 0.75, Math.PI * 1.25], scale: [8, 11], bias: 1, spacing: 0.5, face: true });
        this.scatter({ kind: 'boulder', count: n(20), ring: [stage + 1, 28], scale: [0.25, 1.0], cluster: 3, style: 'lava' });
        this.scatter({ kind: 'block', count: n(24), ring: [stage, 20], scale: [0.15, 0.7], cluster: 4, style: 'lava' });
        debris('lava');
      } else if (name === 'rubble') {
        this.scatter({ kind: 'block', count: n(36), ring: [stage + 0.5, 18], scale: [0.14, 0.6], cluster: 5 });
        this.scatter({ kind: 'boulder', count: n(8), ring: [stage + 4, 26], scale: [0.4, 1.1] });
        debris();
      } else if (name === 'ridge') {
        this.scatter({ kind: 'outcrop', count: n(8), ring: [stage + 8, 34], arc: back, scale: [2, 5.5], bias: 1.4, spacing: 0.6 });
        this.scatter({ kind: 'slab', count: n(22), ring: [stage + 1, 30], scale: [0.5, 2.0], cluster: 3, tilt: 0.3 });
        this.scatter({ kind: 'boulder', count: n(14), ring: [stage + 2, 28], scale: [0.3, 1.1], cluster: 3 });
        debris();
      } else if (name !== 'none') throw new Error(`rocks: unknown layout "${name}"`);
    }

    remove(info) {
      const i = this.placed.indexOf(info), j = info.batch.list.indexOf(info.data);
      if (i < 0 || j < 0) return;
      const k = this.kit.aprons.indexOf(info.apron);
      if (k >= 0) { this.kit.aprons.splice(k, 1); this.kit.apronBatch = null; }
      const c = this.kit.caps.indexOf(info.bed);
      if (c >= 0) this.kit.caps.splice(c, 1)[0].batch?.destroy();
      for (const d of info.debris) this.remove(d);
      this.placed.splice(this.placed.indexOf(info), 1);
      info.batch.list.splice(j, 1);
      info.batch.dirty = true;
      this.kit.dirty = true;
    }
    clear() { this.placed.length = 0; this.kit.clear('rock'); }
    get triangles() { let t = 0; for (const b of this.kit.batches.values()) if (b.type === 'rock') t += b.triangles; return t; }
    drawShadow(world) { this.kit.drawShadow(world, 'rock'); }
    draw(world, f) { this.kit.draw(world, f, 'rock'); }
  }
  const AXES = [[0, 1, 2], [1, 0, 2], [2, 0, 1]];
  function chamferBox(sx, sy, sz, bevel = 0.012) {
    const h = [sx / 2, sy / 2, sz / 2], b = Math.min(bevel, h[0] * 0.45, h[1] * 0.45, h[2] * 0.45);
    const order = [0, 1, 2].sort((i, j) => h[j] - h[i]);
    const p = [], n = [], idx = [];
    const vid = new Map();
    const vert = (face, sgn, corner) => {
      const key = face * 100 + (sgn + 1) * 10 + corner;
      let v = vid.get(key);
      if (v !== undefined) return v;
      const q = [0, 0, 0], nn = [0, 0, 0];
      for (let a = 0; a < 3; a++) { const s = (corner >> a) & 1 ? 1 : -1; q[a] = s * (a === face ? h[a] : h[a] - b); }
      nn[face] = sgn;
      v = p.length / 3;
      p.push(q[0], q[1], q[2]);
      n.push(nn[0], nn[1], nn[2]);
      vid.set(key, v);
      return v;
    };
    const tri = (a, b2, c) => {
      const ux = p[b2 * 3] - p[a * 3], uy = p[b2 * 3 + 1] - p[a * 3 + 1], uz = p[b2 * 3 + 2] - p[a * 3 + 2];
      const vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2];
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      const out = cx * (p[a * 3] + p[b2 * 3] + p[c * 3]) + cy * (p[a * 3 + 1] + p[b2 * 3 + 1] + p[c * 3 + 1]) + cz * (p[a * 3 + 2] + p[b2 * 3 + 2] + p[c * 3 + 2]);
      if (out >= 0) idx.push(a, b2, c); else idx.push(a, c, b2);
    };
    const quad = (a, b2, c, d) => { tri(a, b2, c); tri(a, c, d); };
    for (let f = 0; f < 3; f++) for (const s of [-1, 1]) {
      const [, u, w] = AXES[f];
      const c = (i, j) => (s > 0 ? 1 << f : 0) | (i << u) | (j << w);
      quad(vert(f, s, c(0, 0)), vert(f, s, c(1, 0)), vert(f, s, c(1, 1)), vert(f, s, c(0, 1)));
    }
    for (let e = 0; e < 3; e++) {
      const [, a, c2] = AXES[e];
      for (const sa of [0, 1]) for (const sc of [0, 1]) {
        const k0 = (sa << a) | (sc << c2), k1 = k0 | (1 << e);
        quad(vert(a, sa * 2 - 1, k0), vert(a, sa * 2 - 1, k1), vert(c2, sc * 2 - 1, k1), vert(c2, sc * 2 - 1, k0));
      }
    }
    for (let k = 0; k < 8; k++) tri(vert(0, k & 1 ? 1 : -1, k), vert(1, k & 2 ? 1 : -1, k), vert(2, k & 4 ? 1 : -1, k));
    const t = [];
    for (let i = 0; i < p.length; i += 3) t.push(p[i + order[0]], p[i + order[1]], p[i + order[2]]);
    const l = [];
    for (let i = 0; i < n.length; i += 3) l.push(n[i + order[0]], n[i + order[1]], n[i + order[2]]);
    return { p, n, t, l, i: idx, h: [h[order[0]], h[order[1]], h[order[2]]], box: h };
  }

  function lathe(profile, sides = 24, { grain = 'y', squash = null, girth = 0 } = {}) {
    const rows = [];
    const seg = [];
    for (let k = 0; k + 1 < profile.length; k++) {
      const [r0, y0] = profile[k], [r1, y1] = profile[k + 1];
      const dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy) || 1;
      seg.push([dy / l, -dr / l, l]);
    }
    let len = 0;
    for (let k = 0; k < profile.length; k++) {
      const [r, y, paint = 1] = profile[k];
      if (k > 0) len += seg[k - 1][2];
      const a = seg[k - 1], b = seg[k];
      if (a && b && a[0] * b[0] + a[1] * b[1] > 0.75) rows.push({ r, y, paint, len, n: [a[0] + b[0], a[1] + b[1]], join: true });
      else {
        if (a) rows.push({ r, y, paint, len, n: a, join: false });
        if (b) rows.push({ r, y, paint, len, n: b, join: true });
      }
    }
    const p = [], n = [], t = [], w = [], idx = [];
    for (const row of rows) {
      const l = Math.hypot(row.n[0], row.n[1]) || 1;
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
        const rr = row.r * (squash ? squash(a, row.y) : 1);
        p.push(c * rr, row.y, sn * rr);
        n.push((c * row.n[0]) / l, row.n[1] / l, (sn * row.n[0]) / l);
        const arc = a * (girth || Math.max(row.r, 0.05));
        t.push(grain === 'y' ? row.len : arc, grain === 'y' ? arc : row.len, 0);
        w.push(row.paint);
      }
    }
    const N = sides + 1;
    for (let k = 0; k + 1 < rows.length; k++) {
      if (!rows[k].join) continue;
      for (let s = 0; s < sides; s++) {
        const a = k * N + s, b = a + 1, c = a + N, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    return { p, n, t, i: idx, h: [0, 0, 0], w, box: [Math.max(...profile.map((q) => q[0])), 0, 0], ys: [profile[0][1], Math.max(...profile.map((q) => q[1]))] };
  }

  function tube(pts, r, sides = 10, caps = true) {
    const p = [], n = [], t = [], idx = [];
    let len = 0, side = null;
    const frames = [];
    for (let k = 0; k < pts.length; k++) {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
      const d = v3.norm(v3.sub(b, a));
      if (k) len += v3.len(v3.sub(pts[k], pts[k - 1]));
      if (!side) side = v3.norm(v3.cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
      else side = v3.norm(v3.sub(side, v3.scale(d, v3.dot(side, d))));
      frames.push({ c: pts[k], d, x: side, y: v3.cross(d, side), len });
    }
    for (const f of frames) for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      const nx = f.x[0] * c + f.y[0] * sn, ny = f.x[1] * c + f.y[1] * sn, nz = f.x[2] * c + f.y[2] * sn;
      p.push(f.c[0] + nx * r, f.c[1] + ny * r, f.c[2] + nz * r);
      n.push(nx, ny, nz);
      t.push(f.len, a * r, 0);
    }
    const N = sides + 1;
    for (let k = 0; k + 1 < frames.length; k++) for (let s = 0; s < sides; s++) {
      const a = k * N + s, b = a + 1, c = a + N, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
    if (caps) for (const [f, sgn] of [[frames[0], -1], [frames[frames.length - 1], 1]]) {
      const base = p.length / 3;
      p.push(f.c[0], f.c[1], f.c[2]); n.push(f.d[0] * sgn, f.d[1] * sgn, f.d[2] * sgn); t.push(0, 0, 0);
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
        p.push(f.c[0] + (f.x[0] * c + f.y[0] * sn) * r, f.c[1] + (f.x[1] * c + f.y[1] * sn) * r, f.c[2] + (f.x[2] * c + f.y[2] * sn) * r);
        n.push(f.d[0] * sgn, f.d[1] * sgn, f.d[2] * sgn);
        t.push(c * r, sn * r, 0);
      }
      for (let s = 0; s < sides; s++) {
        if (sgn > 0) idx.push(base, base + 1 + s, base + 2 + s);
        else idx.push(base, base + 2 + s, base + 1 + s);
      }
    }
    return { p, n, t, i: idx, h: [0, 0, 0], thin: r, path: pts };
  }

  function triangulate(poly) {
    const area = poly.reduce((s, [x, y], i) => { const [u, v] = poly[(i + 1) % poly.length]; return s + x * v - u * y; }, 0);
    const ids = poly.map((_, i) => i);
    if (area < 0) ids.reverse();
    const out = [];
    const cross = (a, b, c) => (poly[b][0] - poly[a][0]) * (poly[c][1] - poly[a][1]) - (poly[b][1] - poly[a][1]) * (poly[c][0] - poly[a][0]);
    let guard = 0;
    while (ids.length > 3 && guard++ < 1000) {
      for (let k = 0; k < ids.length; k++) {
        const a = ids[(k + ids.length - 1) % ids.length], b = ids[k], c = ids[(k + 1) % ids.length];
        if (cross(a, b, c) <= 1e-12) continue;
        if (ids.some((m) => m !== a && m !== b && m !== c && cross(a, b, m) >= 0 && cross(b, c, m) >= 0 && cross(c, a, m) >= 0)) continue;
        out.push(a, b, c);
        ids.splice(k, 1);
        break;
      }
    }
    out.push(ids[0], ids[1], ids[2]);
    return out;
  }
  function prism(poly, depth) {
    const p = [], n = [], t = [], idx = [];
    const area = poly.reduce((s, [x, y], i) => { const [u, v] = poly[(i + 1) % poly.length]; return s + x * v - u * y; }, 0);
    const P = area < 0 ? poly.slice().reverse() : poly;
    const vert = (x, y, z, nx, ny, nz, u, v) => { p.push(x, y, z); n.push(nx, ny, nz); t.push(u, v, 0); return p.length / 3 - 1; };
    let run = 0;
    for (let k = 0; k < P.length; k++) {
      const [ax, ay] = P[k], [bx, by] = P[(k + 1) % P.length];
      const l = Math.hypot(bx - ax, by - ay), nx = (by - ay) / l, ny = -(bx - ax) / l, d = depth / 2;
      const a = vert(ax, ay, -d, nx, ny, 0, -d, run), b = vert(bx, by, -d, nx, ny, 0, -d, run + l), c = vert(bx, by, d, nx, ny, 0, d, run + l), e = vert(ax, ay, d, nx, ny, 0, d, run);
      idx.push(a, b, c, a, c, e);
      run += l;
    }
    const tris = triangulate(P);
    for (const s of [-1, 1]) {
      const base = p.length / 3;
      for (const [x, y] of P) vert(x, y, (s * depth) / 2, 0, 0, s, x, y);
      for (let k = 0; k < tris.length; k += 3) {
        if (s > 0) idx.push(base + tris[k], base + tris[k + 1], base + tris[k + 2]);
        else idx.push(base + tris[k], base + tris[k + 2], base + tris[k + 1]);
      }
    }
    const xs = P.map((q) => q[0]), ys = P.map((q) => q[1]);
    const bx = (Math.max(...xs) - Math.min(...xs)) / 2, by = (Math.max(...ys) - Math.min(...ys)) / 2;
    return { p, n, t, i: idx, h: [0, 0, 0], box: [bx, by, depth / 2], mid: [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2, 0] };
  }

  function corrugated(width, height, pitch, depth, thick = 0.006, shape = 'trapezoid', ribShade = true) {
    const xs = [];
    const count = Math.max(1, Math.round(width / pitch)), pw = width / count;
    for (let k = 0; k < count; k++) {
      const x0 = -width / 2 + k * pw;
      if (shape === 'trapezoid') xs.push([x0, 0], [x0 + pw * 0.22, 0], [x0 + pw * 0.36, depth], [x0 + pw * 0.72, depth], [x0 + pw * 0.86, 0]);
      else for (let j = 0; j < 8; j++) xs.push([x0 + (j / 8) * pw, depth * (0.5 - 0.5 * Math.cos((j / 8) * Math.PI * 2))]);
    }
    xs.push([width / 2, 0]);
    const p = [], n = [], t = [], idx = [], ao = [];
    const vert = (x, y, z, nx, ny, nz, u, v, occ = 1) => { p.push(x, y, z); n.push(nx, ny, nz); t.push(u, v, 0); ao.push(occ); return p.length / 3 - 1; };
    const occAt = (z, s) => (ribShade ? FX.lerp(0.76, 1, FX.clamp(s > 0 ? z / depth : 1 - z / depth, 0, 1)) : 1);
    const hy = height / 2, th = thick / 2;
    let run = 0;
    for (let k = 0; k + 1 < xs.length; k++) {
      const [ax, az] = xs[k], [bx, bz] = xs[k + 1];
      const l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l;
      for (const s of [1, -1]) {
        const o = s * th;
        const oa = occAt(az, s), ob = occAt(bz, s);
        const a0 = vert(ax, -hy, az + o, nx * s, 0, nz * s, -hy, run, oa), b0 = vert(bx, -hy, bz + o, nx * s, 0, nz * s, -hy, run + l, ob);
        const b1 = vert(bx, hy, bz + o, nx * s, 0, nz * s, hy, run + l, ob), a1 = vert(ax, hy, az + o, nx * s, 0, nz * s, hy, run, oa);
        if (s > 0) idx.push(a0, b0, b1, a0, b1, a1); else idx.push(a0, b1, b0, a0, a1, b1);
      }
      for (const s of [1, -1]) {
        const y = s * hy;
        const oa = occAt(az, 1), ob = occAt(bz, 1);
        const a0 = vert(ax, y, az - th, 0, s, 0, run, 0, oa), b0 = vert(bx, y, bz - th, 0, s, 0, run + l, 0, ob);
        const b1 = vert(bx, y, bz + th, 0, s, 0, run + l, thick, ob), a1 = vert(ax, y, az + th, 0, s, 0, run, thick, oa);
        if (s > 0) idx.push(a0, b1, b0, a0, a1, b1); else idx.push(a0, b0, b1, a0, b1, a1);
      }
      run += l;
    }
    return { p, n, t, i: idx, ao, h: [0, 0, 0], box: [width / 2, height / 2, depth / 2 + thick], mid: [0, 0, depth / 2] };
  }

  function latticeBox(lx, ly, lz, seg = 0.08) {
    const nx = Math.max(2, Math.round(lx / seg)), ny = Math.max(2, Math.round(ly / seg)), nz = Math.max(2, Math.round(lz / seg));
    const pos = [], tris = [], ids = new Map();
    const v = (i, j, k) => {
      const key = i + (nx + 1) * (j + (ny + 1) * k);
      let id = ids.get(key);
      if (id === undefined) { id = pos.length / 3; ids.set(key, id); pos.push((i / nx - 0.5) * lx, (j / ny - 0.5) * ly, (k / nz - 0.5) * lz); }
      return id;
    };
    const quad = (a, b, c, d, flip) => { if (flip) tris.push(a, c, b, a, d, c); else tris.push(a, b, c, a, c, d); };
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (const k of [0, nz]) quad(v(i, j, k), v(i + 1, j, k), v(i + 1, j + 1, k), v(i, j + 1, k), k === 0);
    for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) for (const i of [0, nx]) quad(v(i, j, k), v(i, j + 1, k), v(i, j + 1, k + 1), v(i, j, k + 1), i === 0);
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) for (const j of [0, ny]) quad(v(i, j, k), v(i, j, k + 1), v(i + 1, j, k + 1), v(i + 1, j, k), j === 0);
    return { pos, tris };
  }

  function meshPart(mesh, { crease = 0.75, box = null, aoAt = null, mid = null } = {}) {
    const m = shadeMesh(mesh.pos, mesh.tris, crease);
    let ao = null;
    if (aoAt) {
      const at = new Map();
      for (let i = 0; i < mesh.pos.length; i += 3) at.set(mesh.pos[i] + ',' + mesh.pos[i + 1] + ',' + mesh.pos[i + 2], aoAt[i / 3]);
      ao = [];
      for (let i = 0; i < m.pos.length; i += 3) ao.push(at.get(m.pos[i] + ',' + m.pos[i + 1] + ',' + m.pos[i + 2]) ?? 1);
    } else ao = m.curv.map((c) => clamp01(1 + Math.min(0, c) * 1.2));
    return { p: m.pos, n: m.nor, t: m.pos, l: m.nor, i: m.idx, h: [0, 0, 0], ao, box, mid };
  }

  function chipped(lx, ly, lz, { seed = 1, seg = 0.07, round = 0.018, chips = 5, depth = 0.07, rough = 0.012, crease = 0.75, joints = true } = {}) {
    const R = FX.rng(seed * 2741 + 11), N = makeNoise(seed + 40);
    const mesh = latticeBox(lx, ly, lz, seg), pos = mesh.pos;
    const h = [lx / 2, ly / 2, lz / 2];
    const planes = [];
    for (let c = 0; c < chips; c++) {
      const n = [R() < 0.5 ? -1 : 1, R() < 0.5 ? -1 : 1, R() < 0.5 ? -1 : 1];
      if (R() < 0.55) n[(R() * 3) | 0] = 0;
      const d = v3.norm([n[0] + (R() - 0.5) * 0.7, n[1] + (R() - 0.5) * 0.7, n[2] + (R() - 0.5) * 0.7]);
      const support = Math.abs(d[0]) * h[0] + Math.abs(d[1]) * h[1] + Math.abs(d[2]) * h[2];
      planes.push([d[0], d[1], d[2], support - depth * (0.25 + 0.75 * R() * R())]);
    }
    const r = Math.min(round, h[0] * 0.4, h[1] * 0.4, h[2] * 0.4);
    const off = R() * 40, ao = [];
    for (let i = 0; i < pos.length; i += 3) {
      let x = pos[i], y = pos[i + 1], z = pos[i + 2];
      const cx = Math.max(-h[0] + r, Math.min(h[0] - r, x)), cy = Math.max(-h[1] + r, Math.min(h[1] - r, y)), cz = Math.max(-h[2] + r, Math.min(h[2] - r, z));
      let dx = x - cx, dy = y - cy, dz = z - cz;
      const l = Math.hypot(dx, dy, dz) || 1;
      dx /= l; dy /= l; dz /= l;
      x = cx + dx * r; y = cy + dy * r; z = cz + dz * r;
      for (const [a, b, c, d] of planes) {
        const e = x * a + y * b + z * c - d;
        if (e > 0) { x -= a * e; y -= b * e; z -= c * e; }
      }
      const bump = N.fbm(x * 5 + off, y * 5, z * 5, 3) * rough * 2.2 + N.fbm(x * 17, y * 17 + off, z * 17, 2) * rough * 0.8;
      pos[i] = x + dx * bump; pos[i + 1] = y + dy * bump; pos[i + 2] = z + dz * bump;
      const m = [h[0] - Math.abs(x), h[1] - Math.abs(y), h[2] - Math.abs(z)].sort((a, b) => a - b);
      ao.push(joints ? 0.62 + 0.38 * sstep(0.0, 0.06, m[1]) : 1);
    }
    return meshPart(mesh, { crease, box: h, aoAt: ao });
  }

  function sweepMesh(profile, length, seg = 0.1, step = 0.12) {
    const ring = [];
    for (let k = 0; k < profile.length; k++) {
      const a = profile[k], b = profile[(k + 1) % profile.length];
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      for (let j = 0; j < n; j++) ring.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]);
    }
    const M = ring.length, rows = Math.max(1, Math.round(length / seg));
    const pos = [], tris = [];
    for (let r = 0; r <= rows; r++) for (let k = 0; k < M; k++) pos.push(ring[k][0], ring[k][1], (r / rows - 0.5) * length);
    for (let r = 0; r < rows; r++) for (let k = 0; k < M; k++) {
      const a = r * M + k, b = r * M + ((k + 1) % M), c = a + M, d = b + M;
      tris.push(a, b, d, a, d, c);
    }
    const cap = triangulate(ring);
    const last = rows * M;
    for (let k = 0; k < cap.length; k += 3) {
      tris.push(cap[k], cap[k + 2], cap[k + 1]);
      tris.push(last + cap[k], last + cap[k + 1], last + cap[k + 2]);
    }
    return { pos, tris };
  }

  function shaftMesh(height, radiusAt, sides = 64, rows = 16, topAt = null) {
    const pos = [], tris = [];
    for (let r = 0; r <= rows; r++) for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2, f = r / rows;
      const c = Math.cos(a), sn = Math.sin(a);
      const y = f * (topAt ? topAt(c, sn) : height);
      const rr = radiusAt(a, y);
      pos.push(c * rr, y, sn * rr);
    }
    for (let r = 0; r < rows; r++) for (let s = 0; s < sides; s++) {
      const a = r * sides + s, b = r * sides + ((s + 1) % sides), c = a + sides, d = b + sides;
      tris.push(a, c, b, b, c, d);
    }
    for (const [row, up] of [[0, false], [rows, true]]) {
      let prev = Array.from({ length: sides }, (_, s) => row * sides + s);
      const mean = prev.reduce((a, i) => a + pos[i * 3 + 1], 0) / sides;
      for (const f of (up && topAt ? [0.86, 0.7, 0.54, 0.38, 0.2] : [0.68, 0.36])) {
        const cur = [];
        for (let s = 0; s < sides; s++) {
          const a = (s / sides) * Math.PI * 2, i = row * sides + s;
          cur.push(pos.length / 3);
          pos.push(pos[i * 3] * f, up && topAt ? topAt(Math.cos(a) * f, Math.sin(a) * f) : pos[i * 3 + 1], pos[i * 3 + 2] * f);
        }
        for (let s = 0; s < sides; s++) {
          const n = (s + 1) % sides;
          if (up) tris.push(prev[s], cur[s], prev[n], prev[n], cur[s], cur[n]);
          else tris.push(prev[s], prev[n], cur[s], prev[n], cur[n], cur[s]);
        }
        prev = cur;
      }
      const c = pos.length / 3;
      pos.push(0, up && topAt ? topAt(0, 0) : mean, 0);
      for (let s = 0; s < sides; s++) {
        const n = (s + 1) % sides;
        if (up) tris.push(prev[s], c, prev[n]);
        else tris.push(prev[s], prev[n], c);
      }
    }
    return { pos, tris };
  }

  class Builder {
    constructor(seed = 1) {
      this.R = FX.rng(seed * 15485863 + 7);
      this.data = [[], [], [], [], [], [], []];
      this.idx = [];
      this.solids = [];
      this.n = 0;
    }
    add(part, s = {}) {
      const at = s.at || [0, 0, 0], sc = s.scale || [1, 1, 1];
      let q = s.rot || [0, 0, 0, 1];
      if (s.yaw || s.pitch || s.roll) q = qMul(qMul(qAxis(0, 1, 0, s.yaw || 0), qMul(qAxis(1, 0, 0, s.pitch || 0), qAxis(0, 0, 1, s.roll || 0))), q);
      const rot = (x, y, z) => {
        const tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x);
        return [x + q[3] * tx + q[1] * tz - q[2] * ty, y + q[3] * ty + q[2] * tx - q[0] * tz, z + q[3] * tz + q[0] * ty - q[1] * tx];
      };
      const [pos, nor, tc, half, mat, col, ln] = this.data;
      const color = s.color || [1, 1, 1], flags = s.flags ?? 0, paint = s.paint ?? 0, layer = s.mat || 'rust';
      const seed = s.seed ?? this.R();
      const base = this.n, count = part.p.length / 3;
      for (let v = 0; v < count; v++) {
        const w = rot(part.p[v * 3] * sc[0], part.p[v * 3 + 1] * sc[1], part.p[v * 3 + 2] * sc[2]);
        const m = v3.norm(rot(part.n[v * 3] / sc[0], part.n[v * 3 + 1] / sc[1], part.n[v * 3 + 2] / sc[2]));
        pos.push(w[0] + at[0], w[1] + at[1], w[2] + at[2]);
        nor.push(m[0], m[1], m[2]);
        tc.push(part.t[v * 3], part.t[v * 3 + 1], part.t[v * 3 + 2]);
        half.push(part.thin || part.h[0], part.h[1], part.h[2]);
        mat.push(layer, paint * (part.w ? part.w[v] : 1), (s.ao ?? 1) * (part.ao ? part.ao[v] : 1), seed);
        col.push(color[0], color[1], color[2], flags);
        if (part.l) ln.push(part.l[v * 3], part.l[v * 3 + 1], part.l[v * 3 + 2]);
        else ln.push(0, 0, 1);
      }
      for (const i of part.i) this.idx.push(base + i);
      this.n += count;
      if (s.solid !== false && part.box && part.box[1] >= 0) {
        const b = part.box, mid = part.mid || [0, 0, 0];
        let he = b, c = mid;
        if (part.ys) { he = [b[0] * 0.82, (part.ys[1] - part.ys[0]) / 2, b[0] * 0.82]; c = [0, (part.ys[0] + part.ys[1]) / 2, 0]; }
        const cw = rot(c[0] * sc[0], c[1] * sc[1], c[2] * sc[2]);
        this.solids.push({ c: [cw[0] + at[0], cw[1] + at[1], cw[2] + at[2]], h: [he[0] * sc[0], he[1] * sc[1], he[2] * sc[2]], x: rot(1, 0, 0), y: rot(0, 1, 0), z: rot(0, 0, 1) });
      }
      return this;
    }
    _occlude(minB, maxB) {
      const ext = Math.max(maxB[0] - minB[0], maxB[1] - minB[1], maxB[2] - minB[2]);
      const cell = Math.max(0.035, ext / 150), pad = 3;
      const o = [minB[0] - pad * cell, minB[1] - pad * cell, minB[2] - pad * cell];
      const nx = Math.ceil((maxB[0] - minB[0]) / cell) + pad * 2, ny = Math.ceil((maxB[1] - minB[1]) / cell) + pad * 2, nz = Math.ceil((maxB[2] - minB[2]) / cell) + pad * 2;
      const vox = new Uint8Array(nx * ny * nz);
      for (const s of this.solids) {
        const e = [0, 1, 2].map((a) => Math.abs(s.x[a]) * s.h[0] + Math.abs(s.y[a]) * s.h[1] + Math.abs(s.z[a]) * s.h[2]);
        const lo = e.map((v, a) => Math.max(0, Math.floor((s.c[a] - v - o[a]) / cell))), hi = e.map((v, a) => Math.ceil((s.c[a] + v - o[a]) / cell));
        const h = s.h.map((v) => Math.max(v, cell * 0.45));
        for (let k = lo[2]; k <= Math.min(hi[2], nz - 1); k++) for (let j = lo[1]; j <= Math.min(hi[1], ny - 1); j++) for (let i = lo[0]; i <= Math.min(hi[0], nx - 1); i++) {
          const dx = o[0] + (i + 0.5) * cell - s.c[0], dy = o[1] + (j + 0.5) * cell - s.c[1], dz = o[2] + (k + 0.5) * cell - s.c[2];
          if (Math.abs(dx * s.x[0] + dy * s.x[1] + dz * s.x[2]) <= h[0] && Math.abs(dx * s.y[0] + dy * s.y[1] + dz * s.y[2]) <= h[1] && Math.abs(dx * s.z[0] + dy * s.z[1] + dz * s.z[2]) <= h[2]) vox[i + nx * (j + ny * k)] = 1;
        }
      }
      const solid = (x, y, z) => {
        const i = Math.floor((x - o[0]) / cell), j = Math.floor((y - o[1]) / cell), k = Math.floor((z - o[2]) / cell);
        return i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz ? vox[i + nx * (j + ny * k)] : 0;
      };
      const [pos, nor, , , mat] = this.data;
      const dirs = [[0, 0]];
      for (let k = 0; k < 6; k++) dirs.push([Math.cos(k * 1.047), Math.sin(k * 1.047)]);
      const steps = [2.2 * cell, 4.5 * cell, 9 * cell], wt = [0.5, 0.3, 0.2];
      for (let v = 0; v < this.n; v++) {
        const n = [nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]];
        const a = v3.norm(v3.cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), b = v3.cross(n, a);
        let occ = 0;
        for (const [u, w] of dirs) {
          const tilt = u || w ? 0.9 : 0;
          const d = v3.norm([n[0] + (a[0] * u + b[0] * w) * tilt, n[1] + (a[1] * u + b[1] * w) * tilt, n[2] + (a[2] * u + b[2] * w) * tilt]);
          for (let s = 0; s < 3; s++) {
            const t = steps[s];
            if (solid(pos[v * 3] + d[0] * t + n[0] * cell, pos[v * 3 + 1] + d[1] * t + n[1] * cell, pos[v * 3 + 2] + d[2] * t + n[2] * cell)) { occ += wt[s]; break; }
          }
        }
        mat[v * 4 + 2] *= 1 - 0.78 * (occ / dirs.length) / 0.5 * 0.85;
      }
    }
    darkenInside(c, h, factor) {
      const [pos, nor, , , mat] = this.data;
      for (let v = 0; v < this.n; v++) {
        const dx = c[0] - pos[v * 3], dy = c[1] - pos[v * 3 + 1], dz = c[2] - pos[v * 3 + 2];
        if (Math.abs(dx) < h[0] && Math.abs(dy) < h[1] && Math.abs(dz) < h[2] && dx * nor[v * 3] + dy * nor[v * 3 + 1] + dz * nor[v * 3 + 2] > 0.05) mat[v * 4 + 2] *= factor;
      }
    }
    drop(y) {
      const pos = this.data[0];
      let min = 1e9;
      for (let v = 1; v < pos.length; v += 3) min = Math.min(min, pos[v]);
      for (let v = 1; v < pos.length; v += 3) pos[v] += y - min;
      for (const s of this.solids) s.c[1] += y - min;
      return this;
    }
    build(matIdx, occlude = true) {
      const [pos, nor, tc, half, mat, col, ln] = this.data;
      const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
      let radius = 0;
      for (let v = 0; v < this.n; v++) {
        for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], pos[v * 3 + a]); max[a] = Math.max(max[a], pos[v * 3 + a]); }
        radius = Math.max(radius, Math.hypot(pos[v * 3], pos[v * 3 + 2]));
      }
      if (occlude) this._occlude(min, max);
      const m = new Float32Array(this.n * 4);
      for (let v = 0; v < this.n; v++) { m[v * 4] = matIdx(mat[v * 4]); m[v * 4 + 1] = mat[v * 4 + 1]; m[v * 4 + 2] = clamp01(mat[v * 4 + 2]); m[v * 4 + 3] = mat[v * 4 + 3]; }
      return {
        attribs: [[Float32Array.from(pos), 3], [Float32Array.from(nor), 3], [Float32Array.from(tc), 3], [Float32Array.from(half), 3], [m, 4], [Float32Array.from(col), 4], [Float32Array.from(ln), 3]],
        idx: Uint32Array.from(this.idx), min, max, radius,
      };
    }
  }

  const PROP_VERTEX = `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec3 aTc;
layout(location = 3) in vec3 aHalf;
layout(location = 4) in vec4 aMat;
layout(location = 5) in vec4 aCol;
layout(location = 6) in vec3 aLn;
layout(location = 7) in vec4 iPos;
layout(location = 8) in vec4 iRot;
layout(location = 9) in vec4 iAxis;
layout(location = 10) in vec4 iLook;
layout(location = 11) in vec4 iTint;
layout(location = 12) in vec4 iMore;
uniform float uKPixel;
uniform vec3 uKEye;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void kTransform(out vec3 wp, out vec3 wn){
  wp = qrot(iRot, aPos * iAxis.xyz * iPos.w) + iPos.xyz;
  wn = normalize(qrot(iRot, aNor / iAxis.xyz));
  if (aCol.w > 2.5 && aCol.w < 3.5){
    float r = aHalf.x * iPos.w;
    wp += wn * max(uKPixel * 0.6 * length(wp - uKEye) - r, 0.0);
  }
}
`;
  const PROP_VS = `
#include <camera>
${PROP_VERTEX}
out vec3 vPos, vNor, vTc, vLn;
out float vLy;
flat out vec3 vHalf;
out vec2 vWear;
flat out vec3 vId;
out vec3 vCol;
flat out vec4 vLook, vTint, vMore;
void main(){
  vec3 wp, wn; kTransform(wp, wn);
  vPos = wp; vNor = wn; vLy = aPos.y; vTc = aTc * iAxis.xyz; vLn = aLn; vHalf = aHalf * iAxis.xyz; vWear = aMat.yz; vId = vec3(aMat.x, fract(aMat.w + iAxis.w), aCol.w); vCol = aCol.rgb;
  vLook = iLook; vTint = iTint; vMore = iMore;
  gl_Position = uViewProj * vec4(wp, 1.0);
}`;
  const PROP_TOP_VS = `
uniform vec3 uCMap;
${PROP_VERTEX}
out vec3 vPos;
flat out float vSize;
void main(){
  vec3 wp, wn; kTransform(wp, wn);
  vPos = wp; vSize = iMore.w;
  gl_Position = vec4((wp.xz - uCMap.xy) / uCMap.z * 2.0 - 1.0, 0.0, 1.0);
}`;
  const PROP_FS = `
#include <worldlight>
${GROUND}
${SHADING}
in vec3 vPos, vNor, vTc, vLn;
in float vLy;
flat in vec3 vHalf;
in vec2 vWear;
flat in vec3 vId;
in vec3 vCol;
flat in vec4 vLook, vTint, vMore;
out vec4 o;
const int kFontHi[15] = int[15](476789, 143492, 476194, 984110, 72018, 1033153, 205342, 1016900, 476718, 476719, 576152, 1001022, 1020036, 575025, 476695);
const int kFontLo[15] = int[15](26158, 4238, 4383, 1086, 31810, 1582, 17966, 8456, 17966, 1100, 21073, 21073, 4228, 17966, 17967);
float kDot(int g, ivec2 c){
  if (c.x < 0 || c.x > 4 || c.y < 0 || c.y > 6) return 0.0;
  int row = c.y < 4 ? kFontHi[g] >> (5 * (3 - c.y)) : kFontLo[g] >> (5 * (6 - c.y));
  return float((row >> (4 - c.x)) & 1);
}
const ivec3 kOwner[5] = ivec3[5](ivec3(10, 11, 12), ivec3(12, 10, 14), ivec3(11, 14, 10), ivec3(14, 11, 12), ivec3(10, 14, 11));
float kGlyph(vec2 p, int n, int kind, int sd, float aa){
  if (p.x < 0.0 || p.x >= float(n) || p.y < -0.08 || p.y > 1.08) return 0.0;
  int i = int(p.x);
  int g = int(hashI3(ivec3(i, sd, 11)).x * 9.999);
  if (kind == 0 && i == 2) return 0.0;
  if (kind == 1){
    if (i == 4 || i == 11) return 0.0;
    if (i == 3) g = 13; else if (i < 3) g = kOwner[int(hashI3(ivec3(sd, 5, 29)).x * 4.999)][i];
  }
  if (kind == 2) g = i == 0 ? 4 : i == 1 ? 5 : i == 2 ? 14 : 1;
  vec2 q = vec2((fract(p.x) - 0.12) / 0.76 * 5.0, (1.0 - p.y) * 7.0) - 0.5;
  ivec2 c = ivec2(floor(q)); vec2 t = q - vec2(c);
  float v = mix(mix(kDot(g, c), kDot(g, c + ivec2(1, 0)), t.x), mix(kDot(g, c + ivec2(0, 1)), kDot(g, c + ivec2(1, 1)), t.x), t.y);
  return smoothstep(0.45 - aa, 0.45 + aa, v);
}
float kStencil(vec2 p, int n, int kind, int sd, vec2 pix){
  if (p.x < -pix.x || p.x > float(n) + pix.x || p.y < -0.08 - pix.y || p.y > 1.08 + pix.y) return 0.0;
  float aa = clamp(max(pix.x * 6.6, pix.y * 7.0) * 0.25, 0.05, 0.5);
  float v = 0.0;
  for (int j = 0; j < 4; j++) v += kGlyph(p + pix * (vec2(float(j & 1), float(j >> 1)) * 0.5 - 0.25), n, kind, sd, aa);
  return v * 0.25 * (1.0 - smoothstep(0.17, 0.3, max(pix.x, pix.y)));
}
vec3 kPerturb(vec3 n, vec3 dpdx, vec3 dpdy, vec2 dx, vec2 dy, vec3 m){
  vec3 p2 = cross(dpdy, n), p1 = cross(n, dpdx);
  vec3 t = p2 * dx.x + p1 * dy.x, b = p2 * dx.y + p1 * dy.y;
  float k = inversesqrt(max(max(dot(t, t), dot(b, b)), 1e-20));
  float s = dot(dpdx, p2) < 0.0 ? -k : k;
  return normalize(t * s * m.x + b * s * m.y + n * max(m.z, 0.2));
}
void main(){
  vec3 ng = normalize(vNor);
  if (!gl_FrontFacing) ng = -ng;
  vec3 v = normalize(uCamPos - vPos);
  vec3 dpdx = dFdx(vPos), dpdy = dFdy(vPos), dtx = dFdx(vTc), dty = dFdy(vTc);
  bool mirrored = dtx.y * dty.x - dty.y * dtx.x < 0.0;
  float texel = length(vec2(dtx.y, dty.y)), texelUp = length(vec2(dtx.x, dty.x));
  int mat = int(vId.x + 0.5);
  float seed = vId.y, flags = vId.z;
  vec3 tc = vTc + vec3(seed * 7.31, seed * 3.17, seed * 5.77);
  vec3 w = pow(abs(normalize(vLn)), vec3(8.0)); w /= max(w.x + w.y + w.z, 1e-4);
  w = max(w - 0.02, 0.0); w /= max(w.x + w.y + w.z, 1e-4);
  float k = 1.0 / (uMatInfo[mat].x * vMore.y);
  Surface s = Surface(vec3(0.0), vec3(0.0), 0.0, 0.0, 0.0, 0.0);
  for (int a = 0; a < 3; a++){
    float wa = a == 0 ? w.x : a == 1 ? w.y : w.z;
    if (wa <= 0.0) continue;
    vec2 uv = a == 0 ? tc.zy : a == 1 ? tc.xz : tc.xy;
    vec2 dx = (a == 0 ? dtx.zy : a == 1 ? dtx.xz : dtx.xy) * k, dy = (a == 0 ? dty.zy : a == 1 ? dty.xz : dty.xy) * k;
    Surface t = fxTile(mat, uv * k, dx, dy);
    s.albedo += t.albedo * wa; s.height += t.height * wa; s.rough += t.rough * wa; s.ao += t.ao * wa; s.metal += t.metal * wa;
    s.n += kPerturb(ng, dpdx, dpdy, dx, dy, t.n) * wa;
  }
  s.n = normalize(s.n);
#ifdef MAT_METALPLATE
  if (mat == MAT_METALPLATE) s.albedo = mix(s.albedo, vec3(luma(s.albedo)) * vec3(0.95, 0.98, 1.04), 0.85);
#endif
  bool stony = false;
#ifdef MAT_ASHLAR
  if (mat == MAT_ASHLAR) stony = true;
#endif
#ifdef MAT_ROCK
  if (mat == MAT_ROCK) stony = true;
#endif
#ifdef MAT_CONCRETE
  if (mat == MAT_CONCRETE) stony = true;
#endif
#ifdef MAT_PRECAST
  if (mat == MAT_PRECAST) stony = true;
#endif
  if (stony){
    float close = 1.0 - smoothstep(9.0, 28.0, length(uCamPos - vPos));
    vec3 wp = vPos + vec3(seed * 13.0, seed * 7.0, seed * 11.0);
    if (close > 0.0){
      Surface d = kDetail(mat, wp, ng, 0.2 * vMore.y, dpdx, dpdy);
      s.n = normalize(s.n + (d.n - ng) * 0.55 * close);
      s.albedo *= mix(1.0, clamp(luma(d.albedo) / max(luma(s.albedo), 0.03), 0.65, 1.5), 0.4 * close);
      s.ao *= mix(1.0, d.ao, 0.4 * close);
    }
    float m1 = kN(wp * 0.55);
    s.albedo *= max(1.0 + 0.5 * m1, 0.4);
    s.albedo = mix(s.albedo, s.albedo * vec3(1.32, 0.95, 0.66), smoothstep(0.1, 0.42, kN(wp * 0.4 + 3.0)) * 0.45);
    float run = kNa(vec3(vPos.x * 5.0, vPos.y * 0.55, vPos.z * 5.0)) * 0.7 + kNa(vec3(vPos.x * 1.9 + 1.7, vPos.y * 0.3, vPos.z * 1.9 + 5.3)) * 0.6;
    s.albedo *= 1.0 - 0.34 * smoothstep(0.08, 0.4, run) * saturate(1.0 - abs(ng.y));
  }
  float n1 = kN(vPos * 7.0 + seed * 9.0) * 0.65 + kN(vPos * 2.9 + seed * 5.0 + 3.3) * 0.45, n2 = kN(vPos * 1.9 + seed * 3.0), n3 = kN(vPos * 0.6 + 5.0);
  s.albedo *= 1.0 + 0.3 * n2 + 0.2 * n3;
  vec3 emission = vec3(0.0);
  float cav = 0.0;
  bool repaint = vLook.x > 0.5;
  if (vWear.x <= 0.0) s.albedo *= vCol;
  float edge = 1.0;
  if (vHalf.y > 0.0){
    vec3 m = max(vHalf - abs(vTc), 0.0);
    float lo = min(m.x, min(m.y, m.z)), hi = max(m.x, max(m.y, m.z));
    edge = m.x + m.y + m.z - lo - hi;
  }
  bool stripes = flags > 0.5 && flags < 1.5, glow = flags > 1.5 && flags < 2.5, bare = flags > 3.5 && flags < 4.5;
  bool drum = flags > 5.5 && flags < 6.5, hullSkin = flags > 6.5 && flags < 7.5, roof = flags > 7.5 && flags < 8.5, boarding = flags > 8.5 && flags < 9.5, cargo = flags > 9.5 && flags < 10.5;
  bool tankShell = flags > 10.5 && flags < 11.5;
  bool burnt = (flags > 4.5 && flags < 5.5) || hullSkin;
  if (glow){
    s.albedo = vCol * 0.05; s.rough = 0.35; s.metal = 0.0; s.n = ng;
    emission = vCol * uKEmit * (0.85 + 0.3 * n2) * (0.9 + 0.1 * smoothstep(0.0, 0.008, edge));
  } else if (vWear.x > 0.0){
    vec3 paint = repaint && (flags < 0.5 || drum || cargo || tankShell) ? vTint.rgb : vCol;
    if (drum){
      vec3 ink = luma(paint) > 0.1 ? vec3(0.025, 0.026, 0.03) : vec3(0.5, 0.47, 0.4);
      float ang = vTc.y / 0.284, off = abs(mod(ang - seed * 6.283 + 3.1416, 6.2832) - 3.1416);
      if (fract(seed * 5.7) < 0.6) paint = mix(paint, ink, 1.0 - smoothstep(0.02, 0.023, abs(vLy - 0.515)));
      float u = (mod(ang - seed * 6.283 + 3.1416, 6.2832) - 3.1416) * 0.284 / 0.042 + 4.0;
      if (mirrored) u = 8.0 - u;
      if (off < 1.0) paint = mix(paint, ink, kStencil(vec2(u, (vLy - 0.375) / 0.075), 8, 0, int(seed * 97.0), vec2(texel / 0.042, texelUp / 0.075)));
    }
    if (cargo){
      vec3 ink = vec3(0.58, 0.56, 0.5);
      float from = 0.12 + 0.55 * fract(seed * 3.7), line = 0.42 + 0.22 * fract(seed * 9.1);
      float u1 = (vTc.y - from) / 0.15, u2 = (vTc.y - from) / 0.13;
      if (mirrored){ u1 = 13.0 - u1; u2 = 13.0 * 0.15 / 0.13 - u2; }
      paint = mix(paint, ink, 0.92 * max(kStencil(vec2(u1, (vTc.x - line) / 0.23), 13, 1, int(seed * 89.0), vec2(texel / 0.15, texelUp / 0.23)),
        kStencil(vec2(u2, (vTc.x - line + 0.25) / 0.19), 4, 2, 0, vec2(texel / 0.13, texelUp / 0.19))));
    }
    float flaked = 0.0;
    if (stripes){
      float phase = (vTc.x + vTc.y + vTc.z) * (2.3 + 0.3 * fract(seed * 7.3)) + seed * 5.3 + 0.035 * n1;
      float tone = 0.72 + 0.4 * hashI3(ivec3(int(floor(phase * 2.0)), int(seed * 61.0), 17)).x;
      paint = fract(phase) < 0.5 ? vCol * tone : vec3(0.02) * tone;
      flaked = smoothstep(0.06, 0.2, kN(vPos * 2.1 + seed * 7.0) + 0.45 * n1 - 0.1) * step(0.05, vMore.x);
    }
    if (hullSkin){
      float a = abs(vTc.y - 0.55), b = abs(vTc.y - 0.86);
      paint = mix(paint, vec3(0.4, 0.11, 0.012), max(1.0 - smoothstep(0.1, 0.108, a), 1.0 - smoothstep(0.028, 0.036, b)));
    }
    paint *= cargo ? 1.0 + 0.09 * n2 + 0.08 * n3 : 1.0 + 0.22 * n2 + 0.14 * n3;
    float fade = smoothstep(-0.2, 0.3, kN(vPos * 0.45 + seed * 3.0) + 0.3 * kN(vPos * 1.7) + 0.2 * ng.y);
    paint = mix(paint, vec3(luma(paint)) * 1.2 + 0.018, fade * (cargo ? 0.25 : 0.5) * step(0.05, vMore.x));
#ifdef MAT_TIMBER
    if (mat == MAT_TIMBER) s.albedo = mix(s.albedo, vec3(luma(s.albedo)) * vec3(0.95, 0.88, 0.78), 0.75);
#endif
    float chipN = n1 * 0.9 + n2 * 0.55;
    float worn = (1.0 - smoothstep(0.002, 0.018, edge + 0.035 * n1)) + smoothstep(0.34, 0.4, chipN + (1.0 - vWear.x) * 0.75 - 0.12);
    float cover = saturate(1.0 - worn) * saturate(vWear.x * 1.6) * (1.0 - 0.85 * flaked);
    float streak = smoothstep(0.12, 0.42, gnoise(vec3(vPos.x * 11.0, vPos.y * 0.9, vPos.z * 11.0)) * (0.6 + n2 * 1.6)) * saturate(1.0 - abs(ng.y) * 1.3);
    float under = smoothstep(0.02, 0.09, s.height);
    bool plated = false;
#ifdef MAT_METALPLATE
    plated = mat == MAT_METALPLATE;
#endif
    s.albedo = mix(s.albedo, paint * mix(plated ? 0.45 : 0.95, 1.02, under), cover);
    s.rough = mix(s.rough, clamp(0.52 + 0.42 * kN(vPos * 1.3 + 2.0) + 0.2 * n2 + 0.2 * fade, 0.35, 0.78), cover);
    s.metal *= 1.0 - cover;
    s.n = normalize(mix(s.n, ng, cover * (plated ? 0.3 : 0.9)));
    s.ao = mix(s.ao, 1.0, cover * (plated ? 0.2 : 0.85));
    s.albedo = mix(s.albedo, vec3(0.085, 0.036, 0.016), streak * 0.45 * step(0.05, vMore.x));
    float weep = kNa(vec3(vPos.x * 7.0, vPos.y * 0.35, vPos.z * 7.0) + seed * 5.0) * 0.7 + kNa(vec3(vPos.x * 2.3, vPos.y * 0.2, vPos.z * 2.3) + seed * 11.0) * 0.6;
    weep = smoothstep(0.14, 0.5, weep) * smoothstep(-0.12, 0.3, kN(vPos * 0.9 + seed * 4.0)) * saturate(1.0 - abs(ng.y) * 1.4);
    s.albedo = mix(s.albedo, vec3(0.16, 0.068, 0.024), weep * 0.75 * cover * step(0.05, vMore.x));
    vec3 dent = vec3(kN(vPos * 3.1 + 1.0), kN(vPos * 3.1 + 7.0), kN(vPos * 3.1 + 13.0));
    s.n = normalize(s.n + (dent - ng * dot(dent, ng)) * 0.16 * step(0.05, vMore.x));
    float steel = (1.0 - smoothstep(0.001, 0.009, edge + 0.016 * n1)) * smoothstep(0.0, 0.18, kN(vPos * 4.3 + 5.0));
    if (vHalf.y > 0.0 && vHalf.z < 0.006) steel = 0.0;
#ifdef MAT_RUST
    if (mat == MAT_RUST){
      s.albedo = mix(s.albedo, vec3(0.3, 0.29, 0.27), steel * 0.8);
      s.metal = mix(s.metal, 0.85, steel);
      s.rough = mix(s.rough, 0.42, steel);
    }
#endif
    if (drum){
      float runs = kNa(vec3(vPos.x * 17.0, vPos.y * 0.9, vPos.z * 17.0) + seed * 7.0);
      float below = 0.0, lip = 0.0;
      for (int i = 0; i < 4; i++){
        float rim = i == 0 ? 0.853 : i == 1 ? 0.578 : i == 2 ? 0.292 : 0.045;
        float d = rim - vLy;
        if (d > 0.0) below = max(below, exp(-d * 11.0));
        lip = max(lip, 1.0 - smoothstep(0.006, 0.02, abs(d + 0.012)));
      }
      float rust = smoothstep(0.02, 0.3, runs + below * 0.35 - 0.22 + 0.2 * n2) * saturate(below * 1.6);
      rust = max(rust, smoothstep(0.05, 0.3, n1 * 0.7 + n2) * lip);
      rust = max(rust, (1.0 - smoothstep(0.02, 0.13, vLy + 0.12 * n1 + 0.06 * runs)) * 0.95);
      rust = max(rust, smoothstep(0.84, 0.875, vLy) * smoothstep(-0.25, 0.15, n1 + n2));
      rust = max(rust, smoothstep(0.34, 0.48, kN(vPos * 3.4 + seed * 13.0) + 0.35 * n1));
      s.albedo = mix(s.albedo, vec3(0.13, 0.056, 0.02) * (1.0 + 0.9 * n1), rust * 0.85);
      s.rough = mix(s.rough, 0.85, rust);
      s.metal *= 1.0 - rust * 0.8;
      float hoop = max(1.0 - smoothstep(0.004, 0.012, abs(vLy - 0.2975)), 1.0 - smoothstep(0.004, 0.012, abs(vLy - 0.5835)));
      float scuff = hoop * smoothstep(-0.08, 0.18, kN(vPos * 11.0 + seed * 3.0)) * (1.0 - rust);
      s.albedo = mix(s.albedo, vec3(0.2, 0.19, 0.17), scuff * 0.65);
      s.rough = mix(s.rough, 0.42, scuff);
      s.metal = mix(s.metal, 0.6, scuff);
      s.albedo *= 1.0 - 0.3 * smoothstep(0.0, 0.4, kNa(vec3(vPos.x * 13.0, vPos.y * 1.1, vPos.z * 13.0) + seed * 3.0) + 0.4 * n2) * step(0.05, vMore.x);
      float nick = smoothstep(0.38, 0.46, kN(vPos * vec3(37.0, 11.0, 37.0) + seed * 9.0));
      s.albedo = mix(s.albedo, vec3(0.16, 0.08, 0.04), nick * 0.7);
    }
    if (cargo){
      float below = 1.17 - vTc.x;
      float runs = kNa(vec3(vTc.y * 8.0, vTc.x * 0.42, seed * 13.0)) + 0.6 * kNa(vec3(vTc.y * 21.0, vTc.x * 0.8, seed * 29.0));
      float run = smoothstep(0.14, 0.5, runs) * exp(-max(below, 0.0) * (0.55 + 1.4 * fract(seed * 3.1)));
      float foot = smoothstep(0.0, 0.3, 0.14 - (vTc.x + 1.17) + 0.18 * n1 + 0.08 * n2);
      float rust = max(run * 0.85, foot);
      s.albedo = mix(s.albedo, vec3(0.13, 0.055, 0.02) * (1.0 + 0.9 * n1), rust * 0.85 * step(0.05, vMore.x));
      s.rough = mix(s.rough, 0.85, rust);
      s.metal *= 1.0 - rust * 0.8;
      vec3 bang = vec3(kN(vPos * 1.3 + 21.0), kN(vPos * 1.3 + 27.0), kN(vPos * 1.3 + 33.0));
      s.n = normalize(s.n + (bang - ng * dot(bang, ng)) * 0.22);
      float wash = smoothstep(0.16, 0.42, kNa(vec3(vTc.y * 13.0, vTc.x * 0.6, seed * 41.0)) * 0.8 + kNa(vec3(vTc.y * 31.0, vTc.x * 1.1, seed * 7.0)) * 0.5);
      s.albedo *= 1.0 - 0.28 * wash * (0.4 + 0.6 * smoothstep(-0.9, 1.1, vTc.x)) * step(0.05, vMore.x);
    }
    if (roof){
      float eave = 1.0 - smoothstep(2.9, 4.1, vLy);
      float run = kNa(vec3(vTc.y * 7.0, vTc.x * 0.45, seed * 3.0));
      float rust = smoothstep(0.3, 0.72, kN(vPos * 0.9) * 0.8 + kN(vPos * 3.7) * 0.35 + eave * 0.42 + run * 0.45 + smoothstep(0.55, 0.85, abs(vTc.x)) * 0.16 - 0.08);
      vec3 zinc = vec3(0.23, 0.245, 0.255) * (1.0 + 0.35 * n2 + 0.3 * kN(vPos * 2.2) + 0.12 * run);
      s.albedo = mix(zinc, mix(vec3(0.17, 0.075, 0.025), vec3(0.06, 0.028, 0.016), smoothstep(-0.1, 0.25, n1 + n2)), rust);
      s.rough = mix(0.45 + 0.2 * n2, 0.88, rust);
      s.metal = mix(0.55, 0.05, rust);
      s.n = normalize(mix(s.n, ng, 0.85));
    }
    s.albedo *= 1.0 - 0.34 * smoothstep(-0.15, -0.85, ng.y) * vMore.x;
    float halo = smoothstep(0.02, 0.5, worn) * (1.0 - smoothstep(0.5, 1.0, worn));
    s.albedo = mix(s.albedo, vec3(0.11, 0.048, 0.018), halo * 0.6 * (1.0 - step(0.5, float(bare || roof))));
    if (tankShell){
      float core = smoothstep(0.78, 1.02, worn) * (1.0 - 0.7 * smoothstep(0.08, 0.3, kN(vPos * 19.0 + seed * 4.0)));
      s.albedo = mix(s.albedo, vec3(0.19, 0.155, 0.12) * (1.0 + 0.45 * n1 + 0.3 * n3), core * 0.9);
      s.rough = mix(s.rough, 0.74, core);
      s.metal *= 1.0 - core;
    }
  }
#ifdef MAT_TIMBER
  if (mat == MAT_TIMBER && vHalf.y > 0.0 && abs(vLn.x) > 0.8){
    vec2 c = vTc.yz - (vec2(fract(seed * 7.7), fract(seed * 3.3)) - 0.5) * 0.3 - vec2(0.02, 0.09);
    s.albedo *= 0.58 + 0.24 * smoothstep(-0.4, 0.5, sin(length(c) * 520.0 + 3.0 * kN(vPos * 9.0)));
    s.rough = 0.92;
  }
#endif
  if (boarding){
    float run = kNa(vec3(vPos.x * 6.0, vPos.y * 0.4, vPos.z * 6.0));
    s.albedo *= mix(0.32, 1.0, smoothstep(0.2, 1.05, vLy + 0.3 * n1 + 0.45 * run));
    s.albedo *= 1.0 - 0.35 * smoothstep(2.4, 3.0, vLy) * (1.0 - smoothstep(3.02, 3.2, vLy)) - 0.18 * smoothstep(0.05, 0.4, run);
  }
  if (burnt){
    float burn = smoothstep(-0.05, 0.5, kN(vPos * 0.85 + seed * 11.0) + 0.4 * kN(vPos * 3.1) + 0.25 * kN(vPos * 8.0) + 0.15 * n1);
    s.rough = max(s.rough, 0.62);
    s.metal *= 0.6;
    s.albedo = mix(s.albedo, vec3(0.012, 0.01, 0.009) * (1.0 + 0.8 * n2), burn * 0.9);
    s.rough = mix(s.rough, 0.85, burn);
    s.metal *= 1.0 - burn * 0.7;
  }
  if (vHalf.y > 0.0 && vHalf.z > 0.006 && !glow){
    float rr = clamp(vHalf.z * 0.4, 0.003, 0.018);
    vec3 q = max(abs(vTc) - (vHalf - rr), 0.0) * sign(vTc);
    vec3 p2 = cross(dpdy, ng), p1 = cross(ng, dpdx);
    float det = dot(dpdx, p2);
    if (dot(q, q) > 1e-12 && abs(det) > 1e-14){
      vec3 d = normalize(q) - normalize(vLn);
      s.n = normalize(s.n + (p2 * dot(dtx, d) + p1 * dot(dty, d)) / det * 1.2);
      float on = 1.0 - smoothstep(rr * 0.4, rr * 1.2, edge);
      s.rough = max(s.rough * (1.0 - 0.15 * on), 0.05);
    }
  }
  float occ = vWear.y;
  s.albedo *= mix(0.55, 1.0, smoothstep(0.25, 0.95, occ + 0.25 * n1));
  s.ao *= occ;
  s.albedo = mix(s.albedo, uKDirt * 1.3, saturate(ng.y) * smoothstep(0.05, 0.4, n2 + 0.2 * n1) * 0.35 * vMore.x);
  float film = smoothstep(0.75, 0.97, ng.y) * vMore.x * (glow ? 0.0 : 0.16);
  s.albedo = mix(s.albedo, uKDirt * 1.5 + 0.02, film);
  s.rough = mix(s.rough, 0.9, film);
  s.metal *= 1.0 - film;
  if (!repaint) s.albedo *= vTint.rgb;
  float hg = vPos.y - kGroundH(vPos.xz);
  float amt = vLook.z;
#ifdef MAT_MOSS
  if (vMore.w < 0.0 && int(vLook.y + 0.5) == MAT_MOSS) amt *= mix(1.5, 0.12, smoothstep(0.012, 0.1, edge + 0.05 * n1));
#endif
  bool mossy = false;
#ifdef MAT_MOSS
  mossy = int(vLook.y + 0.5) == MAT_MOSS;
#endif
  if (vMore.w >= 0.0 && !mossy) amt *= smoothstep(0.03, 0.13, hg) * 0.62;
  kCover(s, vPos, ng, ng, int(vLook.y + 0.5), amt, cav, hg, dpdx, dpdy);
  if (vMore.w >= 0.0){
    kContact(s, vPos, hg, vMore.x, vMore.w * 0.5);
    float splash = (1.0 - smoothstep(0.02, 0.26, hg + 0.1 * kN(vPos * 5.0) + 0.07 * kN(vPos * 17.0))) * saturate(vMore.x * 1.3);
    s.albedo = mix(s.albedo, uKDirt * 1.2 + 0.025 * (1.0 + 2.0 * n1), splash * 0.62);
    s.rough = mix(s.rough, 0.92, splash * 0.7);
    s.metal *= 1.0 - splash * 0.8;
  }
  else s.albedo = mix(s.albedo, uKDirt, (1.0 - smoothstep(-0.03, 0.035, hg + 0.04 * n1)) * 0.55);
  if (vHalf.y > 0.0 && vHalf.z < 0.006){ s.rough = max(s.rough, 0.85); s.metal *= 0.25; s.n = ng; }
  fxWet(s, ng, vLook.w, -1.0);
  kFace(s, v);
  kCalm(s);
  float sh = fxSunShadow(vPos, ng);
  vec3 col = fxWorldLight(s, vPos, v, sh) + emission;
  o = vec4(fxAtmos(col, uCamPos, vPos), 1.0);
}`;
  const Q0 = [0, 0, 0, 1];
  const qEuler = (yaw = 0, pitch = 0, roll = 0) => qMul(qAxis(0, 1, 0, yaw), qMul(qAxis(1, 0, 0, pitch), qAxis(0, 0, 1, roll)));
  FX.defineMaterial('ashlar', {
    tile: 1.3, relief: 0.03,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float broad = pfbm(uv, 3, 6, 71u), mid = pfbm(uv, 9, 5, 73u), grain = pfbm(uv, 80, 3, 79u);
  vec4 pit = pcell(pwarp(uv, 20, 0.012, 83u), 36, 89u, 1.0);
  float hole = smoothstep(0.2, 0.05, pit.x) * step(0.9, pit.z) * smoothstep(-0.05, 0.3, mid + broad);
  float hollow = smoothstep(0.02, 0.35, pfbm(uv, 7, 5, 97u));
  float stroke = pridge(uv + vec2(mid, broad) * 0.035, ivec2(30, 9), 3, 101u) * smoothstep(0.12, -0.2, pfbm(uv, 4, 4, 103u));
  float crack = smoothstep(0.013, 0.0, pcell(pwarp(uv, 9, 0.045, 107u), 3, 109u, 1.0).w) * smoothstep(0.56, 0.74, pvalue(uv, 6, 113u));
  height = 0.6 + broad * 0.34 + mid * 0.2 + grain * 0.06 + stroke * 0.08 - hollow * 0.2 - hole * 0.14 - crack * 0.18;
  vec3 c = mix(vec3(0.19, 0.166, 0.13), vec3(0.34, 0.3, 0.232), saturate(0.5 + broad * 1.5 + mid * 0.6));
  c *= 0.86 + 0.32 * grain + 0.12 * stroke;
  c = mix(c, vec3(0.235, 0.155, 0.08), smoothstep(0.1, 0.42, pfbm(uv, 5, 5, 127u)) * 0.45);
  c *= 1.0 - 0.28 * hole - 0.3 * crack - 0.12 * hollow;
  vec4 shell = pcell(uv, 140, 131u, 1.0);
  c *= 1.0 + 0.3 * step(0.86, shell.z) * smoothstep(0.42, 0.12, shell.x);
  float lichen = smoothstep(0.22, 0.34, pfbm(uv, 6, 5, 137u) + 0.35 * pfbm(uv, 28, 3, 139u) - 0.04);
  c = mix(c, mix(vec3(0.2, 0.22, 0.125), vec3(0.4, 0.4, 0.34), pvalue(uv, 36, 149u)), lichen * 0.65);
  albedo = c;
  rough = 0.82 + 0.08 * lichen - 0.06 * grain;
  ao = 1.0 - 0.25 * hole - 0.3 * crack;
}`,
  });

  const STONES = {
    limestone: { tint: [1.34, 1.25, 1.06], tex: 0.72 },
    sandstone: { tint: [1.55, 1.05, 0.7], tex: 0.8 },
    granite: { tint: [1.02, 0.99, 0.96], tex: 0.72 },
    basalt: { tint: [0.5, 0.48, 0.48], tex: 0.72 },
  };
  const stoneOf = (spec) => {
    const s = STONES[spec.stone || 'limestone'];
    if (!s) throw new Error(`props: unknown stone "${spec.stone}" (have: ${Object.keys(STONES).join(', ')})`);
    return s;
  };
  const shade = (R, c, amount = 0.18) => {
    const v = 1 + (R() - 0.5) * 2 * amount, h = (R() - 0.5) * amount * 0.5;
    return [c[0] * v * (1 + h), c[1] * v, c[2] * v * (1 - h)];
  };
  const BLOCK = [0.6, 0.3, 0.5];
  const blockMesh = (v) => () => new Builder(v + 1).add(chipped(...BLOCK, { seed: v * 17 + 3, chips: 4 + (v % 3), depth: 0.055 + 0.022 * (v % 3), seg: 0.062, round: 0.02, rough: 0.009 }), { mat: 'ashlar', solid: false, seed: v * 0.173 });
  const coreMesh = () => () => new Builder(7).add(chamferBox(0.6, 0.25, 0.4, 0.01), { mat: 'precast', color: [0.5, 0.45, 0.38], solid: false });
  function stone(env, parts, st, pos, size, quat = Q0, extra = {}) {
    const v = (env.R() * 5) | 0;
    parts.push({ key: `block/${v}`, make: blockMesh(v), pos, quat, scale: [size[0] / BLOCK[0], size[1] / BLOCK[1], size[2] / BLOCK[2]],
      tint: shade(env.R, st.tint), tex: st.tex, size: 0.3, dirt: 0.6, ...extra });
  }
  function courses(env, parts, st, { x0, x1, y0 = 0, top, maxTop, thick = 0.5, openings = [], fit = null, bed = null, z = 0 }) {
    const R = env.R;
    const marks = [y0, ...[...new Set(openings.flatMap((o) => [o.y0, o.y1]))].filter((v) => v > y0 + 0.15 && v < maxTop - 0.1).sort((a, b) => a - b), maxTop];
    const rows = [];
    for (let i = 0; i + 1 < marks.length; i++) {
      const d = marks[i + 1] - marks[i], hs = [];
      for (let sum = 0; sum < d - 0.1; ) { const h = 0.22 + R() * 0.2; hs.push(h); sum += h; }
      if (!hs.length) hs.push(d);
      const k = d / hs.reduce((a, b) => a + b, 0);
      let y = marks[i];
      for (const h of hs) { rows.push([y, h * k]); y += h * k; }
    }
    const lap = (a, b, list) => list.reduce((sum, [u, v]) => sum + Math.max(0, Math.min(b, v) - Math.max(a, u)), 0);
    let below = null;
    for (let c = 0; c < rows.length; c++) {
      const [y, CH] = rows[c], yc = y + CH / 2, laid = [];
      let spans = [[x0, x1]];
      for (const o of openings) {
        if (yc < o.y0 || yc > o.y1) continue;
        const next = [];
        for (const [a, b] of spans) {
          if (o.x - o.w / 2 > a) next.push([a, Math.min(b, o.x - o.w / 2)]);
          if (o.x + o.w / 2 < b) next.push([Math.max(a, o.x + o.w / 2), b]);
        }
        spans = next;
      }
      for (const [a, b] of spans) {
        let x = a, first = true;
        while (x < b - 0.06) {
          let full = 0.3 + R() * 0.6;
          if (first && (c & 1)) full = 0.26 + R() * 0.14;
          first = false;
          if (b - x - full < 0.24) full = b - x;
          const from = x;
          x += full;
          for (const [pa, pb] of fit ? fit(from, from + full, y) : [[from, from + full]]) {
            const len = pb - pa, xc = pa + len / 2;
            if (len < 0.13 || yc > top(xc)) continue;
            if (below && lap(pa, pb, below) < len * 0.45 && !(bed && bed(pa, pb, y))) continue;
            laid.push([pa, pb]);
            const exposed = yc + CH > top(xc);
            const q = qEuler((R() - 0.5) * (exposed ? 0.14 : 0.04), (R() - 0.5) * 0.03, (R() - 0.5) * (exposed ? 0.08 : 0.028));
            const pos = [xc + (R() - 0.5) * (exposed ? 0.05 : 0.012), yc - (exposed ? R() * 0.015 : (R() - 0.5) * 0.008), z + (R() - 0.5) * (exposed ? 0.08 : 0.045)];
            stone(env, parts, st, pos, [len - R() * 0.012, CH - R() * 0.014, thick * (0.9 + R() * 0.16)], q);
            parts.push({ key: 'core', make: coreMesh(), pos: [xc, yc, z], quat: Q0, scale: [Math.max(0.08, len - 0.04) / 0.6, 0.86, Math.max(0.1, thick - 0.3) / 0.4], tint: [1, 1, 1], size: 0.3, dirt: 0.5 });
          }
        }
      }
      below = laid;
    }
  }
  function fallen(env, parts, st, count, area, sizeRange = [0.35, 0.8]) {
    const R = env.R;
    for (let i = 0; i < count; i++) {
      const [x, z] = area(R);
      const k = sizeRange[0] + (sizeRange[1] - sizeRange[0]) * R() * R();
      const size = [0.62 * k, 0.34 * k, 0.48 * k];
      const flat = R() < 0.6;
      const q = qEuler(R() * 6.28, flat ? (R() - 0.5) * 0.5 : (R() - 0.5) * 2.6, flat ? (R() - 0.5) * 0.5 : (R() - 0.5) * 2.6);
      stone(env, parts, st, [x, env.ground(x, z) + size[1] * (0.22 + R() * 0.2), z], size, q);
    }
  }

  function wall(env, spec) {
    const st = stoneOf(spec), R = env.R, N = env.noise;
    const L = spec.length ?? 6, H = spec.height ?? 2.6, T = spec.thickness ?? 0.5, ruin = spec.ruin ?? 0.55;
    const parts = [];
    const top = (x) => {
      const broad = N.fbm(x * 0.42 + 3.7, 0.5, 0.5, 3), step = N.noise(x * 2.1, 7.5, 0.5);
      const ends = Math.min(1, (L / 2 - Math.abs(x)) / 1.1 + (1 - ruin * 0.75));
      return Math.max(0.3, H * (1 - ruin * clamp01(0.42 - broad * 1.5 - step * 0.25)) * ends);
    };
    const openings = [];
    for (let i = 0; i < (spec.windows ?? 0); i++) {
      const x = -L / 2 + ((i + 1) * L) / ((spec.windows ?? 0) + 1);
      openings.push({ x, w: 0.82, y0: 0.9, y1: 2.1 });
    }
    const lintels = openings.filter((o) => top(o.x) > o.y1 + 0.2).map((o) => o.x);
    courses(env, parts, st, {
      x0: -L / 2, x1: L / 2, top, maxTop: H, thick: T,
      openings: [...openings, ...lintels.map((x) => ({ x, w: 1.3, y0: 2.1, y1: 2.4 }))],
      bed: (a, b, y) => Math.abs(y - 2.4) < 0.01 && lintels.some((x) => Math.min(b, x + 0.65) - Math.max(a, x - 0.65) > (b - a) * 0.4),
    });
    for (const x of lintels) stone(env, parts, st, [x, 2.25, 0], [1.34, 0.3, T * 1.06]);
    for (const o of openings) if (top(o.x) > o.y0) stone(env, parts, st, [o.x, 0.87, 0], [1.02, 0.14, T * 1.18]);
    fallen(env, parts, st, Math.round(ruin * L * 3), (r) => {
      const side = r() < 0.5 ? -1 : 1;
      return [(r() - 0.5) * (L + 1), side * (T / 2 + 0.15 + r() * r() * 1.3)];
    });
    return { parts, screen: L * 0.6, r: L / 2 + 0.3, h: H, samples: [-0.5, -0.25, 0, 0.25, 0.5].map((f) => [f * L, 0]), box: [L / 2 + 0.1, T / 2 + 0.3] };
  }

  const voussoirMesh = (R0, arc, thick, depth, v) => () => {
    const len = R0 * arc - 0.012;
    const part = chipped(len, thick, depth, { seed: v * 29 + 5, chips: 3, depth: 0.05, seg: 0.062, round: 0.016, rough: 0.008 });
    const p = [], n = [];
    for (let i = 0; i < part.p.length; i += 3) {
      const a = part.p[i] / R0, r = R0 + part.p[i + 1], c = Math.cos(a), s = Math.sin(a);
      p.push(s * r, c * r - R0, part.p[i + 2]);
      n.push(part.n[i] * c + part.n[i + 1] * s, -part.n[i] * s + part.n[i + 1] * c, part.n[i + 2]);
    }
    return new Builder(v + 50).add({ ...part, p, n }, { mat: 'ashlar', solid: false, seed: v * 0.311 });
  };
  function arch(env, spec) {
    const st = stoneOf(spec), R = env.R, N = env.noise;
    const span = spec.span ?? 3, spring = spec.spring ?? 2.1, D = spec.depth ?? 0.6, ringT = 0.42, broken = spec.broken ?? 0;
    const parts = [];
    const Rm = span / 2 + ringT / 2, Ro = span / 2 + ringT;
    const count = Math.max(7, Math.round((Math.PI * Rm) / 0.36) | 1), arc = Math.PI / count;
    const gone = broken > 0 ? Math.round(count * Math.min(broken, 0.85)) : 0;
    const side = R() < 0.5 ? -1 : 1;
    const nominal = Math.round(spring / 0.3) * 0.3;
    for (const s of [-1, 1]) {
      const top = (x) => (gone && s === side && broken > 0.5 ? nominal * (0.55 + 0.4 * N.noise(x * 3, 1.5, 0.5) + 0.25) : nominal);
      courses(env, parts, st, { x0: s < 0 ? -Ro - 0.45 : span / 2, x1: s < 0 ? -span / 2 : Ro + 0.45, top, maxTop: nominal, thick: D * 1.05 });
      stone(env, parts, st, [s * (span / 2 + 0.36), 0.09, 0], [1.0, 0.18, D * 1.4]);
    }
    for (let i = 0; i < count; i++) {
      const phi = -Math.PI / 2 + (i + 0.5) * arc;
      const missing = gone && (side > 0 ? i >= count - gone : i < gone);
      if (missing) continue;
      const v = i % 3, key = `voussoir/${span}/${D}/${v}`;
      const push = (i === (count - 1) / 2 ? 0.05 : 0) + (R() - 0.5) * 0.018;
      parts.push({ key, make: voussoirMesh(Rm, arc, ringT, D, v), pos: [Math.sin(phi) * (Rm + push), nominal + Math.cos(phi) * (Rm + push), (R() - 0.5) * 0.025],
        quat: qAxis(0, 0, 1, -phi + (R() - 0.5) * 0.012), scale: [1, 1, 1], tint: shade(R, st.tint), tex: st.tex, size: 0.4, dirt: 0.6 });
    }
    const crown = nominal + Ro, inner = Ro - 0.3;
    const end = Rm * Math.sin(-Math.PI / 2 + (count - gone) * arc);
    const topLine = (x) => crown + 0.3 + 0.9 * N.fbm(x * 0.8 + 9.1, 2.5, 0.5, 3) - 0.1 * Math.abs(x);
    courses(env, parts, st, {
      x0: -Ro - 0.45, x1: Ro + 0.45, y0: nominal, top: topLine, maxTop: crown + 0.9, thick: D * 0.84,
      fit: (a, b, y) => {
        const dy = y - nominal, w = dy < inner ? Math.sqrt(inner * inner - dy * dy) : 0;
        let pieces = w > 0 ? [[a, Math.min(b, -w)], [Math.max(a, w), b]] : [[a, b]];
        if (gone) pieces = pieces.map(([u, v]) => (side > 0 ? [u, Math.min(v, end + 0.12)] : [Math.max(u, -end - 0.12), v]));
        return pieces.filter(([u, v]) => v > u);
      },
      bed: (a, b, y) => {
        const dy = y - nominal, w = dy < Ro - 0.02 ? Math.sqrt(Ro * Ro - dy * dy) : dy < Ro + 0.3 ? 0.35 : 0;
        return a < w && b > -w && (!gone || (side > 0 ? a < end : b > -end));
      },
    });
    fallen(env, parts, st, 6 + gone * 2, (r) => [(r() < 0.75 ? side : -side) * (0.3 + r() * (span / 2 + 1.2)), (r() - 0.5) * 3.2]);
    return { parts, screen: Ro, r: Ro + 0.5, h: crown + 0.5, samples: [[-span / 2 - 0.4, 0], [span / 2 + 0.4, 0]], box: [Ro + 0.45, D / 2 + 0.4] };
  }

  function drumPart(height, r0, r1, seed, { flutes = 20, topAt = null, segments = 8 } = {}) {
    const N = makeNoise(seed * 31 + 5);
    const rows = Math.max(4, Math.round(height / 0.085));
    const radius = (a, y) => {
      const f = y / height, R = r0 + (r1 - r0) * f;
      const frac = (a * flutes) / (Math.PI * 2) - Math.floor((a * flutes) / (Math.PI * 2));
      const c = Math.cos(a), s = Math.sin(a);
      const joint = Math.max(0, 1 - Math.min(y, height - y) / 0.14);
      const spall = Math.max(0, N.fbm(c * 3.1, y * 3.3 + seed, s * 3.1, 3) - 0.06 + joint * 0.1) * 0.2;
      return R * (1 - 0.066 * Math.sin(Math.PI * frac)) - spall * (0.35 + joint) + 0.006 * N.fbm(c * 11, y * 9, s * 11, 2);
    };
    return meshPart(shaftMesh(height, radius, flutes * segments, rows, topAt), { crease: 0.6, box: [r0, height / 2, r0] });
  }
  const columnMesh = (H, rad, broken, v, fine = true) => () => {
    const B = new Builder(v * 13 + 5), R = B.R, N = makeNoise(v + 77);
    const o = { mat: 'ashlar' };
    B.add(chipped(rad * 2.9, 0.24, rad * 2.9, { seed: v + 2, chips: 6, depth: 0.08, seg: 0.085, joints: false }), { ...o, at: [0, 0.12, 0] });
    B.add(lathe([[rad * 1.36, 0], [rad * 1.4, 0.05], [rad * 1.34, 0.11], [rad * 1.14, 0.13], [rad * 1.12, 0.16], [rad * 1.22, 0.19], [rad * 1.18, 0.23], [rad * 1.03, 0.25], [rad, 0.28]], 48), { ...o, at: [0, 0.24, 0] });
    const y0 = 0.5, capH = 0.42;
    const shaftH = H - y0 - capH;
    const end = broken > 0 ? y0 + shaftH * (1 - broken) : y0 + shaftH;
    let y = y0, k = 0;
    while (y < end - 0.05) {
      let h = 0.62 + R() * 0.34;
      const last = y + h >= end - 0.3;
      if (last) h = end - y;
      const f0 = (y - y0) / shaftH, f1 = (y + h - y0) / shaftH;
      let topAt = null;
      if (last && broken > 0) {
        const a0 = R() * 6.28, slant = (0.4 + R() * 0.4) * rad, a1 = a0 + 1.6 + R() * 1.6, bite = (0.2 + R() * 0.35) * rad;
        topAt = (c, s) => {
          const main = slant * (Math.cos(a0) * c + Math.sin(a0) * s);
          const y = Math.min(main, bite - (Math.cos(a1) * c + Math.sin(a1) * s) * 1.3 * rad);
          return Math.max(0.12, h + y + 0.09 * N.noise(c * 2.3, s * 2.3, v + 0.5) + 0.05 * N.noise(c * 5.5, s * 5.5, v + 3.5) + 0.022 * N.noise(c * 13, s * 13, v + 9.5));
        };
      }
      B.add(drumPart(fine && last && broken <= 0 ? h : h - 0.008, rad * (1 - 0.16 * f0), rad * (1 - 0.16 * f1), v * 7 + k, { topAt, segments: fine ? 8 : 4 }),
        { ...o, at: [(R() - 0.5) * 0.022, y, (R() - 0.5) * 0.022], yaw: (R() - 0.5) * 0.07, color: shade(R, [1, 1, 1], 0.09) });
      y += h;
      k++;
    }
    if (broken <= 0) {
      const r1 = rad * 0.84;
      B.add(lathe([[r1, 0], [r1 * 1.08, 0.03], [r1 * 1.06, 0.06], [r1 * 1.42, 0.2], [r1 * 1.5, 0.24], [0, 0.24]], 48), { ...o, at: [0, H - capH, 0] });
      B.add(chipped(r1 * 3.15, 0.2, r1 * 3.15, { seed: v + 9, chips: 5, depth: 0.1, seg: 0.085, joints: false }), { ...o, at: [0, H - capH + 0.34, 0] });
    }
    return B;
  };
  function column(env, spec) {
    const st = stoneOf(spec), R = env.R;
    const H = spec.height ?? 4.2, rad = spec.radius ?? 0.34, broken = spec.broken ?? 0, v = spec.variant ?? ((R() * 4) | 0), fine = spec.fine !== false;
    const parts = [{ key: `column/${H}/${rad}/${broken}/${v}/${fine}`, make: columnMesh(H, rad, broken, v, fine), pos: [0, 0, 0], quat: Q0, scale: [1, 1, 1], tint: shade(R, st.tint, 0.1), tex: st.tex, size: 1.2, dirt: 0.7, occlude: true }];
    if (broken > 0.15) {
      const a = R() * 6.28;
      for (let i = 0; i < 1 + Math.round(broken * 2.4); i++) {
        const d = 1.0 + i * 1.05 + R() * 0.4, x = Math.cos(a) * d + (R() - 0.5) * 0.5, z = Math.sin(a) * d + (R() - 0.5) * 0.5;
        drum(env, parts, st, [x, env.ground(x, z), z], rad * (0.98 - i * 0.04), -a + (R() - 0.5) * 0.7, v + i, fine);
      }
    }
    fallen(env, parts, st, broken > 0 ? 7 : 2, (r) => { const a = r() * 6.28, d = rad * 2 + r() * 1.3; return [Math.cos(a) * d, Math.sin(a) * d]; }, [0.3, 0.6]);
    return { parts, r: rad * 2, h: H };
  }
  function drum(env, parts, st, pos, rad, yaw, v, fine = true) {
    const key = `drum/${Math.round(rad * 100)}/${v % 3}/${fine}`;
    const make = () => new Builder(v + 3).add(drumPart(0.8, rad, rad * 0.97, v % 3 + 40, { segments: fine ? 8 : 4 }), { mat: 'ashlar', solid: false });
    const q = qMul(qAxis(0, 1, 0, yaw), qAxis(0, 0, 1, Math.PI / 2));
    parts.push({ key, make, pos: [pos[0] + Math.cos(yaw) * 0.4, pos[1] + rad * 0.82, pos[2] - Math.sin(yaw) * 0.4], quat: q, scale: [1, 1, 1], tint: shade(env.R, st.tint), tex: st.tex, size: 0.6, dirt: 0.8 });
  }

  const slabMesh = (v) => () => new Builder(v + 60).add(chipped(0.9, 0.14, 0.76, { seed: v * 23 + 9, chips: v > 3 ? 11 : 5, depth: v > 3 ? 0.24 : 0.075, seg: v > 3 ? 0.05 : 0.072, round: 0.014, rough: v > 3 ? 0.011 : 0.006, joints: false }), { mat: 'ashlar', solid: false, seed: v * 0.217 });
  function paving(env, spec) {
    const st = stoneOf(spec), R = env.R, N = env.noise;
    const [W, D] = spec.size ?? [6, 6], missing = spec.missing ?? 0.1;
    const parts = [];
    for (let z = -D / 2; z < D / 2 - 0.2; ) {
      const depth = Math.min(D / 2 - z, [0.42, 0.66, 0.95][(R() * 3) | 0] * (0.9 + R() * 0.2));
      for (let x = -W / 2 - R() * 0.4; x < W / 2 - 0.2; ) {
        const len = [0.44, 0.78, 1.2][(R() * 3) | 0] * (0.85 + R() * 0.3);
        const xc = x + len / 2, zc = z + depth / 2;
        x += len;
        const edge = Math.max(Math.abs(xc) / (W / 2), Math.abs(zc) / (D / 2));
        if (edge + N.noise(xc * 0.9, zc * 0.9, 2.5) * 0.55 > 1.02) continue;
        if (R() < missing * (0.4 + edge)) {
          fallen(env, parts, st, 1 + ((R() * 3) | 0), (r) => [xc + (r() - 0.5) * len * 0.8, zc + (r() - 0.5) * depth * 0.8], [0.2, 0.55]);
          for (let i = 0; i < 3; i++) {
            const px = xc + (R() - 0.5) * len * 0.8, pz = zc + (R() - 0.5) * depth * 0.8, v = 4 + (i & 1);
            parts.push({ key: `slab/${v}`, make: slabMesh(v), pos: [px, env.ground(px, pz) - 0.05 + R() * 0.02, pz], quat: qEuler(R() * 6.28, (R() - 0.5) * 0.2, (R() - 0.5) * 0.2),
              scale: [(0.25 + R() * 0.3), 0.8, (0.25 + R() * 0.3)], tint: shade(R, st.tint.map((c) => c * 0.82), 0.22), tex: st.tex, size: -1, dirt: 0.55 });
          }
          continue;
        }
        const v = R() < 0.2 ? 4 + ((R() * 2) | 0) : (R() * 4) | 0;
        const worn = R() < 0.14 ? 0.72 : R() < 0.1 ? 1.14 : 1;
        const place = (px, pz, lx, lz, q) => parts.push({ key: `slab/${v}`, make: slabMesh(v), pos: [px, env.ground(px, pz) - 0.034 + (R() - 0.5) * 0.05, pz], quat: q,
          scale: [lx / 0.9, 1, lz / 0.76], tint: shade(R, st.tint.map((c) => c * 0.9 * worn), 0.22), tex: st.tex, size: -1, dirt: 0.45 });
        if (R() < 0.12) {
          place(xc - len * 0.27, zc, len * 0.46, depth - 0.025, qEuler((R() - 0.5) * 0.07, (R() - 0.5) * 0.05, (R() - 0.5) * 0.04));
          place(xc + len * 0.25, zc, len * 0.48, depth - 0.025, qEuler((R() - 0.5) * 0.07, (R() - 0.5) * 0.05, (R() - 0.5) * 0.04));
        } else {
          const tip = R() < 0.1 ? 4 : 1;
          place(xc, zc, len - 0.02 - R() * 0.03, depth - 0.02 - R() * 0.03, qEuler((R() - 0.5) * 0.06 * tip, (R() - 0.5) * 0.035 * tip, (R() - 0.5) * 0.03 * tip));
        }
      }
      z += depth;
    }
    return { parts, r: Math.hypot(W, D) / 2, h: 0.1, flat: true, box: [W / 2, D / 2], soft: true };
  }
  function rubble(env, spec) {
    const st = stoneOf(spec), rad = spec.radius ?? 1.6;
    const parts = [];
    fallen(env, parts, st, spec.count ?? 22, (r) => { const a = r() * 6.28, d = Math.pow(r(), 0.8) * rad; return [Math.cos(a) * d, Math.sin(a) * d]; }, [0.2, 0.9]);
    return { parts, r: rad, h: 0.4, flat: true, soft: true };
  }

  FX.defineMaterial('timber', {
    tile: 1.2, relief: 0.012,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float warp = pfbm(uv, ivec2(2, 5), 5, 7u);
  vec4 knot = pcell(uv + vec2(0.0, warp * 0.03), ivec2(3, 8), 13u, 0.85);
  float k = smoothstep(0.2, 0.07, knot.x) * step(0.8, knot.z);
  float ring = fract(uv.y * 40.0 + warp * 2.4 + k * 1.6 + pfbm(uv, ivec2(3, 24), 3, 11u) * 0.7);
  float late = smoothstep(0.45, 0.85, ring) * (1.0 - smoothstep(0.88, 1.0, ring));
  float fibre = pfbm(uv, ivec2(5, 90), 3, 17u);
  float split = smoothstep(0.035, 0.006, abs(pfbm(uv, ivec2(2, 11), 4, 19u))) * smoothstep(0.52, 0.72, pvalue(uv, ivec2(4, 10), 23u));
  float silver = smoothstep(-0.15, 0.28, pfbm(uv, ivec2(3, 7), 5, 29u));
  vec3 c = mix(vec3(0.2, 0.124, 0.064), vec3(0.085, 0.047, 0.023), late) * (1.0 + 0.8 * fibre);
  c = mix(c, vec3(0.172, 0.16, 0.142) * (1.12 - 0.45 * late + 0.9 * fibre), silver * 0.85);
  c = mix(c, vec3(0.032, 0.018, 0.01), k);
  c *= 1.0 - 0.75 * split;
  albedo = max(c, vec3(0.006));
  rough = 0.72 + 0.2 * silver;
  height = 0.55 + late * 0.1 * (0.4 + silver) + fibre * 0.22 - split * 0.5 - k * 0.05;
  ao = 1.0 - 0.65 * split - 0.2 * k;
}`,
  });

  FX.defineMaterial('precast', {
    tile: 1.6, relief: 0.012,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float broad = pfbm(uv, 3, 6, 151u), mid = pfbm(uv, 11, 5, 157u), grain = pfbm(uv, 100, 3, 163u);
  vec4 sand = pcell(uv, 150, 167u, 1.0), blow = pcell(uv, 42, 173u, 1.0);
  float hole = smoothstep(0.17, 0.05, blow.x) * step(0.94, blow.z);
  float stain = smoothstep(0.02, 0.45, pfbm(uv, ivec2(7, 3), 5, 179u));
  float crack = smoothstep(0.009, 0.0, pcell(pwarp(uv, 8, 0.05, 181u), 3, 191u, 1.0).w) * smoothstep(0.6, 0.74, pvalue(uv, 4, 193u));
  height = 0.6 + broad * 0.14 + mid * 0.12 + grain * 0.09 - hole * 0.22 - crack * 0.15;
  vec3 c = vec3(0.265, 0.254, 0.236) * (1.0 + 0.45 * broad + 0.28 * mid + 0.22 * grain);
  float grit = smoothstep(0.45, 0.15, sand.x);
  c *= 1.0 + grit * (0.35 * step(0.72, sand.z) - 0.25 * step(sand.z, 0.16));
  c = mix(c, c * vec3(0.66, 0.6, 0.52), stain);
  c *= 1.0 - 0.3 * hole - 0.4 * crack;
  albedo = c;
  rough = 0.82 - 0.12 * stain + 0.1 * grain;
  ao = 1.0 - 0.3 * hole - 0.3 * crack;
}`,
  });

  const WOOD = { mat: 'timber' };
  const IRON = { mat: 'rust', paint: 0.35, color: [0.05, 0.052, 0.055] };
  const PAINTS = {
    red: [0.2, 0.028, 0.016], blue: [0.022, 0.08, 0.17], green: [0.035, 0.11, 0.065], olive: [0.075, 0.09, 0.035],
    yellow: [0.46, 0.27, 0.018], orange: [0.42, 0.11, 0.012], grey: [0.15, 0.16, 0.17], white: [0.46, 0.45, 0.42], black: [0.018, 0.019, 0.022],
  };
  const paintOf = (name, fallback) => {
    if (Array.isArray(name)) return name;
    const c = PAINTS[name ?? fallback];
    if (!c) throw new Error(`props: unknown colour "${name}" (have: ${Object.keys(PAINTS).join(', ')})`);
    return c;
  };
  const qTo = (d) => {
    const [x, y, z] = v3.norm(d), l = Math.hypot(x, z);
    if (l < 1e-6) return y > 0 ? [0, 0, 0, 1] : [1, 0, 0, 0];
    return qAxis(z / l, 0, -x / l, Math.acos(FX.clamp(y, -1, 1)));
  };
  function beam(B, a, b, w, t, opts, roll = 0) {
    const d = v3.sub(b, a), len = v3.len(d), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const q = qMul(qTo(d), qAxis(0, 1, 0, roll));
    B.add(chamferBox(w, len, t, Math.min(0.01, t * 0.3)), { ...opts, at: mid, rot: q });
  }
  const single = (key, make, r, h, extra = {}) => ({ parts: [{ key, make, pos: [0, 0, 0], quat: Q0, scale: [1, 1, 1], occlude: true, ...extra }], r, h });

  const crateMesh = (v, liner = true) => () => {
    const B = new Builder(v * 7 + 2), R = B.R, s = 0.9, h = s / 2;
    const paint = v === 1 ? { paint: 0.93, color: PAINTS.olive } : v === 2 ? { color: [1.08, 1.05, 1.02] } : {};
    const wood = () => ({ ...WOOD, ...paint, color: paint.paint ? paint.color : shade(R, paint.color || [0.99, 0.95, 0.9], 0.24) });
    const faces = [[[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]]];
    faces.forEach(([n, u, w], f) => {
      const P = (a, b, out) => [n[0] * (h - out) + u[0] * a + w[0] * b, h + n[1] * (h - out) + u[1] * a + w[1] * b, n[2] * (h - out) + u[2] * a + w[2] * b];
      const flat = (from, to, width, thick, opts) => {
        const d = v3.norm(v3.sub(to, from)), len = v3.len(v3.sub(to, from));
        const side = v3.norm(v3.cross(d, n));
        const q = qBasis(side, d, n);
        B.add(chamferBox(width, len, thick, 0.007), { ...opts, at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], rot: q });
      };
      for (let k = 0; k < 5; k++) {
        const a = -h + 0.05 + ((s - 0.1) * (k + 0.5)) / 5;
        const proud = 0.028 + (R() - 0.5) * 0.007;
        flat(P(a + (R() - 0.5) * 0.005, -h + 0.02, proud), P(a, h - 0.02, proud), (s - 0.1) / 5 - 0.009 - R() * 0.004, 0.022, wood());
        for (const b of [-h + 0.045, h - 0.045]) B.add(chamferBox(0.012, 0.012, 0.006, 0.002), { ...IRON, at: P(a + (R() - 0.5) * 0.02, b + (R() - 0.5) * 0.012, -0.003), rot: qBasis(u, w, n), solid: false });
      }
      for (const b of [-h + 0.045, h - 0.045]) flat(P(-h, b, 0.012), P(h, b, 0.012), 0.09, 0.026, wood());
      for (const a of [-h + 0.045, h - 0.045]) flat(P(a, -h + 0.09, 0.012), P(a, h - 0.09, 0.012), 0.09, 0.026, wood());
      if (f < 4) flat(P(-h + 0.09, (f % 2 ? 1 : -1) * (h - 0.11), 0.014), P(h - 0.09, (f % 2 ? -1 : 1) * (h - 0.11), 0.014), 0.085, 0.022, wood());
      for (const a of [-h + 0.045, h - 0.045]) for (const b of [-h + 0.045, h - 0.045]) B.add(chamferBox(0.014, 0.014, 0.006, 0.002), { ...IRON, at: P(a, b, -0.004), rot: qBasis(u, w, n), solid: false });
      if (f < 2 || f === 4) for (const a of [-0.22, 0.22]) flat(P(a, f === 4 ? -h - 0.004 : 0.0, -0.006), P(a, h + 0.004, -0.006), 0.034, 0.003, { ...IRON, paint: 0.55, color: [0.085, 0.085, 0.09], solid: false });
    });
    if (liner) B.add(chamferBox(s - 0.08, s - 0.08, s - 0.08, 0.006), { ...WOOD, color: [0.2, 0.16, 0.12], ao: 0.75, seed: 0.37, solid: false, at: [0, h, 0] });
    return B;
  };
  function qBasis(x, y, z) {
    const m00 = x[0], m10 = x[1], m20 = x[2], m01 = y[0], m11 = y[1], m21 = y[2], m02 = z[0], m12 = z[1], m22 = z[2];
    const tr = m00 + m11 + m22;
    if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; return [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]; }
    if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; return [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
    if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; return [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]; }
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
    return [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s];
  }
  function crate(env, spec) {
    const R = env.R, v = spec.variant ?? ((R() * 3) | 0), liner = spec.liner !== false, parts = [];
    const one = (pos, yaw) => parts.push({ key: `crate/${v}/${liner}`, make: crateMesh(v, liner), pos, quat: qAxis(0, 1, 0, yaw), scale: [1, 1, 1], tint: shade(R, [1, 1, 1], 0.1), size: 0.9, occlude: true });
    one([0, 0, 0], 0);
    const stack = spec.stack ?? 1;
    if (stack >= 2) one([0.96, 0, (R() - 0.5) * 0.3], (R() - 0.5) * 0.5);
    if (stack >= 3) one([0.45 + (R() - 0.5) * 0.15, 0.9, (R() - 0.5) * 0.15], (R() - 0.5) * 0.7);
    return { parts, r: stack >= 2 ? 1.4 : 0.65, h: stack >= 3 ? 1.8 : 0.9 };
  }

  function renormal(part, sides) {
    const p = part.p, n = part.n, acc = new Float64Array(n.length), N = sides + 1;
    for (let f = 0; f < part.i.length; f += 3) {
      const a = part.i[f] * 3, b = part.i[f + 1] * 3, c = part.i[f + 2] * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
      const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      const s = x * (n[a] + n[b] + n[c]) + y * (n[a + 1] + n[b + 1] + n[c + 1]) + z * (n[a + 2] + n[b + 2] + n[c + 2]) < 0 ? -1 : 1;
      for (const v of [a, b, c]) { acc[v] += x * s; acc[v + 1] += y * s; acc[v + 2] += z * s; }
    }
    for (let r = 0; (r + 1) * N <= n.length / 3; r++) for (let k = 0; k < 3; k++) {
      const a = r * N * 3 + k, b = (r * N + sides) * 3 + k, sum = acc[a] + acc[b];
      acc[a] = acc[b] = sum;
    }
    for (let i = 0; i < n.length; i += 3) {
      const l = Math.hypot(acc[i], acc[i + 1], acc[i + 2]);
      if (l > 1e-12) { n[i] = acc[i] / l; n[i + 1] = acc[i + 1] / l; n[i + 2] = acc[i + 2] / l; }
    }
  }

  const drumBarrel = (v) => () => {
    const B = new Builder(v * 11 + 4), R = B.R;
    const prof = [[0, 0.03, 0.4], [0.262, 0.03, 0.4], [0.272, 0, 0.3], [0.296, 0, 0.3], [0.297, 0.032, 0.5], [0.281, 0.048], [0.284, 0.27], [0.302, 0.29, 0.6], [0.302, 0.305, 0.6], [0.284, 0.326],
      [0.284, 0.555], [0.302, 0.576, 0.6], [0.302, 0.591, 0.6], [0.284, 0.612], [0.281, 0.832], [0.297, 0.848, 0.5], [0.296, 0.88, 0.3], [0.272, 0.88, 0.4], [0.263, 0.854], [0, 0.854]];
    const fine = [];
    for (let k = 0; k < prof.length; k++) {
      const [r0, y0] = prof[k], [r1, y1] = prof[k + 1] || prof[k];
      fine.push(prof[k]);
      const m = Math.min(r0, r1) > 0.27 ? Math.floor((y1 - y0) / 0.032) : 0;
      for (let j = 1; j < m; j++) fine.push([r0 + ((r1 - r0) * j) / m, y0 + ((y1 - y0) * j) / m]);
    }
    const part = lathe(fine, 40);
    for (let d = 0; d < 4; d++) {
      const a = R() * 6.28, y = 0.15 + R() * 0.6, size = 0.055 + R() * 0.1, deep = 0.018 + R() * 0.032;
      const cx = Math.cos(a) * 0.29, cz = Math.sin(a) * 0.29;
      for (let i = 0; i < part.p.length; i += 3) {
        const r = Math.hypot(part.p[i], part.p[i + 2]);
        if (r < 0.2) continue;
        const dist = Math.hypot(part.p[i] - cx, (part.p[i + 1] - y) * 0.8, part.p[i + 2] - cz);
        const k = 1 - (deep * Math.exp(-(dist * dist) / (size * size))) / r;
        part.p[i] *= k; part.p[i + 2] *= k;
      }
    }
    renormal(part, 40);
    B.add(part, { mat: 'rust', paint: 0.93, color: PAINTS.blue, flags: 6 });
    B.add(lathe([[0.04, 0], [0.04, 0.018], [0.028, 0.022], [0, 0.022]], 14), { ...IRON, at: [0.17, 0.854, 0.05] });
    B.add(lathe([[0.022, 0], [0.022, 0.012], [0, 0.012]], 10), { ...IRON, at: [-0.15, 0.854, -0.1] });
    return B;
  };
  const caskMesh = (v) => () => {
    const B = new Builder(v * 5 + 9), R = B.R, H = 0.92;
    const rAt = (y) => 0.262 + 0.072 * Math.sin((Math.PI * (y + 0.06)) / (H + 0.12));
    const prof = [[0.2, 0.04], [rAt(0) - 0.035, 0.04], [rAt(0) - 0.02, 0]];
    for (let k = 0; k <= 10; k++) prof.push([rAt((k / 10) * H), (k / 10) * H]);
    prof.push([rAt(H) - 0.028, H], [rAt(H) - 0.036, H - 0.04], [0.2, H - 0.04]);
    const staves = 22;
    B.add(lathe(prof, staves * 4, { girth: 0.31, squash: (a) => { const f = (a * staves) / 6.28318 - Math.floor((a * staves) / 6.28318); return f < 0.01 || f > 0.99 ? 0.978 : 1; } }),
      { ...WOOD, color: shade(R, [0.62, 0.52, 0.43], 0.16) });
    for (const y of [0.05, 0.22, 0.7, 0.87]) B.add(lathe([[rAt(y - 0.026), y - 0.026], [rAt(y - 0.02) + 0.01, y - 0.022], [rAt(y + 0.02) + 0.01, y + 0.022], [rAt(y + 0.026), y + 0.026]], 44), { ...IRON, color: [0.07, 0.055, 0.045] });
    for (let k = 0; k < 5; k++) {
      const z = -0.2 + k * 0.1, half = Math.sqrt(Math.max(0.01, 0.262 * 0.262 - z * z));
      B.add(chamferBox(half * 2, 0.024, 0.097, 0.005), { ...WOOD, at: [0, H - 0.045, z], color: shade(R, [0.8, 0.66, 0.5], 0.14) });
    }
    return B;
  };
  function barrel(env, spec) {
    const R = env.R, type = spec.type || 'steel', parts = [];
    const count = spec.count ?? 1;
    const spots = [[0, 0], [0.63, 0.07], [0.3, 0.57], [-0.55, 0.3], [0.95, 0.6], [-0.3, -0.58], [0.35, -0.6]];
    const names = ['blue', 'red', 'olive', 'yellow', 'grey'];
    for (let i = 0; i < count; i++) {
      const [sx, sz] = spots[i % spots.length];
      const v = (R() * 3) | 0, toppled = i > 0 && R() < (spec.toppled ?? 0.12);
      const x = sx + (R() - 0.5) * 0.06, z = sz + (R() - 0.5) * 0.06, yaw = R() * 6.28;
      const color = spec.color ? paintOf(spec.color) : PAINTS[names[(R() * names.length) | 0]];
      const base = type === 'wood'
        ? { key: `cask/${v}`, make: caskMesh(v), tint: shade(R, [1, 1, 1], 0.12) }
        : { key: `barrel/${v}`, make: drumBarrel(v), tint: shade(R, color, 0.15), repaint: true };
      if (toppled) {
        const q = qMul(qAxis(0, 1, 0, yaw), qAxis(0, 0, 1, Math.PI / 2));
        const px = x * 1.8, pz = z * 1.8 + 0.4;
        parts.push({ ...base, pos: [px + Math.cos(yaw) * 0.45, env.ground(px, pz) + 0.29, pz - Math.sin(yaw) * 0.45], quat: q, scale: [1, 1, 1], size: 0.6, occlude: true });
      } else parts.push({ ...base, pos: [x, env.ground(x, z) - 0.012, z], quat: qAxis(0, 1, 0, yaw), scale: [1, 1, 1], size: 0.9, occlude: true });
    }
    return { parts, r: count > 1 ? 1.1 : 0.34, h: 0.9 };
  }

  const barrierMesh = (style, v) => () => {
    const B = new Builder(v * 3 + 8), R = B.R, N = makeNoise(v + 501);
    const profile = [[-0.3, 0], [0.3, 0], [0.3, 0.075], [0.178, 0.255], [0.128, 0.545], [0.125, 0.565], [0.095, 0.79], [0.08, 0.81], [-0.08, 0.81], [-0.095, 0.79], [-0.125, 0.565], [-0.128, 0.545], [-0.178, 0.255], [-0.3, 0.075]];
    const L = 1.98, mesh = sweepMesh(profile, L, 0.085, 0.075), pos = mesh.pos;
    const planes = [];
    for (let c = 0; c < 9; c++) {
      const n = v3.norm([(R() < 0.5 ? -1 : 1) * (0.6 + R() * 0.6), 0.5 + R() * 0.7, (R() - 0.5) * 1.2]);
      const z0 = (R() - 0.5) * L * 0.98;
      planes.push({ n, d: n[0] * (n[0] > 0 ? 0.097 : -0.097) + n[1] * 0.81 - 0.012 - 0.05 * R() * R(), z0, span: 0.1 + R() * 0.3 });
    }
    for (let i = 0; i < pos.length; i += 3) {
      let x = pos[i], y = pos[i + 1], z = pos[i + 2];
      for (const p of planes) {
        const near = 1 - Math.abs(z - p.z0) / p.span;
        const e = x * p.n[0] + y * p.n[1] + z * 0 - p.d;
        if (near > 0 && e > 0) { const k = Math.min(1, near * 2.2); x -= p.n[0] * e * k; y -= p.n[1] * e * k; }
      }
      const b = N.fbm(x * 9, y * 9, z * 9, 3) * 0.012 + N.fbm(x * 31, y * 31, z * 31, 2) * 0.004;
      pos[i] = x + b * Math.sign(x || 1); pos[i + 1] = y + (y > 0.02 ? b * 0.5 : 0); pos[i + 2] = z + (Math.abs(Math.abs(z) - L / 2) < 0.001 ? b : 0);
    }
    const part = meshPart(mesh, { crease: 0.62, box: [0.2, 0.4, L / 2], mid: [0, 0.4, 0] });
    if (style === 'plain') B.add(part, { mat: 'precast', color: [0.92, 0.9, 0.86] });
    else {
      part.w = [];
      for (let i = 0; i < part.p.length; i += 3) part.w.push(part.p[i + 1] > 0.552 ? 1 : 0);
      B.add(part, { mat: 'precast', paint: 0.84, color: style === 'hazard' ? PAINTS.yellow : style === 'red' ? PAINTS.red : PAINTS.white, flags: style === 'hazard' ? 1 : 0 });
    }
    for (const z of [-0.6, 0.6]) B.add(chamferBox(0.604, 0.07, 0.24, 0.006), { mat: 'precast', color: [0.06, 0.055, 0.05], ao: 0.3, at: [0, 0.036, z], solid: false });
    return B;
  };
  function barrier(env, spec) {
    const R = env.R, count = spec.count ?? 1, style = spec.style || 'hazard', parts = [];
    let x = -((count - 1) * 2.06) / 2;
    for (let i = 0; i < count; i++, x += 2.06) {
      const v = (R() * 3) | 0, z = (R() - 0.5) * (spec.ragged ?? 0.14);
      parts.push({ key: `barrier/${style}/${v}`, make: barrierMesh(style, v), pos: [x, env.ground(x, z) - 0.008, z], quat: qAxis(0, 1, 0, Math.PI / 2 + (R() - 0.5) * (spec.ragged ?? 0.14) * 0.6), scale: [1, 1, 1], size: 0.8, occlude: true });
    }
    return { parts, r: count * 1.03 + 0.1, h: 0.81, samples: [-0.5, 0, 0.5].map((f) => [f * count * 2, 0]), box: [count * 1.03, 0.42] };
  }

  function smoothPath(pts, radius) {
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1], b = pts[i], c = pts[i + 1];
      const d0 = v3.norm(v3.sub(a, b)), d1 = v3.norm(v3.sub(c, b));
      const r = Math.min(radius, v3.len(v3.sub(a, b)) * 0.45, v3.len(v3.sub(c, b)) * 0.45);
      const p0 = v3.add(b, v3.scale(d0, r)), p1 = v3.add(b, v3.scale(d1, r));
      for (let k = 0; k <= 6; k++) {
        const t = k / 6, u = 1 - t;
        out.push([0, 1, 2].map((j) => p0[j] * u * u + 2 * b[j] * u * t + p1[j] * t * t));
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  function pipe(env, spec) {
    const R = env.R, rad = spec.radius ?? 0.17, lift = spec.height ?? 0.5, L = spec.length ?? 9;
    const color = paintOf(spec.color, 'yellow');
    const flat = spec.points || [[-L / 2, 0], [-L / 6, 0], [L / 6, 0], [L / 2 - 0.4, 0], [L / 2 - 0.4, -1.4]];
    const id = ++env.unique;
    const make = () => {
      const B = new Builder(id * 17 + 1);
      const base = flat.map(([x, z]) => [x, env.ground(x, z) + lift, z]);
      const first = base[0], last = base[base.length - 1];
      const pts = [[first[0], first[1] - lift - 0.3, first[2]], ...base, [last[0], last[1] - lift - 0.3, last[2]]];
      const path = smoothPath(pts, rad * 2.6);
      B.add(tube(path, rad, 18), { mat: 'rust', paint: 0.9, color });
      const flange = (at, dir) => {
        B.add(lathe([[rad, -0.055], [rad * 1.45, -0.055], [rad * 1.45, -0.012], [rad * 1.36, -0.008], [rad * 1.36, 0.008], [rad * 1.45, 0.012], [rad * 1.45, 0.055], [rad, 0.055]], 22), { mat: 'rust', paint: 0.5, color: [0.07, 0.07, 0.072], at, rot: qTo(dir) });
        const q = qTo(dir);
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * 6.283, o = [Math.cos(a) * rad * 1.22, 0, Math.sin(a) * rad * 1.22];
          const t = v3.cross([q[0], q[1], q[2]], o).map((c) => c * 2), w = v3.cross([q[0], q[1], q[2]], t);
          B.add(chamferBox(0.03, 0.14, 0.03, 0.006), { ...IRON, at: [at[0] + o[0] + q[3] * t[0] + w[0], at[1] + o[1] + q[3] * t[1] + w[1], at[2] + o[2] + q[3] * t[2] + w[2]], rot: q, solid: false });
        }
      };
      for (let i = 0; i + 1 < base.length; i++) {
        const a = base[i], b = base[i + 1], d = v3.sub(b, a), len = v3.len(d);
        if (len < 0.8) continue;
        flange([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], d);
        const t = 0.22, x = a[0] + d[0] * t, y = a[1] + d[1] * t, z = a[2] + d[2] * t, g = env.ground(x, z);
        const yaw = Math.atan2(d[0], d[2]), tall = y - rad - g + 0.2;
        B.add(chamferBox(rad * 2.3, tall, 0.26, 0.025), { mat: 'precast', at: [x, g - 0.2 + tall / 2, z], yaw });
        const side = [Math.cos(yaw), 0, -Math.sin(yaw)];
        const strap = [];
        for (let k = 0; k <= 10; k++) { const an = (k / 10) * Math.PI; strap.push([x + side[0] * Math.cos(an) * rad * 1.06, y + Math.sin(an) * rad * 1.06, z + side[2] * Math.cos(an) * rad * 1.06]); }
        B.add(tube(strap, 0.014, 6), IRON);
      }
      return B;
    };
    return { parts: [{ key: `pipe/${id}`, make, pos: [0, 0, 0], quat: Q0, scale: [1, 1, 1], size: 0.6, occlude: true, repaint: false, tint: shade(R, [1, 1, 1], 0.08) }], r: L / 2 + 0.4, h: lift + rad, anchored: true, line: flat, wide: rad + 0.15 };
  }

  function ladder(B, x, z, y0, y1, facing, opts) {
    const s = [Math.cos(facing) * 0.21, 0, -Math.sin(facing) * 0.21];
    for (const k of [-1, 1]) B.add(tube([[x + s[0] * k, y0, z + s[2] * k], [x + s[0] * k, y1, z + s[2] * k]], 0.022, 7), opts);
    for (let y = y0 + 0.25; y < y1 - 0.05; y += 0.29) B.add(tube([[x - s[0], y, z - s[2]], [x + s[0], y, z + s[2]]], 0.014, 6, false), opts);
  }
  const tankMesh = (type, v, primer = true) => () => {
    const B = new Builder(v * 19 + 3), R = B.R;
    const skin = { mat: 'rust', paint: 0.86, color: [0.4, 0.4, 0.37], flags: primer ? 11 : 0 };
    const dark = { mat: 'rust', paint: 0.6, color: [0.12, 0.125, 0.13] };
    if (type === 'horizontal') {
      const r = 0.92, L = 3.5, cy = r + 0.5;
      const prof = [[0, -L / 2 - 0.3], [r * 0.4, -L / 2 - 0.27], [r * 0.72, -L / 2 - 0.19], [r * 0.92, -L / 2 - 0.08], [r, -L / 2 + 0.05], [r, L / 2 - 0.05], [r * 0.92, L / 2 + 0.08], [r * 0.72, L / 2 + 0.19], [r * 0.4, L / 2 + 0.27], [0, L / 2 + 0.3]];
      B.add(lathe(prof, 48, { grain: 'x' }), { ...skin, at: [0, cy, 0], roll: -Math.PI / 2 });
      for (const x of [-L * 0.32, 0, L * 0.32]) B.add(lathe([[r, -0.05], [r + 0.022, -0.04], [r + 0.022, 0.04], [r, 0.05]], 48), { ...skin, at: [x, cy, 0], roll: -Math.PI / 2 });
      for (const x of [-L * 0.34, L * 0.34]) {
        const poly = [[-0.72, -0.1], [0.72, -0.1], [0.72, cy - 0.6]];
        for (let k = 0; k <= 8; k++) { const a = 0.82 - (k / 8) * 1.64; poly.push([Math.sin(a) * (r + 0.01), cy - Math.cos(a) * (r + 0.01)]); }
        poly.push([-0.72, cy - 0.6]);
        B.add(prism(poly, 0.24), { mat: 'precast', at: [x, 0, 0], yaw: Math.PI / 2 });
      }
      B.add(lathe([[0.3, 0], [0.3, 0.14], [0.34, 0.14], [0.34, 0.19], [0.22, 0.22], [0, 0.22]], 24), { ...dark, at: [0.55, cy + r - 0.04, 0] });
      ladder(B, -L / 2 - 0.29, 0.25, 0, cy + r + 0.35, Math.PI / 2, IRON);
      for (const y of [cy - 0.35, cy + 0.4]) for (const z of [0.04, 0.46]) B.add(chamferBox(0.4, 0.03, 0.03, 0.006), { ...IRON, at: [-L / 2 - 0.09, y, z], solid: false });
      B.add(tube(smoothPath([[L * 0.3, cy - r + 0.05, 0], [L * 0.3, 0.22, 0], [L * 0.3, 0.22, 1.5], [L * 0.3, -0.2, 1.5]], 0.2), 0.08, 12), dark);
      B.add(lathe([[0.08, -0.04], [0.13, -0.04], [0.13, 0.04], [0.08, 0.04]], 16), { ...dark, at: [L * 0.3, 0.22, 0.85], pitch: Math.PI / 2 });
    } else {
      const r = 1.35, H = 3.1;
      B.add(lathe([[r + 0.18, -0.1], [r + 0.18, 0.14], [r + 0.14, 0.18], [r, 0.18]], 56), { mat: 'precast' });
      const prof = [[r, 0.16]];
      for (const y of [0.3, 1.25, 2.2, 3.05]) prof.push([r, y - 0.04], [r + 0.025, y - 0.028], [r + 0.025, y + 0.028], [r, y + 0.04]);
      prof.push([r, H + 0.1], [r + 0.05, H + 0.12], [r + 0.05, H + 0.16], [r * 0.14, H + 0.52], [0, H + 0.53]);
      B.add(lathe(prof, 56), skin);
      B.add(lathe([[0.16, 0], [0.16, 0.22], [0.22, 0.24], [0.18, 0.3], [0, 0.3]], 18), { ...dark, at: [0, H + 0.48, 0] });
      ladder(B, r + 0.09, 0, 0, H + 0.45, Math.PI / 2 + 0, IRON);
      for (let y = 0.7; y < H; y += 1.05) for (const z of [-0.21, 0.21]) B.add(chamferBox(0.16, 0.03, 0.03, 0.006), { ...IRON, at: [r + 0.03, y, z], solid: false });
      B.add(tube(smoothPath([[0, 0.45, r - 0.05], [0, 0.45, r + 0.55], [0, -0.2, r + 0.55]], 0.25), 0.09, 12), dark);
      B.add(lathe([[0.09, -0.04], [0.15, -0.04], [0.15, 0.04], [0.09, 0.04]], 16), { ...dark, at: [0, 0.45, r + 0.2], pitch: Math.PI / 2 });
    }
    return B;
  };
  function tank(env, spec) {
    const R = env.R, type = spec.type || 'horizontal', v = spec.variant ?? ((R() * 2) | 0);
    const color = paintOf(spec.color, 'white');
    const primer = spec.primer !== false;
    return { parts: [{ key: `tank/${type}/${v}/${primer}`, make: tankMesh(type, v, primer), pos: [0, 0, 0], quat: Q0, scale: [1, 1, 1], size: 1.6, occlude: true, repaint: true, tint: shade(R, color, 0.08) }],
      r: type === 'horizontal' ? 2.3 : 1.7, h: type === 'horizontal' ? 2.6 : 3.7 };
  }

  const containerMesh = (open, ribShade = true) => () => {
    const B = new Builder(open ? 71 : 37), R = B.R;
    const L = 6.06, W = 2.44, H = 2.59, base = [0.16, 0.03, 0.02];
    const skin = (amount = 0.93) => ({ mat: 'rust', paint: amount, color: base });
    const frame = skin(0.9), sheet = (amount) => ({ ...skin(amount), flags: 10 });
    for (const s of [-1, 1]) {
      B.add(chamferBox(L - 0.3, 0.15, 0.09, 0.012), { ...frame, at: [0, 0.085, s * (W / 2 - 0.055)] });
      B.add(chamferBox(L - 0.3, 0.09, 0.08, 0.012), { ...frame, at: [0, H - 0.05, s * (W / 2 - 0.05)] });
      for (const e of [-1, 1]) {
        B.add(chamferBox(0.14, H - 0.2, 0.14, 0.014), { ...frame, at: [e * (L / 2 - 0.08), H / 2, s * (W / 2 - 0.08)] });
        for (const y of [0.062, H - 0.062]) {
          B.add(chamferBox(0.18, 0.122, 0.17, 0.016), { ...skin(0.7), at: [e * (L / 2 - 0.082), y, s * (W / 2 - 0.078)] });
          B.add(chamferBox(0.09, 0.06, 0.004, 0.001), { ...frame, color: [0.004, 0.004, 0.004], ao: 0.25, at: [e * (L / 2 - 0.082), y, s * (W / 2 + 0.008)], solid: false });
          B.add(chamferBox(0.004, 0.06, 0.08, 0.001), { ...frame, color: [0.004, 0.004, 0.004], ao: 0.25, at: [e * (L / 2 + 0.009), y, s * (W / 2 - 0.078)], solid: false });
        }
      }
    }
    for (const e of [-1, 1]) {
      B.add(chamferBox(0.1, 0.15, W - 0.3, 0.012), { ...frame, at: [e * (L / 2 - 0.08), 0.085, 0] });
      B.add(chamferBox(0.1, 0.11, W - 0.3, 0.012), { ...frame, at: [e * (L / 2 - 0.08), H - 0.06, 0] });
    }
    const wallH = H - 0.24, wallY = 0.155 + wallH / 2;
    const ribs = (w, h, pitch, depth) => corrugated(w, h, pitch, depth, 0.004, 'trapezoid', ribShade);
    B.add(ribs(L - 0.3, wallH, 0.278, 0.036), { ...sheet(), at: [0, wallY, W / 2 - 0.07] });
    B.add(ribs(L - 0.3, wallH, 0.278, 0.036), { ...sheet(), at: [0, wallY, -(W / 2 - 0.07)], yaw: Math.PI });
    B.add(ribs(W - 0.3, wallH, 0.25, 0.036), { ...sheet(), at: [-(L / 2 - 0.09), wallY, 0], yaw: -Math.PI / 2 });
    B.add(ribs(L - 0.3, W - 0.2, 0.22, 0.018), { ...skin(0.86), at: [0, H - 0.075, 0], pitch: -Math.PI / 2 });
    B.add(chamferBox(L - 0.22, 0.03, W - 0.22, 0.004), { ...WOOD, color: [0.45, 0.36, 0.28], at: [0, 0.16, 0], ao: 0.6 });
    const dw = (W - 0.3) / 2, dh = H - 0.27;
    for (const s of [-1, 1]) {
      const hinge = [L / 2 - 0.075, 0.16, s * (W / 2 - 0.15)];
      const swing = open && s > 0 ? -1.95 : 0;
      const put = (part, o, local) => {
        const c = Math.cos(swing), sn = Math.sin(swing);
        B.add(part, { ...o, at: [hinge[0] + local[0] * c + local[2] * sn, hinge[1] + local[1], hinge[2] - local[0] * sn + local[2] * c], yaw: swing });
      };
      const z = (f) => -s * f * dw;
      put(chamferBox(0.04, dh, dw - 0.012, 0.008), sheet(), [0, dh / 2, z(0.5)]);
      for (const y of [0.12, 0.75, 1.45, dh - 0.12]) put(chamferBox(0.028, 0.085, dw - 0.09, 0.01), skin(0.9), [0.03, y, z(0.5)]);
      for (const f of [0.3, 0.74]) {
        const c = Math.cos(swing), sn = Math.sin(swing);
        const at = (x, y, zz) => [hinge[0] + x * c + zz * sn, hinge[1] + y, hinge[2] - x * sn + zz * c];
        B.add(tube([at(0.062, 0.0, z(f)), at(0.062, dh + 0.02, z(f))], 0.017, 8), { ...IRON, paint: 0.6, color: [0.2, 0.2, 0.2] });
        for (const y of [0.03, dh - 0.03]) put(chamferBox(0.05, 0.05, 0.11, 0.006), IRON, [0.04, y, z(f)]);
        put(chamferBox(0.018, 0.04, 0.34, 0.006), IRON, [0.084, 1.08 + (f > 0.5 ? 0.09 : 0), z(f + (f > 0.5 ? -0.13 : 0.13))]);
      }
      for (const y of [0.16, 0.8, 1.5, dh - 0.16]) put(chamferBox(0.055, 0.12, 0.07, 0.008), IRON, [0.02, y, z(0.015)]);
    }
    return B;
  };
  function container(env, spec) {
    const R = env.R, names = ['red', 'blue', 'green', 'orange', 'grey'];
    const color = spec.color ? paintOf(spec.color) : PAINTS[names[(R() * names.length) | 0]];
    const open = !!spec.open, ribShade = spec.ribShade !== false, parts = [];
    const add = (pos, yaw, c) => parts.push({ key: `container/${open}/${ribShade}`, make: containerMesh(open, ribShade), pos, quat: qAxis(0, 1, 0, yaw), scale: [1, 1, 1], size: 2.5, occlude: true, repaint: true, tint: shade(R, c, 0.1) });
    add([0, 0, 0], 0, color);
    if ((spec.stack ?? 1) > 1) add([(R() - 0.5) * 0.7, 2.59, (R() - 0.5) * 0.1], (R() - 0.5) * 0.04 + (R() < 0.5 ? Math.PI : 0), PAINTS[names[(R() * names.length) | 0]]);
    return { parts, r: 3.3, h: 2.6 * (spec.stack ?? 1), samples: [[-2.9, -1.1], [2.9, -1.1], [-2.9, 1.1], [2.9, 1.1], [0, 0]], box: [3.1, 1.3] };
  }

  function rail(B, a, b, w, t, opts, roll = 0) {
    const d = v3.norm(v3.sub(b, a)), len = v3.len(v3.sub(b, a));
    const ref = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const x = v3.norm(v3.sub(ref, v3.scale(d, v3.dot(ref, d)))), z = v3.cross(x, d);
    B.add(chamferBox(w, len, t, Math.min(0.012, t * 0.3)), { ...opts, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], rot: qMul(qBasis(x, d, z), qAxis(0, 1, 0, roll)) });
  }
  function walk(path, spacing) {
    const out = [];
    for (let i = 0; i + 1 < path.length; i++) {
      const [ax, az] = path[i], [bx, bz] = path[i + 1], len = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.round(len / spacing));
      for (let k = i ? 1 : 0; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
    }
    return out;
  }
  function fence(env, spec) {
    const R = env.R, type = spec.type || 'timber', L = spec.length ?? 10;
    const path = spec.path || [[-L / 2, 0], [L / 2, 0]];
    const tall = spec.height ?? (type === 'wire' ? 1.15 : 1.2);
    const id = ++env.unique;
    const make = () => {
      const B = new Builder(id * 23 + 7), r = B.R;
      const pts = walk(path, type === 'wire' ? 2.6 : 2.1);
      const posts = pts.map(([x, z]) => {
        const g = env.ground(x, z), h = tall * (0.94 + r() * 0.12), lx = (r() - 0.5) * 0.09, lz = (r() - 0.5) * 0.09;
        const top = [x + lx, g + h, z + lz], foot = [x - lx * 0.3, g - 0.25, z - lz * 0.3];
        const w = type === 'wire' ? 0.095 : 0.13;
        rail(B, foot, top, w * (0.9 + r() * 0.25), w * (0.9 + r() * 0.25), { ...WOOD, color: shade(r, [0.82, 0.78, 0.72], 0.2) }, r() * 0.6);
        return { x, z, g, h, top, foot, at: (f) => [x - lx * 0.3 + lx * 1.3 * f, g + h * f, z - lz * 0.3 + lz * 1.3 * f] };
      });
      for (let i = 0; i + 1 < posts.length; i++) {
        const p = posts[i], q = posts[i + 1];
        const d = v3.norm([q.x - p.x, 0, q.z - p.z]), side = [-d[2], 0, d[0]];
        if (type === 'wire') {
          for (const f of [0.28, 0.5, 0.71, 0.92]) {
            if (r() < 0.04) continue;
            const a = v3.add(p.at(f), v3.scale(side, 0.055)), b = v3.add(q.at(f), v3.scale(side, 0.055));
            const sag = 0.012 + r() * r() * 0.07;
            const line = [0, 0.25, 0.5, 0.75, 1].map((k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - sag * 4 * k * (1 - k), a[2] + (b[2] - a[2]) * k]);
            B.add(tube(line, 0.0036, 4, false), { mat: 'rust', color: [0.7, 0.68, 0.66], flags: 3, solid: false });
            if (f > 0.6) for (let k = 0.08; k < 0.95; k += 0.11 + r() * 0.03) {
              const c = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - sag * 4 * k * (1 - k), a[2] + (b[2] - a[2]) * k], ang = r() * 6.28;
              B.add(tube([v3.add(c, [side[0] * Math.cos(ang) * 0.022, Math.sin(ang) * 0.022, side[2] * Math.cos(ang) * 0.022]), v3.sub(c, [side[0] * Math.cos(ang) * 0.022, Math.sin(ang) * 0.022, side[2] * Math.cos(ang) * 0.022])], 0.0034, 3, false), { mat: 'rust', color: [0.7, 0.68, 0.66], flags: 3, solid: false });
            }
          }
        } else {
          for (const f of [0.34, 0.6, 0.86]) {
            if (r() < 0.07) continue;
            let a = v3.add(p.at(f + (r() - 0.5) * 0.04), v3.scale(side, 0.085)), b = v3.add(q.at(f + (r() - 0.5) * 0.04), v3.scale(side, 0.085));
            a = v3.sub(a, v3.scale(d, 0.07)); b = v3.add(b, v3.scale(d, 0.07));
            if (r() < 0.07) b = [b[0] - d[0] * 0.25, q.g + 0.05, b[2] - d[2] * 0.25];
            rail(B, a, b, 0.115 * (0.85 + r() * 0.3), 0.034, { ...WOOD, color: shade(r, [0.85, 0.8, 0.73], 0.22) }, (r() - 0.5) * 0.12);
          }
        }
      }
      return B;
    };
    const ext = Math.max(...path.map(([x, z]) => Math.hypot(x, z)));
    return { parts: [{ key: `fence/${id}`, make, pos: [0, 0, 0], quat: Q0, scale: [1, 1, 1], size: 0.8, occlude: true }], r: ext + 0.3, h: tall, anchored: true, line: path, wide: 0.2 };
  }

  const barnMesh = (spec, v) => () => {
    const B = new Builder(v * 41 + 13), R = B.R;
    const W = spec.width ?? 8, D = spec.depth ?? 5.6, E = spec.eave ?? 3.0, G = spec.ridge ?? E + D * 0.31;
    const painted = (spec.color ?? 'red') !== 'none';
    const boardOpts = () => painted
      ? { ...WOOD, paint: 0.55 + R() * 0.4, color: shade(R, paintOf(spec.color, 'red'), 0.34), flags: 9 }
      : { ...WOOD, color: shade(R, [0.82, 0.76, 0.68], 0.32), flags: 9 };
    const frame = () => ({ ...WOOD, color: shade(R, [0.62, 0.55, 0.46], 0.16) });
    for (const [len, at, yaw] of [[W, [0, 0, D / 2 - 0.08], 0], [W, [0, 0, -D / 2 + 0.08], 0], [D - 0.3, [W / 2 - 0.08, 0, 0], Math.PI / 2], [D - 0.3, [-W / 2 + 0.08, 0, 0], Math.PI / 2]]) {
      const n = Math.round(len / 1.3), sw = len / n;
      for (let i = 0; i < n; i++) {
        const u = -len / 2 + sw * (i + 0.5);
        B.add(chamferBox(sw - 0.02, 0.4, 0.24, 0.035), { mat: 'precast', color: shade(R, [0.8, 0.76, 0.7], 0.15), at: [at[0] + Math.cos(yaw) * u, 0.1 + (R() - 0.5) * 0.02, at[2] - Math.sin(yaw) * u], yaw });
      }
    }
    B.add(chamferBox(W - 0.4, 0.04, D - 0.4, 0.004), { mat: 'precast', color: [0.3, 0.27, 0.23], at: [0, 0.02, 0] });
    for (let x = -W / 2 + 0.12; x <= W / 2; x += (W - 0.24) / 3) for (const s of [-1, 1]) B.add(chamferBox(0.17, E, 0.17, 0.02), { ...frame(), at: [x, E / 2, s * (D / 2 - 0.13)] });
    for (const s of [-1, 1]) B.add(chamferBox(W - 0.1, 0.16, 0.14, 0.015), { ...frame(), at: [0, E - 0.1, s * (D / 2 - 0.12)] });
    for (let x = -W / 2 + 0.12; x <= W / 2; x += (W - 0.24) / 3) B.add(chamferBox(0.12, 0.16, D - 0.2, 0.015), { ...frame(), at: [x, E - 0.1, 0] });
    const door = { x0: -2.5, x1: 0.15, y1: 2.55 };
    const board = (at, y0, y1, width, yaw) => {
      if (y1 - y0 < 0.08) return;
      B.add(chamferBox(width, y1 - y0, 0.028, 0.006), { ...boardOpts(), at: [at[0], (y0 + y1) / 2, at[2]], yaw: yaw + (R() - 0.5) * 0.02, roll: (R() - 0.5) * 0.006 });
    };
    const column = (at, width, yaw, top, holes) => {
      let y = 0.26 + R() * 0.07;
      for (const [h0, h1] of holes) { board(at, y, Math.min(h0, top), width, yaw); y = h1; }
      board(at, y, top, width, yaw);
    };
    const widths = (span) => {
      const out = [];
      for (let sum = 0; sum < span - 0.12; ) { const w = 0.13 + R() * 0.13; out.push(w); sum += w; }
      const k = span / out.reduce((a, b) => a + b, 0);
      let at = -span / 2;
      return out.map((w) => { const c = at + (w * k) / 2; at += w * k; return [c, w * k]; });
    };
    for (const s of [-1, 1]) {
      for (const [x, w] of widths(W)) {
        if (R() < 0.025) continue;
        const holes = [];
        if (s > 0 && x > door.x0 && x < door.x1) holes.push([0, door.y1]);
        if (x > 1.55 && x < 2.55) holes.push([1.3, 2.2]);
        column([x, 0, s * (D / 2) + (R() - 0.5) * 0.024], w - 0.006 - R() * 0.008, 0, E + 0.02 - R() * 0.02, holes);
      }
      for (const [z, u] of widths(D)) {
        const top = E + (G - E) * (1 - Math.abs(z) / (D / 2)) - 0.04;
        if (R() < 0.02) continue;
        column([s * (W / 2) + (R() - 0.5) * 0.024, 0, z], u - 0.006 - R() * 0.008, Math.PI / 2, top, s > 0 && Math.abs(z) < 0.55 ? [[3.05, 3.85]] : []);
      }
      for (const e of [-1, 1]) B.add(chamferBox(0.1, E - 0.2, 0.1, 0.012), { ...frame(), at: [s * (W / 2 + 0.01), E / 2 + 0.1, e * (D / 2 + 0.01)] });
    }
    const z = D / 2 + 0.03;
    for (const x of [door.x0, door.x1]) B.add(chamferBox(0.13, door.y1, 0.07, 0.012), { ...frame(), at: [x, door.y1 / 2 + 0.05, z] });
    B.add(chamferBox(door.x1 - door.x0 + 0.2, 0.14, 0.07, 0.012), { ...frame(), at: [(door.x0 + door.x1) / 2, door.y1 + 0.02, z] });
    for (const [x, y, w, h, zz, yaw] of [[2.05, 1.75, 1.0, 0.9, D / 2 + 0.03, 0], [2.05, 1.75, 1.0, 0.9, -D / 2 - 0.03, 0]]) {
      for (const e of [-1, 1]) {
        B.add(chamferBox(w + 0.12, 0.08, 0.06, 0.01), { ...frame(), at: [x, y + (e * h) / 2, zz], yaw });
        B.add(chamferBox(0.08, h, 0.06, 0.01), { ...frame(), at: [x + (e * w) / 2, y, zz], yaw });
      }
      B.add(chamferBox(0.035, h, 0.035, 0.006), { ...frame(), at: [x, y, zz] });
      B.add(chamferBox(w, 0.035, 0.035, 0.006), { ...frame(), at: [x, y, zz] });
    }
    for (const e of [-1, 1]) B.add(chamferBox(0.08, 0.08, 1.2, 0.01), { ...frame(), at: [W / 2 + 0.03, 3.45 + e * 0.42, 0] });
    const dx = (door.x0 + door.x1) / 2 + 1.7, dz = D / 2 + 0.1, dw = door.x1 - door.x0 + 0.1;
    B.add(chamferBox(5.4, 0.07, 0.07, 0.008), { ...IRON, at: [door.x0 + 2.75, door.y1 + 0.16, dz] });
    for (let i = 0; i < 14; i++) B.add(chamferBox(dw / 14 - 0.008, door.y1 - 0.04 - R() * 0.03, 0.03, 0.006), { ...boardOpts(), at: [dx - dw / 2 + (dw / 14) * (i + 0.5), door.y1 / 2 + 0.05, dz + (R() - 0.5) * 0.006] });
    for (const y of [0.35, door.y1 - 0.3]) B.add(chamferBox(dw - 0.06, 0.15, 0.028, 0.008), { ...frame(), at: [dx, y, dz + 0.03] });
    rail(B, [dx - dw / 2 + 0.1, 0.42, dz + 0.031], [dx + dw / 2 - 0.1, door.y1 - 0.37, dz + 0.031], 0.14, 0.026, frame());
    for (const e of [-0.35, 0.35]) B.add(chamferBox(0.06, 0.22, 0.02, 0.004), { ...IRON, at: [dx + e * dw, door.y1 + 0.07, dz + 0.025] });
    const run = D / 2 + 0.38, a = Math.atan2(G - E, D / 2), slope = run / Math.cos(a);
    const onSlope = (s, side, lift = 0) => [0, G - s * Math.sin(a) + lift * Math.cos(a), side * (s * Math.cos(a) + lift * Math.sin(a))];
    for (const side of [-1, 1]) {
      for (let i = 0; i <= 6; i++) {
        const x = -W / 2 + 0.08 + ((W - 0.16) * i) / 6, p = onSlope(0.02, side, -0.12), q = onSlope(slope - 0.05, side, -0.12);
        rail(B, [x, p[1], p[2]], [x, q[1], q[2]], 0.12, 0.07, frame());
      }
      for (const s of [0.25, slope * 0.5, slope - 0.2]) { const p = onSlope(s, side, -0.035); B.add(chamferBox(W + 0.56, 0.05, 0.08, 0.008), { ...frame(), at: p, pitch: side * a }); }
      const count = Math.ceil((W + 0.6) / 0.86), cw = (W + 0.6) / count;
      for (let row = 0; row < 2; row++) for (let i = 0; i < count; i++) {
        if (side < 0 && row === 1 && i === 2) continue;
        const x = -(W + 0.6) / 2 + cw * (i + 0.5);
        const len = slope / 2 + 0.09;
        const s = row === 0 ? slope * 0.25 - 0.01 : slope * 0.75 - 0.02 + R() * 0.05;
        const p = onSlope(s, side, row === 0 ? 0.028 : 0.008);
        B.add(corrugated(cw + 0.05, len, 0.152, 0.022, 0.003, 'sine', spec.ribShade !== false), {
          mat: 'rust', paint: 0.97, flags: 8, color: shade(R, [0.25, 0.27, 0.29], 0.14),
          at: [x, p[1] + (i & 1) * 0.004, p[2]], yaw: (side > 0 ? 0 : Math.PI) + (R() - 0.5) * 0.012, pitch: a - Math.PI / 2 + (R() < 0.08 ? 0.06 : 0),
        });
      }
    }
    for (const side of [-1, 1]) B.add(chamferBox(W + 0.66, 0.016, 0.26, 0.004), { mat: 'rust', paint: 0.9, flags: 8, color: [0.2, 0.21, 0.22], at: [0, G + 0.035, side * 0.1], pitch: side * a });
    B.darkenInside([0, E * 0.5 + 0.2, 0], [W / 2 - 0.005, E * 0.5 + (G - E), D / 2 - 0.005], 0.22);
    return B;
  };
  function barn(env, spec) {
    const R = env.R, v = spec.variant ?? ((R() * 2) | 0);
    const W = spec.width ?? 8, D = spec.depth ?? 5.6;
    return { parts: [{ key: `barn/${W}/${D}/${spec.color ?? 'red'}/${v}/${spec.ribShade !== false}`, make: barnMesh(spec, v), pos: [0, 0, 0], quat: Q0, scale: [1, 1, 1], size: 2.5, occlude: true, dirt: 0.8 }],
      r: Math.hypot(W, D) / 2, h: (spec.eave ?? 3) + D * 0.31, samples: [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2], [0, 0]], box: [W / 2 + 0.3, D / 2 + 0.3] };
  }

  const STEEL = { mat: 'metalplate' };
  const pylonMesh = (H, v) => () => {
    const B = new Builder(v * 31 + 6), R = B.R;
    const w0 = 0.7, w1 = 0.34, y0 = 0.62, y1 = H - 0.35;
    const wAt = (y) => w0 + (w1 - w0) * clamp01((y - y0) / (y1 - y0));
    const lean = Math.atan2(w0 - w1, y1 - y0);
    const skin = [0.13, 0.15, 0.18], accent = [0.42, 0.44, 0.46];
    B.add(chamferBox(2.3, 0.26, 2.3, 0.07), { mat: 'precast', color: [0.55, 0.56, 0.58], at: [0, 0.07, 0] });
    B.add(chamferBox(1.86, 0.34, 1.86, 0.09), { ...STEEL, paint: 0.9, color: skin, at: [0, 0.34, 0] });
    for (let k = 0; k < 4; k++) {
      const yaw = (k * Math.PI) / 2, c = Math.cos(yaw), s = Math.sin(yaw);
      const face = (x, y, d) => [x * c + d * s, y, -x * s + d * c];
      B.add(chamferBox(1.5, 0.1, 0.03, 0.008), { ...STEEL, paint: 0.85, color: PAINTS.yellow, flags: 1, at: face(0, 0.36, 0.935), yaw });
      const courses = 4, span = y1 - y0, gap = 0.13, ph = (span - gap * (courses - 1)) / courses;
      for (let i = 0; i < courses; i++) {
        const ym = y0 + ph / 2 + i * (ph + gap), w = wAt(ym);
        B.add(chamferBox(w * 2 - 0.2, ph, 0.085, 0.03), { ...STEEL, paint: 0.88, color: i === courses - 1 ? accent : shade(R, skin, 0.1), at: face(0, ym, w - 0.02), yaw, pitch: -lean });
        const bw = w * 0.9, bh = ph * 0.56, bx = (i % 2 ? 1 : -1) * w * 0.1, by = ym - ph * 0.06;
        const on = (x, y, out) => face(x, y, wAt(y) + 0.022 + out);
        B.add(chamferBox(bw, bh, 0.012, 0.003), { mat: 'rust', paint: 0.8, color: [0.035, 0.04, 0.048], at: on(bx, by, 0.002), yaw, pitch: -lean, solid: false });
        for (const e of [-1, 1]) {
          B.add(chamferBox(bw + 0.05, 0.045, 0.045, 0.016), { ...STEEL, paint: 0.8, color: accent, at: on(bx, by + (e * bh) / 2, 0.016), yaw, pitch: -lean, solid: false });
          B.add(chamferBox(0.045, bh, 0.045, 0.016), { ...STEEL, paint: 0.8, color: accent, at: on(bx + (e * bw) / 2, by, 0.016), yaw, pitch: -lean, solid: false });
        }
        for (let b = -2; b <= 2; b++) B.add(chamferBox(bw * 0.7, 0.012, 0.02, 0.004), { mat: 'rust', paint: 0.35, color: [0.13, 0.14, 0.15], at: on(bx, by + b * bh * 0.14, 0.012), yaw, pitch: -lean, solid: false });
        for (const e of [-1, 1]) for (const f of [-1, 1]) B.add(chamferBox(0.034, 0.034, 0.02, 0.008), { mat: 'rust', paint: 0.3, color: [0.1, 0.1, 0.11], at: on(e * (w - 0.17), ym + f * (ph / 2 - 0.07), 0.008), yaw, pitch: -lean, solid: false });
        if (i < courses - 1) {
          const yg = ym + ph / 2 + gap / 2, wg = wAt(yg);
          B.add(chamferBox(wg * 1.15, 0.022, 0.02, 0.004), { mat: 'metalplate', flags: 2, color: [0.08, 0.5, 0.78], at: face(0, yg, wg - 0.035), yaw, solid: false });
        }
      }
      if (k % 2 === 0) {
        const at = (y, out) => face(wAt(y) * 0.62, y, wAt(y) + out);
        B.add(tube(smoothPath([at(y0 - 0.3, 0.02), at(y0 + 0.15, 0.085), at(y1 - 0.5, 0.085), at(y1 - 0.2, -0.04)], 0.12), 0.026, 8), { mat: 'rust', paint: 0.85, color: [0.02, 0.022, 0.026], solid: false });
        for (let y = y0 + 0.5; y < y1 - 0.6; y += 0.9) B.add(chamferBox(0.09, 0.035, 0.05, 0.008), { ...IRON, at: at(y, 0.075), yaw, solid: false });
      }
      rail(B, [c * w0 + s * w0, y0 - 0.2, -s * w0 + c * w0], [c * w1 + s * w1, y1 + 0.05, -s * w1 + c * w1], 0.1, 0.1, { ...STEEL, paint: 0.7, color: [0.05, 0.055, 0.062] });
    }
    for (let i = 0; i < 6; i++) {
      const ya = y0 + ((y1 - y0) * i) / 6, yb = y0 + ((y1 - y0) * (i + 1)) / 6, w = wAt((ya + yb) / 2) - 0.09;
      B.add(chamferBox(w * 2, yb - ya + 0.02, w * 2, 0.01), { mat: 'rust', paint: 0.9, color: [0.025, 0.027, 0.032], at: [0, (ya + yb) / 2, 0] });
    }
    for (let i = 0; i < 6; i++) {
      const y = H * 0.27 + i * 0.13, w = wAt(y) + 0.13;
      B.add(chamferBox(w * 2, 0.035, w * 2, 0.012), { mat: 'rust', paint: 0.5, color: [0.09, 0.095, 0.105], at: [0, y, 0] });
    }
    B.add(chamferBox(w1 * 2 + 0.06, 0.16, w1 * 2 + 0.06, 0.04), { ...STEEL, paint: 0.85, color: skin, at: [0, y1 + 0.13, 0], roll: 0.22 });
    for (let k = 0; k < 4; k++) {
      const a = R() * 6.28, r = 1.5 + R() * 0.9;
      B.add(tube(smoothPath([[Math.cos(a) * 0.6, 0.45, Math.sin(a) * 0.6], [Math.cos(a) * 1.15, 0.42, Math.sin(a) * 1.15], [Math.cos(a + 0.12) * 1.3, 0.04, Math.sin(a + 0.12) * 1.3], [Math.cos(a + 0.3) * r, 0.035, Math.sin(a + 0.3) * r], [Math.cos(a + 0.35) * (r + 0.4), -0.12, Math.sin(a + 0.35) * (r + 0.4)]], 0.3), 0.045, 8), { mat: 'rust', paint: 0.95, color: [0.012, 0.012, 0.014] });
    }
    return B;
  };
  function pylon(env, spec) {
    const H = spec.height ?? 8, v = spec.variant ?? ((env.R() * 3) | 0);
    return { parts: [{ key: `pylon/${H}/${v}`, make: pylonMesh(H, v), pos: [0, 0, 0], quat: Q0, scale: [1, 1, 1], size: 1.5, occlude: true }], r: 1.3, h: H };
  }

  const platformMesh = (W, D, H, v) => () => {
    const B = new Builder(v * 47 + 2), R = B.R;
    const skin = [0.12, 0.135, 0.16], trim = [0.3, 0.32, 0.35];
    const nx = Math.max(1, Math.round(W / 1.5)), nz = Math.max(1, Math.round(D / 1.4)), tw = (W - 0.24) / nx, td = (D - 0.24) / nz;
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
      const x = -W / 2 + 0.12 + tw * (i + 0.5), z = -D / 2 + 0.12 + td * (k + 0.5);
      if (R() < 0.14) {
        const bars = Math.round(tw / 0.085);
        for (let b = 0; b < bars; b++) B.add(chamferBox(0.028, 0.05, td - 0.03, 0.006), { mat: 'rust', paint: 0.45, color: [0.1, 0.1, 0.11], at: [x - tw / 2 + (tw / bars) * (b + 0.5), H - 0.035, z] });
        for (const e of [-0.3, 0.3]) B.add(chamferBox(tw - 0.03, 0.03, 0.028, 0.006), { mat: 'rust', paint: 0.45, color: [0.1, 0.1, 0.11], at: [x, H - 0.07, z + e * td] });
        continue;
      }
      const tone = shade(R, skin, 0.3);
      B.add(chamferBox(tw - 0.022, 0.07, td - 0.022, 0.014), { ...STEEL, paint: 0.55 + R() * 0.35, color: tone, at: [x, H - 0.035 + (R() - 0.5) * 0.004, z] });
      const kind = R();
      if (kind < 0.16) {
        const hw = tw * 0.62, hd = td * 0.62;
        B.add(chamferBox(hw, 0.022, hd, 0.008), { ...STEEL, paint: 0.8, color: shade(R, trim, 0.2), at: [x, H + 0.006, z], solid: false });
        for (const e of [-0.34, 0.34]) B.add(chamferBox(0.14, 0.012, 0.035, 0.004), { mat: 'rust', paint: 0.3, color: [0.05, 0.05, 0.055], at: [x + e * hw, H + 0.02, z], solid: false });
      } else if (kind < 0.3) {
        for (let b = -3; b <= 3; b++) B.add(chamferBox(tw * 0.55, 0.012, 0.035, 0.004), { mat: 'rust', paint: 0.4, color: [0.018, 0.019, 0.022], ao: 0.5, at: [x, H + 0.001, z + b * 0.07], solid: false });
      }
    }
    const run = smoothPath([[-W / 2 - 0.12, H - 0.5, -D * 0.2], [-W / 2 - 0.05, H + 0.04, -D * 0.2], [-W * 0.22, H + 0.028, -D * 0.24], [-W * 0.16, H + 0.028, -D / 2 - 0.04], [-W * 0.16, H - 0.5, -D / 2 - 0.12]], 0.2);
    B.add(tube(run, 0.026, 7), { mat: 'rust', paint: 0.9, color: [0.014, 0.014, 0.016], solid: false });
    B.add(chamferBox(W - 0.3, 0.02, D - 0.3, 0.004), { mat: 'rust', paint: 0.9, color: [0.01, 0.011, 0.013], at: [0, H - 0.2, 0], ao: 0.4 });
    for (const [len, x, z, yaw] of [[W, 0, D / 2, 0], [W, 0, -D / 2, Math.PI], [D, W / 2, 0, Math.PI / 2], [D, -W / 2, 0, -Math.PI / 2]]) {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const at = (u, y, out) => [x + c * u + s * out, y, z - s * u + c * out];
      B.add(chamferBox(len, 0.2, 0.14, 0.035), { ...STEEL, paint: 0.85, color: trim, at: at(0, H - 0.09, -0.05), yaw });
      B.add(chamferBox(len - 0.3, 0.075, 0.02, 0.005), { ...STEEL, paint: 0.9, color: PAINTS.yellow, flags: 1, at: at(0, H - 0.075, 0.028), yaw });
      for (let u = -len / 2 + 0.55; u < len / 2 - 0.3; u += 1.25) {
        B.add(chamferBox(0.16, 0.035, 0.012, 0.003), { mat: 'metalplate', flags: 2, color: [0.1, 0.55, 0.8], at: at(u, H - 0.155, 0.022), yaw, solid: false });
      }
      const n = Math.max(1, Math.round(len / 1.5));
      for (let i = 0; i < n; i++) if (R() < 0.82) B.add(chamferBox(len / n - 0.06, H - 0.3, 0.04, 0.012), { ...STEEL, paint: 0.8, color: shade(R, skin, 0.18), at: at(-len / 2 + (len / n) * (i + 0.5), (H - 0.2) / 2 - 0.02, -0.16), yaw });
    }
    const legsX = Math.max(2, Math.round(W / 2.6) + 1), legsZ = Math.max(2, Math.round(D / 2.6) + 1);
    for (let i = 0; i < legsX; i++) for (let k = 0; k < legsZ; k++) {
      if (i > 0 && i < legsX - 1 && k > 0 && k < legsZ - 1) continue;
      const x = -W / 2 + 0.14 + ((W - 0.28) * i) / (legsX - 1), z = -D / 2 + 0.14 + ((D - 0.28) * k) / (legsZ - 1);
      B.add(chamferBox(0.2, H, 0.2, 0.03), { ...STEEL, paint: 0.8, color: trim, at: [x, H / 2 - 0.12, z] });
      B.add(chamferBox(0.36, 0.09, 0.36, 0.02), { mat: 'rust', paint: 0.6, color: [0.09, 0.095, 0.1], at: [x, 0.02, z] });
    }
    const steps = Math.max(1, Math.round(H / 0.2) - 1);
    for (let i = 0; i < steps; i++) {
      const y = (H * (i + 1)) / (steps + 1);
      B.add(chamferBox(1.6, 0.06, 0.34, 0.012), { ...STEEL, paint: 0.6, color: skin, at: [0, y, D / 2 + 0.16 + (steps - 1 - i) * 0.31] });
    }
    for (const e of [-0.84, 0.84]) rail(B, [e, -0.05, D / 2 + 0.2 + steps * 0.31], [e, H - 0.08, D / 2 + 0.02], 0.2, 0.05, { ...STEEL, paint: 0.8, color: trim });
    return B;
  };
  function platform(env, spec) {
    const [W, D] = spec.size ?? [6, 5], H = spec.height ?? 0.6, v = spec.variant ?? ((env.R() * 2) | 0);
    return { parts: [{ key: `platform/${W}/${D}/${H}/${v}`, make: platformMesh(W, D, H, v), pos: [0, 0, 0], quat: Q0, scale: [1, 1, 1], size: 1.2, occlude: true }],
      r: Math.hypot(W, D) / 2 + 0.4, h: H, samples: [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2], [0, 0]], box: [W / 2 + 0.3, D / 2 + 0.5] };
  }

  function bentPlate(radius, arc, length, thick, seed, jag = 0.3, fold = 0) {
    const N = makeNoise(seed + 900);
    const flat = latticeBox(radius * arc, thick, length, Math.max(0.035, Math.min(0.085, length / 16))), src = flat.pos;
    const pos = src.slice(), uv = new Map();
    const hx = (radius * arc) / 2, hz = length / 2;
    for (let i = 0; i < src.length; i += 3) {
      let x = src[i], z = src[i + 2];
      const endZ = sstep(0.62, 1.0, Math.abs(z) / hz), endX = sstep(0.7, 1.0, Math.abs(x) / hx);
      const tear = (u, side) => N.fbm(u * 0.9, side * 3.1, 0.5, 3) * 2.2 + (Math.abs(N.noise(u * 2.9, side, 8.5)) - 0.25) * 1.3 + (Math.abs(N.noise(u * 7.7, side, 2.5)) - 0.25) * 0.55 - 0.25;
      const sz = Math.sign(z), sx = Math.sign(x), x0 = x, z0 = z;
      z += sz * endZ * jag * tear(x0, sz);
      x += sx * endX * jag * 0.7 * tear(z0 * 0.9 + 4.0, sx);
      const a = x / radius;
      const buckle = N.fbm(x * 0.8 + 11, z * 0.8, 2.5, 3) * 0.22 + (endZ + endX) * N.noise(x * 1.4, z * 1.4, 4.5) * 0.09;
      const r = radius + src[i + 1] * (1 - 0.7 * Math.max(endZ, endX)) + buckle + (endZ + endX) * N.noise(x * 4.1, z * 4.1, 1.5) * 0.025;
      const bent = Math.max(0, x - (0.1 + 0.25 * N.noise(z * 1.3, 0.5, 0.5)) * hx) * Math.tan(fold);
      pos[i] = Math.sin(a) * r - bent * 0.35; pos[i + 1] = Math.cos(a) * r - radius + bent; pos[i + 2] = z;
      uv.set(pos[i] + ',' + pos[i + 1] + ',' + pos[i + 2], [src[i + 2], src[i]]);
    }
    const m = shadeMesh(pos, flat.tris, 0.7), t = [];
    for (let i = 0; i < m.pos.length; i += 3) { const c = uv.get(m.pos[i] + ',' + m.pos[i + 1] + ',' + m.pos[i + 2]); t.push(c[0], c[1], 0); }
    const ao = [];
    for (let i = 0; i < m.pos.length; i += 3) {
      const rx = m.pos[i], ry = m.pos[i + 1] + radius, l = Math.hypot(rx, ry) || 1;
      ao.push(Math.abs((m.nor[i] * rx + m.nor[i + 1] * ry) / l) < 0.55 && !fold ? 0.28 : 1);
    }
    return { p: m.pos, n: m.nor, t, i: m.idx, ao, h: [hz, hx, 1e-4], box: null };
  }
  const hullMesh = (spec, v) => () => {
    const B = new Builder(v * 53 + 9), R = B.R;
    const rad = spec.radius ?? 2.6, arc = spec.arc ?? 1.9, L = spec.length ?? 5;
    const colors = [[0.16, 0.175, 0.195], [0.07, 0.09, 0.12], [0.14, 0.155, 0.12]];
    const color = colors[v % 3];
    const roll = 0.55 + R() * 0.35, c = Math.cos(roll), s = Math.sin(roll);
    const turn = (p) => [p[0] * c + p[1] * s, -p[0] * s + p[1] * c, p[2]];
    const add = (part, o) => B.add(part, { ...o, roll: -roll });
    add(bentPlate(rad, arc, L, 0.08, v), { mat: 'metalplate', paint: 0.8, color, flags: 7, solid: false });
    add(bentPlate(rad - 0.08, arc * 0.9, L * 0.82, 0.03, v + 3, 0.5), { mat: 'rust', paint: 0.9, color: [0.035, 0.038, 0.045], flags: 5, solid: false });
    const onShell = (a, dr, z) => [Math.sin(a) * (rad + dr), Math.cos(a) * (rad + dr) - rad, z];
    const frame = { mat: 'rust', paint: 0.55, color: [0.16, 0.17, 0.18], solid: false };
    for (let z = -L / 2 + 0.45; z < L / 2; z += 1.15) {
      const reach = arc * (0.42 + R() * 0.1), pts = [];
      for (let k = 0; k <= 12; k++) pts.push(turn(onShell(-reach + (2 * reach * k) / 12, -0.15, z)));
      B.add(tube(pts, 0.075, 8), frame);
      if (R() < 0.75) {
        const a = (R() - 0.5) * arc * 0.7, p0 = turn(onShell(a, -0.22, z)), p1 = turn(onShell(a + 0.2 + R() * 0.3, -0.22, z + 0.5 + R()));
        const mid = [(p0[0] + p1[0]) / 2, Math.min(p0[1], p1[1]) - 0.25 - R() * 0.6, (p0[2] + p1[2]) / 2];
        B.add(tube(smoothPath([p0, mid, p1], 0.5), 0.016, 5), { mat: 'rust', paint: 0.9, color: R() < 0.5 ? [0.012, 0.012, 0.014] : [0.2, 0.05, 0.01], solid: false });
      }
    }
    for (const a of [-arc * 0.3, 0, arc * 0.3]) {
      const stub = (e) => turn(onShell(a + (R() - 0.5) * 0.16, -0.12 - (R() - 0.3) * 0.22, e * (L / 2 + 0.1 + R() * 0.3)));
      const pts = [stub(-1), turn(onShell(a, -0.11, -L / 2 + 0.15)), turn(onShell(a, -0.11, 0)), turn(onShell(a, -0.11, L / 2 - 0.15)), stub(1)];
      B.add(tube(smoothPath(pts, 0.25), 0.045, 6), frame);
    }
    B.drop(-0.28);
    B.add(bentPlate(2.6, 0.62, 1.5, 0.06, v + 9, 0.4, 0.7), { mat: 'metalplate', paint: 0.75, color, flags: 7, at: [rad * 1.35, 0.02, L * 0.15], yaw: R() * 3, roll: 0.26, solid: false });
    return B;
  };
  const scrapMesh = (v) => () => {
    const B = new Builder(v * 61 + 4), R = B.R;
    const tone = [[0.12, 0.125, 0.135], [0.05, 0.06, 0.08], [0.095, 0.1, 0.085]][v % 3];
    B.add(bentPlate(1.1, 0.6 + R() * 0.4, 0.5 + R() * 0.55, 0.04, v + 21, 0.42, 0.55 + R() * 0.45), { mat: 'metalplate', paint: 0.92, color: tone, flags: 5, at: [0, -0.02, 0], yaw: R() * 6.28, roll: (R() < 0.5 ? -1 : 1) * (0.18 + R() * 0.25), pitch: (R() - 0.5) * 0.4, solid: false });
    const bend = (R() - 0.5) * 0.5;
    B.add(tube(smoothPath([[-0.2, -0.08, 0.35], [0.2 + bend, 0.09 + R() * 0.12, 0.5], [0.75, 0.04, 0.42 + bend]], 0.3), 0.045, 7), { mat: 'rust', paint: 0.5, color: [0.15, 0.16, 0.17], solid: false });
    for (let i = 0; i < 6; i++) {
      const s = 0.05 + R() * R() * 0.16;
      B.add(chamferBox(s * (1 + R()), s * 0.5, s, s * 0.14), { mat: 'rust', paint: 0.35 + R() * 0.4, color: tone, at: [(R() - 0.5) * 1.7, s * 0.14, (R() - 0.5) * 1.5], yaw: R() * 6.28, roll: (R() - 0.5) * 0.7, pitch: (R() - 0.5) * 0.7, solid: false });
    }
    return B;
  };
  function hull(env, spec) {
    const R = env.R, v = spec.variant ?? ((R() * 3) | 0), L = spec.length ?? 5, rad = spec.radius ?? 2.6;
    const parts = [{ key: `hull/${rad}/${spec.arc ?? 1.9}/${L}/${v}`, make: hullMesh(spec, v), pos: [0, 0, 0], quat: Q0, scale: [1, 1, 1], size: 2, occlude: true, dirt: 0.9 }];
    const count = spec.debris ?? 6;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * 6.283 + R() * 0.9, d = rad * (0.85 + R() * 0.9);
      const x = Math.cos(a) * d, z = Math.sin(a) * d * (L / (rad * 2) + 0.35), k = (R() * 3) | 0, sc = 0.55 + R() * 0.75;
      parts.push({ key: `scrap/${k}`, make: scrapMesh(k), pos: [x, env.ground(x, z) - 0.015, z], quat: qAxis(0, 1, 0, R() * 6.283), scale: [sc, sc, sc], size: 0.3, occlude: true, dirt: 0.9 });
    }
    return { parts, r: Math.hypot(rad, L / 2), h: rad * 1.2 };
  }

  const MODELS = { wall, arch, column, paving, rubble, crate, barrel, barrier, pipe, tank, container, fence, barn, pylon, platform, hull };
  const NEEDS = {
    wall: ['ashlar', 'precast'], arch: ['ashlar', 'precast'], column: ['ashlar'], paving: ['ashlar'], rubble: ['ashlar'],
    crate: ['timber', 'rust'], barrel: ['timber', 'rust'], barrier: ['precast', 'rust'], pipe: ['rust', 'precast'], tank: ['rust', 'precast'],
    container: ['rust', 'timber'], fence: ['timber', 'rust'], barn: ['timber', 'rust', 'precast'],
    pylon: ['metalplate', 'precast', 'rust'], platform: ['metalplate', 'rust'], hull: ['metalplate', 'rust'],
  };
  const PROP_SINK = { wall: 0.07, arch: 0.05, column: 0.04, crate: 0.012, barrier: 0, tank: 0.03, container: 0.05, barn: 0.04, pylon: 0.05, platform: 0.02 };
  const PROP_ALIGN = { crate: 0.85, barrel: 0.85, barrier: 0.9, hull: 0.4, tank: 0.25, container: 0.4 };

  class PropSet {
    constructor(kit, o) {
      this.kit = kit;
      this.o = o;
      this.seed = (o.seed ?? 1) * 6007 + 11;
      this.R = FX.rng(this.seed);
      this.count = 0;
      this.env = { unique: 0, noise: makeNoise(this.seed % 10007) };
      this.center = o.center || [0, 0];
      this.stage = o.stage ?? 5;
      this.placed = [];
      this.cover = o.cover || null;
      if (this.cover && !COVERS[this.cover]) throw new Error(`props: unknown cover "${this.cover}" (have: ${Object.keys(COVERS).join(', ')})`);
      if (o.dirtColor) kit.dirtColor = o.dirtColor;
      else if (this.cover) kit.dirtColor = COVERS[this.cover].dirt;
      if (o.emit !== undefined) kit.emit = o.emit;
      if (o.layout) this.layout(o.layout);
      for (const p of o.place || []) this.add(p.kind, p);
      for (const s of o.scatter || []) this.scatter(s);
    }

    add(kind, p = {}) {
      const model = MODELS[kind];
      if (!model) throw new Error(`props: unknown kind "${kind}" (have: ${Object.keys(MODELS).join(', ')})`);
      const kit = this.kit, world = kit.world;
      const pos = p.pos || [0, 0], x = pos[0], z = pos.length === 3 ? pos[2] : pos[1];
      const yaw = p.yaw ?? 0, scale = p.scale ?? 1, cy = Math.cos(yaw), sy = Math.sin(yaw);
      const at = (lx, lz) => [x + (lx * cy + lz * sy) * scale, z + (-lx * sy + lz * cy) * scale];
      const y0 = world.heightAt(x, z);
      const env = this.env;
      env.R = FX.rng(p.seed ?? this.seed + ++this.count * 92821);
      env.ground = (lx, lz) => (world.heightAt(...at(lx, lz)) - y0) / scale;
      const m = model(env, { fine: this.o.fine, liner: this.o.liner, primer: this.o.primer, ribShade: this.o.ribShade, ...p });
      const sink = p.sink ?? PROP_SINK[kind] ?? 0;
      let y;
      if (pos.length === 3) y = pos[1];
      else if (m.anchored || m.flat) y = y0 - sink * scale;
      else if (m.samples) y = Math.min(...m.samples.map(([lx, lz]) => world.heightAt(...at(lx, lz)))) - sink * scale;
      else y = groundUnder(world, x, z, m.r * scale * 0.7) - sink * scale;
      const align = p.align ?? (m.anchored || m.flat ? 0 : PROP_ALIGN[kind] ?? 0);
      let q = qMul(qUp(groundNormal(world, x, z, m.r * scale * 0.6), align), qAxis(0, 1, 0, yaw));
      if (p.tilt) q = qMul(q, qEuler(0, p.tilt[0] || 0, p.tilt[1] || 0));
      const cover = p.cover !== undefined ? p.cover : this.cover;
      const amount = cover ? p.coverAmount ?? this.o.coverAmount ?? 0.45 : 0;
      const placedParts = [];
      for (const part of m.parts) {
        const batch = kit.batch(`prop/${part.key}`, 'prop', () => {
          const built = part.make().build((name) => {
            const i = world.materials ? world.materials.names.indexOf(name) : -1;
            if (i < 0) throw new Error(`props: material "${name}" is not loaded; list "${kind}" in the props option "kinds"`);
            return i;
          }, !!part.occlude);
          const out = new Batch(kit.G, built.attribs, built.idx, [4, 4, 4, 4, 4, 4]);
          out.geo = { pos: built.attribs[0][0], nor: built.attribs[1][0], idx: built.idx };
          return out;
        });
        const off = [part.pos[0] * scale, part.pos[1] * scale, part.pos[2] * scale];
        const tx = 2 * (q[1] * off[2] - q[2] * off[1]), ty = 2 * (q[2] * off[0] - q[0] * off[2]), tz = 2 * (q[0] * off[1] - q[1] * off[0]);
        const wp = [x + off[0] + q[3] * tx + q[1] * tz - q[2] * ty, y + off[1] + q[3] * ty + q[2] * tx - q[0] * tz, z + off[2] + q[3] * tz + q[0] * ty - q[1] * tx];
        const wq = qMul(q, part.quat);
        placedParts.push({ geo: batch.geo, at: wp, q: wq, s: [part.scale[0] * scale, part.scale[1] * scale, part.scale[2] * scale] });
        const tint = part.tint || [1, 1, 1], user = p.tint || this.o.tint || [1, 1, 1];
        batch.push([
          wp[0], wp[1], wp[2], scale,
          wq[0], wq[1], wq[2], wq[3],
          part.scale[0], part.scale[1], part.scale[2], env.R(),
          part.repaint ? 1 : 0, cover ? matIndex(world, cover) : 0, amount, p.wet ?? this.o.wet ?? 0,
          tint[0] * user[0], tint[1] * user[1], tint[2] * user[2], 0,
          p.dirt ?? part.dirt ?? this.o.dirt ?? 0.7, part.tex ?? 1, 0, part.size < 0 ? -1 : (part.size ?? 1) * scale,
        ]);
      }
      const info = { kind, x, y, z, yaw, radius: m.r * scale, height: m.h * scale };
      this.placed.push(info);
      const grounded = !m.flat && !m.anchored && pos.length !== 3 && !(sink < -0.1);
      if (grounded && p.apron !== false && this.o.apron !== false) {
        const big = kind === 'barn' ? 0.05 : Math.min(0.05 + 0.022 * m.r * scale, 0.13);
        kit.aprons.push(m.box
          ? { type: 'prop', x, z, yaw, rx: (m.box[0] * 1.08 + 0.2) * scale, rz: (m.box[1] * 1.15 + 0.22) * scale, power: 4, h: big, cover: -1, seed: env.R() }
          : { type: 'prop', x, z, yaw, rx: (m.r * 1.15 + 0.14) * scale, rz: (m.r * 1.15 + 0.14) * scale, power: 2, h: big, cover: -1, seed: env.R() });
        const lift = cover ? COVERS[cover].lift : 0;
        if (lift > 0) {
          const along = m.box ? m.box[0] : m.r, across = m.box ? m.box[1] : m.r;
          kit.aprons.push({ type: 'prop', x: x + 0.45 * across * scale, z: z - 0.4 * across * scale, yaw: m.box ? yaw : 0.72,
            rx: (along * 1.05 + 0.35) * scale, rz: (across * 0.9 + 0.35) * scale, power: 2, h: (0.09 + 0.055 * Math.min(m.r, 3)) * (0.5 + amount) * scale, cover: matIndex(world, cover), seed: env.R() });
        }
        kit.apronBatch = null;
      }
      if (cover && COVERS[cover].lift > 0 && !m.flat && p.cap !== false) this._cap(placedParts, matIndex(world, cover), COVERS[cover].lift * (0.55 + amount), amount);
      if (this.o.clearRocks !== false && p.clearRocks !== false) this._clearRocks(m, info, scale);
      return info;
    }

    _cap(parts, mat, depth, amount) {
      const world = this.kit.world, N = this.env.noise, tris = [];
      for (const p of parts) {
        const g = p.geo, n = g.pos.length / 3, w = new Float32Array(n * 3), up = new Float32Array(n), q = p.q;
        const rot = (x, y, z) => {
          const tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x);
          return [x + q[3] * tx + q[1] * tz - q[2] * ty, y + q[3] * ty + q[2] * tx - q[0] * tz, z + q[3] * tz + q[0] * ty - q[1] * tx];
        };
        for (let i = 0; i < n; i++) {
          const a = rot(g.pos[i * 3] * p.s[0], g.pos[i * 3 + 1] * p.s[1], g.pos[i * 3 + 2] * p.s[2]);
          w[i * 3] = a[0] + p.at[0]; w[i * 3 + 1] = a[1] + p.at[1]; w[i * 3 + 2] = a[2] + p.at[2];
          up[i] = v3.norm(rot(g.nor[i * 3] / p.s[0], g.nor[i * 3 + 1] / p.s[1], g.nor[i * 3 + 2] / p.s[2]))[1];
        }
        for (let f = 0; f < g.idx.length; f += 3) {
          const a = g.idx[f], b = g.idx[f + 1], c = g.idx[f + 2];
          if (up[a] + up[b] + up[c] > 2.2) tris.push([w[a * 3], w[a * 3 + 1], w[a * 3 + 2], w[b * 3], w[b * 3 + 1], w[b * 3 + 2], w[c * 3], w[c * 3 + 1], w[c * 3 + 2]]);
        }
      }
      if (!tris.length) return;
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const t of tris) for (let k = 0; k < 9; k += 3) { x0 = Math.min(x0, t[k]); x1 = Math.max(x1, t[k]); z0 = Math.min(z0, t[k + 2]); z1 = Math.max(z1, t[k + 2]); }
      const cell = Math.max(0.028, Math.max(x1 - x0, z1 - z0) / 230);
      const nx = Math.ceil((x1 - x0) / cell) + 1, nz = Math.ceil((z1 - z0) / cell) + 1;
      const H = new Float32Array(nx * nz).fill(-1e9);
      for (const t of tris) {
        const [ax, ay, az, bx, by, bz, cx, cy, cz] = t;
        const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
        if (Math.abs(det) < 1e-9) continue;
        const i0 = Math.ceil((Math.min(ax, bx, cx) - x0) / cell), i1 = Math.floor((Math.max(ax, bx, cx) - x0) / cell);
        const j0 = Math.ceil((Math.min(az, bz, cz) - z0) / cell), j1 = Math.floor((Math.max(az, bz, cz) - z0) / cell);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const x = x0 + i * cell, z = z0 + j * cell;
          const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det;
          if (u < -0.01 || v < -0.01 || u + v > 1.01) continue;
          const y = u * ay + v * by + (1 - u - v) * cy;
          if (y > H[i + nx * j]) H[i + nx * j] = y;
        }
      }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const k = i + nx * j;
        if (H[k] < -1e8) continue;
        const x = x0 + i * cell, z = z0 + j * cell;
        if (H[k] - world.heightAt(x, z) < 0.16 || N.noise(x * 1.9, H[k] * 1.9, z * 1.9) * 1.3 + N.noise(x * 6, H[k] * 6, z * 6) * 0.5 + N.noise(x * 17, H[k] * 17, z * 17) * 0.25 + amount * 1.7 - 0.55 < 0) H[k] = -1e9;
      }
      const joined = (a, b) => H[a] > -1e8 && H[b] > -1e8 && Math.abs(H[a] - H[b]) < 0.075;
      const dist = new Float32Array(nx * nz);
      const relax = (k, o, d) => { if (dist[o] + d < dist[k]) dist[k] = dist[o] + d; };
      const lipDistances = () => {
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
          const k = i + nx * j;
          dist[k] = i > 0 && j > 0 && i < nx - 1 && j < nz - 1 && joined(k, k - 1) && joined(k, k + 1) && joined(k, k - nx) && joined(k, k + nx) ? 1e6 : 0;
        }
        for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = i + nx * j; relax(k, k - 1, 1); relax(k, k - nx, 1); relax(k, k - nx - 1, 1.414); relax(k, k - nx + 1, 1.414); }
        for (let j = nz - 2; j > 0; j--) for (let i = nx - 2; i > 0; i--) { const k = i + nx * j; relax(k, k + 1, 1); relax(k, k + nx, 1); relax(k, k + nx + 1, 1.414); relax(k, k + nx - 1, 1.414); }
      };
      lipDistances();
      const reach = new Uint8Array(nx * nz), seen = new Uint8Array(nx * nz);
      const next = (k) => { const i = k % nx; return [i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k - nx, k + nx].filter((o) => o >= 0 && o < nx * nz && joined(k, o)); };
      let front = [];
      for (let k0 = 0; k0 < nx * nz; k0++) {
        if (seen[k0] || dist[k0] < 1) continue;
        const body = [k0];
        seen[k0] = 1;
        for (let m = 0; m < body.length; m++) for (const o of next(body[m])) if (!seen[o] && dist[o] >= 1) { seen[o] = 1; body.push(o); }
        if (body.length * cell * cell >= 0.012) for (const k of body) { reach[k] = 1; front.push(k); }
      }
      for (let ring = 0; ring < 3; ring++) {
        const grown = [];
        for (const k of front) for (const o of next(k)) if (!reach[o]) { reach[o] = 1; grown.push(o); }
        front = grown;
      }
      for (let k = 0; k < nx * nz; k++) if (!reach[k]) H[k] = -1e9;
      lipDistances();
      const Y = new Float32Array(nx * nz), T = new Float32Array(nx * nz);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const k = i + nx * j;
        if (H[k] < -1e8) continue;
        const x = x0 + i * cell, z = z0 + j * cell, e = clamp01((dist[k] * cell) / 0.2);
        T[k] = Math.sqrt(1 - (1 - e) * (1 - e));
        Y[k] = H[k] - 0.006 + T[k] * depth * Math.max(0.35, 0.85 + 0.65 * N.noise(x * 2.1, H[k], z * 2.1) + 0.08 * N.noise(x * 7, H[k], z * 7));
      }
      const id = new Int32Array(nx * nz).fill(-1), pos = [], nor = [], data = [], idx = [];
      const vert = (k) => {
        if (id[k] >= 0) return id[k];
        const i = k % nx, j = (k / nx) | 0;
        const at = (o, ok) => (ok && joined(k, o) ? Y[o] : Y[k]);
        const n = v3.norm([at(k - 1, i > 0) - at(k + 1, i < nx - 1), 2 * cell, at(k - nx, j > 0) - at(k + nx, j < nz - 1)]);
        id[k] = pos.length / 3;
        pos.push(x0 + i * cell, Y[k], z0 + j * cell);
        nor.push(n[0], n[1], n[2]);
        data.push(T[k], mat);
        return id[k];
      };
      const tri = (a, b, c) => { if (joined(a, b) && joined(b, c) && joined(a, c)) idx.push(vert(a), vert(b), vert(c)); };
      for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
        const a = i + nx * j, b = a + 1, c = a + nx, d = c + 1;
        tri(a, c, b); tri(b, c, d);
      }
      if (idx.length) this.kit.caps.push({ type: 'prop', pos: new Float32Array(pos), nor: new Float32Array(nor), data: new Float32Array(data), idx: new Uint32Array(idx) });
    }

    _clearRocks(m, info, scale) {
      const rocks = this.kit.world.rocks;
      if (!rocks) return;
      const c = Math.cos(info.yaw), s = Math.sin(info.yaw);
      for (const o of [...rocks.placed]) {
        if (o.fixed || o.scale > 5 || (m.soft && o.scale < 0.2)) continue;
        const dx = (o.x - info.x) / scale, dz = (o.z - info.z) / scale;
        const x = dx * c - dz * s, z = dx * s + dz * c;
        let d;
        if (m.line) {
          d = 1e9;
          for (let i = 0; i + 1 < m.line.length; i++) {
            const [ax, az] = m.line[i], bx = m.line[i + 1][0] - ax, bz = m.line[i + 1][1] - az;
            const t = clamp01(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1));
            d = Math.min(d, Math.hypot(x - ax - bx * t, z - az - bz * t) - m.wide);
          }
        } else if (m.box) d = Math.hypot(Math.max(Math.abs(x) - m.box[0], 0), Math.max(Math.abs(z) - m.box[1], 0));
        else d = Math.hypot(x, z) - m.r * 0.85;
        if (d * scale < o.radius * (m.soft ? 0.4 : 0.8)) { rocks.remove(o); continue; }
        if (m.screen && o.big) {
          const sx = info.x - this.center[0], sz = info.z - this.center[1], sl = Math.hypot(sx, sz) || 1;
          const rx = o.x - info.x, rz = o.z - info.z, back = (rx * sx + rz * sz) / sl, side = Math.abs(rx * sz - rz * sx) / sl;
          if (back > -1 && back < 45 && side < m.screen * scale + o.radius) rocks.remove(o);
        }
      }
    }

    _free(x, z, r, avoid) {
      if (Math.hypot(x - this.center[0], z - this.center[1]) < this.stage + r) return false;
      for (const [ax, az, ar] of [...(this.o.avoid || []), ...avoid]) if (Math.hypot(x - ax, z - az) < ar + r) return false;
      for (const o of this.placed) if (o.kind !== 'paving' && Math.hypot(x - o.x, z - o.z) < r + o.radius * 0.85) return false;
      const rocks = this.kit.world.rocks;
      if (rocks) for (const o of rocks.placed) if (o.big && Math.hypot(x - o.x, z - o.z) < r + o.radius * 0.85) return false;
      return true;
    }
    scatter(s = {}) {
      const { kind = 'crate', count = 5, ring = [this.stage + 1, this.stage + 9], arc, avoid = [], keep: clearRadius, face, each, ...rest } = s;
      const R = this.R, out = [], keep = clearRadius ?? { barn: 5, container: 3.4, tank: 2.4, platform: 4, hull: 3.5, wall: 3.2, arch: 2.6, fence: 5, pipe: 4.5 }[kind] ?? 0.9;
      for (let tries = 0; out.length < count && tries < count * 20 + 20; tries++) {
        const a = arc ? arc[0] + R() * (arc[1] - arc[0]) : R() * Math.PI * 2;
        const rr = Math.sqrt(ring[0] * ring[0] + R() * (ring[1] * ring[1] - ring[0] * ring[0]));
        const x = this.center[0] + Math.sin(a) * rr, z = this.center[1] + Math.cos(a) * rr;
        if (!this._free(x, z, keep, avoid)) continue;
        const yaw = face ? a + Math.PI + (R() - 0.5) * 0.5 : s.yaw ?? R() * Math.PI * 2;
        out.push(this.add(kind, { ...rest, count: each, pos: [x, z], yaw }));
      }
      return out;
    }

    layout(name) {
      const k = (this.stage + 2) / 7, c = this.center;
      const put = (kind, x, z, o = {}) => this.add(kind, { ...o, pos: [c[0] + x * k, c[1] + z * k] });
      if (name === 'ruins') {
        put('paving', 0, -1, { size: [15 * k, 13 * k], missing: 0.09 });
        put('arch', 0, -9.5, { span: 3.4, spring: 2.4 });
        put('wall', -6.4, -9.2, { length: 7, height: 3.1, windows: 1, ruin: 0.5, yaw: 0.08 });
        put('wall', 6.6, -9.0, { length: 7.5, height: 2.7, ruin: 0.75, yaw: -0.12 });
        put('wall', -10.4, -3.6, { length: 7, height: 2.4, ruin: 0.7, yaw: Math.PI / 2 - 0.1 });
        put('wall', 10.6, -2.4, { length: 5, height: 1.7, ruin: 0.65, yaw: -Math.PI / 2 + 0.16 });
        const cols = [[-7.3, -4.6, 0], [-7.4, -0.8, 0.45], [-7.2, 3.0, 0.78], [7.3, -4.8, 0.3], [7.5, -0.9, 0], [7.2, 3.1, 0.6]];
        cols.forEach(([x, z, broken], i) => put('column', x, z, { broken, variant: i % 3 }));
        put('rubble', -5.6, -6.6, { count: 30, radius: 2.2 });
        put('rubble', 8.8, 1.2, { count: 22, radius: 1.8 });
        put('arch', 13, -9, { span: 2.4, spring: 1.9, broken: 0.55, yaw: -0.9 });
      } else if (name === 'yard') {
        put('container', -8.2, -9.8, { color: 'red', yaw: 0.12, stack: 2 });
        put('container', -0.9, -12.2, { color: 'blue', yaw: -0.04 });
        put('container', 9.6, -8.4, { color: 'green', yaw: -0.95, open: true });
        put('tank', -12.4, -2.6, { type: 'horizontal', yaw: Math.PI / 2 - 0.15 });
        put('tank', 13.2, -1.5, { type: 'vertical', yaw: -1.2 });
        put('barrier', -7.4, 1.4, { count: 3, yaw: 1.32 });
        put('barrier', 7.6, 0.8, { count: 3, yaw: -1.4, style: 'white' });
        put('barrier', 2.6, -7.4, { count: 2, yaw: 0.14 });
        put('barrel', -5.4, -6.0, { count: 6 });
        put('barrel', 6.9, -4.6, { count: 3, color: 'red' });
        put('barrel', -8.2, 4.8, { count: 2 });
        put('crate', -3.0, -7.3, { stack: 3, yaw: 0.35 });
        put('crate', 6.0, 4.3, { stack: 2, yaw: -0.5, variant: 1 });
        put('pipe', -2.0, -9.0, { length: 8, yaw: 0.05 });
        put('fence', 0, -16.5, { type: 'wire', length: 30, height: 1.6 });
      } else if (name === 'farm') {
        put('barn', -7.6, -11, { yaw: 0.45 });
        put('fence', 0, 0, { path: [[-13 * k, 7 * k], [-10.5 * k, -3 * k], [-7.4 * k, -5.4 * k]] });
        put('fence', 0, 0, { path: [[-2 * k, -9.4 * k], [6 * k, -9.8 * k], [11.4 * k, -5 * k], [12 * k, 5 * k]] });
        put('fence', 0, -15.5, { type: 'wire', length: 34 });
        put('barrel', -2.9, -8.0, { type: 'wood', count: 4 });
        put('crate', -8.6, -5.4, { stack: 3, yaw: 0.2, variant: 0 });
        put('barrel', -7.2, -5.0, { type: 'wood', count: 2 });
        put('crate', 8.2, -4.4, { stack: 2, yaw: 0.7, variant: 2 });
        put('tank', 11.4, -11, { type: 'vertical', color: 'grey' });
      } else if (name === 'outpost') {
        put('platform', 0, -10.5, { size: [8, 4.5], height: 0.7 });
        put('pylon', -7.4, -7.6, { height: 8.5, yaw: 0.3 });
        put('pylon', 7.8, -8.0, { height: 7, yaw: -0.4 });
        put('pylon', -12, 1.5, { height: 6, yaw: 0.7 });
        put('hull', 11.5, -1.5, { yaw: -1.1, length: 5.5, radius: 2.8 });
        put('hull', -11, -10, { yaw: 0.8, length: 4, radius: 2.2, arc: 1.6 });
        put('platform', -7.6, 0.6, { size: [3, 3], height: 0.34, yaw: 0.2 });
        put('crate', -7.2, 0.2, { variant: 1, yaw: 0.6, sink: -0.33 });
        put('barrel', 6.6, -4.9, { count: 3, color: 'grey' });
        put('crate', 3.0, -10.4, { variant: 1, stack: 2, sink: -0.69 });
        put('pipe', 3.5, -13.8, { length: 11, color: 'grey', height: 0.6, yaw: -0.05 });
        put('barrier', 8.4, 3.6, { count: 2, yaw: -1.25, style: 'plain' });
      } else throw new Error(`props: unknown layout "${name}" (have: ruins, yard, farm, outpost)`);
    }

    clear() {
      this.kit.clear('prop');
      this.placed.length = 0;
    }
    get triangles() {
      let n = 0;
      for (const b of this.kit.batches.values()) if (b.type === 'prop') n += b.triangles;
      return n;
    }
    drawShadow(world) { this.kit.drawShadow(world, 'prop'); }
    draw(world, f) { this.kit.draw(world, f, 'prop'); }
  }

  const LAYOUT_KINDS = {
    ruins: ['paving', 'arch', 'wall', 'column', 'rubble'], yard: ['container', 'tank', 'barrier', 'barrel', 'crate', 'pipe', 'fence'],
    farm: ['barn', 'fence', 'barrel', 'crate', 'tank'], outpost: ['platform', 'pylon', 'hull', 'crate', 'barrel', 'pipe', 'barrier'],
  };
  const propMaterials = (o) => {
    const opts = o === true ? {} : o;
    const kinds = new Set([...(opts.kinds || []), ...(LAYOUT_KINDS[opts.layout] || []), ...[...(opts.place || []), ...(opts.scatter || [])].map((p) => p.kind || 'crate')]);
    const set = new Set();
    for (const k of kinds.size ? kinds : Object.keys(MODELS)) for (const m of NEEDS[k] || []) set.add(m);
    if (opts.cover) set.add(opts.cover);
    for (const p of [...(opts.place || []), ...(opts.scatter || [])]) if (p.cover) set.add(p.cover);
    return [...set, ...(opts.materials || [])];
  };

  FX.rockGeometry = (kind = 'scree', variant = 0, lod = 0) => {
    const g = rockGeo(kind, variant % (VARIANTS[kind] || 1), lod);
    return { positions: g.pos, normals: g.nor, indices: g.idx, data: g.data, min: g.min, max: g.max, radius: g.radius };
  };

  const rockMaterials = (o) => {
    const opts = o === true ? {} : o;
    const set = new Set([(STYLES[opts.style || 'granite'] || STYLES.granite).material, opts.cover]);
    if (opts.layout === 'basalt' || opts.scatter === 'basalt') set.add(STYLES.basalt.material);
    for (const p of [...(opts.place || []), ...(Array.isArray(opts.scatter) ? opts.scatter : [])]) {
      if (p.style) set.add((STYLES[p.style] || STYLES.granite).material);
      if (p.cover) set.add(p.cover);
    }
    return [...set, ...(opts.materials || [])].filter(Boolean);
  };
  class Clutter {
    constructor(kit, o) {
      this.kit = kit;
      this.o = o;
      this.laid = false;
      this.shade = null;
      kit.marker = this;
      this.stone = o.stone ? kit.world._meanAlbedo(o.stone) : null;
      if (this.stone) kit.stone = this.stone;
    }
    lay() {
      if (this.laid) return;
      this.laid = true;
      const world = this.kit.world, o = this.o, G = world.G;
      if (!world.terrain) return;
      const seed = o.seed ?? 17, R = FX.rng(seed * 131 + 7), N = makeNoise(seed + 5);
      const [cx, cz] = o.center || [world.shadowCenter[0], world.shadowCenter[2]];
      const radius = o.radius ?? 14, [s0, s1] = o.size || [0.011, 0.075];
      const count = Math.round((o.count ?? 5000) * world.ctx.pick({ low: 0.35, medium: 0.65, high: 1, ultra: 1.2 }));
      const blocks = [...(o.avoid || [])];
      for (const r of world.rocks?.placed || []) if (r.scale > 0.14) blocks.push([r.x, r.z, r.radius]);
      for (const p of world.props?.placed || []) blocks.push([p.x, p.z, p.radius * 0.8]);
      const water = typeof world.water?.level === 'number' ? world.water.level : -1e9;
      const meshes = [0, 1, 2, 3, 4].map(chipMesh);
      const batches = meshes.map((m, v) => this.kit.batch(`clutter/${v}`, 'clutter', () => new Batch(G, [[m.pos, 3], [m.nor, 3], [m.occ, 2]], m.idx, [4, 4, 4])));
      this.shade = new Batch(G, [[new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2]], new Uint32Array([0, 1, 2, 0, 2, 3]), [4, 4, 4]);
      const anywhere = () => { const a = R() * Math.PI * 2, d = radius * Math.sqrt(R()); return [cx + Math.cos(a) * d, cz + Math.sin(a) * d]; };
      let n = 0;
      const lie = (x, z, size) => {
        if (blocks.some(([bx, bz, br]) => (x - bx) ** 2 + (z - bz) ** 2 < (br + size * 0.5) ** 2)) return;
        if (world.heightAt(x, z) < water + 0.012) return;
        const v = (R() * meshes.length) | 0;
        const q = qMul(qAxis(0, 1, 0, R() * 6.283), qMul(qAxis(1, 0, 0, (R() - 0.5) * 0.6), qAxis(0, 0, 1, (R() - 0.5) * 0.6)));
        const value = 0.7 + 0.45 * R(), warm = R() - 0.5;
        const inst = [x, z, size, size * meshes[v].half * (0.1 + R() * 0.55),
          q[0], q[1], q[2], q[3], Math.min(1.15, value * (1 + 0.14 * warm)), Math.min(1.15, value), Math.min(1.15, value * (1 - 0.16 * warm)), this.stone && R() < (o.stoneShare ?? 0.45) ? 1 : 0];
        batches[v].push(inst);
        this.shade.push(inst);
        n++;
      };
      for (let tries = 0; n < count && tries < count * 6; tries++) {
        const a = R() * Math.PI * 2, d = radius * Math.sqrt(R());
        const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        const clump = sstep(-0.16, 0.34, N.noise(x * 0.55, z * 0.55, 0.3) + 0.55 * N.noise(x * 1.9, z * 1.9, 4.1));
        let keep = (0.12 + 0.88 * clump) * (1 - sstep(0.7, 1, d / radius));
        if (o.mask) keep *= o.mask(x, z);
        if (R() >= keep) continue;
        const size = Math.min(s1, s0 * Math.pow(1 - R() * 0.995, -0.62));
        lie(x, z, size);
        if (size > s0 * 2.4) for (let k = 1 + ((R() * 4) | 0); k > 0; k--) lie(x + (R() - 0.5) * size * 4, z + (R() - 0.5) * size * 4, s0 * (0.85 + 0.8 * R()));
      }
      this.kit.dirty = true;
    }
    drawShadow() { this.lay(); }
    mark(world, f) {
      this.lay();
      const G = this.kit.G, L = world.look;
      if (!this.shade || !this.shade.list.length || !world.terrain) return;
      if (!this.shadeProg) {
        const g = this.kit.groundParts();
        this.shadeProg = G.program(world.defines + SHADE_FS, { vs: world.defines + shadeVS(g.displace), name: 'clutter/shade' });
      }
      const sun = luma3(L.sun) * Math.max(L.sunDir[1], 0) * 0.32, sky = luma3(L.ambSky);
      G.bind(f.hdr);
      G.setState({ blend: 'mul' });
      this.shade.draw(this.shadeProg, { ...f.camera.uniforms(f.width, f.height), ...this.kit.ground(), ...world.terrain._uniforms(), uTime: f.time, uSceneDepth: f.depth,
        uKPixel: 1 / f.camera.pixelScale, uKEye: f.camera.eye, uKSunDir: L.sunDir, uKSun: Math.min(0.6, sun / Math.max(sun + sky, 1e-4)) });
      G.setState({});
    }
    draw(world, f) {
      this.lay();
      this.kit.draw(world, f, 'clutter');
    }
  }
  const luma3 = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

  FX.worldItem('rocks', { order: 1, materials: rockMaterials, create: (world, o) => new RockSet(kitOf(world, 'rock'), o === true ? {} : o) });
  FX.worldItem('props', { order: 2, materials: propMaterials, create: (world, o) => new PropSet(kitOf(world, 'prop'), o === true ? {} : o) });
  FX.worldItem('clutter', { order: 2.2, materials: (o) => (o && o.stone ? [o.stone] : []), create: (world, o) => new Clutter(kitOf(world, 'clutter'), o === true ? {} : o) });
})();
