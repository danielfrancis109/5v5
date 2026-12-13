// Tower Arrow Volley and Bomb charges: they drop when used, refuse at zero,
// open only while a tower is taking hero or minion damage, and the online
// action is the server's. Charges never come back.
'use strict';
const assert = require('assert');
const vm = require('vm');
const { makeContext } = require('../sandbox');

let failed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); console.log(`ok   ${name} (${Date.now() - t0} ms)`) }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e && e.stack || e}`) }
}
function step(c, n, dt) {
  vm.runInContext(`for(let i=0;i<${n};i++){update(${dt});for(let j=__timers.length-1;j>=0;j--)if(__timers[j].at<=G.T){const t=__timers.splice(j,1)[0];try{t.f()}catch(e){}}__clock=G.T}`, c);
}

test('charges drop, stop at zero, and only while the tower is under attack', () => {
  const c = makeContext({ plain: true });
  const r = vm.runInContext(`(()=>{
    setupMatch(Object.assign({},matchOpts,{hero:'warden',lane:'top',mode:'classic'}));
    G.running=true;for(const h of heroes())h.ai=false;
    const tw=G.units.find(u=>u.kind==='tower'&&u.team===0&&!u.core&&!u.guard);
    const quiet=G.units.find(u=>u.kind==='tower'&&u.team===0&&u!==tw);
    const me=G.me,foe=heroes().find(h=>h.team===1);
    const o={startA:tw.arrows,startB:tw.bombs,cold:towerOrd(me,tw,'arrows'),quietB:quiet.bombs};
    foe.hp=foe.maxHp=9000;foe.x=tw.x+36;foe.y=tw.y;hurt(foe,tw,80);
    o.hot=towerHot(tw);o.marked=tw.under>=0;
    for(const u of G.units)if(u.kind==='tower')u.atkCd=99;
    const hp0=foe.hp;
    o.fired=towerOrd(me,tw,'arrows');o.arrows=tw.arrows;
    for(let i=0;i<20;i++)update(1/30);
    o.hp=foe.hp;o.hp0=hp0;o.volley=G.fx.some(f=>f.k==='volley'||f.k==='ordboom');
    o.gap=towerOrd(me,tw,'arrows');tw.ordAt=0;
    tw.arrows=1;tw.ordAt=0;o.last=towerOrd(me,tw,'arrows');o.zero=tw.arrows;o.refused=towerOrd(me,tw,'arrows');
    tw.ordAt=0;o.bomb=towerOrd(me,tw,'bomb');o.bombs=tw.bombs;const hp1=foe.hp;
    for(let i=0;i<24;i++)update(1/30);
    o.stun=foe.stunT;o.hp2=foe.hp;o.hp1=hp1;o.lob=G.fx.some(f=>f.k==='lob'||f.k==='ordboom');
    const before=tw.bombs;tw.under=G.T-6;tw.ordAt=0;o.late=towerOrd(me,tw,'bomb');o.bombsLate=tw.bombs;o.beforeLate=before;
    foe.x=tw.x+30;foe.y=tw.y;hurt(foe,tw,40);tw.ordAt=0;
    const bot=heroes().find(h=>h.team===0&&h!==me);bot.ai=true;bot.x=tw.x;bot.y=tw.y;
    const b0=tw.bombs;update(1/30);o.bot=tw.bombs<b0||tw.arrows<o.zero;
    return o})()`, c);
  assert.strictEqual(r.startA, 3);
  assert.strictEqual(r.startB, 2);
  assert.strictEqual(r.cold, false);
  assert.ok(r.hot && r.marked, 'damage from an enemy hero opens the tower');
  assert.strictEqual(r.fired, true);
  assert.strictEqual(r.arrows, 2);
  assert.ok(r.hp < r.hp0, 'the volley damaged the hero on the tower');
  assert.ok(r.volley, 'arrow volley was drawn');
  assert.strictEqual(r.gap, false, 'a tower cannot fire again immediately');
  assert.strictEqual(r.last, true);
  assert.strictEqual(r.zero, 0);
  assert.strictEqual(r.refused, false);
  assert.strictEqual(r.bomb, true);
  assert.strictEqual(r.bombs, 1);
  assert.ok(r.stun > 0, 'the bomb stuns');
  assert.ok(r.hp2 < r.hp, 'the bomb dealt more damage');
  assert.strictEqual(r.late, false);
  assert.strictEqual(r.bombsLate, r.beforeLate, 'an old hit does not let the tower fire');
  assert.ok(r.bot, 'a bot spends a charge when a hero is on the tower');
  assert.strictEqual(r.quietB, 2);
});

test('online: the server spends the charge and the snapshot carries it', () => {
  const c = makeContext();
  const SV = vm.runInContext('SV', c);
  SV.setup({ mode: 'classic', size: 5, lanes: 4, fog: false, night: false, speed: 1, theme: 'summer', diff: 'normal' },
    [{ pid: 'A', team: 0, hero: 'warden', lane: 'top', spell: 'flicker' }, { pid: 'B', team: 1, hero: 'brakka', lane: 'bot', spell: 'heal' }]);
  const prep = vm.runInContext(`(()=>{
    for(const h of heroes())h.ai=false;
    const tw=G.units.find(u=>u.kind==='tower'&&u.team===0&&!u.core&&!u.guard);
    const other=G.units.find(u=>u.kind==='tower'&&u.team===0&&u!==tw);
    const foe=SV.byPid.get('B').h;foe.hp=foe.maxHp=9000;foe.x=tw.x+30;foe.y=tw.y;
    for(const u of G.units)if(u.kind==='tower')u.atkCd=99;
    return {id:SV.id(tw),other:SV.id(other),arrows:tw.arrows,bombs:tw.bombs,hp:foe.hp};
  })()`, c);
  assert.strictEqual(prep.arrows, 3);
  SV.delta();
  SV.act('A', { a: 'ord', n: prep.id, k: 'arrows' });
  const cold = vm.runInContext(`(()=>{const tw=G.units.find(u=>SV.id(u)===${prep.id});return tw.arrows})()`, c);
  assert.strictEqual(cold, 3, 'arrows do not fire before the tower is hit');
  vm.runInContext(`(()=>{const tw=G.units.find(u=>SV.id(u)===${prep.id});const foe=SV.byPid.get('B').h;hurt(foe,tw,60)})()`, c);
  SV.act('B', { a: 'ord', n: prep.id, k: 'arrows' });
  const enemy = vm.runInContext(`G.units.find(u=>SV.id(u)===${prep.id}).arrows`, c);
  assert.strictEqual(enemy, 3, 'the attacking team cannot spend the tower');
  SV.act('A', { a: 'ord', n: prep.id, k: 'arrows' });
  const spent = vm.runInContext(`(()=>{const tw=G.units.find(u=>SV.id(u)===${prep.id});return {arrows:tw.arrows,hot:towerHot(tw)}})()`, c);
  assert.strictEqual(spent.arrows, 2);
  assert.strictEqual(spent.hot, true);
  const snap = JSON.parse(SV.delta().snap);
  assert.ok(JSON.stringify(snap).includes('"arrows":2'), 'the snapshot tells clients the charge was spent');
  for (let i = 0; i < 20; i++) SV.step(1 / 30);
  const hp = vm.runInContext(`SV.byPid.get('B').h.hp`, c);
  assert.ok(hp < prep.hp, 'the server applied the volley');
  vm.runInContext(`(()=>{const tw=G.units.find(u=>SV.id(u)===${prep.id});tw.ordAt=0;tw.arrows=0})()`, c);
  SV.act('A', { a: 'ord', n: prep.id, k: 'arrows' });
  assert.strictEqual(vm.runInContext(`G.units.find(u=>SV.id(u)===${prep.id}).arrows`, c), 0);
  vm.runInContext(`(()=>{const tw=G.units.find(u=>SV.id(u)===${prep.id});tw.under=G.T-8;tw.ordAt=0})()`, c);
  SV.act('A', { a: 'ord', n: prep.id, k: 'bomb' });
  assert.strictEqual(vm.runInContext(`G.units.find(u=>SV.id(u)===${prep.id}).bombs`, c), 2, 'a stale attack does not open the bomb');
  for (let i = 0; i < 90; i++) SV.step(1 / 20);
  assert.strictEqual(vm.runInContext(`G.units.find(u=>SV.id(u)===${prep.id}).arrows`, c), 0, 'charges do not come back');
});

if (failed) { console.log(`\n${failed} test(s) failed`); process.exit(1) }
console.log('\nall ordnance tests passed');
