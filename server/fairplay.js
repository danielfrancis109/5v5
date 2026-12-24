// ===== Ascent Arena — fair play on the server: surrender votes, reports and honor =====
// The vote rules are in js/fairplay.js (shared with the browser). This file runs them in a room, and keeps
// what players send after a match:
//   - honor: a teammate's honor counts live on their account (accounts.ext(id, 'fairplay').honor) and show on profiles
//   - reports: a list in reports.json for an admin to read and mark (nothing happens to the player by itself)
// An admin is an account whose name is in ADMIN_NAMES. docs/FAIRPLAY.md has the rules and the API.
'use strict';
const crypto = require('crypto');
const FP = require('../js/fairplay.js');
const { Store } = require('./store');
const { AccountError } = require('./accounts');

const MATCH_TTL = 60 * 60e3;   // how long after a match its players can still honor and report
const KEEP_DONE = 5000;        // reviewed reports kept; open ones are always kept

// ---------- the surrender vote in a room ----------
// room.ff = [team 0 state, team 1 state] while a match runs; room.clock counts match seconds on the server.
const connected = q => !!(q.ws && q.ws.readyState === 1);
function voters(room, team) { return [...room.players.values()].filter(q => q.seat && q.seat.team === team && connected(q)).map(q => q.pid) }
// only one person playing (everyone else is AI): the vote opens sooner, as in a match against AI
function solo(room) { return [...room.players.values()].filter(q => q.seat).length <= 1 }
function nameOf(room, pid) { const q = room.players.get(pid); return q ? q.name : '' }
function view(room, team, r, pid) {
  const v = r.vote;
  return { t: 'ff', team, state: r.state, by: nameOf(room, v.by), yes: v.yes.length, no: v.no.length, need: v.need, voters: v.voters.length,
    endsIn: Math.max(0, Math.round((v.ends - room.clock) * 10) / 10), mine: v.yes.includes(pid) ? 'yes' : v.no.includes(pid) ? 'no' : v.voters.includes(pid) ? null : 'none' };
}
function tell(room, team, r) {
  for (const q of room.players.values()) {
    if (!q.ws) continue;
    if (q.seat && q.seat.team === team) room.send(q.ws, view(room, team, r, q.pid));
    else if (r.state === 'pass') room.send(q.ws, { t: 'ff', team, state: 'pass' });   // the other team and watchers hear only that it passed
  }
  if (r.state === 'pass' && room.SV && room.SV.over == null) { room.surrendered = team; room.SV.surrender(team); room.publish() }
}
function ready(room) { if (!room.ff) { room.ff = [FP.team(), FP.team()]; room.clock = room.clock || 0 } return room.ff }

// {t:'ff', yes: true|false}: yes with no vote open starts one
function surrenderMsg(room, p, m) {
  if (room.state !== 'match' || !room.SV || room.SV.over != null) return;
  if (!p.seat) return room.err(p.ws, 'Only players in the match can vote to surrender.');
  const team = p.seat.team, st = ready(room)[team], yes = m.yes !== false;
  if (!st.vote) {
    if (!yes) return;
    const why = FP.cantStart(st, room.SV.time(), room.clock, solo(room));
    if (why) return room.err(p.ws, why);
    return tell(room, team, FP.start(st, p.pid, voters(room, team), room.SV.time(), room.clock));
  }
  const r = FP.cast(st, p.pid, yes, room.clock);
  if (r) tell(room, team, r);
}
// every step: votes run out, and players who dropped out stop counting
function surrenderTick(room) {
  if (!room.ff || !room.SV || room.SV.over != null) return;
  for (const team of [0, 1]) {
    const st = room.ff[team]; if (!st.vote) continue;
    const r = FP.keep(st, voters(room, team), room.clock);
    if (r && (r.state !== 'open' || r.changed)) tell(room, team, r);
  }
}
// a player back in the match sees the open vote
function surrenderJoin(room, p) {
  if (!room.ff || !p.seat || !p.ws) return;
  const st = room.ff[p.seat.team];
  if (st.vote) room.send(p.ws, view(room, p.seat.team, { state: 'open', vote: st.vote }, p.pid));
}

// ---------- reports and honor ----------
class FairPlay {
  // accounts: an Accounts. o.file: reports.json (null keeps reports in memory). o.admins: account names, or ADMIN_NAMES.
  constructor(accounts, o) {
    o = o || {};
    this.accounts = accounts;
    this.now = o.now || accounts.now || Date.now;
    this.store = new Store(o.file || null, () => ({ v: 1, next: 1, reports: [] }));
    this.d = this.store.data;
    const names = o.admins != null ? o.admins : (process.env.ADMIN_NAMES || '');
    this.admins = new Set((Array.isArray(names) ? names : String(names).split(',')).map(s => String(s).trim().toLowerCase()).filter(Boolean));
    this.matches = new Map();   // match id -> who played, for MATCH_TTL
    accounts.addProfile((a, own) => {
      const h = (a.ext && a.ext.fairplay && a.ext.fairplay.honor) || {};
      const out = { honor: { total: h.total || 0 } };
      for (const [k] of FP.HONOR) out.honor[k] = h[k] || 0;
      if (own && this.isAdmin(a)) out.admin = true;
      return out;
    });
    // a deleted account's reports stay for review, with the name only
    accounts.on('deleted', a => {
      let n = 0;
      for (const r of this.d.reports) { if (r.by.id === a.id) { r.by.id = null; n++ } if (r.target.id === a.id) { r.target.id = null; n++ } }
      if (n) this.save();
    });
  }
  save() { this.store.changed() }
  flush() { return this.store.flush() }
  isAdmin(a) { return !!a && this.admins.has(String(a.name).toLowerCase()) }

  // ---------- after a match ----------
  // remember who played, and tell each player the match id their honor and reports go with
  matchOver(room) {
    const t = this.now();
    for (const [id, m] of this.matches) if (t - m.at > MATCH_TTL) this.matches.delete(id);
    const id = crypto.randomBytes(9).toString('base64url');
    const players = (room.seats || []).map(s => { const q = room.players.get(s.pid) || {}; return { pid: s.pid, name: q.name || 'Player', team: s.team, hero: s.key, accountId: q.accountId || null } });
    const rec = { id, at: t, room: room.code, mode: room.opts.mode, ranked: !!room.ranked, winner: room.SV ? room.SV.over : null,
      surrendered: room.surrendered != null ? room.surrendered : null, players, honored: new Set(), reported: new Set() };
    this.matches.set(id, rec);
    const list = players.map(q => ({ pid: q.pid, name: q.name, team: q.team, hero: q.hero, acct: !!q.accountId }));
    for (const q of room.players.values()) if (q.ws) room.send(q.ws, { t: 'fp', match: id, you: q.pid, players: list, ranked: rec.ranked });
    return rec;
  }
  // the match, the player sending and the player they mean, checked
  pick(account, matchId, pid) {
    const rec = typeof matchId === 'string' ? this.matches.get(matchId) : null;
    if (!rec || this.now() - rec.at > MATCH_TTL) throw new AccountError('no_match', 'That match ended too long ago to honor or report players.', 404);
    const me = rec.players.find(q => q.accountId === account.id);
    if (!me) throw new AccountError('not_in_match', 'Only players who were signed in during the match can honor or report.', 403);
    const them = rec.players.find(q => q.pid === pid);
    if (!them) throw new AccountError('no_player', 'That player was not in the match.', 404);
    if (them === me) throw new AccountError('self', 'You can’t honor or report yourself.');
    return { rec, me, them };
  }
  honor(account, matchId, pid, kind) {
    const { rec, me, them } = this.pick(account, matchId, pid);
    const k = FP.honorKind(kind); if (!k) throw new AccountError('bad_kind', 'Pick what to honor them for.');
    if (them.team !== me.team) throw new AccountError('not_teammate', 'You can honor your teammates.');
    if (!them.accountId || !this.accounts.get(them.accountId)) throw new AccountError('no_account', 'Only players with an account can be honored.');
    if (rec.honored.has(account.id)) throw new AccountError('already', 'You already honored a teammate this match.', 409);
    rec.honored.add(account.id);
    const f = this.accounts.ext(them.accountId, 'fairplay'), h = f.honor = f.honor || { total: 0 };
    h[k] = (h[k] || 0) + 1; h.total = (h.total || 0) + 1;
    this.accounts.save();
    return { name: them.name, kind: k };
  }
  report(account, matchId, pid, reasons, note) {
    const { rec, me, them } = this.pick(account, matchId, pid);
    const why = FP.reasons(reasons); if (!why) throw new AccountError('bad_reason', 'Pick at least one reason.');
    const key = account.id + '>' + pid;
    if (rec.reported.has(key)) throw new AccountError('already', 'You already reported this player for this match.', 409);
    const t = this.now(), mine = this.d.reports.filter(r => r.by.id === account.id && t - r.at < 864e5).length;
    if (mine >= FP.REPORTS_PER_DAY) throw new AccountError('slow_down', 'You have sent a lot of reports today. Try again tomorrow.', 429);
    rec.reported.add(key);
    const r = { id: this.d.next++, at: t, status: 'open', match: rec.id, room: rec.room, mode: rec.mode, ranked: rec.ranked, matchAt: rec.at,
      by: { id: account.id, name: account.name, team: me.team }, target: { id: them.accountId, name: them.name, team: them.team, hero: them.hero },
      reasons: why, note: FP.note(note) };
    this.d.reports.push(r);
    if (them.accountId && this.accounts.get(them.accountId)) { const f = this.accounts.ext(them.accountId, 'fairplay'); f.reported = (f.reported || 0) + 1; this.accounts.save() }
    this.trim(); this.save();
    return { id: r.id };
  }
  trim() {
    const done = this.d.reports.filter(r => r.status !== 'open');
    if (done.length <= KEEP_DONE) return;
    const drop = new Set(done.sort((a, b) => a.at - b.at).slice(0, done.length - KEEP_DONE));
    this.d.reports = this.d.reports.filter(r => !drop.has(r));
  }

  // ---------- for an admin ----------
  // newest first; each report also says how many open reports its player has in all
  list(status) {
    const open = new Map();
    const who = r => r.target.id || 'name:' + r.target.name.toLowerCase();
    for (const r of this.d.reports) if (r.status === 'open') open.set(who(r), (open.get(who(r)) || 0) + 1);
    const rs = this.d.reports.filter(r => !status || status === 'all' || r.status === status).slice().sort((a, b) => b.at - a.at);
    return rs.map(r => Object.assign({}, r, { openAgainst: open.get(who(r)) || 0, honor: this.honorOf(r.target.id) }));
  }
  honorOf(id) { const a = id && this.accounts.get(id), h = a && a.ext && a.ext.fairplay && a.ext.fairplay.honor; return a ? (h && h.total) || 0 : null }
  review(id, status, by, note) {
    const r = this.d.reports.find(x => x.id === id);
    if (!r) throw new AccountError('no_report', 'No such report.', 404);
    if (!['open', 'reviewed', 'dismissed'].includes(status)) throw new AccountError('bad_status', 'Mark a report open, reviewed or dismissed.');
    r.status = status; r.reviewedBy = by.name; r.reviewedAt = this.now();
    if (typeof note === 'string') r.adminNote = FP.note(note);
    this.save();
    return r;
  }

  // ---------- HTTP calls (added to server/api.js) ----------
  // ctx: {req, res, p, M, url, me, readBody, send}. Returns true when it answered.
  async route(ctx) {
    const { p, M, me, readBody, send } = ctx;
    if (p === '/api/fairplay/honor' && M === 'POST') { const a = me(), b = await readBody(); return send(200, this.honor(a, b.match, b.pid, b.kind)), true }
    if (p === '/api/fairplay/report' && M === 'POST') { const a = me(), b = await readBody(); return send(201, this.report(a, b.match, b.pid, b.reasons, b.note)), true }
    if (p === '/api/admin/reports' || p.startsWith('/api/admin/reports/')) {
      const a = me();
      if (!this.isAdmin(a)) throw new AccountError('not_admin', 'Only an admin can read reports.', 403);
      if (p === '/api/admin/reports' && M === 'GET') {
        const st = ctx.url.searchParams.get('status') || 'open';
        const list = this.list(st);
        return send(200, { status: st, open: this.d.reports.filter(r => r.status === 'open').length, reports: list.slice(0, 500) }), true;
      }
      const m = /^\/api\/admin\/reports\/(\d+)$/.exec(p);
      if (m && M === 'POST') { const b = await readBody(); return send(200, { report: this.review(+m[1], b.status, a, b.note) }), true }
    }
    return false;
  }
}

module.exports = { FairPlay, surrenderMsg, surrenderTick, surrenderJoin, MATCH_TTL };
