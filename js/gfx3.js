// ===== Ascent Arena — graphics pass 3: a sharper, richer map, impact flashes and kill streak banners =====
// Loaded after gfx2.js, in the browser only (the server never loads it). Draw-only, like gfx.js and gfx2.js.
//  - The ground: painted at full resolution on High (Medium and Low keep the lighter 60% canvas), with broad patches of
//    light and shade laid over the tiles so the map stops looking like one repeated pattern, darker lane shoulders,
//    and soft light pools around the towers. All of this is painted once, when the map is painted.
//  - Impacts: a bright star glint where heroes take hits, and a burst where a shot lands.
//  - Kill streak banners: First Blood, Double Kill, Triple Kill, Quad Kill, Ascendant (five) and Team Wipe, with the
//    killer's and the fallen hero's portraits. Works online too: the online client reports every death through GFX.onDie.
(()=>{
const reduce=()=>motionReduce();

// ---------- the ground ----------
// High paints the ground canvas at full size (3000 x 3000), the others at 60%. Changing the effects setting repaints it.
let paintedAt=null;
const groundScale=()=>gFull()?1:GS;
if(typeof paintGround==='function')paintGround=function(){const s=groundScale();paintedAt=SET.fx;ground.width=W*s;ground.height=H*s;const g=ground.getContext('2d');g.scale(s,s);paintWorld(g)};
HOOK.frame.push(()=>{if(paintedAt!==null&&paintedAt!==SET.fx&&groundScale()!==ground.width/W)paintGround();else paintedAt=SET.fx});

// broad light and shade over the whole map, then shoulders along the lanes and light around the towers
const _pw=paintWorld;paintWorld=function(g){_pw(g);if(g.canvas.width<800)return;g.save();const rn=mkRnd(4242),snow=ENV.theme==='snow';
  // 1) large soft patches: some darker and cooler, some lighter and warmer, so tiles never line up into a grid
  for(let i=0;i<150;i++){const x=rn()*W,y=rn()*H,r=110+rn()*320,dark=rn()<.55,a=.05+rn()*.07,gr=g.createRadialGradient(x,y,0,x,y,r);
    const c=dark?(snow?'70,90,130':'10,14,8'):(snow?'255,255,255':'255,226,160');gr.addColorStop(0,`rgba(${c},${a})`);gr.addColorStop(1,`rgba(${c},0)`);g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2)}
  // 2) lane shoulders: a worn, darker band along each side of every lane that blends the stone into the grass
  g.lineCap='round';g.lineJoin='round';
  for(const k of LANE_KEYS){const pts=LANES[k];
    for(const[w,c]of[[150,snow?'rgba(40,60,90,.08)':'rgba(20,14,6,.12)'],[118,snow?'rgba(40,60,90,.06)':'rgba(40,28,12,.1)']]){g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(pts[0][0],pts[0][1]);for(const p of pts.slice(1))g.lineTo(p[0],p[1]);g.stroke()}}
  // 3) scattered pebbles and fallen leaves over everything, at their own scale, so no two spots look the same
  for(let i=0;i<1400;i++){const x=rn()*W,y=rn()*H,s=1.2+rn()*2.6,kind=rn();
    if(kind<.55){g.fillStyle=snow?'rgba(90,100,120,.35)':'rgba(30,24,18,.4)';g.beginPath();g.ellipse(x+.8,y+.8,s,s*.7,rn()*3,0,7);g.fill();g.fillStyle=snow?'rgba(230,238,248,.7)':'rgba(170,158,136,.55)';g.beginPath();g.ellipse(x,y,s,s*.7,rn()*3,0,7);g.fill()}
    else if(!snow){g.fillStyle=['rgba(170,110,40,.5)','rgba(120,70,30,.45)','rgba(90,120,40,.45)'][i%3];g.beginPath();g.ellipse(x,y,s*1.6,s*.7,rn()*3,0,7);g.fill()}}
  // 4) warm light pools under every tower and core
  for(let t=0;t<2;t++){const pts=[CORE[t]];for(const k of LANE_KEYS){const L=LANES[k],a=t?L[L.length-1]:L[0],b=t?L[L.length-2]:L[1];for(const f of[.35,.7]){const d=Math.hypot(b[0]-a[0],b[1]-a[1]);if(d<10)continue;pts.push([a[0]+(b[0]-a[0])*Math.min(f,1100*f/d),a[1]+(b[1]-a[1])*Math.min(f,1100*f/d)])}}
    for(const[x,y]of pts){const r=170,gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,snow?'rgba(255,236,200,.13)':'rgba(255,210,140,.12)');gr.addColorStop(1,'rgba(255,210,140,0)');g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2)}}
  g.restore()};

// ---------- impacts ----------
const STARS=[];let lastProjs=[];
function star(x,y,c,r){if(STARS.length>=30)STARS.shift();STARS.push({x,y,c:gHex(c),r,t:0,T:.22,rot:Math.random()*.8})}
const _hurt=GFX.onHurt;
GFX.onHurt=(src,t,lost)=>{_hurt(src,t,lost);
  try{if(!t||!gHi()||!(lost>0)||!onCam(t.x,t.y,60))return;const me=G.me,mine=src===me,heroHit=t.kind==='hero';
    if(!heroHit&&!mine&&!(t.M&&t.M.boss))return;if(t._starT!=null&&G.T-t._starT<.07)return;t._starT=G.T;
    const big=Math.min(1,lost/Math.max(1,t.maxHp)*6),r=(t.r||16)*(.9+big*1.4),dx=t._hdx||0,dy=t._hdy||0;
    star(t.x-dx*(t.r||16)*.5,t.y-(t.r||16)*.55-dy*(t.r||16)*.3,src&&src.col||'#ffffff',r)}catch(e){}};
// a shot that disappears before its time ran out has hit something: burst where it landed
HOOK.update.push(()=>{if(!gHi()){lastProjs=G.projs.slice();return}const now=new Set(G.projs);
  for(const p of lastProjs)if(!now.has(p)&&p.life>.03&&onCam(p.x,p.y,40)&&!p.hook){const c=gHex(p.col),fin=!!p.fin;
    FX.flash(p.x,p.y,c,(p.r||5)*(fin?7:4.5),fin?.22:.14);FX.sparks(p.x,p.y,shade(c,.45),fin?8:3,fin?240:160);if(fin)FX.ring(p.x,p.y,c,(p.r||5)*8,4,.28)}
  lastProjs=G.projs.slice();
  for(const s of STARS)s.t+=GFX.dt;for(let i=STARS.length-1;i>=0;i--)if(STARS[i].t>=STARS[i].T)STARS.splice(i,1)});
HOOK.world.push((L,R,Tp,B)=>{if(!STARS.length)return;const g=cx;g.save();g.globalCompositeOperation='lighter';
  for(const s of STARS){if(s.x<L||s.x>R||s.y<Tp||s.y>B)continue;const p=s.t/s.T,a=1-p,e=gEase(Math.min(1,p*3)),r=s.r*(.6+e*.6);
    gGlow(g,s.x,s.y,r*1.6,s.c,a*.8);g.save();g.translate(s.x,s.y);g.rotate(s.rot);g.fillStyle=`rgba(255,255,255,${a})`;
    for(let k=0;k<2;k++){g.beginPath();g.ellipse(0,0,r,r*.09+.6,k*Math.PI/2,0,7);g.fill()}
    g.globalAlpha=a*.6;g.fillStyle=s.c;g.beginPath();g.ellipse(0,0,r*.55,r*.06+.5,Math.PI/4,0,7);g.ellipse(0,0,r*.55,r*.06+.5,-Math.PI/4,0,7);g.fill();g.restore()}
  g.restore()});

// ---------- hero health bars: a thin rim in the team's colour on High ----------
const _hb=heroBar;heroBar=function(h,y,ally){_hb(h,y,ally);if(!gFull())return;const g=cx,w=58,x=h.x-w/2;
  g.strokeStyle=ally?(h===G.me?'rgba(255,214,110,.75)':'rgba(120,200,255,.6)'):'rgba(255,110,120,.6)';g.lineWidth=1;g.beginPath();g.roundRect(x-2.5,y-2.5,w+5,12,4.5);g.stroke()};

// ---------- kill streak banners ----------
const NAMES={2:'Double Kill',3:'Triple Kill',4:'Quad Kill',5:'Ascendant'};
const BAN=[];GFX.banners=BAN;let firstDone=false;
// one banner at a time: a newer one waiting cuts the current one short
function banner(title,killer,victim,teamCol){if(BAN.length>=3)BAN.splice(1,1);const b0=BAN[0];if(b0&&b0.t>.5)b0.T=Math.min(b0.T,b0.t+.45);BAN.push({title,killer,victim,col:teamCol,t:0,T:2.4})}
const _die=GFX.onDie;
GFX.onDie=(t,src)=>{_die(t,src);
  try{if(!t||t.kind!=='hero'||!G.me||t.pet||t.clone)return;
    let k=src&&src.kind==='hero'?src:src&&src.owner&&src.owner.kind==='hero'?src.owner:null;
    if(k&&k.team===t.team)k=null;
    const col=k?TC[k.team]:TC[1-t.team];
    if(k){if(!k._mkT||G.T-k._mkT>10||k._mkN==null)k._mkN=0;k._mkN++;k._mkT=G.T}
    t._mkN=0;
    if(!firstDone){firstDone=true;if(k){banner('First Blood',k,t,col);return}}
    const n=k?Math.min(5,k._mkN):0;if(n>=2)banner(NAMES[n],k,t,col);
    // every hero of one team down at the same moment
    const team=G.units.filter(u=>u.kind==='hero'&&u.team===t.team&&!u.pet&&!u.clone);
    if(team.length>=3&&team.every(u=>u.dead)&&!(n>=5))banner('Team Wipe',k,t,col)}catch(e){}};
const _setup=setupWorld;setupWorld=function(...a){BAN.length=0;STARS.length=0;lastProjs=[];firstDone=false;return _setup.apply(this,a)};
HOOK.update.push(dt=>{if(!BAN.length)return;BAN[0].t+=dt;if(BAN[0].t>=BAN[0].T)BAN.shift()});

function portraitOf(h){return h&&typeof heroArtReady==='function'?heroArtReady('portraits',h.key):null}
function face(g,h,x,y,R,ring,fallen){g.save();g.beginPath();g.arc(x,y,R,0,7);g.fillStyle='#14100c';g.fill();g.clip();
  const im=portraitOf(h);if(im){const nw=im.naturalWidth,nh=im.naturalHeight,s=Math.max(R*2/nw,R*2.6/nh);g.drawImage(im,x-nw*s/2,y-R*1.05,nw*s,nh*s)}
  else if(h){g.fillStyle=h.col||'#888';g.fillRect(x-R,y-R,R*2,R*2);g.fillStyle='#fff';g.font=`900 ${Math.round(R)}px Cinzel,serif`;g.textAlign='center';g.textBaseline='middle';g.fillText((h.H&&h.H.name||'?')[0],x,y+1)}
  if(fallen){g.fillStyle='rgba(30,0,0,.45)';g.fillRect(x-R,y-R,R*2,R*2)}
  g.restore();g.strokeStyle=ring;g.lineWidth=3;g.beginPath();g.arc(x,y,R,0,7);g.stroke();g.strokeStyle='rgba(0,0,0,.6)';g.lineWidth=1;g.beginPath();g.arc(x,y,R+2,0,7);g.stroke();
  if(fallen){g.strokeStyle='rgba(255,70,70,.9)';g.lineWidth=3;g.lineCap='round';g.beginPath();g.moveTo(x-R*.55,y-R*.55);g.lineTo(x+R*.55,y+R*.55);g.stroke()}}
// while a banner shows, the kill feed under it moves down out of its way
let feedTop=null;const feedEl=()=>typeof document!=='undefined'&&document.getElementById&&document.getElementById('feed');
function moveFeed(px){if(px===feedTop)return;feedTop=px;const f=feedEl();if(f&&f.style)f.style.top=px==null?'':px+'px'}
HOOK.screen.push((vw,vh)=>{const b=BAN[0];if(!b||!G.me){moveFeed(null);return}const g=cx,rm=reduce(),t=b.t,inA=gClamp(t/.22),out=t>b.T-.35?gClamp((b.T-t)/.35):1,a=inA*out;if(a<=0)return;
  const ally=b.killer?b.killer.team===G.me.team:b.victim.team!==G.me.team,mine=b.killer===G.me;
  const S=Math.min(1.15,Math.max(.62,Math.min(vw/760,vh/420))),cxm=vw/2,y=vh*.13,pw=330*S,ph=64*S,pop=rm?1:1+(1-gEase(inA))*.35;
  g.save();g.globalAlpha=a;g.translate(cxm,y);g.scale(pop,pop);
  const trim=ally?'#ffd36a':'#ff6a78',glow=ally?(mine?'#ffcf5a':'#6fb6ff'):'#ff4d5e';
  // plate: a dark angled band with gold or red trim and a soft coloured glow behind it
  g.save();g.globalCompositeOperation='lighter';gGlow(g,0,0,pw*.62,glow,.35);g.restore();
  const plate=()=>{g.beginPath();g.moveTo(-pw/2,0);g.lineTo(-pw/2+ph*.42,-ph/2);g.lineTo(pw/2-ph*.42,-ph/2);g.lineTo(pw/2,0);g.lineTo(pw/2-ph*.42,ph/2);g.lineTo(-pw/2+ph*.42,ph/2);g.closePath()};
  const gr=g.createLinearGradient(0,-ph/2,0,ph/2);gr.addColorStop(0,'rgba(34,26,20,.94)');gr.addColorStop(.5,'rgba(14,10,8,.94)');gr.addColorStop(1,'rgba(26,18,14,.94)');
  plate();g.fillStyle=gr;g.fill();g.lineWidth=2.5*S;g.strokeStyle=trim;g.stroke();
  if(gHi()&&!rm){g.save();plate();g.clip();const sw=-pw/2+((t*.9)%1.4)*pw,sh=g.createLinearGradient(sw-60*S,0,sw+60*S,0);sh.addColorStop(0,'rgba(255,255,255,0)');sh.addColorStop(.5,'rgba(255,255,255,.16)');sh.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=sh;g.fillRect(-pw/2,-ph/2,pw,ph);g.restore()}
  // title
  g.textAlign='center';g.textBaseline='middle';g.font=`900 ${Math.round(24*S)}px Cinzel,serif`;g.lineWidth=5*S;g.strokeStyle='rgba(8,5,3,.95)';g.strokeText(b.title.toUpperCase(),0,-ph*.08);
  const tg=g.createLinearGradient(0,-ph*.3,0,ph*.15);tg.addColorStop(0,ally?'#fff6d0':'#ffe0e3');tg.addColorStop(1,trim);g.fillStyle=tg;g.fillText(b.title.toUpperCase(),0,-ph*.08);
  g.font=`700 ${Math.round(12*S)}px "Barlow Condensed",sans-serif`;g.fillStyle='rgba(240,228,210,.9)';
  const kn=b.killer?(mine?'You':b.killer.H.name):'',vn=b.victim===G.me?'you':b.victim.H.name;g.fillText(b.killer?`${kn} took down ${vn}`:`${b.victim.H.name} fell`,0,ph*.3);
  // portraits on both ends: the killer in the team's colour, the fallen hero greyed with a slash
  const R=ph*.62;moveFeed(Math.round(y+R+10));if(b.killer)face(g,b.killer,-pw/2-R*.35,0,R,ally?'#ffd36a':'#ff6a78',false);face(g,b.victim,pw/2+R*.35,0,R*.82,'#8a8076',true);
  g.restore()});
paintGround();
})();
