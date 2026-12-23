// ===== Ascent Arena — skins: catalog, ownership and the recolour maths (no DOM) =====
// Every hero has the same set of skin lines; a skin's id is "<hero>.<line>", for example "warden.frost".
// Each skin line (not Classic) also gives the hero wearing it one small perk in a match: a 10 to 15 percent
// stat boost, free Swift Boots that use no item slot, or the level 6 special from the start. See PERKS below.
// Skins are bought with in-game coins or earned (Veteran: reach Expert mastery with the hero).
// There is no real-money store. Other features grant skins as rewards with HERO_SKINS.grant(id).
// Loaded on the server too, so a player's chosen skin can be checked and sent to everyone.
{
// hue: target hue in degrees for coloured cloth and armour. sat: saturation multiplier.
// lit: lightness shift. metal: how far grey and white parts (steel, bone, cloth) take the new hue.
// hueVar: how much of the original hue variation is kept, so two-tone outfits stay two-tone.
// fx: the small moving effect drawn around the hero in a match. col: the skin's accent colour.
const LINES={
  classic:{n:'Classic',d:'The hero as first painted.',cost:0,tier:'Base'},
  frost:{n:'Frostforged',d:'Ice-blue armour and drifting frost.',cost:300,tier:'Rare',hue:198,sat:.85,lit:.06,metal:.3,hueVar:14,fx:'frost',col:'#9fe4ff',c1:'#7fd0ff',c2:'#dff4ff'},
  ember:{n:'Emberheart',d:'Crimson and flame, with rising sparks.',cost:300,tier:'Rare',hue:10,sat:1.05,lit:0,metal:.18,hueVar:16,fx:'ember',col:'#ff8a4a',c1:'#e8462e',c2:'#ffb347'},
  grove:{n:'Wildgrove',d:'Moss and leaf green, with falling leaves.',cost:300,tier:'Rare',hue:112,sat:.8,lit:-.02,metal:.15,hueVar:18,fx:'grove',col:'#8fe07a',c1:'#4fa84a',c2:'#c8e87a'},
  night:{n:'Nightshade',d:'Deep violet and shadow wisps.',cost:450,tier:'Epic',hue:272,sat:.85,lit:-.08,metal:.28,hueVar:12,fx:'night',col:'#c39bff',c1:'#6a3fb0',c2:'#2b1a48'},
  gilded:{n:'Gilded',d:'Polished gold and a shimmer of light.',cost:800,tier:'Legendary',hue:43,sat:1.15,lit:.08,metal:.6,hueVar:8,fx:'gilded',col:'#ffd76a',c1:'#e8b830',c2:'#fff2b0'},
  veteran:{n:'Veteran',d:'Earned: reach Expert mastery with this hero.',cost:null,mast:150,tier:'Earned',hue:352,sat:.55,lit:-.04,metal:.12,hueVar:10,fx:'',col:'#e06a6a',c1:'#9a2c34',c2:'#c8c8d0'}
};
// ---------- perks: one small edge per skin line, applied in matches ----------
// st: percent boosts to the hero's stats after items and runes. boots: Swift Boots's stats while the hero owns no
// boots, using no item slot (buying other boots replaces them). ult: the special (third skill) at rank 1 from level 1.
const PERK={
  frost:{n:'Frost Stride',d:'+10% move speed.',s:'+10% speed',st:{spd:.10}},
  ember:{n:'Kindled Strikes',d:'+12% attack damage.',s:'+12% damage',st:{dmg:.12}},
  grove:{n:'Deep Roots',d:'+15% max health.',s:'+15% health',st:{hp:.15}},
  night:{n:'Shadow Step',d:'Start with free Swift Boots that use no item slot. Buying other boots replaces them.',s:'Free boots',boots:'sboots'},
  gilded:{n:'Early Ascent',d:'Your special, normally learned at level 6, is ready at rank 1 from the start.',s:'Special at level 1',ult:true},
  veteran:{n:'Battle Rhythm',d:'+15% attack speed.',s:'+15% attack speed',st:{as:.15}}};
for(const k in PERK)LINES[k].perk=PERK[k];
// Switches: on turns every perk on or off; ranked decides whether perks count in ranked matches.
// Online the server can't check that a player owns the skin they send (skins are saved in the browser),
// so set ranked to false to keep ranked matches to the heroes' own numbers.
const PERKS={on:true,ranked:true};
const perkOn=(line,o)=>PERKS.on&&!!PERK[line]&&!(o&&o.ranked&&!PERKS.ranked);
const hasBoots=h=>h.items.some(i=>i.c==='Boots');
const freeBoots=h=>!!(h&&h.perk&&h.perk.boots&&!hasBoots(h));
// call after the hero's skin is set (h.skin). o.ranked: this is a ranked match. Returns the perk, or null.
function applyPerk(h,o){if(!h||h.kind!=='hero')return null;const line=h.skin;h.perk=null;if(!perkOn(line,o))return null;
  const P=h.perk=PERK[line];if(P.ult&&h.sr&&h.sr[2]<1)h.sr[2]=1;
  calc(h);h.hp=h.maxHp;h.sh=h.st.sh;return P}
// added after items, role defences, runes and the balance pass
if(typeof calc==='function'){const _c=calc;calc=function(h){const hp0=h.hp,max0=h.maxHp;_c(h);const P=h.perk;if(!P)return;const s=h.st;
  if(P.boots&&!hasBoots(h)&&typeof IT==='object'&&IT[P.boots]){const b=itemStats(IT[P.boots],1);for(const k in b)if(k in s)s[k]+=b[k]}
  const st=P.st||{};if(st.spd)s.spd*=1+st.spd;if(st.dmg)s.dmg*=1+st.dmg;if(st.as)s.as=Math.min(2.5,s.as*(1+st.as));
  if(st.hp){s.hp*=1+st.hp;h.maxHp=s.hp;h.hp=max0?Math.min(h.maxHp,hp0+(h.maxHp-max0)):Math.min(h.hp,h.maxHp)}}}
// free boots: don't sell Swift Boots on top of them, and the auto-buy skips boots while they're free
if(typeof canBuy==='function'){const _cb=canBuy;canBuy=function(h,it){if(freeBoots(h)&&it&&it.id===h.perk.boots)return'Free with your skin';return _cb(h,it)}}
if(typeof nextBuild==='function'){const _nb=nextBuild;nextBuild=function(h){if(!freeBoots(h))return _nb(h);const items=h.items;
  h.items=items.concat([{id:h.perk.boots,c:'Boots',tier:1,t:1}]);try{return _nb(h)}finally{h.items=items}}}

const ORDER=Object.keys(LINES);
const KEY='aa_skins';

// ---------- saved state: {own:["warden.frost",...], eq:{warden:"frost"}} ----------
let S=null;
function load(){if(S)return S;let v=null;try{v=JSON.parse(globalThis.localStorage&&localStorage.getItem(KEY)||'null')}catch(e){}
  S={own:Array.isArray(v&&v.own)?v.own.filter(x=>typeof x==='string'):[],eq:v&&v.eq&&typeof v.eq==='object'?v.eq:{}};return S}
function save(){try{if(globalThis.localStorage)localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}

const heroOk=h=>typeof HEROES!=='undefined'&&!!HEROES[h];
const valid=line=>typeof line==='string'&&Object.prototype.hasOwnProperty.call(LINES,line);
// "warden.frost" or ("warden","frost") -> ["warden","frost"], or null if either part is unknown
function split(a,b){let h=a,l=b;if(b===undefined&&typeof a==='string'){const i=a.lastIndexOf('.');h=a.slice(0,i);l=a.slice(i+1)}return heroOk(h)&&valid(l)?[h,l]:null}

function owns(a,b){const p=split(a,b);if(!p)return false;return p[1]==='classic'||load().own.includes(p[0]+'.'+p[1])}
function equipped(h){const l=load().eq[h];return valid(l)&&owns(h,l)?l:'classic'}
function equip(a,b){const p=split(a,b);if(!p||!owns(p[0],p[1]))return false;load();if(p[1]==='classic')delete S.eq[p[0]];else S.eq[p[0]]=p[1];save();return true}
// For rewards from other features (missions, ladder). Returns true when the skin is new.
function grant(a,b){const p=split(a,b);if(!p||p[1]==='classic')return false;const id=p[0]+'.'+p[1];load();if(S.own.includes(id))return false;S.own.push(id);save();return true}
// wallet: {coins:()=>n, spend:n=>bool}. Returns {ok, why}.
function buySkin(a,b,wallet){const p=split(a,b);if(!p)return{ok:false,why:'Unknown skin'};const L=LINES[p[1]];
  if(owns(p[0],p[1]))return{ok:false,why:'Already owned'};
  if(L.cost==null)return{ok:false,why:L.mast?'Earned with mastery':'Earned as a reward'};
  if(!wallet||wallet.coins()<L.cost)return{ok:false,why:'Not enough coins'};
  if(!wallet.spend(L.cost))return{ok:false,why:'Not enough coins'};
  grant(p[0],p[1]);return{ok:true}}
// mastery: {hero:{pts}}. Grants every mastery skin the player has reached; returns the new ids.
function checkEarned(mastery){const out=[];if(!mastery)return out;for(const h in mastery){const pts=mastery[h]&&mastery[h].pts||0;
  for(const l of ORDER){const L=LINES[l];if(L.mast&&pts>=L.mast&&grant(h,l))out.push(h+'.'+l)}}return out}
function list(h){return ORDER.map(l=>Object.assign({id:h+'.'+l,line:l,owned:owns(h,l),on:equipped(h)===l},LINES[l]))}
function count(){return load().own.length}

// ---------- recolour ----------
// Works on RGBA bytes (a canvas ImageData's data), in place. Skin-coloured pixels and the
// transparent background are left alone; coloured parts take the skin's hue, keeping their
// lightness so the painted shading stays.
function rgb2hsl(r,g,b){r/=255;g/=255;b/=255;const mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2;let h=0,s=0;
  if(mx!==mn){const d=mx-mn;s=l>.5?d/(2-mx-mn):d/(mx+mn);h=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4;h*=60}return[h,s,l]}
function hsl2rgb(h,s,l){h=((h%360)+360)%360/360;const f=t=>{t=(t+1)%1;return t<1/6?p+(q-p)*6*t:t<.5?q:t<2/3?p+(q-p)*(2/3-t)*6:p},
  q=l<.5?l*(1+s):l+s-l*s,p=2*l-q;return s===0?[l*255,l*255,l*255]:[f(h+1/3)*255,f(h)*255,f(h-1/3)*255]}
const isSkinTone=(h,s,l)=>h>=6&&h<=40&&s>=.14&&s<=.7&&l>=.16&&l<=.9;
function recolor(data,line){const L=LINES[line];if(!L||L.hue==null)return data;const cl=v=>v<0?0:v>1?1:v;
  for(let i=0;i<data.length;i+=4){if(data[i+3]<8)continue;const[h,s,l]=rgb2hsl(data[i],data[i+1],data[i+2]);
    if(isSkinTone(h,s,l))continue;
    let nh,ns,nl=cl(l+L.lit*(1-Math.abs(2*l-1)));
    if(s>=.16){nh=L.hue+L.hueVar*Math.sin(h*Math.PI/180);ns=cl(s*L.sat)}
    else{if(!L.metal)continue;nh=L.hue;ns=cl(s+(.55*L.sat-s)*L.metal*(1-Math.abs(2*l-1)))}
    const c=hsl2rgb(nh,ns,nl);data[i]=c[0];data[i+1]=c[1];data[i+2]=c[2]}
  return data}
// a recoloured copy of a hero's colours, for the drawn figure used before the painting loads
function heroColors(H,line){const L=LINES[line];if(!L||L.hue==null)return{c1:H.c1,c2:H.c2};return{c1:L.c1,c2:L.c2}}

globalThis.HERO_SKINS={lines:LINES,order:ORDER,perks:PERK,PERKS,perkOn,applyPerk,freeBoots,valid,owns,equipped,equip,grant,buy:buySkin,checkEarned,list,count,recolor,heroColors,rgb2hsl,hsl2rgb,isSkinTone,
  _reset(){S=null}};
}
