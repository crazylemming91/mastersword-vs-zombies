/* Zombie-Hardcore, Teil 1: Körper-Treffer (Wunsch des Erfinders, WUENSCHE.md Abschnitt 7, Fotos 17876 und 17877 vom 9.12.).
   Name zhardcore.js, weil es in modes.js schon einen Modus „Zombie-Hardcore“ (stärkere Zombies, ein Leben) gibt. Der bleibt, wie er ist.
   Dieser Teil ist nur die Technik der Körper-Treffer: Körperteil auswählen, Effektstufen Gelb, Orange, Rot, Schwarz, Erholung,
   die Effekte auf dem eigenen Gerät (schwindelig, nichts sehen, unscharf, übel, Bauch halten, nichts essen, Armlähmung, Langsamkeit,
   Sprunglähmung, hinfallen, nicht gehen) und die kleine Körper-Figur in der Anzeige.
   Die Körper-Treffer gelten NUR im Spiel „Zombie-Hardcore: Das Rostwerk“ (mods/zhardcore2.js). Das normale Spiel bleibt, wie es ist.
   Zahlen des Erfinders stehen mit „Erfinder“ dabei, alle anderen sind Vorschläge. Für Tests und Teil 2: G.shared.koerper (ganz unten). */
MVZ.mod('zhardcore',function(G){
  'use strict';
  const {HOOK,P}=G,SH=G.shared;
  const err=e=>console.error('Mod-Fehler',e);

  /* ================= Werte ================= */
  const PARTS=[{id:'kopf',name:'Kopf'},{id:'arme',name:'Arme'},{id:'bauch',name:'Bauch'},{id:'beine',name:'Beine'},{id:'fuesse',name:'Füße'}];
  const STAGE=['heil','Gelb','Orange','Rot','Schwarz'];
  const SCOL=['#e9e4d8','#ffd23a','#ff8a1e','#e0302a','#151515'];
  const ROM=['','I','II','III','IV','V'];
  const CFG={
    DMG:[8,11],                         // Erfinder: Zombies machen 8 bis 11 Schaden an Körperteilen
    /* Stufe je Treffer am selben Teil: 1. Treffer Gelb, 2. Orange, 3. Rot, ab dem 4. Schwarz (Vorschlag) */
    STEP:1,
    /* Lähmungs-Stärke je Stufe I, II, III, V. Erfinder (Foto 17876): „alle Effekte bei I machen 50 Prozent aus“. II, III, V: Vorschlag */
    LAEHM:{1:.5,2:.6,3:.7,4:.75,5:.8},
    ARM:[0,1,2,3,5],                    // Erfinder: Arme Gelb Armlähmung I, Orange II, Rot III, Schwarz V
    LEG:[0,1,2,3,5],                    // Erfinder: Beine Gelb Langsamkeit I, Orange II, Rot III, Schwarz V
    JUMP:[0,0,0,1,2],                   // Erfinder (Foto 17876): Beine Rot dazu Sprunglähmung I, Schwarz dazu Sprunglähmung II
    JUMPL:{1:.5,2:.6},                  // Sprunglähmung I 50 % niedriger (Erfinder-Regel für Stufe I), II 60 % (Vorschlag)
    /* Kopf (Erfinder). Wie lange „unscharf“ dauert, steht nicht auf dem Blatt: [Prozent, Sekunden], Sekunden Vorschlag */
    HEAD:[null,{dizzy:3,blind:1},{dizzy:10,blur:[25,10]},{blind:5,blur:[50,10]},{dizzy:15,blind:5,blur:[85,12]}],
    /* Bauch (Erfinder). sick:-1 heißt dauerhaft übel (solange der Bauch schwarz ist) */
    BELLY:[null,{sick:5},{sick:10,hold:3},{sick:15,noEat:5,blur:[10,11]},{sick:-1,blur:[15,15],noEat:20}],
    /* Füße (Erfinder): Gelb nichts, Orange Langsamkeit I für 5 s, Rot hinfallen, Schwarz nicht gehen und nicht springen.
       Dauer fürs Hinfallen 1,5 s und fürs Nicht-Gehen 4 s: Vorschlag (damit es nicht unfair wird) */
    FEET:[null,{},{slow:5},{fall:1.5},{stuck:4}],
    WEIGHT:[15,25,25,20,15],            // Vorschlag: wie oft welches Teil getroffen wird (Kopf, Arme, Bauch, Beine, Füße)
    REC:[15,20,25],                     // Vorschlag: so viele Sekunden ohne Treffer an einem Teil, dann eine Stufe besser (leicht, mittel, schwer)
    BELLY_STAY:true,                    // Vorschlag: schwarzer Bauch wird nicht von allein besser, nur Essen, Verband oder Station hilft
    EAT:{heal:15,belly:1,cut:.5},       // Vorschlag: Essen heilt 15, Bauch eine Stufe besser, Bauch-Effekte nur noch halb so lang
    BANDAGE:{heal:10,all:1,cut:.5},     // Vorschlag: Verband heilt 10, jedes Teil eine Stufe besser, alle Effekte halb so lang
    STATION:{heal:50},                  // Vorschlag: Verbands-Station heilt 50 und macht alle Teile wieder heil
    BLURPX:12,                          // Vorschlag: 100 % unscharf = 12 Pixel Unschärfe (bei 1280 breit, am Handy weniger)
    QUICK:.1                            // Test-Schalter: alle Zeiten mal 0,1
  };
  const DK=t=>{try{return SH.diff?SH.diff.k(t):t[0];}catch(e){return t[0];}};
  const api={};
  let quick=false;
  const Q=()=>quick?CFG.QUICK:1;

  /* ================= Rechnen (Gastgeber) ================= */
  function pickPart(r){r=r==null?Math.random():r;const w=CFG.WEIGHT,sum=w.reduce((a,b)=>a+b,0);let x=r*sum;for(let i=0;i<w.length;i++){x-=w[i];if(x<0)return i;}return w.length-1;}
  const dmg=()=>CFG.DMG[0]+Math.floor(Math.random()*(CFG.DMG[1]-CFG.DMG[0]+1));
  /* Treffer an Teil p: Stufe steigt, Erholungs-Uhr startet neu. Gibt die neue Stufe zurück */
  function hit(bp,rc,p){bp[p]=Math.min(4,(bp[p]||0)+CFG.STEP);if(rc)rc[p]=0;return bp[p];}
  /* Erholung über Zeit. Gibt die Teile zurück, die besser geworden sind */
  function recover(bp,rc,dt){const out=[],T=DK(CFG.REC)*Q();
    for(let p=0;p<5;p++){if(!(bp[p]>0)){rc[p]=0;continue;}if(p===2&&bp[p]===4&&CFG.BELLY_STAY){rc[p]=0;continue;}
      rc[p]=(rc[p]||0)+dt;if(rc[p]>=T){rc[p]=0;bp[p]--;out.push(p);}}
    return out;}
  const armMul=bp=>1-(CFG.LAEHM[CFG.ARM[bp[1]|0]]||0);

  /* ================= Effekte auf dem eigenen Gerät ================= */
  const E={dizzy:0,blind:0,sick:0,hold:0,noEat:0,slow:0,fall:0,stuck:0,blur:[],flash:0,fcol:SCOL[1]};
  function apply(p,lv){const spec=(p===0?CFG.HEAD:p===2?CFG.BELLY:p===4?CFG.FEET:null);
    E.flash=.45;E.fcol=SCOL[lv]||SCOL[1];
    if(!spec||!spec[lv])return;const s=spec[lv],q=Q();
    for(const k of['dizzy','blind','sick','hold','noEat','slow','fall','stuck'])if(s[k]>0)E[k]=Math.max(E[k],s[k]*q);
    if(s.blur){E.blur=E.blur.filter(b=>b[2]!==p);E.blur.push([s.blur[0],s.blur[1]*q,p]);}
    if(s.fall){fallAt={x:P.x,z:P.z};}
  }
  let fallAt=null;
  function eat(){const c=CFG.EAT.cut;E.sick*=c;E.hold=0;E.blur=E.blur.filter(b=>b[2]!==2);}
  function bandage(){const c=CFG.BANDAGE.cut;for(const k of['dizzy','blind','sick','hold','noEat','slow','fall','stuck'])E[k]*=c;E.blur.forEach(b=>b[1]*=c);}
  function clear(){for(const k of['dizzy','blind','sick','hold','noEat','slow','fall','stuck','flash'])E[k]=0;E.blur=[];fallAt=null;try{if(P.sit&&P.sit.h===1.05)P.sit=null;}catch(e){}}
  const canEat=()=>!(E.noEat>0);

  /* Pro Bild, solange das Spiel läuft. bp = Stufen der 5 Teile (vom Gastgeber). Setzt MOD und P */
  let lv={arm:0,leg:0,jump:0,sickOn:false,blur:0};
  function tick(dt,bp){
    bp=bp||[0,0,0,0,0];
    for(const k of['dizzy','blind','sick','hold','noEat','slow','fall','stuck','flash'])if(E[k]>0)E[k]=Math.max(0,E[k]-dt);
    for(const b of E.blur)b[1]-=dt;E.blur=E.blur.filter(b=>b[1]>0);
    const M=G.MOD;
    const arm=CFG.ARM[bp[1]|0]||0,leg=Math.max(CFG.LEG[bp[3]|0]||0,E.slow>0?1:0),jump=CFG.JUMP[bp[3]|0]||0;
    if(arm)M.atkSpeed*=1-CFG.LAEHM[arm];
    if(leg)M.pSpeed*=1-CFG.LAEHM[leg];
    /* Sprunglähmung: Sprunghöhe geht mit dem Quadrat der Geschwindigkeit */
    if(jump&&!P.ground&&P.vy>0){const v0=(G.S&&G.S.books&&G.S.books[1])?8.1:6.6,vm=v0*Math.sqrt(1-CFG.JUMPL[jump]);if(P.vy>vm)P.vy=vm;}
    if(E.stuck>0||E.fall>0){P.root=Math.max(P.root||0,Math.min(.25,Math.max(E.stuck,E.fall)));try{G.keys.Space=false;}catch(e){}}
    if(E.fall>0&&fallAt){P.sit={x:fallAt.x,z:fallAt.z,h:1.05};}else if(fallAt&&!(E.fall>0)){fallAt=null;if(P.sit&&P.sit.h===1.05)P.sit=null;}
    if(E.hold>0)P.atkCd=Math.max(P.atkCd||0,.12);
    /* Schwindelig: Blick wandert ein wenig (nur in der Ich-Sicht) */
    if(E.dizzy>0&&!(G.CAMK&&G.CAMK.mv!=null))P.yaw+=Math.sin(G.time*1.9)*.55*dt;
    const sickOn=E.sick>0||(bp[2]===4);
    let blur=0;for(const b of E.blur)blur=Math.max(blur,b[0]);
    lv={arm,leg,jump,sickOn,blur};
    draw();
  }

  /* ================= Bild: Unschärfe, Blende, Tönung, Wackeln ================= */
  const cv=document.getElementById('gl');
  const ov=document.createElement('div');ov.id='khOv';ov.innerHTML='<i class="sk"></i><i class="bl"><b>Du siehst nichts!</b></i><i class="fl"></i>';
  try{const hud=document.getElementById('hud');document.body.insertBefore(ov,hud||null);}catch(e){document.body.appendChild(ov);}
  const ovSk=ov.children[0],ovBl=ov.children[1],ovFl=ov.children[2];
  let sigF='',sigT='',sigO='';
  function draw(){
    const t=G.time,wd=Math.min(innerWidth||1280,1280)/1280;
    let f='';if(lv.blur>0)f+='blur('+(lv.blur/100*CFG.BLURPX*Math.max(.5,wd)).toFixed(1)+'px) ';
    f=f.trim();if(f!==sigF){sigF=f;if(cv)cv.style.filter=f;}
    let rot=0,tx=0,ty=0,sc=1;
    if(E.dizzy>0){const a=Math.min(1,E.dizzy);rot+=Math.sin(t*2.3)*3.5*a;tx+=Math.sin(t*1.7)*1.2*a;ty+=Math.cos(t*2.9)*.8*a;sc=1.09;}
    if(lv.sickOn){rot+=Math.sin(t*.8)*1.1;tx+=Math.sin(t*1.2)*1.1;sc=Math.max(sc,1.06);}
    if(E.fall>0){const k=Math.min(1,E.fall*3);rot+=-11*k;ty+=6*k;sc=Math.max(sc,1.14);}
    const tr=(rot||tx||ty)?'translate('+tx.toFixed(2)+'%,'+ty.toFixed(2)+'%) rotate('+rot.toFixed(2)+'deg) scale('+sc+')':'';
    if(tr!==sigT){sigT=tr;if(cv)cv.style.transform=tr;}
    const bl=E.blind>0?Math.min(.97,E.blind*4):0,sk=lv.sickOn?.85:0,fl=E.flash>0?E.flash/.45:0;
    const o=bl.toFixed(2)+'|'+sk+'|'+fl.toFixed(2)+'|'+E.fcol;
    if(o!==sigO){sigO=o;ovBl.style.opacity=bl;ovSk.style.opacity=sk;ovFl.style.opacity=fl;ovFl.style.setProperty('--kc',E.fcol);}
  }
  function resetView(){sigF=sigT=sigO='';if(cv){cv.style.filter='';cv.style.transform='';}ovBl.style.opacity=0;ovSk.style.opacity=0;ovFl.style.opacity=0;lv={arm:0,leg:0,jump:0,sickOn:false,blur:0};}

  /* ================= Körper-Figur in der Anzeige ================= */
  G.css(`
#khOv{position:fixed;inset:0;pointer-events:none;display:none}
body.kh-on #khOv{display:block}
body.kh-on{background:#000}
#khOv i{position:absolute;inset:0;opacity:0;transition:opacity .15s}
#khOv .sk{background:radial-gradient(ellipse at center,rgba(130,210,70,.10) 30%,rgba(70,150,30,.42));animation:khSk 3s ease-in-out infinite alternate}
@keyframes khSk{from{filter:hue-rotate(0)}to{filter:hue-rotate(25deg)}}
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
    if(E.dizzy>0)o.push(['Schwindelig',s(E.dizzy),SCOL[2]]);
    if(lv.blur>0)o.push(['Unscharf '+lv.blur+' %','',SCOL[2]]);
    if(bp[2]===4)o.push(['Übel (bis du isst)','',SCOL[4]]);else if(E.sick>0)o.push(['Übel',s(E.sick),SCOL[1]]);
    if(E.hold>0)o.push(['Bauch halten',s(E.hold),SCOL[2]]);
    if(E.noEat>0)o.push(['Nichts essen',s(E.noEat),SCOL[3]]);
    if(lv.arm)o.push(['Armlähmung '+ROM[lv.arm],'',SCOL[Math.min(4,bp[1])]]);
    if(lv.leg)o.push(['Langsamkeit '+ROM[lv.leg],E.slow>0&&!(CFG.LEG[bp[3]|0])?s(E.slow):'',SCOL[Math.max(1,Math.min(4,bp[3]))]]);
    if(lv.jump)o.push(['Sprunglähmung '+ROM[lv.jump],'',SCOL[Math.min(4,bp[3])]]);
    if(E.fall>0)o.push(['Hingefallen',s(E.fall),SCOL[3]]);
    if(E.stuck>0)o.push(['Kann nicht gehen',s(E.stuck),SCOL[4]]);
    return o;}
  /* Anzeige auffrischen (zehnmal pro Sekunde reicht) */
  function hud(bp){bp=bp||[0,0,0,0,0];
    const sb=bp.join('');if(sb!==sigB){
      for(let p=0;p<5;p++)for(const q of FIGP[p]){const el=box.querySelector(q);if(!el)continue;el.style.background=SCOL[bp[p]|0];el.classList.toggle('p4',bp[p]===4);
        if((bp[p]|0)>(lastBp[p]|0)){el.classList.remove('hit');void el.offsetWidth;el.classList.add('hit');}}
      sigB=sb;lastBp=bp.slice();}
    const L=effLines(bp);let h='<b>KÖRPER</b>';
    if(!L.length)h+='<span><em>Alles heil</em></span>';
    else for(const l of L.slice(0,7))h+='<span><u style="background:'+l[2]+'"></u>'+l[0]+(l[1]!==''?' <em>'+l[1]+' s</em>':'')+'</span>';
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
  Object.defineProperties(api,Object.getOwnPropertyDescriptors({CFG,PARTS,STAGE,SCOL,ROM,E,DK,pickPart,dmg,hit,recover,armMul,apply,eat,bandage,clear,canEat,tick,hud,show,stageName,hitText,
    get on(){return on;},get lv(){return lv;},get quick(){return quick;},set quick(v){quick=!!v;},alive:null,el:box,ov}));
  G.shared.koerper=api;
});
