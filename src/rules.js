'use strict';
const curve = require('./curve');
const { fixed } = require('./num');

const MIN_SAMPLES = 10;

// Message text per code. Causes are possibilities, never a diagnosis.
const TEXT = {
  TQ002: 'fewer than 10 samples',
  TQ003: 'time is not increasing',
  TQ010: 'threshold never reached (no snug)',
  TQ011: 'low torque',
  TQ012: 'high torque',
  TQ013: 'low angle',
  TQ014: 'high angle',
  TQ020: 'low gradient',
  TQ021: 'high gradient',
  TQ022: 'gradient not computable (fewer than 3 samples in the band)',
  TQ030: 'torque before snug; possible cross-thread or prevailing torque',
  TQ031: 'torque drop; possible thread strip or slip',
  TQ040: 're-hit of a tight joint',
  TQ041: 'reverse rotation',
};
const WARNINGS = new Set(['TQ003', 'TQ022', 'TQ041']);

function finding(code, detail = '') {
  const severity = WARNINGS.has(code) ? 'warning' : 'error';
  return { code, severity, message: TEXT[code] + (detail ? ` (${detail})` : '') };
}

function makeResult(trace, finalTorque, finalAngle, gradient, findings) {
  const codes = findings.map((f) => f.code).sort();
  const ok = !findings.some((f) => f.severity === 'error');
  return {
    traceId: trace.traceId, jointId: trace.jointId, finalTorque, finalAngle, gradient,
    findings, ok, codes,
  };
}

// Check one trace against one window. Each code fires at most once.
function evaluate(trace, window) {
  const samples = trace.samples;
  const found = [];
  if (samples.length < MIN_SAMPLES) {
    found.push(finding('TQ002', `${samples.length} samples`));
    const final = samples.length ? samples[curve.peakIndex(samples)][2] : null;
    return makeResult(trace, final, null, null, found);
  }
  if (!curve.timeIncreasing(samples)) found.push(finding('TQ003'));
  const feat = curve.features(samples, window);
  if (feat.reverse) found.push(finding('TQ041'));
  if (feat.snug === null) {
    found.push(finding('TQ010', `peak ${fixed(feat.finalTorque, 2)} Nm, threshold ${fixed(window.thresholdNm, 2)} Nm`));
    return makeResult(trace, feat.finalTorque, null, null, found);
  }
  const tf = feat.finalTorque;
  const af = feat.finalAngle;
  const grad = feat.gradient;
  if (tf < window.torqueMin) found.push(finding('TQ011', `${fixed(tf, 2)} < ${fixed(window.torqueMin, 2)} Nm`));
  if (tf > window.torqueMax) found.push(finding('TQ012', `${fixed(tf, 2)} > ${fixed(window.torqueMax, 2)} Nm`));
  if (af < window.rehitAngleDeg && tf >= window.torqueMin) {
    found.push(finding('TQ040', `angle ${fixed(af, 1)} < ${fixed(window.rehitAngleDeg, 1)} deg`));
  } else if (af < window.angleMin) {
    found.push(finding('TQ013', `${fixed(af, 1)} < ${fixed(window.angleMin, 1)} deg`));
  }
  if (af > window.angleMax) found.push(finding('TQ014', `${fixed(af, 1)} > ${fixed(window.angleMax, 1)} deg`));
  if (grad === null) {
    found.push(finding('TQ022'));
  } else {
    if (grad < window.gradientMin) {
      found.push(finding('TQ020', `${fixed(grad, 3)} < ${fixed(window.gradientMin, 3)} Nm/deg`));
    }
    if (grad > window.gradientMax) {
      found.push(finding('TQ021', `${fixed(grad, 3)} > ${fixed(window.gradientMax, 3)} Nm/deg`));
    }
  }
  const limit = window.earlyPeakMaxNm;
  if (limit !== null && feat.earlyPeak !== null && feat.earlyPeak > limit) {
    found.push(finding('TQ030', `${fixed(feat.earlyPeak, 2)} > ${fixed(limit, 2)} Nm`));
  }
  if (feat.drop) found.push(finding('TQ031'));
  return makeResult(trace, tf, af, grad, found);
}

function evaluateAll(traces, windows) {
  return traces.map((t) => evaluate(t, windows.get(t.jointId)));
}

module.exports = { evaluate, evaluateAll, TEXT, MIN_SAMPLES };
