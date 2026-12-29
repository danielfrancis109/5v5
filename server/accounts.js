// ===== Ascent Arena — player accounts =====
// A player signs up with a name and a password, and gets a session token. The token goes with every
// API call (header  Authorization: Bearer <token>) and once on each game connection ({t:'auth', token}).
//
// This module is the one place that knows how accounts are stored. Other features (ranked play, and
// later friends, parties, reports and honor) use the calls below and keep their own data on the account:
//   accounts.byToken(token)          -> account or null
//   accounts.get(id)                 -> account or null
//   accounts.byName(name)            -> account or null (any letter case)
//   accounts.update(id, fn)          -> runs fn(account), then saves; returns fn's result
//   accounts.ext(id, key)            -> the account's own object for one feature, e.g. ext(id, 'friends')
//   accounts.publicProfile(account)  -> what anyone may see about a player
//   accounts.ownProfile(account)     -> what the player sees about themselves
//   accounts.on('created'|'deleted', fn)
// See docs/ACCOUNTS.md for the HTTP API and the rules.
'use strict';
const crypto = require('crypto');
const { promisify } = require('util');
const { Store } = require('./store');

const scrypt = promisify(crypto.scrypt);
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };
const SESSION_DAYS = 30;
const MAX_SESSIONS = 10;              // per account; the oldest is signed out first
const NAME_RE = /^[A-Za-z0-9_]{3,16}$/;
const RESERVED = new Set(['admin', 'administrator', 'moderator', 'support', 'system', 'server', 'player', 'ascentarena', 'anonymous']);

class AccountError extends Error {
  constructor(code, message, status) { super(message); this.code = code; this.status = status || 400 }
}

const sha = s => crypto.createHash('sha256').update(s).digest('hex');
async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const h = await scrypt(pw, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64'), h.toString('base64')].join('$');
}
async function checkPassword(pw, stored) {
  const [kind, N, r, p, salt, hash] = String(stored).split('$');
  if (kind !== 'scrypt') return false;
  const want = Buffer.from(hash, 'base64');
  const got = await scrypt(pw, Buffer.from(salt, 'base64'), want.length, { N: +N, r: +r, p: +p });
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}
// a stored hash for names that do not exist, so a wrong name takes as long as a wrong password
let DUMMY = null;

function checkName(name) {
  if (typeof name !== 'string' || !NAME_RE.test(name)) throw new AccountError('bad_name', 'Names are 3 to 16 letters, numbers or _.');
  if (RESERVED.has(name.toLowerCase())) throw new AccountError('name_taken', 'That name is taken.', 409);
}
function checkPasswordRules(pw, name) {
  if (typeof pw !== 'string' || pw.length < 8) throw new AccountError('bad_password', 'Passwords need at least 8 characters.');
  if (pw.length > 128) throw new AccountError('bad_password', 'Passwords can be at most 128 characters.');
  if (name && pw.toLowerCase() === String(name).toLowerCase()) throw new AccountError('bad_password', 'Your password cannot be your name.');
}

class Accounts {
  // o.file: the JSON file to keep accounts in (null: memory only). o.now: a clock, for tests.
  constructor(o) {
    o = o || {};
    this.now = o.now || Date.now;
    this.store = new Store(o.file || null, () => ({ v: 1, accounts: {}, names: {}, sessions: {} }));
    this.d = this.store.data;
    this.listeners = { created: [], deleted: [] };
  }
  on(ev, fn) { (this.listeners[ev] || (this.listeners[ev] = [])).push(fn) }
  emit(ev, a) { for (const fn of this.listeners[ev] || []) { try { fn(a) } catch (e) { console.error('accounts', ev, e) } } }
  save() { this.store.changed() }
  flush() { return this.store.flush() }

  get(id) { return typeof id === 'string' && Object.prototype.hasOwnProperty.call(this.d.accounts, id) ? this.d.accounts[id] : null }
  byName(name) { const id = typeof name === 'string' ? this.d.names[name.toLowerCase()] : null; return id ? this.get(id) : null }
  count() { return Object.keys(this.d.accounts).length }
  all() { return Object.values(this.d.accounts) }

  async create(name, password) {
    checkName(name); checkPasswordRules(password, name);
    if (this.byName(name)) throw new AccountError('name_taken', 'That name is taken.', 409);
    const pass = await hashPassword(password);
    if (this.byName(name)) throw new AccountError('name_taken', 'That name is taken.', 409);   // taken while hashing
    let id; do id = 'p' + crypto.randomBytes(9).toString('base64url'); while (this.d.accounts[id]);
    const t = this.now();
    const a = { id, name, pass, created: t, seen: t, ext: {} };
    this.d.accounts[id] = a; this.d.names[name.toLowerCase()] = id;
    this.save(); this.emit('created', a);
    return { account: a, token: this.newSession(a) };
  }
  async signIn(name, password) {
    const a = this.byName(name);
    if (!DUMMY) DUMMY = await hashPassword('not-a-real-password');
    const ok = typeof password === 'string' && password.length <= 128 && await checkPassword(password, a ? a.pass : DUMMY);
    if (!a || !ok) throw new AccountError('bad_login', 'Wrong name or password.', 401);
    a.seen = this.now(); this.save();
    return { account: a, token: this.newSession(a) };
  }
  newSession(a) {
    const token = crypto.randomBytes(32).toString('base64url'), t = this.now();
    this.d.sessions[sha(token)] = { id: a.id, created: t, used: t };
    // keep at most MAX_SESSIONS per account
    const mine = Object.entries(this.d.sessions).filter(([, s]) => s.id === a.id).sort((x, y) => x[1].used - y[1].used);
    for (const [k] of mine.slice(0, Math.max(0, mine.length - MAX_SESSIONS))) delete this.d.sessions[k];
    this.save();
    return token;
  }
  // the account a token belongs to; sessions last SESSION_DAYS from their last use
  byToken(token) {
    if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
    const k = sha(token), s = this.d.sessions[k];
    if (!s) return null;
    const t = this.now();
    if (t - s.used > SESSION_DAYS * 864e5) { delete this.d.sessions[k]; this.save(); return null }
    const a = this.get(s.id); if (!a) { delete this.d.sessions[k]; this.save(); return null }
    if (t - s.used > 60000) { s.used = t; a.seen = t; this.save() }
    return a;
  }
  signOut(token) { if (typeof token === 'string') { delete this.d.sessions[sha(token)]; this.save() } }
  signOutAll(id, keepToken) {
    const keep = keepToken ? sha(keepToken) : null;
    for (const [k, s] of Object.entries(this.d.sessions)) if (s.id === id && k !== keep) delete this.d.sessions[k];
    this.save();
  }
  async changePassword(id, oldPw, newPw, keepToken) {
    const a = this.get(id); if (!a) throw new AccountError('no_account', 'No such account.', 404);
    if (typeof oldPw !== 'string' || !await checkPassword(oldPw, a.pass)) throw new AccountError('bad_login', 'Your current password is wrong.', 401);
    checkPasswordRules(newPw, a.name);
    a.pass = await hashPassword(newPw);
    this.signOutAll(id, keepToken);   // every other device has to sign in again
  }
  async remove(id, password) {
    const a = this.get(id); if (!a) throw new AccountError('no_account', 'No such account.', 404);
    if (typeof password !== 'string' || !await checkPassword(password, a.pass)) throw new AccountError('bad_login', 'Your password is wrong.', 401);
    this.signOutAll(id);
    delete this.d.names[a.name.toLowerCase()]; delete this.d.accounts[id];
    this.save(); this.emit('deleted', a);
  }
  update(id, fn) { const a = this.get(id); if (!a) return undefined; const r = fn(a); this.save(); return r }
  // one feature's own data on an account, created on first use
  ext(id, key) { const a = this.get(id); if (!a) return null; if (!a.ext) a.ext = {}; if (!a.ext[key] || typeof a.ext[key] !== 'object') { a.ext[key] = {}; this.save() } return a.ext[key] }

  // profile builders: features add their public part through addProfile(fn(account, own) -> object)
  addProfile(fn) { (this.profilers || (this.profilers = [])).push(fn) }
  publicProfile(a) { return this.profile(a, false) }
  ownProfile(a) { return this.profile(a, true) }
  profile(a, own) {
    const p = { id: a.id, name: a.name, created: a.created };
    if (own) p.seen = a.seen;
    for (const fn of this.profilers || []) Object.assign(p, fn(a, own));
    return p;
  }
}

module.exports = { Accounts, AccountError, NAME_RE, hashPassword, checkPassword };
