// Tests for fair play: surrender votes, honor and reports. Run with:  cd server && TEST_SEED=1 node test/fairplay.test.js
// No ws package needed: game connections are stand-ins, and the HTTP API runs on a plain server.
'use strict';
process.env.TEST_CLOCK = '1';
process.env.RANKED_PICK_MS = process.env.RANKED_PICK_MS || '60000';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const vm = require('vm');
const FP = require('../../js/fairplay.js');
const { Accounts } = require('../accounts');
const { Ranked } = require('../ranked');
const { Matchmaker } = require('../matchmaker');
const { makeApi } = require('../api');
const { makeLobby } = require('../lobby');
const { FairPlay } = require('../fairplay');
const { catalog } = require('../room');

let failed = 0;
async function test(name, fn) {
  const t0 = Date.now();
  try { await fn(); console.log(`ok   ${name} (${Date.now() - t0} ms)`) }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e && e.stack || e}`) }
}
function sock() {
  const ws = { readyState: 1, sent: [], send(s) { this.sent.push(JSON.parse(s)) }, close() { this.readyState = 3 } };
  ws.last = t => [...ws.sent].reverse().find(m => m.t === t);
  ws.all = t => ws.sent.filter(m => m.t === t);
  return ws;
}

// ---------- the vote rules ----------
async function ruleTests() {
  await test('rules: when a vote opens and how many yes votes it needs', () => {
    assert.strictEqual(FP.need(5, 16 * 60), 5, 'unanimous before 20:00');
    assert.strictEqual(FP.need(5, 20 * 60), 4, '4 of 5 from 20:00');
    assert.strictEqual(FP.need(4, 25 * 60), 3); assert.strictEqual(FP.need(3, 25 * 60), 3); assert.strictEqual(FP.need(2, 25 * 60), 2); assert.strictEqual(FP.need(1, 25 * 60), 1);
    const st = FP.team();
    assert.ok(/from 15:00/.test(FP.cantStart(st, 14 * 60 + 59, 0, false)));
    assert.strictEqual(FP.cantStart(st, 15 * 60, 0, false), null);
    assert.ok(/from 5:00/.test(FP.cantStart(st, 4 * 60, 0, true)), 'alone against AI: from 5:00');
    assert.strictEqual(FP.cantStart(st, 5 * 60, 0, true), null);
  });
  await test('rules: votes pass, fail on a no, run out, and drop players who leave', () => {
    let st = FP.team();
    let r = FP.start(st, 'a', ['a', 'b', 'c'], 16 * 60, 0);
    assert.strictEqual(r.state, 'open'); assert.strictEqual(r.vote.need, 3);
    assert.ok(/already open/.test(FP.cantStart(st, 16 * 60, 1, false)));
    assert.strictEqual(FP.cast(st, 'a', true, 1), null, 'one vote each');
    assert.strictEqual(FP.cast(st, 'z', true, 1), null, 'only the team votes');
    assert.strictEqual(FP.cast(st, 'b', true, 2).state, 'open');
    assert.strictEqual(FP.cast(st, 'c', false, 3).state, 'fail', 'one no before 20:00 ends it');
    assert.strictEqual(st.vote, null); assert.strictEqual(st.cool, 3 + FP.COOLDOWN);
    assert.ok(/again in 180 seconds/.test(FP.cantStart(st, 17 * 60, 3, false)));
    assert.strictEqual(FP.cantStart(st, 17 * 60, 3 + FP.COOLDOWN, false), null);
    // after 20:00, 3 of 4
    st = FP.team(); r = FP.start(st, 'a', ['a', 'b', 'c', 'd'], 21 * 60, 0);
    FP.cast(st, 'd', false, 1); assert.strictEqual(FP.cast(st, 'b', true, 1).state, 'open');
    assert.strictEqual(FP.cast(st, 'c', true, 2).state, 'pass');
    // nobody else answers: no when the time runs out
    st = FP.team(); FP.start(st, 'a', ['a', 'b'], 21 * 60, 0);
    assert.strictEqual(FP.settle(st, FP.WINDOW - 1).state, 'open');
    assert.strictEqual(FP.settle(st, FP.WINDOW).state, 'fail');
    // a voter drops out: the vote counts the players still here
    st = FP.team(); FP.start(st, 'a', ['a', 'b', 'c'], 16 * 60, 0); FP.cast(st, 'b', true, 1);
    r = FP.keep(st, ['a', 'b'], 2); assert.strictEqual(r.state, 'pass'); assert.strictEqual(r.changed, true);
    // alone: a yes is enough
    st = FP.team(); assert.strictEqual(FP.start(st, 'a', ['a'], 6 * 60, 0).state, 'pass');
  });
  await test('rules: report reasons and notes are checked', () => {
    assert.deepStrictEqual(FP.reasons(['afk', 'feeding']), ['afk', 'feeding']);
    assert.strictEqual(FP.reasons([]), null); assert.strictEqual(FP.reasons(['afk', 'nope']), null); assert.strictEqual(FP.reasons('afk'), null);
    assert.strictEqual(FP.note('a\nb\u0000c'), 'a b c'); assert.strictEqual(FP.note('x'.repeat(500)).length, FP.NOTE_MAX); assert.strictEqual(FP.note(5), '');
    assert.strictEqual(FP.honorKind('gg'), 'gg'); assert.strictEqual(FP.honorKind('mvp'), null);
  });
}

// ---------- a room with players ----------
async function setup(names, o) {
  o = o || {};
  const A = new Accounts(), R = new Ranked(A), FPL = new FairPlay(A, { admins: o.admins || [] }), rooms = new Map();
  const M = new Matchmaker({ scale: 0.0001 });
  const L = makeLobby({ rooms, accounts: A, ranked: R, mm: M, fairplay: FPL });
  const ps = [];
  for (const n of names) {
    const ws = sock(); let account = null, token = null;
    if (n[0] !== '~') { ({ account, token } = await A.create(n, 'password ' + n)); L.onMessage(ws, { t: 'auth', token }) }
    ps.push({ name: n.replace('~', ''), account, token, ws });
  }
  return { A, R, FPL, rooms, M, L, ps };
}
// a friends-only room: teams is [team of each player], the first player hosts
function casual(S, teams, size) {
  const { L, ps } = S, C = catalog();
  L.onMessage(ps[0].ws, { t: 'create', name: ps[0].name, pub: false });
  const room = ps[0].ws.room;
  L.onMessage(ps[0].ws, { t: 'opts', opts: size === 1 ? { mode: 'duel' } : { mode: 'custom', size } });
  ps.slice(0, teams.length).forEach((p, i) => { if (i) L.onMessage(p.ws, { t: 'join', code: room.code, name: p.name }); L.onMessage(p.ws, { t: 'pick', team: teams[i], hero: C.heroes[i] }) });
  L.onMessage(ps[0].ws, { t: 'start' });
  throughPick(L, ps[0].ws, room);
  assert.strictEqual(room.state, 'match', 'the match started: ' + JSON.stringify(ps[0].ws.last('err')));
  return room;
}
// the hero pick and the loading screen come before every match: tests step past them
function throughPick(L, ws, room) { for (let i = 0; i < 3 && (room.state === 'lobby' || room.state === 'select' || room.state === 'loading'); i++) L.onMessage(ws, { t: 'tick' }) }
const setT = (room, s) => vm.runInContext('G.T=' + s, room.ctx);
const errOf = ws => (ws.last('err') || {}).m || '';

async function roomTests() {
  await test('surrender online: too early, a vote, a pass ends the match for the other team', async () => {
    const S = await setup(['Ann', 'Bob', 'Cat']);
    const room = casual(S, [0, 0, 1], 2), [a, b, c] = S.ps;
    setT(room, 10 * 60);
    S.L.onMessage(a.ws, { t: 'ff' });
    assert.ok(/from 15:00/.test(errOf(a.ws)), 'too early: ' + errOf(a.ws));
    setT(room, 16 * 60);
    S.L.onMessage(c.ws, { t: 'ff', yes: false }); assert.strictEqual(c.ws.last('ff'), undefined, 'a no with no vote open does nothing');
    S.L.onMessage(a.ws, { t: 'ff' });
    let v = b.ws.last('ff'); assert.strictEqual(v.state, 'open'); assert.strictEqual(v.by, 'Ann'); assert.strictEqual(v.yes, 1); assert.strictEqual(v.need, 2); assert.strictEqual(v.mine, null);
    assert.strictEqual(a.ws.last('ff').mine, 'yes');
    assert.strictEqual(c.ws.last('ff'), undefined, 'the other team does not see the vote');
    room.step();
    S.L.onMessage(b.ws, { t: 'ff', yes: true });
    assert.strictEqual(b.ws.last('ff').state, 'pass');
    assert.strictEqual(c.ws.last('ff').state, 'pass'); assert.strictEqual(c.ws.last('ff').team, 0);
    assert.strictEqual(room.SV.over, 1, 'the other team wins');
    const evs = a.ws.all('s').flatMap(m => m.e); assert.ok(evs.some(e => e.e === 'end' && e.t === 1)); assert.ok(evs.some(e => e.e === 'ff' && e.t === 0));
    // everyone hears who played, for honor and reports
    const fp = c.ws.last('fp'); assert.ok(fp && fp.match); assert.strictEqual(fp.players.length, 3); assert.strictEqual(fp.you, room.players.get(c.ws.pid).pid);
    assert.strictEqual(S.FPL.matches.get(fp.match).surrendered, 0);
    S.L.onMessage(a.ws, { t: 'ff' }); assert.strictEqual(a.ws.all('ff').length, 2, 'no votes after the match');
    room.close();
  });

  await test('surrender online: a no fails it, the cooldown, the time running out, AI and dropped players', async () => {
    const S = await setup(['Dee', 'Eve', '~Guest', 'Fay', 'Gus']);
    const room = casual(S, [0, 0, 0, 1, 0], 4), [d, e, g, , h] = S.ps;
    setT(room, 16 * 60);
    S.L.onMessage(d.ws, { t: 'ff' }); assert.strictEqual(d.ws.last('ff').need, 4, 'all four players on the team, guests too');
    S.L.onMessage(e.ws, { t: 'ff', yes: false });
    assert.strictEqual(d.ws.last('ff').state, 'fail'); assert.strictEqual(room.SV.over, null);
    S.L.onMessage(d.ws, { t: 'ff' }); assert.ok(/again in 180 seconds/.test(errOf(d.ws)));
    room.clock += FP.COOLDOWN;
    // from 20:00, 70%: 3 of 4. A vote nobody finishes runs out after 60 seconds of match
    setT(room, 21 * 60);
    S.L.onMessage(e.ws, { t: 'ff' }); assert.strictEqual(e.ws.last('ff').need, 3);
    S.L.onMessage(g.ws, { t: 'ff', yes: true }); assert.strictEqual(g.ws.last('ff').yes, 2);
    for (let i = 0; i < FP.WINDOW * 20 + 2; i++) room.step();
    assert.strictEqual(e.ws.last('ff').state, 'fail', 'ran out'); assert.strictEqual(room.SV.over, null);
    room.clock += FP.COOLDOWN;
    // a player drops out: their hero plays on as AI and they stop counting
    S.L.onMessage(d.ws, { t: 'ff' }); assert.strictEqual(d.ws.last('ff').need, 3);
    S.L.onMessage(e.ws, { t: 'ff', yes: true });
    S.L.onClose(h.ws); h.ws.readyState = 3;
    room.step();
    assert.strictEqual(d.ws.last('ff').voters, 3); assert.strictEqual(d.ws.last('ff').need, 3);
    // Gus's hero is AI now: Dee, Eve and the guest are the three who vote, and all three have to say yes
    assert.strictEqual(d.ws.last('ff').state, 'open', 'the guest has not voted yet');
    S.L.onMessage(g.ws, { t: 'ff', yes: true });
    assert.strictEqual(d.ws.last('ff').state, 'pass'); assert.strictEqual(room.SV.over, 1);
    room.close();
  });

  await test('surrender alone against AI online: from 5:00, no vote needed', async () => {
    const S = await setup(['Solo']);
    const room = casual(S, [1], 5), [p] = S.ps;
    setT(room, 4 * 60); S.L.onMessage(p.ws, { t: 'ff' }); assert.ok(/from 5:00/.test(errOf(p.ws)));
    setT(room, 5 * 60); S.L.onMessage(p.ws, { t: 'ff' });
    assert.strictEqual(p.ws.last('ff').state, 'pass'); assert.strictEqual(room.SV.over, 0);
    room.close();
  });

  await test('surrender in ranked counts as a loss for the team that gave up', async () => {
    const S = await setup(['Rk0', 'Rk1']);
    for (const p of S.ps) S.L.onMessage(p.ws, { t: 'rq', on: true });
    S.M.now = (t => () => t)(Date.now() + 200e3);
    S.L.tick();
    const room = [...S.rooms.values()][0]; assert.ok(room && room.ranked);
    const C = catalog(); S.ps.forEach((p, i) => S.L.onMessage(p.ws, { t: 'pick', hero: C.heroes[i] }));
    throughPick(S.L, S.ps[0].ws, room); assert.strictEqual(room.state, 'match');
    setT(room, 15 * 60);
    const quitter = S.ps[0], team = room.players.get(quitter.ws.pid).seat.team;
    S.L.onMessage(quitter.ws, { t: 'ff' });
    assert.strictEqual(room.SV.over, 1 - team);
    assert.strictEqual(quitter.ws.last('ranked').change.win, false); assert.strictEqual(S.ps[1].ws.last('ranked').change.win, true);
    room.close();
  });
}

// ---------- honor, reports and the admin list over HTTP ----------
async function apiTests() {
  await test('honor and reports: who can send what, profiles, the admin list', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aa-fp-'));
    const S = await setup(['Hana', 'Ivo', '~Guest', 'Joe', 'Boss'], { admins: ['boss'] });
    const room = casual(S, [0, 0, 0, 1], 3), [ha, ivo, , jo, boss] = S.ps;
    S.FPL.store.file = path.join(dir, 'reports.json');
    S.L.onMessage(boss.ws, { t: 'join', code: room.code });   // watches: not in the match
    vm.runInContext('UI.endFor(1)', room.ctx); room.publish();
    const fp = ha.ws.last('fp'), pid = n => fp.players.find(p => p.name === n).pid;
    assert.ok(fp.players.find(p => p.name === 'Guest').acct === false);
    const api = makeApi({ accounts: S.A, ranked: S.R, routes: [ctx => S.FPL.route(ctx)] });
    const srv = http.createServer((req, res) => { if (!api(req, res)) { res.writeHead(404); res.end() } });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const base = 'http://127.0.0.1:' + srv.address().port;
    const call = async (method, p, body, token) => {
      const r = await fetch(base + p, { method, headers: Object.assign({ 'content-type': 'application/json' }, token ? { authorization: 'Bearer ' + token } : {}), body: body == null ? undefined : JSON.stringify(body) });
      const t = await r.text(); return { status: r.status, body: t ? JSON.parse(t) : null };
    };
    try {
      let r = await call('POST', '/api/fairplay/honor', { match: fp.match, pid: pid('Ivo'), kind: 'team' });
      assert.strictEqual(r.status, 401, 'signed in only');
      r = await call('POST', '/api/fairplay/honor', { match: 'nope', pid: pid('Ivo'), kind: 'team' }, ha.token); assert.strictEqual(r.body.error, 'no_match');
      r = await call('POST', '/api/fairplay/honor', { match: fp.match, pid: pid('Joe'), kind: 'team' }, ha.token); assert.strictEqual(r.body.error, 'not_teammate');
      r = await call('POST', '/api/fairplay/honor', { match: fp.match, pid: pid('Guest'), kind: 'team' }, ha.token); assert.strictEqual(r.body.error, 'no_account');
      r = await call('POST', '/api/fairplay/honor', { match: fp.match, pid: pid('Hana'), kind: 'team' }, ha.token); assert.strictEqual(r.body.error, 'self');
      r = await call('POST', '/api/fairplay/honor', { match: fp.match, pid: pid('Ivo'), kind: 'mvp' }, ha.token); assert.strictEqual(r.body.error, 'bad_kind');
      r = await call('POST', '/api/fairplay/honor', { match: fp.match, pid: pid('Ivo'), kind: 'calls' }, ha.token); assert.strictEqual(r.status, 200);
      r = await call('POST', '/api/fairplay/honor', { match: fp.match, pid: pid('Ivo'), kind: 'gg' }, ha.token); assert.strictEqual(r.status, 409, 'one honor per match');
      r = await call('POST', '/api/fairplay/honor', { match: fp.match, pid: pid('Hana'), kind: 'gg' }, boss.token); assert.strictEqual(r.body.error, 'not_in_match');
      r = await call('GET', '/api/players/ivo'); assert.deepStrictEqual(r.body.profile.honor, { total: 1, team: 0, calls: 1, gg: 0 });
      r = await call('GET', '/api/me', null, ivo.token); assert.strictEqual(r.body.profile.honor.total, 1); assert.strictEqual(r.body.profile.admin, undefined);
      // reports: anyone in the match, guests too
      r = await call('POST', '/api/fairplay/report', { match: fp.match, pid: pid('Joe'), reasons: [] }, ha.token); assert.strictEqual(r.body.error, 'bad_reason');
      r = await call('POST', '/api/fairplay/report', { match: fp.match, pid: pid('Joe'), reasons: ['name', 'griefing'], note: 'Rude name\nall match' }, ha.token); assert.strictEqual(r.status, 201);
      r = await call('POST', '/api/fairplay/report', { match: fp.match, pid: pid('Joe'), reasons: ['afk'] }, ha.token); assert.strictEqual(r.status, 409, 'one report per player per match');
      r = await call('POST', '/api/fairplay/report', { match: fp.match, pid: pid('Guest'), reasons: ['afk'] }, ivo.token); assert.strictEqual(r.status, 201);
      r = await call('POST', '/api/fairplay/report', { match: fp.match, pid: pid('Joe'), reasons: ['feeding'] }, ivo.token); assert.strictEqual(r.status, 201);
      r = await call('GET', '/api/players/joe'); assert.strictEqual(JSON.stringify(r.body.profile).includes('report'), false, 'reports never show on a profile');
      // the admin list
      r = await call('GET', '/api/admin/reports', null, ha.token); assert.strictEqual(r.status, 403);
      r = await call('GET', '/api/me', null, boss.token); assert.strictEqual(r.body.profile.admin, true);
      r = await call('GET', '/api/admin/reports', null, boss.token); assert.strictEqual(r.status, 200);
      assert.strictEqual(r.body.open, 3); assert.strictEqual(r.body.reports.length, 3);
      const joRep = r.body.reports.find(x => x.target.name === 'Joe' && x.by.name === 'Hana');
      assert.deepStrictEqual(joRep.reasons, ['name', 'griefing']); assert.strictEqual(joRep.note, 'Rude name all match'); assert.strictEqual(joRep.openAgainst, 2);
      assert.strictEqual(r.body.reports.find(x => x.target.name === 'Guest').target.id, null);
      r = await call('POST', '/api/admin/reports/' + joRep.id, { status: 'reviewed', note: 'Asked them to change it' }, boss.token);
      assert.strictEqual(r.body.report.status, 'reviewed'); assert.strictEqual(r.body.report.reviewedBy, 'Boss');
      r = await call('POST', '/api/admin/reports/' + joRep.id, { status: 'banned' }, boss.token); assert.strictEqual(r.status, 400);
      r = await call('GET', '/api/admin/reports?status=open', null, boss.token); assert.strictEqual(r.body.reports.length, 2);
      r = await call('GET', '/api/admin/reports?status=all', null, boss.token); assert.strictEqual(r.body.reports.length, 3);
      // a deleted account's reports stay, with the name only; the file is written and read back
      await S.A.remove(jo.account.id, 'password Joe');
      assert.ok(S.FPL.d.reports.filter(x => x.target.name === 'Joe').every(x => x.target.id === null));
      S.FPL.flush();
      const again = new FairPlay(new Accounts(), { file: path.join(dir, 'reports.json'), admins: [] });
      assert.strictEqual(again.d.reports.length, 3); assert.strictEqual(again.d.next, 4);
      // too old: an hour after the match
      S.FPL.matches.get(fp.match).at -= 61 * 60e3;
      r = await call('POST', '/api/fairplay/report', { match: fp.match, pid: pid('Guest'), reasons: ['afk'] }, ha.token); assert.strictEqual(r.body.error, 'no_match');
    } finally { srv.close(); room.close(); fs.rmSync(dir, { recursive: true, force: true }) }
  });

  await test('reports: at most 20 a day from one account', async () => {
    const S = await setup(['Lim', 'Tgt']);
    for (let i = 0; i < FP.REPORTS_PER_DAY + 1; i++) {
      const room = { code: 'R' + i, opts: { mode: 'duel' }, ranked: null, SV: { over: 0 }, seats: [{ pid: 'a', team: 0, key: 'x' }, { pid: 'b', team: 1, key: 'y' }],
        players: new Map([['a', { name: 'Lim', accountId: S.ps[0].account.id }], ['b', { name: 'Tgt', accountId: S.ps[1].account.id }]]), send() {} };
      const rec = S.FPL.matchOver(room);
      if (i < FP.REPORTS_PER_DAY) S.FPL.report(S.ps[0].account, rec.id, 'b', ['afk'], '');
      else assert.throws(() => S.FPL.report(S.ps[0].account, rec.id, 'b', ['afk'], ''), e => e.code === 'slow_down');
    }
  });
}

(async () => {
  await ruleTests(); await roomTests(); await apiTests();
  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exit(failed ? 1 : 0);
})();
