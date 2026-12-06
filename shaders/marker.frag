#version 300 es
// marker.frag - [NEW] points are drawn as squares, this cuts them into round
// dots - light color on the outside, white in the middle
precision highp float;

in vec3 vColor;
out vec4 fragColor;

void main() {
  // gl_PointCoord goes from (0,0) to (1,1) across the point's square
  float r = length(gl_PointCoord - 0.5) * 2.0; // 0 in the middle, 1 at the edge
  if (r > 1.0) discard;                        // throw away the corners = a circle
  vec3 color = mix(vec3(1.0), vColor, smoothstep(0.0, 0.7, r));
  fragColor = vec4(color, 1.0);
}
