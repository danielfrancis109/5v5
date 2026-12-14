// Tests for the War Table mini game (js/wartable.js rules, js/wartableui.js screens).
// Run with:  cd server && npm test
// 1. the roster: every hero has a cost, a role and one element; costs and elements are spread evenly
// 2. the economy: shop odds, income, interest, streaks, XP and the levels
// 3. the shared pool: buying, selling, new shops and eliminations never create or lose a copy
// 4. three copies join into a 2 star, three 2 stars into a 3 star, and a full bench still takes the third copy
// 5. fights: every hero fights and casts its skill, nothing goes NaN, traits switch on at 2/4/6, camps can be cleared
// 6. AI lobbies of 4 and 8 finish with one winner and every place handed out
// 7. the setup and table screens play a whole game in a browser-less sandbox, buying and moving by "touch"
'use strict';
const assert = require('assert');
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const { makeContext } = require('../sandbox');

let failed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); console.log(`ok   ${name} (${Date.now() - t0} ms)`) }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e && e.stack || e}`) }
}

const ctx = makeContext({ plain: true });
for (const f of ['wartable', 'wartableui'])
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'js', f + '.js'), 'utf8'), ctx, { filename: `js/${f}.js` });
const run = src => JSON.parse(JSON.stringify(vm.runInContext(src, ctx)));

test('every hero has a cost, a role and one element', () => {
  const r = run(`({keys:Object.keys(HEROES),list:WT.heroes().map(d=>({key:d.key,cost:d.cost,role:d.role,el:d.el,hp:d.hp,ad:d.ad,skill:d.skill&&d.skill.kind}))})`);
  assert.strictEqual(r.list.length, r.keys.length, 'one War Table hero per game hero');
  const cost = [0, 0, 0, 0, 0, 0], el = {};
  for (const d of r.list) {
    assert.ok(d.cost >= 1 && d.cost <= 5, d.key + ' cost');
    assert.ok(['Tank', 'Fighter', 'Assassin', 'Mage', 'Marksman', 'Support'].includes(d.role), d.key + ' role');
    assert.ok(['Stone', 'Flame', 'Frost', 'Storm', 'Shadow'].includes(d.el), d.key + ' element');
    assert.ok(d.hp > 0 && d.ad > 0 && d.skill, d.key + ' stats and skill');
    cost[d.cost]++; el[d.el] = (el[d.el] || 0) + 1;
  }
  assert.deepStrictEqual(cost.slice(1), [11, 12, 11, 8, 8]);
  for (const k in el) assert.strictEqual(el[k], 10, k + ' has 10 heroes');
});

test('shop odds, income, interest, streaks and levels', () => {
  const r = run(`({odds:Object.values(WT.ODDS).map(o=>o.reduce((s,x)=>s+x,0)),base:[1,2,3,4,9].map(WT.BASE),int:[0,9,10,25,49,50,90].map(WT.interest),
    streak:[0,1,2,-2,3,4,-4,5,-9].map(WT.streakGold),sell:[[1,1],[1,2],[3,2],[2,3],[5,1]].map(([c,s])=>WT.sellValue({key:WT.heroes().find(d=>d.cost===c).key,star:s})),
    xp:(()=>{const p={lvl:2,xp:0};const seen=[];for(let i=0;i<100;i++){WT.gainXp(p,2);seen.push(p.lvl)}return seen[seen.length-1]})()})`);
  for (const s of r.odds) assert.strictEqual(s, 100, 'every level\'s shop odds add up to 100');
  assert.deepStrictEqual(r.base, [0, 3, 4, 5, 5]);
  assert.deepStrictEqual(r.int, [0, 0, 1, 2, 4, 5, 5]);
  assert.deepStrictEqual(r.streak, [0, 0, 1, 1, 1, 2, 2, 3, 3]);
  assert.deepStrictEqual(r.sell, [1, 3, 8, 17, 5]);
  assert.strictEqual(r.xp, 9, 'the free XP of 100 rounds reaches the top level');
});

test('the shared pool never creates or loses a copy', () => {
  const r = run(`(()=>{const G=WT.newGame({n:4,seed:5,human:true}),me=G.players[0];WT.startGame(G,me.offer.slice(0,2));
    const total=()=>{const t={};for(const k in G.pool)t[k]=G.pool[k];for(const p of G.players){for(const u of WT.allUnits(p)){t[u.key]+=[0,1,3,9][u.star]}for(const k of p.shop)if(k)t[k]++;if(p.offer)for(const k of p.offer)t[k]++}return t};
    const start=WT.heroes().reduce((o,d)=>(o[d.key]=WT.poolSize(d.cost,4),o),{});const bad=[];
    const check=w=>{const t=total();for(const k in start)if(t[k]!==start[k])bad.push(w+' '+k+' '+t[k]+'/'+start[k])};
    check('start');me.gold=200;for(let i=0;i<40;i++){WT.reroll(G,me);check('reroll');for(let j=0;j<5;j++)WT.buy(G,me,j);check('buy');
      const u=WT.allUnits(me)[i%3];if(u)WT.sell(G,me,u.id);check('sell')}
    for(let r=0;r<40&&!G.over;r++){WT.beginFight(G);WT.endRound(G);check('round '+G.round)}
    return{bad:bad.slice(0,5),over:G.over}})()`);
  assert.deepStrictEqual(r.bad, []);
  assert.ok(r.over, 'the game finished');
});

test('three copies join into a star hero, even onto a full bench', () => {
  const r = run(`(()=>{const G=WT.newGame({n:2,seed:3,human:true}),me=G.players[0];WT.startGame(G,me.offer.slice(0,2));
    const k=WT.heroes().find(d=>d.cost===1).key,give=n=>{for(let i=0;i<n;i++){me.shop[0]=k;G.pool[k]--;me.gold=50;WT.buy(G,me,0)}};
    for(const u of WT.allUnits(me))WT.sell(G,me,u.id);
    give(3);const two=WT.allUnits(me).filter(u=>u.key===k).map(u=>u.star);
    give(6);const three=WT.allUnits(me).filter(u=>u.key===k).map(u=>u.star);
    for(const u of WT.allUnits(me))WT.sell(G,me,u.id);
    const other=WT.heroes().filter(d=>d.cost===2).map(d=>d.key);for(let i=0;i<8;i++)me.bench[i]={id:900+i,key:other[i],star:1};
    give(2);const full=me.bench.filter(Boolean).length;me.bench[7]=null;me.bench[6]=null;give(2);
    me.bench[0]=me.bench[1]=null;const before=me.bench.filter(Boolean).length;give(1);
    return{two,three,full,stillOne:WT.allUnits(me).filter(u=>u.key===k).map(u=>u.star),before,after:me.bench.filter(Boolean).length,bench:me.bench.length}})()`);
  assert.deepStrictEqual(r.two, [2]);
  assert.deepStrictEqual(r.three, [3]);
  assert.strictEqual(r.full, 8, 'a full bench turns away a hero with no copies to join');
  assert.deepStrictEqual(r.stillOne, [2], 'two copies on the bench plus a third bought onto a full bench make a 2 star');
  assert.strictEqual(r.bench, 8);
});

test('every hero fights and casts, and nothing goes NaN', () => {
  const r = run(`(()=>{const L=WT.heroes(),casts={},bad=[];let draws=0,fights=0;
    for(let i=0;i<L.length;i++){const A=[0,1,2,3].map(j=>({id:j+1,key:L[(i+j)%L.length].key,star:1+(j%2),c:1+j,r:j%2})),B=[0,1,2,3].map(j=>({id:j+11,key:L[(i+j*7+3)%L.length].key,star:1,c:1+j,r:j%3}));
      const F=WT.battle(A,B,{seed:i+1});let n=0;while(!F.over&&n++<4000){WT.step(F,WT.DT);WT.drain(F)}fights++;if(F.win===-1)draws++;
      for(const u of F.units){if(u.casts)casts[u.key]=1;for(const f of['x','y','hp','mana'])if(!Number.isFinite(u[f]))bad.push(u.key+'.'+f)}
      if(F.t>WT.FIGHT+WT.OVERTIME+1)bad.push('fight ran '+F.t)}
    const missing=L.map(d=>d.key).filter(k=>!casts[k]);
    for(const k of missing){const F=WT.battle([{id:1,key:k,star:2,c:3,r:0}],[{id:2,key:'c_golem',star:1,c:3,r:0,mult:3}],{seed:9,camp:true});let n=0;while(!F.over&&n++<4000)WT.step(F,WT.DT);if(F.units.find(u=>u.key===k).casts)casts[k]=1}
    return{bad:bad.slice(0,5),still:L.map(d=>d.key).filter(k=>!casts[k]),draws,fights}})()`);
  assert.deepStrictEqual(r.bad, []);
  assert.deepStrictEqual(r.still, [], 'every hero cast its skill');
  assert.ok(r.draws <= r.fights * 0.1, 'few fights end level: ' + r.draws + ' of ' + r.fights);
});

test('traits switch on at 2, 4 and 6 different heroes', () => {
  const r = run(`(()=>{const tanks=WT.heroes().filter(d=>d.role==='Tank').map(d=>d.key),b=n=>tanks.slice(0,n).map((k,i)=>({id:i,key:k,star:1,c:i%7,r:i/7|0}));
    const dup=[{id:1,key:tanks[0],star:1,c:0,r:0},{id:2,key:tanks[0],star:1,c:1,r:0}];
    return{one:WT.traits(b(1)).Tank.tier,two:WT.traits(b(2)).Tank.tier,four:WT.traits(b(4)).Tank.tier,six:WT.traits(b(6)).Tank.tier,dup:WT.traits(dup).Tank.tier,
      hp:(()=>{const F0=WT.battle(b(2),[],{noTraits:1}),F1=WT.battle(b(2),[]);return F1.units[0].max/F0.units[0].max})()}})()`);
  assert.deepStrictEqual([r.one, r.two, r.four, r.six, r.dup], [0, 1, 2, 3, 0]);
  assert.ok(r.hp > 1.05, 'the Tank bonus adds health');
});

test('jungle camps come on the right rounds and can be cleared', () => {
  const r = run(`(()=>{const rounds=[];for(let i=1;i<=40;i++)if(WT.isCampRound(i))rounds.push(i);
    const keys=['ironhoof','grumhorn','talon','isolde'],team=keys.map((k,i)=>({id:i+1,key:k,star:1,c:1+i,r:i<2?0:2}));
    const F=WT.simBattle(team.slice(0,2),WT.campFor(1),{seed:3,camp:true});return{rounds,win:F.win}})()`);
  assert.deepStrictEqual(r.rounds, [1, 2, 9, 15, 21, 27, 33, 39]);
  assert.strictEqual(r.win, 0, 'two starting heroes beat the first camp');
});

test('AI lobbies of 4 and 8 finish with one winner', () => {
  const r = run(`[4,8].map(n=>[1,2,3].map(s=>{const R=WT.simulate({n,seed:s*17});return{n,rounds:R.rounds,places:R.players.map(p=>p.place).sort((a,b)=>a-b),hp:R.players.filter(p=>p.place===1).map(p=>p.hp)}}))`);
  for (const games of r) for (const g of games) {
    assert.deepStrictEqual(g.places, Array.from({ length: g.n }, (_, i) => i + 1), 'every place is handed out once');
    assert.ok(g.rounds >= 15 && g.rounds <= 45, 'a game lasts ' + g.rounds + ' rounds');
    assert.ok(g.hp[0] > 0, 'the winner is still standing');
  }
});

test('the War Table screens play a whole game by touch', () => {
  const r = run(`(()=>{innerWidth=390;innerHeight=844;wartableUI.open();wartableUI.start(4,'easy',11);const G=wartableUI.state(),me=wartableUI.me();const out={offer:me.offer.length};
    wartableUI.pick(me.offer.slice(0,2));out.board=me.board.length;out.phase=G.phase;let rounds=0,bought=0,moved=0,sold=0;
    for(let guard=0;guard<6000&&!G.over;guard++){
      if(G.phase==='plan'){for(let i=0;i<5;i++)if(me.gold>=6&&wartableUI.buy(i))bought++;
        if(me.gold>=8&&me.lvl<7)WT.buyXp(G,me);
        for(const u of me.bench.filter(Boolean)){if(me.board.length>=me.lvl)break;wartableUI.select(u.id);
          for(let c=0;c<7;c++)if(!me.board.some(b=>b.c===c&&b.r===1)){if(wartableUI.tap({c,r:1}))moved++;break}}
        if(me.bench.filter(Boolean).length>6){wartableUI.select(me.bench.find(Boolean).id);if(wartableUI.sell())sold++}
        wartableUI.fight();rounds++}
      for(let i=0;i<30;i++)wartableUI.frame(1/20)}
    const v=wartableUI.view(),[sx,sy]=wartableUI.P(3.5,5.5);
    out.over=G.over;out.rounds=rounds;out.bought=bought;out.moved=moved;out.sold=sold;out.place=me.place;out.rec=uiStore.get('wtrec');
    out.spot=wartableUI.spotAt(sx,sy);out.portrait=!v.land;wartableUI.stop();return out})()`);
  assert.strictEqual(r.offer, 5, 'five heroes are offered at the start');
  assert.strictEqual(r.board, 2, 'the two picked heroes stand on the table');
  assert.strictEqual(r.phase, 'plan');
  assert.ok(r.over, 'the game reached its end');
  assert.ok(r.rounds >= 4 && r.bought > 3 && r.moved > 0, `played ${r.rounds} rounds, bought ${r.bought}, moved ${r.moved}`);
  assert.ok(r.place >= 1 && r.place <= 4);
  assert.strictEqual(r.rec.games, 1, 'the record counts the game');
  assert.deepStrictEqual(r.spot, { c: 3, r: 1 }, 'a tap lands on the square under it');
  assert.ok(r.portrait, 'a phone held upright gets the upright layout');
});

if (failed) { console.log(`\n${failed} test(s) failed`); process.exit(1) }
console.log('\nall War Table tests passed');
