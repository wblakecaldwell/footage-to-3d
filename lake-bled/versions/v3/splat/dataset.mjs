// Turns the v2 photogrammetry run into a posed dataset for Brush (Nerfstudio format):
//   out/dataset/transforms.json  camera intrinsics and every frame's camera-to-world pose
//   out/dataset/images/          the frames (a link to v2's capture)
//   out/dataset/init.ply         starting points: samples of the v2 mesh in its photo colours, plus a
//                                lake plane, a ring of shore and a sky dome, so the training explains the
//                                background with far points instead of fog around the island
// Everything stays in Object Capture's frame; v2.align.json maps it to the shared frame later.
// Usage: node dataset.mjs <v2 run dir, e.g. ../v2/out/full4> <frames dir> <out dir>
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const [run, frames, out] = process.argv.slice(2).map((p) => path.resolve(p));
const here = path.dirname(new URL(import.meta.url).pathname);
const explore = path.join(here, '../../../explore/models');
fs.mkdirSync(out, { recursive: true });

// ---------- cameras ----------
const poses = JSON.parse(fs.readFileSync(path.join(run, 'poses.json'), 'utf8'));
const fovV = JSON.parse(fs.readFileSync(path.join(explore, 'v2-backdrop.json'), 'utf8')).fov; // calibrated by the v2 backdrop step
const W = 1920, H = 1080, fl = H / 2 / Math.tan((fovV * Math.PI) / 360);
const mat = (q, t) => {
  const [x, y, z, w] = q;
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), t[0]],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), t[1]],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), t[2]],
    [0, 0, 0, 1],
  ];
};
const ids = Object.keys(poses).map(Number).sort((a, b) => a - b);
const transforms = {
  camera_model: 'OPENCV', fl_x: fl, fl_y: fl, cx: W / 2, cy: H / 2, w: W, h: H, k1: 0, k2: 0, p1: 0, p2: 0,
  ply_file_path: 'init.ply',
  frames: ids.map((i) => ({ file_path: `images/${poses[i].file}`, transform_matrix: mat(poses[i].q, poses[i].t) })),
};
fs.writeFileSync(path.join(out, 'transforms.json'), JSON.stringify(transforms, null, 1));
const link = path.join(out, 'images');
if (!fs.existsSync(link)) fs.symlinkSync(frames, link);
console.log(`${ids.length} cameras, focal ${fl.toFixed(1)} px`);

// ---------- starting points ----------
const align = JSON.parse(fs.readFileSync(path.join(explore, 'v2.align.json'), 'utf8')).matrix; // column-major
const S = Math.hypot(align[0], align[1], align[2]);
// the lake surface in this frame: world y = 0
const yOf = (x, z) => -(align[1] * x + align[9] * z + align[13]) / align[5];
// centre of the island in this frame
const inv = (() => { // world (5, 0, 0) -> local, using the rotation-and-scale part
  const R = [[align[0], align[4], align[8]], [align[1], align[5], align[9]], [align[2], align[6], align[10]]];
  const d = [5 - align[12], 0 - align[13], 0 - align[14]];
  // R is a scaled rotation: inverse = R^T / S^2
  return [0, 1, 2].map((j) => (R[0][j] * d[0] + R[1][j] * d[1] + R[2][j] * d[2]) / (S * S));
})();
const pts = [];
const push = (x, y, z, r, g, b) => pts.push([x, y, z, r, g, b]);

// mesh samples, coloured from its texture
const obj = fs.readFileSync(fs.readdirSync(run).filter((f) => f.endsWith('.obj')).map((f) => path.join(run, f))[0], 'utf8');
const V = [], T = [], F = [];
for (const line of obj.split('\n')) {
  if (line.startsWith('v ')) V.push(line.slice(2).trim().split(/\s+/).map(Number));
  else if (line.startsWith('vt ')) T.push(line.slice(3).trim().split(/\s+/).map(Number));
  else if (line.startsWith('f ')) F.push(line.slice(2).trim().split(/\s+/).map((s) => s.split('/').map((n) => Number(n) - 1)));
}
const texPath = fs.readdirSync(run).find((f) => f.endsWith('_tex0.png'));
const TS = 4096;
const tex = execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(run, texPath), '-vf', `scale=${TS}:${TS}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: TS * TS * 3 + 1024 });
const area = F.map(([a, b, c]) => {
  const A = V[a[0]], B = V[b[0]], C = V[c[0]];
  const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
  return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
});
const total = area.reduce((s, a) => s + a, 0), NM = 250000;
let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
F.forEach(([a, b, c], i) => {
  let n = (area[i] / total) * NM; n = Math.floor(n) + (rnd() < n % 1 ? 1 : 0);
  for (let k = 0; k < n; k++) {
    let s = rnd(), t = rnd(); if (s + t > 1) { s = 1 - s; t = 1 - t; }
    const P = [0, 1, 2].map((j) => V[a[0]][j] + s * (V[b[0]][j] - V[a[0]][j]) + t * (V[c[0]][j] - V[a[0]][j]));
    const uv = [0, 1].map((j) => T[a[1]][j] + s * (T[b[1]][j] - T[a[1]][j]) + t * (T[c[1]][j] - T[a[1]][j]));
    const px = Math.min(TS - 1, Math.max(0, Math.floor(uv[0] * TS))), py = Math.min(TS - 1, Math.max(0, Math.floor((1 - uv[1]) * TS)));
    const o = (py * TS + px) * 3;
    push(...P, tex[o], tex[o + 1], tex[o + 2]);
  }
});
const nMesh = pts.length;
// lake plane out to the shore, ring of shore, sky dome (metres converted to this frame by S)
const [cx, , cz] = inv;
for (let k = 0; k < 40000; k++) {
  const r = (40 + Math.sqrt(rnd()) * 660) / S, a = rnd() * Math.PI * 2, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
  push(x, yOf(x, z), z, 40, 110, 115);
}
for (let k = 0; k < 40000; k++) {
  const r = (700 + rnd() * 150) / S, a = rnd() * Math.PI * 2, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
  push(x, yOf(x, z) + (rnd() * 250) / S, z, 80, 95, 70);
}
for (let k = 0; k < 20000; k++) {
  const a = rnd() * Math.PI * 2, e = Math.asin(0.2 + 0.8 * rnd()), r = 1500 / S;
  const x = cx + Math.cos(a) * Math.cos(e) * r, z = cz + Math.sin(a) * Math.cos(e) * r;
  push(x, yOf(x, z) + Math.sin(e) * r, z, 190, 205, 215);
}
const head = `ply\nformat binary_little_endian 1.0\nelement vertex ${pts.length}\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nend_header\n`;
const buf = Buffer.alloc(pts.length * 15);
pts.forEach((p, i) => { const o = i * 15; buf.writeFloatLE(p[0], o); buf.writeFloatLE(p[1], o + 4); buf.writeFloatLE(p[2], o + 8); buf[o + 12] = p[3]; buf[o + 13] = p[4]; buf[o + 14] = p[5]; });
fs.writeFileSync(path.join(out, 'init.ply'), Buffer.concat([Buffer.from(head), buf]));
console.log(`init.ply: ${nMesh} mesh points + ${pts.length - nMesh} background points; scale ${S.toFixed(2)} m per unit`);
