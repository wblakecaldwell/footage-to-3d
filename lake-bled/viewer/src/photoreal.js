// Photoreal mode, used with photogrammetry models (v2 and later):
//  - a reflective lake (planar reflections of the island and sky, with moving ripples)
//  - the photo-textured model keeps the light baked into its photos, re-tinted by the time of day and
//    weather, with real lights added on top (floodlights at night) and snow and rain on its surfaces
// Everything is generated in code; the ripple normal map is procedural noise.
import * as THREE from 'three';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { assetUrl, fetchJson, loadPack } from './assets.js';

function hash(x, y, s) { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); }

// tileable ripple normal map from summed periodic waves
function rippleNormals(N = 512) {
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(N, N);
  const waves = Array.from({ length: 28 }, (_, i) => {
    const k = 2 + Math.floor(hash(i, 1, 5) * 22), a = hash(i, 2, 5) * Math.PI * 2;
    return { kx: Math.round(Math.cos(a) * k), kz: Math.round(Math.sin(a) * k), p: hash(i, 3, 5) * 6.283, amp: 1 / (2 + k * 0.4) };
  });
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let dx = 0, dz = 0;
    for (const w of waves) { const ph = 2 * Math.PI * (w.kx * x + w.kz * y) / N + w.p; const c = Math.cos(ph) * w.amp; dx += c * w.kx; dz += c * w.kz; }
    const nx = -dx * 0.06, nz = -dz * 0.06, inv = 1 / Math.hypot(nx, nz, 1), i = (y * N + x) * 4;
    img.data[i] = (nx * inv * 0.5 + 0.5) * 255; img.data[i + 1] = (nz * inv * 0.5 + 0.5) * 255; img.data[i + 2] = (inv * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace;
  return t;
}

export function createPhotoreal({ scene, atmos, renderer }) {
  const water = new Water(new THREE.CircleGeometry(2200, 96), {
    textureWidth: 1024, textureHeight: 1024, waterNormals: rippleNormals(), sunDirection: new THREE.Vector3(0, 1, 0),
    sunColor: 0xffffff, waterColor: 0x1a8a96, distortionScale: 1.2, fog: true,
  });
  water.rotation.x = -Math.PI / 2; water.position.y = 0.02; water.visible = false; water.name = 'photoreal_lake';
  // ripples move at rates the atmosphere can snap to whole cycles, so tour videos still loop
  const U = water.material.uniforms;
  U.size.value = 24.0;
  U.rf0u = { value: 0.03 }; U.calm = { value: 0.3 }; U.reflAmt = { value: 0.55 };
  U.rates = { value: [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()] };
  water.material.fragmentShader = water.material.fragmentShader
    .replace('uniform float time;', 'uniform float time; uniform vec2 rates[4]; uniform float rf0u, calm, reflAmt;')
    .replace('( vec3( 0.1 ) + reflectionSample * 0.9 + reflectionSample * specularLight )', '( vec3( 0.04 ) + reflectionSample * reflAmt + reflectionSample * specularLight )')
    .replace('float rf0 = 0.3;', 'float rf0 = rf0u;')
    .replace('vec3 surfaceNormal = normalize( noise.xzy * vec3( 1.5, 1.0, 1.5 ) );', 'vec3 surfaceNormal = normalize( noise.xzy * vec3( calm, 1.0, calm ) );')
    .replace('vec3 scatter = max( 0.0, dot( surfaceNormal, eyeDirection ) ) * waterColor;', 'vec3 scatter = ( 0.35 + 0.65 * max( 0.0, dot( surfaceNormal, eyeDirection ) ) ) * waterColor;')
    .replace(/vec2 uv0 = [^\n]*\n[^\n]*\n[^\n]*\n[^\n]*\n/, `vec2 uv0 = ( uv / 103.0 ) + rates[0];
					vec2 uv1 = uv / 107.0 - rates[1];
					vec2 uv2 = uv / vec2( 8907.0, 9803.0 ) + rates[2];
					vec2 uv3 = uv / vec2( 1091.0, 1027.0 ) - rates[3];
`);
  scene.add(water);

  const photoMats = new Set();
  const backdrops = [];
  // a 360° photo of the shore, made from the video frames, on an open cylinder around the island
  async function addBackdrop(url) {
    const info = await fetchJson(url.replace(/\.webp$/, '.json'));
    await loadPack(url); const tex = await new THREE.TextureLoader().loadAsync(assetUrl(url)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const N = 512, pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const a = i / N * Math.PI * 2, x = info.center[0] + Math.cos(a) * info.R, z = info.center[1] + Math.sin(a) * info.R;
      pos.push(x, info.Y0, z, x, info.Y1, z); uv.push(i / N, 0, i / N, 1);
      if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, toneMapped: false });
    const mesh = new THREE.Mesh(g, m); mesh.renderOrder = -0.4; mesh.name = 'photo_backdrop'; mesh.frustumCulled = false;
    backdrops.push(m); apply(atmos.cur);
    return mesh;
  }
  let ref = null; // the baked-light tint at the filmed hour, so "as filmed" shows the photos unchanged
  const tintOf = (p) => {
    const sun = p.sunCol.clone().multiplyScalar(Math.max(p.sunI, 0) / 2.6 * 0.6);
    const sky = p.skyLight.clone().multiplyScalar(p.hemiI / 0.6 * 0.4);
    return sun.add(sky);
  };

  // the tint that turns the light of the filmed hour into the light of p
  function tintFor(p) {
    if (!ref) ref = tintOf(atmos.params(atmos.constructor.FILMED || 18.9, 'clear'));
    const t = tintOf(p); return new THREE.Color(t.r / ref.r, t.g / ref.g, t.b / ref.b);
  }
  function apply(p) {
    const k = tintFor(p);
    // keep a floor of moonlit / twilight visibility, and compensate the exposure change
    // (photo materials skip tone mapping, so no exposure compensation is needed) k.r = Math.max(k.r, 0.025); k.g = Math.max(k.g, 0.03); k.b = Math.max(k.b, 0.045);
    for (const m of photoMats) { m.emissive.copy(k); }
    for (const m of backdrops) { m.color.copy(k).multiplyScalar(1 - 0.3 * p.wet); }
    // water
    const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - Math.max(p.el, -5)), THREE.MathUtils.degToRad(p.theta));
    U.sunDirection.value.copy(sunDir);
    U.sunColor.value.copy(p.sunCol).multiplyScalar(Math.min(1, p.sunI / 2.6) * (1 - 0.8 * p.cloud) + 0.02);
    U.waterColor.value.copy(new THREE.Color(0x1a8a96).lerp(new THREE.Color(0x2b4a4e), Math.min(1, p.cloud * 0.8)).multiplyScalar((0.06 + 0.94 * p.day) * Math.max(0.35, k.g)));
    U.distortionScale.value = 1.2 + 3 * p.rain; U.calm.value = 0.3 + 0.9 * p.rain;
  }

  return {
    water,
    addBackdrop,
    adoptModel(root) {
      root.traverse((o) => {
        if (!o.isMesh) return;
        const m = o.material;
        // the photo texture already holds real light and shade: show it as emitted light, tinted by the
        // atmosphere, and let scene lights add only a little on top (mostly at night: floodlights)
        m.emissiveMap = m.map; m.emissive = new THREE.Color(1, 1, 1); m.color.setScalar(0.08);
        m.toneMapped = false; // the photos are already display-ready colour; tone mapping would flatten them
        m.envMapIntensity = 0.3; m.roughness = 1; m.metalness = 0; m.metalnessMap = null;
        m.name = 'photo'; m.needsUpdate = true;
        photoMats.add(m);
        o.castShadow = false; o.receiveShadow = true;
      });
      atmos.adopt(root, { windows: false });
      // no specular sheen: the photos already hold the real reflections (shiny roofs read as ice otherwise)
      for (const m of photoMats) {
        const prev = m.onBeforeCompile;
        m.onBeforeCompile = (sh, r) => {
          if (prev) prev(sh, r);
          sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= 0.0; reflectedLight.indirectSpecular *= 0.0;');
        };
        m.needsUpdate = true;
      }
      apply(atmos.cur);
    },
    setActive(on) { water.visible = on; },
    apply, tintFor,
    update() {
      const r = (x) => atmos.rate(x) * atmos.time;
      U.rates.value[0].set(r(1 / 17) % 1, r(1 / 29) % 1); U.rates.value[1].set(r(1 / 19) % 1, r(1 / 31) % 1);
      U.rates.value[2].set(r(1 / 101) % 1, r(1 / 97) % 1); U.rates.value[3].set(r(1 / 109) % 1, r(1 / 113) % 1);
    },
  };
}
