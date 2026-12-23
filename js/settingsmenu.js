// ===== Ascent Arena — the Settings menu: which tab each setting sits on, and how a row reads and writes SET =====
// No DOM here: js/hud.js draws the menu from this, and server/test/settingsmenu.test.js checks it.
// To add a setting, add a row to one of the tabs below. Row kinds:
//   range  — a slider; SET[key] is a number between min and max
//   toggle — a switch; SET[key] is true or false (invert:true shows the opposite, for keys named the other way round)
//   choice — buttons side by side; opts is a list of [value, label], SET[key] is one of the values
//   show   — a switch for one part of the battle screen; stored as SET.hide[key] (on = shown)
//   hud    — the interface preset (Full, Minimal, Clean); stored as SET.hudMode, sets SET.hide
//   action — a button that runs something (the layout editor)
const SettingsMenu=(()=>{
const HUDPARTS=[['stats','Stats bar'],['level','Level and XP'],['items','Item bar, quick-buy and buffs'],['timers','Objective timers'],['minimap','Minimap'],['feed','Kill feed'],['chat','Chat button and messages'],['extra','Extra buttons (Minion, Tower, Ward, item)']];
// what each interface preset hides; anything else is Custom
const HUDPRESET={full:[],min:['stats','timers','chat','items'],clean:['stats','timers','chat','items','extra','feed','minimap','level']};
const HUDNAME={full:'Full',min:'Minimal',clean:'Clean',custom:'Custom'};

const TABS=[
  {id:'game',label:'Game',rows:[
    {kind:'choice',key:'diff',label:'AI difficulty',opts:[['easy','Easy'],['normal','Normal'],['hard','Hard']],note:'How well computer heroes play'},
    {kind:'toggle',key:'free',label:'Free play: all heroes unlocked'},
    {kind:'toggle',key:'autoAtk',label:'Auto-attack when standing still'}]},
  {id:'controls',label:'Controls',rows:[
    {kind:'choice',key:'joyFixed',label:'Joystick',opts:[[false,'Floating'],[true,'Fixed']],note:'Floating appears where your thumb lands'},
    {kind:'range',key:'zoom',label:'Camera zoom',min:.75,max:1.4,step:.05},
    {kind:'action',key:'layout',label:'Button layout',button:'Customize',note:'Drag buttons during a match'}]},
  {id:'sound',label:'Sound',rows:[
    {kind:'range',key:'sfx',label:'Sound effects',min:0,max:1,step:.05},
    {kind:'range',key:'music',label:'Music',min:0,max:1,step:.05}]},
  {id:'display',label:'Display',rows:[
    {kind:'range',key:'ui',label:'Interface size',min:.8,max:1.3,step:.05},
    {kind:'choice',key:'fx',label:'Effects quality',opts:[['high','High'],['med','Medium'],['low','Low']],note:'Medium uses a softer map and drops weather and footstep dust; Low runs smoothest on older phones'},
    {kind:'toggle',key:'cb',label:'Colour-blind team colours (blue / orange)'},
    {kind:'toggle',key:'shake',label:'Screen shake'},
    {kind:'toggle',key:'fps',label:'Show frame rate'}]},
  {id:'hud',label:'HUD',rows:[
    {kind:'hud',key:'hudMode',label:'Interface',opts:[['full','Full'],['min','Minimal'],['clean','Clean']]},
    {kind:'head',label:'Show on the battle screen'},
    ...HUDPARTS.map(([key,label])=>({kind:'show',key,label}))]}];

const tab=id=>TABS.find(t=>t.id===id)||TABS[0];
const row=key=>{for(const t of TABS)for(const r of t.rows)if(r.key===key)return r;return null};
// the preset whose hidden parts match exactly, or 'custom'
function presetOf(hide){const off=Object.keys(hide||{}).filter(k=>hide[k]).sort().join();
  for(const m of Object.keys(HUDPRESET))if(HUDPRESET[m].slice().sort().join()===off)return m;return'custom'}
function hidePreset(m){const h={};for(const k of HUDPRESET[m]||[])h[k]=true;return h}

// what the row shows now
function get(S,r){switch(r.kind){
  case'range':return +S[r.key];
  case'toggle':return r.invert?!S[r.key]:!!S[r.key];
  case'choice':{const v=S[r.key];return r.opts.some(o=>o[0]===v)?v:r.opts[0][0]}
  case'show':return!(S.hide&&S.hide[r.key]);
  case'hud':return S.hudMode||presetOf(S.hide);
  default:return null}}
// index of the chosen option, for buttons in the DOM (values can be true/false, so pass the index)
function optIndex(S,r){const v=get(S,r);return r.opts.findIndex(o=>o[0]===v)}

// write a value from the menu into S; returns which parts of the game need refreshing
function set(S,r,val){const out={hud:false,lobby:false,modes:false};switch(r.kind){
  case'range':{const n=Math.min(r.max,Math.max(r.min,+val));S[r.key]=Number.isFinite(n)?n:S[r.key];break}
  case'toggle':S[r.key]=r.invert?!val:!!val;if(r.key==='free')out.lobby=true;break;
  case'choice':{const o=r.opts[val|0];if(o)S[r.key]=o[0];if(r.key==='diff')out.modes=true;break}
  case'show':S.hide=Object.assign({},S.hide);if(val)delete S.hide[r.key];else S.hide[r.key]=true;S.hudMode=presetOf(S.hide);out.hud=true;break;
  case'hud':{const m=(r.opts[val|0]||[])[0];if(m){S.hudMode=m;S.hide=hidePreset(m)}out.hud=true;break}}
  return out}

// Reset puts every setting in the menu back, the battle-screen parts too
function reset(S,DEF){Object.assign(S,DEF);S.hide={};S.hudMode='full';S.shake=true;S.fps=false;return S}
// readable value for a slider
const pct=v=>Math.round(v*100)+'%';
return{TABS,HUDPARTS,HUDPRESET,HUDNAME,tab,row,get,set,optIndex,presetOf,hidePreset,reset,pct}})();
if(typeof window!=='undefined')window.SettingsMenu=SettingsMenu;
