#version 300 es
// =====================================================================
// nearest.frag - [CHANGED] level 3 effect 2: "nearest corner"
//
// from "ways to color a cube" (the nearest vertex + sharpened rules): every
// corner of a triangle gets ONE color, and each pixel picks its color from
// the corners using its barycentric weights:
//   sharpness 1     -> normal linear blend (smooth)
//   sharpness big   -> the nearest corner wins (flat chunky mosaic)
// it works by raising each weight to the power `sharpness` first, so the
// biggest weight takes over, then dividing so they still add up to 1
//
// where the corner colors come from (menu: "Corner colors"):
//   texture  - the model's texture read at that corner's uv (low poly look)
//   random   - a random rainbow color from the corner's index number. a
//              corner shared by 2 triangles has the same number so it gets
//              the same color in both
//
// uniforms this shader expects (weird.js sets them):
//   uTexture, uHasTexture, uLightDir, uCameraPosition
//   uSharpness       (slider: "Sharpness")
//   uRandomColors    true = random rainbow, false = texture (menu: "Corner colors")
// =====================================================================
precision highp float;

in vec3 vWorldPosition;
in vec3 vWorldNormal;
in vec3 vBary;
flat in vec2 vCornerUV0;
flat in vec2 vCornerUV1;
flat in vec2 vCornerUV2;
flat in vec3 vCornerIds;

uniform sampler2D uTexture;
uniform bool uHasTexture;
uniform vec3 uLightDir;
uniform vec3 uCameraPosition;
uniform float uSharpness;
uniform bool uRandomColors;

out vec4 fragColor;

// [HELP] the common sin-hash trick: a "random" 0..1 that's always the same for the same number
float random(float n) {
  return fract(sin(n * 12.9898) * 43758.5453);
}

// a bright rainbow color, hue goes 0..1 around the color wheel
vec3 rainbow(float hue) {
  return 0.5 + 0.5 * cos(6.2832 * (hue + vec3(0.0, 0.33, 0.67)));
}

vec3 cornerColor(vec2 uv, float id) {
  if (uRandomColors) return rainbow(random(id));
  return uHasTexture ? texture(uTexture, uv).rgb : vec3(0.8);
}

void main() {
  vec3 c0 = cornerColor(vCornerUV0, vCornerIds.x);
  vec3 c1 = cornerColor(vCornerUV1, vCornerIds.y);
  vec3 c2 = cornerColor(vCornerUV2, vCornerIds.z);

  // sharpened weights (rule 2 in the class example): the biggest one takes
  // over as sharpness goes up. max(.., 0.0) like the class code since right
  // on an edge a weight can round to a tiny bit below 0, and pow() of a
  // negative number isn't defined
  vec3 w = pow(max(vBary, 0.0), vec3(uSharpness));
  w /= (w.x + w.y + w.z);
  vec3 surfaceColor = w.x * c0 + w.y * c1 + w.z * c2;

  // the lighting from webgl-cubes-v2: 30% ambient + 70% diffuse
  vec3 normal = normalize(vWorldNormal);
  if (dot(normal, uCameraPosition - vWorldPosition) < 0.0) normal = -normal;
  float brightness = max(dot(normal, normalize(uLightDir)), 0.0);

  fragColor = vec4(surfaceColor * (0.3 + 0.7 * brightness), 1.0);
}
