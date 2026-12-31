/* Hardcore-Welt (Wunsch des Erfinders, WUENSCHE.md vom 21.12., Abschnitte 1 bis 7, Fotos 18742 bis 18749).
   Eine eigene, versteckte Welt (noReset, ohne Lager). Freigeschaltet, wenn die Prinzessin gerettet ist: dann kommt ein Brief mit Totenkopf.
   Eingang: Inventar-Reiter „Modi“ (Abschnitt „Hardcore-Welt“). Ausgang: Stein vor dem Haus oder wieder im Reiter „Modi“.
   Regeln in der Welt: kein Level, keine XP, eigene Hardcore-Münzen, eigene Uhr (Tag 5 min, Nacht 10 min), Zombies nachts und an dunklen Stellen,
   in der Sonne verbrennen sie. Du startest nur mit der Hand. Waffen und Sachen gibt es in Truhen und im Shop. Statt Leben zählen die Körperteile
   (G.shared.koerper aus mods/zhardcore.js, Profil 'welt'). Balken für Wasser, Essen und Ausdauer.
   Abenteuer-Sachen (Schwert, Rüstung, Essen, Münzen, Fähigkeiten) gelten hier nicht und bleiben unberührt; beim Verlassen ist alles wie vorher.
   Die Höhle (EG, UG1, UG2, UG3) baut mods/hchoehle.js über G.shared.hcwelt.
   Zahlen des Erfinders stehen mit „Erfinder“, alle anderen sind Vorschläge (gesammelt in CFG). Für Tests und andere Mods: G.shared.hcwelt. */
MVZ.mod('hcwelt',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G,SH=G.shared;
  const err=e=>console.error('Mod-Fehler',e);
  const clamp=(v,a,b)=>v<a?a:v>b?b:v,rnd=(a,b)=>a+Math.random()*(b-a),hyp=Math.hypot,lerp=(a,b,t)=>a+(b-a)*t;

  /* ================= Werte ================= */
  const CFG={
    DAY:300,NIGHT:600,                      // Erfinder: Tag 5 Minuten, Nacht 10 Minuten
    START_T:15,                             // Vorschlag: ein neuer Lauf beginnt am frühen Morgen
    FADE:20,                                // Vorschlag: Dämmerung 20 s
    WATER:{run:.5,walk:.05},                // Erfinder: Wasser in Prozent pro Sekunde (Rennen, Gehen)
    FOOD:{run:.25,walk:.0125},              // Erfinder: Essen pro Sekunde (Rennen, Gehen)
    STAM:{run:1,walk:.5,sit:1.5,stand:.5},  // Erfinder: Rennen −1, Gehen −0,5, Sitzen +1,5 pro Sekunde. Stehen +0,5: Vorschlag
    MAX:{water:100,food:100,stam:100},      // Vorschlag: alle Balken gehen bis 100 (Wasser in Prozent)
    DRINK:75,                               // Erfinder: Trinken füllt 75 % Wasser auf
    APPLE:{stam:2,water:2,food:5},          // Erfinder: Apfel +2 Ausdauer, +2 % Wasser, +5 Essen
    EMPTY_T:20,                             // Vorschlag: leerer Wasser- oder Essen-Balken: alle 20 s wird ein Körperteil eine Stufe schlechter
    LOW:20,                                 // Vorschlag: ab hier warnt der Balken (blinkt)
    /* Waffen. Schaden, Stoß und Spann-Zeit: Erfinder. Abklingzeit und Reichweite: Vorschlag */
    WP:{hand:{name:'Hand',dmg:5,cd:.42,reach:2.3,push:.5},                    // Erfinder: Hand 5 Schaden
        messer:{name:'Messer',dmg:85,cd:.55,reach:2.6,push:.6},               // Erfinder: Messer 85 Schaden
        stick:{name:'Knockback-Stick',dmg:15,cd:.7,reach:4,push:3},           // Erfinder: 15 Schaden, stößt 3 Blöcke weg. Reichweite: auf dem Blatt vielleicht 10 Blöcke, Vorschlag 4
        bogen:{name:'Bogen',dmg:50,draw:.8,speed:34}},                        // Erfinder: Bogen 50 Schaden. hc22: Normal-Bogen spannt in 0,8 s (Erfinder 22.12., vorher 0,5 s). Bessere Bögen: mods/hcmagie.js
    QUIVER:[0,20,25,30,35,40],              // Erfinder: Pfeiltasche Lv1 20 Pfeile, Lv2 25 Pfeile. hc22 (Erfinder 22.12.): Lv3 30, Lv4 35, Lv5 40 (Shop: mods/hcmagie.js)
    /* Zombie-Arten (Erfinder: Leben und Häufigkeit 65/30/25/10/5; die Summe ist 135, darum im gleichen Verhältnis umgerechnet: 48/22/19/7/4 %) */
    ZK:[{id:'nackt',key:'HCN',name:'Zombie',hp:100,w:65},
        {id:'hose',key:'HCH',name:'Hosen-Zombie',hp:120,w:30,coins:5},     // Erfinder: nur Hosen-Zombies geben Münzen (+5)
        {id:'tshirt',key:'HCT',name:'T-Shirt-Zombie',hp:150,w:25},
        {id:'leder',key:'HCL',name:'Leder-Zombie',hp:200,w:10},
        {id:'stark',key:'HCS',name:'Starker Zombie',hp:300,w:5,size:1.22}],
    ZSPEED:2.2,                             // Vorschlag: etwas langsamer als du beim Gehen (4,6)
    NIGHT_MAX:8,NIGHT_EVERY:5,              // Vorschlag: nachts bis zu 8 Zombies auf der Wiese, alle 5 s einer
    FOREST_MAX:4,FOREST_EVERY:9,            // Vorschlag: im dunklen Wald immer bis zu 4
    VIEW:150,VIEW_TOUCH:115,                // bigmap: so weit siehst du am Tag (PC, Handy)
    SPAWN_R:[20,31],FAR:90,                 // Vorschlag: Abstand beim Erscheinen; weiter weg verschwinden sie wieder (bigmap: vorher 18 bis 30 und 62; höchstens 31, weil der Kern ab 32 das Jagen aufgibt)
    SUN:.2,                                 // Vorschlag: in der Sonne verliert ein Zombie 20 % seiner Leben pro Sekunde
    PUSH_ME:6,                              // Vorschlag: Rückstoß, wenn dich ein Zombie trifft
    APPLE_REGROW:90,                        // Vorschlag: ein Baum hat nach 90 s wieder einen Apfel
    /* Shop. Apfel und Pfeiltasche Lv2: Erfinder. Pfeile, Pflaster, Verband: Vorschlag */
    SHOP:{apfel:10,tasche2:30,pfeil:1,pflaster:20,verband:40},
    /* Truhen (Erfinder). TE1 „10 Münzen und Sachen“, TE2 „4 Pflaster und mehr“: die Sachen sind ein Vorschlag */
    CHESTS:{T1:{pflaster:6,verband:2,apfel:6,coins:100},
            T2:{verband:1,pflaster:6,stick:1,coins:50},
            T3:{bogen:1,tasche:1},
            T4:{brief:1},
            T5:{messer:1},
            TE1:{coins:10,apfel:2,pflaster:1},
            TE2:{pflaster:4,verband:1,pfeile:10}},
    QUICK:20                                // Test-Schalter quick: Uhr 20-mal so schnell
  };
  const TXT={
    t4:'Hallo, komm doch in die Höhle!',      // Erfinder (Brief in T4, ohne das Lach-Gesicht)
    invite:'Du hast die Prinzessin gerettet. Nicht schlecht! Aber schaffst du es auch ohne dein Schwert? In der Hardcore-Welt hast du nur deine Hände. '+
      'Es gibt kein Level, keine Rüstung und keine Heilung von allein. Trink, iss, ruh dich aus und such die Truhen. Und dann komm in die Höhle, wenn du dich traust.',
    sign:'Ein Unbekannter',
    hint:'Hier zählt nur, was du findest. Pass auf deinen Körper auf!'
  };

  /* ================= Karte (bigmap 22.12.: 250 × 250 Kacheln zu 4 Blöcken = 1000 × 1000 Blöcke) =================
     Wunsch des Erfinders über den Vater: „1000 × 1000, richtiges Überleben, so sieht man nicht direkt das Ende der Map“. Aufteilung (Vorschlag, Blöcke):
     Heimat (das alte Wiesen-Stück mit Haus, Shop, Teichen, Garten, Boot und Wald, um OX, OZ verschoben) in der Mitte unten links,
     Verlassene Stadt in der Mitte oben, Militärlager rechts oben, Bauernhof links, Großer See mit Insel rechts unten, Schneeberge oben,
     Felsgebirge mit der Höhle links oben (die Höhle liegt unverändert bei x 136 bis 192, z 0 bis 80, der Eingang ist jetzt am Gebirge),
     Dunkelwald links unten. Am Rand rundherum hohe Berge (nicht begehbar), darum sieht man das Kartenende nicht.
     Böden: G Wiese, F Wald, W Wasser, H Fels (hoch), C Höhle, N Schnee, P Straße, Q Pflaster, D Feldweg, A Sand, L Acker, M Kies, K Steg/Holzbrücke. */
  const MAPW=250,MAPH=250,TL=4;
  const OX=400,OZ=520;                                     // Vorschlag: so weit ist das alte Heimat-Stück verschoben (alte Zahlen + OX, OZ)
  const hh=(a,b)=>{const v=Math.sin(a*127.1+b*311.7)*43758.5453;return v-Math.floor(v);};
  const vn=(x,z,s)=>{x/=s;z/=s;const i=Math.floor(x),j=Math.floor(z),fx=x-i,fz=z-j,u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz),a=hh(i,j),b=hh(i+1,j),c=hh(i,j+1),d=hh(i+1,j+1);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;};
  const MAPG=[];for(let r=0;r<MAPH;r++)MAPG.push(new Array(MAPW).fill('G'));
  const inM=(c,r)=>c>=0&&r>=0&&c<MAPW&&r<MAPH;
  const setT=(c0,c1,r0,r1,ch)=>{for(let r=Math.max(0,r0);r<=Math.min(MAPH-1,r1);r++)for(let c=Math.max(0,c0);c<=Math.min(MAPW-1,c1);c++)MAPG[r][c]=ch;};
  const getT=(c,r)=>inM(c,r)?MAPG[r][c]:'H';
  /* Fläche in Blöcken (Ellipse mit Rauschen am Rand), ok(alt,Spalte,Zeile) darf Kacheln auslassen */
  function blob(cx,cz,rx,rz,ch,nz,ok){const c0=Math.floor((cx-rx*1.4)/TL),c1=Math.ceil((cx+rx*1.4)/TL),r0=Math.floor((cz-rz*1.4)/TL),r1=Math.ceil((cz+rz*1.4)/TL);
    for(let r=r0;r<=r1;r++)for(let c=c0;c<=c1;c++){if(!inM(c,r))continue;const x=(c+.5)*TL,z=(r+.5)*TL,d=Math.hypot((x-cx)/rx,(z-cz)/rz),lim=1+(nz||0)*(vn(x,z,36)-.5);
      if(d<lim&&(!ok||ok(MAPG[r][c],c,r)))MAPG[r][c]=ch;}}
  /* Weg oder Fluss als Linie in Blöcken, w = Breite in Blöcken. Wasser unter einer Straße wird ein Steg (K) */
  const segD=(x,z,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz||1,t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/l));return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);};
  function line(pts,w,fn){for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],c0=Math.floor((Math.min(a[0],b[0])-w)/TL),c1=Math.ceil((Math.max(a[0],b[0])+w)/TL),r0=Math.floor((Math.min(a[1],b[1])-w)/TL),r1=Math.ceil((Math.max(a[1],b[1])+w)/TL);
    for(let r=r0;r<=r1;r++)for(let c=c0;c<=c1;c++)if(inM(c,r)&&segD((c+.5)*TL,(r+.5)*TL,a,b)<=w/2)fn(c,r);}}
  const road=(pts,w,ch)=>line(pts,w||5,(c,r)=>{const t=MAPG[r][c];if(t==='C')return;MAPG[r][c]=t==='W'||t==='K'?'K':(ch||'P');});
  const river=(pts,w)=>line(pts,w,(c,r)=>{const t=MAPG[r][c];if(t!=='C'&&t!=='K')MAPG[r][c]='W';});
  /* ----- Orte (Blöcke). Alle Zahlen Vorschlag ----- */
  const SITES={
    heimat:{cx:OX+60,cz:OZ+40,r:70,name:'Zuhause'},
    stadt:{x0:420,z0:252,x1:640,z1:420,cx:530,cz:336,r:120,name:'Verlassene Stadt'},
    militaer:{x0:764,z0:224,x1:896,z1:328,cx:830,cz:276,r:80,gate:[764,276],name:'Militärlager'},
    hof:{x0:120,z0:436,x1:300,z1:560,cx:215,cz:490,r:90,name:'Bauernhof'},
    see:{cx:760,cz:790,rx:130,rz:110,r:130,name:'Großer See'},
    insel:{cx:760,cz:748,rx:30,rz:24,r:30,name:'Insel'},
    schnee:{x0:240,z0:0,x1:1000,z1:196,cx:620,cz:110,r:150,name:'Schneeberge'},
    huette:{x0:596,z0:78,x1:606,z1:86,cx:601,cz:82,r:20,name:'Berghütte'},
    gebirge:{x0:80,z0:0,x1:240,z1:124,cx:150,cz:70,r:70,name:'Felsgebirge'},
    hoehle:{cx:100,cz:99,r:20,name:'Höhle'},
    wald:{cx:230,cz:790,r:150,name:'Dunkelwald'},
    /* Verschiebung der Orte aus hcmehr3.js (alte Zahlen + dx, dz) */
    tanke:{dx:542.5,dz:516.5},schule:{dx:471,dz:299},kh:{dx:569,dz:260.5},boot:{dx:OX,dz:OZ}};
  const SNOW_Z=196;
  const snowAt=(x,z)=>x>236&&z<SNOW_Z-26*vn(x,0,60);
  /* 1. Rand: hohe Berge rundherum (oben dicker, dort Schnee) */
  for(let r=0;r<MAPH;r++)for(let c=0;c<MAPW;c++){const x=(c+.5)*TL,z=(r+.5)*TL,n=vn(x,z,44),d=Math.min(c,r*(x>240?.8:1),MAPW-1-c,MAPH-1-r);if(d<7+n*5)MAPG[r][c]='H';}
  /* 2. Felsgebirge mit der Höhle (Höhle 'C' genau wie vorher bei Kachel 34 bis 47, Zeile 0 bis 19) und Eingang in einer Bucht im Südwesten */
  for(let r=0;r<36;r++)for(let c=18;c<62;c++){const x=(c+.5)*TL,z=(r+.5)*TL;if(z<118+16*(vn(x,z,30)-.5)||(c>=30&&c<=51&&r<=23))MAPG[r][c]='H';}
  setT(34,47,0,19,'C');
  setT(20,25,22,34,'G');                                   // Bucht vor dem Eingang (x 80 bis 104, z 88 bis 140)
  setT(26,27,23,26,'H');                                   // Felswand mit dem Eingang (Westseite bei x 104)
  /* 3. Schneeberge: Schnee-Boden und viele Felsgipfel (nicht auf dem Weg zur Hütte) */
  const SNOWROAD=[[528,250],[528,176],[566,124],[598,92]];
  for(let r=0;r<60;r++)for(let c=59;c<MAPW;c++){const x=(c+.5)*TL,z=(r+.5)*TL;if(MAPG[r][c]==='G'&&snowAt(x,z))MAPG[r][c]='N';}
  {const peaks=[];for(let i=0;i<80;i++){const x=250+hh(i,3)*730,z=34+hh(i,7)*140;if(!snowAt(x,z+10))continue;let near=false;for(let k=0;k<SNOWROAD.length-1;k++)if(segD(x,z,SNOWROAD[k],SNOWROAD[k+1])<34)near=true;
      if(Math.hypot(x-601,z-82)<40||Math.hypot(x-380,z-176)<14||near)continue;peaks.push([x,z,10+hh(i,9)*20]);}
    for(const p of peaks)blob(p[0],p[1],p[2],p[2]*.8,'H',.6,(t)=>t==='N');
    blob(380,164,22,16,'H',.5,(t)=>t==='N'||t==='G');}       // Quelle des Flusses
  /* 4. Wälder */
  const isG=t=>t==='G';
  blob(230,790,175,150,'F',.7,isG);                          // Dunkelwald
  blob(560,640,95,62,'F',.6,isG);                            // Wald hinter der Heimat
  blob(930,470,40,230,'F',.6,isG);                           // Waldgürtel im Osten
  blob(60,330,40,120,'F',.6,isG);                            // Wald im Westen
  blob(330,180,50,34,'F',.5,isG);                            // Wäldchen am Gebirge
  blob(700,470,34,26,'F',.5,isG);                            // Wäldchen zwischen Stadt und See
  /* 5. Großer See mit Insel, Sandstrand */
  blob(760,790,130,110,'W',.35);
  blob(760,790,140,120,'A',.35,(t,c,r)=>t!=='W'&&t!=='H');
  for(let r=0;r<MAPH;r++)for(let c=0;c<MAPW;c++)if(MAPG[r][c]==='A'){let w=false;for(let k=-2;k<=2&&!w;k++)for(let j=-2;j<=2;j++)if(getT(c+j,r+k)==='W'){w=true;break;}if(!w)MAPG[r][c]='G';}
  blob(760,748,34,28,'A',.3);blob(760,748,28,22,'G',.3);
  blob(560,480,14,10,'W',.4);blob(330,620,16,12,'W',.4);blob(720,560,12,9,'W',.4);blob(270,690,14,11,'W',.4);   // Teiche
  /* 6. Bauernhof: Äcker, Hof */
  setT(32,41,112,124,'L');
  /* 7. Militärlager: Kies */
  setT(191,223,56,81,'M');
  /* 8. Stadt: Pflaster, Wiese auf den Grundstücken */
  setT(105,159,63,104,'G');
  /* 9. Fluss: aus den Schneebergen bis zur Heimat (altes Flussstück oben rechts), dann zum See */
  river([[380,176],[388,260],[398,340],[410,420],[452,482],[482,522]],10);
  river([[528,534],[560,568],[600,622],[630,682],[656,742]],10);
  /* 10. Heimat: das alte Stück (128 × 80 Blöcke) wie vorher, nur verschoben */
  {const c0=OX/TL,r0=OZ/TL;setT(c0,c0+31,r0,r0+19,'G');
    const o=(a,b,cc,d,ch)=>setT(c0+a,c0+b,r0+cc,r0+d,ch);
    o(19,31,0,1,'W');o(21,31,2,3,'W');o(24,31,4,4,'W');o(27,31,5,5,'W');   // Fluss oben rechts
    o(1,2,8,9,'W');o(1,2,12,13,'W');                                         // zwei Teiche links
    o(21,31,13,19,'F');}                                                     // Wald unten rechts
  /* 11. Straßen (P), Feldwege (D), Holzbrücken über Wasser (K) */
  const ROADS=[
    [[300,550],[412,550]],                                  // Heimat nach Westen zum Bauernhof
    [[508,550],[640,550]],                                  // Heimat nach Osten (Tankstelle)
    [[510,550],[510,440],[528,424],[528,252]],              // nach Norden zur Stadt (Hauptstraße)
    [[640,550],[700,610],[748,664]],                        // zum See
    [[420,330],[300,330],[230,262],[160,182],[100,132],[96,120]],   // zur Höhle
    [[640,302],[720,302],[764,276],[800,276]],              // zum Militärlager
    [[300,550],[252,528],[226,500],[208,468]]];             // zum Bauernhof
  for(const p of ROADS)road(p,5);
  road(SNOWROAD,8,'D');
  /* Stadt-Straßen */
  for(const z of[254,302,358,406])road([[420,z],[640,z]],5,'P');
  for(const x of[462,528,590])road([[x,254],[x,420]],5,'P');
  road([[528,254],[528,420]],9,'P');
  setT(130,133,88,90,'Q');                                  // Platz in der Mitte
  /* Feldwege am Hof und im Lager */
  road([[208,468],[180,476],[150,470],[130,470]],4,'D');road([[226,500],[240,508]],4,'D');
  road([[764,276],[850,276],[855,297]],4,'D');   // endet vor der Tür vom Kommando-Haus (hcorte.js)
  /* Steg vom Nordufer zur Insel (Holz über dem Wasser) */
  line([[761,652],[761,728]],4,(c,r)=>{const t=MAPG[r][c];if(t==='W')MAPG[r][c]='K';});
  const MAP=MAPG.map(r=>r.join(''));
  /* Straßen als Rechtecke (für Mods, die Straßen meiden): Läufe von P/K/D-Kacheln je Zeile, dazu der Weg von der Haustür */
  const ROAD=[[OX+11,OZ+13,OX+13.5,OZ+28.5],[OX+11,OZ+26,OX+108,OZ+28.5]];
  for(let r=0;r<MAPH;r++){let s=-1;for(let c=0;c<=MAPW;c++){const t=c<MAPW?MAPG[r][c]:'';const on=t==='P'||t==='D'||t==='K';if(on&&s<0)s=c;if(!on&&s>=0){ROAD.push([s*TL,r*TL,c*TL,r*TL+TL]);s=-1;}}}
  /* Abstand einer Fels-Kachel zur nächsten begehbaren Kachel (für die Berg-Gipfel beim Zeichnen) */
  const HD=new Uint8Array(MAPW*MAPH);{const q=[];for(let r=0;r<MAPH;r++)for(let c=0;c<MAPW;c++){const t=MAPG[r][c];if(t==='H')HD[r*MAPW+c]=99;else{HD[r*MAPW+c]=0;q.push(r*MAPW+c);}}
    for(let h=0;h<q.length;h++){const i=q[h],c=i%MAPW,r=(i-c)/MAPW,d=HD[i]+1;for(const[dc,dr]of[[1,0],[-1,0],[0,1],[0,-1]]){const cc=c+dc,rr=r+dr;if(!inM(cc,rr))continue;const j=rr*MAPW+cc;if(HD[j]>d){HD[j]=d;q.push(j);}}}}
  const OW={x1:MAPW*TL};
  const HOUSE={x0:OX+6,z0:OZ+4,x1:OX+18,z1:OZ+13,door:[OX+11,OZ+13.2]};   // Haus (Startpunkt), wie vorher, nur verschoben
  const START={x:OX+12,z:OZ+8.6,yaw:Math.PI};
  const SHOP={x0:OX+3,z0:OZ+19,x1:OX+10,z1:OZ+27,cx:OX+12.3,cz:OZ+23,kx:OX+7.6,kz:OZ+23};
  const EXIT={x:OX+16.2,z:OZ+16};
  const FOREST={x0:OX+84,z0:OZ+52,x1:OX+128,z1:OZ+80};    // der alte Wald hinter dem Haus (Wald gibt es jetzt an vielen Stellen: Boden 'F')
  /* Truhen: T1 und T2 nah am Haus wie vorher, T3 in der Scheune am Bauernhof, T4 am Höhleneingang, T5 in der Stadt (Vorschlag) */
  const CHESTS=[{id:'T1',x:OX+60,z:OZ+40,yaw:0},{id:'T2',x:OX+87,z:OZ+76,yaw:Math.PI/2},{id:'T3',x:210.5,z:452,yaw:Math.PI},{id:'T4',x:98,z:109.4,yaw:Math.PI},{id:'T5',x:541,z:345,yaw:0}];
  /* Apfelbäume: die vier alten Bänder (verschoben), der Obstgarten am Hof und einzelne Bäume auf den Wiesen */
  const TREES=[];
  const onRoadR=(x,z,m)=>ROAD.some(r=>x>r[0]-m&&x<r[2]+m&&z>r[1]-m&&z<r[3]+m);
  {const add=(x,z)=>{if(onRoadR(x,z,2.2))return;if(Math.hypot(x-OX-60,z-OZ-40)<4)return;if(x<OX+20&&z<OZ+30&&x>OX-2&&z>OZ-2)return;TREES.push([x,z]);};
    for(let i=0;i<9;i++)add(OX+47+((i*37)%7)-3+(i%2)*3,OZ+32+i*5.2);
    for(let i=0;i<7;i++)add(OX+60+i*6.4,OZ+33+((i*13)%5)-2);
    for(let i=0;i<7;i++)add(OX+78+i*6,OZ+45+((i*17)%5)-2);
    for(let i=0;i<6;i++)add(OX+36+i*7,OZ+11+((i*29)%7)-3);
    for(let i=0;i<5;i++)for(let j=0;j<4;j++)add(134+i*10+(j%2)*4,512+j*10);           // Obstgarten am Hof
    for(let i=0;i<90;i++){const x=60+hh(i,31)*880,z=60+hh(i,37)*880,t=MAPG[Math.floor(z/TL)]&&MAPG[Math.floor(z/TL)][Math.floor(x/TL)];if(t!=='G')continue;
      if(x>OX-10&&x<OX+140&&z>OZ-10&&z<OZ+90)continue;if(x>410&&x<650&&z>242&&z<430)continue;if(x>754&&x<906&&z>214&&z<338)continue;if(x>110&&x<310&&z>426&&z<566)continue;add(x,z);}}
  /* Waldbäume: in allen Wald-Kacheln, Raster mit Versatz, nicht auf Wegen, Truhen und Orten */
  const FTREES=[];
  const KEEP=[[OX+84,OZ+52,OX+128,OZ+80,0]];               // (frei für eigene Sperrflächen)
  {for(let z=2;z<WZB();z+=4.3)for(let x=2;x<WXB();x+=4.6){const tx=x+hh(x,z)*2.4-1.2,tz=z+hh(z,x)*2.2-1.1,t=getT(Math.floor(tx/TL),Math.floor(tz/TL));if(t!=='F')continue;
      if(onRoadR(tx,tz,1.6))continue;let ok=true;for(const c of CHESTS)if(Math.hypot(tx-c.x,tz-c.z)<3)ok=false;
      /* große Wälder etwas lichter (Vorschlag): jeder vierte Baum fehlt außerhalb des alten Waldes */
      if(!(tx>OX+84&&tx<OX+128&&tz>OZ+52&&tz<OZ+80)&&hh(tx*1.7,tz*2.3)<.25)ok=false;
      /* nicht direkt neben Wasser oder Fels */
      for(const[a,b]of[[1.3,0],[-1.3,0],[0,1.3],[0,-1.3]]){const n=getT(Math.floor((tx+a)/TL),Math.floor((tz+b)/TL));if(n==='W'||n==='H'||n==='K')ok=false;}
      if(ok)FTREES.push([tx,tz]);}}
  function WXB(){return MAPW*TL;}function WZB(){return MAPH*TL;}
  /* Büsche (Holz in mods/hcextra.js): die alten (verschoben) und neue auf den Wiesen */
  const BUSHES=[[24,8],[30,22],[22,40],[34,46],[20,60],[30,70],[44,64],[58,58],[66,70],[74,60],[64,48],[70,22],[52,6],[16,44],[26,32],[40,36],[78,36],[94,40],[112,36],[100,48],[18,76],[8,70],[56,24]].map(b=>[b[0]+OX,b[1]+OZ]);
  for(let i=0;i<70;i++){const x=60+hh(i,51)*880,z=60+hh(i,57)*880,t=getT(Math.floor(x/TL),Math.floor(z/TL));if(t!=='G'&&t!=='F')continue;if(onRoadR(x,z,2))continue;
    if(x>OX-10&&x<OX+140&&z>OZ-10&&z<OZ+90)continue;if(x>410&&x<650&&z>242&&z<430)continue;if(x>754&&x<906&&z>214&&z<338)continue;if(x>110&&x<310&&z>426&&z<566)continue;if(Math.hypot(x-760,z-748)<40||(x>580&&x<620&&z>64&&z<100))continue;BUSHES.push([+x.toFixed(1),+z.toFixed(1)]);}
  const inRect=(x,z,r)=>x>r.x0&&x<r.x1&&z>r.z0&&z<r.z1;
  const inHouse=(x,z)=>inRect(x,z,HOUSE);
  const inShop=(x,z)=>inRect(x,z,SHOP);
  const tileOf=(x,z)=>{const r=MAPG[Math.floor(z/TL)];return r?r[Math.floor(x/TL)]||'H':'H';};
  const inForest=(x,z)=>tileOf(x,z)==='F';
  const onRoad=(x,z)=>x>=OX+11&&x<OX+13.5&&z>=OZ+13&&z<OZ+28.5||x>=OX+11&&x<OX+108&&z>=OZ+26&&z<OZ+28.5;   // nur die alten Wege an der Heimat, sonst Boden P
  const inCave=(x,z)=>x>132&&x<196&&z<84;                 // bigmap: die Höhle liegt im Felsgebirge (vorher: alles rechts von x 132)
  const inSnow=(x,z)=>snowAt(x,z)||tileOf(x,z)==='N';
  /* Begehbare Böden (für Spawn- und Fundstellen) */
  const GOK={G:1,F:1,P:1,Q:1,D:1,A:1,L:1,M:1,N:1,K:1};
  const groundOk=t=>!!GOK[t];
  const MINI={F:'#2b5a27',C:'#4a4142',H:'#8a8c90',N:'#e9eef4',P:'#6b6b70',Q:'#9a968c',D:'#a8875a',A:'#e6d49a',L:'#7a5230',M:'#8f8a7a',K:'#a0703e'};
  const T_ST=G.T_STEIN,T_GR=G.T_GRASS,T_ER=G.T_ERDE;
  const WDEF={name:'Hardcore-Welt',label:'HC',mapPrice:0,walls:false,noReset:true,noLager:true,ext:false,hcw:true,col:'#5a2a2a',spawn:START,mapW:MAPW,mapH:MAPH,
    hint:TXT.hint,map:MAP,spawners:[],trees:[],portals:[],miniCol:MINI,
    ground(t,bx,bz,v){
      if(t==='C'){const c=SH.hcwelt&&SH.hcwelt.cave&&SH.hcwelt.cave.ground?SH.hcwelt.cave.ground(bx,bz,v):null;return c||[[.36*v,.34*v,.33*v],T_ST,T_ST,[.3,.28,.27]];}
      if(t==='H'){if(bz<SNOW_Z+20&&bx>230){const s=bz<SNOW_Z-30||hh(bx,bz)<.6;return s?[[1.12*v,1.14*v,1.2*v],undefined,T_ST,[.72,.74,.8]]:[[.62*v,.62*v,.66*v],T_ST,T_ST,[.6,.6,.64]];}return[[.56*v,.56*v,.58*v],T_ST,T_ST,[.5,.5,.52]];}
      if(t==='N')return[[1.06*v,1.08*v,1.14*v],undefined,undefined,[.8,.82,.88]];
      if(t==='P')return[[.42*v,.42*v,.44*v],T_ST,T_ST,[.5,.5,.52]];
      if(t==='Q')return[[.66*v,.63*v,.58*v],T_ST,T_ST,[.6,.58,.54]];
      if(t==='D')return bz<SNOW_Z?[[.84*v,.82*v,.8*v],undefined,undefined,[.7,.7,.72]]:[[.72*v,.6*v,.42*v],undefined,T_ER,[.8,.8,.8]];
      if(t==='A')return[[.98*v,.88*v,.62*v],undefined,undefined,[.82,.74,.52]];
      if(t==='L')return[[.92*v,.8*v,.68*v],T_ER,T_ER,[.8,.8,.8]];
      if(t==='M')return[[.58*v,.56*v,.5*v],T_ST,T_ST,[.55,.53,.48]];
      if(t==='K')return[[.66*v,.48*v,.28*v],undefined,undefined,[.5,.36,.2]];
      if(onRoad(bx+.5,bz+.5))return[[.58*v,.56*v,.52*v],T_ST,G.T_SIDE,[.9,.9,.9]];
      if(t==='F')return[[.48*v,.62*v,.42*v],T_GR,G.T_SIDE,[.6,.6,.6]];
      return null;}};
  const idx=G.WORLDS.push(WDEF)-1;
  const inWorld=()=>G.S.world===idx;

  /* ================= Zombie-Arten (Kleidung sichtbar) ================= */
  const SKIN=[.45,.64,.38],SKIN2=[.4,.58,.33];
  const LOOK={nackt:{leg:SKIN,arm:SKIN,body:SKIN2,head:SKIN},
    hose:{leg:[.22,.32,.62],arm:SKIN,body:SKIN2,head:SKIN},
    tshirt:{leg:[.2,.52,.24],arm:SKIN,body:[.88,.88,.84],head:SKIN},
    leder:{leg:[.36,.22,.12],arm:[.5,.32,.17],body:[.55,.35,.18],head:SKIN},
    stark:{leg:[.2,.2,.23],arm:[.34,.46,.3],body:[.3,.42,.27],head:[.36,.5,.32]},
    wache:{leg:[.25,.25,.28],arm:[.6,.62,.66],body:[.62,.64,.68],head:[.36,.5,.32]},
    boss:{leg:[.14,.11,.17],arm:[.2,.15,.24],body:[.17,.13,.21],head:[.9,.88,.8]}};
  function face(kind){return (mesh,b,s,al)=>{try{const bx=(x0,y0,z0,x1,y1,z1,c)=>mesh.box(b,x0*s,y0*s,z0*s,x1*s,y1*s,z1*s,c,al);
    const k=[.08,.06,.06],red=[.8,.12,.1];
    if(kind==='boss'){   // Totenkopf
      bx(-.19,1.72,.26,-.05,1.86,.275,k);bx(.05,1.72,.26,.19,1.86,.275,k);bx(-.03,1.64,.26,.03,1.7,.275,k);
      for(const x of[-.15,-.07,.01,.09])bx(x,1.53,.26,x+.05,1.6,.275,[.98,.96,.9]);bx(-.17,1.52,.258,.17,1.62,.262,k);
      bx(-.03,1.77,.275,.03,1.83,.28,[1,.2,.15]);
      bx(-.34,1.3,-.2,.34,1.5,.2,[.3,.08,.1]);}                               // roter Kragen
    else{
      bx(-.19,1.74,.26,-.07,1.85,.275,kind==='stark'||kind==='wache'?red:k);bx(.07,1.74,.26,.19,1.85,.275,kind==='stark'||kind==='wache'?red:k);
      bx(-.14,1.57,.26,.14,1.62,.275,[.25,.1,.08]);}
    if(kind==='nackt')bx(-.31,.75,-.17,.31,.98,.17,[.32,.3,.28]);                 // Unterhose
    if(kind==='tshirt'){bx(-.52,1.22,-.12,-.3,1.5,.12,[.88,.88,.84]);bx(.3,1.22,-.12,.52,1.5,.12,[.88,.88,.84]);}   // kurze Ärmel
    if(kind==='hose')bx(-.31,.75,-.17,.31,.88,.17,[.18,.26,.52]);
    if(kind==='leder'){bx(-.31,.86,-.17,.31,.94,.17,[.22,.13,.06]);bx(-.52,1.36,-.13,-.3,1.52,.13,[.4,.24,.11]);bx(.3,1.36,-.13,.52,1.52,.13,[.4,.24,.11]);}
    if(kind==='stark'){bx(-.36,1.3,-.2,.36,1.5,.2,[.26,.36,.22]);}
    if(kind==='wache'){bx(-.29,1.92,-.29,.29,2.1,.29,[.55,.57,.6]);bx(-.04,1.66,.27,.04,1.92,.3,[.55,.57,.6]);bx(-.36,1.32,-.2,.36,1.52,.2,[.5,.52,.56]);}
  }catch(e){}};}
  for(const z of CFG.ZK){G.ZT[z.key]={k:z.key,name:z.name,hp:z.hp,dmg:10,roll:1,coins:0,xp:0,speed:CFG.ZSPEED,size:z.size,hcw:true,hcKind:z.id};
    G.ZCOLS[z.key]=LOOK[z.id];G.ZFACES[z.key]=face(z.id);}
  const KBYKEY={};for(const z of CFG.ZK)KBYKEY[z.key]=z;
  /* Wache und Boss (für die Höhle) */
  function defZ(key,id,def){G.ZT[key]=Object.assign({k:key,dmg:10,roll:1,coins:0,xp:0,speed:CFG.ZSPEED,hcw:true,hcKind:id},def);G.ZCOLS[key]=LOOK[id];G.ZFACES[key]=face(id);}
  const ZSUM=CFG.ZK.reduce((a,z)=>a+z.w,0);
  function pickKind(r){r=r==null?Math.random():r;let x=r*ZSUM;for(const z of CFG.ZK){x-=z.w;if(x<0)return z.id;}return 'nackt';}
  const KIND=id=>CFG.ZK.find(z=>z.id===id)||CFG.ZK[0];

  /* ================= Daten ================= */
  function newRun(){return{coins:0,items:{pflaster:0,verband:0,apfel:0},arrows:0,quiver:0,wp:{messer:false,stick:false,bogen:false},chests:{},
    bp:[0,0,0,0,0],water:CFG.MAX.water,food:CFG.MAX.food,stam:CFG.MAX.stam,t:CFG.START_T,day:1,age:0,trees:{},cave:{},sel:'hand',kills:0,pos:null,letter:false,thirstT:0,hungerT:0};}
  const DEF={invited:false,inside:false,from:0,snap:null,visits:0,deaths:0,bestDay:0,bossWins:0,run:null};
  let dc=null;
  function D(){const m=G.S.mods;if(dc&&m&&m.hcwelt===dc)return dc;dc=G.data('hcwelt',DEF);if(!dc.run||typeof dc.run!=='object')dc.run=newRun();
    const r=dc.run,n=newRun();for(const k in n)if(!(k in r))r[k]=n[k];if(!Array.isArray(r.bp)||r.bp.length!==5)r.bp=[0,0,0,0,0];
    for(const k in n.items)if(!(r.items[k]>=0))r.items[k]=0;migrate(r);return dc;}
  /* bigmap: alter Lauf aus der kleinen Welt. Sachen, Truhen, Tag und Höhle bleiben. Du wachst im Haus auf.
     Gespeicherte Stellen auf der alten Wiese (x unter 132) rücken mit dem Heimat-Stück mit (+OX, +OZ). Apfelbäume tragen wieder. */
  function migrate(r){if(r.big===1)return;const old=r.age>0||r.day>1;r.big=1;
    const sh=o=>{if(o&&typeof o.x==='number'&&typeof o.z==='number'&&o.x<132){o.x+=OX;o.z+=OZ;}};
    r.pos=null;r.trees={};
    try{const h=r.hm1;if(h){(h.crates||[]).forEach(sh);if(h.radio&&h.radio.msg)sh(h.radio.msg);}}catch(e){}
    try{const x=r.hx;if(x)for(const k in x)if(Array.isArray(x[k]))x[k].forEach(sh);}catch(e){}
    try{if(r.sack)sh(r.sack);if(r.hm3&&r.hm3.hbox)sh(r.hm3.hbox);}catch(e){}
    if(old)r.bigNews=1;}
  const R=()=>D().run;
  const castleWon=()=>{try{const m=G.S.mods;if(m&&m.castle&&m.castle.won)return true;const c=SH.castle;return !!(c&&c.won);}catch(e){return false;}};
  let test=false;                         // Test-Schalter: Sperre aus
  const unlocked=()=>test||castleWon()||!!D().invited&&castleWon()||(()=>{try{return !!(api.mpPass&&api.mpPass());}catch(e){return false;}})();   /* hcmp: Mitspieler dürfen mit in den gemeinsamen Lauf */

  /* ================= Zustand ================= */
  let leaving=false,quick=false,bright=false,farView=false,myHit=false,bowT=0,drinkCd=0,hudT=0,spawnT=3,forestT=4,checkT=0,lastPhase=-1,warnT=0;
  const arrows=[];                       // fliegende Pfeile
  const rc=[0,0,0,0,0];                  // Erholungs-Uhren (werden nicht benutzt: in der Hardcore-Welt heilt nichts von allein)
  const K=()=>SH.koerper||null;
  const guestHere=()=>!!(G.NET&&G.NET.guest);
  const isHc=z=>!!z&&(z.hc||!!(z.t&&z.t.hcw));
  const alive=z=>!!z&&!z.dead&&!(z.dying>0);

  /* ================= Uhr ================= */
  const CYCLE=()=>CFG.DAY+CFG.NIGHT;
  const isDay=()=>R().t<CFG.DAY;
  function dayness(){const t=R().t,F=CFG.FADE;if(t<CFG.DAY){if(t<F)return t/F;if(t>CFG.DAY-F)return(CFG.DAY-t)/F;return 1;}return 0;}
  const leftS=()=>{const t=R().t;return t<CFG.DAY?CFG.DAY-t:CYCLE()-t;};
  const mmss=s=>{s=Math.max(0,Math.ceil(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
  /* Stunde für die Sonne von mods/daynight.js: Tag 06 bis 20 Uhr, Nacht 20 bis 06 Uhr */
  const dnHour=()=>{const t=R().t;return t<CFG.DAY?6+14*t/CFG.DAY:(20+10*(t-CFG.DAY)/CFG.NIGHT)%24;};
  function setTime(h){const r=R();h=((+h%24)+24)%24;if(h>=6&&h<20)r.t=(h-6)/14*CFG.DAY;else r.t=CFG.DAY+((h-20+24)%24)/10*CFG.NIGHT;lastPhase=-1;if(inWorld())syncClock();}

  /* ================= Hilfen ================= */
  const say=(t)=>{try{G.toast(t);}catch(e){}};
  const beep=(...a)=>{try{G.beep(...a);}catch(e){}};
  function placeP(x,z,yaw){P.x=x;P.z=z;P.y=Math.max(0,G.groundAt(x,z));P.vy=0;P.kx=P.kz=0;P.sit=null;if(yaw!==undefined)P.yaw=yaw;P.pitch=0;P.protect=Math.max(P.protect||0,1.5);}
  function freeSpot(x,z,r){const p={x,y:0,z};G.collide(p,r||.45,true);return hyp(p.x-x,p.z-z)<.05;}
  function walkable(x,z){const t=G.tileAt(x,z);return groundOk(t)&&t!=='K'&&x>2&&z>2&&x<OW.x1-3&&z<G.WZ-2&&!inCave(x,z)&&!inHouse(x,z)&&!inShop(x,z);}   /* bigmap: alle begehbaren Böden */
  /* Treffer auf einen Hardcore-Zombie. w: 'messer' | 'bogen' | 'hand' | 'stick' | 'sonne' (für mods/hcfx.js) */
  function hitZ(z,d,w,head,burn){
    if(!alive(z))return;z._hcW=w;
    const fh=G.S.fenceHint;G.S.fenceHint=true;myHit=true;
    try{G.hurtZombie(z,d,false,!!head,!!burn);}finally{myHit=false;G.S.fenceHint=fh;}
  }
  function spawnHC(kind,x,z,extra){
    const k=KIND(kind),t=G.ZT[k.key];if(!t)return null;
    const zo=G.spawnFree(k.key,x,z,1,Object.assign({hc:true,hcKind:k.id,noHat:true},extra||{}));
    if(zo){zo.speed=t.speed*rnd(.9,1.1);noHat(zo);G.puff(x,.6,z,[.3,.25,.18],8);}
    return zo;
  }
  function spawnKey(key,x,z,extra){const t=G.ZT[key];if(!t)return null;const zo=G.spawnFree(key,x,z,1,Object.assign({hc:true,hcKind:t.hcKind,noHat:true},extra||{}));if(zo){zo.speed=t.speed;noHat(zo);}return zo;}
  /* Keine Weihnachtsmütze: mods/xmas.js setzt z.noHat jedes Bild neu, darum hier fest */
  function noHat(zo){try{Object.defineProperty(zo,'noHat',{get:()=>true,set(){},configurable:true,enumerable:true});}catch(e){}}
  function dropCoins(x,z,n){if(n>0)G.dropItem(x,z,{k:'hcm',n:Math.round(n)});}
  function addCoins(n,x,z){const r=R();r.coins=Math.max(0,Math.round(r.coins+n));if(n>0){try{G.SND.coin();}catch(e){}if(x!==undefined)G.floatText(x,1.4,z,'+'+n+' Münzen','gain');}}

  /* ================= Körper ================= */
  function bodyHit(src,opt){
    opt=opt||{};const r=R(),k=K();
    if(!inWorld()||G.state!=='play')return;
    const n=opt.n||(src&&src.t&&src.t.hcStages)||1;
    for(let i=0;i<n;i++){
      let p=opt.part!=null?opt.part:(k?k.pickPart():Math.floor(Math.random()*5));
      if(r.bp[p]>=4){const free=[0,1,2,3,4].filter(q=>r.bp[q]<4);if(!free.length)break;p=free[Math.floor(Math.random()*free.length)];}
      const lv=k?k.hit(r.bp,rc,p):(r.bp[p]=Math.min(4,r.bp[p]+1));
      if(k)try{k.apply(p,lv);}catch(e){err(e);}
      if(opt.say)say(opt.say);
    }
    P.hurt=.45;P.lastHurt=G.time;try{G.SND.hurt();}catch(e){}
    if(src&&src.x!==undefined&&!opt.noPush){const dx=P.x-src.x,dz=P.z-src.z,l=hyp(dx,dz)||1;P.kx+=dx/l*CFG.PUSH_ME;P.kz+=dz/l*CFG.PUSH_ME;}
    try{if(SH.feel&&SH.feel.kick)SH.feel.kick(.35);}catch(e){}
    hudT=0;
    if(r.bp.every(v=>v>=4)){try{if(api.beforeDie&&api.beforeDie())return;}catch(e){err(e);}die();}   // Haken für mods/hcextra.js (Letzte Chance)
  }
  /* Pflaster: das schlimmste Teil eine Stufe besser. Verband: zwei Stufen (Erfinder) */
  function heal(stages){const r=R();let any=false;
    for(let i=0;i<stages;i++){let best=-1;for(let p=0;p<5;p++)if(r.bp[p]>0&&(best<0||r.bp[p]>r.bp[best]))best=p;if(best<0)break;r.bp[best]--;any=true;}
    return any;}
  function useItem(id){
    if(!inWorld()||G.state!=='play')return false;const r=R(),k=K();
    if(id==='sit'){if(P.sit&&P.sit.hcw){P.sit=null;return true;}P.sit={x:P.x,z:P.z,h:.75,hcw:true};say('Du sitzt. Ausdauer lädt schneller. Lauf los zum Aufstehen.');return true;}
    if(!(r.items[id]>0)){say(id==='apfel'?'Du hast keinen Apfel. Äpfel wachsen an den Bäumen.':id==='pflaster'?'Du hast kein Pflaster.':'Du hast keinen Verband.');try{G.SND.no();}catch(e){}return false;}
    if((P.atkCd||0)>0)return false;
    if(id==='apfel'){
      if(k&&k.canEat&&!k.canEat()){say('Dir ist zu übel. Du kannst gerade nichts essen.');try{G.SND.no();}catch(e){}return false;}
      if(r.food>=CFG.MAX.food-.5&&r.water>=CFG.MAX.water-.5&&r.stam>=CFG.MAX.stam-.5){say('Du bist satt und ausgeruht.');return false;}
      r.items.apfel--;r.food=Math.min(CFG.MAX.food,r.food+CFG.APPLE.food);r.water=Math.min(CFG.MAX.water,r.water+CFG.APPLE.water);r.stam=Math.min(CFG.MAX.stam,r.stam+CFG.APPLE.stam);
      try{if(k&&k.eat)k.eat();}catch(e){}
      G.floatText(P.x,P.y+1.9,P.z,'Apfel: +5 Essen','gain');try{G.SND.eat();}catch(e){}P.atkCd=.5;P.swing=.0001;hudT=0;return true;}
    if(!r.bp.some(v=>v>0)){say('Du bist ganz heil.');return false;}
    r.items[id]--;heal(id==='verband'?2:1);
    try{if(k&&k.bandage)k.bandage();}catch(e){}
    G.floatText(P.x,P.y+1.9,P.z,id==='verband'?'Verband: 2 Stufen besser':'Pflaster: 1 Stufe besser','gain');
    beep(660,.1,'triangle',.05);P.atkCd=.6;hudT=0;return true;
  }

  /* ================= Waffen in der Leiste ================= */
  const ICONS={
    hand:[['..ss.s..','.sssss..','.sssss.s','.ssssss.','.ssssss.','..ssss..','..ssss..','..bbbb..'],{s:'#f0c08a',b:'#5aa7e8'}],
    messer:[['......ww','.....ww.','....ww..','...ww...','..gw....','.gg.....','bg......','b.......'],{w:'#d8dde2',g:'#7a7f86',b:'#6b4526'}],
    stick:[['.......y','......y.','.....b..','....b...','...b....','..b.....','.b......','b.......'],{b:'#8a5a2c',y:'#f4c430'}],
    bogen:[['..www...','.w...s..','w....s..','w..aas..','w....s..','w....s..','.w...s..','..www...'],{w:'#8a5a2c',s:'#e8e8e8',a:'#c9a36a'}]};
  const icon=id=>()=>G.sprite('hcw_'+id,ICONS[id][0],ICONS[id][1]);
  const own=id=>id==='hand'||!!R().wp[id];
  function melee(kind){
    if(!inWorld())return;const w=CFG.WP[kind],k=K();
    P.atkCd=w.cd/Math.max(.25,MOD.atkSpeed||1);P.swing=.0001;try{G.SND.swing();}catch(e){}
    const fx=Math.sin(P.yaw),fz=-Math.cos(P.yaw);let best=null,bd=1e9;
    for(const z of G.zombies){if(!alive(z)||!isHc(z))continue;const dx=z.x-P.x,dz=z.z-P.z,d=hyp(dx,dz),rr=w.reach*((z.t&&z.t.size)||1)**.3;
      if(d>rr||Math.abs(z.y-P.y)>2.5)continue;if(d>.7&&(dx*fx+dz*fz)/d<.55)continue;if(G.losBlocked(P.x,P.z,z.x,z.z))continue;if(d<bd){bd=d;best=z;}}
    if(!best)return;
    let dmg=w.dmg;try{if(k&&k.armMul)dmg*=k.armMul(R().bp);}catch(e){}
    const l=bd||1,ux=(best.x-P.x)/l,uz=(best.z-P.z)/l,push=w.push*8;
    best.kx=(best.kx||0)+ux*push;best.kz=(best.kz||0)+uz*push;best.recoil=.14;best.rx=ux;best.rz=uz;
    hitZ(best,dmg,kind,false,false);try{G.SND.hit();}catch(e){}
    if(kind==='stick')G.puff(best.x,best.y+1.2,best.z,[.9,.8,.4],5);
  }
  function bowUse(){
    if(!inWorld())return;const r=R();
    if(!(r.arrows>0)){if(G.time>(warnT||0)){say(r.quiver?'Keine Pfeile mehr. Im Shop gibt es neue, oder sammel deine Pfeile auf.':'Du hast keine Pfeiltasche.');warnT=G.time+3;}P.atkCd=.4;return;}
    if(bowT>0)return;
    bowT=.0001;P.atkCd=CFG.WP.bogen.draw/Math.max(.25,MOD.atkSpeed||1)+.12;beep(300,.25,'triangle',.02,120);
  }
  function fire(){
    const r=R();if(!(r.arrows>0))return;r.arrows--;
    const w=CFG.WP.bogen,cp=Math.cos(P.pitch),dx=Math.sin(P.yaw)*cp,dy=Math.sin(P.pitch),dz=-Math.cos(P.yaw)*cp;
    arrows.push({x:P.x+dx*.5,y:P.y+1.55+dy*.5,z:P.z+dz*.5,vx:dx*w.speed,vy:dy*w.speed+1.2,vz:dz*w.speed,life:3});
    beep(520,.08,'triangle',.04,-300);hudT=0;
  }
  function handDraw(id){return(mesh,m,a)=>{try{
    if(id==='messer'){mesh.box(m,-.03,-.06,-.03,.03,.16,.03,[.42,.27,.15]);mesh.box(m,-.07,.16,-.035,.07,.2,.035,[.3,.3,.32]);mesh.box(m,-.035,.2,-.01,.035,.62,.01,[.84,.86,.9]);mesh.box(m,-.02,.62,-.01,.02,.68,.01,[.84,.86,.9]);}
    else if(id==='stick'){mesh.box(m,-.03,-.08,-.03,.03,1.05,.03,[.55,.36,.18]);mesh.box(m,-.06,.95,-.06,.06,1.08,.06,[.96,.77,.19]);}
    else if(id==='bogen'){const pull=.04+Math.min(1,bowT)*.22,c=[.55,.36,.18],b=M.mul(m,M.mul(M.tr(0,.35,0),M.rx(1.35)));
      mesh.box(b,-.02,-.42,-.02,.02,.42,.02,c);mesh.box(b,-.02,.38,-.02,.02,.42,.12,c);mesh.box(b,-.02,-.42,-.02,.02,-.38,.12,c);
      mesh.box(b,-.004,-.4,.11+pull,.004,.4,.12+pull,[.93,.93,.9]);
      if(R().arrows>0)mesh.box(b,-.012,-.012,-.4+pull,.012,.012,.12+pull+.02,[.85,.78,.62]);}
  }catch(e){}};}
  for(const id of['hand','messer','stick','bogen']){const w=CFG.WP[id];
    G.toolDef('hcw_'+id,{name:w.name,icon:icon(id),own:()=>false,dmg:()=>w.dmg,
      use(){if(!inWorld())return;if(id==='bogen')bowUse();else melee(id);},hand:id==='hand'?null:handDraw(id)});}
  function myHot(){const r=R(),n=Math.max(8,(G.S.hot||[]).length),h=new Array(n).fill(null);let i=0;for(const id of['hand','messer','stick','bogen'].concat(api.moreWp||[]))if(own(id)&&i<n)h[i++]='hcw_'+id;return h;}   // api.moreWp: weitere Waffen (mods/hcmehr2.js: Speer, Steinaxt)
  function applyHot(selId){const S=G.S,h=myHot();S.hot=h;let i=h.indexOf('hcw_'+(selId||R().sel||'hand'));if(i<0)i=0;S.sel=i;if(G.resetSig)G.resetSig();}
  function curWeapon(){const s=G.sel;return typeof s==='string'&&s.indexOf('hcw_')===0?s.slice(4):null;}

  /* ================= Hinein und hinaus ================= */
  const hasGate=w=>w!==idx&&w>=0&&(w<G.WORLD_LV.length||!!(G.WORLDS[w]&&G.WORLDS[w].main));
  function why(){
    if(!unlocked())return 'Rette erst die Prinzessin im Schloss. Dann bekommst du eine geheimnisvolle Aufgabe.';
    if(inWorld())return '';
    if(!hasGate(G.S.world))return 'Geh erst zurück in eine normale Welt.';
    const s=SH;
    try{if(s.party&&s.party.session)return 'Bring erst das Party-Spiel zu Ende.';}catch(e){}
    if(s.arena&&s.arena.active)return 'Bring erst die Arena zu Ende.';
    if(s.defense&&s.defense.active)return 'Bring erst die Verteidigung zu Ende.';
    if((s.boss&&s.boss.active)||(s.dragon&&s.dragon.active))return 'Besiege erst den Boss.';
    return '';
  }
  function snapshot(){const S=G.S,c=SH.clock;return{hot:(S.hot||[]).slice(),sel:S.sel|0,dn:c?{day:c.day,hour:c.hour}:null,lv:S.level,xp:S.xp,pend:0};}
  /* Kein Level-Aufstieg in der Hardcore-Welt (Erfinder). Der Kern kann trotzdem XP geben (Erfolge, kleine Aufgaben):
     wir stellen Level und XP sofort zurück und heben die XP für das Abenteuer auf (beim Verlassen gibt es sie). */
  function xpGuard(){const S=G.S,sn=D().snap;if(!sn)return;
    if(typeof sn.lv!=='number'){sn.lv=S.level;sn.xp=S.xp;sn.pend=0;return;}
    if(S.level===sn.lv&&S.xp===sn.xp)return;
    let got=0;if(S.level===sn.lv)got=S.xp-sn.xp;
    else if(S.level>sn.lv){const L=S.level,x=S.xp;S.level=sn.lv;got=G.xpNeed()-sn.xp;for(let l=sn.lv+1;l<L;l++){S.level=l;got+=G.xpNeed();}got+=x;}
    S.level=sn.lv;S.xp=sn.xp;if(got>0)sn.pend=(sn.pend||0)+got;try{S.hp=Math.min(S.hp,G.maxHp());}catch(e){}}
  function restoreAdv(){
    const d=D(),S=G.S,sn=d.snap;
    if(sn){if(Array.isArray(sn.hot)&&sn.hot.indexOf('sword')>=0){S.hot=sn.hot.slice();S.sel=S.hot[sn.sel]?sn.sel:0;}
      else{S.hot=['sword',null,null,null,null,null,null,null];if(S.bow>=0)S.hot[1]='bow';S.sel=0;}
      const c=SH.clock;if(c&&sn.dn){try{c.setDay(sn.dn.day);c.set(sn.dn.hour);}catch(e){}}}
    else if(S.hot.indexOf('sword')<0){S.hot=['sword',null,null,null,null,null,null,null];if(S.bow>=0)S.hot[1]='bow';S.sel=0;}
    for(let i=0;i<S.hot.length;i++){const h=S.hot[i];if(typeof h==='string'&&h.indexOf('hcw_')===0)S.hot[i]=null;}
    if(S.hot.indexOf('sword')<0)S.hot[0]='sword';
    const pend=sn&&sn.pend>0?Math.round(sn.pend):0;if(pend)later(1,()=>{if(!inWorld()){try{G.gainXp(pend);G.toast('Für das Abenteuer aufgehoben: +'+pend+' XP');}catch(e){err(e);}}});
    d.snap=null;d.inside=false;arrows.length=0;bowT=0;
    if(P.sit&&P.sit.hcw)P.sit=null;
    setBody(false);
    if(G.resetSig)G.resetSig();
  }
  function setBody(on){const k=K();if(!k)return;
    try{if(on){if(k.profile)k.profile('welt');k.show(true);}else{if(k.on)k.show(false);if(k.profile)k.profile('rostwerk');}}catch(e){err(e);}
    document.body.classList.toggle('hcw-on',!!on);}
  function enterSetup(resume){
    const d=D(),r=R();
    applyHot(r.sel);setBody(true);
    if(resume&&r.pos&&walkPos(r.pos.x,r.pos.z))placeP(r.pos.x,r.pos.z,r.pos.yaw);
    if(r.bigNews){delete r.bigNews;later(5,()=>box('Die Hardcore-Welt ist jetzt riesig!','<p>Sie ist jetzt 1000 mal 1000 Blöcke groß. Es gibt eine verlassene Stadt, ein Militärlager, einen Bauernhof, einen großen See mit Insel und Schneeberge.</p><p>Du wachst in deinem Haus auf. Deine Sachen, deine Truhen und dein Tag sind wie vorher.</p><p><small>Tipp: Tipp auf die kleine Karte oben links (am PC: Klick). Dann siehst du die ganze Welt mit allen Orten.</small></p>',[{t:'Los gehts'}]));}
    P.protect=Math.max(P.protect||0,4);lastPhase=-1;hudT=0;panelSig='';
    if(d.bestDay<r.day)d.bestDay=r.day;
  }
  const walkPos=(x,z)=>x>0&&z>0&&x<G.WX&&z<G.WZ&&G.tileAt(x,z)!=='W'&&G.tileAt(x,z)!=='H';
  function go(){
    const w=why();if(w){say(w);try{G.SND.no();}catch(e){}return false;}
    if(inWorld())return true;
    if(G.state==='shop'||G.state==='inv')G.setState('play');
    if(G.state!=='play')return false;
    const d=D(),S=G.S;
    d.from=S.world;d.snap=snapshot();d.inside=true;d.visits++;S.maps[idx]=true;
    leaving=true;try{G.travel(idx);}finally{leaving=false;}
    enterSetup(true);
    later(2.6,()=>say(R().day===1&&!R().age?'Du hast nur deine Hände. Such die Truhen! Trinken kannst du am Teich.':'Willkommen zurück in der Hardcore-Welt.'));
    G.save();return true;
  }
  function leave(){
    if(!inWorld())return false;
    const d=D(),r=R();r.pos={x:+P.x.toFixed(2),z:+P.z.toFixed(2),yaw:+P.yaw.toFixed(3)};
    const from=hasGate(d.from)?d.from:0;
    restoreAdv();
    for(const z of G.zombies)if(isHc(z))z.dead=true;
    leaving=true;try{G.travel(from);}finally{leaving=false;}
    const L=G.LAGER_SPAWN;placeP(L.x,L.z,L.yaw);P.protect=4;
    later(2.4,()=>say('Du bist zurück im Abenteuer. Alles ist wie vorher.'));
    G.save();return true;
  }

  /* ================= Tod in der Hardcore-Welt (Vorschlag) =================
     Alle Körperteile schwarz: der Hardcore-Lauf ist verloren. Hardcore-Münzen, Waffen und Sachen sind weg, die Truhen sind wieder voll,
     die Höhle fängt von vorn an. Du wachst im Haus auf. Im Abenteuer geht nichts verloren. */
  function die(){
    const d=D(),r=R(),day=r.day;
    try{if(api.altDie&&api.altDie(r))return;}catch(e){err(e);}   /* hcmp: normaler Modus (Rucksack holen) und gemeinsamer Lauf */
    try{if(api.onDie)api.onDie(r);}catch(e){err(e);}   // Haken für mods/hcextra.js (Rekord-Tafel)
    d.deaths=(d.deaths||0)+1;if(d.bestDay<day)d.bestDay=day;
    d.run=newRun();
    for(const z of G.zombies)if(isHc(z))z.dead=true;
    const dr=G.drops;for(let i=dr.length-1;i>=0;i--){const it=dr[i].it;if(it&&(it.k==='hcm'||it.k==='hcpf'))dr.splice(i,1);}
    arrows.length=0;bowT=0;
    try{const k=K();if(k)k.clear();}catch(e){}
    try{const c=api.cave;if(c&&c.reset)c.reset();}catch(e){err(e);}
    placeP(START.x,START.z,START.yaw);P.protect=5;
    applyHot('hand');
    try{G.banner('Tot!');beep(110,.9,'sawtooth',.07,-60);}catch(e){}
    box('Du bist tot!','<p>Alle Körperteile sind schwarz. Der Hardcore-Lauf ist vorbei.</p><p>Hardcore-Münzen, Waffen und Sachen sind weg. Die Truhen sind wieder voll. Du hast '+day+(day===1?' Tag':' Tage')+' geschafft.</p><p><b>Im Abenteuer hast du nichts verloren.</b></p>',[{t:'Im Haus aufwachen'}],'dead');
    G.save();
  }

  /* ================= Fenster (Brief, Shop, Tod) ================= */
  G.css(`
#hcwBox{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:10px}
#hcwBox[hidden]{display:none}
#hcwBox .bx{max-width:min(560px,94vw);max-height:92vh;overflow:auto;background:#241c1c;color:#f1e6d6;border:4px solid #6b2a24;box-shadow:0 0 0 3px #0b0b0b,0 10px 30px rgba(0,0,0,.6);padding:16px 22px;font-size:17px;line-height:1.45;text-align:left}
#hcwBox.letter .bx{background:#e9dcc0;color:#2c2014;border-color:#3a2a14}
#hcwBox h3{margin:0 0 10px;font:700 16px/1.2 var(--f-display);color:#ff8a6a;display:flex;align-items:center;gap:10px}
#hcwBox.letter h3{color:#6b1a10}
#hcwBox h3 .sk{width:26px;height:26px;flex:none;background:#efe6d4;border:2px solid #111;border-radius:50% 50% 35% 35%;position:relative}
#hcwBox h3 .sk:before,#hcwBox h3 .sk:after{content:'';position:absolute;top:8px;width:6px;height:7px;background:#111;border-radius:2px}
#hcwBox h3 .sk:before{left:4px}#hcwBox h3 .sk:after{right:4px}
#hcwBox p{margin:0 0 9px}#hcwBox i.sg{display:block;text-align:right;margin-bottom:10px}
#hcwBox .bt{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:6px}
#hcwBox button{min-width:150px;min-height:44px;font:700 15px var(--f-display);background:#8a2a1c;color:#fff;border:3px solid #111;cursor:pointer}
#hcwBox button.alt{background:#4a4a4a}
#hcwBox .sh{display:flex;flex-direction:column;gap:6px;margin:6px 0 10px}
#hcwBox .sh div{display:flex;align-items:center;gap:10px;background:rgba(255,255,255,.06);border:2px solid #111;padding:5px 8px}
#hcwBox .sh div b{flex:1}#hcwBox .sh div small{display:block;font-weight:400;opacity:.75;font-size:13px}
#hcwBox .sh button{min-width:96px;min-height:38px;font-size:14px}
#hcwBox .sh button[disabled]{opacity:.45;cursor:default}
#hcwBox .co{color:#ffd23a;font-weight:700}
body.touch #hcwBox .bx{font-size:14px;padding:10px 14px;line-height:1.35}body.touch #hcwBox h3{font-size:13px}
body.touch #hcwBox button{min-height:40px;min-width:120px}body.touch #hcwBox .sh button{min-height:36px;min-width:84px}
body.touch #hcwBox .bx{padding:8px 12px;font-size:13.5px;line-height:1.3;max-height:96vh}body.touch #hcwBox h3{margin-bottom:5px}body.touch #hcwBox p{margin-bottom:5px}
body.touch #hcwBox.shop .bx{max-width:96vw;width:720px}body.touch #hcwBox .sh{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin:4px 0 6px}
body.touch #hcwBox .sh div{padding:3px 6px;gap:6px}body.touch #hcwBox .sh div small{font-size:11px}
`);
  let boxEl=null,boxOpen=false,boxFromPlay=false,boxBtns=[],boxKind='';
  function boxRoot(){
    if(boxEl)return boxEl;
    boxEl=document.createElement('div');boxEl.id='hcwBox';boxEl.hidden=true;boxEl.innerHTML='<div class="bx"></div>';document.body.appendChild(boxEl);
    const stop=e=>e.stopPropagation();
    for(const ev of['mousedown','mouseup','touchstart','touchend','touchmove','pointerdown','pointerup','contextmenu','wheel'])boxEl.addEventListener(ev,stop);
    boxEl.addEventListener('click',e=>{e.stopPropagation();const b=e.target.closest('button');if(!b)return;e.preventDefault();
      if(b.dataset.buy){buy(b.dataset.buy);return;}const i=+b.dataset.i;const f=boxBtns[i];closeBox();if(f&&f.fn)try{f.fn();}catch(er){err(er);}});
    return boxEl;}
  function box(title,html,btns,kind){
    const e=boxRoot();boxBtns=btns||[{t:'Weiter'}];boxKind=kind||'';
    e.className=kind==='letter'?'letter':kind==='shop'?'shop':'';
    e.querySelector('.bx').innerHTML='<h3><span class="sk"></span>'+G.esc(title)+'</h3>'+html+'<div class="bt">'+boxBtns.map((b,i)=>'<button type="button" data-i="'+i+'"'+(b.alt?' class="alt"':'')+'>'+G.esc(b.t)+'</button>').join('')+'</div>';
    if(!boxOpen){boxFromPlay=G.state==='play';if(boxFromPlay)G.setState('modal');}
    e.hidden=false;boxOpen=true;
  }
  function closeBox(){if(!boxEl||!boxOpen)return;boxEl.hidden=true;boxOpen=false;boxKind='';if(boxFromPlay&&G.state==='modal')G.setState('play');boxFromPlay=false;}
  window.addEventListener('keydown',e=>{if(!boxOpen)return;if(e.code==='Escape'||e.code==='Enter'||e.code==='KeyE'||e.code==='Space'){closeBox();e.preventDefault();e.stopImmediatePropagation();}},true);
  function invite(){
    box('Ein Brief mit Totenkopf','<p>'+G.esc(TXT.invite)+'</p><i class="sg">'+G.esc(TXT.sign)+'</i><p><small>Den Eingang findest du im Inventar unter „Modi“.</small></p>',
      [{t:'Zum Eingang',fn:()=>{try{G.openInv('modes');}catch(e){}}},{t:'Später',alt:true}],'letter');
  }
  /* Shop */
  function shopHtml(){
    const r=R(),c=CFG.SHOP,cap=CFG.QUIVER[r.quiver]||0,need=Math.max(0,cap-r.arrows),row=(k,name,small,price,dis)=>'<div><b>'+name+'<small>'+small+'</small></b><span class="co">'+price+'</span><button type="button" data-buy="'+k+'"'+(dis||r.coins<price?' disabled':'')+'>Kaufen</button></div>';
    let h='<p>Du hast <span class="co">'+r.coins+' Münzen</span>.</p><div class="sh">';
    h+=row('apfel','Apfel','+5 Essen, +2 % Wasser, +2 Ausdauer',c.apfel);
    h+=row('tasche2','Pfeiltasche Lv2',r.quiver>=2?'Hast du schon.':'25 Pfeile passen hinein. Sie ist gleich voll.',c.tasche2,r.quiver>=2);
    h+=row('pfeile','Pfeile auffüllen',cap?(need?need+' Pfeile, 1 Münze pro Pfeil':'Deine Tasche ist voll.'):'Erst brauchst du eine Pfeiltasche.',Math.max(1,need*c.pfeil),!cap||!need);
    h+=row('pflaster','Pflaster','Ein Körperteil eine Stufe besser',c.pflaster);
    h+=row('verband','Verband','Zwei Stufen besser',c.verband);
    try{if(api.shopMore)h+=api.shopMore(row,r)||'';}catch(e){err(e);}   /* hc22: Pfeiltasche Lv3 bis 5, Bögen, Magie (mods/hcmagie.js) */
    return h+'</div>';}
  function openShopBox(){box('Shop',shopHtml(),[{t:'Fertig'}],'shop');}
  function buy(k){
    const r=R(),c=CFG.SHOP,cap=CFG.QUIVER[r.quiver]||0;let price=0,ok=true;
    try{if(api.buyMore){const res=api.buyMore(k,r);if(res!==undefined){try{if(res)G.SND.buy();else G.SND.no();}catch(e){}hudT=0;
      if(boxEl&&boxOpen&&boxKind==='shop')boxEl.querySelector('.bx').innerHTML='<h3><span class="sk"></span>Shop</h3>'+shopHtml()+'<div class="bt"><button type="button" data-i="0">Fertig</button></div>';return;}}}catch(e){err(e);}   /* hc22 */
    if(k==='apfel')price=c.apfel;else if(k==='tasche2'){price=c.tasche2;ok=r.quiver<2;}else if(k==='pfeile'){const n=Math.max(0,cap-r.arrows);price=n*c.pfeil;ok=n>0;}
    else if(k==='pflaster')price=c.pflaster;else if(k==='verband')price=c.verband;else ok=false;
    if(!ok||r.coins<price){try{G.SND.no();}catch(e){}return;}
    r.coins-=price;
    if(k==='apfel')r.items.apfel++;else if(k==='pflaster')r.items.pflaster++;else if(k==='verband')r.items.verband++;
    else if(k==='tasche2'){r.quiver=2;r.arrows=CFG.QUIVER[2];}else if(k==='pfeile')r.arrows=cap;
    try{G.SND.buy();}catch(e){}hudT=0;
    if(boxEl&&boxOpen&&boxKind==='shop')boxEl.querySelector('.bx').innerHTML='<h3><span class="sk"></span>Shop</h3>'+shopHtml()+'<div class="bt"><button type="button" data-i="0">Fertig</button></div>';
  }

  /* ================= Truhen ================= */
  const allChests=CHESTS.slice();
  function addChest(c){allChests.push(c);}
  const IT={};                         // Benutz-Punkte (werden beim Welt-Laden neu geholt, danach nur verändert)
  function openChest(c){
    const r=R();if(r.chests[c.id]){try{if(api.extraAt&&api.extraAt('chest',c.id,c))return;}catch(e){err(e);}say('Die Truhe ist leer.');return;}   /* hc22: leere Truhe, aber dein Zauberstab liegt noch drin (gemeinsamer Lauf) */
    const inh=CFG.CHESTS[c.id]||{},got=[];r.chests[c.id]=1;
    for(const k in inh){const n=inh[k];
      if(k==='coins'){r.coins+=n;got.push(n+' Münzen');}
      else if(k==='pflaster'||k==='verband'||k==='apfel'){r.items[k]+=n;got.push(n+' '+(k==='pflaster'?'Pflaster':k==='verband'?(n>1?'Verbände':'Verband'):(n>1?'Äpfel':'Apfel')));}
      else if(k==='messer'||k==='stick'||k==='bogen'){r.wp[k]=true;got.push(CFG.WP[k].name);}
      else if(k==='tasche'){if(r.quiver<1)r.quiver=1;r.arrows=Math.max(r.arrows,CFG.QUIVER[r.quiver]);got.push('Pfeiltasche '+r.arrows+'/'+CFG.QUIVER[r.quiver]+' Lv'+r.quiver);}
      else if(k==='pfeile'){const cap=CFG.QUIVER[r.quiver]||0;if(cap){r.arrows=Math.min(cap,r.arrows+n);got.push(n+' Pfeile');}else{r.items.apfel+=1;got.push('1 Apfel');}}
      else if(k==='brief'){r.letter=true;got.push('einen Brief');}}
    try{if(G.SND.chest)G.SND.chest(1);else G.SND.quest();}catch(e){}
    G.puff(c.x,1,c.z,[1,.85,.3],14);
    const newW=['messer','stick','bogen'].find(k=>inh[k]);
    applyHot(newW||curWeapon()||'hand');if(newW)R().sel=newW;
    hudT=0;
    try{if(api.onChest)api.onChest(c);}catch(e){err(e);}   // Haken für mods/hcextra.js (Tagebuch-Seiten)
    try{if(api.extraAt)api.extraAt('chest',c.id,c);}catch(e){err(e);}   /* hc22: Zauberstab in einer zufälligen Truhe (mods/hcmagie.js) */
    if(inh.brief){box('Ein Brief aus Truhe '+c.id,'<p style="font-size:1.25em">'+G.esc(TXT.t4)+'</p><i class="sg">?</i>',[{t:'Weiter'}],'letter');}
    else say('Truhe '+c.id+': '+got.join(', ')+'.'+(newW?' Tippe in der Leiste auf die Waffe.':''));
    G.save();
  }

  /* ================= Benutzen (gelber Hinweis) ================= */
  HOOK.interact.push(w=>{
    if(w!==idx)return null;
    const out=[];
    for(const c of allChests){const it={id:'hcw-'+c.id,x:c.x,z:c.z,r:2.9,txt:'Rechtsklick: Truhe '+c.id+' öffnen',tt:'Antippen: Truhe '+c.id+' öffnen',use(){openChest(c);}};IT['c'+c.id]=it;out.push(it);}
    out.push(IT.shop={id:'hcw-shop',x:SHOP.cx,z:SHOP.cz,r:3,txt:'Rechtsklick: Shop',tt:'Antippen: Shop',use(){openShopBox();}});
    out.push(IT.exit={id:'hcw-exit',x:EXIT.x,z:EXIT.z,r:2.6,txt:'Rechtsklick: Hardcore-Welt verlassen',tt:'Antippen: Hardcore-Welt verlassen',use(){
      box('Hardcore-Welt verlassen?','<p>Deine Hardcore-Sachen bleiben hier und warten auf dich. Im Abenteuer ist alles wie vorher.</p>',[{t:'Verlassen',fn:leave},{t:'Hierbleiben',alt:true}]);}});
    out.push(IT.drink={id:'hcw-drink',x:-99,z:-99,r:-1,txt:'Rechtsklick: Wasser trinken',tt:'Antippen: Wasser trinken',use(){drink();}});
    TREES.forEach((t,i)=>{const it={id:'hcw-tree',x:t[0],z:t[1],r:2.5,txt:'Rechtsklick: Apfel pflücken',tt:'Antippen: Apfel pflücken',use(){pick(i);}};IT['t'+i]=it;out.push(it);});
    try{const c=api.cave;if(c&&c.interact)for(const e of c.interact()||[])out.push(e);}catch(e){err(e);}
    return out;
  });
  function drink(){
    if(drinkCd>0)return;const r=R();
    if(r.water>=CFG.MAX.water-.5){say('Du hast keinen Durst.');return;}
    r.water=Math.min(CFG.MAX.water,r.water+CFG.DRINK);drinkCd=1;hudT=0;
    G.floatText(P.x,P.y+1.9,P.z,'+'+CFG.DRINK+' % Wasser','gain');beep(380,.12,'sine',.05,-160);setTimeout(()=>beep(300,.12,'sine',.04,-120),130);
    try{if(api.onDrink)api.onDrink();}catch(e){err(e);}   // Haken für mods/hcextra.js (schmutziges Wasser)
  }
  function pick(i){const r=R();if((r.trees[i]||0)>r.age){say('Hier hängt gerade kein Apfel.');return;}
    r.trees[i]=r.age+CFG.APPLE_REGROW;r.items.apfel++;hudT=0;const t=TREES[i];G.floatText(t[0],2.4,t[1],'+1 Apfel','gain');try{G.SND.coin();}catch(e){}}
  /* Wasser in der Nähe suchen (für den Trink-Punkt): wenige Proben, nur alle 0,2 s */
  let waterT=0;
  function findWater(){const it=IT.drink;if(!it)return;let best=null,bd=9;
    if(!inCave(P.x,P.z))for(let a=0;a<12;a++){const an=a/12*6.283;for(const d of[1,1.8,2.6]){const x=P.x+Math.sin(an)*d,z=P.z-Math.cos(an)*d;
      if(G.tileAt(x,z)==='W'&&d<bd){bd=d;best=[x,z];}}}
    if(best&&!P.inWater){it.x=best[0];it.z=best[1];it.r=3;}else if(best&&P.inWater){it.x=P.x;it.z=P.z;it.r=3;}else{it.x=it.z=-99;it.r=-1;}}

  /* ================= Bodengegenstände: Münzen und Pfeile ================= */
  HOOK.takeItem.push((it,x,z)=>{
    if(!it||(it.k!=='hcm'&&it.k!=='hcpf'))return undefined;
    if(!inWorld())return false;const r=R();
    if(it.k==='hcm'){addCoins(it.n|0,x,z);hudT=0;return true;}
    const cap=CFG.QUIVER[r.quiver]||0;if(r.arrows>=cap)return false;r.arrows++;hudT=0;G.floatText(x,1.2,z,'+1 Pfeil','gain');return true;
  });
  HOOK.dropDraw.push((d,dyn)=>{
    const it=d.it;if(!it||(it.k!=='hcm'&&it.k!=='hcpf'))return false;
    const y=(d.gy||0)+(d.fall||0);
    if(it.k==='hcm'){const n=Math.min(6,1+Math.floor((it.n||1)/20)),t=G.time*2;
      for(let i=0;i<n;i++){const a=t+i*1.1,x=d.x+Math.cos(a)*.12*(i>0),z=d.z+Math.sin(a)*.12*(i>0);dyn.box(null,x-.14,y+.05+i*.07,z-.14,x+.14,y+.11+i*.07,z+.14,i%2?[.61,.45,.07]:[.72,.59,.14]);}}
    else{const m=M.mul(M.tr(d.x,y+.06,d.z),M.ry(d.x*7));dyn.box(m,-.02,-.02,-.35,.02,.02,.35,[.85,.78,.62]);dyn.box(m,-.04,-.04,-.42,.04,.04,-.32,[.3,.3,.3]);}
    return true;
  });

  /* ================= Schaden am Spieler: nur Körperteile ================= */
  HOOK.incoming.unshift((d,raw,src)=>{
    if(!inWorld())return;
    if(!raw&&d>0&&src&&src.x!==undefined&&(isHc(src)||src.net||src.t))bodyHit(src);
    return 0;
  });
  HOOK.incoming.push(()=>inWorld()?0:undefined);
  /* Fremder Schaden an Hardcore-Zombies (Abenteuer-Fähigkeiten, Begleiter, Klassen …) zählt hier nicht */
  HOOK.hurt.push((z,d)=>{
    if(!inWorld()||myHit||!isHc(z)||z.net)return;
    if('_fxG' in z)return;          // Treffer eines Mitspielers (mods/mp.js) zählt
    z.hp+=d;
  });
  HOOK.kill.push(z=>{
    if(!inWorld()||!isHc(z))return;const r=R();r.kills=(r.kills||0)+1;
    const k=KBYKEY[z.t&&z.t.k];if(k&&k.coins&&!z.net&&z._hcW!=='sonne')dropCoins(z.x,z.z,k.coins);
  });

  /* ================= Pfeile ================= */
  function solidAt(x,y,z){for(const s of G.solids){if(s.dead||s.zOnly||s.lava)continue;if(x>s.x0&&x<s.x1&&z>s.z0&&z<s.z1&&y<s.top)return true;}return false;}
  function updArrows(dt){
    for(let i=arrows.length-1;i>=0;i--){const a=arrows[i];a.life-=dt;let gone=a.life<=0;
      const n=Math.max(1,Math.ceil(hyp(a.vx,a.vy,a.vz)*dt/.35));
      for(let s=0;s<n&&!gone;s++){const h=dt/n;a.vy-=9*h;a.x+=a.vx*h;a.y+=a.vy*h;a.z+=a.vz*h;
        if(a.x<.5||a.z<.5||a.x>G.WX-.5||a.z>G.WZ-.5){gone=true;break;}
        const gy=Math.max(-.3,G.groundAt(a.x,a.z));
        if(a.y<=gy+.05||solidAt(a.x,a.y,a.z)){gone=true;if(G.tileAt(a.x,a.z)!=='W'&&a.y<4.5){const bx=a.x-a.vx*h*1.2,bz=a.z-a.vz*h*1.2;G.dropItem(bx,bz,{k:'hcpf'});}break;}
        for(const z of G.zombies){if(!alive(z)||!isHc(z))continue;const sz=(z.t&&z.t.size)||1;if(hyp(z.x-a.x,z.z-a.z)>.42*sz)continue;if(a.y<z.y+.1||a.y>z.y+2.05*sz)continue;
          const head=a.y>z.y+1.5*sz;z.byBow=true;z.recoil=.12;const l=hyp(a.vx,a.vz)||1;z.rx=a.vx/l;z.rz=a.vz/l;
          let dmg=CFG.WP.bogen.dmg;try{const k=K();if(k&&k.armMul)dmg*=k.armMul(R().bp);}catch(e){}
          hitZ(z,dmg,'bogen',head,false);try{G.SND.hit();}catch(e){}gone=true;break;}}
      if(gone)arrows.splice(i,1);}
  }

  /* ================= Pro Bild ================= */
  const laterQ=[];function later(t,fn){laterQ.push([t,fn]);}
  let caveWas=false;
  HOOK.update.push(dt=>{
    for(let i=0;i<laterQ.length;i++){const l=laterQ[i];l[0]-=dt;if(l[0]<=0){laterQ.splice(i--,1);try{l[1]();}catch(e){err(e);}}}
    if(!inWorld()){invitedCheck(dt);return;}
    const r=R(),S=G.S;
    /* Stimmung zuerst, auch wenn ein Fenster offen ist */
    mood();
    syncClock();xpGuard();
    /* kein Level, keine XP, keine Drops, keine Abenteuer-Heilung (Erfinder: kein Level-Aufstieg) */
    MOD.xp*=0;MOD.drop*=0;MOD.coins*=0;MOD.regen*=0;
    try{const ev=SH.events;if(ev&&ev.data&&ev.data.next<10)ev.data.next=10;}catch(e){}
    try{const mt=SH.mount;if(mt&&mt.riding&&mt.toggle)mt.toggle();}catch(e){}
    if(G.state!=='play')return;
    P.noHit=0;for(let i=0;i<P.acd.length;i++)if(P.acd[i]<.5)P.acd[i]=.5;   // Fähigkeiten aus (die Leiste ist versteckt)
    r.age+=dt;
    /* Uhr */
    const before=isDay();r.t+=dt*(quick?CFG.QUICK:1);
    if(r.t>=CYCLE()){r.t-=CYCLE();r.day++;const d=D();if(d.bestDay<r.day)d.bestDay=r.day;say('Tag '+r.day+' beginnt. Die Sonne verbrennt die Zombies draußen.');beep(523,.14,'triangle',.05);setTimeout(()=>beep(784,.24,'triangle',.05),130);}
    else if(before&&!isDay()){say('Die Nacht beginnt. Jetzt kommen die Zombies! Nagel Tür und Fenster zu.');beep(247,.5,'triangle',.05,-110);}
    /* Balken */
    bars(dt);
    /* Ausdauer des Kerns immer voll (Springen, Ausweichen); Rennen regelt der eigene Balken */
    P.stam=G.stamMax();P.exhaust=0;
    const running=P.moving&&(G.keys.ShiftLeft||G.keys.ShiftRight||(MVZ.joy&&MVZ.joy.run))&&!P.inWater;
    const rs=S.books&&S.books[0]?9.36:7.2;
    if(running)MOD.pSpeed*=r.stam>0?7.2/rs:4.6/rs;            // Abenteuer-Buch der Eile gilt hier nicht. Ohne Ausdauer kein Rennen (Erfinder)
    if(S.books&&S.books[1]&&!P.ground&&P.vy>6.6)P.vy=6.6;      // Buch der Sprünge gilt hier nicht
    /* Bogen spannen */
    if(bowT>0){if(curWeapon()!=='bogen')bowT=0;else{bowT+=dt*Math.max(.25,MOD.atkSpeed||1)/CFG.WP.bogen.draw;if(bowT>=1){bowT=0;fire();}}}
    updArrows(dt);
    if(drinkCd>0)drinkCd-=dt;
    waterT-=dt;if(waterT<=0){waterT=.2;findWater();}
    const cw=curWeapon();if(cw)r.sel=cw;
    /* Fremde Zombies (Abenteuer-Mods) gibt es hier nicht */
    for(const z of G.zombies)if(!z.dead&&!z.net&&!isHc(z))z.dead=true;
    /* Körper */
    const k=K();
    if(k){if(!k.on)setBody(true);try{k.tick(dt,r.bp);}catch(e){err(e);}}
    /* Sonne und Spawnen */
    const nowCave=inCave(P.x,P.z);
    if(nowCave!==caveWas){caveWas=nowCave;if(!guestHere())for(const z of G.zombies)if(isHc(z)&&!z.net&&!z.hcFloor&&!z.dead)z.dead=true;}
    sun(dt);
    if(!guestHere()&&!nowCave)spawn(dt);
    hudT-=dt;if(hudT<=0){hudT=.1;panel();if(k)try{k.hud(r.bp);}catch(e){}}
  });
  function bars(dt){
    const r=R(),run=P.moving&&(G.keys.ShiftLeft||G.keys.ShiftRight||(MVZ.joy&&MVZ.joy.run))&&!P.inWater&&r.stam>0,walk=P.moving&&!run,sit=!!P.sit;
    const q=quick?CFG.QUICK:1;
    r.water=Math.max(0,r.water-(run?CFG.WATER.run:walk?CFG.WATER.walk:0)*dt*q);
    r.food=Math.max(0,r.food-(run?CFG.FOOD.run:walk?CFG.FOOD.walk:0)*dt*q);
    r.stam=clamp(r.stam+(run?-CFG.STAM.run:walk?-CFG.STAM.walk:sit?CFG.STAM.sit:CFG.STAM.stand)*dt*q,0,CFG.MAX.stam);
    if(P.sit&&P.sit.hcw&&(P.moving||!G.keys))P.sit=null;
    /* leere Balken (Vorschlag): Wasser leer: Kopf, Essen leer: Bauch, alle 20 s eine Stufe */
    if(r.water<=0){r.thirstT+=dt*q;if(r.thirstT>=CFG.EMPTY_T){r.thirstT=0;bodyHit(null,{part:0,say:'Du hast großen Durst! Trink am Teich oder am Fluss.',noPush:true});}}else r.thirstT=0;
    if(r.food<=0){r.hungerT+=dt*q;if(r.hungerT>=CFG.EMPTY_T){r.hungerT=0;bodyHit(null,{part:2,say:'Du hast großen Hunger! Iss einen Apfel.',noPush:true});}}else r.hungerT=0;
  }
  /* Licht: Tag, Nacht, Wald und Höhle (Erfinder: Nacht dunkel, Wald und Höhle sind dunkle Stellen) */
  const DAY_SKY=[.56,.79,.95],NIGHT_SKY=[.025,.035,.09],NIGHT_L=[.3,.34,.55],CAVE_SKY=[.015,.012,.012],CAVE_L=[.5,.46,.44];
  function mood(){
    const sky=MOD.sky,li=MOD.light,fog=MOD.fog;
    if(inCave(P.x,P.z)){for(let j=0;j<3;j++){sky[j]=CAVE_SKY[j];li[j]=bright?1:CAVE_L[j];}fog[0]=bright?40:5;fog[1]=bright?120:26;return;}
    const k=bright?1:dayness(),dusk=k>0&&k<1?Math.sin(k*Math.PI):0;
    for(let j=0;j<3;j++){sky[j]=lerp(NIGHT_SKY[j],DAY_SKY[j],k);li[j]=lerp(NIGHT_L[j],1,k);}
    if(dusk>0){sky[0]=lerp(sky[0],.9,dusk*.45);sky[1]=lerp(sky[1],.5,dusk*.35);}
    fog[0]=lerp(12,G.touch?48:60,k);fog[1]=lerp(48,G.touch?CFG.VIEW_TOUCH:CFG.VIEW,k);   // bigmap: am Tag 150 statt 210 Blöcke Sicht, Handy 115 (weniger zu zeichnen; der Rand bleibt hinter Bergen und Nebel)
    if(inForest(P.x,P.z)&&!bright){for(let j=0;j<3;j++)li[j]*=.7;fog[0]*=.55;fog[1]*=.6;}
    if(farView){fog[0]=400;fog[1]=900;}
  }
  /* Sonne und Mond von mods/daynight.js passend zu unserer Uhr; deren Uhr wird beim Verlassen zurückgestellt */
  function syncClock(){const c=SH.clock,d=D();if(!c||!d.snap||!d.snap.dn)return;
    try{c.set(dnHour());let day=d.snap.dn.day;if(day%5===0)day=day>1?day-1:day+1;if(c.day!==day)c.setDay(day);if(c.forced&&c.forceBlood)c.forceBlood(false);}catch(e){}}
  function sun(dt){
    const day=dayness()>.5;
    for(const z of G.zombies){if(!alive(z)||!isHc(z)||z.net)continue;
      if(!day||inForest(z.x,z.z)||inCave(z.x,z.z)||inHouse(z.x,z.z)||z.hcBoss||z.hcNoSun||(api.shade&&api.shade(z.x,z.z))){z.sunT=0;continue;}   /* hcmehr3: api.shade = dunkle Gebäude */
      if(Math.random()<dt*9)G.parts.push({x:z.x+rnd(-.3,.3),y:z.y+rnd(.4,1.9),z:z.z+rnd(-.3,.3),vx:0,vy:rnd(1.5,3),vz:0,life:.4,c:[1,.45+Math.random()*.4,.1],s:.08});
      z.sunT=(z.sunT||0)+dt;if(z.sunT>=1){z.sunT-=1;if(!guestHere())hitZ(z,Math.ceil(z.max*CFG.SUN),'sonne',false,true);}}
  }
  function spawn(dt){
    let nOw=0,nF=0;
    for(const z of G.zombies){if(!alive(z)||!isHc(z)||z.hcFloor)continue;
      const far=hyp(z.x-P.x,z.z-P.z)>CFG.FAR&&!(api.nearMate&&api.nearMate(z.x,z.z,CFG.FAR));if(far&&!z.aggroLock){z.dead=true;continue;}
      if(z.hcForest)nF++;else nOw++;}
    const night=!isDay();
    if(night){spawnT-=dt;if(spawnT<=0){spawnT=CFG.NIGHT_EVERY;if(nOw<CFG.NIGHT_MAX){const p=ringSpot(CFG.SPAWN_R[0],CFG.SPAWN_R[1],(x,z)=>!inForest(x,z));if(p)spawnHC(pickKind(),p[0],p[1],{aggro:true});}}}
    /* bigmap: Wald gibt es an vielen Stellen. Im Ring 12 bis 40 Blöcke um dich wird eine Wald-Kachel gesucht */
    forestT-=dt;if(forestT<=0){forestT=CFG.FOREST_EVERY;if(nF<CFG.FOREST_MAX){
      for(let t=0;t<14;t++){const a=Math.random()*6.283,d=rnd(12,40),x=P.x+Math.cos(a)*d,z=P.z+Math.sin(a)*d;if(!inForest(x,z)||!walkable(x,z)||!freeSpot(x,z))continue;
        spawnHC(pickKind(),x,z,{aggro:false,hcForest:true});break;}}}
  }
  function ringSpot(r0,r1,ok){for(let t=0;t<16;t++){const a=Math.random()*6.283,d=rnd(r0,r1),x=P.x+Math.cos(a)*d,z=P.z+Math.sin(a)*d;if(walkable(x,z)&&(!ok||ok(x,z))&&freeSpot(x,z))return[x,z];}return null;}
  /* Einladung nach dem Schloss (geheimnisvolle Aufgabe) */
  let invT=0;
  function invitedCheck(dt){const d=D();
    if(d.invitedLate&&d.invited&&G.state==='play'){d.invitedLate=false;invite();return;}
    if(d.invited||G.state!=='play'||!castleWon())return;if(!hasGate(G.S.world))return;
    /* Erst den Brief vom Schwarzen Magier (mods/underwater.js) zu Ende lesen lassen, dann unser Brief */
    const uw=SH.underwater;let wait=4;
    try{if(uw&&uw.data){if(!uw.data().sunk||uw.modal){invT=0;return;}wait=12;}}catch(e){}
    invT+=dt;if(invT<wait)return;invT=0;d.invited=true;try{G.banner('Eine geheimnisvolle Aufgabe!');}catch(e){}beep(98,.9,'sawtooth',.05,-30);
    later(.8,()=>{if(G.state==='play')invite();else D().invitedLate=true;});G.save();}

  /* ================= Welt-Wechsel, Start, Tod ================= */
  HOOK.world.push(i=>{
    arrows.length=0;bowT=0;caveWas=false;
    const d=D();
    if(i===idx){document.body.classList.add('hcw-on');return;}
    document.body.classList.remove('hcw-on');
    if(d.inside&&!leaving){restoreAdv();}   // zum Beispiel vom Gastgeber mitgenommen
  });
  HOOK.start.push(()=>{
    dc=null;const d=D(),S=G.S;laterQ.length=0;closeBox();
    wrapKoerper();
    if(S.world===idx){
      if(!d.inside){d.snap=snapshot();d.from=0;d.inside=true;}
      if(d.snap&&d.snap.hot&&d.snap.hot.some(h=>typeof h==='string'&&h.indexOf('hcw_')===0))d.snap.hot=['sword',null,null,null,null,null,null,null];
      enterSetup(true);
    }else if(d.inside)restoreAdv();
    else document.body.classList.remove('hcw-on');
    for(let i=0;i<S.hot.length;i++){const h=S.hot[i];if(S.world!==idx&&typeof h==='string'&&h.indexOf('hcw_')===0)S.hot[i]=null;}
  });
  HOOK.death.push(()=>{
    /* Sollte trotzdem einmal der Abenteuer-Tod kommen: nichts aus dem Abenteuer bleibt hier liegen */
    if(!inWorld())return;const S=G.S;
    for(let i=S.corpses.length-1;i>=0;i--){const c=S.corpses[i];if((c.w||0)!==idx)continue;S.corpses.splice(i,1);S.coins+=c.coins||0;
      if(c.sword>0){if(!S.ownS.includes(c.sword))S.ownS.push(c.sword);if(c.sword>S.sword)S.sword=c.sword;}
      for(const id in c.food){if(G.FOODS[id])S.food[id]=(S.food[id]||0)+c.food[id];}}
    const e=G.$('deadTxt');if(e)e.textContent='Du hast nichts verloren.';
  });
  HOOK.respawn.push(()=>{if(inWorld()){placeP(START.x,START.z,START.yaw);applyHot('hand');S2();}});
  const S2=()=>{G.S.hp=G.maxHp();};
  /* Der Körper (mods/zhardcore.js) schaltet sich sonst außerhalb des Rostwerks selbst aus */
  function wrapKoerper(){const k=K();if(!k||k._hcwWrap)return;k._hcwWrap=true;
    const os=k.show;k.show=function(v){if(!v&&inWorld()&&D().inside)return;return os.apply(this,arguments);};
    const oa=k.alive;k.alive=()=>inWorld()||(typeof oa==='function'?oa():false);}

  /* ================= Abenteuer-Sachen aus: XP, Toasts ================= */
  {const og=G.gainXp;G.gainXp=function(n){if(inWorld())return;return og.apply(this,arguments);};}
  {const ot=G.toast;G.toast=function(t){if(inWorld()&&typeof t==='string'&&/^(Es wird Nacht|Guten Morgen|Blutmond|Gleich ist Mitternacht|Gut geschlafen)/.test(t))return;return ot.apply(this,arguments);};
   const ob=G.banner;G.banner=function(t){if(inWorld()&&t==='Blutmond!')return;return ob.apply(this,arguments);};}
  try{if(SH.weather&&SH.weather.shelters)SH.weather.shelters.push(()=>inWorld());}catch(e){}

  /* ================= Tasten und Handy ================= */
  document.addEventListener('keydown',e=>{
    if(!inWorld()||G.state!=='play'||e.repeat||boxOpen)return;if(e.target&&e.target.tagName==='INPUT')return;
    const c=e.code;let a=null;
    if(c==='Digit1')a='pflaster';else if(c==='Digit2')a='verband';else if(c==='Digit3'||c==='KeyR')a='apfel';else if(c==='Digit4')a='sit';
    else if(/^Digit[5-9]$|^Digit0$|^Minus$|^KeyX$|^KeyH$|^KeyG$|^KeyC$/.test(c))a='x';
    if(!a)return;e.preventDefault();e.stopImmediatePropagation();if(a!=='x')useItem(a);
  },true);
  document.addEventListener('click',e=>{if(!inWorld()||!e.target||!e.target.closest)return;if(e.target.closest('#tEat')){e.preventDefault();e.stopImmediatePropagation();if(G.state==='play')useItem('apfel');}},true);
  document.addEventListener('pointerdown',e=>{if(!inWorld()||!e.target||!e.target.closest)return;if(e.target.closest('#tEat')){e.stopImmediatePropagation();}},true);

  /* ================= Anzeige ================= */
  G.css(`
body.hcw-on #quest,body.hcw-on #abil,body.hcw-on #stam,body.hcw-on #dnClock,body.hcw-on #hpbar,body.hcw-on #combo,body.hcw-on #reset,body.hcw-on #mText,
body.hcw-on #tSuper,body.hcw-on #tShield,body.hcw-on #tMount,body.hcw-on #tBuild,body.hcw-on #tDance,body.hcw-on #tDolphin,body.hcw-on #clBar,body.hcw-on #evWrap,body.hcw-on #evDot,
body.hcw-on #wxT,body.hcw-on #gdWrap,body.hcw-on #qLow,body.hcw-on #hgBar,body.hcw-on #kpBox,body.hcw-on #holyB{display:none!important}
body.hcw-on #top .st:nth-child(1),body.hcw-on #top .st:nth-child(5),body.hcw-on #top .st:nth-child(6){display:none}
#hcwP{position:absolute;top:62px;right:10px;width:min(300px,42vw);padding:7px 10px 8px;font-size:14px;display:none;background:rgba(20,14,14,.86);border:2px solid #5a2222;border-radius:10px;color:#f3e9da}
body.hcw-on #hcwP{display:block}
#hcwP .hd{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;column-gap:8px;white-space:nowrap}
#hcwP .hd b{font:700 13px var(--f-display);letter-spacing:.06em;color:#ff7a5c}
#hcwP .ck{font:600 13px system-ui,sans-serif;color:#ffd23a}
body.hcw-on #khBody{top:162px}body.touch.hcw-on #khBody{top:96px}#hcwP .ck.n{color:#a9b8ff}
#hcwP .br{position:relative;height:17px;margin-top:5px;background:#100c0c;border:2px solid #000;border-radius:5px;overflow:hidden}
#hcwP .br i{position:absolute;left:0;top:0;bottom:0;transition:width .25s}
#hcwP .br span{position:relative;display:block;font:600 12px system-ui,sans-serif;line-height:13px;padding-left:6px;text-shadow:0 1px 1px #000;white-space:nowrap}
#hcwP .bw i{background:linear-gradient(#5fb2ff,#2a6fd0)}#hcwP .bf i{background:linear-gradient(#ffe36a,#d9a520)}#hcwP .ba i{background:linear-gradient(#8ef07a,#3a9a30)}
#hcwP .br.low{animation:hcwBl .6s steps(2,jump-none) infinite}
@keyframes hcwBl{from{border-color:#000}to{border-color:#ff3b2b}}
#hcwP .ln{display:flex;justify-content:space-between;gap:8px;margin-top:5px;font:600 13px system-ui,sans-serif}
#hcwP .co{color:#ffd23a;font-weight:700}
#hcwP .bt{display:flex;gap:5px;margin-top:6px;flex-wrap:wrap}
#hcwP .bt button{flex:1;min-width:0;min-height:34px;padding:2px 4px;font:700 12.5px system-ui,sans-serif;background:#6b2a1c;color:#fff;border:2px solid #000;border-radius:7px;pointer-events:auto;cursor:pointer}
#hcwP .bt button[data-k="verband"]{background:#e9e4d8;color:#1b1b1b}#hcwP .bt button[data-k="apfel"]{background:#a3271e}#hcwP .bt button[data-k="sit"]{background:#3a5a8a}
#hcwP .bt button.on{outline:2px solid #ffd23a}
#hcwP .bt button em{font-style:normal;opacity:.75;font-size:10px;margin-left:3px}
#hcwP .go{margin-top:6px;font:500 12.5px system-ui,sans-serif;color:#e8d9c2;line-height:1.3}
body.touch #hcwP{top:36px;right:4px;width:min(232px,36vw);padding:3px 6px 5px;font-size:11px;border-radius:8px}
body.touch #hcwP .hd b{font-size:10px}body.touch #hcwP .ck{font-size:10.5px}
body.touch #hcwP .br{height:12px;margin-top:3px;border-width:1px}body.touch #hcwP .br span{font-size:9.5px;line-height:10px;padding-left:4px}
body.touch #hcwP .ln{font-size:10.5px;margin-top:3px}
body.touch #hcwP .bt{gap:3px;margin-top:4px}body.touch #hcwP .bt button{min-height:32px;font-size:11px;border-radius:6px}body.touch #hcwP .bt button em{display:none}
body.touch #hcwP .go{display:none}
`);
  const panelEl=G.hud('<div id="hcwP"><div class="hd"><b>HARDCORE-WELT</b><span class="ck"></span></div>'+
    '<div class="br bw"><i></i><span></span></div><div class="br bf"><i></i><span></span></div><div class="br ba"><i></i><span></span></div>'+
    '<div class="ln"><span class="co"></span><span class="pf"></span></div>'+
    '<div class="bt"><button type="button" data-k="pflaster"></button><button type="button" data-k="verband"></button><button type="button" data-k="apfel"></button><button type="button" data-k="sit"></button></div>'+
    '<div class="go"></div></div>');
  for(const ev of['pointerdown','mousedown','touchstart'])panelEl.addEventListener(ev,e=>{if(e.target.closest('button'))e.stopPropagation();});
  panelEl.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;e.stopPropagation();e.preventDefault();useItem(b.dataset.k);hudT=0;});
  const pq=s=>panelEl.querySelector(s);
  const elCk=pq('.ck'),elBars=[pq('.bw'),pq('.bf'),pq('.ba')],elCo=pq('.co'),elPf=pq('.pf'),elBt=[...panelEl.querySelectorAll('.bt button')],elGo=pq('.go');
  let panelSig='';
  function goal(){const r=R();
    try{const c=api.cave;if(c&&c.goal&&inCave(P.x,P.z)){const g=c.goal();if(g)return g;}}catch(e){}
    if(r.water<CFG.LOW)return 'Du hast Durst. Trink an einem Teich, am Fluss, am See oder am Brunnen beim Bauernhof.';
    if(r.food<CFG.LOW)return 'Du hast Hunger. Pflück Äpfel an den Bäumen oder kauf welche im Shop.';
    if(!isDay())return 'Nacht: Zombies kommen. Bleib im Haus oder kämpfe. Sitzen lädt die Ausdauer.';
    const left=CHESTS.filter(c=>!r.chests[c.id]).map(c=>c.id);
    if(left.length)return 'Such die Truhen: '+left.join(', ')+'.'+(api.chestHint?api.chestHint(left):'');
    return r.letter?'Die Höhle ist im Felsgebirge links oben. Folge der Straße durch die Stadt nach Westen. Trau dich!':'Lies den Brief aus Truhe T4.';}
  function panel(){
    const r=R(),wp=Math.round(r.water),fd=Math.round(r.food),st=Math.round(r.stam),dn=isDay(),tc=G.touch;
    const cap=CFG.QUIVER[r.quiver]||0,sit=!!(P.sit&&P.sit.hcw);
    const sig=[wp,fd,st,r.coins,r.arrows,cap,r.items.pflaster,r.items.verband,r.items.apfel,sit,r.day,dn,Math.ceil(leftS()),tc].join('|');
    if(sig===panelSig)return;panelSig=sig;
    elCk.textContent='Tag '+r.day+' · '+(dn?'Tag':'Nacht')+' noch '+mmss(leftS());elCk.className='ck'+(dn?'':' n');
    const v=[[wp,'Wasser '+wp+' %'],[fd,'Essen '+fd],[st,'Ausdauer '+st]];
    for(let i=0;i<3;i++){const b=elBars[i];b.firstChild.style.width=clamp(v[i][0],0,100)+'%';b.lastChild.textContent=v[i][1];b.classList.toggle('low',v[i][0]<CFG.LOW);}
    elCo.textContent=r.coins+' Münzen';elPf.textContent=cap?'Pfeile '+r.arrows+'/'+cap:'';
    const L=[['Pflaster '+r.items.pflaster,'1'],['Verband '+r.items.verband,'2'],['Apfel '+r.items.apfel,'3'],[sit?'Aufstehen':'Sitzen','4']];
    elBt.forEach((b,i)=>{b.innerHTML=G.esc(L[i][0])+(tc?'':'<em>'+L[i][1]+'</em>');b.classList.toggle('on',i===3&&sit);});
    elGo.textContent=goal();
  }
  /* Statuszeile: Abenteuer-Zeilen der Uhr ausblenden, Münzen zeigen die Hardcore-Münzen */
  HOOK.hud.push(st=>{
    if(!inWorld())return;
    for(let i=st.length-1;i>=0;i--)if(/^(Nacht:|Blutmond)/.test(st[i]))st.splice(i,1);
    const tc=G.$('tCoins'),cp=G.$('tCap');if(tc)tc.textContent=R().coins;if(cp)cp.textContent=' HC';
    if(P.sit&&P.sit.hcw)st.push('Du sitzt');
  });

  /* ================= Zeichnen ================= */
  const C={wood:[.6,.42,.24],wood2:[.5,.34,.19],plank:[.68,.5,.3],roof:[.42,.16,.12],roof2:[.5,.2,.15],stone:[.5,.5,.52],trunk:[.42,.28,.15],leaf:[.3,.58,.25],leaf2:[.24,.5,.2],
    dtrunk:[.28,.19,.11],dleaf:[.13,.3,.14],dleaf2:[.1,.24,.12],bush:[.24,.48,.2],bush2:[.2,.42,.18],grass:[.36,.62,.26],chest:[.55,.33,.14],chest2:[.36,.21,.09],iron:[.25,.25,.28],gold:[1,.82,.2]};
  HOOK.stat.push((m,w,world)=>{
    if(world!==idx)return;
    /* Haus */
    const H=HOUSE,wall=(x0,z0,x1,z1)=>{for(let y=0,i=0;y<3.39;y+=.85,i++)m.box(null,x0,y,z0,x1,Math.min(3.4,y+.85),z1,i%2?C.wood2:C.wood);};
    wall(H.x0,H.z0,H.x1,H.z0+.4);wall(H.x0,H.z0,H.x0+.4,H.z1);wall(H.x1-.4,H.z0,H.x1,H.z1);wall(H.x0,H.z1-.4,H.door[0]-1,H.z1);wall(H.door[0]+1,H.z1-.4,H.x1,H.z1);
    m.box(null,H.door[0]-1,2.5,H.z1-.4,H.door[0]+1,3.4,H.z1,C.wood2);
    m.box(null,H.x0+.4,0,H.z0+.4,H.x1-.4,.04,H.z1-.4,C.plank);
    m.box(null,H.x0-.6,3.4,H.z0-.6,H.x1+.6,3.75,H.z1+.6,C.roof);m.box(null,H.x0+.4,3.75,H.z0+.4,H.x1-.4,4.35,H.z1-.4,C.roof2);m.box(null,H.x0+1.8,4.35,H.z0+1.8,H.x1-1.8,4.9,H.z1-1.8,C.roof);
    m.box(null,OX+7,0,OZ+5,OX+9.6,.55,OZ+7.6,[.55,.32,.2]);m.box(null,OX+7.1,.55,OZ+5.1,OX+9.5,.7,OZ+7.5,[.85,.82,.75]);m.box(null,OX+7.1,.55,OZ+5.1,OX+7.9,.85,OZ+7.5,[.95,.95,.95]);     // Bett
    m.box(null,OX+14.2,0,OZ+6,OX+16.2,.8,OZ+7.6,C.wood2);m.box(null,OX+14,.8,OZ+5.8,OX+16.4,.9,OZ+7.8,C.wood);                                                   // Tisch
    /* Rückweg-Stein */
    m.box(null,EXIT.x-.6,0,EXIT.z-.4,EXIT.x+.6,1.5,EXIT.z+.4,[.3,.28,.32],1,T_ST);m.box(null,EXIT.x-.45,1.5,EXIT.z-.3,EXIT.x+.45,1.8,EXIT.z+.3,[.3,.28,.32],1,T_ST);
    m.box(null,EXIT.x-.22,.75,EXIT.z+.4,EXIT.x+.22,1.2,EXIT.z+.42,[.95,.92,.85]);m.box(null,EXIT.x-.16,.95,EXIT.z+.42,EXIT.x-.04,1.07,EXIT.z+.44,[.1,.1,.1]);m.box(null,EXIT.x+.04,.95,EXIT.z+.42,EXIT.x+.16,1.07,EXIT.z+.44,[.1,.1,.1]);
    /* Shop (Holzhütte, nach Osten offen, mit Theke) */
    const SP=SHOP;wall(SP.x0,SP.z0,SP.x1,SP.z0+.4);wall(SP.x0,SP.z1-.4,SP.x1,SP.z1);wall(SP.x0,SP.z0,SP.x0+.4,SP.z1);
    m.box(null,SP.x1-.9,0,SP.z0+.4,SP.x1,1.05,SP.z1-.4,C.wood2);m.box(null,SP.x1-1,1.05,SP.z0+.3,SP.x1+.1,1.17,SP.z1-.3,C.plank);
    m.box(null,SP.x0-.5,3.4,SP.z0-.5,SP.x1+.8,3.7,SP.z1+.5,[.2,.42,.22]);m.box(null,SP.x0+.3,3.7,SP.z0+.4,SP.x1,4.1,SP.z1-.4,[.24,.5,.26]);
    for(let i=0;i<4;i++)m.box(null,SP.x1-.75,1.17,SP.z0+1.3+i*1.5,SP.x1-.35,1.5,SP.z0+1.7+i*1.5,i%2?[.78,.14,.12]:[.92,.2,.15]);   // Äpfel auf der Theke
    m.box(null,SP.x1+.2,0,SP.z0-1.4,SP.x1+.35,2.2,SP.z0-1.25,C.trunk);m.box(null,SP.x1-.3,2.2,SP.z0-1.6,SP.x1+.85,2.9,SP.z0-1.1,[.85,.7,.35]);   // Schild
    /* bigmap: Bäume, Büsche und Gras zeichnet jetzt HOOK.statChunk (nur die Felder in deiner Nähe) */
    /* Schilf an den Teichen */
    const hs=(a,b)=>{const v=Math.sin(a*12.9898+b*78.233)*43758.5453;return v-Math.floor(v);};
    for(const p of[[OX+4,OZ+32,OX+12,OZ+40],[OX+4,OZ+48,OX+12,OZ+56]])for(let i=0;i<10;i++){const x=p[0]-.3+hs(i,p[1]-OZ)*(p[2]-p[0]+.6),z=i%2?p[1]-.35:p[3]+.35;m.box(null,x-.04,0,z-.04,x+.04,1.1+hs(i,9)*.5,z+.04,[.5,.62,.3]);}
    try{const c=api.cave;if(c&&c.stat)c.stat(m,w);}catch(e){err(e);}
  });
  /* bigmap: Felder der großen Welt. Bäume, Büsche, Gras, Blumen und die Berg-Gipfel auf den Fels-Kacheln, nur für das Feld x0..x1, z0..z1 */
  const BK=new Map(),bkKey=(x,z)=>Math.floor(x/32)*4096+Math.floor(z/32);
  const bk=(list,k)=>{for(const t of list){const key=bkKey(t[0],t[1]);let b=BK.get(key);if(!b)BK.set(key,b={t:[],f:[],b:[]});b[k].push(t);}};
  bk(TREES,'t');bk(FTREES,'f');bk(BUSHES,'b');
  HOOK.statChunk.push((m,w,x0,z0,x1,z1,lod)=>{
    if(!inWorld())return;try{
    m.fm=55;                                               // ohne Unterseiten (liegen auf dem Boden)
    const b=BK.get(bkKey(x0+1,z0+1));
    if(b){for(const t of b.t){const [x,z]=t;m.box(null,x-.3,0,z-.3,x+.3,2.3,z+.3,C.trunk);m.box(null,x-1.5,2,z-1.5,x+1.5,3.6,z+1.5,C.leaf);m.box(null,x-1,3.6,z-1,x+1,4.4,z+1,C.leaf2);}
      for(const t of b.f){const [x,z]=t,s=.85+hh(x,z)*.35,sn=inSnow(x,z);m.box(null,x-.32,0,z-.32,x+.32,3*s,z+.32,C.dtrunk);m.box(null,x-1.6,2.4*s,z-1.6,x+1.6,4*s,z+1.6,C.dleaf);m.box(null,x-1.15,4*s,z-1.15,x+1.15,5.4*s,z+1.15,sn?[.85,.88,.92]:C.dleaf2);m.box(null,x-.6,5.4*s,z-.6,x+.6,6.4*s,z+.6,C.dleaf);}
      for(const t of b.b){const [x,z]=t;m.box(null,x-.9,0,z-.7,x+.9,.9,z+.7,C.bush);m.box(null,x-.5,.5,z-.9,x+.6,1.15,z+.5,C.bush2);m.box(null,x+.2,0,z-.2,x+1.3,.7,z+.9,C.bush2);}}
    /* Gras und Blumen (etwa eins auf 30 Blöcke wie vorher) */
    const hs=(a,b)=>{const v=Math.sin(a*12.9898+b*78.233)*43758.5453;return v-Math.floor(v);};
    if(!lod)for(let i=0;i<34;i++){const x=x0+hs(i+x0,z0+1)*32,z=z0+hs(i+z0,x0+2)*32,t=tileOf(x,z);if((t!=='G'&&t!=='F')||onRoad(x,z)||inHouse(x,z)||inShop(x,z)||(api.shade&&api.shade(x,z))||(api.keepFree&&api.keepFree(x,z)))continue;
      const h=.35+hs(i,z0+3)*.4,c=t==='F'?[.22,.4,.2]:C.grass;m.box(null,x-.04,0,z-.04,x+.04,h,z+.04,c);m.box(null,x+.08,0,z+.02,x+.14,h*.75,z+.08,c);m.box(null,x-.14,0,z+.05,x-.08,h*.8,z+.11,c);
      if(t==='G'&&i%5===0){const fc=[[1,.85,.2],[.95,.3,.35],[.95,.95,1],[.7,.45,.95]][i%4];m.box(null,x+.25,0,z-.2,x+.31,h+.1,z-.14,[.3,.55,.22]);m.box(null,x+.18,h+.1,z-.27,x+.38,h+.22,z-.07,fc);}}
    /* Berg-Gipfel auf den Fels-Kacheln: je weiter weg vom Weg, desto höher (Vorschlag: bis etwa 26 Blöcke). Oben Schnee in den Schneebergen */
    const c0=Math.floor(x0/TL),r0=Math.floor(z0/TL);
    for(let r=r0;r<r0+8;r++)for(let c=c0;c<c0+8;c++){if(getT(c,r)!=='H'||inCave((c+.5)*TL,(r+.5)*TL))continue;const d=HD[r*MAPW+c];if(d<2&&hh(c,r)<.55)continue;
      if(r>=0&&r<=21&&c>=33&&c<=48)continue;                 // über der Höhle flach (Decke)
      const x=c*TL,z=r*TL,n=vn(x,z,22),hgt=4+Math.min(d,9)*2.4*(.55+n)+hh(c+3,r)*3,sn=z<SNOW_Z+10&&x>230||hgt>18,
        rk=[.5+.08*n,.5+.08*n,.53+.08*n],cap=sn?[1.15,1.17,1.22]:[.42,.47,.36];
      const i0=hh(c,r+7)*.6,i1=hh(c+5,r)*.6;
      m.box(null,x+i0*.3,4,z+i1*.3,x+TL-i1*.3,hgt*.7,z+TL-i0*.3,rk,1,G.T_STEIN);
      m.box(null,x+.4+i0,hgt*.7,z+.4+i1,x+TL-.4-i1,hgt,z+TL-.4-i0,sn?cap:rk,1,sn?undefined:G.T_STEIN);
      if(hgt>12)m.box(null,x+1.2+i0,hgt,z+1.2+i1,x+TL-1.2-i1,hgt+2.2,z+TL-1.2-i0,sn?cap:[.46,.46,.5],1,sn?undefined:G.T_STEIN);}
    }catch(e){err(e);}
    m.fm=undefined;
  });
  HOOK.solids.push((add,world)=>{
    if(world!==idx)return;const op={opaque:true},H=HOUSE,SP=SHOP;
    add(H.x0,H.z0,H.x1,H.z0+.4,3.4,op);add(H.x0,H.z0,H.x0+.4,H.z1,3.4,op);add(H.x1-.4,H.z0,H.x1,H.z1,3.4,op);add(H.x0,H.z1-.4,H.door[0]-1,H.z1,3.4,op);add(H.door[0]+1,H.z1-.4,H.x1,H.z1,3.4,op);
    add(OX+7,OZ+5,OX+9.6,OZ+7.6,.7);add(OX+14,OZ+5.8,OX+16.4,OZ+7.8,.9);
    add(SP.x0,SP.z0,SP.x1,SP.z0+.4,3.4,op);add(SP.x0,SP.z1-.4,SP.x1,SP.z1,3.4,op);add(SP.x0,SP.z0,SP.x0+.4,SP.z1,3.4,op);add(SP.x1-1,SP.z0+.4,SP.x1+.1,SP.z1-.4,1.17);
    add(EXIT.x-.6,EXIT.z-.4,EXIT.x+.6,EXIT.z+.4,1.8);
    for(const t of TREES)add(t[0]-.32,t[1]-.32,t[0]+.32,t[1]+.32,5);
    for(const t of FTREES)add(t[0]-.34,t[1]-.34,t[0]+.34,t[1]+.34,6);
    for(const c of allChests)add(c.x-.55,c.z-.55,c.x+.55,c.z+.55,.95);
    try{const c=api.cave;if(c&&c.solids)c.solids(add);}catch(e){err(e);}
  });
  function drawChest(dyn,c,open){const m=M.mul(M.tr(c.x,0,c.z),M.ry(c.yaw||0));
    dyn.box(m,-.5,0,-.36,.5,.62,.36,C.chest);dyn.box(m,-.52,.25,-.38,.52,.33,.38,C.iron);
    if(open){const l=M.mul(m,M.mul(M.tr(0,.62,-.36),M.rx(-1.9)));dyn.box(l,-.5,0,0,.5,.12,.72,C.chest2);dyn.box(m,-.42,.5,-.28,.42,.6,.28,[.12,.08,.05]);}
    else{dyn.box(m,-.5,.62,-.36,.5,.82,.36,C.chest2);dyn.box(m,-.08,.5,.36,.08,.72,.42,C.gold);}}
  HOOK.render.push((dyn,dynT)=>{
    if(!inWorld())return;const r=R();
    for(const c of allChests){if(Math.abs(c.x-P.x)>70||Math.abs(c.z-P.z)>70)continue;drawChest(dyn,c,!!r.chests[c.id]);
      if(!r.chests[c.id]&&!inCave(c.x,c.z)){const y=1.25+Math.sin(G.time*3+c.x)*.12;dynT.box(null,c.x-.08,y,c.z-.08,c.x+.08,y+.5,c.z+.08,[1,.85,.3],.5);}}
    /* Äpfel an den Bäumen */
    TREES.forEach((t,i)=>{if((r.trees[i]||0)>r.age)return;if(Math.abs(t[0]-P.x)>60||Math.abs(t[1]-P.z)>60)return;
      for(const o of[[.9,2.2,.7],[-.8,2.5,1.1],[.3,2.1,-1.2]])dyn.box(null,t[0]+o[0]-.14,o[1],t[1]+o[2]-.14,t[0]+o[0]+.14,o[1]+.28,t[1]+o[2]+.14,[.86,.14,.1]);});
    /* Händler */
    G.biped(dyn,SHOP.kx,0,SHOP.kz,Math.PI/2,1,{leg:[.3,.24,.18],arm:[.25,.45,.3],body:[.25,.45,.3],head:[.94,.76,.56]},0,Math.sin(G.time*1.3)*.08,-.4+Math.sin(G.time*1.8)*.15,
      (mesh,b,s,al)=>{mesh.box(b,-.16*s,1.76*s,.26*s,-.07*s,1.84*s,.275*s,[.1,.1,.1],al);mesh.box(b,.07*s,1.76*s,.26*s,.16*s,1.84*s,.275*s,[.1,.1,.1],al);mesh.box(b,-.28*s,1.98*s,-.28*s,.28*s,2.08*s,.28*s,[.45,.3,.15],al);});
    /* Pfeile im Flug */
    for(const a of arrows){const yaw=Math.atan2(a.vx,a.vz),pt=Math.atan2(a.vy,hyp(a.vx,a.vz)),m=M.mul(M.tr(a.x,a.y,a.z),M.mul(M.ry(yaw),M.rx(-pt)));
      dyn.box(m,-.02,-.02,-.4,.02,.02,.3,[.85,.78,.62]);dyn.box(m,-.035,-.035,.3,.035,.035,.42,[.4,.4,.42]);}
    /* Rückweg-Stein leuchtet */
    {const y=1.95+Math.sin(G.time*2)*.1;dynT.box(null,EXIT.x-.2,y,EXIT.z-.2,EXIT.x+.2,y+.4,EXIT.z+.2,[.8,.3,1],.5);}
    try{const c=api.cave;if(c&&c.render)c.render(dyn,dynT);}catch(e){err(e);}
  });

  /* ================= Inventar „Modi“ ================= */
  const modesHtml=()=>{const d=D(),r=d.run||newRun(),w=why(),inn=inWorld();let h=G.grp('Hardcore-Welt');
    if(!unlocked())return h+G.row(false,G.swt('#3a1a1a'),'Hardcore-Welt (gesperrt)','Rette erst die Prinzessin im Schloss. Dann bekommst du eine geheimnisvolle Aufgabe.','<span class="pr">gesperrt</span>');
    h+=G.row(inn,G.swt('#6b1a10'),'Hardcore-Welt'+(inn?' (du bist hier)':''),
      'Kein Level, kein Schwert, keine Rüstung. Du startest nur mit der Hand. Wasser, Essen und Ausdauer im Blick behalten! Zombies treffen deinen Körper, und nichts heilt von allein. Im Abenteuer geht nichts verloren.',
      inn?G.act('Verlassen','hcw:leave'):(w?'<span class="pr">'+G.esc(w)+'</span>':G.act('Hinein','hcw:go')));
    h+=G.row(false,G.swt('#ffd23a'),'Dein Hardcore-Lauf','Tag '+r.day+' · '+r.coins+' Münzen · Truhen offen: '+Object.keys(r.chests).length+' · Bester Lauf: '+Math.max(d.bestDay||0,r.day)+(d.bestDay===1?' Tag':' Tage')+' · Tode: '+(d.deaths||0),
      G.act('Brief lesen','hcw:letter'));
    return h;};
  if(G.tabExt)G.tabExt('modes',modesHtml);
  HOOK.shopAct.push((k,a)=>{if(k!=='hcw')return false;
    if(a[1]==='go')setTimeout(go,0);else if(a[1]==='leave')setTimeout(()=>{if(G.state==='shop')G.setState('play');leave();},0);
    else if(a[1]==='letter')setTimeout(()=>{if(G.state==='shop')G.setState('play');invite();},0);return true;});

  /* ================= Mehrspieler (Vorschlag: nicht übertreiben) =================
     Die Welt hat kein mpSync: Gäste folgen nicht von selbst, jeder geht über „Modi“ selbst hinein und hat seinen eigenen Hardcore-Lauf.
     Sind Gastgeber und Gast gleichzeitig hier, kommen die Zombies vom Gastgeber (mp.js), und die Uhr des Gastgebers gilt (Kanal 'hcwc'). */
  const NETC={ch:'hcwc',every:2,min:.5,get(){return inWorld()?{t:Math.round(R().t*10)/10,d:R().day}:null;},set(v){if(!v||!inWorld())return;const r=R();if(v.t>=0)r.t=+v.t%CYCLE();}};
  (G.mpStates=G.mpStates||[]).push(NETC);

  /* ================= Erfolge ================= */
  if(G.achDef){
    G.achDef('hcw_in','Ganz schön hart','Betritt die Hardcore-Welt',()=>!inWorld()&&(D().visits||0)>0,2);
    G.achDef('hcw_day3','Überlebenskünstler','Überlebe 3 Tage in der Hardcore-Welt',()=>!inWorld()&&(D().bestDay||0)>=3,3);
  }

  /* ================= Für Tests und andere Mods ================= */
  const api={CFG,TXT,MAP,idx,HOUSE,START,SHOP,EXIT,FOREST,ROAD,CHESTS:allChests,TREES,FTREES,BUSHES,LOOK,
    inWorld,data:D,run:R,go,leave,die,newRun,unlocked,why,
    spawnHC,spawnKey,defZ,pickKind,hitZ,dropCoins,addCoins,bodyHit,heal,useItem,openChest,addChest,placeP,box,closeBox,later,say,inCave,inForest,inHouse,isHc,alive,guestHere,
    get boxOpen(){return boxOpen;},get arrows(){return arrows;},get isDay(){return isDay();},get dayness(){return dayness();},
    cave:null,
    get quick(){return quick;},set quick(v){quick=!!v;},get bright(){return bright;},set bright(v){bright=!!v;},
    get test(){return test;},set test(v){test=!!v;},get farView(){return farView;},set farView(v){farView=!!v;},
    give(item,n){const r=R();n=n==null?1:n;if(item==='coins'||item==='muenzen')r.coins+=n;else if(item in r.items)r.items[item]+=n;
      else if(item==='messer'||item==='stick'||item==='bogen'){r.wp[item]=!!n;if(item==='bogen'&&r.quiver<1){r.quiver=1;r.arrows=CFG.QUIVER[1];}if(inWorld())applyHot(item);}
      else if(item==='pfeile'||item==='arrows')r.arrows=Math.max(0,r.arrows+n);else if(item==='tasche')r.quiver=clamp(n,0,CFG.QUIVER.length-1);   /* hc22: bis Lv5 */
     hudT=0;return r;},
    setTime,applyHot,moreWp:[],   // applyHot/moreWp: für mods/hcmehr2.js (Werkbank-Waffen in die Leiste)
    tp(ort){const T={haus:[START.x,START.z,START.yaw],shop:[SHOP.cx+1.2,SHOP.cz,-Math.PI/2],teich:[OX+14,OZ+36,-Math.PI/2],fluss:[OX+90,OZ+22,0],wald:[OX+96,OZ+64,Math.PI/2],
      t1:[OX+60,OZ+42.5,0],t2:[OX+89.5,OZ+76,-Math.PI/2],t3:[210.5,454.5,0],t4:[98,111.8,0],t5:[541,347.5,0],hoehle:[99.5,99.25,Math.PI/2],baum:[TREES[0][0],TREES[0][1]+2,0],stein:[EXIT.x,EXIT.z+2,0],
      /* bigmap: neue Orte */
      stadt:[528,428,0],militaer:[752,276,Math.PI/2],hof:[226,512,0],see:[748,668,Math.PI],insel:[761,730,Math.PI],schnee:[566,140,0],huette:[601,92,0],dunkelwald:[230,700,Math.PI],tanke:[606,546,0]};
      const t=T[ort];if(t){placeP(t[0],t[1],t[2]);return true;}try{const c=api.cave;if(c&&c.tp)return c.tp(ort);}catch(e){err(e);}return false;},
    setBody,
    /* bigmap: große Karte (Daten für hchoehle, hcextra, hcmehr1 bis 3, hcmp und hcorte) */
    OX,OZ,TL,MAPW,MAPH,SITES,ROADS,SNOWROAD,HD,SNOW_Z,inSnow,snowAt,groundOk,tileOf,getT,hh,vn,walkable,freeSpot,drink:()=>drink(),keepFree:null,chestHint:null,
    /* hc22: Haken für mods/hcmagie.js (Truhen- und Beute-Extras, mehr Shop-Zeilen) */
    extraAt:null,shopMore:null,buyMore:null,get bowPull(){return bowT;}};
  G.shared.hcwelt=api;
});
