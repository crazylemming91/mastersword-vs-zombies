/* Etappe 6: Unterwasser. Nach der Rettung der Prinzessin versenkt der Schwarze Magier Schloss Berzom im Meer.
   Im Burggraben von Welt 9 dreht sich danach ein gut versteckter Strudel. Er führt ins „Versunkene Berzom“ (Hub),
   von dort gehen sechs Tore zu den Unterwasser-Welten U1 bis U6. Tauchen geht nur mit der Tauchausrüstung vom Zombie-Drachen.
   Unter Wasser: Luftanzeige (Blasenpflanzen und Luftkristalle füllen auf), Schwimmen (langsamer, Sprung = nach oben),
   Strömungen, dunkle Höhlen (Leuchtqualle), Muscheltüren mit Tonrätseln, versunkene Schiffe, Perlen, Perlen-Rüstung,
   fünf Wasser-Zombies, ein Mini-Boss pro Welt und ein Delfin zum Reiten.
   Alle Zahlen und Namen hier sind Vorschläge. Regeln: siehe MODS.md. Schnittstelle: G.shared.underwater (ganz unten). */
MVZ.mod('underwater',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const err=e=>console.error('Mod-Fehler',e);
  const rnd=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>v<a?a:v>b?b:v,hyp=Math.hypot,lerp=(a,b,t)=>a+(b-a)*t;
  const TL=G.TILE,MW=Math.round(G.WX/TL),MH=Math.round(G.WZ/TL);

  /* ================= Werte (alles Vorschlag) ================= */
  const AIR={tank:[60,90,120,180,240],            // Luft in Sekunden je Tank-Stufe
    tankCost:[null,[30000,8,1],[120000,15,1],[400000,25,1],[1200000,40,1]],   // Münzen, Perlen, Aufrüst-Teile
    fin:[1,1.15,1.3,1.45],                        // Schwimmtempo je Flossen-Stufe
    finCost:[null,[40000,10,1],[150000,20,1],[500000,35,1]],
    swim:.72,up:3.4,sink:1.3,top:2.6,             // Grundtempo unter Wasser, nach oben, Sinken, höchste Schwimmhöhe
    plant:25,plantCd:15,crystalCd:40,             // Blasenpflanze gibt 25 s Luft, lädt in 15 s; Kristall füllt ganz auf
    hurt:.03,warn:.25,noGear:10};                 // ohne Luft: 3 % Leben pro Sekunde; Warnung unter 25 %
  const ARMOR=[{name:'Perlen-Helm',pearls:12,coins:50000},{name:'Perlen-Panzer',pearls:20,coins:120000},{name:'Perlen-Hose',pearls:15,coins:80000},{name:'Perlen-Flossenschuhe',pearls:10,coins:40000}];
  const ARM={red:.08,air:10};                     // je Teil: 8 % weniger Schaden unter Wasser, 10 s mehr Luft
  const DOL={speed:1.7,eye:.45,need:3};          // Delfin: Tempo-Faktor, Sitzhöhe, Sardinen zum Zähmen
  const PEARL={zombie:.08,clam2:.25};            // Perle von Wasser-Zombies, Chance auf 2 Perlen in einer Muschel
  const RARE=.15;                                 // seltener Boss-Fund: Element-Schwert oder Begleiter
  const HUB_LABEL='Tiefe';
  const TOOLS={light:{name:'Leuchtqualle',col:'#ff8fd8',t:'Leuchtet in dunklen Höhlen.'},
    anchor:{name:'Strömungsanker',col:'#9aa6b0',t:'Hält dich in starker Strömung fest.'},
    key:{name:'Muschelschlüssel',col:'#f4c4a0',t:'Öffnet die große Muscheltür in der Eishöhle.'},
    heat:{name:'Hitzemuschel',col:'#ff7a3a',t:'Schützt dich vor kochend heißem Wasser.'},
    compass:{name:'Tiefsee-Kompass',col:'#5be0d0',t:'Zeigt dir den Weg durch die Wirbel.'}};
  const UW=[
    {n:1,name:'Seerosenteich',col:'#5f9f5a',o1:8,o2:9,types:['UF','UF','UD','UQ'],floor:[.4,.46,.28],rock:[.42,.46,.36],sky:[.16,.42,.34],light:[.74,1,.84],fog:[8,58],theme:'pond',gate:null,
     hint:'Der Seerosenteich. Hier hüpfen Zombie-Frösche. Ganz im Osten wartet ein Boss.'},
    {n:2,name:'Korallenriff',col:'#ff8a6a',o1:4,o2:12,types:['UQ','UD','UH','UK'],floor:[.86,.8,.6],rock:[.64,.5,.46],sky:[.1,.42,.6],light:[.8,.96,1.06],fog:[9,70],theme:'reef',gate:'light',
     hint:'Das Korallenriff. Irgendwo hier ist ein Delfin gefangen. Die Boss-Höhle ist stockdunkel.'},
    {n:3,name:'Versunkene Ruinen',col:'#c9b48a',o1:12,o2:6,types:['UK','UD','UA'],floor:[.7,.66,.56],rock:[.66,.64,.58],sky:[.12,.34,.48],light:[.74,.9,1],fog:[7,60],theme:'ruins',gate:'anchor',
     hint:'Versunkene Ruinen. Vor der Boss-Halle ist eine starke Strömung.'},
    {n:4,name:'Eishöhle',col:'#9fd8ff',o1:7,o2:13,types:['UH','UQ','UK'],floor:[.82,.9,.98],rock:[.62,.74,.86],sky:[.3,.5,.64],light:[.86,.96,1.1],fog:[7,52],theme:'ice',gate:'key',
     hint:'Die Eishöhle. Eine große Muscheltür versperrt den Weg zum Boss.'},
    {n:5,name:'Lava-Tiefsee',col:'#e0453c',o1:11,o2:4,types:['UA','UK','UH'],floor:[.32,.27,.27],rock:[.3,.26,.27],sky:[.22,.12,.14],light:[1,.74,.64],fog:[6,48],theme:'lava',gate:'heat',lava:true,
     hint:'Die Lava-Tiefsee. Achtung, Lava ist tödlich! Vor dem Boss kocht das Wasser.'},
    {n:6,name:'Leuchtende Tiefe',col:'#5be0d0',o1:6,o2:10,types:['UA','UH','UQ','UD'],floor:[.2,.24,.32],rock:[.22,.26,.34],sky:[.05,.12,.22],light:[.62,.74,1],fog:[6,44],theme:'deep',gate:'compass',dark:true,
     hint:'Die Leuchtende Tiefe. Hier ist es dunkel. Vor dem Boss toben Wirbel.'}];
  const HUB={sky:[.1,.32,.5],light:[.72,.9,1.05],fog:[8,64],floor:[.66,.64,.56],rock:[.5,.52,.56]};

  /* ================= Zombies ================= */
  /* hpK: Leben = hpK mal dein Schaden (mindestens hpMin), dmgF: Anteil deines Lebens pro Treffer, xpF: Anteil der XP bis zum nächsten Level */
  const ZK={
    UF:{name:'Zombie-Frosch',hpK:5,hpMin:25000,dmgF:.05,dmgMin:160,xpF:.025,coins:350,speed:2.5,roll:3},
    UD:{name:'Taucher-Zombie',hpK:7,hpMin:35000,dmgF:.06,dmgMin:200,xpF:.03,coins:420,speed:2.5,roll:3},
    UQ:{name:'Quallen-Zombie',hpK:5,hpMin:25000,dmgF:.05,dmgMin:160,xpF:.03,coins:380,speed:1.9,roll:2},
    UH:{name:'Hai-Zombie',hpK:8,hpMin:40000,dmgF:.07,dmgMin:240,xpF:.035,coins:480,speed:3.1,roll:4},
    UK:{name:'Krabben-Zombie',hpK:9,hpMin:45000,dmgF:.06,dmgMin:220,xpF:.035,coins:460,speed:2.2,roll:3},
    UA:{name:'Aal-Zombie',hpK:7,hpMin:35000,dmgF:.06,dmgMin:220,xpF:.035,coins:460,speed:2.6,roll:3}};
  const SWIMMER={UD:1,UQ:1,UH:1,UA:1};
  const WSCALE=n=>1+.2*Math.max(0,n-1);          // Welt U1 bis U6: Leben und Schaden steigen
  const BOSSES=[
    {n:1,id:'UB1',name:'Riesen-Zombie-Kröte',size:2.4,speed:1.9,hpK:110,hpMin:600000,dmgF:.18,tdmgF:.25,tricks:['jump','summon','ring'],minion:'UF',tool:'light'},
    {n:2,id:'UB2',name:'Riesen-Zombie-Krake',size:2.6,speed:1.6,hpK:130,hpMin:900000,dmgF:.2,tdmgF:.27,tricks:['tent','ink','summon','tent'],minion:'UQ',tool:'anchor'},
    {n:3,id:'UB3',name:'Panzerkrabben-König',size:2.4,speed:1.7,hpK:150,hpMin:1200000,dmgF:.22,tdmgF:.3,tricks:['jump','ring','charge'],minion:'UK',tool:'key',shield:true},
    {n:4,id:'UB4',name:'Frost-Hai',size:2.5,speed:2.2,hpK:165,hpMin:1500000,dmgF:.24,tdmgF:.32,tricks:['charge','ice','summon'],minion:'UH',tool:'heat'},
    {n:5,id:'UB5',name:'Glut-Aal',size:2.6,speed:2,hpK:180,hpMin:1800000,dmgF:.26,tdmgF:.34,tricks:['shock','lava','charge'],minion:'UA',tool:'compass'},
    {n:6,id:'UB6',name:'Tiefsee-Schlange',size:3,speed:2,hpK:200,hpMin:2200000,dmgF:.28,tdmgF:.36,tricks:['charge','shock','ring','ink','summon'],minion:'UD',tool:null}];
  const BREW={xpF:.6,coins:30000,pearls:10,pearlsN:5,again:4,againN:2,partAgain:.35,pass:30};
  const TRICK_T=[[4,6],[2.6,4]];                  // Pause zwischen Boss-Tricks in Phase 1 und 2

  /* ================= Daten ================= */
  const mkDef=()=>({sunk:false,gear:false,tank:0,fin:0,arm:[0,0,0,0],tools:{},boss:[0,0,0,0,0,0],tone:[0,0,0,0,0,0],keyDoor:false,dol:0,hub:false,
    visit:[0,0,0,0,0,0],wreck:[0,0,0,0,0,0],grotto:[0,0,0,0,0,0],kills:0,hint:{},at:0});
  let dc=null;
  function D(){const m=G.S.mods;if(dc&&m&&m.underwater===dc)return dc;dc=G.data('underwater',mkDef());const f=mkDef();
    for(const k of['arm','boss','tone','visit','wreck','grotto'])if(!Array.isArray(dc[k])||dc[k].length!==f[k].length)dc[k]=f[k];
    if(!dc.tools||typeof dc.tools!=='object')dc.tools={};if(!dc.hint||typeof dc.hint!=='object')dc.hint={};return dc;}
  const has=t=>!!D().tools[t];
  const armN=()=>D().arm.reduce((a,b)=>a+(b?1:0),0);
  const bossesDone=()=>D().boss.filter(b=>b>0).length;
  const castle=()=>G.shared.castle;
  const castleIdx=()=>{const c=castle();return c&&typeof c.idx==='number'?c.idx:-1;};
  const castleWon=()=>{try{const c=castle();if(!c)return false;if(c.won)return true;return c.stage>=4;}catch(e){return false;}};
  try{G.matDef('perle','Perle','#f3eefa','Aus Muscheln, Truhen und von Wasser-Zombies. Für Tauch-Upgrades und die Perlen-Rüstung.');
    G.matDef('uwteil','Aufrüst-Teil','#7fb7d8','Von den Unterwasser-Bossen. Damit rüstest du die Tauchausrüstung auf.');
    G.matDef('sardine','Sardine','#a9c4d6','Kleine Fische aus dem Korallenriff. Delfine mögen sie.');}catch(e){err(e);}

  /* ================= Karten bauen ================= */
  function rng(seed){let s=seed>>>0;return()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
  function baseGrid(){const g=[];for(let z=0;z<MH;z++){const r=[];for(let x=0;x<MW;x++){let c='G';
      if(x<7&&z>=13)c='S';else if(z===0||z===MH-1||x===MW-1||(x===0&&z<13)||(z===12&&x<7))c='R';r.push(c);}g.push(r);}return g;}
  const pass=c=>c!=='R'&&c!=='W';
  function reach(g,a,b){const seen=new Uint8Array(MW*MH),q=[a[1]*MW+a[0]];seen[q[0]]=1;
    while(q.length){const i=q.pop(),x=i%MW,z=(i-x)/MW;if(x===b[0]&&z===b[1])return true;
      for(const[dx,dz]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,nz=z+dz;if(nx<0||nz<0||nx>=MW||nz>=MH)continue;const j=nz*MW+nx;if(seen[j]||!pass(g[nz][nx]))continue;seen[j]=1;q.push(j);}}
    return false;}
  const okT=(g,tx,tz)=>{for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){const r=g[tz+dz];if(!r||r[tx+dx]!=='G')return false;}return true;};
  function spot(g,x,z){let tx=Math.floor(x/TL),tz=Math.floor(z/TL);if(okT(g,tx,tz))return{x,z};
    for(let r=1;r<6;r++)for(let dz=-r;dz<=r;dz++)for(let dx=-r;dx<=r;dx++){if(Math.max(Math.abs(dx),Math.abs(dz))!==r)continue;if(okT(g,tx+dx,tz+dz))return{x:(tx+dx)*TL+2,z:(tz+dz)*TL+2};}
    return{x,z};}
  function blob(g,R,cx,cz,r,ch,keep,from,to){
    const save=[];for(let z=Math.floor(cz-r);z<=Math.ceil(cz+r);z++)for(let x=Math.floor(cx-r);x<=Math.ceil(cx+r);x++){
      if(z<1||x<1||z>=MH-1||x>=MW-1||g[z][x]!=='G')continue;if(hyp(x-cx,(z-cz)*1.1)>r)continue;
      if(keep.some(k=>hyp(k[0]-x,k[1]-z)<k[2]))continue;save.push([x,z]);g[z][x]=ch;}
    if(!reach(g,from,to)){for(const s of save)g[s[1]][s[0]]='G';return false;}return true;}
  function genWorld(c){
    const g=baseGrid(),R=rng(4000+c.n*977),o1=c.o1,o2=c.o2,f={};
    for(let z=1;z<MH-1;z++){if(z<o1||z>o1+2){g[z][22]='R';g[z][23]='R';}if(z<o2||z>o2+1){g[z][36]='R';g[z][37]='R';}}
    for(let x=26;x<=34;x++)g[5][x]=x===30?'G':'R';for(let z=1;z<=5;z++){g[z][26]='R';g[z][34]='R';}
    f.back={x:36,z:58};
    f.wreck={x:62,z:o1<9?62:18};
    f.clams=[[50,36],[80,70],[108,62],[132,40]].map(p=>spot(g,p[0],p[1]));
    f.plants=[[46,48],[72,30],[86,58],[104,32],[126,72],[138,50],[166,18],[168,64]].map(p=>spot(g,p[0],p[1]));
    f.crystals=[[42,24],[118,46]].map(p=>spot(g,p[0],p[1]));
    f.grotto={door:{x0:120,z0:20.4,x1:124,z1:23.6},chest:{x:122,z:9}};
    f.gate={x0:144,z0:o2*TL,x1:152,z1:o2*TL+8,kind:c.gate};
    f.arena=153;f.bossAt={x:172,z:o2*TL+4};
    f.currents=[{x0:40,z0:o1*TL,x1:84,z1:o1*TL+12,dx:1,dz:0,v:2.6}];
    if(c.gate==='anchor')f.currents.push({x0:134,z0:o2*TL,x1:156,z1:o2*TL+8,dx:-1,dz:0,v:11,strong:true});
    if(c.gate==='heat')f.heat={x0:136,z0:o2*TL-1,x1:156,z1:o2*TL+9};
    if(c.n===2){f.net=spot(g,70,44);f.sards=[[50,20],[82,40],[116,68]].map(p=>spot(g,p[0],p[1]));}
    const keep=[[9,17,2.5],[8,14,2],[f.wreck.x/TL,f.wreck.z/TL,3],[30,6,2],[30,3,4],[41,o2+.5,2.5],[42,10,1]];
    for(const k of[].concat(f.clams,f.plants,f.crystals,f.sards||[],f.net?[f.net]:[]))keep.push([k.x/TL,k.z/TL,1.6]);
    const from=[9,17],to=[43,o2];
    const n=c.n===6?16:12;
    for(let i=0;i<n;i++){const inA=i%2===0,cx=inA?9+R()*12:24+R()*11,cz=1.5+R()*16;blob(g,R,cx,cz,.8+R()*.9,'R',keep,from,to);}
    for(let i=0;i<3;i++)blob(g,R,40+R()*6,2+R()*15,.6,'R',keep,from,to);
    if(c.lava)for(let i=0;i<7;i++){const cx=i%2?10+R()*11:25+R()*10,cz=2+R()*15;blob(g,R,cx,cz,.7+R()*.8,'W',keep.concat([[cx,o1+1,0]]),from,to);}
    /* Spawner: Zone A und Zone B, je 4 */
    const sp=[],pts=[];
    const okSp=(tx,tz)=>okT(g,tx,tz)&&!keep.some(k=>hyp(k[0]-tx,k[1]-tz)<k[2]+1)&&pts.every(p=>hyp(p[0]-tx,p[1]-tz)>=4);
    for(const zone of[[9,21],[24,35]]){let made=0;for(let t=0;t<400&&made<4;t++){const tx=zone[0]+Math.floor(R()*(zone[1]-zone[0]+1)),tz=1+Math.floor(R()*17);
      if(!okSp(tx,tz))continue;pts.push([tx,tz]);sp.push([tx,tz,c.types[Math.floor(R()*c.types.length)]]);made++;}}
    if(sp.length)sp[sp.length-1].push('big');
    f.grid=g;
    return{map:g.map(r=>r.join('')),spawners:sp,f};
  }
  function genHub(){
    const g=baseGrid(),f={};
    f.back={x:44,z:58};
    f.gates=[60,80,100,120,140,160].map((x,i)=>({x,z:68,i}));
    f.door={x:96,z:16};
    f.plants=[[50,30],[132,54],[170,22],[72,52]].map(p=>spot(g,p[0],p[1]));
    f.crystals=[spot(g,100,50)];
    /* Ruinen der Burg: Mauerstücke (x0,z0,x1,z1,Höhe) */
    f.ruins=[[8,40,40,42,4],[52,40,82,42,3],[110,40,150,42,4.5],[162,40,186,42,3.5],[8,6,10,36,5],[182,6,184,30,4],
      [76,6,78,30,5],[114,6,116,30,5],[78,6,90,8,4.5],[102,6,114,8,4.5],[78,28,86,30,3],[106,28,114,30,3]];
    f.pillars=[[84,22],[108,22],[84,12],[108,12],[30,20],[160,20],[140,30],[50,60],[176,58]];
    f.grid=g;
    return{map:g.map(r=>r.join('')),spawners:[],f};
  }

  /* ================= Welten anlegen ================= */
  const hubB=genHub();
  const hubIdx=G.WORLDS.push({name:'Versunkenes Berzom',label:HUB_LABEL,uw:1,mapPrice:0,walls:false,noReset:true,ext:false,col:'#3f8fe0',
    spawn:{x:36,z:70,yaw:Math.PI/2},hint:'Das versunkene Berzom. Durch die Tore kommst du in die Unterwasser-Welten.',
    map:hubB.map,spawners:[],trees:[],portals:[],uwf:hubB.f})-1;
  const worlds=UW.map(c=>{const b=genWorld(c);c.f=b.f;
    return G.WORLDS.push({name:'U'+c.n+': '+c.name,label:'U'+c.n,uw:c.n+1,uwn:c.n,mapPrice:0,walls:false,noReset:true,ext:false,lava:!!c.lava,col:c.col,
      spawn:{x:36,z:70,yaw:Math.PI/2},hint:c.hint,map:b.map,spawners:b.spawners,trees:[],portals:[],uwf:b.f})-1;});
  const uwOf=w=>{const W=G.WORLDS[w];return W&&W.uw&&W.uw<=7?W.uw:0;};   // uw 8 ist Masmia (eigene Mod)
  const uwNow=()=>uwOf(G.S.world);
  const curN=()=>{const u=uwNow();return u>=2?u-1:0;};             // 1..6 in U1..U6, sonst 0
  const cfgN=()=>{const n=curN();return n?UW[n-1]:null;};
  const feat=()=>{const W=G.W;return W&&W.uwf?W.uwf:null;};
  const isUnder=()=>uwNow()>0&&!G.inLager(P.x,P.z)&&G.state!=='menu';
  const ZONE=(r,x,z)=>x>r.x0&&x<r.x1&&z>r.z0&&z<r.z1;

  /* ================= Zombie-Typen ================= */
  const K=[.04,.04,.05],WH=[.96,.96,.92];
  const fx=fn=>(mesh,b,s,al)=>{const bx=(x0,y0,z0,x1,y1,z1,c)=>mesh.box(b,x0*s,y0*s,z0*s,x1*s,y1*s,z1*s,c,al);
    const sym=(x0,y0,z0,x1,y1,z1,c)=>{bx(x0,y0,z0,x1,y1,z1,c);bx(-x1,y0,z0,-x0,y1,z1,c);};try{fn(bx,sym);}catch(e){}};
  const COLS={
    UF:{leg:[.36,.55,.2],arm:[.48,.7,.26],body:[.42,.62,.24],head:[.52,.76,.3]},
    UD:{leg:[.16,.2,.28],arm:[.2,.26,.36],body:[.2,.26,.36],head:[.46,.68,.36]},
    UQ:{leg:[.6,.42,.7],arm:[.7,.5,.78],body:[.64,.46,.74],head:[.5,.72,.42]},
    UH:{leg:[.42,.48,.56],arm:[.5,.56,.64],body:[.46,.52,.6],head:[.55,.6,.68]},
    UK:{leg:[.78,.3,.18],arm:[.86,.38,.2],body:[.82,.34,.18],head:[.5,.7,.36]},
    UA:{leg:[.14,.3,.3],arm:[.18,.36,.34],body:[.16,.32,.32],head:[.3,.5,.36]}};
  const FACES={
    UF:fx((bx,sym)=>{sym(.08,1.96,.05,.24,2.14,.24,[.9,.95,.6]);sym(.13,2.02,.22,.2,2.1,.25,K);bx(-.24,1.56,.26,.24,1.62,.28,[.2,.34,.12]);bx(-.2,1.5,.2,.2,1.56,.27,[.85,.4,.45]);}),
    UD:fx((bx,sym)=>{bx(-.24,1.7,.26,.24,1.9,.3,[.55,.85,1]);bx(-.26,1.68,.24,.26,1.72,.31,[.15,.15,.18]);bx(-.26,1.88,.24,.26,1.92,.31,[.15,.15,.18]);
      sym(.08,1.76,.29,.15,1.84,.305,K);bx(.27,1.5,-.02,.33,2.15,.04,[.95,.8,.2]);bx(.2,2.1,-.02,.33,2.16,.04,[.95,.8,.2]);
      bx(-.2,.9,-.32,.2,1.45,-.16,[.6,.62,.66]);bx(-.08,1.45,-.28,.08,1.52,-.2,[.3,.3,.32]);}),
    UQ:fx((bx,sym)=>{bx(-.34,1.95,-.34,.34,2.35,.34,[.96,.6,.86]);bx(-.24,2.35,-.24,.24,2.48,.24,[.98,.7,.9]);
      for(const q of[[-.3,-.3],[.2,-.3],[-.3,.2],[.2,.2],[-.05,.26],[-.05,-.34]])bx(q[0],1.4,q[1],q[0]+.08,1.95,q[1]+.08,[.98,.75,.92]);
      sym(.07,1.72,.26,.16,1.84,.275,K);}),
    UH:fx((bx,sym)=>{bx(-.3,1.5,.26,.3,1.62,.62,[.6,.64,.72]);bx(-.26,1.62,.26,.26,1.95,.56,[.58,.62,.7]);
      for(let i=0;i<5;i++)bx(-.24+i*.1,1.58,.56,-.19+i*.1,1.66,.62,WH);sym(.2,1.78,.4,.3,1.86,.48,K);
      bx(-.04,1.9,-.3,.04,2.5,.1,[.46,.5,.58]);bx(-.04,1.3,-.34,.04,1.9,-.16,[.46,.5,.58]);}),
    UK:fx((bx,sym)=>{sym(.1,2.02,.1,.14,2.26,.14,[.82,.34,.18]);sym(.07,2.24,.07,.17,2.34,.17,K);bx(-.18,1.6,.26,.18,1.65,.28,[.3,.1,.06]);}),
    UA:fx((bx,sym)=>{sym(.06,1.74,.26,.18,1.84,.275,[1,.95,.3]);bx(-.12,1.56,.26,.12,1.62,.28,K);
      for(const y of[.9,1.15,1.4])bx(-.31,y,.17,.31,y+.06,.19,[1,.9,.2]);bx(-.03,2.02,-.1,.03,2.3,.1,[1,.9,.2]);})};
  for(const k in ZK){const c=ZK[k];G.ZT[k]={k,name:c.name,hp:c.hpMin,dmg:c.dmgMin,roll:c.roll,coins:c.coins,xp:500,speed:c.speed,uw:true};G.ZCOLS[k]=COLS[k];G.ZFACES[k]=FACES[k];}
  const BCOLS=[{leg:[.3,.5,.18],arm:[.4,.62,.22],body:[.36,.56,.2],head:[.46,.7,.26]},
    {leg:[.5,.24,.42],arm:[.62,.3,.52],body:[.56,.26,.48],head:[.66,.34,.56]},
    {leg:[.7,.2,.12],arm:[.84,.3,.16],body:[.78,.24,.14],head:[.9,.4,.2]},
    {leg:[.55,.7,.82],arm:[.66,.8,.92],body:[.6,.76,.88],head:[.72,.86,.96]},
    {leg:[.3,.14,.1],arm:[.42,.18,.12],body:[.36,.16,.12],head:[.5,.2,.14]},
    {leg:[.1,.3,.32],arm:[.14,.4,.42],body:[.12,.36,.38],head:[.18,.48,.5]}];
  const BFACES=[
    fx((bx,sym)=>{sym(.08,1.96,.05,.26,2.18,.26,[.95,.9,.4]);sym(.14,2.04,.24,.22,2.12,.27,[.8,.1,.05]);bx(-.26,1.54,.26,.26,1.62,.3,[.15,.25,.08]);bx(-.04,2.18,-.04,.04,2.3,.04,[.95,.8,.2]);}),
    fx((bx,sym)=>{bx(-.36,1.9,-.36,.36,2.5,.36,[.66,.34,.56]);sym(.1,1.8,.26,.24,1.95,.3,[1,.9,.3]);sym(.14,1.84,.3,.2,1.92,.31,K);
      for(let i=0;i<6;i++){const a=i/6*6.283;bx(Math.cos(a)*.3-.05,1.2,Math.sin(a)*.3-.05,Math.cos(a)*.3+.05,1.6,Math.sin(a)*.3+.05,[.56,.26,.48]);}}),
    fx((bx,sym)=>{sym(.1,2.02,.1,.15,2.3,.15,[.84,.3,.16]);sym(.06,2.28,.06,.19,2.4,.19,K);bx(-.28,2.02,-.28,.28,2.1,.28,[1,.8,.2]);for(const q of[-.28,-.05,.18])bx(q,2.1,.18,q+.1,2.24,.28,[1,.8,.2]);}),
    fx((bx,sym)=>{bx(-.32,1.48,.26,.32,1.62,.7,[.75,.85,.95]);bx(-.28,1.62,.26,.28,2,.64,[.7,.82,.94]);for(let i=0;i<6;i++)bx(-.27+i*.09,1.56,.64,-.22+i*.09,1.66,.7,WH);
      sym(.22,1.78,.42,.32,1.88,.52,[.2,.6,1]);bx(-.05,1.9,-.3,.05,2.7,.15,[.86,.94,1]);}),
    fx((bx,sym)=>{sym(.06,1.74,.26,.2,1.86,.28,[1,.6,.1]);bx(-.14,1.54,.26,.14,1.62,.28,K);for(const y of[.9,1.2,1.5,1.85])bx(-.31,y,.17,.31,y+.07,.19,[1,.45,.1]);
      bx(-.04,2.02,-.2,.04,2.5,.2,[1,.5,.1]);}),
    fx((bx,sym)=>{bx(-.3,1.5,.26,.3,1.66,.66,BCOLS[5].head);sym(.18,1.74,.3,.3,1.86,.42,[.4,1,.9]);for(let i=0;i<4;i++)bx(-.2+i*.12,1.5,.6,-.15+i*.12,1.58,.66,WH);
      bx(-.05,2.02,-.2,.05,2.6,.2,[.3,.9,.8]);sym(.3,1.9,-.1,.42,2.3,.05,[.3,.9,.8]);})];
  BOSSES.forEach((b,i)=>{G.ZT[b.id]={k:b.id,name:b.name,hp:b.hpMin,dmg:300,roll:3,coins:BREW.coins*b.n,xp:5000,speed:b.speed,size:b.size,uw:true,uwBoss:b.n};G.ZCOLS[b.id]=BCOLS[i];G.ZFACES[b.id]=BFACES[i];});
  const pd=()=>G.damage()/(P.buff>0?2.5:1);
  let tuneT=0;
  function tune(){
    const mh=G.maxHp(),xn=G.xpNeed(),p=pd(),n=Math.max(1,curN());
    for(const k in ZK){const c=ZK[k],T=G.ZT[k];T.hp=Math.round(Math.max(c.hpMin,c.hpK*p)*WSCALE(n));T.dmg=Math.round(Math.max(c.dmgMin,c.dmgF*mh)*WSCALE(n));T.xp=Math.round(c.xpF*xn);}
    for(const b of BOSSES){const T=G.ZT[b.id];T.dmg=Math.round(b.dmgF*mh);T.xp=Math.round(BREW.xpF*xn*(1+.15*(b.n-1)));}
  }

  /* ================= Anzeige ================= */
  G.css('#uwBar{position:absolute;top:64px;left:calc(min(300px,42vw) + 20px);right:calc(min(300px,42vw) + 20px);display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none}'+
    '@media (max-width:940px){#uwBar{left:218px}}'+
    '#uwBar .uwR{width:100%;max-width:420px;padding:4px 10px 6px;background:rgba(8,26,44,.86);border:2px solid #12406a}'+
    '#uwBar .uwH{display:flex;justify-content:space-between;align-items:baseline;gap:10px;white-space:nowrap;color:#fff}'+
    '#uwBar .uwH b{font-weight:700;font-size:14px;color:#9fe0ff}#uwBar .uwH span{font-size:13px;color:#e8f6ff}'+
    '#uwBar .uwL{position:relative;height:12px;margin-top:3px;background:#06182a;border:2px solid #000}'+
    '#uwBar .uwL i{position:absolute;inset:0 auto 0 0;width:100%;background:#4fc3ff}'+
    '#uwBar .low .uwL i{background:#ff6a4a}#uwBar .low{animation:uwBlink .5s steps(2,jump-none) infinite}'+
    '#uwBar .bo .uwL i{background:#e0453c}#uwBar .bo .uwH b{color:#ffcf6a}'+
    '@keyframes uwBlink{from{opacity:1}to{opacity:.6}}'+
    '#uwWarn{position:absolute;left:50%;top:64%;transform:translateX(-50%);padding:5px 14px;font-weight:700;font-size:17px;white-space:nowrap;color:#fff;text-shadow:0 1px 0 #000;background:rgba(20,80,150,.92);border:2px solid #000;pointer-events:none}'+
    'body.touch #uwBar{top:36px;left:296px;right:calc(min(230px,36vw) + 8px)}body.touch #uwBar .uwR{max-width:260px;padding:2px 7px 3px}'+
    'body.touch #uwBar .uwH b,body.touch #uwBar .uwH span{font-size:10px}body.touch #uwBar .uwL{height:7px;margin-top:1px;border-width:1px}'+
    'body.touch #uwWarn{top:auto;bottom:104px;font-size:13px;padding:3px 10px}'+
    '#touch #tDolphin{right:244px;bottom:28px;width:48px;height:48px;font-size:9px}#touch #tDolphin.on{background:#2a6fa8}'+
    '#uwBox{position:fixed;inset:0;display:grid;place-items:center;background:rgba(0,10,30,.6);z-index:40}#uwBox[hidden]{display:none}'+
    '#uwBox .bk{width:min(560px,94vw);max-height:92vh;overflow:auto;background:#0e3352;border:4px solid #06182a;border-radius:10px;padding:16px;color:#e8f6ff;box-shadow:0 10px 40px #000;font-size:16px;line-height:1.4}'+
    '#uwBox h3{margin:0 0 8px;color:#9fe0ff;font-size:20px}#uwBox p{margin:6px 0}#uwBox .lt{background:#f1e3c4;color:#3a2410;border-radius:6px;padding:10px 14px;font-style:italic}'+
    '#uwBox .bt{display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap}'+
    '#uwBox button{font:inherit;font-size:15px;padding:8px 14px;background:#1f6fa8;border:2px solid #06182a;color:#fff;border-radius:6px;cursor:pointer}#uwBox button:disabled{opacity:.45}'+
    '#uwBox .sh{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin:14px 0}'+
    '#uwBox .sh button{width:74px;height:74px;border-radius:50% 50% 14px 14px;border:4px solid #06182a;transition:transform .08s,filter .08s;filter:brightness(.8)}'+
    '#uwBox .sh button.lit{transform:scale(1.15);filter:brightness(1.35);border-color:#fff}'+
    '#uwBox .dots{text-align:center;font-size:20px;letter-spacing:6px;min-height:26px}'+
    'body.touch #uwBox .bk{font-size:13px;padding:10px}body.touch #uwBox .sh button{width:56px;height:56px}');
  const bar=G.hud('<div id="uwBar" hidden><div class="uwR uwA"><div class="uwH"><b>Luft</b><span></span></div><div class="uwL"><i></i></div></div><div class="uwR bo" hidden><div class="uwH"><b></b><span></span></div><div class="uwL"><i></i></div></div></div>');
  const warnEl=G.hud('<div id="uwWarn" hidden></div>');
  const airRow=bar.querySelector('.uwA'),airTxt=airRow.querySelector('span'),airFill=airRow.querySelector('i');
  const bossRow=bar.querySelector('.bo'),bossName=bossRow.querySelector('b'),bossTxt=bossRow.querySelector('span'),bossFill=bossRow.querySelector('i');
  let barSig='',warnKey='';
  function warn(t){if(t===warnKey)return;warnKey=t;warnEl.hidden=!t;if(t)warnEl.textContent=t;}
  function drawBar(){
    const u=uwNow()>0&&G.state!=='menu';
    const b=bossAlive()?boss:hostHereU()?mirrorBoss():null;
    const sig=u?Math.ceil(air)+'|'+Math.round(airMax())+'|'+(b?Math.ceil(b.hp/b.max*200)+'|'+phase:'-'):'off';
    if(sig===barSig)return;barSig=sig;
    bar.hidden=!u;if(!u)return;
    const mx=airMax(),f=clamp(air/mx,0,1);
    airTxt.textContent=(isUnder()?'':'Lager · ')+Math.ceil(air)+' / '+Math.round(mx)+' s';airFill.style.width=(f*100)+'%';
    airRow.classList.toggle('low',f<AIR.warn&&isUnder());
    bossRow.hidden=!b;if(b){const bf=clamp(b.hp/b.max,0,1);bossName.textContent=BOSSES[(b.uwBoss||b.t.uwBoss)-1].name;bossTxt.textContent='Phase '+phase+' · '+Math.ceil(bf*100)+' %';bossFill.style.width=(bf*100)+'%';}
  }

  /* ================= Luft ================= */
  let air=60,noAirT=0,lowBeep=0;
  /* Andere Mods geben mehr Luft (mods/meer.js: Luftblasen-Beutel): addAir(fn), fn() gibt Sekunden zurück */
  const AIRX=[];
  const airX=()=>{let s=0;for(const f of AIRX){try{s+=+f()||0;}catch(e){err(e);}}return s;};
  const airMax=()=>{const d=D();if(!d.gear)return AIR.noGear;return AIR.tank[clamp(d.tank|0,0,AIR.tank.length-1)]+ARM.air*armN()+airX();};
  const fillAir=n=>{air=clamp(air+(n===undefined?1e9:n),0,airMax());barSig='';return air;};

  /* ================= Laufzeit pro Welt ================= */
  let RT=null;   // Zustand der aktuellen Unterwasser-Welt
  function freshRT(){
    const f=feat(),c=cfgN();if(!f)return null;
    const r={plants:(f.plants||[]).map(p=>({x:p.x,z:p.z,cd:0})),crystals:(f.crystals||[]).map(p=>({x:p.x,z:p.z,cd:0})),
      clams:(f.clams||[]).map(p=>({x:p.x,z:p.z,open:false,t:0})),sards:(f.sards||[]).map(p=>({x:p.x,z:p.z,got:false})),
      wreckOpen:false,grottoOpen:false,glows:[],vents:[]};
    if(c){const R=rng(c.n*31+7),g=f.grid;
      const n=c.theme==='deep'?44:c.theme==='lava'?18:c.theme==='pond'?0:10;
      for(let i=0;i<n*3&&(c.theme==='lava'?r.vents.length:r.glows.length)<n;i++){const tx=8+Math.floor(R()*39),tz=1+Math.floor(R()*18);if(g[tz][tx]!=='G')continue;
        const x=tx*TL+.5+R()*3,z=tz*TL+.5+R()*3;if(c.theme==='lava')r.vents.push({x,z,p:R()*6});else r.glows.push({x,z,h:.4+R()*1.2,c:[[.3,1,.9],[.5,.7,1],[.9,.5,1],[.3,1,.5]][Math.floor(R()*4)],p:R()*6});}}
    return r;
  }

  /* ================= Hindernisse ================= */
  let gateSolid=null,toneSolid=null,ruinSolids=[];
  HOOK.solids.push((add,w)=>{
    gateSolid=toneSolid=null;
    const W=G.WORLDS[w];if(!W||!W.uw||!W.uwf)return;const f=W.uwf,map=W.map,op={opaque:true};
    /* Felsen-Kacheln als Hindernis (Reihen zusammengefasst) */
    for(let tz=0;tz<MH;tz++){let run=-1;for(let tx=0;tx<=MW;tx++){const r=tx<MW&&map[tz][tx]==='R';if(r&&run<0)run=tx;if(!r&&run>=0){add(run*TL,tz*TL,tx*TL,(tz+1)*TL,12,op);run=-1;}}}
    if(W.uw===1){for(const r of f.ruins)add(r[0],r[1],r[2],r[3],12,op);for(const p of f.pillars)add(p[0]-.7,p[1]-.7,p[0]+.7,p[1]+.7,12,op);
      for(const g of f.gates){add(g.x-2.6,g.z-.5,g.x-1.8,g.z+.5,12,op);add(g.x+1.8,g.z-.5,g.x+2.6,g.z+.5,12,op);}
      return;}
    const n=W.uwn,d=D(),b=f.back;add(b.x-2.6,b.z-.5,b.x-1.8,b.z+.5,12,op);add(b.x+1.8,b.z-.5,b.x+2.6,b.z+.5,12,op);
    /* Muscheltür zur Schatzgrotte */
    const dr=f.grotto.door;toneSolid=add(dr.x0,dr.z0,dr.x1,dr.z1,12,op);toneSolid.dead=!!d.tone[n-1];
    /* Wrack */
    const wk=f.wreck;add(wk.x-7,wk.z-1.6,wk.x+7,wk.z+1.6,1.6);
    /* Tor zum Boss */
    const g=f.gate;if(g.kind&&g.kind!=='anchor'&&g.kind!=='heat'){gateSolid=add(g.x0+2,g.z0,g.x1-2,g.z1,12,op);gateSolid.dead=gateOpen(n);}
  });
  function gateOwn(n){const k=UW[n-1].gate;if(!k)return true;if(k==='key')return !!D().keyDoor;return has(k);}
  /* Mehrspieler (13.12.): Hat ein Mitspieler in dieser Welt das Tor zum Boss offen (Leuchtqualle, Schlüssel, Kompass), ist es für alle offen, bis man die Welt verlässt */
  function gateOpen(n){return gateOwn(n)||!!(RT&&RT.netGate&&curN()===n);}
  function syncSolids(){
    const n=curN();if(!n)return;let ch=false;const d=D();
    if(toneSolid&&toneSolid.dead!==!!d.tone[n-1]){toneSolid.dead=!!d.tone[n-1];ch=true;}
    if(gateSolid&&gateSolid.dead!==gateOpen(n)){gateSolid.dead=gateOpen(n);ch=true;}
    if(ch)G.refresh();
  }

  /* ================= Dinge zum Benutzen ================= */
  const IT_DIVE={id:'uw-dive',x:G.WX-10,z:50.4,r:-1,txt:'Rechtsklick: In den Strudel tauchen',tt:'Antippen: In den Strudel tauchen',use(){dive();}};
  const IT_UP={id:'uw-up',x:44,z:58,r:3.2,txt:'Rechtsklick: Auftauchen nach Schloss Berzom',tt:'Antippen: Auftauchen nach Schloss Berzom',use(){surface();}};
  const IT_BACK={id:'uw-back',x:36,z:58,r:3.2,txt:'Rechtsklick: Zurück ins versunkene Berzom',tt:'Antippen: Zurück ins versunkene Berzom',use(){goHub();}};
  const IT_GATES=[0,1,2,3,4,5].map(i=>({id:'uw-gate',x:0,z:0,r:3.2,gi:i,txt:'',tt:'',use(){enterU(i+1);}}));
  const IT_CLAM={id:'uw-clam',x:-99,z:-99,r:2.2,txt:'Rechtsklick: Muschel öffnen',tt:'Antippen: Muschel öffnen',use(){openClam();}};
  const IT_WRECK={id:'uw-wreck',x:-99,z:-99,r:3,txt:'Rechtsklick: Schiffstruhe öffnen',tt:'Antippen: Schiffstruhe öffnen',use(){openChest('wreck');}};
  const IT_GROTTO={id:'uw-grotto',x:-99,z:-99,r:2.6,txt:'Rechtsklick: Schatztruhe öffnen',tt:'Antippen: Schatztruhe öffnen',use(){openChest('grotto');}};
  const IT_TONE={id:'uw-tone',x:-99,z:-99,r:3.6,txt:'Rechtsklick: Muscheltür anhören',tt:'Antippen: Muscheltür anhören',use(){openTone();}};
  const IT_KEY={id:'uw-key',x:-99,z:-99,r:4,txt:'Rechtsklick: Große Muscheltür',tt:'Antippen: Große Muscheltür',use(){useKeyDoor();}};
  const IT_DOL={id:'uw-dol',x:-99,z:-99,r:2.8,txt:'Rechtsklick: Netz aufschneiden',tt:'Antippen: Netz aufschneiden',use(){useDolphin();}};
  HOOK.interact.push(w=>{
    const out=[];
    if(w===castleIdx()){IT_DIVE.x=G.WX-10;IT_DIVE.r=D().sunk?3.4:-1;out.push(IT_DIVE);return out;}
    const W=G.WORLDS[w];if(!W||!W.uw||!W.uwf)return out;const f=W.uwf;
    if(W.uw===1){IT_UP.x=f.back.x;IT_UP.z=f.back.z;out.push(IT_UP);
      for(const it of IT_GATES){const g=f.gates[it.gi];it.x=g.x;it.z=g.z+.2;out.push(it);}
      return out;}
    IT_BACK.x=f.back.x;IT_BACK.z=f.back.z;out.push(IT_BACK,IT_CLAM,IT_WRECK,IT_GROTTO,IT_TONE);
    IT_WRECK.x=f.wreck.x;IT_WRECK.z=f.wreck.z+2.2;IT_GROTTO.x=f.grotto.chest.x;IT_GROTTO.z=f.grotto.chest.z;
    IT_TONE.x=(f.grotto.door.x0+f.grotto.door.x1)/2;IT_TONE.z=f.grotto.door.z1+1.4;
    if(f.gate.kind==='key'){IT_KEY.x=(f.gate.x0+f.gate.x1)/2-3;IT_KEY.z=(f.gate.z0+f.gate.z1)/2;out.push(IT_KEY);}
    if(f.net){IT_DOL.x=f.net.x;IT_DOL.z=f.net.z;out.push(IT_DOL);}
    return out;
  });
  function syncItems(){
    /* Hub-Tore: Text je nach Zustand */
    if(uwNow()===1){for(const it of IT_GATES){const n=it.gi+1,ok=gateUnlocked(n),c=UW[n-1];
      const lk=!ok&&n>1&&D().boss[n-2]>0?lockOf(n):null,zu='Tor zu U'+n+' ist zu'+(lk?': '+lk.short:'');
      it.txt=ok?'Rechtsklick: Tor zu U'+n+': '+c.name:zu;it.tt=ok?'Antippen: Tor zu U'+n+': '+c.name:zu;}return;}
    const n=curN();if(!n||!RT)return;const d=D();
    /* nächste geschlossene Muschel */
    let best=null,bd=1e9;for(const c of RT.clams){if(c.open)continue;const q=hyp(c.x-P.x,c.z-P.z);if(q<bd){bd=q;best=c;}}
    IT_CLAM.x=best?best.x:-99;IT_CLAM.z=best?best.z:-99;IT_CLAM.cl=best;
    IT_WRECK.r=RT.wreckOpen?-1:3;IT_GROTTO.r=RT.grottoOpen||!d.tone[n-1]?-1:2.6;IT_TONE.r=d.tone[n-1]?-1:3.6;
    if(UW[n-1].gate==='key'){IT_KEY.r=d.keyDoor?-1:4;IT_KEY.txt=has('key')?'Rechtsklick: Tür mit dem Muschelschlüssel öffnen':'Rechtsklick: Große Muscheltür';IT_KEY.tt=IT_KEY.txt.replace('Rechtsklick','Antippen');}
    if(n===2){if(d.dol===0){IT_DOL.r=2.8;IT_DOL.txt='Rechtsklick: Netz aufschneiden';}
      else if(d.dol===1&&dol){IT_DOL.r=3;IT_DOL.x=dol.x;IT_DOL.z=dol.z;IT_DOL.txt='Rechtsklick: Delfin füttern ('+Math.min(G.matCount('sardine'),DOL.need)+' von '+DOL.need+' Sardinen)';}
      else IT_DOL.r=-1;IT_DOL.tt=IT_DOL.txt.replace('Rechtsklick','Antippen');}
  }
  /* Zusätzliche Sperren der Hub-Tore (mods/meer.js: Meereswaffe nötig). addLock(fn): fn(n) gibt null oder {short,txt,goal,x,z} */
  const LOCKS=[];
  function lockOf(n){for(const f of LOCKS){try{const r=f(n);if(r)return r;}catch(e){err(e);}}return null;}
  const gateUnlocked=n=>n<=1||(D().boss[n-2]>0&&!lockOf(n));

  /* ================= Reisen ================= */
  function dive(){
    const d=D();if(!d.sunk)return;
    if(!d.gear){G.toast('Ohne Tauchausrüstung kannst du nicht tauchen. Besiege den Zombie-Drachen in Welt 6.');G.SND.no();return;}
    goHub();
  }
  function goHub(){
    if(riding)dismount('');
    G.travel(hubIdx);
    const d=D();if(!d.hub){d.hub=true;G.banner('Versunkenes Berzom');G.toast('Blubb! Du bist unter Wasser. Pass auf deine Luft auf. Blasenpflanzen geben dir neue Luft.');}
    try{G.shared.album&&G.shared.album.give('uw_w0');}catch(e){}
  }
  function surface(){
    if(riding)dismount('');
    const ci=castleIdx();G.travel(ci>=0?ci:0);
    if(ci>=0){P.x=G.WX-10;P.z=54.5;P.yaw=0;P.y=0;}
    G.toast('Du bist wieder aufgetaucht.');
  }
  function enterU(n,force){
    if(!force&&!gateUnlocked(n)){const lk=n>1&&D().boss[n-2]>0?lockOf(n):null;G.toast(lk?lk.txt:'Das Tor ist zu. Besiege erst den Boss in U'+(n-1)+'.');G.SND.no();return;}
    if(riding)dismount('');
    G.travel(worlds[n-1]);
    const d=D();if(!d.visit[n-1]){d.visit[n-1]=1;try{G.shared.album&&G.shared.album.give('uw_w'+n);}catch(e){}}
  }

  /* ================= Untergang: Brief und Szene ================= */
  const box=document.createElement('div');box.id='uwBox';box.hidden=true;document.body.appendChild(box);
  let boxKind='',boxCb=null;
  function openBox(kind,html,cb){if(G.state!=='play')return false;boxKind=kind;boxCb=cb||null;box.innerHTML='<div class="bk">'+html+'</div>';box.hidden=false;G.setState('modal');return true;}
  function closeBox(){if(box.hidden)return;box.hidden=true;const cb=boxCb;boxKind='';boxCb=null;toneRun=null;if(G.state==='modal')G.setState('play');if(cb)try{cb();}catch(e){err(e);}}
  addEventListener('keydown',e=>{if(!box.hidden&&e.code==='Escape'){closeBox();e.preventDefault();}});
  box.addEventListener('click',e=>{const t=e.target.closest('[data-u]');if(!t){if(e.target===box&&boxKind!=='letter')closeBox();return;}
    const a=t.dataset.u;if(a==='x')closeBox();else if(a.startsWith('s'))tonePress(+a.slice(1));else if(a==='again')tonePlay();});
  let sinkT=0;
  function sinkScene(){
    const d=D();if(d.sunk)return false;
    const html='<h3>Ein Brief für dich</h3><div class="lt"><p>Hallo, kleiner Held.</p><p>Du hast die Prinzessin gerettet. Toll gemacht. Aber freu dich nicht zu früh!</p>'+
      '<p>Ich bin der Schwarze Magier. Ich lasse Schloss Berzom im Meer versinken. Unter Wasser findest du mich nie!</p><p>Ha ha ha!</p></div>'+
      '<p>Der Boden bebt. Das Wasser steigt!</p><div class="bt"><button data-u="x">Weiter</button></div>';
    const ok=openBox('letter',html,()=>afterSink());if(!ok)return false;
    d.sunk=true;G.save();G.noise(1.6,.25,140);G.beep(70,1.4,'sawtooth',.06,-30);
    return true;
  }
  function afterSink(){
    G.banner('Berzom versinkt!');G.noise(2,.22,120);try{G.shared.feel&&G.shared.feel.kick(.8);}catch(e){}
    later.push([2.6,()=>G.toast('Schloss Berzom ist jetzt tief unter Wasser.')],
      [5.6,()=>G.toast('Im Burggraben von Welt 9 dreht sich ein Strudel. Er ist gut versteckt, ganz im Osten.')],
      [8.8,()=>{if(!D().gear)G.toast('Zum Tauchen brauchst du eine Tauchausrüstung. Der Zombie-Drache in Welt 6 hat eine.');}]);
    try{G.shared.album&&G.shared.album.give('uw_sunk');}catch(e){}
  }
  const later=[];

  /* ================= Tauchausrüstung vom Drachen ================= */
  let dragonSeen=-1,gearDropT=0;
  function dragonKills(){try{const m=G.S.mods;const dd=m&&m.dragon;return dd&&dd.kills?dd.kills|0:0;}catch(e){return 0;}}
  function giveGear(quiet){const d=D();gearDropT=0;if(d.gear)return false;d.gear=true;fillAir();if(!quiet){G.banner('Tauchausrüstung!');G.toast('Du hast eine Tauchausrüstung! Damit kannst du tauchen, wenn die Welt versunken ist.');G.SND.quest();}
    try{G.shared.album&&G.shared.album.give('uw_gear');}catch(e){}G.save();return true;}
  function checkGear(dt){
    const d=D();if(d.gear)return;const k=dragonKills();
    if(dragonSeen<0){dragonSeen=k;if(k>0){giveGear(true);G.toast('Der Zombie-Drache hat eine Tauchausrüstung verloren. Sie gehört jetzt dir. Schau im Inventar unter Sachen.');}return;}
    if(k>dragonSeen){dragonSeen=k;
      if(G.S.world===5){const a=P.yaw,x=P.x+Math.sin(a)*2,z=P.z-Math.cos(a)*2;G.dropItem(G.tileAt(x,z)==='W'?P.x:x,G.tileAt(x,z)==='W'?P.z:z,{k:'uwgear'});gearDropT=60;
        later.push([4,()=>G.toast('Der Drache hat etwas fallen lassen. Eine Tauchausrüstung!')]);}
      else giveGear(false);}
    if(gearDropT>0){gearDropT-=dt;if(gearDropT<=0||G.S.world!==5)gearDropT=0,(!D().gear&&giveGear(false));}
  }
  HOOK.takeItem.push(it=>{
    if(!it)return;
    if(it.k==='uwgear'){giveGear(false);return true;}
    if(it.k==='uwpearl'){const n=it.n||1;G.mat('perle',n);G.floatText(P.x,P.y+1.6,P.z,'+'+n+' Perle'+(n>1?'n':''),'gain');G.beep(1320,.08,'sine',.04,300);return true;}
    if(it.k==='uwteil'){G.mat('uwteil',1);G.floatText(P.x,P.y+1.6,P.z,'+1 Aufrüst-Teil','gain');G.SND.quest();return true;}
    return undefined;
  });
  HOOK.dropDraw.push((dd,dyn,dynT)=>{
    const it=dd.it;if(!it)return false;const t=G.time,b=.06*Math.sin(t*3+dd.x);
    if(it.k==='uwgear'){const m=M.mul(M.tr(dd.x,.5+b,dd.z),M.ry(t*1.4));dyn.box(m,-.18,-.3,-.12,.18,.3,.12,[.95,.8,.2]);dyn.box(m,-.14,.3,-.06,.14,.38,.06,[.3,.3,.32]);
      dyn.box(m,-.3,.05,.12,.3,.25,.2,[.2,.2,.24]);dyn.box(m,-.26,.08,.2,.26,.22,.24,[.55,.85,1]);dynT.box(null,dd.x-.08,.9,dd.z-.08,dd.x+.08,20,dd.z+.08,[.5,.9,1],.4);return true;}
    if(it.k==='uwpearl'){const m=M.mul(M.tr(dd.x,.35+b,dd.z),M.ry(t*2));dyn.box(m,-.13,-.13,-.13,.13,.13,.13,[.97,.95,1]);dyn.box(m,-.08,-.15,-.08,.08,.15,.08,[1,.9,.98]);return true;}
    if(it.k==='uwteil'){const m=M.mul(M.tr(dd.x,.45+b,dd.z),M.ry(t*1.6));dyn.box(m,-.22,-.08,-.22,.22,.08,.22,[.5,.75,.9]);dyn.box(m,-.06,-.2,-.06,.06,.2,.06,[.95,.8,.2]);
      dynT.box(null,dd.x-.06,.8,dd.z-.06,dd.x+.06,14,dd.z+.06,[.6,.9,1],.35);return true;}
    return false;
  });

  /* ================= Muscheln, Truhen, Pflanzen ================= */
  function pearls(n,x,z,quiet){G.mat('perle',n);if(!quiet)G.floatText(x,1.4,z,'+'+n+' Perle'+(n>1?'n':''),'gain');}
  function openClam(){const c=IT_CLAM.cl;if(!c||c.open)return;c.open=true;c.t=0;const n=Math.random()<PEARL.clam2?2:1;pearls(n,c.x,c.z);G.beep(1046,.12,'sine',.05);setTimeout(()=>G.beep(1568,.18,'sine',.04),110);
    const d=D();if(!d.hint.clam){d.hint.clam=true;G.toast('Eine Perle! Perlen brauchst du für Upgrades und die Perlen-Rüstung. Die gibt es im Shop unter '+shopWhere+'.');}}
  function openChest(kind){
    const n=curN(),d=D();if(!n||!RT)return;
    const first=!d[kind][n-1];
    if(kind==='wreck'){if(RT.wreckOpen)return;RT.wreckOpen=true;}else{if(RT.grottoOpen)return;RT.grottoOpen=true;}
    d[kind][n-1]=(d[kind][n-1]||0)+1;
    const f=feat(),p=kind==='wreck'?{x:f.wreck.x,z:f.wreck.z+2.4}:f.grotto.chest;
    const pe=kind==='wreck'?(first?8:2):(first?12:3),coins=(kind==='wreck'?20000:30000)*n*(first?1:.25);
    pearls(pe,p.x,p.z);G.dropCoins(p.x+1,p.z+.5,coins);
    if(kind==='grotto'&&first)G.dropItem(p.x-1,p.z+.5,{k:'uwteil'});
    G.banner(first?'Schatz!':'Truhe');G.toast(first?(kind==='wreck'?'Eine alte Schiffstruhe voller Perlen!':'Die Schatzgrotte! Hier liegen Perlen und ein Aufrüst-Teil.'):'Ein paar Perlen sind wieder drin. Komm später wieder.');
    if(!(G.SND.chest&&G.SND.chest(first?2:1)))G.SND.quest();G.puff(p.x,1,p.z,[1,.9,.5],18);G.save();
  }
  function touchPlants(){
    if(!RT)return;
    for(const p of RT.plants){if(p.cd>0)continue;if(hyp(p.x-P.x,p.z-P.z)<1.7&&P.y<2.4){p.cd=AIR.plantCd;fillAir(AIR.plant);G.floatText(p.x,1.8,p.z,'+'+AIR.plant+' s Luft','gain');G.beep(700,.12,'sine',.04,500);G.puff(p.x,1,p.z,[.85,.95,1],10);}}
    for(const p of RT.crystals){if(p.cd>0)continue;if(hyp(p.x-P.x,p.z-P.z)<1.7){p.cd=AIR.crystalCd;fillAir();G.floatText(p.x,2,p.z,'Luft voll!','gain');G.beep(880,.2,'sine',.05,700);G.puff(p.x,1.2,p.z,[.6,.95,1],18);}}
    for(const s of RT.sards){if(s.got)continue;const sy=1.2+.4*Math.sin(G.time*2+s.x);if(hyp(s.x-P.x,s.z-P.z)<2&&Math.abs(P.y+1-sy)<2){s.got=true;G.mat('sardine',1);G.floatText(s.x,sy+.6,s.z,'+1 Sardine','gain');G.beep(1200,.08,'triangle',.04,200);
      if(D().dol===1)G.toast('Sardinen: '+G.matCount('sardine')+' von '+DOL.need+'. Bring sie dem Delfin.');}}
  }

  /* ================= Tonrätsel ================= */
  const SHELLS=[['#ff7aa8',523],['#f4c430',587],['#5fd6a8',659],['#6fa8ff',784],['#c08cff',880]];
  const TONE_LEN=[3,4,4,5,5,6];
  /* Mehrspieler (Vorschlag): so viele Töne mehr, Index = Spieler in dieser Welt (1 bis 4). Allein bleibt alles wie vorher. */
  const TONE_MP=[0,1,2,3];
  const np=()=>{try{return G.players?Math.max(1,Math.min(4,G.players()|0)):1;}catch(e){return 1;}};
  let toneRun=null;
  function playTone(i,len){const s=SHELLS[i];if(!s)return;G.beep(s[1],len||.38,'sine',.09);G.beep(s[1]*2,(len||.38)*.6,'triangle',.02);
    try{const ac=G.AC;if(ac&&G.S.sound){const t=ac.currentTime,o=ac.createOscillator(),g=ac.createGain();o.type='sine';o.frequency.setValueAtTime(s[1]*1.5,t);g.gain.setValueAtTime(.015,t);g.gain.exponentialRampToValueAtTime(.0005,t+.5);o.connect(g);g.connect((G.sfxOut&&G.sfxOut())||ac.destination);o.start(t);o.stop(t+.5);}}catch(e){}}
  function openTone(){
    const n=curN();if(!n||D().tone[n-1])return;
    const pn=np(),k=n<=3?4:5,len=TONE_LEN[n-1]+TONE_MP[pn-1],seq=[];for(let i=0;i<len;i++){let v;do v=Math.floor(Math.random()*k);while(i>0&&v===seq[i-1]);seq.push(v);}
    let sh='';for(let i=0;i<k;i++)sh+='<button data-u="s'+i+'" style="background:'+SHELLS[i][0]+'" aria-label="Muschel '+(i+1)+'"></button>';
    const html='<h3>Die singende Muscheltür</h3><p>Die Tür singt eine Melodie. Hör gut zu und spiel sie nach.'+(pn>1?' Zu '+['','','zweit','dritt','viert'][pn]+' ist sie länger: '+len+' Töne.':'')+'</p><div class="sh">'+sh+'</div><div class="dots"></div><p class="msg">Hör gut zu!</p>'+
      '<div class="bt"><button data-u="again">Noch einmal hören</button><button data-u="x">Zu</button></div>';
    if(!openBox('tone',html))return;
    toneRun={seq,pos:0,busy:false,n,timers:[]};tonePlay();
  }
  function toneMsg(t){const e=box.querySelector('.msg');if(e)e.textContent=t;}
  function toneDots(){const e=box.querySelector('.dots');if(e&&toneRun)e.textContent='●'.repeat(toneRun.pos)+'○'.repeat(toneRun.seq.length-toneRun.pos);}
  function lightShell(i,ms){const b=box.querySelector('[data-u="s'+i+'"]');if(!b)return;b.classList.add('lit');setTimeout(()=>b.classList.remove('lit'),ms||300);}
  function tonePlay(){
    const r=toneRun;if(!r||r.busy)return;r.busy=true;r.pos=0;toneDots();toneMsg('Hör gut zu!');
    r.seq.forEach((v,i)=>setTimeout(()=>{if(toneRun!==r)return;playTone(v);lightShell(v,380);},500+i*620));
    setTimeout(()=>{if(toneRun!==r)return;r.busy=false;toneMsg('Jetzt du! Tippe die Muscheln in der richtigen Reihenfolge.');},500+r.seq.length*620);
  }
  function tonePress(i){
    const r=toneRun;if(!r||r.busy)return;playTone(i,.3);lightShell(i,220);
    if(r.seq[r.pos]!==i){r.busy=true;toneMsg('Hoppla, falsch. Hör noch einmal zu.');G.beep(140,.3,'square',.04);setTimeout(()=>{if(toneRun===r){r.busy=false;tonePlay();}},900);return;}
    r.pos++;toneDots();
    if(r.pos>=r.seq.length){r.busy=true;const d=D();d.tone[r.n-1]=1;toneMsg('Richtig! Die Tür geht auf.');
      [784,988,1175,1568].forEach((f,k)=>setTimeout(()=>G.beep(f,.16,'triangle',.06),300+k*120));
      mpSend({a:'tone',n:r.n});
      setTimeout(()=>{if(toneRun===r){closeBox();syncSolids();G.banner('Tür offen!');G.toast('Die Muscheltür ist offen. Dahinter ist eine Schatzgrotte!');G.save();}},1200);}
  }
  function useKeyDoor(){
    const d=D();if(d.keyDoor)return;
    if(!has('key')){G.toast('Die große Muscheltür ist fest verschlossen. Du brauchst einen Muschelschlüssel. Der Boss in den Ruinen hat einen.');G.SND.no();return;}
    d.keyDoor=true;syncSolids();G.banner('Tür offen!');G.toast('Der Muschelschlüssel passt! Der Weg zum Boss ist frei.');G.SND.quest();G.save();
    mpSend({a:'key',n:curN()});
  }
  /* ================= Mehrspieler (13.12., Kanal 'uwz') =================
     Muscheltür (Tonrätsel) und große Muscheltür: wer sie öffnet, öffnet sie für alle in dieser Welt (auch im Spielstand der anderen).
     Boss: Ist der Gastgeber in derselben Welt, ruft nur er den Boss (sobald irgendein Spieler in die Arena schwimmt). Besiegt er ihn,
     bekommt jeder Spieler hier seine eigene Belohnung und den Boss gutgeschrieben (damit geht bei jedem das nächste Welt-Tor auf). */
  const UCH='uwz';
  const umr=()=>{try{const m=G.shared.mp;return m&&m.role||null;}catch(e){return null;}};
  function mpSend(d){try{const m=G.shared.mp;if(m&&m.role&&m.send)m.send(UCH,d);}catch(e){}}
  const hostHereU=()=>!!(G.NET&&G.NET.guest);
  const remotesU=()=>{try{return(G.NET.remotes||[]).filter(r=>r&&r.alive!==false);}catch(e){return[];}};
  G.mpChans=G.mpChans||{};
  G.mpChans[UCH]=(m,from)=>{try{uwGot(m,from|0);}catch(e){err(e);}};
  function uwGot(m,from){
    if(!m)return;const n=curN(),d=D();
    if(m.a==='tone'&&n&&(m.n|0)===n&&!d.tone[n-1]){d.tone[n-1]=1;if(toneRun&&toneRun.n===n)closeBox();syncSolids();G.banner('Tür offen!');G.toast('Ein Mitspieler hat die Muscheltür geöffnet. Dahinter ist eine Schatzgrotte!');G.save();}
    else if(m.a==='key'&&n&&(m.n|0)===n&&!d.keyDoor){d.keyDoor=true;syncSolids();G.banner('Tür offen!');G.toast('Ein Mitspieler hat die große Muscheltür aufgeschlossen. Der Weg zum Boss ist frei.');G.SND.quest();G.save();}
    else if(m.a==='g'&&n&&(m.n|0)===n&&RT&&!RT.netGate){RT.netGate=true;syncSolids();if(!gateOwn(n))G.toast('Ein Mitspieler hat das Tor zum Boss geöffnet. Es bleibt für dich offen.');}
    else if(m.a==='boss'&&n&&(m.n|0)===n&&umr()==='guest'){const k=BOSSES[n-1]&&BOSSES[n-1].id;for(const z of G.zombies)if(z.net&&z.t&&z.t.k===k&&!z.dead)z.dead=true;bossWin({uwBoss:n,x:P.x,z:P.z,net:true});}
    else if(m.a==='hello'&&n){netTold=2;tellU(n);}   // sofort antworten (auch wenn ich gerade ein Fenster offen habe)
  }
  let netTold=0,helloU=0;
  function tellU(n){const d=D();if(d.tone[n-1])mpSend({a:'tone',n});if(gateOwn(n)){mpSend({a:'g',n});if(UW[n-1].gate==='key')mpSend({a:'key',n});}}
  function netTickU(dt){
    const n=curN();if(!n||!RT||!umr())return;
    /* Gast: beim Ankommen einmal nachfragen (alle 2 s, bis zu 3 Mal) */
    if(hostHereU()&&(RT.helloN|0)<3){helloU-=dt;if(helloU<=0){helloU=2;RT.helloN=(RT.helloN|0)+1;mpSend({a:'hello',n});}}
    if(!remotesU().length)return;
    netTold-=dt;if(netTold>0)return;netTold=2;   // Vorschlag: alle 2 s, so bekommen es auch später Beitretende
    tellU(n);
  }
  const mirrorBoss=()=>{const n=curN();if(!n)return null;const k=BOSSES[n-1].id;for(const z of G.zombies)if(z.net&&z.t&&z.t.k===k&&!z.dead&&!(z.dying>0))return z;return null;};

  /* ================= Delfin ================= */
  let dol=null,riding=false,rideUp=0;
  function dolInit(){
    const d=D(),n=curN(),f=feat();dol=null;
    if(d.dol===2&&uwNow()>0){dol={x:P.x-2,z:P.z+1,y:1,yaw:0,t:0};return;}
    if(n===2&&f&&f.net)dol={x:f.net.x,z:f.net.z,y:.8,yaw:0,t:0,net:d.dol===0};
  }
  function useDolphin(){
    const d=D();
    if(d.dol===0){d.dol=1;if(dol)dol.net=false;G.puff(dol?dol.x:P.x,1,dol?dol.z:P.z,[.9,.9,.8],16);G.beep(900,.15,'sine',.05,400);
      G.toast('Der Delfin ist frei! Er hat Hunger. Fang '+DOL.need+' Sardinen und bring sie ihm.');G.save();return;}
    if(d.dol===1){if(G.matCount('sardine')<DOL.need){G.toast('Der Delfin hat Hunger. Fang '+DOL.need+' Sardinen. Die Schwärme glitzern im Riff.');return;}
      G.mat('sardine',-DOL.need);d.dol=2;G.banner('Delfin gezähmt!');G.toast(G.touch?'Der Delfin ist jetzt dein Freund! Tippe auf „Delfin“, um zu reiten.':'Der Delfin ist jetzt dein Freund! Mit H reitest du auf ihm.');
      [660,880,1175,1568].forEach((f,k)=>setTimeout(()=>G.beep(f,.14,'sine',.05,200),k*110));try{G.shared.album&&G.shared.album.give('uw_dol');}catch(e){}G.save();}
  }
  function canRide(){if(D().dol!==2)return'Du hast noch keinen Delfin. Im Korallenriff ist einer gefangen.';if(uwNow()<=0)return'Hier gibt es kein Meer zum Reiten.';
    if(G.inLager(P.x,P.z))return'Im Lager ist kein Wasser. Geh hinaus.';if(G.state!=='play')return' ';return'';}
  function mount(){const w=canRide();if(w){if(w.trim()){G.toast(w);G.SND.no();}return false;}riding=true;rideUp=0;G.beep(820,.12,'sine',.05,300);G.puff(P.x,P.y+.6,P.z,[.9,.95,1],10);
    const d=D();if(!d.hint.ride){d.hint.ride=true;G.toast('Du reitest auf dem Delfin! Er schwimmt viel schneller.');}syncBtn();return true;}
  function dismount(msg){if(!riding)return;riding=false;rideUp=0;P.eyeUp=0;if(msg)G.toast(msg);syncBtn();}
  function toggleRide(){if(riding){dismount('');return false;}return mount();}
  addEventListener('keydown',e=>{
    if(e.code!=='KeyH'||e.repeat||G.state!=='play'||uwNow()<=0||(e.target&&e.target.tagName==='INPUT'))return;
    if(D().dol!==2)return;e.stopImmediatePropagation();toggleRide();
  },true);
  const tBtn=document.createElement('button');tBtn.id='tDolphin';tBtn.type='button';tBtn.textContent='Delfin';tBtn.hidden=true;
  (function(){const t=G.$('touch');if(!t)return;t.appendChild(tBtn);tBtn.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(G.state==='play')toggleRide();});tBtn.addEventListener('contextmenu',e=>e.preventDefault());})();
  let bSig='';
  function syncBtn(){const show=D().dol===2&&uwNow()>0,s=(show?1:0)+':'+(riding?1:0);if(s===bSig)return;bSig=s;tBtn.hidden=!show;tBtn.classList.toggle('on',riding);}
  function updDolphin(dt){
    if(!dol)return;dol.t+=dt;
    if(riding){dol.x=P.x;dol.z=P.z;dol.y=P.y;dol.yaw=P.yaw;return;}
    if(dol.net){dol.yaw=Math.sin(dol.t*.8)*.6;dol.y=.8+.1*Math.sin(dol.t*3);return;}
    const d=D(),f=feat();
    let tx,tz,ty;
    if(d.dol===2){const a=P.yaw+2.4;tx=P.x+Math.sin(a)*2.4;tz=P.z-Math.cos(a)*2.4;ty=clamp(P.y+1.2,.6,3.2);if(G.inLager(tx,tz)){tx=dol.x;tz=dol.z;}}
    else{const c=f&&f.net?f.net:{x:dol.x,z:dol.z};tx=c.x+Math.cos(dol.t*.7)*4;tz=c.z+Math.sin(dol.t*.7)*4;ty=1.4+Math.sin(dol.t)*.5;}
    const dx=tx-dol.x,dz=tz-dol.z,l=hyp(dx,dz);
    if(l>30){dol.x=tx;dol.z=tz;}else if(l>.1){const sp=Math.min(l*2.2,9);dol.x+=dx/l*sp*dt;dol.z+=dz/l*sp*dt;const ty2=Math.atan2(dx,dz);let q=ty2-dol.yaw;while(q>Math.PI)q-=6.283;while(q<-Math.PI)q+=6.283;dol.yaw+=clamp(q,-4*dt,4*dt);}
    dol.y+=(ty-dol.y)*Math.min(1,dt*2);
  }
  function drawDolphin(dyn,x,y,z,yaw,t,swim){
    const m=M.mul(M.tr(x,y,z),M.ry(yaw)),B=[.42,.56,.7],L=[.86,.9,.94],DK=[.3,.4,.52],k=Math.sin(t*6)*.25*swim;
    dyn.box(m,-.34,-.3,-1,.34,.3,.9,B);dyn.box(m,-.28,-.32,-.9,.28,-.12,.8,L);
    dyn.box(m,-.22,-.16,.9,.22,.18,1.35,B);dyn.box(m,-.1,-.12,1.35,.1,.02,1.7,L);
    dyn.box(m,-.05,.3,-.2,.05,.7,.25,DK);
    const tl=M.mul(m,M.mul(M.tr(0,0,-1),M.rx(k)));dyn.box(tl,-.14,-.12,-.7,.14,.12,0,B);dyn.box(tl,-.6,-.04,-.95,.6,.04,-.6,DK);
    for(const s of[-1,1])dyn.box(m,s*.34,-.2,.1,s*.75,-.14,.5,DK);
    for(const s of[-1,1]){dyn.box(m,s*.2,.06,1.05,s*.24,.14,1.15,[.05,.05,.08]);}
  }

  /* ================= Boss ================= */
  let boss=null,phase=1,armed=true,appearT=-1,trickT=4,trick=null,lastTrick='',inkT=0,bossHint=0;
  const fxs=[],rings=[],harps=[];
  const bossAlive=()=>!!boss&&!boss.dead&&!(boss.dying>0)&&G.zombies.indexOf(boss)>=0;
  const canHurt=()=>G.state==='play'&&P.inv<=0&&P.protect<=0&&!G.inLager(P.x,P.z);
  const tdmg=()=>{const b=boss?BOSSES[boss.uwBoss-1]:BOSSES[0];return Math.max(400,b.tdmgF*G.maxHp());};
  function hitP(d,sx,sz,push){if(!canHurt())return false;const r=G.damagePlayer(d*MOD.zDmg,false,{x:sx,z:sz,uw:true});
    if(r!==0&&push){const dx=P.x-sx,dz=P.z-sz,l=hyp(dx,dz)||1;P.kx+=dx/l*push;P.kz+=dz/l*push;}if(r!==0)try{G.shared.feel&&G.shared.feel.kick(.35);}catch(e){}return r!==0;}
  function appear(){
    const n=curN();if(!n||bossAlive())return boss;const f=feat(),b=BOSSES[n-1];
    tune();
    boss=G.spawnFree(b.id,f.bossAt.x,f.bossAt.z,1,{uwBoss:n,boss:true,noCorpse:true,yaw:Math.atan2(P.x-f.bossAt.x,P.z-f.bossAt.z),sy:.5});
    const hp=Math.round(Math.max(b.hpMin,b.hpK*pd()));boss.hp=boss.max=hp;
    phase=1;trick=null;trickT=rnd(3,4.5);appearT=-1;barSig='';lastTrick='';
    G.banner('Mini-Boss!');G.toast(b.name+' ist da!'+(n===1?' Wenn ein Kreis am Boden blinkt, geh weg oder schwimm nach oben!':''));
    G.beep(60,1.3,'sawtooth',.08,-20);setTimeout(()=>G.beep(45,1.4,'sawtooth',.08,-8),380);G.noise(1,.22,160);G.puff(f.bossAt.x,1,f.bossAt.z,[.8,.95,1],34);
    return boss;
  }
  function bossGone(){boss=null;phase=1;trick=null;fxs.length=0;rings.length=0;barSig='';}
  function circle(x,z,r,warn,kind,yMax,eff){fxs.push({x,z,r,warn,w0:warn,life:.35,kind,yMax:yMax===undefined?99:yMax,eff:eff||'',done:false});}
  function startTrick(z,k){
    const b=BOSSES[z.uwBoss-1],p2=phase===2;
    if(k==='jump'){const tx=P.x,tz=P.z;trick={k,t:0,dur:p2?1:1.2,sx:z.x,sz:z.z,tx,tz};circle(tx,tz,p2?4:3.4,trick.dur,'jump',1.3);G.beep(120,.5,'sawtooth',.05,200);}
    else if(k==='ring'){rings.push({x:z.x,z:z.z,r:.5,v:p2?9:7.5,max:p2?18:15,hit:false});G.noise(.6,.2,200);G.toast('Eine Welle! Schwimm nach oben!');trick={k,t:0,dur:.6};}
    else if(k==='charge'){const a=Math.atan2(P.x-z.x,P.z-z.z);trick={k,t:0,warn:p2?.8:1.1,dur:1.1,a,sx:z.x,sz:z.z,hit:false};G.beep(200,.6,'square',.04,-120);}
    else if(k==='summon'){let kids=0;for(const q of G.zombies)if(q.uwMin&&!q.dead&&!(q.dying>0))kids++;const nn=Math.min(3,6-kids);
      for(let i=0;i<nn&&G.zombies.length<40;i++){const a=Math.random()*6.283,x=z.x+Math.cos(a)*3.5,zz=z.z+Math.sin(a)*3.5;if(G.tileAt(x,zz)!=='G')continue;G.spawnFree(b.minion,x,zz,1,{aggro:true,uwMin:true});G.puff(x,1,zz,[.8,.95,1],12);}
      G.beep(150,.4,'sawtooth',.05,-60);trick={k,t:0,dur:.6};}
    else if(k==='ink'){inkT=p2?7:5;G.puff(z.x,2,z.z,[.05,.05,.08],40);G.toast('Tinte! Du siehst fast nichts. Bleib in Bewegung!');G.noise(.8,.2,300);trick={k,t:0,dur:.5};}
    else if(k==='shock'){trick={k,t:0,dur:p2?1:1.3};circle(z.x,z.z,p2?6.5:5.5,trick.dur,'shock',99);trick.fx=fxs[fxs.length-1];G.beep(1400,.4,'sawtooth',.02,-900);}
    else{/* tent, ice, lava: Kreise um den Spieler */const nn=p2?5:3;const kind=k;
      circle(P.x,P.z,2.4,1.2,kind,99,k==='ice'?'slow':k==='lava'?'burn':'');
      for(let i=1;i<nn;i++){const a=Math.random()*6.283,r=rnd(3,7),x=P.x+Math.cos(a)*r,zz=P.z+Math.sin(a)*r;if(G.tileAt(x,zz)==='R')continue;circle(x,zz,2.2,1.2+i*.12,kind,99,k==='ice'?'slow':k==='lava'?'burn':'');}
      G.beep(k==='ice'?900:k==='lava'?180:240,.5,'triangle',.04,-100);trick={k,t:0,dur:1.4};}
    lastTrick=k;
  }
  function bossAI(z,dt,sees,dist){
    if(z!==boss){z.dead=true;return;}
    const b=BOSSES[z.uwBoss-1];z.kx*=.3;z.kz*=.3;
    if(G.inLager(P.x,P.z)){z.wind=0;z.atkCd=Math.max(z.atkCd,1);}
    if(phase===1&&z.hp<z.max*.5){phase=2;z.speed=b.speed*1.25;G.banner('Phase 2!');G.toast(b.name+' wird wütend! Jetzt kommen die Tricks schneller.');G.beep(70,1,'sawtooth',.07,60);trickT=Math.min(trickT,2);barSig='';}
    if(trick){trick.t+=dt;
      if(trick.k==='jump'){const k=clamp(trick.t/trick.dur,0,1);z.x=lerp(trick.sx,trick.tx,k);z.z=lerp(trick.sz,trick.tz,k);z.y=Math.max(0,G.groundAt(z.x,z.z))+Math.sin(k*Math.PI)*5;z.wind=0;
        if(k>=1){G.noise(.6,.3,140);G.puff(z.x,.3,z.z,[.8,.8,.7],24);try{G.shared.feel&&G.shared.feel.kick(.4);}catch(e){}trick=null;}}
      else if(trick.k==='charge'){
        if(trick.t<trick.warn){z.x=trick.sx;z.z=trick.sz;z.yaw=trick.a;z.wind=0;}
        else{const v=phase===2?17:15;z.x+=Math.sin(trick.a)*v*dt;z.z+=Math.cos(trick.a)*v*dt;z.yaw=trick.a;z.wind=0;const ox=z.x,oz=z.z;G.collide(z,.9,true);
          if(!trick.hit&&hyp(P.x-z.x,P.z-z.z)<1.8+b.size*.2&&Math.abs(P.y-z.y)<2.6){trick.hit=true;hitP(tdmg(),z.x,z.z,10);}
          if(trick.t>=trick.warn+trick.dur||hyp(ox-z.x,oz-z.z)>.05)trick=null;}}
      else if(trick.k==='shock'){if(trick.fx){trick.fx.x=z.x;trick.fx.z=z.z;}z.wind=0;if(trick.t>=trick.dur)trick=null;}
      else if(trick.t>=trick.dur)trick=null;
      if(!trick){const iv=TRICK_T[phase-1];trickT=rnd(iv[0],iv[1]);}
    }else{trickT-=dt;if(trickT<=0){if(sees&&dist<26&&canHurt()){let k;const L=b.tricks;do k=L[Math.floor(Math.random()*L.length)];while(L.length>1&&k===lastTrick);startTrick(z,k);}else trickT=.6;}}
    if(!trick||trick.k!=='jump'){const swim=z.uwBoss!==1&&z.uwBoss!==3;const g=Math.max(0,G.groundAt(z.x,z.z));
      if(swim){z.sy=z.sy||0;const ty=sees&&dist<10?clamp(P.y-.4,0,2):.4+.3*Math.sin(G.time);z.sy+=clamp(ty-z.sy,-1.5*dt,1.5*dt);z.y=g+z.sy;}}
    G.collide(z,.9,true);
  }
  function updFx(dt){
    for(let i=fxs.length-1;i>=0;i--){const q=fxs[i];
      if(q.warn>0){q.warn-=dt;if(q.warn<=0&&!q.done){q.done=true;
        if(hyp(P.x-q.x,P.z-q.z)<q.r+.3&&P.y<q.yMax){if(hitP(tdmg()*(q.kind==='shock'?1.1:1),q.x,q.z,q.kind==='jump'?12:4)){
          if(q.eff==='slow')slowT=Math.max(slowT,2.5);if(q.eff==='burn')burnT=Math.max(burnT,3);if(q.kind==='shock'){P.root=Math.max(P.root,.6);G.floatText(P.x,P.y+2.2,P.z,'Strom!','dmg');}
          if(G.state!=='play')return;}}
        G.puff(q.x,.3,q.z,q.kind==='lava'?[1,.5,.1]:q.kind==='ice'?[.8,.95,1]:q.kind==='shock'?[1,1,.4]:[.7,.75,.8],10);}}
      else{q.life-=dt;if(q.life<=0)fxs.splice(i,1);}}
    for(let i=rings.length-1;i>=0;i--){const q=rings[i];q.r+=q.v*dt;
      if(!q.hit&&Math.abs(hyp(P.x-q.x,P.z-q.z)-q.r)<.8&&P.y<1){q.hit=true;hitP(tdmg()*.9,q.x,q.z,9);if(G.state!=='play')return;}
      if(q.r>q.max)rings.splice(i,1);}
    for(let i=harps.length-1;i>=0;i--){const h=harps[i];h.life-=dt;h.x+=h.vx*dt;h.z+=h.vz*dt;h.y+=h.vy*dt;
      let dead=h.life<=0||G.tileAt(h.x,h.z)==='R';
      if(!dead&&hyp(P.x-h.x,P.z-h.z)<.8&&h.y>P.y-.2&&h.y<P.y+2.2){dead=true;if(canHurt()){G.damagePlayer(h.dmg*MOD.zDmg,false,{x:h.x-h.vx,z:h.z-h.vz,uw:true});G.floatText(P.x,P.y+2.2,P.z,'Harpune!','dmg');if(G.state!=='play')return;}}
      if(dead)harps.splice(i,1);}
  }
  let slowT=0,burnT=0,burnAcc=0,stingT=0;

  /* ================= Wasser-Zombies: Verhalten ================= */
  HOOK.zombie.push((z,dt,sees,dist)=>{
    const t=z.t;if(!t||!t.uw)return;
    try{
      if(t.uwBoss){bossAI(z,dt,sees,dist);return;}
      if(z.uwI===undefined){z.uwI=1;const n=Math.max(1,curN());z.wn=n;z.sy=.3+Math.random()*.6;z.ph=Math.random()*6;z.cd=rnd(2,5);}
      const k=t.k,g=Math.max(0,G.groundAt(z.x,z.z));z.ph+=dt;
      if(SWIMMER[k]){const ty=sees&&dist<10?clamp(P.y,0,AIR.top):(k==='UQ'?.8+.4*Math.sin(z.ph*1.3):.3+.2*Math.sin(z.ph));z.sy+=clamp(ty-z.sy,-1.6*dt,1.6*dt);z.y=g+z.sy;}
      if(k==='UF'){/* Hüpfen */const h=Math.abs(Math.sin(z.ph*2.4));z.y=g+h*1.1;if(sees&&h>.6){z.x+=Math.sin(z.yaw)*1.2*dt;z.z+=Math.cos(z.yaw)*1.2*dt;}}
      else if(k==='UD'){/* Harpune werfen */z.cd-=dt;if(sees&&dist>4&&dist<15&&z.cd<=0&&canHurt()&&!G.losBlocked(z.x,z.z,P.x,P.z)){z.cd=rnd(4,6.5);
        const dx=P.x-z.x,dz=P.z-z.z,dy=(P.y+1.2)-(z.y+1.3),l=hyp(dx,dz)||1,v=12;harps.push({x:z.x,y:z.y+1.3,z:z.z,vx:dx/l*v,vz:dz/l*v,vy:dy/l*v,life:2,dmg:t.dmg*.8});G.beep(500,.1,'triangle',.03,-300);}}
      else if(k==='UQ'){/* Nesseln */if(dist<1.6&&Math.abs(P.y-z.y)<2){z.cd-=dt;if(z.cd<=0){z.cd=1;if(canHurt()&&G.damagePlayer(t.dmg*.45*MOD.zDmg,false,z)!==0){stingT=1.6;G.floatText(P.x,P.y+2.2,P.z,'Autsch, Nesseln!','dmg');}}}}
      else if(k==='UH'){/* Anlauf */if(z.dash>0){z.dash-=dt;z.x+=Math.sin(z.yaw)*7*dt;z.z+=Math.cos(z.yaw)*7*dt;G.collide(z,.4,true);}
        else{z.cd-=dt;if(sees&&dist>3.5&&dist<12&&z.cd<=0){z.dash=.7;z.cd=rnd(4,6);G.beep(260,.25,'sawtooth',.03,200);}}}
      else if(k==='UK'){/* langsam drehen, Schild auf nach dem Angriff */
        if(z.pyaw!==undefined){let q=z.yaw-z.pyaw;while(q>Math.PI)q-=6.283;while(q<-Math.PI)q+=6.283;z.yaw=z.pyaw+clamp(q,-1.5*dt,1.5*dt);}z.pyaw=z.yaw;
        if(z.wind>0&&!z.wasW)z.open=1.5;z.wasW=z.wind>0;if(z.open>0)z.open-=dt;}
      else if(k==='UA'){/* Strom */if(z.charge>0){z.charge-=dt;z.wind=0;if(z.charge<=0){z.cd=rnd(5,7);G.puff(z.x,z.y+1,z.z,[1,1,.4],16);G.beep(1600,.18,'sawtooth',.03,-1200);
          if(hyp(P.x-z.x,P.z-z.z)<3.6&&Math.abs(P.y-z.y)<2.6&&canHurt()){const red=armN()>=4?.5:1;if(G.damagePlayer(t.dmg*1.2*red*MOD.zDmg,false,z)!==0){P.root=Math.max(P.root,.5*red);G.floatText(P.x,P.y+2.2,P.z,'Strom!','dmg');}}}}
        else{z.cd-=dt;if(sees&&dist<5&&z.cd<=0)z.charge=1.1;}}
    }catch(e){err(e);}
  });
  /* Krabben-Schild: vorne blocken, von hinten treffen */
  let blockT=0;
  HOOK.hurt.push((z,d,byPlayer,head,burn)=>{
    if(!z.t||!byPlayer||burn)return;
    const isCrab=z.t.k==='UK'||(z.t.uwBoss&&BOSSES[z.t.uwBoss-1].shield);if(!isCrab||z.open>0)return;
    const fx=Math.sin(z.yaw),fz=Math.cos(z.yaw),dx=P.x-z.x,dz=P.z-z.z,l=hyp(dx,dz)||1;
    if((dx*fx+dz*fz)/l>.25){z.hp+=d;if(G.time>blockT){blockT=G.time+.4;G.floatText(z.x,z.y+2.9*(z.t.size||1),z.z,'Geblockt!','hs');G.beep(1800,.06,'square',.03,-600);}
      const dd=D();if(!dd.hint.crab){dd.hint.crab=true;G.toast('Die Schere blockt! Lauf um die Krabbe herum und triff sie von hinten. Nach ihrem Angriff ist sie kurz offen.');}}
  });
  HOOK.incoming.push((d,raw,src)=>{
    if(uwNow()<=0||raw)return;
    let m=1;if(isUnder())m*=1-ARM.red*armN();
    return m!==1?d*m:undefined;
  });
  HOOK.kill.push((z,reward)=>{
    if(!z||!z.t||!z.t.uw)return;
    if(z.t.uwBoss){if(z===boss)bossWin(z);return;}
    if(!reward)return;const d=D();d.kills=(d.kills||0)+1;
    if(Math.random()<PEARL.zombie)G.dropItem(z.x,z.z,{k:'uwpearl',n:1});
  });

  /* ================= Boss besiegt ================= */
  function bossWin(z){
    const n=z.uwBoss,b=BOSSES[n-1],d=D(),first=!d.boss[n-1];d.boss[n-1]=(d.boss[n-1]||0)+1;
    if(!z.net&&umr()==='host'&&remotesU().length)mpSend({a:'boss',n});
    const x=z.x,zz=z.z,drop=(it,i,k)=>{const a=i/k*6.283;let px=x+Math.cos(a)*2,pz=zz+Math.sin(a)*2;if(G.tileAt(px,pz)!=='G'){px=x;pz=zz;}G.dropItem(px,pz,it);};
    const items=[];
    if(first||Math.random()<BREW.partAgain)items.push({k:'uwteil'});
    const pe=first?BREW.pearls+BREW.pearlsN*n:BREW.again+BREW.againN*n;for(let i=0;i<Math.min(pe,8);i++)items.push({k:'uwpearl',n:Math.ceil(pe/Math.min(pe,8))});
    if(G.shared.forge){items.push({k:'stone',w:'w'},{k:'stone',w:'a'});}
    if(G.shared.scrolls)items.push({k:'scroll',kind:'gold'});
    items.forEach((it,i)=>drop(it,i,items.length));
    const msgs=[];
    if(first&&b.tool&&!d.tools[b.tool]){d.tools[b.tool]=true;msgs.push('Du hast jetzt: '+TOOLS[b.tool].name+'. '+TOOLS[b.tool].t);}
    try{const al=G.shared.album;if(al)al.give('uw_b'+n);}catch(e){}
    if(Math.random()<RARE){const r=rare();if(r)msgs.push(r);}
    try{const ps=G.shared.pass;if(ps&&ps.addPoints)ps.addPoints(BREW.pass);}catch(e){}
    G.banner(b.name+' besiegt!');
    G.toast(first?'Super! Sammle deine Belohnung ein. Im Lager steht jetzt eine Trophäe.':'Wieder besiegt! Sammle deine Belohnung ein.');
    let tt=3.2;for(const m of msgs){later.push([tt,()=>G.toast(m)]);tt+=3.2;}
    if(first&&n<6)later.push([tt,()=>G.toast('Im versunkenen Berzom ist jetzt das Tor zu U'+(n+1)+' offen.')]);
    if(first&&bossesDone()>=6)later.push([tt+3.2,()=>{G.banner('Alle sechs Bosse!');G.toast('Du hast alle Unterwasser-Bosse besiegt. Im versunkenen Berzom regt sich etwas.');}]);
    for(let i=0;i<6;i++)setTimeout(()=>G.beep([392,523,659,784,1047,1319][i],i===5?.6:.13,'square',.05),i*120);
    G.puff(x,2,zz,[.8,.95,1],40);armed=false;bossGone();syncSolids();G.refresh();G.save();
  }
  function rare(){
    try{const E=G.shared.elements;if(E&&E.EL){const miss=Object.keys(E.EL).filter(k=>!(G.S.mods.elements&&G.S.mods.elements.own&&G.S.mods.elements.own[k]));
        if(miss.length&&Math.random()<.5){const k=miss[Math.floor(Math.random()*miss.length)];E.give(k);return 'Selten! Du findest ein '+E.EL[k].name+'-Schwert.';}}
      const C=G.shared.companions;if(C&&C.give){const k=['molch','falter','kroete'][Math.floor(Math.random()*3)];if(C.give(k,1))return 'Selten! Ein neuer Begleiter schwimmt zu dir. Schau im Inventar unter Tiere.';}}catch(e){err(e);}
    pearls(10,P.x,P.z,true);return 'Selten! Eine Riesenmuschel mit 10 Perlen.';
  }

  /* ================= Hauptschleife ================= */
  let hintT=0,curWarn='',startT=-1,lastWorld=-1;
  HOOK.update.push(dt=>{
    for(let i=0;i<later.length;i++){const l=later[i];l[0]-=dt;if(l[0]<=0){later.splice(i--,1);try{l[1]();}catch(e){err(e);}}}
    if(G.state==='menu')return;
    tuneT-=dt;if(tuneT<=0){tuneT=1;try{tune();}catch(e){err(e);}}
    checkGear(dt);
    /* Fortsetzen nach dem Laden */
    if(startT>=0&&G.state==='play'){startT-=dt;if(startT<0){const d=D();const w=d.at>=1?(d.at===1?hubIdx:worlds[d.at-2]):-1;if(w>=0&&d.sunk&&d.gear&&G.S.world!==w&&G.S.world===0&&G.inLager(P.x,P.z)){G.travel(w);G.toast('Du tauchst weiter, wo du warst.');}}}
    /* Untergang */
    if(!D().sunk&&castleWon()&&G.state==='play'){const c=castle();if(!(c&&c.modal)&&!(c&&c.boss)){sinkT+=dt;if(sinkT>6){sinkT=0;sinkScene();}}}
    const u=uwNow();
    if(u<=0){if(riding)dismount('');warn('');drawBar();IT_DIVE.r=D().sunk?3.4:-1;return;}
    const d=D(),n=curN(),c=cfgN(),under=isUnder();
    /* Aussehen unter Wasser (auch wenn das Spiel gerade pausiert) */
    const cs=c||HUB,base=[.56,.79,.95],lum=clamp((MOD.sky[0]+MOD.sky[1]+MOD.sky[2])/(base[0]+base[1]+base[2]),.55,1.1);
    for(let i=0;i<3;i++){MOD.sky[i]=cs.sky[i]*lum;MOD.light[i]*=cs.light[i];}
    let fog0=cs.fog[0],fog1=cs.fog[1];
    const dark=c&&(c.dark||(c.gate==='light'&&P.x>feat().arena));
    if(dark){if(has('light')){fog0=5;fog1=30;for(let i=0;i<3;i++)MOD.light[i]*=.75;}else{fog0=1.2;fog1=9;for(let i=0;i<3;i++){MOD.light[i]*=.3;MOD.sky[i]*=.25;}}}
    if(inkT>0){inkT-=dt;const k=Math.min(1,inkT);fog0=lerp(fog0,.6,k);fog1=lerp(fog1,6,k);for(let i=0;i<3;i++)MOD.sky[i]*=1-.8*k;}
    MOD.fog[0]=Math.min(MOD.fog[0],fog0);MOD.fog[1]=Math.min(MOD.fog[1],fog1);
    if(G.state!=='play')return;
    weatherCtl();
    /* Schwimmen */
    if(under){
      MOD.pSpeed*=AIR.swim*AIR.fin[clamp(d.fin|0,0,AIR.fin.length-1)];
      if(riding){rideUp=Math.min(1,rideUp+dt*2.5);MOD.pSpeed*=1+(DOL.speed-1)*rideUp;P.eyeUp=DOL.eye*rideUp;}
      const g=Math.max(0,G.groundAt(P.x,P.z));
      if(P.y>=g-.02){const up=G.keys.Space&&P.root<=0;const vt=up?AIR.up:(P.y>g+.01?-AIR.sink:0);P.ground=false;P.vy=vt+20*dt;}
      if(P.y>AIR.top){P.y=AIR.top;if(P.vy>20*dt)P.vy=20*dt;}
      if(slowT>0){slowT-=dt;MOD.pSpeed*=.55;}
      if(stingT>0){stingT-=dt;MOD.pSpeed*=.7;}
      if(burnT>0){burnT-=dt;burnAcc+=dt;if(burnAcc>=1){burnAcc-=1;G.damagePlayer(G.maxHp()*.02,true);if(G.state!=='play')return;}}
      /* Luft */
      air-=dt;
      if(air<=0){air=0;noAirT+=dt;if(noAirT>=1){noAirT-=1;if(!d.hint.noAir||Math.random()<.2){d.hint.noAir=true;G.toast('Keine Luft mehr! Schnell zu einer Blasenpflanze oder ins Lager!');}
        G.damagePlayer(G.maxHp()*AIR.hurt,true);G.floatText(P.x,P.y+2.2,P.z,'Keine Luft!','dmg');if(G.state!=='play')return;}}
      else{noAirT=0;if(air<airMax()*AIR.warn){lowBeep-=dt;if(lowBeep<=0){lowBeep=2.2;G.beep(520,.1,'sine',.04,-200);}}}
      /* Strömungen und heißes Wasser */
      const f=feat();
      if(f&&f.currents)for(const q of f.currents){if(!ZONE(q,P.x,P.z))continue;const v=q.v*(has('anchor')?(q.strong?.08:.4):1);P.kx+=q.dx*v*dt*8;P.kz+=q.dz*v*dt*8;
        if(q.strong&&!has('anchor')){hint('anchor','Die Strömung ist zu stark! Mit einem Strömungsanker kommst du durch. Der Boss im Korallenriff hat einen.');}}
      if(f&&f.heat&&ZONE(f.heat,P.x,P.z)){if(has('heat'))MOD.pSpeed*=1;else{burnAcc+=dt*2;if(burnAcc>=1){burnAcc-=1;G.damagePlayer(G.maxHp()*.06,true);G.floatText(P.x,P.y+2.2,P.z,'Heiß!','dmg');if(G.state!=='play')return;}
        P.kx-=6*dt*8;hint('heat','Das Wasser kocht! Ohne Hitzemuschel kommst du hier nicht durch. Der Frost-Hai in der Eishöhle hat eine.');}}
      touchPlants();
    }else{
      if(riding)dismount('Im Lager steigst du vom Delfin ab.');
      if(P.eyeUp>0&&!riding)P.eyeUp=0;
      fillAir(dt*40);   // Im Lager (Luftglocke) füllt sich die Luft schnell
      slowT=stingT=burnT=0;
    }
    if(RT){for(const p of RT.plants)if(p.cd>0)p.cd-=dt;for(const p of RT.crystals)if(p.cd>0)p.cd-=dt;for(const c2 of RT.clams)c2.t+=dt;}
    updDolphin(dt);updFx(dt);if(G.state!=='play')return;
    syncItems();syncSolids();syncBtn();
    /* Tor-Hinweise */
    if(n&&c.gate&&!gateOpen(n)){const g=feat().gate;if(hyp((g.x0+g.x1)/2-P.x,(g.z0+g.z1)/2-P.z)<9){
      if(c.gate==='light')hint('light','Da drin ist es stockdunkel. Du brauchst eine Leuchtqualle. Die Kröte im Seerosenteich hat eine.');
      else if(c.gate==='compass')hint('compass','Die Wirbel werfen dich zurück. Mit dem Tiefsee-Kompass findest du den Weg. Der Glut-Aal hat einen.');}}
    /* Boss */
    if(boss&&!bossAlive()&&!(boss.dying>0))bossGone();
    if(n&&!boss&&!hostHereU()){
      if(appearT>=0){appearT-=dt;if(appearT<=0){appearT=-1;appear();}}
      else if(armed&&[P].concat(remotesU()).some(b=>b.x>feat().arena&&!G.inLager(b.x,b.z))){appearT=2;G.toast('Das Wasser bebt. Etwas Großes kommt!');G.noise(1.2,.2,110);}
    }
    netTickU(dt);
    if(dark&&!has('light'))curWarn='Stockdunkel!';
    else if(fxs.some(q=>q.warn>0&&hyp(q.x-P.x,q.z-P.z)<q.r+1.5))curWarn='Weg aus dem Kreis!';
    else if(rings.length)curWarn='Welle! Schwimm nach oben!';
    else if(trick&&trick.k==='charge'&&trick.t<trick.warn)curWarn='Gleich stürmt er los! Zur Seite!';
    else if(air<=0&&under)curWarn='Keine Luft!';
    else curWarn='';
    warn(curWarn);
  });
  const hinted={};
  function hint(k,t){if(hinted[k]&&G.time<hinted[k])return;hinted[k]=G.time+12;G.toast(t);}
  let forced=false;
  function weatherCtl(){const w=G.shared.weather;if(!w)return;try{if(w.kind!=='sonnig'){w.set('sonnig',true);}if(w.left<120)w.left=600;forced=true;}catch(e){}}
  function release(){const w=G.shared.weather;if(forced&&w){try{w.left=Math.min(w.left,4);}catch(e){}}forced=false;}

  HOOK.world.push(i=>{
    try{
      bossGone();armed=true;appearT=-1;inkT=0;harps.length=0;slowT=stingT=burnT=0;
      if(riding)dismount('');P.eyeUp=0;
      const u=uwOf(i);
      if(u>0){RT=freshRT();air=airMax();const d=D();d.at=u;dolInit();tune();
        if(u>=2){const n=u-1;if(!d.visit[n-1])d.visit[n-1]=1;try{G.shared.album&&G.shared.album.give('uw_w'+n,true);}catch(e){}}}
      else{RT=null;dol=null;if(forced)release();const d=D();if(lastWorld>=0&&uwOf(lastWorld)>0)d.at=0;}
      lastWorld=i;barSig='';syncBtn();
    }catch(e){err(e);}
  });
  HOOK.start.push(()=>{dc=null;const d=D();dragonSeen=-1;startT=d.at>0?.5:-1;air=airMax();});
  HOOK.death.push(()=>{
    fxs.length=0;rings.length=0;harps.length=0;trick=null;inkT=0;if(riding)dismount('');
    if(bossAlive()){boss.hp=boss.max;boss.burn=0;phase=1;boss.speed=BOSSES[boss.uwBoss-1].speed;G.toast(BOSSES[boss.uwBoss-1].name+' hat sich wieder voll geheilt.');}
  });
  if(HOOK.respawn)HOOK.respawn.push(()=>{if(uwNow()>0){air=airMax();barSig='';}});
  HOOK.hud.push(st=>{
    drawBar();
    if(uwNow()<=0){if(G.S.world===castleIdx()&&D().sunk&&!D().hub&&hyp(P.x-IT_DIVE.x,P.z-IT_DIVE.z)<12)st.push('Hier blubbert etwas im Wasser');return;}
    if(riding)st.push(G.touch?'Du reitest auf dem Delfin':'Du reitest auf dem Delfin · H: absteigen');
    if(slowT>0)st.push('Eiskalt: du bist langsamer');if(burnT>0)st.push('Du brennst');
    if(bossAlive()){const q=hyp(boss.x-P.x,boss.z-P.z);if(q>22)st.push(BOSSES[boss.uwBoss-1].name+': '+Math.round(q)+' Blöcke entfernt');}
  });

  /* ================= Feste Welt zeichnen ================= */
  const WCEIL=9;
  function trophies(m){
    const d=D();if(!d.boss.some(b=>b>0))return;
    /* Trophäenwand an der Nordwand des Hauses (außen) */
    m.box(null,3.6,1.15,54.62,12.4,1.25,55,G.hex('#7a4a2a'));
    BOSSES.forEach((b,i)=>{if(!d.boss[i])return;const x=4.3+i*1.4,c=BCOLS[i];
      m.box(null,x-.5,1.3,54.75,x+.5,2.5,54.98,G.hex('#5a3a1e'));m.box(null,x-.4,1.4,54.72,x+.4,2.4,54.76,[.95,.8,.25]);
      m.box(null,x-.18,1.55,54.6,x+.18,1.9,54.72,c.body);m.box(null,x-.15,1.9,54.6,x+.15,2.2,54.72,c.head);m.box(null,x-.1,2.02,54.58,x-.03,2.09,54.6,[1,1,1]);m.box(null,x+.03,2.02,54.58,x+.1,2.09,54.6,[1,1,1]);});
  }
  function rockTile(m,x,z,c,R,tall){
    for(let i=0;i<2;i++)for(let j=0;j<2;j++){const h=(tall?6:4)+R()*3,v=.82+.2*R(),x0=x+i*2,z0=z+j*2;m.box(null,x0,-.2,z0,x0+2,h,z0+2,[c[0]*v,c[1]*v,c[2]*v],1,G.T_STEIN);}
  }
  HOOK.stat.push((m,w,world)=>{
    try{trophies(m);}catch(e){err(e);}
    const W=G.WORLDS[world];if(!W||!W.uw||!W.uwf)return;
    try{
      const c=W.uw>=2?UW[W.uw-2]:null,cs=c||HUB,map=W.map,R=rng(world*13+5),f=W.uwf;
      /* Boden und Felsen */
      for(let tz=0;tz<MH;tz++)for(let tx=0;tx<MW;tx++){const t=map[tz][tx],x=tx*TL,z=tz*TL;
        if(t==='G'){const v=.9+.12*G.hash(tx*1.7,tz*2.3),fc=cs.floor;m.top(x,z,x+TL,z+TL,.02,[fc[0]*v,fc[1]*v,fc[2]*v]);
          for(let i=0;i<2;i++){const a=G.hash(tx*7+i,tz*3),b=G.hash(tx*5,tz*9+i);m.top(x+a*3.2,z+b*3.2,x+a*3.2+.8,z+b*3.2+.25,.03,[fc[0]*.85,fc[1]*.85,fc[2]*.85]);}}
        else if(t==='R')rockTile(m,x,z,cs.rock,R,tx===22||tx===23||tx===36||tx===37);}
      /* Wasseroberfläche von unten und Luftglocke über dem Lager */
      w.top(-60,-60,G.WX+60,G.WZ+60,WCEIL,c&&c.lava?[.6,.3,.2]:[.55,.8,.95],.35);
      w.box(null,.2,0,52.1,27.9,WCEIL-.2,79.8,[.8,.95,1],.1);
      if(W.uw===1)drawHub(m,w,f,R);else drawU(m,w,f,c,R);
    }catch(e){err(e);}
  });
  function arch(m,x,z,col,h){const st=[.62,.64,.66];m.box(null,x-2.6,-.2,z-.5,x-1.8,h,z+.5,st,1,G.T_STEIN);m.box(null,x+1.8,-.2,z-.5,x+2.6,h,z+.5,st,1,G.T_STEIN);
    m.box(null,x-2.8,h,z-.6,x+2.8,h+.8,z+.6,st,1,G.T_STEIN);m.box(null,x-.6,h+.1,z+.6,x+.6,h+.7,z+.66,col);m.box(null,x-.6,h+.1,z-.66,x+.6,h+.7,z-.6,col);}
  function drawHub(m,w,f,R){
    const st=[.66,.66,.64];
    for(const r of f.ruins){const h=r[4];for(let x=r[0];x<r[2]-.01;x+=2)for(let z=r[1];z<r[3]-.01;z+=2){const hh=h*(.55+.45*G.hash(x,z)),v=.8+.2*G.hash(z,x);m.box(null,x,-.2,z,Math.min(r[2],x+2),hh,Math.min(r[3],z+2),[st[0]*v,st[1]*v,st[2]*v],1,G.T_STEIN);}}
    for(const p of f.pillars){const h=2+G.hash(p[0],p[1])*4;m.box(null,p[0]-.7,-.2,p[1]-.7,p[0]+.7,h,p[1]+.7,[.8,.78,.74],1,G.T_STEIN);m.box(null,p[0]-.9,-.2,p[1]-.9,p[0]+.9,.4,p[1]+.9,[.7,.68,.64],1,G.T_STEIN);}
    /* gefallene Säulen und Banner */
    m.box(null,60,0,20,68,.9,21,[.78,.76,.72],1,G.T_STEIN);m.box(null,130,0,16,131,.9,24,[.78,.76,.72],1,G.T_STEIN);
    m.box(null,40,2,40.98,44,4.5,41.02,[.22,.4,.18]);m.box(null,150,1.5,40.98,154,4,41.02,[.42,.16,.48]);
    /* Plaza vor der Tempeltür (frei für masmia.js) */
    const dr=f.door;for(let x=dr.x-7;x<dr.x+7;x+=2)m.top(x,dr.z-3,x+2,dr.z+9,.04,((x/2)&1)?[.72,.7,.66]:[.6,.58,.56]);
    f.gates.forEach((g,i)=>arch(m,g.x,g.z,G.hex(UW[i].col),4.2));
    /* Seegras */
    for(let i=0;i<70;i++){const x=10+R()*175,z=4+R()*72;if(G.inLager(x,z)||hyp(x-dr.x,z-dr.z)<6)continue;const h=1+R()*3;m.box(null,x-.05,0,z-.05,x+.05,h,z+.05,[.2,.5+R()*.2,.25]);}
  }
  function drawU(m,w,f,c,R){
    /* Wrack */
    const wk=f.wreck,wd=G.hex('#5e3e22'),wd2=G.hex('#7a5230');
    m.box(null,wk.x-7,-.3,wk.z-1.6,wk.x+6,1.2,wk.z+1.6,wd);m.box(null,wk.x+6,-.3,wk.z-1.2,wk.x+7.5,1.1,wk.z+1.2,wd2);m.box(null,wk.x-7,1.2,wk.z-1.7,wk.x+6,1.5,wk.z-1.4,wd2);m.box(null,wk.x-7,1.2,wk.z+1.4,wk.x+6,1.5,wk.z+1.7,wd2);
    const mm=M.mul(M.tr(wk.x-1,0,wk.z),M.rz(.35));m.box(mm,-.2,0,-.2,.2,6,.2,wd);m.box(mm,-.04,3,-1.6,.04,5.4,1.6,[.85,.82,.72]);
    m.box(null,wk.x-.6,0,wk.z+1.9,wk.x+.6,.8,wk.z+2.7,G.hex('#7a4a2a'));m.box(null,wk.x-.62,.8,wk.z+1.88,wk.x+.62,.95,wk.z+2.72,G.hex('#f4c430'));
    /* Grotte: Truhe */
    const gc=f.grotto.chest;m.box(null,gc.x-.7,0,gc.z-.5,gc.x+.7,.9,gc.z+.5,G.hex('#7a4a2a'));m.box(null,gc.x-.72,.9,gc.z-.52,gc.x+.72,1.05,gc.z+.52,G.hex('#f4c430'));
    for(let i=0;i<10;i++){const x=106+R()*30,z=5+R()*14;m.box(null,x-.2,0,z-.2,x+.2,.25,z+.2,[.97,.95,1]);}
    /* Rückweg-Bogen */
    arch(m,f.back.x,f.back.z,[.4,.7,1],4);
    /* Thema */
    const th=c.theme;
    const free=(x,z)=>G.tileAt(x,z)==='G'&&!G.inLager(x,z)&&hyp(x-f.wreck.x,z-f.wreck.z)>8;
    if(th==='pond'){for(let i=0;i<90;i++){const x=32+R()*156,z=4+R()*72;if(!free(x,z))continue;const h=2+R()*(WCEIL-2.4);m.box(null,x-.06,0,z-.06,x+.06,h,z+.06,[.3,.55+R()*.2,.22]);}
      for(let i=0;i<60;i++){const x=20+R()*170,z=2+R()*76,s=.8+R()*1;w.box(null,x-s,WCEIL-.12,z-s,x+s,WCEIL-.04,z+s,[.25,.55,.2],.85);if(R()<.3)m.box(null,x-.25,WCEIL-.3,z-.25,x+.25,WCEIL-.12,z+.25,[.95,.6,.75]);}}
    else if(th==='reef'){const P2=[[1,.45,.55],[1,.6,.25],[.7,.4,1],[1,.85,.3],[.3,.8,.9]];
      for(let i=0;i<110;i++){const x=32+R()*156,z=4+R()*72;if(!free(x,z))continue;const c2=P2[Math.floor(R()*P2.length)],h=.5+R()*1.6;
        m.box(null,x-.15,0,z-.15,x+.15,h,z+.15,c2);if(R()<.6){m.box(null,x-.6,h*.5,z-.08,x+.6,h*.5+.2,z+.08,c2);m.box(null,x-.6,h*.5,z-.08,x-.45,h*.5+.7,z+.08,c2);m.box(null,x+.45,h*.5,z-.08,x+.6,h*.5+.6,z+.08,c2);}
        else m.box(null,x-.5,0,z-.5,x+.5,.5,z+.5,c2);}}
    else if(th==='ruins'){for(let i=0;i<50;i++){const x=32+R()*156,z=4+R()*72;if(!free(x,z))continue;const h=.8+R()*3.5,v=.75+.2*R();
        m.box(null,x-.5,-.1,z-.5,x+.5,h,z+.5,[.8*v,.76*v,.68*v],1,G.T_STEIN);m.box(null,x-.65,h,z-.65,x+.65,h+.3,z+.65,[.85*v,.8*v,.72*v],1,G.T_STEIN);}
      for(let i=0;i<30;i++){const x=32+R()*156,z=4+R()*72;if(!free(x,z))continue;m.box(null,x-1.2,0,z-1.2,x+1.2,.12,z+1.2,[.7,.68,.62],1,G.T_STEIN);}
      for(let i=0;i<6;i++){const x=40+R()*140,z=6+R()*68;if(!free(x,z))continue;m.box(null,x-.8,0,z-.8,x+.8,1.4,z+.8,[.66,.64,.6],1,G.T_STEIN);m.box(null,x-.4,.6,z+.8,x-.15,.9,z+.82,[.1,.1,.1]);m.box(null,x+.15,.6,z+.8,x+.4,.9,z+.82,[.1,.1,.1]);}}
    else if(th==='ice'){for(let i=0;i<80;i++){const x=32+R()*156,z=4+R()*72;if(!free(x,z))continue;const h=.8+R()*3,s=.2+R()*.3;w.box(null,x-s,0,z-s,x+s,h,z+s,[.75,.92,1],.75);}
      for(let i=0;i<90;i++){const x=10+R()*180,z=2+R()*76;const h=.6+R()*2.4,s=.1+R()*.25;m.box(null,x-s,WCEIL-h,z-s,x+s,WCEIL,z+s,[.88,.96,1]);}}
    else if(th==='lava'){for(let i=0;i<40;i++){const x=32+R()*156,z=4+R()*72;if(!free(x,z))continue;const h=1+R()*4;m.box(null,x-.6,-.1,z-.6,x+.6,h,z+.6,[.18,.15,.16],1,G.T_STEIN);}}
    else if(th==='deep'){for(let i=0;i<60;i++){const x=32+R()*156,z=4+R()*72;if(!free(x,z))continue;const h=.6+R()*2.5;m.box(null,x-.12,0,z-.12,x+.12,h,z+.12,[.12,.16,.22]);}}
  }

  /* ================= Bewegtes zeichnen ================= */
  const BN=60,BR=new Float32Array(BN*4);for(let i=0;i<BR.length;i++)BR[i]=Math.random();
  const modp=(v,l)=>((v%l)+l)%l;
  const GL=[];for(let i=0;i<8;i++)GL.push([0,0,0]);
  function lit(i,c){const L=MOD.light,o=GL[i];o[0]=Math.min(1.8,c[0]/Math.max(.2,L[0]));o[1]=Math.min(1.8,c[1]/Math.max(.2,L[1]));o[2]=Math.min(1.8,c[2]/Math.max(.2,L[2]));return o;}
  const RIM=24,RC=[],RS=[];for(let i=0;i<RIM;i++){RC.push(Math.cos(i/RIM*6.2832));RS.push(Math.sin(i/RIM*6.2832));}
  function ring(mesh,x,y,z,r,q,h,c,al){const n=Math.max(10,Math.min(RIM,Math.round(r*4)));for(let i=0;i<n;i++){const k=Math.round(i*RIM/n)%RIM,px=x+RC[k]*r,pz=z+RS[k]*r;mesh.box(null,px-q,y,pz-q,px+q,y+h,pz+q,c,al);}}
  function disc(mesh,x,y,z,r,c,al){const n=7,w=2*r/n;for(let i=0;i<n;i++){const dz=-r+w*(i+.5),hw=Math.sqrt(Math.max(0,r*r-dz*dz));mesh.box(null,x-hw,y,z+dz-w/2,x+hw,y+.03,z+dz+w/2,c,al);}}
  function whirl(dyn,dynT,x,z,t,big){const s=big?1:.7;for(let i=0;i<14;i++){const a=t*2.2+i*.45,r=(.3+i*.12)*s,y=.2+i*.12;dynT.box(null,x+Math.cos(a)*r-.08,y-.06,z+Math.sin(a)*r-.08,x+Math.cos(a)*r+.08,y+.06,z+Math.sin(a)*r+.08,[.85,.95,1],.6);}
    ring(dynT,x,.05,z,1.6*s,.12,.06,[.7,.9,1],.5);}
  HOOK.render.push((dyn,dynT,camYaw)=>{
    try{
      const t=G.time,u=uwNow();
      /* Strudel in Welt 9 */
      if(u<=0){if(G.S.world===castleIdx()&&D().sunk){const x=IT_DIVE.x,z=IT_DIVE.z;for(let i=0;i<10;i++){const a=t*2.6+i*.63,r=.4+i*.13;dynT.box(null,x+Math.cos(a)*r-.07,-.32,z+Math.sin(a)*r-.07,x+Math.cos(a)*r+.07,-.24,z+Math.sin(a)*r+.07,[.92,.97,1],.7);}
        for(let i=0;i<3;i++){const y=modp(t*.8+i*.33,1)*.6-.3;dynT.box(null,x-.06+i*.2-.2,y,z-.06,x+.06+i*.2-.2,y+.12,z+.06,[.95,1,1],.6);}}return;}
      const f=feat(),d=D(),n=curN(),under=isUnder();
      /* Blasen um den Spieler */
      if(under){const R2=7,L=14,H=WCEIL+1,fx=Math.sin(camYaw),fz=-Math.cos(camYaw),lx=P.x+fx*4-R2,lz=P.z+fz*4-R2;
        for(let i=0;i<BN;i++){const j=i*4,x=lx+modp(BR[j]*L-lx+Math.sin(t+i)*.3,L),z=lz+modp(BR[j+1]*L-lz,L),y=modp(BR[j+2]*H+t*(.8+BR[j+3]),H)-.5,s=.03+.05*BR[j+3];
          dynT.box(null,x-s,y-s,z-s,x+s,y+s,z+s,[.9,.97,1],.5);}
        if(P.moving&&Math.random()<.3)G.parts.push({x:P.x+rnd(-.3,.3),y:P.y+1.6,z:P.z+rnd(-.3,.3),vx:0,vy:3,vz:0,life:.6,c:[.9,.97,1],s:.05});}
      if(!RT)return;
      /* Tore und Rückweg */
      if(u===1){whirl(dyn,dynT,f.back.x,f.back.z,t,true);
        for(const g of f.gates){const ok=gateUnlocked(g.i+1),c=G.hex(UW[g.i].col);
          if(ok){const k=.45+.15*Math.sin(t*3+g.i);dynT.box(null,g.x-1.8,.1,g.z-.08,g.x+1.8,4.2,g.z+.08,lit(0,c),k);for(let i=0;i<4;i++){const y=modp(t*.9+i*.25,1)*4;dynT.box(null,g.x-1.2+i*.8-.07,y,g.z-.15,g.x-1.2+i*.8+.07,y+.14,g.z+.15,[.9,.97,1],.6);}}
          else{for(let i=0;i<4;i++)dyn.box(null,g.x-1.8,.6+i*.9,g.z-.1,g.x+1.8,.75+i*.9,g.z+.1,[.25,.25,.28]);dyn.box(null,g.x-.3,1.8,g.z-.2,g.x+.3,2.4,g.z+.2,[.6,.5,.3]);}}}
      else{const b=f.back,k=.4+.15*Math.sin(t*3);dynT.box(null,b.x-1.8,.1,b.z-.08,b.x+1.8,4,b.z+.08,lit(0,[.4,.75,1]),k);}
      /* Blasenpflanzen */
      for(const p of RT.plants){const ok=p.cd<=0,sw=Math.sin(t*1.5+p.x)*.15;
        for(let i=0;i<4;i++){const a=i*1.57+.4;dyn.box(null,p.x+Math.cos(a)*.3-.08+sw,0,p.z+Math.sin(a)*.3-.08,p.x+Math.cos(a)*.3+.08+sw,1+i*.15,p.z+Math.sin(a)*.3+.08,[.2,.6,.4]);}
        if(ok){for(let i=0;i<3;i++){const y=1.1+i*.28+.06*Math.sin(t*3+i),s=.2-i*.03;dynT.box(null,p.x-s+sw,y-s,p.z-s,p.x+s+sw,y+s,p.z+s,lit(0,[.75,.95,1]),.55);}}
        else dyn.box(null,p.x-.12,1,p.z-.12,p.x+.12,1.2,p.z+.12,[.3,.5,.4]);}
      for(const p of RT.crystals){const ok=p.cd<=0,c=ok?lit(1,[.5,.95,1]):[.3,.4,.45],h=1.6+.1*Math.sin(t*2);
        const mm=M.mul(M.tr(p.x,.2,p.z),M.ry(t*.6));dyn.box(mm,-.25,0,-.25,.25,h,.25,c);dyn.box(mm,-.4,0,-.12,.4,h*.6,.12,c);dyn.box(mm,-.12,0,-.4,.12,h*.7,.4,c);
        if(ok)dynT.box(null,p.x-.05,h,p.z-.05,p.x+.05,h+6,p.z+.05,[.6,.95,1],.25);}
      /* Muscheln */
      for(const c of RT.clams){const a=c.open?Math.min(1,c.t*3)*.9:.05+.05*Math.sin(t*2+c.x),sh=[.86,.78,.8];
        dyn.box(null,c.x-.6,0,c.z-.45,c.x+.6,.22,c.z+.45,sh);const mm=M.mul(M.tr(c.x,.22,c.z+.42),M.rx(-a));dyn.box(mm,-.6,0,-.87,.6,.18,0,[.9,.82,.86]);
        if(!c.open)dyn.box(null,c.x-.14,.2,c.z-.14,c.x+.14,.36,c.z+.14,[.98,.96,1]);}
      /* Sardinen-Schwärme */
      for(const s of RT.sards){if(s.got)continue;for(let i=0;i<9;i++){const a=t*1.8+i*.7,r=.6+.3*Math.sin(i),y=1.2+.4*Math.sin(t*2+s.x)+Math.sin(a*1.3)*.3,x=s.x+Math.cos(a)*r,z=s.z+Math.sin(a)*r;
        const mm=M.mul(M.tr(x,y,z),M.ry(a+1.57));dyn.box(mm,-.04,-.05,-.16,.04,.05,.16,lit(2,[.8,.9,1]));}}
      /* leuchtende Pflanzen, Lavaschlote */
      for(const g of RT.glows){const k=.7+.3*Math.sin(t*1.5+g.p);dyn.box(null,g.x-.05,0,g.z-.05,g.x+.05,g.h,g.z+.05,[.1,.2,.2]);const c=lit(3,[g.c[0]*k,g.c[1]*k,g.c[2]*k]);dyn.box(null,g.x-.16,g.h,g.z-.16,g.x+.16,g.h+.3,g.z+.16,c);}
      for(const v of RT.vents){dyn.box(null,v.x-.5,0,v.z-.5,v.x+.5,.5,v.z+.5,[.2,.17,.17]);dyn.box(null,v.x-.25,.45,v.z-.25,v.x+.25,.55,v.z+.25,lit(4,[1,.45,.1]));
        const y=modp(t*1.2+v.p,1)*3;dynT.box(null,v.x-.15,.5+y,v.z-.15,v.x+.15,.8+y,v.z+.15,[1,.6,.3],.4);}
      if(n){
        /* Strömungen */
        for(const q of f.currents){const L=q.x1-q.x0,Wd=q.z1-q.z0,k=q.strong?40:16;for(let i=0;i<k;i++){const x=q.x0+modp(i*7.3+t*q.v*q.dx*1.5,L),z=q.z0+modp(i*3.7,Wd),y=.3+modp(i*1.3,2.2);
          if(hyp(x-P.x,z-P.z)>40)continue;dynT.box(null,x-(q.strong?.6:.35),y-.03,z-.03,x+(q.strong?.6:.35),y+.03,z+.03,[.85,.95,1],.4);}}
        if(f.heat&&!has('heat')){const h=f.heat;for(let i=0;i<18;i++){const x=h.x0+modp(i*5.1,h.x1-h.x0),z=h.z0+modp(i*2.9,h.z1-h.z0),y=modp(t*2+i*.37,1)*4;dynT.box(null,x-.12,y,z-.12,x+.12,y+.24,z+.12,[1,.7,.5],.5);}
          dynT.box(null,h.x0,0,h.z0,h.x1,4,h.z1,[1,.4,.2],.08);}
        /* Muscheltür zur Grotte */
        const dr=f.grotto.door,opn=!!d.tone[n-1],cx=(dr.x0+dr.x1)/2;
        if(!opn){dyn.box(null,dr.x0,0,dr.z0,dr.x1,4.4,dr.z1,[.92,.78,.84]);for(let i=0;i<5;i++){const x=dr.x0+.4+i*.8;dyn.box(null,x-.12,0,dr.z1,x+.12,4.2-.4*Math.abs(i-2),dr.z1+.12,[.98,.85,.9]);}
          SHELLS.slice(0,n<=3?4:5).forEach((s,i)=>{const x=cx-1.2+i*.6;dyn.box(null,x-.18,2.2,dr.z1+.12,x+.18,2.56,dr.z1+.2,lit(5,G.hex(s[0])));});}
        else{dyn.box(null,dr.x0-.4,0,dr.z0,dr.x0,4.4,dr.z1,[.92,.78,.84]);dyn.box(null,dr.x1,0,dr.z0,dr.x1+.4,4.4,dr.z1,[.92,.78,.84]);}
        /* Tor zum Boss */
        const g=f.gate,k2=g.kind;
        if(k2&&!gateOpen(n)){const gx=(g.x0+g.x1)/2;
          if(k2==='light'){dyn.box(null,gx-.3,0,g.z0,gx+.3,8,g.z1,[.01,.01,.02]);}
          else if(k2==='key'){dyn.box(null,gx-.5,0,g.z0,gx+.5,7,g.z1,[.88,.8,.9]);for(let i=0;i<6;i++){const z=g.z0+.6+i*1.35;dyn.box(null,gx-.62,0,z-.25,gx-.5,6.6-Math.abs(i-2.5)*.8,z+.25,[.98,.86,.92]);}
            dyn.box(null,gx-.72,3,(g.z0+g.z1)/2-.5,gx-.6,4,(g.z0+g.z1)/2+.5,[.9,.75,.4]);}
          else if(k2==='compass'){for(let i=0;i<5;i++){const z=g.z0+.8+i*1.6;for(let j=0;j<8;j++){const a=t*3+j*.8+i,y=.4+j*.6;dynT.box(null,gx+Math.cos(a)*.7-.1,y-.08,z+Math.sin(a)*.7-.1,gx+Math.cos(a)*.7+.1,y+.08,z+Math.sin(a)*.7+.1,[.4,1,.9],.6);}}}}
        if(k2==='compass'&&has('compass')&&P.x<g.x0&&P.x>g.x0-30){const a=Math.atan2((g.x0+g.x1)/2-P.x,(g.z0+g.z1)/2-P.z),x=P.x+Math.sin(a)*1.8,z=P.z+Math.cos(a)*1.8;
          dyn.box(M.mul(M.tr(x,P.y+.4,z),M.ry(a)),-.08,0,-.3,.08,.06,.3,lit(6,[.4,1,.9]));}
        /* Delfin-Netz */
        if(dol&&dol.net){const x=dol.x,z=dol.z;for(let i=0;i<6;i++){dyn.box(null,x-1.4+i*.56,0,z-1.2,x-1.36+i*.56,2.2,z+1.2,[.6,.55,.4]);dyn.box(null,x-1.4,i*.4,z-1.2,x+1.4,i*.4+.04,z+1.2,[.6,.55,.4]);}}
      }
      /* Delfin */
      if(dol)drawDolphin(dyn,dol.x,dol.y+(riding?P.eyeUp*.2-.1:0),dol.z,riding?Math.PI-P.yaw+Math.PI:dol.yaw,dol.t,1);
      /* Leuchtqualle über dem Spieler */
      if(has('light')&&under){const fx2=Math.sin(P.yaw),fz2=-Math.cos(P.yaw),lx=Math.cos(P.yaw),lz=Math.sin(P.yaw),x=P.x+fx2*1.4-lx*.7,z=P.z+fz2*1.4-lz*.7,y=P.y+2.15+.08*Math.sin(t*2);
        dyn.box(null,x-.18,y,z-.18,x+.18,y+.22,z+.18,lit(7,[1,.6,.9]));for(let i=0;i<4;i++){const a=i*1.57;dyn.box(null,x+Math.cos(a)*.1-.02,y-.3+.05*Math.sin(t*4+i),z+Math.sin(a)*.1-.02,x+Math.cos(a)*.1+.02,y,z+Math.sin(a)*.1+.02,lit(7,[1,.7,.95]));}}
      /* Krabben-Scheren und Aal-Funken */
      for(const z of G.zombies){if(!z.t||!z.t.uw||z.dying>0||z.dead)continue;if(Math.abs(z.x-P.x)>40||Math.abs(z.z-P.z)>40)continue;
        const k=z.t.k,s=(z.grow||1)*(z.t.size||1);
        if(k==='UK'||k==='UB3'){const m=M.mul(M.tr(z.x,z.y,z.z),M.ry(z.yaw)),op=z.open>0,c=k==='UB3'?[.95,.4,.2]:[.92,.42,.22];
          if(!op){dyn.box(m,-.55*s,.55*s,.32*s,.55*s,1.5*s,.42*s,c);dyn.box(m,-.45*s,.7*s,.42*s,.45*s,1.35*s,.46*s,[.98,.6,.35]);}
          for(const sd of[-1,1]){const mm=M.mul(m,M.tr(sd*.5*s,(op?.6:1.1)*s,.25*s));dyn.box(mm,-.14*s,-.12*s,0,.14*s,.12*s,.5*s,c);dyn.box(mm,-.14*s,-.14*s,.35*s,.14*s,0,.6*s,[1,.55,.3]);}}
        if((k==='UA'&&z.charge>0)||(k==='UB5'&&trick&&trick.k==='shock')){for(let i=0;i<6;i++){const a=Math.random()*6.283,r=(.4+Math.random()*.8)*s,y=z.y+Math.random()*2*s;
          dyn.box(null,z.x+Math.cos(a)*r-.05,y-.05,z.z+Math.sin(a)*r-.05,z.x+Math.cos(a)*r+.05,y+.05,z.z+Math.sin(a)*r+.05,lit(6,[1,1,.4]));}}}
      /* Boss-Effekte */
      const blink=Math.sin(t*14)>0;
      for(const q of fxs){const col=q.kind==='lava'?[1,.4,.1]:q.kind==='ice'?[.6,.9,1]:q.kind==='shock'?[1,1,.3]:q.kind==='tent'?[.7,.3,.6]:[1,.3,.2];
        if(q.warn>0){ring(dynT,q.x,.05,q.z,q.r,.12,.1,blink?col:[col[0]*.6,col[1]*.6,col[2]*.6],.85);disc(dynT,q.x,.04,q.z,q.r*(1-q.warn/q.w0),col,.3);
          if(q.kind==='tent'){const k=1-q.warn/q.w0;dyn.box(null,q.x-.25,k*3.4-3.4,q.z-.25,q.x+.25,k*3.4,q.z+.25,[.56,.26,.48]);}}
        else{const k=q.life/.35;if(q.kind==='tent')dyn.box(null,q.x-.3,0,q.z-.3,q.x+.3,3.4*k,q.z+.3,[.56,.26,.48]);else disc(dynT,q.x,.06,q.z,q.r,col,.5*k);}}
      for(const q of rings)ring(dynT,q.x,0,q.z,q.r,.18,.7,[.85,.95,1],.7);
      if(trick&&trick.k==='charge'&&trick.t<trick.warn&&boss){for(let s2=1;s2<20;s2+=1){const x=trick.sx+Math.sin(trick.a)*s2,z=trick.sz+Math.cos(trick.a)*s2;dynT.box(null,x-.6,.04,z-.6,x+.6,.1,z+.6,blink?[1,.3,.2]:[.8,.2,.1],.5);}}
      for(const h of harps){const l=hyp(h.vx,h.vz),mm=M.mul(M.tr(h.x,h.y,h.z),M.mul(M.ry(Math.atan2(h.vx,h.vz)),M.rx(-Math.atan2(h.vy,l))));dyn.box(mm,-.03,-.03,-.6,.03,.03,.6,[.7,.7,.75]);dyn.box(mm,-.07,-.07,.5,.07,.07,.68,[.9,.9,.95]);}
    }catch(e){err(e);}
  });
  /* Himmel: unter Wasser sieht man keine Sonne, keinen Mond und keine Sterne (deckt sie mit Wasserfarbe ab) */
  HOOK.sky.push((mesh,ex,ey,ez)=>{if(uwNow()<=0)return;const r=60,c=MOD.sky;mesh.box(null,ex-r,ey-r,ez-r,ex+r,ey+r,ez+r,[c[0],c[1],c[2]]);});
  /* Tauchausrüstung an der Figur (Außenansicht) */
  HOOK.heroDraw.push((mesh,base,h)=>{
    if(!h||!h.me||uwNow()<=0||!isUnder())return;
    mesh.box(base,-.2,.85,-.36,.2,1.45,-.16,[.95,.78,.2]);mesh.box(base,-.06,1.45,-.3,.06,1.55,-.22,[.3,.3,.32]);
    mesh.box(base,-.24,1.7,.26,.24,1.88,.3,[.55,.85,1]);
    if(armN()>=1&&D().arm[0])mesh.box(base,-.29,2.0,-.29,.29,2.1,.29,[.97,.94,1]);
  });
  /* Mini-Karte */
  HOOK.mini.push((c,w)=>{
    const u=uwNow();if(u<=0)return;const map=G.W.map,k=w(TL),f=feat();
    for(let tz=0;tz<MH;tz++)for(let tx=0;tx<MW;tx++){const t=map[tz][tx];if(t==='S')continue;c.fillStyle=t==='R'?'#2a3a4a':t==='W'?'#e2571c':'#3d7fb0';c.fillRect(tx*k,tz*k,k,k);}
    c.fillStyle='#bfe8ff';for(const p of(RT?RT.plants:[]))c.fillRect(w(p.x)-1,w(p.z)-1,3,3);
    if(u===1){for(const g of f.gates){c.fillStyle=gateUnlocked(g.i+1)?UW[g.i].col:'#555';c.fillRect(w(g.x-2),w(g.z)-2,w(4),4);}c.fillStyle='#fff';c.fillRect(w(f.back.x)-2,w(f.back.z)-2,4,4);}
    else{c.fillStyle='#fff';c.fillRect(w(f.back.x)-2,w(f.back.z)-2,4,4);c.fillStyle='#f4c430';c.fillRect(w(f.wreck.x)-3,w(f.wreck.z)-2,6,4);
      c.fillStyle=gateOpen(curN())?'#5fd6a8':'#ff6a4a';c.fillRect(w(f.gate.x0),w(f.gate.z0),Math.max(2,w(f.gate.x1-f.gate.x0)),w(f.gate.z1-f.gate.z0));}
    for(const s of G.spawners){c.fillStyle=s.dead?'rgba(0,0,0,.25)':'#000';const q=s.big?5:3;c.fillRect(w(s.x)-q,w(s.z)-q,q*2,q*2);}
    c.fillStyle='#d21f1f';for(const z of G.zombies)if(!(z.dying>0))c.fillRect(w(z.x)-1,w(z.z)-1,3,3);
  });

  /* ================= Shop und Inventar ================= */
  const costTxt=cst=>G.fmt(cst[0])+' Münzen, '+cst[1]+' Perlen'+(cst[2]?', '+cst[2]+' Aufrüst-Teil':'');
  const canPay=cst=>G.S.coins>=G.cp(cst[0])&&G.matCount('perle')>=cst[1]&&G.matCount('uwteil')>=(cst[2]||0);
  function payCost(cst){if(G.matCount('perle')<cst[1]){G.toast('Dir fehlen '+(cst[1]-G.matCount('perle'))+' Perlen.');G.SND.no();return false;}
    if(G.matCount('uwteil')<(cst[2]||0)){G.toast('Dir fehlt ein Aufrüst-Teil. Die Unterwasser-Bosse haben welche.');G.SND.no();return false;}
    if(!G.pay(G.cp(cst[0])))return false;G.mat('perle',-cst[1]);if(cst[2])G.mat('uwteil',-cst[2]);return true;}
  function shopHtml(){
    const d=D();if(!d.gear&&!d.sunk)return '';
    let h=G.grp('Tauchen · Perlen: '+G.matCount('perle')+' · Aufrüst-Teile: '+G.matCount('uwteil'));
    if(!d.gear){return h+G.row(false,G.swt('#3f8fe0'),'Tauchausrüstung','Die gibt es nicht zu kaufen. Der Zombie-Drache in Welt 6 hat eine.','');}
    const tl=d.tank|0,fl=d.fin|0;
    const nt=AIR.tankCost[tl+1];h+=G.row(false,G.swt('#f4c430'),'Größerer Lufttank'+(nt?' (Stufe '+(tl+1)+')':''),'Jetzt '+AIR.tank[tl]+' s Luft'+(nt?'. Danach '+AIR.tank[tl+1]+' s. Kostet '+costTxt(nt)+'.':'. Größer geht nicht.'),
      nt?G.price(G.cp(nt[0]))+G.btn('Aufrüsten','uw:tank',G.cp(nt[0]),!canPay(nt)):G.act('Fertig','uw:x',true));
    const nf=AIR.finCost[fl+1];h+=G.row(false,G.swt('#3fa64a'),'Bessere Flossen'+(nf?' (Stufe '+(fl+1)+')':''),'Jetzt '+Math.round(AIR.fin[fl]*100)+' % Schwimmtempo'+(nf?'. Danach '+Math.round(AIR.fin[fl+1]*100)+' %. Kostet '+costTxt(nf)+'.':'. Schneller geht nicht.'),
      nf?G.price(G.cp(nf[0]))+G.btn('Aufrüsten','uw:fin',G.cp(nf[0]),!canPay(nf)):G.act('Fertig','uw:x',true));
    h+=G.grp('Perlen-Rüstung · jedes Teil: '+Math.round(ARM.red*100)+' % weniger Schaden unter Wasser und '+ARM.air+' s mehr Luft');
    ARMOR.forEach((a,i)=>{const own=!!d.arm[i],cst=[a.coins,a.pearls,0];h+=G.row(own,G.swt('#f3eefa'),a.name,own?'Gehört dir':'Kostet '+costTxt(cst),own?G.act('Gehört dir','uw:x',true):G.price(G.cp(a.coins))+G.btn('Kaufen','uw:arm:'+i,G.cp(a.coins),!canPay(cst)));});
    if(armN()>=4)h+=G.row(true,'','Ganze Perlen-Rüstung','Strom von Aal-Zombies trifft dich nur noch halb.','');
    return h;
  }
  function invHtml(){
    const d=D();if(!d.gear&&!d.sunk)return '';
    let h=G.grp('Tauchen');
    h+=G.row(d.gear,G.swt('#3f8fe0'),'Tauchausrüstung',d.gear?'Luft: '+Math.round(airMax())+' s · Schwimmtempo: '+Math.round(AIR.fin[d.fin|0]*100)+' % · Upgrades im Shop unter '+shopWhere:'Noch nicht gefunden. Der Zombie-Drache in Welt 6 hat eine.','');
    for(const k in TOOLS){const o=has(k);h+=G.row(o,G.swt(o?TOOLS[k].col:'#444'),o?TOOLS[k].name:'???',o?TOOLS[k].t:'Ein Unterwasser-Boss hat es.','');}
    h+=G.row(d.dol===2,G.swt('#6fa8c8'),'Delfin',d.dol===2?(G.touch?'Tippe unter Wasser auf „Delfin“ zum Reiten.':'Taste H unter Wasser: reiten.'):d.dol===1?'Er hat Hunger. Fang Sardinen im Korallenriff.':'Im Korallenriff ist ein Delfin gefangen.','');
    h+=G.grp('Unterwasser-Bosse: '+bossesDone()+' von 6');
    BOSSES.forEach((b,i)=>{const w=d.boss[i];h+=G.row(w>0,G.swt(w?UW[i].col:'#444'),w?b.name:'U'+(i+1)+': ???',w?'Besiegt '+w+'× · Trophäe im Lager':'Noch nicht besiegt','');});
    return h;
  }
  /* Kein eigener Reiter: Upgrades hängen am Shop-Reiter „Kleidung“, der Zustand am Inventar-Reiter „Verstärken“ */
  let shopWhere='Kleidung';
  if(!G.tabExt('clothes',shopHtml)){if(G.tabExt('elements',shopHtml))shopWhere='Elemente';else{shopWhere='Tauchen';G.shopTab({id:'tauchen',label:'Tauchen',render:shopHtml});}}
  if(!G.tabExt('forge',invHtml))if(!G.tabExt('iclothes',invHtml))G.invTab({id:'tauchen',label:'Tauchen',render:invHtml});
  HOOK.shopAct.push((k,a)=>{
    if(k!=='uw')return false;const d=D();
    if(a[1]==='tank'){const c=AIR.tankCost[(d.tank|0)+1];if(c&&payCost(c)){d.tank=(d.tank|0)+1;fillAir();G.toast('Dein Lufttank ist größer! Jetzt '+AIR.tank[d.tank]+' s Luft.');}}
    else if(a[1]==='fin'){const c=AIR.finCost[(d.fin|0)+1];if(c&&payCost(c)){d.fin=(d.fin|0)+1;G.toast('Neue Flossen! Du schwimmst schneller.');}}
    else if(a[1]==='arm'){const i=+a[2],A=ARMOR[i];if(A&&!d.arm[i]&&payCost([A.coins,A.pearls,0])){d.arm[i]=1;fillAir(0);G.toast(A.name+' gekauft!');if(armN()>=4)try{G.shared.album&&G.shared.album.give('uw_arm');}catch(e){}}}
    return true;
  });

  /* ================= Album, Erfolge, Aufgaben ================= */
  try{const al=G.shared.album;if(al&&al.def){
    al.def('uw_w0','Versunkenes Berzom','#3f8fe0',false,'Welten');UW.forEach(c=>al.def('uw_w'+c.n,'U'+c.n+': '+c.name,c.col,false,'Welten'));
    BOSSES.forEach((b,i)=>al.def('uw_b'+b.n,b.name,UW[i].col,false,'Besonderes'));
    al.def('uw_sunk','Berzom versinkt','#12406a',false,'Besonderes');al.def('uw_gear','Tauchausrüstung','#f4c430',false,'Besonderes');
    al.def('uw_dol','Delfin-Freund','#6fa8c8',false,'Besonderes');al.def('uw_arm','Perlen-Rüstung','#f3eefa',true);}}catch(e){err(e);}
  if(G.achDef){
    G.achDef('uw_dive','Abgetaucht','Tauche ins versunkene Berzom',()=>!!D().hub,3);
    G.achDef('uw_b1','Tiefsee-Held','Besiege einen Unterwasser-Boss',()=>bossesDone()>=1,3);
    G.achDef('uw_b6','Herr der Tiefe','Besiege alle sechs Unterwasser-Bosse',()=>bossesDone()>=6,5);
    G.achDef('uw_dol','Delfin-Freund','Zähme den Delfin im Korallenriff',()=>D().dol===2,3);
    G.achDef('uw_arm','Perlenritter','Kaufe die ganze Perlen-Rüstung',()=>armN()>=4,3);
  }
  try{const Q=G.QUESTS;if(Q&&Q.push){
    Q.push({t:'Tauche ins versunkene Berzom. Der Strudel ist im Burggraben von Welt 9.',ok:()=>!!D().hub,rw:{xp:500000}});
    Q.push({t:'Besiege alle sechs Unterwasser-Bosse.',ok:()=>bossesDone()>=6,rw:{xp:3000000}});}}catch(e){err(e);}

  /* ================= Schnittstelle ================= */
  function goal(){
    try{const d=D();if(!d.sunk)return null;
      if(!d.gear)return{txt:'Hol dir die Tauchausrüstung vom Zombie-Drachen in Welt 6.'};
      if(G.S.world===castleIdx())return{txt:'Such den Strudel im Burggraben.',x:IT_DIVE.x,z:IT_DIVE.z};
      const n=curN();
      if(bossAlive())return{txt:'Besiege '+BOSSES[boss.uwBoss-1].name+'!',x:boss.x,z:boss.z};
      if(uwNow()===1){const i=d.boss.findIndex(b=>!b);if(i>=0){const lk=i>=1?lockOf(i+1):null;if(lk&&!d.visit[i])return{txt:lk.goal||lk.short,x:lk.x,z:lk.z};
        const g=feat().gates[i];return{txt:'Geh durch das Tor zu U'+(i+1)+'.',x:g.x,z:g.z};}return null;}
      if(n&&!d.boss[n-1]){const g=feat().gate;return{txt:gateOpen(n)?'Ganz im Osten wartet der Boss.':'Der Weg zum Boss ist versperrt.',x:(g.x0+g.x1)/2,z:(g.z0+g.z1)/2};}
      if(!d.hub)return{txt:'Der Strudel ist im Burggraben von Welt 9.'};
    }catch(e){}
    return null;
  }
  G.shared.underwater={
    unlocked:()=>!!D().sunk,
    hubIdx,
    templeDoor:{x:hubB.f.door.x,z:hubB.f.door.z},
    bossesDone,allBosses:()=>bossesDone()>=6,
    air:{get:()=>air,max:airMax,fill:fillAir},
    isUnder,worlds:worlds.slice(),
    AIR,ARMOR,BOSSES,TOOLS,UW,ZK,DOL,data:D,goal,has,
    get boss(){return bossAlive()?boss:null;},get phase(){return bossAlive()?phase:0;},get fx(){return fxs;},get rings(){return rings;},get trick(){return trick;},
    get gateSolid(){return gateSolid;},get toneSolid(){return toneSolid;},
    get riding(){return riding;},get dolphin(){return dol;},get rt(){return RT;},get modal(){return !box.hidden;},get boxKind(){return boxKind;},get tone(){return toneRun;},
    /* Test-Schalter */
    sink(){return sinkScene();},closeBox,giveGear(){return giveGear(true);},
    go(n){if(!n)goHub();else{const d=D();for(let i=0;i<n-1;i++)if(!d.boss[i])d.boss[i]=1;enterU(n,true);}return G.S.world;},
    addLock(fn){if(typeof fn==='function')LOCKS.push(fn);},addAir(fn){if(typeof fn==='function')AIRX.push(fn);},gateUnlocked,lockOf,enter(n){enterU(n);return G.S.world;},
    tool(k,on){D().tools[k]=on!==false;syncSolids();},
    spawnBoss(){if(!curN())return null;armed=false;return appear();},
    killBoss(){if(!bossAlive())return false;G.hurtZombie(boss,boss.hp+1,true);return true;},
    trickNow(k){if(bossAlive()){trick=null;startTrick(boss,k||BOSSES[boss.uwBoss-1].tricks[0]);}},
    tonePress,openTone,mount,dismount,useDolphin
  };
});
