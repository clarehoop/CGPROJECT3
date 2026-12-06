#version 300 es
// marker.vert - [NEW] draws each light as one dot (gl.POINTS) so you can see
// where the lights are while you move them around
layout(location = 0) in vec3 aPosition; // light position (world space)
layout(location = 1) in vec3 aColor;    // light color

uniform mat4 uView;
uniform mat4 uProjection;
uniform float uPointSize;  // size in pixels at distance 1 (scaled by DPR in main.js)

out vec3 vColor;

void main() {
  vColor = aColor;
  gl_Position = uProjection * uView * vec4(aPosition, 1.0);
  // dividing by w makes lights farther away get smaller dots (perspective)
  gl_PointSize = uPointSize / gl_Position.w;
}
