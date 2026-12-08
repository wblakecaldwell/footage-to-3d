import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadPack, assetUrl, loadScript, fetchJson, fetchBytes } from './assets.js';
import { buildWorld } from '../../versions/v1/model/src/scene.js';
import { FLIGHTS, TOUR_ORDER } from './flights.js';
import { MODELS } from './models.js';
import { Atmosphere, TIMES, WEATHERS, FILMED_HOUR } from './weather.js';
import { createPhotoreal } from './photoreal.js';
import { parseTimeParam, parseCamParam, parsePanelParam, buildShareUrl as formatShareUrl } from './links.js';

const params = new URLSearchParams(location.search);
const fixedSize = params.get('w');
const W = +params.get('w') || innerWidth, H = +params.get('h') || innerHeight;

// ---------- renderer and environment (same look as v1) ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: !!fixedSize });
renderer.setPixelRatio(fixedSize ? 1 : Math.min(2, devicePixelRatio));
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.75;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc3cfd0, 250, 2200);
const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(70), THREE.MathUtils.degToRad(215));
const sky = new Sky(); sky.scale.setScalar(10000);
const u = sky.material.uniforms;
u.turbidity.value = 6; u.rayleigh.value = 1.4; u.mieCoefficient.value = 0.006; u.mieDirectionalG.value = 0.85;
u.sunPosition.value.copy(sunDir);
scene.add(sky);
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene(); envScene.add(sky.clone());
scene.environment = pmrem.fromScene(envScene, 0, 0.1, 20000).texture;
scene.environmentIntensity = 0.55;
const sun = new THREE.DirectionalLight(0xffe2b8, 2.6);
sun.position.copy(sunDir).multiplyScalar(200);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 10, far: 500 });
sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.3;
scene.add(sun);
const hemi = new THREE.HemisphereLight(0xcfe3f0, 0x3d5a40, 0.6);
scene.add(hemi);

const beforeWorld = new Set(scene.children);
const v1Island = buildWorld(scene); // adds lake + surrounding hills, returns the v1 island group
const lake = scene.getObjectByName('lake');
const v1Surroundings = scene.children.filter((o) => !beforeWorld.has(o) && o !== lake && o !== v1Island);

// ---------- weather and time of day ----------
const atmos = new Atmosphere({ renderer, scene, sky, sun, hemi, lake, pmrem });
atmos.adopt(v1Island);
scene.children.forEach((o) => { if (o !== v1Island && o !== lake && o.isObject3D) atmos.adopt(o, { windows: false }); });
const photoreal = createPhotoreal({ scene, atmos, renderer });
atmos.onApply = (p) => { photoreal.apply(p); if (splat) splat.setLook(p, photoreal.tintFor(p), scene.fog); };
atmos.set({ hour: parseTimeParam(params.get('time'), TIMES, FILMED_HOUR), weather: WEATHERS.some((w) => w.id === params.get('weather')) ? params.get('weather') : 'clear' }, true);

const camera = new THREE.PerspectiveCamera(45, W / H, 0.5, 20000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.49; controls.minDistance = 12; controls.maxDistance = 900;
camera.position.set(-110, 62, 88); controls.target.set(2, 12, 0); controls.update();

// ---------- models ----------
const modelGroups = { v1: v1Island };
let currentModel = 'v1';
const loader = new GLTFLoader();
let splat = null; // the splat renderer, once a splat model is loaded
// Gaussian splats: the renderer comes in its own script (explore/splat.js), loaded on first use
async function loadSplats(m, url, cuts = []) {
  if (!window.BledSplat) { window.__THREE = THREE; await loadScript(__SPLAT_URL__); } // splat.js?v=<content hash>, set by build.mjs
  if (!splat) splat = window.BledSplat.createSplatRenderer({ renderer, scene });
  const man = await fetchJson(url);
  const parts = [];
  for (const [i, u] of man.parts.entries()) { setStatus(`Loading ${m.label}… ${i + 1}/${man.parts.length}`); parts.push({ fileBytes: await fetchBytes(u) }); }
  return splat.makeModel(parts, man.matrix, cuts);
}
async function setModel(id) {
  const m = MODELS.find((x) => x.id === id);
  if (!m || !m.available) return;
  if (m.kind === 'gltf' && !modelGroups[id]) {
    setStatus(`Loading ${m.label}…`);
    let gltf;
    try { await loadPack(m.url); gltf = await loader.loadAsync(assetUrl(m.url), (e) => e.total && setStatus(`Loading ${m.label}… ${Math.round(100 * e.loaded / e.total)}%`)); }
    catch (err) { setStatus(`Couldn't load ${m.label} (${err.message}).`); return; }
    const g = gltf.scene; const tr = m.transform || {};
    if (tr.position) g.position.fromArray(tr.position);
    if (tr.rotationY) g.rotation.y = tr.rotationY;
    if (tr.scale) g.scale.setScalar(tr.scale);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    if (m.photoreal) photoreal.adoptModel(g); else atmos.adopt(g, { windows: false });
    if (m.backdrop) { const b = await photoreal.addBackdrop(m.backdrop); scene.add(b); m.backdropMesh = b; }
    if (m.splats) { // painted buildings plus splats for everything else (trees, ground), cut away where the buildings stand
      try { g.add(await loadSplats(m, m.splats, m.splatCuts || [])); } catch (err) { setStatus(`Couldn't load ${m.label} (${err.message}).`); return; }
      atmos.apply(true);
    }
    scene.add(g); modelGroups[id] = g;
    if (m.onLoad) m.onLoad(g, { scene, atmos, THREE });
    setStatus('');
  }
  if (m.kind === 'splat' && !modelGroups[id]) {
    setStatus(`Loading ${m.label}…`);
    let g;
    try { g = await loadSplats(m, m.url); } catch (err) { setStatus(`Couldn't load ${m.label} (${err.message}).`); return; }
    if (m.backdrop) { const b = await photoreal.addBackdrop(m.backdrop); scene.add(b); m.backdropMesh = b; }
    scene.add(g); modelGroups[id] = g; atmos.apply(true);
    setStatus('');
  }
  for (const [k, g] of Object.entries(modelGroups)) g.visible = k === id;
  lake.visible = !m.photoreal; photoreal.setActive(!!m.photoreal);
  for (const o of v1Surroundings) o.visible = !m.backdropMesh;
  for (const x of MODELS) if (x.backdropMesh) x.backdropMesh.visible = x.id === id;
  currentModel = id;
  window.modelReady = true;
}

// ---------- camera moves: tours, presets, transitions ----------
const VIEWS = [
  { id: 'hero', label: 'Overview', pos: [-110, 62, 88], look: [2, 12, 0] },
  { id: 'quay_side', label: 'Quay', pos: [-100, 62, -85], look: [-6, 10, 2] },
  { id: 'residence', label: 'Residence', pos: [92, 62, 82], look: [4, 12, 0] },
  { id: 'along_axis', label: 'Along the island', pos: [95, 55, 6], look: [2, 16, -2] },
  { id: 'tower_close', label: 'Tower', pos: [-58, 46, -66], look: [6, 22, -6] },
  { id: 'top_down', label: 'From above', pos: [0, 260, 1], look: [0, 0, 0] },
];
// tour speed: a multiplier on every flight's pace (saved between visits; ?speed= in the URL)
const SPEEDS = [0.5, 0.75, 1, 1.5, 2, 3];
let speed = 1;
const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)));
let play = null;        // { flight, startT, from: {pos, look}, trans, queue, tour, el }
let pausedTour = null;  // saved when user touches/drags the canvas mid-tour so they can resume
let activeView = 'hero'; // last selected named view, cleared once the visitor orbits away
const look = controls.target; // current look-at point, shared with OrbitControls
const resumeToast = document.getElementById('resume-toast');
const resumeMsg = document.getElementById('resume-msg');
function hideResumeToast() { pausedTour = null; resumeToast.hidden = true; }
function showResumeToast(saved) {
  pausedTour = saved;
  resumeMsg.textContent = saved.tour ? `Tour paused · ${saved.flight.label}` : `Paused · ${saved.flight.label}`;
  resumeToast.hidden = false;
}

function flightPose(f, t) { return { pos: f.pos(t), look: f.look(t) }; }

function startMove(target, { queue = null, tour = false, instant = false, startT = 0 } = {}) {
  // target: a flight object, or a static view { pos, look }
  hideResumeToast();
  const isFlight = target.pos instanceof Function;
  activeView = isFlight ? null : target.id;
  const f = isFlight ? target : {
    id: target.id, label: target.label, duration: 0.001, static: true,
    pos: () => new THREE.Vector3(...target.pos), look: () => new THREE.Vector3(...target.look),
  };
  const p0 = flightPose(f, startT);
  const dist = camera.position.distanceTo(p0.pos);
  play = {
    flight: f, queue, tour, startT,
    from: { pos: camera.position.clone(), look: look.clone() },
    trans: instant ? 0 : Math.min(5, Math.max(1.2, dist / 70)), // seconds to glide to the start of the move
    el: 0, // seconds into the move: the glide runs in real time, the flight itself at the chosen speed
  };
  if (instant) { camera.position.copy(p0.pos); look.copy(p0.look); camera.lookAt(look); }
  controls.enabled = false;
  document.body.classList.add('flying');
  renderTourList();
}

function stopMove() {
  if (!play) return;
  play = null; controls.enabled = true;
  document.body.classList.remove('flying');
  progress.style.width = '0'; caption.textContent = '';
  renderTourList();
}

function stepMove(dt) {
  if (!play) return;
  const { flight: f, from, trans } = play;
  play.el += play.el < trans ? dt : dt * speed;
  const el = play.el;
  if (el < trans) {
    const k = ease(el / trans);
    const p0 = flightPose(f, play.startT);
    camera.position.copy(from.pos).lerp(p0.pos, k);
    look.copy(from.look).lerp(p0.look, k);
    progress.style.width = `${play.startT * 100}%`;
  } else {
    const raw = play.startT + (el - trans) / f.duration;
    // flights are closed loops at constant speed: a single flight repeats with no seam
    const loopForever = !f.static && !play.queue;
    const t = f.static ? 1 : loopForever ? raw - Math.floor(raw) : Math.min(1, raw);
    const p = flightPose(f, t);
    camera.position.copy(p.pos); look.copy(p.look);
    progress.style.width = `${(loopForever ? t : Math.min(1, raw)) * 100}%`;
    if (raw >= 1 && !loopForever) {
      if (play.queue && play.queue.length) {
        const [next, ...rest] = play.queue;
        startMove(next, { queue: rest.length ? rest : (play.tour ? tourQueue() : null), tour: play.tour });
      } else { stopMove(); }
      return;
    }
  }
  caption.textContent = f.static ? '' : f.label;
  camera.lookAt(look);
}

const byId = (id) => FLIGHTS.find((f) => f.id === id);
const tourQueue = () => TOUR_ORDER.map(byId);
function startTour(instant = false) { const [first, ...rest] = tourQueue(); startMove(first, { queue: rest, tour: true, instant }); }

// pause a tour the moment the visitor takes control, offering a one-tap Resume pill
for (const ev of ['pointerdown', 'wheel', 'touchstart']) renderer.domElement.addEventListener(ev, () => {
  activeView = null;
  if (play && !play.flight.static) {
    const raw = play.el < play.trans ? play.startT : play.startT + (play.el - play.trans) / play.flight.duration;
    const t = play.queue ? Math.min(0.99, raw) : raw - Math.floor(raw);
    const saved = { flight: play.flight, queue: play.queue, tour: play.tour, t };
    stopMove();
    showResumeToast(saved);
  } else {
    stopMove();
  }
  if (panelShare && !panelShare.hidden) { shareState.mode = 'cam'; renderShareUI(); }
}, { passive: true });

document.getElementById('resume-btn').addEventListener('click', () => {
  if (!pausedTour) return;
  const s = pausedTour;
  startMove(s.flight, { queue: s.queue, tour: s.tour, startT: s.t });
});
document.getElementById('resume-dismiss').addEventListener('click', () => hideResumeToast());

// ---------- panel UI ----------
const panel = document.getElementById('panel');
const toggle = document.getElementById('toggle');
const tourList = document.getElementById('tours');
const viewList = document.getElementById('views');
const status = document.getElementById('status');
const progress = document.getElementById('progress-bar');
const caption = document.getElementById('caption');
const setStatus = (s) => { status.textContent = s; };
const speedList = document.getElementById('speeds');
function setSpeed(x) { speed = x; store.set('bled-speed', String(x)); renderSpeedUI(); }
function renderSpeedUI() { speedList.replaceChildren(...SPEEDS.map((x) => button(`${x}×`, `chip${x === speed ? ' on' : ''}`, () => setSpeed(x), `Tours at ${x}× speed`))); }
const timeSlider = document.getElementById('time');
const timeLabel = document.getElementById('time-label');
const timeList = document.getElementById('times');
const weatherList = document.getElementById('weathers');
const fmtHour = (h) => { const m = Math.round(h * 60) % (24 * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
function setAtmos(o) { atmos.set(o); renderAtmosUI(); }
function renderAtmosUI() {
  timeSlider.value = atmos.hour; timeLabel.textContent = fmtHour(atmos.hour);
  timeList.replaceChildren(...TIMES.map((t) => button(t.label, `chip${Math.abs(t.hour - atmos.hour) < 0.05 ? ' on' : ''}`, () => setAtmos({ hour: t.hour }))));
  weatherList.replaceChildren(...WEATHERS.map((w) => button(w.label, `chip${w.id === atmos.weather ? ' on' : ''}`, () => setAtmos({ weather: w.id }))));
}
timeSlider.addEventListener('input', () => { atmos.set({ hour: +timeSlider.value }, true); renderAtmosUI(); });

const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } } };
function setPanel(open, persist = true) {
  document.body.classList.toggle('panel-closed', !open);
  toggle.setAttribute('aria-expanded', String(open));
  if (persist) store.set('bled-panel', open ? 'open' : 'closed');
}
const panelParam = parsePanelParam(params.get('panel'));
if (panelParam !== null) setPanel(panelParam, false);
else setPanel(store.get('bled-panel') !== 'closed' && !params.has('w'), false);
toggle.addEventListener('click', () => setPanel(document.body.classList.contains('panel-closed')));
document.getElementById('close').addEventListener('click', () => setPanel(false));

// ---------- share link panel ----------
const panelMain = document.getElementById('panel-main');
const panelShare = document.getElementById('panel-share');
const shareModeBtns = [...document.querySelectorAll('#share-mode button')];
const sharePicks = document.getElementById('share-picks');
const shareCamNote = document.getElementById('share-cam-note');
const shareSpeedRow = document.getElementById('share-speed-row');
const shareSpeeds = document.getElementById('share-speeds');
const shareTime = document.getElementById('share-time');
const shareTimeLabel = document.getElementById('share-time-label');
const shareTimes = document.getElementById('share-times');
const shareWeathers = document.getElementById('share-weathers');
const shareHide = document.getElementById('share-hide');
const shareUrlInput = document.getElementById('share-url');
const shareCopyBtn = document.getElementById('share-copy');
const shareTestLink = document.getElementById('share-test');
const shareState = { mode: 'view', tour: 'all', view: 'hero', hide: true };

function buildShareUrl() {
  return formatShareUrl({
    base: location.href,
    mode: shareState.mode,
    tour: shareState.tour,
    view: shareState.view,
    cam: { pos: camera.position.toArray(), look: look.toArray() },
    speed,
    hour: atmos.hour,
    weather: atmos.weather,
    hide: shareState.hide,
    times: TIMES,
    defaultHour: FILMED_HOUR,
  });
}

function updateShareUrl() {
  const url = buildShareUrl();
  shareUrlInput.value = url;
  shareTestLink.href = url;
  return url;
}

function applyShareTarget() {
  if (shareState.mode === 'tour') {
    if (shareState.tour === 'all') startTour();
    else if (byId(shareState.tour)) startMove(byId(shareState.tour));
  } else if (shareState.mode === 'view') {
    const v = VIEWS.find((x) => x.id === shareState.view) || VIEWS[0];
    startMove(v);
  } else {
    activeView = null;
    stopMove();
  }
}

function renderShareUI() {
  for (const b of shareModeBtns) {
    const on = b.dataset.mode === shareState.mode;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', String(on));
  }
  sharePicks.hidden = shareState.mode === 'cam';
  shareCamNote.hidden = shareState.mode !== 'cam';
  if (shareState.mode === 'tour') {
    sharePicks.replaceChildren(
      button('Full tour', `chip${shareState.tour === 'all' ? ' on' : ''}`, () => { shareState.tour = 'all'; applyShareTarget(); renderShareUI(); }),
      ...FLIGHTS.map((f) => button(f.label, `chip${shareState.tour === f.id ? ' on' : ''}`, () => { shareState.tour = f.id; applyShareTarget(); renderShareUI(); })),
    );
  } else if (shareState.mode === 'view') {
    sharePicks.replaceChildren(
      ...VIEWS.map((v) => button(v.label, `chip${shareState.view === v.id ? ' on' : ''}`, () => { shareState.view = v.id; applyShareTarget(); renderShareUI(); })),
    );
  }
  shareSpeedRow.hidden = shareState.mode !== 'tour';
  shareSpeeds.replaceChildren(...SPEEDS.map((x) => button(`${x}×`, `chip${x === speed ? ' on' : ''}`, () => { setSpeed(x); renderShareUI(); })));
  shareTime.value = atmos.hour;
  shareTimeLabel.textContent = fmtHour(atmos.hour);
  shareTimes.replaceChildren(...TIMES.map((t) => button(t.label, `chip${Math.abs(t.hour - atmos.hour) < 0.05 ? ' on' : ''}`, () => { setAtmos({ hour: t.hour }); renderShareUI(); })));
  shareWeathers.replaceChildren(...WEATHERS.map((w) => button(w.label, `chip${w.id === atmos.weather ? ' on' : ''}`, () => { setAtmos({ weather: w.id }); renderShareUI(); })));
  shareHide.checked = shareState.hide;
  updateShareUrl();
}

function setShareMode(on) {
  if (on) {
    if (play && play.tour) { shareState.mode = 'tour'; shareState.tour = 'all'; }
    else if (play && !play.flight.static) { shareState.mode = 'tour'; shareState.tour = play.flight.id; }
    else if (activeView && VIEWS.some((v) => v.id === activeView)) { shareState.mode = 'view'; shareState.view = activeView; }
    else { shareState.mode = 'cam'; }
    renderShareUI();
  }
  document.body.classList.toggle('sharing', on);
  panelMain.hidden = on;
  panelShare.hidden = !on;
}

document.getElementById('share-btn').addEventListener('click', () => setShareMode(true));
document.getElementById('share-back').addEventListener('click', () => setShareMode(false));
document.getElementById('share-close').addEventListener('click', () => { setShareMode(false); setPanel(false); });
for (const b of shareModeBtns) {
  b.addEventListener('click', () => { shareState.mode = b.dataset.mode; applyShareTarget(); renderShareUI(); });
}
shareTime.addEventListener('input', () => { atmos.set({ hour: +shareTime.value }, true); renderAtmosUI(); renderShareUI(); });
shareHide.addEventListener('change', () => { shareState.hide = shareHide.checked; updateShareUrl(); });
shareUrlInput.addEventListener('click', () => shareUrlInput.select());
controls.addEventListener('end', () => { if (!panelShare.hidden && shareState.mode === 'cam') updateShareUrl(); });
let copyTimer = 0;
shareCopyBtn.addEventListener('click', async () => {
  const url = updateShareUrl();
  let ok = false;
  try { await navigator.clipboard.writeText(url); ok = true; } catch { /* fallback below */ }
  if (!ok) { shareUrlInput.select(); try { ok = document.execCommand('copy'); } catch { ok = false; } }
  shareCopyBtn.textContent = ok ? 'Copied!' : 'Select link above';
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => { shareCopyBtn.textContent = 'Copy link'; }, 1800);
});

function button(label, cls, onClick, title = '') {
  const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = label;
  if (title) b.title = title; b.addEventListener('click', onClick); return b;
}
function renderTourList() {
  tourList.replaceChildren();
  const touring = play && play.tour;
  tourList.appendChild(button(touring ? 'Stop tour' : 'Play full tour', 'tour primary', () => (touring ? stopMove() : startTour()),
    'Plays every flight in a loop (T)'));
  FLIGHTS.forEach((f, i) => {
    const active = play && play.flight.id === f.id;
    const b = button(`${i + 1}  ${f.label}`, `tour${active ? ' active' : ''}`, () => (active ? stopMove() : startMove(f)), f.blurb);
    tourList.appendChild(b);
  });
}
function renderViewList() {
  viewList.replaceChildren(...VIEWS.map((v) => button(v.label, 'chip', () => startMove(v))));
}
{ const want = +params.get('speed') || +store.get('bled-speed'); if (SPEEDS.includes(want)) speed = want; }
renderTourList(); renderViewList(); renderAtmosUI(); renderSpeedUI();

addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('input,select,textarea')) return;
  if (e.key === 'h' || e.key === 'H') setPanel(document.body.classList.contains('panel-closed'));
  else if (e.key === 'Escape') { if (!panelShare.hidden) setShareMode(false); else { hideResumeToast(); stopMove(); } }
  else if (e.key === 't' || e.key === 'T') (play && play.tour ? stopMove() : startTour());
  else if (/^[1-9]$/.test(e.key) && FLIGHTS[+e.key - 1]) startMove(FLIGHTS[+e.key - 1]);
  else if (e.key === '-' || e.key === '_') setSpeed(SPEEDS[Math.max(0, SPEEDS.indexOf(speed) - 1)]);
  else if (e.key === '=' || e.key === '+') setSpeed(SPEEDS[Math.min(SPEEDS.length - 1, SPEEDS.indexOf(speed) + 1)]);
  else if (e.key === 'w' || e.key === 'W') { const i = WEATHERS.findIndex((w) => w.id === atmos.weather); setAtmos({ weather: WEATHERS[(i + 1) % WEATHERS.length].id }); }
  else if (e.key === 'n' || e.key === 'N') { const i = TIMES.findIndex((t) => t.hour > atmos.hour + 0.05); setAtmos({ hour: (TIMES[i] || TIMES[0]).hour }); }
});

// while flying, the panel dims; moving the mouse brings it back for a moment
let wakeTimer = 0;
addEventListener('pointermove', () => { document.body.classList.add('awake'); clearTimeout(wakeTimer); wakeTimer = setTimeout(() => document.body.classList.remove('awake'), 2200); });

// ---------- loop ----------
addEventListener('resize', () => {
  if (fixedSize) return;
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight);
});
let last = performance.now() / 1000;
function loop() {
  const now = performance.now() / 1000;
  if (play) stepMove(Math.min(0.1, now - last)); else controls.update();
  atmos.setTime(now); atmos.update(Math.min(0.1, now - last), camera); photoreal.update(); last = now;
  if (splat) splat.update(camera);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
const startModel = params.get('model');
if (startModel) setModel(startModel);
else window.modelReady = true;
if (params.get('tour') === 'all') startTour(true);
else if (params.get('tour') && byId(params.get('tour'))) startMove(byId(params.get('tour')), { instant: true });
else if (params.get('view') && VIEWS.some((v) => v.id === params.get('view'))) {
  const v = VIEWS.find((x) => x.id === params.get('view'));
  activeView = v.id;
  camera.position.fromArray(v.pos); controls.target.fromArray(v.look); controls.update();
} else if (params.get('cam')) {
  const c = parseCamParam(params.get('cam'));
  if (c) {
    activeView = null;
    camera.position.fromArray(c.pos); controls.target.fromArray(c.look); controls.update();
  }
}
loop();

// hooks for headless checks: pose the camera at time t (0..1) of a flight and render one frame
// time: seconds into the clip; animated weather repeats exactly over the flight's duration
window.__pose = (id, t, time = 0, spd = 1) => {
  stopMove(); const f = byId(id); const p = flightPose(f, t);
  camera.position.copy(p.pos); camera.lookAt(p.look); look.copy(p.look);
  atmos.setTime(t * f.duration / spd, f.duration / spd); atmos.update(0, camera); photoreal.update();
  return capture();
};
// one finished frame; splats are sorted for this exact camera first
async function capture() {
  camera.updateMatrixWorld();
  if (splat) { await splat.prepare(camera); renderer.render(scene, camera); await splat.prepare(camera); }
  renderer.render(scene, camera); return renderer.domElement.toDataURL('image/jpeg', 0.85);
}
window.__flights = FLIGHTS.map((f) => f.id);
window.__FLIGHTS = FLIGHTS;
// clearance of a flight above (or beside) the visible model: smallest distance from the camera to any surface
window.__view = (id) => {
  stopMove(); const v = VIEWS.find((x) => x.id === id); camera.position.fromArray(v.pos); look.fromArray(v.look); camera.lookAt(look);
  atmos.update(0, camera); photoreal.update(); return capture();
};
window.__height = (x, z) => { const r = new THREE.Raycaster(new THREE.Vector3(x, 200, z), new THREE.Vector3(0, -1, 0)); const h = r.intersectObject(modelGroups[currentModel], true)[0]; return h ? h.point.y : 0; };
window.__clearance = (id, samples = 600) => {
  const f = byId(id), ray = new THREE.Raycaster(), dirs = [[0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]].map((d) => new THREE.Vector3(...d));
  const targets = [modelGroups[currentModel]]; let worst = { d: 1e9 };
  for (let i = 0; i < samples; i++) {
    const t = i / samples, p = f.pos(t);
    for (const d of dirs) { ray.set(p, d); ray.far = 60; const h = ray.intersectObjects(targets, true)[0]; if (h && h.distance < worst.d) worst = { d: h.distance, t, p: p.toArray().map((v) => +v.toFixed(1)) }; }
  }
  return worst;
};
window.__atmosObj = atmos; window.__photoreal = photoreal; window.__models = modelGroups;
window.__atmos = (o) => { atmos.set(o, true); atmos.update(0, camera); renderAtmosUI(); };
window.ready = true;
