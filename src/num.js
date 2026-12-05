'use strict';
// Number helpers: fixed-digit rounding that matches Python, and an exact sum.

// Format a number with `digits` decimals. Exact ties round to even, like Python.
function fixed(value, digits) {
  const negative = value < 0 || Object.is(value, -0);
  const text = Math.abs(value).toFixed(100); // exact decimal expansion of the double
  const dot = text.indexOf('.');
  let int = text.slice(0, dot);
  let frac = text.slice(dot + 1);
  const rest = frac.slice(digits);
  let kept = int + frac.slice(0, digits);
  const first = rest.charCodeAt(0) - 48;
  const tie = first === 5 && /^50*$/.test(rest);
  const lastDigit = kept.charCodeAt(kept.length - 1) - 48;
  if (first > 5 || (first === 5 && !tie) || (tie && lastDigit % 2 === 1)) {
    kept = incrementDecimal(kept);
  }
  const intLen = kept.length - digits;
  int = kept.slice(0, intLen);
  frac = kept.slice(intLen);
  return (negative ? '-' : '') + int + (digits > 0 ? '.' + frac : '');
}

function incrementDecimal(digitsText) {
  const chars = digitsText.split('');
  let i = chars.length - 1;
  while (i >= 0) {
    if (chars[i] === '9') {
      chars[i] = '0';
      i -= 1;
    } else {
      chars[i] = String.fromCharCode(chars[i].charCodeAt(0) + 1);
      return chars.join('');
    }
  }
  return '1' + chars.join('');
}

// Round to `digits` decimals, or pass null through.
function round(value, digits) {
  return value === null ? null : Number(fixed(value, digits));
}

// Exact sum of doubles (Shewchuk), like Python math.fsum.
function fsum(values) {
  const partials = [];
  for (let x of values) {
    let i = 0;
    for (let y of partials) {
      if (Math.abs(x) < Math.abs(y)) [x, y] = [y, x];
      const hi = x + y;
      const lo = y - (hi - x);
      if (lo !== 0) partials[i++] = lo;
      x = hi;
    }
    partials.length = i;
    partials.push(x);
  }
  let total = 0;
  for (let i = partials.length - 1; i >= 0; i--) total += partials[i];
  return total;
}

function mean(values) {
  return fsum(values) / values.length;
}

// Sample standard deviation, or null when there are fewer than two values.
function stdev(values) {
  if (values.length < 2) return null;
  const m = mean(values);
  return Math.sqrt(fsum(values.map((v) => (v - m) * (v - m))) / (values.length - 1));
}

module.exports = { fixed, round, fsum, mean, stdev };
