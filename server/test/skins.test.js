// Skins: catalog, coins and ownership, mastery skins, the recolour, the online seat, and that a skin never changes a match.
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

test('a skin never changes a match', () => {
  const sum = c => run(c, `JSON.stringify(G.units.filter(u=>!u.dead).map(u=>[u.kind,u.key||'',Math.round(u.x),Math.round(u.y),Math.round(u.hp),Math.round(u.gold||0)]))+'|'+G.kills`);
  const a = client(0), b = client(0, true);
  run(b, `HERO_SKINS.grant('warden.gilded');HERO_SKINS.equip('warden','gilded')`);
  for (const c of [a, b]) run(c, `setupMatch(Object.assign({},matchOpts,{hero:'warden',lane:'top',mode:'classic'}));G.running=true;SET.autoAtk=true`);
  assert.strictEqual(run(b, 'G.me.skin'), 'gilded');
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
  assert.ok(/skins:typeof HERO_SKINS/.test(room) && /p\.skin = \(C\.skins \|\| \[\]\)\.includes\(m\.skin\)/.test(room));
  const net = fs.readFileSync(path.join(__dirname, '../../js/net.js'), 'utf8');
  assert.ok(/t: 'pick', hero: v, skin: typeof HERO_SKINS/.test(net));
});

test('skins load after the game in the page, and the app bundles them', () => {
  const html = fs.readFileSync(path.join(__dirname, '../../index.html'), 'utf8');
  const i = s => html.indexOf(`<script src="js/${s}.js"></script>`);
  assert.ok(i('skins') > i('wartableui') && i('skinsui') > i('skins') && i('skins') > i('gfx'));
  const pre = JSON.parse(fs.readFileSync(path.join(__dirname, '../../precache.json'), 'utf8'));
  assert.ok(pre.includes('js/skins.js') && pre.includes('js/skinsui.js'));
});

if (failed) { console.log(`\n${failed} failed`); process.exit(1) } else console.log('\nall passed');
