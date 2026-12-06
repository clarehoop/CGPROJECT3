// =====================================================================
// common.glsl - [NEW] shared by every level 4 effect shader
//
// glsl doesn't have #include, so show.js glues the files together:
//     "#version 300 es" + precision + THIS FILE + the effect (flood.frag, ...)
// (so if a shader error gives a line number, it counts from the top of this file)
//
// what's in this file:
//   inputs from show.vert + uniforms every effect can use
//   which part of the building a pixel is on
//   colors - concrete + the chrome texture, the scene palette, a color for each corner
//   lighting - simple class-style shading + 3 colored floodlights
//   finish() - glowing eyes, mouse flashlight, flash
// =====================================================================

in vec3 vWorldPosition;
in vec3 vLocal;          // position on the tower itself (y = 0 at the ground)
in vec3 vNormal;
in vec2 vTexCoord;
in vec3 vBary;           // this pixel's barycentric weights (see show.vert)
flat in vec3 vCorner0;   // the 3 corners of this pixel's triangle
flat in vec3 vCorner1;
flat in vec3 vCorner2;
flat in vec2 vFlags;     // x = part of the building, y = 0 left half / 1 right half / 0.5 middle

// show.js sets these every frame
uniform float uTime;        // seconds
uniform float uBeats;       // beats since the show started (goes up by 1 every beat)
uniform float uBeat;        // 1 right on the beat, fades to 0 before the next one
uniform float uEnergy;      // how loud the bass is 0..1 (0 if no music)
uniform float uFlash;       // 1 right after a scene change or click, fades to 0
uniform vec3 uColorA;       // the scene's 3 colors
uniform vec3 uColorB;
uniform vec3 uColorC;
uniform vec3 uCameraPosition;
uniform vec2 uMouse;        // mouse in canvas pixels (y = 0 at the bottom like gl_FragCoord)
uniform float uMouseOn;     // 0 or 1
uniform float uMouseRadius; // flashlight size in pixels
uniform float uTowerHeight;
uniform sampler2D uTexture;    // [NEW] the liquid chrome texture (models/chrome.jpg)
uniform float uTextureAmount;  // 0 = plain concrete, 1 = all chrome (changes per scene)
uniform vec2 uTextureScroll;   // slides the texture up the tower with the beat

out vec4 fragColor;


// PARTS OF THE BUILDING
// these numbers have to match PART in tower.js
#define PART_WALL 0.0
#define PART_SLOT 1.0
#define PART_CAP 2.0
#define PART_EYE 3.0
#define PART_GROUND 4.0
#define PART_FIN 5.0

// floats aren't exact so I check "close to" instead of ==
bool isPart(float part) { return abs(vFlags.x - part) < 0.5; }


// COLORS

// [NEW] the chrome texture on the tower. tower.js gives every vertex a
// texture coordinate (u = x + z around the building, v = height), the 0.6
// makes the image bigger, and the scroll makes it flow like liquid metal
vec3 chrome() {
  return texture(uTexture, vTexCoord * 0.6 + uTextureScroll).rgb;
}

// the color of each part before any light hits it: plain concrete, blended
// toward the chrome texture by uTextureAmount (the plaza + the round holes
// stay plain)
vec3 concrete() {
  if (isPart(PART_GROUND)) return vec3(0.10, 0.11, 0.12);
  if (isPart(PART_EYE)) return vec3(0.02);
  vec3 plain = vec3(0.66, 0.65, 0.62);
  if (isPart(PART_SLOT)) plain = vec3(0.34);
  if (isPart(PART_FIN)) plain = vec3(0.50);
  return mix(plain, chrome() * 1.1, uTextureAmount);
}

// for the scenes that use palette colors instead of concrete(): multiplying
// by the texture gives the colors a shiny metal look
vec3 chromeSheen() {
  if (isPart(PART_GROUND) || isPart(PART_EYE)) return vec3(1.0);
  return mix(vec3(1.0), chrome() * 1.5, uTextureAmount);
}

// 0 at the bottom of the tower, 1 at the top
float height01(vec3 p) { return clamp(p.y / uTowerHeight, 0.0, 1.0); }

// goes A -> B -> C -> back to A as t goes 0 -> 1 (and loops after that)
vec3 palette(float t) {
  t = fract(t) * 3.0;
  if (t < 1.0) return mix(uColorA, uColorB, t);
  if (t < 2.0) return mix(uColorB, uColorC, t - 1.0);
  return mix(uColorC, uColorA, t - 2.0);
}

// [HELP] a "random" number 0..1 that's always the same for the same point.
// it's the common sin-hash trick (claude showed me it) - the big numbers just
// scramble the input so neighbors get totally different answers
float random(vec3 p) {
  return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
}

// [CHANGED] in "ways to color a cube" every corner of the cube had its own
// color. the tower has way too many corners to pick by hand, so each corner
// gets a random spot in the scene palette instead (rounded first so the same
// corner shared by 2 triangles gets the same color). the colors slowly drift
// through the palette with the beat
vec3 cornerColor(vec3 corner) {
  return palette(random(floor(corner * 100.0 + 0.5)) - uBeats * 0.0625);
}


// LIGHTING

// [REUSED] the simple lighting from webgl-cubes-v2: a fixed light direction,
// 30% ambient + 70% diffuse, so the shape of the building still shows
// (here the light comes from where the crowd is standing)
float facing() {
  vec3 lightDirection = normalize(vec3(0.35, 0.55, 1.0));
  float brightness = max(dot(normalize(vNormal), lightDirection), 0.0);
  return 0.3 + 0.7 * brightness;
}

// [CHANGED] 3 colored floodlights sitting on the plaza shining up the walls.
// it's the same blinn-phong as lightFrom() in basic.frag (level 1 + 2), just
// with the lights in fixed spots and colored by the scene
vec3 floodLight(vec3 surfaceColor) {
  vec3 normal = normalize(vNormal);
  vec3 toCamera = normalize(uCameraPosition - vWorldPosition);
  vec3 color = surfaceColor * vec3(0.05, 0.06, 0.10); // ambient: a little blue moonlight

  vec3 lightPosition[3] = vec3[3](vec3(-0.9, 0.05, 1.1), vec3(0.9, 0.05, 1.1), vec3(0.0, 0.05, -1.3));
  vec3 lightColor[3] = vec3[3](uColorA, uColorB, uColorC);
  float boost = 0.8 + 0.7 * uBeat; // the lights punch brighter on every beat

  for (int i = 0; i < 3; i++) {
    // the lights are placed on the tower (vLocal) - that's fine because the
    // tower is only slid down, so directions are the same either way
    vec3 toLight = lightPosition[i] - vLocal;
    float distance = length(toLight);
    vec3 lightDirection = toLight / distance;

    float brightness = max(dot(normal, lightDirection), 0.0);
    vec3 halfVector = normalize(lightDirection + toCamera);
    float specular = brightness > 0.0 ? pow(max(dot(normal, halfVector), 0.0), 32.0) : 0.0;
    float fade = 2.2 / (1.0 + 1.5 * distance * distance); // farther = dimmer

    color += fade * boost * lightColor[i] * (surfaceColor * brightness + 0.25 * specular);
  }
  return color;
}


// LAST TOUCHES
// every effect calls this at the end
vec3 finish(vec3 color) {
  // the round holes ("eyes") in the top glow in time with the beat
  if (isPart(PART_EYE)) color = palette(uBeats * 0.25) * (0.6 + 1.4 * uBeat);

  // mouse flashlight: a soft white circle where the cursor is.
  // gl_FragCoord is this pixel's spot on the screen, so it's just the distance to the mouse
  float d = distance(gl_FragCoord.xy, uMouse) / uMouseRadius;
  color += uMouseOn * concrete() * vec3(1.0, 0.95, 0.85) * 1.6 * exp(-d * d * 2.0);

  // white flash on scene changes and clicks (not on the ground)
  if (!isPart(PART_GROUND)) color = mix(color, vec3(1.0), uFlash * 0.85);
  return color;
}
