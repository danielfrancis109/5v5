// ===== Ascent Arena — rune pages: a keystone and three stat shards, chosen before a match =====
// Loaded after colossus.js and before gfx.js. The server loads it too, so pages work online.
// A page is {n: name, k: keystone, s: [offense, flex, defense]}, each shard an index 0-2.
// Heroes carry their page as h.rp. AI heroes use their role's recommended page; a player uses the page
// picked on the draft screen (or the recommended one). Proc state lives in _rp* fields, which stay on the server.
const RP=(()=>{
const KEYS={
  warpath:{n:'Warpath',col:'#ff8a5a',role:'Fighter',d:'Each hit on an enemy hero adds a stack for 4 seconds, up to 4: +3% damage to heroes per stack. At 4 stacks your attacks heal you for 5% of their damage.'},
  ember:{n:'Ember Strike',col:'#ff5a7a',role:'Assassin',d:'Hit the same enemy hero 3 separate times within 3 seconds to burst them for 30 true damage, plus 9 per level. 18 second cooldown.'},
  starfall:{n:'Starfall',col:'#b78cff',role:'Mage',d:'When a skill damages an enemy hero, a star falls on them for 18 damage, plus 7 per level and 25% of your power. 10 second cooldown.'},
  swift:{n:'Swift Step',col:'#7fe0ff',role:'Marksman',d:'An attack on an enemy hero heals you for 15, plus 5 per level, and gives +25% move speed for 1.5 seconds. 6 second cooldown.'},
  stoneheart:{n:'Stoneheart',col:'#d9b27a',role:'Tank',d:'Every 5 seconds, your next attack on an enemy hero deals 3.5% of your max health as bonus damage and heals you for 1.5% of your max health.'},
  aegis:{n:'Aegis',col:'#9fd8ff',role:'Support',d:'When you or an ally near you drops below 40% health from an enemy hero, you both get a shield of 50, plus 18 per level, for 3 seconds. 25 second cooldown.'}};
const ROWS=[
  {n:'Offense',o:[{n:'Power',d:'+5% power',st:{dmgP:.05}},{n:'Attack speed',d:'+8% attack speed',st:{asP:.08}},{n:'Cooldowns',d:'5% shorter cooldowns',st:{cdr:.05}}]},
  {n:'Flex',o:[{n:'Move speed',d:'+2 move speed',st:{spd:2}},{n:'Lifesteal',d:'+4% lifesteal on attacks',st:{ls:.04}},{n:'Skill damage',d:'+5% skill damage',st:{amp:.05}}]},
  {n:'Defense',o:[{n:'Health',d:'+5% health',st:{hpP:.05}},{n:'Armor',d:'+6 armor',st:{arm:6}},{n:'Magic resist',d:'+6 magic resist',st:{mr:6}}]}];
const REC={Tank:{k:'stoneheart',s:[2,0,0]},Fighter:{k:'warpath',s:[0,1,0]},Assassin:{k:'ember',s:[0,0,1]},
  Mage:{k:'starfall',s:[2,2,2]},Marksman:{k:'swift',s:[1,1,0]},Support:{k:'aegis',s:[2,0,0]}};
const MAX_PAGES=6,LS='aa_runepages';
const roleOf=x=>{const H=x&&(x.H||(typeof x==='string'?HEROES[x]:x));return H&&REC[H.role]?H.role:'Fighter'};
const rec=x=>{const r=REC[roleOf(x)];return{n:'Recommended',k:r.k,s:r.s.slice()}};
// any input becomes a valid page; anything unknown falls back to the hero's recommended page
function norm(p,x){const R=rec(x);if(!p||typeof p!=='object'||!KEYS[p.k])return R;
  const s=Array.isArray(p.s)?p.s:[],out={n:typeof p.n==='string'&&p.n.trim()?p.n.trim().slice(0,18):'Rune page',k:p.k,s:[0,0,0]};
  for(let i=0;i<3;i++){const v=s[i];out.s[i]=v===0||v===1||v===2?v:R.s[i]}return out}
function bonus(p){const b={};if(!p)return b;for(let i=0;i<3;i++){const o=ROWS[i].o[p.s[i]];if(o)for(const k in o.st)b[k]=(b[k]||0)+o.st[k]}return b}
const sum=p=>p.s.map((v,i)=>ROWS[i].o[v].n).join(', ');
// ----- saved pages (browser) -----
function load(){let o=null;try{o=JSON.parse(localStorage.getItem(LS))}catch(e){}
  const pages=o&&Array.isArray(o.pages)?o.pages.slice(0,MAX_PAGES).map(p=>norm(p)):[];const sel=o&&Number.isInteger(o.sel)&&o.sel>=0&&o.sel<pages.length?o.sel:-1;return{pages,sel}}
const D=load();
function save(){try{localStorage.setItem(LS,JSON.stringify({pages:D.pages,sel:D.sel}))}catch(e){}}
// the page a player brings for this hero: the one they picked, or the recommended one for the hero's role
const forHero=key=>D.sel>=0&&D.pages[D.sel]?norm(D.pages[D.sel],key):rec(key);
// what an online client sends: null means "recommended for whatever hero I end up with"
const payload=()=>D.sel>=0&&D.pages[D.sel]?{k:D.pages[D.sel].k,s:D.pages[D.sel].s.slice()}:null;
function set(h,p){h.rp=norm(p,h);calc(h);h.hp=h.maxHp;h.sh=h.st.sh;return h.rp}
return{KEYS,ROWS,REC,MAX_PAGES,rec,norm,bonus,sum,forHero,payload,set,D,save,load,roleOf}})();

// ---------- every hero gets a page when it is made ----------
{const _mk=mkHero;mkHero=function(key,team,ai,lane){const h=_mk(key,team,ai,lane);RP.set(h,ai?null:RP.forHero(key));return h}}

// ---------- shards: added after items, role defences and the balance pass ----------
{const _c=calc;calc=function(h){const hp0=h.hp,max0=h.maxHp;_c(h);if(!h.rp)return;const b=RP.bonus(h.rp),s=h.st;
  if(b.dmgP)s.dmg*=1+b.dmgP;if(b.asP)s.as=Math.min(2.5,s.as*(1+b.asP));if(b.cdr)s.cdr=Math.min(.4,s.cdr+b.cdr);
  if(b.spd)s.spd+=b.spd;if(b.ls)s.ls=(s.ls||0)+b.ls;if(b.amp)s.amp=(s.amp||0)+b.amp;if(b.arm)s.arm+=b.arm;if(b.mr)s.mr+=b.mr;
  if(b.hpP){s.hp*=1+b.hpP;h.maxHp=s.hp;h.hp=max0?Math.min(h.maxHp,hp0+(h.maxHp-max0)):Math.min(h.hp,h.maxHp)}}}

// ---------- keystones ----------
const rpFoe=(src,t)=>src&&t&&src.kind==='hero'&&t.kind==='hero'&&t.team!==src.team&&src.rp;
function rpPop(h,t,txt,col){G.fx.push({k:'ring',x:t.x,y:t.y,r:42,t:.45,T:.45,col});if(typeof burst==='function')burst(t.x,t.y-6,col,10,110);
  if(h===G.me||t===G.me)G.fx.push({k:'num',x:t.x,y:t.y-t.r-30,t:1,T:1,txt,col,sz:14})}
// bonus damage that should not set off keystones again
function rpHit(src,t,a,tru){src._rpBusy=1;try{if(tru)trueHurt(src,t,a);else hurt(src,t,a)}finally{src._rpBusy=0}}
function rpAegis(t,src){for(const h of heroes()){if(h.dead||h.team!==t.team||!h.rp||h.rp.k!=='aegis'||h._rpCd>G.T)continue;if(h!==t&&dist(h,t)>450)continue;
  h._rpCd=G.T+25;const amt=50+18*h.lv;for(const o of h===t?[h]:[h,t])if(!(o.barrierT>0))giveBarrier(o,amt,3);rpPop(h,t,'Aegis',RP.KEYS.aegis.col);return}}
{const _h=hurt;hurt=function(src,t,a,atk){
  if(!rpFoe(src,t)||src._rpBusy||t.dead){const r=_h(src,t,a,atk);if(t&&t.kind==='hero'&&!t.dead&&src&&src.kind==='hero'&&src.team!==t.team&&t.hp<t.maxHp*.4)rpAegis(t,src);return r}
  const k=src.rp.k,T=G.T;let heal=0;
  if(k==='warpath'){let n=src._rpWT>=T?src._rpW||0:0;if(!(src._rpWS>T-.4)){n=Math.min(4,n+1);src._rpWS=T}src._rpW=n;src._rpWT=T+4;a*=1+.03*n;if(n>=4&&atk)heal=.05}
  else if(k==='stoneheart'&&atk&&!(src._rpCd>T)){src._rpCd=T+5;a+=src.maxHp*.035;healU(src,src.maxHp*.015);rpPop(src,t,'Stoneheart',RP.KEYS.stoneheart.col)}
  const hp0=t.hp+(t.sh||0),r=_h(src,t,a,atk),dealt=Math.max(0,hp0-Math.max(0,t.hp)-(t.sh||0));
  if(heal&&dealt>0)healU(src,dealt*heal,true);
  if(!t.dead&&!src.dead){
    if(k==='ember'&&!(src._rpCd>T)){if(src._rpE!==t||!(src._rpET>=T)){src._rpE=t;src._rpEN=0;src._rpET=T+3}
      if(!(src._rpEL>T-.25)){src._rpEL=T;src._rpEN++}
      if(src._rpEN>=3){src._rpCd=T+18;src._rpEN=0;src._rpE=null;rpHit(src,t,30+9*src.lv,true);rpPop(src,t,'Ember Strike',RP.KEYS.ember.col)}}
    else if(k==='starfall'&&!atk&&!(src._rpCd>T)){src._rpCd=T+10;rpHit(src,t,18+7*src.lv+.25*src.st.dmg);rpPop(src,t,'Starfall',RP.KEYS.starfall.col)}
    else if(k==='swift'&&atk&&!(src._rpCd>T)){src._rpCd=T+6;src._rpSpd=T+1.5;healU(src,15+5*src.lv);rpPop(src,src,'Swift Step',RP.KEYS.swift.col)}}
  if(!t.dead&&t.hp<t.maxHp*.4)rpAegis(t,src);
  return r}}
{const _s=spdOf;spdOf=u=>{const v=_s(u);return u._rpSpd>G.T?v*1.25:v}}

// ---------- draft screen: pick a page; editor: build and save pages ----------
{
const $=id=>document.getElementById(id),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
if(typeof SCREENS!=='undefined'&&!SCREENS.includes('runeEd'))SCREENS.push('runeEd');
const ICON={warpath:'<path d="M9 31 31 9M9 9l22 22M6 26l8 8M26 34l8-8" fill="none" stroke-width="4" stroke-linecap="round"/>',
  ember:'<path d="M20 4c6 8 12 12 10 22-1 7-6 10-10 10-5 0-10-3-10-10 0-6 4-9 6-14 1 5 3 7 5 8 0-6-1-11-1-16z"/>',
  starfall:'<path d="M20 4l4.5 11 11.5.5-9 7.5 3 12-10-6.5-10 6.5 3-12-9-7.5 11.5-.5z"/>',
  swift:'<path d="M5 11l11 9-11 9M15 11l11 9-11 9M25 11l11 9-11 9" fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>',
  stoneheart:'<path d="M20 34C8 25 4 19 4 13c0-5 4-8 8-8s6 2 8 5c2-3 4-5 8-5s8 3 8 8c0 6-4 12-16 21z"/>',
  aegis:'<path d="M20 4l14 5c0 13-5 21-14 27C11 30 6 22 6 9z"/>'};
const emblem=(k,big)=>`<span class="rpE${big?' big':''}" style="--rc:${RP.KEYS[k].col}"><svg viewBox="0 0 40 40" aria-hidden="true">${ICON[k]}</svg></span>`;
const curHero=()=>window.uiDraft?uiDraft().dHero:null;
let edit=0;
// draft screen row
function renderRunes(){const el=$('runes');if(!el||!el.style)return;const D=RP.D,hero=curHero(),p=RP.forHero(hero),K=RP.KEYS[p.k];
  el.innerHTML=`<div class="srow"><span class="lab">Runes</span><button type="button" aria-pressed="${D.sel<0}" data-rp="-1">Recommended</button>${D.pages.map((q,i)=>`<button type="button" aria-pressed="${D.sel===i}" data-rp="${i}">${esc(q.n)}</button>`).join('')}<button type="button" class="rpEdit" data-rp="edit">Edit pages</button></div>
    <div class="rpSum">${emblem(p.k)}<span><b>${esc(K.n)}</b> · ${esc(RP.sum(p))}<small>${esc(K.d)}</small></span></div>`;
  el.onclick=e=>{const b=e.target.closest('[data-rp]');if(!b)return;const v=b.dataset.rp;if(v==='edit'){openEditor();return}D.sel=Math.max(-1,Math.min(D.pages.length-1,+v));RP.save();renderRunes()}}
window.renderRunes=renderRunes;
if(typeof renderSpells==='function'){const _rs=renderSpells;renderSpells=function(){_rs();renderRunes()};window.renderSpells=renderSpells}
// editor
function openEditor(){const D=RP.D;if(!D.pages.length)newPage();edit=Math.max(0,Math.min(D.pages.length-1,D.sel>=0?D.sel:edit));if(window.uiShow)uiShow('runeEd');renderEditor()}
function newPage(){const D=RP.D;if(D.pages.length>=RP.MAX_PAGES)return false;const r=RP.rec(curHero());r.n='Page '+(D.pages.length+1);D.pages.push(r);edit=D.pages.length-1;RP.save();return true}
function renderEditor(){const el=$('rpBody');if(!el||!el.style)return;const D=RP.D,p=D.pages[edit];if(!p){el.innerHTML='';return}
  el.innerHTML=`<div class="chips rpTabs">${D.pages.map((q,i)=>`<button type="button" aria-pressed="${i===edit}" data-pg="${i}">${esc(q.n)}</button>`).join('')}${D.pages.length<RP.MAX_PAGES?'<button type="button" data-pg="new">+ New page</button>':''}</div>
    <label class="rpName">Page name<input id="rpName" maxlength="18" value="${esc(p.n)}"></label>
    <h2 class="kh">Keystone</h2><div class="rpKeys">${Object.entries(RP.KEYS).map(([k,K])=>`<button type="button" class="rpK${p.k===k?' sel':''}" data-key="${k}" aria-pressed="${p.k===k}" style="--rc:${K.col}">${emblem(k,1)}<b>${esc(K.n)}</b><small>Suits ${K.role}s</small><span>${esc(K.d)}</span></button>`).join('')}</div>
    <h2 class="kh">Stat shards</h2>${RP.ROWS.map((R,i)=>`<div class="chips rpRow"><span class="lab">${R.n}</span>${R.o.map((o,j)=>`<button type="button" aria-pressed="${p.s[i]===j}" data-row="${i}" data-o="${j}" title="${esc(o.d)}">${esc(o.n)}<small>${esc(o.d)}</small></button>`).join('')}</div>`).join('')}
    <p class="rpNote">Every hero gets the same small bonuses from a page, so pick what fits your hero and lane. Pages are saved on this device.</p>`;
  const f=$('rpFoot');if(f&&f.style)f.innerHTML=`<button type="button" class="back" data-pg="del">Delete page</button><button type="button" class="cta" data-pg="use">Use this page</button>`}
function onEdit(e){const D=RP.D,p=D.pages[edit];const b=e.target.closest('[data-pg],[data-key],[data-row]');if(!b)return;
  const g=b.dataset.pg;
  if(g==='new'){newPage()}
  else if(g==='del'){D.pages.splice(edit,1);if(D.sel===edit)D.sel=-1;else if(D.sel>edit)D.sel--;edit=Math.max(0,edit-1);RP.save();if(!D.pages.length){closeEditor();return}}
  else if(g==='use'){D.sel=edit;RP.save();closeEditor();return}
  else if(g!=null){edit=+g}
  else if(p&&b.dataset.key&&RP.KEYS[b.dataset.key]){p.k=b.dataset.key;RP.save()}
  else if(p&&b.dataset.row!=null){p.s[+b.dataset.row]=+b.dataset.o;RP.save()}
  renderEditor()}
function closeEditor(){if(window.uiShow)uiShow('draft');if(window.renderDraft)renderDraft();else renderRunes()}
const body=$('runeEd');if(body&&body.addEventListener){body.addEventListener('click',onEdit);
  body.addEventListener('input',e=>{if(e.target&&e.target.id==='rpName'){const p=RP.D.pages[edit];if(!p)return;p.n=e.target.value.slice(0,18);RP.save();const t=body.querySelector(`[data-pg="${edit}"]`);if(t)t.textContent=p.n||'Rune page'}});
  body.addEventListener('change',e=>{if(e.target&&e.target.id==='rpName'){const p=RP.D.pages[edit];if(p&&!p.n.trim()){p.n='Page '+(edit+1);RP.save();renderEditor()}}})}
const back=$('rpBack');if(back&&back.addEventListener)back.addEventListener('click',closeEditor);
// online lobby: the same choice, as chips
window.rpLobbyHTML=hero=>{const D=RP.D,p=RP.forHero(hero&&HEROES[hero]?hero:null),K=RP.KEYS[p.k];
  return`<div class="chips"><span class="lab">Runes</span><button aria-pressed="${D.sel<0}" data-on="runes" data-v="-1">Recommended</button>${D.pages.map((q,i)=>`<button aria-pressed="${D.sel===i}" data-on="runes" data-v="${i}">${esc(q.n)}</button>`).join('')}</div><small class="onMode">${esc(K.n)} · ${esc(RP.sum(p))}. Build pages from Classic 5v5's hero screen.</small>`};
window.rpEditor={open:openEditor,click:onEdit,close:closeEditor,get page(){return edit}};   // the tests drive the editor through this
window.rpPick=v=>{const D=RP.D;D.sel=Math.max(-1,Math.min(D.pages.length-1,+v));RP.save();return RP.payload()};
}
