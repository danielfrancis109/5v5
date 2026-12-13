// Tests for the second roster (js/heroes2.js): every hero is wired, and the new mechanics behave.
// Run with:  cd server && npm test
'use strict';
const assert = require('assert');
const vm = require('vm');
const { makeContext } = require('../sandbox');

let failed = 0;
function test(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.stack || e)); }
}

const ctx = makeContext({ plain: true });
const run = code => vm.runInContext(code, ctx);
const keys = run('Object.keys(HEROES)');
const NEW = ['korrgan','dhoruk','emberhide','mortis','torva','ashkar','ironhoof','liang','sevra','kagero','kitsu','ixa','corvin','morwen','selune','tempra','sumi','rani','atalan','pip','yara','oru','wren','aurel','coppel'];

test('fifty heroes, each with a passive, finisher, three skills and an ultimate', () => {
  assert.strictEqual(keys.length, 50);
  for (const k of keys) {
    const h = run(`HEROES.${k}`);
    assert.ok(h.pass && h.pass.n && h.pass.d, k + ' passive');
    assert.ok(h.fin && h.fin.n && h.fin.every >= 3, k + ' finisher');
    assert.strictEqual(h.sk.length, 3, k + ' skills');
    for (const s of h.sk) {
      assert.strictEqual(run(`typeof SK[${JSON.stringify(s.t)}]`), 'function', k + ' skill type ' + s.t);
      assert.ok(s.d && s.n, k + ' ' + s.n);
    }
    assert.ok(h.ult && h.ult.n && h.ult.d && h.ult.d.length > 20, k + ' ultimate');
    assert.ok(['self', 'point', 'line', 'target'].includes(h.ult.t), k + ' aim');
    assert.strictEqual(run(`typeof HEROES.${k}.ult.go`), 'function');
    assert.strictEqual(run(`typeof HEROES.${k}.ult.ai`), 'function');
  }
  for (const k of NEW) assert.ok(keys.includes(k), k + ' missing from the roster');
});

test('rewind restores position and the health lost since then', () => {
  const r = run(`(()=>{
    setupMatch(Object.assign({},matchOpts,{hero:'tempra',lane:'mid'}));
    const me=G.me;
    for(const u of G.units)if(u.kind==='hero'&&u!==me)u.dead=true;
    me.x=1500; me.y=1500; me.hp=me.maxHp; me.ai=false;
    for(let i=0;i<20;i++)update(0.25);
    me.x=1900; me.y=1700; me.hp=Math.round(me.maxHp*0.35);
    update(0.25);
    me.sr[1]=1; me.cds[1]=0;
    const ok=cast(me,1);
    return {ok, x:me.x, y:me.y, hp:me.hp, max:me.maxHp, back:me.H.sk[1].t};
  })()`);
  assert.strictEqual(r.back, 'rewind');
  assert.strictEqual(r.ok, true, 'Rewind cast');
  assert.ok(Math.abs(r.x - 1500) < 2 && Math.abs(r.y - 1500) < 2, 'back to the old spot: ' + r.x + ',' + r.y);
  assert.ok(r.hp > r.max * 0.9, 'health restored: ' + r.hp + '/' + r.max);
});

test('blinded makes a basic attack miss, and a clear eye still lands', () => {
  const r = run(`(()=>{
    setupMatch(Object.assign({},matchOpts,{hero:'ashkar',lane:'mid'}));
    const me=G.me, foe=G.units.find(u=>u.kind==='hero'&&u.team!==me.team);
    foe.x=me.x+40; foe.y=me.y; foe.sh=0; me.blindT=G.T+9;
    const rnd=Math.random;
    Math.random=()=>0.1; me.atkCd=0; foe.hp=foe.maxHp; const hp0=foe.hp; tryAttack(me,foe); const missed=foe.hp===hp0;
    Math.random=()=>0.9; me.atkCd=0; foe.hp=foe.maxHp; foe.sh=0; const hp1=foe.hp; tryAttack(me,foe); const landed=foe.hp<hp1;
    Math.random=rnd;
    return {missed, landed};
  })()`);
  assert.strictEqual(r.missed, true, 'a blinded swing missed');
  assert.strictEqual(r.landed, true, 'the next swing, with the miss roll failing, hit');
});

test('a healing field heals allies standing in it', () => {
  const r = run(`(()=>{
    setupMatch(Object.assign({},matchOpts,{hero:'wren',lane:'mid'}));
    const me=G.me, ally=G.units.find(u=>u.kind==='hero'&&u.team===me.team&&u!==me);
    for(const u of G.units)if(u.kind==='hero'&&u!==me&&u!==ally)u.dead=true;
    me.x=ally.x=1500; me.y=1500; ally.y=1520; ally.hp=ally.maxHp*0.5; ally.sh=0;
    me.sr[2]=1;
    const placed=SK.zone(me, ally, me.H.sk[2].p);
    const field=G.fields[G.fields.length-1];
    const hp0=ally.hp;
    for(let i=0;i<80;i++)update(0.05);
    return {placed, heal:field&&field.heal, gain:(ally.hp-hp0)/ally.maxHp};
  })()`);
  assert.strictEqual(r.placed, true);
  assert.strictEqual(r.heal, 0.04);
  assert.ok(r.gain > 0.1, 'ally gained ' + r.gain + ' of max health, expected the beacon');
});

test('haste can also grant attack speed, and a heal block stops heals', () => {
  const r = run(`(()=>{
    setupMatch(Object.assign({},matchOpts,{hero:'oru',lane:'mid'}));
    const me=G.me; me.sr[2]=1; me.cds[2]=0; const ok=cast(me,2); update(0.05);
    const mort=mkHero('mortis',1,true,'top'); mort.hp=mort.maxHp*0.4; mort.healBlockT=G.T+5; const hp=mort.hp; healU(mort,400);
    return {ok, as:me.hasteAs, bonus:asBonus(me), blocked:mort.hp===hp};
  })()`);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.as, 0.3);
  assert.ok(r.bonus >= 0.3, 'attack speed bonus ' + r.bonus);
  assert.strictEqual(r.blocked, true, 'Entomb-style heal block');
});

if (failed) { console.log('\n' + failed + ' failed'); process.exit(1); }
console.log('\nall passed');
