// ===== Ascent Arena — map systems: fog of war, day/night, wards, siege beast, match modes =====
// Loaded after combat.js, before ui.js.
G.fog=true;G.nightOn=true;G.night=0;G.speedMul=1;

// ---------- fog of war (#9) and day/night (#14) ----------
const SIGHT={hero:430,minion:320,tower:440,ward:380};
function sightR(u){return(SIGHT[u.kind]||0)*(1-.28*G.night)}
function seeOK(u){if(!G.fog||!G.me)return true;const T=G.me.team;return u.team===T||u.kind==='tower'||!!(u.seen&&u.seen[T])}
function computeSight(){if(!G.fog){for(const h of G.units)h.seen=[true,true];return}
  for(let T=0;T<2;T++){const V=G.units.filter(u=>!u.dead&&u.team===T&&SIGHT[u.kind]).map(u=>[u.x,u.y,sightR(u)**2]);const F=FOUNT[T];V.push([F[0],F[1],600*600]);
    for(const u of G.units){if(u.team===T||u.dead)continue;if(!u.seen)u.seen=[false,false];let s=false;for(const[x,y,r2]of V){const dx=u.x-x,dy=u.y-y;if(dx*dx+dy*dy<r2){s=true;break}}u.seen[T]=s}}
  for(const h of G.units)if(h.kind==='hero'&&!h.dead&&h.seen&&!h.seen[1-h.team])h.vis=false}
HOOK.update.push(dt=>{if(G.mode==='sim')return;
  if(G.nightOn&&G.mode==='classic'){const ph=G.T%210,want=ph>140?1:0,was=G.night>.5;G.night+=Math.sign(want-G.night)*Math.min(Math.abs(want-G.night),dt/6);const now=G.night>.5;if(was!==now)UI.banner(now?'Night falls: vision shrinks':'Dawn breaks')}else G.night=0;
  computeSight()});
const fogc=document.createElement('canvas'),fg=fogc.getContext('2d');
HOOK.world.unshift((L,R,Tp,B)=>{const me=G.me;if(!me)return;const ww=innerWidth/G.sc,wh=innerHeight/G.sc,q=1/6,x0=G.camX,y0=G.camY;
  if(G.night>0){cx.fillStyle=`rgba(12,20,60,${.32*G.night})`;cx.fillRect(x0-50,y0-50,ww+100,wh+100)}
  if(!G.fog)return;const w=Math.ceil(ww*q),h=Math.ceil(wh*q);if(fogc.width!==w||fogc.height!==h){fogc.width=w;fogc.height=h}
  fg.globalCompositeOperation='source-over';fg.clearRect(0,0,w,h);fg.fillStyle=`rgba(6,8,18,${.5+.18*G.night})`;fg.fillRect(0,0,w,h);fg.globalCompositeOperation='destination-out';
  const V=G.units.filter(u=>!u.dead&&u.team===me.team&&SIGHT[u.kind]).map(u=>[u.x,u.y,sightR(u)]);V.push([...FOUNT[me.team],600]);
  for(const[x,y,r]of V){if(x+r<x0||x-r>x0+ww||y+r<y0||y-r>y0+wh)continue;const X=(x-x0)*q,Y=(y-y0)*q,Rr=r*q,g=fg.createRadialGradient(X,Y,Rr*.7,X,Y,Rr);g.addColorStop(0,'#000');g.addColorStop(1,'rgba(0,0,0,0)');fg.fillStyle=g;fg.beginPath();fg.arc(X,Y,Rr,0,7);fg.fill()}
  cx.imageSmoothingEnabled=true;cx.drawImage(fogc,x0,y0,w/q,h/q)});

// ---------- wards (#11) ----------
function placeWard(h,x,y){if(h.wardCh<=0)return false;h.wardCh--;G.units.push({kind:'ward',team:h.team,x,y,r:10,hp:3,maxHp:3,life:90,vis:false,owner:h});UI.flashFor(h,'Ward placed','ping');return true}
{const _h=hurt;hurt=function(src,t,a,atk){if(t&&t.kind==='ward'){if(t.reveal)return;if(!t.dead&&src.kind==='hero'){t.hp--;burst(t.x,t.y,'#ffffff',4,80);if(t.hp<=0){t.dead=true;UI.flashFor(src,'Ward destroyed')}}return}return _h(src,t,a,atk)}}
HOOK.update.push(dt=>{for(const h of G.units){if(h.kind!=='hero')continue;if(h.wardCh==null){h.wardCh=2;h.wardRe=0}if(h.wardCh<2){h.wardRe+=dt;if(h.wardRe>=45){h.wardRe=0;h.wardCh++}}
    if(h.ai&&!h.dead&&h.wardCh>0&&(h.lane==='jungle'||h.H.role==='Support')&&riverD(h.x,h.y)<160&&!G.units.some(w=>w.kind==='ward'&&!w.dead&&w.team===h.team&&dist(w,h)<500))placeWard(h,h.x,h.y)}
  for(const w of G.units)if(w.kind==='ward'&&!w.dead){w.life-=dt;if(w.life<=0)w.dead=true;if(w.reveal){w.vis=false;continue}w.vis=G.units.some(o=>o.kind==='hero'&&!o.dead&&o.team!==w.team&&dist(o,w)<150)}});
// Bush tips sway every frame. A hero inside tints the bush, but only for the local team or someone already visible.
HOOK.ground.push((L,R,Tp,B)=>{if(!G.me)return;const g=cx,Tm=G.T,snow=ENV.theme==='snow';
  for(const b of BUSHES){if(b.x<L-b.r||b.x>R+b.r||b.y<Tp-b.r||b.y>B+b.r)continue;
    const sway=Math.sin(Tm*2.3+b.x*.01)*2.4;g.save();g.globalAlpha=.62;
    for(let i=0;i<5;i++){const a=-2.4+i*.95,rr=b.r*(.78+(i%2)*.06),x=b.x+Math.cos(a)*rr+sway*(i-2)*.4,y=b.y+Math.sin(a)*rr*.42-b.r*.22;
      g.fillStyle=snow?'#f4f8fc':i%2?'#d5ee8a':'#8fbf52';g.beginPath();g.ellipse(x,y,b.r*.11,b.r*.055,a*.4+sway*.02,0,7);g.fill()}
    let tint=null;for(const h of G.units){if(h.kind!=='hero'||h.dead||Math.hypot(h.x-b.x,h.y-b.y)>=b.r)continue;
      if(h!==G.me&&h.team!==G.me.team&&!h.vis)continue;tint=TC[h.team];if(h===G.me)break}
    if(tint){g.globalAlpha=.34;g.fillStyle=tint;g.beginPath();g.ellipse(b.x,b.y,b.r*.92,b.r*.58,0,0,7);g.fill();g.globalAlpha=.8;g.strokeStyle=tint;g.lineWidth=2.5;g.stroke()}
    g.restore()}g.globalAlpha=1});
function drawWard(u){const me=G.me;if(u.reveal){if(!me||u.team!==me.team)return;const R=sightR(u);cx.save();cx.globalAlpha=.45;cx.strokeStyle='#ffe08a';cx.lineWidth=2;cx.setLineDash([7,6]);cx.beginPath();cx.arc(u.x,u.y,R,0,7);cx.stroke();cx.setLineDash([]);cx.globalAlpha=.1;cx.fillStyle='#fff4c8';cx.fill();cx.restore();return}if(u.team!==me.team&&!u.vis)return;const c=TC[u.team],p=.6+Math.sin(G.T*4+u.x)*.4;cx.fillStyle='rgba(0,0,0,.35)';cx.beginPath();cx.ellipse(u.x,u.y+6,8,3,0,0,7);cx.fill();
  cx.strokeStyle='#5a4632';cx.lineWidth=3;cx.beginPath();cx.moveTo(u.x,u.y+6);cx.lineTo(u.x,u.y-14);cx.stroke();cx.fillStyle=c;cx.shadowColor=c;cx.shadowBlur=12*p;cx.beginPath();cx.ellipse(u.x,u.y-18,7,5,0,0,7);cx.fill();cx.shadowBlur=0;
  cx.fillStyle='#fff';cx.beginPath();cx.arc(u.x,u.y-18,2.2,0,7);cx.fill();if(u.team===me.team){cx.strokeStyle=c+'33';cx.lineWidth=1;cx.setLineDash([4,6]);cx.beginPath();cx.arc(u.x,u.y,sightR(u),0,7);cx.stroke();cx.setLineDash([])}}
tapHold(document.getElementById('wardB'),e=>{if(!G.running||G.paused||G.me.dead)return;if(!placeWard(G.me,G.me.x+G.me.fx*50,G.me.y+G.me.fy*50))UI.flash('No ward charges: one returns every 45s')},()=>`<b>Ward</b><small>${G.me.wardCh} of 2 charges · one returns every 45s</small><p>Places a glowing eye that lets your team see the area around it for 90 seconds. Enemies only spot it when a hero is right next to it, and 3 hits destroy it.</p><small class="how">Tap to place it where you stand. Keyboard: V.</small>`);
addEventListener('keydown',e=>{if(e.key.toLowerCase()==='v'&&G.running&&!G.paused)placeWard(G.me,G.me.x,G.me.y)});
HOOK.frame.push(()=>{if(!G.running||!G.me)return;const b=document.getElementById('wardB'),me=G.me;b.querySelector('em').textContent=me.wardCh;b.style.setProperty('--p',me.wardCh<2?1-me.wardRe/45:0)});

// ---------- Titan summons a siege beast (#12) ----------
{const _d=die;die=function(t,src){const was=t.dead;_d(t,src);if(!was&&t.kind==='monster'&&t.MK==='titan'&&src.team<2&&G.mode==='classic'){const tm=src.team,lanes=G.lanesOn||LANE_KEYS;
  const k=lanes.map(l=>[l,G.units.filter(u=>u.kind==='tower'&&!u.dead&&u.team!==tm&&u.lane===l).length]).sort((a,b)=>a[1]-b[1])[0][0],path=teamPath(k,tm),hp=5200*(1+G.T/600);
  G.units.push({kind:'minion',siege:true,team:tm,lane:k,path,wi:1,col:TC[tm],x:path[0][0],y:path[0][1],r:28,hp,maxHp:hp,dmg:150,rng:45,spd:45,atkCd:0,as:.55,stunT:0,slowT:0,slow:0});
  UI.teamBanner(tm,'Your Siege Beast marches down '+LANE_N[k].toLowerCase(),'The enemy Siege Beast marches down '+LANE_N[k].toLowerCase())}}}
{const _dm=drawMinion;drawMinion=function(u){if(!u.siege)return _dm(u);const c=TC[u.team],r=u.r,bob=Math.sin(G.T*5)*2,x=u.x,y=u.y-bob;
  cx.fillStyle='rgba(0,0,0,.45)';cx.beginPath();cx.ellipse(u.x,u.y+r*.7,r*1.3,r*.5,0,0,7);cx.fill();const g=cx.createRadialGradient(x-r*.3,y-r*.5,2,x,y,r*1.2);g.addColorStop(0,'#c9c2ad');g.addColorStop(1,'#4a463c');cx.fillStyle=g;
  cx.beginPath();cx.roundRect(x-r,y-r*1.1,r*2,r*1.8,r*.5);cx.fill();cx.strokeStyle=c;cx.lineWidth=3;cx.stroke();cx.fillStyle=c;cx.shadowColor=c;cx.shadowBlur=14;cx.beginPath();cx.arc(x-r*.35,y-r*.5,4,0,7);cx.arc(x+r*.35,y-r*.5,4,0,7);cx.fill();cx.shadowBlur=0;
  cx.fillStyle='#4a463c';cx.fillRect(x-r*1.4,y-r*.4,r*.45,r*1.1);cx.fillRect(x+r*.95,y-r*.4,r*.45,r*1.1);bar(x,y-r*1.4,70,6,u.hp/u.maxHp,c)}}
{const _h2=hurt;hurt=function(src,t,a,atk){if(src&&src.siege&&t&&t.kind==='tower')a*=2.5;return _h2(src,t,a,atk)}}

// ---------- match modes (#13) and map themes (#15) ----------
const MODES={classic:{n:'Classic 5v5',d:'4 lanes, jungle, all objectives.',lanes:null,size:5},duel:{n:'1v1 Duel',d:'One mid lane, one hero each. Pure skill.',lanes:['upm'],size:1},
  brawl:{n:'3v3 Brawl',d:'One lane, random heroes, start at level 4 with 1,200 gold.',lanes:['lom'],size:3},custom:{n:'Custom',d:'Pick team size, lanes, fog, night, speed and map.',lanes:null,size:5}};
const matchOpts={mode:'classic',size:5,lanes:4,fog:true,night:true,speed:1,theme:'summer'};
function setupMatch(o){const M=MODES[o.mode]||MODES.classic,custom=o.mode==='custom';const lanes=custom?LANE_KEYS.slice(0,o.lanes):M.lanes,size=custom?o.size:M.size;
  if(ENV.theme!==o.theme){ENV.theme=o.theme;paintGround()}
  G.lanesOn=lanes;G.fog=o.mode==='duel'?true:custom?o.fog:true;G.nightOn=custom?o.night:o.mode!=='duel';G.speedMul=custom?o.speed:1;G.matchMode=o.mode;
  let hero=o.hero;if(o.mode==='brawl'){const ks=Object.keys(HEROES);hero=ks[Math.random()*ks.length|0]}
  const L=lanes||LANE_KEYS;let lane=o.lane;if(lane!=='jungle'&&!L.includes(lane))lane=L[0];if(lane==='jungle'&&size<5&&!custom)lane=L[0];
  setupWorld('classic',hero,lane);G.matchMode=o.mode;
  if(o.mode!=='classic'){const me=G.me;G.units=G.units.filter(u=>u.kind!=='hero'||u===me);const used=new Set([hero]),pick=()=>{const k=Object.keys(HEROES).filter(x=>!used.has(x)),c=k[Math.random()*k.length|0];used.add(c);return c};
    const roles=size>=5&&L.length>=4?[...L,'jungle']:Array.from({length:size},(_,i)=>custom&&size>L.length&&i===size-1&&size>2?'jungle':L[i%L.length]);
    const mine=[...roles];const mi=mine.indexOf(lane);if(mi>=0)mine.splice(mi,1);else mine.pop();for(let i=0;i<size-1;i++)G.units.push(mkHero(pick(),0,true,mine[i]||L[0]));for(let i=0;i<size;i++)G.units.push(mkHero(pick(),1,true,roles[i]||L[0]));
    if(o.mode==='brawl')for(const h of heroes()){h.gold=1200;h.lv=4;h.sp=3;calc(h);if(h.ai)aiLearn(h);h.hp=h.maxHp;h.sh=h.st.sh;if(h.ai)aiSpend&&(h.pts=3,aiSpend(h));else h.pts=3}}
  return hero}
// lanes you can start in for the picked mode (the Position dropdown in the draft screen)
function lanesAllowed(){const c=matchOpts;if(c.mode==='custom'){const L=LANE_KEYS.slice(0,c.lanes);return c.size>=3?[...L,'jungle']:L}const M=MODES[c.mode]||MODES.classic;return M.lanes?M.lanes.slice():[...LANE_KEYS,'jungle']}
// the setup screen: modes as one segmented strip, every option as a small dropdown (js/fields.js)
function renderModes(rush){const el=document.getElementById('modes'),cu=document.getElementById('custom');if(!el)return;el.hidden=cu.hidden=!!rush;if(rush)return;
  const c=matchOpts,F=FLD,M=MODES[c.mode]||MODES.classic;
  el.innerHTML=F.seg('Game mode',Object.entries(MODES).map(([k,m])=>[k,m.n]),c.mode,k=>`data-mode="${k}"`,'modeseg');
  const ch=(lab,key,vals,fmt)=>F.sel(lab,`data-fopt="${key}"`,vals.map(v=>[v,fmt?fmt(v):v]),c[key]);
  cu.innerHTML=ch('Map','theme',['summer','snow'],v=>v==='snow'?'Winter':'Summer')+(c.mode==='custom'?ch('Team size','size',[1,2,3,4,5],v=>v+'v'+v)+ch('Lanes','lanes',[1,2,3,4],v=>v+(v>1?' lanes':' lane'))+ch('Fog of war','fog',[true,false],v=>v?'On':'Off')+ch('Day and night','night',[true,false],v=>v?'On':'Off')+ch('Game speed','speed',[1,1.5,2],v=>v+'x'):'');
  document.getElementById('lanes').hidden=c.mode==='duel'||c.mode==='brawl';
  document.getElementById('dTitle').textContent=M.n;const sub=document.getElementById('dSub');if(sub)sub.textContent=M.d}
// a change of mode can change the lanes, the hero grid (hidden in Brawl) and the footer, so the whole screen redraws
const refreshSetup=()=>{if(typeof window.renderDraft==='function')window.renderDraft();else renderModes()};
document.addEventListener('click',e=>{const m=e.target.closest('[data-mode]');if(m&&m.closest('#modes')){matchOpts.mode=m.dataset.mode;refreshSetup()}});
document.addEventListener('change',e=>{const s=e.target&&e.target.closest&&e.target.closest('[data-fopt]');if(!s)return;matchOpts[s.dataset.fopt]=FLD.parse(s.value);refreshSetup()});
