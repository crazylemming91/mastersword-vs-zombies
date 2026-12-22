/* Hardcore-Welt: neue Orte auf der großen Karte (bigmap, 22.12.: teejay will 1000 × 1000, Vater: „Ja alles rein“).
   Gilt nur in der Hardcore-Welt (mods/hcwelt.js, große Karte). Nutzt das Orte-System aus mods/hcmehr3.js (addPlace: Wände, Tür, Dach,
   dunkel innen, Zombies drinnen, Beute mit Nachfüllen nach ein paar Tagen).
   1. Verlassene Stadt: Straßen, Wohnhäuser, Bäckerei, Laden, Rathaus, Garage, Werkstatt, Apotheke (betretbar, mit Beute), dazu Ruinen.
      Nachts kommen in der Stadt mehr Zombies.
   2. Militärlager: Zaun mit Tor im Westen, Wachturm, Zelte, zwei Kasernen und ein Kommando-Haus. Gute Beute (Pfeile, Verbände,
      die Schiffsschraube für das Boot). Soldaten-Zombies mit Helm (verbrennen nicht in der Sonne, mehr Leben).
   3. Bauernhof: Scheune (mit Truhe T3), Bauernhaus, Brunnen (sauberes Wasser), Karottenfeld (Karotten wachsen nach),
      eingezäunte Weide mit Kühen und Hühnern (bleiben im Zaun).
   4. Großer See mit Insel: Holzsteg vom Nordufer, Leuchtturm mit Inselschatz. Nachts dreht sich das Licht.
   5. Schneeberge: Schnee-Boden, Schneefall, kälter (mods/hcmehr3.js), Berghütte (warm, mit Vorratskiste).
   6. Wegweiser an den Kreuzungen, Namen der Orte auf der großen Karte, gefundene Truhen auf der Karte.
   Lauf-Daten: HC.run().horte (beim Tod weg). Alle Zahlen sind Vorschläge (CFG). Für Tests: G.shared.hcorte */
MVZ.mod('hcorte',function(G){
  'use strict';
  const {HOOK,P,M}=G,SH=G.shared,HC=SH.hcwelt,H3=SH.hcmehr3;
  const err=e=>console.error('Mod-Fehler',e);
  if(!HC||!H3||!H3.addPlace||!HC.SITES){console.error('Mod-Fehler','hcorte.js braucht hcwelt.js (große Karte) und hcmehr3.js');return;}
  const hyp=Math.hypot,rnd=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>v<a?a:v>b?b:v;

  /* ================= Werte (alles Vorschlag) ================= */
  const CFG={
    TOWN:{night:6,nightTouch:3,every:6,r:[16,30]},  // nachts in der Stadt bis zu 6 Zombies mehr (Handy 3), alle 6 s einer, 16 bis 30 Blöcke von dir
    MIL:{n:4,nTouch:3,every:12,hp:220,              // Soldaten-Zombies im Lager: bis zu 4 (Handy 3), alle 12 s einer, 220 Leben
      near:40},                                     // so nah am Lager musst du sein, damit sie kommen
    CARROT:{regrow:300,n:1},                        // Karottenfeld: jede Stelle gibt 1 Karotte, wächst in 300 s Spielzeit nach
    SNOW:{flakes:150,flakesTouch:60},               // Schneeflocken um dich herum (Handy weniger)
    SEEN:30                                         // so nah musst du an einer Truhe sein, dann steht sie auf der Karte
  };
  const S=HC.SITES;

  /* ================= Orte (über mods/hcmehr3.js) ================= */
  const WOODF=[.5,.34,.2],BED=[.62,.2,.18],SHELF=[.45,.32,.2],MET=[.5,.53,.56],OLIVE=[.36,.42,.26];
  const houseCol=[[.78,.72,.62],[.7,.66,.6]],houseCol2=[[.84,.62,.5],[.76,.55,.44]],houseCol3=[[.66,.72,.78],[.58,.64,.7]];
  const add=o=>H3.addPlace(Object.assign({mini:'#b0a690'},o));
  /* Stadt */
  add({id:'st_haus1',name:'Wohnhaus',x0:466,z0:262,x1:476,z1:271,door:['w',266.5],col:houseCol[0],col2:houseCol[1],roof:[.5,.2,.16],
    loot:[474.6,263.6],lootName:'Kleiderschrank',inh:{apfel:2,pflaster:1},first:{schnur:2},zn:1,
    furn:[[473.6,262.45,475.6,263.1,2,SHELF],[467,268.6,469.4,270.6,.55,BED],[470.5,266,472.5,267.4,.8,WOODF]]});
  add({id:'st_baeck',name:'Bäckerei',x0:510,z0:288,x1:521,z1:297,door:['s',515.5],col:houseCol2[0],col2:houseCol2[1],roof:[.36,.22,.16],mini:'#c89060',
    loot:[512,289.6],lootName:'Brotkorb',inh:{apfel:3},first:{apfel:2,coins:20},zn:1,
    furn:[[510.5,288.45,514,289.1,1,WOODF],[516,291,520.5,292.2,1,[.7,.66,.6]]]});
  add({id:'st_laden',name:'Laden',x0:535,z0:288,x1:547,z1:297,door:['s',541],col:houseCol3[0],col2:houseCol3[1],roof:[.2,.3,.45],mini:'#8aa0c0',
    loot:[545.5,290],lootName:'Ladenregal',inh:{pflaster:2,schnur:1},first:{flick:1},zn:1,
    furn:[[535.5,288.45,546.5,289.1,1.9,SHELF],[537,292,543,292.8,1.1,SHELF]]});
  add({id:'st_rathaus',name:'Rathaus',x0:540,z0:306,x1:556,z1:318,door:['n',548],col:[.86,.84,.78],col2:[.78,.76,.7],roof:[.3,.32,.36],mini:'#d8d4c8',
    loot:[554.4,316.4],lootName:'Tresor',inh:{coins:25,pfeile:5},first:{coins:40},zn:2,
    furn:[[542,312,550,313.4,.85,WOODF],[553.6,315.6,555.55,317.55,1.2,MET]]});
  add({id:'st_haus2',name:'Wohnhaus',x0:596,z0:262,x1:606,z1:271,door:['w',266.5],col:houseCol2[0],col2:houseCol2[1],roof:[.45,.18,.14],
    loot:[604.4,269.4],lootName:'Kommode',inh:{holz:2,apfel:1},first:{samenA:1},zn:1,
    furn:[[603.4,269.9,605.55,270.55,1,SHELF],[597,262.45,599.4,264.4,.55,BED]]});
  add({id:'st_garage',name:'Garage',x0:470,z0:308,x1:480,z1:316,door:['n',475],col:[.6,.6,.62],col2:[.52,.52,.55],roof:[.32,.33,.35],mini:'#90939a',
    loot:[478.6,314.6],lootName:'Werkzeugwand',inh:{holz:3,stein:2},first:{flick:1},zn:1,
    furn:[[471.5,310.5,474.5,315,1.2,[.55,.15,.12]],[477.8,309,479.55,312,1.8,SHELF]]});
  add({id:'st_haus3',name:'Wohnhaus',x0:500,z0:340,x1:510,z1:350,door:['e',345],col:houseCol3[0],col2:houseCol3[1],roof:[.5,.22,.16],
    loot:[501.4,341.4],lootName:'Küchenschrank',inh:{pflaster:1,samenK:1},first:{apfel:2},zn:1,
    furn:[[500.45,340.45,503,341.1,1,SHELF],[500.6,346.4,503,348.8,.55,BED]]});
  add({id:'st_werk',name:'Werkstatt',x0:470,z0:368,x1:482,z1:378,door:['n',476],col:[.62,.5,.38],col2:[.55,.43,.32],roof:[.3,.25,.2],mini:'#a08060',
    loot:[480.4,376.4],lootName:'Werkbank',inh:{schnur:2,stein:2},first:{flick:1},zn:1,
    furn:[[478,376.8,481.55,377.55,1,WOODF],[470.45,372,471.2,377.5,1.8,SHELF]]});
  add({id:'st_haus4',name:'Wohnhaus',x0:500,z0:385,x1:510,z1:394,door:['s',505],col:houseCol[0],col2:houseCol[1],roof:[.38,.2,.16],
    loot:[508.6,386.4],lootName:'Schrank',inh:{apfel:2},first:{verband:1},zn:1,
    furn:[[507.4,385.45,509.55,386.1,2,SHELF],[500.6,386,503,388.4,.55,BED]]});
  add({id:'st_apo',name:'Apotheke',x0:596,z0:370,x1:606,z1:380,door:['w',375],col:[.9,.92,.88],col2:[.82,.85,.8],roof:[.2,.5,.3],mini:'#70c080',
    loot:[604.6,371.4],lootName:'Arzneischrank',inh:{pflaster:2,kraut:2},first:{verband:1},zn:1,
    furn:[[600,370.45,605.55,371.1,1.9,[.9,.9,.92]],[600,376,602.5,377,1,WOODF]],
    draw(m,p){const R2=[.2,.62,.3];m.box(null,p.x0-.06,2.1,p.cz-.55,p.x0,2.4,p.cz+.55,R2);m.box(null,p.x0-.06,1.7,p.cz-.15,p.x0,2.8,p.cz+.15,R2);}});
  add({id:'st_platz',name:'Haus am Platz',x0:534,z0:342,x1:544,z1:352,door:['s',539],col:houseCol2[0],col2:houseCol2[1],roof:[.5,.2,.16],loot:null,zn:1,
    furn:[[534.5,349,536.6,351.5,.55,BED]]});   // drinnen steht Truhe T5
  /* Militärlager */
  const MIL=S.militaer;
  add({id:'mil_kas1',name:'Kaserne',x0:800,z0:234,x1:818,z1:246,door:['s',809],col:[.42,.47,.32],col2:[.36,.41,.27],roof:[.28,.32,.22],mini:'#6a7a4a',
    loot:[816.4,235.4],lootName:'Spind',inh:{verband:1,pflaster:2},first:{verband:1,jacke:1},zn:2,zk:()=>'stark',
    furn:[[801,235,803.4,237.2,.55,OLIVE],[804.6,235,807,237.2,.55,OLIVE],[811,235,813.4,237.2,.55,OLIVE],[815.6,234.45,817.55,235.1,2,MET]]});
  add({id:'mil_kas2',name:'Kaserne',x0:840,z0:234,x1:858,z1:246,door:['s',849],col:[.42,.47,.32],col2:[.36,.41,.27],roof:[.28,.32,.22],mini:'#6a7a4a',
    loot:[856.4,236],lootName:'Waffenkiste',inh:{pfeile:15},first:{pfeile:10,coins:30},zn:2,zk:()=>'stark',
    furn:[[841,235,843.4,237.2,.55,OLIVE],[844.6,235,847,237.2,.55,OLIVE],[851,235,853.4,237.2,.55,OLIVE],[855.4,235,857.55,236.6,.8,[.3,.36,.22]]]});
  add({id:'mil_kom',name:'Kommando-Haus',x0:860,z0:290,x1:876,z1:304,door:['w',297],col:[.5,.52,.46],col2:[.44,.46,.4],roof:[.26,.28,.24],mini:'#7a806a',
    loot:[874.4,302.4],lootName:'Kommando-Schrank',inh:{verband:1,pfeile:8},first:{schraube:1,pflaster:2},zn:2,zk:()=>'stark',
    furn:[[866,295,871,298.4,.85,WOODF],[874.4,290.45,875.55,294,1.9,MET]],
    draw(m,p){/* Karte an der Wand und Funkmast */m.box(null,p.x0+3,1.2,p.z0+.42,p.x0+6,2.4,p.z0+.46,[.85,.82,.65]);
      m.box(null,p.x1-1.2,3.4,p.z0+1,p.x1-1,8.5,p.z0+1.2,MET);m.box(null,p.x1-1.6,8.5,p.z0+.6,p.x1-.6,8.7,p.z0+1.6,[.8,.1,.1]);}});
  /* Bauernhof */
  add({id:'hof_scheune',name:'Scheune',x0:196,z0:446,x1:214,z1:460,door:['s',205],col:[.62,.18,.14],col2:[.52,.14,.11],roof:[.3,.22,.18],mini:'#a83020',loot:null,zn:1,
    furn:[[196.5,446.5,200.5,449.5,1.2,[.85,.75,.4]],[196.5,450,199,452.5,1.2,[.85,.75,.4]]],   // Heuballen, Truhe T3 steht drinnen
    draw(m,p){for(const z of[p.z1])for(const s of[-1,1]){const x=p.door[1]+s*1.1;m.box(null,x-.12,0,z-.05,x+.12,2.5,z+.05,[.95,.95,.92]);}
      m.box(null,p.door[1]-1.2,2.4,p.z1-.05,p.door[1]+1.2,2.55,p.z1+.05,[.95,.95,.92]);}});
  add({id:'hof_haus',name:'Bauernhaus',x0:222,z0:448,x1:234,z1:458,door:['s',228],col:[.9,.86,.74],col2:[.82,.78,.66],roof:[.5,.22,.16],mini:'#e0d4b0',
    loot:[232.6,449.4],lootName:'Vorratsschrank',inh:{apfel:3,karotte:1},first:{samenK:2,samenA:1},zn:1,
    furn:[[231.4,448.45,233.55,449.1,1.9,SHELF],[223,449,225.4,451.4,.55,BED],[226.5,453,229.5,454.4,.8,WOODF]]});
  /* Insel: Leuchtturm */
  const IS=S.insel;
  add({id:'leucht',name:'Leuchtturm',x0:IS.cx-4.5,z0:IS.cz-4.5,x1:IS.cx+4.5,z1:IS.cz+4.5,door:['n',IS.cx],col:[.95,.95,.93],col2:[.8,.15,.12],roof:[.25,.25,.28],mini:'#ffffff',
    loot:[IS.cx+3,IS.cz+3],lootName:'Inselschatz',inh:{pfeile:10,verband:1,coins:30},first:{flick:1,jacke:1},zn:0,
    furn:[[IS.cx-3.9,IS.cz+1.6,IS.cx-1.6,IS.cz+3.9,1.6,[.6,.45,.3]]],
    draw(m,p){const cx=p.cx,cz=p.cz;for(let i=0;i<6;i++){const y=3.7+i*1.4,r=2.6-i*.18;m.box(null,cx-r,y,cz-r,cx+r,y+1.4,cz+r,i%2?[.8,.15,.12]:[.95,.95,.93]);}
      const y=3.7+6*1.4;m.box(null,cx-2,y,cz-2,cx+2,y+.2,cz+2,[.2,.2,.22]);for(const [a,b] of[[-1.7,-1.7],[1.5,-1.7],[-1.7,1.5],[1.5,1.5]])m.box(null,cx+a,y+.2,cz+b,cx+a+.2,y+1.6,cz+b+.2,[.2,.2,.22]);
      m.box(null,cx-.7,y+.2,cz-.7,cx+.7,y+1.4,cz+.7,[1,.9,.5]);m.box(null,cx-2.1,y+1.6,cz-2.1,cx+2.1,y+1.9,cz+2.1,[.8,.15,.12]);m.box(null,cx-1,y+1.9,cz-1,cx+1,y+2.5,cz+1,[.8,.15,.12]);}});
  /* Schneeberge: Berghütte (warm) */
  const HU=S.huette;
  add({id:'huette',name:'Berghütte',x0:HU.x0,z0:HU.z0,x1:HU.x1,z1:HU.z1,door:['s',(HU.x0+HU.x1)/2],col:[.5,.34,.2],col2:[.42,.28,.16],roof:[.9,.92,.96],mini:'#8a6038',
    loot:[HU.x1-1.4,HU.z0+1.4],lootName:'Vorratskiste',inh:{holz:4,apfel:2},first:{flick:1,verband:1,muetze:1},zn:0,warm:true,
    furn:[[HU.x0+.5,HU.z0+.5,HU.x0+2.9,HU.z0+2.9,.55,BED],[HU.x0+.45,HU.z1-2.4,HU.x0+1.6,HU.z1-.45,1.2,[.3,.28,.27]]],
    draw(m,p){m.box(null,p.x0+.6,3.4,p.z1-1.6,p.x0+1.4,5.4,p.z1-.8,[.4,.38,.36]);m.box(null,p.x0+.6,.8,p.z1-1.8,p.x0+1.5,1,p.z1-1,[1,.5,.15]);}});
  const PLACE_IDS=['st_haus1','st_baeck','st_laden','st_rathaus','st_haus2','st_garage','st_haus3','st_werk','st_haus4','st_apo','st_platz','mil_kas1','mil_kas2','mil_kom','hof_scheune','hof_haus','leucht','huette'];

  /* ================= Deko: Ruinen, Zaun, Wachturm, Zelte, Weide, Brunnen, Wegweiser ================= */
  const RUINS=[[430,310,442,320],[430,370,442,382],[560,380,572,392],[612,262,624,272]];
  /* Militärlager-Zaun: Rechteck mit Tor im Westen (z 268 bis 284) */
  const FX0=MIL.x0+1,FX1=MIL.x1-1,FZ0=MIL.z0+1,FZ1=MIL.z1-1,GATE=[268,284];
  const FENCE=[[FX0,FZ0,FX1,FZ0+.15],[FX0,FZ1-.15,FX1,FZ1],[FX1-.15,FZ0,FX1,FZ1],[FX0,FZ0,FX0+.15,GATE[0]],[FX0,GATE[1],FX0+.15,FZ1]];
  const TOWER={x0:776,z0:236,x1:782,z1:242};
  const TENTS=[[790,300,0],[806,300,0],[822,300,0],[800,316,0],[820,316,0]];
  const CRATES=[[790,262],[792,264.5],[836,262],[884,252],[886,254.5],[850,318]];
  /* Weide am Hof */
  const PEN={x0:250,z0:470,x1:282,z1:494};
  const WELL={x:218,z:468};
  const CARROTS=[];for(const x of[136,146,156])for(const z of[456,468,480,492])CARROTS.push([x,z]);
  /* Wegweiser: [x, z, Schild-Text] */
  const SIGNS=[
    [517,560,'Norden: Verlassene Stadt. Westen: Bauernhof. Osten: Tankstelle und Großer See.'],
    [302,558,'Nordwesten: Bauernhof. Osten: dein Zuhause.'],
    [416,322,'Westen: Felsgebirge mit der Höhle. Osten: Verlassene Stadt.'],
    [536,244,'Norden: Schneeberge und Berghütte. Süden: Stadt und dein Zuhause.'],
    [646,294,'Osten: Militärlager. Westen: Verlassene Stadt.'],
    [654,553,'Südosten: Großer See mit Insel und Leuchtturm. Westen: dein Zuhause.'],
    [108,140,'Hier geht es in die Höhle. Pass gut auf dich auf!'],
    [756,656,'Über den Steg kommst du zur Insel mit dem Leuchtturm.'],
    [216,474,'Brunnen: hier gibt es sauberes Wasser.']];
  const inR=(x,z,a,m)=>x>a[0]-(m||0)&&x<a[2]+(m||0)&&z>a[1]-(m||0)&&z<a[3]+(m||0);
  const inRect=(x,z,r,m)=>x>r.x0-(m||0)&&x<r.x1+(m||0)&&z>r.z0-(m||0)&&z<r.z1+(m||0);
  /* Gras und Blumen nicht in Häusern, Zelten und auf der Weide (hcwelt.js fragt HC.keepFree) */
  HC.keepFree=(x,z)=>{for(const r of RUINS)if(inR(x,z,r,.5))return true;for(const t of TENTS)if(x>t[0]-3.2&&x<t[0]+3.2&&z>t[1]-2.2&&z<t[1]+2.2)return true;
    if(inRect(x,z,TOWER,.3))return true;try{if(H3.placeAt(x,z))return true;}catch(e){}return false;};

  const WOOD=[.55,.38,.2],WOOD2=[.42,.28,.15],STONE=[.55,.55,.56],STONE2=[.45,.45,.47],GREEN=[.32,.4,.24],GREEN2=[.27,.34,.2];
  function drawStatic(m){
    /* Ruinen: halbe Mauern, Schutt */
    RUINS.forEach((r,i)=>{const [x0,z0,x1,z1]=r,h1=1.2+(i%2)*.9,h2=2.4-(i%2)*.8;
      m.box(null,x0,0,z0,x1-4,h2,z0+.4,STONE);m.box(null,x0,0,z0,x0+.4,h1+1,z1-3,STONE2);m.box(null,x1-.4,0,z0+2,x1,h1,z1,STONE);m.box(null,x0+3,0,z1-.4,x1,h1*.6,z1,STONE2);
      for(let k=0;k<6;k++){const a=x0+2+((k*37+i*11)%((x1-x0-4)*10))/10,b=z0+2+((k*53+i*7)%((z1-z0-4)*10))/10;m.box(null,a,0,b,a+.6+(k%3)*.3,.25+(k%2)*.2,b+.5,k%2?STONE:STONE2);}
      m.box(null,x0+.4,0,z0+.4,x1-.4,.03,z1-.4,[.42,.4,.38]);});
    /* Straßenlaternen und Autowracks in der Stadt */
    for(const [x,z] of[[524,270],[532,330],[524,390],[466,300],[594,350],[560,250]]){m.box(null,x-.08,0,z-.08,x+.08,4,z+.08,[.25,.25,.27]);m.box(null,x-.3,4,z-.3,x+.3,4.15,z+.3,[.25,.25,.27]);}
    for(const [x,z,c] of[[500,301,[.6,.15,.12]],[560,357,[.2,.35,.6]],[468,330,[.5,.5,.52]],[612,405,[.75,.65,.2]]]){
      m.box(null,x-2,.35,z-.9,x+2,1.1,z+.9,c);m.box(null,x-1,1.1,z-.8,x+1.1,1.7,z+.8,c.map(v=>v*.8));m.box(null,x-1,1.15,z-.82,x+1.1,1.6,z-.8,[.2,.25,.3]);
      for(const a of[-1.3,1.3])for(const b of[-.95,.95])m.box(null,x+a-.35,0,z+b-.12,x+a+.35,.6,z+b+.12,[.12,.12,.12]);}
    /* Militärlager: Zaun (Pfosten und Draht) */
    for(const f of FENCE){const lx=f[2]-f[0]>f[3]-f[1],L=lx?f[2]-f[0]:f[3]-f[1];
      for(let t=0;t<=L+.01;t+=3){const x=lx?f[0]+t:f[0],z=lx?f[1]:f[1]+t;m.box(null,x-.08,0,z-.08,x+.08,2.4,z+.08,[.35,.36,.38]);}
      for(const y of[.6,1.3,2])m.box(null,f[0],y,f[1],lx?f[2]:f[0]+.06,y+.04,lx?f[1]+.06:f[3],[.55,.56,.6]);}
    /* Tor (offen) */
    for(const z of GATE){m.box(null,FX0-.2,0,z-.2,FX0+.2,3,z+.2,[.4,.42,.3]);}m.box(null,FX0-.2,3,GATE[0]-.2,FX0+.2,3.4,GATE[1]+.2,[.4,.42,.3]);
    for(let z=GATE[0]+1;z<GATE[1];z+=2)m.box(null,FX0-.25,3.02,z,FX0+.25,3.38,z+1,z%4<2?[.9,.75,.1]:[.12,.12,.12]);
    /* Wachturm */
    const T=TOWER;for(const [x,z] of[[T.x0,T.z0],[T.x1-.3,T.z0],[T.x0,T.z1-.3],[T.x1-.3,T.z1-.3]])m.box(null,x,0,z,x+.3,5,z+.3,WOOD2);
    m.box(null,T.x0-.3,5,T.z0-.3,T.x1+.3,5.25,T.z1+.3,WOOD);for(const s of[[T.x0-.3,T.z0-.3,T.x1+.3,T.z0-.15],[T.x0-.3,T.z1+.15,T.x1+.3,T.z1+.3],[T.x0-.3,T.z0-.3,T.x0-.15,T.z1+.3],[T.x1+.15,T.z0-.3,T.x1+.3,T.z1+.3]])m.box(null,s[0],5.25,s[1],s[2],6.3,s[3],WOOD2);
    for(const [x,z] of[[T.x0-.3,T.z0-.3],[T.x1+.1,T.z0-.3],[T.x0-.3,T.z1+.1],[T.x1+.1,T.z1+.1]])m.box(null,x,6.3,z,x+.2,7.6,z+.2,WOOD2);
    m.box(null,T.x0-.8,7.6,T.z0-.8,T.x1+.8,7.85,T.z1+.8,[.3,.36,.22]);
    for(let y=.4;y<5;y+=.55)m.box(null,T.x1-.05,y,T.z0+2.4,T.x1+.15,y+.08,T.z0+3.6,WOOD);
    /* Zelte */
    for(const [x,z] of TENTS){for(let i=0;i<5;i++){const w=2.8-i*.55;m.box(null,x-w,i*.45,z-2,x+w,i*.45+.45,z+2,i%2?GREEN2:GREEN);}m.box(null,x-.5,0,z+2,x+.5,1.3,z+2.05,[.12,.14,.1]);}
    /* Kisten draußen (nur Deko) */
    for(const [x,z] of CRATES){m.box(null,x-.6,0,z-.6,x+.6,1.1,z+.6,[.36,.42,.26]);m.box(null,x-.62,.45,z-.62,x+.62,.6,z+.62,[.26,.3,.18]);}
    /* Sandsäcke am Tor */
    for(const dz of[-6,8])for(let i=0;i<4;i++)m.box(null,FX0+1+i*.8,0,GATE[0]+dz,FX0+1.75+i*.8,.5+(i%2)*.15,GATE[0]+dz+1.2,[.7,.62,.45]);
    /* Weide: Zaun aus Holz */
    const Pn=PEN;for(let x=Pn.x0;x<=Pn.x1+.01;x+=2)for(const z of[Pn.z0,Pn.z1])m.box(null,x-.1,0,z-.1,x+.1,1.2,z+.1,WOOD2);
    for(let z=Pn.z0+2;z<Pn.z1;z+=2)for(const x of[Pn.x0,Pn.x1])m.box(null,x-.1,0,z-.1,x+.1,1.2,z+.1,WOOD2);
    for(const y of[.45,.95]){for(const z of[Pn.z0,Pn.z1])m.box(null,Pn.x0,y,z-.04,Pn.x1,y+.1,z+.04,WOOD);for(const x of[Pn.x0,Pn.x1])m.box(null,x-.04,y,Pn.z0,x+.04,y+.1,Pn.z1,WOOD);}
    m.box(null,Pn.x1-5,0,Pn.z0+2,Pn.x1-2,.6,Pn.z0+3,[.5,.5,.55]);m.box(null,Pn.x1-4.9,.5,Pn.z0+2.1,Pn.x1-2.1,.55,Pn.z0+2.9,[.3,.5,.8]);   // Wassertrog
    m.box(null,Pn.x0+3,0,Pn.z1-6,Pn.x0+6,1.4,Pn.z1-3,[.85,.75,.4]);   // Heuhaufen
    /* Hühnerstall */
    m.box(null,Pn.x0+2,0,Pn.z0+2,Pn.x0+5,1.6,Pn.z0+4.5,[.65,.42,.25]);m.box(null,Pn.x0+1.8,1.6,Pn.z0+1.8,Pn.x0+5.2,1.85,Pn.z0+4.7,[.5,.2,.16]);m.box(null,Pn.x0+3.2,0,Pn.z0+4.5,Pn.x0+3.8,.6,Pn.z0+4.55,[.15,.1,.08]);
    /* Brunnen */
    const W=WELL;m.box(null,W.x-1.1,0,W.z-1.1,W.x+1.1,.9,W.z+1.1,STONE);m.box(null,W.x-.8,.85,W.z-.8,W.x+.8,.9,W.z+.8,[.15,.3,.5]);
    for(const s of[-1,1])m.box(null,W.x+s*.95-.1,.9,W.z-.1,W.x+s*.95+.1,2.4,W.z+.1,WOOD2);m.box(null,W.x-1.2,2.4,W.z-.7,W.x+1.2,2.6,W.z+.7,[.5,.2,.16]);
    m.box(null,W.x-.9,1.8,W.z-.04,W.x+.9,1.88,W.z+.04,WOOD);m.box(null,W.x-.2,1.1,W.z-.2,W.x+.2,1.5,W.z+.2,[.45,.3,.18]);
    /* Karottenfeld: Reihen */
    for(const [x,z] of CARROTS)m.box(null,x-1.4,0,z-.6,x+1.4,.12,z+.6,[.36,.22,.12]);
    /* Wegweiser */
    for(const s of SIGNS){const [x,z]=s;m.box(null,x-.09,0,z-.09,x+.09,2.3,z+.09,WOOD2);m.box(null,x-1,1.6,z-.06,x+.9,2,z+.06,WOOD);m.box(null,x-.8,1.15,z-.06,x+1,1.5,z+.06,WOOD);
      m.box(null,x-.85,1.72,z+.06,x+.6,1.86,z+.08,[.95,.92,.8]);m.box(null,x-.6,1.26,z+.06,x+.8,1.4,z+.08,[.95,.92,.8]);}
    /* Bootsanleger am Nordufer und an der Insel */
    const IX=761;for(const z of[650,724])m.box(null,IX-3,-.1,z-1,IX+3,.12,z+1,WOOD2);
  }
  HOOK.stat.push((m,w,world)=>{if(world!==HC.idx)return;try{drawStatic(m);}catch(e){err(e);}});
  HOOK.solids.push((add2,world)=>{if(world!==HC.idx)return;try{
    for(const r of RUINS){const [x0,z0,x1,z1]=r;add2(x0,z0,x1-4,z0+.4,2.4);add2(x0,z0,x0+.4,z1-3,2.1);add2(x1-.4,z0+2,x1,z1,1.2);add2(x0+3,z1-.4,x1,z1,1);}
    for(const [x,z] of[[500,301],[560,357],[468,330],[612,405]])add2(x-2,z-.9,x+2,z+.9,1.7);
    for(const f of FENCE)add2(f[0]-.05,f[1]-.05,f[2]+.05,f[3]+.05,2.4);
    for(const z of GATE)add2(FX0-.2,z-.2,FX0+.2,z+.2,3);
    const T=TOWER;add2(T.x0,T.z0,T.x1,T.z1,5);
    for(const [x,z] of TENTS)add2(x-2.8,z-2,x+2.8,z+2,2.2);
    for(const [x,z] of CRATES)add2(x-.6,z-.6,x+.6,z+.6,1.1);
    const Pn=PEN;add2(Pn.x0-.1,Pn.z0-.1,Pn.x1+.1,Pn.z0+.1,1.2);add2(Pn.x0-.1,Pn.z1-.1,Pn.x1+.1,Pn.z1+.1,1.2);add2(Pn.x0-.1,Pn.z0,Pn.x0+.1,Pn.z1,1.2);add2(Pn.x1-.1,Pn.z0,Pn.x1+.1,Pn.z1,1.2);
    add2(WELL.x-1.1,WELL.z-1.1,WELL.x+1.1,WELL.z+1.1,.9);
    for(const s of SIGNS)add2(s[0]-.12,s[1]-.12,s[0]+.12,s[1]+.12,2.3);
  }catch(e){err(e);}});

  /* ================= Lauf-Daten ================= */
  function R(){const r=HC.run();let h=r.horte;if(!h||typeof h!=='object')h=r.horte={};if(!h.car||typeof h.car!=='object')h.car={};if(!h.seen||typeof h.seen!=='object')h.seen={};return h;}
  const inW=()=>{try{return HC.inWorld()&&G.BIG;}catch(e){return false;}};
  const say=t=>{try{G.toast(t);}catch(e){}};
  const beep=(...a)=>{try{G.beep(...a);}catch(e){}};
  const ft=(x,y,z,t,c)=>{try{G.floatText(x,y,z,t,c||'gain');}catch(e){}};
  const guest=()=>{try{return HC.guestHere();}catch(e){return false;}};

  /* ================= Karotten, Brunnen, Schilder, Tiere ================= */
  const carReady=i=>!((R().car[i]||0)>HC.run().age);
  function pullCarrot(i){if(!inW())return '';if(!carReady(i)){const t='Die Karotte wächst noch nach.';say(t);return t;}
    R().car[i]=HC.run().age+CFG.CARROT.regrow;const got=H3.give({karotte:CFG.CARROT.n});const [x,z]=CARROTS[i];ft(x,1.2,z,'+'+CFG.CARROT.n+' Karotte');beep(620,.08,'triangle',.04);
    const t='Du ziehst '+(got[0]||'eine Karotte')+' aus der Erde. Essen kannst du sie im Rucksack.';say(t);G.save();return t;}
  function drinkWell(){if(!inW())return;HC.cleanWater=true;try{HC.drink();}finally{HC.cleanWater=false;}}
  const COWS=[{x:258,z:478},{x:266,z:486},{x:274,z:476}].map(o=>Object.assign(o,{yaw:0,tx:o.x,tz:o.z,t:0,walk:0,moo:0}));
  const HENS=[0,1,2,3,4].map(i=>({x:254+i*2,z:474+(i%2)*1.5,yaw:i,tx:0,tz:0,t:0,walk:0,peck:0,hen:true}));
  function petCow(c){c.moo=1.2;beep(140,.5,'sawtooth',.03,-30);ft(c.x,2,c.z,'Muuh!');return 'Die Kuh schaut dich an und kaut weiter.';}
  const IT={cows:[],car:[]};
  HOOK.interact.push(w=>{if(w!==HC.idx||!G.BIG)return null;const out=[];
    IT.car=CARROTS.map((c,i)=>{const it={id:'hco-karotte',x:c[0],z:c[1],r:1.8,txt:'Rechtsklick: Karotte ziehen',tt:'Antippen: Karotte ziehen',use(){pullCarrot(i);}};out.push(it);return it;});
    out.push({id:'hco-brunnen',x:WELL.x,z:WELL.z,r:2.4,txt:'Rechtsklick: Am Brunnen trinken (sauber)',tt:'Antippen: Trinken (sauber)',use(){drinkWell();}});
    for(const s of SIGNS)out.push({id:'hco-schild',x:s[0],z:s[1],r:2.2,txt:'Rechtsklick: Wegweiser lesen',tt:'Antippen: Wegweiser lesen',use(){say(s[2]);}});
    IT.cows=COWS.map(c=>{const it={id:'hco-kuh',x:c.x,z:c.z,r:2.6,txt:'Rechtsklick: Kuh streicheln',tt:'Antippen: Kuh streicheln',use(){say(petCow(c));}};out.push(it);return it;});
    return out;});
  function animals(dt){const Pn=PEN;
    for(const a of COWS.concat(HENS)){a.t-=dt;const m=a.hen?.6:1.8;
      if(a.t<=0){a.t=a.hen?rnd(1,3):rnd(3,8);a.tx=rnd(Pn.x0+m+1,Pn.x1-m-1);a.tz=rnd(Pn.z0+m+1,Pn.z1-m-1);if(a.hen&&Math.random()<.4){a.tx=a.x;a.tz=a.z;a.peck=1.5;}}
      const dx=a.tx-a.x,dz=a.tz-a.z,d=hyp(dx,dz),v=(a.hen?1.6:.7)*dt;
      if(d>.1){a.x+=dx/d*Math.min(d,v);a.z+=dz/d*Math.min(d,v);a.yaw=Math.atan2(dx,dz);a.walk+=v*3;}
      a.x=clamp(a.x,Pn.x0+m,Pn.x1-m);a.z=clamp(a.z,Pn.z0+m,Pn.z1-m);if(a.peck>0)a.peck-=dt;if(a.moo>0)a.moo-=dt;}
    COWS.forEach((c,i)=>{const it=IT.cows[i];if(it){it.x=c.x;it.z=c.z;}});}
  function drawCow(d,c){const m=M.mul(M.tr(c.x,0,c.z),M.ry(c.yaw)),W=[.95,.94,.9],B=[.15,.13,.12],sw=Math.sin(c.walk)*.15;
    d.box(m,-.55,.75,-1.1,.55,1.55,1,W);d.box(m,-.56,.9,-.4,.56,1.4,.3,B);d.box(m,-.35,1.1,1,.35,1.7,1.6,W);d.box(m,-.3,1.1,1.6,.3,1.35,1.75,[.95,.7,.7]);
    d.box(m,-.42,1.6,1.15,-.3,1.75,1.3,B);d.box(m,.3,1.6,1.15,.42,1.75,1.3,B);
    for(const [x,z,s] of[[-.4,-.85,1],[.25,-.85,-1],[-.4,.7,-1],[.25,.7,1]])d.box(m,x,0,z+sw*s,x+.18,.78,z+.18+sw*s,W);
    d.box(m,-.05,.9,-1.25,.05,1.5,-1.1,B);}
  function drawHen(d,h){const m=M.mul(M.tr(h.x,0,h.z),M.ry(h.yaw)),p=h.peck>0?Math.abs(Math.sin(G.time*14))*.15:0;
    d.box(m,-.17,.2,-.22,.17,.5,.22,[.96,.94,.88]);d.box(m,-.1,.45-p,.15-p*.5,.1,.68-p,.35,[.96,.94,.88]);d.box(m,-.03,.52-p,.35,.03,.58-p,.43,[.95,.6,.1]);
    d.box(m,-.03,.66-p,.18,.03,.74-p,.3,[.85,.1,.1]);for(const x of[-.08,.06])d.box(m,x,0,-.02,x+.03,.2,.02,[.95,.6,.1]);}

  /* ================= Zombies: Stadt nachts, Soldaten im Lager ================= */
  if(HC.defZ)HC.defZ('HCM','wache',{name:'Soldaten-Zombie',hp:CFG.MIL.hp,size:1.06});
  const ST=S.stadt;
  let zT=0,mT=0;
  function inTown(x,z,m){return x>ST.x0-(m||0)&&x<ST.x1+(m||0)&&z>ST.z0-(m||0)&&z<ST.z1+(m||0);}
  function inMil(x,z,m){return x>MIL.x0-(m||0)&&x<MIL.x1+(m||0)&&z>MIL.z0-(m||0)&&z<MIL.z1+(m||0);}
  function freeAt(x,z){const t=G.tileAt(x,z);if(!HC.groundOk(t)||t==='K')return false;if(HC.inCave(x,z)||HC.inHouse(x,z))return false;try{if(H3.placeAt(x,z))return false;}catch(e){}
    const p={x,y:0,z};G.collide(p,.45,true);return hyp(p.x-x,p.z-z)<.05;}
  function zombieTick(dt){
    if(guest()||HC.inCave(P.x,P.z))return;
    let nT=0,nM=0;for(const z of G.zombies){if(!HC.alive(z))continue;if(z.hcoTown)nT++;if(z.hcoMil)nM++;}
    /* Stadt nachts */
    zT-=dt;if(zT<=0){zT=CFG.TOWN.every;
      if(!HC.isDay&&inTown(P.x,P.z,10)&&nT<(G.touch?CFG.TOWN.nightTouch:CFG.TOWN.night))
        for(let t=0;t<12;t++){const a=Math.random()*6.283,d=rnd(CFG.TOWN.r[0],CFG.TOWN.r[1]),x=P.x+Math.cos(a)*d,z=P.z+Math.sin(a)*d;
          if(!inTown(x,z)||!freeAt(x,z))continue;const zo=HC.spawnHC(HC.pickKind(),x,z,{aggro:true,hcoTown:true});if(zo)zo._al=true;break;}}
    /* Soldaten im Lager (auch am Tag, mit Helm) */
    mT-=dt;if(mT<=0){mT=CFG.MIL.every;
      if(inMil(P.x,P.z,CFG.MIL.near)&&nM<(G.touch?CFG.MIL.nTouch:CFG.MIL.n))
        for(let t=0;t<14;t++){const x=rnd(MIL.x0+4,MIL.x1-4),z=rnd(MIL.z0+4,MIL.z1-4);if(hyp(x-P.x,z-P.z)<12||!freeAt(x,z))continue;
          const zo=HC.spawnKey('HCM',x,z,{aggro:false,hcoMil:true,hcNoSun:true});if(zo){zo.home={x:MIL.cx,z:MIL.cz,count:1,free:true};}break;}}
  }

  /* ================= Pro Bild ================= */
  let tick=0,seenT=0;
  HOOK.update.push(dt=>{
    if(!inW()||G.state!=='play')return;
    try{if(Math.abs(P.x-(PEN.x0+PEN.x1)/2)<90&&Math.abs(P.z-(PEN.z0+PEN.z1)/2)<90)animals(dt);}catch(e){err(e);}
    tick-=dt;if(tick<=0){tick=.5;try{zombieTick(.5);}catch(e){err(e);}}
    seenT-=dt;if(seenT<=0){seenT=1;try{const h=R();for(const c of HC.CHESTS)if(!h.seen[c.id]&&hyp(c.x-P.x,c.z-P.z)<CFG.SEEN)h.seen[c.id]=1;
      for(const id of PLACE_IDS){const p=H3.PL[id];if(p&&!h.seen[id]&&hyp(p.cx-P.x,p.cz-P.z)<CFG.SEEN)h.seen[id]=1;}}catch(e){err(e);}}
  });

  /* ================= Zeichnen (bewegt) ================= */
  const FL=[];for(let i=0;i<CFG.SNOW.flakes;i++)FL.push([Math.random(),Math.random(),Math.random(),.6+Math.random()*.6]);
  HOOK.render.push((d,dT)=>{
    if(!inW())return;try{const near=(a,b,r)=>Math.abs(a-P.x)<r&&Math.abs(b-P.z)<r,t=G.time,r=HC.run();
      /* Tiere */
      if(near((PEN.x0+PEN.x1)/2,(PEN.z0+PEN.z1)/2,70)){for(const c of COWS)drawCow(d,c);for(const h of HENS)drawHen(d,h);}
      /* Karotten */
      if(near(146,474,60))CARROTS.forEach((c,i)=>{const [x,z]=c;if(carReady(i)){for(const o of[-.8,0,.8]){const sw=Math.sin(t*2+x+o)*.04;d.box(null,x+o-.05+sw,.12,z-.05,x+o+.05+sw,.55,z+.05,[.3,.62,.22]);d.box(null,x+o-.2,.12,z-.04,x+o+.2,.4,z+.04,[.34,.66,.24]);
          d.box(null,x+o-.08,.08,z-.08,x+o+.08,.18,z+.08,[.95,.5,.1]);}}else d.box(null,x-.1,.12,z-.1,x+.1,.2,z+.1,[.3,.55,.2]);});
      /* Leuchtturm-Licht nachts */
      const IS2=S.insel;if(!HC.isDay&&near(IS2.cx,IS2.cz,220)&&dT){const y=3.7+6*1.4+.8,a=t*.9;
        for(const s of[0,Math.PI]){const mm=M.mul(M.tr(IS2.cx,y,IS2.cz),M.ry(a+s));dT.box(mm,-.5,-.4,.8,.5,.4,40,[1,.97,.7],.4);}
        dT.box(null,IS2.cx-.8,y-.6,IS2.cz-.8,IS2.cx+.8,y+.6,IS2.cz+.8,[1,.95,.6],.6);}
      /* Rauch aus dem Kamin der Hütte */
      if(near(HU.cx,HU.cz,80)&&dT)for(let i=0;i<4;i++){const k=(t*.35+i/4)%1,x=HU.x0+1+Math.sin(t+i)*.3*k,z=HU.z1-1.2;dT.box(null,x-.3-k*.4,5.4+k*4,z-.3-k*.4,x+.3+k*.4,5.9+k*4.4,z+.3+k*.4,[.8,.8,.82],.35*(1-k));}
      /* Schneefall */
      const sn=HC.inSnow(P.x,P.z)||P.z<HC.SNOW_Z+10;if(sn&&!HC.inCave(P.x,P.z)&&dT){const n=G.touch?CFG.SNOW.flakesTouch:CFG.SNOW.flakes,Rr=16;
        for(let i=0;i<n;i++){const f=FL[i],x=P.x-Rr+((f[0]*2*Rr-P.x%(2*Rr)+4*Rr)%(2*Rr)),z=P.z-Rr+((f[1]*2*Rr-P.z%(2*Rr)+4*Rr)%(2*Rr)),y=12-((t*f[3]*1.6+f[2]*12)%12),s=.05;
          const wx=Math.sin(t*.8+i)*.4;dT.box(null,x+wx-s,y-s,z-s,x+wx+s,y+s,z+s,[1,1,1],.85);}}
    }catch(e){err(e);}});

  /* ================= Karte: Namen und gefundene Truhen ================= */
  const LABELS=[['heimat','Zuhause'],['stadt','Verlassene Stadt'],['militaer','Militärlager'],['hof','Bauernhof'],['see','Großer See'],['insel','Insel'],['schnee','Schneeberge'],
    ['huette','Berghütte'],['gebirge','Felsgebirge'],['hoehle','Höhle'],['wald','Dunkelwald']];
  HOOK.mini.push((c,w,big)=>{if(!inW())return;try{const h=R(),r=HC.run();
    for(const ch of HC.CHESTS){if(HC.inCave(ch.x,ch.z)||!h.seen[ch.id])continue;const x=w(ch.x),z=w(ch.z),q=big?5:3;c.fillStyle='#000';c.fillRect(x-q-1,z-q-1,q*2+2,q*2+2);c.fillStyle=r.chests[ch.id]?'#777':'#ffd23a';c.fillRect(x-q,z-q,q*2,q*2);}
    if(!big)return;
    c.save();c.font='bold '+Math.max(11,Math.round(c.canvas.width/42))+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.lineWidth=3;c.strokeStyle='rgba(0,0,0,.75)';c.fillStyle='#fff';
    for(const [id,name] of LABELS){const s=S[id];if(!s)continue;const x=w(s.cx),z=w(s.cz)+(id==='insel'?-14:id==='see'?20:0);c.strokeText(name,x,z);c.fillText(name,x,z);}
    {const T=H3.PL.tanke;if(T){c.strokeText('Tankstelle',w(T.cx),w(T.cz)-12);c.fillText('Tankstelle',w(T.cx),w(T.cz)-12);}}
    c.restore();}catch(e){err(e);}});

  /* ================= Für Tests ================= */
  G.shared.hcorte={CFG,PLACE_IDS,RUINS,FENCE,TOWER,TENTS,PEN,WELL,CARROTS,SIGNS,COWS,HENS,IT,data:R,pullCarrot,drinkWell,petCow,zombieTick,inTown,inMil};
});
