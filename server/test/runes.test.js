// Rune pages (js/runes.js): pages, shards, keystones, AI and player pages, the online pick, and balance.
// Run with:  cd server && TEST_SEED=1 node test/runes.test.js
'use strict';
const assert = require('assert');
const vm = require('vm');
const { makeContext } = require('../sandbox');
const { measure } = require('../../tools/runes_balance');

let failed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); console.log(`ok   ${name} (${Date.now() - t0} ms)`) }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e && e.stack || e}`) }
}
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b}`);

const ctx = makeContext({ plain: true });
const run = src => JSON.parse(JSON.stringify(vm.runInContext(src, ctx)));
// a quiet duel: me and one enemy hero in the middle of the map, everyone else out of the way, time stopped
vm.runInContext(`var __duel=(hero,page,foePage)=>{__reseed(1);setupMatch(Object.assign({},matchOpts,{hero,lane:'mid'}));G.running=true;
  const me=G.me,foe=G.units.find(u=>u.kind==='hero'&&u.team!==me.team);
  for(const u of G.units)if(u.kind==='hero'){u.ai=false;if(u!==me&&u!==foe){u.dead=true;u.respawn=1e9;u.x=-9999}}
  G.units=G.units.filter(u=>u.kind==='hero'||u.kind==='tower');
  me.rp=page===undefined?me.rp:page&&RP.norm(page,me);foe.rp=foePage===undefined?null:foePage&&RP.norm(foePage,foe);calc(me);calc(foe);
  me.hp=me.maxHp;foe.maxHp=foe.hp=99999;foe.sh=0;me.x=1500;me.y=1500;foe.x=1560;foe.y=1500;G.T=10;return{me,foe}};
var __hit=(src,t,a,atk)=>{const b=t.hp+(t.sh||0);hurt(src,t,a,atk);return b-(t.hp+(t.sh||0))};`, ctx);

test('pages: anything becomes a valid page, unknown keystones fall back to the recommended one', () => {
  const r = run(`({ok:RP.norm({n:'  Dive  ',k:'ember',s:[2,1,0]},'nyx'),bad:RP.norm({k:'nope',s:[1,1,1]},'warden'),none:RP.norm(null,'mystic'),
    half:RP.norm({k:'swift',s:[9,'x']},'ranger'),long:RP.norm({n:'x'.repeat(40),k:'aegis',s:[0,0,0]}).n.length,
    rec:Object.fromEntries(Object.entries(RP.REC).map(([r,p])=>[r,!!RP.KEYS[p.k]&&p.s.every(v=>v>=0&&v<3)])),roles:Object.values(RP.KEYS).map(k=>k.role).sort()})`);
  assert.deepStrictEqual(r.ok, { n: 'Dive', k: 'ember', s: [2, 1, 0] });
  assert.strictEqual(r.bad.k, 'stoneheart', 'a tank falls back to Stoneheart');
  assert.strictEqual(r.none.k, 'starfall');
  assert.deepStrictEqual(r.half.s, [1, 1, 0], 'bad shards take the recommended ones');
  assert.strictEqual(r.long, 18);
  assert.ok(Object.values(r.rec).every(Boolean));
  assert.deepStrictEqual(r.roles, ['Assassin', 'Fighter', 'Mage', 'Marksman', 'Support', 'Tank'], 'one keystone suits each role');
});

test('saved pages load from this device, and broken saves are cleaned up', () => {
  const r = run(`(()=>{localStorage.setItem('aa_runepages',JSON.stringify({pages:[{n:'A',k:'ember',s:[0,1,2]},{k:'junk'},1,2,3,4,5,6],sel:4}));const a=RP.load();
    localStorage.setItem('aa_runepages','not json');const b=RP.load();localStorage.removeItem('aa_runepages');return{a,b}})()`);
  assert.strictEqual(r.a.pages.length, 6, 'at most six pages');
  assert.deepStrictEqual(r.a.pages[0], { n: 'A', k: 'ember', s: [0, 1, 2] });
  assert.strictEqual(r.a.pages[1].k, 'warpath', 'a broken page becomes a recommended one');
  assert.strictEqual(r.a.sel, 4);
  assert.deepStrictEqual(r.b, { pages: [], sel: -1 });
});

test('shards add their stats on top of items, and full health stays full through a level up', () => {
  const r = run(`(()=>{__reseed(1);setupMatch(Object.assign({},matchOpts,{hero:'lancer',lane:'mid'}));const h=G.me;
    const snap=()=>{calc(h);return{dmg:h.st.dmg,as:h.st.as,cdr:h.st.cdr,spd:h.st.spd,ls:h.st.ls||0,amp:h.st.amp||0,hp:h.maxHp,arm:h.st.arm,mr:h.st.mr}};
    h.rp=null;h.hp=h.maxHp;const base=snap();
    h.rp=RP.norm({k:'warpath',s:[0,0,0]});h.hp=h.maxHp;const a=snap(),fullA=h.hp===h.maxHp;
    h.rp=RP.norm({k:'warpath',s:[1,1,1]});const b=snap();h.rp=RP.norm({k:'warpath',s:[2,2,2]});const c=snap();
    h.rp=RP.norm({k:'warpath',s:[0,0,0]});calc(h);h.hp=h.maxHp;gainXp(h,2000);const lv=h.lv,full=Math.abs(h.hp-h.maxHp)<1e-6;
    h.hp=h.maxHp*.5;const miss=h.maxHp-h.hp;calc(h);const keep=Math.abs((h.maxHp-h.hp)-miss)<1e-6;
    return{base,a,b,c,fullA,lv,full,keep}})()`);
  near(r.a.dmg / r.base.dmg, 1.05, 1e-9, 'Power +5%');
  near(r.a.spd - r.base.spd, 2, 1e-9, 'Move +2');
  near(r.a.hp / r.base.hp, 1.05, 1e-9, 'Health +5%');
  assert.ok(r.fullA);
  near(r.b.as / r.base.as, 1.08, 1e-9, 'Attack speed +8%');
  near(r.b.ls - r.base.ls, .04, 1e-9, 'Lifesteal +4%');
  near(r.b.arm - r.base.arm, 6, 1e-9, 'Armor +6');
  near(r.c.cdr - r.base.cdr, .05, 1e-9, 'Cooldowns 5%');
  near(r.c.amp - r.base.amp, .05, 1e-9, 'Skill damage +5%');
  near(r.c.mr - r.base.mr, 6, 1e-9, 'Magic resist +6');
  assert.ok(r.lv > 1 && r.full, 'a level up keeps a full health bar full');
  assert.ok(r.keep, 'a recalculation keeps the missing health the same');
});

test('AI heroes bring their role\'s page, and the player brings the page picked before the match', () => {
  const r = run(`(()=>{const D=RP.D,keep={pages:D.pages,sel:D.sel};
    D.pages=[{n:'Mine',k:'ember',s:[1,2,0]}];D.sel=0;__reseed(1);setupMatch(Object.assign({},matchOpts,{hero:'warden',lane:'top'}));
    const mine=G.me.rp,ai=heroes().filter(h=>h.ai).map(h=>h.rp.k===RP.REC[h.H.role].k&&h.rp.s.join()===RP.REC[h.H.role].s.join());
    D.sel=-1;setupMatch(Object.assign({},matchOpts,{hero:'warden',lane:'top'}));const rec=G.me.rp;
    D.pages=keep.pages;D.sel=keep.sel;return{mine,ai,rec,full:G.me.hp===G.me.maxHp}})()`);
  assert.deepStrictEqual(r.mine, { n: 'Mine', k: 'ember', s: [1, 2, 0] });
  assert.ok(r.ai.length >= 9 && r.ai.every(Boolean), 'every AI hero uses its role\'s recommended page');
  assert.strictEqual(r.rec.k, 'stoneheart', 'Recommended picks the page for the hero\'s role');
  assert.ok(r.full);
});

test('Warpath: stacks to 4 on enemy heroes (+3% each) and heals at full stacks', () => {
  const r = run(`(()=>{const out=[];for(const p of[{k:'warpath',s:[0,0,0]},null]){const{me,foe}=__duel('lancer',p);const d=[];
    for(let i=0;i<6;i++){d.push(__hit(me,foe,300));G.T+=.5}me.hp=me.maxHp*.5;const h0=me.hp;__hit(me,foe,300,true);out.push({d,heal:me.hp-h0,stk:me._rpW})}
    const{me,foe}=__duel('lancer',{k:'warpath',s:[0,0,0]});__hit(me,foe,300);__hit(me,foe,300);const quick=me._rpW;G.T+=5;__hit(me,foe,300);return{out,quick,reset:me._rpW}})()`);
  const [w, n] = r.out;
  near(w.d[0] / n.d[0], 1.03, .01, 'first hit');
  near(w.d[3] / n.d[3], 1.12, .01, 'fourth hit');
  near(w.d[5] / n.d[5], 1.12, .01, 'capped at 4 stacks');
  assert.ok(w.heal > 0 && n.heal === 0, 'heals at 4 stacks');
  assert.strictEqual(r.quick, 1, 'hits closer than 0.4 seconds add one stack');
  assert.strictEqual(r.reset, 1, 'stacks fall off after 4 seconds');
});

test('Ember Strike: three separate hits on one hero burst them once, then the cooldown', () => {
  const r = run(`(()=>{const go=p=>{const{me,foe}=__duel('nyx',p);const d=[];for(let i=0;i<6;i++){d.push(__hit(me,foe,100,true));G.T+=.3}
      const t0=G.T;__hit(me,foe,100,true);__hit(me,foe,100,true);__hit(me,foe,100,true);const fast=foe.hp;return{d,lv:me.lv,cd:me._rpCd-t0}};
    return{e:go({k:'ember',s:[0,0,0]}),n:go(null)}})()`);
  const extra = r.e.d.map((v, i) => v - r.n.d[i] * 1.0);
  const burst = 30 + 9 * r.e.lv;
  assert.ok(Math.abs(extra[2] - burst) <= burst * .2 + 3, `third hit bursts: ${extra[2]} vs ${burst}`);
  assert.ok(extra.filter((v, i) => i !== 2).every(v => Math.abs(v) <= r.n.d[0] * .06 + 2), 'only the third hit bursts');
  assert.ok(r.e.cd > 15, 'then 18 seconds of cooldown');
});

test('Starfall: a skill hit calls a star, a basic attack does not', () => {
  const r = run(`(()=>{const go=p=>{const{me,foe}=__duel('mystic',p);const atk=__hit(me,foe,200,true);G.T+=1;const sk=__hit(me,foe,200);G.T+=1;const sk2=__hit(me,foe,200);G.T+=10;const sk3=__hit(me,foe,200);return{atk,sk,sk2,sk3}};
    return{s:go({k:'starfall',s:[0,0,0]}),n:go(null)}})()`);
  assert.ok(Math.abs(r.s.atk - r.n.atk) <= 2, 'attacks do not call stars');
  assert.ok(r.s.sk - r.n.sk > 20, 'a skill calls a star');
  assert.ok(Math.abs(r.s.sk2 - r.n.sk2) <= 2, 'cooldown');
  assert.ok(r.s.sk3 - r.n.sk3 > 20, 'a star again after 10 seconds');
});

test('Swift Step: an attack on a hero heals and speeds you up for 1.5 seconds', () => {
  const r = run(`(()=>{const{me,foe}=__duel('ranger',{k:'swift',s:[0,0,0]});me.fhT=0;me.spdT=0;me.auraSpd=0;const s0=spdOf(me);me.hp=me.maxHp*.5;const h0=me.hp;
    __hit(me,foe,100,true);const heal=me.hp-h0,fast=spdOf(me)/s0;G.T+=2;const after=spdOf(me)/s0;const h1=me.hp;__hit(me,foe,100,true);return{heal,fast,after,again:me.hp-h1,lv:me.lv}})()`);
  near(r.heal, 15 + 5 * r.lv, .01, 'heal');
  near(r.fast, 1.25, 1e-9, '+25% move speed');
  near(r.after, 1, 1e-9, 'for 1.5 seconds');
  assert.strictEqual(r.again, 0, 'cooldown');
});

test('Stoneheart: the next attack on a hero hits harder and heals, every 5 seconds', () => {
  const r = run(`(()=>{const go=p=>{const{me,foe}=__duel('warden',p);me.hp=me.maxHp*.5;const h0=me.hp;const a=__hit(me,foe,100,true);const heal=me.hp-h0;const b=__hit(me,foe,100,true);G.T+=5;const c=__hit(me,foe,100,true);return{a,b,c,heal,max:me.maxHp}};
    return{s:go({k:'stoneheart',s:[0,0,0]}),n:go(null)}})()`);
  assert.ok(r.s.a - r.n.a > r.s.max * .035 * .5, 'bonus damage from max health');
  assert.ok(r.s.heal >= r.s.max * .015 - 1 && r.n.heal === 0, 'heal');
  assert.ok(Math.abs(r.s.b - r.n.b) <= 2, 'cooldown');
  assert.ok(r.s.c - r.n.c > r.s.max * .035 * .5, 'ready again after 5 seconds');
});

test('Aegis: an ally near you dropping under 40% shields you both, then the cooldown', () => {
  const r = run(`(()=>{const{me,foe}=__duel('lumen',{k:'aegis',s:[0,0,0]});const pal=G.units.find(u=>u.kind==='hero'&&u.team===me.team&&u!==me);
    pal.dead=false;pal.rp=null;calc(pal);pal.x=me.x+100;pal.y=me.y;pal.hp=pal.maxHp*.45;pal.sh=0;foe.maxHp=foe.hp=2000;
    hurt(foe,pal,pal.maxHp*.1);const a={pal:pal.barrierT>0,me:me.barrierT>0,sh:pal.sh,cd:me._rpCd-G.T};
    pal.hp=pal.maxHp*.45;pal.barrierT=0;pal.sh=0;hurt(foe,pal,pal.maxHp*.1);const b=pal.sh;
    G.T+=30;pal.x=me.x+900;pal.hp=pal.maxHp*.45;hurt(foe,pal,pal.maxHp*.1);return{a,b,far:pal.barrierT>0,lv:me.lv}})()`);
  assert.ok(r.a.pal && r.a.me, 'both shielded');
  near(r.a.sh, 50 + 18 * r.lv, 1, 'shield size');
  assert.ok(r.a.cd > 20);
  assert.strictEqual(r.b, 0, 'cooldown');
  assert.strictEqual(r.far, false, 'an ally far away is not covered');
});

test('draft row and editor: pick Recommended or a page, build a page, rename, use and delete it', () => {
  const r = run(`(()=>{const els={},gid=document.getElementById;document.getElementById=id=>els[id]||(els[id]={id,innerHTML:'',style:{},value:'',querySelector:()=>null,addEventListener(){}});
    const ev=attrs=>({target:{closest:()=>({dataset:attrs})}});const D=RP.D,keep={pages:D.pages,sel:D.sel},rd=window.renderDraft;D.pages=[];D.sel=-1;window.renderDraft=null;
    try{renderRunes();const row0=els.runes.innerHTML;
      rpEditor.open();const made=D.pages.length,ed0=els.rpBody.innerHTML;
      rpEditor.click(ev({key:'ember'}));rpEditor.click(ev({row:'0',o:'1'}));rpEditor.click(ev({row:'2',o:'2'}));
      rpEditor.click(ev({pg:'new'}));rpEditor.click(ev({pg:'0'}));rpEditor.click(ev({pg:'use'}));
      const used={sel:D.sel,page:D.pages[0],saved:JSON.parse(localStorage.getItem('aa_runepages'))},row1=els.runes.innerHTML,me=RP.forHero('warden');
      rpEditor.open();rpEditor.click(ev({pg:'del'}));const afterDel={n:D.pages.length,sel:D.sel};
      els.runes.onclick(ev({rp:'0'}));const picked=D.sel;els.runes.onclick(ev({rp:'-1'}));
      return{row0,made,ed0,used,row1,me,afterDel,picked,back:D.sel}}
    finally{document.getElementById=gid;window.renderDraft=rd;D.pages=keep.pages;D.sel=keep.sel;localStorage.removeItem('aa_runepages')}})()`);
  assert.ok(/<option value="-1" selected>Recommended/.test(r.row0) && /data-rpsel/.test(r.row0) && /Edit pages/.test(r.row0) && /Stoneheart/.test(r.row0), 'the draft row is a Runes dropdown that starts on Recommended');
  assert.strictEqual(r.made, 1, 'opening the editor with no pages makes one');
  assert.ok((r.ed0.match(/class="rpK[ "]/g) || []).length === 6 && /Stat shards/.test(r.ed0), 'six keystones and the shard rows');
  assert.deepStrictEqual(r.used.page.s, [1, 0, 2]); assert.strictEqual(r.used.page.k, 'ember');
  assert.strictEqual(r.used.sel, 0); assert.strictEqual(r.used.saved.sel, 0, 'saved on this device');
  assert.ok(/Ember Strike/.test(r.row1), 'the draft row shows the page in use');
  assert.strictEqual(r.me.k, 'ember', 'and the player brings it');
  assert.deepStrictEqual(r.afterDel, { n: 1, sel: -1 }, 'deleting the page in use goes back to Recommended');
  assert.strictEqual(r.picked, 0); assert.strictEqual(r.back, -1);
});

test('online: each player\'s page reaches their hero, a bad page becomes the recommended one, and proc state stays on the server', () => {
  const c = makeContext();
  const SV = vm.runInContext('SV', c);
  SV.setup({ mode: 'classic', size: 5, lanes: 4, fog: true, night: true, speed: 1, theme: 'summer', diff: 'normal' },
    [{ pid: 'A', team: 0, hero: 'warden', lane: 'top', spells: ['flicker', 'heal'], runes: { k: 'starfall', s: [2, 2, 2] } },
     { pid: 'B', team: 1, hero: 'mystic', lane: 'bot', spells: ['heal', 'flicker'], runes: { k: 'hack', s: [9, 9, 9] } },
     { pid: 'C', team: 1, hero: 'ranger', lane: 'top', spell: 'heal' }]);
  const r = JSON.parse(JSON.stringify(vm.runInContext(`['A','B','C'].map(p=>{const h=SV.byPid.get(p).h;h._rpCd=5;return{rp:h.rp,full:h.hp===h.maxHp,ai:h.ai}})`, c)));
  assert.deepStrictEqual(r[0].rp.k, 'starfall'); assert.deepStrictEqual(r[0].rp.s, [2, 2, 2]);
  assert.strictEqual(r[1].rp.k, 'starfall', 'Mystic falls back to the mage page');
  assert.strictEqual(r[2].rp.k, 'swift', 'no page sent: the recommended one');
  assert.ok(r.every(x => x.full && x.ai === false));
  SV.step(0.05);
  const snap = JSON.stringify(JSON.parse(SV.delta().snap));
  assert.ok(!/"_rp/.test(snap), 'keystone timers are not sent');
  assert.ok(/"rp":\{/.test(snap), 'pages are sent once, with the heroes');
});

test('balance: each keystone wins 35-65% against the others, and a page is an edge, not a sure win', () => {
  const r = measure(2, 900);
  for (const [k, v] of Object.entries(r.keys)) assert.ok(v >= .35 && v <= .65, `${k} wins ${v.toFixed(3)}`);
  const recs = Object.values(r.rec), avg = recs.reduce((a, b) => a + b, 0) / recs.length;
  assert.ok(avg >= .5 && avg <= .85, 'page vs no page ' + avg.toFixed(2));
});

if (failed) { console.log(failed + ' failed'); process.exit(1) }
console.log('all rune page tests passed');
