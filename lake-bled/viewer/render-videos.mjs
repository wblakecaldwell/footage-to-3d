// Renders each flight as a seamlessly looping video: frame i of N is the pose at t = i / N, so frame N
// would equal frame 0 and the clip can repeat with no seam.
// Usage: node render-videos.mjs [--w 1920 --h 1080 --fps 30 --crf 20 --speed 1 --time 18.9 --weather clear --model v1 --out ../videos] [flight ids...]
// --speed 2 renders a tour in half the time (still a seamless loop).
import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
const here = path.dirname(new URL(import.meta.url).pathname);
const argv = process.argv.slice(2); const opt = { w: 1920, h: 1080, fps: 30, crf: 20, speed: 1, time: '', weather: '', model: '', out: '../videos', page: '../explore/index.html' };
const ids = [];
for (let i = 0; i < argv.length; i++) { if (argv[i].startsWith('--')) opt[argv[i].slice(2)] = argv[++i]; else ids.push(argv[i]); }
const outDir = path.resolve(here, opt.out); fs.mkdirSync(outDir, { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('pageerror:', e.message));
const q = new URLSearchParams({ w: opt.w, h: opt.h }); if (opt.weather) q.set('weather', opt.weather); if (opt.time) q.set('time', opt.time); if (opt.model) q.set('model', opt.model);
await page.setViewport({ width: +opt.w, height: +opt.h });
// photogrammetry models load over http (python3 -m http.server 8791 at the repo root); v1 works from the file
const base = opt.model && opt.model !== 'v1' ? 'http://127.0.0.1:8791/lake-bled/explore/index.html' : 'file://' + path.resolve(here, opt.page);
await page.goto(base + '?' + q, { waitUntil: 'load' });
await page.waitForFunction('window.ready === true', { timeout: 300000 });
if (opt.model && opt.model !== 'v1') await page.waitForFunction('window.modelReady === true', { timeout: 600000 });
const all = await page.evaluate(() => window.__FLIGHTS.map((f) => ({ id: f.id, duration: f.duration })));
for (const f of all.filter((f) => !ids.length || ids.includes(f.id))) {
  const N = Math.round(f.duration / opt.speed * opt.fps);
  const name = [f.id, opt.model, opt.time && `t${opt.time}`, opt.weather, +opt.speed !== 1 && `${opt.speed}x`].filter(Boolean).join('_');
  const file = path.join(outDir, `${name}.mp4`);
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(opt.fps), '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', String(opt.crf), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const t0 = Date.now();
  for (let i = 0; i < N; i++) {
    const url = await page.evaluate((id, t, time, spd) => window.__pose(id, t, time, +spd), f.id, i / N, i / opt.fps, opt.speed);
    if (!ff.stdin.write(Buffer.from(url.split(',')[1], 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
    if (i % 150 === 0) process.stdout.write(`\r${name} ${i}/${N}`);
  }
  ff.stdin.end(); await new Promise((r) => ff.on('close', r));
  console.log(`\r${name}: ${N} frames in ${((Date.now() - t0) / 1000).toFixed(0)}s, ${(fs.statSync(file).size / 1e6).toFixed(1)} MB`);
}
await browser.close();
