'use strict';
const fs = require('node:fs');
const { InputError, reason } = require('./errors');
const { parseCsv } = require('./csv');

const TRACE_COLUMNS = ['trace_id', 'joint_id', 'time_ms', 'angle_deg', 'torque_nm'];
const REQUIRED_KEYS = ['threshold_nm', 'torque_min', 'torque_max', 'angle_min', 'angle_max',
  'gradient_min', 'gradient_max', 'gradient_band'];
const OPTIONAL_KEYS = ['early_peak_max_nm', 'drop_pct', 'rehit_angle_deg'];
const DECIMAL = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;

// Text in single quotes, like the repr of a Python string.
function quoted(text) {
  return text === undefined ? 'None' : "'" + text.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
}

function number(text, where) {
  const value = text !== undefined && DECIMAL.test(text.trim()) ? Number(text.trim()) : NaN;
  if (!Number.isFinite(value)) throw new InputError('TQ001', `bad number ${quoted(text)} at ${where}`);
  return value;
}

function readText(path, code) {
  try {
    return fs.readFileSync(path, 'utf8');
  } catch (err) {
    throw new InputError(code, `cannot read ${path} (${reason(err)})`);
  }
}

// Return a list of { traceId, jointId, samples } in file order.
// A sample is [time_ms, angle_deg, torque_nm].
function readTraces(path) {
  const rows = parseCsv(readText(path, 'TQ001'));
  const header = rows.length ? rows[0] : [];
  const missing = TRACE_COLUMNS.filter((c) => !header.includes(c));
  if (missing.length) throw new InputError('TQ001', 'missing column(s): ' + missing.join(', '));
  const col = Object.fromEntries(TRACE_COLUMNS.map((c) => [c, header.lastIndexOf(c)]));
  const traces = [];
  const seen = new Set();
  let current = null;
  let lineNo = 1;
  for (const row of rows.slice(1)) {
    if (row.length === 0) continue; // blank lines do not count
    lineNo += 1;
    const where = 'line ' + lineNo;
    const tid = row[col.trace_id];
    const jid = row[col.joint_id];
    if (current === null || tid !== current.traceId) {
      if (seen.has(tid)) {
        throw new InputError('TQ001', `rows of trace ${tid} are not together (${where})`);
      }
      seen.add(tid);
      current = { traceId: tid, jointId: jid, samples: [] };
      traces.push(current);
    } else if (jid !== current.jointId) {
      throw new InputError('TQ001', `trace ${tid} has rows of two joints (${where})`);
    }
    current.samples.push([number(row[col.time_ms], where), number(row[col.angle_deg], where),
      number(row[col.torque_nm], where)]);
  }
  return traces;
}

function isNumber(value) {
  return typeof value === 'number';
}

function toWindow(jointId, data) {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new InputError('TQ090', `joint ${jointId} is not an object`);
  }
  for (const key of REQUIRED_KEYS) {
    if (!(key in data)) throw new InputError('TQ090', `joint ${jointId}: missing key ${key}`);
  }
  const w = { earlyPeakMaxNm: null, dropPct: 20, rehitAngleDeg: 5 };
  const names = {
    threshold_nm: 'thresholdNm', torque_min: 'torqueMin', torque_max: 'torqueMax',
    angle_min: 'angleMin', angle_max: 'angleMax', gradient_min: 'gradientMin',
    gradient_max: 'gradientMax', early_peak_max_nm: 'earlyPeakMaxNm', drop_pct: 'dropPct',
    rehit_angle_deg: 'rehitAngleDeg',
  };
  for (const key of [...REQUIRED_KEYS, ...OPTIONAL_KEYS]) {
    if (!(key in data)) continue;
    const value = data[key];
    if (key === 'gradient_band') {
      if (!(Array.isArray(value) && value.length === 2 && value.every(isNumber))) {
        throw new InputError('TQ090', `joint ${jointId}: gradient_band must be two numbers`);
      }
      w.gradientBand = [value[0], value[1]];
    } else {
      if (!isNumber(value)) throw new InputError('TQ090', `joint ${jointId}: ${key} must be a number`);
      w[names[key]] = value;
    }
  }
  for (const [low, high] of [['torque_min', 'torque_max'], ['angle_min', 'angle_max'],
    ['gradient_min', 'gradient_max']]) {
    if (data[low] > data[high]) {
      throw new InputError('TQ090', `joint ${jointId}: ${low} is greater than ${high}`);
    }
  }
  if (w.gradientBand[0] > w.gradientBand[1]) {
    throw new InputError('TQ090', `joint ${jointId}: gradient_band low is greater than high`);
  }
  return w;
}

// Return a Map of joint id to window.
function readJoints(path) {
  let data;
  const text = readText(path, 'TQ090');
  try {
    data = JSON.parse(text);
  } catch (err) {
    throw new InputError('TQ090', `${path} is not valid JSON (${err.message})`);
  }
  if (data === null || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).length === 0) {
    throw new InputError('TQ090', 'joints file must be a JSON object with at least one joint');
  }
  return new Map(Object.entries(data).map(([id, body]) => [id, toWindow(id, body)]));
}

// Throw TQ004 when a trace names a joint that has no window.
function checkJoints(traces, windows) {
  for (const t of traces) {
    if (!windows.has(t.jointId)) {
      throw new InputError('TQ004', `trace ${t.traceId}: joint ${t.jointId} is not in the joints file`);
    }
  }
}

module.exports = { readTraces, readJoints, checkJoints };
