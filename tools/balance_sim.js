(BAL)=>{for(const k in HEROES)HEROES[k].bal=BAL[k]||null;const K=Object.keys(HEROES),W={};for(const k of K)W[k]=0;
  const mkLv=(k,t)=>{const h=mkHero(k,t,true,'top');for(let l=1;l<8;l++){h.lv++;h.sp++;}calc(h);aiLearn(h);for(const id of BUILDS[h.H.role].slice(0,3)){const o=Object.create(IT[id]);o.tier=2;o.spent=0;h.items.push(o)}calc(h);h.hp=h.maxHp;h.sh=h.st.sh;h.gold=0;h.build=[];return h};
  for(let i=0;i<K.length;i++)for(let j=i+1;j<K.length;j++)for(let rep=0;rep<2;rep++){setupWorld('rush',K[0],'jungle');G.camps.forEach(c=>{c.alive=false;c.timer=1e9});G.units=[];
    const a=mkLv(K[i],0),c=mkLv(K[j],1);a.x=1500;a.y=1200+(rep?60:0);c.x=1650;c.y=1200;G.me=mkHero(K[0],0,true,'top');G.me.dead=true;G.me.respawn=1e9;G.me.x=-9999;G.units.push(a,c);G.mode='sim';
    for(let s=0;s<900&&!a.dead&&!c.dead;s++){a.retreat=false;c.retreat=false;update(.05)}
    const sa=a.dead?0:a.hp/a.maxHp,sc=c.dead?0:c.hp/c.maxHp;if(sa>sc)W[K[i]]++;else if(sc>sa)W[K[j]]++;else{W[K[i]]+=.5;W[K[j]]+=.5}}
  return W}
