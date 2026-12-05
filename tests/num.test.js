'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { fixed, round, fsum, stdev } = require('../src/num');
const { Flt, dump } = require('../src/json');
const { capability } = require('../src/summary');
const { parseCsv, csvLine } = require('../src/csv');

test('fixed rounds exact ties to even, like Python', () => {
  assert.strictEqual(fixed(0.125, 2), '0.12');
  assert.strictEqual(fixed(0.375, 2), '0.38');
  assert.strictEqual(fixed(2.5, 0), '2');
  assert.strictEqual(fixed(0.5, 0), '0');
});

test('fixed rounds non-ties by the exact binary value', () => {
  assert.strictEqual(fixed(1.005, 2), '1.00');
  assert.strictEqual(fixed(2.675, 2), '2.67');
  assert.strictEqual(fixed(9.995, 2), '9.99');
  assert.strictEqual(fixed(99.999, 2), '100.00');
});

test('fixed keeps the sign of a small negative number', () => {
  assert.strictEqual(fixed(-0.001, 2), '-0.00');
  assert.strictEqual(fixed(10, 3), '10.000');
});

test('round passes null through', () => {
  assert.strictEqual(round(null, 2), null);
  assert.strictEqual(round(0.125, 2), 0.12);
});

test('fsum is exact where plain addition is not', () => {
  assert.strictEqual(fsum([0.1, 0.2, 0.3]), 0.6);
  assert.strictEqual(fsum([1e16, 1, -1e16]), 1);
});

test('stdev is the sample standard deviation', () => {
  assert.ok(Math.abs(stdev([2, 4, 4, 4, 5, 5, 7, 9]) - 2.138089935299395) < 1e-12);
  assert.strictEqual(stdev([1]), null);
});

test('capability: blank below 25 samples or with sd 0', () => {
  assert.deepStrictEqual(capability(10, 1, 24, 9, 11), { cp: null, cpk: null, note: 'n < 25' });
  assert.deepStrictEqual(capability(10, 0, 25, 9, 11), { cp: null, cpk: null, note: 'sd = 0' });
  const c = capability(10, 0.5, 25, 9, 11);
  assert.ok(Math.abs(c.cp - 2 / 3) < 1e-12);
  assert.ok(Math.abs(c.cpk - 2 / 3) < 1e-12);
});

test('JSON dump prints floats with a point and sorts keys', () => {
  const text = dump({ b: new Flt(10), a: [new Flt(0.5), 3, null, new Flt(null)], c: {}, d: [], e: 'x' });
  assert.strictEqual(text, '{\n  "a": [\n    0.5,\n    3,\n    null,\n    null\n  ],\n  "b": 10.0,\n  "c": {},\n  "d": [],\n  "e": "x"\n}');
  assert.strictEqual(dump(new Flt(1e-5)), '1e-05');
  assert.strictEqual(dump(new Flt(-0)), '-0.0');
});

test('CSV parse and write handle quotes', () => {
  assert.deepStrictEqual(parseCsv('a,"b,c","d""e"\n1,2,3'), [['a', 'b,c', 'd"e'], ['1', '2', '3']]);
  assert.strictEqual(csvLine(['a', 'b,c', 'd"e']), 'a,"b,c","d""e"\n');
});
