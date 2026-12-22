![VFX Forge: fifteen effects made with code](docs/images/banner.jpg)

# VFX Forge

Fifteen real-time visual effects for the browser, written from scratch in WebGL2 and GLSL. Every flame, cloud, rock,
tree and sky is computed by shaders. There are no image textures, no 3D model files and no libraries.

**[Watch all fifteen](https://kevintngo.github.io/vfx-forge/)** as videos, on any device. To run them live, see the quick start.

![Eight of the effects in motion](docs/images/preview.webp)

> **Photosensitivity warning:** several effects contain bright flashes.

## Quick start

```bash
git clone --single-branch https://github.com/kevintngo/vfx-forge.git
cd vfx-forge
```

Open `index.html` in a desktop browser with WebGL2. There is nothing to install or build. To use a local server
instead:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`. A single effect opens at `index.html?effect=meteor`.

`--single-branch` skips the website's videos, about 220 MB on the `gh-pages` branch.

The scenes are heavy and need a strong graphics chip. If one runs slowly, lower the quality in the bottom bar.

## Effects

<table>
<tr>
<td width="33%" valign="top"><img src="renders/stills/meteor.jpg" alt="Meteor strike"><br><b>Meteor strike</b><br>A bolide burns into a golden-hour valley and raises a leaning mushroom cloud over a molten crater.</td>
<td width="33%" valign="top"><img src="renders/stills/blackhole.jpg" alt="Singularity"><br><b>Singularity</b><br>A black hole tears a passing moonlet apart and splits the ground below.</td>
<td width="33%" valign="top"><img src="renders/stills/lightning.jpg" alt="Thunderstrike"><br><b>Thunderstrike</b><br>Branching strokes light the cloud deck and the rain, and set a dead tree burning.</td>
</tr>
<tr>
<td width="33%" valign="top"><img src="renders/stills/fire.jpg" alt="Inferno"><br><b>Inferno</b><br>An iron brazier burns in a moonlit ruin, with combustion simulated in 3-D.</td>
<td width="33%" valign="top"><img src="renders/stills/frost.jpg" alt="Frost nova"><br><b>Frost nova</b><br>Frost spreads over a frozen lake under an aurora. Crystals burst through the ice, then shatter.</td>
<td width="33%" valign="top"><img src="renders/stills/explosion.jpg" alt="Detonation"><br><b>Detonation</b><br>A fuel charge on a wet pad: burning gas, black soot and flying fragments.</td>
</tr>
<tr>
<td width="33%" valign="top"><img src="renders/stills/water.jpg" alt="Depth charge"><br><b>Depth charge</b><br>A charge bursts in a moonlit bay and throws up a column of white water.</td>
<td width="33%" valign="top"><img src="renders/stills/smoke.jpg" alt="Signal"><br><b>Signal</b><br>Two colors of smoke in one simulated gas, torn over by a helicopter.</td>
<td width="33%" valign="top"><img src="renders/stills/portal.jpg" alt="Arcane portal"><br><b>Arcane portal</b><br>Carved sigils wake and a ring of sparks opens a window into another world.</td>
</tr>
<tr>
<td width="33%" valign="top"><img src="renders/stills/autocannon.jpg" alt="Autocannon"><br><b>Autocannon</b><br>A twin-barrel turret with muzzle gas, tracers, bouncing brass and chipped stone.</td>
<td width="33%" valign="top"><img src="renders/stills/teleport.jpg" alt="Teleport"><br><b>Teleport</b><br>A cargo crate is written into being in a column of twisting light.</td>
<td width="33%" valign="top"><img src="renders/stills/shield.jpg" alt="Aegis shield"><br><b>Aegis shield</b><br>An energy dome weathers shellfire, tears open, then knits shut.</td>
</tr>
<tr>
<td width="33%" valign="top"><img src="renders/stills/warp.jpg" alt="Warp jump"><br><b>Warp jump</b><br>A starship jumps away from a planet and returns through a rift.</td>
<td width="33%" valign="top"><img src="renders/stills/beam.jpg" alt="Ion cannon"><br><b>Ion cannon</b><br>An orbital beam melts a crater into a desert outpost at dusk.</td>
<td width="33%" valign="top"><img src="renders/stills/blades.jpg" alt="Blade dance"><br><b>Blade dance</b><br>Three swords fight on their own in a moonlit bamboo grove.</td>
</tr>
</table>

## Controls

| Input | Action |
| --- | --- |
| Drag, or Shift + arrow keys | Orbit |
| Scroll, or + and - | Zoom |
| 0 | Reset the view |
| Left and right arrow keys | Previous and next effect |
| Space | Pause |
| R | Restart |
| S | Save an image |
| H | Hide the controls |
| F | Full screen |

## What is inside

- **Fluid simulation:** a 3-D gas solver with combustion, soot, buoyancy and turbulence, running on the GPU.
- **Volume rendering:** ray-marched fire, smoke and clouds with self-shadowing.
- **Worlds:** eroded terrain, layered materials, fractured rock, grass, trees, water and a physically based sky.
- **Particles:** GPU sparks, debris and spray with motion blur.
- **Camera:** HDR, bloom, film tone mapping, depth of field and temporal antialiasing.
- **Repeatable:** effects use fixed time steps and seeded randomness, so a moment can be rendered again.

## Project layout

```text
index.html      gallery and viewer
engine/         renderer, fluid solver, world tools and post-processing
effects/        one file per effect
tools/          still and video renderer
docs/           guides
renders/stills/ gallery images
```

## Make your own

The [engine guide](docs/ENGINE.md) covers writing an effect and rendering stills and video. The
[world guide](docs/WORLD.md) covers terrain, materials, plants, water and skies.

## License

[MIT](LICENSE) © 2026 Kevin Ngo
