// ripple.frag - [CHANGED] scene 5: "ripple" from the class example "ways to
// color a cube" (rule 5), put on the tower and timed to the beat
// (common.glsl gets glued on the front of this file, see show.js)
//
// how it works
//   the smallest barycentric weight is the distance to the nearest edge, so
//   all the pixels with the same value make a smaller triangle inside the
//   triangle (like rings). a sine wave over that distance turns every other
//   ring on, and the rings move inward on the beat.
//   "on" rings blend the corner colors (linear), "off" rings use the nearest corner

void main() {
  vec3 c0 = cornerColor(vCorner0);
  vec3 c1 = cornerColor(vCorner1);
  vec3 c2 = cornerColor(vCorner2);

  float distanceToEdge = min(vBary.x, min(vBary.y, vBary.z)); // 0 at the edge, 1/3 in the middle
  float rings = 3.0;
  float wave = sin(6.2832 * (rings * 3.0 * distanceToEdge - uBeats * 0.5));

  vec3 color;
  if (wave > 0.0) {
    color = vBary.x * c0 + vBary.y * c1 + vBary.z * c2; // linear blend
  } else if (vBary.x >= vBary.y && vBary.x >= vBary.z) {
    color = c0;                                         // nearest corner
  } else if (vBary.y >= vBary.z) {
    color = c1;
  } else {
    color = c2;
  }

  color *= facing() * (0.7 + 0.6 * uBeat);              // pulse on the beat
  color *= chromeSheen();                               // the chrome texture shows through
  if (isPart(PART_GROUND)) color *= 0.3;

  fragColor = vec4(finish(color), 1.0);
}
