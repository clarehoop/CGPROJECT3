#version 300 es
// =====================================================================
// weird.vert - [CHANGED] the vertex shader for all 4 level 3 effects
//
// code sources
//   [REUSED] position / normal / texCoord + the matrices are the same as
//            basic.vert from the starter
//   [CHANGED] aBary + the flat corner values are the idea from "ways to
//            color a cube" example 5
//   [NEW]    the extra attribute buffers (aCornerIds, aFlags)
//
// the extra attributes (weird.js fills them in):
//   aBary            (1,0,0), (0,1,0) or (0,0,1) = which corner of the triangle
//                    this vertex is. the gpu blends it so each pixel gets its
//                    barycentric weights
//   aCornerUV0/1/2   the texture coordinates of all 3 corners of the triangle
//   aCornerIds       the 3 corners' vertex index numbers from the OBJ file.
//                    a corner shared by 2 triangles has the same number in both
//   aFlags           x = which half of the model (0 = left, 1 = right)
//                    y = this triangle's index number (0, 1, 2, ...)
// the corner values + flags are passed on "flat" (no blending) so every pixel
// of a triangle gets the same ones
// =====================================================================
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aTexCoord;
layout(location = 3) in vec3 aBary;
layout(location = 4) in vec2 aCornerUV0;
layout(location = 5) in vec2 aCornerUV1;
layout(location = 6) in vec2 aCornerUV2;
layout(location = 7) in vec3 aCornerIds;
layout(location = 8) in vec2 aFlags;

uniform mat4 uModel;
uniform mat4 uView;
uniform mat4 uProjection;
uniform mat3 uNormalMatrix;

out vec3 vWorldPosition;
out vec3 vWorldNormal;
out vec2 vTexCoord;
out vec3 vBary;
flat out vec2 vCornerUV0;
flat out vec2 vCornerUV1;
flat out vec2 vCornerUV2;
flat out vec3 vCornerIds;
flat out vec2 vFlags;

void main() {
  vec4 world = uModel * vec4(aPosition, 1.0);
  vWorldPosition = world.xyz;
  vWorldNormal = uNormalMatrix * aNormal;
  vTexCoord = aTexCoord;
  vBary = aBary;
  vCornerUV0 = aCornerUV0;
  vCornerUV1 = aCornerUV1;
  vCornerUV2 = aCornerUV2;
  vCornerIds = aCornerIds;
  vFlags = aFlags;
  gl_Position = uProjection * uView * world;
}
