// Gameplay feel: aimed skills, last hits, and minions that actually siege.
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
function boot() {
  const c = makeContext({ plain: true });
  vm.runInContext(`setupMatch(Object.assign({},matchOpts,{hero:'warden',lane:'top',mode:'classic'}));G.running=true;G.waveT=99;`, c);
  return c;
}
function step(c, n) {
  vm.runInContext(`for(let i=0;i<${n};i++){update(1/30);for(let j=__timers.length-1;j>=0;j--)if(__timers[j].at<=G.T){const t=__timers.splice(j,1)[0];try{t.f()}catch(e){}}__clock=G.T}`, c);
}

test('a dragged skill hits the aimed hero, not the one standing closer', () => {
  const c = boot();
  const r = vm.runInContext(`(()=>{
    const me=G.me;me.x=1500;me.y=1500;me.cds[0]=0;me.sr=[1,0,0];me.stunT=0;
    for(const u of G.units)if(u.kind==='hero'&&u!==me)u.dead=true;
    const near=mkHero('lancer',1,true,'top'),far=mkHero('reaver',1,true,'bot');
    near.x=me.x+40;near.y=me.y;far.x=me.x+100;far.y=me.y;near.vis=far.vis=true;near.hp=near.maxHp;far.hp=far.maxHp;
    G.units.push(near,far);
    const ok=cast(me,0,{dx:1,dy:0,f:1});
    return {ok,near:near.hp<near.maxHp||near.stunT>0,far:far.hp<far.maxHp||far.stunT>0};
  })()`, c);
  assert.strictEqual(r.ok, true, 'the bash should cast');
  assert.strictEqual(r.far, true, 'the aimed hero should take the bash');
  assert.strictEqual(r.near, false, 'the closer hero should be left alone');
});

test('standing still last-hits the minion this swing would kill', () => {
  const c = boot();
  const r = vm.runInContext(`(()=>{
    const me=G.me;SET.autoAtk=true;input.joy={x:0,y:0};input.atk=false;me.x=1400;me.y=1400;me.atkCd=0;
    for(const u of G.units)if(u!==me&&u.kind==='hero')u.dead=true;
    const full={kind:'minion',team:1,x:me.x+me.st.rng*.45,y:me.y,r:12,hp:800,maxHp:800,dmg:10,rng:22,spd:40,atkCd:9,as:.5,stunT:0,slowT:0,slow:0,dead:false,path:[[0,0]],wi:0};
    const low={kind:'minion',team:1,x:me.x+me.st.rng*.85,y:me.y,r:12,hp:1,maxHp:800,dmg:10,rng:22,spd:40,atkCd:9,as:.5,stunT:0,slowT:0,slow:0,dead:false,path:[[0,0]],wi:0};
    G.units.push(full,low);
    update(1/30);
    return {full:full.hp,low:low.dead||low.hp<1,rng:me.st.rng};
  })()`, c);
  assert.ok(r.full > 750, 'the healthy minion should not eat the last hit, it has ' + r.full);
  assert.strictEqual(r.low, true, 'the minion on 1 health should be the one that dies');
});

test('minions focus a wounded foe and then hit an open tower', () => {
  const c = boot();
  const r = vm.runInContext(`(()=>{
    for(const u of G.units)if(u.kind==='hero')u.dead=true;
    const tw=G.units.find(u=>u.kind==='tower'&&u.team===1&&!u.core&&!u.guard);
    const tough={kind:'minion',team:1,lane:tw.lane,x:tw.x+30,y:tw.y,r:12,hp:400,maxHp:400,dmg:1,rng:22,spd:1,atkCd:9,as:.2,stunT:0,slowT:0,slow:0,dead:false,path:teamPath(tw.lane,1),wi:0};
    const weak={kind:'minion',team:1,lane:tw.lane,x:tw.x+36,y:tw.y+8,r:12,hp:8,maxHp:400,dmg:1,rng:22,spd:1,atkCd:9,as:.2,stunT:0,slowT:0,slow:0,dead:false,path:teamPath(tw.lane,1),wi:0};
    const ally={kind:'minion',team:0,lane:tw.lane,x:tw.x+20,y:tw.y,r:12,hp:500,maxHp:500,dmg:40,rng:30,spd:52,atkCd:0,as:1,stunT:0,slowT:0,slow:0,dead:false,path:teamPath(tw.lane,0),wi:1};
    G.units.push(tough,weak,ally);
    for(let i=0;i<8;i++)update(1/30);
    const focused=weak.dead||weak.hp<8, healthy=tough.hp;
    tough.dead=true;ally.atkCd=0;const hp0=tw.hp;
    for(let i=0;i<20;i++)update(1/30);
    return {focused,healthy,tower:tw.hp<hp0};
  })()`, c);
  assert.strictEqual(r.focused, true, 'the wounded minion should be the one focused');
  assert.strictEqual(r.healthy, 400, 'the healthy minion should still be full');
  assert.strictEqual(r.tower, true, 'with the wave gone, the minion should damage the tower');
});

if (failed) { console.log(`\n${failed} test(s) failed`); process.exit(1) }
console.log('\nall gameplay tests passed');
