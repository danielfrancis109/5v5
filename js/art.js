// ===== Ascent Arena — art: hero portraits and in-game sprites =====
// Painted assets (drop-in, one file per hero key from js/data.js):
//   assets/heroes/portraits/<key>.webp   3:4 card art, full-bleed
//   assets/heroes/sprites/<key>.webp     square, transparent, character facing screen-right, feet near the bottom
// Until a file has loaded, portraits fall back to the code-drawn figure and the battlefield keeps the procedural rig.
// A sprite sheet still wins if HEROES[key].sprite = {img, frames:{idle,walk,attack,cast}, fw, fh}.
const SKINS=['#f1c9a5','#d9a37c','#a8714f','#7a4a32','#e8b48f','#c98e6a'];
const hashK=s=>[...s].reduce((a,c)=>a*31+c.charCodeAt(0)|0,7);
const skinOf=h=>h.look.skin||SKINS[Math.abs(hashK(h.key))%SKINS.length];
function shade(hex,f){const n=parseInt(hex.slice(1),16);let r=n>>16,g=n>>8&255,b=n&255;
  const t=f<0?0:255,p=Math.abs(f);r=Math.round((t-r)*p+r);g=Math.round((t-g)*p+g);b=Math.round((t-b)*p+b);return'#'+((1<<24)+(r<<16)+(g<<8)+b).toString(16).slice(1)}

function helmSVG(h,id){const c=h.c1,d=h.c2,L=shade(c,.35),hair=shade(d,-.2);switch(h.look.helm){
  case'visor':return`<path d="M76 92 Q76 62 100 60 Q124 62 124 92 L124 104 L76 104Z" fill="url(#${id}m)"/><rect x="82" y="88" width="36" height="6" rx="3" fill="#0d0a08"/><rect x="86" y="89.5" width="28" height="3" rx="1.5" fill="${L}"/>`;
  case'dome':return`<path d="M74 96 Q74 58 100 56 Q126 58 126 96 Q114 86 100 86 Q86 86 74 96Z" fill="url(#${id}m)"/><circle cx="100" cy="58" r="5" fill="${L}"/>`;
  case'horns':return`<path d="M80 74 Q60 70 52 48 Q66 58 82 64Z M120 74 Q140 70 148 48 Q134 58 118 64Z" fill="#efe2c6"/><path d="M78 80 Q80 62 100 62 Q120 62 122 80 Q100 72 78 80Z" fill="${d}"/>`;
  case'fin':return`<path d="M100 40 Q118 56 114 76 L86 76 Q82 56 100 40Z" fill="${c}"/><path d="M78 84 Q80 64 100 64 Q120 64 122 84Z" fill="${shade(c,-.25)}"/>`;
  case'crest':return`<path d="M96 66 Q90 30 128 36 Q108 44 106 66Z" fill="${shade(c,.1)}"/><path d="M76 92 Q76 64 100 62 Q124 64 124 92 L120 96 L80 96Z" fill="url(#${id}m)"/><path d="M98 66 L102 66 L102 100 L98 100Z" fill="#0d0a08" opacity=".5"/>`;
  case'mohawk':return`<path d="M92 70 Q96 36 100 40 Q104 36 108 70Z" fill="${c}"/><path d="M90 66 Q100 48 110 66" fill="none" stroke="${shade(c,-.3)}" stroke-width="6"/>`;
  case'crown':return`<path d="M80 72 L84 56 L92 66 L100 50 L108 66 L116 56 L120 72Z" fill="#ffd56a" stroke="#8a6414" stroke-width="1.5"/><circle cx="100" cy="64" r="3" fill="${c}"/><path d="M78 76 Q80 66 100 66 Q120 66 122 76 L122 92 Q118 78 100 76 Q82 78 78 92Z" fill="${hair}"/>`;
  case'band':return`<path d="M78 80 Q80 60 100 60 Q120 60 122 80 L122 92 Q118 76 100 74 Q82 76 78 92Z" fill="${hair}"/><rect x="77" y="74" width="46" height="7" rx="3" fill="${c}"/><path d="M122 77 Q138 82 142 96 Q132 88 122 82Z" fill="${c}"/>`;
  case'topknot':return`<circle cx="100" cy="54" r="9" fill="${hair}"/><path d="M78 84 Q78 62 100 62 Q122 62 122 84 Q114 72 100 72 Q86 72 78 84Z" fill="${hair}"/><rect x="94" y="60" width="12" height="4" fill="${c}"/>`;
  case'hood':return`<path d="M66 120 Q62 64 100 52 Q138 64 134 120 L124 120 Q126 82 100 74 Q74 82 76 120Z" fill="${d}"/><path d="M76 96 Q78 76 100 74 Q122 76 124 96 Q112 84 100 84 Q88 84 76 96Z" fill="#000" opacity=".45"/>`;
  case'wizard':return`<path d="M70 78 L130 78 Q110 70 106 30 Q100 22 92 34 Q94 60 70 78Z" fill="${d}"/><path d="M68 80 L132 80 L128 74 L72 74Z" fill="${c}"/><circle cx="100" cy="44" r="3" fill="${L}"/>`;
  case'flame':return`<path d="M78 86 Q70 60 86 52 Q84 40 96 32 Q100 46 106 38 Q118 48 114 58 Q130 62 122 86 Q112 70 100 70 Q88 70 78 86Z" fill="${c}"/><path d="M88 66 Q96 50 100 56 Q106 48 112 66Z" fill="#ffe28a"/>`;
  case'spiky':return`<path d="M76 86 L70 62 L84 70 L82 50 L94 64 L100 44 L106 64 L118 50 L116 70 L130 62 L124 86 Q112 72 100 72 Q88 72 76 86Z" fill="${c}"/>`;
  case'veil':return`<path d="M74 120 Q70 66 100 58 Q130 66 126 120 L120 120 Q122 84 100 76 Q78 84 80 120Z" fill="${c}" opacity=".85"/><path d="M84 100 L116 100 L114 112 Q100 118 86 112Z" fill="${c}" opacity=".7"/>`;
  case'cap':return`<path d="M76 84 Q78 60 100 60 Q122 60 124 84 Q100 74 76 84Z" fill="${d}"/><path d="M118 80 Q140 82 142 88 L120 86Z" fill="${shade(d,-.2)}"/><path d="M84 62 Q96 52 92 40 Q104 54 98 64Z" fill="${c}"/>`;
  case'hat':return`<path d="M58 78 Q100 60 142 78 Q128 84 100 82 Q72 84 58 78Z" fill="${shade(d,-.1)}"/><path d="M78 76 Q80 52 100 50 Q120 52 122 76Z" fill="${d}"/><rect x="80" y="70" width="40" height="5" fill="${c}"/>`;
  case'mask':return`<path d="M78 84 Q78 62 100 62 Q122 62 122 84 Q112 74 100 74 Q88 74 78 84Z" fill="${hair}"/><path d="M80 88 L120 88 L118 100 L82 100Z" fill="${c}"/><circle cx="91" cy="94" r="3" fill="#0d0a08"/><circle cx="109" cy="94" r="3" fill="#0d0a08"/>`;
  case'feather':return`<path d="M78 84 Q78 62 100 62 Q122 62 122 84 Q112 72 100 72 Q88 72 78 84Z" fill="${hair}"/><path d="M114 66 Q130 40 140 34 Q134 54 118 70Z M108 64 Q114 40 122 30 Q122 52 112 66Z" fill="${c}"/>`;
  case'halo':return`<ellipse cx="100" cy="48" rx="24" ry="7" fill="none" stroke="#fff2a8" stroke-width="4"/><path d="M78 86 Q78 62 100 62 Q122 62 122 86 L124 104 Q118 76 100 74 Q82 76 76 104Z" fill="#f4e6b8"/>`;
  case'leaf':return`<path d="M78 84 Q78 62 100 62 Q122 62 122 84 Q112 72 100 72 Q88 72 78 84Z" fill="${hair}"/><path d="M80 70 Q72 56 82 50 Q88 60 86 70Z M96 64 Q96 46 104 42 Q108 56 102 64Z M114 70 Q118 54 128 54 Q124 66 118 72Z" fill="${c}"/>`;
  default:return''}}
function weaponSVG(h){const c=h.c1,L=shade(c,.4),m='#d8dde6';switch(h.look.wpn){
  case'shield':return`<path d="M44 132 L84 124 L84 176 Q64 200 44 176Z" fill="url(#mm)" stroke="${c}" stroke-width="3"/><circle cx="64" cy="152" r="8" fill="${c}"/>`;
  case'hammer':return`<rect x="140" y="90" width="7" height="120" rx="3" fill="#6b4a2c" transform="rotate(-18 143 150)"/><rect x="118" y="74" width="46" height="30" rx="5" fill="url(#mm)" transform="rotate(-18 141 89)"/>`;
  case'axe':return`<rect x="142" y="80" width="6" height="130" rx="3" fill="#6b4a2c" transform="rotate(-14 145 145)"/><path d="M146 82 Q178 86 176 118 Q160 108 148 112Z" fill="url(#mm)"/>`;
  case'trident':case'spear':return`<rect x="150" y="40" width="5" height="180" rx="2" fill="#6b4a2c" transform="rotate(-10 152 130)"/><path d="M146 46 L152 18 L158 46Z" fill="${h.look.wpn==='trident'?c:'url(#mm)'}" transform="rotate(-10 152 130)"/>${h.look.wpn==='trident'?`<path d="M140 52 L140 34 M164 52 L164 34" stroke="${c}" stroke-width="4" transform="rotate(-10 152 130)"/>`:''}`;
  case'sword':return`<path d="M150 60 L158 60 L160 170 L148 170Z" fill="url(#mm)" transform="rotate(-16 154 160)"/><rect x="140" y="168" width="28" height="6" rx="3" fill="${c}" transform="rotate(-16 154 160)"/><rect x="151" y="172" width="6" height="26" fill="#5a3a20" transform="rotate(-16 154 160)"/>`;
  case'katana':return`<path d="M160 50 Q170 110 152 190 L148 189 Q162 110 156 50Z" fill="url(#mm)"/><rect x="142" y="186" width="16" height="5" fill="${c}"/>`;
  case'daggers':return`<path d="M48 150 L60 104 L64 106 L56 152Z M140 152 L136 104 L140 102 L148 150Z" fill="url(#mm)"/><rect x="44" y="150" width="16" height="5" fill="${c}"/><rect x="138" y="150" width="16" height="5" fill="${c}"/>`;
  case'claw':return`<path d="M138 150 L150 112 L146 150 L160 116 L152 152 L168 124 L156 156Z" fill="url(#mm)"/>`;
  case'scythe':return`<rect x="148" y="50" width="6" height="170" rx="3" fill="#3a2a2a" transform="rotate(-8 150 140)"/><path d="M150 52 Q110 30 70 62 Q110 50 146 70Z" fill="url(#mm)"/>`;
  case'staff':return`<rect x="150" y="60" width="6" height="160" rx="3" fill="#6b4a2c"/><circle cx="153" cy="56" r="13" fill="${c}"/><circle cx="153" cy="56" r="22" fill="${c}" opacity=".25"/><circle cx="149" cy="52" r="4" fill="#fff" opacity=".8"/>`;
  case'orb':return`<circle cx="150" cy="128" r="17" fill="${c}"/><circle cx="150" cy="128" r="30" fill="${c}" opacity=".22"/><circle cx="145" cy="122" r="5" fill="#fff" opacity=".8"/>`;
  case'bow':return`<path d="M152 50 Q196 130 152 210" fill="none" stroke="#7a5230" stroke-width="6"/><path d="M152 50 L152 210" stroke="${L}" stroke-width="1.5"/>`;
  case'gun':return`<rect x="96" y="150" width="96" height="9" rx="3" fill="#4a4a52" transform="rotate(-20 140 154)"/><rect x="100" y="152" width="34" height="16" rx="4" fill="#6b4a2c" transform="rotate(-20 140 154)"/>`;
  case'crossbow':return`<rect x="132" y="120" width="10" height="70" rx="3" fill="#5a3a20"/><path d="M108 128 Q137 112 166 128" fill="none" stroke="${c}" stroke-width="5"/>`;
  case'fists':return`<circle cx="56" cy="160" r="15" fill="${c}"/><circle cx="144" cy="160" r="15" fill="${c}"/><circle cx="56" cy="160" r="24" fill="${c}" opacity=".2"/><circle cx="144" cy="160" r="24" fill="${c}" opacity=".2"/>`;
  case'lute':return`<ellipse cx="146" cy="170" rx="20" ry="26" fill="#a0602c"/><rect x="142" y="96" width="8" height="70" fill="#6b4a2c"/><circle cx="146" cy="172" r="6" fill="#3a2010"/>`;
  default:return''}}
let PID=0;
function portrait(h,cls){const id='p'+h.key+(PID++),R=ROLE[h.role].c,sk=skinOf(h),e=shade(h.c1,.55);
  return`<svg class="${cls||''}" viewBox="0 0 200 240" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${h.name}">
<defs><radialGradient id="${id}b" cx="50%" cy="36%" r="80%"><stop offset="0" stop-color="${h.c1}" stop-opacity=".7"/><stop offset=".5" stop-color="${h.c2}"/><stop offset="1" stop-color="#0b0807"/></radialGradient>
<linearGradient id="${id}a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shade(h.c1,.25)}"/><stop offset=".6" stop-color="${h.c1}"/><stop offset="1" stop-color="${shade(h.c2,-.2)}"/></linearGradient>
<linearGradient id="${id}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(h.c1,.45)}"/><stop offset="1" stop-color="${shade(h.c2,.05)}"/></linearGradient>
<linearGradient id="${id}mm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#b8c0cc"/><stop offset="1" stop-color="#5a6270"/></linearGradient>
<linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset=".6" stop-color="#0b0807" stop-opacity="0"/><stop offset="1" stop-color="#0b0807" stop-opacity=".9"/></linearGradient></defs>
<rect width="200" height="240" fill="url(#${id}b)"/>
<g opacity=".18" fill="${e}"><path d="M100 0 L80 240 L120 240Z"/><path d="M100 0 L20 240 L50 240Z"/><path d="M100 0 L160 240 L190 240Z"/></g>
<ellipse cx="100" cy="230" rx="80" ry="14" fill="${R}" opacity=".35"/>
<path d="M58 132 Q46 200 38 240 L162 240 Q154 200 142 132Z" fill="${shade(h.c2,-.15)}"/>
${weaponSVG(h).replace(/url\(#mm\)/g,'url(#'+id+'mm)')}
<path d="M64 140 Q66 122 84 116 L116 116 Q134 122 136 140 L144 240 L56 240Z" fill="url(#${id}a)"/>
<path d="M84 116 L100 150 L116 116" fill="none" stroke="${shade(h.c1,.5)}" stroke-width="3"/>
<ellipse cx="66" cy="128" rx="20" ry="13" fill="url(#${id}m)"/><ellipse cx="134" cy="128" rx="20" ry="13" fill="url(#${id}m)"/>
<rect x="92" y="102" width="16" height="16" fill="${shade(sk,-.15)}"/>
<ellipse cx="100" cy="88" rx="22" ry="25" fill="${sk}"/>
<ellipse cx="91" cy="90" rx="3.2" ry="2.4" fill="${e}"/><ellipse cx="109" cy="90" rx="3.2" ry="2.4" fill="${e}"/>
<path d="M94 103 Q100 106 106 103" fill="none" stroke="${shade(sk,-.35)}" stroke-width="1.6"/>
${helmSVG(h,id)}
<rect width="200" height="240" fill="url(#${id}f)"/>
</svg>`}

// ---- in-game procedural figure with simple animation states ----
function drawHeroSprite(cx,h,T){
  const S=h.H.sprite;if(S&&S.img&&S.img.complete){const st=h.castA>0?'cast':h.atkA>0?'attack':h.mv?'walk':'idle',fr=S.frames[st]||S.frames.idle,i=fr[Math.floor(T*10)%fr.length];
    cx.drawImage(S.img,i*S.fw,0,S.fw,S.fh,h.x-S.fw/2,h.y-S.fh+h.r,S.fw,S.fh);return}
  const H=h.H,r=h.r,bob=h.mv?Math.sin(T*14)*2:Math.sin(T*3)*1,ang=Math.atan2(h.fy,h.fx),flip=Math.cos(ang)<0?-1:1;
  cx.save();cx.translate(h.x,h.y);
  cx.fillStyle='rgba(0,0,0,.42)';cx.beginPath();cx.ellipse(0,r*.75,r*1.15,r*.45,0,0,7);cx.fill();
  cx.strokeStyle=TC[h.team];cx.lineWidth=3;cx.beginPath();cx.ellipse(0,r*.75,r*1.2,r*.5,0,0,7);cx.stroke();
  cx.translate(0,bob-6);cx.scale(flip*1.2,1.2);const OL='rgba(15,10,6,.75)';
  {const st=h.mv?Math.sin(T*14):0;cx.fillStyle=shade(H.c2,-.35);for(const sd of[-1,1]){cx.beginPath();cx.roundRect(sd*r*.26-r*.11,r*.62+sd*st*r*.16,r*.22,r*.36,3);cx.fill()}}   // legs: walk cycle (#47)
  // cape
  cx.fillStyle=H.c2;cx.beginPath();cx.moveTo(-r*.7,-r*.2);cx.quadraticCurveTo(-r*1.1,r*.7+(h.mv?Math.sin(T*14)*3:0),-r*.5,r*.9);cx.lineTo(r*.4,r*.9);cx.lineTo(r*.6,-r*.2);cx.fill();
  // body
  const g=cx.createLinearGradient(0,-r,0,r);g.addColorStop(0,shade(H.c1,.3));g.addColorStop(1,shade(H.c2,0));cx.fillStyle=g;
  cx.beginPath();cx.moveTo(-r*.7,-r*.25);cx.quadraticCurveTo(0,-r*.55,r*.7,-r*.25);cx.lineTo(r*.55,r*.85);cx.lineTo(-r*.55,r*.85);cx.closePath();cx.fill();cx.strokeStyle=OL;cx.lineWidth=1.6;cx.stroke();
  cx.fillStyle=shade(H.c1,.5);cx.beginPath();cx.ellipse(-r*.55,-r*.2,r*.28,r*.18,0,0,7);cx.ellipse(r*.55,-r*.2,r*.28,r*.18,0,0,7);cx.fill();cx.stroke();
  cx.fillStyle=shade(H.c2,-.3);cx.fillRect(-r*.5,r*.25,r,r*.14);
  // head
  cx.fillStyle=skinOf(H);cx.beginPath();cx.arc(0,-r*.75,r*.5,0,7);cx.fill();cx.strokeStyle=OL;cx.lineWidth=1.4;cx.stroke();
  cx.fillStyle=H.c1;const hl=H.look.helm;
  if(['visor','dome','crest','fin'].includes(hl)){cx.beginPath();cx.arc(0,-r*.82,r*.54,Math.PI,0);cx.fill();if(hl==='crest'||hl==='fin'){cx.beginPath();cx.moveTo(-2,-r*1.3);cx.quadraticCurveTo(r*.6,-r*1.6,r*.5,-r*1);cx.fill()}}
  else if(hl==='horns'){cx.strokeStyle='#efe2c6';cx.lineWidth=3;cx.beginPath();cx.moveTo(-r*.4,-r*1);cx.quadraticCurveTo(-r*.9,-r*1.2,-r*.8,-r*1.5);cx.moveTo(r*.4,-r*1);cx.quadraticCurveTo(r*.9,-r*1.2,r*.8,-r*1.5);cx.stroke()}
  else if(hl==='hood'||hl==='veil'){cx.fillStyle=hl==='veil'?H.c1:H.c2;cx.beginPath();cx.arc(0,-r*.8,r*.62,Math.PI*.9,Math.PI*2.1);cx.fill()}
  else if(hl==='wizard'){cx.fillStyle=H.c2;cx.beginPath();cx.moveTo(-r*.7,-r*1);cx.lineTo(r*.7,-r*1);cx.lineTo(r*.1,-r*2.1);cx.fill()}
  else if(hl==='crown'){cx.fillStyle='#ffd56a';cx.beginPath();cx.moveTo(-r*.45,-r*1.05);cx.lineTo(-r*.3,-r*1.4);cx.lineTo(0,-r*1.15);cx.lineTo(r*.3,-r*1.4);cx.lineTo(r*.45,-r*1.05);cx.fill()}
  else if(hl==='halo'){cx.strokeStyle='#fff2a8';cx.lineWidth=2.5;cx.beginPath();cx.ellipse(0,-r*1.45,r*.5,r*.15,0,0,7);cx.stroke()}
  else if(hl==='hat'){cx.fillStyle=H.c2;cx.beginPath();cx.ellipse(0,-r*1.05,r*.95,r*.25,0,0,7);cx.fill();cx.fillRect(-r*.4,-r*1.5,r*.8,r*.5)}
  else{cx.beginPath();cx.arc(0,-r*.9,r*.5,Math.PI,0);cx.fill()}
  cx.fillStyle=shade(H.c1,.7);cx.shadowColor=H.c1;cx.shadowBlur=6;cx.fillRect(r*.08,-r*.82,r*.22,r*.12);cx.shadowBlur=0;cx.strokeStyle='rgba(255,255,255,.35)';cx.lineWidth=1.2;cx.beginPath();cx.arc(0,-r*.75,r*.42,3.6,4.9);cx.stroke();
  // weapon with swing animation
  const sw=h.atkA>0?Math.sin((1-h.atkA)*Math.PI)*1.6:0;cx.save();cx.translate(r*.55,r*.05);cx.rotate(-.5+sw);
  const w=H.look.wpn,metal='#dfe4ec';cx.lineCap='round';
  if(['sword','katana','axe','hammer','spear','trident','scythe'].includes(w)){cx.strokeStyle='#6b4a2c';cx.lineWidth=3;cx.beginPath();cx.moveTo(0,0);cx.lineTo(0,-r*(w==='spear'||w==='trident'||w==='scythe'?1.9:1.3));cx.stroke();
    cx.fillStyle=w==='trident'?H.c1:metal;const L=w==='spear'||w==='trident'||w==='scythe'?1.9:1.3;
    if(w==='axe'){cx.beginPath();cx.moveTo(0,-r*L);cx.quadraticCurveTo(r*.8,-r*L,r*.6,-r*(L-.6));cx.lineTo(0,-r*(L-.4));cx.fill()}
    else if(w==='hammer'){cx.fillRect(-r*.4,-r*L-4,r*.8,r*.5)}
    else if(w==='scythe'){cx.beginPath();cx.moveTo(0,-r*L);cx.quadraticCurveTo(-r*1.1,-r*L-4,-r*1.3,-r*(L-.6));cx.quadraticCurveTo(-r*.8,-r*L+4,0,-r*(L-.3));cx.fill()}
    else if(w==='sword'||w==='katana'){cx.fillRect(-2,-r*2,4,r*1.3)}
    else{cx.beginPath();cx.moveTo(-3,-r*L);cx.lineTo(0,-r*L-10);cx.lineTo(3,-r*L);cx.fill()}}
  else if(w==='shield'){cx.restore();cx.save();cx.translate(r*.5,0);cx.fillStyle=metal;cx.beginPath();cx.moveTo(0,-r*.6);cx.lineTo(r*.5,-r*.5);cx.lineTo(r*.5,r*.3);cx.lineTo(r*.2,r*.7);cx.lineTo(0,r*.3);cx.fill();cx.fillStyle=H.c1;cx.fillRect(r*.15,-r*.2,r*.2,r*.2)}
  else if(w==='bow'||w==='crossbow'){cx.strokeStyle='#8a5a30';cx.lineWidth=2.5;cx.beginPath();cx.arc(0,-r*.4,r*.8,-1.2,1.2);cx.stroke()}
  else if(w==='gun'){cx.fillStyle='#4a4a52';cx.fillRect(-2,-r*1.4,5,r*1.4)}
  else if(w==='staff'){cx.strokeStyle='#6b4a2c';cx.lineWidth=3;cx.beginPath();cx.moveTo(0,r*.3);cx.lineTo(0,-r*1.5);cx.stroke();cx.fillStyle=H.c1;cx.beginPath();cx.arc(0,-r*1.6,4.5,0,7);cx.fill()}
  else if(w==='orb'||w==='fists'||w==='claw'){cx.fillStyle=H.c1;cx.shadowColor=H.c1;cx.shadowBlur=10;cx.beginPath();cx.arc(0,-r*.4,5,0,7);cx.fill();cx.shadowBlur=0}
  else if(w==='daggers'){cx.fillStyle=metal;cx.fillRect(-1.5,-r*1,3,r*.9)}
  else if(w==='lute'){cx.fillStyle='#a0602c';cx.beginPath();cx.ellipse(0,0,6,8,0,0,7);cx.fill()}
  cx.restore();
  if(G.T-h.hitT<.09){cx.globalAlpha=.45;cx.fillStyle='#fff';cx.beginPath();cx.arc(0,-r*.2,r*1.05,0,7);cx.fill();cx.globalAlpha=1}
  if(h.finA>0){cx.globalAlpha=h.finA;cx.strokeStyle='#fff2c0';cx.lineWidth=2.5;cx.beginPath();cx.arc(0,-r*.1,r*1.5+(1-h.finA)*10,0,7);cx.stroke();cx.globalAlpha=1}
  if(h.castA>0){cx.globalAlpha=h.castA;cx.strokeStyle=H.c1;cx.lineWidth=3;cx.beginPath();cx.arc(0,0,r*1.4+(1-h.castA)*12,0,7);cx.stroke();cx.globalAlpha=1}
  cx.restore()}

// ---- lobby backdrop: obsidian dusk, ember horizon, arcane stone floor ----
function lobbyArt(){
  return`<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<defs>
<linearGradient id="aaSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#07090f"/><stop offset=".34" stop-color="#121722"/><stop offset=".58" stop-color="#2a211c"/><stop offset=".74" stop-color="#6a3420"/><stop offset="1" stop-color="#100e0c"/></linearGradient>
<radialGradient id="aaMoon" cx="16%" cy="8%" r="42%"><stop offset="0" stop-color="#2a384c" stop-opacity=".7"/><stop offset="1" stop-color="#2a384c" stop-opacity="0"/></radialGradient>
<radialGradient id="aaEmber" cx="40%" cy="70%" r="46%"><stop offset="0" stop-color="#ffb15a" stop-opacity=".38"/><stop offset=".42" stop-color="#c4512a" stop-opacity=".16"/><stop offset="1" stop-color="#c4512a" stop-opacity="0"/></radialGradient>
<radialGradient id="aaVig" cx="50%" cy="42%" r="75%"><stop offset=".42" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#05060a" stop-opacity=".84"/></radialGradient>
<linearGradient id="aaFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2c24"/><stop offset=".28" stop-color="#1c1814"/><stop offset="1" stop-color="#0a0908"/></linearGradient>
<linearGradient id="aaShaft" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd7a0" stop-opacity="0"/><stop offset=".45" stop-color="#ffd7a0" stop-opacity=".07"/><stop offset="1" stop-color="#ffd7a0" stop-opacity="0"/></linearGradient>
</defs>
<rect width="1600" height="900" fill="url(#aaSky)"/>
<rect width="1600" height="900" fill="url(#aaMoon)"/>
<rect width="1600" height="900" fill="url(#aaEmber)"/>
<path d="M180 0 L260 620 L80 620 Z" fill="url(#aaShaft)"/>
<path d="M0 612 C240 548 520 668 800 600 C1080 532 1320 650 1600 578 L1600 900 L0 900 Z" fill="url(#aaFloor)"/>
<g fill="none" stroke="#e7c98a" stroke-opacity=".16" stroke-width="1.5">
<path d="M80 900 L700 640"/><path d="M520 900 L780 640"/><path d="M1080 900 L860 640"/><path d="M1520 900 L980 640"/>
<ellipse cx="800" cy="790" rx="520" ry="86"/><ellipse cx="800" cy="790" rx="300" ry="48"/>
</g>
<ellipse cx="800" cy="790" rx="168" ry="26" fill="none" stroke="#ffcf5a" stroke-opacity=".28" stroke-width="2"/>
<path d="M640 790 L800 778 L960 790 L800 802 Z" fill="#ffcf5a" fill-opacity=".12" stroke="#ffcf5a" stroke-opacity=".35" stroke-width="1"/>
<rect width="1600" height="900" fill="url(#aaVig)"/>
</svg>`}

// ===================== Detailed portraits v2 =====================
// Per-hero features layered on top of helm + weapon: armour type, face, hair, beard, extras.
const LOOKX={warden:{a:'plate',hair:'#3a2a1a',hs:'short',brow:'calm'},bastion:{a:'plate',beard:'#8a6a4a',brow:'stern',sp:1},grumhorn:{a:'fur',beard:'#3a2010',brow:'fierce',tusks:1,sp:1},
 tidewall:{a:'scale',hair:'#1a5a6a',hs:'long',brow:'calm',gills:1},lancer:{a:'scale',hair:'#2a3a3a',hs:'short',brow:'stern'},brakka:{a:'fur',beard:'#5a2010',brow:'fierce',paint:'#d23a2a',sp:1},
 vael:{a:'plate',hair:'#f2d38a',hs:'long',brow:'calm'},kaida:{a:'cloth',hair:'#2a1a1a',hs:'pony',brow:'fierce'},jiro:{a:'cloth',hair:'#1a1a1a',brow:'stern',scar:1},
 reaver:{a:'leather',hair:'#3a2a1a',hs:'short',brow:'fierce',scar:1},nyx:{a:'leather',hair:'#2a1a4a',hs:'long',brow:'calm',mask:1,ears:1},kestrel:{a:'leather',hair:'#5a3a1a',hs:'short',brow:'fierce'},
 vesper:{a:'robe',hair:'#e8e0e8',hs:'long',brow:'calm',paint:'#5a0a1a'},mystic:{a:'robe',beard:'#d8d0e8',brow:'calm',glow:1},pyra:{a:'robe',brow:'fierce',glow:1},
 isolde:{a:'robe',hair:'#e8f4ff',hs:'long',brow:'calm',glow:1},volt:{a:'leather',brow:'fierce',glow:1,goggles:1},zephra:{a:'robe',hair:'#c8f4e8',hs:'long',brow:'calm',ears:1},
 ranger:{a:'leather',hair:'#6a4a2a',hs:'short',brow:'calm'},rook:{a:'leather',beard:'#3a2a1a',brow:'stern',patch:1},sable:{a:'leather',hair:'#2a2a3a',hs:'short',brow:'stern'},
 talon:{a:'leather',hair:'#3a1a2a',hs:'pony',brow:'calm',ears:1},lumen:{a:'robe',hair:'#f8e8b8',hs:'long',brow:'calm',glow:1},bramble:{a:'robe',hair:'#4a6a2a',hs:'long',brow:'calm',ears:1},
 chime:{a:'cloth',hair:'#8a3a1a',hs:'long',brow:'calm'}};
const COVER=new Set(['visor','dome','hood','veil','wizard','fin']);
const SIGIL={Tank:'M0 -9 L8 -5 L8 3 Q0 11 -8 3 L-8 -5Z',Fighter:'M-1.5 -10 L1.5 -10 L1.5 4 L5 4 L5 6 L1.5 6 L1.5 10 L-1.5 10 L-1.5 6 L-5 6 L-5 4 L-1.5 4Z',Assassin:'M0 -10 L3 0 L0 10 L-3 0Z M-8 0 L8 0',
 Mage:'M0 -10 L2.5 -3 L10 -3 L4 2 L6 9 L0 5 L-6 9 L-4 2 L-10 -3 L-2.5 -3Z',Marksman:'M0 -10 L0 10 M-8 -2 L0 -10 L8 -2 M-6 8 L0 4 L6 8',Support:'M-2.5 -9 L2.5 -9 L2.5 -2.5 L9 -2.5 L9 2.5 L2.5 2.5 L2.5 9 L-2.5 9 L-2.5 2.5 L-9 2.5 L-9 -2.5 L-2.5 -2.5Z'};
function portrait2(h,cls){const id='q'+h.key+(PID++),L=LOOKX[h.key]||{a:'plate'},R=ROLE[h.role].c,sk=skinOf(h),c1=h.c1,c2=h.c2,lt=shade(c1,.45),dk=shade(c2,-.35),eye=L.glow?shade(c1,.7):'#2a1a10',hl=h.look.helm,cover=COVER.has(hl);
  let s=`<svg class="${cls||''}" viewBox="0 0 200 240" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${h.name}"><defs>
<radialGradient id="${id}b" cx="50%" cy="34%" r="85%"><stop offset="0" stop-color="${c1}" stop-opacity=".75"/><stop offset=".45" stop-color="${c2}"/><stop offset="1" stop-color="#07050a"/></radialGradient>
<linearGradient id="${id}a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shade(c1,.3)}"/><stop offset=".55" stop-color="${c1}"/><stop offset="1" stop-color="${shade(c2,-.25)}"/></linearGradient>
<linearGradient id="${id}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(c1,.55)}"/><stop offset=".5" stop-color="${shade(c1,.1)}"/><stop offset="1" stop-color="${shade(c2,-.1)}"/></linearGradient>
<linearGradient id="${id}mm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#c3cad6"/><stop offset="1" stop-color="#4f5766"/></linearGradient>
<linearGradient id="${id}c" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${shade(c2,-.4)}"/><stop offset=".5" stop-color="${c2}"/><stop offset="1" stop-color="${shade(c2,-.45)}"/></linearGradient>
<radialGradient id="${id}s" cx="45%" cy="38%" r="65%"><stop offset="0" stop-color="${shade(sk,.18)}"/><stop offset=".75" stop-color="${sk}"/><stop offset="1" stop-color="${shade(sk,-.3)}"/></radialGradient>
<linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset=".62" stop-color="#07050a" stop-opacity="0"/><stop offset="1" stop-color="#07050a" stop-opacity=".92"/></linearGradient>
<radialGradient id="${id}g" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${lt}" stop-opacity=".9"/><stop offset="1" stop-color="${lt}" stop-opacity="0"/></radialGradient></defs>
<rect width="200" height="240" fill="url(#${id}b)"/>
<g opacity=".16" fill="${shade(c1,.6)}"><path d="M100 -10 L70 240 L130 240Z"/><path d="M100 -10 L10 240 L45 240Z"/><path d="M100 -10 L155 240 L195 240Z"/></g>`;
  const rnd=mkRnd(hashK(h.key)>>>0||7);for(let i=0;i<14;i++){const x=rnd()*200,y=rnd()*170,r=1+rnd()*3.5;s+=`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${lt}" opacity="${(.15+rnd()*.4).toFixed(2)}"/>`}
  s+=`<path d="M10 240 Q60 205 100 210 Q140 205 190 240Z" fill="${shade(c2,-.5)}" opacity=".7"/><ellipse cx="100" cy="232" rx="84" ry="14" fill="${R}" opacity=".3"/>`;
  // cape with folds
  s+=`<path d="M54 130 Q40 190 30 240 L170 240 Q160 190 146 130Z" fill="url(#${id}c)"/><path d="M70 150 Q64 200 60 240 M100 150 L100 240 M130 150 Q136 200 140 240" stroke="${shade(c2,-.55)}" stroke-width="2" fill="none" opacity=".6"/>`;
  // long hair behind
  if(!cover&&L.hair&&(L.hs==='long'||L.hs==='pony'))s+=L.hs==='long'?`<path d="M74 84 Q66 130 72 160 L128 160 Q134 130 126 84Z" fill="${L.hair}"/><path d="M80 100 Q76 135 80 158 M120 100 Q124 135 120 158" stroke="${shade(L.hair,.25)}" stroke-width="2" fill="none" opacity=".6"/>`:`<path d="M118 70 Q150 80 146 128 Q136 110 124 86Z" fill="${L.hair}"/>`;
  s+=weaponSVG(h).replace(/url\(#mm\)/g,`url(#${id}mm)`);
  // torso by armour
  const torso=`M62 142 Q64 120 84 114 L116 114 Q136 120 138 142 L146 240 L54 240Z`;
  s+=`<path d="${torso}" fill="${L.a==='robe'||L.a==='cloth'?`url(#${id}a)`:L.a==='leather'?shade(c2,.15):`url(#${id}a)`}"/>`;
  if(L.a==='plate')s+=`<path d="M76 124 Q100 116 124 124 L120 172 Q100 182 80 172Z" fill="url(#${id}m)" stroke="${dk}" stroke-width="1.5"/><path d="M100 120 L100 178" stroke="${shade(c1,.6)}" stroke-width="2"/>${[0,1,2].map(i=>`<path d="M80 ${184+i*14} Q100 ${190+i*14} 120 ${184+i*14}" stroke="${dk}" stroke-width="3" fill="none"/>`).join('')}${[[82,130],[118,130],[84,164],[116,164]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="1.8" fill="${lt}"/>`).join('')}`;
  if(L.a==='leather')s+=`<path d="M70 124 L130 200 M130 124 L70 200" stroke="${shade(c2,-.4)}" stroke-width="6"/><path d="M70 124 L130 200 M130 124 L70 200" stroke="${c1}" stroke-width="1" stroke-dasharray="3 3"/><rect x="62" y="196" width="76" height="9" fill="${shade(c2,-.45)}"/><rect x="94" y="194" width="12" height="13" rx="2" fill="#d8b45a"/><rect x="118" y="204" width="14" height="16" rx="3" fill="${shade(c2,-.2)}"/>`;
  if(L.a==='robe')s+=`<path d="M86 114 L100 160 L114 114" fill="${shade(c2,-.3)}"/><path d="M84 114 L100 164 L116 114" stroke="#e8c870" stroke-width="2.5" fill="none"/><path d="M60 196 Q100 206 140 196" stroke="#e8c870" stroke-width="3" fill="none"/><path d="M60 204 Q100 214 140 204" stroke="${shade(c1,.4)}" stroke-width="1.5" fill="none"/>${[70,92,114,130].map((x,i)=>`<path d="M${x} ${218+(i%2)*4} l4 -6 l4 6 l-4 6z" fill="${lt}" opacity=".7"/>`).join('')}`;
  if(L.a==='fur')s+=`<path d="M78 128 Q100 122 122 128 L118 186 Q100 194 82 186Z" fill="url(#${id}m)"/><rect x="66" y="190" width="68" height="10" fill="#5a3c22"/><circle cx="100" cy="195" r="7" fill="#d8b45a"/>`;
  if(L.a==='scale'){s+=`<clipPath id="${id}k"><path d="M76 124 Q100 116 124 124 L120 182 Q100 190 80 182Z"/></clipPath><g clip-path="url(#${id}k)"><rect x="70" y="110" width="60" height="90" fill="${shade(c2,-.1)}"/>`;for(let y=118;y<192;y+=8)for(let x=70+((y/8)%2)*5;x<132;x+=10)s+=`<path d="M${x} ${y} q5 7 10 0" fill="${c1}" stroke="${dk}" stroke-width=".8"/>`;s+=`</g>`}
  if(L.a==='cloth')s+=`<path d="M86 114 L100 150 L114 114" fill="url(#${id}s)"/><path d="M84 114 L100 152 L116 114" stroke="${shade(c2,-.3)}" stroke-width="4" fill="none"/><path d="M60 180 L140 176 L140 190 L60 194Z" fill="${shade(c1,-.2)}"/><path d="M128 182 Q140 205 132 222" stroke="${shade(c1,-.2)}" stroke-width="7" fill="none"/>`;
  // role emblem
  s+=`<g transform="translate(100 ${L.a==='robe'?182:150})"><circle r="12" fill="${shade(c2,-.4)}" stroke="#e8c870" stroke-width="1.5"/><path d="${SIGIL[h.role]}" fill="${L.glow?lt:'#e8c870'}" stroke="${L.glow?lt:'#e8c870'}" stroke-width="1.2"/></g>`;
  // shoulders
  if(L.a==='plate'||L.a==='scale'||L.a==='fur'){s+=`<path d="M44 136 Q46 112 76 114 L82 140 Q60 146 44 136Z" fill="url(#${id}m)" stroke="${dk}" stroke-width="1.5"/><path d="M156 136 Q154 112 124 114 L118 140 Q140 146 156 136Z" fill="url(#${id}m)" stroke="${dk}" stroke-width="1.5"/><path d="M48 130 Q60 122 78 124 M152 130 Q140 122 122 124" stroke="${lt}" stroke-width="2" fill="none" opacity=".7"/>`;
    if(L.sp)s+=`<path d="M52 118 L44 96 L60 114Z M66 114 L64 92 L74 113Z M148 118 L156 96 L140 114Z M134 114 L136 92 L126 113Z" fill="#e8e2d0" stroke="${dk}" stroke-width="1"/>`;
    if(L.a==='fur')s+=Array.from({length:12},(_,i)=>{const x=64+i*6.5;return`<path d="M${x} 122 q3 -12 6 0" fill="#8a6a4a" stroke="#5a3c22" stroke-width=".8"/>`}).join('')}
  else if(L.a==='robe')s+=`<path d="M52 140 Q60 112 100 110 Q140 112 148 140 Q130 128 100 126 Q70 128 52 140Z" fill="${shade(c2,-.15)}" stroke="#e8c870" stroke-width="1.5"/>`;
  else s+=`<ellipse cx="66" cy="130" rx="16" ry="11" fill="${shade(c2,-.1)}"/><ellipse cx="134" cy="130" rx="16" ry="11" fill="${shade(c2,-.1)}"/>`;
  // neck and head
  s+=`<path d="M91 100 L109 100 L111 118 L89 118Z" fill="${shade(sk,-.18)}"/>`;
  if(L.ears)s+=`<path d="M78 88 L66 74 L80 96Z M122 88 L134 74 L120 96Z" fill="${sk}" stroke="${shade(sk,-.3)}" stroke-width="1"/>`;
  s+=`<path d="M77 82 Q77 60 100 60 Q123 60 123 82 L122 96 Q118 112 100 116 Q82 112 78 96Z" fill="url(#${id}s)"/><path d="M80 100 Q86 112 100 116 Q114 112 120 100" fill="none" stroke="${shade(sk,-.3)}" stroke-width="1" opacity=".6"/>`;
  if(L.gills)s+=`<path d="M80 98 l-4 3 M80 102 l-4 3 M120 98 l4 3 M120 102 l4 3" stroke="${shade(sk,-.4)}" stroke-width="1.2"/>`;
  if(L.paint)s+=`<path d="M84 80 L96 96 M116 80 L104 96" stroke="${L.paint}" stroke-width="3" opacity=".85"/>`;
  // eyes and brows
  const by=L.brow==='fierce'?[[84,82,96,86],[116,82,104,86]]:L.brow==='stern'?[[84,83,97,84],[116,83,103,84]]:[[84,84,96,82],[116,84,104,82]];
  if(L.patch)s+=`<path d="M78 80 L122 74" stroke="#1b140c" stroke-width="2"/><ellipse cx="109" cy="89" rx="6" ry="5" fill="#1b140c"/>`;
  for(const[ex,pat]of[[91,0],[109,1]]){if(L.patch&&pat)continue;s+=`<ellipse cx="${ex}" cy="89" rx="5.2" ry="3.4" fill="${L.glow?lt:'#f8f4ee'}"/>`;if(!L.glow)s+=`<circle cx="${ex+(pat?-.6:.6)}" cy="89.2" r="2.4" fill="${shade(c1,-.2)}"/><circle cx="${ex+(pat?-.6:.6)}" cy="89.2" r="1.2" fill="#140c08"/><circle cx="${ex-1}" cy="88" r=".8" fill="#fff"/>`;else s+=`<ellipse cx="${ex}" cy="89" rx="9" ry="6" fill="url(#${id}g)"/>`}
  s+=`<path d="M${by[0][0]} ${by[0][1]} L${by[0][2]} ${by[0][3]} M${by[1][0]} ${by[1][1]} L${by[1][2]} ${by[1][3]}" stroke="${L.beard||L.hair||'#2a1a10'}" stroke-width="2.6" stroke-linecap="round"/>`;
  s+=`<path d="M100 90 Q98 98 101 100" fill="none" stroke="${shade(sk,-.35)}" stroke-width="1.4"/><path d="M93 106 Q100 ${L.brow==='fierce'?104:109} 107 106" fill="none" stroke="${shade(sk,-.45)}" stroke-width="1.8" stroke-linecap="round"/>`;
  s+=`<ellipse cx="85" cy="99" rx="4" ry="2" fill="#ff8a8a" opacity=".18"/><ellipse cx="115" cy="99" rx="4" ry="2" fill="#ff8a8a" opacity=".18"/>`;
  if(L.scar)s+=`<path d="M112 80 L118 100" stroke="#a04a3a" stroke-width="1.6"/><path d="M111 84 l4 -1 M113 90 l4 -1 M114 96 l4 -1" stroke="#a04a3a" stroke-width="1"/>`;
  if(L.beard)s+=`<path d="M78 96 Q80 122 100 128 Q120 122 122 96 Q114 110 100 110 Q86 110 78 96Z" fill="${L.beard}"/><path d="M92 104 Q100 100 108 104" stroke="${L.beard}" stroke-width="4" fill="none"/>`;
  if(L.tusks)s+=`<path d="M90 108 Q86 100 88 96 Q92 102 93 108Z M110 108 Q114 100 112 96 Q108 102 107 108Z" fill="#f4ecd8"/>`;
  if(L.mask)s+=`<path d="M78 96 Q100 92 122 96 L120 112 Q100 120 80 112Z" fill="${shade(c2,-.2)}"/><path d="M80 100 Q100 96 120 100" stroke="${c1}" stroke-width="1"/>`;
  if(L.goggles)s+=`<rect x="80" y="70" width="40" height="7" rx="3" fill="#4a3a20"/><circle cx="90" cy="73" r="6" fill="#bfe8ff" stroke="#4a3a20" stroke-width="2"/><circle cx="110" cy="73" r="6" fill="#bfe8ff" stroke="#4a3a20" stroke-width="2"/>`;
  // front hair (only where the helm leaves the head showing)
  if(!cover&&L.hair&&!['crown','band','topknot','mohawk','spiky','flame','cap','hat','halo','leaf','feather','mask'].includes(hl)||(!cover&&L.hair&&['crown','halo'].includes(hl)))s+=`<path d="M76 84 Q74 58 100 56 Q126 58 124 84 Q118 70 100 68 Q86 68 82 78 Q80 82 76 84Z" fill="${L.hair}"/><path d="M90 62 Q96 70 92 78 M106 60 Q112 68 108 76" stroke="${shade(L.hair,.3)}" stroke-width="1.5" fill="none" opacity=".7"/>`;
  s+=helmSVG(h,id);
  // foreground sparkle and floor fade
  for(let i=0;i<6;i++){const x=20+rnd()*160,y=150+rnd()*80;s+=`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(1+rnd()*1.6).toFixed(1)}" fill="${lt}" opacity=".7"/>`}
  s+=`<rect width="200" height="240" fill="url(#${id}f)"/><rect x="1" y="1" width="198" height="238" fill="none" stroke="${R}" stroke-opacity=".35" stroke-width="2"/></svg>`;return s}
portrait=portrait2;

// ---- in-game sprite details: hair, eyes, armour accents, spikes ----
// Painted battlefield WebPs are drawn by gfx.js and must not get this procedural pass on top.
{const _ds=drawHeroSprite;drawHeroSprite=function(cx,h,T){
  const key=h.key||(h.H&&h.H.key);
  if(!(h.H&&h.H.sprite&&h.H.sprite.img)&&typeof heroArtReady==='function'&&heroArtReady('sprites',key))return;
  _ds(cx,h,T);if(h.H.sprite&&h.H.sprite.img)return;const L=LOOKX[h.key]||{},r=h.r,flip=Math.cos(Math.atan2(h.fy,h.fx))<0?-1:1,bob=h.mv?Math.sin(T*14)*2:Math.sin(T*3)*1;
  cx.save();cx.translate(h.x,h.y+bob-6);cx.scale(flip*1.2,1.2);
  if(L.sp&&L.a!=='robe'){cx.fillStyle='#e8e2d0';for(const s of[-1,1]){cx.beginPath();cx.moveTo(s*r*.5,-r*.35);cx.lineTo(s*r*.72,-r*.85);cx.lineTo(s*r*.75,-r*.3);cx.fill()}}
  cx.fillStyle=L.a==='robe'?'#e8c870':L.a==='leather'?'#3a2614':shade(h.H.c2,-.4);cx.fillRect(-r*.52,r*.38,r*1.04,r*.12);
  cx.fillStyle='#e8c870';cx.beginPath();cx.arc(0,r*.1,r*.13,0,7);cx.fill();
  if(L.beard){cx.fillStyle=L.beard;cx.beginPath();cx.arc(0,-r*.55,r*.32,.1,Math.PI-.1);cx.fill()}
  if(L.tusks){cx.fillStyle='#f4ecd8';cx.fillRect(-r*.22,-r*.6,r*.08,r*.18);cx.fillRect(r*.14,-r*.6,r*.08,r*.18)}
  if(L.hair&&!COVER.has(h.H.look.helm)&&L.hs!=='short'){cx.fillStyle=L.hair;cx.beginPath();cx.moveTo(-r*.5,-r*.9);cx.quadraticCurveTo(-r*.8,-r*.2,-r*.45,r*.05);cx.lineTo(-r*.3,-r*.6);cx.fill()}
  cx.fillStyle=L.glow?shade(h.H.c1,.7):'#f8f4ee';cx.beginPath();cx.arc(r*.12,-r*.78,r*.07,0,7);cx.arc(r*.34,-r*.78,r*.07,0,7);cx.fill();
  cx.restore()}}

// ---------- painted WebP assets ----------
// HERO_ART.sprites / .portraits hold decoded images keyed by hero. gfx.js draws a sprite only once
// naturalWidth is set, so a 404 or a slow decode keeps the procedural figure for that hero.
// size: on-screen height of the square in world pixels. foot: fraction down the square where the
// soles are (these sheets keep the feet 16px above the bottom of a 384 canvas, so 368/384).
// The painter places that line on the team ring: foot = 368/384 - 10/size.
const HERO_ART={portraits:{},sprites:{},size:70,foot:0.816,
  url(key,kind){return `assets/heroes/${kind==='sprite'?'sprites':'portraits'}/${key}.webp`}};
function heroArtReady(kind,key){const img=HERO_ART[kind]&&HERO_ART[kind][key];return img&&img.complete&&img.naturalWidth>0?img:null}
function preloadHeroArt(){
  if(typeof Image!=='function')return;
  for(const key in HEROES){for(const kind of ['sprites','portraits']){
    let img;try{img=new Image()}catch(e){return}
    if(!img)return;
    img.decoding='async';
    img.onload=()=>{if(img.naturalWidth)HERO_ART[kind][key]=img};
    img.onerror=()=>{};
    try{img.src=HERO_ART.url(key,kind==='sprites'?'sprite':'portrait')}catch(e){return}
  }}
}
preloadHeroArt();
const portraitSVG=portrait;
// Painted WebP sits above the procedural figure. .loaded (and .hart-img.on) hides that SVG
// once the file is ready, including images that were already in cache.
function hartReady(img){
  if(!img||!img.classList)return;
  img.classList.add('on');
  const p=img.parentElement;
  if(p&&p.classList)p.classList.add('loaded');
}
function watchHart(){
  if(typeof MutationObserver!=='function'||typeof document==='undefined'||!document.body)return;
  const mark=root=>{
    if(!root||typeof root.querySelectorAll!=='function')return;
    let list;try{list=root.querySelectorAll('img.hart-img')}catch(e){return}
    for(const img of list)if(img.complete&&img.naturalWidth>0)hartReady(img);
  };
  mark(document);
  try{
    const mo=new MutationObserver(recs=>{
      for(const r of recs)for(const n of r.addedNodes){
        if(!n||n.nodeType!==1)continue;
        if(n.matches&&n.matches('img.hart-img')){if(n.complete&&n.naturalWidth>0)hartReady(n)}
        else mark(n);
      }
    });
    mo.observe(document.body,{childList:true,subtree:true});
  }catch(e){}
}
portrait=function(h,cls){
  const rc=(typeof ROLE!=='undefined'&&ROLE[h.role])?ROLE[h.role].c:(h.c1||'#ffcf5a');
  const src=HERO_ART.url(h.key,'portrait');
  return `<span class="hart${cls?' '+cls:''}" style="--rc:${rc}"><img class="hart-img" alt="" draggable="false" decoding="async" src="${src}" onload="hartReady(this)" onerror="this.remove()">${portraitSVG(h,'')}</span>`;
};
// the online lobby draws every hero at once. Build each card once; a room update must not
// redraw fifty procedural portraits before it can show the countdown.
{const _drawP=portrait,cache=Object.create(null);
portrait=function(h,cls){if(!h||cls||!h.key)return _drawP(h,cls);return cache[h.key]||(cache[h.key]=_drawP(h))}}
watchHart();
