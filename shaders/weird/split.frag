#version 300 es
// =====================================================================
// split.frag - [NEW] level 3 effect 4: "split lights"
//
// uses the extra vertex attribute buffer aFlags (see weird.vert / weird.js):
// every triangle is in group A or group B. group A is only lit by a light
// from the LEFT in color A, group B only by a light from the RIGHT in color B.
// how the groups are picked (menu: "Split by"):
//   0 = left / right half of the model    (vFlags.x)
//   1 = every other triangle               (vFlags.y = triangle number, even / odd)
//   2 = random triangles                   (random from the triangle number)
//
// uniforms this shader expects (weird.js sets them):
//   uTexture, uHasTexture, uLightDir, uCameraPosition
//   uColorA, uColorB   (sliders: "Light A color", "Light B color")
//   uSplitMode         0, 1 or 2 (menu: "Split by")
// (the light angle slider turns both lights: B is A mirrored left <-> right)
// =====================================================================
precision highp float;

in vec3 vWorldPosition;
in vec3 vWorldNormal;
in vec2 vTexCoord;
flat in vec2 vFlags;

uniform sampler2D uTexture;
uniform bool uHasTexture;
uniform vec3 uLightDir;
uniform vec3 uCameraPosition;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform int uSplitMode;

out vec4 fragColor;

// [HELP] the common sin-hash trick: a "random" 0..1 that's always the same for the same number
float random(float n) {
  return fract(sin(n * 12.9898) * 43758.5453);
}

void main() {
  vec3 surfaceColor = uHasTexture ? texture(uTexture, vTexCoord).rgb : vec3(0.8);

  // which group is this triangle in?
  bool groupA;
  if (uSplitMode == 0) groupA = vFlags.x < 0.5;                 // left half
  else if (uSplitMode == 1) groupA = mod(vFlags.y, 2.0) < 0.5;  // even triangle numbers
  else groupA = random(vFlags.y) < 0.5;                         // coin flip per triangle

  // light A comes from the left, light B is the same light mirrored to the right
  vec3 fromA = normalize(vec3(-abs(uLightDir.x) - 0.3, uLightDir.y, uLightDir.z));
  vec3 fromB = vec3(-fromA.x, fromA.y, fromA.z);

  vec3 normal = normalize(vWorldNormal);
  if (dot(normal, uCameraPosition - vWorldPosition) < 0.0) normal = -normal;

  // diffuse like webgl-cubes-v2, but each group only sees its own light + color
  vec3 lightDirection = groupA ? fromA : fromB;
  vec3 lightColor = groupA ? uColorA : uColorB;
  float brightness = max(dot(normal, lightDirection), 0.0);
  vec3 color = surfaceColor * lightColor * (0.15 + 0.85 * brightness);

  fragColor = vec4(color, 1.0);
}
