'use strict';

// Parse CSV text into rows of strings. Handles quotes and CRLF or LF line ends.
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let pending = false; // true when the current row has content
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
      pending = true;
    } else if (c === ',') {
      row.push(field);
      field = '';
      pending = true;
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i += 1;
      if (pending) row.push(field);
      rows.push(row);
      row = [];
      field = '';
      pending = false;
    } else {
      field += c;
      pending = true;
    }
  }
  if (pending) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

// Write one CSV field. Quote it only when it needs quotes.
function csvField(value) {
  return /[",\r\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
}

function csvLine(values) {
  return values.map(csvField).join(',') + '\n';
}

module.exports = { parseCsv, csvLine };
