// Practice tool (js/practice.js): levels, gold, cooldowns, target dummies, practice enemies and the damage meter.
// Run with:  cd server && TEST_SEED=1 node test/practice.test.js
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
const PRACTICE = new vm.Script(fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'practice.js'), 'utf8'), { filename: 'practice.js' });
function boot(hero) {
  const c = makeContext({ plain: true });
  PRACTICE.runInContext(c);
  vm.runInContext(`PR.begin(${JSON.stringify(hero || 'warden')});G.running=true;`, c);
  return c;
}
// values cross back from the game's own realm as plain JSON, so deepStrictEqual compares them fairly
const run = (c, code) => { const v = vm.runInContext(`{${code}}`, c); return v === undefined ? v : JSON.parse(JSON.stringify(v)) };
function step(c, n) {
  run(c, `for(let i=0;i<${n};i++){update(1/30);for(let j=__timers.length-1;j>=0;j--)if(__timers[j].at<=G.T){const t=__timers.splice(j,1)[0];try{t.f()}catch(e){}}__clock=G.T}`);
}

test('a practice match is the full map with only your hero, no fog and no waves', () => {
  const c = boot('lancer');
  const r = run(c, `({heroes:heroes().map(h=>h.key),towers:G.units.filter(u=>u.kind==='tower').length,camps:G.camps.length,fog:G.fog,night:G.nightOn,mode:G.matchMode,tier:G.featTier,gold:G.me.gold})`);
  assert.deepStrictEqual(r.heroes, ['lancer']);
  assert.ok(r.towers >= 18, 'every tower should stand, found ' + r.towers);
  assert.ok(r.camps >= 12, 'the jungle should be there');
  assert.strictEqual(r.fog, false); assert.strictEqual(r.night, false);
  assert.strictEqual(r.mode, 'practice'); assert.strictEqual(r.tier, 'off', 'no egg shards or guardians');
  assert.ok(r.gold >= 1500, 'you start with gold to shop');
  step(c, 30 * 60);
  const m = run(c, `({minions:G.units.filter(u=>u.kind==='minion'&&!u.pet).length,guards:G.units.filter(u=>u.guardian||u.colossus).length,shards:(G.shards||[]).length})`);
  assert.strictEqual(m.minions, 0, 'no waves until you ask for them');
  assert.strictEqual(m.guards, 0); assert.strictEqual(m.shards, 0);
});

test('the lobby path (startGame) starts practice with any hero, locked ones too', () => {
  const c = makeContext({ plain: true });
  PRACTICE.runInContext(c);
  const r = run(c, `startGame('practice','korrgan','top');({me:G.me.key,mode:G.matchMode,n:heroes().length,running:G.running,spells:G.me.spells.length})`);
  assert.deepStrictEqual(r, { me: 'korrgan', mode: 'practice', n: 1, running: true, spells: 2 });
});

test('set level up and down keeps skill ranks and training points in step', () => {
  const c = boot('warden');
  const up = run(c, `PR.setLevel(G.me,10);({lv:G.me.lv,sp:G.me.sp,learnable:[0,1,2].some(i=>canLearn(G.me,i)),ranks:G.me.sr.reduce((a,b)=>a+b,0),pts:G.me.pts,ult:ultOn(G.me),ultCd:G.me.ultCd||0,full:G.me.hp===G.me.maxHp,hp:G.me.maxHp})`);
  assert.strictEqual(up.lv, 10);
  assert.strictEqual(up.learnable, false, 'every skill point that can be spent is spent for you');
  assert.strictEqual(up.ranks + up.sp, 10, 'one skill point per level');
  assert.ok(up.ranks >= 6, 'skills are ranked up, got ' + up.ranks);
  assert.strictEqual(up.pts, 9, 'training points are left to the player');
  assert.strictEqual(up.ult, true); assert.strictEqual(up.ultCd, 0, 'the ultimate is ready at once');
  assert.strictEqual(up.full, true);
  const down = run(c, `G.me.tp.dmg=3;G.me.pts=6;PR.setLevel(G.me,3);({lv:G.me.lv,ranks:G.me.sr.reduce((a,b)=>a+b,0)+G.me.sp,pts:G.me.pts,tp:G.me.tp.dmg,hp:G.me.maxHp,ult:ultOn(G.me)})`);
  assert.strictEqual(down.lv, 3);
  assert.strictEqual(down.ranks, 3);
  assert.strictEqual(down.pts, 2); assert.strictEqual(down.tp, 0, 'training starts over below the old level');
  assert.ok(down.hp < up.hp, 'a lower level has less health');
  assert.strictEqual(down.ult, false);
  assert.strictEqual(run(c, `PR.setLevel(G.me,99);G.me.lv`), 15, 'capped at the top level');
  assert.strictEqual(run(c, `PR.setLevel(G.me,-4);G.me.lv`), 1);
});

test('gold, cooldown reset and no-cooldown mode', () => {
  const c = boot('warden');
  assert.strictEqual(run(c, `const g0=G.me.gold;PR.addGold(G.me,2000);G.me.gold-g0`), 2000);
  const r = run(c, `PR.setLevel(G.me,10);const me=G.me;me.cds=[5,6,7];me.ultCd=40;me.spellCds=[100,200];me.wardCh=0;PR.resetCds(me);({cds:me.cds,ult:me.ultCd,sp:me.spellCds,w:me.wardCh})`);
  assert.deepStrictEqual(r, { cds: [0, 0, 0], ult: 0, sp: [0, 0], w: 2 });
  run(c, `PR.noCd=true;G.me.cds=[8,8,8];G.me.ultCd=30`);
  step(c, 1);
  assert.deepStrictEqual(run(c, `[...G.me.cds,G.me.ultCd]`), [0, 0, 0, 0]);
});

test('a target dummy stands still, ignores towers and lane minions, and never dies', () => {
  const c = boot('warden');
  const r0 = run(c, `PR.setWaves(true);const tw=G.units.find(u=>u.kind==='tower'&&u.team===0&&!u.core);
    const d=PR.addDummy(tw.x+70,tw.y,3000);G.me.x=FOUNT[0][0];G.me.y=FOUNT[0][1];({x:d.x,y:d.y,hp:d.hp,max:d.maxHp,sh:d.sh,ai:d.ai,team:d.team,name:d.H.name,real:HEROES.kestrel.name!=='Target dummy'})`);
  assert.strictEqual(r0.max, 3000); assert.strictEqual(r0.sh, 0); assert.strictEqual(r0.team, 1);
  assert.strictEqual(r0.name, 'Target dummy'); assert.strictEqual(r0.real, true, 'the borrowed hero keeps its own name');
  step(c, 30 * 45);
  const r1 = run(c, `const d=G.units.find(u=>u.dummy);({x:d.x,y:d.y,hp:d.hp,lv:d.lv,minions:G.units.filter(u=>u.kind==='minion').length,hits:G.me.hp})`);
  assert.ok(Math.hypot(r1.x - r0.x, r1.y - r0.y) < 2, 'the dummy should not move');
  assert.strictEqual(r1.hp, 3000, 'towers and minions leave the dummy alone');
  assert.strictEqual(r1.lv, 1, 'a dummy does not level');
  assert.ok(r1.minions > 0, 'waves came once they were turned on');
});

test('the damage meter adds up your hits on a dummy, and a killing blow resets it', () => {
  const c = boot('lancer');
  const r = run(c, `const me=G.me;PR.setDummyHp(1000);const d=PR.addDummy(me.x+60,me.y,1000);
    hurt(me,d,120,true);hurt(me,d,80,true);const m1=PR.meter();
    const lost=d.maxHp-d.hp;
    hurt(me,d,5000,true);const m2=PR.meter();
    ({lost,m1,m2,dead:!!d.dead,hp:d.hp,max:d.maxHp,inUnits:G.units.includes(d)})`);
  assert.strictEqual(r.m1.hits, 2);
  assert.strictEqual(r.m1.combo, r.lost, 'the meter matches the health the dummy lost');
  assert.strictEqual(r.dead, false); assert.strictEqual(r.hp, r.max, 'the dummy is back to full');
  assert.strictEqual(r.inUnits, true);
  assert.strictEqual(r.m2.kills, 1);
  assert.strictEqual(r.m2.combo, r.max, 'a full combo is the whole health bar');
  // a gap longer than three seconds starts a new combo; the total keeps counting
  run(c, `SET.autoAtk=false;G.me.x-=900`);
  step(c, 30 * 4);
  const r2 = run(c, `const d=G.units.find(u=>u.dummy);const before=PR.meter();hurt(G.me,d,50,true);({before,after:PR.meter()})`);
  assert.strictEqual(r2.before.live, false);
  assert.strictEqual(r2.after.hits, 1, 'a new combo started');
  assert.ok(r2.after.total > r2.after.combo, 'the total keeps the old combo');
  assert.strictEqual(run(c, `PR.resetMeter();PR.meter().total`), 0);
});

test('a dummy heals to full four seconds after the last hit', () => {
  const c = boot('warden');
  run(c, `globalThis.__d=PR.addDummy(G.me.x+400,G.me.y);hurt(G.me,__d,300,true)`);
  assert.ok(run(c, `__d.hp<__d.maxHp`));
  step(c, 30 * 2);
  assert.ok(run(c, `__d.hp<__d.maxHp`), 'still hurt after two seconds');
  step(c, 30 * 3);
  assert.ok(run(c, `__d.hp===__d.maxHp`), 'full again after four');
});

test('skills that only work on heroes land on a dummy', () => {
  const c = boot('warden');
  const r = run(c, `const me=G.me;me.x=1500;me.y=1500;me.fx=1;me.fy=0;me.cds[0]=0;me.sr=[1,0,0];
    const d=PR.addDummy(me.x+60,me.y);const ok=cast(me,0,{dx:1,dy:0,f:1});({ok,stun:d.stunT>0||d.hp<d.maxHp,meter:PR.meter().hits})`);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.stun, true, 'the bash should hit the dummy');
  assert.ok(r.meter >= 1, 'and the meter counts it');
});

test('an enemy hero joins at your level, fights back, and leaves for good when it dies', () => {
  const c = boot('warden');
  const r = run(c, `PR.setLevel(G.me,7);const f=PR.addFoe('lancer');({key:f.key,lv:f.lv,ai:f.ai,team:f.team,near:Math.hypot(f.x-G.me.x,f.y-G.me.y)})`);
  assert.strictEqual(r.key, 'lancer'); assert.strictEqual(r.lv, 7); assert.strictEqual(r.ai, true); assert.strictEqual(r.team, 1);
  assert.ok(r.near < 400, 'it starts next to you');
  run(c, `const f=G.units.find(u=>u.prFoe);hurt(G.me,f,1e6,true)`);
  step(c, 2);
  assert.strictEqual(run(c, `G.units.some(u=>u.prFoe)`), false);
  assert.ok(run(c, `PR.meter().combo`) > 0);
  assert.strictEqual(run(c, `PR.addFoe().prFoe`), true, 'a random enemy works too');
  run(c, `PR.addDummy();PR.clearSpawns()`);
  assert.strictEqual(run(c, `G.units.some(u=>u.prFoe||u.dummy)`), false, 'Clear removes dummies and enemies');
});

test("Can't die keeps your hero standing; turning it off lets you fall", () => {
  const c = boot('warden');
  run(c, `PR.god=true;hurt({kind:'tower',team:1,x:G.me.x,y:G.me.y},G.me,1e7)`);
  assert.strictEqual(run(c, `!!G.me.dead`), false);
  run(c, `PR.god=false;hurt({kind:'tower',team:1,x:G.me.x,y:G.me.y},G.me,1e7)`);
  assert.strictEqual(run(c, `!!G.me.dead`), true);
  run(c, `PR.fullHeal(G.me)`);
  assert.strictEqual(run(c, `!G.me.dead&&G.me.hp===G.me.maxHp`), true, 'Full heal brings you straight back');
});

test('practice adds nothing to your record', () => {
  const c = boot('warden');
  const r = run(c, `const g0=localStorage.getItem('aa_games'),p0=localStorage.getItem('aa_profile');UI.end(true);({g:localStorage.getItem('aa_games')===g0,p:localStorage.getItem('aa_profile')===p0,running:G.running})`);
  assert.deepStrictEqual(r, { g: true, p: true, running: false });
});

test('other modes are untouched', () => {
  const c = makeContext({ plain: true });
  PRACTICE.runInContext(c);
  const r = run(c, `setupMatch(Object.assign({},matchOpts,{hero:'warden',lane:'top',mode:'classic'}));G.running=true;
    const foe=heroes().find(h=>h.team===1),hp=foe.hp+foe.sh;hurt(G.me,foe,50,true);
    ({n:heroes().length,mode:G.matchMode,meter:PR.meter().hits,hit:foe.hp+foe.sh<hp,tier:G.featTier})`);
  assert.strictEqual(r.n, 10); assert.strictEqual(r.mode, 'classic');
  assert.strictEqual(r.meter, 0, 'the meter only runs in practice'); assert.strictEqual(r.hit, true);
  assert.strictEqual(r.tier, 'full');
});

test('every panel button does something', () => {
  const c = boot('warden');
  const html = run(c, `PR.panelHTML(G.me)`), src = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'practice.js'), 'utf8');
  const acts = [...new Set([...html.matchAll(/data-pr="([^"]+)"/g)].map(m => m[1]))];
  assert.ok(acts.length >= 15, 'the panel lists its tools, found ' + acts.length);
  for (const a of acts) assert.ok(src.includes(`a==='${a}'`), a + ' has a handler');
  for (const want of ['Level 1', 'Add dummy', 'Add enemy hero', 'Reset now', 'Full heal', 'Send a wave', '3,000']) assert.ok(html.includes(want), 'panel shows ' + want);
});

test('the page loads the practice tool, Mini games has its tile, and it works offline', () => {
  const root = path.join(__dirname, '..', '..'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const pre = JSON.parse(fs.readFileSync(path.join(root, 'precache.json'), 'utf8'));
  const a = html.indexOf('<script src="js/wartableui.js">'), b = html.indexOf('<script src="js/practice.js">');
  assert.ok(a > 0 && b > a, 'practice.js loads after wartableui.js');
  const mini = html.slice(html.indexOf('<div id="mini"'), html.indexOf('<div id="wt"'));
  assert.ok(/id="ptB"[\s\S]*?<b>Practice tool<\/b>/.test(mini), 'the Mini games screen has a Practice tool tile');
  assert.ok(/data-go="mini"[^>]*><b>Mini games<\/b><span>[^<]*practice tool/i.test(html), 'the main menu says where to find it');
  assert.ok(pre.includes('js/practice.js'), 'practice.js is in precache.json');
});

if (failed) { console.log(`\n${failed} test(s) failed`); process.exit(1) }
console.log('\nall practice tests passed');
