/* Hardcore-Welt: acht Zusatz-Ideen (Vater, 21.12.: „alles rein“). Gilt nur in der Hardcore-Welt (mods/hcwelt.js).
   1. Lagerfeuer bauen (Holz von Büschen, Steine vom Boden): nachts Schutz (Zombies kommen nicht in den Lichtkreis), Apfel braten, Wasser abkochen.
      Brennt eine Zeit lang, im Regen schneller aus. Holz nachlegen geht.
   2. Krankheit: Wasser direkt aus Teich oder Fluss kann schmutzig sein, dann ist dir übel (Bauch-Effekt „übel“ aus mods/zhardcore.js),
      und ab und zu wird der Bauch schlechter. Abgekochtes Wasser (Flasche) ist sauber. Kräuter wachsen in der Welt und machen gesund.
   3. Geräusche: Rennen laut, Gehen mittel, Schleichen leise (Taste X oder Knopf). Zombies hören dich und kommen zum Geräusch.
      Ruhige Zombies sehen dich nur aus der Nähe (beim Schleichen noch näher). Kleine Laut-Anzeige.
   4. Tagebuch-Seiten in den Truhen (auch in der Höhle), die letzte Seite gibt es für den Sieg ganz unten. Lesen im Rucksack oder im Reiter „Modi“.
   5. Fallen: Stachelgrube (Schaden) und Stolperdraht (Zombie fällt hin, macht Lärm). Begrenzte Anzahl, gehen nach ein paar Mal kaputt.
   6. Wetter: klar, Regen, Hitze. Regen füllt Wasser auf (und die leere Flasche), Hitze macht schneller durstig. Zufällig, sichtbar und als Text.
      Regen-Teilchen zeichnet der Wetter-Mod (mods/weather.js, G.shared.weather): in der Hardcore-Welt stellen wir ihn auf unser Wetter
      und beim Verlassen zurück. Ohne Wetter-Mod zeichnen wir einfache eigene Tropfen.
   7. Letzte Chance: alle Körperteile schwarz, dann kriechst du 20 s. Ein Verband oder Pflaster in der Zeit rettet dich.
   8. Rekord-Tafel: Tage im aktuellen Lauf, bester Lauf mit Datum, letzte Läufe. Im Reiter „Modi“ und als Tafel im Haus.
   Haken in mods/hcwelt.js: api.beforeDie, api.onDie, api.onDrink, api.onChest und api.BUSHES. Alle Zahlen sind Vorschläge (CFG).
   Für Tests: G.shared.hcextra */
MVZ.mod('hcextra',function(G){
  'use strict';
  const {HOOK,P,M}=G,SH=G.shared,HC=SH.hcwelt;
  const err=e=>console.error('Mod-Fehler',e);
  if(!HC){console.error('Mod-Fehler','hcextra.js braucht hcwelt.js');return;}
  const hyp=Math.hypot,clamp=(v,a,b)=>v<a?a:v>b?b:v,rnd=(a,b)=>a+Math.random()*(b-a),lerp=(a,b,t)=>a+(b-a)*t;

  /* ================= Werte (alles Vorschlag) ================= */
  const CFG={
    /* 1. Lagerfeuer */
    FIRE:{wood:4,stone:3,          // kostet 4 Holz und 3 Steine
      time:180,max:300,add:60,     // brennt 3 Minuten, Holz nachlegen +1 Minute, höchstens 5 Minuten
      rain:2.5,                    // im Regen brennt es 2,5-mal so schnell ab
      safe:6,                      // so nah kommen Zombies nicht heran (Lichtkreis), und wer drin ist, wird nicht angegriffen
      light:11,                    // so weit leuchtet es nachts
      n:2},                        // höchstens 2 Feuer gleichzeitig
    BRAT:{food:12,stam:4},         // Bratapfel: +12 Essen, +4 Ausdauer (roher Apfel: +5 Essen)
    BOTTLE:40,                     // Flasche trinken: +40 % Wasser
    /* Sammeln */
    WOOD:{n:2,regrow:120},STONE:{n:2,regrow:150},HERB:{n:1,regrow:120},
    STRING:2,                      // jede Truhe hat 2 Schnüre (für den Stolperdraht)
    /* 2. Krankheit */
    DIRTY:.35,                     // so oft ist Wasser aus Teich oder Fluss schmutzig
    SICK_HIT:90,                   // krank: alle 90 s wird der Bauch eine Stufe schlechter
    /* 3. Geräusche (Lautstärke 0 still, 1 leise, 2 mittel, 3 laut; Idee aus mods/zombiehunt.js) */
    HEAR:[0,4,12,24],              // so weit hören Zombies das (Blöcke)
    GAP:[0,1.4,.9,.45],            // so oft macht es ein Geräusch (s), wie in zombiehunt.js
    SEE:10,SEE_SNEAK:5,            // so nah sieht dich ein ruhiger Zombie (beim Schleichen nur 5)
    SNEAK:.5,                      // Schleichen: halbes Tempo
    WANDER:.4,GO:.8,               // Tempo ruhiger Zombies: herumlaufen, zum Geräusch gehen
    /* 5. Fallen */
    PIT:{wood:3,stone:2,dmg:60,uses:5,r:.95,cd:1.5},   // Stachelgrube: 60 Schaden, hält 5 Treffer
    WIRE:{wood:2,string:1,stun:2.5,uses:3,len:2.4},     // Stolperdraht: Zombie liegt 2,5 s, macht Lärm, hält 3-mal
    TRAPS:6,                       // höchstens 6 Fallen gleichzeitig
    /* 6. Wetter */
    WX:{klar:{w:5,t:[90,180]},regen:{w:3,t:[60,120]},hitze:{w:2,t:[60,120]}},   // Gewicht und Dauer (s)
    RAIN_WATER:.3,                 // draußen im Regen: +0,3 % Wasser pro Sekunde
    RAIN_BOTTLE:15,                // nach 15 s Regen ist die leere Flasche voll (sauber)
    HEAT:1.8,HEAT_IDLE:.03,        // Hitze: Wasser geht 1,8-mal so schnell weg, im Stehen 0,03 % pro Sekunde
    /* 7. Letzte Chance */
    CRAWL:{t:20,speed:.22,eye:-1.05},
    LEAVE:{r:14,speed:1.1,grace:3},       // Vorschlag (Vater 22.12.): wer am Boden liegt, den lassen die Zombies in Ruhe. Sie gehen bis 14 Blöcke weg, nach dem Aufstehen noch 3 s Ruhe
    /* 8. Rekord-Tafel */
    RUNS:5                         // so viele letzte Läufe zeigt die Tafel
  };
  const WXK={klar:'sonnig',regen:'regen',hitze:'sehrsonnig'};   // Arten im Wetter-Mod
  const WXN={klar:'klar',regen:'Regen',hitze:'Hitze'};
  const FL_TXT=['leer','schmutziges Wasser','sauberes Wasser'];

  /* ================= Tagebuch (eigene kleine Geschichte) ================= */
  const PAGES=[
    {t:'Tag 1',p:'Ich heiße Ilka und zeichne Karten. Das Haus hier war leer, als ich ankam. Auf dem Tisch lag ein Zettel: „Pass auf deinen Körper auf.“ Ich habe gelacht. Jetzt ist es dunkel, und draußen schlurft etwas ums Haus. Ich lache nicht mehr.'},
    {t:'Tag 3',p:'Die Zombies kommen, wenn es dunkel wird. In der Sonne zerfallen sie zu Asche. Und sie haben gute Ohren! Wer rennt, wird gehört. Wer schleicht, kommt durch. Ein Feuer mögen sie gar nicht.'},
    {t:'Tag 6',p:'Dummer Fehler: Ich habe direkt aus dem Teich getrunken. Mir war den ganzen Tag übel. Die kleinen Kräuter mit den weißen Blüten haben geholfen. Ab jetzt koche ich mein Wasser am Feuer ab.'},
    {t:'Tag 9',p:'Im Wald stehen Truhen. Jemand hat sie für uns versteckt. Aber wer? Heute habe ich Fußspuren gefunden. Große Fußspuren. Sie führen zur Felswand unten rechts.'},
    {t:'Tag 12',p:'Ein Brief lag in einer Truhe: „Hallo, komm doch in die Höhle!“ Keine Unterschrift. Ich glaube, es ist der Unbekannte. Er will wissen, ob jemand stark genug ist.'},
    {t:'Tag 13',p:'Ich bin in der Höhle. Eine Wache steht in einem Käfig. Sie kommt erst heraus, wenn alle anderen Zombies besiegt sind. Fast so, als hätte sich jemand ein Spiel ausgedacht.'},
    {t:'Tag 14',p:'Weiter unten ist Lava, so heiß, dass meine Füße brennen. Die Zombies dort sind langsam. Und ganz unten wartet einer mit einem Totenkopf. Ich habe nur noch zwei Pflaster.'},
    {t:'Die letzte Seite',p:'Ich bin umgekehrt und nach Hause gelaufen. Aber du, der diese Seite liest: Du hast ihn besiegt! Er kommt alle paar Tage zurück. Bleib mutig und pass auf deinen Körper auf. Deine Ilka.'}];
  const PAGE_OF={T1:0,T2:1,T3:2,T5:3,T4:4,TE1:5,TE2:6};       // die Seite 8 gibt es für den Sieg ganz unten (UG3)
  const PAGE_WHERE=['Truhe T1','Truhe T2','Truhe T3','Truhe T5','Truhe T4','Truhe TE1 in der Höhle','Truhe TE2 in der Höhle','Besiege den Gegner ganz unten in der Höhle'];

  /* ================= Daten ================= */
  let dc=null;
  function D(){const m=G.S.mods;if(dc&&m&&m.hcextra===dc)return dc;dc=G.data('hcextra',{pages:{},runs:[],best:null});
    if(!dc.pages||typeof dc.pages!=='object')dc.pages={};if(!Array.isArray(dc.runs))dc.runs=[];return dc;}
  /* Sachen des aktuellen Laufs hängen am Lauf von hcwelt.js (run.hx). Stirbst du, ist alles weg (neuer Lauf) */
  const XDEF={holz:0,stein:0,kraut:0,schnur:0,brat:0,fl:0,sick:0,sickT:0,rainT:0,fires:null,traps:null,res:null,wx:null};
  function X(){const r=HC.run();let x=r.hx;if(!x||typeof x!=='object')x=r.hx={};
    for(const k in XDEF)if(!(k in x))x[k]=XDEF[k];
    if(!Array.isArray(x.fires))x.fires=[];if(!Array.isArray(x.traps))x.traps=[];if(!x.res||typeof x.res!=='object')x.res={};
    if(!x.wx||!CFG.WX[x.wx.k])x.wx={k:'klar',t:rnd(CFG.WX.klar.t[0],CFG.WX.klar.t[1])};
    return x;}
  const inW=()=>{try{return HC.inWorld();}catch(e){return false;}};
  const K=()=>SH.koerper||null;
  const q=()=>HC.quick?HC.CFG.QUICK:1;
  const say=t=>{try{G.toast(t);}catch(e){}};
  const beep=(...a)=>{try{G.beep(...a);}catch(e){}};
  const remotes=()=>!!(G.NET&&G.NET.remotes&&G.NET.remotes.length);
  const guest=()=>{try{return HC.guestHere();}catch(e){return false;}};
  const inShop=(x,z)=>{const s=HC.SHOP;return x>s.x0&&x<s.x1&&z>s.z0&&z<s.z1;};
  const outside=()=>!HC.inCave(P.x,P.z)&&!HC.inHouse(P.x,P.z)&&!inShop(P.x,P.z)&&!(HC.shade&&HC.shade(P.x,P.z));   /* hcmehr3: HC.shade = unter Dach in den verlassenen Orten */
  const runIn=()=>!!(G.keys.ShiftLeft||G.keys.ShiftRight||(MVZ.joy&&MVZ.joy.run));
  const today=()=>{const t=new Date();return t.getDate()+'.'+(t.getMonth()+1)+'.'+t.getFullYear();};
  const mmss=s=>{s=Math.max(0,Math.ceil(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};

  /* ================= Fundstellen: Büsche (Holz), Steine, Kräuter ================= */
  const tileM=(x,z)=>{const row=HC.MAP[Math.floor(z/4)];return row?row[Math.floor(x/4)]:'';};
  function spotOk(x,z,taken){
    const t=tileM(x,z);if(t!=='G'&&t!=='F'&&t!=='N')return false;if(x<4||z<4||x>HC.MAPW*HC.TL-4||z>HC.MAPH*HC.TL-4||HC.inCave(x,z))return false;   /* bigmap: ganze Karte, auch Schnee (G.WX gilt erst in der Welt) */
    for(const r of HC.ROAD)if(x>r[0]-1.6&&x<r[2]+1.6&&z>r[1]-1.6&&z<r[3]+1.6)return false;
    const H=HC.HOUSE,S=HC.SHOP;if(x>H.x0-2&&x<H.x1+2&&z>H.z0-2&&z<H.z1+4)return false;if(x>S.x0-2&&x<S.x1+4&&z>S.z0-2&&z<S.z1+2)return false;
    for(const l of[HC.TREES,HC.FTREES,HC.BUSHES||[],taken])for(const p of l)if(hyp(p[0]-x,p[1]-z)<2.6)return false;
    for(const c of HC.CHESTS)if(hyp(c.x-x,c.z-z)<3)return false;
    for(let a=0;a<8;a++)if(tileM(x+Math.cos(a*.785)*2,z+Math.sin(a*.785)*2)==='W')return false;
    return true;}
  function place(list,taken){const out=[];for(const p of list){let got=null;
    for(let k=0;k<14&&!got;k++){const a=k*2.1,d=k?1+k*.45:0,x=p[0]+Math.cos(a)*d,z=p[1]+Math.sin(a)*d;if(spotOk(x,z,taken.concat(out)))got=[+x.toFixed(1),+z.toFixed(1)];}
    if(got)out.push(got);}return out;}
  /* bigmap: alte Stellen um die Heimat verschoben (Reihenfolge bleibt wegen Spielstand), dazu neue Stellen in den neuen Gegenden */
  const SHF=l=>l.map(p=>[p[0]+(HC.OX||0),p[1]+(HC.OZ||0)]); /* bigmap */
  const STONES=place(SHF([[18,46],[26,58],[40,22],[50,72],[66,14],[72,54],[88,30],[96,48],[110,22],[118,44],[36,64],[14,66],[60,28]]).concat([[300,220],[250,300],[340,470],[520,214],[640,300],[700,420],[880,520],[520,700],[380,880],[180,700],[560,160],[650,118],[470,140],[720,200],[150,380],[900,700]]),[]); /* bigmap */
  const HERBS=place(SHF([[20,36],[24,52],[32,16],[44,52],[56,36],[62,64],[80,26],[92,56],[104,74],[116,30],[10,42],[28,74]]).concat([[260,760],[200,820],[300,860],[320,600],[160,600],[700,600],[860,860],[600,900],[360,500],[880,420]]),STONES); /* bigmap */
  const BUSH=HC.BUSHES||[];
  const RES={b:{list:BUSH,key:'holz',c:CFG.WOOD,name:'Holz',none:'Hier sind gerade keine Äste mehr. Sie wachsen nach.'},
    s:{list:STONES,key:'stein',c:CFG.STONE,name:'Steine',none:'Hier liegen gerade keine Steine mehr.'},
    k:{list:HERBS,key:'kraut',c:CFG.HERB,name:'Kräuter',none:'Die Kräuter wachsen gerade nach.'}};
  const resReady=(k,i)=>!((X().res[k+i]||0)>HC.run().age);
  function gather(k,i){
    if(!inW()||G.state!=='play')return false;const R=RES[k],x=X(),p=R.list[i];if(!p)return false;
    if(!resReady(k,i)){say(R.none);return false;}
    x.res[k+i]=HC.run().age+R.c.regrow;x[R.key]+=R.c.n;
    G.floatText(p[0],1.6,p[1],'+'+R.c.n+' '+(k==='k'&&R.c.n===1?'Kraut':R.name),'gain');beep(k==='s'?260:520,.08,'triangle',.04,k==='s'?-60:120);
    panelT=0;return true;}

  /* ================= Zustand ================= */
  let sneak=false,crawlT=0,heartT=0,noiseT=0,lvNow=0,loudT=0,panelT=0,bossT=0,lastDay=0,sickWarn=0;
  let FIRES=[],trapHit=false;                                  // Feuer des Laufs (für die Zombie-Prüfung pro Bild)
  const IT={fires:[]};

  /* ================= Bauen ================= */
  const COST={feuer:{holz:CFG.FIRE.wood,stein:CFG.FIRE.stone},grube:{holz:CFG.PIT.wood,stein:CFG.PIT.stone},draht:{holz:CFG.WIRE.wood,schnur:CFG.WIRE.string}};
  const BNAME={feuer:'Lagerfeuer',grube:'Stachelgrube',draht:'Stolperdraht'};
  const MATN={holz:'Holz',stein:'Steine',schnur:'Schnur',kraut:'Kräuter'};
  const costTxt=k=>Object.keys(COST[k]).map(m=>COST[k][m]+' '+MATN[m]).join(', ');
  function why(kind){
    if(!inW())return 'Das geht nur in der Hardcore-Welt.';
    const x=X(),c=COST[kind];if(!c)return '?';
    for(const m in c)if(x[m]<c[m])return 'Dir fehlt '+MATN[m]+': du brauchst '+costTxt(kind)+'.';
    if(kind==='feuer'){if(x.fires.length>=CFG.FIRE.n)return 'Es brennen schon '+CFG.FIRE.n+' Feuer.';if(HC.inCave(P.x,P.z))return 'In der Höhle geht kein Feuer, da ist zu wenig Luft.';}
    else if(x.traps.length>=CFG.TRAPS)return 'Du hast schon '+CFG.TRAPS+' Fallen gebaut. Erst muss eine kaputt gehen.';
    if(HC.inHouse(P.x,P.z)||inShop(P.x,P.z))return 'Drinnen geht das nicht. Geh nach draußen.';
    return '';}
  function spotFor(kind){
    const fx=Math.sin(P.yaw),fz=-Math.cos(P.yaw);
    for(const d of[2.2,1.6,2.8,1.2]){const x=P.x+fx*d,z=P.z+fz*d;if(placeOk(kind,x,z))return[x,z];}
    return null;}
  function placeOk(kind,x,z){
    const t=G.tileAt(x,z);if(!(t==='G'||t==='F'||t==='N'||(t==='C'&&kind!=='feuer')))return false;   /* bigmap: auch im Schnee */
    if(HC.inHouse(x,z)||inShop(x,z))return false;if(kind==='feuer'&&HC.inCave(x,z))return false;
    const p={x,y:0,z};G.collide(p,kind==='feuer'?1.05:.5,true);if(hyp(p.x-x,p.z-z)>.05)return false;
    const x0=X();for(const f of x0.fires)if(hyp(f.x-x,f.z-z)<(kind==='feuer'?4:1.8))return false;
    for(const tr of x0.traps)if(hyp(tr.x-x,tr.z-z)<1.6)return false;
    return true;}
  function build(kind){
    const w=why(kind);if(w){say(w);try{G.SND.no();}catch(e){}return w;}
    const sp=spotFor(kind);if(!sp){const m='Hier ist kein Platz. Stell dich auf freie Wiese.';say(m);try{G.SND.no();}catch(e){}return m;}
    const x=X();for(const m in COST[kind])x[m]-=COST[kind][m];
    const [px,pz]=sp,o={x:+px.toFixed(2),z:+pz.toFixed(2)};
    if(kind==='feuer'){o.t=CFG.FIRE.time;x.fires.push(o);syncFireIt();say('Das Feuer brennt! Zombies kommen nicht in den Lichtkreis. Antippen zum Kochen.');beep(200,.4,'sawtooth',.03,300);}
    else{o.k=kind;o.n=kind==='grube'?CFG.PIT.uses:CFG.WIRE.uses;if(kind==='draht')o.a=+P.yaw.toFixed(3);x.traps.push(o);
      say(kind==='grube'?'Stachelgrube gebaut. Lock die Zombies hinein!':'Stolperdraht gespannt. Zombies fallen hin, aber es wird laut!');beep(330,.12,'square',.03,-80);}
    G.puff(px,.4,pz,kind==='feuer'?[1,.6,.2]:[.55,.4,.25],12);
    panelT=0;G.save();return '';}
  function syncFireIt(){const f=X().fires;IT.fires.forEach((it,i)=>{const o=f[i];if(o){it.x=o.x;it.z=o.z;it.r=2.8;it.fi=i;}else{it.x=it.z=-99;it.r=-1;}});FIRES=f;}

  /* ================= Benutzen ================= */
  const nearWater=()=>{for(let a=0;a<12;a++){const an=a/12*6.283;for(const d of[1,1.8,2.6])if(G.tileAt(P.x+Math.sin(an)*d,P.z-Math.cos(an)*d)==='W')return true;}return !!P.inWater;};
  function makeSick(where){const x=X();if(x.sick)return;x.sick=1;x.sickT=0;
    say('Igitt, das Wasser '+(where||'')+'war schmutzig! Dir ist übel. Kräuter machen dich wieder gesund.');beep(150,.3,'triangle',.05,-60);
    try{const k=K();if(k)k.E.sick=Math.max(k.E.sick,3);}catch(e){}panelT=0;}
  function act(id){
    if(!inW())return 'Das geht nur in der Hardcore-Welt.';
    const x=X(),r=HC.run(),MX=HC.CFG.MAX;
    if(id==='fill'){if(x.fl>0)return 'Deine Flasche ist schon voll.';if(!nearWater())return 'Geh dafür ans Wasser (Teich oder Fluss).';x.fl=1;beep(420,.15,'sine',.04,-200);return 'Flasche gefüllt. Das Wasser ist schmutzig. Koch es am Feuer ab!';}
    if(id==='drink'){if(!x.fl)return 'Deine Flasche ist leer.';if(r.water>=MX.water-.5)return 'Du hast keinen Durst.';
      const dirty=x.fl===1;x.fl=0;r.water=Math.min(MX.water,r.water+CFG.BOTTLE);G.floatText(P.x,P.y+1.9,P.z,'+'+CFG.BOTTLE+' % Wasser','gain');beep(380,.12,'sine',.05,-160);
      if(dirty&&Math.random()<CFG.DIRTY){makeSick('in der Flasche ');return 'Das Wasser war schmutzig. Dir ist übel!';}
      return dirty?'Glück gehabt, das schmutzige Wasser war diesmal gut.':'Sauberes Wasser. Lecker!';}
    if(id==='herb'){if(!(x.kraut>0))return 'Du hast keine Kräuter. Sie wachsen auf der Wiese (weiße Blüten).';
      if(!x.sick)return 'Du bist nicht krank. Heb die Kräuter lieber auf.';
      x.kraut--;x.sick=0;x.sickT=0;try{const k=K();if(k)k.E.sick=0;}catch(e){}G.floatText(P.x,P.y+1.9,P.z,'Wieder gesund!','gain');beep(660,.12,'triangle',.05);setTimeout(()=>beep(880,.16,'triangle',.05),120);
      return 'Die Kräuter helfen. Du bist wieder gesund!';}
    if(id==='brat'){if(!(x.brat>0))return 'Du hast keinen Bratapfel. Brat einen Apfel am Feuer.';
      try{const k=K();if(k&&k.canEat&&!k.canEat())return 'Dir ist zu übel. Du kannst gerade nichts essen.';}catch(e){}
      if(r.food>=MX.food-.5)return 'Du bist satt.';
      x.brat--;r.food=Math.min(MX.food,r.food+CFG.BRAT.food);r.stam=Math.min(MX.stam,r.stam+CFG.BRAT.stam);try{const k=K();if(k&&k.eat)k.eat();}catch(e){}
      G.floatText(P.x,P.y+1.9,P.z,'Bratapfel: +'+CFG.BRAT.food+' Essen','gain');try{G.SND.eat();}catch(e){}return 'Mmh, ein warmer Bratapfel!';}
    return '';}
  /* Am Feuer */
  function nearFire(){let b=null,bd=3.2;for(const f of X().fires){const d=hyp(f.x-P.x,f.z-P.z);if(d<bd){bd=d;b=f;}}return b;}
  function cook(id,f){
    const x=X(),r=HC.run();f=f||nearFire();if(!f)return 'Dafür musst du am Feuer stehen.';
    if(id==='apple'){if(!(r.items.apfel>0))return 'Du hast keinen Apfel. Pflück einen am Baum.';r.items.apfel--;x.brat++;G.puff(f.x,.8,f.z,[1,.7,.3],8);beep(300,.2,'sawtooth',.02,200);return 'Bratapfel fertig! Er macht satter als ein roher Apfel.';}
    if(id==='boil'){if(x.fl===0)return 'Deine Flasche ist leer. Füll sie am Teich oder am Fluss.';if(x.fl===2)return 'Das Wasser ist schon sauber.';x.fl=2;G.puff(f.x,1.2,f.z,[.9,.9,.95],10);beep(500,.3,'sine',.03,300);return 'Das Wasser hat gekocht. Jetzt ist es sauber.';}
    if(id==='wood'){if(!(x.holz>0))return 'Du hast kein Holz.';if(f.t>=CFG.FIRE.max-1)return 'Das Feuer ist schon groß genug.';x.holz--;f.t=Math.min(CFG.FIRE.max,f.t+CFG.FIRE.add);G.puff(f.x,.8,f.z,[1,.6,.2],10);return 'Holz nachgelegt. Das Feuer brennt länger.';}
    return '';}

  /* ================= Fenster (eigenes, wie das der Hardcore-Welt) ================= */
  G.css(`
#hxBox{position:fixed;inset:0;z-index:9001;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:8px}
#hxBox[hidden]{display:none}
#hxBox .bx{width:min(600px,94vw);max-height:92vh;overflow:auto;background:#241c1c;color:#f1e6d6;border:4px solid #6b2a24;box-shadow:0 0 0 3px #0b0b0b,0 10px 30px rgba(0,0,0,.6);padding:14px 20px;font-size:16px;line-height:1.4;text-align:left}
#hxBox.page .bx{background:#ecdfc2;color:#2c2014;border-color:#5a4020}
#hxBox h3{margin:0 0 8px;font:700 16px/1.2 var(--f-display);color:#ff8a6a}
#hxBox.page h3{color:#6b3a10}
#hxBox p{margin:0 0 8px}
#hxBox .msg{background:#3a2a12;border:2px solid #000;padding:4px 8px;margin-bottom:8px;color:#ffe27a;font-weight:600}
#hxBox.page .msg{background:#d8c59a;color:#3a2a10}
#hxBox .ch{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:8px}
#hxBox .ch span{background:rgba(255,255,255,.08);border:2px solid #111;padding:2px 8px;font-weight:600;font-size:14px}
#hxBox .ch span b{color:#ffd23a}
#hxBox .gp{font:700 12px var(--f-display);color:#ffb08a;margin:8px 0 4px;letter-spacing:.05em}
#hxBox .rw{display:flex;align-items:center;gap:10px;background:rgba(255,255,255,.06);border:2px solid #111;padding:4px 8px;margin-bottom:4px}
#hxBox .rw b{flex:1}#hxBox .rw small{display:block;font-weight:400;opacity:.8;font-size:13px}
#hxBox button{min-width:120px;min-height:40px;font:700 14px var(--f-display);background:#8a2a1c;color:#fff;border:3px solid #111;cursor:pointer}
#hxBox .rw button{min-width:96px;min-height:36px;font-size:13px}
#hxBox button.alt{background:#4a4a4a}#hxBox button[disabled]{opacity:.4;cursor:default}
#hxBox .bt{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:8px}
#hxBox .pg{font-size:18px;line-height:1.5;font-family:Georgia,serif;font-style:italic;min-height:110px}
#hxBox table{width:100%;border-collapse:collapse;margin:4px 0 8px;font-size:15px}#hxBox td{border-bottom:1px solid #5a3a30;padding:3px 4px}
#hxBox .big{font:700 22px var(--f-display);color:#ffd23a}
body.touch #hxBox .bx{padding:8px 12px;font-size:13px;line-height:1.3;max-height:96vh}body.touch #hxBox h3{font-size:13px;margin-bottom:5px}
body.touch #hxBox .rw{padding:2px 6px}body.touch #hxBox .rw small{font-size:11px}body.touch #hxBox .ch span{font-size:12px}
body.touch #hxBox button{min-height:36px;min-width:96px;font-size:12px}body.touch #hxBox .rw button{min-height:32px;min-width:80px}
body.touch #hxBox .pg{font-size:15px;min-height:80px}body.touch #hxBox .grid{display:grid;grid-template-columns:1fr 1fr;gap:0 6px}
body.touch #hxBox .rw{gap:6px;margin-bottom:3px}body.touch #hxBox .rw b{font-size:12px;line-height:1.15}body.touch #hxBox .rw small{font-size:10px;line-height:1.15}
body.touch #hxBox .rw button{min-height:30px;min-width:66px;font-size:11px;padding:0 4px}body.touch #hxBox .gp{margin:4px 0 3px;font-size:10px}
body.touch #hxBox .ch{gap:3px;margin-bottom:4px}body.touch #hxBox .ch span{padding:1px 5px;font-size:11px}body.touch #hxBox .hint{display:none}body.touch #hxBox .bt{margin-top:4px}
`);
  let bx=null,bxOpen=false,bxFrom=false,acts=[],view=null,bxMsg='';
  function root(){if(bx)return bx;bx=document.createElement('div');bx.id='hxBox';bx.hidden=true;bx.innerHTML='<div class="bx"></div>';document.body.appendChild(bx);
    const stop=e=>e.stopPropagation();for(const ev of['mousedown','mouseup','touchstart','touchend','touchmove','pointerdown','pointerup','contextmenu','wheel'])bx.addEventListener(ev,stop);
    bx.addEventListener('click',e=>{e.stopPropagation();const b=e.target.closest('button');if(!b||b.disabled)return;e.preventDefault();const a=acts[+b.dataset.x];if(!a)return;
      if(a.close){closeBox();}if(a.fn){try{const m=a.fn();if(typeof m==='string')bxMsg=m;}catch(er){err(er);}}if(!a.close&&bxOpen)draw();});
    return bx;}
  function draw(){acts=[];const A=(t,fn,o)=>{o=o||{};acts.push({fn,close:!!o.close});return '<button type="button" data-x="'+(acts.length-1)+'"'+(o.dis?' disabled':'')+(o.alt?' class="alt"':'')+'>'+G.esc(t)+'</button>';};
    let v;try{v=view(A);}catch(e){err(e);v={title:'Fehler',html:'',foot:A('Fertig',null,{close:true})};}
    const e=root();e.className=v.cls||'';
    e.querySelector('.bx').innerHTML='<h3>'+G.esc(v.title)+'</h3>'+(bxMsg?'<div class="msg">'+G.esc(bxMsg)+'</div>':'')+v.html+'<div class="bt">'+v.foot+'</div>';}
  function open(fn,msg){if(HC.boxOpen)return false;view=fn;bxMsg=msg||'';root();draw();
    if(!bxOpen){bxFrom=G.state==='play';if(bxFrom)G.setState('modal');}bx.hidden=false;bxOpen=true;return true;}
  function closeBox(){if(!bx||!bxOpen)return;bx.hidden=true;bxOpen=false;if(bxFrom&&G.state==='modal')G.setState('play');bxFrom=false;panelT=0;}
  /* Rucksack */
  const PACKX=[],FIREX=[],xtra=(L,A,row,o)=>{let h='';for(const f of L)try{h+=f(A,row,o)||'';}catch(e){err(e);}return h;};   // Haken: addPack, addFire
  function vPack(A){
    const x=X(),r=HC.run(),n=Object.keys(D().pages).length;
    let h='<div class="ch"><span>Holz <b>'+x.holz+'</b></span><span>Steine <b>'+x.stein+'</b></span><span>Kräuter <b>'+x.kraut+'</b></span><span>Schnur <b>'+x.schnur+'</b></span>'+
      '<span>Äpfel <b>'+r.items.apfel+'</b></span><span>Bratäpfel <b>'+x.brat+'</b></span><span>Flasche: <b>'+FL_TXT[x.fl]+'</b></span>'+(x.sick?'<span style="color:#9be36a">Du bist krank</span>':'')+'</div>';
    const row=(name,small,btn)=>'<div class="rw"><b>'+G.esc(name)+'<small>'+G.esc(small)+'</small></b>'+btn+'</div>';
    h+='<div class="gp">BAUEN (vor dir auf den Boden)</div><div class="grid">';
    h+=row('Lagerfeuer',costTxt('feuer')+'. Schutz in der Nacht, kochen.',A('Bauen',()=>build('feuer'),{dis:!!why('feuer'),close:true}));
    h+=row('Stachelgrube',costTxt('grube')+'. '+CFG.PIT.dmg+' Schaden, hält '+CFG.PIT.uses+'-mal.',A('Bauen',()=>build('grube'),{dis:!!why('grube'),close:true}));
    h+=row('Stolperdraht',costTxt('draht')+'. Zombies fallen hin. Laut!',A('Bauen',()=>build('draht'),{dis:!!why('draht'),close:true}));
    h+='</div><div class="gp">BENUTZEN</div><div class="grid">';
    h+=row('Flasche trinken','+'+CFG.BOTTLE+' % Wasser. Schmutziges Wasser kann krank machen.',A('Trinken',()=>act('drink'),{dis:!x.fl}));
    h+=row('Flasche füllen','Am Teich oder am Fluss.',A('Füllen',()=>act('fill'),{dis:x.fl>0}));
    h+=row('Kräuter essen','Machen dich gesund, wenn du krank bist.',A('Essen',()=>act('herb'),{dis:!(x.kraut>0)}));
    h+=row('Bratapfel essen','+'+CFG.BRAT.food+' Essen, +'+CFG.BRAT.stam+' Ausdauer.',A('Essen',()=>act('brat'),{dis:!(x.brat>0)}));
    h+=xtra(PACKX,A,row);   // weitere Einträge (mods/hcmehr2.js)
    h+='</div><p class="hint"><small>Holz: an Büschen. Steine: graue Haufen. Kräuter: weiße Blüten. Schnur: in Truhen.</small></p>';
    return{title:'Rucksack',html:h,foot:A('Tagebuch ('+n+'/'+PAGES.length+')',()=>openDiary())+A('Rekorde',()=>openRec())+A('Fertig',null,{close:true,alt:true})};}
  function openPack(){if(!inW())return false;return open(vPack);}
  /* Feuer */
  function fireBox(i){const f=X().fires[i];if(!f)return;
    open(A=>{const x=X(),r=HC.run(),g=X().fires.indexOf(f)>=0;
      if(!g)return{title:'Lagerfeuer',html:'<p>Das Feuer ist aus.</p>',foot:A('Fertig',null,{close:true})};
      const row=(name,small,btn)=>'<div class="rw"><b>'+G.esc(name)+'<small>'+G.esc(small)+'</small></b>'+btn+'</div>';
      let h='<p>Das Feuer brennt noch <b>'+mmss(f.t)+'</b>.'+(x.wx.k==='regen'?' Im Regen geht es schneller aus!':'')+'</p>';
      h+=row('Apfel braten','Du hast '+r.items.apfel+(r.items.apfel===1?' Apfel':' Äpfel')+'. Ein Bratapfel gibt +'+CFG.BRAT.food+' Essen.',A('Braten',()=>cook('apple',f),{dis:!(r.items.apfel>0)}));
      h+=row('Wasser abkochen','Flasche: '+FL_TXT[x.fl]+'. Abgekochtes Wasser ist sauber.',A('Abkochen',()=>cook('boil',f),{dis:x.fl!==1}));
      h+=row('Holz nachlegen','1 Holz: +'+Math.round(CFG.FIRE.add/60)+' Minute. Du hast '+x.holz+' Holz.',A('Nachlegen',()=>cook('wood',f),{dis:!(x.holz>0)}));
      h+=xtra(FIREX,A,row,f);   // weitere Feuer-Aktionen (mods/hcmehr2.js: Fisch braten)
      return{title:'Lagerfeuer',html:h,foot:A('Rucksack',()=>{view=vPack;})+A('Fertig',null,{close:true,alt:true})};});}
  /* Tagebuch */
  let pg=0;
  function openDiary(p){const d=D();if(p==null){p=0;for(let i=0;i<PAGES.length;i++)if(d.pages[i]){p=i;}}pg=clamp(p,0,PAGES.length-1);
    const v=A=>{const d=D(),has=!!d.pages[pg],P0=PAGES[pg],n=Object.keys(d.pages).length;
      const html='<p><small>Seite '+(pg+1)+' von '+PAGES.length+' · gefunden: '+n+'</small></p><div class="pg">'+(has?'<b>'+G.esc(P0.t)+'.</b> '+G.esc(P0.p):'Diese Seite hast du noch nicht gefunden. Such hier: '+G.esc(PAGE_WHERE[pg])+'.')+'</div>';
      return{title:'Ilkas Tagebuch',cls:'page',html,foot:A('Zurück',()=>{pg=Math.max(0,pg-1);},{dis:pg===0,alt:true})+A('Weiter',()=>{pg=Math.min(PAGES.length-1,pg+1);},{dis:pg>=PAGES.length-1})+A('Fertig',null,{close:true,alt:true})};};
    if(bxOpen){view=v;bxMsg='';return true;}return open(v);}
  /* Rekord-Tafel */
  function best(){const d=D();let b=d.best?Object.assign({},d.best):{day:0,date:''};const old=(HC.data().bestDay|0);if(old>b.day)b={day:old,date:''};return b;}
  const tage=n=>n+(n===1?' Tag':' Tage');
  function vRec(A){const d=D(),r=HC.data().run||HC.newRun(),b=best();
    let h='<p>Jetzt: <span class="big">Tag '+r.day+'</span> &nbsp; Bester Lauf: <span class="big">'+tage(b.day)+'</span>'+(b.date?' <small>('+G.esc(b.date)+')</small>':'')+'</p>';
    h+='<p>Zombies in diesem Lauf: '+(r.kills|0)+' · Tode bisher: '+(HC.data().deaths|0)+'</p>';
    try{const M=SH.hcmp;if(M&&M.recHtml)h+=M.recHtml()||'';}catch(e){err(e);}   /* hcmp: Spielart, Tode im Lauf, Ein-Leben-Rekord */
    if(d.runs.length){h+='<div class="gp">LETZTE LÄUFE</div><table>';for(const e of d.runs)h+='<tr><td>'+G.esc(e.date||'')+'</td><td>'+tage(e.day|0)+'</td><td>'+(e.kills|0)+' Zombies'+(e.one?' · Ein Leben':'')+'</td></tr>';h+='</table>';}
    else h+='<p><small>Noch keine Läufe zu Ende. Wie viele Tage schaffst du?</small></p>';
    return{title:'Rekord-Tafel',html:h,foot:A('Fertig',null,{close:true})};}
  function openRec(){if(bxOpen){view=vRec;bxMsg='';return true;}return open(vRec);}

  /* ================= Rekord-Tafel im Haus ================= */
  const BOARD={x0:10.4+(HC.OX||0),x1:14+(HC.OX||0),y0:1.05,y1:2.95,z:4.4+(HC.OZ||0),ix:12.2+(HC.OX||0),iz:5.5+(HC.OZ||0)};   /* bigmap: Haus verschoben */
  const FONT={0:'111101101101111',1:'010110010010111',2:'111001111100111',3:'111001111001111',4:'101101111001001',5:'111100111001111',6:'111100111101111',7:'111001010010010',8:'111101111101111',9:'111101111001111'};
  function digits(dyn,s,x,y,z,px,col){for(const ch of String(s)){const f=FONT[ch];if(f)for(let i=0;i<15;i++)if(f[i]==='1'){const cx=x+(i%3)*px,cy=y-Math.floor(i/3)*px;dyn.box(null,cx,cy-px,z,cx+px,cy,z+.03,col);}x+=px*4;}}

  /* ================= Interaktionen ================= */
  HOOK.interact.push(w=>{
    if(w!==HC.idx)return null;const out=[];
    BUSH.forEach((b,i)=>out.push({id:'hcx-wood',x:b[0],z:b[1],r:2.4,txt:'Rechtsklick: Äste sammeln (Holz)',tt:'Antippen: Äste sammeln (Holz)',use(){gather('b',i);}}));
    STONES.forEach((s,i)=>out.push({id:'hcx-stone',x:s[0],z:s[1],r:2.2,txt:'Rechtsklick: Steine sammeln',tt:'Antippen: Steine sammeln',use(){gather('s',i);}}));
    HERBS.forEach((s,i)=>out.push({id:'hcx-herb',x:s[0],z:s[1],r:2.2,txt:'Rechtsklick: Kräuter pflücken',tt:'Antippen: Kräuter pflücken',use(){gather('k',i);}}));
    IT.fires=[];for(let i=0;i<CFG.FIRE.n;i++){const it={id:'hcx-fire',x:-99,z:-99,r:-1,fi:i,txt:'Rechtsklick: Am Feuer kochen',tt:'Antippen: Am Feuer kochen',use(){fireBox(it.fi);}};IT.fires.push(it);out.push(it);}
    out.push({id:'hcx-board',x:BOARD.ix,z:BOARD.iz,r:2.3,txt:'Rechtsklick: Rekord-Tafel lesen',tt:'Antippen: Rekord-Tafel lesen',use(){openRec();}});
    try{syncFireIt();}catch(e){}
    return out;});

  /* ================= Hardcore-Welt-Haken ================= */
  HC.onDrink=()=>{if(HC.cleanWater)return;if(Math.random()<CFG.DIRTY)makeSick('aus dem '+(G.BIG?'Wasser ':P.x>60?'Fluss ':'Teich '));};   /* bigmap: Brunnen am Hof ist sauber (HC.cleanWater), viele Gewässer */
  HC.onChest=c=>{
    const x=X();x.schnur+=CFG.STRING;
    const d=D(),i=PAGE_OF[c.id];let pageTxt='';
    if(i!=null&&!d.pages[i]){d.pages[i]=1;pageTxt=' und eine Tagebuch-Seite ('+Object.keys(d.pages).length+' von '+PAGES.length+')';}
    HC.later(2.2,()=>{say('In der Truhe war auch '+CFG.STRING+' Schnur'+pageTxt+'.'+(pageTxt?' Lesen: Rucksack.':''));if(pageTxt)beep(740,.12,'triangle',.04,120);});
    panelT=0;};
  HC.beforeDie=()=>{
    if(!inW())return false;if(crawlT>0)return true;
    crawlT=CFG.CRAWL.t;heartT=0;sneak=false;
    const r=HC.run(),has=r.items.verband>0||r.items.pflaster>0;
    try{G.banner('Letzte Chance!');}catch(e){}
    say(has?'Du kannst nur noch kriechen! Benutz schnell einen Verband oder ein Pflaster!':'Du kannst nur noch kriechen! Du hast keinen Verband und kein Pflaster mehr.');
    panelT=0;return true;};
  HC.onDie=r=>{
    const d=D(),e={day:r.day|0,date:today(),kills:r.kills|0};
    d.runs.unshift(e);if(d.runs.length>CFG.RUNS)d.runs.length=CFG.RUNS;
    const b=best();if(e.day>=b.day)d.best=e;
    endCrawl();sneak=false;FIRES=[];};
  function endCrawl(){crawlT=0;if(P.eyeUp===CFG.CRAWL.eye)P.eyeUp=0;crawlEl.style.opacity=0;}

  /* ================= Geräusche und Zombies ================= */
  const calmable=z=>HC.isHc(z)&&!z.net&&!z.hcFloor&&!z.hcBoss&&!z.hcGuard&&HC.alive(z);
  function alert(z){if(z._al)return;z._al=true;z.aggro=true;z._nt=null;try{G.floatText(z.x,z.y+2.4,z.z,'!','dmg');}catch(e){}}
  function noise(x,z,lv){
    if(remotes()||guest())return 0;const R=CFG.HEAR[lv];if(!R)return 0;let n=0;
    for(const o of G.zombies){if(!calmable(o)||o._al)continue;if(hyp(o.x-x,o.z-z)>R)continue;
      if(!o._nt)try{G.floatText(o.x,o.y+2.4,o.z,'?','xp');}catch(e){}
      o._nt=[x+rnd(-1.5,1.5),z+rnd(-1.5,1.5)];n++;}
    return n;}
  function level(){
    if(crawlT>0)return P.moving?1:0;
    if(P.inWater&&P.moving)return 3;
    if(!P.ground&&P.vy>1)return 3;
    if(!P.moving)return 0;
    if(sneak)return 1;
    if(runIn()&&HC.run().stam>0)return 3;
    return 2;}
  /* Ruhige Zombies: laufen herum oder zum Geräusch. Erst wenn sie dich sehen (nah) oder getroffen werden, jagen sie dich (dann macht der Kern alles) */
  function calm(z,dt,dist){
    if(z._al){if(z.aggro)return;z._al=false;}
    /* Den Schritt des Kerns zurücknehmen (nicht aber ein Versetzen durch andere Mods oder Tests) */
    if(z._ox!==undefined&&hyp(z.x-z._ox,z.z-z._oz)<1.2){z.x=z._ox;z.z=z._oz;}
    z.aggro=false;z.wind=0;
    let tx,tz,sp;
    if(z._nt){tx=z._nt[0];tz=z._nt[1];sp=CFG.GO;if(hyp(tx-z.x,tz-z.z)<1.2)z._nt=null;}
    else{z._wt=(z._wt||0)-dt;if(z._wt<=0||z._wx===undefined){z._wt=rnd(2,5);const a=Math.random()*6.283,r=rnd(1,6),h=z.home||z;z._wx=h.x+Math.cos(a)*r;z._wz=h.z+Math.sin(a)*r;}tx=z._wx;tz=z._wz;sp=CFG.WANDER;}
    let mx=tx-z.x,mz=tz-z.z;const md=hyp(mx,mz);
    if(md>.3){mx/=md;mz/=md;const v=z.speed*G.MOD.zSpeed*sp;z.x+=mx*v*dt;z.z+=mz*v*dt;z.walk+=dt*v*2.6;
      let d=Math.atan2(mx,mz)-z.yaw;while(d>Math.PI)d-=6.283;while(d<-Math.PI)d+=6.283;z.yaw+=clamp(d,-7*dt,7*dt);G.collide(z,.4,true);}
    const seeR=(sneak?CFG.SEE_SNEAK:CFG.SEE)*(crawlT>0?.6:1);
    if(dist<seeR&&G.state==='play'&&!meDown()&&!(downGrace>0)&&!G.losBlocked(z.x,z.z,P.x,P.z))alert(z);
  }
  HOOK.zombie.push((z,dt,sees,dist)=>{
    if(!inW()||!HC.isHc(z)||z.net)return;
    const boss=z.hcBoss||z.hcGuard;
    if(z._hxStun>0){z._hxStun-=dt;if(z._ox!==undefined&&hyp(z.x-z._ox,z.z-z._oz)<1.2){z.x=z._ox;z.z=z._oz;}z.wind=0;z.atkCd=Math.max(z.atkCd||0,.4);}
    else if(!z.hcFloor&&!boss&&!remotes())calm(z,dt,dist);
    if(!boss&&FIRES.length){const S=CFG.FIRE.safe;
      for(const f of FIRES){let dx=z.x-f.x,dz=z.z-f.z,d=hyp(dx,dz);
        if(d<S){if(d<.01){dx=1;dz=0;d=1;}z.x=f.x+dx/d*S;z.z=f.z+dz/d*S;}
        if(hyp(P.x-f.x,P.z-f.z)<S-.2&&d<S+2.5){z.wind=0;z.atkCd=Math.max(z.atkCd||0,.5);}}}
    z._ox=z.x;z._oz=z.z;
  });
  /* Am Boden (Letzte Chance oder hingefallen): Zombies lassen dich in Ruhe und gehen weg (Wunsch Vater 22.12.).
     Auch für Mitspieler, die am Boden liegen (der Gastgeber rechnet die Zombies, Stand aus hcmp). */
  let downGrace=0;
  function meDown(){try{const K=SH.koerper;return crawlT>0||!!(K&&K.E&&(K.E.fall>0||K.E.trip>0));}catch(e){return crawlT>0;}}
  function downSpots(){const o=[];if(meDown()||downGrace>0)o.push([P.x,P.z]);
    try{const m=SH.hcmp;if(m&&m.downMates)for(const r of m.downMates())if(r&&r.x!=null)o.push([r.x,r.z]);}catch(e){}return o;}
  let spots=[];
  HOOK.update.push(dt=>{if(!inW()){downGrace=0;spots=[];return;}if(meDown())downGrace=CFG.LEAVE.grace;else if(downGrace>0)downGrace-=dt;spots=downSpots();});
  const leaveZ=(z,dt)=>{
    if(!inW()||!HC.isHc(z)||z.net||!spots.length)return;
    const L=CFG.LEAVE;
    for(const sp of spots){let dx=z.x-sp[0],dz=z.z-sp[1],d=hyp(dx,dz);if(d>=L.r)continue;if(d<.01){dx=1;dz=0;d=1;}
      /* den Schritt des Kerns zurücknehmen und vom Liegenden weggehen */
      if(z._dnx!==undefined&&hyp(z.x-z._dnx,z.z-z._dnz)<1.2){z.x=z._dnx;z.z=z._dnz;}
      const v=z.speed*G.MOD.zSpeed*L.speed,bx=z.x,bz=z.z;let ux=dx/d,uz=dz/d;
      for(const tr of[0,1.2,-1.2,2]){const c=Math.cos(tr),sn=Math.sin(tr),vx=ux*c-uz*sn,vz=ux*sn+uz*c;   // an einer Wand: schräg ausweichen
        z.x=bx+vx*v*dt;z.z=bz+vz*v*dt;G.collide(z,.4,true);if(hyp(z.x-bx,z.z-bz)>v*dt*.4){ux=vx;uz=vz;break;}}
      z.walk+=dt*v*2.6;z.yaw=Math.atan2(ux,uz);
      z.wind=0;z.aggro=false;z._al=false;z._nt=null;z.atkCd=Math.max(z.atkCd||0,.6);
      z._wx=sp[0]+dx/d*(L.r+4);z._wz=sp[1]+dz/d*(L.r+4);z._wt=3;}   // beim Herumwandern auch weg vom Liegenden
    z._dnx=z.x;z._dnz=z.z;z._ox=z.x;z._oz=z.z;
  };
  /* als letzter Zombie-Haken laufen, damit kein anderer Mod den Zombie wieder heranschiebt */
  HOOK.update.push(()=>{const H=HOOK.zombie,i=H.indexOf(leaveZ);if(i!==H.length-1){if(i>=0)H.splice(i,1);H.push(leaveZ);}});
  HOOK.hurt.push(z=>{if(!inW()||!HC.isHc(z)||z.net)return;if(calmable(z))alert(z);if(!trapHit&&z._hcW&&z._hcW!=='sonne')noise(z.x,z.z,2);});   // Kampf ist mittel laut

  /* ================= Fallen ================= */
  function segDist(px,pz,t){const a=t.a||0,cx=Math.cos(a)*CFG.WIRE.len/2,cz=Math.sin(a)*CFG.WIRE.len/2,ax=t.x-cx,az=t.z-cz,bx=t.x+cx,bz=t.z+cz;
    const vx=bx-ax,vz=bz-az,L=vx*vx+vz*vz||1,k=clamp(((px-ax)*vx+(pz-az)*vz)/L,0,1);return hyp(ax+vx*k-px,az+vz*k-pz);}
  function traps(){
    const x=X();if(!x.traps.length)return;const now=G.time;let broke=false;
    for(const t of x.traps){if(t.n<=0)continue;
      for(const z of G.zombies){if(!HC.alive(z)||!HC.isHc(z)||z.hcBoss)continue;if(Math.abs(z.x-t.x)>2||Math.abs(z.z-t.z)>2)continue;
        if(t.k==='grube'){if(hyp(z.x-t.x,z.z-t.z)>CFG.PIT.r||(z._hxPit||0)>now)continue;z._hxPit=now+CFG.PIT.cd;t.n--;
          G.puff(t.x,.4,t.z,[.5,.35,.2],10);try{G.floatText(t.x,1.6,t.z,'Stachelgrube!','dmg');}catch(e){}trapHit=true;try{HC.hitZ(z,CFG.PIT.dmg,'hand',false,false);}finally{trapHit=false;}if(!z.net)z._hxStun=Math.max(z._hxStun||0,.6);}
        else{if(segDist(z.x,z.z,t)>.5||(z._hxWire||0)>now)continue;z._hxWire=now+CFG.WIRE.stun+1.5;t.n--;
          if(!z.net)z._hxStun=CFG.WIRE.stun;G.puff(z.x,.5,z.z,[.6,.5,.4],10);try{G.floatText(z.x,z.y+2.2,z.z,'Hingefallen!','dmg');}catch(e){}
          beep(140,.25,'square',.04,-60);noise(t.x,t.z,3);}
        if(t.n<=0){broke=true;break;}}}
    if(broke){x.traps=x.traps.filter(t=>t.n>0);say('Eine Falle ist kaputt gegangen.');panelT=0;}
  }

  /* ================= Wetter ================= */
  function rollWx(cur){const day=HC.isDay;let pool=[],sum=0;for(const k in CFG.WX){if(k===cur)continue;if(k==='hitze'&&!day)continue;pool.push(k);sum+=CFG.WX[k].w;}
    let v=Math.random()*sum;for(const k of pool){v-=CFG.WX[k].w;if(v<0)return k;}return 'klar';}
  function setWx(k,quiet){const x=X(),c=CFG.WX[k];if(!c)return false;x.wx={k,t:rnd(c.t[0],c.t[1])};
    if(!quiet)say(k==='regen'?'Es regnet! Draußen füllt der Regen dein Wasser auf. Feuer gehen schneller aus.':k==='hitze'?'Es ist sehr heiß! Du bekommst schneller Durst.':'Das Wetter ist wieder schön.');
    panelT=0;return true;}
  function weather(dt){
    const x=X(),w=x.wx,r=HC.run(),Q=q();w.t-=dt*Q;
    if(w.t<=0||(w.k==='hitze'&&!HC.isDay))setWx(rollWx(w.k));
    if(!outside()){x.rainT=0;return;}
    if(x.wx.k==='regen'){r.water=Math.min(HC.CFG.MAX.water,r.water+CFG.RAIN_WATER*dt*Q);
      if(x.fl===0){x.rainT+=dt*Q;if(x.rainT>=CFG.RAIN_BOTTLE){x.rainT=0;x.fl=2;say('Deine Flasche ist voll Regenwasser. Das ist sauber.');panelT=0;}}}
    else x.rainT=0;
    if(x.wx.k==='hitze'&&HC.isDay){const W=HC.CFG.WATER,run=P.moving&&runIn()&&!P.inWater&&r.stam>0,walk=P.moving&&!run;
      r.water=Math.max(0,r.water-(run?W.run*(CFG.HEAT-1):walk?W.walk*(CFG.HEAT-1):CFG.HEAT_IDLE)*dt*Q);}
  }
  /* Wetter-Mod: in der Welt auf unser Wetter stellen (drinnen: schön), beim Verlassen zurück */
  let wxStash=null,quietT=-9;
  function wxDrive(){const W=SH.weather;if(!W||guest())return;
    try{if(!wxStash)wxStash={k:W.kind,left:W.left};const want=outside()?WXK[X().wx.k]:'sonnig';if(W.kind!==want){quietT=G.time+1;W.set(want);}W.left=600;}catch(e){err(e);}}
  function wxRestore(){const W=SH.weather;if(!W||!wxStash)return;try{quietT=G.time+1;W.set(wxStash.k,true);W.left=Math.max(30,wxStash.left||60);}catch(e){err(e);}wxStash=null;}
  {const ot=G.toast;G.toast=function(t){if(typeof t==='string'&&(inW()||G.time<quietT)&&/^(Neues Wetter|Es wird (heiß|kälter|wärmer))/.test(t))return;return ot.apply(this,arguments);};}

  /* ================= Bild: Hitze, Kriechen ================= */
  G.css(`
#hxHeat,#hxCrawl{position:fixed;inset:0;pointer-events:none;opacity:0;transition:opacity .8s}
#hxHeat{background:linear-gradient(rgba(255,200,110,.10),rgba(255,150,50,.16))}
#hxHeat i{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 118%,rgba(255,110,20,.55),rgba(255,180,70,.18) 50%,rgba(255,230,150,0) 78%);animation:hxHeat 1.8s ease-in-out infinite alternate}
@keyframes hxHeat{from{opacity:.55;transform:scaleY(1)}to{opacity:1;transform:scaleY(1.04)}}
#hxCrawl{transition:none;background:radial-gradient(ellipse at center,rgba(60,0,0,.15) 25%,rgba(120,0,0,.65) 70%,rgba(20,0,0,.92));display:flex;align-items:flex-start;justify-content:center}
#hxCrawl b{margin-top:15vh;background:rgba(0,0,0,.65);color:#ffd0c0;border:3px solid #a01010;border-radius:12px;padding:8px 16px;font:700 18px system-ui,sans-serif;text-align:center;max-width:80vw}
body.touch #hxCrawl b{font-size:13px;margin-top:20vh;padding:5px 10px}
`);
  const heatEl=document.createElement('div');heatEl.id='hxHeat';heatEl.innerHTML='<i></i>';
  const crawlEl=document.createElement('div');crawlEl.id='hxCrawl';crawlEl.innerHTML='<b></b>';
  try{const hud=document.getElementById('hud');document.body.insertBefore(heatEl,hud||null);document.body.insertBefore(crawlEl,hud||null);}catch(e){document.body.appendChild(heatEl);document.body.appendChild(crawlEl);}
  let heatSig=-1,crawlSig='';
  function visuals(){
    const x=X(),out=outside(),MOD=G.MOD;
    /* Regen: dunkler, kürzere Sicht. Hitze: warmes Licht */
    if(out&&x.wx.k==='regen'){for(let j=0;j<3;j++){MOD.sky[j]*=.62;MOD.light[j]*=.8;}MOD.fog[0]*=.7;MOD.fog[1]*=.75;}
    const hot=out&&x.wx.k==='hitze'&&HC.isDay;
    if(hot){MOD.light[0]*=1.08;MOD.light[2]*=.86;MOD.sky[0]*=1.1;MOD.sky[2]*=.9;}
    const hv=hot?1:0;if(hv!==heatSig){heatSig=hv;heatEl.style.opacity=hv;}
    /* Feuerschein in der Nacht */
    if(FIRES.length&&!HC.inCave(P.x,P.z)){const dk=1-HC.dayness;if(dk>0){let best=0;for(const f of FIRES){const d=hyp(f.x-P.x,f.z-P.z);best=Math.max(best,1-d/CFG.FIRE.light);}
      if(best>0){const k=Math.min(1,best*1.4)*dk,fl=.92+Math.sin(G.time*11)*.04+Math.sin(G.time*7.3)*.04,W=[1.05*fl,.78*fl,.5*fl];for(let j=0;j<3;j++)MOD.light[j]=lerp(MOD.light[j],W[j],k*.85);MOD.fog[0]=lerp(MOD.fog[0],30,k*.6);MOD.fog[1]=lerp(MOD.fog[1],80,k*.6);}}}
    /* Kriechen */
    if(crawlT>0){const s=Math.ceil(crawlT),r=HC.run(),has=r.items.verband>0||r.items.pflaster>0;
      const t='Letzte Chance! Noch '+s+' s. '+(has?'Schnell: Verband oder Pflaster benutzen!':'Kein Verband und kein Pflaster mehr ...');
      if(t!==crawlSig){crawlSig=t;crawlEl.firstChild.textContent=t;}crawlEl.style.opacity=(.75+.25*Math.sin(G.time*6)).toFixed(2);}
    else if(crawlSig){crawlSig='';crawlEl.style.opacity=0;}
  }
  function offVisuals(){if(heatSig!==0){heatSig=0;heatEl.style.opacity=0;}if(crawlSig){crawlSig='';crawlEl.style.opacity=0;}}

  /* ================= Pro Bild ================= */
  /* Vorher (vor hcwelt.js): Schleichen schaltet Rennen aus (Knopf/Joystick), Shift beendet das Schleichen */
  HOOK.update.unshift(()=>{
    if(!inW()||G.state!=='play')return;
    if(crawlT>0||sneak){try{if(MVZ.joy)MVZ.joy.run=false;}catch(e){}if(crawlT>0){G.keys.ShiftLeft=G.keys.ShiftRight=false;}}
    if(sneak&&(G.keys.ShiftLeft||G.keys.ShiftRight)){sneak=false;panelT=0;}
  });
  HOOK.update.push(dt=>{
    if(!inW()){offVisuals();if(crawlT)endCrawl();return;}
    const x=X(),r=HC.run(),d=D();if(IT.ref!==x.fires){IT.ref=x.fires;syncFireIt();}FIRES=x.fires;   // neuer Lauf: alte Feuer-Punkte weg
    wxDrive();visuals();
    if(G.state!=='play')return;
    const MOD=G.MOD;
    /* 3. Schleichen und Geräusche */
    if(sneak&&crawlT<=0)MOD.pSpeed*=CFG.SNEAK;
    lvNow=level();if(lvNow===3)loudT=.6;else if(loudT>0)loudT-=dt;
    noiseT-=dt;if(lvNow&&noiseT<=0){noiseT=CFG.GAP[lvNow]*rnd(.8,1.2);noise(P.x,P.z,lvNow);}else if(!lvNow)noiseT=Math.min(noiseT,.3);
    /* 7. Kriechen */
    if(crawlT>0){
      if(!r.bp.every(v=>v>=4)){endCrawl();try{G.banner('Gerettet!');}catch(e){}say('Puh, gerettet! Pass jetzt gut auf dich auf.');beep(523,.15,'triangle',.05);setTimeout(()=>beep(784,.25,'triangle',.05),140);}
      else{crawlT-=dt;MOD.pSpeed*=CFG.CRAWL.speed;MOD.atkSpeed*=.4;P.eyeUp=CFG.CRAWL.eye;G.keys.Space=false;if(!P.ground&&P.vy>0)P.vy=0;
        heartT-=dt;if(heartT<=0){heartT=crawlT<6?.55:.85;beep(58,.11,'sine',.16);setTimeout(()=>beep(52,.13,'sine',.13),170);}
        if(crawlT<=0){endCrawl();HC.die();return;}}}
    else if(r.bp.every(v=>v>=4))HC.beforeDie();     // zum Beispiel nach dem Neuladen
    /* 2. Krankheit */
    if(x.sick){x.sickT+=dt*q();try{const k=K();if(k)k.E.sick=Math.max(k.E.sick,1);}catch(e){}
      if(x.sickT>=CFG.SICK_HIT){x.sickT=0;HC.bodyHit(null,{part:2,say:'Dir ist schlecht. Iss Kräuter!',noPush:true});}}
    /* 1. Feuer brennen ab */
    if(x.fires.length){const rain=x.wx.k==='regen';let out=false;for(const f of x.fires){f.t-=dt*q()*(rain?CFG.FIRE.rain:1);if(f.t<=0)out=true;
      if(Math.random()<dt*(G.touch?2:4))G.parts.push({x:f.x+rnd(-.2,.2),y:.7,z:f.z+rnd(-.2,.2),vx:rnd(-.2,.2),vy:rnd(1.2,2.2),vz:rnd(-.2,.2),life:.9,c:[1,.6+Math.random()*.3,.15],s:.05});}
      if(out){x.fires=x.fires.filter(f=>f.t>0);syncFireIt();say('Ein Lagerfeuer ist ausgegangen.');panelT=0;}}
    /* 5. Fallen */
    traps();
    /* 6. Wetter */
    weather(dt);
    /* 4. Letzte Seite: Sieg ganz unten */
    bossT-=dt;if(bossT<=0){bossT=1;try{const c=HC.cave;if(c&&c.bossDead&&c.bossDead()&&!d.pages[7]){d.pages[7]=1;HC.later(3,()=>{say('Neben dem Besiegten liegt die letzte Tagebuch-Seite! Lesen: Rucksack.');beep(740,.12,'triangle',.04,120);});}}catch(e){}}
    /* 8. Rekord live */
    if(r.day!==lastDay){const b=best();if(lastDay&&r.day>b.day&&r.day>1){d.best={day:r.day,date:today(),kills:r.kills|0};later2(1.5,'Neuer Rekord: '+tage(r.day)+'!');}else if(r.day>b.day)d.best={day:r.day,date:today(),kills:r.kills|0};lastDay=r.day;}
    panelT-=dt;if(panelT<=0){panelT=.1;panel();}
  });
  function later2(t,txt){HC.later(t,()=>say(txt));}
  HOOK.world.push(i=>{lastDay=0;if(i!==HC.idx){wxRestore();endCrawl();sneak=false;offVisuals();}else{try{syncFireIt();}catch(e){}}});
  HOOK.start.push(()=>{dc=null;lastDay=0;crawlT=0;sneak=false;closeBox();try{if(inW())syncFireIt();}catch(e){}});

  /* ================= Anzeige: Knöpfe Rucksack und Schleichen, Laut-Anzeige, Wetter ================= */
  G.css(`
#hxRow{display:none;align-items:center;gap:5px;margin-top:6px;font:600 12.5px system-ui,sans-serif;color:#f3e9da;flex-wrap:wrap}
body.hcw-on #hxRow{display:flex}
#hxRow button{min-height:32px;padding:2px 8px;font:700 12.5px system-ui,sans-serif;background:#5a4020;color:#fff;border:2px solid #000;border-radius:7px;pointer-events:auto;cursor:pointer}
#hxRow button.sn{background:#2f4f3a}#hxRow button.sn.on{background:#3f8a4f;outline:2px solid #ffd23a}
#hxRow button em{font-style:normal;opacity:.75;font-size:10px;margin-left:3px}
#hxRow .nz{display:inline-flex;align-items:flex-end;gap:2px;height:16px;margin-left:2px}
#hxRow .nz i{display:block;width:5px;background:#4a4040;border:1px solid #000}
#hxRow .nz i:nth-child(1){height:6px}#hxRow .nz i:nth-child(2){height:10px}#hxRow .nz i:nth-child(3){height:15px}
#hxRow .nz i.on{background:#8ef07a}#hxRow .nz.l3 i.on{background:#ff5a3a}#hxRow .nz.l2 i.on{background:#ffd23a}
#hxRow .tx{flex:1 1 100%;font-size:12px;line-height:1.25;color:#cfe3ff}
#hxRow .tx .sk{color:#9be36a}#hxRow .tx .ht{color:#ffb070}
body.touch #hxRow{position:fixed;top:3px;right:96px;margin:0;gap:4px;flex-wrap:nowrap;font-size:10.5px;z-index:5}
body.touch #hxRow button{min-height:30px;font-size:11px;padding:1px 7px;border-radius:6px}body.touch #hxRow button em{display:none}
body.touch #hxRow .tx{flex:0 0 auto;font-size:10.5px;white-space:nowrap;background:rgba(20,14,14,.8);padding:2px 5px;border-radius:5px}
`);
  const rowEl=document.createElement('div');rowEl.id='hxRow';
  rowEl.innerHTML='<button type="button" data-h="pack"></button><button type="button" class="sn" data-h="sneak"></button><span class="nz" title="Geräusch"><i></i><i></i><i></i></span><span class="lv"></span><span class="tx"></span>';
  function mountRow(){const p=document.getElementById('hcwP');if(p&&rowEl.parentNode!==p)p.appendChild(rowEl);}
  mountRow();
  for(const ev of['pointerdown','mousedown','touchstart'])rowEl.addEventListener(ev,e=>{if(e.target.closest('button'))e.stopPropagation();});
  rowEl.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;e.stopPropagation();e.preventDefault();if(G.state!=='play')return;
    if(b.dataset.h==='pack')openPack();else toggleSneak();});
  const rq=s=>rowEl.querySelector(s),elPack=rq('[data-h="pack"]'),elSn=rq('[data-h="sneak"]'),elNz=rq('.nz'),elLv=rq('.lv'),elTx=rq('.tx');
  function toggleSneak(v){if(crawlT>0)return false;sneak=v==null?!sneak:!!v;if(sneak)say('Schleichen: leise, aber langsam. Zombies hören dich kaum.');panelT=0;return sneak;}
  let rowSig='';
  function panel(){mountRow();
    const x=X(),tc=G.touch,lv=loudT>0?3:lvNow,fl=FIRES.length;
    const w=x.wx.k,wt=w==='hitze'&&!HC.isDay?'warm':WXN[w];
    const sig=[tc,sneak,lv,w,wt,x.sick,fl,crawlT>0].join('|');if(sig===rowSig)return;rowSig=sig;
    elPack.innerHTML='Rucksack'+(tc?'':'<em>B</em>');elSn.innerHTML=(sneak?'Schleichen: an':'Schleichen')+(tc?'':'<em>X</em>');elSn.classList.toggle('on',sneak);
    elNz.className='nz l'+lv;[...elNz.children].forEach((e,i)=>e.classList.toggle('on',i<lv));
    elLv.textContent=tc?'':['still','leise','mittel','laut'][lv];
    elTx.innerHTML=(tc?'':'Wetter: ')+'<span class="'+(w==='hitze'?'ht':'')+'">'+G.esc(wt)+'</span>'+(x.sick?' · <span class="sk">krank</span>':'')+(fl&&!tc?' · Feuer: '+fl:'');
  }

  /* ================= Tasten ================= */
  window.addEventListener('keydown',e=>{
    if(bxOpen){if(e.code==='Escape'||e.code==='Enter'||e.code==='KeyB'){closeBox();e.preventDefault();e.stopImmediatePropagation();}return;}
    if(!inW()||G.state!=='play'||e.repeat||HC.boxOpen)return;if(e.target&&e.target.tagName==='INPUT')return;
    if(e.code==='KeyX'){toggleSneak();e.preventDefault();e.stopImmediatePropagation();}
    else if(e.code==='KeyB'){openPack();e.preventDefault();e.stopImmediatePropagation();}
  },true);

  /* ================= Zeichnen ================= */
  const CW=[.5,.33,.17],CW2=[.38,.24,.12],CS=[.52,.52,.55],CS2=[.4,.4,.43];
  HOOK.render.push((dyn,dynT)=>{
    if(!inW())return;const x=X(),r=HC.run(),t=G.time,near=(a,b,d)=>Math.abs(a-P.x)<d&&Math.abs(b-P.z)<d;
    /* Fundstellen */
    if(!HC.inCave(P.x,P.z)){   /* bigmap */
      BUSH.forEach((b,i)=>{if(!near(b[0],b[1],45)||!resReady('b',i))return;const m=M.mul(M.tr(b[0]+.2,1.05,b[1]-.2),M.ry(i));dyn.box(m,-.5,-.03,-.03,.5,.03,.03,CW);dyn.box(M.mul(m,M.ry(1.1)),-.4,-.03,-.03,.4,.03,.03,CW2);});
      STONES.forEach((s,i)=>{if(!near(s[0],s[1],50))return;const on=resReady('s',i),x0=s[0],z0=s[1];
        dyn.box(null,x0-.55,0,z0-.4,x0+.05,.32,z0+.15,CS2);if(on){dyn.box(null,x0-.1,0,z0-.1,x0+.5,.42,z0+.45,CS);dyn.box(null,x0-.35,.3,z0-.2,x0+.05,.55,z0+.15,CS);}});
      HERBS.forEach((s,i)=>{if(!near(s[0],s[1],40))return;const on=resReady('k',i),x0=s[0],z0=s[1];
        for(let k=0;k<5;k++){const a=k*1.26+i,ox=Math.cos(a)*.22,oz=Math.sin(a)*.22,h=on?.5+(k%2)*.12:.12;dyn.box(null,x0+ox-.04,0,z0+oz-.04,x0+ox+.04,h,z0+oz+.04,[.25,.55,.22]);
          if(on){dyn.box(null,x0+ox-.09,h,z0+oz-.09,x0+ox+.09,h+.08,z0+oz+.09,k%2?[.98,.98,.92]:[.95,.95,1]);dyn.box(null,x0+ox-.03,h+.08,z0+oz-.03,x0+ox+.03,h+.11,z0+oz+.03,[1,.85,.2]);}}});}
    /* Feuer */
    const night=1-HC.dayness;
    for(const f of x.fires){if(!near(f.x,f.z,70))continue;
      for(let k=0;k<7;k++){const a=k/7*6.283,sx=f.x+Math.cos(a)*.62,sz=f.z+Math.sin(a)*.62;dyn.box(null,sx-.17,0,sz-.14,sx+.17,.24,sz+.14,k%2?CS:CS2);}
      dyn.box(M.mul(M.tr(f.x,.12,f.z),M.ry(.6)),-.5,-.08,-.08,.5,.08,.08,CW);dyn.box(M.mul(M.tr(f.x,.2,f.z),M.ry(-.7)),-.5,-.08,-.08,.5,.08,.08,CW2);
      const big=Math.min(1,f.t/60)*.5+.5;
      for(let k=0;k<3;k++){const ph=t*(9+k*2.3)+k*2,h=(.55+.25*Math.sin(ph))*big*(1-k*.18),w=(.32-k*.08)*big,ox=Math.sin(ph*.7)*.05;
        dynT.box(null,f.x-w+ox,.2,f.z-w,f.x+w+ox,.2+h+k*.12,f.z+w,k===2?[1,.95,.5]:k===1?[1,.7,.15]:[1,.42,.08],.78);}
      dynT.box(null,f.x-1.4,.02,f.z-1.4,f.x+1.4,.04,f.z+1.4,[1,.6,.2],.18+.12*night);
      if(night>.3)for(let k=0;k<16;k++){const a=k/16*6.283,R=CFG.FIRE.safe,sx=f.x+Math.cos(a)*R,sz=f.z+Math.sin(a)*R;dynT.box(null,sx-.12,.02,sz-.12,sx+.12,.06,sz+.12,[1,.7,.3],.45*night);}}
    /* Fallen */
    for(const tr of x.traps){if(!near(tr.x,tr.z,55))continue;
      if(tr.k==='grube'){const R=.8;dyn.box(null,tr.x-R,.005,tr.z-R,tr.x+R,.03,tr.z+R,[.12,.08,.05]);
        dyn.box(null,tr.x-R-.12,0,tr.z-R-.12,tr.x+R+.12,.1,tr.z-R,CW2);dyn.box(null,tr.x-R-.12,0,tr.z+R,tr.x+R+.12,.1,tr.z+R+.12,CW2);dyn.box(null,tr.x-R-.12,0,tr.z-R,tr.x-R,.1,tr.z+R,CW2);dyn.box(null,tr.x+R,0,tr.z-R,tr.x+R+.12,.1,tr.z+R,CW2);
        for(let a=0;a<3;a++)for(let b=0;b<3;b++){const sx=tr.x-.5+a*.5,sz=tr.z-.5+b*.5;dyn.box(null,sx-.05,0,sz-.05,sx+.05,.36,sz+.05,CW);dyn.box(null,sx-.025,.36,sz-.025,sx+.025,.48,sz+.025,[.88,.86,.78]);}}
      else{const a=tr.a||0,L=CFG.WIRE.len/2,cx=Math.cos(a)*L,cz=Math.sin(a)*L;
        for(const s of[-1,1])dyn.box(null,tr.x+cx*s-.06,0,tr.z+cz*s-.06,tr.x+cx*s+.06,.55,tr.z+cz*s+.06,CW);
        const m=M.mul(M.tr(tr.x,.32,tr.z),M.ry(Math.PI/2-a));dyn.box(m,-.018,-.018,-L,.018,.018,L,[.92,.88,.7]);}}
    /* Rekord-Tafel im Haus */
    if(near(12+(HC.OX||0),8+(HC.OZ||0),30)){const B=BOARD   /* bigmap */,z0=B.z+.02;
      dyn.box(null,B.x0-.08,B.y0-.08,B.z,B.x1+.08,B.y1+.08,B.z+.06,CW2);dyn.box(null,B.x0,B.y0,B.z+.06,B.x1,B.y1,B.z+.08,[.14,.22,.16]);
      const b=best(),px=.075;
      /* Krone und bester Lauf (gelb), Sonne und jetziger Tag (weiß) */
      const cr=[1,.82,.2];const kx=B.x0+.2,ky=B.y1-.22;dyn.box(null,kx,ky-.22,z0+.06,kx+.3,ky-.12,z0+.09,cr);for(const o of[0,.12,.24])dyn.box(null,kx+o,ky-.12,z0+.06,kx+o+.06,ky,z0+.09,cr);
      digits(dyn,b.day,kx+.45,ky,z0+.06,px,cr);
      const sx=B.x0+.33,sy=B.y0+.5;dyn.box(null,sx-.1,sy-.1,z0+.06,sx+.1,sy+.1,z0+.09,[1,.95,.6]);for(const o of[[-.2,0],[.2,0],[0,-.2],[0,.2]])dyn.box(null,sx+o[0]-.03,sy+o[1]-.03,z0+.06,sx+o[0]+.03,sy+o[1]+.03,z0+.09,[1,.95,.6]);
      digits(dyn,r.day,kx+.45,sy+.19,z0+.06,px,[.95,.95,.95]);
      const n=Math.min(12,b.day);for(let i=0;i<n;i++){const xx=B.x1-1.25+(i%6)*.18,yy=B.y1-.3-Math.floor(i/6)*.45;dyn.box(null,xx,yy-.32,z0+.06,xx+.05,yy,z0+.09,[.9,.9,.85]);}}
    /* Ohne Wetter-Mod: einfache Regentropfen */
    if(!SH.weather&&x.wx.k==='regen'&&outside()){const n=G.touch?40:80;for(let i=0;i<n;i++){const a=i*2.399,rr=1.5+(i*7%13),h=((i*37%50)/50*6-t*12)%6+6;dynT.box(null,P.x+Math.cos(a)*rr-.01,P.y+h-2,P.z+Math.sin(a)*rr-.01,P.x+Math.cos(a)*rr+.01,P.y+h-1.6,P.z+Math.sin(a)*rr+.01,[.75,.85,1],.5);}}
  });

  /* ================= Reiter „Modi“ ================= */
  if(G.tabExt)G.tabExt('modes',()=>{
    if(!HC.unlocked())return '';const d=D(),n=Object.keys(d.pages).length,b=best(),r=HC.data().run;
    return G.grp('Hardcore-Welt: Tagebuch und Rekorde')+
      G.row(false,G.swt('#c9a36a'),'Ilkas Tagebuch ('+n+' von '+PAGES.length+' Seiten)','Die Seiten liegen in den Truhen der Hardcore-Welt, auch in der Höhle.',G.act('Lesen','hcx:diary'))+
      G.row(false,G.swt('#ffd23a'),'Rekord-Tafel','Bester Lauf: '+tage(b.day)+(b.date?' ('+b.date+')':'')+' · jetzt: Tag '+(r?r.day:1)+' · Die Tafel hängt auch im Haus.',G.act('Ansehen','hcx:rec'));});
  HOOK.shopAct.push((k,a)=>{if(k!=='hcx')return false;
    setTimeout(()=>{if(G.state==='shop')G.setState('play');if(a[1]==='diary')openDiary();else if(a[1]==='rec')openRec();},0);return true;});

  /* ================= Für Tests ================= */
  G.shared.hcextra={addPack(f){PACKX.push(f);},addFire(f){FIREX.push(f);},makeSick,nearFire,   // Haken für mods/hcmehr2.js
    CFG,PAGES,PAGE_OF,STONES,HERBS,BUSH,BOARD,X,data:D,build,act,cook,gather,noise,level,setWx,best,openPack,openDiary,openRec,closeBox,toggleSneak,placeOk,
    get boxOpen(){return bxOpen;},get sneak(){return sneak;},set sneak(v){toggleSneak(v);},get crawl(){return crawlT;},meDown,get downGrace(){return downGrace;},set crawl(v){crawlT=+v||0;},get loud(){return lvNow;},get fires(){return FIRES;}};
});
