// Checks every flight is a seamless loop: position, look direction and velocity match across t=1 -> t=0,
// and the per-frame step at the seam is no bigger than anywhere else (at 30 fps).
import puppeteer from 'puppeteer-core';
import path from 'path';
const here = path.dirname(new URL(import.meta.url).pathname);
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('pageerror:', e.message));
await page.goto('file://' + path.join(here, '../explore/index.html') + '?w=320&h=180', { waitUntil: 'load' });
await page.waitForFunction('window.ready === true', { timeout: 120000 });
const rows = await page.evaluate(() => window.__FLIGHTS.map((f) => {
  const N = Math.round(f.duration * 30);
  const P = (t) => f.pos(t), L = (t) => f.look(t);
  const dir = (t) => L(t).sub(P(t)).normalize();
  let maxStep = 0, maxTurn = 0, maxAcc = 0;
  for (let i = 0; i < N; i++) {
    const a = i / N, b = (i + 1) / N, c = (i + 2) / N;
    const s = P(b).distanceTo(P(a)); maxStep = Math.max(maxStep, s);
    maxTurn = Math.max(maxTurn, dir(a).angleTo(dir(b)) * 180 / Math.PI);
    maxAcc = Math.max(maxAcc, P(c).sub(P(b)).sub(P(b).sub(P(a))).length());
  }
  const seamStep = P(0).distanceTo(P((N - 1) / N));
  const seamTurn = dir(0).angleTo(dir((N - 1) / N)) * 180 / Math.PI;
  const seamAcc = P(1 / N).sub(P(0)).sub(P(0).sub(P((N - 1) / N))).length();
  return { id: f.id, frames: N, gap: +P(0).distanceTo(P(1)).toFixed(4), seamStep: +seamStep.toFixed(3), maxStep: +maxStep.toFixed(3),
    seamTurn: +seamTurn.toFixed(3), maxTurn: +maxTurn.toFixed(3), seamAcc: +seamAcc.toFixed(4), maxAcc: +maxAcc.toFixed(4),
    minY: +Math.min(...Array.from({ length: 400 }, (_, i) => P(i / 400).y)).toFixed(1) };
}));
console.table(rows);
await browser.close();
