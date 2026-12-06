# Graphics-BLINK — Design (10%)

> Due with code Sun Dec 6. Fill this in before coding Level 1.

## Sketch
<!-- drop sketch image in docs/ and link it: ![sketch](sketch.png) -->

## Concept / theme
- Model(s):
- Mood / palette:
- Music (if any):

## How the experience should look / behave
- Level 1 (light + texture + material):
- Level 2 (UI demo):
- Level 3 (weird shaders — each its own fragment shader / program):
- Level 4 (the party — timed or interaction-driven):

## Level 3 technique notes (from class example "Ways to Color a Cube – 5")
- Per-vertex `aBary` = (1,0,0)/(0,1,0)/(0,0,1) → the rasterizer turns it into the fragment's weights (λ0, λ1, λ2).
- `flat` varyings carry per-triangle data unchanged (all 3 vertex colors, a flag, an index…).
- Rules to borrow: nearest vertex, sharpened `pow`, bands, wireframe (`min(b) < t`), ripple / growing territory / growing wireframe (animated with `uTime`).
- **Catch:** the cube draws with `drawArrays` (every triangle has its own 3 vertices). Our starter draws with `drawElements` + `createIndexBuffer`, so vertices are **shared** between triangles. A shared vertex can't be (1,0,0) in one triangle and (0,0,1) in the next → expand `mesh.indices` into unindexed arrays (or use a separate unindexed VAO) and draw with `drawArrays` for the barycentric programs.
- Extra attributes go at new locations (3, 4, …) in `ATTRIB` and `layout(location = N)` in the shader.

## Interactions (copy to the page header later)
| Input | Effect |
|-------|--------|
| Left-drag | Orbit |
| Shift/right-drag | Pan |
| Wheel | Zoom |
| R | Reset view |
