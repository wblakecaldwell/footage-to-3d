// Camera tours around the island. All coordinates are in the shared Lake Bled frame
// (metres, Y up, "east" = residence end, north = -z), so every model aligned to that frame can use them.
//
// Every flight is a closed loop: pos(0) === pos(1) and look(0) === look(1), with matching direction,
// and the camera moves at constant speed. A flight can repeat forever, or be rendered as a video
// that loops without a seam (render frames at t = i / N for i < N).
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const wrap = (t) => t - Math.floor(t);

// landmarks measured from the v1 model
export const P = {
  center: V(5, 14, 0),
  tower: V(2.6, 0, -9.7),     // bell tower axis; body 14–36 m, spire tip ~56 m
  clock: V(2.6, 29.6, -12.9),  // north clock face
  court: V(25, 17, -9.5),
  landing: V(59, 1, -8),
};
const towerAt = (y) => V(P.tower.x, y, P.tower.z);
const ISLAND = V(8, 14, 0);

// A closed loop through keyframes, each [position, lookAt]. Position moves at constant speed
// (arc-length parameterised); the look-at point follows the same keyframes in step with it.
// With even: false, each keyframe gap takes the same time, so closely spaced keys slow the camera down.
function loop(keys, { even = true } = {}) {
  const type = even ? 'catmullrom' : 'centripetal';
  const pc = new THREE.CatmullRomCurve3(keys.map((k) => k[0]), true, type);
  const lc = new THREE.CatmullRomCurve3(keys.map((k) => k[1]), true, type);
  pc.arcLengthDivisions = 2000;
  const u = (t) => (even ? pc.getUtoTmapping(wrap(t)) : wrap(t));
  return { pos: (t) => pc.getPoint(u(t)), look: (t) => lc.getPoint(u(t)) };
}

function eight(t) { const th = t * TAU; return V(14 + 68 * Math.sin(th), 66 + 8 * Math.sin(2 * th), 2 + 90 * Math.sin(th) * Math.cos(th)); }

export const FLIGHTS = [
  {
    id: 'grand_orbit', label: 'Grand orbit', duration: 46,
    blurb: 'A slow full circle at drone height, like the original footage.',
    pos: (t) => { const a = -2.3 + t * TAU; const r = 150 + 14 * Math.sin(2 * a); return V(5 + Math.cos(a) * r, 56 + 10 * Math.sin(a), Math.sin(a) * r); },
    look: () => V(5, 18, 0),
  },
  {
    id: 'water_skim', label: 'Water skim', duration: 40,
    blurb: 'Low over the lake, up and over the island past the spire, then a wide low turn back.',
    ...loop([
      [V(-300, 5, 60), towerAt(30)],
      [V(-170, 4, 30), towerAt(30)],
      [V(-85, 16, 12), towerAt(32)],
      [V(-34, 47, 2), towerAt(42)],
      [V(14, 60, -4), V(70, 22, -14)],     // over the spire: look ahead, not down
      [V(62, 32, -12), V(150, 6, -10)],
      [V(150, 10, -18), V(330, 5, 20)],
      [V(230, 7, 2), V(330, 6, 140)],       // bank right, the view sweeping round to the island
      [V(272, 7, 80), V(150, 6, 210)],
      [V(255, 7, 160), ISLAND],
      [V(110, 6, 215), ISLAND],
      [V(-80, 6, 210), ISLAND],
      [V(-240, 6, 160), towerAt(26)],
    ]),
  },
  {
    id: 'tower_spiral', label: 'Tower spiral', duration: 36,
    blurb: 'Circling up the bell tower to the cross, then spiralling back down.',
    // two turns: wide and low (above the roofs, ~33 m) at the start, tight and high halfway, then back
    pos: (t) => {
      const a = -Math.PI / 2 + t * 2 * TAU, k = 0.5 - 0.5 * Math.cos(t * TAU);
      const r = 31 - 14 * k;
      return V(P.tower.x + Math.cos(a) * r, 34 + 26 * k, P.tower.z + Math.sin(a) * r);
    },
    look: (t) => towerAt(26 + 28 * (0.5 - 0.5 * Math.cos(t * TAU))),
  },
  {
    id: 'staircase', label: 'Staircase climb', duration: 40,
    blurb: 'From the boat landing up the grand staircase, past the tower, and round for another approach.',
    ...loop([
      [V(140, 7, -15), towerAt(24)],
      [V(90, 6.5, -12), towerAt(24)],
      [V(66, 12, -10.5), V(40, 18, -10.5)],
      [V(48, 13.5, -10.5), V(28, 23, -10.5)],
      [V(35, 21.5, -10.5), V(18, 28, -11)],
      [V(24, 25, -10), towerAt(30)],
      [V(15, 30, -18), towerAt(36)],
      [V(10, 50, -34), towerAt(46)],
      [V(-20, 66, -40), ISLAND],
      [V(-70, 56, 10), ISLAND],
      [V(-30, 42, 80), ISLAND],
      [V(70, 26, 85), ISLAND],
      [V(160, 14, 40), towerAt(22)],
    ]),
  },
  {
    id: 'reveal', label: 'The reveal', duration: 40,
    blurb: 'From the clock face out until the whole lake is in view, then sweeping back in.',
    // slow near the clock face, fast on the long high arc
    ...loop([
      [V(2.6, 30, -22), P.clock],
      [V(1.5, 31, -27), P.clock],
      [V(0, 33, -36), towerAt(31)],
      [V(-6, 37, -52), towerAt(30)],
      [V(-18, 44, -80), towerAt(28)],
      [V(-45, 60, -125), V(10, 12, 5)],
      [V(-90, 85, -190), V(10, 8, 10)],
      [V(-150, 112, -255), V(10, 8, 10)],
      [V(0, 135, -310), V(10, 8, 10)],
      [V(130, 105, -230), V(10, 8, 10)],
      [V(110, 65, -120), ISLAND],
      [V(55, 42, -55), towerAt(30)],
      [V(22, 34, -32), towerAt(30)],
      [V(9, 31, -25), P.clock],
    ], { even: false }),
  },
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
