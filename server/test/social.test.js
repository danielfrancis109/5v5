// Tests for friends, parties and chat. Run with:  cd server && TEST_SEED=1 node test/social.test.js
// None of this needs the ws package: the game connections are stand-ins, as in accounts.test.js.
'use strict';
process.env.TEST_CLOCK = '1';
process.env.RANKED_PICK_MS = process.env.RANKED_PICK_MS || '60000';
const assert = require('assert');
const vm = require('vm');
const { Accounts } = require('../accounts');
const { Ranked } = require('../ranked');
const { Matchmaker, splitUnits } = require('../matchmaker');
const { makeLobby } = require('../lobby');
const { makeSocial, cleanChat, CHAT_MAX } = require('../social');
const { catalog } = require('../room');

let failed = 0;
async function test(name, fn) {
  const t0 = Date.now();
  try { await fn(); console.log(`ok   ${name} (${Date.now() - t0} ms)`) }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e && e.stack || e}`) }
}
const clock = t => { const c = () => c.t; c.t = t || Date.now(); return c };
function sock() {
  const ws = { readyState: 1, sent: [], send(s) { this.sent.push(JSON.parse(s)) }, close() { this.readyState = 3 } };
  ws.last = (t, f) => [...ws.sent].reverse().find(m => m.t === t && (!f || f(m)));
  ws.all = (t, f) => ws.sent.filter(m => m.t === t && (!f || f(m)));
  ws.clear = () => { ws.sent.length = 0 };
  return ws;
}

// n signed-in players on one server
async function setup(n, o) {
  o = o || {};
  const A = new Accounts(), R = new Ranked(A), rooms = new Map(), c = clock();
  const M = new Matchmaker({ scale: 0.0001, now: c });
  const S = makeSocial({ accounts: A, ranked: R, mm: M, now: c });
  const L = makeLobby({ rooms, accounts: A, ranked: R, mm: M, social: S, now: c });
  const ps = [];
  for (let i = 0; i < n; i++) {
    const { account, token } = await A.create((o.prefix || 'Pal') + i, 'password ' + i);
    const ws = sock(); L.onMessage(ws, { t: 'auth', token });
    ps.push({ account, token, ws, id: account.id, name: account.name });
  }
  const say = (p, m) => L.onMessage(p.ws, m);
  const fr = (p, a, x) => say(p, Object.assign({ t: 'fr', a }, typeof x === 'string' ? { name: x } : x || {}));
  const pt = (p, a, x) => say(p, Object.assign({ t: 'pt', a }, x || {}));
  const friends = (a, b) => { fr(a, 'add', b.name); fr(b, 'accept', { id: a.id }) };
  return { A, R, rooms, c, M, S, L, ps, say, fr, pt, friends };
}

async function friendTests() {
  await test('friends: request, accept, see each other online, remove', async () => {
    const { ps, fr, A, S } = await setup(3);
    const [a, b, c] = ps;
    assert.ok(a.ws.last('fr', m => m.friends), 'the list comes on sign-in');
    fr(a, 'add', 'nobody_at_all'); assert.ok(/No player/.test(a.ws.last('fr', m => m.err).err));
    fr(a, 'add', a.name); assert.ok(/That is you/.test(a.ws.last('fr', m => m.err).err));
    fr(a, 'add', 'pal1');   // any letter case
    assert.ok(/Friend request sent/.test(a.ws.last('fr', m => m.note).note));
    assert.deepStrictEqual(a.ws.last('fr', m => m.out).out.map(x => x.name), ['Pal1']);
    const ask = b.ws.last('fr', m => m.ask); assert.strictEqual(ask.ask.name, 'Pal0');
    assert.deepStrictEqual(b.ws.last('fr', m => m.inc).inc.map(x => x.id), [a.id]);
    fr(a, 'add', 'Pal1'); assert.ok(/already sent/.test(a.ws.last('fr', m => m.note).note));
    fr(b, 'accept', { id: a.id });
    const la = a.ws.last('fr', m => m.friends), lb = b.ws.last('fr', m => m.friends);
    assert.deepStrictEqual(la.friends.map(f => [f.name, f.status]), [['Pal1', 'online']]);
    assert.deepStrictEqual(lb.friends.map(f => [f.name, f.status]), [['Pal0', 'online']]);
    assert.strictEqual(la.out.length, 0); assert.strictEqual(lb.inc.length, 0);
    assert.ok(Array.isArray(A.get(a.id).ext.social.friends), 'kept on the account');
    // a request both ways is a yes
    fr(c, 'add', 'Pal0'); fr(a, 'add', 'Pal2');
    assert.deepStrictEqual(a.ws.last('fr', m => m.friends).friends.map(f => f.name).sort(), ['Pal1', 'Pal2']);
    fr(a, 'add', 'Pal2'); assert.ok(/already your friend/.test(a.ws.last('fr', m => m.err).err));
    // remove
    fr(a, 'remove', { id: c.id });
    assert.deepStrictEqual(a.ws.last('fr', m => m.friends).friends.map(f => f.name), ['Pal1']);
    assert.deepStrictEqual(c.ws.last('fr', m => m.friends).friends, []);
    // decline and cancel
    fr(c, 'add', 'Pal0'); fr(a, 'decline', { id: c.id });
    assert.strictEqual(a.ws.last('fr', m => m.inc).inc.length, 0); assert.strictEqual(c.ws.last('fr', m => m.out).out.length, 0);
    fr(c, 'add', 'Pal0'); fr(c, 'cancel', { id: a.id });
    assert.strictEqual(a.ws.last('fr', m => m.inc).inc.length, 0);
    assert.strictEqual(S.statusOf(a.id).s, 'online');
  });

  await test('friends: status follows lobby, match, queue and offline (after a short grace)', async () => {
    const { ps, friends, say, c, L, rooms } = await setup(2);
    const [a, b] = ps;
    friends(a, b);
    const st = () => b.ws.last('fr', m => m.ev === 'status' && m.id === a.id);
    say(a, { t: 'create', name: 'x' });
    L.tick(); assert.strictEqual(st().status, 'lobby'); assert.strictEqual(st().code, a.ws.room.code, 'friends see the lobby code to join');
    say(a, { t: 'pick', team: 0, hero: catalog().heroes[0] }); say(a, { t: 'start' });
    L.tick(); assert.strictEqual(st().status, 'lobby', 'picking heroes is still the lobby');
    say(a, { t: 'tick' }); L.tick(); assert.strictEqual(a.ws.room.state, 'loading'); assert.strictEqual(st().status, 'match', 'heroes locked: in the match');
    say(a, { t: 'tick' }); L.tick(); assert.strictEqual(a.ws.room.state, 'match'); assert.strictEqual(st().status, 'match'); assert.strictEqual(st().code, undefined);
    a.ws.room.close(); rooms.clear(); a.ws.room = null;
    say(a, { t: 'st', busy: true }); assert.strictEqual(st().status, 'game');
    say(a, { t: 'st', busy: false }); assert.strictEqual(st().status, 'online');
    say(a, { t: 'rq', on: true }); L.tick(); assert.strictEqual(st().status, 'queue');
    L.onClose(a.ws); L.tick();
    assert.strictEqual(st().status, 'queue', 'a reconnect within a few seconds is not shown');
    c.t += 6000; L.tick(); assert.strictEqual(st().status, 'offline');
    assert.strictEqual(b.ws.last('fr', m => m.friends) && true, true);
    // back online
    const w = sock(); L.onMessage(w, { t: 'auth', token: a.token }); a.ws = w;
    assert.strictEqual(st().status, 'online');
    assert.strictEqual(w.last('fr', m => m.friends).friends[0].status, 'online', 'the new connection gets the list');
  });

  await test('friends: block hides requests, ends the friendship and stops invites; mute; deleting an account cleans up', async () => {
    const { ps, fr, pt, friends, A, say } = await setup(3);
    const [a, b, c] = ps;
    friends(a, b);
    fr(a, 'block', { id: b.id });
    assert.deepStrictEqual(a.ws.last('fr', m => m.friends).friends, []); assert.deepStrictEqual(b.ws.last('fr', m => m.friends).friends, []);
    assert.deepStrictEqual(a.ws.last('fr', m => m.blocked).blocked.map(x => x.name), ['Pal1']);
    b.ws.clear(); a.ws.clear();
    fr(b, 'add', 'Pal0');
    assert.ok(/Friend request sent/.test(b.ws.last('fr', m => m.note).note), 'the blocked player is not told');
    assert.strictEqual(a.ws.all('fr', m => m.ask).length, 0, 'and the request never arrives');
    assert.strictEqual(A.get(a.id).ext.social.inc.length, 0);
    fr(a, 'add', 'Pal1'); assert.ok(/Unblock them first/.test(a.ws.last('fr', m => m.err).err));
    fr(a, 'unblock', { id: b.id }); assert.strictEqual(a.ws.last('fr', m => m.blocked).blocked.length, 0);
    fr(b, 'add', 'Pal0'); assert.strictEqual(a.ws.last('fr', m => m.ask).ask.id, b.id, 'asking again after the unblock reaches them');
    fr(a, 'decline', { id: b.id });
    // mute is only about chat
    fr(a, 'mute', { id: c.id }); assert.deepStrictEqual(a.ws.last('fr', m => m.muted).muted, [c.id]);
    fr(a, 'unmute', { id: c.id }); assert.deepStrictEqual(a.ws.last('fr', m => m.muted).muted, []);
    // a deleted account leaves every list
    friends(a, c); fr(b, 'add', 'Pal0');
    pt(a, 'invite', { id: c.id }); pt(c, 'accept', { party: c.ws.last('pt', m => m.ev === 'invite').party });
    await A.remove(c.id, 'password 2');
    const l = a.ws.last('fr', m => m.friends);
    assert.deepStrictEqual(l.friends, []); assert.deepStrictEqual(l.inc.map(x => x.name), ['Pal1']);
    assert.strictEqual(a.ws.last('pt').party, null, 'the party is gone too');
    assert.ok(!JSON.stringify(A.get(a.id).ext.social).includes(c.id));
    // and a connection that is not signed in is told to sign in
    const anon = sock(); say({ ws: anon }, { t: 'fr', a: 'list' }); assert.ok(/Sign in/.test(anon.last('fr').err));
  });
}

async function partyTests() {
  await test('parties: invite friends only, accept, leader, kick, leave, at most five', async () => {
    const { ps, pt, friends, S } = await setup(7);
    const [a, b, c, d, e, f, g] = ps;
    pt(a, 'invite', { id: b.id }); assert.ok(/invite friends/.test(a.ws.last('pt', m => m.err).err));
    for (const p of [b, c, d, e, f]) friends(a, p);
    pt(a, 'invite', { id: b.id });
    const inv = b.ws.last('pt', m => m.ev === 'invite'); assert.strictEqual(inv.from.name, 'Pal0');
    assert.deepStrictEqual(a.ws.last('pt', m => m.party).party.invited.map(x => x.name), ['Pal1']);
    pt(b, 'accept', { party: inv.party });
    let P = a.ws.last('pt', m => m.party).party;
    assert.deepStrictEqual(P.members.map(m => m.name), ['Pal0', 'Pal1']); assert.strictEqual(P.leader, a.id);
    assert.deepStrictEqual(b.ws.last('pt', m => m.party).party.members.map(m => m.name), ['Pal0', 'Pal1']);
    pt(b, 'invite', { id: c.id }); assert.ok(/Only the party leader/.test(b.ws.last('pt', m => m.err).err));
    for (const p of [c, d, e]) { pt(a, 'invite', { id: p.id }); pt(p, 'accept', { party: inv.party }) }
    assert.strictEqual(S.party(a.id).members.length, 5);
    pt(a, 'invite', { id: f.id }); assert.ok(/at most 5/.test(a.ws.last('pt', m => m.err).err));
    // make b the leader, who removes c
    pt(a, 'lead', { id: b.id }); assert.strictEqual(S.party(a.id).leader, b.id);
    pt(b, 'kick', { id: c.id });
    assert.strictEqual(c.ws.last('pt', m => 'party' in m).party, null); assert.ok(/removed/.test(c.ws.last('pt', m => m.note).note));
    pt(b, 'leave'); assert.strictEqual(S.party(a.id).leader, a.id, 'the leader left: the next member leads');
    pt(d, 'leave'); pt(e, 'leave');
    assert.strictEqual(S.party(a.id), null, 'a party of one is no party'); assert.strictEqual(a.ws.last('pt', m => 'party' in m).party, null);
    // a stranger cannot accept someone else's invite
    pt(a, 'invite', { id: f.id }); const pid = f.ws.last('pt', m => m.ev === 'invite').party;
    pt(g, 'accept', { party: pid }); assert.ok(/run out/.test(g.ws.last('pt', m => m.err).err));
    pt(f, 'decline', { party: pid }); assert.strictEqual(S.party(a.id), null);
  });

  await test('parties: invites run out; offline for a minute leaves the party; invites wait for a reconnect', async () => {
    const { ps, pt, friends, S, L, c } = await setup(3);
    const [a, b, d] = ps;
    friends(a, b); friends(a, d);
    pt(a, 'invite', { id: b.id }); const pid = b.ws.last('pt', m => m.ev === 'invite').party;
    c.t += 3 * 60e3; L.tick();
    assert.strictEqual(S.party(a.id), null, 'nobody joined in time');
    pt(b, 'accept', { party: pid }); assert.ok(/run out/.test(b.ws.last('pt', m => m.err).err));
    pt(a, 'invite', { id: b.id }); pt(b, 'accept', { party: b.ws.last('pt', m => m.ev === 'invite').party });
    pt(a, 'invite', { id: d.id });
    // d reconnects and still sees the invite
    L.onClose(d.ws); const w = sock(); L.onMessage(w, { t: 'auth', token: d.token });
    assert.ok(w.last('pt', m => m.ev === 'invite'), 'the invite is shown again');
    L.onClose(b.ws); c.t += 30e3; L.tick(); assert.strictEqual(S.party(a.id).members.length, 2, 'a short drop keeps the place');
    c.t += 31e3; L.tick(); assert.deepStrictEqual(S.party(a.id).members, [a.id]); assert.ok(/offline/.test(a.ws.last('pt', m => m.note).note));
    // an offline friend cannot be invited
    pt(a, 'invite', { id: b.id }); assert.ok(/offline/.test(a.ws.last('pt', m => m.err).err));
  });
}

async function playTogetherTests() {
  await test('parties play together: quick match puts the party on one team with room for all, members follow', async () => {
    const s = await setup(4);
    const { ps, pt, friends, say, L } = s;
    const [a, b, d, x] = ps;
    friends(a, b); friends(a, d);
    pt(a, 'invite', { id: b.id }); pt(b, 'accept', { party: b.ws.last('pt', m => m.ev === 'invite').party });
    pt(a, 'invite', { id: d.id }); pt(d, 'accept', { party: d.ws.last('pt', m => m.ev === 'invite').party });
    say(b, { t: 'quick', name: 'b' }); assert.ok(/party leader/.test(b.ws.last('err').m), 'members follow the leader');
    say(b, { t: 'rq', on: true }); assert.ok(/party leader/.test(b.ws.last('rq').m));
    // an open lobby that is too full for three on either team is passed over
    say(x, { t: 'quick', name: 'x' }); const full = x.ws.room;
    for (let i = 0; i < 6; i++) { const g = sock(); L.onMessage(g, { t: 'quick', name: 'G' + i }) }
    assert.strictEqual(full.players.size, 7);
    say(a, { t: 'quick', name: 'a' });
    assert.notStrictEqual(a.ws.room, full, 'a new open lobby for the party');
    const r = a.ws.room;
    for (const p of [b, d]) {
      const go = p.ws.last('pt', m => m.ev === 'go'); assert.strictEqual(go.code, r.code, 'members are sent to the leader\u2019s lobby');
      say(p, { t: 'join', code: go.code, name: p.name });
    }
    const team = id => [...r.players.values()].find(q => q.accountId === id).team;
    assert.ok(team(a.id) === team(b.id) && team(b.id) === team(d.id), 'all on one team');
    // a leader joining a lobby that has room on the other team moves there
    const s2 = await setup(3, { prefix: 'Duo' });
    s2.friends(s2.ps[0], s2.ps[1]);
    s2.pt(s2.ps[0], 'invite', { id: s2.ps[1].id }); s2.pt(s2.ps[1], 'accept', { party: s2.ps[1].ws.last('pt', m => m.ev === 'invite').party });
    s2.say(s2.ps[2], { t: 'create', name: 'h' }); const room = s2.ps[2].ws.room;
    s2.say(s2.ps[2], { t: 'opts', opts: { mode: 'custom', size: 2 } });
    s2.say(s2.ps[0], { t: 'join', code: room.code, name: 'a' });
    s2.say(s2.ps[1], { t: 'join', code: room.code, name: 'b' });
    const t2 = id => [...room.players.values()].find(q => q.accountId === id).team;
    assert.strictEqual(t2(s2.ps[0].id), t2(s2.ps[1].id)); assert.notStrictEqual(t2(s2.ps[0].id), t2(s2.ps[2].id));
    // a member who accepts while the leader is in a lobby is sent there
    s2.L.onMessage(s2.ps[0].ws, { t: 'pt', a: 'leave' });
    for (const r2 of [...s.rooms.values(), ...s2.rooms.values()]) r2.close();
  });

  await test('ranked: a party of two queues together and plays on one team; bigger parties are refused', async () => {
    const { ps, pt, friends, say, L, M, rooms, c } = await setup(5, { prefix: 'Rk' });
    const [a, b, s1, s2, z] = ps;
    friends(a, b); friends(a, z);
    pt(a, 'invite', { id: b.id }); pt(b, 'accept', { party: b.ws.last('pt', m => m.ev === 'invite').party });
    pt(a, 'invite', { id: z.id }); pt(z, 'accept', { party: z.ws.last('pt', m => m.ev === 'invite').party });
    say(a, { t: 'rq', on: true }); assert.ok(/up to 2/.test(a.ws.last('rq').m), 'three is too many for ranked');
    pt(z, 'leave');
    say(a, { t: 'rq', on: true });
    for (const p of [a, b]) { const q = p.ws.last('rq'); assert.strictEqual(q.state, 'queued'); assert.deepStrictEqual(q.party.sort(), ['Rk0', 'Rk1']) }
    assert.strictEqual(M.size, 2);
    // a member stops the search for both
    say(b, { t: 'rq', on: false }); assert.strictEqual(a.ws.last('rq').state, 'off'); assert.ok(/Rk1 stopped/.test(a.ws.last('rq').m)); assert.strictEqual(M.size, 0);
    say(a, { t: 'rq', on: true });
    // alone, the party cannot make a 1v1
    c.t += 20; L.tick(); assert.strictEqual(rooms.size, 0, 'a party is never split onto two teams');
    for (const p of [s1, s2]) say(p, { t: 'rq', on: true });
    c.t += 12; L.tick();
    assert.strictEqual(rooms.size, 1); const room = [...rooms.values()][0];
    assert.strictEqual(room.teamSize(), 2);
    const team = id => room.roster.get(id);
    assert.strictEqual(team(a.id), team(b.id)); assert.strictEqual(team(s1.id), team(s2.id)); assert.notStrictEqual(team(a.id), team(s1.id));
    // the solo player leaves the lobby: the party goes back to the queue together, keeping their place
    say(s1, { t: 'leave' });
    assert.strictEqual(a.ws.last('rq').state, 'queued'); assert.strictEqual(M.find(a.id), M.find(b.id), 'still one entry');
    // a party partner leaving stops the other's search
    for (const p of [s1]) { L.locked.delete(p.id); say(p, { t: 'rq', on: true }) }
    c.t += 12; L.tick(); const room2 = [...rooms.values()].find(r => r.state === 'lobby');
    assert.ok(room2, 'a new 2v2');
    say(b, { t: 'leave' });
    assert.strictEqual(a.ws.last('rq').state, 'off'); assert.ok(/partner left/.test(a.ws.last('rq').m));
    for (const r of rooms.values()) r.close();
  });

  await test('matchmaker: parties stay whole and splits stay fair', () => {
    const c = clock(), M = new Matchmaker({ now: c });
    M.addGroup([{ id: 'a', rating: 1000 }, { id: 'b', rating: 1010 }]);
    for (let i = 0; i < 8; i++) M.add('s' + i, 1000 + i * 3);
    assert.strictEqual(M.size, 10); assert.strictEqual(M.find('b').id, 'a');
    const g = M.tick(); assert.strictEqual(g.length, 1);
    const side = id => g[0].teams.findIndex(t => t.some(e => e.id === id));
    assert.strictEqual(side('a'), side('b')); assert.strictEqual(g[0].teams[0].length, 5);
    assert.strictEqual(M.size, 0);
    // three parties of two cannot make a 3v3
    const N = new Matchmaker({ now: c });
    for (const k of ['x', 'y', 'z']) N.addGroup([{ id: k + 1, rating: 1000 }, { id: k + 2, rating: 1000 }]);
    c.t += 80e3; assert.strictEqual(N.tick().length, 0);
    c.t += 30e3; const g2 = N.tick(); assert.strictEqual(g2.length, 1); assert.strictEqual(g2[0].teams[0].length, 2, 'a 2v2 after 105 s, one party waits');
    assert.strictEqual(N.size, 2);
    assert.strictEqual(splitUnits([{ members: [{ rating: 1 }, { rating: 1 }] }, { members: [{ rating: 1 }] }]), null);
    N.remove('x2'); N.remove('y1'); N.remove('z1'); assert.strictEqual(N.size, 0, 'removing one member takes the whole party out');
  });
}

async function chatTests() {
  await test('chat: lines are cleaned and kept short', () => {
    assert.strictEqual(cleanChat('  hi\u0000 <b>there</b>\n\n  '), 'hi b there /b');
    assert.strictEqual(cleanChat('x'.repeat(500)).length, CHAT_MAX);
    assert.strictEqual(cleanChat('\u202eevil'), 'evil');
    assert.strictEqual(cleanChat(42), '');
    assert.strictEqual(Array.from(cleanChat('😀'.repeat(300))).length, CHAT_MAX, 'counts characters, not halves of emoji');
  });

  await test('chat: lobby, party and friend messages; mute and block; rate limits', async () => {
    const { ps, say, pt, fr, friends, c } = await setup(4);
    const [a, b, d, e] = ps;
    const guest = { ws: sock() };
    say(a, { t: 'create', name: 'a' }); const code = a.ws.room.code;
    for (const p of [b, d, guest]) say(p, { t: 'join', code, name: 'guest' });
    say(guest, { t: 'say', to: 'room', m: 'hello <all>' });
    for (const p of [a, b, d]) { const l = p.ws.last('chat'); assert.strictEqual(l.m, 'hello all'); assert.strictEqual(l.ch, 'room'); assert.strictEqual(l.from.name, 'guest') }
    // mute: a no longer sees b; block: d sees nothing from a and a nothing from d
    fr(a, 'mute', { id: b.id }); a.ws.clear();
    say(b, { t: 'say', to: 'room', m: 'muted line' }); assert.strictEqual(a.ws.all('chat').length, 0); assert.strictEqual(d.ws.last('chat').m, 'muted line');
    fr(d, 'block', { id: a.id }); d.ws.clear(); a.ws.clear();
    say(a, { t: 'say', to: 'room', m: 'can d hear me' }); assert.strictEqual(d.ws.all('chat').length, 0); assert.strictEqual(b.ws.last('chat').m, 'can d hear me');
    say(d, { t: 'say', to: 'room', m: 'and the other way' }); assert.ok(!a.ws.all('chat').some(m => m.m === 'and the other way'));
    // rate limit and repeats
    c.t += 60e3; b.ws.clear();
    for (let i = 0; i < 6; i++) say(b, { t: 'say', to: 'room', m: 'line ' + i });
    assert.ok(/too fast/.test(b.ws.last('chat', m => m.err).err)); assert.strictEqual(b.ws.all('chat', m => m.m).length, 5);
    c.t += 6000;
    for (let i = 0; i < 3; i++) { say(b, { t: 'say', to: 'room', m: 'Same' }); c.t += 1500 }
    assert.ok(/already said/.test(b.ws.last('chat', m => m.err).err));
    // party chat and messages between friends
    c.t += 60e3;
    friends(a, e); friends(b, e);
    pt(e, 'invite', { id: a.id }); pt(a, 'accept', { party: a.ws.last('pt', m => m.ev === 'invite').party });
    say(e, { t: 'say', to: 'party', m: 'party up' }); assert.strictEqual(a.ws.last('chat').ch, 'party'); assert.strictEqual(a.ws.last('chat').m, 'party up');
    assert.notStrictEqual(b.ws.last('chat').m, 'party up', 'not for the room');
    say(b, { t: 'say', to: 'party', m: 'x' }); assert.ok(/not in a party/.test(b.ws.last('chat', m => m.err).err));
    say(b, { t: 'say', to: 'dm', id: e.id, m: 'hey e' });
    assert.strictEqual(e.ws.last('chat').ch, 'dm'); assert.strictEqual(e.ws.last('chat').from.name, 'Pal1'); assert.strictEqual(b.ws.last('chat').m, 'hey e', 'the sender sees it too');
    say(b, { t: 'say', to: 'dm', id: d.id, m: 'not a friend' }); assert.ok(/your friends/.test(b.ws.last('chat', m => m.err).err));
    say(guest, { t: 'say', to: 'party', m: 'x' }); assert.ok(/Sign in/.test(guest.ws.last('chat').err));
    for (const r of [a.ws.room]) r.close();
  });

  await test('chat in a match: team only by default, everyone with all; watchers apart', async () => {
    const { ps, say } = await setup(3);
    const [a, b, d] = ps;
    say(a, { t: 'create', name: 'a' }); const r = a.ws.room;
    say(b, { t: 'join', code: r.code, name: 'b' }); say(d, { t: 'join', code: r.code, name: 'd' });
    const C = catalog();
    say(a, { t: 'pick', team: 0, hero: C.heroes[0] }); say(b, { t: 'pick', team: 1, hero: C.heroes[1] }); say(d, { t: 'pick', team: -1 });
    say(a, { t: 'start' }); say(a, { t: 'tick' }); say(a, { t: 'tick' }); assert.strictEqual(r.state, 'match');   // past the hero pick and the loading screen
    for (const p of ps) p.ws.clear();
    say(a, { t: 'say', to: 'room', m: 'team line' });
    assert.strictEqual(a.ws.last('chat').ch, 'team'); assert.strictEqual(b.ws.all('chat').length, 0); assert.strictEqual(d.ws.all('chat').length, 0);
    say(a, { t: 'say', to: 'room', m: 'gl hf', all: true });
    assert.strictEqual(b.ws.last('chat').ch, 'all'); assert.strictEqual(d.ws.all('chat').length, 0, 'watchers do not see match chat');
    say(d, { t: 'say', to: 'room', m: 'watching', all: true });
    assert.strictEqual(d.ws.last('chat').ch, 'watch'); assert.ok(!a.ws.all('chat').some(m => m.m === 'watching'), 'and players do not hear watchers');
    r.close();
  });
}

// social.js is a plain script, so a top-level function in it becomes a global. One named toast once replaced
// the game-wide notice (window.toast from meta.js), and every other notice in the game then threw.
async function pageTests() {
  await test('page: social.js does not replace a global another script sets', () => {
    const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..', '..');
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const files = [...html.matchAll(/<script src="(js\/[^"]+)"/g)].map(m => m[1]).filter(f => f !== 'js/social.js');
    const mine = [...fs.readFileSync(path.join(root, 'js/social.js'), 'utf8').matchAll(/^(?:async\s+)?function\s+([\w$]+)/gm)].map(m => m[1]);
    for (const f of files) {
      const src = fs.readFileSync(path.join(root, f), 'utf8');
      for (const n of mine) assert.ok(!new RegExp('window\\.' + n.replace('$', '\\$') + '\\s*=[^=]').test(src), `social.js declares ${n}, which ${f} sets on window`);
    }
    assert.ok(mine.includes('socToast'), 'the friends notice has its own name');
  });
}

(async () => {
  await pageTests(); await friendTests(); await partyTests(); await playTogetherTests(); await chatTests();
  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exit(failed ? 1 : 0);
})();
