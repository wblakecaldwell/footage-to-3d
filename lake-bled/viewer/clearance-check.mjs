// For each model, the closest any tour gets to the model's surfaces (raycasts in six directions).
import puppeteer from 'puppeteer-core';
const models = process.argv.slice(2).length ? process.argv.slice(2) : ['v1', 'v2'];
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const m of models) {
  const page = await browser.newPage(); page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.goto(`http://127.0.0.1:8791/lake-bled/explore/index.html?w=320&h=180&model=${m}`);
  await page.waitForFunction('window.ready === true && (window.modelReady === true)', { timeout: 300000 });
  const rows = await page.evaluate(() => window.__flights.map((id) => ({ id, ...window.__clearance(id) })));
  console.log('model', m); console.table(rows);
  await page.close();
}
await browser.close();
