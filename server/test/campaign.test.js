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
    const loose=CB.pool().map(x=>x.key).filter(k=>!have.has(k));
    const bad=loose.filter(k=>{const how=CB.howToUnlock(k)||'';return !/15%/.test(how)||/later stage|not in this campaign/i.test(how)});
    const vague=CB.pool().filter(x=>!CB.howToUnlock(x.key)||/later stage|not in this campaign/i.test(CB.howToUnlock(x.key))).map(x=>x.key);
    const powers=CB.STAGES.map(s=>CB.stagePower(s.id));
    let rise=true; for(let i=1;i<powers.length;i++) if(!(powers[i]>powers[i-1])) rise=false;
    const one=CB.STAGES.every(s=>s.unlock.length===1);
    const col=CB.STAGES.find(s=>s.unlock.includes('colossus'));
    return {n:CB.STAGES.length, bad, vague, rise, one, col:col&&col.id, chest:loose.length, chapters:[...new Set(CB.STAGES.map(s=>s.chapter))], bosses:CB.STAGES.filter(s=>s.boss).map(s=>s.id)};
  })()`, c)));
  assert.ok(r.n >= 30, `only ${r.n} stages`);
  assert.deepStrictEqual(r.bad, []);
  assert.deepStrictEqual(r.vague, []);
  assert.strictEqual(r.one, true);
  assert.strictEqual(r.col, 30);
  assert.ok(r.chest > 0, 'cards past the stage path should stay in the chest');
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
  assert.strictEqual(r.before, 7);
  assert.strictEqual(r.no, 7, 'a loss must not unlock cards');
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

test('a new campaign starts with 7 cards and the first win awards exactly one', () => {
  const c = boot();
  const r = JSON.parse(JSON.stringify(vm.runInContext(`(()=>{
    const p=CB.campBlank();
    const keys=p.unlocked.slice();
    const spell=keys.includes('arrows')&&CB.card('arrows').spell;
    const tank=keys.includes('golem')&&CB.card('golem').role==='Tank';
    const first=CB.stageBy(1).unlock.slice();
    const loss=CB.campAward(p,1,{win:false,crowns:0,time:20});
    const win=CB.campAward(p,1,{win:true,crowns:2,time:90});
    const again=CB.campAward(p,1,{win:true,crowns:3,time:120});
    const deck=CB.activeDeck(p);
    return {keys, n:keys.length, spell:!!spell, tank:!!tank, brute:keys.includes('brute'), first, loss:loss.unlocks,
      win:win.unlocks, again:again.unlocks, owned:p.unlocked.length, deck:deck.length, deckCap:CB.deckCap(p)};
  })()`, c)));
  assert.strictEqual(r.n, 7);
  assert.deepStrictEqual(r.keys, ['swords', 'squad', 'archers', 'wolf', 'golem', 'arrows', 'warden']);
  assert.strictEqual(r.spell, true, 'the starter needs a spell');
  assert.strictEqual(r.tank, true, 'the starter needs a tank');
  assert.strictEqual(r.brute, false);
  assert.deepStrictEqual(r.first, ['brute']);
  assert.deepStrictEqual(r.loss, []);
  assert.deepStrictEqual(r.win, ['brute']);
  assert.deepStrictEqual(r.again, []);
  assert.strictEqual(r.owned, 8);
  assert.strictEqual(r.deck, 8, 'owning the 8th card fills the deck up to 8');
  assert.strictEqual(r.deckCap, 8);
});

test('the deck stays under 8 while fewer than 8 cards are owned, and a hand of 4 still cycles', () => {
  const c = boot();
  const r = JSON.parse(JSON.stringify(vm.runInContext(`(()=>{
    const p=CB.campBlank();
    const set=CB.campSetDeck(p,0,p.unlocked.slice());
    const S=CB.stageMatch(1,p,4);
    const P=S.p[0];
    P.aether=10;
    const played=P.hand[0], next=P.queue[0];
    const u=CB.play(S,0,0,4,24);
    const blank=P.hand.some(k=>!k);
    return {set, deck:P.deck.length, hand:P.hand.length, queue:P.queue.length, ai:S.p[1].deck.length,
      played:!!u, cycled:P.hand[0]===next&&P.queue[P.queue.length-1]===played, blank, q:P.queue.length};
  })()`, c)));
  assert.strictEqual(r.set, true);
  assert.strictEqual(r.deck, 7);
  assert.strictEqual(r.hand, 4);
  assert.strictEqual(r.queue, 3);
  assert.strictEqual(r.ai, 8);
  assert.strictEqual(r.played, true);
  assert.strictEqual(r.cycled, true);
  assert.strictEqual(r.blank, false);
});

test('an existing save keeps cards it already owns', () => {
  const c = boot();
  const r = JSON.parse(JSON.stringify(vm.runInContext(`(()=>{
    const old={gold:500,stars:{1:3},cleared:[1],unlocked:['swords','squad','archers','wolf','golem','arrows','warden','brute','freeze'],
      levels:{swords:4},copies:{swords:2},chests:1,decks:[['swords','squad','archers','wolf','golem','arrows','warden','brute']],deckI:0,v:1};
    const loaded=CB.campLoad(old);
    const partial=CB.campLoad({unlocked:['swords','golem'],gold:10,decks:[['swords']],v:1});
    const many=CB.pool().map(x=>x.key).slice(0,20);
    const big=CB.campLoad({unlocked:many,decks:[many.slice(0,8)],v:1});
    const fresh=CB.campLoad(CB.campSave(CB.campBlank()));
    return {kept:loaded.unlocked.length, brute:loaded.unlocked.includes('brute'), freeze:loaded.unlocked.includes('freeze'),
      lv:loaded.levels.swords, gold:loaded.gold, oldDeck:loaded.decks[0].length,
      partial:partial.unlocked.length, partialBrute:partial.unlocked.includes('brute'), partialSpell:partial.unlocked.includes('arrows'), partialDeck:partial.decks[0].length,
      big:big.unlocked.length, bigDeck:big.decks[0].length, fresh:fresh.unlocked.slice(), freshDeck:fresh.decks[0].length};
  })()`, c)));
  assert.strictEqual(r.kept, 9);
  assert.strictEqual(r.brute, true);
  assert.strictEqual(r.freeze, true);
  assert.strictEqual(r.lv, 4);
  assert.strictEqual(r.gold, 500);
  assert.strictEqual(r.oldDeck, 8);
  assert.strictEqual(r.partial, 7);
  assert.strictEqual(r.partialBrute, false);
  assert.strictEqual(r.partialSpell, true);
  assert.strictEqual(r.partialDeck, 7);
  assert.strictEqual(r.big, 20);
  assert.strictEqual(r.bigDeck, 8);
  assert.deepStrictEqual(r.fresh, ['swords', 'squad', 'archers', 'wolf', 'golem', 'arrows', 'warden']);
  assert.strictEqual(r.freshDeck, 7);
});

test('Next Stage opens the following stage after a win, and a loss offers a retry', () => {
  const c = boot();
  const r = JSON.parse(JSON.stringify(vm.runInContext(`(()=>{
    const p=CB.campBlank();
    const before=CB.resultActions(p,1,true);
    const loss=CB.resultActions(p,1,false);
    CB.campAward(p,1,{win:true,crowns:1,time:40});
    const go=CB.resultActions(p,1,true);
    for(let i=1;i<=30;i++) p.stars[i]=1;
    const last=CB.resultActions(p,30,true);
    return {before, loss, go, last, open2:CB.stageOpen(p,2)};
  })()`, c)));
  assert.strictEqual(r.before.next, 0);
  assert.strictEqual(r.before.primary, 'map');
  assert.strictEqual(r.loss.primary, 'retry');
  assert.strictEqual(r.loss.next, 0);
  assert.strictEqual(r.loss.retry, 1);
  assert.strictEqual(r.go.primary, 'next');
  assert.strictEqual(r.go.next, 2);
  assert.strictEqual(r.go.replay, 1);
  assert.strictEqual(r.open2, true);
  assert.strictEqual(r.last.next, 0);
  assert.strictEqual(r.last.primary, 'map');
});

if (failed) { console.log(`\n${failed} test(s) failed`); process.exit(1) }
console.log('\nall campaign tests passed');
