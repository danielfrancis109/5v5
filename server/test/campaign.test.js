// Hero Cards campaign: unlocks, upgrades, a rising stage curve, legal elixir, and save/load.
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
function boot() {
  const c = makeContext({ plain: true });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'cards.js'), 'utf8'), c, { filename: 'js/cards.js' });
  return c;
}

test('every card has an unlock path and every later stage is harder', () => {
  const c = boot();
  const r = JSON.parse(JSON.stringify(vm.runInContext(`(()=>{
    const have=new Set(CB.STARTER);
    for(const s of CB.STAGES) for(const k of s.unlock) have.add(k);
    const missing=CB.pool().map(x=>x.key).filter(k=>!have.has(k));
    const vague=CB.pool().filter(x=>!CB.howToUnlock(x.key)||/later stage/i.test(CB.howToUnlock(x.key))).map(x=>x.key);
    const powers=CB.STAGES.map(s=>CB.stagePower(s.id));
    let rise=true; for(let i=1;i<powers.length;i++) if(!(powers[i]>powers[i-1])) rise=false;
    return {n:CB.STAGES.length, missing, vague, rise, chapters:[...new Set(CB.STAGES.map(s=>s.chapter))], bosses:CB.STAGES.filter(s=>s.boss).map(s=>s.id)};
  })()`, c)));
  assert.ok(r.n >= 30, `only ${r.n} stages`);
  assert.deepStrictEqual(r.missing, []);
  assert.deepStrictEqual(r.vague, []);
  assert.ok(r.rise);
  assert.deepStrictEqual(r.chapters, ['River Kingdom', 'Seal Wilds', 'Colossus Crown']);
  assert.deepStrictEqual(r.bosses, [10, 20, 30]);
});

test('stages get harder and later stages stay locked until you win', () => {
  const c = boot();
  const r = vm.runInContext(`(()=>{
    const p=CB.campBlank();
    const powers=CB.STAGES.map(s=>CB.stagePower(s.id));
    let rise=true; for(let i=1;i<powers.length;i++) if(!(powers[i]>powers[i-1])) rise=false;
    const locked=CB.stageOpen(p,2)===false && CB.stageOpen(p,1)===true;
    const ai=CB.STAGES.map(s=>s.ai);
    return {n:CB.STAGES.length, rise, locked, first:ai[0], last:ai[ai.length-1], bosses:CB.STAGES.filter(s=>s.boss).length};
  })()`, c);
  assert.ok(r.n >= 10, `only ${r.n} stages`);
  assert.ok(r.rise, 'stage power does not rise');
  assert.ok(r.locked, 'stage 2 should be locked on a new save');
  assert.strictEqual(r.first, 'easy');
  assert.strictEqual(r.last, 'hard');
  assert.ok(r.bosses >= 3, 'need a boss every few stages');
});

test('wins unlock cards, chests and gold raise a card level, and the save round-trips', () => {
  const c = boot();
  const r = vm.runInContext(`(()=>{
    const p=CB.campBlank();
    const before=p.unlocked.slice();
    const award=CB.campAward(p,1,{win:false,crowns:3,time:90});
    const no=p.unlocked.length;
    const win=CB.campAward(p,1,{win:true,crowns:2,time:90});
    const chest=CB.campChest(p,7);
    p.copies.swords=1; p.gold=CB.upgradeCost(p.levels.swords||1);
    const up=CB.campUpgrade(p,'swords');
    const poor=CB.campUpgrade(p,'swords');
    const again=CB.campLoad(CB.campSave(p));
    const deck=CB.campSetDeck(p,0,p.unlocked.slice(0,8));
    return {before:before.length, no, stars:win.stars, unlocks:win.unlocks, gold:win.gold, chest:chest&&chest.card, lv:p.levels.swords, poor, deck,
      loaded:again.levels.swords, open2:CB.stageOpen(again,2), avg:CB.campAvg(CB.activeDeck(again)), how:CB.howToUnlock('colossus')};
  })()`, c);
  assert.strictEqual(r.before, 8);
  assert.strictEqual(r.no, 8, 'a loss must not unlock cards');
  assert.ok(r.stars >= 2 && r.unlocks.length >= 1 && r.gold > 0);
  assert.ok(r.chest);
  assert.strictEqual(r.lv, 2);
  assert.strictEqual(r.poor, false, 'an upgrade without a spare copy and gold should fail');
  assert.strictEqual(r.deck, true);
  assert.strictEqual(r.loaded, 2);
  assert.strictEqual(r.open2, true);
  assert.ok(r.avg > 0);
  assert.ok(/stage/i.test(r.how), r.how);
});

test('stage enemies are stronger later and the AI never spends elixir it does not have', () => {
  const c = boot();
  const r = vm.runInContext(`(()=>{
    const p=CB.campBlank();
    const a=CB.stageMatch(1,p,3), b=CB.stageMatch(12,p,3);
    const hp=S=>S.units.find(u=>u.kind==='spire'&&u.side===1).max;
    let min=99, played=0, illegal=0;
    const S=a;
    for(let i=0;i<30*40;i++){const before=S.p[1].aether;CB.aiStep(S,1,1/30);CB.step(S,1/30);
      if(S.p[1].aether<before-1e-6){const spent=before-S.p[1].aether; if(spent>10.01) illegal++}
      if(S.p[1].aether<-1e-6) illegal++;
      min=Math.min(min,S.p[1].aether); played=S.stats[1].played}
    const mul=b.sideLv[1]/a.sideLv[1];
    return {hp1:hp(a), hp12:hp(b), lv1:a.sideLv[1], lv12:b.sideLv[1], min, played, illegal, mul};
  })()`, c);
  assert.ok(r.hp12 > r.hp1, `stage 12 towers ${r.hp12} should outlast stage 1 ${r.hp1}`);
  assert.ok(r.lv12 > r.lv1);
  assert.strictEqual(r.illegal, 0);
  assert.ok(r.min >= -0.001, `elixir went to ${r.min}`);
  assert.ok(r.played >= 1, 'the stage AI never played a card');
});

if (failed) { console.log(`\n${failed} test(s) failed`); process.exit(1) }
console.log('\nall campaign tests passed');
