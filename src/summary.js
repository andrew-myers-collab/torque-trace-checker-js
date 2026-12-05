'use strict';
const { mean, stdev } = require('./num');

const MIN_N = 25;

// Return { cp, cpk, note }. Cp and Cpk are null when n < 25 or sd is 0.
function capability(m, sd, n, torqueMin, torqueMax) {
  if (n < MIN_N) return { cp: null, cpk: null, note: 'n < 25' };
  if (sd === null || sd === 0) return { cp: null, cpk: null, note: 'sd = 0' };
  return {
    cp: (torqueMax - torqueMin) / (6 * sd),
    cpk: Math.min(torqueMax - m, m - torqueMin) / (3 * sd),
    note: '',
  };
}

function meanSd(values) {
  return values.length ? [mean(values), stdev(values)] : [null, null];
}

// One row per joint, sorted by joint id.
function summarize(results, windows) {
  const byJoint = new Map();
  for (const r of results) {
    if (!byJoint.has(r.jointId)) byJoint.set(r.jointId, []);
    byJoint.get(r.jointId).push(r);
  }
  return [...byJoint.keys()].sort().map((joint) => {
    const group = byJoint.get(joint);
    const window = windows.get(joint);
    const torques = group.map((r) => r.finalTorque).filter((v) => v !== null);
    const angles = group.map((r) => r.finalAngle).filter((v) => v !== null);
    const [tMean, tSd] = meanSd(torques);
    const [aMean, aSd] = meanSd(angles);
    const cap = capability(tMean, tSd, torques.length, window.torqueMin, window.torqueMax);
    const ok = group.filter((r) => r.ok).length;
    const counts = {};
    for (const code of group.flatMap((r) => r.codes)) counts[code] = (counts[code] || 0) + 1;
    return {
      joint, n: group.length, ok, nok: group.length - ok, okPct: (100.0 * ok) / group.length,
      torqueMean: tMean, torqueSd: tSd,
      torqueMin: torques.length ? Math.min(...torques) : null,
      torqueMax: torques.length ? Math.max(...torques) : null,
      angleMean: aMean, angleSd: aSd, cp: cap.cp, cpk: cap.cpk, capabilityNote: cap.note,
      codes: Object.keys(counts).sort().map((k) => [k, counts[k]]),
    };
  });
}

module.exports = { summarize, capability, MIN_N };
