// Story campaign (js/story.js): ten battles in order, the story cast, difficulty, rewards and the three special heroes.
// Run with:  cd server && TEST_SEED=1 node test/story.test.js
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
const STORY = new vm.Script(fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'story.js'), 'utf8'), { filename: 'story.js' });
// Pin the calendar so daily missions do not change the story coin payout from one day to the next.
const PINNED = Date.UTC(2026, 11, 23, 12, 0, 0);
function pinnedDate() {
  const RealDate = Date;
  function FakeDate(...args) {
    if (new.target) return args.length ? new RealDate(...args) : new RealDate(PINNED);
    return new RealDate(PINNED).toString();
  }
  FakeDate.now = () => PINNED;
  FakeDate.UTC = RealDate.UTC;
  FakeDate.parse = RealDate.parse;
  FakeDate.prototype = RealDate.prototype;
  return FakeDate;
}
function boot() { const c = makeContext({ plain: true, globals: { Date: pinnedDate() } }); STORY.runInContext(c); return c }
const run = (c, code) => { const v = vm.runInContext(`{${code}}`, c); return v === undefined ? v : JSON.parse(JSON.stringify(v)) };
function step(c, n) {
  run(c, `for(let i=0;i<${n};i++){update(1/30);for(let j=__timers.length-1;j>=0;j--)if(__timers[j].at<=G.T){const t=__timers.splice(j,1)[0];try{t.f()}catch(e){}}__clock=G.T}`);
}
const win = (c, ids) => run(c, `for(const id of ${JSON.stringify(ids)})ST.finish(id,true)`);

test('ten battles, every story hero exists, and no hero is on both teams', () => {
  const c = boot();
  const r = run(c, `ST.CH.map(b=>({id:b.id,mode:b.mode,keys:[...b.allies,...b.foes].map(x=>x.k),missing:[...b.allies,...b.foes].filter(x=>!HEROES[x.k]).map(x=>x.k),
    both:b.allies.filter(a=>b.foes.some(f=>f.k===a.k)).map(a=>a.k),size:b.mode==='duel'?1:b.size,na:b.allies.length,nf:b.foes.length,coins:b.coins,diff:b.diff,
    forms:[...b.allies,...b.foes].filter(x=>x.form).map(x=>[x.k,x.form,ST.FORMS[x.form].base])}))`);
  assert.strictEqual(r.length, 10);
  assert.strictEqual(new Set(r.map(b => b.id)).size, 10, 'battle ids are unique');
  for (const b of r) {
    assert.deepStrictEqual(b.missing, [], b.id + ' names a hero that does not exist');
    assert.deepStrictEqual(b.both, [], b.id + ' puts a hero on both teams');
    assert.strictEqual(new Set(b.keys).size, b.keys.length, b.id + ' repeats a hero');
    assert.ok(b.na <= b.size - 1 && b.nf <= b.size, b.id + ' has more story heroes than places');
    assert.ok(['easy', 'normal', 'hard'].includes(b.diff));
    for (const [k, , base] of b.forms) assert.strictEqual(k, base, b.id + ': a special hero sits on its base hero');
  }
  for (let i = 1; i < 10; i++) assert.ok(r[i].coins >= r[i - 1].coins, 'rewards grow');
  assert.strictEqual(r[0].diff, 'easy'); assert.strictEqual(r[9].diff, 'hard');
  assert.ok(r[9].size === 5 && r[0].size === 1, 'from a duel to a full 5v5');
});

test('battles open in order, progress is saved, and only the first win pays', () => {
  const c = boot();
  let r = run(c, `({open:ST.CH.map((b,i)=>ST.isOpen(i)),next:ST.next(),n:ST.progress()})`);
  assert.deepStrictEqual(r.open, [true, false, false, false, false, false, false, false, false, false]);
  assert.strictEqual(r.next, 0);
  r = run(c, `({lose:ST.finish('gate',false),first:ST.finish('gate',true),again:ST.finish('gate',true),open:ST.isOpen(1),two:ST.isOpen(2)})`);
  assert.deepStrictEqual(r.lose, { win: false, first: false, coins: 0, unlock: null, next: -1 });
  assert.deepStrictEqual(r.first, { win: true, first: true, coins: 100, unlock: null, next: 1 });
  assert.strictEqual(r.again.coins, 0, 'a replay pays nothing');
  assert.ok(r.open && !r.two);
  r = run(c, `ST.finish('ford',true);ST.finish('pit',true)`);
  r = run(c, `({saved:JSON.parse(localStorage.getItem('aa_story')).done,sun:ST.unlocked('sunforged'),ecl:ST.unlocked('eclipse')})`);
  assert.deepStrictEqual(r.saved, ['gate', 'ford', 'pit']);
  assert.ok(r.sun && !r.ecl, 'battle 3 unlocks Sunforged Vael only');
  // a fresh load reads the save back
  run(c, `localStorage.setItem('aa_story',JSON.stringify({done:['gate','nope','gate'],pick:{key:'vael',form:'eclipse'}}))`);
  const c2 = makeContext({ plain: true });
  vm.runInContext(`localStorage.setItem('aa_story',${JSON.stringify(JSON.stringify({ done: ['gate', 'nope', 'gate'], pick: { key: 'vael', form: 'eclipse' } }))})`, c2);
  STORY.runInContext(c2);
  r = run(c2, `({done:ST.load().done,pick:ST.load().pick})`);
  assert.deepStrictEqual(r.done, ['gate'], 'unknown and repeated ids are dropped');
  assert.deepStrictEqual(r.pick, { key: 'vael', form: null }, 'a form that does not belong to the hero is dropped');
});

test('each battle sets up its mode, teams, story cast, levels, gold and boss', () => {
  const c = boot();
  for (let i = 0; i < 10; i++) {
    const r = run(c, `const b=ST.CH[${i}];const me=ST.begin(${i},'warden');const H=heroes();
      ({mode:G.matchMode,story:G.story,fog:G.fog,night:G.nightOn,theme:ENV.theme,lanes:(G.lanesOn||[]).length,
        t0:H.filter(h=>h.team===0).map(h=>h.key),t1:H.filter(h=>h.team===1).map(h=>h.key),
        lv0:H.filter(h=>h.team===0).map(h=>h.lv),lv1:H.filter(h=>h.team===1).map(h=>h.lv),gold1:H.filter(h=>h.team===1).map(h=>h.gold),gold0:H.filter(h=>h.team===0).map(h=>h.gold),
        boss:H.filter(h=>h.boss).map(h=>[h.key,h.boss,h.maxHp,h.hp]),forms:H.filter(h=>h.form).map(h=>[h.team,h.key,h.form,h.H.name]),me:me.key,
        want:{a:b.allies.map(x=>x.k),f:b.foes.map(x=>x.k),size:b.mode==='duel'?1:b.size,lanes:b.mode==='duel'?1:b.lanes,fog:b.mode==='duel'?true:b.fog,night:b.mode==='duel'?false:b.night,theme:b.theme,lv:b.lv||1,foeLv:b.foeLv||0,gold:b.gold,foeGold:b.foeGold||0,mode:b.mode,id:b.id,
          forms:[...b.allies.map(x=>[0,x.k,x.form]),...b.foes.map(x=>[1,x.k,x.form])].filter(x=>x[2])}})`);
    const w = r.want;
    assert.strictEqual(r.mode, w.mode, w.id); assert.strictEqual(r.story, w.id);
    assert.strictEqual(r.fog, w.fog, w.id + ' fog'); assert.strictEqual(r.night, w.night, w.id + ' night'); assert.strictEqual(r.theme, w.theme);
    assert.strictEqual(r.lanes, w.lanes, w.id + ' lanes');
    assert.strictEqual(r.t0.length, w.size, w.id + ' team size'); assert.strictEqual(r.t1.length, w.size, w.id + ' enemy size');
    assert.strictEqual(r.t0[0], 'warden', 'you are the first hero of your team');
    assert.deepStrictEqual(r.t0.slice(1, 1 + w.a.length), w.a, w.id + ' allies');
    assert.deepStrictEqual(r.t1.slice(0, w.f.length), w.f, w.id + ' foes');
    const all = [...r.t0, ...r.t1];
    assert.strictEqual(new Set(all).size, all.length, w.id + ' has a hero twice: ' + all);
    for (const lv of r.lv0) assert.strictEqual(lv, w.lv, w.id + ' your team level');
    for (const lv of r.lv1) assert.strictEqual(lv, w.lv + w.foeLv, w.id + ' enemy level');
    if (w.gold) for (const g of r.gold0) assert.strictEqual(g, w.gold);
    if (w.gold) for (const g of r.gold1) assert.strictEqual(g, w.gold + w.foeGold);
    else if (w.foeGold) for (const g of r.gold1) assert.strictEqual(g, 300 + w.foeGold);
    assert.deepStrictEqual(r.forms.map(f => f.slice(0, 3)), w.forms, w.id + ' special heroes');
    for (const [, mult, mx, hp] of r.boss) { assert.ok(mult > 1); assert.strictEqual(hp, mx, 'a boss starts at full health') }
  }
  // a boss has more health than the same hero would
  const r = run(c, `ST.begin(2,'warden');const t=heroes().find(h=>h.key==='torva');const boss=t.maxHp;t.boss=0;calc(t);const plain=t.maxHp;t.boss=1.15;calc(t);({boss,plain,back:t.maxHp})`);
  assert.ok(Math.abs(r.boss - Math.round(r.plain * 1.15)) <= 1, 'Torva has 15% more health: ' + JSON.stringify(r));
  assert.strictEqual(r.back, r.boss);
});

test('the Start button goes through the normal startGame and still sets up the story battle', () => {
  const c = boot();
  win(c, ['gate', 'ford', 'pit', 'pass']);
  const r = run(c, `matchOpts.mode='classic';ST.play(4,'warden',null);
    ({story:G.story,mode:G.matchMode,size:heroes().filter(h=>h.team===1).length,lanes:G.lanesOn.length,night:G.nightOn,foes:heroes().filter(h=>h.team===1).map(h=>h.key),armed:ST.armed(),running:G.running})`);
  assert.strictEqual(r.story, 'raid'); assert.strictEqual(r.mode, 'custom'); assert.strictEqual(r.size, 4); assert.strictEqual(r.lanes, 3);
  assert.strictEqual(r.night, true); assert.deepStrictEqual(r.foes, ['nyx', 'kagero', 'sable', 'ixa']); assert.strictEqual(r.armed, -1);
  const locked = run(c, `G.story=null;ST.play(6,'warden',null);G.story`);
  assert.strictEqual(locked, null, 'a locked battle does not start');
});

test('a normal match after a story battle is untouched', () => {
  const c = boot();
  run(c, `ST.begin(9,'warden');G.running=true`);
  const r = run(c, `setupMatch(Object.assign({},matchOpts,{mode:'classic',hero:'warden',lane:'top'}));
    ({story:G.story,boss:heroes().filter(h=>h.boss).length,forms:heroes().filter(h=>h.form).length,lv:heroes().map(h=>h.lv),diff:SET.diff})`);
  assert.strictEqual(r.story, null); assert.strictEqual(r.boss, 0); assert.strictEqual(r.forms, 0);
  assert.ok(r.lv.every(l => l === 1));
});

test('the story sets the AI difficulty only during its battles and never saves it', () => {
  const c = boot();
  run(c, `SET.diff='easy';saveSet()`);
  let r = run(c, `ST.begin(9,'warden');G.running=true;const during=SET.diff;saveSet();const saved=JSON.parse(localStorage.getItem('aa_settings')).diff;
    SET.diff='normal';const changed=SET.diff;G.running=false;({during,saved,changed,after:SET.diff})`);
  assert.strictEqual(r.during, 'hard', 'battle 10 plays on hard');
  assert.strictEqual(r.saved, 'easy', 'your own setting is what gets saved');
  assert.strictEqual(r.changed, 'hard', 'the battle keeps its difficulty');
  assert.strictEqual(r.after, 'normal', 'your new choice is there after the battle');
});

test('special heroes: new skill, own name and colours, hidden skin line, and only once unlocked', () => {
  const c = boot();
  let r = run(c, `({k:ST.FORM_IDS.map(id=>{const F=ST.FORMS[id],H=ST.formDef(id),B=HEROES[F.base];
      return{id,base:F.base,name:H.name,s0:H.sk[0].n===B.sk[0].n,s1:H.sk[1].n,b1:B.sk[1].n,s2:H.sk[2].n===B.sk[2].n,lv1:H.sk[1].lv,d:H.sk[1].d,role:H.role===B.role,
        valid:HERO_SKINS.valid('story_'+id),listed:HERO_SKINS.list(F.base).some(x=>x.line==='story_'+id),baseName:B.name,c1:H.c1!==B.c1}}),n:Object.keys(HEROES).length})`);
  assert.strictEqual(r.n, 50, 'no new hero keys: specials are versions of existing heroes');
  for (const f of r.k) {
    assert.ok(f.s0 && f.s2 && f.role, f.id + ' keeps the other skills and role');
    assert.notStrictEqual(f.s1, f.b1, f.id + ' has a new second skill');
    assert.strictEqual(f.lv1, 3);
    assert.ok(f.valid && !f.listed, f.id + ' has a hidden skin line, not sold in the shop');
    assert.ok(f.c1, f.id + ' has its own colours');
    assert.notStrictEqual(f.name, f.baseName);
  }
  // locked: picking it gives the base hero
  r = run(c, `ST.setPick('vael','sunforged');const a=mkHero('vael',0,false,'top');({form:a.form||null,pick:ST.load().pick})`);
  assert.strictEqual(r.form, null); assert.deepStrictEqual(r.pick, { key: 'vael', form: null });
  win(c, ['gate', 'ford', 'pit']);
  r = run(c, `ST.setPick('vael','sunforged');const a=mkHero('vael',0,false,'top'),ai=mkHero('vael',1,true,'top'),o=mkHero('lancer',0,false,'top');
    ({form:a.form,name:a.H.name,skin:a.skin,skill:a.H.sk[1].n,ai:ai.form||null,other:o.form||null,hp:a.maxHp,base:ai.maxHp})`);
  assert.strictEqual(r.form, 'sunforged'); assert.strictEqual(r.name, 'Sunforged Vael'); assert.strictEqual(r.skin, 'story_sunforged');
  assert.strictEqual(r.skill, 'Dawnbreak');
  assert.strictEqual(r.ai, null, 'AI heroes are never changed by your pick');
  assert.strictEqual(r.other, null);
  assert.ok(Math.abs(r.hp - Math.round(r.base * run(c, `ST.FORMS.sunforged.hp`))) <= 1, 'health follows the form');
  r = run(c, `ST.setPick('vael','sunforged');G.net=true;const a=mkHero('vael',0,false,'top');G.net=null;a.form||null`);
  assert.strictEqual(r, null, 'never online');
  r = run(c, `ST.setPick('vael',null);mkHero('vael',0,false,'top').form||null`);
  assert.strictEqual(r, null, 'picking the base card again gives plain Vael');
});

test('traits act on skill hits on enemy heroes, not on basic attacks', () => {
  const c = boot();
  run(c, `setupWorld('rush','warden','upm');G.units=[];`);
  // Dawnfire: a burn of 3% max health over 2 seconds
  let r = run(c, `const s=mkHero('vael',0,true,'upm'),t=mkHero('warden',1,true,'upm');ST.applyForm(s,'sunforged');G.units.push(s,t);s.x=t.x=500;s.y=t.y=500;
    t.sh=0;hurt(s,t,10,true);const atk=!!t.stBurn;t.hp=t.maxHp;t.sh=0;hurt(s,t,10,false);const hp0=t.hp;
    for(let i=0;i<70;i++){for(const f of HOOK.update)try{f(1/30)}catch(e){}}({atk,burnt:hp0-t.hp,max:t.maxHp,left:!!t.stBurn})`);
  assert.strictEqual(r.atk, false, 'basic attacks do not burn');
  assert.ok(r.burnt > 0 && r.burnt <= r.max * .03 + 1, 'the burn deals up to 3% max health: ' + JSON.stringify(r));
  assert.strictEqual(r.left, false, 'the burn ends');
  // Eclipse: a 20% slow; a stronger slow is kept
  r = run(c, `const s=mkHero('selune',0,true,'upm'),t=mkHero('warden',1,true,'upm');ST.applyForm(s,'eclipse');G.units.push(s,t);
    t.sh=0;hurt(s,t,5,false);const a=[t.slow,t.slowT];t.slow=.5;t.slowT=.4;hurt(s,t,5,false);({a,b:[t.slow,t.slowT]})`);
  assert.deepStrictEqual(r.a, [.2, 1.5]); assert.deepStrictEqual(r.b, [.5, .4]);
  // Hollow Crown: heal 15% of skill damage dealt to heroes, on top of anything plain Mortis heals
  const hit = (form, atk) => run(c, `const s=mkHero('mortis',0,true,'upm'),t=mkHero('lancer',1,true,'upm');${form ? "ST.applyForm(s,'hollow');" : ''}G.units.push(s,t);
    s.hp=s.maxHp-800;t.sh=0;const b=t.hp,h0=s.hp;hurt(s,t,200,${atk});({dealt:b-t.hp,healed:s.hp-h0})`);
  const sk = hit(true, false), skPlain = hit(false, false), at = hit(true, true), atPlain = hit(false, true);
  assert.ok(sk.dealt > 0 && Math.abs((sk.healed - skPlain.healed) - sk.dealt * .15) < 1, 'heals 15% of skill damage: ' + JSON.stringify([sk, skPlain]));
  assert.ok(Math.abs(at.healed - atPlain.healed) < 1, 'no extra healing from basic attacks: ' + JSON.stringify([at, atPlain]));
  // allies are never touched
  r = run(c, `const s=mkHero('vael',0,true,'upm'),t=mkHero('warden',0,true,'upm');ST.applyForm(s,'sunforged');G.units.push(s,t);hurt(s,t,10,false);!!t.stBurn`);
  assert.strictEqual(r, false);
});

test('the special heroes are fair: each does about as well as its base hero against other heroes', () => {
  // level 8 duels with three tier II items each, against six heroes of different roles, both sides of the map
  const c = boot();
  for (const id of ['sunforged', 'eclipse', 'hollow']) {
    const r = run(c, `const F=ST.FORMS['${id}'],opps=['warden','lancer','reaver','ranger','mystic','kagero'],out={};
      for(const form of[null,'${id}']){let w=0,n=0;
        for(const o of opps)for(let k=0;k<4;k++){setupWorld('rush','warden','upm');G.mode='sim';G.matchMode='rush';
          const a=mkHero(F.base,k%2,true,'upm'),b=mkHero(o,1-k%2,true,'upm');if(form)ST.applyForm(a,form);
          for(const h of[a,b]){while(h.lv<8){h.lv++;h.pts++;if(h.sr)h.sp=(h.sp||0)+1}calc(h);for(let q=0;q<20&&h.sr&&h.sp>0;q++){const sp=h.sp;aiLearn(h);if(h.sp===sp)break}if(h.pts)aiSpend(h);
            for(const it of BUILDS[h.H.role].slice(0,3)){const x=Object.create(IT[it]);x.tier=2;x.spent=0;h.items.push(x)}calc(h);h.hp=h.maxHp;h.sh=h.st.sh}
          G.units=[a,b];a.x=1500-60;b.x=1500+60;a.y=b.y=1500+((k*37)%90-45);if(k%4>1){a.x+=120;b.x+=120}
          for(let t=0;t<60*30&&!a.dead&&!b.dead;t++)update(1/30);
          n++;if(b.dead&&!a.dead)w++;else if(a.dead===b.dead)w+=.5}
        out[form?'form':'base']=w/n}out`);
    console.log(`     ${id}: wins ${Math.round(r.form * 100)}% of duels, base hero ${Math.round(r.base * 100)}%`);
    assert.ok(Math.abs(r.form - r.base) <= .2, `${id} should be close to its base hero: ${JSON.stringify(r)}`);
  }
});

test('the end of a story battle pays coins once, unlocks the special hero and clears the story flag', () => {
  const c = boot();
  win(c, ['gate', 'ford']);
  let r = run(c, `ST.begin(2,'warden');G.running=true;const c0=Wallet.coins();UI.end(true);({story:G.story,coins:Wallet.coins()-c0,sun:ST.unlocked('sunforged'),done:ST.isDone('pit'),diffOff:SET.diff})`);
  assert.strictEqual(r.story, null);
  assert.ok(r.coins >= 150, 'the story coins are added on top of the usual match coins: ' + r.coins);
  assert.ok(r.sun && r.done);
  r = run(c, `ST.begin(2,'warden');G.running=true;const c0=Wallet.coins();UI.end(true);({coins:Wallet.coins()-c0})`);
  assert.ok(r.coins < 150, 'a replay only pays the usual match coins: ' + r.coins);
  r = run(c, `ST.begin(3,'warden');G.running=true;UI.end(false);({done:ST.isDone('pass'),story:G.story})`);
  assert.strictEqual(r.done, false); assert.strictEqual(r.story, null);
  // the battle counts for the Ascent like any other match
  r = run(c, `JSON.parse(localStorage.getItem('aa_profile')).games`);
  assert.ok(r >= 3, 'story battles are counted as games');
});

test('a whole story battle plays out on its own without errors', () => {
  const c = boot();
  run(c, `ST.begin(9,'warden');G.running=true;G.me.ai=true`);
  step(c, 30 * 90);
  const r = run(c, `({T:Math.round(G.T),heroes:heroes().length,dead:heroes().filter(h=>h.dead).length,boss:heroes().find(h=>h.form==='hollow').H.name})`);
  assert.ok(r.T >= 85); assert.strictEqual(r.heroes, 10); assert.strictEqual(r.boss, 'The Hollow King');
});

if (failed) { console.log(`\n${failed} failed`); process.exit(1) } else console.log('\nall passed');
