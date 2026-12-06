// =====================================================================
// GRAPHICS-BLINK: A Festival of Light
// loads a model + its textures and draws it every frame with my lighting
//
// what's in this file:
//   settings (models, textures, light dots)
//   startup - main()
//   loading a model
//   textures (made on a 2d canvas + uploaded ones)
//   lights - turning the sliders into positions + colors
//   light dots (gl.POINTS)
//   render loop
//
// code sources
//   [REUSED] the whole structure is from the project 3 starter
//            (blink-p3-sample): MODELS, main(), loadModel(), uploadModel(),
//            deleteModel(), the matrices and the draw call in render(), and
//            everything in helpers.js
//   [NEW]    level 1 + 2: more textures (bricks, heat-map photo, a checker +
//            stripes I draw on a canvas, and uploads), sending the light /
//            material / texture sliders from ui.js to the shader, and dots
//            that show where the lights are (a 2nd shader drawn as points)
//   [NEW]    level 3: every model also gets an unindexed copy for the weird
//            shaders, and render() hands the frame over to weird.js
//   [NEW]    level 4: render() hands the frame over to show.js
// tags I use in the comments:
//   [REUSED]  taken from a class example, little or no change
//   [CHANGED] based on a class example but I changed it
//   [NEW]     I wrote it for this project
//   [HELP]    I asked claude (ai) for help with this part, I used its
//             suggestions as a starting point then tuned and changed them
// =====================================================================

import { parseOBJ } from './obj-loader.js';
import {
  loadText, loadImage, showError, getWebGL2Context, resizeCanvasToDisplaySize,
  createProgram, getUniforms, createAttributeBuffer, createIndexBuffer, createTexture,
  OrbitCamera,
} from './helpers.js';
import { state, setState, getLevel, MAX_POINT_LIGHTS } from './ui.js';
import { initShow, enterShow, leaveShow, drawShow } from './show.js';
import { initWeird, buildWeirdModel, deleteWeirdModel, drawWeird } from './weird.js';

const { mat3, mat4 } = glMatrix;


// settings
// [REUSED] MODELS is from the starter, I added blub (and the teapot uses my
// heat-map photo as its texture). every option in the model menu in
// index.html needs a key here
const MODELS = {
  spot:   { obj: 'models/spot.obj',   texture: 'models/spot_texture.png' },
  blub:   { obj: 'models/blub.obj',   texture: 'models/blub_texture.png' },
  teapot: { obj: 'models/teapot.obj', texture: 'models/clare.png' }
};

// [NEW] image textures for the texture A / B menus
// ('model' in those menus just means the model's own texture)
const TEXTURE_FILES = {
  bricks: 'models/bricks.png',
  heat: 'models/clare.png',
};

// has to match the layout(location = N) numbers in shaders/basic.vert
const ATTRIB = { position: 0, normal: 1, texCoord: 2 };

const BACKGROUND_COLOR = [0.15, 0.15, 0.17, 1.0];
const FALLBACK_COLOR = [1.0, 0.0, 1.0]; // magenta = "this model has no texture coordinates"
const FIELD_OF_VIEW = (45 * Math.PI) / 180;

// floats only have ~7 digits, so if time kept growing the animations would get
// choppy after a few hours. wrapping it around fixes that
const TIME_WRAP_SECONDS = 1000;

// [NEW] light dots: one dot per light, 6 numbers each (x, y, z, r, g, b)
const MAX_MARKERS = 1 + MAX_POINT_LIGHTS + 1; // sun + point lights + spotlight
const MARKER_POINT_SIZE = 42;                 // pixels when the dot is 1 unit away
const DIR_MARKER_DISTANCE = 2.6;              // how far out to draw the sun's dot


// things the functions below share
let gl;              // the webgl2 context
let program;         // the model's shader program
let uniforms;        // uniform locations by name
let markerProgram;   // [NEW] shader program for the light dots
let markerUniforms;
let markers;         // [NEW] { vao, buffer, data } for the light dots
let camera;          // OrbitCamera from helpers.js
let currentModel = null; // what render() draws: { vao, indexCount, texture, hasUVs, buffers }
let latestLoadId = 0;    // see loadModel()
let modelStatus = '';    // [NEW] the model's info line, put back after level 4
const textures = {};     // [NEW] extra textures by name: bricks, heat, checker, stripes, upload


// STARTUP
// [REUSED] from the starter. main() is async so if anything inside it breaks,
// .catch(showError) shows the error on the page instead of failing silently
main().catch(showError);

async function main() {
  const canvas = document.getElementById('canvas');
  gl = getWebGL2Context(canvas);
  gl.enable(gl.DEPTH_TEST);
  // backface culling stays OFF - the teapot has holes (lid + spout) and with
  // culling you'd see right through the inside of them

  // step 1: load all the shader files and textures at the same time and wait
  // for all of them (Promise.all finishes when every one has finished)
  const [vertexSource, fragmentSource, markerVertSource, markerFragSource, bricks, heat] =
    await Promise.all([
      loadText('shaders/basic.vert'),
      loadText('shaders/basic.frag'),
      loadText('shaders/marker.vert'),
      loadText('shaders/marker.frag'),
      loadImage(TEXTURE_FILES.bricks),
      loadImage(TEXTURE_FILES.heat),
    ]);
  program = createProgram(gl, vertexSource, fragmentSource);
  uniforms = getUniforms(gl, program, [
    'uModel', 'uView', 'uProjection', 'uNormalMatrix',
    'uTexture', 'uHasTexture', 'uFallbackColor', 'uTime',
    // [NEW] texture
    'uTexture2', 'uUseTexture', 'uBaseColor', 'uTextureBlend', 'uTextureScale',
    // [NEW] lights
    'uLighting', 'uCameraPosition', 'uAmbientColor',
    'uDirEnabled', 'uDirToLight', 'uDirColor',
    'uPointCount', 'uPointPosition', 'uPointColor',
    'uSpotEnabled', 'uSpotPosition', 'uSpotDirection', 'uSpotColor', 'uSpotOuterLimit', 'uSpotInnerLimit',
    // [NEW] material
    'uKd', 'uKs', 'uShininess', 'uMetallic', 'uBlinn',
  ]);

  markerProgram = createProgram(gl, markerVertSource, markerFragSource);
  markerUniforms = getUniforms(gl, markerProgram, ['uView', 'uProjection', 'uPointSize']);
  markers = createMarkerBuffer();

  textures.bricks = createTexture(gl, bricks);
  textures.heat = createTexture(gl, heat);
  textures.checker = createTexture(gl, makeCheckerImage());
  textures.stripes = createTexture(gl, makeStripesImage());

  camera = new OrbitCamera(canvas);

  // [NEW] level 3: compile all 4 weird shaders now (swapped later with useProgram)
  await initWeird(gl);

  // [NEW] level 4: build the tower and compile all the show shaders now
  await initShow(gl, camera);
  let previousLevel = getLevel();
  window.addEventListener('levelchange', (e) => {
    const level = e.detail.level;
    if (level === '4') enterShow();
    else if (previousLevel === '4') {
      leaveShow();
      setStatus(modelStatus);
    }
    previousLevel = level;
  });

  // step 2: load the first model. await waits for the OBJ AND its texture so
  // render() never draws with a missing texture (the "black model" bug)
  const modelSelect = document.getElementById('model-select');
  await loadModel(modelSelect.value);

  // step 3: hook up the page controls (the light / material / texture ones
  // are hooked up in ui.js and end up in `state`)
  modelSelect.addEventListener('change', () => {
    loadModel(modelSelect.value).catch(showError);
  });
  document.getElementById('reset-view').addEventListener('click', () => camera.reset());
  document.getElementById('texture-upload').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) useUploadedTexture(file).catch(showError);
  });

  // step 4: everything's ready so start drawing
  requestAnimationFrame(render);
}


// LOADING A MODEL
// [REUSED] from the starter

async function loadModel(name) {
  const files = MODELS[name];
  if (!files) throw new Error(`No model named "${name}" in MODELS (main.js).`);

  // if you pick another model before this one finishes, the newest one should
  // win. each call gets a ticket number and when the files show up we check
  // our ticket is still the newest
  const loadId = ++latestLoadId;
  if (getLevel() !== '4') setStatus(`Loading ${name}…`);

  // download both at once and wait for both
  const [objText, image] = await Promise.all([
    loadText(files.obj),
    loadImage(files.texture),
  ]);
  if (loadId !== latestLoadId) return; // a newer loadModel() took over

  const mesh = parseOBJ(objText);
  const newModel = uploadModel(mesh, image);

  // only swap now that the new model is all ready, until here render() keeps
  // drawing the old one
  if (currentModel) deleteModel(currentModel);
  currentModel = newModel;
  camera.reset();

  const triangles = mesh.indices.length / 3;
  const vertices = mesh.positions.length / 3;
  modelStatus = `${name}: ${triangles.toLocaleString()} triangles, ${vertices.toLocaleString()} vertices`;
  if (getLevel() !== '4') setStatus(modelStatus);
}

// copy the mesh + texture onto the gpu
function uploadModel(mesh, image) {
  // the VAO remembers which buffer goes with which attribute so drawing later
  // is just gl.bindVertexArray(vao)
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const buffers = [
    createAttributeBuffer(gl, ATTRIB.position, mesh.positions, 3),
    createAttributeBuffer(gl, ATTRIB.normal, mesh.normals, 3),
    createAttributeBuffer(gl, ATTRIB.texCoord, mesh.uvs, 2),
    createIndexBuffer(gl, mesh.indices),
  ];
  gl.bindVertexArray(null);

  return {
    vao,
    buffers,
    indexCount: mesh.indices.length,
    texture: createTexture(gl, image),
    hasUVs: mesh.hasUVs,
    weird: buildWeirdModel(mesh), // [NEW] the level 3 copy (see weird.js)
  };
}

// free the gpu memory of a model we're done with
function deleteModel(model) {
  gl.deleteVertexArray(model.vao);
  model.buffers.forEach((buffer) => gl.deleteBuffer(buffer));
  gl.deleteTexture(model.texture);
  deleteWeirdModel(model.weird);
}

function setStatus(text) {
  document.getElementById('status').textContent = text;
}


// TEXTURES
// [NEW] texImage2D takes a canvas the same as an image, so I can draw a
// texture with the 2d canvas api instead of needing a file

// black + white checkerboard
function makeCheckerImage() {
  const size = 512, squares = 8, cell = size / squares;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  for (let y = 0; y < squares; y++) {
    for (let x = 0; x < squares; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#1d1d1f' : '#f5f5f7';
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
  return c;
}

// rainbow stripes, one stripe per hue around the color wheel
function makeStripesImage() {
  const size = 512, stripes = 12;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = `hsl(${(i / stripes) * 360}, 90%, 58%)`;
    ctx.fillRect((i * size) / stripes, 0, size / stripes + 1, size);
  }
  return c;
}

// you picked an image file: make it a texture and show it as texture B
function useUploadedTexture(file) {
  return createImageBitmap(file).then((bitmap) => {
    if (textures.upload) gl.deleteTexture(textures.upload);
    textures.upload = createTexture(gl, bitmap);
    bitmap.close();
    for (const option of document.querySelectorAll('option[value="upload"]')) option.disabled = false;
    setState({ useTexture: true, textureB: 'upload', textureBlend: 1 });
  });
}

// texture name from the menus -> the webgl texture to bind
function textureFor(name) {
  return (name !== 'model' && textures[name]) || currentModel.texture;
}


// LIGHTS
// [NEW] turns the sliders in `state` into world positions + colors for the shader

const toRadians = (deg) => (deg * Math.PI) / 180;

// '#ff8800' -> [1, 0.53, 0], times the intensity slider
function hexToRgb(hex, intensity = 1) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255 * intensity, ((n >> 8) & 255) / 255 * intensity, (n & 255) / 255 * intensity];
}

// a point on a circle around the model: angle (degrees), height, distance out
// (same sin / cos circle as the orbiting camera in camera-move)
function orbitPosition(azimuthDeg, height, distance) {
  const a = toRadians(azimuthDeg);
  return [distance * Math.sin(a), height, distance * Math.cos(a)];
}

function computeLights(seconds) {
  // "orbit the lights" spins the point lights + spotlight around the model
  const spin = state.orbitLights ? seconds * state.orbitSpeed : 0;

  // sun: the two angle sliders -> a direction pointing at the sun
  const el = toRadians(state.dirElevation), az = toRadians(state.dirAzimuth);
  const dirToLight = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];

  const points = [];
  for (let i = 0; i < state.pointCount; i++) {
    points.push({
      // every other light spins the other way
      position: orbitPosition(state[`point${i}Azimuth`] + spin * (i % 2 ? -1 : 1), state[`point${i}Height`], state[`point${i}Distance`]),
      color: hexToRgb(state[`point${i}Color`], state[`point${i}Intensity`]),
      markerColor: hexToRgb(state[`point${i}Color`]),
    });
  }

  // the spotlight always points at the middle of the model (0, 0, 0), so its
  // direction is just its position flipped
  const spotPosition = orbitPosition(state.spotAzimuth + spin * 0.5, state.spotHeight, state.spotDistance);
  const len = Math.hypot(...spotPosition);
  const spotDirection = spotPosition.map((v) => -v / len);

  return { dirToLight, points, spotPosition, spotDirection };
}


// LIGHT DOTS
// [NEW] one dot per light so you can see where they are. it's a 2nd tiny
// shader program (marker.vert / marker.frag) drawn with gl.POINTS

function createMarkerBuffer() {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  const data = new Float32Array(MAX_MARKERS * 6);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW); // DYNAMIC since it's refilled every frame
  // position + color are in the same buffer, 6 floats (24 bytes) per dot
  const stride = 6 * 4;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);     // position = first 3
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 3 * 4); // color = last 3
  gl.bindVertexArray(null);
  return { vao, buffer, data };
}

function drawMarkers(lights, view, projection) {
  const list = [];
  if (state.dirOn) {
    list.push({ position: lights.dirToLight.map((v) => v * DIR_MARKER_DISTANCE), color: hexToRgb(state.dirColor) });
  }
  for (const p of lights.points) list.push({ position: p.position, color: p.markerColor });
  if (state.spotOn) list.push({ position: lights.spotPosition, color: hexToRgb(state.spotColor) });
  if (list.length === 0) return;

  list.forEach((m, i) => markers.data.set([...m.position, ...m.color], i * 6));
  gl.bindBuffer(gl.ARRAY_BUFFER, markers.buffer);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, markers.data, 0, list.length * 6);

  gl.useProgram(markerProgram);
  gl.uniformMatrix4fv(markerUniforms.uView, false, view);
  gl.uniformMatrix4fv(markerUniforms.uProjection, false, projection);
  gl.uniform1f(markerUniforms.uPointSize, MARKER_POINT_SIZE * (window.devicePixelRatio || 1));
  gl.bindVertexArray(markers.vao);
  gl.drawArrays(gl.POINTS, 0, list.length);
  gl.bindVertexArray(null);
}


// RENDER LOOP
// [REUSED] structure from the starter: resize, matrices, uniforms, draw.
// the browser calls render() every screen refresh (~60 times a second) with
// the time in milliseconds
function render(timeMs) {
  const seconds = timeMs / 1000;
  const level = getLevel();
  const lit = level !== '0'; // level 0 = the starter, texture only

  resizeCanvasToDisplaySize(gl.canvas);
  gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);

  // matrices
  // the loader already centers the model and scales it to fit in -1..1 so the
  // model matrix is just the identity
  const model = mat4.create();
  const view = camera.getViewMatrix();
  const aspect = gl.canvas.width / gl.canvas.height;
  const projection = mat4.perspective(mat4.create(), FIELD_OF_VIEW, aspect, 0.05, 100);

  // [NEW] level 3 draws the model with the weird shader that's picked
  if (level === '3') {
    drawWeird(currentModel, view, projection, camera.getPosition(), seconds);
    requestAnimationFrame(render);
    return;
  }

  // [NEW] level 4 draws the tower light show instead of the model
  if (level === '4') {
    drawShow(view, projection, seconds);
    requestAnimationFrame(render);
    return;
  }

  gl.clearColor(...BACKGROUND_COLOR);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  // normals use the inverse transpose of the model matrix so they stay
  // perpendicular to the surface if the model gets stretched
  const normalMatrix = mat3.normalFromMat4(mat3.create(), model);

  gl.useProgram(program);
  gl.uniformMatrix4fv(uniforms.uModel, false, model);
  gl.uniformMatrix4fv(uniforms.uView, false, view);
  gl.uniformMatrix4fv(uniforms.uProjection, false, projection);
  gl.uniformMatrix3fv(uniforms.uNormalMatrix, false, normalMatrix);
  gl.uniform1f(uniforms.uTime, seconds % TIME_WRAP_SECONDS);

  // [NEW] textures - A goes on texture unit 0, B on unit 1
  // level 0 always uses the model's own texture like the starter did
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, lit ? textureFor(state.textureA) : currentModel.texture);
  gl.uniform1i(uniforms.uTexture, 0); // this sampler reads unit 0
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, textureFor(state.textureB));
  gl.uniform1i(uniforms.uTexture2, 1);
  gl.uniform1i(uniforms.uHasTexture, currentModel.hasUVs ? 1 : 0);
  gl.uniform3fv(uniforms.uFallbackColor, FALLBACK_COLOR);
  gl.uniform1i(uniforms.uUseTexture, !lit || state.useTexture ? 1 : 0);
  gl.uniform3fv(uniforms.uBaseColor, hexToRgb(state.baseColor));
  gl.uniform1f(uniforms.uTextureBlend, lit ? state.textureBlend : 0);
  gl.uniform1f(uniforms.uTextureScale, lit ? state.textureScale : 1);

  // [NEW] lights
  const lights = computeLights(seconds);
  gl.uniform1i(uniforms.uLighting, lit ? 1 : 0);
  gl.uniform3fv(uniforms.uCameraPosition, camera.getPosition());
  gl.uniform3fv(uniforms.uAmbientColor, hexToRgb(state.ambientColor, state.ambientStrength));

  gl.uniform1i(uniforms.uDirEnabled, state.dirOn ? 1 : 0);
  gl.uniform3fv(uniforms.uDirToLight, lights.dirToLight);
  gl.uniform3fv(uniforms.uDirColor, hexToRgb(state.dirColor, state.dirIntensity));

  // the shader has arrays of 3, so I send all 3 at once (lights that are off are just zeros)
  const pointPositions = new Float32Array(MAX_POINT_LIGHTS * 3);
  const pointColors = new Float32Array(MAX_POINT_LIGHTS * 3);
  lights.points.forEach((p, i) => {
    pointPositions.set(p.position, i * 3);
    pointColors.set(p.color, i * 3);
  });
  gl.uniform1i(uniforms.uPointCount, lights.points.length);
  gl.uniform3fv(uniforms.uPointPosition, pointPositions);
  gl.uniform3fv(uniforms.uPointColor, pointColors);

  gl.uniform1i(uniforms.uSpotEnabled, state.spotOn ? 1 : 0);
  gl.uniform3fv(uniforms.uSpotPosition, lights.spotPosition);
  gl.uniform3fv(uniforms.uSpotDirection, lights.spotDirection);
  gl.uniform3fv(uniforms.uSpotColor, hexToRgb(state.spotColor, state.spotIntensity));
  // the shader compares cosines (that's what dot() gives back), so I send
  // cos of the angles. the inner cone is smaller by the "softness" slider
  gl.uniform1f(uniforms.uSpotOuterLimit, Math.cos(toRadians(state.spotAngle)));
  gl.uniform1f(uniforms.uSpotInnerLimit, Math.cos(toRadians(state.spotAngle * (1 - state.spotSoftness))));

  // [NEW] material
  gl.uniform1f(uniforms.uKd, state.diffuse);
  gl.uniform1f(uniforms.uKs, state.specular);
  gl.uniform1f(uniforms.uShininess, state.shininess);
  gl.uniform1i(uniforms.uMetallic, state.metallic ? 1 : 0);
  gl.uniform1i(uniforms.uBlinn, state.lightingModel === 'blinn' ? 1 : 0);

  // draw
  gl.bindVertexArray(currentModel.vao);
  gl.drawElements(gl.TRIANGLES, currentModel.indexCount, gl.UNSIGNED_INT, 0);
  gl.bindVertexArray(null);

  if (lit && state.showLights) drawMarkers(lights, view, projection);

  requestAnimationFrame(render);
}
