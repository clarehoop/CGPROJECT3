// wireframe.frag - [CHANGED] scene 4: "growing wireframe" from the class
// example "ways to color a cube" (rule 7), put on the tower and timed to the beat
// (common.glsl gets glued on the front of this file, see show.js)
//
// how it works
//   on an edge of a triangle the weight of the opposite corner is 0, so the
//   SMALLEST barycentric weight = how close this pixel is to an edge
//   (0 on an edge, 1/3 in the very middle). pixels closer than `threshold`
//   are drawn as lines. threshold goes 0.02 -> 1/3 -> 0.02 every 8 beats, so
//   the lines get thicker until they fill every triangle, then shrink back
//
// [CHANGED] the lines are neon - their color is the 3 corner colors blended
// by the weights (linear interpolation, rule 1 of the cube example). between
// the lines is the building lit dimly by the floodlights

void main() {
  float cycle = fract(uBeats / 8.0);                // 0 -> 1 every 8 beats
  float upAndDown = 1.0 - abs(2.0 * cycle - 1.0);   // 0 -> 1 -> 0
  // squaring it keeps the lines thin for longer, then they rush to fill
  float threshold = mix(0.02, 1.0 / 3.0, upAndDown * upAndDown);

  float distanceToEdge = min(vBary.x, min(vBary.y, vBary.z));
  // 1 on a line, 0 off it (smoothstep gives a soft edge instead of jaggies)
  float line = 1.0 - smoothstep(threshold * 0.8, threshold, distanceToEdge);

  vec3 lineColor = vBary.x * cornerColor(vCorner0)
                 + vBary.y * cornerColor(vCorner1)
                 + vBary.z * cornerColor(vCorner2);
  lineColor *= 1.3 + 0.8 * uBeat;                   // pulse on the beat

  vec3 between = floodLight(concrete()) * 0.35;
  vec3 color = mix(between, lineColor * facing(), line);
  if (isPart(PART_GROUND)) color *= 0.6;

  fragColor = vec4(finish(color), 1.0);
}
