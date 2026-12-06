// =====================================================================
// weird.js - [NEW] level 3: "make it weird" - 4 unusual fragment shaders
// you can swap between, each with its own controls
//
// what's in this file:
//   the effects table (which shader file + which uniforms it expects)
//   setup - compile all 4 programs once when the page loads
//   building the model for level 3 (unindexed + extra attribute buffers)
//   drawing a frame (useProgram the picked effect, set its uniforms)
//
// how it works
//   the assignment says to initialize every shader on load then swap with
//   useProgram, so initWeird() compiles all 4 at the start and drawWeird()
//   just picks one each frame
//   all 4 use the same vertex shader (shaders/weird/weird.vert)
//
// code sources
//   [CHANGED] the barycentric + flat corner values idea is from "ways to color
//            a cube" example 5. that cube is drawn with drawArrays (every
//            triangle has its own 3 vertices) but the starter draws models
//            with drawElements (vertices are shared), so buildWeirdModel()
//            un-shares them. a shared corner can't be (1,0,0) in one triangle
//            and (0,0,1) in the next
//   [NEW]    the 4 effects, the extra flag buffer (left / right half + the
//            triangle's index number)
// =====================================================================

import { createProgram, getUniforms, loadText, createAttributeBuffer } from './helpers.js';
import { state } from './ui.js';

const { mat3, mat4 } = glMatrix;


// THE EFFECTS
// each one: its fragment shader file + the uniforms ONLY it uses + a function
// that sends them from the sliders (`state`, see ui.js)
// (the uniforms every effect uses are in SHARED_UNIFORMS below)
const EFFECTS = {
  dark: {
    file: 'shaders/weird/dark.frag',
    uniforms: ['uDarkColor', 'uDarkThreshold'],
    send(gl, u) {
      gl.uniform3fv(u.uDarkColor, hexToRgb(state.darkColor));
      gl.uniform1f(u.uDarkThreshold, state.darkThreshold);
    },
  },
  nearest: {
    file: 'shaders/weird/nearest.frag',
    uniforms: ['uSharpness', 'uRandomColors'],
    send(gl, u) {
      gl.uniform1f(u.uSharpness, state.sharpness);
      gl.uniform1i(u.uRandomColors, state.cornerColors === 'random' ? 1 : 0);
    },
  },
  bands: {
    file: 'shaders/weird/bands.frag',
    uniforms: ['uLineColor', 'uLineWidth', 'uRingColor', 'uRingCount', 'uRingSpeed'],
    send(gl, u) {
      gl.uniform3fv(u.uLineColor, hexToRgb(state.lineColor));
      gl.uniform1f(u.uLineWidth, state.lineWidth);
      gl.uniform3fv(u.uRingColor, hexToRgb(state.ringColor));
      gl.uniform1f(u.uRingCount, state.ringCount);
      gl.uniform1f(u.uRingSpeed, state.moveRings ? 1 : 0);
    },
  },
  split: {
    file: 'shaders/weird/split.frag',
    uniforms: ['uColorA', 'uColorB', 'uSplitMode'],
    send(gl, u) {
      gl.uniform3fv(u.uColorA, hexToRgb(state.splitColorA));
      gl.uniform3fv(u.uColorB, hexToRgb(state.splitColorB));
      gl.uniform1i(u.uSplitMode, Number(state.splitMode));
    },
  },
};

// uniforms every effect gets (an effect that doesn't use one just ignores it,
// getUniforms gives back null for it and setting null does nothing)
const SHARED_UNIFORMS = [
  'uModel', 'uView', 'uProjection', 'uNormalMatrix',
  'uTexture', 'uHasTexture', 'uLightDir', 'uCameraPosition', 'uTime',
];

// has to match the layout(location = N) numbers in weird.vert
const ATTRIB = { position: 0, normal: 1, texCoord: 2, bary: 3, cornerUV0: 4, cornerUV1: 5, cornerUV2: 6, cornerIds: 7, flags: 8 };

const BACKGROUND_COLOR = [0.08, 0.08, 0.1, 1.0];

let gl;
const programs = {}; // effect name -> { program, uniforms }


// SETUP - main.js calls this once when the page loads
export async function initWeird(glContext) {
  gl = glContext;
  const names = Object.keys(EFFECTS);
  const [vertexSource, ...fragmentSources] = await Promise.all([
    loadText('shaders/weird/weird.vert'),
    ...names.map((name) => loadText(EFFECTS[name].file)),
  ]);
  names.forEach((name, i) => {
    const program = createProgram(gl, vertexSource, fragmentSources[i]);
    programs[name] = { program, uniforms: getUniforms(gl, program, [...SHARED_UNIFORMS, ...EFFECTS[name].uniforms]) };
  });
}


// BUILDING THE MODEL FOR LEVEL 3
// the starter's mesh shares vertices between triangles (indices). here every
// triangle gets its own 3 vertices, plus the extra attributes weird.vert wants
export function buildWeirdModel(mesh) {
  const triangleCount = mesh.indices.length / 3;
  const vertexCount = triangleCount * 3;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const bary = new Float32Array(vertexCount * 3);
  const cornerUV = [new Float32Array(vertexCount * 2), new Float32Array(vertexCount * 2), new Float32Array(vertexCount * 2)];
  const cornerIds = new Float32Array(vertexCount * 3);
  const flags = new Float32Array(vertexCount * 2);

  for (let t = 0; t < triangleCount; t++) {
    // the 3 vertex index numbers of this triangle
    const ids = [mesh.indices[t * 3], mesh.indices[t * 3 + 1], mesh.indices[t * 3 + 2]];

    // which half of the model is this triangle in? (by the middle of it)
    const middleX = (mesh.positions[ids[0] * 3] + mesh.positions[ids[1] * 3] + mesh.positions[ids[2] * 3]) / 3;
    const side = middleX < 0 ? 0 : 1;

    for (let corner = 0; corner < 3; corner++) {
      const v = t * 3 + corner; // the new vertex number
      const id = ids[corner];   // the old (shared) vertex number
      positions.set(mesh.positions.subarray(id * 3, id * 3 + 3), v * 3);
      normals.set(mesh.normals.subarray(id * 3, id * 3 + 3), v * 3);
      uvs.set(mesh.uvs.subarray(id * 2, id * 2 + 2), v * 2);
      bary[v * 3 + corner] = 1; // (1,0,0), (0,1,0) or (0,0,1)
      // every vertex carries all 3 corners' uvs + index numbers
      for (let k = 0; k < 3; k++) cornerUV[k].set(mesh.uvs.subarray(ids[k] * 2, ids[k] * 2 + 2), v * 2);
      cornerIds.set(ids, v * 3);
      flags.set([side, t], v * 2); // the extra flag buffer: half + triangle number
    }
  }

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const buffers = [
    createAttributeBuffer(gl, ATTRIB.position, positions, 3),
    createAttributeBuffer(gl, ATTRIB.normal, normals, 3),
    createAttributeBuffer(gl, ATTRIB.texCoord, uvs, 2),
    createAttributeBuffer(gl, ATTRIB.bary, bary, 3),
    createAttributeBuffer(gl, ATTRIB.cornerUV0, cornerUV[0], 2),
    createAttributeBuffer(gl, ATTRIB.cornerUV1, cornerUV[1], 2),
    createAttributeBuffer(gl, ATTRIB.cornerUV2, cornerUV[2], 2),
    createAttributeBuffer(gl, ATTRIB.cornerIds, cornerIds, 3),
    createAttributeBuffer(gl, ATTRIB.flags, flags, 2),
  ];
  gl.bindVertexArray(null);
  return { vao, buffers, vertexCount };
}

export function deleteWeirdModel(model) {
  gl.deleteVertexArray(model.vao);
  model.buffers.forEach((buffer) => gl.deleteBuffer(buffer));
}


// ONE FRAME OF LEVEL 3
// model = { weird, texture, hasUVs } from main.js
export function drawWeird(model, view, projection, cameraPosition, seconds) {
  const { program, uniforms: u } = programs[state.weirdEffect];
  gl.useProgram(program); // swap in the effect that's picked

  gl.clearColor(...BACKGROUND_COLOR);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  const modelMatrix = mat4.create(); // the loader already centered the model
  gl.uniformMatrix4fv(u.uModel, false, modelMatrix);
  gl.uniformMatrix4fv(u.uView, false, view);
  gl.uniformMatrix4fv(u.uProjection, false, projection);
  gl.uniformMatrix3fv(u.uNormalMatrix, false, mat3.normalFromMat4(mat3.create(), modelMatrix));

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, model.texture);
  gl.uniform1i(u.uTexture, 0);
  gl.uniform1i(u.uHasTexture, model.hasUVs ? 1 : 0);
  gl.uniform3fv(u.uCameraPosition, cameraPosition);
  gl.uniform1f(u.uTime, seconds % 1000);

  // the light goes around the model by the angle slider (+ spins if that's on)
  const angle = (state.weirdLightAngle + (state.weirdLightSpin ? seconds * 45 : 0)) * Math.PI / 180;
  gl.uniform3fv(u.uLightDir, [Math.sin(angle), 0.6, Math.cos(angle)]);

  EFFECTS[state.weirdEffect].send(gl, u); // this effect's own uniforms

  gl.bindVertexArray(model.weird.vao);
  gl.drawArrays(gl.TRIANGLES, 0, model.weird.vertexCount); // no shared vertices so drawArrays
  gl.bindVertexArray(null);
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
