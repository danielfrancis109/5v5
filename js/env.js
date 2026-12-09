// ===== Ascent Arena — environment kit =====
// 1) PATTERNS: seamless 256px ground tiles drawn from code. To use real art, set ENV.images[name] = an Image of a seamless tile.
// 2) PROPS: decoration drawers (trees, ruins, reeds...). Each takes (ctx, x, y, size, rnd, variant).
// 3) ZONES: which patterns and props each part of the map uses. The map is painted from zones + lanes + props.
const ENV={images:{},tiles:{}};
const TILE=256;
function mkRnd(seed){let s=seed||1;return()=>(s=(s*16807)%2147483647)/2147483647}
function tile(fn,seed){const c=document.createElement('canvas');c.width=c.height=TILE;const g=c.getContext('2d'),rnd=mkRnd(seed);
  const wrap=(x,y,r,draw)=>{for(const ox of[-TILE,0,TILE])for(const oy of[-TILE,0,TILE])if(x+ox>-r&&x+ox<TILE+r&&y+oy>-r&&y+oy<TILE+r)draw(x+ox,y+oy)};fn(g,rnd,wrap);return c}
const blades=(g,rnd,wrap,n,cols,len)=>{g.lineCap='round';for(let i=0;i<n;i++){const x=rnd()*TILE,y=rnd()*TILE,l=len*(.5+rnd()),c=cols[i%cols.length],lean=(rnd()-.5)*5;wrap(x,y,12,(X,Y)=>{g.strokeStyle=c;g.lineWidth=1.5;g.beginPath();g.moveTo(X,Y);g.lineTo(X+lean,Y-l);g.stroke()})}};
const blots=(g,rnd,wrap,n,cols,r0,r1)=>{for(let i=0;i<n;i++){const x=rnd()*TILE,y=rnd()*TILE,r=r0+rnd()*(r1-r0),c=cols[i%cols.length];wrap(x,y,r,(X,Y)=>{const gr=g.createRadialGradient(X,Y,0,X,Y,r);gr.addColorStop(0,c);gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(X-r,Y-r,r*2,r*2)})}};
const PATTERNS={
  grass:{n:'Meadow grass',use:'Open ground, lane verges',f:(g,rnd,wrap)=>{g.fillStyle='#2f4a26';g.fillRect(0,0,TILE,TILE);blots(g,rnd,wrap,14,['rgba(80,120,55,.35)','rgba(20,35,15,.35)'],25,60);
    blades(g,rnd,wrap,700,['rgba(130,180,85,.55)','rgba(45,80,35,.6)','rgba(95,140,60,.5)'],7);for(let i=0;i<14;i++){const x=rnd()*TILE,y=rnd()*TILE,c=['#f6e27a','#ffffff','#e9a6d8'][i%3];wrap(x,y,4,(X,Y)=>{g.fillStyle=c;g.beginPath();g.arc(X,Y,1.8,0,7);g.fill()})}}},
  forest:{n:'Forest floor',use:'Blue-side jungle',f:(g,rnd,wrap)=>{g.fillStyle='#22351d';g.fillRect(0,0,TILE,TILE);blots(g,rnd,wrap,16,['rgba(60,90,40,.4)','rgba(10,20,8,.45)'],20,55);
    for(let i=0;i<120;i++){const x=rnd()*TILE,y=rnd()*TILE,a=rnd()*3,c=['#4b6b2e','#6b5a2a','#3a5426'][i%3];wrap(x,y,6,(X,Y)=>{g.fillStyle=c;g.beginPath();g.ellipse(X,Y,4,2,a,0,7);g.fill()})}
    blades(g,rnd,wrap,350,['rgba(90,140,60,.45)','rgba(30,55,25,.6)'],6)}},
  autumn:{n:'Autumn grass',use:'Red-side jungle',f:(g,rnd,wrap)=>{g.fillStyle='#4a4325';g.fillRect(0,0,TILE,TILE);blots(g,rnd,wrap,14,['rgba(140,100,40,.35)','rgba(40,30,12,.4)'],25,60);
    blades(g,rnd,wrap,550,['rgba(190,160,80,.5)','rgba(95,80,35,.6)','rgba(150,110,50,.5)'],7);
    for(let i=0;i<70;i++){const x=rnd()*TILE,y=rnd()*TILE,a=rnd()*3,c=['#d9772e','#b8452a','#e8b33c'][i%3];wrap(x,y,6,(X,Y)=>{g.fillStyle=c;g.beginPath();g.ellipse(X,Y,4,2.2,a,0,7);g.fill()})}}},
  dirt:{n:'Packed dirt',use:'Lane edges, camps',f:(g,rnd,wrap)=>{g.fillStyle='#55432f';g.fillRect(0,0,TILE,TILE);blots(g,rnd,wrap,18,['rgba(120,95,65,.35)','rgba(30,22,14,.35)'],20,50);
    for(let i=0;i<160;i++){const x=rnd()*TILE,y=rnd()*TILE,r=1+rnd()*3,c=rnd()<.5?'#7d6a52':'#3a2d20';wrap(x,y,r,(X,Y)=>{g.fillStyle=c;g.beginPath();g.arc(X,Y,r,0,7);g.fill()})}
    g.strokeStyle='rgba(25,18,10,.45)';g.lineWidth=1.2;for(let i=0;i<10;i++){let x=rnd()*TILE,y=rnd()*TILE;g.beginPath();g.moveTo(x,y);for(let k=0;k<4;k++){x+=(rnd()-.5)*30;y+=(rnd()-.5)*30;g.lineTo(x,y)}g.stroke()}}},
  cobble:{n:'Cobblestone',use:'Lanes',f:(g,rnd)=>{g.fillStyle='#2e261e';g.fillRect(0,0,TILE,TILE);const rh=32,cw=36;
    for(let r=0;r<TILE/rh;r++){const off=r%2?cw/2:0;for(let c=-1;c<=TILE/cw;c++){const x=c*cw+off,y=r*rh,v=95+rnd()*45|0,w=cw-4,h=rh-4;
      const gr=g.createLinearGradient(x,y,x,y+h);gr.addColorStop(0,`rgb(${v+30},${v+20},${v+6})`);gr.addColorStop(1,`rgb(${v-10},${v-18},${v-28})`);g.fillStyle=gr;
      for(const ox of[0,TILE,-TILE]){g.beginPath();g.roundRect(x+2+ox+(rnd()-.5)*2,y+2,w,h,8);g.fill()}}}
    blots(g,rnd,()=>{},0,[],0,0);g.fillStyle='rgba(90,130,60,.35)';for(let i=0;i<30;i++){g.beginPath();g.arc(rnd()*TILE,(rnd()*8|0)*rh,2+rnd()*2,0,7);g.fill()}}},
  sand:{n:'River sand',use:'River banks',f:(g,rnd,wrap)=>{g.fillStyle='#9c875c';g.fillRect(0,0,TILE,TILE);blots(g,rnd,wrap,12,['rgba(190,170,120,.35)','rgba(90,70,40,.3)'],25,60);
    for(let i=0;i<900;i++){const x=rnd()*TILE,y=rnd()*TILE;g.fillStyle=rnd()<.5?'rgba(230,210,160,.5)':'rgba(80,60,35,.4)';g.fillRect(x,y,1.5,1.5)}
    g.strokeStyle='rgba(70,55,30,.25)';g.lineWidth=2;for(let y=8;y<TILE;y+=28){g.beginPath();for(let x=0;x<=TILE;x+=8)g.lineTo(x,y+Math.sin(x/TILE*Math.PI*4)*5);g.stroke()}}},
  water:{n:'Shallow water',use:'River',f:(g,rnd,wrap)=>{const gr=g.createLinearGradient(0,0,TILE,TILE);gr.addColorStop(0,'#1d5470');gr.addColorStop(.5,'#22607e');gr.addColorStop(1,'#1d5470');g.fillStyle=gr;g.fillRect(0,0,TILE,TILE);
    blots(g,rnd,wrap,10,['rgba(80,170,200,.25)','rgba(10,40,60,.35)'],30,70);g.strokeStyle='rgba(200,240,255,.22)';g.lineWidth=2;g.lineCap='round';
    for(let i=0;i<26;i++){const x=rnd()*TILE,y=rnd()*TILE,l=10+rnd()*16;wrap(x,y,l,(X,Y)=>{g.beginPath();g.moveTo(X-l,Y);g.quadraticCurveTo(X,Y-5,X+l,Y);g.stroke()})}}},
  plaza:{n:'Ancient flagstone',use:'Center ruins, fountains',f:(g,rnd)=>{g.fillStyle='#2c251e';g.fillRect(0,0,TILE,TILE);const s=64;
    for(let y=0;y<TILE;y+=s)for(let x=0;x<TILE;x+=s){const v=105+rnd()*30|0;g.fillStyle=`rgb(${v},${v-10},${v-24})`;g.fillRect(x+2,y+2,s-4,s-4);
      g.strokeStyle='rgba(30,22,15,.5)';g.lineWidth=1.2;if(rnd()<.5){g.beginPath();g.moveTo(x+rnd()*s,y+3);g.lineTo(x+rnd()*s,y+s-3);g.stroke()}
      if(rnd()<.3){g.fillStyle='rgba(90,130,60,.45)';g.beginPath();g.arc(x+rnd()*s,y+rnd()*s,4+rnd()*6,0,7);g.fill()}}}},
  scorched:{n:'Scorched rock',use:'Drake lair',f:(g,rnd,wrap)=>{g.fillStyle='#2a201c';g.fillRect(0,0,TILE,TILE);blots(g,rnd,wrap,14,['rgba(80,50,35,.4)','rgba(10,6,5,.5)'],25,60);
    g.lineCap='round';for(let i=0;i<9;i++){let x=rnd()*TILE,y=rnd()*TILE;g.strokeStyle='rgba(255,120,40,.55)';g.lineWidth=2;g.shadowColor='#ff7a2a';g.shadowBlur=6;g.beginPath();g.moveTo(x,y);for(let k=0;k<5;k++){x+=(rnd()-.5)*36;y+=(rnd()-.5)*36;g.lineTo(x,y)}g.stroke()}g.shadowBlur=0}},
  snow:{n:'Fresh snow',use:'Winter map: jungle and verges',f:(g,rnd,wrap)=>{g.fillStyle='#dfe8f0';g.fillRect(0,0,TILE,TILE);blots(g,rnd,wrap,10,['rgba(170,195,225,.16)','rgba(255,255,255,.3)'],40,90);
    for(let i=0;i<300;i++){const x=rnd()*TILE,y=rnd()*TILE;g.fillStyle=rnd()<.5?'rgba(255,255,255,.9)':'rgba(150,175,210,.5)';g.fillRect(x,y,1.5,1.5)}}},
  snowblue:{n:'Blue twilight snow',use:'Winter map: red-side jungle',f:(g,rnd,wrap)=>{g.fillStyle='#c9d6ea';g.fillRect(0,0,TILE,TILE);blots(g,rnd,wrap,10,['rgba(140,160,210,.18)','rgba(240,245,255,.3)'],40,90);
    for(let i=0;i<300;i++){const x=rnd()*TILE,y=rnd()*TILE;g.fillStyle=rnd()<.5?'rgba(255,255,255,.85)':'rgba(120,140,200,.45)';g.fillRect(x,y,1.5,1.5)}}},
  frozen:{n:'Frozen earth',use:'Winter map: lane verges, banks',f:(g,rnd,wrap)=>{g.fillStyle='#7d8794';g.fillRect(0,0,TILE,TILE);blots(g,rnd,wrap,18,['rgba(230,240,250,.45)','rgba(40,50,60,.35)'],20,55);
    for(let i=0;i<140;i++){const x=rnd()*TILE,y=rnd()*TILE,r=1+rnd()*3;wrap(x,y,r,(X,Y)=>{g.fillStyle=rnd()<.6?'#eef4fa':'#4a5562';g.beginPath();g.arc(X,Y,r,0,7);g.fill()})}}},
  ice:{n:'River ice',use:'Winter map: river',f:(g,rnd,wrap)=>{const gr=g.createLinearGradient(0,0,TILE,TILE);gr.addColorStop(0,'#9fd0e8');gr.addColorStop(.5,'#bfe2f2');gr.addColorStop(1,'#9fd0e8');g.fillStyle=gr;g.fillRect(0,0,TILE,TILE);
    g.strokeStyle='rgba(255,255,255,.7)';g.lineWidth=1.5;for(let i=0;i<10;i++){let x=rnd()*TILE,y=rnd()*TILE;g.beginPath();g.moveTo(x,y);for(let k=0;k<4;k++){x+=(rnd()-.5)*50;y+=(rnd()-.5)*50;g.lineTo(x,y)}g.stroke()}
    blots(g,rnd,wrap,8,['rgba(255,255,255,.4)'],20,50)}},
  snowcobble:{n:'Snowy cobblestone',use:'Winter map: lanes',f:(g,rnd)=>{g.drawImage(ENV.tiles.cobble||(ENV.tiles.cobble=tile(PATTERNS.cobble.f,6*977+13)),0,0);g.fillStyle='rgba(230,240,250,.35)';g.fillRect(0,0,TILE,TILE);
    for(let i=0;i<40;i++){const x=rnd()*TILE,y=rnd()*TILE,r=10+rnd()*22,gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,'rgba(250,252,255,.85)');gr.addColorStop(1,'rgba(250,252,255,0)');g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2)}}},
  rune:{n:'Rune circle stone',use:'Titan arena',f:(g,rnd,wrap)=>{g.fillStyle='#4a4740';g.fillRect(0,0,TILE,TILE);blots(g,rnd,wrap,14,['rgba(120,115,100,.4)','rgba(20,18,15,.4)'],25,60);
    g.strokeStyle='rgba(150,220,255,.25)';g.lineWidth=2;for(let i=0;i<6;i++){const x=rnd()*TILE,y=rnd()*TILE;wrap(x,y,14,(X,Y)=>{g.beginPath();g.arc(X,Y,10,0,5);g.moveTo(X-6,Y);g.lineTo(X+6,Y);g.stroke()})}}}
};
// world scale of each pattern on the battlefield (1 = one 256px tile spans 256 world units; heroes are ~40 units tall)
const PSCALE={snowcobble:.42,snow:.7,snowblue:.7,frozen:.6,ice:.9,cobble:.42,plaza:.5,grass:.7,forest:.7,autumn:.7,dirt:.6,sand:.6,water:.9,scorched:.7,rune:.7};
ENV.theme='summer';
const SNOWMAP={forest:'snow',autumn:'snowblue',grass:'snow',dirt:'frozen',sand:'frozen',water:'ice',cobble:'snowcobble'};
function pat(g,name,sc){if(sc==null&&ENV.theme==='snow'&&SNOWMAP[name])name=SNOWMAP[name];const img=ENV.images[name];let p;if(img&&img.complete)p=g.createPattern(img,'repeat');else{if(!ENV.tiles[name])ENV.tiles[name]=tile(PATTERNS[name].f,name.length*977+13);p=g.createPattern(ENV.tiles[name],'repeat')}
  const k=sc==null?PSCALE[name]||1:sc;if(k!==1&&p.setTransform)p.setTransform(new DOMMatrix().scale(k));return p}

// ---------- props ----------
const shadowE=(g,x,y,rx,ry)=>{g.fillStyle='rgba(0,0,0,.35)';g.beginPath();g.ellipse(x+rx*.25,y+ry*.6,rx,ry,0,0,7);g.fill()};
const PROPS={
  oak:{n:'Oak tree',f:(g,x,y,s,rnd,v)=>{if(v==='snow')return PROPS.pine.f(g,x,y,s*.95,rnd,'snow');const C=v==='autumn'?['#7a2e14','#c4512a','#e8973c','#f2c55a']:['#1d3d18','#2f6127','#4f8c38','#86c05a'];shadowE(g,x,y,s*1.05,s*.55);
    g.fillStyle='#4a3220';g.fillRect(x-s*.09,y-s*.1,s*.18,s*.45);for(let i=0;i<9;i++){const a=i/9*6.28+rnd(),r=s*(.35+rnd()*.25),cx2=x+Math.cos(a)*s*.35,cy2=y-s*.45+Math.sin(a)*s*.28,gr=g.createRadialGradient(cx2-r*.3,cy2-r*.4,1,cx2,cy2,r);
      gr.addColorStop(0,C[3]);gr.addColorStop(.45,C[2]);gr.addColorStop(1,C[0]);g.fillStyle=gr;g.beginPath();g.arc(cx2,cy2,r,0,7);g.fill()}
    const gr=g.createRadialGradient(x-s*.15,y-s*.65,1,x,y-s*.5,s*.5);gr.addColorStop(0,C[3]);gr.addColorStop(1,C[1]);g.fillStyle=gr;g.beginPath();g.arc(x,y-s*.5,s*.45,0,7);g.fill()}},
  pine:{n:'Pine tree',f:(g,x,y,s,rnd,v)=>{shadowE(g,x,y,s*.8,s*.4);g.fillStyle='#3a2616';g.fillRect(x-s*.07,y-s*.15,s*.14,s*.35);
    const C=v==='autumn'?['#3a3a1a','#5c5a26','#7d7a3a']:v==='snow'?['#1a3a34','#24504a','#2f645a']:['#123018','#1f4d24','#2f6e33'];for(let i=0;i<4;i++){const w=s*(.75-i*.15),ty=y-s*(.2+i*.33);g.fillStyle=C[i%3];g.beginPath();g.moveTo(x-w,ty);g.lineTo(x,ty-s*.55);g.lineTo(x+w,ty);g.closePath();g.fill();
      if(v==='snow'){g.fillStyle='#f4f8fc';g.beginPath();g.moveTo(x-w*.55,ty-s*.22);g.lineTo(x,ty-s*.55);g.lineTo(x+w*.55,ty-s*.22);g.quadraticCurveTo(x,ty-s*.3,x-w*.55,ty-s*.22);g.fill()}
      g.fillStyle='rgba(255,255,255,.08)';g.beginPath();g.moveTo(x,ty-s*.55);g.lineTo(x-w,ty);g.lineTo(x-w*.4,ty);g.fill()}}},
  shrub:{n:'Shrub',f:(g,x,y,s,rnd,v)=>{shadowE(g,x,y,s*.7,s*.3);for(let i=0;i<6;i++){const a=rnd()*6.28,r=s*(.25+rnd()*.2),X=x+Math.cos(a)*s*.3,Y=y-s*.2+Math.sin(a)*s*.2,gr=g.createRadialGradient(X-r*.3,Y-r*.3,1,X,Y,r);
    gr.addColorStop(0,v==='autumn'?'#d9a13c':v==='snow'?'#ffffff':'#7fbf52');gr.addColorStop(1,v==='autumn'?'#6a3a14':v==='snow'?'#8aa2bf':'#24501d');g.fillStyle=gr;g.beginPath();g.arc(X,Y,r,0,7);g.fill()}}},
  flowers:{n:'Flower patch',f:(g,x,y,s,rnd,v)=>{if(v==='snow')return PROPS.crystal.f(g,x,y,s*.6,rnd,'#bfe8ff');const C=v==='autumn'?['#ffb347','#ff7a5c','#ffe08a']:['#f6e27a','#ffffff','#e9a6d8','#9fd0ff'];for(let i=0;i<14;i++){const X=x+(rnd()-.5)*s,Y=y+(rnd()-.5)*s*.6;
    g.strokeStyle='#3a6a2a';g.lineWidth=1;g.beginPath();g.moveTo(X,Y+5);g.lineTo(X,Y);g.stroke();g.fillStyle=C[i%C.length];g.beginPath();g.arc(X,Y,2.4,0,7);g.fill()}}},
  mushrooms:{n:'Mushroom ring',f:(g,x,y,s,rnd)=>{for(let i=0;i<7;i++){const a=i/7*6.28,X=x+Math.cos(a)*s*.4,Y=y+Math.sin(a)*s*.25;g.fillStyle='#e8dcc0';g.fillRect(X-1.5,Y-3,3,5);
    g.fillStyle=i%2?'#c43a2a':'#e0a03a';g.beginPath();g.ellipse(X,Y-3,5,3.5,0,Math.PI,0);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(X-1.5,Y-4.5,.9,0,7);g.fill()}}},
  stump:{n:'Tree stump',f:(g,x,y,s)=>{shadowE(g,x,y,s*.5,s*.25);g.fillStyle='#5a3c22';g.fillRect(x-s*.35,y-s*.3,s*.7,s*.35);g.fillStyle='#a07a4a';g.beginPath();g.ellipse(x,y-s*.3,s*.35,s*.18,0,0,7);g.fill();
    g.strokeStyle='#6b4a2a';g.lineWidth=1;for(let r=.08;r<.35;r+=.08){g.beginPath();g.ellipse(x,y-s*.3,s*r,s*r*.5,0,0,7);g.stroke()}}},
  log:{n:'Fallen log',f:(g,x,y,s,rnd)=>{const a=rnd()*3;g.save();g.translate(x,y);g.rotate(a);shadowE(g,0,4,s*.8,s*.2);g.fillStyle='#5a3c22';g.beginPath();g.roundRect(-s*.8,-s*.15,s*1.6,s*.3,s*.15);g.fill();
    g.fillStyle='#a07a4a';g.beginPath();g.ellipse(s*.8,0,s*.08,s*.15,0,0,7);g.fill();g.fillStyle='rgba(90,140,60,.6)';g.beginPath();g.arc(-s*.2,-s*.1,s*.12,0,7);g.fill();g.restore()}},
  reeds:{n:'Reeds',f:(g,x,y,s,rnd)=>{g.lineCap='round';for(let i=0;i<10;i++){const X=x+(rnd()-.5)*s,l=s*(.5+rnd()*.5),lean=(rnd()-.5)*8;g.strokeStyle=i%2?'#6f8a3a':'#4d6a2a';g.lineWidth=1.8;g.beginPath();g.moveTo(X,y);g.lineTo(X+lean,y-l);g.stroke();
    if(i%3===0){g.fillStyle='#6b4a2a';g.beginPath();g.ellipse(X+lean,y-l,1.8,4,0,0,7);g.fill()}}}},
  lily:{n:'Lily pads',f:(g,x,y,s,rnd)=>{for(let i=0;i<4;i++){const X=x+(rnd()-.5)*s,Y=y+(rnd()-.5)*s*.6,r=s*(.12+rnd()*.08),a=rnd()*6;g.fillStyle=i%2?'#3f7a35':'#4f8c3e';g.beginPath();g.moveTo(X,Y);g.arc(X,Y,r,a,a+5.7);g.closePath();g.fill();
    if(i===0){g.fillStyle='#ffd0e8';g.beginPath();g.arc(X,Y,r*.35,0,7);g.fill()}}}},
  pillar:{n:'Ruined pillar',f:(g,x,y,s,rnd)=>{shadowE(g,x,y,s*.4,s*.18);const h=s*(.6+rnd()*.6);g.fillStyle='#8a7e6c';g.fillRect(x-s*.22,y-h,s*.44,h);g.fillStyle='#a39682';g.fillRect(x-s*.22,y-h,s*.14,h);
    g.fillStyle='#6d6252';g.beginPath();g.ellipse(x,y,s*.3,s*.12,0,0,7);g.fill();g.fillStyle='#b4a892';g.beginPath();g.moveTo(x-s*.22,y-h);g.lineTo(x-s*.05,y-h-s*.1);g.lineTo(x+s*.1,y-h+s*.02);g.lineTo(x+s*.22,y-h-s*.06);g.lineTo(x+s*.22,y-h);g.fill();
    g.fillStyle='rgba(90,140,60,.6)';g.beginPath();g.arc(x-s*.12,y-h*.3,s*.08,0,7);g.fill()}},
  wall:{n:'Broken wall',f:(g,x,y,s,rnd)=>{shadowE(g,x,y,s*.8,s*.15);for(let r=0;r<3;r++)for(let c=0;c<5-r;c++){if(rnd()<.15)continue;const X=x-s*.75+c*s*.3+r*s*.15,Y=y-r*s*.16;g.fillStyle=`rgb(${120+rnd()*30|0},${110+rnd()*25|0},${95+rnd()*20|0})`;g.fillRect(X,Y-s*.15,s*.28,s*.14);g.strokeStyle='#3a3024';g.lineWidth=1;g.strokeRect(X,Y-s*.15,s*.28,s*.14)}}},
  statue:{n:'Guardian statue',f:(g,x,y,s,rnd,v)=>{shadowE(g,x,y,s*.5,s*.2);g.fillStyle='#6d6252';g.fillRect(x-s*.35,y-s*.25,s*.7,s*.3);g.fillStyle='#8a7e6c';g.fillRect(x-s*.35,y-s*.25,s*.7,s*.06);
    g.fillStyle='#a39682';g.beginPath();g.moveTo(x-s*.18,y-s*.25);g.lineTo(x-s*.14,y-s*.85);g.lineTo(x+s*.14,y-s*.85);g.lineTo(x+s*.18,y-s*.25);g.fill();g.beginPath();g.arc(x,y-s*.97,s*.13,0,7);g.fill();
    g.strokeStyle='#c9bda5';g.lineWidth=s*.05;g.beginPath();g.moveTo(x+s*.2,y-s*.3);g.lineTo(x+s*.2,y-s*1.2);g.stroke();if(v)  {g.fillStyle=v;g.fillRect(x-s*.08,y-s*.7,s*.16,s*.2)}}},
  crystal:{n:'Crystal cluster',f:(g,x,y,s,rnd,v)=>{const c=v||'#7fe0ff';shadowE(g,x,y,s*.5,s*.18);g.shadowColor=c;g.shadowBlur=12;for(let i=0;i<5;i++){const X=x+(i-2)*s*.14,h=s*(.4+rnd()*.5),w=s*.1;
    g.fillStyle=i%2?c:shade(c,.4);g.beginPath();g.moveTo(X-w,y);g.lineTo(X-w*.6,y-h*.8);g.lineTo(X,y-h);g.lineTo(X+w*.6,y-h*.8);g.lineTo(X+w,y);g.fill()}g.shadowBlur=0}},
  bones:{n:'Dragon bones',f:(g,x,y,s,rnd)=>{g.strokeStyle='#e8dcc0';g.lineCap='round';g.lineWidth=s*.07;for(let i=0;i<5;i++){const X=x+(i-2)*s*.22;g.beginPath();g.arc(X,y,s*.3,3.4,6);g.stroke()}
    g.lineWidth=s*.05;g.beginPath();g.moveTo(x-s*.6,y+s*.05);g.lineTo(x+s*.6,y+s*.05);g.stroke();g.fillStyle='#e8dcc0';g.beginPath();g.ellipse(x+s*.7,y,s*.16,s*.1,0,0,7);g.fill()}},
  brazier:{n:'Brazier (animated flame)',f:(g,x,y,s)=>{shadowE(g,x,y,s*.3,s*.12);g.fillStyle='#3a3128';g.fillRect(x-s*.06,y-s*.35,s*.12,s*.35);g.fillStyle='#5d4f42';g.beginPath();g.moveTo(x-s*.25,y-s*.45);g.lineTo(x+s*.25,y-s*.45);g.lineTo(x+s*.15,y-s*.32);g.lineTo(x-s*.15,y-s*.32);g.fill()}},
  banner:{n:'Team banner',f:(g,x,y,s,rnd,v)=>{g.fillStyle='#2e261f';g.fillRect(x-1.5,y-s,3,s);g.fillStyle=v||'#3d8bff';g.beginPath();g.moveTo(x+1.5,y-s);g.lineTo(x+s*.45,y-s);g.lineTo(x+s*.45,y-s*.45);g.lineTo(x+s*.25,y-s*.55);g.lineTo(x+1.5,y-s*.45);g.fill()}},
  boulder:{n:'Boulder (blocks movement)',f:(g,x,y,s,rnd)=>{shadowE(g,x,y,s*1.05,s*.7);const pts=[];for(let a=0;a<6.28;a+=.55)pts.push([x+Math.cos(a)*s*(.82+.18*Math.sin(a*3+x)),y+Math.sin(a)*s*(.82+.18*Math.sin(a*3+x))]);
    const rg=g.createLinearGradient(x-s,y-s,x+s,y+s);rg.addColorStop(0,'#a39682');rg.addColorStop(.5,'#6d6252');rg.addColorStop(1,'#342d25');g.fillStyle=rg;g.beginPath();pts.forEach(([X,Y],i)=>i?g.lineTo(X,Y):g.moveTo(X,Y));g.closePath();g.fill();
    g.strokeStyle='#241e18';g.lineWidth=3;g.stroke();g.fillStyle='rgba(110,150,70,.5)';g.beginPath();g.ellipse(x-s*.2,y-s*.55,s*.45,s*.18,-.3,0,7);g.fill()}}
};

// ---------- zones ----------
const ZONES=[
  {n:'Blue jungle',pattern:'forest',props:'Oak, pine, shrubs, flowers, mushrooms, stumps, logs',col:'#3d7a31'},
  {n:'Red jungle',pattern:'autumn',props:'Autumn oak, autumn pine, shrubs, flowers, logs',col:'#c4712a'},
  {n:'Lanes',pattern:'cobble',props:'Dirt verges, braziers by towers',col:'#8a7a66'},
  {n:'River',pattern:'water',props:'Sand banks, reeds, lily pads',col:'#22607e'},
  {n:'Ancient ruins (map center)',pattern:'plaza',props:'Pillars, broken walls, statues',col:'#a39682'},
  {n:'Drake lair',pattern:'scorched',props:'Dragon bones, ember crystals',col:'#ff7a2a'},
  {n:'Titan arena',pattern:'rune',props:'Pillars, blue crystals',col:'#7fc8ff'},
  {n:'Bases',pattern:'plaza',props:'Braziers, team banners, guardian statues',col:'#ffcf5a'}];
const segD=(x,y,[a,b])=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)));return Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy)};
const LSEG=[];for(const k of LANE_KEYS){const p=LANES[k];for(let i=0;i<p.length-1;i++)LSEG.push([p[i],p[i+1]])}
const laneD=(x,y)=>Math.min(...LSEG.map(s=>segD(x,y,s)));
const riverD=(x,y)=>Math.abs(x-y)/1.414;
// ---------- tree walls (#10): lines of trees beside the lanes, with gaps, that block movement ----------
(function buildWalls(){const cand=[];const ok=(x,y)=>{if(x<40||y<40||x>W-40||y>H-40)return false;if(y<x+60)return false;if(laneD(x,y)<165||riverD(x,y)<175)return false;
    for(const c of CAMPS)if(Math.hypot(c[1]-x,c[2]-y)<(MON[c[0]].boss?200:150))return false;for(const b of BUSHES)if(Math.hypot(b.x-x,b.y-y)<b.r+45)return false;
    for(const[a,b]of CRATE_SPOTS)if(Math.hypot(a-x,b-y)<85)return false;for(const F of FOUNT)if(Math.hypot(F[0]-x,F[1]-y)<500)return false;for(const C of CORE)if(Math.hypot(C[0]-x,C[1]-y)<330)return false;
    for(const r of ROCKS)if(Math.hypot(r.x-x,r.y-y)<r.r+55)return false;for(const c of cand)if(Math.hypot(c.x-x,c.y-y)<40)return false;return Math.hypot(RUNE_AT[0][0]-x,RUNE_AT[0][1]-y)>280};
  for(const k of LANE_KEYS){const p=LANES[k];for(let i=0;i<p.length-1;i++){const[a0,a1]=p[i],[b0,b1]=p[i+1],L=Math.hypot(b0-a0,b1-a1),dx=(b0-a0)/L,dy=(b1-a1)/L;
    for(const sd of[-1,1]){let n=0;for(let d=60;d<L-60;d+=46,n++){if(n%9>5)continue;const x=a0+dx*d-dy*sd*178,y=a1+dy*d+dx*sd*178;if(ok(x,y))cand.push({x,y,r:27,tree:true})}}}}
  for(const c of cand){ROCKS.push(c);ROCKS.push({x:W-c.x,y:H-c.y,r:c.r,tree:true})}})();
const DRAKE=CAMPS.find(c=>c[0]==='drake'),TITAN=CAMPS.find(c=>c[0]==='titan'),CENTER=RUNE_AT[0];
const ANIM=[];   // animated props (flames, crystals) drawn every frame
function decor(){const out=[],rnd=mkRnd(4242),ok=(x,y,clr)=>{if(laneD(x,y)<150+clr)return false;if(riverD(x,y)<150+clr)return false;
    for(const c of CAMPS)if(Math.hypot(c[1]-x,c[2]-y)<(MON[c[0]].boss?150:110)+clr)return false;for(const r of ROCKS)if(Math.hypot(r.x-x,r.y-y)<r.r+30+clr)return false;
    for(const b of BUSHES)if(Math.hypot(b.x-x,b.y-y)<b.r+20+clr)return false;for(const[cx2,cy2]of CRATE_SPOTS)if(Math.hypot(cx2-x,cy2-y)<60+clr)return false;
    for(const F of FOUNT)if(Math.hypot(F[0]-x,F[1]-y)<480)return false;if(Math.hypot(CENTER[0]-x,CENTER[1]-y)<260)return false;return true};
  for(let i=0;i<2600&&out.length<520;i++){const x=40+rnd()*(W-80),y=40+rnd()*(H-80),side=y>x?'blue':'red',v=ENV.theme==='snow'?'snow':side==='red'?'autumn':'';const r=rnd();
    let k=r<.22?'oak':r<.38?'pine':r<.55?'shrub':r<.7?'flowers':r<.78?'mushrooms':r<.86?'stump':r<.93?'log':'pillar';const big=k==='oak'||k==='pine';
    if(!ok(x,y,big?40:0))continue;out.push({k,x,y,s:big?42+rnd()*26:k==='pillar'?30:22+rnd()*14,v})}
  // river banks: reeds and lilies
  for(let i=0;i<120;i++){const t=rnd(),p=t*W,bx=p+Math.sin(t*12)*40,by=p-Math.sin(t*12)*40,side=rnd()<.5?1:-1,off=95+rnd()*30;const x=bx+side*off*.707,y=by-side*off*.707;
    if(laneD(x,y)<150||Math.hypot(DRAKE[1]-x,DRAKE[2]-y)<130||Math.hypot(TITAN[1]-x,TITAN[2]-y)<130)continue;out.push({k:rnd()<.7?'reeds':'lily',x:rnd()<.7?x:bx+(rnd()-.5)*80,y:rnd()<.7?y:by+(rnd()-.5)*80,s:24+rnd()*12})}
  // center ruins
  for(let i=0;i<8;i++){const a=i/8*6.28+.2;out.push({k:i%3===0?'statue':i%3===1?'pillar':'wall',x:CENTER[0]+Math.cos(a)*210,y:CENTER[1]+Math.sin(a)*210,s:i%3===2?34:30})}
  // lairs
  for(let i=0;i<5;i++){const a=i/5*6.28;out.push({k:i%2?'bones':'crystal',x:DRAKE[1]+Math.cos(a)*120,y:DRAKE[2]+Math.sin(a)*120,s:30,v:'#ff8a3a'});out.push({k:'crystal',x:TITAN[1]+Math.cos(a+.6)*125,y:TITAN[2]+Math.sin(a+.6)*125,s:30,v:'#7fc8ff'})}
  // bases: banners, statues, braziers
  for(let t=0;t<2;t++){const[fx,fy]=FOUNT[t];for(let i=0;i<6;i++){const a=i/6*6.28,x=fx+Math.cos(a)*175,y=fy+Math.sin(a)*175;if(x<20||y<20||x>W-20||y>H-20)continue;out.push({k:'brazier',x,y,s:34});ANIM.push({k:'flame',x,y:y-34*.5,s:1})}
    const[cx2,cy2]=CORE[t];out.push({k:'statue',x:cx2+(t?-90:90),y:cy2+(t?90:-90),s:38,v:TC[t]});out.push({k:'banner',x:cx2+(t?60:-60),y:cy2+(t?-60:60),s:46,v:TC[t]})}
  for(const[cx2,cy2]of[[DRAKE[1],DRAKE[2]],[TITAN[1],TITAN[2]]])for(let i=0;i<2;i++)ANIM.push({k:'glow',x:cx2+(i?-70:70),y:cy2,col:cx2===DRAKE[1]?'#ff8a3a':'#7fc8ff'});
  return out.sort((a,b)=>a.y-b.y)}

// ---------- paint the map from the kit ----------
function paintWorld(g){
  g.fillStyle=pat(g,'forest');g.fillRect(0,0,W,H);
  const t=document.createElement('canvas');t.width=g.canvas.width;t.height=g.canvas.height;const tg=t.getContext('2d');tg.setTransform(g.getTransform());tg.fillStyle=pat(tg,'autumn');tg.fillRect(0,0,W,H);
  tg.globalCompositeOperation='destination-in';const m=tg.createLinearGradient(1500-160,1500+160,1500+160,1500-160);m.addColorStop(0,'rgba(0,0,0,0)');m.addColorStop(1,'#000');tg.fillStyle=m;tg.fillRect(0,0,W,H);
  g.save();g.setTransform(1,0,0,1,0,0);g.drawImage(t,0,0);g.restore();
  // meadow strips beside lanes
  const lane=()=>{for(const k of LANE_KEYS){const p=LANES[k];g.moveTo(p[0][0],p[0][1]);for(const q of p.slice(1))g.lineTo(q[0],q[1])}};
  g.lineCap='round';g.lineJoin='round';g.globalAlpha=.85;g.beginPath();lane();g.strokeStyle=pat(g,'grass');g.lineWidth=360;g.stroke();g.globalAlpha=1;
  // river
  const rv=t=>{const p=t*W;return[p+Math.sin(t*12)*40,p-Math.sin(t*12)*40]},riv=()=>{g.beginPath();g.moveTo(-60,-60);for(let s=0;s<=1.02;s+=.02){const[x,y]=rv(s);g.lineTo(x,y)}};
  riv();g.strokeStyle=pat(g,'sand');g.lineWidth=280;g.stroke();g.strokeStyle='rgba(40,30,15,.35)';g.lineWidth=232;g.stroke();g.strokeStyle=pat(g,'water');g.lineWidth=225;g.stroke();g.strokeStyle='rgba(120,200,230,.12)';g.lineWidth=90;g.stroke();
  // lairs and plaza
  const disc=(x,y,r,name,edge)=>{g.fillStyle=pat(g,name);g.beginPath();g.arc(x,y,r,0,7);g.fill();g.strokeStyle=edge;g.lineWidth=6;g.stroke()};
  disc(DRAKE[1],DRAKE[2],155,'scorched','rgba(255,120,40,.35)');disc(TITAN[1],TITAN[2],155,'rune','rgba(150,220,255,.35)');disc(CENTER[0],CENTER[1],185,'plaza','rgba(30,22,15,.6)');
  // lanes: dirt verge + cobble road
  g.beginPath();lane();g.strokeStyle='#1d1710';g.lineWidth=262;g.stroke();g.strokeStyle=pat(g,'dirt');g.lineWidth=246;g.stroke();g.strokeStyle='rgba(20,14,8,.5)';g.lineWidth=200;g.stroke();g.strokeStyle=pat(g,'cobble');g.lineWidth=192;g.stroke();
  g.strokeStyle='rgba(255,235,200,.06)';g.lineWidth=90;g.stroke();
  // bases
  for(let tm=0;tm<2;tm++){const[x,y]=FOUNT[tm],r=g.createRadialGradient(x,y,10,x,y,420);r.addColorStop(0,TC[tm]+'66');r.addColorStop(1,TC[tm]+'00');g.fillStyle=r;g.beginPath();g.arc(x,y,420,0,7);g.fill();
    disc(x,y,160,'plaza','rgba(20,14,8,.7)');g.strokeStyle=TC[tm]+'88';g.lineWidth=4;g.beginPath();g.arc(x,y,120,0,7);g.stroke()}
  for(const[k,x,y]of CAMPS){if(MON[k].boss)continue;g.globalAlpha=.8;disc(x,y,62,'dirt','rgba(255,220,150,.12)');g.globalAlpha=1}
  // bushes (hideable)
  const rnd=mkRnd(77);for(const b of BUSHES){shadowE(g,b.x,b.y,b.r*1.05,b.r*.6);for(let i=0;i<22;i++){const a=rnd()*6.28,rr=b.r*.7*Math.sqrt(rnd()),x=b.x+Math.cos(a)*rr,y=b.y+Math.sin(a)*rr*.85,s=b.r*(.25+rnd()*.2);
    const lg=g.createRadialGradient(x-s*.3,y-s*.4,1,x,y,s);lg.addColorStop(0,'#6fae4a');lg.addColorStop(.6,'#3d7a31');lg.addColorStop(1,'#1f4a1c');g.fillStyle=lg;g.beginPath();g.arc(x,y,s,0,7);g.fill()}}
  // props
  const pr=mkRnd(99);ANIM.length=0;for(const d of decor())PROPS[d.k].f(g,d.x,d.y,d.s,pr,d.v);
  for(const r of[...ROCKS].sort((a,b)=>a.y-b.y))if(r.tree){const v=ENV.theme==='snow'?'snow':r.y>r.x?'':'autumn';(pr()<.5?PROPS.pine:PROPS.oak).f(g,r.x,r.y+r.r*.4,r.r*1.75,pr,v)}else PROPS.boulder.f(g,r.x,r.y,r.r,pr)}
function flame(ctx,x,y,T){const f=1+Math.sin(T*12+x)*.15;ctx.fillStyle='rgba(255,150,40,.25)';ctx.beginPath();ctx.arc(x,y-4,18,0,7);ctx.fill();ctx.fillStyle='#ff9d3a';ctx.beginPath();ctx.moveTo(x-6,y);ctx.quadraticCurveTo(x,y-18*f,x+6,y);ctx.fill();ctx.fillStyle='#fff2a8';ctx.beginPath();ctx.moveTo(x-3,y);ctx.quadraticCurveTo(x,y-9*f,x+3,y);ctx.fill()}
function drawAnimProps(ctx,T,x0,y0,x1,y1){for(const a of ANIM){if(a.x<x0||a.x>x1||a.y<y0||a.y>y1)continue;
  if(a.k==='flame')flame(ctx,a.x,a.y,T);
  else if(false){const f=1;ctx.fillStyle='rgba(255,150,40,.25)';ctx.beginPath();ctx.arc(a.x,a.y-4,18,0,7);ctx.fill();ctx.fillStyle='#ff9d3a';ctx.beginPath();ctx.moveTo(a.x-6,a.y);ctx.quadraticCurveTo(a.x,a.y-18*f,a.x+6,a.y);ctx.fill();
    ctx.fillStyle='#fff2a8';ctx.beginPath();ctx.moveTo(a.x-3,a.y);ctx.quadraticCurveTo(a.x,a.y-9*f,a.x+3,a.y);ctx.fill()}
  else{const p=.5+Math.sin(T*2+a.x)*.5,g=ctx.createRadialGradient(a.x,a.y,0,a.x,a.y,60);g.addColorStop(0,a.col+'55');g.addColorStop(1,a.col+'00');ctx.globalAlpha=.5+p*.5;ctx.fillStyle=g;ctx.beginPath();ctx.arc(a.x,a.y,60,0,7);ctx.fill();ctx.globalAlpha=1}}}
