// scan.frag - [NEW] scene 2: split lights + scanner
// (common.glsl gets glued on the front of this file, see show.js)
//
// this one uses the extra vertex attribute (vFlags.y, see tower.js): the left
// half of the building is lit from the left in color A and the right half
// from the right in color B. then bright bands scan up the tower on the beat
// and the window fins bounce like a music equalizer

void main() {
  vec3 surfaceColor = concrete();
  vec3 normal = normalize(vNormal);

  // diffuse lighting like webgl-cubes-v2, one light per half
  vec3 fromLeft = normalize(vec3(-1.0, 0.4, 0.6));
  vec3 fromRight = normalize(vec3(1.0, 0.4, 0.6));

  vec3 color = surfaceColor * 0.04; // a tiny bit of ambient
  if (vFlags.y < 0.25) {            // left half
    color += surfaceColor * uColorA * max(dot(normal, fromLeft), 0.0) * 1.3;
  } else if (vFlags.y > 0.75) {     // right half
    color += surfaceColor * uColorB * max(dot(normal, fromRight), 0.0) * 1.3;
  } else {                          // the middle + ground get a bit of both
    color += surfaceColor * mix(uColorA, uColorB, 0.5) * 0.4 * facing();
  }

  // scanner: 5 bright bands moving up the tower, one band every 2 beats
  float h = height01(vLocal);
  float band = smoothstep(0.80, 0.97, fract(h * 5.0 - uBeats * 0.5));
  if (!isPart(PART_GROUND)) color += band * uColorC * surfaceColor * 1.6;

  // equalizer: the fins are cut into columns, each column gets a random
  // height every beat and lights up the fins below it
  if (isPart(PART_FIN)) {
    float column = floor((vLocal.x + vLocal.z) * 6.0);
    float level = 0.2 + 0.6 * random(vec3(column, floor(uBeats), 0.0)) * (0.5 + 0.5 * uBeat) + 0.3 * uEnergy;
    if (h < level) color = mix(uColorA, uColorC, h / level) * 1.6;
  }

  fragColor = vec4(finish(color), 1.0);
}
