// Persistence: a failed or impossible save must never throw, and the server must stay up
// when DATA_DIR cannot be written. Run with:  cd server && node test/store.test.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { Store, probeDir } = require('../store');
const { Accounts } = require('../accounts');

let failed = 0;
async function test(name, fn) {
  const t0 = Date.now();
  try { await fn(); console.log(`ok   ${name} (${Date.now() - t0} ms)`) }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e && e.stack || e}`) }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  await test('probeDir reports a writable folder and a folder that cannot be written', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aa-probe-'));
    assert.strictEqual(probeDir(dir).ok, true);
    const file = path.join(dir, 'not-a-dir');
    fs.writeFileSync(file, 'x');
    const bad = probeDir(path.join(file, 'data'));
    assert.strictEqual(bad.ok, false);
    fs.rmSync(dir, { recursive: true });
  });

  await test('flush never throws when the data path cannot be written, and retries later', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aa-store-'));
    const blocker = path.join(dir, 'blocked');
    fs.writeFileSync(blocker, 'nope');
    const file = path.join(blocker, 'accounts.json');   // parent is a file, so mkdir and write fail
    const S = new Store(file, () => ({ v: 1, n: 0 }));
    S.data.n = 1;
    assert.doesNotThrow(() => S.changed());
    assert.strictEqual(S.flush(), false);
    assert.ok(S.dirty);
    assert.ok(S.lastError);
    // the process is still here; a later flush still does not throw
    assert.doesNotThrow(() => S.flush());
    fs.rmSync(dir, { recursive: true });
  });

  await test('accounts keep working in memory when the file cannot be saved', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aa-accro-'));
    const blocker = path.join(dir, 'blocked');
    fs.writeFileSync(blocker, 'nope');
    const A = new Accounts({ file: path.join(blocker, 'accounts.json') });
    const { account, token } = await A.create('SafeSave', 'password ok');
    assert.strictEqual(A.byToken(token).id, account.id);
    assert.doesNotThrow(() => A.flush());
    assert.strictEqual(A.flush(), false);
    fs.rmSync(dir, { recursive: true });
  });

  await test('the server starts, logs DATA_DIR, and stays up when DATA_DIR is not writable', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aa-srv-'));
    const blocker = path.join(dir, 'blocked');
    fs.writeFileSync(blocker, 'nope');
    const dataDir = path.join(blocker, 'data');
    const p = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
      env: Object.assign({}, process.env, { PORT: '0', HOST: '127.0.0.1', DATA_DIR: dataDir, ACCOUNTS_MEMORY: '', TEST_CLOCK: '1' }),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let log = '';
    p.stdout.on('data', d => { log += d });
    p.stderr.on('data', d => { log += d });
    const t0 = Date.now();
    while (!/Ascent Arena server on/.test(log) && Date.now() - t0 < 15000) await sleep(50);
    assert.ok(/Ascent Arena server on/.test(log), 'server listened\n' + log);
    assert.ok(/DATA_DIR .* is not writable/.test(log), 'startup says the folder is not writable\n' + log);
    const port = +(log.match(/:(\d+)\s*$/m) || [])[1];
    assert.ok(port > 0);
    const health = await new Promise((res, rej) => require('http').get({ host: '127.0.0.1', port, path: '/health' }, r => { let b = ''; r.on('data', d => b += d); r.on('end', () => res({ status: r.statusCode, body: b })) }).on('error', rej));
    assert.strictEqual(health.status, 200);
    // a signup still answers: memory keeps the account even though the file cannot be written
    const signup = await new Promise((res, rej) => {
      const req = require('http').request({ host: '127.0.0.1', port, path: '/api/signup', method: 'POST', headers: { 'content-type': 'application/json' } }, r => {
        let b = ''; r.on('data', d => b += d); r.on('end', () => res({ status: r.statusCode, body: b }));
      });
      req.on('error', rej); req.end(JSON.stringify({ name: 'HoldOn', password: 'password ok' }));
    });
    assert.strictEqual(signup.status, 201, signup.body);
    await sleep(800);   // the batched save runs and fails without crashing
    assert.strictEqual(p.exitCode, null, 'server still running after a failed save\n' + log);
    p.kill('SIGTERM');
    await new Promise(r => p.on('exit', r));
    fs.rmSync(dir, { recursive: true });
  });

  await test('the server logs that a writable DATA_DIR can be written, and SIGTERM flushes', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aa-ok-'));
    const p = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
      env: Object.assign({}, process.env, { PORT: '0', HOST: '127.0.0.1', DATA_DIR: dir, ACCOUNTS_MEMORY: '', TEST_CLOCK: '1' }),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let log = '';
    p.stdout.on('data', d => { log += d });
    p.stderr.on('data', d => { log += d });
    const t0 = Date.now();
    while (!/Ascent Arena server on/.test(log) && Date.now() - t0 < 15000) await sleep(50);
    assert.ok(/DATA_DIR .* is writable/.test(log), log);
    const port = +(log.match(/:(\d+)\s*$/m) || [])[1];
    await new Promise((res, rej) => {
      const req = require('http').request({ host: '127.0.0.1', port, path: '/api/signup', method: 'POST', headers: { 'content-type': 'application/json' } }, r => {
        r.resume(); r.on('end', res);
      });
      req.on('error', rej); req.end(JSON.stringify({ name: 'DiskOk', password: 'password ok' }));
    });
    p.kill('SIGTERM');
    await new Promise(r => p.on('exit', r));
    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'accounts.json'), 'utf8'));
    assert.ok(saved.accounts && Object.values(saved.accounts).some(a => a.name === 'DiskOk'), 'SIGTERM flushed the new account');
    fs.rmSync(dir, { recursive: true });
  });

  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exit(failed ? 1 : 0);
})();
