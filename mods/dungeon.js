/* Verliese: drei dunkle Höhlen mit Rätseln, Schlüsseln, einem Wächter und einer Schatzkiste.
   In Welt 1, 2 und 3 steht je ein Höhleneingang (Felsbogen mit zwei Fackeln). Erster Klick erklärt, zweiter betritt.
   Jedes Verlies ist eine eigene, versteckte Welt (noReset). Rätsel: Kampfraum, Druckplatten, Reihenfolge, Fern-Schalter, Schlüssel-Tür.
   Wer im Verlies stirbt, verliert nichts und steht wieder im Lager der Herkunftswelt. Beim nächsten Betreten ist alles frisch.
   Regeln stehen in MODS.md. Für Tests und andere Mods: G.shared.dungeon (ganz unten). */
MVZ.mod('dungeon',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd,fmt=G.fmt,TAU=Math.PI*2;
  const GW=G.WX,GH=G.WZ;

  /* ================= Werte (Vorschläge) ================= */
  const PLATE_T=12,PLATE_R=1;               // Druckplatten: Sekunden für alle drei, Abstand zum Auslösen
  const SEQ_ADD=2,SEQ_MAX=6,SEQ_LOCK=.8;    // Reihenfolge falsch: 2 Zombies (höchstens 6 gleichzeitig), kurze Sperre
  const TARGET_R=.8,LEND_N=10;              // Zielscheibe: Treffer-Abstand; geliehene Pfeile
  const HEART=50;                           // Herzstein: +50 maximale ♥, einmal je Verlies
  const COIN_X=500,AGAIN=.25;               // Kiste: 500 × Münzen eines Zombies der Herkunftswelt, bei Wiederholung ein Viertel
  const FAST=240;                           // Erfolg „Schnell wie der Wind“: unter 4 Minuten
  const G_HITS=40,G_PART=.15;               // Wächter: Leben = 40 × Schaden des Spielers, Schaden = 25 % vom Leben des Spielers
  const G_HP0=25,G_DMG0=1.5,G_XP=20;        // Grundwerte als Vielfaches des Zombies der Herkunftswelt
  const STOMP={every:[5,7],warn:1.5,r:5,mul:1.2,rest:1.2};       // Stampfer: Pause, Vorwarnung, Umkreis, Schaden-Faktor, Erholung
  const DASH={warn:1.2,len:16,v:17,w:1.6,mul:1.2,rest:2.2};      // Sturmlauf: Vorwarnung, Länge, Tempo, Breite, Schaden-Faktor, Erholung
  const INFO_T=20,INFO_R=7,INFO_WAIT=.6,QUIT_T=4;
  const LIGHT=[.8,.78,.86],SKY=[.015,.015,.03],FOG=[7,42],TORCH_R=7;   // Stimmung im Verlies
  const ACH=[2,5,3];                        // Erfolgspunkte: Höhlenforscher, Rätselmeister, Schnell wie der Wind
  /* Mehrspieler (Vorschlag): Index = Spieler in diesem Verlies (1 bis 4). Allein bleibt alles wie vorher.
     Druckplatten: Sekunden und wie viele Platten am Ende gleichzeitig besetzt sein müssen. Schalter: Länge der Reihenfolge. Zielscheibe: Treffer-Abstand. */
  const MP={plateT:[12,10,9,8],hold:[0,2,3,3],seq:[4,5,6,7],target:[.8,.65,.55,.5]};
  /* Mehrspieler (13.12., Fehlerbericht des Vaters): Ist der Gastgeber im selben Verlies, gilt SEIN Stand für alle.
     Er schickt den Stand auf Kanal 'dg' (bei jeder Änderung, sonst alle 1,5 s, auch für später Beitretende und nach Wiederverbinden).
     Gäste schicken nur Wünsche (Schalter, Tür aufschließen, Zielscheibe getroffen, Schlüssel aufgehoben). Ohne Gastgeber spielt jeder für sich. */
  const CH='dg',SYNC_T=.15,SYNC_MAX=1.5;
  const mpo=()=>G.shared.mp;
  const role=()=>{try{const m=mpo();return m&&m.role||null;}catch(e){return null;}};
  const hostHere=()=>!!(G.NET&&G.NET.guest);                                      // ich bin Gast, der Gastgeber ist in derselben Welt
  const leadHere=()=>role()==='host'&&!!(G.NET&&G.NET.remotes&&G.NET.remotes.length);   // ich bin Gastgeber, Gäste sind hier
  function send(d,latest){try{const m=mpo();if(m&&m.role&&m.send)m.send(CH,d,latest?{latest:true}:undefined);}catch(e){}}
  const np=()=>{try{if(role()==='guest'&&!hostHere())return 1;return G.players?Math.max(1,Math.min(4,G.players()|0)):1;}catch(e){return 1;}};
  /* alle Spieler in dieser Welt: ich und die Mitspieler (Positionen kommen über mp.js) */
  const bodies=()=>{const a=[P];try{for(const r of G.NET.remotes||[])if(r&&r.alive!==false)a.push(r);}catch(e){}return a;};
  /* Eingang in Welt 1 bis 3: 4 mal 4 Blöcke, Abstände wie bei den Zombie-Häusern */
  /* far (5.12., Wunsch des Erfinders): Die Höhle steht weit weg vom Lager, am liebsten am anderen Ende der Karte.
     Gesucht wird der Platz mit dem längsten Weg vom Lagertor (zu Fuß oder schwimmend, nie durch Lava); mindestens far Blöcke Luftlinie (Vorschlag),
     sonst der weiteste, den es gibt. Der Platz selbst und die Tür stehen immer auf Gras. */
  const ENT={size:4,top:4,lager:25,far:90,tree:4.5,portal:12,arrive:14,mid:12,house:10,gap:1.2,clear:.75,local:8,
    relax:[[2,8],[1,8],[0,8],[1,6],[0,6],[0,4.5]]};   // [freier Rand um den Eingang, Abstand zu Spawnern], der Reihe nach probiert
  const RX0=32,RZ0=0,RX1=80,RZ1=48;         // Bereich der Höhle in der versteckten Welt

  /* ================= Die drei Verliese (von Hand entworfen) =================
     rooms: no = Raum-Nummer (0 = Schatzkammer), r = [x0,z0,x1,z1]. halls: Gänge. gates: Gitter (lock = braucht einen Schlüssel).
     puz: Rätsel in der Reihenfolge, in der man sie trifft. */
  const DG=[
    {name:'Wurzelkeller',lvl:5,zk:'N',tint:[1.06,.96,.84],scroll:'xp',
      start:{x:54.5,z:44.5,yaw:0},leave:[51.6,44.6],
      rooms:[{no:1,r:[50,38,59,46]},{no:2,r:[48,24,61,35]},{no:3,r:[34,24,45,35]},{no:4,r:[47,8,62,21]},{no:0,r:[51,1,58,5]}],
      halls:[[53,35,56,38],[45,28,48,31],[53,21,56,24],[53,5,56,8]],
      gates:{g1:{r:[46,28,47,31]},k1:{r:[53,22,56,23],lock:1},tg:{r:[53,6,56,7]}},
      puz:[{k:'plates',room:2,at:[[50.5,26.5],[58.5,26.5],[54.5,32.5]],open:'g1'},
        {k:'fight',room:3,trig:[34,24,43.6,35],shut:['g1'],zs:[['N',36.5,26.5,1],['N',36.5,32.5,1],['N',39.5,25.5,1],['N',39.5,33.5,1]]},
        {k:'guard',room:4,trig:[47,8,62,19.6],shut:['k1'],at:[54.5,12.5],open:'tg'}],
      chest:[54.5,3.5],exit:[54.5,1.6],
      guard:{k:'DW1',name:'Morrbart',title:'der Wurzelwächter',size:1.8,speed:2.3,pat:['stomp'],
        cols:{leg:[.3,.2,.1],arm:[.38,.26,.13],body:[.27,.38,.16],head:[.44,.32,.17]}}},
    {name:'Tropfsteingang',lvl:20,zk:'E',tint:[.9,.98,1.1],scroll:'gold',
      start:{x:40.5,z:44.5,yaw:0},leave:[37.6,44.6],
      rooms:[{no:1,r:[36,38,45,46]},{no:2,r:[34,24,47,35]},{no:3,r:[50,24,63,35]},{no:4,r:[66,22,77,35]},{no:5,r:[62,6,78,19]},{no:0,r:[52,9,59,16]}],
      halls:[[39,35,42,38],[47,28,50,31],[55,20,58,24],[63,28,66,31],[70,19,73,22],[59,11,62,14]],
      gates:{g1:{r:[48,28,49,31]},g2:{r:[64,28,65,31]},k1:{r:[70,20,73,21],lock:1},tg:{r:[60,11,61,14]}},
      bars:[[55,22.6,58,23.4]],
      puz:[{k:'seq',room:2,at:[[36.5,27.5],[39.2,27.5],[41.8,27.5],[44.5,27.5]],hint:{x:40.5,z:24,ax:[1,0],n:[0,1]},zs:[[36.5,33],[44.5,33]],open:'g1'},
        {k:'shot',room:3,target:[56.5,20.45],n:[0,1],chest:[60.5,25.6],open:'g2'},
        {k:'fight',room:4,trig:[67.6,22,77,35],shut:['g2'],zs:[['E',74.5,24.5,1],['E',74.5,32.5,1],['E',70.5,24.5,1],['N',70.5,33.5,3],['N',75.5,28.5,3]]},
        {k:'guard',room:5,trig:[62,6,78,17.6],shut:['k1'],at:[70,10.5],open:'tg'}],
      chest:[55.5,12.5],exit:[53.3,12.5],
      guard:{k:'DW2',name:'Klammfaust',title:'der Tropfsteinwächter',size:2,speed:2.5,pat:['dash'],
        cols:{leg:[.3,.34,.42],arm:[.42,.48,.58],body:[.36,.42,.52],head:[.5,.57,.68]}}},
    {name:'Kristallgruft',lvl:40,zk:'M',tint:[.95,.9,1.14],scroll:'loot',
      start:{x:40.5,z:44.5,yaw:0},leave:[36,45],
      rooms:[{no:1,r:[34,34,47,46]},{no:2,r:[34,20,47,31]},{no:2,r:[35,12,40,17]},{no:3,r:[50,20,63,31]},{no:4,r:[50,34,63,46]},{no:5,r:[66,30,79,46]},{no:0,r:[69,20,76,27]}],
      halls:[[39,31,42,34],[36,17,39,20],[47,24,50,27],[55,16,58,20],[55,31,58,34],[63,38,66,41],[71,27,74,30]],
      gates:{g1:{r:[39,32,42,33]},g2:{r:[36,18,39,19]},k1:{r:[48,24,49,27],lock:1},g3:{r:[55,32,58,33]},k2:{r:[64,38,65,41],lock:1},tg:{r:[71,28,74,29]}},
      bars:[[55,18.6,58,19.4]],
      keys:[[37.5,14.5]],
      puz:[{k:'plates',room:1,at:[[36.5,36.5],[44.5,36.5],[40.5,40.5]],open:'g1'},
        {k:'seq',room:2,at:[[36.5,28],[39.2,28],[41.8,28],[44.5,28]],hint:{x:34,z:25.5,ax:[0,-1],n:[1,0]},zs:[[41.5,22.5],[45,22.5]],open:'g2'},
        {k:'shot',room:3,target:[56.5,16.45],n:[0,1],chest:[60.5,21.6],open:'g3'},
        {k:'fight',room:4,trig:[50,35.6,63,46],shut:['g3'],zs:[['M',52.5,43.5,1],['M',60.5,43.5,1],['M',56.5,44.5,1],['E',52.5,39.5,2],['E',60.5,39.5,2],['E',56.5,41.5,2]]},
        {k:'guard',room:5,trig:[67.6,30,79,46],shut:['k2'],at:[73,39],open:'tg'}],
      chest:[72.5,23.6],exit:[72.5,21.5],
      guard:{k:'DW3',name:'Glimmra',title:'die Kristallwächterin',size:2.2,speed:2.7,pat:['stomp','dash'],
        cols:{leg:[.24,.13,.36],arm:[.36,.2,.52],body:[.3,.16,.44],head:[.46,.27,.62]}}}
  ];
  const SW_COL=[[.92,.22,.18],[.22,.48,.98],[.22,.82,.32],[.96,.82,.16]],SW_NAME=['Rot','Blau','Grün','Gelb'];
  const C={iron:[.5,.52,.58],gold:[.96,.77,.19],wood:[.42,.27,.13],wood2:[.55,.36,.18],dark:[.03,.03,.04],flame:[1,.62,.16],flame2:[1,.9,.4],
    plate:[.36,.36,.4],plateOn:[.35,1,.5],warn:[1,.2,.12],rune:[.72,.45,1],white:[.95,.95,.92],red:[.9,.2,.16],ok:[.3,.95,.4],rock:[.5,.5,.53],stone:[.3,.3,.34]};

  /* ---------- Aufbau: Boden, Fels, Fackeln, Licht ---------- */
  function build(def,n){
    const w=RX1-RX0,fl=new Uint8Array(w*(RZ1-RZ0));
    const carve=r=>{for(let z=r[1];z<r[3];z++)for(let x=r[0];x<r[2];x++)fl[(z-RZ0)*w+x-RX0]=1;};
    for(const r of def.rooms)carve(r.r);for(const r of def.halls)carve(r);
    const F=def.fl=(x,z)=>x>=RX0&&z>=RZ0&&x<RX1&&z<RZ1&&fl[(z-RZ0)*w+x-RX0]===1;
    /* Fels als möglichst wenige Rechtecke */
    const rects=def.rects=[],open={};
    for(let z=RZ0;z<RZ1;z++){let x=RX0;while(x<RX1){if(F(x,z)){x++;continue;}let e=x;while(e<RX1&&!F(e,z))e++;
      const key=x+','+e,o=open[key];if(o&&o.z1===z)o.z1=z+1;else rects.push(open[key]={x0:x,z0:z,x1:e,z1:z+1});x=e;}}
    /* Fackeln: an jeder Wand eines Raums ein oder zwei, nie in einem Durchgang */
    const tor=def.torches=[];
    for(const rm of def.rooms){const x0=rm.r[0],z0=rm.r[1],x1=rm.r[2],z1=rm.r[3],wx=x1-x0,wz=z1-z0;
      const xs=wx>=10?[x0+(wx>>2),x1-1-(wx>>2)]:[x0+(wx>>1)],zs=wz>=10?[z0+(wz>>2),z1-1-(wz>>2)]:[z0+(wz>>1)];
      for(const x of xs){if(!F(x,z0-1))tor.push({x:x+.5,z:z0,dx:0,dz:1});if(!F(x,z1))tor.push({x:x+.5,z:z1,dx:0,dz:-1});}
      for(const z of zs){if(!F(x0-1,z))tor.push({x:x0,z:z+.5,dx:1,dz:0});if(!F(x1,z))tor.push({x:x1,z:z+.5,dx:-1,dz:0});}}
    const lightAt=(cx,cz)=>{let L=0;for(const t of tor){const ex=cx-t.x,ez=cz-t.z;if(ex*t.dx+ez*t.dz<-.01)continue;const d=hyp(ex,ez);if(d<TORCH_R){const k=1-d/TORCH_R;L+=k*k;}}return Math.min(1,L);};
    const cells=def.cells=[],walls=def.walls=[];
    for(let z=RZ0;z<RZ1;z++)for(let x=RX0;x<RX1;x++){
      if(F(x,z)){cells.push([x,z,lightAt(x+.5,z+.5)]);continue;}
      let nb=false,L=0;
      for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)if(F(x+dx,z+dz)){nb=true;if(!dx||!dz)L=Math.max(L,lightAt(x+dx+.5,z+dz+.5));}
      if(nb)walls.push([x,z,L]);}
    def.n=n;def.count=0;for(const r of def.rooms)def.count=Math.max(def.count,r.no);
    for(const id in def.gates){const g=def.gates[id];g.id=id;g.open=false;g.u=0;g.solid=null;g.unlocked=false;}
    /* Dinge zum Benutzen: feste Liste, wird beim Welt-Laden übergeben. Was gerade nicht gilt, liegt bei -999. */
    const its=def.its=[];
    def.itLeave={id:'dgLeave',x:def.leave[0],z:def.leave[1],r:2.6,txt:'',tt:'',use(){askLeave();}};
    def.itExit={id:'dgExit',x:def.exit[0],z:def.exit[1],r:2.4,txt:'',tt:'',use(){askLeave();}};
    def.itChest={id:'dgChest',x:def.chest[0],z:def.chest[1],r:2.8,hx:def.chest[0],hz:def.chest[1],txt:'Rechtsklick: Schatzkiste öffnen',tt:'Antippen: Schatzkiste öffnen',use(){openChest();}};
    its.push(def.itLeave,def.itExit,def.itChest);
    def.puz.forEach((p,i)=>{
      p.i=i;
      if(p.k==='seq')p.its=p.at.map((a,j)=>{const it={id:'dgSw'+j,x:a[0],z:a[1],r:2.2,txt:'Rechtsklick: Schalter drücken ('+SW_NAME[j]+')',tt:'Antippen: Schalter ('+SW_NAME[j]+')',use(){press(i,j);}};its.push(it);return it;});
      if(p.k==='shot'){p.it={id:'dgBow',x:p.chest[0],z:p.chest[1],r:2.6,txt:'Rechtsklick: Kiste öffnen',tt:'Antippen: Kiste öffnen',use(){bowChest();}};its.push(p.it);}
    });
    for(const id in def.gates){const g=def.gates[id];if(!g.lock)continue;g.cx=(g.r[0]+g.r[2])/2;g.cz=(g.r[1]+g.r[3])/2;
      g.it={id:'dgDoor_'+id,x:g.cx,z:g.cz,r:2.8,txt:'Rechtsklick: Tür aufschließen',tt:'Antippen: Tür aufschließen',use(){unlock(id);}};its.push(g.it);}
  }
  const rowD='W'.repeat(8)+'S'.repeat(12)+'W',rowW='W'.repeat(21),rowC='S'.repeat(7)+'W'.repeat(14);
  const byIdx={};
  DG.forEach((def,n)=>{
    build(def,n);
    const map=[];for(let i=0;i<12;i++)map.push(rowD);map.push(rowW);for(let i=0;i<7;i++)map.push(rowC);
    def.idx=G.WORLDS.push({name:def.name,label:'Verlies',mapPrice:0,walls:false,noReset:true,dungeon:n,spawn:def.start,
      hint:'Löse die Rätsel und besiege den Wächter am Ende. Am Stein beim Eingang kommst du wieder hinaus.',map,spawners:[],trees:[],portals:[]})-1;
    byIdx[def.idx]=def;
    /* Wächter: eigener Zombie-Typ */
    const zt=G.ZT[def.zk]||G.ZT.N,g=def.guard;
    g.type=G.ZT[g.k]={k:g.k,name:g.name,hp:G_HP0*zt.hp,dmg:Math.round(G_DMG0*zt.dmg),roll:2,coins:0,xp:G_XP*zt.xp,speed:g.speed,size:g.size};
    G.ZCOLS[g.k]=g.cols;
  });
  const isDg=w=>!!byIdx[w];

  /* ---------- Gesichter der Wächter ---------- */
  const lc=[0,0,0],lc2=[0,0,0];
  /* Farbe, die im Dunkeln so aussieht, wie sie gemeint ist (für Leuchtendes) */
  function lit(c,k,out){const L=MOD.light,q=k===undefined?1:k,o=out||lc;o[0]=c[0]*q/Math.max(.3,L[0]);o[1]=c[1]*q/Math.max(.3,L[1]);o[2]=c[2]*q/Math.max(.3,L[2]);return o;}
  function face(eye,extra){return(mesh,b,s,al)=>{
    const bx=(x0,y0,z0,x1,y1,z1,c)=>mesh.box(b,x0*s,y0*s,z0*s,x1*s,y1*s,z1*s,c,al);
    const sym=(x0,y0,z0,x1,y1,z1,c)=>{bx(x0,y0,z0,x1,y1,z1,c);bx(-x1,y0,z0,-x0,y1,z1,c);};
    sym(.05,1.72,.26,.2,1.88,.27,C.dark);sym(.07,1.75,.262,.18,1.85,.285,lit(eye,1,lc2));
    sym(.03,1.86,.26,.22,1.92,.3,C.dark);bx(-.16,1.56,.26,.16,1.65,.272,C.dark);
    extra(bx,sym);};}
  G.ZFACES.DW1=face([1,.85,.2],(bx,sym)=>{          // Morrbart: Moosbart, Astgeweih
    const moss=[.2,.5,.16],bark=[.3,.2,.1];
    bx(-.2,1.2,.2,.2,1.56,.32,moss);bx(-.12,.95,.22,.12,1.2,.3,moss);sym(.2,1.35,.1,.3,1.6,.28,moss);
    sym(.14,2.02,-.06,.22,2.4,.06,bark);sym(.22,2.25,-.05,.42,2.33,.05,bark);sym(.36,2.33,-.04,.42,2.55,.04,bark);});
  G.ZFACES.DW2=face([.3,.95,1],(bx,sym)=>{           // Klammfaust: Steinzacken, breiter Kiefer, dicke Fäuste
    const st=[.62,.68,.78],st2=[.44,.5,.6];
    bx(-.3,1.44,.2,.3,1.58,.34,st2);sym(.1,1.58,.27,.17,1.66,.3,st);
    bx(-.08,2.02,-.08,.08,2.42,.08,st);sym(.14,2.02,-.07,.26,2.26,.07,st2);sym(.28,1.3,-.2,.5,1.52,.2,st2);});
  G.ZFACES.DW3=face([1,.3,.9],(bx,sym)=>{            // Glimmra: Kristallkrone und Schulterkristalle
    const cr=lit([1,.5,.95],1,lc),cr2=[.55,.85,1];
    bx(-.05,2.02,-.05,.05,2.5,.05,cr);sym(.1,2.02,-.05,.2,2.36,.05,cr);sym(.21,2.02,-.05,.29,2.22,.05,cr2);
    sym(.3,1.42,-.08,.42,1.72,.08,cr2);bx(-.06,1.1,.14,.06,1.3,.2,cr);});

  /* ================= Zustand ================= */
  let R=null;                               // laufendes Verlies, sonst null
  let back=null;                            // nach dem Tod im Verlies: {from}
  let modal=false;                          // Kisten-Fenster offen
  let leaving=false;                        // der Mod reist gerade selbst
  let armed=false,infoT=0,infoAt=0,quitT=0,strandT=0,hintT=2,calmT=0,lastWin=null;
  const spots={};                           // Welt → Platz des Eingangs
  const later=[],fx=[];                     // spätere Meldungen [Sekunden, Funktion]; Effekte {x,z,t,r}
  const snap={hot:[],sel:0,sword:0,ok:false};
  const probe={x:0,y:0,z:0};
  const api={rng:Math.random};
  const rng=()=>api.rng();
  /* Gespeichert: done = so oft geschafft, best = Bestzeit in Sekunden, heart = Herzstein schon bekommen, owed = Münzen, die noch in der Kiste liegen,
     from/run = Herkunftswelt und „steht gerade im Verlies“, hearts/hpGiven = Herzsteine und ihr Anteil in S.hpPlus, lend = geliehener Bogen */
  const DEF={done:null,best:null,heart:null,owed:null,from:0,run:0,hearts:0,hpGiven:0,fast:0,lend:null,seen:false};
  let d=null;
  function D(){const m=G.S.mods;if(!d||!m||m.dungeon!==d){d=G.data('dungeon',DEF);for(const k of['done','best','heart','owed'])if(!Array.isArray(d[k]))d[k]=[0,0,0];}return d;}
  const peek=()=>(G.S.mods&&G.S.mods.dungeon&&Array.isArray(G.S.mods.dungeon.done))?G.S.mods.dungeon:{done:[0,0,0],best:[0,0,0],heart:[0,0,0],owed:[0,0,0],hearts:0,fast:0};
  const on=()=>!!R&&G.S.world===R.def.idx;
  const alive=z=>!!z&&!z.dead&&!(z.dying>0);
  const mmss=s=>{s=Math.max(0,Math.floor(s+1e-6));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
  const inRect=(r,x,z)=>x>=r[0]&&x<=r[2]&&z>=r[1]&&z<=r[3];
  /* Herzsteine sauber anrechnen: nur der eigene Anteil in S.hpPlus ändert sich */
  function applyHp(){const dd=D(),S=G.S,want=HEART*(dd.hearts||0);if(want!==dd.hpGiven){S.hpPlus=Math.max(0,(S.hpPlus||0)+want-(dd.hpGiven||0));dd.hpGiven=want;}}

  /* ================= Eingang: Platz suchen (wie die Zombie-Häuser) ================= */
  const LAGER={x0:0,z0:52,x1:28,z1:80},DIRS=[[0,1],[1,0],[0,-1],[-1,0]];
  function mark(g,s,c){
    const x0=Math.max(0,Math.floor(s.x0-c-.5)),x1=Math.min(GW-1,Math.ceil(s.x1+c-.5)),z0=Math.max(0,Math.floor(s.z0-c-.5)),z1=Math.min(GH-1,Math.ceil(s.z1+c-.5));
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){const cx=x+.5,cz=z+.5;if(cx>s.x0-c&&cx<s.x1+c&&cz>s.z0-c&&cz<s.z1+c)g[z*GW+x]=1;}
  }
  /* Raster aus 1-Block-Feldern: 1 heißt zu (Wasser oder zu nah an einem Hindernis) */
  function grid(skip,clear,swim){
    const g=new Uint8Array(GW*GH),c=clear===undefined?ENT.clear:clear;
    if(!swim||G.W.lava)for(let z=0;z<GH;z++)for(let x=0;x<GW;x++)if(G.tileAt(x+.5,z+.5)==='W')g[z*GW+x]=1;
    for(const s of G.solids){if(s.dead||s.zOnly||s.sp||s.top<1||s===skip||(skip===true&&s.dgEnt))continue;mark(g,s,c);}
    for(const t of G.W.spawners){const x=t[0]*G.TILE+2,z=t[1]*G.TILE+2,r=t[3]==='big'?1.3:.8;mark(g,{x0:x-r,z0:z-r,x1:x+r,z1:z+r},c);}
    return g;
  }
  function flood(g,sx,sz){
    const seen=new Uint8Array(GW*GH),q=new Int32Array(GW*GH);let h=0,t=0,st=-1;
    if(sx===undefined){const gz=Math.floor((G.GATE.z0+G.GATE.z1)/2);for(let r=0;r<10&&st<0;r++)for(let dz=-r;dz<=r&&st<0;dz++){const x=G.GATE.x+2+r,z=gz+dz;if(x<GW&&z>=0&&z<GH&&!g[z*GW+x])st=z*GW+x;}}
    else{const x=clamp(Math.floor(sx),0,GW-1),z=clamp(Math.floor(sz),0,GH-1);st=z*GW+x;}
    if(st<0)return seen;
    seen[st]=1;q[t++]=st;
    while(h<t){const i=q[h++],x=i%GW,z=(i-x)/GW;
      if(x>0&&!seen[i-1]&&!g[i-1]){seen[i-1]=1;q[t++]=i-1;}
      if(x<GW-1&&!seen[i+1]&&!g[i+1]){seen[i+1]=1;q[t++]=i+1;}
      if(z>0&&!seen[i-GW]&&!g[i-GW]){seen[i-GW]=1;q[t++]=i-GW;}
      if(z<GH-1&&!seen[i+GW]&&!g[i+GW]){seen[i+GW]=1;q[t++]=i+GW;}}
    return seen;
  }
  /* Fußweg in Blöcken vom Platz vor dem Lagertor (-1: nicht erreichbar) */
  function walk(g){
    const d=new Int32Array(GW*GH).fill(-1),q=new Int32Array(GW*GH);let h=0,t=0,st=-1;
    const gz=Math.floor((G.GATE.z0+G.GATE.z1)/2);for(let r=0;r<10&&st<0;r++)for(let dz=-r;dz<=r&&st<0;dz++){const x=G.GATE.x+2+r,z=gz+dz;if(x<GW&&z>=0&&z<GH&&!g[z*GW+x])st=z*GW+x;}
    if(st<0)return d;d[st]=0;q[t++]=st;
    while(h<t){const i=q[h++],x=i%GW,v=d[i]+1;
      if(x>0&&d[i-1]<0&&!g[i-1]){d[i-1]=v;q[t++]=i-1;}
      if(x<GW-1&&d[i+1]<0&&!g[i+1]){d[i+1]=v;q[t++]=i+1;}
      if(i>=GW&&d[i-GW]<0&&!g[i-GW]){d[i-GW]=v;q[t++]=i-GW;}
      if(i+GW<GW*GH&&d[i+GW]<0&&!g[i+GW]){d[i+GW]=v;q[t++]=i+GW;}}
    return d;
  }
  /* Auch in der Nähe darf nichts abgeschnitten werden */
  function splits(g,g2,x0,z0,s){
    const r=ENT.local,ax=Math.max(0,x0-r),az=Math.max(0,z0-r),bx=Math.min(GW-1,x0+s+r-1),bz=Math.min(GH-1,z0+s+r-1),w=bx-ax+1,hh=bz-az+1;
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
  function findSpot(){
    /* dist: Weg vom Lagertor, auch schwimmend (in Welt 3 liegt das andere Ende hinter dem Fluss). Ohne Lava */
    const Wd=G.W,T=G.TILE,E=ENT,s=E.size,g=grid(true),seen=flood(g),dist=walk(grid(true,undefined,true));
    const houses=(G.shared.shield&&G.shared.shield.houses)||[];
    const gx=G.GATE.x,gz=(G.GATE.z0+G.GATE.z1)/2;
    /* Findet sich kein Platz, wird erst der freie Rand kleiner, dann der Abstand zu den Spawnern */
    for(let lvl=0;lvl<E.relax.length;lvl++){
      const ring=E.relax[lvl][0],spDist=E.relax[lvl][1],cand=[];
      for(let z0=3;z0<=GH-3-s;z0++)for(let x0=3;x0<=GW-3-s;x0++){
        const x1=x0+s,z1=z0+s,cx=x0+s/2,cz=z0+s/2;
        if(hyp(Math.max(0,x0-(G.LX||LAGER.x1)),Math.max(0,LAGER.z0-z1))<E.lager)continue;
        let ok=true;
        for(let z=z0-ring;z<z1+ring&&ok;z++)for(let x=x0-ring;x<x1+ring;x++)if(G.tileAt(x+.5,z+.5)!=='G'){ok=false;break;}
        if(!ok)continue;
        for(const t of Wd.spawners)if(hyp(t[0]*T+2-cx,t[1]*T+2-cz)<spDist+(t[3]==='big'?1:0)){ok=false;break;}
        if(ok)for(const t of Wd.trees)if(hyp(t[0]-cx,t[1]-cz)<E.tree){ok=false;break;}
        if(ok)for(const p of Wd.portals)if(hyp(p.x-cx,p.z-cz)<E.portal){ok=false;break;}
        if(ok)for(const h of houses)if(hyp(h.x-cx,h.z-cz)<E.house){ok=false;break;}
        if(!ok||hyp(Wd.spawn.x-cx,Wd.spawn.z-cz)<E.arrive||hyp(GW/2-cx,GH/2-cz)<E.mid)continue;
        const q=E.gap;
        for(const o of G.solids){if(o.dead||o.zOnly||o.top<1||o.dgEnt)continue;if(x0-q<o.x1&&x1+q>o.x0&&z0-q<o.z1&&z1+q>o.z0){ok=false;break;}}
        if(!ok)continue;
        /* Fußweg vom Lagertor bis an den Rand des Platzes (nicht erreichbar: weglassen) */
        let wd=1e9;for(let z=z0-1;z<=z1;z++)for(let x=x0-1;x<=x1;x++){if(z>z0-1&&z<z1&&x>x0-1&&x<x1)continue;if(x<0||z<0||x>=GW||z>=GH)continue;const v=dist[z*GW+x];if(v>=0&&v<wd)wd=v;}
        if(wd<1e9)cand.push([wd,x0,z0,hyp(cx-gx,cz-gz)]);}
      /* der weiteste Platz zuerst; die mindestens far weit weg sind, kommen vor allen anderen */
      cand.sort((a,b)=>((b[3]>=E.far)-(a[3]>=E.far))||b[0]-a[0]||a[1]-b[1]||a[2]-b[2]);
      for(let i=0;i<cand.length&&i<400;i++){
        const x0=cand[i][1],z0=cand[i][2],g2=g.slice();mark(g2,{x0,z0,x1:x0+s,z1:z0+s},E.clear);
        const s2=flood(g2);let ok=true;
        for(let j=0;j<g2.length;j++)if(seen[j]&&!g2[j]&&!s2[j]){ok=false;break;}
        if(!ok||splits(g,g2,x0,z0,s))continue;
        /* Die Öffnung zeigt dorthin, wo Platz ist, am liebsten zum Lager hin */
        const cx=x0+s/2,cz=z0+s/2,order=[0,1,2,3].sort((a,b)=>(DIRS[b][0]*(gx-cx)+DIRS[b][1]*(gz-cz))-(DIRS[a][0]*(gx-cx)+DIRS[a][1]*(gz-cz)));
        let best=-1;
        for(const k of order){const dd=DIRS[k];let n=0;
          for(let r=2;r<=6;r++){const x=Math.floor(cx+dd[0]*(s/2+r-.5)),z=Math.floor(cz+dd[1]*(s/2+r-.5));if(x<0||z<0||x>=GW||z>=GH||g2[z*GW+x]||!(s2[z*GW+x]||dist[z*GW+x]>=0)||G.inLager(x+.5,z+.5))break;n++;}
          if(n>=4){best=k;break;}}
        if(best<0)continue;
        const dd=DIRS[best],rot=Math.atan2(dd[0],dd[1]),ca=Math.cos(rot),sa=Math.sin(rot);
        const at=(lx,lz)=>[cx+lx*ca+lz*sa,cz-lx*sa+lz*ca];
        return{x0,z0,x1:x0+s,z1:z0+s,x:cx,z:cz,dir:dd,rot,door:{x:cx+dd[0]*(s/2+.9),z:cz+dd[1]*(s/2+.9)},out:{x:cx+dd[0]*(s/2+2.2),z:cz+dd[1]*(s/2+2.2)},fl:[at(-1.5,2.16),at(1.5,2.16)],lvl,solid:null};
      }
    }
    return null;
  }

  /* ================= Hindernisse und Dinge zum Benutzen ================= */
  const IT_ENT={id:'dungeon',x:-999,z:-999,r:3.4,txt:'',tt:'',use(){useEntrance();}};
  function texts(){
    IT_ENT.txt=armed?'Rechtsklick: Verlies betreten':'Rechtsklick: Höhle ansehen';IT_ENT.tt=armed?'Antippen: Verlies betreten':'Antippen: Höhle ansehen';
    const a=quitT>0?'Wirklich verlassen':'Verlies verlassen';
    for(const def of DG){def.itLeave.txt=def.itExit.txt='Rechtsklick: '+a;def.itLeave.tt=def.itExit.tt='Antippen: '+a;}
  }
  HOOK.solids.push((add,world)=>{
    const def=byIdx[world];
    if(def){
      for(const r of def.rects)add(r.x0,r.z0,r.x1,r.z1,3.2,{opaque:true});
      for(const id in def.gates){const g=def.gates[id];g.solid=add(g.r[0],g.r[1],g.r[2],g.r[3],3.2,{dgGate:id})||{};g.open=false;g.u=0;g.unlocked=false;}
      for(const b of def.bars||[])add(b[0],b[1],b[2],b[3],3.2,{dgBars:true});
      for(const p of def.puz){
        if(p.k==='seq')for(const a of p.at)add(a[0]-.3,a[1]-.3,a[0]+.3,a[1]+.3,1.1);
        if(p.k==='shot')add(p.chest[0]-.55,p.chest[1]-.4,p.chest[0]+.55,p.chest[1]+.4,.9);}
      add(def.chest[0]-.7,def.chest[1]-.45,def.chest[0]+.7,def.chest[1]+.45,1);
      add(def.exit[0]-.4,def.exit[1]-.4,def.exit[0]+.4,def.exit[1]+.4,1.5);
      add(def.leave[0]-.4,def.leave[1]-.4,def.leave[0]+.4,def.leave[1]+.4,1.5);
      return;
    }
    delete spots[world];IT_ENT.x=IT_ENT.z=-999;
    if(world>=0&&world<DG.length){
      let s=null;try{s=findSpot();}catch(e){console.error('Mod-Fehler',e);}
      if(s){spots[world]=s;s.solid=add(s.x0,s.z0,s.x1,s.z1,ENT.top,{opaque:true,dgEnt:true});IT_ENT.x=s.door.x;IT_ENT.z=s.door.z;}
    }
  });
  HOOK.interact.push(w=>{texts();const def=byIdx[w];return def?def.its:spots[w]?[IT_ENT]:[];});

  /* ================= Gitter ================= */
  function setGate(def,id,open,quiet){
    const g=def.gates[id];if(!g||g.open===!!open)return false;
    g.open=!!open;if(g.solid)g.solid.dead=g.open;
    G.refresh();
    if(!quiet){if(open){G.beep(180,.5,'sawtooth',.05,120);G.noise(.4,.12,700);}else{G.beep(240,.35,'sawtooth',.06,-140);G.noise(.3,.18,400);}}
    return true;
  }
  function unlock(id,net){
    if(!on()||(!net&&G.state!=='play'))return false;
    const g=R.def.gates[id];if(!g||g.open||g.unlocked)return false;
    if(R.keys<=0){if(!net){G.toast(hostHere()?'Verschlossen! Ihr braucht einen Schlüssel.':'Verschlossen! Du brauchst einen Schlüssel.');G.SND.no();}return false;}
    if(hostHere()&&!net){send({a:'act',k:'unlock',id});G.beep(500,.06,'square',.03);return true;}
    R.keys--;R.keyUsed++;g.unlocked=true;g.it.x=g.it.z=-999;barSig='';
    setGate(R.def,id,true);G.toast('Aufgeschlossen!');G.beep(880,.12,'square',.05);
    return true;
  }

  /* ================= Rätsel ================= */
  function layKey(x,z){G.drops.push({x,z,it:{k:'dgkey'},gy:0});if(R)R.keyTotal++;}
  function spawnZ(k,x,z,mul,ex){
    const zo=G.spawnFree(G.ZT[k]?k:'N',x,z,mul||1,Object.assign({dg:1,yaw:Math.atan2(P.x-x,P.z-z)},ex||{}));
    G.puff(x,.8,z,[.3,.62,.22],8);return zo;
  }
  function solved(p,s,txt){
    s.done=true;if(p.open)setGate(R.def,p.open,true);
    G.SND.quest();if(txt)G.toast(txt);barSig='';
  }
  function press(pi,j,net){
    if(!on()||(!net&&G.state!=='play'))return false;
    const p=R.def.puz[pi],s=R.st[pi];if(!p||p.k!=='seq'||s.done||s.lock>0)return false;
    if(hostHere()&&!net){send({a:'act',k:'press',i:pi,j});G.beep(392+j*98,.08,'square',.03);return true;}
    if(s.order[s.step]===j){
      s.down[j]=1;s.step++;G.beep(392+j*98,.16,'square',.06);
      if(s.step>=s.order.length)solved(p,s,'Richtig! Ein Gitter öffnet sich.');
      return true;
    }
    /* falsch: alles zurück, Zombies erscheinen */
    s.step=0;s.down=[0,0,0,0];s.lock=SEQ_LOCK;s.bad++;R.wrong++;fitSeq(s);
    G.beep(110,.4,'sawtooth',.08,-30);G.toast('Falsch! Die Steine an der Wand zeigen die Reihenfolge.');
    let live=0;for(const z of G.zombies)if(z.dgSeq&&alive(z))live++;
    const zk=R.def.zk;
    for(let i=0;i<SEQ_ADD&&live<SEQ_MAX;i++,live++){const a=p.zs[i%p.zs.length];spawnZ(zk,a[0]+rnd(-.4,.4),a[1]+rnd(-.4,.4),1,{dgSeq:1});}
    return false;
  }
  /* Reihenfolge passend zur Spielerzahl: allein 4 Schalter (jeder einmal), zu mehreren länger (Schalter kommen dann mehrmals dran).
     Wird nur geändert, solange noch kein Schalter richtig gedrückt ist. */
  function fitSeq(s){
    if(!s||s.done||s.step>0||hostHere())return;const want=MP.seq[np()-1];if(s.order.length===want)return;
    const o=[0,1,2,3];for(let i=3;i>0;i--){const j=Math.floor(rng()*(i+1)),q=o[i];o[i]=o[j];o[j]=q;}
    while(o.length<want){let c;do c=Math.floor(rng()*4);while(c===o[o.length-1]);o.push(c);}
    s.order=o;s.down=[0,0,0,0];barSig='';
  }
  function bowChest(){
    if(!on()||G.state!=='play')return false;
    const S=G.S,dd=D();let lentBow=false,lentArr=0;
    if(!(S.bow>=0)){
      if(!dd.lend)dd.lend={bow:false,a0:S.arrows[0]||0};
      dd.lend.bow=true;S.bow=0;lentBow=true;
      if(S.hot.indexOf('bow')<0){let put=false;for(let i=1;i<G.slotCount();i++)if(!S.hot[i]){S.hot[i]='bow';put=true;break;}if(!put)S.hot[1]='bow';}
    }
    if(G.arrowCount()<LEND_N){
      if(!dd.lend)dd.lend={bow:false,a0:S.arrows[0]||0};
      lentArr=LEND_N-G.arrowCount();S.arrows[0]=(S.arrows[0]||0)+lentArr;
    }
    if(G.resetSig)G.resetSig();
    if(lentBow||lentArr){R.lent=true;G.SND.buy();
      G.toast(lentBow?'Geliehen: ein Holzbogen und '+LEND_N+' Pfeile. Nimm den Bogen in die Hand und triff die Zielscheibe!':'Geliehen: '+lentArr+' Pfeile. Triff die Zielscheibe hinter dem Gitter!');}
    else G.toast('Die Kiste ist leer. Du hast schon Bogen und Pfeile. Triff die Zielscheibe hinter dem Gitter!');
    return lentBow||lentArr>0;
  }
  /* Geliehenes kommt beim Verlassen wieder weg */
  function unlend(){
    const dd=D(),S=G.S,l=dd.lend;if(!l)return;
    if(l.bow){const own=S.ownB&&S.ownB.length;
      if(!own){S.bow=-1;const i=S.hot.indexOf('bow');if(i>=0){S.hot[i]=null;if(S.sel===i)S.sel=0;}}
      else if(!S.ownB.includes(S.bow))S.bow=S.ownB[0];}
    S.arrows[0]=Math.min(S.arrows[0]||0,l.a0||0);
    dd.lend=null;if(G.resetSig)G.resetSig();
  }
  function arrowHit(tx,ty,tz,r,dt){
    const sh=window.MVZ&&window.MVZ.shots;if(!sh||!sh.length)return false;
    for(const a of sh){
      if(!(a.life>0))continue;
      const dx=a.vx*dt,dy=a.vy*dt,dz=a.vz*dt,l2=dx*dx+dy*dy+dz*dz;if(l2<1e-9)continue;
      const t=clamp(((tx-a.x)*dx+(ty-a.y)*dy+(tz-a.z)*dz)/l2,0,1);
      if(hyp(a.x+dx*t-tx,a.y+dy*t-ty,a.z+dz*t-tz)>r)continue;
      a.life=0;return true;}
    return false;
  }
  /* Mehrspieler: wer noch draußen steht, wird zu dem geholt, der den Raum betreten hat (sonst wäre er hinter dem Gitter ausgesperrt) */
  function pullTo(x,z,txt){
    if(G.state!=='play'||!(x>0))return false;
    P.x=x+rnd(-.6,.6);P.z=z+rnd(-.6,.6);P.y=0;P.vy=0;P.kx=P.kz=0;P.protect=Math.max(P.protect,1.5);
    G.puff(P.x,1,P.z,[.6,.5,.9],12);G.toast(txt||'Du wirst zu den anderen geholt. Das Gitter geht gleich zu.');return true;
  }
  function trigBody(p){for(const b of bodies())if(inRect(p.trig,b.x,b.z))return b;return null;}
  function startFight(p,s,b){
    s.state=1;s.px=b?b.x:P.x;s.pz=b?b.z:P.z;
    if(b&&b!==P&&!inRect(p.trig,P.x,P.z))pullTo(s.px,s.pz,'Du wirst zu den anderen in den Kampfraum geholt.');
    for(const id of p.shut)setGate(R.def,id,false);
    for(const q of p.zs)spawnZ(q[0],q[1],q[2],q[3],{dgF:p.i+1});
    s.left=p.zs.length;
    G.banner('Kampfraum!');G.toast('Das Gitter ist zu! Besiege alle Zombies.');barSig='';
  }
  function guardStats(def){
    const g=def.guard,ar=G.shared.arena;let ref=G.damage()/(P.buff>0?2.5:1);
    try{if(ar&&ar.baseDmg)ref=Math.max(ref,ar.baseDmg());}catch(e){}
    return{hp:Math.max(g.type.hp,Math.round(G_HITS*ref)),dmg:Math.max(g.type.dmg,Math.round(G_PART*G.maxHp()))};
  }
  function startGuard(p,s,b){
    const def=R.def,g=def.guard,v=guardStats(def);
    s.state=1;s.px=b?b.x:P.x;s.pz=b?b.z:P.z;
    if(b&&b!==P&&!inRect(p.trig,P.x,P.z))pullTo(s.px,s.pz,'Du wirst zu den anderen zum Wächter geholt.');
    for(const id of p.shut)setGate(def,id,false);
    const z=spawnZ(g.k,p.at[0],p.at[1],1,{dgBoss:1,t:Object.assign({},g.type,{dmg:v.dmg}),speed:g.speed});
    z.hp=z.max=v.hp;G.puff(p.at[0],1.5,p.at[1],[.6,.5,.8],24);
    R.guard={z,p,s,mode:'walk',t:rnd(2.5,3.5),i:0,pat:'',dmg:v.dmg,speed:g.speed,cx:0,cz:0,ax:0,az:1,len:0,left:0,hit:false,yaw:0};
    G.banner(g.name+'!');G.toast(g.name+', '+g.title+', bewacht den Schatz. Weich seinen roten Zeichen aus!');
    G.beep(62,1,'sawtooth',.09,-16);G.noise(.6,.2,220);barSig='';
  }
  function hitPlayer(dmg,x,z,push){
    if(P.inv>0||P.protect>0||G.state!=='play')return false;
    if(G.damagePlayer(dmg,false,{x,z,dg:true})===0)return false;
    const dx=P.x-x,dz=P.z-z,l=hyp(dx,dz)||1;P.kx+=dx/l*push;P.kz+=dz/l*push;return true;
  }
  function guardAI(dt){
    const g=R.guard;if(!g||!alive(g.z))return;
    const z=g.z;g.t-=dt;
    if(g.mode==='walk'){
      if(g.t>0)return;
      const pats=R.def.guard.pat;g.pat=pats[g.i++%pats.length];g.mode='warn';z.speed=0;g.hit=false;
      if(g.pat==='stomp'){g.t=STOMP.warn;g.cx=z.x;g.cz=z.z;G.beep(90,STOMP.warn,'sawtooth',.06,60);}
      else{g.t=DASH.warn;const dx=P.x-z.x,dz=P.z-z.z,l=hyp(dx,dz)||1;g.ax=dx/l;g.az=dz/l;g.cx=z.x;g.cz=z.z;g.yaw=Math.atan2(g.ax,g.az);
        /* so weit kommt er, bis eine Wand im Weg ist */
        let len=0;probe.y=0;for(;len<DASH.len;len+=.5){probe.x=z.x+g.ax*(len+.5);probe.z=z.z+g.az*(len+.5);const px=probe.x,pz=probe.z;G.collide(probe,.6,true);if(hyp(probe.x-px,probe.z-pz)>.05)break;}
        g.len=Math.max(1,len);G.beep(140,DASH.warn,'square',.05,240);}
      return;
    }
    z.atkCd=Math.max(z.atkCd,.6);z.wind=0;
    if(g.mode==='warn'){
      if(g.t>0)return;
      if(g.pat==='stomp'){
        fx.push({x:g.cx,z:g.cz,t:0,r:STOMP.r});G.noise(.5,.35,160);G.beep(55,.5,'sawtooth',.1,-20);G.puff(g.cx,.3,g.cz,[.5,.45,.4],20);
        if(hyp(P.x-g.cx,P.z-g.cz)<=STOMP.r)hitPlayer(g.dmg*STOMP.mul,g.cx,g.cz,10);
        g.mode='rest';g.t=STOMP.rest;
      }else{g.mode='dash';g.left=g.len;}
      return;
    }
    if(g.mode==='dash'){
      const st=Math.min(g.left,DASH.v*dt),nx=z.x+g.ax*st,nz=z.z+g.az*st;
      z.x=nx;z.z=nz;z.kx=z.kz=0;G.collide(z,.6,true);g.left-=st;z.walk+=dt*18;
      const wall=hyp(z.x-nx,z.z-nz)>.04;
      if(!g.hit&&hyp(P.x-z.x,P.z-z.z)<DASH.w*.5+.7&&hitPlayer(g.dmg*DASH.mul,z.x-g.ax,z.z-g.az,12))g.hit=true;
      if(wall||g.left<=0){g.mode='rest';g.t=DASH.rest;if(wall){G.noise(.4,.3,300);G.puff(z.x,1.2,z.z,[.6,.6,.65],14);G.floatText(z.x,z.y+2.2*R.def.guard.size,z.z,'Benommen!','hs');}}
      return;
    }
    if(g.t<=0){g.mode='walk';z.speed=g.speed;g.t=rnd(STOMP.every[0],STOMP.every[1]);}
  }
  HOOK.zombie.push(z=>{
    if(!z.dg||!R)return;
    z.aggro=true;
    const g=R.guard;if(g&&g.z===z&&g.pat==='dash'&&(g.mode==='warn'||g.mode==='dash'))z.yaw=g.yaw;
  });
  function win(){
    const dd=D(),n=R.n,t=R.t,first=!(dd.done[n]>0);
    R.won=true;R.winT=t;
    dd.done[n]=(dd.done[n]||0)+1;if(!(dd.best[n]>0)||t<dd.best[n])dd.best[n]=Math.round(t*10)/10;
    if(t<FAST)dd.fast=1;
    lastWin={n,t,first};
    G.banner('Wächter besiegt!');G.toast('Die Schatzkammer ist offen. Hol dir die Kiste!');
    for(let i=0;i<4;i++)setTimeout(()=>G.beep([392,523,659,784][i],i===3?.5:.14,'square',.06),i*130);
    G.save();
  }
  HOOK.kill.push(z=>{
    if(!R||!z.dg)return;
    if(z.dgF){const p=R.def.puz[z.dgF-1],s=R.st[z.dgF-1];if(!p||s.state!==1)return;
      let left=0;for(const q of G.zombies)if(q!==z&&q.dgF===z.dgF&&alive(q))left++;
      s.left=left;barSig='';
      if(!left){s.state=2;s.done=true;layKey(z.x,z.z);for(const id of p.shut)setGate(R.def,id,true);
        G.SND.quest();G.banner('Geschafft!');G.toast('Der letzte Zombie hat einen Schlüssel fallen lassen. Heb ihn auf!');}
      return;}
    const g=R.guard;
    if(g&&g.z===z){const p=g.p;g.s.state=2;g.s.done=true;R.guard=null;
      for(const id of p.shut)setGate(R.def,id,true,true);setGate(R.def,p.open,true);
      win();}
  });
  HOOK.takeItem.push(it=>{
    if(!it||it.k!=='dgkey')return undefined;
    if(R&&hostHere()){const q=G.drops.find(o=>o.it===it);send({a:'act',k:'key',x:q?+q.x.toFixed(1):P.x,z:q?+q.z.toFixed(1):P.z});
      G.toast('Schlüssel gefunden! Er gehört euch allen.');G.beep(784,.1,'square',.05);return true;}
    if(R){R.keys++;barSig='';G.toast('Schlüssel gefunden! Damit geht eine verschlossene Tür auf.');G.beep(784,.1,'square',.05);setTimeout(()=>G.beep(1047,.18,'square',.05),90);}
    return true;
  });
  /* Schaden im Verlies: Wetter (ohne Quelle) zählt nicht, Nacht und Events ändern die Verlies-Zombies nicht */
  HOOK.incoming.push((dmg,raw,src)=>{
    if(!isDg(G.S.world))return;
    if(raw&&!src)return 0;
    if(src&&src.dg&&src.t&&MOD.zDmg>0&&MOD.zDmg!==1)return dmg/MOD.zDmg;
  });

  /* ================= Ablauf ================= */
  function canEnter(n,force){
    if(R||back||modal||G.state!=='play'||isDg(G.S.world))return 'x';
    if(!force&&(G.S.world!==n||!spots[n]))return 'x';
    const sh=G.shared;
    if(sh.arena&&sh.arena.active)return 'Bring erst die Arena zu Ende.';
    if(sh.defense&&sh.defense.active)return 'Bring erst die Verteidigung zu Ende.';
    if((sh.boss&&sh.boss.active)||(sh.dragon&&sh.dragon.active))return 'Besiege erst den Boss, dann kannst du ins Verlies.';
    const ev=sh.events&&sh.events.event;if(ev&&ev.id==='wanderer'&&ev.w&&ev.w.follow)return 'Bring erst den Wanderer ins Lager.';
    return '';
  }
  function newRun(n){
    const def=DG[n];
    R={n,from:n,def,t:0,keys:0,keyTotal:0,keyUsed:0,room:1,won:false,winT:0,loot:null,guard:null,lent:false,wrong:0,foreign:0,fk:{},seen:{},st:[],tick:0,
      rid:Math.random().toString(36).slice(2,8),hostRid:null,synced:false,pulled:{},gw:null,syncT:0,helloT:0};
    syncSig='';
    for(const p of def.puz){
      if(p.k==='plates')R.st.push({on:[0,0,0],t:0,done:false,bad:0,sec:0});
      else if(p.k==='seq'){const o=[0,1,2,3];for(let i=3;i>0;i--){const j=Math.floor(rng()*(i+1)),q=o[i];o[i]=o[j];o[j]=q;}R.st.push({order:o,step:0,down:[0,0,0,0],lock:0,bad:0,done:false});}
      else if(p.k==='shot')R.st.push({done:false});
      else R.st.push({state:0,left:0,done:false});}
    for(const id in def.gates){const g=def.gates[id];g.open=false;g.u=0;g.unlocked=false;if(g.solid)g.solid.dead=false;if(g.it){g.it.x=g.cx;g.it.z=g.cz;}}
    def.itChest.x=def.itChest.hx;def.itChest.z=def.itChest.hz;
    for(const k of def.keys||[])layKey(k[0],k[1]);
    fx.length=0;quitT=0;strandT=0;snap.ok=false;barSig='';texts();
  }
  function enter(n,force){
    const def=DG[n];if(!def)return false;
    const why=canEnter(n,force);if(why){if(why!=='x'){G.toast(why);G.SND.no();}return false;}
    hideInfo();
    const S=G.S,dd=D();
    dd.from=n;dd.run=1;dd.seen=true;S.maps[def.idx]=true;
    leaving=true;try{G.travel(def.idx);}finally{leaving=false;}
    newRun(n);clearAnimals();
    G.beep(98,.6,'sine',.07,-20);
    return true;
  }
  function endRun(){
    unlend();R=null;fx.length=0;quitT=0;barSig='';D().run=0;
    if(modal){lootEl.hidden=true;modal=false;if(G.state==='modal')G.setState('play');}
  }
  const homeOf=from=>from>=0&&from<DG.length?from:0;
  /* vor den Höhleneingang der Herkunftswelt */
  function goOut(from){
    const to=homeOf(from);
    leaving=true;try{G.travel(to);}finally{leaving=false;}
    const s=spots[to];
    if(s){P.x=s.out.x;P.z=s.out.z;P.y=0;P.vy=0;P.kx=P.kz=0;P.yaw=Math.atan2(s.dir[0],-s.dir[1]);P.pitch=0;}
    P.protect=Math.max(P.protect,3);
  }
  /* ins Lager der Herkunftswelt (Tod, Neuladen) */
  function goCamp(from){
    const to=homeOf(from),L=G.LAGER_SPAWN,S=G.S;
    if(S.world!==to){leaving=true;try{G.travel(to);}finally{leaving=false;}}
    P.x=L.x;P.z=L.z;P.y=0;P.vy=0;P.yaw=L.yaw;P.pitch=0;P.kx=P.kz=0;P.protect=Math.max(P.protect,4);
    S.hp=G.maxHp();P.stam=G.stamMax();D().run=0;
  }
  function leave(){
    if(!on()||(G.state!=='play'&&G.state!=='modal'))return false;
    const from=R.from,won=R.won,t=R.winT,name=R.def.name;
    endRun();goOut(from);
    if(won)later.push([2.6,()=>G.toast(name+' geschafft in '+mmss(t)+' Minuten!')]);
    G.save();
    return true;
  }
  function askLeave(){
    if(!on()||G.state!=='play')return false;
    const safe=R.won&&R.loot&&R.loot.given;
    if(safe||quitT>0){quitT=0;return leave();}
    quitT=QUIT_T;texts();G.SND.no();
    G.toast(R.won?'Die Schatzkiste ist noch zu! Wirklich gehen? Dann benutze den Stein noch einmal.':'Wirklich gehen? Das Verlies fängt dann von vorn an. Benutze den Stein noch einmal.');
    return false;
  }
  function abort(){
    if(!R)return;
    endRun();later.push([3.2,()=>G.toast('Du hast das Verlies verlassen.')]);
  }
  /* Was der Kern beim Tod zur Leiche gelegt hat, kommt sofort zurück (Muster aus der Arena) */
  function giveBack(){
    const S=G.S;let any=false;
    for(let i=S.corpses.length-1;i>=0;i--){const c=S.corpses[i];if(!isDg(c.w||0))continue;
      S.corpses.splice(i,1);any=true;
      S.coins+=c.coins||0;
      if(c.sword>0){if(!S.ownS.includes(c.sword))S.ownS.push(c.sword);if(c.sword>S.sword)S.sword=c.sword;}
      for(const id in c.food){if(!G.FOODS[id])continue;S.food[id]=(S.food[id]||0)+c.food[id];}}
    if(snap.ok){
      if(snap.sword>0&&S.ownS.includes(snap.sword)){S.sword=snap.sword;S.disarmed=false;}
      const hot=snap.hot.slice();
      for(let i=0;i<hot.length;i++){const h=hot[i];if(h&&G.FOODS[h]&&!(S.food[h]>0))hot[i]=null;}
      if(hot.indexOf('sword')>=0){S.hot=hot;S.sel=S.hot[snap.sel]?snap.sel:0;}
      snap.ok=false;
    }
    for(const id in S.food){if(S.hot.indexOf(id)>=0)continue;let done=false;for(let i=1;i<G.slotCount();i++)if(!S.hot[i]){S.hot[i]=id;done=true;break;}if(!done){for(let i=1;i<S.hot.length;i++)if(!S.hot[i]){S.hot[i]=id;break;}}}
    if(G.resetSig)G.resetSig();
    return any;
  }
  function clearAnimals(){try{const p=G.shared.pets;if(p&&p.animals&&p.animals.length)p.animals.length=0;}catch(e){}}
  /* Fremdes aus dem Verlies halten: Tiere, Wanderer- und Mannfred-Event */
  function calm(){
    clearAnimals();
    try{const e=G.shared.events,ev=e&&e.event;if(ev&&e.stop&&((ev.id==='wanderer'&&ev.w&&isDg(ev.w.world))||ev.id==='mannfred'))e.stop();}catch(err){}
  }

  HOOK.death.push(()=>{
    if(!isDg(G.S.world))return;
    giveBack();
    const from=R?R.from:(peek().from||0);
    if(R){unlend();R=null;fx.length=0;barSig='';}
    back={from};
    const e=G.$('deadTxt');if(e)e.textContent='Du wurdest im Verlies besiegt. Du hast nichts verloren: Münzen, Schwert und Essen sind noch da. Das Verlies fängt von vorn an.';
  });
  HOOK.respawn.push(()=>{
    if(!back)return;
    const b=back;back=null;
    goCamp(b.from);
    later.push([2.6,()=>G.toast('Du bist wieder im Lager. Im Verlies hast du nichts verloren.')]);
  });
  HOOK.world.push(i=>{
    hideInfo();fx.length=0;strandT=0;
    if(isDg(i))clearAnimals();
    else if(R&&!leaving)abort();
  });
  HOOK.start.push(()=>{
    d=null;const dd=D(),S=G.S;
    R=null;back=null;fx.length=0;later.length=0;snap.ok=false;armed=false;quitT=0;barSig='';modal=false;
    lootEl.hidden=true;infoEl.hidden=true;
    applyHp();unlend();giveBack();
    if(dd.run||isDg(S.world)){
      if(S.sword>0&&!S.ownS.includes(S.sword))S.ownS.push(S.sword);
      goCamp(dd.from);P.protect=6;
      later.push([2.5,()=>G.toast('Du bist wieder im Lager. Das Verlies fängt von vorn an.')]);
    }
    texts();bar();
  });

  HOOK.update.push(dt=>{
    if(G.state!=='play')return;
    const S=G.S;
    for(let i=0;i<later.length;i++){const l=later[i];l[0]-=dt;if(l[0]<=0){later.splice(i--,1);l[1]();}}
    if(infoT>0){infoT-=dt;if(infoT<=0||hyp(P.x-IT_ENT.x,P.z-IT_ENT.z)>INFO_R)hideInfo();}
    if(quitT>0){quitT-=dt;if(quitT<=0)texts();}
    for(let i=fx.length-1;i>=0;i--){fx[i].t+=dt;if(fx[i].t>=.5)fx.splice(i,1);}
    const def=byIdx[S.world];
    if(!def){
      if(R)abort();
      /* einmaliger Hinweis, wenn man einen Eingang zum ersten Mal aus der Nähe sieht */
      hintT-=dt;
      if(hintT<=0){hintT=.5;const s=spots[S.world];if(s&&!peek().seen&&hyp(P.x-s.x,P.z-s.z)<11){D().seen=true;G.toast('Eine dunkle Höhle! Das ist der Eingang zu einem Verlies mit Rätseln und einem Schatz.');}}
      return;
    }
    /* Stimmung: Im Berg ist es immer gleich dunkel, egal ob draußen Tag, Nacht oder Nebel ist */
    MOD.fog[0]=FOG[0];MOD.fog[1]=FOG[1];for(let j=0;j<3;j++){MOD.sky[j]=SKY[j];MOD.light[j]=LIGHT[j];}
    if(!R||R.def!==def){
      /* im Verlies ohne Lauf (sollte nie vorkommen): zurück ins Lager */
      if(!back){strandT+=dt;if(strandT>1.5){strandT=0;R=null;goCamp(peek().from||0);G.toast('Das Verlies ist gerade geschlossen.');}}
      return;
    }
    R.t+=dt;
    {const h=S.hot,sh=snap.hot;sh.length=h.length;for(let i=0;i<h.length;i++)sh[i]=h[i];snap.sel=S.sel;snap.sword=S.disarmed&&S.drop?S.drop.sword:S.sword;snap.ok=true;}
    /* nur Verlies-Zombies */
    for(const z of G.zombies)if(!z.dg&&!z.net&&!z.dead){z.dead=true;R.foreign++;const k=z.t&&z.t.k||'?';R.fk[k]=(R.fk[k]||0)+1;}
    calmT-=dt;if(calmT<=0){calmT=1;calm();
      /* Raum-Nummer und Sicherheitsnetz für Schlüssel */
      for(const rm of def.rooms)if(inRect(rm.r,P.x,P.z)){if(R.room!==rm.no){R.room=rm.no;barSig='';}break;}
      let lying=0;for(const q of G.drops)if(q.it&&q.it.k==='dgkey')lying++;
      if(!hostHere()&&R.keys+R.keyUsed+lying<R.keyTotal){G.drops.push({x:P.x,z:P.z,it:{k:'dgkey'},gy:0});}
    }
    for(const id in def.gates){const g=def.gates[id],to=g.open?1:0;if(g.u!==to)g.u=clamp(g.u+(to>g.u?1:-1)*dt/.7,0,1);}
    /* Rätsel */
    for(let i=0;i<def.puz.length;i++){
      const p=def.puz[i],s=R.st[i];
      if(p.k==='seq'&&p.room!==R.room&&calmT===1)fitSeq(s);
      if(p.room===R.room&&!R.seen[i]&&!s.done){R.seen[i]=1;const pn=np();
        if(p.k==='plates')G.toast(pn<2?'Drei Druckplatten! Tritt auf alle drei, bevor die Uhr abläuft ('+PLATE_T+' Sekunden).'
          :'Drei Druckplatten! Tretet auf alle drei ('+MP.plateT[pn-1]+' Sekunden). Am Ende müssen '+MP.hold[pn-1]+' von euch gleichzeitig auf Platten stehen.');
        else if(p.k==='seq'){fitSeq(s);G.toast(pn<2?'Vier Schalter! Die bunten Steine an der Wand zeigen die Reihenfolge.':'Vier Schalter! Die bunten Steine an der Wand zeigen die Reihenfolge. Zu '+['','','zweit','dritt','viert'][pn]+' sind es '+s.order.length+' Steine.');}
        else if(p.k==='shot')G.toast('Hinter dem Gitter hängt eine Zielscheibe. Triff sie mit einem Pfeil! Einen Bogen findest du in der Kiste.');}
      if(p.k==='plates'){
        if(s.done||hostHere())continue;
        let n=0,held=0;const pn=np(),pT=pn<2?PLATE_T:MP.plateT[pn-1],bs=pn<2?null:bodies();
        for(let j=0;j<3;j++){
          const occ=pn<2?(P.y<.4&&hyp(P.x-p.at[j][0],P.z-p.at[j][1])<PLATE_R):bs.some(b=>(b.y||0)<.4&&hyp(b.x-p.at[j][0],b.z-p.at[j][1])<PLATE_R);
          if(occ)held++;
          if(!s.on[j]&&occ){if(!s.on[0]&&!s.on[1]&&!s.on[2]){s.t=pT;s.sec=pT;}s.on[j]=1;G.beep(523+j*131,.16,'square',.06);barSig='';}
          n+=s.on[j];}
        if(n>=3&&(pn<2||held>=MP.hold[pn-1])){solved(p,s,'Alle drei Platten! Ein Gitter öffnet sich.');continue;}
        if(n>=3&&!s.told){s.told=1;G.toast('Alle drei leuchten! Jetzt müssen '+MP.hold[pn-1]+' von euch gleichzeitig auf den Platten stehen.');}
        if(n>0){s.t-=dt;
          const sec=Math.ceil(s.t);if(sec!==s.sec){s.sec=sec;barSig='';if(sec>0)G.beep(sec<=3?1100:800,.05,'square',.05);}
          if(s.t<=0){s.on=[0,0,0];s.t=0;s.told=0;s.bad++;R.wrong++;barSig='';G.beep(110,.4,'sawtooth',.08,-30);G.toast('Zu langsam! Die Platten sind wieder aus. Versuch es noch einmal.');}}
      }else if(p.k==='seq'){if(s.lock>0)s.lock-=dt;}
      else if(p.k==='shot'){
        if(!s.done&&arrowHit(p.target[0],1.6,p.target[1],MP.target[np()-1],dt)){G.puff(p.target[0],1.6,p.target[1],[1,.9,.3],12);
          if(hostHere()){send({a:'act',k:'shot',i});G.toast('Treffer!');}else solved(p,s,'Treffer! Ein Gitter öffnet sich.');}
      }else if(p.k==='fight'){if(s.state===0&&!hostHere()){const b=trigBody(p);if(b)startFight(p,s,b);}}
      else if(p.k==='guard'){if(s.state===0&&!hostHere()){const b=trigBody(p);if(b)startGuard(p,s,b);}}
    }
    guardAI(dt);
    netTick(dt);
  });

  /* ================= Mehrspieler: Stand teilen ================= */
  let syncT=0,syncAge=0,syncSig='';
  function snapshot(){
    const def=R.def,g=R.guard;
    return{n:def.n,rid:R.rid,k:R.keys,kt:R.keyTotal,ku:R.keyUsed,won:R.won?1:0,wt:Math.round(R.winT*10)/10,
      g:Object.keys(def.gates).map(id=>{const q=def.gates[id];return(q.open?1:0)|(q.unlocked?2:0);}),
      p:R.st.map((s,i)=>{const k=def.puz[i].k;
        if(k==='plates')return[s.on.join(''),Math.ceil(s.t),s.done?1:0,s.bad|0];
        if(k==='seq')return[s.order.join(''),s.step,s.done?1:0,s.lock>0?1:0,s.bad|0];
        if(k==='shot')return[s.done?1:0];
        return[s.state,s.left,s.done?1:0,Math.round((s.px||0)*10)/10,Math.round((s.pz||0)*10)/10];}),
      kd:G.drops.filter(q=>q.it&&q.it.k==='dgkey').map(q=>[Math.round(q.x*10)/10,Math.round(q.z*10)/10]),
      gd:g&&alive(g.z)?{m:g.mode,p:g.pat,x:Math.round(g.cx*10)/10,z:Math.round(g.cz*10)/10,l:Math.round(g.len*10)/10,y:Math.round(g.yaw*100)/100,d:Math.round(g.dmg)}:null};
  }
  function pushState(force){
    if(!R||!on())return;
    const st=snapshot(),sig=JSON.stringify(st);
    if(!force&&sig===syncSig&&syncAge<SYNC_MAX)return;
    syncSig=sig;syncAge=0;st.a='st';send(st,!force);
  }
  G.mpChans=G.mpChans||{};
  G.mpChans[CH]=(d,from)=>{try{got(d,from|0);}catch(e){console.error('Mod-Fehler',e);}};
  function got(d,from){
    if(!d||!R||!on())return;
    if(role()==='host'){
      if(d.a==='hello'){pushState(true);return;}
      if(d.a!=='act')return;
      const def=R.def;
      if(d.k==='press')press(d.i|0,d.j|0,true);
      else if(d.k==='unlock')unlock(String(d.id),true);
      else if(d.k==='shot'){const i=d.i|0,p=def.puz[i],s=R.st[i];if(p&&p.k==='shot'&&!s.done){G.puff(p.target[0],1.6,p.target[1],[1,.9,.3],12);solved(p,s,'Treffer! Ein Gitter öffnet sich.');}}
      else if(d.k==='key'){let best=-1,bd=3;G.drops.forEach((q,i)=>{if(q.it&&q.it.k==='dgkey'){const e=hyp(q.x-(+d.x||0),q.z-(+d.z||0));if(e<bd){bd=e;best=i;}}});
        if(best>=0){G.drops.splice(best,1);R.keys++;barSig='';G.toast('Ein Mitspieler hat einen Schlüssel gefunden. Er gehört euch allen.');G.beep(784,.1,'square',.05);}}
      pushState(true);return;}
    if(d.a==='st'&&hostHere())apply(d);
  }
  /* Gast: Stand des Gastgebers übernehmen. Meldungen und Töne kommen aus den Änderungen */
  function apply(d){
    const def=R.def;if((d.n|0)!==def.n)return;
    const fresh=R.hostRid!==d.rid;R.hostRid=d.rid;R.synced=true;R.syncT=0;
    if(fresh){R.pulled={};fx.length=0;}
    const ids=Object.keys(def.gates);
    ids.forEach((id,i)=>{const v=d.g[i]|0,g=def.gates[id],un=!!(v&2);
      if(g.unlocked!==un){g.unlocked=un;if(g.it){g.it.x=un?-999:g.cx;g.it.z=un?-999:g.cz;}}
      setGate(def,id,!!(v&1),fresh);});
    R.keys=d.k|0;R.keyTotal=d.kt|0;R.keyUsed=d.ku|0;
    def.puz.forEach((p,i)=>{const s=R.st[i],q=d.p[i];if(!q)return;
      if(p.k==='plates'){const on=String(q[0]).split('').map(Number),was=s.on.reduce((a,b)=>a+b,0),now=on.reduce((a,b)=>a+b,0);
        if(!fresh){if(now>was)G.beep(523+now*131,.16,'square',.06);if((q[3]|0)>(s.bad|0)&&!q[2])G.toast('Zu langsam! Die Platten sind wieder aus. Versucht es noch einmal.');}
        s.on=on;s.t=+q[1]||0;s.bad=q[3]|0;if(q[2]&&!s.done&&!fresh){G.SND.quest();G.toast('Alle drei Platten! Ein Gitter öffnet sich.');}s.done=!!q[2];}
      else if(p.k==='seq'){const order=String(q[0]).split('').map(Number),step=q[1]|0;
        if(!fresh&&s.order.join('')===order.join('')){if(step>s.step)G.beep(392+order[step-1]*98,.16,'square',.06);if((q[4]|0)>(s.bad|0)&&!q[2]){G.beep(110,.4,'sawtooth',.08,-30);G.toast('Falsch! Die Steine an der Wand zeigen die Reihenfolge.');}}
        s.order=order;s.step=step;s.down=[0,0,0,0];for(let j=0;j<step;j++)s.down[order[j]]=1;s.lock=q[3]?SEQ_LOCK:0;s.bad=q[4]|0;
        if(q[2]&&!s.done&&!fresh){G.SND.quest();G.toast('Richtig! Ein Gitter öffnet sich.');}s.done=!!q[2];}
      else if(p.k==='shot'){if(q[0]&&!s.done&&!fresh){G.SND.quest();G.toast('Treffer! Ein Gitter öffnet sich.');}s.done=!!q[0];}
      else{const st=q[0]|0;
        if(!fresh&&st===1&&s.state===0){if(p.k==='fight'){G.banner('Kampfraum!');G.toast('Das Gitter ist zu! Besiegt alle Zombies.');}else{G.banner(def.guard.name+'!');G.toast(def.guard.name+', '+def.guard.title+', bewacht den Schatz. Weich seinen roten Zeichen aus!');}}
        if(!fresh&&st===2&&s.state===1&&p.k==='fight'){G.SND.quest();G.banner('Geschafft!');G.toast('Der letzte Zombie hat einen Schlüssel fallen lassen. Er gehört euch allen.');}
        s.state=st;s.left=q[1]|0;s.done=!!q[2];s.px=+q[3]||0;s.pz=+q[4]||0;
        /* Kampf läuft und ich stehe draußen: zu den anderen holen, damit mich das Gitter nicht aussperrt */
        if(st===1&&!R.pulled[i]&&!inRect(p.trig,P.x,P.z)){if(pullTo(s.px,s.pz,p.k==='fight'?'Du wirst zu den anderen in den Kampfraum geholt.':'Du wirst zu den anderen zum Wächter geholt.'))R.pulled[i]=1;}
        if(st!==1)R.pulled[i]=0;}
    });
    /* Schlüssel am Boden wie beim Gastgeber */
    const kd=Array.isArray(d.kd)?d.kd:[],mine=G.drops.filter(q=>q.it&&q.it.k==='dgkey'),sig=kd.map(a=>a.join(',')).join(';');
    if(sig!==mine.map(q=>Math.round(q.x*10)/10+','+Math.round(q.z*10)/10).join(';')){
      for(let i=G.drops.length-1;i>=0;i--){const q=G.drops[i];if(q.it&&q.it.k==='dgkey')G.drops.splice(i,1);}
      for(const a of kd)G.drops.push({x:+a[0],z:+a[1],it:{k:'dgkey',net:1},gy:0});}
    /* Wächter-Zeichen des Gastgebers: Ich weiche selbst aus und werde selbst getroffen */
    const gd=d.gd,gw=R.gw;
    if(gd&&gd.m==='warn'&&(!gw||gw.mode!=='warn'))R.gw={mode:'warn',pat:gd.p,cx:+gd.x,cz:+gd.z,len:+gd.l,yaw:+gd.y,dmg:+gd.d,t:gd.p==='stomp'?STOMP.warn:DASH.warn,hit:false};
    else if(gw&&gd&&gd.m==='dash'&&gw.mode!=='dash'){gw.mode='dash';gw.dt=DASH.len/DASH.v+.3;gw.ax=Math.sin(+gd.y);gw.az=Math.cos(+gd.y);}
    else if(gw&&(!gd||gd.m==='walk'||gd.m==='rest')){if(gw.mode==='warn'&&gw.pat==='stomp')guestStomp(gw);R.gw=null;}
    if(d.won&&!R.won){R.t=+d.wt||R.t;win();}
    barSig='';
  }
  function guestStomp(gw){
    fx.push({x:gw.cx,z:gw.cz,t:0,r:STOMP.r});G.noise(.5,.35,160);G.puff(gw.cx,.3,gw.cz,[.5,.45,.4],20);
    if(hyp(P.x-gw.cx,P.z-gw.cz)<=STOMP.r)hitPlayer(gw.dmg*STOMP.mul,gw.cx,gw.cz,10);
  }
  const mirrorGuard=()=>{if(!R)return null;const k=R.def.guard.k;for(const z of G.zombies)if(z.net&&z.t&&z.t.k===k&&alive(z))return z;return null;};
  function netTick(dt){
    if(!R)return;
    if(hostHere()){
      R.syncT=(R.syncT||0)+dt;R.helloT=(R.helloT||0)-dt;
      if((!R.synced||R.syncT>4)&&R.helloT<=0){R.helloT=2;send({a:'hello'});}   // Vorschlag: alle 2 s nachfragen, bis der Stand da ist
      const gw=R.gw;
      if(gw){if(gw.mode==='warn'){gw.t-=dt;if(gw.t<=-.6&&gw.pat==='stomp'){guestStomp(gw);R.gw=null;}}
        else if(gw.mode==='dash'){gw.dt-=dt;const z=mirrorGuard();if(!gw.hit&&z&&hyp(P.x-z.x,P.z-z.z)<DASH.w*.5+.7){gw.hit=hitPlayer(gw.dmg*DASH.mul,z.x-gw.ax,z.z-gw.az,12);}if(gw.dt<=0)R.gw=null;}}
      return;}
    if(R.synced){
      /* Der Gastgeber ist weg (verlassen, gestorben, Verbindung weg): laufende Kämpfe fangen neu an, damit kein Gitter für immer zu bleibt */
      R.synced=false;R.gw=null;
      R.def.puz.forEach((p,i)=>{const s=R.st[i];if((p.k==='fight'||p.k==='guard')&&s.state===1&&!s.done){s.state=0;s.left=0;for(const id of p.shut)setGate(R.def,id,true,true);}});
      for(const q of G.drops)if(q.it&&q.it.k==='dgkey')q.it.net=0;
      barSig='';G.toast('Der Gastgeber ist nicht mehr im Verlies. Du spielst hier allein weiter.');
    }
    if(leadHere()){syncT+=dt;syncAge+=dt;if(syncT>=SYNC_T){syncT=0;pushState(false);}}
  }
  /* 13.12.: auch wenn beim Gastgeber ein Fenster offen ist (HOOK.update ruht), geht der Stand weiter an die Gäste (mods/mp.js ruft G.mpIdle) */
  (G.mpIdle=G.mpIdle||[]).push(dt=>{try{if(R&&leadHere()){syncT+=dt;syncAge+=dt;if(syncT>=SYNC_T){syncT=0;pushState(false);}}}catch(e){console.error('Mod-Fehler',e);}});

  /* ================= Schatzkiste ================= */
  function openChest(){
    if(!on()||G.state!=='play'||modal)return false;
    if(!R.won){G.toast('Die Kiste ist noch zu. Besiege erst den Wächter.');return false;}
    const dd=D(),S=G.S,n=R.n,def=R.def,sh=G.shared;
    if(!R.loot){
      const first=!dd.heart[n],zt=G.ZT[def.zk]||G.ZT.N,coins=Math.round(COIN_X*zt.coins*(first?1:AGAIN)),old=dd.owed[n]||0;
      R.loot={first,coins,old,left:coins+old,heart:first,stones:first&&sh.forge?2:0,scroll:first&&sh.scrolls?1:0,egg:first&&sh.companions&&sh.companions.giveEgg?1:0,given:false,took:0};
      dd.owed[n]=R.loot.left;
    }
    const L=R.loot;
    if(!L.given){
      L.given=true;try{G.SND.chest&&G.SND.chest(L.first?2:1);}catch(e){}
      if(L.heart){dd.heart[n]=1;dd.hearts=(dd.hearts||0)+1;applyHp();S.hp=Math.min(G.maxHp(),S.hp+HEART);}
      if(L.stones){G.mat('wstein',1);G.mat('rstein',1);}
      if(L.scroll){try{sh.scrolls.add(def.scroll,1,1);}catch(e){L.scroll=0;}}
      if(L.egg){try{sh.companions.giveEgg(1,false);}catch(e){L.egg=0;}}
    }
    const room=Math.max(0,G.bagCap()-S.coins),take=Math.floor(Math.min(L.left,room));
    if(take>0){G.addCoins(take);L.left-=take;L.took+=take;}
    dd.owed[n]=L.left;
    if(L.left<=0){def.itChest.x=def.itChest.z=-999;}
    showLoot(take);G.save();
    return true;
  }

  /* ================= Aussehen ================= */
  function drawEntrance(m,s){
    const mm=M.mul(M.tr(s.x,0,s.z),M.ry(s.rot)),st=G.T_STEIN,h=G.hash;
    /* Felsbogen aus Blöcken: vorn (z = 1) bleibt ein Loch, 2 breit und 2 hoch */
    for(let y=0;y<3;y++)for(let z=-2;z<2;z++)for(let x=-2;x<2;x++){
      if(z===1&&y<2&&(x===-1||x===0))continue;
      const v=.56+.22*h(s.x0+x*3+y*7,s.z0+z*5+y);m.box(mm,x,y?y:-.3,z,x+1,y+1,z+1,[v,v,v*1.03],1,st);}
    for(let z=-2;z<1;z++)for(let x=-1;x<1;x++){const v=.5+.2*h(s.x0+x*5,s.z0+z*3);m.box(mm,x-.2,3,z+.2,x+1.2,3.6,z+1,[v,v,v*1.03],1,st);}
    m.box(mm,-1,0,.98,1,2,1.5,C.dark);m.box(mm,-1,0,1.5,1,.06,2.6,[.2,.2,.22]);
    for(const e of[-1.5,1.5]){m.box(mm,e-.05,1.5,2,e+.05,1.95,2.14,C.wood);m.box(mm,e-.09,1.9,2.07,e+.09,1.98,2.25,C.wood2);}
    /* Moos und Schild */
    m.box(mm,-1.2,2.3,2,1.2,2.75,2.06,C.wood);m.box(mm,-1.05,2.38,2.06,1.05,2.67,2.08,C.wood2);
  }
  function drawDungeon(m,def){
    const st=G.T_STEIN,h=G.hash,tn=def.tint;
    for(const c of def.cells){const v=.2+.09*h(c[0]*3+1,c[1]*7+2),L=c[2];
      m.top(c[0],c[1],c[0]+1,c[1]+1,.03,[(v+L*.66)*tn[0],(v+L*.48)*tn[1],(v+L*.28)*tn[2]],1,st);}
    for(const c of def.walls){const x=c[0],z=c[1],L=c[2];
      for(let y=0;y<3;y++){const v=.42+.16*h(x*5+y*3,z*3+y*7),k=1-y*.08;m.box(null,x,y,z,x+1,y+1,z+1,[(v+L*.5)*tn[0]*k,(v+L*.36)*tn[1]*k,(v+L*.2)*tn[2]*k],1,st);}}
    for(const r of def.rects)m.top(r.x0,r.z0,r.x1,r.z1,3.02,[.06,.06,.08]);
    /* Fackel-Halter */
    for(const t of def.torches){const x=t.x+t.dx*.12,z=t.z+t.dz*.12;m.box(null,x-.05,1.45,z-.05,x+.05,1.95,z+.05,C.wood);m.box(null,x-.1,1.9,z-.1,x+.1,1.98,z+.1,C.wood2);}
    /* Rahmen der Reihenfolge-Steine und Rückwand der Zielscheibe */
    for(const p of def.puz){
      if(p.k==='seq'){const q=p.hint,ax=q.ax,nn=q.n,x=q.x+nn[0]*.04,z=q.z+nn[1]*.04,hx=Math.abs(ax[0])*1.9+.05,hz=Math.abs(ax[1])*1.9+.05;m.box(null,x-hx,1.15,z-hz,x+hx,2.35,z+hz,[.12,.12,.14]);}
      if(p.k==='shot'){m.box(null,p.target[0]-.06,0,p.target[1]-.06,p.target[0]+.06,1.2,p.target[1]+.06,C.wood);}
    }
    /* Schmuck in den Raumecken, je nach Verlies */
    for(const rm of def.rooms){const r=rm.r;if(!rm.no)continue;
      for(const cn of[[r[0],r[1],1,1],[r[2],r[1],-1,1],[r[0],r[3],1,-1],[r[2],r[3],-1,-1]]){
        const x=cn[0]+cn[2]*.5,z=cn[1]+cn[3]*.5,k=h(cn[0]*7+cn[1],cn[1]*3+cn[0]);
        if(def.n===0){m.box(null,x-.35,0,z-.12,x+.35,.22,z+.12,[.34,.22,.11]);m.box(null,x-.12,0,z-.35,x+.12,.3+k*.3,z+.35,[.3,.19,.09]);m.box(null,x-.2,.2,z-.2,x+.2,.42,z+.2,[.2,.46,.16]);}
        else if(def.n===1){m.box(null,x-.3,0,z-.3,x+.3,.5+k*.5,z+.3,[.5,.54,.62],1,st);m.box(null,x-.16,.5,z-.16,x+.16,1.1+k*.7,z+.16,[.58,.62,.7],1,st);}
        else{const c1=[.5,.85,1.2],c2=[1.1,.5,1.1];m.box(M.mul(M.tr(x,0,z),M.rz(.25*cn[2])),-.14,0,-.14,.14,.9+k*.6,.14,k>.5?c1:c2);m.box(M.mul(M.tr(x+cn[2]*.3,0,z+cn[3]*.2),M.rx(.3*cn[3])),-.09,0,-.09,.09,.5+k*.3,.09,k>.5?c2:c1);}
      }}
  }
  HOOK.stat.push((m,w,world)=>{const def=byIdx[world];if(def)drawDungeon(m,def);else if(spots[world])drawEntrance(m,spots[world]);});

  function flame(dyn,x,y,z,t,k){
    const f=.82+.18*Math.sin(t*11+k*2.3)+.08*Math.sin(t*23+k),s=.11*f;
    dyn.box(null,x-s,y,z-s,x+s,y+.3*f,z+s,lit(C.flame,f));dyn.box(null,x-s*.5,y+.04,z-s*.5,x+s*.5,y+.22*f,z+s*.5,lit(C.flame2));
  }
  function drawGate(dyn,g){
    const r=g.r,u=g.u,alongX=(r[2]-r[0])>(r[3]-r[1]),cx=(r[0]+r[2])/2,cz=(r[1]+r[3])/2,len=alongX?r[2]-r[0]:r[3]-r[1];
    const c=lit(g.lock&&!g.unlocked?[.8,.64,.22]:C.iron,1,lc2),y0=2.72*u,n=Math.round(len*2);
    for(let i=0;i<=n;i++){const p=-len/2+i*len/n;if(alongX)dyn.box(null,cx+p-.06,y0,cz-.06,cx+p+.06,3,cz+.06,c);else dyn.box(null,cx-.06,y0,cz+p-.06,cx+.06,3,cz+p+.06,c);}
    for(const y of[y0+.12,y0+(3-y0)*.5,2.86]){if(alongX)dyn.box(null,cx-len/2,y,cz-.05,cx+len/2,y+.12,cz+.05,c);else dyn.box(null,cx-.05,y,cz-len/2,cx+.05,y+.12,cz+len/2,c);}
    if(g.lock&&!g.unlocked){const k=lit(C.gold);dyn.box(null,cx-.24,1.05,cz-.24,cx+.24,1.55,cz+.24,k);dyn.box(null,cx-.07,1.2,cz-.26,cx+.07,1.36,cz+.26,C.dark);dyn.box(null,cx-.26,1.2,cz-.07,cx+.26,1.36,cz+.07,C.dark);}
  }
  function drawChest(dyn,x,z,open,gold,ax){
    const hx=ax?.4:.62,hz=ax?.62:.4;
    dyn.box(null,x-hx,0,z-hz,x+hx,.6,z+hz,lit(gold?[.55,.3,.12]:C.wood,1,lc2));
    dyn.box(null,x-hx-.03,.25,z-hz-.03,x+hx+.03,.35,z+hz+.03,lit(gold?C.gold:C.iron));
    if(open){dyn.box(null,x-hx,.6,z-hz,x+hx,1.2,z-hz+.12,lit(gold?[.6,.34,.14]:C.wood2,1,lc2));if(gold)dyn.box(null,x-hx+.1,.5,z-hz+.14,x+hx-.1,.62,z+hz-.1,lit(C.gold,.9));}
    else{dyn.box(null,x-hx,.6,z-hz,x+hx,.9,z+hz,lit(gold?[.6,.34,.14]:C.wood2,1,lc2));dyn.box(null,x-.08,.5,z+hz,x+.08,.7,z+hz+.04,lit(C.gold));}
  }
  function drawStone(dyn,dynT,x,z,t,hot){
    dyn.box(null,x-.5,0,z-.5,x+.5,.16,z+.5,lit(C.stone,1,lc2));dyn.box(null,x-.36,.16,z-.36,x+.36,1.3,z+.36,lit([.2,.19,.25],1,lc2));
    const c=lit(hot?C.red:C.rune,.75+.25*Math.sin(t*2.6));
    dyn.box(null,x-.2,1.3,z-.2,x+.2,1.36,z+.2,c);dyn.box(null,x-.22,.55,z+.36,x+.22,.9,z+.38,c);dyn.box(null,x-.22,.55,z-.38,x+.22,.9,z-.36,c);
    dyn.box(null,x+.36,.55,z-.22,x+.38,.9,z+.22,c);dyn.box(null,x-.38,.55,z-.22,x-.36,.9,z+.22,c);
    for(let i=0;i<3;i++){const u=(t*.45+i/3)%1;dynT.box(null,x-.26,1.4+u*1.3,z-.26,x+.26,1.5+u*1.3,z+.26,c,.4*(1-u));}
  }
  HOOK.render.push((dyn,dynT)=>{
    const t=G.time,def=byIdx[G.S.world];
    if(!def){
      const s=spots[G.S.world];if(!s||hyp(P.x-s.x,P.z-s.z)>90)return;
      for(let i=0;i<2;i++)flame(dyn,s.fl[i][0],1.98,s.fl[i][1],t,i);
      if(!peek().seen){const r=.14,mm=M.mul(M.tr(s.x,4.6+.1*Math.sin(t*3),s.z),M.mul(M.ry(t*2),M.rz(.785)));dyn.box(mm,-r,-r,-r,r,r,r,lit(C.gold));}
      return;
    }
    for(let i=0;i<def.torches.length;i++){const q=def.torches[i];if(hyp(q.x-P.x,q.z-P.z)<46)flame(dyn,q.x+q.dx*.12,1.98,q.z+q.dz*.12,t,i);}
    for(const id in def.gates)drawGate(dyn,def.gates[id]);
    for(const b of def.bars||[]){const c=lit(C.iron,1,lc2),zc=(b[1]+b[3])/2;
      for(let x=b[0];x<=b[2]+.01;x+=.5)dyn.box(null,x-.05,0,zc-.05,x+.05,3,zc+.05,c);
      for(const y of[.9,2])dyn.box(null,b[0],y,zc-.04,b[2],y+.1,zc+.04,c);}
    const run=R&&R.def===def?R:null;
    for(let i=0;i<def.puz.length;i++){
      const p=def.puz[i],s=run?run.st[i]:null;
      if(p.k==='plates'){for(let j=0;j<3;j++){const a=p.at[j],o=s&&(s.done||s.on[j]),pu=o?1:.55+.12*Math.sin(t*3+j);
        dyn.box(null,a[0]-.85,.03,a[1]-.85,a[0]+.85,o?.06:.12,a[1]+.85,lit(C.stone,1,lc2));
        dyn.box(null,a[0]-.7,o?.06:.12,a[1]-.7,a[0]+.7,o?.09:.16,a[1]+.7,o?lit(C.plateOn):lit([.75,.6,.25],pu));}}
      else if(p.k==='seq'){
        for(let j=0;j<4;j++){const a=p.at[j],dn=s&&(s.done||s.down[j]),bad=s&&s.lock>0;
          dyn.box(null,a[0]-.3,0,a[1]-.3,a[0]+.3,.9,a[1]+.3,lit(C.rock,.8,lc2));
          dyn.box(null,a[0]-.24,.9,a[1]-.24,a[0]+.24,dn?.96:1.12,a[1]+.24,lit(bad?C.red:SW_COL[j],dn?1.15:.8));}
        if(s){const q=p.hint,ax=q.ax,nn=q.n;
          const L=s.order.length,sp=Math.min(.9,3.6/L),hw=Math.min(.3,sp*.36),ds=Math.min(.16,sp*.9/L),dw=Math.min(.045,ds*.3);   // allein: 4 Steine wie bisher
          for(let j=0;j<L;j++){const o=(j-(L-1)/2)*sp,x=q.x+ax[0]*o+nn[0]*.1,z=q.z+ax[1]*o+nn[1]*.1,hx=Math.abs(ax[0])*hw+.04,hz=Math.abs(ax[1])*hw+.04;
            dyn.box(null,x-hx,1.6,z-hz,x+hx,2.2,z+hz,lit(SW_COL[s.order[j]],s.done?1.1:.95));
            /* Punkte darunter: 1 bis L */
            for(let e=0;e<=j;e++){const oo=(e-j/2)*ds,px=x+ax[0]*oo,pz=z+ax[1]*oo;dyn.box(null,px-(ax[0]?dw:.04),1.3,pz-(ax[1]?dw:.04),px+(ax[0]?dw:.04),1.39,pz+(ax[1]?dw:.04),lit(C.white));}}}
      }else if(p.k==='shot'){
        const x=p.target[0],z=p.target[1],ok=s&&s.done,nz=p.n[1],nx=p.n[0];
        const ring=(r,c,o)=>dyn.box(null,x-(nx?.03:r)+nx*o,1.6-r,z-(nz?.03:r)+nz*o,x+(nx?.03:r)+nx*o,1.6+r,z+(nz?.03:r)+nz*o,c);
        ring(.62,lit(ok?C.ok:C.red),0);ring(.44,lit(C.white),.03);ring(.26,lit(ok?C.ok:C.red),.06);ring(.1,lit(C.gold),.09);
        drawChest(dyn,p.chest[0],p.chest[1],!!(run&&run.lent),false,false);
      }
    }
    drawChest(dyn,def.chest[0],def.chest[1],!!(run&&run.loot),true,false);
    drawStone(dyn,dynT,def.exit[0],def.exit[1],t,quitT>0);drawStone(dyn,dynT,def.leave[0],def.leave[1],t+1,quitT>0);
    /* Vorwarnungen des Wächters */
    const g=run&&(run.guard||run.gw);
    if(g&&(!g.z||alive(g.z))&&g.mode==='warn'){
      const c=lit(C.warn);
      if(g.pat==='stomp'){const u=clamp(1-g.t/STOMP.warn,0,1),n=24,r=STOMP.r;
        for(let i=0;i<n;i++){const a=i/n*TAU;dynT.box(M.mul(M.tr(g.cx+Math.cos(a)*r,0,g.cz+Math.sin(a)*r),M.ry(-a)),-.09,.05,-r*.14,.09,.32,r*.14,c,.8);}
        const q=r*.66*u;dynT.box(null,g.cx-q,.05,g.cz-q,g.cx+q,.1,g.cz+q,c,.22+.15*u);dynT.box(M.mul(M.tr(g.cx,0,g.cz),M.ry(.785)),-q,.06,-q,q,.11,q,c,.22+.15*u);}
      else{const u=clamp(1-g.t/DASH.warn,0,1),mm=M.mul(M.tr(g.cx,0,g.cz),M.ry(g.yaw));
        dynT.box(mm,-DASH.w/2,.05,0,DASH.w/2,.1,g.len,c,.25+.3*u);dynT.box(mm,-DASH.w/2,.05,0,-DASH.w/2+.1,.3,g.len,c,.8);dynT.box(mm,DASH.w/2-.1,.05,0,DASH.w/2,.3,g.len,c,.8);}
    }
    for(const f of fx){const u=f.t/.5,n=24,r=f.r*(.3+.7*u),c=lit([1,.7,.4]);
      for(let i=0;i<n;i++){const a=i/n*TAU;dynT.box(M.mul(M.tr(f.x+Math.cos(a)*r,0,f.z+Math.sin(a)*r),M.ry(-a)),-.08,.05,-r*.14,.08,.6*(1-u)+.1,r*.14,c,.6*(1-u));}}
  });
  HOOK.dropDraw.push((dr,dyn)=>{
    if(!dr.it||dr.it.k!=='dgkey')return undefined;
    const t=G.time,mm=M.mul(M.tr(dr.x,.75+.1*Math.sin(t*3),dr.z),M.ry(t*2.2)),c=lit(C.gold);
    dyn.box(mm,-.05,-.3,-.03,.05,.12,.03,c);dyn.box(mm,-.16,.12,-.035,.16,.42,.035,c);dyn.box(mm,-.07,.2,-.04,.07,.34,.04,C.dark);
    dyn.box(mm,.05,-.3,-.03,.16,-.22,.03,c);dyn.box(mm,.05,-.16,-.03,.13,-.09,.03,c);
    return true;
  });
  /* Im Berg sieht man keinen Himmel: dunkle Hülle über Sonne, Mond und Sternen */
  HOOK.sky.push((mesh,ex,ey,ez)=>{if(isDg(G.S.world))mesh.box(null,ex-60,ey-60,ez-60,ex+60,ey+60,ez+60,SKY);});
  if(HOOK.mini)HOOK.mini.push((c,w)=>{
    const def=byIdx[G.S.world];
    if(def){
      c.fillStyle='#24262b';for(const r of def.rects)c.fillRect(w(r.x0),w(r.z0),w(r.x1-r.x0)+.5,w(r.z1-r.z0)+.5);
      for(const id in def.gates){const g=def.gates[id];if(g.open)continue;c.fillStyle=g.lock&&!g.unlocked?'#f4c430':'#9aa0aa';c.fillRect(w(g.r[0]),w(g.r[1]),Math.max(2,w(g.r[2]-g.r[0])),Math.max(2,w(g.r[3]-g.r[1])));}
      c.fillStyle='#f4c430';c.fillRect(w(def.chest[0])-2,w(def.chest[1])-2,4,4);
      c.fillStyle='#b98cff';c.fillRect(w(def.exit[0])-1,w(def.exit[1])-1,3,3);c.fillRect(w(def.leave[0])-1,w(def.leave[1])-1,3,3);
    }else{const s=spots[G.S.world];if(s){c.fillStyle='#3a3a40';c.fillRect(w(s.x0),w(s.z0),w(4),w(4));c.fillStyle='#f4c430';c.fillRect(w(s.x)-1,w(s.z)-1,3,3);}}
  });

  /* ================= Anzeige ================= */
  const KEY_ICON=()=>G.sprite('dg_key',['..yyy...','.y...y..','.y...y..','..yyy...','...y....','...yy...','...y....','...yy...'],{y:'#f4c430'});
  G.css(
    '#dgBar{position:absolute;top:62px;left:calc(min(300px,42vw) + 20px);right:calc(min(300px,42vw) + 20px);display:flex;justify-content:center;z-index:-1}'+
    '@media (max-width:940px){#dgBar{left:218px}}'+
    '#dgBar .plate{min-width:300px;max-width:100%;padding:5px 12px 6px;font-size:15px;border-left:5px solid #8a5cf0}'+
    '#dgBar .d1{display:flex;align-items:center;gap:12px;white-space:nowrap}'+
    '#dgBar .dn{font:700 15px var(--f-display);color:var(--gold)}'+
    '#dgBar .dr{flex:1}'+
    '#dgBar .dk{display:flex;align-items:center;gap:4px}'+
    '#dgBar .dk i{width:18px;height:18px;background:center/16px 16px no-repeat;image-rendering:pixelated}'+
    '#dgBar .dk.no{opacity:.4}'+
    '#dgBar .dt{font:700 16px var(--f-display);min-width:44px;text-align:right}'+
    '#dgBar .dt.hot{color:#ff8a80}'+
    '#dgBar .d2{display:flex;align-items:center;gap:8px;margin-top:4px;white-space:nowrap}'+
    '#dgBar .d2 b{color:#ff8a80;font:700 14px var(--f-display)}'+
    '#dgBar .gb{flex:1;min-width:80px;height:12px;background:#0c100d;border:2px solid var(--line)}'+
    '#dgBar .gb i{display:block;height:100%;width:100%;background:#e0453c}'+
    'body.touch #dgBar{top:36px;left:252px;right:calc(min(230px,36vw) + 8px)}'+
    'body.touch #dgBar .plate{min-width:0;padding:1px 6px 3px;font-size:11px;line-height:1.25;border-width:1px 1px 1px 4px}'+
    'body.touch #dgBar .d1{gap:6px}body.touch #dgBar .dn{font-size:11px}body.touch #dgBar .dt{font-size:12px;min-width:30px}'+
    'body.touch #dgBar .dk i{width:12px;height:12px;background-size:12px 12px}'+
    'body.touch #dgBar .d2{gap:5px;margin-top:2px}body.touch #dgBar .d2 b{font-size:10px}body.touch #dgBar .gb{height:6px;border-width:1px;min-width:40px}'+
    'body.dg-on #reset{display:none}'+
    '#dgInfo{position:absolute;left:50%;top:146px;transform:translateX(-50%);width:max-content;max-width:min(620px,64vw);padding:10px 16px;font-size:16px;line-height:1.35;text-align:center;border-color:#8a5cf0;z-index:6}'+
    '#dgInfo b{display:block;font:700 15px var(--f-display);color:var(--gold);margin-bottom:4px}'+
    '#dgInfo i{display:block;font-style:normal;color:var(--muted);font-size:14px;margin-top:5px}'+
    '#dgInfo small{display:block;font-size:14px;color:var(--gold);margin-top:6px}'+
    'body.touch #dgInfo{top:98px;max-width:56vw;font-size:12px;padding:5px 10px}body.touch #dgInfo b{font-size:11px;margin-bottom:2px}body.touch #dgInfo i{font-size:11px;margin-top:2px}body.touch #dgInfo small{font-size:11px;margin-top:3px}'+
    '.dgOv{position:fixed;inset:0;z-index:40;display:grid;place-items:center;padding:14px;background:rgba(6,6,12,.66);overflow:auto;touch-action:manipulation}'+
    '.dgBox{background:var(--panel);border:3px solid #0b0f0c;box-shadow:inset 0 0 0 3px var(--panel-2),0 10px 0 rgba(0,0,0,.35);padding:20px 24px 22px;max-width:min(520px,100%);text-align:center}'+
    '.dgBox h2{color:var(--gold);font-size:24px}'+
    '.dgBox .ds{margin:6px 0 14px;color:var(--muted)}'+
    '.dgRw{display:flex;align-items:center;gap:10px;background:var(--panel-2);border-left:5px solid var(--gold);padding:8px 14px;margin:0 0 6px;font-size:17px;text-align:left}'+
    '.dgRw u{width:16px;height:16px;flex:none;border:2px solid #0b0f0c}'+
    '.dgRw b{color:var(--gold)}'+
    '.dgNote{color:var(--muted);font-size:14px;margin:8px 0 14px;min-height:1px}'+
    'body.touch .dgOv{padding:6px}body.touch .dgBox{padding:8px 12px 10px}body.touch .dgBox h2{font-size:17px}body.touch .dgBox .ds{margin:2px 0 6px;font-size:12px}'+
    'body.touch .dgRw{padding:3px 10px;font-size:13px;margin-bottom:3px}body.touch .dgRw u{width:11px;height:11px}body.touch .dgNote{font-size:11px;margin:4px 0 6px}body.touch .dgBox button.big{font-size:15px;padding:7px 22px}');
  const barEl=G.hud('<div id="dgBar" hidden><div class="plate"><div class="d1"><b class="dn"></b><span class="dr"></span><span class="dk"><i></i><b></b></span><b class="dt"></b></div><div class="d2" hidden><b></b><span class="gb"><i></i></span><span class="gh"></span></div></div></div>');
  const elN=barEl.querySelector('.dn'),elR=barEl.querySelector('.dr'),elK=barEl.querySelector('.dk'),elKn=barEl.querySelector('.dk b'),elT=barEl.querySelector('.dt'),
    elG=barEl.querySelector('.d2'),elGn=barEl.querySelector('.d2 b'),elGb=barEl.querySelector('.gb i'),elGh=barEl.querySelector('.gh');
  const infoEl=G.hud('<div id="dgInfo" class="plate" hidden></div>');
  let barSig='',barTop=0,infoTop=-1,keyIcon=false;
  function bar(){
    if(!on()){if(barSig!=='-'){barSig='-';barEl.hidden=true;document.body.classList.remove('dg-on');}return;}
    const def=R.def,tc=G.touch;let clock='',hot=false,sub='';
    for(let i=0;i<def.puz.length;i++){const p=def.puz[i],s=R.st[i];
      if(p.k==='plates'&&!s.done&&s.t>0){clock=Math.ceil(s.t)+' s';hot=true;}
      if(p.k==='fight'&&s.state===1)sub=tc?'Zombies: '+s.left:'Noch '+s.left+(s.left===1?' Zombie':' Zombies');}
    if(!clock)clock=mmss(R.won?R.winT:R.t);
    const g=R.guard,gz=g&&alive(g.z)?g.z:hostHere()?mirrorGuard():null,ghp=gz?Math.max(0,Math.ceil(gz.hp)):0;
    const room=R.room?(tc?'Raum '+R.room+'/'+def.count:'Raum '+R.room+' von '+def.count):'Schatzkammer';
    const s=def.name+'|'+room+'|'+sub+'|'+R.keys+'|'+clock+'|'+hot+'|'+tc+'|'+(gz?ghp+'/'+gz.max:'');
    if(s!==barSig){
      if(barSig==='-'||barSig===''){barEl.hidden=false;document.body.classList.add('dg-on');}
      barSig=s;
      if(!keyIcon){keyIcon=true;elK.firstChild.style.backgroundImage='url('+KEY_ICON()+')';}
      elN.textContent=def.name;elR.textContent=room+(sub?' · '+sub:'');elKn.textContent=R.keys;elK.className=R.keys>0?'dk':'dk no';elK.title='Schlüssel';
      elT.textContent=clock;const tcN=hot?'dt hot':'dt';if(elT.className!==tcN)elT.className=tcN;
      elG.hidden=!gz;if(gz){elGn.textContent=def.guard.name;elGb.style.width=clamp(gz.hp/gz.max*100,0,100).toFixed(1)+'%';elGh.textContent=fmt(ghp)+' ♥';}
    }
    let top=0;const pl=G.$('evPlate'),to=tc?G.$('toast'):null;
    if(pl&&!pl.hidden&&pl.style.visibility!=='hidden'){const r=pl.getBoundingClientRect();if(r.height>1)top=r.bottom+4;}
    if(to&&!to.hidden)top=Math.max(top,to.getBoundingClientRect().bottom+4);
    top=Math.round(top);if(top!==barTop){barTop=top;barEl.style.top=top?top+'px':'';}
  }
  function showInfo(){
    const n=G.S.world,def=DG[n];if(!def)return;
    const dd=peek(),tc=G.touch,done=dd.done[n]||0,zt=G.ZT[def.zk]||G.ZT.N;
    const body=tc?'Eine dunkle Höhle mit Rätseln. Am Ende bewacht '+def.guard.name+' eine Schatzkiste. Du verlierst nichts, auch wenn du besiegt wirst.'
      :'Eine dunkle Höhle mit '+def.count+' Räumen voller Rätsel. Am Ende bewacht '+def.guard.name+', '+def.guard.title+', eine Schatzkiste. Im Verlies verlierst du nichts, auch wenn du besiegt wirst.';
    const prize=dd.heart[n]?'In der Kiste: '+fmt(Math.round(COIN_X*zt.coins*AGAIN)+(dd.owed[n]||0))+' Münzen.':'In der Kiste: ein Herzstein (+'+HEART+' ♥ für immer), '+fmt(COIN_X*zt.coins)+' Münzen und mehr.';
    const st='Empfohlen ab Level '+def.lvl+' · '+(done?'Geschafft: '+done+'-mal · Beste Zeit: '+mmss(dd.best[n]||0):'Noch nicht geschafft');
    infoEl.innerHTML='<b>Verlies: '+G.esc(def.name)+'</b>'+G.esc(body)+' '+G.esc(prize)+'<i>'+G.esc(st)+'</i><small>'+(tc?'Nochmal antippen zum Betreten.':'Nochmal benutzen zum Betreten.')+'</small>';
    infoEl.hidden=false;armed=true;infoT=INFO_T;infoAt=G.time;infoTop=-1;placeInfo();texts();
    G.beep(147,.3,'triangle',.05,40);
  }
  function hideInfo(){if(!infoEl.hidden)infoEl.hidden=true;infoT=0;if(armed){armed=false;texts();}}
  function placeInfo(){
    if(infoEl.hidden)return;
    let top=0;
    for(const id of['wiz','evPlate','bossBar','tdInfo','arInfo']){const e=G.$(id);if(!e||e.hidden)continue;const r=e.getBoundingClientRect();if(r.height>1)top=Math.max(top,r.bottom+6);}
    const base=G.touch?98:146;top=top>base?Math.round(top):0;
    if(top!==infoTop){infoTop=top;infoEl.style.top=top?top+'px':'';}
  }
  function useEntrance(){
    const n=G.S.world;if(R||!spots[n]||!DG[n])return false;
    if(!armed){showInfo();return false;}
    if(G.time-infoAt<INFO_WAIT)return false;
    return enter(n);
  }
  HOOK.hud.push(()=>{bar();placeInfo();});

  /* ---------- Fenster der Schatzkiste ---------- */
  const lootEl=(()=>{const e=document.createElement('div');e.innerHTML='<div id="dgLoot" class="dgOv" hidden><div class="dgBox"><h2>Schatzkiste</h2><p class="ds"></p><div class="dl"></div><p class="dgNote"></p><button type="button" class="big">Einstecken</button></div></div>';const n=e.firstElementChild;document.body.appendChild(n);return n;})();
  let openAt=0;
  function showLoot(take){
    const L=R.loot,def=R.def,rw=(col,html)=>'<div class="dgRw"><u style="background:'+col+'"></u><span>'+html+'</span></div>';
    let h='';
    if(L.heart&&!L.shown)h+=rw('#e5413c','Herzstein: <b>+'+HEART+' ♥ für immer</b>');
    if(take>0)h+=rw('#f4c430','<b>+'+fmt(take)+' Münzen</b>');
    if(L.stones&&!L.shown)h+=rw('#ff7a3c','<b>1 Waffenstein</b> und <b>1 Rüstungsstein</b>');
    if(L.scroll&&!L.shown)h+=rw('#e8dcb0','<b>1 Schriftrolle</b>');
    if(L.egg&&!L.shown)h+=rw('#f3ead2','<b>1 Begleiter-Ei</b>');
    if(!h)h=rw('#555','Gerade passt nichts in deinen Beutel.');
    lootEl.querySelector('.ds').textContent=L.shown?'Du schaust noch einmal in die Kiste.':L.first?'Du hast '+def.name+' zum ersten Mal geschafft!':'Du hast '+def.name+' wieder geschafft.';
    lootEl.querySelector('.dl').innerHTML=h;
    lootEl.querySelector('.dgNote').textContent=L.left>0?'Dein Münzbeutel ist voll. '+fmt(L.left)+' Münzen bleiben in der Kiste, bis du Platz hast.':'Hinter der Kiste steht der Stein, der dich hinausbringt.';
    L.shown=true;
    modal=true;lootEl.hidden=false;openAt=performance.now();
    G.setState('modal');G.SND.level();
  }
  function closeLoot(force){
    if(!modal)return false;
    if(!force&&performance.now()-openAt<500)return false;
    lootEl.hidden=true;modal=false;
    G.setState('play');P.protect=Math.max(P.protect,1);G.save();
    return true;
  }
  lootEl.querySelector('button').addEventListener('click',()=>closeLoot());
  document.addEventListener('keydown',e=>{if(!modal||e.repeat||G.state!=='modal')return;if(e.code==='Enter'||e.code==='NumpadEnter'||e.code==='Space'){e.preventDefault();closeLoot();}});
  document.addEventListener('pointerlockchange',()=>{if(modal&&document.pointerLockElement){try{document.exitPointerLock();}catch(e){}}});

  /* ================= Erfolge ================= */
  if(G.achDef){
    G.achDef('dgFirst','Höhlenforscher','Schaffe dein erstes Verlies',()=>{const q=peek().done;return q[0]+q[1]+q[2]>0;},ACH[0]);
    G.achDef('dgAll','Rätselmeister','Schaffe alle drei Verliese',()=>{const q=peek().done;return q[0]>0&&q[1]>0&&q[2]>0;},ACH[1]);
    G.achDef('dgFast','Schnell wie der Wind','Schaffe ein Verlies in unter 4 Minuten',()=>peek().fast>0,ACH[2]);
  }

  /* ================= Schalter für Tests und andere Mods ================= */
  /* Löst das nächste offene Rätsel so, wie es der Spieler täte (ohne hinzulaufen) */
  function solve(){
    if(!on())return '';
    const def=R.def;
    for(let i=0;i<def.puz.length;i++){const p=def.puz[i],s=R.st[i];if(s.done)continue;
      if(p.k==='plates'){solved(p,s,'');return p.k;}
      if(p.k==='seq'){fitSeq(s);for(let j=s.step;j<s.order.length;j++)press(i,s.order[j]);return p.k;}
      if(p.k==='shot'){solved(p,s,'');return p.k;}
      if(p.k==='fight'){if(s.state===0)startFight(p,s);for(const z of G.zombies.slice())if(z.dgF===i+1&&alive(z))G.hurtZombie(z,z.max*10,true,false);return p.k;}
      if(p.k==='guard'){if(s.state===0)startGuard(p,s);const z=R.guard&&R.guard.z;if(z)G.hurtZombie(z,z.max*10,true,false);return p.k;}}
    return '';
  }
  Object.assign(api,{
    DG,ENT,idx:DG.map(q=>q.idx),spots,
    VALUES:{PLATE_T,PLATE_R,SEQ_ADD,SEQ_MAX,TARGET_R,LEND_N,HEART,COIN_X,AGAIN,FAST,G_HITS,G_PART,G_HP0,G_DMG0,G_XP,STOMP,DASH,LIGHT,SKY,FOG,ACH,MP},
    use(){return useEntrance();},                           // wie ein Klick auf den Eingang (erst Erklärung, dann Betreten)
    enter(n){return enter(n|0,true);},                      // betritt Verlies 0 bis 2 sofort, egal wo der Spieler steht (die Sperren gelten)
    leave(){return leave();},                               // verlässt das Verlies sofort (vor den Eingang der Herkunftswelt)
    askLeave(){return askLeave();},                         // wie ein Klick auf den Stein
    solve,press(i,j){return press(i,j);},unlock(id){return unlock(id);},bowChest(){return bowChest();},
    openChest(){return openChest();},closeLoot(){return closeLoot(true);},
    setGate(id,open){return R?setGate(R.def,id,open):false;},
    guardStats(n){return guardStats(DG[n|0]);},
    canEnter(n){return canEnter(n|0,true);},
    /* Flutfüllung über die Hindernisse, wie die Wegsuche des Kerns sie sieht: Kommt man von a nach b? */
    reach(ax,az,bx,bz){const g=grid(null,.3),s=flood(g,ax,az);return !!s[clamp(Math.floor(bz),0,GH-1)*GW+clamp(Math.floor(bx),0,GW-1)];},
    grid,flood,findSpot,
    pushState(){pushState(true);},snapshot(){return R?snapshot():null;},   // Mehrspieler (13.12.)
    hostHere,leadHere
  });
  Object.defineProperties(api,{
    active:{get:on},run:{get:()=>R},room:{get:()=>R?R.room:0},keys:{get:()=>R?R.keys:0},time:{get:()=>R?R.t:0},
    from:{get:()=>R?R.from:peek().from||0},won:{get:()=>!!(R&&R.won)},guard:{get:()=>R&&R.guard?R.guard:null},
    state:{get:()=>R?(modal?'loot':R.won?'won':'run'):back?'dead':'idle'},
    lootOpen:{get:()=>modal},loot:{get:()=>R?R.loot:null},lastWin:{get:()=>lastWin},
    info:{get:()=>!infoEl.hidden},armed:{get:()=>armed},entrance:{get:()=>IT_ENT},
    data:{get:()=>D()},synced:{get:()=>!!(R&&R.synced)}
  });
  G.shared.dungeon=api;
});
