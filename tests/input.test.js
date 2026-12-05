'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { readTraces, readJoints, checkJoints } = require('../src/readers');
const { InputError } = require('../src/errors');
const { SAMPLES, run, tmpFile, csvText, ramp, window, GOOD_JOINT } = require('./helpers');

const TRACES = path.join(SAMPLES, 'traces.csv');
const JOINTS = path.join(SAMPLES, 'joints.json');
const HEADER = 'trace_id,joint_id,time_ms,angle_deg,torque_nm\n';
const codeOf = (fn, ...args) => assert.throws(() => fn(...args), InputError) || null;

function errorCode(fn, ...args) {
  try {
    fn(...args);
  } catch (err) {
    return err.code;
  }
  return null;
}

test('read traces keeps file order and parses samples', () => {
  const file = tmpFile('t.csv', csvText([['A', 'J1', ramp(10.0)], ['B', 'J2', ramp(9.0)]]));
  const traces = readTraces(file);
  assert.deepStrictEqual(traces.map((t) => t.traceId), ['A', 'B']);
  assert.deepStrictEqual(traces.map((t) => t.jointId), ['J1', 'J2']);
  assert.deepStrictEqual(traces[0].samples[1], [10, 24, 0.3]);
});

test('TQ001: missing file', () => {
  assert.strictEqual(errorCode(readTraces, path.join(SAMPLES, 'none.csv')), 'TQ001');
});

test('TQ001: empty file reports the missing columns', () => {
  assert.throws(() => readTraces(tmpFile('e.csv', '')), /missing column\(s\): trace_id, joint_id/);
});

test('TQ001: missing column', () => {
  assert.strictEqual(errorCode(readTraces, tmpFile('a.csv', 'trace_id,joint_id\nA,J1\n')), 'TQ001');
});

test('TQ001: bad number', () => {
  assert.throws(() => readTraces(tmpFile('b.csv', HEADER + 'A,J1,0,x,1\n')), /bad number 'x' at line 2/);
  assert.strictEqual(errorCode(readTraces, tmpFile('c.csv', HEADER + 'A,J1,0,1,nan\n')), 'TQ001');
  assert.strictEqual(errorCode(readTraces, tmpFile('d.csv', HEADER + 'A,J1,0,1,\n')), 'TQ001');
});

test('TQ001: rows of one trace not together', () => {
  const pts = ramp(10.0);
  const file = tmpFile('t.csv', csvText([['A', 'J1', pts], ['B', 'J1', pts], ['A', 'J1', pts]]));
  assert.strictEqual(errorCode(readTraces, file), 'TQ001');
});

test('TQ001: one trace with two joints', () => {
  const file = tmpFile('t.csv', csvText([['A', 'J1', ramp(10.0)]]) + 'A,J2,999,1.00,1.00\n');
  assert.strictEqual(errorCode(readTraces, file), 'TQ001');
});

test('CSV reader accepts CRLF line ends and blank lines', () => {
  const text = (HEADER + 'A,J1,0,1,1\n\nA,J1,10,2,2\n').replace(/\n/g, '\r\n');
  assert.strictEqual(readTraces(tmpFile('crlf.csv', text))[0].samples.length, 2);
});

test('TQ004: trace with a joint that has no window', () => {
  const traces = readTraces(tmpFile('t.csv', csvText([['A', 'J9', ramp(10.0)]])));
  assert.strictEqual(errorCode(checkJoints, traces, new Map([['J1', window()]])), 'TQ004');
});

test('TQ090: joints file errors', () => {
  const without = (key) => Object.fromEntries(Object.entries(GOOD_JOINT).filter(([k]) => k !== key));
  const cases = {
    'not json': '{nope',
    'not object': '[1, 2]',
    empty: '{}',
    'missing key': JSON.stringify({ J1: without('torque_max') }),
    'min above max': JSON.stringify({ J1: { ...GOOD_JOINT, torque_min: 11.0 } }),
    'bad band': JSON.stringify({ J1: { ...GOOD_JOINT, gradient_band: [0.5] } }),
    'band order': JSON.stringify({ J1: { ...GOOD_JOINT, gradient_band: [0.9, 0.5] } }),
    'text number': JSON.stringify({ J1: { ...GOOD_JOINT, angle_min: '15' } }),
    'joint not object': JSON.stringify({ J1: 5 }),
  };
  for (const [name, text] of Object.entries(cases)) {
    assert.strictEqual(errorCode(readJoints, tmpFile('j.json', text)), 'TQ090', name);
  }
  assert.strictEqual(errorCode(readJoints, path.join(SAMPLES, 'none.json')), 'TQ090');
});

test('joint defaults: drop 20, re-hit 5, early peak off', () => {
  const w = readJoints(tmpFile('j.json', JSON.stringify({ J1: GOOD_JOINT }))).get('J1');
  assert.deepStrictEqual([w.dropPct, w.rehitAngleDeg, w.earlyPeakMaxNm], [20, 5, null]);
  assert.deepStrictEqual(w.gradientBand, [0.5, 0.9]);
});

test('exit 2 and TQ090 on the bad joints sample', () => {
  for (const cmd of ['check', 'summary']) {
    const r = run([cmd, TRACES, '--joints', path.join(SAMPLES, 'bad_joints.json')]);
    assert.strictEqual(r.code, 2);
    assert.match(r.err, /^error TQ090: /);
  }
});

test('exit 2 and TQ004 when a joint is missing from the joints file', () => {
  const data = JSON.parse(require('node:fs').readFileSync(JOINTS, 'utf8'));
  delete data.J2;
  const r = run(['check', TRACES, '--joints', tmpFile('j.json', JSON.stringify(data))]);
  assert.strictEqual(r.code, 2);
  assert.match(r.err, /TQ004/);
  assert.strictEqual(r.out, '');
});

test('exit 2 on a missing traces file', () => {
  const r = run(['check', path.join(SAMPLES, 'none.csv'), '--joints', JOINTS]);
  assert.strictEqual(r.code, 2);
  assert.match(r.err, /error TQ001: cannot read .*\(No such file or directory\)/);
});

test('exit 2 on an empty traces file', () => {
  const r = run(['summary', tmpFile('e.csv', ''), '--joints', JOINTS]);
  assert.strictEqual(r.code, 2);
  assert.match(r.err, /TQ001/);
});

test('exit 2 on wrong options', () => {
  for (const argv of [[], ['bogus'], ['check', TRACES], ['check', '--joints', JOINTS],
    ['check', TRACES, '--joints', JOINTS, '--format', 'xml'], ['check', TRACES, '--joints'],
    ['check', TRACES, '--joints', JOINTS, '--nope'], ['summary', TRACES, '--joints', JOINTS, '--only-nok'],
    ['check', TRACES, 'extra', '--joints', JOINTS]]) {
    const r = run(argv);
    assert.strictEqual(r.code, 2, argv.join(' '));
    assert.match(r.err, /torquecheck: error: /);
  }
});

test('the plot command is not part of the port: exit 2', () => {
  const r = run(['plot', TRACES, '--joints', JOINTS, '--trace', 'T-0011', '--out', 'x.svg']);
  assert.strictEqual(r.code, 2);
  assert.match(r.err, /plot command is not part of this port/);
});

test('--option=value form works', () => {
  const r = run(['check', TRACES, `--joints=${JOINTS}`, '--format=csv', '--only-nok']);
  assert.strictEqual(r.code, 1);
  assert.strictEqual(r.out.split('\n').length, 8);
});
