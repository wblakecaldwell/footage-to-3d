// Models the explorer can switch between. All share the Lake Bled frame used by v1
// (metres, Y up, island centred near the origin, "east" = residence end), so tours work for each.
//
// kind 'procedural': built in code (v1).
// kind 'gltf': a .glb/.gltf file, loaded on demand. Give `transform` to align a photogrammetry
//   result to the shared frame: { position: [x,y,z], rotationY: radians, scale: number }.
//   Set available: true once the file exists and is committed next to the viewer.
//   photoreal: true switches on the reflective lake and treats the texture as photographed light.
// kind 'splat': Gaussian splats; url is a JSON manifest { parts: [.spz files], matrix } (see versions/v3/splat).
export const MODELS = [
  { id: 'v1', label: 'v1 · Hand-built', note: 'Stylised three.js model', kind: 'procedural', available: true },
  { id: 'v2', label: 'v2 · Photoreal', note: 'Photogrammetry from the video frames', kind: 'gltf', url: 'models/v2.glb', available: true, photoreal: true, backdrop: 'models/v2-backdrop.webp',
    transform: { position: [0, 0, 0], rotationY: 0, scale: 1 } },
  { id: 'v3', label: 'v3 · Gaussian splats', note: 'Trained on the video frames', kind: 'splat', url: 'models/v3.json', available: true, photoreal: true, backdrop: 'models/v2-backdrop.webp' },
];
