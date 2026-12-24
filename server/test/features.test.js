// Egg shards, companions, guardians, the Colossus, and the online snapshot of all of them.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { makeContext } = require('../sandbox');

let failed = 0;
const same = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b);
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); console.log(`ok   ${name} (${Date.now() - t0} ms)`) }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e && e.stack || e}`) }
}
function step(c, n, dt) {
  vm.runInContext(`for(let i=0;i<${n};i++){update(${dt});for(let j=__timers.length-1;j>=0;j--)if(__timers[j].at<=G.T){const t=__timers.splice(j,1)[0];try{t.f()}catch(e){}}__clock=G.T}`, c);
}
function boot(extra) {
  const c = makeContext({ plain: true });
  vm.runInContext(`setupMatch(Object.assign({},matchOpts,{hero:'warden',lane:'top',mode:'classic'}));G.running=true;SET.autoAtk=false;for(const h of heroes())h.ai=false;${extra || ''}`, c);
  return c;
}

test('classic: shards wait, then four pieces appear', () => {
  const c = boot();
  const a = vm.runInContext(`({on:G.eggOn,t:G.eggT,n:G.shards.length,g:G.units.filter(u=>u.guardian&&!u.dead).length,seal:G.seal.slice(),col:G.colT.slice()})`, c);
  assert.strictEqual(a.on, 1);
  assert.strictEqual(a.n, 0);
  assert.ok(a.t > 40 && a.t <= 50);
  assert.strictEqual(a.g, 5);
  same(a.seal, [0, 0]);
  vm.runInContext('G.eggT=0', c);
  step(c, 1, 0.05);
  const b = vm.runInContext(`G.shards.map(s=>s.p).sort((x,y)=>x-y)`, c);
  same(b, [0, 1, 2, 3]);
});

test('pickup, slow, drop on death, and an enemy steal', () => {
  const c = boot();
  vm.runInContext('G.eggT=0', c); step(c, 1, 0.05);
  // drop fountain haste and a nearby aura first, so the ratio is only the shard's carry slow
  const picked = vm.runInContext(`(()=>{const h=G.me,s=G.shards[0];h.x=s.x;h.y=s.y;h.auraSpd=0;h.sprintT=0;h.spdT=0;h.fhT=0;const p=s.p,before=spdOf(h);return {p,before}})()`, c);
  step(c, 1, 0.05);
  const held = vm.runInContext(`(()=>{const h=G.me;h.auraSpd=0;h.sprintT=0;h.spdT=0;h.fhT=0;return {shard:h.shard,n:G.shards.length,ratio:spdOf(h)/${picked.before}}})()`, c);
  assert.strictEqual(held.shard, picked.p);
  assert.strictEqual(held.n, 3);
  assert.ok(Math.abs(held.ratio - 0.88) < 0.02, 'carry slow ' + held.ratio);
  const dropped = vm.runInContext(`(()=>{const h=G.me,e=heroes().find(o=>o.team===1),p=h.shard;die(h,e);const s=G.shards.find(s=>s.p===p);return {p,shard:h.shard,x:s&&s.x,hx:h.x,y:s&&s.y,hy:h.y}})()`, c);
  assert.strictEqual(dropped.shard, null);
  assert.ok(Math.hypot(dropped.x - dropped.hx, dropped.y - dropped.hy) < 2);
  vm.runInContext(`(()=>{const e=heroes().find(o=>o.team===1),s=G.shards.find(s=>s.p===${dropped.p});e.dead=false;e.ai=false;e.x=s.x;e.y=s.y;for(const h of heroes())if(h!==e)h.dead=true;})()`, c);
  step(c, 1, 0.05);
  const stole = vm.runInContext(`heroes().find(o=>o.team===1).shard`, c);
  assert.strictEqual(stole, dropped.p);
});

test('deposit four shards and the depositor hatches one companion', () => {
  const c = boot();
  vm.runInContext(`G.shards=[];G.eggT=999;for(const h of heroes())h.shard=null;`, c);
  for (let i = 0; i < 4; i++) {
    vm.runInContext(`G.me.shard=${i};G.me.dead=false;G.me.x=ALTAR[0][0];G.me.y=ALTAR[0][1];`, c);
    step(c, 1, 0.05);
  }
  const r = vm.runInContext(`(()=>{const h=G.me,p=G.units.find(u=>u.companion&&!u.dead&&u.owner===h);return {bits:G.eggBits.slice(),pet:p&&p.pet,team:p&&p.team,hp:p&&p.hp,role:h.H.role,gap:G.eggT,n:G.units.filter(u=>u.companion&&!u.dead).length}})()`, c);
  same(r.bits, [0, 0]);
  assert.strictEqual(r.pet, r.role === 'Mage' || r.role === 'Support' ? 'wisp' : 'drake');
  assert.strictEqual(r.team, 0);
  assert.ok(r.hp > 100);
  assert.strictEqual(r.n, 1);
  assert.ok(r.gap > 80 && r.gap <= 90);
  // the classic roster is a random nine, so a mage is created here instead of hoped for
  vm.runInContext(`(()=>{const k=Object.keys(HEROES).find(x=>HEROES[x].role==='Mage');const h=mkHero(k,0,false,'upm');h.dead=false;h.ai=false;G.units.push(h);G._mage=h;})()`, c);
  for (let i = 0; i < 4; i++) {
    vm.runInContext(`(()=>{const h=G._mage;h.shard=${i};h.x=ALTAR[h.team][0];h.y=ALTAR[h.team][1]})()`, c);
    step(c, 1, 0.05);
  }
  const w = vm.runInContext(`(()=>{const h=G._mage,p=G.units.find(u=>u.companion&&!u.dead&&u.owner===h);return {pet:p.pet,want:h.H.role==='Mage'||h.H.role==='Support'?'wisp':'drake'}})()`, c);
  assert.strictEqual(w.pet, w.want);
});

test('companion follows, dies, and comes back', () => {
  const c = boot();
  vm.runInContext(`G.shards=[];G.eggT=999;G.me.comp='drake';G.me.compT=0;const p=spawnCompanion(G.me);p.x=G.me.x+200;p.y=G.me.y;G.me.ai=false;G.units=G.units.filter(u=>u===G.me||u===p||u.kind==='tower'&&u.team===0);`, c);
  step(c, 40, 0.05);
  const near = vm.runInContext(`(()=>{const h=G.me,p=G.units.find(u=>u.companion&&!u.dead);return Math.hypot(p.x-h.x,p.y-h.y)})()`, c);
  assert.ok(near < 120, 'follow distance ' + near);
  vm.runInContext(`(()=>{const h=G.me,p=G.units.find(u=>u.companion&&!u.dead),e=h;p.hp=1;hurt(e,p,500);h.compT=0.04;})()`, c);
  step(c, 2, 0.05);
  const back = vm.runInContext(`G.units.filter(u=>u.companion&&!u.dead&&u.owner===G.me).length`, c);
  assert.strictEqual(back, 1);
});

test('a split altar cracks and the shards return', () => {
  const c = boot();
  vm.runInContext(`G.shards=[];G.eggBits=[3,12];for(const h of heroes())h.shard=null;`, c);
  step(c, 1, 0.05);
  const stall = vm.runInContext('G.eggStall', c);
  assert.ok(stall > 10);
  vm.runInContext('G.eggStall=0.02', c);
  step(c, 1, 0.05);
  const r = vm.runInContext(`({n:G.shards.length,bits:G.eggBits.slice()})`, c);
  assert.strictEqual(r.n, 4);
  same(r.bits, [0, 0]);
});

test('five guardian kills unleash the Colossus, then a 3 minute lock', () => {
  const c = boot();
  vm.runInContext(`(()=>{const h=G.me;let i=0;for(const g of G.units.filter(u=>u.guardian&&!u.dead)){g.hp=1;hurt(h,g,9000);i++}G._nk=i;})()`, c);
  const mid = vm.runInContext(`({k:G._nk,seal:G.seal[0],col:G.units.filter(u=>u.colossus&&!u.dead&&u.team===0).length,cd:G.colT[0]})`, c);
  assert.strictEqual(mid.k, 5);
  assert.strictEqual(mid.seal, 0);
  assert.strictEqual(mid.col, 1);
  assert.ok(mid.cd > 170 && mid.cd <= 180, 'cooldown ' + mid.cd);
  const moved = vm.runInContext(`(()=>{const c=G.units.find(u=>u.colossus&&!u.dead);c.x=1500;c.y=1500;c.wi=2;const x=c.x,y=c.y;G.units=G.units.filter(u=>u===c||u.kind==='tower'||u.kind==='hero');G.waveT=99;return {x,y}})()`, c);
  step(c, 30, 0.05);
  const at = vm.runInContext(`(()=>{const c=G.units.find(u=>u.colossus&&!u.dead&&u.team===0);return {x:c.x,y:c.y}})()`, c);
  assert.ok(Math.hypot(at.x - moved.x, at.y - moved.y) > 25, 'colossus moved ' + JSON.stringify(at));
  vm.runInContext(`(()=>{for(const camp of G.camps)if(camp.k&&camp.k[0]==='g')camp.timer=0;G.colT[0]=100;})()`, c);
  step(c, 1, 0.05);
  vm.runInContext(`(()=>{const h=G.me;for(const g of G.units.filter(u=>u.guardian&&!u.dead)){g.hp=1;hurt(h,g,9000)}})()`, c);
  const locked = vm.runInContext(`({seal:G.seal[0],col:G.units.filter(u=>u.colossus&&!u.dead&&u.team===0).length,cd:G.colT[0]})`, c);
  assert.strictEqual(locked.seal, 31);
  assert.strictEqual(locked.col, 1);
  assert.ok(locked.cd > 50);
  vm.runInContext(`(()=>{const h=G.me,c=G.units.find(u=>u.colossus&&!u.dead);die(c,h);G.colT[0]=0;})()`, c);
  step(c, 1, 0.05);
  const again = vm.runInContext(`({seal:G.seal[0],col:G.units.filter(u=>u.colossus&&!u.dead&&u.team===0).length,cd:G.colT[0]})`, c);
  assert.strictEqual(again.seal, 0);
  assert.strictEqual(again.col, 1);
  assert.ok(again.cd > 170 && again.cd <= 180);
});

test('duel and small custom stay quiet; brawl scales the guardians', () => {
  const c = boot();
  vm.runInContext(`setupMatch(Object.assign({},matchOpts,{mode:'duel',hero:'warden',lane:'upm'}));`, c);
  const duel = vm.runInContext(`({on:G.eggOn,g:G.units.filter(u=>u.guardian).length})`, c);
  assert.strictEqual(duel.on, 0);
  assert.strictEqual(duel.g, 0);
  vm.runInContext(`setupMatch(Object.assign({},matchOpts,{mode:'custom',size:2,lanes:1,hero:'warden',lane:'top',fog:false,night:false,speed:1,theme:'summer'}));`, c);
  assert.strictEqual(vm.runInContext('G.eggOn', c), 0);
  vm.runInContext(`setupMatch(Object.assign({},matchOpts,{mode:'brawl',hero:'warden',lane:'lom'}));`, c);
  const brawl = vm.runInContext(`(()=>{const g=G.units.find(u=>u.guardian);return {on:G.eggOn,hp:g.maxHp,base:MON[g.MK].hp,n:G.units.filter(u=>u.guardian&&!u.dead).length}})()`, c);
  assert.strictEqual(brawl.on, 1);
  assert.strictEqual(brawl.n, 5);
  assert.ok(brawl.hp < brawl.base * 0.8, brawl.hp + ' vs ' + brawl.base);
});

test('egg hunt is a shard race and guardian raid is on a clock', () => {
  const c = makeContext({ plain: true });
  vm.runInContext(`beginFeatMini('egghunt','warden');G.running=true;SET.autoAtk=false;`, c);
  const hunt = vm.runInContext(`({on:G.eggOn,g:G.units.filter(u=>u.guardian).length,heroes:heroes().length,allies:heroes().filter(h=>h.team===0).length,foes:heroes().filter(h=>h.team===1).length,me:G.me.team,round:G.eggRound,wins:G.eggWins.slice()})`, c);
  assert.strictEqual(hunt.on, 1);
  assert.strictEqual(hunt.g, 0);
  assert.strictEqual(hunt.me, 0);
  assert.strictEqual(hunt.allies, 4, 'you and three AI allies');
  assert.strictEqual(hunt.foes, 4);
  assert.strictEqual(hunt.round, 1);
  same(hunt.wins, [0, 0]);
  // round 1: our hatch makes it 1-0 and starts round 2, with everyone home and no companions
  const hatchMine = () => {
    vm.runInContext(`G.shards=[];G.eggT=999;for(const h of heroes())if(h!==G.me){h.dead=true;h.respawn=999}`, c);
    for (let i = 0; i < 4; i++) { vm.runInContext(`G.me.dead=false;G.me.shard=${i};G.me.x=ALTAR[0][0];G.me.y=ALTAR[0][1];`, c); step(c, 1, 0.05) }
  };
  hatchMine();
  assert.ok(vm.runInContext('G.units.some(u=>u.companion&&u.owner===G.me&&!u.dead)', c));
  step(c, 50, 0.05);
  const r2 = vm.runInContext(`({run:G.running,round:G.eggRound,wins:G.eggWins.slice(),pets:G.units.filter(u=>u.companion).length,dead:heroes().filter(h=>h.dead).length,shards:G.shards.length,t:G.eggT,home:Math.hypot(G.me.x-FOUNT[0][0],G.me.y-FOUNT[0][1])})`, c);
  assert.strictEqual(r2.run, true, 'one hatch does not end a best of three');
  assert.strictEqual(r2.round, 2);
  same(r2.wins, [1, 0]);
  assert.strictEqual(r2.pets, 0);
  assert.strictEqual(r2.dead, 0);
  assert.strictEqual(r2.shards, 0);
  assert.ok(r2.t > 0 && r2.t <= 4, 'short gap before the round ' + r2.t);
  assert.ok(r2.home < 200, 'back at the fountain ' + r2.home);
  // a split in Egg Hunt waits 24 seconds, double the old 12
  vm.runInContext(`G.eggT=999;G.shards=[];G.eggBits=[3,12];for(const h of heroes())h.shard=null;`, c);
  step(c, 1, 0.05);
  const split = vm.runInContext('G.eggStall', c);
  assert.ok(split > 23 && split <= 24, 'split wait ' + split);
  vm.runInContext('G.eggStall=0;G.eggBits=[0,0];', c);
  // round 2: our second hatch wins it 2-0
  hatchMine();
  step(c, 50, 0.05);
  const end = vm.runInContext(`({run:G.running,wins:G.eggWins.slice(),closed:G.eggClosed})`, c);
  assert.strictEqual(end.run, false);
  same(end.wins, [2, 0]);
  assert.strictEqual(end.closed, 1);
  vm.runInContext(`beginFeatMini('raid','lumen');G.running=true;`, c);
  const raid = vm.runInContext(`({g:G.units.filter(u=>u.guardian&&!u.dead).length,t:G.raidT,phase:G.raidPhase,allies:heroes().filter(h=>h.team===0).length,boss:G.units.filter(u=>u.M&&u.M.boss).length})`, c);
  assert.strictEqual(raid.g, 5);
  assert.ok(raid.t > 200);
  assert.strictEqual(raid.phase, 'hunt');
  assert.strictEqual(raid.allies, 3);
  assert.strictEqual(raid.boss, 0);
  vm.runInContext(`(()=>{const h=G.me;for(const g of G.units.filter(u=>u.guardian&&!u.dead)){g.hp=1;hurt(h,g,9000)}})()`, c);
  const go = vm.runInContext(`({col:G.units.some(u=>u.colossus&&!u.dead&&u.team===0),phase:G.raidPhase})`, c);
  assert.strictEqual(go.col, true);
  assert.strictEqual(go.phase, 'march');
});

test('egg hunt split: take a rival shard, and when time runs out the bigger altar takes the round', () => {
  const c = makeContext({ plain: true });
  vm.runInContext(`beginFeatMini('egghunt','warden');G.running=true;SET.autoAtk=false;for(const h of heroes())h.ai=false;`, c);
  vm.runInContext(`G.eggT=999;G.shards=[];G.eggBits=[3,12];for(const h of heroes())h.shard=null;`, c);
  step(c, 1, 0.05);
  assert.ok(vm.runInContext('G.eggStall', c) > 23);
  // walk onto the rival altar: one of their shards comes with you and the split clock stops
  vm.runInContext(`G.me.x=ALTAR[1][0];G.me.y=ALTAR[1][1];`, c);
  step(c, 1, 0.05);
  const st = vm.runInContext(`({stall:G.eggStall,mine:G.me.shard,bits:G.eggBits.slice()})`, c);
  assert.strictEqual(st.stall, 0);
  assert.strictEqual(st.mine, 2);
  same(st.bits, [3, 8]);
  // a 3-1 split that runs out of time goes to the altar with three
  vm.runInContext(`G.me.shard=null;G.me.x=FOUNT[0][0];G.me.y=FOUNT[0][1];G.eggBits=[7,8];`, c);
  step(c, 1, 0.05);
  vm.runInContext('G.eggStall=0.02', c);
  step(c, 1, 0.05);
  const won = vm.runInContext(`({wins:G.eggWins.slice(),hold:G.eggHold>0,bits:G.eggBits.slice()})`, c);
  same(won.wins, [1, 0]);
  assert.strictEqual(won.hold, true);
  same(won.bits, [0, 0]);
  step(c, 50, 0.05);
  assert.strictEqual(vm.runInContext('G.eggRound', c), 2);
  // a 2-2 tie still breaks loose
  vm.runInContext(`G.eggT=999;G.shards=[];G.eggBits=[3,12];`, c);
  step(c, 1, 0.05);
  vm.runInContext('G.eggStall=0.02', c);
  step(c, 1, 0.05);
  const tie = vm.runInContext(`({wins:G.eggWins.slice(),n:G.shards.length,bits:G.eggBits.slice()})`, c);
  same(tie.wins, [1, 0]);
  assert.strictEqual(tie.n, 4);
  same(tie.bits, [0, 0]);
});

test('online snapshot carries shards, seals and the colossus', () => {
  const c = makeContext();
  const SV = vm.runInContext('SV', c);
  SV.setup({ mode: 'classic', size: 5, lanes: 4, fog: true, night: true, speed: 1, theme: 'summer', diff: 'normal' },
    [{ pid: 'A', team: 0, hero: 'warden', lane: 'top', spell: 'flicker' }, { pid: 'B', team: 1, hero: 'mystic', lane: 'bot', spell: 'heal' }]);
  vm.runInContext('G.eggT=0.01', c);
  SV.step(0.05);
  SV.input('A', { mx: 0, my: 0, atk: false, auto: false });
  const snap = JSON.parse(SV.delta().snap);
  assert.strictEqual(snap.g.eggOn, 1);
  assert.ok(Array.isArray(snap.g.eggBits) && Array.isArray(snap.g.seal) && Array.isArray(snap.g.colT));
  assert.strictEqual(Object.keys(snap.sh.c).length, 4);
  vm.runInContext(`(()=>{const h=SV.byPid.get('A').h,s=G.shards[0];s.x=200;s.y=200;h.x=200;h.y=200;})()`, c);
  SV.step(0.05);
  const carried = vm.runInContext(`({shard:SV.byPid.get('A').h.shard,n:G.shards.length})`, c);
  assert.notStrictEqual(carried.shard, null);
  assert.strictEqual(carried.n, 3);
  const d2 = JSON.parse(SV.delta().snap);
  assert.ok(Object.values(d2.u.c).some(u => u.shard === carried.shard));
  vm.runInContext(`(()=>{const h=SV.byPid.get('A').h;for(const g of G.units.filter(u=>u.guardian&&!u.dead)){g.hp=1;hurt(h,g,9000)}})()`, c);
  const full = JSON.parse(SV.delta().snap);
  const units = Object.values(full.u.c);
  assert.ok(units.some(u => u.colossus && u.team === 0));
  assert.ok(full.g.colT[0] > 100);
  const net = fs.readFileSync(path.join(__dirname, '../../js/net.js'), 'utf8');
  const hooks = fs.readFileSync(path.join(__dirname, '../hooks.js'), 'utf8');
  const root = path.join(__dirname, '..', '..');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const ui = fs.readFileSync(path.join(root, 'js', 'ui.js'), 'utf8');
  assert.ok(net.includes("sh: 'shards'"));
  assert.ok(hooks.includes("'eggBits'") && hooks.includes("'colT'"));
  assert.ok(html.includes('js/egg.js') && html.includes('js/colossus.js') && /egg hunt/i.test(html) && /guardian raid/i.test(html));
  assert.ok(ui.includes('Egg Hunt') && ui.includes('Guardian Raid') && !ui.includes('Skillshot Dodge') && !ui.includes('Last Hit Master'));
  assert.ok(!html.includes('World kit') && !html.includes('Skillshot Dodge') && !html.includes('data-go="kit"'));
});

test('every monster and feature image the client requests exists', () => {
  const urls = [];
  function Image() {
    const img = { complete: false, naturalWidth: 0 };
    Object.defineProperty(img, 'src', { set(v) { urls.push(String(v)); }, get() { return ''; } });
    return img;
  }
  makeContext({ plain: true, globals: { Image } });
  const want = urls.filter(u => u.startsWith('assets/monsters/') || u.startsWith('assets/features/'));
  assert.ok(want.length > 10, 'the client requested no monster or feature art');
  const camp = want.filter(u => u.startsWith('assets/monsters/'));
  assert.deepStrictEqual(camp.filter(u => /\/g(flame|frost|storm|stone|shadow)\.webp$/.test(u)), [], 'guardians are not camp sheets');
  const root = path.join(__dirname, '..', '..');
  for (const u of want) {
    const file = path.join(root, u);
    assert.ok(fs.existsSync(file), 'missing ' + u);
    assert.strictEqual(fs.readFileSync(file).slice(0, 4).toString(), 'RIFF', u + ' is not a webp');
  }
  for (const name of ['guardian-flame', 'guardian-frost', 'guardian-storm', 'guardian-stone', 'guardian-shadow', 'colossus', 'colossus@2x', 'companion-drake', 'companion-wisp', 'egg', 'pedestal', 'shard-1', 'shard-2', 'shard-3', 'shard-4'])
    assert.ok(want.includes('assets/features/' + name + '.webp'), 'never requested ' + name);
  for (const key of ['wolf', 'raptor', 'golem', 'brute', 'sentinel', 'drake', 'titan'])
    assert.ok(want.includes('assets/monsters/' + key + '.webp'), 'never requested ' + key);
});

if (failed) { console.log(failed + ' failed'); process.exit(1) }
console.log('all feature tests passed');
