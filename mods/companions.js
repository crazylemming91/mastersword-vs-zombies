/* companions: Begleiter aus Eiern. Vier Seltenheiten, jede Art hat eine eigene Fertigkeit.
   Aufwerten: gleiche Begleiter verschmelzen. Insgesamt 2 gleiche ergeben +1, 3 ergeben +2, 6 ergeben +3, 12 ergeben +4, 36 ergeben +5.
   Jede Stufe macht die Fertigkeit stärker. Legendäre erhöhen zusätzlich die Beute-Chance.
   Es wirkt immer nur der eine Begleiter, den man mitnimmt. Er läuft oder flattert sichtbar hinter dem Spieler her.
   Shop-Tab für Eier (das Reittier aus mount.js hängt sich dort an), Inventar-Tab „Tiere“.
   Nur Spielwährung. Regeln stehen in MODS.md. Für Tests und andere Mods: G.shared.companions (ganz unten). */
MVZ.mod('companions',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const hyp=Math.hypot,clamp=G.clamp,hex=G.hex,fmt=G.fmt,TAU=Math.PI*2;

  /* ---------- Werte (Vorschläge, hier leicht zu ändern) ---------- */
  const CFG={
    price:1500,goldPrice:40000,              /* Münzen für ein Begleiter-Ei und ein Goldenes Ei */
    chance:[[60,28,10,2],[25,45,24,6]],      /* Prozent für gewöhnlich, selten, episch, legendär (normales Ei, goldenes Ei) */
    str:[.05,.10,.20,.35],                   /* Bonus-Stärke je Seltenheit */
    starPlus:.5,maxStars:5,                  /* jede Stufe (+1 bis +5) +50 % auf die Fertigkeit */
    max:40,                                  /* so viele Begleiter kann man haben */
    refund:.1,                               /* Freilassen gibt diesen Teil des Ei-Preises zurück */
    /* Faktor je Bonus-Sorte auf die Stärke: Heilen ist Prozent vom Maximum pro Sekunde, Kämpfer Prozent vom Schaden pro Biss */
    f:{coins:1,xp:1,drop:3,heal:.1,speed:1,dmg:1,fight:3,collect:1,guard:1},
    arenaHeal:.25,                           /* in der Arena heilt er nur ein Viertel */
    range:8,                                 /* Sammler: Umkreis um den Spieler */
    guardCd:20,                              /* Wächter: Sekunden zwischen zwei abgefangenen Treffern (Stärke verkürzt: 20 / (1 + Stärke)) */
    biteEvery:1,fightRange:7,                /* Kämpfer: Sekunden zwischen zwei Bissen, Umkreis um den Spieler */
    tele:18,lost:4,                          /* weiter weg oder so lange ohne Weg: setzt zum Spieler nach */
    /* Aufwerten (Wunsch des Erfinders): so viele gleiche Begleiter ergeben zusammen +0, +1, +2, +3, +4, +5 */
    need:[1,2,3,6,12,36],
    legDrop:.10,legDropLv:.04,               /* legendäre: +10 % Beute-Chance, je Stufe +4 % dazu (Vorschlag) */
    bossGold:.1,bigEgg:.2,                   /* Boss-Ei: 10 % davon golden; andere große Bosse: 20 % Chance auf ein Ei */
    /* neue Fertigkeiten (Vorschlag), L ist die Stufe 0 bis 5 */
    ore:{r:14,rL:4},                         /* Erz-Spürnase: Umkreis in Blöcken */
    stam:{p:.4,pL:.2},                       /* Turbo-Puste: Ausdauer kommt so viel schneller wieder */
    magnet:{r:6,rL:1.5},                     /* Münz-Magnet: Umkreis */
    spark:{cd:3.5,cdL:.4,dmg:.2,dmgL:.08,r:8},/* Funkenschlag: Sekunden, Anteil deines Schadens, Umkreis */
    arrows:{p:.25,pL:.1,max:.75},            /* Pfeil-Bote: Chance, dass ein Pfeil zurückkommt */
    cold:{p:.4,pL:.12},fire:{p:.4,pL:.12},   /* Kälte- und Feuerschutz: so viel weniger Schaden (bei +5 gar keiner) */
    chest:{c:100,cLv:20,cL:.5,egg:.1,eggL:.04},/* Truhen-Glück: (100 + 20 je Level) Münzen, je Stufe +50 %; Chance auf ein Ei */
    slow:{r:5,rL:1,p:.25,pL:.05},            /* Frosthauch: Umkreis, so viel langsamer */
    bubble:{p:.1,pL:.04,cd:12,cdL:1},        /* Schild-Blase: Anteil deines Lebens, Sekunden bis sie wieder da ist */
    revive:{cd:300,cdL:30,heal:.3,healL:.06} /* Zweite Chance: Sekunden Pause, so viel Leben danach */
  };
  const RAR=[{name:'Gewöhnlich',col:'#aeb6bd'},{name:'Selten',col:'#5aa6ff'},{name:'Episch',col:'#bf7dff'},{name:'Legendär',col:'#f4c430'}];
  const SHOPTAB=G.shared.pets?'Begleiter':'Tiere';   /* der Hunde-Mod hat schon einen Shop-Tab „Tiere“ */

  /* ---------- Spielstand ---------- */
  let cur=null,curS=null;
  function D(){
    const S=G.S;
    if(curS!==S||!S.mods||S.mods.companions!==cur){
      cur=G.data('companions',{list:[],act:0,eggs:0,gold:0,nid:1,got:0,leg:0,top:0,tip:false});curS=S;
      if(!Array.isArray(cur.list))cur.list=[];
      cur.list=cur.list.filter(p=>p&&KIND[p.k]);
      for(const p of cur.list){
        p.s=clamp(p.s|0,0,CFG.maxStars);if(!p.id)p.id=cur.nid++;
        /* alte Spielstände: ein Stern waren 2 hoch Sterne gleiche. Die Stufe bleibt, gezählt wird, was mehr ist */
        if(!(p.n>=1))p.n=Math.max(Math.pow(2,p.s),CFG.need[p.s]);
        p.n=Math.min(p.n|0,CFG.need[CFG.maxStars]);p.s=Math.max(p.s,lvOf(p.n));
      }
    }
    return cur;
  }
  function lvOf(n){let L=0;for(let i=0;i<CFG.need.length;i++)if(n>=CFG.need[i])L=i;return L;}
  const kom=v=>String(v).replace('.',',');
  const pc=v=>kom(Math.round(v*10000)/100);
  const C=h=>hex(h);

  /* =====================================================================
     Aussehen: kleine Figuren aus Blöcken. Sie schauen nach +z. k ist die Größe.
     ===================================================================== */
  function pen(mesh,m,k){
    const o={m,k,
      b(x0,y0,z0,x1,y1,z1,c,al){mesh.box(o.m,x0*k,y0*k,z0*k,x1*k,y1*k,z1*k,c,al);},
      s(x0,y0,z0,x1,y1,z1,c){mesh.box(o.m,x0*k,y0*k,z0*k,x1*k,y1*k,z1*k,c);mesh.box(o.m,-x1*k,y0*k,z0*k,-x0*k,y1*k,z1*k,c);},
      at(x,y,z,r){const t=M.tr(x*k,y*k,z*k);return pen(mesh,M.mul(o.m,r?M.mul(t,r):t),k);},
      leg(x,y,z,w,len,ang,c,foot){const q=o.at(x,y,z,M.rx(ang));q.b(-w,-len,-w,w,0,w,c);if(foot)q.b(-w-.006,-len,-w-.006,w+.006,-len+.05,w+.02,foot);},
      legs(x,y,zf,zb,w,len,sw,c,foot){o.leg(-x,y,zf,w,len,sw,c,foot);o.leg(x,y,zf,w,len,-sw,c,foot);o.leg(-x,y,zb,w,len,-sw,c,foot);o.leg(x,y,zb,w,len,sw,c,foot);},
      wing(x,y,z,ang,fn){fn(o.at(x,y,z,M.rz(ang)),1);fn(o.at(-x,y,z,M.rz(-ang)),-1);}
    };
    return o;
  }
  const BLK=C('#141414'),WHT=C('#f4f1e8'),PNK=C('#f0a3b0'),GOLD=C('#f4c430'),GOLD2=C('#c8961a');
  const col={
    maus:[C('#9a8f86'),C('#d9d2c8')],
    kaefer:[C('#d8322b'),C('#1b1b1e')],
    ferkel:[C('#f2a7b5'),C('#dd8598'),C('#6b3d45')],
    kroete:[C('#5f9a3c'),C('#3f7228'),C('#e6dfae'),C('#86b34a'),C('#f2cf3a')],
    fuchs:[C('#e8772a'),C('#4a2c1c'),C('#3d7fd9'),C('#bfe4ff')],
    dachs:[C('#8b9096'),C('#5d6166'),C('#9a6a3a'),C('#6e4623'),C('#d9c08a')],
    kater:[C('#8f9499'),C('#5b6066'),C('#d7dbdd'),C('#5fd25a'),C('#cf2f2f')],
    eule:[C('#8a5f38'),C('#5e3d20'),C('#efe2c2'),C('#f2c21f'),C('#ef8a1e'),C('#4f86c9')],
    falter:[C('#3a2f4a'),C('#66e0c8'),C('#f48fd0'),C('#fff7c4')],
    molch:[C('#1d1d22'),C('#f6c81e'),C('#f08a1c'),C('#ffe36a')],
    drache:[C('#eeb92a'),C('#fbeab0'),C('#d43a2c'),C('#3fc56b')],
    panther:[C('#22202c'),C('#34304a'),C('#c26bff'),C('#7b3fd0')],
    maulwurf:[C('#4a3a35'),C('#33282a'),C('#f08ca0'),C('#f2c21f'),C('#fff6b0')],
    schnecke:[C('#b6d65a'),C('#e2572b'),C('#f6d33a'),C('#8a9096')],
    wiesel:[C('#b8742f'),C('#f3e3c3'),C('#6b4220'),C('#d8322b'),C('#d5dde2')],
    igel:[C('#7a5534'),C('#dcb88e'),C('#f6d33a'),C('#6fd3ff')],
    specht:[C('#26262c'),C('#d8322b'),C('#e0b040'),C('#a8743a'),C('#c9d1d6')],
    hase:[C('#f4f7fb'),C('#f0a3b0'),C('#3d7fd9'),C('#6fc6ff')],
    krabbe:[C('#c8361c'),C('#ffb12a'),C('#6a1d10'),C('#ffe36a')],
    schildi:[C('#3f8a3a'),C('#2c6a28'),C('#a8cf72'),C('#5fe05a'),C('#e9f7c8')],
    qualle:[C('#9fdcff'),C('#e9fbff'),C('#7cc7ef'),C('#3a6fb0')],
    fisch:[C('#2fc7c0'),C('#d8fff7'),C('#ffb347'),C('#ff7a6b')],
    phoenix:[C('#e8431f'),C('#ff9a1f'),C('#ffe15a'),C('#fff8dc')]
  };
  /* a: {t Zeit, sw Beinschwung, mv 0..1 Bewegung, flap -1..1 Flügel, bite 0..1} */
  const DRAW={
    maus(p,a){const c=col.maus,f=c[0],l=c[1];
      p.legs(.09,.1,.08,-.16,.035,.1,a.sw,f,PNK);
      p.b(-.14,.08,-.24,.14,.34,.16,f);p.b(-.1,.065,-.2,.1,.085,.12,l);
      p.b(-.12,.12,.16,.12,.36,.4,f);p.b(-.06,.14,.4,.06,.25,.5,l);p.b(-.025,.2,.5,.025,.25,.52,PNK);
      p.s(.07,.33,.2,.21,.54,.24,f);p.s(.09,.35,.24,.19,.52,.246,PNK);p.s(.055,.26,.4,.1,.31,.408,BLK);
      p.at(0,.2,-.24,M.rx(-1.15+Math.sin(a.t*3)*.15)).b(-.016,0,-.016,.016,.42,.016,PNK);
      p.b(-.08,.34,-.15,.08,.372,.01,GOLD);p.b(-.04,.372,-.11,.04,.38,-.03,GOLD2);},
    kaefer(p,a){const c=col.kaefer,r=c[0],k=c[1];
      for(let i=0;i<3;i++){const z=.08-i*.13,s=a.sw*(i===1?-1:1);p.leg(-.2,.1,z,.02,.1,s,k);p.leg(.2,.1,z,.02,.1,-s,k);}
      p.b(-.2,.08,-.24,.2,.3,.14,r);p.b(-.15,.3,-.19,.15,.36,.09,r);p.b(-.012,.08,-.245,.012,.366,.145,k);
      p.s(.06,.36,-.13,.12,.367,-.07,k);p.s(.05,.36,-.01,.1,.367,.04,k);p.s(.2,.17,-.12,.206,.25,-.04,k);p.s(.2,.15,.02,.206,.22,.08,k);
      p.b(-.12,.08,.14,.12,.27,.28,k);p.s(.04,.16,.28,.1,.23,.287,WHT);p.s(.06,.18,.287,.085,.215,.292,k);
      p.s(.04,.27,.22,.06,.4,.24,k);p.s(.03,.4,.21,.07,.43,.25,r);},
    ferkel(p,a){const c=col.ferkel,f=c[0],d=c[1],h=c[2];
      p.legs(.11,.17,.08,-.2,.05,.17,a.sw,f,h);
      p.b(-.19,.16,-.3,.19,.5,.2,f);p.b(-.17,.2,.2,.17,.52,.44,f);
      p.b(-.09,.24,.44,.09,.37,.5,d);p.s(.025,.28,.5,.055,.33,.506,h);p.s(.08,.4,.44,.12,.45,.446,BLK);
      p.s(.07,.5,.3,.17,.6,.36,d);p.s(.08,.44,.36,.17,.52,.42,d);
      p.b(-.02,.38,-.34,.02,.42,-.3,d);p.b(-.02,.42,-.37,.02,.5,-.33,d);p.b(-.02,.46,-.33,.02,.5,-.3,d);},
    kroete(p,a){const c=col.kroete,g=c[0],d=c[1],b=c[2],l=c[3],y=c[4];
      p.s(.2,.03,-.27,.32,.18,-.04,d);p.s(.2,0,-.1,.34,.04,.03,g);p.s(.13,0,.12,.2,.12,.21,g);p.s(.12,0,.2,.23,.035,.28,g);
      p.b(-.22,.05,-.2,.22,.27,.16,g);p.b(-.17,.035,-.16,.17,.055,.14,b);
      p.b(-.12,.27,-.12,-.05,.3,-.05,d);p.b(.04,.27,-.02,.12,.3,.06,d);p.b(-.03,.27,-.17,.05,.295,-.1,l);p.b(-.16,.27,.02,-.1,.29,.08,l);
      p.b(-.19,.1,.16,.19,.3,.34,g);p.b(-.19,.14,.34,.19,.158,.346,d);p.b(-.19,.1,.16,.19,.14,.345,b);
      p.s(.07,.3,.2,.17,.4,.3,g);p.s(.085,.315,.3,.165,.385,.306,y);p.s(.115,.325,.306,.135,.375,.311,BLK);},
    fuchs(p,a){const c=col.fuchs,o=c[0],d=c[1],bl=c[2],gl=c[3];
      p.legs(.09,.25,.1,-.22,.045,.25,a.sw,d);
      p.b(-.14,.24,-.3,.14,.5,.2,o);p.b(-.1,.22,.12,.1,.42,.21,WHT);
      p.b(-.15,.36,.18,.15,.62,.44,o);p.b(-.065,.37,.44,.065,.47,.58,WHT);p.b(-.03,.44,.58,.03,.48,.6,BLK);p.s(.07,.36,.44,.15,.45,.446,WHT);
      p.s(.04,.48,.44,.125,.575,.45,d);p.s(.055,.495,.45,.11,.56,.455,gl);p.s(.072,.51,.455,.092,.545,.46,BLK);p.b(-.04,.52,.44,.04,.538,.45,d);
      p.s(.07,.62,.26,.15,.74,.32,o);p.s(.09,.74,.27,.13,.81,.31,BLK);
      const t=p.at(0,.42,-.3,M.rx(-.95+Math.sin(a.t*4)*.12));t.b(-.07,0,-.07,.07,.3,.07,o);t.b(-.075,.3,-.075,.075,.43,.075,WHT);
      p.b(-.09,.5,-.2,.09,.56,.04,bl);p.b(-.08,.51,.04,.08,.55,.046,WHT);p.b(-.092,.5,-.09,.092,.562,-.07,GOLD);},
    dachs(p,a){const c=col.dachs,g=c[0],d=c[1],br=c[2],db=c[3],ro=c[4];
      p.legs(.12,.15,.1,-.22,.055,.15,a.sw,BLK);
      p.b(-.19,.14,-.32,.19,.42,.2,g);p.b(-.08,.42,-.32,.08,.436,.2,d);p.b(-.05,.26,-.4,.05,.36,-.32,g);
      p.b(-.14,.16,.2,.14,.42,.44,WHT);p.b(-.07,.17,.44,.07,.29,.56,WHT);p.b(-.035,.24,.56,.035,.29,.58,BLK);
      p.s(.045,.27,.2,.115,.426,.446,BLK);p.s(.045,.27,.44,.1,.3,.565,BLK);p.s(.07,.33,.446,.095,.36,.451,WHT);
      p.s(.09,.42,.24,.15,.47,.3,BLK);p.s(.09,.47,.24,.15,.486,.3,WHT);
      p.b(-.1,.42,-.2,.1,.58,0,br);p.b(-.105,.535,-.205,.105,.558,.005,ro);p.b(-.045,.58,-.14,.045,.64,-.06,db);},
    kater(p,a){const c=col.kater,g=c[0],d=c[1],l=c[2],e=c[3],r=c[4],lu=a.bite*.14;
      p.legs(.08,.27,.1,-.2,.04,.27,a.sw,g,l);
      p.b(-.13,.26,-.28,.13,.5,.2,g);for(const z of[-.2,-.08,.04])p.b(-.133,.4,z,.133,.505,z+.05,d);
      const t=p.at(0,.46,-.28,M.rx(-.3+Math.sin(a.t*3.5)*.2));t.b(-.035,0,-.035,.035,.4,.035,g);t.b(-.04,.4,-.04,.04,.48,.04,d);
      const h=p.at(0,0,lu);
      h.b(-.14,.4,.16,.14,.66,.4,g);h.b(-.07,.42,.4,.07,.5,.44,l);h.b(-.02,.48,.44,.02,.5,.45,PNK);
      h.s(.05,.53,.4,.115,.585,.406,e);h.s(.075,.53,.406,.09,.585,.411,BLK);h.b(.04,.5,.406,.052,.63,.412,r);
      h.s(.06,.66,.22,.14,.74,.3,g);h.s(.08,.74,.24,.12,.79,.28,g);h.s(.08,.67,.3,.12,.72,.306,PNK);
      p.b(-.146,.35,.09,.146,.42,.19,r);p.b(.1,.28,.11,.17,.36,.17,r);},
    eule(p,a){const c=col.eule,b=c[0],d=c[1],cr=c[2],y=c[3],o=c[4],sh=c[5];
      p.b(-.16,0,-.13,.16,.44,.13,b);p.b(-.11,.02,.13,.11,.24,.14,cr);p.b(-.14,.24,.13,.14,.42,.15,cr);
      p.s(.03,.29,.15,.125,.385,.16,y);p.s(.06,.31,.16,.095,.365,.166,BLK);p.b(-.025,.23,.15,.025,.3,.2,o);
      p.s(.09,.44,-.04,.16,.53,.04,d);p.b(-.08,.02,-.21,.08,.08,-.13,d);p.s(.04,-.05,0,.09,0,.07,o);
      p.b(-.055,.04,.14,.055,.18,.152,sh);p.b(-.02,.07,.152,.02,.15,.157,WHT);p.b(-.04,.1,.152,.04,.12,.157,WHT);
      p.wing(.16,.36,0,.15+a.flap*.75,(q,s)=>{q.b(s>0?0:-.3,-.05,-.11,s>0?.3:0,0,.11,d);q.b(s>0?.3:-.4,-.045,-.08,s>0?.4:-.3,-.005,.08,b);});},
    falter(p,a,pt){const c=col.falter,b=c[0],t=c[1],pk=c[2],y=c[3];
      p.b(-.045,.1,-.16,.045,.2,.14,b);p.b(-.055,.11,.14,.055,.22,.24,b);p.s(.025,.15,.24,.05,.195,.246,WHT);
      p.s(.02,.22,.2,.035,.35,.215,b);p.s(.008,.35,.19,.047,.385,.225,y);
      p.wing(.045,.17,.02,.1+a.flap*.85,(q,s)=>{
        q.b(s>0?0:-.38,0,-.04,s>0?.38:0,.02,.28,t);q.b(s>0?.2:-.32,.02,.06,s>0?.32:-.2,.027,.2,y);q.b(s>0?.06:-.14,.02,.14,s>0?.14:-.06,.027,.24,WHT);
        q.b(s>0?0:-.27,0,-.28,s>0?.27:0,.02,-.04,pk);q.b(s>0?.12:-.2,.02,-.22,s>0?.2:-.12,.027,-.12,y);});
      if(pt)pt.b(-.3,-.04,-.3,.3,.36,.3,[.6,1,.85],.1);},
    molch(p,a){const c=col.molch,k=c[0],y=c[1],o=c[2],fl=c[3],w=Math.sin(a.t*5+a.sw*2)*.3,z=a.sw*.07;
      p.s(.11,.03,.1+z,.26,.11,.18+z,k);p.s(.2,0,.1+z,.28,.035,.21+z,y);p.s(.11,.03,-.22-z,.26,.11,-.14-z,k);p.s(.2,0,-.25-z,.28,.035,-.14-z,y);
      p.b(-.12,.08,-.3,.12,.24,.2,k);p.b(-.125,.2,-.2,-.03,.246,-.08,y);p.b(.02,.2,-.02,.125,.246,.1,y);p.b(-.08,.2,.1,0,.246,.18,o);p.b(.03,.2,-.27,.1,.246,-.19,o);
      p.b(-.14,.08,.2,.14,.26,.44,k);p.s(.05,.26,.26,.13,.267,.36,y);p.s(.095,.19,.4,.146,.255,.446,o);p.s(.115,.2,.446,.135,.245,.45,BLK);
      const t1=p.at(0,.14,-.3,M.ry(w));t1.b(-.08,-.05,-.26,.08,.08,0,k);t1.b(-.04,.08,-.2,.04,.086,-.08,y);
      const t2=t1.at(0,0,-.26,M.ry(w*1.3));t2.b(-.05,-.04,-.22,.05,.06,0,k);
      const f=Math.abs(Math.sin(a.t*13))*.06,t3=t2.at(0,.04,-.2);t3.b(-.06,0,-.06,.06,.12+f,.06,o);t3.b(-.035,.05,-.035,.035,.23+f*2,.035,fl);},
    drache(p,a){const c=col.drache,g=c[0],cr=c[1],r=c[2],e=c[3];
      p.s(.06,-.1,.04,.12,0,.12,g);p.s(.06,-.1,-.18,.12,0,-.1,g);
      p.b(-.14,0,-.24,.14,.3,.18,g);p.b(-.1,-.012,-.2,.1,.02,.16,cr);for(const z of[-.2,-.08,.04])p.b(-.022,.3,z,.022,.37,z+.07,r);
      p.b(-.08,.22,.12,.08,.46,.28,g);p.b(-.11,.38,.16,.11,.58,.42,g);p.b(-.08,.38,.42,.08,.5,.58,g);p.b(-.08,.38,.42,.08,.41,.585,cr);
      p.s(.03,.5,.56,.06,.515,.583,BLK);p.s(.055,.5,.42,.11,.555,.426,e);p.s(.075,.5,.426,.09,.555,.431,BLK);p.s(.05,.58,.14,.095,.72,.2,WHT);
      const t=p.at(0,.12,-.24,M.rx(Math.sin(a.t*3)*.18));t.b(-.05,-.04,-.3,.05,.06,0,g);t.b(-.095,-.03,-.41,.095,.05,-.3,r);
      p.wing(.14,.27,-.02,.2+a.flap*.7,(q,s)=>{q.b(s>0?0:-.42,0,-.15,s>0?.42:0,.025,.13,r);q.b(s>0?0:-.44,.005,.1,s>0?.44:0,.04,.15,g);q.b(s>0?.2:-.24,.005,-.15,s>0?.24:-.2,.035,.1,g);});},
    panther(p,a,pt){const c=col.panther,k=c[0],k2=c[1],e=c[2],v=c[3],lu=a.bite*.16;
      p.legs(.1,.33,.12,-.28,.05,.33,a.sw,k,k2);
      p.b(-.15,.32,-.38,.15,.58,.24,k);for(const z of[-.27,-.1,.07])p.b(-.153,.5,z,.153,.585,z+.045,v);
      const t=p.at(0,.5,-.38,M.rx(-2+Math.sin(a.t*2.5)*.2));t.b(-.035,0,-.035,.035,.46,.035,k);t.b(-.04,.46,-.04,.04,.56,.04,v);
      const h=p.at(0,0,lu);
      h.b(-.14,.44,.2,.14,.68,.46,k);h.b(-.08,.45,.46,.08,.55,.54,k2);h.b(-.03,.52,.54,.03,.55,.55,PNK);h.s(.02,.45,.54,.04,.48,.546,WHT);
      h.s(.05,.57,.46,.125,.615,.466,e);h.s(.08,.57,.466,.095,.615,.47,WHT);h.s(.06,.68,.24,.14,.75,.32,k);h.s(.08,.69,.32,.12,.73,.326,v);
      if(pt)for(let i=0;i<3;i++){const q=(a.t*.9+i/3)%1;pt.b(-.1+i*.06,.3+q*.4,-.5-q*.3,-.02+i*.06,.38+q*.4,-.42-q*.3,[.66,.36,1],.45*(1-q));}},
    /* ---------- neue Arten (Dezember) ---------- */
    maulwurf(p,a,pt){const c=col.maulwurf,f=c[0],d=c[1],n=c[2],h=c[3],l=c[4];
      p.legs(.12,.1,.08,-.16,.045,.1,a.sw,d,n);
      p.b(-.18,.07,-.28,.18,.36,.16,f);p.b(-.14,.1,.14,.14,.32,.36,f);p.b(-.06,.13,.36,.06,.22,.46,d);p.b(-.045,.17,.46,.045,.235,.5,n);
      p.s(.06,.25,.36,.1,.275,.364,BLK);
      p.s(.13,.08,.22,.25,.14,.36,n);p.s(.15,.08,.36,.24,.105,.4,WHT);
      p.b(-.155,.31,.12,.155,.39,.38,h);p.b(-.11,.39,.16,.11,.45,.34,h);p.b(-.16,.31,.36,.16,.33,.42,h);p.b(-.05,.33,.38,.05,.42,.42,l);
      p.b(-.02,.15,-.34,.02,.19,-.28,n);
      if(pt)pt.b(-.09,.32,.42,.09,.43,.5,[1,.95,.6],.35);},
    schnecke(p,a,pt){const c=col.schnecke,b=c[0],sh=c[1],y=c[2],g=c[3],wo=Math.sin(a.t*6)*.02*a.mv;
      p.b(-.11,0,-.32,.11,.09,.34,b);p.b(-.09,.08,.2+wo,.09,.3,.34+wo,b);
      p.s(.035,.3,.29+wo,.055,.46,.31+wo,b);p.s(.02,.44,.28+wo,.07,.5,.33+wo,WHT);p.s(.035,.46,.33+wo,.06,.485,.335+wo,BLK);
      p.b(-.14,.09,-.27,.14,.42,.13,sh);p.b(-.11,.42,-.22,.11,.48,.08,sh);
      p.s(.14,.16,-.18,.146,.36,-.14,y);p.s(.14,.32,-.18,.146,.36,.06,y);p.s(.14,.16,.02,.146,.36,.06,y);p.s(.14,.16,-.1,.146,.2,.06,y);p.s(.14,.2,-.06,.146,.28,-.02,y);
      p.b(-.03,.48,-.22,.03,.486,.08,WHT);
      p.s(.04,.13,-.31,.08,.18,-.36,g);
      if(pt&&a.mv>.2)for(let i=0;i<3;i++){const q=(a.t*2+i/3)%1;pt.b(-.07+i*.05,.12+q*.1,-.38-q*.35,-.03+i*.05,.16+q*.1,-.34-q*.35,[.9,.9,.9],.5*(1-q));}},
    wiesel(p,a){const c=col.wiesel,o=c[0],cr=c[1],dk=c[2],r=c[3],sil=c[4];
      p.legs(.08,.16,.14,-.2,.035,.16,a.sw,dk);
      p.b(-.11,.15,-.34,.11,.33,.22,o);p.b(-.08,.14,-.22,.08,.16,.18,cr);
      p.b(-.1,.22,.2,.1,.42,.42,o);p.b(-.06,.22,.42,.06,.31,.5,cr);p.b(-.025,.28,.5,.025,.31,.52,BLK);
      p.s(.045,.35,.42,.08,.38,.426,BLK);p.s(.06,.42,.26,.1,.47,.32,o);
      const t=p.at(0,.27,-.34,M.rx(-.6+Math.sin(a.t*3)*.15));t.b(-.04,0,-.04,.04,.26,.04,o);t.b(-.045,.26,-.045,.045,.34,.045,dk);
      p.b(-.12,.33,-.12,.12,.39,-.05,r);p.s(.06,.33,-.05,.12,.39,.1,r);p.s(.06,.33,.1,.12,.39,.16,sil);},
    igel(p,a){const c=col.igel,br=c[0],fa=c[1],sp=c[2],tp=c[3],fl=Math.sin(a.t*17)>.3;
      p.legs(.09,.08,.08,-.1,.035,.08,a.sw,fa);
      p.b(-.17,.06,-.22,.17,.32,.14,br);
      for(let i=0;i<4;i++)for(let j=0;j<3;j++){const x=-.11+j*.11,z=-.18+i*.1,h=.09+((i+j)%2)*.04;p.b(x-.03,.32,z-.03,x+.03,.32+h,z+.03,sp);p.b(x-.016,.32+h,z-.016,x+.016,.36+h,z+.016,fl&&(i+j)%2?WHT:tp);}
      for(const z of[-.18,-.06,.06])p.s(.17,.12+(z<0?.08:0),z-.03,.24,.18+(z<0?.08:0),z+.03,sp);
      p.b(-.12,.08,.14,.12,.26,.3,fa);p.b(-.05,.1,.3,.05,.18,.38,fa);p.b(-.025,.14,.38,.025,.18,.4,BLK);p.s(.05,.19,.3,.085,.23,.304,BLK);},
    specht(p,a){const c=col.specht,k=c[0],r=c[1],bk=c[2],wd=c[3],sil=c[4];
      p.b(-.1,0,-.14,.1,.3,.12,k);p.b(-.07,.02,.12,.07,.22,.13,WHT);p.b(-.09,.28,-.06,.09,.46,.12,k);p.s(.09,.32,-.02,.094,.4,.08,WHT);
      p.b(-.07,.46,-.06,.07,.5,.08,r);p.b(-.02,.36,.12,.02,.4,.3,bk);p.s(.045,.39,.12,.08,.43,.124,WHT);p.s(.055,.4,.124,.075,.42,.128,BLK);
      p.b(-.06,-.08,-.22,.06,.06,-.14,k);
      p.b(-.012,-.06,-.32,.012,-.036,.34,wd);p.b(-.025,-.07,.34,.025,-.025,.4,sil);p.b(-.035,-.065,-.34,.035,-.03,-.24,r);
      p.wing(.1,.22,0,.15+a.flap*.8,(q,s)=>{q.b(s>0?0:-.32,-.04,-.1,s>0?.32:0,0,.1,k);q.b(s>0?.1:-.22,-.002,-.06,s>0?.22:-.1,.004,.06,WHT);});},
    hase(p,a){const c=col.hase,w=c[0],pk=c[1],sc=c[2],ey=c[3];
      p.legs(.08,.1,.1,-.12,.04,.1,a.sw,w,pk);p.s(.08,0,-.2,.15,.05,-.04,w);
      p.b(-.15,.1,-.22,.15,.36,.14,w);p.b(-.13,.26,.1,.13,.5,.34,w);
      const e=Math.sin(a.t*2)*.1;
      for(const sg of[1,-1]){const q=p.at(.07*sg,.5,.2,M.rz(-e*sg));q.b(-.03,0,-.03,.03,.3,.03,w);q.b(-.015,.03,.03,.015,.27,.035,pk);}
      p.s(.05,.4,.34,.1,.45,.346,ey);p.s(.065,.41,.346,.085,.44,.35,BLK);p.b(-.02,.34,.34,.02,.37,.35,pk);
      p.b(-.155,.26,.04,.155,.32,.2,sc);p.b(.08,.12,.16,.14,.28,.21,sc);
      p.b(-.06,.18,-.28,.06,.3,-.22,WHT);},
    krabbe(p,a,pt){const c=col.krabbe,r=c[0],gl=c[1],dk=c[2],fy=c[3];
      for(let i=0;i<3;i++){const z=-.12+i*.1,w=(i%2?1:-1)*a.sw*.08;p.s(.2,.02+w,z,.32,.06+w,z+.04,dk);p.s(.3,0,z,.34,.08,z+.04,dk);}
      p.b(-.22,.08,-.16,.22,.26,.16,r);p.b(-.16,.26,-.12,.16,.3,.12,r);
      p.b(-.12,.3,-.015,.1,.306,.015,gl);p.b(-.015,.3,-.1,.015,.306,.08,gl);p.b(.04,.3,.02,.12,.306,.05,gl);p.b(-.18,.12,.16,.18,.15,.162,gl);
      p.s(.06,.26,.12,.085,.36,.145,r);p.s(.05,.36,.11,.095,.41,.155,BLK);p.s(.06,.38,.155,.08,.4,.158,WHT);
      const o=Math.max(0,Math.sin(a.t*4))*.06;
      p.s(.14,.1,.16,.28,.2,.3,r);p.s(.16,.1,.3,.21,.18,.4+o,r);p.s(.23,.14,.3,.28,.2,.38,r);p.s(.16,.1,.38+o,.21,.13,.41+o,gl);
      if(pt)for(let i=0;i<4;i++){const q=(a.t*1.6+i/4)%1,x=-.1+((i*7)%4)*.06;pt.b(x,.3+q*.3,-.04,x+.05,.36+q*.3,.02,i%2?[1,.75,.2]:[1,.45,.1],.6*(1-q));}},
    schildi(p,a){const c=col.schildi,sh=c[0],pl=c[1],sk=c[2],cl=c[3],li=c[4];
      p.legs(.15,.1,.13,-.13,.05,.1,a.sw*.5,sk);
      p.b(-.23,.08,-.24,.23,.3,.22,sh);p.b(-.18,.3,-.19,.18,.37,.17,sh);
      p.b(-.235,.08,-.12,.235,.24,-.08,pl);p.b(-.235,.08,.06,.235,.24,.1,pl);p.b(-.24,.08,-.25,.24,.11,.23,li);
      p.b(-.1,.37,-.01,-.015,.385,.07,cl);p.b(.015,.37,-.01,.1,.385,.07,cl);p.b(-.1,.37,-.11,-.015,.385,-.03,cl);p.b(.015,.37,-.11,.1,.385,-.03,cl);p.b(-.012,.37,-.18,.012,.38,-.1,pl);
      p.b(-.08,.12,.22,.08,.27,.39,sk);p.s(.04,.21,.39,.07,.24,.394,BLK);p.b(-.04,.15,.39,.04,.165,.394,pl);
      p.b(-.055,.13,.39,.055,.25,.41,GOLD);p.b(-.03,.16,.41,.03,.22,.415,GOLD2);
      p.b(-.03,.12,-.3,.03,.16,-.24,sk);},
    qualle(p,a,pt){const c=col.qualle,b=c[0],in1=c[1],tn=c[2],dk=c[3],q=pt||p;
      q.b(-.21,.22,-.21,.21,.48,.21,b,.62);q.b(-.16,.48,-.16,.16,.56,.16,b,.62);
      p.b(-.1,.28,-.1,.1,.42,.1,in1);p.b(-.13,.345,-.01,.13,.355,.01,WHT);p.b(-.01,.345,-.13,.01,.355,.13,WHT);p.b(-.01,.22,-.01,.01,.48,.01,WHT);
      p.s(.06,.34,.21,.11,.4,.216,dk);p.s(.075,.37,.216,.095,.39,.22,WHT);p.b(-.04,.29,.21,.04,.305,.216,dk);
      for(let i=0;i<6;i++){const an=i*1.047,x=Math.cos(an)*.13,z=Math.sin(an)*.13,t=p.at(x,.23,z,M.rx(Math.sin(a.t*3+i)*.3));t.b(-.02,-.32,-.02,.02,0,.02,tn);t.b(-.025,-.36,-.025,.025,-.32,.025,in1);}},
    fisch(p,a,pt){const c=col.fisch,t=c[0],bl=c[1],fn=c[2],lp=c[3];
      p.b(-.18,.08,-.2,.18,.42,.2,t);p.b(-.14,.08,-.16,.14,.1,.16,bl);p.b(-.14,.1,.2,.14,.22,.21,bl);
      for(const x of[-.12,0,.12])for(const y of[.2,.34])p.b(x-.015,y-.015,-.215,x+.015,y+.015,-.2,bl);
      p.b(-.06,.18,.2,.06,.27,.26,lp);p.b(-.03,.21,.26,.03,.24,.265,BLK);
      p.s(.1,.27,.2,.17,.36,.206,WHT);p.s(.12,.29,.206,.15,.33,.21,BLK);p.b(-.02,.42,-.1,.02,.5,.08,fn);
      p.wing(.18,.24,.02,.3+a.flap*.4,(q,s)=>q.b(s>0?0:-.14,-.02,-.06,s>0?.14:0,.02,.08,fn));
      const tl=p.at(0,.25,-.2,M.ry(Math.sin(a.t*6)*.4));tl.b(-.02,-.13,-.18,.02,.13,0,fn);
      if(pt)for(let i=0;i<3;i++){const q=(a.t*.7+i/3)%1,s=.03+i*.01;pt.b(.12-i*.08-s,.5+q*.5,.12-s,.12-i*.08+s,.5+q*.5+2*s,.12+s,[.8,.97,1],.5*(1-q));}},
    phoenix(p,a,pt){const c=col.phoenix,r=c[0],o=c[1],gd=c[2],st=c[3];
      p.b(-.11,0,-.16,.11,.32,.14,r);p.b(-.08,.04,.14,.08,.26,.15,gd);p.b(-.03,.1,.15,.03,.22,.157,st);p.b(-.06,.14,.15,.06,.18,.157,st);
      p.b(-.09,.3,-.04,.09,.46,.14,r);p.b(-.02,.46,-.08,.02,.62,.06,o);p.b(-.02,.54,-.14,.02,.58,-.06,gd);p.b(-.02,.6,-.02,.02,.66,.04,gd);
      p.b(-.03,.34,.14,.03,.4,.24,gd);p.s(.06,.38,.12,.094,.42,.144,WHT);p.s(.07,.39,.144,.09,.41,.148,BLK);
      p.wing(.11,.24,0,.2+a.flap*.8,(q,s)=>{q.b(s>0?0:-.36,-.03,-.12,s>0?.36:0,.01,.12,r);q.b(s>0?.2:-.48,-.025,-.1,s>0?.48:-.2,.005,.1,o);q.b(s>0?.4:-.56,-.02,-.06,s>0?.56:-.4,0,.06,gd);});
      const tl=p.at(0,.08,-.16,M.rx(.55+Math.sin(a.t*3)*.15));tl.b(-.04,-.02,-.36,.04,.02,0,o);tl.b(-.1,-.015,-.46,-.05,.015,-.1,r);tl.b(.05,-.015,-.46,.1,.015,-.1,r);tl.b(-.04,-.02,-.5,.04,.02,-.36,gd);
      if(pt)for(let i=0;i<4;i++){const q=(a.t*1.2+i/4)%1;pt.b(-.04+i*.02,-.05-q*.2,-.4-q*.3,.0+i*.02,-.01-q*.2,-.36-q*.3,i%2?[1,.85,.3]:[1,.4,.1],.6*(1-q));}}
  };
  /* Arten: rar 0 gewöhnlich bis 3 legendär, bon Bonus-Sorte, fly flattert, hop hüpft, sc Größe */
  const KINDS=[
    {id:'maus',name:'Münzmaus',rar:0,bon:'coins',sc:1.15},
    {id:'kaefer',name:'Flitzkäfer',rar:0,bon:'speed',sc:1.15},
    {id:'ferkel',name:'Schnüffelferkel',rar:0,bon:'collect',sc:1.05},
    {id:'kroete',name:'Mooskröte',rar:0,bon:'heal',sc:1.2,hop:true},
    {id:'fuchs',name:'Lernfuchs',rar:1,bon:'xp',sc:1.05},
    {id:'dachs',name:'Beutedachs',rar:1,bon:'drop',sc:1.15},
    {id:'kater',name:'Raufkater',rar:1,bon:'fight',sc:1.05},
    {id:'eule',name:'Wacheule',rar:2,bon:'guard',sc:1.25,fly:true},
    {id:'falter',name:'Lichtfalter',rar:2,bon:'heal',sc:1.25,fly:true,noIconFx:true},
    {id:'molch',name:'Funkenmolch',rar:2,bon:'dmg',sc:1.3},
    {id:'drache',name:'Schatzdrache',rar:3,bon:'coins',sc:1.2,fly:true},
    {id:'panther',name:'Schattenpanther',rar:3,bon:'fight',sc:1.1},
    /* neue Arten mit echten Fertigkeiten */
    {id:'maulwurf',name:'Erzmaulwurf',rar:0,bon:'ore',sc:1.15},
    {id:'schnecke',name:'Turboschnecke',rar:0,bon:'stam',sc:1.2},
    {id:'wiesel',name:'Magnetwiesel',rar:0,bon:'magnet',sc:1.1},
    {id:'igel',name:'Funkenigel',rar:1,bon:'spark',sc:1.2},
    {id:'specht',name:'Pfeilspecht',rar:1,bon:'arrows',sc:1.2,fly:true,iconFlap:-.6},
    {id:'hase',name:'Schneehase',rar:1,bon:'cold',sc:1.15,hop:true},
    {id:'krabbe',name:'Glutkrabbe',rar:1,bon:'fire',sc:1.2},
    {id:'schildi',name:'Kleeschildkröte',rar:2,bon:'chest',sc:1.15},
    {id:'qualle',name:'Frostqualle',rar:2,bon:'slow',sc:1.2,fly:true},
    {id:'fisch',name:'Blubberfisch',rar:2,bon:'bubble',sc:1.15,fly:true,noIconFx:true},
    {id:'phoenix',name:'Sternenphönix',rar:3,bon:'revive',sc:1.2,fly:true,iconFlap:-1.7,noIconFx:true}
  ];
  /* Name der Fertigkeit, kurz */
  const SKILL={coins:'Münzglück',xp:'Schlaukopf',drop:'Beutenase',heal:'Heilen',speed:'Flinke Füße',dmg:'Stärke',fight:'Mitkämpfen',collect:'Einsammeln',guard:'Wache',
    ore:'Erz-Spürnase',stam:'Turbo-Puste',magnet:'Münz-Magnet',spark:'Funkenschlag',arrows:'Pfeil-Bote',cold:'Kälteschutz',fire:'Feuerschutz',chest:'Truhen-Glück',slow:'Frosthauch',bubble:'Schild-Blase',revive:'Zweite Chance'};
  const KIND={};KINDS.forEach((k,i)=>{k.i=i;k.draw=DRAW[k.id];KIND[k.id]=k;});
  const BYRAR=[0,1,2,3].map(r=>KINDS.filter(k=>k.rar===r));

  const strOf=(k,s)=>{const K=KIND[k];return CFG.str[K.rar]*(1+CFG.starPlus*(s||0))*CFG.f[K.bon];};
  const guardCd=v=>Math.round(CFG.guardCd/(1+v)*10)/10;
  /* Werte der neuen Fertigkeiten je Stufe L */
  function ab(k,L){
    L=L||0;const b=KIND[k].bon,A=CFG[b];
    switch(b){
      case'ore':case'magnet':return{r:A.r+A.rL*L};
      case'stam':return{p:A.p+A.pL*L};
      case'spark':return{cd:Math.max(1,A.cd-A.cdL*L),dmg:A.dmg+A.dmgL*L,r:A.r};
      case'arrows':return{p:Math.min(A.max,A.p+A.pL*L)};
      case'cold':case'fire':return{p:Math.min(1,A.p+A.pL*L)};
      case'chest':return{c:Math.round((A.c+A.cLv*Math.max(1,G.S.level|0))*(1+A.cL*L)),egg:A.egg+A.eggL*L};
      case'slow':return{r:A.r+A.rL*L,p:Math.min(.6,A.p+A.pL*L)};
      case'bubble':return{p:A.p+A.pL*L,cd:Math.max(4,A.cd-A.cdL*L)};
      case'revive':return{cd:Math.max(60,A.cd-A.cdL*L),heal:Math.min(1,A.heal+A.healL*L)};
    }
    return{};
  }
  const legDrop=(k,L)=>KIND[k].rar===3?CFG.legDrop+CFG.legDropLv*(L||0):0;
  const pr=v=>kom(Math.round(v*1000)/10);
  function bonusText(k,s){
    const K=KIND[k];let t=skillText(k,s);
    if(K.rar===3)t+=' · Legendär: +'+pr(legDrop(k,s))+' % Beute-Chance';
    return t;
  }
  function skillText(k,s){
    const K=KIND[k],v=strOf(k,s),p=pc(v),a=ab(k,s);
    switch(K.bon){
      case'ore':return'zeigt Erzbrocken in '+kom(a.r)+' Blöcken mit Lichtsäulen';
      case'stam':return'Ausdauer kommt '+pr(a.p)+' % schneller wieder';
      case'magnet':return'zieht Münzen aus '+kom(a.r)+' Blöcken zu dir';
      case'spark':return'alle '+kom(Math.round(a.cd*10)/10)+' s ein Funke auf einen Zombie: '+pr(a.dmg)+' % deines Schadens';
      case'arrows':return pr(a.p)+' % Chance: ein Pfeil kommt zurück';
      case'cold':return a.p>=1?'Kälte schadet dir gar nicht mehr':'Kälte schadet dir '+pr(a.p)+' % weniger';
      case'fire':return a.p>=1?'Hitze, Feuer und Magma schaden dir gar nicht mehr':'Hitze, Feuer und Magma schaden dir '+pr(a.p)+' % weniger';
      case'chest':return'jede Truhe: +'+fmt(a.c)+' Münzen extra und '+pr(a.egg)+' % Chance auf ein Begleiter-Ei';
      case'slow':return'Zombies in '+kom(a.r)+' Blöcken laufen '+pr(a.p)+' % langsamer';
      case'bubble':return'Schild-Blase fängt '+pr(a.p)+' % deines Lebens an Schaden ab, kommt nach '+kom(a.cd)+' s wieder';
      case'revive':return'rettet dich vor dem Umfallen, dann hast du '+pr(a.heal)+' % Leben (alle '+kom(Math.round(a.cd/6)/10)+' Minuten)';
      case'coins':return'+'+p+' % Münzen';
      case'xp':return'+'+p+' % XP';
      case'drop':return'+'+p+' % Beute von Zombies';
      case'heal':return'heilt dich: '+p+' % Leben pro Sekunde';
      case'speed':return'+'+p+' % Lauftempo';
      case'dmg':return'+'+p+' % Schaden';
      case'fight':return'kämpft mit: '+p+' % deines Schadens pro Biss';
      case'collect':return'sammelt Münzen und Sachen ein, +'+p+' % Münzen dabei';
      case'guard':return'fängt alle '+kom(guardCd(v))+' Sekunden einen Treffer ab';
    }
    return'';
  }
  /* Stufe als „+3“ am Namen und Fortschritt „4 von 6 für +3“ */
  const plus=s=>s>0?' <span class="cmst">+'+s+'</span>':'';
  function progTxt(p){const s=p.s;if(s>=CFG.maxStars)return'höchste Stufe +'+CFG.maxStars;return(p.n|0)+' von '+CFG.need[s+1]+' für +'+(s+1);}
  function progBar(p){const s=p.s,b=CFG.need[Math.min(CFG.maxStars,s+1)],q=s>=CFG.maxStars?1:clamp(((p.n|0))/b,0,1);
    return'<span class="cmbar"><i style="width:'+Math.round(q*100)+'%"></i><b>'+progTxt(p)+'</b></span>';}

  /* ---------- Bilder: dieselben Block-Figuren, schräg von vorn auf ein kleines Canvas gemalt ---------- */
  const FC=[[1,3,7,5],[0,4,6,2],[2,6,7,3],[0,1,5,4],[4,5,7,6],[0,2,3,1]];
  function IconMesh(){this.q=[];}
  IconMesh.prototype.box=function(m,x0,y0,z0,x1,y1,z1,c,al){
    const p=[];
    for(let i=0;i<8;i++){let x=i&1?x1:x0,y=i&2?y1:y0,z=i&4?z1:z0;
      if(m){const X=m[0]*x+m[4]*y+m[8]*z+m[12],Y=m[1]*x+m[5]*y+m[9]*z+m[13],Z=m[2]*x+m[6]*y+m[10]*z+m[14];x=X;y=Y;z=Z;}
      p.push([x,y,z]);}
    this.q.push({p,c,al:al===undefined?1:al});
  };
  IconMesh.prototype.paint=function(cv,yaw,pitch,pad){
    const ca=Math.cos(yaw),sa=Math.sin(yaw),cb=Math.cos(pitch),sb=Math.sin(pitch),faces=[];
    let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
    for(const b of this.q){
      const v=b.p.map(p=>{const x=p[0]*ca+p[2]*sa,z=-p[0]*sa+p[2]*ca;return[x,p[1]*cb-z*sb,p[1]*sb+z*cb];});
      for(const p of v){if(p[0]<x0)x0=p[0];if(p[0]>x1)x1=p[0];if(p[1]<y0)y0=p[1];if(p[1]>y1)y1=p[1];}
      let mx=0,my=0,mz=0;for(const p of v){mx+=p[0]/8;my+=p[1]/8;mz+=p[2]/8;}
      for(const F of FC){
        const a=v[F[0]],bb=v[F[1]],d=v[F[3]],ux=bb[0]-a[0],uy=bb[1]-a[1],uz=bb[2]-a[2],wx=d[0]-a[0],wy=d[1]-a[1],wz=d[2]-a[2];
        let nx=uy*wz-uz*wy,ny=uz*wx-ux*wz,nz=ux*wy-uy*wx;const l=hyp(nx,ny,nz);if(l<1e-9)continue;nx/=l;ny/=l;nz/=l;
        const fx=(a[0]+bb[0]+v[F[2]][0]+d[0])/4,fy=(a[1]+bb[1]+v[F[2]][1]+d[1])/4,fz=(a[2]+bb[2]+v[F[2]][2]+d[2])/4;
        if(nx*(fx-mx)+ny*(fy-my)+nz*(fz-mz)<0){nx=-nx;ny=-ny;nz=-nz;}
        if(nz<=.02)continue;
        faces.push({z:fz,pts:F.map(i=>v[i]),sh:clamp(.6+.3*ny+.16*nz-.12*nx,.42,1.08),c:b.c,al:b.al});
      }
    }
    faces.sort((a,b)=>a.z-b.z);
    const W=cv.width,H=cv.height,g=cv.getContext('2d'),sc=Math.min((W-2*pad)/(x1-x0),(H-2*pad)/(y1-y0)),ox=W/2-(x0+x1)/2*sc,oy=H/2+(y0+y1)/2*sc;
    g.lineJoin='round';
    for(const f of faces){
      g.globalAlpha=f.al;g.beginPath();f.pts.forEach((p,i)=>{const x=ox+p[0]*sc,y=oy-p[1]*sc;if(i)g.lineTo(x,y);else g.moveTo(x,y);});g.closePath();
      const r=Math.round(clamp(f.c[0]*f.sh,0,1)*255),gg=Math.round(clamp(f.c[1]*f.sh,0,1)*255),b=Math.round(clamp(f.c[2]*f.sh,0,1)*255);
      g.fillStyle='rgb('+r+','+gg+','+b+')';g.fill();g.strokeStyle='rgba(0,0,0,.28)';g.lineWidth=Math.max(1,W/96);g.stroke();
    }
    g.globalAlpha=1;
  };
  const cvCache={},urlCache={};
  function petCanvas(id,size){
    const key=id+':'+size;if(cvCache[key])return cvCache[key];
    const cv=document.createElement('canvas');cv.width=cv.height=size;
    const K=KIND[id],im=new IconMesh(),p=pen(im,M.id(),1);
    try{K.draw(p,{t:.4,sw:.25,mv:0,flap:K.iconFlap!==undefined?K.iconFlap:.35,bite:0},K.noIconFx?null:p);im.paint(cv,-.62,.36,size*.07);}catch(e){console.error('Mod-Fehler',e);}
    return cvCache[key]=cv;
  }
  function petUrl(id){if(!urlCache[id]){try{urlCache[id]=petCanvas(id,96).toDataURL();}catch(e){urlCache[id]='';}}return urlCache[id];}
  /* Ei als 2D-Bild: x,y Mitte, r halbe Breite */
  function eggPath(g,x,y,r){g.beginPath();g.moveTo(x,y-r*1.32);g.bezierCurveTo(x+r*.95,y-r*1.32,x+r*1.12,y+r*.2,x+r,y+r*.5);g.bezierCurveTo(x+r*.8,y+r*1.28,x-r*.8,y+r*1.28,x-r,y+r*.5);g.bezierCurveTo(x-r*1.12,y+r*.2,x-r*.95,y-r*1.32,x,y-r*1.32);g.closePath();}
  function eggDraw(g,x,y,r,gold){
    eggPath(g,x,y,r);g.fillStyle=gold?'#f4c430':'#f1e7cb';g.fill();
    g.save();g.clip();
    g.fillStyle=gold?'#c8961a':'#d9c9a0';g.beginPath();g.ellipse(x+r*.5,y+r*.55,r*.9,r*1.1,0,0,TAU);g.fill();
    eggPath(g,x-r*.12,y-r*.1,r*.96);g.fillStyle=gold?'#f4c430':'#f1e7cb';g.fill();
    const sp=gold?['#fff3b0','#fff3b0','#ffffff']:['#5aa6ff','#bf7dff','#6cc04a'];
    [[-.45,-.5,.2],[.35,-.15,.26],[-.3,.45,.24],[.3,.75,.16],[.05,-.85,.14]].forEach((s,i)=>{g.fillStyle=sp[i%3];g.beginPath();g.ellipse(x+s[0]*r,y+s[1]*r,s[2]*r,s[2]*r*.8,.3,0,TAU);g.fill();});
    g.fillStyle='rgba(255,255,255,.55)';g.beginPath();g.ellipse(x-r*.42,y-r*.62,r*.16,r*.3,.5,0,TAU);g.fill();
    g.restore();
    eggPath(g,x,y,r);g.lineWidth=Math.max(2,r*.09);g.strokeStyle='#0b0f0c';g.stroke();
  }
  const eggUrls=[];
  function eggUrl(gold){const i=gold?1:0;if(!eggUrls[i]){const cv=document.createElement('canvas');cv.width=cv.height=64;try{eggDraw(cv.getContext('2d'),32,34,20,gold);eggUrls[i]=cv.toDataURL();}catch(e){eggUrls[i]='';}}return eggUrls[i];}
  const icon=(url,r)=>'<span class="ic cmi'+(r===undefined?'':' cmb'+r)+'" style="background-image:url('+url+')"></span>';

  /* =====================================================================
     Begleiter bekommen, verschmelzen, freilassen
     ===================================================================== */
  const api={rng:Math.random};
  const byId=id=>D().list.find(p=>p.id===id)||null;
  const act=()=>{const d=D();return d.act?byId(d.act):null;};
  function roll(golden){
    const ch=CFG.chance[golden?1:0];let r=api.rng()*100,rar=0;
    for(let i=0;i<4;i++){if(r<ch[i]){rar=i;break;}r-=ch[i];rar=i;}
    const L=BYRAR[rar];return L[Math.min(L.length-1,Math.floor(api.rng()*L.length))];
  }
  /* Plätze: gleiche Art mit gleicher Stufe liegt als Stapel auf einem Platz */
  function slots(){const g=new Set();for(const p of D().list)g.add(p.k+':'+p.s);return g.size;}
  const isFull=()=>slots()>=CFG.max;
  function add(k,s,golden){
    const d=D(),K=KIND[k];if(!K)return null;s=clamp(s|0,0,CFG.maxStars);
    if(isFull()&&!d.list.some(p=>p.k===k&&p.s===s))return null;
    const pet={id:d.nid++,k,s,n:CFG.need[s],v:Math.round((golden?CFG.goldPrice:CFG.price)*CFG.refund)};
    d.list.push(pet);d.got++;if(K.rar===3)d.leg++;d.top=Math.max(d.top,pet.s);
    if(!act())setAct(pet.id);
    return pet;
  }
  function setAct(id){const d=D();if(id&&!byId(id))return false;d.act=id||0;c.snap=true;c.mode='follow';c.tgt=null;return true;}
  function full(){G.SND.no();G.toast('Alle '+CFG.max+' Plätze sind voll. Verschmilz gleiche Begleiter oder lass einen frei.');}
  /* Ei öffnen: würfelt, legt den Begleiter an und zeigt das Fenster */
  function hatch(golden){
    if(isFull()){full();return null;}
    const K=roll(golden),pet=add(K.id,0,golden);
    if(pet){showWin(pet,!!golden);G.save();}
    return pet;
  }
  /* y geht in x auf: Anzahl zählt zusammen, Glitzer bleibt, x behält seine Nummer */
  const NMAX=()=>CFG.need[CFG.maxStars];
  function absorb(x,y){
    const d=D(),i=d.list.indexOf(y);if(i<0||x===y)return;
    x.n=Math.min(NMAX(),(x.n|0)+(y.n|0));x.s=Math.max(x.s,lvOf(x.n));x.v=(x.v||0)+(y.v||0);if(y.gl)x.gl=1;
    d.list.splice(i,1);if(d.act===y.id)setAct(x.id);
    d.top=Math.max(d.top,x.s);
  }
  function merge(a,b){
    const d=D();if(a===b||!a||!b||d.list.indexOf(a)<0||d.list.indexOf(b)<0||a.k!==b.k)return null;
    let x=a,y=b;if(d.act===b.id||(d.act!==a.id&&(b.n|0)>(a.n|0))){x=b;y=a;}
    if((x.n|0)>=NMAX()||(y.n|0)>=NMAX())return null;
    absorb(x,y);return x;
  }
  /* alle gleichen einer Art in einen: bevorzugt den mitgenommenen, sonst den stärksten. Fertige +5 bleiben für sich */
  function mergeAll(k,pref){
    const d=D(),L=d.list.filter(p=>p.k===k&&(p.n|0)<NMAX());if(L.length<2)return null;
    const a=act();let x=pref&&L.indexOf(pref)>=0?pref:a&&L.indexOf(a)>=0?a:L.reduce((m,p)=>(p.n|0)>(m.n|0)?p:m,L[0]);
    const s0=x.s,rest=L.filter(p=>p!==x).sort((p,q)=>(p.n|0)-(q.n|0));let used=0;
    for(const o of rest){if((x.n|0)>=NMAX())break;absorb(x,o);used++;}
    return used?{pet:x,used,up:x.s-s0}:null;
  }
  function release(p){
    const d=D(),i=d.list.indexOf(p);if(i<0)return 0;
    d.list.splice(i,1);if(d.act===p.id){d.act=0;c.snap=true;}
    const v=p.v||0;if(v>0)G.addCoins(v);return v;
  }

  /* =====================================================================
     Fenster: das Ei wackelt, bricht auf, das Tier erscheint
     ===================================================================== */
  let win=null,winOpen=false,winT=0,winPet=null,winGold=false,shown=false,shownT=0,raf=0,winMode='egg',winUsed=0;
  function note(f,t,at){setTimeout(()=>{if(winOpen)G.beep(f,t,'triangle',.05);},at);}
  function showWin(pet,golden){
    if(!win){
      win=document.createElement('div');win.id='cmWin';win.className='overlay';win.hidden=true;
      win.innerHTML='<div class="panel"><canvas id="cmC" width="240" height="240"></canvas><h2 id="cmT"></h2><div class="cmr" id="cmR"></div><div class="cmn" id="cmN"></div><p class="sub" id="cmB"></p><div class="btns"><button type="button" class="big" id="cmOk">Weiter</button></div></div>';
      document.body.appendChild(win);
      win.querySelector('#cmOk').addEventListener('click',()=>{if(performance.now()-winT<250)return;if(!shown)reveal();else closeWin();});
    }
    winPet=pet;winGold=golden;shown=false;winOpen=true;winT=performance.now();winMode='egg';
    win.querySelector('#cmT').textContent=golden?'Das Goldene Ei wackelt …':'Das Ei wackelt …';
    for(const id of['cmR','cmN','cmB'])win.querySelector('#'+id).textContent='';
    win.querySelector('.panel').style.borderColor='';
    win.hidden=false;
    if(G.state==='play')G.setState('modal');
    for(let i=0;i<4;i++)note(300+i*40,.06,i*300);
    cancelAnimationFrame(raf);raf=requestAnimationFrame(anim);
  }
  function reveal(){
    if(shown||!winPet)return;shown=true;shownT=performance.now();
    const K=KIND[winPet.k],R=RAR[K.rar];
    win.querySelector('#cmT').textContent='Ein Begleiter ist geschlüpft!';
    const r=win.querySelector('#cmR');r.textContent=R.name;r.style.color=R.col;
    win.querySelector('#cmN').textContent=K.name;
    const twin=D().list.filter(p=>p.k===K.id).length;
    win.querySelector('#cmB').textContent=SKILL[K.bon]+': '+bonusText(K.id,0)+(D().act===winPet.id?' · er kommt gleich mit':'')+(twin>1?' · Du hast jetzt '+twin+' davon: Verschmelzen macht ihn stärker!':'');
    win.querySelector('.panel').style.borderColor=R.col;
    G.noise(.12,.12,1800);[523,659,784,1047,1319].slice(0,2+K.rar).forEach((f,i)=>note(f,.14,60+i*110));
  }
  /* Verschmelzen: kleine Kopien fliegen in die Mitte, dann steht die neue Stufe da */
  function showMerge(pet,used,up){
    try{
      showWin(pet,false);winMode='merge';winUsed=used;shown=true;shownT=performance.now();
      const K=KIND[pet.k],R=RAR[K.rar];
      win.querySelector('#cmT').textContent=up>0?'Stärker geworden!':'Verschmolzen!';
      const r=win.querySelector('#cmR');r.textContent=pet.s>0?'+'+pet.s:R.name;r.style.color=pet.s>0?'#f4c430':R.col;
      win.querySelector('#cmN').textContent=K.name+(pet.gl?' (Glitzer)':'');
      win.querySelector('#cmB').textContent=progTxt(pet)+' · '+SKILL[K.bon]+': '+bonusText(K.id,pet.s);
      win.querySelector('.panel').style.borderColor=up>0?'#f4c430':R.col;
      [392,523,659,784,1047].slice(0,up>0?5:3).forEach((f,i)=>note(f,.12,150+i*100));
    }catch(e){console.error('Mod-Fehler',e);}
  }
  function closeWin(){
    if(!winOpen)return false;
    winOpen=false;winPet=null;cancelAnimationFrame(raf);if(win)win.hidden=true;
    if(G.state==='modal')G.setState('play');else if(G.state==='shop'){try{G.renderShop();}catch(e){}}
    return true;
  }
  function anim(){
    if(!winOpen)return;
    if(G.state!=='modal'&&G.state!=='shop'){winOpen=false;winPet=null;win.hidden=true;return;}
    const now=performance.now(),t=(now-winT)/1000;
    if(!shown&&t>=1.7)reveal();
    try{drawWin(t,shown?(now-shownT)/1000:-1);}catch(e){}
    raf=requestAnimationFrame(anim);
  }
  function drawWin(t,ts){
    const cv=win.querySelector('#cmC'),g=cv.getContext('2d'),W=cv.width,cx=W/2;
    g.clearRect(0,0,W,W);
    if(ts<0){
      const k=Math.min(1,t/1.3),a=Math.sin(t*15)*(.04+.2*k);
      g.save();g.translate(cx,W*.86);g.rotate(a);eggDraw(g,0,-W*.3,W*.21,winGold);
      if(t>.9){const n=Math.min(6,Math.floor((t-.9)/.11)+1),pts=[[-.5,-.1],[-.25,.12],[-.05,-.12],[.15,.1],[.32,-.1],[.5,.08],[.62,-.02]];
        g.beginPath();for(let i=0;i<=n;i++){const x=pts[i][0]*W*.3,y=-W*.3+pts[i][1]*W*.3;if(i)g.lineTo(x,y);else g.moveTo(x,y);}
        g.strokeStyle='#0b0f0c';g.lineWidth=3;g.lineJoin='miter';g.stroke();}
      g.restore();return;
    }
    if(winMode==='merge'){drawMerge(g,W,cx,ts);return;}
    const K=KIND[winPet.k],R=RAR[K.rar],k=Math.min(1,ts/.35),e=1-(1-k)*(1-k);
    /* Strahlen in der Farbe der Seltenheit */
    g.save();g.translate(cx,cx);g.rotate(ts*.5);g.fillStyle=R.col;
    for(let i=0;i<10;i++){g.globalAlpha=.16+.1*(i%2)+(K.rar>=2?.08:0);g.beginPath();g.moveTo(0,0);const a0=i*TAU/10,a1=a0+TAU/20;g.lineTo(Math.cos(a0)*W,Math.sin(a0)*W);g.lineTo(Math.cos(a1)*W,Math.sin(a1)*W);g.closePath();g.fill();}
    g.restore();g.globalAlpha=.9;g.fillStyle='#16201a';g.beginPath();g.arc(cx,cx,W*.36*e,0,TAU);g.fill();
    g.globalAlpha=1;g.lineWidth=5;g.strokeStyle=R.col;g.beginPath();g.arc(cx,cx,W*.36*e,0,TAU);g.stroke();
    /* Schalen fliegen weg */
    if(ts<.7){g.fillStyle=winGold?'#f4c430':'#f1e7cb';g.strokeStyle='#0b0f0c';g.lineWidth=2;
      for(let i=0;i<6;i++){const a=i*1.05+.4,d=ts*W*.9,x=cx+Math.cos(a)*d,y=cx+Math.sin(a)*d*.7+ts*ts*W*.9;g.save();g.translate(x,y);g.rotate(ts*8+i);g.fillRect(-9,-6,18,12);g.strokeRect(-9,-6,18,12);g.restore();}}
    const s=W*.62*(e+(k<1?0:Math.sin(ts*3)*.012)),im=petCanvas(K.id,192);
    g.drawImage(im,cx-s/2,cx-s/2,s,s);
    if(K.rar>=2)for(let i=0;i<(K.rar===3?9:5);i++){const q=(ts*.7+i*.37)%1,a=i*2.4,d=W*(.2+.22*((i*37)%10)/10),x=cx+Math.cos(a)*d,y=cx+Math.sin(a)*d-q*18,z=3.2*(1-Math.abs(q-.5)*2);g.fillStyle=i%2?'#ffffff':R.col;g.fillRect(x-z,y-z*.3,z*2,z*.6);g.fillRect(x-z*.3,y-z,z*.6,z*2);}
  }
  function drawMerge(g,W,cx,ts){
    const K=KIND[winPet.k],R=RAR[K.rar],im=petCanvas(K.id,192),fly=.7,k=clamp((ts-fly)/.35,0,1),e=1-(1-k)*(1-k);
    g.save();g.translate(cx,cx);g.rotate(ts*.5);g.fillStyle=winPet.s>0?'#f4c430':R.col;
    for(let i=0;i<12;i++){g.globalAlpha=(.12+.1*(i%2))*e;g.beginPath();g.moveTo(0,0);const a0=i*TAU/12,a1=a0+TAU/24;g.lineTo(Math.cos(a0)*W,Math.sin(a0)*W);g.lineTo(Math.cos(a1)*W,Math.sin(a1)*W);g.closePath();g.fill();}
    g.restore();g.globalAlpha=.9;g.fillStyle='#16201a';g.beginPath();g.arc(cx,cx,W*.36,0,TAU);g.fill();g.globalAlpha=1;
    g.lineWidth=5;g.strokeStyle=R.col;g.beginPath();g.arc(cx,cx,W*.36,0,TAU);g.stroke();
    const n=Math.min(8,Math.max(1,winUsed));
    if(ts<fly)for(let i=0;i<n;i++){const a=i/n*TAU-ts*2,q=ts/fly,d=W*.42*(1-q*q),s=W*.2*(1-q*.4);g.globalAlpha=.9;g.drawImage(im,cx+Math.cos(a)*d-s/2,cx+Math.sin(a)*d-s/2,s,s);}
    g.globalAlpha=1;
    const s=W*(.36+.26*e)+(k<1?0:Math.sin(ts*3)*W*.01);g.drawImage(im,cx-s/2,cx-s/2,s,s);
    if(ts>=fly&&ts<fly+.35){g.globalAlpha=1-(ts-fly)/.35;g.fillStyle='#ffffff';g.beginPath();g.arc(cx,cx,W*.36,0,TAU);g.fill();g.globalAlpha=1;}
    if(winPet.s>0&&k>=1){const z=1+.08*Math.sin(ts*5);g.save();g.translate(W*.78,W*.8);g.scale(z,z);g.font='900 '+Math.round(W*.17)+'px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';
      g.lineWidth=6;g.strokeStyle='#0b0f0c';g.strokeText('+'+winPet.s,0,0);g.fillStyle='#f4c430';g.fillText('+'+winPet.s,0,0);g.restore();}
    if(k>=1)for(let i=0;i<7;i++){const q=(ts*.7+i*.37)%1,a=i*2.4,d=W*(.2+.22*((i*37)%10)/10),x=cx+Math.cos(a)*d,y=cx+Math.sin(a)*d-q*18,z=3.2*(1-Math.abs(q-.5)*2);g.fillStyle=i%2?'#ffffff':'#f4c430';g.fillRect(x-z,y-z*.3,z*2,z*.6);g.fillRect(x-z*.3,y-z,z*.6,z*2);}
  }
  document.addEventListener('keydown',e=>{
    if(!winOpen||e.repeat||performance.now()-winT<250)return;
    if(e.code==='Enter'||e.code==='Space'||e.code==='KeyE'||e.code==='KeyF'){e.preventDefault();if(!shown)reveal();else closeWin();}
  });

  /* =====================================================================
     Der Begleiter in der Welt: folgt, kämpft, sammelt
     ===================================================================== */
  const c={x:0,z:0,y:0,yaw:0,walk:0,mv:0,mode:'follow',tgt:null,biteCd:0,biteT:0,think:0,stuck:0,lost:0,snap:true,going:false,
    still:0,px:0,pz:0,spot:null,spotYaw:0,direct:true,pops:0,bites:0,picked:0};
  const crumbs=[],tmp={x:0,z:0,y:0};
  let guardT=0,guards=0,healAcc=0,healFx=0;
  const gnd=(x,z)=>Math.max(0,G.groundAt(x,z));
  const isW=(x,z)=>G.tileAt(x,z)==='W';
  const side=(ax,az,bx,bz)=>G.inLager(ax,az)===G.inLager(bx,bz);
  function freeAt(x,z,y,r){tmp.x=x;tmp.z=z;tmp.y=y;G.collide(tmp,r,false);return hyp(tmp.x-x,tmp.z-z)<.03;}
  /* Boden zwischen zwei Punkten ohne Stufe und (für Läufer) ohne Lava? */
  function clearLine(ax,az,bx,bz,fly){
    const d=hyp(bx-ax,bz-az),n=Math.max(1,Math.ceil(d/.9));let g0=gnd(ax,az);
    for(let i=1;i<=n;i++){const x=ax+(bx-ax)*i/n,z=az+(bz-az)*i/n,g=gnd(x,z);
      if(Math.abs(g-g0)>1.3)return false;if(!fly&&G.W.lava&&isW(x,z))return false;g0=g;}
    return true;
  }
  const reach=(x,z,fly)=>side(c.x,c.z,x,z)&&!G.losBlocked(c.x,c.z,x,z)&&clearLine(c.x,c.z,x,z,fly);
  /* neben den Spieler setzen (Start, Weltwechsel, zu weit weg, kein Weg) */
  function place(pop,fly){
    c.snap=false;
    const s=Math.sin(P.yaw),co=Math.cos(P.yaw),gp=gnd(P.x,P.z);let fx=P.x,fz=P.z;
    for(const o of[[-1,1.1],[-1,-1.1],[0,1.4],[0,-1.4],[-1.5,0],[1.3,1],[1.3,-1]]){
      const x=P.x+s*o[0]+co*o[1],z=P.z-co*o[0]+s*o[1];
      if(x<1||z<1||x>G.WX-1||z>G.WZ-1||!side(P.x,P.z,x,z)||G.losBlocked(P.x,P.z,x,z))continue;
      if(Math.abs(gnd(x,z)-gp)>.6||(isW(x,z)&&!fly&&(G.W.lava||!isW(P.x,P.z))))continue;
      if(!freeAt(x,z,gp,.28))continue;
      fx=x;fz=z;break;
    }
    c.x=fx;c.z=fz;c.y=isW(fx,fz)?(fly?0:-.35):gnd(fx,fz);c.yaw=Math.atan2(P.x-fx,P.z-fz);
    c.mode='follow';c.tgt=null;c.stuck=0;c.lost=0;c.going=false;c.spot=null;c.still=0;c.px=P.x;c.pz=P.z;c.think=0;c.direct=true;crumbs.length=0;
    if(pop){c.pops++;G.puff(fx,c.y+.5,fz,[1,1,1],6);}
  }
  function turn(a,rate){let d=(a-c.yaw)%TAU;if(d>Math.PI)d-=TAU;if(d<-Math.PI)d+=TAU;c.yaw+=clamp(d,-rate,rate);}
  /* Passt ein Essen noch in die Slots? Sonst würde er es immer wieder versuchen. */
  function canTake(d){
    const it=d.it;if(!it||it.k!=='food')return true;
    const S=G.S,f=G.FOODS[it.id];if(!f)return true;
    if(S.hot.indexOf(it.id)>=0)return(S.food[it.id]||0)<f.max;
    for(let i=1;i<G.slotCount();i++)if(!S.hot[i])return true;
    return false;
  }
  const SPOTS=[[1.5,1.7],[1.1,2],[1.6,-1.8],[.2,1.9]];
  function findSpot(fly){
    const s=Math.sin(P.yaw),co=Math.cos(P.yaw),gp=gnd(P.x,P.z),dog=G.shared.pets&&G.shared.pets.dog;
    for(const o of SPOTS){
      const x=P.x+s*o[0]+co*o[1],z=P.z-co*o[0]+s*o[1];
      if(x<1||z<1||x>G.WX-1||z>G.WZ-1||!side(P.x,P.z,x,z)||G.losBlocked(P.x,P.z,x,z))continue;
      if(Math.abs(gnd(x,z)-gp)>.5||(isW(x,z)&&!fly&&(G.W.lava||!isW(P.x,P.z))))continue;
      if(!freeAt(x,z,gp,.3)||(dog&&hyp(dog.x-x,dog.z-z)<.75))continue;
      return{x,z};
    }
    return null;
  }
  function think(K,v,pd){
    const fly=!!K.fly;
    c.direct=reach(P.x,P.z,fly);
    if(c.direct)crumbs.length=0;
    else while(crumbs.length>1&&reach(crumbs[1].x,crumbs[1].z,fly))crumbs.shift();
    if(pd>CFG.range+4){c.mode='follow';c.tgt=null;return;}
    if(K.bon==='fight'){
      let best=null,bd=1e9;
      for(const z of G.zombies){
        if(z.dying>0||z.dead||!(z.hp>1)||hyp(z.x-P.x,z.z-P.z)>CFG.fightRange||Math.abs((z.y||0)-P.y)>2.5)continue;
        const d=hyp(z.x-c.x,z.z-c.z);if(d>=bd||!reach(z.x,z.z,fly))continue;
        best=z;bd=d;}
      c.mode=best?'fight':'follow';c.tgt=best;
    }else if(K.bon==='collect'){
      let best=null,bd=1e9;const T=G.time,gp=gnd(P.x,P.z);
      for(const d of G.drops){
        if(d.fall>0||d._cNo>T||hyp(d.x-P.x,d.z-P.z)>CFG.range||Math.abs((d.gy||0)-gp)>2.5)continue;
        const dd=hyp(d.x-c.x,d.z-c.z);if(dd>=bd||!reach(d.x,d.z,fly)||!canTake(d))continue;
        best=d;bd=dd;}
      c.mode=best?'fetch':'follow';c.tgt=best;
    }else{c.mode='follow';c.tgt=null;}
  }
  /* Biss des Kämpfers: nie der letzte Schlag, der bleibt dem Spieler (so geht keine XP verloren) */
  function bite(z,v){
    c.biteCd=CFG.biteEvery;
    const dm=Math.min(Math.round(v*G.damage()),Math.ceil(z.hp)-1);
    if(dm<1){c.tgt=null;c.mode='follow';return;}
    c.biteT=.25;c.bites++;
    G.hurtZombie(z,dm,false);G.beep(210,.06,'square',.04,-80);
  }
  function grab(d,v){
    const i=G.drops.indexOf(d);c.tgt=null;c.mode='follow';if(i<0)return;
    if(!d.it&&d.c>0&&!d._cB){d._cB=true;d.c*=1+v;}
    let ok=false;try{ok=G.pickDrop(d);}catch(e){console.error('Mod-Fehler',e);}
    if(ok){const j=G.drops.indexOf(d);if(j>=0)G.drops.splice(j,1);c.picked++;}else d._cNo=G.time+10;
  }
  function move(dt,K,v){
    const fly=!!K.fly;
    if(c.snap)place(false,fly);
    if(hyp(P.x-c.px,P.z-c.pz)>dt*.6){c.still=0;c.spot=null;}else c.still+=dt;
    c.px=P.x;c.pz=P.z;
    /* Spur des Spielers: so findet er durch Türen, über Treppen und um Ecken */
    const lc=crumbs[crumbs.length-1];
    if(!lc||hyp(P.x-lc.x,P.z-lc.z)>.8){crumbs.push({x:P.x,z:P.z});if(crumbs.length>90)crumbs.shift();}
    let pd=hyp(P.x-c.x,P.z-c.z);
    if(pd>CFG.tele){place(true,fly);pd=hyp(P.x-c.x,P.z-c.z);}
    c.think-=dt;if(c.think<=0){c.think=.2;think(K,v,pd);}
    if(c.biteCd>0)c.biteCd-=dt;if(c.biteT>0)c.biteT-=dt;
    let gx=P.x,gz=P.z,stop=0,sp=6,want=false,face=NaN,mode=c.mode;
    if(mode==='fight'){const z=c.tgt;if(!z||z.dying>0||z.dead||!(z.hp>1)){mode=c.mode='follow';c.tgt=null;}else{gx=z.x;gz=z.z;stop=.75+.3*((z.t&&z.t.size)||1);sp=10;want=true;}}
    else if(mode==='fetch'){const d=c.tgt;if(!d||G.drops.indexOf(d)<0){mode=c.mode='follow';c.tgt=null;}else{gx=d.x;gz=d.z;stop=.3;sp=10.5;want=true;}}
    if(mode==='follow'){
      if(c.direct){
        if(c.still>1.2&&pd<5){
          if(!c.spot||Math.abs(P.yaw-c.spotYaw)>.9){c.spot=findSpot(fly)||{x:c.x,z:c.z};c.spotYaw=P.yaw;}
          gx=c.spot.x;gz=c.spot.z;const sd=hyp(gx-c.x,gz-c.z);if(sd>.5)c.going=true;else if(sd<.12)c.going=false;want=c.going;stop=.05;sp=5;
        }else{if(pd>2.6)c.going=true;else if(pd<1.6)c.going=false;want=c.going;stop=1.3;sp=clamp(4+(pd-1.6)*3,4,19);}
      }else if(crumbs.length){
        const q=crumbs[0];gx=q.x;gz=q.z;want=true;sp=clamp(6+(pd-2)*2,6,19);
        if(hyp(q.x-c.x,q.z-c.z)<.5&&crumbs.length>1)crumbs.shift();
      }else{want=pd>1.6;stop=1.3;sp=8;}
    }
    if(!fly&&c.y<-.1)sp*=.6;
    const ox=c.x,oz=c.z,dx=gx-c.x,dz=gz-c.z,dist=hyp(dx,dz);
    if(want&&dist>stop+.03){
      const st=Math.min(sp*dt,dist-stop),nx=c.x+dx/dist*st,nz=c.z+dz/dist*st;
      if(fly||!G.W.lava||!isW(nx,nz)){c.x=nx;c.z=nz;}
      face=Math.atan2(dx,dz);
    }else want=false;
    pd=hyp(P.x-c.x,P.z-c.z);
    if(pd<.75&&Math.abs(P.y-c.y)<1.5){if(pd<1e-3)c.x+=.75;else{const k=.75-pd;c.x-=(P.x-c.x)/pd*k;c.z-=(P.z-c.z)/pd*k;}}
    G.collide(c,.25,false);
    const mvd=hyp(c.x-ox,c.z-oz);c.walk+=mvd*(K.hop?7:11);c.mv=clamp(c.mv+(want&&mvd>dt*.4?8:-8)*dt,0,1);
    if(want&&mvd<sp*dt*.3)c.stuck+=dt;else c.stuck=Math.max(0,c.stuck-dt*2);
    /* Höhe: Boden, Treppen, zweite Etage. Läufer schwimmen im Wasser, Flieger schweben darüber. */
    const w=isW(c.x,c.z),gy=w?(fly?0:-.35):gnd(c.x,c.z);
    c.y+=clamp(gy-c.y,-12*dt,9*dt);
    /* Ankommen */
    if(mode==='fight'&&c.tgt){const z=c.tgt,zd=hyp(z.x-c.x,z.z-c.z);if(zd<stop+.35){face=Math.atan2(z.x-c.x,z.z-c.z);if(c.biteCd<=0)bite(z,v);}}
    else if(mode==='fetch'&&c.tgt){const d=c.tgt;if(hyp(d.x-c.x,d.z-c.z)<.6)grab(d,v);}
    if(face===face)turn(face,14*dt);else if(pd<7)turn(Math.atan2(P.x-c.x,P.z-c.z),5*dt);
    /* kein Weg oder hängen geblieben: nachsetzen */
    const far=hyp(pd,P.y-c.y);
    if(!c.direct&&mode==='follow'&&far>6)c.lost+=dt;else c.lost=Math.max(0,c.lost-dt);
    if((c.lost>CFG.lost||(c.stuck>1.5&&far>3)||(Math.abs(P.y-c.y)>2.5&&P.ground&&crumbs.length===0&&c.stuck>.6)))place(true,fly);
  }

  /* =====================================================================
     Fertigkeiten der neuen Arten (gut sichtbar: Funken, Lichtsäulen, Blase, Frostring)
     ===================================================================== */
  const fx={bolts:[],ores:[],oreT:0,bubble:0,bubbleMax:0,bubbleCd:0,reviveT:0,saved:0,sparkT:1,sparks:0,arrowsBack:0,chests:0,
    slowed:0,pulled:0,shielded:0,auraT:0,stamT:0,popT:0};
  let lastArr=null,slowSet=new Map(),noteT={},lastBon='';
  const say=(key,txt,cls,sec)=>{if((noteT[key]||0)>G.time)return;noteT[key]=G.time+(sec||3);G.floatText(P.x,P.y+2.3,P.z,txt,cls||'gain');};
  const alive=z=>z&&!z.dead&&!(z.dying>0)&&!z.hidden&&!z.net;
  function skills(dt,pet,K){
    const L=pet.s,a=ab(pet.k,L),b=K.bon,T=G.time;
    if(b!==lastBon){lastBon=b;lastArr=null;slowSet=new Map();fx.ores=[];fx.oreT=0;fx.bubble=0;fx.bubbleCd=b==='bubble'?1.5:0;fx.sparkT=1;}
    if(K.rar===3)MOD.drop*=1+legDrop(pet.k,L);
    fx.auraT-=dt;const aura=fx.auraT<=0;if(aura)fx.auraT=.3;
    switch(b){
      case'ore':{
        fx.oreT-=dt;if(fx.oreT<=0){fx.oreT=.5;const mn=G.shared.mining;let N=[];try{N=mn&&mn.nodes||[];}catch(e){}
          fx.ores=N.filter(n=>!n.dead&&n.kind!=='stein'&&hyp(n.x-P.x,n.z-P.z)<a.r);}
        break;}
      case'stam':{
        const sm=G.stamMax();
        if(P.stam<sm&&T-(P.lastUse||0)>.8){P.stam=Math.min(sm,P.stam+Math.max(G.BAL.stamRegenMin,sm*G.BAL.stamRegen)*a.p*dt);
          fx.stamT-=dt;if(fx.stamT<=0){fx.stamT=.35;G.puff(P.x,P.y+.2,P.z,[.55,1,.5],2);}}
        if(P.exhaust>0)P.exhaust=Math.max(0,P.exhaust-dt*a.p);
        break;}
      case'magnet':{
        const inL=G.inLager(P.x,P.z);
        for(const d of G.drops){if(d.it||d.fall>0)continue;const dx=P.x-d.x,dz=P.z-d.z,l=hyp(dx,dz);if(l>a.r||l<.6)continue;
          if(G.inLager(d.x,d.z)!==inL||G.losBlocked(d.x,d.z,P.x,P.z))continue;
          const st=Math.min(Math.min(14,3+(a.r-l)*2.5)*dt,l-.4);if(st<=0)continue;
          d.x+=dx/l*st;d.z+=dz/l*st;try{d.gy=Math.max(0,G.groundAt(d.x,d.z));}catch(e){}
          if(!d._cmM){d._cmM=1;fx.pulled++;}
          if(aura)G.puff(d.x,(d.gy||0)+.3,d.z,[1,.85,.3],1);}
        break;}
      case'spark':{
        fx.sparkT-=dt;if(fx.sparkT>0)break;fx.sparkT=.3;
        let best=null,bd=1e9;
        for(const z of G.zombies){if(!alive(z)||!(z.hp>1))continue;const d=hyp(z.x-P.x,z.z-P.z);if(d>a.r||Math.abs((z.y||0)-P.y)>3)continue;
          const dc=hyp(z.x-c.x,z.z-c.z);if(dc<bd&&!G.losBlocked(c.x,c.z,z.x,z.z)){bd=dc;best=z;}}
        if(!best)break;
        const dm=Math.min(Math.round(a.dmg*G.damage()),Math.ceil(best.hp)-1);if(dm<1)break;
        fx.sparkT=a.cd;fx.sparks++;
        G.hurtZombie(best,dm,false);
        const sz=(best.t&&best.t.size)||1;
        fx.bolts.push({ax:c.x,ay:c.y+.45,az:c.z,bx:best.x,by:(best.y||0)+1.2*sz,bz:best.z,life:.3,seed:Math.random()*99});
        G.puff(best.x,(best.y||0)+1.2*sz,best.z,[1,1,.5],6);G.beep(1400,.05,'square',.03,-900);G.noise(.05,.04,4000);
        break;}
      case'arrows':{
        const A=G.S.arrows;if(!Array.isArray(A))break;
        if(lastArr)for(let k=0;k<A.length;k++){const n=Math.min(5,(lastArr[k]|0)-(A[k]|0));
          for(let i=0;i<n;i++)if(api.rng()<a.p){A[k]++;fx.arrowsBack++;say('arr','Pfeil zurück!','gain',.8);G.beep(1200,.05,'triangle',.03,300);try{G.resetSig();}catch(e){}}}
        lastArr=A.slice();
        break;}
      case'slow':{
        const next=new Map();
        for(const z of G.zombies){if(!alive(z))continue;const d=hyp(z.x-P.x,z.z-P.z);if(d>a.r+1.5)continue;
          const pv=slowSet.get(z);
          if(pv&&d<a.r){const dx=z.x-pv.x,dz=z.z-pv.z;if(hyp(dx,dz)<2){z.x=pv.x+dx*(1-a.p);z.z=pv.z+dz*(1-a.p);}
            if(aura&&Math.random()<.5){G.parts.push({x:z.x+(Math.random()-.5)*.6,y:(z.y||0)+.3+Math.random()*1.4,z:z.z+(Math.random()-.5)*.6,vx:0,vy:-.4,vz:0,life:.6,c:[.75,.92,1],s:.06});}
            if(!z._cmSl){z._cmSl=1;fx.slowed++;}}
          next.set(z,{x:z.x,z:z.z});}
        slowSet=next;
        break;}
      case'bubble':{
        fx.bubbleMax=G.maxHp()*a.p;
        if(fx.bubble<=0){fx.bubbleCd-=dt;if(fx.bubbleCd<=0){fx.bubble=fx.bubbleMax;G.puff(P.x,P.y+1.1,P.z,[.6,.9,1],8);G.beep(660,.08,'sine',.04,500);}}
        else fx.bubble=Math.min(fx.bubble,fx.bubbleMax);
        break;}
      case'revive':break;
      case'cold':case'fire':
        if(aura){const col2=b==='cold'?[.85,.95,1]:[1,.55+Math.random()*.3,.15];
          G.parts.push({x:c.x+(Math.random()-.5)*.5,y:c.y+.3+Math.random()*.3,z:c.z+(Math.random()-.5)*.5,vx:0,vy:b==='cold'?-.3:.9,vz:0,life:.6,c:col2,s:.05});}
        break;
    }
    if(b!=='bubble'){fx.bubble=0;}
    if(b!=='arrows')lastArr=null;
  }
  /* Kälte- und Feuerschutz: Wetter-Schaden kommt ohne Quelle, Magma, Frost und Feuer mit Kennzeichen */
  function isElem(b,raw,src){
    const w=G.shared.weather;
    if(b==='cold'){
      if(src&&(src.frost||src.cold||src.ice))return true;
      if(raw&&!src&&!P.inWater){if(w&&w.cold)return true;const fr=G.shared.frost;if(fr&&fr.idx===G.S.world)return true;}
      return false;}
    if(src&&(src.magma||src.fire||src.lava||src.heat))return true;
    return !!(raw&&!src&&!P.inWater&&w&&w.hot);
  }
  HOOK.incoming.push((d,raw,src)=>{
    if(!(d>0)||G.state!=='play')return;
    const pet=act();if(!pet)return;const K=KIND[pet.k],b=K.bon;
    if(b==='cold'||b==='fire'){
      if(!isElem(b,raw,src))return;
      const a=ab(pet.k,pet.s),nd=d*(1-a.p);fx.shielded++;
      say(b,b==='cold'?'Kälteschutz!':'Feuerschutz!','gain',4);
      return nd<.5?0:nd;}
    if(b==='bubble'&&fx.bubble>0&&!(raw&&!src)){
      const t=Math.min(fx.bubble,d);fx.bubble-=t;
      if(fx.bubble<=.01){fx.bubble=0;fx.bubbleCd=ab(pet.k,pet.s).cd;G.puff(P.x,P.y+1.1,P.z,[.7,.95,1],16);G.noise(.12,.08,2500);say('bp','Blase geplatzt!','dmg',1);}
      else{say('bb','Blase!','gain',.6);G.puff(P.x,P.y+1.1,P.z,[.7,.95,1],4);}
      return d-t;}
  });
  /* Zweite Chance: als letzter Haken, damit alle anderen vorher rechnen */
  function reviveHook(d,raw,src){
    if(!(d>0)||G.state!=='play')return;
    const pet=act();if(!pet||KIND[pet.k].bon!=='revive'||fx.reviveT>0)return;
    const S=G.S;let e=raw?d:d*(1-(G.armorRed?G.armorRed():0));e=Math.max(1,Math.round(e));if(S.bonus>0)e-=Math.min(S.bonus,e);
    if(S.hp-e>0)return;
    const a=ab(pet.k,pet.s);fx.reviveT=a.cd;fx.saved++;
    S.hp=Math.max(1,Math.round(G.maxHp()*a.heal));P.protect=Math.max(P.protect||0,2);
    G.banner('Zweite Chance!');G.toast(KIND[pet.k].name+' hat dich gerettet! Wieder bereit in '+Math.round(a.cd/60)+' Minuten.');
    G.puff(P.x,P.y+1,P.z,[1,.6,.15],30);G.puff(P.x,P.y+1.6,P.z,[1,.9,.4],20);
    [523,784,1047,1568].forEach((f,i)=>setTimeout(()=>G.beep(f,.15,'triangle',.05),i*90));
    return 0;
  }
  /* Truhen-Glück: jede Truhe meldet sich über G.SND.chest (mods/jingle.js), auch ohne Ton */
  function chestLuck(){
    const pet=act();if(!pet||KIND[pet.k].bon!=='chest')return;
    const a=ab(pet.k,pet.s);fx.chests++;
    G.addCoins(a.c);G.floatText(P.x,P.y+2.5,P.z,'+'+fmt(a.c)+' Truhen-Glück','gain');G.puff(c.x,c.y+.5,c.z,[.4,1,.4],10);
    if(api.rng()<a.egg){D().eggs++;G.toast(KIND[pet.k].name+' findet ein Begleiter-Ei in der Truhe! Öffne es unter „Tiere“.');}
  }
  let hooked=false;
  HOOK.start.push(()=>{
    if(hooked)return;hooked=true;
    HOOK.incoming.push(reviveHook);
    const orig=G.SND&&typeof G.SND.chest==='function'?G.SND.chest:null;
    if(G.SND)G.SND.chest=lv=>{try{chestLuck();}catch(e){console.error('Mod-Fehler',e);}return orig?orig(lv):false;};
  });
  /* Bildschirmrand leuchtet blau, solange die Blase hält */
  G.css('#cmBub{position:fixed;inset:0;pointer-events:none;box-shadow:inset 0 0 70px 10px rgba(110,200,255,.45);border-radius:18px;z-index:3}body.touch #cmBub{box-shadow:inset 0 0 40px 6px rgba(110,200,255,.45)}');
  let bubEl=null,bubOn=false;
  /* Album (mods/album.js): ein Sticker je Art, Gruppe „Begleiter“ */
  let albDone=false,albT=0,albQuiet=true;
  HOOK.start.push(()=>{const A=G.shared.album;if(A&&A.def&&!albDone){albDone=true;for(const K of KINDS)A.def('cmp_'+K.id,K.name,RAR[K.rar].col,false,'Begleiter');}albQuiet=true;albT=0;});
  function bubShow(on){if(on===bubOn)return;bubOn=on;if(!bubEl){try{bubEl=G.hud('<div id="cmBub" hidden></div>');}catch(e){return;}}bubEl.hidden=!on;}

  HOOK.update.push(dt=>{
    if(guardT>0)guardT-=dt;if(fx.reviveT>0)fx.reviveT-=dt;
    for(let i=fx.bolts.length-1;i>=0;i--){fx.bolts[i].life-=dt;if(fx.bolts[i].life<=0)fx.bolts.splice(i,1);}
    albT-=dt;if(albT<=0){albT=1;try{const A=G.shared.album;if(A&&albDone){for(const p of D().list)if(!A.has('cmp_'+p.k))A.give('cmp_'+p.k,albQuiet);albQuiet=false;}}catch(e){console.error('Mod-Fehler',e);}}
    const pet=act();
    bubShow(!!pet&&fx.bubble>0&&G.state==='play');
    if(!pet){lastBon='';fx.bubble=0;fx.ores=[];lastArr=null;return;}
    const K=KIND[pet.k],v=strOf(pet.k,pet.s);
    switch(K.bon){
      case'coins':MOD.coins*=1+v;break;
      case'xp':MOD.xp*=1+v;break;
      case'drop':MOD.drop*=1+v;break;
      case'speed':MOD.pSpeed*=1+v;break;
      case'dmg':MOD.pDmg*=1+v;break;
      case'heal':{const S=G.S,mx=G.maxHp();
        if(S.hp>0&&S.hp<mx){healAcc+=mx*v*dt*(G.shared.arena&&G.shared.arena.active?CFG.arenaHeal:1);
          if(healAcc>=1){const n=Math.floor(healAcc);healAcc-=n;S.hp=Math.min(mx,S.hp+n);healFx+=n;}
          if(healFx>=mx*.02&&healFx>=1){G.puff(c.x,c.y+.6,c.z,[.5,1,.6],2);healFx=0;}
        }else healAcc=0;break;}
    }
    move(dt,K,v);
    skills(dt,pet,K);
  });
  /* Wächter: fängt einen Treffer ab */
  HOOK.incoming.push((d,raw,src)=>{
    if(!(d>0)||guardT>0||G.state!=='play'||(raw&&!src))return;
    const pet=act();if(!pet||KIND[pet.k].bon!=='guard')return;
    guardT=guardCd(strOf(pet.k,pet.s));guards++;
    G.floatText(P.x,P.y+2.2,P.z,'Abgefangen!','gain');G.puff(P.x,P.y+1.2,P.z,[.55,.75,1],10);G.beep(880,.12,'triangle',.06,-300);
    c.biteT=.25;
    return 0;
  });
  HOOK.hud.push(st=>{
    const pet=act();if(!pet)return;const K=KIND[pet.k],nm=K.name+': ';
    switch(K.bon){
      case'guard':st.push(nm+(guardT>0?'wieder bereit in '+Math.ceil(guardT)+' s':'fängt den nächsten Treffer ab'));break;
      case'bubble':st.push(nm+(fx.bubble>0?'Blase hält noch '+Math.ceil(fx.bubble)+' ♥':'neue Blase in '+Math.ceil(Math.max(0,fx.bubbleCd))+' s'));break;
      case'revive':st.push(nm+(fx.reviveT>0?'Zweite Chance wieder in '+Math.floor(fx.reviveT/60)+':'+String(Math.floor(fx.reviveT%60)).padStart(2,'0'):'Zweite Chance bereit'));break;
      case'ore':if(fx.ores.length)st.push(nm+fx.ores.length+(fx.ores.length===1?' Erzbrocken':' Erzbrocken')+' in der Nähe');break;
    }
  });
  HOOK.world.push(()=>{c.snap=true;crumbs.length=0;});
  if(HOOK.respawn)HOOK.respawn.push(()=>{c.snap=true;});
  HOOK.start.push(()=>{cur=null;D();c.snap=true;guardT=0;healAcc=0;healFx=0;fx.reviveT=0;fx.bubble=0;lastBon='';if(winOpen){winOpen=false;if(win)win.hidden=true;}});

  /* ---------- Zeichnen ---------- */
  const anim1={t:0,sw:0,mv:0,flap:0,bite:0};
  const anim2={t:0,sw:0,mv:0,flap:0,bite:0};
  HOOK.render.push((dyn,dynT)=>{
    /* Schaufenster für Bilder und Tests: api.showcase=[{k,x,z,yaw}] */
    if(api.showcase)for(const q of api.showcase){const K=KIND[q.k];if(!K)continue;const t=G.time;
      anim2.t=t+q.x;anim2.mv=0;anim2.sw=0;anim2.flap=Math.sin((t+q.x)*(K.id==='falter'?11:15));
      const yy=Math.max(0,G.groundAt(q.x,q.z))+(K.fly?.6+Math.sin(t*2.6+q.x)*.08:0),m=M.mul(M.tr(q.x,yy,q.z),M.ry(q.yaw||0));
      K.draw(pen(dyn,m,K.sc*(q.big||1)),anim2,pen(dynT,m,K.sc*(q.big||1)));}
    const pet=act();if(!pet||c.snap)return;
    const K=KIND[pet.k],t=G.time,k=K.sc*(1+.04*pet.s);
    let y=c.y;
    if(K.fly)y+=.75+Math.sin(t*2.6)*.08;else if(K.hop)y+=Math.abs(Math.sin(c.walk*.5))*.2*c.mv;
    anim1.t=t;anim1.mv=c.mv;anim1.sw=Math.sin(c.walk)*.65*c.mv;anim1.flap=Math.sin(t*(K.id==='falter'?11:15));anim1.bite=c.biteT>0?Math.sin(c.biteT/.25*Math.PI):0;
    const m=M.mul(M.tr(c.x,y,c.z),M.ry(c.yaw));
    K.draw(pen(dyn,m,k),anim1,pen(dynT,m,k));
    skillDraw(dyn,dynT,pet,K,y);
    /* legendäre glitzern leicht */
    if(K.rar===3)for(let i=0;i<4;i++){const q=(t*.8+i*.25)%1,a=i*1.7+Math.floor(t*.8+i*.25)*2.1,r=.38,x=c.x+Math.cos(a)*r,z=c.z+Math.sin(a)*r,yy=y+.15+q*.75,s=.035*(1-Math.abs(q-.5)*2);
      dyn.box(null,x-s,yy-s*2.4,z-s,x+s,yy+s*2.4,z+s,[1,.95,.6]);dyn.box(null,x-s*2.4,yy-s,z-s,x+s*2.4,yy+s,z+s,[1,.95,.6]);}
  });

  const ORECOL={eisen:[.95,.5,.3],gold:[1,.85,.25],kristall:[.55,.92,1]};
  function skillDraw(dyn,dynT,pet,K,y){
    const t=G.time;
    /* Funken: Zickzack aus kleinen Lichtwürfeln */
    for(const b of fx.bolts){const n=10,al=Math.min(1,b.life/.15);
      for(let i=0;i<=n;i++){const q=i/n,j=(i%2?1:-1)*(i>0&&i<n?.18:0)*Math.sin(b.seed+i*2.3),x=b.ax+(b.bx-b.ax)*q+j,yy=b.ay+(b.by-b.ay)*q+j*.5,z=b.az+(b.bz-b.az)*q-j,s=.05;
        dyn.box(null,x-s,yy-s,z-s,x+s,yy+s,z+s,[1,1,.55]);dynT.box(null,x-s*2.4,yy-s*2.4,z-s*2.4,x+s*2.4,yy+s*2.4,z+s*2.4,[.5,.85,1],.35*al);}}
    switch(K.bon){
      case'ore':for(const n of fx.ores){const cc=ORECOL[n.kind]||[1,1,1],h=.25+.1*Math.sin(t*3+n.x);
        dynT.box(null,n.x-.14,.8,n.z-.14,n.x+.14,9,n.z+.14,cc,h);dyn.box(null,n.x-.08,1.4+Math.sin(t*2+n.z)*.15,n.z-.08,n.x+.08,1.56+Math.sin(t*2+n.z)*.15,n.z+.08,cc);}break;
      case'slow':{const R=ab(pet.k,pet.s).r,g=Math.max(0,G.groundAt(P.x,P.z))+.04;
        for(let i=0;i<28;i++){const a=i/28*TAU+t*.3,x=P.x+Math.cos(a)*R,z=P.z+Math.sin(a)*R;dynT.box(null,x-.12,g,z-.12,x+.12,g+.06,z+.12,[.6,.85,1],.45);}
        if(Math.random()<.3)G.parts.push({x:c.x+(Math.random()-.5)*.4,y:y+.15,z:c.z+(Math.random()-.5)*.4,vx:0,vy:-.5,vz:0,life:.7,c:[.85,.95,1],s:.05});break;}
      case'bubble':if(fx.bubble>0&&G.camMode){const q=fx.bubble/Math.max(1,fx.bubbleMax),w=.15+.08*q+.02*Math.sin(t*4),py=P.y+(P.eyeUp||0);
        dynT.box(null,P.x-.75,py,P.z-.75,P.x+.75,py+2.1,P.z+.75,[.6,.88,1],w);dynT.box(null,P.x-.9,py+.35,P.z-.55,P.x+.9,py+1.75,P.z+.55,[.6,.88,1],w*.6);dynT.box(null,P.x-.55,py+.35,P.z-.9,P.x+.55,py+1.75,P.z+.9,[.6,.88,1],w*.6);}break;
      case'revive':if(fx.reviveT<=0){const s=.05+.02*Math.sin(t*5);dyn.box(null,c.x-s,y+1,c.z-s,c.x+s,y+1.1+s,c.z+s,[1,.95,.5]);}break;
    }
  }

  /* =====================================================================
     Eier als Beute
     ===================================================================== */
  const BOSS={Z:1,B1:1,KV:1};
  HOOK.kill.push(z=>{if(!z||!z.t)return;
    if(BOSS[z.t.k])G.dropItem(z.x,z.z,api.rng()<CFG.bossGold?{k:'cegg',g:true}:{k:'cegg'});
    else if((z.t.size||1)>=1.5&&api.rng()<CFG.bigEgg)G.dropItem(z.x,z.z,{k:'cegg'});});
  HOOK.takeItem.push((it,x,z)=>{
    if(!it||it.k!=='cegg')return;
    const d=D();if(it.g)d.gold++;else d.eggs++;
    G.floatText(x,1.3,z,it.g?'+1 Goldenes Ei':'+1 Begleiter-Ei','gain');G.SND.quest();
    G.toast((it.g?'Goldenes Ei':'Begleiter-Ei')+' gefunden! Öffne es im Inventar unter „Tiere“.');
    return true;
  });
  const E1=C('#f1e7cb'),E2=C('#d9c9a0'),ES=[C('#5aa6ff'),C('#bf7dff'),C('#6cc04a')];
  HOOK.dropDraw.push((d,dyn,dynT)=>{
    if(!d.it||d.it.k!=='cegg')return false;
    const g=!!d.it.g,a=g?GOLD:E1,b=g?GOLD2:E2,m=M.mul(M.tr(d.x,.12+.07*Math.sin(G.time*3+d.x),d.z),M.mul(M.ry(G.time*1.2),M.rz(Math.sin(G.time*5)*.12)));
    dyn.box(m,-.13,0,-.13,.13,.08,.13,b);dyn.box(m,-.19,.08,-.19,.19,.34,.19,a);dyn.box(m,-.16,.34,-.16,.16,.46,.16,a);dyn.box(m,-.1,.46,-.1,.1,.54,.1,a);
    dyn.box(m,-.195,.14,-.08,-.1,.24,.04,g?WHT:ES[0]);dyn.box(m,.02,.2,.15,.12,.3,.195,g?WHT:ES[1]);dyn.box(m,.1,.1,-.195,.195,.2,-.1,g?WHT:ES[2]);dyn.box(m,-.1,.36,-.165,0,.43,-.1,g?WHT:ES[1]);
    dynT.box(null,d.x-.07,.7,d.z-.07,d.x+.07,14,d.z+.07,g?[1,.85,.3]:[.7,.9,1],.35);
    return true;
  });

  /* =====================================================================
     Shop und Inventar
     ===================================================================== */
  G.css('.cmq0{color:#c3cad0}.cmq1{color:#6fb1ff}.cmq2{color:#c98bff}.cmq3{color:#f4c430}'
    +'.row .ic.cmi{width:46px;height:46px;background-size:42px 42px;background-position:center;background-repeat:no-repeat;image-rendering:auto;background-color:#16201a;border:2px solid #0b0f0c}'
    +'.row .ic.cmb0{border-color:#aeb6bd}.row .ic.cmb1{border-color:#5aa6ff}.row .ic.cmb2{border-color:#bf7dff}.row .ic.cmb3{border-color:#f4c430;box-shadow:0 0 8px rgba(244,196,48,.6)}'
    +'.cmst{display:inline-block;color:#1b241d;background:#f4c430;margin-left:6px;padding:0 6px;border-radius:7px;font-weight:800;white-space:nowrap;border:2px solid #0b0f0c;line-height:1.25}'
    +'.cmbar{position:relative;display:block;height:16px;max-width:260px;background:#0c100d;border:2px solid #0b0f0c;border-radius:8px;overflow:hidden;margin:4px 0 2px}'
    +'.cmbar i{display:block;height:100%;background:linear-gradient(90deg,#6cc04a,#f4c430)}.cmbar b{position:absolute;inset:0;font:700 11px system-ui,sans-serif;color:#fff;text-align:center;line-height:13px;text-shadow:1px 1px 0 #000}'
    +'.cmsk{color:#ffe08a;font-weight:700}.cmup{color:#7dff8a;font-weight:700}'
    +'body.touch .row .ic.cmi{width:38px;height:38px;background-size:34px 34px}'
    +'#cmWin{z-index:45}#cmWin .panel{width:min(430px,100%);text-align:center;border-width:4px}#cmWin canvas{width:210px;height:210px;display:block;margin:0 auto}'
    +'#cmWin h2{margin:6px 0 4px;color:var(--gold);font-size:20px}#cmWin .cmr{font:700 22px var(--f-display);min-height:28px;text-shadow:2px 2px 0 #0b0f0c}#cmWin .cmn{font-size:24px;font-weight:700;min-height:30px}'
    +'#cmWin .sub{margin:4px 0 0;min-height:1.3em}#cmWin .btns{justify-content:center;margin-top:12px}'
    +'@media(max-height:500px){#cmWin .panel{width:min(560px,100%);display:grid;grid-template-columns:150px 1fr;column-gap:16px;align-items:center;text-align:left;padding:10px 14px}'
    +'#cmWin canvas{width:150px;height:150px;grid-row:1/6}#cmWin h2{font-size:16px;margin:0}#cmWin .btns{justify-content:flex-start;margin-top:6px}}');
  const chanceTxt=g=>CFG.chance[g].map((p,i)=>'<b class="cmq'+i+'">'+p+' % '+RAR[i].name.toLowerCase()+'</b>').join(' · ');
  G.shopTab({id:'companions',label:SHOPTAB,render(){
    const d=D(),p0=G.cp(CFG.price),p1=G.cp(CFG.goldPrice);
    let h=G.grp('Begleiter-Eier · aus jedem Ei schlüpft ein Begleiter, der dir folgt und hilft · du hast '+d.list.length+' von '+CFG.max);
    h+=G.row(false,icon(eggUrl(false)),'Begleiter-Ei','Chancen: '+chanceTxt(0),G.price(p0)+G.btn('Kaufen','cmp:buy:0',p0));
    h+=G.row(false,icon(eggUrl(true)),'Goldenes Ei','Chancen: '+chanceTxt(1),G.price(p1)+G.btn('Kaufen','cmp:buy:1',p1));
    h+=G.row(false,'','Gut zu wissen','Es gibt '+KINDS.length+' Arten, jede mit eigener Fertigkeit. Es hilft immer nur der Begleiter, den du mitnimmst. Gleiche verschmilzt du im Inventar unter „Tiere“: '+needTxt()+'. Legendäre geben dazu mehr Beute. Große Bosse lassen auch Eier fallen.','');
    for(const f of api.shopExtra){try{h+=f()||'';}catch(e){console.error('Mod-Fehler',e);}}
    return h;}});
  const needTxt=()=>CFG.need.slice(1).map((n,i)=>n+' gleiche ergeben +'+(i+1)).join(', ');
  let ask=null;   /* Nachfrage beim Freilassen: {key,t} */
  G.invTab({id:'ctiere',label:'Tiere',render(){
    const d=D(),a=act();let h='';
    if(d.eggs>0||d.gold>0){
      h+=G.grp('Ungeöffnete Eier');
      if(d.eggs>0)h+=G.row(false,icon(eggUrl(false)),'Begleiter-Ei'+(d.eggs>1?' × '+d.eggs:''),'Chancen: '+chanceTxt(0),G.act('Öffnen','cmp:open:0'));
      if(d.gold>0)h+=G.row(false,icon(eggUrl(true)),'Goldenes Ei'+(d.gold>1?' × '+d.gold:''),'Chancen: '+chanceTxt(1),G.act('Öffnen','cmp:open:1'));
    }
    const kinds=new Set(d.list.map(p=>p.k)).size;
    h+=G.grp('Deine Begleiter · '+slots()+' von '+CFG.max+' Plätzen · '+kinds+' von '+KINDS.length+' Arten · es hilft immer nur der eine, den du mitnimmst');
    if(!d.list.length)return h+G.row(false,icon(eggUrl(false)),'Noch kein Begleiter','Im Shop unter „'+SHOPTAB+'“ gibt es Begleiter-Eier. Große Bosse lassen auch welche fallen.','');
    /* gleiche Art mit gleicher Stufe steht in einer Zeile */
    const gr={};for(const p of d.list){const key=p.k+':'+p.s;(gr[key]=gr[key]||[]).push(p);}
    const keys=Object.keys(gr).sort((x,y)=>{const A=gr[x][0],B=gr[y][0],ax=a&&gr[x].indexOf(a)>=0?1:0,ay=a&&gr[y].indexOf(a)>=0?1:0;
      return ay-ax||KIND[B.k].rar-KIND[A.k].rar||KIND[A.k].i-KIND[B.k].i||B.s-A.s;});
    for(const key of keys){
      const L=gr[key],K=KIND[L[0].k],on=!!a&&L.indexOf(a)>=0,n=L.length,sure=ask&&ask.key===key&&performance.now()-ask.t<5000;
      const p=on?a:L.reduce((m,q)=>(q.n|0)>(m.n|0)?q:m,L[0]);
      const same=d.list.filter(q=>q.k===K.id&&(q.n|0)<NMAX()),can=same.length>=2&&p.s<CFG.maxStars;
      const tot=Math.min(NMAX(),same.reduce((x,q)=>x+(q.n|0),0)),gets=lvOf(tot);
      const v=(L.find(q=>q!==a)||p).v||0;
      let b='<span class="acts">'+G.act(on?'Hierlassen':'Mitnehmen','cmp:'+(on?'leave':'take')+':'+key);
      b+=G.act('Verschmelzen','cmp:merge:'+key,!can);
      b+=G.act(sure?'Wirklich? +'+fmt(v):'Freilassen','cmp:free:'+key)+'</span>';
      let sub='<b class="cmq'+K.rar+'">'+RAR[K.rar].name+'</b> · <span class="cmsk">'+SKILL[K.bon]+':</span> '+bonusText(K.id,p.s)+(on?' · ist dabei':'');
      sub+=progBar(p);
      const top=same.reduce((m,q)=>Math.max(m,q.s),0);
      if(can&&gets>top)sub+='<span class="cmup">Verschmelzen: zusammen '+tot+' gleiche, das gibt +'+gets+'!</span>';
      else if(can)sub+='<span class="cmup">Verschmelzen: zusammen '+tot+' gleiche</span>';
      else if(p.s<CFG.maxStars&&same.length<2)sub+='Für mehr brauchst du noch '+(CFG.need[p.s+1]-(p.n|0))+' gleiche dazu.';
      h+=G.row(on,icon(petUrl(K.id),K.rar),K.name+(n>1?' × '+n:'')+plus(p.s),sub,b);
    }
    h+=G.row(false,'<span class="cmst" style="margin:0">+5</span>','So werden sie stärker','Verschmilz gleiche Begleiter. Insgesamt '+needTxt()+'. Jede Stufe macht die Fertigkeit stärker. Gleiche Art mit gleicher Stufe liegt auf einem Platz.','');
    return h;}});
  HOOK.shopAct.push((k,a)=>{
    if(k!=='cmp')return false;
    const d=D(),t=a[1];
    if(t==='buy'){const g=a[2]==='1';
      if(d.list.length>=CFG.max)full();
      else if(G.pay(G.cp(g?CFG.goldPrice:CFG.price)))hatch(g);
    }else if(t==='open'){const g=a[2]==='1';
      if((g?d.gold:d.eggs)>0&&hatch(g)){if(g)d.gold--;else d.eggs--;}
    }else{
      const key=a[2]+':'+a[3],L=d.list.filter(p=>p.k===a[2]&&p.s===+a[3]),cu=act();
      if(t!=='free')ask=null;
      if(!L.length){}
      else if(t==='take'){setAct((L.indexOf(cu)>=0?cu:L[0]).id);G.SND.buy();G.toast(KIND[L[0].k].name+' kommt jetzt mit.');}
      else if(t==='leave'){setAct(0);G.toast('Dein Begleiter bleibt jetzt zu Hause.');}
      else if(t==='merge'){
        const x=L.indexOf(cu)>=0?cu:L.reduce((m,q)=>(q.n|0)>(m.n|0)?q:m,L[0]),res=mergeAll(x.k,x);
        if(res){const n=res.pet,K=KIND[n.k];G.SND.quest();
          if(res.up>0){G.banner(K.name+' +'+n.s+'!');G.toast('Verschmolzen! '+K.name+' ist jetzt +'+n.s+': '+bonusText(n.k,n.s)+'.');}
          else G.toast('Verschmolzen! '+K.name+': '+progTxt(n)+'.');
          showMerge(n,res.used,res.up);}
        else{G.SND.no();G.toast(L[0].s>=CFG.maxStars?'Mehr als +'+CFG.maxStars+' geht nicht.':'Dafür brauchst du mindestens zwei gleiche Begleiter.');}
      }else if(t==='free'){
        if(ask&&ask.key===key&&performance.now()-ask.t<5000){
          ask=null;const x=L.find(p=>p!==cu)||L[0],nm=KIND[x.k].name,v=release(x);
          G.toast(nm+' ist wieder frei. Du bekommst '+fmt(v)+' Münzen.');
        }else{ask={key,t:performance.now()};G.toast('Wirklich freilassen? Dann drück noch einmal.');}
      }
    }
    return true;
  });

  /* ---------- Erfolge ---------- */
  if(G.achDef){
    G.achDef('cmp_first','Tierfreund','Lass deinen ersten Begleiter aus einem Ei schlüpfen.',()=>D().got>0,1);
    G.achDef('cmp_leg','Glückspilz','Bekomme einen legendären Begleiter.',()=>D().leg>0,4);
    G.achDef('cmp_star','Züchter','Verschmilz einen Begleiter bis auf +'+CFG.maxStars+'.',()=>D().top>=CFG.maxStars,5);
    G.achDef('cmp_p3','Tier-Trainer','Bring einen Begleiter auf +3.',()=>D().top>=3,3);
    G.achDef('cmp_kinds','Tierpark','Hab 10 verschiedene Begleiter-Arten.',()=>new Set(D().list.map(p=>p.k)).size>=10,3);
  }

  /* =====================================================================
     Für Tests und andere Mods
     ===================================================================== */
  Object.assign(api,{
    cfg:CFG,KINDS,RAR,SKILL,shopExtra:[],tabLabel:SHOPTAB,fx,
    strength:p=>strOf(p.k,p.s),bonusText:p=>bonusText(p.k,p.s),skill:p=>SKILL[KIND[p.k].bon],ab:p=>ab(p.k,p.s),legDrop:p=>legDrop(p.k,p.s),
    lvOf,slots,progTxt,
    /* alle gleichen einer Art verschmelzen, i ist der Platz in der Liste des Begleiters, der bleibt */
    mergeAll(i){const p=D().list[i];return p?mergeAll(p.k,p):null;},
    showMerge,chestLuck,migrate(){cur=null;return D();},
    /* würfelt nur (für Tests): gibt die Art zurück */
    roll,
    /* schenkt einen Begleiter. artId wie in KINDS, sterne 0 bis 5 */
    give(artId,sterne){const p=add(artId,sterne||0,false);if(p)G.save();return p;},
    /* schenkt n gleiche einzeln (für Tests) */
    giveN(artId,n){const out=[];for(let i=0;i<n;i++){const p=add(artId,0,false);if(!p)break;out.push(p);}return out;},
    /* öffnet ein Ei ohne Bezahlen, zeigt das Fenster */
    open(golden){return hatch(!!golden);},
    /* a und b sind Plätze in der Liste */
    merge(a,b){const L=D().list;return merge(L[a],L[b]);},
    setActive(i){const L=D().list;return i<0||i==null?setAct(0):L[i]?setAct(L[i].id):false;},
    release(i){const L=D().list;return L[i]?release(L[i]):0;},
    /* legt Eier in den Bestand (Inventar, Tab „Tiere“), zum Beispiel als Belohnung vom Drachen */
    giveEgg(n,golden){const d=D();n=Math.max(1,n|0||1);if(golden)d.gold+=n;else d.eggs+=n;
      G.toast('Du bekommst '+(n>1?n+' ':'ein ')+(golden?(n>1?'Goldene Eier':'Goldenes Ei'):(n>1?'Begleiter-Eier':'Begleiter-Ei'))+'! Öffne '+(n>1?'sie':'es')+' im Inventar unter „Tiere“.');return n;},
    place(){c.snap=true;},closeWin,reveal,petUrl,eggUrl
  });
  Object.defineProperties(api,{
    list:{get(){return D().list;}},
    active:{get(){return act();}},
    activeIndex:{get(){const a=act();return a?D().list.indexOf(a):-1;}},
    eggs:{get(){const d=D();return{normal:d.eggs,gold:d.gold};}},
    pet:{get(){return c;}},
    winOpen:{get(){return winOpen;}},
    winShown:{get(){return winOpen&&shown;}},
    guardT:{get(){return guardT;},set(v){guardT=v;}},
    guards:{get(){return guards;}}
  });
  G.shared.companions=api;
});
