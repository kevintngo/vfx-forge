(() => {
  'use strict';
  const FX = window.FX;

  const QUALITY = {
    low: { maxH: 540, volumeScale: 0.75 },
    medium: { maxH: 720, volumeScale: 0.9 },
    high: { maxH: 900, volumeScale: 1.0 },
    ultra: { maxH: 1440, volumeScale: 1.34 },
  };

  const halton = (i, b) => {
    let f = 1, r = 0;
    while (i > 0) {
      f /= b;
      r += f * (i % b);
      i = Math.floor(i / b);
    }
    return r;
  };

  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  FX.sampleIndex = (s, n, step = 7) => {
    while (gcd(step, n) !== 1) step++;
    return (s * step) % n;
  };
  FX.discSample = (s, n, step) => {
    const k = FX.sampleIndex(s, n, step), r = Math.sqrt((k + 0.5) / n), a = k * 2.399963;
    return [r * Math.cos(a), r * Math.sin(a)];
  };
  FX.strata = [0, 0, 1];
  const LENS_SAMPLES = 24;

  const MOTION = {
    warp: (t) => {
      const jump = FX.smoothstep(5.45, 5.6, t) * (1 - FX.smoothstep(5.98, 6.3, t));
      const arrive = FX.smoothstep(7.95, 8.05, t) * (1 - FX.smoothstep(8.7, 8.85, t));
      return jump + arrive > 0 ? { samples: jump > 0 ? 48 : 32, shutter: 0.5 - 0.375 * jump - 0.25 * arrive } : null;
    },
    lightning: () => ({ samples: 32 }),
  };
  const MOTION_SAMPLES = 8;

  const lensSample = (lens, pose, t, s, n) => {
    const [x, y] = FX.discSample(s, n, 11);
    const fwd = FX.v3.norm(FX.v3.sub(pose.target, pose.eye));
    let focus = lens.focus ? lens.focus(t, pose) : FX.v3.len(FX.v3.sub(pose.target, pose.eye));
    if (Array.isArray(focus)) focus = FX.v3.dot(FX.v3.sub(focus, pose.eye), fwd);
    return { x: x * lens.radius, y: y * lens.radius, focus: Math.max(focus, 0.3) };
  };

  const wrapEnvironment = (glsl) => `
#include <common>
#include <camera>
${glsl}
out vec4 outColor;
void main(){
  vec3 rd = rayDir(gl_FragCoord.xy);
  float dist = -1.0;
  vec3 col = fxEnvironment(uCamPos, rd, dist);
  outColor = vec4(max(col, vec3(0.0)), 1.0);
  gl_FragDepth = dist > 0.0 ? depthOf(uCamPos + rd * dist) : 1.0;
}`;

  class Frame {
    constructor(G, post) {
      this.G = G;
      this.post = post;
      this.pool = { occlusion: null, air: null };
    }
    begin(o) {
      Object.assign(this, o);
      this.scene = this.post.scene;
      this.hdr = this.post.sceneColor;
      this.depth = this.post.depth;
      this.distort = this.post.distort;
      this._transparent = false;
      this.shared = { world: null, occluded: false };
    }
    opaqueDone() {
      if (this.shared.occluded) return;
      this.shared.occluded = true;
      const world = this.shared.world;
      if (this.ao && FX.Occlusion) {
        this.pool.occlusion = this.pool.occlusion || new FX.Occlusion(this.G);
        this.pool.occlusion.apply(this, this.ao, world);
      }
      if (world?.look.airLight > 0 && FX.AirLight) {
        this.pool.air = this.pool.air || new FX.AirLight(this.G);
        this.pool.air.apply(this, world);
      }
    }
    cameraUniforms(w = this.width, h = this.height) {
      return this.camera.uniforms(w, h);
    }
    environment(prog, uniforms = {}) {
      this.G.pass(prog, this.scene, { ...this.cameraUniforms(), uTime: this.time, uNoiseFrame: this.noiseFrame, uFxStrata: FX.strata, ...uniforms }, { depthTest: true, depthWrite: true, depthFunc: 'always' });
    }
    opaque(fn) {
      this.G.bind(this.scene);
      this.G.setState({ depthTest: true, depthWrite: true });
      fn(this.G.gl);
      this.G.setState({});
    }
    volume(vol) {
      if (this._transparent) throw new Error('draw volumes before particles/segments/overlays');
      this.opaqueDone();
      vol.draw(this);
    }
    transparent() {
      if (!this._transparent) {
        this.opaqueDone();
        this._transparent = true;
        if (!this.capture && this.taa > 0) this.hdr = this.post.resolveTemporal(this.camera, this.taa);
      }
      return this.hdr;
    }
    overlay(prog, uniforms = {}, blend = 'add') {
      const target = this.transparent();
      this.G.pass(prog, target, { ...this.cameraUniforms(), uSceneDepth: this.depth, uTime: this.time, uFxStrata: FX.strata, ...uniforms }, { blend });
    }
    distortion(prog, uniforms = {}) {
      this.opaqueDone();
      this.G.pass(prog, this.distort, { ...this.cameraUniforms(this.distort.w, this.distort.h), uSceneDepth: this.depth, uTime: this.time, uFxStrata: FX.strata, ...uniforms }, { blend: 'add' });
    }
  }

  class Runner {
    constructor(G, post, def, quality, { capture = false } = {}) {
      this.G = G;
      this.post = post;
      this.def = def;
      this.quality = QUALITY[quality] ? quality : 'high';
      this.camera = new FX.Camera();
      this.frame = new Frame(G, post);
      this.orbit = null;
      const q = this.quality;
      const ctx = {
        G, quality: q, capture,
        pick: (map) => map[q] ?? map.high ?? map.medium ?? map.low,
        fluid: (o) => new FX.Fluid(G, o),
        volume: (fluid, o) => new FX.VolumeRenderer(G, fluid, o),
        particles: (o) => new FX.Particles(G, o),
        segments: (max) => new FX.Segments(G, max),
        mesh: (geo, inst) => new FX.Mesh(G, geo, inst),
        environment: (glsl, name = def.id + '/environment') => G.program(wrapEnvironment(glsl), { name }),
        program: (fs, o) => G.program(fs, o),
        noise: FX.bakeNoise(G),
        materials: (names, o = {}) => new FX.Materials(G, names, { size: q === 'low' ? 512 : 1024, ...o }),
        shadowMap: (o = {}) => new FX.SunShadow(G, { size: q === 'low' ? 1024 : q === 'ultra' ? 3072 : 2048, ...o }),
        world: (o = {}) => new FX.World(ctx, o),
        loop: def.duration || 8,
      };
      this.ctx = ctx;
      this.inst = def.create(ctx);
      if (this.inst.camera) ctx.cameraAt = (t) => this.inst.camera(t);
      this.dt = 1 / (def.simRate || 60);
      this.duration = def.duration || 8;
      this.preroll = def.preroll || 0;
      this.frameNo = 0;
      this.reset();
    }

    reset() {
      this.inst.reset?.();
      this.steps = 0;
      this.time = -this.preroll;
      this.post.hasHistory = false;
      this.camera.prevViewProj = null;
      const pre = Math.round(this.preroll / this.dt);
      for (let i = 0; i < pre; i++) this.step();
    }

    step() {
      this.inst.step?.(this.time, this.dt);
      this.steps++;
      this.time = this.steps * this.dt - this.preroll;
    }

    advanceTo(t) {
      if (t < this.time - this.dt * 0.5) this.reset();
      let guard = 0;
      while (this.time < t - this.dt * 0.5) {
        this.step();
        if (++guard % 8 === 0) this.G.finish();
      }
    }

    pose(t) {
      let pose = this.inst.camera ? this.inst.camera(t) : { eye: [0, 1.5, 5], target: [0, 1, 0], fov: 40 };
      if (this.orbit) pose = this.orbit.apply(pose, (x, z, authored) => this.floorAt(x, z, authored));
      return pose;
    }

    floorAt(x, z, pose) {
      let floor = pose.floor ?? this.inst.groundAt?.(x, z);
      if (floor === undefined || floor === null) {
        const world = this.frame.shared?.world;
        floor = world?.terrain ? Math.min(pose.eye[1] - 0.08, world.heightAt(x, z) + 0.2) : 0;
      }
      return floor > 0 ? floor : 0;
    }

    render({ width, height, capture = false, samples = 1, fps = 60, shutter }) {
      const post = this.post, cam = this.camera;
      post.resize(width, height);
      const t = this.time;
      const q = QUALITY[this.quality];
      const asked = capture ? Math.max(1, Math.round(samples)) : 1;
      const motion = asked > 1 ? (this.inst.motion ? this.inst.motion(t, width) : MOTION[this.def.id]?.(t)) : null;
      const n = asked >= MOTION_SAMPLES && shutter !== 0 ? Math.max(asked, Math.round(motion?.samples ?? 0)) : asked;
      const taa = this.def.taa ?? 0.85;
      const open = n > 1 ? (shutter ?? (motion?.shutter ?? 0.5) / fps) : 0;
      const videoFrame = Math.round(t * fps);
      const lens = asked >= LENS_SAMPLES && !this.orbit ? this.def.lens : null;
      this.lastSamples = n;
      for (let s = 0; s < n; s++) {
        const ts = t + ((s + 0.5) / n) * open;
        const pose = this.pose(ts);
        cam.set(pose);
        const k = capture ? FX.sampleIndex(s, n, 7) + 1 : (this.frameNo % 8) + 1;
        const jitter = capture && n === 1 ? [0, 0] : !capture && !(taa > 0) ? [0, 0] : [halton(k, 2) - 0.5, halton(k, 3) - 0.5];
        cam.update(width, height, jitter, lens ? lensSample(lens, pose, ts, s, n) : null);
        FX.strata = n > 1 ? [((videoFrame % 64) + 64) % 64, k - 1, n] : [0, 0, 1];
        post.beginFrame();
        const slice = this.def.shutterSlice ? open / n : 0;
        this.frame.begin({ camera: cam, width, height, time: ts, frameTime: t, videoFrame, dt: this.dt, capture, sample: s, samples: n, noiseFrame: capture ? s : this.frameNo % 64, volumeScale: q.volumeScale, taa, ao: this.def.ao || null, shutterOpen: open, slice });
        this.inst.render(this.frame, ts);
        const out = this.frame.transparent();
        if (capture) {
          post.accumulate(out.colors[0], 1 / n, s === 0);
          if (s % 4 === 3) this.G.finish();
        }
      }
      FX.strata = [0, 0, 1];
      cam.prevViewProj = cam.viewProj;
      this.frameNo++;
      const look = this.inst.look ? this.inst.look(t) : {};
      post.present(capture ? post.accum.colors[0] : this.frame.hdr.colors[0], look);
    }
  }

  const errors = (window.FXErrors = window.FXErrors || []);
  const report = (msg) => {
    errors.push(String(msg));
    const el = document.getElementById('error');
    if (el) {
      el.style.display = 'block';
      el.textContent = String(msg).slice(0, 4000);
    }
  };
  window.addEventListener('error', (e) => report(e.message + (e.filename ? ` @ ${e.filename.split('/').pop()}:${e.lineno}` : '')));
  window.addEventListener('unhandledrejection', (e) => report(e.reason?.stack || e.reason));

  function makeGL(canvas, capture) {
    const G = new FX.GL(canvas, { preserve: capture });
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      report('WebGL context lost — the GPU ran out of time or memory. Reload, or pick a lower quality.');
    });
    return G;
  }

  function buildCapture(canvas, def, quality) {
    let G = null, post = null, runner = null;
    const asViewer = new URLSearchParams(location.search).get('live') === '1';
    const ensure = () => {
      if (runner) return;
      G = makeGL(canvas, true);
      post = new FX.Post(G);
      runner = new Runner(G, post, def, quality, { capture: !asViewer });
    };
    return {
      ready: (async () => {
        ensure();
        G.finish();
        return { id: def.id, duration: runner.duration, dt: runner.dt, gpuMB: Math.round(G.bytes / 1048576), lens: !!def.lens, videoSamples: def.videoSamples || 0 };
      })(),
      async frame({ t = 0, width = 960, height = 540, samples = 4, jpeg = 0, fps = 60, shutter } = {}) {
        ensure();
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        runner.advanceTo(t);
        runner.render({ width, height, capture: true, samples, fps, shutter });
        G.finish();
        const err = G.gl.getError();
        if (err) throw new Error('GL error 0x' + err.toString(16));
        return jpeg ? canvas.toDataURL('image/jpeg', jpeg) : canvas.toDataURL('image/png');
      },
      async live({ t = 0, width = 960, height = 540, frames = 30, jpeg = 0 } = {}) {
        ensure();
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        const n = Math.max(1, Math.round(frames)), at = (i) => Math.max(t - (n - 1 - i) / 60, -runner.preroll);
        runner.advanceTo(at(0));
        post.hasHistory = false;
        runner.camera.prevViewProj = null;
        runner.frameNo = 0;
        for (let i = 0; i < n; i++) {
          runner.advanceTo(at(i));
          runner.render({ width, height });
          if (i % 8 === 7) G.finish();
        }
        G.finish();
        const err = G.gl.getError();
        if (err) throw new Error('GL error 0x' + err.toString(16));
        return jpeg ? canvas.toDataURL('image/jpeg', jpeg) : canvas.toDataURL('image/png');
      },
      async stats(t) {
        ensure();
        if (t !== undefined) runner.advanceTo(t);
        const out = { time: +runner.time.toFixed(3), gpuMB: Math.round(G.bytes / 1048576) };
        for (const [k, v] of Object.entries(runner.inst)) if (v instanceof FX.Fluid) out[k] = v.stats();
        if (runner.inst.stats) Object.assign(out, runner.inst.stats());
        return out;
      },
      async bench({ t = 2, width = 1600, height = 900, frames = 60, repeat = 3 } = {}) {
        ensure();
        canvas.width = width;
        canvas.height = height;
        const sims = [], draws = [];
        for (let k = 0; k < Math.max(1, repeat); k++) {
          runner.advanceTo(t);
          runner.render({ width, height });
          G.finish();
          let t0 = performance.now();
          for (let i = 0; i < 20; i++) runner.step();
          G.finish();
          sims.push((performance.now() - t0) / 20);
          t0 = performance.now();
          for (let i = 0; i < frames; i++) {
            runner.render({ width, height });
            if (i % 10 === 9) G.finish();
          }
          G.finish();
          draws.push((performance.now() - t0) / frames);
        }
        const timing = (pick) => {
          const sim = pick(sims), draw = pick(draws);
          return { simMsPerStep: +sim.toFixed(2), renderMsPerFrame: +draw.toFixed(2), estFps: +(1000 / (sim * (1 / runner.dt / 60) + draw)).toFixed(1) };
        };
        const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
        return { ...timing((a) => Math.min(...a)), median: timing(median), runs: sims.length, gpuMB: Math.round(G.bytes / 1048576) };
      },
      get runner() { return runner; },
    };
  }

  function startInteractive(canvas, def, quality) {
    const $ = (id) => document.getElementById(id);
    const G = makeGL(canvas, false);
    const post = new FX.Post(G);
    let runner;
    try {
      runner = new Runner(G, post, def, quality);
    } catch (e) {
      report(e.stack || e.message);
      throw e;
    }
    runner.orbit = new FX.Orbit(canvas, def.orbit, def.pivot);
    let playing = true, last = performance.now(), acc = 0, settle = 0, fpsT = last, fpsN = 0;

    const size = () => {
      const maxH = QUALITY[runner.quality].maxH;
      const cssW = canvas.clientWidth || window.innerWidth, cssH = canvas.clientHeight || window.innerHeight;
      const k = Math.min(window.devicePixelRatio || 1, maxH / cssH);
      return [Math.max(16, Math.round(cssW * k)), Math.max(16, Math.round(cssH * k))];
    };

    const setPlaying = (v) => {
      playing = v;
      $('play').textContent = v ? 'Pause' : 'Play';
      settle = 0;
    };
    $('play').onclick = () => setPlaying(!playing);
    $('restart').onclick = () => {
      runner.reset();
      settle = 0;
    };
    $('quality').value = runner.quality;
    $('quality').onchange = () => {
      const q = new URLSearchParams(location.search);
      q.set('quality', $('quality').value);
      location.search = q.toString();
    };
    $('save').onclick = () => {
      const [w, h] = size();
      runner.render({ width: w, height: h, capture: true, samples: 24 });
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `${def.id}-${runner.time.toFixed(2)}s.png`;
      a.click();
      settle = 0;
    };
    canvas.focus({ preventScroll: true });
    canvas.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.shiftKey && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const o = runner.orbit;
        if (e.key === 'ArrowLeft') o.yaw -= 0.12;
        else if (e.key === 'ArrowRight') o.yaw += 0.12;
        else o.pitch += e.key === 'ArrowUp' ? 0.08 : -0.08;
        o.clamp();
        o.dirty = true;
      } else if (e.key === '+' || e.key === '=' || e.key === '-') {
        runner.orbit.zoom = runner.orbit.clampZoom(runner.orbit.zoom * (e.key === '-' ? 1.1 : 0.9));
        runner.orbit.dirty = true;
      } else if (e.key === '0') runner.orbit.reset();
      else if (e.code === 'Space') { e.preventDefault(); setPlaying(!playing); }
      else if (e.key === 'r' || e.key === 'R') $('restart').click();
      else if (e.key === 'h' || e.key === 'H') document.body.classList.toggle('clean');
      else if (e.key === 'f' || e.key === 'F') (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
      else if (e.key === 's' || e.key === 'S') $('save').click();
      else if (e.key === '.' && !playing) { runner.step(); settle = 0; }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const i = FX.effects.findIndex((x) => x.id === def.id);
        const n = FX.effects[(i + (e.key === 'ArrowRight' ? 1 : -1) + FX.effects.length) % FX.effects.length];
        const q = new URLSearchParams(location.search);
        q.set('effect', n.id);
        location.search = q.toString();
      }
    });

    const tick = (now) => {
      const el = Math.min((now - last) / 1000, 0.1);
      last = now;
      let stepped = 0;
      if (playing) {
        acc += el;
        while (acc >= runner.dt && stepped < 3) {
          runner.step();
          acc -= runner.dt;
          stepped++;
        }
        if (stepped === 3) acc = 0;
        if (runner.time >= (def.continuous ? 600 : runner.duration)) runner.reset();
      }
      if (runner.orbit.dirty) {
        settle = 0;
        runner.orbit.dirty = false;
      }
      if (stepped > 0 || settle < 24) {
        const [w, h] = size();
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        runner.render({ width: w, height: h });
        settle = stepped > 0 ? 0 : settle + 1;
        fpsN++;
      }
      if (now - fpsT > 500) {
        $('fps').textContent = playing ? `${Math.round((fpsN * 1000) / (now - fpsT))} fps` : 'Paused';
        const shown = Math.max(0, runner.time);
        $('time').textContent = `${(def.continuous ? shown % runner.duration : shown).toFixed(1)}s / ${runner.duration}s`;
        fpsT = now;
        fpsN = 0;
      }
      requestAnimationFrame(tick);
    };
    window.addEventListener('resize', () => (settle = 0));
    requestAnimationFrame(tick);
    window.FXRunner = runner;
  }

  function buildGallery(root) {
    for (const e of FX.effects) {
      const a = document.createElement('a');
      a.className = 'card';
      a.href = `?effect=${e.id}`;
      const img = document.createElement('img');
      img.src = `renders/stills/${e.id}.jpg`;
      img.alt = e.title;
      img.loading = 'lazy';
      img.onerror = () => img.remove();
      const h = document.createElement('h2');
      h.textContent = e.title;
      const p = document.createElement('p');
      p.textContent = e.blurb || '';
      a.append(img, h, p);
      root.append(a);
    }
  }

  FX.boot = () => {
    const q = new URLSearchParams(location.search);
    const id = q.get('effect');
    const capture = q.get('capture') === '1';
    const quality = q.get('quality') || (capture ? 'ultra' : 'high');
    const canvas = document.getElementById('view');
    const def = FX.effects.find((e) => e.id === id);
    if (!def) {
      document.body.classList.add('gallery');
      buildGallery(document.getElementById('cards'));
      if (id) report(`No effect called "${id}" is registered (did its script fail to load?)`);
      return;
    }
    document.title = `${def.title} · VFX Forge`;
    document.getElementById('title').textContent = def.title;
    const pick = document.getElementById('effect');
    for (const e of FX.effects) {
      const o = document.createElement('option');
      o.value = e.id;
      o.textContent = e.title;
      pick.append(o);
    }
    pick.value = id;
    pick.onchange = () => {
      const u = new URLSearchParams(q);
      u.set('effect', pick.value);
      location.search = u.toString();
    };
    if (capture) {
      document.body.classList.add('clean');
      try {
        window.FXCapture = buildCapture(canvas, def, quality);
      } catch (e) {
        report(e.stack || e.message);
      }
    } else startInteractive(canvas, def, quality);
  };

  FX.Frame = Frame;
  FX.Runner = Runner;
  FX.QUALITY = QUALITY;
})();
