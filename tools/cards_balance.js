// Hero Cards balance meter: measures every card the same way and prints its numbers.
// Run:  node tools/cards_balance.js            (table)
//       node tools/cards_balance.js --json     (raw numbers)
//
// For each card, one copy is dropped next to a training bag that never dies and never hits back.
// A steady "tower beam" of BEAM damage per second hits the card (the same as one spire), so heals,
// shields, stealth and skills all count. We record:
//   life  how long the card lives under the beam (s), averaged over a weaker and a stronger beam too so a heal
//         or summon that only just makes it in time does not swing the number;   ehp = life * BEAM
//   dps   damage per second over 30 s with no beam (basic attacks, finishers, skills): the mean of what it deals
//         to one bag (dps1) and to a tight group of three bags (dps3), so splash and area skills count
//   bdps  damage per second it deals to an enemy spire that does not shoot back (skills count at the building rate)
//   power sqrt(ehp * dps) / cost, the usual "how much fight per Aether" measure of the genre
//         (siege cards, which only hit buildings, use bdps)
// --fit rewrites the CAL table in js/cards.js so every card's power lands on its class target
//       (creature cards get their multiplier folded straight into their written health and damage).
//       Run it twice: the second run only tidies the rounding.
// Packs (Squad, Horde) are measured as the whole pack, the beam killing one body at a time.
'use strict';
const vm = require('vm'), fs = require('fs'), path = require('path');
const { makeContext } = require('../server/sandbox');

function load() {
  const ctx = makeContext({ plain: true });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'cards.js'), 'utf8'), ctx, { filename: 'js/cards.js' });
  return ctx;
}
const SRC = `(function(){
const CB=globalThis.CB||window.CB,BEAM=CB.BEAM;
function arena(){const S=CB.create({seed:7,decks:[['warden'],['warden']]});S.units=[];return S}
function bag(S,x,y){const b={id:S.nid++,kind:'bag',side:1,x,y,r:.5,hp:3000,max:3000,dmg:0,hit:9,rng:0,spd:0,sight:0,tgt:'build',cd:9,dep:0,sk:[],hits:0,
  slowT:0,slow:0,stunT:0,silT:0,stealthT:0,sh:0,shT:0,rageT:0,rageAs:0,hasteT:0,hasteV:0,guardT:0,tauntT:0,nextMul:1,frenzy:0,growT:0,life:0,atkA:0,castA:0,mv:0,face:1};
  S.units.push(b);return b}
function measure(key,lv){const c=CB.card(key),dt=1/30,m=1+((lv||1)-1)*.1;
  // life under the beam, then damage over 30 s with no beam
  const run=(beam,secs,group)=>{const S=arena(),b=bag(S,9,20),y0=c.ranged?20+Math.min(c.rng,4.2):21.2,bags=[b];
    if(group)bags.push(bag(S,8.15,19.55),bag(S,9.85,19.55));
    CB.deployAtX(S,0,c,9,y0,{dep:0,hpm:m,dmgm:m,kind:c.unit||'hero'});
    const mine=()=>S.units.filter(u=>!u.dead&&u.side===0&&u.kind!=='bag');let t=0;
    for(;t<secs&&mine().length;t+=dt){
      if(beam){const live=mine().filter(u=>!(u.stealthT>0)).sort((a,c)=>a.id-c.id)[0];if(live)CB.hurt(S,null,live,beam*BEAM*dt)}
      CB.step(S,dt);for(const b of bags){b.hp=b.max;b.dead=false;if(S.units.indexOf(b)<0)S.units.push(b)}}
    return{t,dmg:S.stats[0].dmg}};
  const lives=[.7,1,1.4].map(k=>run(k,90).t*k),D=run(0,30),G=run(0,30,1),life=lives.reduce((a,b)=>a+b,0)/3,dps1=D.dmg/30,dps3=G.dmg/30,dps0=(dps1+dps3)/2;
  // against a spire that does not shoot back, 20 s
  const T=CB.create({seed:7,decks:[['warden'],['warden']]});T.units=T.units.filter(u=>u.side===1);
  const sp=T.units.find(u=>u.kind==='spire'&&u.lane===0);for(const u of T.units){u.dmg=0}
  sp.hp=sp.max=1e7;CB.deployAtX(T,0,c,sp.x,sp.y+(c.ranged?Math.min(c.rng,4)+1.3:2),{dep:0,hpm:m,dmgm:m,kind:c.unit||'hero'});
  for(let i=0;i<600;i++)CB.step(T,dt);
  const bdps=T.stats[0].dmg/20,ehp=life*BEAM,dps=dps0;
  return{key,name:c.name,cost:c.cost,role:c.role,style:c.style,cls:CB.powerClass(c),hp:Math.round(c.hp*m*(c.count||1)),life:+life.toFixed(1),ehp:Math.round(ehp),dps:Math.round(dps),bdps:Math.round(bdps),
    dps1:Math.round(dps1),dps3:Math.round(dps3),power:Math.round(Math.sqrt(ehp*(c.tgt==='build'?bdps:dps))/c.cost),target:CB.powerTarget(c),spd:c.spd,rng:c.rng}}
return{measure,keys:CB.pool().filter(c=>!c.spell).map(c=>c.key)}})()`;

function measureAll(lv) {
  const ctx = load(); const M = vm.runInContext(SRC, ctx);
  return JSON.parse(JSON.stringify(M.keys.map(k => M.measure(k, lv))));
}
// --sim N: N AI-against-AI matches with random 8-card decks, split over the CPU cores. Prints how matches end
// and the win rate of every card and class when it is in a deck (50% is a card that neither helps nor hurts).
function simChunk(from, to, patch) {
  const ctx = load();
  if (patch) vm.runInContext(`Object.assign(CB.CAL,${JSON.stringify(patch)});CB.refresh()`, ctx);
  return JSON.parse(JSON.stringify(vm.runInContext(`(()=>{const out=[],keys=CB.pool().map(c=>c.key);
    for(let i=${from};i<${to};i++){const rnd=(a=>()=>{a=(a*1103515245+12345)&0x7fffffff;return a/0x7fffffff})(i*7919+3);
      const pick=()=>{const s=new Set();while(s.size<8)s.add(keys[rnd()*keys.length|0]);return[...s]};
      const d=[pick(),pick()],S=CB.simulate({seed:i+1,decks:d,keepDeck:[true,true]});
      out.push({win:S.win,why:S.why,ot:S.ot,t:S.t,cr:S.p.map(p=>p.crowns),d,fell:S.units.filter(u=>u.kind==='spire'&&u.dead).length,played:S.stats.map(s=>s.played)})}
    return out})()`, ctx)));
}
function simulateMany(n, patch, from) {
  from = from || 0;
  const cp = require('child_process'), os = require('os'), k = Math.max(1, Math.min(8, os.cpus().length)), per = Math.ceil(n / k);
  const jobs = [];
  for (let i = 0; i < k; i++) { const a = from + i * per, b = Math.min(from + n, a + per); if (a >= b) continue;
    jobs.push(new Promise((ok, no) => cp.execFile(process.execPath, [__filename, '--chunk', a, b, JSON.stringify(patch || {})], { maxBuffer: 1 << 28, encoding: 'utf8' },
      (e, out) => e ? no(e) : ok(JSON.parse(out))))) }
  return Promise.all(jobs).then(parts => [].concat(...parts));
}
function report(r, ctx) {
  const n = r.length, cnt = f => r.filter(f).length, cls = JSON.parse(JSON.stringify(vm.runInContext('Object.fromEntries(CB.pool().map(c=>[c.key,CB.powerClass(c)]))', ctx)));
  const wr = {}, cw = {};
  for (const m of r) { if (m.win < 0) continue; for (const sd of [0, 1]) for (const k of new Set(m.d[sd])) {
    (wr[k] = wr[k] || [0, 0])[1]++; (cw[cls[k]] = cw[cls[k]] || [0, 0])[1]++; if (m.win === sd) { wr[k][0]++; cw[cls[k]][0]++ } } }
  const cards = Object.entries(wr).map(([k, [w, g]]) => ({ k, wr: w / g, g })).sort((a, b) => b.wr - a.wr);
  return { n, side0: cnt(m => m.win === 0) / n, draws: cnt(m => m.win < 0) / n, keep: cnt(m => m.why === 'keep') / n, ot: cnt(m => m.ot) / n,
    len: r.reduce((s, m) => s + m.t, 0) / n, fell: r.reduce((s, m) => s + m.fell, 0) / n,
    classes: Object.fromEntries(Object.entries(cw).map(([c, [w, g]]) => [c, w / g])), cards,
    spread: Math.sqrt(cards.reduce((s, c) => s + (c.wr - .5) ** 2, 0) / cards.length) };
}
module.exports = { measureAll, load, SRC, simulateMany, report };

function fit() {
  const file = path.join(__dirname, '..', 'js', 'cards.js');
  let cal = {};
  for (let pass = 0; pass < 6; pass++) {
    const ctx = load(); vm.runInContext(`(()=>{const C=CB.CAL;for(const k in C)delete C[k];Object.assign(C,${JSON.stringify(cal)});CB.refresh()})()`, ctx);
    const M = vm.runInContext(SRC, ctx);
    let worst = 0;
    for (const k of M.keys) { const r = M.measure(k, 1), old = cal[k] || 1, ratio = r.power / r.target; worst = Math.max(worst, Math.abs(ratio - 1));
      cal[k] = Math.min(3, Math.max(.4, Math.round(old / Math.pow(ratio, pass < 3 ? .9 : .6) * 100) / 100)) }
    console.log(`pass ${pass + 1}: worst card ${(worst * 100).toFixed(0)}% off its target`);
  }
  for (const k in cal) if (cal[k] === 1) delete cal[k];
  // creatures are written out by hand in makeTroops(): fold their multiplier into their own health and damage
  let src = fs.readFileSync(file, 'utf8');
  const a = src.indexOf('function makeTroops()'), b = src.indexOf('function makeCard(');
  let body = src.slice(a, b);
  for (const k of Object.keys(cal)) {
    const i = body.indexOf(`troop({key:'${k}'`); if (i < 0) continue;
    let j = body.indexOf('troop({key:', i + 5); if (j < 0) j = body.length;
    const m = cal[k], seg = body.slice(i, j)
      .replace(/\bhp:(\d+)/g, (_, v) => 'hp:' + Math.round(v * m / 10) * 10)
      .replace(/\bdmg:(\d+)/g, (_, v) => 'dmg:' + Math.round(v * m));
    body = body.slice(0, i) + seg + body.slice(j); delete cal[k];
  }
  src = src.slice(0, a) + body + src.slice(b);
  const keys = Object.keys(cal).sort(), lines = [];
  for (let i = 0; i < keys.length; i += 8) lines.push('  ' + keys.slice(i, i + 8).map(k => `${k}:${cal[k]}`).join(','));
  src = src.replace(/\/\/ CAL-BEGIN\n[\s\S]*?\/\/ CAL-END/, `// CAL-BEGIN\nconst CAL={\n${lines.join(',\n')}};\n// CAL-END`);
  fs.writeFileSync(file, src);
  console.log(`wrote ${keys.length} hero multipliers to js/cards.js and folded the rest into the creature stats`);
}

// --tune N: play N simulated matches, nudge TUNE for every card whose deck win rate is clearly off 50%
// (about 0.6 points of win rate per 1% of power, so a 60% card gets roughly 12% less), then refit CAL.
async function tune(n, rounds) {
  const file = path.join(__dirname, '..', 'js', 'cards.js');
  for (let r = 0; r < rounds; r++) {
    const ctx = load(), R = report(await simulateMany(n), ctx);
    const T = JSON.parse(JSON.stringify(vm.runInContext('CB.TUNE', ctx)));
    for (const c of R.cards) { if (Math.abs(c.wr - .5) < .03) continue;   // spells: TUNE scales their damage
      T[c.k] = Math.min(1.3, Math.max(.7, Math.round((T[c.k] || 1) * Math.exp(-(c.wr - .5) * 1.4) * 100) / 100)) }
    for (const k in T) if (T[k] === 1) delete T[k];
    const keys = Object.keys(T).sort(), lines = [];
    for (let i = 0; i < keys.length; i += 8) lines.push('  ' + keys.slice(i, i + 8).map(k => `${k}:${T[k]}`).join(','));
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/\/\/ TUNE-BEGIN\n[\s\S]*?\/\/ TUNE-END/, `// TUNE-BEGIN\nconst TUNE={\n${lines.join(',\n')}};\n// TUNE-END`));
    console.log(`round ${r + 1}: spread ${(R.spread * 100).toFixed(1)}%, classes ${Object.entries(R.classes).map(([c, v]) => c + ' ' + (v * 100).toFixed(0) + '%').join(', ')}`);
    fit();
  }
}

if (require.main === module) {
  const ti = process.argv.indexOf('--tune');
  if (ti > 0) { tune(+process.argv[ti + 1] || 2400, +process.argv[ti + 2] || 1); return }
  const ai = process.argv.indexOf('--chunk');
  if (ai > 0) { process.stdout.write(JSON.stringify(simChunk(+process.argv[ai + 1], +process.argv[ai + 2], JSON.parse(process.argv[ai + 3] || '{}')))); return }
  if (process.argv.includes('--fit')) { fit(); return }
  const si = process.argv.indexOf('--sim');
  if (si > 0) { simulateMany(+process.argv[si + 1] || 400).then(r => { const R = report(r, load()), pc = v => (v * 100).toFixed(0) + '%';
    console.log(`${R.n} matches: bottom side wins ${pc(R.side0)}, draws ${pc(R.draws)}, keep falls ${pc(R.keep)}, overtime ${pc(R.ot)}, ${R.len.toFixed(0)} s long, ${R.fell.toFixed(2)} spires fall`);
    console.log('classes: ' + Object.entries(R.classes).map(([c, v]) => c + ' ' + pc(v)).join(', '));
    console.log('best:  ' + R.cards.slice(0, 8).map(c => c.k + ' ' + pc(c.wr)).join(', '));
    console.log('worst: ' + R.cards.slice(-8).map(c => c.k + ' ' + pc(c.wr)).join(', '));
    console.log('card win-rate spread (sd): ' + (R.spread * 100).toFixed(1) + '%') }); return }
  const rows = measureAll(1);
  if (process.argv.includes('--json')) { console.log(JSON.stringify(rows, null, 1)); return }
  const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
  console.log(pad('card', 16) + pad('cls', 9) + lpad('cost', 5) + lpad('hp', 7) + lpad('life', 6) + lpad('dps', 6) + lpad('bdps', 6) + lpad('power', 7) + lpad('target', 7) + lpad('ratio', 7));
  for (const r of rows.sort((a, b) => a.power / a.target - b.power / b.target))
    console.log(pad(r.key, 16) + pad(r.cls, 9) + lpad(r.cost, 5) + lpad(r.hp, 7) + lpad(r.life, 6) + lpad(r.dps, 6) + lpad(r.bdps, 6) + lpad(r.power, 7) + lpad(r.target, 7) + lpad((r.power / r.target).toFixed(2), 7));
}
