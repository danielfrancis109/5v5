// Hero move speed starts at 20 and grows with level, short-range heroes hit faster
// and harder, and clone / transform / speed / attack boost apply and then expire.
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
  vm.runInContext(`for(let i=0;i<${n};i++)update(${dt})`, c);
}

test('every hero starts at move 20 and gains speed with level, under the cap', () => {
  const c = makeContext({ plain: true });
  const r = vm.runInContext(`(()=>{
    const keys=Object.keys(HEROES), rows=keys.map(k=>{const H=HEROES[k];return {k,a:heroStats(H,1).spd,m:heroStats(H,8).spd,b:heroStats(H,15).spd}});
    const w=mkHero('warden',0,false,'top');
    return {n:keys.length,rows,fh:w.fhT,boost:spdOf(w)/w.st.spd,plain:spdOf(Object.assign(w,{fhT:0}))/w.st.spd};
  })()`, c);
  assert.ok(r.n >= 50);
  for (const row of r.rows) {
    assert.strictEqual(row.a, 20, row.k + ' starts at ' + row.a);
    assert.ok(row.m > row.a + 2, row.k + ' did not gain speed by level 8');
    assert.ok(row.b > row.m, row.k + ' stopped gaining before level 15');
    assert.ok(row.b <= 48, row.k + ' level speed ' + row.b + ' passed the cap');
  }
  assert.strictEqual(r.fh, 18);
  assert.ok(Math.abs(r.boost - 1.6) < 1e-9, 'the base speed burst is still +60%');
  assert.ok(Math.abs(r.plain - 1) < 1e-9);
});

test('short strike range raises attack speed and power', () => {
  const c = makeContext({ plain: true });
  const r = vm.runInContext(`(()=>{
    const melee=heroStats(HEROES.reaver,1), ranged=heroStats(HEROES.ranger,1);
    const kaida=heroStats(HEROES.kaida,1), mage=heroStats(HEROES.mystic,1);
    return {reaverAs:melee.as,reaverDmg:melee.dmg,rangerAs:ranged.as,rangerDmg:ranged.dmg,kaidaAs:kaida.as,mageAs:mage.as,
      rng:{reaver:HEROES.reaver.rng||ROLE.Assassin.rng,ranger:HEROES.ranger.rng||ROLE.Marksman.rng}};
  })()`, c);
  assert.ok(r.rng.reaver < 140 && r.rng.ranger >= 140);
  assert.ok(r.reaverAs > 0.55 * 1.2, 'reaver attack speed ' + r.reaverAs);
  assert.ok(r.reaverDmg > 16, 'reaver power ' + r.reaverDmg);
  assert.ok(Math.abs(r.rangerAs - 0.55) < 1e-9, 'ranger attack speed should stay 0.55, got ' + r.rangerAs);
  assert.ok(Math.abs(r.rangerDmg - 14) < 1e-9);
  assert.ok(r.kaidaAs > r.reaverAs, 'the shorter reach should attack faster');
  assert.ok(Math.abs(r.mageAs - 0.55) < 1e-9);
});

test('clone, transform, speed and attack boost apply and expire', () => {
  const c = makeContext({ plain: true });
  const r = vm.runInContext(`(()=>{
    setupMatch(Object.assign({},matchOpts,{hero:'warden',lane:'top',mode:'classic'}));
    G.running=true;G.waveT=99;
    const ready=key=>{let h=heroes().find(x=>x.key===key);if(!h){h=mkHero(key,0,false,'top');G.units.push(h)}
      h.sr=[1,1,1];h.cds=[0,0,0];h.dead=false;h.stunT=0;h.hp=h.maxHp;h.ai=false;return h};
    const castAt=(h,t)=>{const i=h.H.sk.findIndex(s=>s.t===t);if(cast(h,i)!==true)return -1;return i};
    const rev=ready('reaver');rev.team=0;const clones0=castAt(rev,'clone'),copies=G.units.filter(u=>u.pet==='clone'&&u.owner===rev);
    const cloneDmg=copies.map(u=>u.dmg),cloneLife=copies[0]&&copies[0].life;
    const bot=mkHero('lancer',1,true,'bot');bot.x=rev.x+120;bot.y=rev.y;G.units.push(bot);
    const seen=nearestEnemy(bot,400,o=>o.kind==='hero'||o.pet==='clone');
    const far=Object.assign({},copies[0],{x:rev.x+500,y:rev.y,pet:'clone',team:rev.team,dead:false,r:16});
    G.units.push(far);const seenFar=nearestEnemy(bot,800,o=>o===rev||o===far);
    for(let i=0;i<30*7;i++)update(1/30);
    const gone=!G.units.some(u=>u.pet==='clone'&&u.owner===rev&&!u.dead);
    const gru=ready('grumhorn');const ti=castAt(gru,'transform'),big=gru.bigT;
    for(let i=0;i<30*3;i++)update(1/30);const mid=gru.bigT;
    for(let i=0;i<30*6;i++)update(1/30);const endT=gru.bigT;
    const ji=ready('jiro');ji.fhT=0;const slow=spdOf(ji),si=castAt(ji,'speed'),fast=spdOf(ji),spdT=ji.spdT;
    for(let i=0;i<30*6;i++)update(1/30);const after=ji.spdT;
    const br=ready('brakka');br.hp=br.maxHp;const a0=asBonus(br),pi=castAt(br,'power'),a1=asBonus(br),pow=br.powT;
    for(let i=0;i<30*7;i++)update(1/30);const a2=asBonus(br),powEnd=br.powT;
    return {clones0,n:copies.length,cloneDmg,heroDmg:rev.st.dmg,cloneLife,seen:seen&&seen.pet,seenFar:seenFar&&seenFar.pet,gone,
      ti,big,mid,endT,si,slow,fast,spdT,after,pi,a0,a1,a2,pow,powEnd};
  })()`, c);
  assert.strictEqual(r.clones0, 1);
  assert.strictEqual(r.n, 2);
  assert.ok(r.cloneDmg.every(d => d < r.heroDmg * 0.5), 'clones hit for ' + r.cloneDmg + ' vs ' + r.heroDmg);
  assert.ok(r.cloneLife > 0 && r.cloneLife <= 6);
  assert.strictEqual(r.seen, 'clone');
  assert.notStrictEqual(r.seenFar, 'clone');
  assert.strictEqual(r.gone, true);
  assert.strictEqual(r.ti, 2);
  assert.ok(r.big >= 8 && r.mid > 4 && r.endT <= 0, 'transform ' + [r.big, r.mid, r.endT]);
  assert.strictEqual(r.si, 1);
  assert.ok(r.fast > r.slow * 1.3 && r.spdT > 0 && r.after <= 0);
  assert.strictEqual(r.pi, 1);
  assert.ok(r.a1 > r.a0 + 0.3 && r.pow > 0 && r.powEnd <= 0 && r.a2 < r.a1 - 0.2);
});

test('online: a clone cast is in the server snapshot', () => {
  const c = makeContext();
  const SV = vm.runInContext('SV', c);
  SV.setup({ mode: 'classic', size: 5, lanes: 4, fog: false, night: false, speed: 1, theme: 'summer', diff: 'normal' },
    [{ pid: 'A', team: 0, hero: 'reaver', lane: 'top', spell: 'flicker' }, { pid: 'B', team: 1, hero: 'warden', lane: 'bot', spell: 'heal' }]);
  vm.runInContext(`(()=>{const h=SV.byPid.get('A').h;h.sr=[1,1,1];h.cds=[0,0,0]})()`, c);
  SV.delta();
  SV.act('A', { a: 'cast', i: 1 });
  SV.step(1 / 20);
  const snap = JSON.parse(SV.delta().snap);
  const live = vm.runInContext(`G.units.filter(u=>u.pet==='clone'&&!u.dead).length`, c);
  assert.strictEqual(live, 2);
  assert.ok(JSON.stringify(snap).includes('"clone"'), 'the snapshot names the decoys');
});

if (failed) { console.log(`\n${failed} test(s) failed`); process.exit(1) }
console.log('\nall form tests passed');
