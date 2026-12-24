// ===== Ascent Arena — a small JSON file store =====
// Accounts and ranked data live in one JSON file. Writes are batched and atomic (write a temp file,
// then rename it over the old one), so a crash never leaves half a file. This is enough for one
// server process and a few thousand players; a database can replace it behind the same calls later.
// A failed write never throws: the server keeps serving, logs the problem, and tries again.
'use strict';
const fs = require('fs');
const path = require('path');

const RETRY_MS = 5000;
const LOG_EVERY_MS = 30000;

// Can we create the folder and write a file in it? Used at startup and before the first save.
function probeDir(dir) {
  if (!dir) return { ok: false, error: 'no data directory' };
  const probe = path.join(dir, '.write-probe-' + process.pid);
  try {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    fs.writeFileSync(probe, 'ok', { mode: 0o600 });
    fs.unlinkSync(probe);
    return { ok: true, dir };
  } catch (e) {
    try { fs.unlinkSync(probe) } catch (x) {}
    return { ok: false, dir, error: e.code || e.message };
  }
}

class Store {
  // file: where to keep the data, or null to keep it in memory only (tests)
  constructor(file, empty) {
    this.file = file || null;
    this.data = null;
    this.timer = null;
    this.retry = null;
    this.dirty = false;
    this.readFailed = false;
    this.lastError = null;
    this.lastLog = 0;
    this.failCount = 0;
    if (this.file) {
      try { this.data = JSON.parse(fs.readFileSync(this.file, 'utf8')) }
      catch (e) {
        if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') {
          this.readFailed = true;
          this.note('Could not read ' + this.file + ': ' + e.message + '. Keeping data in memory and not overwriting the file.');
        }
      }
    }
    this.data = Object.assign(empty(), this.data || {});
  }
  note(msg) {
    const t = Date.now();
    if (this.lastLog && t - this.lastLog < LOG_EVERY_MS) return;
    this.lastLog = t;
    console.error(msg);
  }
  // call after every change; the file is written within a second, or at once with flush()
  changed() {
    this.dirty = true;
    if (!this.file || this.timer) return;
    this.timer = setTimeout(() => { this.timer = null; this.flush() }, 500);
    if (this.timer.unref) this.timer.unref();
  }
  scheduleRetry() {
    if (!this.file || this.retry) return;
    this.retry = setTimeout(() => { this.retry = null; this.flush() }, RETRY_MS);
    if (this.retry.unref) this.retry.unref();
  }
  flush() {
    clearTimeout(this.timer); this.timer = null;
    if (!this.file) { this.dirty = false; return true }
    if (this.readFailed) {
      this.note('Could not save ' + this.file + ': the existing file could not be read, so it is left unchanged.');
      this.scheduleRetry();
      return false;
    }
    const tmp = this.file + '.' + process.pid + '.tmp';
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 });
      fs.writeFileSync(tmp, JSON.stringify(this.data), { mode: 0o600 });
      fs.renameSync(tmp, this.file);
      this.dirty = false;
      this.lastError = null;
      this.failCount = 0;
      clearTimeout(this.retry); this.retry = null;
      return true;
    } catch (e) {
      this.lastError = e;
      this.failCount++;
      this.dirty = true;
      try { fs.unlinkSync(tmp) } catch (x) {}
      this.note('Could not save ' + this.file + ': ' + (e.code || e.message) + '. The server keeps running and will retry.');
      this.scheduleRetry();
      return false;
    }
  }
}

module.exports = { Store, probeDir };
