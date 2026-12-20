// Tests for player accounts, ranked play and the ranked queue. Run with:  cd server && TEST_SEED=1 node test/accounts.test.js
// None of this needs the ws package: the game connections are stand-ins, and the HTTP API runs on a plain server.
'use strict';
process.env.TEST_CLOCK = '1';
process.env.RANKED_PICK_MS = process.env.RANKED_PICK_MS || '60000';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const vm = require('vm');
const { Accounts, AccountError } = require('../accounts');
const { Ranked, rankOf, seasonAt, PLACEMENTS } = require('../ranked');
const { Matchmaker, split } = require('../matchmaker');
const { makeApi } = require('../api');
const { makeLobby } = require('../lobby');

let failed = 0;
async function test(name, fn) {
  const t0 = Date.now();
  try { await fn(); console.log(`ok   ${name} (${Date.now() - t0} ms)`) }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e && e.stack || e}`) }
}
const rejects = async (p, code) => { try { await p } catch (e) { assert.ok(e instanceof AccountError, 'an AccountError: ' + e); assert.strictEqual(e.code, code); return e } assert.fail('expected ' + code) };
const clock = (t) => { const c = () => c.t; c.t = t || Date.UTC(2027, 0, 10); return c };

// a stand-in for a game connection
function sock() {
  const ws = { readyState: 1, sent: [], send(s) { this.sent.push(JSON.parse(s)) }, close() { this.readyState = 3 } };
  ws.last = t => [...ws.sent].reverse().find(m => m.t === t);
  ws.all = t => ws.sent.filter(m => m.t === t);
  return ws;
}

async function accountsTests() {
  await test('accounts: sign up, sign in, tokens, names', async () => {
    const A = new Accounts();
    const { account, token } = await A.create('Daniel_1', 'correct horse');
    assert.ok(/^p[\w-]{12}$/.test(account.id));
    assert.strictEqual(A.byToken(token), account);
    assert.ok(!JSON.stringify(A.store.data).includes(token), 'tokens are stored only as hashes');
    assert.ok(!JSON.stringify(A.store.data).includes('correct horse'), 'passwords are never stored');
    assert.ok(account.pass.startsWith('scrypt$'));
    await rejects(A.create('daniel_1', 'another pass'), 'name_taken');
    await rejects(A.create('ab', 'longenough'), 'bad_name');
    await rejects(A.create('bad name', 'longenough'), 'bad_name');
    await rejects(A.create('<script>', 'longenough'), 'bad_name');
    await rejects(A.create('admin', 'longenough'), 'name_taken');
    await rejects(A.create('Fine', 'short'), 'bad_password');
    await rejects(A.create('SameAsName', 'sameasname'), 'bad_password');
    await rejects(A.signIn('Daniel_1', 'wrong password'), 'bad_login');
    await rejects(A.signIn('nobody_here', 'correct horse'), 'bad_login');
    const s2 = await A.signIn('DANIEL_1', 'correct horse');
    assert.strictEqual(s2.account, account, 'names match in any letter case');
    assert.notStrictEqual(s2.token, token);
    assert.strictEqual(A.byToken('x'.repeat(43)), null);
    A.signOut(token); assert.strictEqual(A.byToken(token), null); assert.strictEqual(A.byToken(s2.token), account);
    assert.strictEqual(A.byName('daniel_1'), account);
    const pub = A.publicProfile(account);
    assert.deepStrictEqual(Object.keys(pub).sort(), ['created', 'id', 'name']);
  });

  await test('accounts: sessions run out, password change signs other devices out, delete', async () => {
    const c = clock(), A = new Accounts({ now: c });
    const { account, token } = await A.create('Runner', 'password one');
    const other = (await A.signIn('Runner', 'password one')).token;
    c.t += 29 * 864e5; assert.ok(A.byToken(token), 'still signed in after 29 days');
    c.t += 29 * 864e5; assert.ok(A.byToken(token), 'using a token keeps it alive');
    assert.strictEqual(A.byToken(other), null, 'an unused token runs out after 30 days');
    const third = (await A.signIn('Runner', 'password one')).token;
    await rejects(A.changePassword(account.id, 'wrong', 'password two'), 'bad_login');
    await A.changePassword(account.id, 'password one', 'password two', token);
    assert.ok(A.byToken(token), 'the device that changed it stays signed in');
    assert.strictEqual(A.byToken(third), null, 'other devices are signed out');
    await rejects(A.signIn('Runner', 'password one'), 'bad_login');
    await A.signIn('Runner', 'password two');
    // at most 10 sessions per account
    for (let i = 0; i < 12; i++) { c.t += 1000; await A.signIn('Runner', 'password two') }
    assert.ok(Object.values(A.d.sessions).filter(s => s.id === account.id).length <= 10);
    let deleted = null; A.on('deleted', a => { deleted = a.id });
    await rejects(A.remove(account.id, 'wrong'), 'bad_login');
    await A.remove(account.id, 'password two');
    assert.strictEqual(A.get(account.id), null); assert.strictEqual(A.byName('Runner'), null); assert.strictEqual(deleted, account.id);
    assert.strictEqual(Object.values(A.d.sessions).filter(s => s.id === account.id).length, 0);
  });

  await test('accounts: saved to a file and read back, with feature data on the account', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aa-acc-')), file = path.join(dir, 'sub', 'accounts.json');
    const A = new Accounts({ file });
    const { account, token } = await A.create('Saver', 'keep me safe');
    const fr = A.ext(account.id, 'friends'); fr.list = ['pX'];
    A.update(account.id, a => { a.ext.honor = { n: 3 } });
    A.flush();
    assert.strictEqual((fs.statSync(file).mode & 0o777).toString(8), '600', 'only the server can read the file');
    const B = new Accounts({ file });
    assert.strictEqual(B.byToken(token).id, account.id);
    assert.deepStrictEqual(B.ext(account.id, 'friends'), { list: ['pX'] });
    assert.deepStrictEqual(B.get(account.id).ext.honor, { n: 3 });
    assert.strictEqual(B.ext('nobody', 'x'), null);
    fs.rmSync(dir, { recursive: true });
  });
}

async function rankedTests() {
  await test('ranked: rank tiers and divisions', () => {
    assert.strictEqual(rankOf(1000, 0).label, 'Unranked');
    assert.strictEqual(rankOf(1000, 4).placements, 4);
    assert.strictEqual(rankOf(1000, 5).label, 'Silver III');
    assert.strictEqual(rankOf(950, 9).label, 'Silver IV');
    assert.strictEqual(rankOf(1099, 9).label, 'Silver I');
    assert.strictEqual(rankOf(1100, 9).label, 'Gold IV');
    assert.strictEqual(rankOf(799, 9).label, 'Iron I');
    assert.strictEqual(rankOf(100, 9).label, 'Iron IV');
    assert.strictEqual(rankOf(1549, 9).label, 'Diamond I');
    assert.strictEqual(rankOf(1600, 9).label, 'Master'); assert.strictEqual(rankOf(1600, 9).lp, 50);
  });

  await test('ranked: a win and a loss move ratings, upsets move them more, placements', async () => {
    const c = clock(), A = new Accounts({ now: c }), R = new Ranked(A, { now: c });
    const ids = []; for (let i = 0; i < 4; i++) ids.push((await A.create('Rk' + i, 'password ' + i)).account.id);
    const ch = R.record([[ids[0], ids[1]], [ids[2], ids[3]]], 0, { mode: 'custom' });
    assert.strictEqual(ch.length, 4);
    const by = Object.fromEntries(ch.map(x => [x.id, x]));
    assert.ok(by[ids[0]].delta > 0 && by[ids[2]].delta < 0);
    assert.strictEqual(by[ids[0]].delta, -by[ids[2]].delta, 'even teams: the winners gain what the losers lose');
    assert.strictEqual(by[ids[0]].rank.label, 'Unranked');
    // upset: a low team beats a high one
    A.get(ids[2]).ext.ranked.rating = 1400; A.get(ids[3]).ext.ranked.rating = 1400;
    const up = R.record([[ids[0], ids[1]], [ids[2], ids[3]]], 0);
    const norm = by[ids[0]].delta, upset = up.find(x => x.id === ids[0]).delta;
    assert.ok(upset > norm, `an upset win gains more (${upset} > ${norm})`);
    for (let i = 0; i < 3; i++) R.record([[ids[0]], [ids[1]]], 0);
    const p = A.ownProfile(A.get(ids[0])).ranked;
    assert.strictEqual(p.games, PLACEMENTS); assert.notStrictEqual(p.rank.label, 'Unranked');
    assert.strictEqual(p.wins, 5); assert.strictEqual(p.recent.length, 5);
    assert.strictEqual(p.recent[0].win, true);
    assert.strictEqual(A.publicProfile(A.get(ids[0])).ranked.rating, undefined, 'the exact rating is private');
    const lb = R.leaderboard();
    assert.strictEqual(lb.length, 2, 'both players who finished placements'); assert.strictEqual(lb[0].name, 'Rk0'); assert.strictEqual(lb[0].place, 1);
    assert.throws(() => R.record([[ids[0]]], 0));
    assert.throws(() => R.record([[ids[0]], [ids[1]]], 2));
  });

  await test('ranked: seasons roll over and keep last season\'s rank', async () => {
    const c = clock(Date.UTC(2027, 0, 10)), A = new Accounts({ now: c });
    const R = new Ranked(A, { now: c, season: { start: Date.UTC(2026, 11, 1), len: 91 * 864e5 } });
    assert.strictEqual(R.season().id, 1); assert.strictEqual(R.season().name, 'Season 1');
    assert.strictEqual(seasonAt(Date.UTC(2026, 0, 1), { start: Date.UTC(2026, 11, 1), len: 864e5 }).id, 1, 'before the first season it is season 1');
    const a = (await A.create('Seasoned', 'password x')).account, b = (await A.create('Other', 'password y')).account;
    for (let i = 0; i < 6; i++) R.record([[a.id], [b.id]], 0);
    const before = R.rating(a.id); assert.ok(before > 1000);
    c.t += 91 * 864e5;
    assert.strictEqual(R.season().id, 2);
    const p = A.ownProfile(a).ranked;
    assert.strictEqual(p.season, 2); assert.strictEqual(p.games, 0); assert.strictEqual(p.rank.label, 'Unranked');
    assert.strictEqual(p.past[0].season, 1); assert.strictEqual(p.past[0].wins, 6); assert.strictEqual(p.past[0].rank, rankOf(before, 6).label);
    assert.strictEqual(R.rating(a.id), Math.round(1000 + (before - 1000) / 2), 'rating moves halfway back to 1000');
    assert.strictEqual(R.leaderboard().length, 0);
  });
}

async function matchmakerTests() {
  await test('matchmaker: ten close players make a fair 5v5 at once', () => {
    const c = clock(), M = new Matchmaker({ now: c });
    const rs = [1000, 1010, 1020, 1030, 1040, 1050, 1060, 1070, 1080, 1090, 1700];
    rs.forEach((r, i) => M.add('p' + i, r, { i }));
    const g = M.tick();
    assert.strictEqual(g.length, 1); assert.strictEqual(g[0].teams[0].length, 5); assert.strictEqual(g[0].teams[1].length, 5);
    const sum = t => t.reduce((s, e) => s + e.rating, 0);
    assert.ok(Math.abs(sum(g[0].teams[0]) - sum(g[0].teams[1])) <= 10, 'teams are balanced');
    assert.ok(!g[0].teams.flat().some(e => e.rating === 1700), 'the far-off player is not pulled in');
    assert.strictEqual(M.size, 1);
  });
  await test('matchmaker: smaller matches after waiting, wider rating gap over time', () => {
    const c = clock(), M = new Matchmaker({ now: c });
    M.add('a', 1000); M.add('b', 1050);
    assert.strictEqual(M.tick().length, 0, 'two players wait for more at first');
    c.t += 104e3; assert.strictEqual(M.tick().length, 0);
    c.t += 31e3; const g = M.tick();
    assert.strictEqual(g.length, 1); assert.strictEqual(g[0].teams[0].length, 1, 'a 1v1 after 135 s');
    M.add('c', 1000); M.add('d', 1500);
    c.t += 200e3; assert.strictEqual(M.tick().length, 0, 'a 500-point gap is still too far after 200 s');
    c.t += 300e3; assert.strictEqual(M.tick().length, 1, 'but not after 500 s');
    // six players after 75 s make a 3v3
    const N = new Matchmaker({ now: c }); for (let i = 0; i < 7; i++) N.add('q' + i, 1000 + i * 5);
    c.t += 76e3; const g3 = N.tick();
    assert.strictEqual(g3.length, 1); assert.strictEqual(g3[0].teams[0].length, 3, 'seven waiting: 3v3, one keeps waiting');
    assert.strictEqual(N.size, 1);
  });
  await test('matchmaker: the team split is the fairest one', () => {
    const t = split([1500, 1000, 1400, 1100].map((rating, i) => ({ id: i, rating })));
    const sums = t.map(x => x.reduce((s, e) => s + e.rating, 0));
    assert.strictEqual(sums[0], sums[1]);
  });
}

async function apiTests() {
  await test('HTTP API: sign up, sign in, profile, leaderboard, limits', async () => {
    const A = new Accounts(), R = new Ranked(A);
    const api = makeApi({ accounts: A, ranked: R, trustProxy: true });
    const srv = http.createServer((req, res) => { if (!api(req, res)) { res.writeHead(404); res.end('game') } });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const base = 'http://127.0.0.1:' + srv.address().port;
    let ip = 1;
    const call = async (method, p, body, token, h) => {
      const r = await fetch(base + p, { method, headers: Object.assign({ 'content-type': 'application/json', 'x-forwarded-for': '10.0.0.' + ip }, token ? { authorization: 'Bearer ' + token } : {}, h || {}), body: body == null ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
      const text = await r.text(); return { status: r.status, body: text ? JSON.parse(text) : null, headers: r.headers };
    };
    try {
      let r = await call('POST', '/api/signup', { name: 'Apiuser', password: 'api password' });
      assert.strictEqual(r.status, 201); const token = r.body.token;
      assert.strictEqual(r.body.profile.name, 'Apiuser'); assert.strictEqual(r.body.profile.ranked.rank.label, 'Unranked');
      assert.strictEqual(r.headers.get('access-control-allow-origin'), '*');
      r = await call('POST', '/api/signup', { name: 'apiuser', password: 'api password' }); assert.strictEqual(r.status, 409); assert.strictEqual(r.body.error, 'name_taken');
      r = await call('POST', '/api/signup', '{nope'); assert.strictEqual(r.status, 400); assert.strictEqual(r.body.error, 'bad_json');
      r = await call('GET', '/api/me', null, token); assert.strictEqual(r.status, 200); assert.strictEqual(r.body.profile.ranked.rating, 1000);
      r = await call('GET', '/api/me'); assert.strictEqual(r.status, 401); assert.strictEqual(r.body.error, 'signed_out');
      r = await call('POST', '/api/signin', { name: 'APIUSER', password: 'api password' }); assert.strictEqual(r.status, 200); const t2 = r.body.token;
      r = await call('POST', '/api/signin', { name: 'Apiuser', password: 'nope nope' }); assert.strictEqual(r.status, 401); assert.strictEqual(r.body.message, 'Wrong name or password.');
      r = await call('GET', '/api/players/apiuser'); assert.strictEqual(r.status, 200); assert.strictEqual(r.body.profile.name, 'Apiuser'); assert.strictEqual(r.body.profile.ranked.rating, undefined);
      r = await call('GET', '/api/players/nobody'); assert.strictEqual(r.status, 404);
      r = await call('GET', '/api/ranked/season'); assert.strictEqual(r.status, 200); assert.strictEqual(r.body.placements, 5); assert.strictEqual(r.body.tiers.length, 7);
      r = await call('GET', '/api/ranked/leaderboard'); assert.strictEqual(r.status, 200); assert.deepStrictEqual(r.body.players, []);
      r = await call('OPTIONS', '/api/me'); assert.strictEqual(r.status, 204);
      r = await call('GET', '/api/nothing'); assert.strictEqual(r.status, 404);
      r = await call('POST', '/api/me/password', { current: 'api password', password: 'new api password' }, token); assert.strictEqual(r.status, 204);
      r = await call('GET', '/api/me', null, t2); assert.strictEqual(r.status, 401, 'the other session was signed out');
      r = await call('POST', '/api/signout', null, token); assert.strictEqual(r.status, 204);
      r = await call('GET', '/api/me', null, token); assert.strictEqual(r.status, 401);
      // too many wrong passwords for one name, even from many addresses
      // (two tries on this name already: one wrong password and the password change)
      for (let i = 0; i < 8; i++) { ip = 50 + i; r = await call('POST', '/api/signin', { name: 'Apiuser', password: 'guess ' + i }); assert.strictEqual(r.status, 401) }
      ip = 99; r = await call('POST', '/api/signin', { name: 'Apiuser', password: 'new api password' }); assert.strictEqual(r.status, 429);
      // too many new accounts from one address
      ip = 7; for (let i = 0; i < 5; i++) { r = await call('POST', '/api/signup', { name: 'Many' + i, password: 'password ' + i }); assert.strictEqual(r.status, 201) }
      r = await call('POST', '/api/signup', { name: 'Many9', password: 'password 9' }); assert.strictEqual(r.status, 429);
      // the delete needs the password
      ip = 8; r = await call('POST', '/api/signin', { name: 'Many0', password: 'password 0' }); const t3 = r.body.token;
      r = await call('DELETE', '/api/me', { password: 'wrong one' }, t3); assert.strictEqual(r.status, 401);
      r = await call('DELETE', '/api/me', { password: 'password 0' }, t3); assert.strictEqual(r.status, 204);
      assert.strictEqual(A.byName('Many0'), null);
      // anything else is not the API
      const g = await fetch(base + '/index.html'); assert.strictEqual(await g.text(), 'game');
    } finally { srv.close() }
  });
}

async function queueTests() {
  const setup = async (n, o) => {
    const A = new Accounts(), R = new Ranked(A), rooms = new Map();
    const c = clock(Date.now());
    const M = new Matchmaker(Object.assign({ scale: 0.0001, now: c }, o || {}));
    const L = makeLobby({ rooms, accounts: A, ranked: R, mm: M });
    const ps = [];
    for (let i = 0; i < n; i++) { const { account, token } = await A.create('Queue' + i, 'password ' + i); const ws = sock(); L.onMessage(ws, { t: 'auth', token }); ps.push({ account, token, ws }) }
    return { A, R, rooms, M, L, ps, c };
  };
  await test('ranked queue: sign in on the connection, queue, find a match with fixed teams', async () => {
    const { A, rooms, M, L, ps, c } = await setup(2);
    assert.strictEqual(ps[0].ws.last('auth').ok, true); assert.strictEqual(ps[0].ws.last('auth').profile.name, 'Queue0');
    const anon = sock(); L.onMessage(anon, { t: 'rq', on: true }); assert.strictEqual(anon.last('rq').state, 'off'); assert.ok(/Sign in/.test(anon.last('rq').m));
    const bad = sock(); L.onMessage(bad, { t: 'auth', token: 'x'.repeat(43) }); assert.strictEqual(bad.last('auth').ok, false);
    for (const p of ps) { L.onMessage(p.ws, { t: 'rq', on: true }); assert.strictEqual(p.ws.last('rq').state, 'queued') }
    assert.strictEqual(M.size, 2);
    L.tick(); assert.strictEqual(rooms.size, 0, 'nobody has waited yet');
    c.t += 20;  // 200 s at this scale: a 1v1 is fine now
    L.tick();
    assert.strictEqual(rooms.size, 1); assert.strictEqual(M.size, 0);
    const room = [...rooms.values()][0];
    assert.ok(room.ranked); assert.strictEqual(room.opts.mode, 'duel'); assert.strictEqual(room.pub, false);
    for (const p of ps) { assert.strictEqual(p.ws.last('rq').state, 'found'); assert.strictEqual(p.ws.room, room) }
    const info = ps[0].ws.last('room');
    assert.strictEqual(info.ranked, true); assert.strictEqual(info.players.length, 2);
    assert.deepStrictEqual(info.players.map(p => p.team).sort(), [0, 1]);
    assert.ok(info.players.every(p => p.rank === 'Unranked' && p.acct));
    assert.deepStrictEqual(info.players.map(p => p.name).sort(), ['Queue0', 'Queue1'], 'account names are used');
    // teams, names and options cannot be changed, and strangers cannot get in
    const me = info.players.find(p => p.name === 'Queue0');
    L.onMessage(ps[0].ws, { t: 'pick', team: me.team ^ 1, name: 'Sneaky' });
    assert.strictEqual(room.players.get(me.pid).team, me.team); assert.strictEqual(room.players.get(me.pid).name, 'Queue0');
    L.onMessage(ps[0].ws, { t: 'opts', opts: { mode: 'classic' } }); assert.strictEqual(room.opts.mode, 'duel');
    const stranger = sock(); L.onMessage(stranger, { t: 'join', code: room.code }); assert.ok(/only for the players/.test(stranger.last('err').m));
    const [x] = await Promise.all([A.create('Strange', 'password s')]); L.onMessage(stranger, { t: 'auth', token: x.token }); L.onMessage(stranger, { t: 'join', code: room.code });
    assert.strictEqual(room.players.size, 2);
    room.close();
  });

  await test('ranked queue: leaving the lobby calls the match off, the other player keeps their place', async () => {
    const { rooms, M, L, ps, c, R } = await setup(2);
    for (const p of ps) L.onMessage(p.ws, { t: 'rq', on: true });
    const since = M.q.get(ps[1].account.id).since;
    c.t += 20; L.tick();
    const room = [...rooms.values()][0];
    L.onMessage(ps[0].ws, { t: 'leave' });
    assert.strictEqual(room.state, 'closed');
    assert.strictEqual(ps[1].ws.last('ranked').state, 'cancelled'); assert.strictEqual(ps[1].ws.last('ranked').you, false);
    assert.strictEqual(ps[1].ws.last('rq').state, 'queued', 'the other player is queued again');
    assert.strictEqual(M.q.get(ps[1].account.id).since, since, 'keeping their place');
    assert.ok(!M.has(ps[0].account.id));
    L.onMessage(ps[0].ws, { t: 'rq', on: true });
    assert.strictEqual(ps[0].ws.last('rq').state, 'off'); assert.ok(/opens again in 5 min/.test(ps[0].ws.last('rq').m), 'the player who left waits 5 minutes');
    assert.strictEqual(R.rating(ps[0].account.id), 1000, 'no rating loss during placements');
    // a closed connection leaves the queue
    L.onClose(ps[1].ws); assert.strictEqual(M.size, 0);
    L.sweep(); assert.strictEqual(rooms.size, 0);
  });

  await test('ranked match: no-shows call it off; a played match records the result and closes the room', async () => {
    const { rooms, L, ps, c, A } = await setup(4, { });
    for (const p of ps) L.onMessage(p.ws, { t: 'rq', on: true });
    c.t += 12;   // 120 s: a 2v2
    L.tick();
    const room = [...rooms.values()][0];
    assert.strictEqual(room.opts.mode, 'custom'); assert.strictEqual(room.opts.size, 2); assert.strictEqual(room.teamSize(), 2);
    // everyone is here: the hero pick comes forward to 5 s. Heroes picked in the lobby carry over.
    const C = require('../room').catalog();
    assert.ok(room.startAt - Date.now() <= 5000, 'the pick starts 5 s after everyone arrived');
    ps.forEach((p, i) => L.onMessage(p.ws, { t: 'pick', hero: C.heroes[i] }));
    // the countdown runs out (tests step it by hand): the hero pick, with fixed teams
    L.onMessage(ps[0].ws, { t: 'tick' });
    assert.strictEqual(room.state, 'select');
    const before = room.players.get(ps[0].ws.pid).team;
    L.onMessage(ps[0].ws, { t: 'pick', team: 1 - before }); assert.strictEqual(room.players.get(ps[0].ws.pid).team, before, 'ranked teams stay fixed in the pick');
    ps.forEach(p => L.onMessage(p.ws, { t: 'lock' }));
    assert.ok(room.players.get(ps[1].ws.pid).locked);
    // heroes lock, then the loading screen, then the match
    L.onMessage(ps[0].ws, { t: 'tick' }); assert.strictEqual(room.state, 'loading');
    ps.forEach(p => L.onMessage(p.ws, { t: 'ready' }));
    if (room.state !== 'match') L.onMessage(ps[0].ws, { t: 'tick' });
    assert.strictEqual(room.state, 'match');
    assert.strictEqual(ps.map(p => room.players.get(p.ws.pid).hero).join(), C.heroes.slice(0, 4).join(), 'everyone kept the hero they picked');
    assert.strictEqual(ps[2].ws.last('start').you > 0, true);
    const seatTeam = id => room.seats.find(s => s.pid === [...room.players.values()].find(q => q.accountId === id).pid).team;
    // a player drops: AI plays their hero on, and they can come back with the same account
    L.onClose(ps[3].ws);
    const back = sock(); L.onMessage(back, { t: 'auth', token: ps[3].token }); L.onMessage(back, { t: 'join', code: room.code });
    assert.ok(back.last('start'), 'back in the match'); ps[3].ws = back;
    // team 0 wins
    vm.runInContext('UI.endFor(0)', room.ctx); room.publish();
    for (const p of ps) {
      const r = p.ws.last('ranked'); assert.strictEqual(r.state, 'result', 'a result for ' + p.account.name);
      assert.strictEqual(r.change.win, seatTeam(p.account.id) === 0); assert.strictEqual(r.change.id, p.account.id);
      assert.strictEqual(A.ownProfile(p.account).ranked.games, 1);
    }
    room.publish(); assert.strictEqual(ps[0].ws.all('ranked').length, 1, 'the result is recorded once');
    room.toLobby();
    assert.strictEqual(room.state, 'closed'); assert.strictEqual(ps[0].ws.last('ranked').state, 'over'); assert.strictEqual(ps[0].ws.room, null);
    L.sweep(); assert.strictEqual(rooms.size, 0);

    // four more players: one never shows up for the lobby
    const s2 = await setup(4);
    for (const p of s2.ps) s2.L.onMessage(p.ws, { t: 'rq', on: true });
    s2.ps[3].ws.readyState = 3;   // dropped while the match was being made: the rest keep queueing
    s2.c.t += 12; s2.L.tick();
    assert.strictEqual(s2.rooms.size, 0); assert.strictEqual(s2.M.size, 3);
    s2.L.onClose(s2.ps[3].ws); s2.c.t += 4; s2.L.tick();
    assert.strictEqual(s2.rooms.size, 1, 'three left: a 1v1, one waits'); assert.strictEqual(s2.M.size, 1);
    const r2 = [...s2.rooms.values()][0];
    // someone in it loses their connection before the countdown ends
    const inIt = s2.ps.filter(p => p.ws.room === r2);
    inIt[0].ws.readyState = 3; r2.players.get(inIt[0].ws.pid).ws = null;
    r2.startAt = Date.now(); r2.autoStart();
    assert.strictEqual(r2.state, 'closed'); assert.strictEqual(inIt[1].ws.last('ranked').state, 'cancelled');
    inIt[0].ws.readyState = 1; s2.L.onMessage(inIt[0].ws, { t: 'rq', on: true }); assert.strictEqual(inIt[0].ws.last('rq').state, 'off', 'the no-show is kept out for a while');

    // two more: one leaves during the hero pick, which calls the match off as well
    const s3 = await setup(2);
    for (const p of s3.ps) s3.L.onMessage(p.ws, { t: 'rq', on: true });
    s3.c.t += 14; s3.L.tick();
    const r3 = [...s3.rooms.values()][0];
    s3.L.onMessage(s3.ps[0].ws, { t: 'tick' }); assert.strictEqual(r3.state, 'select');
    s3.L.onClose(s3.ps[1].ws);
    assert.strictEqual(r3.state, 'closed'); assert.strictEqual(s3.ps[0].ws.last('ranked').state, 'cancelled'); assert.strictEqual(s3.ps[0].ws.last('ranked').you, false);
    assert.strictEqual(s3.M.size, 1, 'the player who stayed is back in the queue');
  });

  await test('casual rooms still work beside ranked, and signed-in players keep their account name', async () => {
    const { rooms, L, ps } = await setup(1);
    const anon = sock();
    L.onMessage(anon, { t: 'quick', name: 'Guest' });
    const room = anon.room; assert.ok(room && room.pub && !room.ranked);
    L.onMessage(ps[0].ws, { t: 'rq', on: true });
    L.onMessage(ps[0].ws, { t: 'quick', name: 'Other name' });
    assert.strictEqual(ps[0].ws.room, room, 'quick match leaves the ranked queue');
    const info = anon.last('room'); assert.deepStrictEqual(info.players.map(p => p.name).sort(), ['Guest', 'Queue0']);
    assert.strictEqual(info.ranked, false);
    assert.strictEqual(rooms.size, 1);
    room.close();
  });
}

(async () => {
  await accountsTests(); await rankedTests(); await matchmakerTests(); await apiTests(); await queueTests();
  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exit(failed ? 1 : 0);
})();
