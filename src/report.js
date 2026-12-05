'use strict';
const { fixed, round } = require('./num');
const { Flt, dump } = require('./json');
const { csvLine } = require('./csv');

// Fixed-digit text, or '' for a missing value.
const num = (value, digits) => (value === null ? '' : fixed(value, digits));
const flt = (value, digits) => new Flt(round(value, digits));
const verdict = (r) => (r.ok ? 'OK' : 'NOK');

function checkText(results) {
  return results.map((r) => [
    r.traceId, r.jointId, verdict(r),
    r.finalTorque !== null ? num(r.finalTorque, 2) + ' Nm' : '- Nm',
    r.finalAngle !== null ? num(r.finalAngle, 1) + ' deg' : '- deg',
    r.gradient !== null ? num(r.gradient, 3) + ' Nm/deg' : '- Nm/deg',
    r.codes.join(',') || '-',
  ].join('  ') + '\n').join('');
}

function checkJson(results) {
  const rows = results.map((r) => ({
    trace_id: r.traceId, joint_id: r.jointId, result: verdict(r),
    final_torque: flt(r.finalTorque, 2), final_angle: flt(r.finalAngle, 1),
    gradient: flt(r.gradient, 3), codes: r.codes,
    messages: [...r.findings].sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))
      .map((f) => f.code + ': ' + f.message),
  }));
  const ok = results.filter((r) => r.ok).length;
  return dump({ traces: rows, counts: { ok, nok: results.length - ok } }) + '\n';
}

function checkCsv(results) {
  let out = csvLine(['trace_id', 'joint_id', 'result', 'final_torque', 'final_angle', 'gradient', 'codes']);
  for (const r of results) {
    out += csvLine([r.traceId, r.jointId, verdict(r), num(r.finalTorque, 2), num(r.finalAngle, 1),
      num(r.gradient, 3), r.codes.join(';')]);
  }
  return out;
}

const SUMMARY_COLUMNS = ['joint', 'n', 'ok', 'nok', 'ok_%', 'torque_mean', 'torque_sd', 'torque_min',
  'torque_max', 'angle_mean', 'angle_sd', 'cp', 'cpk'];

function summaryCells(r) {
  return [r.joint, String(r.n), String(r.ok), String(r.nok), fixed(r.okPct, 1),
    num(r.torqueMean, 2), num(r.torqueSd, 3), num(r.torqueMin, 2), num(r.torqueMax, 2),
    num(r.angleMean, 1), num(r.angleSd, 2), num(r.cp, 2), num(r.cpk, 2)];
}

function summaryText(rows) {
  const table = [SUMMARY_COLUMNS, ...rows.map(summaryCells)];
  const widths = SUMMARY_COLUMNS.map((_, i) => Math.max(...table.map((line) => line[i].length)));
  let out = table.map((line) => line.map((c, i) => c.padStart(widths[i])).join('  ')).join('\n') + '\n';
  for (const r of rows) {
    out += `${r.joint} codes: ${r.codes.map(([k, v]) => `${k}=${v}`).join(' ') || 'none'}\n`;
    if (r.capabilityNote) out += `${r.joint} cp, cpk: blank (${r.capabilityNote})\n`;
  }
  return out;
}

function summaryJson(rows) {
  const joints = rows.map((r) => ({
    angle_mean: flt(r.angleMean, 2), angle_sd: flt(r.angleSd, 3), capability_note: r.capabilityNote,
    codes: Object.fromEntries(r.codes), cp: flt(r.cp, 3), cpk: flt(r.cpk, 3), joint: r.joint,
    n: r.n, nok: r.nok, ok: r.ok, ok_pct: flt(r.okPct, 1),
    torque_max: flt(r.torqueMax, 2), torque_mean: flt(r.torqueMean, 3),
    torque_min: flt(r.torqueMin, 2), torque_sd: flt(r.torqueSd, 4),
  }));
  return dump({ joints }) + '\n';
}

function summaryCsv(rows) {
  let out = csvLine([...SUMMARY_COLUMNS, 'codes']);
  for (const r of rows) {
    out += csvLine([...summaryCells(r), r.codes.map(([k, v]) => `${k}:${v}`).join(';')]);
  }
  return out;
}

module.exports = {
  checkText, checkJson, checkCsv, summaryText, summaryJson, summaryCsv, SUMMARY_COLUMNS,
};
