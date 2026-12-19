// Rune page balance: level 8 duels, the same hero on both sides, three tier II items from its role's build.
//   node tools/runes_balance.js          prints both tables
// 1. each hero's recommended page against no page: how much a page is worth (wins, and the health the winner has left)
// 2. every keystone against every other on the same hero (recommended shards): which keystone is too strong
// server/test/runes.test.js runs a smaller version of both and checks the bands.
'use strict';
const vm = require('vm');
const path = require('path');
const { makeContext } = require(path.join(__dirname, '..', 'server', 'sandbox'));

const SIM = `(sample,steps)=>{
  const mk=(k,t,page)=>{const h=mkHero(k,t,true,'top');for(let l=1;l<8;l++){h.lv++;h.sp++}calc(h);aiLearn(h);
    for(const id of BUILDS[h.H.role].slice(0,3)){const o=Object.create(IT[id]);o.tier=2;o.spent=0;h.items.push(o)}
    h.rp=page===null?null:RP.norm(page,h);calc(h);h.hp=h.maxHp;h.sh=h.st.sh;h.gold=0;h.build=[];return h};
  const duel=(k,pa,pb,swap)=>{setupWorld('rush',k,'jungle');G.camps.forEach(c=>{c.alive=false;c.timer=1e9});G.units=[];
    const a=mk(k,0,pa),b=mk(k,1,pb);a.x=1500;a.y=1200+(swap?60:0);b.x=1650;b.y=1200+(swap?0:60);
    G.me=mkHero(k,0,true,'top');G.me.dead=true;G.me.respawn=1e9;G.me.x=-9999;G.units.push(a,b);G.mode='sim';
    for(let s=0;s<steps&&!a.dead&&!b.dead;s++){a.retreat=false;b.retreat=false;update(.05)}
    const sa=a.dead?0:a.hp/a.maxHp,sb=b.dead?0:b.hp/b.maxHp;out.m=sa-sb;return sa>sb?1:sb>sa?0:.5};
  const out={rec:{},gap:{},keys:{},m:0},K=Object.keys(RP.KEYS);for(const k of K)out.keys[k]={w:0,n:0};
  for(const hk of sample){const R=RP.rec(hk);let w=0,g=0;for(const sw of[0,1]){w+=duel(hk,R,null,sw);g+=out.m}out.rec[hk]=w/2;out.gap[hk]=g/2;
    for(let i=0;i<K.length;i++)for(let j=i+1;j<K.length;j++)for(const sw of[0,1]){const r=duel(hk,{k:K[i],s:R.s},{k:K[j],s:R.s},sw);
      out.keys[K[i]].w+=r;out.keys[K[i]].n++;out.keys[K[j]].w+=1-r;out.keys[K[j]].n++}}
  for(const k of K)out.keys[k]=out.keys[k].w/out.keys[k].n;delete out.m;return out}`;

// two heroes per role by default
function sampleHeroes(c, per) {
  return vm.runInContext(`(()=>{const by={};for(const k of Object.keys(HEROES)){const r=HEROES[k].role;(by[r]=by[r]||[]).push(k)}return Object.values(by).flatMap(a=>a.slice(0,${per}))})()`, c);
}
function measure(per = 2, steps = 900) {
  const c = makeContext({ plain: true, seed: 1 });
  const sample = sampleHeroes(c, per);
  const fn = vm.runInContext(SIM, c);
  return JSON.parse(JSON.stringify(fn(sample, steps)));
}
module.exports = { measure };

if (require.main === module) {
  const t0 = Date.now(), r = measure(+process.argv[2] || 2);
  console.log('Recommended page against no page (win share, 0.5 = even):');
  for (const [k, v] of Object.entries(r.rec)) console.log('  ' + k.padEnd(10) + v.toFixed(2) + '   health left, page minus none: ' + r.gap[k].toFixed(2));
  const avg = o => Object.values(o).reduce((a, b) => a + b, 0) / Object.values(o).length;
  console.log('  average ' + avg(r.rec).toFixed(2) + ', health gap ' + avg(r.gap).toFixed(2));
  console.log('Keystones against each other on the same hero:');
  for (const [k, v] of Object.entries(r.keys)) console.log('  ' + k.padEnd(11) + v.toFixed(3));
  console.log((Date.now() - t0) + ' ms');
}
