// Procedural model of the island and its church, derived only from bled-fly-by.mp4.
// Units are roughly metres. Y is up. The island's long axis runs along X.
// +X end: residence buildings and the grand staircase. -X end: stone quay and dock.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// ---------- deterministic random ----------
let seed = 1337;
const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const rr = (a, b) => a + (b - a) * rand();

const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

// ---------- palette sampled by eye from the footage ----------
export const C = {
  water: 0x167f8e, wall: 0xf1eee6, roof: 0xc8553b, roofDark: 0xa9452f, metal: 0x3b4442,
  quoinRed: 0xc77a6e, stone: 0xbab4a6, path: 0xc9bea3, grass: 0x5f8a3a, timberRoof: 0x9a4a38,
  glass: 0x7f9294, wood: 0x6b4a2e, dark: 0x2a2725,
};

// ---------- island outline and terrain ----------
function islandNorm(x, z) {
  // slightly egg shaped ellipse: -X (quay) end narrower than +X end
  const a = x < 0 ? 58 : 63, b = 31;
  const th = Math.atan2(z / b, x / a);
  const wob = 1 + 0.035 * Math.sin(3 * th + 0.7) + 0.025 * Math.sin(5 * th + 2.1) + 0.015 * Math.sin(9 * th);
  return Math.hypot(x / a, z / b) / wob;
}

export const PATH = [ // gravel path: church forecourt down across the lawn to the quay
  [-5, 14], [-10, 17], [-18, 18.5], [-27, 19.5], [-36, 20.5], [-45, 18], [-52, 14],
];
const PATH2 = [[-27, 19.5], [-24, 23.5], [-17, 27], [-8, 28.5], [2, 28.5]]; // branch along the south shore toward the shed

function distToPolyline(x, z, pts) {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return best;
}

export function groundHeight(x, z) {
  const d = islandNorm(x, z);
  if (d > 1) return Math.max(-9, 1.2 - (d - 1) * 90);
  // hill centred a little toward the residence end, plateau carries the church and houses
  const hx = (x - 8) / 52, hz = (z + 0) / 25;
  const dh = Math.hypot(hx, hz);
  let h = 1.2 + 17 * smooth(1.08, 0.36, dh);
  h += 0.6 * Math.sin(x * 0.21) * Math.cos(z * 0.17) * (1 - smooth(0.9, 1, d));
  // the lawn below the church facing the quay is a gentle open slope
  return h;
}

function buildTerrain() {
  const geo = new THREE.PlaneGeometry(150, 80, 300, 160);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const col = new THREE.Color();
  const grass = new THREE.Color(C.grass), grassDry = new THREE.Color(0x7d9a4a), forest = new THREE.Color(0x3c5a2a);
  const rock = new THREE.Color(0x8d8a7c), path = new THREE.Color(C.path), under = new THREE.Color(0x4f6f62);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const y = groundHeight(x, z);
    pos.setY(i, y);
    const d = islandNorm(x, z);
    col.copy(forest).lerp(grass, smooth(0.6, 0.2, d));
    if (inLawn(x, z)) col.copy(grass).lerp(grassDry, 0.35 + 0.3 * Math.sin(x * 0.7 + z));
    if (d > 0.93) col.lerp(rock, smooth(0.93, 1.0, d));
    if (y < 0.2) col.copy(under);
    const pd = Math.min(distToPolyline(x, z, PATH) - 1.3, distToPolyline(x, z, PATH2) - 1.0);
    if (pd < 0.5 && d < 1) col.lerp(path, smooth(0.5, -0.3, pd));
    colors.set([col.r, col.g, col.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  m.name = 'terrain'; m.receiveShadow = true;
  return m;
}

function inLawn(x, z) { // open grassy slope between church and quay, seen in every south-side shot
  return Math.hypot((x + 22) / 19, (z - 17) / 9) < 1 && z > 9;
}

// ---------- materials ----------
const mats = {};
function mat(name, color, opts = {}) {
  if (!mats[name]) mats[name] = new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...opts, name });
  return mats[name];
}

// ---------- geometry helpers ----------
function box(w, h, d, m, x, y, z, ry = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z); mesh.rotation.y = ry; mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function hipRoofGeo(w, d, h, over = 0.6) {
  // rectangle w (x) by d (z), ridge along the longer axis
  const W = w / 2 + over, D = d / 2 + over;
  const swap = d > w;
  const L = swap ? D : W, S = swap ? W : D;
  const r = Math.max(0, L - S * 0.9);
  let v = [
    [-L, 0, -S], [L, 0, -S], [L, 0, S], [-L, 0, S], [-r, h, 0], [r, h, 0],
  ];
  if (swap) v = v.map(([a, b, c]) => [c, b, a]);
  const f = swap
    ? [[0, 4, 1], [1, 4, 5, 2], [2, 5, 3], [3, 5, 4, 0]]
    : [[0, 4, 5, 1], [1, 5, 2], [2, 5, 4, 3], [3, 4, 0]];
  return polyGeo(v, f);
}

function gableRoofGeo(w, d, h, over = 0.5) { // ridge along x
  const W = w / 2 + over, D = d / 2 + over;
  const v = [[-W, 0, -D], [W, 0, -D], [W, 0, D], [-W, 0, D], [-W, h, 0], [W, h, 0]];
  return polyGeo(v, [[0, 4, 5, 1], [2, 5, 4, 3]]);
}

function gableWallGeo(d, h) { // triangle in the YZ plane facing +x
  return polyGeo([[0, 0, d / 2], [0, 0, -d / 2], [0, h, 0]], [[0, 1, 2]]);
}

function polyGeo(v, faces) {
  const p = [];
  for (const f of faces) for (let i = 1; i < f.length - 1; i++) p.push(...v[f[0]], ...v[f[i + 1]], ...v[f[i]]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

function meshOf(geo, m) { m.side = THREE.DoubleSide; const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; return o; }

// windows on a facade: plane of dark rectangles
function windows(group, { w, y0, rows, cols, ww = 0.9, wh = 1.4, gapY = 3, face, depth }) {
  const wm = mat('window', 0x2f3236, { roughness: 0.4 });
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = -w / 2 + (c + 0.5) * (w / cols);
    const y = y0 + r * gapY;
    const b = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, 0.15), wm);
    if (face === 'z') b.position.set(x, y, depth); else { b.rotation.y = Math.PI / 2; b.position.set(depth, y, x); }
    group.add(b);
  }
}

// ---------- the church ----------
function onionRoof(rBase, h, pinch = 0.35) {
  // ogee / bell profile like the dark metal tower cap
  const pts = [];
  const n = 24;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const r = rBase * (1 - t) * (1 + 0.55 * Math.sin(Math.PI * t) - pinch * Math.sin(2 * Math.PI * t) * 0.6);
    pts.push(new THREE.Vector2(Math.max(0.02, r), t * h));
  }
  return new THREE.LatheGeometry(pts, 8);
}

function bellRoof(r0, r1, h) {
  // flared, concave sweep from the wide cornice up to the lantern, as on the tower cap
  const pts = [new THREE.Vector2(0.01, 0)];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const r = r1 + (r0 - r1) * Math.pow(1 - t, 2.2) * (1 + 0.25 * Math.sin(Math.PI * t));
    pts.push(new THREE.Vector2(r, t * h));
  }
  pts.push(new THREE.Vector2(0.01, h));
  return new THREE.LatheGeometry(pts, 8);
}

function buildTower() {
  const g = new THREE.Group(); g.name = 'bell_tower';
  const W = 6.4, H = 22; // body proportion ~ 1 : 3.7 read from the close-up frames
  const wall = mat('wall', C.wall);
  g.add(box(W, H, W, wall, 0, H / 2, 0));
  // red-and-white rusticated quoins at every corner
  const q = mat('quoin', C.quoinRed);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    for (let y = 0.6; y < H - 1; y += 1.2) {
      const long = Math.round(y / 1.2) % 2 === 0;
      g.add(box(long ? 1.1 : 0.6, 0.55, 0.12, q, sx * (W / 2 - (long ? 0.55 : 0.3)), y, sz * (W / 2 + 0.03)));
      g.add(box(0.12, 0.55, long ? 0.6 : 1.1, q, sx * (W / 2 + 0.03), y, sz * (W / 2 - (long ? 0.3 : 0.55))));
    }
  }
  const dark = mat('window', 0x2f3236, { roughness: 0.4 });
  const clock = mat('clock', 0xd9c48a, { roughness: 0.5, metalness: 0.3 });
  for (let k = 0; k < 4; k++) {
    const side = new THREE.Group(); side.rotation.y = k * Math.PI / 2;
    // paired arched belfry openings, clock face, small paired windows below
    for (const dx of [-0.8, 0.8]) {
      side.add(box(0.9, 2.2, 0.3, dark, dx, H - 3.2, W / 2));
      const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 12, 1, false, 0, Math.PI), dark);
      arch.rotation.x = Math.PI / 2; arch.rotation.z = Math.PI / 2; arch.position.set(dx, H - 2.1, W / 2); side.add(arch);
      side.add(box(0.5, 0.9, 0.3, dark, dx * 0.7, H - 10, W / 2));
    }
    const cf = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.2, 24), clock);
    cf.rotation.x = Math.PI / 2; cf.position.set(0, H - 6.6, W / 2 + 0.05); side.add(cf);
    side.add(box(0.5, 1.0, 0.3, dark, 0, H - 16, W / 2));
    g.add(side);
  }
  // cornice and the dark metal cap: bell, lantern, second small bulb, spire, cross
  const metal = mat('metal', C.metal, { roughness: 0.45, metalness: 0.5 });
  g.add(box(W + 0.8, 0.6, W + 0.8, wall, 0, H + 0.3, 0));
  const bell = meshOf(bellRoof(W * 0.66, 1.2, 5.6), metal); bell.position.y = H + 0.6; g.add(bell);
  const lantern = meshOf(new THREE.CylinderGeometry(1.15, 1.25, 3.0, 8), metal); lantern.position.y = H + 7.0; g.add(lantern);
  for (let k = 0; k < 8; k++) { // lantern openings
    const a = k / 8 * Math.PI * 2 + Math.PI / 8;
    const o = box(0.5, 1.6, 0.2, dark, Math.sin(a) * 1.18, H + 7.0, Math.cos(a) * 1.18, a); g.add(o);
  }
  const bulb = meshOf(onionRoof(1.3, 3.2, 0.8), metal); bulb.position.y = H + 8.5; g.add(bulb);
  const spire = meshOf(new THREE.ConeGeometry(0.35, 7, 8), metal); spire.position.y = H + 14.8; g.add(spire);
  const gold = mat('gold', 0xb8964e, { metalness: 0.8, roughness: 0.3 });
  g.add(box(0.12, 1.6, 0.12, gold, 0, H + 18.8, 0)); g.add(box(0.9, 0.12, 0.12, gold, 0, H + 19.1, 0));
  return g;
}

function buildChurch() {
  const g = new THREE.Group(); g.name = 'church';
  const wall = mat('wall', C.wall), roof = mat('roof', C.roof), metal = mat('metal', C.metal, { roughness: 0.45, metalness: 0.5 });
  // nave: long axis along local x. Front (west) gable at -x, tower at the +x end on the -z side.
  const L = 17, Wd = 11, H = 9, RH = 7.5;
  g.add(box(L, H + 4, Wd, wall, 0, (H - 4) / 2, 0));
  const nr = meshOf(gableRoofGeo(L, Wd, RH, 0.6), roof); nr.position.y = H; g.add(nr);
  const gw = meshOf(gableWallGeo(Wd, RH), wall); gw.position.set(-L / 2, H, 0); gw.rotation.y = Math.PI; g.add(gw);
  const gw2 = meshOf(gableWallGeo(Wd, RH), wall); gw2.position.set(L / 2, H, 0); g.add(gw2);
  // grey-roofed portico at the west door
  const por = box(3.5, 4, 5, wall, -L / 2 - 1.6, 1, 0); g.add(por);
  const pr = meshOf(gableRoofGeo(4.2, 5, 1.8, 0.3), metal); pr.rotation.y = Math.PI / 2; pr.position.set(-L / 2 - 1.6, 3, 0); g.add(pr);
  // lower presbytery with its own red roof and two small gables (seen from the north-west)
  const P = 8, PW = 8.5, PH = 7.5;
  g.add(box(P, PH + 4, PW, wall, L / 2 + P / 2, (PH - 4) / 2, 0));
  const prr = meshOf(hipRoofGeo(P, PW, 4.8, 0.5), roof); prr.position.set(L / 2 + P / 2 + 0.6, PH, 0); g.add(prr);
  // side chapel with its own gable on the west (local -z) side
  g.add(box(5, 8, 4, wall, 1, 2, -Wd / 2 - 2));
  const cr = meshOf(gableRoofGeo(5, 4, 3.0, 0.4), roof); cr.rotation.y = Math.PI / 2; cr.position.set(1, 6, -Wd / 2 - 2); g.add(cr);
  // small apse-like annex with a dark roof on the east (local +z) wall, next to the tower
  const ap = meshOf(new THREE.CylinderGeometry(2.2, 2.2, 8, 10, 1, false, 0, Math.PI), wall); ap.position.set(3, 1.5, Wd / 2); g.add(ap);
  const apr = meshOf(new THREE.ConeGeometry(2.5, 2.2, 10, 1, false, 0, Math.PI), metal); apr.position.set(3, 6.6, Wd / 2); g.add(apr);
  // tall arched windows along the nave
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    g.add(box(1.0, 2.6, 0.2, mat('window', 0x2f3236), -5 + i * 5, 5, s * (Wd / 2 + 0.05)));
  }
  // round window in west gable
  const ow = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.2, 16), mat('window', 0x2f3236));
  ow.rotation.z = Math.PI / 2; ow.position.set(-L / 2 - 0.05, H + 2.2, 0); g.add(ow);
  // small dark ridge turret with onion cap at the east end of the nave
  const tur = meshOf(new THREE.CylinderGeometry(0.9, 0.9, 2.4, 8), metal); tur.position.set(L / 2 - 2.5, H + RH + 0.2, 0); g.add(tur);
  const tb = meshOf(onionRoof(1.2, 2.6, 0.8), metal); tb.position.set(L / 2 - 2.5, H + RH + 1.4, 0); g.add(tb);
  const ts = meshOf(new THREE.ConeGeometry(0.18, 1.6, 6), metal); ts.position.set(L / 2 - 2.5, H + RH + 4.6, 0); g.add(ts);
  // bell tower beside the presbytery, standing proud of the nave's east wall
  const tower = buildTower(); tower.position.set(L / 2 + 3.2, -3, PW / 2 + 3.3); g.add(tower);
  return g;
}

// ---------- residence buildings ----------
function house({ w, d, h, roofH, name, rot = 0, winRows = 2 }) {
  const g = new THREE.Group(); g.name = name;
  g.add(box(w, h + 5, d, mat('wall', C.wall), 0, (h - 5) / 2, 0));
  const r = meshOf(hipRoofGeo(w, d, roofH, 0.7), mat('roof', C.roof)); r.position.y = h; g.add(r);
  windows(g, { w, y0: 1.8, rows: winRows, cols: Math.max(2, Math.round(w / 3)), face: 'z', depth: d / 2 + 0.05 });
  windows(g, { w, y0: 1.8, rows: winRows, cols: Math.max(2, Math.round(w / 3)), face: 'z', depth: -d / 2 - 0.05 });
  windows(g, { w: d, y0: 1.8, rows: winRows, cols: Math.max(2, Math.round(d / 3)), face: 'x', depth: w / 2 + 0.05 });
  windows(g, { w: d, y0: 1.8, rows: winRows, cols: Math.max(2, Math.round(d / 3)), face: 'x', depth: -w / 2 - 0.05 });
  // chimney
  g.add(box(0.8, 2.2, 0.8, mat('wall', C.wall), w * 0.2, h + roofH * 0.7, d * 0.15));
  g.rotation.y = rot;
  return g;
}

function placeOnGround(obj, x, z, sink = 0) {
  obj.position.set(x, groundHeight(x, z) - sink, z);
  return obj;
}

// ---------- trees ----------
function buildTrees(exclude) {
  const leafGeos = [], trunkGeos = [];
  const col = new THREE.Color();
  const tint = (geo, c) => {
    const n = geo.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const k = 0.85 + 0.3 * rand();
      a.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return geo;
  };
  const deciduous = [0x4a7a2e, 0x5a8a34, 0x3e6a28, 0x6b9a3c, 0x36602a];
  const conifer = [0x2a4a24, 0x324f27, 0x24401f];
  let placed = 0;
  for (let tries = 0; tries < 30000 && placed < 950; tries++) {
    const x = rr(-64, 66), z = rr(-33, 33);
    const d = islandNorm(x, z);
    if (d > 0.985) continue;
    if (exclude(x, z)) continue;
    // keep the crowns denser near the shore and thinner on the plateau, as in the footage
    if (d < 0.55 && rand() < 0.3) continue;
    const y = groundHeight(x, z);
    const isCon = rand() < 0.3;
    const s = rr(0.75, 1.35) * (d > 0.85 ? 1.05 : 1);
    if (isCon) {
      const h = 14 * s, r = 2.8 * s;
      for (let k = 0; k < 3; k++) {
        const c = new THREE.ConeGeometry(r * (1 - k * 0.22), h * 0.5, 7);
        c.translate(x, y + 2 + h * 0.25 + k * h * 0.22, z);
        col.setHex(conifer[Math.floor(rand() * conifer.length)]);
        leafGeos.push(tint(c.toNonIndexed(), col));
      }
      const t = new THREE.CylinderGeometry(0.25, 0.35, 3, 5); t.translate(x, y + 1.5, z); trunkGeos.push(t.toNonIndexed());
    } else {
      const r = rr(3.2, 4.8) * s, ht = rr(6, 10) * s;
      const blobs = 2 + Math.floor(rand() * 3);
      for (let k = 0; k < blobs; k++) {
        const ic = new THREE.IcosahedronGeometry(r * rr(0.6, 0.9), 1);
        const p = ic.attributes.position;
        for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * rr(0.9, 1.1), p.getY(i) * rr(0.8, 1.05), p.getZ(i) * rr(0.9, 1.1));
        ic.translate(x + rr(-1.5, 1.5) * s, y + ht + rr(-1, 2) * s, z + rr(-1.5, 1.5) * s);
        col.setHex(deciduous[Math.floor(rand() * deciduous.length)]);
        leafGeos.push(tint(ic.toNonIndexed(), col));
      }
      const t = new THREE.CylinderGeometry(0.3, 0.45, ht, 5); t.translate(x, y + ht / 2, z); trunkGeos.push(t.toNonIndexed());
    }
    placed++;
  }
  const leaves = new THREE.Mesh(mergeGeometries(leafGeos.map(g => { g.deleteAttribute('uv'); return g; })),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true, name: 'foliage' }));
  leaves.name = 'trees_foliage'; leaves.castShadow = leaves.receiveShadow = true;
  const trunks = new THREE.Mesh(mergeGeometries(trunkGeos.map(g => { g.deleteAttribute('uv'); return g; })), mat('trunk', 0x4a3a2a));
  trunks.name = 'trees_trunks'; trunks.castShadow = true;
  const g = new THREE.Group(); g.name = 'trees'; g.add(leaves, trunks);
  return g;
}

// ---------- boats ----------
function pletna(name) { // flat wooden boat with a striped canopy, as moored at the docks
  const g = new THREE.Group(); g.name = name;
  const hull = meshOf(new THREE.BoxGeometry(9, 0.8, 2.1), mat('wood', C.wood)); hull.position.y = 0.4; g.add(hull);
  const bow = meshOf(new THREE.ConeGeometry(1.05, 2.2, 4), mat('wood', C.wood)); bow.rotation.z = -Math.PI / 2; bow.rotation.x = Math.PI / 4; bow.position.set(5.5, 0.5, 0); bow.scale.set(1, 1, 0.4); g.add(bow);
  const can = meshOf(new THREE.BoxGeometry(5.5, 0.15, 2.3), mat('canopy', 0xd9d2bf)); can.position.set(-0.5, 2.0, 0); g.add(can);
  for (const sx of [-3, 2]) for (const sz of [-1, 1]) g.add(box(0.08, 1.6, 0.08, mat('wood', C.wood), sx, 1.2, sz));
  return g;
}

// ---------- surrounding lake shore (only as background, read from the footage) ----------
function buildSurroundings() {
  const g = new THREE.Group(); g.name = 'surroundings';
  // forested shore hills, a ring around the lake; the island sits off-centre in a long lake
  const geo = new THREE.CylinderGeometry(1, 1, 1, 720, 24, true);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const c1 = new THREE.Color(0x253d22), c2 = new THREE.Color(0x4a6a32), c3 = new THREE.Color(0x6f7f8c);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), yN = pos.getY(i) + 0.5;
    const a = Math.atan2(z, x);
    const R = 380 + 300 * Math.cos(a) ** 2 + 40 * Math.sin(3 * a); // longer along X
    const ridge = 80 + 50 * Math.sin(a * 4 + 1) + 25 * Math.sin(a * 11) + 15 * Math.sin(a * 23) + 2 * Math.sin(a * 190) + 1.5 * Math.sin(a * 331 + yN * 9);
    const r = R + yN * 180;
    pos.setXYZ(i, Math.cos(a) * r, yN ** 0.8 * ridge, Math.sin(a) * r);
    tmp.copy(c2).lerp(c1, yN * 0.8 + 0.2 * Math.random());
    if (yN < 0.04) tmp.setHex(0x9a9682);
    tmp.multiplyScalar(0.8 + 0.35 * Math.random());
    cols.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const hills = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, name: 'shore' }));
  g.add(hills);
  // distant grey mountain range
  const mg = new THREE.CylinderGeometry(1, 1, 1, 120, 4, true);
  const mp = mg.attributes.position;
  for (let i = 0; i < mp.count; i++) {
    const a = Math.atan2(mp.getZ(i), mp.getX(i)), yN = mp.getY(i) + 0.5;
    const r = 1500;
    const ridge = 160 + 90 * Math.abs(Math.sin(a * 5 + 0.4)) + 50 * Math.sin(a * 13);
    mp.setXYZ(i, Math.cos(a) * r, yN * ridge, Math.sin(a) * r);
  }
  mg.computeVertexNormals();
  g.add(new THREE.Mesh(mg, new THREE.MeshStandardMaterial({ color: c3, roughness: 1, side: THREE.DoubleSide, name: 'mountains' })));
  return g;
}

// ---------- assemble ----------
export function buildIsland() {
  seed = 1337;
  const root = new THREE.Group(); root.name = 'island_model';
  root.add(buildTerrain());

  // church on the summit: nave runs across the island, west front facing the lawn (+Z),
  // presbytery and bell tower at the north end, tower on the east side toward the residence
  const church = buildChurch();
  church.rotation.y = Math.PI / 2;
  placeOnGround(church, -5, 2, 0.5);
  root.add(church);

  // residence east of the church: main house, glass link, second house, stepping down
  const hA = house({ w: 12, d: 11, h: 7.5, roofH: 5, name: 'residence_main', rot: 0.05 });
  placeOnGround(hA, 17, 2, 0.4); root.add(hA);
  const hB = house({ w: 11, d: 9, h: 6.5, roofH: 4.2, name: 'residence_east', rot: 0.05 });
  placeOnGround(hB, 33, 1.5, 0.4); hB.position.y = hA.position.y - 1.2; root.add(hB);
  const link = box(5, 4, 8, mat('glass', C.glass, { roughness: 0.3, metalness: 0.4 }), 25.5, hA.position.y + 1.2, 1.5, 0.05); link.name = 'glass_link'; root.add(link);
  const small = house({ w: 6, d: 5.5, h: 4.5, roofH: 2.8, name: 'west_house', rot: 0.1, winRows: 1 });
  placeOnGround(small, -21, -6, 0.4); root.add(small);

  // paved court north of the residence, top of the staircase
  const plazaY = groundHeight(25, -9);
  const plaza = box(16, 1, 7, mat('stone', C.stone), 25, plazaY - 0.45, -9.5, 0.05); plaza.name = 'court'; root.add(plaza);

  // grand staircase descending along the north side to a landing at the east tip
  const stairs = new THREE.Group(); stairs.name = 'grand_staircase';
  const topY = plazaY, botY = 1.0, x0 = 33, x1 = 56, sz = -10.5;
  const steps = 60;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    stairs.add(box((x1 - x0) / steps + 0.05, 0.5, 4.5, mat('stone', C.stone), x0 + (x1 - x0) * t, topY + (botY - topY) * t - 0.25, sz));
  }
  for (const dz of [-2.5, 2.5]) {
    const wl = box(x1 - x0, 1.2, 0.5, mat('stone', C.stone), (x0 + x1) / 2, (topY + botY) / 2 + 0.4, sz + dz);
    wl.rotation.z = -Math.atan2(topY - botY, x1 - x0); stairs.add(wl);
  }
  root.add(stairs);
  const landing = box(6, 0.8, 12, mat('stone', C.stone), 59, 0.6, -8); landing.name = 'east_landing'; root.add(landing);
  const b2 = pletna('boat_east'); b2.position.set(63.5, 0, -4); b2.rotation.y = Math.PI / 2; root.add(b2);

  // stone quay wrapping the west tip and running along the north-west shore, timber jetty at the tip
  const quay = new THREE.Group(); quay.name = 'quay';
  const qpts = [[-56, 15], [-61, 4], [-58, -8], [-49, -19], [-37, -26], [-25, -30]];
  for (let i = 0; i < qpts.length - 1; i++) {
    const [ax, az] = qpts[i], [bx, bz] = qpts[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    quay.add(box(len + 0.6, 1.4, 3.6, mat('stone', C.stone), (ax + bx) / 2, 0.4, (az + bz) / 2, -Math.atan2(bz - az, bx - ax)));
  }
  quay.add(box(11, 0.4, 3, mat('wood', 0x8a7a62), -68, 1.0, 2, 0.15));
  root.add(quay);
  const b1 = pletna('boat_quay'); b1.position.set(-44, 0, -27); b1.rotation.y = 0.5; root.add(b1);

  // dark timber shed with a steep red-brown roof by the south shore
  const shed = new THREE.Group(); shed.name = 'shed';
  shed.add(box(10, 3, 5, mat('wood', 0x6a4a32), 0, 1.5, 0));
  const sr = meshOf(gableRoofGeo(10, 5, 2.6, 0.5), mat('timberRoof', C.timberRoof)); sr.position.y = 3; shed.add(sr);
  placeOnGround(shed, -2, 25, 0.6); shed.rotation.y = -0.05; root.add(shed);

  // lawn with a statue east of the tower
  const st = box(0.6, 2.2, 0.6, mat('stone', C.stone), 0, 0, 0); placeOnGround(st, 9, -4); st.position.y += 1.1; root.add(st);

  const buildingRects = [
    [-14, 10, -18, 15], [6, 14, -10, 2], [10, 40, -5, 9], [16, 58, -14, -6], [-25, -17, -10, -2], [-8, 4, 22, 28], [56, 66, -14, -2],
  ];
  const exclude = (x, z) => {
    for (const [x0, x1, z0, z1] of buildingRects) if (x > x0 - 5 && x < x1 + 5 && z > z0 - 5 && z < z1 + 5) return true;
    if (distToPolyline(x, z, PATH) < 3 || distToPolyline(x, z, PATH2) < 2.5) return true;
    if (inLawn(x, z) && rand() < 0.93) return true;
    if (x < -52 && z > -2 && z < 16) return true; // paved area at the west tip stays open
    return false;
  };
  root.add(buildTrees(exclude));
  return root;
}

function rippleTexture() {
  // procedural normal map: overlapping sine ripples, enough to break the lake into glints
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(N, N);
  const waves = Array.from({ length: 10 }, () => ({ kx: Math.round(rr(-6, 6)), kz: Math.round(rr(-6, 6)) || 1, p: rr(0, 6.28), a: rr(0.3, 1) }));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let dx = 0, dz = 0;
    for (const w of waves) { const ph = 2 * Math.PI * (w.kx * x + w.kz * y) / N + w.p; const c = Math.cos(ph) * w.a; dx += c * w.kx; dz += c * w.kz; }
    const nx = -dx * 0.05, nz = -dz * 0.05, inv = 1 / Math.hypot(nx, nz, 1);
    const i = (y * N + x) * 4;
    img.data[i] = (nx * inv * 0.5 + 0.5) * 255; img.data[i + 1] = (nz * inv * 0.5 + 0.5) * 255; img.data[i + 2] = (inv * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function buildWorld(scene) {
  const water = new THREE.Mesh(new THREE.CircleGeometry(2200, 96), new THREE.MeshPhysicalMaterial({
    color: C.water, roughness: 0.3, metalness: 0.0, clearcoat: 0.6, clearcoatRoughness: 0.2, name: 'lake',
  }));
  water.rotation.x = -Math.PI / 2; water.name = 'lake';
  water.material.normalMap = rippleTexture(); water.material.normalScale.set(0.07, 0.07); water.material.envMapIntensity = 0.7;
  water.material.normalMap.repeat.set(220, 220); water.material.normalMap.rotation = 0.4;
  scene.add(water);
  scene.add(buildSurroundings());
  const island = buildIsland();
  scene.add(island);
  return island;
}
