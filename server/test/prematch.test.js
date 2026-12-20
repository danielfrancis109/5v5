// The steps before a match: heroes lock in on a countdown, then a loading screen waits until every player is ready.
// Runs the real room with stand-in sockets, so it needs no network and no ws package.
'use strict';
process.env.SELECT_MS = '300';
process.env.LOCKED_MS = '60';
process.env.LOAD_MS = '500';
process.env.READY_HOLD_MS = '40';
delete process.env.TEST_CLOCK;
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { Room } = require('../room');
const { makeContext, makeStub } = require('../sandbox');

let failed = 0;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function test(name, fn) {
  const t0 = Date.now();
  try { await fn(); console.log(`ok   ${name} (${Date.now() - t0} ms)`) }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e && e.stack || e}`) }
}
// a stand-in socket: keeps what the room sends
function sock() { return { readyState: 1, bufferedAmount: 0, msgs: [], send(s) { this.msgs.push(JSON.parse(s)) }, close() { this.readyState = 3 } } }
const last = (ws, t) => { for (let i = ws.msgs.length - 1; i >= 0; i--) if (ws.msgs[i].t === t) return ws.msgs[i]; return null };
const room = ws => last(ws, 'room');
const me = ws => { const r = room(ws), j = last(ws, 'joined'); return r.players.find(p => p.pid === j.pid) };
async function until(f, ms, what) { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('waited for ' + what); await sleep(10) } }
// a friends-only room with two players, one on each team
function twoPlayers() {
  const R = new Room('TEST1', { pub: false }), A = sock(), B = sock();
  R.join(A, { name: 'Ann' }); R.join(B, { name: 'Ben' });
  R.handle(A, { t: 'pick', team: 0 }); R.handle(B, { t: 'pick', team: 1 });
  return { R, A, B };
}

(async () => {
  await test('start opens the hero pick with a lock-in countdown; teams are set, heroes are not', async () => {
    const { R, A, B } = twoPlayers();
    R.handle(B, { t: 'start' });
    assert.strictEqual(R.state, 'lobby', 'only the host starts');
    R.handle(A, { t: 'start' });
    assert.strictEqual(R.state, 'select');
    const r = room(A);
    assert.strictEqual(r.state, 'select'); assert.ok(r.lockIn > 0 && r.lockIn <= 300, 'the countdown is sent: ' + r.lockIn);
    R.handle(A, { t: 'pick', team: 1 });
    assert.strictEqual(me(A).team, 0, 'no team change during the pick');
    assert.ok(/Teams are set/.test(last(A, 'err').m));
    R.handle(A, { t: 'pick', hero: 'warden', lane: 'top' });
    assert.strictEqual(me(A).hero, 'warden', 'heroes can still change');
    R.close();
  });

  await test('lock in: a locked hero cannot change, and the pick ends early once everyone locks', async () => {
    const { R, A, B } = twoPlayers();
    R.handle(A, { t: 'start' });
    R.handle(B, { t: 'lock' });
    assert.ok(/Pick a hero first/.test(last(B, 'err').m), 'locking needs a hero');
    R.handle(A, { t: 'pick', hero: 'warden' }); R.handle(A, { t: 'lock' });
    assert.ok(me(A).locked);
    R.handle(A, { t: 'pick', hero: 'lancer' });
    assert.strictEqual(me(A).hero, 'warden'); assert.ok(/locked in/.test(last(A, 'err').m));
    R.handle(A, { t: 'pick', lane: 'bot', spells: ['ignite', 'flicker'] });
    assert.deepStrictEqual([me(A).lane, me(A).spells[0]], ['bot', 'ignite'], 'lane and spells can still change after locking');
    assert.strictEqual(R.state, 'select', 'Ben has not locked yet');
    R.handle(B, { t: 'pick', hero: 'lancer' }); R.handle(B, { t: 'lock' });
    assert.ok(R.phaseAt - Date.now() <= 60, 'the countdown drops to the short wait');
    await until(() => R.state === 'loading', 200, 'the loading screen');
    R.close();
  });

  await test('the countdown runs out: free heroes for anyone without one, everyone locked, loading begins', async () => {
    const { R, A, B } = twoPlayers();
    R.handle(A, { t: 'start' });
    R.handle(A, { t: 'pick', hero: 'warden' });
    await until(() => R.state === 'loading', 600, 'the lock');
    const r = room(B);
    assert.strictEqual(r.state, 'loading'); assert.ok(r.loadIn > 0);
    const ben = r.players.find(p => p.name === 'Ben');
    assert.ok(ben.hero && ben.hero !== 'warden', 'Ben got a free hero');
    assert.ok(r.players.every(p => p.locked && !p.ready));
    R.handle(B, { t: 'pick', hero: 'warden' });
    assert.notStrictEqual(me(B).hero, 'warden', 'no picks after the lock');
    assert.ok(!last(A, 'start'), 'no match yet');
    R.close();
  });

  await test('ready sync: the match starts only when every player is ready, for everyone at once', async () => {
    const { R, A, B } = twoPlayers();
    const W = sock(); R.join(W, { name: 'Wes' }); R.handle(W, { t: 'pick', team: -1 });
    R.handle(A, { t: 'start' }); R.lockAll();
    assert.strictEqual(R.state, 'loading');
    R.handle(W, { t: 'ready' });
    R.handle(A, { t: 'ready' });
    assert.ok(me(A).ready && !me(B).ready);
    await sleep(120);
    assert.strictEqual(R.state, 'loading', 'still waiting for Ben');
    R.handle(B, { t: 'ready' });
    await until(() => R.state === 'match', 200, 'the start');
    const sa = last(A, 'start'), sb = last(B, 'start'), sw = last(W, 'start');
    assert.ok(sa && sb && sw, 'everyone, the watcher too, gets the start');
    assert.ok(sa.you > 0 && sb.you > 0 && sa.you !== sb.you); assert.strictEqual(sw.you, 0);
    assert.strictEqual(sa.seats.length, 2, 'two player seats');
    assert.strictEqual(vm.runInContext(`G.units.filter(u=>u.kind==='hero').length`, R.ctx), 10, 'AI heroes fill the empty seats');
    R.close();
  });

  await test('timeout: a player who never readies does not hold the match back', async () => {
    const { R, A, B } = twoPlayers();
    R.handle(A, { t: 'start' }); R.lockAll();
    R.handle(A, { t: 'ready' });
    const t0 = Date.now();
    await until(() => R.state === 'match', 900, 'the loading timeout');
    assert.ok(Date.now() - t0 >= 400, 'it waited for the loading screen');
    assert.ok(last(B, 'start'), 'the slow player still joins the match');
    R.close();
  });

  await test('a player who leaves during the pick keeps their seat; the AI plays them; they come back to their hero', async () => {
    const { R, A, B } = twoPlayers();
    R.handle(A, { t: 'start' });
    R.handle(B, { t: 'pick', hero: 'lancer' });
    const bpid = last(B, 'joined').pid;
    R.leave(B); B.readyState = 3;
    assert.ok(R.players.has(bpid), 'the seat is kept');
    R.handle(A, { t: 'pick', hero: 'warden' }); R.handle(A, { t: 'lock' });
    await until(() => R.state === 'loading', 300, 'the lock (only connected players need to lock in)');
    R.handle(A, { t: 'ready' });
    await until(() => R.state === 'match', 300, 'the start without the player who left');
    const seat = R.players.get(bpid).seat;
    assert.ok(seat, 'Ben has a seat'); assert.strictEqual(R.SV.byPid.get(bpid).h.ai, true, 'the AI plays Ben');
    assert.strictEqual(R.SV.byPid.get(bpid).h.key, 'lancer');
    const B2 = sock(); R.join(B2, { name: 'Ben', pid: bpid });
    assert.strictEqual(last(B2, 'start').you, seat.n, 'back in the same hero');
    assert.strictEqual(R.SV.byPid.get(bpid).h.ai, false);
    R.close();
  });

  await test('leaving during loading: the others no longer wait for that player', async () => {
    const { R, A, B } = twoPlayers();
    R.handle(A, { t: 'start' }); R.lockAll();
    R.handle(A, { t: 'ready' });
    const bpid = last(B, 'joined').pid;
    R.leave(B); B.readyState = 3;
    await until(() => R.state === 'match', 200, 'the start');
    assert.strictEqual(R.SV.byPid.get(bpid).h.ai, true);
    R.close();
  });

  await test('someone new during loading watches; everyone leaving during the pick goes back to the lobby', async () => {
    const { R, A, B } = twoPlayers();
    R.handle(A, { t: 'start' }); R.lockAll();
    const N = sock(); R.join(N, { name: 'New' });
    assert.strictEqual(me(N).team, -1, 'seats are fixed after the lock');
    R.close();
    const S = twoPlayers();
    S.R.handle(S.A, { t: 'start' });
    S.R.leave(S.A); S.A.readyState = 3; S.R.leave(S.B); S.B.readyState = 3;
    S.R.lockAll();
    assert.strictEqual(S.R.state, 'lobby'); assert.strictEqual(S.R.players.size, 0);
    S.R.close();
  });

  await test('an open lobby: its countdown leads into the hero pick, not straight into the match', async () => {
    const R = new Room('OPEN1', { pub: true }), A = sock();
    R.join(A, { name: 'Ann' });
    assert.ok(room(A).startIn > 0, 'the open lobby counts down');
    R.startAt = Date.now(); R.autoStart();
    assert.strictEqual(R.state, 'select'); assert.ok(room(A).lockIn > 0);
    assert.ok(!R.canQuickJoin(), 'quick match does not place players mid-pick');
    R.close();
  });

  await test('after a match the room returns to the lobby with nobody locked or ready', async () => {
    const { R, A, B } = twoPlayers();
    R.handle(A, { t: 'start' }); R.lockAll(); R.go();
    assert.strictEqual(R.state, 'match');
    R.toLobby();
    assert.ok(room(A).players.every(p => !p.locked && !p.ready) && room(A).lockIn === 0 && room(A).loadIn === 0);
    R.close();
  });

  // ---------- the page: offline draft countdown and loading screen ----------
  const PREMATCH = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'prematch.js'), 'utf8');
  function page() {
    const els = {}, el = id => els[id] || (els[id] = (() => { const e = makeStub(); e.hidden = true; e.innerHTML = ''; e.textContent = ''; return e })());
    const doc = makeStub(); doc.getElementById = el;
    const c = makeContext({ plain: true, globals: { setTimeout, clearTimeout, setInterval, clearInterval, document: doc } });
    vm.runInContext(PREMATCH, c, { filename: 'prematch.js' });
    return c;
  }
  await test('page: a match against AI shows the loading screen first, with the bots ready, then starts', async () => {
    const c = page(), run = s => vm.runInContext(s, c);
    run(`PM.cfg.minMs=60;PM.cfg.maxMs=150;PM.cfg.holdMs=20;startGame('classic','warden','top',true)`);
    assert.strictEqual(run('G.running'), false, 'not running behind the loading screen');
    const html = run(`document.getElementById('ldBody').innerHTML`);
    assert.ok(html.includes('Warden'), 'your hero is on the loading screen');
    assert.strictEqual((html.match(/class="ldP/g) || []).length, 10, 'all ten heroes are shown');
    assert.ok((html.match(/ldOk/g) || []).length >= 9, 'the bots are ready at once');
    await sleep(400);
    assert.strictEqual(run('G.running'), true, 'the match starts');
  });
  await test('page: the tutorial and other direct starts skip the loading screen', async () => {
    const c = page(), run = s => vm.runInContext(s, c);
    run(`startGame('classic','warden','top')`);
    assert.strictEqual(run('G.running'), true);
  });
  await test('page: the draft countdown locks the picked hero in when it runs out', async () => {
    const c = page(), run = s => vm.runInContext(s, c);
    run(`var __went=0;PM.cfg.lockMs=80;document.getElementById('dGo').onclick=()=>{__went++};PM.draftOpen()`);
    assert.ok(run('PM.lockLeft()') > 0);
    assert.ok(/Locks in 0:0\\d/.test(run(`document.getElementById('dLock').textContent`)) || run('PM.lockText()').startsWith('Locks in'), 'the countdown shows');
    await sleep(350);
    assert.strictEqual(run('__went'), 1, 'locked in once');
    run('PM.draftClose()');
  });
  await test('page: the online loading screen lists both teams and marks who is ready', async () => {
    const c = page(), run = s => vm.runInContext(s, c);
    const R = { state: 'loading', size: 2, loadIn: 9000, opts: { mode: 'custom' }, players: [
      { pid: 'a', name: 'Ann', team: 0, hero: 'warden', online: true, ready: true },
      { pid: 'b', name: 'Ben', team: 1, hero: 'lancer', online: true, ready: false },
      { pid: 'c', name: 'Cy', team: 1, hero: null, online: true, ready: false } ].concat([{ pid: 'w', name: 'Wes', team: -1, online: true }]) };
    run(`PM.renderOnline(${JSON.stringify(R)},'b',1)`);
    const html = run(`document.getElementById('ldBody').innerHTML`);
    assert.strictEqual((html.match(/class="ldP/g) || []).length, 4, 'two players a side: three people and one AI');
    assert.ok(html.includes('Ann') && html.includes('Ben') && !html.includes('Wes'), 'watchers are not on a team');
    assert.ok(html.includes('AI'), 'the empty seat is an AI hero');
  });

  // the real net.js and prematch.js, talking to a real room through a stand-in WebSocket
  function onlinePage(R, errors) {
    const els = {}, el = id => els[id] || (els[id] = (() => { const e = makeStub(); e.hidden = true; e.innerHTML = ''; e.textContent = ''; return e })());
    const doc = makeStub(); doc.getElementById = el;
    class FakeWS {
      constructor() {
        this.readyState = 1;
        const me = this;
        this.srv = { readyState: 1, bufferedAmount: 0, send(d) { if (me.onmessage) me.onmessage({ data: d }) }, close() { this.readyState = 3 } };
        setTimeout(() => this.onopen && this.onopen(), 0);
      }
      send(d) { const m = JSON.parse(d); if (m.t === 'create') R.join(this.srv, { name: m.name }); else if (m.t === 'join') R.join(this.srv, m); else R.handle(this.srv, m) }
      close() { this.readyState = 3; R.leave(this.srv) }
    }
    const origin = 'http://127.0.0.1:1';
    const c = makeContext({ plain: true, globals: { setTimeout, clearTimeout, setInterval, clearInterval, document: doc, WebSocket: FakeWS, URL, URLSearchParams,
      location: { protocol: 'http:', origin, host: '127.0.0.1:1', search: '', hash: '', href: origin + '/', reload() {} }, history: { replaceState() {} },
      console: { log() {}, warn() {}, error: (...a) => errors.push(a.map(String).join(' ')) } } });
    vm.runInContext(PREMATCH, c, { filename: 'prematch.js' });
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'net.js'), 'utf8'), c, { filename: 'net.js' });
    return { run: s => vm.runInContext(s, c), el };
  }
  await test('page online: the room counts down the lock-in, shows Lock in, then the loading screen, then the match', async () => {
    const R = new Room('PAGE1', { pub: false }), errors = [];
    const P = onlinePage(R, errors);
    P.run(`PM.cfg.minMs=30;PM.cfg.maxMs=120;showOnline();NET.connect(()=>NET.send({t:'create',name:'Pat'}))`);
    await until(() => P.run('!!NET.room'), 500, 'the room');
    P.run(`NET.send({t:'pick',team:0,hero:'warden',lane:'top'})`);
    P.run(`NET.send({t:'start'})`);
    await until(() => P.run(`NET.room.state==='select'`), 300, 'the pick');
    let html = P.el('onBody').innerHTML;
    assert.ok(/Heroes lock in 0:0\d/.test(html), 'the lock-in countdown shows');
    assert.ok(html.includes('data-on="lock"') && html.includes('Lock in Warden'), 'the Lock in button names the hero');
    assert.ok(!html.includes('data-on="opt"'), 'no room options during the pick');
    P.run(`NET.send({t:'lock'})`);
    await until(() => P.run(`NET.room.state==='loading'`), 300, 'the loading screen');
    assert.strictEqual(P.el('loading').hidden, false, 'the loading screen is shown');
    assert.ok(P.el('ldBody').innerHTML.includes('Warden'));
    await until(() => R.state === 'match', 600, 'this page to be ready and the match to start');
    await until(() => P.run('NET.started && G.running'), 2000, 'the page to enter the match');
    assert.strictEqual(P.el('loading').hidden, true, 'the loading screen is gone');
    assert.deepStrictEqual(errors, []);
    R.close();
  });

  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
})();
