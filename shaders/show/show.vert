#version 300 es
// =====================================================================
// show.vert - [CHANGED] vertex shader for the level 4 tower. every effect
// (flood.frag, territory.frag, ...) uses this same vertex shader
//
// code sources
//   [REUSED] position / normal / texCoord + the model / view / projection
//            matrices are the same as basic.vert from the starter
//   [CHANGED] aBary and the 3 corners are the idea from "ways to color a cube"
//            example 5, so the fragment shader knows where it is inside its
//            triangle and what that triangle's corners are
//   [NEW]    aFlags - an extra attribute buffer so different parts of the
//            building can act differently
//
// the extra attributes (tower.js fills them in):
//   aBary          (1,0,0), (0,1,0) or (0,0,1) = which corner of the triangle
//                  this vertex is. the gpu blends it across the triangle like
//                  any other varying, so each pixel gets its barycentric weights
//   aCorner0/1/2   where all 3 corners of this triangle are. passed on "flat"
//                  (no blending) so every pixel in the triangle gets the same 3
//   aFlags         x = which part of the building, y = left or right half
// =====================================================================
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aTexCoord;
layout(location = 3) in vec3 aBary;
layout(location = 4) in vec3 aCorner0;
layout(location = 5) in vec3 aCorner1;
layout(location = 6) in vec3 aCorner2;
layout(location = 7) in vec2 aFlags;

uniform mat4 uModel;       // only slides the tower down so its middle is at (0,0,0)
uniform mat4 uView;
uniform mat4 uProjection;

out vec3 vWorldPosition;
out vec3 vLocal;           // position on the tower (before sliding it down), y = 0 at the ground
out vec3 vNormal;
out vec2 vTexCoord;
out vec3 vBary;
flat out vec3 vCorner0;
flat out vec3 vCorner1;
flat out vec3 vCorner2;
flat out vec2 vFlags;

void main() {
  vec4 world = uModel * vec4(aPosition, 1.0);
  vWorldPosition = world.xyz;
  vLocal = aPosition;
  vNormal = aNormal;  // sliding doesn't turn anything, so the normal stays the same
  vTexCoord = aTexCoord;
  vBary = aBary;
  vCorner0 = aCorner0;
  vCorner1 = aCorner1;
  vCorner2 = aCorner2;
  vFlags = aFlags;
  gl_Position = uProjection * uView * world;
}
