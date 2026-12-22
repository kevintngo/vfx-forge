(() => {
  'use strict';
  const FX = window.FX;

  const RG = 6360, RT = 6460;
  const HR = 8, HM = 1.2;
  const MIE = 3.996e-3;
  const ANG = 1.1;
  const ROWS = 12, TERMS = 4, AZ = 13, POW = 2.5;
  const NM = [410, 440, 470, 500, 530, 560, 590, 620, 650, 680], N = NM.length;
  const SUNLIGHT = [1.7305, 1.912, 2.0221, 1.9169, 1.8931, 1.8341, 1.7816, 1.6819, 1.5214, 1.474];
  const OZONE = [0.0276, 0.1582, 0.4924, 1.48, 2.755, 4.266, 4.701, 3.74, 2.238, 1.209];
  const EYE = [[0.04351, 0.00121, 0.2074], [0.34828, 0.023, 1.74706], [0.19536, 0.09098, 1.28764], [0.0049, 0.323, 0.272], [0.1655, 0.862, 0.04216],
    [0.5945, 0.995, 0.0039], [1.0263, 0.757, 0.0011], [0.85445, 0.381, 0.00019], [0.2835, 0.107, 0], [0.04677, 0.017, 0]];
  const RAY = NM.map((l) => 1.24062e-3 / (l / 1000) ** 4);
  const OZ = OZONE.map((x) => x * 5.374e-1 * 1e-3);

  const luma = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
  const zeros = () => new Float64Array(N);
  const toRgb = (L) => {
    let X = 0, Y = 0, Z = 0;
    for (let i = 0; i < N; i++) { const e = L[i] * SUNLIGHT[i]; X += e * EYE[i][0]; Y += e * EYE[i][1]; Z += e * EYE[i][2]; }
    return [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z];
  };

  class Air {
    constructor(o) {
      this.o = o;
      this.mie = NM.map((l) => MIE * o.haze * (550 / l) ** (ANG * (1 - o.dust) + 0.1 * o.dust));
      this.keep = NM.map((l) => Math.min(0.99, Math.max(0.35, 0.9 + o.dust * ((l - 550) / 550) * 0.55)));
      this.table();
      this.solveMultiple();
      const clean = NM.map((_, i) => Math.exp(-(RAY[i] * HR + (MIE * (550 / NM[i]) ** ANG / 0.9) * HM + OZ[i] * 15) / Math.SQRT1_2));
      const w = toRgb(clean), l = luma(w);
      this.white = w.map((v) => l / v);
      this.unit = 1 / l;
    }
    rgb(L) {
      const c = toRgb(L).map((v, k) => v * this.white[k] * this.unit), l = Math.max(luma(c), 1e-9), low = Math.min(...c), least = 0.015 * l;
      if (low >= least) return c;
      const k = (l - least) / (l - low);
      return c.map((v) => l + (v - l) * k);
    }
    dens(h) {
      return [Math.exp(-Math.max(h, 0) / HR), Math.exp(-Math.max(h, 0) / HM), Math.max(0, 1 - Math.abs(h - 25) / 15)];
    }
    ext(d, i) {
      return RAY[i] * d[0] + (this.mie[i] / this.keep[i]) * d[1] + OZ[i] * this.o.ozone * d[2];
    }
    column(r, mu, steps = 30) {
      const b = r * mu, len = -b + Math.sqrt(Math.max(b * b - r * r + RT * RT, 0)), out = [0, 0, 0];
      let last = 0;
      for (let i = 0; i < steps; i++) {
        const t1 = len * ((i + 1) / steps) ** 2, dt = t1 - last, t = last + dt * 0.5;
        const d = this.dens(Math.sqrt(r * r + t * t + 2 * r * t * mu) - RG);
        for (let c = 0; c < 3; c++) out[c] += d[c] * dt;
        last = t1;
      }
      return out;
    }
    table() {
      const NH = 28, NM_ = 48, T = [];
      for (let j = 0; j < NH; j++) {
        const r = RG + 100 * (j / (NH - 1)) ** 2 + 1e-3, hor = -Math.sqrt(Math.max(1 - (RG / r) ** 2, 0)), row = [];
        for (let i = 0; i < NM_; i++) row.push(this.column(r, hor + (1 - hor) * (i / (NM_ - 1)) ** 2.4 + 1e-5));
        T.push(row);
      }
      this.cols = { NH, NM: NM_, T };
    }
    sunAt(r, mu, out = zeros()) {
      const hor = -Math.sqrt(Math.max(1 - (RG / r) ** 2, 0)), seen = FX.smoothstep(-0.0047, 0.0047, mu - hor);
      if (seen <= 0) return out.fill(0);
      const { NH, NM: M, T } = this.cols;
      const y = Math.sqrt(Math.min(Math.max(r - RG, 0), 100) / 100) * (NH - 1), x = (Math.max(mu - hor, 0) / (1 - hor)) ** (1 / 2.4) * (M - 1);
      const j = Math.min(NH - 2, Math.floor(y)), i = Math.min(M - 2, Math.floor(x)), fy = y - j, fx = x - i;
      const mix = (c) => (T[j][i][c] * (1 - fx) + T[j][i + 1][c] * fx) * (1 - fy) + (T[j + 1][i][c] * (1 - fx) + T[j + 1][i + 1][c] * fx) * fy;
      const a = mix(0), b = mix(1), o = mix(2) * this.o.ozone;
      for (let k = 0; k < N; k++) out[k] = seen * Math.exp(-(RAY[k] * a + (this.mie[k] / this.keep[k]) * b + OZ[k] * o));
      return out;
    }
    solveMultiple() {
      const NH = 9, NS = 12, table = [], sun = zeros(), S = 24;
      const dirs = [];
      for (let i = 0; i < S; i++) {
        const y = 1 - (2 * (i + 0.5)) / S, a = i * 2.399963, s = Math.sqrt(1 - y * y);
        dirs.push([s * Math.cos(a), y, s * Math.sin(a)]);
      }
      for (let ih = 0; ih < NH; ih++) {
        const h = 0.02 + 60 * (ih / (NH - 1)) ** 2, r = RG + h, row = [];
        for (let is = 0; is < NS; is++) {
          const mus = this.muAt(is / (NS - 1)), sx = Math.sqrt(1 - mus * mus), L = zeros(), F = zeros(), T = zeros();
          for (const d of dirs) {
            const b = r * d[1], disc = b * b - r * r + RG * RG, hit = d[1] < 0 && disc >= 0;
            const len = hit ? -b - Math.sqrt(disc) : -b + Math.sqrt(Math.max(b * b - r * r + RT * RT, 0)), steps = 14;
            T.fill(1);
            let last = 0;
            for (let i = 0; i < steps; i++) {
              const t1 = len * ((i + 1) / steps) ** 1.6, dt = t1 - last, t = last + dt * 0.5;
              last = t1;
              const px = d[0] * t, py = r + d[1] * t, pz = d[2] * t, rp = Math.hypot(px, py, pz), q = this.dens(rp - RG);
              this.sunAt(rp, (px * sx + py * mus) / rp, sun);
              for (let c = 0; c < N; c++) {
                const e = this.ext(q, c), sc = RAY[c] * q[0] + this.mie[c] * q[1], step = Math.exp(-e * dt), run = (1 - step) / Math.max(e, 1e-9);
                L[c] += (T[c] * sc * run * sun[c]) / (4 * Math.PI);
                F[c] += T[c] * sc * run;
                T[c] *= step;
              }
            }
            if (hit) {
              const px = d[0] * len, py = r + d[1] * len, nl = Math.max((px * sx + py * mus) / RG, 0);
              this.sunAt(RG + 0.001, nl, sun);
              for (let c = 0; c < N; c++) L[c] += (T[c] * sun[c] * nl * this.o.albedo * (0.8 + 0.4 * (c / (N - 1)))) / Math.PI;
            }
          }
          row.push(L.map((v, c) => v / S / (1 - Math.min(F[c] / S, 0.96))));
        }
        table.push(row);
      }
      this.ms = { NH, NS, table };
    }
    muAt(u) { const s = u * 2 - 0.62; return Math.sin(Math.sign(s) * Math.abs(s) ** 1.7 * (s < 0 ? 0.72 : 0.91)); }
    uOf(mu) { const e = Math.asin(Math.max(-1, Math.min(1, mu))); return Math.max(0, Math.min(1, (Math.sign(e) * (Math.abs(e) / (e < 0 ? 0.72 : 0.91)) ** (1 / 1.7) + 0.62) / 2)); }
    multiple(h, mu, out) {
      const { NH, NS, table } = this.ms;
      const y = Math.sqrt(Math.max(Math.min(h, 60) - 0.02, 0) / 60) * (NH - 1), x = this.uOf(mu) * (NS - 1);
      const j = Math.min(NH - 2, Math.floor(y)), i = Math.min(NS - 2, Math.floor(x)), fy = y - j, fx = x - i;
      const a = table[j][i], b = table[j][i + 1], c = table[j + 1][i], d = table[j + 1][i + 1];
      for (let k = 0; k < N; k++) out[k] = (a[k] * (1 - fx) + b[k] * fx) * (1 - fy) + (c[k] * (1 - fx) + d[k] * fx) * fy;
      return out;
    }
    look(el, az, sunEl, steps = 48) {
      const r = RG + this.o.altitude, y = Math.sin(el), c0 = Math.cos(el), dx = c0 * Math.cos(az), dz = c0 * Math.sin(az);
      const mus = Math.sin(sunEl), sx = Math.cos(sunEl), mu = dx * sx + y * mus;
      const b = r * y, disc = b * b - r * r + RG * RG, hit = y < 0 && disc >= 0;
      const len = hit ? -b - Math.sqrt(disc) : -b + Math.sqrt(Math.max(b * b - r * r + RT * RT, 0));
      const ray = (3 / (16 * Math.PI)) * (1 + mu * mu);
      const T = zeros().fill(1), A = zeros(), B = zeros(), sun = zeros(), many = zeros();
      let last = 0;
      for (let i = 0; i < steps; i++) {
        const t1 = len * ((i + 1) / steps) ** 1.7, dt = t1 - last, t = last + dt * 0.5;
        last = t1;
        const px = dx * t, py = r + y * t, pz = dz * t, rp = Math.hypot(px, py, pz), h = rp - RG;
        const q = this.dens(h), ms = (px * sx + py * mus) / rp;
        this.sunAt(rp, ms, sun); this.multiple(h, ms, many);
        for (let c = 0; c < N; c++) {
          const e = this.ext(q, c), sr = RAY[c] * q[0], sm = this.mie[c] * q[1], step = Math.exp(-e * dt);
          const run = (T[c] * (1 - step)) / Math.max(e, 1e-9);
          A[c] += run * (sr * ray * sun[c] + (sr + sm) * many[c]);
          B[c] += run * sm * sun[c];
          T[c] *= step;
        }
      }
      return [this.rgb(A), this.rgb(B)];
    }
    left(h, sunEl) { return this.rgb(this.sunAt(RG + h, Math.sin(sunEl))); }
  }

  const hg = (mu, g) => (1 - g * g) / (4 * Math.PI * (1 + g * g - 2 * g * mu) ** 1.5);
  const phase = (mu) => 0.62 * hg(mu, 0.58) + 0.38 * hg(mu, 0.86);

  const cache = new Map();
  FX.solveAir = (look) => {
    const a = look.air, o = { haze: a.haze ?? 1, dust: a.dust ?? 0, ozone: a.ozone ?? 1, altitude: a.altitude ?? 0.3, albedo: a.albedo ?? 0.2 };
    const sunDir = FX.v3.norm(look.sunDir);
    const sunEl = a.elevation !== undefined && a.elevation !== null ? (a.elevation * Math.PI) / 180 : Math.asin(sunDir[1]);
    const key = JSON.stringify([o, +sunEl.toFixed(4)]);
    let s = cache.get(key);
    if (!s) {
      const air = new Air(o);
      const rows = [];
      for (let i = 0; i < ROWS; i++) {
        const y = (i / (ROWS - 1)) ** POW, el = Math.asin(Math.min(1, Math.max(y, 1e-4)));
        const ring = [];
        for (let k = 0; k < AZ; k++) ring.push(i === ROWS - 1 && k ? ring[0] : air.look(el, (Math.PI * k) / (AZ - 1), sunEl));
        rows.push(ring);
      }
      s = { rows, sun: air.left(o.altitude, sunEl), high: air.left(2.5, sunEl), air };
      cache.set(key, s);
    }
    const left = Math.max(luma(s.sun), 0.02), sunGain = luma(look.sun) / left, gain = (a.gain ?? 1) * sunGain * Math.PI;
    const tint = a.tint || [1, 1, 1], sat = a.saturation ?? 1;
    const warm = a.warm ?? 0, AMBER = [1.2, 0.9, 0.78];
    const dye = (c, y) => { const w = warm * (1 - FX.smoothstep(0.02, 0.42, y)), g = c.map((v, k) => v * gain * tint[k] * (1 + (AMBER[k] - 1) * w)), l = luma(g); return g.map((v) => Math.max(l + (v - l) * sat, 1e-6)); };
    const A = new Float32Array(ROWS * TERMS * 3), B = new Float32Array(ROWS * TERMS * 3);
    for (let i = 0; i < ROWS; i++) {
      for (const [part, out] of [[0, A], [1, B]]) {
        const ring = s.rows[i].map((v) => dye(v[part], (i / (ROWS - 1)) ** POW).map(Math.log));
        for (let n = 0; n < TERMS; n++) for (let c = 0; c < 3; c++) {
          let sum = 0;
          for (let k = 0; k < AZ; k++) sum += (k === 0 || k === AZ - 1 ? 0.5 : 1) * ring[k][c] * Math.cos((Math.PI * k * n) / (AZ - 1));
          out[(i * TERMS + n) * 3 + c] = (sum * (n ? 2 : 1)) / (AZ - 1);
        }
      }
    }
    const flat = FX.v3.norm([sunDir[0], 0, sunDir[2]]);
    const at = (d, noHaze) => {
      const y = Math.max(d[1], 0), x = y ** (1 / POW) * (ROWS - 1), i = Math.min(ROWS - 2, Math.floor(x)), f = x - i;
      const w = [-0.5 * f + f * f - 0.5 * f ** 3, 1 - 2.5 * f * f + 1.5 * f ** 3, 0.5 * f + 2 * f * f - 1.5 * f ** 3, -0.5 * f * f + 0.5 * f ** 3];
      const l = Math.max(Math.hypot(d[0], d[2]), 1e-4), ca = (d[0] * flat[0] + d[2] * flat[2]) / l;
      const k = [1, ca, 2 * ca * ca - 1, ca * (4 * ca * ca - 3)], p = noHaze ? 0 : phase(Math.min(1, FX.v3.dot(d, sunDir)));
      return [0, 1, 2].map((c) => {
        let u = 0, v = 0;
        for (let j = 0; j < 4; j++) {
          const r = Math.max(0, Math.min(ROWS - 1, i - 1 + j)) * TERMS;
          for (let n = 0; n < TERMS; n++) { u += w[j] * k[n] * A[(r + n) * 3 + c]; v += w[j] * k[n] * B[(r + n) * 3 + c]; }
        }
        return Math.exp(u) + Math.exp(v) * p;
      });
    };
    const mean = (lo, hi) => {
      const sum = [0, 0, 0];
      let n = 0;
      for (let i = 0; i < 9; i++) for (let k = 0; k < 16; k++) {
        const y = lo + ((hi - lo) * (i + 0.5)) / 9, az = (2 * Math.PI * (k + 0.5)) / 16, c = Math.sqrt(1 - y * y);
        const v = at([c * Math.sin(az), y, c * Math.cos(az)]);
        for (let q = 0; q < 3; q++) sum[q] += v[q];
        n++;
      }
      return sum.map((v) => v / n);
    };
    const own = FX.smoothstep(0.07, 0.17, sunEl), high = s.high.map((v, k) => {
      const solved = v * sunGain, given = (look.sun[k] * v) / Math.max(s.sun[k], 0.05);
      return (solved + (given - solved) * own) * (a.gain ?? 1) * tint[k];
    });
    return { A, B, gain, sun: s.sun.map((v) => v * sunGain), high, sky: mean(0, 1), low: mean(0, 0.2), top: at([0, 1, 0]), at, solver: s.air, sunEl };
  };
  FX.airTable = { ROWS, TERMS, POW };

  FX.glsl.air = `
uniform vec3 uWAirA[${ROWS * TERMS}];
uniform vec3 uWAirB[${ROWS * TERMS}];
uniform vec4 uWAir;
float _airHg(float mu, float g){ return (1.0 - g * g) / (12.56637 * pow(1.0 + g * g - 2.0 * g * mu, 1.5)); }
vec3 _airSky(vec3 rd, vec3 sun){
  float s = pow(max(rd.y, 0.0), ${(1 / POW).toFixed(4)}) * ${(ROWS - 1).toFixed(1)};
  int i = int(min(s, ${(ROWS - 1.001).toFixed(3)})); float f = s - float(i), f2 = f * f, f3 = f2 * f;
  vec4 w = vec4(-0.5 * f + f2 - 0.5 * f3, 1.0 - 2.5 * f2 + 1.5 * f3, 0.5 * f + 2.0 * f2 - 1.5 * f3, -0.5 * f2 + 0.5 * f3);
  float ca = dot(rd.xz, sun.xz) / max(length(rd.xz) * length(sun.xz), 1e-4), c2 = ca * ca;
  vec4 k = vec4(1.0, ca, 2.0 * c2 - 1.0, ca * (4.0 * c2 - 3.0));
  vec3 a = vec3(0.0), b = vec3(0.0);
  for (int j = 0; j < 4; j++){
    int r = clamp(i - 1 + j, 0, ${ROWS - 1}) * ${TERMS};
    a += w[j] * (uWAirA[r] * k.x + uWAirA[r + 1] * k.y + uWAirA[r + 2] * k.z + uWAirA[r + 3] * k.w);
    b += w[j] * (uWAirB[r] * k.x + uWAirB[r + 1] * k.y + uWAirB[r + 2] * k.z + uWAirB[r + 3] * k.w);
  }
  float mu = min(dot(rd, sun), 1.0);
  return exp(a) + exp(b) * (0.62 * _airHg(mu, 0.58) + 0.38 * _airHg(mu, 0.86)) * uWAir.y;
}
`;
})();
