/* Arena: 10 Minuten überleben, die Zombies werden immer mehr.
   Im Lager der Welten 1 bis 6 steht ein Arena-Tor. Erster Klick erklärt, zweiter startet. Die Arena ist eine eigene, versteckte Welt:
   eine Gras-Insel mit Ringmauer und Steinsäulen. Besiegte Zombies geben Runden-XP. Bei jedem Runden-Level wählt man
   eine von drei zufälligen Karten, die nur für diese Runde gelten. Wer in der Arena stirbt, verliert nichts.
   Damit die Arena zu jedem Spieler passt, richtet sich das Leben der Zombies nach seinem Schaden und ihr Schaden nach seinem Leben.
   Die Heilung des Kerns ruht in der Arena (sie wächst mit dem Level sehr stark), dafür heilt jeder 1 % seines Lebens pro Sekunde.
   Regeln stehen in MODS.md. Für Tests und andere Mods: G.shared.arena (ganz unten). */
MVZ.mod('arena',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd,fmt=G.fmt,hex=G.hex,TAU=Math.PI*2;

  /* ================= Werte (Vorschläge) ================= */
  const ROUND=600;                          // eine Runde dauert 10 Minuten
  const ZMAX=44;                            // nie mehr Zombies gleichzeitig
  const RING=[12,18];                       // so weit vom Spieler erscheinen die Gruppen
  const FAR=31,FAR_RING=[14,18];            // wer weiter weg ist, verliert den Spieler: er erscheint neu in der Nähe
  const SPAWN_T=[3,1.4];                    // Sekunden zwischen zwei Gruppen: am Anfang, am Ende
  const GROUP=[[0,2],[90,3],[240,4],[420,5]];   // ab Sekunde: Zombies pro Gruppe
  /* Mischung je Minute (Anteile): N Normalo, E Neidzombie, M Mannfred, G Geisterzombie, T Big Zombie */
  const MIX=[{N:1},{N:.85,E:.15},{N:.65,E:.25,M:.1},{N:.5,E:.25,M:.15,G:.1},{N:.4,E:.25,M:.2,G:.15},
    {N:.35,E:.2,M:.2,G:.2,T:.05},{N:.3,E:.2,M:.2,G:.2,T:.1},{N:.25,E:.2,M:.2,G:.2,T:.15},{N:.2,E:.2,M:.2,G:.2,T:.2},{N:.15,E:.2,M:.2,G:.2,T:.25}];
  const HP_MUL=[1,4];                       // Leben wächst über die Runde von 1-fach auf 4-fach
  const DMG_MUL=[1,2.6];                    // Schaden wächst von 1-fach auf 2,6-fach
  const SPEED_UP=.35;                       // am Ende sind neue Zombies 35 % schneller
  /* Je Typ: hits = so viele Treffer des Spielers hält er in der ersten Minute aus (Leben = hits × Schaden des Spielers),
     dmg = Anteil vom Leben des Spielers pro Schlag, xp = Runden-XP, rw = echte XP als Anteil eines Zombies der Herkunftswelt */
  const ZK={N:{hits:1.5,dmg:.05,xp:1,rw:.3},E:{hits:2.2,dmg:.06,xp:2,rw:.35},M:{hits:2.8,dmg:.07,xp:2,rw:.4},
    G:{hits:2.8,dmg:.08,xp:3,rw:.45},T:{hits:5,dmg:.11,xp:4,rw:.8}};
  const OTHER={hits:2,dmg:.05,xp:1,rw:.3};  // fremde Zombies (Skelette, Schreier, Blutmond …) werden an die Arena angepasst
  /* Große Gegner: Big Zombie mit 6- bzw. 12-fachem Leben (30 und 60 Treffer) */
  const BOSS=[{at:300,mul:6,size:1.9,dmg:.18,xp:15,rw:5,name:'Arena-Riese',say:'Ein Riese kommt!'},
    {at:540,mul:12,size:2.4,dmg:.28,xp:30,rw:10,name:'Arena-König',say:'Der Arena-König kommt!'}];
  const REGEN0=.01;                         // Heilung in der Arena: für alle 1 % des Lebens pro Sekunde (die Heilung des Kerns hängt stark vom Level ab und ruht hier)
  /* kurze Meldungen während der Runde: [Sekunde, Text] */
  const NEWS=[[60,'Jetzt kommen auch Neidzombies!'],[120,'Jetzt kommen auch Mannfreds!'],[180,'Jetzt kommen auch Geisterzombies!'],[420,'Noch 3 Minuten. Halte durch!'],[570,'Noch 30 Sekunden!']];
  const BOW_PART=.6,ARROW_MUL=[1,1.3,1.7];  // Stärke der Zombies: Der beste Bogen zählt mit 60 % seines Schadens (Pfeil-Faktoren wie im Kern)
  const GOBLIN_FROM=2;                      // der Zombie-Goblin kommt nur zu Spielern aus Welt 3 und höher in die Arena (sein Geldsack passt sonst nicht zur Welt)
  const NIGHT_SOFT=.5;                      // Nacht und Events (MOD.zDmg) zählen in der Arena nur mit der Wurzel: 2,5-fach wird 1,6-fach
  const LAUGH_MAX=2.5,JOKE_CD=25,STEAL_CD=40;   // Mannfred-Witz höchstens 2,5 s; Pause zwischen zwei Witzen und zwei Schwert-Diebstählen
  const LV0=5;                              // Runden-XP bis zum ersten Runden-Level, danach 8, 12, 17, 23 …
  const need=n=>LV0+(n-1)*(n+4)/2;
  const COIN=20,WF=[1,4,8,20,40,80];        // Belohnung: 20 Münzen × Besiegte × Welt-Faktor, beim Sieg doppelt
  const WMAIN=['N','E','M','G','T','T'];    // der Zombie der Welt 1 bis 6 (für die echten XP)
  const XP_MIN=.04;                         // Vorschlag 2.12.: 4 % eines Levels je überlebter Minute (volle Runde 0,4 Level)
  const XP_DAY=3,XP_LATER=.25;
  const EP_CARD=.2,EP_STREAK=.01,EP_STREAK_MAX=.5,EP_BOSS=.25;   // Vorschlag: EP-Bonus am Rundenende: +20 % je Karte „EP-Boost“, +1 % je Kill der besten Killserie ohne Schaden (bis +50 %), +25 % je Arena-Boss               // Vorschlag: nur die ersten 3 Runden am Tag geben volle XP, danach ein Viertel
  const WIN_AP=3;                           // Erfolgspunkte für den ersten Sieg
  const PICK_WAIT=600;                      // Millisekunden, in denen ein neues Kartenfenster noch keinen Klick annimmt
  const PICK_SAFE=1;                        // Sekunden Schutz nach der Wahl
  const INFO_T=20,INFO_R=7,INFO_WAIT=.6;    // Erklärung am Tor: Sekunden sichtbar, Abstand, Sperre gegen Doppelklick
  const QUIT_T=4;                           // Aufgeben: zweiter Klick innerhalb von 4 Sekunden
  /* Karten */
  const C_DMG=.2,C_TEMPO=.15,C_RUN=.12,C_HEART=.25,C_REGEN=.01,C_LEECH=.005,C_STAM=.06,C_SKIN=.12,C_SMART=.25;
  const WHIRL_N=[10,8,6,4],WHIRL_R=4;       // jeder 10. Schlag (mit mehr Karten jeder 8., 6., 4.) trifft alle im Umkreis 4
  const THORN=.6;                           // Dornen: 60 % deines Schadens pro Karte
  const MAG_R=[8,12,16],MAG_V=16;           // Magnet: Umkreis und Tempo der Münzen
  const ICE=.15,ICE_T=2;                    // Eisschlag: 15 % Chance pro Karte, 2 Sekunden
  const BOOM_N=[5,4,3,2],BOOM_R=3,BOOM_DMG=2,BOOM_T=.12;   // jeder 5. Besiegte explodiert: Umkreis 3, doppelter Schaden
  const CRIT=.15;                           // Volltreffer: 15 % Chance pro Karte auf doppelten Schaden

  /* ================= Die Arena-Welt ================= */
  const ISLE={x0:32,z0:4,x1:76,z1:48},MIDX=54,MIDZ=26;     // Insel: 44 mal 44 Blöcke
  const PILLARS=[[43,15,1],[65,15,1],[43,37,1],[65,37,1],[54,12,.7],[54,40,.7],[40,26,.7],[68,26,.7]];   // Steinsäulen: x, z, halbe Breite
  const TOWERS=[[ISLE.x0,ISLE.z0],[ISLE.x1-2,ISLE.z0],[ISLE.x0,ISLE.z1-2],[ISLE.x1-2,ISLE.z1-2]];       // Ecktürme, 2 mal 2
  const IN={x0:ISLE.x0+1.4,z0:ISLE.z0+1.4,x1:ISLE.x1-1.4,z1:ISLE.z1-1.4};   // hier kann man stehen (innerhalb der Ringmauer)
  const STONE={x:MIDX,z:MIDZ};                             // Ausgangs-Stein in der Mitte
  const GATE={x:12,z:69};                                  // Arena-Tor im Lager jeder Welt
  const rowW='W'.repeat(21),rowI='W'.repeat(8)+'G'.repeat(11)+'WW',rowC='S'.repeat(7)+'W'.repeat(14);
  const map=[rowW];for(let i=0;i<11;i++)map.push(rowI);map.push(rowW);for(let i=0;i<7;i++)map.push(rowC);
  const idx=G.WORLDS.push({name:'Arena',label:'Arena',mapPrice:0,walls:false,spawn:{x:MIDX,z:MIDZ+4.5,yaw:0},
    hint:'Überlebe 10 Minuten! Aufgeben kannst du am Stein in der Mitte.',map,spawners:[],trees:[],portals:[]})-1;

  /* ================= Karten ================= */
  const pc=v=>String(Math.round(v*1000)/10).replace('.',',')+' %';
  /* txt(n): was die Karte bringt, wenn man sie zum n-ten Mal nimmt. g: 0 Angriff, 1 Schutz, 2 Sonstiges */
  const CARDS=[
    {id:'dmg',name:'Scharfe Klinge',g:0,max:20,txt:()=>'+'+pc(C_DMG)+' Schaden',
      spr:['......bb','.....bbb','....bbb.','...bbb..','h.bbb...','.hbb....','.gh.....','g..h....'],pal:{b:'#ff6a5e',h:'#3a3a3a',g:'#8a5a2c'}},
    {id:'tempo',name:'Flinke Hand',g:0,max:8,txt:()=>'+'+pc(C_TEMPO)+' Angriffstempo',
      spr:['y...y...','yy..yy..','.yy..yy.','..yy..yy','..yy..yy','.yy..yy.','yy..yy..','y...y...'],pal:{y:'#f4c430'}},
    {id:'krit',name:'Volltreffer',g:0,max:5,txt:()=>pc(CRIT)+' Chance auf doppelten Schaden',
      spr:['..rrrr..','.r....r.','r..rr..r','r.rwwr.r','r.rwwr.r','r..rr..r','.r....r.','..rrrr..'],pal:{r:'#e5413c',w:'#fff6d8'}},
    {id:'wirbel',name:'Wirbelschlag',g:0,max:WHIRL_N.length,txt:n=>'Jeder '+WHIRL_N[n-1]+'. Schlag trifft alle Zombies um dich herum',
      spr:['..cccc..','.c....c.','c..cc..c','c.c..c.c','c.c....c','c..ccc..','.c......','..ccccc.'],pal:{c:'#7bd3ff'}},
    {id:'bumm',name:'Explosion',g:0,max:BOOM_N.length,txt:n=>'Jeder '+BOOM_N[n-1]+'. besiegte Zombie explodiert',
      spr:['o...o..o','.o.oo.o.','..oyyo..','.oyyyyoo','ooyyyyo.','..oyyo..','.o.oo.o.','o..o...o'],pal:{o:'#f0642a',y:'#f6d23a'}},
    {id:'eis',name:'Eisschlag',g:0,max:4,txt:()=>pc(ICE)+' Chance: Der Zombie friert '+ICE_T+' Sekunden ein',
      spr:['...i....','.i.i.i..','..iii...','iiiwiii.','..iii...','.i.i.i..','...i....','........'],pal:{i:'#9be0ff',w:'#ffffff'}},
    {id:'pfeil',name:'Durchschuss',g:0,max:5,ok:()=>G.S.bow>=0,txt:()=>'Pfeile durchschlagen einen Zombie mehr',
      spr:['.....www','......ww','.....s.w','....s...','...s....','..s.....','fs......','ff......'],pal:{w:'#e8eef2',s:'#c9a36a',f:'#e5413c'}},
    {id:'dornen',name:'Dornen',g:1,max:5,txt:()=>'Wer dich schlägt, bekommt selbst Schaden',
      spr:['g......g','.g.gg.g.','..gGGg..','.gGGGGg.','.gGGGGg.','..gGGg..','.g.gg.g.','g......g'],pal:{g:'#2f9d46',G:'#7fd68a'}},
    {id:'herz',name:'Großes Herz',g:1,max:8,txt:()=>'+'+pc(C_HEART)+' Leben und volle Heilung',
      spr:['.rr..rr.','rrrrrrrr','rwrrrrrr','rrrrrrrr','.rrrrrr.','..rrrr..','...rr...','........'],pal:{r:'#e5413c',w:'#ffc9c4'}},
    {id:'heil',name:'Heilkraut',g:1,max:5,txt:()=>'Heilt jede Sekunde '+pc(C_REGEN)+' deines Lebens',
      spr:['...gg...','...gg...','...gg...','gggwwggg','gggwwggg','...gg...','...gg...','...gg...'],pal:{g:'#4fd06f',w:'#d9ffe2'}},
    {id:'raub',name:'Lebensraub',g:1,max:5,txt:()=>'Jeder Treffer heilt '+pc(C_LEECH)+' deines Lebens',
      spr:['...r....','...rr...','..rrr...','..rrrr..','.rrrrrr.','.rwrrrr.','.rrrrrr.','..rrrr..'],pal:{r:'#c2302b',w:'#ff9a90'}},
    {id:'haut',name:'Dicke Haut',g:1,max:5,txt:()=>pc(C_SKIN)+' weniger Schaden von Zombies',
      spr:['bbbbbbbb','bwwbbbbb','bwbbbbbb','bbbbbbbb','.bbbbbb.','.bbbbbb.','..bbbb..','...bb...'],pal:{b:'#8fa3b8',w:'#e8eef2'}},
    {id:'lauf',name:'Flinke Füße',g:2,max:5,txt:()=>'+'+pc(C_RUN)+' Lauftempo',
      spr:['..bbb...','..bbb...','w.bbb...','..bbb...','w.bbbb..','..bbbbbb','w.bbbbbb','..dddddd'],pal:{b:'#5aa7e8',d:'#2a4f78',w:'#e8eef2'}},
    {id:'ausd',name:'Langer Atem',g:2,max:3,txt:()=>'Deine Ausdauer lädt immer nach, auch im Kampf',
      spr:['....yy..','...yy...','..yy....','.yyyyy..','...yy...','..yy....','.yy.....','.y......'],pal:{y:'#4fd06f'}},
    {id:'magnet',name:'Magnet',g:2,max:MAG_R.length,txt:n=>'Münzen fliegen aus '+MAG_R[n-1]+' Blöcken zu dir',
      spr:['.ww..ww.','.ww..ww.','.rr..rr.','.rr..rr.','.rr..rr.','.rrrrrr.','..rrrr..','........'],pal:{r:'#e5413c',w:'#e8eef2'}},
    {id:'gold',name:'Doppelmünzen',g:2,max:3,txt:n=>'Münzen vom Boden zählen '+['doppelt','dreifach','vierfach'][n-1],
      spr:['..yyy...','.yYYYy..','.yYYYy..','.yYYYyy.','..yyyYYy','...yYYYy','...yYYYy','....yyy.'],pal:{y:'#a87a00',Y:'#f4c430'}},
    {id:'klug',name:'Schlaukopf',g:2,max:4,txt:()=>'Runden-Level kommen '+pc(C_SMART)+' schneller',
      spr:['...xx...','...xx...','xxxxxxxx','.xxxxxx.','..xxxx..','.xxxxxx.','.xx..xx.','x......x'],pal:{x:'#7bd3ff'}},
    {id:'ep',name:'EP-Boost',g:2,max:5,txt:()=>'+'+pc(EP_CARD)+' EP am Ende der Runde',
      spr:['.pppppp.','pPPPPPPp','pP.PP.Pp','pPPPPPPp','pP.PP.Pp','pPP..PPp','pPPPPPPp','.pppppp.'],pal:{p:'#6a3fb0',P:'#b98aff'}}];
  const CARD={};for(const c of CARDS)CARD[c.id]=c;
  const icon=c=>G.sprite('ar_'+c.id,c.spr,c.pal);

  /* ================= Zustand ================= */
  let R=null;                               // laufende Runde, sonst null
  let back=null;                            // nach dem Tod in der Arena: {from}. In HOOK.respawn geht es dorthin zurück
  let res=null,resT=0;                      // Ergebnis, das gleich gezeigt wird
  let lastRes=null;                         // letztes Ergebnis (für Tests)
  let modal='';                             // '' | 'cards' | 'res': eigenes Fenster offen
  let choices=[],openAt=0;                  // die drei Karten im Fenster
  let leaving=false;                        // der Mod reist gerade selbst (kein Abbruch im Welt-Hook)
  let armed=false,infoT=0,infoAt=0;         // Erklärung am Tor gezeigt: der nächste Klick startet
  let quitT=0;                              // Aufgeben: läuft, solange der zweite Klick gilt
  let noProc=false;                         // eigener Zusatz-Schaden (Dornen, Explosion) löst keine Karten aus
  let strandT=0,hintT=3;
  let jokeCd=0,stealCd=0,wasLaugh=false,wasDis=false,farT=0;
  const fx=[],booms=[];                     // Effekte {k,x,z,t} und wartende Explosionen {x,z,t}
  const later=[];                           // Meldungen, die etwas später kommen: [Sekunden, Funktion]
  const snap={hot:[],sel:0,sword:0,ok:false};   // Leiste und Schwert, wie sie vor dem Tod waren
  const probe={x:0,y:0,z:0};
  const api={rng:Math.random};
  const rng=()=>api.rng();
  const DEF={best:0,kills:0,wins:0,runs:0,cards:0,from:0,run:0,hp:0,seen:false};
  let d=null;
  /* Gespeichert: Bestzeit, meiste Besiegte, Siege, Runden, meiste Karten. from/run: Herkunftswelt und „steht gerade in der Arena“
     (damit man nach dem Neuladen wieder zu Hause landet). hp: so viele ♥ der Karte „Großes Herz“ stecken gerade in S.hpPlus */
  function D(){const m=G.S.mods;if(!d||!m||m.arena!==d)d=G.data('arena',DEF);return d;}
  const peek=()=>(G.S.mods&&G.S.mods.arena)||DEF;
  const on=()=>!!R&&!R.over&&G.S.world===idx;
  const alive=z=>!z.dead&&!(z.dying>0);
  const mmss=s=>{s=Math.max(0,Math.floor(s+1e-6));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
  const lerp=(a,t)=>a[0]+(a[1]-a[0])*clamp(t/ROUND,0,1);
  const groupSize=t=>{let n=GROUP[0][1];for(const g of GROUP)if(t>=g[0])n=g[1];return n;};
  const wfOf=w=>WF[Math.min(WF.length-1,Math.max(0,w|0))];
  const hasGate=w=>w!==idx&&(w<G.WORLD_LV.length||!!(G.WORLDS[w]&&G.WORLDS[w].main));          // das Tor steht in den Lagern der Welten 1 bis 6, nicht in versteckten Welten anderer Mods

  /* ================= Stärke passend zum Spieler ================= */
  /* Schaden mit dem besten Schwert, das er besitzt (nicht nur dem in der Hand), ohne die 2,5×-Fähigkeit und ohne Karten.
     So hilft es nicht, mit dem Bambus in der Hand zu starten. */
  function baseDmg(){
    const S=G.S,st=G.strength();let best=st;
    const one=i=>{const sw=G.SWORDS[i];if(!sw)return;const v=(st+sw.dmg)*G.enhMul(G.enhS(i));if(v>best)best=v;};
    for(const i of S.ownS)one(i);
    if(!S.disarmed)one(S.sword);else if(S.drop)one(S.drop.sword);
    /* ein sehr starker Bogen zählt auch, aber nur zum Teil: Er schießt langsamer und trifft nur einen Zombie */
    if(S.ownB&&S.ownB.length&&G.BOWS){const am=S.arrows&&S.arrows[2]>0?ARROW_MUL[2]:S.arrows&&S.arrows[1]>0?ARROW_MUL[1]:ARROW_MUL[0];
      for(const i of S.ownB){const b=G.BOWS[i];if(!b)continue;const v=(st+b.dmg)*G.enhMul(G.enhB(i))*am*BOW_PART;if(v>best)best=v;}}
    return Math.max(1,best*MOD.pDmg);
  }
  const baseHp=()=>Math.max(1,G.maxHp()-(peek().hp||0));
  function scale(z,def,t,boss){
    const base=z.t,hp=Math.max(1,Math.round(def.hits*(boss?boss.mul:lerp(HP_MUL,t))*R.dref)),f=z.max>0?clamp(z.hp/z.max,0,1):1;
    z.max=hp;z.hp=Math.max(1,hp*f);
    z.mul=(boss?boss.rw:def.rw)*R.wxp/Math.max(1,base.xp||1);
    z.aF=boss?boss.dmg:def.dmg*lerp(DMG_MUL,t);
    z.ar=1;
  }

  /* ================= Zombies setzen ================= */
  function okSpot(x,z){
    if(x<ISLE.x0+1.7||x>ISLE.x1-1.7||z<ISLE.z0+1.7||z>ISLE.z1-1.7||G.tileAt(x,z)!=='G')return false;
    probe.x=x;probe.z=z;probe.y=0;G.collide(probe,.5,true);
    return hyp(probe.x-x,probe.z-z)<.02;
  }
  function ringSpot(r0,r1){
    for(let i=0;i<40;i++){const a=rng()*TAU,r=r0+rng()*(r1-r0),x=P.x+Math.cos(a)*r,z=P.z+Math.sin(a)*r;if(okSpot(x,z))return[x,z];}
    for(let i=0;i<60;i++){const x=rnd(ISLE.x0+2,ISLE.x1-2),z=rnd(ISLE.z0+2,ISLE.z1-2);if(hyp(x-P.x,z-P.z)>=8&&okSpot(x,z))return[x,z];}
    return null;
  }
  function pickType(t){
    const m=MIX[Math.min(MIX.length-1,Math.floor(t/60))];let r=rng(),last='N';
    for(const k in m){if(!G.ZT[k])continue;last=k;r-=m[k];if(r<0)return k;}
    return last;
  }
  function put(k,x,z,boss){
    const base=G.ZT[k],t=R.t,ex={ar:1,speed:base.speed*rnd(.9,1.1)*(boss?.9:1+SPEED_UP*clamp(t/ROUND,0,1)),yaw:Math.atan2(P.x-x,P.z-z)};
    if(boss){ex.t=Object.assign({},base,{size:boss.size,name:boss.name});ex.arBoss=boss;}
    const zo=G.spawnFree(k,x,z,1,ex);
    scale(zo,ZK[k]||OTHER,t,boss);zo.hp=zo.max;
    G.puff(x,.8,z,[.3,.62,.22],boss?26:6);
    return zo;
  }
  function spawnGroup(n){
    if(!R)return 0;
    n=Math.min(n===undefined?groupSize(R.t):n,ZMAX-G.zombies.length);if(n<=0)return 0;
    const c=ringSpot(RING[0],RING[1]);if(!c)return 0;
    R.dref=Math.max(R.dref,baseDmg()/cardDmg());
    for(let i=0;i<n;i++){
      let x=c[0],z=c[1];
      if(i)for(let k=0;k<10;k++){const px=c[0]+rnd(-1.8,1.8),pz=c[1]+rnd(-1.8,1.8),q=hyp(px-P.x,pz-P.z);if(q>=RING[0]&&q<=RING[1]&&okSpot(px,pz)){x=px;z=pz;break;}}
      put(pickType(R.t),x,z);R.spawned++;}
    return n;
  }
  function spawnBoss(b){
    /* Der große Gegner kommt immer: Ist die Arena voll, macht der Zombie Platz, der am weitesten weg ist */
    if(G.zombies.length>=ZMAX){let far=null,fd=-1;for(const z of G.zombies){if(!alive(z)||z.arBoss||z.ar!==1)continue;const q=hyp(z.x-P.x,z.z-P.z);if(q>fd){fd=q;far=z;}}if(far)far.dead=true;}
    const c=ringSpot(RING[0]+2,RING[1])||[MIDX,MIDZ+8];
    const zo=put('T',c[0],c[1],b);
    G.banner(b.say);G.toast(b.name+': sehr stark und sehr zäh. Bleib in Bewegung!');
    G.beep(62,1.1,'sawtooth',.09,-16);setTimeout(()=>G.beep(46,1.3,'sawtooth',.09,-8),360);G.noise(.7,.2,220);
    return zo;
  }
  /* Fremde Zombies (von anderen Mods gesetzt) bekommen Arena-Stärke. Besondere Gegner bleiben, wie sie sind. */
  function adopt(){
    for(const z of G.zombies){
      if(z.ar||z.dead)continue;
      const t=z.t||{};
      /* Der Zombie-Goblin richtet sich nach der Nummer der Welt und wäre hier für Spieler aus Welt 1 und 2 viel zu reich: Er bleibt draußen */
      if(z.gob&&R.from<GOBLIN_FROM){z.ar=2;z.dead=true;G.puff(z.x,1,z.z,[.5,.7,.2],10);later.push([2.9,()=>G.toast('Der Zombie-Goblin traut sich nicht in die Arena. Er ist wieder weg.')]);continue;}
      if(z.boss||z.kv||z.gob||t.flee||(t.size||1)>1.5){z.ar=2;continue;}
      scale(z,ZK[t.k]||OTHER,R.t);
    }
  }
  /* Wer den Spieler verloren hat (weiter weg als der Kern Zombies führt), erscheint neu in seiner Nähe */
  function regroup(){
    for(const z of G.zombies){
      if(z.ar!==1||!alive(z)||z.frozen>0)continue;
      const out=z.x<IN.x0-.6||z.x>IN.x1+.6||z.z<IN.z0-.6||z.z>IN.z1+.6;
      if(!out&&hyp(z.x-P.x,z.z-P.z)<=FAR)continue;
      const p=ringSpot(FAR_RING[0],FAR_RING[1]);if(!p)return;
      z.x=p[0];z.z=p[1];z.kx=z.kz=0;z.aggro=true;if(z.home){z.home.x=z.x;z.home.z=z.z;}z.wx=z.x;z.wz=z.z;G.puff(z.x,.8,z.z,[.3,.62,.22],5);
    }
  }

  /* ================= Karten: Wirkung ================= */
  const cardDmg=()=>R&&R.cards.dmg?1+C_DMG*R.cards.dmg:1;
  function give(id){
    const c=CARD[id];if(!c||!R)return false;
    const n=(R.cards[id]||0)+1;if(n>c.max)return false;
    R.cards[id]=n;if(n===1)R.order.push(id);R.n++;
    if(id==='herz'){const S=G.S,dd=D(),add=Math.round(R.href*C_HEART);S.hpPlus=(S.hpPlus||0)+add;dd.hp=(dd.hp||0)+add;S.hp=G.maxHp();}
    barSig='';return true;
  }
  function draw3(){
    const pool=CARDS.filter(c=>(R.cards[c.id]||0)<c.max&&(!c.ok||c.ok())),out=[];
    while(out.length<3&&pool.length)out.push(pool.splice(Math.floor(rng()*pool.length),1)[0]);
    return out;
  }
  function whirl(dmg){
    let hit=0;
    for(const z of G.zombies){
      if(!alive(z))continue;const dx=z.x-P.x,dz=z.z-P.z,l=hyp(dx,dz);
      if(l>WHIRL_R||Math.abs(z.y-P.y)>2.5||G.losBlocked(P.x,P.z,z.x,z.z))continue;
      z.kx+=dx/(l||1)*9;z.kz+=dz/(l||1)*9;G.hurtZombie(z,dmg,true,false);hit++;}
    fx.push({k:'w',x:P.x,z:P.z,t:0});R.whirls++;
    G.floatText(P.x,P.y+2.5,P.z,'Wirbel!','hs');G.noise(.25,.2,1800);G.beep(520,.22,'triangle',.05,-300);
    return hit;
  }
  function boom(x,z){
    const dmg=Math.max(1,G.damage()*BOOM_DMG);let hit=0;
    noProc=true;
    try{for(const q of G.zombies){if(!alive(q))continue;const dx=q.x-x,dz=q.z-z,l=hyp(dx,dz);if(l>BOOM_R)continue;q.kx+=dx/(l||1)*7;q.kz+=dz/(l||1)*7;G.hurtZombie(q,dmg,true,false);hit++;}}
    finally{noProc=false;}
    fx.push({k:'b',x,z,t:0});if(R)R.booms++;
    G.puff(x,1,z,[1,.6,.15],14);G.puff(x,1.5,z,[1,.9,.3],8);G.noise(.35,.3,420);G.beep(90,.3,'sawtooth',.07,-40);
    return hit;
  }
  /* Durchschuss: Der Kern löscht einen Pfeil, sobald er trifft. Hier fliegt dafür ein neuer Pfeil hinter dem Zombie weiter. */
  function pierce(z){
    const sh=window.MVZ&&window.MVZ.shots;if(!sh)return;
    const zs=(z.grow||1)*(z.t.size||1),rad=.5*Math.max(1,zs);let a=null,bd=1e9;
    for(const q of sh){if(!(q.life>0)||q.arFrom===z)continue;const dq=hyp(q.x-z.x,q.z-z.z);if(dq<=rad+.02&&q.y>=z.y-.02&&q.y<=z.y+2.05*zs+.02&&dq<bd){bd=dq;a=q;}}
    if(!a)return;
    const left=a.arP===undefined?R.cards.pfeil:a.arP;if(!(left>0))return;
    const l=hyp(a.vx,a.vz);if(l<1e-6)return;
    const ux=a.vx/l,uz=a.vz/l,uy=a.vy/l;let x=a.x,y=a.y,zz=a.z;
    for(let i=0;i<60&&hyp(x-z.x,zz-z.z)<=rad+.08;i++){x+=ux*.1;zz+=uz*.1;y+=uy*.1;}
    sh.push(Object.assign({},a,{x,y,z:zz,arP:left-1,arFrom:z}));R.pierced++;
  }
  function magnet(dt,r){
    for(const q of G.drops){if(q.it||q.fall>0)continue;const dx=P.x-q.x,dz=P.z-q.z,l=hyp(dx,dz);if(l>r||l<.4)continue;const s=Math.min(l-.3,MAG_V*dt);q.x+=dx/l*s;q.z+=dz/l*s;}
  }

  HOOK.attack.push(dmg=>{
    if(!on())return;
    const n=R.cards.wirbel|0;if(!n)return;
    R.swings++;if(R.swings>=WHIRL_N[n-1]){R.swings=0;whirl(dmg);}
  });
  HOOK.hurt.push((z,dd,byPlayer)=>{
    if(!on()||!byPlayer)return;
    const c=R.cards;
    if(z.byBow&&c.pfeil)pierce(z);
    if(noProc)return;
    if(c.krit&&rng()<CRIT*c.krit){z.hp-=dd;R.crits++;G.floatText(z.x,z.y+2.8,z.z,'Volltreffer! −'+fmt(dd)+' ♥','hs');}
    if(c.eis&&rng()<ICE*c.eis){z.frozen=Math.max(z.frozen||0,ICE_T);R.iced++;G.puff(z.x,z.y+1.4,z.z,[.6,.85,1],4);}
    if(c.raub){const S=G.S,mx=G.maxHp();if(S.hp>0&&S.hp<mx){const ref=Math.max(1,G.damage());S.hp=Math.min(mx,S.hp+mx*C_LEECH*c.raub*Math.min(2,dd/ref));}}
  });
  HOOK.incoming.push((dmg,raw,src)=>{
    if(!on()||!(dmg>0)||!src||!src.t)return;
    let v=dmg;const c=R.cards;
    /* Schaden eines Arena-Zombies: fester Anteil vom Leben des Spielers, egal wie gut seine Rüstung ist */
    if(src.aF>0&&!raw){
      const base=src.t.dmg*(src.mul||1);
      if(base>0){R.href=Math.max(R.href,baseHp());v=v/base/Math.pow(MOD.zDmg>0?MOD.zDmg:1,1-NIGHT_SOFT)*src.aF*R.href/Math.max(.2,1-G.armorRed());}
    }
    if(c.haut)v*=Math.pow(1-C_SKIN,c.haut);
    if(c.dornen&&alive(src)){
      noProc=true;
      try{G.hurtZombie(src,Math.max(1,G.damage()*THORN*c.dornen),true,false);}finally{noProc=false;}
      R.thorns++;}
    return v;
  });
  HOOK.incoming.push((d,raw)=>{if(on()&&R&&d>0)R.st=0;});   // Killserie ohne Schaden: jeder Treffer beendet sie
  HOOK.kill.push(z=>{
    if(!on()||z.dust)return;
    const boss=z.arBoss,def=ZK[z.t&&z.t.k]||OTHER,c=R.cards;
    R.kills++;R.st=(R.st||0)+1;R.bestSt=Math.max(R.bestSt||0,R.st);if(boss)R.bossK=(R.bossK||0)+1;
    R.xp+=(boss?boss.xp:def.xp)*(1+C_SMART*(c.klug||0));
    while(R.xp>=R.need){R.xp-=R.need;R.lv++;R.need=need(R.lv);R.pending++;R.cardT=.2;}
    if(c.bumm){R.dead5++;if(R.dead5>=BOOM_N[c.bumm-1]){R.dead5=0;booms.push({x:z.x,z:z.z,t:BOOM_T});}}
    if(boss){G.banner(boss.name+' besiegt!');G.SND.quest();}
    barSig='';
  });
  HOOK.zombie.push(z=>{
    if(!R||z.ar!==1)return;
    z.aggro=true;
    /* nicht ständig Witze und Schwert-Diebstahl hintereinander */
    if(z.abT<1&&((z.t.laugh&&jokeCd>0)||(z.t.neid&&stealCd>0)))z.abT=1;
  });

  /* ================= Rundenablauf ================= */
  function canStart(){
    if(R||back||res||modal||G.state!=='play'||!hasGate(G.S.world))return 'x';
    const sh=G.shared,df=sh.defense;if(df&&df.active)return 'Bring erst die Verteidigung zu Ende.';
    /* Die Reise in die Arena lädt die Welt neu: Ein Boss-Kampf wäre dann verloren */
    if((sh.boss&&sh.boss.active)||(sh.dragon&&sh.dragon.active))return 'Besiege erst den Boss, dann kannst du in die Arena.';
    const ev=G.shared.events&&G.shared.events.event;if(ev&&ev.id==='wanderer'&&ev.w&&ev.w.follow)return 'Bring erst den Wanderer ins Lager.';
    return '';
  }
  /* 13.12. Mehrspieler (mods/mp.js): Startet einer die Arena, gehen alle zusammen hinein. Die Zombies rechnet der Gastgeber,
     jeder hat seine eigene Runde (Runden-XP, Karten, Belohnung). */
  const mpGate=(n,a,o)=>{try{const m=G.shared.mp;return !!(m&&m.gate&&m.gate(n,a,o));}catch(e){return false;}};
  const mpWho=id=>{try{return G.shared.mp.nameOf(id);}catch(e){return'Ein Mitspieler';}};
  (G.mpEvents=G.mpEvents||{})['arena:start']={fn:(x,i)=>{if(!i.mine){if(R)return;const w=canStart();if(w){G.toast(w==='x'?mpWho(i.from)+' ist in die Arena gegangen. Am Arena-Tor im Lager kannst du nachkommen.':w);return;}G.toast(mpWho(i.from)+' geht in die Arena. Du kommst mit!');}start();}};
  function start(){
    const why=canStart();if(why){if(why!=='x'){G.toast(why);G.SND.no();}return false;}
    if(mpGate('arena:start',[]))return true;
    hideInfo();
    const S=G.S,dd=D(),from=S.world;
    dd.from=from;dd.run=1;dd.runs=(dd.runs||0)+1;dd.seen=true;S.maps[idx]=true;
    if(dd.hp>0){S.hpPlus=Math.max(0,(S.hpPlus||0)-dd.hp);dd.hp=0;}
    S.hp=G.maxHp();P.stam=G.stamMax();
    const dref=baseDmg(),href=baseHp(),zt=G.ZT[WMAIN[Math.min(WMAIN.length-1,from)]]||G.ZT.N;
    leaving=true;try{G.travel(idx);}finally{leaving=false;}
    R={from,t:0,kills:0,lv:1,xp:0,need:need(1),pending:0,cardT:0,cards:{},order:[],n:0,spawnT:SPAWN_T[0],boss:0,news:0,spawned:0,
      dref,href,wxp:zt.xp,wf:wfOf(from),swings:0,dead5:0,whirls:0,booms:0,crits:0,iced:0,thorns:0,pierced:0,over:false};
    fx.length=0;booms.length=0;jokeCd=stealCd=0;wasLaugh=wasDis=false;farT=1;quitT=0;strandT=0;snap.ok=false;barSig='';
    clearAnimals();
    for(let i=0;i<3;i++)setTimeout(()=>G.beep([330,440,587][i],i===2?.4:.14,'square',.06),i*140);
    return true;
  }
  /* Rechnet die Runde ab: Münzen vom Boden, Belohnung, Bestwerte. Gibt das Ergebnis zurück */
  function settle(win,why){
    const S=G.S,dd=D(),t=Math.min(ROUND,R.t),mins=Math.floor(t/60+1e-6);
    let floor=0;const dr=G.drops;
    for(let i=dr.length-1;i>=0;i--){const q=dr[i];
      if(!q.it){floor+=q.c*G.coinMul();dr.splice(i,1);}
      else{let ok=false;try{ok=G.pickDrop(q);}catch(e){console.error('Mod-Fehler',e);}if(ok)dr.splice(i,1);}}
    if(floor>0)G.addCoins(floor);
    const coins=Math.round(COIN*R.kills*R.wf*(win?2:1)),day=new Date().toDateString(),lv=S.level;if(dd.xpDay!==day){dd.xpDay=day;dd.xpRuns=0;}dd.xpRuns=(dd.xpRuns||0)+1;const bonus=EP_CARD*(R.cards.ep||0)+Math.min(EP_STREAK_MAX,EP_STREAK*(R.bestSt||0))+EP_BOSS*(R.bossK||0);
    const xp=Math.round(XP_MIN*mins*G.xpNeed()*(1+bonus)*(dd.xpRuns>XP_DAY?XP_LATER:1));
    const first=win&&!(dd.wins>0),newT=t>(dd.best||0)+.5,newK=R.kills>(dd.kills||0);
    if(win){dd.wins=(dd.wins||0)+1;if(first)S.ap=(S.ap||0)+WIN_AP;}
    dd.best=Math.max(dd.best||0,Math.floor(t));dd.kills=Math.max(dd.kills||0,R.kills);dd.cards=Math.max(dd.cards||0,R.n);
    if(coins>0)G.addCoins(coins);
    if(xp>0)G.gainXp(xp);
    return lastRes={win,why,t,kills:R.kills,bonus:Math.round(bonus*100),streak:R.bestSt||0,late:dd.xpRuns>XP_DAY,lv:R.lv,n:R.n,cards:R.order.map(id=>[id,R.cards[id]]),coins,xp,floor:Math.round(floor),first,newT,newK,from:R.from,up:S.level-lv};
  }
  /* Karten weg, „Großes Herz“ wieder aus S.hpPlus nehmen */
  function clearRound(){
    const S=G.S,dd=D();
    if(dd.hp>0){S.hpPlus=Math.max(0,(S.hpPlus||0)-dd.hp);dd.hp=0;S.hp=Math.min(S.hp,G.maxHp());}
    R=null;fx.length=0;booms.length=0;quitT=0;barSig='';
    if(modal==='cards'){cardsEl.hidden=true;modal='';choices=[];if(G.state==='modal')G.setState('play');}
  }
  function toCamp(){
    const L=G.LAGER_SPAWN,S=G.S;
    P.x=L.x;P.z=L.z;P.y=0;P.vy=0;P.yaw=L.yaw;P.pitch=0;P.kx=P.kz=0;P.protect=Math.max(P.protect,4);
    S.hp=G.maxHp();P.stam=G.stamMax();D().run=0;
  }
  function goHome(from){
    const to=hasGate(from)?from:0;
    leaving=true;try{G.travel(to);}finally{leaving=false;}
    toCamp();
  }
  /* Ende der Runde durch Sieg oder Aufgeben (der Tod läuft über HOOK.death und HOOK.respawn) */
  function finish(win,why){
    if(!on()||(G.state!=='play'&&!(G.state==='modal'&&modal==='cards')))return false;
    R.over=true;
    const r=settle(!!win,why||(win?'sieg':'aufgabe')),from=R.from;
    clearRound();
    goHome(from);
    showResult(r);
    return true;
  }
  /* Abbruch ohne Abrechnung: jemand anderes hat die Welt gewechselt */
  function abort(){
    if(!R)return;
    R.over=true;clearRound();D().run=0;
    later.push([3.2,()=>G.toast('Die Arena-Runde wurde abgebrochen.')]);
  }
  /* Was der Kern beim Tod zur Leiche gelegt hat, kommt sofort zurück: Münzen, Schwert, Essen und die Leiste */
  function giveBack(){
    const S=G.S;let any=false;
    for(let i=S.corpses.length-1;i>=0;i--){const c=S.corpses[i];if((c.w||0)!==idx)continue;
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
    /* Essen, das noch keinen Platz in der Leiste hat */
    for(const id in S.food){if(S.hot.indexOf(id)>=0)continue;let done=false;for(let i=1;i<G.slotCount();i++)if(!S.hot[i]){S.hot[i]=id;done=true;break;}if(!done){for(let i=1;i<S.hot.length;i++)if(!S.hot[i]){S.hot[i]=id;break;}}}
    if(G.resetSig)G.resetSig();
    return any;
  }
  function clearAnimals(){try{const p=G.shared.pets;if(p&&p.animals&&p.animals.length)p.animals.length=0;}catch(e){}}

  HOOK.death.push(()=>{
    if(G.S.world!==idx)return;
    giveBack();
    const from=R?R.from:(peek().from||0);
    if(R&&!R.over){R.over=true;res=settle(false,'tod');resT=0;clearRound();G.S.hp=0;}
    back={from};
    const e=G.$('deadTxt');if(e)e.textContent='Die Runde in der Arena ist vorbei. Du hast nichts verloren: Münzen, Schwert und Essen sind noch da.';
  });
  HOOK.respawn.push(()=>{
    if(!back)return;
    const b=back;back=null;
    goHome(b.from);
    if(res)resT=.7;                        // das Ergebnis kommt, sobald man wieder im Lager steht
  });
  HOOK.world.push(i=>{
    hideInfo();fx.length=0;booms.length=0;strandT=0;
    if(i===idx)clearAnimals();
    else if(R&&!leaving)abort();
  });
  HOOK.reset.push(()=>{if(G.S.world===idx){clearAnimals();if(R)R.spawnT=Math.min(R.spawnT,.5);}});
  HOOK.start.push(()=>{
    d=null;const dd=D(),S=G.S;
    R=null;back=null;res=null;resT=0;fx.length=0;booms.length=0;later.length=0;snap.ok=false;armed=false;quitT=0;barSig='';
    cardsEl.hidden=true;resEl.hidden=true;infoEl.hidden=true;modal='';
    /* Reste einer Runde, die beim Neuladen noch lief */
    if(dd.hp>0){S.hpPlus=Math.max(0,(S.hpPlus||0)-dd.hp);dd.hp=0;S.hp=Math.min(S.hp,G.maxHp());}
    giveBack();
    if(dd.run||S.world===idx){
      if(S.sword>0&&!S.ownS.includes(S.sword))S.ownS.push(S.sword);   // lag das Schwert in der Arena am Boden, hat der Kern es schon zurückgegeben
      const to=hasGate(dd.from)?dd.from:0;
      if(S.world!==to){leaving=true;try{G.travel(to);}finally{leaving=false;}}
      toCamp();P.protect=6;
      later.push([2.5,()=>G.toast('Die Arena-Runde ist vorbei. Du bist wieder im Lager.')]);   // etwas später, sonst überdeckt sie die Meldungen vom Spielstart
    }
    promptText();bar();
  });

  HOOK.update.push(dt=>{
    if(G.state!=='play')return;
    const S=G.S;
    for(let i=0;i<later.length;i++){const l=later[i];l[0]-=dt;if(l[0]<=0){later.splice(i--,1);l[1]();}}
    if(infoT>0){infoT-=dt;if(infoT<=0||hyp(P.x-GATE.x,P.z-GATE.z)>INFO_R)hideInfo();}
    if(quitT>0){quitT-=dt;if(quitT<=0)promptText();}
    if(res&&!R){if(resT>0)resT-=dt;if(resT<=0&&S.world!==idx){showResult(res);return;}}
    for(let i=fx.length-1;i>=0;i--){fx[i].t+=dt;if(fx[i].t>=.4)fx.splice(i,1);}
    if(S.world!==idx){
      if(R)abort();
      /* einmaliger Hinweis, wenn man das Tor zum ersten Mal aus der Nähe sieht */
      hintT-=dt;
      if(hintT<=0){hintT=.5;if(!peek().seen&&hasGate(S.world)&&G.inLager(P.x,P.z)&&hyp(P.x-GATE.x,P.z-GATE.z)<7){D().seen=true;G.toast('Das ist das Arena-Tor. Dahinter kämpfst du 10 Minuten gegen immer mehr Zombies.');}}
      return;
    }
    if(!R){
      /* In der Arena ohne Runde (sollte nie vorkommen): zurück ins Lager, hier gibt es kein Portal */
      if(!back&&!res){strandT+=dt;if(strandT>1.5){strandT=0;goHome(peek().from||0);G.toast('Die Arena ist gerade geschlossen.');}}
      return;
    }
    if(R.over)return;
    /* Sicherheitsnetz: Der Spieler bleibt auf der Insel, was auch passiert */
    P.x=clamp(P.x,IN.x0,IN.x1);P.z=clamp(P.z,IN.z0,IN.z1);
    /* Runden-Level: Kartenfenster */
    if(R.pending>0){R.cardT-=dt;if(R.cardT<=0){openCards();if(G.state!=='play')return;}}
    R.t+=dt;
    /* Sieg nach 10 Minuten. Der Map-Reset des Kerns läuft genauso lang und käme im selben Schritt: Die Runde endet vorher, sonst wären die Münzen am Boden weg */
    if(R.t>=ROUND||(R.t>ROUND-3&&G.resetT-dt<=0)){R.t=Math.max(R.t,ROUND);finish(true);return;}
    /* Leiste und Schwert merken, falls der Spieler gleich stirbt */
    {const h=S.hot,sh=snap.hot;sh.length=h.length;for(let i=0;i<h.length;i++)sh[i]=h[i];snap.sel=S.sel;snap.sword=S.disarmed&&S.drop?S.drop.sword:S.sword;snap.ok=true;}
    /* Karten */
    const c=R.cards;
    if(c.dmg)MOD.pDmg*=1+C_DMG*c.dmg;
    if(c.tempo)MOD.atkSpeed*=1+C_TEMPO*c.tempo;
    if(c.lauf)MOD.pSpeed*=1+C_RUN*c.lauf;
    if(c.gold)MOD.coins*=1+c.gold;
    P.regT=0;
    {const mx=G.maxHp();if(S.hp>0&&S.hp<mx)S.hp=Math.min(mx,S.hp+mx*(REGEN0*(S.vipLv>=3?2:1)+C_REGEN*(c.heil||0))*dt);}
    if(c.ausd){const sm=G.stamMax();if(P.stam<sm)P.stam=Math.min(sm,P.stam+sm*C_STAM*c.ausd*dt);}
    if(c.magnet)magnet(dt,MAG_R[c.magnet-1]);
    for(let i=booms.length-1;i>=0;i--){booms[i].t-=dt;if(booms[i].t<=0){const b=booms[i];booms.splice(i,1);boom(b.x,b.z);}}
    /* Mannfred und Neidzombie: nicht zu oft hintereinander */
    if(jokeCd>0)jokeCd-=dt;if(stealCd>0)stealCd-=dt;
    const lg=P.laugh>0;if(lg&&!wasLaugh)jokeCd=JOKE_CD;wasLaugh=lg;if(P.laugh>LAUGH_MAX)P.laugh=LAUGH_MAX;
    if(S.disarmed&&!wasDis)stealCd=STEAL_CD;wasDis=!!S.disarmed;
    /* Zombies */
    adopt();
    farT-=dt;if(farT<=0){farT=1;regroup();}
    R.spawnT-=dt;if(R.spawnT<=0){R.spawnT=lerp(SPAWN_T,R.t);spawnGroup();}
    while(R.boss<BOSS.length&&R.t>=BOSS[R.boss].at){spawnBoss(BOSS[R.boss]);R.boss++;}
    while(R.news<NEWS.length&&R.t>=NEWS[R.news][0]){G.toast(NEWS[R.news][1]);G.beep(660,.1,'square',.04);R.news++;}
  });

  /* ================= Aufgeben ================= */
  function askQuit(){
    if(!on()||G.state!=='play')return false;
    if(quitT>0){quitT=0;return finish(false,'aufgabe');}
    quitT=QUIT_T;promptText();barSig='';
    G.toast('Wirklich aufgeben? Dann '+(G.touch?'tipp':'benutze')+' noch einmal. Die Belohnung bis hierher bekommst du.');G.SND.no();
    return false;
  }

  /* ================= Tor, Ausgangs-Stein und Hindernisse ================= */
  const IT={id:'arena',x:GATE.x,z:GATE.z,r:3.2,txt:'',tt:'',use(){useGate();}};
  const IT_EXIT={id:'arenaExit',x:STONE.x,z:STONE.z,r:2.7,txt:'',tt:'',use(){askQuit();}};
  function promptText(){
    IT.txt=armed?'Rechtsklick: Arena starten':'Rechtsklick: Arena';IT.tt=armed?'Antippen: Arena starten':'Antippen: Arena';
    IT_EXIT.txt=quitT>0?'Rechtsklick: Wirklich aufgeben':'Rechtsklick: Arena verlassen (aufgeben)';IT_EXIT.tt=quitT>0?'Antippen: Wirklich aufgeben':'Antippen: Aufgeben';
  }
  function useGate(){
    if(R||!hasGate(G.S.world))return false;
    if(!armed){showInfo();return false;}
    if(G.time-infoAt<INFO_WAIT)return false;
    return start();
  }
  HOOK.interact.push(w=>{promptText();return w===idx?[IT_EXIT]:hasGate(w)?[IT]:[];});
  HOOK.solids.push((add,world)=>{
    if(world===idx){
      /* Ringmauer: gezeichnet nur einen Block hoch, hält aber Spieler und Zombies sicher auf der Insel */
      /* Die Hindernisse reichen weit nach außen (aber nicht bis ins Lager), damit auch ein kräftiger Rückstoß niemanden hindurchschiebt */
      add(ISLE.x0-4.5,ISLE.z0-30,ISLE.x1+30,ISLE.z0+1,3.2);add(ISLE.x0-4.5,ISLE.z1-1,ISLE.x1+30,ISLE.z1+3.5,3.2);
      add(ISLE.x0-4.5,ISLE.z0-30,ISLE.x0+1,ISLE.z1+3.5,3.2);add(ISLE.x1-1,ISLE.z0-30,ISLE.x1+30,ISLE.z1+3.5,3.2);
      for(const t of TOWERS)add(t[0],t[1],t[0]+2,t[1]+2,4,{opaque:true});
      for(const p of PILLARS)add(p[0]-p[2],p[1]-p[2],p[0]+p[2],p[1]+p[2],3.6,{opaque:true});
      add(STONE.x-.5,STONE.z-.5,STONE.x+.5,STONE.z+.5,2.4);
    }else if(hasGate(world)){
      add(GATE.x-.32,GATE.z-1.52,GATE.x+.32,GATE.z-.88,4);add(GATE.x-.32,GATE.z+.88,GATE.x+.32,GATE.z+1.52,4);
    }
  });

  /* ================= Aussehen ================= */
  const C={red:hex('#e0453c'),red2:hex('#b9352f'),gold:hex('#f4c430'),steel:[.82,.85,.88],wood:hex('#5f3c1f'),dark:[.2,.18,.26],dark2:[.14,.12,.19],
    brick:[.62,.3,.26],brick2:[.52,.24,.22],slab:[.33,.3,.3],sand:[.74,.69,.55],glow:[1,.36,.12],rune:[1,.82,.25]};
  function drawGate(m){
    const x=GATE.x,z=GATE.z,st=G.T_STEIN;
    m.box(null,x-.95,0,z-1.95,x+.95,.1,z+1.95,C.slab);
    for(const s of[-1,1]){
      const zc=z+s*1.2;
      for(let y=0;y<3;y++)m.box(null,x-.32,y?y:.1,zc-.32,x+.32,y+1,zc+.32,y%2?C.brick2:C.brick,1,st);
      m.box(null,x-.4,3,zc-.4,x+.4,3.18,zc+.4,C.gold);
      /* rotes Banner mit goldenem Punkt, auf beiden Seiten */
      for(const e of[-1,1]){m.box(null,x+e*.325-.02,1.35,zc-.2,x+e*.325+.02,2.75,zc+.2,C.red);m.box(null,x+e*.34-.02,1.9,zc-.08,x+e*.34+.02,2.3,zc+.08,C.gold);}
    }
    for(let i=0;i<4;i++)m.box(null,x-.36,3.18,z-1.72+i*.86,x+.36,3.82,z-1.72+(i+1)*.86,i%2?C.brick:C.brick2,1,st);
    m.box(null,x-.42,3.82,z-1.8,x+.42,3.94,z+1.8,C.gold);
    /* gekreuzte Schwerter über dem Tor */
    for(const e of[-1,1])for(const a of[-.72,.72]){
      const mm=M.mul(M.tr(x+e*.4,4.55,z),M.rx(a));
      m.box(mm,-.03,-.35,-.07,.03,.75,.07,C.steel);m.box(mm,-.04,-.42,-.22,.04,-.35,.22,C.gold);m.box(mm,-.035,-.72,-.05,.035,-.42,.05,C.wood);}
    m.box(null,x-.12,4.42,z-.12,x+.12,4.66,z+.12,C.red);
  }
  function drawArena(m){
    const st=G.T_STEIN,h=G.hash;
    /* Ringmauer mit Zinnen */
    const wall=(x,z)=>{const v=.76+.2*h(x*3+1,z*5+2);m.box(null,x,-.3,z,x+1,1.05,z+1,[v,v,v],1,st);if((x+z)%2===0)m.box(null,x+.14,1.05,z+.14,x+.86,1.5,z+.86,[v*.88,v*.88,v*.9],1,st);};
    for(let i=0;i<ISLE.x1-ISLE.x0;i++){wall(ISLE.x0+i,ISLE.z0);wall(ISLE.x0+i,ISLE.z1-1);}
    for(let i=1;i<ISLE.z1-ISLE.z0-1;i++){wall(ISLE.x0,ISLE.z0+i);wall(ISLE.x1-1,ISLE.z0+i);}
    /* Ecktürme mit roter Fahne */
    for(const t of TOWERS){
      for(let y=0;y<3;y++)for(let i=0;i<2;i++)for(let j=0;j<2;j++){const v=.66+.2*h(t[0]+i*7+y,t[1]+j*5+y);m.box(null,t[0]+i,y?y:-.3,t[1]+j,t[0]+i+1,y+1,t[1]+j+1,[v,v,v],1,st);}
      m.box(null,t[0]-.15,3,t[1]-.15,t[0]+2.15,3.3,t[1]+2.15,C.dark);
      for(const c of[[0,0],[1.5,0],[0,1.5],[1.5,1.5]])m.box(null,t[0]+c[0],3.3,t[1]+c[1],t[0]+c[0]+.5,3.75,t[1]+c[1]+.5,C.dark2);
      m.box(null,t[0]+.94,3.3,t[1]+.94,t[0]+1.06,6.2,t[1]+1.06,C.wood);
      m.box(null,t[0]+1.06,5.2,t[1]+.97,t[0]+2.3,6.1,t[1]+1.03,C.red);m.box(null,t[0]+1.06,5.55,t[1]+.96,t[0]+2.3,5.75,t[1]+1.04,C.gold);
    }
    /* Steinsäulen */
    for(const p of PILLARS){
      const r=p[2],x=p[0],z=p[1];
      if(r>=1){for(let y=0;y<3;y++)for(let i=0;i<2;i++)for(let j=0;j<2;j++){const v=.7+.22*h(x+i*3+y*5,z+j*7+y);m.box(null,x-1+i,y?y:-.2,z-1+j,x+i,y+1,z+j,[v,v,v],1,st);}}
      else for(let y=0;y<3;y++){const v=.7+.22*h(x+y*5,z+y);m.box(null,x-r,y?y:-.2,z-r,x+r,y+1,z+r,[v,v,v],1,st);}
      m.box(null,x-r-.14,3,z-r-.14,x+r+.14,3.3,z+r+.14,C.dark);
      m.box(null,x-r+.2,3.3,z-r+.2,x+r-.2,3.55,z+r-.2,C.red2);
    }
    /* Kampfkreis aus Steinplatten um die Mitte */
    for(let i=0;i<20;i++){const a=i/20*TAU,v=.85+.15*h(i,3);m.box(M.mul(M.tr(MIDX+Math.cos(a)*7,0,MIDZ+Math.sin(a)*7),M.ry(-a)),-.3,0,-.55,.3,.05,.55,[C.sand[0]*v,C.sand[1]*v,C.sand[2]*v]);}
    for(let i=0;i<4;i++){const a=i/4*TAU+.785;m.box(M.mul(M.tr(MIDX+Math.cos(a)*2.2,0,MIDZ+Math.sin(a)*2.2),M.ry(-a)),-.5,0,-.25,.5,.05,.25,C.sand);}
    /* Ausgangs-Stein mit Fahne */
    const sx=STONE.x,sz=STONE.z;
    m.box(null,sx-.62,0,sz-.62,sx+.62,.18,sz+.62,C.slab);
    m.box(null,sx-.5,.18,sz-.5,sx+.5,1.25,sz+.5,C.dark);m.box(null,sx-.4,1.25,sz-.4,sx+.4,1.4,sz+.4,C.dark2);
    m.box(null,sx-.05,1.4,sz-.05,sx+.05,3.6,sz+.05,C.wood);
    m.box(null,sx+.05,2.85,sz-.025,sx+.95,3.5,sz+.025,[.93,.93,.9]);m.box(null,sx+.05,2.85,sz-.03,sx+.35,3.18,sz+.03,C.dark2);m.box(null,sx+.65,3.18,sz-.03,sx+.95,3.5,sz+.03,C.dark2);
  }
  HOOK.stat.push((m,w,world)=>{if(world===idx)drawArena(m);else if(hasGate(world))drawGate(m);});

  const lc=[0,0,0];
  /* Farbe, die auch nachts leuchtet */
  function lit(c,k){const L=MOD.light,q=k===undefined?1:k;lc[0]=c[0]*q/Math.max(.3,L[0]);lc[1]=c[1]*q/Math.max(.3,L[1]);lc[2]=c[2]*q/Math.max(.3,L[2]);return lc;}
  HOOK.render.push((dyn,dynT)=>{
    const t=G.time;
    if(G.S.world!==idx){
      /* glühendes Feld im Tor, darüber ein Zeichen, solange man noch nie in der Arena war */
      if(!hasGate(G.S.world)||hyp(P.x-GATE.x,P.z-GATE.z)>90)return;
      dynT.box(null,GATE.x-.05,.1,GATE.z-.88,GATE.x+.05,3.18,GATE.z+.88,lit(C.glow),.3+.12*Math.sin(t*3));
      for(let i=0;i<3;i++){const u=(t*.5+i/3)%1;dynT.box(null,GATE.x-.07,.1+u*2.9,GATE.z-.8,GATE.x+.07,.22+u*2.9,GATE.z+.8,lit(C.rune),.35*(1-u));}
      if(!peek().runs){const r=.13,mm=M.mul(M.tr(GATE.x,5.45+.08*Math.sin(t*3),GATE.z),M.mul(M.ry(t*2),M.rz(.785)));dyn.box(mm,-r,-r,-r,r,r,r,lit(C.rune));}
      return;
    }
    /* Rune auf dem Ausgangs-Stein */
    {const pu=.7+.3*Math.sin(t*2.5),c=lit(quitT>0?C.red:C.rune,pu);
      dyn.box(null,STONE.x-.22,1.4,STONE.z-.22,STONE.x+.22,1.44,STONE.z+.22,c);dyn.box(null,STONE.x-.3,.6,STONE.z+.5,STONE.x+.3,.9,STONE.z+.52,c);dyn.box(null,STONE.x-.3,.6,STONE.z-.52,STONE.x+.3,.9,STONE.z-.5,c);
      dyn.box(null,STONE.x+.5,.6,STONE.z-.3,STONE.x+.52,.9,STONE.z+.3,c);dyn.box(null,STONE.x-.52,.6,STONE.z-.3,STONE.x-.5,.9,STONE.z+.3,c);}
    /* Wirbel und Explosion */
    for(const f of fx){
      const u=f.t/.4;
      if(f.k==='w'){const n=14,r=WHIRL_R*(.35+.65*u),c=lit([.75,.92,1]);
        for(let i=0;i<n;i++){const a=i/n*TAU+u*5;dynT.box(M.mul(M.tr(f.x+Math.cos(a)*r,0,f.z+Math.sin(a)*r),M.ry(-a)),-.07,.5,-r*.2,.07,1.5,r*.2,c,.55*(1-u));}}
      else{const r=BOOM_R*(.3+.7*u),c=lit([1,.62,.15]);
        dynT.box(null,f.x-r,.05,f.z-r,f.x+r,.12,f.z+r,c,.5*(1-u));dynT.box(null,f.x-r*.6,.1,f.z-r*.6,f.x+r*.6,1.6*(1-u)+.2,f.z+r*.6,lit([1,.9,.35]),.4*(1-u));}
    }
    /* Große Gegner: eiserner Helm für den Riesen, goldene Krone für den König */
    for(const z of G.zombies){
      const b=z.arBoss;if(!b||z.dead||G.S.xmas)continue;
      const s=z.grow*b.size*(z.dying>0?Math.max(.05,z.dying/.35):1),mm=M.mul(M.tr(z.x,z.y,z.z),M.ry(z.yaw)),king=b===BOSS[BOSS.length-1],c=king?C.gold:[.42,.44,.5];
      dyn.box(mm,-.29*s,2.02*s,-.29*s,.29*s,2.12*s,.29*s,c);
      if(king){for(const q of[[-.29,-.29],[.17,-.29],[-.29,.17],[.17,.17],[-.06,.17]])dyn.box(mm,q[0]*s,2.12*s,q[1]*s,(q[0]+.12)*s,2.3*s,(q[1]+.12)*s,c);dyn.box(mm,-.04*s,2.04*s,.29*s,.04*s,2.1*s,.31*s,C.red);}
      else{dyn.box(mm,-.33*s,1.9*s,-.33*s,.33*s,2.02*s,-.2*s,c);dyn.box(mm,-.5*s,2.0*s,-.06*s,-.29*s,2.3*s,.06*s,[.9,.88,.8]);dyn.box(mm,.29*s,2.0*s,-.06*s,.5*s,2.3*s,.06*s,[.9,.88,.8]);}
    }
  });
  if(HOOK.mini)HOOK.mini.push((c,w)=>{
    if(G.S.world===idx){c.fillStyle='#4a4d52';for(const p of PILLARS)c.fillRect(w(p[0]-p[2]),w(p[1]-p[2]),Math.max(2,w(p[2]*2)),Math.max(2,w(p[2]*2)));
      for(const t of TOWERS)c.fillRect(w(t[0]),w(t[1]),Math.max(2,w(2)),Math.max(2,w(2)));c.fillStyle='#f4c430';c.fillRect(w(STONE.x)-1,w(STONE.z)-1,3,3);}
    else if(hasGate(G.S.world)){c.fillStyle='#e0453c';c.fillRect(w(GATE.x)-1,w(GATE.z)-2,3,5);}
  });

  /* ================= Anzeige ================= */
  /* Tafel der Runde (#arBar): oben in der Mitte, wo sonst Event und Mini-Boss stehen. Läuft ein Event, rutscht sie darunter.
     Erklärung am Tor (#arInfo): wie die Tafel des Zauberers. Kartenfenster und Ergebnis liegen über allem (eigene Fenster, Zustand 'modal'). */
  G.css(
    '#arBar{position:absolute;top:62px;left:calc(min(300px,42vw) + 20px);right:calc(min(300px,42vw) + 20px);display:flex;justify-content:center;z-index:-1}'+
    '@media (max-width:940px){#arBar{left:218px}}'+
    '#arBar .plate{min-width:300px;max-width:100%;padding:5px 12px 6px;font-size:15px;border-left:5px solid #e0453c}'+
    '#arBar .a1{display:flex;align-items:center;gap:12px;white-space:nowrap}'+
    '#arBar .at{font:700 20px var(--f-display);color:var(--gold);min-width:66px}'+
    '#arBar .at.end{color:#ff8a80}'+
    '#arBar .al{display:flex;align-items:center;gap:6px;flex:1}'+
    '#arBar .ax{flex:1;min-width:60px;height:10px;background:#0c100d;border:2px solid var(--line)}'+
    '#arBar .ax i{display:block;height:100%;width:0;background:#7bd3ff}'+
    '#arBar .ak{display:flex;align-items:center;gap:5px}'+
    '#arBar .az{width:12px;height:12px;background:#62b23f;border:2px solid #24481a;box-shadow:inset 3px 3px 0 -1px #0d1a09,inset -3px 3px 0 -1px #0d1a09}'+
    '#arBar .aq{pointer-events:auto;font:700 12px var(--f-body);padding:3px 8px;border-bottom-width:3px;background:var(--panel-2);color:var(--paper);border-bottom-color:#0b0f0c}'+
    '#arBar .aq.sure{background:#b9352f;color:#fff;border-bottom-color:#6e1b17}'+
    '#arBar .a2{display:flex;flex-wrap:wrap;gap:3px 5px;margin-top:4px}'+
    '#arBar .a2:empty{display:none}'+
    '.arI{position:relative;width:22px;height:22px;background:#141a16 center/16px 16px no-repeat;image-rendering:pixelated;border:1px solid #0b0f0c;flex:none}'+
    '.arI em{position:absolute;right:-3px;bottom:-4px;font:700 11px var(--f-body);font-style:normal;color:var(--paper);text-shadow:0 1px 0 #000,1px 0 0 #000,-1px 0 0 #000}'+
    'body.touch #arBar{top:36px;left:252px;right:calc(min(230px,36vw) + 8px)}'+
    'body.touch #arBar .plate{min-width:0;padding:1px 6px 3px;font-size:11px;line-height:1.25;border-width:1px 1px 1px 4px}'+
    'body.touch #arBar .a1{gap:6px}'+
    'body.touch #arBar .at{font-size:13px;min-width:40px}'+
    'body.touch #arBar .al{gap:4px}'+
    'body.touch #arBar .ax{min-width:24px;height:6px;border-width:1px}'+
    'body.touch #arBar .az{width:8px;height:8px;border-width:1px;box-shadow:none}'+
    'body.touch #arBar .aq{font-size:10px;padding:2px 6px;border-bottom-width:2px}'+
    'body.touch #arBar .a2{gap:2px 3px;margin-top:2px}'+
    'body.touch .arI{width:14px;height:14px;background-size:12px 12px}'+
    'body.touch .arI em{font-size:9px;right:-2px;bottom:-3px}'+
    'body.arena-on #reset{display:none}'+
    '#arInfo{position:absolute;left:50%;top:146px;transform:translateX(-50%);width:max-content;max-width:min(620px,64vw);padding:10px 16px;font-size:16px;line-height:1.35;text-align:center;border-color:#e0453c;z-index:6}'+
    '#arInfo b{display:block;font:700 15px var(--f-display);color:var(--gold);margin-bottom:4px}'+
    '#arInfo i{display:block;font-style:normal;color:var(--muted);font-size:14px;margin-top:5px}'+
    '#arInfo small{display:block;font-size:14px;color:var(--gold);margin-top:6px}'+
    'body.touch #arInfo{top:98px;max-width:56vw;font-size:12px;padding:5px 10px}body.touch #arInfo b{font-size:11px;margin-bottom:2px}body.touch #arInfo i{font-size:11px;margin-top:2px}body.touch #arInfo small{font-size:11px;margin-top:3px}'+
    '.arOv{position:fixed;inset:0;z-index:40;display:grid;place-items:center;padding:14px;background:rgba(10,14,11,.62);overflow:auto;touch-action:manipulation}'+
    '.arBox{background:var(--panel);border:3px solid #0b0f0c;box-shadow:inset 0 0 0 3px var(--panel-2),0 10px 0 rgba(0,0,0,.35);padding:20px 24px 22px;max-width:100%;text-align:center}'+
    '.arBox h2{color:var(--gold);font-size:24px}'+
    '.arBox .as{margin:6px 0 16px;color:var(--muted)}'+
    '.arRow{display:flex;gap:14px;justify-content:center}'+
    '.arOv .arCard{position:relative;width:210px;min-height:236px;display:flex;flex-direction:column;align-items:center;gap:8px;padding:18px 12px 12px;background:var(--panel-2);color:var(--paper);border:3px solid #0b0f0c;border-top:6px solid #e5413c;border-bottom:6px solid #0b0f0c;font:400 16px/1.25 var(--f-body);cursor:pointer;transition:opacity .25s}'+
    '.arOv .arCard.g1{border-top-color:#5aa7e8}.arOv .arCard.g2{border-top-color:#f4c430}'+
    '.arOv .arCard:hover,.arOv .arCard:focus-visible{background:#38493d;filter:none;outline:3px solid var(--gold);outline-offset:0}'+
    '.arOv .arCard:active{transform:translateY(2px)}'+
    '.arOv.wait .arCard{opacity:.55;cursor:default}'+
    '.arCard .ap{width:84px;height:84px;background:#141a16 center/64px 64px no-repeat;image-rendering:pixelated;border:3px solid #0b0f0c;flex:none}'+
    '.arCard b{font:700 15px var(--f-display);color:var(--gold)}'+
    '.arCard small{color:var(--muted);font-size:13px;margin-top:auto}'+
    '.arCard kbd{position:absolute;left:7px;top:5px;font:400 12px var(--f-display);color:var(--muted)}'+
    '.arStats{display:flex;justify-content:center;gap:10px;margin:0 0 12px}'+
    '.arStats div{background:var(--panel-2);padding:8px 16px;min-width:120px}'+
    '.arStats small{display:block;font:400 11px var(--f-display);color:var(--muted);letter-spacing:.04em}'+
    '.arStats b{font:700 24px var(--f-display);color:var(--paper)}'+
    '.arIcons{display:flex;flex-wrap:wrap;justify-content:center;gap:5px 8px;margin:0 auto 12px;max-width:520px}'+
    '.arIcons .arI{width:30px;height:30px;background-size:24px 24px}'+
    '.arRw{background:var(--panel-2);border-left:5px solid var(--gold);padding:8px 14px;margin:0 0 6px;font-size:17px;text-align:left}'+
    '.arRw b{color:var(--gold)}'+
    '.arNote{color:var(--muted);font-size:14px;margin:8px 0 14px;min-height:1px}'+
    'body.touch .arOv{padding:6px}'+
    'body.touch .arBox{padding:10px 12px 12px}'+
    'body.touch .arBox h2{font-size:17px}'+
    'body.touch .arBox .as{margin:2px 0 8px;font-size:12px}'+
    'body.touch .arRow{gap:8px}'+
    'body.touch .arOv .arCard{width:30vw;max-width:220px;min-height:0;gap:4px;padding:8px 6px 7px;font-size:13px;border-top-width:5px;border-bottom-width:4px}'+
    'body.touch .arCard .ap{width:52px;height:52px;background-size:40px 40px;border-width:2px}'+
    'body.touch .arCard b{font-size:12px}'+
    'body.touch .arCard small{font-size:11px}'+
    'body.touch .arCard kbd{display:none}'+
    'body.touch .arStats{margin-bottom:6px;gap:6px}'+
    'body.touch .arStats div{padding:3px 12px;min-width:90px}'+
    'body.touch .arStats small{font-size:9px}'+
    'body.touch .arStats b{font-size:17px}'+
    'body.touch .arIcons{margin-bottom:6px;gap:3px 6px}'+
    'body.touch .arIcons .arI{width:20px;height:20px;background-size:16px 16px}'+
    'body.touch .arRw{padding:4px 10px;font-size:13px;margin-bottom:3px}'+
    'body.touch .arNote{font-size:11px;margin:4px 0 6px}'+
    'body.touch .arBox button.big{font-size:15px;padding:7px 22px}');

  const barEl=G.hud('<div id="arBar" hidden><div class="plate"><div class="a1"><b class="at"></b><span class="al"><span class="an"></span><span class="ax"><i></i></span></span><span class="ak"><i class="az"></i><b></b></span><button type="button" class="aq" hidden>Aufgeben</button></div><div class="a2"></div></div></div>');
  const elT=barEl.querySelector('.at'),elN=barEl.querySelector('.an'),elX=barEl.querySelector('.ax i'),elK=barEl.querySelector('.ak b'),elQ=barEl.querySelector('.aq'),elI=barEl.querySelector('.a2');
  const infoEl=G.hud('<div id="arInfo" class="plate" hidden></div>');
  let barSig='',icoSig='',barTop=0,infoTop=-1;
  const icons=list=>list.map(e=>{const c=CARD[e[0]];return c?'<span class="arI" title="'+G.esc(c.name)+'" style="background-image:url('+icon(c)+')">'+(e[1]>1?'<em>'+e[1]+'</em>':'')+'</span>':'';}).join('');
  function bar(){
    if(!on()){if(barSig!=='-'){barSig='-';icoSig='';barEl.hidden=true;document.body.classList.remove('arena-on');}return;}
    const left=Math.max(0,Math.ceil(ROUND-R.t-1e-6)),tm=mmss(left),f=Math.round(clamp(R.xp/R.need,0,1)*100),tc=G.touch,free=tc||!document.pointerLockElement,q=quitT>0;
    const s=tm+'|'+R.lv+'|'+f+'|'+R.kills+'|'+tc+'|'+free+'|'+q;
    if(s!==barSig){
      if(barSig==='-'||barSig===''){barEl.hidden=false;document.body.classList.add('arena-on');}
      barSig=s;
      elT.textContent=tm;const tcN=left<=30?'at end':'at';if(elT.className!==tcN)elT.className=tcN;
      elN.textContent=(tc?'Lv ':'Runden-Level ')+R.lv;elX.style.width=f+'%';
      elK.textContent=tc?R.kills:'Besiegte '+R.kills;
      elQ.hidden=!free;elQ.textContent=q?'Wirklich?':'Aufgeben';const qc=q?'aq sure':'aq';if(elQ.className!==qc)elQ.className=qc;
    }
    const is=R.order.map(id=>id+R.cards[id]).join(',');
    if(is!==icoSig){icoSig=is;elI.innerHTML=icons(R.order.map(id=>[id,R.cards[id]]));}
    /* Platz machen für Event-Tafel und (am Handy) Meldungen, die an derselben Stelle stehen */
    let top=0;const pl=G.$('evPlate'),to=tc?G.$('toast'):null;
    if(pl&&!pl.hidden&&pl.style.visibility!=='hidden'){const r=pl.getBoundingClientRect();if(r.height>1)top=r.bottom+4;}
    if(to&&!to.hidden)top=Math.max(top,to.getBoundingClientRect().bottom+4);
    top=Math.round(top);if(top!==barTop){barTop=top;barEl.style.top=top?top+'px':'';}
  }
  elQ.addEventListener('click',e=>{e.stopPropagation();askQuit();bar();});
  elQ.addEventListener('mousedown',e=>e.stopPropagation());

  function showInfo(){
    const dd=peek(),tc=G.touch,wf=wfOf(G.S.world),per=fmt(COIN*wf);
    const body=tc?'Überlebe 10 Minuten. Es kommen immer mehr Zombies. Bei jedem Runden-Level wählst du 1 von 3 Karten. Du verlierst nichts, auch wenn du besiegt wirst.'
      :'Überlebe 10 Minuten! Es kommen immer mehr Zombies, und sie werden stärker. Besiegte Zombies bringen Runden-Level, und bei jedem wählst du eine von drei Karten. In der Arena verlierst du nichts, auch wenn du besiegt wirst.';
    const prize='Belohnung: '+per+' Münzen für jeden besiegten Zombie und XP für jede Minute. Beim Sieg gibt es doppelt so viele Münzen.';
    const best=dd.runs>0?'Beste Zeit: '+mmss(dd.best||0)+' · Meiste Besiegte: '+(dd.kills||0)+' · Siege: '+(dd.wins||0):'Du warst noch nie in der Arena.';
    infoEl.innerHTML='<b>Arena</b>'+G.esc(body)+' '+G.esc(prize)+'<i>'+G.esc(best)+'</i><small>'+(tc?'Nochmal antippen zum Starten.':'Nochmal benutzen zum Starten.')+'</small>';
    infoEl.hidden=false;armed=true;infoT=INFO_T;infoAt=G.time;infoTop=-1;placeInfo();promptText();
    G.beep(196,.25,'triangle',.05,60);
  }
  function hideInfo(){if(!infoEl.hidden)infoEl.hidden=true;infoT=0;if(armed){armed=false;promptText();}}
  function placeInfo(){
    if(infoEl.hidden)return;
    let top=0;
    for(const id of['wiz','evPlate','bossBar','tdInfo']){const e=G.$(id);if(!e||e.hidden)continue;const r=e.getBoundingClientRect();if(r.height>1)top=Math.max(top,r.bottom+6);}
    const base=G.touch?98:146;top=top>base?Math.round(top):0;
    if(top!==infoTop){infoTop=top;infoEl.style.top=top?top+'px':'';}
  }
  HOOK.hud.push(()=>{bar();placeInfo();});

  /* ---------- Kartenfenster ---------- */
  const mk=html=>{const e=document.createElement('div');e.innerHTML=html;const n=e.firstElementChild;document.body.appendChild(n);return n;};
  const cardsEl=mk('<div id="arCards" class="arOv" hidden><div class="arBox"><h2></h2><p class="as"></p><div class="arRow"></div></div></div>');
  const resEl=mk('<div id="arRes" class="arOv" hidden><div class="arBox"><h2></h2><p class="as"></p><div class="arStats"></div><div class="arIcons"></div><div class="arRws"></div><p class="arNote"></p><button type="button" class="big">Weiter</button></div></div>');
  let waitTimer=0;
  function renderCards(){
    cardsEl.querySelector('h2').textContent='Runden-Level '+(R.lv-R.pending+1)+'!';
    cardsEl.querySelector('.as').textContent='Wähle eine Karte. Sie gilt für diese Runde.'+(R.pending>1?' Danach darfst du noch '+(R.pending-1)+'-mal wählen.':'');
    cardsEl.querySelector('.arRow').innerHTML=choices.map((c,i)=>{const have=R.cards[c.id]||0;
      return '<button type="button" class="arCard g'+c.g+'" data-i="'+i+'"><kbd>'+(i+1)+'</kbd><span class="ap" style="background-image:url('+icon(c)+')"></span><b>'+G.esc(c.name)+'</b><span>'+G.esc(c.txt(have+1))+'</span><small>'+(have?'Du hast sie schon '+have+'-mal':'Neu')+'</small></button>';}).join('');
    openAt=performance.now();cardsEl.classList.add('wait');clearTimeout(waitTimer);waitTimer=setTimeout(()=>cardsEl.classList.remove('wait'),PICK_WAIT);
  }
  function openCards(){
    if(!on()||modal||G.state!=='play')return false;
    choices=draw3();if(!choices.length){R.pending=0;return false;}
    renderCards();modal='cards';cardsEl.hidden=false;
    G.setState('modal');G.SND.level();
    return true;
  }
  function choose(i,force){
    if(modal!=='cards'||!R)return false;
    if(!force&&performance.now()-openAt<PICK_WAIT)return false;
    const c=choices[i];if(!c)return false;
    give(c.id);R.pending=Math.max(0,R.pending-1);G.SND.buy();
    if(R.pending>0){choices=draw3();if(choices.length){renderCards();return true;}R.pending=0;}
    cardsEl.hidden=true;modal='';choices=[];
    G.setState('play');P.protect=Math.max(P.protect,PICK_SAFE);
    G.toast(c.name+': '+c.txt(R.cards[c.id]));
    return true;
  }
  cardsEl.addEventListener('click',e=>{const b=e.target.closest('.arCard');if(b)choose(+b.dataset.i);});

  /* ---------- Ergebnis ---------- */
  function showResult(r){
    res=null;resT=0;lastRes=r;
    if(modal||G.state!=='play'){res=r;resT=.3;return false;}        // gerade ist ein anderes Fenster offen: gleich nochmal
    const title=r.win?'Arena geschafft!':r.why==='tod'?'Du wurdest besiegt':'Runde beendet';
    const sub=r.win?'Du hast 10 Minuten überlebt. Stark!':r.why==='tod'?'Du hast nichts verloren. Münzen, Schwert und Essen sind noch da.':'Du hast aufgegeben. Die Belohnung bis hierher bekommst du.';
    resEl.querySelector('h2').textContent=title;resEl.querySelector('.as').textContent=sub;
    resEl.querySelector('.arStats').innerHTML='<div><small>Zeit</small><b>'+mmss(r.t)+'</b></div><div><small>Besiegte</small><b>'+r.kills+'</b></div><div><small>Runden-Level</small><b>'+r.lv+'</b></div>';
    resEl.querySelector('.arIcons').innerHTML=r.cards.length?icons(r.cards):'';
    let rw='<div class="arRw">Belohnung: <b>+'+fmt(r.coins)+' Münzen</b> und <b>+'+fmt(r.xp)+' XP</b>'+(r.bonus>0?' (EP-Bonus +'+r.bonus+' %, beste Killserie ohne Schaden: '+r.streak+')':'')+(r.late?'. Ab der 4. Runde am Tag gibt es nur noch ein Viertel der EP.':'')+'</div>';
    if(r.floor>0)rw+='<div class="arRw">Vom Boden eingesammelt: <b>+'+fmt(r.floor)+' Münzen</b></div>';
    if(r.first)rw+='<div class="arRw">Erster Sieg: <b>+'+WIN_AP+' Erfolgspunkte</b></div>';
    resEl.querySelector('.arRws').innerHTML=rw;
    const note=[];if(r.newT&&!r.win)note.push('Neue Bestzeit!');if(r.newK)note.push('So viele Zombies hast du noch nie besiegt!');
    if(!note.length){const dd=peek();note.push('Beste Zeit: '+mmss(dd.best||0)+' · Meiste Besiegte: '+(dd.kills||0)+' · Siege: '+(dd.wins||0));}
    resEl.querySelector('.arNote').textContent=note.join(' ');
    modal='res';resEl.hidden=false;openAt=performance.now();
    G.setState('modal');
    if(r.win)for(let i=0;i<4;i++)setTimeout(()=>G.beep([392,523,659,784][i],i===3?.5:.14,'square',.06),i*130);else G.beep(196,.3,'triangle',.05,60);
    return true;
  }
  function closeResult(force){
    if(modal!=='res')return false;
    if(!force&&performance.now()-openAt<PICK_WAIT)return false;
    const r=lastRes;
    resEl.hidden=true;modal='';
    G.setState('play');P.protect=Math.max(P.protect,2);
    if(r){
      if(r.win)G.banner('Arena geschafft!');
      G.toast((r.win?'Arena geschafft! ':'')+'+'+fmt(r.coins+r.floor)+' Münzen und +'+fmt(r.xp)+' XP');
    }
    G.save();
    return true;
  }
  resEl.querySelector('button').addEventListener('click',()=>closeResult());
  document.addEventListener('keydown',e=>{
    if(!modal||e.repeat||G.state!=='modal')return;
    if(modal==='cards'){const m=/^(?:Digit|Numpad)([1-3])$/.exec(e.code);if(m){e.preventDefault();choose(+m[1]-1);}}
    else if(e.code==='Enter'||e.code==='NumpadEnter'||e.code==='Space'){e.preventDefault();closeResult();}
  });
  /* Wird die Maus eingefangen, während ein eigenes Fenster offen ist (der Kern hatte es kurz vorher angefragt), gleich wieder freigeben */
  document.addEventListener('pointerlockchange',()=>{if(modal&&document.pointerLockElement){try{document.exitPointerLock();}catch(e){}}});

  /* ================= Erfolge ================= */
  if(G.achDef){
    G.achDef('arena3','Arena-Neuling','Überlebe 3 Minuten in der Arena',()=>peek().best>=180,1);
    G.achDef('arena7','Arena-Kämpfer','Überlebe 7 Minuten in der Arena',()=>peek().best>=420,2);
    G.achDef('arenaWin','Arena-Meister','Überlebe die ganzen 10 Minuten in der Arena',()=>peek().wins>0,4);
    G.achDef('arenaCards','Kartenhai','Sammle 15 Karten in einer Arena-Runde',()=>peek().cards>=15,2);
  }

  /* ================= Schalter für Tests und andere Mods ================= */
  Object.assign(api,{
    idx,CARDS,ZK,BOSS,MIX,GROUP,ISLE,PILLARS,STONE,GATE,
    VALUES:{ROUND,ZMAX,RING,FAR,SPAWN_T,HP_MUL,DMG_MUL,SPEED_UP,REGEN0,NIGHT_SOFT,LAUGH_MAX,COIN,WF,XP_MIN,WIN_AP,PICK_WAIT,PICK_SAFE,WHIRL_N,WHIRL_R,THORN,MAG_R,ICE,ICE_T,BOOM_N,BOOM_R,BOOM_DMG,CRIT,
      C_DMG,C_TEMPO,C_RUN,C_HEART,C_REGEN,C_LEECH,C_STAM,C_SKIN,C_SMART},
    need,
    use(){return useGate();},                              // wie ein Klick aufs Tor (erst Erklärung, dann Start)
    start(){return start();},                              // startet sofort, ohne Erklärung
    end(sieg){return finish(!!sieg);},                     // beendet die Runde: wahr = Sieg, sonst Aufgabe
    quit(){return askQuit();},                             // wie ein Klick auf den Ausgangs-Stein
    giveCard(id,n){let ok=false;for(let i=0;i<(n||1);i++)ok=give(id)||ok;return ok;},
    clearCards(){if(!R)return;const S=G.S,dd=D();if(dd.hp>0){S.hpPlus=Math.max(0,(S.hpPlus||0)-dd.hp);dd.hp=0;S.hp=Math.min(S.hp,G.maxHp());}for(const id in R.cards)delete R.cards[id];R.order.length=0;R.n=0;R.swings=0;R.dead5=0;barSig='';},
    levelUp(n){if(!on())return false;for(let i=0;i<(n||1);i++){R.lv++;R.need=need(R.lv);R.pending++;}R.cardT=0;return true;},
    pick(i){return choose(i,true);},                       // wählt eine Karte im offenen Fenster (ohne Wartezeit)
    closeResult(){return closeResult(true);},
    setTime(t){if(!R)return;R.t=clamp(+t||0,0,ROUND);R.boss=0;while(R.boss<BOSS.length&&BOSS[R.boss].at<=R.t)R.boss++;R.news=0;while(R.news<NEWS.length&&NEWS[R.news][0]<=R.t)R.news++;},   // Rundenzeit in Sekunden stellen (große Gegner und Meldungen davor entfallen)
    spawnGroup(n){return spawnGroup(n);},
    spawn(k,x,z){return R&&G.ZT[k]?put(k,x,z):null;},      // setzt einen Arena-Zombie
    spawnBoss(i){return R&&BOSS[i|0]?spawnBoss(BOSS[i|0]):null;},
    boom(x,z){return boom(x,z);},
    baseDmg,baseHp,groupSize,spawnEvery:t=>lerp(SPAWN_T,t),hpMul:t=>lerp(HP_MUL,t),dmgMul:t=>lerp(DMG_MUL,t),pickType
  });
  Object.defineProperties(api,{
    active:{get:on},
    state:{get:()=>R?(modal==='cards'?'cards':'run'):modal==='res'?'result':back?'dead':'idle'},
    round:{get:()=>R},
    cards:{get:()=>R?R.cards:{}},
    time:{get:()=>R?R.t:0},left:{get:()=>R?Math.max(0,ROUND-R.t):0},
    kills:{get:()=>R?R.kills:0},level:{get:()=>R?R.lv:0},
    from:{get:()=>R?R.from:peek().from||0},
    choosing:{get:()=>modal==='cards'},choices:{get:()=>choices.map(c=>c.id)},
    resultOpen:{get:()=>modal==='res'},result:{get:()=>lastRes},
    info:{get:()=>!infoEl.hidden},armed:{get:()=>armed},gate:{get:()=>IT},exit:{get:()=>IT_EXIT},
    data:{get:()=>D()}
  });
  G.shared.arena=api;
});
