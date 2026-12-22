# World guide

Terrain, materials, rocks, props, plants, water and sky, shared by every effect.

| File | What it holds |
| --- | --- |
| `engine/10_surface.js`, `14_materials.js` | materials and surface shading |
| `engine/11_shadow.js` | sun or moon shadow map |
| `engine/12_world.js` | sky, atmosphere, lighting, the world-item registry |
| `engine/13_terrain.js` | terrain |
| `engine/15_rocks.js` | `rocks` and `props`  |
| `engine/16_vegetation.js` | `grass`, `plants`, `trees` |
| `engine/17_water.js` | `water` |

## Use in an effect

```js
// create(): build once
const world = ctx.world({ preset: 'night', terrain: {...}, rocks: {...}, grass: {...} });
// render(f):
world.lights = [{ pos: [x, y, z], color: [r, g, b], radius: 0.3 }];   // your flashes and fires (max 8)
if (world.veg) world.veg.wind = { dir: [1, 0.3], strength: 0.6, gust: 1 };
world.render(f);                      // shadows, sky, terrain and items. Then volumes and particles.
// step(t, dt): world.step(t, dt);    reset(): world.reset();
// look: () => ({ exposure: world.look.exposure, bloom: 0.05, aberration: 0.0007 })
```

- `world.heightAt(x, z)` is the ground height. Place the camera and your effect with it.
- `world.fluid = fluid` lets your fire light the world; `world.glow = [r, g, b, azimuth]` is a horizon glow.
- `world.veg.patches = [{ pos: [x, z], radius, flatten, char, burn, dir: [x, z], seed }]` presses and burns plants.
  Their pressed straw and embers land only close above the ground and on faces that look up, so props, walls and
  airframes over a patch stay clean; their soot darkens whatever stands in it, as a blast would
  (`world.veg.patchGate = 'all'` keeps soot on the ground too, `false` is the old pass, all three on everything).
- `world.render(f, { environment })` draws your own ray-marched set in place of the plain sky.
- Keep the stage clear: `stage` (rocks, props), `clearing` (grass, plants), `inner` and `corridor` (trees).
- Sun direction is `sky.sunDir`, towards the light. Presets: day desert golden dawn dusk night storm overcast
  volcanic alien space.

## Real air and solid clouds

A sky with `air` gets the color of real air for its sun (molecules, haze, ozone, many bounces; `engine/11_air.js`) and
clouds that are marched as lit volumes (`engine/11_clouds.js`), once fine enough for the part the effect's camera sees.
Without `air` the older painted sky is drawn.

```js
sky: {
  sunDir, sun, ambSky, ambGround, ridge: [far, near, treeline, haze], ridgeSeed, ridgeTurn,   // radians
  air: { haze: 1, dust: 0, warm: 0, elevation: null, albedo: 0.2, ozone: 1, altitude: 0.3, gain: 1, tint: [1, 1, 1], saturation: 1, glow: 1, gold: 0 },
  weather: { kind: 'cumulus' /* stratocu storm none */, cover: 0.4, base, tall: 1, size: 1, seed: 1, ext, lean, soft: 1, clump, mid, midHeight, high, wind, bounce, rough, haze, scraps: 1 },
}
```

- haze 1 is a clean day, 3 to 6 hazy evening light. dust turns the low sky tan, warm lays amber smoke in it.
- `gold: 1` lets the air in front of nearer land glow gold towards a low sun; without it that air is cool on every side.
  Use it when the sun stands in the picture over land (smoke does). Things close by turn yellow if it is overdone.
- `elevation` (degrees) lets the air see a lower or higher sun than the scene's key light.
- Look at a dozen seeds before choosing one: some cloud groups read as animals. Keep the part behind the effect calm.
- `scraps: 0` leaves out the stray shreds between the clouds, which can look like birds or torn paper low over a ridge.
- `ridgeTurn` turns the far range about the viewer. Mountains and jagged ranges are eroded, with real side valleys.
- A mountain shaded by its slope alone looks cut from paper. What makes it real is what its own height map knows: how
  much sky each spot sees, where it bulges, and where water runs down it (`farRelief` in effects/lightning.js).

## Broken rock

`fxFracture(s, p, ng, vec4(length, bed, out, bevel), soft, amount, uWSunDir, dpdx, dpdy)` (chunk `surface`) breaks any rock
surface into beds and jointed blocks that stand at their own depth, with corner shade and the shadows they throw on
each other. Terrain cliffs and `rocks` use it already. On dressed or water-worn stone it draws cartoon joints: use
`fxChips(s, p, ng, size, amount, dpdx, dpdy)` there, which leaves only shallow flaked scoops.
Set the global `gFxJoint` (1 by default) below 1 before the call on pale, distant walls: full dark joints read as ink lines.
The world's own rocks take `rocks: { split: 0..1 }` (1): about 0.3 for round boulders, which read as laid masonry at full strength.
In a terrain `height`, `tcarve(p, vec3(h, gradient), widest, bite, octaves)` cuts gullies down the slope that is there,
then finer ones down the slopes those leave.
A `water` hook may read `uSeaFoamTex` too: r lace, g bubbles, b streaks, a caustic web (sharp at a low angle).

## Cost

Measured at 1280x720 on an Apple M5 Max. Treat these as rough, and bench your own effect with `--bench --size 1280x720`.

| Piece | Frame time | GPU textures |
| --- | --- | --- |
| sky, terrain, materials, shadows (no items) | about 5 ms | about 170 MB |
| `rocks` | 1 ms | +25 MB |
| `props` | 4 to 6 ms | +30 MB |
| `grass` (meadow) | 1.5 ms | +10 MB |
| `plants` | 0.5 to 1 ms | none |
| `trees` | 2 ms open ground, 5 ms dense forest | +40 MB |
| `water` (ocean) | 3.5 ms | +35 MB |

| Biome | Frame time | GPU textures |
| --- | --- | --- |
| alpine | 9 ms | 292 MB |
| desert | 10 ms | 247 MB |
| volcanic | 13 ms | 240 MB |
| forest | 11 ms | 277 MB |
| snow | 11 ms | 264 MB |
| pad | 10 ms | 224 MB |
| ruins | 11 ms | 321 MB |
| coast | 8 ms | 306 MB |

Trees near the camera cost the most: keep `inner` wide, or set `shadows: false` on distant woods.
A world holds at most 16 materials; each rock style and cover takes one.

Finishing details, on by default and switchable off for the older look: chips and fallen blocks take their rock's
tint and wetness (`rocks.talusInherit`); `props.fine` (finer column drums, no slit under the capital), `props.liner`
(a dark box inside crates), `props.primer` (gray-brown primer in the tank's paint chips) and `props.ribShade`
(shade in the corrugations of containers and barn roofs), for the whole set or on one placed piece.

## One example per biome

Each is the argument of `ctx.world(...)`, and can be used as written.

### Alpine meadow, golden hour (9 ms)

```js
{
  preset: 'golden', sky: { sunDir: [0.78, 0.24, 0.22] }, shadowRadius: 24,
  terrain: {
    size: 500, inner: 30,
    height: `float fxHeight(vec2 p){ float ring = tstage(p, 34.0, 160.0);
      return 0.4 * tfbm(p * 0.1, 5) + ring * ring * (16.0 + 55.0 * terode(p * 0.011 + 3.0, 8)) * smoothstep(0.0, 0.6, ring); }`,
    layers: { base: 'soil', patch: 'grass', cliff: 'rock', peak: 'snow' },
    patch: [0.07, 0.24, 0.12], cliff: [0.66, 0.84], peak: [30, 8], scale: [1, 1, 2.6, 3],
  },
  rocks: { style: 'granite', cover: 'moss', layout: 'natural', stage: 6 },
  grass: { species: 'meadow', clearing: 3.4 },
  plants: { set: 'alpine', clearing: 3.6 },
  trees: { species: { spruce: 4, pine: 1.2 }, inner: 19, radius: 190, corridor: { from: [-10, 4], to: [120, -40], width: 11 } },
}
```

### Desert (10 ms)

```js
{
  preset: 'desert', sky: { sunDir: [0.66, 0.34, 0.2] }, shadowRadius: 24,
  terrain: {
    size: 600, inner: 30,
    height: `float fxHeight(vec2 p){ float ring = tstage(p, 24.0, 105.0);
      return 0.22 * tfbm(p * 0.07, 4) + tdunes(p * 0.035, vec2(1.0, 0.35)) * (0.35 + 6.0 * ring); }`,
    layers: { base: 'sand', patch: 'gravel', cliff: 'rock' },
    patch: [0.06, -0.24, 0.14], cliff: [0.5, 0.7], scale: [1.4, 1.2, 3, 1], macro: 0.2,
  },
  rocks: { style: 'sandstone', cover: 'sand', layout: 'canyon', stage: 5 },
  grass: { species: 'savanna', density: 0.3, height: 0.8, clearing: 3.5 },
  plants: { set: 'desert', clearing: 3.5 },
  trees: { species: { juniper: 2, snag: 0.5 }, inner: 14, radius: 75, spacing: 7, coverage: 0.2 },
}
```

### Volcanic field (13 ms)

```js
{
  preset: 'volcanic', sky: { sun: [2.6, 1.55, 1.1], ambSky: [0.13, 0.1, 0.11] }, shadowRadius: 22,
  terrain: {
    size: 500, inner: 30,
    height: `float fxHeight(vec2 p){ float ring = tstage(p, 20.0, 120.0);
      return 0.55 * tfbm(p * 0.13, 5) + 0.22 * tridge(p * 0.4, 4) + ring * 30.0 * tridge(p * 0.02, 7); }`,
    layers: { base: 'basalt', patch: 'ash', cliff: 'rock' },
    patch: [0.1, -0.05, 0.14], cliff: [0.55, 0.75], scale: [1.2, 1.1, 2.5, 1], tint: [0.8, 0.75, 0.72],
  },
  rocks: { style: 'basalt', cover: 'ash', layout: 'basalt', stage: 6 },
  trees: { species: { snag: 1, stump: 0.6, log: 0.35 }, inner: 10, radius: 55, spacing: 6.5, coverage: 0.22 },
}
```

### Moonlit forest (11 ms)

Night worlds need the raised moonlight and exposure below, or the woods go black.

```js
{
  preset: 'night', shadowRadius: 16,
  sky: { sunDir: [0.5, 0.5, 0.42], sun: [2.0, 2.6, 3.9], ambSky: [0.17, 0.25, 0.42], fog: [0.026, 0.2, 0, 0.82], exposure: 1.9, galaxy: 0.35 },
  terrain: {
    size: 400, inner: 28,
    height: `float fxHeight(vec2 p){ float ring = tstage(p, 18.0, 100.0);
      return 0.45 * tfbm(p * 0.12, 5) + ring * 16.0 * (0.5 + terode(p * 0.014, 6)); }`,
    layers: { base: 'litter', patch: 'moss', cliff: 'rock' },
    patch: [0.14, 0.02, 0.14], cliff: [0.6, 0.8], scale: [1, 1.4, 2.4, 1], wet: 0.3, flood: [0.14, 0.12, 0.3],
  },
  rocks: { style: 'granite', cover: 'moss', coverAmount: 0.85, layout: 'boulders', stage: 6, density: 0.6 },
  grass: { species: 'meadow', follow: 'patch', density: 0.45, height: 0.85, clearing: 3.2 },
  plants: { set: 'forest', clearing: 3.8, density: 0.75, maxDist: 36 },
  trees: { species: { spruce: 3, pine: 1.4, birch: 0.5, snag: 0.25 }, inner: 10, radius: 115, spacing: 4.1, coverage: 0.62, corridor: { from: [2, 12], to: [-4, -40], width: 3.6 } },
}
```

### Snowfield with a frozen lake (11 ms)

Trees take `snow` (0..1) and `saplings: false` (snowed-over saplings look like white pegs).

```js
{
  preset: 'golden', shadowRadius: 26,
  sky: { sunDir: [-0.7, 0.2, -0.35], sun: [3.4, 2.35, 1.6], ambSky: [0.34, 0.44, 0.72], snow: 0.95, lakes: 0, plain: [0.66, 0.7, 0.78], plainB: [0.46, 0.49, 0.56] },
  terrain: {
    size: 500, inner: 30,
    height: `float fxHeight(vec2 p){
      float d = (length((p - vec2(-1.0, -13.0)) / vec2(19.0, 14.0)) - 1.0) * 14.0 + 3.4 * tfbm(p * 0.09, 4);
      float ring = tstage(p, 34.0, 150.0);
      return mix(-0.04, 0.5 + 0.45 * tfbm(p * 0.07, 5) + ring * ring * 44.0 * tridge(p * 0.009, 7), smoothstep(-0.4, 4.5, d)); }`,
    layers: { base: 'snow', patch: 'ice', cliff: 'rock' },
    patch: [0.045, -0.16, 0.04], cliff: [0.6, 0.82], scale: [1.3, 2.2, 3, 1], macro: 0.07,
  },
  rocks: { style: 'slate', cover: 'snow', coverAmount: 0.8, layout: 'ridge', stage: 8 },
  grass: { species: 'tundra', density: 0.16, clearing: 4 },
  trees: { species: { spruce: 5, pine: 0.7 }, snow: 0.68, saplings: false, inner: 24, radius: 190, corridor: { from: [2, 14], to: [-4, -70], width: 14 } },
}
```

### Proving ground at dusk (10 ms)

```js
{
  preset: 'dusk', sky: { sunDir: [-0.82, 0.14, -0.12], sun: [2.8, 1.35, 0.72], ambSky: [0.14, 0.17, 0.32], exposure: 1.3 }, shadowRadius: 24,
  terrain: {
    size: 400, inner: 30,
    height: `float fxHeight(vec2 p){ float ring = tstage(p, 24.0, 90.0);
      float slab = 1.0 - smoothstep(10.0, 11.2, max(abs(p.x), abs(p.y)));
      return mix(0.2 * tfbm(p * 0.2, 4) + ring * 10.0 * (0.3 + terode(p * 0.02, 5)), 0.02, slab); }`,
    layers: { base: 'concrete', patch: 'gravel', cliff: 'rock' },
    patch: [0.11, -0.05, 0.1], wet: 0.35, flood: [0.27, 0.13, 0.42],
  },
  props: {
    stage: 6, emit: 0,
    place: [
      { kind: 'container', pos: [-11.5, -9], yaw: 0.35, color: 'blue', stack: 2 },
      { kind: 'tank', pos: [6.5, -13], type: 'horizontal', color: 'white' },
      { kind: 'barrier', pos: [-9, -1.5], yaw: 1.25, count: 4, style: 'hazard' },
      { kind: 'barrel', pos: [-7.2, -6.2], type: 'steel', count: 5, color: 'orange' },
    ],
  },
  rocks: { style: 'granite', layout: 'rubble', density: 0.9, stage: 14 },
}
```

### Moonlit ruins courtyard (11 ms)

```js
{
  preset: 'night', shadowRadius: 24,
  sky: { sunDir: [0.5, 0.46, 0.36], sun: [1.25, 1.6, 2.35], ambSky: [0.09, 0.13, 0.23], exposure: 1.55, galaxy: 0.35 },
  terrain: {
    size: 400, inner: 30,
    height: `float fxHeight(vec2 p){ float ring = tstage(p, 24.0, 110.0);
      float court = smoothstep(7.0, 11.0, max(abs(p.x), abs(p.y + 2.0)));
      return mix(0.01, 0.14 * tfbm(p * 0.13, 4), court) + ring * 11.0 * (0.4 + terode(p * 0.015, 6)); }`,
    layers: { base: 'flagstone', patch: 'soil', cliff: 'rock' }, patch: [0.3, -0.25, 0.1], wet: 0.3,
  },
  props: { layout: 'ruins', stone: 'limestone', cover: 'moss', coverAmount: 0.34, stage: 5 },
  plants: { set: { fern: 0.12, broadleaf: 0.1, shrub: 0.05, forbs: 0.25 }, clearing: [[0, -2, 10.5, 0]] },
  trees: { species: { spruce: 2, oak: 1, birch: 0.5 }, inner: 22, radius: 130, spacing: 4.6, coverage: 0.5 },
}
```

### Coast at night (8 ms)

With water, set `sky: { lakes: 0 }`, and give the far side something to mirror.

```js
{
  preset: 'night', sky: { sunDir: [0.02, 0.3, -0.95], sun: [1.15, 1.45, 2.1], exposure: 1.5, lakes: 0 }, shadowRadius: 36,
  terrain: {
    size: 600, inner: 40,
    height: `float fxHeight(vec2 p){
      float shore = p.x + 16.0 + 8.0 * tfbm(p * 0.035, 4) + 0.45 * max(-p.y - 14.0, 0.0);
      float land = smoothstep(2.0, -13.0, shore);
      return -16.0 + 14.0 * smoothstep(13.0, -3.0, shore) + land * (2.0 + 8.0 * tridge(p * 0.045, 5)) + 1.0 * tfbm(p * 0.13, 4); }`,
    layers: { base: 'gravel', patch: 'grass', cliff: 'rock' }, patch: [0.08, -0.06, 0.08], cliff: [0.7, 0.86], scale: [1.4, 1, 3, 1],
  },
  rocks: { style: 'slate', wet: 0.6, layout: 'none', talus: false, apron: false,
    place: [{ kind: 'boulder', pos: [-13, -0.5, -7], scale: 2.8, variant: 3 }, { kind: 'boulder', pos: [9, -0.8, -24], scale: 2.6, variant: 2 }] },
  water: { kind: 'ocean', wind: [6.5, 3], waveHeight: 0.6, obstacles: [[-13, -7, 2.6, 1.2], [9, -24, 2.4, 1.2]] },
  trees: { species: { pine: 2, spruce: 1 }, center: [-60, -30], radius: 90, inner: 6, coverage: 0.45, shadows: false, mask: (x) => (x < -30 ? 1 : 0) },
}
```

Water `kind` is lake, ocean, river or pond.

## Your own shaders in the world

`#include <worldlight>` (surface, shadowmap, lights, sky, atmos, pbr, camera, noise), prefix the source with
`world.defines`, pass `world.uniforms()`:

```glsl
Surface s = fxTriplanar(MAT_ROCK, p, ng, 1.0, dFdx(p), dFdy(p));   // meshes
Surface s = fxGround(MAT_SOIL, p, ng, 1.0, dpdx, dpdy);             // ground-like
fxRayFootprint(rd, ng, t, dpdx, dpdy);                              // for ray-marched hits
s = fxBlend(a, b, amount);                                          // height-aware blend
float water = fxWet(s, ng, wet, floodLevel);
vec3 col = fxWorldLight(s, p, v, fxSunShadow(p, ng)) + emission;
col = fxAtmos(col, uCamPos, p);                                     // always last
```

Name the material in `materials: [...]` if no item loads it. Materials: rock concrete soil grass moss sand snow
gravel mud basalt ash asphalt metalplate rust bark planks flagstone masonry ice litter. New ones:
`FX.defineMaterial(name, {tile, relief, metal, glsl})` with noise from `<pnoise>` that tiles on [0,1). A shader that
uses `uTime` in a terrain `mod` must declare `uniform float uTime;`.

## World items (plug-ins)

```js
FX.worldItem('name', {
  order: 3,                                   // draw order (terrain is 0, water 9)
  materials: (opts) => ['moss'],              // baked before create()
  create(world, opts) {
    return { drawShadow(world, f) {}, draw(world, f) {}, step(t, dt) {}, reset() {} };
  },
});
```

`draw` renders opaque geometry into `f.scene` with `{ ...f.camera.uniforms(f.width, f.height), ...world.uniforms() }`
and ends with `fxAtmos`. `drawShadow` renders it with `uViewProj: world.shadow.vp`. Deterministic only (`FX.rng`).

Rebuilding a world in one page (tests): `world.water?.dispose(); FX.vegetation.destroy(world); world.destroy();`.
