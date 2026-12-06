// flood.frag - [NEW] scene 1: the concrete lit up by 3 colored floodlights
// (floodLight() in common.glsl) + a beam that sweeps back and forth
// (common.glsl gets glued on the front of this file, see show.js)

void main() {
  vec3 surfaceColor = concrete();
  vec3 color = floodLight(surfaceColor);

  // a tall beam sliding left and right across the tower.
  // exp(-x*x) is a bump that's 1 in the middle and fades out to the sides
  float beamX = 0.7 * sin(uTime * 0.9);
  float x = (vLocal.x - beamX) * 7.0;
  float beam = exp(-x * x);
  if (!isPart(PART_GROUND)) color += surfaceColor * uColorC * beam * 0.9 * facing();

  fragColor = vec4(finish(color), 1.0);
}
