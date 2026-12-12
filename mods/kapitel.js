/* Saison-Kapitel für den Abenteuerpass: Alle 4 Wochen (nach dem Kalender) beginnt ein neues Kapitel mit eigenem Thema.
   Jedes Kapitel hat 9 eigene Aufgaben (Sterne sammeln), eine Belohnungsleiste mit 10 Stufen (Münzen, Pass-Punkte,
   Verstärkungsstein, Figur-Farben und Extras für „Figur gestalten“, Glitzer-Sticker, Titel) und am Ende einen Rückblick.
   Der Fortschritt im Abenteuerpass (mods/pass.js) bleibt unberührt, Kapitel geben zusätzlich Pass-Punkte.
   Kein Echtgeld, nichts zu kaufen. Inventar-Reiter „Kapitel“ (Gruppe Abenteuer). Alle Zahlen und Namen sind Vorschläge.
   Für Tests: G.shared.kapitel (setNow(fn) stellt die Uhr). */
MVZ.mod('kapitel',function(G){
  'use strict';
  const {HOOK,P}=G;
  const EPOCH=new Date(2026,10,30).getTime(),DAY=864e5,LEN=28;            // Montag, 30.11.2026; 28 Tage pro Kapitel (Vorschlag)
  let nowFn=()=>new Date();

  /* ---------- Themen (eigene Namen, Vorschlag) ---------- */
  const THEMES=[
    {id:'frost',name:'Frostfunkeln',col:'#7fd3ff',title:'Frostfunke',txt:'Eiskristalle glitzern überall. Wer hält die Kälte aus?',
      cols:[['#bfe9ff','Frostblau'],['#eaf7ff','Raureif']],x:'schal',
      tasks:[['kill',400,1],['walk',3000,1],['cold',120,2],['eat',20,2],['emote',10,2],['head',150,2],['spawner',25,3],['boss',4,3],['chest',3,3]]},
    {id:'dschungel',name:'Dschungelpfad',col:'#3fbf5a',title:'Lianen-Läufer',txt:'Dichter Wald, lautes Gekreische. Bahn dir einen Weg!',
      cols:[['#2e8b3a','Dschungelgrün'],['#c8e04a','Limette']],x:'rucksack',
      tasks:[['walk',5000,1],['kill',500,1],['bow',150,2],['swim',120,2],['eat',20,2],['night',100,2],['spawner',30,3],['level',3,3],['boss',4,3]]},
    {id:'piraten',name:'Piratenbucht',col:'#c0502a',title:'Kapitän der Bucht',txt:'Schatzkarten, Truhen und Gold. Ahoi, Abenteurer!',
      cols:[['#1f3f6a','Meeresblau'],['#b5482a','Rostrot']],x:'umhang',
      tasks:[['coins',50000,1],['kill',400,1],['chest',4,2],['swim',150,2],['fish',15,2],['head',150,2],['sticker',3,3],['boss',4,3],['spawner',25,3]]},
    {id:'sterne',name:'Sternenstaub',col:'#9a6bff',title:'Sternenfänger',txt:'Nachts leuchten die Sterne. Jetzt zählt jede Nacht!',
      cols:[['#2a1f5a','Nachthimmel'],['#ffe98a','Sternengelb']],x:'ohren',
      tasks:[['night',200,1],['kill',400,1],['emote',12,2],['bow',150,2],['play',60,2],['head',200,2],['sticker',3,3],['boss',5,3],['spawner',25,3]]},
    {id:'glut',name:'Glutberg',col:'#ff6a2a',title:'Glutherz',txt:'Der Berg grollt. Heiße Kämpfe warten!',
      cols:[['#7a1f10','Glutrot'],['#ffb03a','Funkenorange']],x:'schal',
      tasks:[['kill',600,1],['hot',100,2],['walk',3000,1],['eat',20,2],['head',200,2],['spawner',30,2],['level',3,3],['boss',5,3],['chest',3,3]]},
    {id:'wolken',name:'Wolkeninsel',col:'#9fd0ff',title:'Wolkenspringer',txt:'Hoch über allem. Spring, lauf und tanz!',
      cols:[['#d8ecff','Wolkenweiß'],['#7fb0ff','Himmelblau']],x:'umhang',
      tasks:[['walk',6000,1],['emote',15,1],['kill',400,2],['bow',200,2],['play',60,2],['eat',15,2],['spawner',25,3],['boss',4,3],['sticker',3,3]]},
    {id:'pilz',name:'Pilzwald',col:'#e0503f',title:'Pilzfreund',txt:'Rote Hüte mit weißen Punkten. Was wohl darunter wohnt?',
      cols:[['#e86a5a','Pilzhut-Rot'],['#f2e6c8','Pilzbeige']],x:'rucksack',
      tasks:[['eat',25,1],['kill',500,1],['fish',15,2],['night',120,2],['walk',4000,2],['head',150,2],['chest',3,3],['boss',4,3],['spawner',30,3]]},
    {id:'kristall',name:'Kristallhöhle',col:'#4fe0d0',title:'Kristallsucher',txt:'Tief unten funkelt es. Sammle, was glänzt!',
      cols:[['#5fe8d8','Kristalltürkis'],['#c89aff','Amethyst']],x:'ohren',
      tasks:[['kill',500,1],['coins',60000,1],['sticker',3,2],['head',200,2],['bow',150,2],['emote',10,2],['level',3,3],['spawner',30,3],['boss',5,3]]}];
  /* Aufgaben-Arten: Text mit {n} */
  const KIND={
    kill:'Besiege {n} Zombies',head:'Besiege {n} Zombies mit einem Kopftreffer',bow:'Besiege {n} Zombies mit dem Bogen',
    boss:'Besiege {n} große Bosse',spawner:'Zerstöre {n} Spawner',eat:'Iss {n}-mal etwas',walk:'Lauf {n} Schritte',
    cold:'Besiege {n} Zombies bei Kälte oder Schnee',hot:'Besiege {n} Zombies bei Hitze oder in einer Lava-Welt',night:'Besiege {n} Zombies in der Nacht',
    emote:'Mach {n} Emotes oder Tänze',chest:'Öffne {n} Truhen',swim:'Schwimm {n} Sekunden',fish:'Fang {n} Fische',
    coins:'Sammle {n} Münzen',level:'Steig {n} Level auf',sticker:'Sammle {n} neue Sticker',play:'Spiel {n} Minuten'};
  /* Belohnungsleiste: 10 Stufen, Sterne nötig (Vorschlag, alle 9 Aufgaben geben zusammen 19 Sterne) */
  const NEED=[1,2,4,6,8,10,12,14,16,18];
  const TRACK=[{t:'coins',k:2},{t:'stone'},{t:'pass',n:150},{t:'col',i:0},{t:'coins',k:3},{t:'extra'},{t:'pass',n:250},{t:'col',i:1},{t:'coins',k:5},{t:'final'}];
  const coinsFor=k=>Math.round(k*(40+20*Math.max(1,G.S.level|0)));

  /* ---------- Kalender ---------- */
  function chapter(){const n=nowFn(),d=new Date(n.getFullYear(),n.getMonth(),n.getDate()).getTime();
    const days=Math.floor((d-EPOCH)/DAY+.5),idx=Math.floor(days/LEN);
    return{idx,theme:THEMES[((idx%THEMES.length)+THEMES.length)%THEMES.length],left:LEN-(days-idx*LEN),no:idx+1};}

  /* ---------- Daten ---------- */
  const isO=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
  const DEF={idx:null,cnt:{},got:{},done:{},titles:{},title:'',own:{},hist:[]};
  function data(){const d=G.data('kapitel',DEF);
    for(const k of['cnt','got','done','titles','own'])if(!isO(d[k]))d[k]={};if(!Array.isArray(d.hist))d.hist=[];return d;}
  const stars=d=>{const th=chapter().theme;let s=0;th.tasks.forEach((t,i)=>{if((d.cnt[t[0]]||0)>=t[1])s+=t[2];});return s;};
  const stepOf=s=>NEED.filter(n=>s>=n).length;
  const maxStars=th=>th.tasks.reduce((a,t)=>a+t[2],0);

  /* ---------- Figur-Farben und Titel ---------- */
  const looks=()=>G.shared.looks||null;
  const colKey=(th,i)=>'kapc_'+th.id+'_'+i;
  function addCol(th,i){const L=looks();if(!L||!L.COLS||!L.REQ)return;const c=th.cols[i],key=colKey(th,i);
    if(!L.REQ[key])L.REQ[key]={txt:'Belohnung: Kapitel „'+th.name+'“',ok:()=>!!data().own[key]};
    if(!L.COLS.some(x=>x[0]===c[0]))L.COLS.push([c[0],c[1],0,key]);}
  function syncLooks(){const d=data(),ch=chapter();for(const th of THEMES)th.cols.forEach((c,i)=>{if(d.own[colKey(th,i)]||th===ch.theme)addCol(th,i);});}
  const prevTitle=G.myTitle;
  G.myTitle=()=>{try{const d=G.S&&G.S.mods&&G.S.mods.kapitel;if(d&&d.title&&d.titles&&d.titles[d.title])return d.title;}catch(e){}
    return typeof prevTitle==='function'?prevTitle():'';};

  /* ---------- Zählen ---------- */
  function inc(k,n){if(G.state==='menu')return;const d=data(),th=chapter().theme;if(d.idx!==chapter().idx)return;
    const t=th.tasks.find(x=>x[0]===k);if(!t)return;const before=d.cnt[k]||0;d.cnt[k]=Math.min(t[1]*10,before+n);
    if(before<t[1]&&d.cnt[k]>=t[1]){const i=th.tasks.indexOf(t);if(!d.done[i]){d.done[i]=1;
      G.toast('Kapitel-Aufgabe geschafft: '+taskTxt(t)+' (+'+t[2]+(t[2]===1?' Stern':' Sterne')+')');G.beep(784,.1,'triangle',.05);setTimeout(()=>G.beep(1175,.16,'triangle',.05),110);}}}
  HOOK.kill.push((z,reward,head)=>{if(!reward||!z||!z.t)return;
    inc('kill',1);if(head)inc('head',1);if(z.byBow)inc('bow',1);if((z.t.size||1)>=1.5)inc('boss',1);
    const w=G.shared.weather,c=G.shared.clock;
    if(w&&(w.cold||w.snow))inc('cold',1);if((w&&w.hot)||(G.W&&G.W.lava))inc('hot',1);if(c&&c.night)inc('night',1);});
  HOOK.eat.push(()=>inc('eat',1));
  if(G.SND&&typeof G.SND.chest==='function'){const orig=G.SND.chest;G.SND.chest=lv=>{try{inc('chest',1);}catch(e){}return orig(lv);};}
  /* Werte, die als Zahl im Spielstand stehen: Unterschied zählen */
  const SRC={
    spawner:()=>G.S.spawnersKilled|0,coins:()=>Math.floor(+G.S.earned||0),level:()=>G.S.level|0,
    fish:()=>{const f=G.S.mods&&G.S.mods.fishing;return f?(f.catches|0):null;},
    sticker:()=>{const a=G.shared.album;return a?Object.keys(a.data().got||{}).length:null;},
    emote:()=>{let n=0,ok=false;const e=G.shared.emotes,p=G.shared.pass;if(e){n+=e.data().done|0;ok=true;}if(p){try{n+=p.data().danced|0;ok=true;}catch(e2){}}return ok?n:null;}};
  let last={},walkAcc=0,lx=null,lz=null,playAcc=0,swimAcc=0;
  function srcPoll(){for(const k in SRC){let v=null;try{v=SRC[k]();}catch(e){}if(v===null||!isFinite(v))continue;
    if(last[k]===undefined||v<last[k]){last[k]=v;continue;}if(v>last[k]){inc(k,v-last[k]);last[k]=v;}}}

  /* ---------- Belohnungen ---------- */
  const ICONC={coins:'#f4c430',stone:'#4fc3f7',pass:'#7bd3ff',col:null,extra:'#e0a030',final:'#ffd24a'};
  function extraOf(th){const L=looks(),id=th.x;const it=L&&L.item?L.item('x:'+id):null;return it?{key:'x:'+id,name:it.name}:null;}
  function info(i,th){const r=TRACK[i];th=th||chapter().theme;
    if(r.t==='coins')return{txt:G.fmt(coinsFor(r.k))+' Münzen',col:ICONC.coins};
    if(r.t==='stone')return G.shared.forge?{txt:'1 Rüstungsstein und 1 Waffenstein',col:ICONC.stone}:{txt:G.fmt(coinsFor(3))+' Münzen',col:ICONC.coins};
    if(r.t==='pass')return G.shared.pass?{txt:r.n+' Pass-Punkte',col:ICONC.pass}:{txt:G.fmt(coinsFor(2))+' Münzen',col:ICONC.coins};
    if(r.t==='col'){const c=th.cols[r.i];return looks()?{txt:'Figur-Farbe „'+c[1]+'“',col:c[0]}:{txt:G.fmt(coinsFor(2))+' Münzen',col:ICONC.coins};}
    if(r.t==='extra'){const x=extraOf(th);return x?{txt:'Figur-Extra „'+x.name+'“ (hast du es schon: Münzen)',col:ICONC.extra}:{txt:G.fmt(coinsFor(3))+' Münzen',col:ICONC.coins};}
    if(r.t==='final')return{txt:'Titel „'+th.title+'“ und Glitzer-Sticker',col:th.col};
    return{txt:'?',col:'#888'};}
  function give(i,th,force){
    const r=TRACK[i],S=G.S,d=data();th=th||chapter().theme;
    const coins=n=>{if(!force&&S.coins+n>G.bagCap()+1e-6){G.toast('Deine Tasche ist zu voll. Gib erst Münzen aus oder kauf eine größere Tasche.');G.SND.no&&G.SND.no();return false;}G.addCoins(n);return true;};
    if(r.t==='coins')return coins(coinsFor(r.k));
    if(r.t==='stone'){if(!G.shared.forge)return coins(coinsFor(3));G.mat('rstein',1);G.mat('wstein',1);return true;}
    if(r.t==='pass'){if(!G.shared.pass)return coins(coinsFor(2));G.shared.pass.addPoints(r.n);return true;}
    if(r.t==='col'){if(!looks())return coins(coinsFor(2));d.own[colKey(th,r.i)]=1;addCol(th,r.i);return true;}
    if(r.t==='extra'){const x=extraOf(th),L=looks();if(!x)return coins(coinsFor(3));if(L.has(x.key))return coins(coinsFor(3));L.data().own[x.key]=1;return true;}
    if(r.t==='final'){d.titles[th.title]=1;if(!d.title)d.title=th.title;if(G.shared.album)G.shared.album.give('kap_'+th.id);return true;}
    return false;}
  function claim(i){
    i=i|0;const d=data(),s=stars(d);
    if(i<0||i>=TRACK.length||d.got[i]||stepOf(s)<=i)return false;
    if(!give(i))return false;
    d.got[i]=1;G.SND.buy&&G.SND.buy();G.toast('Kapitel-Belohnung: '+info(i).txt+'!');G.save();
    return true;}
  for(const th of THEMES)if(G.shared.album)G.shared.album.def('kap_'+th.id,'Kapitel: '+th.name,th.col,true,'Glitzer');

  /* ---------- Kapitelwechsel und Rückblick ---------- */
  function begin(ch){const d=data();d.idx=ch.idx;d.cnt={};d.got={};d.done={};last={};}
  function finish(){
    const d=data();if(d.idx===null||d.idx===undefined)return null;
    const th=THEMES[((d.idx%THEMES.length)+THEMES.length)%THEMES.length];
    // gleiche Aufgaben, aber mit dem alten Thema auswerten
    let s=0,tn=0;th.tasks.forEach(t=>{if((d.cnt[t[0]]||0)>=t[1]){s+=t[2];tn++;}});
    const late=[];
    for(let i=0;i<stepOf(s);i++)if(!d.got[i]){if(give(i,th,true)){d.got[i]=1;late.push(info(i,th).txt);}}
    const rec={idx:d.idx,no:d.idx+1,id:th.id,name:th.name,col:th.col,stars:s,max:maxStars(th),tasks:tn,of:th.tasks.length,
      steps:Object.keys(d.got).length,kills:d.cnt.kill||0,walk:d.cnt.walk||0,boss:d.cnt.boss||0,late};
    d.hist.unshift(rec);d.hist=d.hist.slice(0,6);
    return rec;}
  function sync(){
    const ch=chapter(),d=data();
    if(d.idx===ch.idx)return false;
    const rec=d.idx!==null&&d.idx!==undefined&&d.idx<ch.idx?finish():null;
    begin(ch);syncLooks();
    if(rec)showRecap(rec);
    else G.toast('Neues Kapitel: '+ch.theme.name+'! Schau im Inventar unter „Kapitel“.');
    G.save();return true;}

  /* ---------- Fenster: Rückblick ---------- */
  G.css('#kpBox{position:fixed;inset:0;z-index:34;display:flex;align-items:center;justify-content:center;background:rgba(8,12,9,.6)}#kpBox[hidden]{display:none}'+
    '#kpBox .card{width:min(440px,92vw);max-height:88vh;overflow:auto;background:#1b241e;border:3px solid #0b0f0c;border-radius:16px;padding:16px 18px;color:#f3ead7;font:15px system-ui,sans-serif;box-shadow:0 18px 50px #000a}'+
    '#kpBox h2{margin:0 0 2px;font:400 18px var(--f-display,system-ui);letter-spacing:.04em}#kpBox .sub{color:#b9c4b9;font-size:13px;margin-bottom:10px}'+
    '#kpBox .st{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:8px 0}#kpBox .st div{background:#243128;border-radius:10px;padding:6px 8px;font-size:13px;color:#cfd8cf}#kpBox .st b{display:block;font-size:20px;color:#fff}'+
    '#kpBox button{margin-top:10px;width:100%;border:0;border-radius:10px;border-bottom:3px solid #0b0f0c;padding:10px;font:700 15px system-ui,sans-serif;background:var(--grass,#5fb03c);color:#10240a;cursor:pointer}'+
    '.kpBar{display:block;height:12px;background:#0c100d;border:2px solid #0b0f0c;border-radius:6px;overflow:hidden;margin:3px 0;max-width:420px}.kpBar i{display:block;height:100%}'+
    '.row.kpLock{opacity:.6}.row.kpReady{border-left-color:#5fb03c}'+
    '.kpHead{border-radius:12px;padding:10px 12px;margin:2px 0 8px;color:#10140f;font:600 14px system-ui,sans-serif}.kpHead b{display:block;font:400 17px var(--f-display,system-ui);letter-spacing:.04em}');
  const box=document.createElement('div');box.id='kpBox';box.hidden=true;document.body.appendChild(box);
  let pendRecap=null,boxFromPlay=false;
  function recapHtml(r){
    return'<div class="card"><h2 style="color:'+r.col+'">Rückblick: Kapitel '+r.no+'</h2><div class="sub">„'+G.esc(r.name)+'“ ist vorbei. Das hast du geschafft:</div>'+
      '<div class="st"><div><b>'+r.stars+' / '+r.max+'</b>Sterne</div><div><b>'+r.tasks+' / '+r.of+'</b>Aufgaben</div><div><b>'+G.fmt(r.kills)+'</b>Zombies</div><div><b>'+r.steps+' / '+TRACK.length+'</b>Belohnungen</div></div>'+
      (r.late&&r.late.length?'<div class="sub">Noch nicht abgeholt, jetzt bekommen: '+r.late.map(G.esc).join(', ')+'.</div>':'')+
      '<div class="sub">Jetzt beginnt das neue Kapitel „'+G.esc(chapter().theme.name)+'“.</div><button type="button" data-k="ok">Weiter</button></div>';}
  function showRecap(r){pendRecap=r;tryShow();}
  function tryShow(){if(!pendRecap||!box.hidden)return;if(G.state!=='play')return;
    boxFromPlay=true;G.setState('modal');box.innerHTML=recapHtml(pendRecap);box.hidden=false;pendRecap=null;}
  function closeBox(){if(box.hidden)return;box.hidden=true;if(boxFromPlay&&G.state==='modal')G.setState('play');boxFromPlay=false;}
  box.addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(b||e.target===box)closeBox();});
  addEventListener('keydown',e=>{if(!box.hidden&&(e.code==='Escape'||e.code==='Enter')){e.preventDefault();e.stopImmediatePropagation();closeBox();}},true);

  /* ---------- Laufen, Schwimmen, Spielzeit ---------- */
  let pollT=0;
  HOOK.start.push(()=>{last={};lx=null;data();sync();syncLooks();pollT=0;});
  HOOK.update.push(dt=>{
    if(lx!==null){const m=Math.hypot(P.x-lx,P.z-lz);if(m<2&&P.moving){walkAcc+=m;}}lx=P.x;lz=P.z;
    playAcc+=dt;if(P.inWater)swimAcc+=dt;
    pollT-=dt;if(pollT>0)return;pollT=.5;
    sync();
    if(walkAcc>=1){const n=Math.floor(walkAcc/.75);if(n>0){inc('walk',n);walkAcc-=n*.75;}}   // ein Schritt ist etwa 0,75 Blöcke (Vorschlag)
    if(playAcc>=60){inc('play',1);playAcc-=60;}
    if(swimAcc>=1){const n=Math.floor(swimAcc);inc('swim',n);swimAcc-=n;}
    srcPoll();tryShow();
  });

  /* ---------- Reiter „Kapitel“ ---------- */
  const taskTxt=t=>KIND[t[0]].replace('{n}',G.fmt(t[1]));
  const cls=(h,c)=>c?h.replace('class="row','class="row '+c):h;
  function render(){
    const ch=chapter(),th=ch.theme,d=data();if(d.idx!==ch.idx)sync();
    const s=stars(d),st=stepOf(s),mx=maxStars(th);
    let h='<div class="kpHead" style="background:'+th.col+'"><b>Kapitel '+ch.no+': '+G.esc(th.name)+'</b>'+G.esc(th.txt)+' Noch '+ch.left+(ch.left===1?' Tag.':' Tage.')+'</div>';
    h+=G.row(st>=TRACK.length,G.swt(th.col),s+' von '+mx+' Sternen','<span class="kpBar"><i style="width:'+Math.min(100,s/NEED[NEED.length-1]*100).toFixed(1)+'%;background:'+th.col+'"></i></span>'+
      (st<TRACK.length?'Noch '+(NEED[st]-s)+(NEED[st]-s===1?' Stern':' Sterne')+' bis zur nächsten Belohnung.':'Alle Belohnungen erreicht!'),'');
    h+=G.grp('Aufgaben · jede Aufgabe gibt Sterne');
    th.tasks.forEach((t,i)=>{const n=Math.min(d.cnt[t[0]]||0,t[1]),ok=n>=t[1];
      h+=G.row(ok,G.swt(ok?'#f4c430':'#2c3b31'),taskTxt(t),(ok?'Geschafft! ':G.fmt(n)+' von '+G.fmt(t[1])+' · ')+'<b style="color:#f4c430">'+'★'.repeat(t[2])+'</b>','');});
    h+=G.grp('Belohnungen dieses Kapitels · alles gratis');
    TRACK.forEach((r,i)=>{const got=!!d.got[i],ready=!got&&st>i,q=info(i);
      h+=cls(G.row(got,G.swt(q.col),'Stufe '+(i+1)+': '+q.txt,got?'':ready?'Bereit zum Abholen':'Ab '+NEED[i]+(NEED[i]===1?' Stern':' Sternen'),
        G.btn(got?'Abgeholt':ready?'Abholen':'Gesperrt','kap:claim:'+i,0,got||!ready)),got?'':ready?'kpReady':'kpLock');});
    const tl=Object.keys(d.titles);
    h+=G.grp('Titel · steht bei Mitspielern über deinem Namen');
    if(!tl.length)h+=G.row(false,G.swt('#2c3b31'),'Noch kein Titel','Den ersten Titel gibt es auf der letzten Stufe eines Kapitels.','');
    else{h+=G.row(!d.title,G.swt('#3a4a3f'),'Kein Titel','',G.act(d.title?'Wählen':'Gewählt','kap:title:',!d.title));
      tl.forEach((t,i)=>{h+=G.row(d.title===t,G.swt('#ffd24a'),G.esc(t),'',G.act(d.title===t?'Gewählt':'Wählen','kap:title:'+i,d.title===t));});}
    h+=G.grp('Rückblick auf frühere Kapitel');
    if(!d.hist.length)h+=G.row(false,'','Noch kein Kapitel beendet','Am Ende jedes Kapitels siehst du hier, was du geschafft hast.','');
    d.hist.forEach((r,i)=>{h+=G.row(r.steps>=TRACK.length,G.swt(r.col),'Kapitel '+r.no+': '+G.esc(r.name),r.stars+' von '+r.max+' Sternen · '+r.tasks+' von '+r.of+' Aufgaben · '+G.fmt(r.kills)+' Zombies',
      G.act('Ansehen','kap:recap:'+i));});
    h+=G.grp('Nächste Kapitel');
    for(let k=1;k<=2;k++){const nt=THEMES[(((ch.idx+k)%THEMES.length)+THEMES.length)%THEMES.length];
      h+=G.row(false,G.swt(nt.col),'Kapitel '+(ch.no+k)+': '+nt.name,'beginnt in '+(ch.left+LEN*(k-1))+' Tagen','');}
    return h;}
  G.invTab({id:'kapitel',label:'Kapitel',render});
  G.tabExt('pass',()=>{const ch=chapter(),d=data(),s=stars(d);
    return G.grp('Kapitel')+G.row(false,G.swt(ch.theme.col),'Kapitel '+ch.no+': '+ch.theme.name,s+' von '+maxStars(ch.theme)+' Sternen · noch '+ch.left+' Tage · gibt extra Pass-Punkte',G.act('Ansehen','kap:open'));});
  HOOK.shopAct.push((k,a)=>{
    if(k!=='kap')return false;const d=data();
    if(a[1]==='claim')claim(+a[2]);
    else if(a[1]==='title'){const tl=Object.keys(d.titles);d.title=a[2]===''||a[2]===undefined?'':tl[+a[2]]||'';G.SND.buy&&G.SND.buy();}
    else if(a[1]==='recap'){const r=d.hist[+a[2]];if(r){if(G.state!=='play')G.setState('play');pendRecap=r;setTimeout(tryShow,0);}}
    else if(a[1]==='open')G.openInv('kapitel');
    return true;});
  if(G.achDef){
    G.achDef('kap_1','Kapitel-Held','Hol dir alle Belohnungen eines Kapitels',()=>Object.keys(data().got).length>=TRACK.length||data().hist.some(r=>r.steps>=TRACK.length),3);
    G.achDef('kap_t','Mit Titel','Bekomme deinen ersten Kapitel-Titel',()=>Object.keys(data().titles).length>0,2);
  }

  G.shared.kapitel={THEMES,KIND,NEED,TRACK,EPOCH,LEN,chapter,data,stars:()=>stars(data()),step:()=>stepOf(stars(data())),claim,info,inc,sync,finish,render,
    setNow(f){nowFn=f||(()=>new Date());},closeBox,get boxOpen(){return!box.hidden;},coinsFor};
});
