// The Ascent (ten levels), daily missions and achievements: rules in js/ascent.js, wired into the profile in js/meta.js.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { makeContext } = require('../sandbox');

let failed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); console.log(`ok   ${name} (${Date.now() - t0} ms)`) }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e && e.stack || e}`) }
}
// the rules file alone, as a browser loads it
function rules() {
  const c = vm.createContext({ window: {} });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'ascent.js'), 'utf8') + ';globalThis.A=Ascent', c);
  return c.A;
}
const A = rules();
const battle = o => Object.assign({ game: true, win: false, td: 0, towers: 0, hero: 'warden', role: 'Tank', mvp: false, mast: 15, mastMax: 15, five: true }, o);
const DAY = '2026-12-19';
const J = x => JSON.parse(JSON.stringify(x));

test('ten levels, each with one goal, a coin reward and a title', () => {
  assert.strictEqual(A.LEVELS.length, 10);
  assert.strictEqual(A.MAX, 10);
  const names = new Set();
  A.LEVELS.forEach((l, i) => {
    assert.ok(l.n && l.goal && l.need > 0 && l.coins > 0, 'level ' + (i + 1));
    names.add(l.n);
    if (i) assert.ok(l.coins > A.LEVELS[i - 1].coins, 'rewards grow: level ' + (i + 1));
  });
  assert.strictEqual(names.size, 10);
  assert.strictEqual(A.LEVELS[9].n, 'Ascended');
  assert.deepStrictEqual(A.ROMAN.length, 10);
});

test('a new player starts on level 1, and a finished battle completes it', () => {
  const s = A.norm(undefined);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s)), { done: 0, p: 0, heroes: [] });
  assert.strictEqual(A.title(s), '');
  const r = A.apply(s, battle());
  assert.strictEqual(r.s.done, 1);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(r.up)), { i: 0, n: 'Recruit', coins: 100 });
  assert.strictEqual(A.title(r.s), 'Recruit');
});

test('one game moves you up at most one level, and extra progress does not carry over', () => {
  let s = A.norm({});
  s = A.apply(s, battle({ td: 30, win: true })).s; // level 1 done; the 30 takedowns do not count for level 2
  assert.strictEqual(s.done, 1);
  assert.strictEqual(s.p, 0);
  let r = A.apply(s, battle({ td: 3 }));
  assert.strictEqual(r.s.p, 3);
  assert.strictEqual(r.gained, 3);
  assert.strictEqual(r.up, null);
  r = A.apply(r.s, battle({ td: 12 }));
  assert.strictEqual(r.s.done, 2);
  assert.strictEqual(r.s.p, 0);
});

test('the whole climb: each goal counts only what it asks for', () => {
  let s = A.norm({}), coins = 0;
  const go = (ev, expectUp) => { const r = A.apply(s, ev); s = r.s; if (r.up) coins += r.up.coins; assert.strictEqual(!!r.up, expectUp, JSON.stringify(ev) + ' at level ' + (s.done)); };
  go(battle(), true);                                        // 1 Recruit
  go(battle({ td: 5 }), true);                               // 2 Squire
  go(battle({ win: true }), false); go(battle(), false); go(battle({ win: true }), true); // 3 Skirmisher: 2 wins
  go(battle({ win: true, td: 20 }), false);                   // 4 Strategist wants a War Table game
  go({ wt: true, wttop: false }, false);
  go({ wt: true, wttop: true }, true);
  go(battle({ towers: 3 }), false); go(battle({ towers: 2 }), true); // 5 Vanguard: 5 towers
  go(battle({ hero: 'warden' }), false); go(battle({ hero: 'warden' }), false); // 6 Champion: 3 different heroes
  assert.deepStrictEqual(J(s.heroes), ['warden']);
  go(battle({ hero: 'lancer' }), false); go(battle({ hero: 'mystic' }), true);
  assert.deepStrictEqual(J(s.heroes), []);
  go(battle({ win: true }), false); go(battle({ mvp: true }), true); // 7 Warlord
  for (let i = 0; i < 9; i++) go(battle({ mast: 15 }), false);       // 8 Master: 150 points
  go(battle({ mast: 15 }), true);
  for (let i = 0; i < 3; i++) go(battle({ win: true }), false);       // 9 Conqueror: 4 wins
  go(battle({ win: true }), true);
  go(battle({ win: true, td: 9 }), false);                            // 10 Ascended: a 5v5 win with 10+ takedowns
  go(battle({ win: false, td: 15 }), false);
  go(battle({ win: true, td: 15, five: false }), false);
  go(battle({ win: true, td: 10 }), true);
  assert.strictEqual(s.done, 10);
  assert.strictEqual(A.cur(s), null);
  assert.strictEqual(A.title(s), 'Ascended');
  assert.strictEqual(coins, A.LEVELS.reduce((a, l) => a + l.coins, 0));
  const after = A.apply(s, battle({ win: true, td: 30 }));
  assert.strictEqual(after.up, null);
  assert.strictEqual(after.s.done, 10);
});

test('stored progress is cleaned up whatever localStorage held', () => {
  const n = x => JSON.parse(JSON.stringify(A.norm(x)));
  assert.deepStrictEqual(n(null), { done: 0, p: 0, heroes: [] });
  assert.deepStrictEqual(n('junk'), { done: 0, p: 0, heroes: [] });
  assert.deepStrictEqual(n({ done: 99, p: 5 }), { done: 10, p: 0, heroes: [] });
  assert.deepStrictEqual(n({ done: -3, p: -1 }), { done: 0, p: 0, heroes: [] });
  assert.deepStrictEqual(n({ done: 1, p: 999 }), { done: 1, p: 4, heroes: [] });
  assert.deepStrictEqual(n({ done: 5, p: 0, heroes: ['a', 7, 'b'] }), { done: 5, p: 2, heroes: ['a', 'b'] });
  assert.deepStrictEqual(n({ done: 2, p: '1' }), { done: 2, p: 1, heroes: [] });
});

test('daily missions: three a day, picked from the date, no two of a kind', () => {
  const a = A.pick(DAY), b = A.pick(DAY);
  assert.deepStrictEqual(J(a), J(b));
  assert.strictEqual(a.length, 3);
  const kinds = a.map(id => A.DAILY.find(m => m.id === id).k);
  assert.strictEqual(new Set(kinds).size, 3);
  const seen = new Set();
  for (let d = 1; d <= 30; d++) { const ids = A.pick('2027-01-' + String(d).padStart(2, '0')); assert.strictEqual(new Set(ids.map(id => A.DAILY.find(m => m.id === id).k)).size, 3); seen.add(ids.join()); }
  assert.ok(seen.size > 15, 'days get different missions: ' + seen.size);
});

test('daily missions count, pay once, pay the bonus for all three, and start over the next day', () => {
  const day = '2027-02-03';
  let d = A.dnorm(null, day);
  const list = A.dlist(d);
  assert.strictEqual(list.length, 3);
  // an event that does everything any mission could ask for
  const roles = list.filter(m => m.k === 'role').map(m => m.role);
  const all = battle({ win: true, td: 20, towers: 5, mast: 60, role: roles[0] || 'Tank' });
  let total = 0, bonus = 0, r;
  for (let i = 0; i < 3; i++) { r = A.daily(d, Object.assign({}, all, { wt: true }), day); d = r.d; total += r.done.length; if (r.bonus) bonus++; }
  assert.strictEqual(total, 3, 'each mission finished once');
  assert.strictEqual(bonus, 1, 'bonus once');
  assert.ok(A.dlist(d).every(m => m.done));
  r = A.daily(d, all, day);
  assert.strictEqual(r.done.length, 0);
  assert.strictEqual(r.bonus, false);
  const next = A.dnorm(d, '2027-02-04');
  assert.deepStrictEqual(J(next.p), [0, 0, 0]);
  assert.strictEqual(next.bonus, false);
  assert.strictEqual(next.day, '2027-02-04');
});

test('a role mission counts only that role, and a War Table game only counts for War Table missions', () => {
  const m = A.DAILY.find(x => x.id === 'mage');
  assert.strictEqual(A.gain('role', battle({ role: 'Tank' }), null, 'Mage'), 0);
  assert.strictEqual(A.gain('role', battle({ role: 'Mage' }), null, 'Mage'), 1);
  assert.strictEqual(A.gain('wt', battle(), null), 0);
  assert.strictEqual(A.gain('wt', { wt: true }, null), 1);
  assert.strictEqual(A.gain('game', { wt: true }, null), 0);
  assert.strictEqual(A.gain('win', { wt: true, wtwin: true }, null), 0);
  assert.ok(m);
});

test('achievements: lifetime totals, each paid once', () => {
  let a = A.anorm(null), got = [];
  const run = (ev, dd, asc) => { const r = A.ach(a, ev, dd || 0, asc || 0); a = r.a; got.push(...r.got.map(x => x.id)); return J(r.got.map(x => x.id)); };
  assert.deepStrictEqual(run(battle()), []);
  assert.deepStrictEqual(run(battle({ win: true })), ['firstwin']);
  assert.deepStrictEqual(run(battle({ win: true })), []);
  for (let i = 0; i < 9; i++) run(battle({ win: true, hero: 'h' + i }));
  assert.ok(got.includes('unstop'), '10 wins');
  assert.ok(got.includes('versa'), '10 different heroes');
  assert.deepStrictEqual(run({ wt: true, wttop: true, wtwin: true }), ['table']);
  assert.strictEqual(a.tot.game, 12, 'a War Table game is not a battle');
  assert.deepStrictEqual(run(battle(), 10), ['daily']);
  assert.deepStrictEqual(run(battle({ mastMax: 300 })), ['devoted']);
  assert.deepStrictEqual(run(battle(), 0, 10), ['summit']);
  assert.strictEqual(new Set(got).size, got.length, 'no achievement twice');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(A.anorm({ got: ['nope', 'firstwin'], tot: { win: 'x' } }))).got, ['firstwin']);
});

test('record: one game feeds all three and adds up the coins', () => {
  const r = A.record(null, battle({ win: true }), DAY);
  const daily = r.daily.done.reduce((s, m) => s + m.coins, 0) + (r.daily.bonus ? A.BONUS : 0);
  assert.strictEqual(r.asc.up.n, 'Recruit');
  assert.ok(r.ach.got.some(x => x.id === 'firstwin'));
  assert.strictEqual(r.coins, 100 + daily + r.ach.got.reduce((s, x) => s + x.coins, 0));
  const again = A.record(JSON.parse(JSON.stringify(r.st)), battle(), DAY);
  assert.strictEqual(again.st.asc.done, 1);
  assert.ok(!again.ach.got.some(x => x.id === 'firstwin'));
});

test('markup: lobby button, the three tabs, and the post-match lines', () => {
  const st = A.record(null, battle(), DAY).st;
  const lob = A.lobbyHTML(st, DAY);
  assert.ok(lob.includes('Ascent 2/10'), lob);
  assert.ok(/Daily [0-3]\/3/.test(lob));
  assert.ok(lob.includes('Score 5 takedowns'));
  const track = A.pageHTML(st, 'track', DAY);
  assert.strictEqual((track.match(/class="ascr /g) || []).length, 10);
  assert.strictEqual((track.match(/class="ascr done"/g) || []).length, 1);
  assert.strictEqual((track.match(/class="ascr now"/g) || []).length, 1);
  assert.strictEqual((track.match(/class="ascr locked"/g) || []).length, 8);
  assert.ok(track.includes('aria-selected="true" class="on" data-asctab="track"'));
  const daily = A.pageHTML(st, 'daily', DAY);
  assert.strictEqual((daily.match(/class="ascr /g) || []).length, 4, 'three missions and the bonus');
  const ach = A.pageHTML(st, 'ach', DAY);
  assert.strictEqual((ach.match(/class="achc/g) || []).length, A.ACH.length);
  const top = A.lobbyHTML({ asc: { done: 10 } }, DAY);
  assert.ok(top.includes('Ascended'));
  assert.ok(A.pageHTML({ asc: { done: 10 } }, 'track', DAY).includes('climbed the whole Ascent'));
  const r = A.record(null, battle({ win: true }), DAY);
  const m = A.matchHTML(r);
  assert.ok(m.includes('Ascent level 1 done'));
  assert.ok(m.includes('Achievement: <b>First Victory'));
  assert.strictEqual(A.matchHTML(null), '');
  assert.ok(A.crest(9, 'done').includes('class="acr top"'));
  assert.ok(A.crest(4, 'locked').includes(' lk'));
});

// ---------- wired into the game ----------
function boot(extra) {
  const c = makeContext({ plain: true });
  vm.runInContext(`setupMatch(Object.assign({},matchOpts,{hero:'warden',lane:'top',mode:'classic'}));G.running=true;SET.autoAtk=false;for(const h of heroes())h.ai=false;${extra || ''}`, c);
  return c;
}

test('a finished battle pays the Ascent reward into your coins and is saved', () => {
  const c = boot();
  const before = vm.runInContext('goalState()', c);
  assert.strictEqual(before.coins, 200);
  vm.runInContext(`G.me.k=3;G.me.a=2;const t=G.units.find(u=>u.kind==='tower'&&u.team===1);die(t,G.me);UI.end(true)`, c);
  const after = vm.runInContext('goalState()', c);
  assert.strictEqual(after.goals.asc.done, 1);
  assert.strictEqual(after.goals.ach.tot.game, 1);
  assert.strictEqual(after.goals.ach.tot.win, 1);
  assert.strictEqual(after.goals.ach.tot.td, 5);
  assert.strictEqual(after.goals.ach.tot.tower, 1);
  assert.ok(after.goals.ach.got.includes('firstwin'));
  const matchCoins = 40 + 3 * 8 + 2 * 3 + 80;
  assert.ok(after.coins >= 200 + matchCoins + 100 + 100, 'coins ' + after.coins);
  const saved = JSON.parse(vm.runInContext(`localStorage.getItem('aa_profile')`, c));
  assert.strictEqual(saved.goals.asc.done, 1);
  assert.strictEqual(saved.coins, after.coins);
});

test('the tutorial does not count, and a War Table game reaches the goals through goalEvent', () => {
  const c = boot('G.tut=true;');
  vm.runInContext('UI.end(true)', c);
  assert.strictEqual(JSON.stringify(vm.runInContext('goalState()', c).goals), '{}');
  vm.runInContext('goalEvent({wt:true,wttop:true,wtwin:true})', c);
  const st = vm.runInContext('goalState()', c);
  assert.strictEqual(st.goals.asc.done, 0, 'a War Table game is not the battle level 1 asks for');
  assert.strictEqual(st.goals.ach.tot.wtwin, 1);
  assert.ok(st.goals.ach.got.includes('table'));
  const ui = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'wartableui.js'), 'utf8');
  assert.ok(/function over\(\)[^\n]*\n\s*if\(typeof window\.goalEvent==='function'\)window\.goalEvent\(\{wt:true,wttop:p\.place<=G\.n\/2,wtwin:p\.place===1\}\)/.test(ui), 'War Table end screen reports the game');
});

test('the online server keeps no player goals', () => {
  const c = makeContext({});
  assert.strictEqual(vm.runInContext('goalEvent({game:true,win:true})', c), null);
});

test('the page loads ascent.js before meta.js, and the installed app caches it', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');
  const i = html.indexOf('<script src="js/ascent.js">'), j = html.indexOf('<script src="js/meta.js">');
  assert.ok(i > 0 && i < j);
  for (const id of ['id="ascB"', 'id="ascent"', 'id="ascBody"', 'id="pTitle"']) assert.ok(html.includes(id), id);
  const pre = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'precache.json'), 'utf8'));
  assert.ok(pre.includes('js/ascent.js'));
});

if (failed) { console.log(`\n${failed} failed`); process.exit(1) }
console.log('\nall passed');
