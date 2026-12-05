// Headless check: renders 6 moments of every flight plus the UI, into ../explore-check/ (not committed).
import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
const here = path.dirname(new URL(import.meta.url).pathname);
const out = path.join(here, '../explore-check'); fs.mkdirSync(out, { recursive: true });
const page_ = 'file://' + path.join(here, '../explore/index.html');
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('pageerror:', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text()));
await page.setViewport({ width: 1280, height: 720 });
await page.goto(page_ + '?w=1280&h=720', { waitUntil: 'load' });
await page.waitForFunction('window.ready === true', { timeout: 120000 });
const ids = await page.evaluate(() => window.__flights);
const T = [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6];
for (const id of ids) {
  const files = [];
  for (const t of T) {
    const url = await page.evaluate((i, tt) => window.__pose(i, tt), id, t);
    const f = path.join(out, `${id}_${t}.jpg`); fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); files.push(f);
  }
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...files.flatMap((f) => ['-i', f]), '-filter_complex',
    files.map((_, i) => `[${i}]scale=640:360[s${i}]`).join(';') + ';' + files.map((_, i) => `[s${i}]`).join('') + 'xstack=inputs=6:layout=0_0|w0_0|w0+w1_0|0_h0|w0_h0|w0+w1_h0',
    path.join(out, `sheet_${id}.jpg`)]);
  for (const f of files) fs.unlinkSync(f);
  console.log('checked', id);
}
// UI states at a normal window size (v1: the photoreal model needs a web server, not file://)
await page.goto(page_ + '?model=v1', { waitUntil: 'load' });
await page.waitForFunction('window.ready === true', { timeout: 120000 });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'load' }); await page.waitForFunction('window.ready === true');
await new Promise((r) => setTimeout(r, 1500));
await page.screenshot({ path: path.join(out, 'ui_open.jpg'), quality: 85 });
await page.keyboard.press('h'); await new Promise((r) => setTimeout(r, 800));
await page.screenshot({ path: path.join(out, 'ui_closed.jpg'), quality: 85 });
await page.keyboard.press('2'); await new Promise((r) => setTimeout(r, 6000));
await page.screenshot({ path: path.join(out, 'ui_flying.jpg'), quality: 85 });
const state = await page.evaluate(() => ({ flying: document.body.classList.contains('flying'), caption: document.getElementById('caption').textContent }));
console.log('flying state after pressing 2:', JSON.stringify(state));
await page.mouse.click(640, 400); await new Promise((r) => setTimeout(r, 300));
console.log('flying after click:', await page.evaluate(() => document.body.classList.contains('flying')));
await browser.close();
