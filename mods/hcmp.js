/* Hardcore-Welt: zusammen spielen und neue Tod-Regeln (Vater, 21.12.: „bau alles ein!“). Gilt nur in der Hardcore-Welt (mods/hcwelt.js).
   1. Gemeinsamer Lauf: Geht der Gastgeber in die Hardcore-Welt, werden die Gäste gefragt, ob sie mitkommen (auch ohne gerettete Prinzessin).
      Dann teilen sich alle einen Lauf: Truhen, Tag und Uhr, Haus (Bretter, Bett), Funk-Kisten, Höhle (Käfig, Treppen, Wache, Boss), Blutmond.
      Der Gastgeber führt (Kanal 'hcmp', Stand), Gäste schicken Wünsche (Kanal 'hcmpw'). Eigene Sachen (Rucksack, Waffen, Balken, Körper,
      Münzen) bleiben bei jedem Spieler. Der eigene Welt-Stand des Gasts wird gemerkt und danach zurückgestellt (G.data('hcmp').stash).
      Schlafen: die Nacht läuft erst schnell, wenn alle im Bett liegen.
   2. Freund retten: Wer in der Letzten Chance kriecht (mods/hcextra.js), kann von einem Mitspieler verbunden werden (antippen, 3 s, kostet ein
      eigenes Pflaster oder einen Verband). Dann stehen alle Körperteile auf Rot. Im Mehrspieler dauert die Letzte Chance 40 s.
   3. Tauschen: Rucksack, „Geben“: Sachen an einen Mitspieler in der Nähe abgeben.
   4. Mehr Spieler, mehr Gefahr: pro zusätzlichem Spieler mehr Zombies und etwas mehr Leben.
   5. Ein-Leben-Modus (am Anfang eines Laufs wählbar, auch allein): Wer stirbt, fängt ganz von vorn an. Abzeichen „Unsterblich“.
   6. Rucksack holen (normaler Modus): Nach dem Tod liegen deine Sachen in einem Rucksack an der Stelle. Du wachst im Haus auf und holst ihn.
      Der Lauf geht weiter, die Rekord-Tafel zählt die Tode.
   Haken: hcwelt.js (api.altDie, api.mpPass), hcextra.js (recHtml), hcmehr1.js (sleepK, chipLines, syncCrateIt), hchoehle.js (caveSynced).
   Alle Zahlen sind Vorschläge (CFG). Für Tests: G.shared.hcmp */
MVZ.mod('hcmp',function(G){
  'use strict';
  const {HOOK,P,M}=G,SH=G.shared,HC=SH.hcwelt;
  const err=e=>console.error('Mod-Fehler',e);
  if(!HC){console.error('Mod-Fehler','hcmp.js braucht hcwelt.js');return;}
  const hyp=Math.hypot,rnd=(a,b)=>a+Math.random()*(b-a);

  /* ================= Werte (alles Vorschlag) ================= */
  const CFG={
    CRAWL_MP:40,                   // Letzte Chance im Mehrspieler: 40 s kriechen (allein 20 s), solange ein Mitspieler lebt
    RESCUE:{t:3,r:3.2,stage:3},    // Freund verbinden: 3 s bei ihm bleiben (höchstens 3,2 Blöcke weg), danach alle Körperteile Rot
    GIVE_R:6,                      // Geben: der Mitspieler muss höchstens 6 Blöcke weg sein
    MORE:{z:.5,hp:.15},            // pro zusätzlichem Spieler: +50 % Zombies, +15 % Leben
    WAKE:{water:50,food:50,stam:50},   // nach dem Umfallen: im Haus aufwachen, Körper heil, Balken halb voll
    ONE_BADGE:5,                   // Abzeichen „Unsterblich“: 5 Tage mit einem Leben
    FRESH:180,                     // die Spielart kann man in den ersten 3 Minuten eines Laufs wechseln (solange du noch nichts gemacht hast)
    STATE:{every:1,min:.25},       // Stand des Gastgebers: bei Änderung höchstens alle 0,25 s, sonst jede Sekunde
    ST_EVERY:2,ST_OLD:6,           // eigener Zustand (am Boden, im Bett): alle 2 s, älter als 6 s zählt nicht
    WISH_T:3                       // so lange wartet ein Wunsch des Gasts auf den Gastgeber
  };

  /* ================= Daten ================= */
  const DDEF={stash:null,best1:0,best1Date:'',saves:0,sacks:0,coopRuns:0};
  let dc=null;
  function D(){const m=G.S.mods;if(dc&&m&&m.hcmp===dc)return dc;dc=G.data('hcmp',DDEF);for(const k in DDEF)if(!(k in dc))dc[k]=DDEF[k];return dc;}
  const R=()=>HC.run();
  const inW=()=>{try{return HC.inWorld();}catch(e){return false;}};
  const HX=()=>SH.hcextra||null;
  const M1=()=>SH.hcmehr1||null;
  const M3=()=>{const m=SH.hcmehr3;return m&&m.netState?m:null;};
  const H3K=['loot','got','parts','boat'];   // Welt-Sachen aus mods/hcmehr3.js, die Gäste ändern können (Beute, Boots-Teile, Boot)
  const MP=()=>SH.mp||null;
  const K=()=>SH.koerper||null;
  const say=t=>{try{G.toast(t);}catch(e){}};
  const beep=(...a)=>{try{G.beep(...a);}catch(e){}};
  const now=()=>performance.now()/1000;
  const online=()=>{try{const m=MP();return !!(m&&m.online());}catch(e){return false;}};
  const isHost=()=>{try{const m=MP();return !!(m&&m.isHost());}catch(e){return false;}};
  const isGuest=()=>{try{const m=MP();return !!(m&&m.isGuest());}catch(e){return false;}};
  const myId=()=>{try{const m=MP();return m?m.myId():0;}catch(e){return 0;}};
  const nameOf=id=>{try{const m=MP();return m?m.nameOf(id):'Mitspieler';}catch(e){return 'Mitspieler';}};
  const send=(ch,d,o)=>{try{const m=MP();if(m&&m.send)return m.send(ch,d,o);}catch(e){err(e);}return false;};
  const today=()=>{const t=new Date();return t.getDate()+'.'+(t.getMonth()+1)+'.'+t.getFullYear();};
  const tage=n=>n+(n===1?' Tag':' Tage');
  /* Mitspieler in der Hardcore-Welt (Gastgeber: Gäste in seiner Welt; Gast: alle anderen in seiner Welt) */
  function mates(){if(!inW()||!online())return[];const L=(G.NET&&G.NET.remotes)||[];return L.filter(r=>r&&r.w===HC.idx);}
  const players=()=>1+mates().length;

  /* ================= Zustand der Mitspieler (am Boden, im Bett) ================= */
  const STAT=new Map();
  let stSig='',stT=0;
  function myStat(){const E=HX(),m1=M1();return{dn:E&&E.crawl>0?1:0,sl:m1&&m1.sleeping?1:0};}
  function statOf(id){const s=STAT.get(id);return s&&now()-s.t<CFG.ST_OLD?s:null;}
  (G.mpChans=G.mpChans||{}).hcmps=(d,from)=>{if(!d||!(from>=0)||from===myId())return;const old=statOf(from);
    STAT.set(from,{dn:!!d.dn,sl:!!d.sl,t:now()});
    if(d.dn&&!(old&&old.dn)&&inW())say(nameOf(from)+' liegt am Boden! Lauf schnell hin und verbinde ihn mit einem Pflaster oder Verband.');};
  function statTick(dt){if(!online()||!inW()){stSig='';return;}const s=myStat(),sig=s.dn+'|'+s.sl;stT-=dt;
    if(sig!==stSig||stT<=0){stSig=sig;stT=CFG.ST_EVERY;send('hcmps',s,{latest:true});}}

  /* ================= 1. Gemeinsamer Lauf ================= */
  /* Was alle teilen (Felder am Lauf von hcwelt.js und hcmehr1.js). Alles andere bleibt bei jedem Spieler. */
  const H1KEYS=['bloodSeen','bloodBox'];
  let coopOn=false,hostLapse=false,lastHost=null,soloSnap=null,hostIn=false,pass=false,inviteLater=false,lastW=-1;
  const pend={ch:{},b:{},cr:{},h3:{}};
  const clone=o=>o==null?o:JSON.parse(JSON.stringify(o));
  function hostGet(){
    if(!inW()||!HC.data().inside)return null;const r=R(),m1=M1();
    const v={d:r.day,t:Math.round(r.t),ch:Object.keys(r.chests),cv:r.cave||{},lp:lapseNow()?1:0};
    if(m1){const h=m1.X();v.b={};for(const id in h.b)v.b[id]=h.b[id].map(x=>Math.round(x));
      v.cr=h.crates.map(c=>[c.k,c.x,c.z,Math.round((c.y||0)*10)/10,c.st]);
      const R0=h.radio;v.rd={day:R0.day,at:Math.round(R0.at||0),done:!!R0.done,msg:R0.msg?{x:R0.msg.x,z:R0.msg.z,where:R0.msg.where,day:R0.msg.day}:null};
      v.bl=H1KEYS.map(k=>h[k]|0);}
    const m3=M3();if(m3){try{v.h3=m3.netState();}catch(e){err(e);}}
    return v;}
  const NS={ch:'hcmp',every:CFG.STATE.every,min:CFG.STATE.min,get:()=>{try{return hostGet();}catch(e){err(e);return null;}},set:(v)=>{try{guestSet(v);}catch(e){err(e);}}};
  (G.mpStates=G.mpStates||[]).push(NS);
  const hostGot=()=>!!(NS.h&&NS.h.got);
  function worldFields(r){const m1=M1(),o={t:r.t,day:r.day,chests:clone(r.chests),cave:clone(r.cave)};
    if(m1){const h=m1.X();o.hm1={b:clone(h.b),crates:clone(h.crates),radio:clone(h.radio)};for(const k of H1KEYS)o.hm1[k]=h[k]|0;}
    const m3=M3();if(m3){try{o.h3=clone(m3.netState());}catch(e){err(e);}}return o;}
  function startCoop(){
    const r=R(),d=D();if(!d.stash){const s=worldFields(r);if(soloSnap){s.t=soloSnap.t;s.day=soloSnap.day;}d.stash=s;}
    coopOn=true;lastHost=null;pend.ch={};pend.b={};pend.cr={};pend.h3={};dayMark=0;d.coopRuns=(d.coopRuns|0)+1;
    say('Gemeinsamer Lauf mit '+nameOf(0)+'! Truhen, Tage und Haus gehören euch zusammen. Deine Sachen bleiben deine.');
    beep(523,.12,'triangle',.05);setTimeout(()=>beep(659,.12,'triangle',.05),120);setTimeout(()=>beep(784,.2,'triangle',.05),240);}
  function restoreStash(quiet){
    const d=D(),s=d.stash;d.stash=null;if(!s)return false;
    try{const r=HC.data().run;if(r){r.t=s.t;r.day=s.day;r.chests=s.chests||{};r.cave=s.cave||{};
      const m1=M1();if(m1&&s.hm1){const h=m1.X();h.b=s.hm1.b||{};h.crates=s.hm1.crates||[];h.radio=s.hm1.radio||h.radio;for(const k of H1KEYS)h[k]=s.hm1[k]|0;m1.X();}
      if(s.h3&&r.hm3&&typeof r.hm3==='object')for(const k in s.h3)r.hm3[k]=clone(s.h3[k]);}}catch(e){err(e);}   // direkt, denn beim Verlassen ist netApply schon aus
    try{const m1=M1();if(m1){if(m1.syncCrateIt)m1.syncCrateIt();if(m1.syncDoor)m1.syncDoor();}}catch(e){}
    if(!quiet&&inW())say('Der gemeinsame Lauf ist zu Ende. Du spielst in deiner eigenen Hardcore-Welt weiter.');
    return true;}
  function endCoop(quiet){if(!coopOn&&!D().stash)return;coopOn=false;hostLapse=false;lastHost=null;dayMark=0;restoreStash(quiet);}
  function guestSet(v){
    if(!v||!inW()||!isGuest()||!HC.data().inside)return;
    if(!coopOn)startCoop();
    else guestWishes();   // eigene Änderungen seit dem letzten Bild zuerst melden, sonst überschreibt sie der Stand
    const r=R(),t=now();
    r.day=v.d|0||r.day;if(Math.abs(r.t-v.t)>3)r.t=+v.t||0;
    const ch={};for(const id of v.ch||[])ch[id]=1;for(const id in pend.ch){if(t-pend.ch[id]<CFG.WISH_T&&!ch[id])ch[id]=1;else delete pend.ch[id];}r.chests=ch;
    r.cave=clone(v.cv)||{};
    const m1=M1();
    if(m1&&v.b){const h=m1.X();
      for(const id in v.b){const p=pend.b[id];if(p&&t-p.t<CFG.WISH_T&&v.b[id].length!==p.n)continue;delete pend.b[id];h.b[id]=v.b[id].slice();}
      /* Kisten: Stand des Gastgebers, eigene Uhren (offen seit) bleiben */
      const old=h.crates,neu=[];
      for(const a of v.cr||[]){const [k,x,z,y,st]=a;const o=old.find(c=>c.k===k&&Math.abs(c.x-x)<.6&&Math.abs(c.z-z)<.6);
        const key=k+'|'+x+'|'+z,pw=pend.cr[key];let s=st,yy=y;if(pw&&t-pw<CFG.WISH_T&&st===1&&o&&o.st===2)s=2;else if(pw&&st!==1)delete pend.cr[key];
        if(s===0&&o&&o.st===1){s=1;yy=0;}else if(s===0&&o&&o.st===0)yy=Math.min(o.y,y+1);
        neu.push({k,x,z,y:yy,st:s,t:o&&o.st===2&&s===2?o.t:r.age});}
      h.crates=neu;
      const RD=h.radio,rd=v.rd;
      if(rd){RD.day=rd.day;RD.at=rd.at;RD.done=rd.done;
        if(rd.msg){if(!RD.msg||RD.msg.day!==rd.msg.day||RD.msg.x!==rd.msg.x||RD.msg.z!==rd.msg.z){RD.msg=Object.assign({},rd.msg,{heard:false});RD.neu=true;if(lastHost)say('Das Funkgerät im Haus piept. Hör mal rein!');}}
        else if(RD.msg){RD.msg=null;RD.neu=false;}}
      if(v.bl)H1KEYS.forEach((k,i)=>{h[k]=v.bl[i]|0;});
      try{if(m1.syncCrateIt)m1.syncCrateIt();}catch(e){}}
    const m3=M3();if(m3&&v.h3){const o=clone(v.h3),mine=m3.netState()||{};
      for(const key in pend.h3){const [k,kk]=key.split('|');if(t-pend.h3[key]<CFG.WISH_T&&o[k]&&mine[k]&&JSON.stringify(o[k][kk])!==JSON.stringify(mine[k][kk]))o[k][kk]=mine[k][kk];else delete pend.h3[key];}
      m3.netApply(o);}
    hostLapse=!!v.lp;lastHost=v;
  }
  /* Gast: eigene Aktionen erkennen (Truhe geöffnet, Brett angenagelt oder abgenommen, Kiste geöffnet) und als Wunsch schicken */
  function guestWishes(){
    if(!coopOn||!lastHost)return;const r=R(),t=now(),hc={};for(const id of lastHost.ch||[])hc[id]=1;
    for(const id in r.chests)if(!hc[id]&&!pend.ch[id]){pend.ch[id]=t;send('hcmpw',{a:'ch',id});}
    const m1=M1();if(!m1||!lastHost.b)return;const h=m1.X();
    for(const id in h.b){const hb=lastHost.b[id];if(!hb)continue;const n=h.b[id].length;const p=pend.b[id];
      if(n!==hb.length&&(!p||p.n!==n||t-p.t>CFG.WISH_T)){pend.b[id]={n,t};send('hcmpw',{a:'b',id,n});}}
    for(const a of lastHost.cr||[]){if(a[4]!==1)continue;const c=h.crates.find(c=>c.k===a[0]&&Math.abs(c.x-a[1])<.6&&Math.abs(c.z-a[2])<.6);
      const key=a[0]+'|'+a[1]+'|'+a[2];if(c&&c.st===2&&!pend.cr[key]){pend.cr[key]=t;send('hcmpw',{a:'cr',k:a[0],x:a[1],z:a[2]});}}
    const m3=M3();if(m3&&lastHost.h3){const mine=m3.netState()||{};
      for(const k of H3K){const a=mine[k]||{},b=lastHost.h3[k]||{};for(const kk in a){const key=k+'|'+kk;if(pend.h3[key]||JSON.stringify(a[kk])===JSON.stringify(b[kk]))continue;
        pend.h3[key]=t;send('hcmpw',{a:'h3',k,kk,v:a[kk]});}}}
  }
  /* Gastgeber: Wünsche der Gäste ausführen. Den Inhalt bekommt, wer öffnet (der Gast hat ihn schon). */
  G.mpChans.hcmpw=(d,from)=>{
    if(!d||!isHost()||!inW())return;const r=R(),m1=M1();
    if(d.a==='ch'&&typeof d.id==='string'&&d.id.length<8){if(!r.chests[d.id]){r.chests[d.id]=1;say(nameOf(from)+' hat Truhe '+d.id+' geöffnet.');}}
    else if(d.a==='b'&&m1){const o=m1.OP[d.id];if(!o)return;const b=m1.X().b[d.id],n=Math.max(0,Math.min(o.max,d.n|0));
      const hp=m1.CFG.BAR.hp;if(n>b.length){while(b.length<n)b.push(hp);}else if(n<b.length)b.length=n;try{if(m1.syncDoor)m1.syncDoor();}catch(e){}}
    else if(d.a==='cr'&&m1){const c=m1.X().crates.find(c=>c.k===d.k&&c.st===1&&Math.abs(c.x-d.x)<.6&&Math.abs(c.z-d.z)<.6);
      if(c){c.st=2;c.t=r.age;try{if(m1.syncCrateIt)m1.syncCrateIt();}catch(e){}say(nameOf(from)+' hat die Kiste geöffnet.');}}
    else if(d.a==='h3'){const m3=M3();if(!m3||H3K.indexOf(d.k)<0||typeof d.kk!=='string'||d.kk.length>24)return;const st=m3.netState()||{},o=Object.assign({},st[d.k]||{});o[d.kk]=d.v;m3.netApply({[d.k]:o});}
    try{if(NS.h)NS.h.push();}catch(e){}
  };
  /* Schlafen: alle in der Welt müssen im Bett liegen */
  function inBed(){const m1=M1();let n=m1&&m1.sleeping?1:0;for(const r of mates()){const s=statOf(r.id);if(s&&s.sl)n++;}return n;}
  function lapseNow(){const m1=M1();if(!m1||!m1.sleeping)return false;const L=mates();if(!L.length)return true;return L.every(r=>{const s=statOf(r.id);return s&&s.sl;});}
  function sleepK(){
    if(!online()||!inW())return null;
    if(coopOn)return{k:hostLapse?1:0,noTime:true};
    if(isHost()&&mates().length)return{k:lapseNow()?1:0};
    return null;}
  /* Einladung: Gastgeber geht hinein, Gäste werden gefragt */
  G.mpEvents=G.mpEvents||{};
  G.mpEvents['hcmp:call']={fn:(d,info)=>{if(info.mine||!isGuest())return;hostIn=!!(d&&d.on);if(!hostIn){pass=false;inviteLater=false;return;}
    if(inW())return;if(G.state==='play')invite();else inviteLater=true;}};
  function mpPass(){return pass&&hostIn&&isGuest();}
  function invite(){inviteLater=false;if(inW()||!hostIn)return;
    open(A=>({title:'Gemeinsam in die Hardcore-Welt?',html:'<p>'+G.esc(nameOf(0))+' geht in die Hardcore-Welt. Kommst du mit?</p>'+
      '<p>Ihr spielt einen gemeinsamen Lauf: gleiche Truhen, gleiche Tage, gleiches Haus. Deine Sachen und dein Körper bleiben deine. Fällt einer um, kann der andere ihn verbinden.</p>',
      foot:A('Mitkommen',()=>{setTimeout(join,0);},{close:true})+A('Hierbleiben',null,{close:true,alt:true})}));}
  function join(){if(!hostIn){say('Der Gastgeber ist gerade nicht in der Hardcore-Welt.');return false;}pass=true;const ok=HC.go();if(!ok)pass=hostIn;return ok;}

  /* ================= 2. Freund retten ================= */
  let resc=null,crawlWas=0;
  const hasAid=()=>{const r=R();return r.items.pflaster>0||r.items.verband>0;};
  function downMates(){return mates().filter(r=>{const s=statOf(r.id);return s&&s.dn;});}
  function startRescue(id){
    if(!inW()||G.state!=='play')return 'Das geht nur in der Hardcore-Welt.';
    const t=mates().find(r=>r.id===id),s=statOf(id);
    if(!t||!s||!s.dn)return nameOf(id)+' braucht gerade keine Hilfe.';
    if(!hasAid()){const m='Du brauchst ein Pflaster oder einen Verband, um '+nameOf(id)+' zu verbinden.';say(m);try{G.SND.no();}catch(e){}return m;}
    const E=HX();if(E&&E.crawl>0)return 'Du liegst selbst am Boden!';
    resc={id,t:CFG.RESCUE.t};say('Du verbindest '+nameOf(id)+'. Bleib kurz bei ihm stehen!');beep(440,.12,'triangle',.04);return '';}
  function rescueTick(dt){
    if(!resc)return;const t=mates().find(r=>r.id===resc.id),s=statOf(resc.id);
    if(!t||!s||!s.dn){resc=null;return;}
    if(hyp(t.x-P.x,t.z-P.z)>CFG.RESCUE.r){say('Abgebrochen. Bleib bei '+nameOf(resc.id)+' stehen, bis er verbunden ist.');resc=null;return;}
    resc.t-=dt;if(resc.t>0)return;
    const r=R(),id=resc.id;resc=null;
    if(!hasAid()){say('Du hast kein Pflaster und keinen Verband mehr.');return;}
    const it=r.items.pflaster>0?'pflaster':'verband';r.items[it]--;
    STAT.set(id,{dn:false,sl:false,t:now()});
    syncEv('hcmp:res',{to:id,it});
    D().saves=(D().saves|0)+1;
    say('Du hast '+nameOf(id)+' mit '+(it==='pflaster'?'einem Pflaster':'einem Verband')+' verbunden! Er steht wieder auf.');beep(660,.12,'triangle',.05);setTimeout(()=>beep(880,.18,'triangle',.05),120);
  }
  G.mpEvents['hcmp:res']={fn:(d,info)=>{if(!d||d.to!==myId()||!inW())return;const E=HX();if(!(E&&E.crawl>0))return;
    const r=R(),k=K(),st=CFG.RESCUE.stage;for(let p=0;p<5;p++){r.bp[p]=Math.min(r.bp[p],st);try{if(k&&k.apply)k.apply(p,r.bp[p]);}catch(e){}}
    try{if(k&&k.bandage)k.bandage();}catch(e){}
    say(nameOf(info.from)+' hat dich verbunden! Du stehst wieder auf. Pass gut auf dich auf.');}};
  function syncEv(n,d,o){try{const m=MP();if(m&&m.syncEvent)return m.syncEvent(n,d,o);}catch(e){err(e);}return false;}
  function crawlTick(){const E=HX();if(!E)return;const c=E.crawl;
    if(c>0&&crawlWas<=0){const help=mates().filter(r=>{const s=statOf(r.id);return !(s&&s.dn);});
      if(help.length&&c<CFG.CRAWL_MP){E.crawl=CFG.CRAWL_MP;say('Du kannst nur noch kriechen! '+help.map(r=>nameOf(r.id)).join(' und ')+' kann dich verbinden. Du hast '+CFG.CRAWL_MP+' s.');}}
    crawlWas=E.crawl;}

  /* ================= 3. Tauschen (Geben) ================= */
  const GOODS=[['apfel','Äpfel','it'],['pflaster','Pflaster','it'],['verband','Verbände','it'],['pfeile','Pfeile','ar'],['coins','Münzen','co'],
    ['holz','Holz','hx'],['stein','Steine','hx'],['kraut','Kräuter','hx'],['schnur','Schnur','hx'],['brat','Bratäpfel','hx'],['fisch','Fische','h2'],['bfisch','Bratfische','h2']];
  const GOOD={};for(const g of GOODS)GOOD[g[0]]=g;
  function bag(w){const r=R();if(w==='hx'){const E=HX();return E?E.X():null;}if(w==='h2'){if(!r.hm2||typeof r.hm2!=='object')return null;return r.hm2;}return null;}
  function have(k){const g=GOOD[k],r=R();if(!g)return 0;if(g[2]==='it')return r.items[k]|0;if(g[2]==='ar')return r.arrows|0;if(g[2]==='co')return r.coins|0;const b=bag(g[2]);return b?(b[k]|0):0;}
  function addGood(k,n){const g=GOOD[k],r=R();if(!g)return 0;
    if(g[2]==='it')r.items[k]=(r.items[k]|0)+n;
    else if(g[2]==='co')r.coins=Math.max(0,(r.coins|0)+n);
    else if(g[2]==='ar'){if(n<0){r.arrows=Math.max(0,r.arrows+n);return n;}const cap=HC.CFG.QUIVER[r.quiver]||0,fit=Math.max(0,Math.min(n,cap-r.arrows));r.arrows+=fit;
      for(let i=0;i<Math.min(30,n-fit);i++)G.dropItem(P.x+rnd(-1,1),P.z+rnd(-1,1),{k:'hcpf'});return fit;}
    else{let b=bag(g[2]);if(!b&&g[2]==='h2'){r.hm2={};b=r.hm2;}if(!b)return 0;b[k]=Math.max(0,(b[k]|0)+n);}
    return n;}
  const goodTxt=(k,n)=>{const g=GOOD[k];if(!g)return n+'';if(n===1){const one={apfel:'Apfel',verband:'Verband',pfeile:'Pfeil',coins:'Münze',stein:'Stein',kraut:'Kraut',brat:'Bratapfel',fisch:'Fisch',bfisch:'Bratfisch'};return '1 '+(one[k]||g[1]);}return n+' '+g[1];};
  function give(to,k,n){
    if(!inW())return 'Das geht nur in der Hardcore-Welt.';
    const t=mates().find(r=>r.id===to);if(!t)return 'Der Mitspieler ist nicht in der Hardcore-Welt.';
    if(hyp(t.x-P.x,t.z-P.z)>CFG.GIVE_R)return 'Geh näher zu '+nameOf(to)+' (höchstens '+CFG.GIVE_R+' Blöcke).';
    n=Math.floor(+n||0);const h=have(k);if(!GOOD[k])return '?';if(n<1||h<1)return 'Davon hast du nichts.';n=Math.min(n,h);
    addGood(k,-n);
    const res=syncEv('hcmp:give',{to,k,n});
    if(res===false){addGood(k,n);return 'Das hat nicht geklappt.';}
    const m='Du hast '+nameOf(to)+' '+goodTxt(k,n)+' gegeben.';say(m);try{G.SND.coin();}catch(e){}return m;}
  G.mpEvents['hcmp:give']={fn:(d,info)=>{if(!d||d.to!==myId()||!GOOD[d.k])return;const n=Math.max(0,Math.min(9999,d.n|0));if(!n)return;
    if(!inW()){say(nameOf(info.from)+' wollte dir etwas geben, aber du bist nicht in der Hardcore-Welt.');return;}
    addGood(d.k,n);say(nameOf(info.from)+' gibt dir '+goodTxt(d.k,n)+'.');try{G.SND.coin();}catch(e){}try{G.floatText(P.x,P.y+1.9,P.z,'+'+goodTxt(d.k,n),'gain');}catch(e){}}};
  let gv={to:-1,k:'',n:1};
  function vGive(A){
    const L=mates();let h='';
    if(!L.length)return{title:'Geben',html:'<p>Hier ist gerade kein Mitspieler.</p>',foot:A('Fertig',null,{close:true})};
    if(!L.some(r=>r.id===gv.to)){let b=null,bd=1e9;for(const r of L){const d=hyp(r.x-P.x,r.z-P.z);if(d<bd){bd=d;b=r;}}gv.to=b.id;}
    h+='<div class="gp">AN WEN?</div><div class="ch">';
    for(const r of L){const d=Math.round(hyp(r.x-P.x,r.z-P.z)),far=d>CFG.GIVE_R;h+=A(nameOf(r.id)+' ('+d+' m)',()=>{gv.to=r.id;},{on:gv.to===r.id,alt:far});}
    h+='</div><div class="gp">WAS?</div><div class="ch">';
    const own=GOODS.filter(g=>have(g[0])>0);
    if(!own.length)h+='<span>Dein Rucksack ist leer.</span>';
    if(!own.some(g=>g[0]===gv.k))gv.k=own.length?own[0][0]:'';
    for(const g of own)h+=A(g[1]+' '+have(g[0]),()=>{gv.k=g[0];gv.n=Math.min(gv.n,have(g[0]))||1;},{on:gv.k===g[0]});
    h+='</div>';
    if(gv.k){const mx=have(gv.k);gv.n=Math.max(1,Math.min(gv.n,mx));
      h+='<div class="gp">WIE VIELE?</div><div class="ch">'+A('−',()=>{gv.n=Math.max(1,gv.n-1);},{dis:gv.n<=1})+'<span class="big">'+gv.n+'</span>'+A('+',()=>{gv.n=Math.min(have(gv.k),gv.n+1);},{dis:gv.n>=mx})+
        A('5',()=>{gv.n=Math.min(5,have(gv.k));})+A('Alle',()=>{gv.n=have(gv.k);})+'</div>';}
    const t=L.find(r=>r.id===gv.to),far=!t||hyp(t.x-P.x,t.z-P.z)>CFG.GIVE_R;
    return{title:'Geben',html:h+(far?'<p><small>Geh näher hin: höchstens '+CFG.GIVE_R+' Blöcke.</small></p>':''),
      foot:A('Geben',()=>give(gv.to,gv.k,gv.n),{dis:!gv.k||far})+A('Fertig',null,{close:true,alt:true})};}
  function openGive(){if(!inW())return false;return open(vGive);}

  /* ================= 4. Mehr Spieler, mehr Gefahr (nur beim Gastgeber, der die Zombies macht) ================= */
  function more(){const n=players(),f=CFG.MORE.z*(n-1);return{n,f,night:Math.round(HC.CFG.NIGHT_MAX*(1+f)),forest:Math.round(HC.CFG.FOREST_MAX*(1+f)),hp:1+CFG.MORE.hp*(n-1)};}
  /* Vor mods/mp.js: frische Hardcore-Zombies bekommen unsere Lebens-Regel (+15 % je Spieler) statt der allgemeinen (+60 %) */
  HOOK.update.unshift(()=>{
    if(!inW()||isGuest())return;let mul=0;
    for(const z of G.zombies){if(z._hcmpS||z.net||z.dead||z.dying>0||!HC.isHc(z))continue;z._hcmpS=1;z.mpS=1;
      if(!mul)mul=more().hp;if(mul>1&&z.hp>=z.max){z.max*=mul;z.hp=z.max;z.hcMore=mul;}}
  });
  let moreT=3,moreFT=5;
  /* bigmap: auf der großen Karte sind Mitspieler oft weiter weg. Zombies erscheinen auch bei Mitspielern bis 70 Blöcke vom Gastgeber,
     und Zombies bei einem Mitspieler verschwinden nicht, nur weil der Gastgeber weit weg ist (vorher 40) */
  const MATE_R=70; /* bigmap */
  HC.nearMate=(x,z,r)=>{for(const m of mates())if(hyp(m.x-x,m.z-z)<r)return true;return false;}; /* bigmap */
  function spotNear(cx,cz){const C=HC.CFG.SPAWN_R;
    for(let t=0;t<14;t++){const a=Math.random()*6.283,d=rnd(C[0],C[1]),x=cx+Math.cos(a)*d,z=cz+Math.sin(a)*d;
      if(G.tileAt(x,z)!=='G'||x<3||z<3||x>G.WX-3||z>G.WZ-2||HC.inCave(x,z)||HC.inHouse(x,z)||HC.inForest(x,z))continue;const S=HC.SHOP;if(x>S.x0-1&&x<S.x1+1&&z>S.z0-1&&z<S.z1+1)continue; /* bigmap */
      let near=hyp(x-P.x,z-P.z)<C[0]*.8;for(const r of mates())if(hyp(x-r.x,z-r.z)<C[0]*.8)near=true;if(near)continue;
      const p={x,y:0,z};G.collide(p,.45,true);if(hyp(p.x-x,p.z-z)<.05)return[x,z];}return null;}
  function moreSpawn(dt){
    if(isGuest()||!online())return;const L=mates();if(!L.length)return;const m=more();if(m.f<=0)return;
    let nOw=0,nF=0;for(const z of G.zombies){if(!HC.alive(z)||!HC.isHc(z)||z.hcFloor)continue;if(z.hcForest)nF++;else nOw++;}
    if(!HC.isDay&&!HC.inCave(P.x,P.z)){moreT-=dt;if(moreT<=0){moreT=HC.CFG.NIGHT_EVERY/m.f;
      if(nOw<m.night){const c=[[P.x,P.z]].concat(L.filter(r=>!HC.inCave(r.x,r.z)&&hyp(r.x-P.x,r.z-P.z)<MATE_R).map(r=>[r.x,r.z]));const o=c[Math.floor(Math.random()*c.length)]; /* bigmap */
        const p=spotNear(o[0],o[1]);if(p){const zo=HC.spawnHC(HC.pickKind(),p[0],p[1],{aggro:true,hcMoreSp:true});if(zo)zo._al=true;}}}}
    /* bigmap: Wald gibt es überall auf der großen Karte: Wald-Kachel im Ring 12 bis 40 um dich */
    if(!HC.inCave(P.x,P.z)){moreFT-=dt;if(moreFT<=0){moreFT=HC.CFG.FOREST_EVERY/m.f; /* bigmap */
      if(nF<m.forest)for(let t=0;t<14;t++){const a=Math.random()*6.283,d=rnd(12,40),x=P.x+Math.cos(a)*d,z=P.z+Math.sin(a)*d;if(G.tileAt(x,z)!=='F')continue; /* bigmap */
        const p={x,y:0,z};G.collide(p,.45,true);if(hyp(p.x-x,p.z-z)>.05)continue;HC.spawnHC(HC.pickKind(),x,z,{aggro:false,hcForest:true,hcMoreSp:true});break;}}}
  }

  /* ================= 5. und 6. Spielart und Tod ================= */
  const mode=()=>{const r=HC.data().run;return r&&r.mode==='one'?'one':'normal';};
  const MODEN={one:'Ein Leben',normal:'Normal (Rucksack holen)'};
  const locked=r=>!!r&&!!(r.modeLock||r.age>CFG.FRESH||(r.kills|0)>0||(r.deaths|0)>0||(!coopOn&&r.chests&&Object.keys(r.chests).length>0));
  const fresh=()=>!locked(HC.data().run);
  function setMode(m,force){
    const r=HC.data().run||(HC.data().run=HC.newRun());m=m==='one'?'one':'normal';
    if(!force&&locked(r)&&mode()!==m)return 'Die Spielart kann man nur am Anfang eines Laufs wechseln.';
    r.mode=m;if(m==='one'){r.oneDays=r.oneDays||1;r.sack=null;}dayMark=0;
    const t=m==='one'?'Ein-Leben-Modus: Wenn du stirbst, fängst du ganz von vorn an. Schaffst du 5 Tage?':'Normaler Modus: Nach dem Tod liegen deine Sachen in einem Rucksack. Du kannst sie holen.';
    say(t);try{G.save();}catch(e){}return t;}
  function newOneRun(){const d=HC.data();if(inW())return 'Geh dafür erst aus der Hardcore-Welt.';
    if(d.run&&d.run.day>(d.bestDay|0))d.bestDay=d.run.day;d.run=HC.newRun();d.run.mode='one';d.run.oneDays=1;try{G.save();}catch(e){}return 'Neuer Lauf mit einem Leben. Viel Glück!';}
  let dayMark=0;
  function lockTick(){const r=R();if(!r.modeLock&&locked(r))r.modeLock=1;
    if(r.mode==='one'){if(!r.oneDays)r.oneDays=1;if(dayMark&&r.day>dayMark){r.oneDays+=r.day-dayMark;
        const d=D();if(r.oneDays>(d.best1|0)){d.best1=r.oneDays;d.best1Date=today();if(r.oneDays>1)HC.later(1.6,()=>say('Ein-Leben-Rekord: '+tage(r.oneDays)+'!'));}}
      dayMark=r.day;}
    else dayMark=0;}
  /* Teil-Neustart im gemeinsamen Lauf: die Welt der anderen bleibt, nur deine Sachen fangen von vorn an */
  const PERSONAL=['coins','items','arrows','quiver','wp','bp','water','food','stam','sel','kills','thirstT','hungerT','pos','hc22'];   /* hc22: Magie und Bögen (mods/hcmagie.js) fangen bei Ein-Leben auch neu an */
  function shared(){return online()&&(coopOn||(isHost()&&mates().length>0));}
  function wakeHome(){
    try{const m1=M1();if(m1&&m1.sleeping)m1.wake('');}catch(e){}
    const E=HX();if(E){try{E.crawl=0;}catch(e){}const ey=E.CFG&&E.CFG.CRAWL?E.CFG.CRAWL.eye:-1.05;if(P.eyeUp===ey)P.eyeUp=0;}
    try{const k=K();if(k)k.clear();}catch(e){}
    HC.placeP(HC.START.x,HC.START.z,HC.START.yaw);P.protect=5;P.hurt=0;
    HC.applyHot('hand');R().sel='hand';
  }
  function altDie(r){
    if(!r)return false;
    if(r.mode==='one'){if(!shared())return false;personalReset(r);return true;}   // allein: wie bisher (Lauf vorbei), siehe onDie unten
    sackDeath(r);return true;}
  function personalReset(r){
    const d=HC.data(),day=r.day,days=r.oneDays|0||1;
    try{if(HC.onDie)HC.onDie(r);}catch(e){err(e);}
    d.deaths=(d.deaths|0)+1;if(d.bestDay<day)d.bestDay=day;
    const n=HC.newRun();for(const k of PERSONAL)r[k]=clone(n[k]);delete r.hx;delete r.hm2;try{const m3=SH.hcmehr3;if(m3&&m3.resetPersonal)m3.resetPersonal();}catch(e){err(e);}r.sack=null;r.oneDays=1;r.modeLock=0;r.deaths=(r.deaths|0)+1;dayMark=0;
    wakeHome();
    try{G.banner('Tot!');beep(110,.9,'sawtooth',.07,-60);}catch(e){}
    HC.box('Ein Leben: vorbei!','<p>Alle Körperteile sind schwarz. Du hattest nur ein Leben.</p><p>Du fängst ganz von vorn an: nur mit der Hand, ohne Sachen und Münzen. '+
      'Die Welt der anderen bleibt, wie sie ist. Du hast '+tage(days)+' mit einem Leben geschafft (Rekord: '+tage(Math.max(days,D().best1|0))+').</p>',[{t:'Neu anfangen'}],'dead');
    try{G.save();}catch(e){}}
  /* Allein im Ein-Leben-Modus: hcwelt.js macht den neuen Lauf. Wir merken den Rekord und behalten die Spielart */
  {const od=HC.onDie;HC.onDie=function(r){try{if(od)od.apply(this,arguments);}finally{try{
    if(r&&r.mode==='one'){const E=HX();if(E){const e=E.data().runs[0];if(e&&e.day===(r.day|0))e.one=1;}
      const d=D(),days=r.oneDays|0||1;if(days>(d.best1|0)){d.best1=days;d.best1Date=today();}
      if(!shared())HC.later(0,()=>{const n=HC.data().run;if(n&&n!==r){n.mode='one';n.oneDays=1;}
        if(HC.boxOpen)HC.box('Ein Leben: vorbei!','<p>Alle Körperteile sind schwarz. Du hattest nur ein Leben.</p><p>Der Lauf ist zu Ende. Hardcore-Münzen, Waffen und Sachen sind weg, die Truhen sind wieder voll, die Höhle fängt von vorn an.</p>'+
          '<p>Du hast '+tage(days)+' mit einem Leben geschafft. Ein-Leben-Rekord: '+tage(D().best1|0)+'.</p><p><b>Im Abenteuer hast du nichts verloren.</b></p>',[{t:'Ganz von vorn'}],'dead');});}
  }catch(e){err(e);}}};}
  /* Normaler Modus: Rucksack an der Todesstelle, im Haus aufwachen, der Lauf geht weiter */
  const HXK=['holz','stein','kraut','schnur','brat'],H2K=['fisch','bfisch'];
  function sackEmpty(s){if(!s)return true;if(s.coins>0||s.arrows>0||(s.wp&&s.wp.length))return false;for(const k in s.items)if(s.items[k]>0)return false;
    for(const L of[s.hx,s.h2,s.h3])for(const k in L||{})if(L[k]>0)return false;return true;}
  function sackDeath(r){
    const d=HC.data(),E=HX(),x=E?E.X():null,h2=r.hm2&&typeof r.hm2==='object'?r.hm2:null,day=r.day;
    const s={x:+P.x.toFixed(2),z:+P.z.toFixed(2),day,coins:r.coins|0,items:{},arrows:r.arrows|0,wp:[],hx:{},h2:{}};
    for(const k in r.items){s.items[k]=r.items[k]|0;r.items[k]=0;}
    for(const k in r.wp)if(r.wp[k]){s.wp.push(k);r.wp[k]=false;}
    if(x)for(const k of HXK){s.hx[k]=x[k]|0;x[k]=0;}
    if(h2)for(const k of H2K){s.h2[k]=h2[k]|0;h2[k]=0;}
    const m3=SH.hcmehr3;if(m3&&m3.packOut&&m3.H){try{s.h3=m3.packOut()||{};const h=m3.H();for(const k in s.h3)h[k]=0;}catch(e){err(e);}}
    r.coins=0;r.arrows=0;
    const lost=!sackEmpty(r.sack);r.sack=sackEmpty(s)?null:s;
    r.deaths=(r.deaths|0)+1;d.deaths=(d.deaths|0)+1;if(d.bestDay<day)d.bestDay=day;
    r.bp=[0,0,0,0,0];const W=CFG.WAKE;r.water=Math.min(r.water,W.water);r.food=Math.min(r.food,W.food);r.stam=Math.min(r.stam,W.stam);r.thirstT=0;r.hungerT=0;
    if(x){x.sick=0;x.sickT=0;}try{const k=K();if(k&&k.E)k.E.sick=0;}catch(e){}
    if(!shared())for(const z of G.zombies)if(HC.isHc(z)&&!z.net&&!z.hcFloor&&!z.hcBoss&&!z.hcGuard)z.dead=true;
    wakeHome();
    try{G.banner('Umgefallen!');beep(110,.7,'sawtooth',.06,-60);}catch(e){}
    const has=!!r.sack;
    HC.box('Du bist umgefallen!','<p>Alle Körperteile waren schwarz. Du bist im Haus aufgewacht. Dein Körper ist wieder heil, aber du bist hungrig und durstig.</p>'+
      (has?'<p><b>Deine Sachen liegen in deinem Rucksack an der Stelle, wo du umgefallen bist.</b> Hol ihn dir! Der Lichtstrahl und der Pfeil oben zeigen den Weg.</p><p>Stirbst du vorher noch einmal, ist der alte Rucksack weg.</p>':'<p>Du hattest nichts dabei, also liegt auch kein Rucksack draußen.</p>')+
      (lost?'<p>Deinen alten Rucksack hast du nicht mehr geholt. Der ist jetzt weg.</p>':'')+
      '<p><small>Dein Lauf geht weiter (Tag '+day+'). Tode in diesem Lauf: '+r.deaths+'. Lieber nur ein Leben? Den Ein-Leben-Modus kannst du am Anfang eines Laufs wählen.</small></p>',[{t:'Weiter'}],'dead');
    try{G.save();}catch(e){}
  }
  function pickSack(){
    const r=R(),s=r.sack;if(!s||!inW())return '';if(hyp(s.x-P.x,s.z-P.z)>3.5)return 'Geh näher an deinen Rucksack.';
    r.sack=null;r.coins+=s.coins|0;for(const k in s.items)r.items[k]=(r.items[k]|0)+(s.items[k]|0);
    for(const k of s.wp||[])r.wp[k]=true;
    const E=HX(),x=E?E.X():null;if(x)for(const k in s.hx||{})x[k]=(x[k]|0)+(s.hx[k]|0);
    if(s.h2){if(!r.hm2||typeof r.hm2!=='object')r.hm2={};for(const k in s.h2)r.hm2[k]=(r.hm2[k]|0)+(s.h2[k]|0);}
    if(s.h3){const m3=SH.hcmehr3;try{if(m3&&m3.packIn)m3.packIn(s.h3);}catch(e){err(e);}}
    if(s.arrows>0)addGood('pfeile',s.arrows);
    const w=s.wp&&s.wp.length?s.wp[0]:null;try{HC.applyHot(w||r.sel||'hand');if(w)r.sel=w;}catch(e){err(e);}
    D().sacks=(D().sacks|0)+1;
    try{if(G.SND.chest)G.SND.chest(1);else G.SND.quest();}catch(e){}G.puff(s.x,1,s.z,[.9,.6,.25],14);
    const m='Du hast deinen Rucksack wieder! '+(s.coins?s.coins+' Münzen und ':'')+'alle Sachen sind zurück.';say(m);try{G.save();}catch(e){}return m;}
  HC.altDie=altDie;HC.mpPass=mpPass;

  /* ================= Benutzen (gelber Hinweis) ================= */
  const IT={res:[],sack:null};
  HOOK.interact.push(w=>{
    if(w!==HC.idx)return null;const out=[];
    IT.res=[];for(let i=0;i<3;i++){const it={id:'hcmp-res',x:-99,z:-99,r:-1,pid:-1,txt:'',tt:'',use(){const m=startRescue(it.pid);if(m)say(m);}};IT.res.push(it);out.push(it);}
    out.push(IT.sack={id:'hcmp-sack',x:-99,z:-99,r:-1,txt:'Rechtsklick: Deinen Rucksack aufheben',tt:'Antippen: Deinen Rucksack aufheben',use(){const m=pickSack();if(m&&!/wieder/.test(m))say(m);}});
    return out;});
  function itTick(){
    const L=downMates();IT.res.forEach((it,i)=>{const r=L[i];if(r&&!resc){it.x=r.x;it.z=r.z;it.r=2.8;it.pid=r.id;const n=nameOf(r.id);it.txt='Rechtsklick: '+n+' verbinden (Pflaster oder Verband)';it.tt='Antippen: '+n+' verbinden';}else{it.x=it.z=-99;it.r=-1;}});
    const s=R().sack;if(IT.sack){if(s){IT.sack.x=s.x;IT.sack.z=s.z;IT.sack.r=2.6;}else{IT.sack.x=IT.sack.z=-99;IT.sack.r=-1;}}}

  /* ================= Anzeige (Zeilen im Hinweis-Kasten von mods/hcmehr1.js) ================= */
  const arrow=(x,z)=>{const a=Math.atan2(x-P.x,-(z-P.z))-P.yaw,deg=Math.round(a*180/Math.PI/10)*10;return '<span class="ar" style="transform:rotate('+deg+'deg)">▲</span>';};
  function chipLines(){
    const L=[];if(!inW())return L;const tc=G.touch;
    for(const r of downMates()){const d=Math.round(hyp(r.x-P.x,r.z-P.z));L.push(['bl',arrow(r.x,r.z)+G.esc(nameOf(r.id))+(tc?' am Boden: ':' liegt am Boden! Verbinden: ')+'<b>'+d+' m</b>',true]);}
    if(resc)L.push(['','Verbinden ... <b>'+Math.max(0,resc.t).toFixed(1)+' s</b>',true]);
    const s=R().sack;if(s){const d=Math.round(hyp(s.x-P.x,s.z-P.z));if(d>2)L.push(['',arrow(s.x,s.z)+'Dein Rucksack: <b>'+d+' m</b>',true]);}
    const m1=M1(),n=players();
    if(n>1&&(m1&&m1.sleeping||inBed()>0)&&!HC.isDay)L.push(['','Im Bett: <b>'+inBed()+' von '+n+'</b>'+(tc?'':' (die Nacht läuft schnell, wenn alle liegen)'),true]);
    else if(n>1&&!tc)L.push(['','Gemeinsamer Lauf: '+n+' Spieler · mehr Zombies']);
    return L;}
  function sleepText(){const m1=M1();if(!m1||!m1.sleeping||!online())return;const n=players();if(n<2)return;
    const lp=coopOn?hostLapse:lapseNow();if(lp)return;try{const t=m1.sleepEl&&m1.sleepEl.querySelector('.t');if(t)t.textContent='Warte, bis alle im Bett liegen ('+inBed()+' von '+n+')';}catch(e){}}

  /* ================= Fenster (wie das Rucksack-Fenster) ================= */
  G.css(`
#hmpBox{position:fixed;inset:0;z-index:9002;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:8px}
#hmpBox[hidden]{display:none}
#hmpBox .bx{width:min(560px,94vw);max-height:92vh;overflow:auto;background:#241c1c;color:#f1e6d6;border:4px solid #6b2a24;box-shadow:0 0 0 3px #0b0b0b,0 10px 30px rgba(0,0,0,.6);padding:14px 20px;font-size:16px;line-height:1.4;text-align:left}
#hmpBox h3{margin:0 0 8px;font:700 16px/1.2 var(--f-display);color:#ff8a6a}
#hmpBox p{margin:0 0 8px}
#hmpBox .msg{background:#3a2a12;border:2px solid #000;padding:4px 8px;margin-bottom:8px;color:#ffe27a;font-weight:600}
#hmpBox .gp{font:700 12px var(--f-display);color:#ffb08a;margin:8px 0 4px;letter-spacing:.05em}
#hmpBox .ch{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
#hmpBox .big{font:700 22px var(--f-display);color:#ffd23a;min-width:40px;text-align:center}
#hmpBox button{min-width:64px;min-height:40px;padding:0 10px;font:700 14px var(--f-display);background:#8a2a1c;color:#fff;border:3px solid #111;cursor:pointer}
#hmpBox .ch button{background:#5a4020}#hmpBox .ch button.on{background:#3f8a4f;outline:2px solid #ffd23a}
#hmpBox button.alt{background:#4a4a4a}#hmpBox button[disabled]{opacity:.4;cursor:default}
#hmpBox .bt{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:10px}#hmpBox .bt button{min-width:120px}
body.touch #hmpBox .bx{padding:8px 12px;font-size:13px;line-height:1.3;max-height:96vh}body.touch #hmpBox h3{font-size:13px;margin-bottom:5px}
body.touch #hmpBox button{min-height:34px;font-size:12px;min-width:48px}body.touch #hmpBox .gp{margin:4px 0 3px;font-size:10px}body.touch #hmpBox .ch{gap:4px}
body.touch #hmpBox .bt{margin-top:6px}body.touch #hmpBox .big{font-size:17px}
`);
  let bx=null,bxOpen=false,bxFrom=false,acts=[],view=null,bxMsg='';
  function root(){if(bx)return bx;bx=document.createElement('div');bx.id='hmpBox';bx.hidden=true;bx.innerHTML='<div class="bx"></div>';document.body.appendChild(bx);
    const stop=e=>e.stopPropagation();for(const ev of['mousedown','mouseup','touchstart','touchend','touchmove','pointerdown','pointerup','contextmenu','wheel'])bx.addEventListener(ev,stop);
    bx.addEventListener('click',e=>{e.stopPropagation();const b=e.target.closest('button');if(!b||b.disabled)return;e.preventDefault();const a=acts[+b.dataset.x];if(!a)return;
      if(a.close)closeBox();if(a.fn){try{const m=a.fn();if(typeof m==='string')bxMsg=m;}catch(er){err(er);}}if(!a.close&&bxOpen)draw();});
    return bx;}
  function draw(){acts=[];const A=(t,fn,o)=>{o=o||{};acts.push({fn,close:!!o.close});return '<button type="button" data-x="'+(acts.length-1)+'"'+(o.dis?' disabled':'')+(o.on?' class="on"':o.alt?' class="alt"':'')+'>'+G.esc(t)+'</button>';};
    let v;try{v=view(A);}catch(e){err(e);v={title:'Fehler',html:'',foot:A('Fertig',null,{close:true})};}
    root().querySelector('.bx').innerHTML='<h3>'+G.esc(v.title)+'</h3>'+(bxMsg?'<div class="msg">'+G.esc(bxMsg)+'</div>':'')+v.html+'<div class="bt">'+v.foot+'</div>';}
  function open(fn,msg){if(HC.boxOpen)return false;try{const E=HX();if(E&&E.boxOpen)E.closeBox();}catch(e){}view=fn;bxMsg=msg||'';root();draw();
    if(!bxOpen){bxFrom=G.state==='play';if(bxFrom)G.setState('modal');}bx.hidden=false;bxOpen=true;return true;}
  function closeBox(){if(!bx||!bxOpen)return;bx.hidden=true;bxOpen=false;if(bxFrom&&G.state==='modal')G.setState('play');bxFrom=false;}
  window.addEventListener('keydown',e=>{if(!bxOpen)return;if(e.code==='Escape'||e.code==='Enter'){closeBox();e.preventDefault();e.stopImmediatePropagation();}},true);

  /* ================= Rucksack: Geben und Spielart ================= */
  try{const E=HX();if(E&&E.addPack)E.addPack((A,rw)=>{if(!inW())return '';let s='';
    const L=mates();if(L.length)s+=rw('Geben','Gib '+L.map(r=>nameOf(r.id)).join(' oder ')+' etwas ab (in der Nähe).',A('Geben',()=>{setTimeout(openGive,0);},{close:true}));
    if(fresh())s+=rw('Spielart: '+(mode()==='one'?'Ein Leben':'Normal'),mode()==='one'?'Wer stirbt, fängt ganz von vorn an.':'Nach dem Tod holst du deinen Rucksack. Wechseln geht nur jetzt am Anfang.',
      A(mode()==='one'?'Normal':'Ein Leben',()=>setMode(mode()==='one'?'normal':'one')));
    const r=R();if(r.sack)s+=rw('Dein alter Rucksack','Liegt noch draußen ('+Math.round(hyp(r.sack.x-P.x,r.sack.z-P.z))+' m). Der Pfeil oben zeigt den Weg.','');
    return s;});}catch(e){err(e);}

  /* ================= Rekord-Tafel (Haken in mods/hcextra.js) ================= */
  function recHtml(){const r=HC.data().run||{},d=D();
    return '<p>Spielart: <b>'+(r.mode==='one'?'Ein Leben':'Normal')+'</b> · Tode in diesem Lauf: '+(r.deaths|0)+' · Ein-Leben-Rekord: '+tage(d.best1|0)+(d.best1Date?' <small>('+G.esc(d.best1Date)+')</small>':'')+'</p>';}

  /* ================= Reiter „Modi“ ================= */
  if(G.tabExt)G.tabExt('modes',()=>{
    let h='';const d=D(),r=HC.data().run;
    if(isGuest()&&hostIn&&!inW())h+=G.row(false,G.swt('#3f8a4f'),'Gemeinsamer Lauf','Dein Gastgeber ist in der Hardcore-Welt. Komm mit! Ihr teilt euch Truhen, Tage und das Haus. Deine Sachen bleiben deine.',G.act('Mitkommen','hcmp:join'));
    if(!HC.unlocked())return h;
    const m=mode(),fr=fresh();
    h+=G.row(m==='one',G.swt('#a01010'),'Spielart: '+MODEN[m],
      (m==='one'?'Ein Leben: Wenn du stirbst, fängt der Lauf ganz von vorn an. ':'Normal: Nach dem Tod liegen deine Sachen in einem Rucksack an der Stelle. Du wachst im Haus auf und holst ihn. ')+
      (fr?'Am Anfang eines Laufs kannst du wechseln.':'Wechseln geht nur am Anfang eines Laufs.')+' Ein-Leben-Rekord: '+tage(d.best1|0)+'. Abzeichen „Unsterblich“: '+CFG.ONE_BADGE+' Tage mit einem Leben.',
      fr?(m==='one'?G.act('Normal spielen','hcmp:normal'):G.act(inW()?'Ein Leben':'Hinein mit einem Leben','hcmp:one')):(m!=='one'&&!inW()?G.act('Neuer Lauf: ein Leben','hcmp:new1'):''));
    return h;});
  HOOK.shopAct.push((k,a)=>{if(k!=='hcmp')return false;
    setTimeout(()=>{const fromShop=G.state==='shop';
      if(a[1]==='join'){if(fromShop)G.setState('play');join();}
      else if(a[1]==='one'){setMode('one');if(!inW()){HC.go();}else if(fromShop)G.setState('play');}
      else if(a[1]==='normal'){setMode('normal');if(fromShop)G.setState('play');}
      else if(a[1]==='new1'){if(fromShop)G.setState('play');
        open(A=>({title:'Neuer Lauf mit einem Leben?',html:'<p>Dein jetziger Hardcore-Lauf (Tag '+((HC.data().run||{}).day||1)+') ist dann vorbei: Sachen, Münzen und Waffen sind weg. Im Abenteuer verlierst du nichts.</p><p>Danach hast du nur ein Leben. Schaffst du '+CFG.ONE_BADGE+' Tage?</p>',
          foot:A('Ja, neu anfangen',()=>{const m=newOneRun();say(m);},{close:true})+A('Lieber nicht',null,{close:true,alt:true})}));}
    },0);return true;});

  /* ================= Pro Bild ================= */
  HOOK.update.push(dt=>{
    if(inviteLater&&G.state==='play'&&!inW())invite();
    if(!inW()){if(coopOn||D().stash)endCoop(true);resc=null;crawlWas=0;return;}
    const r=R();
    /* Gast: gemeinsamer Lauf an oder aus */
    if(coopOn&&!(hostGot()&&isGuest()))endCoop(false);
    if(!coopOn&&!HC.guestHere())soloSnap={t:r.t,day:r.day};
    try{guestWishes();}catch(e){err(e);}
    if(G.state==='play'){
      try{lockTick();}catch(e){err(e);}
      try{crawlTick();rescueTick(dt);}catch(e){err(e);}
      try{moreSpawn(dt);}catch(e){err(e);}
    }
    try{statTick(dt);}catch(e){err(e);}
    itTick();sleepText();
  });
  /* Netz läuft weiter, wenn ein Fenster offen ist: eigenen Zustand trotzdem melden */
  (G.mpIdle=G.mpIdle||[]).push(dt=>{try{statTick(dt);}catch(e){}});
  HOOK.world.push(i=>{
    STAT.clear();resc=null;crawlWas=0;dayMark=0;
    if(i!==HC.idx){if(coopOn||D().stash)endCoop(true);}
    /* Gastgeber: Gäste fragen, ob sie mitkommen */
    if(isHost()){if(i===HC.idx&&lastW!==HC.idx)syncEv('hcmp:call',{on:1},{keep:'hcmp:call'});else if(i!==HC.idx&&lastW===HC.idx)syncEv('hcmp:call',{on:0},{unkeep:'hcmp:call'});}
    if(i===HC.idx){const r=HC.data().run;if(r)soloSnap={t:r.t,day:r.day};if(r&&!locked(r)&&!r.modeTold){r.modeTold=1;HC.later(6,()=>{if(inW()&&fresh())say(mode()==='one'?'Spielart: Ein Leben. Pass gut auf!':'Spielart: Normal. Lieber nur ein Leben? Rucksack, „Spielart“.');});}}
    lastW=i;
  });
  HOOK.start.push(()=>{dc=null;coopOn=false;hostLapse=false;lastHost=null;STAT.clear();resc=null;pass=false;hostIn=false;lastW=G.S.world;
    if(D().stash)restoreStash(true);});

  /* ================= Zeichnen: Rucksack an der Todesstelle ================= */
  HOOK.render.push((dyn,dynT)=>{
    if(!inW())return;const s=R().sack;
    if(s&&Math.abs(s.x-P.x)<90&&Math.abs(s.z-P.z)<90){const y=Math.max(0,G.groundAt(s.x,s.z)),b=Math.sin(G.time*2)*.04,C1=[.45,.3,.15],C2=[.35,.22,.1];
      const m=M.mul(M.tr(s.x,y,s.z),M.ry(.5));
      dyn.box(m,-.38,0,-.26,.38,.62+b,.26,C1);dyn.box(m,-.3,.62+b,-.2,.3,.78+b,.2,C2);dyn.box(m,-.06,.78+b,-.06,.06,.9+b,.06,[.8,.7,.4]);
      dyn.box(m,-.4,.2,.26,-.28,.55,.3,C2);dyn.box(m,.28,.2,.26,.4,.55,.3,C2);dyn.box(m,-.2,.25,.26,.2,.45,.3,[.6,.45,.25]);
      dynT.box(null,s.x-.14,y+1,s.z-.14,s.x+.14,y+24,s.z+.14,[1,.62,.2],.3);}
    /* Freund am Boden: rotes Kreuz über ihm */
    for(const r of downMates()){if(Math.abs(r.x-P.x)>80||Math.abs(r.z-P.z)>80)continue;const y=(r.y||0)+1.6+Math.sin(G.time*4)*.08;
      dynT.box(null,r.x-.32,y-.08,r.z-.08,r.x+.32,y+.08,r.z+.08,[1,.15,.12],.85);dynT.box(null,r.x-.08,y-.32,r.z-.08,r.x+.08,y+.32,r.z+.08,[1,.15,.12],.85);}
  });
  HOOK.mini.push((c,w)=>{if(!inW())return;try{const s=R().sack;if(s){const x=w(s.x),z=w(s.z);c.fillStyle='#000';c.fillRect(x-4,z-4,8,8);c.fillStyle='#e08a2a';c.fillRect(x-3,z-3,6,6);}}catch(e){}});

  /* ================= Erfolge ================= */
  if(G.achDef){
    G.achDef('hcmp_one5','Unsterblich','Überlebe '+CFG.ONE_BADGE+' Tage in der Hardcore-Welt mit einem Leben',()=>!inW()&&(D().best1|0)>=CFG.ONE_BADGE,5);
    G.achDef('hcmp_save','Retter in der Not','Verbinde in der Hardcore-Welt einen Freund, der am Boden liegt',()=>!inW()&&(D().saves|0)>0,2);
    G.achDef('hcmp_sack','Wieder da!','Hol in der Hardcore-Welt deinen Rucksack zurück',()=>!inW()&&(D().sacks|0)>0,1);
  }

  /* ================= Für Tests und andere Mods ================= */
  G.shared.hcmp={CFG,data:D,mates,players,more,mode,setMode,fresh,newOneRun,give,openGive,startRescue,pickSack,sackDeath,altDie,mpPass,join,invite,
    sleepK,chipLines,recHtml,caveSynced:()=>coopOn&&!!lastHost,closeBox,statOf,downMates,hostGet,
    get coop(){return coopOn;},get hostIn(){return hostIn;},get boxOpen(){return bxOpen;},get rescue(){return resc;},get pending(){return pend;},get lapse(){return coopOn?hostLapse:lapseNow();},
    get IT(){return IT;}};
});
