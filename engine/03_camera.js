(() => {
  'use strict';
  const FX = window.FX;
  const { mat4, v3 } = FX;

  class Camera {
    constructor() {
      this.eye = [0, 1, 5];
      this.target = [0, 1, 0];
      this.up = [0, 1, 0];
      this.fov = 40;
      this.near = 0.05;
      this.far = 500;
      this.viewProj = mat4.identity();
      this.invViewProj = mat4.identity();
      this.prevViewProj = null;
    }
    set(pose) {
      if (pose.eye) this.eye = pose.eye.slice();
      if (pose.target) this.target = pose.target.slice();
      this.up = pose.up ? pose.up.slice() : [0, 1, 0];
      if (pose.fov) this.fov = pose.fov;
    }
    update(width, height, jitter = [0, 0], lens = null) {
      const aspect = width / height;
      let fovy = (this.fov * Math.PI) / 180;
      const ref = 16 / 9;
      if (aspect < ref) fovy = 2 * Math.atan(Math.tan(fovy / 2) * Math.min(ref / aspect, 1.9));
      this.fovy = fovy;
      const proj = mat4.perspective(fovy, aspect, this.near, this.far);
      proj[8] += (2 * jitter[0]) / width;
      proj[9] += (2 * jitter[1]) / height;
      if (lens) {
        const fw = v3.norm(v3.sub(this.target, this.eye)), r = v3.norm(v3.cross(fw, this.up)), u = v3.cross(r, fw);
        const off = v3.add(v3.scale(r, lens.x), v3.scale(u, lens.y));
        this.eye = v3.add(this.eye, off);
        this.target = v3.add(this.target, off);
        proj[8] -= (proj[0] * lens.x) / lens.focus;
        proj[9] -= (proj[5] * lens.y) / lens.focus;
      }
      this.view = mat4.lookAt(this.eye, this.target, this.up);
      this.proj = proj;
      this.viewProj = mat4.mul(proj, this.view);
      this.invViewProj = mat4.invert(this.viewProj);
      const f = v3.norm(v3.sub(this.target, this.eye));
      this.forward = f;
      this.right = v3.norm(v3.cross(f, this.up));
      this.upVec = v3.cross(this.right, f);
      this.height = height;
      this.pixelScale = height / (2 * Math.tan(fovy / 2));
    }
    uniforms(width, height) {
      return {
        uViewProj: this.viewProj,
        uInvViewProj: this.invViewProj,
        uCamPos: this.eye,
        uViewport: [width, height],
      };
    }
  }

  class Orbit {
    constructor(el, limits, pivot) {
      this.limits = limits || {};
      this.pivot = pivot || null;
      this.reset();
      this.dirty = false;
      if (!el) return;
      let drag = null;
      el.addEventListener('pointerdown', (e) => {
        drag = { x: e.clientX, y: e.clientY, button: e.button, shift: e.shiftKey };
        el.setPointerCapture(e.pointerId);
      });
      el.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        drag.x = e.clientX;
        drag.y = e.clientY;
        if (drag.button === 2 || drag.shift) {
          this.panX -= dx / el.clientHeight;
          this.panY += dy / el.clientHeight;
        } else {
          this.yaw -= (dx / el.clientWidth) * 4.0;
          this.pitch += (dy / el.clientHeight) * 2.5;
        }
        this.dirty = true;
      });
      const end = () => (drag = null);
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
      el.addEventListener('wheel', (e) => {
        e.preventDefault();
        this.zoom = this.clampZoom(this.zoom * Math.exp(e.deltaY * 0.0012));
        this.dirty = true;
      }, { passive: false });
      el.addEventListener('dblclick', () => this.reset());
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    reset() {
      this.yaw = 0;
      this.pitch = 0;
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this.dirty = true;
    }
    clampZoom(z) {
      const L = this.limits, [lo, hi] = L.zoom || [L.zoomMin ?? 0.3, L.zoomMax ?? 3.0];
      return FX.clamp(z, lo, hi);
    }
    clamp() {
      const L = this.limits;
      for (const k of ['yaw', 'pitch', 'panX', 'panY']) if (L[k]) this[k] = FX.clamp(this[k], L[k][0], L[k][1]);
      this.zoom = this.clampZoom(this.zoom);
    }
    apply(pose, floorAt) {
      this.clamp();
      if (!this.yaw && !this.pitch && this.zoom === 1 && !this.panX && !this.panY) return pose;
      const off = v3.sub(pose.eye, pose.target), dist = v3.len(off) || 1e-6;
      const a0 = Math.atan2(off[0], off[2]), p0 = Math.asin(FX.clamp(off[1] / dist, -1, 1));
      const pitch = FX.clamp(p0 + this.pitch, Math.min(-0.2, p0), Math.max(1.45, p0));
      this.pitch = pitch - p0;
      const a = a0 + this.yaw, cd = Math.cos(pitch - p0), sd = Math.sin(pitch - p0), P = this.pivot || pose.target;
      const turn = (q) => {
        const x = q[0] - P[0], y = q[1] - P[1], z = q[2] - P[2];
        const side = x * Math.cos(a0) - z * Math.sin(a0), back = x * Math.sin(a0) + z * Math.cos(a0);
        const b = back * cd - y * sd, h = back * sd + y * cd;
        return v3.add(P, v3.scale([side * Math.cos(a) + b * Math.sin(a), h, b * Math.cos(a) - side * Math.sin(a)], this.zoom));
      };
      let eye = turn(pose.eye), target = turn(pose.target);
      const f = v3.norm(v3.sub(target, eye)), across = v3.cross(f, [0, 1, 0]);
      const right = v3.len(across) > 1e-5 ? v3.norm(across) : [Math.cos(a), 0, -Math.sin(a)];
      const up = v3.cross(right, f), r = v3.len(v3.sub(eye, target));
      const pan = v3.add(v3.scale(right, this.panX * r), v3.scale(up, this.panY * r));
      eye = v3.add(eye, pan);
      target = v3.add(target, pan);
      eye[1] = Math.max(eye[1], (floorAt ? floorAt(eye[0], eye[2], pose) : 0) + 0.08);
      return { ...pose, eye, target };
    }
  }

  FX.shake = (pose, t, amp, freq = 22, seed = 3) => {
    if (amp <= 0) return pose;
    const o = [FX.noise1(t * freq, seed), FX.noise1(t * freq, seed + 1), FX.noise1(t * freq, seed + 2)].map((n) => n * amp);
    return { ...pose, eye: v3.add(pose.eye, o), target: v3.add(pose.target, v3.scale(o, 0.6)) };
  };

  FX.Camera = Camera;
  FX.Orbit = Orbit;
})();
