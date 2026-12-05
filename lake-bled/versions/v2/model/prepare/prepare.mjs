// Turns the Object Capture output into explore/models/v2.glb, aligned to the shared Lake Bled frame.
// Needs a static web server at the repo root:  (cd repo && python3 -m http.server 8791)
// Usage: node prepare.mjs <out-dir with the .obj, e.g. ../../out/full> [texture size, default 4096]
import puppeteer from '../../../../viewer/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import fs from 'fs';
import path from 'path';
const here = path.dirname(new URL(import.meta.url).pathname);
const repo = path.resolve(here, '../../../../..');
const src = path.resolve(process.argv[2] || path.join(here, '../../out/full'));
const tex = process.argv[3] || '4096';
const obj = fs.readdirSync(src).find((f) => f.endsWith('.obj'));
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', protocolTimeout: 1800000, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('console', (m) => console.log(m.text())); page.on('pageerror', (e) => console.log('pageerror', e.message));
const url = `http://127.0.0.1:8791/${path.relative(repo, here)}/index.html?dir=/${path.relative(repo, src)}&obj=${obj}&tex=${tex}`;
await page.goto(url); await page.waitForFunction('window.done === true', { timeout: 1800000 });
const r = await page.evaluate(() => window.result);
const outFile = path.join(repo, 'lake-bled/explore/models/v2.glb'); fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, swapImage(Buffer.from(r.glb, 'base64'), Buffer.from(r.webp, 'base64'), 'image/webp'));

// replace the (single) image in a .glb with other bytes, repacking the binary chunk
function swapImage(glb, bytes, mimeType) {
  const jsonLen = glb.readUInt32LE(12), json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString());
  const binStart = 20 + jsonLen + 8, bin = glb.subarray(binStart, binStart + glb.readUInt32LE(20 + jsonLen));
  const imgView = json.images[0].bufferView; json.images[0].mimeType = mimeType;
  const parts = []; let off = 0;
  json.bufferViews.forEach((v, i) => {
    const data = i === imgView ? bytes : bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
    v.byteOffset = off; v.byteLength = data.length; parts.push(data); off += data.length;
    const pad = (4 - (off % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; }
  });
  json.buffers[0].byteLength = off;
  let js = Buffer.from(JSON.stringify(json)); const jpad = (4 - (js.length % 4)) % 4; js = Buffer.concat([js, Buffer.alloc(jpad, 0x20)]);
  const binBuf = Buffer.concat(parts);
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + binBuf.length, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(binBuf.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, js, bh, binBuf]);
}
fs.writeFileSync(outFile.replace(/\.glb$/, '.align.json'), JSON.stringify({ source: path.relative(repo, src), matrix: r.matrix, yawDeg: r.yaw * 180 / Math.PI, footprintIoU: r.iou, scale: r.scale }, null, 1));
console.log(`wrote ${outFile} (${(fs.statSync(outFile).size / 1e6).toFixed(1)} MB); yaw ${(r.yaw * 180 / Math.PI).toFixed(1)} deg, footprint IoU ${r.iou.toFixed(3)}, scale ${r.scale.toFixed(1)}`);
await browser.close();
