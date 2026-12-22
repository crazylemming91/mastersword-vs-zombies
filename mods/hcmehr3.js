/* Hardcore-Welt: noch mehr Hardcore, Teil 3 (Vater, 22.12.: „bau alles ein!“). Gilt nur in der Hardcore-Welt (mods/hcwelt.js).
   1. Kälte und Wärme: nachts und im Regen wird dir draußen kalt (Anzeige „Wärme“). Zu kalt: Ausdauer sinkt schneller und du zitterst (Bild wackelt leicht).
      Sehr kalt: ab und zu werden Arme oder Füße schlechter. Warm wird es am Lagerfeuer (hcextra), im Haus (mit Brettern zu noch schneller), in der Sonne
      und bei Hitze. Strickmütze und dicke Jacke (Werkbank oder in den verlassenen Orten) halten warm.
   2. Waffen gehen kaputt: Messer, Knockback-Stick, Bogen, Speer und Steinaxt haben Haltbarkeit (Balken in der Leiste). Jeder Treffer (Bogen: jeder Schuss)
      kostet 1. Kaputt: geht nicht mehr, bis du sie an der Werkbank reparierst (Holz, Steine, Schnur) oder Flickzeug benutzt. Der Holzschild (hcmehr2)
      zählt seine Blocks schon selbst; an der Werkbank kannst du ihn jetzt billiger reparieren.
   3. Eigener Garten: vier Beete rechts neben dem Haus. Samen (Karotte, Apfelkern) aus Truhen, Funk-Kisten, der Schule und der Samentüte am Garten.
      Pflanzen, mit der Flasche gießen (Regen gießt mit), wachsen in 4 Stufen (sichtbar), ernten. Zombies zertrampeln nichts (kindgerecht, CFG.GARDEN.trample).
   4. Große Horde: jede 7. Nacht. Ansage am Morgen und am Abend. Viele Zombies laufen zum Haus und kratzen an den Brettern (hcmehr1).
      Fällt die Horde auf den Blutmond, gibt es eine einzige, besonders große Nacht. Wer sie übersteht, bekommt am Morgen eine Horde-Kiste und ein Abzeichen.
   5. Verlassene Orte: Tankstelle (oben Mitte an der Straße), Schule (unten vor dem Wald), Krankenhaus (links unten). Innen dunkel, mit Zombies,
      die in der Sonne nicht verbrennen. Gute Beute, die nach ein paar Tagen nachkommt.
   6. Flucht als Ende: das alte Boot am Fluss (oben rechts). Teile sammeln (Werkzeugkiste: Schule, Benzinkanister: Tankstelle, Batterie: Höhle UG1,
      Schiffsschraube: Funk-Kiste, Bootsschlüssel: der Unbekannte), Stück für Stück einbauen (sichtbar), dann losfahren: Film, Banner, Rekord, Abzeichen, neuer Lauf.
   Lauf-Daten: G.shared.hcwelt.run().hm3 (beim Tod weg). Dauerhaft: G.data('hcmehr3') (Abzeichen, Fluchten, beste Flucht).
   Haken in anderen Dateien (mit /* hcmehr3 *\/): hcwelt.js api.shade (Sonne), hcextra.js outside() (Regen unter Dach), hcmehr2.js addBench (Werkbank-Zeilen).
   Mehrspieler: Gäste (G.NET.guest) lassen keine Zombies erscheinen. Für einen gemeinsamen Lauf (mods/hcmp.js) gibt es netState()/netApply()/hordeNow().
   Alle Zahlen sind Vorschläge (CFG). Für Tests: G.shared.hcmehr3 */
MVZ.mod('hcmehr3',function(G){
  'use strict';
  const {HOOK,P,M}=G,SH=G.shared,HC=SH.hcwelt;
  const err=e=>console.error('Mod-Fehler',e);
  if(!HC){console.error('Mod-Fehler','hcmehr3.js braucht hcwelt.js');return;}
  const hyp=Math.hypot,clamp=(v,a,b)=>v<a?a:v>b?b:v,rnd=(a,b)=>a+Math.random()*(b-a),lerp=(a,b,t)=>a+(b-a)*t;

  /* ================= Werte (alles Vorschlag) ================= */
  const CFG={
    /* 1. Kälte und Wärme (pro Sekunde) */
    WARM:{max:100,
      night:.22,rain:.18,rainNight:.32,water:1.2,   // so schnell wird es kalt: draußen nachts, im Regen am Tag, im Regen nachts, im Wasser
      sun:.3,heat:.6,house:.35,houseFull:.7,shade:.12,fire:1.6,   // so schnell wird es warm: Sonne, Hitze, Haus, Haus ganz zugenagelt, unter Dach, am Feuer
      fireR:6.5,                                    // so nah am Lagerfeuer wärmt es
      cold:40,freeze:15,                            // unter 40: kalt (zittern, Ausdauer), unter 15: sehr kalt
      stam:.35,                                     // kalt: Ausdauer sinkt zusätzlich um 0,35 pro Sekunde
      hit:45,                                       // sehr kalt: alle 45 s werden Arme oder Füße eine Stufe schlechter
      jacke:.4,muetze:.25,                          // Jacke: 40 % weniger Kälte, Mütze: 25 % weniger /* bigmap */
      snow:.2,snowNight:.15},                       /* bigmap: im Schnee am Tag −0,2 pro Sekunde, nachts noch −0,15 dazu */
    CLOTH:{muetze:{schnur:2},jacke:{schnur:4,holz:2}},
    /* 2. Haltbarkeit (Treffer, beim Bogen Schüsse) */
    DUR:{messer:60,stick:50,bogen:40,speer:45,axt:35},
    DUR_WARN:.2,                                    // unter 20 %: Warnung
    FIX:{messer:{stein:2},stick:{holz:2},bogen:{holz:1,schnur:2},speer:{holz:2,stein:1},axt:{holz:1,stein:2},schild:{holz:2,schnur:1}},
    /* 3. Garten (Sekunden Spielzeit mit nassem Beet pro Stufe, 4 Stufen bis reif) */
    GARDEN:{plots:[[23.4,11.4],[26.4,11.4],[23.4,14.4],[26.4,14.4]],r:1.05,
      karotte:{stage:100,n:2,food:15},             // Karotte: reif nach 400 s, gibt 2 Karotten (+15 Essen)
      apfel:{stage:160,n:3},                        // Apfelbusch: reif nach 640 s, gibt 3 Äpfel und trägt wieder
      wet:300,                                      // Gießen: 300 s nass. Regen macht alle Beete nass
      bag:2,                                        // Samentüte am Garten: 2 Karottensamen (einmal pro Lauf)
      trample:0},                                   // Zombies zertrampeln Beete: 0 = nie (kindgerecht). Zum Beispiel .05 = 5 % pro Sekunde auf dem Beet
    /* 4. Große Horde */
    HORDE:{every:7,                                 // jede 7. Nacht
      n:24,nTouch:14,big:1.5,                       // so viele Zombies (Handy weniger), mit Blutmond 1,5-mal so viele
      group:3,gap:4,                                // alle 4 s eine Gruppe von 3
      r:[30,40],                                    // so weit vom Haus erscheinen sie
      cap:45,capTouch:25,                           // höchstens so viele Zombies gleichzeitig (alle zusammen)
      warn:45,                                      // so viele Sekunden vor der Nacht kommt die Warnung
      part:.5},                                     // Belohnung, wenn mindestens die Hälfte gekommen ist und du noch lebst
    HORDEBOX:{verband:2,pflaster:2,pfeile:15,holz:6,coins:60,flick:1},
    /* 5. Verlassene Orte */
    PLACES:{refill:3,                               // Beute kommt nach 3 Tagen wieder
      z:{tanke:3,schule:3,kh:4},zTouch:2,           // so viele Zombies drinnen (Handy 2)
      near:18,again:240,                            // so nah erscheinen sie, frühestens wieder nach 240 s
      dark:.42},                                    // so dunkel ist es drinnen
    LOOT:{tanke:{flick:1,holz:2,apfel:2,pfeile:8},schule:{schnur:3,samenK:3,apfel:2},kh:{verband:2,pflaster:3,kraut:2,gm:.3}},   // gm: 30 % ein Gegenmittel
    /* 6. Flucht */
    BOAT:{hole:{holz:4,schnur:1},film:8},
    BATTERY:[188.4,28.6],                           // Batterie in der Höhle (UG1, hinterer Raum) /* bigmap */
    PART_MIL:true                                   /* bigmap: Schiffsschraube liegt jetzt im Militärlager (nicht mehr in der Funk-Kiste) */
  };

  /* ================= Orte ================= */
  const PL=[
    {id:'tanke',name:'Tankstelle',x0:57.5,z0:15.5,x1:68.6,z1:22,door:['s',63.5],col:[.84,.82,.76],col2:[.74,.72,.66],roof:[.62,.14,.12],
      loot:[59.7,17.5],lootName:'Werkzeugregal',first:{benzin:1,jacke:1}},
    {id:'schule',name:'Schule',x0:69,z0:63,x1:82,z1:75,door:['n',75.5],col:[.86,.72,.38],col2:[.78,.64,.32],roof:[.36,.22,.2],
      loot:[80,72.8],lootName:'Fundkiste',first:{werkzeug:1,muetze:1}},
    {id:'kh',name:'Krankenhaus',x0:29,z0:51.5,x1:42,z1:61.5,door:['w',56.5],col:[.93,.93,.9],col2:[.85,.85,.83],roof:[.55,.6,.62],
      loot:[40.3,53.6],lootName:'Medizinschrank',first:{}}];
  /* bigmap: die drei Orte stehen auf der großen Karte woanders (Versatz aus hcwelt SITES) */
  const SITE=id=>(HC.SITES&&HC.SITES[id])||{dx:0,dz:0}; /* bigmap */
  for(const p of PL){const o=SITE(p.id);p.dx=o.dx;p.dz=o.dz;p.x0+=o.dx;p.x1+=o.dx;p.z0+=o.dz;p.z1+=o.dz; /* bigmap */
    p.door=[p.door[0],p.door[1]+(p.door[0]==='n'||p.door[0]==='s'?o.dx:o.dz)];p.loot=[p.loot[0]+o.dx,p.loot[1]+o.dz];} /* bigmap */
  const PLI={};for(const p of PL){PLI[p.id]=p;p.cx=(p.x0+p.x1)/2;p.cz=(p.z0+p.z1)/2;}
  const placeAt=(x,z)=>{for(const p of PL)if(x>p.x0&&x<p.x1&&z>p.z0&&z<p.z1)return p;return null;};
  HC.shade=(x,z)=>!!placeAt(x,z);
  /* Möbel (fest): [x0,z0,x1,z1,Höhe,Farbe] */
  const FURN={
    tanke:[[57.95,15.95,61.5,16.7,2,[.45,.47,.5]],[65.3,16.6,68.15,17.5,1.1,[.55,.35,.2]],[58.5,19.6,61.5,20.3,1.7,[.5,.52,.56]],[64.8,19.6,67.8,20.3,1.7,[.5,.52,.56]]],
    schule:[[71.3,66.1,72.7,66.9,.8],[74.3,66.1,75.7,66.9,.8],[77.3,66.1,78.7,66.9,.8],[71.3,69.1,72.7,69.9,.8],[74.3,69.1,75.7,69.9,.8],[77.3,69.1,78.7,69.9,.8],[73.5,72.6,77.5,73.5,.9,[.5,.32,.18]],[79.3,73.3,80.7,74.5,.8,[.55,.33,.14]]],
    kh:[[30.9,51.95,32.1,54.3,.6,[.95,.95,.97]],[33.9,51.95,35.1,54.3,.6,[.95,.95,.97]],[36.9,51.95,38.1,54.3,.6,[.95,.95,.97]],[39.3,51.95,41.55,52.6,2,[.92,.92,.95]],[30.9,58.7,32.1,61.05,.6,[.95,.95,.97]],[33.9,58.7,35.1,61.05,.6,[.95,.95,.97]]]};
  for(const id in FURN){const o=SITE(id);FURN[id]=FURN[id].map(f=>[f[0]+o.dx,f[1]+o.dz,f[2]+o.dx,f[3]+o.dz,f[4],f[5]]);}   /* bigmap */
  const PUMPS=[[60.5,24.2],[66.5,24.2]].map(q0=>[q0[0]+SITE('tanke').dx,q0[1]+SITE('tanke').dz]); /* bigmap */
  /* Boot am Fluss (oben rechts), Steg am Ufer */
  const OX=HC.OX||0,OZ=HC.OZ||0;   /* bigmap: Boot, Garten und Horde-Kiste gehören zum Haus-Stück (verschoben) */
  const BOAT={x0:OX+84.7,z0:OZ+9.7,x1:OX+89.6,z1:OZ+12.5,cx:OX+87.1,cz:OZ+11.1,ix:OX+83.3,iz:OZ+11.1}; /* bigmap */
  const GARDEN={x0:OX+21.9,z0:OZ+9.9,x1:OX+27.9,z1:OZ+15.9,bag:[OX+21.3,OZ+16.5]}; /* bigmap */
  const HBOX=[OX+8.6,OZ+16.4];                 // Horde-Kiste vor dem Haus /* bigmap */
  CFG.GARDEN.plots=CFG.GARDEN.plots.map(c=>[c[0]+OX,c[1]+OZ]); /* bigmap */

  /* ================= Namen ================= */
  const WPN=['messer','stick','bogen','speer','axt'];
  const WN=()=>{const o={};for(const k of WPN)o[k]=(HC.CFG.WP[k]&&HC.CFG.WP[k].name)||k;o.schild='Holzschild';return o;};
  const MATN={holz:'Holz',stein:'Steine',schnur:'Schnur'};
  const PARTS=[['werkzeug','Werkzeugkiste','in der Schule'],['benzin','Benzinkanister','in der Tankstelle'],['batterie','Batterie','in der Höhle (UG1, ganz hinten)'],
    ['schraube','Schiffsschraube',CFG.PART_MIL?'im Militärlager (Kommando-Haus)':'in einer Kiste vom Fallschirm (Funkgerät)'],['schluessel','Bootsschlüssel','beim Unbekannten ganz unten in der Höhle']]; /* bigmap */
  const PARTN={};for(const p of PARTS)PARTN[p[0]]=p[1];
  const STEPS=[['werkzeug','Werkzeugkiste hinlegen'],['loch','Loch im Boot flicken'],['schraube','Schiffsschraube anbauen'],['batterie','Batterie einbauen'],['benzin','Benzin einfüllen'],['schluessel','Schlüssel stecken']];
  const BADGES=[{id:'horde',t:'Überstehe eine große Horde',b:'Hausverteidiger',L:'V'},{id:'garten',t:'Ernte 3-mal im Garten',b:'Gärtner',L:'G'},
    {id:'orte',t:'Durchsuche Tankstelle, Schule und Krankenhaus',b:'Entdecker',L:'E'},{id:'handwerk',t:'Reparier eine Waffe',b:'Handwerker',L:'R'},
    {id:'flucht',t:'Entkomme mit dem Boot',b:'Entkommen',L:'F'}];

  /* ================= Daten ================= */
  let dc=null;
  function D(){const m=G.S.mods;if(dc&&m&&m.hcmehr3===dc)return dc;dc=G.data('hcmehr3',{badges:{},esc:[],best:0,hordes:0,harvest:0,orte:{}});
    for(const k of['badges','orte'])if(!dc[k]||typeof dc[k]!=='object')dc[k]={};if(!Array.isArray(dc.esc))dc.esc=[];return dc;}
  const HDEF={warm:100,coldT:0,coldS:0,cloth:null,dur:null,durW:null,samenK:0,samenA:0,karotte:0,flick:0,bag:0,plots:null,harvest:0,
    horde:null,hw:0,ha:0,hbox:null,loot:null,got:null,parts:null,boat:null,esc:0,gt:-1};
  function H3(){const r=HC.run();let h=r.hm3;if(!h||typeof h!=='object')h=r.hm3={};
    for(const k in HDEF)if(!(k in h))h[k]=HDEF[k];
    for(const k of['cloth','dur','durW','loot','got','parts','boat'])if(!h[k]||typeof h[k]!=='object')h[k]={};
    if(!Array.isArray(h.plots)||h.plots.length!==CFG.GARDEN.plots.length)h.plots=CFG.GARDEN.plots.map(()=>({k:'',st:0,g:0,wet:0}));
    return h;}
  const inW=()=>{try{return HC.inWorld();}catch(e){return false;}};
  const X=()=>{try{const E=SH.hcextra;return E?E.X():null;}catch(e){return null;}};
  const M2=()=>SH.hcmehr2||null,M1=()=>SH.hcmehr1||null;
  const K=()=>SH.koerper||null;
  const q=()=>HC.quick?HC.CFG.QUICK:1;
  const say=t=>{try{G.toast(t);}catch(e){}};
  const beep=(...a)=>{try{G.beep(...a);}catch(e){}};
  const ft=(x,y,z,t,c)=>{try{G.floatText(x,y,z,t,c||'gain');}catch(e){}};
  const guest=()=>{try{return HC.guestHere();}catch(e){return false;}};
  const CYC=()=>HC.CFG.DAY+HC.CFG.NIGHT;
  const today=()=>{const t=new Date();return t.getDate()+'.'+(t.getMonth()+1)+'.'+t.getFullYear();};
  const tage=n=>n+(n===1?' Tag':' Tage');
  const costTxt=c=>Object.keys(c).map(m=>c[m]+' '+MATN[m]).join(', ');
  const canPay=c=>{const x=X();if(!x)return false;for(const m in c)if(!(x[m]>=c[m]))return false;return true;};
  const pay=c=>{const x=X();for(const m in c)x[m]-=c[m];};
  const missTxt=c=>{const x=X()||{};for(const m in c)if(!(x[m]>=c[m]))return 'Dir fehlt '+MATN[m]+': du brauchst '+costTxt(c)+'.';return '';};
  function badge(id){const d=D();if(d.badges[id])return false;d.badges[id]=1;const b=BADGES.find(x=>x.id===id);
    HC.later(1.5,()=>{try{G.banner('Abzeichen: '+b.b+'!');}catch(e){}say('Abzeichen geschafft: '+b.t+'. Es gilt auch im Abenteuer.');beep(784,.12,'triangle',.05);setTimeout(()=>beep(1047,.22,'triangle',.05),140);});
    try{G.save();MVZ.checkAch();}catch(e){}return true;}
  if(G.achDef)for(const b of BADGES)G.achDef('hm3_'+b.id,'Abzeichen: '+b.b,'Hardcore-Welt: '+b.t,()=>!!D().badges[b.id],3);

  /* ================= Fenster ================= */
  G.css(`
#hm3Box{position:fixed;inset:0;z-index:9003;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:8px}
#hm3Box[hidden]{display:none}
#hm3Box .bx{width:min(620px,94vw);max-height:92vh;overflow:auto;background:#241c1c;color:#f1e6d6;border:4px solid #6b2a24;box-shadow:0 0 0 3px #0b0b0b,0 10px 30px rgba(0,0,0,.6);padding:14px 20px;font-size:16px;line-height:1.4;text-align:left}
#hm3Box.win .bx{background:#1c2430;border-color:#2a6fd0}
#hm3Box h3{margin:0 0 8px;font:700 16px/1.2 var(--f-display);color:#ff8a6a}#hm3Box.win h3{color:#ffd23a;font-size:20px}
#hm3Box p{margin:0 0 8px}
#hm3Box .msg{background:#3a2a12;border:2px solid #000;padding:4px 8px;margin-bottom:8px;color:#ffe27a;font-weight:600}
#hm3Box .ch{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:8px}
#hm3Box .ch span{background:rgba(255,255,255,.08);border:2px solid #111;padding:2px 8px;font-weight:600;font-size:14px}#hm3Box .ch span b{color:#ffd23a}
#hm3Box .gp{font:700 12px var(--f-display);color:#ffb08a;margin:8px 0 4px;letter-spacing:.05em}
#hm3Box .rw{display:flex;align-items:center;gap:10px;background:rgba(255,255,255,.06);border:2px solid #111;padding:4px 8px;margin-bottom:4px}
#hm3Box .rw b{flex:1}#hm3Box .rw small{display:block;font-weight:400;opacity:.8;font-size:13px}
#hm3Box .rw.ok{background:rgba(120,220,90,.13);border-color:#2a5a10}
#hm3Box .st{font-size:13px;font-weight:700;color:#9be36a;white-space:nowrap}#hm3Box .st.no{color:#c8b8a8;font-weight:600}
#hm3Box button{min-width:120px;min-height:40px;font:700 14px var(--f-display);background:#8a2a1c;color:#fff;border:3px solid #111;cursor:pointer}
#hm3Box .rw button{min-width:96px;min-height:36px;font-size:13px}
#hm3Box button.alt{background:#4a4a4a}#hm3Box button.go{background:#2a6fd0}#hm3Box button[disabled]{opacity:.4;cursor:default}
#hm3Box .bt{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:8px}
#hm3Box .big{font:700 22px var(--f-display);color:#ffd23a}
.hm3Md{flex:none;width:34px;height:34px;border-radius:50%;border:3px solid #111;display:inline-flex;align-items:center;justify-content:center;font:700 15px var(--f-display);background:#4a4444;color:#8a8080}
.hm3Md.on{background:radial-gradient(circle at 35% 30%,#d8f4ff,#4ab0e8 45%,#1a5a90);color:#06243a;box-shadow:0 0 6px #6ad0ff}
#hm3Box .pb{height:12px;background:#0a0f18;border:2px solid #000;border-radius:6px;overflow:hidden;margin:4px 0 8px}#hm3Box .pb i{display:block;height:100%;background:linear-gradient(#7ad0ff,#2a6fd0)}
body.touch #hm3Box .bx{padding:8px 12px;font-size:13px;line-height:1.3;max-height:96vh}body.touch #hm3Box h3{font-size:13px;margin-bottom:5px}
body.touch #hm3Box .rw{padding:2px 6px;gap:6px;margin-bottom:3px}body.touch #hm3Box .rw b{font-size:12px;line-height:1.15}body.touch #hm3Box .rw small{font-size:10px;line-height:1.15}
body.touch #hm3Box button{min-height:34px;min-width:90px;font-size:12px}body.touch #hm3Box .rw button{min-height:30px;min-width:66px;font-size:11px;padding:0 4px}
body.touch #hm3Box .grid{display:grid;grid-template-columns:1fr 1fr;gap:0 6px}body.touch #hm3Box .ch span{padding:1px 5px;font-size:11px}body.touch #hm3Box .gp{margin:4px 0 3px;font-size:10px}
body.touch .hm3Md{width:24px;height:24px;font-size:11px;border-width:2px}body.touch #hm3Box .st{font-size:10px}body.touch #hm3Box .hint{display:none}
`);
  let bx=null,bxOpen=false,bxFrom=false,acts=[],view=null,bxMsg='';
  function root(){if(bx)return bx;bx=document.createElement('div');bx.id='hm3Box';bx.hidden=true;bx.innerHTML='<div class="bx"></div>';document.body.appendChild(bx);
    const stop=e=>e.stopPropagation();for(const ev of['mousedown','mouseup','touchstart','touchend','touchmove','pointerdown','pointerup','contextmenu','wheel'])bx.addEventListener(ev,stop);
    bx.addEventListener('click',e=>{e.stopPropagation();const b=e.target.closest('button');if(!b||b.disabled)return;e.preventDefault();const a=acts[+b.dataset.x];if(!a)return;
      if(a.close)closeBox();if(a.fn){try{const m=a.fn();if(typeof m==='string')bxMsg=m;}catch(er){err(er);}}if(!a.close&&bxOpen)draw();});
    return bx;}
  const row=(name,small,btn,cls)=>'<div class="rw'+(cls?' '+cls:'')+'"><b>'+G.esc(name)+'<small>'+G.esc(small)+'</small></b>'+(btn||'')+'</div>';
  function draw(){acts=[];const A=(t,fn,o)=>{o=o||{};acts.push({fn,close:!!o.close});return '<button type="button" data-x="'+(acts.length-1)+'"'+(o.dis?' disabled':'')+(o.alt?' class="alt"':o.go?' class="go"':'')+'>'+G.esc(t)+'</button>';};
    let v;try{v=view(A);}catch(e){err(e);v={title:'Fehler',html:'',foot:A('Fertig',null,{close:true})};}
    const e=root();e.className=v.cls||'';
    e.querySelector('.bx').innerHTML='<h3>'+G.esc(v.title)+'</h3>'+(bxMsg?'<div class="msg">'+G.esc(bxMsg)+'</div>':'')+v.html+'<div class="bt">'+v.foot+'</div>';}
  function open(fn,msg){
    try{const E=SH.hcextra;if(E&&E.boxOpen)E.closeBox();const m2=M2();if(m2&&m2.boxOpen)m2.closeBox();}catch(e){}
    if(HC.boxOpen)return false;view=fn;bxMsg=msg||'';root();draw();
    if(!bxOpen){bxFrom=G.state==='play';if(bxFrom)G.setState('modal');}bx.hidden=false;bxOpen=true;return true;}
  function closeBox(){if(!bx||!bxOpen)return;bx.hidden=true;bxOpen=false;if(bxFrom&&G.state==='modal')G.setState('play');bxFrom=false;rowSig='';}
  window.addEventListener('keydown',e=>{if(!bxOpen)return;if(e.code==='Escape'||e.code==='Enter'||e.code==='KeyB'){closeBox();e.preventDefault();e.stopImmediatePropagation();}},true);

  /* ================= 1. Kälte und Wärme ================= */
  let shiver=0,coldSig=-1;
  function clothMul(){const c=H3().cloth;return(1-(c.jacke?CFG.WARM.jacke:0))*(1-(c.muetze?CFG.WARM.muetze:0));}
  function nearFire(){try{const f=SH.hcextra&&SH.hcextra.fires;if(f)for(const o of f)if(hyp(o.x-P.x,o.z-P.z)<CFG.WARM.fireR)return true;}catch(e){}return false;}
  function warmRate(){
    const W=CFG.WARM,x=X(),wx=x&&x.wx?x.wx.k:'klar',day=HC.isDay;let d=0,why='';
    const S=HC.SHOP,inShop=P.x>S.x0&&P.x<S.x1&&P.z>S.z0&&P.z<S.z1;
    if(nearFire()){d=W.fire;why='feuer';}
    else if(HC.inHouse(P.x,P.z)){let full=false;try{const m=M1();full=!!(m&&m.full());}catch(e){}d=full?W.houseFull:W.house;why='haus';}
    else if(HC.inCave(P.x,P.z)){d=0;why='hoehle';}
    else if(placeAt(P.x,P.z)&&placeAt(P.x,P.z).warm){d=W.house;why='huette';}   /* bigmap: warme Hütte */
    else if(placeAt(P.x,P.z)||inShop){d=day?W.shade:0;why='dach';}
    else if(HC.inSnow&&HC.inSnow(P.x,P.z)){d=-(W.snow+(day?0:W.snowNight+(wx==='regen'?W.rainNight:W.night)));why='schnee';}   /* bigmap: Schnee ist kalt */
    else if(wx==='hitze'&&day){d=W.heat;why='hitze';}
    else if(!day){d=-(wx==='regen'?W.rainNight:W.night);why=wx==='regen'?'regennacht':'nacht';}
    else if(wx==='regen'){d=-W.rain;why='regen';}
    else{d=W.sun;why='sonne';}
    if(P.inWater){d-=W.water;why='wasser';}
    if(d<0)d*=clothMul();
    return{d,why};}
  function warmTick(dt){
    const h=H3(),W=CFG.WARM,r=HC.run(),Q=q(),{d}=warmRate(),was=h.warm;
    h.warm=clamp(h.warm+d*dt*Q,0,W.max);
    if(was>=W.cold&&h.warm<W.cold&&h.coldS<1){h.coldS=1;say('Dir wird kalt! Du zitterst und wirst schneller müde. Wärm dich am Feuer oder im Haus.');beep(300,.2,'sine',.03,-80);}
    else if(was>=W.freeze&&h.warm<W.freeze&&h.coldS<2){h.coldS=2;say('Du frierst sehr! Gleich werden deine Hände und Füße steif. Schnell ans Feuer!');beep(220,.3,'sine',.04,-80);}
    if(h.warm>=W.cold+10)h.coldS=0;else if(h.warm>=W.freeze+5&&h.coldS>1)h.coldS=1;
    if(h.warm<W.cold){r.stam=Math.max(0,r.stam-W.stam*dt*Q);}
    if(h.warm<W.freeze){h.coldT+=dt*Q;if(h.coldT>=W.hit){h.coldT=0;const part=(h.coldN=(h.coldN|0)+1)%2?1:4;
      HC.bodyHit(null,{part,say:part===1?'Deine Hände sind ganz kalt! Die Arme werden schlechter.':'Deine Füße frieren! Die Füße werden schlechter.',noPush:true});}}
    else h.coldT=0;
    shiver=h.warm<W.cold?clamp((W.cold-h.warm)/W.cold,0,1):0;
  }
  G.css(`#hm3Cold{position:fixed;inset:0;pointer-events:none;opacity:0;transition:opacity 1s}
#hm3Cold i{position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(200,230,255,0) 38%,rgba(170,215,255,.5) 66%,rgba(235,248,255,.95));animation:hm3Fr 3s ease-in-out infinite alternate}
@keyframes hm3Fr{from{opacity:.7}to{opacity:1}}`);
  const coldEl=document.createElement('div');coldEl.id='hm3Cold';coldEl.innerHTML='<i></i>';
  try{const hud=document.getElementById('hud');document.body.insertBefore(coldEl,hud||null);}catch(e){document.body.appendChild(coldEl);}
  function coldDraw(){const s=inW()?Math.round(shiver*20)/20:0;if(s!==coldSig){coldSig=s;coldEl.style.opacity=Math.min(1,s*1.2).toFixed(2);}}
  /* Zittern: kleiner Kamera-Ruck (mods/feel.js setzt G.CAMK jedes Bild neu; ohne feel.js nehmen wir unseren Anteil selbst wieder weg) */
  const CK=G.CAMK;let shv={y:0,p:0,set:null};
  HOOK.render.push(()=>{try{if(!CK)return;
    if(shv.set&&CK.yaw===shv.set[0]&&CK.pitch===shv.set[1]){CK.yaw-=shv.y;CK.pitch-=shv.p;}
    shv.y=shv.p=0;shv.set=null;
    if(!inW()||G.state!=='play'||shiver<=0)return;const t=G.time,a=.004+.01*shiver;
    shv.y=a*Math.sin(t*41.3)*Math.sin(t*3.1);shv.p=a*.8*Math.sin(t*37.9+1);CK.yaw+=shv.y;CK.pitch+=shv.p;shv.set=[CK.yaw,CK.pitch];}catch(e){}});
  function makeCloth(k){
    if(!inW())return 'Das geht nur in der Hardcore-Welt.';const h=H3(),c=CFG.CLOTH[k];
    if(h.cloth[k])return 'Das hast du schon an.';const m=missTxt(c);if(m)return m;
    pay(c);h.cloth[k]=1;rowSig='';beep(420,.08,'square',.03);setTimeout(()=>beep(620,.14,'triangle',.04),120);G.save();
    return (k==='jacke'?'Dicke Jacke':'Strickmütze')+' fertig! Du ziehst sie gleich an. Jetzt wird dir nicht mehr so schnell kalt.';}

  /* ================= 2. Haltbarkeit ================= */
  let hits=0,lastArrows=null,lastRunA=null;
  const durMax=id=>CFG.DUR[id]||0;
  function dur(id){const h=H3();if(!(id in CFG.DUR))return 0;if(typeof h.dur[id]!=='number')h.dur[id]=durMax(id);return h.dur[id];}
  const broken=id=>id in CFG.DUR&&dur(id)<=0;
  const owns=id=>{const r=HC.run();return !!(r.wp&&r.wp[id]);};
  function wear(id,n){const h=H3();if(!(id in CFG.DUR))return;const was=dur(id),mx=durMax(id),now=Math.max(0,was-(n||1));h.dur[id]=now;const nm=WN()[id];
    if(now<=0&&was>0){say(nm+' ist kaputt! Reparier '+(id==='bogen'||id==='speer'||id==='stick'?'ihn':'es')+' an der Werkbank (rechts neben dem Haus).');beep(150,.3,'square',.05,-60);setTimeout(()=>beep(90,.3,'square',.04,-30),140);
      G.puff(P.x+Math.sin(P.yaw)*.8,P.y+1.2,P.z-Math.cos(P.yaw)*.8,[.6,.6,.62],10);}
    else if(was>mx*CFG.DUR_WARN&&now<=mx*CFG.DUR_WARN&&!h.durW[id]){h.durW[id]=1;say(nm+' geht bald kaputt (noch '+now+' Treffer). Reparier '+(id==='bogen'||id==='speer'||id==='stick'?'ihn':'es')+' an der Werkbank.');beep(330,.12,'triangle',.04,-80);}
    slotSig='';}
  function brokenSay(id){if(G.time>(brokenSay.t||0)){brokenSay.t=G.time+2.5;say(WN()[id]+' ist kaputt. Reparier '+(id==='bogen'||id==='speer'||id==='stick'?'ihn':'es')+' an der Werkbank oder mit Flickzeug.');try{G.SND.no();}catch(e){}}}
  HOOK.hurt.push(z=>{if(inW()&&HC.isHc(z)&&z._hcW&&z._hcW!=='sonne')hits++;});
  function wrapTools(){for(const id of WPN){const t=G.TOOLS&&G.TOOLS['hcw_'+id];if(!t||t._hm3)continue;const ou=t.use;t._hm3=true;
    t.use=function(){
      if(!inW())return ou.apply(this,arguments);
      if(broken(id)){brokenSay(id);P.atkCd=Math.max(P.atkCd||0,.35);return;}
      const h0=hits,res=ou.apply(this,arguments);
      if(id!=='bogen'&&hits>h0)try{wear(id,1);}catch(e){err(e);}
      return res;};}}
  wrapTools();
  function fixCost(id){return CFG.FIX[id];}
  function fixWhy(id){
    if(!inW())return 'Das geht nur in der Hardcore-Welt.';
    if(id==='schild'){const m=M2();if(!m)return '?';const h2=m.H(),mx=m.CFG.SHIELD.uses;if(!m.data().built.schild)return 'Du hast noch keinen Holzschild gebaut.';if(h2.schild>=mx)return 'Der Schild ist ganz heil.';}
    else{if(!owns(id))return 'Das hast du nicht.';if(dur(id)>=durMax(id))return 'Das ist ganz heil.';}
    return missTxt(fixCost(id));}
  function fix(id,free){
    const w=free?'':fixWhy(id);if(w){try{G.SND.no();}catch(e){}return w;}
    const h=H3();if(!free)pay(fixCost(id));
    if(id==='schild'){const m=M2();m.H().schild=m.CFG.SHIELD.uses;}else{h.dur[id]=durMax(id);h.durW[id]=0;}
    badge('handwerk');beep(420,.08,'square',.03);setTimeout(()=>beep(520,.08,'square',.03),100);setTimeout(()=>beep(740,.14,'triangle',.04),200);
    slotSig='';rowSig='';G.save();return WN()[id]+' ist wieder wie neu!';}
  function useFlick(){const h=H3();if(!(h.flick>0))return 'Du hast kein Flickzeug.';
    let best=null,bf=1;for(const id of WPN)if(owns(id)){const f=dur(id)/durMax(id);if(f<bf){bf=f;best=id;}}
    if(!best)return 'Alle deine Waffen sind heil. Heb das Flickzeug auf.';h.flick--;return fix(best,true);}
  /* Balken in der Leiste */
  G.css(`.slot .hm3d{position:absolute;left:5px;right:5px;bottom:3px;height:5px;background:#111;border:1px solid #000;pointer-events:none}
.slot .hm3d b{display:block;height:100%;background:#6ee05a}.slot .hm3d.lo b{background:#ffb02a}.slot .hm3d.x b{background:#e22}
.slot.hm3x:after{content:'';position:absolute;inset:7px;pointer-events:none;background:linear-gradient(45deg,transparent 43%,#e22 43%,#e22 57%,transparent 57%),linear-gradient(-45deg,transparent 43%,#e22 43%,#e22 57%,transparent 57%)}
body.touch .slot .hm3d{height:4px;bottom:2px;left:4px;right:4px}`);
  let slotSig='',slotFirst=null;
  function slots(){
    const hb=document.getElementById('hotbar');if(!hb)return;const on=inW(),hot=G.S.hot||[];
    const sig=on?hot.join(',')+'|'+WPN.map(id=>owns(id)?dur(id):'-').join(',')+'|'+hb.children.length:'off';
    if(sig===slotSig&&hb.firstChild===slotFirst)return;slotSig=sig;slotFirst=hb.firstChild;
    [...hb.children].forEach((el,i)=>{const it=hot[i],id=typeof it==='string'&&it.indexOf('hcw_')===0?it.slice(4):null;let b=el.querySelector('.hm3d');
      if(!on||!id||!(id in CFG.DUR)){if(b)b.remove();el.classList.remove('hm3x');return;}
      if(!b){b=document.createElement('i');b.className='hm3d';b.innerHTML='<b></b>';el.appendChild(b);}
      const f=dur(id)/durMax(id);b.firstChild.style.width=Math.round(f*100)+'%';b.className='hm3d'+(f<=0?' x':f<=CFG.DUR_WARN?' lo':'');el.classList.toggle('hm3x',f<=0);});
  }
  function durTick(){
    const r=HC.run();if(lastRunA!==r){lastRunA=r;lastArrows=r.arrows;}
    const s=G.sel,cw=typeof s==='string'&&s.indexOf('hcw_')===0?s.slice(4):null;
    if(cw==='bogen'&&lastArrows!=null&&r.arrows<lastArrows)wear('bogen',lastArrows-r.arrows);
    lastArrows=r.arrows;
    try{const m=M2();if(m){const h2=m.H();if(h2.schild===2&&!H3().durW.schild){H3().durW.schild=1;say('Dein Holzschild hält nur noch 2 Treffer. Reparier ihn an der Werkbank.');}else if(h2.schild>2)H3().durW.schild=0;}}catch(e){}}

  /* ================= 3. Garten ================= */
  const PLANT={karotte:{name:'Karotte',seed:'samenK',seedN:'Karottensamen'},apfel:{name:'Apfelbusch',seed:'samenA',seedN:'Apfelkerne'}};
  const STAGE_N=['gesät','kleiner Keim','wächst','fast reif','reif'];
  function plotWhy(i,k){const h=H3(),p=h.plots[i];if(!p)return '?';
    if(p.k)return 'Hier wächst schon etwas.';if(!(h[PLANT[k].seed]>0))return 'Du hast keine '+PLANT[k].seedN+'.';return '';}
  function plant(i,k){if(!inW())return 'Das geht nur in der Hardcore-Welt.';const w=plotWhy(i,k);if(w){try{G.SND.no();}catch(e){}return w;}
    const h=H3(),p=h.plots[i];h[PLANT[k].seed]--;p.k=k;p.st=0;p.g=0;const x=X();
    const rain=x&&x.wx&&x.wx.k==='regen';if(rain)p.wet=CFG.GARDEN.wet;
    const c=CFG.GARDEN.plots[i];G.puff(c[0],.3,c[1],[.45,.3,.18],8);beep(300,.1,'triangle',.03,60);rowSig='';G.save();
    return PLANT[k].name+' gepflanzt!'+(rain?' Der Regen gießt sie gleich.':' Jetzt gießen: Flasche mit Wasser füllen (am Teich), dann hier gießen.');}
  function water(i){if(!inW())return '';const h=H3(),p=h.plots[i],x=X();if(!p||!p.k)return 'Hier ist noch nichts gepflanzt.';
    if(!x||!(x.fl>0))return 'Deine Flasche ist leer. Füll sie am Teich oder am Fluss (Rucksack).';
    x.fl=0;p.wet=CFG.GARDEN.wet;const c=CFG.GARDEN.plots[i];for(let k=0;k<8;k++)G.parts.push({x:c[0]+rnd(-.6,.6),y:1,z:c[1]+rnd(-.6,.6),vx:0,vy:-1,vz:0,life:.5,c:[.6,.8,1],s:.06});
    beep(500,.15,'sine',.03,-200);rowSig='';return 'Gegossen! Jetzt wächst es.';}
  function harvest(i){if(!inW())return '';const h=H3(),p=h.plots[i],r=HC.run();if(!p||!p.k)return 'Hier ist nichts.';if(p.st<4)return 'Das ist noch nicht reif ('+STAGE_N[p.st]+').';
    let t;const c=CFG.GARDEN.plots[i];
    if(p.k==='karotte'){const n=CFG.GARDEN.karotte.n;h.karotte+=n;p.k='';p.st=0;p.g=0;p.wet=0;t=n+' Karotten geerntet! Essen: Rucksack.';ft(c[0],1.2,c[1],'+'+n+' Karotten');}
    else{const n=CFG.GARDEN.apfel.n;r.items.apfel+=n;p.st=3;p.g=0;t=n+' Äpfel gepflückt! Der Busch trägt bald wieder.';ft(c[0],1.6,c[1],'+'+n+' Äpfel');}
    h.harvest++;const d=D();d.harvest=(d.harvest|0)+1;if(d.harvest>=3)badge('garten');
    try{G.SND.coin();}catch(e){}rowSig='';G.save();return t;}
  function eatCarrot(){if(!inW())return '';const h=H3(),r=HC.run(),MX=HC.CFG.MAX,k=K();if(!(h.karotte>0))return 'Du hast keine Karotte.';
    if(k&&k.canEat&&!k.canEat())return 'Dir ist zu übel. Du kannst gerade nichts essen.';if(r.food>=MX.food-.5)return 'Du bist satt.';
    h.karotte--;r.food=Math.min(MX.food,r.food+CFG.GARDEN.karotte.food);try{if(k&&k.eat)k.eat();G.SND.eat();}catch(e){}ft(P.x,P.y+1.9,P.z,'Karotte: +'+CFG.GARDEN.karotte.food+' Essen');rowSig='';
    return 'Knackig! Eine frische Karotte aus deinem Garten.';}
  function takeBag(){const h=H3();if(h.bag)return 'Die Samentüte ist leer.';h.bag=1;h.samenK+=CFG.GARDEN.bag;beep(620,.1,'triangle',.04);rowSig='';
    return 'In der Tüte sind '+CFG.GARDEN.bag+' Karottensamen. Pflanz sie hier ins Beet!';}
  function plotBox(i){open(A=>{const h=H3(),p=h.plots[i],x=X(),fl=x?x.fl:0;
    let html='<div class="ch"><span>Karottensamen <b>'+h.samenK+'</b></span><span>Apfelkerne <b>'+h.samenA+'</b></span><span>Flasche: <b>'+(fl?'voll':'leer')+'</b></span></div>';
    if(!p.k){html+='<p>Das Beet ist leer.</p>'+row('Karotte pflanzen','Wächst schnell. Gibt '+CFG.GARDEN.karotte.n+' Karotten (+'+CFG.GARDEN.karotte.food+' Essen).',A('Pflanzen',()=>plant(i,'karotte'),{dis:!!plotWhy(i,'karotte')}))+
      row('Apfelkern pflanzen','Wächst langsam zu einem Busch. Gibt immer wieder '+CFG.GARDEN.apfel.n+' Äpfel.',A('Pflanzen',()=>plant(i,'apfel'),{dis:!!plotWhy(i,'apfel')}));}
    else{const wet=p.wet>0;html+='<p><b>'+PLANT[p.k].name+'</b>: '+STAGE_N[p.st]+(p.st<4?' (Stufe '+(p.st+1)+' von 5)':'')+'. Das Beet ist '+(wet?'nass.':'<b>trocken</b>. Ohne Wasser wächst nichts!')+'</p>';
      if(p.st<4)html+=row('Gießen','Mit der Flasche (auch schmutziges Wasser geht). Regen gießt von selbst.',A('Gießen',()=>water(i),{dis:!fl||wet&&p.wet>CFG.GARDEN.wet*.6}));
      else html+=row('Ernten',p.k==='karotte'?CFG.GARDEN.karotte.n+' Karotten':CFG.GARDEN.apfel.n+' Äpfel',A('Ernten',()=>harvest(i)));}
    html+='<p class="hint"><small>Samen findest du in Truhen, Funk-Kisten und in der Schule.</small></p>';
    return{title:'Beet '+(i+1),html,foot:A('Fertig',null,{close:true})};});}
  let gLast=null,gRun=null,tramT=0;
  function gardenTick(dt){
    const r=HC.run(),h=H3(),now=r.day*CYC()+r.t;
    if(gRun!==r||gLast==null||now<gLast){gRun=r;gLast=now;return;}
    const dG=Math.min(600,now-gLast);gLast=now;if(dG<=0)return;
    const x=X(),rain=x&&x.wx&&x.wx.k==='regen';
    h.plots.forEach(p=>{if(!p.k)return;if(rain)p.wet=CFG.GARDEN.wet;if(p.st>=4||!(p.wet>0))return;
      const st=CFG.GARDEN[p.k].stage,use=Math.min(dG,p.wet);p.wet-=dG;p.g+=use;
      while(p.g>=st&&p.st<4){p.g-=st;p.st++;if(p.st===4&&hyp(P.x-GARDEN.x0,P.z-GARDEN.z0)<40)say((p.k==='karotte'?'Eine Karotte':'Der Apfelbusch')+' im Garten ist reif!');}
      if(p.wet<0)p.wet=0;});
    /* Zertrampeln (Vorschlag aus): nur nachts, nur wenn CFG.GARDEN.trample > 0 */
    if(CFG.GARDEN.trample>0&&!HC.isDay){tramT-=dt;if(tramT<=0){tramT=1;for(const z of G.zombies){if(!HC.alive(z)||!HC.isHc(z))continue;
      CFG.GARDEN.plots.forEach((c,i)=>{const p=h.plots[i];if(p.k&&p.st>0&&hyp(z.x-c[0],z.z-c[1])<CFG.GARDEN.r&&Math.random()<CFG.GARDEN.trample){p.st--;p.g=0;}});}}}
  }

  /* ================= 4. Große Horde ================= */
  const bloodEvery=()=>{try{return M1().CFG.BLOOD.every;}catch(e){return 0;}};
  const isHordeDay=d=>d>0&&d%CFG.HORDE.every===0;
  const isBig=d=>{const b=bloodEvery();return !!b&&d%b===0;};
  const hordeNight=()=>inW()&&!HC.isDay&&isHordeDay(HC.run().day);
  const daysToHorde=()=>{const d=HC.run().day,e=CFG.HORDE.every;return (e-d%e)%e;};   // 0: heute (Tag oder Nacht)
  let hordeT=0;
  function hordeN(d){return Math.round((G.touch?CFG.HORDE.nTouch:CFG.HORDE.n)*(isBig(d)?CFG.HORDE.big:1));}
  function startHorde(day){const h=H3();h.horde={day,N:hordeN(day),n:0,k:0,big:isBig(day)?1:0,end:0};hordeT=2;
    const big=h.horde.big;
    HC.later(big?3.5:.8,()=>{try{G.banner(big?'Rote Horde-Nacht!':'Die große Horde kommt!');}catch(e){}
      say(big?'Blutmond und große Horde in derselben Nacht! Das wird die größte Nacht. Bleib im Haus und halte die Bretter fest!':'Die große Horde ist da! Viele Zombies laufen zu deinem Haus. Nagel Tür und Fenster zu!');});
    beep(82,1.2,'sawtooth',.07,-20);setTimeout(()=>beep(62,1.4,'sawtooth',.06,-10),600);rowSig='';}
  function hordeSpot(){const Hs=HC.HOUSE,cx=(Hs.x0+Hs.x1)/2,cz=(Hs.z0+Hs.z1)/2,a0=Math.random()*6.283;
    for(let t=0;t<24;t++){const a=a0+rnd(-.5,.5),d=rnd(CFG.HORDE.r[0],CFG.HORDE.r[1]),x=cx+Math.cos(a)*d,z=cz+Math.sin(a)*d;
      const tl=G.tileAt(x,z);if((tl!=='G'&&tl!=='F')||x<3||z<3||x>G.WX-3||z>G.WZ-3||HC.inCave(x,z)||HC.inHouse(x,z)||placeAt(x,z))continue;   /* bigmap */
      const p={x,y:0,z};G.collide(p,.45,true);if(hyp(p.x-x,p.z-z)<.05)return[x,z,a];}return null;}
  function aliveHc(){let n=0;for(const z of G.zombies)if(HC.alive(z)&&HC.isHc(z))n++;return n;}
  function hordeSpawn(dt){
    const h=H3(),hd=h.horde;if(!hd||hd.end||hd.n>=hd.N||guest()||HC.inCave(P.x,P.z))return;
    hordeT-=dt;if(hordeT>0)return;hordeT=CFG.HORDE.gap;
    const cap=G.touch?CFG.HORDE.capTouch:CFG.HORDE.cap;let free=cap-aliveHc();if(free<=0)return;
    const s=hordeSpot();if(!s)return;const n=Math.min(CFG.HORDE.group,hd.N-hd.n,free);
    for(let i=0;i<n;i++){const x=s[0]+rnd(-1.5,1.5),z=s[1]+rnd(-1.5,1.5);const zo=HC.spawnHC(HC.pickKind(),x,z,{aggro:true,hcHorde:true,aggroLock:true});
      if(zo){zo._al=true;zo.aggro=true;hd.n++;}}}
  function hordeTick(dt){
    const r=HC.run(),h=H3(),day=r.day;
    if(isHordeDay(day)){
      if(HC.isDay&&h.ha!==day&&r.t>3){h.ha=day;say((isBig(day)?'Heute Nacht kommen der rote Mond und die große Horde zusammen!':'Heute Nacht kommt die große Horde!')+' Sammel Holz und nagel dein Haus zu.');beep(196,.4,'triangle',.05,-40);}
      if(HC.isDay&&h.hw!==day&&HC.CFG.DAY-r.t<CFG.HORDE.warn){h.hw=day;say('Gleich wird es dunkel. Die Horde ist schon zu hören! Ab ins Haus!');beep(150,.6,'sawtooth',.04,-20);}
      if(!HC.isDay){if(!h.horde||h.horde.day!==day)startHorde(day);hordeSpawn(dt);}}
    if(h.horde&&!h.horde.end&&(day>h.horde.day&&HC.isDay||day>h.horde.day+1))endHorde();
  }
  function endHorde(){const h=H3(),hd=h.horde;hd.end=1;rowSig='';
    if(hd.n>=hd.N*CFG.HORDE.part){h.hbox={x:HBOX[0],z:HBOX[1],st:0,day:hd.day};const d=D();d.hordes=(d.hordes|0)+1;badge('horde');
      try{G.banner('Horde überstanden!');}catch(e){}say('Du hast die große Horde überstanden! Vor dem Haus steht eine Horde-Kiste für dich.');beep(523,.14,'triangle',.05);setTimeout(()=>beep(659,.14,'triangle',.05),140);setTimeout(()=>beep(784,.3,'triangle',.05),280);}
    else say('Die Nacht ist vorbei. Die Horde hat dich diesmal nicht gefunden.');
    G.save();}
  /* Horde-Zombies laufen von weit weg selbst zum Haus (der Kern jagt erst ab 32 Blöcken, mods/hcextra.js lässt Zombies sonst herumlaufen).
     Näher dran übernehmen der Kern (Jagd) und mods/hcmehr1.js (Tür und Fenster). */
  HOOK.zombie.push((z,dt)=>{
    if(!z.hcHorde||z.net||!inW()||!HC.alive(z))return;
    const Hs=HC.HOUSE,hx=(Hs.x0+Hs.x1)/2,hz=(Hs.z0+Hs.z1)/2,home=HC.inHouse(P.x,P.z)||hyp(P.x-hx,P.z-hz)<22;
    const tx=home?hx:P.x,tz=home?Hs.z1+2.5:P.z,dp=hyp(P.x-z.x,P.z-z.z);
    if(dp<28||z._hxStun>0){z._h3x=undefined;z._al=true;return;}
    if(z._h3x!==undefined&&hyp(z.x-z._h3x,z.z-z._h3z)<1.2){z.x=z._h3x+(z.kx||0)*dt;z.z=z._h3z+(z.kz||0)*dt;}
    let mx=tx-z.x,mz=tz-z.z;const md=hyp(mx,mz);
    if(md>.5){mx/=md;mz/=md;const v=z.speed*G.MOD.zSpeed*.95;z.x+=mx*v*dt;z.z+=mz*v*dt;z.walk=(z.walk||0)+dt*v*2.6;
      let d=Math.atan2(mx,mz)-z.yaw;while(d>Math.PI)d-=6.283;while(d<-Math.PI)d+=6.283;z.yaw+=clamp(d,-7*dt,7*dt);G.collide(z,.4,true);}
    z._al=true;z.aggro=true;z._h3x=z.x;z._h3z=z.z;});
  HOOK.kill.push(z=>{if(!inW()||!z||!z.hcHorde)return;const h=H3();if(h.horde&&!h.horde.end)h.horde.k++;});

  /* ================= Sachen geben ================= */
  function give(inh,chance){const r=HC.run(),h=H3(),x=X(),got=[];
    for(const k in inh){const n=inh[k];
      if(k==='coins'){r.coins+=n;got.push(n+' Münzen');}
      else if(k==='pflaster'||k==='verband'||k==='apfel'){r.items[k]+=n;got.push(n+' '+(k==='pflaster'?'Pflaster':k==='verband'?(n>1?'Verbände':'Verband'):(n>1?'Äpfel':'Apfel')));}
      else if(k==='pfeile'){const cap=HC.CFG.QUIVER[r.quiver]||0;if(cap){r.arrows=Math.min(cap,r.arrows+n);got.push(n+' Pfeile');}}
      else if((k==='holz'||k==='stein'||k==='schnur'||k==='kraut')&&x){x[k]+=n;got.push(n+' '+(k==='kraut'?'Kräuter':MATN[k]));}
      else if(k==='samenK'||k==='samenA'){h[k]+=n;got.push(n+' '+(k==='samenK'?'Karottensamen':(n>1?'Apfelkerne':'Apfelkern')));}
      else if(k==='flick'){h.flick+=n;got.push(n+' Flickzeug');}
      else if(k==='karotte'){h.karotte+=n;got.push(n+(n>1?' Karotten':' Karotte'));}   /* bigmap: Karotten vom Bauernhof */
      else if(k==='gm'){const m=M2();if(m&&Math.random()<n){m.H().gm++;got.push('1 Gegenmittel');}}
      else if(k==='jacke'||k==='muetze'){if(!h.cloth[k]){h.cloth[k]=1;got.push(k==='jacke'?'eine dicke Jacke':'eine Strickmütze');}}
      else if(PARTN[k]){if(!h.parts[k]){h.parts[k]=1;got.push(PARTN[k]+' (für das Boot!)');}}}
    rowSig='';return got;}

  /* ================= 5. Verlassene Orte ================= */
  const nestAt={};
  function lootLeft(id){const h=H3(),d=h.loot[id];if(!d)return 0;return Math.max(0,d+CFG.PLACES.refill-HC.run().day);}
  function loot(id){
    if(!inW())return '';const p=PLI[id],h=H3();if(!p)return '';
    let ex=false;try{if(HC.extraAt)ex=!!HC.extraAt('place',id,p);}catch(e){err(e);}   /* hc22: Zauberstab oder Bogen an dieser Stelle (mods/hcmagie.js) */
    const left=lootLeft(id);if(left>0){if(ex)return p.lootName;const t='Der '+p.lootName+' ist leer. In '+tage(left)+' ist wieder etwas da.';say(t);return t;}
    h.loot[id]=HC.run().day;
    const inh=Object.assign({},CFG.LOOT[id]||{});if(!h.got[id]){h.got[id]=1;Object.assign(inh,p.first);} /* bigmap */
    const got=give(inh);
    const d=D();d.orte[id]=1;if(PL.filter(q0=>!q0.extra).every(q0=>d.orte[q0.id]))badge('orte');   /* bigmap: Abzeichen nur für die drei alten Orte */
    try{if(G.SND.chest)G.SND.chest(1);else G.SND.quest();}catch(e){}G.puff(p.loot[0],1,p.loot[1],[1,.85,.3],12);
    const t=p.lootName+': '+(got.length?got.join(', '):'nur Staub')+'.';say(t);G.save();return t;}
  function placesTick(){
    if(guest()||HC.inCave(P.x,P.z))return;
    for(const p of PL){const d=hyp(P.x-p.cx,P.z-p.cz);if(d>CFG.PLACES.near)continue;if(G.time<(nestAt[p.id]||0))continue;
      nestAt[p.id]=G.time+CFG.PLACES.again;
      const want=p.zn!==undefined?(G.touch?Math.min(p.zn,p.znTouch!==undefined?p.znTouch:CFG.PLACES.zTouch):p.zn):(G.touch?CFG.PLACES.zTouch:CFG.PLACES.z[p.id]);   /* bigmap: neue Orte bringen eigene Zahlen mit */let have=0;for(const z of G.zombies)if(HC.alive(z)&&z.hcPlace===p.id)have++;
      const cap=G.touch?CFG.HORDE.capTouch:CFG.HORDE.cap;let n=Math.min(want-have,cap-aliveHc());
      for(let t=0;t<30&&n>0;t++){const x=rnd(p.x0+1,p.x1-1),z=rnd(p.z0+1,p.z1-1);if(hyp(x-P.x,z-P.z)<4)continue;const o={x,y:0,z};G.collide(o,.45,true);if(hyp(o.x-x,o.z-z)>.05)continue;
        const zo=HC.spawnHC(p.zk?p.zk():HC.pickKind(),x,z,{aggro:false,hcPlace:p.id});if(zo){zo.home={x:p.cx,z:p.cz,count:1,free:true};n--;}}}} /* bigmap */
  function darkInside(){const p=placeAt(P.x,P.z);if(!p||HC.bright)return;const MOD=G.MOD,k=CFG.PLACES.dark;for(let j=0;j<3;j++)MOD.light[j]*=k;MOD.fog[0]*=.5;MOD.fog[1]*=.55;}

  /* ================= 6. Flucht ================= */
  const partsN=()=>PARTS.filter(p=>H3().parts[p[0]]).length;
  const stepsN=()=>STEPS.filter(s=>H3().boat[s[0]]).length;
  function stepWhy(k){const h=H3();if(h.boat[k])return 'Schon fertig.';
    if(k==='loch'){if(!h.boat.werkzeug)return 'Erst brauchst du die Werkzeugkiste (Schule).';return missTxt(CFG.BOAT.hole);}
    if(!h.parts[k]){const p=PARTS.find(q0=>q0[0]===k);return 'Dir fehlt: '+p[1]+'. Such '+p[2]+'.';}
    if(k!=='werkzeug'&&!h.boat.werkzeug)return 'Erst brauchst du die Werkzeugkiste (Schule).';
    if(k==='schluessel'&&STEPS.some(s=>s[0]!=='schluessel'&&!h.boat[s[0]]))return 'Erst muss alles andere eingebaut sein.';
    return '';}
  function doStep(k){if(!inW())return '';const w=stepWhy(k);if(w){try{G.SND.no();}catch(e){}return w;}
    const h=H3();if(k==='loch')pay(CFG.BOAT.hole);h.boat[k]=1;
    G.puff(BOAT.cx,.8,BOAT.cz,[.8,.6,.35],14);beep(300,.08,'square',.03);setTimeout(()=>beep(420,.08,'square',.03),110);setTimeout(()=>beep(620,.14,'triangle',.04),220);
    rowSig='';G.save();const n=stepsN();
    return STEPS.find(s=>s[0]===k)[1].replace(/ (hinlegen|flicken|anbauen|einbauen|einfüllen|stecken)$/,'')+': fertig! ('+n+' von '+STEPS.length+')'+(n>=STEPS.length?' Das Boot ist bereit. Los geht es!':'');}
  const boatReady=()=>STEPS.every(s=>H3().boat[s[0]]);
  function boatBox(){open(A=>{const h=H3(),n=stepsN();
    let html='<p>Ein altes Boot. Wenn du es reparierst, kannst du damit aus der Hardcore-Welt fliehen!</p><div class="pb"><i style="width:'+Math.round(n/STEPS.length*100)+'%"></i></div>';
    for(const s of STEPS){const k=s[0],done=!!h.boat[k],w=done?'':stepWhy(k);
      const small=done?'fertig':k==='loch'?costTxt(CFG.BOAT.hole)+(w?'. '+w:''):(h.parts[k]?(w||'Du hast das Teil dabei.'):w);
      html+=row(s[1],small,done?'<span class="st">fertig</span>':A('Machen',()=>doStep(k),{dis:!!w}),done?'ok':'');}
    return{title:'Das alte Boot ('+n+' von '+STEPS.length+')',html,foot:(boatReady()?A('Losfahren!',()=>{setTimeout(startFilm,0);},{close:true,go:true}):'')+A('Fertig',null,{close:true,alt:true})};});}
  /* Film */
  let film=null;
  G.css(`#hm3Film{position:fixed;inset:0;z-index:8500;pointer-events:none;display:none}
#hm3Film.on{display:block}#hm3Film:before,#hm3Film:after{content:'';position:absolute;left:0;right:0;height:11vh;background:#000}#hm3Film:before{top:0}#hm3Film:after{bottom:0}
#hm3Film b{position:absolute;left:0;right:0;bottom:13vh;text-align:center;font:700 26px var(--f-display);color:#ffd23a;text-shadow:0 2px 0 #000,0 0 12px #000;opacity:0;transition:opacity 1s}
#hm3Film i{position:absolute;inset:0;background:#000;opacity:0;transition:opacity 1.2s}
body.touch #hm3Film b{font-size:17px}`);
  const filmEl=document.createElement('div');filmEl.id='hm3Film';filmEl.innerHTML='<i></i><b></b>';document.body.appendChild(filmEl);
  function camFn(){if(!film)return null;const t=film.t,bx0=film.x,bz0=film.z;
    const ex=bx0-9+t*1.1,ey=3.2+t*.35,ez=bz0+8.5-t*.2,dx=bx0+2-ex,dy=.4-ey,dz=bz0-ez;
    return{x:ex,y:ey,z:ez,yaw:Math.atan2(dx,-dz),pitch:Math.atan2(dy,hyp(dx,dz))};}
  function startFilm(){
    if(film||!inW()||!boatReady())return false;
    film={t:0,x:BOAT.cx,z:BOAT.cz,v:0,prev:CK?CK.ov:null,st:G.state};
    if(G.state==='play')G.setState('modal');
    if(CK)CK.ov=camFn;filmEl.classList.add('on');filmEl.lastChild.textContent='Du startest den Motor ...';filmEl.lastChild.style.opacity=1;filmEl.firstChild.style.opacity=0;
    beep(90,.5,'sawtooth',.05,40);setTimeout(()=>beep(110,1.2,'sawtooth',.05,30),500);return true;}
  function filmTick(dt){if(!film)return;film.t+=dt;const T=CFG.BOAT.film;
    film.v=Math.min(9,film.v+dt*(film.t<1.2?0:3.5));film.x+=film.v*dt;film.z+=Math.sin(film.t*.8)*.25*dt;
    if(film.t>1.2&&Math.random()<dt*20)G.parts.push({x:film.x-2.6,y:.1,z:film.z+rnd(-.5,.5),vx:rnd(-2,-1),vy:rnd(.5,1.5),vz:rnd(-.6,.6),life:.6,c:[.85,.92,1],s:.08});
    if(film.t>2.4&&!film.s1){film.s1=1;filmEl.lastChild.textContent='Weg hier! Das Boot fährt den Fluss hinunter.';}
    if(film.t>T-1.6)filmEl.firstChild.style.opacity=1;
    if(film.t>=T)endFilm(true);}
  function endFilm(ok){if(!film)return;const f=film;film=null;if(CK&&CK.ov===camFn)CK.ov=f.prev&&f.prev!==camFn?f.prev:null;
    filmEl.classList.remove('on');filmEl.lastChild.style.opacity=0;filmEl.firstChild.style.opacity=0;
    if(G.state==='modal'&&!HC.boxOpen&&!bxOpen)G.setState('play');
    if(ok)escaped();}
  function escaped(){
    const r=HC.run(),h=H3(),d=D(),day=r.day;
    if(!h.esc){h.esc=day;d.esc.unshift({day,date:today(),kills:r.kills|0});if(d.esc.length>5)d.esc.length=5;if(!d.best||day<d.best)d.best=day;
      try{const E=SH.hcextra;if(E){const xd=E.data();xd.runs.unshift({day,date:today(),kills:r.kills|0,esc:1});if(xd.runs.length>(E.CFG.RUNS||5))xd.runs.length=E.CFG.RUNS||5;}}catch(e){err(e);}
      badge('flucht');}
    try{G.banner('Entkommen!');}catch(e){}beep(523,.15,'triangle',.05);setTimeout(()=>beep(659,.15,'triangle',.05),150);setTimeout(()=>beep(784,.15,'triangle',.05),300);setTimeout(()=>beep(1047,.4,'triangle',.05),450);
    G.save();
    open(A=>({title:'Geschafft!',cls:'win',html:'<p class="big">Entkommen an Tag '+h.esc+'!</p><p>Du hast das alte Boot repariert und bist aus der Hardcore-Welt geflohen. Das schaffen nur ganz wenige!</p>'+
      '<p>Schnellste Flucht: <b>'+tage(d.best)+'</b> · Fluchten bisher: <b>'+d.esc.length+'</b></p><p><small>Ein neuer Lauf fängt wieder ganz von vorn an. Oder du bleibst noch hier.</small></p>',
      foot:A('Neuer Lauf',()=>{setTimeout(newRun,0);},{close:true,go:true})+A('Noch bleiben',null,{close:true,alt:true})}));}
  function newRun(){
    if(!inW())return false;const d=HC.data(),old=d.run;
    if(old&&d.bestDay<old.day)d.bestDay=old.day;
    d.run=HC.newRun();
    for(const z of G.zombies)if(HC.isHc(z))z.dead=true;
    const dr=G.drops;for(let i=dr.length-1;i>=0;i--){const it=dr[i].it;if(it&&(it.k==='hcm'||it.k==='hcpf'))dr.splice(i,1);}
    try{const k=K();if(k)k.clear();}catch(e){}
    try{const c=HC.cave;if(c&&c.reset)c.reset();}catch(e){err(e);}
    HC.placeP(HC.START.x,HC.START.z,HC.START.yaw);P.protect=5;HC.applyHot('hand');
    say('Ein neuer Lauf beginnt. Tag 1. Du hast nur deine Hände.');rowSig='';slotSig='';G.save();return true;}

  /* ================= Funk-Kisten, Truhen, Boss ================= */
  function cratesTick(){const m=M1();if(!m)return;let cs;try{cs=m.X().crates;}catch(e){return;}const h=H3();
    for(const c of cs){if(c.st!==2||c._hm3)continue;c._hm3=1;const inh=c.k==='funk'?{samenK:2}:{samenA:1};
      if(c.k==='funk'&&!h.parts.schraube&&!CFG.PART_MIL)inh.schraube=1;   /* bigmap */const got=give(inh);
      if(got.length)HC.later(2.4,()=>{say('In der Kiste war auch: '+got.join(', ')+'.');if(inh.schraube)beep(740,.12,'triangle',.04,120);});}}
  {const oc=HC.onChest;HC.onChest=function(c){try{if(oc)oc.apply(this,arguments);}finally{try{const got=give({samenA:1});HC.later(4.2,()=>say('Unten in der Truhe lag noch '+got.join(', ')+'. Pflanz ihn im Garten!'));}catch(e){err(e);}}};}
  HOOK.kill.push(z=>{if(!inW()||!z||!z.hcBoss)return;const h=H3();if(h.parts.schluessel)return;h.parts.schluessel=1;rowSig='';
    HC.later(6.5,()=>{say('Am Gürtel des Unbekannten hing ein alter Bootsschlüssel! Jetzt fehlt nicht mehr viel zur Flucht.');beep(880,.12,'triangle',.05);});});
  function takeBattery(){const h=H3();if(h.parts.batterie)return 'Hier ist nichts mehr.';h.parts.batterie=1;rowSig='';
    ft(CFG.BATTERY[0],1.2,CFG.BATTERY[1],'+1 Batterie');try{G.SND.chest?G.SND.chest(1):G.SND.quest();}catch(e){}G.save();
    const t='Eine alte Batterie! Die passt in das Boot am Fluss.';say(t);return t;}
  function openHbox(){const h=H3(),b=h.hbox;if(!b||b.st)return '';b.st=1;const got=give(CFG.HORDEBOX);
    try{if(G.SND.chest)G.SND.chest(1);else G.SND.quest();}catch(e){}G.puff(b.x,1,b.z,[.5,.8,1],14);const t='Horde-Kiste: '+got.join(', ')+'.';say(t);G.save();return t;}

  /* ================= Flucht-Tafel ================= */
  function vTafel(A){const h=inW()?H3():null,d=D();let html='';
    if(h){html+='<div class="gp">FLUCHT MIT DEM BOOT ('+stepsN()+' von '+STEPS.length+')</div><div class="pb"><i style="width:'+Math.round(stepsN()/STEPS.length*100)+'%"></i></div><div class="grid">';
      for(const p of PARTS){const has=!!h.parts[p[0]],inb=!!h.boat[p[0]];html+=row(p[1],inb?'eingebaut':has?'Du hast es dabei. Bring es zum Boot (Fluss oben rechts).':'Such '+p[2]+'.','<span class="st'+(has?'':' no')+'">'+(inb?'eingebaut':has?'dabei':'fehlt')+'</span>',has?'ok':'');}
      html+=row('Loch im Boot',h.boat.loch?'geflickt':costTxt(CFG.BOAT.hole),'<span class="st'+(h.boat.loch?'':' no')+'">'+(h.boat.loch?'fertig':'offen')+'</span>',h.boat.loch?'ok':'');
      html+='</div>';
      const dh=daysToHorde();html+='<p><small>Große Horde: '+(dh===0?'heute Nacht!':'in '+tage(dh))+' · Wärme: '+Math.round(h.warm)+' · Beete: '+h.plots.filter(p=>p.k).length+' von '+h.plots.length+'</small></p>';}
    html+='<div class="gp">ABZEICHEN</div>';
    for(const b of BADGES){const on=!!d.badges[b.id];html+='<div class="rw'+(on?' ok':'')+'"><span class="hm3Md'+(on?' on':'')+'">'+b.L+'</span><b>'+G.esc(b.t)+'<small>'+(on?'Abzeichen „'+G.esc(b.b)+'“':'noch offen')+'</small></b></div>';}
    if(d.esc.length)html+='<p>Schnellste Flucht: <b>'+tage(d.best)+'</b> · Fluchten: <b>'+d.esc.length+'</b></p>';
    return{title:'Flucht-Tafel',html,foot:A('Fertig',null,{close:true})};}
  function openTafel(){return open(vTafel);}

  /* ================= Rucksack und Werkbank (Haken) ================= */
  try{const E=SH.hcextra;if(E&&E.addPack)E.addPack((A,rw)=>{if(!inW())return '';const h=H3();let s='';
    if(h.karotte>0)s+=rw('Karotte essen','+'+CFG.GARDEN.karotte.food+' Essen. Du hast '+h.karotte+'.',A('Essen',eatCarrot));
    if(h.flick>0)s+=rw('Flickzeug','Repariert deine schwächste Waffe ganz. Du hast '+h.flick+'.',A('Benutzen',useFlick));
    if(h.samenK+h.samenA>0)s+=rw('Samen','Karotten '+h.samenK+', Apfelkerne '+h.samenA+'. Pflanzen: im Garten rechts neben dem Haus.','');
    const c=[];if(h.cloth.muetze)c.push('Strickmütze');if(h.cloth.jacke)c.push('dicke Jacke');
    s+=rw('Wärme '+Math.round(h.warm),c.length?'Du trägst: '+c.join(' und ')+'.':'Mütze und Jacke halten warm (Werkbank).','');
    s+=rw('Flucht-Tafel','Boot: '+stepsN()+' von '+STEPS.length+'. Abzeichen: '+BADGES.filter(b=>D().badges[b.id]).length+' von '+BADGES.length+'.',A('Ansehen',()=>{setTimeout(openTafel,0);},{close:true}));
    return s;});}catch(e){err(e);}
  try{const m=M2();if(m&&m.addBench)m.addBench((A,rw)=>{if(!inW())return '';const h=H3(),N=WN();let s='';
    for(const id of WPN)if(owns(id)){const v=dur(id),mx=durMax(id);if(v>=mx)continue;
      s+=rw(N[id]+' reparieren','Haltbarkeit '+v+' von '+mx+'. Kostet '+costTxt(fixCost(id))+'.',A('Reparieren',()=>fix(id),{dis:!!fixWhy(id)}));}
    try{const h2=m.H(),mx=m.CFG.SHIELD.uses;if(m.data().built.schild&&h2.schild<mx)s+=rw('Holzschild reparieren','Hält noch '+h2.schild+' von '+mx+'. Kostet '+costTxt(fixCost('schild'))+'.',A('Reparieren',()=>fix('schild'),{dis:!!fixWhy('schild')}));}catch(e){}
    for(const k of['muetze','jacke'])s+=rw((k==='jacke'?'Dicke Jacke':'Strickmütze')+(h.cloth[k]?' (hast du)':''),costTxt(CFG.CLOTH[k])+'. '+Math.round(CFG.WARM[k]*100)+' % weniger Kälte.',A('Bauen',()=>makeCloth(k),{dis:!!h.cloth[k]||!canPay(CFG.CLOTH[k])}),h.cloth[k]?'ok':'');
    return s;});}catch(e){err(e);}

  /* ================= Benutzen ================= */
  const IT={plots:[],places:{}};
  HOOK.interact.push(w=>{
    if(w!==HC.idx)return null;const out=[];
    IT.plots=CFG.GARDEN.plots.map((c,i)=>{const it={id:'hm3-beet',x:c[0],z:c[1],r:1.6,txt:'Rechtsklick: Beet '+(i+1),tt:'Antippen: Beet '+(i+1),use(){plotBox(i);}};out.push(it);return it;});
    out.push(IT.bag={id:'hm3-bag',x:GARDEN.bag[0],z:GARDEN.bag[1],r:1.5,txt:'Rechtsklick: Samentüte nehmen',tt:'Antippen: Samentüte nehmen',use(){say(takeBag());}});
    for(const p of PL)if(p.loot)out.push(IT.places[p.id]={id:'hm3-'+p.id,x:p.loot[0],z:p.loot[1],r:2,txt:'Rechtsklick: '+p.lootName+' durchsuchen',tt:'Antippen: '+p.lootName+' durchsuchen',use(){loot(p.id);}}); /* bigmap */
    out.push(IT.boat={id:'hm3-boot',x:BOAT.ix,z:BOAT.iz,r:3,txt:'Rechtsklick: Das alte Boot',tt:'Antippen: Das alte Boot',use(){boatBox();}});
    out.push(IT.bat={id:'hm3-batt',x:CFG.BATTERY[0],z:CFG.BATTERY[1],r:2.2,txt:'Rechtsklick: Batterie nehmen',tt:'Antippen: Batterie nehmen',use(){takeBattery();}});
    out.push(IT.hbox={id:'hm3-hbox',x:-99,z:-99,r:-1,txt:'Rechtsklick: Horde-Kiste öffnen',tt:'Antippen: Horde-Kiste öffnen',use(){openHbox();}});
    return out;});
  function itTick(){const h=H3();
    if(IT.bag)IT.bag.r=h.bag?-1:1.5;
    if(IT.bat)IT.bat.r=h.parts.batterie?-1:2.2;
    if(IT.hbox){const b=h.hbox;if(b&&!b.st){IT.hbox.x=b.x;IT.hbox.z=b.z;IT.hbox.r=2.4;}else{IT.hbox.x=IT.hbox.z=-99;IT.hbox.r=-1;}}
    IT.plots.forEach((it,i)=>{const p=h.plots[i],t=!p.k?'Beet '+(i+1)+': pflanzen':p.st>=4?PLANT[p.k].name+': ernten':PLANT[p.k].name+(p.wet>0?' wächst':': gießen');it.txt='Rechtsklick: '+t;it.tt='Antippen: '+t;});
    if(IT.boat){const n=stepsN(),t=n>=STEPS.length?'Das Boot ist bereit!':'Das alte Boot ('+n+' von '+STEPS.length+')';IT.boat.txt='Rechtsklick: '+t;IT.boat.tt='Antippen: '+t;}}

  /* ================= Anzeige im Hardcore-Kasten ================= */
  G.css(`
#hm3Row{display:none;align-items:center;gap:5px;margin-top:5px;font:600 12px system-ui,sans-serif;color:#f3e9da;flex-wrap:wrap}
body.hcw-on #hm3Row{display:flex}
#hm3Row .wb{position:relative;flex:1 1 90px;min-width:70px;height:14px;background:#100c0c;border:2px solid #000;border-radius:5px;overflow:hidden}
#hm3Row .wb i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(#ffb36a,#e2641a);transition:width .3s}
#hm3Row .wb.c i{background:linear-gradient(#bfe4ff,#4a9ae0)}#hm3Row .wb.f{animation:hcwBl .6s steps(2,jump-none) infinite}
#hm3Row .wb span{position:relative;display:block;font:600 11px system-ui,sans-serif;line-height:10px;padding-left:5px;text-shadow:0 1px 1px #000;white-space:nowrap}
#hm3Row em{font-style:normal;background:rgba(255,255,255,.07);border:1px solid #000;border-radius:5px;padding:1px 6px}
#hm3Row em.hd{background:#5a1010;color:#ffd8d0}#hm3Row em.bt{background:#1d3a5a;color:#d8ecff}
body.touch #hm3Row{margin-top:3px;gap:3px;font-size:10px}body.touch #hm3Row .wb{height:11px;border-width:1px;min-width:56px}body.touch #hm3Row .wb span{font-size:9px;line-height:9px}body.touch #hm3Row em{padding:0 4px}
`);
  const rowEl=document.createElement('div');rowEl.id='hm3Row';rowEl.innerHTML='<div class="wb"><i></i><span></span></div><em class="hd"></em><em class="bt"></em>';
  function mountRow(){const p=document.getElementById('hcwP');if(p&&rowEl.parentNode!==p){const go=p.querySelector('.go');p.insertBefore(rowEl,go||null);}}
  mountRow();
  const rWb=rowEl.children[0],rHd=rowEl.children[1],rBt=rowEl.children[2];
  let rowSig='';
  function panel(){mountRow();const h=H3(),W=CFG.WARM,w=Math.round(h.warm),tc=G.touch,dh=daysToHorde(),n=stepsN(),{d}=warmRate();
    const sig=[w,tc,dh,HC.isDay,n,d>0?1:d<0?-1:0,h.horde&&!h.horde.end?h.horde.n:-1].join('|');if(sig===rowSig)return;rowSig=sig;
    rWb.firstChild.style.width=clamp(w,0,100)+'%';rWb.className='wb'+(w<W.cold?' c':'')+(w<W.freeze?' f':'');
    rWb.lastChild.textContent='Wärme '+w+(d>0?' ▴':d<0?' ▾':'')+(w<W.freeze?(tc?' sehr kalt':' · sehr kalt!'):w<W.cold?(tc?' kalt':' · kalt'):'');
    const hn=hordeNight();rHd.textContent=hn?(tc?'Horde!':'Horde-Nacht!'):dh===0?(tc?'Horde heute':'Horde heute Nacht'):dh<=2?(tc?'Horde '+dh+' T':'Horde in '+tage(dh)):'';rHd.style.display=rHd.textContent?'':'none';
    rBt.textContent=n>0||partsN()>0?(tc?'Boot '+n+'/'+STEPS.length:'Boot '+n+' von '+STEPS.length):'';rBt.style.display=rBt.textContent?'':'none';}

  /* ================= Karte ================= */
  HOOK.mini.push((c,w)=>{if(!inW())return;try{
    for(const p of PL){c.fillStyle='#000';c.fillRect(w(p.x0)-1,w(p.z0)-1,w(p.x1)-w(p.x0)+2,w(p.z1)-w(p.z0)+2);c.fillStyle=p.mini||(p.id==='kh'?'#e8e8e8':p.id==='schule'?'#d8b048':'#c03a2a');c.fillRect(w(p.x0),w(p.z0),w(p.x1)-w(p.x0),w(p.z1)-w(p.z0));} /* bigmap */
    c.fillStyle='#6b4526';c.fillRect(w(BOAT.x0),w(BOAT.z0),w(BOAT.x1)-w(BOAT.x0),w(BOAT.z1)-w(BOAT.z0));
    c.fillStyle='#4a8a2a';c.fillRect(w(GARDEN.x0),w(GARDEN.z0),w(GARDEN.x1)-w(GARDEN.x0),w(GARDEN.z1)-w(GARDEN.z0));}catch(e){err(e);}});

  /* ================= Zeichnen: Gebäude (fest) ================= */
  const WOOD=[.55,.38,.2],WOOD2=[.42,.28,.15],DARK=[.12,.1,.09],GLASS=[.2,.26,.3],RED=[.82,.12,.1],WHITE=[.95,.95,.95];
  function wallsOf(p,cb){const T=.4,[side,at]=p.door,g=1.1,seg=(a,b,c,d)=>{if(c-a>.01&&d-b>.01)cb(a,b,c,d);};
    if(side==='n'){seg(p.x0,p.z0,at-g,p.z0+T);seg(at+g,p.z0,p.x1,p.z0+T);}else seg(p.x0,p.z0,p.x1,p.z0+T);
    if(side==='s'){seg(p.x0,p.z1-T,at-g,p.z1);seg(at+g,p.z1-T,p.x1,p.z1);}else seg(p.x0,p.z1-T,p.x1,p.z1);
    if(side==='w'){seg(p.x0,p.z0,p.x0+T,at-g);seg(p.x0,at+g,p.x0+T,p.z1);}else seg(p.x0,p.z0,p.x0+T,p.z1);
    if(side==='e'){seg(p.x1-T,p.z0,p.x1,at-g);seg(p.x1-T,at+g,p.x1,p.z1);}else seg(p.x1-T,p.z0,p.x1,p.z1);}
  const HT=3.4;
  function drawPlace(m,p){
    wallsOf(p,(a,b,c,d)=>{for(let y=0,i=0;y<HT-.01;y+=.85,i++)m.box(null,a,y,b,c,Math.min(HT,y+.85),d,i%2?p.col2:p.col);});
    const [side,at]=p.door;
    if(side==='n'||side==='s'){const z=side==='n'?p.z0:p.z1-.4;m.box(null,at-1.1,2.5,z,at+1.1,HT,z+.4,p.col2);}
    else{const x=side==='w'?p.x0:p.x1-.4;m.box(null,x,2.5,at-1.1,x+.4,HT,at+1.1,p.col2);}
    m.box(null,p.x0+.4,0,p.z0+.4,p.x1-.4,.04,p.z1-.4,p.id==='kh'?[.78,.8,.8]:p.id==='schule'?[.55,.4,.25]:[.5,.5,.48]);
    m.box(null,p.x0-.5,HT,p.z0-.5,p.x1+.5,HT+.3,p.z1+.5,p.roof);m.box(null,p.x0+.6,HT+.3,p.z0+.6,p.x1-.6,HT+.7,p.z1-.6,p.roof.map(v=>v*.85));
    /* zugenagelte Fenster außen (nur Bild) */
    const win=(x0,z0,x1,z1)=>{m.box(null,x0,1.2,z0,x1,2.3,z1,GLASS);for(const y of[1.45,1.95])m.box(null,x0-.03,y,z0-.03,x1+.03,y+.18,z1+.03,WOOD);};
    if(side!=='n')for(let x=p.x0+2;x<p.x1-2;x+=4)win(x,p.z0-.06,x+1.6,p.z0);
    if(side!=='s')for(let x=p.x0+2;x<p.x1-2;x+=4)win(x,p.z1,x+1.6,p.z1+.06);
    /* Möbel */
    for(const f of FURN[p.id]||[]){const c=f[5]||[.55,.38,.22];m.box(null,f[0],0,f[1],f[2],f[4],f[3],c);}
    if(p.id==='tanke'){
      for(const [x,z] of PUMPS){m.box(null,x-.3,0,z-.35,x+.3,1.6,z+.35,[.85,.15,.12]);m.box(null,x-.22,.95,z+.35,x+.22,1.4,z+.37,[.15,.2,.22]);m.box(null,x+.3,.6,z-.1,x+.42,.9,z+.1,DARK);}
      const Z=p.dz,X0=p.dx;   /* bigmap: alte Zahlen + Versatz */
      m.box(null,p.x0-.2,3.55,Z+22.2,p.x1+.2,3.85,Z+25.6,[.92,.92,.9]);m.box(null,p.x0-.2,3.85,Z+22.2,p.x1+.2,4.05,Z+25.6,[.82,.12,.1]); /* bigmap */
      for(const x of[p.x0+.4,p.x1-.6])m.box(null,x,0,Z+25,x+.2,3.55,Z+25.2,[.75,.75,.78]); /* bigmap */
      m.box(null,p.x1+1.5,0,Z+24.5,p.x1+1.7,4.2,Z+24.7,[.4,.4,.42]);m.box(null,p.x1+1,4.2,Z+24.2,p.x1+2.2,5.4,Z+25,[.85,.15,.12]);m.box(null,p.x1+1.25,4.5,Z+25,p.x1+1.95,5.1,Z+25.02,[1,.85,.2]); /* bigmap */
      for(let i=0;i<4;i++)m.box(null,X0+58.7+i*.7,1.75,Z+19.65,X0+59.2+i*.7,2.05,Z+20.25,i%2?[.3,.5,.8]:[.9,.7,.2]);} /* bigmap */
    if(p.id==='schule'){
      const X0=p.dx,Z=p.dz;m.box(null,X0+73,1,Z+74.55,X0+78,2.3,Z+74.6,[.12,.3,.18]);m.box(null,X0+73,.95,Z+74.5,X0+78,1,Z+74.6,WOOD);   /* bigmap */
      const cx=p.cx,cz=p.cz;m.box(null,cx-1,HT+.7,cz-1,cx+1,HT+2.4,cz+1,p.col);m.box(null,cx-1.3,HT+2.4,cz-1.3,cx+1.3,HT+2.7,cz+1.3,p.roof);m.box(null,cx-.3,HT+1.1,cz-1.02,cx+.3,HT+1.8,cz-1,[.85,.7,.2]);
      m.box(null,p.x0-.8,0,p.z0-.8,p.x0-.65,4.8,p.z0-.65,[.7,.7,.72]);m.box(null,p.x0-.65,3.9,p.z0-.75,p.x0+.6,4.7,p.z0-.7,[.2,.4,.85]);
      for(const [x,z] of[[72,66.5],[75,66.5],[78,66.5],[72,69.5],[75,69.5],[78,69.5]].map(q0=>[q0[0]+X0,q0[1]+Z]))m.box(null,x-.25,0,z+.55,x+.25,.5,z+1.05,WOOD2);} /* bigmap */
    if(p.id==='kh'){
      const cross=(x,y,z,nx)=>{if(nx){m.box(null,x,y-.15,z-.55,x+.04,y+.15,z+.55,RED);m.box(null,x,y-.55,z-.15,x+.04,y+.55,z+.15,RED);}else{m.box(null,x-.55,y-.15,z,x+.55,y+.15,z+.04,RED);m.box(null,x-.15,y-.55,z,x+.15,y+.55,z+.04,RED);}};
      cross(p.x0-.05,2.4,p.cz+3,true);cross(p.cx,2.4,p.z1,false);cross(p.cx,2.4,p.z0-.05,false);
      m.box(null,p.cx-1.4,HT+.7,p.cz-.3,p.cx+1.4,HT+.75,p.cz+.3,WHITE);m.box(null,p.cx-.3,HT+.7,p.cz-1.4,p.cx+.3,HT+.75,p.cz+1.4,WHITE);
      for(const f of FURN.kh.filter(f=>f[4]<1))m.box(null,f[0]+.1,f[4],f[1]+.1,f[2]-.1,f[4]+.15,f[1]+.7,[.85,.88,.95]);
      for(let i=0;i<3;i++)m.box(null,p.dx+39.5,.4+i*.55,p.dz+52.62,p.dx+41.4,.46+i*.55,p.dz+52.66,[.5,.7,.9]);}   /* bigmap */
    if(p.draw)try{p.draw(m,p);}catch(e){err(e);}   /* bigmap: eigene Einrichtung neuer Orte */
  }
  function drawBoatStatic(m){
    /* Steg vom Ufer zum Boot */
    for(let x=80.4;x<85;x+=.62)m.box(null,OX+x,x<84?0:-.08,OZ+10.55,OX+x+.55,x<84?.1:.04,OZ+11.65,x%1.24<.62?WOOD:WOOD2);   /* bigmap */
    for(const z of[10.5,11.6])m.box(null,OX+84,-.9,OZ+z,OX+84.18,.4,OZ+z+.18,WOOD2); /* bigmap */
    /* Garten: Zaun-Pfosten und Erde */
    const Gd=GARDEN;for(let x=Gd.x0;x<=Gd.x1+.01;x+=1.5)for(const z of[Gd.z0,Gd.z1])m.box(null,x-.07,0,z-.07,x+.07,.7,z+.07,WOOD2);
    for(let z=Gd.z0+1.5;z<Gd.z1;z+=1.5)for(const x of[Gd.x0,Gd.x1])m.box(null,x-.07,0,z-.07,x+.07,.7,z+.07,WOOD2);
    for(const z of[Gd.z0,Gd.z1])m.box(null,Gd.x0,.45,z-.03,Gd.x1,.52,z+.03,WOOD);
    for(const x of[Gd.x0,Gd.x1])m.box(null,x-.03,.45,Gd.z0,x+.03,.52,Gd.z1,WOOD);
    for(const c of CFG.GARDEN.plots){const R=CFG.GARDEN.r;m.box(null,c[0]-R,0,c[1]-R,c[0]+R,.12,c[1]+R,[.32,.2,.11]);for(let k=-1;k<=1;k++)m.box(null,c[0]-R+.1,.12,c[1]+k*.6-.08,c[0]+R-.1,.16,c[1]+k*.6+.08,[.26,.16,.09]);}
    m.box(null,GARDEN.bag[0]-.05,0,GARDEN.bag[1]-.05,GARDEN.bag[0]+.05,.9,GARDEN.bag[1]+.05,WOOD2);m.box(null,GARDEN.bag[0]-.35,.9,GARDEN.bag[1]-.05,GARDEN.bag[0]+.35,1.3,GARDEN.bag[1]+.02,[.85,.7,.35]);
  }
  HOOK.stat.push((m,w,world)=>{if(world!==HC.idx)return;try{for(const p of PL)drawPlace(m,p);drawBoatStatic(m);}catch(e){err(e);}});
  HOOK.solids.push((add,world)=>{if(world!==HC.idx)return;const op={opaque:true};
    for(const p of PL){wallsOf(p,(a,b,c,d)=>add(a,b,c,d,HT,op));for(const f of FURN[p.id]||[])add(f[0],f[1],f[2],f[3],f[4]);}
    for(const [x,z] of PUMPS)add(x-.3,z-.35,x+.3,z+.35,1.6);
    {const T=PLI.tanke,Z=T.dz;add(T.x0+.4,Z+25,T.x0+.6,Z+25.2,3.5);add(T.x1-.6,Z+25,T.x1-.4,Z+25.2,3.5);add(T.x1+1.5,Z+24.5,T.x1+1.7,Z+24.7,4.2);}   /* bigmap */
    add(BOAT.x0,BOAT.z0,BOAT.x1,BOAT.z1,1.1);});

  /* ================= Zeichnen: Pflanzen, Boot, Kisten (bewegt) ================= */
  function drawPlant(dyn,c,p){if(!p.k)return;const st=p.st,x=c[0],z=c[1],t=G.time;
    if(p.wet>0)dyn.box(null,x-.95,.121,z-.95,x+.95,.125,z+.95,[.2,.13,.08]);
    const spots=p.k==='karotte'?[[-.5,-.5],[.5,-.5],[-.5,.5],[.5,.5]]:[[0,0]];
    for(const [ox,oz] of spots){const px=x+ox,pz=z+oz;
      if(st===0){dyn.box(null,px-.08,.12,pz-.08,px+.08,.18,pz+.08,[.4,.28,.15]);continue;}
      if(p.k==='karotte'){const h=[0,.18,.32,.45,.55][st],sw=Math.sin(t*2+px)*.03;
        for(const a of[-.1,0,.1])dyn.box(null,px+a-.03+sw,.12,pz-.03,px+a+.03+sw,.12+h,pz+.03,[.3,.62,.22]);
        if(st>=3)dyn.box(null,px-.09,.1,pz-.09,px+.09,.2,pz+.09,[.95,.5,.1]);}
      else{const s=[0,.25,.5,.8,.95][st];dyn.box(null,px-.07,.12,pz-.07,px+.07,.12+s*.9,pz+.07,[.42,.28,.15]);
        if(st>=2)dyn.box(null,px-s*.7,.12+s*.7,pz-s*.7,px+s*.7,.12+s*1.4,pz+s*.7,[.28,.55,.22]);
        if(st>=4)for(const o of[[.45,1.1,.3],[-.4,1.2,.45],[.2,1,-.5]])dyn.box(null,px+o[0]-.1,o[1],pz+o[2]-.1,px+o[0]+.1,o[1]+.2,pz+o[2]+.1,[.86,.14,.1]);}}
    if(st>=4)dynT.box(null,x-.08,1.6+Math.sin(t*3)*.1,z-.08,x+.08,2,z+.08,[1,.85,.3],.5);}
  let dynT=null;
  function drawBoat(dyn,x,z,h,moving){const b=h?h.boat:{},y=-.35+Math.sin(G.time*1.3)*.04,m=M.mul(M.tr(x,y,z),M.ry(Math.PI/2)),HU=[.42,.3,.2],HU2=[.33,.23,.15];
    dyn.box(m,-1.3,0,-2.3,1.3,.7,2.2,HU);dyn.box(m,-1.05,.7,-2.1,1.05,.75,2,[.5,.36,.22]);dyn.box(m,-.9,0,2.2,.9,.6,2.75,HU2);dyn.box(m,-.5,0,2.75,.5,.5,3.05,HU2);
    dyn.box(m,-1.3,.7,-2.3,-1.1,1,2.2,HU2);dyn.box(m,1.1,.7,-2.3,1.3,1,2.2,HU2);
    dyn.box(m,-.8,.75,-.4,.8,1.05,.1,WOOD2);                                        // Sitzbank
    if(!b.loch){dyn.box(m,1.31,.15,.2,1.33,.6,1.1,DARK);}else{dyn.box(m,1.31,.12,.1,1.37,.32,1.2,WOOD);dyn.box(m,1.31,.4,.1,1.37,.6,1.2,WOOD);}
    if(b.werkzeug)dyn.box(m,-.9,.75,1.2,-.3,1.05,1.6,[.8,.15,.1]);
    if(b.batterie){dyn.box(m,.3,.75,-1.6,.85,1.15,-1.1,[.15,.15,.17]);dyn.box(m,.4,1.15,-1.5,.5,1.22,-1.4,RED);}
    if(b.benzin){dyn.box(m,-.9,.75,-1.7,-.4,1.35,-1.3,[.85,.15,.1]);dyn.box(m,-.75,1.35,-1.6,-.6,1.45,-1.45,DARK);}
    /* Motor hinten */
    dyn.box(m,-.35,.6,-2.7,.35,1.3,-2.25,[.25,.27,.3]);
    if(b.schraube){const a=moving?G.time*30:0;const pm=M.mul(m,M.mul(M.tr(0,.05,-2.85),M.rz(a)));dyn.box(m,-.06,-.2,-2.85,.06,.62,-2.75,[.3,.3,.32]);dyn.box(pm,-.55,-.08,-.03,.55,.08,.03,[.75,.72,.6]);dyn.box(pm,-.08,-.55,-.03,.08,.55,.03,[.75,.72,.6]);}
    if(b.schluessel){const on=moving||Math.sin(G.time*4)>0;dyn.box(m,-.12,1.3,-2.6,.12,1.45,-2.4,[.9,.8,.3]);dynT.box(m,-.15,1.1,3,.15,1.4,3.12,on?[1,.95,.5]:[.5,.45,.2],.8);}
    if(moving)G.biped(dyn,x-.4,y+.75,z,Math.PI/2,.9,{leg:[.25,.32,.6],arm:[.85,.3,.25],body:[.85,.3,.25],head:[.94,.76,.56]},0,-.5,.4,null);}
  HOOK.render.push((d,dT)=>{
    if(!inW())return;dynT=dT;try{
      const h=H3(),near=(a,b,r)=>Math.abs(a-P.x)<r&&Math.abs(b-P.z)<r;
      if(near(OX+25,OZ+13,50))CFG.GARDEN.plots.forEach((c,i)=>drawPlant(d,c,h.plots[i])); /* bigmap */
      if(!h.bag&&near(GARDEN.bag[0],GARDEN.bag[1],40)){const [x,z]=GARDEN.bag;d.box(null,x-.18,.9,z+.02,x+.18,1.25,z+.1,[.95,.92,.8]);d.box(null,x-.1,1,z+.1,x+.1,1.15,z+.11,[.95,.5,.1]);}
      if(film)drawBoat(d,film.x,film.z,h,true);else if(near(BOAT.cx,BOAT.cz,80))drawBoat(d,BOAT.cx,BOAT.cz,h,false);
      /* Kisten in den Orten */
      for(const p of PL){if(!p.loot||!near(p.loot[0],p.loot[1],40))continue;const full=lootLeft(p.id)<=0,[x,z]=p.loot; /* bigmap */
        if(full)dT.box(null,x-.06,2.3+Math.sin(G.time*3+x)*.1,z-.06,x+.06,2.7+Math.sin(G.time*3+x)*.1,z+.06,[1,.85,.3],.45);}
      if(!h.parts.batterie&&near(CFG.BATTERY[0],CFG.BATTERY[1],25)){const [x,z]=CFG.BATTERY;d.box(null,x-.35,0,z-.25,x+.35,.5,z+.25,[.15,.15,.17]);d.box(null,x-.25,.5,z-.12,x-.12,.6,z+.02,RED);d.box(null,x+.12,.5,z-.12,x+.25,.6,z+.02,[.2,.3,.8]);
        dT.box(null,x-.4,.2,z-.4,x+.4,1.2,z+.4,[.6,.8,1],.15+.08*Math.sin(G.time*3));}
      const b=h.hbox;if(b&&!b.st&&near(b.x,b.z,60)){const m=M.mul(M.tr(b.x,0,b.z),M.ry(.3));d.box(m,-.55,0,-.4,.55,.7,.4,[.2,.32,.55]);d.box(m,-.57,.28,-.42,.57,.38,.42,[.85,.85,.9]);d.box(m,-.55,.7,-.4,.55,.9,.4,[.15,.24,.42]);
        dT.box(null,b.x-.15,1,b.z-.15,b.x+.15,22,b.z+.15,[.5,.8,1],.3);}
    }catch(e){err(e);}});

  /* ================= Reiter „Modi“ ================= */
  if(G.tabExt)G.tabExt('modes',()=>{
    if(!HC.unlocked())return '';const d=D(),n=BADGES.filter(b=>d.badges[b.id]).length;
    let md='';for(const b of BADGES)md+='<span title="'+G.esc(b.b)+'" class="hm3Md'+(d.badges[b.id]?' on':'')+'" style="margin-right:3px">'+b.L+'</span>';
    return G.grp('Hardcore-Welt: Flucht und Horde')+G.row(!!d.esc.length,G.swt('#2a6fd0'),'Flucht-Tafel ('+n+' von '+BADGES.length+' Abzeichen)',
      (d.esc.length?'Schnellste Flucht: '+tage(d.best)+' · Fluchten: '+d.esc.length:'Reparier das alte Boot am Fluss und flieh!')+' · Große Horden überstanden: '+(d.hordes|0),G.act('Ansehen','hm3:tafel'))+
      '<div style="display:flex;flex-wrap:wrap;gap:2px;margin:2px 0 8px 4px">'+md+'</div>';});
  HOOK.shopAct.push((k,a)=>{if(k!=='hm3')return false;setTimeout(()=>{if(G.state==='shop')G.setState('play');if(a[1]==='tafel')openTafel();},0);return true;});

  /* ================= Pro Bild ================= */
  let pT=0,tT=0,lastRun=null;
  HOOK.update.push(dt=>{
    if(film){try{filmTick(dt);}catch(e){err(e);endFilm(false);}}
    if(!inW()){coldDraw();if(slotSig!=='off')slots();if(film)endFilm(false);return;}
    if(lastRun!==HC.run()){lastRun=HC.run();rowSig='';slotSig='';gLast=null;for(const k in nestAt)delete nestAt[k];}
    wrapTools();
    try{darkInside();}catch(e){err(e);}
    coldDraw();
    if(G.state!=='play')return;
    try{warmTick(dt);}catch(e){err(e);}
    try{durTick();}catch(e){err(e);}
    try{gardenTick(dt);}catch(e){err(e);}
    try{hordeTick(dt);}catch(e){err(e);}
    tT-=dt;if(tT<=0){tT=.5;try{placesTick();cratesTick();itTick();}catch(e){err(e);}}
    pT-=dt;if(pT<=0){pT=.25;try{panel();slots();}catch(e){err(e);}}
  });
  HOOK.world.push(()=>{rowSig='';slotSig='';shiver=0;for(const k in nestAt)delete nestAt[k];if(film)endFilm(false);});
  HOOK.start.push(()=>{dc=null;lastRun=null;gLast=null;shiver=0;closeBox();if(film)endFilm(false);});

  /* ================= Mehrspieler (für mods/hcmp.js, Vorschlag) =================
     Weltereignisse bestimmt der Gastgeber: Horde (wer spawnt: nur wer nicht Gast ist), Beute der Orte (wann geplündert), Boot (Teile, eingebaut).
     netState() liefert den Zustand, netApply(o) übernimmt ihn (zum Beispiel beim Gast), hordeNow(tag) startet die Horde sofort. */
  function netState(){if(!inW())return null;const h=H3();return{horde:h.horde?Object.assign({},h.horde):null,loot:Object.assign({},h.loot),got:Object.assign({},h.got),parts:Object.assign({},h.parts),boat:Object.assign({},h.boat),hbox:h.hbox?Object.assign({},h.hbox):null};}
  function netApply(o){if(!o||!inW())return false;const h=H3();
    if('horde' in o)h.horde=o.horde?Object.assign({},o.horde):null;for(const k of['loot','got','parts','boat'])if(o[k]&&typeof o[k]==='object')h[k]=Object.assign({},o[k]);
    if('hbox' in o)h.hbox=o.hbox?Object.assign({},o.hbox):null;rowSig='';return true;}
  /* Sachen, die beim Tod im Rucksack liegen bleiben könnten (für mods/hcmp.js) */
  function packOut(){const h=H3();return{samenK:h.samenK,samenA:h.samenA,karotte:h.karotte,flick:h.flick};}
  function packIn(o){if(!o)return;const h=H3();for(const k of['samenK','samenA','karotte','flick'])if(o[k]>0)h[k]+=o[k]|0;rowSig='';}
  /* Eigene Sachen neu (zum Beispiel Ein-Leben-Neustart im gemeinsamen Lauf): Welt-Sachen (Boot, Beute, Garten, Horde) bleiben */
  function resetPersonal(){const h=H3();h.warm=CFG.WARM.max;h.coldT=0;h.coldS=0;h.cloth={};h.dur={};h.durW={};h.samenK=0;h.samenA=0;h.karotte=0;h.flick=0;shiver=0;rowSig='';slotSig='';}

  /* bigmap: neue Orte von anderen Mods (mods/hcorte.js). Muss beim Laden aufgerufen werden.
     o: {id,name,x0,z0,x1,z1,door:['n'|'s'|'w'|'e',at],col,col2,roof,loot:[x,z]|null,lootName,inh:{...},first:{...},furn:[[x0,z0,x1,z1,h,col]],
         zn,znTouch,zk:()=>Art,warm,mini,draw(m,p)} */
  function addPlace(o){const p=Object.assign({col:[.7,.66,.6],col2:[.62,.58,.52],roof:[.4,.3,.25],first:{},extra:true,dx:0,dz:0},o); /* bigmap */
    p.cx=(p.x0+p.x1)/2;p.cz=(p.z0+p.z1)/2;PL.push(p);PLI[p.id]=p;FURN[p.id]=p.furn||[];if(p.inh)CFG.LOOT[p.id]=p.inh;return p;} /* bigmap */

  /* ================= Für Tests und andere Mods ================= */
  G.shared.hcmehr3={CFG,PL:PLI,PLACES:PL,BOAT,GARDEN,HBOX,PARTS,STEPS,BADGES,FURN,data:D,H:H3,
    warmRate,warmTick,clothMul,makeCloth,dur,durMax,wear,broken,fix,fixWhy,useFlick,
    plant,water,harvest,eatCarrot,takeBag,plotBox,
    startHorde,hordeNow(day){const d=day||HC.run().day;startHorde(d);return H3().horde;},endHorde,isHordeDay,isBig,hordeN,daysToHorde,
    loot,lootLeft,placeAt,give,addPlace,resetNests(){for(const k in nestAt)delete nestAt[k];},takeBattery,openHbox, /* bigmap */
    stepWhy,doStep,boatReady,boatBox,startFilm,endFilm,newRun,openTafel,closeBox,
    netState,netApply,packOut,packIn,resetPersonal,
    get film(){return film;},get shiver(){return shiver;},get boxOpen(){return bxOpen;},IT,row:rowEl,coldEl};
});
