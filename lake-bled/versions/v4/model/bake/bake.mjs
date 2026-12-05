// Bakes the video frames onto the clean building shapes: writes explore/models/v4-buildings.glb
// (geometry + a WebP texture atlas). Needs the web server at the repo root: (cd repo && python3 -m http.server 8791)
// Usage: node bake.mjs [--atlas 4096] [--density 22] [--step 1] [--quality 0.86]
import puppeteer from '../../../../viewer/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import fs from 'fs';
import path from 'path';
const here = path.dirname(new URL(import.meta.url).pathname);
const out = path.resolve(here, '../../../../explore/models/v4-buildings.glb');
const argv = process.argv.slice(2), q = new URLSearchParams();
for (let i = 0; i < argv.length; i += 2) q.set(argv[i].replace(/^--/, ''), argv[i + 1]);
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', protocolTimeout: 7200000, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('console', (m) => console.log(m.text())); page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(`http://127.0.0.1:8791/lake-bled/versions/v4/model/bake/index.html?${q}`);
await page.waitForFunction('window.done === true', { timeout: 7200000, polling: 2000 });
const r = await page.evaluate(() => window.result);
fs.writeFileSync(out, swapImage(Buffer.from(r.glb, 'base64'), Buffer.from(r.webp, 'base64'), 'image/webp'));
fs.writeFileSync(out.replace(/\.glb$/, '-atlas.webp').replace('/explore/models/', '/versions/v4/out/'), Buffer.from(r.webp, 'base64'));
console.log(`wrote ${out} (${(fs.statSync(out).size / 1e6).toFixed(2)} MB) from ${r.frames} frames, ${r.charts} charts`);
await browser.close();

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
