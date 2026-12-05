'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { GOLDEN, run, readText } = require('./helpers');

// Each case folder holds inputs and the output of the original tool.
for (const name of ['clean', 'defects', 'edge']) {
  const dir = path.join(GOLDEN, name);
  const traces = path.join(dir, 'traces.csv');
  const joints = path.join(dir, 'joints.json');
  const expected = (file) => readText(path.join(dir, file));
  const exitCode = Number(expected('check.exit').trim());

  for (const format of ['text', 'json', 'csv']) {
    test(`golden ${name}: check --format ${format}`, () => {
      const r = run(['check', traces, '--joints', joints, '--format', format]);
      assert.strictEqual(r.out, expected('check.' + format));
      assert.strictEqual(r.code, exitCode);
    });
    test(`golden ${name}: summary --format ${format}`, () => {
      const r = run(['summary', traces, '--joints', joints, '--format', format]);
      assert.strictEqual(r.out, expected('summary.' + format));
      assert.strictEqual(r.code, 0);
    });
  }

  test(`golden ${name}: check --only-nok and count line`, () => {
    const r = run(['check', traces, '--joints', joints, '--only-nok']);
    assert.strictEqual(r.out, expected('check_nok.text'));
    assert.strictEqual(r.err, expected('check.stderr'));
  });
}
