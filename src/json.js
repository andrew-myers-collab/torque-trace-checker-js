'use strict';

// A float. It prints with a decimal point, like Python (10.0, not 10).
class Flt {
  constructor(value) {
    this.value = value;
  }
}

function floatText(v) {
  if (Object.is(v, -0)) return '-0.0';
  const abs = Math.abs(v);
  if (abs !== 0 && (abs < 1e-4 || abs >= 1e16)) {
    const [mant, exp] = v.toExponential().split('e');
    const sign = exp[0] === '-' ? '-' : '+';
    return mant + 'e' + sign + exp.replace(/^[+-]/, '').padStart(2, '0');
  }
  const text = String(v);
  return Number.isInteger(v) ? text + '.0' : text;
}

function stringText(s) {
  const hex = (c) => c.charCodeAt(0).toString(16).padStart(4, '0');
  return JSON.stringify(s).replace(/[^ -~]/g, (c) => String.fromCharCode(92) + 'u' + hex(c));
}

// Serialize with sorted keys and 2-space indent. Output matches Python json.dumps.
function dump(value, level = 0) {
  const pad = '  '.repeat(level + 1);
  const end = '  '.repeat(level);
  if (value === null) return 'null';
  if (value instanceof Flt) return value.value === null ? 'null' : floatText(value.value);
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return stringText(value);
  if (Array.isArray(value)) {
    if (!value.length) return '[]';
    return '[\n' + value.map((v) => pad + dump(v, level + 1)).join(',\n') + '\n' + end + ']';
  }
  const keys = Object.keys(value).sort();
  if (!keys.length) return '{}';
  return '{\n' + keys.map((k) => pad + stringText(k) + ': ' + dump(value[k], level + 1)).join(',\n') + '\n' + end + '}';
}

module.exports = { Flt, dump };
