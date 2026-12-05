// Writes out/topdown.png (photo colours seen from above) and out/height.f32 (+ .json) from the v2 mesh.
// Needs the web server at the repo root: (cd repo && python3 -m http.server 8791)
import puppeteer from '../../../../viewer/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import fs from 'fs';
import path from 'path';
const here = path.dirname(new URL(import.meta.url).pathname), out = path.join(here, '../../out');
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', protocolTimeout: 600000, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage(); page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto('http://127.0.0.1:8791/lake-bled/versions/v4/model/measure/topdown.html');
await page.waitForFunction('window.done === true', { timeout: 600000 });
const r = await page.evaluate(() => window.result);
fs.writeFileSync(path.join(out, 'topdown.png'), Buffer.from(r.color.split(',')[1], 'base64'));
fs.writeFileSync(path.join(out, 'height.f32'), Buffer.from(r.height, 'base64'));
delete r.color; delete r.height; fs.writeFileSync(path.join(out, 'height.json'), JSON.stringify(r));
console.log('wrote topdown.png and height.f32', JSON.stringify(r));
await browser.close();
