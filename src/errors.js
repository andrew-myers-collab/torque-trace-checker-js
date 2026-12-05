'use strict';

// An input problem that stops the run (exit code 2).
class InputError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

// Same wording as the original for the common file errors.
function reason(err) {
  const known = {
    ENOENT: 'No such file or directory',
    EISDIR: 'Is a directory',
    EACCES: 'Permission denied',
    EPERM: 'Permission denied',
  };
  return known[err.code] || err.message;
}

module.exports = { InputError, reason };
