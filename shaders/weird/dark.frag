#version 300 es
// =====================================================================
// dark.frag - [NEW] level 3 effect 1: "paint the dark"
//
// the model is lit like normal (texture + the class lighting), but every
// pixel that comes out darker than the threshold gets painted the color you
// picked instead. so the shadows (and dark spots on the texture) turn neon.
// spin the light and the painted parts move around the model
//
// uniforms this shader expects (weird.js sets them):
//   uTexture, uHasTexture   the model's texture
//   uLightDir               direction toward the light (from the angle slider)
//   uCameraPosition         where the viewer is
//   uDarkColor              the paint color            (slider: "Paint color")
//   uDarkThreshold          how dark counts as "dark"   (slider: "Darkness cutoff")
// =====================================================================
precision highp float;

in vec3 vWorldPosition;
in vec3 vWorldNormal;
in vec2 vTexCoord;

uniform sampler2D uTexture;
uniform bool uHasTexture;
uniform vec3 uLightDir;
uniform vec3 uCameraPosition;
uniform vec3 uDarkColor;
uniform float uDarkThreshold;

out vec4 fragColor;

void main() {
  vec3 surfaceColor = uHasTexture ? texture(uTexture, vTexCoord).rgb : vec3(0.8);

  // the lighting from webgl-cubes-v2: 30% ambient + 70% diffuse
  vec3 normal = normalize(vWorldNormal);
  if (dot(normal, uCameraPosition - vWorldPosition) < 0.0) normal = -normal; // see the inside of the teapot too
  float brightness = max(dot(normal, normalize(uLightDir)), 0.0);
  vec3 color = surfaceColor * (0.3 + 0.7 * brightness);

  // how bright the pixel looks to our eyes (green looks brightest, blue darkest)
  float howBright = dot(color, vec3(0.299, 0.587, 0.114));

  // dark pixel -> paint it. smoothstep gives a thin soft edge instead of jaggies
  float paint = 1.0 - smoothstep(uDarkThreshold - 0.02, uDarkThreshold + 0.02, howBright);
  color = mix(color, uDarkColor, paint);

  fragColor = vec4(color, 1.0);
}
