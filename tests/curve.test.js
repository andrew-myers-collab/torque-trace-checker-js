'use strict';
const test = require('node:test');
const assert = require('node:assert');
const curve = require('../src/curve');
const { timed, ramp, window } = require('./helpers');

test('peak index: last index wins a tie', () => {
  assert.strictEqual(curve.peakIndex(timed([[0, 1], [1, 5], [2, 5], [3, 2]])), 2);
});

test('snug index: first sample at or above the threshold', () => {
  const s = timed([[0, 1], [1, 2], [2, 3]]);
  assert.strictEqual(curve.snugIndex(s, 2), 1);
  assert.strictEqual(curve.snugIndex(s, 3.5), null);
});

test('worked example: final torque, final angle, gradient', () => {
  const f = curve.features(timed(ramp(10.0)), window());
  assert.strictEqual(f.finalTorque, 10.0);
  assert.ok(Math.abs(f.finalAngle - 18.25) < 1e-9);
  assert.ok(Math.abs(f.gradient - 0.4) < 1e-9);
  assert.ok(Math.abs(f.earlyPeak - 1.9) < 1e-9); // last rise sample before the snug point
  assert.strictEqual(f.drop, false);
  assert.strictEqual(f.reverse, false);
});

test('gradient is null with fewer than 3 samples in the band', () => {
  const s = timed([[0, 0.1], [1, 2.0], [2, 10.0], [3, 10.0]]);
  assert.strictEqual(curve.gradient(s, 1, 3, [0.5, 0.9]), null);
});

test('early peak is null when the snug point is the first sample', () => {
  assert.strictEqual(curve.earlyPeak(timed([[0, 3], [1, 4]]), 0), null);
});

test('drop needs both a torque fall and more than 1 degree of angle growth', () => {
  const fall = timed([[0, 3], [1, 10], [3, 7]]);
  assert.strictEqual(curve.hasDrop(fall, 0, 20), true);
  const tail = timed([[0, 3], [1, 10], [1.5, 7]]);
  assert.strictEqual(curve.hasDrop(tail, 0, 20), false);
});

test('reverse rotation needs a step back of more than 1 degree', () => {
  assert.strictEqual(curve.hasReverse(timed([[0, 1], [5, 1], [3.9, 1]])), true);
  assert.strictEqual(curve.hasReverse(timed([[0, 1], [5, 1], [4.5, 1]])), false);
});

test('time increasing is strict', () => {
  assert.strictEqual(curve.timeIncreasing([[0, 0, 0], [1, 0, 0], [1, 0, 0]]), false);
  assert.strictEqual(curve.timeIncreasing([[0, 0, 0], [1, 0, 0], [2, 0, 0]]), true);
});

test('features without a snug point have no angle or gradient', () => {
  const f = curve.features(timed(ramp(1.5)), window());
  assert.strictEqual(f.snug, null);
  assert.strictEqual(f.finalAngle, null);
  assert.strictEqual(f.gradient, null);
});
