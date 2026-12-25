// ===== Ascent Arena — systems: settings, match stats, bounties, targeting, sound =====
// Loaded after engine.js. Wraps engine functions so new rules stay in one place.

// ---------- settings (#37, #45, #50, #40) ----------
const SET_DEF={zoom:1,joyFixed:false,autoAtk:true,fx:'high',cb:false,ui:1,sfx:.7,music:.35,free:false,diff:'normal'};
const SET=Object.assign({},SET_DEF,(()=>{try{return JSON.parse(localStorage.getItem('aa_settings')||'{}')}catch(e){return{}}})());
function saveSet(){try{localStorage.setItem('aa_settings',JSON.stringify(SET))}catch(e){}applySet()}
function applySet(){const cb=SET.cb,old=TC.join();TC[0]=cb?'#2f7fff':'#3d8bff';TC[1]=cb?'#ff9f1c':'#ff4d5e';const ch=old!==TC.join();document.documentElement.style.setProperty('--red',TC[1]);
  document.documentElement.style.setProperty('--ui',SET.ui);if(ch&&typeof paintGround==='function')paintGround();Snd.vol()}

// ---------- sound (#45): everything synthesized with WebAudio, no files ----------
const Snd={ctx:null,sfxG:null,musG:null,last:{},mus:null,
  init(){if(this.ctx)return;try{const C=window.AudioContext||window.webkitAudioContext;this.ctx=new C();this.sfxG=this.ctx.createGain();this.musG=this.ctx.createGain();this.sfxG.connect(this.ctx.destination);this.musG.connect(this.ctx.destination);this.vol()}catch(e){this.ctx=null}},
  vol(){if(!this.ctx)return;this.sfxG.gain.value=SET.sfx*.5;this.musG.gain.value=SET.music*.25},
  noise(d){const c=this.ctx,b=c.createBuffer(1,c.sampleRate*d,c.sampleRate),a=b.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;const s=c.createBufferSource();s.buffer=b;return s},
  env(node,t,a,d,peak){const g=this.ctx.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(peak,t+a);g.gain.exponentialRampToValueAtTime(.0001,t+a+d);node.connect(g);g.connect(this.sfxG);return g},
  tone(f,t,d,type,peak,slide){const o=this.ctx.createOscillator();o.type=type||'sine';o.frequency.setValueAtTime(f,t);if(slide)o.frequency.exponentialRampToValueAtTime(slide,t+d);this.env(o,t,.005,d,peak||.3);o.start(t);o.stop(t+d+.05)},
  hiss(t,d,fq,peak,q){const n=this.noise(d+.05),f=this.ctx.createBiquadFilter();f.type='bandpass';f.frequency.value=fq;f.Q.value=q||1;n.connect(f);this.env(f,t,.004,d,peak||.3);n.start(t)},
  play(k,gap){if(!this.ctx||SET.sfx<=0)return;const now=this.ctx.currentTime;if(this.last[k]&&now-this.last[k]<(gap||.05))return;this.last[k]=now;const t=now+.01;
    switch(k){case'hit':this.hiss(t,.06,1800,.25,2);this.tone(180,t,.05,'square',.06,90);break;
      case'slash':this.hiss(t,.12,2600,.22,.8);break;
      case'shot':this.tone(900,t,.07,'triangle',.12,500);break;
      case'boom':this.hiss(t,.35,300,.5,.6);this.tone(90,t,.3,'sine',.4,40);break;
      case'fin':this.hiss(t,.18,1400,.35,1);this.tone(220,t,.25,'sawtooth',.12,110);this.tone(330,t+.04,.3,'triangle',.12);break;
      case'cast':this.tone(520,t,.15,'triangle',.12,880);break;
      case'lvl':[523,659,784,1047].forEach((f,i)=>this.tone(f,t+i*.07,.18,'triangle',.18));break;
      case'gold':this.tone(1318,t,.08,'square',.06);this.tone(1760,t+.06,.12,'square',.06);break;
      case'death':this.tone(300,t,.5,'sawtooth',.12,70);break;
      case'kill':[392,523,659].forEach((f,i)=>this.tone(f,t+i*.06,.22,'triangle',.16));break;
      case'tower':this.hiss(t,.8,200,.6,.5);this.tone(70,t,.8,'sine',.5,30);break;
      case'crate':this.hiss(t,.1,900,.3,3);this.tone(700,t+.05,.15,'triangle',.15,1400);break;
      case'click':this.tone(1200,t,.03,'square',.05);break;
      case'spell':this.tone(440,t,.3,'sine',.2,1320);this.hiss(t,.2,4000,.12,1);break;
      case'ping':this.tone(988,t,.12,'sine',.2);this.tone(1319,t+.1,.15,'sine',.18);break}},
  // gentle generative music: slow pads in the lobby, pads + soft drum in battle
  music(mode){if(!this.ctx)return;if(this.mus&&this.mus.mode===mode)return;if(this.mus)clearInterval(this.mus.id);const C=this.ctx,chords=mode==='battle'?[[110,165,220],[98,147,196],[87,131,175],[98,147,196]]:[[131,196,262],[117,175,233],[104,156,208],[117,175,233]];let i=0;
    const step=()=>{if(SET.music<=0)return;const t=C.currentTime+.05;for(const f of chords[i%4]){const o=C.createOscillator(),g=C.createGain();o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.18,t+1.2);g.gain.linearRampToValueAtTime(0,t+3.9);o.connect(g);g.connect(this.musG);o.start(t);o.stop(t+4)}
      if(mode==='battle')for(let b=0;b<8;b++){const n=this.noise(.12),f=C.createBiquadFilter(),g=C.createGain();f.type='lowpass';f.frequency.value=180;g.gain.setValueAtTime(b%2?.12:.3,t+b*.5);g.gain.exponentialRampToValueAtTime(.001,t+b*.5+.12);n.connect(f);f.connect(g);g.connect(this.musG);n.start(t+b*.5)}i++};
    step();this.mus={mode,id:setInterval(step,4000)}}};
addEventListener('pointerdown',()=>{Snd.init();if(Snd.ctx&&Snd.ctx.state==='suspended')Snd.ctx.resume();Snd.music(G.running?'battle':'lobby')},{capture:true});
addEventListener('click',e=>{if(e.target.closest('button'))Snd.play('click')},{capture:true});
const near=(x,y)=>G.me&&Math.abs(x-G.me.x)<700&&Math.abs(y-G.me.y)<500;

// ---------- match stats, contributions, death recap log (#29, #30) ----------
function statInit(h){h.k=h.k||0;h.d=h.d||0;h.a=h.a||0;h.streak=h.streak||0;h.contrib=h.contrib||new Map();h.recv=h.recv||[];h.dmgDealt=h.dmgDealt||0}
const _hurt=hurt;
hurt=function(src,t,a,atk){if(!t||t.dead||t.kind==='crate')return _hurt(src,t,a,atk);
  let rec=null;if(t.kind==='hero'){statInit(t);if(src.kind==='hero')t.contrib.set(src,G.T);rec={n:src.kind==='hero'?src.H.name:src.kind==='tower'?'Tower':src.kind==='minion'?'Minions':src.M?src.M.n:'Fountain',hero:src.kind==='hero'?src.key:null,amt:0,T:G.T};t.recv.push(rec);if(t.recv.length>40)t.recv.shift()}
  const before=(t.hp||0)+(t.sh||0);if(G.bigHit)t._big=1;_hurt(src,t,a,atk);t._big=0;const dealt=Math.max(0,before-Math.max(0,t.hp)-(t.sh||0));
  if(rec)rec.amt=dealt;if(src.kind==='hero'){statInit(src);src.dmgDealt+=dealt}
  if(dealt>0&&near(t.x,t.y))Snd.play(atk?'hit':'boom',atk?.06:.12)};
// ---------- bounties, streaks, kill feed (#19, #28) ----------
const _die=die;
die=function(t,src){if(t.dead)return _die(t,src);
  if(t.kind==='hero'){statInit(t);const killer=src.kind==='hero'?src:null,shut=t.streak>=2?60*Math.min(t.streak,5):0;
    _die(t,src);t.d++;t.streak=0;
    if(killer){statInit(killer);killer.k++;killer.streak++;if(shut){gainGold(killer,shut);{const m=killer.H.name+' ended '+t.H.name+'’s streak (+'+shut+' gold)';UI.meBanner(killer,'Shutdown! '+m,m)}}}
    for(const[h,at]of t.contrib)if(h!==killer&&h.team!==t.team&&G.T-at<10){statInit(h);h.a++}t.contrib.clear();
    UI.feed(killer||src,t,shut);if(t===G.me)Snd.play('death');else if(killer===G.me)Snd.play('kill');return}
  _die(t,src);if(t.kind==='tower'){UI.feed(src,t,0);if(near(t.x,t.y)||true)Snd.play('tower')}
  if(t.kind==='monster'&&t.M.boss)UI.feed(src,t,0)};
const _gainGold=gainGold;gainGold=function(h,g){_gainGold(h,g);if(h===G.me&&g>=20)Snd.play('gold',.08)};
const _gainXp=gainXp;gainXp=function(h,a){const l=h.lv;_gainXp(h,a);if(h===G.me&&h.lv>l)Snd.play('lvl')};
const _cast=cast;cast=function(h,i,aim){const r=_cast(h,i,aim);if(r&&near(h.x,h.y))Snd.play('cast',.08);return r};
const _finisher=finisher;finisher=function(h,t,d,F){G.bigHit=true;_finisher(h,t,d,F);G.bigHit=false;if(near(h.x,h.y))Snd.play('fin',.1)};
const _hitCrate=hitCrate;hitCrate=function(c,h){_hitCrate(c,h);if(near(c.x,c.y))Snd.play(c.dead?'crate':'hit',.06)};

// ---------- targeting: hit-minion / hit-tower buttons and tap-to-lock (#4) ----------
input.mode=null;
function pickTarget(h,r){const L=h.lock;if(L&&!L.dead&&L.vis&&G.T<h.lockT&&dist(h,L)<r+220)return L;
  if(input.mode==='minion')return nearestEnemy(h,r+100,o=>o.kind==='minion'||o.kind==='monster'||o.kind==='crate');
  if(input.mode==='tower')return nearestEnemy(h,r+160,o=>o.kind==='tower');
  const near=nearestEnemy(h,r);
  // While farming, finish the minion this swing would kill instead of the full-health one in front.
  if(near&&near.kind==='minion'&&h.st){let kill=null,kd=1e9;for(const o of G.units){if(o.dead||o.team===h.team||o.kind!=='minion')continue;
    const d=dist(h,o);if(d>h.st.rng+o.r+h.r*.5)continue;if(o.hp>h.st.dmg*1.15)continue;if(d<kd){kd=d;kill=o}}
    if(kill)return kill}
  return near}
cv.addEventListener('pointerdown',e=>{if(!G.running||!G.me)return;const wx=e.clientX/G.sc+G.camX,wy=e.clientY/G.sc+G.camY;
  const t=G.units.find(u=>u.kind==='hero'&&!u.dead&&u.team!==G.me.team&&u.vis&&Math.hypot(u.x-wx,u.y-wy)<40);
  if(t){G.me.lock=t;G.me.lockT=G.T+6;UI.flash('Target locked: '+t.H.name);Snd.play('ping')}});

// ---------- hero health bars: 100-health ticks, shield drawn on the bar (#36) ----------
function heroBar(h,y,ally){const w=54,x=h.x-w/2,hpR=Math.max(0,h.hp/h.maxHp),tot=h.maxHp+Math.max(0,h.sh),hpW=w*Math.max(0,h.hp)/Math.max(h.maxHp,tot),shW=w*Math.max(0,h.sh)/Math.max(h.maxHp,tot);
  cx.fillStyle='rgba(0,0,0,.7)';cx.fillRect(x-1.5,y-1.5,w+3,9);cx.fillStyle=ally?(h===G.me?'#ffd966':'#6fdc8c'):'#ff6b78';cx.fillRect(x,y,hpW,6);
  cx.fillStyle='#e8f6ff';cx.fillRect(x+hpW,y,Math.min(shW,w-hpW),6);
  const per=w*100/Math.max(h.maxHp,tot);if(per>2.2){cx.fillStyle='rgba(0,0,0,.55)';for(let i=1;x+per*i<x+w-.5;i++)cx.fillRect(x+per*i,y,i%10?.8:1.6,i%10?3:6)}
  if(hpR<.25&&ally){cx.strokeStyle='rgba(255,80,80,'+(.5+Math.sin(G.T*10)*.5)+')';cx.lineWidth=1.5;cx.strokeRect(x-1.5,y-1.5,w+3,9)}}

// ---------- ambient life (#48): leaves on the red side, fireflies in the jungle ----------
G.amb=[];
HOOK.world.push((L,R,Tp,B)=>{if(SET.fx==='low')return;const A=G.amb;
  if(A.length<(ENV.theme==='snow'?140:70)&&Math.random()<(ENV.theme==='snow'?.9:.5)){const x=L+Math.random()*(R-L),y=Tp+Math.random()*(B-Tp);if(ENV.theme==='snow')A.push({k:'snow',x,y:y-200,vx:-8+Math.random()*6,vy:30+Math.random()*25,t:5,a:Math.random()*6});else if(laneD(x,y)>130&&riverD(x,y)>120)A.push(x>y?{k:'leaf',x,y:y-40,vx:12+Math.random()*10,vy:18+Math.random()*12,t:4,c:['#d9772e','#b8452a','#e8b33c'][Math.random()*3|0],a:Math.random()*6}:{k:'fly',x,y,vx:0,vy:0,t:5,p:Math.random()*6})}
  const dt=1/60;for(const p of A){p.t-=dt;if(p.k==='snow'){p.x+=p.vx*dt+Math.sin(G.T+p.a)*.3;p.y+=p.vy*dt}else if(p.k==='leaf'){p.x+=p.vx*dt+Math.sin(G.T*2+p.a)*.4;p.y+=p.vy*dt;p.a+=dt*3}else{p.x+=Math.sin(G.T*.9+p.p)*.35;p.y+=Math.cos(G.T*.7+p.p*1.3)*.3}}
  G.amb=A.filter(p=>p.t>0&&p.x>L-50&&p.x<R+50&&p.y>Tp-60&&p.y<B+60);
  for(const p of G.amb){const al=Math.min(1,p.t,(p.k==='leaf'?4:5)-p.t);if(p.k==='snow'){cx.globalAlpha=al*.85;cx.fillStyle='#fff';cx.beginPath();cx.arc(p.x,p.y,1.6+(p.a%1.5),0,7);cx.fill()}else if(p.k==='leaf'){cx.save();cx.translate(p.x,p.y);cx.rotate(p.a);cx.globalAlpha=al*.9;cx.fillStyle=p.c;cx.beginPath();cx.ellipse(0,0,4,2,0,0,7);cx.fill();cx.restore()}
    else{const g=.5+Math.sin(G.T*4+p.p)*.5;cx.globalAlpha=al*g;cx.fillStyle='#fff7a8';cx.shadowColor='#e8ff7a';cx.shadowBlur=10;cx.beginPath();cx.arc(p.x,p.y,1.8,0,7);cx.fill();cx.shadowBlur=0}}cx.globalAlpha=1});

// ---------- off-screen enemy arrows (#31) and pinged spots ----------
G.pings=[];
HOOK.screen.push((vw,vh)=>{const me=G.me;if(!me||me.dead)return;const items=[];
  for(const u of G.units)if(u.kind==='hero'&&!u.dead&&u.team!==me.team&&u.vis&&dist(u,me)<1200)items.push({x:u.x,y:u.y,c:TC[u.team],t:u.H.name[0]});
  for(const p of G.pings)if(G.T-p.T<6)items.push({x:p.x,y:p.y,c:'#ffcf5a',t:'!'});
  for(const it of items){const sx=(it.x-G.camX)*G.sc,sy=(it.y-G.camY)*G.sc;if(sx>20&&sx<vw-20&&sy>20&&sy<vh-20)continue;
    const cxm=vw/2,cym=vh/2,a=Math.atan2(sy-cym,sx-cxm),m=Math.min((vw/2-34)/Math.abs(Math.cos(a)||1e-6),(vh/2-34)/Math.abs(Math.sin(a)||1e-6)),ax=cxm+Math.cos(a)*m,ay=cym+Math.sin(a)*m;
    cx.save();cx.translate(ax,ay);cx.rotate(a);cx.fillStyle=it.c;cx.globalAlpha=.9;cx.beginPath();cx.moveTo(16,0);cx.lineTo(-6,-11);cx.lineTo(-6,11);cx.fill();cx.restore();
    cx.fillStyle='#fff';cx.font='700 13px "Barlow Condensed",sans-serif';cx.textAlign='center';cx.textBaseline='middle';cx.fillText(it.t,ax-Math.cos(a)*4,ay-Math.sin(a)*4)}});

// ---------- hold a button to see what it does ----------
const HOLD_MS=420;
function showTip(html){const t=document.getElementById('tip');t.innerHTML=html;t.hidden=false}
function hideTip(){const t=document.getElementById('tip');if(t)t.hidden=true}
// tap = act on release; hold still = show the info card and do nothing on release
function tapHold(el,onTap,info){let tm=null,held=false,id=null;
  el.addEventListener('pointerdown',e=>{e.preventDefault();id=e.pointerId;held=false;el.setPointerCapture(id);tm=setTimeout(()=>{held=true;showTip(info())},HOLD_MS)});
  const end=e=>{if(e.pointerId!==id)return;clearTimeout(tm);id=null;if(held){hideTip();return}if(e.type==='pointerup')onTap(e)};
  el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end)}
