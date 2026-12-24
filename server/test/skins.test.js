// Skins: catalog, coins and ownership, mastery skins, the recolour, the online seat, the skin perks, and that with perks
// switched off a skin never changes a match.
'use strict';
process.env.TEST_CLOCK = '1';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { makeContext } = require('../sandbox');

let failed = 0;
const pending = [];
function test(name, fn) {
  const t0 = Date.now();
  try {
    const r = fn();
    if (r && typeof r.then === 'function') {
      pending.push(r.then(() => console.log(`ok   ${name} (${Date.now() - t0} ms)`)).catch(e => { failed++; console.log(`FAIL ${name}\n     ${e && e.stack || e}`) }));
      return;
    }
    console.log(`ok   ${name} (${Date.now() - t0} ms)`);
  } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e && e.stack || e}`) }
}
const UI_SRC = fs.readFileSync(path.join(__dirname, '../../js/skinsui.js'), 'utf8');
function step(c, n, dt) {
  vm.runInContext(`for(let i=0;i<${n};i++){update(${dt});for(let j=__timers.length-1;j>=0;j--)if(__timers[j].at<=G.T){const t=__timers.splice(j,1)[0];try{t.f()}catch(e){}}__clock=G.T}`, c);
}
// a browser-like game with an empty profile; coins is the wallet's balance
function client(coins, ui) {
  const c = makeContext({ plain: true, seed: 1 });
  vm.runInContext(`HERO_SKINS._reset();localStorage.removeItem('aa_skins');var __coins=${coins};var __mast={};
    var __W={coins:()=>__coins,spend(n){if(__coins<n)return false;__coins-=n;return true},mastery:()=>__mast};`, c);
  if (ui) vm.runInContext(UI_SRC, c);
  return c;
}
const run = (c, s) => vm.runInContext(s, c);
const plain = v => JSON.parse(JSON.stringify(v));   // values from the game's own realm, as plain data

// skins.js is a plain script: a function named buy in it once replaced the item shop's buy, so the shop,
// quick-buy and the bots bought nothing. Every page script runs in one global scope, so no two files may
// declare the same global function (render and onClick are only ever called inside their own blocks).
test('the item shop still buys items with skins loaded', () => {
  const c = client(0);
  run(c, `setupMatch(Object.assign({},matchOpts,{hero:'warden',lane:'top',mode:'classic'}));G.running=true;G.me.gold=1000`);
  assert.strictEqual(run(c, `buy(G.me,'vest')`), true);
  assert.strictEqual(run(c, `G.me.items.map(i=>i.id).join()`), 'vest');
  assert.strictEqual(run(c, 'G.me.gold'), 1000 - run(c, `IT.vest.cost`));
});
test('page scripts do not declare the same global function twice', () => {
  const root = path.join(__dirname, '../..');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const files = [...new Set([...html.matchAll(/<script src="(js\/[^"]+)"/g)].map(m => m[1]))];
  const names = ctx => vm.runInContext('Object.getOwnPropertyNames(globalThis)', ctx);
  const base = new Set(names(vm.createContext({}))), by = {};
  for (const f of files) {
    // declarations are made before a script runs, so a script that stops early (no DOM here) still shows them
    const ctx = vm.createContext({});
    try { vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f }) } catch (e) {}
    for (const k of names(ctx)) if (!base.has(k)) (by[k] = by[k] || []).push(f);
  }
  const allowed = new Set(['render', 'onClick']);
  const clash = Object.entries(by).filter(([k, v]) => v.length > 1 && !allowed.has(k)).map(([k, v]) => `${k}: ${v.join(', ')}`);
  assert.deepStrictEqual(clash, []);
});
test('catalog: every hero has Classic plus six skins, priced in coins or earned', () => {
  const c = client(0);
  const L = run(c, 'HERO_SKINS.lines'), order = run(c, 'HERO_SKINS.order');
  assert.deepStrictEqual(plain(order), ['classic', 'frost', 'ember', 'grove', 'night', 'gilded', 'veteran']);
  assert.strictEqual(L.classic.cost, 0);
  for (const k of order) {
    const s = L[k];
    assert.ok(s.n && s.d && s.tier, k);
    if (k === 'classic') continue;
    assert.ok(typeof s.hue === 'number' && s.c1 && s.c2, k);
    assert.ok(s.cost == null ? s.mast > 0 : s.cost > 0 && s.cost <= 1000, k);
  }
  const heroes = run(c, 'Object.keys(HEROES)');
  assert.strictEqual(run(c, `HERO_SKINS.list('${heroes[49]}').length`), 7);
  assert.strictEqual(run(c, `HERO_SKINS.list('warden').filter(s=>s.owned).length`), 1);
});

test('buying spends coins once, saves, and refuses when short', () => {
  const c = client(250);
  assert.deepStrictEqual(plain(run(c, `HERO_SKINS.buy('warden','frost',__W)`)), { ok: false, why: 'Not enough coins' });
  assert.strictEqual(run(c, '__coins'), 250);
  assert.strictEqual(run(c, `HERO_SKINS.owns('warden.frost')`), false);
  run(c, '__coins=700');
  assert.strictEqual(run(c, `HERO_SKINS.buy('warden','frost',__W).ok`), true);
  assert.strictEqual(run(c, '__coins'), 400);
  assert.strictEqual(run(c, `HERO_SKINS.owns('warden','frost')`), true);
  assert.strictEqual(run(c, `HERO_SKINS.owns('lancer','frost')`), false);   // a skin is for one hero
  assert.deepStrictEqual(plain(run(c, `HERO_SKINS.buy('warden','frost',__W)`)), { ok: false, why: 'Already owned' });
  assert.strictEqual(run(c, '__coins'), 400);
  assert.strictEqual(run(c, `HERO_SKINS.buy('warden','veteran',__W).ok`), false);   // earned, never sold
  assert.strictEqual(run(c, `HERO_SKINS.buy('nobody','frost',__W).ok`), false);
  assert.strictEqual(run(c, `HERO_SKINS.buy('warden','plaid',__W).ok`), false);
  // saved: a fresh read of localStorage still owns it
  run(c, 'HERO_SKINS._reset()');
  assert.strictEqual(run(c, `HERO_SKINS.owns('warden.frost')`), true);
  assert.deepStrictEqual(JSON.parse(run(c, `localStorage.getItem('aa_skins')`)).own, ['warden.frost']);
});

test('equip only what you own; a lost skin falls back to Classic', () => {
  const c = client(0);
  assert.strictEqual(run(c, `HERO_SKINS.equipped('warden')`), 'classic');
  assert.strictEqual(run(c, `HERO_SKINS.equip('warden','night')`), false);
  assert.strictEqual(run(c, `HERO_SKINS.grant('warden.night')`), true);
  assert.strictEqual(run(c, `HERO_SKINS.grant('warden','night')`), false);   // already owned
  assert.strictEqual(run(c, `HERO_SKINS.grant('warden','classic')`), false);
  assert.strictEqual(run(c, `HERO_SKINS.equip('warden','night')`), true);
  assert.strictEqual(run(c, `HERO_SKINS.equipped('warden')`), 'night');
  assert.strictEqual(run(c, `HERO_SKINS.list('warden').find(s=>s.on).line`), 'night');
  // a hand-edited save that equips a skin it does not own shows Classic
  run(c, `localStorage.setItem('aa_skins',JSON.stringify({own:[],eq:{warden:'gilded',lancer:'plaid'}}));HERO_SKINS._reset()`);
  assert.strictEqual(run(c, `HERO_SKINS.equipped('warden')`), 'classic');
  assert.strictEqual(run(c, `HERO_SKINS.equipped('lancer')`), 'classic');
  run(c, `localStorage.setItem('aa_skins','not json');HERO_SKINS._reset()`);
  assert.strictEqual(run(c, `HERO_SKINS.count()`), 0);
  assert.strictEqual(run(c, `HERO_SKINS.equip('warden','classic')`), true);
});

test('Veteran is earned at Expert mastery (150 points) and not before', () => {
  const c = client(0);
  run(c, `__mast={warden:{pts:149},lancer:{pts:150},reaver:{pts:400},ghost:{pts:999}}`);
  assert.deepStrictEqual(plain(run(c, 'HERO_SKINS.checkEarned(__W.mastery())')).sort(), ['lancer.veteran', 'reaver.veteran']);
  assert.deepStrictEqual(plain(run(c, 'HERO_SKINS.checkEarned(__W.mastery())')), []);   // only once
  assert.strictEqual(run(c, `HERO_SKINS.owns('warden','veteran')`), false);
  run(c, '__mast.warden.pts=150');
  assert.deepStrictEqual(plain(run(c, 'HERO_SKINS.checkEarned(__W.mastery())')), ['warden.veteran']);
});

test('the wallet in meta.js spends profile coins and refuses an overdraft', () => {
  const c = makeContext({ plain: true, seed: 1 });
  const before = run(c, 'Wallet.coins()');
  assert.strictEqual(run(c, `Wallet.spend(${before + 1})`), false);
  assert.strictEqual(run(c, 'Wallet.coins()'), before);
  assert.strictEqual(run(c, 'Wallet.spend(150)'), true);
  assert.strictEqual(run(c, 'Wallet.coins()'), before - 150);
  assert.strictEqual(JSON.parse(run(c, `localStorage.getItem('aa_profile')`)).coins, before - 150);
  assert.strictEqual(typeof run(c, 'Wallet.mastery()'), 'object');
});

test('recolour: cloth takes the skin hue, faces and empty space stay', () => {
  const c = client(0);
  const px = (rgba, line) => plain(Array.from(run(c, `HERO_SKINS.recolor(new Uint8ClampedArray(${JSON.stringify(rgba)}),'${line}')`)));
  const hue = p => run(c, `HERO_SKINS.rgb2hsl(${p[0]},${p[1]},${p[2]})`)[0];
  const lit = p => run(c, `HERO_SKINS.rgb2hsl(${p[0]},${p[1]},${p[2]})`)[2];
  const blue = [40, 80, 200, 255];
  const skin = [222, 170, 130, 255], dark = [92, 58, 40, 255], clear = [10, 200, 30, 0];
  for (const line of ['frost', 'ember', 'grove', 'night', 'gilded', 'veteran']) {
    const target = run(c, `HERO_SKINS.lines.${line}.hue`), out = px(blue, line), d = Math.abs(((hue(out) - target) % 360 + 540) % 360 - 180);
    if (line !== 'frost') assert.ok(d <= 20, `${line}: hue ${hue(out)} vs ${target}`);
    assert.ok(Math.abs(lit(out) - lit(blue)) < 0.12, `${line}: shading kept`);
    assert.strictEqual(out[3], 255);
    assert.deepStrictEqual(px(skin, line), skin, `${line}: light skin kept`);
    assert.deepStrictEqual(px(dark, line), dark, `${line}: dark skin kept`);
    assert.deepStrictEqual(px(clear, line), clear, `${line}: transparent kept`);
  }
  assert.deepStrictEqual(px(blue, 'classic'), blue);
  // round trip of the colour maths
  for (const p of [[0, 0, 0], [255, 255, 255], [12, 200, 99], [250, 10, 140]]) {
    const back = plain(run(c, `HERO_SKINS.hsl2rgb(...HERO_SKINS.rgb2hsl(${p})).map(Math.round)`));
    assert.deepStrictEqual(back, p);
  }
});

test('your own hero wears its skin; AI heroes do not', () => {
  const c = client(0, true);
  run(c, `HERO_SKINS.grant('warden.ember');HERO_SKINS.equip('warden','ember')`);
  run(c, `setupMatch(Object.assign({},matchOpts,{hero:'warden',lane:'top',mode:'classic'}));G.running=true`);
  assert.strictEqual(run(c, 'G.me.skin'), 'ember');
  assert.strictEqual(run(c, `heroes().filter(h=>h.ai&&h.skin).length`), 0);
  // drawing a skinned hero does not throw and leaves its hero data as it was
  const r = run(c, `(()=>{const g=document.createElement('canvas').getContext('2d');let err='';try{drawHeroSprite(g,G.me,1)}catch(e){err=String(e)}return{err,same:G.me.H===HEROES.warden}})()`);
  assert.deepStrictEqual(plain(r), { err: '', same: true });
  assert.strictEqual(run(c, `HERO_SKINS.heroColors(HEROES.warden,'ember').c1`), run(c, 'HERO_SKINS.lines.ember.c1'));
});

test('before the painting loads, the drawn figure takes the skin colours', () => {
  const c = client(0);
  run(c, `var __seen=[];drawHeroSprite=function(g,h,T){__seen.push(h.H.c1)}`);
  run(c, UI_SRC);
  run(c, `const __g=document.createElement('canvas').getContext('2d');drawHeroSprite(__g,{H:HEROES.warden,key:'warden',r:17,x:0,y:0,skin:'night'},1);drawHeroSprite(__g,{H:HEROES.warden,key:'warden',r:17,x:0,y:0},1);drawHeroSprite(__g,{H:HEROES.warden,key:'warden',r:17,x:0,y:0,skin:'plaid'},1)`);
  assert.deepStrictEqual(plain(run(c, '__seen')), [run(c, 'HERO_SKINS.lines.night.c1'), run(c, 'HEROES.warden.c1'), run(c, 'HEROES.warden.c1')]);
});

test('with perks switched off, a skin never changes a match', () => {
  const sum = c => run(c, `JSON.stringify(G.units.filter(u=>!u.dead).map(u=>[u.kind,u.key||'',Math.round(u.x),Math.round(u.y),Math.round(u.hp),Math.round(u.gold||0)]))+'|'+G.kills`);
  const a = client(0), b = client(0, true);
  run(b, `HERO_SKINS.grant('warden.gilded');HERO_SKINS.equip('warden','gilded')`);
  for (const c of [a, b]) run(c, `HERO_SKINS.PERKS.on=false;setupMatch(Object.assign({},matchOpts,{hero:'warden',lane:'top',mode:'classic'}));G.running=true;SET.autoAtk=true`);
  assert.strictEqual(run(b, 'G.me.skin'), 'gilded');
  assert.strictEqual(run(b, 'G.me.perk'), null);
  step(a, 900, 1 / 30); step(b, 900, 1 / 30);
  assert.strictEqual(sum(b), sum(a));
});

test('online: a player\'s skin is checked and sent to everyone with their hero', () => {
  const c = makeContext();
  const SV = vm.runInContext('SV', c);
  SV.setup({ mode: 'classic', size: 5, lanes: 4, fog: false, night: false, speed: 1, theme: 'summer', diff: 'normal' },
    [{ pid: 'A', team: 0, hero: 'warden', lane: 'top', spell: 'flicker', skin: 'frost' },
     { pid: 'B', team: 1, hero: 'mystic', lane: 'top', spell: 'heal', skin: '<script>' },
     { pid: 'C', team: 1, hero: 'lancer', lane: 'bot', spell: 'heal', skin: 'classic' }]);
  const s = run(c, `['A','B','C'].map(p=>SV.byPid.get(p).h.skin||null)`);
  assert.deepStrictEqual(plain(s), ['frost', null, null]);
  assert.strictEqual(run(c, `heroes().filter(h=>h.ai&&h.skin).length`), 0);
  SV.step(0.05);
  const snap = JSON.parse(SV.delta().snap);
  const units = Object.values(snap.u.c);
  assert.ok(units.some(u => u.key === 'warden' && u.skin === 'frost'));
  assert.ok(!units.some(u => u.key === 'mystic' && u.skin));
  // the room offers the skin lines in its catalog and keeps only known ones
  const room = fs.readFileSync(path.join(__dirname, '../room.js'), 'utf8');
  assert.ok(/skins:typeof HERO_SKINS/.test(room) && /skinFor\(/.test(room));
  const net = fs.readFileSync(path.join(__dirname, '../../js/net.js'), 'utf8');
  assert.ok(/t: 'pick', hero: v, skin: onlineSkin\(v\)/.test(net));
});

// a browser game with the picker loaded and `line` equipped on Warden, in a fresh classic match
function wearing(line) {
  const c = client(0, true);
  run(c, `HERO_SKINS.grant('warden.${line}');HERO_SKINS.equip('warden','${line}');setupMatch(Object.assign({},matchOpts,{hero:'warden',lane:'top',mode:'classic'}))`);
  return c;
}
const stats = c => plain(run(c, `({spd:G.me.st.spd,dmg:G.me.st.dmg,as:G.me.st.as,hp:G.me.maxHp,full:G.me.hp===G.me.maxHp,sr:G.me.sr.slice(),items:G.me.items.length})`));

test('perks: every skin but Classic has one small perk, described in plain words', () => {
  const c = client(0);
  const L = run(c, 'HERO_SKINS.lines');
  assert.ok(!L.classic.perk);
  for (const k of ['frost', 'ember', 'grove', 'night', 'gilded', 'veteran']) {
    const P = L[k].perk;
    assert.ok(P && P.n && P.d && P.s, k);
    for (const v of Object.values(P.st || {})) assert.ok(v >= 0.1 && v <= 0.25, k + ' boost stays between 10 and 25 percent');
  }
});

test('perks: speed, damage, health and attack speed boosts land on your hero', () => {
  const base = stats(wearing('classic'));
  const near = (a, b, m) => assert.ok(Math.abs(a - b * m) < 1e-6, `${a} vs ${b}*${m}`);
  near(stats(wearing('frost')).spd, base.spd, 1.10);
  near(stats(wearing('ember')).dmg, base.dmg, 1.12);
  const g = stats(wearing('grove')); near(g.hp, base.hp, 1.15); assert.ok(g.full, 'starts at full health');
  near(stats(wearing('veteran')).as, base.as, 1.15);
  assert.strictEqual(run(wearing('classic'), 'G.me.perk||null'), null);
});

test('perks: Nightshade starts with free Swift Boots in no slot; other boots replace them', () => {
  const base = stats(wearing('classic')), c = wearing('night'), s = stats(c);
  const boots = run(c, 'itemStats(IT.sboots,1).spd');
  assert.ok(Math.abs(s.spd - (base.spd + boots)) < 1e-6);
  assert.strictEqual(s.items, 0, 'the free boots use no item slot');
  assert.strictEqual(run(c, 'canBuy(G.me,IT.sboots)'), 'Free with your skin');
  assert.notStrictEqual(run(c, 'nextBuild(G.me).c'), 'Boots', 'the auto-buy skips boots while they are free');
  run(c, `G.me.gold=5000;buy(G.me,'wboots')`);
  const w = stats(c);
  assert.strictEqual(w.items, 1);
  assert.ok(Math.abs(w.spd - (base.spd + run(c, 'itemStats(IT.wboots,1).spd'))) < 1e-6, 'bought boots replace the free ones, no stacking');
});

test('perks: Gilded has the special ready at level 1 and still ranks it up from level 10', () => {
  const c = wearing('gilded');
  assert.deepStrictEqual(stats(c).sr, [1, 0, 1]);
  assert.strictEqual(run(c, 'G.me.lv'), 1);
  assert.strictEqual(run(c, 'skReady(G.me,2)'), true);
  run(c, 'G.me.sp=1;G.me.lv=6');
  assert.strictEqual(run(c, 'canLearn(G.me,2)'), false, 'rank 2 still waits for level 10');
  run(c, 'G.me.lv=10');
  assert.strictEqual(run(c, 'canLearn(G.me,2)'), true);
  assert.deepStrictEqual(stats(wearing('classic')).sr, [1, 0, 0]);
});

test('perks: AI heroes get none, and switching perks off removes them', () => {
  const c = wearing('ember');
  assert.strictEqual(run(c, 'heroes().filter(h=>h.ai&&h.perk).length'), 0);
  const d = client(0, true);
  run(d, `HERO_SKINS.PERKS.on=false;HERO_SKINS.grant('warden.ember');HERO_SKINS.equip('warden','ember');setupMatch(Object.assign({},matchOpts,{hero:'warden',lane:'top',mode:'classic'}))`);
  assert.strictEqual(run(d, 'G.me.skin'), 'ember');
  assert.strictEqual(run(d, 'G.me.perk'), null);
  assert.strictEqual(stats(d).dmg, stats(wearing('classic')).dmg);
});

test('perks online: the server gives each player their skin perk; ranked follows the ranked switch', () => {
  const opts = { mode: 'classic', size: 5, lanes: 4, fog: false, night: false, speed: 1, theme: 'summer', diff: 'normal' };
  const seats = [{ pid: 'A', team: 0, hero: 'warden', lane: 'top', spell: 'flicker', skin: 'grove' },
    { pid: 'B', team: 1, hero: 'mystic', lane: 'top', spell: 'heal', skin: 'gilded' }];
  const go = (ranked, perksRanked) => {
    const c = makeContext();
    if (perksRanked === false) run(c, 'HERO_SKINS.PERKS.ranked=false');
    const SV = vm.runInContext('SV', c);
    SV.setup(Object.assign({}, opts, { ranked }), seats);
    return plain(run(c, `['A','B'].map(p=>{const h=SV.byPid.get(p).h;return[h.skin,h.perk&&h.perk.n,h.sr[2]]})`));
  };
  assert.deepStrictEqual(go(false), [['grove', 'Deep Roots', 0], ['gilded', 'Early Ascent', 1]]);
  assert.deepStrictEqual(go(true), [['grove', 'Deep Roots', 0], ['gilded', 'Early Ascent', 1]], 'on in ranked by default');
  assert.deepStrictEqual(go(true, false), [['grove', null, 0], ['gilded', null, 0]], 'the ranked switch turns them off in ranked only');
  assert.deepStrictEqual(go(false, false), [['grove', 'Deep Roots', 0], ['gilded', 'Early Ascent', 1]]);
  const room = fs.readFileSync(path.join(__dirname, '../room.js'), 'utf8');
  assert.ok(/SV\.setup\(Object\.assign\(\{\}, this\.opts, \{ranked: !!this\.ranked\}\)/.test(room), 'the room tells the match when it is ranked');
});

test('perks show on the skin cards, the skin page and the draft pick bar', () => {
  const c = client(0, true);
  run(c, `openSkins('warden')`);
  const html = run(c, `document.getElementById('skinx').innerHTML`);
  assert.ok(html.includes('+15% health') && html.includes('Free boots') && html.includes('Special at level 1'));
  assert.ok(html.includes('Frost Stride') && html.includes('+10% move speed.'));
  assert.ok(!/never how it plays/.test(html));
});

test('skins load after the game in the page, and the app bundles them', () => {
  const html = fs.readFileSync(path.join(__dirname, '../../index.html'), 'utf8');
  const i = s => html.indexOf(`<script src="js/${s}.js"></script>`);
  assert.ok(i('skins') > i('wartableui') && i('skinsui') > i('skins') && i('skins') > i('gfx'));
  const pre = JSON.parse(fs.readFileSync(path.join(__dirname, '../../precache.json'), 'utf8'));
  assert.ok(pre.includes('js/skins.js') && pre.includes('js/skinsui.js'));
});

function fakeAccount(A, name) {
  const id = 'p' + name, a = { id, name, pass: 'x', created: 1, seen: 1, ext: {} };
  A.d.accounts[id] = a; A.d.names[name.toLowerCase()] = id; return a;
}

test('online: unsigned players and skins the account does not own get Classic and no perk', () => {
  const { Room } = require('../room');
  const { Accounts } = require('../accounts');
  const { makeSkins } = require('../skins');
  const A = new Accounts();
  const skins = makeSkins(A);
  const sock = () => ({ readyState: 1, bufferedAmount: 0, msgs: [], send(s) { this.msgs.push(JSON.parse(s)) }, close() { this.readyState = 3 } });

  const guest = sock();
  const R0 = new Room('SKIN0', { pub: false, accounts: A, skins });
  R0.join(guest, { name: 'Guest' });
  R0.handle(guest, { t: 'pick', team: 0, hero: 'warden', lane: 'top', skin: 'frost' });
  const gp = [...R0.players.values()][0];
  assert.strictEqual(gp.skin, 'classic', 'an unsigned player cannot claim a paid skin');

  const owner = fakeAccount(A, 'SkinOwn');
  const other = fakeAccount(A, 'SkinNo');
  skins.grant(owner.id, 'warden', 'frost');

  const a = sock(); a.account = owner;
  const b = sock(); b.account = other;
  const R = new Room('SKIN1', { pub: false, accounts: A, skins });
  R.join(a, { name: 'Own' }); R.join(b, { name: 'No' });
  R.handle(a, { t: 'pick', team: 0, hero: 'warden', lane: 'top', skin: 'frost' });
  R.handle(b, { t: 'pick', team: 1, hero: 'mystic', lane: 'top', skin: 'gilded' });
  const pa = [...R.players.values()].find(p => p.accountId === owner.id);
  const pb = [...R.players.values()].find(p => p.accountId === other.id);
  assert.strictEqual(pa.skin, 'frost', 'the owner keeps the skin they bought');
  assert.strictEqual(pb.skin, 'classic', 'a signed-in player without the skin gets Classic');

  // startMatch sanitizes again, so a tampered seat still cannot take a perk
  pb.skin = 'gilded';
  R.state = 'loading';
  R.startMatch([pa, pb].map(p => Object.assign(p, { team: p.team, hero: p.hero, lane: p.lane, spell: 'flicker', spells: ['flicker', 'heal'] })));
  const ha = R.SV.byPid.get(pa.pid).h, hb = R.SV.byPid.get(pb.pid).h;
  assert.strictEqual(ha.skin, 'frost');
  assert.ok(ha.perk && ha.perk.n === 'Frost Stride');
  assert.ok(!hb.skin || hb.skin === 'classic');
  assert.strictEqual(hb.perk || null, null);
  R.close(); R0.close();
});

test('online: signed-in owners keep accountId in custom, quick, ranked and reconnect paths', () => {
  const { Room } = require('../room');
  const { Accounts } = require('../accounts');
  const { makeSkins } = require('../skins');
  const { makeLobby } = require('../lobby');
  const { Ranked } = require('../ranked');
  const { Matchmaker } = require('../matchmaker');
  const A = new Accounts();
  const skins = makeSkins(A);
  const owner = fakeAccount(A, 'PathOwn');
  skins.grant(owner.id, 'warden', 'frost');
  const sock = () => ({ readyState: 1, bufferedAmount: 0, msgs: [], send(s) { this.msgs.push(JSON.parse(s)) }, close() { this.readyState = 3 } });

  const custom = sock(); custom.account = owner;
  const R = new Room('PATH1', { pub: false, accounts: A, skins });
  R.join(custom, { name: 'Own' });
  R.handle(custom, { t: 'pick', team: 0, hero: 'warden', lane: 'top', skin: 'frost' });
  assert.strictEqual([...R.players.values()][0].accountId, owner.id);
  assert.strictEqual([...R.players.values()][0].skin, 'frost');

  // reconnect with the same pid after the socket comes back signed in
  const pid = [...R.players.values()][0].pid;
  const again = sock(); again.account = owner;
  R.join(again, { pid, name: 'Own' });
  assert.strictEqual(R.players.get(pid).accountId, owner.id);
  R.handle(again, { t: 'pick', hero: 'warden', skin: 'frost' });
  assert.strictEqual(R.players.get(pid).skin, 'frost');
  R.close();

  const rooms = new Map();
  const ranked = new Ranked(A);
  const L = makeLobby({ rooms, accounts: A, ranked, mm: new Matchmaker(), skins });
  const q = sock(); q.account = owner;
  L.onMessage(q, { t: 'quick', name: 'Own' });
  const qr = q.room; assert.ok(qr && qr.pub);
  const qp = [...qr.players.values()][0];
  assert.strictEqual(qp.accountId, owner.id);
  L.onMessage(q, { t: 'pick', hero: 'warden', skin: 'frost' });
  assert.strictEqual([...qr.players.values()][0].skin, 'frost');
  qr.close();

  // ranked rooms join the signed-in sockets the matchmaker already holds
  const rankedRoom = new Room('PATHR', { pub: false, accounts: A, skins, ranked: { teams: [[owner.id], ['pOther']], rankOf: () => null } });
  const other = fakeAccount(A, 'PathOther');
  rankedRoom.roster.set(other.id, 1);
  const rs = sock(); rs.account = owner;
  rankedRoom.join(rs, {});
  rankedRoom.handle(rs, { t: 'pick', hero: 'warden', skin: 'frost' });
  assert.strictEqual([...rankedRoom.players.values()][0].accountId, owner.id);
  assert.strictEqual([...rankedRoom.players.values()][0].skin, 'frost');
  rankedRoom.close();

  // signing in after the seat was taken still binds the account
  const late = sock();
  L.onMessage(late, { t: 'create', name: 'Own', pub: false });
  const R2 = late.room; assert.ok(R2);
  assert.strictEqual([...R2.players.values()][0].accountId, null);
  const token = A.newSession(owner);
  L.onMessage(late, { t: 'auth', token });
  const seat = [...R2.players.values()][0];
  assert.strictEqual(seat.accountId, owner.id, 'late sign-in attaches the account');
  L.onMessage(late, { t: 'pick', hero: 'warden', skin: 'frost' });
  assert.strictEqual(seat.skin, 'frost');
  R2.close();
});

test('online: the skins API does not grant skins or coins from client-reported play', async () => {
  const http = require('http');
  const { Accounts } = require('../accounts');
  const { Ranked } = require('../ranked');
  const { makeApi } = require('../api');
  const { makeSkins, START_COINS } = require('../skins');
  const A = new Accounts();
  const skins = makeSkins(A);
  assert.strictEqual(skins.claim, undefined);
  assert.strictEqual(skins.creditLocal, undefined);
  const api = makeApi({ accounts: A, ranked: new Ranked(A), routes: [ctx => skins.route(ctx)] });
  const srv = http.createServer((req, res) => { if (!api(req, res)) { res.writeHead(404); res.end() } });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const call = async (method, p, body, token) => {
    const r = await fetch(base + p, { method, headers: Object.assign({ 'content-type': 'application/json' }, token ? { authorization: 'Bearer ' + token } : {}), body: body ? JSON.stringify(body) : undefined });
    const text = await r.text();
    return { status: r.status, body: text ? JSON.parse(text) : null };
  };
  try {
    const signed = await call('POST', '/api/signup', { name: 'NoClaim', password: 'password ok' });
    assert.strictEqual(signed.status, 201);
    const token = signed.body.token;
    const id = signed.body.profile.id;
    let r = await call('POST', '/api/skins/claim', { own: ['warden.gilded', 'lancer.gilded', 'reaver.gilded'], coins: 5000, games: 300, mast: { warden: { pts: 150 }, lancer: { pts: 150 } }, story: ['gate', 'crown'] }, token);
    assert.strictEqual(r.status, 404);
    r = await call('POST', '/api/skins/local', { win: true, k: 40, a: 40, hero: 'warden', story: 'crown' }, token);
    assert.strictEqual(r.status, 404);
    r = await call('POST', '/api/skins/veteran', { hero: 'warden' }, token);
    assert.strictEqual(r.status, 400);
    const view = skins.view(id);
    assert.strictEqual(view.coins, START_COINS);
    assert.deepStrictEqual(view.own, []);
    assert.strictEqual(skins.owns(id, 'warden', 'gilded'), false);
    assert.strictEqual(skins.owns(id, 'warden', 'veteran'), false);
  } finally { srv.close() }
});

test('online: buying a skin on the account spends server coins and records ownership', () => {
  const { Accounts } = require('../accounts');
  const { makeSkins, START_COINS } = require('../skins');
  const A = new Accounts();
  const skins = makeSkins(A);
  const account = fakeAccount(A, 'Buyer');
  const before = skins.view(account.id);
  assert.strictEqual(before.coins, START_COINS);
  assert.throws(() => skins.buy(account.id, 'warden', 'frost'), /Not enough coins/);
  skins.bag(account.id).coins = 400;
  const after = skins.buy(account.id, 'warden', 'frost');
  assert.strictEqual(after.coins, 100);
  assert.ok(after.own.includes('warden.frost'));
  assert.strictEqual(skins.owns(account.id, 'warden', 'frost'), true);
  assert.strictEqual(skins.allowed(account.id, 'warden', 'frost'), 'frost');
  assert.strictEqual(skins.allowed(null, 'warden', 'frost'), 'classic');
  assert.strictEqual(skins.allowed(account.id, 'lancer', 'frost'), 'classic');
});

Promise.all(pending).then(() => {
  if (failed) { console.log(`\n${failed} failed`); process.exit(1) } else console.log('\nall passed');
});
