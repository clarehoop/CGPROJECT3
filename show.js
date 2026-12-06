// =====================================================================
// show.js - [NEW] level 4: a BLINK style light show projected on Crosley Tower
//
// what's in this file:
//   the scenes (which shader + which 3 colors)
//   setup - load the tower + compile every effect shader once
//   entering / leaving level 4
//   drawing one frame of the show
//   music (web audio)
//   controls, keys and mouse
//
// how it works
//   each scene is its own fragment shader (shaders/show/*.frag). they all get
//   compiled when the page loads, then each frame I just gl.useProgram the
//   current scene's one - no recompiling
//   all the effects use the same uniforms (listed in common.glsl) so one
//   bit of code can set them for whichever program is on
//   a beat clock (BPM) runs everything: a new scene every 16 beats, and the
//   shaders get uBeats (beats so far) and uBeat (a pulse on every beat)
//
// code sources
//   [CHANGED] compiling every shader once + swapping with useProgram is how
//            the starter's createProgram / getUniforms helpers are used,
//            just with 5 programs instead of 1
//   [NEW]    the beat clock, scenes, the chrome texture changing per scene,
//            mouse flashlight, keys
//   [HELP]   I asked claude how to get the bass out of a song with the web
//            audio api (an AnalyserNode) and how to load an uploaded song
// =====================================================================

import { createProgram, getUniforms, loadText, loadImage, createTexture } from './helpers.js';
import { buildTowerFromSTL, TOWER_HEIGHT } from './tower.js';
import { state, setState, getLevel } from './ui.js';

const { mat4 } = glMatrix;


// THE SCENES - in order
//   chrome = how much of the chrome texture shows (0 = plain concrete, 1 = all chrome)
//   flow   = how fast the texture slides up the tower (texture widths per beat)
// so the texturing changes along with the lighting every scene
export const SCENES = [
  { name: 'Floodlights',            effect: 'flood',     colors: ['#ff3d7f', '#3dd6ff', '#ffd23d'], chrome: 0.0, flow: 0.0 },
  { name: 'Split lights + scanner', effect: 'scan',      colors: ['#ff2e4d', '#2e7bff', '#ffffff'], chrome: 0.9, flow: 0.03 },
  { name: 'Growing territory',      effect: 'territory', colors: ['#ff4fd8', '#41f0c0', '#ffe14f'], chrome: 0.5, flow: 0.0 },
  { name: 'Growing wireframe',      effect: 'wireframe', colors: ['#7a5cff', '#00f0ff', '#ff3df2'], chrome: 1.0, flow: 0.06 },
  { name: 'Ripple',                 effect: 'ripple',    colors: ['#ff7a18', '#af002d', '#ffd200'], chrome: 0.7, flow: 0.02 },
];
const CHROME_TEXTURE = 'models/chrome.jpg';
const BEATS_PER_SCENE = 16;

// songs for the song menu. put the file in audio/ and add a line like:
//   { name: 'Song title - Artist', file: 'audio/song.mp3', bpm: 124 },
// (the bpm sets the beat clock so the scenes change in time with the song)
export const SONGS = [];

const NIGHT_SKY = [0.03, 0.035, 0.07, 1.0];
const CAMERA_START = { distance: 5.6, elevation: 0.12, azimuth: 0.55 };

const UNIFORM_NAMES = [
  'uModel', 'uView', 'uProjection',
  'uTime', 'uBeats', 'uBeat', 'uEnergy', 'uFlash',
  'uColorA', 'uColorB', 'uColorC', 'uCameraPosition',
  'uMouse', 'uMouseOn', 'uMouseRadius', 'uTowerHeight',
  'uTexture', 'uTextureAmount', 'uTextureScroll',
];


// things the show remembers between frames
let gl;
let camera;
const programs = {};      // effect name -> { program, uniforms }
let tower;                // { vao, vertexCount }
let chromeTexture;        // [NEW] the liquid chrome image
let textureAmount = 0;    // how much chrome shows right now (fades toward the scene's amount)
let textureScroll = 0;    // how far the texture has slid up
// slide the tower down so its middle is at (0,0,0) where the camera looks
const modelMatrix = mat4.fromTranslation(mat4.create(), [0, -TOWER_HEIGHT / 2, 0]);

let playing = true;
let beats = 0;            // beats since the show started
let lastSeconds = null;
let sceneIndex = -1;
let flash = 0;            // 1 = full white flash, fades to 0
let colorShift = 0;       // every click rotates the scene's colors
const mouse = { x: 0, y: 0, on: false, downX: 0, downY: 0 };

// music
let audio = null;
let analyser = null;
let frequencies = null;
let averageBass = 0;


// SETUP - main.js calls this once after webgl is ready
export async function initShow(glContext, orbitCamera) {
  gl = glContext;
  camera = orbitCamera;

  // load the tower + all the shader files at the same time
  const effectNames = SCENES.map((scene) => scene.effect);
  const [stlBuffer, chromeImage, vertexSource, commonSource, ...effectSources] = await Promise.all([
    loadBinary('models/crosley_tower.stl'),
    loadImage(CHROME_TEXTURE),
    loadText('shaders/show/show.vert'),
    loadText('shaders/show/common.glsl'),
    ...effectNames.map((name) => loadText(`shaders/show/${name}.frag`)),
  ]);

  // compile every effect now so switching later is just useProgram.
  // glsl has no #include so I glue common.glsl on the front of each effect
  effectNames.forEach((name, i) => {
    const fragmentSource = '#version 300 es\nprecision highp float;\n' + commonSource + '\n' + effectSources[i];
    const program = createProgram(gl, vertexSource, fragmentSource);
    programs[name] = { program, uniforms: getUniforms(gl, program, UNIFORM_NAMES) };
  });

  tower = uploadTower(buildTowerFromSTL(stlBuffer));
  chromeTexture = createTexture(gl, chromeImage);
  hookUpControls();
}

// like loadText in helpers.js but for a binary file (the STL)
async function loadBinary(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load "${url}" (HTTP ${response.status}).`);
  return response.arrayBuffer();
}

// one buffer per attribute, the locations match layout(location = N) in show.vert
function uploadTower(mesh) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const attribute = (location, data, size) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
  };
  attribute(0, mesh.positions, 3);
  attribute(1, mesh.normals, 3);
  attribute(2, mesh.uvs, 2);
  attribute(3, mesh.bary, 3);
  attribute(4, mesh.corner0, 3);
  attribute(5, mesh.corner1, 3);
  attribute(6, mesh.corner2, 3);
  attribute(7, mesh.flags, 2);
  gl.bindVertexArray(null);
  return { vao, vertexCount: mesh.vertexCount };
}


// ENTERING / LEAVING LEVEL 4 (main.js calls these when the level changes)
export function enterShow() {
  camera.reset();
  Object.assign(camera, CAMERA_START);
  flash = 1;
  sceneIndex = -1; // so the scene name shows up again
  if (playing && audio && audio.src) audio.play().catch(() => {}); // browsers can block sound until you click
}

export function leaveShow() {
  camera.reset();
  if (audio) audio.pause();
}


// ONE FRAME OF THE SHOW
export function drawShow(view, projection, seconds) {
  // time since the last frame (capped so switching tabs doesn't jump ahead)
  const dt = lastSeconds === null ? 0 : Math.min(seconds - lastSeconds, 0.1);
  lastSeconds = seconds;

  if (playing) beats += dt * (state.bpm / 60); // bpm / 60 = beats per second
  if (playing && state.showOrbit) camera.azimuth += dt * 0.08;

  // which scene: from the clock on "auto", or the one picked in the menu / 1-5
  const index = state.showScene === 'auto'
    ? Math.floor(beats / BEATS_PER_SCENE) % SCENES.length
    : Number(state.showScene);
  if (index !== sceneIndex) {
    sceneIndex = index;
    flash = 1;
    document.getElementById('status').textContent = `Scene ${index + 1}/${SCENES.length} · ${SCENES[index].name}`;
  }
  flash *= Math.exp(-dt * 5); // fades out in about half a second

  // the beat pulse: jumps to 1 on each beat then fades.
  // with music on, a kick drum (bass suddenly louder than its average) also pulses it
  const clockPulse = Math.exp(-(beats % 1) * 4);
  const bass = musicBass(dt);
  const kick = Math.min(Math.max((bass - averageBass) * 6, 0), 1);
  const musicOn = audio && !audio.paused;
  const beat = musicOn ? Math.max(clockPulse * 0.35, kick) : clockPulse;

  const scene = SCENES[sceneIndex];
  const { program, uniforms } = programs[scene.effect];

  // [NEW] texturing changes with the scene: fade the chrome toward this
  // scene's amount (over about a second) and slide it on the beat.
  // the "chrome texture" switch (or the T key) turns it off
  const targetAmount = state.showTexture ? scene.chrome : 0;
  textureAmount += (targetAmount - textureAmount) * Math.min(1, dt * 2);
  if (playing) textureScroll = (textureScroll + dt * (state.bpm / 60) * scene.flow) % 1;
  gl.useProgram(program);

  gl.clearColor(...NIGHT_SKY);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  gl.uniformMatrix4fv(uniforms.uModel, false, modelMatrix);
  gl.uniformMatrix4fv(uniforms.uView, false, view);
  gl.uniformMatrix4fv(uniforms.uProjection, false, projection);
  gl.uniform1f(uniforms.uTime, seconds % 1000);
  gl.uniform1f(uniforms.uBeats, beats % 960); // wraps around after a whole number of scenes
  gl.uniform1f(uniforms.uBeat, beat);
  gl.uniform1f(uniforms.uEnergy, bass);
  gl.uniform1f(uniforms.uFlash, flash);
  const colors = rotate(scene.colors, colorShift);
  gl.uniform3fv(uniforms.uColorA, hexToRgb(colors[0]));
  gl.uniform3fv(uniforms.uColorB, hexToRgb(colors[1]));
  gl.uniform3fv(uniforms.uColorC, hexToRgb(colors[2]));
  gl.uniform3fv(uniforms.uCameraPosition, camera.getPosition());
  gl.uniform2f(uniforms.uMouse, mouse.x, mouse.y);
  gl.uniform1f(uniforms.uMouseOn, mouse.on && state.flashlight ? 1 : 0);
  gl.uniform1f(uniforms.uMouseRadius, gl.canvas.height * 0.12);
  gl.uniform1f(uniforms.uTowerHeight, TOWER_HEIGHT);

  // the chrome texture on texture unit 0
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, chromeTexture);
  gl.uniform1i(uniforms.uTexture, 0);
  gl.uniform1f(uniforms.uTextureAmount, textureAmount);
  gl.uniform2f(uniforms.uTextureScroll, 0, -textureScroll); // minus = flows upward

  // no index buffer since no vertices are shared (see tower.js), so drawArrays
  gl.bindVertexArray(tower.vao);
  gl.drawArrays(gl.TRIANGLES, 0, tower.vertexCount);
  gl.bindVertexArray(null);
}


// MUSIC (web audio)
// [HELP] the analyser splits the sound into frequencies every frame. the
// first few numbers are the lowest sounds (the bass), 0-255 each

// how loud the bass is right now, 0..1
function musicBass(dt) {
  if (!analyser || !audio || audio.paused) return 0;
  analyser.getByteFrequencyData(frequencies);
  let sum = 0;
  for (let i = 1; i <= 6; i++) sum += frequencies[i];
  const bass = sum / (6 * 255);
  averageBass += (bass - averageBass) * Math.min(1, dt * 2); // a slow average so kicks stand out
  return bass;
}

function playSong(url, bpm) {
  if (!audio) {
    // first song: make the <audio> and plug it into the analyser, then the speakers
    audio = new Audio();
    audio.loop = true;
    const audioContext = new AudioContext();
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 512;
    frequencies = new Uint8Array(analyser.frequencyBinCount);
    audioContext.createMediaElementSource(audio).connect(analyser);
    analyser.connect(audioContext.destination);
    audio.context = audioContext;
  }
  audio.src = url;
  audio.context.resume();
  audio.play().catch(() => {}); // browsers can block sound until you click
  if (bpm) setState({ bpm });
  beats = 0; // start the show over in time with the song
  setPlaying(true);
}

function stopSong() {
  if (!audio) return;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
}


// CONTROLS, KEYS AND MOUSE
function setPlaying(on) {
  playing = on;
  document.getElementById('show-play').textContent = on ? 'Pause show' : 'Play show';
  if (audio && audio.src) {
    if (on) audio.play().catch(() => {});
    else audio.pause();
  }
}

function hookUpControls() {
  const canvas = gl.canvas;

  // song menu: "no music" + everything in SONGS
  const songSelect = document.getElementById('song-select');
  SONGS.forEach((song, i) => songSelect.add(new Option(song.name, String(i))));
  songSelect.addEventListener('change', () => {
    const value = songSelect.value;
    if (value === '') stopSong();
    else if (value !== 'upload') playSong(SONGS[value].file, SONGS[value].bpm);
  });

  // upload your own song
  document.getElementById('song-upload').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    let option = songSelect.querySelector('option[value="upload"]');
    if (!option) songSelect.add(option = new Option('', 'upload'));
    option.textContent = `Your song: ${file.name}`;
    songSelect.value = 'upload';
    playSong(URL.createObjectURL(file), null);
  });

  document.getElementById('show-play').addEventListener('click', () => setPlaying(!playing));
  document.getElementById('show-restart').addEventListener('click', () => {
    beats = 0;
    if (audio && audio.src) audio.currentTime = 0;
    flash = 1;
  });

  // keys: only on level 4, and not while you're using a control
  window.addEventListener('keydown', (e) => {
    if (getLevel() !== '4') return;
    if (['INPUT', 'SELECT', 'BUTTON'].includes(e.target.tagName)) return;
    if (e.key === ' ') {
      e.preventDefault(); // stop space from scrolling the page
      setPlaying(!playing);
    } else if (e.key >= '1' && e.key <= String(SCENES.length)) {
      setState({ showScene: String(Number(e.key) - 1) });
    } else if (e.key === 'a' || e.key === 'A') {
      setState({ showScene: 'auto' });
    } else if (e.key === 'f' || e.key === 'F') {
      flash = 1;
    } else if (e.key === 't' || e.key === 'T') {
      setState({ showTexture: !state.showTexture }); // chrome texture on / off
    }
  });

  // mouse: the flashlight follows the cursor
  canvas.addEventListener('pointermove', (e) => {
    // turn the mouse into canvas pixels, flipping y since webgl's y = 0 is at the bottom
    const rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) * (canvas.width / rect.width);
    mouse.y = (rect.bottom - e.clientY) * (canvas.height / rect.height);
    mouse.on = true;
  });
  canvas.addEventListener('pointerleave', () => { mouse.on = false; });

  // a click (but not a drag to turn the camera) flashes + shuffles the colors
  canvas.addEventListener('pointerdown', (e) => { mouse.downX = e.clientX; mouse.downY = e.clientY; });
  canvas.addEventListener('pointerup', (e) => {
    if (getLevel() !== '4') return;
    const moved = Math.hypot(e.clientX - mouse.downX, e.clientY - mouse.downY);
    if (moved < 5) {
      flash = 1;
      colorShift++;
    }
  });
}


// small helpers
function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// [a, b, c] rotated by 1 -> [b, c, a]
function rotate(list, by) {
  const k = by % list.length;
  return [...list.slice(k), ...list.slice(0, k)];
}
