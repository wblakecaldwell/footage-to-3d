// Gaussian-splat models (v3 and later), bundled on its own as explore/splat.js and loaded only when a
// splat model is picked, so the page stays small. It shares the page's copy of three (window.__THREE).
//
// The splats hold the light of the video. Like the photoreal mesh, they are re-tinted for the time of day
// and weather by a per-splat shader step (a Spark "world modifier"):
//   colour × atmosphere tint, darkened when wet, snow on flat upward-facing splats,
//   floodlights on the church at night, and the scene's linear fog by distance from the camera.
import * as THREE from 'three';
import { SparkRenderer, SplatMesh, dyno } from '@sparkjsdev/spark';

function createSplatModel({ renderer, scene }) {
  const spark = new SparkRenderer({ renderer });
  scene.add(spark);
  const U = {
    tint: dyno.dynoVec3(new THREE.Vector3(1, 1, 1)),
    fogCol: dyno.dynoVec3(new THREE.Vector3(0.8, 0.8, 0.8)),
    fogNear: dyno.dynoFloat(250), fogFar: dyno.dynoFloat(2200),
    cam: dyno.dynoVec3(new THREE.Vector3()),
    wet: dyno.dynoFloat(0), snow: dyno.dynoFloat(0),
    flood: dyno.dynoFloat(0), floodAt: dyno.dynoVec3(new THREE.Vector3(2.6, 0, -9.7)),
  };
  const inTypes = { gsplat: dyno.Gsplat, tint: 'vec3', fogCol: 'vec3', fogNear: 'float', fogFar: 'float', cam: 'vec3', wet: 'float', snow: 'float', flood: 'float', floodAt: 'vec3' };
  const look = new dyno.Dyno({
    inTypes, outTypes: { gsplat: dyno.Gsplat },
    globals: () => dyno.unindentLines(`
      vec3 bledQuatRotate(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
      float bledHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
    `),
    statements: ({ inputs: i, outputs: o }) => dyno.unindentLines(`
      ${o.gsplat} = ${i.gsplat};
      vec3 c = ${o.gsplat}.rgba.rgb;
      vec3 p = ${o.gsplat}.center;
      // the splat's flattest axis approximates its surface normal
      vec3 s = ${o.gsplat}.scales;
      vec3 ax = s.x < s.y ? (s.x < s.z ? vec3(1,0,0) : vec3(0,0,1)) : (s.y < s.z ? vec3(0,1,0) : vec3(0,0,1));
      float up = abs(bledQuatRotate(${o.gsplat}.quaternion, ax).y);
      // colours are display (sRGB) values: apply the linear tint as its sRGB equivalent
      c *= pow(max(${i.tint}, vec3(0.0)), vec3(1.0 / 2.2));
      c *= 1.0 - 0.28 * ${i.wet};
      float flake = clamp(up * 1.5 - 0.25 + (bledHash(floor(p * 1.5)) - 0.5) * 0.7, 0.0, 1.0);
      c = mix(c, vec3(0.93, 0.95, 0.98) * max(${i.tint}.g, 0.08), ${i.snow} * 0.92 * flake * step(0.4, p.y));
      // floodlights on the church: warm light that fades with distance from the tower and with height
      float dTower = length(p.xz - ${i.floodAt}.xz);
      c += ${o.gsplat}.rgba.rgb * vec3(1.0, 0.78, 0.5) * ${i.flood} * 1.6 * exp(-dTower / 14.0) * smoothstep(-2.0, 12.0, p.y);
      float f = smoothstep(0.0, 1.0, clamp((length(p - ${i.cam}) - ${i.fogNear}) / max(1.0, ${i.fogFar} - ${i.fogNear}), 0.0, 1.0));
      ${o.gsplat}.rgba.rgb = mix(c, ${i.fogCol}, f);
    `),
  });
  const modifier = dyno.dynoBlock({ gsplat: dyno.Gsplat }, { gsplat: dyno.Gsplat }, ({ gsplat }) => ({
    gsplat: look.apply({ gsplat, ...U }).gsplat,
  }));

  const group = new THREE.Group(); group.name = 'splat_model';
  const meshes = [];
  return {
    group, spark,
    // parts: [{ fileBytes }] or [{ url }]; matrix: column-major 4x4 from the splats' frame to the shared frame
    async load(parts, matrix) {
      for (const part of parts) {
        const m = new SplatMesh({ ...part, fileType: 'spz', worldModifier: modifier });
        await m.initialized;
        meshes.push(m); group.add(m);
      }
      group.matrixAutoUpdate = false; group.matrix.fromArray(matrix); group.matrixWorldNeedsUpdate = true;
    },
    // p: the atmosphere's current parameters, k: the tint the photoreal mesh uses
    setLook(p, k, fog) {
      U.tint.value.set(k.r, k.g, k.b);
      const fc = fog.color.clone().convertLinearToSRGB(); U.fogCol.value.set(fc.r, fc.g, fc.b);
      U.fogNear.value = fog.near; U.fogFar.value = fog.far;
      U.wet.value = p.wet || 0; U.snow.value = p.cover || 0; U.flood.value = p.lamps || 0;
    },
    update(camera) { U.cam.value.copy(camera.position); },
    // make sure the splats are sorted for this camera before a single-frame capture
    async prepare(camera) { U.cam.value.copy(camera.position); await spark.update({ scene, camera }); },
    setVisible(on) { group.visible = on; spark.visible = on; },
  };
}

window.BledSplat = { createSplatModel };
