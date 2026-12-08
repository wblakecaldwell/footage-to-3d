import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const here = path.dirname(new URL(import.meta.url).pathname);
const exploreHtml = path.resolve(here, '../../explore/index.html');
const fileUrl = 'file://' + exploreHtml;

test('built explore/index.html smoke test (default + shared links)', { skip: !fs.existsSync(CHROME) && 'Chrome not found' }, async (t) => {
  assert.ok(fs.existsSync(exploreHtml), 'explore/index.html exists (run npm run build first)');
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
  t.after(() => browser.close());

  async function openAndCheck(qs, fn) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(fileUrl + qs, { waitUntil: 'load' });
    await page.waitForFunction('window.ready === true && window.modelReady === true', { timeout: 60000 });
    const result = await page.evaluate(fn);
    await page.close();
    assert.deepEqual(errors, [], `console/page errors for ${qs || '(default)'}`);
    return result;
  }

  const def = await openAndCheck('', () => ({
    hasModelsUi: !!document.getElementById('models'),
    hasShareBtn: !!document.getElementById('share-btn'),
    tourButtons: document.querySelectorAll('#tours button').length,
  }));
  assert.equal(def.hasModelsUi, false);
  assert.equal(def.hasShareBtn, true);
  assert.equal(def.tourButtons, 8); // Play full tour + 7 flights

  const winter = await openAndCheck('?view=along_axis&time=noon&weather=snow&panel=0', () => ({
    closed: document.body.classList.contains('panel-closed'),
    hour: window.__atmosObj.hour,
    weather: window.__atmosObj.weather,
  }));
  assert.deepEqual(winter, { closed: true, hour: 13, weather: 'snow' });

  const nightTour = await openAndCheck('?tour=all&time=night&weather=rain&panel=0', () => {
    const before = {
      closed: document.body.classList.contains('panel-closed'),
      flying: document.body.classList.contains('flying'),
      hour: window.__atmosObj.hour,
      weather: window.__atmosObj.weather,
    };
    document.querySelector('#stage canvas').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    const paused = {
      flying: document.body.classList.contains('flying'),
      toastVisible: !document.getElementById('resume-toast').hidden,
      msg: document.getElementById('resume-msg').textContent,
    };
    document.getElementById('resume-btn').click();
    const resumed = {
      flying: document.body.classList.contains('flying'),
      toastVisible: !document.getElementById('resume-toast').hidden,
    };
    return { before, paused, resumed };
  });
  assert.deepEqual(nightTour.before, { closed: true, flying: true, hour: 23, weather: 'rain' });
  assert.deepEqual(nightTour.paused, { flying: false, toastVisible: true, msg: 'Tour paused · Grand orbit' });
  assert.deepEqual(nightTour.resumed, { flying: true, toastVisible: false });
});
