// Renders a contact sheet of times of day x weathers from one tour pose, into ../explore-check/weather_<flight>.jpg
// Usage: node weather-check.mjs [flight] [t] [--model v2]
import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
const here = path.dirname(new URL(import.meta.url).pathname);
const args = process.argv.slice(2); const mi = args.indexOf('--model'); const model = mi >= 0 ? args.splice(mi, 2)[1] : '';
const [flight = 'grand_orbit', tt = '0.1'] = args;
const out = path.join(here, '../explore-check'); fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('pageerror:', e.message)); page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text()));
await page.setViewport({ width: 960, height: 540 });
await page.goto((model ? 'http://127.0.0.1:8791/lake-bled/explore/index.html' : 'file://' + path.join(here, '../explore/index.html')) + '?w=960&h=540' + (model ? '&model=' + model : ''), { waitUntil: 'load' });
await page.waitForFunction('window.ready === true', { timeout: 120000 });
if (model) await page.waitForFunction('window.modelReady === true', { timeout: 600000 });
const hours = [5.6, 8, 13, 18.9, 20.15, 21.05, 23];
const weathers = ['clear', 'mist', 'overcast', 'rain', 'snow'];
const rows = [];
for (const w of weathers) {
  const files = [];
  for (const h of hours) {
    const url = await page.evaluate((h, w, f, t) => { window.__atmos({ hour: h, weather: w }); return window.__pose(f, t, 3); }, h, w, flight, +tt);
    const f = path.join(out, `_w_${w}_${h}.jpg`); fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); files.push(f);
  }
  const row = path.join(out, `_row_${w}.jpg`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...files.flatMap((f) => ['-i', f]), '-filter_complex', files.map((_, i) => `[${i}]scale=320:180[s${i}]`).join(';') + ';' + files.map((_, i) => `[s${i}]`).join('') + `hstack=inputs=${files.length}`, row]);
  files.forEach((f) => fs.unlinkSync(f)); rows.push(row);
}
const sheet = path.join(out, `weather_${flight}${model ? '_' + model : ''}.jpg`);
execFileSync('ffmpeg', ['-v', 'error', '-y', ...rows.flatMap((f) => ['-i', f]), '-filter_complex', rows.map((_, i) => `[${i}]`).join('') + `vstack=inputs=${rows.length}`, sheet]);
rows.forEach((f) => fs.unlinkSync(f));
console.log('wrote', sheet);
await browser.close();
