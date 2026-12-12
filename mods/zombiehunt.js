/* Zombiehunt (Idee des Erfinders, Fotos 17866, 17867, 17872, 17873 vom 9.12.) als Party-Spiel Nr. 32: Jäger gegen Entkommer.
   - Runde 30 Minuten. Karte nach der Zeichnung: Dorf mit Gebäuden und Shop oben links, Straßen mit Kreisel, Felder unten links, Wasser rechts.
   - Immer 8 Rollen: bis 4 Entkommer (S1 bis S4) gegen bis 4 Jäger (H1 bis H4). Jeder echte Spieler wählt in der Anleitung „Entkommer (gejagt)“,
     „Jäger“ oder „Zufall“ (gemerkt, Standard Entkommer; Wunsch des Vaters 11.12.), die übrigen Plätze sind Bots (allein: 7 Bots).
     Gegner-Bots nach G.shared.diff (leicht ist Standard), Helfer-Bots im eigenen Team mittel.
   - Alle 2 Minuten bekommen die Jäger den Standort der Entkommer, alle 3 Minuten bekommen die Entkommer den Standort von allen (Pings).
   - Jäger machen 100 Schaden. Wer erwischt wird, kann zuschauen oder aufhören. Entkommer gewinnen, wenn bei Ablauf noch einer frei ist.
   - 4 Balken (Leben, Ausdauer, Hunger, Durst, je 100/100), Verbrauch und eigenes Level genau nach Foto 17866, Shop genau nach Foto 17867.
   - Wunsch des Vaters (9.12.): Joker, Tipps, Pings „was halt dazu gehört“. Eigene Ideen dafür sind als Vorschlag markiert.
   Technik: eigene Hochebene über der Party-Insel (Höhe Y0, ganze Welt 192 mal 80), wird nur während des Spiels gebaut und gezeichnet.
   Der Gastgeber rechnet (Bots, Balken, Treffer, Pings), Gäste schicken nur Eingaben. Alle Zahlen, die nicht vom Erfinder sind, stehen als
   „Vorschlag“ in CFG. Für Tests: G.shared.zombiehunt (ganz unten), Schnell-Schalter G.shared.zombiehunt.quick = true (Runde 3 Minuten). */
MVZ.mod('zombiehunt',function(G){
  'use strict';
  const {HOOK,M,P}=G,SH=G.shared,hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd;
  const err=e=>console.error('Mod-Fehler',e);
  const PT=SH.party;if(!PT){console.warn('zombiehunt: Party-Insel fehlt');return;}

  /* ================= Werte ================= */
  const CFG={
    /* Erfinder (Fotos 17866, 17867, 17872) */
    TIME:1800,NA:8,TEAM:4,PING_H:120,PING_E:180,HIT:100,BAR:100,
    RUN:{A:-2,D:-1,H:-.25},SIT:{A:1,D:.05,H:0},WALK:{A:-.25,D:-.15,H:-.125},JUMP:{A:-5,D:-2,H:-2.5},
    LVUP:{H:1,L:5,D:2,A:1},XP_FIRST:100,XP_STEP:25,XP_BONUS:50,
    /* Vorschlag */
    IDLE:{A:.5,D:-.05,H:-.05},   // Stehen ohne Sitzen
    STARVE:1,                    // Leben pro s, wenn Hunger oder Durst leer ist (je Balken)
    REGEN:.1,                    // Leben pro s, wenn Hunger und Durst über der Hälfte sind
    XP_MIN:60,                   // XP pro Minute im Spiel
    XP_CATCH:100,COIN_CATCH:100, // Jäger: für jeden Fang
    COIN_START:30,COIN_MIN:10,   // Spiel-Münzen am Anfang und pro Minute
    COIN_N:10,COIN_V:15,COIN_RE:20,   // Münzen am Boden: so viele gleichzeitig, Wert, neue alle 20 s
    COIN_PING:20,                // Entkommer, die bei einem Jäger-Ping noch frei sind
    HEAD:30,                     // Vorsprung: so lange bleiben die Jäger in ihrer Hütte
    HCD:1,HRANGE:2.4,BRANGE:1.45,INV:1.5,   // Jäger-Schlag: Pause, Reichweite (Spieler / Bot), danach Schutz
    STUN:15,STUN_L:30,           // Jäger mit leerem Leben: erschöpft, danach so viel Leben
    PING_SHOW:25,                // Säule in der Welt so lange
    PING_H5:60,PING_E5:90,       // in den letzten 5 Minuten öfter
    TIP:70,NEAR:14,              // Funk-Tipp alle 70 s, Warnung, wenn ein Jäger näher als 14 ist
    CRATES:[.2,.43,.66,.86],     // Joker-Kisten landen nach so viel der Runde
    DRINK:10,DRINK_CD:.5,FLASK:3,FLASK_D:10,   // Trinken am Wasser, Flasche: 3 Schlucke zu je 10 Durst
    WATER_SP:.5,RUN_SP:7.2,WALK_SP:4.6,   // Tempo im Wasser (mal), Rennen, Gehen
    /* 12.12. (Fehlerbericht des Vaters „Bugs, wenn man ins Wasser fällt“): Wasser der Hochebene ist flaches Wasser zum Waten.
       WATER_D: so tief steht man im Wasser (Vorschlag, höchstens 0,6, damit man über jedes Ufer wieder herauskommt).
       FALL: wer tiefer als so viel unter die Hochebene fällt oder außerhalb des Spielfelds landet, kommt an eine sichere Stelle zurück. */
    WATER_D:.6,FALL:2.5,
    STACK:9,                     // so viel von einer Sache im Inventar
    WIN:50000,LOSE:10000,DAY_FULL:3,LATER:.2,QUICK_REW:.1,XP_REAL:.02,XP_REAL_MAX:.4,   // echte Belohnung (an der Tasche vorbei, wie flucht.js)
    QUICK:.1,                    // Schnell-Schalter: alle Zeiten mal 0,1 (Runde 3 Minuten)
    /* Joker (je einmal pro Runde) */
    JK:{tn:{t:12,name:'Tarnen',txt:'12 s fast unsichtbar, nicht im Ping'},pu:{t:15,name:'Puste',txt:'15 s rennen ohne Ausdauer'},
        lv:{t:60,name:'Lockvogel',txt:'Falsche Figur und falscher Ping'},fa:{t:180,name:'Falle',txt:'Jäger bleibt 4 s stecken'},
        kp:{t:12,name:'Kompass',txt:'12 s Pfeil zum nächsten Entkommer'},sp:{t:20,name:'Spürhund',txt:'20 s Fußspuren sehen'},
        nz:{t:5,name:'Netz',txt:'Entkommer vor dir 5 s langsam'},
        /* Etappe A (11.12., Vater): diese Joker gibt es nur in Verstecken auf der Karte oder in Joker-Kisten */
        ja:{t:8,name:'Alle Jäger',txt:'8 s alle Jäger sehen'},ns:{t:10,name:'Keine Spur',txt:'10 s keine Spur und kein Geräusch'},
        la:{t:8,name:'Alle Läufer',txt:'8 s alle Entkommer sehen'}},
    TRAP_T:4,NET_R:8,NET_SLOW:.5,DECOY_R:1.4,
    /* ===== Etappe A (11.12., Wünsche des Vaters): Geräusche, versteckte Joker, Sachen, Geist. Alles Vorschlag ===== */
    SNEAK_SP:.5,                 // Schleichen: halbes Tempo (Taste X oder Knopf „Schleichen“)
    SNEAK:{A:-.1,D:-.1,H:-.08},  // Verbrauch beim Schleichen je s (weniger als Gehen)
    /* Lautstärke 0 still (stehen, sitzen), 1 leise (schleichen), 2 mittel (gehen), 3 laut (rennen, springen, Wasser).
       HEAR: so weit hört ein Jäger das, GAP: so oft macht es ein Geräusch (s), JIT: so ungenau ist der Ring (nicht genau die Person) */
    NOISE:{HEAR:[0,3,8,14],GAP:[0,1.4,.9,.45],JIT:[0,1,1.5,2],SHOW:1.6},
    HJ:{N:5,RE:45,R:1.4,GLINT:7,GAP:14},   // versteckte Joker: so viele liegen gleichzeitig, neuer nach 45 s, Aufheben, Glitzern erst ab 7 m, Abstand untereinander
    IT:{N:7,RE:25,R:1.3,SLOTS:3},          // Sachen am Boden: so viele, neue alle 25 s, Aufheben, Plätze in der Tasche
    /* Sachen: who = wer sie aufheben kann (S Entkommer, H Jäger) */
    ITEMS:{tt:{name:'Tempo-Trank',short:'Tempo',t:6,sp:1.35,spH:1.15,who:'SH',   // spH: Jäger sind sonst zu schnell
      col:'#ff7ad9',txt:'6 s schneller'},
      rb:{name:'Rauchbombe',short:'Rauch',t:8,r:3.6,who:'SH',col:'#9aa0aa',txt:'Nebel: 8 s sieht dich keiner'},
      kd:{name:'Köder',short:'Köder',t:10,d:6,gap:.8,who:'S',col:'#ffb000',txt:'Macht 10 s Lärm und lockt Jäger'},
      fg:{name:'Fernglas',short:'Fernglas',t:8,cone:.62,r:45,zoom:1.6,who:'SH',col:'#5ad0c8',txt:'8 s weit sehen, auch durch Wände'},
      ts:{name:'Türschloss',short:'Tür zu',t:8,r:3.2,who:'S',col:'#c07a3a',txt:'Haustür 8 s zu für Jäger'}},
    /* Geist: wer erwischt ist, kann schweben und alle 30 s „Buh!“ machen (Jäger in 7 m 2 s langsam, Bild kurz trüb) */
    GHOST:{Y:5.4,EDGE:4,CD:30,R:7,T:2,SLOW:.5},
    /* Rollenwahl (Wunsch des Vaters 11.12.: „Das muss auch andersrum funktionieren“) */
    PICK_T:15,                   // so lange (s) dauert die Anleitung mit der Rollenwahl mindestens
    /* ===== Etappe B und C (11.12., Wünsche des Vaters). Alles Vorschlag ===== */
    SLAM:{T:3,CD:20,R:2.6},      // Tür zuschlagen (nur Entkommer): 3 s zu für Jäger, dann 20 s warten, so nah an der Tür
    TRAPS:{T:60,CD:25,R:2},      // Fallen-Plätze der Karte: Entkommer stellen die Falle (hält 60 s), danach 25 s Pause an diesem Platz
    HIDE_NEAR:4,HIDE_HALF:2.2,   // im Versteck: weiter als 4 m unsichtbar, ab 2,2 m halb durchsichtig, ganz nah normal
    /* Kurze Runden: 4 Runden zu 4 Minuten, nach jeder Runde tauschen die Rollen (jeder ist 2-mal Entkommer). Wertung: Zeit als Entkommer */
    SR:{N:4,T:240,HEAD:15,PING_H:60,PING_E:75,PAUSE:9,CRATES:[.35,.7],HB:[.88,.97,.98]},
    BADGE_COIN:5000,             // jedes neue Abzeichen: so viele Münzen (an der Tasche vorbei)
    SR_WIN:30000,SR_LOSE:6000,   // Belohnung Kurze Runden (Sieger / sonst), wie bisher 3-mal am Tag voll
    /* Helfer-Bots im Team der echten Spieler: immer gleich stark (mittel). Die Gegner-Bots folgen der Gegner-Stufe (HB, EB) */
    HELP:{S:{walk:4,run:6,sight:13,think:.8,good:.6,jk:.6,smart:.8,mem:5},H:{walk:4.2,run:5.8,sight:13,think:.8,ping:.8,jk:.6,hear:.6}},
    /* Bots nach Gegner-Stufe leicht / mittel / schwer */
    /* Jäger-Bots eingestellt mit der Bot-Simulation (G.shared.zombiehunt.sim): Entkommer gewinnen auf leicht etwa 7 von 10, mittel etwa die Hälfte, schwer etwa 3 von 10.
       Neu eingestellt am 11.12. (Etappe A): Jäger hören jetzt Geräusche (hear = mal NOISE.HEAR) und nutzen Sachen, dafür etwas langsamer */
    HB:[{walk:3.45,run:4.85,sight:10,think:1.16,ping:.6,jk:.3,hear:.32},{walk:3.65,run:5.08,sight:10.8,think:1.02,ping:.64,jk:.48,hear:.49},{walk:3.73,run:5.11,sight:11.5,think:.9,ping:.7,jk:.6,hear:.7}],
    EB:[{walk:3.6,run:5.4,sight:10,think:1.1,good:.3,jk:.3,smart:.4,mem:3},{walk:4.1,run:6.2,sight:14,think:.7,good:.7,jk:.7,smart:.95,mem:6},{walk:4.4,run:6.8,sight:17,think:.5,good:.9,jk:.9,smart:1,mem:9}]
  };
  /* Shop (Erfinder, Foto 17867): [Leben, Hunger, Ausdauer, Durst] */
  const FOOD=[{id:'ap',name:'Apfel',cost:10,e:[10,10,2,5],col:'#e0453c'},{id:'mu',name:'Müll',cost:0,e:[-5,2,0,-2],col:'#7d7790'},
    {id:'br',name:'Brot',cost:50,e:[20,5,2,5],col:'#c9873a'},{id:'ka',name:'Kartoffel',cost:100,e:[15,35,10,1],col:'#b89a5a'},
    {id:'fs',name:'Fleischsuppe',short:'Suppe',cost:155,e:[50,75,15,75],col:'#b5483c'},{id:'wa',name:'Wasser',cost:25,e:[0,0,3,15],col:'#3f8fe0'}];
  const SLOTS=['fl','ap','mu','br','ka','fs','wa','hy'];   // Inventar (Taste 1 bis 8): Flasche, Essen, Handy
  /* Joker: die ersten (JK_S0, JK_H0) hat man ab Start je einmal, die anderen findet man versteckt auf der Karte oder in Joker-Kisten */
  const JK_S=['tn','pu','lv','fa','ja','ns'],JK_H=['kp','sp','nz','la'],JK_S0=JK_S.slice(0,4),JK_H0=JK_H.slice(0,3);
  const JK_KEY=['KeyJ','KeyK','KeyL','Semicolon','Quote','BracketLeft'],JK_KN=['J','K','L','Ö','Ä','Ü'];
  const IT_IDS=Object.keys(CFG.ITEMS),IT_KEY=['Digit9','Digit0','Minus'],IT_KN=['9','0','ß'];
  const DK=t=>{try{return SH.diff?SH.diff.k(t):t[0];}catch(e){return t[0];}};

  /* ================= Karten (1 Block je Feld, ganze Welt 192 mal 80, auf Höhe Y0) =================
     Etappe B (11.12., Wunsch des Vaters): mehrere Karten. Jede Karte füllt dasselbe Gitter (GRID, HID, HGT, HOUSES) und gibt ihre Orte
     zurück (Shop, Jäger-Hütte, Bank, Starts, Fallen-Plätze, eigene Verstecke, Namen der Gegenden). Wege, Verstecke, Joker, Sachen,
     Türen und Fallen kommen nur aus diesen Daten. Das Dorf steht hier, Wald, Stadt und Burg in mods/zombiehunt2.js (addMap). */
  const GW=G.WX||192,GH=G.WZ||80,Y0=20;
  const K={GR:0,RD:1,PV:2,SO:3,WA:4,WL:5,FL:6,DR:7,TR:8,HE:9,IS:10,CT:11,BU:12,SA:13,CO:14,CR:15,FO:16,
    /* Etappe B: KI Kiste und FS Fass (Versteck, begehbar), BX Kistenstapel, CN Container, MW Burgmauer, BR Brücke, ST Treppe,
       PL Plattform auf Stelzen (Hochsitz, Baumhaus), TW Turm (oben begehbar), TK dicker Stamm, LG liegender Baumstamm, GA Tor-Durchgang */
    KI:17,FS:18,BX:19,CN:20,MW:21,BR:22,ST:23,PL:24,TW:25,TK:26,LG:27,GA:28};
  const NN=GW*GH,GRID=new Uint8Array(NN),HID=new Int8Array(NN).fill(-1),HGT=new Float32Array(NN),GND=new Uint8Array(NN);   // HGT: Boden höher (Treppe, Turm), GND: Boden unter Dingen
  const gi=(x,z)=>z*GW+x,inG=(x,z)=>x>=0&&z>=0&&x<GW&&z<GH;
  const cellAt=(x,z)=>{x=Math.floor(x);z=Math.floor(z);return inG(x,z)?GRID[gi(x,z)]:K.HE;};
  const hAt=(x,z)=>{x=Math.floor(x);z=Math.floor(z);return inG(x,z)?HGT[gi(x,z)]:0;};
  const KN=Object.keys(K).length,mkK=l=>{const a=new Uint8Array(KN+4);for(const k of l)a[k]=1;return a;};
  const SOLIDK=mkK([K.WL,K.TR,K.HE,K.CT,K.FO,K.BX,K.CN,K.MW,K.TK,K.LG]);   // Bots gehen da nicht durch
  const SOLID={has:k=>!!SOLIDK[k]};
  const LOSB=mkK([K.WL,K.HE,K.CN,K.MW]);    // versperrt die Sicht
  const HIDEK=mkK([K.BU,K.CO,K.KI,K.FS]);   // Versteck: Gegner sehen dich nur aus der Nähe
  const OBJK=mkK([K.KI,K.FS,K.BX,K.CN,K.TK,K.LG,K.PL,K.ST,K.TW,K.TR,K.BU]);   // Dinge, unter denen ein eigener Boden liegt (GND)
  const AREA={x0:3,z0:3,x1:189,z1:77};
  const HOUSES=[];   // {x0,z0,x1,z1,door,col,roof,shop,hut,dc} oder Tor {gate:true,dc}
  let seed=9122;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  function fill(x0,z0,x1,z1,k,only){for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++)if(inG(x,z)&&(only==null||GRID[gi(x,z)]===only))GRID[gi(x,z)]=k;}
  function house(x0,z0,x1,z1,door,o){const h=Object.assign({x0,z0,x1,z1,door,col:[.86,.74,.56],roof:[.62,.25,.2]},o||{}),id=HOUSES.length;HOUSES.push(h);
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){const e=x===x0||x===x1||z===z0||z===z1;GRID[gi(x,z)]=e?K.WL:K.FL;HID[gi(x,z)]=id;}
    const mx=Math.floor((x0+x1)/2),mz=Math.floor((z0+z1)/2);let d=[];
    if(door==='S')d=[[mx,z1],[mx+1,z1]];else if(door==='N')d=[[mx,z0],[mx+1,z0]];else if(door==='E')d=[[x1,mz],[x1,mz+1]];else d=[[x0,mz],[x0,mz+1]];
    if(h.dx!=null||h.dz!=null){const ox=h.dx!=null?h.dx:mx,oz=h.dz!=null?h.dz:mz;d=door==='S'||door==='N'?[[ox,door==='S'?z1:z0],[ox+1,door==='S'?z1:z0]]:[[door==='E'?x1:x0,oz],[door==='E'?x1:x0,oz+1]];}
    for(const q of d)GRID[gi(q[0],q[1])]=K.DR;h.dc=d;
    /* Weg vor der Tür */
    if(!h.noPath)for(const q of d){const ox=door==='E'?1:door==='W'?-1:0,oz=door==='S'?1:door==='N'?-1:0;for(let k=1;k<=2;k++){const x=q[0]+ox*k,z=q[1]+oz*k;if(inG(x,z)&&GRID[gi(x,z)]===K.GR)GRID[gi(x,z)]=h.path!=null?h.path:K.PV;}}
    return h;}
  function ell(cx,cz,rx,rz,k,f){for(let z=Math.floor(cz-rz*f-1);z<=cz+rz*f+1;z++)for(let x=Math.floor(cx-rx*f-1);x<=cx+rx*f+1;x++){if(!inG(x,z))continue;
    const v=((x+.5-cx)/rx)**2+((z+.5-cz)/rz)**2;if(v<=f*f){const c=GRID[gi(x,z)];if(k===K.WA||c===K.GR)GRID[gi(x,z)]=k;}}}
  /* Werkzeug für die Karten (auch für mods/zombiehunt2.js) */
  const at=(x,z)=>inG(x,z)?GRID[gi(x,z)]:K.HE;
  const T={K,GW,GH,Y0,GRID,HID,HGT,GND,HOUSES,gi,inG,fill,house,ell,at,rand:()=>rand(),seed(n){seed=n>>>0;},
    /* Ding hinstellen, der Boden darunter bleibt bekannt (für die Farbe) */
    put(x,z,k,h){if(!inG(x,z))return;const i=gi(x,z),c=GRID[i];if(!OBJK[c])GND[i]=c;GRID[i]=k;if(h!=null)HGT[i]=h;},
    hgt(x,z,h){if(inG(x,z))HGT[gi(x,z)]=h;},
    /* alle Felder rundherum (Abstand r) haben eine dieser Arten */
    ok(x,z,r,l){l=l||[K.GR];for(let dz=-r;dz<=r;dz++)for(let dx=-r;dx<=r;dx++){if(!inG(x+dx,z+dz)||l.indexOf(GRID[gi(x+dx,z+dz)])<0)return false;}return true;},
    /* Tor (Durchgang in einer Mauer, kann zugeschlagen werden wie eine Haustür) */
    gate(cells,door,o){const h=Object.assign({gate:true,door,dc:cells,col:[.6,.6,.64]},o||{});for(const q of cells){T.put(q[0],q[1],K.GA);}
      const xs=cells.map(q=>q[0]),zs=cells.map(q=>q[1]);h.x0=Math.min(...xs);h.x1=Math.max(...xs);h.z0=Math.min(...zs);h.z1=Math.max(...zs);HOUSES.push(h);return h;},
    /* Treppe von (x,z) in Richtung (dx,dz): n Stufen bis Höhe top, w Felder breit (quer) */
    stairs(x,z,dx,dz,n,top,w){w=w||1;for(let k=0;k<n;k++)for(let j=0;j<w;j++){const X=x+dx*k+(dz?j:0),Z=z+dz*k+(dx?j:0);T.put(X,Z,K.ST,+(top*(k+1)/(n+1)).toFixed(2));}},
    /* Plattform: k PL (auf Stelzen) oder TW (Turm, unten fest) */
    plat(x0,z0,x1,z1,h,k){for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++)T.put(x,z,k==null?K.PL:k,h);}};
  /* Karten-Liste */
  const MAPS={},MAP_IDS=[];let MAP=null,MI={};
  function addMap(def){if(!def||!def.id||MAPS[def.id]||typeof def.build!=='function')return false;MAPS[def.id]=def;MAP_IDS.push(def.id);
    try{if(api&&api.MAP_IDS)api.MAP_IDS=MAP_IDS;}catch(e){}return true;}
  /* Orte der aktuellen Karte (useMap setzt sie) */
  let SHOP=null,HUT=null,SHOP_PT={x:0,z:0},SHOP_NPC={x:0,z:0},HUT_DOOR={x0:0,z0:0,x1:0,z1:0},HUTBOX={x0:0,z0:0,x1:0,z1:0},BENCH=[],S_START=[],H_START=[],RC=null,TRAPS=[],PAL=[],HAS_H=false;
  const inBox=(b,x,z)=>!!b&&x>=b.x0&&x<=b.x1&&z>=b.z0&&z<=b.z1;
  const walk=new Uint8Array(NN);   // für Bots: kein Wasser, keine Mauer
  const walkW=new Uint8Array(NN);  // 12.12.: dazu flaches Wasser (nur Jäger auf der Jagd nach jemandem im Wasser)
  let WK=walk;                     // die Felder, die bfs und nodeOf gerade benutzen
  const cx=i=>(i%GW)+.5,cz=i=>Math.floor(i/GW)+.5;
  const LIST={house:[],bush:[],corn:[],shore:[],coin:[],patrol:[]};
  /* ===== Etappe A: Verstecke für Joker, nur aus den Kartendaten (GRID, HOUSES) =====
     Arten: 'busch' (im Busch), 'hof' (Hinterhof: hinter einem Haus auf der Seite ohne Tür), 'feld' (tief im Maisfeld),
     'hecke' (Ecke zwischen Hecke und Baum oder Busch), Etappe B: 'kiste', 'fass' und was die Karte selbst nennt (EXTRA_SPOTS: Hochsitz, Turm, Brücke ...) */
  const HSPOT=[],EXTRA_SPOTS=[],HKINDS=[];
  const SPOT_NAME={busch:'in einem Busch',hof:'in einem Hinterhof',feld:'mitten im Feld',hecke:'an einer Hecke',kiste:'in einer Kiste',fass:'in einem Fass',
    hoch:'oben auf einem Hochsitz',baumhaus:'im Baumhaus',turm:'oben auf einem Turm',bruecke:'an einer Brücke',stamm:'an einem Baumstamm',gasse:'in einer Gasse',markt:'bei einem Marktstand',mauer:'an der Burgmauer'};
  function doorBox(H){if(!H)return{x0:0,z0:0,x1:0,z1:0};const xs=H.dc.map(q=>q[0]),zs=H.dc.map(q=>q[1]),x0=Math.min(...xs),x1=Math.max(...xs)+1,z0=Math.min(...zs),z1=Math.max(...zs)+1;
    if(H.door==='S')return{x0:x0-.1,z0:z0-.4,x1:x1+.1,z1:z0+.4};if(H.door==='N')return{x0:x0-.1,z0:z1-.4,x1:x1+.1,z1:z1+.4};
    if(H.door==='E')return{x0:x0-.4,z0:z0-.1,x1:x0+.4,z1:z1+.1};return{x0:x1-.4,z0:z0-.1,x1:x1+.4,z1:z1+.1};}
  function derive(){const o=MI;
    for(let i=0;i<NN;i++){const k=GRID[i];walk[i]=SOLIDK[k]||k===K.WA?0:1;}
    for(let z=0;z<GH;z++)for(let x=0;x<GW;x++)if(x<AREA.x0||z<AREA.z0||x>=AREA.x1||z>=AREA.z1)walk[gi(x,z)]=0;
    for(let i=0;i<NN;i++){const x=i%GW,z=(i/GW)|0;walkW[i]=walk[i]||(GRID[i]===K.WA&&x>=AREA.x0&&z>=AREA.z0&&x<AREA.x1&&z<AREA.z1)?1:0;}
    HAS_H=false;for(let i=0;i<NN;i++)if(HGT[i]>0){HAS_H=true;break;}
    for(const k in LIST)LIST[k].length=0;
    for(let z=0;z<GH;z++)for(let x=0;x<GW;x++){const i=gi(x,z),k=GRID[i];if(!walk[i])continue;
      if(k===K.FL&&HID[i]>=0&&!HOUSES[HID[i]].shop&&!HOUSES[HID[i]].hut&&!HGT[i])LIST.house.push(i);
      else if(k===K.BU||k===K.KI||k===K.FS)LIST.bush.push(i);else if(k===K.CO)LIST.corn.push(i);
      if(k!==K.FL&&k!==K.DR&&!HGT[i]){let w=false;for(const d of[[1,0],[-1,0],[0,1],[0,-1]])if(inG(x+d[0],z+d[1])&&GRID[gi(x+d[0],z+d[1])]===K.WA)w=true;if(w)LIST.shore.push(i);}
      if((k===K.GR||k===K.PV||k===K.RD||k===K.SA)&&!HGT[i]&&(x*7+z*13)%5===0&&!inBox(HUTBOX,x,z))LIST.coin.push(i);
      if((k===K.RD||k===K.PV||k===K.BR||k===K.GA)&&(x*3+z*5)%11===0)LIST.patrol.push(i);}
    if(LIST.patrol.length<80)for(let i=0;i<NN;i++){const x=i%GW,z=(i/GW)|0;if(walk[i]&&GRID[i]===K.GR&&(x*3+z*5)%23===0)LIST.patrol.push(i);}
    /* Verstecke für Joker */
    HSPOT.length=0;EXTRA_SPOTS.length=0;HKINDS.length=0;
    for(const s of o.spots||[])EXTRA_SPOTS.push(s);
    const N8=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
    for(let z=AREA.z0;z<AREA.z1;z++)for(let x=AREA.x0;x<AREA.x1;x++){const i=gi(x,z);if(!walk[i])continue;if(inBox(HUTBOX,x,z))continue;   /* nicht an der Jäger-Hütte */
      const k=GRID[i];let kind=null;
      if(k===K.BU)kind='busch';else if(k===K.KI)kind='kiste';else if(k===K.FS)kind='fass';
      else if(k===K.CO){let deep=true;for(let dz=-3;dz<=3&&deep;dz++)for(let dx=-3;dx<=3;dx++)if(at(x+dx,z+dz)!==K.CO){deep=false;break;}if(deep)kind='feld';}
      else if((k===K.GR||k===K.PV)&&!HGT[i]){
        for(const d of N8.slice(0,4)){const X=x+d[0],Z=z+d[1];if(at(X,Z)!==K.WL)continue;const h=HOUSES[HID[gi(X,Z)]];if(!h||h.hut||h.shop)continue;
          const back=h.door==='S'?d[1]===1:h.door==='N'?d[1]===-1:h.door==='E'?d[0]===1:d[0]===-1;if(back){kind='hof';break;}}
        if(!kind){let he=0,tr=0;for(const d of N8){const c=at(x+d[0],z+d[1]);if(c===K.HE)he++;else if(c===K.TR||c===K.BU)tr++;}if(he&&tr)kind='hecke';}}
      if(kind)HSPOT.push({i,x:x+.5,z:z+.5,kind});}
    for(const s of EXTRA_SPOTS){const n=gi(Math.floor(s.x),Math.floor(s.z));if(inG(Math.floor(s.x),Math.floor(s.z))&&walk[n])HSPOT.push({i:n,x:s.x,z:s.z,kind:s.kind});}
    for(const s of HSPOT)if(!HKINDS.includes(s.kind))HKINDS.push(s.kind);
    /* Fallen-Plätze: nur begehbare */
    TRAPS=(o.traps||[]).filter(q=>{const X=Math.floor(q[0]),Z=Math.floor(q[1]);return inG(X,Z)&&walk[gi(X,Z)]&&!HGT[gi(X,Z)];}).map(q=>({x:Math.floor(q[0])+.5,z:Math.floor(q[1])+.5}));}
  /* Eine Karte aufbauen (nur Daten; gezeichnet und als Hindernis eingehängt wird nur während des Spiels) */
  function useMap(id,force){const def=MAPS[id]||MAPS.dorf;if(MAP===def&&!force)return false;
    GRID.fill(K.GR);HID.fill(-1);HGT.fill(0);GND.fill(K.GR);HOUSES.length=0;seed=def.seed||9122;
    let o={};try{o=def.build(T)||{};}catch(e){err(e);}
    MAP=def;MI=o;SHOP=HOUSES.find(h=>h.shop)||null;HUT=HOUSES.find(h=>h.hut)||null;
    SHOP_PT=o.shop||{x:10,z:10};SHOP_NPC=o.npc||SHOP_PT;HUT_DOOR=o.hutDoor||doorBox(HUT);
    HUTBOX=o.hutBox||(HUT?{x0:HUT.x0-5,z0:HUT.z0-3,x1:HUT.x1+2,z1:HUT.z1+3}:null);
    BENCH=o.bench||[];S_START=o.sS||[];H_START=o.hS||[];RC=o.rc||null;
    PAL=[];if(def.pal)for(const k in def.pal)if(K[k]!=null)PAL[K[k]]=def.pal[k];
    derive();SOL=null;mapBaseC=null;
    if(ON){try{const S=G.solids;for(let i=S.length-1;i>=0;i--)if(S[i]&&S[i].zh)S.splice(i,1);SOL=solidList();for(const s of SOL)S.push(s);G.refresh();}catch(e){err(e);}}
    return true;}
  let ON=false,SOL=null,mapBaseC=null;

  /* ===== Das Dorf (Karte der Erfinder-Zeichnung, 9.12.) ===== */
  addMap({id:'dorf',name:'Dorf',col:'#c9873a',short:'Häuser, Felder, Kreisel',seed:9122,
    shopTxt:'im Dorf links, rotes Haus',hb:[1.04,1,1.03],
    build(T){
      fill(0,0,GW-1,1,K.GR);
      /* Hecke rundherum */
      fill(2,2,189,2,K.HE);fill(2,77,189,77,K.HE);fill(2,2,2,77,K.HE);fill(189,2,189,77,K.HE);
      /* Straßen und Kreisel */
      const RC={x:104.5,z:30.5};
      fill(3,28,94,32,K.RD);fill(102,3,106,20,K.RD);fill(114,28,188,32,K.RD);fill(102,40,106,76,K.RD);fill(107,55,146,58,K.RD);fill(44,49,101,52,K.RD);
      for(let z=18;z<=43;z++)for(let x=92;x<=117;x++){const d=hyp(x+.5-RC.x,z+.5-RC.z);if(d<=10.5)GRID[gi(x,z)]=d<=1.8?K.FO:d<=5.5?K.IS:K.RD;}
      /* Dorf: Wege */
      fill(3,15,94,17,K.PV);fill(36,3,38,27,K.PV);fill(64,3,66,27,K.PV);
      /* Felder: Karotten-Reihen und Mais (Verstecke) */
      for(let z=59;z<=76;z++)fill(3,z,66,z,z%2?K.SO:K.CR);fill(70,60,98,76,K.CO);
      /* Wasser mit Sandrand: See, Teich oben rechts, Teich unten rechts */
      for(const w of[[166,46,16,8],[178,11,8,6],[172,67,13,7]]){ell(w[0],w[1],w[2],w[3],K.SA,1.3);ell(w[0],w[1],w[2],w[3],K.WA,1);}
      fill(2,2,189,2,K.HE);fill(2,77,189,77,K.HE);fill(189,2,189,77,K.HE);
      /* Häuser (Dorf), Shop, Scheune, Jäger-Hütte, Häuser im Osten */
      const cols=[[.86,.74,.56],[.8,.62,.5],[.9,.84,.7],[.7,.72,.78],[.84,.66,.42]],roofs=[[.62,.25,.2],[.35,.3,.45],[.55,.38,.22],[.3,.45,.32]];
      const hs=[[6,4,14,12,'S'],[17,4,25,12,'S'],[40,4,48,12,'S'],[51,4,59,12,'S'],[69,4,77,12,'S'],[80,4,88,12,'S'],
        [8,19,16,26,'N'],[22,19,30,26,'N'],[42,19,50,26,'N'],[53,19,61,26,'N'],[70,19,78,26,'N'],[82,19,90,26,'N'],
        [22,35,30,43,'N'],[44,35,52,43,'N'],[70,35,78,43,'N'],
        [120,35,128,43,'N'],[132,15,140,23,'S'],[150,14,158,22,'S'],[136,61,144,69,'N'],[112,62,120,70,'W']];
      hs.forEach((h,i)=>house(h[0],h[1],h[2],h[3],h[4],{col:cols[i%cols.length],roof:roofs[i%roofs.length]}));
      house(4,35,16,44,'N',{col:[.92,.42,.36],roof:[.75,.2,.16],shop:true});
      fill(6,40,14,40,K.CT,K.FL);
      house(30,45,42,56,'E',{col:[.62,.24,.18],roof:[.4,.16,.12],barn:true});
      house(112,7,122,16,'S',{col:[.36,.28,.22],roof:[.55,.12,.1],hut:true});
      fill(107,7,110,15,K.PV);
      /* Bäume und Büsche (fest, mit Zufallszahl 9122) */
      const okArea=(x,z,r)=>{for(let dz=-r;dz<=r;dz++)for(let dx=-r;dx<=r;dx++){if(!inG(x+dx,z+dz)||GRID[gi(x+dx,z+dz)]!==K.GR)return false;}return true;};
      let n=0;for(let t=0;t<4000&&n<58;t++){const x=4+Math.floor(rand()*184),z=4+Math.floor(rand()*72);if(x<95&&z<46&&rand()<.7)continue;if(!okArea(x,z,2))continue;GRID[gi(x,z)]=K.TR;n++;}
      n=0;for(let t=0;t<4000&&n<70;t++){const x=4+Math.floor(rand()*184),z=4+Math.floor(rand()*72);if(!okArea(x,z,1))continue;GRID[gi(x,z)]=K.BU;if(rand()<.6&&inG(x+1,z)&&GRID[gi(x+1,z)]===K.GR)GRID[gi(x+1,z)]=K.BU;n++;}
      return{rc:RC,shop:{x:10,z:38.6},npc:{x:10,z:42.2},hutDoor:{x0:116,z0:15.6,x1:118,z1:16.4},hutBox:{x0:106,z0:0,x1:124,z1:19},
        bench:[0,1,2,3,4,5,6,7].map(k=>({x:108.3+(k%2)*1.6,z:8.5+Math.floor(k/2)*1.8})),
        sS:[{x:22,z:16.5},{x:47,z:16.5},{x:74,z:16.5},{x:90,z:30.5},{x:30,z:30},{x:60,z:30}],
        hS:[{x:114.5,z:9.5},{x:120,z:9.5},{x:114.5,z:13.5},{x:120,z:13.5}],
        /* Etappe B: Fallen-Plätze an Wegen und zwischen den Häusern (Vorschlag) */
        traps:[[37.5,13.5],[65.5,13.5],[33,33.5],[87,48],[104.5,46],[125,57],[150,33.5],[20,53],[100,57],[160,26]],
        labels:[['Shop',10,35],['Jäger-Hütte',117,6],['Dorf',50,2.5],['Feld',35,68]]};},
    area(x,z){
      if(hyp(x-10,z-38.6)<11)return'beim Shop';
      if(hyp(x-104.5,z-30.5)<14)return'am Kreisel';
      for(let r=1;r<=7;r++)for(const d of[[r,0],[-r,0],[0,r],[0,-r]])if(cellAt(x+d[0],z+d[1])===K.WA)return'nahe am Wasser';
      if(x>=29&&x<=43&&z>=44&&z<=57)return'bei der Scheune';
      if(z>=58&&x<70)return'im Karottenfeld';if(z>=58&&x<100)return'im Maisfeld';
      if(x<95&&z<46)return'im Dorf';if(x>=107&&x<=124&&z<=19)return'bei der Jäger-Hütte';
      if(z<28)return'auf der Wiese im Norden';return x>140?'ganz im Osten':'auf der Wiese im Osten';},
    solids(out,B){const R=MI.rc;out.push({x0:R.x-1.6,z0:R.z-1.6,x1:R.x+1.6,z1:R.z+1.6,top:Y0+2,bot:B,zh:true});},
    draw(m,w){const Y=Y0,R=MI.rc;
      /* Straßen-Markierung */
      for(let x=6;x<94;x+=4)m.box(null,x,Y,30.4,x+2,Y+.03,30.6,C.white);for(let x=120;x<188;x+=4)m.box(null,x,Y,30.4,x+2,Y+.03,30.6,C.white);
      for(let z=4;z<19;z+=4)m.box(null,104.4,Y,z,104.6,Y+.03,z+2,C.white);for(let z=43;z<76;z+=4)m.box(null,104.4,Y,z,104.6,Y+.03,z+2,C.white);
      for(let x=109;x<146;x+=4)m.box(null,x,Y,56.9,x+2,Y+.03,57.1,C.white);for(let x=46;x<100;x+=4)m.box(null,x,Y,50.9,x+2,Y+.03,51.1,C.white);
      for(let k=0;k<20;k++){const a=k/20*6.283,r=8;if(k%2)continue;m.box(null,R.x+Math.sin(a)*r-.3,Y,R.z+Math.cos(a)*r-.3,R.x+Math.sin(a)*r+.3,Y+.03,R.z+Math.cos(a)*r+.3,C.white);}
      /* Kreisel-Brunnen */
      m.box(null,R.x-1.6,Y,R.z-1.6,R.x+1.6,Y+.7,R.z+1.6,C.stone,1,G.T_STEIN);w.top(R.x-1.3,R.z-1.3,R.x+1.3,R.z+1.3,Y+.66,[1,1,1],.85,G.T_WASSER);
      m.box(null,R.x-.25,Y+.7,R.z-.25,R.x+.25,Y+2,R.z+.25,C.stone,1,G.T_STEIN);
      for(let k=0;k<14;k++){const a=k*.45,r=3+(k%3)*.6;m.box(null,R.x+Math.sin(a)*r-.15,Y,R.z+Math.cos(a)*r-.15,R.x+Math.sin(a)*r+.15,Y+.35,R.z+Math.cos(a)*r+.15,[[1,.4,.5],[1,.85,.3],[.8,.5,1]][k%3]);}
      /* Laternen an der Hauptstraße */
      for(let x=10;x<94;x+=16)for(const z of[27.4,33.6]){m.box(null,x-.08,Y,z-.08,x+.08,Y+3.2,z+.08,C.dark);m.box(null,x-.25,Y+3.2,z-.25,x+.25,Y+3.6,z+.25,[1,.9,.55]);}}});
  /* Gegend für Tipps */
  function areaName(x,z){try{if(MAP&&MAP.area){const a=MAP.area(x,z,api);if(a)return a;}}catch(e){}
    if(hyp(x-SHOP_PT.x,z-SHOP_PT.z)<10)return'beim Shop';if(inBox(HUTBOX,x,z))return'bei der Jäger-Hütte';
    for(let r=1;r<=6;r++)for(const d of[[r,0],[-r,0],[0,r],[0,-r]])if(cellAt(x+d[0],z+d[1])===K.WA)return'nahe am Wasser';
    return(z<GH/2?'im Norden':'im Süden')+(x<GW/3?' im Westen':x>GW*2/3?' im Osten':' in der Mitte');}

  /* ================= Boden (nur während des Spiels) ================= */
  const onIsle=()=>G.S&&G.S.world===PT.idx;
  /* Höher gelegene Felder (Treppe, Hochsitz, Turm): oben steht man darauf, darunter (Stelzen) geht man durch */
  /* 12.12.: Früher lag der Wasser-Boden 0,9 tief, das Ufer zählte aber nur bis 0,6 darunter als Boden. Wer aus dem Wasser
     ans Ufer lief, fiel deshalb durch die Hochebene ins Meer der Party-Insel. Jetzt ist die Hochebene bis CFG.FALL dick
     (darin wird man auf den Boden gehoben), Wasser ist flach (CFG.WATER_D). */
  const waterY=()=>Y0-CFG.WATER_D;
  function floorAt(x,z,y){if(!ON||!onIsle())return -Infinity;const X=Math.floor(x),Z=Math.floor(z),lo=Y0-CFG.FALL;if(!inG(X,Z))return y>=lo?Y0:-Infinity;const i=gi(X,Z),k=GRID[i];
    if(k===K.WA)return y>=lo?waterY():-Infinity;
    const e=HGT[i];if(e>0){const h=Y0+e;if(y>=h-.6)return h;}
    return y>=lo?Y0:-Infinity;}
  if(G.GROUNDX)G.GROUNDX.push(floorAt);
  /* Hindernisse: beim Start dazu, am Ende weg (die Party-Insel bleibt sonst unverändert) */
  const STOP={[K.WL]:3.2,[K.CT]:1.1,[K.BX]:1.3,[K.CN]:2.7,[K.MW]:4.4,[K.LG]:.8};
  function solidList(){const out=[],B=Y0-.5;
    for(let z=0;z<GH;z++){let x=0;while(x<GW){const i=gi(x,z),k=GRID[i];
      if(STOP[k]){let x2=x;while(x2+1<GW&&GRID[gi(x2+1,z)]===k)x2++;out.push({x0:x,z0:z,x1:x2+1,z1:z+1,top:Y0+STOP[k],bot:B,zh:true});x=x2+1;continue;}
      if(k===K.TR)out.push({x0:x+.15,z0:z+.15,x1:x+.85,z1:z+.85,top:Y0+5,bot:B,zh:true});
      else if(k===K.TK)out.push({x0:x+.05,z0:z+.05,x1:x+.95,z1:z+.95,top:Y0+9,bot:B,zh:true});
      else if(k===K.HE&&x>=AREA.x0&&x<AREA.x1&&z>=AREA.z0&&z<AREA.z1)out.push({x0:x,z0:z,x1:x+1,z1:z+1,top:Y0+1.6,bot:B,zh:true});
      /* Treppen und Türme: unten fest, so dass man nur von der Stufe davor hinaufkommt */
      if((k===K.ST||k===K.TW)&&HGT[i]>.65){let x2=x;while(x2+1<GW&&GRID[gi(x2+1,z)]===k&&HGT[gi(x2+1,z)]===HGT[i])x2++;out.push({x0:x,z0:z,x1:x2+1,z1:z+1,top:Y0+HGT[i]-.6,bot:B,zh:true});x=x2+1;continue;}
      x++;}}
    /* Geländer oben an Plattformen und Türmen (nur oben, unten geht man durch) */
    for(let i=0;i<NN;i++){const e=HGT[i],k=GRID[i];if(!(e>1)||(k!==K.PL&&k!==K.TW))continue;const x=i%GW,z=(i/GW)|0;
      for(const d of[[1,0],[-1,0],[0,1],[0,-1]]){const X=x+d[0],Z=z+d[1];if(!inG(X,Z))continue;const j=gi(X,Z);if(HGT[j]>e-.7)continue;
        const t=.12,b={x0:d[0]>0?x+1-t:x,x1:d[0]<0?x+t:x+1,z0:d[1]>0?z+1-t:z,z1:d[1]<0?z+t:z+1};if(!d[0]){b.x0=x;b.x1=x+1;}if(!d[1]){b.z0=z;b.z1=z+1;}
        out.push(Object.assign(b,{top:Y0+e+1,bot:Y0+e-.3,zh:true}));}}
    try{if(MAP&&MAP.solids)MAP.solids(out,B,T);}catch(e){err(e);}
    for(const b of[[0,0,GW,AREA.z0],[0,AREA.z1,GW,GH],[0,0,AREA.x0,GH],[AREA.x1,0,GW,GH]])out.push({x0:b[0],z0:b[1],x1:b[2],z1:b[3],top:Y0+2,bot:B,zh:true});
    return out;}
  function setOn(on){if(on===ON)return;ON=on;try{const S=G.solids;for(let i=S.length-1;i>=0;i--)if(S[i]&&S[i].zh)S.splice(i,1);
      if(on){if(!SOL)SOL=solidList();for(const s of SOL)S.push(s);}G.refresh();}catch(e){err(e);}}
  HOOK.world.push(()=>{ON=false;});

  /* ================= Wege für Bots (Breitensuche auf dem Gitter) ================= */
  const prev=new Int32Array(NN),seen=new Uint16Array(NN),Q=new Int32Array(NN);let mark=0;
  /* Etappe B: von einer Höhe zur anderen nur über Stufen (höchstens 0,65 Unterschied) */
  const stepOk=(u,v)=>!HAS_H||Math.abs(HGT[u]-HGT[v])<=.65;
  const nodeOf=(x,z)=>{const X=Math.floor(x),Z=Math.floor(z);if(!inG(X,Z))return -1;const i=gi(X,Z);if(WK[i])return i;
    for(let r=1;r<4;r++)for(let dz=-r;dz<=r;dz++)for(let dx=-r;dx<=r;dx++){if(!inG(X+dx,Z+dz))continue;const j=gi(X+dx,Z+dz);if(WK[j])return j;}return -1;};
  function bfs(a,stop,max){mark=(mark+1)&65535;if(!mark){seen.fill(0);mark=1;}let h=0,t=0;Q[t++]=a;seen[a]=mark;prev[a]=-1;
    while(h<t){const u=Q[h++];if(stop(u))return u;if(t>(max||NN))break;const x=u%GW,z=(u/GW)|0;
      for(let d=0;d<8;d++){const dx=[1,-1,0,0,1,1,-1,-1][d],dz=[0,0,1,-1,1,-1,1,-1][d],x2=x+dx,z2=z+dz;if(!inG(x2,z2))continue;const v=gi(x2,z2);
        if(!WK[v]||seen[v]===mark||!stepOk(u,v))continue;if(dx&&dz&&(!WK[gi(x+dx,z)]||!WK[gi(x,z+dz)]||(HAS_H&&(HGT[gi(x+dx,z)]!==HGT[u]||HGT[gi(x,z+dz)]!==HGT[u]))))continue;seen[v]=mark;prev[v]=u;Q[t++]=v;}}return -1;}
  function path(a,b){if(a<0||b<0)return null;if(a===b)return[];const e=bfs(a,u=>u===b);if(e<0)return null;const out=[];for(let u=b;u!==a;u=prev[u])out.push(u);out.reverse();return out;}
  const DOORB=new Set();   // Etappe A: gerade zugesperrte Haustür-Felder (Türschloss). Für Jäger zu, Sicht und Schläge gehen nicht durch
  function los(a,b){const dx=b.x-a.x,dz=b.z-a.z,d=hyp(dx,dz),n=Math.ceil(d/.5);for(let i=1;i<n;i++){const x=a.x+dx*i/n,z=a.z+dz*i/n,k=cellAt(x,z);if(LOSB[k])return false;
    if(DOORB.size&&DOORB.has(gi(Math.floor(x),Math.floor(z))))return false;}return true;}
  /* Abstände auf dem Gitter von einer oder mehreren Stellen aus (für die Flucht: wer ist zuerst wo?) */
  const DXS=[1,-1,0,0,1,1,-1,-1],DZS=[0,0,1,-1,1,-1,1,-1];
  function mkDist(){const D=new Int16Array(NN),Mk=new Uint16Array(NN),Pv=new Int32Array(NN),Qq=new Int32Array(NN);let mk=0,n=0;
    return{Q:Qq,D,get n(){return n;},
      run(src,max){mk=(mk+1)&65535;if(!mk){Mk.fill(0);mk=1;}let h=0,t=0;for(const a of src){if(a<0||Mk[a]===mk)continue;Qq[t++]=a;Mk[a]=mk;D[a]=0;Pv[a]=-1;}
        while(h<t){const u=Qq[h++],du=D[u];if(du>=max)continue;const x=u%GW,z=(u/GW)|0;
          for(let d=0;d<8;d++){const dx=DXS[d],dz=DZS[d],x2=x+dx,z2=z+dz;if(!inG(x2,z2))continue;const v=gi(x2,z2);if(!walk[v]||Mk[v]===mk||!stepOk(u,v))continue;
            if(dx&&dz&&(!walk[gi(x+dx,z)]||!walk[gi(x,z+dz)]||(HAS_H&&(HGT[gi(x+dx,z)]!==HGT[u]||HGT[gi(x,z+dz)]!==HGT[u]))))continue;Mk[v]=mk;D[v]=du+1;Pv[v]=u;Qq[t++]=v;}}
        n=t;return t;},
      d(i){return Mk[i]===mk?D[i]:9999;},
      path(b){if(Mk[b]!==mk)return null;const o=[];for(let u=b;Pv[u]>=0;u=Pv[u])o.push(u);return o.reverse();}};}
  const DIST_H=mkDist(),DIST_M=mkDist();
  const houseOf=(x,z)=>{const X=Math.floor(x),Z=Math.floor(z);if(!inG(X,Z))return -1;const i=gi(X,Z),k=GRID[i];return(k===K.FL||k===K.CT)?HID[i]:-1;};
  const hideCell=(x,z)=>HIDEK[cellAt(x,z)]===1;
  useMap('dorf');
  /* ================= Daten ================= */
  const DEF={games:0,wins:0,winS:0,winH:0,caught:0,best:0,day:'',dayN:0,pick:'S',   // pick: gewünschte Rolle S, H oder R (Zufall)
    map:'dorf',mode:'N',bdg:{},maps:{},srWins:0,srGames:0};   // Etappe B/C: Karte (oder 'R' Zufall), Modus N normal / K kurze Runden, Abzeichen, gespielte Karten
  const D=()=>G.data('zombiehunt',DEF);
  const two=n=>(n<10?'0':'')+n;
  function today(){try{const p=SH.progress;if(p&&p.today){const t=String(p.today());if(/^\d{4}-\d\d-\d\d$/.test(t))return t;}}catch(e){}const n=new Date();return n.getFullYear()+'-'+two(n.getMonth()+1)+'-'+two(n.getDate());}
  const mmss=s=>{s=Math.max(0,Math.ceil(s));return Math.floor(s/60)+':'+two(s%60);};
  const fmtC=n=>Math.floor(n).toLocaleString('de-DE');

  /* ================= Rollen, Positionen, Werte ================= */
  const NA=CFG.NA;
  const isBot=(ctx,a)=>a>=4||!ctx.pl[a]||ctx.isBot(a);
  const realHuman=(ctx,a)=>a<4&&!!ctx.pl[a]&&!ctx.pl[a].bot;
  /* Rollen stehen in ctx.s.ro (geht laufend an die Gäste, ändert sich bis zum Start durch die Rollenwahl), sonst in ctx.st */
  const RO=ctx=>ctx.s&&ctx.s.ro||ctx.st;
  const roleOf=(ctx,a)=>{const r=RO(ctx).r;return r?r[a]:'S';};
  const labelOf=(ctx,a)=>{const l=RO(ctx).lb;return l?l[a]:'?';};
  const nameOf=(ctx,a)=>a<4&&ctx.pl[a]&&!ctx.pl[a].bot?ctx.pl[a].name:labelOf(ctx,a);
  function posOf(ctx,a){if(isBot(ctx,a)){const q=ctx.s.p&&ctx.s.p[a];return q||null;}const q=ctx.pos(a);return q?{x:q.x,z:q.z,y:q.y||Y0,yaw:q.yaw}:null;}
  const stOf=(ctx,a)=>ctx.s.h?ctx.s.h[a]:null;
  const free=(ctx,a)=>{const h=stOf(ctx,a);return !!h&&roleOf(ctx,a)==='S'&&!h.c;};
  const xpNeed=lv=>CFG.XP_FIRST+CFG.XP_STEP*(lv-1);
  const kq=ctx=>ctx.st.k||1;
  function newStat(role){const h={L:100,mL:100,A:100,mA:100,H:100,mH:100,D:100,mD:100,lv:1,xp:0,co:CFG.COIN_START,k:0,fl:CFG.FLASK,c:0,ct:0,st:0,iv:{},j:{},e:{},it:[],g:0,bt:-99};   // it: Sachen (Etappe A), g: Geist, bt: letztes Buh
    for(const f of FOOD)h.iv[f.id]=0;for(const j of(role==='H'?JK_H0:JK_S0))h.j[j]=1;return h;}
  const dIdx=()=>{try{return SH.diff?SH.diff.level():0;}catch(e){return 0;}};
  /* Stärke der Bots je Team: Gegner der echten Spieler nach Gegner-Stufe, Helfer im eigenen Team CFG.HELP (Vorschlag) */
  function teamStr(r,hum,d){const hS=hum.some(a=>r[a]==='S'),hH=hum.some(a=>r[a]==='H');return{S:hS&&!hH?'own':d,H:hH&&!hS?'own':d};}
  const botT0=(ctx,a)=>{const t=roleOf(ctx,a),L2=t==='H'?CFG.HB:CFG.EB,k=ctx.st.str?ctx.st.str[t]:0;return k==='own'?CFG.HELP[t]:L2[k]||L2[0];};
  /* Etappe B/C: Gegner-Jäger je Karte (MAP.hb) und in Kurzen Runden (CFG.SR.HB) etwas schneller oder langsamer, eingestellt mit der Simulation */
  function botT(ctx,a){const X=ctx.X,r=roleOf(ctx,a);if(X&&X.bt&&X.bt[a]&&X.bt[a]._r===r)return X.bt[a];const b=botT0(ctx,a),k=ctx.st.str?ctx.st.str[r]:0;let o=b;
    if(r==='H'&&k!=='own'){const f=((MAP&&MAP.hb)||[1,1,1])[k|0]*(isShort(ctx)?CFG.SR.HB[k|0]:1);if(f!==1)o=Object.assign({},b,{walk:b.walk*f,run:b.run*f});}
    if(X){X.bt=X.bt||[];o=o===b?Object.assign({},b):o;o._r=r;X.bt[a]=o;}return o;}
  /* ===== Etappe C: Runden. Normal: eine Runde über die ganze Zeit. Kurze Runden: s.rd (0 ...), s.r0 Beginn, s.rT Länge, s.hd Ende des Vorsprungs ===== */
  const isShort=ctx=>!!ctx.s&&ctx.s.md==='K';
  const headT=ctx=>ctx.s&&ctx.s.hd!=null?ctx.s.hd:(ctx.st.head||0);
  const rStart=ctx=>ctx.s&&ctx.s.r0!=null?ctx.s.r0:0;
  const rLen=ctx=>ctx.s&&ctx.s.rT!=null?ctx.s.rT:ctx.T;
  const rLeft=ctx=>rStart(ctx)+rLen(ctx)-ctx.t;
  const inPause=ctx=>!!ctx.s&&ctx.s.pz>ctx.t;
  /* Rollen verteilen. wish[a]: 'S', 'H' oder 'R' (Zufall) für echte Spieler, sonst null. coin[a] entscheidet den Zufall,
     tk[a] ist das Los, wenn zu viele in dasselbe Team wollen. Höchstens team je Seite, Bots füllen auf. full = wer nicht ins Wunsch-Team kam */
  function pickRoles(wish,coin,tk,team,n){const r=new Array(n).fill(null),full=[];
    const want=wish.map((w,a)=>w==null?null:w==='R'?(coin[a]<.5?'S':'H'):w==='H'?'H':'S');
    for(const t of['S','H'])want.map((w,a)=>w===t?a:-1).filter(a=>a>=0).sort((x,y)=>tk[x]-tk[y]).forEach((a,k)=>{if(k<team)r[a]=t;});
    for(let a=0;a<n;a++)if(want[a]&&!r[a]){r[a]=want[a]==='S'?'H':'S';full.push(a);}
    let nS=r.filter(t=>t==='S').length;
    const rest=[];for(let a=0;a<n;a++)if(!r[a])rest.push(a);rest.sort((x,y)=>tk[x]-tk[y]);
    for(const a of rest){if(nS<team){r[a]='S';nS++;}else r[a]='H';}
    return{r,full};}
  const actorTeam=(ctx,t)=>{const o=[];for(let a=0;a<NA;a++)if(roleOf(ctx,a)===t)o.push(a);return o;};

  /* ================= Spiel-Logik (nur Gastgeber) ================= */
  function addStat(h,L,H,A,Dd){h.L=clamp(h.L+L,0,h.mL);h.H=clamp(h.H+H,0,h.mH);h.A=clamp(h.A+A,0,h.mA);h.D=clamp(h.D+Dd,0,h.mD);}
  function gainXp(ctx,a,n){const h=stOf(ctx,a);if(!h)return;h.xp+=n;let up=0;
    while(h.xp>=xpNeed(h.lv)){h.xp-=xpNeed(h.lv);h.lv++;up++;h.xp+=CFG.XP_BONUS;
      const u=CFG.LVUP;h.mH+=u.H;h.H+=u.H;h.mL+=u.L;h.L+=u.L;h.mD+=u.D;h.D+=u.D;h.mA+=u.A;h.A+=u.A;}
    if(up)ctx.fx({k:'lv',i:a,lv:h.lv});}
  function catchS(ctx,a,by,why){const h=stOf(ctx,a);if(!h||h.c)return;h.c=1;h.ct=+ctx.t.toFixed(1);h.L=0;h.e={};
    if(by>=0){const g=stOf(ctx,by);if(g){g.k++;g.co+=CFG.COIN_CATCH;gainXp(ctx,by,CFG.XP_CATCH);}}
    const b=ctx.X.b[a];if(b){b.path=[];b.st='out';}
    if(isBot(ctx,a)){const q=ctx.s.p[a],bp=BENCH[a];if(q){q.x=bp.x;q.z=bp.z;q.sit=1;q.yaw=Math.PI/2;}}
    ctx.fx({k:'caught',i:a,by,w:why||''});
    if(!actorTeam(ctx,'S').some(j=>free(ctx,j))){if(isShort(ctx)){if(!(ctx.X.endR>0))ctx.X.endR=2;}else ctx.X.endT=3;}}
  function hunterHit(ctx,a,px,pz,yaw,range){const g=stOf(ctx,a);if(!g||g.st>0||roleOf(ctx,a)!=='H')return false;const X=ctx.X;
    if(ctx.t<X.head||ctx.t-(X.atk[a]||-9)<CFG.HCD)return false;X.atk[a]=ctx.t;
    if(isBot(ctx,a)){const q=ctx.s.p[a];if(q)q.sw=+ctx.t.toFixed(2);}
    const fx=Math.sin(yaw),fz=-Math.cos(yaw);let best=-1,bd=1e9;const me=posOf(ctx,a),py=me&&me.y!=null?me.y:Y0;
    for(const j of actorTeam(ctx,'S')){if(!free(ctx,j))continue;const q=posOf(ctx,j);if(!q)continue;const dx=q.x-px,dz=q.z-pz,d=hyp(dx,dz);
      if(Math.abs((q.y!=null?q.y:Y0)-py)>1.7)continue;   /* Etappe B: oben auf dem Turm oder Hochsitz kommt man von unten nicht dran */
      if(d<range&&(d<1.1||(dx*fx+dz*fz)/d>.35)&&d<bd&&los({x:px,z:pz},q)){bd=d;best=j;}}
    /* Lockvogel getroffen */
    const dc=ctx.s.dc||[];for(let k=dc.length-1;k>=0;k--){const o=dc[k];if(hyp(o[0]-px,o[1]-pz)<range){dc.splice(k,1);ctx.fx({k:'pop',x:o[0],z:o[1],i:a});}}
    if(best<0)return false;
    const h=stOf(ctx,best);if((h.e.iv||0)>ctx.t)return false;
    h.L=Math.max(0,h.L-CFG.HIT);h.e.iv=+(ctx.t+CFG.INV).toFixed(1);
    const q=posOf(ctx,best),l=bd||1,vx=(q.x-px)/l*9,vz=(q.z-pz)/l*9;
    ctx.fx({k:'hit',i:best,by:a,x:+q.x.toFixed(1),z:+q.z.toFixed(1)});
    if(h.L<=0)catchS(ctx,best,a,'hit');
    else if(isBot(ctx,best)){const b=ctx.X.b[best];if(b){b.think=0;b.kx=vx*.25;b.kz=vz*.25;}}
    else ctx.fx({k:'kick',i:best,vx:+vx.toFixed(2),vz:+vz.toFixed(2)});
    return true;}
  function useFood(ctx,a,id){const h=stOf(ctx,a);if(!h||h.c)return;
    if(id==='fl'){if(h.fl<=0){ctx.fx({k:'no',i:a,t:'Deine Flasche ist leer. Füll sie am Wasser auf.'});return;}h.fl--;addStat(h,0,0,0,CFG.FLASK_D);ctx.fx({k:'eat',i:a,id});return;}
    const f=FOOD.find(q=>q.id===id);if(!f)return;if(!(h.iv[id]>0)){ctx.fx({k:'no',i:a,t:'Du hast kein '+f.name+'.'});return;}
    h.iv[id]--;addStat(h,f.e[0],f.e[1],f.e[2],f.e[3]);ctx.fx({k:'eat',i:a,id});
    if(h.L<=0&&roleOf(ctx,a)==='S')catchS(ctx,a,-1,'muell');}
  function buy(ctx,a,id,pos){const h=stOf(ctx,a),f=FOOD.find(q=>q.id===id);if(!h||!f||h.c)return false;
    if(pos&&hyp(pos.x-SHOP_PT.x,pos.z-SHOP_PT.z)>4.5){ctx.fx({k:'no',i:a,t:'Dafür musst du im Shop sein.'});return false;}
    if((h.iv[id]||0)>=CFG.STACK){ctx.fx({k:'no',i:a,t:'Mehr als '+CFG.STACK+' passen nicht.'});return false;}
    if(h.co<f.cost){ctx.fx({k:'no',i:a,t:'Dafür fehlen dir '+Math.ceil(f.cost-h.co)+' Münzen.'});return false;}
    h.co-=f.cost;h.iv[id]=(h.iv[id]||0)+1;ctx.fx({k:'buy',i:a,id});return true;}
  function drink(ctx,a,pos){const h=stOf(ctx,a);if(!h||h.c)return false;const X=ctx.X;if(ctx.t-(X.dr[a]||-9)<CFG.DRINK_CD)return false;
    let near=false;for(let r=0;r<=3&&!near;r++)for(const d of[[0,0],[r,0],[-r,0],[0,r],[0,-r],[r,r],[-r,-r],[r,-r],[-r,r]])if(cellAt(pos.x+d[0],pos.z+d[1])===K.WA){near=true;break;}
    if(!near)return false;X.dr[a]=ctx.t;addStat(h,0,0,0,CFG.DRINK);h.fl=CFG.FLASK;ctx.fx({k:'drink',i:a});return true;}
  function joker(ctx,a,id,pos,yaw){const h=stOf(ctx,a);if(!h||h.c||h.st>0)return;const J=CFG.JK[id];if(!J||!(h.j[id]>0)){ctx.fx({k:'no',i:a,t:'Diesen Joker hast du nicht mehr.'});return;}
    const role=roleOf(ctx,a);if((role==='H')!==JK_H.includes(id))return;
    if(role==='H'&&ctx.t<ctx.X.head){ctx.fx({k:'no',i:a,t:'Erst nach dem Vorsprung.'});return;}
    const t=ctx.t,p=pos||posOf(ctx,a);if(!p)return;h.j[id]--;
    if(id==='tn'||id==='pu'||id==='kp'||id==='sp'||id==='ja'||id==='ns'||id==='la')h.e[id]=+(t+J.t).toFixed(1);
    else if(id==='lv'){(ctx.s.dc=ctx.s.dc||[]).push([+p.x.toFixed(1),+p.z.toFixed(1),a,+(t+J.t).toFixed(1),+(rnd(0,6.28)).toFixed(2)]);
      ping(ctx,'h',a);}
    else if(id==='fa'){(ctx.s.tp=ctx.s.tp||[]).push([+p.x.toFixed(1),+p.z.toFixed(1),a,+(t+J.t).toFixed(1)]);}
    else if(id==='nz'){const fx=Math.sin(yaw||0),fz=-Math.cos(yaw||0);let n=0;
      for(const j of actorTeam(ctx,'S')){if(!free(ctx,j))continue;const q=posOf(ctx,j);if(!q)continue;const dx=q.x-p.x,dz=q.z-p.z,d=hyp(dx,dz);
        if(d<CFG.NET_R&&(d<2||(dx*fx+dz*fz)/d>.2)){stOf(ctx,j).e.nz=+(t+J.t).toFixed(1);n++;ctx.fx({k:'net',i:j,by:a});}}
      if(!n)ctx.fx({k:'no',i:a,t:'Das Netz hat niemanden getroffen.'});}
    ctx.fx({k:'jk',i:a,id,x:+p.x.toFixed(1),z:+p.z.toFixed(1)});}
  /* Pings: 'h' = Jäger bekommen die Entkommer, 'e' = Entkommer bekommen alle. Lockvogel (fake) schickt nur eine falsche Stelle */
  function ping(ctx,t,fake){const s=ctx.s,l=[];
    if(fake!=null){const d=(s.dc||[]).filter(o=>o[2]===fake).pop();if(d)l.push([d[0],d[1],labelOf(ctx,fake)]);}
    else for(let a=0;a<NA;a++){const r=roleOf(ctx,a),h=stOf(ctx,a);if(!h)continue;if(t==='h'&&(r!=='S'||h.c||(h.e.tn||0)>ctx.t))continue;if(t==='e'&&r==='S'&&h.c)continue;
      const q=posOf(ctx,a);if(q&&inSmoke(ctx,q.x,q.z))continue;   /* Rauchbombe: kein Ping */
      if(q)l.push([+q.x.toFixed(1),+q.z.toFixed(1),labelOf(ctx,a)]);}
    if(fake==null&&t==='h')for(const o of s.dc||[])l.push([o[0],o[1],labelOf(ctx,o[2])]);
    const n=(s.pn||0)+1;s.pn=n;s.pg=(s.pg||[]).filter(p=>p.t!==t).concat([{t,at:+ctx.t.toFixed(1),l,n}]);
    if(t==='h'&&fake==null)for(const a of actorTeam(ctx,'S'))if(free(ctx,a))stOf(ctx,a).co+=CFG.COIN_PING;
    ctx.fx({k:'ping',t,fake:fake!=null?1:0});
    /* Jäger-Bots merken sich die Stellen */
    if(t==='h')ctx.X.known=l.map(q=>({x:q[0],z:q[1],t:ctx.t}));}
  function pingGap(ctx,t){const k=kq(ctx);if(isShort(ctx))return(t==='h'?CFG.SR.PING_H:CFG.SR.PING_E)*k;const late=rLeft(ctx)<=300*k;return(t==='h'?(late?CFG.PING_H5:CFG.PING_H):(late?CFG.PING_E5:CFG.PING_E))*k;}
  function walkableRandom(list){for(let t=0;t<40;t++){const i=list[Math.floor(Math.random()*list.length)];if(i!=null&&walk[i])return i;}return list[0];}
  function spawnCoin(ctx){const s=ctx.s;s.cn=s.cn||[];if(s.cn.length>=CFG.COIN_N)return;const i=walkableRandom(LIST.coin);s.cn.push([+(cx(i)).toFixed(1),+(cz(i)).toFixed(1)]);}
  function dropCrate(ctx){const pool=LIST.coin.filter(i=>{const x=cx(i),z=cz(i);return x>20&&x<180&&z>8&&z<72;});const i=walkableRandom(pool);
    ctx.s.cr={x:+cx(i).toFixed(1),z:+cz(i).toFixed(1)};ctx.fx({k:'crate',x:ctx.s.cr.x,z:ctx.s.cr.z});}
  function takeCrate(ctx,a){const h=stOf(ctx,a);if(!h)return;const ids=roleOf(ctx,a)==='H'?JK_H:JK_S,used=ids.filter(j=>!(h.j[j]>0));
    const id=(used.length?used:ids)[Math.floor(Math.random()*(used.length||ids.length))];h.j[id]=(h.j[id]||0)+1;gainXp(ctx,a,25);
    ctx.fx({k:'crateGot',i:a,id});ctx.s.cr=null;}
  /* Verbrauch je Sekunde nach Tätigkeit (Erfinder) */
  const RATE=[CFG.IDLE,CFG.WALK,CFG.RUN,CFG.SIT,CFG.WALK,CFG.SNEAK];   // 5 = schleichen (Etappe A)
  function bars(ctx,dt){const s=ctx.s,X=ctx.X,k=kq(ctx);
    for(let a=0;a<NA;a++){const h=s.h[a];if(!h||h.c)continue;
      let m=X.mv[a]||0;if(m===2&&(h.e.pu||0)>ctx.t)m=-1;
      if(h.st>0){h.st-=dt;m=3;if(h.st<=0){h.st=0;h.L=Math.max(h.L,CFG.STUN_L);ctx.fx({k:'wake',i:a});}}
      if(m>=0){const r=RATE[m];addStat(h,0,r.H*dt,r.A*dt,r.D*dt);}
      if(h.H<=0)h.L-=CFG.STARVE*dt;if(h.D<=0)h.L-=CFG.STARVE*dt;
      if(h.H>h.mH/2&&h.D>h.mD/2&&h.L<h.mL)h.L=Math.min(h.mL,h.L+CFG.REGEN*dt);
      h.co+=CFG.COIN_MIN/60*dt/k;gainXp(ctx,a,CFG.XP_MIN/60*dt/k);
      if(h.L<=0){h.L=0;if(roleOf(ctx,a)==='S')catchS(ctx,a,-1,h.D<=0?'durst':'hunger');else if(h.st<=0){h.st=CFG.STUN;ctx.fx({k:'stun',i:a});}}}}
  function jumpCost(ctx,a){const h=stOf(ctx,a);if(!h||h.c)return;if((h.e.pu||0)>ctx.t)return;const r=CFG.JUMP;addStat(h,0,r.H,r.A,r.D);}
  function score(ctx){const s=ctx.s,winS=actorTeam(ctx,'S').some(a=>free(ctx,a)),T=ctx.T;
    if(isShort(ctx)){s.sc=ctx.pl.map((p,a)=>Math.round(srTotal(ctx,a)));return;}
    s.sc=ctx.pl.map((p,a)=>{const h=s.h&&s.h[a];if(!h)return 0;const r=roleOf(ctx,a),won=(r==='S')===winS?1000:0;
      return won+(r==='S'?Math.round((h.c?h.ct:ctx.t)/T*500):h.k*150)+h.lv*5;});}

  /* ================= Etappe A (11.12.): Geräusche, versteckte Joker, Sachen, Geist (Gastgeber rechnet) ================= */
  /* Lautstärke aus der Tätigkeit: 0 stehen, 1 gehen, 2 rennen, 3 sitzen, 4 Wasser, 5 schleichen */
  const NLV=[0,2,3,0,3,1],NOISE_TXT=['still','leise','mittel','laut'];
  const on_=(h,k,t)=>(h.e[k]||0)>t;
  function inSmoke(ctx,x,z){const sm=ctx.s.sm;if(!sm||!sm.length)return false;const r=CFG.ITEMS.rb.r;for(const o of sm)if(o[2]>ctx.t&&hyp(o[0]-x,o[1]-z)<r)return true;return false;}
  /* Geht die Sicht von a nach b durch eine Rauchwolke? */
  function smokeLine(ctx,a,b){const sm=ctx.s.sm;if(!sm||!sm.length)return false;const r=CFG.ITEMS.rb.r,dx=b.x-a.x,dz=b.z-a.z,L2=dx*dx+dz*dz||1;
    for(const o of sm){if(o[2]<=ctx.t)continue;const k=clamp(((o[0]-a.x)*dx+(o[1]-a.z)*dz)/L2,0,1);if(hyp(a.x+dx*k-o[0],a.z+dz*k-o[1])<r*.85)return true;}return false;}
  /* Kegel vor einer Figur (Fernglas). fx,fz = Blickrichtung */
  const inCone=(o,fx,fz,q,cone,r)=>{const dx=q.x-o.x,dz=q.z-o.z,d=hyp(dx,dz);return d<r&&(d<1.5||(dx*fx+dz*fz)/d>Math.cos(cone));};
  /* Zugesperrte Türen: Felder in DOORB (für los, Bots und Wegschieben) */
  const DOORS=[];   // [{h, until, box}] gerade zu
  function syncDoors(ctx){const dz=ctx.s.dz;if(!DOORB.size&&(!dz||!dz.length))return;DOORB.clear();DOORS.length=0;if(!dz||!dz.length)return;
    for(const d of dz){if(d[1]<=ctx.t)continue;const H=HOUSES[d[0]];if(!H)continue;for(const q of H.dc)DOORB.add(gi(q[0],q[1]));
      const xs=H.dc.map(q=>q[0]),zs=H.dc.map(q=>q[1]);DOORS.push({h:d[0],until:d[1],box:{x0:Math.min(...xs)-.05,z0:Math.min(...zs)-.05,x1:Math.max(...xs)+1.05,z1:Math.max(...zs)+1.05}});}}
  function nearDoor(x,z,r){let best=-1,bd=r;HOUSES.forEach((H,k)=>{if(H.hut)return;for(const q of H.dc){const d=hyp(q[0]+.5-x,q[1]+.5-z);if(d<bd){bd=d;best=k;}}});return best;}
  /* Ein Geräusch: nur, wenn ein Jäger es hören kann. Der Ring liegt etwas daneben (JIT), nicht genau auf der Person */
  function emitNoise(ctx,x,z,lv){const N=CFG.NOISE,R=N.HEAR[lv];if(!R)return;let near=false;
    for(const j of actorTeam(ctx,'H')){const o=posOf(ctx,j),g=stOf(ctx,j);if(o&&g&&!(g.st>0)&&hyp(o.x-x,o.z-z)<R){near=true;break;}}if(!near)return;
    const an=Math.random()*6.283,r=Math.random()*N.JIT[lv],s=ctx.s;(s.nz=s.nz||[]).push([+(x+Math.sin(an)*r).toFixed(1),+(z+Math.cos(an)*r).toFixed(1),lv,+ctx.t.toFixed(2),++ctx.X.nn]);}
  function noiseTick(ctx,dt){const s=ctx.s,X=ctx.X,N=CFG.NOISE;
    for(const a of actorTeam(ctx,'S')){if(!free(ctx,a))continue;const h=stOf(ctx,a);if(on_(h,'ns',ctx.t)){X.nt[a]=0;continue;}
      const lv=NLV[X.mv[a]||0]||0;X.nt[a]=(X.nt[a]||0)-dt;if(!lv){X.nt[a]=Math.min(X.nt[a],.3);continue;}if(X.nt[a]>0)continue;X.nt[a]=N.GAP[lv]*rnd(.8,1.2);
      const q=posOf(ctx,a);if(q)emitNoise(ctx,q.x,q.z,lv);}
    /* Köder: macht Lärm (laut) */
    for(const o of s.kd||[]){if(o[2]<=ctx.t)continue;o[4]=(o[4]||0)-dt;if(o[4]>0)continue;o[4]=CFG.ITEMS.kd.gap;emitNoise(ctx,o[0],o[1],3);}
    if(s.nz&&s.nz.length){const t0=ctx.t-2;while(s.nz.length&&(s.nz[0][3]<t0||s.nz.length>14))s.nz.shift();}}
  /* Neue Stelle für einen versteckten Joker: erst eine Art, dann eine Stelle (weit weg von anderen Jokern und von Figuren) */
  function spawnHJ(ctx){const s=ctx.s;s.hj=s.hj||[];if(s.hj.length>=CFG.HJ.N||!HSPOT.length)return;
    for(let t=0;t<40;t++){const kind=HKINDS[Math.floor(Math.random()*HKINDS.length)],l=HSPOT.filter(q=>q.kind===kind),q=l[Math.floor(Math.random()*l.length)];if(!q)continue;
      if(s.hj.some(o=>hyp(o[0]-q.x,o[1]-q.z)<CFG.HJ.GAP))continue;
      let busy=false;for(let a=0;a<NA;a++){const p=posOf(ctx,a);if(p&&hyp(p.x-q.x,p.z-q.z)<8){busy=true;break;}}if(busy&&t<30)continue;
      s.hj.push([+q.x.toFixed(1),+q.z.toFixed(1),HKINDS.indexOf(q.kind)]);return;}}
  function spawnItem(ctx){const s=ctx.s;s.it=s.it||[];if(s.it.length>=CFG.IT.N)return;
    for(let t=0;t<20;t++){const i=walkableRandom(LIST.coin),x=cx(i),z=cz(i);if(inBox(HUTBOX,x,z))continue;if(s.it.some(o=>hyp(o[0]-x,o[1]-z)<12))continue;
      /* Mischung: Tempo-Trank und Fernglas für alle, Rauch, Köder und Türschloss eher für Entkommer */
      const id=['tt','tt','rb','rb','kd','kd','fg','ts','ts'][Math.floor(Math.random()*9)];s.it.push([+x.toFixed(1),+z.toFixed(1),id]);return;}}
  const canTake=(ctx,a,id)=>{const I=CFG.ITEMS[id];return !!I&&I.who.includes(roleOf(ctx,a));};
  function takeHJ(ctx,a,n){const h=stOf(ctx,a),s=ctx.s,o=s.hj[n];s.hj.splice(n,1);if(ctx.X.hjT<=0)ctx.X.hjT=CFG.HJ.RE*kq(ctx);
    const r=roleOf(ctx,a),pool=r==='H'?JK_H:JK_S,rare=pool.filter(j=>!(r==='H'?JK_H0:JK_S0).includes(j));
    const id=Math.random()<.6&&rare.length?rare[Math.floor(Math.random()*rare.length)]:pool[Math.floor(Math.random()*pool.length)];
    h.j[id]=(h.j[id]||0)+1;gainXp(ctx,a,25);ctx.fx({k:'hjGot',i:a,id,x:o[0],z:o[1],w:HKINDS[o[2]]||''});}
  function takeItem(ctx,a,n){const h=stOf(ctx,a),s=ctx.s,o=s.it[n];if(h.it.length>=CFG.IT.SLOTS||!canTake(ctx,a,o[2]))return false;s.it.splice(n,1);h.it.push(o[2]);
    ctx.fx({k:'itGot',i:a,id:o[2],x:o[0],z:o[1]});return true;}
  function useItem(ctx,a,k,p,yaw){const h=stOf(ctx,a);if(!h||h.c||h.st>0)return false;k=+k|0;const id=h.it[k],I=CFG.ITEMS[id];
    if(!I){ctx.fx({k:'no',i:a,t:'Dieser Platz ist leer. Sachen liegen auf der Karte.'});return false;}
    if(roleOf(ctx,a)==='H'&&ctx.t<ctx.X.head){ctx.fx({k:'no',i:a,t:'Erst nach dem Vorsprung.'});return false;}
    const t=ctx.t,s=ctx.s;p=p||posOf(ctx,a);if(!p)return false;
    if(id==='ts'){const d=nearDoor(p.x,p.z,I.r);if(d<0){ctx.fx({k:'no',i:a,t:'Geh näher an eine Haustür.'});return false;}
      s.dz=(s.dz||[]).filter(o=>o[0]!==d&&o[1]>t);s.dz.push([d,+(t+I.t).toFixed(1)]);syncDoors(ctx);
      pushHuntersOut(ctx,d);}
    else if(id==='rb')(s.sm=s.sm||[]).push([+p.x.toFixed(1),+p.z.toFixed(1),+(t+I.t).toFixed(1)]);
    else if(id==='kd'){const fx=Math.sin(yaw||0),fz=-Math.cos(yaw||0);let x=p.x,z=p.z;
      for(let r=I.d;r>=1;r-=.5){const X2=p.x+fx*r,Z2=p.z+fz*r,n=nodeOf(X2,Z2);if(n>=0&&walk[n]&&cellAt(X2,Z2)!==K.WA&&los(p,{x:X2,z:Z2})){x=X2;z=Z2;break;}}
      (s.kd=s.kd||[]).push([+x.toFixed(1),+z.toFixed(1),+(t+I.t).toFixed(1),a,0]);}
    else h.e[id]=+(t+I.t).toFixed(1);   /* Tempo-Trank, Fernglas */
    h.it.splice(k,1);ctx.fx({k:'item',i:a,id,x:+p.x.toFixed(1),z:+p.z.toFixed(1)});return true;}
  /* Geist: Buh! Der nächste Jäger in Reichweite wird kurz langsam (sein Bild wird trüb) */
  function buhCd(ctx){return CFG.GHOST.CD*Math.max(.3,kq(ctx));}
  function buh(ctx,a,p){const h=stOf(ctx,a);if(!h||!h.c||!h.g||!p)return;const G2=CFG.GHOST;
    if(ctx.t-h.bt<buhCd(ctx)){ctx.fx({k:'no',i:a,t:'Buh geht wieder in '+Math.ceil(buhCd(ctx)-(ctx.t-h.bt))+' s.'});return;}
    let best=-1,bd=G2.R;for(const j of actorTeam(ctx,'H')){const q=posOf(ctx,j);if(!q)continue;const d=hyp(q.x-p.x,q.z-p.z);if(d<bd){bd=d;best=j;}}
    if(best<0){ctx.fx({k:'no',i:a,t:'Kein Jäger in der Nähe. Schwebe näher heran.'});return;}
    h.bt=+ctx.t.toFixed(1);stOf(ctx,best).e.bu=+(ctx.t+G2.T).toFixed(1);ctx.fx({k:'buh',i:best,by:a});}
  /* Jäger-Bots, die genau in der Tür stehen, werden hinausgeschoben (echte schiebt ihr eigenes Gerät) */
  function pushHuntersOut(ctx,d){const s=ctx.s,D2=DOORS.find(o=>o.h===d);if(!D2)return;for(const j of actorTeam(ctx,'H'))if(isBot(ctx,j)){const q=s.p[j];if(q&&q.x>D2.box.x0&&q.x<D2.box.x1&&q.z>D2.box.z0&&q.z<D2.box.z1){PT.pushOut(q,D2.box,.5);ctx.X.b[j].path=[];}}}
  /* ===== Etappe B: Tür zuschlagen (Entkommer, ohne Sache) und Fallen-Plätze der Karte ===== */
  function slamWait(ctx,a){const h=stOf(ctx,a);return(h&&h.sl!=null?h.sl:-999)+CFG.SLAM.CD*Math.max(.3,kq(ctx))-ctx.t;}
  function slamDoor(ctx,a,p){const h=stOf(ctx,a);if(!h||h.c||roleOf(ctx,a)!=='S'||!p)return false;const S2=CFG.SLAM,X=ctx.X;
    const w=slamWait(ctx,a);if(w>0){ctx.fx({k:'no',i:a,t:'Erst in '+Math.ceil(w)+' s kannst du wieder eine Tür zuschlagen.'});return false;}
    const d=nearDoor(p.x,p.z,S2.R);if(d<0){ctx.fx({k:'no',i:a,t:'Hier ist keine Tür.'});return false;}
    const s=ctx.s;if((s.dz||[]).some(o=>o[0]===d&&o[1]>ctx.t+S2.T)){ctx.fx({k:'no',i:a,t:'Diese Tür ist schon zu.'});return false;}
    s.dz=(s.dz||[]).filter(o=>o[0]!==d&&o[1]>ctx.t);s.dz.push([d,+(ctx.t+S2.T).toFixed(1)]);syncDoors(ctx);h.sl=+ctx.t.toFixed(1);pushHuntersOut(ctx,d);
    const H=HOUSES[d],q=H.dc[0];ctx.fx({k:'slam',i:a,x:q[0]+.5,z:q[1]+.5});return true;}
  function trapNear(x,z,r){let best=-1,bd=r;for(let n=0;n<TRAPS.length;n++){const q=TRAPS[n],d=hyp(q.x-x,q.z-z);if(d<bd){bd=d;best=n;}}return best;}
  const trapReady=(ctx,n)=>!((ctx.s.ta&&ctx.s.ta[n])>ctx.t);
  function setTrap(ctx,a,p){const h=stOf(ctx,a);if(!h||h.c||roleOf(ctx,a)!=='S'||!p)return false;const n=trapNear(p.x,p.z,CFG.TRAPS.R);
    if(n<0){ctx.fx({k:'no',i:a,t:'Hier ist kein Fallen-Platz.'});return false;}
    if(!trapReady(ctx,n)){ctx.fx({k:'no',i:a,t:(ctx.s.tp||[]).some(t=>t[4]===n)?'Hier ist schon eine Falle.':'Dieser Fallen-Platz ist noch nicht bereit.'});return false;}
    const q=TRAPS[n],s=ctx.s,until=+(ctx.t+CFG.TRAPS.T*Math.max(.3,kq(ctx))).toFixed(1);s.ta=s.ta||[];s.ta[n]=until;(s.tp=s.tp||[]).push([q.x,q.z,a,until,n]);
    ctx.fx({k:'tset',i:a,x:q.x,z:q.z});return true;}
  /* Etappe C: was mein Gerät für die Abzeichen zählt (je Runde) */
  const newBd=()=>({sn:0,pinged:0,hp:0,buh:0});
  const hideName=(x,z)=>({[K.BU]:'Busch',[K.CO]:'Mais',[K.KI]:'Kiste',[K.FS]:'Fass'})[cellAt(x,z)]||'Versteck';
  /* Wer gerade alle Gegner sieht: Joker „Alle Jäger“ (Entkommer) / „Alle Läufer“ (Jäger) */
  const seesAll=(ctx,h,r)=>!!h&&!h.c&&on_(h,r==='H'?'la':'ja',ctx.t);
  /* Sachen und Joker aufheben, Rauch und Köder aufräumen (im update des Gastgebers) */
  function pickTick(ctx,a,h,q){const s=ctx.s;
    for(let n=(s.it||[]).length-1;n>=0;n--){const o=s.it[n];if(hyp(o[0]-q.x,o[1]-q.z)<CFG.IT.R)takeItem(ctx,a,n);}
    for(let n=(s.hj||[]).length-1;n>=0;n--){const o=s.hj[n];if(hyp(o[0]-q.x,o[1]-q.z)<CFG.HJ.R&&Math.abs((q.y!=null?q.y:Y0)-Y0-hAt(o[0],o[1]))<1.4)takeHJ(ctx,a,n);}}
  function etappeTick(ctx,dt){const s=ctx.s,X=ctx.X,k=kq(ctx);
    noiseTick(ctx,dt);
    X.itT-=dt;if(X.itT<=0){X.itT=CFG.IT.RE*k;spawnItem(ctx);}
    if(X.hjT>0){X.hjT-=dt;if(X.hjT<=0){spawnHJ(ctx);if((s.hj||[]).length<CFG.HJ.N)X.hjT=CFG.HJ.RE*k;}}
    if(s.sm&&s.sm.length)s.sm=s.sm.filter(o=>o[2]>ctx.t);
    if(s.kd&&s.kd.length)s.kd=s.kd.filter(o=>o[2]>ctx.t);
    if(s.dz&&s.dz.length){const n0=s.dz.length;s.dz=s.dz.filter(o=>o[1]>ctx.t);if(s.dz.length!==n0)ctx.fx({k:'door'});}
    syncDoors(ctx);
    /* Köder: Jäger, die hinkommen, merken den Trick */
    for(let n=(s.kd||[]).length-1;n>=0;n--){const o=s.kd[n];for(const j of actorTeam(ctx,'H')){const q=posOf(ctx,j);if(q&&hyp(q.x-o[0],q.z-o[1])<1.4){s.kd.splice(n,1);ctx.fx({k:'pop',x:o[0],z:o[1],i:j,kd:1});break;}}}}

  /* ================= Bots (nur Gastgeber) ================= */
  function botMove(ctx,a,dt,run){const q=ctx.s.p[a],b=ctx.X.b[a],h=stOf(ctx,a);
    if(b.kx||b.kz){q.x+=b.kx*dt*4;q.z+=b.kz*dt*4;b.kx*=.85;b.kz*=.85;if(Math.abs(b.kx)+Math.abs(b.kz)<.05)b.kx=b.kz=0;const n=nodeOf(q.x,q.z);if(n>=0&&walk[n]===0){q.x=cx(n);q.z=cz(n);}}
    if(!b.path||!b.path.length){ctx.X.mv[a]=b.sit?3:0;q.sit=b.sit?1:0;return true;}
    q.sit=0;b.sit=false;const T=botT(ctx,a),t=ctx.t;
    /* Türschloss: Jäger kommen nicht durch die zugesperrte Tür, sie warten kurz */
    if(DOORB.size&&roleOf(ctx,a)==='H'&&DOORB.has(b.path[0])){b.path=[];b.wait=Math.max(b.wait||0,.6);ctx.X.mv[a]=0;return true;}
    let can=run&&h.A>3;if(on_(h,'pu',t))can=run;const sneak=!can&&!!b.sneak;
    let sp=can?T.run:sneak?T.walk*CFG.SNEAK_SP:T.walk;if(on_(h,'nz',t))sp*=CFG.NET_SLOW;if(on_(h,'pu',t)&&can)sp*=1.15;
    if(on_(h,'tt',t))sp*=roleOf(ctx,a)==='H'?CFG.ITEMS.tt.spH:CFG.ITEMS.tt.sp;if(on_(h,'bu',t))sp*=CFG.GHOST.SLOW;
    const inW=cellAt(q.x,q.z)===K.WA;if(inW)sp*=CFG.WATER_SP;   /* 12.12.: im Wasser waten Bots langsam (wie Spieler) */
    const st=sp*dt;let left=st;
    while(left>0&&b.path.length){const i=b.path[0],tx=cx(i),tz=cz(i),dx=tx-q.x,dz=tz-q.z,d=hyp(dx,dz);
      if(d<=left){q.x=tx;q.z=tz;left-=d;b.path.shift();}else{q.x+=dx/d*left;q.z+=dz/d*left;left=0;}
      if(d>.01)q.yaw=Math.atan2(dx,dz);}
    q.w=(q.w||0)+st*2.2;ctx.X.mv[a]=inW?4:can?2:sneak?5:1;return !b.path.length;}
  function goCell(ctx,a,i){const q=ctx.s.p[a],b=ctx.X.b[a];const p=path(nodeOf(q.x,q.z),i);b.path=p||[];b.goal=i;return !!p;}
  function goNear(ctx,a,x,z){const n=nodeOf(x,z);if(n>=0)return goCell(ctx,a,n);return false;}
  /* 12.12.: Jäger-Bot jagt jemanden im Wasser: Weg auch durch flaches Wasser (früher blieb er am Ufer stehen und fing nie) */
  function goNearWet(ctx,a,x,z){WK=walkW;try{return goNear(ctx,a,x,z);}finally{WK=walk;}}
  /* hO: Werte des Schauenden (Fernglas, Joker „Alle Läufer“). Bot-Blickrichtung: (sin yaw, cos yaw) */
  function canSee(ctx,o,q,j,sight,hO){const h=stOf(ctx,j);if(!h)return false;const d=hyp(q.x-o.x,q.z-o.z),t=ctx.t,tn=on_(h,'tn',t);
    if(hO&&!tn){if(on_(hO,'la',t))return true;const F=CFG.ITEMS.fg;if(on_(hO,'fg',t)&&inCone(o,Math.sin(o.yaw||0),Math.cos(o.yaw||0),q,F.cone,F.r))return true;}
    let r=sight;if(hideCell(q.x,q.z))r*=.35;if(ctx.s.p[j]?ctx.s.p[j].sit:ctx.X.mv[j]===3)r*=.7;else if(ctx.X.mv[j]===5)r*=.85;if(tn)r=2.5;
    const ho=houseOf(q.x,q.z);if(ho>=0&&houseOf(o.x,o.z)!==ho)r=Math.min(r,3.5);
    if(d>1.6&&(inSmoke(ctx,q.x,q.z)||smokeLine(ctx,o,q)))return false;   /* Rauchbombe */
    return d<r&&los(o,q);}
  /* Bot hört ein Geräusch (Etappe A): neuestes, lautestes in Reichweite (HEAR mal T.hear) */
  function hearBot(ctx,q,b,T){const nz=ctx.s.nz;if(!nz||!nz.length||!T.hear)return null;let best=null;
    for(const o of nz){if(o[4]<=(b.hn||0))continue;if(hyp(o[0]-q.x,o[1]-q.z)<CFG.NOISE.HEAR[o[2]]*T.hear&&(!best||o[2]>=best[2]))best=o;}
    b.hn=nz[nz.length-1][4];if(best)b.nlv=best[2];return best;}
  /* Etwas zum Aufheben in der Nähe? Versteckte Joker sieht ein Bot nur, wenn er nah dran ist (Glitzern) */
  function botLoot(ctx,a,q,maxD){const s=ctx.s,h=stOf(ctx,a);let best=null,bd=maxD;
    for(const o of s.hj||[]){const d=hyp(o[0]-q.x,o[1]-q.z);if(d<Math.min(bd,CFG.HJ.GLINT)&&los(q,{x:o[0],z:o[1]})){bd=d;best=o;}}
    if(h.it.length<CFG.IT.SLOTS)for(const o of s.it||[]){if(!canTake(ctx,a,o[2])||(roleOf(ctx,a)==='H'&&o[2]!=='tt'&&o[2]!=='fg'))continue;const d=hyp(o[0]-q.x,o[1]-q.z);if(d<bd){bd=d;best=o;}}
    return best;}
  const useIt=(ctx,a,id,q,yaw)=>{const k=stOf(ctx,a).it.indexOf(id);return k>=0&&useItem(ctx,a,k,q,yaw);};
  function needs(ctx,a){const h=stOf(ctx,a),b=ctx.X.b[a];
    if(h.D<h.mD*.3){const q=ctx.s.p[a];let best=-1,bd=1e9;for(const i of LIST.shore){const d=hyp(cx(i)-q.x,cz(i)-q.z);if(d<bd){bd=d;best=i;}}if(best>=0&&goCell(ctx,a,best)){b.st='water';return true;}}
    if(h.H<h.mH*.3&&h.co>=10){if(goNear(ctx,a,SHOP_PT.x,SHOP_PT.z)){b.st='shop';return true;}}
    return false;}
  function botArrive(ctx,a){const b=ctx.X.b[a],q=ctx.s.p[a],h=stOf(ctx,a);
    if(b.st==='water'){if(drink(ctx,a,q)){b.wait=.6;if(h.D<h.mD*.9)return;}b.st='idle';}
    else if(b.st==='shop'){for(const id of['fs','ka','br','ap']){const f=FOOD.find(x=>x.id===id);if(h.co>=f.cost&&buy(ctx,a,id,q)){useFood(ctx,a,id);break;}}b.st='idle';}}
  function hunterBot(ctx,a,dt){const s=ctx.s,X=ctx.X,b=X.b[a],q=s.p[a],h=stOf(ctx,a),T=botT(ctx,a);
    if(ctx.t<X.head||h.st>0){X.mv[a]=0;b.path=[];return;}
    b.think-=dt;b.wait=Math.max(0,(b.wait||0)-dt);
    /* Ziel sehen */
    let tg=null,td=1e9;
    for(const j of actorTeam(ctx,'S')){if(!free(ctx,j))continue;const o=posOf(ctx,j);if(!o)continue;const d=hyp(o.x-q.x,o.z-q.z);if(d<td&&canSee(ctx,q,o,j,T.sight,h)){td=d;tg={x:o.x,z:o.z,j};}}
    for(const o of s.dc||[]){const d=hyp(o[0]-q.x,o[1]-q.z);if(d<td&&d<T.sight&&los(q,{x:o[0],z:o[1]})){td=d;tg={x:o[0],z:o[1],j:-1};}}
    if((h.e.kp||0)>ctx.t||(h.e.sp||0)>ctx.t){for(const j of actorTeam(ctx,'S')){if(!free(ctx,j))continue;const o=posOf(ctx,j);if(!o)continue;const d=hyp(o.x-q.x,o.z-q.z);if(d<td){td=d;tg={x:o.x,z:o.z,j};}}}
    if(tg){
      if(tg.j>=0&&td<CFG.BRANGE+.2){q.yaw=Math.atan2(tg.x-q.x,tg.z-q.z);hunterHit(ctx,a,q.x,q.z,Math.PI-q.yaw,CFG.BRANGE+.3);b.path=[];X.mv[a]=0;return;}
      if(td<CFG.DECOY_R&&tg.j<0){hunterHit(ctx,a,q.x,q.z,0,CFG.DECOY_R+.2);}
      if(h.j.nz>0&&td<6&&tg.j>=0&&Math.random()<T.jk*dt){q.yaw=Math.atan2(tg.x-q.x,tg.z-q.z);joker(ctx,a,'nz',q,Math.PI-q.yaw);}
      if(td>3&&td<12&&tg.j>=0&&!on_(h,'tt',ctx.t)&&Math.random()<T.jk*dt*2)useIt(ctx,a,'tt',q,0);   /* Tempo-Trank beim Verfolgen */
      if(b.think<=0||b.st!=='chase'||!b.path.length){b.think=T.think*.5;b.st='chase';if(cellAt(tg.x,tg.z)===K.WA||cellAt(q.x,q.z)===K.WA)goNearWet(ctx,a,tg.x,tg.z);else goNear(ctx,a,tg.x,tg.z);}
      botMove(ctx,a,dt,true);return;}
    if(b.st==='chase'){b.st='idle';b.path=[];}
    if(b.wait>0){X.mv[a]=0;return;}
    /* Etappe A: Geräusch gehört, hingehen (lautes Geräusch: hinrennen) */
    if(b.st!=='water'&&b.st!=='shop'){const hn=hearBot(ctx,q,b,T);if(hn){b.st='noise';b.think=T.think;goNear(ctx,a,hn[0],hn[1]);}}
    if(b.think<=0){b.think=T.think*rnd(.8,1.4);
      if(b.st!=='water'&&b.st!=='shop'&&b.st!=='noise'&&needs(ctx,a)){}
      else if(!b.path.length){
        if(h.j.kp>0&&ctx.t>X.head+60*kq(ctx)&&Math.random()<T.jk*.3)joker(ctx,a,'kp',q,0);
        else if(h.j.sp>0&&ctx.t>X.head+120*kq(ctx)&&Math.random()<T.jk*.2)joker(ctx,a,'sp',q,0);
        else if(h.j.la>0&&ctx.t>X.head+90*kq(ctx)&&Math.random()<T.jk*.25)joker(ctx,a,'la',q,0);
        else if(!on_(h,'fg',ctx.t)&&Math.random()<T.jk*.3)useIt(ctx,a,'fg',q,0);
        const lo=botLoot(ctx,a,q,14);
        if(s.cr&&hyp(s.cr.x-q.x,s.cr.z-q.z)<40){b.st='crate';goNear(ctx,a,s.cr.x,s.cr.z);}
        else if(lo){b.st='item';goNear(ctx,a,lo[0],lo[1]);}
        else{const kn=(X.known||[]).filter(k=>ctx.t-k.t<70*kq(ctx)&&!(b.seen&&b.seen.has(k.x+','+k.z)));
          if(kn.length&&Math.random()<T.ping){kn.sort((u,v)=>hyp(u.x-q.x,u.z-q.z)-hyp(v.x-q.x,v.z-q.z));const k=kn[0];(b.seen=b.seen||new Set()).add(k.x+','+k.z);b.st='ping';goNear(ctx,a,k.x+rnd(-2,2),k.z+rnd(-2,2));}
          else{b.st='patrol';const pool=Math.random()<.4?LIST.house:Math.random()<.5?LIST.bush.concat(LIST.corn):LIST.patrol;goCell(ctx,a,walkableRandom(pool));}}}}
    if(botMove(ctx,a,dt,b.st==='ping'||b.st==='crate'||(b.st==='noise'&&b.nlv>=3))&&b.st){if(b.st==='water'||b.st==='shop')botArrive(ctx,a);else{b.st='idle';b.wait=rnd(.5,2);}}}
  /* Kluge Flucht: Stelle, die ich viel früher erreiche als jeder Jäger (Wege auf dem Gitter), keine Sackgasse im Haus */
  function fleeSpot(q,ths){const me=nodeOf(q.x,q.z);if(me<0)return -1;DIST_H.run(ths.map(o=>nodeOf(o.x,o.z)),70);const t=DIST_M.run([me],34);
    let best=-1,bs=-1e9;for(let k=0;k<t;k++){const i=DIST_M.Q[k],dm=DIST_M.D[i];if(dm<8)continue;const x=cx(i),z=cz(i);
      let sc=Math.min(DIST_H.d(i),80)-dm*.6+Math.random()*3;if(HID[i]>=0)sc-=8;else if(hideCell(x,z))sc+=3;if(HGT[i]>0)sc-=6;if(sc>bs){bs=sc;best=i;}}
    return best;}
  function escBot(ctx,a,dt){const s=ctx.s,X=ctx.X,b=X.b[a],q=s.p[a],h=stOf(ctx,a),T=botT(ctx,a);
    b.think-=dt;b.wait=Math.max(0,(b.wait||0)-dt);
    /* Gefahr: nächster Jäger in Sicht oder ganz nah */
    /* Etappe A: mit „Alle Jäger“ oder Fernglas merkt der Bot auch Jäger hinter Wänden (bis 16 weit). nd = nächster Jäger überhaupt (fürs Schleichen) */
    const wide=seesAll(ctx,h,'S')||on_(h,'fg',ctx.t);let nd=1e9;
    let th=null,td=1e9;const ths=[];for(const j of actorTeam(ctx,'H')){const o=posOf(ctx,j);if(!o||stOf(ctx,j).st>0)continue;const d=hyp(o.x-q.x,o.z-q.z);if(d<nd)nd=d;
      if(d<5||(wide&&d<16)||(d<T.sight&&!smokeLine(ctx,q,o)&&los(q,o))){ths.push({x:o.x,z:o.z});if(d<td){td=d;th=o;}}}
    /* Gesehene Jäger kurz merken (T.mem s), damit der Bot nicht gleich wieder zurückläuft */
    if(ths.length)b.th={l:ths,t:ctx.t};else if(b.th&&ctx.t-b.th.t<(T.mem||0)*Math.max(.25,kq(ctx))&&b.st==='flee'){for(const o of b.th.l){const d=hyp(o.x-q.x,o.z-q.z);if(d<td){td=d;th=o;}}}
    if(th&&ctx.t>=X.head-3*kq(ctx)){
      if(b.think<=0||b.st!=='flee'||!b.path.length){b.think=T.think*.6;b.st='flee';b.sit=false;b.sneak=false;
        let best=-1;
        if(Math.random()<(T.smart||0)){best=fleeSpot(q,b.th?b.th.l:[th]);if(best>=0){const pth=DIST_M.path(best);b.path=pth||[];b.goal=best;}}
        if(best<0){/* weit weg vom Jäger: Stellen ausprobieren */
          let bs=-1e9;for(let t=0;t<14;t++){const a2=Math.random()*6.283,r=rnd(10,26),x=q.x+Math.sin(a2)*r,z=q.z+Math.cos(a2)*r,n=nodeOf(x,z);if(n<0)continue;
            const sc=hyp(cx(n)-th.x,cz(n)-th.z)-hyp(cx(n)-q.x,cz(n)-q.z)*.3+(hideCell(cx(n),cz(n))?4:0)+(houseOf(cx(n),cz(n))>=0?2:0);if(sc>bs){bs=sc;best=n;}}
          if(best>=0)goCell(ctx,a,best);}
        if(Math.random()<T.jk){if(h.j.pu>0&&(h.A<35||td<4))joker(ctx,a,'pu',q);else if(h.j.tn>0&&td<7)joker(ctx,a,'tn',q);else if(h.j.fa>0&&td<9)joker(ctx,a,'fa',q);
          else if(h.j.ns>0&&td<9)joker(ctx,a,'ns',q);}
        /* Sachen auf der Flucht: Rauch ganz nah, Tempo-Trank, Türschloss an einer Haustür */
        if(Math.random()<T.jk){if(td<5&&useIt(ctx,a,'rb',q,0)){}else if(td<8&&!on_(h,'tt',ctx.t)&&useIt(ctx,a,'tt',q,0)){}
          else if(td>3&&h.it.includes('ts')&&nearDoor(q.x,q.z,CFG.ITEMS.ts.r)>=0)useIt(ctx,a,'ts',q,0);}}
      /* Etappe B: Tür hinter sich zuschlagen, Falle auf einem Fallen-Platz stellen */
      if(b.st==='flee'&&td>2.2&&td<12){if(slamWait(ctx,a)<=0&&nearDoor(q.x,q.z,1.5)>=0&&Math.random()<T.jk*dt*6)slamDoor(ctx,a,q);
        const tn=trapNear(q.x,q.z,1.2);if(tn>=0&&trapReady(ctx,tn)&&Math.random()<T.jk*dt*6)setTrap(ctx,a,q);}
      /* Kluge Bots sparen Ausdauer, wenn der Jäger weit genug weg ist */
      botMove(ctx,a,dt,Math.random()<(T.smart||0)?td<9||h.A>45:true);return;}
    if(b.st==='flee'){b.st='idle';b.path=[];}
    if(b.wait>0){X.mv[a]=b.sit?3:0;q.sit=b.sit?1:0;return;}
    if(b.think<=0){b.think=T.think*rnd(.8,1.5);
      /* Etappe A: Jäger in der Nähe (auch ungesehen): kluge Bots schleichen, werfen einen Köder zur Seite, schauen mit Joker oder Fernglas */
      b.sneak=nd<16&&Math.random()<(T.smart||0);
      if(nd<14&&Math.random()<T.jk*.5&&h.it.includes('kd')){const o=b.th&&b.th.l[0];const ah=o?Math.atan2(o.x-q.x,o.z-q.z):Math.random()*6.283,ang=ah+(Math.random()<.5?1.4:-1.4);
        useIt(ctx,a,'kd',q,Math.atan2(Math.sin(ang),-Math.cos(ang)));}
      if(h.j.ja>0&&nd<20&&Math.random()<T.jk*.3)joker(ctx,a,'ja',q);
      else if(!on_(h,'fg',ctx.t)&&nd<24&&Math.random()<T.jk*.15)useIt(ctx,a,'fg',q,0);
      if(b.st!=='water'&&b.st!=='shop'&&needs(ctx,a)){b.sit=false;}
      else if(!b.path.length){
        const cn=(s.cn||[]).find(c=>hyp(c[0]-q.x,c[1]-q.z)<10),lo=botLoot(ctx,a,q,b.sit?5:12);
        if(s.cr&&hyp(s.cr.x-q.x,s.cr.z-q.z)<30){b.st='crate';b.sit=false;goNear(ctx,a,s.cr.x,s.cr.z);}
        else if(lo&&nd>10){b.st='item';b.sit=false;goNear(ctx,a,lo[0],lo[1]);}
        else if(cn&&!b.sit){b.st='coin';goNear(ctx,a,cn[0],cn[1]);}
        else if(b.spot==null||(b.moveT||0)<ctx.t){b.sit=false;
          if(h.j.lv>0&&ctx.t-rStart(ctx)>rLen(ctx)*.3&&Math.random()<T.jk*.2)joker(ctx,a,'lv',q);
          const good=Math.random()<T.good,pool=good?(Math.random()<.5?LIST.house:LIST.corn.concat(LIST.bush)):LIST.patrol.concat(LIST.bush);
          let c=-1;for(let t=0;t<10;t++){const i=walkableRandom(pool);if(hyp(cx(i)-q.x,cz(i)-q.z)<(good?60:90)){c=i;break;}}
          if(c>=0){b.spot=c;b.st='hide';goCell(ctx,a,c);b.moveT=ctx.t+rnd(40,110)*Math.max(.25,kq(ctx));}}}}
    if(botMove(ctx,a,dt,false)){if(b.st==='water'||b.st==='shop')botArrive(ctx,a);else if(b.st==='hide'){b.sit=true;}
      else if((b.st==='item'||b.st==='coin')&&b.spot!=null&&(b.moveT||0)>ctx.t){b.st='hide';goCell(ctx,a,b.spot);}   /* zurück ins Versteck */
      else if(b.st){b.st='idle';b.wait=rnd(.3,1);}}}

  /* ================= Lokal (jedes Gerät) ================= */
  const L={el:null,sig:{},mv:0,mvT:0,run:false,jumpGround:true,sitWant:false,pan:'',panSig:'',spec:-1,specOn:false,lastHp:null,hurt:0,warnT:0,tipT:0,funk:'',funkT:0,pinged:{},
    mapCv:null,mapBase:null,view:'top',vk:'',lastPing:0,beatT:0,camOn:false,helpSeen:false,lastC:0,
    /* Etappe A: Schleichen, eigene Lautstärke, Geist, Kamera-Optionen (Fernglas zoomt), zuletzt gehörtes Geräusch */
    sneak:false,vol:0,loudT:0,ghost:false,camO:null,camD:0,hn:0,hearT:0};
  const myA=ctx=>ctx.me>=0?ctx.me:-1;
  const myRole=ctx=>ctx.me>=0?roleOf(ctx,ctx.me):'x';
  const meStat=ctx=>ctx.me>=0?stOf(ctx,ctx.me):null;
  function alive(ctx){return()=>PT.ctx===ctx&&PT.phase!=='res'&&PT.phase!=='pod'&&onIsle();}
  function camUp(ctx,force){const cam=SH.cam;if(!cam||ctx.me<0)return;const h=meStat(ctx);if(h&&h.c&&!L.ghost)return;
    const key=L.view+(L.ghost?'g':'');if(!force&&key===L.vk&&cam.mode)return;L.vk=key;const own=['zombiehunt','party'];
    try{if(L.view==='top'||L.ghost){L.camD=(G.touch?16:21)*(L.ghost?1.15:1);L.camO={bounds:AREA,fit:false,edge:0,dist:L.camD,pitch:1.0,followY:true,tap:false,owner:own,alive:alive(ctx),
          targets:()=>myRole(ctx)==='H'&&!L.ghost?escTargets(ctx):[],aimR:CFG.HRANGE+.6};cam.top(L.camO);}
      else{L.camD=5.2;L.camO={dist:5.2,pitch:.5,owner:own,alive:alive(ctx)};cam.chase(L.camO);}L.camOn=true;}catch(e){err(e);}}
  function escTargets(ctx){const o=[];for(const a of actorTeam(ctx,'S')){if(!free(ctx,a)||a===ctx.me)continue;const q=posOf(ctx,a);if(q)o.push(q);}for(const d of ctx.s.dc||[])o.push({x:d[0],z:d[1]});return o;}
  /* Sichtbar für mich? (Tarnen, Haus, Busch und Mais vor den Gegnern) */
  function hiddenFor(ctx,a){const me=ctx.me;if(me<0||a===me)return false;const mr=myRole(ctx),r=roleOf(ctx,a);if(L.specOn||L.ghost)return false;
    if(mr===r)return false;const h=stOf(ctx,a),q=posOf(ctx,a);if(!h||!q)return true;
    if(h.c)return false;const d=hyp(q.x-P.x,q.z-P.z);
    if((h.e.tn||0)>ctx.t&&d>3)return true;
    if(revealed(ctx,a,q))return false;   /* Etappe A: Joker „Alle Jäger/Läufer“, Fernglas */
    if(d>2.5&&inSmoke(ctx,q.x,q.z))return true;   /* Rauchbombe */
    const ho=houseOf(q.x,q.z);if(ho>=0&&houseOf(P.x,P.z)!==ho&&d>3)return true;
    if(r==='S'&&hideCell(q.x,q.z)&&d>CFG.HIDE_NEAR)return true;
    return false;}

  /* Etappe A: sehe ich diesen Gegner gerade durch Joker oder Fernglas (auch durch Wände)? */
  function revealed(ctx,a,q){const h=meStat(ctx);if(!h||h.c)return false;const mr=myRole(ctx);if(roleOf(ctx,a)===mr)return false;
    if(seesAll(ctx,h,mr))return true;const F=CFG.ITEMS.fg;return on_(h,'fg',ctx.t)&&!!q&&inCone(P,Math.sin(P.yaw),-Math.cos(P.yaw),q,F.cone,F.r);}

  /* ================= Anzeige ================= */
  const PCOL={S:'#3f8fe0',H:'#e0453c'};
  function frame(ctx){const r=myRole(ctx),pc=!G.touch,jk=r==='H'?JK_H:JK_S;
    return'<div class="zhP">'+
      '<div class="zhBars"><div class="zhR" data-k="who"></div>'+['L','A','H','D'].map(k=>'<div class="zb zb'+k+'"><i data-k="b'+k+'"></i><span data-k="t'+k+'"></span></div>').join('')+
        '<div class="zhLv" data-k="lv"></div><div class="zhVol" data-k="vol"></div><div class="zhFx" data-k="fx"></div><div class="zhTop" data-k="top"></div></div>'+
      '<div class="zhFunk" data-k="funk" hidden></div>'+
      '<div class="zhBtns"><button type="button" data-pa="help" class="hb">Hilfe'+(pc?' (H)':'')+'</button><button type="button" data-pa="map" data-k="kMap">Handy'+(pc?' (M)':'')+'</button><button type="button" data-pa="run" data-k="kRun"></button>'+
        '<button type="button" data-pa="sit" data-k="kSit"></button><button type="button" data-pa="view" data-k="kView"></button>'+(r==='S'?'<button type="button" data-pa="sneak" data-k="kSn"></button>':'')+'</div>'+
      (r==='x'?'':'<div class="zhJk">'+jk.map((j,k)=>'<button type="button" data-pa="jk:'+j+'" data-k="j_'+j+'"></button>').join('')+'</div>')+
      '<div class="zhInv">'+SLOTS.map((id,k)=>'<button type="button" data-pa="use:'+id+'" data-k="s_'+id+'"></button>').join('')+'</div>'+
      (r==='x'?'':'<div class="zhIt"><span class="ttl">Sachen</span>'+[0,1,2].slice(0,CFG.IT.SLOTS).map(k=>'<button type="button" data-pa="it:'+k+'" data-k="i_'+k+'"></button>').join('')+'</div>')+
      '<div class="zhGh" data-k="gh" hidden></div>'+
      '<div class="zhPan" data-k="pan" hidden></div><div class="zhSpec" data-k="spec" hidden></div></div>';}
  function set(el,k,v,hid){const e=el.querySelector('[data-k="'+k+'"]');if(!e)return null;if(e._v!==v){e._v=v;e.innerHTML=v;}const h=!!hid;if(e.hidden!==h)e.hidden=h;return e;}
  function slotHtml(ctx,id,h){const pc=!G.touch,k=SLOTS.indexOf(id)+1;
    if(id==='fl')return'<i style="background:#7fc8f0"></i><b>Flasche</b><em>'+h.fl+'/'+CFG.FLASK+'</em>'+(pc?'<u>'+k+'</u>':'');
    if(id==='hy')return'<i style="background:#2b2b33;border-color:#8a8a99"></i><b>Handy</b><em>Karte</em>'+(pc?'<u>'+k+'</u>':'');
    const f=FOOD.find(q=>q.id===id),n=h.iv[id]||0;return'<i style="background:'+f.col+'"></i><b>'+(G.touch&&f.short?f.short:f.name)+'</b><em>'+n+'</em>'+(pc?'<u>'+k+'</u>':'');}
  /* Rollenwahl vor dem Start (Anleitung und Countdown): eigenes kleines Fenster, sonst nichts vom Spiel */
  const PICKS=[['S','Entkommer','(gejagt)','Lauf weg und versteck dich.'],['H','Jäger','','Fang die Entkommer.'],['R','Zufall','','Das Spiel wählt für dich.']];
  function pickFrame(){const pc=!G.touch;return'<div class="zhP"><div class="zhPick"><div class="pt">Deine Rolle</div>'+
    PICKS.map((q,k)=>'<button type="button" class="pk pk'+q[0]+'" data-pa="role:'+q[0]+'" data-k="pk'+q[0]+'"><b>'+q[1]+(q[2]?' <span>'+q[2]+'</span>':'')+'</b><small>'+q[3]+'</small>'+(pc?'<u>'+(k+1)+'</u>':'')+'</button>').join('')+
    '<p class="ps" data-k="pst"></p>'+
    /* Etappe B/C: Karte und Modus (wählt der Gastgeber, gemerkt) */
    '<div class="pt2">Karte</div><div class="mg">'+MAP_IDS.concat(['R']).map(id=>'<button type="button" class="km" data-pa="km:'+id+'" data-k="km'+id+'" style="--mc:'+(id==='R'?'#6a5a8a':MAPS[id].col||'#888')+'">'+(id==='R'?'Zufall':G.esc(MAPS[id].name))+'</button>').join('')+'</div>'+
    '<div class="pt2">Spiel</div><div class="mg zmd">'+[['N','Normal','30 min'],['K','Kurze Runden',CFG.SR.N+' x '+Math.round(CFG.SR.T/60)+' min']].map(q=>'<button type="button" class="kd" data-pa="md:'+q[0]+'" data-k="md'+q[0]+'"><b>'+q[1]+'</b><small>'+q[2]+'</small></button>').join('')+'</div>'+
    '<p class="pm" data-k="pmg"></p></div></div>';}
  function teamLine(ctx,t){const hs=[];let b=0;for(let a=0;a<NA;a++){if(roleOf(ctx,a)!==t)continue;if(realHuman(ctx,a))hs.push(a===ctx.me?'Du':G.esc(ctx.pl[a].name));else b++;}
    return(t==='S'?'Entkommer: ':'Jäger: ')+hs.concat(b?[b+(b===1?' Bot':' Bots')]:[]).join(', ');}
  function drawPick(ctx){const el=ctx.el;if(!el)return;
    for(const q of PICKS){const b=el.querySelector('[data-k="pk'+q[0]+'"]');if(b&&b.classList.contains('on')!==(L.pick===q[0]))b.classList.toggle('on',L.pick===q[0]);}
    if(ctx.me<0)return;const r=myRole(ctx);
    let t=(L.pick==='R'?'Zufall: ':'')+'Du bist <b style="color:'+(r==='H'?'#ff8a7a':'#9fd0ff')+'">'+(r==='H'?'Jäger ':'Entkommer ')+labelOf(ctx,ctx.me)+'</b>';
    if(L.pick!=='R'&&L.pick!==r)t+=performance.now()-L.pickT>1500?'<br><i>Kein Platz mehr bei den '+(L.pick==='S'?'Entkommern':'Jägern')+'.</i>':'<br>Einen Moment ...';
    t+='<em>'+teamLine(ctx,'S')+'<br>'+teamLine(ctx,'H')+'</em>';
    set(el,'pst',t);
    const s=ctx.s||{},mw=s.mpw||s.mp||'dorf',md=s.md||'N',ro=!ctx.host;
    for(const id of MAP_IDS.concat(['R'])){const b=el.querySelector('[data-k="km'+id+'"]');if(b){if(b.classList.contains('on')!==(mw===id))b.classList.toggle('on',mw===id);if(b.classList.contains('ro')!==ro)b.classList.toggle('ro',ro);}}
    for(const q of['N','K']){const b=el.querySelector('[data-k="md'+q+'"]');if(b){if(b.classList.contains('on')!==(md===q))b.classList.toggle('on',md===q);if(b.classList.contains('ro')!==ro)b.classList.toggle('ro',ro);}}
    const M2=MAPS[s.mp]||MAP;set(el,'pmg',(mw==='R'?'Zufall: ':'')+'<b>'+G.esc(M2?M2.name:'')+'</b>'+(M2&&M2.short?' · '+G.esc(M2.short):'')+(md==='K'?'<br>Nach jeder Runde tauschen die Rollen.':'')+(ro?'<br><i>Karte und Spiel wählt der Gastgeber.</i>':''));}
  function drawHud(ctx){const el=ctx.el;if(!el)return;const pick=PT.phase==='intro'||PT.phase==='count',fk=(pick?'p':'g')+myRole(ctx)+(G.touch?1:0);
    if(!el.querySelector('.zhP')||L.fk!==fk){L.fk=fk;ctx._ui='';ctx.ui(pick?pickFrame():frame(ctx));L.panSig='';}
    if(document.body.classList.contains('zh-pick')!==pick)document.body.classList.toggle('zh-pick',pick);
    if(pick){drawPick(ctx);return;}
    const h=meStat(ctx),s=ctx.s,r=myRole(ctx),pc=!G.touch;
    if(!h){set(el,'who','Zuschauen');return;}
    set(el,'who','Du: <b style="color:'+PCOL[r]+'">'+labelOf(ctx,ctx.me)+'</b> '+(r==='H'?'Jäger':'Entkommer'));
    for(const k of['L','A','H','D']){const v=h[k],mx=h['m'+k],w=Math.round(clamp(v/mx,0,1)*100)+'%',b=el.querySelector('[data-k="b'+k+'"]');if(b&&b.style.width!==w)b.style.width=w;
      set(el,'t'+k,{L:'Leben',A:'Ausdauer',H:'Hunger',D:'Durst'}[k]+' '+Math.ceil(v)+'/'+mx);}
    set(el,'lv','Level '+h.lv+' · '+Math.floor(h.xp)+'/'+xpNeed(h.lv)+' XP · <b>'+fmtC(h.co)+'</b> Münzen');
    const head=headT(ctx)-ctx.t,nh=(s.nx&&s.nx.h)-ctx.t,ne=(s.nx&&s.nx.e)-ctx.t;
    const fr=actorTeam(ctx,'S').filter(a=>free(ctx,a)).length,sh=isShort(ctx);
    let top=(sh?'Runde <b>'+((s.rd|0)+1)+'/'+CFG.SR.N+'</b> · ':'')+'Noch <b>'+mmss(inPause(ctx)?0:rLeft(ctx))+'</b> · '+(inPause(ctx)?(s.fin?'Fertig!':'Rollen tauschen in '+Math.ceil(s.pz-ctx.t)+' s'):head>0?(r==='H'?'Tür geht auf in ':'Jäger kommen in ')+Math.ceil(head)+' s':'Frei: '+fr+' von '+actorTeam(ctx,'S').length);
    if(head<=0&&s.nx&&!inPause(ctx))top+='<br>Nächster Ping in '+mmss(r==='H'?nh:ne);
    if(sh)top+='<br>Deine Zeit als Entkommer: <b>'+mmss(srTotal(ctx,ctx.me))+'</b>';
    /* Etappe B: im Versteck? */
    if(r==='S'&&!h.c&&hideCell(P.x,P.z))top+='<br><span class="hid">Versteckt ('+hideName(P.x,P.z)+')</span>';
    set(el,'top',top);
    set(el,'funk',L.funk,!L.funk);
    const caught=!!h.c;
    set(el,'kRun',(L.run?'Rennen: an':'Rennen')+(pc?' (R)':''));const rb=el.querySelector('[data-k="kRun"]');if(rb)rb.classList.toggle('on',L.run);
    set(el,'kSit',(P.sit?'Aufstehen':'Sitzen')+(pc?' (C)':''));const sb=el.querySelector('[data-k="kSit"]');if(sb)sb.classList.toggle('on',!!P.sit);
    set(el,'kView',(L.view==='top'?'Sicht: oben':'Sicht: hinten')+(pc?' (V)':''));
    /* Etappe A: Schleichen, eigene Lautstärke, laufende Wirkungen */
    set(el,'kSn',(L.sneak?'Schleichen: an':'Schleichen')+(pc?' (X)':''),caught);const snb=el.querySelector('[data-k="kSn"]');if(snb)snb.classList.toggle('on',L.sneak);
    const ns=on_(h,'ns',ctx.t),vl=ns?0:L.vol;
    set(el,'vol',r==='S'&&!caught?'Lautstärke: <span class="vm v'+vl+'"><i></i><i></i><i></i></span> <b class="c'+vl+'">'+(ns?'keine Spur':NOISE_TXT[vl])+'</b>':'',r!=='S'||caught);
    const fx=[];for(const id of IT_IDS)if(on_(h,id,ctx.t))fx.push(CFG.ITEMS[id].name+' '+Math.ceil(h.e[id]-ctx.t)+' s');if(on_(h,'bu',ctx.t))fx.push('Erschreckt!');
    set(el,'fx',fx.join(' · '),!fx.length||caught);
    for(const j of(r==='H'?JK_H:JK_S)){const n=h.j[j]||0,J=CFG.JK[j],act=(h.e[j]||0)>ctx.t,k=(r==='H'?JK_H:JK_S).indexOf(j),start=(r==='H'?JK_H0:JK_S0).includes(j);
      /* gefundene Joker erscheinen erst, wenn man sie hat. Am Handy verschwinden benutzte ganz (Platz) */
      const gone=n<=0&&!act&&(!start||G.touch);
      const e=set(el,'j_'+j,'<b>'+J.name+'</b><small>'+(act?'aktiv '+Math.ceil(h.e[j]-ctx.t)+' s':n>0?(n>1?n+'x ':'')+'bereit':'benutzt')+'</small>'+(pc?'<u>'+JK_KN[k]+'</u>':''),caught||gone);
      if(e){e.disabled=n<=0&&!act;e.classList.toggle('on',act);}}
    for(const id of SLOTS){const e=set(el,'s_'+id,slotHtml(ctx,id,h),caught);if(e){if(!e._ic){e._ic=1;const f=FOOD.find(q=>q.id===id);e.style.setProperty('--ic',f?f.col:id==='fl'?'#7fc8f0':'#8a8a99');}const n=id==='fl'?h.fl:id==='hy'?1:(h.iv[id]||0);e.classList.toggle('none',n<=0);}}
    for(let k=0;k<CFG.IT.SLOTS;k++){const id=h.it[k],I=CFG.ITEMS[id];
      const e=set(el,'i_'+k,I?'<i style="background:'+I.col+'"></i><b>'+(G.touch?I.short:I.name)+'</b><em>'+I.txt+'</em>'+(pc?'<u>'+IT_KN[k]+'</u>':''):'<b class="no">leer</b>'+(pc?'<u>'+IT_KN[k]+'</u>':''),caught);
      if(e){e.classList.toggle('none',!I);const bc=I?I.col:'#3a2d55';if(e._bc!==bc){e._bc=bc;e.style.borderLeftColor=bc;}}}
    for(const k of['kRun','kSit','kView']){const e=el.querySelector('[data-k="'+k+'"]');if(e&&e.hidden!==caught)e.hidden=caught;}
    for(const q of['.zhInv','.zhJk','.zhIt']){const e=el.querySelector(q);if(e&&e.hidden!==caught)e.hidden=caught;}
    document.body.classList.toggle('zh-out',caught&&!L.ghost);document.body.classList.toggle('zh-ghost',caught&&L.ghost);
    drawPanel(ctx);drawSpec(ctx);}
  /* Fenster: Shop, Karte (Handy), Hilfe, Erwischt */
  function openPan(ctx,p){L.pan=L.pan===p&&p!=='caught'?'':p;L.panSig='';drawPanel(ctx);}
  function drawPanel(ctx){const el=ctx.el;if(!el)return;const pe=el.querySelector('[data-k="pan"]');if(!pe)return;const h=meStat(ctx);
    if(L.pan==='shop'&&(!h||h.c||hyp(P.x-SHOP_PT.x,P.z-SHOP_PT.z)>5))L.pan='';
    let html='';const key=L.pan+'|'+myRole(ctx)+'|'+(L.pan==='round'?(ctx.s.rr||[]).length+'|':'')+(L.pan==='caught'?othersPlaying(ctx)+'|'+ctx.host:'');
    if(key===L.panSig){}
    else if(L.pan==='shop'){html='<div class="hd"><b>Shop</b><span class="co" data-e="co">'+fmtC(h.co)+' Münzen</span><button type="button" data-pa="close" class="x">Zu</button></div><div class="gr">'+
        FOOD.map(f=>{const n=h.iv[f.id]||0,poor=h.co<f.cost,ef=[];const e=f.e;if(e[0])ef.push((e[0]>0?'+':'')+e[0]+' Leben');if(e[1])ef.push((e[1]>0?'+':'')+e[1]+' Hunger');if(e[2])ef.push('+'+e[2]+' Ausdauer');if(e[3])ef.push((e[3]>0?'+':'')+e[3]+' Durst');
          return'<button type="button" class="it" data-pa="buy:'+f.id+'"><i style="background:'+f.col+'"></i><b>'+f.name+'</b><small>'+ef.join(', ')+'</small><em data-e="'+f.id+'" class="'+(poor?'poor':'')+'">'+(f.cost?f.cost+' Münzen':'Gratis')+' · hast '+n+'</em></button>';}).join('')+'</div>';}
    else if(L.pan==='map'){html='<div class="hd"><b>Handy: Karte</b><span>'+(myRole(ctx)==='H'?'Rot = Jäger, blau = letzter Ping der Entkommer':'Blau = Entkommer, rot = Jäger (letzter Ping)')+'</span><button type="button" data-pa="close" class="x">Zu</button></div><canvas width="576" height="240"></canvas>';}
    else if(L.pan==='help'){const r=myRole(ctx);html='<div class="hd"><b>Hilfe</b><button type="button" data-pa="close" class="x">Zu</button></div><div class="tx">'+
        (r==='H'?'<p><b>Du bist Jäger.</b> Fang alle Entkommer, bevor die Zeit um ist. Ein Schlag macht 100 Schaden. Alle 2 Minuten siehst du, wo die Entkommer sind.</p>':
                 '<p><b>Du bist Entkommer.</b> Lass dich nicht fangen! Wenn bei Ablauf der Zeit noch einer von euch frei ist, gewinnt ihr. Alle 3 Minuten siehst du, wo alle sind.</p>')+
        '<p><b>Balken:</b> Rennen kostet viel Ausdauer, Durst und Hunger. Sitzen füllt die Ausdauer. Ist Hunger oder Durst leer, verlierst du Leben.</p>'+
        '<p><b>Essen und Trinken:</b> Im Shop ('+G.esc((MAP&&MAP.shopTxt)||'Haus mit dem SHOP-Schild')+') gibt es Essen. Am Wasser kannst du trinken und deine Flasche füllen.</p>'+
        '<p><b>Joker:</b> Jeden Joker gibt es einmal. Joker-Kisten (goldenes Licht) geben einen neuen. Weitere Joker sind gut versteckt: in Büschen, Hinterhöfen und mitten im Feld. Sie glitzern erst, wenn du nah dran bist.</p>'+
        (r==='H'?'<p><b>Hören:</b> Laufende Entkommer machen Geräusche. Du siehst dann einen Ring, ungefähr da, wo es war.</p>':
                 '<p><b>Leise sein:</b> Rennen, Springen und Wasser sind laut, Gehen ist mittel, Schleichen ist leise, Stehen und Sitzen sind still. Jäger in der Nähe hören dich.</p>')+
        (r==='H'?'':'<p><b>Verstecke:</b> In Büschen, Kisten und Fässern sehen dich Jäger erst ganz aus der Nähe. Türen kannst du kurz zuschlagen (an der Tür antippen), dann kommen Jäger '+CFG.SLAM.T+' s nicht durch. Auf Fallen-Plätzen (Laub, Gitter, Klappe) kannst du eine Falle stellen.</p>')+
        (isShort(ctx)?'<p><b>Kurze Runden:</b> '+CFG.SR.N+' Runden, nach jeder Runde tauschen die Rollen. Wer insgesamt am längsten Entkommer bleibt, gewinnt.</p>':'')+
        '<p><b>Sachen:</b> Auf der Karte liegen Tempo-Trank, Rauchbombe, Köder, Fernglas und Türschloss. Du hast 3 Plätze.</p>'+
        '<p><b>Erwischt?</b> Dann kannst du als Geist herumschweben und alle 30 Sekunden einen Jäger mit „Buh!“ erschrecken.</p>'+
        '<p><b>Level:</b> Jede Minute gibt es XP. Mit jedem Level werden deine Balken größer.</p>'+
        (G.touch?'':'<p><b>Tasten:</b> W A S D laufen, Shift oder R rennen, X schleichen, C sitzen, Leertaste springen, M Karte, 1 bis 8 Inventar, 9 0 ß Sachen, J K L Ö Ä Ü Joker, B Buh (als Geist).</p>')+'</div>';}
    else if(L.pan==='round'){const s=ctx.s,rd=(s.rd|0),w=s.rw&&s.rw[rd],nr=myRole(ctx)==='H'?'Entkommer':'Jäger';
      html='<div class="hd"><b>Runde '+(rd+1)+' von '+CFG.SR.N+' vorbei</b><span>'+(s.pz>ctx.t?'Weiter in wenigen Sekunden':'')+'</span><button type="button" data-pa="close" class="x">Zu</button></div><div class="tx"><p>'+(w?'Die Entkommer haben gewonnen.':'Die Jäger haben alle gefangen.')+' Jetzt tauschen die Rollen: <b>Du wirst '+nr+'.</b></p></div>'+srTable(ctx);}
    else if(L.pan==='caught'){const solo=!othersPlaying(ctx);html='<div class="hd"><b>Erwischt!</b></div><div class="tx"><p>Du bist raus. Als Geist kannst du herumschweben und die Jäger mit „Buh!“ erschrecken. Oder du schaust zu.</p></div>'+
        '<div class="bt"><button type="button" class="go" data-pa="ghost">Als Geist</button><button type="button" class="go2" data-pa="spec">Zuschauen</button><button type="button" data-pa="quit">'+(solo||!ctx.host?'Aufhören':'Aufhören (für alle)')+'</button></div>';}
    if(key!==L.panSig){L.panSig=key;pe.innerHTML=html;pe.className='zhPan p_'+L.pan;}
    if(L.pan==='shop'&&h){const up=(k,t,c)=>{const e=pe.querySelector('[data-e="'+k+'"]');if(!e)return;if(e.textContent!==t)e.textContent=t;if(c!=null&&e.className!==c)e.className=c;};
      up('co',fmtC(h.co)+' Münzen');for(const f of FOOD)up(f.id,(f.cost?f.cost+' Münzen':'Gratis')+' · hast '+(h.iv[f.id]||0),h.co<f.cost?'poor':'');}
    if(pe.hidden!==!L.pan)pe.hidden=!L.pan;
    if(L.pan==='map')drawMap(ctx,pe.querySelector('canvas'));}
  function othersPlaying(ctx){for(let a=0;a<4;a++){if(a===ctx.me||!realHuman(ctx,a))continue;const h=stOf(ctx,a);if(h&&!h.c)return true;}return false;}
  function drawSpec(ctx){const el=ctx.el;if(!el)return;const h=meStat(ctx),on=!!h&&!!h.c&&L.specOn&&!L.ghost,pc=!G.touch;
    let html='';if(on){const t=L.spec>=0?L.spec:-1;html='Du schaust zu: <b>'+(t>=0?(realHuman(ctx,t)?G.esc(nameOf(ctx,t))+' (':'')+labelOf(ctx,t)+(realHuman(ctx,t)?')':'')+(roleOf(ctx,t)==='H'?' Jäger':' Entkommer'):'-')+'</b> <button type="button" data-pa="next">Nächster</button><button type="button" data-pa="ghost">Als Geist</button><button type="button" data-pa="quit">Aufhören</button>';}
    set(el,'spec',html,!on);
    /* Etappe A: Leiste für den Geist. Buh-Knopf zeigt die Wartezeit */
    const gh=!!h&&!!h.c&&L.ghost;let g2='';
    if(gh){const w=Math.ceil(buhCd(ctx)-(ctx.t-h.bt)),hn=nearHunter(ctx);
      g2='<span class="t">Du bist ein Geist</span><button type="button" class="buh'+(w>0?' wait':hn?' ready':'')+'" data-pa="buh">'+(w>0?'Buh in '+w+' s':'Buh!')+(pc?' (B)':'')+'</button>'+
        '<button type="button" data-pa="spec">Zuschauen</button><button type="button" data-pa="quit">Aufhören</button>';}
    set(el,'gh',g2,!gh);}
  /* nächster Jäger für den Geist (für den Buh-Knopf) */
  function nearHunter(ctx){for(const j of actorTeam(ctx,'H')){const q=posOf(ctx,j);if(q&&hyp(q.x-P.x,q.z-P.z)<CFG.GHOST.R)return true;}return false;}
  /* Handy-Karte */
  const MC={[K.KI]:'#a0703a',[K.FS]:'#7a4a28',[K.BX]:'#8a5a2c',[K.CN]:'#6070a0',[K.MW]:'#77777f',[K.BR]:'#a07040',[K.ST]:'#9a9aa2',[K.PL]:'#8a5a2c',[K.TW]:'#8c8c94',[K.TK]:'#4a3018',[K.LG]:'#6b4526',[K.GA]:'#b7b1a8',[K.GR]:'#5fa148',[K.RD]:'#55565c',[K.PV]:'#b7b1a8',[K.SO]:'#7a5434',[K.CR]:'#8a6a3a',[K.WA]:'#3f8fe0',[K.WL]:'#3b3030',[K.FL]:'#a07850',[K.DR]:'#a07850',[K.TR]:'#2d6a2a',[K.HE]:'#2a5a26',[K.IS]:'#78c060',[K.CT]:'#6b4526',[K.BU]:'#3d8a36',[K.SA]:'#e8d8a0',[K.CO]:'#c9b23a',[K.FO]:'#9ab'};
  function mapBase(){if(mapBaseC)return mapBaseC;const c=document.createElement('canvas');c.width=GW;c.height=GH;const g=c.getContext('2d');
    for(let z=0;z<GH;z++)for(let x=0;x<GW;x++){const i=gi(x,z);let k=GRID[i];const pc=PAL[k===K.TR||k===K.BU?-1:k];g.fillStyle=pc?'rgb('+pc.map(v=>Math.round(v*255)).join(',')+')':(MC[k]||'#000');if(HGT[i]>0&&k!==K.ST)g.fillStyle=k===K.PL?'#8a5a2c':'#8c8c94';g.fillRect(x,z,1,1);}
    for(const H of HOUSES)if(H.shop||H.hut){g.fillStyle=H.shop?'#e0453c':'#7a1010';g.fillRect(H.x0,H.z0,H.x1-H.x0+1,H.z1-H.z0+1);}
    mapBaseC=c;return c;}
  function drawMap(ctx,cv){if(!cv)return;const g=cv.getContext('2d'),sx=cv.width/GW,sz=cv.height/GH;g.imageSmoothingEnabled=false;g.drawImage(mapBase(),0,0,cv.width,cv.height);
    g.font='bold 13px system-ui';g.textAlign='center';g.textBaseline='middle';
    const dot=(x,z,col,txt,r)=>{g.fillStyle=col;g.beginPath();g.arc(x*sx,z*sz,r||6,0,7);g.fill();g.strokeStyle='#000';g.lineWidth=2;g.stroke();if(txt){g.fillStyle='#fff';g.strokeText(txt,x*sx,z*sz-14);g.fillText(txt,x*sx,z*sz-14);}};
    g.fillStyle='#fff';g.strokeStyle='#000';g.lineWidth=3;for(const t of MI.labels||[]){g.strokeText(t[0],t[1]*sx,t[2]*sz);g.fillText(t[0],t[1]*sx,t[2]*sz);}
    const mr=myRole(ctx),s=ctx.s;
    /* letzter Ping für mein Team */
    const pg=(s.pg||[]).find(p=>p.t===(mr==='H'?'h':'e'));
    if(pg)for(const q of pg.l){const col=q[2][0]==='H'?PCOL.H:PCOL.S;g.globalAlpha=.75;dot(q[0],q[1],col,q[2]+' ('+mmss(ctx.t-pg.at)+')',5);g.globalAlpha=1;}
    /* mein Team live */
    for(let a=0;a<NA;a++){if(a===ctx.me||roleOf(ctx,a)!==mr)continue;const h=stOf(ctx,a);if(h&&h.c)continue;const q=posOf(ctx,a);if(q)dot(q.x,q.z,PCOL[mr],labelOf(ctx,a),5);}
    if(s.cr)dot(s.cr.x,s.cr.z,'#ffd24a','Kiste',7);
    if(mr==='S')for(const t of s.tp||[])if(t[2]===ctx.me||roleOf(ctx,t[2])==='S')dot(t[0],t[1],'#8a5a2c','Falle',4);
    const meP=L.specOn&&L.spec>=0?posOf(ctx,L.spec):{x:P.x,z:P.z};if(meP)dot(meP.x,meP.z,'#ffd24a','du',7);}

  /* ================= Tipps (Funk) und Warnungen ================= */
  function funk(t,sec){L.funk=G.esc(t);L.funkT=sec||7;}
  function tips(ctx,dt){const me=ctx.me,h=meStat(ctx);if(me<0||!h||h.c)return;const mr=myRole(ctx),k=kq(ctx);
    if(L.funkT>0){L.funkT-=dt;if(L.funkT<=0)L.funk='';}
    L.warnT-=dt;L.tipT-=dt;
    if(mr==='S'&&ctx.t>=headT(ctx)){let nd=1e9;for(const a of actorTeam(ctx,'H')){const q=posOf(ctx,a);if(q)nd=Math.min(nd,hyp(q.x-P.x,q.z-P.z));}
      if(nd<CFG.NEAR){L.beatT-=dt;if(L.beatT<=0){L.beatT=clamp(nd/14,.35,1);G.beep(70,.12,'sine',.07);setTimeout(()=>G.beep(62,.12,'sine',.06),140);}
        if(L.warnT<=0){L.warnT=10;funk('Achtung! Ein Jäger ist ganz nah!',4);}}}
    if(L.tipT<=0){L.tipT=CFG.TIP*Math.max(.15,k);
      /* Durst und Hunger zuerst */
      if(h.D<h.mD*.25){funk('Du hast Durst! Trink am Wasser oder kauf Wasser im Shop.');return;}
      if(h.H<h.mH*.25){funk('Du hast Hunger! Im Shop gibt es Essen.');return;}
      if(h.A<15){funk('Du bist müde. Setz dich kurz hin, dann kommt die Ausdauer zurück.');return;}
      if(ctx.t<headT(ctx))return;
      if(mr==='H'){const l=actorTeam(ctx,'S').filter(a=>free(ctx,a)&&!((stOf(ctx,a).e.tn||0)>ctx.t));if(!l.length)return;const q=posOf(ctx,l[Math.floor(Math.random()*l.length)]);if(q)funk('Funk: Ein Entkommer ist '+areaName(q.x,q.z)+'.');}
      else{const l=actorTeam(ctx,'H');const q=posOf(ctx,l[Math.floor(Math.random()*l.length)]);if(q)funk('Funk: Ein Jäger ist '+areaName(q.x,q.z)+'.');}}}

  G.css(`
#ptOv .zhP{pointer-events:none;font:600 13px var(--f-body,system-ui);color:#fff}
#ptOv .zhP button{pointer-events:auto}#ptOv .zhP [hidden]{display:none!important}
#ptOv .zhBars{position:fixed;left:8px;top:56px;width:176px;background:rgba(20,14,32,.82);border:2px solid #0b0f0c;border-radius:10px;padding:4px 6px;display:flex;flex-direction:column;gap:3px}
#ptOv .zhR{font-size:13px}
#ptOv .zb{position:relative;height:15px;border-radius:6px;background:rgba(0,0,0,.45);overflow:hidden;border:1px solid #0b0f0c}
#ptOv .zb i{position:absolute;left:0;top:0;bottom:0;transition:width .25s}
#ptOv .zbL i{background:linear-gradient(#ff6b5e,#d4372b)}#ptOv .zbA i{background:linear-gradient(#ffe27a,#e0b31c)}#ptOv .zbH i{background:linear-gradient(#8fe870,#3f9d2f)}#ptOv .zbD i{background:linear-gradient(#7fc8f0,#3f8fe0)}
#ptOv .zb span{position:relative;display:block;font-size:11px;line-height:14px;padding-left:5px;text-shadow:0 1px 2px #000;white-space:nowrap}
#ptOv .zhLv{font-size:11.5px;opacity:.95}#ptOv .zhLv b{color:#ffd24a}
#ptOv .zhTop{font-size:12px;border-top:1px solid rgba(255,255,255,.2);padding-top:2px}#ptOv .zhTop b{color:#ffd24a}
#ptOv .zhBtns .hb{background:#58b368;color:#0d240f}
#ptOv .zhFunk{position:fixed;left:50%;top:128px;transform:translateX(-50%);max-width:60vw;background:rgba(10,30,20,.88);border:2px solid #58b368;border-radius:10px;padding:3px 10px;font-size:14px;color:#cfffbf;text-align:center}
#ptOv .zhBtns{position:fixed;right:8px;top:64px;display:flex;flex-direction:column;gap:6px}
#ptOv .zhBtns button{min-height:42px;min-width:112px;padding:2px 10px;font-size:13.5px;background:#3a2d55}
#ptOv .zhBtns button.on{background:#e0b31c;color:#1b1300}
#ptOv .zhBtns button[data-k="kMap"]{background:#2b2b33;border:2px solid #8a8a99}
#ptOv .zhJk{position:fixed;left:50%;transform:translateX(-50%);bottom:112px;display:flex;gap:6px}
#ptOv .zhJk button{min-height:44px;min-width:88px;padding:2px 8px;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.1;background:#6a3fb0;position:relative}
#ptOv .zhJk button b{font-size:13px}#ptOv .zhJk button small{font-size:10.5px;opacity:.9}
#ptOv .zhJk button.on{background:#ffd24a;color:#1b1300}#ptOv .zhJk button:disabled{opacity:.4}
#ptOv .zhInv{position:fixed;left:50%;transform:translateX(-50%);bottom:8px;display:grid;grid-template-columns:repeat(4,98px);gap:4px;background:rgba(20,14,32,.75);border:2px solid #0b0f0c;border-radius:10px;padding:4px}
#ptOv .zhInv button{min-height:46px;padding:2px 4px;display:grid;grid-template-columns:16px 1fr;grid-template-rows:auto auto;column-gap:4px;text-align:left;background:#3a2d55;border-bottom-width:3px;position:relative}
#ptOv .zhInv button i{grid-row:1/3;width:14px;height:14px;border-radius:4px;border:2px solid #0b0f0c;align-self:center}
#ptOv .zhInv button b{font-size:11px;white-space:nowrap;overflow:hidden}#ptOv .zhInv button em{font-style:normal;font-size:11px;color:#9fe870}
#ptOv .zhInv button.none{opacity:.45}
#ptOv .zhP u{position:absolute;right:3px;top:1px;font-size:9px;text-decoration:none;opacity:.7}
#ptOv .zhPan{position:fixed;left:50%;top:52%;transform:translate(-50%,-50%);width:min(620px,94vw);max-height:76vh;overflow:auto;background:rgba(36,27,53,.97);border:3px solid #0b0f0c;border-radius:16px;padding:8px 12px;pointer-events:auto;z-index:3}
#ptOv .zhPan .hd{display:flex;gap:10px;align-items:center;margin-bottom:6px}#ptOv .zhPan .hd b{font:400 21px var(--f-display,system-ui);color:#ffd24a;flex:0 0 auto}
#ptOv .zhPan .hd span{flex:1;font-size:12px;opacity:.85;text-align:left}#ptOv .zhPan .hd .co{color:#9fe870;font-size:15px;opacity:1}
#ptOv .zhPan .x{min-height:36px;padding:0 14px;background:#7a2f2a;margin-left:auto}
#ptOv .zhPan .gr{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:6px}
#ptOv .zhPan .it{display:grid;grid-template-columns:22px 1fr;grid-template-rows:auto auto auto;column-gap:8px;text-align:left;min-height:58px;padding:5px 8px;background:#3a2d55}
#ptOv .zhPan .it i{grid-row:1/4;width:20px;height:20px;border-radius:6px;border:2px solid #0b0f0c;align-self:center}
#ptOv .zhPan .it small{font:500 11.5px var(--f-body,system-ui);opacity:.85}#ptOv .zhPan .it em{font-style:normal;color:#9fe870;font-size:12.5px}#ptOv .zhPan .it em.poor{color:#ff8a7a}
#ptOv .zhPan canvas{width:100%;height:auto;border-radius:8px;border:2px solid #0b0f0c;display:block;image-rendering:pixelated}
#ptOv .zhPan .tx p{margin:4px 0;font-weight:500;line-height:1.35;text-align:left}
#ptOv .zhPan .bt{display:flex;gap:8px;justify-content:center;margin-top:8px}#ptOv .zhPan .go{background:#58b368;color:#0d240f;min-width:150px}
#ptOv .zhSpec{position:fixed;left:50%;bottom:10px;transform:translateX(-50%);background:rgba(20,14,32,.9);border:2px solid #0b0f0c;border-radius:12px;padding:4px 6px 4px 12px;display:flex;gap:8px;align-items:center;pointer-events:auto;white-space:nowrap}
#ptOv .zhSpec button{min-height:38px;padding:0 12px;font-size:13px}
#zhTags{position:fixed;inset:0;pointer-events:none;z-index:5}.zhTag{position:absolute;left:0;top:0;font:800 13px system-ui;text-shadow:0 1px 3px #000,0 0 2px #000;white-space:nowrap;padding:0 5px;border-radius:6px}
.zhTag.me{background:rgba(255,210,74,.92);color:#1b1300!important;text-shadow:none}.zhTag.pg{font-size:15px}.zhTag.edge{background:rgba(20,14,32,.78);border:2px solid currentColor;font-size:13px}
body.zh-on #ptOv .gm{pointer-events:none;left:0;right:0;top:0;bottom:0;width:auto;transform:none}
body.zh-on #ptOv .bar .tm{min-width:58px}
body.zh-on #ptOv .hint{display:none!important}
body.zh-out #cross,body.zh-out #tDL,body.zh-out #tDR,body.zh-out #tJump,body.zh-out #tAtk,body.zh-out #tEat,body.zh-on #stam,body.zh-on #who,body.zh-on #hotbar,body.zh-on #mpTags,body.zh-on #ptTags{display:none!important}
body.zh-hurt #ptOv{box-shadow:inset 0 0 90px rgba(255,30,20,.55)}
body.zh-blind #ptOv{background:rgba(5,4,10,.55)}
#ptOv .zhPick{position:fixed;right:max(16px,calc(50% - 620px));top:50%;transform:translateY(-50%);width:300px;background:rgba(36,27,53,.96);border:3px solid #0b0f0c;border-radius:16px;padding:10px 12px;display:flex;flex-direction:column;gap:8px;pointer-events:auto;text-align:center}
#ptOv .zhPick .pt{font:400 22px var(--f-display,system-ui);color:#ffd24a}
#ptOv .zhPick .pk{min-height:60px;display:flex;flex-direction:column;align-items:center;justify-content:center;position:relative;border:3px solid #0b0f0c;line-height:1.15;padding:2px 8px}
#ptOv .zhPick .pk b{font-size:18px}#ptOv .zhPick .pk b span{font-size:14px;opacity:.9}#ptOv .zhPick .pk small{font-size:12px;opacity:.9;font-weight:500}
#ptOv .zhPick .pkS{background:#2a64a8}#ptOv .zhPick .pkH{background:#9a2f28}#ptOv .zhPick .pkR{background:#4a3f66}
#ptOv .zhPick .pk.on{border-color:#ffd24a;box-shadow:0 0 0 3px #ffd24a,0 0 14px rgba(255,210,74,.6)}
#ptOv .zhPick .pk.on::before{content:'Gewählt';position:absolute;left:5px;top:4px;font-size:10px;background:#ffd24a;color:#1b1300;border-radius:5px;padding:0 4px}
#ptOv .zhPick .ps{margin:0;font-size:14px;line-height:1.35}#ptOv .zhPick .ps i{font-style:normal;color:#ffb36b}
#ptOv .zhPick .ps em{display:block;font-style:normal;font-size:12px;opacity:.85;margin-top:3px}
body.zh-pick #ptOv .card{left:calc(50% - 170px)}
body.touch #ptOv .zhP{font-size:11.5px}
body.touch #ptOv .zhBars{top:40px;left:4px;width:150px;padding:2px 4px;gap:2px}body.touch #ptOv .zb{height:13px}body.touch #ptOv .zb span{font-size:10px;line-height:12px}body.touch #ptOv .zhR{font-size:11px}body.touch #ptOv .zhLv{font-size:10px}
body.touch #ptOv .zhTop{font-size:10px}
body.touch #ptOv .zhFunk{top:96px;font-size:12px;max-width:46vw}
body.touch #ptOv .zhBtns{top:44px;right:4px;display:grid;grid-template-columns:repeat(2,86px);gap:4px}body.touch #ptOv .zhBtns button{min-height:40px;min-width:0;font-size:12px;padding:0 4px}
body.touch #ptOv .zhJk{bottom:96px;left:calc(71% - 95px);transform:translateX(-50%);gap:4px}body.touch #ptOv .zhJk button{min-height:40px;min-width:0;width:60px;padding:0 2px}body.touch #ptOv .zhJk button b{font-size:11px}body.touch #ptOv .zhJk button small{font-size:9.5px}
body.touch #ptOv .zhInv{bottom:4px;left:calc(71% - 95px);transform:translateX(-50%);grid-template-columns:repeat(4,58px);gap:3px;padding:3px}body.touch #ptOv .zhInv button{min-height:40px;grid-template-columns:1fr;padding:1px 4px;border-left:5px solid var(--ic,#3a2d55)}body.touch #ptOv .zhInv button i{display:none}body.touch #ptOv .zhInv button b{font-size:9.5px}body.touch #ptOv .zhInv button em{font-size:10px}
body.touch #ptOv .zhPan{top:50%;max-height:88vh;width:min(560px,70vw);padding:5px 8px}body.touch #ptOv .zhPan .gr{grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:4px}body.touch #ptOv .zhPan .it{min-height:48px;padding:3px 6px}
body.touch.zh-pick #ptOv .card{left:6px;transform:translate(0,-50%);width:min(500px,calc(100vw - 296px))}
body.touch #ptOv .zhPick{right:6px;top:44px;transform:none;width:250px;padding:4px 7px;gap:5px;border-radius:12px}
body.touch #ptOv .zhPick .pt{font-size:16px}body.touch #ptOv .zhPick .pk{min-height:42px}body.touch #ptOv .zhPick .pk.on::before{display:none}body.touch #ptOv .zhPick .pk b{font-size:15px}body.touch #ptOv .zhPick .pk b span{font-size:12px}
body.touch #ptOv .zhPick .pk small{font-size:10.5px}body.touch #ptOv .zhPick .ps{font-size:12px;line-height:1.25}body.touch #ptOv .zhPick .ps em{font-size:10.5px;margin-top:1px}
body.touch #ptOv .zhPan.p_map{width:min(600px,74vw)}body.touch #ptOv .zhPan .hd b{font-size:17px}
/* Etappe A: Lautstärke, Wirkungen, Sachen, Geist, Buh */
#ptOv .zhVol{font-size:11.5px;display:flex;align-items:center;gap:5px}
#ptOv .zhVol .vm{display:inline-flex;gap:2px;align-items:flex-end;height:12px}
#ptOv .zhVol .vm i{display:block;width:7px;background:rgba(255,255,255,.18);border-radius:2px;border:1px solid rgba(0,0,0,.5)}
#ptOv .zhVol .vm i:nth-child(1){height:5px}#ptOv .zhVol .vm i:nth-child(2){height:8px}#ptOv .zhVol .vm i:nth-child(3){height:12px}
#ptOv .zhVol .v1 i:nth-child(1){background:#9fe870}#ptOv .zhVol .v2 i:nth-child(-n+2){background:#ffd24a}#ptOv .zhVol .v3 i{background:#ff6b5e}
#ptOv .zhVol b.c0{color:#9fd0ff}#ptOv .zhVol b.c1{color:#9fe870}#ptOv .zhVol b.c2{color:#ffd24a}#ptOv .zhVol b.c3{color:#ff7a6a}
#ptOv .zhFx{font-size:11px;color:#ffd24a}
#ptOv .zhBtns button[data-k="kSn"]{background:#2f5a3a}#ptOv .zhBtns button[data-k="kSn"].on{background:#58b368;color:#0d240f}
#ptOv .zhIt{position:fixed;left:calc(50% + 216px);bottom:8px;width:156px;display:flex;flex-direction:column;gap:3px;background:rgba(20,14,32,.75);border:2px solid #0b0f0c;border-radius:10px;padding:3px 4px 4px}
#ptOv .zhIt .ttl{font-size:11px;opacity:.85;padding-left:3px}
#ptOv .zhIt button{min-height:29px;padding:1px 6px;display:grid;grid-template-columns:14px 1fr;grid-template-rows:auto auto;column-gap:5px;text-align:left;background:#3a2d55;position:relative;line-height:1.05}
#ptOv .zhIt button i{grid-row:1/3;width:12px;height:12px;border-radius:4px;border:2px solid #0b0f0c;align-self:center}
#ptOv .zhIt button b{font-size:11.5px;white-space:nowrap;overflow:hidden}#ptOv .zhIt button b.no{grid-column:1/3;opacity:.55;font-weight:500}
#ptOv .zhIt button em{font-style:normal;font-size:9.5px;color:#cfe8ff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#ptOv .zhIt button.none{background:rgba(58,45,85,.55)}
#ptOv .zhGh{position:fixed;left:50%;bottom:10px;transform:translateX(-50%);background:rgba(20,14,32,.9);border:2px solid #8f86c9;border-radius:12px;padding:4px 6px 4px 12px;display:flex;gap:8px;align-items:center;pointer-events:auto;white-space:nowrap}
#ptOv .zhGh .t{color:#e8f0ff;font-size:14px}
#ptOv .zhGh button{min-height:42px;padding:0 14px;font-size:13.5px}
#ptOv .zhGh .buh{background:#6a5ab8;min-width:118px;font-size:16px}#ptOv .zhGh .buh.ready{background:#c8bbff;color:#1b1300;box-shadow:0 0 14px #c8bbff}#ptOv .zhGh .buh.wait{opacity:.6}
#ptOv .zhPan .go2{background:#4a6ad0;min-width:130px}
body.zh-ghost #cross,body.zh-ghost #tDL,body.zh-ghost #tDR,body.zh-ghost #tJump,body.zh-ghost #tAtk,body.zh-ghost #tEat{display:none!important}
body.zh-buh #gl{filter:blur(3px) grayscale(.5)}body.zh-buh #ptOv{box-shadow:inset 0 0 130px rgba(190,200,255,.65)}
body.touch #ptOv .zhJk{max-width:264px;flex-wrap:wrap-reverse;justify-content:center}
body.touch #ptOv .zhIt{left:auto;right:4px;bottom:auto;top:182px;width:auto;flex-direction:row;padding:3px;gap:3px}body.touch #ptOv .zhIt .ttl{display:none}
body.touch #ptOv .zhIt button{width:56px;min-height:38px;grid-template-columns:1fr;padding:1px 3px;border-left:5px solid #3a2d55}body.touch #ptOv .zhIt button i{display:none}body.touch #ptOv .zhIt button em{display:none}
body.touch #ptOv .zhIt button b{font-size:10.5px;white-space:normal}
body.touch #ptOv .zhVol{font-size:10px}body.touch #ptOv .zhFx{font-size:10px}
body.touch #ptOv .zhGh{left:auto;right:6px;bottom:8px;transform:none;flex-direction:column;align-items:stretch;gap:4px;padding:4px}body.touch #ptOv .zhGh .t{font-size:12px;text-align:center}
/* Etappe B/C: Karte und Modus wählen, Versteck-Anzeige, Ergebnistafel, Abzeichen */
#ptOv .zhPick .pt2{font-size:12px;opacity:.85;margin:2px 0 -4px;text-align:left}
#ptOv .zhPick .mg{display:grid;grid-template-columns:repeat(5,1fr);gap:4px}
#ptOv .zhPick .mg.zmd{grid-template-columns:1fr 1fr}
#ptOv .zhPick .km{min-height:36px;padding:0 2px;font-size:12.5px;background:#3a2d55;border:3px solid #0b0f0c;border-bottom:5px solid var(--mc)}
#ptOv .zhPick .kd{min-height:40px;padding:1px 4px;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.1;background:#3a2d55;border:3px solid #0b0f0c}
#ptOv .zhPick .kd b{font-size:13px}#ptOv .zhPick .kd small{font-size:10.5px;opacity:.85}
#ptOv .zhPick .km.on,#ptOv .zhPick .kd.on{border-color:#ffd24a;background:#5a4a20;box-shadow:0 0 8px rgba(255,210,74,.6)}
#ptOv .zhPick .km.ro,#ptOv .zhPick .kd.ro{opacity:.6}#ptOv .zhPick .km.ro.on,#ptOv .zhPick .kd.ro.on{opacity:1}
#ptOv .zhPick .pm{margin:0;font-size:12px;line-height:1.3}#ptOv .zhPick .pm i{font-style:normal;color:#ffb36b}
#ptOv .zhTop .hid{color:#9fe870}
#ptOv .zhRes{width:100%;border-collapse:collapse;font-size:12.5px;margin:6px 0}
#ptOv .zhRes th{font-size:11px;opacity:.8;font-weight:600;padding:1px 4px}#ptOv .zhRes td{padding:2px 4px;border-top:1px solid rgba(255,255,255,.12);text-align:center;white-space:nowrap}
#ptOv .zhRes td:first-child{text-align:left}#ptOv .zhRes tr.me td{background:rgba(255,210,74,.18)}#ptOv .zhRes i{font-style:normal;color:#ff9a8a}#ptOv .zhRes .cr{color:#ffd24a}
#ptOv .zhBdg{display:flex;flex-wrap:wrap;gap:4px;justify-content:center;align-items:center;margin:4px 0;font-size:12px}
#ptOv .zhBdg .b{border:2px solid var(--bc);border-radius:9px;padding:1px 7px;background:rgba(0,0,0,.25)}#ptOv .zhBdg .b.nw{background:var(--bc);color:#1b1300;box-shadow:0 0 10px var(--bc)}
.zhBi{display:inline-block;width:22px;height:22px;border-radius:50%;border:3px solid #0b0f0c;box-shadow:inset 0 0 0 2px rgba(255,255,255,.35)}
body.touch #ptOv .zhPick{width:272px;gap:4px;display:grid;grid-template-columns:repeat(3,1fr);column-gap:4px}
body.touch #ptOv .zhPick>*{grid-column:1/4}body.touch #ptOv .zhPick>.pk{grid-column:auto;min-height:42px;padding:0 2px}
body.touch #ptOv .zhPick .pk small{display:none}body.touch #ptOv .zhPick .pk b span{display:block;font-size:10px}
body.touch #ptOv .zhPick .mg{gap:3px}body.touch #ptOv .zhPick .km{min-height:42px;font-size:10.5px;border-width:2px;border-bottom-width:5px}
body.touch #ptOv .zhPick .kd{min-height:42px}body.touch #ptOv .zhPick .kd b{font-size:11.5px}body.touch #ptOv .zhPick .kd small{font-size:9.5px}
body.touch #ptOv .zhPick .pt2{font-size:10.5px;margin:0 0 -3px}body.touch #ptOv .zhPick .pm{font-size:10.5px}
body.touch #ptOv .zhRes{font-size:10.5px}body.touch #ptOv .zhRes td{padding:1px 2px}
#ptOv .card:has(.zhRes){max-height:calc(100vh - 16px);overflow-y:auto}body.touch #ptOv .card:has(.zhRes)>table:not(.zhRes),body.touch #ptOv .card:has(.zhRes)>.md{display:none}body.touch #ptOv .card:has(.zhRes) h2{margin:0}body.touch #ptOv .card:has(.zhRes){top:50%;width:min(600px,96vw)}body.touch #ptOv .zhRes{font-size:10px;margin:2px 0}body.touch #ptOv .zhRes td{padding:0 2px;line-height:1.25}
`);

  /* ================= Zeichnen ================= */
  const C={grass:[.42,.68,.32],road:[.3,.3,.33],pave:[.72,.7,.66],soil:[.45,.32,.2],sand:[.93,.85,.6],floor:[.62,.45,.28],earth:[.42,.3,.22],
    hedge:[.18,.42,.18],leaf:[.2,.52,.22],leaf2:[.26,.6,.25],trunk:[.45,.3,.17],corn:[.82,.74,.25],corn2:[.42,.62,.2],carrot:[.95,.5,.12],white:[.96,.96,.94],
    water:[.16,.36,.62],stone:[.66,.66,.7],dark:[.12,.11,.13],gold:[1,.82,.2],red:[.9,.2,.15],blue:[.25,.56,.9],wood:G.hex('#8a5a2c'),wood2:G.hex('#6b4526')};
  const vari=(x,z)=>.92+.1*(((x*73856093)^(z*19349663))%1000+1000)%1000/1000;
  function topCol(k,x,z){const v=vari(x,z);if(OBJK[k]&&inG(x,z))k=GND[gi(x,z)];if(k===K.HE||OBJK[k])k=K.GR;
    const pc=PAL[k];if(pc&&k!==K.WA){const t=k===K.GR?G.T_GRASS:k===K.RD||k===K.FL?undefined:k===K.SO?G.T_ERDE:G.T_STEIN;return[[pc[0]*v,pc[1]*v,pc[2]*v],t];}
    switch(k){
    case K.RD:return[[C.road[0]*v,C.road[1]*v,C.road[2]*v],undefined];case K.PV:case K.GA:return[[C.pave[0]*v,C.pave[1]*v,C.pave[2]*v],G.T_STEIN];
    case K.SO:case K.CR:case K.CO:return[[C.soil[0]*v,C.soil[1]*v,C.soil[2]*v],G.T_ERDE];case K.SA:return[[C.sand[0]*v,C.sand[1]*v,C.sand[2]*v],G.T_STEIN];
    case K.FL:case K.DR:case K.CT:return[[C.floor[0]*v,C.floor[1]*v,C.floor[2]*v],undefined];case K.WA:return[[.5*v,.45*v,.32*v],G.T_STEIN];
    case K.BR:return[[C.wood[0]*v,C.wood[1]*v,C.wood[2]*v],undefined];
    default:return[[C.grass[0]*v,C.grass[1]*v,C.grass[2]*v],G.T_GRASS];}}
  const flat=k=>k!==K.WA;
  /* Etappe B: Ränder höherer Felder (für Geländer und Zinnen): Nachbar tiefer als 0,7 */
  function lowEdges(i){const e=HGT[i],x=i%GW,z=(i/GW)|0,o=[];for(const d of[[1,0],[-1,0],[0,1],[0,-1]]){const X=x+d[0],Z=z+d[1];if(!inG(X,Z))continue;if(HGT[gi(X,Z)]<=e-.7)o.push(d);}return o;}
  function edgeBox(m,x,z,d,y0,y1,t,col,tex){const b=[d[0]>0?x+1-t:x,y0,d[1]>0?z+1-t:z,d[0]<0?x+t:x+1,y1,d[1]<0?z+t:z+1];if(!d[0]){b[0]=x;b[3]=x+1;}if(!d[1]){b[2]=z;b[5]=z+1;}m.box(null,b[0],b[1],b[2],b[3],b[4],b[5],col,1,tex);}
  function drawObj(m,w,k,x,z,i){const Y=Y0,v=vari(x,z),e=HGT[i];
    if(k===K.KI){/* offene Kiste: man steht darin */const c=G.tint(C.wood,[1,1,1],.08*v),dk=G.tint(C.wood,[0,0,0],.3);
      m.box(null,x+.04,Y,z+.04,x+.96,Y+.12,z+.96,dk);
      for(const q of[[x+.04,z+.04,x+.96,z+.16],[x+.04,z+.84,x+.96,z+.96],[x+.04,z+.16,x+.16,z+.84],[x+.84,z+.16,x+.96,z+.84]]){m.box(null,q[0],Y,q[1],q[2],Y+1.05,q[3],c);m.box(null,q[0]-.01,Y+.45,q[1]-.01,q[2]+.01,Y+.55,q[3]+.01,dk);}
      m.box(null,x+.9,Y,z+.15,x+1.02,Y+.9,z+.85,G.tint(c,[0,0,0],.12));}
    else if(k===K.FS){/* Fass: oben offen */const c=[.5*v,.32*v,.17*v],ir=[.3,.3,.34];
      m.box(null,x+.17,Y,z+.05,x+.83,Y+1.15,z+.12,c);m.box(null,x+.17,Y,z+.88,x+.83,Y+1.15,z+.95,c);m.box(null,x+.05,Y,z+.17,x+.12,Y+1.15,z+.83,c);m.box(null,x+.88,Y,z+.17,x+.95,Y+1.15,z+.83,c);
      for(const q of[[x+.1,z+.1],[x+.82,z+.1],[x+.1,z+.82],[x+.82,z+.82]])m.box(null,q[0],Y,q[1],q[0]+.08,Y+1.15,q[1]+.08,c);
      for(const y of[.22,.88])m.box(null,x+.03,Y+y,z+.03,x+.97,Y+y+.08,z+.97,ir);}
    else if(k===K.BX){const c=G.tint(C.wood,[1,1,1],.15*(v-.9)*5),dk=G.tint(C.wood,[0,0,0],.28);m.box(null,x+.03,Y,z+.03,x+.97,Y+1.3,z+.97,c);
      m.box(null,x,Y+.6,z,x+1,Y+.7,z+1,dk);m.box(null,x,Y+1.25,z,x+1,Y+1.33,z+1,dk);if((x*3+z)%4===0)m.box(null,x+.2,Y+1.33,z+.2,x+.8,Y+1.85,z+.8,c);}
    else if(k===K.LG){m.box(null,x,Y,z+.15,x+1,Y+.75,z+.85,[.42*v,.28*v,.15*v]);if(at(x-1,z)!==K.LG)m.box(null,x-.02,Y+.05,z+.2,x+.03,Y+.7,z+.8,[.72,.58,.38]);if(at(x+1,z)!==K.LG)m.box(null,x+.97,Y+.05,z+.2,x+1.02,Y+.7,z+.8,[.72,.58,.38]);}
    else if(k===K.TK){m.box(null,x+.08,Y,z+.08,x+.92,Y+8.2,z+.92,[.4,.27,.15]);}   /* Krone: drawRoofs (weg, wenn man oben im Baumhaus steht) */
    else if(k===K.ST){const c=MAP&&MAP.stair?MAP.stair:C.stone;m.box(null,x,Y,z,x+1,Y+e,z+1,G.tint(c,[0,0,0],.12),1,G.T_STEIN);m.box(null,x,Y+e-.06,z,x+1,Y+e,z+1,c,1,G.T_STEIN);}
    else if(k===K.TW){m.box(null,x,Y,z,x+1,Y+e,z+1,[.6*v,.6*v,.63*v],1,G.T_STEIN);
      for(const d of lowEdges(i)){edgeBox(m,x,z,d,Y+e,Y+e+.7,.28,[.55,.55,.58],G.T_STEIN);if((x+z)%2===0)edgeBox(m,x,z,d,Y+e+.7,Y+e+1.15,.28,[.55,.55,.58],G.T_STEIN);}}
    else if(k===K.PL){const c=C.wood,dk=G.tint(C.wood,[0,0,0],.3);m.box(null,x,Y+e-.16,z,x+1,Y+e,z+1,c);
      const ed=lowEdges(i);if(ed.length>=2||(x+z)%3===0)m.box(null,x+.42,Y,z+.42,x+.58,Y+e-.16,z+.58,dk);
      for(const d of ed){edgeBox(m,x,z,d,Y+e+.85,Y+e+.95,.1,dk);edgeBox(m,x,z,d,Y+e+.4,Y+e+.48,.08,dk);}
      if(ed.length)m.box(null,x+.44,Y+e,z+.44,x+.56,Y+e+.95,z+.56,dk);}}
  function drawStatic(m,w){const Y=Y0;
    /* Boden: 2x2 zusammenfassen, wenn gleich */
    for(let z=0;z<GH;z+=2)for(let x=0;x<GW;x+=2){const k=GRID[gi(x,z)];let same=!OBJK[k];if(same)for(const d of[[1,0],[0,1],[1,1]])if(GRID[gi(x+d[0],z+d[1])]!==k){same=false;break;}
      if(same&&k!==K.WA){const tc=topCol(k,x,z);m.top(x,z,x+2,z+2,Y,tc[0],1,tc[1]);continue;}
      for(const d of[[0,0],[1,0],[0,1],[1,1]]){const X=x+d[0],Z=z+d[1],kk=GRID[gi(X,Z)],tc=topCol(kk,X,Z);m.top(X,Z,X+1,Z+1,kk===K.WA?Y-CFG.WATER_D-.02:Y,tc[0],1,tc[1]);}}   /* Grund so tief, wie man im Wasser steht */
    /* Wasser: Ufer-Kanten und Oberfläche */
    const bank=(MAP&&MAP.bank)||C.sand;
    for(let z=0;z<GH;z++)for(let x=0;x<GW;x++){if(GRID[gi(x,z)]!==K.WA)continue;w.top(x,z,x+1,z+1,Y-.22,[1,1,1],.78,G.T_WASSER);
      for(const d of[[1,0],[-1,0],[0,1],[0,-1]]){const X=x+d[0],Z=z+d[1];if(!inG(X,Z)||GRID[gi(X,Z)]===K.WA)continue;
        const x0=d[0]>0?x+1:d[0]<0?x:x,x1=d[0]>0?x+1.05:d[0]<0?x-.05:x+1,z0=d[1]>0?z+1:d[1]<0?z:z,z1=d[1]>0?z+1.05:d[1]<0?z-.05:z+1;
        m.box(null,Math.min(x0,x1),Y-CFG.WATER_D-.05,Math.min(z0,z1),Math.max(x0,x1),Y,Math.max(z0,z1),GRID[gi(X,Z)]===K.BR?C.wood2:bank);}}
    /* Rand der Hochebene */
    for(let x=0;x<GW;x+=4){m.box(null,x,Y-6,-.3,x+4,Y,0,C.earth,1,G.T_ERDE);m.box(null,x,Y-6,GH,x+4,Y,GH+.3,C.earth,1,G.T_ERDE);}
    for(let z=0;z<GH;z+=4){m.box(null,-.3,Y-6,z,0,Y,z+4,C.earth,1,G.T_ERDE);m.box(null,GW,Y-6,z,GW+.3,Y,z+4,C.earth,1,G.T_ERDE);}
    /* Mauern, Theke, Hecke, Bäume, Büsche, Felder, Etappe B: Kisten, Fässer, Container, Burgmauer, Brücken, Treppen, Türme, Hochsitze */
    const hedge=(MAP&&MAP.hedge)||C.hedge,CNC=[[.75,.25,.2],[.2,.42,.7],[.25,.55,.3],[.85,.55,.15],[.55,.55,.58]];
    for(let z=0;z<GH;z++){let x=0;while(x<GW){const i=gi(x,z),k=GRID[i];
      if(k===K.WL){let x2=x;while(x2+1<GW&&GRID[gi(x2+1,z)]===K.WL&&HID[gi(x2+1,z)]===HID[i])x2++;const H=HOUSES[HID[i]],c=H?H.col:C.stone;
        m.box(null,x,Y,z,x2+1,Y+3,z+1,c,1,G.T_STEIN);m.box(null,x-.02,Y,z-.02,x2+1.02,Y+.4,z+1.02,G.tint(c,[0,0,0],.25));x=x2+1;continue;}
      if(k===K.HE){let x2=x;while(x2+1<GW&&GRID[gi(x2+1,z)]===K.HE)x2++;m.box(null,x,Y,z,x2+1,Y+1.6,z+1,hedge,1,G.T_GRASS);x=x2+1;continue;}
      if(k===K.MW){let x2=x;while(x2+1<GW&&GRID[gi(x2+1,z)]===K.MW)x2++;const c=(MAP&&MAP.wall)||[.62,.62,.66];m.box(null,x,Y,z,x2+1,Y+4.4,z+1,c,1,G.T_STEIN);
        m.box(null,x-.03,Y,z-.03,x2+1.03,Y+.6,z+1.03,G.tint(c,[0,0,0],.2),1,G.T_STEIN);
        for(let q=x;q<=x2;q++)if((q+z)%2===0&&(at(q,z-1)!==K.MW||at(q,z+1)!==K.MW||at(q-1,z)!==K.MW||at(q+1,z)!==K.MW))m.box(null,q+.05,Y+4.4,z+.05,q+.95,Y+5.1,z+.95,c,1,G.T_STEIN);
        x=x2+1;continue;}
      if(k===K.CN){let x2=x;while(x2+1<GW&&GRID[gi(x2+1,z)]===K.CN&&x2-x<5)x2++;const c=CNC[(x*7+z*3)%CNC.length],dk=G.tint(c,[0,0,0],.3);
        m.box(null,x+.02,Y,z+.04,x2+.98,Y+2.6,z+.96,c);for(let q=x+.25;q<x2+1;q+=.5)m.box(null,q,Y+.1,z+.01,q+.06,Y+2.5,z+.99,dk);m.box(null,x,Y+2.6,z,x2+1,Y+2.7,z+1,dk);x=x2+1;continue;}
      if(k===K.CT){m.box(null,x,Y,z+.1,x+1,Y+1.1,z+.9,C.wood);m.box(null,x-.02,Y+1.05,z,x+1.02,Y+1.15,z+1,G.hex('#c59850'));}
      else if(k===K.TR){const lv=vari(x,z),lc=(MAP&&MAP.leaf)||[.2,.5,.18];m.box(null,x+.3,Y,z+.3,x+.7,Y+3,z+.7,C.trunk);m.box(null,x-1,Y+2.6,z-1,x+2,Y+4.4,z+2,[lc[0]*lv,lc[1]*lv,lc[2]*lv]);m.box(null,x-.4,Y+4.4,z-.4,x+1.4,Y+5.4,z+1.4,[lc[0]*1.2*lv,lc[1]*1.16*lv,lc[2]*1.1*lv]);}
      else if(k===K.BU){m.box(null,x+.05,Y,z+.05,x+.95,Y+1.25,z+.95,C.leaf);m.box(null,x+.2,Y+1.1,z+.15,x+.8,Y+1.55,z+.75,C.leaf2);}
      else if(k===K.CR){if(x%2===0){m.box(null,x+.35,Y,z+.4,x+.65,Y+.2,z+.6,C.carrot);m.box(null,x+.3,Y+.2,z+.35,x+.7,Y+.6,z+.65,C.corn2);}}
      else if(k===K.CO){const h=2.1+.3*vari(z,x);m.box(null,x+.1,Y,z+.1,x+.9,Y+h,z+.9,(x+z)%2?C.corn2:G.tint(C.corn2,C.corn,.3));m.box(null,x+.3,Y+h-.4,z+.3,x+.7,Y+h+.15,z+.7,C.corn);}
      else if(k===K.BR){/* Brücke: Balken über dem Wasser, Geländer an der Wasserseite */const dk=C.wood2;
        for(const d of[[1,0],[-1,0],[0,1],[0,-1]]){if(at(x+d[0],z+d[1])!==K.WA)continue;edgeBox(m,x,z,d,Y-.8,Y,.15,dk);
          const ox=x+.5+d[0]*.42,oz=z+.5+d[1]*.42;if(at(x-d[1],z-d[0])!==K.BR||at(x+d[1],z+d[0])!==K.BR||(x+z)%2===0)m.box(null,ox-.07,Y,oz-.07,ox+.07,Y+1,oz+.07,dk);
          edgeBox(m,x,z,d,Y+.88,Y+1,.1,C.wood);}}
      else if(OBJK[k])drawObj(m,w,k,x,z,i);
      x++;}}
    /* Fallen-Plätze (sehen für alle gleich aus: Laub, Gitter oder Klappe) */
    const tl=(MAP&&MAP.trapLook)||'laub';
    for(const q of TRAPS){const x=q.x,z=q.z;if(tl==='gitter'){m.box(null,x-.5,Y,z-.5,x+.5,Y+.04,z+.5,[.22,.22,.25]);for(let k=0;k<4;k++)m.box(null,x-.42+k*.25,Y+.04,z-.42,x-.36+k*.25,Y+.06,z+.42,[.45,.45,.5]);}
      else if(tl==='klappe'){m.box(null,x-.5,Y,z-.5,x+.5,Y+.05,z+.5,C.wood2);m.box(null,x-.45,Y+.05,z-.05,x+.45,Y+.07,z+.05,[.3,.3,.32]);m.box(null,x+.2,Y+.05,z+.2,x+.32,Y+.09,z+.32,[.8,.7,.3]);}
      else for(let k=0;k<6;k++){const a=k*1.05,r=.18+(k%3)*.12;m.box(null,x+Math.sin(a)*r-.25,Y,z+Math.cos(a)*r-.2,x+Math.sin(a)*r+.25,Y+.1+(k%2)*.05,z+Math.cos(a)*r+.2,[[.6,.38,.14],[.72,.5,.16],[.5,.3,.12]][k%3]);}}
    /* Türen (Sturz), Fenster, Schilder, Tore */
    for(const H of HOUSES){const xs=H.dc.map(q=>q[0]),zs=H.dc.map(q=>q[1]),x0=Math.min(...xs),x1=Math.max(...xs)+1,z0=Math.min(...zs),z1=Math.max(...zs)+1;
      if(H.gate){const c=(MAP&&MAP.wall)||[.62,.62,.66];m.box(null,x0,Y+3.3,z0,x1,Y+4.4,z1,G.tint(c,[0,0,0],.08),1,G.T_STEIN);m.box(null,x0,Y+3.1,z0,x1,Y+3.3,z1,C.wood2);continue;}
      m.box(null,x0,Y+2.4,z0,x1,Y+3,z1,G.tint(H.col,[0,0,0],.15));
      const win=(x,z,ax)=>{if(ax)m.box(null,x,Y+1.2,z-.05,x+1,Y+2.1,z+1.05,[.55,.8,1]);else m.box(null,x-.05,Y+1.2,z,x+1.05,Y+2.1,z+1,[.55,.8,1]);};
      if(!H.barn&&!H.hut&&!H.noWin){for(let x=H.x0+2;x<H.x1-1;x+=3)if(!H.dc.some(q=>q[0]===x||q[0]===x+1)){win(x,H.z0,1);win(x,H.z1,1);}
        for(let z=H.z0+2;z<H.z1-1;z+=3)if(!H.dc.some(q=>q[1]===z||q[1]===z+1)){win(H.x0,z,0);win(H.x1,z,0);}}
      if(H.shop){/* Schild „SHOP“ in Farben über der Tür */const ltr=['#e0453c','#3f8fe0','#f4c430','#58b368'],ns=H.door==='N'||H.door==='S';
        if(ns){const sx=(x0+x1)/2,zf=H.door==='N'?H.z0-.25:H.z1+1.05,sg=H.door==='N'?-1:1;m.box(null,sx-3,Y+3.1,Math.min(zf,zf+.2*sg),sx+3,Y+4.3,Math.max(zf,zf+.2*sg),C.white);
          for(let k=0;k<4;k++)m.box(null,sx-2.6+k*1.35,Y+3.3,zf+(sg<0?-.05:.2),sx-1.6+k*1.35,Y+4.1,zf+(sg<0?.01:.26),G.hex(ltr[k]));}
        else{const sz=(z0+z1)/2,xf=H.door==='W'?H.x0-.25:H.x1+1.05,sg=H.door==='W'?-1:1;m.box(null,Math.min(xf,xf+.2*sg),Y+3.1,sz-3,Math.max(xf,xf+.2*sg),Y+4.3,sz+3,C.white);
          for(let k=0;k<4;k++)m.box(null,xf+(sg<0?-.05:.2),Y+3.3,sz-2.6+k*1.35,xf+(sg<0?.01:.26),Y+4.1,sz-1.6+k*1.35,G.hex(ltr[k]));}
        /* Essen auf der Theke */let n=0;for(let z=H.z0;z<=H.z1&&n<6;z++)for(let x=H.x0;x<=H.x1&&n<6;x++)if(GRID[gi(x,z)]===K.CT&&HID[gi(x,z)]===HOUSES.indexOf(H)){m.box(null,x+.3,Y+1.15,z+.3,x+.7,Y+1.5,z+.7,G.hex(FOOD[n].col));n++;}}
      if(H.hut){const fx=H.x1-1;m.box(null,fx,Y+3,H.z0+1,fx+.15,Y+7,H.z0+1.15,C.dark);m.box(null,fx+.15,Y+5.6,H.z0+1.05,fx+1.8,Y+6.8,H.z0+1.1,C.red);}}
    /* Bank für Erwischte */
    for(const b of BENCH)m.box(null,b.x-.6,Y,b.z-.35,b.x+.6,Y+.45,b.z+.35,C.wood);
    try{if(MAP&&MAP.draw)MAP.draw(m,w,T,C);}catch(e){err(e);}
  }
  HOOK.stat.push((m,w,world)=>{if(world!==PT.idx||!ON)return;try{drawStatic(m,w);}catch(e){err(e);}});

  /* Dächer jedes Bild (das Haus, in dem ich bin, hat kein Dach) */
  let TKL=null,TKM=null;
  function drawRoofs(m,me){const Y=Y0,hm=houseOf(me.x,me.z);
    if(TKM!==MAP){TKM=MAP;TKL=[];for(let i=0;i<NN;i++)if(GRID[i]===K.TK)TKL.push([i%GW,(i/GW)|0]);}
    for(const t of TKL){const x=t[0],z=t[1];if(Math.abs(me.x-x-.5)<4&&Math.abs(me.z-z-.5)<4&&me.y>Y+1.5)continue;
      m.box(null,x-2.5,Y+6.4,z-2.5,x+3.5,Y+8.6,z+3.5,[.18,.46,.17]);m.box(null,x-1.4,Y+8.6,z-1.4,x+2.4,Y+9.8,z+2.4,[.22,.54,.2]);}
    for(let k=0;k<HOUSES.length;k++){if(k===hm)continue;const H=HOUSES[k],c=H.roof;if(H.gate||H.noRoof)continue;
      m.box(null,H.x0-.3,Y+3,H.z0-.3,H.x1+1.3,Y+3.35,H.z1+1.3,c);m.box(null,H.x0+.7,Y+3.35,H.z0+.7,H.x1+.3,Y+3.9,H.z1+.3,G.tint(c,[1,1,1],.1));
      const mx=(H.x0+H.x1+1)/2,mz=(H.z0+H.z1+1)/2,w2=(H.x1-H.x0)/2-1.2,d2=(H.z1-H.z0)/2-1.2;m.box(null,mx-w2,Y+3.9,mz-d2,mx+w2,Y+4.4,mz+d2,c);}}
  function drawHunterBot(m,q,a,al){PT.drawZ(m,q.x,q.y!=null?q.y:Y0,q.z,q.yaw||0,{walk:q.w||0,hat:C.red,col:{leg:[.2,.18,.2],arm:[.46,.72,.38],body:[.62,.16,.14],head:[.46,.72,.38]},al,
    ra:q.sw&&PT.ctx&&PT.ctx.t-q.sw<.3?-2.6:undefined});}
  function drawEscBot(m,q,a){const y=(q.y!=null?q.y:Y0);
    G.drawHero(m,{x:q.x,y,z:q.z,yaw:Math.PI-(q.yaw||0),walk:q.sit?0:(q.w||0),look:G.skinLook(a%4),pose:q.sit?{dy:-.45,ra:-.2,la:-.2}:null,sit:!!q.sit,armor:[0,0,0,0]});}
  function pillar(mt,x,z,col,t){const Y=Y0,a=.25+.15*Math.sin(G.time*4);mt.box(null,x-.35,Y,z-.35,x+.35,Y+30,z+.35,col,a);PT.ring(mt,x,z,1.1+.3*Math.sin(G.time*3+t),col,Y+.06);}
  function render(ctx,m,mt){const s=ctx.s;if(!s.h||!ON)return;const me=ctx.me,mr=myRole(ctx),Y=Y0;
    const view=L.specOn&&L.spec>=0?(posOf(ctx,L.spec)||P):P;
    drawRoofs(m,view);
    /* Verkäufer */
    G.biped(m,SHOP_NPC.x,Y,SHOP_NPC.z,Math.PI,1,{leg:[.25,.25,.35],arm:[.95,.85,.7],body:[.95,.95,.95],head:[.95,.8,.65]},0,-.3+Math.sin(G.time*2)*.1,-.3,null);
    /* Bots */
    for(let a=0;a<NA;a++){if(!isBot(ctx,a))continue;const q=s.p&&s.p[a];if(!q)continue;if(a===me&&!(G.CAMK&&G.CAMK.ov))continue;
      if(hiddenFor(ctx,a)){continue;}
      const h=stOf(ctx,a),tn=h&&(h.e.tn||0)>ctx.t;
      if(roleOf(ctx,a)==='H')drawHunterBot(m,q,a,(h&&h.st>0)?.6:undefined);
      else if(!tn||mr==='S'){/* Etappe B: wer still im Versteck sitzt (Kiste, Fass, Busch), ist nur halb zu sehen */
        if(q.sit&&hideCell(q.x,q.z)&&!(h&&h.c))drawEscBot(tn?mt:m,{x:q.x,z:q.z,y:(q.y!=null?q.y:Y0)-.55,yaw:q.yaw,sit:1,w:0},a);else drawEscBot(tn?mt:m,q,a);}}
    /* Marker über den Köpfen */
    for(let a=0;a<NA;a++){if(a===me)continue;const q=posOf(ctx,a);if(!q||hiddenFor(ctx,a))continue;const h=stOf(ctx,a);if(h&&h.c)continue;const r=roleOf(ctx,a),hy=(q.y||Y)+2.55+Math.sin(G.time*4+a)*.06;
      m.box(null,q.x-.12,hy,q.z-.12,q.x+.12,hy+.24,q.z+.12,r==='H'?C.red:C.blue);}
    /* Lockvögel: sehen aus wie Entkommer */
    for(const o of s.dc||[]){if(mr==='S')mt.box(null,o[0]-.3,Y,o[1]-.3,o[0]+.3,Y+.05,o[1]+.3,C.blue,.5);drawEscBot(mr==='S'?mt:m,{x:o[0],z:o[1],yaw:o[4],w:G.time*2},o[2]);}
    /* Fallen: nur Entkommer sehen sie richtig */
    for(const t of s.tp||[]){if(mr==='S'){PT.ring(m,t[0],t[1],.7,[.55,.35,.15],Y+.05);m.box(null,t[0]-.4,Y,t[1]-.05,t[0]+.4,Y+.1,t[1]+.05,C.dark);m.box(null,t[0]-.05,Y,t[1]-.4,t[0]+.05,Y+.1,t[1]+.4,C.dark);}
      else if(t[4]==null){m.box(null,t[0]-.3,Y,t[1]-.3,t[0]+.3,Y+.04,t[1]+.3,G.tint(C.grass,[0,0,0],.12));}}
    /* Etappe B: freie Fallen-Plätze zeigen Entkommer mit einem schwachen Ring */
    if(mr==='S')for(let n=0;n<TRAPS.length;n++){const q=TRAPS[n];if(Math.abs(q.x-view.x)>30||Math.abs(q.z-view.z)>30)continue;if(trapReady(ctx,n))PT.ring(mt,q.x,q.z,.62+.05*Math.sin(G.time*3+n),[.95,.75,.3],Y+.08);}
    /* Münzen, Joker-Kiste */
    for(const c of s.cn||[]){if(Math.abs(c[0]-view.x)>40||Math.abs(c[1]-view.z)>40)continue;const b=M.mul(M.tr(c[0],Y+.6+Math.sin(G.time*3+c[0])*.12,c[1]),M.ry(G.time*2+c[1]));m.box(b,-.25,-.25,-.05,.25,.25,.05,C.gold);}
    if(s.cr){const x=s.cr.x,z=s.cr.z;m.box(null,x-.6,Y,z-.6,x+.6,Y+1,z+.6,C.wood);m.box(null,x-.62,Y+.4,z-.62,x+.62,Y+.6,z+.62,C.gold);pillar(mt,x,z,C.gold,0);}
    /* Pings: Säulen für mein Team */
    const pg=(s.pg||[]).find(p=>p.t===(mr==='H'?'h':'e'));
    if(pg&&ctx.t-pg.at<CFG.PING_SHOW)for(const q of pg.l)if(q[2]!==labelOf(ctx,me))pillar(mt,q[0],q[1],q[2][0]==='H'?C.red:C.blue,q[0]);
    /* Kompass (Jäger) */
    const h=meStat(ctx);
    if(h&&mr==='H'&&(h.e.kp||0)>ctx.t){let best=null,bd=1e9;for(const a of actorTeam(ctx,'S')){if(!free(ctx,a))continue;const q=posOf(ctx,a);if(!q)continue;const d=hyp(q.x-P.x,q.z-P.z);if(d<bd){bd=d;best=q;}}
      if(best){const ang=Math.atan2(best.x-P.x,best.z-P.z),b=M.mul(M.tr(P.x,P.y+.1,P.z),M.ry(ang));for(let k=0;k<5;k++)m.box(b,-.12+k*.02,0,1.2+k*.35,.12-k*.02,.06,1.45+k*.35,C.gold);
        for(const d of[-1,1])m.box(M.mul(b,M.mul(M.tr(0,0,2.9),M.ry(d*.7))),-.06,0,-.7,.06,.06,0,C.gold);}}
    /* Spürhund: Fußspuren */
    if(h&&mr==='H'&&(h.e.sp||0)>ctx.t)for(const q of s.tr||[]){const age=ctx.t-q[2];if(age>15*Math.max(.3,kq(ctx)))continue;const b=M.mul(M.tr(q[0],Y+.02,q[1]),M.ry(q[3]||0));
      m.box(b,-.22,0,-.1,-.06,.03,.2,[.35,.22,.12]);m.box(b,.06,0,-.3,.22,.03,0,[.35,.22,.12]);}
    /* Netz-Wirkung */
    for(let a=0;a<NA;a++){const hh=stOf(ctx,a);if(!hh||!((hh.e.nz||0)>ctx.t))continue;const q=posOf(ctx,a);if(!q||hiddenFor(ctx,a))continue;
      for(let k=0;k<3;k++)PT.ring(mt,q.x,q.z,.5+k*.25,[.9,.9,.95],(q.y||Y)+.4+k*.5);}
    /* Hütten-Tür zu, solange der Vorsprung läuft */
    if(ctx.t<headT(ctx)){const d=HUT_DOOR,wide=d.x1-d.x0>=d.z1-d.z0,mx=(d.x0+d.x1)/2,mz=(d.z0+d.z1)/2;   /* Gitter in der Hütten-Tür */
      for(let k=0;k<5;k++){if(wide){const x=d.x0+.1+k*(d.x1-d.x0-.3)/4;m.box(null,x,Y,mz-.1,x+.15,Y+2.4,mz+.1,C.dark);}else{const z=d.z0+.1+k*(d.z1-d.z0-.3)/4;m.box(null,mx-.1,Y,z,mx+.1,Y+2.4,z+.15,C.dark);}}}
    try{renderA(ctx,m,mt,view);}catch(e){err(e);}}
  /* ================= Etappe A: zeichnen (Sachen, versteckte Joker, Rauch, Köder, Türen, Geräusch-Ringe, Geister) ================= */
  function circle(mt,x,z,r,col,y,al,th){const n=Math.max(12,Math.min(28,Math.round(r*5))),w=th||.09;
    for(let k=0;k<n;k++){const a=k/n*6.283,c=Math.cos(a),s2=Math.sin(a),b=M.mul(M.tr(x+s2*r,y,z+c*r),M.ry(a));mt.box(b,-r*3.3/n,0,-w,r*3.3/n,.04,w,col,al);}}
  const ICOL={};for(const id of IT_IDS)ICOL[id]=G.hex(CFG.ITEMS[id].col);
  const scM=k=>{const q=M.id();q[0]=q[5]=q[10]=k;return q;};
  function drawItem(m,id,x,y,z,rot,sc){const b=M.mul(M.mul(M.tr(x,y,z),M.ry(rot)),scM(sc||1.5)),c=ICOL[id]||[1,1,1];
    if(id==='tt'){m.box(b,-.16,0,-.16,.16,.42,.16,c);m.box(b,-.07,.42,-.07,.07,.58,.07,[.95,.9,.85]);m.box(b,-.09,.58,-.09,.09,.66,.09,[.55,.35,.2]);}
    else if(id==='rb'){m.box(b,-.22,0,-.22,.22,.42,.22,[.32,.33,.36]);m.box(b,-.03,.42,-.03,.03,.6,.03,[.75,.6,.3]);m.box(b,-.05,.58,-.05,.05,.66,.05,[1,.6,.2]);}
    else if(id==='kd'){m.box(b,-.2,0,-.12,.2,.36,.12,c);m.box(b,-.24,.36,-.06,-.08,.5,.06,[.9,.9,.95]);m.box(b,.08,.36,-.06,.24,.5,.06,[.9,.9,.95]);m.box(b,-.12,.1,.12,.12,.3,.14,[1,1,.9]);}
    else if(id==='fg'){m.box(b,-.24,0,-.1,-.04,.42,.12,c);m.box(b,.04,0,-.1,.24,.42,.12,c);m.box(b,-.06,.16,-.04,.06,.28,.06,[.2,.2,.24]);m.box(b,-.22,.36,.12,-.06,.4,.14,[.7,.9,1]);m.box(b,.06,.36,.12,.22,.4,.14,[.7,.9,1]);}
    else if(id==='ts'){m.box(b,-.2,0,-.1,.2,.32,.1,c);m.box(b,-.14,.32,-.05,-.08,.56,.05,[.7,.7,.75]);m.box(b,.08,.32,-.05,.14,.56,.05,[.7,.7,.75]);m.box(b,-.14,.52,-.05,.14,.58,.05,[.7,.7,.75]);m.box(b,-.04,.1,.1,.04,.2,.12,[.15,.1,.05]);}}
  function drawGhost(mt,x,y,z,yaw,t){const b=M.mul(M.mul(M.tr(x,y+Math.sin(t*2.2)*.12,z),M.ry(yaw)),scM(1.35)),w=[.95,.98,1],al=.62;
    mt.box(b,-.42,.25,-.32,.42,1.35,.32,w,al);mt.box(b,-.34,1.35,-.28,.34,1.8,.28,w,al);
    for(let k=0;k<4;k++){const ox=-.36+k*.24,dy=Math.sin(t*5+k)*.06;mt.box(b,ox-.09,.02+dy,-.28,ox+.09,.28,.28,w,al*.9);}
    mt.box(b,-.24,1.35,.29,-.08,1.55,.33,[.08,.08,.15],.85);mt.box(b,.08,1.35,.29,.24,1.55,.33,[.08,.08,.15],.85);mt.box(b,-.1,1.0,.29,.1,1.18,.33,[.08,.08,.15],.7);}
  function renderA(ctx,m,mt,view){const s=ctx.s,t=G.time,Y=Y0,mr=myRole(ctx),h=meStat(ctx),me=ctx.me;
    /* Sachen am Boden: gut sichtbar */
    for(const o of s.it||[]){if(Math.abs(o[0]-view.x)>40||Math.abs(o[1]-view.z)>40)continue;drawItem(m,o[2],o[0],Y+.25+Math.sin(t*2.4+o[0])*.08,o[1],t*1.2+o[1]);
      PT.ring(mt,o[0],o[1],.55+.08*Math.sin(t*3+o[0]),ICOL[o[2]],Y+.05);}
    /* Versteckte Joker: nur aus der Nähe ein leichtes Glitzern */
    const GL=CFG.HJ.GLINT;
    for(const o of s.hj||[]){const d=hyp(o[0]-view.x,o[1]-view.z);if(d>GL)continue;const f=clamp((GL-d)/2.5,0,1),Y=Y0+hAt(o[0],o[1]);
      const b=M.mul(M.tr(o[0],Y+.32+Math.sin(t*2)*.05,o[1]),M.ry(t*1.6));m.box(b,-.2,0,-.03,.2,.3,.03,[.55,.25,.85]);m.box(b,-.12,.08,-.04,.12,.22,.04,[1,.82,.2]);
      for(let k=0;k<9;k++){const ph=(t*.7+k*.111)%1,a=k*.7+t*.5,rr=.3+.35*Math.sin(k*2.1+t),sz=.09+.11*Math.sin(ph*3.14),x=o[0]+Math.sin(a)*rr,y=Y+.7+ph*1.7,z=o[1]+Math.cos(a)*rr,col=k%2?[1,.92,.45]:[1,1,1],al=f*(1-ph*.7);
        /* kleiner Stern: Kreuz aus zwei flachen Balken */
        mt.box(null,x-sz*2,y-sz*.35,z-sz*.35,x+sz*2,y+sz*.35,z+sz*.35,col,al);mt.box(null,x-sz*.35,y-sz*2,z-sz*.35,x+sz*.35,y+sz*2,z+sz*.35,col,al);mt.box(null,x-sz*.35,y-sz*.35,z-sz*2,x+sz*.35,y+sz*.35,z+sz*2,col,al);}}
    /* Rauchwolken */
    const R=CFG.ITEMS.rb.r;for(const o of s.sm||[]){const left=o[2]-ctx.t;if(left<=0)continue;const al=clamp(left/1.5,0,1)*.6;
      for(let k=0;k<11;k++){const a=k*2.4+t*.15,rr=(k%3)*R*.3,sz=1.1+(k%4)*.25+.15*Math.sin(t+k),y=Y+(k%3)*.7+.3*Math.sin(t*.6+k);
        mt.box(null,o[0]+Math.sin(a)*rr-sz,y,o[1]+Math.cos(a)*rr-sz,o[0]+Math.sin(a)*rr+sz,y+sz*1.6,o[1]+Math.cos(a)*rr+sz,[.72,.74,.78],al);}}
    /* Köder: rasselt */
    for(const o of s.kd||[]){if(o[2]<=ctx.t)continue;const sh=Math.sin(t*40)*.05;drawItem(m,'kd',o[0]+sh,Y,o[1],Math.sin(t*25)*.2);
      if(mr==='S')PT.ring(mt,o[0],o[1],.7,ICOL.kd,Y+.05);}
    /* Zugesperrte Türen: Bretter mit Schloss */
    for(const D2 of DOORS){if(D2.until<=ctx.t)continue;const B=D2.box,wide=B.x1-B.x0>B.z1-B.z0;
      for(let k=0;k<4;k++){if(wide){const x=B.x0+.1+k*(B.x1-B.x0-.2)/4;m.box(null,x,Y,(B.z0+B.z1)/2-.12,x+.4,Y+2.4,(B.z0+B.z1)/2+.12,C.wood);}
        else{const z=B.z0+.1+k*(B.z1-B.z0-.2)/4;m.box(null,(B.x0+B.x1)/2-.12,Y,z,(B.x0+B.x1)/2+.12,Y+2.4,z+.4,C.wood);}}
      const mx=(B.x0+B.x1)/2,mz=(B.z0+B.z1)/2;m.box(null,mx-.25,Y+1,mz-.25,mx+.25,Y+1.5,mz+.25,ICOL.ts);m.box(null,mx-.08,Y+1.5,mz-.08,mx+.08,Y+1.75,mz+.08,[.7,.7,.75]);}
    /* Geräusch-Ringe: nur echte Jäger sehen sie, nur was sie hören können. Ungefähre Stelle, nicht die Person */
    if(mr==='H'&&h&&!h.c)for(const o of s.nz||[]){const age=ctx.t-o[3];if(age<0||age>CFG.NOISE.SHOW)continue;const lv=o[2];if(hyp(o[0]-P.x,o[1]-P.z)>CFG.NOISE.HEAR[lv])continue;
      const col=lv>=3?[1,.42,.2]:lv===2?[1,.85,.25]:[.75,.9,1],al=clamp(1-age/CFG.NOISE.SHOW,0,1)*.85;
      for(let k=0;k<(lv>=3?3:2);k++){const r=.4+age*(1.2+lv*.9)+k*.7;circle(mt,o[0],o[1],r,col,Y+.08+k*.02,al*(1-k*.25),.07+lv*.02);}}
    /* Gegner, die ich durch Joker oder Fernglas sehe: Lichtsäule über dem Kopf (geht über Dächer) */
    if(h&&!h.c)for(let a=0;a<NA;a++){if(a===me||roleOf(ctx,a)===mr)continue;const hh=stOf(ctx,a);if(!hh||hh.c)continue;const q=posOf(ctx,a);if(!q||!revealed(ctx,a,q)||on_(hh,'tn',ctx.t))continue;
      const col=roleOf(ctx,a)==='H'?C.red:C.blue;mt.box(null,q.x-.15,Y+2.6,q.z-.15,q.x+.15,Y+7,q.z+.15,col,.45+.15*Math.sin(t*6));}
    /* Geister (erwischte echte Spieler) */
    for(let a=0;a<4;a++){const hh=stOf(ctx,a);if(!hh||!hh.c||!hh.g||!realHuman(ctx,a))continue;let q=a===me?(L.ghost?P:null):posOf(ctx,a);if(!q)continue;
      drawGhost(mt,q.x,Y0+CFG.GHOST.Y-.2,q.z,Math.PI-(q.yaw||0),t+a);}}

  /* Namen über den Figuren und Ping-Säulen */
  let tagBox=null;const tags=[];
  function drawTags(ctx){if(!tagBox){tagBox=document.createElement('div');tagBox.id='zhTags';document.body.appendChild(tagBox);}
    let n=0;const put=(x,y,z,html,cls,col,sp0,ax)=>{const sp=sp0||G.toScreen(x,y,z);if(!sp)return;let e=tags[n];if(!e){e=document.createElement('div');tagBox.appendChild(e);tags.push(e);}n++;
      e.hidden=false;e.className='zhTag'+(cls?' '+cls:'');e.style.transform='translate('+Math.round(sp.x)+'px,'+Math.round(sp.y)+'px) translate('+(ax||'-50%')+',-100%)';if(e._t!==html){e._t=html;e.innerHTML=html;}e.style.color=col||'#fff';};
    const s=ctx.s,mr=myRole(ctx),view=L.specOn&&L.spec>=0?(posOf(ctx,L.spec)||P):P;
    if(s.h&&PT.phase==='play'||PT.phase==='intro'||PT.phase==='count')for(let a=0;a<NA;a++){const q=posOf(ctx,a);if(!q||hiddenFor(ctx,a))continue;if(hyp(q.x-view.x,q.z-view.z)>40)continue;const h=stOf(ctx,a),r=roleOf(ctx,a);
      if(h&&h.c&&h.g&&realHuman(ctx,a)){if(a!==ctx.me||L.ghost)put(q.x,Y0+CFG.GHOST.Y+2.1,q.z,(a===ctx.me?'Du':G.esc(labelOf(ctx,a)+' '+ctx.pl[a].name))+' (Geist)','',a===ctx.me?'#ffd24a':'#e8f0ff');continue;}
      if(a===ctx.me){put(q.x,(q.y||Y0)+2.9,q.z,'Du ('+labelOf(ctx,a)+')','me');continue;}
      put(q.x,(q.y||Y0)+2.95,q.z,G.esc(labelOf(ctx,a))+(realHuman(ctx,a)?' '+G.esc(ctx.pl[a].name):'')+(h&&h.c?' (erwischt)':h&&h.st>0?' (erschöpft)':''),'',PCOL[r]);}
    const pg=(s.pg||[]).find(p=>p.t===(mr==='H'?'h':'e'));
    /* Pings und Kiste: außerhalb des Bildes als Pfeil am Rand */
    const W=innerWidth,Hh=innerHeight,x0=G.touch?160:200,x1=W-(G.touch?190:150),top=G.touch?120:175,bot=Hh-(G.touch?140:150),placed=[];
    const edge=(x,z,txt,col)=>{const sp=G.toScreen(x,Y0+4.5,z);if(!sp)return;const free2=(ex,ey)=>{const st=ey>Hh*.6?-24:24;for(let t=0;t<10&&placed.some(p=>Math.abs(p[0]-ex)<170&&Math.abs(p[1]-ey)<24);t++)ey+=st;placed.push([ex,ey]);return ey;};
      if(sp.x>x0&&sp.x<x1&&sp.y>top&&sp.y<bot){put(0,0,0,txt,'pg',col,{x:sp.x,y:free2(sp.x,sp.y)});return;}
      const c=G.toScreen(view.x,Y0+1,view.z)||{x:W/2,y:Hh/2},cx0=clamp(c.x,x0+1,x1-1),cy0=clamp(c.y,top+1,bot-1),dx=sp.x-cx0,dy=sp.y-cy0;
      const kx=dx>0?(x1-cx0)/dx:dx<0?(x0-cx0)/dx:1e9,ky=dy>0?(bot-cy0)/dy:dy<0?(top-cy0)/dy:1e9,k=Math.max(0,Math.min(kx,ky));
      const ang=Math.atan2(dy,dx),ar=Math.abs(ang)<.6?'→':Math.abs(ang)>2.55?'←':ang>0?'↓':'↑',d=Math.round(hyp(x-view.x,z-view.z));
      const ex=cx0+dx*k,ey=free2(ex,cy0+dy*k+12);
      put(0,0,0,(ar==='←'||ar==='↑'?ar+' ':'')+txt+' '+d+' m'+(ar==='→'||ar==='↓'?' '+ar:''),'pg edge',col,{x:ex,y:ey},ex>=x1-1?'-100%':ex<=x0+1?'0%':'-50%');};
    if(pg&&ctx.t-pg.at<CFG.PING_SHOW)for(const q of pg.l){if(q[2]===labelOf(ctx,ctx.me))continue;edge(q[0],q[1],'Ping '+G.esc(q[2]),q[2][0]==='H'?'#ff8a7a':'#9fd0ff');}
    if(s.cr)edge(s.cr.x,s.cr.z,'Joker-Kiste','#ffd24a');
    /* Etappe A: Joker „Alle Jäger/Läufer“ zeigt alle Gegner, auch außerhalb des Bildes */
    const hm=meStat(ctx);if(hm&&seesAll(ctx,hm,mr))for(let a=0;a<NA;a++){if(roleOf(ctx,a)===mr)continue;const hh=stOf(ctx,a);if(!hh||hh.c||(mr==='H'&&on_(hh,'tn',ctx.t)))continue;const q=posOf(ctx,a);
      if(q&&hyp(q.x-view.x,q.z-view.z)>14)edge(q.x,q.z,G.esc(labelOf(ctx,a)),roleOf(ctx,a)==='H'?'#ff8a7a':'#9fd0ff');}
    for(let k=n;k<tags.length;k++)tags[k].hidden=true;}
  function clearTags(){for(const e of tags)e.hidden=true;}
  /* Getarnte echte Mitspieler (mp.js zeichnet sie): kurz vor dem Zeichnen unter die Erde schieben, danach zurück */
  const hidRem=[];
  HOOK.render.unshift(()=>{hidRem.length=0;const ctx=cur();if(!ctx||!ctx.s.h||!G.NET)return;
    for(let a=0;a<4;a++){if(!realHuman(ctx,a)||a===ctx.me)continue;const h=stOf(ctx,a);if(!hiddenFor(ctx,a)&&!(h&&h.c&&h.g))continue;   /* Geister zeichnet der Mod selbst (durchsichtig) */
      const r=G.NET.remotes.find(q=>q.id===ctx.pl[a].id);if(r){hidRem.push([r,r.y]);r.y=-80;}}});
  HOOK.render.push(()=>{for(const q of hidRem)q[0].y=q[1];hidRem.length=0;
    /* Restzeit oben als Minuten:Sekunden (die Party-Leiste zeigt sonst Sekunden) */
    const ctx=cur();if(ctx)barTime(ctx);});
  function barTime(ctx){if(PT.phase!=='play')return;try{const tm=document.querySelector('#ptOv .bar .tm');if(tm){const v=mmss(inPause(ctx)?0:rLeft(ctx));if(tm.textContent!==v)tm.textContent=v;}}catch(e){}}

  /* Rollen verteilen (Gastgeber) und alles, was davon abhängt, neu aufbauen. Nur vor dem Start (Anleitung, Countdown) */
  function applyRoles(ctx,force){const X=ctx.X,hum=[],wish=new Array(NA).fill(null);
    for(let a=0;a<4;a++)if(realHuman(ctx,a)||(ctx.sim&&a===0)){hum.push(a);wish[a]=X.force[a]||X.wish[a]||'S';}
    const res=pickRoles(wish,X.coin,X.tk,CFG.TEAM,NA),r=res.r,key=r.join('');
    for(const a of res.full){const w=X.wish[a];if((w==='S'||w==='H')&&!X.force[a]&&X.told[a]!==key+w){X.told[a]=key+w;ctx.fx({k:'full',i:a,t:w});}}
    if(key===X.rkey&&!force)return false;const first=!X.rkey;X.hum=hum;setRoles(ctx,r,hum,!first);return true;}
  /* Rollen r setzen: Namen (S1 ... H4), Startplätze, Werte, Bots. tp: echte Spieler an den neuen Start versetzen */
  function setRoles(ctx,r,hum,tp){const X=ctx.X,key=r.join('');X.rkey=key;
    let si=0,hi=0;const lb=r.map(t=>t==='S'?'S'+(++si):'H'+(++hi));
    si=0;hi=0;const sp=r.map(t=>{const q=t==='S'?X.sS[si++%X.sS.length]:H_START[hi++%H_START.length];return[+(q.x+rnd(-.5,.5)).toFixed(2),+(q.z+rnd(-.4,.4)).toFixed(2)];});
    const st=ctx.st;st.r=r;st.lb=lb;st.sp=sp;st.str=teamStr(r,hum,ctx.simD!=null?ctx.simD:dIdx());
    const s=ctx.s;s.ro={r:key,lb,sp};
    s.h=r.map(t=>newStat(t));s.p=r.map((t,a)=>isBot(ctx,a)?{x:sp[a][0],z:sp[a][1],y:Y0,yaw:0,w:0,sit:0}:null);
    X.b=r.map(()=>({path:[],st:'idle',think:Math.random(),wait:0,sit:false,kx:0,kz:0}));X.mv=new Array(NA).fill(0);X.bt=null;
    if(tp)for(const a of hum)if(realHuman(ctx,a))ctx.fx({k:'tp',i:a,x:sp[a][0],z:sp[a][1],y:Y0,yaw:r[a]==='H'?0:Math.PI,mp:s.mp||(MAP&&MAP.id)});
    score(ctx);}
  /* Eine Runde vorbereiten (Start und, bei Kurzen Runden, nach jedem Rollentausch): Zeiten, Pings, Kisten, Sachen, Joker, Münzen */
  function roundSetup(ctx){const s=ctx.s,X=ctx.X,k=kq(ctx),sh=isShort(ctx),R=CFG.SR;
    const head=+((sh?R.HEAD:CFG.HEAD)*k).toFixed(1);s.r0=+ctx.t.toFixed(1);s.rT=+((sh?R.T*k:ctx.T)).toFixed(1);s.hd=+(s.r0+head).toFixed(1);X.head=s.hd;
    if(!(s.rd>0))ctx.st.head=head;
    s.pg=[];s.cn=[];s.cr=null;s.tp=[];s.dc=[];s.tr=[];s.nx={h:+(s.hd+(sh?R.PING_H:CFG.PING_H)*k).toFixed(1),e:+(s.hd+(sh?R.PING_E:CFG.PING_E)*k).toFixed(1)};
    s.it=[];s.hj=[];s.sm=[];s.kd=[];s.dz=[];s.nz=[];s.ta=TRAPS.map(()=>0);   /* Etappe A: Sachen, versteckte Joker, Rauch, Köder, zugesperrte Türen, Geräusche. Etappe B: s.ta Fallen-Plätze (Pause bis) */
    Object.assign(X,{atk:{},dr:{},endR:0,ev:{},coinT:CFG.COIN_RE*k,crate:(sh?R.CRATES:CFG.CRATES).map(f=>s.r0+f*s.rT),trT:0,trail:[],known:[],lastTr:null,nt:{},itT:CFG.IT.RE*k,hjT:0,sl:{}});
    for(let n=0;n<CFG.COIN_N;n++)spawnCoin(ctx);
    for(let n=0;n<CFG.IT.N;n++)spawnItem(ctx);for(let n=0;n<CFG.HJ.N;n++)spawnHJ(ctx);
    score(ctx);}
  /* ===== Etappe C: Kurze Runden ===== */
  /* Zeit als Entkommer in dieser Runde (ab Ende des Vorsprungs) */
  function survT(ctx,a){const h=stOf(ctx,a);if(!h||roleOf(ctx,a)!=='S')return 0;const end=h.c?h.ct:Math.min(ctx.t,rStart(ctx)+rLen(ctx));return clamp(end-headT(ctx),0,rLen(ctx));}
  function srTotal(ctx,a){const s=ctx.s;return((s.tot&&s.tot[a])||0)+(s.pz>0||s.fin?0:survT(ctx,a));}
  function endRound(ctx){const s=ctx.s,X=ctx.X,rd=s.rd|0,winS=actorTeam(ctx,'S').some(a=>free(ctx,a)),R=CFG.SR;
    s.tot=s.tot||new Array(NA).fill(0);const row=[];
    for(let a=0;a<NA;a++){const r=roleOf(ctx,a),h=stOf(ctx,a);if(r==='S'){const t=survT(ctx,a);s.tot[a]=+(s.tot[a]+t).toFixed(1);row.push([1,Math.round(t),h&&h.c?1:0]);}else row.push([0,h?h.k:0,0]);}
    s.rr=(s.rr||[]).concat([row]);s.rw=(s.rw||[]).concat([winS?1:0]);
    const last=rd+1>=R.N;
    if(last){s.fin=1;s.pz=+(ctx.t+999).toFixed(1);X.endT=2.5;}else s.pz=+(ctx.t+R.PAUSE*Math.max(.35,kq(ctx))).toFixed(1);
    for(let a=0;a<NA;a++){X.mv[a]=0;const b=X.b[a];if(b)b.path=[];}
    ctx.fx({k:'rend',rd,w:winS?1:0,last:last?1:0});score(ctx);}
  function nextRound(ctx){const s=ctx.s,X=ctx.X;s.rd=(s.rd|0)+1;s.pz=0;
    const r=ctx.st.r.map(t=>t==='S'?'H':'S');X.sS=S_START.slice().sort(()=>Math.random()-.5);
    setRoles(ctx,r,X.hum||[],true);roundSetup(ctx);ctx.fx({k:'round',rd:s.rd,r:r.join('')});}
  /* Karte und Modus (Gastgeber, vor dem Start) */
  function pickMapId(w){if(w==='R'||!MAPS[w])return w==='R'?MAP_IDS[Math.floor(Math.random()*MAP_IDS.length)]:'dorf';return w;}
  function setMapWish(ctx,w){const s=ctx.s,X=ctx.X;w=w==='R'||MAPS[w]?w:'dorf';s.mpw=w;const id=w==='R'?pickMapId('R'):w;
    if(id===s.mp)return false;s.mp=id;ctx.st.mp=id;useMap(id);X.sS=S_START.slice().sort(()=>Math.random()-.5);applyRoles(ctx,true);roundSetup(ctx);return true;}
  function setMode(ctx,m){const s=ctx.s;m=m==='K'?'K':'N';if(s.md===m)return false;s.md=m;s.rd=0;s.tot=null;s.rr=null;s.rw=null;s.pz=0;s.fin=0;X_bt(ctx);roundSetup(ctx);return true;}
  const X_bt=ctx=>{if(ctx.X)ctx.X.bt=null;};
  /* Gäste (und alle): Karte passend zum Gastgeber */
  function ensureMap(ctx){const id=(ctx.s&&ctx.s.mp)||(ctx.st&&ctx.st.mp)||'dorf';if(!MAP||MAP.id!==id)useMap(id);}

  /* ================= Das Party-Spiel ================= */
  const GAME={id:'zombiehunt',nr:32,name:'Zombiehunt',col:'#b5483c',time:CFG.TIME,min:1,max:4,land:true,noRing:true,noRandom:true,noEvening:true,anyPhase:true,actName:'Fangen',
    short:'30 Minuten: Jäger gegen Entkommer im Dorf. 7 Bots spielen mit.',
    goal:'Jäger gegen Entkommer! Jäger fangen, Entkommer bleiben bis zum Schluss frei.',
    desc:'Bis zu 4 Entkommer gegen bis zu 4 Jäger, 30 Minuten. Alle 2 Minuten sehen die Jäger, wo die Entkommer sind, alle 3 Minuten sehen die Entkommer alle. Ein Jäger-Schlag macht 100 Schaden. Achte auf Leben, Ausdauer, Hunger und Durst.',
    pc:'W A S D laufen, Shift oder R rennen, C sitzen, Leertaste springen, M Handy-Karte, 1 bis 8 Inventar, J K L Ö Joker. Jäger: Klick fängt.',
    touch:'Steuerkreuz laufen, Knöpfe rechts: Handy, Rennen, Sitzen, Sicht. Unten: Joker und Inventar. Jäger: Schlag fängt.',
    area:AREA,
    sight(){return null;},
    chip(v,i,ctx){const h=stOf(ctx,i);if(!h)return'';const r=roleOf(ctx,i);return labelOf(ctx,i)+' '+(r==='S'?(h.c?'erwischt':'frei'):h.k+' gef.');},
    fmt(v,i,ctx){const h=ctx&&ctx.s&&ctx.s.h&&ctx.s.h[i];if(!h)return String(v);const r=roleOf(ctx,i);if(isShort(ctx))return'Zeit als Entkommer: '+mmss(srTotal(ctx,i))+' · Level '+h.lv;
      return(r==='S'?'Entkommer '+labelOf(ctx,i)+': '+(h.c?'erwischt nach '+mmss(h.ct):'frei!'):'Jäger '+labelOf(ctx,i)+': '+h.k+' gefangen')+' · Level '+h.lv;},
    startPos(ctx,i){const sp=RO(ctx).sp,q=sp&&sp[i];return q?{x:q[0],z:q[1],y:Y0,yaw:roleOf(ctx,i)==='H'?0:Math.PI}:{x:60,z:30,y:Y0,yaw:0};},
    start(ctx){
      const k=api.quick?CFG.QUICK:1;ctx.st.k=k;ctx.T=CFG.TIME*k;
      const s=ctx.s;s.pn=0;s.rd=0;
      /* Etappe B/C: Karte (gemerkt, oder Test-Schalter nextMap) und Modus (N normal 30 min, K Kurze Runden) */
      const mw=api.nextMap||D().map||'dorf',md=api.nextMode||D().mode;api.nextMap=null;api.nextMode=null;
      s.mpw=mw==='R'||MAPS[mw]?mw:'dorf';s.mp=pickMapId(s.mpw);ctx.st.mp=s.mp;useMap(s.mp);s.md=md==='K'?'K':'N';
      ctx.X={b:[],mv:new Array(NA).fill(0),endT:0,nn:0,
        wish:{},force:{},told:{},rkey:'',coin:[],tk:[],sS:S_START.slice().sort(()=>Math.random()-.5)};
      for(let a=0;a<NA;a++){ctx.X.coin[a]=Math.random();ctx.X.tk[a]=Math.random();}
      /* Rollenwahl: jeder echte Spieler wünscht sich Entkommer, Jäger oder Zufall (gemerkt, Standard Entkommer).
         Gäste schicken ihren Wunsch während der Anleitung, bis zum Start wird neu verteilt. Test-Schalter nextRole und forceRoles gehen vor */
      const forced=api.nextRole,fr=api.forceRoles||[];api.nextRole=null;api.forceRoles=null;
      for(let a=0;a<4;a++){if(fr[a]==='S'||fr[a]==='H')ctx.X.force[a]=fr[a];}
      if(ctx.me>=0){const w=(forced==='S'||forced==='H'||forced==='R')?forced:D().pick;ctx.X.wish[ctx.me]=w==='H'||w==='R'?w:'S';}
      if(ctx.sim)ctx.X.force[0]=ctx.sim==='H'?'H':'S';
      applyRoles(ctx);
      roundSetup(ctx);},
    localAct(ctx,a,v){
      if(a==='role'){if(PT.phase!=='intro'&&PT.phase!=='count')return true;   /* nur vor dem Start */
        const w=v==='H'||v==='R'?v:'S';L.pick=w;L.pickT=performance.now();try{D().pick=w;G.save();}catch(e){}return false;}   /* weiter an den Gastgeber */
      /* Etappe B/C: Karte und Modus wählt der Gastgeber (gemerkt) */
      if(a==='km'||a==='md'){if(PT.phase!=='intro'&&PT.phase!=='count')return true;if(!ctx.host){G.toast('Karte und Modus wählt der Gastgeber.');return true;}
        try{const d=D();if(a==='km')d.map=v==='R'||MAPS[v]?v:'dorf';else d.mode=v==='K'?'K':'N';G.save();}catch(e){}return false;}
      if(PT.phase!=='play')return true;
      if(a==='slam'){ctx.act('sl');return true;}if(a==='trap'){ctx.act('ft');return true;}
      if(a==='a'){if(myRole(ctx)==='H')ctx.act('k',+P.yaw.toFixed(3));else{const h=meStat(ctx);if(h&&!h.c&&G.time-L.lastC>6){L.lastC=G.time;funk('Entkommer können nicht fangen. Lauf weg und versteck dich!',4);}}return true;}
      if(a==='map'){openPan(ctx,'map');return true;}if(a==='help'){openPan(ctx,'help');return true;}if(a==='close'){L.pan='';drawPanel(ctx);return true;}
      if(a==='run'){L.run=!L.run;if(L.run)L.sneak=false;return true;}
      if(a==='sneak'){if(myRole(ctx)==='S'){L.sneak=!L.sneak;if(L.sneak){L.run=false;funk('Schleichen: leise, aber langsam.',3);}}return true;}
      if(a==='it'){ctx.act('iu',String(v)+'|'+P.yaw.toFixed(3));return true;}
      if(a==='ghost'){setGhost(ctx,true);return true;}
      if(a==='buh'){if(L.ghost)ctx.act('bh');return true;}
      if(a==='sit'){toggleSit(ctx);return true;}
      if(a==='view'){L.view=L.view==='top'?'chase':'top';camUp(ctx,true);return true;}
      if(a==='use'){if(v==='hy'){openPan(ctx,'map');return true;}ctx.act('eat',v);return true;}
      if(a==='buy'){ctx.act('b',v);return true;}
      if(a==='jk'){ctx.act('j',String(v)+'|'+P.yaw.toFixed(3));return true;}
      if(a==='spec'){startSpec(ctx);return true;}
      if(a==='next'){nextSpec(ctx);return true;}
      if(a==='quit'){quit(ctx);return true;}},
    input(ctx,i,a,v,pos){const s=ctx.s;if(!s.h||i>=NA)return;
      if(a==='role'){if((ctx.ph==='intro'||ctx.ph==='count')&&realHuman(ctx,i)){ctx.X.wish[i]=v==='H'||v==='R'?v:'S';applyRoles(ctx);}return;}
      if(a==='km'||a==='md'){if((ctx.ph==='intro'||ctx.ph==='count')&&i===ctx.me){if(a==='km')setMapWish(ctx,String(v));else setMode(ctx,String(v));}return;}
      if(ctx.ph!=='play')return;
      if(inPause(ctx)&&a!=='mv'&&a!=='gh'&&a!=='qu')return;   /* Kurze Runden: Pause zwischen den Runden */
      if(a==='sl')slamDoor(ctx,i,pos);else if(a==='ft')setTrap(ctx,i,pos);
      else if(a==='k'&&pos)hunterHit(ctx,i,+pos.x,+pos.z,isFinite(+v)?+v:0,CFG.HRANGE);
      else if(a==='mv'){const m=+v;if(m>=0&&m<=5)ctx.X.mv[i]=m;}
      else if(a==='jp'){jumpCost(ctx,i);const h=s.h[i];if(free(ctx,i)&&!on_(h,'ns',ctx.t)&&pos)emitNoise(ctx,+pos.x,+pos.z,3);}   /* Springen ist laut */
      else if(a==='iu'){const q=String(v||'').split('|');useItem(ctx,i,+q[0]||0,pos,+q[1]||0);}
      else if(a==='gh'){const h=s.h[i];if(h&&h.c)h.g=v?1:0;}
      else if(a==='bh')buh(ctx,i,pos);
      else if(a==='eat')useFood(ctx,i,String(v||''));
      else if(a==='b')buy(ctx,i,String(v||''),pos);
      else if(a==='dr'&&pos)drink(ctx,i,pos);
      else if(a==='j'){const q=String(v||'').split('|');joker(ctx,i,q[0],pos,+q[1]||0);}
      else if(a==='qu'){if(!othersPlaying(ctx)||i===0){s.qt=1;ctx.done=true;}}},
    update(ctx,dt){const s=ctx.s,X=ctx.X,k=kq(ctx);
      if(X.endT>0){X.endT-=dt;if(X.endT<=0){ctx.done=true;return;}}
      /* Etappe C: Kurze Runden (Ende, Pause mit Rollentausch, nächste Runde) */
      if(isShort(ctx)){
        if(s.pz>0){if(!s.fin&&ctx.t>=s.pz)nextRound(ctx);else{for(let a=0;a<NA;a++)X.mv[a]=0;return;}}
        else if(X.endR>0){X.endR-=dt;if(X.endR<=0){endRound(ctx);return;}}
        else if(ctx.t>=rStart(ctx)+rLen(ctx)){endRound(ctx);return;}}
      if(ctx.t>=X.head&&!X.ev.go){X.ev.go=1;ctx.fx({k:'go'});}
      /* Bots */
      for(let a=0;a<NA;a++){if(!isBot(ctx,a)||!s.p[a])continue;const h=s.h[a];if(h.c){X.mv[a]=3;continue;}if(api.botsOff){X.mv[a]=0;continue;}
        try{if(roleOf(ctx,a)==='H')hunterBot(ctx,a,dt);else escBot(ctx,a,dt);}catch(e){err(e);}}
      bars(ctx,dt);
      try{etappeTick(ctx,dt);}catch(e){err(e);}
      /* Pings und Zeit-Ereignisse */
      if(ctx.t>=s.nx.h){ping(ctx,'h');s.nx.h=+(ctx.t+pingGap(ctx,'h')).toFixed(1);}
      if(ctx.t>=s.nx.e){ping(ctx,'e');s.nx.e=+(ctx.t+pingGap(ctx,'e')).toFixed(1);}
      if(!X.ev.half&&ctx.t>=rStart(ctx)+rLen(ctx)/2){X.ev.half=1;ctx.fx({k:'half'});}
      if(!X.ev.l5&&!isShort(ctx)&&rLeft(ctx)<=300*k){X.ev.l5=1;ctx.fx({k:'last5'});s.nx.h=Math.min(s.nx.h,+(ctx.t+CFG.PING_H5*k).toFixed(1));s.nx.e=Math.min(s.nx.e,+(ctx.t+CFG.PING_E5*k).toFixed(1));}
      if(!X.ev.l1&&rLeft(ctx)<=60*k){X.ev.l1=1;ctx.fx({k:'last1'});}
      if(X.crate.length&&ctx.t>=X.crate[0]){X.crate.shift();dropCrate(ctx);}
      X.coinT-=dt;if(X.coinT<=0){X.coinT=CFG.COIN_RE*k;spawnCoin(ctx);}
      /* Einsammeln, Fallen, Lockvögel */
      for(let a=0;a<NA;a++){const h=s.h[a];if(!h||h.c)continue;const q=posOf(ctx,a);if(!q)continue;
        for(let n=s.cn.length-1;n>=0;n--){const c=s.cn[n];if(hyp(c[0]-q.x,c[1]-q.z)<1.3){s.cn.splice(n,1);h.co+=CFG.COIN_V;ctx.fx({k:'coin',i:a,c:CFG.COIN_V,x:c[0],z:c[1]});}}
        if(s.cr&&hyp(s.cr.x-q.x,s.cr.z-q.z)<1.6)takeCrate(ctx,a);
        pickTick(ctx,a,h,q);
        if(roleOf(ctx,a)==='H'&&h.st<=0){for(let n=s.tp.length-1;n>=0;n--){const t=s.tp[n];if(hyp(t[0]-q.x,t[1]-q.z)<1.2&&Math.abs((q.y!=null?q.y:Y0)-Y0-hAt(t[0],t[1]))<1.2){s.tp.splice(n,1);if(t[4]!=null&&s.ta)s.ta[t[4]]=+(ctx.t+CFG.TRAPS.CD*Math.max(.3,k)).toFixed(1);ctx.fx({k:'trap',i:a,x:t[0],z:t[1],t:CFG.TRAP_T});
            if(isBot(ctx,a)){X.b[a].wait=CFG.TRAP_T;X.b[a].path=[];}}}
          for(let n=s.dc.length-1;n>=0;n--){const o=s.dc[n];if(hyp(o[0]-q.x,o[1]-q.z)<CFG.DECOY_R){s.dc.splice(n,1);ctx.fx({k:'pop',x:o[0],z:o[1],i:a});}}}}
      s.tp=s.tp.filter(t=>t[3]>ctx.t);s.dc=s.dc.filter(o=>o[3]>ctx.t);
      /* Spuren der Entkommer (für den Spürhund) */
      X.trT-=dt;if(X.trT<=0){X.trT=1*Math.max(.3,k);for(const a of actorTeam(ctx,'S')){if(!free(ctx,a)||on_(s.h[a],'ns',ctx.t))continue;const q=posOf(ctx,a);if(!q)continue;const o=X.lastTr&&X.lastTr[a];   /* Joker „Keine Spur“ */
          const yaw=o?Math.atan2(q.x-o.x,q.z-o.z):0;(X.lastTr=X.lastTr||{})[a]={x:q.x,z:q.z};if(o&&hyp(q.x-o.x,q.z-o.z)<.4)continue;X.trail.push([+q.x.toFixed(1),+q.z.toFixed(1),+ctx.t.toFixed(1),+yaw.toFixed(2)]);}
        const t0=ctx.t-16*Math.max(.3,k);while(X.trail.length&&(X.trail[0][2]<t0||X.trail.length>90))X.trail.shift();}
      const anySp=actorTeam(ctx,'H').some(a=>(s.h[a].e.sp||0)>ctx.t);s.tr=anySp?X.trail.slice():[];
      /* Gast in Rolle „auto“: Party setzt P aus s.p */
      for(let a=0;a<NA;a++){const q=s.p[a];if(q){q.x=+q.x.toFixed(2);q.z=+q.z.toFixed(2);q.y=cellAt(q.x,q.z)===K.WA?+waterY().toFixed(2):Y0+hAt(q.x,q.z);}}
      score(ctx);},
    enter(ctx){document.body.classList.add('zh-on');L.wasC=false;ensureMap(ctx);setOn(true);L.bd=newBd();L.bdRd=-1;L.newB=[];L.buhG=0;L.pan='';L.panSig='';L.spec=-1;L.specOn=false;L.run=false;L.view='top';L.vk='';L.funk='';L.funkT=0;L.tipT=8;L.warnT=0;L.lastHp=null;L.mv=-1;L.mvT=0;L.camOn=false;L.jumpGround=true;
      L.told=false;L.fk='';L.sneak=false;L.ghost=false;L.hn=0;L.vol=0;L.loudT=0;L.camO=null;DOORB.clear();DOORS.length=0;L.pick=ctx.host&&ctx.X&&ctx.me>=0?(ctx.X.force[ctx.me]||ctx.X.wish[ctx.me]||'S'):(D().pick||'S');L.pickT=-9e9;
      /* Rollenwahl: Anleitung etwas länger, Gäste schicken ihren gemerkten Wunsch */
      try{const S=PT.session;if(ctx.host&&S&&S.ph==='intro'&&!api.quick)S.pt=Math.max(S.pt,CFG.PICK_T);}catch(e){err(e);}
      if(!ctx.host&&ctx.me>=0)ctx.act('role',L.pick);
      if(ctx.me>=0&&!ctx.isBot(ctx.me))camUp(ctx,true);drawHud(ctx);},
    leave(ctx){document.body.classList.remove('zh-on','zh-hurt','zh-out','zh-pick','zh-ghost','zh-buh');if(P.pose&&P.pose.zhG)P.pose=null;L.ghost=false;L.sneak=false;DOORB.clear();DOORS.length=0;clearTags();setOn(false);L.pan='';L.specOn=false;try{if(G.CAMK&&G.CAMK.ov===specOv)G.CAMK.ov=null;}catch(e){}P.root=0;},
    local(ctx,dt){ensureMap(ctx);const h=meStat(ctx);
      if(ctx.me>=0&&h&&!ctx.isBot(ctx.me)){
        const mr=myRole(ctx);
        if(!L.told){L.told=true;funk(mr==='H'?'Du bist Jäger '+labelOf(ctx,ctx.me)+'. Warte, bis die Tür aufgeht.':'Du bist Entkommer '+labelOf(ctx,ctx.me)+'. Lauf weg und versteck dich!',8);}
        P.stam=Math.max(P.stam,G.stamMax?G.stamMax():100);
        fallGuard(ctx);
        syncDoors(ctx);
        if(h.c){if(!L.wasC){L.wasC=true;L.run=false;L.sneak=false;L.ghost=false;L.funk='';L.funkT=0;L.pan='caught';L.panSig='';specTgt=null;}
          if(L.ghost)ghostLocal(ctx,dt);
          else{/* erwischt: auf die Bank */if(P.pose&&P.pose.zhG)P.pose=null;const bp=BENCH[ctx.me];if(hyp(P.x-bp.x,P.z-bp.z)>.5){P.x=bp.x;P.z=bp.z;P.y=Y0;P.vy=0;}P.root=Math.max(P.root||0,.3);P.sit={x:bp.x,z:bp.z,h:.45};
            specCam(ctx);}}
        else{L.wasC=false;
          /* Vorsprung: Jäger bleiben in der Hütte */
          if(mr==='H'&&ctx.t<headT(ctx))PT.pushOut(P,HUT_DOOR,.45);
          if(h.st>0)P.root=Math.max(P.root||0,.2);
          if((h.e.nz||0)>ctx.t)G.MOD.pSpeed*=CFG.NET_SLOW;
          const inW=cellAt(P.x,P.z)===K.WA;if(inW)G.MOD.pSpeed*=CFG.WATER_SP;
          /* Rennen nach eigener Ausdauer. Schleichen (Etappe A, nur Entkommer) geht nicht zusammen mit Rennen */
          if(L.sneak&&mr!=='S')L.sneak=false;const sneak=L.sneak;
          const keys=G.keys,jo=MVZ.joy||{},coreRun=!!(keys.ShiftLeft||keys.ShiftRight||jo.run),want=(L.run||coreRun)&&P.moving&&!inW&&!sneak;
          const pu=(h.e.pu||0)>ctx.t,can=want&&(h.A>0||pu),coreSp=G.S&&G.S.books&&G.S.books[0]?9.36:7.2;
          if(can){G.MOD.pSpeed*=(coreRun?CFG.RUN_SP/coreSp:CFG.RUN_SP/CFG.WALK_SP)*(pu?1.15:1);}else if(coreRun&&P.moving)G.MOD.pSpeed*=CFG.WALK_SP/coreSp;
          if(sneak&&P.moving)G.MOD.pSpeed*=CFG.SNEAK_SP;
          if(on_(h,'tt',ctx.t))G.MOD.pSpeed*=mr==='H'?CFG.ITEMS.tt.spH:CFG.ITEMS.tt.sp;
          if(on_(h,'bu',ctx.t))G.MOD.pSpeed*=CFG.GHOST.SLOW;
          document.body.classList.toggle('zh-buh',on_(h,'bu',ctx.t));
          /* Türschloss: Jäger kommen nicht durch */
          if(mr==='H')for(const D2 of DOORS)if(D2.until>ctx.t)PT.pushOut(P,D2.box,.45);
          /* Fernglas: Kamera geht weiter weg */
          if(L.camO&&L.camD){const want2=L.camD*(on_(h,'fg',ctx.t)?CFG.ITEMS.fg.zoom:1);if(Math.abs(L.camO.dist-want2)>.01)L.camO.dist+=(want2-L.camO.dist)*Math.min(1,dt*4);}
          /* Jäger hören Geräusche (Ring zeichnet render) */
          if(mr==='H')hearLocal(ctx);
          /* Springen kostet; zu müde = kein Sprung */
          if(keys.Space&&P.ground&&h.A<-CFG.JUMP.A&&!pu){P.root=Math.max(P.root||0,.02);if(G.time-(L.jt||0)>3){L.jt=G.time;funk('Zu müde zum Springen. Setz dich kurz hin.',3);}}
          if(L.jumpGround&&!P.ground&&P.vy>4){ctx.act('jp');L.loudT=.9;}L.jumpGround=P.ground;
          /* Tätigkeit an den Gastgeber */
          const m=api.forceMv!=null?api.forceMv:P.sit?3:inW&&P.moving?4:P.moving?(can?2:sneak?5:1):0;
          if(m===5&&L.bd&&!inPause(ctx))L.bd.sn+=dt;   /* Abzeichen „Schleicher“ */
          if(inPause(ctx))P.root=Math.max(P.root||0,.15);   /* Kurze Runden: Pause zwischen den Runden */
          if(L.loudT>0)L.loudT-=dt;L.vol=L.loudT>0?3:NLV[m]||0;L.mvT-=dt;if(m!==L.mv||L.mvT<=0){L.mv=m;L.mvT=2;ctx.act('mv',m);}
          if(L.lastHp!=null&&h.L<L.lastHp-20){document.body.classList.add('zh-hurt');setTimeout(()=>document.body.classList.remove('zh-hurt'),350);}L.lastHp=h.L;
          tips(ctx,dt);
          if(G.touch&&!L.camOn)camUp(ctx,true);}}
      updInteract(ctx);
      drawHud(ctx);drawTags(ctx);barTime(ctx);},
    onEv(ctx,ev){const me=ctx.me,R=SH.rahmen&&!SH.rahmen.quick?SH.rahmen:null,mr=myRole(ctx),Y=Y0;if(!ctx.sim){if(ev.mp&&MAPS[ev.mp]&&ctx.s&&!ctx.host)ctx.s.mp=ev.mp;ensureMap(ctx);}
      const nm=i=>G.esc(nameOf(ctx,i))+(realHuman(ctx,i)?' ('+labelOf(ctx,i)+')':'');
      if(ev.k==='hit'){G.puff(ev.x,Y+1.2,ev.z,[1,.3,.25],14);G.floatText(ev.x,Y+2.3,ev.z,'-'+CFG.HIT,'dmg');if(ev.i===me){G.beep(150,.25,'sawtooth',.07,-60);funk('Getroffen! Lauf weg!',3);}if(ev.by===me)G.beep(300,.08,'square',.05);}
      else if(ev.k==='caught'){const q=posOf(ctx,ev.i);if(q)G.puff(q.x,Y+1,q.z,[1,.85,.2],18);
        if(ev.i===me){G.banner(ev.w==='hit'||!ev.w?'Erwischt!':ev.w==='durst'?'Verdurstet! Du bist raus.':'Zu wenig Essen! Du bist raus.');G.beep(220,.5,'sawtooth',.06,-90);}
        else if(ev.by===me){if(R)R.pop('Gefangen!','gold');G.banner(labelOf(ctx,ev.i)+' gefangen!');G.beep(880,.12,'square',.05);setTimeout(()=>G.beep(1175,.2,'square',.05),120);}
        else G.toast(nm(ev.i)+(ev.by>=0?' wurde von '+labelOf(ctx,ev.by)+' gefangen.':' ist raus.'));}
      else if(ev.k==='go'){if(mr==='H'){if(R)R.num('Los!','go');else G.banner('Los! Fang sie!');}else{G.banner('Die Jäger kommen!');}G.beep(520,.25,'square',.05);}
      else if(ev.k==='ping'){const mine=(ev.t==='h'&&mr==='H')||(ev.t==='e'&&mr==='S');
        if(ev.t==='h'&&!ev.fake&&mr==='S'&&me>=0&&L.bd){L.bd.hp++;const pg=(ctx.s.pg||[]).find(p=>p.t==='h');if(pg&&pg.l.some(q=>q[2]===labelOf(ctx,me)))L.bd.pinged=1;}
        if(mine){G.beep(988,.12,'sine',.06);setTimeout(()=>G.beep(1319,.18,'sine',.06),130);funk(ev.t==='h'?'Ping! Du siehst jetzt, wo die Entkommer sind.':'Ping! Du siehst jetzt, wo alle sind.',6);}
        else if(ev.t==='h'&&mr==='S'&&!ev.fake){G.beep(330,.2,'triangle',.05);funk('Die Jäger haben gerade gesehen, wo du bist. Lauf woanders hin!',6);}}
      else if(ev.k==='half'){G.banner('Halbzeit! Noch '+mmss(rLeft(ctx))+' Minuten.');}
      else if(ev.k==='last5'){G.banner('Noch 5 Minuten! Pings kommen jetzt öfter.');G.beep(440,.3,'square',.05);}
      else if(ev.k==='last1'){G.banner('Noch 1 Minute!');}
      else if(ev.k==='crate'){G.toast('Eine Joker-Kiste ist gelandet ('+areaName(ev.x,ev.z)+')! Goldenes Licht.');G.beep(660,.15,'triangle',.05);setTimeout(()=>G.beep(880,.2,'triangle',.05),140);}
      else if(ev.k==='crateGot'){if(ev.i===me){const t='Joker-Kiste: '+CFG.JK[ev.id].name+' +1!';if(R)R.pop(t,'gold',true);G.toast(t);try{G.SND.chest&&G.SND.chest(1);}catch(e){}}else G.toast(nm(ev.i)+' hat die Joker-Kiste.');}
      else if(ev.k==='coin'){if(ev.i===me){G.floatText(ev.x,Y+1.5,ev.z,'+'+ev.c,'gain');try{G.SND.coin();}catch(e){}}}
      else if(ev.k==='lv'){if(ev.i===me){if(R)R.pop('Level '+ev.lv+'!','gold',true);G.toast('Level '+ev.lv+'! Deine Balken sind größer.');try{G.SND.level();}catch(e){}}}
      else if(ev.k==='buy'){if(ev.i===me){const f=FOOD.find(q=>q.id===ev.id);G.toast('Gekauft: '+(f?f.name:''));try{G.SND.buy();}catch(e){}}L.panSig='';}
      else if(ev.k==='eat'){if(ev.i===me){try{G.SND.eat();}catch(e){}}}
      else if(ev.k==='drink'){if(ev.i===me){G.beep(520,.06,'sine',.04,-200);G.puff(P.x,Y+.3,P.z,[.4,.7,1],6);}}
      else if(ev.k==='no'){if(ev.i===me){G.toast(ev.t);try{G.SND.no();}catch(e){}}}
      else if(ev.k==='jk'){const J=CFG.JK[ev.id];if(ev.i===me){G.toast('Joker: '+J.name+'!');G.beep(780,.12,'triangle',.06);setTimeout(()=>G.beep(1040,.15,'triangle',.06),110);}
        if(roleOf(ctx,ev.i)===mr&&ev.i!==me)G.toast(labelOf(ctx,ev.i)+' benutzt '+J.name+'.');
        if(ev.id==='tn'&&(mr==='S'||ev.i===me))G.puff(ev.x,Y+1,ev.z,[.8,.8,1],14);}
      else if(ev.k==='net'){const q=posOf(ctx,ev.i);if(q)G.puff(q.x,Y+1.2,q.z,[.9,.9,.95],12);if(ev.i===me){G.banner('Netz! Du bist langsam.');}}
      else if(ev.k==='trap'){G.puff(ev.x,Y+.4,ev.z,[.55,.35,.15],14);if(ev.i===me){P.root=Math.max(P.root||0,ev.t);G.banner('In die Falle getappt!');G.beep(200,.3,'square',.05,-40);}else if(mr==='S')G.toast(labelOf(ctx,ev.i)+' steckt in einer Falle!');}
      else if(ev.k==='pop'){G.puff(ev.x,Y+1,ev.z,[.6,.8,1],16);if(ev.i===me)G.toast(ev.kd?'Reingelegt! Das war ein Köder.':'Reingelegt! Das war ein Lockvogel.');}
      /* Etappe A */
      else if(ev.k==='item'){const I=CFG.ITEMS[ev.id];if(!I)return;
        if(ev.id==='rb'){G.puff(ev.x,Y+1,ev.z,[.75,.76,.8],30);G.noise(.4,.05,300);}
        if(ev.i===me){G.toast(I.name+'! '+I.txt+'.');G.beep(700,.1,'triangle',.05);setTimeout(()=>G.beep(940,.12,'triangle',.05),100);}
        else if(ev.id==='ts')G.toast(labelOf(ctx,ev.i)+' hat eine Tür zugesperrt.');
        else if(roleOf(ctx,ev.i)===mr)G.toast(labelOf(ctx,ev.i)+' benutzt '+I.name+'.');}
      else if(ev.k==='itGot'){if(ev.i===me){const I=CFG.ITEMS[ev.id];G.toast('Aufgehoben: '+(I?I.name:'')+'. Tippe es unten an.');try{G.SND.coin();}catch(e){}}}
      else if(ev.k==='hjGot'){const J=CFG.JK[ev.id];G.puff(ev.x,Y+1,ev.z,[1,.85,.4],16);
        if(ev.i===me){const t='Versteckter Joker: '+J.name+'!';if(R)R.pop(t,'gold',true);G.toast(t+' Gefunden '+(SPOT_NAME[ev.w]||'')+'.');try{G.SND.chest&&G.SND.chest(1);}catch(e){}}
        else if(roleOf(ctx,ev.i)===mr)G.toast(labelOf(ctx,ev.i)+' hat einen versteckten Joker gefunden.');}
      else if(ev.k==='buh'){const q=posOf(ctx,ev.i);if(q)G.puff(q.x,Y+2,q.z,[.9,.95,1],14);
        if(ev.i===me){G.banner('Buh! Ein Geist erschreckt dich!');G.beep(180,.35,'sine',.06,-80);}
        else if(ev.by===me){G.toast('Buh! '+labelOf(ctx,ev.i)+' ist erschreckt.');G.beep(240,.3,'sine',.05,120);L.buhG=(L.buhG||0)+1;if(L.buhG>=3)giveBadge(ctx,'geist');}}
      else if(ev.k==='stun'){if(ev.i===me)G.banner('Erschöpft! Iss und trink etwas.');}
      else if(ev.k==='full'){if(ev.i===me){G.toast('Bei den '+(ev.t==='S'?'Entkommern':'Jägern')+' ist kein Platz mehr. Das Los hat entschieden.');try{G.SND.no();}catch(e){}}}
      else if(ev.k==='wake'){if(ev.i===me)G.toast('Du bist wieder fit.');}
      /* Etappe B: Tür zugeschlagen, Falle gestellt */
      else if(ev.k==='slam'){G.puff(ev.x,Y+1.2,ev.z,[.75,.6,.4],10);try{G.noise(.12,.08,220);}catch(e){}
        if(ev.i===me)G.toast('Tür zu! Die Jäger kommen '+CFG.SLAM.T+' s nicht durch.');else if(mr==='H')G.toast('Eine Tür wurde zugeschlagen!');else if(mr==='S')G.toast(labelOf(ctx,ev.i)+' hat eine Tür zugeschlagen.');}
      else if(ev.k==='tset'){if(ev.i===me){G.toast('Falle gestellt! Der nächste Jäger hier bleibt stecken.');G.beep(420,.1,'square',.04);}else if(mr==='S')G.toast(labelOf(ctx,ev.i)+' hat eine Falle gestellt.');}
      /* Etappe C: Kurze Runden */
      else if(ev.k==='rend'){const won=!!ev.w;if(me>=0)evalRound(ctx,ev.rd,won);
        G.banner((ev.last?'Letzte Runde vorbei! ':'Runde '+(ev.rd+1)+' vorbei! ')+(won?'Die Entkommer haben gewonnen.':'Die Jäger haben gewonnen.'));
        if(!ev.last&&me>=0){L.pan='round';L.panSig='';}try{G.beep(won?660:330,.3,'triangle',.05);}catch(e){}}
      else if(ev.k==='round'){if(me>=0){L.pan='';L.panSig='';L.bd=newBd();L.told=false;L.wasC=false;L.run=false;L.sneak=false;L.vk='';
          if(L.ghost){L.ghost=false;if(P.pose&&P.pose.zhG)P.pose=null;}if(L.specOn){L.specOn=false;try{if(G.CAMK&&G.CAMK.ov===specOv)G.CAMK.ov=null;}catch(e){}}
          P.sit=null;P.root=0;camUp(ctx,true);
          const nr=ev.r&&ev.r[me]?ev.r[me]:myRole(ctx);G.banner('Runde '+(ev.rd+1)+'! Du bist jetzt '+(nr==='H'?'Jäger.':'Entkommer.'));}}},
    where(){return null;},
    end(ctx){score(ctx);return ctx.s.sc;},
    reward(ctx,res,me){try{if(ctx.me<0||!realHuman(ctx,me)||PT.auto)return;const s=ctx.s,h=s.h[me],r=roleOf(ctx,me),winS=actorTeam(ctx,'S').some(a=>free(ctx,a)),early=!!s.qt;
      const d=D(),day=today();if(d.day!==day){d.day=day;d.dayN=0;}d.games++;if(h.lv>d.best)d.best=h.lv;
      d.maps=d.maps||{};if(s.mp)d.maps[s.mp]=1;
      const sh=isShort(ctx);let won,c,head;
      if(sh){/* Kurze Runden: wer insgesamt am längsten Entkommer war, gewinnt (alle 8, auch Bots) */
        const tot=s.tot||[],mine=tot[me]||0,best=Math.max(0,...[...Array(NA).keys()].map(a=>tot[a]||0));won=!early&&!!s.fin&&mine>=best&&mine>0;
        d.srGames=(d.srGames|0)+1;if(won){d.srWins=(d.srWins|0)+1;d.wins++;}c=won?CFG.SR_WIN:CFG.SR_LOSE;
        if(s.fin&&L.bdRd<(s.rd|0))evalRound(ctx,s.rd|0,!!(s.rw&&s.rw[s.rw.length-1]));
        if(won)giveBadge(ctx,'rundenk');
        head=early?'Die Runden wurden vorzeitig beendet.':won?'Du hast gewonnen! Du warst am längsten Entkommer.':'Gewonnen hat, wer am längsten Entkommer war.';
        head='<p class="rew">'+head+' Deine Zeit: <b>'+mmss(mine)+'</b>.</p>'+srTable(ctx);}
      else{won=!early&&(r==='S')===winS;if(won){d.wins++;if(r==='S')d.winS++;else d.winH++;}if(r==='S'&&h.c)d.caught++;c=won?CFG.WIN:CFG.LOSE;
        if(!early)evalRound(ctx,0,winS);
        head='<p class="rew">'+(early?'Die Runde wurde vorzeitig beendet.':won?(r==='S'?'Die Entkommer haben gewonnen!':'Die Jäger haben gewonnen!'):(winS?'Die Entkommer haben gewonnen.':'Die Jäger haben gewonnen.'))+' Du warst '+(r==='S'?'Entkommer':'Jäger')+' '+labelOf(ctx,me)+', Level '+h.lv+'.</p>';}
      if(MAP_IDS.every(id=>d.maps[id]))giveBadge(ctx,'welten');
      const full=d.dayN<CFG.DAY_FULL;d.dayN++;if(!full)c=Math.round(c*CFG.LATER);if(kq(ctx)<1)c=Math.round(c*CFG.QUICK_REW);
      G.S.coins+=c;G.S.earned=(G.S.earned||0)+c;   /* Entscheidung Vater 9.12.: große Minispiel-Belohnung geht immer ganz an der Tasche vorbei (wie flucht.js) */
      let xp=0;try{xp=Math.max(1,Math.round(G.xpNeed()*Math.min(CFG.XP_REAL_MAX,CFG.XP_REAL*h.lv)*(kq(ctx)<1?CFG.QUICK_REW:1)));G.gainXp(xp);}catch(e){}
      ctx.resExtra=head+'<p class="rew">+'+fmtC(c)+' Münzen · +'+G.fmt(xp)+' XP'+(full?'':' (die volle Belohnung gibt es '+CFG.DAY_FULL+'-mal am Tag)')+'</p>'+badgeStrip(true);
      try{const A=SH.album;if(A&&won)A.give(sh?'zh_runden':r==='S'?'zh_frei':'zh_jaeger');}catch(e){}
      G.save();}catch(e){err(e);}}
  };
  GAME.render=render;
  PT.add(GAME);

  /* ================= Hilfen für lokal ================= */
  function toggleSit(ctx){const h=meStat(ctx);if(!h||h.c)return;if(P.sit){P.sit=null;return;}if(!P.ground)return;P.sit={x:P.x,z:P.z,h:.45};}
  function specList(ctx){const o=[];for(let a=0;a<NA;a++){const h=stOf(ctx,a);if(h&&!(roleOf(ctx,a)==='S'&&h.c))o.push(a);}return o;}
  function startSpec(ctx){if(L.ghost)setGhost(ctx,false);L.specOn=true;L.pan='';L.panSig='';const l=specList(ctx);L.spec=l.find(a=>roleOf(ctx,a)==='S')!=null?l.find(a=>roleOf(ctx,a)==='S'):(l[0]!=null?l[0]:-1);specCam(ctx);drawPanel(ctx);}
  function nextSpec(ctx){const l=specList(ctx);if(!l.length)return;const k=l.indexOf(L.spec);L.spec=l[(k+1)%l.length];}
  let specTgt=null;const specOv=asp=>{const q=specTgt;if(!q)return{x:P.x,y:Y0+14,z:P.z+8,yaw:0,pitch:-1.05};return{x:q.x,y:Y0+15,z:q.z+9.5,yaw:0,pitch:-1.0};};
  function specCam(ctx){if(L.specOn&&(L.spec<0||!free(ctx,L.spec)&&roleOf(ctx,L.spec)==='S')){const l=specList(ctx);L.spec=l.length?l[0]:-1;}
    const q=L.specOn&&L.spec>=0?posOf(ctx,L.spec):{x:P.x,z:P.z};if(q){if(!specTgt)specTgt={x:q.x,z:q.z};specTgt.x+=(q.x-specTgt.x)*.2;specTgt.z+=(q.z-specTgt.z)*.2;}
    if(G.CAMK&&G.CAMK.ov!==specOv){try{if(SH.cam&&SH.cam.mode)SH.cam.reset();SH.cam.focus(true,{owner:['zombiehunt','party']});}catch(e){}G.CAMK.ov=specOv;}}
  /* Etappe A: Geist. Schwebt über Dächern und Bäumen (keine Wände), andere sehen ihn durchsichtig */
  function setGhost(ctx,on){const h=meStat(ctx);if(!h||!h.c)return;L.ghost=!!on;ctx.act('gh',on?1:0);L.pan='';L.panSig='';
    if(on){L.specOn=false;try{if(G.CAMK&&G.CAMK.ov===specOv)G.CAMK.ov=null;if(SH.cam&&SH.cam.mode)SH.cam.reset();}catch(e){}
      P.root=0;P.sit=null;P.y=Y0+CFG.GHOST.Y;P.vy=0;L.vk='';camUp(ctx,true);funk('Du bist ein Geist! Schwebe zu einem Jäger und mach „Buh!“.',5);}
    else if(P.pose&&P.pose.zhG)P.pose=null;
    drawPanel(ctx);}
  /* 12.12.: Sicherheitsnetz. Wer unter die Hochebene fällt (ins Meer oder auf die Party-Insel), im Kern-Wasser landet
     oder außerhalb des Spielfelds steht, kommt an das nächste Ufer bzw. an die letzte sichere Stelle zurück.
     Sonst schwamm man unter der Karte, keiner konnte einen fangen und die Kamera zeigte die Unterseite. */
  function fallGuard(ctx){if(!ON||!onIsle()||L.ghost)return;
    const X=Math.floor(P.x),Z=Math.floor(P.z),out=X<AREA.x0||Z<AREA.z0||X>=AREA.x1||Z>=AREA.z1,low=P.y<Y0-CFG.FALL;
    if(!out&&!low&&!P.inWater){const n=gi(X,Z);if(walk[n]&&GRID[n]!==K.WA&&!HGT[n]&&P.ground&&Math.abs(P.y-Y0)<.05)L.safe={x:P.x,z:P.z};return;}
    let sp=null,bd=14;for(const i of LIST.shore){const d=hyp(cx(i)-P.x,cz(i)-P.z);if(d<bd&&!inBox(HUTBOX,cx(i),cz(i))){bd=d;sp={x:cx(i),z:cz(i)};}}
    if(!sp)sp=L.safe;if(!sp){const st=RO(ctx).sp,s0=st&&st[ctx.me];sp=s0?{x:s0[0],z:s0[1]}:{x:SHOP_PT.x,z:SHOP_PT.z};}
    P.x=sp.x;P.z=sp.z;P.y=Y0;P.vy=0;P.kx=P.kz=0;P.sit=null;P.inWater=false;P.drownT=0;P.ground=true;api.fellN=(api.fellN||0)+1;
    funk(out?'Hoppla, da geht es nicht weiter. Zurück aufs Spielfeld.':'Hoppla, du bist von der Hochebene gefallen. Zurück ans Ufer.',4);}
  function ghostLocal(ctx,dt){const G2=CFG.GHOST;P.root=0;P.sit=null;P.vy=0;P.y=Y0+G2.Y;
    P.x=clamp(P.x,AREA.x0+G2.EDGE,AREA.x1-G2.EDGE);P.z=clamp(P.z,AREA.z0+G2.EDGE,AREA.z1-G2.EDGE);
    if(!P.pose||!P.pose.zhG)P.pose={dy:-90,zhG:1};   /* die eigene Figur unsichtbar, der Mod zeichnet den Geist */
    try{if(G.CAMK&&G.CAMK.ov===specOv)G.CAMK.ov=null;}catch(e){}
    if(!SH.cam||SH.cam.mode!=='top')L.vk='';camUp(ctx);G.MOD.pSpeed*=1.15;}
  /* Jäger hört etwas: leiser Ton, ab und zu ein Wort an der Stelle */
  function hearLocal(ctx){const nz=ctx.s.nz;if(!nz||!nz.length)return;const N=CFG.NOISE;
    for(const o of nz){if(o[4]<=L.hn)continue;L.hn=o[4];const d=hyp(o[0]-P.x,o[1]-P.z),R=N.HEAR[o[2]];if(d>R)continue;
      const v=clamp(1-d/R,.2,1);try{G.noise(.07,.05*v,o[2]>=3?700:o[2]===2?480:320);}catch(e){}
      if(G.time-L.hearT>1.6){L.hearT=G.time;G.floatText(o[0],Y0+1.4,o[1],o[2]>=3?'Lärm!':o[2]===2?'Schritte':'leise ...','xp');}}}
  function quit(ctx){if(ctx.host){if(othersPlaying(ctx)){G.toast('Die anderen spielen noch. Mit „Stopp“ oben beendest du das Spiel für alle.');startSpec(ctx);return;}ctx.act('qu');}
    else PT.abort('Du hast aufgehört. Die anderen spielen weiter.');}
  /* Dinge zum Benutzen: Shop-Theke und Wasser (stehen nur während des Spiels an der richtigen Stelle) */
  const IT_SHOP={id:'zh-shop',x:-999,z:-999,r:3,txt:'Rechtsklick: Shop öffnen',tt:'Antippen: Shop öffnen',use(){const c=cur();if(c)openPan(c,'shop');}};
  const IT_WATER={id:'zh-water',x:-999,z:-999,r:2.2,txt:'Rechtsklick: Trinken und Flasche füllen',tt:'Antippen: Trinken',use(){const c=cur();if(c)c.act('dr');}};
  /* Etappe B: Tür zuschlagen und Falle stellen (nur Entkommer) */
  const IT_SLAM={id:'zh-slam',x:-999,z:-999,r:2.4,txt:'Rechtsklick: Tür zuschlagen',tt:'Antippen: Tür zuschlagen',use(){const c=cur();if(c)c.act('sl');}};
  const IT_TRAP={id:'zh-trap',x:-999,z:-999,r:1.8,txt:'Rechtsklick: Falle stellen',tt:'Antippen: Falle stellen',use(){const c=cur();if(c)c.act('ft');}};
  HOOK.interact.push(w=>w===PT.idx?[IT_SHOP,IT_WATER,IT_SLAM,IT_TRAP]:[]);
  function updInteract(ctx){const h=meStat(ctx),ok=ON&&h&&!h.c&&PT.phase==='play';
    IT_SHOP.x=ok?SHOP_PT.x:-999;IT_SHOP.z=ok?SHOP_PT.z:-999;
    let wx=-999,wz=-999;if(ok){let bd=2.6;for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++){const x=Math.floor(P.x)+dx,z=Math.floor(P.z)+dz;if(cellAt(x,z)===K.WA){const d=hyp(x+.5-P.x,z+.5-P.z);if(d<bd){bd=d;wx=x+.5;wz=z+.5;}}}}
    IT_WATER.x=wx;IT_WATER.z=wz;
    /* Tür: nächstes Türfeld, wenn ich Entkommer bin und wieder zuschlagen darf. Falle: freier Fallen-Platz in der Nähe */
    let sx=-999,sz=-999,tx=-999,tz=-999;
    if(ok&&myRole(ctx)==='S'&&!inPause(ctx)){if(slamWait(ctx,ctx.me)<=0){const d=nearDoor(P.x,P.z,CFG.SLAM.R);if(d>=0){let bd=9;for(const q of HOUSES[d].dc){const e=hyp(q[0]+.5-P.x,q[1]+.5-P.z);if(e<bd){bd=e;sx=q[0]+.5;sz=q[1]+.5;}}}}
      const n=trapNear(P.x,P.z,CFG.TRAPS.R);if(n>=0&&trapReady(ctx,n)){tx=TRAPS[n].x;tz=TRAPS[n].z;}}
    IT_SLAM.x=sx;IT_SLAM.z=sz;IT_TRAP.x=tx;IT_TRAP.z=tz;}
  HOOK.update.push(()=>{const c=cur();if(!c){IT_SHOP.x=IT_WATER.x=IT_SLAM.x=IT_TRAP.x=-999;return;}if(PT.phase==='intro'||PT.phase==='count'){try{ensureMap(c);drawHud(c);}catch(e){err(e);}}else if(PT.phase!=='play'&&document.body.classList.contains('zh-pick'))document.body.classList.remove('zh-pick');});

  /* Tasten (nur in diesem Spiel; sonst gehören sie anderen) */
  document.addEventListener('keydown',e=>{const ctx=cur();if(!ctx||e.repeat||ctx.me<0)return;
    /* Rollenwahl vor dem Start: 1 Entkommer, 2 Jäger, 3 Zufall */
    if((PT.phase==='intro'||PT.phase==='count')&&/^Digit[1-3]$/.test(e.code)&&(G.state==='play'||G.state==='modal')){e.preventDefault();e.stopPropagation();ctx.act('role',PICKS[+e.code.slice(5)-1][0]);return;}
    if(PT.phase!=='play'||G.state!=='play')return;
    const c=e.code;let a=null,v;
    if(c==='KeyM')a='map';else if(c==='KeyR')a='run';else if(c==='KeyC')a='sit';else if(c==='KeyV')a='view';else if(c==='KeyH')a='help';
    else if(/^Digit[1-8]$/.test(c)){a='use';v=SLOTS[+c.slice(5)-1];}
    else if(c==='KeyX')a='sneak';else if(c==='KeyB')a='buh';
    else if(IT_KEY.includes(c)){a='it';v=IT_KEY.indexOf(c);}
    else{const k=JK_KEY.indexOf(c);if(k>=0){const l=myRole(ctx)==='H'?JK_H:JK_S;if(l[k]){a='jk';v=l[k];}}}
    if(c==='Escape'&&L.pan&&L.pan!=='caught'){L.pan='';drawPanel(ctx);e.preventDefault();e.stopPropagation();return;}
    if(!a)return;e.preventDefault();e.stopPropagation();GAME.localAct(ctx,a,v);},true);

  /* ================= Etappe C: Abzeichen, Ergebnistafel, Kleidung (Jäger-Hut, Tarnumhang) ================= */
  const BADGES=[
    {id:'entk1',name:'Erster Sieg als Entkommer',txt:'Gewinne eine Runde als Entkommer.',col:'#3f8fe0'},
    {id:'meister',name:'Meisterjäger',txt:'Fange 3 Entkommer in einer Runde.',col:'#e0453c'},
    {id:'unsicht',name:'Unsichtbar',txt:'Bleib eine Runde lang frei, ohne dass dich ein Ping der Jäger zeigt.',col:'#9aa0aa'},
    {id:'schleich',name:'Schleicher',txt:'Schleiche 60 Sekunden in einer Runde.',col:'#58b368'},
    {id:'geist',name:'Geisterstunde',txt:'Erschrecke als Geist 3 Jäger in einem Spiel.',col:'#b8a8ff'},
    {id:'rundenk',name:'Rundenkönig',txt:'Gewinne die Kurzen Runden.',col:'#ffd24a'},
    {id:'welten',name:'Weltenbummler',txt:'Spiele auf allen Karten (Dorf, Wald, Stadt, Burg).',col:'#c9873a'}];
  const CLOTH=[{key:'hat:8',name:'Jäger-Hut',need:'meister'},{key:'x:tarnumhang',name:'Tarnumhang',need:'unsicht'}];
  const hasB=id=>{try{return !!(D().bdg||{})[id];}catch(e){return false;}};
  function giveBadge(ctx,id){if(!ctx||ctx.sim||PT.auto)return false;const d=D();d.bdg=d.bdg||{};if(d.bdg[id])return false;const B=BADGES.find(b=>b.id===id);if(!B)return false;
    d.bdg[id]=today();G.S.coins+=CFG.BADGE_COIN;G.S.earned=(G.S.earned||0)+CFG.BADGE_COIN;   /* an der Münz-Tasche vorbei */
    (L.newB=L.newB||[]).push(id);G.banner('Neues Abzeichen: '+B.name+'!');G.toast('Abzeichen „'+B.name+'“: +'+fmtC(CFG.BADGE_COIN)+' Münzen');
    const cl=CLOTH.find(c=>c.need===id);if(cl)setTimeout(()=>G.toast(cl.name+' freigeschaltet! Anziehen: Inventar, Modi.'),1600);
    try{G.SND.level();}catch(e){}try{G.save();}catch(e){}return true;}
  /* Am Ende jeder Runde (Kurze Runden) bzw. des Spiels: nur für mich, auf meinem Gerät */
  function evalRound(ctx,rd,winS){if(ctx.me<0||!realHuman(ctx,ctx.me)||PT.auto||rd<=L.bdRd)return;L.bdRd=rd;const me=ctx.me,h=stOf(ctx,me),r=roleOf(ctx,me),b=L.bd||newBd();if(!h)return;
    if(r==='S'&&winS)giveBadge(ctx,'entk1');
    if(r==='H'&&h.k>=3)giveBadge(ctx,'meister');
    if(r==='S'&&!h.c&&b.hp>0&&!b.pinged)giveBadge(ctx,'unsicht');
    if(b.sn>=60)giveBadge(ctx,'schleich');
    L.bd=newBd();}
  const actorName=(ctx,a)=>realHuman(ctx,a)?ctx.pl[a].name:'Bot '+(a+1);
  /* Ergebnistafel der Kurzen Runden: jede Runde, Zeit als Entkommer, Fänge als Jäger, Gesamtzeit */
  function srTable(ctx){const s=ctx.s,rr=s.rr||[],tot=s.tot||[];const ids=[...Array(NA).keys()].sort((a,b)=>(tot[b]||0)-(tot[a]||0));const best=Math.max(0,...ids.map(a=>tot[a]||0));
    let h='<table class="zhRes"><tr><th>Spieler</th>'+rr.map((r,k)=>'<th>Runde '+(k+1)+'</th>').join('')+'<th>Gesamt</th></tr>';
    ids.forEach((a,n)=>{h+='<tr class="'+(a===ctx.me?'me':'')+'"><td>'+(tot[a]===best&&best>0?'<b class="cr">Sieg</b> ':(n+1)+'. ')+G.esc(actorName(ctx,a))+'</td>'+
      rr.map(row=>{const c=row[a]||[0,0,0];return'<td>'+(c[0]?(c[2]?mmss(c[1]):'<b>frei</b> '+mmss(c[1])):'<i>Jäger'+(c[1]?' ('+c[1]+')':'')+'</i>')+'</td>';}).join('')+'<td><b>'+mmss(tot[a]||0)+'</b></td></tr>';});
    return h+'</table>';}
  /* Abzeichen als kleine Plaketten (neue leuchten) */
  function badgeStrip(withAll){const d=D(),nb=L.newB||[];const l=BADGES.filter(b=>(d.bdg||{})[b.id]);if(!l.length&&!nb.length)return'';
    return'<div class="zhBdg">'+(nb.length?'<span class="t">Neu:</span>':'<span class="t">Abzeichen:</span>')+l.filter(b=>withAll||nb.includes(b.id)).map(b=>'<span class="b'+(nb.includes(b.id)?' nw':'')+'" style="--bc:'+b.col+'">'+G.esc(b.name)+'</span>').join('')+'</div>';}
  /* Kleidung über die Schnittstelle von mods/looks.js (HATS, EXTRAS und REQ sind offen, wie bei mods/xmas.js). looks.js bleibt unverändert */
  function lookSetup(){const LK=SH.looks;if(!LK||LK._zh)return;LK._zh=1;
    try{LK.REQ.zh_hut={txt:'Belohnung: Abzeichen „Meisterjäger“ in Zombiehunt',lbl:'Zombiehunt',ok:()=>hasB('meister')};
      LK.REQ.zh_umh={txt:'Belohnung: Abzeichen „Unsichtbar“ in Zombiehunt',lbl:'Zombiehunt',ok:()=>hasB('unsicht')};
      if(!LK.HATS.some(h=>h[0]===8))LK.HATS.push([8,'Jäger-Hut',0,'zh_hut']);
      if(!LK.EXTRAS.some(x=>x.id==='tarnumhang'))LK.EXTRAS.push({id:'tarnumhang',name:'Tarnumhang',req:'zh_umh'});}catch(e){err(e);}}
  lookSetup();
  HOOK.heroDraw.push((mesh,base,h)=>{const Lk=h.look;if(!Lk)return;const helm=h.armor&&h.armor[0];
    if(Lk.hat===8&&!helm){const br=[.36,.24,.13],dk=[.22,.14,.08],gn=[.24,.36,.18];
      mesh.box(base,-.42,2.02,-.4,.42,2.07,.44,br);mesh.box(base,-.27,2.07,-.27,.27,2.36,.27,br);mesh.box(base,-.28,2.08,-.28,.28,2.16,.28,gn);
      mesh.box(base,-.2,2.36,-.2,.2,2.42,.2,dk);mesh.box(base,.22,2.12,-.06,.27,2.6,-.02,[.85,.3,.18]);mesh.box(base,.23,2.45,-.07,.28,2.62,.0,[.95,.8,.3]);}
    if(Array.isArray(Lk.x)&&Lk.x.indexOf('tarnumhang')>=0){const f=Lk.g==='f',bw=(f?.27:.3)+.05,z=Lk.x.indexOf('rucksack')>=0?-.44:-.26,C1=[.32,.42,.22],C2=[.22,.3,.16],C3=[.45,.4,.26];
      mesh.box(base,-bw,.2,z,bw,1.5,z+.07,C1);mesh.box(base,-bw*.7,.9,z-.01,-bw*.1,1.25,z,C2);mesh.box(base,bw*.15,.45,z-.01,bw*.8,.8,z,C3);mesh.box(base,-bw*.6,.3,z-.01,-bw*.05,.55,z,C2);mesh.box(base,bw*.2,1.1,z-.01,bw*.75,1.38,z,C2);
      mesh.box(base,-bw,1.42,z,bw,1.56,.12,C2);if(!helm&&!Lk.hat){mesh.box(base,-.32,1.55,-.33,.32,2.12,-.2,C1);mesh.box(base,-.32,2.0,-.33,.32,2.14,.2,C1);}}});
  function wearing(k){const LK=SH.looks;if(!LK)return false;const l=LK.get(),v=k.slice(k.indexOf(':')+1);return k.startsWith('hat:')?l.hat===+v:Array.isArray(l.x)&&l.x.includes(v);}
  function wear(k,on){const LK=SH.looks;if(!LK)return false;lookSetup();const l=LK.get(),v=k.slice(k.indexOf(':')+1);
    if(k.startsWith('hat:'))l.hat=on?+v:(l.hat===+v?0:l.hat);else{l.x=(l.x||[]).filter(q=>q!==v);if(on)l.x.push(v);}LK.set(l);return wearing(k)===on;}
  /* Inventar, Reiter „Modi“: Abzeichen und Kleidung */
  function invHtml(){const d=D();let h=G.grp('Zombiehunt: Abzeichen ('+BADGES.filter(b=>(d.bdg||{})[b.id]).length+' von '+BADGES.length+')');
    for(const b of BADGES){const got=!!(d.bdg||{})[b.id];h+=G.row(got,'<span class="ic zhBi" style="background:'+(got?b.col:'#3a3a44')+'"></span>',G.esc(b.name),G.esc(b.txt)+(got?'':' Jedes neue Abzeichen: +'+fmtC(CFG.BADGE_COIN)+' Münzen.'),got?'<b style="color:#9fe870">Geschafft</b>':'');}
    h+=G.grp('Zombiehunt: Kleidung (Belohnung)');
    for(const c of CLOTH){const ok=hasB(c.need),on=ok&&wearing(c.key),B=BADGES.find(b=>b.id===c.need);
      h+=G.row(on,'<span class="ic zhBi" style="background:'+(c.key==='hat:8'?'#5c3d20':'#4a5a32')+'"></span>',c.name,ok?'Freigeschaltet. Auch im Kleiderschrank.':'Freischalten mit dem Abzeichen „'+B.name+'“.',ok?G.act(on?'Ausziehen':'Anziehen','zhb:'+(on?'off':'on')+':'+c.key):'');}
    h+=G.row(false,'','Zombiehunt: '+d.games+' Spiele, '+d.wins+' gewonnen'+(d.srGames?', Kurze Runden '+(d.srWins|0)+' von '+d.srGames:''),'Gespielte Karten: '+(MAP_IDS.filter(id=>(d.maps||{})[id]).map(id=>MAPS[id].name).join(', ')||'noch keine'),'');
    return h;}
  try{if(!G.tabExt||!G.tabExt('modes',invHtml))G.invTab({id:'zhbadge',label:'Abzeichen',render:invHtml});}catch(e){err(e);}
  HOOK.shopAct.push((k,a)=>{if(k!=='zhb')return false;const key=a.slice(2).join(':'),c=CLOTH.find(q=>q.key===key);if(!c)return true;
    if(!hasB(c.need)){G.toast('Noch nicht freigeschaltet.');return true;}const on=a[1]==='on';wear(key,on);G.toast(on?c.name+' angezogen!':c.name+' ausgezogen.');return true;});

  /* Sticker und Erfolge */
  try{const A=SH.album;if(A&&A.def){A.def('zh_frei','Nicht erwischt','#3f8fe0',false,'Party');A.def('zh_jaeger','Meister-Jäger','#e0453c',false,'Party');A.def('zh_runden','Rundenkönig','#ffd24a',false,'Party');}}catch(e){err(e);}
  if(G.achDef){
    G.achDef('zh_win1','Zombiehunt-Sieger','Gewinne eine Runde Zombiehunt',()=>D().wins>=1,3);
    G.achDef('zh_lv10','Hunt-Profi','Erreiche Level 10 in einer Runde Zombiehunt',()=>D().best>=10,2);
  }

  const cur=()=>{const c=PT.ctx;return c&&c.id==='zombiehunt'?c:null;};
  /* Bot-Simulation ohne Bild (nur zum Einstellen der Stärke): Platz 0 ist ein Bot mittlerer Stärke als Ersatz für das Kind (Entkommer,
     mit o.role 'H' Jäger), dazu 3 Helfer-Bots (CFG.HELP) und 4 Gegner-Bots nach Gegner-Stufe d. win = wie oft das Team von Platz 0 gewinnt */
  function sim(o){o=o||{};const n=o.n||10,d=o.diff!=null?o.diff:dIdx(),dt=o.dt||.1,q0=api.quick,b0=api.botsOff,nr=api.nextRole,fr=api.forceRoles;
    const out={n,diff:d,winS:0,meFree:0,caught:0,hit:0,starve:0,tFirst:0,ms:0,use:{},hj:0,got:0,noise:0,sneak:0,heard:0,map:o.map||'dorf',mode:o.mode==='K'?'K':'N',rS:0,rSw:0,top:0,surv:0};   /* use/hj/got/noise/sneak/heard: Etappe A, was die Bots nutzen */const t0=performance.now();
    api.quick=!!o.quick;api.botsOff=false;
    try{for(let g=0;g<n;g++){const pl=[0,1,2,3].map(i=>({id:900+i,name:'Sim '+i,bot:true,col:i,sk:.6}));let first=-1;
      const c={def:GAME,id:'zombiehunt',pl,me:-1,host:true,s:{sc:[0,0,0,0]},st:{},t:0,T:CFG.TIME,done:false,ph:'intro',simD:d,
        isBot:()=>true,skill:()=>.6,act(){},ui(){},el:null,sim:o.role==='H'?'H':'S',pos(i){return c.s.p&&c.s.p[i]||null;},
        fx(ev){if(o.dbg&&ev.k==='hit'){const bb=c.X.b[ev.i],hh=stOf(c,ev.i);(out.dbg=out.dbg||[]).push([Math.round(c.t),bb.st,houseOf(ev.x,ev.z)>=0?'haus':hideCell(ev.x,ev.z)?'busch':areaName(ev.x,ev.z),Math.round(hh.A),c.X.b[ev.by].st]);}
          if(ev.k==='caught'){out.caught++;if(ev.w==='hit')out.hit++;else out.starve++;if(first<0)first=c.t;}
          if(ev.k==='item'||ev.k==='jk')out.use[ev.id]=(out.use[ev.id]||0)+1;if(ev.k==='hjGot')out.hj++;if(ev.k==='itGot')out.got++;
          if(ev.k==='slam'||ev.k==='tset')out.use[ev.k]=(out.use[ev.k]||0)+1;
          /* Kurze Runden: Runden, in denen Platz 0 Entkommer war, und ob die Entkommer sie gewonnen haben */
          if(ev.k==='rend'&&roleOf(c,0)===(o.role==='H'?'H':'S')){out.rS++;if(o.role==='H'?!ev.w:ev.w)out.rSw++;}}};
      api.nextRole=null;api.forceRoles=null;api.nextMap=o.map||'dorf';api.nextMode=o.mode==='K'?'K':'N';GAME.start(c);c.ph='play';
      while(c.t<c.T&&!c.done){c.t+=dt;GAME.update(c,dt);for(let a=0;a<NA;a++){if(c.X.mv[a]===5)out.sneak++;const b=c.X.b[a];if(b&&b.st==='noise'&&b._ns!==b.hn){b._ns=b.hn;out.heard++;}}}
      out.noise+=c.X.nn;
      if(isShort(c)){const tot=c.s.tot||[],b=Math.max(...tot);if((tot[0]||0)>=b)out.top++;out.surv+=tot[0]||0;}
      if(actorTeam(c,'S').some(a=>free(c,a)))out.winS++;if(free(c,0))out.meFree++;out.tFirst+=first<0?c.T:first;}}
    finally{api.quick=q0;api.botsOff=b0;api.nextRole=nr;api.forceRoles=fr;}
    out.ms=Math.round((performance.now()-t0)/n);out.role=o.role==='H'?'H':'S';out.win=+((out.role==='H'?n-out.winS:out.winS)/n).toFixed(2);
    /* Kurze Runden: "gewonnen" heißt Gesamtsieg (längste Zeit als Entkommer, Gleichstand zählt), rw = Anteil gewonnener Runden als Entkommer */
    if(out.mode==='K'){out.rw=+(out.rSw/Math.max(1,out.rS)).toFixed(2);out.top=+(out.top/n).toFixed(2);out.win=out.top;out.surv=Math.round(out.surv/n);}out.me=+(out.meFree/n).toFixed(2);out.tFirst=Math.round(out.tFirst/n);out.caught=+(out.caught/n).toFixed(2);
    return out;}
  /* Etappe B: Prüfung der aktuellen Karte (alles zu Fuß erreichbar, Orte vorhanden) */
  function check(){const a=nodeOf(S_START[0].x,S_START[0].z);bfs(a,()=>false);let n=0,t=0;const miss=[];for(let i=0;i<NN;i++)if(walk[i]){t++;if(seen[i]===mark)n++;else if(miss.length<6)miss.push([i%GW,(i/GW)|0]);}
    const ok=p=>{const j=nodeOf(p.x,p.z);return j>=0&&seen[j]===mark;},cnt=k=>{let c=0;for(let i=0;i<NN;i++)if(GRID[i]===k)c++;return c;};
    const kinds={};for(const q of HSPOT)kinds[q.kind]=(kinds[q.kind]||0)+1;
    const doors=HOUSES.filter(h=>!h.hut).map(h=>h.dc[0]).filter(q=>{const j=gi(q[0],q[1]);return walk[j]&&seen[j]===mark;}).length;
    return{id:MAP.id,n,t,miss,shop:ok(SHOP_PT),npc:!!SHOP_NPC,hut:!!HUT&&ok({x:(HUT_DOOR.x0+HUT_DOOR.x1)/2,z:(HUT_DOOR.z0+HUT_DOOR.z1)/2}),
      sS:S_START.every(ok),hS:H_START.every(ok),bench:BENCH.length,traps:TRAPS.length,trapsOk:TRAPS.every(ok),houses:HOUSES.filter(h=>!h.gate).length,gates:HOUSES.filter(h=>h.gate).length,doors,
      water:cnt(K.WA),shore:LIST.shore.length,hide:LIST.bush.length+LIST.corn.length,kinds,spots:HSPOT.length,high:(()=>{let c=0;for(let i=0;i<NN;i++)if(HGT[i]>1&&walk[i]&&seen[i]===mark)c++;return c;})(),
      bridges:cnt(K.BR),ki:cnt(K.KI),fs:cnt(K.FS),coin:LIST.coin.length,patrol:LIST.patrol.length,sol:solidList().length};}
  const api=G.shared.zombiehunt={CFG,FOOD,SLOTS,JK_S,JK_H,GRID,HID,HGT,K,GW,GH,Y0,AREA,HOUSES,LIST,GAME,data:D,
    get SHOP_PT(){return SHOP_PT;},get SHOP_NPC(){return SHOP_NPC;},get HUT_DOOR(){return HUT_DOOR;},get HUTBOX(){return HUTBOX;},get BENCH(){return BENCH;},get RC(){return RC;},
    get S_START(){return S_START;},get H_START(){return H_START;},get TRAPS(){return TRAPS;},
    /* Etappe B/C: Karten, Modus, Abzeichen */
    MAPS,MAP_IDS,T,addMap,useMap,get MAP(){return MAP;},get MI(){return MI;},nextMap:null,nextMode:null,check,hAt,floorAt,solidList,
    BADGES,CLOTH,hasB,wear,wearing,lookSetup,giveBadge(id){const c=cur();return giveBadge(c||{me:0,pl:[]},id);},
    slam(a){const c=cur();if(c&&c.host)return slamDoor(c,a==null?c.me:a,posOf(c,a==null?c.me:a));return false;},
    trap(a){const c=cur();if(c&&c.host)return setTrap(c,a==null?c.me:a,posOf(c,a==null?c.me:a));return false;},
    endRound(){const c=cur();if(c&&c.host&&isShort(c)&&!(c.s.pz>0))endRound(c);},nextRound(){const c=cur();if(c&&c.host&&c.s.pz>0&&!c.s.fin){c.s.pz=c.t;}},
    setMap(w){const c=cur();if(c&&c.host)return setMapWish(c,w);return false;},setMode(m){const c=cur();if(c&&c.host)return setMode(c,m);return false;},
    hiddenFor(a){const c=cur();return c?hiddenFor(c,a):false;},survT(a){const c=cur();return c?survT(c,a):0;},srTotal(a){const c=cur();return c?srTotal(c,a):0;},isShort(){const c=cur();return !!c&&isShort(c);},
    quick:false,nextRole:null,forceRoles:null,forceMv:null,botsOff:false,cellAt,houseOf,areaName,path,nodeOf,los,xpNeed,
    get on(){return ON;},get match(){return cur();},get local(){return L;},
    stat(a){const c=cur();return c?stOf(c,a==null?c.me:a):null;},role(a){const c=cur();return c?roleOf(c,a==null?c.me:a):null;},label(a){const c=cur();return c?labelOf(c,a==null?c.me:a):null;},
    pos(a){const c=cur();return c?posOf(c,a):null;},free(a){const c=cur();return c?free(c,a):false;},
    /* Test-Schalter (nur Gastgeber) */
    ping(t){const c=cur();if(c&&c.host)ping(c,t||'h');},crate(){const c=cur();if(c&&c.host)dropCrate(c);},
    catchS(a,by){const c=cur();if(c&&c.host)catchS(c,a,by==null?-1:by,'hit');},give(co){const c=cur();if(c&&c.host){const h=stOf(c,c.me);if(h)h.co+=co;}},
    skipHead(){const c=cur();if(c&&c.host){c.X.head=0;c.st.head=0;c.s.hd=0;}},xp(a,n){const c=cur();if(c&&c.host)gainXp(c,a,n);},
    openPan(p){const c=cur();if(c)openPan(c,p);},sim,pickRoles,
    /* Etappe A: Test-Schalter */
    HSPOT,HKINDS,IT_IDS,JK_S0,JK_H0,NLV,DOORB,
    giveIt(a,id){const c=cur();if(c&&c.host){const h=stOf(c,a==null?c.me:a);if(h&&h.it.length<CFG.IT.SLOTS)h.it.push(id);}},
    giveJk(a,id,n){const c=cur();if(c&&c.host){const h=stOf(c,a==null?c.me:a);if(h)h.j[id]=(h.j[id]||0)+(n||1);}},
    noise(x,z,lv){const c=cur();if(c&&c.host)emitNoise(c,x,z,lv);},spawnHJ(){const c=cur();if(c&&c.host)spawnHJ(c);},spawnItem(){const c=cur();if(c&&c.host)spawnItem(c);},
    useItem(a,k,yaw){const c=cur();if(c&&c.host){const q=posOf(c,a);return useItem(c,a,k,q,yaw||0);}return false;},
    setGhost(on){const c=cur();if(c)setGhost(c,on);},buh(a){const c=cur();if(c&&c.host)buh(c,a,posOf(c,a));},
    canSeeBot(a,j){const c=cur();if(!c)return null;const o=posOf(c,a),q=posOf(c,j);return !!(o&&q)&&canSee(c,o,q,j,botT(c,a).sight,stOf(c,a));},
    revealed(a){const c=cur();return c?revealed(c,a,posOf(c,a)):false;},hidden(a){const c=cur();return c?hiddenFor(c,a):false;},inSmoke(x,z){const c=cur();return c?inSmoke(c,x,z):false;},teamStr,bfsReach(){const a=nodeOf(S_START[0].x,S_START[0].z);bfs(a,()=>false);let n=0,t=0;for(let i=0;i<NN;i++)if(walk[i]){t++;if(seen[i]===mark)n++;}return{n,t};}};
});
