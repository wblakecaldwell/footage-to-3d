// Models the explorer can switch between. All share the Lake Bled frame used by v1
// (metres, Y up, island centred near the origin, "east" = residence end), so tours work for each.
//
// kind 'procedural': built in code (v1).
// kind 'gltf': a .glb/.gltf file, loaded on demand. Give `transform` to align a photogrammetry
//   result to the shared frame: { position: [x,y,z], rotationY: radians, scale: number }.
//   Set available: true once the file exists and is committed next to the viewer.
//   photoreal: true switches on the reflective lake and treats the texture as photographed light.
// splats + splatCuts on a 'gltf' model: also draw those splats, hidden inside the cut boxes (v4).
// kind 'splat': Gaussian splats; url is a JSON manifest { parts: [.spz files], matrix } (see versions/v3/splat).
import { BUILDINGS, TOWER } from '../../versions/v4/model/src/buildings.js';

// v4: where a painted building stands, hide the splats (a little beyond its walls and above its roof)
const M = 0.9;
const V4_CUTS = [
  ...BUILDINGS.map((b) => ({ c: b.c, hl: b.size[0] / 2 + M, hd: b.size[1] / 2 + M, angDeg: b.rotDeg, y0: b.base + 0.5, y1: b.ridge + 1.5 })),
  { c: TOWER.c, hl: TOWER.w / 2 + M, hd: TOWER.w / 2 + M, angDeg: 0, y0: TOWER.base + 0.5, y1: TOWER.tip + 3 },
];

export const MODELS = [
  { id: 'v1', label: 'v1 · Hand-built', note: 'Stylised three.js model', kind: 'procedural', available: true },
  { id: 'v2', label: 'v2 · Photoreal', note: 'Photogrammetry from the video frames', kind: 'gltf', url: 'models/v2.glb', available: true, photoreal: true, backdrop: 'models/v2-backdrop.webp',
    transform: { position: [0, 0, 0], rotationY: 0, scale: 1 } },
  { id: 'v3', label: 'v3 · Gaussian splats', note: 'Trained on the video frames', kind: 'splat', url: 'models/v3.json', available: true, photoreal: true, backdrop: 'models/v2-backdrop.webp' },
  { id: 'v4', label: 'v4 · Painted buildings', note: 'Video painted onto clean shapes, splat trees', kind: 'gltf', url: 'models/v4-buildings.glb', available: true, photoreal: true, backdrop: 'models/v2-backdrop.webp',
    splats: 'models/v3.json', splatCuts: V4_CUTS },
];
