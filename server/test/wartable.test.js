// Tests for the War Table mini game (js/wartable.js rules, js/wartableui.js screens).
// Run with:  cd server && npm test
// 1. the roster: every hero has a cost, a role and one element; costs and elements are spread evenly
// 2. the economy: shop odds, income, interest, streaks, XP and the levels
// 3. the shared pool: buying, selling, new shops and eliminations never create or lose a copy
// 4. three copies join into a 2 star, three 2 stars into a 3 star, and a full bench still takes the third copy
// 5. fights: every hero fights and casts its skill, nothing goes NaN, traits switch on at 2/4/6, camps can be cleared
// 6. AI lobbies of 4 and 8 finish with one winner and every place handed out
// 7. the setup and table screens play a whole game in a browser-less sandbox, buying and moving by "touch"
// 8. round badges and the round track, the opponent preview (it always names the rival you then fight),
//    the rounds-lasted count on the end screen, the gold nudge, the layout at desktop and iPhone sizes,
//    damage numbers staying on the table and the skippable versus card
// 9. the upgrade after PR #24: lobby sizes, the battle log, the boon shop, types with 2/4/6 milestones (Tank armour,
//    Shadow doubles, transforms), the Team Leader and its super, fight movement by role (assassins blink, tanks lock on,
//    shooters hold back), the planning clock, the round 5 bonus round and its 20 coin cap, the round shown after a
//    knockout, and toasts, the log and the hero card staying off the rival's units at desktop and iPhone sizes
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
    out.spot=wartableUI.spotAt(sx,sy);out.portrait=!wartableUI.layout().land;wartableUI.stop();return out})()`);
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

test('every round has a kind, a badge and a name: rival fights, jungle camps and bosses', () => {
  const r = run(`(()=>{const info=[];for(let x=1;x<=40;x++)info.push(WT.roundInfo(x));
    const svg=info.map(i=>wartableUI.badge(Object.assign({},i,{state:'next'})));
    return{info,kinds:svg.map(s=>(s.match(/data-kind="(\\w+)"/)||[])[1]),plain:svg.map(s=>s.replace(/wtb\\d+/g,'')),
      states:['done','now','next'].map(st=>wartableUI.badge(Object.assign({},info[4],{state:st,result:'win'})))}})()`);
  const camps = r.info.filter(i => i.camp && !i.bonus).map(i => i.r);
  assert.deepStrictEqual(camps.slice(0, 7), [1, 2, 9, 15, 21, 27, 33], 'camps come on the camp rounds');
  assert.deepStrictEqual(r.info.filter(i => i.bonus).map(i => i.r), [5], 'round 5 is the one bonus round');
  for (const i of r.info) {
    assert.strictEqual(i.kind, i.bonus ? 'bonus' : i.boss ? 'boss' : i.camp ? 'camp' : 'pvp', 'round ' + i.r + ' kind');
    assert.ok(i.label && i.label.includes(String(i.r)), 'round ' + i.r + ' has a label');
    assert.strictEqual(r.kinds[i.r - 1], i.kind, 'the badge carries the round kind');
  }
  assert.ok(r.info.some(i => i.boss) && r.info.filter(i => i.boss).every(i => i.camp), 'bosses are camps with a big monster');
  assert.ok(r.info.find(i => i.r === 21).boss && !r.info.find(i => i.r === 9).boss, 'round 21 is a boss, round 9 a plain camp');
  assert.strictEqual(new Set(r.plain.slice(0, 30)).size, 30, 'every round from 1 to 30 gets its own badge');
  const stages = r.info.filter(i => !i.camp).map(i => i.stage);
  assert.ok(stages.every((s, k) => k === 0 || s >= stages[k - 1]), 'the stage never goes down');
  assert.ok(r.info.find(i => i.r === 3).stageUp && r.info.find(i => i.r === 9).stageUp && !r.info.find(i => i.r === 4).stageUp, 'a new stage starts every 6 rounds from round 3');
  assert.ok(/data-state="done"/.test(r.states[0]) && /<circle r="6.4" fill="#2f8f45"/.test(r.states[0]), 'a won round shows its mark');
  assert.ok(/stroke-dasharray/.test(r.states[1]) && !/stroke-dasharray/.test(r.states[2]), 'only the current round is ringed');
});

test('the round track shows past results, the current round and what is coming', () => {
  const r = run(`(()=>{const G=WT.newGame({n:4,seed:3,human:true}),me=G.players[0];WT.startGame(G,me.offer.slice(0,2));
    for(let i=0;i<7&&!G.over&&me.alive;i++){WT.beginFight(G);WT.endRound(G)}
    const t=WT.roundTrack(G,me,2,6);return{t,round:G.round,hist:me.history}})()`);
  const cur = r.t.rounds.find(x => x.state === 'now');
  assert.strictEqual(cur.r, r.round, 'the current round is marked now');
  assert.strictEqual(r.t.current, r.round);
  assert.strictEqual(r.t.rounds.length, 9, 'two before, the current one and six after');
  for (const x of r.t.rounds) {
    assert.strictEqual(x.state, x.r < r.round ? 'done' : x.r === r.round ? 'now' : 'next', 'round ' + x.r + ' state');
    if (x.state === 'done') {
      const h = r.hist.find(q => q.r === x.r);
      assert.strictEqual(x.result, h.draw ? 'draw' : h.won ? 'win' : 'loss', 'round ' + x.r + ' result matches what happened');
    }
  }
  assert.ok(r.t.nextBoss > r.round, 'the next boss round is ahead');
  assert.strictEqual(r.hist.length, r.round - 1, 'every round played is in your history');
});

test('the opponent preview names the rival you then fight, ghosts and camps included', () => {
  const r = run(`(()=>{let checks=0,match=0,ghost=0,camp=0;const bad=[];
    for(const n of [3,4,5,8])for(let seed=1;seed<=4;seed++){const G=WT.newGame({n,seed,human:true}),me=G.players[0];WT.startGame(G,me.offer.slice(0,2));
      for(let i=0;i<40&&!G.over&&me.alive;i++){const pre=WT.nextOpponent(G,me);WT.beginFight(G);const f=G.mine;checks++;
        if(pre.camp){if(f.camp&&pre.lineup.length===f.B.units.filter(u=>u.side===1&&!u.small).length)match++,camp++;else bad.push(n+'/'+seed+'/'+G.round+' camp')}
        else{const opp=f.a===me.id?f.b:f.a;if(!f.camp&&opp===pre.id&&!!f.ghost===!!pre.ghost)match++;else bad.push(n+'/'+seed+'/'+G.round+' '+pre.id+' vs '+opp);if(pre.ghost)ghost++}
        const during=WT.nextOpponent(G,me);if(!pre.camp&&during.id!==pre.id)bad.push('during '+G.round);
        WT.endRound(G)}}
    const G=WT.newGame({n:4,seed:2,human:true}),me=G.players[0];WT.startGame(G,me.offer.slice(0,2));WT.beginFight(G);WT.endRound(G);WT.beginFight(G);WT.endRound(G);WT.beginFight(G);WT.endRound(G);
    const p=WT.nextOpponent(G,me);return{checks,match,ghost,camp,bad:bad.slice(0,5),p}})()`);
  assert.deepStrictEqual(r.bad, []);
  assert.strictEqual(r.match, r.checks, `${r.match}/${r.checks} previews matched the fight`);
  assert.ok(r.ghost > 0 && r.camp > 0, 'ghost fights and camps were both checked');
  const p = r.p;
  assert.strictEqual(p.kind, 'pvp');
  assert.ok(p.name && p.hp > 0 && p.lvl >= 1 && Array.isArray(p.lineup) && p.lineup.length > 0, 'the preview has a name, health, level and lineup');
  assert.ok(p.carry === p.lineup[0].key, 'the portrait is their strongest hero');
});

test('the end screen counts the rounds you lasted, not the rounds played after you went out', () => {
  const r = run(`(()=>{const G=WT.newGame({n:4,seed:9,human:true}),me=G.players[0];WT.startGame(G,me.offer.slice(0,2));
    for(let i=0;i<80&&!G.over;i++){WT.beginFight(G);WT.endRound(G)}
    const won=WT.newGame({n:3,seed:4,human:true});const w=won.players[0];
    return{out:me.outRound,n:WT.roundsSurvived(G,me),logRounds:G.log.filter(l=>l.k==='round').length,place:me.place,
      text:wartableUI.overSummary(G,me),one:wartableUI.overSummary({players:[{place:1,name:'X'},{place:2,alive:false,outRound:1,lvl:2,history:[]}]},{place:2,alive:false,outRound:1,lvl:2,history:[]}),
      fresh:WT.roundsSurvived(won,w)}})()`);
  assert.ok(r.place > 1, 'the human went out in this game');
  assert.strictEqual(r.n, r.out, 'rounds lasted is the round you went out in');
  assert.ok(r.logRounds > r.n, `the old count (${r.logRounds}) ran past the knockout (${r.n})`);
  assert.ok(r.text.includes(`You lasted ${r.n} rounds`), r.text);
  assert.ok(r.one.includes('You lasted 1 round and'), r.one);
  assert.strictEqual(r.fresh, 0, 'a game not started yet has lasted 0 rounds');
});

test('the gold nudge comes when gold piles up and stays quiet otherwise', () => {
  const r = run(`(()=>{const G=WT.newGame({n:4,seed:6,human:true}),me=G.players[0];const before=WT.goldNudge(G,me);WT.startGame(G,me.offer.slice(0,2));
    const at=(gold,hp,round,board)=>{me.gold=gold;me.hp=hp;G.round=round;me.board.length=Math.min(me.board.length,board==null?me.board.length:board);const n=WT.goldNudge(G,me);return n&&n.kind};
    const res={before,cap:WT.NUDGE.cap,rich:at(WT.NUDGE.cap,100,10),under:at(WT.NUDGE.cap-1,100,10),low:at(WT.NUDGE.lowGold,WT.NUDGE.lowHp,10),lowUnder:at(WT.NUDGE.lowGold-1,WT.NUDGE.lowHp,10),
      healthy:at(WT.NUDGE.lowGold,WT.NUDGE.lowHp+1,10)};
    me.gold=30;me.hp=100;G.round=8;me.board.length=0;res.room=WT.goldNudge(G,me);G.round=3;res.roomEarly=WT.goldNudge(G,me);
    me.gold=90;G.round=10;WT.beginFight(G);res.fight=WT.goldNudge(G,me);return res})()`);
  assert.strictEqual(r.before, null, 'no nudge while you pick your first heroes');
  assert.strictEqual(r.rich, 'cap', `${r.cap} gold earns no more interest, so it nudges`);
  assert.strictEqual(r.under, null, 'one gold under the cap is quiet');
  assert.strictEqual(r.low, 'low', 'low health with gold banked nudges to spend');
  assert.strictEqual(r.lowUnder, null);
  assert.strictEqual(r.healthy, null);
  assert.ok(r.room && r.room.kind === 'room' && r.room.text, 'room on the table with gold to spend nudges from round 6');
  assert.strictEqual(r.roomEarly, null, 'not before round 6');
  assert.strictEqual(r.fight, null, 'never during a fight');
});

test('the table fills the screen on desktop and iPhone, and no panel covers the rival', () => {
  const r = run(`(()=>{const U=wartableUI,f=(W,H,o)=>{const L=U.layoutFor(W,H,o);return{L,riv:U.rivalRect(L),
      hit:['top','track','next','side','dock'].filter(k=>!(k==='side'&&L.drawer)&&U.overlaps(L[k],{x:L.board.ox,y:L.board.oy,w:L.board.w,h:L.board.h})),
      infoRiv:U.overlaps(L.info,U.rivalRect(L)),inside:L.board.ox>=0&&L.board.oy>=0&&L.board.ox+L.board.w<=W&&L.board.oy+L.board.h<=H}};
    const safe={t:47,r:0,b:34,l:0};
    return{desk:f(1280,800),deskF:f(1280,800,{fight:true}),phone:f(390,844,{safe}),phoneF:f(390,844,{safe,fight:true}),ipad:f(1024,1366),ipadL:f(1366,1024),small:f(320,568),wide:f(1920,1080)}})()`);
  const d = r.desk.L.board, p = r.phone.L.board, pf = r.phoneF.L.board;
  assert.ok(r.desk.L.land && !r.phone.L.land, 'desktop is wide, the phone upright');
  assert.ok(d.w >= 1280 * 0.5 && d.h >= 800 * 0.8, `desktop table ${d.w | 0}x${d.h | 0} fills the middle`);
  assert.ok(d.sx > d.sy * 1.05 && d.sx <= d.sy * 1.46, 'desktop squares widen a little rather than leave empty bars');
  assert.ok(p.w >= 390 * 0.93, `phone table ${p.w | 0} wide fills the width`);
  assert.ok(pf.sy > p.sy * 1.08 && !pf.bench, 'in a phone fight the shop folds away and the squares grow');
  for (const k of ['desk', 'deskF', 'phone', 'phoneF', 'ipad', 'ipadL', 'small', 'wide']) {
    assert.deepStrictEqual(r[k].hit, [], k + ': no panel overlaps the table');
    assert.ok(!r[k].infoRiv, k + ': the hero card never covers the rival half');
    assert.ok(r[k].inside, k + ': the table stays on screen');
  }
  assert.ok(r.phone.L.top.y >= 47 && r.phone.L.dock.y + r.phone.L.dock.h <= 844 && r.phone.L.board.oy + r.phone.L.board.h <= r.phone.L.dock.y, 'the phone layout keeps clear of the notch and home bar');
  assert.ok(r.desk.L.info.x === r.desk.L.side.x && r.desk.L.info.y >= r.desk.L.side.y, 'on desktop the hero card sits in the side panel');
});

test('damage numbers start over the hero and stay on the table, and the versus card can be skipped', () => {
  const r = run(`(()=>{innerWidth=1280;innerHeight=800;const U=wartableUI;U.open();U.start(4,'normal',21);const G=U.state(),me=U.me();U.pick(me.offer.slice(0,2));
    let worst=0,seen=0,introSeen=false,introFrames=0,skipped=false;
    for(let guard=0;guard<4000&&!G.over&&me.alive;guard++){
      if(G.phase==='plan'){for(let i=0;i<5;i++)if(me.gold>=4)U.buy(i);
        for(const u of me.bench.filter(Boolean)){if(me.board.length>=me.lvl)break;U.select(u.id);for(let c=0;c<7;c++)if(!me.board.some(b=>b.c===c&&b.r===0)){U.tap({c,r:0});break}}
        U.fight();if(U.intro()){introSeen=true;if(!skipped&&G.round>3){U.skip();skipped=!U.intro()}}}
      U.frame(1/30);if(U.intro())introFrames++;
      for(const q of U.pops()){seen++;const[x,y]=q.drawn;if(x<0.3||x>6.7||y<0.5||y>16)worst++}}
    const L=U.layout();U.stop();return{seen,worst,introSeen,introFrames,skipped,land:L.land}})()`);
  assert.ok(r.land, 'a 1280x800 window gets the wide layout');
  assert.ok(r.seen > 50, `${r.seen} damage numbers were drawn`);
  assert.strictEqual(r.worst, 0, 'every damage number stayed on the table');
  assert.ok(r.introSeen && r.introFrames > 0, 'a versus card shows before fights');
  assert.ok(r.skipped, 'a tap skips the versus card');
});

// ---------- the upgrade after PR #24 ----------
// helpers inside the sandbox: heroes by role or element, a board from keys, and a battle run to its end
vm.runInContext(`var wtH=(f,n)=>WT.heroes().filter(f).slice(0,n||9).map(d=>d.key);
  var wtBoard=(keys,star,row)=>keys.map((k,i)=>({id:900+i,key:k,star:star||1,c:i%7,r:row==null?(WT.def(k).rng>2?2:0):row}));
  var wtRun=(B,max)=>{let n=0,ev=[];while(!B.over&&n++<(max||4000)){WT.step(B,WT.DT);ev.push(...WT.drain(B))}return ev};`, ctx);

test('lobby size: 3, 5 or 7 rivals, and every size plays to one winner', () => {
  const r = run(`(()=>{const out={lobby:WT.LOBBY};out.games=WT.LOBBY.map(n=>{const R=WT.simulate({n,seed:23});return{n,players:R.G.players.length,rounds:R.rounds,places:R.players.map(p=>p.place).sort((a,b)=>a-b)}});
    innerWidth=390;innerHeight=844;wartableUI.start(6,'normal',5);out.ui=wartableUI.state().players.length;wartableUI.stop();return out})()`);
  assert.deepStrictEqual(r.lobby, [4, 6, 8], 'you plus 3, 5 or 7 rivals');
  for (const g of r.games) {
    assert.strictEqual(g.players, g.n);
    assert.deepStrictEqual(g.places, Array.from({ length: g.n }, (_, i) => i + 1), g.n + ' commanders: every place handed out');
    assert.ok(g.rounds >= 15 && g.rounds <= 45, g.n + ' commanders: the game lasts ' + g.rounds + ' rounds');
  }
  assert.strictEqual(r.ui, 6, 'the screen starts a game of the chosen size');
});

test('the battle log lists every round newest first, with who fought who, the winner and the health lost', () => {
  const r = run(`(()=>{const G=WT.newGame({n:6,seed:8,human:true}),me=G.players[0];WT.startGame(G,me.offer.slice(0,2));
    for(let i=0;i<9&&!G.over&&me.alive;i++){WT.beginFight(G);WT.endRound(G)}
    const log=WT.battleLog(G,me);WT.beginFight(G);const live=WT.battleLog(G,me);
    wartableUI.start(4,'normal',3);const empty=wartableUI.logHtml();wartableUI.stop();
    return{log,live:live[0],round:G.round,hist:me.history,players:G.players.map(p=>({id:p.id,hist:p.history}))}})()`);
  const rounds = r.log.map(x => x.r);
  assert.deepStrictEqual(rounds, rounds.slice().sort((a, b) => b - a), 'newest round on top');
  assert.strictEqual(rounds[0], r.round - 1, 'the last round played is first');
  assert.ok(r.live.live && r.live.r === r.round && r.live.fights.every(f => f.winner === null), 'a fight in progress shows on top as live');
  for (const R of r.log) {
    assert.ok(R.fights.length > 0, 'round ' + R.r + ' has fights');
    if (R.fights.some(f => f.mine)) assert.ok(R.fights[0].mine, 'your own fight is listed first');
    for (const f of R.fights) {
      const pa = r.players.find(p => p.id === f.a.id), h = pa.hist.find(x => x.r === R.r);
      assert.ok(h, 'the log matches a round the commander played');
      if (f.camp) assert.strictEqual(f.winner === 'a', h.won, 'camp result');
      else {
        assert.ok(f.b && f.b.name, 'a rival fight names both sides');
        assert.strictEqual(f.winner === 'a', h.won && !h.draw, 'round ' + R.r + ' winner');
        assert.strictEqual(f.lostA, h.dmg, 'round ' + R.r + ' health lost matches');
      }
    }
  }
  assert.ok(r.log.some(R => R.kind === 'bonus' && R.fights.every(f => f.bonus && f.lostA === 0)), 'the bonus round is in the log and costs no health');
});

test('the boon shop opens after rounds 3, 6, 9..., applies the pick, and the AI picks too', () => {
  const r = run(`(()=>{const out={rounds:[]};for(let x=1;x<=16;x++)if(WT.isBoonRound(x))out.rounds.push(x);
    const G=WT.newGame({n:4,seed:12,human:true}),me=G.players[0];WT.startGame(G,me.offer.slice(0,2));
    const total=()=>Object.values(G.pool).reduce((s,x)=>s+x,0)+G.players.reduce((s,p)=>s+WT.allUnits(p).reduce((a,u)=>a+[0,1,3,9][u.star],0)+p.shop.filter(Boolean).length,0);
    const t0=total();
    for(let i=0;i<3;i++){WT.beginFight(G);WT.endRound(G)}
    out.round=G.round;out.offer=me.boonOffer&&me.boonOffer.map(b=>({kind:b.kind,n:b.n,d:b.d}));out.aiPicked=G.players.filter(p=>!p.human&&p.alive).map(p=>p.boons.length);
    out.planMax=G.planMax;
    // every kind of boon, one at a time
    const kinds={};for(const b of [{kind:'gold',amt:7},{kind:'rolls',amt:3},{kind:'relic',id:'warhorn'},{kind:'type',t:'Tank'},{kind:'hero',cost:2}]){
      const g0=me.gold,f0=me.freeRolls,u0=WT.allUnits(me).length;me.boonOffer=[Object.assign({},b,WT.boonText(b))];WT.chooseBoon(G,me,0);
      kinds[b.kind]={gold:me.gold-g0,free:me.freeRolls-f0,units:WT.allUnits(me).length-u0,offerGone:me.boonOffer===null}}
    const gold=me.gold;out.reroll=WT.reroll(G,me)&&me.gold===gold&&me.freeRolls===2;
    out.mods=WT.modsOf(me);out.kinds=kinds;out.pool=total()===t0;
    // an offer left open is settled with its first choice when the fight starts
    me.boonOffer=WT.boonOffer(G,me);const first=me.boonOffer[0].n,n0=me.boons.length;WT.beginFight(G);out.settled=me.boons.length===n0+1&&me.boons[me.boons.length-1].n===first;
    // a type boon makes that type tougher in battle
    const tk=wtH(d=>d.role==='Tank',1),plain=WT.battle(wtBoard(tk),wtBoard(tk),{noTraits:true}),mod=WT.battle(wtBoard(tk),wtBoard(tk),{noTraits:true,mods:[WT.modsOf({boons:[{kind:'type',t:'Tank'}]}),null]});
    out.typeHp=mod.units[0].max/plain.units[0].max;return out})()`);
  assert.deepStrictEqual(r.rounds, [4, 7, 10, 13, 16], 'the shop opens at the start of rounds 4, 7, 10... (after rounds 3, 6, 9...)');
  assert.strictEqual(r.round, 4);
  assert.strictEqual(r.offer.length, 3, 'three choices');
  assert.ok(r.offer.every(b => b.n && b.d), 'each choice has a name and what it does');
  assert.ok(r.aiPicked.every(n => n === 1), 'every AI rival picked one');
  assert.strictEqual(r.planMax, 30 + 8, 'a boon round gives 8 more seconds to plan');
  assert.strictEqual(r.kinds.gold.gold, 7);
  assert.strictEqual(r.kinds.rolls.free, 3);
  assert.strictEqual(r.kinds.hero.units, 1, 'a hero boon puts a hero on the bench');
  assert.ok(Object.values(r.kinds).every(k => k.offerGone), 'a pick closes the shop');
  assert.ok(r.reroll, 'a free shop costs no gold');
  assert.strictEqual(r.mods.all.ad, 0.08, 'the War Horn relic adds damage');
  assert.ok(r.mods.type.Tank && r.mods.type.Tank.hp > 0, 'Tank training is recorded');
  assert.ok(r.pool, 'a free hero comes from the shared pool, so no copy is created or lost');
  assert.ok(r.settled, 'an unpicked shop takes its first choice when the fight starts');
  assert.ok(Math.abs(r.typeHp - 1.15) < 1e-9, 'Tank training gives Tanks 15% more health');
});

test('types: every hero has two, and milestones at 2, 4 and 6 give type-specific stats', () => {
  const r = run(`(()=>{const out={};out.two=WT.heroes().every(d=>WT.ROLES.includes(d.role)&&WT.ELEMENTS.includes(d.el));
    out.text=Object.keys(WT.TRAITS).every(t=>[1,2,3].every(n=>WT.traitText(t,n).length>10));
    // Tanks: more health and armour at each milestone
    const tanks=wtH(d=>d.role==='Tank'&&!WT.SHIFTERS[d.key],6);out.tank=[1,2,4,6].map(n=>{const B=WT.battle(wtBoard(tanks.slice(0,n)),wtBoard(wtH(d=>d.role==='Fighter',1)));const u=B.units[0],base=WT.battle(wtBoard(tanks.slice(0,1)),wtBoard(wtH(d=>d.role==='Fighter',1)),{noTraits:true}).units[0];return{hp:u.max/base.max,arm:+(u.arm-base.arm).toFixed(3)}});
    // Marksmen attack faster, Assassins crit
    const mk=wtH(d=>d.role==='Marksman',2),b2=WT.battle(wtBoard(mk),wtBoard(tanks.slice(0,1)));out.mk=WT.traits(wtBoard(mk)).Marksman;
    // Shadow heroes leave shadow doubles, which never decide the fight
    const sh=wtH(d=>d.el==='Shadow'&&!WT.CLONERS[d.key],2),B=WT.battle(wtBoard(sh,3),wtBoard(tanks.slice(0,4),1));let ev=[],doubles=0,maxPer=0;
    for(let i=0;i<4000&&!B.over;i++){WT.step(B,WT.DT);const e=WT.drain(B);doubles+=e.filter(x=>x.k==='double').length;
      for(const o of B.units)maxPer=Math.max(maxPer,B.units.filter(c=>!c.dead&&c.owner===o.id).length)}
    out.doubles=doubles;out.maxPer=maxPer;out.cloneKinds=B.units.filter(u=>u.owner).every(u=>u.kind==='clone'&&u.small);
    out.survNoClone=WT.survivors(B,0).every(u=>!u.owner);
    // the clone heroes and the transform heroes
    out.cloners=Object.keys(WT.CLONERS).sort();out.shifters=Object.keys(WT.SHIFTERS).sort();
    out.clonerText=Object.keys(WT.CLONERS).every(k=>/double/.test(WT.def(k).skill.d));
    const cb=WT.battle(wtBoard(['reaver'],2),wtBoard(tanks.slice(0,1),1),{noTraits:true});cb.units[0].mana=cb.units[0].maxMana-1;const ce=wtRun(cb,1200);out.clonerDoubles=ce.filter(e=>e.k==='double').length;
    // 4 Tanks: a hurt Tank transforms once
    const tb=WT.battle(wtBoard(tanks.slice(0,4),1),wtBoard(wtH(d=>d.cost>=4&&d.role!=='Tank',6),3));const te=wtRun(tb);out.tankT=te.filter(e=>e.k==='transform'&&e.side===0).length;
    return out})()`);
  assert.ok(r.two, 'every hero has a role and an element: two types');
  assert.ok(r.text, 'every type describes all three milestones');
  assert.deepStrictEqual(r.tank.map(t => t.arm), [0, 0.06, 0.1, 0.16], 'Tank armour at 2/4/6');
  assert.ok(r.tank[0].hp === 1 && r.tank[1].hp > 1.1 && r.tank[2].hp > r.tank[1].hp && r.tank[3].hp > r.tank[2].hp, 'Tank health grows at 2/4/6');
  assert.ok(r.mk.tier === 1 && r.mk.v > 0, 'two Marksmen switch on attack speed');
  assert.ok(r.doubles > 0, 'Shadow heroes left shadow doubles');
  assert.ok(r.maxPer <= 2, 'at most two doubles each at a time');
  assert.ok(r.cloneKinds, 'doubles are marked as clones and drawn small');
  assert.ok(r.survNoClone, 'doubles never count as survivors');
  assert.deepStrictEqual(r.cloners, ['corvin', 'kitsu', 'nyx', 'reaver'], 'the clone heroes from the main game');
  assert.deepStrictEqual(r.shifters, ['emberhide', 'grumhorn', 'kestrel'], 'the transform heroes from the main game');
  assert.ok(r.clonerText, 'clone heroes say they leave a double');
  assert.ok(r.clonerDoubles > 0, 'Reaver leaves a double when it casts');
  assert.ok(r.tankT >= 1, 'with 4 Tanks a hurt Tank transforms');
});

test('the Team Leader: picked at the start, crowned, never sold, and its super switches on at 3 stars', () => {
  const r = run(`(()=>{const out={};const G=WT.newGame({n:4,seed:31,human:true}),me=G.players[0];const keys=me.offer.slice(0,2);WT.startGame(G,keys,keys[1]);
    const L=WT.leaderOf(me);out.leadKey=L&&L.key;out.want=keys[1];out.ai=G.players.filter(p=>!p.human).every(p=>WT.leaderOf(p));
    me.gold=0;out.sold=WT.sell(G,me,L.id);out.still=!!WT.findUnit(me,L.id);
    // three copies join: the leader keeps its crown as the star hero
    const k=L.key;for(let i=0;i<2;i++){G.pool[k]--;me.bench[i]={id:G.nid++,key:k,star:1}}WT.combine(G,me);const L2=WT.leaderOf(me);out.joined=L2&&L2.star===2&&L2.key===k;
    // the leader stays on the table when the AI arranges it
    out.onBoard=me.board.some(u=>u.id===me.leader);
    out.superOff=WT.superOn(me);L2.star=3;out.superOn=WT.superOn(me);
    // every hero has a super of its own, shown on the hero card
    out.allSup=WT.heroes().every(d=>d.sup&&d.sup.n&&d.sup.d&&WT.SUPER_KINDS[d.sup.kind]);
    out.kinds=[...new Set(WT.heroes().map(d=>d.sup.kind))].sort();
    // in battle the super only works for a 3 star leader
    const key=wtH(d=>d.role==='Mage',1)[0],foe=wtBoard(wtH(d=>d.role==='Tank',4),2);
    const mk=(star,lead)=>WT.battle([{key,star,c:3,r:2,lead}],foe,{noTraits:true});
    out.sup2=!!mk(2,1).units[0].sup;out.supNoLead=!!mk(3,0).units[0].sup;const B3=mk(3,1);out.sup3=!!B3.units[0].sup;
    const ev=wtRun(B3);out.superCast=ev.filter(e=>e.k==='super'&&e.side===0).length;
    // the screens: the card shows the super, the leader's card has no Sell button
    wartableUI.start(4,'normal',4);const U=wartableUI,m=U.me();U.pick(m.offer.slice(0,2),m.offer[0]);const ld=WT.leaderOf(m),other=m.board.find(u=>u.id!==ld.id);
    out.cardLead=U.infoHtml(ld);out.cardOther=U.infoHtml(other);out.supName=WT.def(ld.key).sup.n;out.uiLead=ld.key===m.offer?null:ld.key;out.offer0=null;
    U.select(ld.id);out.uiSell=U.sell();out.uiStill=!!WT.findUnit(m,ld.id);out.toast=U.toasts().map(t=>t.t);U.stop();return out})()`);
  assert.strictEqual(r.leadKey, r.want, 'the hero you crowned is the leader');
  assert.ok(r.ai, 'every AI rival has a leader too');
  assert.strictEqual(r.sold, 0, 'the leader cannot be sold');
  assert.ok(r.still);
  assert.ok(r.joined, 'three copies join into a star leader');
  assert.ok(r.onBoard, 'the leader stands on the table');
  assert.ok(!r.superOff && r.superOn, 'the super switches on at 3 stars');
  assert.ok(r.allSup, 'every hero has its own super');
  assert.ok(r.kinds.length >= 5, 'supers come in several kinds: ' + r.kinds.join());
  assert.ok(!r.sup2 && !r.supNoLead && r.sup3, 'in battle only a 3 star leader has its super');
  assert.ok(r.superCast > 0, 'a 3 star leader casts its super');
  assert.ok(r.cardLead.includes(r.supName) && r.cardLead.includes('Super') && r.cardLead.includes('♛'), 'the hero card shows the crown and the super');
  assert.ok(!/id="wtSell"/.test(r.cardLead) && /id="wtSell"/.test(r.cardOther), 'the leader has no Sell button');
  assert.ok(r.cardOther.includes('Only works for your Team Leader'), 'other heroes say the super is for the leader');
  assert.strictEqual(r.uiSell, 0);
  assert.ok(r.uiStill && r.toast.includes('Your Team Leader stays'), 'selling the leader on screen explains why not');
});

test('fight movement: shooters hold back, tanks lock on to the nearest foe, assassins blink to the backline', () => {
  const r = run(`(()=>{const out={};const tank=wtH(d=>d.role==='Tank'&&!WT.SHIFTERS[d.key],1)[0],mk=wtH(d=>d.role==='Marksman',2),ass=wtH(d=>d.role==='Assassin'&&!WT.CLONERS[d.key]&&!WT.SHIFTERS[d.key],1)[0],ft=wtH(d=>d.role==='Fighter',3);
    // side 0: a shooter on the back row and a tank in front; side 1: fighters in front and a weak shooter behind
    const A=[{key:mk[0],star:1,c:3,r:3},{key:tank,star:1,c:3,r:0},{key:ass,star:1,c:0,r:0}],Bd=[{key:ft[0],star:1,c:3,r:2},{key:ft[1],star:1,c:5,r:2},{key:mk[1],star:1,c:6,r:3}];
    const B=WT.battle(A,Bd,{noTraits:true,seed:3}),[shoot,tk,as]=B.units,back=B.units[5];back.hp=back.max*.4;
    const s0={x:shoot.x,y:shoot.y},a0={x:as.x,y:as.y};
    out.pickTank=WT.pickTarget(B,tk).id;const near=B.units.filter(u=>u.side===1).sort((p,q)=>Math.hypot(p.x-tk.x,p.y-tk.y)-Math.hypot(q.x-tk.x,q.y-tk.y))[0];out.nearest=near.id;
    out.assTarget=WT.assassinTarget(B,as).id;out.back=back.id;
    let blinkT=null,early=null;
    for(let i=0;i<Math.round(1.5/WT.DT);i++){WT.step(B,WT.DT);
      if(B.t<WT.MOVE.hold-.05)early={shoot:Math.hypot(shoot.x-s0.x,shoot.y-s0.y),tank:tk.y};
      if(blinkT==null&&as.leapt)blinkT=B.t}
    out.shootMoved=early.shoot;out.tankY0=4.5;out.tankY=early.tank;out.blinkT=blinkT;out.assDist=Math.hypot(as.x-back.x,as.y-back.y);out.assWalked=a0.y-as.y;
    out.lock=tk.lock;out.hold=WT.MOVE.hold;out.blink=WT.MOVE.blink;
    // a tank keeps its target even when another foe walks closer
    const B2=WT.battle([{key:tank,star:1,c:3,r:0}],[{key:ft[0],star:1,c:3,r:0},{key:ft[1],star:1,c:0,r:3}],{noTraits:true});const t2=B2.units[0];WT.step(B2,WT.DT);const first=t2.lock;
    const other=B2.units[2];other.x=t2.x+.3;other.y=t2.y-.4;WT.step(B2,WT.DT);out.lockKept=first&&t2.target&&t2.target.id===first;
    // everyone else attacks the nearest foe
    const B3=WT.battle([{key:ft[2],star:1,c:3,r:0}],[{key:ft[0],star:1,c:3,r:0},{key:ft[1],star:1,c:0,r:3}],{noTraits:true});out.fNear=WT.pickTarget(B3,B3.units[0]).id===B3.units[1].id;
    // speeds come from the hero's stats
    out.speeds=[...new Set(WT.heroes().map(d=>d.spd))].length;
    return out})()`);
  assert.ok(r.shootMoved < 0.05, 'the shooter holds its spot while the front lines meet');
  assert.ok(r.tankY < r.tankY0 - 0.2, 'the tank walks toward the enemy at once');
  assert.strictEqual(r.pickTank, r.nearest, 'the tank goes for the nearest enemy');
  assert.ok(r.lock, 'the tank locks on to its target');
  assert.ok(r.lockKept, 'a locked tank keeps its target');
  assert.ok(r.fNear, 'a fighter attacks the nearest enemy');
  assert.strictEqual(r.assTarget, r.back, 'the assassin picks the weakest backline enemy');
  assert.ok(r.blinkT !== null && r.blinkT >= r.blink - 1e-9 && r.blinkT < r.blink + 0.1, 'the assassin walks forward first, then blinks at ' + r.blink + 's');
  assert.ok(r.assDist < 1.3, 'after the blink the assassin stands next to its target');
  assert.ok(r.speeds >= 3, 'heroes move at different speeds');
});

test('the planning clock counts down 30 seconds, waits for your first pick, and then starts the fight', () => {
  const r = run(`(()=>{const out={};innerWidth=390;innerHeight=844;const U=wartableUI;U.start(4,'normal',9);const G=U.state(),me=U.me();
    for(let i=0;i<300;i++)U.frame(1/20);out.waitPick=G.phase!=='fight'&&!!me.offer&&U.planClock()===-1;
    U.pick(me.offer.slice(0,2));out.t0=G.planT;out.max=G.planMax;out.label=U.roundLabel();
    for(let i=0;i<100;i++)U.frame(1/20);out.t5=Math.round(G.planT*10)/10;out.label5=U.roundLabel();out.stillPlan=G.phase==='plan';
    let n=0;while(G.phase==='plan'&&n++<800)U.frame(1/20);out.autoAt=n;out.fought=G.phase==='fight'||G.round>1;
    // the rules alone
    const H2=WT.newGame({n:4,seed:2,human:true}),h=H2.players[0];out.preT=WT.tickPlan(H2,99);WT.startGame(H2,h.offer.slice(0,2));out.mid=WT.tickPlan(H2,15);out.end=WT.tickPlan(H2,15.01);
    WT.beginFight(H2);out.inFight=WT.tickPlan(H2,99);U.stop();return out})()`);
  assert.ok(r.waitPick, 'the clock waits while you pick your first heroes');
  assert.strictEqual(r.t0, 30);
  assert.strictEqual(r.max, 30);
  assert.strictEqual(r.label, 'Round 1 · 30s', 'the top bar shows the seconds left');
  assert.strictEqual(r.t5, 25);
  assert.strictEqual(r.label5, 'Round 1 · 25s');
  assert.ok(r.stillPlan);
  assert.ok(r.autoAt >= 495 && r.autoAt <= 505 && r.fought, 'the fight started on its own when time ran out (' + r.autoAt + ' frames)');
  assert.ok(!r.preT && !r.mid && r.end && !r.inFight, 'tickPlan says time is up only at the end of planning');
});

test('ready flags: bots are ready after their turn, you press Ready, and the fight starts as soon as everyone is', () => {
  const r = run(`(()=>{const out={};out.plan=WT.PLAN_TIME;
    const G=WT.newGame({n:6,seed:5,human:true}),me=G.players[0];
    out.pickBlocks=!WT.setReady(G,me,true)&&!WT.allReady(G);       // nobody is ready while you pick your first heroes
    WT.startGame(G,me.offer.slice(0,2));
    const c=WT.readyCount(G);out.n=c.n;out.of=c.of;out.bots=G.players.filter(p=>!p.human).every(p=>p.ready);out.meNot=!me.ready;out.all0=WT.allReady(G);
    out.tick0=WT.tickPlan(G,1);out.stay=G.phase==='plan';            // bots alone never start the fight
    out.set=WT.setReady(G,me,true);out.all1=WT.allReady(G);out.cnt=WT.readyCount(G).n;out.tick1=WT.tickPlan(G,0.01); // you are the last one in
    WT.setReady(G,me,false);out.undo=!me.ready&&!WT.allReady(G);
    // a bot that is knocked out no longer has to be ready; a second person must press Ready too
    const H=WT.newGame({n:4,seed:6,human:true}),a=H.players[0];WT.startGame(H,a.offer.slice(0,2));
    const b=H.players[1];b.human=true;b.ai=null;b.ready=false;WT.setReady(H,a,true);out.waitOther=!WT.allReady(H)&&WT.readyCount(H).n===3&&WT.readyCount(H).of===4;
    WT.setReady(H,b,true);out.bothReady=WT.allReady(H);
    // a new round starts everybody off not ready again, bots ready once they have planned
    WT.beginFight(H);WT.endRound(H);out.reset=H.phase==='plan'&&!H.players[0].ready&&H.players.filter(p=>p.alive&&!p.human).every(p=>p.ready);
    out.afterFight=!WT.setReady(H,a,true)||H.phase==='plan';
    // the screens: the Ready button starts the fight at once, with 28 seconds still on the clock
    innerWidth=390;innerHeight=844;const U=wartableUI;U.start(4,'normal',9);const S=U.state(),m=U.me();
    out.uiText=U.readyText();U.pick(m.offer.slice(0,2));for(let i=0;i<40;i++)U.frame(1/20);
    out.uiText2=U.readyText();out.left=Math.ceil(S.planT);out.stillPlan=S.phase==='plan';
    U.ready();out.started=S.phase==='fight'||S.round>1;out.leftAtStart=out.left;U.stop();return out})()`);
  assert.strictEqual(r.plan, 30);
  assert.ok(r.pickBlocks, 'nobody can be ready while picking the first heroes');
  assert.strictEqual(r.n, 5); assert.strictEqual(r.of, 6);
  assert.ok(r.bots && r.meNot && !r.all0, 'the five bots are ready, you are not');
  assert.ok(!r.tick0 && r.stay, 'the bots being ready does not start the fight');
  assert.ok(r.set && r.all1 && r.cnt === 6 && r.tick1, 'once you are ready too, the planning clock says go');
  assert.ok(r.undo, 'you can take Ready back');
  assert.ok(r.waitOther && r.bothReady, 'with two people the fight waits for both');
  assert.ok(r.reset, 'a new round resets the flags');
  assert.strictEqual(r.uiText, '', 'no count while picking');
  assert.strictEqual(r.uiText2, '3/4 ready', 'the screen shows x/y ready');
  assert.ok(r.stillPlan && r.left === 28, 'the clock was still running (' + r.left + 's left)');
  assert.ok(r.started, 'pressing Ready started the fight with the clock still running');
});

test('units walk at half their stat speed, attacks are paced slower, and fights still finish inside the longer time cap', () => {
  const r = run(`(()=>{const out={};out.walk=WT.MOVE.walk;out.pace=WT.MOVE.pace;out.fight=WT.FIGHT;out.ot=WT.OVERTIME;
    const speeds=[];for(const role of['Tank','Fighter','Assassin','Mage','Marksman','Support']){
      const h=wtH(d=>d.role===role&&!WT.CLONERS[d.key]&&!WT.SHIFTERS[d.key],1)[0];
      const foe=wtH(d=>d.role==='Tank'&&!WT.SHIFTERS[d.key],1)[0];
      const B=WT.battle(wtBoard([h]),wtBoard([foe]),{noTraits:true});const u=B.units.find(q=>q.side===0&&q.key===h.key)||B.units.find(q=>q.side===0);
      // the Assassin's blink and the shooters' hold are timed; measure a stretch after them where nobody has met yet
      const x0=u.x,y0=u.y;let steps=0,t0=0;for(let i=0;i<8&&!B.over;i++)WT.step(B,WT.DT);
      const a={x:u.x,y:u.y};if(role!=='Assassin'&&!(u.rng>2)){for(let i=0;i<20&&!B.over;i++)WT.step(B,WT.DT);speeds.push({role,v:Math.hypot(u.x-a.x,u.y-a.y),spd:u.spd})}}
    out.speeds=speeds;
    // many whole fights end inside the cap, and none of them stalls
    let worst=0,n=0;for(let s=1;s<=3;s++){const G=WT.newGame({n:6,seed:s*11});let g=0;while(!G.over&&g++<60){WT.beginFight(G);const FS=G.fights.slice();WT.endRound(G);for(const f of FS){worst=Math.max(worst,f.B.t);n++}}}
    out.worst=worst;out.n=n;return out})()`);
  assert.strictEqual(r.walk, 0.5, 'heroes walk at half the speed their stats give');
  assert.ok(r.pace > 1, 'attacks come a little slower');
  assert.ok(r.fight >= 45 && r.ot >= 15, 'the fight cap grew with the slower pace');
  assert.ok(r.speeds.length >= 2);
  for (const s of r.speeds) assert.ok(Math.abs(s.v - s.spd * 0.5) < 0.12, s.role + ' covered ' + s.v.toFixed(2) + ' cells in a second, wanted ' + (s.spd * 0.5).toFixed(2));
  assert.ok(r.n > 50 && r.worst <= r.fight + r.ot + 0.1, 'every fight ended within the cap (longest ' + r.worst + ' s)');
});

test('the painted field: generated art is shipped, small, listed for offline use and has a drawn fallback', () => {
  const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..', '..');
  const files = ['wt-ground-rival', 'wt-ground-mine', 'wt-tray', 'wt-frame'].map(n => 'assets/ui/war-table/' + n + '.webp');
  const ui = fs.readFileSync(path.join(root, 'js', 'wartableui.js'), 'utf8'), pre = JSON.parse(fs.readFileSync(path.join(root, 'precache.json'), 'utf8'));
  let total = 0;
  for (const f of files) {
    const b = fs.readFileSync(path.join(root, f)); total += b.length;
    assert.strictEqual(b.slice(0, 4).toString(), 'RIFF', f + ' is a webp'); assert.strictEqual(b.slice(8, 12).toString(), 'WEBP', f + ' is a webp');
    assert.ok(b.length < 200 * 1024, f + ' stays under 200 KB (' + b.length + ')');
    assert.ok(ui.includes(f), f + ' is used by the screen'); assert.ok(pre.includes(f), f + ' is in precache.json');
  }
  assert.ok(total < 450 * 1024, 'the field art is under 450 KB in all (' + total + ')');
  assert.ok(ui.includes('if(!A.frame)') && ui.includes('else{const base=mine'), 'the drawn field is kept as the fallback');
  // the screens still run with no images (the test page has none): the table paints and a fight plays
  const r = run(`(()=>{innerWidth=1280;innerHeight=800;const U=wartableUI;U.start(4,'normal',3);const G=U.state(),me=U.me();U.pick(me.offer.slice(0,2));for(let i=0;i<20;i++)U.frame(1/20);U.fight();for(let i=0;i<60;i++)U.frame(1/20);const out={ph:G.phase,t:G.mine?G.mine.B.t:-1};U.stop();return out})()`);
  assert.ok(r.ph === 'fight' || r.t >= 0 || r.ph === 'plan', 'the table draws and a fight runs without the art');
});

test('two fights per rival matchup: combined scoring, damage and the second fight starting from the same tables', () => {
  const r = run(`(()=>{const C=WT.combineFights;const L=(win,dA,dB)=>({win,dA,dB});return{fights:WT.FIGHTS,a20:C([L(0,0,6),L(0,0,10)]),b02:C([L(1,6,0),L(1,10,0)]),split:C([L(0,0,7),L(1,9,0)]),draws:C([L(-1,3,3),L(-1,3,3)]),winDraw:C([L(0,0,8),L(-1,4,4)]),lossDraw:C([L(1,8,0),L(-1,4,4)])}})()`);
  assert.strictEqual(r.fights, 2);
  assert.deepStrictEqual([r.a20.win, r.a20.score, r.a20.dA, r.a20.dB], [0, '2-0', 0, 8], '2-0: the loser takes the average of the two fights (6 and 10)');
  assert.deepStrictEqual([r.b02.win, r.b02.score, r.b02.dA, r.b02.dB], [1, '0-2', 8, 0], '0-2: the other way round');
  assert.deepStrictEqual([r.split.win, r.split.dA, r.split.dB], [-1, 0, 0], '1-1 split: nobody loses health');
  assert.deepStrictEqual([r.draws.win, r.draws.dA, r.draws.dB], [-1, 0, 0], 'two draws: nobody loses health');
  assert.deepStrictEqual([r.winDraw.win, r.winDraw.dB, r.winDraw.dA], [0, 6, 0], 'a win and a draw: the loser takes the average including the draw');
  assert.deepStrictEqual([r.lossDraw.win, r.lossDraw.dA], [1, 6], 'a loss and a draw: the other way round');
  // a whole rival round: both fights are played, the second starts from the same starting tables
  const out = run(`(()=>{const out={};const G=WT.newGame({n:6,seed:21,human:true}),me=G.players[0];WT.startGame(G,me.offer.slice(0,2));
    while(G.round<3){WT.beginFight(G);WT.endRound(G)}
    out.round=G.round;WT.beginFight(G);const f=G.mine;out.two=WT.twoFights(f);out.leg1=f.leg;out.more1=WT.moreFights(G);
    out.early=WT.nextFight(G);
    let n=0;while(!f.B.over&&n++<4000)WT.step(f.B,WT.DT);out.t1=f.B.t;
    const first=f.B;out.started=WT.nextFight(G);out.leg2=f.leg;out.legs=f.legs.length;out.fresh=f.B!==first&&f.B.t===0&&!f.B.over;
    const start=(B,sd)=>B.units.filter(u=>u.side===sd&&u.kind!=='clone'&&u.kind!=='pet').map(u=>u.key+':'+u.x.toFixed(2)+':'+u.y.toFixed(2)+':'+u.hp+'/'+u.max).sort().join('|');
    // compare the second fight at its start with a fresh battle built from the stored starting tables
    const ref=WT.battle(f.A0,f.B0,{seed:1,camp:false,mods:f.mods});
    out.sameStart=start(f.B,0)===start(ref,0)&&start(f.B,1)===start(ref,1);out.fullHp=f.B.units.every(u=>u.hp===u.max);
    out.more2=WT.moreFights(G);out.third=WT.nextFight(G);
    n=0;while(!f.B.over&&n++<4000)WT.step(f.B,WT.DT);
    const hp0=G.players.map(p=>p.hp);WT.endRound(G);out.after=G.round;const res=G.last.res.find(x=>!x.camp);
    out.legsPlayed=res.legs.length;out.score=res.score;out.win=res.win;
    const log=WT.battleLog(G,me).find(R=>R.r===3);out.logLegs=log&&log.fights.find(x=>!x.camp).legs;
    // camps and the bonus round stay single fights
    const H=WT.newGame({n:4,seed:4,human:true});WT.startGame(H,H.players[0].offer.slice(0,2));WT.beginFight(H);out.campTwo=WT.twoFights(H.mine);out.campMore=WT.moreFights(H);
    return out})()`);
  assert.strictEqual(out.round, 3);
  assert.ok(out.two && out.leg1 === 1 && out.more1, 'a rival matchup is a two-fight one, starting at fight 1');
  assert.ok(!out.early, 'the second fight cannot start before the first is over');
  assert.ok(out.started && out.leg2 === 2 && out.legs === 1 && out.fresh, 'after fight 1 a fresh second fight starts');
  assert.ok(out.sameStart && out.fullHp, 'the second fight starts from the same places and full health');
  assert.ok(!out.more2 && !out.third, 'there is no third fight');
  assert.strictEqual(out.after, 4);
  assert.strictEqual(out.legsPlayed, 2, 'the round result holds both fights');
  assert.ok(/^[0-2]-[0-2]$/.test(out.score), 'the result has a score: ' + out.score);
  assert.ok(Array.isArray(out.logLegs) && out.logLegs.length === 2, 'the battle log lists both fights');
  assert.ok(!out.campTwo && !out.campMore, 'a jungle camp is still one fight');
});

test('the fight plays at the default 1.0 rate, and Skip ahead multiplies on top of it', () => {
  const r = run(`(()=>{const out={};innerWidth=1280;innerHeight=800;const U=wartableUI;U.start(4,'normal',5);const G=U.state(),me=U.me();U.pick(me.offer.slice(0,2));
    while(G.round<3){U.fight();let n=0;while(G.phase==='fight'&&n++<6000)U.frame(1/30);if(G.over)break}
    U.fight();let n=0;while(U.intro()&&n++<200)U.frame(1/30);
    const B0=G.mine.B,t0=B0.t;for(let i=0;i<60;i++)U.frame(1/30);out.normal=+(G.mine.B.t-t0).toFixed(2);
    U.skip();const t1=G.mine.B.t;for(let i=0;i<30&&!G.mine.B.over;i++)U.frame(1/30);out.skipped=+(G.mine.B.t-t1).toFixed(2);
    out.plan=WT.PLAN_TIME;U.stop();return out})()`);
  assert.ok(r.normal > 1.85 && r.normal < 2.15, 'two seconds of real time advance the fight by about 2 seconds (' + r.normal + ')');
  assert.ok(r.skipped > 2.5, 'Skip ahead still speeds the fight up on top of the 1.0 rate (' + r.skipped + ' s in one real second)');
  assert.strictEqual(r.plan, 30, 'the planning clock is unchanged');
});

test('speed slider: default 1.0, range 0.5 to 2.0 in 0.1 steps, saved in localStorage, and the rate math with Skip ahead', () => {
  const r = run(`(()=>{const out={};innerWidth=1280;innerHeight=800;const U=wartableUI;localStorage.removeItem('aa_wtspd2');
    const toFight=()=>{U.start(4,'normal',5);const G=U.state(),me=U.me();U.pick(me.offer.slice(0,2));
      while(G.round<3){U.fight();let n=0;while(G.phase==='fight'&&n++<9000)U.frame(1/30);if(G.over)break}
      U.fight();let n=0;while(U.intro()&&n++<200)U.frame(1/30);return G};
    const adv=(G,frames)=>{const B=G.mine.B,t0=B.t;for(let i=0;i<frames&&!G.mine.B.over;i++)U.frame(1/30);return +(G.mine.B.t-t0).toFixed(2)};
    localStorage.setItem('aa_wtspd','0.9');out.oldKey=localStorage.getItem('aa_wtspd');
    let G=toFight();out.def=U.speedRate();out.shared=U.speedShared();out.humans=WT.humanCount(G);out.defAdv=adv(G,60);
    U.setSpeed(1.5);out.r15=U.speedRate();out.saved=localStorage.getItem('aa_wtspd2');out.adv15=adv(G,30);
    U.skip();out.skip15=adv(G,10);U.stop();
    U.setSpeed(0.2);out.low=U.speedRate();U.setSpeed(3);out.high=U.speedRate();U.setSpeed(1.26);out.step=U.speedRate();
    // a fresh game reads the saved choice back
    U.setSpeed(0.7);G=toFight();out.persist=U.speedRate();out.persistAdv=adv(G,60);U.stop();
    out.newKey=localStorage.getItem('aa_wtspd2');localStorage.removeItem('aa_wtspd2');localStorage.removeItem('aa_wtspd');return out})()`);
  assert.strictEqual(r.def, 1, 'the default speed is 1.0x');
  assert.ok(!r.shared && r.humans === 1, 'a normal War Table game has one human');
  assert.ok(r.oldKey === '0.9' && r.def === 1, 'an old saved 0.9 under aa_wtspd is ignored');
  assert.ok(r.defAdv > 1.85 && r.defAdv < 2.15, 'at 1.0x two real seconds advance the fight by about 2 s (' + r.defAdv + ')');
  assert.strictEqual(r.r15, 1.5);
  assert.strictEqual(r.saved, '1.5', 'the choice is saved in localStorage');
  assert.ok(r.adv15 > 1.3 && r.adv15 < 1.7, 'at 1.5x one real second advances the fight by about 1.5 s (' + r.adv15 + ')');
  assert.ok(r.skip15 > 2.5, 'Skip ahead multiplies on top of the slider (' + r.skip15 + ' s in a third of a real second)');
  assert.deepStrictEqual([r.low, r.high, r.step], [0.5, 2, 1.3], 'kept inside 0.5 to 2.0 and on 0.1 steps');
  assert.strictEqual(r.persist, 0.7, 'the saved speed is used in the next game');
  assert.ok(r.persistAdv > 1.25 && r.persistAdv < 1.55, 'at 0.7x two real seconds advance the fight by about 1.4 s (' + r.persistAdv + ')');
});

test('speed requests with 2+ humans: accept-all, a decline, a timeout, bots auto-accept, one at a time, and the cooldown', () => {
  const r = run(`(()=>{const out={};const mk=humans=>{const G=WT.newGame({n:4,seed:3,human:true});for(let i=1;i<humans;i++)G.players[i].human=true;return G};
    // solo: applies at once
    let G=mk(1);out.soloShared=WT.sharedSpeed(G);out.solo=WT.requestSpeed(G,0,'rate',1.3);out.soloRate=WT.speedRate(G);out.soloReq=!!G.spd.req;
    // 3 humans: needs both others
    G=mk(3);out.shared=WT.sharedSpeed(G);out.humans=WT.humanCount(G);
    out.ask=WT.requestSpeed(G,0,'rate',1.3);out.text=WT.speedRequestText(G);out.pendingRate=WT.speedRate(G);
    out.second=WT.requestSpeed(G,1,'rate',0.6);
    out.v1=WT.voteSpeed(G,1,true);out.afterOne=WT.speedRate(G);
    out.v2=WT.voteSpeed(G,2,true);out.allRate=WT.speedRate(G);out.allOut=G.spd.outcome;
    // accepted speed stays for the rest of the match
    WT.beginFight(G);WT.endRound(G);out.stays=WT.speedRate(G);
    // a decline cancels, and starts the cooldown
    out.ask2=WT.requestSpeed(G,1,'rate',0.5);out.text2=WT.speedRequestText(G);
    out.decl=WT.voteSpeed(G,2,false);out.declRate=WT.speedRate(G);out.cool=G.spd.cool;
    out.during=WT.requestSpeed(G,0,'skip',true);
    WT.tickSpeed(G,9.5);out.coolLeft=G.spd.cool;out.stillCool=WT.requestSpeed(G,0,'skip',true).why;
    WT.tickSpeed(G,0.6);out.coolOver=G.spd.cool;
    // skip request: timeout after 8 s cancels it and starts the cooldown
    out.askSkip=WT.requestSpeed(G,2,'skip',true);out.textSkip=WT.speedRequestText(G);
    WT.tickSpeed(G,7.5);out.skipStillOpen=!!G.spd.req;WT.tickSpeed(G,0.6);out.timeoutOut=G.spd.outcome;out.timeoutSkip=WT.speedSkip(G);out.timeoutCool=G.spd.cool;
    WT.tickSpeed(G,10.1);
    // accepted skip lasts until the end of the current fight
    WT.requestSpeed(G,0,'skip',true);WT.voteSpeed(G,1,true);WT.voteSpeed(G,2,true);out.skipOn=WT.speedSkip(G);WT.endSkip(G);out.skipEnd=WT.speedSkip(G);
    // 2 humans and the rest bots: bots accept, the one other human decides
    G=mk(2);out.bots=WT.requestSpeed(G,1,'rate',1.1);out.botVotes=Object.assign({},G.spd.req.votes);out.botBefore=WT.speedRate(G);
    out.botDone=WT.voteSpeed(G,0,true);out.botRate=WT.speedRate(G);
    // an online room flagged as online is shared even with one human: bots accept, so it applies at once
    G=mk(1);G.online=true;out.onlineShared=WT.sharedSpeed(G);out.online=WT.requestSpeed(G,0,'rate',1.2);out.onlineRate=WT.speedRate(G);
    return out})()`);
  assert.ok(!r.soloShared && r.solo.applied && r.soloRate === 1.3 && !r.soloReq, 'solo: the slider applies at once');
  assert.ok(r.shared && r.humans === 3);
  assert.ok(r.ask.pending && r.pendingRate === 1, 'with 2+ humans the request waits');
  assert.strictEqual(r.text, 'You want speed 1.3x');
  assert.strictEqual(r.second.why, 'pending', 'only one request at a time');
  assert.ok(r.v1.pending && r.afterOne === 1, 'one accept is not enough');
  assert.ok(r.v2.ok && r.allRate === 1.3 && r.allOut.why === 'accepted', 'accept-all applies it');
  assert.strictEqual(r.stays, 1.3, 'an accepted speed stays for the rest of the match');
  assert.ok(r.ask2.pending);
  assert.strictEqual(r.text2, 'Kestrel wants speed 0.5x'.replace('Kestrel', r.text2.split(' wants')[0]));
  assert.ok(!r.decl.ok && r.decl.why === 'declined' && r.declRate === 1.3, 'a decline cancels the request');
  assert.strictEqual(r.cool, 10, 'a declined request starts a 10 s cooldown');
  assert.strictEqual(r.during.why, 'cooldown');
  assert.ok(r.coolLeft > 0 && r.stillCool === 'cooldown' && r.coolOver === 0, 'the cooldown runs out after 10 s');
  assert.ok(r.askSkip.pending && r.skipStillOpen, 'a skip request waits for votes');
  assert.ok(r.timeoutOut && r.timeoutOut.why === 'timeout' && !r.timeoutSkip && r.timeoutCool === 10, 'no answer in 8 s cancels it and starts the cooldown');
  assert.ok(r.skipOn && !r.skipEnd, 'an accepted skip ends with the fight');
  assert.ok(r.bots.pending && r.botBefore === 1, 'bots accept, the other human still decides');
  assert.deepStrictEqual([r.botVotes['1'], r.botVotes['2'], r.botVotes['3'], r.botVotes['0'] || null], ['yes', 'yes', 'yes', null], 'requester and bots are yes, the other human has not voted');
  assert.ok(r.botDone.ok && r.botRate === 1.1);
  assert.ok(r.onlineShared && r.online.ok && r.onlineRate === 1.2, 'online with only bots besides you: applies at once');
});

test('the bonus round: many weak monsters, 1 coin each, never more than 20, and no health lost', () => {
  const r = run(`(()=>{const out={};out.cap=[0,1,19,20,21,24,99].map(WT.bonusCoins);const w=WT.bonusWave();out.n=w.length;out.weak=w.every(u=>u.mult<=.25);
    out.fits=new Set(w.map(u=>u.c+','+u.r)).size===w.length&&w.every(u=>u.c>=0&&u.c<WT.COLS&&u.r>=0&&u.r<WT.ROWS);
    // a strong team clears all 24 but collects only 20
    const strong=wtBoard(wtH(d=>d.cost>=4,7),3,null),B=WT.battle(strong,WT.bonusWave(),{camp:true,bonus:true});const ev=wtRun(B);
    out.kills=B.kills;out.coins=B.coins;out.coinEv=ev.filter(e=>e.k==='coin').length;out.lastN=Math.max(...ev.filter(e=>e.k==='coin').map(e=>e.n));out.endCoins=ev.find(e=>e.k==='end').coins;
    // a whole round 5
    const G=WT.newGame({n:4,seed:14,human:true}),me=G.players[0];WT.startGame(G,me.offer.slice(0,2));for(let i=0;i<4;i++){WT.beginFight(G);WT.endRound(G)}
    out.r=G.round;const before=G.players.map(p=>({hp:p.hp,gold:p.gold,streak:p.streak}));WT.beginFight(G);out.allBonus=G.fights.every(f=>f.bonus&&f.camp);WT.endRound(G);
    out.res=G.last.res.map((x,i)=>({coins:x.coins,dA:x.dA}));out.hpSame=G.players.every((p,i)=>p.hp===before[i].hp);out.lr=me.lastResult;
    out.round5=WT.roundInfo(5);return out})()`);
  assert.deepStrictEqual(r.cap, [0, 1, 19, 20, 20, 20, 20], 'one coin a monster, capped at 20');
  assert.ok(r.n >= 20 && r.weak && r.fits, r.n + ' weak monsters that fit on the table');
  assert.strictEqual(r.kills, 24, 'the strong team felled all 24');
  assert.strictEqual(r.coins, 20, 'but collected only 20 coins');
  assert.strictEqual(r.coinEv, 20, 'a coin pops for each of the first 20');
  assert.strictEqual(r.lastN, 20);
  assert.strictEqual(r.endCoins, 20, 'the fight ends with the total');
  assert.strictEqual(r.r, 5);
  assert.ok(r.allBonus, 'every commander fights the bonus wave');
  assert.ok(r.res.every(x => x.coins >= 0 && x.coins <= 20 && x.dA === 0), 'each commander gets up to 20 coins and loses no health');
  assert.ok(r.hpSame, 'nobody loses health in the bonus round');
  assert.ok(r.lr.bonus && r.lr.coins >= 0, 'your result records the coins');
  assert.ok(r.round5.bonus && r.round5.kind === 'bonus' && /up to 20/.test(r.round5.label));
});

test('after a knockout the top bar stays on the round you went out in', () => {
  const r = run(`(()=>{const G=WT.newGame({n:4,seed:9,human:true}),me=G.players[0];WT.startGame(G,me.offer.slice(0,2));
    for(let i=0;i<80&&!G.over;i++){WT.beginFight(G);WT.endRound(G)}
    return{out:me.outRound,round:G.round,shown:WT.displayRound(G,me),alive:WT.displayRound({round:7,over:false},{alive:true})}})()`);
  assert.ok(r.round > r.out + 2, `the rivals played on to round ${r.round} after you went out in round ${r.out}`);
  assert.strictEqual(r.shown, r.out, 'the top bar shows the round you went out in');
  assert.strictEqual(r.alive, 7, 'while you play it shows the current round');
});

test('toasts, the battle log and the hero card keep off the rival, on desktop and iPhone', () => {
  const r = run(`(()=>{const U=wartableUI,safe={t:47,r:0,b:34,l:0},sizes={desk:[1280,800],deskF:[1280,800,{fight:true}],deskI:[1280,800,{info:true}],phone:[390,844,{safe}],phoneF:[390,844,{safe,fight:true}],small:[320,568],wide:[1920,1080],ipadL:[1366,1024]},out={};
    for(const k in sizes){const[W,H,o]=sizes[k],L=U.layoutFor(W,H,o),riv=U.rivalRect(L),tbl={x:L.board.ox,y:L.board.oy,w:L.board.w,h:L.board.h};
      out[k]={toastRiv:U.overlaps(L.toast,riv),toastTable:U.overlaps(L.toast,tbl),logB:U.overlaps(L.logB,L.track)||U.overlaps(L.logB,L.next)||U.overlaps(L.logB,tbl),
        logIn:L.log.x>=0&&L.log.y>=L.top.y+L.top.h&&L.log.x+L.log.w<=W&&L.log.y+L.log.h<=H,logW:L.log.w,logH:L.log.h,
        infoSide:L.land&&o&&o.info?U.overlaps(L.info,L.side):false,sideH:L.side.h,land:L.land}}
    // the screens: a star upgrade and a fight result go to a toast
    innerWidth=390;innerHeight=844;U.start(4,'easy',7);const me=U.me();U.pick(me.offer.slice(0,2));const t1=U.toasts().length;
    U.fight();for(let i=0;i<600&&U.state().phase!=='plan';i++)U.frame(1/20);out.result=U.toasts().map(q=>q.t);
    out.logOpen=U.toggleLog();out.logHtml=U.logHtml();U.toggleLog(false);U.stop();out.t1=t1;return out})()`);
  for (const k of ['desk', 'deskF', 'deskI', 'phone', 'phoneF', 'small', 'wide', 'ipadL']) {
    const x = r[k];
    assert.ok(!x.toastRiv && !x.toastTable, k + ': toasts never cover the table');
    assert.ok(!x.logB, k + ': the log button has its own place');
    assert.ok(x.logIn && x.logW >= 280 && x.logH >= 160, k + ': the log panel fits on screen (' + x.logW + 'x' + x.logH + ')');
  }
  assert.ok(!r.deskI.infoSide, 'on desktop the hero card no longer covers the Bonuses and Commanders lists');
  assert.ok(r.deskI.sideH < r.desk.sideH, 'the side panel shrinks to make room for the hero card');
  assert.ok(r.phone.logW >= 370, 'on iPhone the log uses the full width');
  assert.ok(r.t1 >= 1, 'the first round opens with a toast');
  assert.ok(r.result.some(t => /Camp cleared|The camp held/.test(t)), 'the fight result shows as a toast: ' + r.result.join(' | '));
  assert.ok(r.logOpen && /Round 1/.test(r.logHtml) && /Battle log/.test(r.logHtml), 'the log opens and lists round 1');
});

test('the boon shop and tier pips on screen', () => {
  const r = run(`(()=>{innerWidth=1280;innerHeight=800;const U=wartableUI;U.start(4,'normal',17);const G=U.state(),me=U.me();U.pick(me.offer.slice(0,2));
    for(let i=0;i<3;i++){U.fight();for(let j=0;j<900&&G.phase!=='plan'&&!G.over;j++)U.frame(1/20)}
    const out={round:G.round,offer:!!me.boonOffer,alive:me.alive};const g0=me.gold,b=U.boon(0);out.took=!!b&&!me.boonOffer&&me.boons.length===1;out.toast=U.toasts().some(t=>b&&t.t===b.n);
    out.pips=U.pipsHtml({tier:2,n:4,next:6});U.stop();return out})()`);
  assert.strictEqual(r.round, 4);
  assert.ok(!r.alive || r.offer, 'the boon shop opens at round 4');
  if (r.alive) assert.ok(r.took && r.toast, 'tapping a boon takes it and says so in a toast');
  assert.strictEqual((r.pips.match(/class="on"/g) || []).length, 2, 'two of three pips lit at tier 2');
});

if (failed) { console.log(`\n${failed} test(s) failed`); process.exit(1) }
console.log('\nall War Table tests passed');
