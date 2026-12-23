// ===== Ascent Arena — Story: The Hollow Crown =====
// Ten battles in order, each with a short story before and after it. They get harder as you go: bigger teams,
// more lanes, fog and night, stronger AI, enemies who start ahead, and a boss hero with extra health.
// Winning battles 3, 6 and 10 unlocks three special heroes: story versions of Vael, Selune and Mortis with a
// new skill, a trait of their own and their own colours. Once unlocked they can be picked in any offline match.
// The story sits beside the Ascent: every story battle also counts as a battle for the Ascent and daily missions.
// Loaded last (after practice.js). The rules live in the global ST and touch no DOM, so the server tests can run them.
// Nothing here changes a normal match unless you picked a special hero: every wrapper checks G.story or h.form.
// Wrapped in a function so its helpers never leak into the global scope.
(function(){
const KEY='aa_story';

// ---------- the three special heroes ----------
// Each keeps its base hero's art, passive, finisher and ultimate. Slot 2 is a new skill and the trait is new.
// hp is a health multiplier that keeps each one about as strong as its base hero (server/test/story.test.js duels them).
const FORMS={
  sunforged:{base:'vael',name:'Sunforged Vael',by:'pit',hp:1,lore:'Reforged in the Pit’s furnace, Vael carries the dawn on her blade.',
    skill:['Dawnbreak','nova',11,130,{m:1.1,r:130,slow:.35,dur:1.5}],
    trait:{n:'Dawnfire',d:'Your skills set enemy heroes alight: they burn for 3% of their max health over 2s.'},
    line:{n:'Sunforged',d:'Story reward.',cost:null,tier:'Story',hue:28,sat:1.15,lit:.04,metal:.5,hueVar:10,fx:'ember',col:'#ffb347',c1:'#ff9a2e',c2:'#fff0b0'},
    css:'sepia(.55) saturate(1.7) hue-rotate(-12deg) brightness(1.05)'},
  eclipse:{base:'selune',name:'Eclipse Selune',by:'tower',hp:1.05,lore:'Freed from the Eclipse Tower, Selune now walks between moonlight and shadow.',
    skill:['Eclipse Step','blink',9,200,{d:200}],
    trait:{n:'Eclipse',d:'Your skills slow enemy heroes by 20% for 1.5s.'},
    line:{n:'Eclipse',d:'Story reward.',cost:null,tier:'Story',hue:250,sat:.7,lit:-.06,metal:.35,hueVar:14,fx:'night',col:'#b8a8ff',c1:'#7b6cff',c2:'#1d1840'},
    css:'hue-rotate(200deg) saturate(.9) brightness(.9)'},
  hollow:{base:'mortis',name:'The Hollow King',by:'crown',hp:.95,leech:.15,lore:'Once the thief of the Crown Seal, now its keeper. The dead still answer him.',
    skill:['Crown of Bones','summon',18,0,{pet:'skeleton',dur:12,m:.5,hp:380}],
    trait:{n:'Hollow Crown',d:'You heal for 15% of the damage your skills deal to enemy heroes.'},
    line:{n:'Hollow',d:'Story reward.',cost:null,tier:'Story',hue:285,sat:.6,lit:-.12,metal:.4,hueVar:12,fx:'night',col:'#c9a2ff',c1:'#8a5ccf',c2:'#1f1230'},
    css:'grayscale(.4) hue-rotate(250deg) saturate(1.2) brightness(.78)'}};
const FORM_IDS=Object.keys(FORMS);
const BURN={pct:.03,dur:2,every:.5},SLOW={v:.2,dur:1.5};

// ---------- the ten battles ----------
// mode: duel or custom (custom sets size, lanes, fog, night). theme: summer or snow. diff: AI difficulty for this battle.
// allies/foes: story heroes on each team, in order; the rest of a team is filled at random.
// {k:key, form:special id, boss:health multiplier}. lv: everyone's starting level. foeLv: extra levels for the enemy.
// gold: everyone's starting gold. foeGold: extra gold for the enemy. coins: paid once, on the first win.
const CH=[
  {id:'gate',t:'The Gate Trial',mode:'duel',theme:'summer',diff:'easy',lane:'upm',allies:[],foes:[{k:'reaver'}],coins:100,
    intro:'The Crown Seal that kept the Arena at peace was stolen from the summit. Vael, captain of the Gate, will only train recruits who can hold their own. Her test: beat Reaver, one on one.',
    outro:'Reaver yields and laughs. “You’ll do.” Vael hands you the Gate’s colours. The trail to the summit starts at the river ford.',
    tip:'Last-hit minions for gold and buy an item early. Back off when your health is low.'},
  {id:'ford',t:'Ambush at the Ford',mode:'custom',size:2,lanes:1,fog:true,night:false,theme:'summer',diff:'easy',allies:[{k:'vael'}],foes:[{k:'kagero'},{k:'pyra'}],coins:120,
    intro:'Raiders wait at the ford. Kagero and Pyra serve the thief now, and they have orders to stop anyone climbing. Vael fights beside you.',
    outro:'The raiders scatter. In Pyra’s pack you find a map to the Pit, where the thief’s champion fights for coin.',
    tip:'Stay close to Vael. Two heroes on one target wins fights in a 2v2.'},
  {id:'pit',t:'The Pit Champion',mode:'custom',size:3,lanes:1,fog:false,night:false,theme:'summer',diff:'normal',lv:4,gold:1200,allies:[{k:'vael'},{k:'korrgan'}],foes:[{k:'torva',boss:1.15},{k:'brakka'},{k:'kitsu'}],coins:150,unlock:'sunforged',
    intro:'Everyone in the Pit starts at level 4 with 1,200 gold. Torva, the Pit’s champion, has never lost. Korrgan, an old Pit fighter, joins you for one more brawl.',
    outro:'Torva falls. The Pit’s furnace flares, and Vael walks out of it reforged in sunfire. Kitsu, who fought for Torva, follows you out.',
    tip:'Torva has extra health. Focus Kitsu and Brakka first, then turn on Torva together.'},
  {id:'pass',t:'Winter Pass',mode:'custom',size:3,lanes:2,fog:true,night:false,theme:'snow',diff:'normal',allies:[{k:'vael'},{k:'korrgan'}],foes:[{k:'isolde'},{k:'emberhide'},{k:'kestrel'}],coins:180,
    intro:'Snow covers the mountain pass, and fog hides two lanes. Isolde holds the pass with hunters who know the ice.',
    outro:'The pass is open. From the far side you can see the Eclipse Tower, where the thief keeps Selune prisoner.',
    tip:'Fog hides enemies until you get close. Place wards and watch the other lane.'},
  {id:'raid',t:'Night Raid',mode:'custom',size:4,lanes:3,fog:true,night:true,theme:'summer',diff:'normal',foeLv:1,allies:[{k:'vael'},{k:'korrgan'},{k:'kitsu'}],foes:[{k:'nyx'},{k:'kagero'},{k:'sable'},{k:'ixa'}],coins:200,
    intro:'You raid the thief’s camp under the moon. They saw you coming: their heroes start a level ahead.',
    outro:'Among the camp’s papers is a name. The thief is Mortis, a king who was buried and would not stay down.',
    tip:'The enemy starts a level up. Farm safely early and fight once you catch up.'},
  {id:'tower',t:'The Eclipse Tower',mode:'custom',size:4,lanes:3,fog:true,night:true,theme:'summer',diff:'normal',foeLv:1,foeGold:200,allies:[{k:'vael',form:'sunforged'},{k:'korrgan'},{k:'kitsu'}],foes:[{k:'morwen',boss:1.15},{k:'corvin'},{k:'yara'},{k:'sable'}],coins:250,unlock:'eclipse',
    intro:'Morwen guards the Eclipse Tower with Selune locked at the top. Sunforged Vael leads the charge.',
    outro:'The tower breaks and Selune walks free, changed by the eclipse. She knows where the Crown Seal is kept: the Hollow King’s court.',
    tip:'Morwen has extra health. Sunforged Vael’s skills burn, so fight together.'},
  {id:'blade',t:'Duel of the Wandering Blade',mode:'duel',theme:'summer',diff:'hard',lane:'upm',allies:[],foes:[{k:'jiro',boss:1.1}],coins:300,
    intro:'Jiro, a wandering swordsman, owes the Hollow King a debt. He blocks the bridge and offers a duel: win, and his blade is yours.',
    outro:'Jiro sheathes his sword and bows. “My debt is paid in steel. I will fight with you.”',
    tip:'Jiro hits hard and AI is set to hard. Use your skills on cooldown and fight near your tower.'},
  {id:'keep',t:'Siege of Frostkeep',mode:'custom',size:5,lanes:4,fog:true,night:false,theme:'snow',diff:'normal',foeLv:1,allies:[{k:'vael'},{k:'selune'},{k:'jiro'},{k:'korrgan'}],foes:[{k:'isolde'},{k:'emberhide'},{k:'grumhorn'},{k:'kestrel'},{k:'dhoruk'}],coins:350,
    intro:'The Hollow army holds Frostkeep, the last gate before the summit. Your first full 5v5: four lanes and the jungle.',
    outro:'Frostkeep is yours. Tidewall, its old keeper, was chained in the cellar. He takes up his anchor and joins you.',
    tip:'Push one lane at a time and take the dragon when you can.'},
  {id:'court',t:'The Shadow Court',mode:'custom',size:5,lanes:4,fog:true,night:true,theme:'summer',diff:'hard',allies:[{k:'vael',form:'sunforged'},{k:'selune',form:'eclipse'},{k:'jiro'},{k:'tidewall'}],foes:[{k:'corvin'},{k:'kagero'},{k:'nyx'},{k:'vesper'},{k:'morwen'}],coins:400,
    intro:'The Hollow King’s court of assassins waits in the dark. The AI is set to hard from here on.',
    outro:'The court is broken. Only the summit is left, and the Hollow King is waiting with the Crown Seal.',
    tip:'Assassins jump on whoever stands alone. Move as a group at night.'},
  {id:'crown',t:'The Hollow Crown',mode:'custom',size:5,lanes:4,fog:true,night:true,theme:'snow',diff:'hard',foeLv:1,foeGold:300,allies:[{k:'vael',form:'sunforged'},{k:'selune',form:'eclipse'},{k:'jiro'},{k:'tidewall'}],foes:[{k:'mortis',form:'hollow',boss:1.3},{k:'morwen'},{k:'vesper'},{k:'ashkar'},{k:'sevra'}],coins:600,unlock:'hollow',
    intro:'The summit. The Hollow King wears the Crown Seal, and his army starts ahead in levels and gold. This is the last battle.',
    outro:'The Hollow King kneels, and the Crown Seal returns to the summit. Freed from the curse, he swears to keep it safe and joins you. The Arena is at peace.',
    tip:'The Hollow King heals from his skills and has extra health. Kill his allies first, then surround him.'}];
const IDX={};CH.forEach((c,i)=>IDX[c.id]=i);

// ---------- saved state: {done:['gate',...], pick:{key,form}} ----------
let S=null;
function load(){if(S)return S;let v=null;try{v=JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){}
  const done=Array.isArray(v&&v.done)?v.done.filter(id=>typeof id==='string'&&id in IDX):[];
  S={done:[...new Set(done)],pick:null};const p=v&&v.pick;if(p&&HEROES[p.key])S.pick={key:p.key,form:FORMS[p.form]&&FORMS[p.form].base===p.key?p.form:null};return S}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
const isDone=id=>load().done.includes(id);
const isOpen=i=>i>=0&&i<CH.length&&(i===0||isDone(CH[i-1].id));
const next=()=>{for(let i=0;i<CH.length;i++)if(!isDone(CH[i].id))return i;return -1};
const unlocked=f=>!!FORMS[f]&&isDone(FORMS[f].by);
const progress=()=>load().done.length;

// ---------- making a hero into its special version ----------
function formH(id){const F=FORMS[id],B=HEROES[F.base],H=Object.create(B),[n,t,cd,r,p]=F.skill;
  Object.assign(H,{name:F.name,lore:F.lore,form:id,trait:F.trait,c1:F.line.c1,c2:F.line.c2});
  H.sk=B.sk.map(s=>s);H.sk[1]={n,t,cd,r,p,lv:B.sk[1].lv,d:SKD[t]?SKD[t](p):''};return H}
const HCACHE={};const formDef=id=>HCACHE[id]||(HCACHE[id]=formH(id));
function applyForm(h,id){const F=FORMS[id];if(!h||!F||h.key!==F.base)return false;
  h.H=formDef(id);h.form=id;h.col=F.line.c1;h.skin='story_'+id;h.perk=null;
  calc(h);h.hp=h.maxHp;h.sh=h.st.sh;return true}
// the hidden skin lines draw the special heroes recoloured; they never show in the skin shop
if(typeof HERO_SKINS!=='undefined')for(const id of FORM_IDS)HERO_SKINS.lines['story_'+id]=FORMS[id].line;

// ---------- the hero you play ----------
// pick {key, form}: form is set when you chose a special hero. It applies to your own hero in offline matches only.
function setPick(key,form){const s=load();if(!HEROES[key])return false;form=form&&unlocked(form)&&FORMS[form].base===key?form:null;s.pick={key,form};save();return true}
const pickForm=key=>{const p=load().pick;return p&&p.key===key&&p.form&&unlocked(p.form)?p.form:null};

// ---------- starting a battle ----------
let ARMED=-1;
function battleOpts(b,hero,lane){const duel=b.mode==='duel';
  return{mode:b.mode,size:duel?1:b.size,lanes:duel?1:b.lanes,fog:duel?true:!!b.fog,night:duel?false:!!b.night,speed:1,theme:b.theme||'summer',hero,lane:b.lane||lane||'upm'}}
// Sets up battle i for hero key (and special form) through the normal setupMatch, then puts the story cast in.
function begin(i,key,form){const b=CH[i];if(!b||!HEROES[key])return null;setPick(key,form);ARMED=i;
  try{setupMatch(battleOpts(b,key,b.lane))}finally{ARMED=-1}return G.me}
function setLevel(h,lv){lv=Math.max(1,Math.min(typeof MAXLV==='number'?MAXLV:15,Math.round(lv)));
  while(h.lv<lv){h.lv++;h.pts++;if(h.sr)h.sp=(h.sp||0)+1}
  h.xp=0;calc(h);for(let n=0;h.sr&&h.sp>0&&n<20;n++){const sp=h.sp;aiLearn(h);if(h.sp===sp)break}if(h.ai&&h.pts&&typeof aiSpend==='function')aiSpend(h)}
function stage(b){const me=G.me,mine=heroes();
  const used=new Set([me.key]);const cast=t=>(t?b.foes:b.allies).filter(c=>t||c.k!==me.key);
  for(const t of[0,1])for(const c of cast(t))used.add(c.k);
  const fresh=()=>{const k=Object.keys(HEROES).filter(x=>!used.has(x)),c=k[Math.random()*k.length|0];used.add(c);return c};
  for(const t of[0,1]){const list=mine.filter(h=>h.team===t&&h!==me),cs=cast(t);
    list.forEach((old,j)=>{const c=cs[j];let key=c?c.k:old.key;if(!c&&used.has(key))key=fresh();else if(!c)used.add(key);
      if(key===old.key&&!c)return;
      const h=mkHero(key,t,true,old.lane);h.x=old.x;h.y=old.y;G.units[G.units.indexOf(old)]=h;
      if(c&&c.form)applyForm(h,c.form);if(c&&c.boss){h.boss=c.boss;calc(h);h.hp=h.maxHp}})}
  for(const h of heroes()){const foe=h.team!==me.team;
    if(b.gold)h.gold=b.gold+(foe&&b.foeGold||0);else if(foe&&b.foeGold)h.gold+=b.foeGold;
    const lv=(b.lv||1)+(foe&&b.foeLv||0);if(lv>h.lv)setLevel(h,lv);h.hp=h.maxHp;h.sh=h.st.sh}
  G.story=b.id;return me}

// ---------- the end of a battle ----------
// Returns what changed: {first, coins, unlock, next}. Coins are paid once, on the first win.
function finish(id,win){const i=IDX[id];if(i==null)return null;const b=CH[i],s=load(),first=!!win&&!s.done.includes(id);
  if(first){s.done.push(id);save()}
  const n=win&&i+1<CH.length?i+1:-1;
  return{win:!!win,first,coins:first?b.coins:0,unlock:first&&b.unlock||null,next:n}}

// ---------- wrappers: the story only acts in its own battles, and specials only on heroes that have a form ----------
// A new match always clears the story flag; setupMatch puts it back when a story battle is armed.
{const _sw=setupWorld;setupWorld=function(m,k,l){G.story=null;return _sw(m,k,l)}}
{const _sm=setupMatch;setupMatch=function(o){if(ARMED<0)return _sm(o);const b=CH[ARMED];ARMED=-1;const r=_sm(battleOpts(b,o.hero,o.lane));stage(b);return r}}
{const _mk=mkHero;mkHero=function(k,team,ai,lane){const h=_mk(k,team,ai,lane);
  if(!ai&&!(typeof G!=='undefined'&&G.net)){const f=pickForm(k);if(f)applyForm(h,f)}return h}}
{const _c=calc;calc=function(h){_c(h);if(!h||h.kind!=='hero')return;const m=(h.form?FORMS[h.form].hp:1)*(h.boss||1);if(m===1)return;
  const prev=h.maxHp,raw=h.st.hp,want=Math.round(raw*m);h.st.hp=want;h.maxHp=want;h.hp=Math.max(0,Math.min(want,h.hp+(want-prev)))}}
// The AI's difficulty in a story battle is the battle's own; your saved setting is untouched and comes back after.
{let real=SET.diff;const story=()=>typeof G!=='undefined'&&G.story&&G.running&&IDX[G.story]!=null?CH[IDX[G.story]].diff:null;
  Object.defineProperty(SET,'diff',{configurable:true,enumerable:true,get(){return story()||real},set(v){real=v}});
  const _ss=saveSet;saveSet=function(){const s=G.story;G.story=null;try{return _ss()}finally{G.story=s}}}
// Traits: Dawnfire (burn), Eclipse (slow), Hollow Crown (heal). They act on skill hits on enemy heroes, not basic attacks.
{let busy=false;const _h=hurt;hurt=function(src,t,a,atk){
  const f=!busy&&!atk&&src&&src.form&&t&&t.kind==='hero'&&t.team!==src.team&&!t.dead?src.form:null;
  if(!f)return _h(src,t,a,atk);
  const before=t.hp+Math.max(0,t.sh||0);busy=true;let r;try{r=_h(src,t,a,atk)}finally{busy=false}
  const dealt=Math.max(0,before-(t.dead?0:t.hp+Math.max(0,t.sh||0)));
  if(f==='sunforged'&&!t.dead)t.stBurn={src,left:BURN.dur,tick:BURN.every,per:t.maxHp*BURN.pct*BURN.every/BURN.dur};
  else if(f==='eclipse'&&!t.dead){if(!(t.slowT>0&&t.slow>SLOW.v)){t.slow=SLOW.v;t.slowT=Math.max(t.slowT||0,SLOW.dur)}}
  else if(f==='hollow'&&dealt>0&&!src.dead&&typeof healU==='function')healU(src,dealt*FORMS.hollow.leech,true);
  return r};
  HOOK.update.push(dt=>{for(const u of G.units){const B=u.stBurn;if(!B)continue;
    if(u.dead||B.src.team===u.team){u.stBurn=null;continue}
    B.left-=dt;B.tick-=dt;if(B.tick<=0){B.tick+=BURN.every;busy=true;try{_h(B.src,u,B.per,false)}finally{busy=false}}
    if(B.left<=0)u.stBurn=null}})}

const ST={CH,FORMS,FORM_IDS,IDX,load,save,isDone,isOpen,next,unlocked,progress,setPick,pickForm,battleOpts,begin,stage,finish,applyForm,formDef,play:(i,k,f)=>play(i,k,f),
  reset(){S={done:[],pick:null};save()},armed:()=>ARMED,arm(i){ARMED=CH[i]?i:-1}};
globalThis.ST=ST;

// ======================= screens (browser only) =======================
const $=id=>document.getElementById(id);
const esc=s=>window.uiEsc?uiEsc(s):String(s);
const modeText=b=>b.mode==='duel'?'1v1 duel':`${b.size}v${b.size} · ${b.lanes} lane${b.lanes>1?'s':''}`;
const extras=b=>[b.theme==='snow'?'Winter':'',b.fog&&b.mode!=='duel'?'Fog':'',b.night?'Night':''].filter(Boolean).join(' · ');
const DIFF_N={easy:'Easy',normal:'Normal',hard:'Hard'};
function face(c){const id=c.form,H=id?formDef(id):HEROES[c.k];
  return`<span class="stFace${id?' stf-'+id:''}${c.boss?' boss':''}" title="${esc(H.name)}">${portrait(H)}</span>`}
function formCard(id,sel){const F=FORMS[id],H=formDef(id),on=unlocked(id),b=CH[IDX[F.by]];
  return`<div class="stForm${on?'':' locked'}${sel?' sel':''}"><span class="stFace stf-${id}">${portrait(H)}</span><div><b>${esc(F.name)}</b>
    <small>${on?esc(F.trait.n)+': '+esc(F.trait.d):'Win battle '+(IDX[F.by]+1)+', '+esc(b.t)+', to unlock'}</small></div></div>`}

let view=-1;   // -1: the list of battles; otherwise the battle being looked at
function render(){const body=$('stBody');if(!body)return;const s=load();
  if(view<0){const n=next();
    body.innerHTML=`<p class="stLead">The Crown Seal has been stolen from the summit. Win ten battles to take it back. ${progress()} of 10 won.</p>
      <div class="stForms">${FORM_IDS.map(id=>formCard(id)).join('')}</div>
      <ol class="stList">${CH.map((b,i)=>{const done=isDone(b.id),open=isOpen(i),boss=b.foes.find(f=>f.boss)||b.foes[0];
        return`<li><button class="stRow${done?' done':''}${i===n?' now':''}" data-st="${i}" ${open?'':'disabled'} aria-label="Battle ${i+1}: ${esc(b.t)}${done?', won':open?'':', locked'}">
          <span class="stNum">${i+1}</span>${face(boss)}<span class="stTx"><b>${esc(b.t)}</b><small>${modeText(b)} · ${DIFF_N[b.diff]}${extras(b)?' · '+extras(b):''}</small></span>
          <span class="stRw">${done?'Won':open?(b.unlock?'Unlocks '+esc(FORMS[b.unlock].name):b.coins+' coins'):'Locked'}</span></button></li>`}).join('')}</ol>`;
    return}
  const b=CH[view],foes=new Set(b.foes.map(f=>f.k)),pool=Object.keys(HEROES).filter(k=>!foes.has(k)&&(!window.isUnlocked||isUnlocked(k)));
  let p=s.pick;if(!p||foes.has(p.key)||(!pool.includes(p.key)&&!(p.form&&unlocked(p.form)))){p={key:pool[0]||'warden',form:null}}
  const opts=FORM_IDS.filter(id=>unlocked(id)&&!foes.has(FORMS[id].base)).map(id=>({key:FORMS[id].base,form:id})).concat(pool.map(k=>({key:k,form:null})));
  const done=isDone(b.id),H=p.form?formDef(p.form):HEROES[p.key];
  body.innerHTML=`<div class="stScene">${face(b.foes.find(f=>f.boss)||b.foes[0])}<div><small>Battle ${view+1} of 10</small><h2>${esc(b.t)}</h2><p>${esc(b.intro)}</p></div></div>
    <div class="stFacts"><span><b>${modeText(b)}</b>${extras(b)||'Clear skies'}</span><span><b>${DIFF_N[b.diff]}</b>AI difficulty</span>
      <span><b>${done?'Replay':b.coins+' coins'}</b>${done?'Won before':'First win'}</span>${b.unlock?`<span><b>${esc(FORMS[b.unlock].name)}</b>${done||unlocked(b.unlock)?'Unlocked':'Unlocks on a win'}</span>`:''}</div>
    <div class="stTeams"><div><small>With you</small>${b.allies.length?b.allies.map(face).join(''):'<em>You fight alone</em>'}</div><div><small>Against you</small>${b.foes.map(face).join('')}</div></div>
    <h3>Your hero</h3><div class="stPick">${opts.map(o=>{const OH=o.form?formDef(o.form):HEROES[o.key],sel=o.key===p.key&&(o.form||null)===(p.form||null);
      return`<button class="stP${sel?' sel':''}${o.form?' sp':''}" data-sp="${o.key}" data-sf="${o.form||''}" aria-pressed="${sel}">${face({k:o.key,form:o.form})}<span>${esc(OH.name)}</span></button>`}).join('')}</div>
    <div class="dfoot"><div>Playing <b>${esc(H.name)}</b>${p.form?' · '+esc(FORMS[p.form].trait.n):''}</div><button class="cta" id="stGo" data-key="${p.key}" data-form="${p.form||''}">Start battle</button></div>`}

function openStory(i){view=i==null?-1:i;render();if(window.uiShow)uiShow('story');const sc=$('story');if(sc&&sc.scrollTo)sc.scrollTo(0,0)}
function play(i,key,form){if(!isOpen(i)||!HEROES[key])return;setPick(key,form);ARMED=i;
  try{window.startGame('classic',key,CH[i].lane||'upm',true)}finally{ARMED=-1}}

function bind(){const sc=$('story');if(!sc||!sc.addEventListener)return;
  sc.addEventListener('click',e=>{const t=e.target.closest&&e.target;if(!t)return;
    const row=t.closest('[data-st]');if(row&&!row.disabled){openStory(+row.dataset.st);return}
    const sp=t.closest('[data-sp]');if(sp){setPick(sp.dataset.sp,sp.dataset.sf||null);render();return}
    if(t.closest('#stGo')){const g=t.closest('#stGo');play(view,g.dataset.key,g.dataset.form||null);return}
    if(t.closest('#stBack')){if(view>=0)openStory(-1);else if(window.uiShow)uiShow('lobby')}});
  const lb=$('storyB');if(lb&&lb.addEventListener)lb.addEventListener('click',()=>openStory(-1))}
if(window.SCREENS&&!SCREENS.includes('story'))SCREENS.push('story');
bind();

// the lobby button shows how far you are
function lobbyBtn(){const b=$('storyB');if(!b)return;const n=progress(),nx=next();
  b.innerHTML=`<b>Story ${n}/10</b><span>${nx<0?'The Crown Seal is home':esc(CH[nx].t)}</span>`}
{const _rl=window.renderLobby;if(_rl)window.renderLobby=function(){_rl();lobbyBtn()};lobbyBtn()}

// After a story battle: the outro, coins and unlocks, and buttons for the next battle.
{const _end=UI.end;UI.end=function(win){const id=G.story;if(!id||!G.running)return _end(win);
  const me=G.me;_end(win);G.story=null;const r=finish(id,win);if(!r)return;
  if(r.coins&&window.Wallet&&Wallet.earn)Wallet.earn(r.coins);
  const b=CH[IDX[id]];
  try{const x=$('ovX');if(!x)return;const nb=r.next>=0?CH[r.next]:null;
    const html=`<div class="stEnd"><small>Story · Battle ${IDX[id]+1}: ${esc(b.t)}</small><p>${esc(win?b.outro:'Not this time. '+b.tip)}</p>
      ${r.coins?`<div class="rw"><span>+${r.coins} story coins</span></div>`:''}
      ${r.unlock?`<div class="stUnl">${formCard(r.unlock)}<b>New hero unlocked</b><small>Pick ${esc(FORMS[r.unlock].name)} in the story or from ${esc(HEROES[FORMS[r.unlock].base].name)}’s card in the hero draft.</small></div>`:''}
      ${win&&IDX[id]===CH.length-1&&r.first?'<p class="stFin">You finished the story. Every battle stays open to replay.</p>':''}
      <div class="stBtns">${win&&nb?`<button class="cta" data-stend="next">Next: ${esc(nb.t)}</button>`:''}${!win?'<button class="cta" data-stend="again">Try again</button>':''}<button class="back" data-stend="list">Story</button></div></div>`;
    if(x.insertAdjacentHTML)x.insertAdjacentHTML('afterbegin',html);
    const ag=$('ovAgain');if(ag)ag.hidden=true;
    const key=me.key,form=me.form||null,i=IDX[id];
    for(const bt of x.querySelectorAll('[data-stend]'))bt.onclick=()=>{const a=bt.dataset.stend;
      if(a==='next')openStory(r.next);else if(a==='again')play(i,key,form);else openStory(-1)};
    lobbyBtn()}catch(e){}}}

// ---------- the hero draft: special heroes sit next to their base hero once unlocked ----------
{const grid=$('dGrid');
  function addCards(){const g=$('dGrid');if(!g||!g.querySelector)return;const p=load().pick;
    for(const id of FORM_IDS){if(!unlocked(id))continue;const base=g.querySelector(`[data-h="${FORMS[id].base}"]`);if(!base||g.querySelector(`[data-sform="${id}"]`))continue;
      const H=formDef(id),sel=p&&p.form===id&&base.classList.contains('sel');if(sel)base.classList.remove('sel');
      base.insertAdjacentHTML('afterend',`<button class="hc stHc stf-${id}${sel?' sel':''}" data-sform="${id}" style="--rc:${ROLE[H.role].c}">${window.heroCardInner?heroCardInner(H):esc(H.name)}<i class="stTag">Story</i></button>`)}
    const pk=$('dPick');if(p&&p.form&&pk&&window.uiDraft&&uiDraft().dHero===p.key){const b=pk.querySelector('b');if(b&&b.textContent!==FORMS[p.form].name){b.textContent=FORMS[p.form].name;const a=pk.querySelector('.dpA');if(a){a.classList.add('stf-'+p.form);a.innerHTML=portrait(formDef(p.form))}}}}
  if(grid&&grid.addEventListener){
    grid.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-sform],[data-h]');if(!t)return;
      if(t.dataset.sform){const id=t.dataset.sform;setPick(FORMS[id].base,id);if(window.uiDraftSet)uiDraftSet(FORMS[id].base);addCards()}
      else{const p=load().pick;if(p&&p.form)setPick(t.dataset.h,null)}});
    try{const mo=new MutationObserver(()=>addCards());mo.observe(grid,{childList:true});const pk=$('dPick');if(pk)mo.observe(pk,{childList:true})}catch(e){}}
  // a special hero counts as unlocked for the draft when you picked it, even if you don't own its base hero
  const _iu=window.isUnlocked;if(_iu)window.isUnlocked=k=>_iu(k)||!!pickForm(k)}

// ---------- styles ----------
if(document.createElement&&document.head){const st=document.createElement('style');st.textContent=`
.mrow.slim{grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr) minmax(0,1fr)}
.mode.slim.story{background:linear-gradient(180deg,rgba(201,162,255,.16),transparent 45%),linear-gradient(165deg,#221a2e,#0f0c14 70%)}
.mode.slim.story b{color:#e7d6ff}
${FORM_IDS.map(id=>`.stf-${id} img,.stf-${id} .pimg,.stf-${id}>svg image{filter:${FORMS[id].css}}`).join('\n')}
.stLead{color:var(--mute);max-width:70ch;margin:0 0 12px}
.stForms{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;margin-bottom:14px}
.stForm{display:flex;gap:10px;align-items:center;padding:8px 10px;border-radius:12px;border:1px solid rgba(201,162,255,.45);background:linear-gradient(160deg,rgba(60,40,90,.45),rgba(14,10,20,.8))}
.stForm.locked{border-color:var(--line);background:var(--panel)}.stForm.locked .stFace{filter:grayscale(1) brightness(.45)}
.stForm b{display:block;color:#e7d6ff;font-size:17px}.stForm small{color:var(--mute);font-size:13px;line-height:1.25;display:block}
.stFace{flex:none;display:inline-block;width:46px;height:54px;border-radius:9px;overflow:hidden;border:1px solid var(--line);background:#120e0c;vertical-align:middle}
.stFace .hart,.stFace svg,.stFace img{width:100%;height:100%;display:block;object-fit:cover}
.stFace.boss{border-color:#ffcf5a;box-shadow:0 0 0 1px rgba(255,207,90,.5),0 0 10px rgba(255,207,90,.35)}
.stList{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.stRow{width:100%;display:flex;align-items:center;gap:10px;min-height:64px;padding:6px 12px 6px 8px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--ink);text-align:left;font:inherit;cursor:pointer}
.stRow:disabled{opacity:.5;cursor:not-allowed}.stRow.now{border-color:#c9a2ff;box-shadow:0 0 0 1px rgba(201,162,255,.5)}.stRow.done{border-color:rgba(143,227,168,.45)}
.stNum{flex:none;width:30px;font:900 22px Cinzel,serif;color:var(--gold);text-align:center}
.stTx{flex:1;min-width:0}.stTx b{display:block;font-size:18px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.stTx small{color:var(--mute);font-size:13px}
.stRw{flex:none;font-size:13px;color:#ffe08a;text-align:right;max-width:34%}.stRow.done .stRw{color:#8fe3a8}
.stScene{display:flex;gap:14px;align-items:flex-start;padding:12px;border-radius:14px;border:1px solid rgba(201,162,255,.4);background:linear-gradient(160deg,rgba(60,40,90,.4),rgba(14,10,20,.85));margin-bottom:10px}
.stScene .stFace{width:84px;height:100px}.stScene small{color:#c9a2ff;letter-spacing:.08em;text-transform:uppercase;font-size:12px}
.stScene h2{margin:2px 0 6px;font:700 clamp(20px,3.4vw,28px) Cinzel,serif;color:var(--gold)}.stScene p{margin:0;max-width:70ch;line-height:1.35}
.stFacts{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}.stFacts span{padding:6px 10px;border-radius:10px;background:var(--panel);border:1px solid var(--line);color:var(--mute);font-size:13px}
.stFacts b{display:block;color:var(--ink);font-size:16px}
.stTeams{display:flex;flex-wrap:wrap;gap:16px;margin-bottom:10px}.stTeams small{display:block;color:var(--mute);margin-bottom:4px}.stTeams .stFace{margin-right:4px}.stTeams em{color:var(--mute)}
.screen h3{font:700 18px Cinzel,serif;color:var(--gold);margin:10px 0 6px}
.stPick{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:6px;margin-bottom:84px}
.stP{display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 4px;min-height:44px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--ink);font:600 13px/1.1 'Barlow Condensed',sans-serif;cursor:pointer}
.stP.sel{border-color:var(--gold);box-shadow:0 0 0 1px var(--gold)}.stP.sp{border-color:rgba(201,162,255,.6)}.stP span:last-child{text-align:center}
.stEnd{text-align:left;padding:10px 12px;border-radius:12px;border:1px solid rgba(201,162,255,.45);background:linear-gradient(160deg,rgba(60,40,90,.45),rgba(14,10,20,.85));margin-bottom:10px}
.stEnd>small{color:#c9a2ff;letter-spacing:.06em;text-transform:uppercase;font-size:12px}.stEnd p{margin:4px 0 8px;line-height:1.35}
.stUnl{margin:8px 0}.stUnl>b{display:block;color:#e7d6ff;margin-top:6px}.stUnl>small{color:var(--mute)}
.stBtns{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}.stBtns button{min-height:44px}
.hc.stHc{position:relative;border-color:rgba(201,162,255,.65)}.stTag{position:absolute;top:6px;right:6px;font:700 11px 'Barlow Condensed',sans-serif;letter-spacing:.08em;text-transform:uppercase;font-style:normal;color:#1f1230;background:#c9a2ff;border-radius:6px;padding:1px 6px}
@media (max-height:460px){.stPick{margin-bottom:70px}.stScene .stFace{width:60px;height:72px}}
`;document.head.appendChild(st)}

// ---------- a gold crown over boss heroes in story battles ----------
{const _ds=drawHeroSprite;drawHeroSprite=function(g,h,T){_ds(g,h,T);if(!h||!h.boss||h.dead||!G.story||h._snap)return;
  const x=h.x,y=h.y-(h.r||17)*2.6+Math.sin((T||0)*3)*1.5,s=7;g.save();g.fillStyle='#ffcf5a';g.strokeStyle='#5a3a10';g.lineWidth=1.2;
  g.beginPath();g.moveTo(x-s,y+s*.5);g.lineTo(x-s,y-s*.3);g.lineTo(x-s*.5,y+s*.1);g.lineTo(x,y-s*.6);g.lineTo(x+s*.5,y+s*.1);g.lineTo(x+s,y-s*.3);g.lineTo(x+s,y+s*.5);g.closePath();g.fill();g.stroke();g.restore()}}
})();
