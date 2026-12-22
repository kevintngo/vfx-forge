(() => {
  'use strict';
  const FX = window.FX;

  FX.glsl = FX.glsl || {};

  const HEADER = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler3D;
precision highp sampler2DArray;
precision highp sampler2DShadow;
`;

  function expand(src, seen) {
    return src.replace(/^[ \t]*#include\s+<([\w.-]+)>[ \t]*$/gm, (_, name) => {
      if (seen.has(name)) return '';
      seen.add(name);
      const chunk = FX.glsl[name];
      if (chunk === undefined) throw new Error(`GLSL include <${name}> not found`);
      return expand(chunk, seen);
    });
  }

  const FORMATS = {
    rgba8: ['RGBA8', 'RGBA', 'UNSIGNED_BYTE'],
    srgb8a8: ['SRGB8_ALPHA8', 'RGBA', 'UNSIGNED_BYTE'],
    rgba16f: ['RGBA16F', 'RGBA', 'HALF_FLOAT'],
    rgba32f: ['RGBA32F', 'RGBA', 'FLOAT'],
    rg16f: ['RG16F', 'RG', 'HALF_FLOAT'],
    r16f: ['R16F', 'RED', 'HALF_FLOAT'],
    r32f: ['R32F', 'RED', 'FLOAT'],
    r11g11b10f: ['R11F_G11F_B10F', 'RGB', 'FLOAT'],
    depth32f: ['DEPTH_COMPONENT32F', 'DEPTH_COMPONENT', 'FLOAT'],
  };

  class GL {
    constructor(canvas, opts = {}) {
      const gl = canvas.getContext('webgl2', {
        antialias: false,
        alpha: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: false,
        preserveDrawingBuffer: !!opts.preserve,
        powerPreference: 'high-performance',
      });
      if (!gl) throw new Error('WebGL2 is not available in this browser');
      if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('EXT_color_buffer_float is required');
      this.floatLinear = !!gl.getExtension('OES_texture_float_linear');
      gl.getExtension('EXT_float_blend');
      this.gl = gl;
      this.canvas = canvas;
      this.vao = gl.createVertexArray();
      this._fsVS = null;
      this.textures = new Set();
      this.fbos = new Set();
      this.programs = new Set();
      this.bytes = 0;
      this.maxUnits = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      this._dummy2D = this.tex2D(1, 1, { format: 'rgba8', filter: 'nearest', data: new Uint8Array(4) });
      this._dummy3D = this.tex3D(1, 1, 1, { format: 'rgba8', filter: 'nearest', data: new Uint8Array(4) });
      this._dummyArray = this.tex2DArray(1, 1, 1, { format: 'rgba8', filter: 'nearest' });
      this._dummyShadow = this.depthTex(1, 1, { compare: true });
      this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    }

    _compile(type, src, name) {
      const gl = this.gl;
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(s) || '';
        const lines = src.split('\n');
        const around = [];
        const re = /ERROR:\s*\d+:(\d+)/g;
        let m, n = 0;
        while ((m = re.exec(log)) && n++ < 4) {
          const ln = +m[1];
          for (let i = Math.max(1, ln - 2); i <= Math.min(lines.length, ln + 2); i++)
            around.push(`${i === ln ? '>>' : '  '} ${i}: ${lines[i - 1]}`);
          around.push('--');
        }
        gl.deleteShader(s);
        throw new Error(`Shader compile failed [${name}]\n${log}\n${around.join('\n')}`);
      }
      return s;
    }

    program(fs, opts = {}) {
      const gl = this.gl;
      const name = opts.name || 'unnamed';
      let defines = '';
      for (const [k, v] of Object.entries(opts.defines || {})) defines += `#define ${k} ${v}\n`;
      const vsBody =
        opts.vs ||
        `void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
      const vsSrc = HEADER + defines + expand(vsBody, new Set());
      const fsSrc = HEADER + defines + expand(fs, new Set());
      const v = this._compile(gl.VERTEX_SHADER, vsSrc, name + ' (vertex)');
      const f = this._compile(gl.FRAGMENT_SHADER, fsSrc, name + ' (fragment)');
      const p = gl.createProgram();
      gl.attachShader(p, v);
      gl.attachShader(p, f);
      if (opts.varyings) gl.transformFeedbackVaryings(p, opts.varyings, gl.SEPARATE_ATTRIBS);
      gl.linkProgram(p);
      gl.deleteShader(v);
      gl.deleteShader(f);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS))
        throw new Error(`Program link failed [${name}]\n${gl.getProgramInfoLog(p)}`);

      const uniforms = new Map();
      let unit = 0;
      const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      gl.useProgram(p);
      for (let i = 0; i < count; i++) {
        const info = gl.getActiveUniform(p, i);
        const base = info.name.replace(/\[0\]$/, '');
        const loc = gl.getUniformLocation(p, info.name);
        if (loc === null) continue;
        const u = { loc, type: info.type, size: info.size, name: base, unit: -1 };
        if (this._isSampler(info.type)) {
          u.unit = unit;
          if (info.size > 1) gl.uniform1iv(loc, Array.from({ length: info.size }, (_, k) => unit + k));
          else gl.uniform1i(loc, unit);
          unit += info.size;
        }
        uniforms.set(base, u);
      }
      if (unit > this.maxUnits) throw new Error(`[${name}] uses ${unit} samplers; limit is ${this.maxUnits}`);
      const prog = { handle: p, uniforms, name };
      this.programs.add(prog);
      return prog;
    }

    _isSampler(t) {
      const gl = this.gl;
      return (
        t === gl.SAMPLER_2D || t === gl.SAMPLER_3D || t === gl.SAMPLER_CUBE || t === gl.SAMPLER_2D_ARRAY ||
        t === gl.INT_SAMPLER_2D || t === gl.UNSIGNED_INT_SAMPLER_2D || t === gl.SAMPLER_2D_SHADOW
      );
    }

    use(prog, values = {}) {
      const gl = this.gl;
      gl.useProgram(prog.handle);
      for (const u of prog.uniforms.values()) {
        let v = values[u.name];
        if (u.unit >= 0) {
          const list = Array.isArray(v) ? v : [v];
          for (let k = 0; k < u.size; k++) {
            let t = list[k];
            if (!t || !t.tex) t = u.type === gl.SAMPLER_3D ? this._dummy3D : u.type === gl.SAMPLER_2D_ARRAY ? this._dummyArray : u.type === gl.SAMPLER_2D_SHADOW ? this._dummyShadow : this._dummy2D;
            gl.activeTexture(gl.TEXTURE0 + u.unit + k);
            gl.bindTexture(t.target, t.tex);
          }
          continue;
        }
        if (v === undefined || v === null) continue;
        const arr = typeof v === 'number' || typeof v === 'boolean' ? [+v] : v;
        switch (u.type) {
          case gl.FLOAT: gl.uniform1fv(u.loc, arr); break;
          case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, arr); break;
          case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, arr); break;
          case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, arr); break;
          case gl.INT:
          case gl.BOOL: gl.uniform1iv(u.loc, arr); break;
          case gl.INT_VEC2: gl.uniform2iv(u.loc, arr); break;
          case gl.INT_VEC3: gl.uniform3iv(u.loc, arr); break;
          case gl.INT_VEC4: gl.uniform4iv(u.loc, arr); break;
          case gl.UNSIGNED_INT: gl.uniform1uiv(u.loc, arr); break;
          case gl.FLOAT_MAT3: gl.uniformMatrix3fv(u.loc, false, arr); break;
          case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, arr); break;
          default: throw new Error(`[${prog.name}] unsupported uniform type for ${u.name}`);
        }
      }
    }

    _fmt(name) {
      const f = FORMATS[name];
      if (!f) throw new Error('unknown format ' + name);
      return [this.gl[f[0]], this.gl[f[1]], this.gl[f[2]]];
    }

    _params(target, filter, wrap) {
      const gl = this.gl;
      const min = filter === 'mipmap' ? gl.LINEAR_MIPMAP_LINEAR : filter === 'nearest' ? gl.NEAREST : gl.LINEAR;
      const mag = filter === 'nearest' ? gl.NEAREST : gl.LINEAR;
      const w = wrap === 'repeat' ? gl.REPEAT : wrap === 'mirror' ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, min);
      gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, mag);
      gl.texParameteri(target, gl.TEXTURE_WRAP_S, w);
      gl.texParameteri(target, gl.TEXTURE_WRAP_T, w);
      if (target === gl.TEXTURE_3D) gl.texParameteri(target, gl.TEXTURE_WRAP_R, w);
    }

    _filterable(format, filter) {
      return this.floatLinear || filter === 'nearest' ? format : format === 'r32f' ? 'r16f' : format === 'rgba32f' ? 'rgba16f' : format;
    }

    _size(format) {
      return { srgb8a8: 4, rgba8: 4, rgba16f: 8, rgba32f: 16, rg16f: 4, r16f: 2, r32f: 4, r11g11b10f: 4, depth32f: 4 }[format];
    }

    tex2D(w, h, opts = {}) {
      const gl = this.gl;
      const asked = opts.format || 'rgba16f';
      const filter = opts.filter || (asked === 'depth32f' ? 'nearest' : 'linear');
      const format = this._filterable(asked, filter);
      const [ifmt, fmt] = this._fmt(format), type = this._fmt(asked)[2];
      const tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      const levels = filter === 'mipmap' ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
      gl.texStorage2D(gl.TEXTURE_2D, levels, ifmt, w, h);
      if (opts.data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, fmt, type, opts.data);
      this._params(gl.TEXTURE_2D, filter, opts.wrap);
      if (opts.anisotropy && this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(opts.anisotropy, gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      const t = { tex, target: gl.TEXTURE_2D, w, h, d: 1, format, ifmt, fmt, type, bytes: w * h * this._size(format) };
      this.textures.add(t);
      this.bytes += t.bytes;
      return t;
    }

    tex3D(w, h, d, opts = {}) {
      const gl = this.gl;
      const asked = opts.format || 'rgba8';
      const filter = opts.filter || 'linear';
      const format = this._filterable(asked, filter);
      const [ifmt, fmt] = this._fmt(format), type = this._fmt(asked)[2];
      const tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_3D, tex);
      const levels = filter === 'mipmap' ? Math.floor(Math.log2(Math.max(w, h, d))) + 1 : 1;
      gl.texStorage3D(gl.TEXTURE_3D, levels, ifmt, w, h, d);
      if (opts.data) gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, w, h, d, fmt, type, opts.data);
      this._params(gl.TEXTURE_3D, filter, opts.wrap);
      const t = { tex, target: gl.TEXTURE_3D, w, h, d, format, bytes: w * h * d * this._size(format) };
      this.textures.add(t);
      this.bytes += t.bytes;
      return t;
    }

    tex2DArray(w, h, layers, opts = {}) {
      const gl = this.gl;
      const format = opts.format || 'rgba8';
      const filter = opts.filter || 'mipmap';
      const [ifmt] = this._fmt(format);
      const tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
      const levels = filter === 'mipmap' ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, ifmt, w, h, layers);
      this._params(gl.TEXTURE_2D_ARRAY, filter, opts.wrap || 'repeat');
      if (opts.anisotropy && this.aniso) {
        const max = gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
        gl.texParameterf(gl.TEXTURE_2D_ARRAY, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(opts.anisotropy, max));
      }
      const bytes = Math.round(w * h * layers * this._size(format) * (filter === 'mipmap' ? 4 / 3 : 1));
      const t = { tex, target: gl.TEXTURE_2D_ARRAY, w, h, d: layers, format, bytes };
      this.textures.add(t);
      this.bytes += bytes;
      return t;
    }

    depthTex(w, h, opts = {}) {
      const gl = this.gl;
      const t = this.tex2D(w, h, { format: 'depth32f', filter: opts.compare ? 'linear' : 'nearest' });
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      if (opts.compare) {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      }
      return t;
    }

    depthFbo(depth) {
      const gl = this.gl;
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.tex, 0);
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (status !== gl.FRAMEBUFFER_COMPLETE) throw new Error('depth framebuffer incomplete 0x' + status.toString(16));
      const f = { fb, colors: [], depth, w: depth.w, h: depth.h };
      this.fbos.add(f);
      return f;
    }

    generateMipmap(t) {
      const gl = this.gl;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(t.target, t.tex);
      gl.generateMipmap(t.target);
    }

    fbo(colors, depth = null) {
      const gl = this.gl;
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      colors.forEach((c, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, c.tex, 0));
      if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.tex, 0);
      gl.drawBuffers(colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (status !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer incomplete 0x' + status.toString(16));
      const size = colors[0] || depth;
      const f = { fb, colors, depth, w: size.w, h: size.h };
      this.fbos.add(f);
      return f;
    }

    target(w, h, formats = ['rgba16f'], opts = {}) {
      const texs = formats.map((format) => this.tex2D(w, h, { format, filter: opts.filter, wrap: opts.wrap }));
      const depth = opts.depth ? this.tex2D(w, h, { format: 'depth32f' }) : null;
      const f = this.fbo(texs, depth);
      f.tex = texs[0];
      return f;
    }

    pingpong(w, h, formats = ['rgba16f'], opts = {}) {
      const a = this.target(w, h, formats, opts);
      const b = this.target(w, h, formats, opts);
      return {
        read: a,
        write: b,
        swap() {
          const t = this.read;
          this.read = this.write;
          this.write = t;
        },
      };
    }

    destroyTarget(f) {
      if (!f) return;
      const gl = this.gl;
      gl.deleteFramebuffer(f.fb);
      for (const t of [...f.colors, f.depth]) if (t) this.destroyTexture(t);
      this.fbos.delete(f);
    }

    destroyTexture(t) {
      if (!t || !this.textures.has(t)) return;
      this.gl.deleteTexture(t.tex);
      this.textures.delete(t);
      this.bytes -= t.bytes;
    }

    bind(target, viewport) {
      const gl = this.gl;
      gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fb : null);
      if (viewport) gl.viewport(...viewport);
      else if (target) gl.viewport(0, 0, target.w, target.h);
      else gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    }

    clear(target, color = [0, 0, 0, 0], depth = null) {
      const gl = this.gl;
      this.bind(target);
      gl.clearColor(color[0], color[1], color[2], color[3]);
      let bits = gl.COLOR_BUFFER_BIT;
      if (depth !== null) {
        gl.depthMask(true);
        gl.clearDepth(depth);
        bits |= gl.DEPTH_BUFFER_BIT;
      }
      gl.clear(bits);
    }

    pass(prog, target, uniforms = {}, state = {}) {
      const gl = this.gl;
      this.bind(target, state.viewport);
      this.setState(state);
      this.use(prog, uniforms);
      gl.bindVertexArray(this.vao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    setState(s = {}) {
      const gl = this.gl;
      const blend = s.blend || 'none';
      if (blend === 'none') gl.disable(gl.BLEND);
      else {
        gl.enable(gl.BLEND);
        gl.blendEquation(gl.FUNC_ADD);
        if (blend === 'add') gl.blendFunc(gl.ONE, gl.ONE);
        else if (blend === 'premult') gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        else if (blend === 'alpha') gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        else if (blend === 'volume') gl.blendFunc(gl.ONE, gl.SRC_ALPHA);
        else if (blend === 'mul') gl.blendFuncSeparate(gl.ZERO, gl.SRC_COLOR, gl.ZERO, gl.ONE);
        else throw new Error('unknown blend ' + blend);
      }
      if (s.depthTest) {
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(s.depthFunc === 'always' ? gl.ALWAYS : gl.LEQUAL);
      } else gl.disable(gl.DEPTH_TEST);
      gl.depthMask(!!s.depthWrite);
      if (s.cull) {
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);
      } else gl.disable(gl.CULL_FACE);
    }

    readFloat(target, x = 0, y = 0, w = target.w, h = target.h) {
      const gl = this.gl;
      this.bind(target);
      const out = new Float32Array(w * h * 4);
      gl.readPixels(x, y, w, h, gl.RGBA, gl.FLOAT, out);
      return out;
    }

    finish() {
      const gl = this.gl;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const px = new Uint8Array(4);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    }

    destroy() {
      const gl = this.gl;
      for (const f of this.fbos) gl.deleteFramebuffer(f.fb);
      for (const t of this.textures) gl.deleteTexture(t.tex);
      for (const p of this.programs) gl.deleteProgram(p.handle);
      this.fbos.clear();
      this.textures.clear();
      this.programs.clear();
      this.bytes = 0;
    }
  }

  FX.GL = GL;
})();
