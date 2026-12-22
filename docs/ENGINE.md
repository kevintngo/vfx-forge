# Engine guide

VFX Forge is written in WebGL2 and GLSL ES 3.00. Everything is a classic script: there are no modules, no build step
and no dependencies, so `index.html` opens straight from disk. `effects/explosion.js` is a good first effect to read.

To add an effect, create `effects/<id>.js`, register it as shown below, and add its id to the list in `index.html`.

Effects are deterministic. Use `FX.rng(seed)`, `FX.noise1` and integer hashes in place of `Math.random`, `Date.now` or
`performance.now`. `reset()` must restore all state, and `render()` may run several times per simulation step, so it
must not advance anything.

## Effect definition

```js
(() => {
  const FX = window.FX;
  FX.register({
    id: 'lightning', title: 'Thunderstrike', order: 2,
    blurb: 'One sentence describing what the viewer sees and what is simulated.',
    duration: 8,        // seconds; the live view loops back to reset()
    simRate: 60,        // fixed steps per second
    preroll: 0,         // seconds simulated before t = 0 (for effects that are already burning at t = 0)
    taa: 0.85,          // temporal AA history weight for opaque + volume (0 disables)
    // optional:
    lens: { radius: 0.006, focus: (t, pose) => 5 },   // thin lens in stills and video at 24 samples or more
    videoSamples: 32,   // samples a video frame, if more than the usual
    shutterSlice: true, // hand f.slice to render(), for streaks drawn as long as the blur (else f.slice is 0)
    continuous: true,   // the live view runs on past duration (starting over after ten minutes)
    orbit: { yaw: [-1.1, 1.1], pitch: [-0.1, 0.6], zoom: [0.55, 1.2] },  // viewer limits, as offsets from your camera
    pivot: [0, 1.5, 0], // the viewer turns and zooms about this point (default: the camera's target)
    create(ctx) {
      // build GPU objects once
      return {
        fluid,                  // expose it if you have one (--stats uses it)
        reset() {},             // restore initial state
        step(t, dt) {},         // advance simulation from t to t + dt
        camera(t) { return { eye: [0, 1, 6], target: [0, 1, 0], fov: 37 }; },  // vertical fov, degrees
        groundAt(x, z) { return 0; },   // optional: the height the viewer's eye stays above (or pose.floor); 0 at least
        render(f) {},           // draw the current state; f.time is t
        look(t) { return { exposure: 1 }; },
      };
    },
  });
})();
```

`ctx`: `quality` ('low'|'medium'|'high'|'ultra'), `pick({low,medium,high,ultra})`, `capture`,
`fluid(opts)`, `volume(fluid, opts)`, `particles(opts)`, `segments(max)`, `mesh(geo, {attribs, max})`,
`environment(glsl)`, `program(fs, {vs, name, defines})`, `G` (the FX.GL wrapper), `noise`.

## Frame: draw in this order

1. `f.environment(prog, uniforms)`: full-screen opaque scene (color + depth).
2. `mesh.draw(f, prog, uniforms, count)` or `f.opaque(gl => ...)`.
3. `f.volume(vol)`: ray-marched fluid (must come before anything transparent).
4. `particles.draw(f)`, `segments.draw(f)`, `f.overlay(prog, uniforms, 'add'|'premult'|'alpha')`.
5. `f.distortion(prog, uniforms)`: write screen-space UV offsets to `.rg` (additive, half resolution):
   heat haze, shock waves, refraction of what is behind.

`f` also has `time, dt, width, height, camera, depth, distort{w,h}, capture, noiseFrame, shutterOpen, slice`
(`shutterOpen`: seconds the shutter is open in this video frame; `slice`: this sample's share of it, so streaks can
be as long as the blur, given only to an effect registered with `shutterSlice: true` and 0 otherwise; both 0 in the
live view).
Overlay and distortion shaders receive `uViewProj, uInvViewProj, uCamPos, uViewport, uSceneDepth, uTime`.
`vol.aux` is a texture after `f.volume(vol)`: r = mean distance, g = heat along the ray.

### environment(glsl)
Define `vec3 fxEnvironment(vec3 ro, vec3 rd, out float dist)`; `dist < 0` means sky. `<common>` and `<camera>`
are already included; `uTime`, `uNoiseFrame` are set. Ray-march or intersect your set here (see the explosion's
ground, SDF props, sky).

## GLSL chunks (`#include <name>`, on its own line)

| chunk | contents |
|---|---|
| common | PI, TAU, saturate (float/vec2/3/4), remap, linstep, sq, maxc, luma, rot2, pcg/pcg3/pcg4, hash11/12/13/22/33, hashI3(ivec3), hashI4(uvec4), ign |
| noise | vnoise(vec3), vnoise2, gnoise (-1..1), fbm(p,oct), fbm2, gfbm, worley2 -> (F1,F2,id) |
| noisetex | sampler3D uNoise (r billowy perlin-worley, g worley, b perlin, a fine worley), uCurl, noiseT, curlT (-1..1). Pass `uNoise: FX.bakeNoise(ctx.G).noise, uCurl: ...curl` |
| color | blackbodyColor(K) (chromaticity, max channel 1: you choose intensity), hsv2rgb |
| camera | uViewProj, uInvViewProj, uCamPos, uViewport, rayDir(fragCoord), depthOf(p) |
| scenedepth | uSceneDepth, sceneDistance(uv) |
| sdf | sdSphere/Box/RoundBox/Capsule/Cylinder/Torus, smin, sphereHit, boxHit, planeHit, raySegment |
| domain | uDomMin, uDomSize, worldToUnit, unitToWorld, fxDomainFade(u, width, bottom, n) |
| pbr | D_GGX, V_Smith, F_Schlick, shadeGGX(n,v,l,albedo,rough,f0) = BRDF*NoL |
| volumelights | volumeLights(p,n,v,albedo,rough,f0) (highlights already widened: area lights), volumeIrradiance(p); needs fluid.uniforms() + uLightGain (~1) |
| flame | `vec2 fxFlame(vec3 p, float heat, float t, float size, float rise)`: luminous flame as thin curved sheets. p in meters, y up; heat about 0..1.5; size: width of one tongue; rise: m/s. x: how much glows here, y: how hot (0 skin .. 1 heart) |
| air | `vec3 _airSky(vec3 rd, vec3 sunDir)`: the color of real air for one solved sun (`engine/11_air.js`); uniforms from `world.airUniforms()` |
| fxdetail | `vec4 fxDetail` (x billow, y fine, z big lobes, w blotches; 0.5 where unavailable) |

Do not redefine names these provide. GLSL ES 3.00 is strict: no implicit int/float conversion.
Uniforms are set by name from a plain object; textures are the `.tex`-bearing objects returned by the engine.
Each shader stage may use at most 16 samplers (the vertex and fragment stages of one program count separately).

Sun shadow in your own shaders: `<shadowmap>` (fragment only; `fxSunShadow(p, n)`, 12 taps) or `<shadowmapvs>`
(for vertex shaders, particle or vertex lighting; `fxSunShadowVS(p, n)`, 4 taps), with the uniforms of
`world.uniforms()` or `FX.SunShadow.uniforms()`.

## Fluid (3-D gas simulation)

```js
const fluid = ctx.fluid({
  size: ctx.pick({ low: [72,96,72], medium: [96,120,96], high: [128,160,128], ultra: [144,184,144] }), // multiples of 8
  voxel: 4.3 / size[0],          // world units per voxel; domain centered on x,z with its floor at y = 0
  min: [x0, y0, z0],             // optional corner override
  floor: true,                   // solid floor at the bottom face
  source: SOURCE_GLSL, medium: MEDIUM_GLSL, params: {...},
});
// step():   fluid.step(t, dt, { ...uniforms for your source })
// reset():  fluid.reset(); vol.reset();
```
`params` (defaults): buoyancy 3, weight 0.25, vorticity 9, turbulence 0.6, turbFreq 1.4, turbScroll 0.35,
damping 0.06, wind [0,0,0], windRate 0, maxSpeed 12, ignition 0.45, burnRate 7, heat 2.2, soot 0.9,
expansion 2 (divergence from burning), flameDecay 9, cooling 1.6 (radiative, ~T^3), coolingLinear 0.08,
insulation 0 (dense smoke cools slower), smokeDissipation 0.05, fuelDissipation 0.1, tempRef 2,
restPeriod 1.6, vcycles 2, smooth 2, coarseIters 24, omega 0.85.

Source hook (GLSL, may declare its own uniforms):
```glsl
void fxSource(vec3 p, float t, float dt, vec3 vel, inout vec4 s, inout vec3 addVel, inout float expand)
// s = (temperature, fuel, smoke, flame); addVel = velocity added this step (world units/s);
// expand = target divergence 1/s (positive pushes outward)
```
Medium hook (how a voxel looks):
```glsl
void fxMedium(vec4 s, vec3 p, float n, out float sigmaT, out vec3 albedo, out vec3 emission)
// n = 0..1 detail noise; sigmaT = extinction per world unit; emission = radiance per world unit
```
`#include <fxdetail>` inside the medium if you read `fxDetail`. Without `medium`, `medium_default` is used with
uniforms uDensity, uAlbedo, uTempRange, uKelvin, uEmit, uFlame (set them in `vol`'s `medium`).

**Box faces.** The renderer fades density and emission towards the open faces of the domain (side and top, and
the bottom when `floor: false`): medium uniform `uFxEdgeFade` (fraction of each axis, default 0.07, 0 disables).
It is a safety net, not framing: size the grid and the forces so the gas normally stays well inside. Your own
shaders that read `uScal` (ground shadows, decals) must not show the box either: use
`fxDomainFade(u, width, bottom, n)` from `<domain>` or a radial fade, and start floor shadow rays above any
floor-hugging dust, otherwise a dark square is painted under the effect. Check from an orbited view.

**Emission must scale with opacity:** `emission = L * (sigmaT + small)`, where `L` is the radiance you want an
opaque surface to show (embers ~0.3, orange fire 1-3, white-hot 5-8). Emission that does not scale with
`sigmaT` turns either invisible or into a featureless white blob.

```js
const vol = ctx.volume(fluid, { medium: { uDensity: 30, ... }, params: {
  sunDir, sunColor, skyColor, groundColor, g1: 0.55, g2: -0.2, phaseBlend: 0.3,   // key light + phase
  detailScale: 0.9, detail: 0.55, erodeRef: 0.45, warp: 0.035, tempDetail: 0.5,   // flow-advected detail
  stepVoxels: 0.85, fireScatter: 1, densityCut: 0.008, resolution: 0.75, temporal: 0.82 } });
```
Extra medium uniforms can be changed per frame by assigning to `vol.medium.uMine` in `render()`.
`lookup` (GLSL, optional) defines `vec3 fxLookup(vec3 p, out vec4 ride)`: how far from p the smoke is read, which
models lobes the grid is too coarse for (Meteor strike's cap). ride = (billow, fine, weight, spread): the first three
replace the flow-carried detail, a spread of 1 averages out teeth exactly one cell apart. In a recording every sample
reads the coarse light volume from another spot within its cell, so broad shaded faces show no weave.
To light a set from the fluid, pass `{...fluid.uniforms(), ...vol.medium, uLightGain}` to your environment and call
`fluid.ensurePrepared({ sunDir: vol.params.sunDir, medium: vol.medium })` before drawing it.
Reflections/refraction of the fluid: chunk `volumeview` gives `fxVolumeView(ro, rd, tmax, steps, ambient)`
-> vec4(radiance, transmittance); declare `fxMedium` before including it. Smoke shadow on the ground: see
`smokeShadow()` in `effects/explosion.js.

## Particles (GPU, motion-blurred streaks/dots)

```js
const p = ctx.particles({ count, update: UPDATE_GLSL, look: LOOK_GLSL, blend: 'add'|'alpha', fluid,
  shutter: 1/60, soft: 0.05, hard: 0 /* 0 soft glow .. 1 solid */, minPx: 0.8, occlusion: 12 /* smoke */,
  curve: 0 /* 1: streaks bend along the path the particle flew */ });
p.step(t, dt, uniforms);  p.draw(f, uniforms);  p.reset();
```
```glsl
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data)
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data,
            inout vec3 color, inout float size /* world radius */, inout float stretch, inout float alpha)
```
Alive while `life > 0 && age < life`; all start dead. Continuous emitters respawn on `age >= life` themselves.
Helpers in update: `rnd4(id, salt)`, `sphereDir(vec2)`, `fluidVel(p)`, `fluidScal(p)`, `inFluid(p)`, `curlT`,
`uStepIndex`, `uCount`. Additive blend ignores alpha for color; 'alpha' is premultiplied (color already
includes alpha, so multiply color by alpha yourself for dim smoke-like sprites).

## Segments (lightning, beams, arcs, trails)

```js
const s = ctx.segments(8192);
s.clear(); s.push(a, b, radiusA, radiusB, [r,g,b] /* HDR */, halo /* halo radius = core radius x this */);
s.draw(f, { soft: 0.04, haloGain: 0.12, minPx: 1 });
```
Chains join seamlessly. Build geometry on the CPU each frame (deterministic).

## Meshes (instanced, opaque, depth tested)

```js
const m = ctx.mesh(FX.geom.rock(seed, subdiv, jitter) | FX.geom.crystal(sides, shoulder, seed) | FX.geom.box()
                   | FX.geom.flatten(verts, faces), { attribs: [4,4], max: 256 });
m.data.set([...], i * stride);  m.draw(f, prog, uniforms, count, state);
```
`prog = ctx.program(FS, { vs: VS })`; locations: 0 position, 1 normal, 2.. your instance attributes.

## Full-screen and custom passes

`ctx.program(fs, {vs, name, defines})`; default vertex shader covers the screen. `ctx.G.target(w, h,
['rgba16f'], {filter})`, `ctx.G.pingpong(...)`, `ctx.G.pass(prog, target, uniforms, {blend})` let you run your
own simulations (2-D height fields, data textures for bolt geometry, etc.) in `step()`.

## Camera, helpers, look

`FX.shake(pose, t, amp, freq, seed)`, `FX.clamp/sat/lerp/smoothstep/pulse(t, start, attack, release)/
easeOutExpo/easeInOut`, `FX.rng(seed)`, `FX.noise1(x, seed)`, `FX.v3.{add,sub,mul,scale,dot,cross,len,norm,lerp}`.
The user can orbit and zoom the live view, so sets must hold up from other angles (no flat cards facing the
default camera, nothing that only exists behind the default framing).

`look(t)`: exposure 1, tonemap 'film'|'aces'|'agx', saturation 1, contrast 1, lift [0,0,0], gain [1,1,1],
vignette 0.32, aberration 0.0022 (there is no film grain: the picture stays clean), bloom 0.09, bloomRadius 1, bloomThreshold 0, streak 0,
streakTint, streakThreshold 1, flash [0,0,0] (additive on the lens before exposure). 'film' is a camera's response: a
long soft shoulder, colors that pale as they burn out, no crushed shadows. It needs no added contrast or saturation.
`G.tex2D(w, h, { format, anisotropy: 8, ... })` keeps an effect's own ground texture sharp at a low angle.

## Rendering stills and video

`tools/render.mjs` drives a headless Chrome over the DevTools protocol. It needs Node 22 or later, and `ffmpeg` for
video. Set `CHROME_PATH` if Chrome is not in its usual place.

```bash
node tools/render.mjs explosion --t 1.35 --size 1920x1080 --samples 32 --out renders/tmp
node tools/render.mjs explosion --sheet sheet.png --t 0.2,1,2,4 --size 960x540 --samples 2
node tools/render.mjs explosion --video explosion.mp4 --size 1280x720
node tools/render.mjs explosion --bench --size 1280x720
```

| Option | Meaning |
| --- | --- |
| `--t` | times in seconds, separated by commas |
| `--size` | picture size, `960x540` by default |
| `--samples` | instants accumulated per picture, for motion blur and antialiasing |
| `--quality` | `low`, `medium`, `high` or `ultra` |
| `--jpg` | save JPEG instead of PNG |
| `--live` | draw stills as the live view does |
| `--stats` | print fluid figures at the given times |
| `--fps`, `--from`, `--to`, `--crf`, `--shutter` | video settings |

Shader compile errors and browser errors are printed at the end of every run.
