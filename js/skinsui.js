// ===== Ascent Arena — skins: picker, recoloured art and the skin in matches =====
// Rules, the catalog and the skin perks are in skins.js. This file draws, and gives your own hero its skin and perk.
// - Recoloured copies of a hero's painted sprite and portrait are made once per skin, on a canvas.
// - A hero with h.skin set (your own hero, or another player's online) is drawn with that copy,
//   plus a small effect around them. Before the painting loads, the drawn figure takes the skin's colours.
// - The picker opens from the hero page (Heroes screen) and from the pick bar on the draft screen.
{
const $=id=>document.getElementById(id),esc=uiEsc,L=HERO_SKINS.lines;
const isSkin=l=>!!l&&l!=='classic'&&HERO_SKINS.valid(l);
const reduce=()=>{try{return matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){return false}};

// ---------- recoloured copies ----------
// kind 'sprites' keeps the full 384px square for matches; 'portraits' is scaled down for the picker.
const CACHE=new Map(),FAILED=new Set();
function baseImg(kind,key){const img=HERO_ART[kind]&&HERO_ART[kind][key];return img&&img.complete&&img.naturalWidth>0?img:null}
function skinCanvas(kind,key,line,build){const id=kind+'/'+key+'/'+line;if(CACHE.has(id))return CACHE.get(id);if(!build||FAILED.has(id))return null;
  const img=baseImg(kind,key);if(!img)return null;
  try{const w=kind==='portraits'?Math.min(240,img.naturalWidth):img.naturalWidth,h=Math.round(img.naturalHeight*w/img.naturalWidth);
    const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.drawImage(img,0,0,w,h);
    const d=g.getImageData(0,0,w,h);HERO_SKINS.recolor(d.data,line);g.putImageData(d,0,0);CACHE.set(id,c);return c}
  catch(e){FAILED.add(id);return null}}   // a canvas the browser won't read back keeps the Classic art
// a few recolours a frame at most, so starting a match or opening the picker never stalls
let budget=0;HOOK.frame.push(()=>{budget=2;if(!G.running)return;for(const u of G.units)if(u.kind==='hero'&&isSkin(u.skin)&&budget>0&&!CACHE.has('sprites/'+u.key+'/'+u.skin)&&baseImg('sprites',u.key)){budget--;skinCanvas('sprites',u.key,u.skin,true)}});
const take=()=>budget-->0;

// ---------- drawing a skinned hero ----------
const _ready=heroArtReady;let cur=null;
heroArtReady=function(kind,key){const img=_ready(kind,key);if(!img||!cur||cur.key!==key||kind!=='sprites')return img;return skinCanvas('sprites',key,cur.line,cur.build)||img};
const HCOL=new Map();
function skinH(H,line){const id=H.key+'/'+line;if(!HCOL.has(id)){const o=Object.create(H),c=HERO_SKINS.heroColors(H,line);o.c1=c.c1;o.c2=c.c2;HCOL.set(id,o)}return HCOL.get(id)}
const _dh=drawHeroSprite;
drawHeroSprite=function(g,h,T){const line=h&&h.skin;if(!isSkin(line)||!h.H)return _dh(g,h,T);
  const key=h.key||h.H.key,H=h.H,painted=!!_ready('sprites',key);cur={key,line,build:!h.kind||take()};   // the picker's preview builds at once; a match builds a few a frame
  if(!painted)h.H=skinH(H,line);
  try{_dh(g,h,T)}finally{cur=null;h.H=H}
  if(!h._snap)skinFx(g,h,T,line)};
// a small effect per skin line: frost motes, embers, leaves, wisps, gold glints
function skinFx(g,h,T,line){const S=L[line];if(!S.fx||typeof gHi==='function'&&!gHi()||reduce())return;
  const r=h.r||17,ga=g.globalAlpha,n=S.fx==='night'?4:5,seed=(h.key||'').length;g.save();
  for(let i=0;i<n;i++){const p=(T*(S.fx==='grove'?.3:.45)+i/n+seed*.07)%1,a=Math.sin(p*Math.PI)*ga*.85;if(a<=.02)continue;
    const x=h.x+Math.sin(i*2.4+T*1.1+seed)*r*1.15,y=S.fx==='grove'?h.y-r*2.4+p*r*3:h.y+r*.5-p*r*3.1;g.globalAlpha=a;
    if(S.fx==='frost'){g.fillStyle=i%2?'#ffffff':S.col;const s=2.4;g.beginPath();g.moveTo(x,y-s);g.lineTo(x+s*.6,y);g.lineTo(x,y+s);g.lineTo(x-s*.6,y);g.fill()}
    else if(S.fx==='ember'){g.fillStyle=i%2?'#ffd27a':S.col;g.beginPath();g.arc(x,y,2.2*(1-p*.6),0,7);g.fill()}
    else if(S.fx==='grove'){g.fillStyle=i%2?'#c8e87a':S.col;g.save();g.translate(x,y);g.rotate(T*2+i);g.beginPath();g.ellipse(0,0,3.2,1.5,0,0,7);g.fill();g.restore()}
    else if(S.fx==='night'){g.fillStyle=S.col;g.globalAlpha=a*.45;g.beginPath();g.arc(x,y,4.5+p*3,0,7);g.fill();g.globalAlpha=a;g.fillStyle='#2b1a48';g.beginPath();g.arc(x,y,1.8,0,7);g.fill()}
    else if(S.fx==='gilded'){const s=1.5+2.6*Math.abs(Math.sin(T*5+i*1.7));g.fillStyle=i%2?'#fff6cf':S.col;g.beginPath();for(let k=0;k<8;k++){const rr=k%2?s*.32:s,aa=k*Math.PI/4;g.lineTo(x+Math.cos(aa)*rr,y+Math.sin(aa)*rr)}g.fill()}}
  g.restore();g.globalAlpha=ga}

// your own hero wears the skin you chose for it (online, the server sets every player's skin)
// and the skin's perk (skins.js); a notice says which perk is on when the match starts
let perkNote=null;
{const _mk=mkHero;mkHero=function(k,team,ai,lane){const h=_mk(k,team,ai,lane);if(!ai&&!G.net){const s=HERO_SKINS.equipped(k);if(isSkin(s)){h.skin=s;const P=HERO_SKINS.applyPerk(h);if(P)perkNote={h,txt:L[s].n+' perk: '+P.n+'. '+P.d}}}return h}}
HOOK.frame.push(()=>{if(!perkNote||!G.running||G.me!==perkNote.h)return;const t=perkNote.txt;perkNote=null;try{toast(t)}catch(e){}});
// a hero's corpse keeps its skin while it falls
{const _d=die;die=function(t,src){const was=t.dead,n=G.fx.length;_d(t,src);if(!was&&t.kind==='hero'&&isSkin(t.skin))for(let i=n;i<G.fx.length;i++)if(G.fx[i].k==='corpse'&&G.fx[i].s)G.fx[i].s.skin=t.skin}}

// ---------- mastery skins: earned at the end of a match ----------
function earn(){if(!window.Wallet)return;for(const id of HERO_SKINS.checkEarned(Wallet.mastery())){const[h,l]=id.split('.');toast(L[l].n+' '+HEROES[h].name+' skin earned!');
  if(signed()&&ACCOUNT.api)ACCOUNT.api('POST','/skins/veteran',{hero:h}).then(d=>{ACCOUNT.profile.skins=d.skins}).catch(()=>{})}}
{const _end=UI.end;UI.end=function(win){_end(win);earn()}}
setTimeout(earn,1500);

// ---------- picker ----------
let PK=null;   // {key, sel, raf}
function wrap(){let el=$('skinx');if(!el){el=document.createElement('div');el.id='skinx';el.hidden=true;el.setAttribute('role','dialog');el.setAttribute('aria-label','Skins');document.body.append(el);
  el.addEventListener('click',onClick)}return el}
const perkLine=s=>s.perk?`<span class="skperk">${esc(s.perk.s)}</span>`:'';
const perkInfo=s=>s.perk?`<p class="skpk"><b>${esc(s.perk.n)}</b> ${esc(s.perk.d)}${HERO_SKINS.PERKS.on?'':' (perks are off)'}</p>`:'';
const signed=()=>!!(window.ACCOUNT&&ACCOUNT.token&&ACCOUNT.profile);
const serverSkins=()=>signed()&&ACCOUNT.profile.skins||null;
function skinCoins(){const S=serverSkins();return S&&typeof S.coins==='number'?S.coins:window.Wallet?Wallet.coins():0}
function skinList(k){const list=HERO_SKINS.list(k),S=serverSkins();if(!S)return list;
  const own=Array.isArray(S.own)?S.own:[],eq=S.eq&&S.eq[k]||'classic';
  const on=eq&&(eq==='classic'||own.includes(k+'.'+eq))?eq:'classic';
  return list.map(x=>Object.assign({},x,{owned:x.line==='classic'||own.includes(k+'.'+x.line),on:on===x.line}))}
function status(key,s){if(s.on)return'<span class="skon">Equipped</span>';if(s.owned)return'<span class="skown">Owned</span>';
  if(s.cost!=null)return`<span class="skc">${s.cost} coins</span>`;if(!s.mast)return'<span class="skc">Reward</span>';
  const S=serverSkins(),m=S&&S.mast&&S.mast[key]?S.mast[key].pts||0:(window.Wallet&&Wallet.mastery()[key]||{pts:0}).pts;return`<span class="skc">${Math.min(m,s.mast)} / ${s.mast} mastery</span>`}
function action(key,s){if(s.on)return'<button class="back" disabled>Equipped</button>';if(s.owned)return`<button class="cta" data-skeq="${s.line}">Equip</button>`;
  if(s.cost!=null){const lock=window.isUnlocked&&!isUnlocked(key);return`<button class="cta" data-skbuy="${s.line}"${lock?' disabled':''}>Buy for ${s.cost} coins</button>${lock?`<small class="nx">Unlock ${esc(HEROES[key].name)} first.</small>`:''}`}
  if(!s.mast)return'<small class="nx">Earned as a reward.</small>';
  return`<small class="nx">Play ${esc(HEROES[key].name)} to Expert mastery (${s.mast} points) and this skin is yours.</small>`}
function render(){const k=PK.key,H=HEROES[k],list=skinList(k),s=list.find(x=>x.line===PK.sel)||list[0];
  wrap().innerHTML=`<div class="skp"><div class="skbar"><h1>${esc(H.name)} skins</h1><span class="skcoins">${skinCoins()} coins</span><button class="back" id="skX">Close</button></div>
    <div class="skmain"><canvas class="skpv" id="skPv" width="280" height="250" aria-label="${esc(s.n)} preview"></canvas><div class="skinfo"><small class="sktier" style="--sc:${s.col||'#cbbda6'}">${s.tier}</small><h2>${esc(s.n)}</h2><p>${esc(s.d)}</p>${perkInfo(s)}${action(k,s)}</div></div>
    <div class="skgrid">${list.map(x=>`<button class="skc-card${x.line===s.line?' sel':''}${x.owned?'':' lockd'}" data-skl="${x.line}" style="--sc:${x.col||'#cbbda6'}" aria-pressed="${x.line===s.line}"><canvas width="120" height="160" data-skart="${x.line}" aria-hidden="true"></canvas><b>${esc(x.n)}</b>${perkLine(x)}${status(k,x)}</button>`).join('')}</div>
    <p class="nx">${signed()?'Signed in: this page spends account coins ('+skinCoins()+'). Skins already earned in this browser are claimed once onto the account. ':''}Each skin also gives a small perk in matches${HERO_SKINS.PERKS.ranked?'':', except in ranked'}. Coins come from matches; there is nothing to buy with money.</p></div>`;
  arts.clear();}
const arts=new Set();
function onClick(e){const t=e.target;if(t===$('skinx')||t.id==='skX'){close();return}
  const c=t.closest('[data-skl]'),q=t.closest('[data-skeq]'),b=t.closest('[data-skbuy]');if(!PK)return;
  if(c){PK.sel=c.dataset.skl;render()}
  else if(q){equipSkin(PK.key,q.dataset.skeq)}
  else if(b){buySkin(PK.key,b.dataset.skbuy)}}
async function buySkin(hero,line){if(signed()&&ACCOUNT.api){try{const d=await ACCOUNT.api('POST','/skins/buy',{hero,line});ACCOUNT.profile.skins=d.skins;HERO_SKINS.grant(hero,line);HERO_SKINS.equip(hero,line);toast(L[line].n+' '+HEROES[hero].name+' unlocked and equipped!');if(window.Snd)Snd.play('kill');refresh();render()}catch(e){toast(e.message||'Could not buy that skin')}return}
  const r=HERO_SKINS.buy(hero,line,window.Wallet);if(!r.ok){toast(r.why==='Not enough coins'?'Not enough coins: win matches to earn more':r.why);return}
  HERO_SKINS.equip(hero,line);toast(L[line].n+' '+HEROES[hero].name+' unlocked and equipped!');if(window.Snd)Snd.play('kill');refresh();render()}
async function equipSkin(hero,line){if(signed()&&ACCOUNT.api){try{const d=await ACCOUNT.api('POST','/skins/equip',{hero,line});ACCOUNT.profile.skins=d.skins}catch(e){toast(e.message||'Could not equip that skin');return}}
  HERO_SKINS.equip(hero,line);toast(L[line].n+' equipped');refresh();render()}
// draw the card portraits (a couple a frame) and the animated preview
function frame(now){if(!PK)return;const el=$('skinx');if(!el||el.hidden){PK=null;return}const T=now/1000;
  for(const cv of el.querySelectorAll('canvas[data-skart]')){const l=cv.dataset.skart;if(arts.has(l))continue;
    const img=l==='classic'?baseImg('portraits',PK.key):skinCanvas('portraits',PK.key,l,budget-->0);if(!img)continue;
    const g=cv.getContext('2d'),sc=Math.max(cv.width/img.width,cv.height/img.height),w=img.width*sc,h=img.height*sc;g.clearRect(0,0,cv.width,cv.height);g.drawImage(img,(cv.width-w)/2,0,w,h);arts.add(l)}
  const pv=$('skPv');if(pv){const g=pv.getContext('2d');g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,pv.width,pv.height);
    const gr=g.createRadialGradient(140,170,10,140,150,150);gr.addColorStop(0,'rgba(255,236,196,.16)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(0,0,pv.width,pv.height);
    const h={H:HEROES[PK.key],key:PK.key,r:17,team:0,x:140,y:150,fx:1,fy:0,mv:false,atkA:0,castA:0,finA:0,hitT:-9,col:HEROES[PK.key].c1,skin:PK.sel};
    g.save();g.translate(140,150);g.scale(2,2);g.translate(-140,-150);drawHeroSprite(g,h,T);g.restore()}
  budget=2;PK.raf=requestAnimationFrame(frame)}
async function claimLocal(){if(!signed()||!ACCOUNT.api)return;if(ACCOUNT.profile.skins&&ACCOUNT.profile.skins.claimed)return;
  let own=[],eq={},mast={},coins=0,games=0,story=[];
  try{const v=JSON.parse(localStorage.getItem('aa_skins')||'{}');own=Array.isArray(v.own)?v.own:[];eq=v.eq&&typeof v.eq==='object'?v.eq:{}}catch(e){}
  try{const p=JSON.parse(localStorage.getItem('aa_profile')||'{}');mast=p.mast||{};coins=p.coins|0;games=p.games|0}catch(e){}
  try{const st=JSON.parse(localStorage.getItem('aa_story')||'{}');story=Array.isArray(st.done)?st.done:st.won&&typeof st.won==='object'?Object.keys(st.won):[]}catch(e){}
  try{const d=await ACCOUNT.api('POST','/skins/claim',{own,eq,mast,coins,games,story});ACCOUNT.profile.skins=d.skins}catch(e){}}
function open(key){if(!HEROES[key])return;if(window.Wallet)HERO_SKINS.checkEarned(Wallet.mastery());PK={key,sel:HERO_SKINS.equipped(key),raf:0};const el=wrap();render();el.hidden=false;cancelAnimationFrame(PK.raf);PK.raf=requestAnimationFrame(frame);
  claimLocal().then(()=>{if(PK)render()})}
function close(){const el=$('skinx');if(el)el.hidden=true;if(PK)cancelAnimationFrame(PK.raf);PK=null}
addEventListener('keydown',e=>{if(e.key==='Escape'&&PK)close()});
window.openSkins=open;

// ---------- entry points: the hero page and the draft's pick bar ----------
const btn=k=>{const l=HERO_SKINS.equipped(k),P=HERO_SKINS.perkOn(l)&&L[l].perk;return`<button class="back skbtn" type="button" data-skopen="${k}" aria-label="Skin: ${esc(L[l].n)}${P?', perk: '+esc(P.s):''}. Choose a skin"><span>Skin</span><small>${esc(L[l].n)}</small>${P?`<em class="skperk">${esc(P.s)}</em>`:''}</button>`};
document.addEventListener('click',e=>{const b=e.target.closest('[data-skopen]');if(b){e.preventDefault();open(b.dataset.skopen)}});
{const _od=window.openDetail;window.openDetail=k=>{_od(k);const d=$('detail'),body=d&&d.querySelector('.dBody h2');if(body&&!d.querySelector('[data-skopen]'))body.insertAdjacentHTML('afterend',`<div class="skrow">${btn(k)}</div>`)}}
function pickBar(){const p=$('dPick');if(!p||p.querySelector('[data-skopen]')||(window.draftRandom&&draftRandom()))return;const k=uiDraft().dHero;if(HEROES[k])p.insertAdjacentHTML('beforeend',btn(k))}
function refresh(){const p=$('dPick');if(p){const b=p.querySelector('[data-skopen]');if(b)b.remove();pickBar()}
  const d=$('detail');if(d&&!d.hidden){const b=d.querySelector('[data-skopen]');if(b)b.outerHTML=btn(b.dataset.skopen)}}
try{new MutationObserver(pickBar).observe($('dPick'),{childList:true})}catch(e){}

// ---------- styles ----------
{const st=document.createElement('style');st.textContent=`
#skinx{position:fixed;inset:0;z-index:9;background:rgba(8,6,5,.94);overflow-y:auto;padding:max(14px,env(safe-area-inset-top)) max(4vw,14px) max(20px,env(safe-area-inset-bottom));touch-action:pan-y}
#skinx[hidden]{display:none}.skp{max-width:920px;margin:0 auto}
.skbar{display:flex;align-items:center;gap:12px;margin-bottom:10px}.skbar h1{margin:0;font:700 clamp(20px,4vw,28px) Cinzel,serif;color:var(--gold);flex:1}
.skcoins{color:var(--gold);font-weight:700;white-space:nowrap}
.skmain{display:grid;grid-template-columns:minmax(0,280px) minmax(0,1fr);gap:16px;align-items:center;margin-bottom:12px}
.skpv{width:100%;max-width:280px;aspect-ratio:280/250;border-radius:14px;border:1px solid var(--line);background:radial-gradient(circle at 50% 70%,#2a3326,#12100c)}
.skinfo h2{margin:2px 0 4px;font:700 24px Cinzel,serif}.skinfo p{margin:0 0 10px;color:var(--mute)}.skinfo .nx{display:block;margin-top:6px}
.sktier{display:inline-block;padding:2px 8px;border-radius:7px;border:1px solid var(--sc);color:var(--sc);font-weight:800;letter-spacing:.04em;font-size:12px;text-transform:uppercase}
.skgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:10px}
.skc-card{appearance:none;-webkit-appearance:none;display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 6px 8px;border-radius:14px;border:1px solid rgba(214,176,96,.3);background:#15110d;color:var(--ink);min-height:44px}
.skc-card canvas{width:100%;aspect-ratio:3/4;border-radius:10px;background:#0d0b09;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--sc) 55%,transparent)}
.skc-card b{font:700 13px Cinzel,serif;text-align:center}.skc-card span{font-size:12px;color:var(--mute)}
.skc-card.sel{border-color:var(--gold);box-shadow:0 0 0 2px var(--gold),0 0 18px color-mix(in srgb,var(--sc) 50%,transparent)}
.skc-card.lockd canvas{filter:saturate(.75) brightness(.8)}.skc-card .skon{color:var(--gold);font-weight:700}.skc-card .skown{color:#9fe0a0}
.skc-card .skperk{color:#9fe0ff;font-size:11px;font-weight:700;text-align:center;line-height:1.2}
.skpk{margin:0 0 10px!important;color:var(--ink)!important}.skpk b{color:#9fe0ff;margin-right:4px}
.skbtn .skperk{font-style:normal;font-size:11px;color:#9fe0ff;font-weight:700}
.skrow{margin:4px 0 10px}.skbtn{min-height:44px;display:inline-flex;align-items:baseline;gap:6px}.skbtn small{color:var(--gold);font-weight:700}
#dPick .skbtn{flex:none;margin-left:auto;min-height:44px;padding:4px 12px;white-space:nowrap;flex-direction:column;align-items:center;gap:0;line-height:1.1}#dPick .skbtn small{font-size:11px}
@media (max-width:520px){#dPick .skbtn small{display:none}#dPick .skbtn .skperk{font-size:10px}#dPick .skbtn{padding:4px 10px}}
@media (max-width:560px){.skmain{grid-template-columns:1fr;justify-items:center;text-align:center}.skgrid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (max-height:500px) and (orientation:landscape){
#skinx{padding:max(6px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));overflow-y:auto;-webkit-overflow-scrolling:touch}
.skbar{margin-bottom:4px}.skbar h1{font-size:18px}
.skmain{grid-template-columns:112px minmax(0,1fr);gap:8px;align-items:center;margin-bottom:6px}
.skpv{max-width:112px;aspect-ratio:1/1}
.skinfo h2{font-size:18px;margin:0 0 2px}.skinfo p{margin:0 0 4px;font-size:13px;line-height:1.25}
.skpk{margin:0 0 4px!important;font-size:13px}
.skinfo .back,.skinfo .cta{min-height:36px;padding:4px 12px}
.skgrid{grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}
.skc-card{padding:3px 3px 5px;gap:1px;border-radius:10px}
.skc-card canvas{aspect-ratio:1/1;max-height:68px;border-radius:8px}
.skc-card b{font-size:10px;line-height:1.15}.skc-card span,.skc-card .skperk{font-size:9px;line-height:1.15}
.skp>.nx{margin:6px 0 0;font-size:12px}
}
@media (max-height:380px) and (orientation:landscape){
.skmain{grid-template-columns:96px minmax(0,1fr)}.skpv{max-width:96px}
.skc-card canvas{max-height:56px}.skinfo h2{font-size:16px}
}
`;document.head.append(st)}
}
