#version 300 es
// =====================================================================
// bands.frag - [CHANGED] level 3 effect 3: "barycentric bands"
//
// from "ways to color a cube" (the wireframe + bands rules): pixels get a
// different color depending on which RANGE their barycentric weights are in
//   the smallest weight = how close the pixel is to an edge of its triangle
//   (0 right on an edge, 1/3 in the very middle). I multiply by 3 so it's 0..1
//     distance < line width                 -> the line color (a wireframe)
//     every other ring after that (rings)   -> the ring color
//     the rest                              -> the normal lit texture
//   "move the rings" slides the rings inward over time
//
// uniforms this shader expects (weird.js sets them):
//   uTexture, uHasTexture, uLightDir, uCameraPosition, uTime
//   uLineColor, uLineWidth     (sliders: "Line color", "Line width")
//   uRingColor, uRingCount     (sliders: "Ring color", "Rings")
//   uRingSpeed                 0 = still, 1 = moving (checkbox: "Move the rings")
// =====================================================================
precision highp float;

in vec3 vWorldPosition;
in vec3 vWorldNormal;
in vec2 vTexCoord;
in vec3 vBary;

uniform sampler2D uTexture;
uniform bool uHasTexture;
uniform vec3 uLightDir;
uniform vec3 uCameraPosition;
uniform float uTime;
uniform vec3 uLineColor;
uniform float uLineWidth;
uniform vec3 uRingColor;
uniform float uRingCount;
uniform float uRingSpeed;

out vec4 fragColor;

void main() {
  vec3 surfaceColor = uHasTexture ? texture(uTexture, vTexCoord).rgb : vec3(0.8);

  // the lighting from webgl-cubes-v2: 30% ambient + 70% diffuse
  vec3 normal = normalize(vWorldNormal);
  if (dot(normal, uCameraPosition - vWorldPosition) < 0.0) normal = -normal;
  float light = 0.3 + 0.7 * max(dot(normal, normalize(uLightDir)), 0.0);

  // 0 on an edge, 1 in the middle of the triangle
  float toEdge = 3.0 * min(vBary.x, min(vBary.y, vBary.z));

  vec3 color = surfaceColor * light;
  if (toEdge < uLineWidth) {
    color = uLineColor;                                    // wireframe lines glow (no shading)
  } else if (uRingCount > 0.0) {
    float ring = floor(toEdge * uRingCount - uTime * uRingSpeed);
    if (mod(ring, 2.0) == 1.0) color = uRingColor * light; // every other ring
  }

  fragColor = vec4(color, 1.0);
}
