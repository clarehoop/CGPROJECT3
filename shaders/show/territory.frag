// territory.frag - [CHANGED] scene 3: "growing territory" from the class
// example "ways to color a cube" (rule 6), put on the tower and timed to the beat
// (common.glsl gets glued on the front of this file, see show.js)
//
// how it works
//   every pixel knows its barycentric weights (vBary) - how close it is to
//   each of its triangle's 3 corners. normally it takes the color of the
//   NEAREST corner (biggest weight). but one corner at a time gets to grow:
//       corner k owns every pixel where  weight_k >= 1 - T
//   T goes 0.5 -> 1.0 -> 0.5, so corner k's area grows over the whole
//   triangle and shrinks back. each corner gets 1 bar (4 beats) for its turn
//
// [CHANGED] the corner colors come from the scene palette (cornerColor in common.glsl)

void main() {
  vec3 colors[3] = vec3[3](cornerColor(vCorner0), cornerColor(vCorner1), cornerColor(vCorner2));

  float turns = uBeats / 4.0;                   // one turn per bar
  int k = int(mod(floor(turns), 3.0));          // whose turn it is: 0, 1, 2, 0, ...
  float progress = fract(turns);                // 0 -> 1 during the turn
  float upAndDown = 1.0 - abs(2.0 * progress - 1.0); // 0 -> 1 -> 0
  float T = 0.5 + 0.5 * upAndDown;              // 0.5 -> 1.0 -> 0.5

  vec3 color;
  if (vBary[k] >= 1.0 - T) {
    color = colors[k];                          // inside k's growing territory
  } else if (vBary.x >= vBary.y && vBary.x >= vBary.z) {
    color = colors[0];                          // otherwise the nearest corner wins
  } else if (vBary.y >= vBary.z) {
    color = colors[1];
  } else {
    color = colors[2];
  }

  color *= facing() * (0.75 + 0.5 * uBeat);     // pulse on the beat
  color *= chromeSheen();                       // the chrome texture shows through
  if (isPart(PART_GROUND)) color *= 0.3;
  if (isPart(PART_SLOT)) color *= 0.6;          // the slots are set back so darker

  fragColor = vec4(finish(color), 1.0);
}
