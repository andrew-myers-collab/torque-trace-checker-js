'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { main } = require('../src/cli');

const ROOT = path.join(__dirname, '..');
const SAMPLES = path.join(ROOT, 'samples');
const GOLDEN = path.join(ROOT, 'golden');

// Run the CLI in process. Returns { code, out, err }.
function run(argv) {
  let out = '';
  let err = '';
  const code = main(argv, { out: (t) => { out += t; }, err: (t) => { err += t; } });
  return { code, out, err };
}

// Read a text file and make line ends LF.
function readText(file) {
  return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
}

function tmpFile(name, text) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ttc-'));
  const file = path.join(dir, name);
  fs.writeFileSync(file, text);
  return file;
}

function window(changes = {}) {
  return {
    thresholdNm: 2.0, torqueMin: 9.5, torqueMax: 10.5, angleMin: 15.0, angleMax: 40.0,
    gradientMin: 0.2, gradientMax: 0.6, gradientBand: [0.5, 0.9],
    earlyPeakMaxNm: null, dropPct: 20, rehitAngleDeg: 5, ...changes,
  };
}

// Turn [angle, torque] pairs into [time, angle, torque] samples.
function timed(points) {
  return points.map(([a, t], i) => [10 * i, a, t]);
}

function rundown(prev = 0.3) {
  return Array.from({ length: 31 }, (_, i) => [24 * i, prev]); // 0 to 720 deg
}

// Rundown, then a linear rise from 720 deg that stops at `final` Nm.
function ramp(final, k = 0.4, prev = 0.3, step = 2.0) {
  const pts = rundown(prev);
  let j = 1;
  while (prev + k * step * j < final) {
    pts.push([720 + step * j, prev + k * step * j]);
    j += 1;
  }
  pts.push([720 + (final - prev) / k, final]);
  return pts;
}

function trace(points, traceId = 'T-X', jointId = 'J1') {
  return { traceId, jointId, samples: timed(points) };
}

function csvText(traces) {
  const lines = ['trace_id,joint_id,time_ms,angle_deg,torque_nm'];
  for (const [tid, jid, pts] of traces) {
    pts.forEach(([a, t], i) => lines.push(`${tid},${jid},${10 * i},${a.toFixed(2)},${t.toFixed(2)}`));
  }
  return lines.join('\n') + '\n';
}

const GOOD_JOINT = {
  threshold_nm: 2.0, torque_min: 9.5, torque_max: 10.5, angle_min: 15.0, angle_max: 40.0,
  gradient_min: 0.2, gradient_max: 0.6, gradient_band: [0.5, 0.9],
};

module.exports = {
  ROOT, SAMPLES, GOLDEN, run, readText, tmpFile, window, timed, ramp, rundown, trace, csvText, GOOD_JOINT,
};
