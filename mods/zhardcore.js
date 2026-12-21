/* Zombie-Hardcore, Teil 1: Körper-Treffer (Wunsch des Erfinders).
   Stand 21.12.: NEUE Verletzungs-Tabelle (WUENSCHE.md vom 21.12., Abschnitt 6, Fotos 18745 und 18747). Sie gilt für BEIDE Hardcore-Spiele:
   - Profil 'welt'     (Hardcore-Welt, mods/hcwelt.js): nichts heilt von allein, nur Pflaster (1 Stufe) und Verband (2 Stufen). Bluten kostet Ausdauer.
   - Profil 'rostwerk' (Party-Spiel 33, mods/zhardcore2.js): Erholung über Zeit wie bisher. Bluten kostet Leben (rechnet der Gastgeber, bleedHost).
   Name zhardcore.js, weil es in modes.js schon einen Modus „Zombie-Hardcore“ (stärkere Zombies, ein Leben) gibt. Der bleibt, wie er ist.
   Teile: Kopf, Arme, Bauch, Beine, Füße. Stufen 0 heil, 1 Gelb, 2 Orange, 3 Rot, 4 Schwarz. Jeder Treffer am selben Teil eine Stufe schlechter (Erfinder).
   Effekte auf dem eigenen Gerät: Armlähmung, unfähig (kein Schlag), Langsamkeit I bis VII, Sprunglähmung I bis III und Max (nicht springen),
   Stolpern (alle N s mit Chance kurz nach vorn hinfallen), hinfallen, „Aua“ sagen, Bluten (rote Tropfen, roter Rand), übel, nichts essen,
   schwindelig I und II, unscharf %, nichts sehen (ganz) und halb dunkel (50 %).
   Zahlen des Erfinders stehen mit „Erfinder“ dabei, alle anderen sind Vorschläge. Für Tests und andere Mods: G.shared.koerper (ganz unten). */
MVZ.mod('zhardcore',function(G){
  'use strict';
  const {HOOK,P}=G,SH=G.shared;
  const err=e=>console.error('Mod-Fehler',e);

  /* ================= Werte ================= */
  const PARTS=[{id:'kopf',name:'Kopf'},{id:'arme',name:'Arme'},{id:'bauch',name:'Bauch'},{id:'beine',name:'Beine'},{id:'fuesse',name:'Füße'}];
  const STAGE=['heil','Gelb','Orange','Rot','Schwarz'];
  const SCOL=['#e9e4d8','#ffd23a','#ff8a1e','#e0302a','#151515'];
  const ROM=['','I','II','III','IV','V','VI','VII'];
  /* Schreibweise der Tabelle (je Teil, Index = Stufe):
     Dauer-Effekte, solange das Teil auf dieser Stufe ist: lahm (Armlähmung-Stufe), slow (Langsamkeit-Stufe), jump (Sprunglähmung-Stufe, 9 = Max),
       trip [alle s, Chance] (Stolpern), dark (Prozent dunkel), blur [Prozent, 0] und sick 0 („bis du heilst“).
     Einmal beim Treffer, für Sekunden: unfit (unfähig, kein Schlag), bleed (bluten), sick (übel), noEat (nichts essen), blind (nichts sehen),
       dizzy [Stufe, s] (schwindelig), blur [Prozent, s] (unscharf), slowT [Stufe, s] (Langsamkeit für kurz), jumpT (Sprunglähmung Max für kurz),
       fall (hinfallen), aua („Aua“ sagen). */
  const CFG={
    DMG:[8,11],                         // Erfinder (9.12.): Zombies machen 8 bis 11 Schaden an Körperteilen (nur Rostwerk, dort gibt es Leben)
    STEP:1,                             // Erfinder: jeder Treffer macht das Teil eine Stufe schlechter
    /* Stärke je Stufe I bis VII (für Armlähmung, Langsamkeit). Erfinder (21.12.): „Armlähmung I macht 30 % aus“. II bis VII: Vorschlag, steigend */
    LV:{1:.3,2:.4,3:.5,4:.55,5:.6,6:.65,7:.7},
    /* Sprunglähmung: so viel niedriger springst du. I 30 % (wie Stufe I oben), II 50 %, III 70 %: Vorschlag. Max = gar nicht springen (Erfinder) */
    JUMPL:{1:.3,2:.5,3:.7,9:1},
    /* Erfinder 21.12. (Foto 18745). Arme: Gelb Armlähmung I. Orange Armlähmung II, 5 s unfähig. Rot Armlähmung III, 3 s bluten, 15 s unfähig. Schwarz Armlähmung V, 15 s bluten */
    ARM:[null,{lahm:1},{lahm:2,unfit:5},{lahm:3,bleed:3,unfit:15},{lahm:5,bleed:15}],
    /* Erfinder (Foto 18745). Beine: Gelb Langsamkeit I. Orange Langsamkeit II, Sprunglähmung I, alle 15 s Stolpern (30 %).
       Rot Langsamkeit III, alle 10 s Stolpern (45 %), Sprunglähmung II. Schwarz Langsamkeit V, alle 20 s Stolpern, Sprunglähmung III.
       Die Chance bei Schwarz steht nicht auf dem Blatt: 60 % (Vorschlag) */
    LEG:[null,{slow:1},{slow:2,jump:1,trip:[15,.3]},{slow:3,jump:2,trip:[10,.45]},{slow:5,jump:3,trip:[20,.6]}],
    /* Erfinder (Foto 18747). Bauch: Gelb 3 s übel. Orange 10 s übel, 15 % unscharf für 25 s. Rot 10 s nichts essen, 15 s übel, 20 % unscharf, 5 s bluten.
       Schwarz 50 % unscharf, schwindelig I, 20 s nichts essen, übel bis du heilst, 20 s bluten.
       Vorschlag: Rot unscharf auch 25 s; Schwarz unscharf bleibt, bis du heilst (0); schwindelig I bei Schwarz 20 s */
    BELLY:[null,{sick:3},{sick:10,blur:[15,25]},{noEat:10,sick:15,blur:[20,25],bleed:5},{blur:[50,0],dizzy:[1,20],noEat:20,sick:0,bleed:20}],
    /* Erfinder (Foto 18747). Füße: Gelb 0,5 s Langsamkeit III, „Aua“. Orange 3 s Langsamkeit V, dann Langsamkeit I, Sprunglähmung I, „Aua“.
       Rot Langsamkeit III, 2 s Sprunglähmung (Max), 5 s Langsamkeit VII, Sprunglähmung I, 2 s bluten, 2 s hinfallen.
       Schwarz nicht springen (Sprunglähmung Max), Langsamkeit V, 10 s hinfallen, 20 s bluten */
    FEET:[null,{slowT:[3,.5],aua:1},{slowT:[5,3],slow:1,jump:1,aua:1},{slow:3,jumpT:2,slowT:[7,5],jump:1,bleed:2,fall:2},{jump:9,slow:5,fall:10,bleed:20}],
    /* Erfinder (Foto 18747). Kopf: Gelb 1 s nichts sehen, 5 % unscharf. Orange 15 % unscharf, 10 s schwindelig I, 1 s nichts sehen.
       Rot 35 % unscharf, schwindelig I, 2,5 s nichts sehen (Vater: 2,5 s statt 25 s), 5 s übel, 5 s bluten.
       Schwarz 50 % nichts sehen (halb dunkel), 50 % unscharf, 70 s übel, schwindelig II, 25 s bluten.
       Vorschlag: unscharf bei Gelb bis Rot 15 s; Rot schwindelig 15 s; Schwarz halb dunkel und unscharf, bis du heilst; schwindelig II 20 s */
    HEAD:[null,{blind:1,blur:[5,15]},{blur:[15,15],dizzy:[1,10],blind:1},{blur:[35,15],dizzy:[1,15],blind:2.5,sick:5,bleed:5},{dark:50,blur:[50,0],sick:70,dizzy:[2,20],bleed:25}],
    TRIP_T:1.2,                         // Vorschlag: so lange liegst du nach dem Stolpern (kurz nach vorn hinfallen)
    /* Vorschlag: was Bluten schadet. Hardcore-Welt: Ausdauer pro Sekunde. Rostwerk: Leben pro Sekunde (rechnet der Gastgeber) */
    BLEED:{stam:2,hp:1},
    BLEED_STOP:true,                    // Vorschlag: Pflaster und Verband stoppen das Bluten sofort
    AUA_CD:1.2,                         // Vorschlag: höchstens so oft „Aua“
    WEIGHT:[15,25,25,20,15],            // Vorschlag (9.12.): wie oft welches Teil getroffen wird (Kopf, Arme, Bauch, Beine, Füße)
    REC:[15,20,25],                     // Vorschlag (nur Rostwerk): so viele Sekunden ohne Treffer an einem Teil, dann eine Stufe besser (leicht, mittel, schwer)
    BELLY_STAY:true,                    // Vorschlag (nur Rostwerk): schwarzer Bauch wird nicht von allein besser, nur Essen, Verband oder Station hilft
    EAT:{heal:15,belly:1,cut:.5},       // Vorschlag (Rostwerk): Essen heilt 15, Bauch eine Stufe besser, Bauch-Effekte nur noch halb so lang
    BANDAGE:{heal:10,all:1,cut:.5},     // Vorschlag (Rostwerk): Verband heilt 10, jedes Teil eine Stufe besser, alle Effekte halb so lang
    STATION:{heal:50},                  // Vorschlag (Rostwerk): Verbands-Station heilt 50 und macht alle Teile wieder heil
    BLURPX:12,                          // Vorschlag: 100 % unscharf = 12 Pixel Unschärfe (bei 1280 breit, am Handy weniger)
    QUICK:.1                            // Test-Schalter: alle Zeiten mal 0,1
  };
  const TAB=[CFG.HEAD,CFG.ARM,CFG.BELLY,CFG.LEG,CFG.FEET];
  const spec=(p,lv)=>(TAB[p]&&TAB[p][lv|0])||null;
  const DK=t=>{try{return SH.diff?SH.diff.k(t):t[0];}catch(e){return t[0];}};
  const api={};
  let quick=false,prof='rostwerk';
  const Q=()=>quick?CFG.QUICK:1;

  /* ================= Rechnen (Gastgeber) ================= */
  function pickPart(r){r=r==null?Math.random():r;const w=CFG.WEIGHT,sum=w.reduce((a,b)=>a+b,0);let x=r*sum;for(let i=0;i<w.length;i++){x-=w[i];if(x<0)return i;}return w.length-1;}
  const dmg=()=>CFG.DMG[0]+Math.floor(Math.random()*(CFG.DMG[1]-CFG.DMG[0]+1));
  /* Treffer an Teil p: Stufe steigt, Erholungs-Uhr startet neu, Blut-Uhr des Gastgebers (rc.bl). Gibt die neue Stufe zurück */
  function hit(bp,rc,p){bp[p]=Math.min(4,(bp[p]||0)+CFG.STEP);
    if(rc){rc[p]=0;const s=spec(p,bp[p]);if(s&&s.bleed>0)rc.bl=Math.max(rc.bl||0,s.bleed*Q());}
    return bp[p];}
  /* Rostwerk: Bluten beim Gastgeber. Gibt die Leben zurück, die in dt verloren gehen */
  function bleedHost(rc,dt){if(!rc||!(rc.bl>0))return 0;const t=Math.min(dt,rc.bl);rc.bl=Math.max(0,rc.bl-dt);return CFG.BLEED.hp*t;}
  function stopBleedHost(rc){if(rc&&CFG.BLEED_STOP)rc.bl=0;}
  /* Erholung über Zeit (nur Rostwerk ruft das auf; in der Hardcore-Welt heilt nichts von allein). Gibt die Teile zurück, die besser geworden sind */
  function recover(bp,rc,dt){const out=[],T=DK(CFG.REC)*Q();
    for(let p=0;p<5;p++){if(!(bp[p]>0)){rc[p]=0;continue;}if(p===2&&bp[p]===4&&CFG.BELLY_STAY){rc[p]=0;continue;}
      rc[p]=(rc[p]||0)+dt;if(rc[p]>=T){rc[p]=0;bp[p]--;out.push(p);}}
    return out;}
  const lahmOf=bp=>{const s=spec(1,bp[1]);return s&&s.lahm||0;};
  const armMul=bp=>1-(CFG.LV[lahmOf(bp)]||0);

  /* ================= Effekte auf dem eigenen Gerät ================= */
  const TIMED=['dizzy','blind','sick','noEat','slowT','jumpT','fall','trip','unfit','bleed','flash'];
  const E={dizzy:0,dizzyLv:1,blind:0,sick:0,noEat:0,slowT:0,slowLv:0,jumpT:0,fall:0,trip:0,unfit:0,bleed:0,blur:[],flash:0,fcol:SCOL[1],auaN:0};
  let fallAt=null,auaT=-9,tripAcc=0,tripSig='';
  function apply(p,lv){const s=spec(p,lv);
    E.flash=.45;E.fcol=SCOL[lv]||SCOL[1];
    if(!s)return;const q=Q();
    for(const k of['blind','noEat','unfit','bleed','fall','jumpT'])if(s[k]>0)E[k]=Math.max(E[k],s[k]*q);
    if(s.sick>0)E.sick=Math.max(E.sick,s.sick*q);
    if(s.dizzy){const was=E.dizzy>0?E.dizzyLv:0;E.dizzy=Math.max(E.dizzy,s.dizzy[1]*q);E.dizzyLv=Math.max(was,s.dizzy[0]);}
    if(s.slowT){if(!(E.slowT>0)||s.slowT[0]>=E.slowLv){E.slowLv=s.slowT[0];E.slowT=Math.max(E.slowT,s.slowT[1]*q);}}
    if(s.blur&&s.blur[1]>0){E.blur=E.blur.filter(b=>b[2]!==p);E.blur.push([s.blur[0],s.blur[1]*q,p]);}
    if(s.fall){fallAt={x:P.x,z:P.z};}
    if(s.aua)aua();
    if(s.unfit&&!quick)say('Deine Arme sind zu schwach. Du kannst kurz nicht schlagen.');
  }
  const say=t=>{try{G.toast(t);}catch(e){}};
  /* „Aua“ sagen: deutsche Stimme des Geräts (wie mods/jingle.js), sonst zwei kurze Töne. Dazu eine Sprechblase */
  let voice=null;
  function pickVoice(){try{const vs=speechSynthesis.getVoices().filter(v=>/^de/i.test(v.lang));return vs.length?vs[0]:null;}catch(e){return null;}}
  function aua(){
    if(G.time-auaT<CFG.AUA_CD)return;auaT=G.time;E.auaN++;
    let spoken=false;
    try{if(window.speechSynthesis&&G.S.sound&&!quick){voice=voice||pickVoice();if(voice){const u=new SpeechSynthesisUtterance('Aua!');u.voice=voice;u.lang=voice.lang;u.pitch=1.5;u.rate=1.15;
      u.volume=.9*Math.max(0,Math.min(1,G.VOL?+G.VOL.sfx:1));speechSynthesis.cancel();speechSynthesis.speak(u);spoken=true;}}}catch(e){}
    if(!spoken){try{G.beep(620,.09,'triangle',.05,-80);setTimeout(()=>{try{G.beep(470,.16,'triangle',.05,-140);}catch(e){}},110);}catch(e){}}
    bubT=1.1;
  }
  let bubT=0;
  function eat(){const c=CFG.EAT.cut;E.sick*=c;E.blur=E.blur.filter(b=>b[2]!==2);}
  function bandage(){const c=CFG.BANDAGE.cut;for(const k of TIMED)if(k!=='flash')E[k]*=c;E.blur.forEach(b=>b[1]*=c);if(CFG.BLEED_STOP)E.bleed=0;}
  function clear(){for(const k of TIMED)E[k]=0;E.blur=[];E.slowLv=0;E.dizzyLv=1;fallAt=null;tripAcc=0;bubT=0;try{if(P.sit&&P.sit.h===1.05)P.sit=null;}catch(e){}}
  const canEat=()=>!(E.noEat>0);
  function profile(n){if(n==='welt'||n==='rostwerk')prof=n;return prof;}

  /* Pro Bild, solange das Spiel läuft. bp = Stufen der 5 Teile. Setzt MOD und P */
  let lv={arm:0,leg:0,jump:0,sickOn:false,blur:0,dark:0,trip:null};
  let dropT=0;
  function tick(dt,bp){
    bp=bp||[0,0,0,0,0];
    for(const k of TIMED)if(E[k]>0)E[k]=Math.max(0,E[k]-dt);
    for(const b of E.blur)b[1]-=dt;E.blur=E.blur.filter(b=>b[1]>0);
    if(bubT>0)bubT-=dt;
    const M=G.MOD;
    /* Dauer-Effekte aus den Stufen */
    let arm=0,leg=0,jump=0,sickOn=E.sick>0,blur=0,dark=0,trip=null;
    for(let p=0;p<5;p++){const s=spec(p,bp[p]);if(!s)continue;
      if(s.lahm)arm=Math.max(arm,s.lahm);if(s.slow)leg=Math.max(leg,s.slow);if(s.jump)jump=Math.max(jump,s.jump);
      if(s.trip)trip=s.trip;if(s.dark)dark=Math.max(dark,s.dark);if(s.blur&&s.blur[1]===0)blur=Math.max(blur,s.blur[0]);if(s.sick===0)sickOn=true;}
    if(E.slowT>0)leg=Math.max(leg,E.slowLv);
    if(E.jumpT>0)jump=9;
    for(const b of E.blur)blur=Math.max(blur,b[0]);
    if(arm)M.atkSpeed*=1-CFG.LV[arm];
    if(leg)M.pSpeed*=1-CFG.LV[leg];
    /* Sprunglähmung: Sprunghöhe geht mit dem Quadrat der Geschwindigkeit. Max: gar nicht springen */
    if(jump){if(jump>=9){try{G.keys.Space=false;}catch(e){}if(!P.ground&&P.vy>0&&!P.inWater)P.vy=0;}
      else if(!P.ground&&P.vy>0){const v0=(G.S&&G.S.books&&G.S.books[1])?8.1:6.6,vm=v0*Math.sqrt(1-CFG.JUMPL[jump]);if(P.vy>vm)P.vy=vm;}}
    /* Stolpern: alle N Sekunden mit Chance kurz nach vorn hinfallen (Erfinder) */
    const ts=trip?trip.join():'';if(ts!==tripSig){tripSig=ts;tripAcc=0;}
    if(trip&&!(E.fall>0)&&!(E.trip>0)&&P.moving){tripAcc+=dt;if(tripAcc>=trip[0]*Q()){tripAcc=0;if(Math.random()<trip[1])stumble();}}
    if(E.fall>0||E.trip>0){P.root=Math.max(P.root||0,Math.min(.25,Math.max(E.fall,E.trip)));try{G.keys.Space=false;}catch(e){}}
    if(E.fall>0&&fallAt){P.sit={x:fallAt.x,z:fallAt.z,h:1.05};}else if(fallAt&&!(E.fall>0)){fallAt=null;if(P.sit&&P.sit.h===1.05)P.sit=null;}
    if(E.unfit>0)P.atkCd=Math.max(P.atkCd||0,.12);
    /* Schwindelig: Blick wandert ein wenig (nur in der Ich-Sicht), Stufe II stärker */
    if(E.dizzy>0&&!(G.CAMK&&G.CAMK.mv!=null))P.yaw+=Math.sin(G.time*1.9)*(E.dizzyLv>=2?.9:.55)*dt;
    /* Bluten: rote Tropfen; Hardcore-Welt kostet Ausdauer (im Rostwerk rechnet der Gastgeber die Leben) */
    if(E.bleed>0){
      if(prof==='welt'){try{const r=SH.hcwelt&&SH.hcwelt.inWorld()&&SH.hcwelt.run();if(r)r.stam=Math.max(0,r.stam-CFG.BLEED.stam*dt);}catch(e){}}
      dropT-=dt;if(dropT<=0){dropT=G.touch?.22:.12;try{const fx=Math.sin(P.yaw),fz=-Math.cos(P.yaw),k=Math.random();
        G.parts.push({x:P.x+fx*(.45+k*.3)+(Math.random()-.5)*.5,y:P.y+1.2+Math.random()*.5,z:P.z+fz*(.45+k*.3)+(Math.random()-.5)*.5,vx:0,vy:-.5,vz:0,life:.8,c:[.85,.06,.08],s:.045});}catch(e){}}}
    lv={arm,leg,jump,sickOn,blur,dark,trip};
    draw();
  }
  function stumble(){E.trip=CFG.TRIP_T*Q();try{G.beep(180,.12,'triangle',.05,-60);}catch(e){}
    try{G.floatText(P.x+Math.sin(P.yaw)*1.2,P.y+1.6,P.z-Math.cos(P.yaw)*1.2,'Gestolpert!','dmg');}catch(e){}}

  /* ================= Bild: Unschärfe, Blende, Tönung, Wackeln, Blut-Rand ================= */
  const cv=document.getElementById('gl');
  const ov=document.createElement('div');ov.id='khOv';ov.innerHTML='<i class="sk"></i><i class="dk"></i><i class="bl"><b>Du siehst nichts!</b></i><i class="fl"></i><i class="bd"></i><em class="au">Aua!</em>';
  try{const hud=document.getElementById('hud');document.body.insertBefore(ov,hud||null);}catch(e){document.body.appendChild(ov);}
  const ovSk=ov.children[0],ovDk=ov.children[1],ovBl=ov.children[2],ovFl=ov.children[3],ovBd=ov.children[4],ovAu=ov.children[5];
  let sigF='',sigT='',sigO='';
  function draw(){
    const t=G.time,wd=Math.min(innerWidth||1280,1280)/1280;
    let f='';if(lv.blur>0)f+='blur('+(lv.blur/100*CFG.BLURPX*Math.max(.5,wd)).toFixed(1)+'px) ';
    f=f.trim();if(f!==sigF){sigF=f;if(cv)cv.style.filter=f;}
    let rot=0,tx=0,ty=0,sc=1;
    if(E.dizzy>0){const a=Math.min(1,E.dizzy)*(E.dizzyLv>=2?1.6:1);rot+=Math.sin(t*2.3)*3.5*a;tx+=Math.sin(t*1.7)*1.2*a;ty+=Math.cos(t*2.9)*.8*a;sc=1.09+(E.dizzyLv>=2?.04:0);}
    if(lv.sickOn){rot+=Math.sin(t*.8)*1.1;tx+=Math.sin(t*1.2)*1.1;sc=Math.max(sc,1.06);}
    if(E.fall>0){const k=Math.min(1,E.fall*3);rot+=-11*k;ty+=6*k;sc=Math.max(sc,1.14);}
    if(E.trip>0){const k=Math.min(1,E.trip*4,(CFG.TRIP_T*Q()-E.trip)*8+.2);ty+=12*k;rot+=4*k;sc=Math.max(sc,1.16);}   // nach vorn kippen
    const tr=(rot||tx||ty)?'translate('+tx.toFixed(2)+'%,'+ty.toFixed(2)+'%) rotate('+rot.toFixed(2)+'deg) scale('+sc+')':'';
    if(tr!==sigT){sigT=tr;if(cv)cv.style.transform=tr;}
    const bl=E.blind>0?Math.min(.97,E.blind*4):0,dk=lv.dark/100,sk=lv.sickOn?.85:0,fl=E.flash>0?E.flash/.45:0,bd=E.bleed>0?(.55+.3*Math.sin(t*5)):0,au=bubT>0?Math.min(1,bubT*3):0;
    const o=bl.toFixed(2)+'|'+dk+'|'+sk+'|'+fl.toFixed(2)+'|'+E.fcol+'|'+bd.toFixed(2)+'|'+au.toFixed(2);
    if(o!==sigO){sigO=o;ovBl.style.opacity=bl;ovDk.style.opacity=dk;ovSk.style.opacity=sk;ovFl.style.opacity=fl;ovFl.style.setProperty('--kc',E.fcol);ovBd.style.opacity=bd;ovAu.style.opacity=au;}
  }
  function resetView(){sigF=sigT=sigO='';if(cv){cv.style.filter='';cv.style.transform='';}for(const e of[ovBl,ovDk,ovSk,ovFl,ovBd,ovAu])e.style.opacity=0;lv={arm:0,leg:0,jump:0,sickOn:false,blur:0,dark:0,trip:null};}

  /* ================= Körper-Figur in der Anzeige ================= */
  G.css(`
#khOv{position:fixed;inset:0;pointer-events:none;display:none}
body.kh-on #khOv{display:block}
body.kh-on{background:#000}
#khOv i{position:absolute;inset:0;opacity:0;transition:opacity .15s}
#khOv .sk{background:radial-gradient(ellipse at center,rgba(130,210,70,.10) 30%,rgba(70,150,30,.42));animation:khSk 3s ease-in-out infinite alternate}
@keyframes khSk{from{filter:hue-rotate(0)}to{filter:hue-rotate(25deg)}}
#khOv .dk{background:#000;transition:opacity .4s}
#khOv .bd{background:radial-gradient(ellipse at center,rgba(0,0,0,0) 55%,rgba(200,0,10,.55) 92%,rgba(150,0,0,.85));transition:none}
#khOv em.au{position:absolute;left:50%;top:22%;transform:translateX(-50%);opacity:0;background:#fff;color:#1a1a1a;font:900 26px system-ui,sans-serif;padding:6px 16px;border:3px solid #111;border-radius:18px;font-style:normal}
#khOv em.au::after{content:'';position:absolute;left:46%;bottom:-12px;border:8px solid transparent;border-top-color:#111}
body.touch #khOv em.au{font-size:18px;padding:3px 10px;top:18%}
#khOv .bl{background:#000;display:flex;align-items:center;justify-content:center;transition:opacity .25s}
#khOv .bl b{color:#8a8a8a;font:700 22px system-ui,sans-serif;letter-spacing:.04em}
#khOv .fl{background:radial-gradient(ellipse at center,rgba(0,0,0,0) 52%,var(--kc,#ffd23a) 135%);transition:none}
#khBody{position:absolute;left:12px;top:132px;display:none;gap:8px;align-items:flex-start;background:rgba(16,14,20,.78);border:2px solid #0b0f0c;border-radius:12px;padding:7px 9px;color:#fff;font:600 13px system-ui,sans-serif;pointer-events:none}
body.kh-on #khBody{display:flex}
#khBody .fig{position:relative;width:46px;height:86px;flex:none}
#khBody .fig i{position:absolute;display:block;border:2px solid #0b0f0c;border-radius:3px;background:#e9e4d8;transition:background .2s}
#khBody .fig i.p4{border-color:#bbb}
#khBody .fig .k{left:14px;top:0;width:14px;height:14px;border-radius:4px}
#khBody .fig .a1{left:0;top:17px;width:6px;height:26px}#khBody .fig .a2{left:36px;top:17px;width:6px;height:26px}
#khBody .fig .b{left:10px;top:17px;width:22px;height:26px}
#khBody .fig .l1{left:10px;top:46px;width:8px;height:26px}#khBody .fig .l2{left:24px;top:46px;width:8px;height:26px}
#khBody .fig .f1{left:6px;top:74px;width:12px;height:6px}#khBody .fig .f2{left:24px;top:74px;width:12px;height:6px}
#khBody .fig i.hit{animation:khHit .5s}
@keyframes khHit{0%,100%{transform:none}30%{transform:scale(1.35)}}
#khBody .ef{display:flex;flex-direction:column;gap:2px;min-width:118px;max-width:170px}
#khBody .ef b{font:800 12px system-ui,sans-serif;color:#ffd23a;letter-spacing:.03em}
#khBody .ef span{display:block;font-size:12.5px;line-height:15px;white-space:nowrap}
#khBody .ef span u{text-decoration:none;display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:5px;border:1px solid #000;vertical-align:0}
#khBody .ef em{font-style:normal;opacity:.65;font-size:11.5px}
body.touch #khBody{left:6px;top:62px;padding:4px 6px;gap:5px;font-size:11px;border-radius:10px}
body.touch #khBody .fig{transform:scale(.72);transform-origin:0 0;width:34px;height:62px}
body.touch #khBody .ef{min-width:92px;max-width:128px}
body.touch #khBody .ef span{font-size:10.5px;line-height:12.5px}
body.touch #khBody .ef b{font-size:10.5px}
`);
  const box=G.hud('<div id="khBody"><div class="fig"><i class="k"></i><i class="a1"></i><i class="a2"></i><i class="b"></i><i class="l1"></i><i class="l2"></i><i class="f1"></i><i class="f2"></i></div><div class="ef"></div></div>');
  const FIGP=[['.k'],['.a1','.a2'],['.b'],['.l1','.l2'],['.f1','.f2']];
  let sigB='',sigE='',lastBp=[0,0,0,0,0];
  function effLines(bp){const o=[],s=t=>Math.ceil(t);
    if(E.blind>0)o.push(['Nichts sehen',s(E.blind),SCOL[3]]);
    if(lv.dark>0)o.push(['Halb dunkel '+lv.dark+' %','',SCOL[4]]);
    if(E.bleed>0)o.push(['Bluten',s(E.bleed),SCOL[3]]);
    if(E.dizzy>0)o.push(['Schwindelig '+ROM[E.dizzyLv||1],s(E.dizzy),SCOL[2]]);
    if(lv.blur>0)o.push(['Unscharf '+lv.blur+' %','',SCOL[2]]);
    if(bp[2]===4)o.push(['Übel (bis du heilst)','',SCOL[4]]);else if(E.sick>0)o.push(['Übel',s(E.sick),SCOL[1]]);
    if(E.noEat>0)o.push(['Nichts essen',s(E.noEat),SCOL[3]]);
    if(E.unfit>0)o.push(['Arme unfähig',s(E.unfit),SCOL[3]]);
    if(lv.arm)o.push(['Armlähmung '+ROM[lv.arm],'',SCOL[Math.min(4,bp[1])]]);
    if(lv.leg)o.push(['Langsamkeit '+ROM[lv.leg],E.slowT>0&&E.slowLv===lv.leg?s(E.slowT):'',SCOL[Math.max(1,Math.min(4,Math.max(bp[3],bp[4])))]]);
    if(lv.jump)o.push([lv.jump>=9?'Nicht springen':'Sprunglähmung '+ROM[lv.jump],E.jumpT>0?s(E.jumpT):'',SCOL[Math.max(1,Math.min(4,Math.max(bp[3],bp[4])))]]);
    if(lv.trip)o.push(['Stolpern '+Math.round(lv.trip[1]*100)+' %','',SCOL[Math.min(4,bp[3])]]);
    if(E.fall>0)o.push(['Hingefallen',s(E.fall),SCOL[3]]);
    if(E.trip>0)o.push(['Gestolpert',s(E.trip),SCOL[2]]);
    return o;}
  /* Anzeige auffrischen (zehnmal pro Sekunde reicht) */
  function hud(bp){bp=bp||[0,0,0,0,0];
    const sb=bp.join('');if(sb!==sigB){
      for(let p=0;p<5;p++)for(const q of FIGP[p]){const el=box.querySelector(q);if(!el)continue;el.style.background=SCOL[bp[p]|0];el.classList.toggle('p4',bp[p]===4);
        if((bp[p]|0)>(lastBp[p]|0)){el.classList.remove('hit');void el.offsetWidth;el.classList.add('hit');}}
      sigB=sb;lastBp=bp.slice();}
    const L=effLines(bp),mx=G.touch?6:8;let h='<b>KÖRPER</b>';
    if(!L.length)h+='<span><em>Alles heil</em></span>';
    else{for(const l of L.slice(0,mx))h+='<span><u style="background:'+l[2]+'"></u>'+l[0]+(l[1]!==''?' <em>'+l[1]+' s</em>':'')+'</span>';if(L.length>mx)h+='<span><em>und '+(L.length-mx)+' mehr</em></span>';}
    if(h!==sigE){sigE=h;box.querySelector('.ef').innerHTML=h;}
  }

  /* ================= An und aus ================= */
  let on=false;
  function show(v){v=!!v;if(v===on)return;on=v;document.body.classList.toggle('kh-on',on);if(!on){clear();resetView();sigB='';sigE='';lastBp=[0,0,0,0,0];
    try{if(P.sit&&P.sit.h===1.05)P.sit=null;}catch(e){}}else{sigB='';hud([0,0,0,0,0]);}}
  /* Sicherheit: wenn das Spiel nicht mehr läuft, ist alles aus (zum Beispiel nach Weltwechsel) */
  let seen=0;
  HOOK.update.push(()=>{if(!on)return;seen++;if(seen>30&&api.alive&&!api.alive()){show(false);}});
  HOOK.world.push(()=>{if(on)show(false);});
  HOOK.death.push(()=>{if(on)show(false);});

  /* Für Text im Spiel */
  const stageName=lv=>STAGE[lv|0];
  const hitText=(p,lv)=>PARTS[p].name+': '+STAGE[lv];

  /* Hinweis: defineProperties statt Object.assign, damit die get/set (on, lv, quick) echt bleiben */
  Object.defineProperties(api,Object.getOwnPropertyDescriptors({CFG,PARTS,STAGE,SCOL,ROM,TAB,E,DK,spec,pickPart,dmg,hit,recover,bleedHost,stopBleedHost,lahmOf,armMul,apply,aua,stumble,eat,bandage,clear,canEat,tick,hud,show,profile,stageName,hitText,
    get on(){return on;},get lv(){return lv;},get prof(){return prof;},get quick(){return quick;},set quick(v){quick=!!v;},alive:null,el:box,ov}));
  G.shared.koerper=api;
});
