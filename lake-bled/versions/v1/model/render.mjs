import puppeteer from 'puppeteer-core';
import fs from 'fs';
const out = process.argv[2] || '../out/renders';
const only = process.argv[3] ? process.argv[3].split(',') : null;
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync('../out', { recursive: true });
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage();
page.on('console', m => m.type() === 'error' && console.log('page:', m.text()));
page.on('pageerror', e => console.log('pageerror:', e.message));
await page.setViewport({ width: 1920, height: 1080 });
await page.goto('file://' + process.cwd() + '/../out/island-viewer.html?w=1920&h=1080', { waitUntil: 'load' });
await page.waitForFunction('window.ready === true', { timeout: 120000 });
const views = only || await page.evaluate(() => Object.keys(window.VIEWS));
for (const v of views) {
  const url = await page.evaluate((n) => window.renderView(n), v);
  fs.writeFileSync(`${out}/${v}.png`, Buffer.from(url.split(',')[1], 'base64'));
  console.log('rendered', v);
}
if (!only) {
  const b64 = await page.evaluate(() => window.exportGLB());
  fs.writeFileSync('../out/island.glb', Buffer.from(b64, 'base64'));
  console.log('wrote out/island.glb');
}
await browser.close();
