// Weather and time of day for the explorer. Two independent settings:
//   time of day: an hour from 4:30 to 23:30, which moves the sun and everything lit by it
//   weather:     clear, mist, overcast, rain or snow
// Everything here is generated in code (no images): cloud and mist textures are procedural noise.
//
// Every animated element (rain, snow, mist drift, water ripples) is driven by `time`. Rates can be
// snapped so they repeat exactly over a loop length, which keeps rendered tour videos seamless.
import * as THREE from 'three';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, k) => a + (b - a) * k;
const col = (h) => new THREE.Color(h);
const mixC = (a, b, k) => a.clone().lerp(b, k);

// ---- sun path (a summer day; the late-afternoon sun matches the light in the footage) ----
export const FILMED_HOUR = 18.9;
export function sunAngles(h) {
  const el = 62 * Math.sin(Math.PI * (h - 5.5) / 15);           // degrees above the horizon
  const theta = 215 - (h - FILMED_HOUR) * 15;                     // three.js azimuth, degrees
  return { el, theta };
}
const dirFrom = (el, theta) => new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - el), THREE.MathUtils.degToRad(theta));

export const TIMES = [
  { id: 'dawn', label: 'Dawn', hour: 5.6 },
  { id: 'morning', label: 'Morning', hour: 8 },
  { id: 'noon', label: 'Midday', hour: 13 },
  { id: 'filmed', label: 'As filmed', hour: FILMED_HOUR },
  { id: 'golden', label: 'Golden hour', hour: 20.15 },
  { id: 'blue', label: 'Blue hour', hour: 21.05 },
  { id: 'night', label: 'Night', hour: 23 },
];

export const WEATHERS = [
  { id: 'clear', label: 'Clear', cloud: 0.12, fogNear: 250, fogFar: 2200, mist: 0, rain: 0, snow: 0, wet: 0, cover: 0, gloom: 0 },
  { id: 'mist', label: 'Mist', cloud: 0.25, fogNear: 30, fogFar: 1000, mist: 1, rain: 0, snow: 0, wet: 0.15, cover: 0, gloom: 0.1 },
  { id: 'overcast', label: 'Overcast', cloud: 1, fogNear: 120, fogFar: 1500, mist: 0, rain: 0, snow: 0, wet: 0, cover: 0, gloom: 0.35 },
  { id: 'rain', label: 'Rain', cloud: 1, fogNear: 50, fogFar: 750, mist: 0.25, rain: 1, snow: 0, wet: 1, cover: 0, gloom: 0.6 },
  { id: 'snow', label: 'Snow', cloud: 0.95, fogNear: 70, fogFar: 900, mist: 0, rain: 0, snow: 1, wet: 0, cover: 1, gloom: 0.25 },
];

// ---------------- procedural textures ----------------
function hash(x, y, s) { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); }
// tileable value-noise fBm into a single-channel canvas texture
function noiseTexture(w, h, { octaves = 5, base = 4, seed = 1, stretch = 1 } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(w, h);
  const field = new Float32Array(w * h);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const fx = base * (1 << o) * stretch, fy = base * (1 << o);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x / w * fx, v = y / h * fy, x0 = Math.floor(u), y0 = Math.floor(v), tx = u - x0, ty = v - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const g = (i, j) => hash(((x0 + i) % fx + fx) % fx, ((y0 + j) % fy + fy) % fy, seed + o);
      field[y * w + x] += amp * lerp(lerp(g(0, 0), g(1, 0), sx), lerp(g(0, 1), g(1, 1), sx), sy);
    }
    total += amp; amp *= 0.5;
  }
  for (let i = 0; i < w * h; i++) { const v = field[i] / total * 255; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace;
  return t;
}

// ---------------- the atmosphere ----------------
export class Atmosphere {
  constructor({ renderer, scene, sky, sun, hemi, lake, pmrem }) {
    Object.assign(this, { renderer, scene, sky, sun, hemi, lake, pmrem });
    this.hour = FILMED_HOUR; this.weather = 'clear';
    this.cur = null; this.target = null; this.blend = 1;
    this.time = 0; this.loopLen = 0;
    this.lakeBase = lake ? { color: lake.material.color.clone(), rough: lake.material.roughness, ns: lake.material.normalScale.x } : null;
    this.patched = new Set(); this.windowMats = new Set();
    this.uniforms = { uSnow: { value: 0 }, uWet: { value: 0 } };
    this.buildClouds(); this.buildStars(); this.buildMist(); this.buildRain(); this.buildSnow(); this.buildLights();
    this.envScene = new THREE.Scene(); this.envScene.add(sky.clone()); this.envDome = this.dome.clone(); this.envScene.add(this.envDome);
    this.envKey = ''; this.envAt = -1;
    this.set({}, true);
  }

  // ---- building ----
  buildClouds() {
    const tex = noiseTexture(512, 256, { octaves: 6, base: 4, seed: 3, stretch: 2 });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(6000, 48, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
      uniforms: { map: { value: tex }, cover: { value: 0 }, base: { value: 0 }, top: { value: col(0xffffff) }, horizon: { value: col(0xffffff) }, glow: { value: col(0xffffff) }, sunDir: { value: new THREE.Vector3() }, drift: { value: 0 } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform sampler2D map; uniform float cover, drift, base; uniform vec3 top, horizon, glow, sunDir; varying vec3 vDir;
        void main(){
          float y = vDir.y; if (y < -0.02) discard;
          vec2 uv = vec2(atan(vDir.z, vDir.x) / 6.2831853 + drift, 0.12 + 0.88 * (1.0 - pow(max(y, 0.0), 0.5)));
          float n = texture2D(map, uv).r * 0.7 + texture2D(map, uv * vec2(3.0, 2.0) + 0.37).r * 0.3;
          float a = smoothstep(1.0 - cover - 0.08, 1.0 - cover + 0.32, n) * smoothstep(-0.02, 0.06, y);
          a = max(a, smoothstep(0.85, 1.0, cover));               // full overcast: a solid deck
          float shade = mix(0.78, 1.04, n);
          shade = mix(shade, 1.0, base * (1.0 - a));
          a = max(a, base);                                       // after sunset the dome is the whole sky
          vec3 c = mix(horizon, top, smoothstep(0.0, 0.5, y)) * shade;
          c += glow * pow(max(dot(vDir, sunDir), 0.0), 6.0) * (1.0 - 0.6 * cover);
          gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.dome.renderOrder = -1; this.dome.frustumCulled = false;
    this.scene.add(this.dome);
  }

  buildStars() {
    const N = 2500, pos = new Float32Array(N * 3), size = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const u = hash(i, 1, 9), v = hash(i, 2, 9); const th = u * Math.PI * 2, y = 0.05 + 0.95 * v;
      const r = Math.sqrt(1 - y * y); pos.set([Math.cos(th) * r * 5500, y * 5500, Math.sin(th) * r * 5500], i * 3);
      size[i] = 0.6 + 2.2 * Math.pow(hash(i, 3, 9), 6);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('size', new THREE.BufferAttribute(size, 1));
    this.stars = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, uniforms: { opacity: { value: 0 } },
      vertexShader: 'attribute float size; void main(){ gl_PointSize = size * 1.6; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform float opacity; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.85,0.9,1.0), opacity * smoothstep(0.5, 0.1, d)); }',
    }));
    this.stars.frustumCulled = false; this.stars.renderOrder = -0.5; // over the dome
    this.scene.add(this.stars);
  }

  buildMist() {
    // stacked translucent sheets of drifting noise, thickest at the water
    const tex = noiseTexture(256, 256, { octaves: 5, base: 3, seed: 11 });
    this.mist = new THREE.Group();
    this.mistMats = [];
    [1.5, 4, 7.5, 12, 18].forEach((y, i) => {
      const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, fog: true,
        uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: tex }, color: { value: col(0xffffff) }, amount: { value: 0 }, offset: { value: new THREE.Vector2() }, layer: { value: i } }]),
        vertexShader: `varying vec2 vUv; varying vec3 vW;
          #include <fog_pars_vertex>
          void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position,1.0); vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
          }`,
        fragmentShader: `uniform sampler2D map; uniform vec3 color; uniform float amount, layer; uniform vec2 offset; varying vec2 vUv; varying vec3 vW;
          #include <fog_pars_fragment>
          void main(){
            vec2 uv = vUv * 7.0 + offset + layer * 0.31;
            float n = texture2D(map, uv).r * 0.65 + texture2D(map, vUv * 16.1 - offset + layer * 0.53).r * 0.35;
            float edge = 1.0 - smoothstep(600.0, 1100.0, length(vW.xz));
            float a = smoothstep(0.32, 0.8, n) * amount * (0.55 - layer * 0.08) * edge;
            gl_FragColor = vec4(color, a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            #include <fog_fragment>
          }`,
      });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), m); p.rotation.x = -Math.PI / 2; p.position.y = y; p.renderOrder = 2;
      this.mist.add(p); this.mistMats.push(m);
    });
    this.scene.add(this.mist);
  }

  particleBox() { return { B: 90, H: 60 }; }
  buildRain() {
    const N = 9000, seed = new Float32Array(N * 2 * 3), end = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) { const s = [hash(i, 4, 1), hash(i, 5, 1), hash(i, 6, 1)]; seed.set(s, i * 6); seed.set(s, i * 6 + 3); end[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    this.rainMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { phase: { value: 0 }, cam: { value: new THREE.Vector3() }, amount: { value: 0 }, color: { value: col(0xffffff) } }]),
      vertexShader: `attribute vec3 seed; attribute float aEnd; uniform float phase; uniform vec3 cam; varying float vA;
        #include <fog_pars_vertex>
        void main(){
          const float B = 90.0, H = 60.0;
          vec3 p;
          p.y = cam.y + H * 0.5 - H * fract(seed.y + phase);
          p.xz = cam.xz + mod(seed.xz * B - cam.xz, B) - B * 0.5;
          p.x += (cam.y + H * 0.5 - p.y) * 0.12;                   // a little wind slant
          p += aEnd * vec3(0.06, 0.55, 0.0);                        // streak, upwards and upwind
          vA = step(0.0, p.y) * (1.0 - smoothstep(B * 0.3, B * 0.5, length(p.xz - cam.xz)));
          vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform float amount; uniform vec3 color; varying float vA;
        #include <fog_pars_fragment>
        void main(){ gl_FragColor = vec4(color, 0.32 * amount * vA);
          #include <fog_fragment>
        }`,
    });
    this.rain = new THREE.LineSegments(g, this.rainMat); this.rain.frustumCulled = false; this.rain.renderOrder = 3;
    this.scene.add(this.rain);
  }

  buildSnow() {
    const N = 7000, seed = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) seed.set([hash(i, 7, 2), hash(i, 8, 2), hash(i, 9, 2)], i * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 3));
    this.snowMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { phase: { value: 0 }, sway: { value: 0 }, cam: { value: new THREE.Vector3() }, amount: { value: 0 }, color: { value: col(0xffffff) }, scale: { value: 1 } }]),
      vertexShader: `attribute vec3 seed; uniform float phase, sway, scale; uniform vec3 cam; varying float vA;
        #include <fog_pars_vertex>
        void main(){
          const float B = 70.0, H = 45.0;
          vec3 p;
          p.y = cam.y + H * 0.5 - H * fract(seed.y + phase * (1.0 + floor(seed.z * 2.0)));   // two fall speeds, both whole multiples
          p.xz = cam.xz + mod(seed.xz * B - cam.xz, B) - B * 0.5;
          p.x += sin(sway + seed.z * 40.0) * 0.8; p.z += cos(sway * 2.0 + seed.x * 40.0) * 0.6;
          vA = step(0.0, p.y) * (1.0 - smoothstep(B * 0.3, B * 0.5, length(p.xz - cam.xz)));
          vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;
          vA *= smoothstep(2.0, 6.0, -mvPosition.z);            // no giant flakes against the lens
          gl_PointSize = scale * (0.5 + seed.z) * 70.0 / max(1.0, -mvPosition.z);
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform float amount; uniform vec3 color; varying float vA;
        #include <fog_pars_fragment>
        void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(color, amount * vA * smoothstep(0.5, 0.15, d) * 0.9);
          #include <fog_fragment>
        }`,
    });
    this.snow = new THREE.Points(g, this.snowMat); this.snow.frustumCulled = false; this.snow.renderOrder = 3;
    this.scene.add(this.snow);
  }

  buildLights() {
    // after dark: floodlights on the church and a few warm lamps along the paths (positions from the v1 model)
    this.flood = [];
    const spots = [[[-18, 12, -45], [2.6, 34, -9.7]], [[28, 12, -48], [2.6, 34, -9.7]], [[-30, 12, 32], [-2, 20, -3]], [[40, 14, 36], [20, 20, 0]]];
    for (const [p, t] of spots) {
      const s = new THREE.SpotLight(0xffe2b0, 0, 140, 0.2, 0.7, 1.2); s.position.set(...p); s.target.position.set(...t);
      this.scene.add(s, s.target); this.flood.push(s);
    }
    this.lamps = [[58, 4, -8], [24, 22, -9], [-20, 14, 6], [-50, 3, 8]].map((p) => { const l = new THREE.PointLight(0xffb060, 0, 40, 1.6); l.position.set(...p); this.scene.add(l); return l; });
  }

  // ---- materials of models: snow cover and wetness, and window glow ----
  // call for every model group; safe to call more than once
  adopt(root, { windows = true } = {}) {
    root.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of [].concat(o.material)) {
        if (!m || !m.isMeshStandardMaterial || m.name === 'lake' || this.patched.has(m)) continue;
        if (windows && m.name === 'window') { this.windowMats.add(m); }
        this.patched.add(m);
        const U = this.uniforms;
        m.onBeforeCompile = (sh) => {
          sh.uniforms.uSnow = U.uSnow; sh.uniforms.uWet = U.uWet;
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSnowN;')
            .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvSnowN = normalize(mat3(modelMatrix) * objectNormal);');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSnowN; uniform float uSnow, uWet;')
            .replace('#include <color_fragment>', `#include <color_fragment>
              float up = smoothstep(0.45, 0.8, normalize(vSnowN).y);
              diffuseColor.rgb *= 1.0 - 0.38 * uWet;
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.98), uSnow * up * 0.92);`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
              float upE = smoothstep(0.45, 0.8, normalize(vSnowN).y);
              totalEmissiveRadiance *= 1.0 - 0.38 * uWet;
              totalEmissiveRadiance = mix(totalEmissiveRadiance, emissive * vec3(0.93, 0.95, 0.98), uSnow * upE * 0.92);`)
            .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.28, uWet * 0.7 * smoothstep(0.2, 0.7, normalize(vSnowN).y));');
        };
        m.customProgramCacheKey = () => 'bled-weather';
        m.needsUpdate = true;
      }
    });
  }

  // ---- parameters ----
  params(hour, wid) {
    const w = WEATHERS.find((x) => x.id === wid) || WEATHERS[0];
    const { el, theta } = sunAngles(hour);
    const day = smooth(-7, 5, el), lowSun = 1 - smooth(3, 28, el), night = 1 - smooth(-14, -4, el);
    const cloud = w.cloud, gloom = w.gloom;
    const clearSky = 1 - smooth(0.5, 0.95, cloud);
    const sunCol = mixC(col(0xffe9cf), col(0xff7426), Math.pow(lowSun, 1.5) * smooth(-3, 5, el));
    const skyLight = mixC(mixC(col(0x2a3a66), col(0x7d8fc0), smooth(-10, 0, el)), mixC(col(0xcfe3f0), col(0xb9b6d8), lowSun * 0.6), day);
    const grey = mixC(col(0x1a1f29), col(0xb9c1c4), day).multiplyScalar(1 - 0.35 * gloom);
    let fog = mixC(mixC(col(0x0b1222), col(0x4b5a7c), smooth(-12, -2, el)), mixC(col(0xc3cfd0), col(0xdcb28a), lowSun), smooth(-3, 6, el));
    fog = mixC(fog, grey, smooth(0.3, 1, cloud));
    if (w.mist) fog = mixC(fog, mixC(col(0x283044), col(0xdfe3e2), day), 0.55);
    // twilight sky: deep blue overhead, a warm band at the horizon fading into night
    const twTop = mixC(col(0x040814), col(0x2c4482), smooth(-15, -3, el));
    const twHorizon = mixC(mixC(col(0x0a1124), col(0x6a6e9a), smooth(-14, -6, el)), col(0xd99a72), smooth(-6, -0.5, el));
    const horizon = mixC(mixC(twHorizon, col(0xe7b38a), day), grey, smooth(0.4, 1, cloud));
    const top = mixC(mixC(twTop, col(0xf2f4f6), day), grey.clone().multiplyScalar(0.92), smooth(0.4, 1, cloud));
    return {
      el, theta, day, night, lowSun, cloud,
      sunI: 2.6 * smooth(-1.5, 7, el) * lerp(1, 0.12, smooth(0.4, 1, cloud)) * (w.mist ? 0.75 : 1),
      moonI: 0.5 * night * lerp(1, 0.35, cloud),
      sunCol, skyLight,
      hemiI: lerp(0.42, 0.6, day) * lerp(1, 0.75, lowSun * day) * lerp(1, 1.45, smooth(0.4, 1, cloud) * day) * (1 - 0.25 * gloom),
      envI: lerp(0.12, 0.55, day) * (1 - 0.2 * gloom),
      exposure: lerp(1.6, 0.75, smooth(-12, 8, el)) + 0.12 * gloom * day,
      turb: lerp(6, 11, lowSun), ray: lerp(1.4, 2.6, lowSun), mie: lerp(0.006, 0.012, lowSun),
      skyVis: clearSky, starI: night * clearSky,
      fog, fogNear: w.fogNear * lerp(1, 0.5, night * 0), fogFar: w.fogFar,
      domeTop: top, domeHorizon: horizon, glow: sunCol.clone().multiplyScalar(0.55 * smooth(-4, 4, el)),
      mist: w.mist, mistCol: mixC(mixC(col(0x1c2436), col(0xe9ece9), day), col(0xf3d2b0), lowSun * day * 0.6),
      rain: w.rain, snow: w.snow, wet: w.wet, cover: w.cover,
      lamps: 1 - smooth(-5, 0, el), domeBase: 1 - smooth(-2, 2.5, el),
      lakeCol: mixC(this.lakeBase ? this.lakeBase.color : col(0x167f8e), mixC(col(0x24363b), col(0x3e5257), day), smooth(0.4, 1, cloud) * 0.7),
      lakeRough: lerp(0.3, 0.45, w.rain), lakeNS: lerp(0.07, 0.16, w.rain),
    };
  }

  // change hour and/or weather; blends over ~1.5 s unless instant
  set({ hour = this.hour, weather = this.weather } = {}, instant = false) {
    this.hour = hour; this.weather = weather;
    this.target = this.params(hour, weather);
    if (instant || !this.cur) { this.cur = this.target; this.blend = 1; this.apply(true); }
    else { this.from = this.cur; this.blend = 0; }
  }

  // animation time (seconds). loopLen > 0 snaps every rate to whole cycles over that many seconds.
  setTime(t, loopLen = 0) { this.time = t; this.loopLen = loopLen; }
  rate(r) { return this.loopLen ? Math.max(1, Math.round(r * this.loopLen)) / this.loopLen : r; }

  update(dt, camera) {
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / 1.5);
      const k = this.blend * this.blend * (3 - 2 * this.blend), a = this.from, b = this.target, o = {};
      for (const key of Object.keys(b)) {
        const x = a[key], y = b[key];
        o[key] = typeof y === 'number' ? lerp(x, y, k) : y && y.isColor ? x.clone().lerp(y, k) : y;
      }
      this.cur = o; this.apply(false);
    }
    // animated parts
    const t = this.time, p = this.cur;
    this.rainMat.uniforms.phase.value = t * this.rate(0.16);      // 60 m box / ~9.5 m/s
    this.snowMat.uniforms.phase.value = t * this.rate(0.028);
    this.snowMat.uniforms.sway.value = t * this.rate(0.11) * Math.PI * 2;
    if (camera) { this.rainMat.uniforms.cam.value.copy(camera.position); this.snowMat.uniforms.cam.value.copy(camera.position); }
    // whole-number multiples of snapped rates only, so every drift repeats exactly over a loop
    const drift = t * this.rate(0.004), driftZ = t * this.rate(0.0016);
    this.mistMats.forEach((m, i) => m.uniforms.offset.value.set(drift * (1 + (i % 2)), driftZ));
    this.dome.material.uniforms.drift.value = t * this.rate(0.0015);
    if (this.lake && this.lake.material.normalMap) { const n = this.lake.material.normalMap; n.offset.set(t * this.rate(0.02 + 0.05 * p.rain), t * this.rate(0.013)); }
    this.rain.visible = p.rain > 0.01; this.snow.visible = p.snow > 0.01; this.mist.visible = p.mist > 0.01;
    // keep the sky environment in step (throttled; it re-renders the sky into an env map)
    const key = [p.el, p.cloud, p.turb].map((v) => v.toFixed(2)).join();
    const now = performance.now();
    if (key !== this.envKey && (this.blend >= 1 || now - this.envAt > 250)) { this.updateEnv(); this.envKey = key; this.envAt = now; }
  }

  updateEnv() {
    if (this.envRT) this.envRT.dispose();
    this.envDome.material = this.dome.material;
    this.envRT = this.pmrem.fromScene(this.envScene, 0, 0.1, 20000);
    this.scene.environment = this.envRT.texture;
  }

  apply() {
    const p = this.cur, { sky, sun, hemi, scene, renderer } = this;
    const sunDir = dirFrom(p.el, p.theta);
    const u = sky.material.uniforms;
    u.sunPosition.value.copy(sunDir); u.turbidity.value = p.turb; u.rayleigh.value = p.ray; u.mieCoefficient.value = p.mie;
    // light: the sun by day, the moon (opposite side of the sky, cool and faint) by night
    const useMoon = p.sunI < p.moonI;
    const lightDir = useMoon ? dirFrom(38, p.theta + 160) : dirFrom(Math.max(p.el, 2), p.theta);
    sun.position.copy(lightDir).multiplyScalar(200);
    sun.color.copy(useMoon ? col(0x9fb4e6) : p.sunCol); sun.intensity = Math.max(p.sunI, p.moonI);
    hemi.color.copy(p.skyLight); hemi.groundColor.copy(mixC(col(0x0e1410), col(0x3d5a40), p.day)); hemi.intensity = p.hemiI;
    scene.environmentIntensity = p.envI;
    renderer.toneMappingExposure = p.exposure;
    scene.fog.color.copy(p.fog); scene.fog.near = p.fogNear; scene.fog.far = p.fogFar;
    scene.background = p.fog;
    const dm = this.dome.material.uniforms;
    dm.cover.value = p.cloud; dm.base.value = p.domeBase; dm.top.value.copy(p.domeTop); dm.horizon.value.copy(p.domeHorizon); dm.glow.value.copy(p.glow); dm.sunDir.value.copy(sunDir);
    this.stars.material.uniforms.opacity.value = p.starI;
    this.stars.visible = p.starI > 0.01;
    this.mistMats.forEach((m) => { m.uniforms.amount.value = p.mist; m.uniforms.color.value.copy(p.mistCol); });
    this.rainMat.uniforms.amount.value = p.rain; this.rainMat.uniforms.color.value.copy(mixC(col(0x55606a), col(0xd5dde2), p.day));
    this.snowMat.uniforms.amount.value = p.snow; this.snowMat.uniforms.color.value.copy(mixC(col(0x6b7384), col(0xffffff), p.day));
    this.uniforms.uSnow.value = p.cover; this.uniforms.uWet.value = p.wet;
    for (const m of this.windowMats) { m.emissive.setHex(0xffb35c); m.emissiveIntensity = 2.2 * p.lamps; }
    for (const s of this.flood) s.intensity = 1500 * p.lamps;
    for (const l of this.lamps) l.intensity = 90 * p.lamps;
    if (this.lake) {
      const m = this.lake.material; m.color.copy(p.lakeCol); m.roughness = p.lakeRough; m.normalScale.set(p.lakeNS, p.lakeNS);
      if (m.isWater) { /* photoreal water handles its own colours */ }
    }
    if (this.onApply) this.onApply(p);
  }
}
