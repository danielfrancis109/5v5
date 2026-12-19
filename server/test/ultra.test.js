// Tests for the level 10 ultimates (js/ultra.js and js/ultrafx.js). Run with:  cd server && npm test
// 1. every hero has one, and it stays locked until level 10
// 2. every ultimate casts at level 10, hits the enemies it should, and the match runs on for 10 s with drawing, no errors
// 3. AI heroes use their ultimates
// 4. online: a player casts through the server, and the cast reaches the update players get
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

// a few helpers that run inside the game's sandbox
const PRE = `
var __lv10=h=>{let n=0;while(h.lv<ULT_LV&&n++<200)gainXp(h,400)};
var __tick=(dt,dr)=>{update(dt);for(let j=__timers.length-1;j>=0;j--)if(__timers[j].at<=G.T){const t=__timers.splice(j,1)[0];try{t.f()}catch(e){}}__clock=G.T;if(dr)draw()};
`;

const ctx = makeContext({ plain: true });
vm.runInContext(PRE, ctx);
const keys = vm.runInContext('Object.keys(HEROES)', ctx);
const BUFFS = ['nyx', 'brakka', 'talon', 'pyra', 'lumen', 'ashkar', 'tempra', 'wren'];

test('every hero has its own level 10 ultimate', () => {
  assert.strictEqual(keys.length, 50);
  const r = vm.runInContext(`Object.keys(HEROES).map(k=>{const U=HEROES[k].ult;return U&&{k,n:U.n,d:U.d,t:U.t,cd:U.cd,col:U.col,go:typeof U.go,ai:typeof U.ai}})`, ctx);
  const names = new Set();
  for (const u of r) {
    assert.ok(u, 'a hero without an ultimate');
    assert.ok(u.n && u.d && u.d.length > 20, u.k + ' needs a name and a description');
    assert.ok(['self', 'point', 'line', 'target'].includes(u.t), u.k + ' aim type');
    assert.ok(u.cd >= 60 && u.cd <= 150, u.k + ' cooldown ' + u.cd);
    assert.ok(/^#[0-9a-f]{6}$/i.test(u.col), u.k + ' colour');
    assert.strictEqual(u.go, 'function'); assert.strictEqual(u.ai, 'function');
    names.add(u.n);
  }
  assert.strictEqual(names.size, 50, 'every ultimate has its own name');
});

test('ultimates are locked before level 10 and unlock at it', () => {
  const r = vm.runInContext(`(()=>{__reseed(1);setupMatch(Object.assign({},matchOpts,{hero:'warden',lane:'top'}));G.running=true;const me=G.me;
    const before=ultra(me,null),lv=me.lv;__lv10(me);const fx=G.fx.filter(f=>f.k==='uunlock').length;const after=ultra(me,null);
    return {before:!!before,lv,lv2:me.lv,after:!!after,cd:me.ultCd,fx,again:!!ultra(me,null)}})()`, ctx);
  assert.strictEqual(r.before, false, 'cast before level 10');
  assert.ok(r.lv < 10 && r.lv2 >= 10);
  assert.ok(r.fx >= 1, 'reaching level 10 shows the unlock');
  assert.strictEqual(r.after, true, 'cast at level 10');
  assert.ok(r.cd > 50, 'the cooldown started');
  assert.strictEqual(r.again, false, 'no second cast on cooldown');
});

// a fresh small match for each hero: the hero at level 10 in the middle of the map with three enemy heroes around it
for (const k of keys) {
  test(`${k}: the ultimate casts and plays out`, () => {
    const r = vm.runInContext(`(()=>{
      __reseed(1);setupMatch(Object.assign({},matchOpts,{hero:'${k}',lane:'mid'}));G.running=true;const me=G.me;
      for(const u of G.units)if(u.kind==='hero'){__lv10(u);u.ai=false}
      const foes=G.units.filter(u=>u.kind==='hero'&&u.team!==me.team).slice(0,3);
      const pals=G.units.filter(u=>u.kind==='hero'&&u.team===me.team&&u!==me).slice(0,2);
      G.units.filter(u=>u.kind==='hero'&&u.team!==me.team&&!foes.includes(u)).forEach((f,i)=>{f.x=40;f.y=60+i*40;f.stunT=99});
      // clear the lanes of minions so the numbers are only the ultimate's
      G.units=G.units.filter(u=>u.kind!=='minion'&&u.kind!=='monster');
      me.x=W/2;me.y=H/2;me.fx=1;me.fy=0;
      foes.forEach((f,i)=>{f.x=me.x+150+i*35;f.y=me.y+(i-1)*45;f.stunT=99});
      pals.forEach((p,i)=>{p.x=me.x-60;p.y=me.y+(i?40:-40);p.hp=p.maxHp*.5});
      // a fallen ally, for the healer who brings one back
      const hp0=foes.map(f=>f.hp);let err=null,cast,dm=0;
      // count only what the caster (and what it summons) deals to the three enemies
      const _hurt=hurt;hurt=function(src,t,a,atk){const mine=foes.includes(t)&&(src===me||src&&src.owner===me),b=mine?t.hp+(t.sh||0):0;const r=_hurt.apply(this,arguments);if(mine)dm+=Math.max(0,b-(t.dead?0:t.hp+(t.sh||0)));return r};
      const U=ULT[me.key];try{cast=ultra(me,{dx:1,dy:0,f:U.t==='point'?Math.min(1,185/Math.max(1,U.r)):.8})}catch(e){err=String(e.stack)}
      let drawn=0;
      for(let i=0;i<200&&!err;i++){try{__tick(1/20,i%5===0);drawn++}catch(e){err=String(e.stack)}}
      hurt=_hurt;const dmg=dm;
      return {err,cast:!!cast,cd:me.ultCd,dmg,maxHp:foes[0].maxHp,anyFoeHit:dm>0,
        palHp:pals[0]&&pals[0].hp/pals[0].maxHp,fx:G.fx.length,zones:(G.ults||[]).length,drawn}})()`, ctx);
    assert.strictEqual(r.err, null, r.err);
    assert.ok(r.cast, 'the cast went off');
    assert.ok(r.cd > 0, 'cooldown started');
    // every ultimate except the ones that only make the caster or the team stronger hurts the enemies in front of it
    if (!BUFFS.includes(k)) assert.ok(r.anyFoeHit, 'enemies were hit');
    // and none of them deletes a full-health level 10 hero from 3 at once on its own
    assert.ok(r.dmg < r.maxHp * 3, 'damage ' + Math.round(r.dmg) + ' is too much');
    if (process.env.ULT_DMG) console.log('     ' + k + ' dealt ' + Math.round(r.dmg) + ' to three enemies (' + (r.dmg / r.maxHp).toFixed(2) + ' of one health bar)');
  });
}

test('healers: Dawnbringer heals and brings back a fallen ally', () => {
  const r = vm.runInContext(`(()=>{__reseed(1);setupMatch(Object.assign({},matchOpts,{hero:'lumen',lane:'mid'}));G.running=true;const me=G.me;__lv10(me);
    const pals=G.units.filter(u=>u.kind==='hero'&&u.team===me.team&&u!==me);pals[0].hp=pals[0].maxHp*.3;pals[0].x=me.x+40;pals[0].y=me.y;
    die(pals[1],G.units.find(u=>u.kind==='hero'&&u.team!==me.team));const hp0=pals[0].hp;
    ultra(me,null);for(let i=0;i<10;i++)__tick(1/20);return {healed:pals[0].hp>hp0,back:!pals[1].dead}})()`, ctx);
  assert.ok(r.healed, 'an ally was healed');
  assert.ok(r.back, 'the fallen ally came back');
});

test('Phoenix Rebirth brings Pyra back once when she falls', () => {
  const r = vm.runInContext(`(()=>{__reseed(1);setupMatch(Object.assign({},matchOpts,{hero:'pyra',lane:'mid'}));G.running=true;const me=G.me;__lv10(me);
    ultra(me,null);for(let i=0;i<10;i++)__tick(1/20);const foe=G.units.find(u=>u.kind==='hero'&&u.team!==me.team);
    hurt(foe,me,me.hp+(me.sh||0)+500);const alive=!me.dead,hp=me.hp/me.maxHp;return {alive,hp}})()`, ctx);
  assert.ok(r.alive, 'she rose again');
  assert.ok(r.hp > .3 && r.hp < .6, 'with part of her health: ' + r.hp);
});

test('the ultimate cut-in shows only when the caster is on your screen or can reach you', () => {
  const r = vm.runInContext(`(()=>{__reseed(1);setupMatch(Object.assign({},matchOpts,{hero:'warden',lane:'mid'}));G.running=true;const me=G.me;
    me.x=W/2;me.y=H/2;draw();const ww=innerWidth/G.sc;
    const foes=G.units.filter(u=>u.kind==='hero'&&u.team!==me.team),ally=G.units.find(u=>u.kind==='hero'&&u.team===me.team&&u!==me);
    const brakka=foes.find(u=>u.key==='brakka')||foes[0];brakka.key='brakka';const sable=foes.find(u=>u!==brakka);sable.key='sable';
    const at=(u,dx,dy,vis)=>{u.dead=false;u.x=me.x+dx;u.y=me.y+dy;u.vis=vis;return ultCutFor(u)};
    const out={};
    out.mine=ultCutFor(me);
    out.allyOnScreen=at(ally,150,0,true);out.allyFar=at(ally,ww,0,true);
    out.foeOnScreen=at(brakka,ww*.4,0,true);out.foeOnScreenHidden=at(brakka,ww*.4,0,false);
    out.foeNearHidden=at(brakka,150,0,false);out.foeFar=at(brakka,ww+600,0,true);
    out.sableOffScreenInReach=at(sable,ww+200,0,false);out.sableOutOfReach=at(sable,1700,0,true);
    // the real path: a cast far away plays no cut-in, a cast on screen does
    for(let i=0;i<6*60;i++)__tick(1/60,false);me.x=W/2;me.y=H/2;draw();   // let any earlier cut-in finish
    out.idle=ultCutShowing();at(brakka,ww+600,0,true);G.fx.push({k:'ultcast',x:brakka.x,y:brakka.y,h:brakka,key:'brakka',t:1.6,T:1.6,col:'#fff'});__tick(1/60,false);
    out.farShown=!!ultCutShowing();
    at(brakka,120,0,true);G.fx.push({k:'ultcast',x:brakka.x,y:brakka.y,h:brakka,key:'brakka',t:1.6,T:1.6,col:'#fff'});__tick(1/60,false);
    const c=ultCutShowing();out.nearShown=!!c&&c.h===brakka;out.ww=ww;
    return out})()`, ctx);
  assert.ok(r.ww > 300 && r.ww < 1600, 'screen width in map units ' + r.ww);
  assert.strictEqual(r.mine, true, 'your own ultimate');
  assert.strictEqual(r.allyOnScreen, true, 'an ally on your screen');
  assert.strictEqual(r.allyFar, false, 'an ally off screen');
  assert.strictEqual(r.foeOnScreen, true, 'an enemy you can see on screen');
  assert.strictEqual(r.foeOnScreenHidden, false, 'an enemy hidden in the fog and too far to hit you');
  assert.strictEqual(r.foeNearHidden, true, 'a hidden enemy close enough to hit you');
  assert.strictEqual(r.foeFar, false, 'an enemy far off screen');
  assert.strictEqual(r.sableOffScreenInReach, true, 'Death Warrant reaches you from off screen');
  assert.strictEqual(r.sableOutOfReach, false, 'Death Warrant from beyond its reach');
  assert.strictEqual(r.idle, null, 'a cut-in was still playing before the check');
  assert.strictEqual(r.farShown, false, 'a far cast played the cut-in');
  assert.strictEqual(r.nearShown, true, 'a nearby cast did not play the cut-in');
});

test('AI heroes use their ultimates in a match', () => {
  const r = vm.runInContext(`(()=>{__reseed(1);setupMatch(Object.assign({},matchOpts,{hero:'warden',lane:'mid'}));G.running=true;
    for(const u of G.units)if(u.kind==='hero')__lv10(u);G.me.ai=true;let err=null;const seen=new Set();
    for(let i=0;i<20*120&&!err;i++){try{__tick(1/20,false)}catch(e){err=String(e.stack)}for(const f of G.fx)if(f.k==='ultcast'&&f.h)seen.add(f.h.key)}
    return {err,n:seen.size}})()`, ctx);
  assert.strictEqual(r.err, null, r.err);
  assert.ok(r.n >= 6, 'only ' + r.n + ' AI heroes used an ultimate in 2 minutes');
});

test('online: a player casts through the server and everyone gets it', () => {
  const c = makeContext();
  vm.runInContext(PRE, c);
  const SV = vm.runInContext('SV', c);
  SV.setup({ mode: 'classic', size: 5, lanes: 4, fog: false, night: false, speed: 1, theme: 'summer', diff: 'normal' },
    [{ pid: 'A', team: 0, hero: 'isolde', lane: 'mid', spell: 'flicker' }, { pid: 'B', team: 1, hero: 'warden', lane: 'mid', spell: 'heal' }]);
  SV.delta(); SV.full();
  // before level 10 the server refuses
  SV.act('A', { a: 'ultra', aim: { dx: 1, dy: 0, f: 1 } });
  assert.strictEqual(vm.runInContext(`SV.byPid.get('A').h.ultCd||0`, c), 0, 'cast before level 10');
  vm.runInContext(`__lv10(SV.byPid.get('A').h)`, c);
  // a bad aim is ignored, not thrown
  SV.act('A', { a: 'ultra', aim: { dx: 'x', dy: {}, f: 'q' } });
  vm.runInContext(`SV.byPid.get('A').h.ultCd=0`, c);
  SV.act('A', { a: 'ultra', aim: { dx: 1, dy: 0, f: 1 } });
  const cd = vm.runInContext(`SV.byPid.get('A').h.ultCd`, c);
  assert.ok(cd > 0, 'the server cast it');
  let sawCast = false, sawZone = false;
  for (let i = 0; i < 30; i++) {
    SV.step(1 / 20);
    const d = SV.delta(); const s = JSON.parse(d.snap);
    if (d.snap.includes('ultcast')) sawCast = true;
    if (s.ul || d.snap.includes('"ul"')) sawZone = true;
  }
  assert.ok(sawCast, 'the cast went out in an update');
  assert.ok(sawZone, 'the ultimate zone went out in an update');
  const full = JSON.parse(SV.full());
  assert.ok(full.u && full.u.c, 'a full copy still builds');
});


// the main menu (js/menu.js) with a small stand-in page: the featured hero's ultimate badge follows the hero
test('menu: the featured hero shows its ultimate badge, which opens the hero page', () => {
  const fs = require('fs'), path = require('path');
  const c = makeContext({ plain: true });
  const els = {}, observers = [], calls = [];
  const mkEl = id => {
    const e = { id, hidden: id === 'featUlt', innerHTML: '', textContent: '', title: '', attrs: {}, style: { props: {}, setProperty(k, v) { this.props[k] = v } }, listeners: {},
      addEventListener(k, f) { this.listeners[k] = f }, setAttribute(k, v) { this.attrs[k] = v },
      click() { calls.push('click:' + id); if (this.onclick) this.onclick() },
      closest: () => els.__feat || (els.__feat = mkEl('__feat')), querySelector: sel => sel === 'h2' && e._h2 ? { textContent: e._h2 } : null };
    return e;
  };
  const el = id => els[id] || (els[id] = mkEl(id));
  c.__el = el;
  c.MutationObserver = class { constructor(f) { this.f = f; observers.push(this) } observe(t) { this.t = t } };
  vm.runInContext('document.getElementById=__el;window.openDetail=k=>__opened=k;var __opened=null', c);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'menu.js'), 'utf8'), c, { filename: 'menu.js' });
  assert.strictEqual(el('featUlt').hidden, true, 'no badge before a hero is shown');
  // the menu shows Isolde: her ultimate badge appears in its colour
  el('featInfo')._h2 = vm.runInContext(`HEROES.isolde.name`, c);
  for (const o of observers) if (o.t === el('featInfo')) o.f();
  const U = vm.runInContext(`({n:HEROES.isolde.ult.n,col:HEROES.isolde.ult.col})`, c);
  assert.strictEqual(el('featUlt').hidden, false);
  assert.ok(el('featUlt').innerHTML.includes(U.n), 'the badge names the ultimate');
  assert.strictEqual(el('featUlt').style.props['--uc'], U.col, 'the badge takes the ultimate colour');
  el('featUlt').onclick();
  assert.strictEqual(vm.runInContext('__opened', c), 'isolde', 'the badge opens her page');
  // swiping left on the featured hero moves to the next hero
  const st = els.__feat;
  st.listeners.pointerdown({ target: { closest: () => null }, clientX: 300, clientY: 200 });
  st.listeners.pointerup({ clientX: 180, clientY: 205 });
  assert.ok(calls.includes('click:featNext'), 'a swipe changes hero');
});

if (failed) { console.log(`\n${failed} failed`); process.exit(1) }
console.log('\nall passed');
