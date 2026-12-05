import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { buildWorld } from './scene.js';

const params = new URLSearchParams(location.search);
const W = +params.get('w') || window.innerWidth, H = +params.get('h') || window.innerHeight;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(params.get('w') ? 1 : Math.min(2, devicePixelRatio));
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.75;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc3cfd0, 250, 2200);

// warm low sun: the flight was shot in late, golden light
const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(70), THREE.MathUtils.degToRad(215));
const sky = new Sky(); sky.scale.setScalar(10000);
Object.assign(sky.material.uniforms, {});
sky.material.uniforms.turbidity.value = 6; sky.material.uniforms.rayleigh.value = 1.4;
sky.material.uniforms.mieCoefficient.value = 0.006; sky.material.uniforms.mieDirectionalG.value = 0.85;
sky.material.uniforms.sunPosition.value.copy(sunDir);
scene.add(sky);
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene(); const sky2 = sky.clone(); envScene.add(sky2);
scene.environment = pmrem.fromScene(envScene, 0, 0.1, 20000).texture;
scene.environmentIntensity = 0.55;

const sun = new THREE.DirectionalLight(0xffe2b8, 2.6);
sun.position.copy(sunDir).multiplyScalar(200);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 10, far: 500 });
sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.3;
scene.add(sun);
scene.add(new THREE.HemisphereLight(0xcfe3f0, 0x3d5a40, 0.6));

const island = buildWorld(scene);

const camera = new THREE.PerspectiveCamera(50, W / H, 0.5, 20000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.49; controls.minDistance = 20; controls.maxDistance = 900;

// camera presets chosen to match moments in the fly-by
export const VIEWS = {
  quay_side:     { pos: [-100, 62, -85], target: [-6, 10, 2], fov: 42 }, // ~0:07, from the north-west: quay along the near shore, jetty at the west tip
  lawn_path:     { pos: [-78, 62, 88], target: [4, 10, 2], fov: 50 },     // ~2:20, path sweeping down to the quay
  residence:     { pos: [92, 62, 82], target: [4, 12, 0], fov: 48 },      // ~3:32, houses in front of the church
  along_axis:    { pos: [95, 55, 6], target: [2, 16, -2], fov: 48 },      // ~3:56, looking along the island
  north_tower:   { pos: [-60, 55, -120], target: [0, 14, 0], fov: 40 },    // north side, tower and nave
  top_down:      { pos: [0, 260, 1], target: [0, 0, 0], fov: 40 },
  tower_close:   { pos: [-58, 46, -66], target: [6, 22, -6], fov: 40 },
  hero:          { pos: [-110, 62, 88], target: [2, 12, 0], fov: 42 },
};

function setView(name) {
  const v = VIEWS[name];
  camera.position.set(...v.pos); controls.target.set(...v.target); camera.fov = v.fov;
  camera.updateProjectionMatrix(); controls.update();
}
setView(params.get('view') || 'hero');

window.renderView = (name) => { setView(name); renderer.render(scene, camera); return renderer.domElement.toDataURL('image/png'); };
window.VIEWS = VIEWS;
window.exportGLB = () => new Promise((res, rej) => {
  new GLTFExporter().parse(island, (buf) => {
    const bytes = new Uint8Array(buf); let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    res(btoa(s));
  }, rej, { binary: true });
});

const ui = document.getElementById('views');
if (ui) {
  for (const k of Object.keys(VIEWS)) {
    const b = document.createElement('button'); b.textContent = k.replace('_', ' ');
    b.onclick = () => setView(k); ui.appendChild(b);
  }
}

window.addEventListener('resize', () => {
  if (params.get('w')) return;
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight);
});
(function loop() { controls.update(); renderer.render(scene, camera); requestAnimationFrame(loop); })();
window.ready = true;
