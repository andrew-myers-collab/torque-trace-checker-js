'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { ROOT, SAMPLES, run } = require('./helpers');

const TRACES = path.join(SAMPLES, 'traces.csv');
const JOINTS = path.join(SAMPLES, 'joints.json');

test('demo command exits 0 and prints the summary lines', () => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'cli.js'), 'demo'], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /T-0011 {2}J1 {2}NOK {2}10\.00 Nm {2}66\.0 deg {2}0\.121 Nm\/deg {2}TQ014,TQ020/);
  assert.match(r.stdout, /J2 cp, cpk: blank \(n < 25\)/);
  assert.match(r.stderr, /60 traces, 6 NOK/);
});

test('check exit code: 1 with NOK traces, 0 without', () => {
  assert.strictEqual(run(['check', TRACES, '--joints', JOINTS]).code, 1);
  const clean = path.join(ROOT, 'golden', 'clean');
  assert.strictEqual(run(['check', path.join(clean, 'traces.csv'), '--joints', path.join(clean, 'joints.json')]).code, 0);
});

test('check writes the count line to stderr', () => {
  assert.strictEqual(run(['check', TRACES, '--joints', JOINTS]).err, '60 traces, 6 NOK\n');
});

test('check JSON counts and key order', () => {
  const doc = JSON.parse(run(['check', TRACES, '--joints', JOINTS, '--format', 'json']).out);
  assert.deepStrictEqual(doc.counts, { nok: 6, ok: 54 });
  assert.deepStrictEqual(Object.keys(doc.traces[0]),
    ['codes', 'final_angle', 'final_torque', 'gradient', 'joint_id', 'messages', 'result', 'trace_id']);
});

test('--only-nok shows only NOK rows', () => {
  const lines = run(['check', TRACES, '--joints', JOINTS, '--only-nok']).out.trim().split('\n');
  assert.strictEqual(lines.length, 6);
  assert.ok(lines.every((l) => l.includes('NOK')));
});

test('summary lists joints in sorted order', () => {
  const doc = JSON.parse(run(['summary', TRACES, '--joints', JOINTS, '--format', 'json']).out);
  assert.deepStrictEqual(doc.joints.map((j) => j.joint), ['J1', 'J2']);
  assert.strictEqual(doc.joints[0].n, 50);
  assert.strictEqual(doc.joints[1].cp, null);
});
