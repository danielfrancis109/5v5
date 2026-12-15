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
  const camps = r.info.filter(i => i.camp).map(i => i.r);
  assert.deepStrictEqual(camps.slice(0, 7), [1, 2, 9, 15, 21, 27, 33], 'camps come on the camp rounds');
  for (const i of r.info) {
    assert.strictEqual(i.kind, i.boss ? 'boss' : i.camp ? 'camp' : 'pvp', 'round ' + i.r + ' kind');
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

if (failed) { console.log(`\n${failed} test(s) failed`); process.exit(1) }
console.log('\nall War Table tests passed');
