/* Lasso-Ranch (Wunsch des Erfinders, 4.12.): ein seltenes Minispiel.
   Beim Besiegen von Zombies in einer Hauptwelt erscheint selten ein buntes Lasso-Tor (etwa 60 s lang).
   Hinein geht es in die Zombie-Ranch, eine kleine versteckte Welt: Wiese mit Zaun, in der Mitte eine Koppel mit Tor.
   Harmlose Ranch-Zombies laufen herum und fliehen. Mit dem Lasso fängt man sie (Schlag, Taste L, am Handy Knopf „Lasso“),
   zieht sie hinter sich her und bringt sie in die Koppel. Das gibt viel XP. Sie zerren und können sich losreißen,
   Schlag während sie zerren zieht das Seil wieder fest. Eine Runde dauert 2 Minuten.
   An der Ranch-Werkbank stellt man bessere Lassos her (Hanf von der Wiese, Ranch-Marken fürs Fangen, dazu Wolle oder Eisenerz).
   Mehrspieler: Das Tor sehen alle in derselben Welt. In der Ranch sieht man die Lassos der anderen, die Fänge zählen fürs Team.
   Die Ranch-Zombies sind eigene Figuren, keine echten Zombies (G.zombies bleibt leer).
   Alle Zahlen, Namen und Texte sind Vorschläge. Für Tests: G.shared.lasso (ganz unten). */
MVZ.mod('lasso',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd,fmt=G.fmt,hex=G.hex,TAU=Math.PI*2;
  const err=e=>console.error('Mod-Fehler',e);
  const call=(f,d)=>{try{return f();}catch(e){return d;}};

  /* ================= Werte (Vorschlag) ================= */
  const CFG={
    chance:.004,            // Chance pro besiegtem Zombie in einer Hauptwelt
    cooldown:240,           // so viele Sekunden nach einem Tor kommt kein neues
    torLife:60,             // so lange bleibt das Tor offen
    time:120,intro:3,       // Rundenzeit, Countdown
    herd:10,penMax:14,      // so viele freie Zombies auf der Wiese, so viele bleiben sichtbar in der Koppel
    flee:6.5,               // so nah, dann laufen sie weg
    rope:3.2,               // Seil-Länge beim Ziehen
    xp:.05,                 // XP je Fang: 5 % eines Levels mal Sorte
    streak:.1,streakMax:10, // Serie: +10 % je Fang ohne Losreißen, höchstens +100 %
    team:.25,               // Fang eines Mitspielers: 25 % davon für dich
    ruck:.5,regen:.06,reel:.16,reelCd:.35,   // Halt: Verlust pro Sekunde beim Zerren (mal Kraft, geteilt durch Halt), Erholung, Festziehen
    hanf:[1,2],hanfGrow:30, // Hanf pro Pflanze, nachwachsen in Sekunden
    vipLv:3,vipCd:600       // höchste VIP-Stufe: Ranch jederzeit über Menü oder Inventar, einmal alle 10 Minuten
  };
  const KINDS={
    flitz:{name:'Flitzer',size:.82,speed:4.3,weight:.7,tug:.8,xp:.8,marks:1,w:30,
      col:{leg:[.22,.34,.7],arm:[.55,.82,.42],body:[.86,.3,.25],head:[.6,.86,.45]},hat:[.93,.8,.42],band:[.9,.2,.2]},
    normal:{name:'Ranch-Zombie',size:1,speed:3.5,weight:1,tug:1,xp:1,marks:1,w:45,
      col:{leg:[.25,.4,.75],arm:[.42,.68,.32],body:[.28,.45,.8],head:[.47,.74,.36]},hat:[.82,.66,.32],band:[.95,.85,.2]},
    brumm:{name:'Brummer',size:1.35,speed:2.6,weight:1.8,tug:1.5,xp:2.5,marks:3,w:22,
      col:{leg:[.38,.26,.16],arm:[.33,.55,.27],body:[.52,.36,.22],head:[.36,.6,.3]},hat:[.45,.3,.18],band:[.3,.5,.9]},
    gold:{name:'Goldi',size:.95,speed:4.6,weight:1,tug:1.2,xp:4,marks:5,w:3,
      col:{leg:[.85,.65,.15],arm:[.98,.84,.3],body:[1,.78,.2],head:[1,.88,.4]},hat:[1,1,1],band:[.9,.3,.8]}};
  const LASSOS=[
    {name:'Strick-Lasso',col:'#c9a46a',range:7,hold:1,cd:1.1,n:1,cost:null},
    {name:'Hanf-Lasso',col:'#8fbf4a',range:8.5,hold:1.3,cd:.95,n:1,cost:{hanf:6,rmarke:4,extra:0}},
    {name:'Woll-Lasso',col:'#efe4cf',range:10,hold:1.7,cd:.8,n:1,cost:{hanf:10,rmarke:8,extra:3}},
    {name:'Ketten-Lasso',col:'#9aa4ad',range:12,hold:2.2,cd:.7,n:1,cost:{hanf:14,rmarke:14,extra:5}},
    {name:'Regenbogen-Doppellasso',col:'#e64ac0',range:14,hold:2.8,cd:.55,n:2,cost:{hanf:20,rmarke:24,extra:8}}];
  const EXTRA=['wolle','eisenerz'];   // „Wolle oder Eisenerz“: beides zählt
  const RAINBOW=[[.95,.25,.25],[1,.6,.15],[1,.9,.2],[.35,.85,.3],[.25,.6,1],[.6,.35,.95]];

  /* ================= Die Ranch-Welt ================= */
  const MW=48,MH=20;
  const MEAD={x0:40,z0:8,x1:104,z1:72};
  const PEN={x0:67,z0:35,x1:77,z1:45,gx0:70,gx1:74,cx:72,cz:40};
  const BARN={x0:67,z0:27.5,x1:77,z1:33};
  const START={x:72,z:62,yaw:0};
  const BENCH={x:62,z:61};
  const EXIT={x:82,z:61};
  const BALES=[[52,20],[54,21.5],[92,24],[48,52],[96,54]];
  const TROUGH={x0:79,z0:37,x1:80.2,z1:41};
  const map=[];for(let z=0;z<MH;z++){let r='';for(let x=0;x<MW;x++){r+=(x<=6&&z>=13)?'S':(x>=10&&x<=25&&z>=2&&z<=17)?'G':'W';}map.push(r);}
  const trees=[[44,12],[100,12],[44,68],[100,68],[58,14],[88,66]];
  const idx=G.WORLDS.push({name:'Zombie-Ranch',label:'Ranch',lasso:true,mapPrice:0,walls:false,noReset:true,ext:false,col:'#d9a441',
    spawn:START,hint:'Fang die Ranch-Zombies mit dem Lasso und bring sie in die Koppel!',map,spawners:[],trees,portals:[]})-1;
  const here=()=>G.S.world===idx;
  const mainW=w=>w<6||!!(G.WORLDS[w]&&G.WORLDS[w].main);

  /* ================= Material ================= */
  G.matDef('hanf','Hanf','#9bbf4a','Wächst auf der Zombie-Ranch. Für Lassos.');
  G.matDef('rmarke','Ranch-Marke','#d9a441','Gibt es fürs Fangen auf der Zombie-Ranch.');

  /* ================= Speicher ================= */
  const DEF={has:false,lv:0,best:0,runs:0,caught:0,big:0,gold:0,tors:0,bestStreak:0,from:-1,fx:0,fz:0,inside:false,vipT:0,vipRuns:0};
  let dd=null;
  function D(){const m=G.S.mods;if(!dd||!m||m.lasso!==dd)dd=G.data('lasso',DEF);return dd;}
  const peek=()=>(G.S.mods&&G.S.mods.lasso)||DEF;
  const LS=()=>LASSOS[clamp(D().lv|0,0,LASSOS.length-1)];

  /* ================= Zustand ================= */
  let tor=null;            // {w,x,z,life,remote}
  let lastTor=-1e9;        // G.time beim letzten Tor
  let R=null;              // laufender Besuch
  let leaving=false,back=null;
  const herd=[];           // eigene Ranch-Zombies {k,x,z,y,yaw,st:'free'|'held'|'pen',vx,vz,walk,wt,tx,tz,g,ruck,ruckT,fade}
  const flies=[];          // fliegende Schlingen {t,dur,tz:ziel,ex,ez,hit}
  const later=[];
  let throwCd=0,reelCd=0,tipCam=null,spawnT=0;
  const remote=new Map();  // Mitspieler in der Ranch: id -> {r:[[x,z,k,yaw]],c,t}
  const later2=(t,f)=>later.push([t,f]);

  function pickKind(){let s=0;for(const k in KINDS)s+=KINDS[k].w;let r=Math.random()*s;for(const k in KINDS){r-=KINDS[k].w;if(r<=0)return k;}return 'normal';}
  function inPen(x,z,m){m=m||0;return x>PEN.x0+m&&x<PEN.x1-m&&z>PEN.z0+m&&z<PEN.z1-m;}
  function freeSpot(minP){
    for(let i=0;i<40;i++){const x=rnd(MEAD.x0+3,MEAD.x1-3),z=rnd(MEAD.z0+3,MEAD.z1-3);
      if(hyp(x-PEN.cx,z-PEN.cz)<11||(x>BARN.x0-2&&x<BARN.x1+2&&z>BARN.z0-2&&z<BARN.z1+2))continue;
      if(minP&&hyp(x-P.x,z-P.z)<minP)continue;return{x,z};}
    return{x:MEAD.x0+6,z:MEAD.z0+6};}
  function addZombie(k,x,z){const p=x===undefined?freeSpot(9):{x,z};
    const o={k:k||pickKind(),x:p.x,z:p.z,y:0,yaw:Math.random()*TAU,st:'free',vx:0,vz:0,walk:Math.random()*6,wt:0,tx:p.x,tz:p.z,g:1,ruck:0,ruckT:1,fade:0,pop:.5};
    herd.push(o);return o;}
  function fillHerd(){let n=herd.filter(z=>z.st!=='pen').length;while(n<CFG.herd){addZombie();n++;}}

  /* Hanf auf der Wiese (feste Plätze, wachsen nach) */
  const HANF=[];
  {let s=91;const R0=()=>{s=(s*16807)%2147483647;return s/2147483647;};
    while(HANF.length<10){const x=MEAD.x0+4+R0()*(MEAD.x1-MEAD.x0-8),z=MEAD.z0+4+R0()*(MEAD.z1-MEAD.z0-8);
      if(hyp(x-PEN.cx,z-PEN.cz)<12||hyp(x-START.x,z-START.z)<5||hyp(x-BENCH.x,z-BENCH.z)<4||hyp(x-EXIT.x,z-EXIT.z)<4)continue;
      if(BALES.some(b=>hyp(b[0]-x,b[1]-z)<3)||trees.some(t=>hyp(t[0]-x,t[1]-z)<3))continue;HANF.push({x,z,g:1});}}

  /* ================= Tor in der Hauptwelt ================= */
  function blockedNow(){
    const sh=G.shared;
    return call(()=>{
      if(!mainW(G.S.world))return 'Welt';
      if(sh.boss&&sh.boss.active)return 'Boss';if(sh.dragon&&sh.dragon.active)return 'Boss';
      for(const k of['frost','swamp','castle'])if(sh[k]&&sh[k].boss)return 'Boss';
      if(sh.defense&&sh.defense.active)return 'Verteidigung';
      if(sh.invasion&&sh.invasion.active)return 'Invasion';
      if(sh.soccer&&sh.soccer.match)return 'Fußball';
      if(sh.parkour&&sh.parkour.active)return 'Parkour';
      if(sh.arena&&sh.arena.active)return 'Arena';
      if(sh.modes&&(sh.modes.horde||sh.modes.hunt))return 'Modus';
      return '';},'Fehler');
  }
  function torSpot(x,z){
    const pr={x,z,y:0};
    for(let i=0;i<30;i++){if(i===20){x=P.x;z=P.z;}
      if(G.tileAt(pr.x,pr.z)==='G'&&!G.inLager(pr.x,pr.z)&&Math.abs(G.groundAt(pr.x,pr.z))<.01){G.collide(pr,1.4,false);if(G.tileAt(pr.x,pr.z)==='G'&&!G.inLager(pr.x,pr.z))return{x:pr.x,z:pr.z};}
      const a=Math.random()*TAU,rr=1+(i%20)*.5;pr.x=x+Math.cos(a)*rr;pr.z=z+Math.sin(a)*rr;}
    return null;}
  function spawnTor(x,z,life,quiet,remoteMsg){
    const p=torSpot(x,z);if(!p)return null;
    tor={w:G.S.world,x:p.x,z:p.z,life:life||CFG.torLife,spin:0,remote:!!remoteMsg};lastTor=G.time;
    IT_TOR.x=p.x;IT_TOR.z=p.z;
    if(!quiet){G.banner('Ein Lasso-Tor!');G.toast('Ein buntes Lasso-Tor ist erschienen! Geh hinein, bevor es verschwindet.');
      [784,988,1175,1568].forEach((f,i)=>setTimeout(()=>G.beep(f,.12,'triangle',.05),i*90));}
    G.puff(p.x,1.5,p.z,[1,.8,.3],16);
    if(!remoteMsg)send({t:'tor',x:+p.x.toFixed(2),z:+p.z.toFixed(2),s:Math.round(tor.life)});
    return tor;}
  function clearTor(){tor=null;IT_TOR.x=-999;IT_TOR.z=-999;}
  HOOK.kill.push((z,reward)=>{
    if(!reward||tor||here())return;
    if(G.time-lastTor<CFG.cooldown)return;
    if(blockedNow())return;
    if(Math.random()>=CFG.chance*(api.chanceMul||1))return;
    spawnTor(z.x,z.z);
  });
  const IT_TOR={id:'lassoTor',x:-999,z:-999,r:2.8,txt:'Rechtsklick: Durch das Lasso-Tor',tt:'Antippen: Durch das Lasso-Tor',use(){enter();}};

  /* ================= Reisen ================= */
  function canEnter(){
    if(here())return 'x';
    if(!tor||tor.w!==G.S.world||!mainW(G.S.world))return 'Hier ist kein Lasso-Tor.';
    if(G.state!=='play')return 'x';
    const b=blockedNow();if(b&&b!=='Welt')return 'Das geht gerade nicht. Erst den Kampf beenden.';
    return '';}
  /* Höchste VIP-Stufe: Ranch ohne Tor starten (Menü „...“ oder Inventar „Modi“) */
  const isVip=()=>(G.S.vipLv|0)>=CFG.vipLv;
  const vipWait=()=>Math.max(0,Math.ceil((((D().vipT||0)+CFG.vipCd*1000)-Date.now())/1000));
  function vipWhy(){
    if(!isVip())return 'Die Lasso-Ranch jederzeit gibt es ab VIP-Stufe '+CFG.vipLv+'.';
    if(here())return 'Du bist schon auf der Ranch.';
    if(!mainW(G.S.world))return 'Das geht nur in deinen Welten.';
    const b=blockedNow();if(b)return 'Das geht gerade nicht. Erst den Kampf beenden.';
    const w=vipWait();if(w>0)return 'Die Ranch ist gleich wieder offen: noch '+(w>=60?Math.ceil(w/60)+' min':w+' s')+'.';
    return '';}
  function vipStart(){
    const why=vipWhy();if(why){G.toast(why);G.SND.no&&G.SND.no();return false;}
    if(G.state==='shop'||G.state==='modal')G.setState('play');
    if(G.state!=='play')return false;
    const d=D();d.vipT=Date.now();d.vipRuns=(d.vipRuns|0)+1;
    return enter({x:P.x,z:P.z});}
  /* 13.12. Mehrspieler (mods/mp.js): Geht einer in die Ranch, kommen alle mit (jeder fängt seine eigene Herde, eigene Belohnung). */
  const mpGate=(n,a,o)=>{try{const m=G.shared.mp;return !!(m&&m.gate&&m.gate(n,a,o));}catch(e){return false;}};
  const mpWho=id=>{try{return G.shared.mp.nameOf(id);}catch(e){return'Ein Mitspieler';}};
  (G.mpEvents=G.mpEvents||{})['lasso:enter']={fn:(x,i)=>{const at=x.a&&x.a[0];if(i.mine){enter(at||undefined);return;}
    if(here()||i.late)return;const b=blockedNow();if(G.state!=='play'||!mainW(G.S.world)||(b&&b!=='Welt')){G.toast(mpWho(i.from)+' ist auf der Lasso-Ranch. Du kannst gerade nicht mit.');return;}
    G.toast(mpWho(i.from)+' geht auf die Lasso-Ranch. Du kommst mit!');enter({x:+P.x.toFixed(2),z:+P.z.toFixed(2)});}};
  function enter(at){
    const why=at?(here()?'x':''):canEnter();if(why){if(why!=='x'){G.toast(why);G.SND.no&&G.SND.no();}return false;}
    if(mpGate('lasso:enter',[at?{x:+at.x.toFixed(2),z:+at.z.toFixed(2)}:null]))return true;
    const S=G.S,d=D(),from=S.world;
    d.from=from;if(at){d.fx=at.x;d.fz=at.z;}else{d.fx=tor.x;d.fz=tor.z+2.2;d.tors++;}d.inside=true;d.runs++;if(S.maps)S.maps[idx]=true;
    clearTor();
    leaving=true;try{G.travel(idx);}finally{leaving=false;}
    R={from,t:CFG.time,intro:CFG.intro,caught:0,big:0,gold:0,streak:0,bestStreak:0,xp:0,marks:0,team:0,teamXp:0,over:false,shown:false,lost:0};
    herd.length=0;flies.length=0;remote.clear();for(const h of HANF)h.g=1;fillHerd();spawnT=0;throwCd=0;
    let first=false;if(!d.has){d.has=true;d.lv=Math.max(0,d.lv|0);first=true;}
    G.giveTool('lasso');const i=S.hot.indexOf('lasso');if(i>=0){S.sel=i;G.resetSig&&G.resetSig();}
    try{G.shared.album&&G.shared.album.give('lso_tor');}catch(e){}
    if(!introHint())G.banner('Zombie-Ranch!');
    G.toast(first?'Du bekommst ein Strick-Lasso! Fang die Zombies und bring sie in die Koppel in der Mitte.':'Fang die Zombies und bring sie in die Koppel in der Mitte!');
    if(first)later2(3.4,()=>G.toast(G.touch?'Tipp: Drück „Lasso“ zum Werfen. Zerrt ein Zombie, drück schnell noch mal!':'Tipp: Schlag oder L wirft das Lasso. Zerrt ein Zombie, drück schnell noch mal!'));
    camOn();
    G.save();
    return true;}
  /* Feinschliff: Start-Hinweis (mods/spielrahmen.js) während des Countdowns, große Zahlen statt Banner */
  const SRr=()=>{const r=G.shared.rahmen;return r&&!r.quick?r:null;};
  function introHint(){const r=SRr();if(!r||!R)return false;const rr=R;
    r.intro({id:'lasso',title:'Zombie-Ranch',col:'#c98a4a',hold:CFG.intro+.4,count:0,freeze:false,alive:()=>R===rr&&here(),
      goal:'Fang Zombies mit dem Lasso und bring sie in die Koppel in der Mitte.',
      pc:'Schlag oder L wirft das Lasso. Zerrt ein Zombie, schnell noch mal drücken.',touch:'„Lasso“ wirft. Zerrt ein Zombie, schnell noch mal drücken.'});return true;}
  /* Vorschlag: Medaille für die Runde nach Fängen (Bronze ab 3, Silber ab 6, Gold ab 10) */
  const MEDAL=[[10,'Gold','#ffd24a'],[6,'Silber','#d6dbe3'],[3,'Bronze','#d58a4c']];
  const canAgain=()=>isVip()&&vipWait()<=0&&here();
  function againRound(){if(!canAgain()||!R)return false;const d=D();d.vipT=Date.now();d.vipRuns=(d.vipRuns|0)+1;closeAll();
    R={from:R.from,t:CFG.time,intro:CFG.intro,caught:0,big:0,gold:0,streak:0,bestStreak:0,xp:0,marks:0,team:0,teamXp:0,over:false,shown:false,lost:0};
    herd.length=0;flies.length=0;for(const h of HANF)h.g=1;fillHerd();spawnT=0;throwCd=0;introHint();return true;}
  function goBack(camp){
    const d=D(),to=d.from>=0&&G.WORLDS[d.from]&&mainW(d.from)?d.from:0;
    d.inside=false;
    leaving=true;try{if(G.S.world!==to)G.travel(to);}finally{leaving=false;}
    if(!camp&&d.from===to){const pr={x:d.fx,z:d.fz,y:0};G.collide(pr,.5,false);if(G.tileAt(pr.x,pr.z)!=='W'){P.x=pr.x;P.z=pr.z;P.y=Math.max(0,G.groundAt(pr.x,pr.z));}}
    P.protect=Math.max(P.protect||0,4);
    d.from=-1;}
  function leave(){
    if(!here())return false;
    if(R&&!R.over)finish(true);
    closeAll();
    G.takeTool('lasso');R=null;herd.length=0;flies.length=0;
    goBack(false);
    later2(1.2,()=>G.toast('Du bist zurück. Gut gemacht, Cowboy!'));
    G.save();return true;}
  HOOK.world.push(i=>{
    if(i!==idx){clearTor();if(R&&!leaving){   // von außen weggeholt (zum Beispiel Mitspieler-Gastgeber reist)
        if(!R.over)finish(true);R=null;herd.length=0;flies.length=0;closeAll();D().inside=false;G.takeTool('lasso');}}
    else{for(const z of G.zombies)z.dead=true;}
    remote.clear();setBtn();try{drawHud();}catch(e){}
  });
  HOOK.death.push(()=>{if(here()){back=true;if(R&&!R.over)finish(true);}});
  HOOK.respawn.push(()=>{if(!back)return;back=null;R=null;herd.length=0;G.takeTool('lasso');goBack(true);});
  HOOK.start.push(()=>{
    try{const rc=G.shared.records;if(rc&&rc.CAT&&!rc.CAT.lasso)rc.CAT.lasso={name:'Meiste Ranch-Zombies in einer Runde',low:false};}catch(e){}
    dd=null;R=null;tor=null;clearTor();herd.length=0;flies.length=0;later.length=0;back=null;closeAll();
    const d=D();
    if(G.S.world===idx||d.inside){G.takeTool('lasso');goBack(false);later2(2,()=>G.toast('Die Zombie-Ranch ist zu. Du bist wieder zurück.'));}
    else G.takeTool('lasso');
    setBtn();
  });

  /* ================= Werfen und Ziehen ================= */
  const held=()=>herd.filter(z=>z.st==='held');
  function fwd(){return[Math.sin(P.yaw),-Math.cos(P.yaw)];}
  /* Gegner-Stufe (mods/cam.js, G.shared.diff): leicht, mittel, schwer. Schwer ist das alte Tempo (Vorschlag) */
  const DIFF=[{sp:.7,tug:.5,flee:.8},{sp:.8,tug:.65,flee:.85},{sp:.92,tug:.85,flee:.95}];   // Vorschlag 5.12.: mittel weicher, schwer etwas unter dem alten Spiel
  const DK=()=>{try{const d=G.shared.diff;return d?d.k(DIFF):DIFF[0];}catch(e){return DIFF[0];}};
  /* Vogelperspektive (mods/cam.js) für den ganzen Besuch auf der Ranch */
  function camOn(){try{const c=G.shared.cam;if(!c)return;c.top({bounds:MEAD,owner:'lasso',tap:true,alive:()=>here(),
      targets:()=>herd.filter(z=>z.st==='free'),aimR:LS().range});}catch(e){err(e);}}
  function target(){
    const L=LS(),[fx,fz]=fwd();let best=null,bs=1e9;
    try{const tp=G.shared.cam&&G.shared.cam.tapPoint();if(tp){for(const z of herd){if(z.st!=='free'||flies.some(f=>f.z===z))continue;const d=hyp(z.x-P.x,z.z-P.z),e=hyp(z.x-tp.x,z.z-tp.z);if(d>L.range||e>3)continue;if(e<bs){bs=e;best=z;}}if(best)return best;bs=1e9;}}catch(e){}
    for(const z of herd){if(z.st!=='free'||flies.some(f=>f.z===z))continue;
      const dx=z.x-P.x,dz=z.z-P.z,d=hyp(dx,dz);if(d>L.range)continue;
      const dot=d>.01?(dx*fx+dz*fz)/d:1;if(d>2.5&&dot<.5)continue;
      const sc=d*(1.6-dot);if(sc<bs){bs=sc;best=z;}}
    return best;}
  function use(){
    if(!here())return false;
    P.atkCd=Math.max(P.atkCd||0,.18);P.swing=.0001;
    if(!R||R.intro>0){if(R&&R.intro>0)G.toast('Gleich geht es los!');return false;}
    if(R.over){G.toast('Die Runde ist vorbei. Geh zur Werkbank oder zum Heimweg-Tor.');return false;}
    const hs=held(),L=LS();
    const rucking=hs.some(z=>z.ruck>0);
    if(hs.length&&(rucking||hs.length+flies.length>=L.n)){return reel();}
    if(throwCd>0){if(hs.length)return reel();return false;}
    if(hs.length+flies.length>=L.n)return false;
    const z=target();
    throwCd=L.cd;
    const t=tipWorld();
    if(z){const d=hyp(z.x-P.x,z.z-P.z);flies.push({t:0,dur:.18+d/26,z,ex:z.x,ez:z.z,sx:t[0],sy:t[1],sz:t[2]});}
    else{const [fx,fz]=fwd();flies.push({t:0,dur:.18+L.range/26,z:null,ex:P.x+fx*L.range*.85,ez:P.z+fz*L.range*.85,sx:t[0],sy:t[1],sz:t[2]});}
    G.beep(520,.12,'triangle',.04,260);G.noise&&G.noise(.12,.03,1800);
    return true;}
  function reel(){
    if(reelCd>0)return false;reelCd=CFG.reelCd;
    let any=false;for(const z of held()){z.g=Math.min(1,z.g+CFG.reel);any=true;if(z.ruck>0)z.ruck=Math.max(0,z.ruck-.25);}
    if(any){G.beep(300,.06,'square',.035,120);}
    return any;}
  function hook(z){
    z.st='held';z.g=1;z.ruck=0;z.ruckT=rnd(.6,1.3);z.pop=.4;
    G.beep(880,.08,'triangle',.05);G.floatText(z.x,2.3*KINDS[z.k].size,z.z,'Gefangen am Seil!','gain');}
  function lose(z){
    z.st='free';z.g=1;z.ruck=0;z.flee=2;
    if(R){R.streak=0;R.lost++;}
    G.floatText(z.x,2.2*KINDS[z.k].size,z.z,'Losgerissen!','dmg');G.beep(180,.18,'sawtooth',.04,-80);if(SRr())SRr().pop('Losgerissen!','bad',true);G.puff(z.x,1,z.z,[.8,.7,.5],6);}
  function xpBase(){return Math.max(1,G.xpNeed()*CFG.xp);}
  function caught(z){
    const K=KINDS[z.k];z.st='pen';z.g=1;z.ruck=0;z.wt=0;z.pop=.6;
    const d=D();
    if(R&&!R.over){
      R.streak++;R.bestStreak=Math.max(R.bestStreak,R.streak);
      const mul=1+Math.min(R.streak-1,CFG.streakMax)*CFG.streak,xp=Math.round(xpBase()*K.xp*mul);
      R.caught++;R.xp+=xp;R.marks+=K.marks;if(z.k==='brumm')R.big++;if(z.k==='gold')R.gold++;
      G.gainXp(xp);G.mat('rmarke',K.marks);
      G.floatText(z.x,2.4*K.size,z.z,'+'+fmt(xp)+' XP','xp');if(SRr())SRr().pop('+1'+(z.k==='gold'?' Goldi':z.k==='brumm'?' Brummer':''),z.k==='gold'||z.k==='brumm'?'gold':'good',true);
      if(R.streak>=2)G.floatText(PEN.cx,3.2,PEN.cz,'Serie '+R.streak+'!','gain');
      d.caught++;if(z.k==='brumm')d.big++;if(z.k==='gold')d.gold++;d.bestStreak=Math.max(d.bestStreak|0,R.streak);
      send({t:'c',k:z.k});
    }
    try{const A=G.shared.album;if(A){if(z.k==='brumm')A.give('lso_big');if(z.k==='gold')A.give('lso_gold');}}catch(e){}
    G.puff(z.x,1.2,z.z,[1,.85,.3],14);G.SND.coin();setTimeout(()=>G.beep(1175,.1,'triangle',.05),90);
    const pen=herd.filter(q=>q.st==='pen');
    if(pen.length>CFG.penMax){const o=pen[0];o.fade=.01;}
    spawnT=Math.max(spawnT,1.2);
  }

  /* ================= Bewegung ================= */
  const probe={x:0,z:0,y:0};
  function stayIn(z,r){
    probe.x=z.x;probe.z=z.z;probe.y=0;G.collide(probe,r,true);z.x=probe.x;z.z=probe.z;
    z.x=clamp(z.x,MEAD.x0+.8,MEAD.x1-.8);z.z=clamp(z.z,MEAD.z0+.8,MEAD.z1-.8);}
  function moveZ(z,dt){
    const K=KINDS[z.k];
    if(z.pop>0)z.pop=Math.max(0,z.pop-dt);
    if(z.fade>0){z.fade+=dt;return;}
    let mx=0,mz=0,sp=0;
    const dx=z.x-P.x,dz=z.z-P.z,d=hyp(dx,dz)||.01;
    if(z.st==='free'){
      if(z.flee>0)z.flee-=dt;
      if(d<CFG.flee*DK().flee||z.flee>0){mx=dx/d;mz=dz/d;sp=K.speed*DK().sp*(d<3?1:.85);
        /* vom Rand weg lenken, sonst klebt er in der Ecke */
        const bx=z.x<MEAD.x0+5?1:z.x>MEAD.x1-5?-1:0,bz=z.z<MEAD.z0+5?1:z.z>MEAD.z1-5?-1:0;
        if(bx||bz){mx+=bx*1.3;mz+=bz*1.3;const sx=-dz/d,sz=dx/d,side=(z.x+z.z)%2<1?1:-1;mx+=sx*side*.8;mz+=sz*side*.8;}}
      else{z.wt-=dt;if(z.wt<=0){z.wt=rnd(2,4.5);const p=freeSpot(0);z.tx=z.x+clamp(p.x-z.x,-10,10);z.tz=z.z+clamp(p.z-z.z,-10,10);}
        const ex=z.tx-z.x,ez=z.tz-z.z,e=hyp(ex,ez);if(e>.5){mx=ex/e;mz=ez/e;sp=K.speed*.3;}}
      /* nicht in die Koppel laufen */
      if(inPen(z.x,z.z,-1.5)){const ox=z.x-PEN.cx,oz=z.z-PEN.cz,o=hyp(ox,oz)||1;mx+=ox/o*2;mz+=oz/o*2;}
    }else if(z.st==='held'){
      z.ruckT-=dt;
      if(z.ruck>0){z.ruck-=dt;mx=dx/d;mz=dz/d;sp=K.speed*DK().sp*.75;}
      else{mx=dx/d;mz=dz/d;sp=K.speed*.15;if(z.ruckT<=0){z.ruck=rnd(.6,.9);z.ruckT=rnd(1.4,2.8)+z.ruck;G.beep(140,.12,'sawtooth',.03,-40);}}
    }else if(z.st==='pen'){
      z.wt-=dt;if(z.wt<=0){z.wt=rnd(1.5,3.5);z.tx=rnd(PEN.x0+1.2,PEN.x1-1.2);z.tz=rnd(PEN.z0+1.2,PEN.z1-2.5);}
      const ex=z.tx-z.x,ez=z.tz-z.z,e=hyp(ex,ez);if(e>.3){mx=ex/e;mz=ez/e;sp=1.2;}
    }
    const ml=hyp(mx,mz);if(ml>0){mx/=ml;mz/=ml;}
    z.vx+=(mx*sp-z.vx)*Math.min(1,dt*6);z.vz+=(mz*sp-z.vz)*Math.min(1,dt*6);
    z.x+=z.vx*dt;z.z+=z.vz*dt;
    const v=hyp(z.vx,z.vz);if(v>.2){z.yaw=Math.atan2(z.vx,z.vz);z.walk+=dt*v*2.2;}
    if(z.st==='held'){
      /* Seil: zu weit, dann wird er mitgezogen */
      const L=CFG.rope*(K.size>1.2?1.15:1),ex=z.x-P.x,ez=z.z-P.z,e=hyp(ex,ez);
      let taut=false;if(e>L){z.x=P.x+ex/e*L;z.z=P.z+ez/e*L;taut=true;}
      stayIn(z,.38*K.size);
      const after=hyp(z.x-P.x,z.z-P.z);
      const stuck=after>L+2.2;
      const hold=LS().hold;
      if(z.ruck>0)z.g-=CFG.ruck*DK().tug*K.tug/hold*dt*(taut?1:.6)*(stuck?2.5:1);
      else z.g=Math.min(1,z.g+CFG.regen*dt-(stuck?.35*dt/hold:0));
      if(after>LS().range+4)z.g=0;
      if(z.g<=0)lose(z);
      else if(inPen(z.x,z.z,.4))caught(z);
    }else if(z.st==='pen'){z.x=clamp(z.x,PEN.x0+.6,PEN.x1-.6);z.z=clamp(z.z,PEN.z0+.6,PEN.z1-.6);}
    else stayIn(z,.38*K.size);
  }
  let hudT=0;
  HOOK.update.push(dt=>{
    hudT-=dt;if(hudT<=0){hudT=.1;try{drawHud();setBtn();}catch(e){err(e);}}
    for(let i=0;i<later.length;i++){const l=later[i];l[0]-=dt;if(l[0]<=0){later.splice(i--,1);try{l[1]();}catch(e){err(e);}}}
    if(tor){
      tor.life-=dt;tor.spin+=dt;
      if(tor.w!==G.S.world||tor.life<=0){if(tor.life<=0&&tor.w===G.S.world)G.toast('Das Lasso-Tor ist verschwunden.');clearTor();}
      else if(hyp(P.x-tor.x,P.z-tor.z)<.9&&G.state==='play'&&!G.inLager(P.x,P.z))enter();
    }
    if(!here())return;
    for(const z of G.zombies)if(!z.dead)z.dead=true;
    if(throwCd>0)throwCd-=dt;if(reelCd>0)reelCd-=dt;
    if(R&&!R.over){
      if(R.intro>0){const a=Math.ceil(R.intro);R.intro-=dt;const b=Math.ceil(R.intro);const sr=SRr();if(b!==a){if(b>0){if(sr)sr.num(b);else G.banner(String(b));G.beep(660,.08,'square',.04);}else{if(sr)sr.num('Los!','go');else G.banner('Los!');G.beep(990,.15,'square',.05);}}}
      else{R.t-=dt;if(R.t<=0){R.t=0;finish(false);}}
    }
    /* fliegende Schlingen */
    for(let i=flies.length-1;i>=0;i--){const f=flies[i];f.t+=dt;if(f.z&&f.z.st==='free'){f.ex=f.z.x;f.ez=f.z.z;}
      if(f.t>=f.dur){flies.splice(i,1);
        if(f.z&&f.z.st==='free'&&hyp(f.z.x-P.x,f.z.z-P.z)<=LS().range+1.5&&held().length<LS().n&&R&&!R.over)hook(f.z);
        else{G.puff(f.ex,.4,f.ez,[.85,.75,.5],4);}}}
    /* Zombies */
    for(const z of herd)moveZ(z,dt);
    for(let i=herd.length-1;i>=0;i--)if(herd[i].fade>.6)herd.splice(i,1);
    if(R&&!R.over){if(spawnT>0)spawnT-=dt;else fillHerd();}
    /* Ziehen bremst */
    let w=0,rk=false;for(const z of herd)if(z.st==='held'){w+=KINDS[z.k].weight;if(z.ruck>0)rk=true;}
    if(w>0)MOD.pSpeed*=1/(1+.22*w)*(rk?.8:1);
    /* Hanf */
    for(const h of HANF){if(h.g<1){h.g=Math.min(1,h.g+dt/CFG.hanfGrow);continue;}
      if(hyp(P.x-h.x,P.z-h.z)<1.4){h.g=0;const n=Math.round(rnd(CFG.hanf[0],CFG.hanf[1]));G.mat('hanf',n);G.floatText(h.x,1.3,h.z,'+'+n+' Hanf','gain');G.SND.coin();}}
    /* Mitspieler */
    netT-=dt;if(netT<=0){netT=.16;sendState();}
    for(const [k,v] of remote)if(G.time-v.t>4)remote.delete(k);
    if(G.sel!=='lasso'&&!G.camMode)tipCam=null;
  });
  HOOK.zombie.push(z=>{if(here()&&!z.dead)z.dead=true;});

  /* ================= Rundenende ================= */
  function finish(quiet){
    if(!R||R.over)return;R.over=true;R.t=0;
    for(const z of herd)if(z.st==='held')z.st='free';flies.length=0;
    const d=D(),rec=R.caught>(d.best|0);if(rec)d.best=R.caught;
    R.rec=rec;
    try{const rc=G.shared.records;if(rc&&rc.add&&R.caught>0)rc.add('lasso',R.caught,G.S.world);}catch(e){}
    try{G.shared.pass&&G.shared.pass.addPoints&&R.caught>0&&G.shared.pass.addPoints(Math.min(5,1+Math.floor(R.caught/4)));}catch(e){}
    G.save();
    if(quiet)return;
    G.banner('Zeit um!');G.SND.level&&G.SND.level();
    later2(1.2,()=>{if(R&&here())openEnd();});
  }

  /* ================= Fenster ================= */
  let win=null,winMode='',winT=0;
  G.css('#lsoWin .lsoMd{display:flex;align-items:center;gap:10px;margin:2px 0 4px}#lsoWin .lsoMd span{display:inline-flex;align-items:center;justify-content:center;width:52px;height:52px;border-radius:50%;border:4px solid #0b0f0c;font:400 24px var(--f-display,system-ui);color:#2a1d00}#lsoWin .lsoMd b{font:400 22px var(--f-display,system-ui);color:var(--gold,#f4c430)}#lsoWin .lsoMd i{font-style:normal;opacity:.8;font-size:13px}'+
    '#lsoWin .lsoBig{display:flex;gap:10px;flex-wrap:wrap;margin:6px 0 10px}#lsoWin .lsoBig div{flex:1 1 90px;background:#0000002a;border-radius:10px;padding:8px;text-align:center}'+
    '#lsoWin .lsoBig b{display:block;font:700 26px var(--f-display,system-ui);color:var(--gold,#f4c430)}#lsoWin .lsoBig i{font-style:normal;opacity:.8;font-size:12px}'+
    '#lsoWin .lsoNote{opacity:.8;font-size:13px;margin:6px 2px}#lsoWin .lsoMat{display:flex;gap:8px;flex-wrap:wrap;margin:4px 0 8px}#lsoWin .lsoMat span{background:#0000002a;border-radius:8px;padding:4px 8px;font-size:13px}'+
    '#lsoWin .lsoMat .no{color:#ff8a7a}#lsoWin .lsoMat .ok{color:#8fe08a}#lsoWin .lsoBtns{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}#lsoWin .lsoBtns button{flex:1 1 140px}'+
    '#lsoWin .lsoRec{color:var(--gold,#f4c430);font-weight:700}body.touch #lsoWin .lsoBig b{font-size:20px}body.touch #lsoWin .row{padding:5px 8px}');
  function ensureWin(){
    if(win)return win;
    win=document.createElement('div');win.id='lsoWin';win.className='overlay';win.hidden=true;
    win.innerHTML='<div class="panel wide"><div class="head"><h2 id="lsoTitle">Zombie-Ranch</h2><button type="button" class="ghost" id="lsoClose">Schließen</button></div><div class="list" id="lsoList"></div></div>';
    document.body.appendChild(win);
    win.querySelector('#lsoClose').addEventListener('click',()=>closeAll());
    win.addEventListener('click',e=>{const b=e.target.closest('button[data-a]');if(!b||b.disabled)return;const a=b.dataset.a.split(':');if(a[0]!=='lso')return;
      try{if(a[1]==='craft')craft(+a[2]);else if(a[1]==='bench')openBench();else if(a[1]==='home'){closeAll();leave();}else if(a[1]==='stay')closeAll();else if(a[1]==='again')againRound();}catch(er){err(er);}});
    return win;}
  function openWin(mode,title,html){
    if(G.state!=='play'&&!(G.state==='modal'&&winMode))return false;
    ensureWin();winMode=mode;win.querySelector('#lsoTitle').textContent=title;win.querySelector('#lsoList').innerHTML=html;
    win.hidden=false;winT=performance.now();if(G.state==='play')G.setState('modal');return true;}
  function closeAll(){if(!winMode)return false;winMode='';if(win)win.hidden=true;if(G.state==='modal')G.setState('play');return true;}
  document.addEventListener('keydown',e=>{if(!winMode||e.repeat||performance.now()-winT<250)return;if(e.code==='Escape'||e.code==='KeyE'){e.preventDefault();closeAll();}});
  function endHtml(){
    const r=R||{caught:0,xp:0,big:0,gold:0,bestStreak:0,marks:0,team:0,teamXp:0},d=D();
    const md=MEDAL.find(m=>r.caught>=m[0]);
    let h='<div class="lsoMd"><span style="background:'+(md?md[2]:'#7d7790')+'">'+r.caught+'</span><b>'+(md?md[1]+'-Runde!':r.caught?'Gut gemacht!':'Nächstes Mal klappt es!')+'</b>'+(md&&md[0]<10?'<i>'+(MEDAL[MEDAL.indexOf(md)-1][0]-r.caught)+' mehr für '+MEDAL[MEDAL.indexOf(md)-1][1]+'</i>':!md?'<i>Ab 3 Fängen gibt es Bronze.</i>':'')+'</div>';
    h+='<div class="lsoBig"><div><b>'+r.caught+'</b><i>gefangen</i></div><div><b>+'+fmt(r.xp+r.teamXp)+'</b><i>XP</i></div><div><b>'+r.bestStreak+'</b><i>beste Serie</i></div><div><b>+'+r.marks+'</b><i>Ranch-Marken</i></div></div>';
    h+='<div class="lsoNote">'+(r.big?'Brummer: '+r.big+'. ':'')+(r.gold?'Goldis: '+r.gold+'. ':'')+(r.lost?'Losgerissen: '+r.lost+'. ':'')+
      (r.team?'Dein Team hat '+r.team+' mehr gefangen (+'+fmt(r.teamXp)+' XP für dich). ':'')+'</div>';
    h+='<div class="lsoNote '+(r.rec?'lsoRec':'')+'">'+(r.rec?'Neuer Rekord: '+r.caught+' Zombies in einer Runde!':'Dein Rekord: '+(d.best|0)+' Zombies in einer Runde.')+'</div>';
    h+='<div class="lsoNote">An der Werkbank kannst du jetzt noch ein besseres Lasso bauen. Hanf wächst auf der Wiese.</div>';
    if(!canAgain())h+='<div class="lsoNote">Noch eine Runde? Fang weiter Zombies, dann kommt bald wieder ein Lasso-Tor.</div>';
    h+='<div class="lsoBtns">'+(canAgain()?'<button type="button" data-a="lso:again" style="background:#58b368;color:#0d240f">Nochmal</button>':'')+'<button type="button" data-a="lso:bench">Zur Werkbank</button><button type="button" data-a="lso:stay">Noch umsehen</button><button type="button" data-a="lso:home">Zurück in die Welt</button></div>';
    return h;}
  function openEnd(){
    if(G.state!=='play')return false;R.shown=true;
    return openWin('end','Runde vorbei!',endHtml());}
  /* Werkbank */
  function extraCount(){let n=0;for(const id of EXTRA)n+=G.matCount(id);return n;}
  function canCraft(i){const L=LASSOS[i],d=D();if(!L||!L.cost)return 'Nicht herstellbar.';if(i<=d.lv)return 'Hast du schon.';if(i!==d.lv+1)return 'Erst das Lasso davor bauen.';
    const c=L.cost;if(G.matCount('hanf')<c.hanf||G.matCount('rmarke')<c.rmarke||extraCount()<c.extra)return 'Dir fehlt noch Material.';return '';}
  function craft(i){
    if(!here()){G.toast('Lassos baut man an der Ranch-Werkbank.');return false;}
    const why=canCraft(i);if(why){G.toast(why);G.SND.no&&G.SND.no();return false;}
    const c=LASSOS[i].cost;G.mat('hanf',-c.hanf);G.mat('rmarke',-c.rmarke);
    let rest=c.extra;for(const id of EXTRA){const t=Math.min(rest,G.matCount(id));if(t>0){G.mat(id,-t);rest-=t;}}
    D().lv=i;G.resetSig&&G.resetSig();
    G.banner(LASSOS[i].name+'!');G.toast('Neues Lasso: '+LASSOS[i].name+'. '+statTxt(LASSOS[i]));G.SND.buy&&G.SND.buy();G.SND.quest&&G.SND.quest();
    G.save();if(winMode==='bench')win.querySelector('#lsoList').innerHTML=benchHtml();return true;}
  const statTxt=L=>'Reichweite '+L.range+', Halt '+Math.round(L.hold*100)+' %, Wurf alle '+L.cd.toString().replace('.',',')+' s'+(L.n>1?', '+L.n+' Zombies auf einmal':'')+'.';
  function costHtml(c){
    const cell=(n,have,name)=>'<span class="'+(have>=n?'ok':'no')+'">'+name+' '+Math.min(have,n)+'/'+n+'</span>';
    return '<div class="lsoMat">'+cell(c.hanf,G.matCount('hanf'),'Hanf')+cell(c.rmarke,G.matCount('rmarke'),'Ranch-Marken')+(c.extra?cell(c.extra,extraCount(),'Wolle oder Eisenerz'):'')+'</div>';}
  function benchHtml(){
    const d=D();let h='<div class="lsoMat"><span>Hanf: '+G.matCount('hanf')+'</span><span>Ranch-Marken: '+G.matCount('rmarke')+'</span><span>Wolle: '+G.matCount('wolle')+'</span><span>Eisenerz: '+G.matCount('eisenerz')+'</span></div>';
    LASSOS.forEach((L,i)=>{const own=i<=d.lv,cur=i===d.lv,why=canCraft(i);
      const rest=(own?(cur?'<b>In der Hand</b>':'<span>Hast du</span>'):G.act('Herstellen','lso:craft:'+i,!!why))+'';
      h+=G.row(cur,G.swt(L.col),L.name+' · Stufe '+(i+1),statTxt(L)+(own||!L.cost?'':costHtml(L.cost)),rest);});
    h+='<div class="lsoNote">Hanf wächst auf der Wiese, lauf einfach drüber. Ranch-Marken gibt es für jeden Fang (Brummer 3, Goldi 5). Wolle und Eisenerz bringst du aus deinen Welten mit.</div>';
    return h;}
  function openBench(){
    if(!here()){G.toast('Die Ranch-Werkbank steht auf der Zombie-Ranch.');return false;}
    if(winMode&&G.state==='modal'){winMode='bench';win.querySelector('#lsoTitle').textContent='Ranch-Werkbank';win.querySelector('#lsoList').innerHTML=benchHtml();return true;}
    return openWin('bench','Ranch-Werkbank',benchHtml());}

  /* ================= Dinge zum Benutzen ================= */
  const IT_BENCH={id:'lassoBench',x:BENCH.x,z:BENCH.z+1.2,r:2.6,txt:'Rechtsklick: Ranch-Werkbank',tt:'Antippen: Ranch-Werkbank',use(){openBench();}};
  const IT_EXIT={id:'lassoExit',x:EXIT.x,z:EXIT.z+1.2,r:2.6,txt:'Rechtsklick: Heimweg-Tor',tt:'Antippen: Heimweg-Tor',use(){
    if(R&&!R.over&&R.t>0&&!api.exitAsk){api.exitAsk=true;later2(4,()=>{api.exitAsk=false;});G.toast('Die Runde läuft noch! Noch einmal, dann gehst du nach Hause.');return;}
    api.exitAsk=false;leave();}};
  HOOK.interact.push(w=>w===idx?[IT_BENCH,IT_EXIT]:mainW(w)?[IT_TOR]:[]);

  /* ================= Hindernisse ================= */
  HOOK.solids.push((add,world)=>{
    if(world!==idx)return;
    const o={lso:true},t=.18;
    add(MEAD.x0,MEAD.z0,MEAD.x1,MEAD.z0+t*2,2,o);add(MEAD.x0,MEAD.z1-t*2,MEAD.x1,MEAD.z1,2,o);
    add(MEAD.x0,MEAD.z0,MEAD.x0+t*2,MEAD.z1,2,o);add(MEAD.x1-t*2,MEAD.z0,MEAD.x1,MEAD.z1,2,o);
    add(PEN.x0-t,PEN.z0-t,PEN.x1+t,PEN.z0+t,1.4,o);add(PEN.x0-t,PEN.z0,PEN.x0+t,PEN.z1,1.4,o);add(PEN.x1-t,PEN.z0,PEN.x1+t,PEN.z1,1.4,o);
    add(PEN.x0-t,PEN.z1-t,PEN.gx0,PEN.z1+t,1.4,o);add(PEN.gx1,PEN.z1-t,PEN.x1+t,PEN.z1+t,1.4,o);
    add(BARN.x0,BARN.z0,BARN.x1,BARN.z1,4,Object.assign({opaque:true},o));
    add(BENCH.x-1,BENCH.z-.45,BENCH.x+1,BENCH.z+.45,1,o);
    add(EXIT.x-1.7,EXIT.z-.25,EXIT.x-1.2,EXIT.z+.25,3.4,o);add(EXIT.x+1.2,EXIT.z-.25,EXIT.x+1.7,EXIT.z+.25,3.4,o);
    add(TROUGH.x0,TROUGH.z0,TROUGH.x1,TROUGH.z1,.8,o);
    for(const b of BALES)add(b[0]-.7,b[1]-.5,b[0]+.7,b[1]+.5,1,o);
  });

  /* ================= Ranch zeichnen (fest) ================= */
  function fence(m,x0,z0,x1,z1,post,rail,h){
    const len=hyp(x1-x0,z1-z0),n=Math.max(1,Math.round(len/2)),ax=Math.abs(x1-x0)>Math.abs(z1-z0);
    for(let i=0;i<=n;i++){const x=x0+(x1-x0)*i/n,z=z0+(z1-z0)*i/n;m.box(null,x-.12,0,z-.12,x+.12,h,z+.12,post);}
    for(const y of[h*.4,h*.8]){if(ax)m.box(null,Math.min(x0,x1),y,z0-.06,Math.max(x0,x1),y+.14,z0+.06,rail);else m.box(null,x0-.06,y,Math.min(z0,z1),x0+.06,y+.14,Math.max(z0,z1),rail);}
  }
  HOOK.stat.push((m,w,world)=>{
    if(world!==idx)return;
    const wood=hex('#8a5a2c'),wood2=hex('#a8743f'),white=hex('#f2efe6'),red=hex('#b8332b'),red2=hex('#9a2a24'),roof=hex('#5a3a2a'),hay=hex('#e6c15a'),hay2=hex('#cfa640');
    fence(m,MEAD.x0+.2,MEAD.z0+.2,MEAD.x1-.2,MEAD.z0+.2,wood,wood2,1.5);fence(m,MEAD.x0+.2,MEAD.z1-.2,MEAD.x1-.2,MEAD.z1-.2,wood,wood2,1.5);
    fence(m,MEAD.x0+.2,MEAD.z0+.2,MEAD.x0+.2,MEAD.z1-.2,wood,wood2,1.5);fence(m,MEAD.x1-.2,MEAD.z0+.2,MEAD.x1-.2,MEAD.z1-.2,wood,wood2,1.5);
    /* Koppel: weißer Zaun, Tor im Süden mit Bogen und Schild */
    fence(m,PEN.x0,PEN.z0,PEN.x1,PEN.z0,white,white,1.3);fence(m,PEN.x0,PEN.z0,PEN.x0,PEN.z1,white,white,1.3);fence(m,PEN.x1,PEN.z0,PEN.x1,PEN.z1,white,white,1.3);
    fence(m,PEN.x0,PEN.z1,PEN.gx0,PEN.z1,white,white,1.3);fence(m,PEN.gx1,PEN.z1,PEN.x1,PEN.z1,white,white,1.3);
    for(const x of[PEN.gx0,PEN.gx1])m.box(null,x-.2,0,PEN.z1-.2,x+.2,3.3,PEN.z1+.2,wood);
    m.box(null,PEN.gx0-.3,3.1,PEN.z1-.18,PEN.gx1+.3,3.45,PEN.z1+.18,wood2);
    m.box(null,PEN.cx-1.5,2.25,PEN.z1+.2,PEN.cx+1.5,3.05,PEN.z1+.28,hex('#f4c430'));
    for(let i=0;i<6;i++)m.box(null,PEN.cx-1.35+i*.47,2.4,PEN.z1+.28,PEN.cx-1.05+i*.47,2.9,PEN.z1+.32,RAINBOW[i]);
    m.box(null,PEN.x0+.2,0,PEN.z0+.2,PEN.x1-.2,.03,PEN.z1-.2,hex('#b99a5e'));   // Sandboden
    /* Scheune */
    m.box(null,BARN.x0,0,BARN.z0,BARN.x1,3.2,BARN.z1,red);
    for(let x=BARN.x0+.5;x<BARN.x1;x+=1)m.box(null,x,0,BARN.z1,x+.06,3.2,BARN.z1+.03,red2);
    m.box(null,BARN.x0-.3,3.2,BARN.z0-.3,BARN.x1+.3,3.55,BARN.z1+.3,roof);m.box(null,BARN.x0+.6,3.55,BARN.z0+.5,BARN.x1-.6,4.3,BARN.z1-.5,roof);m.box(null,BARN.x0+1.6,4.3,BARN.z0+1.2,BARN.x1-1.6,4.9,BARN.z1-1.2,roof);
    m.box(null,PEN.cx-1.4,0,BARN.z1,PEN.cx+1.4,2.4,BARN.z1+.06,white);m.box(null,PEN.cx-1.2,.1,BARN.z1+.06,PEN.cx+1.2,2.2,BARN.z1+.08,hex('#6a2420'));
    m.box(null,PEN.cx-1.2,1.1,BARN.z1+.08,PEN.cx+1.2,1.24,BARN.z1+.1,white);
    /* Heuballen, Trog */
    for(const b of BALES){m.box(null,b[0]-.7,0,b[1]-.5,b[0]+.7,1,b[1]+.5,hay);m.box(null,b[0]-.72,.45,b[1]-.52,b[0]+.72,.55,b[1]+.52,hay2);}
    m.box(null,TROUGH.x0,0,TROUGH.z0,TROUGH.x1,.8,TROUGH.z1,wood);w.top(TROUGH.x0+.12,TROUGH.z0+.12,TROUGH.x1-.12,TROUGH.z1-.12,.7,[.3,.6,.95],.8);
    /* Werkbank */
    const bx=BENCH.x,bz=BENCH.z;
    m.box(null,bx-1,.8,bz-.45,bx+1,.98,bz+.45,wood2);for(const sx of[-.85,.75])for(const sz of[-.35,.25])m.box(null,bx+sx,0,bz+sz,bx+sx+.12,.8,bz+sz+.12,wood);
    for(let i=0;i<8;i++){const a=i/8*TAU;m.box(null,bx-.4+Math.cos(a)*.28-.05,.98,bz+Math.sin(a)*.28-.05,bx-.4+Math.cos(a)*.28+.05,1.08,bz+Math.sin(a)*.28+.05,hex('#c9a46a'));}
    m.box(null,bx+.2,.98,bz-.25,bx+.8,1.2,bz+.1,hex('#9bbf4a'));m.box(null,bx+.25,1.2,bz-.2,bx+.75,1.3,bz+.05,hex('#b5d870'));
    m.box(null,bx-.08,0,bz-.55,bx+.08,2.2,bz-.42,wood);m.box(null,bx-.9,1.8,bz-.56,bx+.9,2.5,bz-.48,hex('#f4c430'));
    /* Heimweg-Tor */
    const ex=EXIT.x,ez=EXIT.z;
    for(const sx of[-1.45,1.45])m.box(null,ex+sx-.25,0,ez-.25,ex+sx+.25,3.4,ez+.25,wood);
    for(let i=0;i<6;i++)m.box(null,ex-1.7+i*.567,3.4,ez-.3,ex-1.7+(i+1)*.567,3.8,ez+.3,RAINBOW[i]);
    /* Blumen */
    let s=7;const R0=()=>{s=(s*16807)%2147483647;return s/2147483647;};
    for(let i=0;i<70;i++){const x=MEAD.x0+1+R0()*(MEAD.x1-MEAD.x0-2),z=MEAD.z0+1+R0()*(MEAD.z1-MEAD.z0-2);if(inPen(x,z,-1)||(x>BARN.x0-1&&x<BARN.x1+1&&z>BARN.z0-1&&z<BARN.z1+1))continue;
      const c=RAINBOW[Math.floor(R0()*6)];m.box(null,x-.03,0,z-.03,x+.03,.3,z+.03,[.3,.6,.25]);m.box(null,x-.09,.3,z-.09,x+.09,.4,z+.09,c);}
  });

  /* ================= Zeichnen (jedes Bild) ================= */
  const tp=(m,x,y,z)=>[m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]];
  const TH=Math.tan(1.22/2)/Math.tan(1.05/2);
  function tipWorld(){
    const sy=Math.sin(P.yaw),cy=Math.cos(P.yaw);
    if(G.camMode||(G.CAMK&&G.CAMK.ov)||!tipCam||G.sel!=='lasso')return[P.x+cy*.45+sy*.35,P.y+1.35,P.z+sy*.45-cy*.35];
    const t=tipCam,Dd=.7,k=Dd*TH/-t[2],X=t[0]*k,Y=t[1]*k;
    const sp=Math.sin(P.pitch),cp=Math.cos(P.pitch),ey=P.y+1.7;
    return[P.x+cy*X-sy*sp*Y+sy*cp*Dd,ey+cp*Y+sp*Dd,P.z+sy*X+cy*sp*Y-cy*cp*Dd];}
  function seg(mesh,a,b,th,col){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],l=hyp(dx,dz),len=hyp(l,dy);if(len<1e-4)return;
    const m=M.mul(M.tr(a[0],a[1],a[2]),M.mul(M.ry(Math.atan2(dx,dz)),M.rx(-Math.atan2(dy,l))));
    mesh.box(m,-th,-th,0,th,th,len,col);}
  function ropeCol(lv){const L=LASSOS[lv]||LASSOS[0];return lv===4?null:hex(L.col);}
  function rope(mesh,a,b,sag,lv,first){
    const n=8;let p=a;const ex=P.x,ey=P.y+1.7,ez=P.z,c0=ropeCol(lv);
    for(let i=1;i<=n;i++){const k=i/n,q=[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k-sag*4*k*(1-k),a[2]+(b[2]-a[2])*k];
      const dist=hyp((p[0]+q[0])/2-ex,(p[1]+q[1])/2-ey,(p[2]+q[2])/2-ez);
      seg(mesh,p,q,first?clamp(dist*.004,.004,.035):.035,c0||RAINBOW[i%6]);p=q;}}
  function loop(mesh,x,y,z,r,lv,spin){
    const c0=ropeCol(lv),n=14;let p=[x+Math.cos(spin)*r,y,z+Math.sin(spin)*r];
    for(let i=1;i<=n;i++){const a=i/n*TAU+spin,q=[x+Math.cos(a)*r,y+Math.sin(a*2)*.03,z+Math.sin(a)*r];seg(mesh,p,q,.035,c0||RAINBOW[i%6]);p=q;}}
  function hatFace(K){
    return (mesh,b,s,al)=>{const bx=(x0,y0,z0,x1,y1,z1,c)=>mesh.box(b,x0*s,y0*s,z0*s,x1*s,y1*s,z1*s,c,al);
      bx(-.17,1.74,.26,-.07,1.84,.28,[1,1,1]);bx(.07,1.74,.26,.17,1.84,.28,[1,1,1]);
      bx(-.14,1.76,.275,-.09,1.81,.29,[.1,.1,.12]);bx(.09,1.76,.275,.14,1.81,.29,[.1,.1,.12]);
      bx(-.1,1.58,.26,.1,1.62,.28,[.35,.12,.1]);
      bx(-.42,2.0,-.42,.42,2.06,.42,K.hat);bx(-.24,2.06,-.24,.24,2.32,.24,K.hat);bx(-.25,2.06,-.25,.25,2.12,.25,K.band);
      bx(-.3,1.42,-.17,.3,1.5,.17,K.band);};}
  const FACES={};for(const k in KINDS)FACES[k]=hatFace(KINDS[k]);
  function drawZ(mesh,z,al){
    const K=KINDS[z.k];let s=K.size;if(z.pop>0)s*=1+.25*Math.sin(z.pop*12)*z.pop;
    const a=z.fade>0?Math.max(0,1-z.fade/.6):1;if(a<=0)return;
    const sw=Math.sin(z.walk*2)*.6*Math.min(1,hyp(z.vx,z.vz)/2),up=z.st==='held'&&z.ruck>0?-2.4:z.st==='pen'?-.4-Math.abs(Math.sin(G.time*4+z.x))*1.6:-.25;
    const col=K.col;
    const old=G.biped.noHat;G.biped.noHat=true;
    const sh=z.st==='held'&&z.ruck>0?Math.sin(G.time*45)*.07:0;
    try{G.biped(mesh,z.x+sh,z.y+(z.st==='pen'?Math.abs(Math.sin(G.time*5+z.z))*.15:0),z.z,z.yaw,s,col,sw,up+sw*.3,up-sw*.3,FACES[z.k],a*(al||1));}finally{G.biped.noHat=old;}}
  const RG=[.25,.9,.3],RY=[1,.85,.2],RR=[1,.3,.25];
  function bar(mesh,x,y,z,g){const w=.7,yaw=Math.atan2(P.x-x,P.z-z),c=Math.cos(yaw),s2=Math.sin(yaw);
    const m=M.mul(M.tr(x,y,z),M.ry(yaw));mesh.box(m,-w/2-.03,-.03,0,w/2+.03,.08,.02,[.1,.1,.1]);mesh.box(m,-w/2,0,.02,-w/2+w*clamp(g,0,1),.05,.04,g>.6?RG:g>.3?RY:RR);void c;void s2;}
  HOOK.render.push((dyn,dynT)=>{
    /* Tor in der Hauptwelt */
    if(tor&&tor.w===G.S.world&&hyp(P.x-tor.x,P.z-tor.z)<90)drawTor(dyn,dynT);
    if(!here())return;
    for(const h of HANF)drawHanf(dyn,h);
    for(const z of herd)drawZ(dyn,z);
    const lv=D().lv|0,t=tipWorld(),first=!G.camMode&&!(G.CAMK&&G.CAMK.ov);
    for(const z of herd)if(z.st==='held'){const K=KINDS[z.k],y=1.15*K.size;rope(dyn,t,[z.x,y,z.z],.25+.2*z.ruck,lv,first);loop(dyn,z.x,y,z.z,.42*K.size,lv,0);if(G.camMode||(G.CAMK&&G.CAMK.ov))bar(dyn,z.x,2.55*K.size+.25,z.z,z.g);}
    for(const f of flies){const k=clamp(f.t/f.dur,0,1),x=f.sx+(f.ex-f.sx)*k,z=f.sz+(f.ez-f.sz)*k,y=f.sy+(1.4-f.sy)*k+Math.sin(k*Math.PI)*1.2;
      rope(dyn,t,[x,y,z],.1,lv,first);loop(dyn,x,y,z,.55,lv,G.time*14);}
    /* Mitspieler */
    for(const [,v] of remote){const r=v.who;if(!r||!r.alive)continue;
      for(const q of v.r){const zz=q.o||(q.o={k:q[2],x:q[0],z:q[1],y:0,yaw:q[3],st:'held',vx:0,vz:0,walk:0,pop:0,fade:0,ruck:0});
        zz.x+=(q[0]-zz.x)*.3;zz.z+=(q[1]-zz.z)*.3;zz.yaw=q[3];zz.walk+=.1;zz.k=KINDS[q[2]]?q[2]:'normal';
        const K=KINDS[zz.k],y=1.15*K.size;drawZ(dyn,zz);rope(dyn,[r.x,(r.y||0)+1.35,r.z],[zz.x,y,zz.z],.25,v.lv|0,false);loop(dyn,zz.x,y,zz.z,.42*K.size,v.lv|0,0);}}
  });
  function drawHanf(mesh,h){
    const g=h.g,x=h.x,z=h.z;if(g<.05)return;const s=.3+.7*g,c=g>=1?[.55,.75,.25]:[.4,.6,.25];
    for(let i=0;i<5;i++){const a=i/5*TAU+x,ox=Math.cos(a)*.22,oz=Math.sin(a)*.22;mesh.box(null,x+ox-.035,0,z+oz-.035,x+ox+.035,1.1*s,z+oz+.035,c);
      mesh.box(null,x+ox-.12,1.1*s-.08,z+oz-.12,x+ox+.12,1.1*s+.05,z+oz+.12,g>=1?[.7,.85,.3]:c);}
    if(g>=1){const b=Math.sin(G.time*3+x)*.08;mesh.box(null,x-.09,1.5+b,z-.09,x+.09,1.68+b,z+.09,[1,.95,.4]);}}
  function drawTor(dyn,dynT){
    const x=tor.x,z=tor.z,yaw=Math.atan2(P.x-x,P.z-z),base=M.mul(M.tr(x,0,z),M.ry(yaw)),R0=1.35,cy=1.75,n=20,sp=tor.spin;
    const blink=tor.life<10&&Math.sin(G.time*12)>0;
    const rope0=hex('#c9a46a'),rope1=hex('#a8844a');
    for(let i=0;i<n;i++){const a=i/n*TAU,b=(i+1)/n*TAU;
      seg(dyn,tp(base,Math.cos(a)*R0,cy+Math.sin(a)*R0,0),tp(base,Math.cos(b)*R0,cy+Math.sin(b)*R0,0),.13,i%2?rope0:rope1);
      const c=RAINBOW[(i+Math.floor(sp*6))%6],r=blink?.06:.09,px=Math.cos(a)*(R0+.2),py=cy+Math.sin(a)*(R0+.2);dyn.box(base,px-r,py-r,-r,px+r,py+r,r,c);}
    /* Knoten und Seilende */
    dyn.box(base,-.2,cy-R0-.3,-.2,.2,cy-R0+.05,.2,hex('#c9a46a'));
    for(let i=0;i<6;i++){const a=i/6*TAU;dyn.box(base,.4+Math.cos(a)*.45-.06,.02,Math.sin(a)*.45-.06,.4+Math.cos(a)*.45+.06,.12,Math.sin(a)*.45+.06,hex('#c9a46a'));}
    /* Wirbel innen (durchsichtig) */
    for(let k=0;k<3;k++){const rr=R0*(.85-k*.25),c=RAINBOW[(k*2+Math.floor(sp*3))%6];
      for(let i=0;i<10;i++){const a=i/10*TAU+sp*(2+k)*(k%2?-1:1),px=Math.cos(a)*rr,py=cy+Math.sin(a)*rr;dynT.box(base,px-.1,py-.1,-.03,px+.1,py+.1,.03,c,.6);}}
    dynT.box(base,-R0*.75,cy-R0*.75,-.01,R0*.75,cy+R0*.75,.01,[1,.95,.7],.25);
    if(Math.random()<.05)G.puff(x+rnd(-1,1),cy+rnd(-1,1),z,RAINBOW[Math.floor(Math.random()*6)],1);
  }

  /* ================= Werkzeug ================= */
  let icCache={};
  function icon(){const lv=D().lv|0;if(icCache[lv])return icCache[lv];
    try{const c=document.createElement('canvas');c.width=c.height=32;const x=c.getContext('2d');x.lineWidth=3.2;
      const col=lv===4?null:LASSOS[lv].col;
      for(let i=0;i<12;i++){x.strokeStyle=col||['#f04040','#ff9a26','#ffe033','#5ad44c','#3f9aff','#a05af0'][i%6];x.beginPath();x.arc(17,13,9,i/12*TAU,(i+1)/12*TAU+.05);x.stroke();}
      x.strokeStyle=col||'#c9a46a';x.beginPath();x.moveTo(10,20);x.quadraticCurveTo(6,26,12,29);x.quadraticCurveTo(18,31,24,28);x.stroke();
      x.fillStyle='#5a3a1f';x.fillRect(8,18,5,5);
      return icCache[lv]=c.toDataURL();}catch(e){err(e);return '';}}
  G.toolDef('lasso',{name:'Lasso',icon,use(){use();},own(){return here()&&!!peek().has;},
    hand(mesh,m,a){
      const lv=D().lv|0,c0=ropeCol(lv);
      mesh.box(m,-.035,-.05,-.035,.035,.18,.035,hex('#5a3a1f'));
      for(let i=0;i<16;i++){const an=i/16*TAU+(flies.length?G.time*14:0),r=.12,cx=Math.cos(an)*r,cy=.36+Math.sin(an)*r;mesh.box(m,cx-.014,cy-.014,-.014,cx+.014,cy+.014,.014,c0||RAINBOW[i%6]);}
      mesh.box(m,-.012,.18,-.012,.012,.24,.012,c0||RAINBOW[0]);
      tipCam=tp(m,0,.3,0);void a;}});

  /* ================= Tasten und Handy ================= */
  addEventListener('keydown',e=>{if(e.code!=='KeyL'||e.repeat||G.state!=='play'||!here())return;if(e.target&&e.target.tagName==='INPUT')return;e.preventDefault();
    if(P.atkCd>0&&!held().length)return;use();});
  G.css('#touch #tLasso{right:176px;bottom:160px;width:58px;height:58px;font-size:11px;background:rgba(180,120,40,.6)}#touch #tLasso.on{background:rgba(230,170,60,.85)}');
  const tBtn=document.createElement('button');tBtn.id='tLasso';tBtn.type='button';tBtn.textContent='Lasso';tBtn.hidden=true;tBtn.setAttribute('aria-label','Lasso werfen');
  (function(){const box=G.$('touch');if(!box)return;box.appendChild(tBtn);
    tBtn.addEventListener('pointerdown',e=>{e.preventDefault();if(G.state!=='play'||!here())return;tBtn.classList.add('on');use();});
    const up=()=>tBtn.classList.remove('on');tBtn.addEventListener('pointerup',up);tBtn.addEventListener('pointercancel',up);tBtn.addEventListener('contextmenu',e=>e.preventDefault());})();
  function setBtn(){const on=here();if(tBtn.hidden===on)tBtn.hidden=!on;}

  /* ================= Anzeige ================= */
  let hud=null,hudSig='';
  G.css('#lsoHud{position:absolute;left:50%;top:64px;transform:translateX(-50%);z-index:30;padding:6px 12px;display:flex;gap:12px;align-items:center;font:700 15px var(--f-body,system-ui);color:var(--paper,#fff);border-color:#d9a441;white-space:nowrap;pointer-events:none}'+
    '#lsoHud[hidden]{display:none}#lsoHud b{font:700 24px var(--f-display,system-ui);color:var(--gold,#f4c430);min-width:64px;text-align:center}#lsoHud i{font-style:normal;opacity:.9;font-size:13px}'+
    '#lsoHud .g{display:inline-block;width:70px;height:9px;border-radius:5px;background:#0006;overflow:hidden;vertical-align:middle}#lsoHud .g u{display:block;height:100%;background:#5fd06a}'+
    'body.touch #lsoHud{top:40px;padding:3px 8px;gap:8px;font-size:12px}body.touch #lsoHud b{font-size:17px;min-width:44px}body.touch #lsoHud i{font-size:11px}');
  function drawHud(){
    if(!hud){hud=G.hud('<div id="lsoHud" class="plate" hidden></div>');}
    if(!here()||G.state==='menu'){if(!hud.hidden)hud.hidden=true;hudSig='';return;}
    let h;
    if(R&&!R.over){const t=Math.ceil(R.intro>0?CFG.time:R.t),hs=held();
      const g=hs.length?Math.min.apply(null,hs.map(z=>z.g)):-1;
      h='<b>'+Math.floor(t/60)+':'+String(t%60).padStart(2,'0')+'</b><i>Gefangen: '+R.caught+(R.team?' (Team +'+R.team+')':'')+'</i><i>+'+fmt(R.xp+R.teamXp)+' XP</i>'+
        (R.streak>=2?'<i>Serie '+R.streak+'</i>':'')+(g>=0?'<i>Halt <span class="g"><u style="width:'+Math.round(g*100)+'%;background:'+(g>.6?'#5fd06a':g>.3?'#f4c430':'#ff5a4a')+'"></u></span></i>':'');}
    else h='<i>Zombie-Ranch</i><i>Runde vorbei: '+(R?R.caught:0)+' gefangen</i><i>Werkbank links, Heimweg-Tor rechts</i>';
    if(h!==hudSig){hudSig=h;hud.innerHTML=h;}
    if(hud.hidden)hud.hidden=false;}
  HOOK.hud.push(st=>{
    try{drawHud();setBtn();}catch(e){err(e);}
    if(tor&&tor.w===G.S.world)st.push('Lasso-Tor offen: noch '+Math.ceil(tor.life)+' s');
    if(here()&&R&&!R.over){const hs=held();if(hs.some(z=>z.ruck>0))st.push('Er zerrt! Schnell '+(G.touch?'„Lasso“':'Schlag oder L')+' drücken!');
      else if(hs.length)st.push('Zieh ihn durch das Tor in die Koppel!');}
  });

  /* ================= Mehrspieler ================= */
  const CH='lso';let netT=0;
  function online(){return call(()=>!!(G.shared.mp&&G.shared.mp.role),false);}
  function send(d){if(!online())return false;return call(()=>G.shared.mp.send(CH,d),false);}
  function sendState(){if(!online()||!R)return;const r=[];for(const z of herd)if(z.st==='held')r.push([+z.x.toFixed(2),+z.z.toFixed(2),z.k,+z.yaw.toFixed(2)]);
    send({t:'st',r,c:R.caught,lv:D().lv|0});}
  function whoNear(){let b=null,bd=1e9;for(const r of(G.NET&&G.NET.remotes)||[]){const d=hyp(r.x-P.x,r.z-P.z);if(d<bd){bd=d;b=r;}}return b;}
  function got(d,from){
    if(!d||typeof d!=='object')return;
    if(d.t==='tor'){if(tor||here()||!mainW(G.S.world))return;const x=+d.x,z=+d.z;if(!isFinite(x)||!isFinite(z))return;
      spawnTor(x,z,clamp(+d.s||CFG.torLife,5,CFG.torLife),true,true);if(tor){G.banner('Ein Lasso-Tor!');G.toast('Ein Mitspieler hat ein Lasso-Tor gefunden! Komm schnell mit.');}return;}
    if(!here())return;
    const key=String(from===undefined?'?':from);
    let v=remote.get(key);if(!v){v={r:[],c:0,lv:0,t:0,who:null};remote.set(key,v);}
    v.t=G.time;
    /* Figur des Mitspielers: die passende aus NET.remotes (nach Nähe zum ersten Seil, sonst die nächste) */
    const rs=(G.NET&&G.NET.remotes)||[];
    if(d.t==='st'&&Array.isArray(d.r)){
      const nr=d.r.slice(0,2).filter(q=>Array.isArray(q)&&isFinite(+q[0])&&isFinite(+q[1])).map(q=>{const o=v.r.find(p=>p.o&&p[2]===q[2]);const n=[+q[0],+q[1],String(q[2]),+q[3]||0];if(o)n.o=o.o;return n;});
      v.r=nr;v.c=+d.c|0;v.lv=clamp(+d.lv|0,0,4);
      if(rs.length===1)v.who=rs[0];else if(nr.length){let b=null,bd=1e9;for(const r of rs){const dd2=hyp(r.x-nr[0][0],r.z-nr[0][1]);if(dd2<bd){bd=dd2;b=r;}}v.who=b;}else if(!v.who)v.who=whoNear();}
    else if(d.t==='c'){
      if(R&&!R.over){R.team++;const K=KINDS[d.k]||KINDS.normal,xp=Math.round(xpBase()*K.xp*CFG.team);R.teamXp+=xp;G.gainXp(xp);
        G.floatText(PEN.cx,3,PEN.cz,'Team +1','gain');G.beep(1046,.08,'triangle',.04);}}
  }
  G.mpChans=G.mpChans||{};G.mpChans[CH]=(d,from)=>{try{got(d,from);}catch(e){err(e);}};

  /* ================= Album, Erfolge, Rekord ================= */
  try{const A=G.shared.album;if(A&&A.def){A.def('lso_tor','Lasso-Tor','#e64ac0',false,'Besonderes');A.def('lso_big','Brummer gefangen','#8a5a2c',false,'Besonderes');A.def('lso_gold','Goldi gefangen','#f4c430',true);}}catch(e){err(e);}
  if(G.achDef){
    G.achDef('lsoFirst','Cowboy','Fang deinen ersten Zombie auf der Zombie-Ranch',()=>(peek().caught|0)>=1,1);
    G.achDef('lso10','Ranch-Held','Fang 10 Zombies in einer Runde auf der Zombie-Ranch',()=>(peek().best|0)>=10,3);
    G.achDef('lsoMax','Meister-Lasso','Stell das Regenbogen-Doppellasso her',()=>(peek().lv|0)>=4,3);
  }
  const recHtml=()=>{const d=peek(),L=LASSOS[clamp(d.lv|0,0,4)];
    let h=G.grp('Zombie-Ranch');
    h+=G.row((d.best|0)>0,G.swt('#d9a441'),'Rekord: '+(d.best|0)+' in einer Runde','Insgesamt gefangen: '+(d.caught|0)+' · Brummer: '+(d.big|0)+' · Goldis: '+(d.gold|0)+' · Besuche: '+(d.runs|0),'');
    h+=G.row(!!d.has,G.swt(L.col),d.has?'Dein Lasso: '+L.name+' (Stufe '+((d.lv|0)+1)+' von 5)':'Noch kein Lasso',d.has?statTxt(L):'Das erste Lasso bekommst du gratis auf der Ranch.','');
    const vw=vipWhy();
    h+=G.row(isVip(),G.swt(isVip()?'#f4c430':'#777'),'Lasso-Ranch jederzeit'+lockTxt(),isVip()?'Höchste VIP-Stufe: einmal alle '+Math.round(CFG.vipCd/60)+' Minuten ohne Tor.':'Ab VIP-Stufe '+CFG.vipLv+' kannst du die Ranch jederzeit starten.',
      G.act(isVip()?'Zur Ranch':'Gesperrt','lso:vip',!!vw));
    h+='<div style="opacity:.75;font-size:13px;margin:4px 2px">Das bunte Lasso-Tor erscheint ganz selten, wenn du Zombies besiegst. Bessere Lassos baust du an der Werkbank auf der Ranch.</div>';
    return h;};
  if(G.tabExt&&!G.tabExt('modes',recHtml))G.tabExt('rekorde',recHtml);
  HOOK.shopAct.push((k,a)=>{if(k!=='lso'||a[1]!=='vip')return false;if(vipWhy()){G.toast(vipWhy());G.SND.no&&G.SND.no();return true;}vipStart();return true;});
  const lockTxt=()=>!isVip()?' (Schloss: ab VIP-Stufe '+CFG.vipLv+')':vipWait()>0?' (noch '+Math.ceil(vipWait()/60)+' min)':'';
  G.css('.lsoLock{display:inline-block;position:relative;width:11px;height:9px;margin:0 5px 0 6px;background:#f4c430;border-radius:2px;vertical-align:-1px}'+
    '.lsoLock:before{content:"";position:absolute;left:2px;top:-6px;width:5px;height:6px;border:2px solid #f4c430;border-bottom:0;border-radius:5px 5px 0 0}.lsoLockT{font-size:.8em;opacity:.85}');
  (G.shared.uiMenuItems=G.shared.uiMenuItems||[]).push({id:'lasso',get label(){return !isVip()?'Lasso-Ranch<i class="lsoLock"></i><span class="lsoLockT">ab VIP-Stufe '+CFG.vipLv+'</span>':'Lasso-Ranch'+lockTxt();},
    show(){return !here()&&mainW(G.S.world);},run(){vipStart();}});

  /* ================= Schnittstelle ================= */
  const api={CFG,KINDS,LASSOS,idx,MEAD,PEN,BENCH,EXIT,HANF,chanceMul:1,exitAsk:false,data:D,
    get tor(){return tor;},get run(){return R;},herd,flies,remote,
    spawnTor(x,z,life){return spawnTor(x===undefined?P.x+3:x,z===undefined?P.z:z,life);},clearTor,
    enter,leave,finish,vipStart,vipWhy,vipWait,isVip,use,reel,target,craft,canCraft,openBench,openEnd,closeAll,get winMode(){return winMode;},
    addZombie,hook,caught,lose,blockedNow,got,tipWorld,
    resetCd(){lastTor=-1e9;throwCd=0;reelCd=0;}};
  G.shared.lasso=api;
});
