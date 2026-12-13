/* Etappe 7, Teil 1: Endgame nach dem Sieg über den Schwarzen Magier.
   1. Tiefsee-Abgrund: endloser Unterwasser-Dungeon. Jede Ebene wird neu zufällig gebaut (Räume, Gänge, Luftpflanzen, Schatzmuschel).
      Der Strudel führt eine Ebene tiefer, sobald genug Zombies besiegt sind. Alle 5 Ebenen wartet ein Wächter. Luft wie unter Wasser.
      Bestenliste im Speicher (beste Tiefe, Zeit, Datum, Top 10).
   2. Magier-Echos: jede Kalenderwoche ein Schattenboss, ein Echo eines früheren Bosses mit neuen Tricks. Einmal pro Woche volle Belohnung.
   3. Wochen-Herausforderung: eine Runde in der Schattenhalle mit einer besonderen Regel, die jede Woche wechselt (8 Regeln).
   4. Koop-Raid: der Tiefenkönig, ein Riesenboss für 1 bis 4 Spieler, mit 3 Phasen und Warnzeichen. Die Raid-Welt hat mpSync:true.
   Zugang: Abgrund-Tor im Versunkenen Berzom (Hub von mods/underwater.js) und Inventar · Modi.
   Alle Zahlen, Namen und Texte sind Vorschläge. Regeln: MODS.md. Schnittstelle und Test-Schalter: G.shared.abyss (ganz unten). */
MVZ.mod('abyss',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd,fmt=G.fmt,TAU=Math.PI*2;
  const err=e=>console.error('Mod-Fehler',e);
  const call=(f,d)=>{try{return f();}catch(e){return d;}};

  /* ================= Werte (alles Vorschlag) ================= */
  const AB={X0:32,Z0:4,COLS:4,ROWS:3,CW:16,CH:14,CORR:4};          // Abgrund-Bereich in Blöcken: 64 × 42, 4 × 3 Räume, Gänge 4 breit
  const AIR={min:60,swim:.8,up:3,sink:1.2,top:1.5,plant:25,plantCd:15,next:20,hurt:.03,warn:.25};   // Luft: mindestens 60 s, Schwimmtempo, Pflanze +25 s, neue Ebene +20 s, ohne Luft 3 % Leben pro s
  const ZK={AZ1:{name:'Tiefsee-Taucher',look:'UD',hits:2.2,dmg:.05,speed:2.5,from:1},
    AZ3:{name:'Schatten-Qualle',look:'UQ',hits:1.8,dmg:.045,speed:2.1,from:1},
    AZ2:{name:'Abgrund-Hai',look:'UH',hits:2.6,dmg:.06,speed:3,from:3},
    AZ4:{name:'Panzer-Krabbe',look:'UK',hits:3.4,dmg:.055,speed:2.1,from:6}};     // hits: Treffer bis besiegt, dmg: Anteil deines Lebens pro Schlag
  const DEPTH={hp:.08,dmg:.04,dmgMax:3};                     // je Ebene +8 % Leben und +4 % Schaden (Schaden höchstens 3-fach)
  const COUNT=d=>Math.min(14,4+Math.floor(d/2));             // Zombies pro Ebene
  const NEED=.6;                                             // so viele (Anteil) besiegen, dann geht der Strudel auf
  const KILL_XP=.002;                                        // EP je Abgrund-Zombie: 0,2 % eines Levels (Zauberbücher und XP-Faktor zählen wie überall)
  const FLOOR_XP=d=>Math.min(.035,.02+.0005*d);              // EP je geschaffter Ebene: 2 % eines Levels, wächst langsam bis 3,5 %
  const GUARD={hits:40,dmg:.12,size:2.4,xp:.06,every:[5,7],warn:1.4,r:5,sdmg:.2};   // Wächter alle 5 Ebenen; 5 Ebenen geben so etwa 0,25 bis 0,3 Level
  const GUARD_NAMES=['Tiefen-Wächter','Korallen-Koloss','Muschel-Titan','Schlund-Hüter'];
  const DAY_FLOORS=25,DAY_LATER=.25;                         // ab der 26. Ebene am Tag gibt es nur noch ein Viertel der Ebenen-EP
  const COINU=()=>Math.round(80*Math.pow(Math.max(1,G.S.level),1.35))+200;   // eine Münz-Einheit (so viel wie ein Auftrag)
  const COIN={floor:.5,depth:.05,guard:3,clam:.3,zombie:.01,echo:10,week:8,raid:12,again:.2};
  const PEARL={floor:1,guard:4,clam:2,echo:15,week:8,raid:20,again:.25};
  const EP={echo:.5,week:.4,raid:.35,again:.1};              // Anteil eines Levels: volle Belohnung einmal pro Woche, danach 10 %
  const STREAK={per:.01,max:.5};                             // Wochen-Herausforderung: +1 % EP je Kill der besten Killserie ohne Schaden (bis +50 %)
  const ECHO={hits:90,melee:.1,speed:2.4,every:[3.6,5.4]};    // Echo: Leben = 90 × dein Schaden
  const RAID={hits:260,melee:.14,speed:1.7,size:4.2,bearers:3,bearerHits:12,stun:5,stunMul:1.5,deathHeal:.25,every:[4,6]};
  const WEEK_CAP=14;                                         // höchstens so viele Zombies gleichzeitig in der Herausforderung
  const SHADOW={leg:[.1,.07,.16],arm:[.18,.11,.28],body:[.14,.09,.22],head:[.2,.13,.3]};
  const ECHOS=[
    {id:'butter',name:'Butterbirne',size:2.2,eye:[1,.85,.2],tricks:['circle','summon','ring'],x:'pear'},
    {id:'kevin',name:'Riesen-Kevin',size:2.8,eye:[1,.4,.2],tricks:['lane','ring','circle'],x:'cap'},
    {id:'drache',name:'Zombie-Drache',size:2.4,eye:[1,.5,.1],tricks:['orbs','circle','dark'],x:'wings'},
    {id:'eis',name:'Eisriese',size:3,eye:[.5,.9,1],tricks:['ring','circle','pull'],x:'horns'},
    {id:'hexe',name:'Sumpfhexe',size:2,eye:[.6,1,.4],tricks:['orbs','clones','dark'],x:'hat'},
    {id:'koenig',name:'König Kohlrabius',size:2.8,eye:[1,.9,.3],tricks:['summon','lane','ring'],x:'crown'},
    {id:'krake',name:'Riesen-Zombie-Krake',size:2.6,eye:[.4,1,.9],tricks:['pull','orbs','dark'],x:'arms'},
    {id:'magier',name:'Schwarzer Magier',size:2.2,eye:[.8,.4,1],tricks:['orbs','clones','ring','circle'],x:'hood'}];
  const TRICK_TXT={circle:'Schattenkreise',summon:'Schattenruf',ring:'Schattenwelle',lane:'Schattensturm',orbs:'Schattenkugeln',dark:'Finsternis',pull:'Schattensog',clones:'Doppelgänger'};
  const RULES=[
    {id:'bow',name:'Nur Bogen',txt:'Nur Pfeile treffen. Dein Schwert macht nichts.',n:25,t:240},
    {id:'fast',name:'Doppeltes Tempo',txt:'Die Zombies sind doppelt so schnell. Du bist auch schneller.',n:35,t:180},
    {id:'boom',name:'Explodierende Zombies',txt:'Besiegte Zombies explodieren kurz danach. Geh schnell weg!',n:30,t:210},
    {id:'noheal',name:'Kein Heilen',txt:'Du heilst nicht von selbst und Essen hilft nicht.',n:25,t:180},
    {id:'giant',name:'Riesen-Zombies',txt:'Wenige Zombies, aber riesig und stark.',n:10,t:210},
    {id:'dark',name:'Stockdunkel',txt:'Du siehst nur ganz wenig. Hör gut hin!',n:30,t:210},
    {id:'glass',name:'Glaskanone',txt:'Du machst dreifachen Schaden. Die Zombies aber auch.',n:40,t:180},
    {id:'swarm',name:'Ameisen-Schwarm',txt:'Ganz viele kleine, schwache Zombies.',n:60,t:180}];
  const HALL={x0:34,z0:8,x1:84,z1:46,cx:59,cz:27,spawn:{x:40,z:27,yaw:Math.PI/2}};
  const RA={x0:30,z0:46,x1:78,z1:79.5,cx:56,cz:63,boss:{x:62,z:63},spawn:{x:23,z:70,yaw:Math.PI/2},
    bearers:[[44,52],[70,52],[56,76]],exit:{x:20,z:74}};
  const TEST_W={echo:-1,rule:-1};

  /* ================= Speicher ================= */
  const D=()=>G.data('abyss',{force:false,from:0,mode:'',best:0,runs:0,board:[],floors:0,dayKey:'',dayFloors:0,
    wk:{key:'',echo:false,week:false,raid:false},echoWins:{},echoN:0,weekWins:0,weekBest:0,raidWins:0,raidMp:0,guards:0,seen:false});
  let nowFn=()=>Date.now();
  const now=()=>{try{return +nowFn();}catch(e){return Date.now();}};
  function isoWeek(ms){const d=new Date(ms),t=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())),day=t.getUTCDay()||7;
    t.setUTCDate(t.getUTCDate()+4-day);const y=t.getUTCFullYear(),w=Math.ceil(((t-Date.UTC(y,0,1))/864e5+1)/7);return{y,w,key:y+'-'+w,n:y*53+w};}
  const dayKey=()=>{const d=new Date(now());return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();};
  function wk(){const d=D(),k=isoWeek(now()).key;if(d.wk.key!==k)d.wk={key:k,echo:false,week:false,raid:false};return d.wk;}
  const echoIdx=()=>TEST_W.echo>=0?TEST_W.echo%ECHOS.length:isoWeek(now()).n%ECHOS.length;
  const ruleIdx=()=>TEST_W.rule>=0?TEST_W.rule%RULES.length:(isoWeek(now()).n*5+3)%RULES.length;
  const unlocked=()=>{const d=D();if(d.force)return true;return call(()=>!!(G.shared.masmia&&G.shared.masmia.won()),false);};

  /* ================= Welten ================= */
  const MW=48,MH=20;
  function mkMap(x0,z0,x1,z1){const rows=[];for(let z=0;z<MH;z++){let r='';for(let x=0;x<MW;x++){const lag=x<=6&&z>=13;r+=lag||(x>=x0&&x<=x1&&z>=z0&&z<=z1)?'S':'W';}rows.push(r);}return rows;}
  const idxA=G.WORLDS.push({name:'Tiefsee-Abgrund',label:'Abgrund',abyss:'abyss',mapPrice:0,walls:false,noReset:true,ext:false,col:'#1f4f7a',
    spawn:{x:40,z:20,yaw:Math.PI/2},hint:'Tauch immer tiefer! Der Strudel bringt dich auf die nächste Ebene.',map:mkMap(8,1,23,11),spawners:[],trees:[],portals:[]})-1;
  const idxE=G.WORLDS.push({name:'Schattenhalle',label:'Halle',abyss:'hall',mapPrice:0,walls:false,noReset:true,ext:false,col:'#5a2a8a',
    spawn:HALL.spawn,hint:'Die Schattenhalle.',map:mkMap(8,1,21,11),spawners:[],trees:[],portals:[]})-1;
  const idxR=G.WORLDS.push({name:'Thron der Tiefe',label:'Raid',abyss:'raid',mpSync:true,mapPrice:0,walls:false,noReset:true,ext:false,col:'#1f7a7a',
    spawn:RA.spawn,hint:'Geh durch das Tor. Der Tiefenkönig wartet.',map:mkMap(7,11,19,19),spawners:[],trees:[],portals:[]})-1;
  const mine=w=>w===idxA||w===idxE||w===idxR;
  const here=()=>mine(G.S.world);
  const hubIdx=()=>{const u=G.shared.underwater;return u&&typeof u.hubIdx==='number'?u.hubIdx:-1;};

  /* ================= Zufall ================= */
  function rng(seed){let s=seed>>>0||1;return()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}

  /* ================= Ebene bauen ================= */
  const GWb=AB.COLS*AB.CW,GHb=AB.ROWS*AB.CH;
  let L=null;   // aktuelle Ebene
  function genLevel(depth,seed){
    const R=rng(seed),ri=(a,b)=>a+Math.floor(R()*(b-a+1));
    const fl=new Uint8Array(GWb*GHb),at=(x,z)=>x>=0&&z>=0&&x<GWb&&z<GHb?fl[z*GWb+x]:0,set=(x,z)=>{if(x>0&&z>0&&x<GWb-1&&z<GHb-1)fl[z*GWb+x]=1;};
    const rooms=[];
    for(let r=0;r<AB.ROWS;r++)for(let c=0;c<AB.COLS;c++){const w=ri(8,12),h=ri(7,10),x=c*AB.CW+1+ri(0,AB.CW-w-2),z=r*AB.CH+1+ri(0,AB.CH-h-2);
      const rm={i:rooms.length,c,r,x,z,w,h,cx:x+Math.floor(w/2),cz:z+Math.floor(h/2),nb:[]};rooms.push(rm);
      for(let zz=z;zz<z+h;zz++)for(let xx=x;xx<x+w;xx++)set(xx,zz);}
    const id=(c,r)=>r*AB.COLS+c,link=(a,b)=>{if(a.nb.includes(b.i))return;a.nb.push(b.i);b.nb.push(a.i);
      const h=AB.CORR>>1;
      for(let x=Math.min(a.cx,b.cx);x<=Math.max(a.cx,b.cx);x++)for(let k=-h;k<h;k++)set(x,a.cz+k);
      for(let z=Math.min(a.cz,b.cz);z<=Math.max(a.cz,b.cz);z++)for(let k=-h;k<h;k++)set(b.cx+k,z);};
    const seen=new Set(),st=[rooms[ri(0,rooms.length-1)]];seen.add(st[0].i);
    while(st.length){const a=st[st.length-1],ns=[[1,0],[-1,0],[0,1],[0,-1]].map(q=>[a.c+q[0],a.r+q[1]]).filter(q=>q[0]>=0&&q[1]>=0&&q[0]<AB.COLS&&q[1]<AB.ROWS&&!seen.has(id(q[0],q[1])));
      if(!ns.length){st.pop();continue;}const q=ns[Math.floor(R()*ns.length)],b=rooms[id(q[0],q[1])];seen.add(b.i);link(a,b);st.push(b);}
    for(let k=0;k<2;k++){const a=rooms[ri(0,rooms.length-1)],dir=R()<.5?[1,0]:[0,1],c=a.c+dir[0],r=a.r+dir[1];if(c<AB.COLS&&r<AB.ROWS)link(a,rooms[id(c,r)]);}
    /* Start und Strudel: der Strudel liegt im Raum, der am weitesten weg ist */
    const start=rooms[ri(0,rooms.length-1)],dist=rooms.map(()=>-1),q=[start.i];dist[start.i]=0;
    while(q.length){const i=q.shift();for(const j of rooms[i].nb)if(dist[j]<0){dist[j]=dist[i]+1;q.push(j);}}
    let exit=start;for(const rm of rooms)if(dist[rm.i]>dist[exit.i]||(dist[rm.i]===dist[exit.i]&&R()<.4))exit=rm;
    /* Hindernisse: alle Nicht-Boden-Felder als Rechtecke zusammengefasst */
    const rects=[],used=new Uint8Array(GWb*GHb);
    for(let z=0;z<GHb;z++)for(let x=0;x<GWb;x++){if(at(x,z)||used[z*GWb+x])continue;
      let x1=x;while(x1+1<GWb&&!at(x1+1,z)&&!used[z*GWb+x1+1])x1++;
      let z1=z;ext:while(z1+1<GHb){for(let xx=x;xx<=x1;xx++)if(at(xx,z1+1)||used[(z1+1)*GWb+xx])break ext;z1++;}
      for(let zz=z;zz<=z1;zz++)for(let xx=x;xx<=x1;xx++)used[zz*GWb+xx]=1;
      rects.push({x0:AB.X0+x,z0:AB.Z0+z,x1:AB.X0+x1+1,z1:AB.Z0+z1+1});}
    const walls=[];for(let z=0;z<GHb;z++)for(let x=0;x<GWb;x++){if(at(x,z))continue;let nb=false;for(let dz=-1;dz<=1&&!nb;dz++)for(let dx=-1;dx<=1;dx++)if(at(x+dx,z+dz)){nb=true;break;}if(nb)walls.push([AB.X0+x,AB.Z0+z,R()]);}
    const W=v=>({x:AB.X0+v.x,z:AB.Z0+v.z}),rc=rm=>({x:AB.X0+rm.cx+.5,z:AB.Z0+rm.cz+.5});
    const others=rooms.filter(rm=>rm!==start&&rm!==exit),guard=depth%5===0;
    const pick=()=>others[Math.floor(R()*others.length)];
    const inRoom=(rm,m)=>({x:AB.X0+rm.x+m+R()*(rm.w-2*m),z:AB.Z0+rm.z+m+R()*(rm.h-2*m)});
    const plants=[];for(let k=0;k<(depth>=10?1:2)+(R()<.5?1:0);k++){const p=inRoom(pick(),1.5);plants.push({x:p.x,z:p.z,cd:0});}
    const clamRm=pick(),clam=Object.assign(inRoom(clamRm,1.5),{open:false});
    const types=Object.keys(ZK).filter(k=>ZK[k].from<=depth),spawns=[];
    const n=COUNT(depth);for(let k=0;k<n;k++){const rm=guard?pick():(R()<.25?exit:pick()),p=inRoom(rm,1.2);spawns.push({x:p.x,z:p.z,k:types[Math.floor(R()*types.length)]});}
    const deco=[];for(const rm of rooms){const m=2+ri(0,3);for(let k=0;k<m;k++){const p=inRoom(rm,.8);deco.push([p.x,p.z,ri(0,3),R()]);}}
    const sx=rc(start),ex=rc(exit);
    return{depth,rooms,start,exit,fl,at,rects,walls,plants,clam,spawns,deco,guard,
      startP:{x:sx.x,z:sx.z,yaw:Math.atan2(ex.x-sx.x,-(ex.z-sx.z))},exitP:ex,leaveP:{x:sx.x-2.2,z:sx.z},
      exitBox:{x0:AB.X0+exit.x,z0:AB.Z0+exit.z,x1:AB.X0+exit.x+exit.w,z1:AB.Z0+exit.z+exit.h}};
  }
  L=genLevel(1,12345);G.WORLDS[idxA].spawn=L.startP;

  /* ================= Zombie-Typen ================= */
  const eyeFace=(eye,extra)=>(mesh,b,s,al)=>{const bx=(x0,y0,z0,x1,y1,z1,c)=>mesh.box(b,x0*s,y0*s,z0*s,x1*s,y1*s,z1*s,c,al);
    bx(-.2,1.72,.26,-.06,1.86,.285,eye);bx(.06,1.72,.26,.2,1.86,.285,eye);bx(-.13,1.56,.26,.13,1.61,.275,[.05,.03,.08]);if(extra)extra(bx);};
  for(const k in ZK){const c=ZK[k];G.ZT[k]={k,name:c.name,hp:1000,dmg:100,roll:3,coins:200,xp:100,speed:c.speed,abyss:true};
    G.ZCOLS[k]=G.ZCOLS[c.look]||{leg:[.16,.26,.36],arm:[.22,.34,.46],body:[.2,.3,.42],head:[.3,.5,.5]};G.ZFACES[k]=G.ZFACES[c.look]||eyeFace([.6,1,1]);}
  G.ZT.AZW={k:'AZW',name:'Abgrund-Wächter',hp:5000,dmg:300,roll:2,coins:0,xp:0,speed:2,size:GUARD.size,abyss:true};
  G.ZCOLS.AZW={leg:[.12,.26,.3],arm:[.16,.34,.38],body:[.14,.3,.36],head:[.2,.42,.44]};
  G.ZFACES.AZW=eyeFace([.4,1,.9],bx=>{bx(-.3,2.02,-.3,.3,2.12,.3,[.9,.5,.6]);for(const x of[-.28,-.06,.16])bx(x,2.12,-.06,x+.12,2.34,.06,[1,.6,.7]);});
  G.ZT.AZE={k:'AZE',name:'Magier-Echo',hp:5000,dmg:300,roll:2,coins:0,xp:0,speed:ECHO.speed,size:2.4,abyss:true};
  G.ZCOLS.AZE=SHADOW;G.ZFACES.AZE=eyeFace([.8,.4,1]);
  G.ZT.AZC={k:'AZC',name:'Schatten-Doppelgänger',hp:500,dmg:100,roll:2,coins:0,xp:0,speed:2.8,size:1.4,abyss:true};
  G.ZCOLS.AZC={leg:[.2,.14,.3],arm:[.3,.2,.42],body:[.26,.17,.36],head:[.32,.22,.44]};G.ZFACES.AZC=eyeFace([.9,.6,1]);
  G.ZT.AZS={k:'AZS',name:'Schildträger',hp:3000,dmg:0,roll:0,coins:0,xp:0,speed:0,size:1.5,abyss:true};
  G.ZCOLS.AZS={leg:[.1,.3,.34],arm:[.12,.4,.46],body:[.1,.36,.42],head:[.16,.5,.56]};
  G.ZFACES.AZS=eyeFace([.3,1,1],bx=>{bx(-.36,1.0,.18,.36,1.45,.24,[.3,.9,1]);});
  G.ZT.AZR={k:'AZR',name:'Tiefenkönig',hp:50000,dmg:500,roll:2,coins:0,xp:0,speed:RAID.speed,size:RAID.size,abyss:true};
  G.ZCOLS.AZR={leg:[.06,.2,.24],arm:[.08,.3,.34],body:[.07,.25,.3],head:[.1,.36,.4]};
  G.ZFACES.AZR=eyeFace([1,.9,.3],bx=>{bx(-.3,2.02,-.3,.3,2.1,.3,[.95,.45,.55]);for(const x of[-.3,-.12,.06,.22])bx(x,2.1,-.04,x+.08,2.34,.04,[1,.55,.65]);
    bx(-.28,1.35,.26,.28,1.52,.3,[.05,.15,.17]);for(const x of[-.22,-.08,.06,.18])bx(x,1.46,.29,x+.05,1.52,.31,[.95,.95,.85]);});
  const pd=()=>Math.max(1,G.damage()/(P.buff>0?2.5:1)/Math.max(.01,MOD.pDmg||1));
  const alive=z=>!!z&&!z.dead&&!(z.dying>0)&&G.zombies.includes(z);
  let tuneT=0;
  function tune(){
    const mh=G.maxHp(),xn=G.xpNeed(),d=R&&R.mode==='abyss'?R.depth:1,df=Math.min(DEPTH.dmgMax,1+DEPTH.dmg*(d-1)),cu=COINU();
    for(const k in ZK){const T=G.ZT[k];T.dmg=Math.round(ZK[k].dmg*mh*df);T.xp=R&&R.mode==='abyss'?Math.max(1,Math.round(KILL_XP*xn)):Math.max(1,Math.round(KILL_XP*.5*xn));
      T.coins=Math.round(cu*COIN.zombie*(1+COIN.depth*(d-1)));}
    G.ZT.AZW.dmg=Math.round(GUARD.dmg*mh*df);G.ZT.AZE.dmg=Math.round(ECHO.melee*mh);G.ZT.AZC.dmg=Math.round(.06*mh);G.ZT.AZR.dmg=Math.round(RAID.melee*mh);
  }
  function spawnZ(k,x,z,hits,extra){const T=G.ZT[k];const zz=G.spawnFree(k,x,z,1,Object.assign({ab:true,aggro:false},extra||{}));
    const hp=Math.max(10,Math.round(hits*pd()));zz.hp=zz.max=hp;zz.home={x,z,count:1,free:true};zz.wx=x;zz.wz=z;return zz;}

  /* ================= Lauf-Zustand ================= */
  let R=null;            // {mode:'abyss'|'echo'|'week'|'raid', from, ...}
  let regen=false,lastWorld=0,back=null,later=[];
  const FX=[];           // Gefahren mit Warnzeichen
  let warnTxt='',warnT=0,darkT=0,pullT=0;

  function canEnter(){
    if(!unlocked())return 'Das Abgrund-Tor ist versiegelt. Besiege zuerst den Schwarzen Magier in Masmia.';
    if(G.state!=='play')return 'x';
    if(here())return 'Du bist schon im Abgrund.';
    const w=G.S.world,W=G.WORLDS[w];
    try{const md=G.shared.modes;if(md&&(md.horde||md.hunt))return 'Beende zuerst den Spielmodus.';}catch(e){}
    if(w===hubIdx())return '';
    if((w<6||(W&&W.main))&&G.inLager(P.x,P.z))return '';
    return 'Das geht nur im Lager oder im Versunkenen Berzom.';
  }
  function go(idx,spawn){const W=G.WORLDS[idx];if(spawn)W.spawn=spawn;regen=true;try{G.travel(idx);}finally{regen=false;}}
  function begin(mode){
    const why=canEnter();if(why){if(why!=='x'){G.toast(why);G.SND.no&&G.SND.no();}return false;}
    const d=D(),S=G.S;d.from=S.world;d.mode=mode;d.seen=true;if(S.maps)for(const i of[idxA,idxE,idxR])S.maps[i]=true;
    R={mode,from:S.world,t:0,kills:0};S.hp=G.maxHp();P.stam=G.stamMax();FX.length=0;later.length=0;
    try{G.shared.album&&G.shared.album.give('ab_tor',true);}catch(e){}
    return true;
  }
  /* ---------- Abgrund ---------- */
  let air=60;
  const airMax=()=>{const u=G.shared.underwater;let m=0;if(u&&u.air&&u.air.max)m=call(()=>+u.air.max()||0,0);return Math.max(AIR.min,m);};
  const finMul=()=>{const u=G.shared.underwater;if(!u||!u.data||!u.AIR)return 1;return call(()=>u.AIR.fin[clamp(u.data().fin|0,0,u.AIR.fin.length-1)]||1,1);};
  function enterAbyss(){if(!begin('abyss'))return false;R.depth=0;R.best=0;D().runs++;air=airMax();floor(1);return true;}
  function floor(n,seed,net){
    R.depth=n;R.kills=0;R.need=0;R.guard=null;R.guardOn=false;R.guardDone=false;R.open=false;R.stompT=rnd(...GUARD.every);
    const sd=seed===undefined?(Math.random()*4294967296)>>>0:seed>>>0;
    L=genLevel(n,sd);L.seed=sd;R.rid=(Math.random()*1e9)|0;syncSig='';
    go(idxA,L.startP);
    tune();
    /* 13.12.: Gast mit Gastgeber im Abgrund: die Zombies kommen vom Gastgeber (eigene würde mp.js ohnehin entfernen) */
    if(!net)for(const s of L.spawns)spawnZ(s.k,s.x,s.z,ZK[s.k].hits*(1+DEPTH.hp*(n-1)));
    R.total=L.spawns.length;R.need=Math.ceil(R.total*NEED);
    if(L.guard)R.need=R.total;   // Wächter-Ebene: der Strudel öffnet sich, wenn der Wächter besiegt ist
    G.banner('Ebene '+n);
    const need=R.need,gd=L.guard;
    later.push([2.2,()=>{if(R&&R.mode==='abyss'&&R.depth===n)G.toast(gd?'Ebene '+n+': Im Raum mit dem Strudel wartet ein Wächter!':'Ebene '+n+'. Besiege '+need+' Zombies, dann öffnet sich der Strudel.');}]);
    if(n===1)later.push([5,()=>{if(R&&R.mode==='abyss')G.toast('Achte auf deine Luft! Blasenpflanzen geben neue Luft.');}]);
  }
  function abyssOpen(){if(!R||R.mode!=='abyss')return false;return L.guard?!!R.guardDone:R.kills>=R.need;}
  function dive(net){
    if(!R||R.mode!=='abyss')return false;
    if(!abyssOpen()){if(net)return false;G.toast(L.guard?(R.guardOn?'Besiege zuerst den Wächter!':'Geh in den Raum mit dem Strudel. Dort wartet der Wächter.'):'Der Strudel ist noch zu. Besiege noch '+(R.need-R.kills)+' Zombie'+(R.need-R.kills>1?'s':'')+'.');G.SND.no&&G.SND.no();return false;}
    /* 13.12.: Gast fragt den Gastgeber, dann tauchen alle zusammen ab (Vorschlag, wie die Treppe im Turm) */
    if(hostHereA()&&!net){asend({a:'act',k:'dive',n:R.depth});G.toast('Alle tauchen zusammen ab.');return true;}
    const n=R.depth,d=D();floorReward(n);R.best=n;
    if(n>d.best)d.best=n;
    air=Math.min(airMax(),air+AIR.next);
    floor(n+1);if(leadHereA()){G.toast('Alle tauchen mit dir ab.');pushA(true);}return true;
  }
  function floorReward(n){
    const d=D(),dk=dayKey();if(d.dayKey!==dk){d.dayKey=dk;d.dayFloors=0;}d.dayFloors++;d.floors++;
    const xpk=FLOOR_XP(n)*(d.dayFloors>DAY_FLOORS?DAY_LATER:1),xp=Math.round(xpk*G.xpNeed()),c=Math.round(COINU()*COIN.floor*(1+COIN.depth*(n-1)));
    const pe=pearlsOk()?PEARL.floor+Math.floor(n/10):0;
    G.addCoins(c);G.gainXp(xp);if(pe)G.mat('perle',pe);
    later.push([.6,()=>G.toast('Ebene '+n+' geschafft! +'+fmt(xp)+' EP, +'+fmt(c)+' Münzen'+(pe?', +'+pe+' Perle'+(pe>1?'n':''):'')+(d.dayFloors>DAY_FLOORS?' (heute schon viele Ebenen: weniger EP)':''))]);
    try{const al=G.shared.album;if(al){if(n>=10)al.give('ab_d10');if(n>=25)al.give('ab_d25');}}catch(e){}
    try{const ps=G.shared.pass;if(ps&&ps.addPoints&&n%5===0)ps.addPoints(1);}catch(e){}
  }
  const pearlsOk=()=>!!G.shared.underwater;
  function record(){
    if(!R||R.mode!=='abyss'||R.recorded)return;R.recorded=true;
    const d=D(),dep=R.depth||0;if(dep<1)return;
    d.board.push({d:dep,t:Math.round(R.t),at:now()});d.board.sort((a,b)=>b.d-a.d||a.t-b.t);if(d.board.length>10)d.board.length=10;
    if(dep>d.best)d.best=dep;
  }
  function openClam(){
    if(!R||R.mode!=='abyss'||L.clam.open)return;L.clam.open=true;
    const n=R.depth,c=Math.round(COINU()*COIN.clam*(1+COIN.depth*(n-1))),pe=pearlsOk()?PEARL.clam+(Math.random()<.3?2:0):0;
    G.addCoins(c);if(pe)G.mat('perle',pe);G.puff(L.clam.x,.6,L.clam.z,[1,.95,.8],18);if(!(G.SND.chest&&G.SND.chest(1)))G.beep(880,.12,'triangle',.05,400);
    G.toast('Schatzmuschel: +'+fmt(c)+' Münzen'+(pe?', +'+pe+' Perlen':'')+'.');
    if(Math.random()<.15&&G.shared.scrolls)G.dropItem(L.clam.x,L.clam.z,{k:'scroll',kind:['xp','loot','gold'][Math.floor(Math.random()*3)]});
  }
  function guardSpawn(){
    if(R.guardOn||R.guardDone)return;R.guardOn=true;
    const e=L.exitP,n=R.depth,nm=GUARD_NAMES[(n/5-1)%GUARD_NAMES.length|0];
    const z=spawnZ('AZW',e.x+2,e.z,GUARD.hits*(1+DEPTH.hp*(n-1)),{abGuard:true,aggro:true});z.t=Object.assign({},G.ZT.AZW,{name:nm});R.guard=z;
    G.banner(nm+'!');G.toast('Der '+nm+' bewacht den Strudel. Pass auf seinen roten Stampfkreis auf!');G.noise(1,.2,120);
  }
  /* ---------- Schattenhalle: Echo und Wochen-Herausforderung ---------- */
  function enterEcho(){if(!begin('echo'))return false;R.echo=echoIdx();R.boss=null;R.phase=1;R.tt=3;R.appear=3;go(idxE,HALL.spawn);
    const e=ECHOS[R.echo];G.banner('Echo von '+e.name);later.push([1.2,()=>G.toast('Ein Schatten formt sich. Das Echo von '+e.name+' kommt!')]);return true;}
  function enterWeek(){
    const r=RULES[ruleIdx()];
    if(r.id==='bow'&&G.S.bow<0){G.toast('Diese Woche brauchst du einen Bogen. Kauf dir einen im Shop.');return false;}
    if(!begin('week'))return false;R.rule=ruleIdx();R.left=r.t;R.n=r.n;R.spawnT=2;R.streak=0;R.bestStreak=0;R.lastHp=G.S.hp;R.go=3;
    if(r.id==='bow'&&G.S.arrows[0]<60){G.S.arrows[0]=60;G.resetSig&&G.resetSig();}
    go(idxE,HALL.spawn);G.banner(r.name);later.push([1,()=>G.toast(r.txt+' Ziel: '+r.n+' Zombies in '+mmss(r.t)+'.')]);return true;}
  /* ---------- Raid ---------- */
  function enterRaid(){if(!begin('raid'))return false;raidInit();go(idxR,RA.spawn);later.push([1.5,()=>G.toast('Geh durch das Tor. Der Tiefenkönig wartet. Allein geht es, zusammen geht es schneller.')]);return true;}
  function raidInit(){R.phase=0;R.boss=null;R.tt=3;R.shield=false;R.stun=0;R.bearers=[];R.sumT=12;R.started=false;R.warnT=0;}

  /* ---------- Verlassen ---------- */
  function home(from,camp){
    const to=G.WORLDS[from]&&!mine(from)?from:0;
    if(G.S.world!==to)go(to);
    if(camp||!(G.WORLDS[to]&&G.WORLDS[to].uw)){const Lg=G.LAGER_SPAWN;P.x=Lg.x;P.z=Lg.z;P.y=0;P.vy=0;P.yaw=Lg.yaw;P.pitch=0;P.kx=P.kz=0;}
    P.protect=Math.max(P.protect,3);
  }
  function endRun(){const r=R;R=null;FX.length=0;darkT=pullT=0;warnTxt='';const d=D();d.mode='';return r;}
  function leave(){
    if(!R&&!here())return false;
    const r=R;if(r&&r.mode==='abyss')record();
    const from=r?r.from:D().from;endRun();home(from,false);
    if(r&&r.mode==='abyss')later.push([2.4,()=>G.toast('Du bist aufgetaucht. Erreichte Ebene: '+(r.depth||0)+'. Beste Ebene: '+D().best+'.')]);
    G.save();return true;
  }
  let quitT=0;
  function askLeave(){
    if(!R)return leave();
    const done=(R.mode==='echo'&&R.won)||(R.mode==='week'&&R.over)||(R.mode==='raid'&&R.won);
    if(done||quitT>0){quitT=0;return leave();}
    quitT=4;G.toast('Wirklich gehen? '+(G.touch?'Tipp':'Klick')+' noch einmal.');G.SND.no&&G.SND.no();return false;
  }

  /* ================= Belohnungen ================= */
  function reward(kind,mul){
    const w=wk(),first=!w[kind],f=first?1:EP.again/EP[kind],cf=first?1:COIN.again,pf=first?1:PEARL.again;
    const xp=Math.round(EP[kind]*f*(mul||1)*G.xpNeed()),c=Math.round(COINU()*COIN[kind]*cf),pe=pearlsOk()?Math.round(PEARL[kind]*pf):0;
    w[kind]=true;G.addCoins(c);G.gainXp(xp);if(pe)G.mat('perle',pe);
    try{const ps=G.shared.pass;if(ps&&ps.addPoints)ps.addPoints(first?3:1);}catch(e){}
    G.save();return{xp,c,pe,first};
  }
  const rwTxt=r=>'+'+fmt(r.xp)+' EP, +'+fmt(r.c)+' Münzen'+(r.pe?', +'+r.pe+' Perlen':'')+(r.first?'':' (diese Woche schon geschafft: kleine Belohnung)');

  /* ================= Gefahren mit Warnzeichen ================= */
  const canHurt=()=>G.state==='play'&&P.inv<=0&&P.protect<=0&&!G.inLager(P.x,P.z);
  function hurtP(frac,x,z,txt){if(!canHurt())return false;const r=G.damagePlayer(frac*G.maxHp(),true,{x,z,ab:true});if(r!==0&&txt)G.floatText(P.x,P.y+2.2,P.z,txt,'dmg');
    if(x!==undefined){const dx=P.x-x,dz=P.z-z,l=hyp(dx,dz)||1;P.kx+=dx/l*7;P.kz+=dz/l*7;}if(G.shared.feel&&G.shared.feel.kick)try{G.shared.feel.kick(.5);}catch(e){}return true;}
  const fxCircle=(x,z,r,warn,dmg,txt)=>FX.push({k:'c',x,z,r,warn,dmg,t:0,txt:txt||'Autsch!'});
  const fxLane=(x,z,dx,dz,len,w,warn,dmg,dash)=>FX.push({k:'l',x,z,dx,dz,len,w,warn,dmg,t:0,dash});
  const fxRing=(x,z,warn,dmg,v,max)=>FX.push({k:'r',x,z,warn,dmg,v,max,t:0,r:0,hit:false});
  const fxOrb=(x,y,z,vx,vz,dmg)=>FX.push({k:'o',x,y,z,vx,vz,dmg,t:0,life:4});
  const fxBox=(x0,z0,x1,z1,warn,dmg)=>FX.push({k:'b',x0,z0,x1,z1,warn,dmg,t:0});
  function warn(t,s){warnTxt=t;warnT=s||1.5;}
  function segDist(px,pz,f){const t=clamp(((px-f.x)*f.dx+(pz-f.z)*f.dz),0,f.len),qx=f.x+f.dx*t,qz=f.z+f.dz*t;return hyp(px-qx,pz-qz);}
  function updFx(dt){
    for(let i=FX.length-1;i>=0;i--){const f=FX[i];f.t+=dt;let done=false;
      if(f.k==='c'){if(f.t>=f.warn){if(hyp(P.x-f.x,P.z-f.z)<f.r)hurtP(f.dmg,f.x,f.z,f.txt);G.puff(f.x,.4,f.z,[.6,.3,.9],10);done=true;}}
      else if(f.k==='b'){if(f.t>=f.warn){if(P.x>f.x0&&P.x<f.x1&&P.z>f.z0&&P.z<f.z1)hurtP(f.dmg,undefined,undefined,'Flut!');done=true;G.noise(.6,.15,300);}}
      else if(f.k==='l'){if(f.t>=f.warn&&!f.fired){f.fired=true;if(segDist(P.x,P.z,f)<f.w/2+.3)hurtP(f.dmg,P.x-f.dx,P.z-f.dz,'Sturm!');if(f.dash&&alive(f.dash)){f.dash.dashTo={x:f.x+f.dx*f.len,z:f.z+f.dz*f.len,t:.45};}}if(f.t>=f.warn+.4)done=true;}
      else if(f.k==='r'){if(f.t>=f.warn){f.r=(f.t-f.warn)*f.v;if(!f.hit&&Math.abs(hyp(P.x-f.x,P.z-f.z)-f.r)<.7&&P.y<.45){f.hit=true;hurtP(f.dmg,f.x,f.z,'Welle!');}if(f.r>f.max)done=true;}}
      else if(f.k==='o'){f.x+=f.vx*dt;f.z+=f.vz*dt;if(hyp(P.x-f.x,P.z-f.z)<.75&&f.y>P.y-.2&&f.y<P.y+2.2){hurtP(f.dmg,f.x-f.vx,f.z-f.vz,'Schattenkugel!');done=true;}
        if(f.t>f.life)done=true;else for(const s of G.solids){if(s.dead||s.zOnly||s.sp)continue;if(f.x>s.x0&&f.x<s.x1&&f.z>s.z0&&f.z<s.z1&&f.y<s.top){done=true;break;}}
        if(done)G.puff(f.x,f.y,f.z,[.6,.3,.9],6);}
      if(done)FX.splice(i,1);if(G.state!=='play')return;}
  }
  /* Ziel-Spieler auf diesem Gerät: Gefahren zielen immer auf dich (Mitspieler sehen ihre eigenen) */
  function trick(z,k,lvl){
    const sp=lvl||1,dx=P.x-z.x,dz=P.z-z.z,l=hyp(dx,dz)||1,s=z.t.size||1;
    if(k==='circle'){const n=2+sp;for(let i=0;i<n;i++){const a=Math.random()*TAU,r=i?rnd(1.5,5):0;fxCircle(P.x+Math.cos(a)*r,P.z+Math.sin(a)*r,2.4,1.4,.16);}warn('Rote Kreise! Lauf raus!',1.4);}
    else if(k==='ring'){fxRing(z.x,z.z,1.1,.18,8.5,26);warn('Welle! Spring drüber!',1.6);G.beep(180,.4,'sawtooth',.05,-80);}
    else if(k==='lane'){fxLane(z.x,z.z,dx/l,dz/l,18,2.4,1.2,.22,z);z.abHold=1.7;warn('Sturm! Geh zur Seite!',1.2);}
    else if(k==='orbs'){const n=2+sp,base=Math.atan2(dx,dz);for(let i=0;i<n;i++){const a=base+(i-(n-1)/2)*.28;fxOrb(z.x,1.2*Math.min(1.6,s*.6),z.z,Math.sin(a)*8,Math.cos(a)*8,.12);}G.beep(520,.2,'square',.04,-300);}
    else if(k==='dark'){darkT=5;warn('Finsternis! Pass gut auf!',1.6);G.noise(.8,.12,200);}
    else if(k==='pull'){pullT=3.2;pullAt=z;warn('Schattensog! Lauf weg vom Boss!',1.6);}
    else if(k==='summon'){if(NET_guest())return;for(let i=0;i<1+sp;i++){const a=Math.random()*TAU,x=z.x+Math.cos(a)*3,zz=z.z+Math.sin(a)*3;spawnZ(i%2?'AZ3':'AZ1',x,zz,2.2,{aggro:true,col:SHADOW});G.puff(x,1,zz,[.4,.2,.6],12);}warn('Schatten kommen!',1.2);}
    else if(k==='clones'){if(NET_guest())return;for(let i=0;i<2;i++){const a=Math.random()*TAU,x=z.x+Math.cos(a)*3.5,zz=z.z+Math.sin(a)*3.5;spawnZ('AZC',x,zz,3,{aggro:true,abClone:true});G.puff(x,1.4,zz,[.5,.3,.8],14);}warn('Doppelgänger! Nur der echte hat einen Schatten.',2);}
    else if(k==='stomp'){fxCircle(z.x,z.z,GUARD.r+s*.6,1.6,.25,'Stampf!');warn('Er stampft! Raus aus dem Kreis!',1.6);}
    else if(k==='rocks'){for(let i=0;i<3;i++){const a=Math.random()*TAU,r=i?rnd(2,5):0;fxCircle(P.x+Math.cos(a)*r,P.z+Math.sin(a)*r,2.6,1.4,.18,'Felsbrocken!');}warn('Felsbrocken fallen!',1.4);}
    else if(k==='flood'){const north=Math.random()<.5;if(north)fxBox(RA.x0,RA.z0,RA.x1,RA.cz,2.2,.3);else fxBox(RA.x0,RA.cz,RA.x1,RA.z1,2.2,.3);warn('Flut im '+(north?'Norden':'Süden')+'! Lauf auf die andere Seite!',2.2);G.noise(1.2,.12,180);}
  }
  let pullAt=null;
  const NET_guest=()=>!!(G.NET&&G.NET.guest);

  /* ================= Hindernisse, Dinge zum Benutzen ================= */
  const IT_EXIT={id:'abExit',x:-999,z:-999,r:3,txt:'',tt:'',use(){dive();}};
  const IT_LEAVE={id:'abLeave',x:-999,z:-999,r:2.6,txt:'Rechtsklick: Auftauchen (Abgrund verlassen)',tt:'Antippen: Auftauchen',use(){askLeave();}};
  const IT_CLAM={id:'abClam',x:-999,z:-999,r:2.4,txt:'Rechtsklick: Schatzmuschel öffnen',tt:'Antippen: Schatzmuschel',use(){openClam();}};
  const IT_HALL={id:'abHall',x:HALL.spawn.x-2.5,z:HALL.spawn.z,r:2.6,txt:'Rechtsklick: Schattenhalle verlassen',tt:'Antippen: Halle verlassen',use(){askLeave();}};
  const IT_RAIDX={id:'abRaidX',x:RA.exit.x,z:RA.exit.z,r:2.6,txt:'Rechtsklick: Raid verlassen',tt:'Antippen: Raid verlassen',use(){askLeave();}};
  const IT_GATE={id:'abGate',x:-999,z:-999,r:3.2,txt:'Rechtsklick: Abgrund-Tor',tt:'Antippen: Abgrund-Tor',use(){menu();}};
  let gate=null;
  const GATE_CANDS=[[42,76],[46,77],[40,62],[50,76],[54,74],[40,48]];
  HOOK.solids.push((add,world)=>{
    if(world===idxA&&L){for(const r of L.rects)add(r.x0,r.z0,r.x1,r.z1,3.2,{opaque:true});add(L.leaveP.x-.35,L.leaveP.z-.35,L.leaveP.x+.35,L.leaveP.z+.35,1.6);return;}
    if(world===idxE){const h=HALL;add(h.x0-2,h.z0-2,h.x1+2,h.z0,4,{opaque:true});add(h.x0-2,h.z1,h.x1+2,h.z1+2,4,{opaque:true});add(h.x0-2,h.z0,h.x0,h.z1,4,{opaque:true});add(h.x1,h.z0,h.x1+2,h.z1,4,{opaque:true});
      for(const p of hallPillars())add(p[0]-1,p[1]-1,p[0]+1,p[1]+1,4,{opaque:true});return;}
    if(world===idxR){add(RA.x0-2,RA.z0-2,RA.x1+2,RA.z0,4,{opaque:true});add(RA.x1,RA.z0,RA.x1+2,80,4,{opaque:true});add(26,RA.z0-2,RA.x0,52,4,{opaque:true});
      for(const p of raidPillars())add(p[0]-.9,p[1]-.9,p[0]+.9,p[1]+.9,4,{opaque:true});return;}
    gate=null;IT_GATE.x=IT_GATE.z=-999;
    if(world===hubIdx()){
      for(const c of GATE_CANDS){const x=c[0],z=c[1];if(G.inLager(x,z)||G.tileAt(x,z)==='W'||G.tileAt(x+2,z)==='W'||G.tileAt(x-2,z)==='W')continue;
        let ok=true;for(const s of G.solids){if(s.dead)continue;if(G.distBox(x,z,s)<3.2){ok=false;break;}}if(!ok)continue;gate={x,z};break;}
      if(!gate)gate={x:GATE_CANDS[0][0],z:GATE_CANDS[0][1]};
      add(gate.x-1.9,gate.z-.4,gate.x-1.2,gate.z+.4,4.4,{opaque:true});add(gate.x+1.2,gate.z-.4,gate.x+1.9,gate.z+.4,4.4,{opaque:true});
      IT_GATE.x=gate.x;IT_GATE.z=gate.z+1.2;
    }
  });
  const hallPillars=()=>[[HALL.cx-12,HALL.cz-9],[HALL.cx+12,HALL.cz-9],[HALL.cx-12,HALL.cz+9],[HALL.cx+12,HALL.cz+9]];
  const raidPillars=()=>[[RA.cx-14,RA.cz-8],[RA.cx+14,RA.cz-8],[RA.cx-14,RA.cz+8],[RA.cx+14,RA.cz+8]];
  HOOK.interact.push(w=>{
    if(w===idxA){if(L){IT_LEAVE.x=L.leaveP.x;IT_LEAVE.z=L.leaveP.z;IT_EXIT.x=L.exitP.x;IT_EXIT.z=L.exitP.z;IT_CLAM.x=L.clam.x;IT_CLAM.z=L.clam.z;}return[IT_EXIT,IT_LEAVE,IT_CLAM];}
    if(w===idxE)return[IT_HALL];if(w===idxR)return[IT_RAIDX];
    if(w===hubIdx())return[IT_GATE];
    return[];
  });
  function texts(){
    const o=abyssOpen();IT_EXIT.txt='Rechtsklick: '+(o?'Abtauchen zur nächsten Ebene':'Strudel (noch zu)');IT_EXIT.tt='Antippen: '+(o?'Abtauchen':'Strudel (zu)');
    if(L&&L.clam.open){IT_CLAM.x=IT_CLAM.z=-999;}
    const a=quitT>0?'Wirklich gehen':null;
    IT_LEAVE.txt='Rechtsklick: '+(a||'Auftauchen (Abgrund verlassen)');IT_LEAVE.tt='Antippen: '+(a||'Auftauchen');
    IT_HALL.txt='Rechtsklick: '+(a||'Schattenhalle verlassen');IT_HALL.tt='Antippen: '+(a||'Halle verlassen');
    IT_RAIDX.txt='Rechtsklick: '+(a||'Raid verlassen');IT_RAIDX.tt='Antippen: '+(a||'Raid verlassen');
    IT_GATE.txt=unlocked()?'Rechtsklick: Abgrund-Tor öffnen':'Rechtsklick: Abgrund-Tor (versiegelt)';IT_GATE.tt=unlocked()?'Antippen: Abgrund-Tor':'Antippen: Abgrund-Tor (zu)';
  }

  /* ================= Hauptschleife ================= */
  HOOK.update.push(dt=>{
    for(let i=0;i<later.length;i++){const l=later[i];l[0]-=dt;if(l[0]<=0){later.splice(i--,1);try{l[1]();}catch(e){err(e);}}}
    if(G.state==='menu')return;
    if(warnT>0){warnT-=dt;if(warnT<=0)warnTxt='';}
    if(quitT>0)quitT-=dt;
    const w=G.S.world;
    texts();
    if(!mine(w))return;
    /* Aussehen (auch in der Pause) */
    if(w===idxA){MOD.sky[0]=.03;MOD.sky[1]=.1;MOD.sky[2]=.18;MOD.light[0]*=.55;MOD.light[1]*=.78;MOD.light[2]*=1.05;MOD.fog[0]=Math.min(MOD.fog[0],5);MOD.fog[1]=Math.min(MOD.fog[1],36);}
    else if(w===idxE){MOD.sky[0]=.06;MOD.sky[1]=.03;MOD.sky[2]=.1;MOD.light[0]*=.92;MOD.light[1]*=.8;MOD.light[2]*=1.08;MOD.fog[0]=Math.min(MOD.fog[0],16);MOD.fog[1]=Math.min(MOD.fog[1],80);}
    else{MOD.sky[0]=.04;MOD.sky[1]=.12;MOD.sky[2]=.16;MOD.light[0]*=.62;MOD.light[1]*=.85;MOD.light[2]*=.95;MOD.fog[0]=Math.min(MOD.fog[0],16);MOD.fog[1]=Math.min(MOD.fog[1],80);}
    if(darkT>0){MOD.fog[0]=Math.min(MOD.fog[0],1.5);MOD.fog[1]=Math.min(MOD.fog[1],9);for(let i=0;i<3;i++){MOD.light[i]*=.5;MOD.sky[i]*=.3;}}
    if(R&&R.mode==='week'&&RULES[R.rule].id==='dark'){MOD.fog[0]=Math.min(MOD.fog[0],2);MOD.fog[1]=Math.min(MOD.fog[1],13);for(let i=0;i<3;i++)MOD.light[i]*=.7;}
    if(G.state!=='play')return;
    weatherCtl();
    if(!R&&!regen)adopt(w);
    if(!R)return;
    R.t+=dt;
    if(darkT>0)darkT-=dt;
    tuneT-=dt;if(tuneT<=0){tuneT=1;try{tune();}catch(e){err(e);}}
    /* fremde Zombies (Skelette, Schreier …) gehören nicht hierher */
    for(const z of G.zombies)if(!z.ab&&!z.net&&!(z.dying>0))z.dead=true;
    if(pullT>0){pullT-=dt;if(alive(pullAt)||(pullAt&&pullAt.net)){const dx=pullAt.x-P.x,dz=pullAt.z-P.z,l=hyp(dx,dz)||1;P.kx+=dx/l*14*dt*6;P.kz+=dz/l*14*dt*6;
      if(l<2.6+(pullAt.t.size||1)*.4){R.pullHit=(R.pullHit||0)+dt;if(R.pullHit>=.5){R.pullHit=0;hurtP(.06,pullAt.x,pullAt.z,'Sog!');}}}}
    updFx(dt);if(G.state!=='play')return;
    for(const z of G.zombies){if(!z.dashTo||!alive(z))continue;const q=z.dashTo,k=Math.min(1,dt/Math.max(.01,q.t));z.x+=(q.x-z.x)*k;z.z+=(q.z-z.z)*k;q.t-=dt;G.collide(z,.6,true);
      if(hyp(P.x-z.x,P.z-z.z)<1.6+(z.t.size||1)*.3&&!z.dashHit){z.dashHit=true;hurtP(.18,z.x,z.z,'Sturm!');}if(q.t<=0){z.dashTo=null;z.dashHit=false;}}
    for(const z of G.zombies){if(z.abHold>0){z.abHold-=dt;z.frozen=Math.max(z.frozen,.05);}}
    if(R.mode==='abyss'){netTickA(dt);tickAbyss(dt);}else if(R.mode==='echo')tickEcho(dt);else if(R.mode==='week')tickWeek(dt);else if(R.mode==='raid')tickRaid(dt);
  });
  let forced=false;
  function weatherCtl(){const w=G.shared.weather;if(!w)return;try{if(w.kind!=='sonnig')w.set('sonnig',true);if(w.left<120)w.left=600;forced=true;}catch(e){}}
  /* Jemand kommt ohne Tor in eine Abgrund-Welt (zum Beispiel ein Mitspieler im Raid oder nach einem Test): Zustand anlegen */
  function adopt(w){
    const from=mine(lastWorld)?D().from:lastWorld;
    if(w===idxR){R={mode:'raid',from,t:0,kills:0};raidInit();D().from=from;D().mode='raid';return;}
    if(w===idxE){R={mode:'echo',from,t:0,kills:0,echo:echoIdx(),boss:null,phase:1,tt:3,appear:2};D().from=from;D().mode='echo';return;}
    if(w===idxA){R={mode:'abyss',from,t:0,kills:0,depth:0};D().from=from;D().mode='abyss';air=airMax();floor(1);}
  }

  /* ---------- Abgrund ---------- */
  function tickAbyss(dt){
    /* Schwimmen und Luft */
    MOD.pSpeed*=AIR.swim*finMul();
    const g=Math.max(0,G.groundAt(P.x,P.z));
    if(P.y>=g-.02){const up=G.keys.Space&&P.root<=0;const vt=up?AIR.up:(P.y>g+.01?-AIR.sink:0);P.ground=P.y<=g+.01&&!up;P.vy=vt+20*dt;}
    if(P.y>AIR.top){P.y=AIR.top;if(P.vy>20*dt)P.vy=20*dt;}
    air-=dt;
    if(air<=0){air=0;R.noAir=(R.noAir||0)+dt;if(R.noAir>=1){R.noAir-=1;G.damagePlayer(G.maxHp()*AIR.hurt,true);G.floatText(P.x,P.y+2.2,P.z,'Keine Luft!','dmg');warn('Keine Luft! Schnell zu einer Blasenpflanze!',1.2);if(G.state!=='play')return;}}
    else{R.noAir=0;if(air<airMax()*AIR.warn){R.beep=(R.beep||0)-dt;if(R.beep<=0){R.beep=2.2;G.beep(520,.1,'sine',.04,-200);}}}
    for(const p of L.plants){if(p.cd>0){p.cd-=dt;continue;}if(hyp(P.x-p.x,P.z-p.z)<1.5){p.cd=AIR.plantCd;air=Math.min(airMax(),air+AIR.plant);G.floatText(P.x,P.y+2,P.z,'+'+AIR.plant+' s Luft','gain');G.beep(700,.12,'sine',.04,500);G.puff(p.x,1,p.z,[.8,.95,1],12);}}
    /* Wächter */
    if(hostHereA()){if(R.guardOn&&!alive(R.guard))R.guard=G.zombies.find(z=>z.net&&z.t&&z.t.k==='AZW'&&!z.dead&&!(z.dying>0))||null;}
    else if(L.guard&&!R.guardOn&&!R.guardDone){const b=L.exitBox;if(bodiesA().some(q=>q.x>b.x0&&q.x<b.x1&&q.z>b.z0&&q.z<b.z1))guardSpawn();}
    if(R.guardOn&&alive(R.guard)){const z=R.guard;R.stompT-=dt;if(R.stompT<=0&&hyp(P.x-z.x,P.z-z.z)<14){R.stompT=rnd(...GUARD.every);trick(z,'stomp');z.abHold=GUARD.warn;}}
  }
  /* ================= 13.12.: Mehrspieler im Abgrund (Kanal 'aby') =================
     Vorher hatte jedes Gerät seine eigene, zufällige Ebene. Die eigenen Zombies des Gasts entfernt mp.js, die des
     Gastgebers zählten beim Gast nicht: der Strudel ging beim Gast nie auf. Jetzt: der Gastgeber schickt Ebene, Bauplan
     (seed), Kills und Wächter. Der Gast baut dieselbe Ebene, sein Strudel folgt dem Gastgeber, Abtauchen bringt alle mit.
     Belohnungen (Ebene, Wächter) gibt sich jedes Gerät selbst. Gastgeber weg: der Strudel geht für den Gast auf. */
  const ACH='aby';
  const roleA=()=>{try{const m=G.shared.mp;return m&&m.role||null;}catch(e){return null;}};
  const hostHereA=()=>!!(G.NET&&G.NET.guest)&&G.S.world===idxA;
  const leadHereA=()=>roleA()==='host'&&G.S.world===idxA&&!!(G.NET&&G.NET.remotes&&G.NET.remotes.length);
  function asend(d,latest){try{const m=G.shared.mp;if(m&&m.role&&m.send)m.send(ACH,d,latest?{latest:true}:undefined);}catch(e){}}
  const bodiesA=()=>{const o=[{x:P.x,z:P.z}];try{if(roleA()==='host'&&G.NET&&G.NET.remotes)for(const r of G.NET.remotes)if(r&&r.alive!==false)o.push({x:r.x,z:r.z});}catch(e){}return o;};
  let syncSig='',syncAgeA=0,syncTA=0,helloA=0,netA=null;   // netA: was der Gast zuletzt vom Gastgeber übernommen hat
  function snapA(){return{a:'st',d:R.depth,sd:L.seed>>>0,rid:R.rid,k:R.kills,n:R.need,go:R.guardOn?1:0,gd:R.guardDone?1:0};}
  function pushA(force){
    if(!R||R.mode!=='abyss'||!L||!leadHereA())return;const st=snapA(),sig=JSON.stringify(st);
    if(!force&&sig===syncSig&&syncAgeA<1.5)return;syncSig=sig;syncAgeA=0;asend(st,!force);
  }
  G.mpChans=G.mpChans||{};
  G.mpChans[ACH]=(d,from)=>{try{agot(d,from|0);}catch(e){err(e);}};
  function agot(d,from){
    if(!d||!R||R.mode!=='abyss'||G.S.world!==idxA)return;
    if(roleA()==='host'){
      if(d.a==='hello'){pushA(true);return;}
      if(d.a==='act'&&d.k==='dive'&&(d.n|0)===R.depth){if(!dive(true))pushA(true);}
      return;}
    if(d.a==='st'&&hostHereA())applyA(d);
  }
  function applyA(d){
    const n=Math.max(1,d.d|0),sd=d.sd>>>0;
    if(!netA||netA.rid!==d.rid||R.depth!==n||!L||L.seed!==sd){
      /* eine Ebene tiefer, die ich mit dem Gastgeber zusammen hatte: auch für mich geschafft */
      if(netA&&n===netA.d+1&&R.depth===netA.d){const dd=D();floorReward(netA.d);R.best=netA.d;if(netA.d>dd.best)dd.best=netA.d;air=Math.min(airMax(),air+AIR.next);}
      for(const z of G.zombies)if(z.ab&&!z.net)z.dead=true;
      floor(n,sd,true);R.synced=true;}
    const was=netA;netA={rid:d.rid,d:n};R.synced=true;R.syncT=0;
    R.need=d.n|0;const k=d.k|0;if(k>=R.need&&R.kills<R.need&&!L.guard&&was){G.banner('Der Strudel ist offen!');G.beep(660,.25,'sine',.05,300);}
    R.kills=k;R.total=L.spawns.length;
    if(d.go&&!R.guardOn&&!R.guardDone){R.guardOn=true;const nm=GUARD_NAMES[(n/5-1)%GUARD_NAMES.length|0];G.banner(nm+'!');G.toast('Der '+nm+' bewacht den Strudel. Pass auf seinen roten Stampfkreis auf!');}
    if(d.gd&&!R.guardDone){if(was&&was.rid===d.rid)guardReward();else{R.guardDone=true;R.guardOn=false;}}   // später gekommen: Strudel offen, aber keine Wächter-Belohnung
  }
  function netTickA(dt){
    if(!R||R.mode!=='abyss')return;
    if(hostHereA()){helloA-=dt;R.syncT=(R.syncT||0)+dt;if((!R.synced||R.syncT>4)&&helloA<=0){helloA=2;asend({a:'hello'});}return;}
    if(R.synced){R.synced=false;netA=null;
      /* Gastgeber weg: niemand bleibt eingesperrt, der Strudel geht für mich auf */
      if(!abyssOpen()){R.kills=Math.max(R.kills,R.need);if(L.guard&&!R.guardDone){R.guardOn=false;R.guardDone=true;}}
      G.toast('Der Gastgeber ist nicht mehr im Abgrund. Der Strudel ist für dich offen.');}
    if(leadHereA()){syncTA+=dt;syncAgeA+=dt;if(syncTA>=.2){syncTA=0;pushA(false);}}
  }
  /* 13.12.: auch wenn beim Gastgeber ein Fenster offen ist (HOOK.update ruht), geht der Stand weiter an die Gäste (mods/mp.js ruft G.mpIdle) */
  (G.mpIdle=G.mpIdle||[]).push(dt=>{try{if(R&&R.mode==='abyss'&&leadHereA()){syncTA+=dt;syncAgeA+=dt;if(syncTA>=.2){syncTA=0;pushA(false);}}}catch(e){console.error('Mod-Fehler',e);}});
  /* ---------- Echo ---------- */
  function tickEcho(dt){
    const e=ECHOS[R.echo];
    if(!R.boss&&!R.won){R.appear-=dt;if(R.appear<=0){R.appear=1e9;spawnEcho();}return;}
    const z=R.boss;if(!alive(z))return;
    const f=z.hp/z.max,ph=f>.66?1:f>.33?2:3;
    if(ph>R.phase){R.phase=ph;z.speed=ECHO.speed*(1+.15*(ph-1));G.banner('Phase '+ph+'!');warn('Das Echo wird wütend!',1.6);
      const a=Math.random()*TAU;z.x=HALL.cx+Math.cos(a)*8;z.z=HALL.cz+Math.sin(a)*8;G.puff(z.x,1.5,z.z,[.4,.2,.6],30);trick(z,'summon',ph-1);R.tt=2;}
    R.tt-=dt;if(R.tt<=0){const ts=e.tricks,k=ts[Math.floor(Math.random()*ts.length)];R.tt=rnd(...ECHO.every)/(1+.25*(R.phase-1));trick(z,k,R.phase);R.lastTrick=k;}
    if(Math.random()<dt*6)G.puff(z.x+rnd(-.6,.6),z.y+rnd(.5,2.5)*(z.t.size||1)*.5,z.z+rnd(-.6,.6),[.3,.15,.45],1);
  }
  function spawnEcho(){
    const e=ECHOS[R.echo];G.ZT.AZE.dmg=Math.round(ECHO.melee*G.maxHp());
    const z=spawnZ('AZE',HALL.cx+4,HALL.cz,ECHO.hits,{aggro:true,abEcho:e.id});z.t=Object.assign({},G.ZT.AZE,{name:'Echo von '+e.name,size:e.size});z.col=SHADOW;R.boss=z;R.phase=1;R.tt=3;
    G.puff(z.x,2,z.z,[.4,.2,.6],40);G.noise(1,.2,140);G.banner('Echo von '+e.name);
    later.push([1.5,()=>G.toast('Neue Tricks: '+e.tricks.map(k=>TRICK_TXT[k]).join(', ')+'. Achte auf die Warnzeichen!')]);
  }
  function echoWin(z){
    if(!R||R.mode!=='echo'||R.won)return;R.won=true;const e=ECHOS[R.echo],d=D();
    for(const q of G.zombies)if(q.ab&&q!==z&&!(q.dying>0))q.dead=true;FX.length=0;darkT=pullT=0;
    const rw=reward('echo');d.echoWins[e.id]=(d.echoWins[e.id]||0)+1;d.echoN++;
    try{const al=G.shared.album;if(al){al.give('ab_echo');al.give('ab_e_'+e.id);}}catch(e2){}
    G.banner('Echo besiegt!');for(let i=0;i<6;i++)setTimeout(()=>G.beep([392,523,659,784,1047,1319][i],i===5?.6:.13,'square',.05),i*120);
    later.push([.8,()=>box('Echo von '+e.name+' besiegt!','<p>'+rwTxt(rw)+'</p><p>Nächste Woche kommt ein neues Echo.</p>',[{t:'Zurück ins Lager',fn:()=>{closeBox();leave();}},{t:'Noch bleiben',alt:true,fn:closeBox}])]);
  }
  /* ---------- Wochen-Herausforderung ---------- */
  function tickWeek(dt){
    const r=RULES[R.rule],id=r.id;
    if(R.over)return;
    if(R.go>0){R.go-=dt;if(R.go<=0)G.banner('Los!');return;}
    if(id==='fast'){MOD.zSpeed*=2;MOD.pSpeed*=1.4;MOD.atkSpeed*=1.4;}
    if(id==='noheal')MOD.regen*=0;
    if(id==='glass'){MOD.pDmg*=3;MOD.zDmg*=3;}
    R.left-=dt;
    if(G.S.hp<R.lastHp-.5)R.streak=0;R.lastHp=G.S.hp;
    if(R.left<=0){R.left=0;weekEnd(false);return;}
    const cap=id==='swarm'?24:id==='giant'?4:WEEK_CAP;let n=0;for(const z of G.zombies)if(z.ab&&!(z.dying>0))n++;
    if(G.NET&&G.NET.guest)return;   // 13.12.: Gast mit Gastgeber in der Halle: die Zombies kommen vom Gastgeber
    R.spawnT-=dt;if(R.spawnT<=0&&n<cap){R.spawnT=id==='giant'?4:id==='swarm'?.8:1.6;const k=Math.min(cap-n,id==='swarm'?3:id==='giant'?1:2);
      for(let i=0;i<k;i++){let x=0,zz=0;for(let tr=0;tr<12;tr++){const a=Math.random()*TAU,rr=rnd(9,15);x=P.x+Math.cos(a)*rr;zz=P.z+Math.sin(a)*rr;if(x>HALL.x0+1&&x<HALL.x1-1&&zz>HALL.z0+1&&zz<HALL.z1-1&&!hallPillars().some(p=>hyp(p[0]-x,p[1]-zz)<2))break;}
        x=clamp(x,HALL.x0+1,HALL.x1-1);zz=clamp(zz,HALL.z0+1,HALL.z1-1);
        const keys=['AZ1','AZ3','AZ2','AZ4'],kk=keys[Math.floor(Math.random()*keys.length)];
        const hits=id==='giant'?10:id==='swarm'?.6:2,z=spawnZ(kk,x,zz,hits,{aggro:true,col:SHADOW});
        if(id==='giant')z.t=Object.assign({},z.t,{size:2.3,dmg:Math.round(.12*G.maxHp())});
        if(id==='swarm')z.t=Object.assign({},z.t,{size:.6,dmg:Math.round(.025*G.maxHp()),speed:3.2});
        G.puff(x,1,zz,[.4,.2,.6],8);}}
  }
  function weekEnd(win){
    if(R.over)return;R.over=true;const r=RULES[R.rule],d=D();
    for(const z of G.zombies)if(z.ab&&!(z.dying>0))z.dead=true;FX.length=0;
    if(win){const bonus=Math.min(STREAK.max,R.bestStreak*STREAK.per),rw=reward('week',1+bonus);d.weekWins++;
      const used=r.t-R.left;if(!d.weekBest||used<d.weekBest)d.weekBest=Math.round(used);
      try{G.shared.album&&G.shared.album.give('ab_week');}catch(e){}
      G.banner('Geschafft!');
      later.push([.6,()=>box('Wochen-Herausforderung geschafft!','<p>'+G.esc(r.name)+': '+R.kills+' Zombies in '+mmss(used)+'.</p><p>Beste Killserie ohne Schaden: '+R.bestStreak+' (+'+Math.round(bonus*100)+' % EP).</p><p>'+rwTxt(rw)+'</p>',[{t:'Zurück ins Lager',fn:()=>{closeBox();leave();}},{t:'Noch bleiben',alt:true,fn:closeBox}])]);
    }else{G.banner('Die Zeit ist um!');
      later.push([.6,()=>box('Fast geschafft!','<p>Du hast '+R.kills+' von '+R.n+' Zombies besiegt. Versuch es gleich noch einmal!</p>',[{t:'Nochmal',fn:()=>{closeBox();const f=R.from;R.over=false;R.left=r.t;R.kills=0;R.streak=0;R.bestStreak=0;R.go=3;R.spawnT=2;R.from=f;G.S.hp=G.maxHp();}},{t:'Zurück ins Lager',alt:true,fn:()=>{closeBox();leave();}}])]);}
  }
  /* ---------- Raid ---------- */
  function tickRaid(dt){
    const guest=NET_guest();
    let z=R.boss;
    if(guest){z=G.zombies.find(q=>q.net&&q.t&&q.t.k==='AZR'&&!(q.dying>0))||null;R.boss=z;R.started=!!z;}
    else if(!R.started&&!R.won){if(P.x>RA.x0+2&&!G.inLager(P.x,P.z)){R.started=true;R.appear=3;G.banner('Der Tiefenkönig erwacht!');G.noise(1.6,.25,90);warn('Der Boden bebt!',2.5);}return;}
    else if(R.appear>0){R.appear-=dt;if(R.appear<=0)spawnRaidBoss();return;}
    if(!z||(!guest&&!alive(z)))return;
    const f=z.hp/Math.max(1,z.max),ph=f>.66?1:f>.33?2:3;
    if(ph>R.phase){R.phase=ph;G.banner('Phase '+ph+'!');
      if(ph===2){warn('Der Tiefenkönig ruft seine Schildträger!',2.5);if(!guest)raidShield(z);}
      if(ph===3){warn('Der Tiefenkönig ist wütend!',2.5);if(!guest)z.speed=RAID.speed*1.4;}
      R.tt=2.5;}
    if(R.phase===0)R.phase=1;
    /* Schild */
    const nb=G.zombies.filter(q=>q.t&&q.t.k==='AZS'&&!(q.dying>0)&&!q.dead).length;
    if(R.shield&&nb===0){R.shield=false;R.stun=RAID.stun;G.banner('Der Schild ist zerbrochen!');G.toast('Schnell! Der Tiefenkönig ist kurz betäubt und nimmt mehr Schaden.');G.beep(1200,.3,'square',.05,-900);}
    if(guest)R.shield=nb>0;
    if(R.stun>0){R.stun-=dt;if(!guest)z.frozen=Math.max(z.frozen,.05);return;}
    if(!guest&&R.phase>=2){R.sumT-=dt;if(R.sumT<=0){R.sumT=14;trick(z,'summon',1);}}
    R.tt-=dt;
    if(R.tt<=0&&hyp(P.x-z.x,P.z-z.z)<34&&!G.inLager(P.x,P.z)){
      const pool=R.phase===1?['stomp','rocks','rocks']:R.phase===2?['ring','rocks','stomp']:['stomp','ring','flood','rocks'];
      const k=pool[Math.floor(Math.random()*pool.length)];R.tt=rnd(...RAID.every)/(R.phase===3?1.35:1);trick(z,k,R.phase);
      if(k==='stomp'&&!guest)z.abHold=1.6;}
  }
  function spawnRaidBoss(){
    G.ZT.AZR.dmg=Math.round(RAID.melee*G.maxHp());
    const z=spawnZ('AZR',RA.boss.x,RA.boss.z,RAID.hits,{aggro:true,abRaid:true});R.boss=z;R.phase=1;R.tt=3;
    G.puff(z.x,3,z.z,[.2,.6,.7],50);G.banner('Der Tiefenkönig!');G.toast('Pass auf die roten Warnzeichen auf. In Phase 2 schützt ihn ein Schild.');
  }
  function raidShield(z){R.shield=true;R.bearers=[];
    for(const b of RA.bearers){const q=spawnZ('AZS',b[0],b[1],RAID.bearerHits,{aggro:true,abBearer:true});q.speed=0;R.bearers.push(q);G.puff(b[0],1.5,b[1],[.3,.9,1],20);}
    G.toast('Besiege die drei Schildträger, dann bricht der Schild!');}
  function raidWin(z){
    if(!R||R.mode!=='raid'||R.won)return;R.won=true;const d=D(),mp=!!(G.NET&&G.NET.remotes&&G.NET.remotes.length);
    for(const q of G.zombies)if(q.ab&&q!==z&&!(q.dying>0)&&!q.net)q.dead=true;FX.length=0;
    const rw=reward('raid');d.raidWins++;if(mp)d.raidMp++;
    try{const al=G.shared.album;if(al){al.give('ab_raid');if(mp)al.give('ab_raid_mp');}}catch(e){}
    G.banner('Tiefenkönig besiegt!');for(let i=0;i<6;i++)setTimeout(()=>G.beep([330,440,554,659,880,1109][i],i===5?.7:.14,'square',.05),i*120);
    later.push([.8,()=>box('Der Tiefenkönig ist besiegt!','<p>'+(mp?'Ihr habt es zusammen geschafft!':'Du hast es allein geschafft!')+'</p><p>'+rwTxt(rw)+'</p>',[{t:'Zurück ins Lager',fn:()=>{closeBox();leave();}},{t:'Noch bleiben',alt:true,fn:closeBox}])]);
  }

  /* ================= Treffer, Kills, Tod ================= */
  HOOK.hurt.push((z,d,byPlayer,head,burn)=>{
    if(!z||!z.ab||!R)return;
    if(R.mode==='raid'&&z===R.boss&&R.shield){z.hp+=d;if(G.time>(R.blockT||0)){R.blockT=G.time+.4;G.floatText(z.x,z.y+5.5,z.z,'Schild!','hs');}return;}
    if(R.mode==='raid'&&z===R.boss&&R.stun>0&&!burn){const extra=Math.round(d*(RAID.stunMul-1));z.hp-=extra;}
    if(R.mode==='week'&&RULES[R.rule].id==='bow'&&byPlayer&&!z.byBow&&!burn){z.hp+=d;if(G.time>(R.blockT||0)){R.blockT=G.time+.6;G.floatText(z.x,z.y+2.6,z.z,'Nur Bogen!','hs');}}
  });
  function guardReward(){
    if(!R||R.guardDone)return;R.guardDone=true;R.guardOn=false;D().guards++;const n=R.depth,c=Math.round(COINU()*COIN.guard*(1+COIN.depth*(n-1))),xp=Math.round(GUARD.xp*G.xpNeed()),pe=pearlsOk()?PEARL.guard:0;
    G.addCoins(c);G.gainXp(xp);if(pe)G.mat('perle',pe);G.banner('Wächter besiegt!');
    later.push([.5,()=>G.toast('Wächter besiegt: +'+fmt(xp)+' EP, +'+fmt(c)+' Münzen'+(pe?', +'+pe+' Perlen':'')+'. Der Strudel ist offen!')]);
  }
  HOOK.kill.push((z,reward,head)=>{
    if(!z||!z.t)return;
    if(z.t.k==='AZR'){if(R&&R.mode==='raid'&&reward)raidWin(z);return;}
    /* 13.12.: Gast: Zombies vom Gastgeber (z.net) haben keine Abgrund-Merkmale. Echo und Herausforderung zählen trotzdem. */
    if(z.net&&R&&z.t.abyss){
      if(R.mode==='echo'&&z.t.k==='AZE'){echoWin(z);return;}
      if(R.mode==='week'&&reward&&z.t.k!=='AZC'&&z.t.k!=='AZS'&&!R.over){R.kills++;R.streak++;R.bestStreak=Math.max(R.bestStreak,R.streak);if(R.kills>=R.n)weekEnd(true);}
      return;}
    if(!z.ab||!R)return;
    if(z.abEcho){if(reward)echoWin(z);return;}
    if(z.abGuard){guardReward();
      if(G.shared.forge&&Math.random()<.5)G.dropItem(z.x,z.z,{k:'stone',w:Math.random()<.5?'w':'a'});pushA(true);return;}
    if(z.abBearer||z.abClone)return;
    if(!reward)return;
    R.kills++;
    if(R.mode==='abyss'&&R.kills===R.need&&!L.guard){G.banner('Der Strudel ist offen!');G.beep(660,.25,'sine',.05,300);}
    if(R.mode==='week'){R.streak++;R.bestStreak=Math.max(R.bestStreak,R.streak);
      if(RULES[R.rule].id==='boom'){fxCircle(z.x,z.z,3,1,.15,'Bumm!');warn('Gleich explodiert er!',1);}
      if(R.kills>=R.n&&!R.over)weekEnd(true);}
  });
  HOOK.eat.push(id=>{
    if(!R||R.mode!=='week'||RULES[R.rule].id!=='noheal'||R.over)return;
    G.S.hp=Math.min(G.S.hp,R.lastHp);G.giveFood(id,1,true);G.toast('Heute hilft kein Essen. Dein Essen bleibt in der Tasche.');
  });
  function giveBack(){
    const S=G.S;for(let i=S.corpses.length-1;i>=0;i--){const c=S.corpses[i];if(!mine(c.w||0))continue;S.corpses.splice(i,1);
      S.coins+=c.coins||0;if(c.sword>0){if(!S.ownS.includes(c.sword))S.ownS.push(c.sword);if(c.sword>S.sword)S.sword=c.sword;}
      for(const id in c.food||{}){if(G.FOODS[id])G.giveFood(id,c.food[id],true);}}
    G.resetSig&&G.resetSig();
  }
  HOOK.death.push(()=>{
    if(!here())return;
    giveBack();FX.length=0;darkT=pullT=0;
    const e=G.$('deadTxt'),r=R;
    if(r&&r.mode==='raid'){
      if(!NET_guest()&&alive(r.boss)){r.boss.hp=Math.min(r.boss.max,r.boss.hp+r.boss.max*RAID.deathHeal);}
      if(e)e.textContent='Du bist im Raid gefallen. Du hast nichts verloren. Du startest im Lager neben dem Tor. Der Tiefenkönig hat sich etwas geheilt.';
      return;}
    if(r&&r.mode==='abyss')record();
    if(e)e.textContent=r&&r.mode==='abyss'?'Du bist auf Ebene '+r.depth+' gefallen. Du hast nichts verloren. Beste Ebene: '+D().best+'.':'Du hast nichts verloren. Versuch es gleich noch einmal!';
    back={from:r?r.from:D().from,mode:r?r.mode:''};endRun();
  });
  HOOK.respawn.push(()=>{
    if(G.S.world===idxR&&R&&R.mode==='raid'){P.protect=Math.max(P.protect,4);return;}
    if(!back)return;const b=back;back=null;home(b.from,true);
    later.push([2.2,()=>G.toast(b.mode==='abyss'?'Du bist wieder im Lager. Beste Ebene im Abgrund: '+D().best+'.':'Du bist wieder im Lager.')]);
  });
  HOOK.world.push(i=>{
    try{
      if(!regen&&R&&!mine(i)){if(R.mode==='abyss')record();endRun();}
      if(!regen&&R&&mine(i)&&G.WORLDS[i].abyss!==({abyss:'abyss',echo:'hall',week:'hall',raid:'raid'})[R.mode])endRun();
      FX.length=0;darkT=pullT=0;
      if(!mine(i))lastWorld=i;
    }catch(e){err(e);}
  });
  HOOK.start.push(()=>{
    R=null;back=null;later.length=0;FX.length=0;quitT=0;closeBox();
    giveBack();const d=D();
    if(here()){home(d.from,true);d.mode='';P.protect=6;later.push([2.5,()=>G.toast('Du bist wieder im Lager. Deine beste Ebene im Abgrund: '+d.best+'.')]);}
    else lastWorld=G.S.world;
  });

  /* ================= Zeichnen ================= */
  const C={rock:[.3,.36,.44],rock2:[.22,.27,.34],sand:[.62,.6,.5],weed:[.2,.55,.32],weed2:[.12,.42,.3],coral:[[.95,.45,.5],[1,.7,.3],[.7,.45,.95],[.4,.85,.8]],
    hall:[.26,.2,.32],hall2:[.18,.13,.24],gold:[1,.82,.3],red:[1,.2,.15],purple:[.6,.3,1],cyan:[.3,.95,1]};
  HOOK.stat.push((m,w,world)=>{
    try{
      if(world===idxA&&L){const st=G.T_STEIN;
        for(const c of L.walls){const v=.85+.3*c[2],col=[C.rock[0]*v,C.rock[1]*v,C.rock[2]*v];m.box(null,c[0],-.2,c[1],c[0]+1,3.2,c[1]+1,col,1,st);}
        for(const r of L.rects)m.top(r.x0,r.z0,r.x1,r.z1,3.21,C.rock2);
        for(const d of L.deco){const x=d[0],z=d[1],k=d[2],q=d[3];
          if(k===0){for(let i=0;i<3;i++){const h=.8+q*1.6+i*.3;m.box(null,x+i*.18-.2,0,z-.05,x+i*.18-.12,h,z+.05,i%2?C.weed:C.weed2);}}
          else if(k===1){const c=C.coral[Math.floor(q*4)%4];m.box(null,x-.12,0,z-.12,x+.12,.7+q*.6,z+.12,c);m.box(null,x-.4,.4,z-.08,x+.4,.55,z+.08,c);m.box(null,x-.4,.55,z-.08,x-.28,.9,z+.08,c);m.box(null,x+.28,.55,z-.08,x+.4,1.05,z+.08,c);}
          else if(k===2){m.box(null,x-.5,0,z-.4,x+.5,.35+q*.4,z+.4,C.rock,1,st);}
          else{m.box(null,x-.3,0,z-.3,x+.3,.08,z+.3,[.9,.85,.75]);m.box(null,x-.12,.08,z-.12,x+.12,.2,z+.12,[1,.95,.9]);}}
        for(const p of L.plants){m.box(null,p.x-.35,0,p.z-.35,p.x+.35,.3,p.z+.35,[.2,.5,.35]);m.box(null,p.x-.08,.3,p.z-.08,p.x+.08,1.1,p.z+.08,[.25,.65,.4]);}
        const lp=L.leaveP;m.box(null,lp.x-.35,0,lp.z-.35,lp.x+.35,1.6,lp.z+.35,[.5,.55,.6],1,st);m.box(null,lp.x-.45,1.6,lp.z-.45,lp.x+.45,1.75,lp.z+.45,[.3,.8,.9]);
        const e=L.exitP;for(let i=0;i<8;i++){const a=i/8*TAU;m.box(null,e.x+Math.cos(a)*1.9-.3,0,e.z+Math.sin(a)*1.9-.3,e.x+Math.cos(a)*1.9+.3,.45,e.z+Math.sin(a)*1.9+.3,C.rock,1,st);}
      }
      if(world===idxE){const h=HALL,st=G.T_STEIN;
        for(let x=h.x0-2;x<h.x1+2;x+=2){for(const z of[h.z0-2,h.z1])m.box(null,x,0,z,x+2,4,z+2,(x/2)%2?C.hall:C.hall2,1,st);}
        for(let z=h.z0;z<h.z1;z+=2){for(const x of[h.x0-2,h.x1])m.box(null,x,0,z,x+2,4,z+2,(z/2)%2?C.hall:C.hall2,1,st);}
        for(const p of hallPillars()){m.box(null,p[0]-1,0,p[1]-1,p[0]+1,4,p[1]+1,C.hall,1,st);m.box(null,p[0]-1.2,4,p[1]-1.2,p[0]+1.2,4.4,p[1]+1.2,C.purple);}
        for(let i=0;i<16;i++){const a=i/16*TAU;m.box(null,h.cx+Math.cos(a)*7-.25,0,h.cz+Math.sin(a)*7-.25,h.cx+Math.cos(a)*7+.25,.06,h.cz+Math.sin(a)*7+.25,[.5,.3,.7]);}
        const s=IT_HALL;m.box(null,s.x-.35,0,s.z-.35,s.x+.35,1.6,s.z+.35,C.hall,1,st);m.box(null,s.x-.45,1.6,s.z-.45,s.x+.45,1.75,s.z+.45,C.purple);
      }
      if(world===idxR){const st=G.T_STEIN;
        for(let x=RA.x0-2;x<RA.x1+2;x+=2)m.box(null,x,0,RA.z0-2,x+2,4,RA.z0,(x/2)%2?C.rock:C.rock2,1,st);
        for(let z=RA.z0;z<80;z+=2)m.box(null,RA.x1,0,z,RA.x1+2,4,z+2,(z/2)%2?C.rock:C.rock2,1,st);
        for(let z=RA.z0-2;z<52;z+=2)m.box(null,26,0,z,RA.x0,4,z+2,C.rock2,1,st);
        for(const p of raidPillars()){m.box(null,p[0]-.9,0,p[1]-.9,p[0]+.9,4,p[1]+.9,C.rock,1,st);m.box(null,p[0]-1.1,4,p[1]-1.1,p[0]+1.1,4.3,p[1]+1.1,C.cyan);}
        m.box(null,RA.boss.x-4,0,RA.boss.z-4,RA.boss.x+4,.05,RA.boss.z+4,[.1,.3,.35]);
        for(const b of RA.bearers)m.box(null,b[0]-1,0,b[1]-1,b[0]+1,.08,b[1]+1,[.2,.6,.7]);
        const x=IT_RAIDX;m.box(null,x.x-.35,0,x.z-.35,x.x+.35,1.6,x.z+.35,C.rock,1,st);m.box(null,x.x-.45,1.6,x.z-.45,x.x+.45,1.75,x.z+.45,C.cyan);
      }
      if(gate&&world===hubIdx()){const g=gate,st=G.T_STEIN,c=[.2,.18,.3];
        m.box(null,g.x-1.9,0,g.z-.4,g.x-1.2,4.4,g.z+.4,c,1,st);m.box(null,g.x+1.2,0,g.z-.4,g.x+1.9,4.4,g.z+.4,c,1,st);m.box(null,g.x-1.9,4.4,g.z-.5,g.x+1.9,5,g.z+.5,c,1,st);
        m.box(null,g.x-.3,4.5,g.z+.5,g.x+.3,4.9,g.z+.56,C.purple);}
    }catch(e){err(e);}
  });
  function disc(dynT,x,z,r,col,al,y){for(let i=0;i<4;i++){const mm=M.mul(M.tr(x,y||.06,z),M.ry(i*Math.PI/4));dynT.box(mm,-r,0,-r*.42,r,.02,r*.42,col,al);}}
  function ring(dyn,x,z,r,col,y,n){n=n||Math.max(12,Math.round(r*4));for(let i=0;i<n;i++){const a=i/n*TAU;dyn.box(null,x+Math.cos(a)*r-.12,(y||.05),z+Math.sin(a)*r-.12,x+Math.cos(a)*r+.12,(y||.05)+.12,z+Math.sin(a)*r+.12,col);}}
  HOOK.render.push((dyn,dynT)=>{
    try{
      const t=G.time,w=G.S.world;
      if(gate&&w===hubIdx()){const g=gate;for(let i=0;i<10;i++){const a=t*2+i/10*TAU,r=.4+.6*((i*.37+t*.5)%1);dynT.box(null,g.x+Math.cos(a)*r-.1,2.2+Math.sin(a)*r*1.6-.1,g.z-.05,g.x+Math.cos(a)*r+.1,2.2+Math.sin(a)*r*1.6+.1,g.z+.05,unlocked()?C.purple:[.4,.4,.45],.8);}
        dynT.box(null,g.x-1.2,0,g.z-.06,g.x+1.2,4.4,g.z+.06,unlocked()?[.35,.15,.6]:[.3,.3,.35],.45);}
      if(!mine(w))return;
      /* Gefahren */
      for(const f of FX){const k=f.warn>0?clamp(f.t/f.warn,0,1):1;
        if(f.k==='c'&&f.t<f.warn){disc(dynT,f.x,f.z,f.r,C.red,.22);disc(dynT,f.x,f.z,f.r*k,C.red,.35,.08);ring(dyn,f.x,f.z,f.r,C.red);}
        else if(f.k==='b'&&f.t<f.warn){dynT.box(null,f.x0,.05,f.z0,f.x1,.08,f.z1,[.2,.5,1],.2+.25*k);}
        else if(f.k==='l'&&f.t<f.warn){const a=Math.atan2(f.dx,f.dz),mm=M.mul(M.tr(f.x,.06,f.z),M.ry(a));dynT.box(mm,-f.w/2,0,0,f.w/2,.02,f.len,C.red,.3);dynT.box(mm,-f.w/2*k,.02,0,f.w/2*k,.04,f.len,C.red,.35);}
        else if(f.k==='r'){if(f.t<f.warn)ring(dyn,f.x,f.z,1.5+k*2,C.red,.1);else{ring(dyn,f.x,f.z,f.r,[.7,.35,1],.05);ring(dyn,f.x,f.z,f.r,[.5,.2,.9],.25);}}
        else if(f.k==='o'){const s=.28+.05*Math.sin(t*20);dyn.box(null,f.x-s,f.y-s,f.z-s,f.x+s,f.y+s,f.z+s,[.25,.08,.4]);dynT.box(null,f.x-s*1.6,f.y-s*1.6,f.z-s*1.6,f.x+s*1.6,f.y+s*1.6,f.z+s*1.6,C.purple,.35);}}
      /* Abgrund: Luftpflanzen, Strudel, Muschel */
      if(w===idxA&&L){
        for(const p of L.plants){const on=p.cd<=0;for(let i=0;i<3;i++){const y=1.1+((t*.8+i*.33)%1)*1.6,s=.07+.04*i;dynT.box(null,p.x-s+Math.sin(t*3+i)*.1,y-s,p.z-s,p.x+s+Math.sin(t*3+i)*.1,y+s,p.z+s,on?[.85,.97,1]:[.4,.5,.55],on?.7:.3);}
          if(on)dyn.box(null,p.x-.18,1.05,p.z-.18,p.x+.18,1.4,p.z+.18,[.75,.95,1]);}
        const e=L.exitP,o=abyssOpen();for(let j=0;j<3;j++){const rr=.6+j*.5;for(let i=0;i<10;i++){const a=t*(o?3:.6)*(j%2?-1:1)+i/10*TAU;dynT.box(null,e.x+Math.cos(a)*rr-.1,.1+j*.05,e.z+Math.sin(a)*rr-.1,e.x+Math.cos(a)*rr+.1,.22+j*.05,e.z+Math.sin(a)*rr+.1,o?[.3,.9,1]:[.25,.3,.35],o?.8:.5);}}
        if(o)dynT.box(null,e.x-.12,.2,e.z-.12,e.x+.12,14,e.z+.12,[.4,.9,1],.3);
        if(!L.clam.open){const c=L.clam,op=.15+.1*Math.sin(t*2);dyn.box(null,c.x-.45,0,c.z-.35,c.x+.45,.25,c.z+.35,[.85,.7,.8]);dyn.box(M.mul(M.tr(c.x,.25,c.z-.3),M.rx(-op)),-.45,0,0,.45,.12,.65,[.95,.8,.9]);dyn.box(null,c.x-.1,.22,c.z-.05,c.x+.1,.4,c.z+.15,[1,1,1]);}
      }
      /* Echos, Raid-Boss, Schildträger */
      for(const z of G.zombies){if(z.dead||z.dying>0||!z.t)continue;const s=z.grow*(z.t.size||1);
        if(z.abEcho||z.t.k==='AZE'){echoExtra(dyn,dynT,z,s);}
        if(z.abClone&&Math.random()<.2)G.puff(z.x,z.y+1.2*s,z.z,[.5,.3,.8],1);
        if(z.t.k==='AZR'&&R&&R.shield){const r=1.4*s;dynT.box(null,z.x-r,z.y,z.z-r,z.x+r,z.y+2.3*s,z.z+r,[.3,.9,1],.18+.06*Math.sin(t*5));}
        if(z.t.k==='AZS'&&R&&R.boss){const b=R.boss;const n=8;for(let i=1;i<n;i++){const k=i/n,x=z.x+(b.x-z.x)*k,y=2+Math.sin(t*6+i)*.2+(b.y+3-2)*k,zz=z.z+(b.z-z.z)*k;dynT.box(null,x-.1,y-.1,zz-.1,x+.1,y+.1,zz+.1,C.cyan,.7);}}
        if((z.t.k==='AZE'&&!z.abClone)||z.t.k==='AZR'||z.t.k==='AZW'){const r=.6*s;dynT.box(null,z.x-r,.03,z.z-r,z.x+r,.05,z.z+r,[0,0,0],.5);}
      }
    }catch(e){err(e);}
  });
  function echoExtra(dyn,dynT,z,s){
    const e=ECHOS.find(q=>q.id===z.abEcho)||ECHOS[0],b=M.mul(M.tr(z.x,z.y,z.z),M.ry(z.yaw)),bx=(x0,y0,z0,x1,y1,z1,c,al)=>al?dynT.box(b,x0*s,y0*s,z0*s,x1*s,y1*s,z1*s,c,al):dyn.box(b,x0*s,y0*s,z0*s,x1*s,y1*s,z1*s,c);
    const dk=[.16,.1,.24],ey=e.eye;
    bx(-.2,1.72,.27,-.06,1.86,.29,ey);bx(.06,1.72,.27,.2,1.86,.29,ey);
    if(e.x==='pear'){bx(-.34,1.95,-.34,.34,2.3,.34,dk);bx(-.04,2.3,-.04,.04,2.55,.04,[.3,.2,.1]);bx(.04,2.4,-.02,.24,2.46,.06,[.2,.4,.15]);}
    else if(e.x==='cap'){bx(-.3,2.02,-.3,.3,2.14,.3,[.3,.1,.1]);bx(-.22,2.02,.3,.22,2.06,.55,[.3,.1,.1]);}
    else if(e.x==='wings'){const f=Math.sin(G.time*5)*.3;for(const sd of[-1,1]){const m=M.mul(b,M.mul(M.tr(sd*.25*s,1.35*s,-.2*s),M.rz(sd*(.35+f))));dyn.box(m,sd>0?0:-1.3*s,-.05*s,-.05*s,sd>0?1.3*s:0,.05*s,.5*s,dk);}}
    else if(e.x==='horns'){bx(-.36,2.0,-.06,-.26,2.4,.06,[.7,.85,1]);bx(.26,2.0,-.06,.36,2.4,.06,[.7,.85,1]);}
    else if(e.x==='hat'){bx(-.42,2.02,-.42,.42,2.08,.42,dk);bx(-.24,2.08,-.24,.24,2.4,.24,dk);bx(-.12,2.4,-.12,.12,2.65,.12,dk);}
    else if(e.x==='crown'){bx(-.28,2.02,-.28,.28,2.12,.28,C.gold);for(const x of[-.28,-.06,.16])bx(x,2.12,.16,x+.12,2.3,.28,C.gold);}
    else if(e.x==='arms'){for(let i=0;i<6;i++){const a=i/6*TAU+G.time;bx(Math.cos(a)*.32-.05,.1+Math.abs(Math.sin(G.time*3+i))*.2,Math.sin(a)*.32-.05,Math.cos(a)*.32+.05,.8,Math.sin(a)*.32+.05,dk);}}
    else if(e.x==='hood'){bx(-.32,1.5,-.32,.32,2.15,-.24,dk);bx(-.32,1.9,-.32,.32,2.15,.3,dk);bx(-.2,2.15,-.2,.2,2.4,.2,dk);}
    const r=.5*s;dynT.box(null,z.x-r,z.y+.2*s,z.z-r,z.x+r,z.y+2.1*s,z.z+r,[.35,.15,.55],.12+.05*Math.sin(G.time*4));
  }

  /* ================= Anzeige ================= */
  G.css('#abBar{position:absolute;top:62px;left:calc(min(300px,42vw) + 20px);right:calc(min(300px,42vw) + 20px);display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none}'+
    '@media (max-width:940px){#abBar{left:218px}}#abBar[hidden]{display:none}'+
    '#abBar .pl{min-width:300px;max-width:100%;padding:5px 12px 6px;background:rgba(10,16,30,.86);border:2px solid #0b0f0c;border-left:5px solid #3fa9d8;color:#fff;font-size:14px}'+
    '#abBar .t1{display:flex;gap:10px;align-items:baseline;white-space:nowrap}#abBar .tn{font:700 15px var(--f-display);color:#9fe0ff}#abBar .tg{flex:1;text-align:right;color:#e8f6ff}'+
    '#abBar .t2{margin-top:2px;font-size:13px;color:#c9d6e8}#abBar .t2:empty{display:none}'+
    '#abBar .br{position:relative;height:11px;margin-top:3px;background:#06182a;border:2px solid #000}#abBar .br i{position:absolute;inset:0 auto 0 0;background:#4fc3ff}#abBar .br.low i{background:#ff6a4a}'+
    '#abBar .br.bo i{background:linear-gradient(#b46cff,#6a2fb0)}#abBar .br.sh i{background:linear-gradient(#7ff,#2aa)}#abBar .br u{position:absolute;top:-2px;bottom:-2px;width:2px;background:#000}#abBar .br[hidden]{display:none}'+
    '#abWarn{position:absolute;left:50%;top:64%;transform:translateX(-50%);padding:5px 14px;font-weight:700;font-size:17px;white-space:nowrap;color:#fff;text-shadow:0 1px 0 #000;background:rgba(150,30,40,.92);border:2px solid #000;pointer-events:none}#abWarn[hidden]{display:none}'+
    'body.touch #abBar{top:36px;left:252px;right:calc(min(230px,36vw) + 8px)}body.touch #abBar .pl{min-width:0;width:100%;padding:1px 6px 3px;font-size:10px;border-width:1px 1px 1px 4px}'+
    'body.touch #abBar .tn{font-size:11px}body.touch #abBar .t2{font-size:10px;margin-top:0}body.touch #abBar .br{height:6px;margin-top:1px;border-width:1px}'+
    'body.touch #abWarn{top:auto;bottom:104px;font-size:13px;padding:3px 10px}'+
    '.abOv{position:fixed;inset:0;z-index:40;display:grid;place-items:center;padding:14px;background:rgba(5,10,20,.66);overflow:auto;touch-action:manipulation}.abOv[hidden]{display:none}'+
    '.abBox{background:var(--panel,#1f2a23);border:3px solid #0b0f0c;padding:16px 20px 18px;max-width:min(620px,100%);text-align:center;border-top:6px solid #3fa9d8;color:var(--paper,#f4eed6)}'+
    '.abBox h2{color:#9fe0ff;font-size:22px;margin:0 0 8px}.abBox p{margin:6px 0;line-height:1.35}'+
    '.abRw{display:flex;align-items:center;gap:10px;background:var(--panel-2,#2c3b31);border-left:5px solid #3fa9d8;padding:7px 10px;margin:0 0 6px;text-align:left}.abRw b{display:block;color:#fff}.abRw span{font-size:13px;color:var(--muted,#b7c1ab)}.abRw div{flex:1}'+
    '.abRw button,.abBtns button{font:700 14px var(--f-body,system-ui);padding:6px 12px;background:#2f7fb8;color:#fff;border:2px solid #0b0f0c;cursor:pointer}.abRw button:disabled{opacity:.45}.abBtns button.alt{background:#4b5566}'+
    '.abBtns{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:12px}.abTb{width:100%;border-collapse:collapse;font-size:13px;margin:4px 0}.abTb td{padding:2px 6px;border-bottom:1px solid #0004}.abTb td:first-child{color:var(--gold,#f4c430)}'+
    'body.touch .abBox{padding:10px 12px 12px}body.touch .abBox h2{font-size:17px}body.touch .abRw{padding:5px 8px}body.touch .abRw span{font-size:11px}');
  const bar=G.hud('<div id="abBar" hidden><div class="pl"><div class="t1"><span class="tn"></span><span class="tg"></span></div><div class="t2"></div><div class="br bb" hidden><i></i><u style="left:33%"></u><u style="left:66%"></u></div><div class="br ab" hidden><i></i></div></div></div>');
  const wbox=G.hud('<div id="abWarn" hidden></div>');
  const q=s=>bar.querySelector(s);let sig='',wsig='';
  const mmss=s=>{s=Math.max(0,Math.round(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
  const dirTxt=(x,z)=>{const dx=x-P.x,dz=z-P.z,a=Math.atan2(dx,-dz),i=Math.round(a/(TAU/8))&7;return['Norden','Nordosten','Osten','Südosten','Süden','Südwesten','Westen','Nordwesten'][i];};
  function drawBar(){
    let show=here()&&!!R&&G.state!=='menu',tn='',tg='',t2='',bb=-1,bsh=false,ab=-1,low=false;
    if(show){
      if(R.mode==='abyss'){tn='Abgrund · Ebene '+R.depth;tg=mmss(R.t);
        const e=L.exitP,dd=Math.round(hyp(e.x-P.x,e.z-P.z));
        t2=(L.guard?(R.guardDone?'Wächter besiegt · ':R.guardOn?'Besiege den Wächter · ':'Wächter beim Strudel · '):'Zombies '+Math.min(R.kills,R.need)+' / '+R.need+' · ')+'Strudel '+(abyssOpen()?'offen':'zu')+(dd>4?': '+dd+' Blöcke, '+dirTxt(e.x,e.z):'');
        ab=air/airMax();low=ab<AIR.warn;tg+=' · Luft '+Math.ceil(air)+' s';
        if(R.guardOn&&alive(R.guard)){bb=R.guard.hp/R.guard.max;}}
      else if(R.mode==='echo'){const e=ECHOS[R.echo];tn='Echo von '+e.name;tg=R.won?'besiegt':'Phase '+(R.phase||1);t2=R.won?'Am Stein neben dem Eingang kommst du hinaus.':R.boss?'Tricks: '+e.tricks.map(k=>TRICK_TXT[k]).join(', '):'Gleich geht es los …';if(alive(R.boss))bb=R.boss.hp/R.boss.max;}
      else if(R.mode==='week'){const r=RULES[R.rule];tn=r.name;tg=R.over?'vorbei':mmss(R.left);t2=R.go>0?'Gleich geht es los …':'Besiegt '+Math.min(R.kills,R.n)+' / '+R.n+' · Killserie ohne Schaden: '+R.streak+' (beste '+R.bestStreak+')';}
      else if(R.mode==='raid'){tn='Raid: Tiefenkönig';const np=1+((G.NET&&G.NET.remotes)?G.NET.remotes.length:0);tg=np+' Spieler';
        t2=R.won?'Besiegt! Am Stein im Lager kommst du hinaus.':!R.boss?(R.started?'Er kommt …':'Geh durch das Tor in die Arena.'):R.shield?'Schild! Besiege die Schildträger.':R.stun>0?'Betäubt! Jetzt zuschlagen!':'Phase '+R.phase;
        if(R.boss&&!(R.boss.dying>0)&&!R.boss.dead){bb=R.boss.hp/Math.max(1,R.boss.max);bsh=R.shield;}}
    }
    const s=[show,tn,tg,t2,Math.round(bb*200),bsh,Math.round(ab*100),low].join('|');
    if(s!==sig){sig=s;bar.hidden=!show;if(show){q('.tn').textContent=tn;q('.tg').textContent=tg;q('.t2').textContent=t2;
      const b=q('.bb');b.hidden=bb<0;b.classList.toggle('sh',bsh);b.classList.add('bo');if(bb>=0)b.querySelector('i').style.width=(clamp(bb,0,1)*100)+'%';
      const a=q('.ab');a.hidden=ab<0;a.classList.toggle('low',low);if(ab>=0)a.querySelector('i').style.width=(clamp(ab,0,1)*100)+'%';}}
    const wt=here()&&warnTxt?warnTxt:'';if(wt!==wsig){wsig=wt;wbox.hidden=!wt;wbox.textContent=wt;}
  }
  HOOK.hud.push(st=>{
    drawBar();
    if(!here()&&gate&&G.S.world===hubIdx()&&hyp(P.x-gate.x,P.z-gate.z)<14)st.push(unlocked()?'Das Abgrund-Tor summt leise':'Ein versiegeltes Tor');
    if(R&&R.mode==='week'&&RULES[R.rule].id==='noheal')st.push('Kein Heilen');
  });

  /* ================= Fenster ================= */
  const ov=document.createElement('div');ov.className='abOv';ov.hidden=true;ov.innerHTML='<div class="abBox"><h2></h2><div class="abTx"></div><div class="abBtns"></div></div>';document.body.appendChild(ov);
  let btns=[],acts={},openAt=0,modal=false;
  function box(title,html,list,actMap){
    if(modal||G.state!=='play'){later.push([.4,()=>box(title,html,list,actMap)]);return false;}
    ov.querySelector('h2').textContent=title;ov.querySelector('.abTx').innerHTML=html||'';btns=list||[];acts=actMap||{};
    ov.querySelector('.abBtns').innerHTML=btns.map((b,i)=>'<button type="button" data-i="'+i+'"'+(b.alt?' class="alt"':'')+'>'+G.esc(b.t)+'</button>').join('');
    modal=true;ov.hidden=false;openAt=performance.now();G.setState('modal');try{document.exitPointerLock&&document.exitPointerLock();}catch(e){}return true;
  }
  function closeBox(){if(!modal)return false;modal=false;ov.hidden=true;btns=[];acts={};if(G.state==='modal')G.setState('play');P.protect=Math.max(P.protect,1.2);return true;}
  ov.addEventListener('click',e=>{if(performance.now()-openAt<250)return;const a=e.target.closest('button[data-go]');if(a){const f=acts[a.dataset.go];if(f)f();return;}
    const b=e.target.closest('button[data-i]');if(!b)return;const f=btns[+b.dataset.i];if(f&&f.fn)f.fn();});
  document.addEventListener('keydown',e=>{if(!modal||e.repeat||G.state!=='modal')return;if(e.code==='Escape'){e.preventDefault();closeBox();}});
  function rowsHtml(btn){
    const w=wk(),d=D(),e=ECHOS[echoIdx()],r=RULES[ruleIdx()],b=(id,lbl)=>btn?'<button type="button" data-go="'+id+'">'+lbl+'</button>':'';
    return '<div class="abRw"><div><b>Tiefsee-Abgrund</b><span>Endlos tief, jede Ebene ist neu. Beste Ebene: '+d.best+'. Alle 5 Ebenen ein Wächter.</span></div>'+b('abyss','Abtauchen')+'</div>'+
      '<div class="abRw"><div><b>Echo von '+G.esc(e.name)+'</b><span>Magier-Echo dieser Woche'+(w.echo?' (geschafft)':'')+'. Tricks: '+e.tricks.map(k=>TRICK_TXT[k]).join(', ')+'.</span></div>'+b('echo','Kämpfen')+'</div>'+
      '<div class="abRw"><div><b>Herausforderung: '+G.esc(r.name)+'</b><span>'+G.esc(r.txt)+' Ziel: '+r.n+' Zombies in '+mmss(r.t)+'.'+(w.week?' (geschafft)':'')+'</span></div>'+b('week','Starten')+'</div>'+
      '<div class="abRw"><div><b>Koop-Raid: Tiefenkönig</b><span>Riesenboss für 1 bis 4 Spieler. Zusammen geht es schneller.'+(w.raid?' (geschafft)':'')+'</span></div>'+b('raid','Los')+'</div>';
  }
  function boardHtml(){const d=D();if(!d.board.length)return '<p>Noch keine Tauchgänge. Wer kommt am tiefsten?</p>';
    return '<table class="abTb">'+d.board.map((e,i)=>{const dt=new Date(e.at);return'<tr><td>'+(i+1)+'.</td><td>Ebene '+e.d+'</td><td>'+mmss(e.t)+'</td><td>'+dt.getDate()+'.'+(dt.getMonth()+1)+'.'+dt.getFullYear()+'</td></tr>';}).join('')+'</table>';}
  function menu(){
    if(!unlocked()){G.toast('Das Abgrund-Tor ist versiegelt. Besiege zuerst den Schwarzen Magier in Masmia.');G.SND.no&&G.SND.no();return false;}
    const pick=f=>()=>{closeBox();f();};
    return box('Abgrund-Tor','<p>Wohin willst du?</p>'+rowsHtml(true)+'<p><b>Bestenliste</b></p>'+boardHtml(),[{t:'Schließen',alt:true,fn:closeBox}],
      {abyss:pick(enterAbyss),echo:pick(enterEcho),week:pick(enterWeek),raid:pick(enterRaid)});
  }

  /* ================= Reiter: Inventar · Modi ================= */
  function section(){
    if(!unlocked()&&!D().seen)return G.grp('Abgrund')+G.row(false,G.swt('#1f4f7a'),'Abgrund-Tor (versiegelt)','Besiege zuerst den Schwarzen Magier in Masmia.','');
    const w=wk(),d=D(),e=ECHOS[echoIdx()],r=RULES[ruleIdx()],dis=here()||!!R;
    let h=G.grp('Abgrund · Endgame');
    h+=G.row(d.best>0,G.swt('#1f4f7a'),'Tiefsee-Abgrund','Beste Ebene: '+d.best+(d.board.length?' · Bestzeit dafür '+mmss(d.board[0].t):'')+'. Alle 5 Ebenen ein Wächter.',G.act('Abtauchen','abyss:abyss',dis));
    h+=G.row(w.echo,G.swt('#5a2a8a'),'Echo von '+G.esc(e.name),(w.echo?'Diese Woche geschafft. ':'Neu diese Woche. ')+'Tricks: '+e.tricks.map(k=>TRICK_TXT[k]).join(', ')+'.',G.act('Kämpfen','abyss:echo',dis));
    h+=G.row(w.week,G.swt('#b8862f'),'Herausforderung: '+G.esc(r.name),G.esc(r.txt)+' Ziel: '+r.n+' Zombies in '+mmss(r.t)+'.'+(w.week?' Geschafft!':''),G.act('Starten','abyss:week',dis));
    h+=G.row(w.raid,G.swt('#1f7a7a'),'Koop-Raid: Tiefenkönig','Für 1 bis 4 Spieler.'+(w.raid?' Diese Woche geschafft.':'')+' Mitspieler kommen über Modi · Abgrund auch hinein.',G.act('Los','abyss:raid',dis));
    if(d.board.length)h+=G.row(true,G.swt('#f4c430'),'Bestenliste','Top: '+d.board.slice(0,3).map((q,i)=>(i+1)+'. Ebene '+q.d+' ('+mmss(q.t)+')').join(' · '),G.act('Alle','abyss:board'));
    return h;
  }
  if(!G.tabExt('modes',section))G.tabExt('story',section);
  HOOK.shopAct.push((k,a)=>{
    if(k!=='abyss')return false;const v=a[1];
    if(G.state!=='play')G.setState('play');
    if(v==='board'){box('Bestenliste Tiefsee-Abgrund',boardHtml(),[{t:'Schließen',fn:closeBox}]);return true;}
    ({abyss:enterAbyss,echo:enterEcho,week:enterWeek,raid:enterRaid}[v]||(()=>0))();
    return true;
  });

  /* ================= Sticker, Erfolge ================= */
  try{const al=G.shared.album;if(al&&al.def){
    al.def('ab_tor','Abgrund-Tor','#1f4f7a',false,'Abgrund');al.def('ab_d10','Ebene 10','#2f7fb8',false,'Abgrund');al.def('ab_d25','Ebene 25','#3fa9d8',true,'Abgrund');
    al.def('ab_echo','Erstes Magier-Echo','#5a2a8a',false,'Abgrund');for(const e of ECHOS)al.def('ab_e_'+e.id,'Echo: '+e.name,'#4a2a6a',false,'Abgrund');
    al.def('ab_week','Wochen-Herausforderung','#b8862f',false,'Abgrund');al.def('ab_raid','Tiefenkönig besiegt','#1f7a7a',false,'Abgrund');al.def('ab_raid_mp','Raid zusammen','#2fb5c8',true,'Glitzer');}}catch(e){err(e);}
  if(G.achDef){
    G.achDef('ab_d5','Tiefseeforscher','Erreiche Ebene 5 im Tiefsee-Abgrund',()=>D().best>=5,2);
    G.achDef('ab_d20','Abgrundtaucher','Erreiche Ebene 20 im Tiefsee-Abgrund',()=>D().best>=20,4);
    G.achDef('ab_echo','Echo-Jäger','Besiege ein Magier-Echo',()=>D().echoN>=1,3);
    G.achDef('ab_echo4','Schattenmeister','Besiege 4 verschiedene Magier-Echos',()=>Object.keys(D().echoWins).length>=4,4);
    G.achDef('ab_week','Wochenheld','Schaffe eine Wochen-Herausforderung',()=>D().weekWins>=1,2);
    G.achDef('ab_raid','Raid-Held','Besiege den Tiefenkönig',()=>D().raidWins>=1,4);
    G.achDef('ab_raid_mp','Gemeinsam stark wie nie','Besiege den Tiefenkönig mit Mitspielern',()=>D().raidMp>=1,3);
  }

  /* ================= Ziel für „Was jetzt?“ ================= */
  function goal(){
    if(!unlocked()||here())return null;const w=wk();if(w.echo)return null;
    const t='Neues Magier-Echo: Das Echo von '+ECHOS[echoIdx()].name+' wartet. Inventar · Modi';
    if(gate&&G.S.world===hubIdx())return{txt:'Neues Magier-Echo! Geh zum Abgrund-Tor',x:gate.x,z:gate.z+1};
    return{txt:t};
  }

  /* ================= Schnittstelle und Test-Schalter ================= */
  const api={
    idx:{abyss:idxA,hall:idxE,raid:idxR},ECHOS,RULES,VALUES:{AB,AIR,ZK,DEPTH,NEED,KILL_XP,FLOOR_XP,GUARD,DAY_FLOORS,DAY_LATER,COIN,PEARL,EP,STREAK,ECHO,RAID,WEEK_CAP},
    unlocked,goal,isoWeek,week:()=>wk(),echoIdx,ruleIdx,data:D,
    menu,closeBox,enter(kind){return({abyss:enterAbyss,echo:enterEcho,week:enterWeek,raid:enterRaid}[kind||'abyss']||(()=>false))();},leave,dive,openClam,
    /* Test-Schalter */
    unlock(on){D().force=on!==false;return unlocked();},
    setNow(fn){nowFn=typeof fn==='function'?fn:(()=>Date.now());},
    setWeek(echo,rule){TEST_W.echo=echo===undefined?-1:echo;TEST_W.rule=rule===undefined?-1:rule;},
    killAll(){let n=0;for(const z of G.zombies)if(z.ab&&alive(z)&&!z.net&&z!==(R&&R.boss)&&!z.abGuard){G.hurtZombie(z,z.hp+1,true);n++;}return n;},
    killBoss(){const z=R&&(R.boss||R.guard);if(!alive(z))return false;G.hurtZombie(z,z.hp+1,true);return true;},
    hitBoss(frac){const z=R&&(R.boss||R.guard);if(!alive(z))return false;G.hurtZombie(z,Math.max(1,z.max*(frac||.1)),true);return true;},
    spawnBoss(){if(!R)return null;if(R.mode==='echo'){R.appear=0;spawnEcho();return R.boss;}if(R.mode==='raid'){R.started=true;R.appear=0;spawnRaidBoss();return R.boss;}if(R.mode==='abyss'&&L.guard){guardSpawn();return R.guard;}return null;},
    trickNow(k){const z=R&&(R.boss||R.guard);if(!z)return false;trick(z,k,R.phase||1);return true;},
    floor(n){if(!R||R.mode!=='abyss')return false;floor(n|0);return true;},
    setAir(v){air=v;},
    gen:genLevel
  };
  Object.defineProperties(api,{
    run:{get:()=>R},level:{get:()=>L},fx:{get:()=>FX},air:{get:()=>air},airMax:{get:airMax},active:{get:here},modal:{get:()=>modal},
    gate:{get:()=>gate},warn:{get:()=>warnTxt},items:{get:()=>({exit:IT_EXIT,leave:IT_LEAVE,clam:IT_CLAM,hall:IT_HALL,raid:IT_RAIDX,gate:IT_GATE})},
    open:{get:abyssOpen},synced:{get:()=>!!(R&&R.synced)}
  });
  api.pushState=()=>pushA(true);
  G.shared.abyss=api;
});
