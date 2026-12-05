'use strict';
const test = require('node:test');
const assert = require('node:assert');
const rules = require('../src/rules');
const { trace, ramp, rundown, window, timed } = require('./helpers');

const codes = (points, changes) => rules.evaluate(trace(points), window(changes)).codes;

test('clean trace: no finding, OK', () => {
  const r = rules.evaluate(trace(ramp(10.0)), window());
  assert.deepStrictEqual(r.codes, []);
  assert.strictEqual(r.ok, true);
});

test('TQ002 fires below 10 samples, not at 10', () => {
  const short = rules.evaluate(trace(Array(9).fill([0, 0.1])), window());
  assert.deepStrictEqual(short.codes, ['TQ002']);
  assert.strictEqual(short.ok, false);
  assert.strictEqual(short.findings[0].message, 'fewer than 10 samples (9 samples)');
  assert.ok(!rules.evaluate(trace(Array(10).fill([0, 0.1])), window()).codes.includes('TQ002'));
});

test('TQ003 is a warning: the trace stays OK', () => {
  const t = { traceId: 'T', jointId: 'J1', samples: timed(ramp(10.0)) };
  t.samples[5][0] = t.samples[4][0];
  const r = rules.evaluate(t, window());
  assert.deepStrictEqual(r.codes, ['TQ003']);
  assert.strictEqual(r.ok, true);
});

test('TQ010 fires when the threshold is never reached and stops other rules', () => {
  const r = rules.evaluate(trace(ramp(1.5)), window());
  assert.deepStrictEqual(r.codes, ['TQ010']);
  assert.strictEqual(r.finalAngle, null);
  assert.strictEqual(r.findings[0].message, 'threshold never reached (no snug) (peak 1.50 Nm, threshold 2.00 Nm)');
});

test('TQ011 and TQ012 on final torque', () => {
  assert.ok(codes(ramp(9.0)).includes('TQ011'));
  assert.ok(!codes(ramp(9.0)).includes('TQ012'));
  assert.ok(codes(ramp(11.0)).includes('TQ012'));
  assert.ok(!codes(ramp(10.0)).includes('TQ011'));
});

test('TQ013 and TQ014 on final angle', () => {
  assert.ok(codes(ramp(10.0), { angleMin: 20 }).includes('TQ013'));
  assert.ok(!codes(ramp(10.0)).includes('TQ013'));
  assert.ok(codes(ramp(10.0), { angleMax: 18 }).includes('TQ014'));
  assert.ok(!codes(ramp(10.0)).includes('TQ014'));
});

test('TQ020 and TQ021 on gradient', () => {
  assert.ok(codes(ramp(10.0), { gradientMin: 0.5, gradientMax: 0.9 }).includes('TQ020'));
  assert.ok(codes(ramp(10.0), { gradientMin: 0.1, gradientMax: 0.3 }).includes('TQ021'));
  assert.deepStrictEqual(codes(ramp(10.0)), []);
});

test('TQ022 is a warning for a short rise through the band', () => {
  const pts = rundown().concat([[720, 1.0], [722, 5.5], [724, 8.0], [726, 10.0], [727, 10.0]]);
  const r = rules.evaluate(trace(pts), window());
  assert.ok(r.codes.includes('TQ022'));
  assert.strictEqual(r.findings.find((f) => f.code === 'TQ022').severity, 'warning');
});

test('TQ030 fires above the early-peak limit and is off by default', () => {
  const pts = rundown(1.8).concat(ramp(10.0).slice(31).map(([a, t]) => [a, t]));
  assert.ok(rules.evaluate(trace(pts), window({ earlyPeakMaxNm: 1.5 })).codes.includes('TQ030'));
  assert.ok(!rules.evaluate(trace(pts), window()).codes.includes('TQ030'));
  assert.ok(!rules.evaluate(trace(ramp(10.0)), window({ earlyPeakMaxNm: 1.95 })).codes.includes('TQ030'));
});

test('TQ031 fires on a torque drop with angle growth', () => {
  const pts = ramp(10.0).concat([[760, 7.0], [770, 6.5]]);
  const r = rules.evaluate(trace(pts), window());
  assert.ok(r.codes.includes('TQ031'));
});

test('TQ040 replaces TQ013 for a re-hit and needs torque at the minimum', () => {
  const pts = rundown().concat([[720, 2.0], [722, 10.0], [724, 10.0]]);
  const hit = codes(pts);
  assert.ok(hit.includes('TQ040'));
  assert.ok(!hit.includes('TQ013'));
  const low = rundown().concat([[720, 2.0], [722, 8.0], [724, 8.0]]);
  assert.ok(codes(low).includes('TQ013'));
  assert.ok(!codes(low).includes('TQ040'));
});

test('TQ041 is a warning: reverse rotation keeps the trace OK', () => {
  const pts = ramp(10.0);
  pts[5] = [pts[4][0] - 3, pts[5][1]]; // one step back of 3 degrees
  pts[6] = [pts[4][0] + 1, pts[6][1]];
  const r = rules.evaluate(trace(pts), window());
  assert.ok(r.codes.includes('TQ041'));
  assert.strictEqual(r.ok, true);
});

test('codes are sorted and message text carries the rule detail', () => {
  const r = rules.evaluate(trace(ramp(11.0)), window({ angleMax: 18 }));
  assert.deepStrictEqual(r.codes, ['TQ012', 'TQ014']);
  assert.strictEqual(r.findings[0].message, 'high torque (11.00 > 10.50 Nm)');
});
