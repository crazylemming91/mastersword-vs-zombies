/* Hardcore-Welt: Magie, Pfeiltasche bis Lv5, neue Bögen, Münzen von starken Zombies, Fallschaden (hc22).
   Wunschblatt von teejay vom 22.12. (Fotos 19070 und 19069, Abschrift /mnt/project-files/wuensche-teejay-22-12/WUENSCHE.md).
   Gilt nur in der Hardcore-Welt (mods/hcwelt.js). Die Abenteuer-Magie (mods/magie.js) bleibt, wie sie ist.
   1. Zauberstab und Magie-Balken liegen in einer zufälligen Truhe (pro Lauf neu ausgelost: Truhen T1 bis T5 oder eine Beute-Stelle der großen Karte).
      Ohne Fund keine Magie. Im gemeinsamen Lauf lost der Gastgeber aus; jeder Spieler bekommt dort seinen eigenen Stab.
   2. Der Magie-Balken besteht aus Balkenstücken (Bk): Start 4 Bk. Im Shop (erst nach dem Fund): Lv2 bis Lv5 je +2 Bk (Erfinder).
   3. Aufladen: von allein 0,05 Bk pro Sekunde. Auflader im Shop: 0,1 / 0,2 / 0,3 / 0,4 / 0,5 (Erfinder). Stab-Treffer laden ein bisschen (Vorschlag).
   4. Zauber (Kosten: Erfinder): Feuerkreis 2 Bk, Meteor 5 Bk, Sternenfeuer 3 Bk, Bumb 1 Bk, Heilen 8 Bk (erst ab Lv3 möglich).
   5. Pfeiltasche Lv3 bis Lv5 im Shop (Erfinder). 6. Bögen: Normal 0,8 s, Totes 0,6 s, Zombie 0,3 s, Master 0,28 s (Erfinder); Fundorte und Preise: Vorschlag.
   7. Starke Zombies lassen 100 Münzen fallen (Erfinder), Soldaten-Zombies 30 (Vorschlag). 8. Fallschaden (Vorschlag, Zahlen in CFG.FALL).
   Haken (mit /* hc22 *\/): hcwelt.js (extraAt, shopMore, buyMore, bowPull, QUIVER, Bogen 0,8 s), hcmehr3.js (loot: extraAt), hcmp.js (PERSONAL),
   magie.js (cast, next, Anzeige, Inventar und Stab-Farbe gehen in der Hardcore-Welt hierher). Lauf-Daten: HC.run().hc22.
   Zahlen mit „Erfinder“ sind fest, alle anderen sind Vorschläge (CFG). Für Tests: G.shared.hcmagie */
MVZ.mod('hcmagie',function(G){
  'use strict';
  const {HOOK,P,M}=G,SH=G.shared,HC=SH.hcwelt;
  const err=e=>console.error('Mod-Fehler',e);
  if(!HC){console.error('Mod-Fehler','hcmagie.js braucht hcwelt.js');return;}
  const hyp=Math.hypot,clamp=(v,a,b)=>v<a?a:v>b?b:v,rnd=(a,b)=>a+Math.random()*(b-a),TAU=Math.PI*2;

  /* ================= Werte ================= */
  const CFG={
    BK0:4,                                  // Erfinder: der Balken hat am Anfang 4 Kästchen (Balkenstücke)
    LV:{add:2,price:[0,0,100,200,300,400]}, // Erfinder: Lv2 100 Münzen, Lv3 200, Lv4 300, Lv5 400, jedes Level +2 Bk (Lv5: 12 Bk)
    CHARGE:[.05,.1,.2,.3,.4,.5],            // Erfinder: Aufladen „gerade 0,05“, mit Auflader 0,1 bis 0,5. Lesart: Balkenstücke pro Sekunde (Einheit noch offen)
    CHP:[0,50,150,300,400,500],             // Erfinder: Preise der Auflader
    HIT:.25,                                // Vorschlag: jeder Stab-Treffer lädt 0,25 Bk
    FULL:true,                              // Vorschlag: beim Fund ist der Balken voll
    SPOTS:['chest:T1','chest:T2','chest:T3','chest:T4','chest:T5',   // Vorschlag: hier kann der Stab liegen (pro Lauf eins davon)
      'place:st_haus1','place:st_baeck','place:st_laden','place:st_rathaus','place:st_haus2','place:st_garage','place:st_haus3','place:st_werk','place:st_haus4','place:st_apo',
      'place:mil_kas1','place:mil_kas2','place:mil_kom','place:hof_haus','place:leucht','place:huette'],
    /* Zauber. Kosten und Wirkung mit „Erfinder“, Radius, Pause, Reichweite: Vorschlag */
    SP:{
      feuerkreis:{name:'Feuerkreis',cost:2,cd:1,r:5,burn:20,dps:2,hex:'#ff7a1a',col:[1,.45,.1],
        t:'Ein Kreis aus Feuer um dich herum. Alle Zombies darin brennen 20 Sekunden lang, jede Sekunde 2 Schaden.'},   // Erfinder: 2 Bk, 20 s, −2 pro s
      meteor:{name:'Meteor',cost:5,cd:2,r:6,n:5,dmg:115,dps:1,burn:30,delay:1.1,hex:'#ff5a1a',col:[1,.35,.1],
        t:'Ein Meteor fällt auf den Zielkreis und zerplatzt auf bis zu 5 Zombies: 115 Schaden, danach 30 Sekunden lang 1 pro Sekunde.'},   // Erfinder: 5 Bk, 5 Zombies, −115, −1 pro s für 30 s
      sternen:{name:'Sternenfeuer',cost:3,cd:1.5,r:4.5,n:12,dur:2.4,hr:1.8,dmg:25,aim:.7,hex:'#ffe36a',col:[1,.88,.35],
        t:'Sterne regnen auf den Zielkreis. Jeder Stern macht 25 Schaden. Die meisten Sterne suchen sich einen Zombie.'},   // Vorschlag (Wirkung steht nicht auf dem Blatt). Kosten 3 Bk: Erfinder
      bumb:{name:'Bumb',cost:1,cd:.6,r:6,dmg:30,push:10,hex:'#9fd8ff',col:[.62,.85,1],
        t:'Eine Druckwelle stößt alle Zombies um dich 10 Blöcke weg und macht 30 Schaden.'},   // Erfinder: 1 Bk, 10 Blöcke, −30
      heilen:{name:'Heilen',cost:8,cd:2,hex:'#9be06a',col:[.6,1,.45],
        t:'Alle deine Körperteile werden eine Stufe besser. Braucht 8 Balkenstücke (ab Magie-Level 3).'}},   // Erfinder: 8 Bk, alle Teile eine Stufe. Nur für dich (Vorschlag)
    QP:{3:100,4:200,5:250},                 // Erfinder: Pfeiltasche Lv3 100 Münzen (30 Pfeile), Lv4 200 (35), Lv5 250 (40)
    /* Bögen. Spannzeit: Erfinder. Schaden, Preis, Fundort, Farben: Vorschlag. Normal-Bogen gibt es in Truhe T3 */
    BOWS:{n:{name:'Normal-Bogen',draw:.8,dmg:50,price:0,place:'',wood:[.55,.36,.18],tip:[.55,.36,.18],str:[.93,.93,.9],ic:{w:'#8a5a2c',s:'#e8e8e8',a:'#c9a36a'}},
          t:{name:'Totes-Bogen',draw:.6,dmg:55,price:150,place:'huette',where:'Berghütte in den Schneebergen',wood:[.86,.84,.76],tip:[.25,.22,.22],str:[.7,.7,.72],ic:{w:'#ddd6c4',s:'#9a9a9e',a:'#3a3434'}},
          z:{name:'Zombie-Bogen',draw:.3,dmg:60,price:300,place:'mil_kas2',where:'Waffenkiste im Militärlager',wood:[.36,.6,.3],tip:[.8,.12,.1],str:[.85,1,.7],ic:{w:'#5c9a4a',s:'#d8ffb0',a:'#cc2a1c'}},
          m:{name:'Master-Bogen',draw:.28,dmg:70,price:500,place:'leucht',where:'Inselschatz im Leuchtturm',wood:[.95,.78,.25],tip:[.35,.6,1],str:[.7,.9,1],ic:{w:'#f2c63c',s:'#bfe6ff',a:'#4a8ef0'}}},
    BOW_ORDER:['n','t','z','m'],
    BOW_DOUBLE:10,                          // Vorschlag: einen Bogen, den du schon (oder besser) hast, gibt es als 10 Pfeile
    COINS:{stark:100,soldat:30},            // Erfinder: starke Zombies 100 Münzen (erste Ziffer überschrieben, vielleicht 500). Soldaten: Vorschlag
    /* Fallschaden (Vorschlag): ab 3,5 Blöcken Füße eine Stufe, ab 6 Füße und Beine, ab 9 Füße zwei Stufen und Beine.
       Ins Wasser fallen tut nicht weh, Schnee dämpft 2 Blöcke. Fallschaden allein macht nie alle Teile schwarz. */
    FALL:{min:3.5,two:6,three:9,snow:2},
    TOWER:{h:5.25}                          // Vorschlag: auf den Wachturm im Militärlager kannst du klettern (Leiter)
  };
  const IDS=['feuerkreis','meteor','sternen','bumb','heilen'];   // Reihenfolge wie auf dem Blatt

  /* ================= Daten ================= */
  const R=()=>HC.run();
  const DEF={mc:'',has:0,lv:1,ch:0,bk:0,sel:'feuerkreis',bow:'',got:{},casts:0,falls:0,coins:0};
  function X(){const r=R();let h=r.hc22;if(!h||typeof h!=='object')h=r.hc22={};for(const k in DEF)if(!(k in h))h[k]=typeof DEF[k]==='object'?{}:DEF[k];
    if(!h.mc)h.mc=pickSpot();if(!CFG.SP[h.sel])h.sel='feuerkreis';h.lv=clamp(h.lv|0,1,5);h.ch=clamp(h.ch|0,0,CFG.CHARGE.length-1);return h;}
  function pickSpot(){const L=CFG.SPOTS.filter(s=>{const [k,id]=s.split(':');if(k==='chest')return HC.CHESTS.some(c=>c.id===id);const m3=SH.hcmehr3;return !!(m3&&m3.PL&&m3.PL[id]&&m3.PL[id].loot);});
    return L.length?L[Math.floor(Math.random()*L.length)]:'chest:T3';}
  const inW=()=>{try{return HC.inWorld();}catch(e){return false;}};
  const Mg=()=>SH.magie||null;
  const hasStab=()=>{try{return !!R().wp.stab;}catch(e){return false;}};
  const maxBk=()=>CFG.BK0+CFG.LV.add*(X().lv-1);
  const rate=()=>CFG.CHARGE[X().ch]||CFG.CHARGE[0];
  const say=t=>{try{G.toast(t);}catch(e){}};
  const beep=(...a)=>{try{G.beep(...a);}catch(e){}};
  const fmt=v=>String(Math.round(v*100)/100).replace('.',',');
  const K=()=>SH.koerper||null;
  const cds={};let warnT=0;

  /* ================= Mehrspieler ================= */
  const mp=()=>SH.mp||null;
  const isHost=()=>{try{const m=mp();return !!(m&&m.isHost&&m.isHost());}catch(e){return false;}};
  const isGuest=()=>{try{const m=mp();return !!(m&&m.isGuest&&m.isGuest());}catch(e){return false;}};
  function net(msg){try{const m=mp();if(m&&m.role&&m.send)m.send('hc22m',msg);}catch(e){err(e);}}
  /* Gastgeber lost die Truhe aus (Kanal 'hc22s'); Gäste nehmen seine, solange sie bei ihm in der Hardcore-Welt sind */
  let hostMc='',hostMcT=-99;
  (G.mpStates=G.mpStates||[]).push({ch:'hc22s',every:2,min:.5,get(){return inW()?{mc:X().mc}:null;},set(v){if(v&&typeof v.mc==='string'&&v.mc.length<40){hostMc=v.mc;hostMcT=G.time;}}});
  const mcNow=()=>isGuest()&&hostMc&&G.time-hostMcT<8?hostMc:X().mc;

  /* ================= 1. Fund: Zauberstab und Magie-Balken ================= */
  function giveWand(){const r=R(),h=X();r.wp.stab=true;h.has=1;if(CFG.FULL)h.bk=maxBk();
    try{HC.applyHot('stab');r.sel='stab';}catch(e){err(e);}
    try{G.banner('Zauberstab gefunden!');}catch(e){}beep(660,.12,'triangle',.05);setTimeout(()=>beep(880,.12,'triangle',.05),120);setTimeout(()=>beep(1320,.25,'triangle',.05),240);
    HC.later(2.4,()=>{if(inW())say('Zauberstab und Magie-Balken! '+(G.touch?'Tipp auf Zaubern, mit Wechseln suchst du den Zauber aus.':'Taste K zaubert, Taste Z wechselt den Zauber.')+' Im Shop machst du die Magie stärker.');});
    G.save&&G.save();}
  /* Haken aus hcwelt.js (Truhe) und hcmehr3.js (Beute-Stelle): gibt Stab oder Bogen dazu. true = es gab etwas */
  function extraAt(kind,id){
    if(!inW())return false;const h=X();let gave=false;
    if(!h.has&&mcNow()===kind+':'+id){giveWand();gave=true;}
    if(kind==='place')for(const t of CFG.BOW_ORDER){const b=CFG.BOWS[t];if(b.place!==id||h.got[id])continue;h.got[id]=1;const m=giveBow(t,true);HC.later(gave?5:2.4,()=>say(m));gave=true;}
    return gave;}

  /* ================= 2. und 3. Balken, Level, Aufladen ================= */
  function addBk(n){const h=X();h.bk=clamp(h.bk+n,0,maxBk());}
  function lvUp(){const r=R(),h=X();if(!h.has)return false;if(h.lv>=5)return false;const p=CFG.LV.price[h.lv+1];if(r.coins<p)return false;
    r.coins-=p;h.lv++;say('Magie Lv'+h.lv+'! Dein Balken hat jetzt '+maxBk()+' Balkenstücke.'+(h.lv===3?' Jetzt kannst du Heilen.':''));G.save&&G.save();return true;}
  function chUp(){const r=R(),h=X();if(!h.has)return false;if(h.ch>=CFG.CHARGE.length-1)return false;const p=CFG.CHP[h.ch+1];if(r.coins<p)return false;
    r.coins-=p;h.ch++;say('Auflader Stufe '+h.ch+': Dein Balken lädt jetzt '+fmt(rate())+' Balkenstücke pro Sekunde.');G.save&&G.save();return true;}

  /* ================= 4. Zauber ================= */
  function why(id){
    if(G.state!=='play')return 'x';
    if(!inW())return 'x';
    if(!hasStab())return X().has?'Dein Zauberstab liegt im Rucksack. Hol ihn dir zurück!':'Du hast noch keinen Zauberstab. Er liegt irgendwo in einer Truhe.';
    const s=CFG.SP[id];if(!s)return 'x';
    if(s.cost>maxBk())return s.name+' braucht '+s.cost+' Balkenstücke. Kauf im Shop Magie-Level '+(1+Math.ceil((s.cost-CFG.BK0)/CFG.LV.add))+'.';
    if(cds[id]>0)return s.name+' ist gleich wieder bereit.';
    if(X().bk+1e-6<s.cost)return 'Zu wenig Magie für '+s.name+' ('+s.cost+' Balkenstücke). Dein Balken lädt sich langsam auf.';
    if(id==='heilen'&&!R().bp.some(v=>v>0))return 'Du bist ganz heil.';
    return '';}
  function cast(id){
    id=id||X().sel;const w=why(id);
    if(w){if(w!=='x'&&G.time>warnT){say(w);warnT=G.time+1.2;try{G.SND.no();}catch(e){}}return false;}
    const s=CFG.SP[id],h=X(),mg=Mg();
    try{if(mg){mg.holdStab();mg.anim('zauber');}}catch(e){}P.swing=P.swing||.0001;P.atkCd=Math.max(P.atkCd||0,.3);
    h.bk-=s.cost;cds[id]=s.cd;h.casts++;
    try{SPELL[id]();}catch(e){err(e);}
    return true;}
  function next(dir){const h=X();let i=IDS.indexOf(h.sel);i=(i<0?0:i+(dir||1)+IDS.length)%IDS.length;h.sel=IDS[i];
    const s=CFG.SP[h.sel];say(s.name+' · '+s.cost+(s.cost===1?' Balkenstück':' Balkenstücke')+(s.cost>maxBk()?' (ab Magie-Level 3)':''));beep(700+i*90,.07,'triangle',.04,120);return h.sel;}
  function select(id){if(!CFG.SP[id])return false;X().sel=id;return true;}
  const alive=z=>z&&!z.dead&&!(z.dying>0);
  const near=(x,z,r)=>{const mg=Mg();if(mg&&mg.zombiesNear)return mg.zombiesNear(x,z,r);const o=[];for(const q of G.zombies)if(alive(q)&&HC.isHc(q)){const d=hyp(q.x-x,q.z-z);if(d<=r)o.push([q,d]);}return o;};
  const gy=(x,z)=>{try{return Math.max(0,G.groundAt(x,z)||0);}catch(e){return 0;}};
  const r2=v=>Math.round(v*100)/100;
  /* Treffer: über hcwelt.js (zählt als dein Treffer; im Mehrspieler schickt mp.js ihn an den Gastgeber) */
  function zap(z,d,w){if(!alive(z)||!(d>0))return;z._hc22M=1;try{HC.hitZ(z,d,w,false,w==='sonne');}catch(e){err(e);}finally{z._hc22M=0;}}
  /* Brennen: jede Sekunde Schaden (Feuerkreis, Meteor). Gleicher Zauber auf denselben Zombie: Zeit fängt neu an */
  const dots=[];
  function addDot(z,dps,t,k){const o=dots.find(d=>d.z===z&&d.k===k);if(o){o.n=Math.round(t);return;}dots.push({z,dps,n:Math.round(t),acc:0,k});}   // n: so viele Sekunden-Treffer noch
  const vis=new Map();   // brennende Zombies (nur Bild), auch für Zauber von Mitspielern
  const burnVis=(z,t)=>{vis.set(z,Math.max(vis.get(z)||0,G.time+t));};
  function aimPt(){const mg=Mg();if(mg&&mg.aimPoint){try{return mg.aimPoint('meteor');}catch(e){}}const x=P.x+Math.sin(P.yaw)*8,z=P.z-Math.cos(P.yaw)*8;return{x,z,y:gy(x,z)};}
  const fx=[];const addFx=f=>{fx.push(f);if(fx.length>40)fx.shift();return f;};
  const SPELL={
    feuerkreis(){const s=CFG.SP.feuerkreis,x=P.x,z=P.z;
      for(const [q] of near(x,z,s.r)){addDot(q,s.dps,s.burn,'fk');burnVis(q,s.burn);}
      addFx({k:'fk',x,z,y:gy(x,z),r:s.r,t:0});net({s:'fk',a:[r2(x),r2(z),s.r]});
      beep(220,.4,'sawtooth',.05,260);try{G.noise(.4,.05,700);}catch(e){}},
    meteor(){const s=CFG.SP.meteor,t=aimPt();
      addFx({k:'met',x:t.x,z:t.z,y:t.y,r:s.r,t:0,mine:true});net({s:'met',a:[r2(t.x),r2(t.z),s.r]});beep(160,1,'sawtooth',.04,-100);},
    sternen(){const s=CFG.SP.sternen,t=aimPt();
      addFx({k:'st',x:t.x,z:t.z,y:t.y,r:s.r,t:0,i:0,mine:true,stars:[]});net({s:'st',a:[r2(t.x),r2(t.z),s.r]});beep(1300,.3,'triangle',.04,400);},
    bumb(){const s=CFG.SP.bumb,x=P.x,z=P.z;
      for(const [q] of near(x,z,s.r)){zap(q,s.dmg,'stick');if(!isGuest())push(q,x,z);}
      if(isGuest())net({s:'bp',a:[r2(x),r2(z),s.r]});   // der Gastgeber schubst seine Zombies
      addFx({k:'bu',x,z,y:gy(x,z),r:s.r,t:0});net({s:'bu',a:[r2(x),r2(z),s.r]});
      try{G.noise(.35,.08,500);}catch(e){}beep(140,.3,'sine',.07,-60);try{if(SH.feel&&SH.feel.kick)SH.feel.kick(.25);}catch(e){}},
    heilen(){const r=R(),k=K();for(let p=0;p<5;p++)if(r.bp[p]>0){r.bp[p]--;}
      try{if(k&&k.bandage)k.bandage();}catch(e){}
      try{G.floatText(P.x,P.y+2,P.z,'Heilen: alle Teile 1 Stufe besser','gain');}catch(e){}
      try{const mg=Mg();if(mg&&mg.addFx)mg.addFx({k:'heal',x:P.x,z:P.z,y:gy(P.x,P.z),r:3,t:0});}catch(e){}
      net({s:'he',a:[r2(P.x),r2(P.z)]});beep(660,.18,'sine',.05,300);setTimeout(()=>beep(990,.25,'sine',.04,200),120);}
  };
  /* 10 Blöcke weg: Rückstoß des Kerns klingt mit 8 pro Sekunde ab. Anfangs-Tempo = Blöcke × 7,5 (bei 60 Bildern pro Sekunde etwa 10 Blöcke) */
  function push(q,x,z){const dx=q.x-x,dz=q.z-z,l=hyp(dx,dz)||1,v=CFG.SP.bumb.push*7.5;q.kx=dx/l*v;q.kz=dz/l*v;q.recoil=.3;q.rx=dx/l;q.rz=dz/l;}
  function meteorHit(f){const s=CFG.SP.meteor;
    const L=near(f.x,f.z,s.r).sort((a,b)=>a[1]-b[1]).slice(0,s.n);f.tg=L.map(([q])=>[q.x,(q.y||0)+1,q.z]);
    for(const [q] of L){zap(q,s.dmg,'sonne');if(alive(q)){addDot(q,s.dps,s.burn,'met');burnVis(q,s.burn);}}
    return L.length;}
  function starFall(f,mine){const s=CFG.SP.sternen;let x,z;
    const L=mine?near(f.x,f.z,s.r):[];
    if(L.length&&Math.random()<s.aim){const q=L[Math.floor(Math.random()*L.length)][0];x=q.x+rnd(-.3,.3);z=q.z+rnd(-.3,.3);}
    else{const a=Math.random()*TAU,d=Math.sqrt(Math.random())*f.r;x=f.x+Math.cos(a)*d;z=f.z+Math.sin(a)*d;}
    f.stars.push({x,z,y:gy(x,z),t:0,mine});}
  function starLand(st){const s=CFG.SP.sternen;G.puff(st.x,st.y+.4,st.z,[1,.9,.5],6);
    if(st.mine)for(const [q] of near(st.x,st.z,s.hr))zap(q,s.dmg,'hand');beep(1500+Math.random()*500,.08,'triangle',.025,-400);}
  /* Effekte von Mitspielern */
  const chans=G.mpChans=G.mpChans||{};
  chans.hc22m=(m)=>{try{if(!m||!m.s||!inW())return;const a=m.a||[];
    if(m.s==='fk'){addFx({k:'fk',x:a[0],z:a[1],y:gy(a[0],a[1]),r:a[2]||5,t:0});for(const [q] of near(a[0],a[1],a[2]||5))burnVis(q,CFG.SP.feuerkreis.burn);}
    else if(m.s==='met')addFx({k:'met',x:a[0],z:a[1],y:gy(a[0],a[1]),r:a[2]||6,t:0});
    else if(m.s==='st')addFx({k:'st',x:a[0],z:a[1],y:gy(a[0],a[1]),r:a[2]||4.5,t:0,i:0,stars:[]});
    else if(m.s==='bu')addFx({k:'bu',x:a[0],z:a[1],y:gy(a[0],a[1]),r:a[2]||6,t:0});
    else if(m.s==='bp'){if(!isGuest())for(const [q] of near(a[0],a[1],a[2]||6))push(q,a[0],a[1]);}
    else if(m.s==='he'){const mg=Mg();if(mg&&mg.addFx)mg.addFx({k:'heal',x:a[0],z:a[1],y:gy(a[0],a[1]),r:3,t:0});}
  }catch(e){err(e);}};

  /* ================= 6. Bögen ================= */
  const rank=t=>CFG.BOW_ORDER.indexOf(t||'n');
  const bowT=()=>{const t=X().bow;return CFG.BOWS[t]?t:'n';};
  const bow=()=>CFG.BOWS[bowT()];
  function giveBow(t,found){const r=R(),h=X(),b=CFG.BOWS[t];if(!b)return '';
    if(r.wp.bogen&&rank(bowT())>=rank(t)){const cap=HC.CFG.QUIVER[r.quiver]||0;if(cap)r.arrows=Math.min(cap,r.arrows+CFG.BOW_DOUBLE);
      return 'Hier lag ein '+b.name+'. Deiner ist so gut oder besser'+(cap?', darum nimmst du nur '+CFG.BOW_DOUBLE+' Pfeile mit.':'.');}
    r.wp.bogen=true;h.bow=t;if(r.quiver<1){r.quiver=1;r.arrows=Math.max(r.arrows,HC.CFG.QUIVER[1]);}
    try{const m3=SH.hcmehr3;if(m3&&m3.H){const hm=m3.H();hm.dur.bogen=m3.durMax('bogen');hm.durW.bogen=0;}}catch(e){}   // neuer Bogen: Haltbarkeit voll
    try{HC.applyHot('bogen');r.sel='bogen';if(G.resetSig)G.resetSig();}catch(e){err(e);}
    try{G.banner(b.name+'!');}catch(e){}beep(520,.12,'triangle',.05);setTimeout(()=>beep(780,.2,'triangle',.05),120);
    G.save&&G.save();
    return (found?'Du hast einen '+b.name+' gefunden! ':'Du hast jetzt den '+b.name+'. ')+'Er spannt in '+fmt(b.draw)+' Sekunden.';}
  /* Werte des Hardcore-Bogens kommen vom aktuellen Bogen (hcwelt.js liest CFG.WP.bogen) */
  {const W=HC.CFG.WP.bogen;try{Object.defineProperty(W,'draw',{get:()=>bow().draw,configurable:true});Object.defineProperty(W,'dmg',{get:()=>bow().dmg,configurable:true});
    Object.defineProperty(W,'name',{get:()=>bow().name,configurable:true});}catch(e){err(e);}}
  const BOW_ICON=['..www...','.w...s..','w....s..','w..aas..','w....s..','w....s..','.w...s..','..www...'];
  function bowTool(){const t=G.TOOLS&&G.TOOLS.hcw_bogen;if(!t||t._hc22)return;t._hc22=true;
    t.icon=()=>{const k=inW()?bowT():'n';return G.sprite('hc22_bow_'+k,BOW_ICON,CFG.BOWS[k].ic);};
    try{Object.defineProperty(t,'name',{get:()=>bow().name,configurable:true});}catch(e){}
    t.dmg=()=>bow().dmg;
    t.hand=(mesh,m)=>{try{const b=bow(),pull=.04+clamp(HC.bowPull||0,0,1)*.22,c=b.wood,q=M.mul(m,M.mul(M.tr(0,.35,0),M.rx(1.35)));
      mesh.box(q,-.02,-.42,-.02,.02,.42,.02,c);mesh.box(q,-.022,.36,-.022,.022,.44,.13,b.tip);mesh.box(q,-.022,-.44,-.022,.022,-.36,.13,b.tip);
      if(bowT()!=='n')mesh.box(q,-.03,-.06,-.03,.03,.06,.03,b.tip);   // Griff in der Farbe der Spitzen
      if(bowT()==='m'){const g=.75+.25*Math.sin(G.time*5);mesh.box(q,-.035,-.035,.02,.035,.035,.07,[b.tip[0]*g,b.tip[1]*g,b.tip[2]]);}
      mesh.box(q,-.004,-.4,.11+pull,.004,.4,.12+pull,b.str);
      if(R().arrows>0)mesh.box(q,-.012,-.012,-.4+pull,.012,.012,.12+pull+.02,[.85,.78,.62]);}catch(e){}};
    if(G.resetSig)G.resetSig();}
  bowTool();

  /* ================= 5. und 6. Shop (Haken in hcwelt.js) ================= */
  function shopMore(row,r){let h='';const x=X();
    if(r.quiver>=2&&r.quiver<5){const n=r.quiver+1;h+=row('hc22q','Pfeiltasche Lv'+n,HC.CFG.QUIVER[n]+' Pfeile passen hinein (jetzt '+HC.CFG.QUIVER[r.quiver]+'). Sie ist gleich voll.',CFG.QP[n]);}
    if(r.wp.bogen){const i=rank(bowT());if(i<CFG.BOW_ORDER.length-1){const t=CFG.BOW_ORDER[i+1],b=CFG.BOWS[t];
      h+=row('hc22b',b.name,'Spannt in '+fmt(b.draw)+' s (deiner: '+fmt(bow().draw)+' s), '+b.dmg+' Schaden. Liegt auch irgendwo: '+b.where+'.',b.price);}}
    if(!x.has)h+=row('hc22x','Magie','Finde erst den Zauberstab. Er liegt in einer Truhe. Welche? Das ist jedes Mal anders.','?',true);
    else{if(x.lv<5)h+=row('hc22l','Magie Lv'+(x.lv+1),'+'+CFG.LV.add+' Balkenstücke (dann '+(maxBk()+CFG.LV.add)+')'+(x.lv+1===3?'. Dann kannst du Heilen.':'.'),CFG.LV.price[x.lv+1]);
      if(x.ch<CFG.CHARGE.length-1)h+=row('hc22c','Auflader Stufe '+(x.ch+1),'Lädt '+fmt(CFG.CHARGE[x.ch+1])+' Balkenstücke pro Sekunde (jetzt '+fmt(rate())+').',CFG.CHP[x.ch+1]);}
    return h;}
  function buyMore(k,r){if(!/^hc22/.test(k))return undefined;
    if(k==='hc22q'){const n=r.quiver+1,p=CFG.QP[n];if(r.quiver<2||r.quiver>=5||r.coins<p)return false;r.coins-=p;r.quiver=n;r.arrows=HC.CFG.QUIVER[n];say('Pfeiltasche Lv'+n+': '+r.arrows+' Pfeile!');return true;}
    if(k==='hc22b'){if(!r.wp.bogen)return false;const i=rank(bowT());if(i>=CFG.BOW_ORDER.length-1)return false;const t=CFG.BOW_ORDER[i+1],b=CFG.BOWS[t];if(r.coins<b.price)return false;
      r.coins-=b.price;say(giveBow(t,false));return true;}
    if(k==='hc22l')return lvUp();
    if(k==='hc22c')return chUp();
    return false;}
  HC.extraAt=extraAt;HC.shopMore=shopMore;HC.buyMore=buyMore;

  /* ================= 7. Münzen von starken Zombies ================= */
  HOOK.kill.push(z=>{try{
    if(!inW()||!HC.isHc(z)||z.net)return;const k=z.t&&z.t.k,sun=z._hcW==='sonne'&&!z._hc22M;
    let n=0;if(k==='HCS')n=CFG.COINS.stark;else if(k==='HCM')n=CFG.COINS.soldat;
    else if(k==='HCH'&&z._hcW==='sonne'&&z._hc22M){const ks=HC.CFG.ZK.find(q=>q.key==='HCH');n=ks&&ks.coins||0;}   // Hosen-Zombie im Feuer der Magie: seine 5 Münzen trotzdem
    if(n>0&&!sun){HC.dropCoins(z.x,z.z,n);X().coins+=n;}
  }catch(e){err(e);}});
  /* brennender Zombie stirbt am Brennen: der Treffer kam von dir (für die Münzen oben) */

  /* ================= 8. Fallschaden und Wachturm ================= */
  const TW=()=>{try{return SH.hcorte&&SH.hcorte.TOWER;}catch(e){return null;}};
  const onTower=(x,z)=>{const T=TW();return !!T&&x>T.x0-.3&&x<T.x1+.3&&z>T.z0-.3&&z<T.z1+.3;};
  G.GROUNDX.push((x,z,y)=>{if(!inW()||!onTower(x,z)||!(y>=CFG.TOWER.h-.6))return -99;return CFG.TOWER.h;});
  let peak=null,lx=0,ly=0,lz=0;
  function fallTick(){
    if(!inW()||G.state!=='play'){peak=null;return;}
    if(peak!==null&&(hyp(P.x-lx,P.z-lz)>3||P.y-ly>2.5))peak=null;   // weggebeamt (Truhe, Tod, Test): zählt nicht
    lx=P.x;ly=P.y;lz=P.z;
    if(!P.ground){peak=peak===null?P.y:Math.max(peak,P.y);return;}
    if(peak===null)return;let h=peak-P.y;peak=null;
    if(P.inWater||G.tileAt(P.x,P.z)==='W')return;
    if(HC.inSnow&&HC.inSnow(P.x,P.z))h-=CFG.FALL.snow;
    fallHurt(h);}
  function fallHurt(h){const F=CFG.FALL;if(!(h>=F.min))return 0;
    const L=h>=F.three?[4,4,3]:h>=F.two?[4,3]:[4];const r=R();let n=0;
    for(const p of L){if(r.bp[p]>=4)continue;const after=r.bp.map((v,i)=>i===p?v+1:v);if(after.every(v=>v>=4))continue;   // Fallen allein macht nie alle Teile schwarz
      HC.bodyHit(null,{part:p,noPush:true});n++;}
    if(n){X().falls++;say(h>=F.two?'Autsch! Das war tief. Deine Füße und Beine tun weh.':'Autsch! Du bist zu tief gesprungen. Deine Füße tun weh.');}
    return n;}
  const TI={up:null,down:null};
  HOOK.interact.push(w=>{if(w!==HC.idx)return null;
    TI.up={id:'hc22-up',x:-99,z:-99,r:-1,txt:'Rechtsklick: Auf den Wachturm klettern',tt:'Antippen: Auf den Wachturm klettern',use(){climb(true);}};
    TI.down={id:'hc22-down',x:-99,z:-99,r:-1,txt:'Rechtsklick: Leiter runterklettern',tt:'Antippen: Leiter runterklettern',use(){climb(false);}};
    return [TI.up,TI.down];});
  function climb(up){const T=TW();if(!T)return false;const lzz=T.z0+3;
    if(up){P.x=T.x1-.8;P.z=lzz;P.y=CFG.TOWER.h;P.vy=0;P.ground=true;peak=null;lx=P.x;lz=P.z;ly=P.y;say('Oben auf dem Wachturm! Von hier siehst du weit. Spring nicht runter, das tut weh. Nimm die Leiter.');}
    else{P.x=T.x1+.7;P.z=lzz;P.y=0;P.vy=0;peak=null;lx=P.x;lz=P.z;ly=0;}
    beep(400,.08,'square',.03);return true;}
  function towerIt(){const T=TW();if(!T||!TI.up)return;const lzz=T.z0+3,top=P.y>CFG.TOWER.h-.8;
    if(!top){TI.up.x=T.x1+.6;TI.up.z=lzz;TI.up.r=1.8;TI.down.r=-1;TI.down.x=-99;}
    else{TI.down.x=T.x1-.6;TI.down.z=lzz;TI.down.r=1.2;TI.up.r=-1;TI.up.x=-99;}}

  /* ================= Jedes Bild ================= */
  let aim=null,aimT=0,hcmgCls=null;
  function stabWrap(){const t=G.TOOLS&&G.TOOLS.hcw_stab;if(!t||t._hc22)return;t._hc22=true;const ou=t.use;
    t.use=function(){const mg=Mg(),d=mg?mg.data():null,h0=d?d.hits:0;const res=ou.apply(this,arguments);try{if(inW()&&d&&d.hits>h0)addBk(CFG.HIT*(d.hits-h0));}catch(e){}return res;};}
  HOOK.update.push(dt=>{try{
    for(const k in cds)if(cds[k]>0)cds[k]=Math.max(0,cds[k]-dt);
    {const w=inW();if(w!==hcmgCls){hcmgCls=w;document.body.classList.toggle('hcmg',w);}}
    if(!inW()){dots.length=0;return;}
    const mg=Mg();if(mg&&mg.CFG&&mg.CFG.HC&&mg.CFG.HC.chest)mg.CFG.HC.chest=null;   // der alte Stab in Truhe T3 (magie.js) gilt nicht mehr
    stabWrap();bowTool();
    const h=X();
    if(G.state==='play'&&hasStab())h.bk=Math.min(maxBk(),h.bk+rate()*dt);
    if(h.bk>maxBk())h.bk=maxBk();
    /* Brennen */
    for(let i=dots.length-1;i>=0;i--){const d=dots[i];if(!alive(d.z)){dots.splice(i,1);continue;}d.acc+=dt;
      while(d.acc>=1-1e-6&&d.n>0){d.acc-=1;d.n--;zap(d.z,d.dps,'sonne');}if(d.n<=0||!alive(d.z))dots.splice(i,1);}
    for(const [z,t] of vis){if(G.time>t||!alive(z)){vis.delete(z);continue;}
      if(Math.random()<dt*10){const s=(z.t&&z.t.size)||1;G.parts.push({x:z.x+rnd(-.3,.3)*s,y:(z.y||0)+rnd(.3,1.9)*s,z:z.z+rnd(-.3,.3)*s,vx:0,vy:rnd(1.5,3),vz:0,life:.45,c:[1,.4+Math.random()*.45,.08],s:.1});}}
    /* Effekte */
    for(let i=fx.length-1;i>=0;i--){const f=fx[i];f.t+=dt;
      if(f.k==='met'){const D=CFG.SP.meteor.delay;if(f.t>=D&&!f.done){f.done=true;
          if(f.mine)meteorHit(f);
          try{if(mg&&mg.addFx)mg.addFx({k:'boom',x:f.x,z:f.z,y:f.y,r:f.r,t:0,big:true,col:CFG.SP.meteor.col});}catch(e){}
          G.puff(f.x,f.y+1,f.z,[1,.45,.1],16);G.puff(f.x,f.y+.5,f.z,[.35,.3,.28],10);try{G.noise(.8,.09,300);}catch(e){}beep(70,.6,'sawtooth',.07,-30);
          if(f.mine)try{if(SH.feel&&SH.feel.kick)SH.feel.kick(.5);}catch(e){}}
        if(f.t>=D+.5)fx.splice(i,1);continue;}
      if(f.k==='st'){const s=CFG.SP.sternen,every=s.dur/s.n;while(f.i<s.n&&f.t>=f.i*every){f.i++;starFall(f,!!f.mine);}
        for(let j=f.stars.length-1;j>=0;j--){const st=f.stars[j];st.t+=dt;if(st.t>=.45&&!st.done){st.done=true;starLand(st);}if(st.t>.75)f.stars.splice(j,1);}
        if(f.i>=s.n&&!f.stars.length)fx.splice(i,1);continue;}
      const life=f.k==='fk'?1.4:f.k==='bu'?.6:.5;if(f.t>=life)fx.splice(i,1);}
    if(G.state!=='play')return;
    fallTick();towerIt();
    /* Zielkreis (alle 0,1 s) */
    aimT-=dt;if(aimT<=0){aimT=.1;aim=null;if(hasStab()&&G.sel==='hcw_stab'){const id=h.sel,s=CFG.SP[id];
      if(id==='meteor'||id==='sternen'){const t=aimPt();aim={id,x:t.x,z:t.z,y:t.y,r:s.r};}else if(s.r)aim={id,me:true,r:s.r};}}
  }catch(e){err(e);}});
  HOOK.world.push(()=>{fx.length=0;dots.length=0;vis.clear();peak=null;aim=null;});

  /* ================= Zeichnen ================= */
  HOOK.render.push((dyn,dynT)=>{try{
    if(!inW()||!dynT)return;const t=G.time,mg=Mg(),ring=mg&&mg.ring;if(!ring)return;
    if(aim){const s=CFG.SP[aim.id],lo=X().bk<s.cost||cds[aim.id]>0||s.cost>maxBk(),col=lo?[.6,.6,.65]:s.col,al=.45+.15*Math.sin(t*6);
      const x=aim.me?P.x:aim.x,z=aim.me?P.z:aim.z,y=(aim.me?gy(P.x,P.z):aim.y)+.05;ring(dynT,x,y,z,aim.r,col,al);ring(dynT,x,y,z,aim.r*.5,col,al*.6,12,.05);}
    for(const f of fx){
      if(f.k==='fk'){const k=f.t/1.4,al=1-k,r=f.r*Math.min(1,f.t/.25);ring(dynT,f.x,f.y+.06,f.z,r,[1,.4,.08],.8*al);
        const n=22;for(let i=0;i<n;i++){const a=i/n*TAU+f.t*.8,x=f.x+Math.cos(a)*r,z=f.z+Math.sin(a)*r,hgt=(.8+.6*Math.abs(Math.sin(t*9+i*1.7)))*al;
          dyn.box(null,x-.12,f.y,z-.12,x+.12,f.y+hgt*.6,z+.12,[1,.55,.12]);dynT.box(null,x-.2,f.y,z-.2,x+.2,f.y+hgt,z+.2,[1,.35+.3*((i*7)%3)/2,.05],.55*al);}}
      else if(f.k==='met'){const D=CFG.SP.meteor.delay,k=clamp(f.t/D,0,1);
        if(!f.done){const y=f.y+28*(1-k),x=f.x-7*(1-k),z=f.z+3*(1-k),s=.9;
          dyn.box(M.mul(M.tr(x,y+s,z),M.mul(M.ry(t*3),M.rx(t*2))),-s,-s,-s,s,s,s,[.32,.2,.14]);
          dyn.box(M.mul(M.tr(x,y+s,z),M.mul(M.ry(-t*2),M.rz(t*3))),-s*.7,-s*.7,-s*.7,s*.7,s*.7,s*.7,[.9,.35,.08]);
          dynT.box(null,x-s*1.7,y-s*.6,z-s*1.7,x+s*1.7,y+s*2.6,z+s*1.7,[1,.5,.1],.4);dynT.box(null,x-s*1.25,y,z-s*1.25,x+s*1.25,y+s*2.1,z+s*1.25,[1,.85,.3],.35);   // Glut um den Stein
          for(let i=1;i<=4;i++){const q=i*.09,tx=x+7*q,ty=y+28*q,tz=z-3*q,w=s*(1.1-i*.2);dynT.box(null,tx-w,ty,tz-w,tx+w,ty+w*2,tz+w,[1,.5+i*.1,.15],.45-i*.08);}
          ring(dynT,f.x,f.y+.06,f.z,f.r,[1,.2,.1],.35+.3*Math.sin(t*14));ring(dynT,f.x,f.y+.06,f.z,f.r*k,[1,.5,.1],.5,16);}
        else if(f.tg){const k2=clamp((f.t-D)/.35,0,1);for(const p of f.tg){const x=f.x+(p[0]-f.x)*k2,z=f.z+(p[2]-f.z)*k2,y=f.y+1+Math.sin(k2*Math.PI)*2.2;
          dyn.box(null,x-.25,y-.25,z-.25,x+.25,y+.25,z+.25,[1,.5,.12]);dynT.box(null,x-.45,y-.45,z-.45,x+.45,y+.45,z+.45,[1,.3,.05],.45*(1-k2*.5));}}}
      else if(f.k==='st'){ring(dynT,f.x,f.y+.06,f.z,f.r,[1,.88,.35],.25+.15*Math.sin(t*10));
        for(const st of f.stars){const k=clamp(st.t/.45,0,1);
          if(k<1){const y=st.y+14*(1-k),x=st.x+4*(1-k),z=st.z-2*(1-k),m=M.mul(M.tr(x,y,z),M.mul(M.ry(t*8),M.rz(.785)));
            dyn.box(m,-.22,-.22,-.06,.22,.22,.06,[1,.95,.6]);dyn.box(m,-.06,-.06,-.22,.06,.06,.22,[1,.8,.3]);
            for(let i=1;i<=3;i++){const q=i*.06,tx=x+4*q,ty=y+14*q,tz=z-2*q,w=.16-i*.03;dynT.box(null,tx-w,ty-w,tz-w,tx+w,ty+w,tz+w,[.75,.55,1],.5-i*.1);}}
          else{const k2=(st.t-.45)/.3,al=1-k2,r=.4+k2*1.6;ring(dynT,st.x,st.y+.08,st.z,r,[1,.9,.5],.7*al,10,.06);
            dynT.box(null,st.x-.12,st.y,st.z-.12,st.x+.12,st.y+1.6*al,st.z+.12,[1,.95,.7],.6*al);}}}
      else if(f.k==='bu'){const k=f.t/.6,al=1-k;ring(dynT,f.x,f.y+.3,f.z,f.r*Math.min(1,k*1.6),[.7,.9,1],.8*al);ring(dynT,f.x,f.y+.9,f.z,f.r*Math.min(1,k*1.3)*.8,[1,1,1],.5*al,20,.06);
        dynT.box(null,f.x-.5,f.y,f.z-.5,f.x+.5,f.y+2.2*al,f.z+.5,[.75,.9,1],.35*al);}
    }
  }catch(e){err(e);}});

  /* ================= Anzeige: Balkenstücke (über magie.js, Handy-Knöpfe von dort) ================= */
  G.css(`
#hcmgBar{display:none;margin-top:3px;font-size:11px;color:#fff;text-shadow:0 1px 0 #000,1px 0 0 #000,-1px 0 0 #000,0 -1px 0 #000}
body.mg-on.hcmg #hcmgBar{display:block}body.hcmg #mgBar{display:none!important}
#hcmgBar .bks{display:flex;gap:2px;margin-top:1px}
#hcmgBar .bks i{flex:1;height:11px;background:#0c1630;border:2px solid #000;position:relative;overflow:hidden}
#hcmgBar .bks i b{position:absolute;inset:0 auto 0 0;background:linear-gradient(#b48cff,#6a3fd0)}
#hcmgBar.lo .bks i b{background:#5a4a80}
body.touch #hcmgBar{font-size:8px}body.touch #hcmgBar .bks i{height:8px;border-width:1px}
#hcmgBar span{color:#e2d6ff;font-weight:700}
/* Handy: in der Hardcore-Welt liegt rechts oben die Hardcore-Tafel. Zaubern und Wechseln darum mittig rechts über der Leiste (nicht in der Lauf-Zone) */
body.touch.hcw-on #touch #tMg{right:178px;bottom:100px}body.touch.hcw-on #touch #tMgW{right:244px;bottom:108px}
`);
  const barEl=document.createElement('div');barEl.id='hcmgBar';barEl.innerHTML='<span></span><div class="bks"></div>';
  try{const w=document.getElementById('who');if(w)w.appendChild(barEl);}catch(e){}
  let sig='';
  function hud(st,tb){
    const on=inW()&&hasStab();
    if(!on)return false;
    const h=X(),mx=maxBk(),id=h.sel,s=CFG.SP[id],lo=h.bk+1e-6<s.cost||cds[id]>0||s.cost>mx;
    const sg=Math.floor(h.bk*10)+'|'+mx+'|'+id+'|'+(lo?1:0)+'|'+h.lv;
    if(sg!==sig){sig=sg;barEl.firstChild.textContent='Magie Lv'+h.lv+' · '+fmt(Math.floor(h.bk*10)/10)+' / '+mx+' Bk';
      const b=barEl.lastChild;if(b.children.length!==mx)b.innerHTML='<i><b></b></i>'.repeat(mx);
      [...b.children].forEach((e,i)=>{e.firstChild.style.width=Math.round(clamp(h.bk-i,0,1)*100)+'%';});
      barEl.classList.toggle('lo',lo);
      if(tb){tb.innerHTML='Zau-<br>bern<small>'+G.esc(s.name)+' '+s.cost+'</small>';tb.classList.toggle('lo',lo);}}
    if(G.sel==='hcw_stab')st.push(s.name+' · '+s.cost+' Bk'+(s.cost>mx?' · ab Magie-Level 3':'')+(G.touch?'':' · K zaubern, Z wechseln'));
    return true;}
  const gemCol=()=>{const s=CFG.SP[X().sel],g=.75+.25*Math.sin(G.time*4),lo=X().bk<s.cost;const c=s.col;return lo?[c[0]*.45+.2,c[1]*.45+.2,c[2]*.45+.25]:[Math.min(1,c[0]*g+.15),Math.min(1,c[1]*g+.15),Math.min(1,c[2]*g+.15)];};
  /* Inventar-Reiter „Magie“ in der Hardcore-Welt */
  function tabHtml(){const h=X(),r=R();let o=G.grp('Magie in der Hardcore-Welt');
    if(!h.has)return o+G.row(false,G.swt('#6a3fd0'),'Noch kein Zauberstab','Zauberstab und Magie-Balken liegen in einer Truhe. In welcher, ist jedes Mal anders. Such sie!','');
    o+=G.row(true,G.swt('#6a3fd0'),'Magie Lv'+h.lv+' von 5','Balken: '+maxBk()+' Balkenstücke (Bk). Er lädt '+fmt(rate())+' Bk pro Sekunde. Mit dem Stab schlagen lädt ein bisschen. Mehr Level und Auflader gibt es im Shop.'+(hasStab()?'':' Dein Stab liegt gerade im Rucksack.'),'');
    o+=G.row(false,'','So geht es',(G.touch?'Tipp auf Zaubern. Mit Wechseln suchst du den Zauber aus.':'Taste K zaubert, Taste Z wechselt den Zauber.')+' Der Kreis am Boden zeigt, wo es trifft. Freunde verletzt du nie.','');
    o+=G.grp('Zauber');
    for(const k of IDS){const s=CFG.SP[k],sel=h.sel===k,ok=s.cost<=maxBk();
      o+=G.row(sel,G.swt(s.hex),s.name+' · '+s.cost+' Bk',s.t+(ok?'':' Noch gesperrt: kauf Magie-Level 3.'),'<span class="acts">'+G.act(sel?'Gewählt':'Wählen','hcm:sel:'+k,sel)+'</span>');}
    void r;return o;}
  HOOK.shopAct.push((k,a)=>{if(k!=='hcm')return false;if(a[1]==='sel'&&select(a[2]))try{G.SND.buy();}catch(e){}sig='';return true;});

  HOOK.start.push(()=>{peak=null;sig='';fx.length=0;dots.length=0;vis.clear();stabWrap();bowTool();});

  /* ================= Erfolge ================= */
  if(G.achDef){
    G.achDef('hc22_stab','Hardcore-Zauberer','Finde den Zauberstab in der Hardcore-Welt',()=>{try{return !!X().has;}catch(e){return false;}},2);
    G.achDef('hc22_master','Meisterschütze','Hol dir den Master-Bogen in der Hardcore-Welt',()=>{try{return X().bow==='m';}catch(e){return false;}},3);
  }

  /* ================= Für Tests und andere Mods ================= */
  G.shared.hcmagie={CFG,IDS,on:true,data:X,cast,next,select,why,maxBk,rate,addBk,lvUp,chUp,giveWand,giveBow,extraAt,shopMore,buyMore,fallHurt,climb,hud,tabHtml,gemCol,
    meteorHit,push,pickSpot,mcNow,bow,bowT,
    get fx(){return fx;},get dots(){return dots;},get aim(){return aim;},get cds(){return cds;},resetCd(){for(const k in cds)cds[k]=0;},
    get hostMc(){return hostMc;}};
});
