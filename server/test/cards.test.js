// Tests for the Hero Cards mini game (js/cards.js rules, js/cardsui.js screens).
// Run with:  cd server && npm test
// 1. every hero is a card (all 50, read straight from HEROES, so new heroes become cards by themselves)
// 2. deploy rules: your half, never the river or a building, the enemy lane pocket only after its spire falls; Aether and the hand cycle
// 3. every card fights: its basic attack, finisher and skills all fire, and nothing goes NaN
// 4. fliers, siege heroes and stealth follow the targeting rules
// 5. AI against AI: matches end with a real result inside the clock, and the AI defends its towers
// 6. the deck screen and battle screen run a full match in a browser-less sandbox, with a player deploying by "touch"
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
for (const f of ['cards', 'cardsui'])
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'js', f + '.js'), 'utf8'), ctx, { filename: `js/${f}.js` });
const run = src => JSON.parse(JSON.stringify(vm.runInContext(src, ctx)));   // plain objects, so deepStrictEqual works across the sandbox
const finite = v => typeof v === 'number' && Number.isFinite(v);

test('every hero is a card with its own attacks', () => {
  const r = run(`({heroes:Object.keys(HEROES),cards:CB.cards().map(c=>({key:c.key,name:c.name,cost:c.cost,hp:c.hp,dmg:c.dmg,rng:c.rng,sk:c.sk.map(s=>[s.n,s.d,s.cdc]),fin:c.fin&&[c.fin.n,c.fin.d],atkD:c.atkD}))})`);
  const keys = new Set(r.cards.map(c => c.key));
  for (const k of r.heroes) assert.ok(keys.has(k), `no card for ${k}`);
  assert.strictEqual(keys.size, r.cards.length, 'a hero has two cards');
  assert.ok(r.cards.length >= 50, `only ${r.cards.length} cards`);
  for (const c of r.cards) {
    assert.ok(c.name && c.atkD, `${c.key} has no name or attack text`);
    assert.ok(c.cost >= 2 && c.cost <= 6, `${c.key} costs ${c.cost}`);
    for (const v of [c.hp, c.dmg, c.rng]) assert.ok(finite(v) && v > 0, `${c.key} has a bad stat`);
    assert.ok(c.sk.length >= 1 && c.sk.length <= 3, `${c.key} has ${c.sk.length} skills`);
    for (const [n, d, cd] of c.sk) assert.ok(n && d && finite(cd) && cd >= 4 && cd <= 16, `${c.key} skill ${n} is incomplete`);
    assert.ok(c.fin && c.fin[0] && c.fin[1], `${c.key} has no finisher`);
  }
});

test('deploy rules, Aether and the hand cycle', () => {
  const r = run(`(()=>{const S=CB.create({seed:3,decks:[CB.deckFor('normal',5),CB.deckFor('normal',6)]});const P=S.p[0],o={};
    o.own=CB.canDeploy(S,0,4,24);o.enemy=CB.canDeploy(S,0,4,8);o.river=CB.canDeploy(S,0,4,CB.RIV+.5);o.onSpire=CB.canDeploy(S,0,CB.BR[0],CB.H-6.5);o.edge=CB.canDeploy(S,0,-1,24);
    o.them=CB.canDeploy(S,1,4,8);o.themOnMine=CB.canDeploy(S,1,4,24);
    const hand=P.hand.slice(),next=P.queue[0],c=CB.card(hand[0]);P.aether=c.cost;const u=CB.play(S,0,0,4,24);
    o.played=!!u;o.spent=P.aether;o.cycled=P.hand[0]===next&&P.queue[P.queue.length-1]===hand[0];
    o.broke=CB.play(S,0,1,4,24)===null;
    const sp=S.units.find(b=>b.kind==='spire'&&b.side===1&&b.lane===0);o.pocketBefore=CB.canDeploy(S,0,3,12);CB.hurt(S,null,sp,1e6);
    o.pocketAfter=CB.canDeploy(S,0,3,12);o.pocketOtherLane=CB.canDeploy(S,0,15,12);o.pocketDeep=CB.canDeploy(S,0,3,4);o.crown=S.p[0].crowns;
    const kp=S.units.find(b=>b.kind==='keep'&&b.side===1);o.keepAwake=kp.active;
    P.aether=0;CB.step(S,2.8);o.regen=P.aether;S.time=50;P.aether=0;CB.step(S,1.4);o.regen2=P.aether;
    return o})()`);
  assert.ok(r.own && !r.enemy && !r.river && !r.onSpire && !r.edge, 'own-half rules');
  assert.ok(r.them && !r.themOnMine, 'the other side mirrors them');
  assert.ok(r.played && r.spent === 0 && r.cycled, 'playing spends the cost and brings the next card in');
  assert.ok(r.broke, 'a card you cannot afford is refused');
  assert.ok(!r.pocketBefore && r.pocketAfter && !r.pocketOtherLane && !r.pocketDeep, 'the lane pocket opens only behind a fallen spire');
  assert.strictEqual(r.crown, 1); assert.ok(r.keepAwake, 'a fallen spire wakes the keep');
  assert.ok(Math.abs(r.regen - 1) < .02, `1 Aether every 2.8 s, got ${r.regen}`);
  assert.ok(Math.abs(r.regen2 - 1) < .02, `double Aether in the last minute, got ${r.regen2}`);
});

test('every card fights with its basic attack, finisher and skills', () => {
  const r = run(`(()=>{const bad=[],quiet=[];for(const c of CB.cards()){
    const S=CB.create({seed:9}),siege=c.tgt==='build';
    // only the enemy buildings stay; siege heroes start beside an enemy spire, everyone else far from the towers
    S.units=S.units.filter(b=>b.side===1&&(siege||b.kind==='keep'));
    const u=CB.spawn(S,0,c,siege?CB.BR[0]:9,siege?9.5:20);u.dep=0;
    const foe=CB.card('brakka')||CB.cards().find(x=>x.role==='Fighter'&&!x.fly);
    for(let i=0;i<3;i++){const e=CB.spawn(S,1,foe,u.x-1+i,u.y-(c.ranged?3.5:1.2));e.dep=0;e.dmg=30;e.max=e.hp=60000;e.sk=[];e.fin=null}   // tough dummies that hit back a little, so heals and shields have a reason
    const casts=new Set(),fins=new Set();let hits=0;
    for(let t=0;t<16;t+=1/30){CB.step(S,1/30);for(const e of CB.drain(S)){if(e.k==='cast'&&e.id===u.id)casts.add(e.n);if(e.k==='hit'&&e.src===u.id)hits++}for(const f of S.fx)if(f.k==='fin')fins.add(f);
      if(u.dead)break}
    for(const x of S.units)for(const k of['x','y','hp'])if(!Number.isFinite(x[k]))bad.push(c.key+' '+k);
    if(!hits)quiet.push(c.key+' never hit');if(!fins.size)quiet.push(c.key+' no finisher');
    const want=c.sk.length;if(casts.size<Math.min(2,want))quiet.push(c.key+' cast '+[...casts].join('/'))}
    return{bad,quiet}})()`);
  assert.deepStrictEqual(r.bad, [], 'a stat went NaN');
  assert.deepStrictEqual(r.quiet, [], 'a card did not use its kit');
});

test('fliers, siege heroes and stealth follow the targeting rules', () => {
  const r = run(`(()=>{const S=CB.create({seed:2}),T=CB._test,fl=CB.cards().find(c=>c.fly),ml=CB.cards().find(c=>!c.ranged&&!c.fly&&c.tgt!=='build'),rg=CB.cards().find(c=>c.ranged&&c.tgt!=='build'),sg=CB.cards().find(c=>c.tgt==='build');
    const f=CB.spawn(S,1,fl,9,18),m=CB.spawn(S,0,ml,9,19),g=CB.spawn(S,0,rg,9,21),s=CB.spawn(S,0,sg,9,20),e=CB.spawn(S,1,ml,10,19);
    const sp=S.units.find(b=>b.kind==='spire'&&b.side===0);const o={meleeAir:T.canHit(m,f),rangedAir:T.canHit(g,f),towerAir:T.canHit(sp,f),siegeUnit:T.canHit(s,e),siegeTower:T.canHit(s,S.units.find(b=>b.kind==='spire'&&b.side===1))};
    e.stealthT=1;o.stealth=T.canHit(g,e);
    // a ground hero walks round the river by a bridge
    const w=CB.spawn(S,0,ml,9,24);w.dep=0;S.units=S.units.filter(u=>u===w||CB.isB(u));let wet=0;for(let i=0;i<30*12;i++){CB.step(S,1/30);if(Math.abs(w.y-CB.RIV)<.9&&Math.min(...CB.BR.map(b=>Math.abs(w.x-b)))>CB.BRW+.1)wet++}
    o.wet=wet;o.crossed=w.y<CB.RIV||w.dead;return o})()`);
  assert.ok(!r.meleeAir && r.rangedAir && r.towerAir, 'only ranged heroes and towers hit fliers');
  assert.ok(!r.siegeUnit && r.siegeTower, 'siege heroes only hit buildings');
  assert.ok(!r.stealth, 'stealthed heroes cannot be targeted');
  assert.strictEqual(r.wet, 0, 'ground heroes stay out of the river');
  assert.ok(r.crossed, 'ground heroes cross by a bridge');
});

test('AI against AI: matches finish with a real result', () => {
  const r = run(`(()=>{const out=[];for(let i=0;i<12;i++){const lv=['easy','normal','hard'][i%3];const S=CB.simulate({seed:100+i,ai:[lv,'normal']});
    out.push({over:S.over,win:S.win,why:S.why,cr:S.p.map(p=>p.crowns),t:S.t,played:S.stats.map(s=>s.played),units:S.units.every(u=>Number.isFinite(u.hp))})}return out})()`);
  for (const m of r) {
    assert.ok(m.over, 'match never ended');
    assert.ok([-1, 0, 1].includes(m.win) && ['keep', 'time', 'tiebreak', 'draw'].includes(m.why), `bad result ${m.win} ${m.why}`);
    assert.ok(m.t <= run(`CB.MATCH+CB.OT`) + .1, `ran ${m.t}s`);   // 3 minutes plus overtime
    assert.ok(m.cr.every(c => c >= 0 && c <= 3), `crowns ${m.cr}`);
    assert.ok(m.played.every(n => n >= 4), `a side barely played: ${m.played}`);
    assert.ok(m.units);
    if (m.why === 'keep') assert.strictEqual(m.cr[m.win], 3);
    if (m.why === 'time') assert.notStrictEqual(m.cr[0], m.cr[1]);
    if (m.why === 'tiebreak') assert.strictEqual(m.cr[0], m.cr[1]);
  }
  const decisive = r.filter(m => m.win >= 0).length;
  assert.ok(decisive >= 8, `only ${decisive} of 12 matches had a winner`);
});

test('the AI defends its towers', () => {
  const r = run(`(()=>{let ok=0;for(let k=0;k<6;k++){const S=CB.create({seed:40+k,ai:[null,'normal']});S.p[1].aether=8;
    const tk=CB.cards().find(c=>c.role==='Tank'&&c.tgt!=='build');const u=CB.spawn(S,0,tk,CB.BR[0],CB.RIV+1.5);u.dep=0;
    let def=false;for(let i=0;i<30*8;i++){CB.aiStep(S,1,1/30);CB.step(S,1/30);if(S.units.some(x=>!CB.isB(x)&&x.side===1&&x.y<CB.RIV+.5&&x.x<CB.W/2+2))def=true}
    if(def)ok++}return ok})()`);
  assert.ok(r >= 5, `the AI answered a push in only ${r} of 6 tries`);
});

test('the deck screen and battle screen play a whole match', () => {
  const r = run(`(()=>{cardsUI.open();const deck=cardsUI.deck(),out={deck:deck.length,unique:new Set(deck).size};
    cardsUI.start();const S=cardsUI.state();let tapped=0;
    for(let i=0;i<60*260&&!S.over;i++){cardsUI.frame(1/60);
      if(i%120===60){const P=S.p[0],j=P.hand.findIndex(k=>CB.card(k).cost<=P.aether);if(j>=0){cardsUI.select(j);const[sx,sy]=cardsUI.P(CB.BR[i%240<120?0:1],CB.H-9);if(cardsUI.deployAt(sx,sy))tapped++}}}
    out.tapped=tapped;out.played=S.stats[0].played;out.over=S.over;out.rec=uiStore.get('cbrec');out.land=cardsUI.view().land;out.ok=S.units.every(u=>Number.isFinite(u.x)&&Number.isFinite(u.y));
    // and upright, the way a phone is held
    innerWidth=390;innerHeight=844;cardsUI.start();for(let i=0;i<60*10;i++)cardsUI.frame(1/60);out.portrait=!cardsUI.view().land;cardsUI.stop();return out})()`);
  assert.strictEqual(r.deck, 8); assert.strictEqual(r.unique, 8);
  assert.ok(r.tapped >= 5 && r.played === r.tapped, `deployed ${r.tapped} cards by touch, ${r.played} counted`);
  assert.ok(r.over, 'the match did not end');
  assert.ok(r.rec && r.rec.w + r.rec.l + r.rec.d === 1, 'the result was not recorded once');
  assert.ok(r.land && r.portrait, 'wide screens turn the arena sideways, tall ones keep it upright');
  assert.ok(r.ok);
});

test('creature cards cost 1 through 8 and elixir caps at 10', () => {
  const r = run(`(()=>{
    const pool=CB.pool(), costs=[...new Set(pool.map(c=>c.cost))].sort((a,b)=>a-b);
    const need=['swords','archers','ram','wolf','raptor','golem','brute','sentinel','wyrm','titan','gflame','gfrost','gstorm','gstone','gshadow','wisp','drakelet','colossus','fireball','freeze'];
    const missing=need.filter(k=>{const c=CB.card(k);return !c||!c.art||!/\\.(webp|png)$/.test(c.art)});
    const heroes=new Set(CB.cards().map(c=>c.key));
    const leaked=need.filter(k=>heroes.has(k));
    const deck=['fireball','swords','freeze','colossus','wolf','gflame','archers','ram'];
    const S=CB.create({seed:1,decks:[deck,deck]});
    const P=S.p[0];
    P.hand=['fireball','swords','freeze','colossus']; P.queue=['wolf','gflame','archers','ram'];
    const start=P.aether, hand=P.hand.length, next=P.queue[0];
    P.aether=10; CB.step(S,4); const capped=P.aether;
    P.aether=0; CB.step(S,2.8); const regen=P.aether;
    P.aether=10; const spell=CB.play(S,0,0,9,8);
    const cheap=CB.play(S,0,1,4,24);
    P.aether=0; const broke=CB.play(S,0,0,4,24)===null;
    const one=CB.card('swords').cost;
    return {costs,missing,leaked,start,capped,regen,max:CB.MAXA,hand,next,spell:spell&&spell.spell,cheap:cheap&&cheap.key,broke,one,col:CB.card('colossus').cost,show:CB.showcase().length};
  })()`);
  for (let n = 1; n <= 8; n++) assert.ok(r.costs.includes(n), `no card costs ${n}: ${r.costs}`);
  assert.deepStrictEqual(r.missing, [], 'a creature card is missing painted art');
  assert.deepStrictEqual(r.leaked, [], 'a creature card replaced a hero');
  assert.strictEqual(r.max, 10);
  assert.strictEqual(r.start, 5);
  assert.strictEqual(r.hand, 4);
  assert.strictEqual(r.next, 'wolf');
  assert.ok(r.capped <= 10.001 && r.capped >= 9.99, `elixir went to ${r.capped}`);
  assert.ok(Math.abs(r.regen - 1) < 0.02, `elixir regen ${r.regen}`);
  assert.strictEqual(r.spell, 'fire');
  assert.strictEqual(r.cheap, 'swords');
  assert.ok(r.broke, 'a card past the elixir you have is refused');
  assert.strictEqual(r.one, 1);
  assert.strictEqual(r.col, 8);
  assert.strictEqual(r.show, 8);
});

test('arrows, bomb and bonk are spell cards', () => {
  const r = run(`(()=>{
    const keys=['arrows','bomb','bonk'], cards=keys.map(k=>CB.card(k));
    const heroes=new Set(CB.cards().map(c=>c.key));
    const S=CB.create({seed:4,decks:[keys.concat(['swords','wolf','golem','gflame','warden']),null]});
    const P=S.p[0], foe=CB.spawn(S,1,CB.card('wolf'),9,20);foe.dep=0;foe.hp=foe.max=8000;foe.sk=[];foe.fin=null;foe.dmg=0;foe.spd=0;
    for(const u of S.units)if(CB.isB(u))u.cd=99;
    const play=(k)=>{P.hand=[k,'swords','wolf','golem'];P.queue=['gflame','warden','archers','ram'];P.aether=10;const u=CB.play(S,0,0,foe.x,foe.y);return {ok:!!(u&&u.spell===k),left:P.aether,hp:foe.hp,stun:foe.stunT||0}};
    const arrows=play('arrows');for(let i=0;i<20;i++)CB.step(S,1/30);arrows.hp=foe.hp;arrows.fx=S.fx.some(f=>f.k==='volley'||f.k==='ordboom');
    const before=foe.hp;const bomb=play('bomb');for(let i=0;i<24;i++)CB.step(S,1/30);bomb.hp=foe.hp;bomb.stun=foe.stunT||0;bomb.fell=foe.hp<before;
    const bonk=play('bonk');bonk.stun=foe.stunT||0;bonk.hp=foe.hp;
    P.aether=0;const broke=CB.play(S,0,0,foe.x,foe.y)===null;
    return {costs:cards.map(c=>c&&c.cost),arts:cards.map(c=>c&&c.art),leaked:keys.filter(k=>heroes.has(k)),arrows,bomb,bonk,broke};
  })()`);
  assert.deepStrictEqual(r.costs, [3, 5, 4]);
  assert.ok(r.arts.every(a => typeof a === 'string' && a.endsWith('.webp')));
  assert.deepStrictEqual(r.leaked, []);
  assert.ok(r.arrows.ok && r.arrows.left === 7, 'arrows cost 3 elixir');
  assert.ok(r.arrows.hp < 8000 && r.arrows.fx, 'arrows land');
  assert.ok(r.bomb.ok && r.bomb.left === 5 && r.bomb.fell && r.bomb.stun > 0, 'the bomb knocks and stuns');
  assert.ok(r.bonk.ok && r.bonk.left === 6 && r.bonk.stun > 0 && r.bonk.hp < r.bomb.hp, 'bonk is a heavy stun');
  assert.ok(r.broke);
});

test('minion packs and role counters trade at equal elixir', () => {
  const r = run(`(()=>{
    const squad=CB.card('squad'), horde=CB.card('horde');
    const styles={}; for(const c of CB.pool()) styles[c.key]=[c.style,c.styleN,c.strong,c.weak,c.count||1,c.cost];
    const inHeroes=CB.cards().some(c=>c.key==='squad'||c.key==='horde');
    const pairs=[['swords','archers'],['wolf','archers'],['archers','gstone'],['archers','drakelet'],['squad','gstone'],['horde','gstone'],['golem','squad'],['golem','horde'],['gstone','swords'],['arrows','squad'],['bomb','horde']];
    const out={}; for(const [a,b] of pairs){let w=0;for(let s=1;s<=5;s++)if(CB.duel(a,b,s).win===0)w++;out[a+'>'+b]=w}
    const ring=['swords','archers','gstone','squad','golem'];
    const wins={}; for(const a of ring) wins[a]=0;
    for(const a of ring) for(const b of ring){ if(a===b) continue; let w=0; for(let s=1;s<=5;s++) if(CB.duel(a,b,s).win===0) w++; if(w>=3) wins[a]++; }
    const S=CB.create({seed:2,decks:[Array(8).fill('warden'),Array(8).fill('warden')]});
    S.p[0].hand=['squad','horde','warden','warden']; S.p[0].queue=['warden','warden','warden','warden']; S.p[0].aether=10;
    const u=CB.play(S,0,0,9,24);
    const bodies=S.units.filter(x=>x.key==='squad'&&x.side===0&&!x.dead);
    S.p[0].aether=10; const u2=CB.play(S,0,1,9,26);
    const hordeU=S.units.filter(x=>x.key==='horde'&&x.side===0&&!x.dead);
    return {styles,inHeroes,out,wins,squadN:squad.count,hordeN:horde.count,squadCost:squad.cost,hordeCost:horde.cost,
      melee:horde.pack.filter(p=>!p.ranged).length, ranged:horde.pack.filter(p=>p.ranged).length,
      played:!!u, bodies:bodies.length, aether:S.p[0].aether, playedH:!!u2, hordeBodies:hordeU.length,
      heroStyles:CB.cards().every(c=>c.style&&c.styleN&&c.strong&&c.weak)}})()`);
  assert.strictEqual(r.squadN, 3);
  assert.strictEqual(r.squadCost, 2);
  assert.strictEqual(r.hordeN, 6);
  assert.strictEqual(r.hordeCost, 6);
  assert.strictEqual(r.melee, 4);
  assert.strictEqual(r.ranged, 2);
  assert.strictEqual(r.inHeroes, false);
  assert.strictEqual(r.played, true);
  assert.strictEqual(r.bodies, 3);
  assert.strictEqual(r.playedH, true);
  assert.strictEqual(r.hordeBodies, 6);
  assert.strictEqual(r.aether, 4);
  assert.strictEqual(r.styles.swords[0], 'slasher');
  assert.strictEqual(r.styles.archers[0], 'shooter');
  assert.strictEqual(r.styles.golem[0], 'tank');
  assert.strictEqual(r.styles.gstone[0], 'tank');
  assert.strictEqual(r.styles.drakelet[0], 'tank');
  assert.strictEqual(r.styles.squad[0], 'swarm');
  assert.strictEqual(r.styles.horde[0], 'swarm');
  assert.strictEqual(r.styles.arrows[0], 'spell');
  assert.strictEqual(r.styles.bomb[0], 'spell');
  assert.ok(r.styles.squad[2] && r.styles.swords[3], 'each card names a strong and a weak matchup');
  assert.ok(r.heroStyles, 'every hero card carries a fight role');
  for (const [k, w] of Object.entries(r.out)) assert.ok(w >= 4, k + ' won ' + w + ' of 5');
  for (const [k, w] of Object.entries(r.wins)) assert.ok(w < 4, k + ' won every round-robin matchup (' + w + ')');
});

if (failed) { console.log(`\n${failed} test(s) failed`); process.exit(1) }
console.log('\nall Hero Cards tests passed');
