/* Mod „party“ (4.12.): Party-Insel mit Party-Minispielen für 1 bis 4 Spieler. Dies ist das Gerüst.
   Die Spiele selbst stehen in eigenen Dateien (Paket 1: mods/party1.js und mods/party1b.js) und melden sich über
   G.shared.party.add({...}) an. Paket 2 (Spiele 15 bis 28) kommt genauso dazu, Nr. 29 ist Zombie-Fußball (mods/soccer.js), siehe MODS.md „Party-Insel“.
   - Party-Insel: versteckte Welt (noReset, mpSync), erreichbar über das Party-Tor im Lager und das Drei-Punkte-Menü.
   - Auswahl-Fenster: alle Spiele, Zufallsrunde, Party-Abend mit 3 oder 5 Spielen, Punktetafel, Sieger-Treppchen.
   - Immer 4 Teilnehmer: echte Spieler, der Rest sind Zombie-Bots. Mehrspieler: der Gastgeber rechnet und schickt den Stand
     (Kanal „pty“, etwa 8-mal pro Sekunde und nur bei Änderung), Gäste schicken nur ihre Eingaben.
   - Belohnung (Vorschlag): kleine Münzen und XP, höchstens CFG.perDay belohnte Spiele am Tag; Sticker, Erfolge, Rekorde unter „Modi“.
   Daten: G.data('party'). Für Tests: G.shared.party */
MVZ.mod('party',function(G){
  'use strict';
  const {HOOK,P,M}=G,SH=G.shared,hyp=Math.hypot,clamp=G.clamp;

  /* ================= Stellschrauben (Vorschlag) ================= */
  const CFG={
    perDay:10,                          // belohnte Spiele am Tag
    coins:[8,5,3,2],                    // Münzen nach Platz: so oft die Münzen eines Zombies der Heimatwelt
    xp:[.05,.03,.02,.015],              // XP nach Platz: Anteil am nächsten Level
    evCoins:15,                         // Sieg beim Party-Abend: Extra-Münzen (mal Zombie-Münzen)
    pts:[5,3,2,1],                      // Punkte für die Punktetafel beim Party-Abend nach Platz
    intro:8,                            // Anleitung: so lange, dann geht es von selbst los (Feinschliff: 8 statt 9, Vorschlag)
    count:3,                            // Countdown
    result:7,                           // Ergebnis beim Party-Abend, dann nächstes Spiel
    podium:11,                          // Sieger-Treppchen
    send:.12,                           // so oft schickt der Gastgeber den Stand (Sekunden)
    skill:[.15,.35,.6],                 // Bot-Stärke leicht, mittel, schwer (Vorschlag 5.12.: Simulation mittel guter Spieler wird Erster: leicht ~75 %, mittel ~45 %, schwer ~20 %; vorher .15/.45/.85)
    n:4                                 // Teilnehmer pro Spiel (Rest sind Bots)
  };
  const PCOL=['#e0453c','#3f8fe0','#f4c430','#58b368'],PRGB=PCOL.map(c=>G.hex(c));
  const BOTN=['Zappel','Knautsch','Wackel','Glibber','Schlurf','Moder'];

  /* ================= Die Insel (versteckte Welt) ================= */
  const MW=48;
  /* Nur die Insel, kein Lager (5.12., Wunsch des Erfinders: „Auf der Minispiel-Insel braucht kein Lager sein“, Welt-Schalter noLager im Kern) */
  const map=[];for(let r=0;r<20;r++){let row='';for(let c=0;c<MW;c++)row+=(c>=11&&c<=20&&r>=2&&r<=10)?'G':'W';map.push(row);}
  const ISLE={x0:44.8,z0:8.8,x1:83.2,z1:43.2};
  const FIELD={x0:50,z0:12,x1:78,z1:36},FC={x:64,z:24};
  const SPAWN={x:64,z:39.5,yaw:0};
  const BOARD={x:70.5,z:41},HOME={x:57.5,z:41.6};
  const SPOTS=[{x:58,z:14.5},{x:62,z:14.5},{x:66,z:14.5},{x:70,z:14.5}];
  const CAM_STAGE={x:64,y:3.1,z:24.5,yaw:0,pitch:-.1};
  /* Sicht der 3D-Spiele (mods/cam.js): 'top' Vogelperspektive, 'chase' Schulterblick. def.sight (Text, Objekt mit Optionen oder Funktion(ctx)) geht vor */
  const VIEW={hut:'top',bruecke:{mode:'top',pitch:.82,dist:10,edge:0,fit:false},buddeln:'top',sumo:{mode:'top',bounds:{x0:FC.x-9.5,z0:FC.z-9.5,x1:FC.x+9.5,z1:FC.z+9.5}},koch:'top',verstecken:'top',glocke:{mode:'top',orbit:FC,pitch:.5,dist:8.5,followY:true},laterne:'top',ballon:'top',farbe:'top',fangen:'top',schnee:{mode:'top',flip:true,tap:true},pilz:'top',labyrinth:'top'};
  /* Feinschliff: Ziel jedes Spiels in einem kurzen Satz (steht groß in der Anleitung). def.goal geht vor */
  const GOAL={tanz:'Drück den Pfeil, wenn er im Kreis ist. Wenig Fehler gewinnt.',hut:'Schnapp dir mehr Zombie-Hüte als die anderen.',
    bruecke:'Lauf als Erster über die Brücke. Meide wackelnde Bretter.',memory:'Finde die meisten gleichen Zombie-Paare.',
    kegeln:'Wirf mit drei Kürbissen die meisten Kegel um.',kartoffel:'Wirf das Zombie-Ei schnell weiter, bevor es knallt.',
    zaehlen:'Zähl die Zombies und tipp die richtige Zahl.',buddeln:'Finde den Schatz zuerst. Fahnen zeigen heiß oder kalt.',
    sumo:'Schubs die anderen vom Eis und bleib selbst oben.',koch:'Bring jedem Zombie das Essen, das er will.',
    verstecken:'Versteck dich hinter Kisten, damit der Such-Zombie dich nicht sieht.',glocke:'Lauf als Erster die Treppe hoch und läute die Glocke.',
    foto:'Mach 3 Fotos, wenn die Zombies am lustigsten sind.',seil:'Zieh öfter als alle anderen, dann gewinnt dein Team.',
    rodeln:'Rodle am weitesten und weich den Zombies aus.',laterne:'Fang die meisten Glühwürmchen.',turm:'Bau den höchsten Turm aus Kisten.',
    ballon:'Lass die Ballons der anderen platzen und schütz deine.',farbe:'Mal die meisten Felder in deiner Farbe an.',
    angeln:'Zieh hoch, wenn die Zombie-Hand am Schwimmer zieht.',fangen:'Fang Früchte im Schatten und meide Stinkbomben.',
    spiegel:'Merk dir die Bewegungen und mach sie genau nach.',zug:'Leg die passende Strecke, bevor der Zug dich einholt.',
    schnee:'Triff die andere Seite mit Schneebällen.',reiten:'Treib deinen Zombie im Takt an und spring über die Hürden.',
    pilz:'Spring von Pilz zu Pilz und sammle die meisten Sterne.',labyrinth:'Finde als Erster den Ausgang beim grünen Licht.',
    chor:'Tipp die richtige Stimme genau auf dem leuchtenden Schlag.'};
  /* Feinschliff: bei diesen Spielen zählen Punkte einzeln, dann zeigt ein kleiner Hinweis „+1“ mit Ton (bei den anderen wachsen Punkte laufend, z. B. Meter) */
  const POP={hut:1,memory:1,kegeln:1,zaehlen:1,buddeln:1,koch:1,foto:1,laterne:1,turm:1,ballon:1,angeln:1,fangen:1,spiegel:1,zug:1,schnee:1,pilz:1,chor:1,glocke:0};
  const goalOf=def=>def.goal||GOAL[def.id]||def.short||'';
  function camOn(ctx){const cam=SH.cam,def=ctx.def;if(!cam)return;const my0=ctx;
    if(def.ui){cam.focus(true,{owner:'party',noCross:true,alive:()=>!!PS&&PS.ctx===my0&&PS.ph!=='res'&&PS.ph!=='pod'});return;}   /* Fenster-Spiele: nur Fokus-Modus */
    if(ctx.me<0)return;
    let v=def.sight!=null?def.sight:VIEW[def.id];if(typeof v==='function')v=callM(def,'sight',ctx);if(!v)return;
    const o=typeof v==='string'?{mode:v}:Object.assign({},v),mode=o.mode||'top',a=def.area||FIELD;
    if(!o.bounds)o.bounds={x0:a.x0,z0:a.z0,x1:a.x1,z1:a.z1};
    if(o.flip&&ctx.me%2===1)o.yaw=Math.PI;
    o.owner='party';const my=ctx;o.alive=()=>!!PS&&PS.ctx===my&&PS.ph!=='res'&&PS.ph!=='pod'&&onIsle();
    if(mode==='chase')cam.chase(o);else cam.top(o);}
  function camOff(){try{const c=SH.cam;if(c&&(c.mode||c.focused))c.reset();}catch(e){}}
  function sand(t,bx,bz,v){
    if(t!=='G')return null;
    let wet=false;for(const d of[[2,0],[-2,0],[0,2],[0,-2],[2,2],[-2,-2],[2,-2],[-2,2]])if(G.tileAt(bx+d[0]+.5,bz+d[1]+.5)==='W'){wet=true;break;}
    if(wet)return[[.97*v,.88*v,.62*v],G.T_STEIN,G.T_STEIN,[.86,.77,.55]];
    if(bz>=37&&bz<43&&bx>=50&&bx<78){const k=((bx>>1)+(bz>>1))&1;return[k?[.86*v,.8*v,.72*v]:[.78*v,.73*v,.68*v],G.T_STEIN,G.T_STEIN,[.7,.66,.6]];}
    return null;
  }
  const idx=G.WORLDS.push({name:'Party-Insel',label:'Party',mapPrice:0,walls:false,noReset:true,ext:false,mpSync:true,party:true,noLager:true,col:'#e06bd8',spawn:SPAWN,
    hint:'Willkommen auf der Party-Insel! An der Party-Tafel wählst du ein Spiel.',map,spawners:[],trees:[],portals:[],ground:sand})-1;
  const onIsle=()=>G.S&&G.S.world===idx;
  const mainW=w=>w!==idx&&(w<6||!!(G.WORLDS[w]&&G.WORLDS[w].main));

  /* ================= Daten ================= */
  const DEF={from:0,hi:{},wins:{},plays:{},ev:0,evWins:0,games:0,won:0,day:'',dayN:0,skill:1,perfectDance:0,hats:0};
  const data=()=>{const d=G.data('party',DEF);for(const k of['hi','wins','plays'])if(!d[k]||typeof d[k]!=='object')d[k]={};return d;};
  const two=n=>(n<10?'0':'')+n;
  function today(){try{const p=SH.progress;if(p&&p.today){const t=String(p.today());if(/^\d{4}-\d\d-\d\d$/.test(t))return t;}}catch(e){}const n=new Date();return n.getFullYear()+'-'+two(n.getMonth()+1)+'-'+two(n.getDate());}
  function base(){const w=mainW(G.S.world)?G.S.world:data().from||0,k=['N','E','M','G','T','Z'][Math.min(5,w)]||'N',t=G.ZT[k]||G.ZT.N;return Math.max(1,(t.coins||5)*(G.mgCoinMul?G.mgCoinMul():G.coinMul?G.coinMul():1));}
  function left(){const d=data();return d.day===today()?Math.max(0,CFG.perDay-d.dayN):CFG.perDay;}
  const myName=()=>String(G.S.name||'Du').slice(0,16)||'Du';

  /* ================= Spiele-Liste (Registrierung) ================= */
  const GAMES=[];
  /* add({id, nr, name, desc, pc, touch, min, max, time, ui, col, start, update, render, end, ...}) siehe MODS.md */
  function add(def){
    if(!def||!def.id||GAMES.some(g=>g.id===def.id))return false;
    def.min=def.min||1;def.max=def.max||4;def.time=def.time||60;def.nr=def.nr||GAMES.length+1;def.col=def.col||'#7a5cff';
    GAMES.push(def);GAMES.sort((a,b)=>a.nr-b.nr);winSig='';return true;
  }
  const game=id=>GAMES.find(g=>g.id===id)||null;
  const locked=def=>{if(!def||typeof def.lock!=='function')return'';try{return String(def.lock()||'');}catch(e){return'';}};

  /* ================= Einstellungen eines Spiels (2.1., Zettel von teejay) =================
     def.opts: [{k:'t', n:'Rundendauer', v:[[180,'3:00'],…], d:180, show(o)}]. Der Gastgeber wählt sie nach dem Antippen des Spiels und
     drückt „OK!“. Im Spiel stehen sie in ctx.st.o (auch bei Gästen). Die letzte Wahl bleibt gespeichert. */
  function optOf(def){if(!def||!def.opts)return null;const d=data(),sv=d.opt&&d.opt[def.id]||{},o={};for(const q of def.opts)o[q.k]=q.v.some(e=>e[0]===sv[q.k])?sv[q.k]:q.d;return o;}
  function setOpt(def,k,v){const d=data(),q=def&&def.opts&&def.opts.find(e=>e.k===k);if(!q||!q.v.some(e=>e[0]===v))return;if(!d.opt||typeof d.opt!=='object')d.opt={};(d.opt[def.id]=d.opt[def.id]||{})[k]=v;G.save();}
  const clock=t=>Math.floor(t/60)+':'+two(Math.floor(t%60));

  /* ================= Mehrspieler ================= */
  const CH='pty';
  const mp=()=>SH.mp||null;
  const role=()=>{try{const m=mp();return m&&m.role||null;}catch(e){return null;}};
  const humans=()=>{try{return G.players?G.players():1;}catch(e){return 1;}};
  const realPeers=()=>{try{const m=mp();return m&&m.ST?m.ST.peers.filter(p=>p.open&&p.w===G.S.world):[];}catch(e){return[];}};
  const isGuest=()=>role()==='guest'&&humans()>1;
  const netOn=()=>{const r=role();return !!r&&(r==='host'?realPeers().length>0:humans()>1);};
  const myId=()=>{try{const m=mp();return m&&m.ST&&role()?m.ST.myId:0;}catch(e){return 0;}};
  function send(d){if(!netOn())return;try{mp().send(CH,d);}catch(e){}}
  const R2=(k,v)=>typeof v==='number'&&!Number.isInteger(v)?Math.round(v*100)/100:v;

  /* Teilnehmer: echte Spieler zuerst, dann Bots bis CFG.n */
  function roster(max,num){   /* num (31.12.): feste Teilnehmerzahl eines Spiels (def.n, z. B. Panzerschlacht 6), sonst CFG.n */
    const out=[{id:myId(),name:myName(),bot:false}];
    if(role()==='host')for(const p of realPeers())out.push({id:p.id,name:String(p.name||'Spieler').slice(0,16),bot:false});
    else if(!role()){const t=mp()&&mp().testPlayers;for(let i=1;i<Math.min(4,t||1);i++)out.push({id:100+i,name:'Spieler '+(i+1),bot:true,sim:true});}
    const n=num||Math.min(max||CFG.n,CFG.n),bn=BOTN.slice().sort(()=>Math.random()-.5);let b=0;
    while(out.length<n){out.push({id:200+b,name:'Zombie '+bn[b%bn.length]+(b<bn.length?'':' '+(1+Math.floor(b/bn.length))),bot:true});b++;}
    const lv=SH.diff?SH.diff.level():data().skill,sk=CFG.skill[lv]!=null?CFG.skill[lv]:.15;
    return out.slice(0,n).map((p,i)=>Object.assign(p,{col:i,sk:clamp(sk+G.rnd(-.1,.1),.1,1)}));
  }

  /* ================= Sitzung ================= */
  let PS=null;          // {host, pl, me, ev:{n,list,i,tot}|null, ctx, ph, pt, res, gseq}
  let gseq=0,evN=0,lastEv=0,sendT=0,lastSent='',sendAge=0,auto=false;
  function mkCtx(def,pl,host){
    const me=pl.findIndex(p=>!p.bot&&p.id===myId());
    const ctx={def,id:def.id,pl,me,host,s:{sc:pl.map(()=>0)},st:{},t:0,T:def.time,done:false,ph:'intro',
      isBot:i=>!!pl[i]&&(pl[i].bot||(auto&&i===me)),
      skill:i=>pl[i]?pl[i].sk:.6,
      act(a,v){if(PS&&PS.ph!=='play'&&!def.anyPhase)return;if(def.localAct&&callM(def,'localAct',ctx,a,v)===true)return;if(ctx.host){if(ctx.me>=0)try{def.input&&def.input(ctx,ctx.me,a,v,{x:P.x,z:P.z,y:P.y});}catch(e){err(e);}}
        else send({t:'in',g:gseq,a,v,p:[+P.x.toFixed(2),+P.z.toFixed(2),+P.y.toFixed(2)]});},
      fx(ev){if(!ctx.host)return;ev.n=++evN;ctx.s.ev=(ctx.s.ev||[]).concat([ev]).slice(-12);applyEv(ctx,ev);},
      pos(i){const p=pl[i];if(!p)return null;
        if(ctx.isBot(i)){const q=ctx.s.p&&ctx.s.p[i];return q?q:null;}
        if(i===ctx.me)return{x:P.x,z:P.z,y:P.y,yaw:P.yaw};
        const r=remote(p.id);return r?{x:r.x,z:r.z,y:r.y,yaw:r.yaw}:null;},
      ui(html){if(!gameEl)return;if(html!==ctx._ui){ctx._ui=html;gameEl.innerHTML=html;}},
      get el(){return gameEl;},
      done_:false,finish(){ctx.done=true;}};
    return ctx;
  }
  function remote(id){try{const N=G.NET;if(!N)return null;return N.remotes.find(r=>r.id===id)||null;}catch(e){return null;}}
  const err=e=>console.error('Mod-Fehler',e);
  const call=(fn,...a)=>{if(typeof fn!=='function')return undefined;try{return fn(...a);}catch(e){err(e);}return undefined;};
  const callM=(o,k,...a)=>{const fn=o&&o[k];if(typeof fn!=='function')return undefined;try{return fn.apply(o,a);}catch(e){err(e);}return undefined;};

  function why(){
    if(!onIsle())return'Party-Spiele gibt es auf der Party-Insel.';
    if(PS)return'Es läuft schon ein Spiel.';
    if(isGuest())return'Der Gastgeber wählt das Spiel. Du spielst dann von selbst mit.';
    return'';
  }
  /* Ein Spiel starten (Gastgeber oder allein). opts: {ev} */
  function start(gid,opts){
    const w=PS&&opts&&opts.keep?'':why();if(w){G.toast(w);return false;}
    const def=game(gid);if(!def)return false;
    const o=def.opts?Object.assign(optOf(def),opts&&opts.opt||{}):null;
    const lk=locked(def);if(lk){G.toast(lk);return false;}   /* def.lock(): Text, wenn das Spiel noch gesperrt ist (z. B. Flucht ab Level 2) */
    const hn=1+(role()==='host'?realPeers().length:0);if(hn>def.max){G.toast('Dieses Spiel geht nur mit höchstens '+def.max+' Spielern.');return false;}
    const pl=opts&&opts.pl||(def.mkPl&&callM(def,'mkPl',roster(CFG.n)))||roster(Math.max(def.max,CFG.n),typeof def.n==='function'?Math.max(hn,callM(def,'n',o)||0):def.n);   /* def.mkPl(Liste): eigene Teilnehmer-Liste (Kart: nur echte Spieler); def.n: feste Anzahl (Panzer) */
    gseq++;evN=0;lastSent='';
    const ctx=mkCtx(def,pl,true);if(o)ctx.st.o=o;
    const ev=opts&&opts.ev||null;
    if(!PS)PS={host:true,pl,me:ctx.me,ev};
    PS.ev=ev;PS.pl=pl;PS.me=ctx.me;PS.ctx=ctx;PS.host=true;PS.res=null;PS.gseq=gseq;PS.more=false;
    callM(def,'start',ctx);
    setPhase('intro',def.intro||CFG.intro);
    send({t:'g',g:gseq,id:gid,pl:pl.map(p=>[p.id,p.name,p.bot?1:0]),st:ctx.st,T:ctx.T,ev:ev?{n:ev.n,i:ev.i,tot:ev.tot,list:ev.list}:null});
    enter(ctx);
    return true;
  }
  function startRandom(){const pool=GAMES.filter(g=>g.max>=1+(role()==='host'?realPeers().length:0)&&!g.noRandom&&!locked(g));if(!pool.length)return false;
    const d=data(),least=pool.slice().sort((a,b)=>(d.plays[a.id]||0)-(d.plays[b.id]||0)+Math.random()-.5);return start(least[0].id);}
  function startEvening(n){
    const w=why();if(w){G.toast(w);return false;}
    n=n===5?5:3;const hn=1+(role()==='host'?realPeers().length:0);
    const pool=GAMES.filter(g=>g.max>=hn&&!g.noEvening&&!locked(g)).sort(()=>Math.random()-.5);if(pool.length<n)return false;
    const list=pool.slice(0,n).map(g=>g.id),pl=roster(CFG.n);
    data().ev++;
    return start(list[0],{ev:{n,list,i:0,tot:pl.map(()=>0)},pl});
  }
  function setPhase(ph,t){if(!PS)return;if(ph==='play'&&PS.ph!=='play')losT=.8;PS.ph=ph;PS.pt=t;if(PS.ctx)PS.ctx.ph=ph;sigBar='';drawOverlay();if(PS.host)sendState(true);}

  /* Betreten eines Spiels (alle Geräte) */
  let myModal=false;
  function modal(on){if(on){if(G.state==='play'){G.setState('modal');myModal=true;}else if(G.state==='modal')myModal=true;}
    else if(myModal){myModal=false;if(G.state==='modal')G.setState('play');}if(!on&&contEl)contEl.hidden=true;}
  /* Zurück ins Spiel: Am Computer braucht die Maus-Sperre einen Klick. Ohne Klick zeigt ein großer Knopf „Weiter“ */
  let lockSeen=false;document.addEventListener('pointerlockchange',()=>{if(document.pointerLockElement)lockSeen=true;});
  function toPlay(txt){if(G.touch||!lockSeen||(navigator.userActivation&&navigator.userActivation.isActive)){modal(false);return;}
    modal(true);if(contEl){contEl.textContent=txt||'Klick hier zum Mitspielen';contEl.hidden=false;}}
  function enter(ctx){
    const def=ctx.def;
    hideWin();
    if(def.ui){modal(true);if(ctx.me>=0){const sp=(def.spots||SPOTS)[ctx.me]||SPOTS[0];P.x=sp.x;P.z=sp.z;P.y=sp.y||0;P.yaw=sp.yaw!=null?sp.yaw:Math.PI;}else placePlaza();}
    else{toPlay();
      if(ctx.me>=0){const sp=callM(def,'startPos',ctx,ctx.me)||{x:FC.x,z:FC.z,yaw:0};P.x=sp.x;P.z=sp.z;P.y=sp.y||0;P.vy=0;P.yaw=sp.yaw||0;P.pitch=-.1;P.kx=P.kz=0;}
      else placePlaza();
      try{const i=G.S.hot.indexOf('sword');if(i>=0&&G.S.sel!==i){G.S.sel=i;G.resetSig();}}catch(e){}}
    P.sit=null;P.pose=null;
    callM(def,'enter',ctx);
    try{camOn(ctx);}catch(e){err(e);}
    sigBar='';drawOverlay();
  }
  function placePlaza(){P.x=SPAWN.x+G.rnd(-2,2);P.z=SPAWN.z;P.y=0;P.vy=0;P.yaw=0;P.kx=P.kz=0;}
  function leaveGame(ctx){if(!ctx)return;callM(ctx.def,'leave',ctx);camOff();if(G.CAMK)G.CAMK.ov=null;P.pose=null;
    try{for(const r of (G.NET?G.NET.remotes:[]))if(r._ptPose){r.pose=null;r._ptPose=false;}}catch(e){}if(gameEl)gameEl.innerHTML='';ctx._ui='';}

  /* Ende eines Spiels (Gastgeber) */
  function finishGame(){
    const ctx=PS&&PS.ctx;if(!ctx||!PS.host||PS.ph==='res')return;
    let sc=callM(ctx.def,'end',ctx);if(!Array.isArray(sc))sc=ctx.s.sc||[];
    sc=ctx.pl.map((p,i)=>+sc[i]||0);
    const rk=callM(ctx.def,'ranks',ctx,sc)||ranks(sc),pts=rk.map(r=>CFG.pts[r]||0);   /* def.ranks: eigene Plätze (Kart: nach Team) */
    const txt=ctx.pl.map((p,i)=>fmtScore(ctx.def,sc[i],i,ctx));
    if(PS.ev){pts.forEach((v,i)=>PS.ev.tot[i]+=v);}
    PS.res={sc,rk,pts,txt,ev:PS.ev?{n:PS.ev.n,i:PS.ev.i,tot:PS.ev.tot.slice(),list:PS.ev.list}:null};
    send({t:'r',g:gseq,res:PS.res});
    onResult(PS.res);
    setPhase('res',PS.ev?CFG.result:1e9);
  }
  function ranks(sc){return sc.map(v=>sc.filter(w=>w>v).length);}
  function fmtScore(def,v,i,ctx){const f=def.fmt?callM(def,'fmt',v,i,ctx):null;return f!=null?String(f):String(Math.round(v*10)/10)+' Punkte';}

  /* Ergebnis auf jedem Gerät: Anzeige, Belohnung, Rekord */
  function onResult(res){
    const ctx=PS&&PS.ctx;if(!ctx)return;
    PS.res=res;ctx.s.sc=res.sc;
    if(!ctx.def.ui)modal(true);
    camOff();if(G.CAMK&&!ctx.def.ui)G.CAMK.ov=null;
    let rew='';
    const me=ctx.me;
    if(me>=0){
      const d=data(),r=res.rk[me],id=ctx.id;
      d.plays[id]=(d.plays[id]||0)+1;d.games++;
      if(r===0){d.wins[id]=(d.wins[id]||0)+1;d.won++;}
      const old=d.hi[id];if(old==null||res.sc[me]>old)d.hi[id]=res.sc[me];
      const day=today();if(d.day!==day){d.day=day;d.dayN=0;}
      if(d.dayN<CFG.perDay){d.dayN++;const c=Math.max(1,Math.round(base()*(CFG.coins[r]||1)*(callM(ctx.def,'pay',ctx)||1)));G.addCoins(c);   /* def.pay: Faktor für lange Spiele */
        let xp=0;try{xp=Math.max(1,Math.round(G.xpNeed()*(CFG.xp[r]||.01)));G.gainXp(xp);}catch(e){}
        rew='+'+G.fmt(c)+' Münzen'+(xp?' · +'+G.fmt(xp)+' XP':'');try{G.SND.coin();}catch(e){}}
      else rew='Heute gibt es keine Münzen mehr, nur Rekorde und Punkte.';
      try{const A=SH.album;if(A){A.give('pty_gast');if(r===0&&d.won>=10)A.give('pty_loewe');}}catch(e){}
      callM(ctx.def,'reward',ctx,res,me);
      if(r===0){G.beep(660,.12,'triangle',.06);setTimeout(()=>G.beep(990,.2,'triangle',.06),130);}else G.beep(440,.15,'triangle',.05);
      G.save();
    }
    PS.rew=rew;sigBar='';drawOverlay();
  }
  /* Nach dem Ergebnis: nächstes Spiel, Treppchen oder zurück zur Auswahl (Gastgeber) */
  function afterResult(choice){
    if(!PS||!PS.host)return;
    const ev=PS.ev;
    if(ev){
      if(ev.i+1<ev.n){leaveGame(PS.ctx);ev.i++;start(ev.list[ev.i],{keep:true,ev,pl:PS.pl});return;}
      leaveGame(PS.ctx);podium();return;
    }
    if(choice==='again'){const id=PS.ctx.id,pl=PS.pl,opt=PS.ctx.st.o;leaveGame(PS.ctx);start(id,{keep:true,pl,opt});return;}
    if(choice==='opt'){const def=PS.ctx.def;endSession(false);setTimeout(()=>{if(openWin())drawOpt(def);},50);return;}
    endSession(choice==='more');
  }
  function podium(){
    if(!PS)return;const tot=PS.ev?PS.ev.tot:PS.res.pts,rk=ranks(tot);
    PS.pod={tot,rk,pl:PS.pl.map(p=>[p.id,p.name,p.bot?1:0])};PS.ctx=null;clearTags();
    send({t:'pod',g:gseq,pod:PS.pod});
    onPodium(PS.pod);
    setPhase('pod',CFG.podium);
  }
  function onPodium(pod){
    if(!PS)return;PS.pod=pod;PS.ctx=PS.ctx||null;
    modal(true);
    const me=PS.me,r=me>=0?pod.rk[me]:-1;
    const spot=podSpot(r,me);if(me>=0){P.x=spot.x;P.z=spot.z;P.y=spot.y;P.yaw=Math.PI;}
    if(G.CAMK)G.CAMK.ov={x:64,y:3.2,z:22.5,yaw:0,pitch:-.03};
    if(me>=0){const d=data();
      if(r===0){d.evWins++;const c=Math.max(1,Math.round(base()*CFG.evCoins));G.addCoins(c);PS.rew='Party-König! +'+G.fmt(c)+' Münzen';
        try{const A=SH.album;if(A){A.give('pty_koenig');if(PS.ev&&PS.ev.n===5&&pod.tot[me]>=CFG.pts[0]*5)A.give('pty_gold');}}catch(e){}
        try{const pa=SH.pass;if(pa&&pa.addPoints)pa.addPoints(3);}catch(e){}
        G.banner('Party-König!');}
      else{PS.rew='Platz '+(r+1)+'. Super gefeiert!';G.banner('Platz '+(r+1));}
      G.save();}
    fanfare();sigBar='';drawOverlay();
  }
  /* Treppchen: Platz 1 Mitte oben, 2 links, 3 rechts, 4 daneben */
  const POD=[{x:64,z:14.6,y:1.2},{x:61.4,z:14.6,y:.8},{x:66.6,z:14.6,y:.5},{x:69.6,z:15,y:0}];
  function podSpot(r,i){const s=POD[Math.max(0,Math.min(3,r))];if(!PS||!PS.pod)return s;const same=PS.pod.rk.map((v,j)=>[v,j]).filter(q=>q[0]===r).map(q=>q[1]),k=same.indexOf(i);
    return{x:s.x+(same.length>1?(k-(same.length-1)/2)*.9:0),z:s.z,y:s.y};}
  function endSession(reopen){
    if(!PS)return;
    if(PS.host)send({t:'end',g:gseq});
    leaveGame(PS.ctx);PS=null;toPlay('Weiter');if(G.CAMK)G.CAMK.ov=null;
    placePlaza();hideOverlay();clearTags();
    if(reopen)setTimeout(()=>openWin(),50);
  }
  function abort(msg){
    if(!PS)return false;
    if(PS.host)send({t:'x',g:gseq,m:msg||''});
    leaveGame(PS.ctx);PS=null;toPlay('Weiter');placePlaza();hideOverlay();clearTags();
    G.toast(msg||'Das Party-Spiel ist abgebrochen.');return true;
  }

  /* ================= Takt ================= */
  function tick(dt){
    if(!PS)return;
    if(losT>0){losT-=dt;if(losT<=0)drawOverlay();}
    if(PS.ph==='pod'){if(PS.host){PS.pt-=dt;if(PS.pt<=0)endSession(false);}else PS.pt-=dt;confettiT-=dt;if(confettiT<=0){confettiT=.35;G.puff(64+G.rnd(-4,4),3+G.rnd(0,2),15,[G.rnd(.5,1),G.rnd(.3,1),G.rnd(.3,1)],10);}drawBarLazy();return;}
    const ctx=PS.ctx;if(!ctx)return;
    if(G.CAMK&&ctx.def.ui&&PS.ph!=='res'){const c=typeof ctx.def.cam==='function'?callM(ctx.def,'cam',ctx):ctx.def.cam;G.CAMK.ov=c||CAM_STAGE;}
    if(ctx.def.ui&&G.state==='play'&&PS.ph!=='res')modal(true);
    if(!ctx.def.ui&&PS.ph!=='res'&&ctx.me>=0){keepIn(ctx);if(PS.ph==='intro'||PS.ph==='count'){P.root=Math.max(P.root||0,.15);}}
    if(PS.host){
      PS.pt-=dt;
      if(PS.ph==='intro'&&PS.pt<=0)setPhase('count',CFG.count);
      else if(PS.ph==='count'){if(Math.ceil(PS.pt)!==Math.ceil(PS.pt+dt))tickBeep(Math.ceil(PS.pt));if(PS.pt<=0){setPhase('play',0);G.beep(880,.25,'square',.05);}}
      else if(PS.ph==='play'){
        ctx.t+=dt;
        callM(ctx.def,'update',ctx,dt);
        if(auto&&ctx.me>=0&&!ctx.def.ui){const q=ctx.s.p&&ctx.s.p[ctx.me];if(q){P.x=q.x;P.z=q.z;if(q.y!=null)P.y=q.y;}}
        if(ctx.t>=ctx.T||ctx.done){finishGame();return;}
      }
      else if(PS.ph==='res'){if(PS.pt<=0)afterResult('next');}
      sendState(false,dt);
    }else{
      PS.pt-=dt;
      if(PS.ph==='play')ctx.t=Math.min(ctx.T,ctx.t+dt);
      smooth(ctx.s,Math.min(1,dt*10));
    }
    if(PS.ph==='play'){if(ctx.me>=0)scorePop(ctx);callM(ctx.def,'local',ctx,dt);}
    else if(PS.ph==='count'&&!PS.host&&Math.ceil(PS.pt)!==Math.ceil(PS.pt+dt))tickBeep(Math.ceil(PS.pt));
    drawBarLazy();
  }
  let confettiT=0,losT=0;
  /* Feinschliff: eigener Punkt dazu oder weg = kleiner Hinweis oben mit Ton (mods/spielrahmen.js) */
  function scorePop(ctx){const v=+(ctx.s.sc&&ctx.s.sc[ctx.me])||0;if(ctx._pv==null){ctx._pv=v;return;}const d=Math.round((v-ctx._pv)*10)/10;if(!d)return;ctx._pv=v;
    if(!POP[ctx.id]||auto)return;const R=SH.rahmen;if(R)try{R.pop((d>0?'+':'')+d,d<0?'bad':d>=3&&d<10?'gold':'good');}catch(e){}}
  function tickBeep(n){if(n>0)G.beep(520,.12,'square',.05);}
  function keepIn(ctx){const a=ctx.def.area||FIELD;if(PS.ph==='play'||PS.ph==='intro'||PS.ph==='count'){P.x=clamp(P.x,a.x0+.4,a.x1-.4);P.z=clamp(P.z,a.z0+.4,a.z1-.4);}}
  function sendState(force,dt){
    if(!PS||!PS.host||!netOn())return;
    sendT-=dt||0;sendAge+=dt||0;if(!force&&sendT>0)return;sendT=CFG.send;
    const ctx=PS.ctx;if(!ctx)return;
    const body=JSON.stringify(ctx.s,R2);
    if(!force&&body===lastSent&&sendAge<1)return;lastSent=body;sendAge=0;
    send({t:'s',g:gseq,ph:PS.ph,pt:+PS.pt.toFixed(2),tm:+ctx.t.toFixed(2),s:body});
  }

  /* Gäste: geglätteter Stand (x, z, y, yaw wandern weich zum neuen Wert) */
  const LERP={x:1,z:1,y:1,yaw:1};
  function merge(d,s){
    for(const k in s){const v=s[k],o=d[k];
      if(v&&typeof v==='object'){if(!o||typeof o!=='object'||Array.isArray(o)!==Array.isArray(v))d[k]=Array.isArray(v)?[]:{};merge(d[k],v);}
      else if(LERP[k]&&typeof v==='number'&&typeof o==='number'&&Math.abs(v-o)<6)d['_'+k]=v;
      else{d[k]=v;if(LERP[k])delete d['_'+k];}}
    if(Array.isArray(d))d.length=s.length;else for(const k in d)if(!(k in s)&&k[0]!=='_')delete d[k];
  }
  function smooth(o,k){if(!o||typeof o!=='object')return;for(const key in o){const v=o[key];if(v&&typeof v==='object')smooth(v,k);else if(key[0]==='_'&&LERP[key.slice(1)]){const b=key.slice(1);o[b]+=(v-o[b])*k;}}}

  /* Ereignisse: tp (versetzen), kick (Stoß), out, Spiel-eigene über def.onEv */
  function applyEv(ctx,ev){
    if(ev.i===ctx.me&&ctx.me>=0&&!(auto)){
      if(ev.k==='tp'){P.x=ev.x;P.z=ev.z;if(ev.y!=null)P.y=ev.y;P.vy=0;P.kx=P.kz=0;if(ev.yaw!=null)P.yaw=ev.yaw;}
      else if(ev.k==='kick'){P.kx+=ev.vx;P.kz+=ev.vz;}
    }
    callM(ctx.def,'onEv',ctx,ev);
  }

  G.mpChans=G.mpChans||{};
  G.mpChans[CH]=(d,from)=>{
    if(!d||typeof d!=='object')return;
    if(!isGuest()){   // Gastgeber
      if(d.t==='in'&&PS&&PS.ctx&&d.g===gseq&&PS.host){const ctx=PS.ctx,i=ctx.pl.findIndex(p=>!p.bot&&p.id===from);
        if(i<0||(PS.ph!=='play'&&!ctx.def.anyPhase))return;const p=Array.isArray(d.p)?{x:+d.p[0],z:+d.p[1],y:+d.p[2]}:null;
        callM(ctx.def,'input',ctx,i,String(d.a||''),d.v,p);}
      return;}
    // Gast
    if(d.t==='g'){const def=game(d.id);if(!def){G.toast('Dieses Party-Spiel fehlt bei dir.');return;}
      if(PS&&PS.ctx)leaveGame(PS.ctx);
      const pl=(d.pl||[]).map((q,i)=>({id:q[0],name:String(q[1]||''),bot:!!q[2],col:i,sk:.6}));
      gseq=d.g;const ctx=mkCtx(def,pl,false);ctx.st=d.st||{};ctx.T=+d.T||def.time;
      PS={host:false,pl,me:ctx.me,ev:d.ev||null,ctx,ph:'intro',pt:def.intro||CFG.intro,gseq:d.g};lastEv=0;
      callM(def,'view',ctx);enter(ctx);G.toast('Party-Spiel: '+def.name+'!');return;}
    if(!PS||d.g!==PS.gseq){return;}
    const ctx=PS.ctx;
    if(d.t==='s'&&ctx){let s;try{s=JSON.parse(d.s);}catch(e){return;}
      if(s.ev)for(const ev of s.ev)if(ev.n>lastEv){lastEv=ev.n;applyEv(ctx,ev);}
      merge(ctx.s,s);if(d.ph!==PS.ph){PS.ph=d.ph;ctx.ph=d.ph;sigBar='';if(d.ph==='play'){G.beep(880,.25,'square',.05);losT=.8;}}
      PS.pt=+d.pt||0;if(Math.abs(ctx.t-d.tm)>.25)ctx.t=+d.tm||0;drawOverlay();}
    else if(d.t==='r'&&ctx){PS.ph='res';ctx.ph='res';PS.ev=d.res.ev||PS.ev;onResult(d.res);}
    else if(d.t==='pod'){if(ctx)leaveGame(ctx);PS.ctx=null;PS.ph='pod';PS.pt=CFG.podium;onPodium(d.pod);}
    else if(d.t==='end'){endSession(false);}
    else if(d.t==='x'){abort(d.m||'Der Gastgeber hat das Party-Spiel beendet.');}
  };

  /* ================= Hooks ================= */
  let selfCall=false,lastUpd=0,lastRaf=0;
  HOOK.update.push(dt=>{
    if(!selfCall)lastUpd=performance.now();
    if(onIsle()){
      for(const z of G.zombies)if(!z.dead&&!z.net)z.dead=true;
      const M2=G.MOD;M2.fog[0]=70;M2.fog[1]=190;const sk=[.55,.8,1],li=[1.06,1.03,.98];for(let j=0;j<3;j++){M2.sky[j]=sk[j];M2.light[j]=li[j];}
      P.protect=Math.max(P.protect||0,.5);
      try{const sm=G.stamMax();if(P.stam<sm*.6)P.stam=sm*.6;}catch(e){}
      if(!PS||!(PS.ctx&&(PS.ctx.def.ui||PS.ctx.def.land))){P.x=clamp(P.x,ISLE.x0,ISLE.x1);P.z=clamp(P.z,ISLE.z0,ISLE.z1);}
    }else if(PS&&!PS.host&&PS.ph!=='pod'){abort('Du hast die Party-Insel verlassen.');}
    else if(PS&&PS.host){abort('Die Party ist vorbei, weil du die Insel verlassen hast.');}
    try{tick(dt);}catch(e){err(e);}
  });
  /* Im eigenen Fenster (Zustand „modal“) läuft der Kern nicht weiter: dann treibt diese Schleife die Mods an (auch den Mehrspieler-Funk) */
  function raf(now){
    requestAnimationFrame(raf);
    const dt=Math.min(.05,Math.max(0,(now-(lastRaf||now))/1000));lastRaf=now;
    if(!PS||G.state!=='modal'||!myModal||now-lastUpd<80)return;
    selfCall=true;try{MVZ.update(dt);}catch(e){err(e);}finally{selfCall=false;}
  }
  requestAnimationFrame(raf);
  HOOK.world.push(i=>{
    if(i===idx){try{const p=SH.pets;if(p&&p.animals)p.animals.length=0;}catch(e){}}
    else if(mainW(i)){try{data().from=i;}catch(e){}}
  });
  HOOK.start.push(()=>{PS=null;hideOverlay();hideWin();if(onIsle()){goHome(true);}});
  HOOK.respawn.push(()=>{if(onIsle())goHome(true);});
  HOOK.death.push(()=>{if(PS)abort();});

  /* ================= Hin und zurück ================= */
  let gate=null;   // {x,z} Party-Tor im Lager (wird beim Bauen der Welt gesucht)
  function canGo(){
    const sh=SH;
    if(sh.defense&&sh.defense.active)return'Bring erst die Verteidigung zu Ende.';
    if((sh.boss&&sh.boss.active)||(sh.dragon&&sh.dragon.active))return'Besiege erst den Boss.';
    try{if(sh.parkour&&sh.parkour.active)return'Du bist gerade im Parkour-Rennen.';}catch(e){}
    try{if(sh.arena&&sh.arena.active)return'Du bist gerade in der Arena.';}catch(e){}
    return'';
  }
  function goIsle(){
    if(onIsle())return false;
    const w=canGo();if(w){G.toast(w);G.SND&&G.SND.no&&G.SND.no();return false;}
    const d=data();d.from=mainW(G.S.world)?G.S.world:(d.from||0);G.S.maps[idx]=true;
    G.travel(idx);G.toast('Willkommen auf der Party-Insel! Geh zur Party-Tafel und such dir ein Spiel aus.');
    try{const A=SH.album;if(A)A.give('pty_insel');}catch(e){}
    G.save();return true;
  }
  function goHome(quiet){
    if(PS)abort('Party beendet.');
    const d=data(),to=mainW(d.from)&&G.WORLDS[d.from]?d.from:0;
    if(G.S.world!==to)G.travel(to);
    if(gate){P.x=gate.x;P.z=gate.z+2.2;P.yaw=Math.PI;P.y=0;P.vy=0;}
    if(!quiet)G.toast('Zurück im Lager. Das Party-Tor bleibt offen.');
    return true;
  }
  /* Party-Tor im Lager: freien Platz suchen (Hindernisse, Wege, Laternen meiden) */
  const GATE_TRY=[[47.5,65.7],[38.3,66.2],[53.4,75],[39.6,75.2],[21,76.6],[17.5,64.6]];
  HOOK.solids.push((add,world)=>{
    if(world===idx){gate=null;return;}
    if(!(world<6||(G.WORLDS[world]&&G.WORLDS[world].main))){gate=null;return;}
    gate=null;const lx=G.LX||28;
    for(const c of GATE_TRY){const x=c[0],z=c[1];if(x+2.2>lx-.5)continue;
      let ok=!G.onPath(x,z,1.2)&&!G.onPath(x,z+1.6,.6);
      if(ok)for(const b of G.solids){if(b.dead)continue;if(x+2.1>b.x0&&x-2.1<b.x1&&z+1.4>b.z0&&z-.9<b.z1){ok=false;break;}}
      if(ok)for(const l of(G.LAGER_LAMPS||[]))if(hyp(l[0]-x,l[1]-z)<2.6){ok=false;break;}
      if(ok){gate={x,z};break;}}
    if(!gate)return;
    for(const dx of[-1.5,1.5])add(gate.x+dx-.2,gate.z-.2,gate.x+dx+.2,gate.z+.2,3.8,{pty:true});
  });
  const IT_GATE={id:'party-gate',x:0,z:0,r:2.4,txt:'Rechtsklick: Zur Party-Insel',tt:'Antippen: Zur Party-Insel',use(){goIsle();}};
  const IT_BOARD={id:'party-board',x:BOARD.x,z:BOARD.z-1.3,r:2.6,txt:'Rechtsklick: Party-Spiel wählen',tt:'Antippen: Party-Spiel wählen',use(){openWin();}};
  const IT_HOME={id:'party-home',x:HOME.x,z:HOME.z-1,r:2.4,txt:'Rechtsklick: Zurück ins Lager',tt:'Antippen: Zurück ins Lager',use(){goHome(false);}};
  HOOK.interact.push(w=>{
    if(w===idx)return PS?[]:[IT_BOARD,IT_HOME];
    if(gate&&(w<6||(G.WORLDS[w]&&G.WORLDS[w].main))){IT_GATE.x=gate.x;IT_GATE.z=gate.z+1.1;return[IT_GATE];}
    return[];
  });

  /* ================= Zeichnen: Tor, Insel ================= */
  const C={wood:G.hex('#8a5a2c'),wood2:G.hex('#6b4526'),white:[.96,.96,.94],gold:G.hex('#f4c430'),pink:G.hex('#e06bd8'),stone:[.72,.7,.68],dark:[.18,.16,.2]};
  function drawArch(m,x,z,big){
    const h=big?4.2:3.6;
    for(const dx of[-1.5,1.5]){for(let y=0;y<h;y+=.6){const c=PRGB[Math.floor(y/.6+(dx>0?2:0))%4];m.box(null,x+dx-.2,y,z-.2,x+dx+.2,Math.min(h,y+.6),z+.2,c);}
      m.box(null,x+dx-.28,h,z-.28,x+dx+.28,h+.12,z+.28,C.gold);}
    m.box(null,x-1.75,h-.5,z-.14,x+1.75,h-.05,z+.14,C.pink);
    m.box(null,x-1.2,h-.05,z-.1,x+1.2,h+.75,z+.1,C.dark);
    for(let i=0;i<5;i++)m.box(null,x-1+i*.5-.13,h+.17,z-.13,x-1+i*.5+.13,h+.43,z-.1,PRGB[i%4]);
    for(let i=0;i<6;i++){const bx=x-1.55+i*.62;m.box(null,bx-.12,h-.9,z-.03,bx+.12,h-.5,z+.03,PRGB[(i+1)%4]);}
    for(const dx of[-1.5,1.5])for(let k=0;k<3;k++){const bx=x+dx+(k-1)*.3,by=h+.6+k%2*.35;m.box(null,bx-.17,by,z-.17,bx+.17,by+.4,z+.17,PRGB[(k+(dx>0?1:2))%4]);m.box(null,bx-.01,h+.12,z-.01,bx+.01,by,z+.01,C.white);}
  }
  function palm(m,x,z,h){for(let y=0;y<h;y+=.5){const o=Math.sin(y*.6)*.25;m.box(null,x+o-.18,y,z-.18,x+o+.18,y+.5,z+.18,y%1?C.wood:C.wood2);}
    const o=Math.sin(h*.6)*.25,g=[.25,.62,.25];for(const a of[0,1.57,3.14,4.71,.78,2.35,3.93,5.5]){const dx=Math.sin(a),dz=Math.cos(a);for(let k=1;k<=3;k++){const px=x+o+dx*k*.6,pz=z+dz*k*.6,py=h-(k*k)*.12;m.box(null,px-.3,py-.06,pz-.3,px+.3,py+.06,pz+.3,g);}}}
  function drawIsle(m){
    /* Spielfeld mit Rand und Wimpeln */
    for(let x=FIELD.x0;x<FIELD.x1;x+=2)for(let z=FIELD.z0;z<FIELD.z1;z+=2){const k=((x+z)/2)&1;m.box(null,x,0,z,x+2,.03,z+2,k?[.55,.83,.5]:[.5,.77,.45]);}
    const fx0=FIELD.x0-.3,fx1=FIELD.x1+.3,fz0=FIELD.z0-.3,fz1=FIELD.z1+.3;
    for(let x=fx0;x<=fx1+.01;x+=3.5){for(const z of[fz1])m.box(null,x-.08,0,z-.08,x+.08,1.6,z+.08,C.wood2);}
    for(let z=fz0;z<=fz1+.01;z+=3){for(const x of[fx0,fx1])m.box(null,x-.08,0,z-.08,x+.08,1.6,z+.08,C.wood2);}
    m.box(null,fx0,1.45,fz1-.03,fx1,1.5,fz1+.03,C.white);m.box(null,fx0-.03,1.45,fz0,fx0+.03,1.5,fz1,C.white);m.box(null,fx1-.03,1.45,fz0,fx1+.03,1.5,fz1,C.white);
    for(let x=fx0+.4,i=0;x<fx1;x+=.9,i++)m.box(null,x-.18,1.15,fz1-.02,x+.18,1.45,fz1+.02,PRGB[i%4]);
    for(let z=fz0+.4,i=0;z<fz1;z+=.9,i++){m.box(null,fx0-.02,1.15,z-.18,fx0+.02,1.45,z+.18,PRGB[i%4]);m.box(null,fx1-.02,1.15,z-.18,fx1+.02,1.45,z+.18,PRGB[(i+2)%4]);}
    /* Bühne mit Rückwand */
    m.box(null,54,0,10,74,.12,12,C.wood);
    m.box(null,54,0,9.6,74,5,10,[.3,.18,.4]);
    for(let i=0;i<10;i++)m.box(null,54.2+i*2,.2,10,55.8+i*2,4.8,10.05,i%2?[.42,.24,.55]:[.36,.2,.48]);
    for(let i=0;i<20;i++){const x=54.5+i;m.box(null,x-.15,4.4,10.05,x+.15,4.7,10.15,PRGB[i%4]);}
    m.box(null,58,3.4,10.06,70,4.2,10.16,C.dark);for(let i=0;i<5;i++)m.box(null,59+i*2.4,3.55,10.17,60.4+i*2.4,4.05,10.22,PRGB[i%4]);
    for(const x of[54,74]){m.box(null,x-.3,0,9.5,x+.3,5.6,10.1,C.wood2);m.box(null,x-.45,5.6,9.4,x+.45,5.9,10.2,C.gold);}
    /* Party-Tafel */
    const b=BOARD;for(const dx of[-1.6,1.6])m.box(null,b.x+dx-.1,0,b.z-.1,b.x+dx+.1,2.6,b.z+.1,C.wood2);
    m.box(null,b.x-1.8,.9,b.z-.12,b.x+1.8,2.7,b.z+.08,C.wood);m.box(null,b.x-1.7,1,b.z-.15,b.x+1.7,2.6,b.z-.1,[.14,.22,.18]);
    for(let i=0;i<14;i++){const c=i%7,r=Math.floor(i/7),x=b.x-1.45+c*.48,y=2.25-r*.5;m.box(null,x-.17,y-.17,b.z-.18,x+.17,y+.17,b.z-.15,PRGB[(i*3)%4]);}
    m.box(null,b.x-1.3,1.15,b.z-.18,b.x+1.3,1.35,b.z-.15,C.gold);
    /* Ballon-Trauben an den Feldecken, bunte Zelte am Platz */
    for(const p of[[fx0,fz0],[fx1,fz0],[fx0,fz1],[fx1,fz1]]){m.box(null,p[0]-.1,0,p[1]-.1,p[0]+.1,1.8,p[1]+.1,C.wood2);
      for(let k=0;k<5;k++){const bx=p[0]+Math.sin(k*1.3)*.45,bz=p[1]+Math.cos(k*1.3)*.45,by=2.6+(k%3)*.4;m.box(null,bx-.22,by,bz-.22,bx+.22,by+.5,bz+.22,PRGB[k%4]);m.box(null,p[0]-.01,1.8,p[1]-.01,p[0]+.01,by,p[1]+.01,C.white);}}
    for(const t of[[48.5,38.5,0],[79.5,38.5,1]]){const x=t[0],z=t[1],c=PRGB[t[2]*2];for(let k=0;k<4;k++){const w=1.6-k*.4,y=k*.5;m.box(null,x-w,y+1.4,z-w,x+w,y+1.9,z+w,k%2?C.white:c);}
      for(const d of[[-1.5,-1.5],[1.5,-1.5],[-1.5,1.5],[1.5,1.5]])m.box(null,x+d[0]-.07,0,z+d[1]-.07,x+d[0]+.07,1.4,z+d[1]+.07,C.wood2);
      m.box(null,x-1.2,0,z-.5,x+1.2,.8,z+.5,C.wood);m.box(null,x-1,.8,z-.3,x-.6,1.1,z+.1,PRGB[(t[2]+1)%4]);m.box(null,x+.2,.8,z-.2,x+.7,1,z+.2,PRGB[(t[2]+3)%4]);}
    /* Tor zurück ins Lager */
    drawArch(m,HOME.x,HOME.z,false);
    /* Palmen und Lampions am Rand */
    for(const p of[[46.5,11],[46.5,22],[46.5,33],[81.5,12],[81.5,25],[81.5,36],[47,41.5],[81,41.5],[60,9.3],[76,9.4]])palm(m,p[0],p[1],3.4+((p[0]+p[1])%3)*.4);
    for(const p of[[50,38],[78,38],[50,43],[78,43]]){m.box(null,p[0]-.06,0,p[1]-.06,p[0]+.06,2.4,p[1]+.06,C.dark);m.box(null,p[0]-.22,2.3,p[1]-.22,p[0]+.22,2.8,p[1]+.22,PRGB[(p[0]+p[1])%4]);}
  }
  HOOK.stat.push((m,w,world)=>{
    if(world===idx){try{drawIsle(m);}catch(e){err(e);}return;}
    if(gate&&(world<6||(G.WORLDS[world]&&G.WORLDS[world].main)))try{drawArch(m,gate.x,gate.z,true);}catch(e){err(e);}
  });

  /* ================= Zeichenhilfen für die Spiele ================= */
  const ZG=[.46,.72,.38];
  /* Party-Hut (Kegel aus Kästchen) auf einen Kopf: b ist die Basis-Matrix der Figur, s die Größe */
  function hat(m,b,s,col,al){for(let k=0;k<4;k++){const w=(.2-k*.045)*s,y=2.02*s+k*.11*s;m.box(b,-w,y,-w,w,y+.11*s,w,k%2?C.white:col,al);}m.box(b,-.04*s,2.46*s,-.04*s,.04*s,2.54*s,.04*s,C.gold,al);}
  /* Zombie zeichnen. o: {s, col:{leg,arm,body,head}, walk, la, ra, hat:[r,g,b], al, face} */
  function drawZ(m,x,y,z,yaw,o){o=o||{};const s=o.s||1,col=o.col||G.ZCOLS.N||{leg:[.25,.25,.4],arm:ZG,body:[.35,.5,.6],head:ZG},w=o.walk||0;
    G.biped(m,x,y,z,yaw,s,col,Math.sin(w)*.6,o.la!=null?o.la:-1.4+Math.sin(w)*.15,o.ra!=null?o.ra:-1.4-Math.sin(w)*.15,o.face===false?null:(G.ZFACES&&G.ZFACES.N)||null,o.al);
    if(o.hat){const b=M.mul(M.tr(x,y,z),M.ry(yaw));hat(m,b,s,o.hat,o.al);}}
  /* Bot-Teilnehmer i: Zombie mit Hemd und Hut in seiner Farbe */
  function botCol(i){return{leg:[.22,.22,.3],arm:ZG,body:PRGB[i%4],head:ZG};}
  function drawBot(m,i,x,y,z,yaw,o){o=Object.assign({col:botCol(i),hat:PRGB[i%4]},o||{});drawZ(m,x,y,z,yaw,o);}
  /* Ring am Boden in Teilnehmer-Farbe */
  function ring(m,x,z,r,col,y){y=y||.04;const c=col||C.white,t=.12;m.box(null,x-r,y,z-r,x+r,y+.02,z-r+t,c);m.box(null,x-r,y,z+r-t,x+r,y+.02,z+r,c);m.box(null,x-r,y,z-r,x-r+t,y+.02,z+r,c);m.box(null,x+r-t,y,z-r,x+r,y+.02,z+r,c);}
  /* Bewegung zu einem Ziel: gibt den Restabstand zurück */
  function moveTo(o,tx,tz,sp,dt){const dx=tx-o.x,dz=tz-o.z,d=hyp(dx,dz);if(d<.05)return d;const k=Math.min(1,sp*dt/d);o.x+=dx*k;o.z+=dz*k;o.yaw=Math.atan2(dx,dz);o.w=(o.w||0)+sp*dt*2.2;return d-sp*dt;}
  /* Strecke a-b schneidet eine Kiste {x0,z0,x1,z1}? */
  function segBox(ax,az,bx,bz,b){let t0=0,t1=1;const dx=bx-ax,dz=bz-az;
    for(const [p,q] of[[-dx,ax-b.x0],[dx,b.x1-ax],[-dz,az-b.z0],[dz,b.z1-az]]){if(p===0){if(q<0)return false;}else{const r=q/p;if(p<0){if(r>t1)return false;if(r>t0)t0=r;}else{if(r<t0)return false;if(r<t1)t1=r;}}}
    return true;}
  /* Kreis aus einer Kiste schieben */
  function pushOut(o,b,r){const cx=clamp(o.x,b.x0,b.x1),cz=clamp(o.z,b.z0,b.z1),dx=o.x-cx,dz=o.z-cz,d=hyp(dx,dz);
    if(d>=r)return false;if(d<1e-4){const l=o.x-b.x0,rr=b.x1-o.x,u=o.z-b.z0,dd=b.z1-o.z,mn=Math.min(l,rr,u,dd);if(mn===l)o.x=b.x0-r;else if(mn===rr)o.x=b.x1+r;else if(mn===u)o.z=b.z0-r;else o.z=b.z1+r;return true;}
    o.x=cx+dx/d*r;o.z=cz+dz/d*r;return true;}
  function fanfare(){const n=[523,659,784,1047,784,1047];n.forEach((f,i)=>setTimeout(()=>G.beep(f,i===5?.4:.14,'triangle',.06),i*140));}

  /* Namen über den Bots (und gesuchten Dingen): ctx.def.where(ctx,i) oder ctx.s.p[i] */
  let tagBox=null;const tags=[];
  function clearTags(){for(const e of tags)e.hidden=true;}
  function drawTags(){
    const ctx=PS&&PS.ctx;if(!ctx||PS.ph==='res'){clearTags();return;}
    if(!tagBox){tagBox=document.createElement('div');tagBox.id='ptTags';document.body.appendChild(tagBox);}
    let n=0;const seen=[];
    ctx.pl.forEach((p,i)=>{if(!p.bot&&!(auto&&i===ctx.me))return;let q=ctx.def.where?callM(ctx.def,'where',ctx,i):(ctx.s.p&&ctx.s.p[i]);
      if(!q&&ctx.def.ui&&!ctx.def.noStage){const sp=(ctx.def.spots||SPOTS)[i];if(sp)q={x:sp.x,z:sp.z,y:sp.y||0};}
      if(!q||q.hide)return;const s=G.toScreen(q.x,(q.y||0)+2.75,q.z);if(!s)return;
      const tw=String(p.name).length*6.8;if(seen.some(o=>Math.abs(o[0]-s.x)<(o[2]+tw)/2&&Math.abs(o[1]-s.y)<16))return;seen.push([s.x,s.y,tw]);   /* Feinschliff: Namen, die sich überdecken, weglassen */
      let e=tags[n];if(!e){e=document.createElement('div');e.className='ptTag';tagBox.appendChild(e);tags.push(e);}
      n++;e.hidden=false;e.style.transform='translate('+Math.round(s.x)+'px,'+Math.round(s.y)+'px) translate(-50%,-100%)';
      const t='<b style="color:'+colOf(ctx,i)+'">'+G.esc(p.name)+'</b>';if(e._t!==t){e._t=t;e.innerHTML=t;}});
    for(let k=n;k<tags.length;k++)tags[k].hidden=true;
  }
  HOOK.render.push((dyn,dynT)=>{
    if(!onIsle())return;
    if(PS&&PS.ph==='pod'&&PS.pod){for(let i=0;i<3;i++){const s=POD[i];dyn.box(null,s.x-1.2,0,s.z-.9,s.x+1.2,s.y,s.z+.9,i===0?C.gold:i===1?[.78,.8,.85]:[.8,.52,.3]);
        for(let k=0;k<=i;k++)dyn.box(null,s.x-.12-(i*.18)+k*.36,s.y*.3,s.z+.9,s.x+.12-(i*.18)+k*.36,s.y*.7,s.z+.93,C.white);}PS.pod.pl.forEach((q,i)=>{if(!q[2])return;const s=podSpot(PS.pod.rk[i],i);drawBot(dyn,i,s.x,s.y,s.z,Math.PI,{la:-2.8+Math.sin(G.time*6+i)*.3,ra:-2.8-Math.sin(G.time*6+i)*.3});});return;}
    const ctx=PS&&PS.ctx;
    if(ctx){try{if(ctx.def.render)ctx.def.render(ctx,dyn,dynT);}catch(e){err(e);}
      if(ctx.def.ui&&!ctx.def.noStage)ctx.pl.forEach((p,i)=>{if(!p.bot&&!(auto&&i===ctx.me))return;if(ctx.def.drawBots)return;const sp=(ctx.def.spots||SPOTS)[i];if(sp)drawBot(dyn,i,sp.x,sp.y||0,sp.z,Math.PI,{la:-.2,ra:-.2});});
      for(let i=0;i<ctx.pl.length;i++){if(ctx.def.ui||ctx.def.noRing)break;const q=ctx.pos(i);if(q)ring(dyn,q.x,q.z,.55,PRGB[i%4],(q.y||0)+.05);}}
    drawTags();
  });

  /* ================= Anzeige ================= */
  G.css(`
#ptWin,#ptOv{position:fixed;inset:0;z-index:40;font:600 15px var(--f-body,system-ui);color:#fff}
#ptWin{background:rgba(10,8,20,.6);display:flex;align-items:center;justify-content:center;padding:10px}
#ptWin[hidden],#ptOv [hidden],#ptOv[hidden]{display:none!important}
#ptWin .pw{width:min(860px,96vw);max-height:94vh;overflow:auto;background:#241b35;border:3px solid #0b0f0c;border-radius:16px;padding:12px 14px;box-shadow:0 16px 50px rgba(0,0,0,.6)}
#ptWin h2{margin:0;font:400 22px var(--f-display,system-ui);color:#ffd24a;letter-spacing:.03em}
#ptWin .hd{display:flex;align-items:center;gap:10px;margin-bottom:8px}#ptWin .sp{flex:1}
#ptWin .who{font-size:13px;opacity:.85;margin:2px 0 8px}
#ptWin .row{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}
#ptWin button,#ptOv button{min-height:46px;border-radius:12px;border:0;border-bottom:4px solid rgba(0,0,0,.45);background:#3a2d55;color:#fff;font:700 15px var(--f-body,system-ui);padding:6px 14px;cursor:pointer}
#ptWin button.big{background:#e06bd8;color:#1b0f22}#ptWin button.ev{background:#f4c430;color:#2a1d00}#ptWin button.x{background:#55606e}
#ptWin .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:8px}
#ptWin .gm{display:flex;flex-direction:column;align-items:flex-start;text-align:left;gap:2px;min-height:86px;padding:8px 10px;border-left:8px solid var(--c)}
#ptWin .gm b{font-size:15px}#ptWin .gm small{font:500 12.5px var(--f-body,system-ui);opacity:.85;line-height:1.25}#ptWin .gm i{font:600 11.5px var(--f-body,system-ui);color:#ffd24a;font-style:normal}
#ptWin .gm:disabled{opacity:.4}
#ptWin .sk button{min-height:36px;padding:2px 10px;font-size:13px}#ptWin .sk button.on{background:#58b368;color:#0d240f}
#ptWin .or{display:flex;align-items:flex-start;gap:10px;padding:6px 0;border-top:1px solid rgba(255,255,255,.12)}#ptWin .or>b{flex:0 0 112px;padding-top:9px;font-size:14.5px}
#ptWin .or>div{display:flex;flex-wrap:wrap;gap:6px}#ptWin .or button{min-height:40px;padding:3px 11px;font-size:14px;line-height:1.15;border-bottom-width:3px}#ptWin .or button.on{background:#58b368;color:#0d240f}
#ptWin .or button small{display:block;font:600 10px var(--f-body,system-ui);opacity:.75}#ptWin .of{position:sticky;bottom:-12px;display:flex;gap:10px;justify-content:flex-end;background:#241b35;padding:10px 0 12px;margin-bottom:-12px;border-top:2px solid #0b0f0c}
#ptWin .of .ok{background:#58b368;color:#0d240f;font-size:20px;min-width:130px}
body.touch #ptWin .or>b{flex-basis:88px;font-size:13px}
#ptOv{pointer-events:none}
#ptOv .card{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(560px,94vw);background:rgba(36,27,53,.96);border:3px solid #0b0f0c;border-radius:16px;padding:14px 16px;pointer-events:auto;text-align:center}
#ptOv .card h2{margin:0 0 4px;font:400 26px var(--f-display,system-ui);color:#ffd24a}
#ptOv .card p{margin:6px 0;font-weight:500;line-height:1.35}
#ptOv .card .ctl{background:rgba(255,255,255,.08);border-radius:10px;padding:6px 8px;font-size:14px}
#ptOv .pls{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:8px 0}
#ptOv .chip{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;background:rgba(0,0,0,.35);font-size:13px;white-space:nowrap}
#ptOv .chip i{width:11px;height:11px;border-radius:50%;background:var(--c);display:inline-block}
#ptOv .chip.me{outline:2px solid #fff}
#ptOv .cnt{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);font:400 120px var(--f-display,system-ui);color:#ffd24a;text-shadow:0 6px 0 #0b0f0c,0 0 30px rgba(0,0,0,.6)}
#ptOv .bar{position:absolute;left:50%;top:8px;transform:translateX(-50%);display:flex;gap:6px;align-items:center;background:rgba(20,14,32,.88);border:2px solid #0b0f0c;border-radius:12px;padding:4px 8px;pointer-events:auto;max-width:96vw;flex-wrap:wrap;justify-content:center}
#ptOv .bar{width:max-content}
body.touch #ptOv .bar .chip{font-size:11.5px;padding:2px 7px}body.touch #ptOv .bar .nm{font-size:13px}body.touch #ptOv .bar .tm{font-size:16px}
#ptOv .bar .nm{font:400 15px var(--f-display,system-ui);color:#ffd24a}#ptOv .bar .tm{font:700 18px var(--f-body,system-ui);min-width:44px;text-align:center}
#ptOv .bar button{min-height:30px;padding:0 8px;font-size:12px;border-bottom-width:2px;background:#7a2f2a}
#ptOv .gm{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);width:min(760px,97vw);pointer-events:auto}
#ptOv .hint{position:absolute;right:18px;bottom:118px;background:rgba(20,14,32,.85);border-radius:10px;padding:4px 10px;font-size:14px}
#ptOv table{margin:6px auto;border-collapse:collapse;font-size:15px}#ptOv td{padding:3px 8px;text-align:left}#ptOv td.n{text-align:right;font-weight:800}
#ptOv tr.first td{color:#ffd24a}
#ptOv .rew{color:#9fe870;margin-top:6px}
#ptOv .btns{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:8px}
#ptOv .pod{position:absolute;left:50%;top:10px;transform:translateX(-50%);text-align:center;background:rgba(36,27,53,.92);border:3px solid #0b0f0c;border-radius:16px;padding:8px 18px}
#ptOv .pod h2{margin:0;font:400 30px var(--f-display,system-ui);color:#ffd24a}
#ptOv .cont{position:absolute;left:50%;top:16%;transform:translateX(-50%);pointer-events:auto;background:#58b368!important;color:#0d240f!important;font-size:20px!important;min-height:64px!important;padding:8px 28px!important;z-index:2}
body.pt-on #toast{bottom:auto;top:calc(var(--ptBarB,84px) + 8px);z-index:41}
body.pt-on.pt-res #toast{top:2px}
#ptTags{position:fixed;inset:0;pointer-events:none;z-index:5}.ptTag{position:absolute;left:0;top:0;font:700 13px system-ui;text-shadow:0 1px 3px #000,0 0 2px #000;white-space:nowrap}
body.touch #ptOv .card{top:48%;padding:8px 12px}body.touch #ptOv .card h2{font-size:21px}body.touch #ptOv .card p{margin:3px 0;font-size:13.5px}
body.touch #ptOv .cnt{font-size:84px}body.touch #ptOv .bar{top:4px;padding:2px 6px}body.touch #ptOv .hint{bottom:120px;right:10px;font-size:12px}
#ptOv .card .goal{font:700 17px var(--f-body,system-ui);color:#fff;margin:4px 0 6px}
#ptOv .card .ds{font-size:13px;opacity:.85}#ptOv .card .evn{font-size:13px;opacity:.8;margin:0}
#ptOv .card .mr{min-height:30px;padding:2px 10px;font-size:12.5px;background:#4a3d66;border-bottom-width:2px}
#ptOv .chip.me{background:#ffd24a;color:#1b1300;outline:2px solid #fff}#ptOv .chip.me i{box-shadow:0 0 0 1.5px #1b1300}
#ptOv .md{display:inline-flex;align-items:center;justify-content:center;width:54px;height:54px;border-radius:50%;font:400 26px var(--f-display,system-ui);color:#2a1d00;border:4px solid #0b0f0c}
#ptOv .md.p0{background:#ffd24a}#ptOv .md.p1{background:#d6dbe3}#ptOv .md.p2{background:#d58a4c}#ptOv .md.p3{background:#7d7790;color:#fff}
#ptOv tr.me td{background:rgba(255,255,255,.12)}
#ptOv .cnt.go{color:#8fe870}
body.touch #ptOv .bar{max-width:calc(100vw - 118px);gap:4px}
body.touch #ptOv .bar.tight .nm{display:none}body.touch #ptOv .bar.tight .chip{padding:2px 5px}
@media (max-width:720px){body.touch #ptOv .bar .nm{display:none}body.touch #ptOv .bar .chip{padding:2px 5px}}body.touch #ptOv .card .goal{font-size:14.5px;margin:2px 0 4px}body.touch #ptOv .card .ctl{font-size:12.5px;padding:4px 6px}
body.touch #ptOv .md{width:40px;height:40px;font-size:19px;border-width:3px}body.touch #ptOv table{font-size:13px}body.touch #ptOv td{padding:1px 6px}body.touch #ptOv .card .pls{margin:4px 0}
body.touch #ptOv .card button{min-height:42px}body.touch #ptOv .card .mr{min-height:28px}
body.touch #ptWin .gm{min-height:70px}body.touch #ptWin .grid{grid-template-columns:repeat(auto-fill,minmax(160px,1fr))}
`);
  const ov=document.createElement('div');ov.id='ptOv';ov.hidden=true;
  ov.innerHTML='<button type="button" class="cont" data-pt="cont" hidden></button><div class="bar" hidden></div><div class="cnt" hidden></div><div class="card" hidden></div><div class="gm"></div><div class="hint" hidden></div><div class="pod" hidden></div>';
  document.body.appendChild(ov);
  const contEl=ov.querySelector('.cont'),barEl=ov.querySelector('.bar'),cntEl=ov.querySelector('.cnt'),cardEl=ov.querySelector('.card'),gameEl=ov.querySelector('.gm'),hintEl=ov.querySelector('.hint'),podEl=ov.querySelector('.pod');
  function hideOverlay(){document.body.classList.remove('pt-on','pt-res');if(contEl.hidden)ov.hidden=true;barEl.hidden=cntEl.hidden=cardEl.hidden=hintEl.hidden=podEl.hidden=true;gameEl.innerHTML='';sigBar='';sigCard='';}
  /* Feinschliff: in der Leiste heißt der eigene Spieler „Du“ (gelb), am Handy ohne „Zombie “ vor dem Bot-Namen */
  const shortN=n=>G.touch?String(n).replace(/^Zombie /,''):String(n);
  /* def.color(i,ctx) (31.12.): eigene Farbe je Teilnehmer als '#rrggbb', sonst die vier Party-Farben */
  const colOf=(ctx,i)=>(ctx.def.color&&callM(ctx.def,'color',i,ctx))||PCOL[i%4];
  const chip=(ctx,i,txt,full)=>'<span class="chip'+(i===ctx.me?' me':'')+'" style="--c:'+colOf(ctx,i)+'"><i></i>'+G.esc(full?ctx.pl[i].name:i===ctx.me?'Du':shortN(ctx.pl[i].name))+(txt!=null?' <b>'+G.esc(txt)+'</b>':'')+'</span>';
  let sigCard='',sigBar='',barT=0;
  function drawBarLazy(){barT-=1;if(barT<=0){barT=4;drawOverlay();}}
  function drawOverlay(){
    if(!PS){hideOverlay();return;}
    ov.hidden=false;document.body.classList.add('pt-on');const ctx=PS.ctx,ph=PS.ph;document.body.classList.toggle('pt-res',ph==='res'||ph==='pod');
    /* Countdown */
    cntEl.hidden=ph!=='count'&&!(ph==='play'&&losT>0);if(ph==='count'){const n=Math.max(1,Math.ceil(PS.pt));if(cntEl._n!==n){cntEl._n=n;cntEl.textContent=n;cntEl.classList.remove('go');}}
    else if(!cntEl.hidden&&cntEl._n!=='go'){cntEl._n='go';cntEl.textContent='Los!';cntEl.classList.add('go');}
    /* Kopfzeile */
    if(ctx&&(ph==='play'||ph==='count'||ph==='intro')){
      const t=Math.max(0,Math.ceil(ctx.T-ctx.t)),sc=ctx.s.sc||[];
      const sig=ctx.id+'|'+t+'|'+sc.join(',')+'|'+ph+'|'+(PS.ev?PS.ev.i:'');
      if(sig!==sigBar){sigBar=sig;barEl.hidden=false;
        barEl.innerHTML='<span class="nm">'+G.esc(ctx.def.name)+(PS.ev?' · '+(PS.ev.i+1)+'/'+PS.ev.n:'')+'</span><span class="tm">'+(ph==='play'?(ctx.def.opts?clock(t):t+' s'):'')+'</span>'+
          ctx.pl.map((p,i)=>chip(ctx,i,ph==='play'?fmtShort(ctx,sc[i],i):null)).join('')+(PS.host?'<button type="button" data-pt="quit">'+(G.touch?'Stopp':'Abbrechen')+'</button>':'');barPos();}
    }else barEl.hidden=true;
    /* Hinweis für 3D-Spiele */
    if(ctx&&!ctx.def.ui&&ph==='play'&&ctx.def.actName&&ctx.me>=0){const t=(G.touch?'Schlag: ':'Klick oder E: ')+ctx.def.actName;if(hintEl._t!==t){hintEl._t=t;hintEl.textContent=t;}hintEl.hidden=false;}else hintEl.hidden=true;
    /* Karte: Anleitung oder Ergebnis */
    let card='';
    if(ctx&&ph==='intro'){const d=ctx.def;
      const goal=goalOf(d);
      card='<h2>'+G.esc(d.name)+'</h2>'+(PS.ev?'<p class="evn">Party-Abend · Spiel '+(PS.ev.i+1)+' von '+PS.ev.n+'</p>':'')+'<p class="goal">'+G.esc(goal)+'</p>'+(d.optTxt?'<p class="evn">'+G.esc(callM(d,'optTxt',ctx)||'')+'</p>':'')+'<p class="ctl">'+G.esc(G.touch?(d.touch||d.pc||''):(d.pc||d.touch||''))+'</p>'+
        (d.desc&&d.desc!==goal?(G.touch&&!PS.more?'<button type="button" class="mr" data-pt="mehr">Wie geht das genau?</button>':'<p class="ds">'+G.esc(d.desc)+'</p>'):'')+
        (ctx.pl.length>9?'':'<div class="pls">'+ctx.pl.map((p,i)=>chip(ctx,i,i===ctx.me?'Du':p.bot?'Bot':null,true)).join('')+'</div>')+
        (PS.host?'<div class="btns"><button type="button" data-pt="go" style="background:#58b368;color:#0d240f">Los! ('+Math.ceil(PS.pt)+')</button></div>'+(!d.ui&&!G.touch?'<p style="font-size:12px;opacity:.7">Oder E drücken.</p>':''):'<p>Gleich geht es los ('+Math.ceil(PS.pt)+')</p>');}
    else if(ctx&&ph==='res'&&PS.res){const r=PS.res,ord=ctx.pl.map((p,i)=>i).sort((a,b)=>r.rk[a]-r.rk[b]);
      const mr=ctx.me>=0?r.rk[ctx.me]:-1;const own=callM(ctx.def,'resHtml',ctx,r);   /* def.resHtml: eigenes Ergebnis statt Tabelle */
      card=own||(mr>=0?'<div class="md p'+Math.min(3,mr)+'">'+(mr+1)+'.</div>':'')+'<h2>'+(mr>=0?(mr===0?'Gewonnen!':'Platz '+(mr+1)+' von '+ctx.pl.length):'Ergebnis')+'</h2><table>'+ord.map(i=>'<tr class="'+(r.rk[i]===0?'first':'')+(i===ctx.me?' me':'')+'"><td class="n">'+(r.rk[i]+1)+'.</td><td>'+chip(ctx,i,null,true)+'</td><td>'+G.esc(r.txt[i])+'</td>'+(r.ev?'<td class="n">+'+r.pts[i]+'</td>':'')+'</tr>').join('')+'</table>';
      if(r.ev){const ordT=ctx.pl.map((p,i)=>i).sort((a,b)=>r.ev.tot[b]-r.ev.tot[a]);card+='<p>Punktetafel nach '+(r.ev.i+1)+' von '+r.ev.n+' Spielen</p><div class="pls">'+ordT.map(i=>chip(ctx,i,r.ev.tot[i]+' P')).join('')+'</div>';}
      if(PS.rew)card+='<p class="rew">'+G.esc(PS.rew)+'</p>';
      if(ctx.resExtra)card+=ctx.resExtra;
      if(PS.host)card+=r.ev?'<div class="btns"><button type="button" data-pt="next" style="background:#58b368;color:#0d240f">'+(r.ev.i+1<r.ev.n?'Nächstes Spiel':'Zum Treppchen')+' ('+Math.max(0,Math.ceil(PS.pt))+')</button><button type="button" data-pt="quit">Abend beenden</button></div>'
        :'<div class="btns"><button type="button" data-pt="again" style="background:#58b368;color:#0d240f">Nochmal</button>'+(ctx.def.opts?'<button type="button" data-pt="opt">Einstellungen</button>':'')+'<button type="button" data-pt="more">Anderes Spiel</button><button type="button" data-pt="done">Fertig</button></div>';
      else card+='<p style="opacity:.75">Der Gastgeber entscheidet, wie es weitergeht.</p>';}
    if(card!==sigCard){sigCard=card;cardEl.innerHTML=card;cardEl.hidden=!card;}
    /* Treppchen */
    if(ph==='pod'&&PS.pod){const pd=PS.pod,ordT=pd.pl.map((p,i)=>i).sort((a,b)=>pd.tot[b]-pd.tot[a]),k=ordT[0];
      const h='<h2>Party-König: '+G.esc(pd.pl[k][1])+'</h2><div class="pls">'+ordT.map(i=>'<span class="chip'+(i===PS.me?' me':'')+'" style="--c:'+PCOL[i%4]+'"><i></i>'+(pd.rk[i]+1)+'. '+G.esc(pd.pl[i][1])+' <b>'+pd.tot[i]+' P</b></span>').join('')+'</div>'+(PS.rew?'<p class="rew" style="color:#9fe870;margin:4px 0">'+G.esc(PS.rew)+'</p>':'');
      if(podEl._h!==h){podEl._h=h;podEl.innerHTML=h;}podEl.hidden=false;}else podEl.hidden=true;
    gameEl.hidden=!(ctx&&(ph==='play'||ph==='count'||ph==='intro'));
  }
  /* Meldungen (toast) immer unter die Party-Leiste legen, auch wenn sie auf dem Handy zwei Zeilen hat */
  function barPos(){try{barEl.classList.remove('tight');if(G.touch&&barEl.getBoundingClientRect().height>44)barEl.classList.add('tight');const r=barEl.getBoundingClientRect();if(r.height>0)document.body.style.setProperty('--ptBarB',Math.round(r.bottom)+'px');}catch(e){}}
  function fmtShort(ctx,v,i){if(ctx.def.chip){const r=callM(ctx.def,'chip',v,i,ctx);if(r!=null)return String(r);}return String(Math.round((v||0)*10)/10);}
  ov.addEventListener('pointerdown',e=>{
    const b=e.target.closest('[data-pt],[data-pa]');if(!b)return;e.preventDefault();e.stopPropagation();
    if(b.dataset.pa!=null){const ctx=PS&&PS.ctx;if(!ctx)return;const a=b.dataset.pa.split(':');ctx.act(a[0],a.length>1?a.slice(1).join(':'):undefined);return;}
    const a=b.dataset.pt;
    if(a==='mehr'){if(PS){PS.more=true;sigCard='';drawOverlay();}return;}
    if(a==='cont'){contEl.hidden=true;modal(false);if(!PS)ov.hidden=true;return;}
    if(a==='go'&&PS&&PS.host&&PS.ph==='intro'){setPhase('count',CFG.count);if(PS.ctx&&!PS.ctx.def.ui&&myModal&&contEl.hidden===false){contEl.hidden=true;modal(false);}}
    else if(a==='quit'){if(b._sure){abort('Party-Spiel abgebrochen.');}else{b._sure=true;b.textContent='Wirklich?';setTimeout(()=>{b._sure=false;},2500);}}
    else if(a==='next'&&PS&&PS.host)afterResult('next');
    else if(a==='again'&&PS&&PS.host)afterResult('again');
    else if(a==='opt'&&PS&&PS.host)afterResult('opt');
    else if(a==='more'&&PS&&PS.host)afterResult('more');
    else if(a==='done'&&PS&&PS.host)afterResult('done');
  });
  ov.addEventListener('mousedown',e=>{if(e.target.closest('button'))e.stopPropagation();});
  /* Tasten: Spiele mit eigenem Fenster bekommen def.keys {Code: 'aktion:wert'}, 3D-Spiele E als Aktion */
  document.addEventListener('keydown',e=>{
    if(!contEl.hidden&&(e.code==='Enter'||e.code==='KeyE')){contEl.hidden=true;modal(false);if(!PS)ov.hidden=true;e.preventDefault();return;}
    if(!PS||e.repeat)return;const ctx=PS.ctx;
    if(ctx&&PS.ph==='intro'&&PS.host&&(e.code==='Enter'||(e.code==='KeyE'&&!ctx.def.ui))){setPhase('count',CFG.count);e.preventDefault();return;}
    if(!ctx||PS.ph!=='play')return;
    if(ctx.def.ui&&G.state==='modal'){const k=ctx.def.keys&&ctx.def.keys[e.code];if(k){e.preventDefault();e.stopPropagation();const a=k.split(':');ctx.act(a[0],a[1]);}}
    else if(!ctx.def.ui&&e.code==='KeyE'&&G.state==='play'&&ctx.me>=0){ctx.act('a');}
  },true);
  HOOK.attack.push(()=>{const ctx=PS&&PS.ctx;if(!ctx||ctx.def.ui||ctx.me<0)return;if(PS.ph==='intro'&&PS.host){setPhase('count',CFG.count);return;}if(PS.ph==='play')ctx.act('a');});

  /* ================= Auswahl-Fenster ================= */
  const win=document.createElement('div');win.id='ptWin';win.hidden=true;document.body.appendChild(win);
  let winOpen=false,winSig='';
  function rec(def){const d=data(),v=d.hi[def.id];if(v==null)return'Noch nicht gespielt';return'Rekord: '+fmtScore(def,v,0,null)+' · Siege: '+(d.wins[def.id]||0);}
  function drawWin(){
    const d=data(),hn=1+(role()==='host'?realPeers().length:0),pl=roster(CFG.n);
    const who=pl.map((p,i)=>'<span style="color:'+PCOL[i]+'">'+G.esc(p.name)+(p.bot?' (Bot)':'')+'</span>').join(', ');
    let h='<div class="pw"><div class="hd"><h2>Party-Spiele</h2><span class="sp"></span><button type="button" class="x" data-w="x">Zu</button></div>'+
      '<div class="who">Mit dabei: '+who+'</div>'+
      '<div class="row"><button type="button" class="big" data-w="rnd">Zufallsspiel</button><button type="button" class="ev" data-w="ev3">Party-Abend: 3 Spiele</button><button type="button" class="ev" data-w="ev5">Party-Abend: 5 Spiele</button>'+'</div>'+
      '<div class="row sk"><span style="align-self:center;font-size:13px">Zombie-Bots:</span>'+['leicht','mittel','schwer'].map((t,i)=>'<button type="button" data-w="sk'+i+'" class="'+((SH.diff?SH.diff.level():d.skill)===i?'on':'')+'">'+t+'</button>').join('')+
      '<span style="align-self:center;font-size:12.5px;opacity:.75">Belohnte Spiele heute noch: '+left()+' von '+CFG.perDay+'</span></div><div class="grid">';
    for(const g of GAMES)h+='<button type="button" class="gm" style="--c:'+g.col+'" data-w="g:'+g.id+'"'+(hn>g.max||locked(g)?' disabled':'')+'><b>'+g.nr+'. '+G.esc(g.name)+'</b><small>'+G.esc(g.short||g.desc||'')+'</small><i>'+G.esc(locked(g)||rec(g))+'</i></button>';
    h+='</div></div>';win.innerHTML=h;
  }
  /* Einstellungs-Fenster: eine Zeile je Einstellung, unten „OK!“ */
  let optDef=null;
  function drawOpt(def){
    optDef=def;const o=optOf(def),old=win.querySelector('.pw'),top=old&&old.classList.contains('op')?old.scrollTop:0;
    let h='<div class="pw op"><div class="hd"><h2>'+G.esc(def.name)+': Einstellungen</h2><span class="sp"></span><button type="button" class="x" data-w="back">Zurück</button></div>';
    def.opts.forEach((q,i)=>{if(q.show&&!q.show(o))return;
      h+='<div class="or"><b>'+G.esc(q.n)+'</b><div>'+q.v.map((e,j)=>'<button type="button" data-w="o:'+i+':'+j+'" class="'+(e[0]===o[q.k]?'on':'')+'" aria-pressed="'+(e[0]===o[q.k])+'">'+(q.html?q.html(e[1]):G.esc(e[1]))+(e[0]===q.d?'<small>Standard</small>':'')+'</button>').join('')+'</div></div>';});
    h+='<div class="of"><button type="button" class="x" data-w="ostd">Alles auf Standard</button><button type="button" class="ok" data-w="ook">OK!</button></div></div>';
    win.innerHTML=h;win.querySelector('.pw').scrollTop=top;}
  function openWin(){
    if(!onIsle()){G.toast('Party-Spiele gibt es auf der Party-Insel. Das Party-Tor steht im Lager.');return false;}
    if(isGuest()){G.toast('Der Gastgeber wählt das Spiel. Du spielst dann von selbst mit.');return false;}
    if(PS){G.toast('Es läuft schon ein Spiel.');return false;}
    if(G.state==='inv'||G.state==='shop')G.setState('play');
    if(G.state!=='play'&&G.state!=='modal')return false;
    drawWin();win.hidden=false;winOpen=true;if(G.state==='play'){G.setState('modal');myModal=true;}return true;
  }
  function hideWin(){win.hidden=true;winOpen=false;}
  function closeWin(){if(!winOpen)return;hideWin();if(!PS)modal(false);}
  win.addEventListener('click',e=>{
    const b=e.target.closest('[data-w]');if(!b){if(e.target===win)closeWin();return;}
    const a=b.dataset.w;
    if(a==='x')return closeWin();
    if(a==='back'){drawWin();return;}
    if(a==='ostd'){const d=data();if(d.opt)delete d.opt[optDef.id];G.save();drawOpt(optDef);return;}
    if(a.startsWith('o:')){const p=a.split(':'),q=optDef.opts[+p[1]];setOpt(optDef,q.k,q.v[+p[2]][0]);drawOpt(optDef);return;}
    if(a.startsWith('g:')&&(game(a.slice(2))||{}).opts){drawOpt(game(a.slice(2)));return;}
    if(a.startsWith('sk')){data().skill=+a.slice(2);if(SH.diff)SH.diff.set(+a.slice(2));drawWin();return;}
    hideWin();
    let ok=false;
    if(a==='rnd')ok=startRandom();else if(a==='ev3')ok=startEvening(3);else if(a==='ev5')ok=startEvening(5);else if(a.startsWith('g:'))ok=start(a.slice(2));else if(a==='ook')ok=start(optDef.id);
    if(!ok){if(!PS)modal(false);}
  });
  document.addEventListener('keydown',e=>{if(winOpen&&e.code==='Escape'){e.preventDefault();closeWin();}});

  /* ================= Menü, Rekorde, Sticker, Erfolge ================= */
  const MI=SH.uiMenuItems||(SH.uiMenuItems=[]);
  MI.push({id:'party',get label(){return onIsle()?'Party-Spiel wählen':'Party-Insel';},show(){return !PS&&(onIsle()||mainW(G.S.world));},run(){setTimeout(()=>{if(onIsle())openWin();else goIsle();},0);}});
  MI.push({id:'partyHome',label:'Party-Insel verlassen',show(){return onIsle()&&!PS;},run(){setTimeout(()=>goHome(false),0);}});
  MI.push({id:'partyQuit',label:'Party-Spiel abbrechen',show(){return !!PS&&PS.host;},run(){setTimeout(()=>abort('Party-Spiel abgebrochen.'),0);}});
  const recHtml=()=>{const d=data();let h=G.grp('Party-Insel');
    h+=G.row(d.evWins>0,G.swt('#e06bd8'),'Party-Abende: '+d.ev+' · gewonnen: '+d.evWins,'Gespielt: '+d.games+' Spiele, '+d.won+' Siege. Belohnte Spiele heute noch: '+left()+' von '+CFG.perDay+'.','');
    for(const g of GAMES)if(d.hi[g.id]!=null)h+=G.row((d.wins[g.id]||0)>0,G.swt(g.col),g.nr+'. '+g.name,rec(g)+' · gespielt: '+(d.plays[g.id]||0),'');
    return h;};
  if(G.tabExt&&!G.tabExt('rekorde',recHtml))G.tabExt('modes',recHtml);
  try{const A=SH.album;if(A&&A.def){A.def('pty_insel','Party-Insel','#e06bd8',false,'Party');A.def('pty_gast','Party-Gast','#3f8fe0',false,'Party');
    A.def('pty_koenig','Party-König','#f4c430',false,'Party');A.def('pty_loewe','Party-Löwe','#e0453c',false,'Party');A.def('pty_gold','Goldene Party-Krone','#ffd24a',true,'Party');}}catch(e){}
  if(G.achDef){
    G.achDef('ptErst','Party-Gast','Spiele ein Party-Spiel',()=>data().games>=1,1);
    G.achDef('ptKoenig','Party-König','Gewinne einen Party-Abend',()=>data().evWins>=1,3);
    G.achDef('ptAlle','Party-Kenner','Spiele alle Party-Spiele',()=>{const d=data();return GAMES.length>0&&GAMES.filter(g=>d.plays[g.id]).length>=Math.max(14,GAMES.length);},3);
    G.achDef('ptSieg','Party-Löwe','Gewinne 10 Party-Spiele',()=>data().won>=10,2);
  }

  G.shared.party={CFG,GAMES,add,game,data,idx,FIELD,FC,SPOTS,ISLE,PCOL,PRGB,CAM_STAGE,
    start,startRandom,startEvening,abort,openWin,closeWin,optOf,setOpt,openOpt(id){const d=game(id);if(d&&d.opts&&openWin()){drawOpt(d);return true;}return false;},goIsle,goHome,step:tick,ranks,roster,
    drawZ,drawBot,botCol,hat,ring,moveTo,segBox,pushOut,
    finishNow(){if(PS&&PS.host&&PS.ctx&&PS.ph!=='res'){if(PS.ph!=='play')setPhase('play',0);finishGame();return PS.res;}return PS&&PS.ph==='res'?PS.res:null;},
    skip(){if(PS&&PS.host&&(PS.ph==='intro'||PS.ph==='count'))setPhase('play',0);},
    next(c){afterResult(c||'next');},
    get auto(){return auto;},set auto(v){auto=!!v;},
    get session(){return PS;},get ctx(){return PS&&PS.ctx;},get phase(){return PS?PS.ph:null;},get gate(){return gate;},get winOpen(){return winOpen;},onIsle,netOn,isGuest};
});
