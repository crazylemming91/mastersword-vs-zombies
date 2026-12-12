/* Zombie-Häuser, Zombie-Spucker und Schilde.
   Zombie-Häuser stehen fest auf jeder Map (immer an denselben Stellen) und bringen Zombie-Spucker hervor. Man kann sie mit
   Schwert und Pfeilen zerstören, beim Map-Reset stehen sie wieder. Spucker halten Abstand und spucken grüne Klumpen.
   Schilde gibt es im Shop unter „Schilde“. Wer blockt (rechte Maustaste, Taste C oder Knopf „Schild“), wehrt Schläge und
   Spucke von vorn ab. Regeln stehen in MODS.md. Für Tests und andere Mods: G.shared.shield */
MVZ.mod('shield',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const GW=G.WX,GH=G.WZ,hex=G.hex;

  /* ================= Werte ================= */
  const TIERS=[                                              // stam: Ausdauer pro geblocktem Treffer
    {name:'Holzschild',price:500,stam:20,f:hex('#a9783f'),r:hex('#5e3d20'),css:'#a9783f',rim:'#5e3d20'},
    {name:'Eisenschild',price:5000,stam:14,f:hex('#c9d0d6'),r:hex('#6b7782'),css:'#c9d0d6',rim:'#6b7782'},
    {name:'Goldschild',price:50000,stam:9,f:hex('#f4c430'),r:hex('#a06c0a'),css:'#f4c430',rim:'#a06c0a'},
    {name:'Diamantschild',price:500000,stam:5,f:hex('#6fe6ee'),r:hex('#1f8f9a'),css:'#6fe6ee',rim:'#1f8f9a'}];
  const BLOCK={cos:Math.cos(75*Math.PI/180),slow:.5,noAtk:.15,big:1.5,bigPart:.5,raise:8,kick:.25};
  const HOUSE={count:[2,2,3],hp:[1500,6000,12000],sizes:[4,3],top:4.2,reach:3.8,reward:25,stone:.5,
    seed:[18,29,2],lager:22,spawner:8,tree:4.5,portal:12,arrive:16,mid:8,apart:26,gap:.4,clear:.75,local:8};
  const SPIT={hp:[80,320,600],dmg:[15,45,90],melee:[8,20,40],xp:[25,90,180],coins:[10,200,350],walk:3,
    every:20,first:[3,8],per:2,cap:44,near:7,far:11,leash:25,cd:2.5,wind:.5,speed:14,range:16,r:.7,puddle:2.6};
  const ACH={houses:5,blocks:50};
  const DEF={own:-1,blocks:0,houses:0,tipHouse:false,tipSpit:false};
  const WORLD_Z=['N','E','M'];                              // der „Zombie der Welt“ für die Belohnung, falls er sich nicht aus den Spawnern ergibt
  const SLEEVES=['#5aa7e8','#e8588a','#f08a80','#f2796b'];  // Ärmelfarben der Skins wie im Kern
  const wv=(a,w)=>a[Math.min(a.length-1,Math.max(0,w|0))];

  /* ================= Zustand ================= */
  let own=-1,rmb=false,tb=false,hold=false,up=0,kick=0;
  let houses=[];
  const spits=[],puddles=[];
  const api={rng:Math.random,TIERS,BLOCK,HOUSE,SPIT};
  /* G.data legt bei jedem Aufruf ein neues Objekt an: immer frisch holen, nie merken */
  function data(){const d=G.data('shield',DEF);if(!(d.blocks>=0))d.blocks=0;if(!(d.houses>=0))d.houses=0;if(!TIERS[d.own])d.own=-1;return d;}
  const peek=()=>(G.S.mods&&G.S.mods.shield)||DEF;
  const vol=(x,z)=>G.clamp(1.1-Math.hypot(x-P.x,z-P.z)/30,.12,1);
  /* Farbe, die auch nachts und bei rotem Licht leuchtet */
  function lit(c,k){const L=MOD.light,q=k===undefined?1:k;return[c[0]*q/Math.max(.3,L[0]),c[1]*q/Math.max(.3,L[1]),c[2]*q/Math.max(.3,L[2])];}

  /* ================= Zombie-Spucker: Aussehen ================= */
  const TYPE=G.ZT.P={k:'P',name:'Zombie-Spucker',hp:SPIT.hp[0],dmg:SPIT.melee[0],roll:2,coins:SPIT.coins[0],xp:SPIT.xp[0],speed:SPIT.walk};
  function tune(w){TYPE.hp=wv(SPIT.hp,w);TYPE.dmg=wv(SPIT.melee,w);TYPE.xp=wv(SPIT.xp,w);TYPE.coins=wv(SPIT.coins,w);}
  G.ZCOLS.P={leg:[.2,.36,.1],arm:[.5,.88,.12],body:[.36,.7,.08],head:[.62,.96,.16]};
  const C={dark:[.05,.07,.04],eye:[.98,1,.72],cheek:[.8,1,.36],lip:[.24,.46,.08],drool:[.62,1,.3],wart:[.3,.56,.08],belly:[.72,.98,.3],
    spit:[.5,.95,.15],spit2:[.72,1,.35],pud:[.36,.74,.12],pud2:[.5,.88,.2]};
  G.ZFACES.P=(mesh,b,s,al)=>{
    const bx=(x0,y0,z0,x1,y1,z1,c)=>mesh.box(b,x0*s,y0*s,z0*s,x1*s,y1*s,z1*s,c,al);
    /* Glubschaugen, eins größer */
    bx(-.21,1.79,.26,-.05,1.95,.276,C.eye);bx(.07,1.82,.26,.19,1.93,.276,C.eye);
    bx(-.15,1.84,.264,-.09,1.9,.284,C.dark);bx(.11,1.85,.264,.15,1.9,.284,C.dark);
    /* gespitzter Mund mit Sabberfaden */
    bx(-.1,1.56,.26,.1,1.74,.32,C.lip);bx(-.055,1.6,.32,.055,1.7,.328,C.dark);
    bx(.03,1.44,.3,.06,1.58,.322,C.drool);
    /* aufgeblähte Backen, Kehlsack, Warzen, heller Bauch */
    bx(-.37,1.52,-.06,-.26,1.8,.3,C.cheek);bx(.26,1.52,-.06,.37,1.8,.3,C.cheek);
    bx(-.17,1.37,.08,.17,1.5,.25,C.cheek);
    bx(-.2,1.96,.1,-.12,2.03,.18,C.wart);bx(.08,1.98,-.14,.17,2.04,-.05,C.wart);
    bx(-.2,.85,.16,.2,1.3,.19,C.belly);
  };

  /* ================= Zombie-Häuser: Platz suchen ================= */
  const LAGER={x0:0,z0:52,x1:28,z1:80},DIRS=[[0,1],[1,0],[0,-1],[-1,0]];
  function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
  /* alle festen Hindernisse der Welt. Die Spawner legt der Kern erst nach HOOK.solids an, deshalb kommen sie aus der Welt-Liste. */
  function obstacles(){
    const out=[];
    for(const s of G.solids){if(s.dead||s.zOnly||s.sp||s.zh||s.top<1)continue;out.push(s);}
    for(const t of G.W.spawners){const x=t[0]*G.TILE+2,z=t[1]*G.TILE+2,r=t[3]==='big'?1.3:.8;out.push({x0:x-r,z0:z-r,x1:x+r,z1:z+r});}
    return out;
  }
  /* Raster aus 1-Block-Feldern: 1 heißt zu (Wasser oder näher als HOUSE.clear an einem Hindernis). So bleibt neben jedem Haus
     ein Durchgang, durch den auch die großen Gegner passen. */
  function mark(g,s,v){
    const c=HOUSE.clear,x0=Math.max(0,Math.floor(s.x0-c-.5)),x1=Math.min(GW-1,Math.ceil(s.x1+c-.5)),z0=Math.max(0,Math.floor(s.z0-c-.5)),z1=Math.min(GH-1,Math.ceil(s.z1+c-.5));
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){const cx=x+.5,cz=z+.5,i=z*GW+x;if(!g[i]&&cx>s.x0-c&&cx<s.x1+c&&cz>s.z0-c&&cz<s.z1+c)g[i]=v;}
  }
  function grid(obs){
    const g=new Uint8Array(GW*GH);
    for(let z=0;z<GH;z++)for(let x=0;x<GW;x++)if(G.tileAt(x+.5,z+.5)==='W')g[z*GW+x]=1;
    for(const s of obs)mark(g,s,1);
    return g;
  }
  /* Flutfüllung vom Lagertor aus */
  function flood(g){
    const seen=new Uint8Array(GW*GH),q=new Int32Array(GW*GH),gz=Math.floor((G.GATE.z0+G.GATE.z1)/2);let h=0,t=0,st=-1;
    for(let r=0;r<10&&st<0;r++)for(let dz=-r;dz<=r&&st<0;dz++){const x=G.GATE.x+2+r,z=gz+dz;if(x<GW&&z>=0&&z<GH&&!g[z*GW+x])st=z*GW+x;}
    if(st<0)return seen;
    seen[st]=1;q[t++]=st;
    while(h<t){const i=q[h++],x=i%GW,z=(i-x)/GW;
      if(x>0&&!seen[i-1]&&!g[i-1]){seen[i-1]=1;q[t++]=i-1;}
      if(x<GW-1&&!seen[i+1]&&!g[i+1]){seen[i+1]=1;q[t++]=i+1;}
      if(z>0&&!seen[i-GW]&&!g[i-GW]){seen[i-GW]=1;q[t++]=i-GW;}
      if(z<GH-1&&!seen[i+GW]&&!g[i+GW]){seen[i+GW]=1;q[t++]=i+GW;}}
    return seen;
  }
  function fits(x0,z0,s,obs,placed,lvl){
    const x1=x0+s,z1=z0+s,cx=x0+s/2,cz=z0+s/2,Wd=G.W,T=G.TILE;
    if(x0<3||z0<3||x1>GW-3||z1>GH-3)return false;
    for(let z=z0;z<z1;z++)for(let x=x0;x<x1;x++)if(G.tileAt(x+.5,z+.5)!=='G')return false;
    if(Math.hypot(Math.max(0,x0-(G.LX||LAGER.x1)),Math.max(0,LAGER.z0-z1))<HOUSE.lager)return false;   // Lager-Ostrand: G.LX (großes Lager)
    for(const t of Wd.spawners)if(Math.hypot(t[0]*T+2-cx,t[1]*T+2-cz)<HOUSE.spawner-lvl+(t[3]==='big'?1:0))return false;
    for(const t of Wd.trees)if(Math.hypot(t[0]-cx,t[1]-cz)<HOUSE.tree)return false;
    for(const p of Wd.portals)if(Math.hypot(p.x-cx,p.z-cz)<HOUSE.portal)return false;
    if(Math.hypot(Wd.spawn.x-cx,Wd.spawn.z-cz)<HOUSE.arrive)return false;
    if(Math.hypot(GW/2-cx,GH/2-cz)<HOUSE.mid)return false;
    for(const h of placed)if(Math.hypot(h.x-cx,h.z-cz)<HOUSE.apart)return false;
    const q=HOUSE.gap;
    for(const o of obs)if(x0-q<o.x1&&x1+q>o.x0&&z0-q<o.z1&&z1+q>o.z0)return false;
    return true;
  }
  /* Die Tür zeigt dorthin, wo Platz ist, am liebsten zum Lager hin (von dort kommt der Spieler) */
  function doorDir(x0,z0,s,g,seen){
    const cx=x0+s/2,cz=z0+s/2,gx=G.GATE.x-cx,gz=(G.GATE.z0+G.GATE.z1)/2-cz;
    const order=[0,1,2,3].sort((a,b)=>(DIRS[b][0]*gx+DIRS[b][1]*gz)-(DIRS[a][0]*gx+DIRS[a][1]*gz));
    let best=-1,bn=2;
    for(const k of order){const d=DIRS[k];let n=0;
      for(let r=2;r<=7;r++){const x=Math.floor(cx+d[0]*(s/2+r-.5)),z=Math.floor(cz+d[1]*(s/2+r-.5));
        if(x<0||z<0||x>=GW||z>=GH||g[z*GW+x]||!seen[z*GW+x]||G.inLager(x+.5,z+.5))break;n++;}
      if(n>=5)return k;
      if(n>bn){bn=n;best=k;}}
    return best;
  }
  function mk(i,world,x0,z0,s,k){
    const d=DIRS[k],x=x0+s/2,z=z0+s/2,mx=wv(HOUSE.hp,world);
    return{i,x0,z0,x1:x0+s,z1:z0+s,x,z,s,dir:d,rot:Math.atan2(d[0],d[1]),door:{x:x+d[0]*(s/2+.75),z:z+d[1]*(s/2+.75)},
      hp:mx,max:mx,dead:false,t:G.rnd(SPIT.first[0],SPIT.first[1]),flash:0,smoke:0,solid:null,win:null};
  }
  /* Auch in der Nähe darf nichts abgeschnitten werden: Was im Umkreis vorher zusammenhing, hängt danach noch zusammen.
     Sonst müssten große Gegner einen weiten Umweg laufen. */
  function splits(g,g2,x0,z0,s){
    const r=HOUSE.local,ax=Math.max(0,x0-r),az=Math.max(0,z0-r),bx=Math.min(GW-1,x0+s+r-1),bz=Math.min(GH-1,z0+s+r-1),w=bx-ax+1,hh=bz-az+1;
    const label=gr=>{const L=new Int16Array(w*hh),st=[];let n=0;
      for(let z=0;z<hh;z++)for(let x=0;x<w;x++){if(L[z*w+x]||gr[(z+az)*GW+x+ax])continue;n++;L[z*w+x]=n;st.push(z*w+x);
        while(st.length){const i=st.pop(),cx=i%w,cz=(i-cx)/w;
          if(cx>0&&!L[i-1]&&!gr[(cz+az)*GW+cx-1+ax]){L[i-1]=n;st.push(i-1);}
          if(cx<w-1&&!L[i+1]&&!gr[(cz+az)*GW+cx+1+ax]){L[i+1]=n;st.push(i+1);}
          if(cz>0&&!L[i-w]&&!gr[(cz-1+az)*GW+cx+ax]){L[i-w]=n;st.push(i-w);}
          if(cz<hh-1&&!L[i+w]&&!gr[(cz+1+az)*GW+cx+ax]){L[i+w]=n;st.push(i+w);}}}
      return L;};
    const A=label(g),B=label(g2),to={};
    for(let i=0;i<A.length;i++){if(!B[i])continue;const a=A[i];if(to[a]===undefined)to[a]=B[i];else if(to[a]!==B[i])return true;}
    return false;
  }
  /* Fester Zufalls-Samen pro Welt: Die Häuser stehen immer an denselben Stellen. Ein Haus darf keinen Weg versperren:
     Alles, was vorher vom Lagertor aus erreichbar war, muss es danach auch noch sein. Findet sich kein Platz, wird erst der
     Abstand zu den Spawnern kleiner (lvl), dann das Haus (3 statt 4 Blöcke). */
  function place(world,seed){
    const n=wv(HOUSE.count,world),obs=obstacles(),out=[];
    let g=grid(obs),seen=flood(g);
    for(const s of HOUSE.sizes)for(let lvl=0;lvl<3&&out.length<n;lvl++){
      const R=rng((seed===undefined?wv(HOUSE.seed,world):seed)*7919+world*977+lvl*31+s);
      for(let i=0;i<2500&&out.length<n;i++){
        const x0=3+Math.floor(R()*(GW-6-s)),z0=3+Math.floor(R()*(GH-6-s));
        if(!fits(x0,z0,s,obs,out,lvl))continue;
        const g2=g.slice();mark(g2,{x0,z0,x1:x0+s,z1:z0+s},2);
        const s2=flood(g2);let ok=true;
        for(let j=0;j<g2.length;j++)if(seen[j]&&!g2[j]&&!s2[j]){ok=false;break;}
        if(!ok||splits(g,g2,x0,z0,s))continue;
        const k=doorDir(x0,z0,s,g2,s2);if(k<0)continue;
        g=g2;seen=s2;out.push(mk(out.length,world,x0,z0,s,k));}}
    return out;
  }
  HOOK.solids.push((add,world)=>{
    houses=place(world);
    for(const h of houses){
      h.solid=add(h.x0,h.z0,h.x1,h.z1,HOUSE.top,{opaque:true,zh:true});
      if(!h.solid)h.solid=G.solids.find(s=>s.zh&&s.x0===h.x0&&s.z0===h.z0)||{};
    }
  });

  /* ================= Zombie-Häuser: Aussehen ================= */
  const WOOD=[[.2,.14,.1],[.26,.18,.12],[.16,.115,.085],[.23,.17,.13]],BEAM=[.12,.085,.06],INSIDE=[.03,.04,.03];
  const ROOF=[[.17,.2,.16],[.21,.25,.18],[.15,.18,.15]],MOSS=[.26,.46,.14],MOSS2=[.2,.38,.12],GLOW=[.72,1.5,.42],HALO=[.4,1,.3];
  const TILT=M.mul(M.rz(.05),M.rx(-.04));                 // die ganze Hütte steht schief
  function stone(m,B,h,i,j,x0,y0,z0,x1,y1,z1){
    const v=.6+.24*G.hash(h.x0*3+i*7,h.z0*5+j*11),moss=G.hash(h.x0+i*13,h.z0+j*17)<.6;
    m.box(B,x0,y0,z0,x1,y1,z1,moss?[v*.7,v*1.04,v*.56]:[v*.92,v*.95,v*.9],1,G.T_STEIN);
  }
  /* Fenster: [Mitte quer, Mitte hoch, halbe Breite, halbe Höhe] in der Wand mit Nummer k (0 Tür-Seite, 1 rechts, 2 hinten, 3 links) */
  function windows(h){const q=h.s/2,dw=h.s>=4?.6:.5,fx=(dw+.3+q-.4)/2;
    return[[0,fx,1.62,(q-.4-dw-.3)/2,.34],[1,-.1,1.7,.4,.32],[3,.2,1.58,.38,.34]];}
  function wallM(B,q,k){return M.mul(B,M.mul(M.ry(k*Math.PI/2),M.tr(0,0,q)));}   // Raum der Wand k: x quer, z nach außen
  function drawHouse(m,h){
    const s=h.s,q=s/2,B0=M.mul(M.tr(h.x,0,h.z),M.ry(h.rot)),B=M.mul(B0,TILT);
    const hs=(a,b)=>G.hash(h.x0*7+a*3,h.z0*13+b*5),dw=s>=4?.6:.5;
    /* Sockel aus moosigem Stein, vor der Tür eine flache Stufe */
    for(let i=0;i<s;i++)for(let j=0;j<s;j++){
      if(i>0&&i<s-1&&j>0&&j<s-1)continue;
      const x0=-q+i,z0=-q+j,low=j===s-1&&x0<dw&&x0+1>-dw;
      stone(m,B0,h,i,j,x0,-.3,z0,x0+1,low?.14:.46+.12*hs(i,j),z0+1);}
    /* dunkles Inneres, damit Türloch und Ritzen schwarz sind */
    m.box(B,-q+.24,.05,-q+.24,q-.24,3,q-.24,INSIDE);
    /* Wände aus dunklen Brettern, vorn bleibt das Türloch frei */
    const n=Math.round(s*2),pw=(s-.16)/n;
    for(let k=0;k<4;k++){const Wm=wallM(B,q,k);
      for(let i=0;i<n;i++){const a=-q+.08+i*pw,b=a+pw-.025,top=3+.2*hs(i+k*9,k),c=WOOD[Math.floor(hs(i,k+4)*4)%4];
        if(k===0&&b>-dw&&a<dw){m.box(Wm,a,2.3,-.22,b,top,-.06,c);continue;}
        m.box(Wm,a,.1,-.22,b,top,-.06,c);}}
    /* Moos kriecht die Wände hoch, hinten sind zwei Bretter quer vernagelt */
    for(let k=0;k<4;k++){const Wm=wallM(B,q,k);
      for(let i=0;i<3;i++){const a=-q+.3+hs(i+k*5,20)*(s-1.1),hh=.5+.9*hs(i,k+21);if(k===0&&a<dw+.2&&a+.5>-dw-.2)continue;
        m.box(Wm,a,.3,-.06,a+.34+.3*hs(k,i+22),.5+hh,-.035,i%2?MOSS:MOSS2);}}
    {const Wm=wallM(B,q,2);
      m.box(M.mul(Wm,M.mul(M.tr(-.1,1.75,0),M.rz(.42))),-1.15,-.1,-.06,1.15,.1,-.01,WOOD[1]);
      m.box(M.mul(Wm,M.mul(M.tr(.15,1.55,0),M.rz(-.5))),-1.05,-.09,-.06,1.05,.09,.0,WOOD[3]);}
    /* Eckbalken */
    for(const ex of[-q,q-.17])for(const ez of[-q,q-.17])m.box(B,ex,0,ez,ex+.17,3.2,ez+.17,BEAM);
    /* Türrahmen: zwei Pfosten und ein schiefer Sturz */
    const F=wallM(B,q,0);
    m.box(F,-dw-.14,.12,-.2,-dw,2.34,.03,BEAM);m.box(F,dw,.12,-.2,dw+.14,2.3,.03,BEAM);
    m.box(M.mul(F,M.mul(M.tr(0,2.36,0),M.rz(.07))),-dw-.3,-.09,-.2,dw+.3,.1,.06,BEAM);
    m.box(M.mul(F,M.mul(M.tr(-dw+.1,1.5,0),M.rz(-.5))),-.06,-.5,-.07,.06,.55,.0,WOOD[1]);      // loses Brett quer über der Ecke
    /* Fensterrahmen und Kreuz (die leuchtende Scheibe kommt in HOOK.render dazu) */
    for(const w of windows(h)){const Wm=wallM(B,q,w[0]);
      m.box(Wm,w[1]-w[3]-.09,w[2]-w[4]-.09,-.07,w[1]+w[3]+.09,w[2]+w[4]+.09,-.03,BEAM);
      m.box(Wm,w[1]-.035,w[2]-w[4],-.03,w[1]+.035,w[2]+w[4],.012,BEAM);m.box(Wm,w[1]-w[3],w[2]-.035,-.03,w[1]+w[3],w[2]+.035,.012,BEAM);}
    /* schiefes Dach in drei Lagen, Moos hängt über den Rand */
    const R=M.mul(B0,M.mul(M.rz(-.06),M.rx(.045)));
    m.box(R,-q-.42,3.02,-q-.42,q+.42,3.3,q+.42,ROOF[0]);
    m.box(R,-q+.3,3.3,-q+.25,q-.45,3.62,q-.5,ROOF[1]);
    m.box(R,-q+1,3.62,-q+.9,q-1.3,3.9,q-1.2,ROOF[2]);
    const mo=[[-q-.46,q-.2,1.3,.1],[q-1.2,q+.36,.9,.12],[q+.36,-q+.4,.1,1.2],[-q-.46,-.6,.1,1.5],[-.4,-q-.46,1.5,.1],[q-.9,-q-.46,.8,.1]];
    mo.forEach((e,i)=>{m.box(R,e[0],2.82+.1*(i%3),e[1],e[0]+e[2],3.34,e[1]+e[3],i%2?MOSS:MOSS2);});
    m.box(R,-q+.2,3.3,q-1.5,-q+1.3,3.36,q-.3,MOSS);m.box(R,.2,3.62,-.9,q-.6,3.66,-.1,MOSS2);
    /* schiefer Schornstein */
    const Ch=M.mul(B0,M.mul(M.tr(-q+.95,3.2,-q+1),M.mul(M.rz(.12),M.rx(-.06))));
    m.box(Ch,-.34,0,-.34,.34,.62,.34,[.5,.56,.48],1,G.T_STEIN);m.box(Ch,-.3,.62,-.3,.3,1.14,.3,[.42,.5,.4],1,G.T_STEIN);m.box(Ch,-.2,1.14,-.2,.2,1.18,.2,INSIDE);
  }
  /* Trümmer: flacher Haufen aus Steinen und Brettern */
  function drawRubble(m,h){
    const s=h.s,q=s/2,B0=M.mul(M.tr(h.x,0,h.z),M.ry(h.rot)),hs=(a,b)=>G.hash(h.x0*5+a*7+1,h.z0*3+b*11+2);
    m.box(B0,-q+.1,0,-q+.1,q-.1,.05,q-.1,[.2,.17,.13]);
    for(let i=0;i<s;i++)for(let j=0;j<s;j++){if(hs(i,j)<.3)continue;
      const x0=-q+i+.08+.2*hs(i+2,j),z0=-q+j+.08+.2*hs(i,j+2),w=.5+.3*hs(i+5,j+1);
      stone(m,B0,h,i,j,x0,-.3,z0,x0+w,.1+.24*hs(i+1,j+7),z0+w);}
    for(let i=0;i<9;i++){const a=hs(i,31)*6.283,x=(hs(i,41)-.5)*(s-1.2),z=(hs(i,51)-.5)*(s-1.2),l=.7+.9*hs(i,61),y=.08+.05*(i%5);
      m.box(M.mul(B0,M.mul(M.tr(x,y,z),M.mul(M.ry(a),M.rz((hs(i,71)-.5)*.3)))),-l,0,-.11,l,.09,.11,WOOD[i%4]);}
    m.box(M.mul(B0,M.mul(M.tr(.3,.1,-.2),M.ry(.5))),-.9,0,-.7,.9,.14,.7,ROOF[0]);
    m.box(B0,-q+.5,.05,q-1,-q+1.2,.2,q-.4,MOSS2);m.box(B0,q-1.3,.05,-q+.6,q-.6,.18,-q+1.2,MOSS);
  }
  HOOK.stat.push(m=>{for(const h of houses){if(h.dead)drawRubble(m,h);else drawHouse(m,h);}});

  /* ================= Zombie-Häuser: Schaden und Belohnung ================= */
  /* Strahl oder Strecke gegen ein Rechteck: gibt den Eintritt (0 bis max) zurück oder -1 */
  function rayBox(ox,oz,dx,dz,b,max){
    let t0=0,t1=max;
    if(Math.abs(dx)<1e-9){if(ox<b.x0||ox>b.x1)return -1;}else{let a=(b.x0-ox)/dx,c=(b.x1-ox)/dx;if(a>c){const t=a;a=c;c=t;}if(a>t0)t0=a;if(c<t1)t1=c;if(t0>t1)return -1;}
    if(Math.abs(dz)<1e-9){if(oz<b.z0||oz>b.z1)return -1;}else{let a=(b.z0-oz)/dz,c=(b.z1-oz)/dz;if(a>c){const t=a;a=c;c=t;}if(a>t0)t0=a;if(c<t1)t1=c;if(t0>t1)return -1;}
    return t0;
  }
  function refresh(){if(G.refresh)G.refresh();else if(G.buildStatic)G.buildStatic();}
  /* Der „Zombie der Welt“: die Sorte, die aus den meisten Spawnern kommt (Welt 1 Normalo, Welt 2 Neidzombie, Welt 3 Mannfred) */
  function worldZombie(){
    const n={};let best=null,bn=0;
    for(const t of G.W.spawners){if(t[3]==='big'||!G.ZT[t[2]])continue;n[t[2]]=(n[t[2]]||0)+1;if(n[t[2]]>bn){bn=n[t[2]];best=t[2];}}
    return G.ZT[best]||G.ZT[wv(WORLD_Z,G.S.world)]||G.ZT.N;
  }
  function hitHouse(h,d,x,y,z){
    if(!h||h.dead)return false;
    d=Math.max(1,Math.round(d));h.hp-=d;h.flash=.15;
    if(x===undefined){x=G.clamp(P.x,h.x0,h.x1);z=G.clamp(P.z,h.z0,h.z1);y=2.3;}
    G.SND.hit();G.floatText(x,y+.3,z,'−'+G.fmt(d),'dmg');G.puff(x,y,z,WOOD[1],5);
    if(h.hp<=0)wreck(h);
    return true;
  }
  function wreck(h){
    h.dead=true;h.hp=0;h.flash=0;
    /* Hindernis weg. losBlocked im Kern beachtet „dead“ nicht, deshalb auch „opaque“ aus. */
    h.solid.dead=true;h.solid.opaque=false;refresh();
    const d=data();d.houses++;
    for(let i=0;i<4;i++){G.puff(h.x+G.rnd(-1.4,1.4),G.rnd(.5,2.6),h.z+G.rnd(-1.4,1.4),WOOD[i],9);G.puff(h.x+G.rnd(-1.4,1.4),G.rnd(.3,1.5),h.z+G.rnd(-1.4,1.4),[.45,.5,.42],7);}
    G.SND.kill();G.noise(.5,.4*vol(h.x,h.z),320);G.beep(70,.45,'sawtooth',.08*vol(h.x,h.z),-30);
    const zt=worldZombie(),xp=Math.round(zt.xp*HOUSE.reward*G.xpMul()),coins=zt.coins*HOUSE.reward;
    G.dropCoins(h.x,h.z,coins/5);for(let i=0;i<4;i++)G.dropCoins(h.x+Math.cos(i*1.571+.6)*1.35,h.z+Math.sin(i*1.571+.6)*1.35,coins/5);
    if(G.shared.forge&&api.rng()<HOUSE.stone)G.dropItem(h.x,h.z,{k:'stone',w:api.rng()<.5?'w':'a'});
    G.banner('Zombie-Haus zerstört!');G.floatText(h.x,2.6,h.z,'Zombie-Haus zerstört! +'+G.fmt(xp)+' XP','gain');
    G.gainXp(xp);G.save();
  }
  /* Schwert: Der Spieler schaut aus höchstens 3,8 Blöcken auf das Haus (drei Strahlen, damit man nicht genau zielen muss) */
  function aimHouse(){
    let best=null,bd=HOUSE.reach+1e-6;
    for(const h of houses){
      if(h.dead||G.distBox(P.x,P.z,h)>HOUSE.reach)continue;
      for(const a of[0,-.28,.28]){const dx=Math.sin(P.yaw+a),dz=-Math.cos(P.yaw+a),t=rayBox(P.x,P.z,dx,dz,h,HOUSE.reach);
        if(t<0||t>=bd)continue;
        if(t>.1&&G.losBlocked(P.x,P.z,P.x+dx*(t-.06),P.z+dz*(t-.06)))continue;      // Mauer dazwischen
        bd=t;best=h;}}
    return best;
  }
  HOOK.attack.push(dmg=>{const h=aimHouse();if(h)hitHouse(h,dmg);});
  /* Pfeile: Der Kern lässt sie am Haus einfach verschwinden. Deshalb wird hier vor dem Kern geprüft, ob ein Pfeil
     in diesem Schritt ins Haus fliegt (wie beim Riesen-Kevin). */
  /* Fliegt ein Pfeil auf dem Stück (dx,dy,dz) zuerst in ein Haus? Steht davor ein Zombie, ein Spawner oder eine Mauer,
     gehört der Pfeil dem Kern. Gibt [Haus, x, y, z] zurück oder null. */
  function arrowPath(ax,ay,az,dx,dy,dz,dying){
    const l2=dx*dx+dz*dz;if(l2<1e-9)return null;
    for(const h of houses){
      if(h.dead)continue;
      const t=rayBox(ax,az,dx,dz,h,1);if(t<0)continue;
      const y=ay+dy*t;if(y>=HOUSE.top||y<0)continue;
      let free=true;
      for(const so of G.solids){if(so===h.solid||so.dead||so.zOnly||(!so.opaque&&!so.sp))continue;const te=rayBox(ax,az,dx,dz,so,1);if(te>=0&&te<t&&ay+dy*te<so.top){free=false;break;}}
      if(free)for(const z of G.zombies){if(z.dead||(z.dying>0&&!dying))continue;const zs=z.grow*(z.t.size||1),u=G.clamp(((z.x-ax)*dx+(z.z-az)*dz)/l2,0,t),py=ay+dy*u;
        if(py>=z.y&&py<=z.y+2.05*zs&&Math.hypot(ax+dx*u-z.x,az+dz*u-z.z)<=.5*Math.max(1,zs)+.05){free=false;break;}}
      if(free)return[h,ax+dx*t,y,az+dz*t];}
    return null;
  }
  const seenA=new WeakSet(),ARROW_MUL=[1,1.3,1.7];            // Schaden-Faktor der Pfeilsorten wie im Kern, wird an echten Pfeilen nachgemessen
  let prevA=null,prevDt=1/60;
  function arrows(dt){
    const sh=window.MVZ&&window.MVZ.shots,A=G.S.arrows;
    if(!sh||!A){prevA=null;return;}
    /* Wurde im letzten Schritt ein Pfeil verschossen? Dann fehlt genau einer von einer Sorte. */
    let k=-1,fresh=null;
    if(prevA){let n=0;for(let i=0;i<3;i++){if(A[i]===prevA[i]-1){k=i;n++;}else if(A[i]!==prevA[i])n+=2;}if(n!==1)k=-1;}
    for(const a of sh)if(!seenA.has(a)){seenA.add(a);fresh=a;}
    if(k>=0&&houses.length){
      const bd=G.bowDamage();
      if(fresh){if(bd>0&&fresh.dmg>0)ARROW_MUL[k]=G.clamp(fresh.dmg/bd,.2,20);}
      else{
        /* Der Pfeil ist schon in seinem ersten Schritt verschwunden (aus nächster Nähe geschossen). Stand der Spieler
           direkt vor einem Haus, hat der Kern ihn dort einfach gelöscht: Der Treffer wird hier nachgeholt. */
        const cq=Math.cos(P.pitch),ux=Math.sin(P.yaw)*cq,uy=Math.sin(P.pitch),uz=-Math.cos(P.yaw)*cq,vy=uy*46+1.2-9*prevDt;
        const hit=arrowPath(P.x+ux*.6,P.y+1.6+uy*.6,P.z+uz*.6,ux*46*prevDt,vy*prevDt,uz*46*prevDt,true);
        if(hit)hitHouse(hit[0],bd*ARROW_MUL[k],hit[1],hit[2],hit[3]);}
    }
    prevA=[A[0],A[1],A[2]];prevDt=dt;
    if(!houses.length)return;
    for(const a of sh){
      if(!(a.life>0))continue;
      const hit=arrowPath(a.x,a.y,a.z,a.vx*dt,(a.vy-9*dt)*dt,a.vz*dt,false);
      if(hit){a.life=0;hitHouse(hit[0],a.dmg,hit[1],hit[2],hit[3]);}
    }
  }

  /* ================= Zombie-Spucker: Verhalten ================= */
  const isSp=z=>z.t===TYPE&&!z.dead&&!(z.dying>0);
  const countOf=h=>{let n=0;for(const z of G.zombies)if(isSp(z)&&z.sp&&z.sp.h===h)n++;return n;};
  function init(z,h){z.sp={h:h||null,v:z.speed>0?z.speed:TYPE.speed,cd:G.rnd(1.2,2.2),wind:0,mode:0,back:false,dirT:0,dx:0,dz:0,yaw:z.yaw,los:false,losT:0,chk:0};return z;}
  function spawnSpitter(h){
    const d=h.dir,z=G.spawnFree('P',h.door.x,h.door.z,1,{aggro:false,yaw:h.rot,home:{x:h.door.x+d[0]*2.5,z:h.door.z+d[1]*2.5,count:1,free:true}});
    if(!z)return null;
    init(z,h);G.puff(h.door.x,1,h.door.z,C.spit,8);
    const v=vol(h.x,h.z);if(v>.15)G.beep(150,.25,'sawtooth',.04*v,90);
    return z;
  }
  const probe={x:0,y:0,z:0};
  function free(x,z){
    if(x<1||z<1||x>GW-1||z>GH-1||G.tileAt(x,z)!=='G'||G.inLager(x,z))return false;
    probe.x=x;probe.z=z;probe.y=0;G.collide(probe,.45,true);
    return Math.hypot(probe.x-x,probe.z-z)<.05;
  }
  const BACK=[0,.5,-.5,1,-1,1.5,-1.5,2.1,-2.1];
  function turn(z,s,want,max){let a=want-s.yaw;while(a>Math.PI)a-=6.2832;while(a<-Math.PI)a+=6.2832;s.yaw+=G.clamp(a,-max,max);z.yaw=s.yaw;}
  function walk(z,s,dx,dz,dt){
    const sp=s.v*MOD.zSpeed*(G.tileAt(z.x,z.z)==='W'?.5:1);
    z.x+=dx*sp*dt;z.z+=dz*sp*dt;z.walk+=dt*sp*2.6;G.collide(z,.4,true);
    turn(z,s,Math.atan2(dx,dz),8*dt);
  }
  function canSpit(z,sees,d){return sees&&G.state==='play'&&d<=SPIT.range-1&&!G.inLager(P.x,P.z)&&!G.losBlocked(z.x,z.z,P.x,P.z);}
  function shoot(ox,oy,oz,tx,ty,tz,dmg){
    let dx=tx-ox,dz=tz-oz;const d=Math.hypot(dx,dz)||.001;dx/=d;dz/=d;
    const s={x:ox,y:oy,z:oz,ox,oz,dx,dz,vy:G.clamp((ty-oy)*SPIT.speed/Math.max(d,1),-5,5),left:SPIT.range,dmg,rot:Math.random()*6};
    spits.push(s);return s;
  }
  function launch(z){
    const s=z.grow*(TYPE.size||1),ox=z.x+Math.sin(z.yaw)*.4,oz=z.z+Math.cos(z.yaw)*.4,oy=z.y+1.62*s;
    const v=vol(z.x,z.z);G.beep(340,.13,'sawtooth',.06*v,-220);G.noise(.12,.2*v,1900);
    G.puff(ox,oy,oz,C.spit2,4);
    return shoot(ox,oy,oz,P.x,P.y+1.05,P.z,wv(SPIT.dmg,G.S.world)*(z.mul||1)*MOD.zDmg);
  }
  HOOK.zombie.push((z,dt,sees,dist)=>{
    if(z.t!==TYPE)return;
    let s=z.sp;if(!s)s=init(z,null).sp;                       // etwa vom Blutmond geweckt: ein Spucker ohne Haus
    const h=s.h,hx=h?h.door.x:z.home.x,hz=h?h.door.z:z.home.z;
    const px=P.x-z.x,pz=P.z-z.z,d=Math.hypot(px,pz)||.001,dh=Math.hypot(z.x-hx,z.z-hz),face=Math.atan2(px,pz);
    s.chk-=dt;if(s.chk<=0){s.chk=.2;s.los=sees&&!G.losBlocked(z.x,z.z,P.x,P.z);}
    s.losT=s.los?0:s.losT+dt;
    /* aufblähen und spucken */
    if(s.wind>0){
      s.wind-=dt;z.speed=0;turn(z,s,face,12*dt);
      if(z.grow>=1)z.grow=1+.14*G.clamp(1-s.wind/SPIT.wind,0,1);
      if(s.wind<=0){s.wind=0;z.grow=1;s.cd=SPIT.cd-SPIT.wind;if(canSpit(z,sees,d)){z.yaw=s.yaw=face;launch(z);}}
      return;}
    if(z.grow>1)z.grow=1;
    s.cd-=dt;
    if(z.wind>0){z.speed=0;turn(z,s,face,12*dt);return;}      // holt gerade zum Schlag aus (Nahkampf macht der Kern)
    if(s.cd<=0&&s.los&&z.y>-.5&&canSpit(z,sees,d)){s.wind=SPIT.wind;z.speed=0;const v=vol(z.x,z.z);G.beep(95,.45,'triangle',.05*v,150);return;}
    /* ohne Sicht auf den Spieler lässt der Kern ihn um sein Haus herumlaufen */
    if(!sees){z.speed=s.v;s.mode=0;s.back=false;s.yaw=z.yaw;return;}
    /* weiter als 25 Blöcke vom Haus (etwa weggeschubst): erst ein Stück zurück */
    if(dh>SPIT.leash+.5)s.back=true;else if(dh<SPIT.leash-2)s.back=false;
    if(s.back){z.speed=0;walk(z,s,(hx-z.x)/dh,(hz-z.z)/dh,dt);return;}
    /* Abstand halten: unter 7 Blöcken zurückweichen, über 11 Blöcken näher kommen */
    let mode=s.mode;
    if(mode===1){if(d>SPIT.near+1.2)mode=0;}
    else if(mode===2){if((d<SPIT.far-1&&s.los)||d<4)mode=0;}
    if(mode===0){if(d<SPIT.near)mode=1;else if(d>SPIT.far||(s.losT>.8&&d>5))mode=2;}
    s.mode=mode;
    if(mode===2){                                              // näher kommen: Der Kern führt ihn um Mauern herum
      if((dh<SPIT.leash-1||Math.hypot(P.x-hx,P.z-hz)<dh)&&(!G.inLager(P.x,P.z)||G.fenceDown)){z.speed=s.v;s.yaw=z.yaw;}     // steht der Spieler im Lager, wartet er, statt in den Zaun zu laufen
      else{z.speed=0;turn(z,s,face,8*dt);}
      return;}
    z.speed=0;
    if(mode===1){
      s.dirT-=dt;
      if(s.dirT<=0){s.dirT=.2;s.dx=s.dz=0;
        const a0=Math.atan2(-px,-pz);
        for(const off of BACK){const a=a0+off,dx=Math.sin(a),dz=Math.cos(a),qx=z.x+dx*1.5,qz=z.z+dz*1.5;
          if(Math.hypot(qx-hx,qz-hz)>Math.max(SPIT.leash,dh)||!free(qx,qz))continue;
          s.dx=dx;s.dz=dz;break;}}
      if(s.dx||s.dz){walk(z,s,s.dx,s.dz,dt);return;}}
    turn(z,s,face,8*dt);
  });

  /* ================= Spucke ================= */
  /* Höhe des Bodens: Wasser liegt tiefer, neuere Welten haben eine zweite Etage (G.groundAt) */
  const groundY=(x,z)=>G.groundAt?Math.max(-.3,G.groundAt(x,z)):G.tileAt(x,z)==='W'?-.3:0;
  function splat(s,ground,wall){
    const v=vol(s.x,s.z);G.noise(.09,.16*v,1300);
    G.puff(s.x,Math.max(ground+.1,wall?s.y:ground+.1),s.z,C.spit,wall?7:5);
    const px=s.x-s.dx*(wall?.25:0),pz=s.z-s.dz*(wall?.25:0);
    if(G.tileAt(px,pz)!=='W'){if(puddles.length>=14)puddles.shift();puddles.push({x:px,y:groundY(px,pz),z:pz,t:SPIT.puddle,r:G.rnd(.42,.62),a:Math.random()*3});}
  }
  /* kleine Spritzer (G.puff macht große Würfel, die direkt vor der Kamera das Bild verdecken) */
  function spray(x,y,z,c,n){for(let i=0;i<n;i++)G.parts.push({x,y,z,vx:G.rnd(-2.4,2.4),vy:G.rnd(.5,3.2),vz:G.rnd(-2.4,2.4),life:G.rnd(.3,.55),c,s:G.rnd(.025,.05)});}
  function hitPlayer(s){
    const r=G.damagePlayer(s.dmg,false,{x:s.ox,z:s.oz,spit:true});
    spray(P.x-s.dx*1.1,s.y,P.z-s.dz*1.1,lit(C.spit),r===0?8:12);
    if(r!==0){P.kx+=s.dx*3;P.kz+=s.dz*3;G.noise(.1,.22,1500);
      if(G.state==='play'&&!peek().tipSpit){data().tipSpit=true;G.toast(own<0?'Ein Zombie-Spucker! Weich zur Seite aus. Im Shop gibt es Schilde.':'Ein Zombie-Spucker! Weich zur Seite aus oder block mit dem Schild.');}}
  }
  function updateSpits(dt){
    for(let i=spits.length-1;i>=0;i--){
      const s=spits[i],step=SPIT.speed*dt,n=Math.max(1,Math.ceil(step/.3)),ds=step/n;let done=false;
      for(let k=0;k<n&&!done;k++){
        s.x+=s.dx*ds;s.z+=s.dz*ds;s.y+=s.vy*ds/SPIT.speed;s.left-=ds;
        if(G.state==='play'&&P.inv<=0&&P.protect<=0&&s.y>P.y-.3&&s.y<P.y+2.1&&Math.hypot(s.x-P.x,s.z-P.z)<SPIT.r){
          hitPlayer(s);if(G.state!=='play'){spits.length=0;return;}
          done=true;break;}
        const ground=groundY(s.x,s.z);
        if(s.x<0||s.z<0||s.x>GW||s.z>GH){done=true;break;}
        if(s.y<=ground+.06||s.left<=0){splat(s,ground,false);done=true;break;}
        for(const so of G.solids){
          if(so.dead||s.y>=so.top||s.x<so.x0||s.x>so.x1||s.z<so.z0||s.z>so.z1)continue;
          splat(s,ground,true);done=true;break;}
      }
      if(done)spits.splice(i,1);
    }
    for(let i=puddles.length-1;i>=0;i--){puddles[i].t-=dt;if(puddles[i].t<=0)puddles.splice(i,1);}
  }

  /* ================= Schild: Blocken ================= */
  const isBlocking=()=>own>=0&&G.state==='play'&&P.laugh<=0&&(hold||rmb||tb||!!G.keys.KeyC);
  function clack(i){
    if(i===0){G.beep(230,.07,'square',.07,-90);G.noise(.06,.3,1300);}
    else if(i===3){G.beep(1500,.12,'sine',.06,500);G.noise(.04,.2,6000);}
    else{G.beep(i===2?1040:820,.1,'triangle',.07,-260);G.noise(.05,.26,4800);}
  }
  if(HOOK.incoming)HOOK.incoming.push((d,raw,src)=>{
    if(raw||!src||!(d>0)||typeof src.x!=='number'||typeof src.z!=='number'||!isBlocking())return;
    const dx=src.x-P.x,dz=src.z-P.z,l=Math.hypot(dx,dz),fx=Math.sin(P.yaw),fz=-Math.cos(P.yaw);
    if(l>.05&&(dx*fx+dz*fz)/l<BLOCK.cos)return;               // kommt von der Seite oder von hinten
    const t=TIERS[own],ax=l>.05?dx/l:fx,az=l>.05?dz/l:fz,tx=P.x+ax*.9,ty=P.y+1.5,tz=P.z+az*.9;
    if(P.exhaust>0||P.stam<t.stam){G.floatText(tx,ty,tz,'Keine Ausdauer!','dmg');return;}
    G.drain(t.stam);
    const big=!!(src.t&&src.t.size>BLOCK.big);
    data().blocks++;kick=BLOCK.kick;clack(own);
    G.floatText(tx,ty,tz,big?'Halb geblockt!':'Geblockt!','blk');spray(P.x+ax*1.2,P.y+1.25,P.z+az*1.2,STUD,5);
    return big?d*BLOCK.bigPart:0;
  });

  /* ================= Schild: Eingabe ================= */
  document.addEventListener('mousedown',e=>{if(e.button===2&&G.state==='play'&&!G.touch)rmb=true;});
  document.addEventListener('mouseup',e=>{if(e.button===2)rmb=false;});
  window.addEventListener('blur',()=>{rmb=false;tb=false;if(api.release)api.release();});
  G.css('#touch #tShield{right:106px;bottom:150px;width:54px;height:54px;font-size:10px}'+
    '.fl.blk{color:#bfe9ff;font-size:20px}body.touch .fl.blk{font-size:15px}');
  /* Handy: eigener Knopf, halten heißt blocken. Wie bei „Schlag“ kann man dabei mit dem Daumen umsehen. */
  const tEl=document.createElement('button');
  tEl.id='tShield';tEl.type='button';tEl.textContent='Schild';tEl.hidden=true;tEl.setAttribute('aria-label','Mit dem Schild blocken');
  (function(){
    const box=G.$('touch');if(!box)return;box.appendChild(tEl);
    let pid=null,lx=0,ly=0;
    const end=e=>{if(e.pointerId!==pid)return;pid=null;tb=false;tEl.classList.remove('on');};
    tEl.addEventListener('pointerdown',e=>{e.preventDefault();if(G.state!=='play'||own<0)return;pid=e.pointerId;lx=e.clientX;ly=e.clientY;try{tEl.setPointerCapture(pid);}catch(_){}tEl.classList.add('on');tb=true;});
    tEl.addEventListener('pointermove',e=>{if(e.pointerId!==pid)return;P.yaw+=(e.clientX-lx)*.006;P.pitch=G.clamp(P.pitch-(e.clientY-ly)*.006,-1.5,1.5);lx=e.clientX;ly=e.clientY;});
    tEl.addEventListener('pointerup',end);tEl.addEventListener('pointercancel',end);tEl.addEventListener('contextmenu',e=>e.preventDefault());
    api.release=()=>{pid=null;tb=false;tEl.classList.remove('on');};
  })();
  function release(){rmb=false;hold=false;if(api.release)api.release();else tb=false;}

  /* ================= Schild: Aussehen ================= */
  const ZG=[.4,.71,.3],ZD=[.05,.05,.05],ZM=[.13,.3,.1],TOOTH=[.9,.92,.8],STUD=[.92,.94,.9];
  const ROWS=[[.19,.2,.28],[.25,-.1,.2],[.19,-.2,-.1],[.12,-.28,-.2],[.05,-.34,-.28]];   // [halbe Breite, unten, oben]: oben abgeschrägt, unten eine Stufen-Spitze
  /* Schild im eigenen Raum: Mitte bei 0, Vorderseite mit Zombie-Kopf zeigt nach +z, k ist die Größe */
  function drawShield(mesh,m,i,k,hit){
    const t=TIERS[i],f=hit>0?G.tint(t.f,[1,1,1],hit*.55):t.f,r=t.r,bx=(x0,y0,z0,x1,y1,z1,c)=>mesh.box(m,x0*k,y0*k,z0*k,x1*k,y1*k,z1*k,c);
    for(const q of ROWS)bx(-q[0]-.03,q[1]-.03,-.04,q[0]+.03,q[2]+.03,.002,r);
    for(const q of ROWS)bx(-q[0],q[1],-.034,q[0],q[2],.014,f);
    /* zwei Streifen: beim Holzschild Bretterfugen, sonst Glanz */
    const st=i===0?G.tint(t.f,[0,0,0],.3):G.tint(t.f,[1,1,1],.4);
    bx(-.2,-.1,.014,-.17,.2,.018,st);bx(.17,-.1,.014,.2,.2,.018,st);
    /* Zombie-Kopf als Wappen */
    bx(-.115,-.075,.014,.115,.155,.024,ZG);
    bx(-.08,.05,.024,-.03,.105,.03,ZD);bx(.025,.04,.024,.085,.105,.03,ZD);
    bx(-.065,-.04,.024,.065,-.008,.03,ZM);bx(-.02,-.04,.026,.008,-.016,.032,TOOTH);
    /* Nieten */
    bx(-.2,.215,.014,-.16,.255,.024,STUD);bx(.16,.215,.014,.2,.255,.024,STUD);bx(-.02,-.31,.014,.02,-.275,.024,STUD);
    /* Griff auf der Rückseite */
    bx(-.03,-.1,-.075,.03,.1,-.04,[.2,.14,.1]);
  }
  const lerp=(a,b,t)=>a+(b-a)*t;
  /* Ego-Ansicht: unten links, beim Blocken vor die Bildmitte links gehoben */
  if(HOOK.hand)HOOK.hand.push((mesh,sw,bob)=>{
    if(own<0)return;
    const u=up*up*(3-2*up),kk=kick>0?kick/BLOCK.kick:0,cv=G.$('gl'),asp=cv&&cv.height?cv.width/cv.height:1.7;
    const low=-(G.touch?.71:.55)*.649*asp;                     // gesenkt: links unten, am Handy weiter außen (dort steht sonst die Ausdauer)
    let m=M.tr(lerp(low,-.31,u),lerp(-.6,-.2,u)+(bob||0)*(1-.5*u)-kk*.02,lerp(-1.12,-1.02,u)+kk*.06);
    m=M.mul(m,M.ry(lerp(.5,.14,u)));m=M.mul(m,M.rx(lerp(-.3,-.05,u)-kk*.14));m=M.mul(m,M.rz(lerp(.2,.04,u)));
    drawShield(mesh,m,own,.8,kk);
    const sl=G.S.xmas?[.85,.16,.15]:hex(SLEEVES[G.S.skin]||SLEEVES[0]);
    mesh.box(M.mul(m,M.rz(.25)),-.07,-1,-.2,.07,-.02,-.07,sl);
  });
  /* Ansicht von hinten und von vorne: Schild am linken Arm */
  function drawWorn(dyn){
    const u=up*up*(3-2*up),kk=kick>0?kick/BLOCK.kick:0;
    const base=M.mul(M.tr(P.x,P.y-(P.sit?P.sit.h:0),P.z),M.ry(Math.PI-P.yaw));
    const m=M.mul(base,M.mul(M.tr(lerp(.56,.2,u),lerp(1.05,1.25,u),lerp(.02,.44,u)),M.ry(lerp(1.45,.12,u))));
    drawShield(dyn,m,own,1.25,kk);
  }

  /* ================= Shop ================= */
  const ICON=["rrrrrrrr","rffffffr","rfggggfr","rfkggkfr","rfggggfr",".rfkkfr.","..rffr..","...rr..."];
  const icon=i=>G.sprite('shield'+i,ICON,{r:TIERS[i].rim,f:TIERS[i].css,g:'#66b54c',k:'#0d0d0d'});
  G.shopTab({id:'shields',label:'Schilde',render(){
    let h=G.grp('Mit einem Schild blockst du Schläge und Spucke von vorn. '+(G.touch?'Halte dazu den Knopf „Schild“ gedrückt.':'Halte dazu die rechte Maustaste oder die Taste C gedrückt.')+' Es zählt immer dein bester Schild.');
    TIERS.forEach((t,i)=>{const on=own===i,worse=own>i,c=G.cp(t.price);
      h+=G.row(on,G.ic(icon(i)),t.name,'Ein geblockter Treffer kostet '+t.stam+' Ausdauer',G.price(c)+G.btn(on?'Gehört dir':worse?'Du hast einen besseren':'Kaufen','shield:buy:'+i,c,on||worse));});
    h+=G.grp('Gut zu wissen');
    h+=G.row(false,'','Beim Blocken','gehst du nur halb so schnell und kannst nicht zuschlagen. Reicht deine Ausdauer nicht, geht der Treffer durch.','');
    h+=G.row(false,'','Das lässt sich blocken','Schläge von Zombies und die Spucke der Zombie-Spucker, wenn du hinschaust. Sehr große Gegner blockst du nur zur Hälfte.','');
    h+=G.row(false,'','Das lässt sich nicht blocken','Treffer von hinten, Leichenwürfe, Gift, Wetter und Blitze.','');
    return h;}});
  HOOK.shopAct.push((k,a)=>{
    if(k!=='shield')return false;
    if(a[1]==='buy'){const i=+a[2],t=TIERS[i];if(!t||own>=i)return true;
      if(!G.pay(G.cp(t.price)))return true;
      data().own=own=i;
      G.toast(t.name+' gekauft! '+(G.touch?'Halte den Knopf „Schild“ gedrückt, um zu blocken.':'Halte die rechte Maustaste oder C gedrückt, um zu blocken.'));
      sync();}
    return true;});
  function sync(){const hide=own<0;if(tEl.hidden!==hide)tEl.hidden=hide;}

  /* ================= Erfolge ================= */
  if(G.achDef){
    G.achDef('zh5','Abrissbirne','Zerstöre '+ACH.houses+' Zombie-Häuser',()=>peek().houses>=ACH.houses,2);
    G.achDef('sb50','Schildträger','Blocke '+ACH.blocks+' Angriffe mit dem Schild',()=>peek().blocks>=ACH.blocks,2);
  }

  /* ================= Ablauf ================= */
  HOOK.start.push(()=>{own=data().own;release();up=0;kick=0;sync();});
  HOOK.world.push(w=>{tune(w);own=data().own;spits.length=0;puddles.length=0;prevA=null;sync();});
  HOOK.death.push(()=>{release();spits.length=0;});
  HOOK.reset.push(()=>{
    let back=false;
    for(const h of houses){if(h.dead){h.dead=false;h.solid.dead=false;h.solid.opaque=true;back=true;}h.hp=h.max;h.flash=0;h.t=G.rnd(SPIT.first[0],SPIT.first[1]);}
    spits.length=0;puddles.length=0;
    if(back)refresh();
  });
  HOOK.update.push(dt=>{
    if(G.state!=='play')return;
    /* Schild */
    const b=isBlocking();
    up=G.clamp(up+(b?dt:-dt)*BLOCK.raise,0,1);if(kick>0)kick=Math.max(0,kick-dt);
    if(b){MOD.pSpeed*=BLOCK.slow;P.atkCd=Math.max(P.atkCd,BLOCK.noAtk);P.draw=0;}
    /* Häuser bringen Spucker hervor */
    for(const h of houses){
      if(h.flash>0)h.flash-=dt;
      if(h.dead)continue;
      h.t-=dt;
      if(h.t<=0){h.t=SPIT.every;if(G.zombies.length<SPIT.cap&&countOf(h)<SPIT.per)spawnSpitter(h);}
      /* grüner Rauch aus dem Schornstein */
      h.smoke-=dt;
      if(h.smoke<=0){h.smoke=G.rnd(.25,.5);
        if(Math.hypot(h.x-P.x,h.z-P.z)<45){const q=h.s/2,c=Math.cos(h.rot),s=Math.sin(h.rot),lx=-q+.85,lz=-q+.95;
          G.parts.push({x:h.x+lx*c+lz*s,y:4.35,z:h.z-lx*s+lz*c,vx:G.rnd(-.25,.25),vy:G.rnd(4.4,5.6),vz:G.rnd(-.25,.25),life:G.rnd(.5,.8),c:lit([.36,.72,.3]),s:G.rnd(.05,.085)});}}
    }
    arrows(dt);updateSpits(dt);
  });
  HOOK.hud.push(st=>{
    if(G.state!=='play')release();
    sync();
    if(isBlocking())st.push('Schild oben');
    if(G.state==='play'&&!peek().tipHouse)for(const h of houses)if(!h.dead&&Math.hypot(h.x-P.x,h.z-P.z)<12&&!G.losBlocked(P.x,P.z,h.door.x,h.door.z)){
      data().tipHouse=true;G.toast('Ein Zombie-Haus! Hier kommen Zombie-Spucker heraus. Zerstöre es mit Schwert oder Pfeilen.');break;}
  });

  /* ================= Zeichnen ================= */
  HOOK.render.push((dyn,dynT,camYaw)=>{
    const t=G.time;
    for(const h of houses){
      if(h.dead)continue;
      /* grün leuchtende Fenster */
      if(!h.win){const q=h.s/2,B=M.mul(M.mul(M.tr(h.x,0,h.z),M.ry(h.rot)),TILT);h.win=windows(h).map(w=>[wallM(B,q,w[0]),w]);}
      const pu=.8+.2*Math.sin(t*2.3+h.x),g=lit(GLOW,pu),g2=lit(HALO);
      for(const e of h.win){const Wm=e[0],w=e[1];
        dyn.box(Wm,w[1]-w[3],w[2]-w[4],-.05,w[1]+w[3],w[2]+w[4],-.012,g);
        dynT.box(Wm,w[1]-w[3]-.3,w[2]-w[4]-.3,-.02,w[1]+w[3]+.3,w[2]+w[4]+.3,.004,g2,.12+.1*pu);}
      if(h.flash>0)dynT.box(null,h.x0-.03,0,h.z0-.03,h.x1+.03,3.25,h.z1+.03,[1,.45,.35],.3);
      if(h.hp<h.max){const m=M.mul(M.tr(h.x,4.95,h.z),M.ry(-camYaw)),wd=3.2,hw=wd/2;
        dyn.box(m,-hw-.04,-.04,-.01,hw+.04,.2,.01,[.05,.05,.05]);dyn.box(m,-hw,0,-.02,-hw+wd*G.clamp(h.hp/h.max,0,1),.16,.02,[.9,.25,.22]);}
    }
    /* aufgeblähte Spucker */
    for(const z of G.zombies){
      if(z.t!==TYPE||!z.sp||!(z.sp.wind>0)||z.dead||z.dying>0)continue;
      const k=G.clamp(1-z.sp.wind/SPIT.wind,0,1),s=z.grow,b=M.mul(M.tr(z.x,z.y,z.z),M.ry(z.yaw)),c=G.tint(C.cheek,[1,1,.7],k*.4);
      const bx=(x0,y0,z0,x1,y1,z1,cc)=>dyn.box(b,x0*s,y0*s,z0*s,x1*s,y1*s,z1*s,cc);
      bx(-.38-.14*k,1.5-.03*k,-.08-.04*k,-.24,1.82+.05*k,.31+.05*k,c);bx(.24,1.5-.03*k,-.08-.04*k,.38+.14*k,1.82+.05*k,.31+.05*k,c);
      bx(-.18-.06*k,1.34-.08*k,.07,.18+.06*k,1.5,.26+.12*k,c);
      bx(-.24-.1*k,.82,.12,.24+.1*k,1.36,.2+.16*k,G.tint(C.belly,[1,1,.7],k*.4));
    }
    /* Spucke und Flecken */
    if(spits.length){const c1=lit(C.spit),c2=lit(C.spit2);
      for(const s of spits){const m=M.mul(M.tr(s.x,s.y,s.z),M.mul(M.ry(s.rot+t*9),M.rx(t*7)));
        dyn.box(m,-.13,-.13,-.13,.13,.13,.13,c1);dyn.box(m,-.08,-.08,-.17,.08,.08,.17,c2);
        dyn.box(null,s.x-s.dx*.32-.09,s.y-.09,s.z-s.dz*.32-.09,s.x-s.dx*.32+.09,s.y+.09,s.z-s.dz*.32+.09,c1);
        dyn.box(null,s.x-s.dx*.58-.055,s.y-.055,s.z-s.dz*.58-.055,s.x-s.dx*.58+.055,s.y+.055,s.z-s.dz*.58+.055,c2);}}
    for(const p of puddles){const k=Math.min(1,p.t/.7),r=p.r*k,m=M.mul(M.tr(p.x,p.y+.02,p.z),M.ry(p.a));
      dyn.box(m,-r,0,-r*.7,r,.03,r*.7,C.pud);dyn.box(m,-r*.6,0,-r*1.05,r*.5,.04,r*1.05,C.pud2);dyn.box(m,r*.5,0,r*.4,r*1.25,.035,r*.95,C.pud);}
    /* Schild in der Ansicht von außen */
    if(own>=0&&G.camMode&&G.state!=='menu')drawWorn(dyn);
  });

  /* ================= Schnittstelle ================= */
  Object.assign(api,{
    give(i){i=TIERS[i]?+i:-1;data().own=own=i;sync();return own;},
    setBlock(on){hold=!!on;},
    spawnSpitter(i){const h=houses[i||0];return h?spawnSpitter(h):null;},
    spit(x,z,tx,tz,dmg){return shoot(x,1.6,z,tx===undefined?P.x:tx,P.y+1.05,tz===undefined?P.z:tz,dmg===undefined?wv(SPIT.dmg,G.S.world)*MOD.zDmg:dmg);},
    hitHouse(i,d){return hitHouse(houses[i||0],d);},
    place,aimHouse,data,TYPE});
  Object.defineProperties(api,{
    blocking:{get:isBlocking},own:{get:()=>own},raised:{get:()=>up},
    houses:{get:()=>houses},spits:{get:()=>spits},puddles:{get:()=>puddles},
    spitters:{get:()=>G.zombies.filter(isSp)},button:{get:()=>tEl}});
  G.shared.shield=api;
});
