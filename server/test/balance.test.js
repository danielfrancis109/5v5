// Balance tests for Hero Cards (js/cards.js). The numbers and how they were chosen are in docs/HERO_CARDS_BALANCE.md.
// Run with:  cd server && npm test      (or node test/balance.test.js)
// 1. towers: the keep is tougher, slower and shorter-reaching than a spire, towers out-range every troop, and keep firing
// 2. the Aether clock: 1 per 2.8 s, x2 in the last minute, 2 minutes of sudden-death overtime (x2, then x3), a tiebreak
// 3. every card earns its class's fight per Aether (measured the same way as tools/cards_balance.js)
// 4. time to kill under a spire, and how much of a spire a lone unanswered card takes, sit in the genre's bands
// 5. speeds come in four classes; spells answer what they are sized for
// 6. simulated AI matches: both sides and every class of card win about half the time, few draws, some overtime
'use strict';
const assert = require('assert');
const vm = require('vm');
const { measureAll, load } = require('../../tools/cards_balance');

let failed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); console.log(`ok   ${name} (${Date.now() - t0} ms)`) }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e && e.stack || e}`) }
}
const ctx = load();
const run = src => JSON.parse(JSON.stringify(vm.runInContext(src, ctx)));
const rows = measureAll(1);
const avg = (a, f) => a.reduce((s, x) => s + f(x), 0) / a.length;

test('towers: the keep is tougher and slower, and towers out-range every troop', () => {
  const r = run(`({B:CB.BUILD,rng:Math.max(...CB.pool().filter(c=>!c.spell).map(c=>c.rng))})`);
  const { spire, keep } = r.B;
  assert.ok(keep.hp / spire.hp >= 1.4 && keep.hp / spire.hp <= 1.7, `keep/spire health ${keep.hp / spire.hp}`);
  assert.ok(keep.hit > spire.hit, 'the keep shoots a little slower');
  assert.ok(keep.rng < spire.rng, 'the keep reaches a little less far');
  assert.ok(r.rng < keep.rng, `a troop reaches ${r.rng} tiles, as far as a tower`);
  const dps = spire.dmg / spire.hit;
  assert.ok(spire.hp / dps >= 18 && spire.hp / dps <= 28, `a spire's health is ${spire.hp / dps} s of its own fire`);
});

test('towers keep firing: a spire shoots steadily and brings down a lone 1-cost troop', () => {
  const r = run(`(()=>{const S=CB.create({seed:3,decks:[['warden'],['warden']]});S.units=S.units.filter(u=>u.side===1);
    const sp=S.units.find(u=>u.kind==='spire'&&u.lane===0),c=CB.card('swords');
    const u=CB.deployAtX(S,0,c,3.5,10,{dep:0,kind:'troop'});let shots=0;
    for(let i=0;i<30*8;i++){CB.step(S,1/30);for(const e of S.ev)if(e.k==='hit'&&e.id===u.id&&e.src===sp.id)shots++;S.ev.length=0}
    return{shots,hp:c.hp,dead:!!u.dead||!S.units.includes(u),hit:CB.BUILD.spire.hit}})()`);
  assert.ok(r.shots >= 5, `the spire hit only ${r.shots} times`);
  assert.ok(r.dead, `a 1-cost troop (${r.hp} health) alone under a spire should fall within 8 s`);
});

test('the Aether clock: x1, x2 in the last minute, then 2 minutes of overtime at x2 and x3', () => {
  const r = run(`({OT:CB.OT,MATCH:CB.MATCH,MAXA:CB.MAXA,AREG:CB.AREG,
    rates:[[false,170],[false,60],[false,30],[true,110],[true,61],[true,60],[true,5]].map(([ot,time])=>CB.aRate({ot,time}))})`);
  assert.strictEqual(r.MATCH, 180); assert.strictEqual(r.OT, 120); assert.strictEqual(r.MAXA, 10);
  assert.ok(Math.abs(1 / r.AREG - 2.8) < 1e-9);
  assert.deepStrictEqual(r.rates, [1, 2, 2, 2, 2, 3, 3]);
  // Aether a side earns over the match: the start, 2 minutes at x1 and 1 at x2
  const regulation = 5 + 120 * r.AREG + 60 * r.AREG * 2;
  assert.ok(regulation > 85 && regulation < 95, `regulation Aether ${regulation}`);
});

test('overtime is sudden death, and a level overtime goes to the healthier weakest tower', () => {
  const r = run(`(()=>{const out={};
    let S=CB.create({seed:2,decks:[['warden'],['warden']]});S.time=.01;CB.step(S,.05);out.ot=S.ot&&!S.over;
    const sp=S.units.find(u=>u.kind==='spire'&&u.side===1);CB.hurt(S,null,sp,1e6);CB.step(S,1/30);out.sudden=[S.over,S.win,S.why];
    S=CB.create({seed:2,decks:[['warden'],['warden']]});S.ot=true;S.time=.01;const k=S.units.find(u=>u.kind==='keep'&&u.side===0);k.hp=k.max*.5;
    CB.step(S,.05);out.tie=[S.over,S.win,S.why];return out})()`);
  assert.ok(r.ot, 'level crowns at the bell start overtime');
  assert.deepStrictEqual(r.sudden, [true, 0, 'time'], 'the first crown in overtime wins');
  assert.deepStrictEqual(r.tie, [true, 1, 'tiebreak'], 'the side with the healthier weakest tower wins a level overtime');
});

test('every card earns its class fight per Aether (within 8%), and the nudges stay small', () => {
  const bad = rows.filter(r => Math.abs(r.power / r.target - 1) > .08).map(r => `${r.key} ${r.power}/${r.target}`);
  assert.deepStrictEqual(bad, [], 'run node tools/cards_balance.js --fit after changing a card');
  const t = run(`({TUNE:CB.TUNE,CAL:CB.CAL})`);
  for (const [k, v] of Object.entries(t.TUNE)) assert.ok(v >= .7 && v <= 1.3, `TUNE ${k} ${v} is more than 30% off its class`);
  for (const [k, v] of Object.entries(t.CAL)) assert.ok(v >= .5 && v <= 1.8, `CAL ${k} ${v}: move the role's base numbers instead`);
  const cls = {};
  for (const r of rows) (cls[r.cls] = cls[r.cls] || []).push(r.power / r.target);
  assert.deepStrictEqual(Object.keys(cls).sort(), ['melee', 'ranged', 'siege', 'swarm']);
});

test('time to kill under one spire matches the genre bands', () => {
  const heroes = run(`CB.cards().map(c=>c.key)`), role = run(`Object.fromEntries(CB.pool().map(c=>[c.key,c.role]))`);
  const life = r => avg(rows.filter(x => heroes.includes(x.key) && role[x.key] === r), x => x.life);
  const bands = { Marksman: [1.5, 5], Mage: [3, 9], Support: [4, 11], Assassin: [7, 15], Fighter: [10, 22], Tank: [22, 45] };
  for (const [r, [lo, hi]] of Object.entries(bands)) { const t = life(r); assert.ok(t >= lo && t <= hi, `${r} lives ${t.toFixed(1)} s under a spire, want ${lo} to ${hi}`) }
  assert.ok(life('Tank') > life('Fighter') && life('Fighter') > life('Assassin') && life('Assassin') > life('Marksman'), 'tanks outlast fighters, fighters outlast assassins, assassins outlast marksmen');
});

test('a lone unanswered card takes the share of a spire its cost buys', () => {
  const r = run(`CB.pool().filter(c=>!c.spell).map(c=>{const S=CB.create({seed:3,decks:[['warden'],['warden']]});S.units=S.units.filter(u=>u.side===1);
    const sp=S.units.find(u=>u.kind==='spire'&&u.lane===0);CB.deployAtX(S,0,c,3.5,14.2,{dep:0,kind:c.unit||'hero'});
    for(let t=0;t<60&&!sp.dead&&S.units.some(u=>u.side===0&&!u.dead);t+=1/30)CB.step(S,1/30);
    return{k:c.key,cost:c.cost,tank:c.role==='Tank'||c.tgt==='build',share:Math.min(1,(sp.max-Math.max(0,sp.hp))/sp.max)}})`);
  const share = f => avg(r.filter(f), x => x.share);
  const bands = [[c => c.cost <= 2, 0, .35], [c => c.cost === 3, .15, .45], [c => c.cost === 4, .35, .8], [c => c.cost === 5 && c.tank, .85, 1], [c => c.cost >= 7, .95, 1]];
  for (const [f, lo, hi] of bands) { const s = share(f); assert.ok(s >= lo && s <= hi, `share ${s.toFixed(2)} not in ${lo} to ${hi}`) }
});

test('speeds come in four classes, and the fast ones are cheap or fragile', () => {
  const r = run(`({SPD:CB.SPD,c:CB.pool().filter(c=>!c.spell).map(c=>({k:c.key,spd:c.spd,hp:c.hp,cost:c.cost,pack:(c.pack||[]).map(p=>p.spd).filter(Boolean)}))})`);
  const allowed = Object.values(r.SPD);
  assert.deepStrictEqual(allowed, [.75, 1, 1.5, 2]);
  for (const c of r.c) { assert.ok(allowed.includes(c.spd), `${c.k} moves at ${c.spd}`); for (const s of c.pack) assert.ok(allowed.includes(s), `${c.k} pack speed ${s}`) }
  const slow = r.c.filter(c => c.spd === .75), fast = r.c.filter(c => c.spd >= 1.5);
  assert.ok(slow.length >= 3 && fast.length >= 8, 'both slow heavies and fast skirmishers exist');
  assert.ok(avg(slow, c => c.hp / c.cost) > avg(fast, c => c.hp / c.cost) * 1.5, 'slow cards carry more health per Aether than fast ones');
});

test('spells answer what they are sized for', () => {
  const r = run(`(()=>{const hp=k=>{const c=CB.card(k);return c.pack?Math.max(...c.pack.map(p=>p.hp)):c.hp};
    const roleHp=role=>{const a=CB.cards().filter(c=>c.role===role).map(c=>c.hp);return a.reduce((s,x)=>s+x,0)/a.length};
    const one=(spell,key)=>{const S=CB.create({seed:1,decks:[['warden'],['warden']]});S.units=[];const c=CB.card(key);
      const u=CB.deployAtX(S,1,Object.assign({},c,c.pack?c.pack[0]:{},{count:1,sk:[],fin:null}),9,20,{dep:0,noSkills:true,kind:'troop'});
      CB.castSpellX(S,0,CB.card(spell),9,20);for(let i=0;i<30;i++)CB.step(S,1/30);return u.dead||u.hp<=0};
    return{squadArrows:one('arrows','squad'),hordeBomb:one('bomb','horde'),fireMark:CB.SPELL.fire.dmg>=roleHp('Marksman'),fireFighter:CB.SPELL.fire.dmg<roleHp('Fighter'),
      B:CB.SPELL_B}})()`);
  assert.ok(r.squadArrows, 'Arrows clear a minion squad');
  assert.ok(r.hordeBomb, 'a Bomb clears the horde');
  assert.ok(r.fireMark, 'Fireball kills an average marksman');
  assert.ok(r.fireFighter, 'Fireball does not kill an average fighter');
  assert.ok(r.B >= .25 && r.B <= .4, 'towers take about a third of spell damage');
});

test('simulated matches: both sides and every class win about half the time', () => {
  const r = run(`(()=>{const out=[],keys=CB.pool().map(c=>c.key),cls=Object.fromEntries(CB.pool().map(c=>[c.key,CB.powerClass(c)]));
    for(let i=0;i<360;i++){const rnd=(a=>()=>{a=(a*1103515245+12345)&0x7fffffff;return a/0x7fffffff})(i*7919+777);
      const pick=()=>{const s=new Set();while(s.size<8)s.add(keys[rnd()*keys.length|0]);return[...s]};
      const d=[pick(),pick()],S=CB.simulate({seed:i+777,decks:d,keepDeck:[true,true]});out.push({win:S.win,why:S.why,ot:S.ot,d:d.map(x=>x.map(k=>cls[k]))})}
    return out})()`);
  const n = r.length, share = f => r.filter(f).length / n;
  const s0 = share(m => m.win === 0), s1 = share(m => m.win === 1);
  assert.ok(Math.abs(s0 - s1) < .12, `bottom side wins ${s0}, top side ${s1}`);
  assert.ok(share(m => m.win < 0) < .08, `draws ${share(m => m.win < 0)}`);
  const ot = share(m => m.ot), keep = share(m => m.why === 'keep');
  assert.ok(ot > .15 && ot < .6, `overtime in ${ot} of matches`);
  assert.ok(keep > .08 && keep < .4, `the keep falls in ${keep} of matches`);
  const cw = {};
  for (const m of r) { if (m.win < 0) continue; for (const sd of [0, 1]) for (const c of new Set(m.d[sd])) { (cw[c] = cw[c] || [0, 0])[1]++; if (m.win === sd) cw[c][0]++ } }
  for (const [c, [w, g]] of Object.entries(cw)) { const wr = w / g; assert.ok(wr > .38 && wr < .62, `${c} cards win ${(wr * 100).toFixed(0)}% of their matches`) }
});

console.log(failed ? `\n${failed} balance test(s) failed` : '\nall balance tests passed');
process.exit(failed ? 1 : 0);
