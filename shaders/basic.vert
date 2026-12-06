#version 300 es
// basic.vert - [REUSED] from the project 3 starter, I didn't change any code.
// moves each vertex into place and passes the world position + normal on to
// basic.frag for the lighting

// the locations are fixed here so main.js can use the same numbers (ATTRIB)
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aTexCoord;

uniform mat4 uModel;         // object space -> world space
uniform mat4 uView;          // world space  -> camera (view) space
uniform mat4 uProjection;    // view space   -> clip space
uniform mat3 uNormalMatrix;  // transforms normals into world space (inverse transpose of uModel)

out vec2 vTexCoord;
out vec3 vWorldNormal;   // for the lighting in basic.frag
out vec3 vWorldPosition; // for the lighting (light + camera directions)

void main() {
  vec4 worldPosition = uModel * vec4(aPosition, 1.0);

  vTexCoord = aTexCoord;
  vWorldNormal = uNormalMatrix * aNormal;
  vWorldPosition = worldPosition.xyz;

  gl_Position = uProjection * uView * worldPosition;
}
