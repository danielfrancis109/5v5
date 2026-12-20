// Tests for the online server. Run with:  cd server && npm test
// 1. the game still plays on its own (no server hooks), so single-player is unchanged
// 2. the server's match runner: two players and AI, inputs, actions, events
// 3. the real server over WebSockets: rooms from a code, picks, start, several players, leaving and coming back
'use strict';
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const WebSocket = require('ws');
const { makeContext } = require('../sandbox');

let failed = 0;
const results = [];
async function test(name, fn) {
  const t0 = Date.now();
  try { await fn(); results.push(`ok   ${name} (${Date.now() - t0} ms)`) }
  catch (e) { failed++; results.push(`FAIL ${name}\n     ${e && e.stack || e}`) }
  console.log(results[results.length - 1]);
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- 1. single-player, as in the browser ----------
async function singlePlayer() {
  await test('single-player match runs with no server code', () => {
    const c = makeContext({ plain: true });
    const r = vm.runInContext(`(()=>{
      setupMatch(Object.assign({},matchOpts,{hero:'${'warden'}',lane:'top'}));
      G.running=true;const me=G.me;let err=null;
      // hold right for 10 s, then stand still for 50 s
      input.joy.x=1;
      for(let i=0;i<1200;i++){if(i===200)input.joy.x=0;try{update(1/20)}catch(e){err=String(e.stack);break}
        for(let j=__timers.length-1;j>=0;j--)if(__timers[j].at<=G.T){const t=__timers.splice(j,1)[0];try{t.f()}catch(e){}}__clock=G.T}
      return {err,me:!!me,ai:me.ai,x:me.x,heroes:G.units.filter(u=>u.kind==='hero').length,minions:G.units.filter(u=>u.kind==='minion').length,T:G.T,net:!!G.net}})()`, c);
    assert.strictEqual(r.err, null, r.err);
    assert.ok(r.me && r.ai === false, 'the player hero is not AI');
    assert.strictEqual(r.heroes, 10);
    assert.ok(r.minions > 0, 'minions spawned');
    assert.ok(r.T > 59, 'game time advanced');
    assert.strictEqual(r.net, false);
  });
}

// ---------- 2. the match runner inside one room ----------
async function runner() {
  await test('match runner: two players, AI in the other seats, input and actions', () => {
    const c = makeContext();
    const SV = vm.runInContext('SV', c);
    const seats = SV.setup({ mode: 'classic', size: 5, lanes: 4, fog: true, night: true, speed: 1, theme: 'summer', diff: 'normal' },
      [{ pid: 'A', team: 0, hero: 'warden', lane: 'top', spell: 'flicker' }, { pid: 'B', team: 1, hero: 'warden', lane: 'bot', spell: 'heal' }]);
    assert.strictEqual(seats.length, 2);
    assert.strictEqual(JSON.stringify(seats.map(s => s.team)), '[0,1]');
    assert.notStrictEqual(seats[0].key, seats[1].key, 'two players never get the same hero');
    const g = vm.runInContext(`({heroes:G.units.filter(u=>u.kind==='hero').length,humans:G.units.filter(u=>u.kind==='hero'&&!u.ai).length,meInUnits:G.units.includes(G.me),net:G.net})`, c);
    assert.strictEqual(g.heroes, 10); assert.strictEqual(g.humans, 2); assert.strictEqual(g.meInUnits, false); assert.strictEqual(g.net, true);

    const A = () => vm.runInContext(`(()=>{const h=SV.byPid.get('A').h;return {x:h.x,y:h.y,gold:h.gold,items:h.items.map(i=>i.id),sp:h.sp,sr:h.sr.slice(),ai:h.ai}})()`, c);
    SV.delta();
    // standing still: the hero does not move
    for (let i = 0; i < 60; i++) SV.step(1 / 20);   // heroes start stacked and push apart first
    const a0 = A(); for (let i = 0; i < 40; i++) SV.step(1 / 20);
    const a1 = A(); assert.ok(Math.hypot(a1.x - a0.x, a1.y - a0.y) < 8, 'a player with no input stays put: ' + JSON.stringify([a0, a1]));
    // holding a direction moves the hero
    SV.input('A', { mx: 1, my: -1, atk: false, mode: null, auto: true });
    for (let i = 0; i < 40; i++) SV.step(1 / 20);
    const a2 = A(); assert.ok(Math.hypot(a2.x - a1.x, a2.y - a1.y) > 40 && a2.x > a1.x, 'the hero moved: ' + JSON.stringify([a1, a2]));
    SV.input('A', { mx: 0, my: 0 });
    // buying
    SV.act('A', { a: 'buy', id: 'vest' });
    const a3 = A(); assert.ok(a3.items.includes('vest'), 'bought an item'); assert.ok(a2.gold - a3.gold > 250, 'the vest cost its price');
    // a bad action is ignored
    SV.act('A', { a: 'buy', id: '__proto__' }); SV.act('A', { a: 'train', k: '__proto__' }); SV.act('A', { a: 'up', i: 99 }); SV.act('A', { a: 'cast', i: '0' }); SV.act('A', { a: 'nope' }); SV.act('nobody', { a: 'recall' });
    assert.strictEqual(JSON.stringify(A().items), JSON.stringify(a3.items));
    // a dropped player is played by AI, and comes back
    SV.setAI('A', true); assert.strictEqual(A().ai, true); SV.setAI('A', false); assert.strictEqual(A().ai, false);

    // run a stretch of the match and look at what is sent
    const kinds = {}; let bytes = 0, n = 0, targeted = 0;
    for (let i = 0; i < 1600; i++) {
      SV.step(1 / 20);
      const d = SV.delta(); bytes += d.snap.length; n++;
      for (const e of d.ev) { const k = Array.isArray(e) ? e[0] : e.e; kinds[k] = (kinds[k] || 0) + 1; if (!Array.isArray(e) && (e.to != null || e.tm != null)) targeted++ }
      JSON.parse(d.snap);
    }
    for (const k of ['h', 'a', 'd', 'b']) assert.ok(kinds[k] > 0, 'events of kind ' + k + ': ' + JSON.stringify(kinds));
    assert.ok(bytes / n < 4000, 'average update ' + Math.round(bytes / n) + ' bytes');
    const full = JSON.parse(SV.full());
    assert.ok(full.full === 1 && Object.keys(full.u.c).length > 20, 'a full copy has every unit');
    console.log('     events:', JSON.stringify(kinds), '· average update', Math.round(bytes / n), 'bytes · full copy', SV.full().length, 'bytes');
  });
}

// ---------- 3. the real server ----------

// a browser player: the real game scripts and js/net.js in a sandbox with a stand-in page
function browserClient(port, search) {
  const { makeStub } = require('../sandbox');
  const els = {}, errors = [];
  const el = id => els[id] || (els[id] = (() => { const e = makeStub(); e.hidden = id !== 'online' && id !== 'shop' ? false : true; e.innerHTML = ''; e.textContent = ''; return e })());
  const origin = 'http://127.0.0.1:' + port;
  const ctx = makeContext({ plain: true, globals: {
    WebSocket, URL, URLSearchParams,
    location: { protocol: 'http:', origin, host: '127.0.0.1:' + port, search: search || '', hash: '', href: origin + '/' + (search || ''), reload() {} },
    history: { replaceState() {} },
    console: { log() {}, warn() {}, error: (...a) => errors.push(a.map(String).join(' ')) },
    performance: { now: () => Number(process.hrtime.bigint() / 1000n) / 1000 },
  } });
  vm.runInContext('document.getElementById=__el', Object.assign(ctx, { __el: el }));
  vm.runInContext(require('fs').readFileSync(path.join(__dirname, '..', '..', 'js', 'net.js'), 'utf8'), ctx, { filename: 'net.js' });
  const run = code => vm.runInContext(code, ctx);
  // one animation frame, as the page's loop does it
  const frame = dt => { try { run(`if(G.running&&(!G.paused||G.net)){update(${dt}*(G.speedMul||1));hud(${dt})}draw()`) } catch (e) { errors.push('frame: ' + e.stack) } };
  return { ctx, run, frame, el, errors };
}

function startServer() {
  const p = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: Object.assign({}, process.env, { PORT: '0', HOST: '127.0.0.1', QUICK_WAIT_MS: '2500', TEST_CLOCK: '1', ACCOUNTS_MEMORY: '1', TEST_SEED: process.env.TEST_SEED || '1' }), stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  p.log = () => log;
  p.ready = new Promise((res, rej) => {
    const timer = setTimeout(() => rej(new Error('server did not listen\n' + log)), 20000);
    const take = d => {
      log += d;
      const m = log.match(/:(\d+)\s*$/m);
      if (!m) return;
      clearTimeout(timer);
      p.port = +m[1];
      p.stdout.off('data', take);
      p.stdout.on('data', x => { log += x });
      res(p.port);
    };
    p.stdout.on('data', take);
    p.stderr.on('data', d => { log += d });
  });
  return p;
}
// ask the room to advance by simulated steps, then let the socket deliver them
async function ticks(client, n) { client.send({ t: 'tick', n }); await sleep(5) }
function get(port, p) { return new Promise((res, rej) => http.get({ host: '127.0.0.1', port, path: p }, r => { const chunks = []; r.on('data', d => { chunks.push(d) }); r.on('end', () => res({ status: r.statusCode, headers: r.headers, body: Buffer.concat(chunks).toString('utf8') })) }).on('error', rej)) }

// a test player: keeps the latest room info, builds the world from the updates, and records events
class Client {
  constructor(port, name) { this.port = port; this.name = name; this.msgs = []; this.units = new Map(); this.events = []; this.snaps = 0; this.fulls = 0 }
  open() {
    return new Promise((res, rej) => {
      this.ws = new WebSocket(`ws://127.0.0.1:${this.port}/ws`, { perMessageDeflate: true });
      this.ws.on('open', res); this.ws.on('error', rej);
      this.ws.on('message', raw => {
        const m = JSON.parse(raw); this.msgs.push(m);
        if (m.t === 'joined') { this.code = m.code; this.pid = m.pid; this.catalog = m.catalog }
        if (m.t === 'room') {
          this.room = m;
          // the loading screen: a seated test player is ready at once
          const mine = m.players.find(p => p.pid === this.pid);
          if (m.state === 'loading' && mine && (mine.team === 0 || mine.team === 1) && !mine.ready && !this.readied) { this.readied = true; this.send({ t: 'ready' }) }
          if (m.state !== 'loading') this.readied = false;
        }
        if (m.t === 'start') { this.start = m; this.units.clear(); this.ready = false }
        if (m.t === 's') {
          this.snaps++; const s = m.s;
          if (s.full) { this.fulls++; this.units.clear(); this.ready = true }
          if (!this.ready) return;
          if (s.u) { for (const id in s.u.c) this.units.set(+id, Object.assign(this.units.get(+id) || {}, s.u.c[id])); for (const id of s.u.rm) this.units.delete(id) }
          for (const e of m.e) this.events.push(e);
        }
      });
    });
  }
  send(o) { this.ws.send(JSON.stringify(o)) }
  async until(f, ms = 12000, what = 'a message') { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error(this.name + ' waited for ' + what); await sleep(20) } }
  me() { return this.start && this.units.get(this.start.you) }
  close() { this.ws.close() }
}

async function server() {
  const srv = startServer();
  let port;
  try {
    port = await srv.ready;
    for (let i = 0; i < 100; i++) { try { if ((await get(port, '/health')).status === 200) break } catch (e) {} await sleep(50) }

    await test('server: serves the game and nothing else', async () => {
      assert.strictEqual((await get(port, '/')).status, 200);
      assert.ok((await get(port, '/index.html')).body.includes('js/net.js'));
      assert.strictEqual((await get(port, '/js/net.js')).status, 200);
      for (const p of ['/server/room.js', '/server/package.json', '/README.md', '/.git/config', '/js/../server/server.js', '/%2e%2e/etc/passwd', '/tools/'])
        assert.strictEqual((await get(port, p)).status, 404, p);
      const tag = process.pid + '-' + Date.now();
      const probe = path.join(__dirname, '../../assets/heroes/portraits/_probe-' + tag + '.webp');
      const monster = path.join(__dirname, '../../assets/monsters/_probe-' + tag + '.webp');
      const tiny = Buffer.from('UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=', 'base64');
      fs.mkdirSync(path.dirname(probe), { recursive: true });
      fs.mkdirSync(path.dirname(monster), { recursive: true });
      fs.writeFileSync(probe, tiny);
      fs.writeFileSync(monster, tiny);
      try {
        const art = await get(port, '/assets/heroes/portraits/_probe-' + tag + '.webp');
        assert.strictEqual(art.status, 200);
        assert.strictEqual(art.headers['content-type'], 'image/webp');
        assert.match(art.headers['cache-control'], /max-age=604800/);
        const mob = await get(port, '/assets/monsters/_probe-' + tag + '.webp');
        assert.strictEqual(mob.status, 200);
        assert.strictEqual(mob.headers['content-type'], 'image/webp');
        assert.match(mob.headers['cache-control'], /max-age=604800/);
      } finally { fs.unlinkSync(probe); fs.unlinkSync(monster); }
    });

    await test('server: ui art is served as image/webp', async () => {
      for (const name of ['lobby-bg.webp', 'logo-crest.webp', 'btn-battle-bg.webp', 'btn-online-bg.webp', 'card-heroes-bg.webp', 'card-practice-bg.webp']) {
        const ui = await get(port, '/assets/ui/' + name);
        assert.strictEqual(ui.status, 200, name);
        assert.strictEqual(ui.headers['content-type'], 'image/webp', name);
      }
    });

    const A = new Client(port, 'A'), B = new Client(port, 'B'), C = new Client(port, 'C');
    await test('server: create a room, others join with its code', async () => {
      await A.open(); A.send({ t: 'create', name: 'Ann', pub: false });
      await A.until(() => A.room, 12000, 'the room');
      assert.match(A.code, /^[A-Z0-9]{5}$/); assert.strictEqual(A.room.host, A.pid);
      await B.open(); B.send({ t: 'join', code: A.code.toLowerCase(), name: 'Ben<script>' });
      await C.open(); C.send({ t: 'join', code: 'ZZZZZ', name: 'Cat' });
      await C.until(() => C.msgs.some(m => m.t === 'err' && m.code === 'noroom'), 12000, 'a no-room error');
      C.send({ t: 'join', code: A.code, name: 'Cat' });
      await A.until(() => A.room.players.length === 3, 12000, 'three players');
      const names = A.room.players.map(p => p.name);
      assert.ok(names.includes('Benscript'), 'names are cleaned: ' + names);
      assert.deepStrictEqual(A.room.players.map(p => p.team).sort(), [0, 0, 1], 'new players are spread over the teams');
      assert.ok(A.catalog.heroes.length === 50 && A.catalog.modes.includes('classic') && !A.catalog.modes.includes('brawl'));
    });

    await test('server: every hero portrait and sprite is served as image/webp', async () => {
      assert.strictEqual(A.catalog.heroes.length, 50);
      for (const k of A.catalog.heroes) {
        for (const kind of ['portraits', 'sprites']) {
          const art = await get(port, '/assets/heroes/' + kind + '/' + k + '.webp');
          assert.strictEqual(art.status, 200, k + ' ' + kind);
          assert.strictEqual(art.headers['content-type'], 'image/webp', k + ' ' + kind);
          assert.ok(art.body.startsWith('RIFF'), k + ' ' + kind + ' is not a webp');
        }
      }
    });

    await test('server: picks, the same hero twice is refused, only the host starts', async () => {
      A.send({ t: 'pick', team: 0, hero: 'warden', lane: 'top' });
      await A.until(() => { const me = A.room && A.room.players.find(p => p.pid === A.pid); return me && me.hero === 'warden' }, 12000, 'A to hold warden');
      B.send({ t: 'pick', team: 1, hero: 'warden', lane: 'bot' });
      await B.until(() => B.msgs.some(m => m.t === 'err' && /already picked/.test(m.m)), 12000, 'a refusal');
      B.send({ t: 'pick', team: 1, hero: B.catalog.heroes[3], lane: 'bot', spell: 'heal' });
      C.send({ t: 'pick', team: -1 });   // C watches
      B.send({ t: 'opts', opts: { diff: 'hard' } });   // not the host: ignored
      A.send({ t: 'opts', opts: { diff: 'easy', theme: 'snow', mode: 'bogus' } });
      await A.until(() => A.room.opts.theme === 'snow' && A.room.players.find(p => p.pid === B.pid).hero === B.catalog.heroes[3] && A.room.players.find(p => p.pid === C.pid).team === -1, 12000, 'the picks');
      assert.strictEqual(A.room.opts.diff, 'easy'); assert.strictEqual(A.room.opts.mode, 'classic');
      B.send({ t: 'start' });
      B.send({ t: 'ping', c: 7 });
      await B.until(() => B.msgs.some(m => m.t === 'pong' && m.c === 7), 8000, 'the server to handle a non-host start');
      assert.ok(!B.start, 'only the host can start');
      A.send({ t: 'start' });
      await A.until(() => A.start && B.start && C.start, 15000, 'the start');
      assert.ok(A.start.you > 0 && B.start.you > 0 && A.start.you !== B.start.you); assert.strictEqual(C.start.you, 0, 'a watcher has no hero');
    });

    await test('server: every player gets the world, and their own hero', async () => {
      for (let i = 0; i < 8 && !(A.ready && A.snaps > 20 && B.snaps > 20 && C.snaps > 20); i++) await ticks(A, 8);
      await Promise.all([A, B, C].map(c => c.until(() => c.ready && c.snaps > 20, 15000, 'updates')));
      for (const c of [A, B, C]) assert.strictEqual(c.fulls, 1, c.name + ' got one full copy first');
      const a = A.me(), b = B.me();
      assert.ok(a && a.key === 'warden' && a.team === 0 && a.ai === false, 'A has their hero');
      assert.ok(b && b.key === B.catalog.heroes[3] && b.team === 1 && b.ai === false, 'B has their hero');
      assert.strictEqual([...A.units.values()].filter(u => u.kind === 'hero').length, 10, 'ten heroes, AI in the empty seats');
      assert.ok(A.room.state === 'match');
    });

    await test('server: input moves a hero, and everyone sees it', async () => {
      const x0 = A.me().x, y0 = A.me().y;
      A.send({ t: 'in', mx: 1, my: -1, atk: false, mode: null, auto: true });
      for (let i = 0; i < 16; i++) {
        await ticks(A, 5);
        const a = A.me();
        if (a && Math.hypot(a.x - x0, a.y - y0) > 30 && a.x > x0) break;
      }
      A.send({ t: 'in', mx: 0, my: 0, atk: false, mode: null, auto: true });
      await ticks(A, 2);
      await A.until(() => {
        const a = A.me(), seen = B.units.get(A.start.you);
        return a && seen && Math.hypot(a.x - x0, a.y - y0) > 30 && a.x > x0 && Math.abs(seen.x - a.x) < 30 && Math.abs(seen.y - a.y) < 30;
      }, 15000, 'the move to reach everyone');
      const a = A.me(), seen = B.units.get(A.start.you);
      assert.ok(Math.hypot(a.x - x0, a.y - y0) > 30 && a.x > x0, `moved from ${x0},${y0} to ${a.x},${a.y}`);
      assert.ok(Math.abs(seen.x - a.x) < 30 && Math.abs(seen.y - a.y) < 30, 'B sees A where A is');
    });

    await test('server: buying is done by the server, and the private message goes to the buyer only', async () => {
      const g0 = A.me().gold;
      A.send({ t: 'act', a: 'buy', id: 'vest' });
      await A.until(() => (A.me().items || []).some(i => i[0] === 'vest'), 10000, 'the item');
      assert.ok(A.me().gold < g0);
      const flA = A.events.filter(e => e.e === 'fl').length;
      A.send({ t: 'act', a: 'ward', x: 0, y: 0 });   // too far: placed at the hero instead
      await A.until(() => A.events.filter(e => e.e === 'fl').length > flA, 10000, 'the ward message');
      assert.ok(A.events.some(e => e.e === 'fl' && e.s === 'Ward placed'));
      assert.ok(!B.events.some(e => e.e === 'fl' && e.s === 'Ward placed'), 'B does not see A\'s message');
      A.send({ t: 'act', a: 'chat', m: '<img src=x>' });   // not one of the set phrases: dropped
      A.send({ t: 'act', a: 'ping', x: 500, y: 500 });
      await A.until(() => A.events.some(e => e.e === 'pg'), 10000, 'the ping');
      await ticks(B, 2);
      assert.ok(!B.events.some(e => e.e === 'pg'), 'a ping is for the pinger\'s team only');
      assert.ok(!A.events.some(e => e.e === 'ch' && /img/.test(e.m)), 'free text chat is dropped');
    });

    await test('server: a player who drops is played by AI, and takes the hero back on return', async () => {
      const pid = A.pid, code = A.code, seat = A.start.you;
      A.close();
      await sleep(80);
      for (let i = 0; i < 12; i++) { await ticks(B, 2); const u = B.units.get(seat); if (u && u.ai === true) break }
      await B.until(() => { const u = B.units.get(seat); return u && u.ai === true }, 15000, 'the AI to take over');
      assert.ok(!B.room.players.find(p => p.pid === pid).online);
      const A2 = new Client(port, 'A2'); await A2.open(); A2.send({ t: 'join', code, pid, name: 'Ann' });
      for (let i = 0; i < 15 && !(A2.start && A2.ready && A2.snaps > 3); i++) { await sleep(30); await ticks(B, 2) }
      await A2.until(() => A2.start && A2.ready && A2.snaps > 3, 15000, 'the match');
      assert.strictEqual(A2.start.you, seat, 'the same hero');
      await B.until(() => B.units.get(seat).ai === false, 15000, 'the player to take over again');
      assert.strictEqual(A2.room.host, B.pid, 'the host moved to a player who stayed');
      // someone new watches
      const D = new Client(port, 'D'); await D.open(); D.send({ t: 'join', code, name: 'Dee' });
      for (let i = 0; i < 15 && !(D.start && D.ready); i++) { await sleep(30); await ticks(B, 2) }
      await D.until(() => D.start && D.ready, 15000, 'the match');
      assert.strictEqual(D.start.you, 0);
      A2.close(); D.close();
    });

    await test('server: rooms do not leak between each other', async () => {
      const E = new Client(port, 'E'); await E.open(); E.send({ t: 'create', name: 'Eve', pub: false });
      await E.until(() => E.room, 12000, 'a room');
      assert.notStrictEqual(E.code, A.code);
      assert.strictEqual(E.room.players.length, 1);
      E.send({ t: 'act', a: 'buy', id: 'vest' });  // no match in this room: nothing happens
      await sleep(200); assert.ok(!E.msgs.some(m => m.t === 's'));
      E.close();
    });


    await test('browser: two players create and join from the page, play, buy and see each other', async () => {
      const P = browserClient(port, '');
      P.run(`showOnline();NET.connect(()=>NET.send({t:'create',name:'Pat',pub:false}))`);
      for (let i = 0; i < 100 && !P.run('NET.room'); i++) await sleep(20);
      const code = P.run('NET.code'); assert.match(code, /^[A-Z0-9]{5}$/);
      assert.ok(P.el('onBody').innerHTML.includes(code), 'the room screen shows the code');
      assert.ok(P.el('onBody').innerHTML.includes('?room=' + code), 'and the link');
      const Q = browserClient(port, '?room=' + code.toLowerCase());   // opening the link joins the room
      for (let i = 0; i < 100 && !(P.run('NET.room') && P.run('NET.room.players.length') === 2); i++) await sleep(20);
      assert.strictEqual(P.run('NET.room.players.length'), 2);
      P.run(`NET.send({t:'pick',team:0,hero:'warden',lane:'mid'})`);
      Q.run(`NET.send({t:'pick',team:1,hero:HEROES.bastion?'bastion':Object.keys(HEROES)[2],lane:'mid'})`);
      for (let i = 0; i < 100 && !P.el('onBody').innerHTML.includes('Start match'); i++) await sleep(20);
      P.run(`NET.send({t:'start'})`);
      for (let i = 0; i < 80 && !(P.run('G.running') && Q.run('G.running')); i++) { P.run(`NET.send({t:'tick',n:2})`); await sleep(15); P.frame(1 / 60); Q.frame(1 / 60) }
      assert.ok(P.run('G.running && G.net') && Q.run('G.running && G.net'), 'both are in the match');
      assert.strictEqual(P.run('G.me.key'), 'warden'); assert.strictEqual(P.run('G.me.team'), 0); assert.strictEqual(Q.run('G.me.team'), 1);
      assert.strictEqual(P.run(`G.units.filter(u=>u.kind==='hero').length`), 10);
      assert.ok(P.run(`G.units.some(u=>u.kind==='tower')`), 'towers arrived');
      // run frames for a while with the player holding right
      const px = P.run('G.me.x'), seat = P.run('NET.you');
      P.run('input.joy.x=1;input.joy.y=-1');
      for (let i = 0; i < 40; i++) { P.frame(1 / 60); P.run(`NET.send({t:'tick',n:3})`); await sleep(20); Q.frame(1 / 60) }
      P.run('input.joy.x=0;input.joy.y=0');
      for (let i = 0; i < 8; i++) { P.frame(1 / 60); P.run(`NET.send({t:'tick',n:2})`); await sleep(20); Q.frame(1 / 60) }
      const nx = P.run('G.me.x');
      assert.ok(nx - px > 20, `the hero moved on the player's screen: ${px} -> ${nx}`);
      const seen = Q.run(`G.units.find(u=>u.nid===${seat}) || [...NET.U.entries()].find(([n])=>n===${seat})[1]`);
      assert.ok(Math.abs(seen.x - nx) < 40, 'the other player sees it too');
      // buy through the page's own buy function
      assert.strictEqual(P.run(`buy(G.me,'vest')`), true, 'the button sees the buy as allowed');
      for (let i = 0; i < 80 && !P.run(`G.me.items.some(i=>i.id==='vest')`); i++) { P.run(`NET.send({t:'tick',n:1})`); await sleep(15); P.frame(1 / 60) }
      assert.ok(P.run(`G.me.items.some(i=>i.id==='vest')`), 'the item arrived');
      assert.ok(P.run(`G.me.items[0].n && G.me.items[0].cost`), 'items are real item objects');
      assert.ok(!Q.run(`G.me.items.some(i=>i.id==='vest')`), 'only the buyer got it');
      // a watcher sees the match without a hero of their own
      const W = browserClient(port, '?room=' + code);
      for (let i = 0; i < 80 && !W.run('NET.started'); i++) { P.run(`NET.send({t:'tick',n:2})`); await sleep(15); W.frame(1 / 60) }
      assert.ok(W.run('NET.started && NET.spectate && !!G.me'), 'the watcher has the world');
      W.run('enterMatch()'); W.frame(1 / 60);
      assert.ok(W.run('G.running'));
      // leaving goes back to the lobby
      for (const c of [P, Q, W]) c.run('NET.ws&&NET.ws.close()');
      const errs = [...P.errors, ...Q.errors, ...W.errors];
      assert.deepStrictEqual(errs, [], 'page errors:\n' + errs.slice(0, 5).join('\n'));
    });

    await test('browser: a fast match (double speed) shows fights, damage and deaths without page errors', async () => {
      const P = browserClient(port, '');
      P.run(`NET.connect(()=>NET.send({t:'create',name:'Solo',pub:false}))`);
      for (let i = 0; i < 100 && !P.run('NET.room'); i++) await sleep(20);
      P.run(`NET.send({t:'opts',opts:{mode:'custom',size:5,lanes:4,speed:2}});NET.send({t:'pick',team:0,hero:'warden',lane:NET.room.lanes[0]})`);
      await sleep(200);
      P.run(`NET.send({t:'pick',lane:NET.room.lanes[0]});NET.send({t:'start'})`);
      for (let i = 0; i < 200 && !P.run('G.running'); i++) await sleep(25);
      const t0 = Date.now();
      let steps = 0;
      while (P.run('G.running') && steps < 5000 && Date.now() - t0 < 150000) {
        const before = P.run('NET.serverT||0');
        P.run(`NET.send({t:'tick',n:8})`);
        const goal = before + 0.25;
        for (let w = 0; w < 40 && !(P.run('NET.serverT||0') >= goal); w++) await sleep(15);
        P.frame(1 / 60);
        steps += 8;
        if (P.run(`(NET.seen.d||0)>0 && (NET.seen.h||0)>20 && (NET.seen.fd||0)>0`)) break;
      }
      const seen = P.run('JSON.stringify(NET.seen)');
      assert.ok(P.run(`(NET.seen.h||0)>20 && (NET.seen.d||0)>0`), 'fights reached the page: ' + seen);
      assert.ok(P.run(`G.units.some(u=>u.hitT>0)`), 'hits were shown on units');
      console.log('     page saw', seen, 'in', Math.round((Date.now() - t0) / 1000), 's');
      P.run('NET.ws&&NET.ws.close()');
      assert.deepStrictEqual(P.errors, [], 'page errors:\n' + P.errors.slice(0, 5).join('\n'));
    });

    await test('quick match: players land in the same open lobby, never in a friends-only one', async () => {
      const X = new Client(port, 'X'); await X.open(); X.send({ t: 'create', name: 'Xan', pub: false });
      await X.until(() => X.room, 12000, 'a room');
      assert.strictEqual(X.room.pub, false); assert.strictEqual(X.room.startIn, 0, 'a friends-only lobby has no countdown');
      const Q1 = new Client(port, 'Q1'), Q2 = new Client(port, 'Q2');
      await Q1.open(); Q1.send({ t: 'quick', name: 'Quinn' });
      await Q1.until(() => Q1.room, 12000, 'a room');
      assert.notStrictEqual(Q1.code, X.code, 'not placed in the friends-only lobby');
      assert.ok(Q1.room.pub && Q1.room.startIn > 0, 'an open lobby counts down');
      await Q2.open(); Q2.send({ t: 'quick', name: 'Quill' });
      await Q2.until(() => Q2.room, 12000, 'a room');
      assert.strictEqual(Q2.code, Q1.code, 'the second quick match player joins the first');
      assert.deepStrictEqual(Q2.room.players.map(p => p.team).sort(), [0, 1], 'one on each team');
      Q1.send({ t: 'pick', hero: 'warden', lane: 'top' });   // Q2 picks nothing: a hero is picked for them
      // the countdown is armed; a test tick lets it run out without waiting on the wall clock
      await Q1.until(() => Q1.room && Q1.room.startIn > 0, 8000, 'the countdown');
      Q1.send({ t: 'tick', n: 1 });
      await Promise.all([Q1, Q2].map(c => c.until(() => c.start && c.ready, 15000, 'the match to start by itself')));
      await ticks(Q1, 6);
      assert.ok(Q1.start.you > 0 && Q2.start.you > 0);
      await Q1.until(() => Q1.me() && Q1.units.get(Q2.start.you), 15000, 'both heroes');
      assert.strictEqual(Q1.me().key, 'warden');
      const q2 = Q1.units.get(Q2.start.you);
      assert.ok(q2.key && q2.key !== 'warden' && q2.ai === false, 'Q2 got a free hero of their own');
      assert.strictEqual([...Q1.units.values()].filter(u => u.kind === 'hero').length, 10);
      // a third quick match player is not put into a match being played: they get the open lobby X opens
      X.send({ t: 'opts', opts: { pub: true } });
      await X.until(() => X.room.pub && X.room.startIn > 0, 12000, 'the lobby to open');
      const Q3 = new Client(port, 'Q3'); await Q3.open(); Q3.send({ t: 'quick', name: 'Quentin' });
      await Q3.until(() => Q3.room, 12000, 'a room');
      assert.strictEqual(Q3.code, X.code, 'placed in the lobby that was opened');
      // the host closes it again, and the countdown stops
      X.send({ t: 'opts', opts: { pub: false } });
      await X.until(() => !X.room.pub && X.room.startIn === 0, 12000, 'the lobby to close');
      // more time from the host
      X.send({ t: 'opts', opts: { pub: true } });
      await X.until(() => X.room.pub && X.room.startIn > 0, 12000, 'the lobby to open');
      const before = X.room.startIn; X.send({ t: 'wait' });
      await X.until(() => X.room.startIn > before + 20000, 12000, 'more time');
      for (const c of [X, Q1, Q2, Q3]) c.close();
    });

    await test('browser: the Quick match button puts the page in an open lobby with a countdown', async () => {
      const P = browserClient(port, '');
      P.run(`showOnline()`);
      assert.ok(P.el('onBody').innerHTML.includes('data-on="quick"'), 'the Quick match button is shown');
      P.run(`NET.connect(()=>NET.send({t:'quick',name:'Pia'}))`);
      for (let i = 0; i < 100 && !P.run('NET.room'); i++) await sleep(20);
      const html = P.el('onBody').innerHTML;
      assert.ok(/Match starts in 0:0\d/.test(html), 'the countdown shows');
      assert.ok(html.includes('Quick match players can join') && html.includes('Start now'), 'the host can close the lobby or start now');
      P.run('NET.ws&&NET.ws.close()');
      assert.deepStrictEqual(P.errors, []);
    });

    await test('server: two spells are validated, and casting slot 2 is online', async () => {
      const P = new Client(port, 'Hex'); await P.open();
      P.send({ t: 'create', name: 'Hex', pub: false });
      await P.until(() => P.room, 12000, 'a room');
      assert.ok(P.catalog.spells.includes('ignite') && P.catalog.spells.includes('barrier') && P.catalog.spells.includes('smite'));
      P.send({ t: 'pick', team: 0, hero: 'warden', lane: 'top', spells: ['hush', 'hush'], spell: 'flicker' });
      await P.until(() => { const me = P.room.players.find(p => p.pid === P.pid); return me && me.spells && me.spells[0] === 'hush' && me.spells[1] !== 'hush' }, 12000, 'a distinct pair');
      P.send({ t: 'pick', spell: 'sprint' });
      await P.until(() => { const me = P.room.players.find(p => p.pid === P.pid); return me && me.spell === 'sprint' && me.spells[0] === 'sprint' && me.spells[1] !== 'sprint' }, 12000, 'old spell field as slot 1');
      P.send({ t: 'pick', spells: ['nope', 'barrier'] });
      await P.until(() => { const me = P.room.players.find(p => p.pid === P.pid); return me && me.spells[0] !== 'nope' && me.spells[1] === 'barrier' && me.spells[0] !== me.spells[1] }, 12000, 'an unknown spell rejected');
      P.send({ t: 'pick', spells: ['flicker', 'barrier'] });
      await P.until(() => { const me = P.room.players.find(p => p.pid === P.pid); return me && me.spells[0] === 'flicker' && me.spells[1] === 'barrier' }, 12000, 'the chosen pair');
      P.send({ t: 'start' });
      await ticks(P, 6);
      await P.until(() => P.ready && P.me() && P.me().spells, 15000, 'the match');
      assert.deepStrictEqual(P.me().spells, ['flicker', 'barrier']);
      const sh0 = P.me().sh || 0;
      P.send({ t: 'act', a: 'spell', slot: 1, dir: [1, 0] });
      await P.until(() => P.me().spellCds && P.me().spellCds[1] > 0, 10000, 'slot 2 cooldown');
      assert.ok(!(P.me().spellCds[0] > 0), 'slot 1 stayed ready');
      assert.ok((P.me().sh || 0) > sh0, 'the shield arrived');
      assert.ok(P.events.some(e => Array.isArray(e) && e[0] === 's'), 'remote clients still get the spell sound event');
      P.close();
      const Q = browserClient(port, '');
      Q.run(`showOnline();NET.connect(()=>NET.send({t:'create',name:'Slot',pub:false}))`);
      for (let i = 0; i < 100 && !Q.run('NET.room'); i++) await sleep(20);
      const lobby = Q.el('onBody').innerHTML;
      assert.ok(lobby.includes('Spell 1') && lobby.includes('Spell 2') && lobby.includes('data-slot="1"'), 'the lobby picks two spells');
      Q.run(`NET.send({t:'pick',team:0,hero:'warden',lane:'top',spells:['flicker','barrier']});NET.send({t:'start'})`);
      for (let i = 0; i < 160 && !Q.run('G.running && G.me && G.me.spells && G.me.spells[1]==="barrier"'); i++) { if (i % 4 === 3) Q.run(`NET.send({t:'tick',n:1})`); await sleep(25); Q.frame(1 / 60) }
      assert.ok(Q.run('G.running'), 'the page entered the match: ' + Q.errors.join('\n'));
      const sh1 = Q.run('G.me.sh');
      assert.strictEqual(Q.run('castSpell(G.me,null,1)'), true, 'the button treats slot 2 as ready');
      for (let i = 0; i < 100 && !Q.run('G.me.spellCds && G.me.spellCds[1] > 0'); i++) { await sleep(20); Q.frame(1 / 60) }
      assert.ok(Q.run('G.me.spellCds[1] > 0 && !(G.me.spellCds[0] > 0)'), 'the page shows slot 2 on cooldown only');
      assert.ok(Q.run('G.me.sh') > sh1, 'barrier landed through the page');
      Q.run('NET.ws&&NET.ws.close()');
      assert.deepStrictEqual(Q.errors, [], 'page errors:\n' + Q.errors.slice(0, 5).join('\n'));
    });

    B.close(); C.close();
    await sleep(200);
    assert.ok(!/step failed|Error/.test(srv.log()), 'the server logged an error:\n' + srv.log());
  } finally { srv.kill() }
}

async function spellSlots() {
  const opts = { mode: 'classic', size: 5, lanes: 4, fog: true, night: true, speed: 1, theme: 'summer', diff: 'normal' };
  await test('two spell slots: old spell field, duplicates, and casting slot 2', () => {
    const c = makeContext();
    const SV = vm.runInContext('SV', c);
    SV.setup(opts, [
      { pid: 'A', team: 0, hero: 'warden', lane: 'top', spell: 'sprint' },
      { pid: 'B', team: 1, hero: 'lancer', lane: 'bot', spells: ['ignite', 'ignite'] },
    ]);
    const read = pid => vm.runInContext(`(()=>{const h=SV.byPid.get('${pid}').h;return {spell:h.spell,spells:h.spells.slice(),cds:h.spellCds.slice(),sh:h.sh,sprint:h.sprintT||0}})()`, c);
    const A = read('A'), B = read('B');
    assert.strictEqual(JSON.stringify(A.spells), '["sprint","heal"]', 'a lone spell is slot 1, and slot 2 differs');
    assert.strictEqual(A.spell, 'sprint');
    assert.strictEqual(B.spells[0], 'ignite');
    assert.notStrictEqual(B.spells[0], B.spells[1], 'the two spells must differ');
    assert.ok(vm.runInContext(`!!SPELLS[${JSON.stringify(B.spells[1])}]`, c), 'slot 2 is a real spell');
    SV.delta();
    SV.act('B', { a: 'spell', slot: 1 });
    const B2 = read('B');
    assert.ok(B2.cds[1] > 0, 'slot 2 went on cooldown');
    assert.strictEqual(B2.cds[0], 0, 'slot 1 stayed ready');
    SV.act('A', { a: 'spell' });
    const A2 = read('A');
    assert.ok(A2.cds[0] > 0 && A2.sprint > 0, 'a spell action with no slot casts slot 1');
    assert.strictEqual(A2.cds[1], 0);
    const sh0 = read('A').sh;
    vm.runInContext(`bindSpells(SV.byPid.get('A').h,'flicker','barrier');SV.byPid.get('A').h.spellCds=[0,0]`, c);
    SV.act('A', { a: 'spell', slot: 1, dir: [1, 0] });
    const A3 = read('A');
    assert.ok(A3.sh > sh0, 'barrier on slot 2 added a shield: ' + A3.sh + ' from ' + sh0);
    assert.ok(A3.cds[1] > 0 && A3.cds[0] === 0, 'only slot 2 is on cooldown');
    const ev = SV.delta().ev;
    assert.ok(ev.some(e => Array.isArray(e) && e[0] === 's'), 'a spell cast is still a sound event');
    // a bad slot index is slot 1, and an unknown spell name never sticks
    vm.runInContext(`SV.byPid.get('A').h.spellCds=[0,0];SV.byPid.get('A').h.spellCd=0`, c);
    SV.act('A', { a: 'spell', slot: 9 });
    assert.ok(read('A').cds[0] > 0 && read('A').cds[1] === 0, 'slot 9 casts slot 1');
  });

  await test('single-player castSpell(h, dir, slot) leaves the other cooldown alone', () => {
    const c = makeContext({ plain: true });
    const r = vm.runInContext(`(()=>{
      setupMatch(Object.assign({},matchOpts,{mode:'duel',hero:'warden',lane:'upm'}));
      bindSpells(G.me,'flicker','barrier'); G.me.spellCds=[0,0]; G.me.spellCd=0;
      const sh0=G.me.sh, x0=G.me.x;
      const ok=castSpell(G.me,null,1);
      const moved=castSpell(G.me,[1,0],0);
      return {ok,moved,cds:G.me.spells&&G.me.spellCds.slice(),sh:G.me.sh,sh0,x:G.me.x,x0,spell:G.me.spell,n:Object.keys(SPELLS).length};
    })()`, c);
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.moved, true);
    assert.ok(r.cds[0] > 0 && r.cds[1] > 0, 'each slot has its own cooldown');
    assert.notStrictEqual(r.cds[0], r.cds[1]);
    assert.ok(r.sh > r.sh0, 'barrier shield');
    assert.ok(r.x > r.x0, 'flicker moved');
    assert.strictEqual(r.spell, 'flicker');
    assert.ok(r.n >= 11, 'new spells are in the catalog: ' + r.n);
  });
}

(async () => {
  await singlePlayer();
  await runner();
  await spellSlots();
  await server();
  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exit(failed ? 1 : 0);
})();
