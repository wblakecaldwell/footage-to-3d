import test from 'node:test';
import assert from 'node:assert/strict';
import { clampHour, parseTimeParam, parseCamParam, parsePanelParam, buildShareUrl, MIN_HOUR, MAX_HOUR } from '../src/links.js';
import { TIMES, FILMED_HOUR } from '../src/weather.js';

const BASE = 'https://blakecaldwell.net/footage-to-3d/lake-bled/explore/';

test('clampHour enforces valid day bounds', () => {
  assert.equal(clampHour(0), MIN_HOUR);
  assert.equal(clampHour(30), MAX_HOUR);
  assert.equal(clampHour(13), 13);
});

test('parseTimeParam accepts preset names, numeric hours, and falls back safely', () => {
  assert.equal(parseTimeParam('noon', TIMES, FILMED_HOUR), 13);
  assert.equal(parseTimeParam('NIGHT', TIMES, FILMED_HOUR), 23);
  assert.equal(parseTimeParam('14.5', TIMES, FILMED_HOUR), 14.5);
  assert.equal(parseTimeParam('2', TIMES, FILMED_HOUR), MIN_HOUR);
  assert.equal(parseTimeParam('25', TIMES, FILMED_HOUR), MAX_HOUR);
  assert.equal(parseTimeParam('bogus', TIMES, FILMED_HOUR), FILMED_HOUR);
  assert.equal(parseTimeParam('', TIMES, FILMED_HOUR), FILMED_HOUR);
  assert.equal(parseTimeParam(null, TIMES, FILMED_HOUR), FILMED_HOUR);
});

test('parseCamParam parses 6 finite numbers and rejects malformed inputs', () => {
  assert.deepEqual(parseCamParam('-110,62,88,2,12,0'), { pos: [-110, 62, 88], look: [2, 12, 0] });
  assert.deepEqual(parseCamParam('1.5,-2.5,3,0,0,0'), { pos: [1.5, -2.5, 3], look: [0, 0, 0] });
  assert.equal(parseCamParam('1,2,3'), null);
  assert.equal(parseCamParam('1,2,3,4,5,NaN'), null);
  assert.equal(parseCamParam('1,2,3,4,5,'), null);
  assert.equal(parseCamParam(''), null);
});

test('parsePanelParam distinguishes 0/false, 1/true, and unset', () => {
  assert.equal(parsePanelParam('0'), false);
  assert.equal(parsePanelParam('false'), false);
  assert.equal(parsePanelParam('1'), true);
  assert.equal(parsePanelParam('true'), true);
  assert.equal(parsePanelParam(null), null);
  assert.equal(parsePanelParam('maybe'), null);
});

test('buildShareUrl builds clean links for named views, tours, and custom angles', () => {
  const winterView = buildShareUrl({
    base: BASE + '?old=1#hash',
    mode: 'view',
    view: 'along_axis',
    hour: 13,
    weather: 'snow',
    hide: true,
    times: TIMES,
    defaultHour: FILMED_HOUR,
  });
  assert.equal(winterView, `${BASE}?view=along_axis&time=noon&weather=snow&panel=0`);

  const rainyNightTour = buildShareUrl({
    base: BASE,
    mode: 'tour',
    tour: 'all',
    speed: 1.5,
    hour: 23,
    weather: 'rain',
    hide: true,
    times: TIMES,
    defaultHour: FILMED_HOUR,
  });
  assert.equal(rainyNightTour, `${BASE}?tour=all&speed=1.5&time=night&weather=rain&panel=0`);

  // Omits default speed (1), default time (FILMED_HOUR), default weather (clear), and panel when hide=false
  const minimalTour = buildShareUrl({
    base: BASE,
    mode: 'tour',
    tour: 'grand_orbit',
    speed: 1,
    hour: FILMED_HOUR,
    weather: 'clear',
    hide: false,
    times: TIMES,
    defaultHour: FILMED_HOUR,
  });
  assert.equal(minimalTour, `${BASE}?tour=grand_orbit`);

  // Custom camera angle rounds to 1 decimal and custom time rounds to 2 decimals
  const customCam = buildShareUrl({
    base: BASE,
    mode: 'cam',
    cam: { pos: [12.345, 45.678, -9.04], look: [1.11, 2.22, 3.33] },
    hour: 15.256,
    weather: 'mist',
    hide: false,
    times: TIMES,
    defaultHour: FILMED_HOUR,
  });
  assert.equal(customCam, `${BASE}?cam=12.3%2C45.7%2C-9%2C1.1%2C2.2%2C3.3&time=15.26&weather=mist`);

  // Round-trip the custom camera & time back through parsers
  const parsed = new URL(customCam).searchParams;
  assert.deepEqual(parseCamParam(parsed.get('cam')), { pos: [12.3, 45.7, -9], look: [1.1, 2.2, 3.3] });
  assert.equal(parseTimeParam(parsed.get('time'), TIMES, FILMED_HOUR), 15.26);
  assert.equal(parsePanelParam(parsed.get('panel')), null);
});
