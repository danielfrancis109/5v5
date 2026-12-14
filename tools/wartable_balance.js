// War Table balance meter: fights heroes against each other in simulated battles and prints the numbers
// docs/WAR_TABLE.md quotes. Run:
//   node tools/wartable_balance.js           every report below
//   node tools/wartable_balance.js --fit     refit the TUNE table in js/wartable.js (run it until it stops moving)
//   node tools/wartable_balance.js --games 200   how many AI-only games to play for the lobby report (default 100)
//
// Reports:
//   heroes   each hero's win rate inside its cost: 1v1 duels against every other hero of that cost (both sides of
//            the table, so the side cannot matter) and 3 against 3 fights of random teams of that cost, traits off.
//            The target is 50%; the fit nudges health and damage (TUNE) toward it.
//   cost     how often a hero of cost c+1 beats one of cost c (1 star each): well over half.
//   stars    a 2 star against a 1 star two costs up (the 2 star should usually win), and a 3 star 1-cost against
//            a 2 star 4-cost (close to even).
//   traits   a 4-hero team with a 2-piece trait against the same team broken up, for each trait.
//   lobby    AI-only games: how many rounds a game lasts, and how each AI style and level places.
'use strict';
const vm = require('vm'), fs = require('fs'), path = require('path');
const { makeContext } = require('../server/sandbox');
const FILE = path.join(__dirname, '..', 'js', 'wartable.js');
const arg = k => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1] || true };

function load() {
  const ctx = makeContext({ plain: true });
  vm.runInContext(fs.readFileSync(FILE, 'utf8'), ctx, { filename: 'js/wartable.js' });
  return ctx;
}
const SRC = `(function(){
const H=WT.heroes(),by=c=>H.filter(d=>d.cost===c);
const spot=(d,c)=>({c:c==null?3:c,r:d.rng>2?2:0});
const unit=(k,star,c)=>Object.assign({id:Math.random(),key:k,star:star||1},spot(WT.def(k),c));
function duel(a,b,sa,sb,seed){let w=0;for(const sd of[0,1]){const A=[unit(a,sa)],B=[unit(b,sb)];const R=sd?WT.simBattle(B,A,{seed,noTraits:1}):WT.simBattle(A,B,{seed,noTraits:1});
  const mine=sd?1:0;w+=R.win===mine?1:R.win===-1?.5:0}return w/2}
// a smooth score for the fit: 0.5 plus half the difference in health left (a narrow win counts a little over 0.5)
function margin(R,mine){const f=sd=>{let h=0,m=0;for(const u of R.units)if(u.side===sd&&u.kind!=='pet'){h+=Math.max(0,u.hp);m+=u.max}return m?h/m:0};return .5+.5*(f(mine)-f(1-mine))}
function duelM(a,b,seed){let w=0;for(const sd of[0,1]){const A=[unit(a,1)],B=[unit(b,1)];const R=sd?WT.simBattle(B,A,{seed,noTraits:1}):WT.simBattle(A,B,{seed,noTraits:1});w+=margin(R,sd?1:0)}return w/2}
function rand(seed){let a=seed;return()=>{a=(a*1103515245+12345)&0x7fffffff;return a/0x7fffffff}}
function heroes(){const out={};for(let c=1;c<=5;c++){const L=by(c);
    for(const a of L){let d=0,n=0;for(const b of L)if(b!==a){d+=duelM(a.key,b.key,7);n++}out[a.key]={key:a.key,cost:c,role:a.role,duel:d/n,team:0,tn:0}}
    const r=rand(c*977);for(let g=0;g<400;g++){const pick=()=>{const t=[];while(t.length<3){const k=L[r()*L.length|0].key;if(!t.includes(k))t.push(k)}return t};
      const A=pick(),B=pick();const mk=t=>t.map((k,i)=>unit(k,1,1+i*2));const R=WT.simBattle(mk(A),mk(B),{seed:g+1,noTraits:1});
      const mA=margin(R,0);for(const k of A){out[k].team+=mA;out[k].tn++}for(const k of B){out[k].team+=1-mA;out[k].tn++}}}
  for(const k in out){const o=out[k];o.team=o.tn?o.team/o.tn:.5;o.score=(o.duel+o.team)/2}return out}
function cost(){const rows=[];for(let c=1;c<5;c++){let w=0,n=0;for(const a of by(c+1))for(const b of by(c)){w+=duel(a.key,b.key,1,1,3);n++}rows.push({hi:c+1,lo:c,win:w/n})}return rows}
function stars(){const pair=(ca,sa,cb,sb)=>{let w=0,n=0;for(const a of by(ca))for(const b of by(cb)){w+=duel(a.key,b.key,sa,sb,5);n++}return w/n};
  return[{a:'2 star 1-cost',b:'1 star 3-cost',win:pair(1,2,3,1)},{a:'2 star 2-cost',b:'1 star 4-cost',win:pair(2,2,4,1)},{a:'3 star 1-cost',b:'2 star 4-cost',win:pair(1,3,4,2)},{a:'2 star 3-cost',b:'1 star 5-cost',win:pair(3,2,5,1)}]}
function traits(){const out=[];for(const t of WT.ROLES.concat(WT.ELEMENTS)){let on=0,off=0,n=0;const r=rand(t.length*131+7);
    for(let g=0;g<80;g++){const c=1+(r()*3|0),L=by(c),inT=L.filter(d=>d.role===t||d.el===t),rest=L.filter(d=>d.role!==t&&d.el!==t);
      if(inT.length<2||rest.length<5)continue;const pickN=(arr,k)=>arr.slice().sort(()=>r()-.5).slice(0,k).map(d=>d.key);
      const A=pickN(inT,2).concat(pickN(rest,2)),B=pickN(L.filter(d=>!A.includes(d.key)),4);
      const mk=t2=>t2.map((k,i)=>unit(k,1,i*2%7));
      // the same two teams twice: once with A's traits on, once off (B never gets its traits)
      for(const sd of[0,1])for(const keep of[1,0]){const o={seed:g+3,off:sd?[1,!keep]:[!keep,1]};const R=sd?WT.simBattle(mk(B),mk(A),o):WT.simBattle(mk(A),mk(B),o);
        const w=R.win===(sd?1:0)?1:R.win===-1?.5:0;if(keep)on+=w;else off+=w;if(keep)n++}}
    out.push({t,on:n?on/n:null,off:n?off/n:null,d:WT.traitText(t,1)})}return out}
function lobby(games,n){const st={},lv={},rounds=[];for(let g=1;g<=games;g++){const R=WT.simulate({n,seed:g*31,aiLevels:n===4?[,'easy','normal','hard'].map(x=>x||'normal').concat([]):null});
    rounds.push(R.rounds);for(const p of R.players){(st[p.style]=st[p.style]||[]).push(p.place);(lv[p.level]=lv[p.level]||[]).push(p.place)}}
  const avg=a=>a.reduce((s,x)=>s+x,0)/a.length;rounds.sort((a,b)=>a-b);
  return{n,games,rounds:{avg:avg(rounds),min:rounds[0],med:rounds[rounds.length>>1],max:rounds[rounds.length-1]},
    styles:Object.fromEntries(Object.entries(st).map(([k,v])=>[k,{place:avg(v),first:v.filter(x=>x===1).length/v.length,n:v.length}])),
    levels:Object.fromEntries(Object.entries(lv).map(([k,v])=>[k,{place:avg(v),first:v.filter(x=>x===1).length/v.length,n:v.length}]))}}
return{heroes,cost,stars,traits,lobby}})()`;

const pct = v => (v * 100).toFixed(0).padStart(3) + '%';
function main() {
  if (arg('--fit')) return fit();
  const ctx = load(), M = vm.runInContext(SRC, ctx);
  const H = M.heroes(), L = Object.values(H).sort((a, b) => a.cost - b.cost || b.score - a.score);
  console.log('\nHeroes: score inside their cost, 50% plus half the health-left margin (target 50%)\n cost hero        role      duel  team  score');
  for (const h of L) console.log(`  ${h.cost}   ${h.key.padEnd(11)} ${h.role.padEnd(9)} ${pct(h.duel)}  ${pct(h.team)}  ${pct(h.score)}${h.score < .42 || h.score > .58 ? '  <-- outside 42-58%' : ''}`);
  const sc = L.map(h => h.score); console.log(`  spread: ${pct(Math.min(...sc))} to ${pct(Math.max(...sc))}`);
  console.log('\nCost curve: a 1 star hero of cost c+1 against one of cost c (genre: well over half; 1v1 duels have no luck in them, so they read high)');
  for (const r of M.cost()) console.log(`  ${r.hi} vs ${r.lo}: ${pct(r.win)}`);
  console.log('\nStars against cost (genre: a 2 star usually beats a 1 star two costs up; a 3 star 1-cost is close to a 2 star 4-cost)');
  for (const r of M.stars()) console.log(`  ${r.a} vs ${r.b}: ${pct(r.win)}`);
  console.log('\nTraits: a 4-hero team holding a 2-piece trait, with all its traits off and then on, so a second pair it\nhappens to hold counts too; 80 fights each, so about 8 points of noise (target: +10 to +30 points)');
  for (const r of M.traits()) console.log(`  ${r.t.padEnd(9)} ${pct(r.off)} -> ${pct(r.on)}  (${((r.on - r.off) * 100).toFixed(0).padStart(3)})  ${r.d}`);
  const games = +(arg('--games') || 100);
  for (const n of [4, 8]) {
    const R = M.lobby(games, n);
    console.log(`\nLobby of ${n}, ${games} AI-only games: ${R.rounds.avg.toFixed(1)} rounds on average (fewest ${R.rounds.min}, median ${R.rounds.med}, most ${R.rounds.max})`);
    for (const [k, v] of Object.entries(R.styles)) console.log(`  style ${k.padEnd(7)} average place ${v.place.toFixed(2)}, wins ${pct(v.first)}  (${v.n})`);
    if (n === 4) for (const [k, v] of Object.entries(R.levels)) console.log(`  level ${k.padEnd(7)} average place ${v.place.toFixed(2)}, wins ${pct(v.first)}  (${v.n})`);
  }
}
// refit TUNE so each hero's score inside its cost moves toward 50%
function fit() {
  for (let pass = 0; pass < (+arg('--passes') || 4); pass++) {
    const ctx = load(), M = vm.runInContext(SRC, ctx), H = M.heroes(), T = vm.runInContext('WT.TUNE', ctx);
    const out = {}; let worst = 0;
    for (const k in H) { const s = Math.min(.9, Math.max(.1, H[k].score)), m = (T[k] || 1) * Math.pow(.5 / s, .6);
      out[k] = Math.round(Math.min(1.3, Math.max(.75, m)) * 100) / 100; worst = Math.max(worst, Math.abs(s - .5)); }
    const keys = Object.keys(out).filter(k => out[k] !== 1).sort();
    const body = keys.map(k => `${k}:${out[k]}`).reduce((lines, x) => { const l = lines[lines.length - 1]; if (!l || l.length + x.length > 110) lines.push(x); else lines[lines.length - 1] = l + ',' + x; return lines }, []);
    const src = fs.readFileSync(FILE, 'utf8').replace(/\/\/ TUNE-BEGIN\n[\s\S]*?\/\/ TUNE-END/, `// TUNE-BEGIN\nconst TUNE={\n  ${body.join(',\n  ')}};\n// TUNE-END`);
    fs.writeFileSync(FILE, src);
    console.log(`pass ${pass + 1}: worst hero was ${(worst * 100).toFixed(0)} points from 50%`);
  }
}
main();
