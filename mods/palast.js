/* Palast von Schloss Berzom (Welt 9). Wunsch des Erfinders (6.12.): Schloss viel größer und schöner, mehr Räume,
   gefährliche Räume, Rätsel-Räume und Zombie-Ritter.
   Der Palast steht im Burghof zwischen Thronsaal und den Osttürmen (x 60 bis 162, z 3 bis 37). Zwölf Räume in zwei Reihen:
   unten von West nach Ost Raum 1 bis 6, oben von Ost nach West Raum 7 bis 12, danach ein Gang in den Thronsaal (Ostwand).
     Kampf:  1 Vorhalle, 4 Rittersaal, 9 Wachstube, 12 Ehrenhalle (Tür geht erst auf, wenn alle Gegner besiegt sind)
     Fallen: 2 Stachelgang, 5 Lavasaal, 7 Pendelhalle, 10 Bröckelbrücke (immer erst eine Warnung, nie sofort tot)
     Rätsel: 3 Hebel (Reihenfolge von der Tafel), 6 Kisten auf Platten schieben, 8 Spiegel drehen (Lichtstrahl zum Kristall)
     Schatz: 11 Schatzkammer mit drei Truhen
   Ablauf: Das Palasttor geht nach den vier Türmen auf (Schloss-Abschnitt 3). Das große Saaltor und der Seitengang
   zum Thronsaal gehen erst auf, wenn Raum 12 geschafft ist. Gelöste Rätsel bleiben im Spielstand (G.data('palast').done).
   Alte Spielstände: wer beim ersten Laden schon im Abschnitt 3 oder weiter war, behält den offenen Thronsaal (legacy).
   Gegner: Zombie-Ritter (CR, Schild blockt von vorn, nach 3 Schild-Treffern kaputt: CRX), Schwerer Ritter (CH) und
   Ritterhauptmann Rostbart (CHC) mit Streitkolben, Zombie-Bogenschütze (CA) auf Schießständen.
   Mehrspieler: der Gastgeber rechnet Ritter und Rätsel und schickt den Stand auf Kanal 'pal'. Gäste schicken ihre Handgriffe.
   Alle eigenen Zahlen sind Vorschläge (CFG). Für Tests und andere Mods: G.shared.palast */
MVZ.mod('palast',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const err=e=>console.error('Mod-Fehler',e);
  const C=()=>G.shared.castle;
  if(!C())return;                                    // ohne Schloss kein Palast
  const IDX=C().idx;
  const here=()=>G.S.world===IDX;
  const hyp=Math.hypot,rnd=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>v<a?a:v>b?b:v;

  /* ================= Werte (alles Vorschlag) ================= */
  const CFG={
    wallH:7,outH:8.5,                                         // Höhe der Innen- und Außenmauern
    room:{xpF:.15,coins:5000,pass:3},                         // Belohnung je Raum beim ersten Mal (Rätsel und Kampf doppelt)
    hintT:60,hintWrong:3,                                     // Tipp nach 60 s im Rätselraum oder nach 3 falschen Versuchen
    knight:{hpK:7,hpMin:40000,dmgF:.06,dmgMin:180,xpF:.05,coins:600,speed:2.3,turn:1.8,front:.45,shield:3,push:7},
    heavy:{hpK:16,hpMin:120000,dmgF:.15,xpF:.12,coins:2000,speed:1.7,armor:.5,stuckMul:1.5,wind:1.05,stuck:1.9,cd:2.4,r:2.6,reach:3.4},
    captain:{hpK:36,hpMin:300000,dmgF:.18,xpF:.3,coins:8000,speed:1.9,armor:.5,stuckMul:1.5,wind:.9,stuck:1.7,cd:2.0,r:3,reach:3.8},
    archer:{hpK:2.5,hpMin:15000,dmgF:.05,xpF:.04,coins:400,cd:2.8,aim:.95,speed:15,range:24,y:2.4},
    spike:{dmg:.08,per:3.2,up:1,warn:1,step:.55,cd:1},       // Stacheln: Schaden (Anteil Leben, ohne Rüstung), Takt, oben, Warnzeit, Versatz je Reihe
    lava:{dmg:.08,h:.5,per:6,warn:1.3,down:1.1},              // Lava: Schaden, Steinhöhe, Wackel-Steine: Takt, Warnung, unten
    pend:{dmg:.1,T:2.6,amp:.48,L:6.6,push:11},                // Pendel: Schaden, Schwingdauer, Ausschlag, Länge, Rückstoß
    crumble:{dmg:.06,h:1.2,crack:.75,regrow:5},               // Bröckelbrücke: Schaden beim Sturz, Bodenhöhe, Zeit bis zum Fall, Nachwachsen
    chest:[{coins:60000},{stones:3,coins:30000},{scrolls:['xp','gold','loot'],apple:2,coins:20000}]
  };

  /* ================= Grundriss ================= */
  const XB=[60,77,94,111,128,145,162];
  const ZN=4,ZM0=19.5,ZM1=20.5,ZS=36;                        // Innenkanten: Nordwand bis z 4, Mittelwand z 19,5 bis 20,5, Südwand ab z 36
  const NAMES=['Vorhalle','Stachelgang','Hebelraum','Rittersaal','Lavasaal','Kistenraum','Pendelhalle','Spiegelsaal','Wachstube','Bröckelbrücke','Schatzkammer','Ehrenhalle'];
  const KIND=['fight','trap','puzzle','fight','trap','puzzle','trap','puzzle','fight','trap','treasure','fight'];
  const ROOMS=NAMES.map((name,i)=>{const south=i<6,col=south?i:11-i;
    const r={i,name,kind:KIND[i],x0:XB[col]+.5,x1:XB[col+1]-.5,z0:south?ZM1:ZN,z1:south?ZS:ZM0};r.cx=(r.x0+r.x1)/2;r.cz=(r.z0+r.z1)/2;return r;});
  /* Türen: DOORS[k] führt von Raum k nach Raum k+1 (11: in den Gang zum Thronsaal). ax: in welcher Richtung die Öffnung liegt */
  const DOORS=[];
  for(let k=0;k<5;k++)DOORS.push({x0:XB[k+1]-.5,x1:XB[k+1]+.5,z0:26,z1:30,ax:'z'});
  DOORS.push({x0:151.5,x1:155.5,z0:ZM0,z1:ZM1,ax:'x'});
  for(let k=6;k<11;k++)DOORS.push({x0:XB[11-k]-.5,x1:XB[11-k]+.5,z0:9.5,z1:13.5,ax:'z'});
  DOORS.push({x0:XB[0]-.5,x1:XB[0]+.5,z0:12.5,z1:15.5,ax:'z'});
  for(const d of DOORS){d.cx=(d.x0+d.x1)/2;d.cz=(d.z0+d.z1)/2;}
  const ENT={x0:66.5,x1:70.5,z0:ZS,z1:ZS+1,ax:'x',cx:68.5,cz:ZS+.5};
  const PAL={x0:XB[0]-.5,x1:XB[6]+.5,z0:ZN-1,z1:ZS+1};
  const WALLS=[];
  function seg(x0,z0,x1,z1,h,gaps){const alongX=x1-x0>z1-z0,end=alongX?x1:z1;let a=alongX?x0:z0;
    for(const g of(gaps||[])){if(g[0]>a)WALLS.push(alongX?{x0:a,z0,x1:g[0],z1,h}:{x0,z0:a,x1,z1:g[0],h});a=Math.max(a,g[1]);}
    if(end>a)WALLS.push(alongX?{x0:a,z0,x1:end,z1,h}:{x0,z0:a,x1,z1:end,h});}
  seg(PAL.x0,ZN-1,PAL.x1,ZN,CFG.outH);                                      // Nordwand außen
  seg(PAL.x0,ZS,PAL.x1,ZS+1,CFG.outH,[[ENT.x0,ENT.x1]]);                      // Südwand mit Palasttor
  seg(PAL.x0,ZM0,PAL.x1,ZM1,CFG.wallH,[[151.5,155.5]]);                       // Mittelwand
  for(let i=0;i<7;i++){const x0=XB[i]-.5,x1=XB[i]+.5,h=i===0||i===6?CFG.outH:CFG.wallH;
    seg(x0,ZM1,x1,ZS,h,i>0&&i<6?[[26,30]]:[]);
    seg(x0,ZN,x1,ZM0,h,i>0&&i<6?[[9.5,13.5]]:i===0?[[12.5,15.5]]:[]);}
  const CORR=[{x0:56,z0:11.5,x1:XB[0]-.5,z1:12.5,h:CFG.wallH},{x0:56,z0:15.5,x1:XB[0]-.5,z1:16.5,h:CFG.wallH}];   // Gang zum Thronsaal
  const TOWERS=[[58.5,1.5,4,13],[163.5,1.5,4,13],[58.5,38.5,4,13],[163.5,38.5,4,13],[64,38,3,11],[73,38,3,11]];      // Ecktürme und Tortürme: x, z, Breite, Höhe

  /* Kampf-Räume: wer erscheint (Typ, x, z) */
  const FIGHT={
    0:[['CR',65,25],['CR',72,25]],
    3:[['CR',116,25],['CR',123,25],['CA',114.5,34.5],['CA',124.5,34.5]],
    8:[['CH',118,9],['CR',123,15],['CA',114,5.8]],
    11:[['CHC',67,10.5],['CR',71,15.5],['CR',71,6.5],['CA',63.5,5.8],['CA',63.5,17.8]]};
  const STANDS=[[114.5,34.5],[124.5,34.5],[114,5.8],[63.5,5.8],[63.5,17.8]];    // Schießstände (2 x 2, Höhe archer.y)

  /* Raum 2: Stachelgang (fünf Reihen quer zum Weg) */
  const SPK=[0,1,2,3,4].map(c=>({x0:79+3*c,x1:80.6+3*c,ph:c*CFG.spike.step}));
  /* Raum 3: Hebel (Farben an der Wand), richtige Reihenfolge: rot, blau, grün, gold */
  const LEV=[{x:98,n:'Grün',c:[.25,.75,.3]},{x:101.5,n:'Gold',c:[1,.8,.2]},{x:105,n:'Rot',c:[.9,.2,.18]},{x:108.5,n:'Blau',c:[.25,.45,1]}];
  const ORDER=[2,3,0,1];
  const RIDDLE='Zuerst brennt das Feuer, dann leuchtet der Himmel. Danach wächst das Gras, und ganz am Ende glänzt die Krone.';
  /* Raum 5: Lavasaal */
  const STONES=[[132,28],[135,26.4],[138,28.2],[141,29.2],[132,23.6],[135,22.4],[138.2,23.8],[141,22.8],[132,32.4],[135,33.8],[138,32.2],[141,33.2]];
  const WOBBLE={2:0,6:2,10:4};                                              // Stein-Nummer: Versatz im Takt
  const LAVA={x0:130.5,x1:142.5,z0:ZM1,z1:ZS};
  /* Raum 6: Kisten (Raster 7 x 7, Kästchen 2 x 2) */
  const KX=146.5,KZ=22,KN=7;
  const KPLATE=[[1,1],[5,2]],KPIL=[[3,2],[0,4],[6,5]],KSTART=[[2,3],[4,4]];
  /* Raum 7: Pendelhalle (Gang in L-Form über einem Abgrund) */
  const PITS=[{x0:145.5,z0:13.5,x1:151.5,z1:ZM0},{x0:155.5,z0:ZN,x1:161.5,z1:ZM0},{x0:145.5,z0:ZN,x1:155.5,z1:9.5}];
  const PEND=[{ax:'x',c:153.5,p:17,ph:0},{ax:'x',c:153.5,p:14.6,ph:Math.PI},{ax:'z',c:11.5,p:150,ph:Math.PI/2},{ax:'z',c:11.5,p:147.2,ph:Math.PI*1.5}];
  /* Raum 8: Spiegel (Raster 8 x 7), Licht fällt bei Spalte 6 von Norden herein, Kristall an der Westtür (Zeile 3) */
  const MX=128.5,MZ=4.5;
  const MIRS=[{c:6,r:1,sol:0},{c:2,r:1,sol:0},{c:2,r:3,sol:0},{c:5,r:3,sol:-1},{c:4,r:5,sol:-1}];
  const MSTART=[1,1,1,0,1];                                                // 0 ist '/', 1 ist '\'
  /* Raum 10: Bröckelbrücke (6 x 7 Platten) */
  const BX=96.5,BZ=4.5,BC=6,BR=7;
  const BHOLE=[[3,3],[3,2],[1,1],[4,5],[2,5],[0,6],[5,0]],BFIX=[[4,4],[1,3],[2,0],[5,6]];
  /* Raum 11: Schatzkammer */
  const CHESTS=[[81.5,5.6],[85.5,5.4],[89.5,5.6]];
  /* Brunnen im Burghof */
  const WELL={x:21,z:40.5};

  /* ================= Daten ================= */
  const mkDef=()=>({done:[0,0,0,0,0,0,0,0,0,0,0,0],chest:[0,0,0],legacy:false,tips:{},knights:0,solved:0});
  const cstage=()=>{try{return C().stage|0;}catch(e){return 0;}};
  function data(){
    const S=G.S;let d=S.mods&&S.mods.palast;
    if(!d||typeof d!=='object'){const st=cstage();d=G.data('palast',mkDef());if(st>=3)d.legacy=true;}   // alter Spielstand: Thronsaal bleibt offen
    if(!Array.isArray(d.done)||d.done.length!==12)d.done=mkDef().done;
    if(!Array.isArray(d.chest)||d.chest.length!==3)d.chest=[0,0,0];
    if(!d.tips||typeof d.tips!=='object')d.tips={};
    return d;
  }
  const mul=()=>{try{return C().data().wins>0?.5:1;}catch(e){return 1;}};
  const isGuest=()=>!!(G.NET&&G.NET.guest);
  function entOpen(){try{return cstage()>=3||C().won||!!(R&&R.netOpen);}catch(e){return false;}}
  /* Mehrspieler (13.12.): Als Gast gilt der Stand des Gastgebers (R.netDone aus dem Stand 'st'), damit Türen bei allen gleich offen sind */
  const doneNow=()=>R&&R.netDone&&isGuest()?R.netDone:data().done;
  function throneOpen(){const d=data();return cstage()>=4||!!(R&&R.netDone&&isGuest()?R.netLegacy:d.legacy)||!!doneNow()[11];}
  function doorOpen(k){const r=ROOMS[k];if(r.kind==='fight'||r.kind==='puzzle')return !!doneNow()[k];return true;}
  const allDone=()=>data().done.every(Boolean);

  /* ================= Laufzeit ================= */
  let R=null;
  const PZ={lev:[],wrong:0,cr:KSTART.map(c=>c.slice()),crA:[[0,0],[0,0]],mi:MSTART.slice(),hint:{},ev:'',evN:0,levT:0};
  const arrows=[],zones=[];
  function puzzleInit(){
    const d=data();PZ.lev=d.done[2]?ORDER.slice():[];PZ.wrong=0;PZ.levT=0;
    PZ.cr=d.done[5]?KPLATE.map(c=>c.slice()):KSTART.map(c=>c.slice());PZ.crA=PZ.cr.map(c=>c.slice());
    PZ.mi=d.done[7]?MIRS.map((m,i)=>m.sol>=0?m.sol:MSTART[i]):MSTART.slice();PZ.hint={};
  }
  function clearRun(){
    R={room:-1,spawned:{},netOpen:false,doorA:DOORS.map((d,k)=>doorOpen(k)?1:0),entA:entOpen()?1:0,pzT:{},spikeCd:0,safe:null,ledge:null,tiles:[],
      lastSync:0,seq:0,gotN:-1,warnTxt:'',lavaCd:0,pendCd:0,fallCd:0,trapCd:0};
    for(let i=0;i<BC*BR;i++)R.tiles.push({st:0,t:0});
    arrows.length=0;zones.length=0;puzzleInit();warn('');
  }

  /* ================= Anzeige ================= */
  G.css('#psWarn{position:absolute;left:50%;top:58%;transform:translateX(-50%);padding:5px 14px;font:700 17px var(--f-body);white-space:nowrap;color:#fff;text-shadow:0 1px 0 #000;background:rgba(160,24,18,.9);border:2px solid #000;animation:psBlink .5s steps(2,jump-none) infinite;pointer-events:none}'+
    '#psWarn.g{background:rgba(60,110,30,.92)}#psWarn.o{background:rgba(190,100,10,.92)}#psWarn.b{background:rgba(40,80,150,.92);animation:none}'+
    '@keyframes psBlink{from{opacity:1}to{opacity:.62}}'+
    'body.touch #psWarn{top:auto;bottom:132px;font-size:13px;padding:3px 10px}'+
    '#psBox{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:12px}#psBox[hidden]{display:none}'+
    '#psBox .bx{max-width:min(540px,94vw);max-height:92vh;overflow:auto;background:#efe3c8;color:#33240f;border:4px solid #7d6a4a;box-shadow:0 0 0 3px #2b2214,0 10px 30px rgba(0,0,0,.5);padding:16px 24px;font-size:18px;line-height:1.45}'+
    '#psBox h3{margin:0 0 10px;font:700 17px/1.2 var(--f-display);color:#5a3a12;text-align:center}#psBox p{margin:0 0 10px}'+
    '#psBox .rw{font-size:15px;background:rgba(176,138,58,.2);border:2px solid rgba(176,138,58,.6);padding:6px 10px;margin:0 0 12px}'+
    '#psBox .sw{display:flex;gap:8px;justify-content:center;margin:0 0 12px}#psBox .sw i{width:34px;height:34px;border:3px solid #2b2214}'+
    '#psBox .bt{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}'+
    '#psBox button{min-width:150px;min-height:46px;font:700 15px var(--f-display);background:#5a3a12;color:#fff;border:3px solid #2b2214;cursor:pointer;padding:4px 12px}'+
    'body.touch #psBox .bx{font-size:14px;padding:8px 14px;line-height:1.35}body.touch #psBox h3{font-size:13px;margin-bottom:5px}body.touch #psBox p{margin-bottom:5px}'+
    'body.touch #psBox .sw i{width:24px;height:24px}body.touch #psBox button{min-height:40px;min-width:120px;font-size:13px}');
  const warnEl=G.hud('<div id="psWarn" hidden></div>');
  let warnKey='';
  function warn(txt,cls){const k=txt?txt+'|'+(cls||''):'';if(k===warnKey)return;warnKey=k;warnEl.hidden=!txt;if(txt){warnEl.textContent=txt;warnEl.className=cls||'';}}
  let box=null,boxOpen=false,boxFromPlay=false;
  function openBox(title,html,btn){
    if(!box){box=document.createElement('div');box.id='psBox';box.hidden=true;box.innerHTML='<div class="bx"><h3></h3><div class="tx"></div><div class="bt"><button type="button"></button></div></div>';
      document.body.appendChild(box);const stop=e=>e.stopPropagation();
      for(const ev of['mousedown','mouseup','click','touchstart','touchend','touchmove','pointerdown','pointerup','contextmenu'])box.addEventListener(ev,stop);
      box.querySelector('button').addEventListener('click',e=>{e.preventDefault();closeBox();});}
    box.querySelector('h3').textContent=title;box.querySelector('.tx').innerHTML=html;box.querySelector('button').textContent=btn||'Alles klar';
    if(!boxOpen){boxFromPlay=G.state==='play';if(boxFromPlay)G.setState('modal');}
    box.hidden=false;boxOpen=true;try{box.querySelector('button').focus({preventScroll:true});}catch(e){}
  }
  function closeBox(){if(!box||!boxOpen)return;box.hidden=true;boxOpen=false;if(boxFromPlay&&G.state==='modal')G.setState('play');boxFromPlay=false;}
  window.addEventListener('keydown',e=>{if(!boxOpen)return;if(e.code==='Escape'||e.code==='Enter'||e.code==='Space'||e.code==='KeyE'){closeBox();e.preventDefault();e.stopImmediatePropagation();}},true);

  /* ================= Zombie-Typen ================= */
  const K=[.04,.04,.05],GOLD=[1,.8,.2],STEEL=[.66,.68,.74],STEEL2=[.5,.52,.58],DARK=[.2,.2,.24],RED=[.72,.12,.14],WOOD=[.45,.3,.17];
  const fx=fn=>(mesh,b,s,al)=>{const bx=(x0,y0,z0,x1,y1,z1,c)=>mesh.box(b,x0*s,y0*s,z0*s,x1*s,y1*s,z1*s,c,al);
    const sym=(x0,y0,z0,x1,y1,z1,c)=>{bx(x0,y0,z0,x1,y1,z1,c);bx(-x1,y0,z0,-x0,y1,z1,c);};try{fn(bx,sym);}catch(e){}};
  const helm=(bx,sym,c,eye,plume)=>{
    bx(-.3,1.46,-.3,.3,2.1,.3,c);bx(-.22,1.69,.3,.22,1.77,.31,K);sym(.07,1.7,.305,.15,1.76,.318,eye);   // Helm mit Sehschlitz und glühenden Augen
    bx(-.03,1.46,.3,.03,1.69,.32,c);if(plume)bx(-.05,2.1,-.26,.05,2.46,.16,plume);};
  const armor=(bx,sym,c,c2)=>{bx(-.28,.82,-.2,.28,1.46,.2,c);bx(-.06,1.0,.2,.06,1.3,.21,c2);sym(.24,1.28,-.17,.48,1.5,.17,c);bx(-.3,.74,-.21,.3,.84,.21,DARK);};
  const knightFace=shield=>fx((bx,sym)=>{
    helm(bx,sym,STEEL,[1,.35,.2],RED);armor(bx,sym,STEEL2,RED);
    bx(.26,1.24,.62,.34,1.34,1.7,[.85,.88,.95]);bx(.18,1.2,.56,.42,1.38,.64,GOLD);                     // Schwert
    if(shield){const BL=[.16,.3,.72];bx(-.62,.7,.5,-.04,1.42,.6,BL);bx(-.66,.66,.48,0,.72,.62,STEEL);bx(-.66,1.4,.48,0,1.46,.62,STEEL);
      bx(-.66,.72,.48,-.6,1.4,.62,STEEL);bx(-.06,.72,.48,0,1.4,.62,STEEL);bx(-.37,.76,.6,-.29,1.36,.63,GOLD);bx(-.56,1.06,.6,-.1,1.14,.63,GOLD);}   // Schild mit Goldwappen
    else{sym(.29,1.4,.2,.33,1.44,.31,[.3,.3,.32]);}});
  G.ZT.CR={k:'CR',name:'Zombie-Ritter',hp:40000,dmg:180,roll:3,coins:600,xp:3000,speed:CFG.knight.speed,size:1.1};
  G.ZCOLS.CR={leg:[.42,.44,.5],arm:[.52,.54,.6],body:[.58,.6,.66],head:[.4,.64,.3]};G.ZFACES.CR=knightFace(true);
  G.ZT.CRX=Object.assign({},G.ZT.CR,{k:'CRX',name:'Zombie-Ritter ohne Schild'});G.ZCOLS.CRX=G.ZCOLS.CR;G.ZFACES.CRX=knightFace(false);
  const heavyFace=(c,trim,eye)=>fx((bx,sym)=>{
    bx(-.32,1.44,-.32,.32,2.08,.32,c);for(const y of[1.62,1.72,1.82])bx(-.24,y,.32,.24,y+.04,.34,K);sym(.08,1.86,.33,.16,1.92,.345,eye);   // Topfhelm mit Gitter
    sym(.28,1.96,-.06,.36,2.24,.06,trim);armor(bx,sym,c,trim);sym(.26,1.3,-.2,.56,1.56,.2,c);bx(-.3,.2,-.24,.3,.75,.24,c);});
  G.ZT.CH={k:'CH',name:'Schwerer Ritter',hp:120000,dmg:300,roll:3,coins:2000,xp:8000,speed:CFG.heavy.speed,size:1.35};
  G.ZCOLS.CH={leg:[.3,.3,.34],arm:[.38,.38,.42],body:[.34,.34,.38],head:[.38,.6,.28]};G.ZFACES.CH=heavyFace([.42,.43,.48],[.3,.3,.34],[1,.45,.15]);
  G.ZT.CHC={k:'CHC',name:'Ritterhauptmann Rostbart',hp:300000,dmg:400,roll:3,coins:8000,xp:20000,speed:CFG.captain.speed,size:1.6};
  G.ZCOLS.CHC={leg:[.28,.26,.3],arm:[.55,.38,.22],body:[.55,.4,.2],head:[.4,.62,.3]};G.ZFACES.CHC=heavyFace([.62,.4,.24],GOLD,[1,.2,.1]);
  G.ZT.CA={k:'CA',name:'Zombie-Bogenschütze',hp:15000,dmg:150,roll:2,coins:400,xp:2000,speed:.01};
  G.ZCOLS.CA={leg:[.3,.24,.16],arm:[.4,.64,.3],body:[.28,.38,.22],head:[.42,.66,.32]};
  G.ZFACES.CA=fx((bx,sym)=>{
    bx(-.3,1.86,-.32,.3,2.1,.3,[.2,.32,.16]);bx(-.3,1.4,-.32,-.24,2.0,.2,[.2,.32,.16]);bx(.24,1.4,-.32,.3,2.0,.2,[.2,.32,.16]);bx(-.3,1.4,-.34,.3,2.0,-.26,[.2,.32,.16]);   // Kapuze
    sym(.07,1.72,.26,.16,1.8,.275,[1,.85,.3]);bx(-.12,1.56,.26,.12,1.6,.275,K);
    bx(-.2,.9,-.32,-.04,1.7,-.2,[.45,.28,.14]);for(const q of[-.17,-.12,-.07])bx(q,1.7,-.3,q+.03,1.86,-.24,[.9,.9,.85]);      // Köcher
    bx(-.5,.7,.66,-.44,2.0,.72,WOOD);bx(-.5,.66,.6,-.44,.72,.68,WOOD);bx(-.5,1.98,.6,-.44,2.04,.68,WOOD);bx(-.48,.72,.6,-.47,1.98,.61,[.9,.88,.8]);});   // Bogen

  function tune(){
    try{const dmg=G.damage()/(P.buff>0?2.5:1),mh=G.maxHp(),xn=G.xpNeed(),m=mul();
      const set=(k,c,dmgF)=>{const T=G.ZT[k];T.hp=Math.max(c.hpMin,Math.round(c.hpK*dmg));T.dmg=Math.max(c.dmgMin||100,Math.round((dmgF||c.dmgF)*mh));T.xp=Math.max(100,Math.round(c.xpF*xn*m));T.coins=Math.round(c.coins*m);};
      set('CR',CFG.knight);set('CRX',CFG.knight);set('CH',CFG.heavy,.07);set('CHC',CFG.captain,.08);set('CA',CFG.archer);
    }catch(e){err(e);}
  }

  /* ================= Schaden am Spieler ================= */
  const canHurt=()=>G.state==='play'&&P.inv<=0&&P.protect<=0&&!G.inLager(P.x,P.z);
  function hitP(frac,sx,sz,push,raw,src){
    if(!canHurt())return false;
    const d=raw?frac*G.maxHp():frac*G.maxHp()*MOD.zDmg;
    const r=G.damagePlayer(d,!!raw,Object.assign({x:sx,z:sz,castle:true},src||{}));
    if(r!==0&&push){const dx=P.x-sx,dz=P.z-sz,l=hyp(dx,dz)||1;P.kx+=dx/l*push;P.kz+=dz/l*push;}
    return r!==0;
  }
  function kick(v){try{const f=G.shared.feel;if(f&&f.kick)f.kick(v);}catch(e){}}
  const clank=()=>{G.beep(1200,.08,'square',.05,-300);G.beep(700,.12,'triangle',.04,-200);};

  /* ================= Mehrspieler ================= */
  const CH='pal';
  G.mpChans=G.mpChans||{};
  G.mpChans[CH]=(d,from)=>{try{got(d,from);}catch(e){err(e);}};
  const mp=()=>G.shared.mp;
  const role=()=>{const m=mp();return m&&m.role;};
  function send(d){try{const m=mp();if(m&&m.send&&m.role)m.send(CH,d);}catch(e){err(e);}}
  function snapshot(){return{a:'st',n:++R.seq,done:data().done.slice(),lg:throneOpen()?1:0,lev:PZ.lev.slice(),wr:PZ.wrong,cr:PZ.cr.map(c=>c.slice()),mi:PZ.mi.slice(),open:entOpen(),ev:PZ.ev,evN:PZ.evN};}
  function sync(){if(R&&role()==='host'&&here()){R.lastSync=0;send(snapshot());}}
  function got(d,from){
    if(!d||!R||!here())return;
    if(d.a==='act'&&role()==='host'){doAct(d.k,d.i|0,d.dir);return;}
    if(d.a==='hello'&&role()==='host'){sync();return;}
    if(d.a==='sh'&&role()==='host'){const z=G.zombies.find(q=>q.nid===d.id&&q.pk&&!q.dead);if(z&&z.t.k==='CR')shieldHit(z,null);return;}
    if(d.a==='st'&&role()!=='host'){
      const dd=data();R.netOpen=!!d.open;R.gotSnap=true;
      if(Array.isArray(d.done)&&d.done.length===12){R.netDone=d.done.map(v=>v?1:0);R.netLegacy=!!d.lg;}
      if(Array.isArray(d.done))d.done.forEach((v,i)=>{if(v&&!dd.done[i])roomDone(i,{net:true});});
      if(Array.isArray(d.lev))PZ.lev=d.lev.slice(0,4).map(v=>v|0);PZ.wrong=d.wr|0;
      if(Array.isArray(d.cr)&&d.cr.length===2)PZ.cr=d.cr.map(c=>[c[0]|0,c[1]|0]);
      if(Array.isArray(d.mi)&&d.mi.length===MIRS.length)PZ.mi=d.mi.map(v=>v?1:0);
      if(d.evN!==R.gotN){R.gotN=d.evN;if(d.ev)feedback(d.ev);}
      applyDoors();return;}
    if(d.a==='fx'){fxGot(d);return;}
    if(d.a==='shb'&&role()!=='host'){const m=mp(),z=m&&m.byNid&&m.byNid.get(d.id);if(z){z.t=G.ZT.CRX;G.puff(z.x,z.y+1,z.z,[.6,.6,.65],10);}return;}
  }
  function fxGot(d){
    if(d.k==='arw')arrows.push({x:+d.x,y:+d.y,z:+d.z,vx:+d.vx,vy:+d.vy,vz:+d.vz,life:2.2,dm:CFG.archer.dmgF});
    else if(d.k==='slam')zones.push({x:+d.x,z:+d.z,r:+d.r,warn:+d.w,tt:+d.w,dmg:+d.dm,act:.25,hit:false});
  }

  /* ================= Räume schaffen ================= */
  function reward(i){
    const r=ROOMS[i],k=r.kind==='fight'||r.kind==='puzzle'?2:1,m=mul(),xp=Math.round(CFG.room.xpF*k*G.xpNeed()*m),c=Math.round(CFG.room.coins*k*m);
    G.gainXp(xp);G.addCoins(c);
    try{const ps=G.shared.pass;if(ps&&ps.addPoints)ps.addPoints(CFG.room.pass);}catch(e){err(e);}
    return'+'+G.fmt(xp)+' XP und +'+G.fmt(c)+' Münzen';
  }
  function roomDone(i,o){
    o=o||{};const d=data();if(d.done[i])return false;
    d.done[i]=1;if(ROOMS[i].kind==='puzzle')d.solved=(d.solved|0)+1;
    const r=ROOMS[i];
    if(!o.silent){
      const rw=reward(i);
      if(r.kind==='puzzle'){G.banner('Rätsel gelöst!');G.toast(r.name+' geschafft! Die Tür geht auf. '+rw);}
      else if(r.kind==='fight'){G.banner(i===11?'Der Weg zum Thronsaal ist frei!':r.name+' erobert!');G.toast((i===11?'Durch den Gang kommst du in den Thronsaal. Das große Saaltor ist jetzt auch offen. ':'Die Tür geht auf. ')+rw);}
      else if(r.kind==='trap')G.toast(r.name+' geschafft! '+rw);
      else G.toast('Du hast die Schatzkammer gefunden! '+rw);
      fanfare(r.kind==='fight'||r.kind==='puzzle');
      if(allDone())setTimeout(()=>{try{G.banner('Alle zwölf Palast-Räume geschafft!');}catch(e){}},2600);
    }
    G.save();applyDoors();
    if(role()==='host')sync();
    return true;
  }
  function fanfare(big){const n=big?[523,659,784,1047]:[659,880];n.forEach((f,i)=>setTimeout(()=>G.beep(f,i===n.length-1?.5:.14,'square',.05),i*120));}
  function solveAll(silent){const d=data();for(let i=0;i<12;i++)d.done[i]=1;d.chest=d.chest.map(v=>silent?v:1);puzzleInit();if(R)applyDoors();G.save();}
  function replay(){const d=data();for(const i of[0,3,8,11])d.done[i]=0;d.legacy=false;if(R){R.spawned={};puzzleInit();}G.save();}

  /* Türen: Hindernisse an- und abschalten (G.refresh nur, wenn sich etwas ändert) */
  let doorSolids=[],entSolid=null,crSolids=[];
  function applyDoors(){
    if(!here())return;
    let ch=false;
    DOORS.forEach((d,k)=>{const s=doorSolids[k],open=doorOpen(k);if(s&&s.dead!==open){s.dead=open;ch=true;}});
    if(entSolid&&entSolid.dead!==entOpen()){entSolid.dead=entOpen();ch=true;}
    try{if(C().applyDoor&&C().applyDoor())ch=true;}catch(e){err(e);}
    if(ch)G.refresh();
  }

  /* ================= Hindernisse ================= */
  HOOK.solids.push((add0,w)=>{
    doorSolids=[];entSolid=null;crSolids=[];
    if(w!==IDX)return;
    const add=(x0,z0,x1,z1,top,o)=>{const s=add0(x0,z0,x1,z1,top,o);if(s)s.pal=1;return s;};
    clearArea();
    const op={opaque:true},T=9;
    for(const s of WALLS)add(s.x0,s.z0,s.x1,s.z1,T,op);
    for(const s of CORR)add(s.x0,s.z0,s.x1,s.z1,T,op);
    for(const t of TOWERS)add(t[0]-t[2]/2,t[1]-t[2]/2,t[0]+t[2]/2,t[1]+t[2]/2,T,op);
    entSolid=add(ENT.x0,ENT.z0,ENT.x1,ENT.z1,T,op);entSolid.dead=entOpen();
    DOORS.forEach((d,k)=>{const s=add(d.x0,d.z0,d.x1,d.z1,T,op);s.dead=doorOpen(k);doorSolids.push(s);});
    for(const s of STANDS)add(s[0]-1,s[1]-1,s[0]+1,s[1]+1,CFG.archer.y);
    for(const p of[[64,24],[73,24],[64,32],[73,32]])add(p[0]-.6,p[1]-.6,p[0]+.6,p[1]+.6,T,op);   // Säulen in der Vorhalle
    for(const p of KPIL)add(KX+2*p[0]+.05,KZ+2*p[1]+.05,KX+2*p[0]+1.95,KZ+2*p[1]+1.95,3);
    for(let i=0;i<2;i++){const c=PZ.cr[i];crSolids.push(add(KX+2*c[0]+.15,KZ+2*c[1]+.15,KX+2*c[0]+1.85,KZ+2*c[1]+1.85,1.6));}
    for(const p of PITS)add(p.x0,p.z0,p.x1,p.z1,3);
    for(const m of MIRS){const x=MX+2*m.c+1,z=MZ+2*m.r+1;add(x-.35,z-.35,x+.35,z+.35,1.4);}
    for(const c of CHESTS)add(c[0]-.75,c[1]-.5,c[0]+.75,c[1]+.5,1.1);
    add(101.9,30.6,103.1,31.4,1.6);                                                         // Tafel im Hebelraum
    add(WELL.x-1.6,WELL.z-1.6,WELL.x+1.6,WELL.z+1.6,1.1);                                     // Brunnen
    for(const p of[[113,14],[113,18],[86,17.5]])add(p[0]-.8,p[1]-.5,p[0]+.8,p[1]+.5,1.1);  // Tische
  });

  /* Zombie-Häuser (mods/shield.js) werden vor dem Palast verteilt: die im Palast und in den Gängen daneben wieder entfernen */
  const CLEAR={x0:54,z0:0,x1:170,z1:45},CLEAR2={x0:27,z0:1,x1:57,z1:23};   // Palast mit Gängen daneben, Thronsaal
  function clearArea(){
    try{const sh=G.shared.shield,hs=sh&&sh.houses;if(!Array.isArray(hs))return;
      for(let i=hs.length-1;i>=0;i--){const h=hs[i];if([CLEAR,CLEAR2].some(c=>h.x1>c.x0&&h.x0<c.x1&&h.z1>c.z0&&h.z0<c.z1)){if(h.solid){h.solid.dead=true;h.solid.opaque=false;}hs.splice(i,1);}}
    }catch(e){err(e);}
  }
  /* ================= Dinge zum Benutzen ================= */
  const IT=[];
  function item(id,x,z,r,txt,use){const it={id:'pal-'+id,x,z,r,r0:r,txt:'Rechtsklick: '+txt,tt:'Antippen: '+txt,use};IT.push(it);return it;}
  const IT_LEV=LEV.map((l,i)=>item('hebel'+i,l.x,21.8,2.1,'Hebel ziehen ('+l.n+')',()=>act('lev',i)));
  const IT_TAFEL=item('tafel',102.5,31,2.6,'Tafel lesen',()=>openRiddle());
  const IT_CR=[0,1].map(i=>item('kiste'+i,0,0,2.3,'Kiste schieben',()=>pushTap(i)));
  const IT_KRESET=item('kreset',146.4,33.5,2,'Kisten zurückstellen',()=>act('kreset',0));
  const IT_MI=MIRS.map((m,i)=>item('spiegel'+i,MX+2*m.c+1,MZ+2*m.r+1,1.9,'Spiegel drehen',()=>act('mir',i)));
  const IT_CHEST=CHESTS.map((c,i)=>item('truhe'+i,c[0],c[1]+1.2,2.2,'Truhe öffnen',()=>openChest(i)));
  const IT_GATE=item('tor',68.5,38.6,3.2,'Palasttor ansehen',()=>{G.toast(cstage()<3?'Das Palasttor ist zu. Besiege erst die vier Turmwachen!':'Das Tor ist offen.');G.beep(200,.12,'square',.04);});
  HOOK.interact.push(w=>w===IDX?IT:[]);
  function itemsTick(){
    const d={done:doneNow(),chest:data().chest},g=isGuest();
    IT_LEV.forEach((it,i)=>{it.r=d.done[2]||PZ.lev.includes(i)?-1:it.r0;});
    IT_TAFEL.r=IT_TAFEL.r0;
    IT_CR.forEach((it,i)=>{const a=PZ.crA[i];it.x=KX+2*a[0]+1;it.z=KZ+2*a[1]+1;it.r=d.done[5]?-1:it.r0;});
    IT_KRESET.r=d.done[5]?-1:IT_KRESET.r0;
    IT_MI.forEach(it=>{it.r=d.done[7]?-1:it.r0;});
    IT_CHEST.forEach((it,i)=>{it.r=d.chest[i]?-1:it.r0;});
    IT_GATE.r=entOpen()?-1:IT_GATE.r0;
    void g;
  }
  /* Handgriff: Gast schickt ihn zum Gastgeber, sonst gleich ausführen */
  function act(k,i,dir){
    if(isGuest()&&role()==='guest'){send({a:'act',k,i,dir});G.beep(500,.06,'square',.03);return;}
    doAct(k,i,dir);
  }
  function ev(name){PZ.ev=name;PZ.evN++;}
  function feedback(name){
    if(name==='wrong'){G.toast('Falsche Reihenfolge! Die Hebel springen zurück. Lies die Tafel noch einmal.');G.beep(160,.3,'sawtooth',.06,-60);}
    else if(name==='stuck'){G.toast('Die Kiste klemmt. Dahinter ist kein Platz.');G.beep(140,.12,'square',.04);}
    else if(name==='lev'){G.beep(330,.1,'square',.05);G.noise(.12,.12,900);}
    else if(name==='push'){G.noise(.25,.14,300);}
    else if(name==='mir'){G.beep(880,.08,'triangle',.04,200);}
  }
  function doAct(k,i,dir){
    const d=data();
    if(k==='lev'){
      if(d.done[2]||i<0||i>3||PZ.levT>0)return;
      if(PZ.lev.includes(i)){G.toast('Der Hebel ist schon unten.');return;}
      PZ.lev.push(i);const n=PZ.lev.length-1;ev('lev');feedback('lev');
      if(PZ.lev[n]!==ORDER[n]){PZ.wrong++;PZ.levT=.8;ev('wrong');feedback('wrong');if(PZ.wrong>=CFG.hintWrong)hint(2);}
      else if(PZ.lev.length===4)roomDone(2);
    }
    else if(k==='push'){
      if(d.done[5]||i<0||i>1||!Array.isArray(dir))return;
      const c=PZ.cr[i],to=[c[0]+(dir[0]|0),c[1]+(dir[1]|0)];
      if(Math.abs(dir[0]|0)+Math.abs(dir[1]|0)!==1)return;
      if(!crateFree(to[0],to[1],i)){ev('stuck');feedback('stuck');}
      else{PZ.cr[i]=to;moveCrateSolid(i);ev('push');feedback('push');
        if(PZ.cr.every(c=>KPLATE.some(p=>p[0]===c[0]&&p[1]===c[1])))roomDone(5);else if(PZ.hint[5])G.toast(hintText(5));}
    }
    else if(k==='kreset'){if(d.done[5])return;PZ.cr=KSTART.map(c=>c.slice());for(let j=0;j<2;j++)moveCrateSolid(j);ev('push');feedback('push');G.toast('Die Kisten stehen wieder am Anfang.');}
    else if(k==='mir'){
      if(d.done[7]||i<0||i>=MIRS.length)return;
      PZ.mi[i]^=1;ev('mir');feedback('mir');
      if(beam().hit)roomDone(7);
    }
    sync();
  }
  function openRiddle(){
    const sw=LEV.map(l=>'<i style="background:rgb('+l.c.map(v=>Math.round(v*255)).join(',')+')"></i>').join('');
    openBox('Die alte Tafel','<p>„'+RIDDLE+'“</p><div class="sw">'+sw+'</div><p>Zieh die vier Hebel in dieser Reihenfolge.</p>'+
      (PZ.hint[2]?'<div class="rw">Tipp: Feuer ist rot, der Himmel ist blau, Gras ist grün und die Krone ist gold.</div>':''));
  }
  function openChest(i){
    const d=data();if(d.chest[i])return;
    d.chest[i]=1;const c=CFG.chest[i],m=mul(),parts=[],ch=CHESTS[i];
    if(c.coins){const n=Math.round(c.coins*m);G.dropCoins(ch[0],ch[1]+1.4,n);parts.push(G.fmt(n)+' Münzen');}
    if(c.stones){if(G.shared.forge){for(let k=0;k<c.stones;k++){G.dropItem(ch[0]-.6,ch[1]+1.5,{k:'stone',w:'w'});G.dropItem(ch[0]+.6,ch[1]+1.5,{k:'stone',w:'a'});}parts.push(c.stones+' Waffensteine und '+c.stones+' Rüstungssteine');}}
    if(c.scrolls&&G.shared.scrolls){for(const s of c.scrolls)G.dropItem(ch[0],ch[1]+1.6,{k:'scroll',kind:s});parts.push('Schriftrollen');}
    if(c.apple){try{const n=G.giveFood('apfel',c.apple,true);if(n)parts.push(n+' Goldäpfel');}catch(e){}}
    G.beep(523,.12,'square',.05);setTimeout(()=>G.beep(784,.12,'square',.05),110);setTimeout(()=>G.beep(1047,.3,'square',.05),220);
    for(let k=0;k<14;k++)G.puff(ch[0]+rnd(-.6,.6),1.2+rnd(0,1),ch[1]+rnd(-.3,.3),[1,.85,.3],1);
    G.toast('Truhe offen: '+parts.join(', ')+'!');G.save();
  }

  /* ================= Rätsel-Helfer ================= */
  const isPil=(c,r)=>KPIL.some(p=>p[0]===c&&p[1]===r);
  function crateFree(c,r,skip,cr){cr=cr||PZ.cr;if(c<0||r<0||c>=KN||r>=KN||isPil(c,r))return false;for(let j=0;j<2;j++)if(j!==skip&&cr[j][0]===c&&cr[j][1]===r)return false;return true;}
  function moveCrateSolid(i){const s=crSolids[i];if(!s)return;const c=PZ.cr[i];s.x0=KX+2*c[0]+.15;s.z0=KZ+2*c[1]+.15;s.x1=s.x0+1.7;s.z1=s.z0+1.7;}
  function pushTap(i){
    const a=PZ.crA[i],cx=KX+2*a[0]+1,cz=KZ+2*a[1]+1,dx=cx-P.x,dz=cz-P.z;
    const dir=Math.abs(dx)>Math.abs(dz)?[Math.sign(dx),0]:[0,Math.sign(dz)];
    if(Math.max(Math.abs(dx),Math.abs(dz))<.9){G.toast('Geh einen Schritt zurück und tipp die Kiste dann an.');return;}
    act('push',i,dir);
  }
  /* Löser für den Tipp: kürzeste Folge von Schüben (Breitensuche). Spieler-Felder: Raster plus Rand im Westen, Osten und Norden */
  function solveCrates(cr,pc){
    const key=(a,b,p)=>{const x=a[0]+a[1]*KN,y=b[0]+b[1]*KN;return(Math.min(x,y)*64+Math.max(x,y))*128+p;};
    const pIdx=(c,r)=>(c+1)+(r+1)*9;
    const walk=(c,r,cr)=>{if(c<-1||c>KN||r<-1||r>=KN)return false;if(r===-1||c===-1||c===KN)return true;return crateFree(c,r,-1,cr);};
    const reach=(cr,pc)=>{const seen=new Set([pIdx(pc[0],pc[1])]),q=[pc];for(let h=0;h<q.length;h++){const[c,r]=q[h];for(const[dx,dr]of[[1,0],[-1,0],[0,1],[0,-1]]){const n=[c+dx,r+dr],k=pIdx(n[0],n[1]);if(seen.has(k)||!walk(n[0],n[1],cr))continue;seen.add(k);q.push(n);}}return seen;};
    const done=cr=>cr.every(c=>KPLATE.some(p=>p[0]===c[0]&&p[1]===c[1]));
    if(done(cr))return[];
    const start={cr,pc,path:[]},vis=new Set();let q=[start];
    const norm=s=>{const rs=reach(s.cr,s.pc);let m=1e9;for(const k of rs)if(k<m)m=k;return{rs,m};};
    {const n=norm(start);vis.add(key(cr[0],cr[1],n.m));start.rs=n.rs;}
    for(let h=0;h<q.length&&h<30000;h++){const s=q[h];
      for(let i=0;i<2;i++)for(const[dx,dr]of[[1,0],[-1,0],[0,1],[0,-1]]){
        const c=s.cr[i],from=[c[0]-dx,c[1]-dr],to=[c[0]+dx,c[1]+dr];
        if(!s.rs.has(pIdx(from[0],from[1]))||!crateFree(to[0],to[1],i,s.cr))continue;
        const ncr=s.cr.map(v=>v.slice());ncr[i]=to;const ns={cr:ncr,pc:c.slice(),path:s.path.concat([[i,dx,dr]])};
        if(done(ncr))return ns.path;
        const n=norm(ns);const k=key(ncr[0],ncr[1],n.m);if(vis.has(k))continue;vis.add(k);ns.rs=n.rs;q.push(ns);}}
    return null;
  }
  function playerCell(){return[clamp(Math.floor((P.x-KX)/2),-1,KN),clamp(Math.floor((P.z-KZ)/2),-1,KN-1)];}
  function beam(){
    let c=MIRS[0].c,r=-1,dx=0,dr=1;const pts=[[MX+2*c+1,ZN]];let hit=false;
    for(let n=0;n<40;n++){c+=dx;r+=dr;
      if(c<0||c>7||r<0||r>6){hit=c<0&&r===3;
        pts.push([c<0?MX:c>7?MX+16:MX+2*c+1,r<0?ZN:r>6?ZM0:MZ+2*r+1]);break;}
      const m=MIRS.findIndex(q=>q.c===c&&q.r===r);
      if(m>=0){pts.push([MX+2*c+1,MZ+2*r+1]);if(PZ.mi[m]===0){const t=dx;dx=-dr;dr=-t;}else{const t=dx;dx=dr;dr=t;}}}
    return{pts,hit};
  }
  function hintText(i){
    if(i===2)return'Tipp: Feuer ist rot, der Himmel ist blau, Gras ist grün und die Krone ist gold. Der blinkende Hebel kommt als Nächstes.';
    if(i===5){const s=solveCrates(PZ.cr,playerCell());if(!s)return'Tipp: Stell die Kisten mit dem Hebel an der Wand zurück und versuch es noch einmal.';
      if(!s.length)return'';const[k,dx,dr]=s[0];return'Tipp: Schieb die blinkende Kiste '+(dx>0?'nach rechts (Osten)':dx<0?'nach links (Westen)':dr<0?'nach vorn (Norden)':'nach hinten (Süden)')+'. Stell dich dafür auf die andere Seite.';}
    if(i===7)return'Tipp: Dreh den blinkenden Spiegel. Der Lichtstrahl muss den Kristall an der Tür im Westen treffen.';
    return'';
  }
  function hint(i){if(PZ.hint[i]||data().done[i])return;PZ.hint[i]=true;const t=hintText(i);if(t)G.toast(t);try{if(G.SND&&G.SND.hint)G.SND.hint();}catch(e){}}
  function hintTarget(i){
    if(!PZ.hint[i])return null;
    if(i===2){const n=PZ.lev.length;return n<4&&PZ.levT<=0?ORDER[n]:null;}
    if(i===5){if(!R.solveCache||R.solveCache.k!==JSON.stringify(PZ.cr)){const s=solveCrates(PZ.cr,playerCell());R.solveCache={k:JSON.stringify(PZ.cr),s};}const s=R.solveCache.s;return s&&s.length?s[0]:null;}
    if(i===7){for(let k=0;k<3;k++)if(PZ.mi[k]!==MIRS[k].sol)return k;return null;}
    return null;
  }

  /* ================= Ritter, Bogenschützen ================= */
  function spawnRoom(i){
    if(R.spawned[i]||isGuest())return;
    R.spawned[i]=true;tune();
    for(const s of FIGHT[i]){
      if(G.zombies.length>=44)break;
      const [k,x,z]=s,zo=G.spawnFree(k,x,z,1,{pk:true,pr:i,aggro:true,yaw:Math.atan2(P.x-x,P.z-z)});if(!zo)continue;
      zo.cy=zo.yaw;
      if(k==='CR'){zo.block=knightBlock;zo.sh=0;}
      if(k==='CA'){zo.ar={x,z,st:0,t:rnd(1.2,2.2)};zo.y=CFG.archer.y;zo.noHat=true;}
      if(k==='CH'||k==='CHC')zo.hk={st:0,t:0,cd:1.6};
      G.puff(x,1,z,[.55,.55,.6],12);
    }
    G.beep(110,.6,'sawtooth',.06,-30);G.noise(.4,.2,400);
    if(i===11){G.banner('Ritterhauptmann Rostbart!');}
  }
  function knightFront(z,x,zz){const fx=Math.sin(z.yaw),fz=Math.cos(z.yaw),dx=x-z.x,dz=zz-z.z,l=hyp(dx,dz)||1;return(dx*fx+dz*fz)/l>CFG.knight.front;}
  function knightBlock(z){
    if(!z||z.t.k!=='CR'||z.wind>0)return false;
    if(!knightFront(z,P.x,P.z))return false;
    shieldHit(z,P);return true;
  }
  function shieldHit(z,from){
    z.sh=(z.sh||0)+1;clank();G.floatText(z.x,z.y+2.3,z.z,'Schild!','gain');G.puff(z.x+Math.sin(z.yaw)*.6,z.y+1.1,z.z+Math.cos(z.yaw)*.6,[1,.95,.6],5);
    if(from===P){const dx=P.x-z.x,dz=P.z-z.z,l=hyp(dx,dz)||1;P.kx+=dx/l*CFG.knight.push;P.kz+=dz/l*CFG.knight.push;}
    const d=data();if(!d.tips.shield){d.tips.shield=1;G.toast('Klong! Der Schild blockt von vorn. Lauf um den Ritter herum oder hau dreimal auf den Schild, dann bricht er.');}
    if(z.sh>=CFG.knight.shield){z.t=G.ZT.CRX;z.block=null;G.floatText(z.x,z.y+2.6,z.z,'Schild kaputt!','hs');G.noise(.5,.25,700);G.beep(300,.3,'sawtooth',.05,-200);
      G.puff(z.x,z.y+1,z.z,[.72,.12,.14],10);if(role()==='host'&&z.nid)send({a:'shb',id:z.nid});}
  }
  function heavyCfg(z){return z.t.k==='CHC'?CFG.captain:CFG.heavy;}
  function players(){const out=[];if(G.state==='play'&&G.S.hp>0)out.push(P);try{for(const r of G.NET.remotes)if(r&&typeof r.x==='number'&&r.alive!==false)out.push(r);}catch(e){}return out;}
  function nearest(x,z,max){let b=null,bd=max||1e9;for(const p of players()){const d=hyp(p.x-x,p.z-z);if(d<bd){bd=d;b=p;}}return b;}
  HOOK.zombie.push((z,dt)=>{
    if(!z.pk||!R)return;
    try{
      const k=z.t.k;
      if(k==='CA'){archerTick(z,dt);return;}
      const tg=nearest(z.x,z.z,40);
      if(tg){const want=Math.atan2(tg.x-z.x,tg.z-z.z);if(z.cy===undefined)z.cy=z.yaw;let d=want-z.cy;while(d>Math.PI)d-=6.283;while(d<-Math.PI)d+=6.283;
        const tr=(k==='CR'||k==='CRX'?CFG.knight.turn:1.4)*dt;z.cy+=clamp(d,-tr,tr);z.yaw=z.cy;}
      if(k==='CH'||k==='CHC')heavyTick(z,dt,tg);
    }catch(e){err(e);}
  });
  function heavyTick(z,dt,tg){
    const c=heavyCfg(z),h=z.hk||(z.hk={st:0,t:0,cd:1.6});
    z.atkCd=Math.max(z.atkCd,.5);z.wind=0;
    if(h.st===0){h.cd-=dt;
      if(h.cd<=0&&tg&&hyp(tg.x-z.x,tg.z-z.z)<c.reach&&Math.abs((tg.y||0)-z.y)<2){
        h.st=1;h.t=c.wind;h.x=z.x;h.z=z.z;const ix=z.x+Math.sin(z.yaw)*1.5,iz=z.z+Math.cos(z.yaw)*1.5;
        const q={x:ix,z:iz,r:c.r,warn:c.wind,tt:c.wind,dmg:c.dmgF,act:.25,hit:false,src:z};zones.push(q);
        send({a:'fx',k:'slam',x:+ix.toFixed(2),z:+iz.toFixed(2),r:c.r,w:c.wind,dm:c.dmgF});
        G.beep(140,.5,'sawtooth',.05,60);}}
    else if(h.st===1){z.x=h.x;z.z=h.z;h.t-=dt;if(h.t<=0){h.st=2;h.t=c.stuck;G.noise(.5,.4,250);kick(.35);G.puff(z.x+Math.sin(z.yaw)*1.5,.2,z.z+Math.cos(z.yaw)*1.5,[.5,.42,.3],18);}}
    else{z.x=h.x;z.z=h.z;h.t-=dt;if(Math.random()<dt*3)G.puff(z.x,z.y+z.t.size*2.2,z.z,[1,.9,.3],1);if(h.t<=0){h.st=0;h.cd=c.cd;}}
  }
  function archerTick(z,dt){
    const a=z.ar;if(!a){return;}
    z.x=a.x;z.z=a.z;z.y=CFG.archer.y;z.kx=z.kz=0;z.wind=0;z.atkCd=9;
    const tg=nearest(a.x,a.z,CFG.archer.range),ok=tg&&!G.losBlocked(a.x,a.z,tg.x,tg.z);
    if(ok)z.yaw=Math.atan2(tg.x-a.x,tg.z-a.z);
    if(a.st===0){a.t-=dt;if(a.t<=0){if(ok){a.st=1;a.t=CFG.archer.aim;a.tx=tg.x;a.tz=tg.z;a.tg=tg;}else a.t=.5;}}
    else{a.t-=dt;if(a.t>.3&&a.tg&&hyp(a.tg.x-a.x,a.tg.z-a.z)<CFG.archer.range){a.tx=a.tg.x;a.tz=a.tg.z;}
      if(a.t<=0){a.st=0;a.t=CFG.archer.cd*rnd(.85,1.15);
        const sx=a.x+Math.sin(z.yaw)*.6,sy=z.y+1.5,sz=a.z+Math.cos(z.yaw)*.6,dx=a.tx-sx,dz=a.tz-sz,dy=1.1-sy,l=hyp(dx,dy,dz)||1,v=CFG.archer.speed;
        const ar={x:sx,y:sy,z:sz,vx:dx/l*v,vy:dy/l*v,vz:dz/l*v,life:2.2,dm:CFG.archer.dmgF};arrows.push(ar);
        send({a:'fx',k:'arw',x:+sx.toFixed(2),y:+sy.toFixed(2),z:+sz.toFixed(2),vx:+ar.vx.toFixed(2),vy:+ar.vy.toFixed(2),vz:+ar.vz.toFixed(2)});
        G.beep(600,.08,'triangle',.04,-300);}}
  }
  function arrowsTick(dt){
    for(let i=arrows.length-1;i>=0;i--){const a=arrows[i];a.life-=dt;
      const nx=a.x+a.vx*dt,ny=a.y+a.vy*dt,nz=a.z+a.vz*dt;
      if(a.life<=0||ny<0||G.losBlocked(a.x,a.z,nx,nz)){arrows.splice(i,1);continue;}
      a.x=nx;a.y=ny;a.z=nz;
      if(hyp(P.x-a.x,P.z-a.z)<.55&&a.y>P.y-.1&&a.y<P.y+2.1){arrows.splice(i,1);if(hitP(a.dm,a.x-a.vx*.05,a.z-a.vz*.05,4))G.floatText(P.x,P.y+2.2,P.z,'Pfeil!','dmg');}}
    for(let i=zones.length-1;i>=0;i--){const q=zones[i];
      if(q.warn>0){q.warn-=dt;if(q.warn<=0){G.puff(q.x,.2,q.z,[.55,.45,.3],14);G.noise(.4,.3,260);
        if(!q.hit&&hyp(P.x-q.x,P.z-q.z)<q.r&&P.y<1.2){q.hit=true;if(hitP(q.dmg,q.x,q.z,10))G.floatText(P.x,P.y+2.2,P.z,'Bumm!','dmg');}}continue;}
      q.act-=dt;if(q.act<=0)zones.splice(i,1);}
  }
  HOOK.hurt.push((z,d,byPlayer,head,burn)=>{
    if(!z.pk||!R||burn)return;
    try{
      const k=z.t.k;
      if(k==='CR'){let from=null;const st=mp()&&mp().ST;
        if(st&&st.guestKill){let bd=1e9;for(const r of G.NET.remotes){const q=hyp(r.x-z.x,r.z-z.z);if(q<bd){bd=q;from=r;}}}
        else if(z.byBow)from=P;
        if(from&&z.wind<=0&&knightFront(z,from.x,from.z)){z.hp=Math.min(z.max,z.hp+d);shieldHit(z,null);}}
      else if(k==='CH'||k==='CHC'){const c=heavyCfg(z),h=z.hk;
        if(h&&h.st===2)z.hp-=d*(c.stuckMul-1);else{z.hp=Math.min(z.max,z.hp+d*c.armor);
          if(!R.armorTip){R.armorTip=1;G.floatText(z.x,z.y+2.9,z.z,'Rüstung!','gain');}}}
    }catch(e){err(e);}
  });
  HOOK.kill.push((z,reward)=>{
    if(!z.pk||!R)return;
    const d=data();
    if(z.t.k==='CR'||z.t.k==='CRX'){d.knights=(d.knights|0)+1;}
    if((z.t.k==='CH'||z.t.k==='CHC')&&reward){
      try{if(G.shared.forge){const n=z.t.k==='CHC'?3:1;for(let i=0;i<n;i++){G.dropItem(z.x-.5,z.z,{k:'stone',w:'w'});G.dropItem(z.x+.5,z.z,{k:'stone',w:'a'});}}}catch(e){err(e);}
      G.toast(z.t.name+' ist besiegt!');}
  });
  HOOK.death.push(()=>{
    if(!R)return;
    for(const z of G.zombies)if(z.pk&&!z.dead){z.dead=true;}
    R.spawned={};arrows.length=0;zones.length=0;warn('');
  });

  /* ================= Fallen ================= */
  const spikeState=(c,t)=>{const s=CFG.spike,u=((t+SPK[c].ph)%s.per+s.per)%s.per;return u<s.up?2:u<s.per-s.warn?0:1;};   // 0 unten, 1 Warnung, 2 oben
  function stoneUp(i){const o=WOBBLE[i];if(o===undefined)return 1;const L=CFG.lava,u=((G.time+o)%L.per+L.per)%L.per;return u<L.per-L.warn-L.down?1:u<L.per-L.down?.5:0;}   // 1 fest, 0,5 wackelt, 0 versunken
  function pendS(p,t){const c=CFG.pend;return c.L*Math.sin(c.amp*Math.sin(t*6.283/c.T+p.ph));}
  const tileIdx=(x,z)=>{const c=Math.floor((x-BX)/2),r=Math.floor((z-BZ)/2);return c<0||r<0||c>=BC||r>=BR?-1:c+r*BC;};
  const isHole=(c,r)=>BHOLE.some(h=>h[0]===c&&h[1]===r),isFix=(c,r)=>BFIX.some(h=>h[0]===c&&h[1]===r);
  function crumbleGround(x,z){
    if(x<96.5||x>108.5)return CFG.crumble.h;
    const i=tileIdx(x,z);if(i<0)return -Infinity;const c=i%BC,r=(i-c)/BC;if(isHole(c,r))return -Infinity;
    return R.tiles[i].st===2?-Infinity:CFG.crumble.h;
  }
  /* Zusätzlicher Boden für den Spieler: Trittsteine in der Lava, Bröckelbrücke */
  G.GROUNDX.push((x,z)=>{
    if(!R||G.S.world!==IDX)return -Infinity;
    if(x>LAVA.x0-.1&&x<LAVA.x1+.1&&z>LAVA.z0&&z<LAVA.z1){for(let i=0;i<STONES.length;i++){const s=STONES[i];if(Math.abs(x-s[0])<.9&&Math.abs(z-s[1])<.9&&stoneUp(i)>0)return CFG.lava.h;}return -Infinity;}
    if(x>94.5&&x<110.5&&z>ZN&&z<ZM0)return crumbleGround(x,z);
    return -Infinity;
  });
  function inR(i,x,z,m){const r=ROOMS[i];m=m||0;return x>r.x0+m&&x<r.x1-m&&z>r.z0+m&&z<r.z1-m;}
  function trapsTick(dt){
    const t=G.time,d=data();let wt='',wc='';
    if(R.trapCd>0)R.trapCd-=dt;
    /* Stachelgang */
    if(inR(1,P.x,P.z)){
      for(let c=0;c<5;c++){const s=SPK[c],st=spikeState(c,t),onIt=P.x>s.x0-.15&&P.x<s.x1+.15&&P.y<.6,near=P.x>s.x0-1.3&&P.x<s.x1+1.3;
        if(st===2&&onIt&&R.trapCd<=0){R.trapCd=CFG.spike.cd;const dir=P.x<(s.x0+s.x1)/2?-1:1;if(hitP(CFG.spike.dmg,P.x-dir,P.z,0,true,{spike:true})){P.kx+=dir*9;G.floatText(P.x,P.y+2.2,P.z,'Autsch!','dmg');}}
        if(st===1&&near){wt='Gleich kommen die Stacheln! Geh vom roten Boden.';}
        if(st===2&&near&&!wt){wt='Stacheln oben! Warte, bis sie unten sind.';wc='o';}}
      if(P.x>XB[2]-2.5&&!d.done[1])roomDone(1);
    }
    /* Lavasaal */
    if(inR(4,P.x,P.z)){
      const inLava=P.x>LAVA.x0&&P.x<LAVA.x1,onStone=STONES.some((s,i)=>Math.abs(P.x-s[0])<.9&&Math.abs(P.z-s[1])<.9&&stoneUp(i)>0);
      if(!inLava)R.safe=[P.x<LAVA.x0?LAVA.x0-1:LAVA.x1+1,clamp(P.z,ROOMS[4].z0+1,ROOMS[4].z1-1)];
      else for(let i=0;i<STONES.length;i++){const s=STONES[i];if(Math.abs(P.x-s[0])<.9&&Math.abs(P.z-s[1])<.9){if(stoneUp(i)===1&&P.y>=CFG.lava.h-.05)R.safe=[s[0],s[1]];if(stoneUp(i)<1&&stoneUp(i)>0)wt='Der Stein wackelt! Spring weiter!';}}
      if(inLava&&!onStone&&P.y<.12&&R.lavaCd<=0){R.lavaCd=1;const sf=R.safe||[LAVA.x0-1,28];
        hitP(CFG.lava.dmg,P.x,P.z,0,true);G.puff(P.x,.3,P.z,[1,.5,.1],14);G.floatText(P.x,1.8,P.z,'Heiß!','burn');G.noise(.4,.3,900);
        P.x=sf[0];P.z=sf[1];P.y=sf[0]>LAVA.x0&&sf[0]<LAVA.x1?CFG.lava.h:0;P.vy=0;P.kx=P.kz=0;P.protect=Math.max(P.protect,.8);
        G.toast('Heiße Lava! Spring von Stein zu Stein.');}
      if(!wt&&inLava)wt='Heiße Lava! Bleib auf den Steinen.',wc='o';
      if(P.x>LAVA.x1&&!d.done[4])roomDone(4);
    }
    if(R.lavaCd>0)R.lavaCd-=dt;
    /* Pendelhalle */
    if(inR(6,P.x,P.z)){
      for(const p of PEND){const s=pendS(p,t),ps=p.ax==='x'?P.x:P.z,pc=p.ax==='x'?P.z:P.x,bl=p.c+s;
        if(Math.abs(pc-p.p)<1.6&&!wt){wt='Pendel-Axt! Lauf los, wenn sie gerade vorbei ist.';wc='o';}
        if(Math.abs(pc-p.p)<.55&&Math.abs(ps-bl)<.65&&P.y<2&&R.pendCd<=0){R.pendCd=1;
          const v=Math.cos(CFG.pend.amp*Math.sin(t*6.283/CFG.pend.T+p.ph))*Math.cos(t*6.283/CFG.pend.T+p.ph)>=0?1:-1;
          if(hitP(CFG.pend.dmg,P.x,P.z,0,true)){if(p.ax==='x')P.kx+=v*CFG.pend.push;else P.kz+=v*CFG.pend.push;G.floatText(P.x,P.y+2.2,P.z,'Wusch!','dmg');G.noise(.3,.3,1200);kick(.3);}}}
      if(P.x<146.5&&P.z<13.5&&!d.done[6])roomDone(6);
    }
    if(R.pendCd>0)R.pendCd-=dt;
    /* Bröckelbrücke */
    for(const tl of R.tiles){if(tl.st===1){tl.t-=dt;if(tl.t<=0){tl.st=2;tl.t=CFG.crumble.regrow;tl.fall=0;}}else if(tl.st===2){tl.t-=dt;tl.fall=(tl.fall||0)+dt;if(tl.t<=0){tl.st=0;}}}
    if(inR(9,P.x,P.z)){
      const H=CFG.crumble.h;
      if(P.x<=96.5||P.x>=108.5){if(P.y>=H-.05)R.ledge=[P.x<=96.5?95.5:109.5,clamp(P.z,ZN+1,ZM0-1)];}
      else{const i=tileIdx(P.x,P.z);
        if(i>=0&&P.y>=H-.05){const c=i%BC,r=(i-c)/BC,tl=R.tiles[i];if(!isHole(c,r)&&!isFix(c,r)&&tl.st===0){tl.st=1;tl.t=CFG.crumble.crack;G.noise(.3,.12,500);}
          if(tl.st===1){wt='Der Boden bröckelt! Lauf weiter!';}}}
      if(P.y<.5&&crumbleGround(P.x,P.z)<0&&R.fallCd<=0){R.fallCd=1;const lg=R.ledge||[109.5,11.5];
        hitP(CFG.crumble.dmg,P.x,P.z,0,true);G.floatText(P.x,1.5,P.z,'Plumps!','dmg');G.noise(.5,.3,200);
        P.x=lg[0];P.z=lg[1];P.y=CFG.crumble.h;P.vy=0;P.kx=P.kz=0;P.protect=Math.max(P.protect,.8);
        G.toast('Runtergefallen! Bleib nicht auf den Platten mit Rissen stehen.');}
      if(!wt&&P.x>96.5&&P.x<108.5){wt='Bröckelboden! Nicht stehen bleiben.';wc='b';}
      if(P.x<96.5&&!d.done[9])roomDone(9);
    }
    if(R.fallCd>0)R.fallCd-=dt;
    return[wt,wc];
  }

  /* ================= Ablauf ================= */
  HOOK.update.push(dt=>{
    if(!R||!here())return;
    const d=data();
    for(let k=0;k<DOORS.length;k++){const want=doorOpen(k)?1:0;R.doorA[k]+=clamp(want-R.doorA[k],-dt*.9,dt*.9);}
    R.entA+=clamp((entOpen()?1:0)-R.entA,-dt*.9,dt*.9);
    for(let i=0;i<2;i++){const a=PZ.crA[i],c=PZ.cr[i];a[0]+=clamp(c[0]-a[0],-dt*6,dt*6);a[1]+=clamp(c[1]-a[1],-dt*6,dt*6);}
    if(PZ.levT>0){PZ.levT-=dt;if(PZ.levT<=0&&!isGuest()){PZ.lev=[];sync();}}
    itemsTick();
    R.doorChk=(R.doorChk||0)-dt;if(R.doorChk<=0){R.doorChk=.3;applyDoors();}   // Abschnitt kann sich ändern (Türme besiegt, Mehrspieler)
    if(G.state!=='play')return;
    /* Raum finden */
    let room=-1;for(const r of ROOMS)if(P.x>r.x0&&P.x<r.x1&&P.z>r.z0&&P.z<r.z1){room=r.i;break;}
    if(room!==R.room){R.room=room;if(room>=0&&!d.tips['r'+room]){d.tips['r'+room]=1;G.toast(INTRO[room]);}}
    if(room===10&&!d.done[10])roomDone(10);
    /* Kampf-Räume (Gastgeber oder allein) */
    if(!isGuest())for(const i of[0,3,8,11]){
      if(d.done[i])continue;
      if(!R.spawned[i]){if(players().some(p=>inR(i,p.x,p.z,.6)))spawnRoom(i);continue;}
      let n=0;for(const z of G.zombies)if(z.pk&&z.pr===i&&!z.dead&&!(z.dying>0))n++;
      if(!n)roomDone(i);}
    /* Rätsel: Tipp nach einer Weile */
    for(const i of[2,5,7]){if(d.done[i]||room!==i)continue;R.pzT[i]=(R.pzT[i]||0)+dt;if(R.pzT[i]>CFG.hintT)hint(i);}
    let [wt,wc]=trapsTick(dt);
    arrowsTick(dt);
    /* Warnungen von Gegnern */
    for(const q of zones)if(q.warn>0&&hyp(P.x-q.x,P.z-q.z)<q.r+2){wt='Der Ritter holt aus! Raus aus dem roten Kreis!';wc='';}
    if(!wt)for(const z of G.zombies){if(!z.pk||z.dead||z.dying>0)continue;
      if(z.hk&&z.hk.st===2&&hyp(P.x-z.x,P.z-z.z)<6){wt='Sein Kolben steckt fest! Schlag zu!';wc='g';break;}
      if(z.ar&&z.ar.st===1&&z.ar.tg===P){wt='Ein Pfeil! Geh aus der roten Linie!';wc='o';break;}}
    warn(G.inLager(P.x,P.z)?'':wt,wc);
    /* Mehrspieler */
    if(role()==='host'){R.lastSync+=dt;if(R.lastSync>3&&G.players()>1)sync();}
    else if(isGuest()){for(const z of G.zombies){if(!z.net)continue;const k=z.t.k;
        if(k==='CA'&&z.fixY==null){z.fixY=CFG.archer.y;z.y=CFG.archer.y;}   // mp.js hält die Höhe
        if(k==='CR'&&!z.block)z.block=guestBlock;}
      R.helloT=(R.helloT||0)-dt;if(!R.gotSnap&&R.helloT<=0){R.helloT=2;send({a:'hello'});}}/* Vorschlag: alle 2 s nachfragen, bis der Stand da ist */
  });
  function guestBlock(z){if(!z||z.t.k!=='CR'||!knightFront(z,P.x,P.z))return false;
    clank();G.floatText(z.x,z.y+2.3,z.z,'Schild!','gain');send({a:'sh',id:z.nid});
    const dx=P.x-z.x,dz=P.z-z.z,l=hyp(dx,dz)||1;P.kx+=dx/l*CFG.knight.push;P.kz+=dz/l*CFG.knight.push;return true;}
  const INTRO=['Vorhalle: Zombie-Ritter! Sie blocken von vorn mit dem Schild. Triff sie von hinten oder von der Seite!',
    'Stachelgang: Die Stacheln kommen im Takt. Wenn der Boden rot blinkt, schnell weg da!',
    'Hebelraum: Zieh die vier Hebel in der richtigen Reihenfolge. Die Tafel in der Mitte verrät sie.',
    'Rittersaal: Ritter und Bogenschützen! Eine rote Linie zeigt, wohin gleich ein Pfeil fliegt.',
    'Lavasaal: Spring von Stein zu Stein. Steine, die wackeln und glühen, sinken gleich!',
    'Kistenraum: Schieb die zwei Kisten auf die goldenen Platten. Antippen schiebt die Kiste von dir weg.',
    'Pendelhalle: Lauf los, wenn die Axt gerade vorbei ist. Der rote Streifen zeigt, wo sie schwingt.',
    'Spiegelsaal: Dreh die Spiegel, bis der Lichtstrahl den Kristall an der Tür trifft.',
    'Wachstube: Ein schwerer Ritter! Wenn er ausholt, geh aus dem roten Kreis. Danach steckt sein Kolben fest: Schlag zu!',
    'Bröckelbrücke: Der Boden bröckelt, wenn du stehen bleibst. Platten mit Goldnieten halten.',
    'Schatzkammer: Öffne die drei Truhen!',
    'Ehrenhalle: Ritterhauptmann Rostbart bewacht den Weg zum Thronsaal!'];
  HOOK.world.push(i=>{clearRun();if(i!==IDX)return;tune();data();});
  HOOK.start.push(()=>{if(!R)clearRun();});
  HOOK.hud.push(st=>{
    if(!R||!here())return;
    if(R.room>=0){const d=data(),r=ROOMS[R.room];st.push('Palast: '+r.name+' (Raum '+(r.i+1)+' von 12)'+(d.done[r.i]?' · geschafft':''));}
  });

  /* ================= Zeichnen: fest ================= */
  const ST=[.86,.84,.8],ST2=[.7,.68,.66],STD=[.5,.48,.47],ROOF=[.36,.2,.24],BAN=[.22,.4,.18],BAN2=[.42,.16,.48],FL1=[1.7,1.05,.3],FL2=[1.9,1.6,.6];
  function blk(m,x0,z0,x1,z1,y0,y1,c,noTop){
    c=c||ST;
    const face=(ax,az,bx,bz,nx,nz)=>{const L=hyp(bx-ax,bz-az),n=Math.max(1,Math.round(L/2));
      for(let i=0;i<n;i++){const t0=i/n,t1=(i+1)/n,xa=ax+(bx-ax)*t0,za=az+(bz-az)*t0,xb=ax+(bx-ax)*t1,zb=az+(bz-az)*t1;
        for(let y=y0,j=0;y<y1-.01;y+=2,j++){const yb=Math.min(y1,y+2),v=.86+.16*G.hash(Math.round(xa*3+za*7)+j,j*5+Math.round(za+xa));
          m.quad([xa,yb,za,xb,yb,zb,xb,y,zb,xa,y,za],nx,0,nz,[c[0]*v,c[1]*v,c[2]*v],1,G.T_STEIN,true);}}};
    face(x0,z1,x1,z1,0,1);face(x0,z0,x1,z0,0,-1);face(x0,z0,x0,z1,-1,0);face(x1,z0,x1,z1,1,0);
    if(noTop)return;
    for(let x=x0;x<x1-.01;x+=2)for(let z=z0;z<z1-.01;z+=2){const v=.82+.14*G.hash(x,z);m.top(x,z,Math.min(x1,x+2),Math.min(z1,z+2),y1,[c[0]*v,c[1]*v,c[2]*v],1,G.T_STEIN);}
  }
  function merlons(m,x0,z0,x1,z1,y,c){const alongX=x1-x0>=z1-z0,L=alongX?x1-x0:z1-z0;
    for(let s=0;s<L-.4;s+=2){if(alongX)m.box(null,x0+s,y,z0,Math.min(x1,x0+s+1),y+1,z1,c||ST,1,G.T_STEIN);else m.box(null,x0,y,z0+s,x1,y+1,Math.min(z1,z0+s+1),c||ST,1,G.T_STEIN);}}
  function flag(m,x,z,y,c,dir){m.box(null,x-.08,y,z-.08,x+.08,y+4,z+.08,[.35,.3,.25]);m.box(null,x-.14,y+4,z-.14,x+.14,y+4.25,z+.14,GOLD);
    const s=dir||1;m.box(null,x+.08*s,y+2.6,z-.04,x+2.1*s,y+3.9,z+.04,c);m.box(null,x+.9*s,y+3,z-.06,x+1.3*s,y+3.5,z+.06,GOLD);}
  /* Fackel an einer Wand: (x,z) auf der Wand, (nx,nz) zeigt in den Raum */
  function torch(m,x,z,nx,nz,y){y=y||3.4;const ox=x+nx*.35,oz=z+nz*.35;
    m.box(null,Math.min(x,ox)-.06,y-.5,Math.min(z,oz)-.06,Math.max(x,ox)+.06,y-.38,Math.max(z,oz)+.06,[.25,.22,.2]);
    m.box(null,ox-.09,y-.6,oz-.09,ox+.09,y,oz+.09,[.4,.26,.14]);m.box(null,ox-.15,y,oz-.15,ox+.15,y+.12,oz+.15,[.22,.2,.2]);
    m.box(null,ox-.13,y+.1,oz-.13,ox+.13,y+.45,oz+.13,FL1);m.box(null,ox-.07,y+.3,oz-.07,ox+.07,y+.62,oz+.07,FL2);}
  function banner(m,x,z,nx,nz,w,y0,y1,c,c2){const o=.06;
    if(nx){const xx=x+nx*o;m.box(null,Math.min(x,xx),y0,z-w/2,Math.max(x,xx),y1,z+w/2,c);m.box(null,Math.min(x,xx+nx*.02)-.01,(y0+y1)/2-.4,z-.3,Math.max(x,xx+nx*.02)+.01,(y0+y1)/2+.4,z+.3,c2);
      m.box(null,Math.min(x,xx)-.02,y1-.12,z-w/2-.1,Math.max(x,xx)+.02,y1,z+w/2+.1,GOLD);}
    else{const zz=z+nz*o;m.box(null,x-w/2,y0,Math.min(z,zz),x+w/2,y1,Math.max(z,zz),c);m.box(null,x-.3,(y0+y1)/2-.4,Math.min(z,zz+nz*.02)-.01,x+.3,(y0+y1)/2+.4,Math.max(z,zz+nz*.02)+.01,c2);
      m.box(null,x-w/2-.1,y1-.12,Math.min(z,zz)-.02,x+w/2+.1,y1,Math.max(z,zz)+.02,GOLD);}}
  function floor(m,r,c1,c2,y){y=y||.02;for(let x=r.x0;x<r.x1-.01;x+=2)for(let z=r.z0;z<r.z1-.01;z+=2){const k=(Math.round((x-r.x0)/2)+Math.round((z-r.z0)/2))%2,c=k?c1:c2,v=.94+.08*G.hash(x*1.3,z*.7);m.top(x,z,Math.min(r.x1,x+2),Math.min(r.z1,z+2),y,[c[0]*v,c[1]*v,c[2]*v],1,G.T_STEIN);}}
  function carpet(m,x0,z0,x1,z1,c){m.top(x0,z0,x1,z1,.04,c||[.62,.1,.14]);const e=.22;m.top(x0,z0,x1,z0+e,.045,GOLD);m.top(x0,z1-e,x1,z1,.045,GOLD);m.top(x0,z0,x0+e,z1,.045,GOLD);m.top(x1-e,z0,x1,z1,.045,GOLD);}
  function statue(m,x,z,yaw){/* Ritter-Rüstung als Deko */const mm=M.mul(M.tr(x,0,z),M.ry(yaw||0));
    m.box(mm,-.5,0,-.5,.5,.4,.5,ST2);m.box(mm,-.2,.4,-.12,-.04,1.3,.12,STEEL2);m.box(mm,.04,.4,-.12,.2,1.3,.12,STEEL2);m.box(mm,-.3,1.3,-.18,.3,2.1,.18,STEEL);
    m.box(mm,-.42,1.4,-.1,-.3,2.05,.1,STEEL2);m.box(mm,.3,1.4,-.1,.42,2.05,.1,STEEL2);m.box(mm,-.22,2.1,-.22,.22,2.55,.22,STEEL);m.box(mm,-.16,2.3,.22,.16,2.36,.23,K);m.box(mm,-.04,2.55,-.18,.04,2.85,.1,RED);
    m.box(mm,.44,.4,-.04,.52,2.9,.04,[.4,.3,.2]);m.box(mm,.38,2.9,-.12,.58,3.3,.12,STEEL);}
  function rack(m,x,z,ax){/* Waffenständer */const w=ax==='x'?[1.6,.4]:[.4,1.6];m.box(null,x-w[0]/2,0,z-w[1]/2,x+w[0]/2,.25,z+w[1]/2,WOOD);m.box(null,x-w[0]/2,1.6,z-w[1]/2,x+w[0]/2,1.75,z+w[1]/2,WOOD);
    for(let i=-1;i<=1;i++){const px=ax==='x'?x+i*.5:x,pz=ax==='x'?z:z+i*.5;m.box(null,px-.04,.25,pz-.04,px+.04,2.1,pz+.04,[.8,.82,.88]);m.box(null,px-.16,1.2,pz-.04,px+.16,1.28,pz+.04,GOLD);}}
  function lintel(m,d,h){if(d.ax==='z')blk(m,d.x0,d.z0,d.x1,d.z1,5.2,h,ST);else blk(m,d.x0,d.z0,d.x1,d.z1,5.2,h,ST);
    m.box(null,d.x0-.02,4.9,d.z0-.02,d.x1+.02,5.2,d.z1+.02,ST2,1,G.T_STEIN);}
  function drawPalast(m){
    const d=data();
    /* Mauern */
    for(const s of WALLS){blk(m,s.x0,s.z0,s.x1,s.z1,-.3,s.h);if(s.h>CFG.wallH)m.box(null,s.x0-.05,s.h-.5,s.z0-.05,s.x1+.05,s.h-.3,s.z1+.05,ST2,1,G.T_STEIN);}
    for(const s of CORR)blk(m,s.x0,s.z0,s.x1,s.z1,-.3,s.h);
    blk(m,56,12.5,XB[0]-.5,15.5,5.2,CFG.wallH,ST,false);floor(m,{x0:56,x1:XB[0]-.5,z0:12.5,z1:15.5},[.7,.66,.62],[.6,.57,.54]);carpet(m,55,13.4,XB[0]+.5,14.6);
    merlons(m,PAL.x0,ZN-1,PAL.x1,ZN-.7,CFG.outH);merlons(m,PAL.x0,ZS+.7,PAL.x1,ZS+1,CFG.outH);merlons(m,PAL.x0,ZN-1,PAL.x0+.3,ZS+1,CFG.outH);merlons(m,PAL.x1-.3,ZN-1,PAL.x1,ZS+1,CFG.outH);
    lintel(m,ENT,CFG.outH);DOORS.forEach((dd,k)=>lintel(m,dd,k===11?CFG.outH:CFG.wallH));
    m.box(null,66,6,ZS+1.02,71,7.6,ZS+1.12,BAN2);m.box(null,67.6,6.3,ZS+1.12,69.4,7.3,ZS+1.17,GOLD);   // Wappen über dem Palasttor
    /* Türme mit Dächern und Fahnen */
    TOWERS.forEach((t,i)=>{const [x,z,w,h]=t,hw=w/2;blk(m,x-hw,z-hw,x+hw,z+hw,-.3,h);merlons(m,x-hw-.2,z-hw-.2,x+hw+.2,z-hw+.2,h);merlons(m,x-hw-.2,z+hw-.2,x+hw+.2,z+hw+.2,h);
      for(let k=0;k<4;k++){const s=hw+.3-k*(hw+.3)/4.2;m.box(null,x-s,h+1+k*.9,z-s,x+s,h+1.9+k*.9,z+s,k%2?ROOF:[ROOF[0]*1.15,ROOF[1]*1.1,ROOF[2]*1.1]);}
      flag(m,x,z,h+4.6,i%2?BAN:BAN2,i%2?-1:1);
      for(const q of[[0,1],[0,-1],[1,0],[-1,0]]){const fx=x+q[0]*(hw+.02),fz=z+q[1]*(hw+.02);if(q[0])m.box(null,fx-.03,h-3.4,fz-.35,fx+.03,h-2,fz+.35,[.2,.26,.45]);else m.box(null,fx-.35,h-3.4,fz-.03,fx+.35,h-2,fz+.03,[.2,.26,.45]);}});
    /* Fenster außen */
    for(let x=XB[0]+4;x<XB[6]-2;x+=8){for(const z of[ZN-1.03,ZS+1.03]){if(z>ZS&&x>62&&x<75)continue;m.box(null,x-.7,3.8,z-.04,x+.7,6.4,z+.04,[.24,.32,.6]);m.box(null,x-.9,6.4,z-.06,x+.9,6.7,z+.06,ST2);m.box(null,x-.9,3.6,z-.08,x+.9,3.8,z+.08,ST2);m.box(null,x-.05,3.8,z-.06,x+.05,6.4,z+.06,[.3,.28,.26]);}}
    for(const x of[XB[0]-.53,XB[6]+.53])for(let z=ZN+4;z<ZS-2;z+=8){m.box(null,x-.04,3.8,z-.7,x+.04,6.4,z+.7,[.24,.32,.6]);m.box(null,x-.06,6.4,z-.9,x+.06,6.7,z+.9,ST2);}
    for(let x=XB[0]+8;x<XB[6]-4;x+=16)if(x<62||x>76)banner(m,x,ZS+1,0,1,1.6,2.6,6.4,BAN,BAN2);
    /* Böden und Räume */
    const fl={0:[[.78,.76,.72],[.66,.64,.6]],1:[[.36,.34,.33],[.3,.29,.28]],2:[[.62,.56,.48],[.54,.48,.42]],3:[[.74,.7,.62],[.62,.58,.52]],5:[[.66,.6,.5],[.6,.54,.45]],
      7:[[.72,.74,.8],[.6,.62,.7]],8:[[.6,.52,.42],[.52,.45,.36]],10:[[.82,.7,.4],[.7,.58,.32]],11:[[.78,.76,.72],[.66,.64,.6]]};
    for(const r of ROOMS)if(fl[r.i])floor(m,r,fl[r.i][0],fl[r.i][1]);
    /* Fackeln: je zwei an Nord- und Südwand */
    for(const r of ROOMS){for(const x of[r.x0+3.5,r.x1-3.5]){torch(m,x,r.z0,0,1);torch(m,x,r.z1,0,-1);}}
    /* Raum 1 Vorhalle */
    carpet(m,66.8,26.6,XB[1]+.5,29.4);carpet(m,66.8,29.4,70.2,ZS+1);
    for(const p of[[64,24],[73,24],[64,32],[73,32]]){blk(m,p[0]-.6,p[1]-.6,p[0]+.6,p[1]+.6,0,CFG.wallH,[.9,.88,.84]);m.box(null,p[0]-.8,0,p[1]-.8,p[0]+.8,.4,p[1]+.8,ST2);m.box(null,p[0]-.8,CFG.wallH-.6,p[1]-.8,p[0]+.8,CFG.wallH-.1,p[1]+.8,ST2);}
    statue(m,62,22.2,Math.PI*.75);statue(m,75,22.2,-Math.PI*.75);banner(m,68.5,ZM1,0,1,2,2.4,6.2,BAN,BAN2);
    /* Raum 2 Stachelgang: Gitterplatten und Warnstreifen */
    for(const s of SPK){m.top(s.x0,ZM1,s.x1,ZS,.03,[.2,.2,.22]);for(let z=ZM1+.5;z<ZS;z+=1)m.top(s.x0+.1,z-.04,s.x1-.1,z+.04,.035,[.1,.1,.1]);}
    for(let z=ZM1;z<ZS;z+=1)m.top(77.6,z,78.4,z+.5,.04,(Math.floor(z)%2)?[.95,.8,.1]:[.1,.1,.1]);
    /* Raum 3 Hebel: Wandteppiche in den Farben, Tafel */
    LEV.forEach(l=>{m.box(null,l.x-.7,2.6,ZM1+.01,l.x+.7,5.4,ZM1+.08,l.c);m.box(null,l.x-.8,5.3,ZM1,l.x+.8,5.45,ZM1+.12,GOLD);m.box(null,l.x-.35,.9,ZM1,l.x+.35,1.7,ZM1+.2,[.3,.28,.26]);});
    m.box(null,102.4,0,30.9,102.6,1.1,31.1,[.35,.25,.15]);m.box(null,101.9,1.1,30.7,103.1,1.9,31.3,[.4,.3,.18]);m.box(null,102,1.2,31.3,103,1.8,31.35,[.85,.78,.6]);
    for(let i=0;i<4;i++){const y=1.25+i*.14;m.box(null,102.1,y,31.35,102.9-(i%2)*.2,y+.04,31.37,[.3,.22,.12]);}
    for(const x of[97,108])m.box(null,x-1.2,0,ZS-.7,x+1.2,3.2,ZS-.05,[.4,.26,.14]);    // Bücherregale
    for(const x of[97,108])for(let y=.4;y<3;y+=.7)for(let k=0;k<6;k++){const c=[[.6,.2,.2],[.2,.35,.6],[.3,.5,.25],[.6,.5,.2]][(k+Math.round(y*3))%4];m.box(null,x-1.1+k*.37,y,ZS-.6,x-.8+k*.37,y+.55,ZS-.25,c);}
    /* Raum 4 Rittersaal */
    carpet(m,XB[3]-.5,26.8,XB[4]+.5,29.2,[.2,.28,.55]);
    for(const s of STANDS.slice(0,2))stand(m,s[0],s[1]);
    statue(m,113,22.2,Math.PI*.75);statue(m,126,22.2,-Math.PI*.75);rack(m,119.5,21.2,'x');banner(m,119.5,ZS,0,-1,2.4,2.6,6.4,[.2,.28,.55],GOLD);
    /* Raum 5 Lavasaal */
    m.top(LAVA.x0,LAVA.z0,LAVA.x1,LAVA.z1,.02,[1,1,1],1,G.T_LAVA);
    floor(m,{x0:ROOMS[4].x0,x1:LAVA.x0,z0:ZM1,z1:ZS},[.4,.36,.34],[.34,.3,.28]);floor(m,{x0:LAVA.x1,x1:ROOMS[4].x1,z0:ZM1,z1:ZS},[.4,.36,.34],[.34,.3,.28]);
    STONES.forEach((s,i)=>{if(WOBBLE[i]===undefined){m.box(null,s[0]-.9,-.4,s[1]-.9,s[0]+.9,CFG.lava.h,s[1]+.9,[.42,.4,.4],1,G.T_STEIN);m.top(s[0]-.6,s[1]-.6,s[0]+.6,s[1]+.6,CFG.lava.h+.01,[.5,.48,.47]);}});
    for(const x of[131,141])for(const z of[ZM1+.1,ZS-.1])m.box(null,x-.06,2,z-.06,x+.06,CFG.wallH,z+.06,[.25,.25,.28]);
    /* Raum 6 Kisten: Raster, Platten, Säulen */
    for(let c=0;c<KN;c++)for(let r=0;r<KN;r++)m.top(KX+2*c+.06,KZ+2*r+.06,KX+2*c+1.94,KZ+2*r+1.94,.03,(c+r)%2?[.58,.52,.44]:[.52,.47,.4]);
    for(const p of KPLATE){const x=KX+2*p[0],z=KZ+2*p[1];m.top(x+.15,z+.15,x+1.85,z+1.85,.05,GOLD);m.top(x+.4,z+.4,x+1.6,z+1.6,.06,[.85,.6,.15]);}
    for(const p of KPIL){const x=KX+2*p[0],z=KZ+2*p[1];blk(m,x+.05,z+.05,x+1.95,z+1.95,0,3,[.72,.7,.68]);}
    m.box(null,145.5,1,32.9,145.8,2.4,34.1,[.3,.28,.26]);
    /* Raum 7 Pendelhalle: Abgründe mit Geländer, rote Streifen */
    for(const p of PITS){m.top(p.x0,p.z0,p.x1,p.z1,.02,[.03,.03,.05]);
      for(const e of[[p.x0,p.z0,p.x1,p.z0+.15],[p.x0,p.z1-.15,p.x1,p.z1],[p.x0,p.z0,p.x0+.15,p.z1],[p.x1-.15,p.z0,p.x1,p.z1]]){m.box(null,e[0],1.0,e[1],e[2],1.12,e[3],[.35,.25,.15]);}
      for(let x=p.x0+.2;x<p.x1;x+=1.5)for(const z of[p.z0+.07,p.z1-.07])m.box(null,x-.05,0,z-.05,x+.05,1.05,z+.05,[.35,.25,.15]);
      for(let z=p.z0+.2;z<p.z1;z+=1.5)for(const x of[p.x0+.07,p.x1-.07])m.box(null,x-.05,0,z-.05,x+.05,1.05,z+.05,[.35,.25,.15]);}
    floor(m,{x0:151.5,x1:155.5,z0:9.5,z1:ZM0},[.5,.48,.46],[.44,.42,.4]);floor(m,{x0:145.5,x1:151.5,z0:9.5,z1:13.5},[.5,.48,.46],[.44,.42,.4]);
    for(const p of PEND){const A=CFG.pend.L*Math.sin(CFG.pend.amp)+.6;
      if(p.ax==='x'){m.top(p.c-A,p.p-.5,p.c+A,p.p+.5,.04,[.6,.12,.1]);m.box(null,151.4,CFG.wallH-.6,p.p-.2,155.6,CFG.wallH-.2,p.p+.2,[.3,.22,.14]);}
      else{m.top(p.p-.5,p.c-A,p.p+.5,p.c+A,.04,[.6,.12,.1]);m.box(null,p.p-.2,CFG.wallH-.6,9.4,p.p+.2,CFG.wallH-.2,13.6,[.3,.22,.14]);}}
    /* Raum 8 Spiegelsaal: Lichtfenster im Norden, Sockel, Kristall-Halter */
    {const x=MX+2*MIRS[0].c+1;m.box(null,x-.8,3,ZN-.02,x+.8,6.5,ZN+.06,[1.5,1.4,.9]);m.box(null,x-1,6.5,ZN,x+1,6.8,ZN+.15,GOLD);}
    for(const q of MIRS){const x=MX+2*q.c+1,z=MZ+2*q.r+1;m.box(null,x-.35,0,z-.35,x+.35,.6,z+.35,ST2);m.box(null,x-.45,0,z-.45,x+.45,.15,z+.45,STD);}
    m.box(null,XB[4]+.5,1.6,11,XB[4]+.75,2.6,12,[.4,.36,.32]);
    /* Raum 9 Wachstube */
    stand(m,STANDS[2][0],STANDS[2][1]);
    for(const p of[[113,14],[113,18]]){m.box(null,p[0]-.8,.9,p[1]-.5,p[0]+.8,1.05,p[1]+.5,WOOD);for(const q of[[-.7,-.4],[.7,-.4],[-.7,.4],[.7,.4]])m.box(null,p[0]+q[0]-.06,0,p[1]+q[1]-.06,p[0]+q[0]+.06,.9,p[1]+q[1]+.06,WOOD);
      m.box(null,p[0]-.2,1.05,p[1]-.15,p[0]+.1,1.3,p[1]+.15,[.75,.75,.8]);}
    for(const p of[[126.3,5.2],[126.3,6.4],[125.2,5.2]])m.box(null,p[0]-.45,0,p[1]-.45,p[0]+.45,1.1,p[1]+.45,[.5,.34,.18]);
    rack(m,119.5,ZM0-.5,'x');statue(m,124.5,17.5,-Math.PI*.75);
    /* Raum 10 Bröckelbrücke: Abgrund, Kanten, feste Platten */
    m.top(96.5,ZN,108.5,ZM0,.02,[.04,.03,.05]);
    blk(m,94.5,ZN,96.5,ZM0,-.3,CFG.crumble.h,[.55,.5,.46]);blk(m,108.5,ZN,110.5,ZM0,-.3,CFG.crumble.h,[.55,.5,.46]);
    for(const f of BFIX){const x=BX+2*f[0],z=BZ+2*f[1];m.box(null,x+.04,CFG.crumble.h-.35,z+.04,x+1.96,CFG.crumble.h,z+1.96,[.42,.4,.44],1,G.T_STEIN);
      for(const q of[[.3,.3],[1.7,.3],[.3,1.7],[1.7,1.7]])m.box(null,x+q[0]-.1,CFG.crumble.h,z+q[1]-.1,x+q[0]+.1,CFG.crumble.h+.05,z+q[1]+.1,GOLD);}
    /* Raum 11 Schatzkammer */
    carpet(m,78.5,8,92.5,15,[.45,.12,.4]);
    for(const p of[[79.5,17.5],[91.5,17.5],[79,10],[92,10]]){for(let k=0;k<5;k++){const s=.9-k*.17;m.box(null,p[0]-s,k*.22,p[1]-s,p[0]+s,k*.22+.22,p[1]+s,[1,.78,.2]);}}
    m.box(null,85.2,0,17,86.8,.9,18,WOOD);m.box(null,85.3,.9,17.1,86.7,1.0,17.9,[.85,.75,.4]);m.box(null,85.6,1.0,17.3,86.4,1.3,17.7,GOLD);for(const q of[85.65,85.95,86.25])m.box(null,q,1.3,17.4,q+.1,1.45,17.6,GOLD);
    banner(m,85.5,ZM0,0,-1,2.4,2.6,6.4,[.45,.12,.4],GOLD);
    /* Raum 12 Ehrenhalle */
    carpet(m,XB[0]-.5,12.9,XB[1]+.5,15.1);carpet(m,XB[1]-6,9.9,XB[1]+.5,13.1);
    for(const s of STANDS.slice(3))stand(m,s[0],s[1]);
    for(const x of[66,70,74]){statue(m,x,ZN+.9,0);statue(m,x,ZM0-.9,Math.PI);}
    banner(m,XB[0]+.5,9.5,1,0,1.8,2.4,6.4,BAN2,GOLD);banner(m,XB[0]+.5,18,1,0,1.8,2.4,6.4,BAN2,GOLD);
    /* Burghof: Wege und Brunnen */
    path(m,40.5,22,43.5,44.4);path(m,43.5,39.6,70.5,41.6);path(m,66.5,ZS+1,70.5,39.6);
    blk(m,WELL.x-1.6,WELL.z-1.6,WELL.x+1.6,WELL.z+1.6,0,1,[.75,.73,.7]);m.top(WELL.x-1.3,WELL.z-1.3,WELL.x+1.3,WELL.z+1.3,1.01,[.3,.55,.9],1,G.T_WASSER);
    m.box(null,WELL.x-.25,1,WELL.z-.25,WELL.x+.25,2.2,WELL.z+.25,[.8,.78,.74]);m.box(null,WELL.x-.6,2.2,WELL.z-.6,WELL.x+.6,2.4,WELL.z+.6,[.8,.78,.74]);
    for(const p of[[46,38.8],[58,38.8],[46,42.4],[58,42.4],[39.6,30],[44.4,30]]){m.box(null,p[0]-.1,0,p[1]-.1,p[0]+.1,2.6,p[1]+.1,[.25,.24,.26]);m.box(null,p[0]-.22,2.6,p[1]-.22,p[0]+.22,3,p[1]+.22,FL1);m.box(null,p[0]-.28,3,p[1]-.28,p[0]+.28,3.1,p[1]+.28,[.2,.2,.22]);}
    /* Thronsaal: Fackeln, buntes Fenster */
    for(const z of[6,12,18]){torch(m,29,z,1,0,3.8);if(z!==12)torch(m,55,z,-1,0,3.8);}
    for(let i=0;i<5;i++){const x=40+i*.8,c=[[.9,.2,.2],[.2,.4,.95],[1,.8,.2],[.25,.75,.3],[.6,.25,.8]][i];m.box(null,x+.04,5.4,3.01,x+.76,7.6,3.06,c);}
    m.box(null,39.8,7.6,3,44.2,7.8,3.1,GOLD);m.box(null,39.8,5.2,3,44.2,5.4,3.1,GOLD);
  }
  function stand(m,x,z){const h=CFG.archer.y;m.box(null,x-1,0,z-1,x+1,h,z+1,[.48,.32,.18]);m.top(x-.95,z-.95,x+.95,z+.95,h+.01,[.56,.4,.24]);for(const q of[[-1,-1],[1,-1],[-1,1],[1,1]])m.box(null,x+q[0]*.92-.08,h,z+q[1]*.92-.08,x+q[0]*.92+.08,h+1,z+q[1]*.92+.08,WOOD);}
  function path(m,x0,z0,x1,z1){for(let x=x0;x<x1-.01;x+=1)for(let z=z0;z<z1-.01;z+=1){const v=.86+.18*G.hash(Math.floor(x*2)+3,Math.floor(z*2)+11);m.top(x+.05,z+.05,Math.min(x1,x+1)-.05,Math.min(z1,z+1)-.05,.025,[1.02*v,.92*v,.78*v],1,G.T_STEIN);}}
  /* Schneemänner (mods/xmas.js) stellt der Weihnachts-Mod nach dem Palast auf: die im Palast wieder wegnehmen (vor dem Zeichnen) */
  function clearXmas(){
    try{const x=G.shared.xmas,dc=x&&x.deco;if(!dc||!Array.isArray(dc.snow))return;
      const inA=(px,pz)=>[CLEAR,CLEAR2].some(c=>px>c.x0&&px<c.x1&&pz>c.z0&&pz<c.z1);
      dc.snow=dc.snow.filter(q=>!inA(q.x,q.z));
      for(const s of dc.sol||[])if(inA((s.x0+s.x1)/2,(s.z0+s.z1)/2))s.dead=true;
    }catch(e){err(e);}
  }
  HOOK.stat.push((m,w,world)=>{if(world===IDX)try{clearXmas();drawPalast(m);}catch(e){err(e);}});

  /* ================= Zeichnen: bewegt ================= */
  const RIM=24,RC=[],RS=[];for(let i=0;i<RIM;i++){RC.push(Math.cos(i/RIM*6.2832));RS.push(Math.sin(i/RIM*6.2832));}
  function ring(mesh,x,y,z,r,q,h,c,al){for(let i=0;i<RIM;i++){const px=x+RC[i]*r,pz=z+RS[i]*r;mesh.box(null,px-q,y,pz-q,px+q,y+h,pz+q,c,al);}}
  function disc(mesh,x,y,z,r,c,al){const n=8,w=2*r/n;for(let i=0;i<n;i++){const dz=-r+w*(i+.5),hw=Math.sqrt(Math.max(0,r*r-dz*dz));mesh.box(null,x-hw,y,z+dz-w/2,x+hw,y+.03,z+dz+w/2,c,al);}}
  const GL=[[0,0,0],[0,0,0],[0,0,0]];
  function lit(i,c){const L=MOD.light,o=GL[i];o[0]=Math.min(1.8,c[0]/Math.max(.25,L[0]));o[1]=Math.min(1.8,c[1]/Math.max(.25,L[1]));o[2]=Math.min(1.8,c[2]/Math.max(.25,L[2]));return o;}
  const near=(x,z,r)=>hyp(x-P.x,z-P.z)<r||(G.CAMK&&G.CAMK.ov);
  function grate(dyn,d,lift){/* Fallgitter: hebt sich beim Öffnen */
    const y0=lift*4.6,y1=5.2,iron=[.24,.24,.27];if(y1-y0<.15)return;
    if(d.ax==='z'){const x=(d.x0+d.x1)/2;for(let z=d.z0+.25;z<d.z1;z+=.5)dyn.box(null,x-.06,y0,z-.06,x+.06,y1,z+.06,iron);for(let y=y0+.4;y<y1;y+=.8)dyn.box(null,x-.08,y,d.z0,x+.08,y+.1,d.z1,iron);
      dyn.box(null,x-.1,y0,d.z0,x+.1,y0+.15,d.z1,[.3,.3,.33]);}
    else{const z=(d.z0+d.z1)/2;for(let x=d.x0+.25;x<d.x1;x+=.5)dyn.box(null,x-.06,y0,z-.06,x+.06,y1,z+.06,iron);for(let y=y0+.4;y<y1;y+=.8)dyn.box(null,d.x0,y,z-.08,d.x1,y+.1,z+.08,iron);
      dyn.box(null,d.x0,y0,z-.1,d.x1,y0+.15,z+.1,[.3,.3,.33]);}
  }
  HOOK.render.push((dyn,dynT)=>{
    if(!R||!here())return;
    const t=G.time,blink=Math.sin(t*14)>0,d=data();
    /* Tore */
    if(near(ENT.cx,ENT.cz,60))grate(dyn,ENT,R.entA);
    DOORS.forEach((dd,k)=>{if(R.doorA[k]<1&&near(dd.cx,dd.cz,60))grate(dyn,dd,R.doorA[k]);});
    /* Fackeln flackern (nur nahe) */
    /* Stachelgang */
    if(near(85.5,28,40))for(let c=0;c<5;c++){const s=SPK[c],st=spikeState(c,t);
      if(st===1){dynT.box(null,s.x0,.05,ZM1,s.x1,.09,ZS,lit(0,blink?[1,.15,.1]:[.6,.05,.04]),.55);for(let z=ZM1+.5;z<ZS;z+=1)for(const x of[s.x0+.4,s.x1-.4])dyn.box(null,x-.07,0,z-.07,x+.07,.22,z+.07,[.75,.75,.8]);}
      else if(st===2){const u=((t+s.ph)%CFG.spike.per+CFG.spike.per)%CFG.spike.per,h=Math.min(1,u*8)*1.1;
        for(let z=ZM1+.5;z<ZS;z+=1)for(const x of[s.x0+.4,s.x1-.4]){dyn.box(null,x-.12,0,z-.12,x+.12,h*.7,z+.12,[.7,.72,.78]);dyn.box(null,x-.05,h*.7,z-.05,x+.05,h,z+.05,[.9,.92,.98]);}}}
    /* Hebel */
    if(near(103,24,40)){const hl=hintTarget(2);LEV.forEach((l,i)=>{const down=d.done[2]||PZ.lev.includes(i),a=down?.9:-.9,mm=M.mul(M.tr(l.x,1.3,ZM1+.25),M.rx(a));
      dyn.box(mm,-.06,0,-.06,.06,.85,.06,[.3,.3,.32]);dyn.box(mm,-.13,.8,-.13,.13,1.05,.13,l.c);
      const on=down||hl===i&&blink;dyn.box(null,l.x-.25,5.6,ZM1+.05,l.x+.25,6.1,ZM1+.4,on?lit(1,[l.c[0]*1.6+.2,l.c[1]*1.6+.2,l.c[2]*1.6+.2]):[.15,.15,.15]);});}
    /* Lava: Wackel-Steine und Blasen */
    if(near(136.5,28,40)){STONES.forEach((s,i)=>{if(WOBBLE[i]===undefined)return;const u=stoneUp(i),sh=u===.5?Math.sin(t*40)*.06:0,y=u===0?-.3:CFG.lava.h;
        dyn.box(null,s[0]-.9+sh,-.4,s[1]-.9,s[0]+.9+sh,y,s[1]+.9,u===1?[.42,.4,.4]:u===.5?lit(0,[.9,.45,.2]):[.3,.15,.1],1,G.T_STEIN);
        for(let k=0;k<3;k++)dyn.top(s[0]-.7+k*.5,s[1]-.2+(k%2)*.3,s[0]-.4+k*.5,s[1]-.15+(k%2)*.3,y+.01,[.15,.12,.12]);});
      if(Math.random()<.25)G.puff(rnd(LAVA.x0,LAVA.x1),.1,rnd(LAVA.z0,LAVA.z1),[1,.5,.1],1);}
    /* Kisten */
    if(near(153.5,28,40)){const hl=hintTarget(5);
      for(let i=0;i<2;i++){const a=PZ.crA[i],x=KX+2*a[0]+1,z=KZ+2*a[1]+1,on=KPLATE.some(p=>p[0]===PZ.cr[i][0]&&p[1]===PZ.cr[i][1]),bl=hl&&hl[0]===i&&blink;
        const c=bl?lit(0,[1,.85,.3]):on?[.75,.6,.25]:[.56,.38,.2];
        dyn.box(null,x-.85,0,z-.85,x+.85,1.6,z+.85,c);dyn.box(null,x-.9,1.4,z-.9,x+.9,1.6,z+.9,[.35,.22,.1]);dyn.box(null,x-.9,0,z-.9,x+.9,.2,z+.9,[.35,.22,.1]);
        dyn.box(null,x-.88,.2,z-.08,x+.88,1.4,z+.08,[.4,.26,.12]);dyn.box(null,x-.08,.2,z-.88,x+.08,1.4,z+.88,[.4,.26,.12]);
        if(hl&&hl[0]===i){const ax=x+hl[1]*1.6,az=z+hl[2]*1.6;for(let k=0;k<3;k++){const q=.5-k*.15;dynT.box(null,ax+hl[1]*k*.35-q*(hl[2]?1:.3),.06,az+hl[2]*k*.35-q*(hl[1]?1:.3),ax+hl[1]*k*.35+q*(hl[2]?1:.3),.1,az+hl[2]*k*.35+q*(hl[1]?1:.3),lit(1,[1,.9,.2]),.8);}}}
      for(const p of KPLATE){const on=PZ.cr.some(c=>c[0]===p[0]&&c[1]===p[1]);if(on)dynT.box(null,KX+2*p[0]+.1,.07,KZ+2*p[1]+.1,KX+2*p[0]+1.9,.1,KZ+2*p[1]+1.9,lit(2,[1,.9,.3]),.5);}}
    /* Pendel */
    if(near(152,13,40))for(const p of PEND){const s=pendS(p,t),c=CFG.pend,ang=Math.asin(clamp(s/c.L,-1,1)),py=CFG.wallH-.4;
      const mm=p.ax==='x'?M.mul(M.tr(p.c,py,p.p),M.rz(-ang)):M.mul(M.tr(p.p,py,p.c),M.rx(ang));
      dyn.box(mm,-.06,-c.L+1.2,-.06,.06,0,.06,[.3,.3,.33]);
      if(p.ax==='x'){dyn.box(mm,-.75,-c.L+.3,-.08,.75,-c.L+1.4,.08,[.78,.8,.86]);dyn.box(mm,-.85,-c.L+.25,-.04,.85,-c.L+.45,.04,[.95,.95,1]);}
      else{dyn.box(mm,-.08,-c.L+.3,-.75,.08,-c.L+1.4,.75,[.78,.8,.86]);dyn.box(mm,-.04,-c.L+.25,-.85,.04,-c.L+.45,.85,[.95,.95,1]);}}
    /* Spiegel und Lichtstrahl */
    if(near(136.5,12,40)){const hl=hintTarget(7);
      MIRS.forEach((q,i)=>{const x=MX+2*q.c+1,z=MZ+2*q.r+1,a=PZ.mi[i]===0?Math.PI/4:-Math.PI/4,mm=M.mul(M.tr(x,.6,z),M.ry(a)),bl=hl===i&&blink;
        dyn.box(mm,-.75,0,-.06,.75,1.5,.06,bl?lit(0,[1,.9,.3]):[.55,.42,.2]);dyn.box(mm,-.65,.1,-.08,.65,1.4,.08,lit(1,[.78,.88,1]));});
      const b=beam(),bc=lit(2,[1.6,1.5,.8]);
      for(let k=0;k<b.pts.length-1;k++){const p0=b.pts[k],p1=b.pts[k+1];dynT.box(null,Math.min(p0[0],p1[0])-.1,1.15,Math.min(p0[1],p1[1])-.1,Math.max(p0[0],p1[0])+.1,1.35,Math.max(p0[1],p1[1])+.1,bc,.75);}
      const on=b.hit||d.done[7],cy=2.1+Math.sin(t*2)*.05;dyn.box(M.mul(M.tr(XB[4]+.6,cy,11.5),M.ry(t)),-.3,-.45,-.3,.3,.45,.3,on?lit(0,[.6,1.6,1.8]):[.3,.5,.6]);}
    /* Bröckelbrücke */
    if(near(102.5,12,40)){const H=CFG.crumble.h;
      for(let r=0;r<BR;r++)for(let c=0;c<BC;c++){if(isHole(c,r)||isFix(c,r))continue;const tl=R.tiles[c+r*BC],x=BX+2*c,z=BZ+2*r;
        if(tl.st===2){const f=tl.fall||0;if(f<1.2)dyn.box(null,x+.1,H-.35-f*f*9,z+.1,x+1.9,H-f*f*9,z+1.9,[.5,.45,.4]);continue;}
        const sh=tl.st===1?Math.sin(t*50+c)*.05:0,col=tl.st===1?[.62,.5,.4]:[.58,.53,.48];
        dyn.box(null,x+.05+sh,H-.35,z+.05,x+1.95+sh,H,z+1.95,col);
        dyn.top(x+.4,z+.9,x+1.6,z+1.0,H+.01,[.25,.2,.18]);if(tl.st===1){dyn.top(x+.9,z+.3,x+1.0,z+1.7,H+.012,[.15,.1,.1]);dyn.top(x+.3,z+.4,x+.9,z+.5,H+.012,[.15,.1,.1]);}}}
    /* Truhen */
    if(near(85.5,8,40))CHESTS.forEach((c,i)=>{const open=d.chest[i],x=c[0],z=c[1];
      dyn.box(null,x-.75,0,z-.5,x+.75,.75,z+.5,[.5,.3,.14]);dyn.box(null,x-.78,.1,z-.52,x+.78,.2,z+.52,GOLD);dyn.box(null,x-.78,.6,z-.52,x+.78,.7,z+.52,GOLD);
      const mm=M.mul(M.tr(x,.75,z-.5),M.rx(open?-1.9:0));dyn.box(mm,-.75,0,0,.75,.35,1,[.55,.33,.16]);dyn.box(mm,-.1,.05,.95,.1,.3,1.05,GOLD);
      if(open){dyn.box(null,x-.6,.6,z-.35,x+.6,.72,z+.35,lit(0,[1.3,1,.3]));}else if(blink&&Math.sin(t*3+i)>.6)G.puff(x+rnd(-.5,.5),1,z+.5,[1,.9,.4],1);});
    /* Ritter-Kolben und Bogen-Linien */
    for(const z of G.zombies){if(z.dead||z.dying>0)continue;const k=z.t.k;
      if(k==='CH'||k==='CHC'){const s=z.t.size||1,h=z.hk,base=M.mul(M.tr(z.x,z.y,z.z),M.ry(z.yaw));
        let a=-.5;if(h&&h.st===1)a=-.5-2.2*(1-h.t/heavyCfg(z).wind);else if(h&&h.st===2)a=1.25;
        const mm=M.mul(M.mul(base,M.tr(.42*s,1.35*s,.3*s)),M.rx(-a));
        dyn.box(mm,-.06*s,-.1*s,-.06*s,.06*s,1.5*s,.06*s,[.4,.3,.2]);dyn.box(mm,-.22*s,1.3*s,-.22*s,.22*s,1.8*s,.22*s,k==='CHC'?[.85,.65,.2]:[.45,.45,.5]);
        for(const q of[[-1,0],[1,0],[0,-1],[0,1]])dyn.box(mm,(q[0]*.26-.05)*s,1.48*s,(q[1]*.26-.05)*s,(q[0]*.26+.05)*s,1.62*s,(q[1]*.26+.05)*s,[.8,.8,.85]);}
      if(z.ar&&z.ar.st===1){const a=z.ar,sy=CFG.archer.y+1.5,n=12,c=lit(0,blink?[1,.2,.1]:[.7,.1,.05]);
        for(let i=1;i<n;i++){const f=i/n,x=a.x+(a.tx-a.x)*f,zz=a.z+(a.tz-a.z)*f,y=sy+(1.1-sy)*f;dynT.box(null,x-.05,y-.05,zz-.05,x+.05,y+.05,zz+.05,c,.7);}
        dynT.box(null,a.tx-.4,.05,a.tz-.4,a.tx+.4,.09,a.tz+.4,c,.5);}}
    for(const a of arrows){const l=hyp(a.vx,a.vy,a.vz)||1,ux=a.vx/l,uy=a.vy/l,uz=a.vz/l;for(let k=0;k<4;k++){const x=a.x-ux*k*.2,y=a.y-uy*k*.2,z=a.z-uz*k*.2;dyn.box(null,x-.04,y-.04,z-.04,x+.04,y+.04,z+.04,k?[.45,.3,.15]:[.85,.85,.9]);}}
    for(const q of zones){if(q.warn>0){const k=1-q.warn/q.tt;disc(dynT,q.x,.05,q.z,q.r,lit(0,blink?[1,.15,.1]:[.6,.05,.04]),.35);disc(dynT,q.x,.08,q.z,q.r*k,lit(1,[1,.3,.2]),.45);ring(dyn,q.x,.02,q.z,q.r,.08,.12,blink?[1,.2,.1]:[.3,.1,.1]);}
      else ring(dyn,q.x,.05,q.z,q.r*(1-q.act/.25)+.3,.18,.3,[.6,.5,.35]);}
  });
  HOOK.mini.push((c,w)=>{
    if(!here())return;const d=data();
    c.fillStyle='#5a5560';c.fillRect(w(PAL.x0),w(PAL.z0),w(PAL.x1-PAL.x0),w(PAL.z1-PAL.z0));
    for(const r of ROOMS){c.fillStyle=d.done[r.i]?'#8fae6a':r.kind==='trap'?'#b0624a':r.kind==='puzzle'?'#6a86b8':r.kind==='fight'?'#a5745a':'#c9a640';c.fillRect(w(r.x0),w(r.z0),w(r.x1-r.x0),w(r.z1-r.z0));}
    c.fillStyle=entOpen()?'#c9b48a':'#3a2a1a';c.fillRect(w(ENT.x0),w(ENT.z0),w(4),Math.max(1.5,w(1)));
  });

  /* ================= Ziele, Erfolge ================= */
  function goal(){
    try{
      if(!here()||!R)return null;const d=data();
      if(!entOpen())return{txt:'Besiege erst die vier Turmwachen, dann geht das Palasttor auf',x:ENT.cx,z:ENT.cz+2};
      const k=d.done.findIndex(v=>!v);
      if(k<0||throneOpen())return{txt:'Geh in den Thronsaal',x:42,z:14};
      const r=ROOMS[k],what={fight:'Besiege alle Ritter',trap:'Komm heil hindurch',puzzle:'Löse das Rätsel',treasure:'Öffne die Truhen'}[r.kind];
      if(R.room<0||R.room<k&&!inR(k,P.x,P.z))return{txt:'Palast Raum '+(k+1)+' von 12: '+r.name,x:k===0?ENT.cx:r.cx,z:k===0?ENT.cz+1.5:r.cz};
      return{txt:'Palast Raum '+(k+1)+' von 12: '+r.name+'. '+what,x:r.cx,z:r.cz};
    }catch(e){return null;}
  }
  if(G.achDef){
    G.achDef('palast_all','Palast-Held','Schaffe alle zwölf Räume im Palast von Schloss Berzom',()=>allDone(),4);
    G.achDef('palast_raetsel','Rätselmeister','Löse alle drei Rätsel im Palast',()=>{const d=data();return!!(d.done[2]&&d.done[5]&&d.done[7]);},3);
    G.achDef('palast_ritter','Ritterschreck','Besiege 10 Zombie-Ritter',()=>(data().knights|0)>=10,3);
  }

  /* ================= Schnittstelle ================= */
  G.shared.palast={
    CFG,ROOMS,DOORS,ENT,PAL,SPK,LEV,ORDER,STONES,LAVA,PEND,MIRS,KPLATE,KPIL,KSTART,KX,KZ,MX,MZ,BX,BZ,BC,BR,CHESTS,FIGHT,STANDS,WALLS,
    data,throneOpen,entOpen,doorOpen,allDone,goal,solveAll,replay,closeBox,beam,solveCrates,
    get R(){return R;},get PZ(){return PZ;},get arrows(){return arrows;},get zones(){return zones;},get modal(){return boxOpen;},
    act,doAct,hint,hintTarget,spikeState,stoneUp,pendS,openChest,spawnRoom(i){return R?spawnRoom(i):null;},
    tiles(){return R&&R.tiles;},roomAt(x,z){for(const r of ROOMS)if(x>r.x0&&x<r.x1&&z>r.z0&&z<r.z1)return r.i;return -1;},sync,
    get warn(){return warnEl.hidden?'':warnEl.textContent;}
  };
});
