// Camera tours around the island. All coordinates are in the shared Lake Bled frame
// (metres, Y up, "east" = residence end), so every model aligned to that frame can use them.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const smooth = (a, b, t) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
const mix = (a, b, k) => a.clone().lerp(b, k);

// landmarks measured from the v1 model
export const P = {
  center: V(5, 14, 0),
  tower: V(2.6, 0, -9.7),     // bell tower axis; body 14–36 m, spire tip ~56 m
  clock: V(2.6, 29.6, -12.9),  // north clock face
  court: V(25, 17, -9.5),
  landing: V(59, 1, -8),
};
const towerAt = (y) => V(P.tower.x, y, P.tower.z);

function path(points, tension = 0.5) {
  const c = new THREE.CatmullRomCurve3(points, false, 'catmullrom', tension);
  return (t) => c.getPointAt(Math.min(1, Math.max(0, t)));
}
// a point a little further along the path (extrapolated past the end), slightly lowered: "look where you're going"
const ahead = (pos, dt = 0.04, drop = 4) => (t) => {
  const p = t + dt <= 1 ? pos(t + dt) : pos(1).add(pos(1).sub(pos(1 - dt)).multiplyScalar((t + dt - 1) / dt + 1));
  return p.sub(V(0, drop, 0));
};

function eight(t) { const th = t * TAU; return V(14 + 68 * Math.sin(th), 66 + 8 * Math.sin(2 * th), 2 + 90 * Math.sin(th) * Math.cos(th)); }

export const FLIGHTS = [
  {
    id: 'grand_orbit', label: 'Grand orbit', duration: 46,
    blurb: 'A slow full circle at drone height, like the original footage.',
    pos: (t) => { const a = -2.3 + t * TAU; const r = 150 + 14 * Math.sin(2 * a); return V(5 + Math.cos(a) * r, 56 + 10 * Math.sin(a), Math.sin(a) * r); },
    look: () => V(5, 18, 0),
  },
  (() => {
    const pos = path([V(-340, 4, 150), V(-210, 3, 95), V(-120, 4, 50), V(-66, 12, 20), V(-24, 38, 7), V(16, 46, -1), V(70, 30, -20), V(150, 13, -42), V(250, 7, -66)]);
    const fwd = ahead(pos, 0.06, 6);
    return {
      id: 'water_skim', label: 'Water skim', duration: 26,
      blurb: 'Low over the lake, then up and over the island past the spire.',
      // eyes on the tower on the way in, a glance ahead while passing over it, then turn to watch it recede
      pos, look: (t) => mix(towerAt(32), fwd(t), smooth(0.36, 0.48, t) * (1 - smooth(0.52, 0.68, t))),
    };
  })(),
  {
    id: 'tower_spiral', label: 'Tower spiral', duration: 30,
    blurb: 'Circling up the bell tower from the eaves to the cross.',
    // starts on the open north side and stays above the nave and residence roofs (~33 m)
    pos: (t) => { const a = -Math.PI / 2 + t * 1.75 * TAU; const r = 30 - 14 * t; return V(P.tower.x + Math.cos(a) * r, 35 + 33 * t, P.tower.z + Math.sin(a) * r); },
    look: (t) => towerAt(26 + 32 * t),
  },
  (() => {
    const pos = path([V(115, 6, -14), V(78, 4, -11), V(61, 4.5, -10.5), V(47, 10, -10.5), V(35, 19.5, -10.5), V(24, 23, -10), V(16, 25, -13), V(13, 42, -24), V(10, 64, -44)]);
    const fwd = ahead(pos, 0.05, 3);
    return {
      id: 'staircase', label: 'Staircase climb', duration: 26,
      blurb: 'From the boat landing up the grand staircase, then rising beside the tower.',
      pos, look: (t) => mix(mix(towerAt(26), fwd(t), smooth(0.06, 0.24, t)), towerAt(30 + 22 * smooth(0.6, 1, t)), smooth(0.5, 0.72, t)),
    };
  })(),
  (() => {
    const pos = path([V(2.6, 29.6, -21), V(0, 33, -38), V(-18, 44, -85), V(-70, 74, -165), V(-150, 112, -255)]);
    return {
      id: 'reveal', label: 'The reveal', duration: 22,
      blurb: 'Starting on the clock face and pulling back until the whole lake is in view.',
      pos, look: (t) => mix(mix(P.clock, towerAt(34), smooth(0, 0.35, t)), V(10, 8, 10), smooth(0.35, 1, t)),
    };
  })(),
  {
    id: 'figure_eight', label: 'Figure eight', duration: 36,
    blurb: 'Weaving loops over the church and the residence.',
    pos: (t) => eight(t),
    // aim at the island, pushed ahead along the direction of travel so the camera never stares straight down
    look: (t) => {
      const th = t * TAU, p = eight(t), q = eight(t + 0.002);
      const dir = q.sub(p).setY(0).normalize().multiplyScalar(26);
      return V(14 + 20 * Math.sin(th), 18, 2 + 8 * Math.sin(2 * th)).add(dir);
    },
  },
  {
    id: 'lake_panorama', label: 'Lake panorama', duration: 50,
    blurb: 'A wide, high circuit with the island small in a ring of hills.',
    pos: (t) => { const a = 1.2 + t * TAU; return V(Math.cos(a) * 300, 125 + 25 * Math.sin(2 * a), Math.sin(a) * 230); },
    look: () => V(0, 4, 0),
  },
];

export const TOUR_ORDER = ['water_skim', 'tower_spiral', 'staircase', 'reveal', 'figure_eight', 'grand_orbit'];
