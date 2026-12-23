// ===== Ascent Arena — environment kit =====
// 1) PATTERNS: seamless 256px ground tiles drawn from code and cached once. To use real art, set ENV.images[name] = an Image of a seamless tile.
// 2) PROPS: decoration drawers (trees, ruins, reeds...). Each takes (ctx, x, y, size, rnd, variant).
// 3) ZONES: which patterns and props each part of the map uses. The map is painted once onto the ground canvas;
//    only water glints, bush tips and units animate after that.
const ENV={images:{},tiles:{}};
const TILE=256;
function mkRnd(seed){let s=seed||1;return()=>(s=(s*16807)%2147483647)/2147483647}
function tile(fn,seed){const c=document.createElement('canvas');c.width=c.height=TILE;const g=c.getContext('2d'),rnd=mkRnd(seed);
  const wrap=(x,y,r,draw)=>{for(const ox of[-TILE,0,TILE])for(const oy of[-TILE,0,TILE])if(x+ox>-r&&x+ox<TILE+r&&y+oy>-r&&y+oy<TILE+r)draw(x+ox,y+oy)};fn(g,rnd,wrap);return c}
const blades=(g,rnd,wrap,n,cols,len)=>{g.lineCap='round';for(let i=0;i<n;i++){const x=rnd()*TILE,y=rnd()*TILE,l=len*(.5+rnd()),c=cols[i%cols.length],lean=(rnd()-.5)*5;wrap(x,y,12,(X,Y)=>{g.strokeStyle=c;g.lineWidth=1.5;g.beginPath();g.moveTo(X,Y);g.lineTo(X+lean,Y-l);g.stroke()})}};
const blots=(g,rnd,wrap,n,cols,r0,r1)=>{for(let i=0;i<n;i++){const x=rnd()*TILE,y=rnd()*TILE,r=r0+rnd()*(r1-r0),c=cols[i%cols.length];wrap(x,y,r,(X,Y)=>{const gr=g.createRadialGradient(X,Y,0,X,Y,r);gr.addColorStop(0,c);gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(X-r,Y-r,r*2,r*2)})}};
// Irregular worn flagstones, painted pixel by pixel from a seamless stone pattern (each pixel finds its nearest stone
// centre on a wrapped, jittered grid): bevelled edges lit from the north-west, dark mossy joints, mottled and grainy faces.
// Runs once when the map is painted. Falls back to the simple grid of stones if image data is not available.
function stoneTile(g,rnd,o){const N=o.n,cs=TILE/N,P=[],T2=TILE*TILE;
  let im=null;try{im=g.createImageData(TILE,TILE)}catch(e){}const D=im&&im.data;if(!(D instanceof Uint8ClampedArray)||D.length!==T2*4)return false;
  for(let j=0;j<N;j++)for(let i=0;i<N;i++)P.push({x:(i+.5+(j%2?.5:0)+(rnd()-.5)*.62)*cs,y:(j+.5+(rnd()-.5)*.55)*cs,v:rnd(),t:rnd(),m:rnd()});
  // nearest and second-nearest stone centre for every pixel: each centre (and its wrapped copies) marks the pixels around it
  const d1=new Float32Array(T2).fill(1e9),d2=new Float32Array(T2).fill(1e9),own=new Int16Array(T2),R=Math.ceil(cs*1.5);
  for(let n=0;n<P.length;n++){const p=P[n];for(const ox of[-TILE,0,TILE])for(const oy of[-TILE,0,TILE]){const px=p.x+ox,py=p.y+oy;
    const x0=Math.max(0,Math.floor(px-R)),x1=Math.min(TILE-1,Math.ceil(px+R)),y0=Math.max(0,Math.floor(py-R)),y1=Math.min(TILE-1,Math.ceil(py+R));if(x0>x1||y0>y1)continue;
    for(let y=y0;y<=y1;y++){const dy=y-py,dy2=dy*dy;let k=y*TILE+x0;for(let x=x0;x<=x1;x++,k++){const dx=x-px,d=dx*dx+dy2;if(d<d1[k]){d2[k]=d1[k];d1[k]=d;own[k]=n}else if(d<d2[k])d2[k]=d}}}}
  // seamless value noise at two scales, for mottled faces and patchy moss
  const noiseMap=f=>{const G=new Float32Array(f*f),M=new Float32Array(T2);for(let i=0;i<f*f;i++)G[i]=rnd();
    for(let y=0;y<TILE;y++){const v=y/TILE*f,j=v|0,b=v-j,B=b*b*(3-2*b),j1=(j+1)%f;for(let x=0;x<TILE;x++){const u=x/TILE*f,i=u|0,a=u-i,A=a*a*(3-2*a),i1=(i+1)%f;
      M[y*TILE+x]=(G[j*f+i]*(1-A)+G[j*f+i1]*A)*(1-B)+(G[j1*f+i]*(1-A)+G[j1*f+i1]*A)*B}}return M};
  const N1=noiseMap(8),N2=noiseMap(32);
  const[br,bg,bb]=o.base,[jr,jg,jb]=o.joint,[mr,mg,mb]=o.moss,gap=o.gap,bev=o.bev,mossy=o.mossy;
  for(let k=0;k<T2;k++){const x=k%TILE,y=(k/TILE)|0,s1=Math.sqrt(d1[k]),e=(Math.sqrt(d2[k])-s1)*.5,n1=N1[k],n2=N2[k],q=k*4;let r,gg,b;
    if(e<gap){const mo=Math.min(1,(1-e/gap)*(.4+n1*.9)*mossy),dk=.55+n2*.25,m1=1-mo;r=jr*dk*m1+mr*mo;gg=jg*dk*m1+mg*mo;b=jb*dk*m1+mb*mo}
    else{const p=P[own[k]];let px=p.x,py=p.y;if(x-px>TILE/2)px+=TILE;else if(px-x>TILE/2)px-=TILE;if(y-py>TILE/2)py+=TILE;else if(py-y>TILE/2)py-=TILE;
      const tint=.78+p.v*.4+(n1-.5)*.28+(n2-.5)*.18+(rnd()-.5)*.12,warm=(p.t-.5)*18,ed=Math.max(0,1-(e-gap)/bev),dx=x-px,dy=y-py,dl=Math.sqrt(dx*dx+dy*dy)||1,lit=-(dx*.7+dy*.72)/dl;
      let L=tint*(1+lit*ed*.42)-ed*ed*.12;if(e>gap+bev&&n2>.82)L+=.08;r=br*L+warm;gg=bg*L+warm*.6;b=bb*L;
      if(p.m<mossy*.5){const ms=Math.max(0,n1-.55)*1.6*ed;if(ms>0){r=r*(1-ms)+mr*ms;gg=gg*(1-ms)+mg*ms;b=b*(1-ms)+mb*ms}}}
    D[q]=r;D[q+1]=gg;D[q+2]=b;D[q+3]=255}
  g.putImageData(im,0,0);
  // a few hairline cracks
  g.lineCap='round';for(let i=0;i<o.cracks;i++){const p=P[(rnd()*P.length)|0];let x=p.x+(rnd()-.5)*cs*.4,y=p.y+(rnd()-.5)*cs*.4;const pts=[[x,y]];
    for(let s=0;s<3;s++){x+=(rnd()-.5)*cs*.35;y+=(rnd()-.5)*cs*.35;pts.push([x,y])}
    for(const[c,w,o2]of[['rgba(20,14,10,.45)',.9,0],['rgba(255,240,220,.12)',.6,.8]]){g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(pts[0][0]+o2,pts[0][1]+o2);for(const q of pts.slice(1))g.lineTo(q[0]+o2,q[1]+o2);g.stroke()}}
  return true}
const PATTERNS={
  grass:{n:'Meadow grass',use:'Open ground, lane verges',f:(g,rnd,wrap)=>{g.fillStyle='#21461f';g.fillRect(0,0,TILE,TILE);
    blots(g,rnd,wrap,16,['rgba(78,140,52,.42)','rgba(16,36,12,.42)','rgba(150,180,60,.2)'],32,80);
    blots(g,rnd,wrap,7,['rgba(6,16,8,.4)'],46,96);
    blades(g,rnd,wrap,780,['rgba(168,214,86,.62)','rgba(36,72,26,.7)','rgba(96,154,58,.55)','rgba(198,220,110,.38)'],8);
    g.lineCap='round';for(let i=0;i<22;i++){const x=rnd()*TILE,y=rnd()*TILE,h=7+rnd()*8;wrap(x,y,14,(X,Y)=>{g.strokeStyle='rgba(176,214,96,.75)';g.lineWidth=1.25;g.beginPath();for(let k=-2;k<=2;k++){g.moveTo(X+k*2.1,Y);g.quadraticCurveTo(X+k*3-1,Y-h*.55,X+k*1.2,Y-h)}g.stroke()})}
    for(let i=0;i<20;i++){const x=rnd()*TILE,y=rnd()*TILE,c=['#f4e7a2','#fff','#e7a6d4','#9ec8ff','#f2c14e'][i%5];wrap(x,y,6,(X,Y)=>{g.fillStyle='#2d6828';g.fillRect(X-.4,Y,1.1,4.5);g.fillStyle=c;g.beginPath();g.arc(X,Y,1.7,0,7);g.fill()})}}},
  forest:{n:'Forest floor',use:'Blue-side jungle',f:(g,rnd,wrap)=>{g.fillStyle='#17301b';g.fillRect(0,0,TILE,TILE);
    blots(g,rnd,wrap,14,['rgba(36,78,46,.48)','rgba(6,14,10,.52)','rgba(60,100,140,.16)'],26,74);
    for(let i=0;i<100;i++){const x=rnd()*TILE,y=rnd()*TILE,a=rnd()*3,stone=i%5===0,c=stone?'#4e6878':['#3c5a30','#6a5430','#243828'][i%3];wrap(x,y,7,(X,Y)=>{g.fillStyle=c;g.beginPath();g.ellipse(X,Y,stone?3.4:4.4,stone?2.2:1.7,a,0,7);g.fill();if(stone){g.fillStyle='rgba(190,220,235,.35)';g.fillRect(X-2,Y-1.4,2.2,1)}})}
    blades(g,rnd,wrap,380,['rgba(86,146,72,.5)','rgba(18,44,22,.68)','rgba(150,190,100,.26)'],7);
    for(let i=0;i<9;i++){const x=rnd()*TILE,y=rnd()*TILE,r=7+rnd()*9;wrap(x,y,r,(X,Y)=>{g.fillStyle='rgba(46,112,58,.4)';g.beginPath();g.ellipse(X,Y,r,r*.5,rnd(),0,7);g.fill()})}}},
  autumn:{n:'Autumn grass',use:'Red-side jungle',f:(g,rnd,wrap)=>{g.fillStyle='#3c3218';g.fillRect(0,0,TILE,TILE);
    blots(g,rnd,wrap,14,['rgba(160,96,32,.34)','rgba(36,16,10,.45)','rgba(90,18,16,.22)'],28,74);
    blades(g,rnd,wrap,500,['rgba(206,164,72,.55)','rgba(92,58,22,.68)','rgba(168,72,36,.48)'],8);
    for(let i=0;i<76;i++){const x=rnd()*TILE,y=rnd()*TILE,a=rnd()*3,c=['#e0893a','#c44a28','#f0c25a','#2a1612'][i%4];wrap(x,y,6,(X,Y)=>{g.fillStyle=c;g.beginPath();g.ellipse(X,Y,4.2,2,a,0,7);g.fill()})}
    for(let i=0;i<7;i++){const x=rnd()*TILE,y=rnd()*TILE;wrap(x,y,12,(X,Y)=>{g.fillStyle=i%2?'#241210':'#6a2820';g.beginPath();g.ellipse(X,Y,6.5,3.4,rnd(),0,7);g.fill();g.fillStyle='rgba(255,170,110,.28)';g.fillRect(X-3,Y-1.6,3,1.2)})}}},
  dirt:{n:'Packed dirt',use:'Lane edges, jungle trails, camps',f:(g,rnd,wrap)=>{g.fillStyle='#4a3828';g.fillRect(0,0,TILE,TILE);blots(g,rnd,wrap,14,['rgba(130,100,62,.38)','rgba(26,16,10,.42)'],22,56);
    for(let i=0;i<160;i++){const x=rnd()*TILE,y=rnd()*TILE,r=.7+rnd()*2.2;wrap(x,y,r,(X,Y)=>{g.fillStyle=rnd()<.55?'#7c6448':'#322418';g.beginPath();g.arc(X,Y,r,0,7);g.fill()})}
    g.strokeStyle='rgba(28,18,10,.42)';g.lineWidth=1.3;g.lineCap='round';for(let i=0;i<8;i++){let x=rnd()*TILE,y=rnd()*TILE;g.beginPath();g.moveTo(x,y);for(let k=0;k<4;k++){x+=(rnd()-.5)*26;y+=(rnd()-.5)*26;g.lineTo(x,y)}g.stroke()}
    g.strokeStyle='rgba(36,24,14,.28)';g.lineWidth=2.4;for(let y=18;y<TILE;y+=64){g.beginPath();for(let x=0;x<=TILE;x+=10)g.lineTo(x,y+Math.sin(x*.04+y)*2.5);g.stroke()}}},
  cobble:{n:'Flagstone',use:'Lanes',f:(g,rnd)=>{if(stoneTile(g,rnd,{n:4,gap:2.4,bev:10,cracks:7,mossy:.55,base:[128,118,104],joint:[44,36,28],moss:[58,84,40]}))return;g.fillStyle='#221c16';g.fillRect(0,0,TILE,TILE);const rh=64,cw=64;
    for(let r=0;r<TILE/rh;r++){const off=r%2?cw/2:0;for(let c=-1;c<=TILE/cw;c++){const x=c*cw+off,y=r*rh,v=72+rnd()*62|0,w=cw-16,h=rh-16,rad=6;
      for(const ox of[0,TILE,-TILE]){g.fillStyle=`rgb(${v-30},${v-38},${v-46})`;g.beginPath();g.roundRect(x+ox+2,y+3,w,h,rad);g.fill();
        const gr=g.createLinearGradient(x+ox,y,x+ox+w,y+h);gr.addColorStop(0,`rgb(${v+40},${v+30},${v+14})`);gr.addColorStop(.42,`rgb(${v+6},${v-2},${v-14})`);gr.addColorStop(1,`rgb(${v-24},${v-32},${v-42})`);g.fillStyle=gr;
        g.beginPath();g.roundRect(x+ox,y,w-1,h-3,rad);g.fill();
        if(((r+c)&1)===0){g.strokeStyle='rgba(255,236,210,.2)';g.lineWidth=1.2;g.beginPath();g.moveTo(x+ox+rad,y+2);g.lineTo(x+ox+w*.7,y+2);g.stroke()}
        if(((r*3+c+ox)&3)===0){g.strokeStyle='rgba(28,20,14,.5)';g.lineWidth=1;g.beginPath();g.moveTo(x+ox+8,y+10);g.lineTo(x+ox+w*.62,y+h*.72);g.stroke()}}}}
    g.fillStyle='rgba(64,112,52,.62)';for(let i=0;i<28;i++){const x=rnd()*TILE,y=(rnd()*4|0)*rh;g.beginPath();g.ellipse(x,y+1.5,2+rnd()*3.2,1.3,rnd()*.4,0,7);g.fill()}
    g.fillStyle='rgba(40,28,16,.16)';for(let i=0;i<36;i++)g.fillRect(rnd()*TILE,rnd()*TILE,2.2,1.3)}},
  sand:{n:'Mossy riverbank',use:'River banks',f:(g,rnd,wrap)=>{g.fillStyle='#3a4630';g.fillRect(0,0,TILE,TILE);
    blots(g,rnd,wrap,10,['rgba(86,108,58,.42)','rgba(24,20,14,.42)'],30,68);
    for(let i=0;i<14;i++){const x=rnd()*TILE,y=rnd()*TILE,w=16+rnd()*16,h=8+rnd()*7;wrap(x,y,w,(X,Y)=>{const gr=g.createLinearGradient(X-w*.4,Y-h*.3,X+w*.4,Y+h*.3);gr.addColorStop(0,'#9a9182');gr.addColorStop(1,'#3a342c');g.fillStyle=gr;g.beginPath();g.ellipse(X,Y,w*.45,h*.4,rnd()*.5,0,7);g.fill();g.fillStyle='rgba(190,230,214,.22)';g.beginPath();g.ellipse(X-w*.12,Y-h*.1,w*.16,h*.08,0,0,7);g.fill()})}
    for(let i=0;i<16;i++){const x=rnd()*TILE,y=rnd()*TILE;wrap(x,y,8,(X,Y)=>{g.fillStyle='rgba(52,118,56,.55)';g.beginPath();g.ellipse(X,Y,5+rnd()*4,2.4,rnd(),0,7);g.fill()})}
    g.strokeStyle='rgba(16,26,20,.4)';g.lineWidth=2;for(let y=12;y<TILE;y+=36){g.beginPath();for(let x=0;x<=TILE;x+=8)g.lineTo(x,y+Math.sin(x/38)*3.5);g.stroke()}}},
  water:{n:'River water',use:'River',f:(g,rnd,wrap)=>{const gr=g.createLinearGradient(0,0,TILE,TILE);gr.addColorStop(0,'#0c3c46');gr.addColorStop(.32,'#146672');gr.addColorStop(.68,'#1e8c98');gr.addColorStop(1,'#0e4652');g.fillStyle=gr;g.fillRect(0,0,TILE,TILE);
    blots(g,rnd,wrap,7,['rgba(4,20,32,.5)','rgba(90,210,196,.22)'],40,86);
    for(let i=0;i<6;i++){const x=rnd()*TILE,y=rnd()*TILE,r=18+rnd()*18;wrap(x,y,r,(X,Y)=>{const sg=g.createRadialGradient(X,Y,0,X,Y,r);sg.addColorStop(0,'rgba(126,176,132,.3)');sg.addColorStop(1,'rgba(126,176,132,0)');g.fillStyle=sg;g.beginPath();g.arc(X,Y,r,0,7);g.fill()})}
    g.strokeStyle='rgba(214,255,246,.22)';g.lineWidth=1.5;g.lineCap='round';
    for(let i=0;i<16;i++){const x=rnd()*TILE,y=rnd()*TILE,l=14+rnd()*18;wrap(x,y,l,(X,Y)=>{g.beginPath();g.moveTo(X-l,Y);g.quadraticCurveTo(X,Y-4,X+l,Y+1);g.stroke()})}
    g.fillStyle='rgba(232,255,250,.16)';for(let i=0;i<10;i++){wrap(rnd()*TILE,rnd()*TILE,10,(X,Y)=>{g.beginPath();g.ellipse(X,Y,8,2.2,rnd()*2,0,7);g.fill()})}}},
  plaza:{n:'Sanctuary flagstone',use:'Bases, fountains, fords, ruins',f:(g,rnd)=>{if(stoneTile(g,rnd,{n:3,gap:2.2,bev:12,cracks:5,mossy:.35,base:[150,140,124],joint:[48,40,32],moss:[66,96,48]})){g.strokeStyle='rgba(170,205,255,.1)';g.lineWidth=1.4;g.beginPath();g.arc(128,128,36,0,7);g.stroke();return}g.fillStyle='#28221c';g.fillRect(0,0,TILE,TILE);const s=64;
    for(let y=0;y<TILE;y+=s)for(let x=0;x<TILE;x+=s){const v=114+rnd()*26|0;
      g.fillStyle=`rgb(${v-26},${v-32},${v-40})`;g.beginPath();g.roundRect(x+3,y+4,s-6,s-6,4);g.fill();
      const gr=g.createLinearGradient(x,y,x+s,y+s);gr.addColorStop(0,`rgb(${v+30},${v+20},${v+6})`);gr.addColorStop(1,`rgb(${v-10},${v-18},${v-28})`);g.fillStyle=gr;g.beginPath();g.roundRect(x+2,y+2,s-8,s-8,4);g.fill();
      g.strokeStyle='rgba(255,232,200,.15)';g.lineWidth=1;g.beginPath();g.moveTo(x+8,y+4);g.lineTo(x+s-12,y+4);g.stroke();
      if(((x+y)/s|0)%2===0){g.strokeStyle='rgba(28,20,14,.5)';g.beginPath();g.moveTo(x+10,y+14);g.lineTo(x+s*.65,y+s-12);g.stroke()}
      if(rnd()<.4){g.fillStyle='rgba(74,124,58,.5)';g.beginPath();g.ellipse(x+12+rnd()*(s-24),y+12+rnd()*(s-24),4+rnd()*3,2.2,rnd(),0,7);g.fill()}}
    g.strokeStyle='rgba(170,205,255,.1)';g.lineWidth=1.4;g.beginPath();g.arc(128,128,36,0,7);g.stroke()}},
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
const PSCALE={snowcobble:.3,snow:.7,snowblue:.7,frozen:.6,ice:.9,cobble:.3,plaza:.36,grass:.7,forest:.7,autumn:.7,dirt:.6,sand:.6,water:.9,scorched:.7,rune:.7};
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
  pillar:{n:'Ruined pillar',f:(g,x,y,s,rnd)=>{shadowE(g,x,y,s*.42,s*.18);const h=s*(.7+rnd()*.55);
    g.fillStyle='#5e5548';g.beginPath();g.ellipse(x,y,s*.34,s*.13,0,0,7);g.fill();
    const sg=g.createLinearGradient(x-s*.24,y-h,x+s*.24,y);sg.addColorStop(0,'#d2c6b0');sg.addColorStop(.4,'#8f8472');sg.addColorStop(1,'#4a4338');g.fillStyle=sg;g.fillRect(x-s*.2,y-h,s*.4,h);
    g.fillStyle='rgba(255,255,255,.16)';g.fillRect(x-s*.2,y-h,s*.1,h);
    g.strokeStyle='rgba(30,22,16,.55)';g.lineWidth=1;g.beginPath();g.moveTo(x+s*.04,y-h+4);g.lineTo(x-s*.02,y-h*.4);g.lineTo(x+s*.1,y-h*.15);g.stroke();
    g.fillStyle='#cbbda6';g.beginPath();g.moveTo(x-s*.2,y-h);g.lineTo(x-s*.04,y-h-s*.12);g.lineTo(x+s*.08,y-h+s*.02);g.lineTo(x+s*.2,y-h-s*.05);g.lineTo(x+s*.2,y-h);g.fill();
    g.fillStyle='rgba(72,130,58,.7)';g.beginPath();g.ellipse(x-s*.08,y-h*.72,s*.12,s*.05,-.4,0,7);g.fill();g.beginPath();g.ellipse(x+s*.06,y-h+s*.08,s*.1,s*.04,.2,0,7);g.fill()}},
  wall:{n:'Broken wall',f:(g,x,y,s,rnd)=>{shadowE(g,x,y,s*.85,s*.16);for(let r=0;r<3;r++)for(let c=0;c<5-r;c++){if(rnd()<.18)continue;const X=x-s*.75+c*s*.3+r*s*.15,Y=y-r*s*.18,v=118+rnd()*28|0;
    g.fillStyle=`rgb(${v-18},${v-26},${v-34})`;g.fillRect(X+1,Y-s*.13,s*.28,s*.15);
    const gr=g.createLinearGradient(X,Y-s*.16,X,Y);gr.addColorStop(0,`rgb(${v+24},${v+14},${v})`);gr.addColorStop(1,`rgb(${v-8},${v-16},${v-24})`);g.fillStyle=gr;g.fillRect(X,Y-s*.16,s*.26,s*.13);
    g.strokeStyle='#2e261e';g.lineWidth=1;g.strokeRect(X,Y-s*.16,s*.26,s*.13);if(rnd()<.3){g.fillStyle='rgba(70,120,55,.55)';g.fillRect(X+2,Y-s*.16,s*.1,s*.04)}}}},
  statue:{n:'Guardian statue',f:(g,x,y,s,rnd,v)=>{shadowE(g,x,y,s*.5,s*.2);g.fillStyle='#6d6252';g.fillRect(x-s*.35,y-s*.25,s*.7,s*.3);g.fillStyle='#8a7e6c';g.fillRect(x-s*.35,y-s*.25,s*.7,s*.06);
    g.fillStyle='#a39682';g.beginPath();g.moveTo(x-s*.18,y-s*.25);g.lineTo(x-s*.14,y-s*.85);g.lineTo(x+s*.14,y-s*.85);g.lineTo(x+s*.18,y-s*.25);g.fill();g.beginPath();g.arc(x,y-s*.97,s*.13,0,7);g.fill();
    g.strokeStyle='#c9bda5';g.lineWidth=s*.05;g.beginPath();g.moveTo(x+s*.2,y-s*.3);g.lineTo(x+s*.2,y-s*1.2);g.stroke();if(v)  {g.fillStyle=v;g.fillRect(x-s*.08,y-s*.7,s*.16,s*.2)}}},
  crystal:{n:'Crystal cluster',f:(g,x,y,s,rnd,v)=>{const c=v||'#7fe0ff';shadowE(g,x,y,s*.5,s*.18);g.shadowColor=c;g.shadowBlur=12;for(let i=0;i<5;i++){const X=x+(i-2)*s*.14,h=s*(.4+rnd()*.5),w=s*.1;
    g.fillStyle=i%2?c:shade(c,.4);g.beginPath();g.moveTo(X-w,y);g.lineTo(X-w*.6,y-h*.8);g.lineTo(X,y-h);g.lineTo(X+w*.6,y-h*.8);g.lineTo(X+w,y);g.fill()}g.shadowBlur=0}},
  bones:{n:'Dragon bones',f:(g,x,y,s,rnd)=>{g.strokeStyle='#e8dcc0';g.lineCap='round';g.lineWidth=s*.07;for(let i=0;i<5;i++){const X=x+(i-2)*s*.22;g.beginPath();g.arc(X,y,s*.3,3.4,6);g.stroke()}
    g.lineWidth=s*.05;g.beginPath();g.moveTo(x-s*.6,y+s*.05);g.lineTo(x+s*.6,y+s*.05);g.stroke();g.fillStyle='#e8dcc0';g.beginPath();g.ellipse(x+s*.7,y,s*.16,s*.1,0,0,7);g.fill()}},
  brazier:{n:'Brazier (animated flame)',f:(g,x,y,s)=>{shadowE(g,x,y,s*.3,s*.12);g.fillStyle='#3a3128';g.fillRect(x-s*.06,y-s*.35,s*.12,s*.35);g.fillStyle='#5d4f42';g.beginPath();g.moveTo(x-s*.25,y-s*.45);g.lineTo(x+s*.25,y-s*.45);g.lineTo(x+s*.15,y-s*.32);g.lineTo(x-s*.15,y-s*.32);g.fill()}},
  banner:{n:'Team banner',f:(g,x,y,s,rnd,v)=>{g.fillStyle='#2e261f';g.fillRect(x-1.5,y-s,3,s);g.fillStyle=v||'#3d8bff';g.beginPath();g.moveTo(x+1.5,y-s);g.lineTo(x+s*.45,y-s);g.lineTo(x+s*.45,y-s*.45);g.lineTo(x+s*.25,y-s*.55);g.lineTo(x+1.5,y-s*.45);g.fill()}},
  boulder:{n:'Boulder (blocks movement)',f:(g,x,y,s)=>{g.fillStyle='rgba(0,0,0,.4)';g.beginPath();g.ellipse(x+s*.12,y+s*.62,s*1.02,s*.38,0,0,7);g.fill();
    const pts=[];for(let a=0;a<6.28;a+=.62)pts.push([x+Math.cos(a)*s*(.8+.14*Math.sin(a*3+x)),y+Math.sin(a)*s*(.58+.12*Math.sin(a*2+x))-s*.12]);
    const rg=g.createLinearGradient(x-s,y-s*.8,x+s*.5,y+s*.6);rg.addColorStop(0,'#e4dccb');rg.addColorStop(.32,'#8e8474');rg.addColorStop(1,'#2a241e');g.fillStyle=rg;
    g.beginPath();pts.forEach(([X,Y],i)=>i?g.lineTo(X,Y):g.moveTo(X,Y));g.closePath();g.fill();
    g.strokeStyle='rgba(20,14,10,.7)';g.lineWidth=Math.max(1.4,s*.055);g.beginPath();g.moveTo(x-s*.22,y-s*.42);g.lineTo(x-s*.02,y-s*.02);g.lineTo(x+s*.2,y+s*.22);g.stroke();
    g.strokeStyle='rgba(255,248,236,.22)';g.lineWidth=Math.max(1,s*.035);g.beginPath();g.moveTo(x-s*.38,y-s*.34);g.quadraticCurveTo(x-s*.08,y-s*.5,x+s*.16,y-s*.36);g.stroke();
    g.fillStyle='rgba(64,124,58,.78)';g.beginPath();g.ellipse(x-s*.16,y-s*.42,s*.4,s*.14,-.32,0,7);g.fill();
    g.fillStyle='rgba(170,210,96,.4)';g.beginPath();g.ellipse(x-s*.26,y-s*.48,s*.14,s*.05,-.3,0,7);g.fill();
    g.strokeStyle='#1a1612';g.lineWidth=2;g.beginPath();pts.forEach(([X,Y],i)=>i?g.lineTo(X,Y):g.moveTo(X,Y));g.closePath();g.stroke()}}
};

// ---------- zones ----------
const ZONES=[
  {n:'Blue jungle',pattern:'forest',props:'Oak, pine, shrubs, flowers, mushrooms, stumps, logs',col:'#3d7a31'},
  {n:'Red jungle',pattern:'autumn',props:'Autumn oak, autumn pine, shrubs, flowers, logs',col:'#c4712a'},
  {n:'Lanes',pattern:'cobble',props:'Beveled curbs, moss inlays, worn center',col:'#8a7a66'},
  {n:'River',pattern:'water',props:'Mossy banks, stone fords, reeds, lily pads',col:'#1c8490'},
  {n:'Ancient ruins (map center)',pattern:'plaza',props:'Pillars, broken walls, statues',col:'#a39682'},
  {n:'Drake lair',pattern:'scorched',props:'Dragon bones, ember crystals',col:'#ff7a2a'},
  {n:'Titan arena',pattern:'rune',props:'Pillars, blue crystals',col:'#7fc8ff'},
  {n:'Bases',pattern:'plaza',props:'Stepped plinths, arcane floor runes, braziers',col:'#ffcf5a'}];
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

// Lane and river centerlines. Widths below are paint only — laneD / riverD gameplay distances stay as they are.
function traceLane(g){g.beginPath();for(const k of LANE_KEYS){const p=LANES[k];g.moveTo(p[0][0],p[0][1]);for(const q of p.slice(1))g.lineTo(q[0],q[1])}}
function traceRiver(g){g.beginPath();g.moveTo(-60,-60);for(let s=0;s<=1.02;s+=.02){const p=s*W;g.lineTo(p+Math.sin(s*12)*40,p-Math.sin(s*12)*40)}}
function paintTrails(g){const pairs=[[[560,1020],[690,1310]],[[690,1310],[1000,1680]],[[1000,2000],[1310,1700]],[[1310,1700],[1690,2100]],[[1690,2310],[1980,2440]]];
  g.lineCap='round';g.lineJoin='round';
  for(const[a,b] of pairs){const segs=[[a,b],[[W-a[0],H-a[1]],[W-b[0],H-b[1]]]];
    for(const[p,q] of segs){if((p[0]-p[1])*(q[0]-q[1])<0)continue;g.beginPath();g.moveTo(p[0],p[1]);g.lineTo(q[0],q[1]);g.strokeStyle=pat(g,'dirt');g.lineWidth=42;g.stroke();g.strokeStyle='rgba(28,20,12,.32)';g.lineWidth=14;g.stroke()}}}
// Lane crossings. The animated river is drawn every frame on top of the baked map, so the
// stone is painted again after that water. FORDS is the same list, used to keep streaks off the deck.
const FORDS=[];
function onBridge(x,y){for(const f of FORDS){const dx=x-f.x,dy=y-f.y,c=Math.cos(f.ang),s=Math.sin(f.ang),lx=dx*c+dy*s,ly=-dx*s+dy*c;if(lx>-130&&lx<140&&ly>-100&&ly<90)return true}return false}
function paintFords(g,live){const seen=[];FORDS.length=0;
  const slabs=[[-112,-70,74,62],[-34,-78,80,66],[48,-68,72,60],[-96,0,78,64],[-14,6,82,60],[66,-2,68,62]];
  for(const k of LANE_KEYS){const p=LANES[k];for(let i=0;i<p.length-1;i++){const a=p[i],b=p[i+1];let best=null,bd=1e9;
    for(let s=0;s<=1;s+=.02){const x=a[0]+(b[0]-a[0])*s,y=a[1]+(b[1]-a[1])*s,d=riverD(x,y);if(d<bd){bd=d;best=[x,y]}}
    if(!best||bd>80)continue;const[x,y]=best;if(x<420||y<420||x>W-420||y>H-420)continue;if(seen.some(([sx,sy])=>Math.hypot(sx-x,sy-y)<180))continue;seen.push([x,y]);
    const dx=b[0]-a[0],dy=b[1]-a[1],ang=Math.atan2(dy,dx);FORDS.push({x,y,ang});
    g.save();g.translate(x,y);g.rotate(ang);
    if(!live){g.fillStyle='rgba(6,14,16,.5)';g.beginPath();g.ellipse(0,2,128,86,0,0,7);g.fill()}
    slabs.forEach(([sx,sy,w,h],n)=>{g.fillStyle='#2a2620';g.beginPath();g.roundRect(sx+2,sy+3,w,h,7);g.fill();
      const gr=g.createLinearGradient(sx,sy,sx+w,sy+h);const v=118+(n%3)*16;gr.addColorStop(0,`rgb(${v+36},${v+26},${v+10})`);gr.addColorStop(1,`rgb(${v-28},${v-36},${v-44})`);
      g.fillStyle=gr;g.beginPath();g.roundRect(sx,sy,w,h,7);g.fill();
      g.strokeStyle='rgba(255,244,224,.22)';g.lineWidth=1.4;g.beginPath();g.moveTo(sx+8,sy+3);g.lineTo(sx+w-10,sy+3);g.stroke();
      if(n%2===0){g.fillStyle='rgba(58,110,52,.55)';g.beginPath();g.ellipse(sx+w*.3,sy+5,7,2.4,-.2,0,7);g.fill()}});
    g.restore()}}}
function sanctuary(g,x,y,col){const glow=g.createRadialGradient(x,y,16,x,y,420);glow.addColorStop(0,col+'66');glow.addColorStop(.4,col+'22');glow.addColorStop(1,col+'00');
  g.fillStyle=glow;g.beginPath();g.arc(x,y,420,0,7);g.fill();
  g.fillStyle='rgba(10,8,6,.5)';g.beginPath();g.arc(x,y,172,0,7);g.fill();
  g.fillStyle=pat(g,'plaza');g.beginPath();g.arc(x,y,158,0,7);g.fill();
  g.strokeStyle='rgba(214,200,174,.5)';g.lineWidth=9;g.beginPath();g.arc(x,y,150,0,7);g.stroke();
  g.strokeStyle='rgba(36,28,20,.85)';g.lineWidth=6;g.beginPath();g.arc(x,y,126,0,7);g.stroke();
  g.strokeStyle='rgba(190,176,152,.42)';g.lineWidth=5;g.beginPath();g.arc(x,y,110,0,7);g.stroke();
  const dg=g.createRadialGradient(x-18,y-14,4,x,y,74);dg.addColorStop(0,'#d4c8b0');dg.addColorStop(1,'#5a5044');g.fillStyle=dg;g.beginPath();g.arc(x,y,70,0,7);g.fill();
  g.save();g.translate(x,y);g.strokeStyle=col;g.globalAlpha=.85;g.lineWidth=2.2;
  g.beginPath();g.arc(0,0,46,0,7);g.stroke();g.beginPath();g.arc(0,0,28,0,7);g.stroke();
  g.beginPath();for(let i=0;i<6;i++){const a=i/6*6.283-1.57;g.lineTo(Math.cos(a)*44,Math.sin(a)*44);g.lineTo(Math.cos(a+.52)*20,Math.sin(a+.52)*20)}g.closePath();g.stroke();
  g.fillStyle=col;for(let i=0;i<8;i++){const a=i/8*6.283;g.beginPath();g.arc(Math.cos(a)*46,Math.sin(a)*46,3,0,7);g.fill()}
  g.restore();g.globalAlpha=1;g.strokeStyle=col+'99';g.lineWidth=3;g.beginPath();g.arc(x,y,94,0,7);g.stroke()}
// ---------- paint the map from the kit (once, onto the ground canvas) ----------
function paintWorld(g){
  g.fillStyle=pat(g,'forest');g.fillRect(0,0,W,H);
  const t=document.createElement('canvas');t.width=g.canvas.width;t.height=g.canvas.height;const tg=t.getContext('2d');tg.setTransform(g.getTransform());tg.fillStyle=pat(tg,'autumn');tg.fillRect(0,0,W,H);
  tg.globalCompositeOperation='destination-in';const m=tg.createLinearGradient(1500-160,1500+160,1500+160,1500-160);m.addColorStop(0,'rgba(0,0,0,0)');m.addColorStop(1,'#000');tg.fillStyle=m;tg.fillRect(0,0,W,H);
  g.save();g.setTransform(1,0,0,1,0,0);g.drawImage(t,0,0);g.restore();
  // cool sapphire near the blue base, warm crimson near the red base
  for(const[x,y,rgb] of [[FOUNT[0][0],FOUNT[0][1],'48,96,168'],[FOUNT[1][0],FOUNT[1][1],'168,48,36']]){const rg=g.createRadialGradient(x,y,60,x,y,820);rg.addColorStop(0,`rgba(${rgb},.2)`);rg.addColorStop(1,`rgba(${rgb},0)`);g.fillStyle=rg;g.beginPath();g.arc(x,y,820,0,7);g.fill()}
  g.lineCap='round';g.lineJoin='round';g.globalAlpha=.9;g.beginPath();traceLane(g);g.strokeStyle=pat(g,'grass');g.lineWidth=360;g.stroke();g.globalAlpha=1;
  paintTrails(g);
  // recessed mossy banks, then deep-to-shallow water. Width stays inside the old river band.
  traceRiver(g);g.strokeStyle='rgba(8,14,12,.55)';g.lineWidth=300;g.stroke();g.strokeStyle=pat(g,'sand');g.lineWidth=276;g.stroke();g.strokeStyle='rgba(16,26,24,.45)';g.lineWidth=236;g.stroke();g.strokeStyle=pat(g,'water');g.lineWidth=224;g.stroke();g.strokeStyle='rgba(150,220,210,.14)';g.lineWidth=86;g.stroke();g.strokeStyle='rgba(4,18,26,.2)';g.lineWidth=34;g.stroke();
  const disc=(x,y,r,name,edge)=>{g.fillStyle=pat(g,name);g.beginPath();g.arc(x,y,r,0,7);g.fill();g.strokeStyle=edge;g.lineWidth=6;g.stroke()};
  disc(DRAKE[1],DRAKE[2],155,'scorched','rgba(255,120,40,.35)');disc(TITAN[1],TITAN[2],155,'rune','rgba(150,220,255,.35)');disc(CENTER[0],CENTER[1],185,'plaza','rgba(30,22,15,.6)');
  // lanes: soil recess, dirt verge, beveled curb, moss inlay, flagstone, worn center
  g.beginPath();traceLane(g);g.strokeStyle='#14110e';g.lineWidth=268;g.stroke();g.strokeStyle=pat(g,'dirt');g.lineWidth=248;g.stroke();g.strokeStyle='rgba(198,186,164,.78)';g.lineWidth=214;g.stroke();g.strokeStyle='rgba(58,96,48,.5)';g.lineWidth=204;g.stroke();g.strokeStyle=pat(g,'cobble');g.lineWidth=196;g.stroke();
  g.save();g.globalAlpha=.34;g.strokeStyle=pat(g,'dirt');g.lineWidth=46;g.stroke();g.restore();g.strokeStyle='rgba(255,236,210,.07)';g.lineWidth=16;g.stroke();
  paintFords(g);
  for(let tm=0;tm<2;tm++)sanctuary(g,FOUNT[tm][0],FOUNT[tm][1],TC[tm]);
  for(const[k,x,y] of CAMPS){if(MON[k].boss)continue;g.globalAlpha=.85;disc(x,y,62,'dirt','rgba(255,220,150,.14)');g.globalAlpha=1}
  const rnd=mkRnd(77);for(const b of BUSHES){g.fillStyle='rgba(0,0,0,.34)';g.beginPath();g.ellipse(b.x+b.r*.06,b.y+b.r*.4,b.r*1.02,b.r*.46,0,0,7);g.fill();
    g.fillStyle='#123016';g.beginPath();g.ellipse(b.x,b.y+b.r*.04,b.r*.9,b.r*.56,0,0,7);g.fill();
    for(let i=0;i<26;i++){const a=rnd()*6.28,rr=b.r*.74*Math.sqrt(rnd()),x=b.x+Math.cos(a)*rr,y=b.y+Math.sin(a)*rr*.76,s=b.r*(.2+rnd()*.22),lit=y<b.y-b.r*.05;
      const lg=g.createRadialGradient(x-s*.35,y-s*.4,1,x,y,s);lg.addColorStop(0,lit?'#d8ee8c':'#7eb852');lg.addColorStop(.5,lit?'#4c8c36':'#275c2c');lg.addColorStop(1,'#143214');g.fillStyle=lg;g.beginPath();g.ellipse(x,y,s*(lit?1.05:.9),s*.82,a*.15,0,7);g.fill();
      if(lit&&rnd()<.55){g.fillStyle='rgba(255,224,150,.42)';g.beginPath();g.ellipse(x-s*.15,y-s*.32,s*.26,s*.12,-.4,0,7);g.fill()}}
    for(let i=0;i<5;i++){const a=rnd()*6.28;g.fillStyle=['#f4e7a2','#fff','#e7a6d4'][i%3];g.beginPath();g.arc(b.x+Math.cos(a)*b.r*.62,b.y+Math.sin(a)*b.r*.36,1.6,0,7);g.fill()}
    g.lineCap='round';for(let i=0;i<10;i++){const a=-2.6+rnd()*1.8,x=b.x+Math.cos(a)*b.r*.55,y=b.y-b.r*.15+Math.sin(a)*b.r*.2,h=b.r*(.28+rnd()*.22);
      g.strokeStyle=i%2?'#c6e07a':'#3e7a32';g.lineWidth=1.6;g.beginPath();g.moveTo(x,y+4);g.quadraticCurveTo(x+(rnd()-.5)*6,y-h*.5,x+(rnd()-.5)*4,y-h);g.stroke()}}
  const pr=mkRnd(99);ANIM.length=0;for(const d of decor())PROPS[d.k].f(g,d.x,d.y,d.s,pr,d.v);
  for(const r of[...ROCKS].sort((a,b)=>a.y-b.y))if(r.tree){const v=ENV.theme==='snow'?'snow':r.y>r.x?'':'autumn';(pr()<.5?PROPS.pine:PROPS.oak).f(g,r.x,r.y+r.r*.4,r.r*1.75,pr,v)}else PROPS.boulder.f(g,r.x,r.y,r.r,pr)}
function flame(ctx,x,y,T){const f=1+Math.sin(T*12+x)*.15;ctx.fillStyle='rgba(255,150,40,.25)';ctx.beginPath();ctx.arc(x,y-4,18,0,7);ctx.fill();ctx.fillStyle='#ff9d3a';ctx.beginPath();ctx.moveTo(x-6,y);ctx.quadraticCurveTo(x,y-18*f,x+6,y);ctx.fill();ctx.fillStyle='#fff2a8';ctx.beginPath();ctx.moveTo(x-3,y);ctx.quadraticCurveTo(x,y-9*f,x+3,y);ctx.fill()}
function drawAnimProps(ctx,T,x0,y0,x1,y1){for(const a of ANIM){if(a.x<x0||a.x>x1||a.y<y0||a.y>y1)continue;
  if(a.k==='flame')flame(ctx,a.x,a.y,T);
  else if(false){const f=1;ctx.fillStyle='rgba(255,150,40,.25)';ctx.beginPath();ctx.arc(a.x,a.y-4,18,0,7);ctx.fill();ctx.fillStyle='#ff9d3a';ctx.beginPath();ctx.moveTo(a.x-6,a.y);ctx.quadraticCurveTo(a.x,a.y-18*f,a.x+6,a.y);ctx.fill();
    ctx.fillStyle='#fff2a8';ctx.beginPath();ctx.moveTo(a.x-3,a.y);ctx.quadraticCurveTo(a.x,a.y-9*f,a.x+3,a.y);ctx.fill()}
  else{const p=.5+Math.sin(T*2+a.x)*.5,g=ctx.createRadialGradient(a.x,a.y,0,a.x,a.y,60);g.addColorStop(0,a.col+'55');g.addColorStop(1,a.col+'00');ctx.globalAlpha=.5+p*.5;ctx.fillStyle=g;ctx.beginPath();ctx.arc(a.x,a.y,60,0,7);ctx.fill();ctx.globalAlpha=1}}}
