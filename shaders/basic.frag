#version 300 es
// =====================================================================
// basic.frag - picks the color of every pixel of the model (levels 0, 1 + 2)
//
// what's in this file:
//   inputs + uniforms (texture, lights, material)
//   lightFrom() - diffuse + specular from one light
//   main() - texture color, then ambient + sun + point lights + spotlight
//
// code sources
//   [REUSED] from the project 3 starter: the inputs (vTexCoord, vWorldNormal,
//            vWorldPosition), uTexture / uHasTexture / uFallbackColor, fragColor
//   [CHANGED] webgl-cubes-v2 had diffuse lighting:
//              brightness = max(dot(normal, lightDirection), 0.0)
//            plus 30% ambient. I kept that exact line for every light, but the
//            ambient amount, light direction and colors are now sliders
//   [CHANGED] point light + spotlight follow the webgl2fundamentals pages the
//            starter links to (halfway vector for specular, smoothstep between
//            an inner and outer limit for the spotlight)
//   [NEW]    the phong / blinn-phong switch, distance fade on point lights,
//            material sliders, and blending two textures
//   [HELP]   I asked claude to explain the difference between phong and
//            blinn-phong and how to do a soft spotlight edge, then wrote it
//            the same way as the class examples
//
// all the lighting happens in WORLD space since the vertex shader already
// gives us the world position and world normal of this pixel
// =====================================================================
precision highp float;

in vec2 vTexCoord;
in vec3 vWorldNormal;   // gets shorter when it's interpolated so normalize() it before using
in vec3 vWorldPosition;

// texture
uniform sampler2D uTexture;   // texture A (texture unit 0)
uniform sampler2D uTexture2;  // texture B (texture unit 1)
uniform bool uHasTexture;     // false if the model has no texture coordinates
uniform vec3 uFallbackColor;  // used when uHasTexture is false
uniform bool uUseTexture;     // false = paint the model one color (uBaseColor)
uniform vec3 uBaseColor;
uniform float uTextureBlend;  // 0 = all A, 1 = all B
uniform float uTextureScale;  // how many times the texture repeats
uniform float uTime;          // seconds (from the starter, not used yet)

// lights - main.js already multiplies each color by its intensity slider
uniform bool uLighting;       // false on level 0 (texture only like the starter)
uniform vec3 uCameraPosition; // where the viewer is, needed for the shiny highlight
uniform vec3 uAmbientColor;   // light that comes from everywhere

uniform bool uDirEnabled;     // the "sun"
uniform vec3 uDirToLight;     // direction from the surface toward the sun
uniform vec3 uDirColor;

#define MAX_POINT_LIGHTS 3
uniform int uPointCount;      // how many point lights are on
uniform vec3 uPointPosition[MAX_POINT_LIGHTS];
uniform vec3 uPointColor[MAX_POINT_LIGHTS];

uniform bool uSpotEnabled;
uniform vec3 uSpotPosition;
uniform vec3 uSpotDirection;  // which way the spotlight points
uniform vec3 uSpotColor;
uniform float uSpotOuterLimit; // cos(cone angle) - outside this there's no light
uniform float uSpotInnerLimit; // cos(smaller angle) - inside this it's full light

// material
uniform float uKd;            // diffuse strength (the matte part)
uniform float uKs;            // specular strength (the shiny highlight)
uniform float uShininess;     // small = big soft highlight, big = tiny sharp one
uniform bool uMetallic;       // metal highlights are the surface color, not white
uniform bool uBlinn;          // true = blinn-phong, false = phong

out vec4 fragColor;

// diffuse + specular from ONE light
//   lightDirection = from this pixel toward the light (length 1)
//   normal, toCamera = length 1 too
vec3 lightFrom(vec3 lightDirection, vec3 lightColor, vec3 normal, vec3 toCamera, vec3 surfaceColor) {
  // diffuse - same line as webgl-cubes-v2
  // 1 = facing the light, 0 = sideways, negative (facing away) gets clamped to 0
  float brightness = max(dot(normal, lightDirection), 0.0);

  // specular - only on the side the light actually hits
  float specular = 0.0;
  if (brightness > 0.0) {
    if (uBlinn) {
      // blinn-phong: the halfway vector is between the light and the camera.
      // when it lines up with the normal the reflection goes into your eye
      vec3 halfVector = normalize(lightDirection + toCamera);
      specular = pow(max(dot(normal, halfVector), 0.0), uShininess);
    } else {
      // phong: bounce the light off the surface and compare it to the camera
      vec3 reflected = reflect(-lightDirection, normal);
      specular = pow(max(dot(reflected, toCamera), 0.0), uShininess);
    }
  }
  vec3 highlightColor = uMetallic ? surfaceColor : vec3(1.0);

  return lightColor * (uKd * brightness * surfaceColor + uKs * specular * highlightColor);
}

void main() {
  // surface color: texture A and B blended, or just one color
  vec3 surfaceColor;
  if (!uHasTexture) {
    surfaceColor = uFallbackColor;
  } else if (uUseTexture) {
    vec2 uv = vTexCoord * uTextureScale;
    surfaceColor = mix(texture(uTexture, uv).rgb, texture(uTexture2, uv).rgb, uTextureBlend);
  } else {
    surfaceColor = uBaseColor;
  }

  // level 0 - no lighting
  if (!uLighting) {
    fragColor = vec4(surfaceColor, 1.0);
    return;
  }

  vec3 normal = normalize(vWorldNormal);
  vec3 toCamera = normalize(uCameraPosition - vWorldPosition);
  // backface culling is off (the teapot is open) so sometimes we see the
  // inside of a surface. flip the normal there so the inside gets lit too
  if (dot(normal, toCamera) < 0.0) normal = -normal;

  // ambient - like the 0.3 in webgl-cubes-v2 so shadows aren't pure black
  vec3 color = uAmbientColor * surfaceColor;

  // sun - same direction everywhere and doesn't fade
  if (uDirEnabled) {
    color += lightFrom(normalize(uDirToLight), uDirColor, normal, toCamera, surfaceColor);
  }

  // point lights - shine every way from one spot and fade with distance
  for (int i = 0; i < MAX_POINT_LIGHTS; i++) {
    if (i >= uPointCount) break;
    vec3 toLight = uPointPosition[i] - vWorldPosition;
    float distance = length(toLight);
    float fade = 1.0 / (1.0 + 0.35 * distance * distance); // [NEW] farther = dimmer
    color += fade * lightFrom(toLight / distance, uPointColor[i], normal, toCamera, surfaceColor);
  }

  // spotlight - a point light that only lights inside a cone
  if (uSpotEnabled) {
    vec3 toLight = uSpotPosition - vWorldPosition;
    float distance = length(toLight);
    vec3 lightDirection = toLight / distance;
    // how close this pixel is to the middle of the cone (1 = dead center)
    float dotFromDirection = dot(-lightDirection, normalize(uSpotDirection));
    // 0 outside the cone, 1 in the middle, smooth in between so the edge is soft
    float inLight = smoothstep(uSpotOuterLimit, uSpotInnerLimit, dotFromDirection);
    float fade = 1.0 / (1.0 + 0.15 * distance * distance);
    color += inLight * fade * lightFrom(lightDirection, uSpotColor, normal, toCamera, surfaceColor);
  }

  fragColor = vec4(color, 1.0);
}
