// ===== Ascent Arena — a small JSON file store =====
// Accounts and ranked data live in one JSON file. Writes are batched and atomic (write a temp file,
// then rename it over the old one), so a crash never leaves half a file. This is enough for one
// server process and a few thousand players; a database can replace it behind the same calls later.
'use strict';
const fs = require('fs');
const path = require('path');

class Store {
  // file: where to keep the data, or null to keep it in memory only (tests)
  constructor(file, empty) {
    this.file = file || null;
    this.data = null;
    this.timer = null;
    if (this.file) {
      try { this.data = JSON.parse(fs.readFileSync(this.file, 'utf8')) }
      catch (e) { if (e.code !== 'ENOENT') throw new Error('Could not read ' + this.file + ': ' + e.message) }
    }
    this.data = Object.assign(empty(), this.data || {});
  }
  // call after every change; the file is written within a second, or at once with flush()
  changed() {
    if (!this.file || this.timer) return;
    this.timer = setTimeout(() => this.flush(), 500);
    if (this.timer.unref) this.timer.unref();
  }
  flush() {
    clearTimeout(this.timer); this.timer = null;
    if (!this.file) return;
    fs.mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 });
    const tmp = this.file + '.' + process.pid + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }
}

module.exports = { Store };
