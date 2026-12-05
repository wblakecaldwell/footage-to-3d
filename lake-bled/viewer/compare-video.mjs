// Side by side: video frames (left) against the explorer at the matching camera presets, for one model.
// Usage: node compare-video.mjs v2   -> ../explore-check/compare_v2.jpg   (needs the local web server on :8791)
import puppeteer from 'puppeteer-core'; import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process';
const here = path.dirname(new URL(import.meta.url).pathname); const out = path.join(here, '../explore-check');
const model = process.argv[2] || 'v2'; const extra = process.argv[3] || '';
const pairs = [['quay_side', 7], ['residence', 212], ['along_axis', 238], ['hero', 140]];
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage(); page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.setViewport({ width: 960, height: 540 });
await page.goto(`http://127.0.0.1:8791/lake-bled/explore/index.html?w=960&h=540&model=${model}${extra}`);
await page.waitForFunction('window.ready === true && window.modelReady === true', { timeout: 300000 });
const rows = [];
for (const [v, ts] of pairs) {
  const a = path.join(out, `_cv_${v}_video.jpg`), b = path.join(out, `_cv_${v}_model.jpg`), r = path.join(out, `_cv_${v}.jpg`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(ts), '-i', path.join(here, '../source/bled-fly-by.mp4'), '-frames:v', '1', '-vf', 'scale=960:540', a]);
  fs.writeFileSync(b, Buffer.from((await page.evaluate((id) => window.__view(id), v)).split(',')[1], 'base64'));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', a, '-i', b, '-filter_complex', 'hstack=inputs=2', r]); rows.push(r); fs.unlinkSync(a); fs.unlinkSync(b);
}
const sheet = path.join(out, `compare_${model}.jpg`);
execFileSync('ffmpeg', ['-v', 'error', '-y', ...rows.flatMap((f) => ['-i', f]), '-filter_complex', `vstack=inputs=${rows.length},scale=1280:-1`, sheet]); rows.forEach((f) => fs.unlinkSync(f));
console.log('wrote', sheet); await browser.close();
