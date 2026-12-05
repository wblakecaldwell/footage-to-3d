// Finds the red roofs in the top view of the v2 mesh and measures each: an oriented rectangle (centre, size,
// angle), eave and ridge heights, and the ground height around it. Prints JSON.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
const here = path.dirname(new URL(import.meta.url).pathname), out = path.join(here, '../../out');
const info = JSON.parse(fs.readFileSync(path.join(out, 'height.json'), 'utf8'));
const { W, H, X0, Z0, PX } = info;
const rgba = execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(out, 'topdown.png'), '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: W * H * 4 + 100 });
const hb = fs.readFileSync(path.join(out, 'height.f32')); const ht = new Float32Array(hb.buffer, hb.byteOffset, W * H);
const red = new Uint8Array(W * H);
for (let i = 0; i < W * H; i++) {
  const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2], a = rgba[i * 4 + 3];
  if (a > 200 && r > 120 && r > g * 1.35 && r > b * 1.35 && ht[i] > 3) red[i] = 1;
}
// close small gaps: dilate then erode (radius 3 px)
const morph = (src, r, dil) => { const d = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = dil ? 0 : 1;
    for (let dy = -r; dy <= r && (dil ? !v : v); dy++) for (let dx = -r; dx <= r; dx++) { const X = x + dx, Y = y + dy; const s = X >= 0 && Y >= 0 && X < W && Y < H ? src[Y * W + X] : 0; if (dil && s) { v = 1; break; } if (!dil && !s) { v = 0; break; } }
    d[y * W + x] = v; }
  return d; };
const mask = morph(morph(red, 3, true), 3, false);
const lab = new Int32Array(W * H).fill(-1), comps = [];
for (let i = 0; i < W * H; i++) if (mask[i] && lab[i] < 0) {
  const st = [i], px = []; lab[i] = comps.length;
  while (st.length) { const j = st.pop(); px.push(j); const x = j % W, y = (j / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy, k = Y * W + X; if (X >= 0 && Y >= 0 && X < W && Y < H && mask[k] && lab[k] < 0) { lab[k] = comps.length; st.push(k); } } }
  comps.push(px);
}
const pct = (arr, p) => { const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const res = [];
for (const px of comps) {
  if (px.length < 15 * PX * PX) continue; // under 15 m2
  const pts = px.map((j) => [X0 + ((j % W) + 0.5) / PX, Z0 + (((j / W) | 0) + 0.5) / PX]);
  // minimum-area rectangle by brute-force angle search
  let best = null;
  for (let a = 0; a < 90; a += 0.5) { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180);
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const [x, z] of pts) { const u = x * c + z * s, v = -x * s + z * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const area = (u1 - u0) * (v1 - v0); if (!best || area < best.area) best = { area, a, u0, u1, v0, v1, c, s }; }
  const { a, u0, u1, v0, v1, c, s } = best; const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
  const hs = px.map((j) => ht[j]);
  // ground: heights in a ring 2-5 m outside the rectangle, low percentile (trees push it up)
  const ring = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const wx = X0 + (x + 0.5) / PX, wz = Z0 + (y + 0.5) / PX;
    const u = wx * c + wz * s, v = -wx * s + wz * c; const du = Math.max(u0 - u, u - u1, 0), dv = Math.max(v0 - v, v - v1, 0); const d = Math.hypot(du, dv);
    if (d > 2 && d < 5 && ht[y * W + x] > 0.2) ring.push(ht[y * W + x]); }
  res.push({ center: [+(uc * c - vc * s).toFixed(2), +(uc * s + vc * c).toFixed(2)], size: [+(u1 - u0).toFixed(2), +(v1 - v0).toFixed(2)], angleDeg: a, area: +(px.length / PX / PX).toFixed(1), fill: +(px.length / PX / PX / best.area).toFixed(2),
    eave: +pct(hs, 0.05).toFixed(2), ridge: +pct(hs, 0.98).toFixed(2), ground: ring.length ? +pct(ring, 0.1).toFixed(2) : null });
}
res.sort((p, q) => q.area - p.area);
console.log(JSON.stringify(res, null, 1));
