import test from 'node:test';
import assert from 'node:assert/strict';
import { FLIGHTS, TOUR_ORDER } from '../src/flights.js';

test('FLIGHTS have unique IDs, labels, and positive durations', () => {
  assert.ok(FLIGHTS.length > 0);
  const ids = new Set();
  for (const f of FLIGHTS) {
    assert.ok(typeof f.id === 'string' && f.id.length > 0, 'flight id');
    assert.ok(!ids.has(f.id), `duplicate flight id: ${f.id}`);
    ids.add(f.id);
    assert.ok(typeof f.label === 'string' && f.label.length > 0, `label for ${f.id}`);
    assert.ok(Number.isFinite(f.duration) && f.duration > 0, `duration for ${f.id}`);
    assert.equal(typeof f.pos, 'function', `pos() for ${f.id}`);
    assert.equal(typeof f.look, 'function', `look() for ${f.id}`);
  }
});

test('TOUR_ORDER matches FLIGHTS in exact menu order', () => {
  assert.deepEqual(TOUR_ORDER, FLIGHTS.map((f) => f.id));
});

test('every flight is a seamless closed loop above the lake with finite coordinates', () => {
  const SAMPLES = 240;
  for (const f of FLIGHTS) {
    const p0 = f.pos(0);
    const p1 = f.pos(1);
    const l0 = f.look(0);
    const l1 = f.look(1);

    assert.ok(p0.distanceTo(p1) < 1e-3, `${f.id}: pos(0) and pos(1) gap is ${p0.distanceTo(p1)}`);
    assert.ok(l0.distanceTo(l1) < 1e-3, `${f.id}: look(0) and look(1) gap is ${l0.distanceTo(l1)}`);

    let maxStep = 0;
    let minY = Infinity;
    for (let i = 0; i < SAMPLES; i++) {
      const a = f.pos(i / SAMPLES);
      const b = f.pos((i + 1) / SAMPLES);
      const lk = f.look(i / SAMPLES);
      for (const v of [a.x, a.y, a.z, lk.x, lk.y, lk.z]) {
        assert.ok(Number.isFinite(v), `${f.id}: non-finite coordinate at t=${i / SAMPLES}`);
      }
      assert.ok(a.distanceTo(lk) > 1, `${f.id}: camera and look target coincide at t=${i / SAMPLES}`);
      maxStep = Math.max(maxStep, a.distanceTo(b));
      minY = Math.min(minY, a.y);
    }

    const seamStep = f.pos(0).distanceTo(f.pos((SAMPLES - 1) / SAMPLES));
    assert.ok(seamStep <= maxStep * 1.15, `${f.id}: seam jump (${seamStep}) exceeds max step (${maxStep})`);
    assert.ok(minY >= 2, `${f.id}: dips too close to lake surface (minY=${minY})`);
  }
});
