// Clean shapes for the island's buildings, measured from the v2 photogrammetry (top view and height map,
// see measure/) and checked by drawing their outlines over the video frames (bake/check.html).
// Shared Lake Bled frame: metres, Y up, island centre near the origin, north = -z.
// Each building: footprint centre [x, z], size [along, across], rotation (degrees, + turns +x toward +z... see rot()),
// base (wall foot), eave and ridge heights, roof type.
import * as THREE from 'three';

export const BUILDINGS = [
  { name: 'nave', c: [-9.4, -1.4], size: [19.6, 10.3], rotDeg: 79, base: 10.5, eave: 21.5, ridge: 28.2, roof: 'gable' },
  { name: 'presbytery', c: [-14.5, -13.6], size: [10, 7], rotDeg: -8, base: 10.5, eave: 19.5, ridge: 22.8, roof: 'gable' },
  { name: 'residence_main', c: [24.2, 9.2], size: [16.5, 11.5], rotDeg: -2, base: 8.5, eave: 18.5, ridge: 22.6, roof: 'hip' },
  { name: 'residence_link', c: [36.2, 8.5], size: [7.5, 9], rotDeg: -2, base: 8.0, eave: 13.8, ridge: 13.8, roof: 'flat' },
  { name: 'residence_east', c: [46.4, 8.5], size: [12.75, 9.5], rotDeg: -2, base: 7.0, eave: 14.7, ridge: 18.4, roof: 'hip' },
];
// bell tower: square shaft, then the turned top (SPIRE_PROFILE)
export const TOWER = { c: [2.5, -9.1], w: 7.0, base: 10.5, shaftTop: 36.8, tip: 56 };
// walls go this far below the measured foot, so they meet the ground where it slopes away (the splats cover the rest)
export const SINK = 4;

// a building as one BufferGeometry in the shared frame (walls + roof), with a per-face "part" for checks
export function buildingGeometry(b) {
  const [L, D] = b.size, hl = L / 2, hd = D / 2, ang = THREE.MathUtils.degToRad(b.rotDeg);
  const P = (u, y, v) => new THREE.Vector3(b.c[0] + u * Math.cos(ang) - v * Math.sin(ang), y, b.c[1] + u * Math.sin(ang) + v * Math.cos(ang));
  const tris = [];
  const quad = (a, b2, c, d) => tris.push(a, b2, c, a, c, d);
  const corners = [[-hl, -hd], [hl, -hd], [hl, hd], [-hl, hd]];
  for (let i = 0; i < 4; i++) { const [u0, v0] = corners[i], [u1, v1] = corners[(i + 1) % 4]; quad(P(u0, b.base - SINK, v0), P(u1, b.base - SINK, v1), P(u1, b.eave, v1), P(u0, b.eave, v0)); }
  const o = 0.5; // roof overhang
  const E = (u, v) => P(u, b.eave, v);
  if (b.roof === 'flat') quad(E(-hl, -hd), E(-hl, hd), E(hl, hd), E(hl, -hd));
  else if (b.roof === 'gable') { // ridge along the long axis (u)
    const r0 = P(-hl - o, b.ridge, 0), r1 = P(hl + o, b.ridge, 0);
    quad(E(-hl - o, -hd - o), r0, r1, E(hl + o, -hd - o)); quad(E(hl + o, hd + o), r1, r0, E(-hl - o, hd + o));
    tris.push(P(-hl, b.eave, -hd), P(-hl, b.eave, hd), P(-hl, b.ridge, 0), P(hl, b.eave, hd), P(hl, b.eave, -hd), P(hl, b.ridge, 0));
  } else { // hip: ridge along the long axis, shortened by the roof's run
    const run = hd + o, rl = Math.max(0, hl + o - run), r0 = P(-rl, b.ridge, 0), r1 = P(rl, b.ridge, 0);
    const a = E(-hl - o, -hd - o), bb = E(hl + o, -hd - o), c = E(hl + o, hd + o), d = E(-hl - o, hd + o);
    quad(a, r0, r1, bb); quad(c, r1, r0, d); tris.push(bb, r1, c, d, r0, a);
  }
  const g = new THREE.BufferGeometry().setFromPoints(tris); g.computeVertexNormals(); return g;
}

// [height, radius] in metres, from the shaft's top up to the cross
export const SPIRE_PROFILE = [[36.80, 3.85], [37.27, 3.45], [38.06, 2.82], [39.01, 2.38], [39.80, 1.95], [40.58, 1.49], [41.53, 1.49], [41.59, 1.22], [44.05, 1.22], [44.52, 1.41], [45.00, 1.49], [45.79, 1.08], [46.26, 0.76], [50.67, 0.41], [51.15, 0.54], [51.46, 0.54], [51.93, 0.22], [52.72, 0.27], [53.04, 0.27], [53.51, 0.08], [56.03, 0.04]];

export function towerGeometry(t = TOWER) {
  const parts = [];
  const shaft = new THREE.BoxGeometry(t.w, t.shaftTop - t.base + SINK, t.w); shaft.translate(t.c[0], (t.base - SINK + t.shaftTop) / 2, t.c[1]); parts.push(shaft);
  // the top as one turned (lathe) octagonal profile, measured on frame 400 against the shaft's known width:
  // the bell-shaped dome, the lantern with its arches, a small flared roof, then the needle with two knobs and the cross
  const prof = [[t.shaftTop, 0]].concat(SPIRE_PROFILE).map(([y, r]) => new THREE.Vector2(r, y));
  const top = new THREE.LatheGeometry(prof, 8, Math.PI / 8); top.translate(t.c[0], 0, t.c[1]); parts.push(top);
  return parts.map((g) => g.toNonIndexed());
}
