// Compact controls for the setup screens (match setup, online lobby, mini games): a labelled
// dropdown, a segmented row of buttons, and a spell slot that opens a small picker sheet.
// They replace rows of big pill buttons so a setup screen fits on a phone without scrolling.
(function(){
const ex=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// A dropdown. attrs names the setting (a data-* that the screen's change listener reads; never a
// click attribute, or opening the list would count as a pick). opts is [[value,text]].
const sel=(label,attrs,opts,cur,cls)=>`<label class="fld${cls?' '+cls:''}"><span>${ex(label)}</span><select ${attrs}>${opts.map(([v,t])=>`<option value="${ex(v)}"${String(v)===String(cur)?' selected':''}>${ex(t)}</option>`).join('')}</select></label>`;
// A row of buttons in one rounded strip. attr(v) gives each button's data-* attributes.
const seg=(label,opts,cur,attr,cls)=>`<div class="seg${cls?' '+cls:''}" role="group" aria-label="${ex(label)}">${opts.map(([v,t])=>`<button type="button" aria-pressed="${String(v)===String(cur)}" ${attr(v)}>${ex(t)}</button>`).join('')}</div>`;
// A spell slot: the key it is cast with and the spell in it. Tapping it opens spellSheet.
const spellSlot=(slot,key,name,attrs)=>`<button type="button" class="fld fldb" ${attrs} aria-haspopup="dialog"><span>Spell ${slot+1} · ${ex(key)}</span><b>${ex(name)}</b></button>`;
// A select's value back to the type the setting uses.
const parse=v=>v==='true'?true:v==='false'?false:v!==''&&!isNaN(+v)?+v:v;

// The spell picker. o={title,spells (the SPELLS table),keys,cur,other,onPick(k) -> [cur,other] after the pick}.
// A tap puts the spell in the slot at once and shows what it does; Done or a tap outside closes it.
let sheet=null,opts=null;
function closeSheet(){if(sheet){sheet.hidden=true;opts=null}}
function drawSheet(){const o=opts,S=o&&o.spells||{};if(!o||!sheet)return;const d=S[o.cur]?S[o.cur].d:'';
  sheet.innerHTML=`<div class="fsheet-card" role="dialog" aria-modal="true" aria-label="${ex(o.title)}"><div class="fsheet-h"><b>${ex(o.title)}</b><button type="button" class="back" data-skx>Done</button></div>
    <div class="fsk">${o.keys.filter(k=>S[k]).map(k=>`<button type="button" data-sk="${ex(k)}" aria-pressed="${k===o.cur}"${k===o.other?' class="oth"':''}><b>${ex(S[k].n)}</b><small>${k===o.other?'Other slot':S[k].cd+'s'}</small></button>`).join('')}</div>
    <p class="fsd" aria-live="polite"><b>${ex(S[o.cur]?S[o.cur].n:'')}</b> ${ex(d)}</p></div>`}
function spellSheet(o){if(typeof document==='undefined'||!document.createElement)return;
  if(!sheet||!sheet.isConnected){sheet=document.createElement('div');sheet.id='spSheet';sheet.className='fsheet';document.body.appendChild(sheet);
    sheet.addEventListener('click',e=>{const b=e.target.closest('[data-sk]');
      if(b&&opts){const r=opts.onPick(b.dataset.sk);if(Array.isArray(r)){opts.cur=r[0];opts.other=r[1]}drawSheet();return}
      if(e.target===sheet||e.target.closest('[data-skx]'))closeSheet()});
    // a mouse over a spell shows what it does; leaving shows the picked one again
    sheet.addEventListener('pointerover',e=>{const b=e.target.closest('[data-sk]'),p=sheet.querySelector('.fsd'),S=opts&&opts.spells||{};if(!p||!opts)return;const k=b?b.dataset.sk:opts.cur;if(S[k])p.innerHTML=`<b>${ex(S[k].n)}</b> ${ex(S[k].d)}`});
    addEventListener('keydown',e=>{if(e.key==='Escape'&&sheet&&!sheet.hidden)closeSheet()})}
  opts=Object.assign({},o);sheet.hidden=false;drawSheet();
  const f=sheet.querySelector('[aria-pressed="true"]');if(f&&f.focus)f.focus({preventScroll:true})}
window.FLD={sel,seg,spellSlot,parse,spellSheet,closeSheet};
})();
