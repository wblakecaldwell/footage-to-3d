// Builds explore/models/v2-backdrop.webp (+ .json with its geometry) from the video frames and camera poses.
// Needs a static web server at the repo root:  (cd repo && python3 -m http.server 8791)
// Usage: node backdrop.mjs <frames dir> <poses.json>   (run prepare.mjs on the same Object Capture output first)
import puppeteer from '../../../../viewer/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import fs from 'fs';
import path from 'path';
const here = path.dirname(new URL(import.meta.url).pathname);
const repo = path.resolve(here, '../../../../..');
const rel = (p) => '/' + path.relative(repo, path.resolve(p));
const [frames, poses] = process.argv.slice(2);
const models = path.join(repo, 'lake-bled/explore/models');
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', protocolTimeout: 3600000, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('console', (m) => console.log(m.text())); page.on('pageerror', (e) => console.log('pageerror', e.message));
const q = new URLSearchParams({ frames: rel(frames), poses: rel(poses), align: rel(path.join(models, 'v2.align.json')), glb: rel(path.join(models, 'v2.glb')) });
await page.goto(`http://127.0.0.1:8791/${path.relative(repo, here)}/index.html?${q}`);
await page.waitForFunction('window.done === true', { timeout: 3600000, polling: 2000 });
const r = await page.evaluate(() => window.result);
fs.writeFileSync(path.join(models, 'v2-backdrop.webp'), Buffer.from(r.webp, 'base64'));
delete r.webp; fs.writeFileSync(path.join(models, 'v2-backdrop.json'), JSON.stringify(r, null, 1));
console.log('wrote v2-backdrop.webp', (fs.statSync(path.join(models, 'v2-backdrop.webp')).size / 1e6).toFixed(1), 'MB', JSON.stringify(r));
await browser.close();
