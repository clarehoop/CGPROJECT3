// =====================================================================
// ui.js - everything on the page around the 3d view: the level menu,
// the level info text, and the controls
//
// what's in this file:
//   settings (every slider / checkbox / menu saves into `state`)
//   levels - the text for each level + the sidebar buttons
//   point light controls (made in a loop)
//   hooking up the controls
//
// code sources
//   [REUSED] from my project 2 (cube world): the LEVELS table, making the
//            sidebar buttons, setLevel() swapping the info text and only
//            showing controls with a matching data-levels, the show / hide
//            controls button, and every input with a data-key saving into `state`
//   [CHANGED] project 2 was all one file, here the ui is its own file so
//            main.js can just be about webgl. main.js imports `state` + getLevel()
//   [NEW]    the light / material / texture settings, material presets,
//            the point light rows, reset to defaults, and the level 3
//            settings (only showing the picked effect's controls)
// =====================================================================


// SETTINGS
// every control on the page reads + writes one of these

export const MAX_POINT_LIGHTS = 3;

const POINT_DEFAULTS = [
  { color: '#ff4fa3', intensity: 1.6, azimuth: 110, height: 0.8, distance: 1.8 },
  { color: '#3fb8ff', intensity: 1.6, azimuth: 250, height: 0.3, distance: 1.8 },
  { color: '#8dff6a', intensity: 1.4, azimuth: 0, height: -0.6, distance: 1.6 },
];

export const DEFAULTS = {
  // ambient
  ambientColor: '#ffffff', ambientStrength: 0.12,
  // directional ("sun")
  dirOn: true, dirColor: '#fff3df', dirIntensity: 0.9, dirAzimuth: 35, dirElevation: 45,
  // point lights
  pointCount: 2, orbitLights: false, orbitSpeed: 40,
  // spotlight (always aims at the middle of the model)
  spotOn: false, spotColor: '#ffd166', spotIntensity: 3, spotAzimuth: 0, spotHeight: 1.6,
  spotDistance: 2.4, spotAngle: 16, spotSoftness: 0.35,
  // material
  lightingModel: 'blinn', materialPreset: 'plastic',
  diffuse: 0.85, specular: 0.5, shininess: 48, metallic: false,
  // texture
  useTexture: true, baseColor: '#c9c9cf',
  textureA: 'model', textureB: 'checker', textureBlend: 0, textureScale: 1,
  // view
  showLights: true,
  // level 3 weird shaders
  weirdEffect: 'dark', weirdLightAngle: 40, weirdLightSpin: true,
  darkColor: '#ff2bd6', darkThreshold: 0.22,
  cornerColors: 'texture', sharpness: 12,
  lineColor: '#00e5ff', lineWidth: 0.06, ringColor: '#ffcc00', ringCount: 3, moveRings: true,
  splitMode: '0', splitColorA: '#ff3b6b', splitColorB: '#3bb8ff',
  // level 4 show
  showScene: 'auto', bpm: 120, flashlight: true, showOrbit: true,
};
POINT_DEFAULTS.forEach((p, i) => {
  DEFAULTS[`point${i}Color`] = p.color;
  DEFAULTS[`point${i}Intensity`] = p.intensity;
  DEFAULTS[`point${i}Azimuth`] = p.azimuth;
  DEFAULTS[`point${i}Height`] = p.height;
  DEFAULTS[`point${i}Distance`] = p.distance;
});

export const state = { ...DEFAULTS };

// diffuse / specular / shininess / metallic for each material preset
const MATERIALS = {
  matte:   { diffuse: 0.95, specular: 0.0, shininess: 4, metallic: false },
  plastic: { diffuse: 0.85, specular: 0.5, shininess: 48, metallic: false },
  glossy:  { diffuse: 0.8, specular: 1.0, shininess: 180, metallic: false },
  metal:   { diffuse: 0.45, specular: 1.0, shininess: 90, metallic: true },
};
const MATERIAL_KEYS = ['diffuse', 'specular', 'shininess', 'metallic'];


// LEVELS
// the text for each level

const LEVELS = {
  '0': {
    tab: 'Level 0 · Start here',
    info: `<h2>Level 0: welcome</h2>
      <p>A light, color and texture show on a 3D model, written with WebGL2 shaders
        (no three.js). This level is the starter: the texture only, no lighting.</p>
      <ul>
        <li><b>Drag</b> to orbit around the model</li>
        <li><b>Shift-drag</b> or <b>right-drag</b> to pan</li>
        <li><b>Scroll</b> to zoom, <b>R</b> to reset the view</li>
        <li>Pick a <b>model</b> in Controls, and a <b>level</b> on the left</li>
      </ul>`,
  },
  '1': {
    badge: '1·2',
    tab: 'Level 1 + 2 · Lights, material, texture',
    info: `<h2>Level 1 + 2: lights, material, texture</h2>
      <p>Blinn-Phong lighting in the fragment shader:</p>
      <ul>
        <li><b>Ambient</b>: a little light everywhere so shadows aren't black</li>
        <li><b>Directional</b>: like the sun, same direction everywhere</li>
        <li><b>Point lights</b> (up to 3): shine every way, fade with distance</li>
        <li><b>Spotlight</b>: a cone of light aimed at the model</li>
      </ul>
      <p>Each light adds <b>diffuse</b> (matte) and <b>specular</b> (shiny highlight)
        light. Change the lights, the <b>material</b> and the <b>textures</b>
        (blend two, or upload your own) in Controls. The dots in the view show
        where the lights are.</p>`,
  },
  '3': {
    tab: 'Level 3 · Make it weird',
    info: `<h2>Level 3: make it weird</h2>
      <p>Four unusual fragment shaders. Each one is its own program, compiled when
        the page loads and swapped in with <code>useProgram</code>. Pick one in
        Controls and play with its settings:</p>
      <ul>
        <li><b>Paint the dark</b>: pixels darker than a cutoff get your color</li>
        <li><b>Nearest corner</b>: each pixel takes the color of the nearest
          corner of its triangle (or a blend, with the sharpness slider)</li>
        <li><b>Barycentric bands</b>: color by how close a pixel is to its
          triangle's edges (wireframe + rings)</li>
        <li><b>Split lights</b>: an extra vertex buffer splits the triangles into
          2 groups, each lit from a different side in a different color</li>
      </ul>`,
  },
  '4': {
    tab: 'Level 4 · The light party',
    info: `<h2>Level 4: the light party</h2>
      <p>A BLINK-style projection-mapped show on a brutalist tower (after
        Crosley Tower at UC). Each scene is its own fragment shader, swapped
        with <code>useProgram</code> on a beat clock. A new scene every 16 beats.</p>
      <ul>
        <li><b>Move the mouse</b> over the building: flashlight</li>
        <li><b>Click</b>: flash + shuffle the colors</li>
        <li><b>Space</b>: play / pause · <b>1–5</b>: jump to a scene · <b>A</b>: auto · <b>F</b>: flash</li>
        <li>Pick a <b>song</b> (or upload one) in Controls and the bass drives the lights</li>
      </ul>`,
  },
};
// (I list the order myself since js objects sort number keys like '3' weird)
const LEVEL_ORDER = ['0', '1', '3', '4'];

let currentLevel = '0';

// which level is picked: '0', '1' (= levels 1 + 2), '3' or '4'
export function getLevel() {
  return currentLevel;
}

function setLevel(level) {
  currentLevel = level;
  document.getElementById('level-info').innerHTML = LEVELS[level].info;
  for (const btn of document.querySelectorAll('#tabs button')) {
    btn.classList.toggle('active', btn.dataset.level === level);
  }
  // rows tagged data-levels="1 3" only show on those levels; untagged rows always show
  for (const el of document.querySelectorAll('[data-levels]')) {
    el.hidden = !el.dataset.levels.split(' ').includes(level);
  }
  window.dispatchEvent(new CustomEvent('levelchange', { detail: { level } }));
}

// make the level menu buttons
const tabs = document.getElementById('tabs');
for (const key of LEVEL_ORDER) {
  const cfg = LEVELS[key];
  const btn = document.createElement('button');
  btn.type = 'button';
  // "Level 3 · Make it weird" -> badge "3", title "Level 3", subtitle "Make it weird"
  const [title, subtitle] = cfg.tab.split(' · ');
  btn.innerHTML = `<span class="badge">${cfg.badge ?? key}</span><span class="label"><b>${title}</b><small>${subtitle}</small></span>`;
  btn.dataset.level = key;
  btn.addEventListener('click', () => setLevel(key));
  tabs.appendChild(btn);
}


// POINT LIGHT CONTROLS
// the same rows 3 times, so I make them in a loop instead of copy pasting the html

const pointBox = document.getElementById('point-lights');
for (let i = 0; i < MAX_POINT_LIGHTS; i++) {
  const group = document.createElement('div');
  group.dataset.point = i;
  group.innerHTML = `
    <h4>Point light ${i + 1}</h4>
    <label class="ctl color"><input type="color" data-key="point${i}Color"> <span>Color</span></label>
    <label class="ctl"><span>Intensity <output data-out="point${i}Intensity"></output></span>
      <input type="range" data-key="point${i}Intensity" min="0" max="4" step="0.05"></label>
    <label class="ctl"><span>Angle around <output data-out="point${i}Azimuth"></output></span>
      <input type="range" data-key="point${i}Azimuth" min="0" max="360" step="1"></label>
    <label class="ctl"><span>Height <output data-out="point${i}Height"></output></span>
      <input type="range" data-key="point${i}Height" min="-2" max="2" step="0.05"></label>
    <label class="ctl"><span>Distance <output data-out="point${i}Distance"></output></span>
      <input type="range" data-key="point${i}Distance" min="0.6" max="4" step="0.05"></label>`;
  pointBox.appendChild(group);
}


// HOOK UP THE CONTROLS

// what the little number next to a slider says
function formatValue(key, value, input) {
  if (/Azimuth|Elevation|Angle/.test(key)) return `${Math.round(value)}°`;
  if (key === 'orbitSpeed') return `${Math.round(value)}°/s`;
  if (key === 'textureBlend') return `${Math.round(value * 100)}% B`;
  if (key === 'textureScale') return `${value}×`;
  if (key === 'bpm') return `${Math.round(value)} BPM`;
  // otherwise show as many decimals as the slider's step has (step 0.05 -> 2)
  const step = input ? input.step : '1';
  const decimals = step.includes('.') ? step.split('.')[1].length : 0;
  return Number(value).toFixed(decimals);
}

// copy state[key] into its input and its <output>
function syncControl(key) {
  const input = document.querySelector(`[data-key="${key}"]`);
  if (input) {
    if (input.type === 'checkbox') input.checked = state[key];
    else if (document.activeElement !== input) input.value = state[key];
  }
  const out = document.querySelector(`[data-out="${key}"]`);
  if (out) out.textContent = formatValue(key, state[key], input);
}

function syncAll() {
  for (const key of Object.keys(state)) syncControl(key);
  showPointLights();
  showEffectControls();
}

// level 3: only show the settings for the effect that's picked
function showEffectControls() {
  for (const group of document.querySelectorAll('[data-effect]')) {
    group.hidden = group.dataset.effect !== state.weirdEffect;
  }
}

// only show the rows for point lights that are switched on
function showPointLights() {
  for (const group of document.querySelectorAll('[data-point]')) {
    group.hidden = Number(group.dataset.point) >= state.pointCount;
  }
}

// change settings from code (main.js uses it after an upload) + update the controls
export function setState(changes) {
  Object.assign(state, changes);
  Object.keys(changes).forEach(syncControl);
}

function applyMaterialPreset(name) {
  const preset = MATERIALS[name];
  if (!preset) return; // 'custom' keeps the current values
  Object.assign(state, preset);
  MATERIAL_KEYS.forEach(syncControl);
}

for (const input of document.querySelectorAll('[data-key]')) {
  const key = input.dataset.key;
  input.addEventListener('input', () => {
    if (input.type === 'checkbox') state[key] = input.checked;
    else if (typeof DEFAULTS[key] === 'number') state[key] = Number(input.value);
    else state[key] = input.value;
    syncControl(key);

    if (key === 'pointCount') showPointLights();
    if (key === 'weirdEffect') showEffectControls();
    if (key === 'materialPreset') applyMaterialPreset(state.materialPreset);
    // moving a material slider by hand means it is no longer a preset
    if (MATERIAL_KEYS.includes(key)) {
      state.materialPreset = 'custom';
      syncControl('materialPreset');
    }
  });
}

document.getElementById('reset-lighting').addEventListener('click', () => {
  // back to the starting lights, material and textures (an uploaded texture
  // stays loaded, so it can be picked again from the menus).
  // only the level 1 + 2 settings, so level 3 + 4 keep what you picked
  for (const key of Object.keys(DEFAULTS)) {
    if (!LEVEL_3_AND_4_KEYS.includes(key)) state[key] = DEFAULTS[key];
  }
  syncAll();
});
const LEVEL_3_AND_4_KEYS = ['weirdEffect', 'weirdLightAngle', 'weirdLightSpin', 'darkColor', 'darkThreshold',
  'cornerColors', 'sharpness', 'lineColor', 'lineWidth', 'ringColor', 'ringCount', 'moveRings',
  'splitMode', 'splitColorA', 'splitColorB', 'showScene', 'bpm', 'flashlight', 'showOrbit'];

// show / hide the controls card
const controlsToggle = document.getElementById('toggle-controls');
const controlsBox = document.getElementById('controls');
controlsToggle.addEventListener('click', () => {
  controlsBox.hidden = !controlsBox.hidden;
  controlsToggle.setAttribute('aria-expanded', String(!controlsBox.hidden));
});

syncAll();
setLevel('0');
