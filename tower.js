// =====================================================================
// tower.js - [NEW] builds the level 4 building from an STL model of
// Crosley Tower (UC) + a plaza for it to stand on
//
// what's in this file:
//   the mesh builder (collects triangles the way show.vert wants them)
//   the plaza
//   turning the STL into the tower
//   guessing which part of the building each triangle is
//   splitting big triangles into small ones
//   reading the STL file
//
// code sources
//   [CHANGED] giving every triangle its own 3 vertices + barycentric
//            (1,0,0) (0,1,0) (0,0,1) is from "ways to color a cube" example 5,
//            I just do it to a much bigger mesh
//   [NEW]    the plaza grid, guessing the parts, the left / right flag
//   [HELP]   I asked claude how to read a binary STL file and how to cut
//            the long skinny triangles into smaller ones (splitting the
//            longest edge in half until they're small enough)
//
// why not just draw the STL as it is?
//   the level 4 shaders need things an STL doesn't have (see show.vert):
//     bary          which corner of its triangle each vertex is
//     corner0/1/2   all 3 corners of the triangle, on every vertex
//     flags         x = which part of the building, y = left or right half
//   the barycentric trick only works if NO vertex is shared between
//   triangles (a shared corner would need a different bary in each one), so
//   every triangle gets its own 3 vertices and we draw with gl.drawArrays
// =====================================================================

export const TOWER_HEIGHT = 2.6;

// which part of the building - has to match the #defines in common.glsl
export const PART = { WALL: 0, SLOT: 1, CAP: 2, EYE: 3, GROUND: 4, FIN: 5 };

const GROUND_SIZE = 8;      // the plaza is 8 x 8
const GROUND_CELL = 0.25;   // size of one grid square on the plaza


// THE MESH BUILDER
// collects the triangles, one array per attribute
function makeMeshBuilder() {
  const mesh = { positions: [], normals: [], uvs: [], bary: [], corner0: [], corner1: [], corner2: [], flags: [] };

  // one triangle = 3 brand new vertices (shared with nothing)
  const BARY = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  function triangle(p, normal, uv, part, side) {
    for (let i = 0; i < 3; i++) {
      mesh.positions.push(...p[i]);
      mesh.normals.push(...normal);
      mesh.uvs.push(...uv[i]);
      mesh.bary.push(...BARY[i]);
      // every vertex carries all 3 corners of its triangle
      mesh.corner0.push(...p[0]);
      mesh.corner1.push(...p[1]);
      mesh.corner2.push(...p[2]);
      mesh.flags.push(part, side);
    }
  }

  // the plaza: a flat square cut into a grid, 2 triangles per square, facing up
  function plaza() {
    const half = GROUND_SIZE / 2;
    const cells = GROUND_SIZE / GROUND_CELL;
    const point = (i, j) => [-half + i * GROUND_CELL, 0, half - j * GROUND_CELL];
    const up = [0, 1, 0];
    const uv = (p) => [p[0], p[2]];
    for (let j = 0; j < cells; j++) {
      for (let i = 0; i < cells; i++) {
        const a = point(i, j), b = point(i + 1, j), c = point(i + 1, j + 1), d = point(i, j + 1);
        triangle([a, b, c], up, [a, b, c].map(uv), PART.GROUND, 0.5);
        triangle([a, c, d], up, [a, c, d].map(uv), PART.GROUND, 0.5);
      }
    }
  }

  // everything as Float32Arrays so it's ready for the gpu
  function toArrays() {
    const result = { vertexCount: mesh.positions.length / 3 };
    for (const name in mesh) result[name] = new Float32Array(mesh[name]);
    return result;
  }

  return { triangle, plaza, toArrays };
}


// THE TOWER FROM THE STL
// the STL is just triangles in millimeters with Z pointing up, no parts and no
// texture coordinates, so:
//   1. turn it so Y is up and scale it to TOWER_HEIGHT
//   2. cut every big triangle into smaller ones (the walls are long skinny
//      triangles, which made the barycentric effects look like a few giant stripes)
//   3. guess what part of the building each triangle is
const MAX_EDGE = 0.075;             // cut triangles until no edge is longer than this
const CAP_START = 500 / 584.2;      // the tops start ~500mm up the 584mm model
const FACADE = 145 / 584.2;         // walls this far out are the outside walls

export function buildTowerFromSTL(arrayBuffer) {
  const { triangle, plaza, toArrays } = makeMeshBuilder();
  const triangles = readSTL(arrayBuffer);

  // scale so the tallest point (biggest z) ends up at TOWER_HEIGHT
  let maxZ = 0;
  for (const t of triangles) for (const p of t) maxZ = Math.max(maxZ, p[2]);
  const s = TOWER_HEIGHT / maxZ;
  // z-up -> y-up: (x, y, z) becomes (x, z, -y). it's a rotation so the
  // triangles still face outward
  const toYUp = (p) => [p[0] * s, p[2] * s, -p[1] * s];

  for (const t of triangles) {
    const p = t.map(toYUp);
    // the normal = cross product of two edges (like the starter's obj loader)
    const c = cross(subtract(p[1], p[0]), subtract(p[2], p[0]));
    const length = Math.hypot(...c);
    if (length < 1e-12) continue; // skip broken triangles with no area
    const normal = c.map((v) => v / length);

    const center = [0, 1, 2].map((k) => (p[0][k] + p[1][k] + p[2][k]) / 3);
    const part = guessPart(center, normal);
    // which half: left (x < 0), right, or 0.5 for the middle
    const side = Math.abs(center[0]) < 0.05 ? 0.5 : (center[0] < 0 ? 0 : 1);

    // texture coordinates: just wrap the walls with x + z across and y up
    const uv = (v) => [v[0] + v[2], v[1]];
    splitTriangle(p, (small) => triangle(small, normal, small.map(uv), part, side));
  }

  plaza();
  return toArrays();
}

// guess which part of the building a triangle is from how high it is and
// which way it faces
function guessPart(center, normal) {
  const h = center[1] / TOWER_HEIGHT;                  // 0 at the bottom, 1 at the top
  const facesSideways = Math.abs(normal[1]) < 0.2;     // a wall, not a floor/ceiling
  const straightOn = Math.max(Math.abs(normal[0]), Math.abs(normal[2])) > 0.97;

  if (h > CAP_START) {
    // up top, the only walls that aren't straight are the insides of the round holes
    return facesSideways && !straightOn ? PART.EYE : PART.CAP;
  }
  if (!facesSideways) return PART.FIN;                 // ledges + their undersides
  // how far out this wall is in the direction it faces
  const out = Math.abs(normal[0]) > Math.abs(normal[2]) ? Math.abs(center[0]) : Math.abs(center[2]);
  return out >= FACADE * TOWER_HEIGHT ? PART.WALL : PART.SLOT;
}

// cut a triangle in half across its longest edge, again and again, until all
// its edges are short enough. `add` gets called with each small triangle
function splitTriangle(p, add) {
  const lengths = [distance(p[0], p[1]), distance(p[1], p[2]), distance(p[2], p[0])];
  const longest = Math.max(...lengths);
  if (longest <= MAX_EDGE) {
    add(p);
    return;
  }
  // a -> b is the longest edge, m is its middle
  const k = lengths.indexOf(longest);
  const a = p[k], b = p[(k + 1) % 3], c = p[(k + 2) % 3];
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  splitTriangle([a, m, c], add); // both halves keep the same corner order so they face the same way
  splitTriangle([m, b, c], add);
}

// a binary STL is: 80 byte header, then how many triangles, then 50 bytes per
// triangle (a normal, 3 corners, and 2 bytes nobody uses)
function readSTL(arrayBuffer) {
  const data = new DataView(arrayBuffer);
  const count = data.getUint32(80, true); // true = little endian
  if (84 + count * 50 !== arrayBuffer.byteLength) {
    throw new Error('crosley_tower.stl is not a binary STL file (only binary STL works).');
  }
  const triangles = [];
  for (let i = 0; i < count; i++) {
    const start = 84 + i * 50 + 12; // + 12 skips the normal, I work out my own
    const corners = [];
    for (let v = 0; v < 3; v++) {
      const x = data.getFloat32(start + v * 12, true);
      const y = data.getFloat32(start + v * 12 + 4, true);
      const z = data.getFloat32(start + v * 12 + 8, true);
      corners.push([x, y, z]);
    }
    triangles.push(corners);
  }
  return triangles;
}

// small vector helpers
const subtract = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
