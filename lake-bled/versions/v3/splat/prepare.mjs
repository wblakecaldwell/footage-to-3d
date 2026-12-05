// Turns Brush's trained splats into what the explorer loads:
//  - moves them into the shared Lake Bled frame (v2.align.json: Object Capture's frame -> metres, Y up)
//  - keeps the island: drops the trained lake surface and its mirror image under it (the explorer draws its
//    own reflective lake), the shore and sky far away (the photo backdrop and the sky shader show those),
//    and faint or huge splats
//  - compresses to SPZ, split into parts small enough to commit, plus models/v3.json listing them
// Usage: node prepare.mjs <export.ply> [out dir, default ../../../explore/models]
import fs from 'fs';
import path from 'path';
const here = path.dirname(new URL(import.meta.url).pathname);
const viewer = path.join(here, '../../../viewer');
const THREE = await import(path.join(viewer, 'node_modules/three/build/three.module.js'));
const { transcodeSpz } = await import(path.join(viewer, 'node_modules/@sparkjsdev/spark/dist/spark.module.js'));

const [src, outArg] = process.argv.slice(2);
const out = path.resolve(outArg || path.join(here, '../../../explore/models'));
const KEEP = { cx: 5, cz: 0, r: 92, yMin: 0.1, yMax: 75, low: 4, near: 3, far: 8, minOpacity: 0.02, maxSize: 12 }; // metres
const PART_MAX = 2.5 * 1024 * 1024; // each part's data-URL copy (for file:// pages) must stay under 5 MB

// ---------- read the PLY ----------
const buf = fs.readFileSync(src);
const hEnd = buf.indexOf('end_header\n') + 'end_header\n'.length;
const header = buf.subarray(0, hEnd).toString();
const n = +header.match(/element vertex (\d+)/)[1];
const props = [...header.matchAll(/property (\w+) (\w+)/g)].map((m) => ({ type: m[1], name: m[2] }));
if (props.some((p) => p.type !== 'float')) throw new Error('expected an all-float PLY');
const stride = props.length * 4, col = Object.fromEntries(props.map((p, i) => [p.name, i]));
const f = (i, name) => buf.readFloatLE(hEnd + i * stride + col[name] * 4);
console.log(`${n} splats, ${props.length} properties`);

// ---------- the similarity transform to the shared frame ----------
const M = new THREE.Matrix4().fromArray(JSON.parse(fs.readFileSync(path.join(here, '../../../explore/models/v2.align.json'), 'utf8')).matrix);
const T = new THREE.Vector3(), Q = new THREE.Quaternion(), Sv = new THREE.Vector3(); M.decompose(T, Q, Sv);
const S = Sv.x;

// ---------- the island's footprint, from the v2 mesh (already in the shared frame) ----------
// cells of 1 m with mesh above the water, grown by `near` (low splats) or `far` metres (everything else,
// as trees overhang); splats outside are lake, reflections or floaters
const glb = fs.readFileSync(path.join(here, '../../../explore/models/v2.glb'));
const gj = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
const bin = glb.subarray(20 + glb.readUInt32LE(12) + 8);
const acc = gj.accessors[gj.meshes[0].primitives[0].attributes.POSITION], bv = gj.bufferViews[acc.bufferView];
const G = 300, cell = (x, z) => (Math.floor(z) + G / 2) * G + (Math.floor(x) + G / 2);
const occ = new Uint8Array(G * G);
for (let k = 0; k < acc.count; k++) {
  const o = (bv.byteOffset || 0) + (acc.byteOffset || 0) + k * 12;
  const x = bin.readFloatLE(o), y = bin.readFloatLE(o + 4), z = bin.readFloatLE(o + 8);
  if (y > 0.3 && Math.abs(x) < G / 2 - 1 && Math.abs(z) < G / 2 - 1) occ[cell(x, z)] = 1;
}
const grow = (src, r) => {
  const d = new Uint8Array(G * G);
  for (let z = 0; z < G; z++) for (let x = 0; x < G; x++) if (src[z * G + x])
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dz * dz <= r * r) {
      const X = x + dx, Z = z + dz; if (X >= 0 && Z >= 0 && X < G && Z < G) d[Z * G + X] = 1;
    }
  return d;
};
const near = grow(occ, KEEP.near), far = grow(occ, KEEP.far);
const inside = (grid, x, z) => Math.abs(x) < G / 2 - 1 && Math.abs(z) < G / 2 - 1 && grid[cell(x, z)];

// ---------- choose the splats to keep ----------
const v = new THREE.Vector3(), keep = [], wx = [];
const sig = (x) => 1 / (1 + Math.exp(-x));
let why = { far: 0, low: 0, high: 0, faint: 0, huge: 0, offIsland: 0 };
for (let i = 0; i < n; i++) {
  v.set(f(i, 'x'), f(i, 'y'), f(i, 'z')).applyMatrix4(M);
  const r = Math.hypot(v.x - KEEP.cx, v.z - KEEP.cz);
  if (r > KEEP.r) { why.far++; continue; }
  if (v.y < KEEP.yMin) { why.low++; continue; }
  if (v.y > KEEP.yMax) { why.high++; continue; }
  if (!inside(v.y < KEEP.low ? near : far, v.x, v.z)) { why.offIsland++; continue; }
  if (sig(f(i, 'opacity')) < KEEP.minOpacity) { why.faint++; continue; }
  if (Math.exp(Math.max(f(i, 'scale_0'), f(i, 'scale_1'), f(i, 'scale_2'))) * S > KEEP.maxSize) { why.huge++; continue; }
  keep.push(i); wx.push(v.x);
}
console.log(`keeping ${keep.length}; dropped`, why);

// ---------- write parts ----------
const subset = (idx) => {
  const b = Buffer.alloc(idx.length * stride);
  idx.forEach((i, k) => buf.copy(b, k * stride, hEnd + i * stride, hEnd + (i + 1) * stride));
  return Buffer.concat([Buffer.from(header.replace(/element vertex \d+/, `element vertex ${idx.length}`)), b]);
};
const encode = async (idx) => (await transcodeSpz({
  inputs: [{ fileBytes: new Uint8Array(subset(idx)), fileType: 'ply', transform: { translate: T.toArray(), quaternion: Q.toArray(), scale: S } }],
  maxSh: 1, fractionalBits: 12, version: 2,
})).fileBytes;
const order = keep.map((i, k) => k).sort((a, b) => wx[a] - wx[b]).map((k) => keep[k]); // slabs along x
const whole = await encode(order);
let parts = Math.max(1, Math.ceil(whole.length / (PART_MAX * 0.92)));
for (;;) {
  const files = [];
  for (let p = 0; p < parts; p++) files.push(await encode(order.slice(Math.floor((p * order.length) / parts), Math.floor(((p + 1) * order.length) / parts))));
  if (files.every((b) => b.length <= PART_MAX)) {
    for (const old of fs.readdirSync(out).filter((x) => /^v3-\d+\.spz(\.js)?$/.test(x))) fs.unlinkSync(path.join(out, old));
    const names = files.map((b, p) => { const name = `v3-${p}.spz`; fs.writeFileSync(path.join(out, name), b); return `models/${name}`; });
    fs.writeFileSync(path.join(out, 'v3.json'), JSON.stringify({
      source: path.relative(path.join(here, '../../../..'), path.resolve(src)), splats: order.length, keep: KEEP,
      parts: names, matrix: new THREE.Matrix4().toArray(),
    }, null, 1));
    console.log(`wrote ${parts} parts: ${files.map((b) => (b.length / 1048576).toFixed(2)).join(', ')} MB (total ${(files.reduce((s, b) => s + b.length, 0) / 1048576).toFixed(1)} MB)`);
    break;
  }
  parts++;
}
