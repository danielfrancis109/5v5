// ===== Ascent Arena — goals between matches: the Ascent (ten levels), daily missions and achievements =====
// Rules and markup only, no DOM access: meta.js keeps the state in the profile, feeds it each finished game and puts the markup on screen.
//  - The Ascent is the free reward track: ten levels, each with one goal, paying coins and a title. Each level counts its own
//    goal from the moment you reach it, and one game moves you up at most one level.
//  - Daily missions: three small goals a day, picked from the date, coins for each and a bonus for all three.
//  - Achievements: lifetime milestones, each paid once.
// A finished game is one event: {game (a battle: Classic, duel, brawl, custom or online), win, td (takedowns), towers (enemy
// towers destroyed by your team), hero, role, mvp, mast (mastery points earned), mastMax (best mastery on any hero), five (5v5),
// wt (a War Table game), wttop (finished in its top half), wtwin}.
const ASCENT_LEVELS=[
  {n:'Recruit',   goal:'Finish a battle',                           k:'game', need:1,   coins:100},
  {n:'Squire',    goal:'Score 5 takedowns (kills or assists)',      k:'td',   need:5,   coins:150},
  {n:'Skirmisher',goal:'Win 2 battles',                             k:'win',  need:2,   coins:200},
  {n:'Strategist',goal:'Finish a War Table game in the top half',   k:'wttop',need:1,   coins:250},
  {n:'Vanguard',  goal:'Help destroy 5 enemy towers',               k:'tower',need:5,   coins:300},
  {n:'Champion',  goal:'Battle with 3 different heroes',            k:'hero', need:3,   coins:350},
  {n:'Warlord',   goal:'Be the MVP of a battle',                    k:'mvp',  need:1,   coins:400},
  {n:'Master',    goal:'Earn 150 hero mastery points',              k:'mast', need:150, coins:500},
  {n:'Conqueror', goal:'Win 4 battles',                             k:'win',  need:4,   coins:600},
  {n:'Ascended',  goal:'Win a 5v5 battle with 10 or more takedowns',k:'ace',  need:1,   coins:1000}];
const ASCENT_TIERS=[['Bronze','#f0b478','#8a4f22'],['Silver','#eef2f7','#6f7a8a'],['Gold','#ffe08a','#a8661a'],['Ascended','#f1d4ff','#6b3fa0']];
// the pool the three daily missions are drawn from; no two of a day share a kind
const DAILY_POOL=[
  {id:'play2', goal:'Finish 2 battles',              k:'game', need:2, coins:60},
  {id:'win1',  goal:'Win a battle',                  k:'win',  need:1, coins:80},
  {id:'td10',  goal:'Score 10 takedowns',            k:'td',   need:10,coins:80},
  {id:'tow3',  goal:'Help destroy 3 enemy towers',   k:'tower',need:3, coins:70},
  {id:'wt1',   goal:'Play a War Table game',         k:'wt',   need:1, coins:60},
  {id:'mast40',goal:'Earn 40 hero mastery points',   k:'mast', need:40,coins:70},
  {id:'tank',  goal:'Finish a battle as a Tank',     k:'role', role:'Tank',    need:1,coins:60},
  {id:'mage',  goal:'Finish a battle as a Mage',     k:'role', role:'Mage',    need:1,coins:60},
  {id:'mark',  goal:'Finish a battle as a Marksman', k:'role', role:'Marksman',need:1,coins:60},
  {id:'supp',  goal:'Finish a battle as a Support',  k:'role', role:'Support', need:1,coins:60},
  {id:'assn',  goal:'Finish a battle as an Assassin',k:'role', role:'Assassin',need:1,coins:60},
  {id:'figh',  goal:'Finish a battle as a Fighter',  k:'role', role:'Fighter', need:1,coins:60}];
const DAILY_BONUS=100;
// lifetime milestones: t = the running total they read, or a check on the whole state
const ACHIEVEMENTS=[
  {id:'firstwin',n:'First Victory', goal:'Win your first battle',             t:'win',  need:1,  coins:100,ic:'crown'},
  {id:'vet',     n:'Veteran',       goal:'Finish 25 battles',                 t:'game', need:25, coins:300,ic:'flag'},
  {id:'unstop',  n:'Unstoppable',   goal:'Win 10 battles',                    t:'win',  need:10, coins:400,ic:'crown'},
  {id:'war',     n:'Warmonger',     goal:'Score 100 takedowns',               t:'td',   need:100,coins:300,ic:'swords'},
  {id:'siege',   n:'Siege Breaker', goal:'Help destroy 25 enemy towers',      t:'tower',need:25, coins:300,ic:'tower'},
  {id:'star',    n:'Star Player',   goal:'Be MVP of 5 battles',               t:'mvp',  need:5,  coins:400,ic:'star'},
  {id:'versa',   n:'Versatile',     goal:'Battle with 10 different heroes',   t:'heroes',need:10,coins:300,ic:'mask'},
  {id:'devoted', n:'Devoted',       goal:'Reach Master mastery with a hero',  t:'mastMax',need:300,coins:400,ic:'book'},
  {id:'table',   n:'Table Master',  goal:'Win a War Table game',              t:'wtwin',need:1,  coins:300,ic:'table'},
  {id:'daily',   n:'Daily Grind',   goal:'Complete 10 daily missions',        t:'daily',need:10, coins:300,ic:'sun'},
  {id:'summit',  n:'Summit',        goal:'Finish all ten Ascent levels',      t:'asc',  need:10, coins:500,ic:'peak'}];
const ACH_ICON={
  crown:'<path d="M10 27h20l2-12-6 5-6-9-6 9-6-5z"/>',
  flag:'<path d="M13 10v21M13 11h14l-3 4 3 4H13"/>',
  swords:'<path d="M11 11l14 14M29 11 15 25M11 25l4 4M29 25l-4 4"/>',
  tower:'<path d="M13 30V15h14v15zM12 15v-4h3v2h3v-2h4v2h3v-2h3v4"/>',
  star:'<path d="M20 9l3.2 7 7.4.6-5.6 5 1.7 7.3L20 25l-6.7 3.9 1.7-7.3-5.6-5 7.4-.6z"/>',
  mask:'<path d="M11 14c3-2 15-2 18 0 0 9-4 15-9 15s-9-6-9-15zM15 19h3M22 19h3"/>',
  book:'<path d="M11 12h8c1 0 1 1 1 2v15c0-1-1-2-2-2h-7zM29 12h-8c-1 0-1 1-1 2v15c0-1 1-2 2-2h7z"/>',
  table:'<path d="M10 17h20v4H10zM13 21v8M27 21v8M15 13h3v4h-3zM22 12h3v5h-3z"/>',
  sun:'<circle cx="20" cy="20" r="5"/><path d="M20 9v3M20 28v3M9 20h3M28 20h3M12 12l2 2M26 26l2 2M12 28l2-2M26 14l2-2"/>',
  peak:'<path d="M9 29l8-14 4 6 3-4 7 12zM17 15l2 3"/>'};
const Ascent={
  LEVELS:ASCENT_LEVELS,MAX:ASCENT_LEVELS.length,DAILY:DAILY_POOL,BONUS:DAILY_BONUS,ACH:ACHIEVEMENTS,
  ROMAN:['I','II','III','IV','V','VI','VII','VIII','IX','X'],
  tier(i){return ASCENT_TIERS[i>=9?3:i>=6?2:i>=3?1:0]},
  // ---------- the ten levels ----------
  // the stored state, made safe whatever localStorage held: done = levels finished (0-10), p = progress on the next one
  norm(s){s=s&&typeof s==='object'?s:{};const done=Math.max(0,Math.min(this.MAX,s.done|0)),L=this.LEVELS[done];
    const heroes=Array.isArray(s.heroes)?s.heroes.filter(k=>typeof k==='string').slice(0,8):[];
    let p=Math.max(0,+s.p||0);if(!L)p=0;else if(L.k==='hero')p=heroes.length;else p=Math.min(p,L.need-1);
    return{done,p:Math.floor(p),heroes:L&&L.k==='hero'?heroes:[]}},
  cur(s){return this.LEVELS[s.done]||null},
  title(s){return s&&s.done?this.LEVELS[Math.min(this.MAX,s.done)-1].n:''},
  // what one finished game adds to a goal of kind k (seen: heroes already counted for a 'hero' goal)
  gain(k,ev,seen,role){ev=ev||{};switch(k){
    case'game':return ev.game?1:0;
    case'td':return ev.game?Math.max(0,ev.td|0):0;
    case'win':return ev.game&&ev.win?1:0;
    case'wt':return ev.wt?1:0;
    case'wttop':return ev.wt&&ev.wttop?1:0;
    case'tower':return ev.game?Math.max(0,ev.towers|0):0;
    case'hero':return ev.game&&ev.hero&&!(seen||[]).includes(ev.hero)?1:0;
    case'role':return ev.game&&ev.role===role?1:0;
    case'mvp':return ev.game&&ev.mvp?1:0;
    case'mast':return ev.game?Math.max(0,ev.mast|0):0;
    case'ace':return ev.game&&ev.win&&ev.five&&(ev.td|0)>=10?1:0}return 0},
  // returns {s (new state), gained, up: the level finished by this game or null}
  apply(s0,ev){const s=this.norm(s0),L=this.cur(s);if(!L)return{s,gained:0,up:null};
    const g=this.gain(L.k,ev,s.heroes);if(L.k==='hero'&&g)s.heroes.push(ev.hero);s.p=Math.min(L.need,s.p+g);
    if(s.p<L.need)return{s,gained:g,up:null};
    const i=s.done;s.done++;s.p=0;s.heroes=[];return{s,gained:g,up:{i,n:L.n,coins:L.coins}}},
  // ---------- daily missions ----------
  // three missions for a day ('YYYY-MM-DD'), the same for everyone on that date
  pick(day){let h=2166136261;for(const c of String(day))h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;
    const rnd=()=>{h=Math.imul(h^h>>>15,0x2c1b3c6d)>>>0;h=(h+0x6D2B79F5)>>>0;return(h>>>8)/16777216};
    const pool=this.DAILY.slice(),out=[],kinds=new Set();while(out.length<3&&pool.length){const m=pool.splice(rnd()*pool.length|0,1)[0];if(kinds.has(m.k))continue;kinds.add(m.k);out.push(m.id)}return out},
  dnorm(d,day){d=d&&typeof d==='object'?d:{};if(d.day!==day||!Array.isArray(d.ids)||d.ids.length!==3||d.ids.some(id=>!this.DAILY.find(m=>m.id===id)))return{day,ids:this.pick(day),p:[0,0,0],bonus:false};
    const p=[0,1,2].map(i=>{const m=this.DAILY.find(x=>x.id===d.ids[i]);return Math.max(0,Math.min(m.need,Math.floor(+(d.p&&d.p[i])||0)))});return{day,ids:d.ids.slice(),p,bonus:!!d.bonus}},
  dlist(d){return d.ids.map((id,i)=>{const m=this.DAILY.find(x=>x.id===id);return{...m,p:d.p[i],done:d.p[i]>=m.need}})},
  // returns {d, done: missions finished by this game, bonus: true when this game finished the third}
  daily(d0,ev,day){const d=this.dnorm(d0,day),done=[];d.ids.forEach((id,i)=>{const m=this.DAILY.find(x=>x.id===id);if(d.p[i]>=m.need)return;
      d.p[i]=Math.min(m.need,d.p[i]+this.gain(m.k,ev,null,m.role));if(d.p[i]>=m.need)done.push(m)});
    let bonus=false;if(!d.bonus&&this.dlist(d).every(m=>m.done)){d.bonus=bonus=true}return{d,done,bonus}},
  // ---------- achievements ----------
  anorm(a){a=a&&typeof a==='object'?a:{};const t=a.tot&&typeof a.tot==='object'?a.tot:{},tot={};
    for(const k of['game','win','td','tower','mvp','wtwin','daily'])tot[k]=Math.max(0,Math.floor(+t[k]||0));tot.mastMax=Math.max(0,Math.floor(+t.mastMax||0));
    return{tot,heroes:Array.isArray(a.heroes)?[...new Set(a.heroes.filter(k=>typeof k==='string'))]:[],got:Array.isArray(a.got)?a.got.filter(id=>this.ACH.some(x=>x.id===id)):[]}},
  aval(a,ach,ascDone){return ach.t==='heroes'?a.heroes.length:ach.t==='asc'?ascDone:a.tot[ach.t]||0},
  // returns {a, got: achievements earned now}; dailyDone: missions finished by this game, ascDone: Ascent levels finished
  ach(a0,ev,dailyDone,ascDone){const a=this.anorm(a0),t=a.tot;ev=ev||{};
    if(ev.game){t.game++;if(ev.win)t.win++;t.td+=Math.max(0,ev.td|0);t.tower+=Math.max(0,ev.towers|0);if(ev.mvp)t.mvp++;if(ev.hero&&!a.heroes.includes(ev.hero))a.heroes.push(ev.hero)}
    if(ev.wt&&ev.wtwin)t.wtwin++;t.daily+=dailyDone|0;t.mastMax=Math.max(t.mastMax,ev.mastMax|0);
    const got=this.ACH.filter(x=>!a.got.includes(x.id)&&this.aval(a,x,ascDone)>=x.need);for(const x of got)a.got.push(x.id);return{a,got}},
  // ---------- one finished game for all three, and the coins it pays ----------
  // st: {asc, daily, ach} as stored; day: today's date. Returns {st, asc, daily, ach, coins}
  record(st0,ev,day){st0=st0&&typeof st0==='object'?st0:{};
    const asc=this.apply(st0.asc,ev),daily=this.daily(st0.daily,ev,day),ach=this.ach(st0.ach,ev,daily.done.length,asc.s.done);
    const coins=(asc.up?asc.up.coins:0)+daily.done.reduce((s,m)=>s+m.coins,0)+(daily.bonus?this.BONUS:0)+ach.got.reduce((s,x)=>s+x.coins,0);
    return{st:{asc:asc.s,daily:daily.d,ach:ach.a},asc,daily,ach,coins}},
  // ---------- markup ----------
  crest(i,state,size){const [,hi,lo]=this.tier(i),sz=size||40,on=state!=='locked',top=i>=9;
    return`<svg class="acr${top&&on?' top':''}${on?'':' lk'}" viewBox="0 0 40 44" width="${sz}" height="${Math.round(sz*1.1)}" aria-hidden="true">`+
      `<path d="M20 2 37 8v13c0 10-7 17-17 21C10 38 3 31 3 21V8z" fill="${on?lo:'#2a2622'}" stroke="${on?hi:'#5a5248'}" stroke-width="2"/>`+
      `<path d="M20 6 33 11v10c0 8-5.5 13.6-13 17-7.5-3.4-13-9-13-17V11z" fill="${on?hi:'#3a342e'}" opacity="${on?.28:.6}"/>`+
      (top&&on?`<path d="M12 9l3 3 5-6 5 6 3-3v5H12z" fill="#ffe08a" stroke="#6b3fa0" stroke-width=".8"/>`:'')+
      `<text x="20" y="${top&&on?31:28}" text-anchor="middle" font-family="Cinzel,serif" font-weight="900" font-size="${this.ROMAN[i].length>2?11:13}" fill="${on?'#fff8e8':'#8a8072'}" stroke="${on?'rgba(0,0,0,.55)':'none'}" stroke-width=".6">${this.ROMAN[i]}</text></svg>`},
  medal(x,on,size){const sz=size||40;
    return`<svg class="amd${on?'':' lk'}" viewBox="0 0 40 40" width="${sz}" height="${sz}" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="${on?'#6a4314':'#24201c'}" stroke="${on?'#ffd36a':'#544b40'}" stroke-width="2"/>`+
      `<circle cx="20" cy="20" r="14.5" fill="none" stroke="${on?'rgba(255,224,138,.45)':'rgba(255,255,255,.08)'}" stroke-width="1" stroke-dasharray="2 2"/>`+
      `<g fill="none" stroke="${on?'#fff1c8':'#7d7366'}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${ACH_ICON[x.ic]||''}</g></svg>`},
  bar(p,need,big){return`<i class="ascb${big?' big':''}"><i style="width:${Math.min(100,p/need*100).toFixed(1)}%"></i></i>`},
  // the lobby button: crest, level, goal, bar, and how many daily missions are done today
  lobbyHTML(st,day){const s=this.norm(st&&st.asc),L=this.cur(s),d=this.dnorm(st&&st.daily,day),dn=this.dlist(d).filter(m=>m.done).length;
    const dl=`<em class="ascd${dn>=3?' all':''}">Daily ${dn}/3</em>`;
    if(!L)return`${this.crest(9,'done',30)}<span class="ascx"><b>Ascended ${dl}</b><span>All 10 levels done</span>${this.bar(1,1)}</span>`;
    return`${this.crest(s.done,'now',30)}<span class="ascx"><b>Ascent ${s.done+1}/${this.MAX} ${dl}</b><span>${L.goal} · ${s.p}/${L.need}</span>${this.bar(s.p,L.need)}</span>`},
  // the Ascent screen; tab: 'track', 'daily' or 'ach'
  pageHTML(st,tab,day){st=st||{};tab=tab==='daily'||tab==='ach'?tab:'track';const s=this.norm(st.asc),d=this.dnorm(st.daily,day),a=this.anorm(st.ach);
    const ml=this.dlist(d),dn=ml.filter(m=>m.done).length,an=this.ACH.filter(x=>a.got.includes(x.id)).length;
    const tabs=`<div class="asctabs" role="tablist">${[['track','Ascent',`${s.done}/${this.MAX}`],['daily','Daily',`${dn}/3`],['ach','Achievements',`${an}/${this.ACH.length}`]].map(([k,n,c])=>`<button type="button" role="tab" aria-selected="${k===tab}" class="${k===tab?'on':''}" data-asctab="${k}">${n}<small>${c}</small></button>`).join('')}</div>`;
    let body;
    if(tab==='track'){const L=this.cur(s),total=this.LEVELS.reduce((x,l)=>x+l.coins,0);
      const head=L?`<div class="asch">${this.crest(s.done,'now',64)}<div><small>Level ${s.done+1} of ${this.MAX}</small><b>${L.n}</b><span>${L.goal}</span>${this.bar(s.p,L.need,1)}<small>${s.p} / ${L.need} · Reward: ${L.coins} coins and the title ${L.n}</small></div></div>`
        :`<div class="asch done">${this.crest(9,'done',64)}<div><small>All ${this.MAX} levels done</small><b>Ascended</b><span>You climbed the whole Ascent and earned ${total} coins on the way.</span></div></div>`;
      const rows=this.LEVELS.map((l,i)=>{const sti=i<s.done?'done':i===s.done?'now':'locked';
        return`<li class="ascr ${sti}">${this.crest(i,sti,40)}<div class="asct"><b>${l.n}<small>${this.tier(i)[0]}</small></b><span>${l.goal}</span>${sti==='now'?this.bar(s.p,l.need):''}</div>`+
          `<div class="ascw"><span>+${l.coins}</span><small>${sti==='done'?'Earned':sti==='now'?`${s.p} / ${l.need}`:'Locked'}</small></div></li>`}).join('');
      body=`${head}<p class="nx">The Ascent is your free reward track. Each level has one goal; reach it for coins and a new title on your profile, and the next goal starts counting. Battles are Classic, duel, brawl, custom and online matches.</p><ol class="ascl">${rows}</ol>`}
    else if(tab==='daily'){
      body=`<p class="nx">Three new missions every day. Finish all three for a ${this.BONUS} coin bonus.</p><ol class="ascl">${ml.map(m=>`<li class="ascr ${m.done?'done':'now'}"><span class="ascdi${m.done?' ok':''}" aria-hidden="true">${m.done?'✓':''}</span><div class="asct"><b>${m.goal}</b>${this.bar(m.p,m.need)}</div><div class="ascw"><span>+${m.coins}</span><small>${m.done?'Done':`${m.p} / ${m.need}`}</small></div></li>`).join('')}
        <li class="ascr ${d.bonus?'done':'locked'}"><span class="ascdi${d.bonus?' ok':''}" aria-hidden="true">${d.bonus?'✓':'3'}</span><div class="asct"><b>All three done</b><span>Daily bonus</span></div><div class="ascw"><span>+${this.BONUS}</span><small>${d.bonus?'Earned':`${dn} / 3`}</small></div></li></ol><p class="nx">New missions arrive at midnight.</p>`}
    else{body=`<p class="nx">Milestones over all your games, each paid once.</p><div class="achg">${this.ACH.map(x=>{const on=a.got.includes(x.id),v=Math.min(x.need,this.aval(a,x,s.done));
        return`<div class="achc${on?' on':''}">${this.medal(x,on,44)}<div><b>${x.n}</b><span>${x.goal}</span>${on?'':this.bar(v,x.need)}<small>${on?'Earned':`${v} / ${x.need}`} · +${x.coins}</small></div></div>`}).join('')}</div>`}
    return tabs+body},
  // lines for the post-match screen (r: what record() returned)
  matchHTML(r){if(!r)return'';const s=r.asc.s,L=this.cur(s),out=[];
    if(r.asc.up)out.push(`<button class="ascm up" type="button" data-asc="track">${this.crest(r.asc.up.i,'done',26)}<span>Ascent level ${r.asc.up.i+1} done: <b>${r.asc.up.n}</b> · +${r.asc.up.coins} coins</span></button>`);
    else if(L)out.push(`<button class="ascm" type="button" data-asc="track">${this.crest(s.done,'now',26)}<span>Ascent ${s.done+1}: ${L.goal} · <b>${s.p}/${L.need}</b>${r.asc.gained?` (+${r.asc.gained})`:''}</span></button>`);
    for(const m of r.daily.done)out.push(`<button class="ascm up" type="button" data-asc="daily"><span class="ascdi ok" aria-hidden="true">✓</span><span>Daily mission: ${m.goal} · +${m.coins} coins</span></button>`);
    if(r.daily.bonus)out.push(`<button class="ascm up" type="button" data-asc="daily"><span class="ascdi ok" aria-hidden="true">✓</span><span>All three daily missions · +${this.BONUS} coins</span></button>`);
    for(const x of r.ach.got)out.push(`<button class="ascm up" type="button" data-asc="ach">${this.medal(x,true,26)}<span>Achievement: <b>${x.n}</b> · +${x.coins} coins</span></button>`);
    return`<div class="ascms">${out.join('')}</div>`}};
if(typeof window!=='undefined')window.Ascent=Ascent;
