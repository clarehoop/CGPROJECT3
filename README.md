# Graphics-BLINK: A Festival of Light

A light, color and texture show on 3D models with WebGL2 shaders (no three.js),
ending in a BLINK-style light show on Crosley Tower. CS 5160 Project 3.

## Running it

Run it [here](https://cg-blink.vercel.app/)

## Levels (tabs on the left of the page)

| Tab | What it shows | Graphics concept |
| --- | --- | --- |
| Level 0 | The starter: a model (Spot, Blub or the teapot) with its texture, no lighting | Loading an OBJ, VAOs, texture mapping, orbit camera |
| Level 1 / 2 | Ambient, a directional light, up to 3 point lights and a spotlight, with sliders for every light, the material and the textures | Phong and Blinn-Phong lighting, light falloff, spotlight cone, material shininess, blending two textures, uploaded textures |
| Level 3 | Four unusual shaders you can swap between, each with its own controls: paint the dark, nearest corner, barycentric bands, split lights | One program per effect, compiled on load and swapped with `useProgram`; barycentric coordinates, flat varyings, an extra vertex attribute buffer |
| Level 4 | A light show on Crosley Tower timed to a beat clock (or a song): floodlights, split lights + scanner, growing territory, growing wireframe, ripple. A liquid chrome texture fades in and flows up the tower differently in each scene. Mouse flashlight, click to flash, keys to switch scenes, T toggles the texture | Projection mapping in shaders, barycentric effects, texture mapping with generated texture coordinates and scrolling, Web Audio bass detection, STL loading |

## Files

- `index.html`: page layout, header and controls
- `style.css`: page styling (from my Project 2)
- `ui.js`: level menu, level info and every control (everything saves into `state`)
- `main.js`: loading models and textures, Level 0 and Level 1 / 2 drawing
- `weird.js`: Level 3 (builds the unindexed model and swaps the 4 shaders)
- `show.js`: Level 4 (scenes, beat clock, music, mouse and keys)
- `tower.js`: reads the Crosley Tower STL and gets it ready for the Level 4 shaders
- `helpers.js`, `obj-loader.js`: from the starter, not changed
- `shaders/`: `basic` (Levels 0–2), `marker` (the light dots), `weird/` (Level 3), `show/` (Level 4)
- `models/`: OBJ models, STL tower and textures

## Code sources

This project started from the course starter (`blink-p3-sample`) and the class
examples. Comments in every file mark each part as **[REUSED]**, **[CHANGED]**,
**[NEW]** or **[HELP]** (parts I asked Claude for help with).

| From the starter and class examples | What I changed or added |
| --- | --- |
| Model loading, VAOs, matrices, orbit camera, draw loop (blink-p3-sample) | More models and textures, an uploaded texture, the light, material and texture uniforms |
| `basic.frag` showing only the texture (blink-p3-sample) | Ambient, directional, point and spot lights with Phong / Blinn-Phong, material sliders, two blended textures |
| Diffuse lighting `max(dot(N, L), 0)` + 30% ambient (webgl-cubes-v2) | Used for every light; the ambient amount, directions and colors are sliders |
| Point light + spotlight (the WebGL2 Fundamentals pages the starter links to) | Halfway vector specular, `smoothstep` soft spotlight edge, distance falloff |
| Barycentric coordinates and flat corner values, nearest vertex, wireframe, ripple, growing territory and growing wireframe rules ("Ways to Color a Cube") | Level 3 effects with user controls on the OBJ models; Level 4 versions on the tower timed to the beat |
| Level menu, info panel, controls and Apple-style UI (my Project 2) | Moved into its own file (`ui.js`), new levels and controls |

New for this project: the light position dots, the Level 3 paint-the-dark and
split-lights shaders with the extra vertex attribute buffer, the STL tower with
its parts guessed from height and facing, the five Level 4 scenes, the beat clock,
music upload with bass detection, and the mouse flashlight.

## Credits

- **Spot** (`spot.obj`, `spot_texture.png`) and **Blub** (`blub.obj`, `blub_texture.png`): by Keenan Crane,
  released into the public domain. From [Keenan's 3D Model Repository](https://www.cs.cmu.edu/~kmcrane/Projects/ModelRepository/).
- **Utah teapot** (`teapot.obj`) and **brick texture** (`bricks.png`): from the University of Utah
  [CS 4600](https://graphics.cs.utah.edu/courses/cs4600/fall2026/?prj=4) Project 4 materials
  (Cem Yuksel). The teapot is Martin Newell's 1975 Utah teapot.
- **gl-matrix**: Brandon Jones and Colin MacKenzie IV, MIT license (see the header of `lib/gl-matrix-min.js`).
- **Crosley Tower** (`crosley_tower.stl`): the University of Cincinnati's Crosley Tower, from
  [Printables: UC Crosley Tower](https://www.printables.com/model/811090-uc-crosley-tower).
  Used as the building for the Level 4 light show (`tower.js` turns it Y-up, scales it and splits its triangles).
