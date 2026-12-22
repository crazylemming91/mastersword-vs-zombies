/* Hardcore-Welt: noch mehr Hardcore (Vater, 21.12.: „alle“). Gilt nur in der Hardcore-Welt (mods/hcwelt.js), nutzt Holz und Geräusche aus mods/hcextra.js.
   1. Blutmond-Nacht: jede 5. Nacht ist rot. Doppelt so viele Zombies (und sie wissen, wo du bist), jeder besiegte Zombie lässt Münzen fallen,
      am Morgen danach fällt eine rote Bonus-Kiste am Fallschirm vor das Haus.
   2. Zombie-Spuren: Zombies hinterlassen Fußspuren im Gras, die langsam verblassen. So siehst du, woher sie kommen.
   3. Haus verbarrikadieren: Bretter (1 Holz je Brett) vor die Tür (3) und die zwei Fenster (je 2). Zombies kratzen daran und brechen sie langsam auf.
      Solange Bretter davor sind, kommt kein Zombie hinein. Ohne Bretter klettern sie durchs Fenster.
   4. Schlafen im Bett: nur nachts und nur, wenn Tür und Fenster ganz zugenagelt sind. Dann läuft die Nacht im Zeitraffer.
      Bricht ein Brett, wachst du auf.
   5. Funkgerät im Haus: einmal pro Spieltag kommt eine Nachricht. Am nächsten Morgen fällt eine Kiste am Fallschirm an die genannte Stelle
      (Lichtstrahl, Wegweiser oben, Kreuz auf der Karte).
   Lauf-Daten hängen am Hardcore-Lauf (G.shared.hcwelt.run().hm1): stirbst du, ist alles weg. Alle Zahlen sind Vorschläge (CFG).
   Für Tests: G.shared.hcmehr1 */
MVZ.mod('hcmehr1',function(G){
  'use strict';
  const {HOOK,P,M}=G,SH=G.shared,HC=SH.hcwelt;
  const err=e=>console.error('Mod-Fehler',e);
  if(!HC){console.error('Mod-Fehler','hcmehr1.js braucht hcwelt.js');return;}
  const hyp=Math.hypot,clamp=(v,a,b)=>v<a?a:v>b?b:v,rnd=(a,b)=>a+Math.random()*(b-a),lerp=(a,b,t)=>a+(b-a)*t;

  /* ================= Werte (alles Vorschlag) ================= */
  const CFG={
    /* 1. Blutmond */
    BLOOD:{every:5,                // jede 5. Nacht (Nacht von Tag 5, 10, 15 ...)
      mul:2,                       // doppelt so viele Zombies (Obergrenze und Tempo beim Erscheinen)
      coins:3,                     // jeder besiegte Zombie lässt in dieser Nacht 3 Münzen fallen
      warn:45,                     // so viele Sekunden vor der Nacht kommt die Warnung
      sky:[.34,.03,.04],light:[.78,.3,.27]},
    BLOODBOX:{verband:2,pflaster:3,apfel:4,pfeile:10,holz:4,coins:40},   // rote Bonus-Kiste am Morgen danach
    /* 2. Spuren */
    PRINT:{step:.9,                // alle 0,9 Blöcke ein Abdruck
      life:24,lifeTouch:14,        // so lange (s) sind sie zu sehen (Handy kürzer)
      max:180,maxTouch:70,         // höchstens so viele gleichzeitig
      range:60,draw:44},           // Zombies so weit weg machen Spuren, so weit weg werden sie gezeichnet
    /* 3. Barrikade */
    BAR:{wood:1,                   // 1 Holz pro Brett
      hp:100,                      // Leben je Brett
      scratch:5,strong:2,          // ein Zombie kratzt 5 pro Sekunde weg (Starker Zombie doppelt): ein Brett hält etwa 20 s
      climb:1.6,                   // ohne Bretter: so lange klettert ein Zombie durchs Fenster
      refund:.5},                  // Abnehmen: Bretter mit mindestens halben Leben geben das Holz zurück
    /* 4. Schlafen */
    SLEEP:{x:20,                   // Zeitraffer: die Nacht läuft 20-mal so schnell (10 Minuten in 30 Sekunden)
      stam:3,water:.02,food:.01},  // pro Spiel-Sekunde im Schlaf: +3 Ausdauer (echte Sekunde), −0,02 % Wasser, −0,01 Essen
    /* 5. Funkgerät */
    RADIO:{from:40,to:220,         // die Nachricht kommt am Tag irgendwann zwischen 40 s und 220 s
      chance:1,                    // jeden Spieltag eine Nachricht
      land:20,                     // am nächsten Morgen 20 s nach Sonnenaufgang
      h:40,fall:3.2,               // Start in 40 Blöcken Höhe, 3,2 Blöcke pro Sekunde (gut 12 s Flug)
      gone:30,                     // offene Kiste verschwindet nach 30 s /* bigmap */
      near:[40,170]},              // bigmap: die Kiste landet 40 bis 170 Blöcke vom Haus weg
    RADIOBOX:{pflaster:2,verband:1,apfel:3,pfeile:10,holz:3},
    CRATES:3                       // höchstens 3 Kisten gleichzeitig
  };

  /* ================= Haus: Tür und Fenster ================= */
  const H=HC.HOUSE,DX=H.door[0],OX=HC.OX||0,OZ=HC.OZ||0;   /* bigmap: Haus ist um OX/OZ verschoben */
  const OP=[
    {id:'tuer',name:'Tür',max:3,cx:DX,cz:H.z1-.2,ox:DX,oz:H.z1+1.3,ix:DX,iz:H.z1-1.5,w:.32},
    {id:'fl',name:'linkes Fenster',max:2,cx:H.x0+.2,cz:OZ+10.2,ox:H.x0-1.2,oz:OZ+10.2,ix:H.x0+1.4,iz:OZ+10.2,w:.18}, /* bigmap */
    {id:'fr',name:'rechtes Fenster',max:2,cx:H.x1-.2,cz:OZ+10.2,ox:H.x1+1.2,oz:OZ+10.2,ix:H.x1-1.4,iz:OZ+10.2,w:.18}]; /* bigmap */
  const OPI={};for(const o of OP)OPI[o.id]=o;
  const BED={x:OX+8.3,z:OZ+8.6},RADIO={x:OX+15.25,z:OZ+8.5}   /* bigmap */,HCX=(H.x0+H.x1)/2,HCZ=(H.z0+H.z1)/2;
  const LAND=[['beim Haus',12,9],['beim Shop',7,23],['bei den Teichen',6,44],['am Fluss',100,12],['am Waldrand',96,48],['bei der Truhe in der Mitte',60,40],
    ['bei den Apfelbäumen oben',50,11],['unten auf der Wiese',40,72],['links unten auf der Wiese',16,70],['rechts in der Mitte',112,34]].map(l=>[l[0],l[1]+OX,l[2]+OZ]) /* bigmap */
    /* bigmap: neue Gegenden der großen Karte */
    .concat([['in der verlassenen Stadt',530,330],['beim Militärlager',830,276],['beim Bauernhof',220,470],['am großen See',640,800],['vor den Schneebergen',560,210], /* bigmap */
      ['bei der Tankstelle',540,520],['im dunklen Wald',230,790],['auf der Wiese im Westen',230,620],['auf der Wiese im Osten',720,560],['auf der Wiese im Norden',400,240]]); /* bigmap */

  /* ================= Daten am Lauf ================= */
  function X1(){const r=HC.run();let h=r.hm1;if(!h||typeof h!=='object')h=r.hm1={};
    if(!h.b||typeof h.b!=='object')h.b={};for(const o of OP)if(!Array.isArray(h.b[o.id]))h.b[o.id]=[];
    if(!Array.isArray(h.crates))h.crates=[];
    if(!h.radio||typeof h.radio!=='object')h.radio={day:0,at:0,done:false,msg:null,neu:false};
    for(const k of['bloodSeen','bloodBox','bloodAnn','bloodWarn'])if(typeof h[k]!=='number')h[k]=0;
    return h;}
  const inW=()=>{try{return HC.inWorld();}catch(e){return false;}};
  const HX=()=>SH.hcextra||null;
  const wood=()=>{const x=HX();return x?x.X().holz|0:0;};
  const addWood=n=>{const x=HX();if(x)x.X().holz=Math.max(0,(x.X().holz|0)+n);};
  const say=t=>{try{G.toast(t);}catch(e){}};
  const beep=(...a)=>{try{G.beep(...a);}catch(e){}};
  const remotes=()=>!!(G.NET&&G.NET.remotes&&G.NET.remotes.length);
  const guest=()=>{try{return HC.guestHere();}catch(e){return false;}};
  const CYC=()=>HC.CFG.DAY+HC.CFG.NIGHT;
  const isBlood=()=>{if(!inW())return false;const r=HC.run();return !HC.isDay&&r.day%CFG.BLOOD.every===0;};
  const boards=id=>X1().b[id].length;
  const full=()=>OP.every(o=>boards(o.id)>=o.max);
  const inHouse=(x,z)=>HC.inHouse(x,z);
  const mmss=s=>{s=Math.max(0,Math.ceil(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};

  /* ================= Zustand ================= */
  let sleeping=false,doorS=null,lastBlood=false,scrT=0,txtT=0,chipT=0,spawnT=3,wakeWhy='';
  const IT={crates:[]};

  /* ================= 2. Spuren (Ring-Puffer, nur im Bild) ================= */
  const PR=[];let prN=0;
  function prMax(){return G.touch?CFG.PRINT.maxTouch:CFG.PRINT.max;}
  function addPrint(x,z,yaw,side){const mx=prMax();let p;if(PR.length<mx){p={};PR.push(p);}else{p=PR[prN%mx];}prN=(prN+1)%Math.max(1,mx);
    p.x=x;p.z=z;p.yaw=yaw;p.s=side;p.t=G.time;p.y=Math.max(0,G.groundAt(x,z));}
  const roadAt=(x,z)=>HC.ROAD.some(r=>x>=r[0]&&x<r[2]&&z>=r[1]&&z<r[3]);
  function grassy(x,z){const t=G.tileAt(x,z);return(t==='G'||t==='F'||t==='N')&&!HC.inCave(x,z)&&!roadAt(x,z)&&!inHouse(x,z);} /* bigmap */
  function tracks(){
    const R=CFG.PRINT.range;
    for(const z of G.zombies){if(!HC.isHc(z)||z.dead||z.dying>0)continue;
      if(Math.abs(z.x-P.x)>R||Math.abs(z.z-P.z)>R){z._pfx=undefined;continue;}
      if(z._pfx===undefined){z._pfx=z.x;z._pfz=z.z;z._pfs=1;continue;}
      const dx=z.x-z._pfx,dz=z.z-z._pfz,d=hyp(dx,dz);
      if(d>4){z._pfx=z.x;z._pfz=z.z;continue;}            // versetzt (Fenster, Test): keine Spur
      if(d<CFG.PRINT.step)continue;
      z._pfx=z.x;z._pfz=z.z;z._pfs=-z._pfs;
      if(!grassy(z.x,z.z))continue;
      const yaw=Math.atan2(dx,dz),sz=(z.t&&z.t.size)||1;
      addPrint(z.x+Math.cos(yaw)*.13*z._pfs*sz,z.z-Math.sin(yaw)*.13*z._pfs*sz,yaw,sz);}
  }
  function prLife(){return G.touch?CFG.PRINT.lifeTouch:CFG.PRINT.life;}
  function prCount(){const L=prLife(),now=G.time;let n=0;for(const p of PR)if(now-p.t<L)n++;return n;}

  /* ================= 3. Barrikade ================= */
  function opMsg(o){const n=boards(o.id),w=wood();
    if(n<o.max&&w>=CFG.BAR.wood)return o.name+': Brett annageln ('+n+'/'+o.max+', '+CFG.BAR.wood+' Holz)';
    if(n>0)return o.name+': Bretter abnehmen ('+n+'/'+o.max+')';
    return o.name+': Brett annageln (du brauchst Holz)';}
  function nail(id){
    if(!inW())return 'Das geht nur in der Hardcore-Welt.';if(G.state!=='play')return '';
    const o=OPI[id];if(!o)return '?';const b=X1().b[id],w=wood();let m;
    if(b.length<o.max&&w>=CFG.BAR.wood){addWood(-CFG.BAR.wood);b.push(CFG.BAR.hp);
      G.puff(o.cx,1.2,o.cz,[.6,.42,.24],6);beep(420,.05,'square',.04);setTimeout(()=>beep(470,.05,'square',.04),110);setTimeout(()=>beep(520,.05,'square',.04),220);
      m=b.length>=o.max?o.name+' ist ganz zugenagelt.':'Brett angenagelt ('+b.length+'/'+o.max+').';
      if(full())m+=' Alles zu! Jetzt kannst du im Bett schlafen.';}
    else if(b.length){let back=0;for(const hp of b)if(hp>=CFG.BAR.hp*CFG.BAR.refund)back+=CFG.BAR.wood;b.length=0;addWood(back);
      G.puff(o.cx,1.2,o.cz,[.6,.42,.24],8);beep(300,.12,'triangle',.04,-80);
      m='Bretter abgenommen.'+(back?' Du bekommst '+back+' Holz zurück.':'')+(id==='tuer'?' Die Tür ist offen.':'');}
    else{m='Du brauchst Holz. Äste gibt es an den Büschen.';try{G.SND.no();}catch(e){}}
    syncDoor();say(m);txtT=0;chipT=0;return m;}
  function syncDoor(){if(doorS)doorS.dead=!(inW()&&boards('tuer')>0);}
  function breakBoard(o){
    beep(160,.25,'sawtooth',.06,-90);setTimeout(()=>beep(90,.3,'square',.05,-40),90);
    G.puff(o.cx,1.3,o.cz,[.55,.38,.2],16);
    try{G.floatText(o.cx,2.6,o.cz,'Krach!','dmg');}catch(e){}
    const n=boards(o.id);
    say('Krach! Ein Brett am '+(o.id==='tuer'?'Eingang':o.name.replace(/s Fenster$/,'en Fenster'))+' ist kaputt'+(n?' (noch '+n+')':'')+'. Schnell neu annageln!');
    try{const x=HX();if(x&&x.noise)x.noise(o.cx,o.cz,3);}catch(e){}
    if(sleeping)wake('brett');
    syncDoor();chipT=0;txtT=0;}
  /* Weg um das Haus herum (Ecken), damit Zombies nicht an der Wand hängen bleiben */
  const RX0=H.x0-.5,RX1=H.x1+.5,RZ0=H.z0-.5,RZ1=H.z1+.5;
  const CORN=[[H.x0-1.4,H.z0-1.4],[H.x1+1.4,H.z0-1.4],[H.x1+1.4,H.z1+1.4],[H.x0-1.4,H.z1+1.4]];
  function cuts(ax,az,bx,bz){const dx=bx-ax,dz=bz-az;let t0=0,t1=1;
    for(const [a,d,lo,hi] of[[ax,dx,RX0,RX1],[az,dz,RZ0,RZ1]]){if(Math.abs(d)<1e-9){if(a<=lo||a>=hi)return false;continue;}
      let u=(lo-a)/d,v=(hi-a)/d;if(u>v){const t=u;u=v;v=t;}if(u>t0)t0=u;if(v<t1)t1=v;if(t0>=t1)return false;}
    return true;}
  function waypoint(z,tx,tz){if(!cuts(z.x,z.z,tx,tz))return[tx,tz];let best=null,bc=1e9;
    for(const c of CORN){const d=hyp(c[0]-z.x,c[1]-z.z);if(d<.5||cuts(z.x,z.z,c[0],c[1]))continue;const k=d+hyp(tx-c[0],tz-c[1])+(cuts(c[0],c[1],tx,tz)?8:0);if(k<bc){bc=k;best=c;}}
    return best||[tx,tz];}
  function step(z,tx,tz,dt){let mx=tx-z.x,mz=tz-z.z;const md=hyp(mx,mz);if(md<.05)return;
    const v=Math.min(md,z.speed*G.MOD.zSpeed*dt);mx/=md;mz/=md;z.x+=mx*v;z.z+=mz*v;z.walk=(z.walk||0)+dt*z.speed*2.6;turn(z,mx,mz,dt);G.collide(z,.4,true);}
  function turn(z,mx,mz,dt){let d=Math.atan2(mx,mz)-z.yaw;while(d>Math.PI)d-=6.283;while(d<-Math.PI)d+=6.283;z.yaw+=clamp(d,-7*dt,7*dt);}
  function pickOp(){if(!boards('tuer'))return 'tuer';const free=OP.filter(o=>!boards(o.id));if(free.length)return free[Math.floor(Math.random()*free.length)].id;
    const v=Math.random();return v<.5?'tuer':v<.75?'fl':'fr';}
  let climbSaid=0;
  function zHouse(z,dt){
    const pin=inHouse(P.x,P.z),zin=inHouse(z.x,z.z);
    if(!pin||zin||z.hcFloor||z.hcBoss||z.hcGuard){z._hmO=null;z._hmC=0;return;}
    const dOpen=!boards('tuer')&&hyp(z.x-OPI.tuer.ox,z.z-OPI.tuer.oz)<2.4;
    if(!dOpen){z.wind=0;z.atkCd=Math.max(z.atkCd||0,.5);}                    // kein Treffer durch die Wand
    if(!z.aggro||remotes()||z._hxStun>0||hyp(z.x-HCX,z.z-HCZ)>45){z._hmO=null;return;}
    /* Den Schritt des Kerns zurücknehmen (Stoß bleibt), dann selbst laufen */
    if(z._hmx!==undefined&&hyp(z.x-z._hmx,z.z-z._hmz)<1.2){z.x=z._hmx+(z.kx||0)*dt;z.z=z._hmz+(z.kz||0)*dt;}
    if(!z._hmO||!OPI[z._hmO])z._hmO=pickOp();
    const o=OPI[z._hmO],b=X1().b[o.id];
    if(o.id==='tuer'&&!b.length&&Math.abs(z.x-o.ox)<.9&&z.z>H.z1-.6){step(z,o.ix,o.iz,dt);if(inHouse(z.x,z.z))z._hmO=null;return;}   // hinein
    const d=hyp(o.ox-z.x,o.oz-z.z);
    if(d>.6){const w=waypoint(z,o.ox,o.oz);step(z,w[0],w[1],dt);z._hmC=0;return;}
    turn(z,o.ix-z.x,o.iz-z.z,dt);
    if(b.length){const i=b.length-1;b[i]-=CFG.BAR.scratch*(z.hcKind==='stark'?CFG.BAR.strong:1)*dt;o.sc=G.time;z.walk=(z.walk||0)+dt*5;
      if(b[i]<=0){b.pop();breakBoard(o);}}
    else if(o.id!=='tuer'){z._hmC=(z._hmC||0)+dt;z.walk=(z.walk||0)+dt*4;
      if(z._hmC>=CFG.BAR.climb){z.x=o.ix;z.z=o.iz;z._hmO=null;z._hmC=0;G.puff(o.cx,1.6,o.cz,[.7,.85,1],10);beep(700,.15,'square',.04,-400);
        if(G.time>climbSaid){climbSaid=G.time+8;say('Ein Zombie klettert durchs '+o.name.replace(/^(linkes|rechtes)/,m=>m.slice(0,-1))+'! Nagel die Fenster zu!');}
        if(sleeping)wake('zombie');}}
  }
  HOOK.zombie.push((z,dt)=>{
    if(!inW()||!HC.isHc(z)||z.net||!HC.alive(z))return;
    try{zHouse(z,dt);}catch(e){err(e);}
    z._hmx=z.x;z._hmz=z.z;
  });
  HOOK.solids.push((add,world)=>{if(world!==HC.idx){doorS=null;return;}doorS=add(DX-1,H.z1-.4,DX+1,H.z1,3.4,{dead:true,hm1:true});});

  /* ================= 4. Schlafen ================= */
  function sleepWhy(){
    if(!inW())return 'Das geht nur in der Hardcore-Welt.';
    if(HC.isDay)return 'Du bist nicht müde. Schlafen geht nur in der Nacht.';
    if(!inHouse(P.x,P.z))return 'Schlafen geht nur im Bett im Haus.';
    const miss=OP.filter(o=>boards(o.id)<o.max);
    if(miss.length)return 'Zu gefährlich! Nagel erst Tür und Fenster ganz zu (Tür '+OPI.tuer.max+' Bretter, Fenster je '+OPI.fl.max+'). Es fehlt: '+miss.map(o=>o.name).join(', ')+'.';
    for(const z of G.zombies)if(HC.alive(z)&&HC.isHc(z)&&inHouse(z.x,z.z))return 'Ein Zombie ist im Haus! Erst kämpfen, dann schlafen.';
    try{const x=HX();if(x&&x.crawl>0)return 'Du bist zu schwer verletzt. Benutz erst einen Verband.';}catch(e){}
    return '';}
  function sleep(){
    if(sleeping){wake('knopf');return '';}
    const w=sleepWhy();if(w){say(w);try{G.SND.no();}catch(e){}return w;}
    sleeping=true;wakeWhy='';P.sit={x:BED.x,z:BED.z,h:.95,hcw:true,hm1:true};P.x=BED.x;P.z=BED.z;P.yaw=0;
    sleepEl.hidden=false;beep(330,.4,'sine',.03,-120);say('Gute Nacht! Die Nacht geht jetzt schnell vorbei.');chipT=0;return '';}
  function wake(why){
    if(!sleeping)return;sleeping=false;wakeWhy=why||'';sleepEl.hidden=true;
    if(P.sit&&P.sit.hm1)P.sit=null;
    if(why==='brett')say('Du bist aufgewacht! Ein Brett ist kaputt.');
    else if(why==='zombie')say('Aufwachen! Ein Zombie ist im Haus!');
    else if(why==='morgen'){say('Morgen! Du bist ausgeschlafen.');beep(523,.14,'triangle',.05);}
    else if(why==='hit')say('Aua! Du bist aufgewacht.');
    chipT=0;}
  function sleepTick(dt){
    if(!sleeping)return;const r=HC.run();
    if(!inW()||!inHouse(P.x,P.z)){wake('');return;}
    if(!P.sit||!P.sit.hm1){wake('');return;}                       // Laufen oder Springen weckt
    if(HC.isDay){wake('morgen');return;}
    if(P.hurt>.3){wake('hit');return;}
    let hk=null;try{hk=SH.hcmp&&SH.hcmp.sleepK?SH.hcmp.sleepK():null;}catch(e){err(e);}   /* hcmp: im gemeinsamen Lauf nur, wenn alle im Bett liegen */
    const add=dt*(CFG.SLEEP.x-1)*(hk?hk.k:1);if(!(hk&&hk.noTime))r.t=Math.min(CYC(),r.t+add);   // den Tageswechsel macht hcwelt.js im nächsten Bild
    const MX=HC.CFG.MAX;r.stam=Math.min(MX.stam,r.stam+CFG.SLEEP.stam*dt);
    r.water=Math.max(0,r.water-CFG.SLEEP.water*add);r.food=Math.max(0,r.food-CFG.SLEEP.food*add);
  }

  /* ================= 5. Funkgerät und Kisten ================= */
  function freeDrop(near,r0,r1){
    const ok=(x,z)=>{const t=G.tileAt(x,z);if(t!=='G')return false;if(x<6||z<6||x>G.WX-6||z>G.WZ-6||roadAt(x,z))return false;   /* bigmap */
      const S=HC.SHOP;if(x>H.x0-2&&x<H.x1+2&&z>H.z0-2&&z<H.z1+3)return false;if(x>S.x0-2&&x<S.x1+3&&z>S.z0-2&&z<S.z1+2)return false;
      for(const l of[HC.TREES,HC.BUSHES||[]])for(const p of l)if(hyp(p[0]-x,p[1]-z)<2.4)return false;
      for(const c of HC.CHESTS)if(hyp(c.x-x,c.z-z)<2.5)return false;
      for(let a=0;a<8;a++)if(G.tileAt(x+Math.cos(a*.785)*2,z+Math.sin(a*.785)*2)==='W')return false;
      const p={x,y:0,z};G.collide(p,.7,true);return hyp(p.x-x,p.z-z)<.05;};
    for(let k=0;k<60;k++){let x,z;if(near){const a=Math.random()*6.283,d=rnd(r0,r1);x=near[0]+Math.cos(a)*d;z=near[1]+Math.sin(a)*d;}else{const a=Math.random()*6.283,d=rnd(CFG.RADIO.near[0],CFG.RADIO.near[1]);x=HCX+Math.cos(a)*d;z=HCZ+Math.sin(a)*d;}   /* bigmap: Kiste nicht zu weit weg vom Haus */
      if(ok(x,z))return[+x.toFixed(1),+z.toFixed(1)];}
    return near?[DX+2,H.z1+6]:[OX+60,OZ+46];} /* bigmap */
  function whereTxt(x,z){let b=LAND[0],bd=1e9;for(const l of LAND){const d=hyp(l[1]-x,l[2]-z);if(d<bd){bd=d;b=l;}}return b[0];}
  function newMsg(){const h=X1(),r=HC.run(),p=freeDrop(),w=whereTxt(p[0],p[1]);
    h.radio.msg={x:p[0],z:p[1],where:w,day:r.day,heard:false};h.radio.neu=true;
    beep(880,.06,'square',.03);setTimeout(()=>beep(880,.06,'square',.03),140);setTimeout(()=>beep(1175,.12,'square',.03),280);
    if(inHouse(P.x,P.z)&&hyp(P.x-RADIO.x,P.z-RADIO.z)<9&&G.state==='play'&&!HC.boxOpen&&!sleeping)listen();
    else say('Das Funkgerät im Haus piept. Hör mal rein!');
    chipT=0;txtT=0;}
  function msgTxt(m){return 'Hier spricht die Funkstation. Morgen früh fällt eine Kiste vom Himmel, '+m.where+'! Achte auf den Fallschirm. Ende.';}
  function listen(){
    const h=X1(),m=h.radio.msg;
    if(!inW())return '';
    let t;
    if(m&&h.radio.neu){h.radio.neu=false;m.heard=true;t=msgTxt(m);}
    else if(m){t='Noch einmal: '+msgTxt(m);}
    else t='Nur Rauschen ... Vielleicht kommt morgen wieder eine Nachricht.';
    beep(200,.25,'sawtooth',.015,60);
    try{if(!HC.boxOpen&&G.state==='play')HC.box('Funkgerät','<p style="font-family:monospace;font-size:1.05em">'+G.esc(t)+'</p>'+(m?'<p><small>Die Stelle ist auf der Karte mit einem Kreuz markiert.</small></p>':''),[{t:'Verstanden'}]);else say(t);}catch(e){err(e);say(t);}
    chipT=0;txtT=0;return t;}
  function dropCrate(k,x,z){const h=X1();
    h.crates.push({k,x,z,y:CFG.RADIO.h,st:0,t:0});
    while(h.crates.length>CFG.CRATES){const i=h.crates.findIndex(c=>c.st===2);h.crates.splice(i>=0?i:0,1);}
    syncCrateIt();chipT=0;}
  function radioTick(){
    const h=X1(),r=HC.run(),R=h.radio,C=CFG.RADIO;
    if(R.day!==r.day){R.day=r.day;R.at=rnd(C.from,C.to);R.done=false;}
    if(!R.done&&HC.isDay&&r.t>=R.at){R.done=true;if(!R.msg&&Math.random()<C.chance)newMsg();}
    const m=R.msg;
    if(m&&r.day>m.day&&HC.isDay&&(r.t>=C.land||r.day>m.day+1)){R.msg=null;R.neu=false;dropCrate('funk',m.x,m.z);
      say('Da oben! Eine Kiste schwebt am Fallschirm herunter, '+m.where+'.');beep(660,.1,'triangle',.04);setTimeout(()=>beep(880,.16,'triangle',.04),150);}
    /* Bonus-Kiste nach dem Blutmond */
    const bd=r.day-1;
    if(HC.isDay&&bd>0&&bd%CFG.BLOOD.every===0&&h.bloodSeen===bd&&h.bloodBox!==bd&&r.t>=C.land*.5){h.bloodBox=bd;const p=freeDrop([DX,H.z1+8],4,12);dropCrate('blut',p[0],p[1]);
      say('Die rote Nacht ist vorbei. Zur Belohnung fällt eine rote Kiste vor dein Haus!');}
  }
  function crateTick(dt){
    const h=X1(),r=HC.run();let ch=false;
    for(const c of h.crates){
      if(c.st===0){c.y-=CFG.RADIO.fall*dt*(HC.quick?4:1);
        if(c.y<=0){c.y=0;c.st=1;ch=true;G.puff(c.x,.4,c.z,[.75,.65,.45],16);beep(120,.25,'triangle',.06,-40);
          if(hyp(P.x-c.x,P.z-c.z)<70)say('Die Kiste ist gelandet! Folge dem Lichtstrahl.');}}
      else if(c.st===2&&r.age-c.t>CFG.RADIO.gone){c.st=3;ch=true;}}
    if(ch){h.crates=h.crates.filter(c=>c.st!==3);syncCrateIt();chipT=0;}
  }
  function openCrate(i){
    const h=X1(),c=h.crates[i];if(!c||c.st!==1)return '';const r=HC.run(),inh=c.k==='blut'?CFG.BLOODBOX:CFG.RADIOBOX,got=[];
    for(const k in inh){const n=inh[k];
      if(k==='coins'){r.coins+=n;got.push(n+' Münzen');}
      else if(k==='pflaster'||k==='verband'||k==='apfel'){r.items[k]+=n;got.push(n+' '+(k==='pflaster'?'Pflaster':k==='verband'?(n>1?'Verbände':'Verband'):(n>1?'Äpfel':'Apfel')));}
      else if(k==='pfeile'){const cap=HC.CFG.QUIVER[r.quiver]||0;if(cap){r.arrows=Math.min(cap,r.arrows+n);got.push(n+' Pfeile');}else{r.items.apfel+=1;got.push('1 Apfel');}}
      else if(k==='holz'&&HX()){addWood(n);got.push(n+' Holz');}}
    c.st=2;c.t=r.age;syncCrateIt();
    try{if(G.SND.chest)G.SND.chest(1);else G.SND.quest();}catch(e){}
    G.puff(c.x,1,c.z,c.k==='blut'?[1,.3,.25]:[1,.85,.3],14);
    const t=(c.k==='blut'?'Rote Kiste: ':'Kiste: ')+got.join(', ')+'.';say(t);chipT=0;
    try{G.save();}catch(e){}
    return t;}
  function syncCrateIt(){const cs=inW()?X1().crates:[];IT.crates.forEach((it,i)=>{const c=cs[i];if(c&&c.st===1){it.x=c.x;it.z=c.z;it.r=2.4;it.ci=i;
    it.txt='Rechtsklick: '+(c.k==='blut'?'Rote Kiste':'Kiste')+' öffnen';it.tt='Antippen: '+(c.k==='blut'?'Rote Kiste':'Kiste')+' öffnen';}else{it.x=it.z=-99;it.r=-1;}});}

  /* ================= 1. Blutmond ================= */
  function bloodSpot(){for(let t=0;t<16;t++){const a=Math.random()*6.283,d=rnd(HC.CFG.SPAWN_R[0],HC.CFG.SPAWN_R[1]),x=P.x+Math.cos(a)*d,z=P.z+Math.sin(a)*d;
    const tl=G.tileAt(x,z);if(tl!=='G'||x<3||z<3||x>G.WX-3||z>G.WZ-2||HC.inCave(x,z)||inHouse(x,z)||HC.inForest(x,z))continue;const S=HC.SHOP;if(x>S.x0&&x<S.x1&&z>S.z0&&z<S.z1)continue; /* bigmap */
    const p={x,y:0,z};G.collide(p,.45,true);if(hyp(p.x-x,p.z-z)<.05)return[x,z];}return null;}
  function bloodTick(dt){
    const r=HC.run(),h=X1(),b=isBlood();
    /* Warnung am Abend */
    if(HC.isDay&&r.day%CFG.BLOOD.every===0&&h.bloodWarn!==r.day&&HC.CFG.DAY-r.t<CFG.BLOOD.warn){h.bloodWarn=r.day;say('Heute Nacht kommt der rote Mond! Doppelt so viele Zombies. Verbarrikadier dein Haus!');beep(196,.5,'triangle',.05,-40);}
    if(b&&!lastBlood&&h.bloodAnn!==r.day){h.bloodAnn=r.day;HC.later(1.2,()=>{try{G.banner('Blutmond-Nacht!');}catch(e){}say('Der Mond ist rot! Heute kommen doppelt so viele Zombies. Jeder besiegte Zombie lässt Münzen fallen.');});
      beep(98,1,'sawtooth',.07,-30);setTimeout(()=>beep(73,1.2,'sawtooth',.06,-20),500);}
    if(b)h.bloodSeen=r.day;
    lastBlood=b;
    if(!b||guest()||HC.inCave(P.x,P.z))return;
    /* zusätzlich erscheinen (zusammen mit hcwelt.js doppelt so viele und doppelt so schnell) */
    spawnT-=dt;if(spawnT>0)return;spawnT=HC.CFG.NIGHT_EVERY*(1/(CFG.BLOOD.mul-1));
    let n=0;for(const z of G.zombies)if(HC.alive(z)&&HC.isHc(z)&&!z.hcFloor&&!z.hcForest)n++;
    if(n>=HC.CFG.NIGHT_MAX*CFG.BLOOD.mul)return;
    const p=bloodSpot();if(!p)return;const zo=HC.spawnHC(HC.pickKind(),p[0],p[1],{aggro:true,hcBlood:true});
    if(zo){zo._al=true;zo.aggro=true;}
  }
  HOOK.kill.push(z=>{
    if(!inW()||!HC.isHc(z)||z.net||!isBlood()||z._hcW==='sonne')return;
    try{HC.dropCoins(z.x,z.z,CFG.BLOOD.coins);}catch(e){err(e);}
  });
  /* roter Mond am Himmel: der Blutmond von mods/daynight.js (nur allein, damit Mitspieler im Abenteuer keinen roten Himmel bekommen) */
  let myBlood=false;
  function setBloodClock(on){const c=SH.clock;if(!c||!c.forceBlood)return;on=on&&!remotes();
    try{if(on){if(!c.forced)c.forceBlood(true);myBlood=true;}else if(myBlood){myBlood=false;if(c.forced)c.forceBlood(false);}}catch(e){}}
  function bloodLook(){
    if(!isBlood()||HC.inCave(P.x,P.z)||HC.bright){return false;}
    const k=clamp((1-HC.dayness)*1.1,0,1)*.85,MOD=G.MOD,B=CFG.BLOOD;
    for(let j=0;j<3;j++){MOD.sky[j]=lerp(MOD.sky[j],B.sky[j],k);MOD.light[j]=lerp(MOD.light[j],B.light[j],k);}
    MOD.fog[0]*=.9;return true;}

  /* ================= Benutzen ================= */
  HOOK.interact.push(w=>{
    if(w!==HC.idx)return null;const out=[];
    for(const o of OP){const it={id:'hm1-'+o.id,x:o.cx,z:o.cz,r:o.id==='tuer'?2.4:2,txt:'Rechtsklick: '+opMsg(o),tt:'Antippen: '+opMsg(o),use(){nail(o.id);}};o.it=it;out.push(it);}
    out.push(IT.bed={id:'hm1-bett',x:BED.x,z:BED.z,r:2,txt:'Rechtsklick: Im Bett schlafen',tt:'Antippen: Im Bett schlafen',use(){sleep();}});
    out.push(IT.radio={id:'hm1-funk',x:RADIO.x,z:RADIO.z,r:2,txt:'Rechtsklick: Funkgerät anhören',tt:'Antippen: Funkgerät anhören',use(){listen();}});
    IT.crates=[];for(let i=0;i<CFG.CRATES;i++){const it={id:'hm1-kiste',x:-99,z:-99,r:-1,ci:i,txt:'',tt:'',use(){openCrate(it.ci);}};IT.crates.push(it);out.push(it);}
    try{syncCrateIt();}catch(e){}
    return out;});
  function texts(){
    for(const o of OP)if(o.it){const m=opMsg(o);o.it.txt='Rechtsklick: '+m;o.it.tt='Antippen: '+m;}
    if(IT.radio){const n=X1().radio.neu;IT.radio.txt=n?'Rechtsklick: Funkgerät: neue Nachricht!':'Rechtsklick: Funkgerät anhören';IT.radio.tt=n?'Antippen: Funkgerät: neue Nachricht!':'Antippen: Funkgerät anhören';}
    if(IT.bed){const s=sleeping?'Aufstehen':'Im Bett schlafen';IT.bed.txt='Rechtsklick: '+s;IT.bed.tt='Antippen: '+s;}
  }

  /* ================= Anzeige: Hinweis oben, Schlaf ================= */
  G.css(`
#hm1Chip{position:fixed;top:58px;left:50%;transform:translateX(-50%);z-index:6;display:none;flex-direction:column;align-items:center;gap:3px;pointer-events:none;max-width:40vw}
#hm1Chip div{background:rgba(20,14,14,.84);border:2px solid #5a2222;border-radius:8px;color:#f3e9da;font:600 13px system-ui,sans-serif;padding:3px 9px;white-space:nowrap}
#hm1Chip .bl{background:rgba(110,8,8,.88);border-color:#ff4a3a;color:#ffd8d0}
#hm1Chip .sc{border-color:#ff7a3a;animation:hm1B .5s steps(2,jump-none) infinite}
@keyframes hm1B{from{border-color:#5a2222}to{border-color:#ff7a3a}}
#hm1Chip .ar{display:inline-block;color:#ffd23a;margin-right:5px;transition:transform .15s}
#hm1Chip b{color:#ffd23a}
body.touch #hm1Chip{top:90px;left:calc(42vw + 6px);transform:none;gap:2px;align-items:flex-start;max-width:27vw}body.touch #hm1Chip div{font-size:10.5px;padding:1px 6px;border-radius:6px}
#hm1Sleep{position:fixed;inset:0;z-index:8000;background:radial-gradient(ellipse at center,rgba(10,10,30,.78),rgba(0,0,8,.95));display:flex;align-items:center;justify-content:center;flex-direction:column;color:#cfd8ff;font:600 18px system-ui,sans-serif;text-align:center;cursor:pointer}
#hm1Sleep[hidden]{display:none}
#hm1Sleep .z{font:700 40px var(--f-display);color:#a9b8ff;animation:hm1Z 2s ease-in-out infinite}
@keyframes hm1Z{0%{opacity:.3;transform:translateY(6px)}50%{opacity:1;transform:translateY(-6px)}100%{opacity:.3;transform:translateY(6px)}}
#hm1Sleep .t{margin-top:10px;font-size:22px;color:#ffd23a}
#hm1Sleep small{display:block;margin-top:12px;opacity:.75;font-size:14px}
body.touch #hm1Sleep{font-size:13px}body.touch #hm1Sleep .z{font-size:28px}body.touch #hm1Sleep .t{font-size:16px}
`);
  const chipEl=document.createElement('div');chipEl.id='hm1Chip';
  const sleepEl=document.createElement('div');sleepEl.id='hm1Sleep';sleepEl.hidden=true;
  sleepEl.innerHTML='<div class="z">Z z z</div><div>Du schläfst. Die Nacht geht schnell vorbei.</div><div class="t"></div><small>Tippe oder lauf los, um aufzuwachen.</small>';
  try{const hud=document.getElementById('hud');document.body.insertBefore(chipEl,hud?hud.nextSibling:null);}catch(e){document.body.appendChild(chipEl);}
  document.body.appendChild(sleepEl);
  for(const ev of['mousedown','touchstart','pointerdown','contextmenu','wheel'])sleepEl.addEventListener(ev,e=>e.stopPropagation());
  sleepEl.addEventListener('click',e=>{e.stopPropagation();e.preventDefault();wake('knopf');});
  const sleepT=sleepEl.querySelector('.t');
  let chipSig='',chipOn=false;
  function chip(){
    if(!inW()){if(chipOn){chipOn=false;chipEl.style.display='none';}return;}
    const r=HC.run(),h=X1(),L=[];
    const tc=G.touch;
    if(isBlood())L.push(['bl',tc?'Blutmond-Nacht':'Blutmond-Nacht: doppelt so viele Zombies']);
    const nearH=hyp(P.x-HCX,P.z-HCZ)<16;
    if(nearH&&(!HC.isDay||OP.some(o=>boards(o.id)>0))){const sc=OP.some(o=>o.sc&&G.time-o.sc<.6);
      L.push([sc?'sc':'',(sc?'Kratz! ':'')+'Tür '+boards('tuer')+'/'+OPI.tuer.max+' · Fenster '+boards('fl')+'/'+OPI.fl.max+(tc?' · ':' und ')+boards('fr')+'/'+OPI.fr.max]);}
    let best=null,bd=1e9;for(const c of h.crates){if(c.st>1)continue;const d=hyp(c.x-P.x,c.z-P.z);if(d<bd){bd=d;best=c;}}
    if(best&&bd>3){const a=Math.atan2(best.x-P.x,-(best.z-P.z))-P.yaw,deg=Math.round(a*180/Math.PI/10)*10;
      L.push(['','<span class="ar" style="transform:rotate('+deg+'deg)">▲</span>'+(best.k==='blut'?'Rote Kiste':'Kiste')+(best.st===0?' (fällt)':'')+': <b>'+Math.round(bd)+' m</b>',true]);}
    if(h.radio.msg&&h.radio.msg.heard)L.push(['',tc?'Funk: Kiste morgen früh':'Funk: Kiste kommt morgen früh, '+h.radio.msg.where]);
    else if(h.radio.neu)L.push(['',tc?'Funkgerät piept':'Das Funkgerät im Haus piept']);
    try{const M=SH.hcmp;if(M&&M.chipLines)for(const l of M.chipLines()||[])L.push(l);}catch(e){err(e);}   /* hcmp: Freund am Boden, Rucksack holen */
    const sig=L.map(l=>l[0]+l[1]).join('|');
    if(sig!==chipSig){chipSig=sig;chipEl.innerHTML=L.map(l=>'<div class="'+l[0]+'">'+(l[2]?l[1]:G.esc(l[1]))+'</div>').join('');}
    const on=L.length>0;if(on!==chipOn){chipOn=on;chipEl.style.display=on?'flex':'none';}
    if(sleeping){const t=HC.CFG.DAY+HC.CFG.NIGHT-r.t;sleepT.textContent='Noch '+mmss(t/CFG.SLEEP.x)+' bis zum Morgen';}
  }
  /* Karte: Kisten und angesagte Stelle */
  HOOK.mini.push((c,w)=>{
    if(!inW())return;try{const h=X1();
      for(const k of h.crates){if(k.st>1)continue;const x=w(k.x),z=w(k.z);c.fillStyle='#000';c.fillRect(x-4,z-4,8,8);c.fillStyle=k.k==='blut'?'#ff3a2a':'#ffd23a';c.fillRect(x-3,z-3,6,6);}
      const m=h.radio.msg;if(m&&m.heard){const x=w(m.x),z=w(m.z);c.strokeStyle='#ffd23a';c.lineWidth=2;c.beginPath();c.moveTo(x-4,z-4);c.lineTo(x+4,z+4);c.moveTo(x+4,z-4);c.lineTo(x-4,z+4);c.stroke();}
    }catch(e){err(e);}});

  /* ================= Pro Bild ================= */
  HOOK.update.push(dt=>{
    if(!inW()){if(sleeping)wake('');if(chipOn)chip();return;}
    let bl=false;
    try{bl=bloodLook();}catch(e){err(e);}
    setBloodClock(bl);
    if(G.state!=='play'){chipT-=dt;if(chipT<=0){chipT=.25;chip();}return;}
    syncDoor();
    try{tracks();}catch(e){err(e);}
    try{sleepTick(dt);}catch(e){err(e);}
    try{bloodTick(dt);}catch(e){err(e);}
    try{radioTick();crateTick(dt);}catch(e){err(e);}
    /* Kratz-Geräusch */
    const sc=OP.some(o=>o.sc&&G.time-o.sc<.3);
    if(sc){scrT-=dt;if(scrT<=0){scrT=rnd(.45,.8);const o=OP.find(o=>o.sc&&G.time-o.sc<.3);
      if(hyp(P.x-o.cx,P.z-o.cz)<26){beep(rnd(170,240),.09,'sawtooth',.025,-60);if(Math.random()<.35)try{G.floatText(o.cx,2.3,o.cz,'kratz','dmg');}catch(e){}
        if(Math.random()<.5)G.parts.push({x:o.cx+rnd(-.4,.4),y:rnd(.6,2),z:o.cz+rnd(-.4,.4),vx:rnd(-1,1),vy:rnd(.5,2),vz:rnd(-1,1),life:.5,c:[.55,.38,.2],s:.06});}}}
    txtT-=dt;if(txtT<=0){txtT=.25;texts();}
    chipT-=dt;if(chipT<=0){chipT=.2;chip();}
  });
  HOOK.world.push(i=>{lastBlood=false;PR.length=0;prN=0;
    if(i!==HC.idx){if(sleeping)wake('');setBloodClock(false);chipOn=true;chip();}
    else{syncDoor();try{syncCrateIt();}catch(e){}}});
  HOOK.start.push(()=>{sleeping=false;sleepEl.hidden=true;lastBlood=false;PR.length=0;prN=0;try{if(inW()){syncDoor();syncCrateIt();}}catch(e){}});
  /* neuer Lauf nach dem Tod: Tür auf, Kisten weg (Daten hängen am Lauf) */
  {const od=HC.onDie;HC.onDie=function(r){try{if(od)od.apply(this,arguments);}finally{if(sleeping)wake('');HC.later(.05,()=>{syncDoor();syncCrateIt();});}};}

  /* ================= Zeichnen ================= */
  const CWD=[.55,.38,.2],NAIL=[.72,.72,.75],FR=[.42,.28,.15],GL=[.32,.5,.66];
  HOOK.stat.push((m,w,world)=>{
    if(world!==HC.idx)return;
    /* zwei Fenster (Rahmen und Glas auf beiden Seiten der Wand) */
    for(const o of OP){if(o.id==='tuer')continue;const z0=o.cz-.8,z1=o.cz+.8,y0=1.1,y1=2.25,ym=(y0+y1)/2;
      const faces=o.id==='fl'?[[H.x0,-1],[H.x0+.4,1]]:[[H.x1,1],[H.x1-.4,-1]];
      for(const [xf,n] of faces){const g0=Math.min(xf+n*.01,xf+n*.035),g1=Math.max(xf+n*.01,xf+n*.035),F0=Math.min(xf,xf+n*.075),F1=Math.max(xf,xf+n*.075);
        m.box(null,g0,y0,z0,g1,y1,z1,GL);
        m.box(null,F0,y0-.1,z0-.1,F1,y0,z1+.1,FR);m.box(null,F0,y1,z0-.1,F1,y1+.1,z1+.1,FR);
        m.box(null,F0,y0,z0-.1,F1,y1,z0,FR);m.box(null,F0,y0,z1,F1,y1,z1+.1,FR);
        m.box(null,F0,y0,o.cz-.04,F1,y1,o.cz+.04,FR);m.box(null,F0,ym-.04,z0,F1,ym+.04,z1,FR);}}
  });
  function line(dyn,ax,ay,az,bx,by,bz,c,w){const dx=bx-ax,dy=by-ay,dz=bz-az,L=hyp(dx,dy,dz)||1,yaw=Math.atan2(dx,dz),pt=Math.atan2(dy,hyp(dx,dz));
    const m=M.mul(M.tr((ax+bx)/2,(ay+by)/2,(az+bz)/2),M.mul(M.ry(yaw),M.rx(-pt)));dyn.box(m,-w,-w,-L/2,w,w,L/2,c);}
  function boardCol(hp){const f=clamp(hp/CFG.BAR.hp,0,1);return[lerp(.3,.62,f),lerp(.2,.44,f),lerp(.12,.25,f)];}
  const TILT=[.1,-.08,.06,-.1];
  function drawBoards(dyn){
    const h=X1();
    for(const o of OP){const b=h.b[o.id];if(!b.length)continue;const shake=o.sc&&G.time-o.sc<.3?Math.sin(G.time*60)*.015:0;
      if(o.id==='tuer'){for(const zf of[H.z1+.06,H.z1-.46])for(let i=0;i<b.length;i++){const y=.55+i*.85,m=M.mul(M.tr(DX+shake,y,zf),M.rz(TILT[i]));
        dyn.box(m,-1.22,-.16,-.05,1.22,.16,.05,boardCol(b[i]));dyn.box(m,-1.08,-.04,-.07,-.98,.04,.07,NAIL);dyn.box(m,.98,-.04,-.07,1.08,.04,.07,NAIL);}}
      else{const xo=o.id==='fl'?H.x0-.06:H.x1+.06,xi=o.id==='fl'?H.x0+.46:H.x1-.46;
        for(const xf of[xo,xi])for(let i=0;i<b.length;i++){const y=1.38+i*.58,m=M.mul(M.tr(xf,y,o.cz+shake),M.rx(TILT[i+1]));
          dyn.box(m,-.05,-.14,-1,.05,.14,1,boardCol(b[i]));dyn.box(m,-.07,-.04,-.88,.07,.04,-.8,NAIL);dyn.box(m,-.07,-.04,.8,.07,.04,.88,NAIL);}}}
  }
  function drawRadio(dyn,dynT){const x=RADIO.x,y=.9,z=7.0,neu=X1().radio.neu,blink=neu&&Math.sin(G.time*8)>0;
    dyn.box(null,x-.4,y,z-.42,x+.4,y+.42,z,[.26,.32,.24]);dyn.box(null,x-.3,y+.08,z,x+.05,y+.34,z+.02,[.1,.11,.1]);
    for(let i=0;i<3;i++)dyn.box(null,x-.28,y+.12+i*.08,z+.02,x+.03,y+.14+i*.08,z+.03,[.3,.32,.3]);
    dyn.box(null,x+.12,y+.12,z,x+.3,y+.28,z+.03,[.85,.82,.7]);dyn.box(null,x+.2,y+.15,z+.03,x+.22,y+.27,z+.04,[.8,.1,.1]);
    dyn.box(null,x+.3,y+.42,z-.3,x+.34,y+1.1,z-.26,[.6,.6,.62]);dyn.box(null,x+.29,y+1.1,z-.31,x+.35,y+1.15,z-.25,[.3,.3,.3]);
    dyn.box(null,x-.36,y+.42,z-.18,x-.2,y+.48,z-.06,blink?[1,.25,.15]:[.3,.12,.1]);
    if(blink)dynT.box(null,x-.42,y+.38,z-.24,x-.14,y+.56,z,[1,.3,.2],.45);}
  function drawCrate(dyn,dynT,c){const y=c.y||0,red=c.k==='blut',col=red?[.62,.12,.09]:[.36,.42,.24],band=red?[.2,.05,.05]:[.95,.78,.2];
    if(c.st===2){dyn.box(null,c.x-.5,0,c.z-.5,c.x+.5,.7,c.z+.5,col);dyn.box(null,c.x-.42,.6,c.z-.42,c.x+.42,.66,c.z+.42,[.12,.08,.05]);
      const l=M.mul(M.tr(c.x,.7,c.z-.5),M.rx(-1.9));dyn.box(l,-.5,0,0,.5,.1,1,col);return;}
    dyn.box(null,c.x-.5,y,c.z-.5,c.x+.5,y+.9,c.z+.5,col);dyn.box(null,c.x-.52,y+.36,c.z-.52,c.x+.52,y+.52,c.z+.52,band);
    dyn.box(null,c.x-.08,y+.9,c.z-.52,c.x+.08,y+.92,c.z+.52,band);
    if(c.st===0){const sw=Math.sin(G.time*1.4+c.x)*.3,cx=c.x+sw,cy=y+3.6;
      for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){const hh=cy-(i*i+j*j)*.09;dyn.box(null,cx+i*.62-.31,hh,c.z+j*.62-.31,cx+i*.62+.31,hh+.12,c.z+j*.62+.31,(i+j)&1?[.95,.95,.92]:red?[.85,.15,.1]:[1,.55,.12]);}
      for(const [sx,sz] of[[-1,-1],[1,-1],[1,1],[-1,1]])line(dyn,c.x+sx*.45,y+.9,c.z+sz*.45,cx+sx*1.3,cy-.75,c.z+sz*1.3,[.88,.88,.85],.015);}
    else dynT.box(null,c.x-.16,y+1,c.z-.16,c.x+.16,y+26,c.z+.16,band,.32);
    if(c.st===0)dynT.box(null,c.x-.12,0,c.z-.12,c.x+.12,y,c.z+.12,band,.18);}
  HOOK.render.push((dyn,dynT)=>{
    if(!inW())return;
    try{
      const near=(a,b,d)=>Math.abs(a-P.x)<d&&Math.abs(b-P.z)<d;
      if(near(HCX,HCZ,60)){drawBoards(dyn);drawRadio(dyn,dynT);}
      for(const c of X1().crates)if(near(c.x,c.z,90))drawCrate(dyn,dynT,c);
      /* Spuren */
      if(PR.length&&!HC.inCave(P.x,P.z)){   /* bigmap */const L=prLife(),now=G.time,D=CFG.PRINT.draw,night=1-HC.dayness;
        for(const p of PR){const a=now-p.t;if(a>=L||Math.abs(p.x-P.x)>D||Math.abs(p.z-P.z)>D)continue;
          const al=(1-a/L)*(.5+.25*night),s=p.s||1,m=M.mul(M.tr(p.x,p.y+.025,p.z),M.ry(p.yaw));
          dynT.box(m,-.1*s,0,-.04*s,.1*s,.012,.2*s,[.14,.1,.05],al);dynT.box(m,-.08*s,0,-.2*s,.08*s,.012,-.08*s,[.14,.1,.05],al);}}
    }catch(e){err(e);}
  });

  /* ================= Für Tests ================= */
  G.shared.hcmehr1={CFG,OP:OPI,BED,RADIO,X:X1,nail,sleep,wake,sleepWhy,listen,newMsg,dropCrate,openCrate,isBlood,full,prCount,syncCrateIt,syncDoor,   /* hcmp: syncCrateIt, syncDoor */
    get prints(){return PR;},get sleeping(){return sleeping;},get door(){return doorS;},get chip(){return chipEl;},get sleepEl(){return sleepEl;},
    get crateIt(){return IT.crates;}};
});
