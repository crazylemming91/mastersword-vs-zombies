/* Diamant-Verstärker (11.12., Wunsch des Vaters): „Mit einem speziellen Diamanten-Rezept seine Waffe zu 100 % verstärken (bis +5).“
   - Neues Material Diamant. Findet man selten beim Abbauen (am ehesten in Kristall-Brocken) oder presst ihn an der Werkbank aus Kristall und Golderz.
   - Neues Rezept an der Werkbank (Gruppe „Waffen und Verstärken“): Diamant-Verstärker. Er verstärkt die Waffe in deiner Hand sicher um +1
     (100 %, nichts kann zerbrechen), höchstens bis +5. Hast du gerade nicht den Bogen in der Hand, ist es dein Schwert.
   - Benutzt die Verstärkung des Kerns (G.enh, wie die Waffensteine in mods/forge.js): +1 ist 1,8-fach, +5 ist 5-fach. Der alte Weg mit
     Waffensteinen (75 %, kann zerbrechen) bleibt, darüber hinaus (+6 bis +10) geht es nur mit Waffensteinen.
   Alle Zahlen sind Vorschläge (CFG). Test-Schalter: G.shared.diamant */
MVZ.mod('diamant',function(G){
  'use strict';
  const {HOOK}=G;
  const fmt=n=>G.fmt(n),err=e=>console.error('Mod-Fehler',e);
  const CFG={
    MAX:5,                                              // bis +5 (Vater)
    COST:[                                              // Kosten für den Schritt auf +1 … +5: Diamanten, Kristalle, Münzen (Vorschlag)
      {diamant:1,kristall:4,coins:10000},
      {diamant:2,kristall:6,coins:25000},
      {diamant:3,kristall:8,coins:60000},
      {diamant:4,kristall:12,coins:150000},
      {diamant:6,kristall:16,coins:400000}],
    PRESS:{kristall:8,golderz:4},                       // 1 Diamant pressen (Vorschlag)
    FIND:{kristall:.08,gold:.03,eisen:.01,stein:.01},   // Chance auf einen Diamanten je abgebautem Brocken (Vorschlag, andere Erze .02)
    FIND_OTHER:.02,
    HX:{press:6,plus:20}};                              // Handwerks-XP (mods/handwerk.js)
  const data=()=>{const d=G.data('diamant',{found:0,pressed:0,plus:0,best:0,tip:false});return d;};
  G.matDef('diamant','Diamant','#6fe6ee','Sehr selten. Für den Diamant-Verstärker an der Werkbank');
  const api={CFG,rng:Math.random,data};

  /* Welche Waffe wird verstärkt? Bogen, wenn er in der Hand ist, sonst das Schwert */
  function target(){
    const S=G.S;
    if(G.sel==='bow'&&S.bow>=0&&S.ownB.indexOf(S.bow)>=0){const b=G.BOWS[S.bow];return{t:'b',i:S.bow,name:b.name,l:G.enhB(S.bow)};}
    const w=G.SWORDS[S.sword]||G.SWORDS[0];
    return{t:'s',i:S.sword,name:w.name,l:G.enhS(S.sword),down:!!S.disarmed};}
  const costOf=l=>CFG.COST[Math.max(0,Math.min(CFG.MAX-1,l))];
  const mulTxt=l=>String(Math.round(G.enhMul(l)*10)/10).replace('.',',')+'-fach';
  /* Grund, warum es gerade nicht geht ('' = geht) */
  function why(){
    const t=target();
    if(t.down)return'Dein Schwert liegt am Boden. Heb es erst auf.';
    if(t.l>=CFG.MAX)return t.name+' ist schon +'+t.l+'. Mehr geht mit Diamanten nicht, nur noch mit Waffensteinen (Inventar, Verstärken).';
    const c=costOf(t.l);if(G.S.coins<c.coins)return'Dir fehlen '+fmt(Math.ceil(c.coins-G.S.coins))+' Münzen.';
    return'';}
  /* sicher verstärken. Material nimmt die Werkbank, Münzen nehmen wir hier */
  function plus(){
    const t=target();if(why())return false;
    const c=costOf(t.l),e=G.enh();
    G.S.coins-=c.coins;
    if(t.t==='b')e.b[t.i]=t.l+1;else e.s[t.i]=t.l+1;
    const d=data();d.plus++;d.best=Math.max(d.best,t.l+1);
    try{G.resetSig&&G.resetSig();}catch(e2){}
    G.banner(t.name+' +'+(t.l+1)+'!');
    G.puff(G.P.x,1.4,G.P.z,[.44,.9,.93],22);
    return t;}
  api.target=target;api.why=why;api.plus=plus;api.costOf=costOf;

  /* Recipes: an die Werkbank aus mods/mining.js hängen */
  const PRESS={id:'diamant',grp:'waffen',col:'#6fe6ee',name:()=>'1 Diamant',txt:'Aus Kristall und Golderz gepresst. Für den Diamant-Verstärker',cost:CFG.PRESS,hx:CFG.HX.press,
    make(n){G.mat('diamant',n);data().pressed+=n;return'+'+n+(n===1?' Diamant.':' Diamanten.');}};
  const PLUS={id:'diamantplus',grp:'waffen',col:'#9ff3f7',hx:CFG.HX.plus,
    name(){const t=target();return t.l>=CFG.MAX?'Diamant-Verstärker · '+t.name+' +'+t.l:'Diamant-Verstärker · '+t.name+(t.l?' +'+t.l:'')+' auf +'+(t.l+1);},
    get cost(){const t=target();if(t.l>=CFG.MAX)return{};const c=costOf(t.l);return{diamant:c.diamant,kristall:c.kristall};},
    get txt(){const t=target();if(t.l>=CFG.MAX)return'Ganz verstärkt (bis +'+CFG.MAX+'). Weiter nur mit Waffensteinen.';
      return'100 % sicher, nichts kann zerbrechen · dazu '+fmt(costOf(t.l).coins)+' Münzen · Schaden '+(t.l?mulTxt(t.l):'normal')+' auf '+mulTxt(t.l+1)+(t.t==='b'?' · gilt für den Bogen in deiner Hand':' · nimm den Bogen in die Hand, um ihn zu verstärken');},
    room(){return why()?0:1;},
    get full(){return why();},
    make(){const t=plus();if(!t)return'';return t.name+' ist jetzt +'+(t.l+1)+'. Dein ganzer Schaden mit dieser Waffe ist '+mulTxt(t.l+1)+'.';}};
  api.PRESS=PRESS;api.PLUS=PLUS;

  let hooked=false;
  function hook(){
    const MN=G.shared.mining;if(hooked||!MN||!MN.RECIPES)return;hooked=true;
    MN.RECIPES.push(PRESS,PLUS);
    if(MN.MATNAME&&!MN.MATNAME.diamant){MN.MATNAME.diamant='Diamant';MN.MATCOL.diamant='#6fe6ee';}
    if(MN.listen)MN.listen((art,a)=>{
      if(art!=='mine'||!a)return;
      const p=CFG.FIND[a.kind]!==undefined?CFG.FIND[a.kind]:CFG.FIND_OTHER;
      if(api.rng()>=p)return;
      G.mat('diamant',1);const d=data();d.found++;
      try{G.floatText(a.x,2.1,a.z,'+1 Diamant','gain');G.puff(a.x,1,a.z,[.44,.9,.93],14);G.beep(1320,.12,'triangle',.05);}catch(e){}
      if(!d.tip){d.tip=true;G.toast('Ein Diamant! An der Werkbank machst du damit deine Waffe sicher stärker.');}
    });
  }
  hook();
  /* Rezept gleich im Rezeptbuch von mods/handwerk.js zeigen (nicht erst nach dem ersten Diamanten), damit man weiß, wofür man sammelt */
  function known(){try{if(G.shared.handwerk||G.S.mods.handwerk){const h=G.data('handwerk');if(h.known&&typeof h.known==='object')h.known.diamantplus=1;}}catch(e){}}
  let ext=false;
  HOOK.start.push(()=>{try{hook();data();known();
    if(!ext&&G.tabExt){ext=G.tabExt('forge',()=>{const t=target();
      return G.grp('Sicher verstärken (bis +'+CFG.MAX+')')+G.row(false,G.swt('#6fe6ee'),'Diamant-Verstärker an der Werkbank',
        '100 % sicher, nichts kann zerbrechen. Du hast '+G.matCount('diamant')+(G.matCount('diamant')===1?' Diamant':' Diamanten')+'. '+
        (t.l>=CFG.MAX?t.name+' ist schon +'+t.l+'.':'Nächster Schritt für '+t.name+': '+costOf(t.l).diamant+' Diamant'+(costOf(t.l).diamant>1?'en':'')+', '+costOf(t.l).kristall+' Kristalle, '+fmt(costOf(t.l).coins)+' Münzen.'),'');});}
  }catch(e){err(e);}});
  if(G.achDef)G.achDef('diaPlus5','Diamant-Schmied','Verstärke eine Waffe mit dem Diamant-Verstärker auf +5',()=>data().best>=CFG.MAX,3);
  G.shared.diamant=api;
});
