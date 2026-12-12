/* Mod „handwerk“ (4.12., Wunsch des Erfinders): Handwerk abrunden.
   - Fundstücke beim Abbauen mit der Spitzhacke: Alte Münzen, Kartenstücke (4 ergeben eine Schatzkarte, mods/secrets.js),
     Edelsteine (Saphir, Smaragd, Bernstein), Fossilien (Sammlung), Runenerz und ein seltenes Welt-Erz je Welt.
     Große Fund-Meldung mit Seltenheitsfarbe und eigenem Klang.
   - Schmelzofen neben der Werkbank: Erz zu Barren. Barren sparen Material bei Pfeilen, Münzen und Verstärkungssteinen.
   - Schriftrollen selbst machen: Wolle und Runenerz ergeben Pergament, Pergament und ein Edelstein ergeben eine Rolle.
   - Rezeptbuch: neue Rezepte entdeckt man, sobald man das Material dafür einmal hatte.
   - Handwerks-Stufe 1 bis 10 mit Handwerks-XP. Boni: Material sparen, mehr Fundstücke, Extra-Barren.
   Hängt sich an mods/mining.js (G.shared.mining.listen, RECIPES, WX, VIRT). Alle Namen und Zahlen sind Vorschläge.
   Für Tests und andere Mods: G.shared.handwerk */
MVZ.mod('handwerk',function(G){
  'use strict';
  const {HOOK,P,M}=G,fmt=G.fmt;
  const MN=G.shared.mining;
  if(!MN||!MN.listen){console.error('Erweiterung handwerk: mods/mining.js fehlt.');return;}

  /* ================= Stellschrauben (Vorschläge) ================= */
  const CFG={
    kindMul:{stein:.7,eisen:1,gold:1.2,kristall:1.5},      // Fundchance je Brocken-Sorte
    castleDrop:.006,                                     // Welt 9 (Schloss): Kronenerz von besiegten Zombies
    mapPieces:4,                                         // Kartenstücke für eine Schatzkarte
    coinShare:.15,                                       // Alte Münze: Anteil vom Münz-Rezept dieser Welt
    fossilDup:.3,                                        // doppeltes Fossil: Anteil vom Münz-Rezept
    need:[0,30,80,160,280,450,700,1000,1400,2000],        // Handwerks-XP für Stufe 1 bis 10
    savePer:.02,                                         // ab Stufe 2: pro Stufe 2 % Chance, das Material für ein Stück zu sparen
    find3:.2,find7:.4,                                   // Stufe 3 und 7: mehr Fundstücke
    oven5:.15,                                           // Stufe 5: Chance auf einen Barren extra
    fossilSet:.1,                                        // alle Fossilien: +10 % Fundstücke
    mineXp:1,                                            // Handwerks-XP pro abgebautem Brocken
    oven:{x:4.5,z:70.3,hx:.55,hz:.5}                     // Schmelzofen im Lager (neben der Werkbank)
  };
  const RAR={c:{n:'Gewöhnlich',col:'#dfe5e8',rgb:[.88,.9,.92],notes:[660,880]},s:{n:'Selten',col:'#5fb0ff',rgb:[.37,.69,1],notes:[660,880,1100]},
    e:{n:'Episch',col:'#c07bff',rgb:[.75,.48,1],notes:[587,784,988,1319]},l:{n:'Legendär',col:'#f4c430',rgb:[.96,.77,.19],notes:[523,659,784,1047,1319]}};
  /* Reihenfolge: das Seltenste wird zuerst gewürfelt, es gibt höchstens einen Fund pro Brocken */
  const FINDS=[
    {id:'welt',p:.02,r:'l',k:{gold:1.5,kristall:2}},
    {id:'rune',p:.04,r:'e',k:{kristall:2}},
    {id:'fossil',p:.03,r:'e',k:{stein:1.6}},
    {id:'gem',p:.06,r:'s',k:{}},
    {id:'karte',p:.04,r:'s',k:{}},
    {id:'muenze',p:.10,r:'c',k:{}}];
  const GEMS=[{id:'saphir',name:'Saphir',col:'#3f7bff',t:'Blauer Edelstein. Mit Pergament wird daraus eine XP-Schriftrolle'},
    {id:'smaragd',name:'Smaragd',col:'#2fbf5f',t:'Grüner Edelstein. Mit Pergament wird daraus eine Beute-Schriftrolle'},
    {id:'bernstein',name:'Bernstein',col:'#f0a02a',t:'Goldgelber Edelstein. Mit Pergament wird daraus eine Gold-Schriftrolle'}];
  const FOSSILS=[{id:'schnecke',name:'Ur-Schnecke',col:'#d9b98a'},{id:'farn',name:'Stein-Farn',col:'#8fae6a'},{id:'fisch',name:'Fisch-Gräte',col:'#c9d6dd'},
    {id:'zahn',name:'Urzeit-Zahn',col:'#efe6c8'},{id:'feder',name:'Stein-Feder',col:'#b8a8d8'},{id:'kaefer',name:'Ur-Käfer',col:'#a0703a'}];
  /* seltenes Erz je Welt: 0 bis 5 Hauptwelten, 6 Frostgipfel, 7 Gruselsumpf, 8 Schloss */
  const WELT=[
    {id:'w_bluete',name:'Blütenerz',col:'#ff8fc8',w:'Welt 1'},{id:'w_perle',name:'Perlenerz',col:'#f1e4ff',w:'Welt 2'},
    {id:'w_jade',name:'Jadeerz',col:'#3fbf7a',w:'Welt 3'},{id:'w_glut',name:'Glutstein',col:'#ff5a1f',w:'Welt 4'},
    {id:'w_mond',name:'Mondsilber',col:'#c9d6ff',w:'Welt 5'},{id:'w_tiefsee',name:'Tiefseeerz',col:'#2a7fbf',w:'Welt 6'},
    {id:'w_frost',name:'Frostglanz',col:'#bfefff',w:'Welt 7'},{id:'w_irrlicht',name:'Irrlichterz',col:'#a6ff6a',w:'Welt 8'},
    {id:'w_krone',name:'Kronenerz',col:'#ffcf3a',w:'Welt 9'}];

  /* ================= Material ================= */
  const MATS=[
    ['runenerz','Runenerz','#8a5cf0','Seltenes Fundstück beim Abbauen. Mit Wolle wird daraus Pergament'],
    ['pergament','Pergament','#efe2b8','Für Schriftrollen. An der Werkbank aus Wolle und Runenerz'],
    ['eisenbarren','Eisenbarren','#c9ced3','Aus dem Schmelzofen. Für Pfeile und Rüstungssteine'],
    ['goldbarren','Goldbarren','#ffd34a','Aus dem Schmelzofen. Für Münzen und Waffensteine'],
    ['kartenstueck','Kartenstück','#e9d7a4','Vier Stück ergeben eine Schatzkarte']];
  for(const m of MATS){G.matDef(m[0],m[1],m[2],m[3]);MN.MATNAME[m[0]]=m[1];MN.MATCOL[m[0]]=m[2];}
  for(const g of GEMS){G.matDef(g.id,g.name,g.col,g.t);MN.MATNAME[g.id]=g.name;MN.MATCOL[g.id]=g.col;}
  for(const w of WELT){G.matDef(w.id,w.name,w.col,'Seltenes Erz aus '+w.w+'. Für starke Schriftrollen');MN.MATNAME[w.id]=w.name;MN.MATCOL[w.id]=w.col;}
  if(!MN.MATNAME.wolle){MN.MATNAME.wolle='Wolle';MN.MATCOL.wolle='#f1efe6';}
  /* „ein beliebiges Welt-Erz“ für Rezepte: nimmt immer von dem, wovon man am meisten hat */
  MN.VIRT.welterz={name:'Welt-Erz (beliebig)',col:'#ff8fc8',
    count(){let s=0;for(const w of WELT)s+=G.matCount(w.id);return s;},
    take(n){for(let i=0;i<n;i++){let b=null;for(const w of WELT)if(G.matCount(w.id)>0&&(!b||G.matCount(w.id)>G.matCount(b.id)))b=w;if(b)G.mat(b.id,-1);}}};

  /* ================= Daten ================= */
  const isO=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
  const DEF={xp:0,found:0,fos:{},welt:{},known:{},seen:{},made:{},finds:{},tip:false};
  function data(){const d=G.data('handwerk',DEF);for(const k of['fos','welt','known','seen','made','finds'])if(!isO(d[k]))d[k]={};if(!(d.xp>=0))d.xp=0;if(!(d.found>=0))d.found=0;return d;}
  const level=()=>{const x=data().xp;let l=1;for(let i=1;i<CFG.need.length;i++)if(x>=CFG.need[i])l=i+1;return l;};
  const saveChance=l=>l>=2?(l-1)*CFG.savePer:0;
  const fossilsAll=()=>FOSSILS.every(f=>data().fos[f.id]>0);
  function findMul(){const l=level();let m=1;if(l>=7)m+=CFG.find7;else if(l>=3)m+=CFG.find3;if(fossilsAll())m+=CFG.fossilSet;
    try{m*=Math.sqrt(G.luck());}catch(e){}return m;}
  const BONUS=[[2,()=>'Material sparen: '+Math.round(saveChance(2)*100)+' % Chance pro Stück'],[3,()=>'+'+Math.round(CFG.find3*100)+' % Fundstücke'],
    [4,()=>'Rezept: Starke Schriftrolle'],[5,()=>Math.round(CFG.oven5*100)+' % Chance auf einen Extra-Barren'],[7,()=>'+'+Math.round(CFG.find7*100)+' % Fundstücke'],[10,()=>'Titel: Meister-Handwerker']];
  function bonusNow(l){const a=[];if(l>=2)a.push('spart Material zu '+Math.round(saveChance(l)*100)+' %');if(l>=3)a.push('+'+Math.round((l>=7?CFG.find7:CFG.find3)*100)+' % Fundstücke');if(l>=5)a.push(Math.round(CFG.oven5*100)+' % Extra-Barren');return a.join(' · ');}
  function addXp(n){
    if(!(n>0))return;const d=data(),l0=level();d.xp+=n;const l=level();
    if(l>l0){G.banner('Handwerk Stufe '+l+'!');G.SND.level();
      const b=BONUS.filter(e=>e[0]>l0&&e[0]<=l).map(e=>e[1]()).join(', ');
      setTimeout(()=>G.toast('Handwerks-Stufe '+l+'.'+(b?' Neu: '+b+'.':' Du sparst jetzt öfter Material.')),900);}
  }

  /* ================= Fund-Meldung ================= */
  G.css('#hwFind{position:absolute;left:50%;top:22%;transform:translateX(-50%);display:flex;align-items:center;gap:14px;padding:10px 20px 10px 14px;border-radius:14px;background:rgba(14,19,16,.92);border:3px solid var(--c,#dfe5e8);box-shadow:0 0 26px var(--c,#dfe5e8),0 8px 24px rgba(0,0,0,.5);pointer-events:none;z-index:7;white-space:nowrap}'+
    '#hwFind[hidden]{display:none}#hwFind.pop{animation:hwPop .45s cubic-bezier(.2,1.6,.4,1)}'+
    '@keyframes hwPop{0%{transform:translateX(-50%) scale(.3);opacity:0}100%{transform:translateX(-50%) scale(1);opacity:1}}'+
    '#hwFind .gem{width:34px;height:34px;transform:rotate(45deg);border:3px solid #0b0f0c;box-shadow:inset 5px 5px 0 rgba(255,255,255,.45),inset -5px -5px 0 rgba(0,0,0,.25);flex:none;margin:4px}'+
    '#hwFind small{display:block;font:400 11px var(--f-display);letter-spacing:.12em;color:var(--c)}#hwFind b{display:block;font:700 22px var(--f-body);color:var(--paper)}#hwFind em{display:block;font:600 13px var(--f-body);color:#cfd8cf;font-style:normal}'+
    'body.touch #hwFind{top:16%;padding:6px 12px 6px 8px;gap:9px;border-width:2px}body.touch #hwFind .gem{width:22px;height:22px}body.touch #hwFind b{font-size:16px}body.touch #hwFind em{font-size:11px}body.touch #hwFind small{font-size:9px}');
  let popEl=null,popT=null;
  function popup(name,rar,col,sub){
    const R=RAR[rar]||RAR.c;
    try{
      if(!popEl)popEl=G.hud('<div id="hwFind" hidden><span class="gem"></span><span><small></small><b></b><em></em></span></div>');
      popEl.style.setProperty('--c',R.col);popEl.querySelector('.gem').style.background=col;
      popEl.querySelector('small').textContent='FUNDSTÜCK · '+R.n.toUpperCase();popEl.querySelector('b').textContent=name;popEl.querySelector('em').textContent=sub||'';
      popEl.hidden=false;popEl.classList.remove('pop');void popEl.offsetWidth;popEl.classList.add('pop');
      clearTimeout(popT);popT=setTimeout(()=>{if(popEl)popEl.hidden=true;},rar==='l'?3800:2800);
    }catch(e){}
    R.notes.forEach((f,i)=>setTimeout(()=>G.beep(f,i===R.notes.length-1?.22:.09,'triangle',.05,rar==='l'?40:0),i*85));
    if(rar==='e'||rar==='l')setTimeout(()=>{G.beep(2093,.08,'sine',.03);G.beep(2637,.12,'sine',.025);},R.notes.length*85+60);
  }

  /* ================= Fundstücke ================= */
  const tw=(k,n)=>{try{const t=G.shared.tageswerk;if(t)t.count(k,n);}catch(e){}};
  const rnd=a=>a[Math.floor(Math.random()*a.length)];
  const coinsBase=()=>{try{return MN.coins();}catch(e){return 50;}};
  function secretsMap(){try{const s=G.shared.secrets;return s&&s.data?s.data().map:null;}catch(e){return null;}}
  /* vier Kartenstücke werden zur Schatzkarte (über mods/secrets.js), wenn gerade keine andere offen ist */
  function joinMap(quiet){
    if(G.matCount('kartenstueck')<CFG.mapPieces)return false;
    const s=G.shared.secrets;
    if(s&&secretsMap()){if(!quiet)G.toast('Du hast schon eine Schatzkarte. Finde erst diese Truhe, dann setzt du die nächste zusammen.');return false;}
    if(G.S.world>=6&&!(G.W&&G.W.main)){if(!quiet)G.toast('Hier geht das nicht. Setz die Karte in einer Hauptwelt zusammen.');return false;}
    G.mat('kartenstueck',-CFG.mapPieces);
    if(s){G.dropItem(P.x,P.z,{k:'tmap'});const d=G.drops[G.drops.length-1];if(d&&d.it&&d.it.k==='tmap'&&G.pickDrop(d)){const i=G.drops.indexOf(d);if(i>=0)G.drops.splice(i,1);}}
    else{const c=coinsBase()*3;G.addCoins(c);G.toast('Die Karte führt zu einem kleinen Schatz: +'+fmt(c)+' Münzen.');}
    return true;
  }
  function give(f,x,z,ti){
    const d=data();let name='',col='#ffffff',sub='',rar=f.r;
    if(f.id==='muenze'){const c=Math.max(5,Math.round(coinsBase()*CFG.coinShare));G.addCoins(c);name='Alte Münze';col='#d9a84a';sub='+'+fmt(c)+' Münzen';}
    else if(f.id==='karte'){const n=G.mat('kartenstueck',1);name='Kartenstück';col='#e9d7a4';sub=n>=CFG.mapPieces?'Die Karte ist komplett!':n+' von '+CFG.mapPieces+' für eine Schatzkarte';
      if(n>=CFG.mapPieces)setTimeout(()=>{if(joinMap(false))G.toast('Vier Kartenstücke ergeben eine Schatzkarte!');},1600);}
    else if(f.id==='gem'){const g=rnd(GEMS);G.mat(g.id,1);name=g.name;col=g.col;sub='Edelstein für Schriftrollen';}
    else if(f.id==='fossil'){const fo=rnd(FOSSILS),had=d.fos[fo.id]>0;d.fos[fo.id]=(d.fos[fo.id]||0)+1;name=fo.name;col=fo.col;
      if(had){const c=Math.max(5,Math.round(coinsBase()*CFG.fossilDup));G.addCoins(c);sub='Hast du schon. Das Museum zahlt +'+fmt(c)+' Münzen';rar='s';}
      else{const n=FOSSILS.filter(q=>d.fos[q.id]>0).length;sub='Neu in deiner Sammlung: '+n+' von '+FOSSILS.length;
        try{if(G.shared.album)G.shared.album.give('fos_'+fo.id);}catch(e){}
        if(n===FOSSILS.length)setTimeout(()=>{G.banner('Alle Fossilien!');G.toast('Deine Fossilien-Sammlung ist voll. Ab jetzt findest du '+Math.round(CFG.fossilSet*100)+' % mehr Fundstücke.');},1800);}}
    else if(f.id==='rune'){G.mat('runenerz',1);name='Runenerz';col='#8a5cf0';sub='Mit Wolle wird daraus Pergament';}
    else if(f.id==='welt'){const w=WELT[ti]||WELT[0],first=!d.welt[w.id];G.mat(w.id,1);d.welt[w.id]=(d.welt[w.id]||0)+1;name=w.name;col=w.col;
      sub=first?'Neu! '+WELT.filter(q=>d.welt[q.id]>0).length+' von '+WELT.length+' Welt-Erzen':'Seltenes Erz aus '+w.w;}
    d.found++;d.finds[f.id]=(d.finds[f.id]||0)+1;
    G.floatText(x,2,z,name+'!','gain');G.puff(x,1,z,(RAR[rar]||RAR.c).rgb,rar==='l'?40:rar==='e'?28:18);
    popup(name,rar,col,sub);
    tw('find',1);
    if(!d.tip){d.tip=true;setTimeout(()=>G.toast('Beim Abbauen findest du manchmal Fundstücke. Deine Sammlung steht im Inventar unter „Sachen“.'),3000);}
    return{id:f.id,name};
  }
  function roll(n){
    const ti=MN.TIDX(G.S.world);if(ti<0)return null;
    const km=CFG.kindMul[n.kind]||1,fm=findMul();
    for(const f of FINDS){const p=f.p*km*fm*(f.k[n.kind]||1);if(Math.random()<p)return give(f,n.x,n.z,ti);}
    return null;
  }

  /* ================= Rezepte ================= */
  const R=MN.RECIPES;
  const scr=()=>G.shared.scrolls;
  const scrOn=()=>!!(scr()&&scr().add&&scr().KINDS);
  function extraBars(n){if(level()<5)return 0;let x=0;for(let i=0;i<n;i++)if(Math.random()<CFG.oven5)x++;return x;}
  function bars(id,name,n){const x=extraBars(n);G.mat(id,n+x);return'+'+(n+x)+' '+name+'.'+(x?' Der Ofen war richtig heiß: '+x+' extra!':'');}
  function scroll(kind,tier,n){const k=scr().KINDS.find(q=>q.id===kind);scr().add(kind,tier,n);return'+'+n+' '+(k?k.name:'Schriftrolle')+(tier>1?' Stufe '+tier:'')+'. Benutzen im Inventar unter „Schriftrollen“.';}
  const NEW=[
    {id:'eisenbarren',grp:'ofen',col:'#c9ced3',name:()=>'1 Eisenbarren',txt:'Aus Barren werden mehr Pfeile und Rüstungssteine',cost:{eisenerz:3},hx:3,
      make(n){return bars('eisenbarren','Eisenbarren',n);}},
    {id:'goldbarren',grp:'ofen',col:'#ffd34a',name:()=>'1 Goldbarren',txt:'Aus Barren werden mehr Münzen und Waffensteine',cost:{golderz:3},hx:4,
      make(n){return bars('goldbarren','Goldbarren',n);}},
    {id:'pfeile60',grp:'waffen',lv:2,col:'#e6ebee',name:()=>'60 Eisenpfeile',txt:'Aus Barren gibt es mehr Pfeile',cost:{eisenbarren:2},hx:4,
      room:()=>Math.floor((999-G.S.arrows[1])/60),full:'Mehr als 999 Eisenpfeile kannst du nicht tragen.',
      make(n){G.S.arrows[1]=Math.min(999,G.S.arrows[1]+60*n);G.resetSig();return'+'+60*n+' Eisenpfeile.';}},
    {id:'wstein_b',grp:'waffen',lv:3,col:'#ff7a3c',name:()=>'1 Waffenstein',txt:'Mit Barren brauchst du weniger Kristall',cost:{goldbarren:1,kristall:3},hx:6,on:()=>!!G.shared.forge,
      make(n){G.mat('wstein',n);return'+'+n+(n===1?' Waffenstein.':' Waffensteine.');}},
    {id:'rstein_b',grp:'waffen',lv:3,col:'#4fc3f7',name:()=>'1 Rüstungsstein',txt:'Mit Barren brauchst du weniger Kristall',cost:{eisenbarren:2,kristall:3},hx:6,on:()=>!!G.shared.forge,
      make(n){G.mat('rstein',n);return'+'+n+(n===1?' Rüstungsstein.':' Rüstungssteine.');}},
    {id:'muenzen_b',grp:'muenzen',lv:2,col:'#ffd34a',name:()=>fmt(coinsBase())+' Münzen',txt:'Ein Goldbarren bringt so viel wie 4 Golderz',cost:{goldbarren:1},hx:2,
      room:()=>Math.floor((G.bagCap()-G.S.coins+1e-6)/coinsBase()),full:'Deine Tasche ist zu voll für diese Münzen.',
      make(n){const c=coinsBase()*n;G.addCoins(c);G.SND.coin();return'+'+fmt(c)+' Münzen.';}},
    {id:'pergament',grp:'rollen',lv:2,col:'#efe2b8',name:()=>'2 Pergament',txt:'Aus Pergament machst du Schriftrollen',cost:{wolle:2,runenerz:1},hx:6,on:scrOn,
      make(n){G.mat('pergament',2*n);return'+'+2*n+' Pergament.';}},
    {id:'rolle_xp',grp:'rollen',lv:2,col:'#7bd3ff',name:()=>'XP-Schriftrolle',txt:'Du suchst die Sorte selbst aus',cost:{pergament:1,saphir:1},hx:4,on:scrOn,make(n){return scroll('xp',1,n);}},
    {id:'rolle_loot',grp:'rollen',lv:2,col:'#5fd06a',name:()=>'Beute-Schriftrolle',txt:'Du suchst die Sorte selbst aus',cost:{pergament:1,smaragd:1},hx:4,on:scrOn,make(n){return scroll('loot',1,n);}},
    {id:'rolle_gold',grp:'rollen',lv:2,col:'#f4c430',name:()=>'Gold-Schriftrolle',txt:'Du suchst die Sorte selbst aus',cost:{pergament:1,bernstein:1},hx:4,on:scrOn,make(n){return scroll('gold',1,n);}},
    {id:'rolle_stark',grp:'rollen',lv:4,col:'#ff8fc8',name:()=>'Starke Schriftrolle (Stufe 2)',txt:'Welche Sorte es wird, ist Zufall',cost:{pergament:2,welterz:1},hx:12,on:scrOn,
      make(n){const ks=scr().KINDS,c={};for(let i=0;i<n;i++){const k=rnd(ks);scr().add(k.id,2,1);c[k.name]=(c[k.name]||0)+1;}
        return'+'+Object.keys(c).map(k=>c[k]+' '+k).join(', ')+' Stufe 2.';}}];
  /* Die Werkbank sortiert nach grp, die Reihenfolge hier zählt nur innerhalb einer Gruppe */
  for(const r of NEW)R.push(r);
  const BAU=['treppe','tuer','fenster'];
  const HX={block:1,pfeile:2,muenzen:2,wstein:5,rstein:5,rolle:4,plugs:2};
  /* Rezepte gelten als bekannt, wenn sie nur Grund-Material brauchen. Die anderen entdeckt man. */
  const BASIC=['stein','eisenerz','golderz','kristall','steinblock','wolle'];
  const HINT={runenerz:'Runenerz findest du manchmal beim Abbauen.',pergament:'Pergament machst du aus Wolle und Runenerz.',saphir:'Edelsteine findest du manchmal beim Abbauen.',
    smaragd:'Edelsteine findest du manchmal beim Abbauen.',bernstein:'Edelsteine findest du manchmal beim Abbauen.',eisenbarren:'Schmelz erst Eisenerz im Schmelzofen.',
    goldbarren:'Schmelz erst Golderz im Schmelzofen.',welterz:'Jede Welt hat ein eigenes, sehr seltenes Erz.'};
  const real=r=>!(r.on&&!r.on());
  const isBasic=r=>Object.keys(r.cost).every(id=>BASIC.indexOf(id)>=0);
  const seenMat=id=>id==='welterz'?WELT.some(w=>data().seen[w.id]):!!data().seen[id];
  const known=r=>{if(!r)return false;const d=data();return isBasic(r)||!!d.known[r.id]||!!d.made[r.id];};
  function hintOf(r){for(const id in r.cost)if(BASIC.indexOf(id)<0&&!seenMat(id))return HINT[id]||'Sammle neues Material.';return'';}
  /* Material, das man schon einmal hatte, merken. Neue Rezepte melden. */
  let started=false;
  function scan(quiet){
    const d=data();let news=[];
    const ids={};for(const r of R)for(const id in r.cost)ids[id]=1;for(const w of WELT)ids[w.id]=1;
    for(const id in ids){if(id==='welterz')continue;if(!d.seen[id]&&G.matCount(id)>0)d.seen[id]=1;}
    for(const r of R){if(!real(r)||known(r))continue;if(Object.keys(r.cost).every(id=>BASIC.indexOf(id)>=0||seenMat(id))){d.known[r.id]=1;news.push(r);}}
    if(news.length&&!quiet){G.SND.quest();G.toast('Neues Rezept im Rezeptbuch: '+news.map(r=>r.name()).join(', ')+'. Schau an der Werkbank nach!');}
    return news;
  }
  const book=()=>{const all=R.filter(real);return{all:all.length,known:all.filter(known).length,made:all.filter(r=>data().made[r.id]).length};};
  for(const r of R)if(!r.grp&&BAU.indexOf(r.id)>=0)r.grp='bauen';

  /* Werkbank-Erweiterung */
  const bar=(v,n)=>'<span class="hwBar"><i style="width:'+Math.round(Math.min(1,v/n)*100)+'%"></i></span>';
  G.css('.hwBar{display:block;height:9px;max-width:330px;margin:4px 0 2px;background:#0c100d;border:2px solid #0b0f0c;border-radius:6px;overflow:hidden}.hwBar i{display:block;height:100%;background:linear-gradient(90deg,#c98a3a,#f4c430)}'+
    '.hwBook{font-size:12px;background:#efe2b8;color:#2a1d00;border-radius:7px;padding:1px 7px;margin-left:6px;vertical-align:2px;white-space:nowrap}'+
    '.hwSet{display:flex;flex-wrap:wrap;gap:5px;margin-top:4px}.hwSet span{display:inline-flex;align-items:center;gap:5px;font-size:12px;border-radius:7px;padding:2px 7px;background:#2c3b31;color:#8d9a90}.hwSet span.on{background:#3a4a3f;color:var(--paper)}'+
    '.hwSet span i{width:10px;height:10px;transform:rotate(45deg);border:1px solid #0b0f0c;background:#55605a}');
  MN.WX.level=level;
  MN.WX.known=r=>known(r);
  MN.WX.hint=r=>hintOf(r);
  MN.WX.top=()=>{
    const d=data(),l=level(),nx=CFG.need[l],b=book();
    const next=BONUS.find(e=>e[0]>l),now=bonusNow(l);
    return G.row(false,G.swt('#c98a3a'),'Handwerks-Stufe '+l+(l>=10?' · Meister':'')+' <span class="hwBook">Rezeptbuch '+b.known+' von '+b.all+' entdeckt</span>',
      (nx?bar(d.xp-CFG.need[l-1],nx-CFG.need[l-1])+fmt(d.xp)+' von '+fmt(nx)+' Handwerks-XP':'Höchste Stufe erreicht')+
      (now?' · '+now:'')+(next?' · ab Stufe '+next[0]+': '+next[1]():''),'');
  };

  /* ================= Zuhören: Abbauen, Herstellen, Bauen ================= */
  MN.listen((ev,a,b)=>{
    if(ev==='mine'){addXp(CFG.mineXp);roll(a);scan(false);return;}
    if(ev!=='craft')return;
    const r=a,n=b,d=data(),l=level();
    d.made[r.id]=(d.made[r.id]||0)+n;
    addXp((r.hx||HX[r.id]||2)*n);
    /* Material sparen: pro Stück eine Chance, echtes Material zurückzubekommen */
    let saved=0;const p=saveChance(l);
    if(p>0)for(let i=0;i<n;i++)if(Math.random()<p)saved++;
    if(saved){for(const id in r.cost)if(!MN.VIRT[id])G.mat(id,r.cost[id]*saved);}
    setTimeout(()=>scan(false),50);
    return saved?'Geschickt! Material für '+saved+(saved===1?' Stück':' Stück')+' gespart.':'';
  });
  /* Schloss (Welt 9) hat keine Erzbrocken: dort lassen Zombies selten Kronenerz fallen */
  HOOK.kill.push((z,reward)=>{
    if(!reward||!G.W||!G.W.castle||!G.W.main)return;
    if(Math.random()<CFG.castleDrop*Math.sqrt(G.luck()))give(FINDS[0],z.x,z.z,8);
  });

  /* ================= Schmelzofen im Lager ================= */
  const O=CFG.oven;
  const ovenOk=w=>MN.TIDX(w)>=0;
  HOOK.solids.unshift((add,world)=>{if(ovenOk(world))add(O.x-O.hx,O.z-O.hz,O.x+O.hx,O.z+O.hz,1.6,{mn:true,hw:true});});
  const ST=[.5,.5,.53],ST2=[.38,.38,.41],BR=[.55,.33,.24];
  HOOK.stat.push((m,w,world)=>{
    if(!ovenOk(world))return;
    const x=O.x,z=O.z,b=(x0,y0,z0,x1,y1,z1,c,t)=>m.box(null,x+x0,y0,z+z0,x+x1,y1,z+z1,c,1,t);
    b(-.55,0,-.5,.55,1.15,.5,ST,G.T_STEIN);b(-.6,1.15,-.55,.6,1.3,.55,ST2,G.T_STEIN);b(-.42,1.3,-.38,.42,1.45,.38,ST,G.T_STEIN);
    b(-.2,1.45,-.25,.12,2.5,.07,BR);b(-.24,2.45,-.29,.16,2.6,.11,ST2);              // Schornstein
    b(.55,.18,-.3,.6,.72,.3,[.12,.08,.06]);                                            // Ofenloch nach Osten
    b(.55,.72,-.36,.64,.8,.36,ST2);b(.55,.1,-.36,.64,.18,.36,ST2);
    b(.62,0,-.55,1.05,.08,.55,ST2);                                                    // Ablage davor
    b(.7,.08,-.4,.95,.22,-.15,[.82,.84,.86]);b(.7,.08,.12,.95,.2,.38,[1,.83,.3]);     // zwei Barren
  });
  HOOK.render.push((dyn,dynT)=>{
    if(!ovenOk(G.S.world)||G.state==='menu')return;
    const x=O.x,z=O.z,t=G.time,f=.75+.25*Math.sin(t*7)+.1*Math.sin(t*13);
    dyn.box(null,x+.6,.18,z-.26,x+.615,.18+.3*f,z+.26,[1,.35+.15*f,.08]);
    dyn.box(null,x+.605,.18,z-.16,x+.625,.18+.46*f,z+.16,[1,.62+.2*f,.18]);
    dyn.box(null,x+.61,.18,z-.07,x+.63,.18+.52*f,z+.07,[1,.92,.55]);
    dynT.box(null,x+.5,.15,z-.34,x+.8,.85,z+.34,[1,.55,.15],.18+.12*f);
    if(Math.random()<.04&&G.parts)G.parts.push({x:x-.04,y:2.62,z:z-.09,vx:(Math.random()-.5)*.2,vy:.6+Math.random()*.4,vz:(Math.random()-.5)*.2,life:1.6,c:[.55,.55,.58],s:.07});
  });
  const IT={id:'hw-oven',x:O.x+.9,z:O.z,r:2.4,txt:'Rechtsklick: Schmelzofen benutzen',tt:'Antippen: Schmelzofen benutzen',use(){if(MN.open)MN.open();}};
  HOOK.interact.push(w=>ovenOk(w)?[IT]:[]);

  /* ================= Inventar: Sammlung unter „Sachen“ ================= */
  function stuff(){
    const d=data(),l=level(),b=book(),k=G.matCount('kartenstueck'),fn=FOSSILS.filter(f=>d.fos[f.id]>0).length,wn=WELT.filter(w=>d.welt[w.id]>0).length;
    let h=G.grp('Handwerk und Fundstücke · '+fmt(d.found)+' Fundstücke gefunden');
    h+=G.row(false,G.swt('#c98a3a'),'Handwerks-Stufe '+l,(CFG.need[l]?bar(d.xp-CFG.need[l-1],CFG.need[l]-CFG.need[l-1])+fmt(d.xp)+' von '+fmt(CFG.need[l])+' XP · ':'')+'Rezeptbuch '+b.known+' von '+b.all+'. Werkbank und Schmelzofen stehen im Lager.','');
    h+=G.row(fn>=FOSSILS.length,G.swt('#d9b98a'),'Fossilien: '+fn+' von '+FOSSILS.length,'<span class="hwSet">'+FOSSILS.map(f=>'<span class="'+(d.fos[f.id]>0?'on':'')+'"><i'+(d.fos[f.id]>0?' style="background:'+f.col+'"':'')+'></i>'+(d.fos[f.id]>0?f.name:'???')+'</span>').join('')+'</span>'+
      (fn>=FOSSILS.length?'Volle Sammlung: +'+Math.round(CFG.fossilSet*100)+' % Fundstücke.':'Volle Sammlung: +'+Math.round(CFG.fossilSet*100)+' % Fundstücke für immer.'),'');
    h+=G.row(wn>=WELT.length,G.swt('#ff8fc8'),'Welt-Erze: '+wn+' von '+WELT.length,'<span class="hwSet">'+WELT.map(w=>'<span class="'+(d.welt[w.id]>0?'on':'')+'"><i'+(d.welt[w.id]>0?' style="background:'+w.col+'"':'')+'></i>'+(d.welt[w.id]>0?w.name:w.w)+'</span>').join('')+'</span>'+
      'Jede Welt hat ein eigenes seltenes Erz. In Welt 9 tragen es die Zombies.','');
    h+=G.row(false,G.swt('#e9d7a4'),'Kartenstücke: '+k+' von '+CFG.mapPieces,'Vier Stück ergeben eine Schatzkarte mit einer Truhe in der Welt.',k>=CFG.mapPieces?G.act('Zusammensetzen','hw:map'):'');
    return h;
  }
  if(G.tabExt)G.tabExt('istuff',stuff);
  HOOK.shopAct.push((k,a)=>{if(k!=='hw')return false;if(a[1]==='map'&&joinMap(false))G.setState('play');return true;});

  /* ================= Sticker und Erfolge ================= */
  try{if(G.shared.album)for(const f of FOSSILS)G.shared.album.def('fos_'+f.id,'Fossil: '+f.name,f.col,false,'Fossilien');}catch(e){}
  if(G.achDef){
    G.achDef('hw_fund','Schatzsucher','Finde 25 Fundstücke beim Abbauen',()=>data().found>=25,2);
    G.achDef('hw_fossil','Fossilien-Forscher','Sammle alle '+FOSSILS.length+' Fossilien',fossilsAll,3);
    G.achDef('hw_welt','Welten-Geologe','Finde alle '+WELT.length+' Welt-Erze',()=>WELT.every(w=>data().welt[w.id]>0),5);
    G.achDef('hw_meister','Meister-Handwerker','Erreiche Handwerks-Stufe 10',()=>level()>=10,4);
  }

  let scanT=0;
  HOOK.start.push(()=>{data();scan(true);started=true;});
  HOOK.update.push(dt=>{scanT-=dt;if(scanT<=0){scanT=2;if(started)scan(false);}});

  G.shared.handwerk={CFG,FINDS,GEMS,FOSSILS,WELT,RAR,data,level,addXp,saveChance,findMul,roll,give(id,ti){const f=FINDS.find(q=>q.id===id);return f?give(f,P.x,P.z,ti===undefined?Math.max(0,MN.TIDX(G.S.world)):ti):null;},
    joinMap,known,scan,book,popup,stuff,OVEN:O};
});
