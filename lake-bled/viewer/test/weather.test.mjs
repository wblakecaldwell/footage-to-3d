import test from 'node:test';
import assert from 'node:assert/strict';
import { TIMES, WEATHERS, FILMED_HOUR, sunAngles } from '../src/weather.js';

test('TIMES presets are ordered chronologically with unique IDs and include FILMED_HOUR', () => {
  const ids = new Set();
  for (let i = 0; i < TIMES.length; i++) {
    const t = TIMES[i];
    assert.ok(!ids.has(t.id), `duplicate time id: ${t.id}`);
    ids.add(t.id);
    assert.ok(t.hour >= 4.5 && t.hour <= 23.5, `hour out of range: ${t.id}`);
    if (i > 0) assert.ok(t.hour > TIMES[i - 1].hour, `TIMES not sorted at ${t.id}`);
  }
  assert.ok(TIMES.some((t) => t.hour === FILMED_HOUR), 'TIMES includes FILMED_HOUR');
});

test('WEATHERS presets have unique IDs and valid normalized weights', () => {
  const ids = new Set();
  for (const w of WEATHERS) {
    assert.ok(!ids.has(w.id), `duplicate weather id: ${w.id}`);
    ids.add(w.id);
    for (const k of ['cloud', 'mist', 'rain', 'snow', 'wet', 'cover', 'gloom']) {
      assert.ok(w[k] >= 0 && w[k] <= 1, `${w.id}.${k} out of [0,1]: ${w[k]}`);
    }
    assert.ok(w.fogFar > w.fogNear, `${w.id}: fogFar <= fogNear`);
  }
  assert.ok(ids.has('clear') && ids.has('rain') && ids.has('snow'));
});

test('sunAngles rises at dawn, peaks at midday, and sets below horizon at night', () => {
  const dawn = sunAngles(5.6);
  const noon = sunAngles(13);
  const night = sunAngles(23);

  for (const s of [dawn, noon, night]) {
    assert.ok(Number.isFinite(s.el) && Number.isFinite(s.theta));
  }
  assert.ok(noon.el > 55, `expected high midday sun, got ${noon.el}`);
  assert.ok(noon.el > dawn.el, 'noon higher than dawn');
  assert.ok(night.el < 0, `expected sun below horizon at night, got ${night.el}`);
});
