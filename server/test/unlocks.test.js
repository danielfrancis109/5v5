// Hero Road (js/unlocks.js): 10 starter heroes, one way to earn each of the other 40, the Daily Gift, welcome-back gifts,
// the first win of the day, and keeping heroes that players already had.
// Run with:  cd server && TEST_SEED=1 node test/unlocks.test.js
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
const js = f => new vm.Script(fs.readFileSync(path.join(__dirname, '..', '..', 'js', f), 'utf8'), { filename: f });
const STORY = js('story.js'), ROAD = js('unlocks.js');
// saved: localStorage contents before the page loads (a returning player)
function boot(saved) {
  const mem = Object.assign({}, saved || {});
  const localStorage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v) }, removeItem: k => { delete mem[k] } };
  const c = makeContext({ plain: true, globals: { localStorage } });
  STORY.runInContext(c); ROAD.runInContext(c);
  c.__mem = mem;
  return c;
}
const run = (c, code) => { const v = vm.runInContext(`{${code}}`, c); return v === undefined ? v : JSON.parse(JSON.stringify(v)) };
const owned = c => run(c, 'Profile.owned()').sort();

test('10 starters and 40 earned heroes cover every hero exactly once', () => {
  const c = boot();
  const keys = run(c, 'Object.keys(HEROES)').sort();
  const st = run(c, 'Unlocks.STARTERS'), road = run(c, 'Unlocks.R.ROAD.map(e=>e.k)');
  assert.strictEqual(st.length, 10);
  assert.strictEqual(road.length, 40);
  assert.deepStrictEqual([...st, ...road].sort(), keys);
});

test('every goal points at something real: story battles, achievements, mini games, Ascent levels', () => {
  const c = boot();
  const bad = run(c, `Unlocks.R.ROAD.filter(e=>e.src==='story'&&ST.IDX[e.id]==null||e.src==='ach'&&!Ascent.ACH.some(a=>a.id===e.id)||e.src==='mini'&&!Unlocks.R.MINI[e.m]||e.src==='asc'&&e.need>Ascent.MAX).map(e=>e.k)`);
  assert.deepStrictEqual(bad, []);
  const story = run(c, `Unlocks.R.ROAD.filter(e=>e.src==='story').map(e=>e.id)`);
  assert.deepStrictEqual(story, run(c, 'ST.CH.map(b=>b.id)'), 'one hero for each of the ten story battles, in order');
  const text = run(c, `Unlocks.R.ROAD.map(e=>[e.k,Unlocks.how(e.k),Unlocks.short(e.k)])`);
  for (const [k, h, s] of text) assert.ok(h && s, k);
  assert.strictEqual(run(c, `Unlocks.how('kagero')`), 'Win story battle 2: Ambush at the Ford');
  assert.strictEqual(run(c, `Unlocks.how('pip')`), 'Win Egg Hunt 3 times');
});

test('a new player owns the 10 starters and nothing else', () => {
  const c = boot();
  assert.deepStrictEqual(owned(c), run(c, 'Unlocks.STARTERS').sort());
  assert.strictEqual(run(c, `isUnlocked('korrgan')`), false);
  assert.strictEqual(run(c, `isUnlocked('vael')`), true);
});

test('winning a story battle unlocks its hero', () => {
  const c = boot();
  run(c, `ST.finish('gate',true);Unlocks.sync()`);
  assert.ok(owned(c).includes('korrgan'));
  assert.ok(!owned(c).includes('kagero'));
  run(c, `ST.finish('ford',false);Unlocks.sync()`);
  assert.ok(!owned(c).includes('kagero'), 'a loss unlocks nothing');
});

test('mini game wins count up, and the first win of the day pays once', () => {
  const c = boot();
  const c0 = run(c, 'Wallet.coins()');
  run(c, `Unlocks.mini('egg',true)`);
  assert.ok(owned(c).includes('wren'));
  assert.ok(!owned(c).includes('pip'));
  assert.strictEqual(run(c, 'Wallet.coins()'), c0 + 100);
  run(c, `Unlocks.mini('egg',true);Unlocks.mini('egg',true)`);
  assert.ok(owned(c).includes('pip'));
  assert.strictEqual(run(c, 'Wallet.coins()'), c0 + 100, 'first-win bonus is once a day');
  run(c, `Unlocks.mini('cards',false)`);
  assert.strictEqual(run(c, 'Unlocks.state().mini.cards'), 0, 'losses do not count');
});

test('Egg Hunt and Guardian Raid endings count through eggOver and raidOver', () => {
  const c = boot();
  run(c, `G.running=true;G.matchMode='egghunt';G.eggClosed=0;G.T=200;eggOver(true)`);
  assert.strictEqual(run(c, 'Unlocks.state().mini.egg'), 1);
  run(c, `G.running=true;G.matchMode='raid';G.raidClosed=0;G.T=300;raidOver(true)`);
  assert.strictEqual(run(c, 'Unlocks.state().mini.raid'), 1);
  assert.ok(owned(c).includes('ironhoof'));
});

test('achievements unlock their heroes through finished games', () => {
  const c = boot();
  run(c, `goalEvent({game:true,win:true,td:3,towers:0,hero:'warden',role:'Tank',mvp:false,mast:30,mastMax:30,five:true})`);
  assert.ok(owned(c).includes('brakka'), 'First Victory unlocks Brakka');
});

test('Daily Gift: one box a day, a missed day keeps your place, day 7 of week one is a hero', () => {
  const c = boot();
  const r = run(c, `const R=Unlocks.R;let cal=R.norm({}).cal;const out=[];
    for(const d of['2026-12-01','2026-12-02','2026-12-04','2026-12-05','2026-12-06','2026-12-09','2026-12-10']){const x=R.claim(cal,d);out.push(x.gift);cal=x.cal}
    ({out,again:R.claim(cal,'2026-12-10'),gifts:R.gifts(cal),w2:R.giftAt(13),w4:R.giftAt(27)})`);
  assert.deepStrictEqual(r.out.map(g => g.day), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepStrictEqual(r.out.slice(0, 6).map(g => g.coins), [50, 75, 100, 125, 150, 200]);
  assert.strictEqual(r.out[6].hero, 'yara');
  assert.strictEqual(r.again, null, 'one box a day');
  assert.strictEqual(r.gifts, 1);
  assert.strictEqual(r.w2.hero, 'sevra');
  assert.strictEqual(r.w4.coins, 400, 'after three weeks day 7 is coins');
  // the seventh box unlocks the hero through the Hero Road
  const c2 = boot({ aa_road: JSON.stringify({ init: true, cal: { n: 7, last: '2026-12-10' } }) });
  run(c2, 'Unlocks.sync()');
  assert.ok(owned(c2).includes('yara'));
  assert.ok(!owned(c2).includes('sevra'));
});

test('welcome back: coins after 3 days away, a Hero Ticket after a week', () => {
  const c = boot();
  const r = run(c, `const R=Unlocks.R;[R.welcome('2026-12-20','2026-12-22'),R.welcome('2026-12-20','2026-12-23'),R.welcome('2026-12-01','2026-12-25'),R.welcome('','2026-12-25')]`);
  assert.strictEqual(r[0], null);
  assert.deepStrictEqual(r[1], { days: 3, coins: 250, ticket: false });
  assert.deepStrictEqual(r[2], { days: 24, coins: 500, ticket: true });
  assert.strictEqual(r[3], null, 'a first visit is not a return');
});

test('returning players keep bought and played heroes, and goals already done unlock at once', () => {
  const profile = { xp: 0, coins: 900, games: 4, wins: 2, hist: [], owned: ['warden', 'lancer', 'reaver', 'mystic', 'ranger', 'lumen', 'volt'], mast: { nyx: { pts: 20, games: 1, wins: 0 } }, tut: true };
  const c = boot({ aa_profile: JSON.stringify(profile), aa_story: JSON.stringify({ done: ['gate', 'ford'], pick: null }), aa_egghunt: '310' });
  const o = owned(c);
  for (const k of ['volt', 'nyx', 'korrgan', 'kagero', 'wren', 'bastion', 'vael', 'pyra', 'rook']) assert.ok(o.includes(k), k);
  assert.ok(!o.includes('mortis'));
  assert.strictEqual(run(c, 'Unlocks.state().init'), true);
});

test('saved state is cleaned up whatever localStorage held', () => {
  const c = boot({ aa_road: '{"mini":{"egg":"x","raid":-3},"cal":{"n":2.7,"last":"nope"},"tickets":99}' });
  const s = run(c, 'Unlocks.state()');
  assert.deepStrictEqual(s.mini, { egg: 0, raid: 0, rush: 0, cards: 0 });
  assert.deepStrictEqual(s.cal.n, 2);
  assert.strictEqual(s.tickets, 9);
});

test('the Hero Road screen lists every hero with its goal, and the hero card shows how to unlock', () => {
  const c = boot();
  run(c, `ST.finish('gate',true);Unlocks.sync()`);
  const html = run(c, 'Unlocks.roadHTML()');
  assert.strictEqual((html.match(/class="rdR( on)?"/g) || []).length, 40);
  assert.strictEqual((html.match(/<em>Unlocked<\/em>/g) || []).length, 1, 'Korrgan shows as unlocked');
  assert.ok(html.includes('11 / 50 heroes'));
  const d = run(c, `Unlocks.detailHTML('pip',300)`);
  assert.ok(d.includes('Win Egg Hunt 3 times') && d.includes('0 / 3') && d.includes('data-unlock="pip"'));
  assert.strictEqual(run(c, `heroBadge(HEROES.pip).includes('Egg Hunt')`), true);
});

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
