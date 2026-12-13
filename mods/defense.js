/* Tower Defense: Das Lager gegen Zombie-Wellen verteidigen.
   In Welt 3 steht im Lager ein Signalhorn. Zweimal benutzen startet die Runde: 6 Wellen laufen zum Lager
   und greifen den Zaun an. Fällt der Zaun, kommen 2 stärkere Wellen dazu und die Zombies laufen zum Haus.
   Ist das Haus kaputt, ist die Runde verloren. Wer alle Wellen besiegt, hat Welt 4 freigeschaltet (G.S.td3).
   Wellen-Zombies (z.td, Fahne auf dem Rücken) lenkt dieser Mod selbst: zum Zaun oder Haus, nicht zum Spieler.
   Nur wenn er näher als 5 Blöcke kommt, jagt ihn der Kern wie gewohnt.
   Regeln stehen in MODS.md. Für Tests und andere Mods: G.shared.defense (ganz unten). */
MVZ.mod('defense',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd,fmt=G.fmt,hex=G.hex;

  /* ================= Werte ================= */
  /* Je Welt mit Verteidigung ein Eintrag. Schlüssel ist G.S.world (Welt 3 ist 2). Für weitere Welten einfach ergänzen. */
  const ROUNDS={
    2:{flag:'td3',next:3,                 // beim Sieg wird G.S.td3 wahr; erlaubt ab dem Level von Welt 4 (G.WORLD_LV[3])
       horn:[24,64],                      // Platz des Signalhorns im Lager
       waves:6,extra:2,strong:2,          // Wellen; Zusatzwellen und Stärke (mul), sobald der Zaun gefallen ist
       pause:12,spread:20,                // Sekunden Pause vor jeder Welle; über so viele Sekunden verteilt erscheint eine Welle
       count:n=>6+2*n,                    // Zombies in Welle n
       mix:n=>{const m=Math.min(.8,.1+.1*n);return{M:m,E:(1-m)/2,N:(1-m)/2};},   // Anteile: Mannfred steigt von 20 % auf 80 %
       fence:4000,house:6000,             // Leben von Zaun und Haus
       hit:.2,                            // so viel seines Treffer-Schadens macht ein Zombie pro Sekunde an Zaun oder Haus
       coins:20000,xp:2,again:.5,         // Belohnung: Münzen, XP als Vielfaches von G.xpNeed(); bei Wiederholung die Hälfte
       spawn:[18,30]}                     // so weit vom Zaun erscheinen die Zombies
  };
  const MAXZ=44;                          // nie mehr Zombies gleichzeitig auf der Karte
  const CHASE_ON=5,CHASE_OFF=6.5;         // näher als 5 Blöcke: Angriff auf den Spieler; erst ab 6,5 lassen sie wieder ab
  const NEAR=1.2;                         // so nah an Zaun oder Hauswand machen sie Schaden
  const NIGHT=false;                      // true: Nacht, Blutmond und Events (MOD.zDmg) zählen auch für den Schaden an Zaun und Haus
  const WATER=4;                          // Wasser zählt bei der Wegsuche vierfach, Zombies gehen lieber zu Fuß
  const HOUSE={x0:3,z0:55,x1:13,z1:63};   // Hauswände (Kern)
  const DOOR={x0:7,z0:62.5,x1:9,z1:63};   // Haustür (Kern). Ist der Zaun gefallen, ist sie für Zombies zu (unsichtbar, wie das Tor): Sie bleiben draußen, wo man sie sieht
  const HEAPS=5,HEAP_AT=[21,66.5],HEAP_R=1.9;   // Belohnung: 5 Münzhaufen im Kreis zwischen Start und Horn
  const INFO_T=18,INFO_R=7,INFO_WAIT=.6;  // Erklärung: Sekunden sichtbar, Abstand zum Horn, Sperre gegen Doppelklick
  const WARN=[.5,.25];                    // Warnungen bei halbem und einem Viertel Leben
  const SIDES=['Norden','Osten','Osten','Tor'];   // Namen der vier Zaun-Stücke in G.fenceBoxes
  const SKIN=[['#d9b26b','#c59850'],['#8d9296','#74797d'],['#c8d0d6','#9aa6b0'],['#f4c430','#d39f17']];   // Zaun-Farben wie im Kern (Pfosten, Latte)

  /* ================= Zustand ================= */
  let rd=null;                            // laufende Runde, sonst null
  const mine=[];                          // lebende Wellen-Zombies (z.td)
  let broken=false;                       // der Zaun liegt in Trümmern (für HOOK.stat)
  let door=null;                          // das Hindernis in der Haustür (nur für Zombies), solange der Zaun gefallen ist
  let armed=false,infoT=0,infoAt=0;       // Erklärung gezeigt: der nächste Klick startet
  let heaps=[];                           // Münzhaufen der Belohnung (bleiben beim Map-Reset liegen)
  let knockT=0,sig='',plateTop=-1,infoTop=-1;
  const later=[];                         // Meldungen, die etwas später kommen: [Sekunden, Funktion]
  const after=(s,f)=>later.push([s,f]);
  const cfgNow=()=>ROUNDS[G.S.world]||null;
  const needLv=c=>G.WORLD_LV[c.next]||1;
  const alive=z=>!z.dead&&!(z.dying>0);
  const num=n=>Math.round(n).toLocaleString('de-DE');   // immer ausgeschrieben (20.000), fmt kürzt ab 10.000 zu 20k
  const strongTxt=c=>c.strong===2?'doppelt so stark':String(c.strong).replace('.',',')+'-mal so stark';
  /* Gespeichert wird nur: Siege, Siege ohne gefallenen Zaun, Niederlagen, Versuche, beste Zeit in Sekunden, Siege je Welt */
  let d=null;
  function D(){
    const m=G.S.mods;
    if(!d||!m||m.defense!==d){d=G.data('defense',{won:0,clean:0,lost:0,runs:0,best:0,w:{}});if(!d.w||typeof d.w!=='object')d.w={};}
    return d;
  }

  /* ================= Wegsuche ================= */
  /* Der Kern führt Zombies nur zum Spieler. Wellen-Zombies haben ein eigenes Feld: von jedem Block der Karte der kürzeste Weg
     zum Zaun (solange er steht) oder zum Haus. Wasser ist teuer, Spawner und Bäume werden umgangen. */
  const GW=G.WX,GH=G.WZ,N=GW*GH;
  const blk=new Uint8Array(N),wet=new Uint8Array(N),lag=new Uint8Array(N),cost=new Int16Array(N),qa=new Int32Array(N*5),qb=new Int32Array(N*4);
  let flowOk=false,flowMode=-1,flowSig=-1,wetWorld=-1;
  const spotsN=[],spotsE=[];              // Startplätze nördlich und östlich des Lagers (Block-Nummern)
  function buildBlk(){
    blk.fill(0);const fb=G.fenceBoxes;
    for(const s of G.solids){if(s.dead||s.top<1||fb.indexOf(s)>=0)continue;
      const x0=Math.max(0,Math.floor(s.x0-.8)),x1=Math.min(GW-1,Math.floor(s.x1+.3)),z0=Math.max(0,Math.floor(s.z0-.8)),z1=Math.min(GH-1,Math.floor(s.z1+.3));
      for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){const cx=x+.5,cz=z+.5;if(cx>s.x0-.3&&cx<s.x1+.3&&cz>s.z0-.3&&cz<s.z1+.3)blk[z*GW+x]=1;}}
    if(wetWorld!==G.S.world){wetWorld=G.S.world;                        // Wasser und Lager ändern sich nur mit der Welt
      for(let z=0;z<GH;z++)for(let x=0;x<GW;x++){wet[z*GW+x]=G.tileAt(x+.5,z+.5)==='W'?1:0;lag[z*GW+x]=G.inLager(x+.5,z+.5)?1:0;}}
  }
  function fenceDist(x,z){let bd=1e9;for(const f of G.fenceBoxes){if(f.dead)continue;const q=G.distBox(x,z,f);if(q<bd)bd=q;}return bd;}
  function buildFlow(){
    buildBlk();cost.fill(-1);
    const house=G.fenceDown?1:0;let ha=0,ta=0,hb=0,tb=0;
    /* Ziele: die Blöcke direkt außen am Zaun, oder rund ums Haus */
    const goals=house?[HOUSE]:G.fenceBoxes;
    for(const b of goals){if(b.dead)continue;
      const x0=Math.max(0,Math.floor(b.x0-1.5)),x1=Math.min(GW-1,Math.floor(b.x1+1.5)),z0=Math.max(0,Math.floor(b.z0-1.5)),z1=Math.min(GH-1,Math.floor(b.z1+1.5));
      for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){const i=z*GW+x;if(blk[i]||cost[i]===0)continue;
        if(house?G.distBox(x+.5,z+.5,b)<1:(!lag[i]&&G.distBox(x+.5,z+.5,b)<.75)){cost[i]=0;qa[ta++]=i;}}}
    /* Kürzeste Wege mit zwei Schlangen (Schritt kostet 1, ins Wasser WATER). Eintrag = Kosten*N + Block */
    while(ha<ta||hb<tb){
      const key=hb>=tb||(ha<ta&&qa[ha]<=qb[hb])?qa[ha++]:qb[hb++],c=Math.floor(key/N),i=key-c*N;
      if(cost[i]!==c)continue;
      const x=i%GW,z=(i-x)/GW;
      for(let k=0;k<4;k++){const nx=x+(k===0?1:k===1?-1:0),nz=z+(k===2?1:k===3?-1:0);if(nx<0||nz<0||nx>=GW||nz>=GH)continue;
        const j=nz*GW+nx;if(blk[j]||(!house&&lag[j]))continue;
        const w=wet[j]?WATER:1,nc=c+w;if(cost[j]>=0&&cost[j]<=nc)continue;
        cost[j]=nc;if(w===1)qa[ta++]=nc*N+j;else qb[tb++]=nc*N+j;}}
    flowOk=true;flowMode=house;flowSig=solidSig();
  }
  /* ändert sich, sobald ein Hindernis verschwindet oder wiederkommt (Spawner, Zaun, Hindernisse anderer Mods) */
  function solidSig(){const so=G.solids;let s=so.length;for(let i=0;i<so.length;i++)if(so[i].dead)s+=1009;return s;}
  /* Startplätze: Gras, vom Zaun aus zu Fuß (ohne Wasser) erreichbar, im gewünschten Abstand zum Zaun, nicht direkt an einem Spawner */
  function buildSpots(c){
    spotsN.length=0;spotsE.length=0;
    const foot=new Uint8Array(N),q=new Int32Array(N);let h=0,t=0;
    for(let i=0;i<N;i++)if(cost[i]===0&&!wet[i]){foot[i]=1;q[t++]=i;}
    while(h<t){const i=q[h++],x=i%GW,z=(i-x)/GW;
      for(let k=0;k<4;k++){const nx=x+(k===0?1:k===1?-1:0),nz=z+(k===2?1:k===3?-1:0);if(nx<0||nz<0||nx>=GW||nz>=GH)continue;
        const j=nz*GW+nx;if(foot[j]||blk[j]||wet[j]||lag[j])continue;foot[j]=1;q[t++]=j;}}
    for(const lim of[c.spawn,[10,40]]){                                   // findet sich im Wunsch-Abstand nichts, wird weiter gesucht
      for(let z=1;z<GH-1;z++)for(let x=1;x<GW-1;x++){const i=z*GW+x;if(!foot[i]||G.tileAt(x+.5,z+.5)!=='G')continue;
        const cx=x+.5,cz=z+.5,fd=fenceDist(cx,cz);if(fd<lim[0]||fd>lim[1])continue;
        if(G.spawners.some(s=>hyp(s.x-cx,s.z-cz)<s.r+1.6))continue;
        (cx<(G.LX||28)?spotsN:spotsE).push(i);}
      if(spotsN.length+spotsE.length)break;}
    /* Notfall für ungewöhnliche Karten: irgendein erreichbarer Gras-Block außerhalb des Lagers */
    if(!spotsN.length&&!spotsE.length)for(let i=0;i<N;i++){const cx=i%GW+.5,cz=Math.floor(i/GW)+.5;
      if(cost[i]>0&&!wet[i]&&!blk[i]&&G.tileAt(cx,cz)==='G'&&fenceDist(cx,cz)>=8)(cx<(G.LX||28)?spotsN:spotsE).push(i);}
  }
  const np=[0,0,0],tg=[0,0];
  /* nächster Punkt am Ziel (Zaun oder Haus): schreibt ihn nach np, np[2] ist die Nummer des Zaun-Stücks. Gibt den Abstand zurück */
  function nearest(x,z){
    if(!G.fenceDown){let bd=1e9;const fb=G.fenceBoxes;
      for(let i=0;i<fb.length;i++){const f=fb[i];if(f.dead)continue;const px=clamp(x,f.x0,f.x1),pz=clamp(z,f.z0,f.z1),q=hyp(x-px,z-pz);if(q<bd){bd=q;np[0]=px;np[1]=pz;np[2]=i;}}
      if(bd<1e9)return bd;}
    np[0]=clamp(x,HOUSE.x0,HOUSE.x1);np[1]=clamp(z,HOUSE.z0,HOUSE.z1);np[2]=-1;return hyp(x-np[0],z-np[1]);
  }
  /* nächster Schritt nach tg. Gibt wahr zurück, wenn der Zombie am Ziel ist und nur noch heranrückt.
     ox, oz (0 bis 1): Stelle im nächsten Block, auf die er zuläuft. Jeder Zombie hat seine eigene, so laufen sie nicht im Gänsemarsch */
  function steer(x,z,ox,oz){
    const cx=clamp(Math.floor(x),0,GW-1),cz=clamp(Math.floor(z),0,GH-1),d0=cost[cz*GW+cx];
    if(d0<0||d0>1){let best=d0<0?65534:d0*2,bx=-1,bz=-1;
      /* Bei gleichen Kosten lieber geradeaus als schräg, sonst driften alle in dieselbe Ecke */
      for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dz)continue;const nx=cx+dx,nz=cz+dz;if(nx<0||nz<0||nx>=GW||nz>=GH)continue;
        const c=cost[nz*GW+nx];if(c<0)continue;const f=c*2+(dx&&dz?1:0);if(f>=best)continue;if(dx&&dz&&(blk[cz*GW+nx]||blk[nz*GW+cx]))continue;best=f;bx=nx;bz=nz;}
      if(bx>=0){tg[0]=bx+ox;tg[1]=bz+oz;return false;}}
    nearest(x,z);tg[0]=np[0];tg[1]=np[1];return true;
  }

  /* ================= Wellen ================= */
  function makeQueue(c,n){
    const cnt=Math.max(1,Math.round(c.count(n))),mix=c.mix(n),keys=Object.keys(mix).filter(k=>G.ZT[k]&&mix[k]>0);
    let sum=0;for(const k of keys)sum+=mix[k];
    const parts=keys.map(k=>{const v=mix[k]/sum*cnt;return{k,n:Math.floor(v),r:v-Math.floor(v)};});
    let left=cnt;for(const p of parts)left-=p.n;
    parts.slice().sort((a,b)=>b.r-a.r).forEach(p=>{if(left>0){p.n++;left--;}});
    const q=[];for(const p of parts)for(let i=0;i<p.n;i++)q.push(p.k);
    for(let i=q.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1)),t=q[i];q[i]=q[j];q[j]=t;}
    return q;
  }
  function startWave(){
    const c=rd.cfg;
    rd.phase='wave';rd.queue=makeQueue(c,rd.n);rd.size=rd.queue.length;
    rd.group=rd.size<=10?2:3;rd.gap=c.spread/Math.ceil(rd.size/rd.group);rd.spawnT=0;rd.waveT=0;sig='';
    G.banner('Welle '+rd.n+'!');
    if(rd.n>c.waves)G.toast('Zusatzwelle! Diese Zombies sind '+strongTxt(c)+'.');
    hornSound();
  }
  function spawnOne(key,x,z){
    const zo=G.spawnFree(key,x,z,rd.mul,{td:true,aggro:false,tdx:x,tdz:z,tdpx:x,tdpz:z,tdCd:rnd(.3,1.3),tdT:-rnd(0,1),tdOx:rnd(.2,.8),tdOz:rnd(.2,.8)});
    zo.tdyaw=zo.yaw;zo.tdwalk=zo.walk;zo.wt=9;mine.push(zo);rd.spawned++;
    G.puff(x,.8,z,[.3,.62,.22],8);
    return zo;
  }
  function spawnGroup(){
    const n=Math.min(rd.group,rd.queue.length,MAXZ-G.zombies.length);if(n<=0)return 0;
    let list=rd.side?spotsE:spotsN;rd.side^=1;if(!list.length)list=list===spotsN?spotsE:spotsN;if(!list.length)return 0;
    /* Mitte der Gruppe: frei und nicht direkt neben dem Spieler */
    let ci=-1;for(let k=0;k<14;k++){const i=list[Math.floor(Math.random()*list.length)];if(blk[i])continue;ci=i;if(hyp(i%GW+.5-P.x,Math.floor(i/GW)+.5-P.z)>=8)break;}
    if(ci<0)return 0;
    const cx=ci%GW+.5,cz=Math.floor(ci/GW)+.5,used=[];
    for(let k=0;k<n;k++){
      let x=cx,z=cz;
      for(let t=0;t<16;t++){const i=list[Math.floor(Math.random()*list.length)],px=i%GW+.5,pz=Math.floor(i/GW)+.5;
        if(blk[i]||hyp(px-cx,pz-cz)>3.2||used.indexOf(i)>=0)continue;used.push(i);x=px+rnd(-.2,.2);z=pz+rnd(-.2,.2);break;}
      spawnOne(rd.queue.shift(),x,z);}
    return n;
  }
  function waveDone(){
    const c=rd.cfg;
    if(rd.n>=rd.total){win();return;}
    G.toast('Welle '+rd.n+' geschafft! Die nächste kommt in '+c.pause+' Sekunden.');G.SND.quest();
    rd.n++;rd.phase='pause';rd.t=c.pause;rd.beep=4;sig='';
  }

  /* ================= Start, Sieg, Niederlage ================= */
  /* 13.12. Mehrspieler (mods/mp.js): Die Runde läuft nur beim Gastgeber (Wellen sind seine Zombies). Ein Gast am Signalhorn fragt den Gastgeber.
     Geschafft: jeder Mitspieler bekommt die Belohnung der Welt (Münzen, XP, nächste Welt offen), auch wenn er sie schon einmal geschafft hat. */
  const mpGate=(n,a,o)=>{try{const m=G.shared.mp;return !!(m&&m.gate&&m.gate(n,a,o));}catch(e){return false;}};
  const mpRole=()=>{try{const m=G.shared.mp;return m&&m.online&&m.online()?m.role:null;}catch(e){return null;}};
  const mpWho=id=>{try{return G.shared.mp.nameOf(id);}catch(e){return'Ein Mitspieler';}};
  const mpSay=(n,x)=>{try{if(mpRole()==='host')G.shared.mp.syncEvent(n,x);}catch(e){}};
  {const ME=G.mpEvents=G.mpEvents||{};
    ME['defense:start']={allow:()=>cfgNow()&&!rd?true:'Der Gastgeber kann die Verteidigung gerade nicht starten.',
      fn:(x,i)=>{if(mpRole()==='guest'){if(i.late)return;hideInfo();G.banner('Verteidige das Lager!');G.toast((i.mine?'Die':mpWho(i.from)+' startet die')+' Verteidigung! Hilf mit, das Lager zu schützen.');hornSound();return;}start();}};
    ME['defense:won']={fn:(x,i)=>{if(mpRole()!=='guest')return;const c=ROUNDS[x.w];if(!c)return;const dd=D(),first=!dd.w[x.w],k=first?1:c.again,coins=Math.round(c.coins*k),xp=Math.round(c.xp*k*G.xpNeed());
      dd.won++;dd.w[x.w]=(dd.w[x.w]||0)+1;G.S[c.flag]=true;G.addCoins(coins);G.gainXp(xp);G.banner('Lager verteidigt!');
      G.toast('Lager verteidigt! Deine Belohnung: '+num(coins)+' Münzen und +'+fmt(xp)+' XP.');if(first)after(3,()=>G.toast('Welt '+(c.next+1)+' ist jetzt offen.'));G.save();}};
    ME['defense:lost']={fn:()=>{if(mpRole()==='guest')G.toast('Das Haus ist zerstört. Die Verteidigung ist verloren.');}};}
  function start(){
    const c=cfgNow();if(!c||rd||G.state==='menu')return false;
    if(mpGate('defense:start',[]))return true;
    if(G.fenceDown)G.setFence(false);
    broken=false;mine.length=0;hideInfo();
    rd={w:G.S.world,cfg:c,phase:'pause',n:1,total:c.waves,t:c.pause,beep:4,queue:[],size:0,group:2,gap:5,spawnT:0,waveT:0,side:Math.random()<.5?1:0,
      fence:c.fence*((G.shared.camp&&G.shared.camp.fenceHpMul)||1),fenceMax:c.fence*((G.shared.camp&&G.shared.camp.fenceHpMul)||1),house:c.house,houseMax:c.house,fell:false,mul:1,time:0,spawned:0,warnF:0,warnH:0,dmgF:0,dmgH:0,at:[0,0,0,0],atH:0,atNow:[0,0,0,0],atHNow:0};
    buildFlow();buildSpots(c);
    D().runs++;IT.x=IT.z=-999;sig='';
    G.banner('Verteidige das Lager!');
    G.toast('Die erste Welle kommt in '+c.pause+' Sekunden. Mach dich bereit!');
    hornSound();
    return true;
  }
  /* räumt die Runde ab: Wellen-Zombies verschwinden ohne Belohnung, der Zaun steht wieder */
  function endRound(){
    for(const z of mine)if(alive(z))vanish(z);
    mine.length=0;rd=null;sig='';armed=false;
    if(door)door.dead=true;
    if(G.fenceDown||broken){broken=false;sweep();G.setFence(false);}
    placeHorn();
  }
  function vanish(z){
    z.dying=.2;z.hp=0;z.noCorpse=true;if(z.home)z.home.count=Math.max(0,z.home.count-1);
    G.puff(z.x,z.y+1,z.z,[.3,.62,.22],6);
  }
  /* Steht der Zaun wieder, darf kein Zombie im Lager eingesperrt sein: gewöhnliche verschwinden, besondere Gegner stehen danach vor dem Tor */
  function sweep(){
    let k=0;
    for(const z of G.zombies){if(!alive(z)||!G.inLager(z.x,z.z))continue;
      const t=z.t||{};
      if(z.td||!(z.boss||z.kv||z.gob||t.flee||(t.size||1)>1.5)){vanish(z);continue;}
      z.x=G.GATE.x+3.5+k%2*1.5;z.z=(G.GATE.z0+G.GATE.z1)/2+(k%3-1)*1.4;z.kx=z.kz=0;k++;G.collide(z,.5,true);
      if(z.home){z.home.x=z.x;z.home.z=z.z;}z.wx=z.x;z.wz=z.z;}
  }
  function fenceFalls(){
    const c=rd.cfg;
    rd.fence=0;rd.fell=true;rd.mul=c.strong;rd.total=c.waves+c.extra;broken=true;sig='';
    /* Trümmer fliegen an allen Zaun-Stücken */
    for(const f of G.fenceBoxes){const len=Math.max(f.x1-f.x0,f.z1-f.z0),n=Math.max(2,Math.round(len/3));
      for(let i=0;i<=n;i++)G.puff(f.x0+(f.x1-f.x0)*i/n,1.2,f.z0+(f.z1-f.z0)*i/n,i%2?[.72,.55,.3]:[.5,.36,.2],5);}
    if(door)door.dead=false;
    G.setFence(true);buildFlow();                         // setFence baut auch die Wegsuche des Kerns neu, die Tür ist damit gleich mit drin
    G.banner('Der Zaun ist zerstört!');
    G.toast('Jetzt kommen '+c.extra+' Wellen mehr, und die Zombies sind '+strongTxt(c)+'. Beschütze das Haus!');
    G.noise(.9,.5,320);G.beep(70,.7,'sawtooth',.12,-30);setTimeout(()=>{G.noise(.5,.3,700);G.beep(52,.6,'sawtooth',.1,-14);},260);
  }
  function lose(){
    if(!rd)return false;
    const dd=D();dd.lost++;mpSay('defense:lost',{});
    G.puff(8,4.5,59,[.3,.3,.32],40);G.puff(8,2,59,[.8,.62,.36],30);
    endRound();
    G.banner('Das Haus ist zerstört. Verloren!');
    G.toast('Die Zombies sind weg, und der Zaun steht wieder.');
    after(3.1,()=>G.toast('Am Signalhorn kannst du es noch einmal versuchen.'));
    G.noise(1.1,.5,240);G.beep(196,.35,'sawtooth',.08,-90);setTimeout(()=>G.beep(131,.7,'sawtooth',.08,-60),300);
    G.save();
    return true;
  }
  function win(){
    if(!rd)return false;
    const c=rd.cfg,dd=D(),w=rd.w,first=!dd.w[w],k=first?1:c.again,coins=Math.round(c.coins*k),xp=Math.round(c.xp*k*G.xpNeed()),clean=!rd.fell,secs=Math.round(rd.time);
    dd.won++;dd.w[w]=(dd.w[w]||0)+1;if(clean)dd.clean++;if(!dd.best||secs<dd.best)dd.best=secs;
    G.S[c.flag]=true;mpSay('defense:won',{w});
    endRound();
    /* Münzen als Haufen im Lager */
    heaps=[];
    for(let i=0;i<HEAPS;i++){const a=i/HEAPS*6.2832,x=HEAP_AT[0]+Math.cos(a)*HEAP_R,z=HEAP_AT[1]+Math.sin(a)*HEAP_R;
      G.dropCoins(x,z,coins/HEAPS);G.puff(x,.5,z,[.96,.77,.19],6);
      let best=null,bd=1.21;for(const dr of G.drops){if(dr.it)continue;const q=hyp(dr.x-x,dr.z-z);if(q<bd){bd=q;best=dr;}}
      if(best&&heaps.indexOf(best)<0)heaps.push(best);}
    const lv=G.S.level;
    G.gainXp(xp);
    /* Der Kern zeigt gleich „Level …!“ und die Erfolge. Deshalb kommen die eigenen Meldungen der Reihe nach */
    G.banner('Lager verteidigt!');
    G.toast('Lager verteidigt! +'+fmt(xp)+' XP');
    after(.4,()=>G.banner('Lager verteidigt!'));
    after(2.3,()=>{if(G.S.level>lv)G.banner('Level '+G.S.level+'!');});
    after(3.2,()=>G.toast('Belohnung: '+num(coins)+' Münzen liegen im Lager, dazu +'+fmt(xp)+' XP.'));
    if(first)after(6.3,()=>G.toast('Welt '+(c.next+1)+' ist jetzt offen.'));
    for(let i=0;i<4;i++)setTimeout(()=>G.beep([392,523,659,784][i],i===3?.5:.14,'square',.06),i*130);
    G.save();
    return true;
  }
  /* Abbruch ohne Strafe (Weltwechsel) */
  function stop(){
    if(!rd)return false;
    endRound();
    return true;
  }

  /* ================= Töne ================= */
  function hornSound(){G.beep(147,.45,'sawtooth',.06,25);setTimeout(()=>G.beep(196,.9,'sawtooth',.07,-12),380);}
  function knock(x,z,house){
    if(G.time<knockT)return;knockT=G.time+.17;
    const v=clamp(1.1-hyp(x-P.x,z-P.z)/32,.12,1);
    G.noise(.07,.22*v,house?380:620);G.beep(house?82:104,.06,'square',.035*v,-30);
  }

  /* ================= Zombies lenken ================= */
  /* Der Kern bewegt jeden Zombie zum Spieler oder lässt ihn bummeln. Für Wellen-Zombies wird dieser Schritt ersetzt:
     Ausgangspunkt ist die Stelle von vor dem Schritt (in update gemerkt), dazu Rückstoß und der eigene Schritt zum Ziel.
     Ist der Spieler näher als 5 Blöcke, bleibt es beim Schritt des Kerns: Dann jagen und schlagen sie ihn. */
  HOOK.zombie.push((z,dt,sees,dist)=>{
    if(!z.td)return;
    try{
      if(!rd){vanish(z);return;}
      const hunt=G.state==='play'&&P.invis<=0;
      z.tdChase=hunt&&dist<(z.tdChase?CHASE_OFF:CHASE_ON);
      if(!z.tdChase&&z.tdx!==undefined){
        let nx=z.tdx+z.kx*dt,nz=z.tdz+z.kz*dt;
        const arrived=steer(nx,nz,z.tdOx,z.tdOz),q=arrived?nearest(nx,nz):9;
        let mx=tg[0]-nx,mz=tg[1]-nz;const md=hyp(mx,mz);
        z.walk=z.tdwalk;
        if(arrived?q>.45:md>.02){
          mx/=md;mz/=md;
          if(z.tdSide>0){z.tdSide-=dt;const a=1.25*z.tdDir,c=Math.cos(a),s=Math.sin(a),ax=mx*c-mz*s;mz=mx*s+mz*c;mx=ax;}   // hängt er fest, weicht er seitlich aus
          const sp=z.speed*MOD.zSpeed*(G.tileAt(nx,nz)==='W'?.5:1);
          nx+=mx*sp*dt;nz+=mz*sp*dt;z.walk+=dt*sp*2.6;
        }
        z.x=nx;z.z=nz;G.collide(z,.4,true);
        if(md>.02){let a=Math.atan2(mx,mz)-z.tdyaw;while(a>Math.PI)a-=6.2832;while(a<-Math.PI)a+=6.2832;z.yaw=z.tdyaw+clamp(a,-7*dt,7*dt);}else z.yaw=z.tdyaw;
      }
      /* Schaden an Zaun oder Haus */
      const ds=nearest(z.x,z.z),house=np[2]<0,on=ds<NEAR&&(house?rd.house>0:rd.fence>0);
      if(on){
        const dmg=rd.cfg.hit*z.t.dmg*(z.mul||1)*(NIGHT?MOD.zDmg:1)*dt;
        if(house){rd.house-=dmg;rd.dmgH+=dmg;rd.atH++;}else{rd.fence-=dmg;rd.dmgF+=dmg;rd.at[np[2]]++;}
        z.tdCd-=dt;
        if(z.tdCd<=0){z.tdCd=1.3*rnd(.85,1.15);if(!z.tdChase&&!(z.wind>0))z.wind=.35;
          G.puff(np[0],rnd(.8,1.7),np[1],house?[.8,.62,.36]:[.72,.55,.3],2);knock(np[0],np[1],house);}
      }
      /* Kommt er nicht voran, weicht er aus. Hilft das lange nicht, erscheint er neu */
      z.tdT+=dt;
      if(z.tdT>=1){z.tdT=0;const moved=hyp(z.x-z.tdpx,z.z-z.tdpz);z.tdpx=z.x;z.tdpz=z.z;
        if(!on&&!z.tdChase&&moved<.3){z.tdSide=.8;z.tdDir=Math.random()<.5?-1:1;z.tdStuck=ds>2.5?(z.tdStuck||0)+1:0;
          if(z.tdStuck>=14)replace(z);}
        else z.tdStuck=0;}
    }catch(e){console.error('Mod-Fehler',e);}
  });
  function replace(z){
    const list=spotsN.length&&(z.x<(G.LX||28)||!spotsE.length)?spotsN:spotsE;z.tdStuck=0;if(!list.length)return;
    const i=list[Math.floor(Math.random()*list.length)];if(blk[i])return;
    G.puff(z.x,z.y+1,z.z,[.3,.62,.22],6);z.x=i%GW+.5;z.z=Math.floor(i/GW)+.5;z.kx=z.kz=0;z.tdx=z.x;z.tdz=z.z;z.tdpx=z.x;z.tdpz=z.z;G.puff(z.x,.8,z.z,[.3,.62,.22],6);
  }

  /* ================= Ablauf ================= */
  HOOK.update.push(dt=>{
    if(G.state!=='play')return;
    for(let i=0;i<later.length;i++){const l=later[i];l[0]-=dt;if(l[0]<=0){later.splice(i--,1);l[1]();}}
    if(infoT>0){infoT-=dt;const c=cfgNow();if(infoT<=0||!c||hyp(P.x-c.horn[0],P.z-c.horn[1])>INFO_R)hideInfo();}
    if(heaps.length){let n=0;for(let i=0;i<heaps.length;i++)if(G.drops.indexOf(heaps[i])>=0)heaps[n++]=heaps[i];heaps.length=n;}
    if(!rd)return;
    if(G.S.world!==rd.w){stop();return;}
    rd.time+=dt;
    /* Wellen-Zombies: Besiegte austragen, Stand vor dem Schritt des Kerns merken */
    const zs=G.zombies;
    for(let i=mine.length-1;i>=0;i--){const z=mine[i];
      if(!alive(z)||zs.indexOf(z)<0){mine.splice(i,1);continue;}
      z.tdx=z.x;z.tdz=z.z;z.tdyaw=z.yaw;z.tdwalk=z.walk;z.wx=z.x;z.wz=z.z;z.wt=9;}
    /* Wege nur neu rechnen, wenn der Zaun fällt oder ein Hindernis (etwa ein Spawner) verschwindet oder zurückkommt */
    if(!flowOk||flowMode!==(G.fenceDown?1:0)||solidSig()!==flowSig)buildFlow();
    /* Zaun und Haus */
    if(!rd.fell){
      if(rd.fence<=0){fenceFalls();}
      else{const f=rd.fence/rd.fenceMax;
        if(rd.warnF<1&&f<=WARN[0]){rd.warnF=1;G.toast('Der Zaun hat nur noch die Hälfte seines Lebens!');G.SND.no();}
        else if(rd.warnF<2&&f<=WARN[1]){rd.warnF=2;G.toast('Der Zaun bricht gleich! Besiege die Zombies am Zaun.');G.SND.no();}}
    }
    if(rd.house<=0){rd.house=0;lose();return;}
    {const f=rd.house/rd.houseMax;
      if(rd.warnH<1&&f<=WARN[0]){rd.warnH=1;G.toast('Das Haus ist schon halb kaputt!');G.SND.no();}
      else if(rd.warnH<2&&f<=WARN[1]){rd.warnH=2;G.toast('Das Haus stürzt gleich ein! Besiege die Zombies am Haus.');G.SND.no();}}
    for(let i=0;i<4;i++){rd.atNow[i]=rd.at[i];rd.at[i]=0;}rd.atHNow=rd.atH;rd.atH=0;   // wie viele im letzten Schritt wo zugeschlagen haben (für die Tafel)
    if(rd.phase==='pause'){
      rd.t-=dt;
      const sec=Math.ceil(rd.t);if(sec<rd.beep&&sec>0){rd.beep=sec;G.beep(440,.08,'square',.04);}
      if(rd.t<=0)startWave();
    }else{
      rd.waveT+=dt;rd.spawnT-=dt;
      if(rd.queue.length&&rd.spawnT<=0)rd.spawnT=spawnGroup()?rd.gap:.5;   // kein Platz (44 Zombies): gleich nochmal versuchen
      if(!rd.queue.length&&!mine.length)waveDone();
    }
  });
  HOOK.reset.push(()=>{
    /* Der Kern leert beim Map-Reset die Zombie-Liste und den Boden. Die Runde bleibt: Wellen-Zombies und Belohnung zurücklegen */
    const zs=G.zombies;for(const z of mine)if(alive(z)&&zs.indexOf(z)<0)zs.push(z);
    const dr=G.drops;for(const h of heaps)if(dr.indexOf(h)<0)dr.push(h);
    flowOk=false;
  });
  HOOK.world.push(()=>{
    /* Weltwechsel bricht die Runde ab. Der Kern hat Zombies und Zaun schon zurückgesetzt */
    const was=!!rd;rd=null;mine.length=0;broken=false;heaps=[];flowOk=false;sig='';hideInfo();
    if(was)after(3.2,()=>G.toast('Die Verteidigung wurde abgebrochen.'));
  });
  HOOK.start.push(()=>{d=null;D();rd=null;mine.length=0;broken=false;heaps=[];later.length=0;flowOk=false;sig='';hideInfo();placeHorn();plate();});
  HOOK.death.push(()=>hideInfo());

  /* ================= Signalhorn ================= */
  const IT={id:'defense',x:-999,z:-999,r:3.4,txt:'',tt:'',use(){useHorn();}};
  function promptText(){IT.txt=armed?'Rechtsklick: Verteidigung starten':'Rechtsklick: Lager verteidigen';IT.tt=armed?'Antippen: Verteidigung starten':'Antippen: Lager verteidigen';}
  function placeHorn(){const c=cfgNow();if(c&&!rd){IT.x=c.horn[0];IT.z=c.horn[1];}else IT.x=IT.z=-999;promptText();}
  function useHorn(){
    const c=cfgNow();if(!c||rd)return false;
    if(!(G.S.level>=needLv(c)||G.S.test)){hideInfo();G.toast('Ab Level '+needLv(c)+' kannst du das Lager verteidigen.');G.SND.no();return false;}
    if(!armed){showInfo(c);return false;}
    if(G.time-infoAt<INFO_WAIT)return false;
    return start();
  }
  HOOK.interact.push(w=>{if(!ROUNDS[w])return[];IT.x=ROUNDS[w].horn[0];IT.z=ROUNDS[w].horn[1];promptText();return[IT];});
  HOOK.solids.push((add,w)=>{
    const c=ROUNDS[w];door=null;if(!c)return;
    add(c.horn[0]-.3,c.horn[1]-.3,c.horn[0]+.3,c.horn[1]+.3,2.2);
    door=add(DOOR.x0,DOOR.z0,DOOR.x1,DOOR.z1,3.6,{zOnly:true});door.dead=true;      // erst zu, wenn der Zaun fällt
  });
  const C={stone:hex('#8d9296'),stone2:hex('#74797d'),wood:hex('#7a4f2a'),wood2:hex('#5f3c1f'),horn:hex('#efe6cf'),horn2:hex('#d9cba6'),gold:hex('#f4c430'),dark:[.08,.06,.05],red:hex('#e0453c'),red2:hex('#b9352f')};
  function drawHorn(m,x,z){
    /* Das Horn liegt in Nord-Süd-Richtung: Vom Startplatz und vom Tor aus sieht man es von der Seite */
    const B=(x0,y0,z0,x1,y1,z1,c)=>m.box(null,x+x0,y0,z+z0,x+x1,y1,z+z1,c);
    B(-.5,0,-.5,.5,.16,.5,C.stone);B(-.36,.16,-.36,.36,.3,.36,C.stone2);               // Sockel
    B(-.13,.3,-.13,.13,1.5,.13,C.wood);B(-.12,1.42,-.42,.12,1.56,.42,C.wood2);          // Pfosten mit Auflage
    for(const sx of[-1,1]){B(sx*.115-.03,1.56,-.4,sx*.115+.03,1.76,-.33,C.wood2);B(sx*.19-.03,1.56,.26,sx*.19+.03,1.9,.33,C.wood2);}   // zwei Gabeln halten das Horn
    /* Horn: Mundstück im Norden, Trichter im Süden, leicht nach oben gebogen (H vergrößert es um den Auflagepunkt) */
    const H=(x0,y0,z0,x1,y1,z1,c)=>B(x0*1.25,1.56+(y0-1.56)*1.25,z0*1.25,x1*1.25,1.56+(y1-1.56)*1.25,z1*1.25,c);
    H(-.04,1.64,-.8,.04,1.72,-.62,C.gold);
    H(-.055,1.61,-.62,.055,1.74,-.38,C.horn);H(-.075,1.6,-.38,.075,1.79,-.12,C.horn2);
    H(-.1,1.62,-.12,.1,1.87,.14,C.horn);H(-.13,1.66,.14,.13,1.97,.4,C.horn2);H(-.165,1.72,.4,.165,2.09,.62,C.horn);
    H(-.225,1.66,.62,.225,2.17,.72,C.gold);H(-.15,1.75,.72,.15,2.08,.73,C.dark);
    H(-.085,1.59,-.42,.085,1.8,-.37,C.gold);H(-.115,1.61,.1,.115,1.89,.15,C.gold);
    /* Fahnenstange mit rotem Wimpel, damit man die Stelle von Weitem findet */
    B(.15,.3,-.045,.24,3.8,.045,C.wood2);B(.125,3.8,-.07,.265,3.92,.07,C.gold);
    B(.18,3.15,.045,.21,3.72,.8,C.red);B(.18,3.25,.8,.21,3.62,1.08,C.red);B(.18,3.35,1.08,.21,3.52,1.3,C.red2);
    B(.175,3.39,.045,.215,3.48,.8,C.gold);
  }
  /* Trümmer statt Zaun: Stümpfe, umgefallene Pfosten und Latten */
  function drawDebris(m){
    const sk=SKIN[G.S.fence]||SKIN[0],post=hex(sk[0]),rail=hex(sk[1]);
    const LX=G.LX||28;for(const L of[[0,52,LX,52],[LX,52,LX,68],[LX,72,LX,80]]){
      const len=hyp(L[2]-L[0],L[3]-L[1]),n=Math.max(1,Math.round(len/2)),ax=L[2]!==L[0];
      for(let i=0;i<=n;i++){const x=L[0]+(L[2]-L[0])*i/n,z=L[1]+(L[3]-L[1])*i/n,h=G.hash(x*3+1,z*7+2),g=G.hash(x*5+3,z*2+9);
        if(h<.72)m.box(null,x-.18,-.2,z-.18,x+.18,.14+.6*h,z+.18,post);
        else{const o=g<.5?.8:-.8;m.box(M.mul(M.tr(ax?x:x+o,.17,ax?z+o:z),M.ry(h*9)),-1.1,-.17,-.17,1.1,.17,.17,post);}
        if(i<n&&g>.25){const off=(g-.6)*2.6;m.box(M.mul(M.tr(x+(ax?1:off),.08,z+(ax?off:1)),M.ry(g*12)),-.85,-.07,-.14,.85,.07,.14,rail);}}}
  }
  HOOK.stat.push((m,w,world)=>{
    const c=ROUNDS[world];if(!c)return;
    drawHorn(m,c.horn[0],c.horn[1]);
    if(broken&&G.fenceDown)drawDebris(m);
  });

  /* ================= Zeichnen ================= */
  const lc=[0,0,0];
  /* Farbe, die trotz Nachtlicht so aussieht, wie sie gemeint ist (für die Balken) */
  function lit(c){const L=MOD.light;lc[0]=c[0]/Math.max(.3,L[0]);lc[1]=c[1]/Math.max(.3,L[1]);lc[2]=c[2]/Math.max(.3,L[2]);return lc;}
  const BAR_BG=[.04,.04,.04],BAR_OK=[.25,.72,.34],BAR_MID=[.96,.77,.19],BAR_LOW=[.9,.25,.22];
  function worldBar(dyn,x,y,z,w,f,camYaw){
    const m=M.mul(M.tr(x,y,z),M.ry(-camYaw)),h=w/2;f=clamp(f,0,1);
    dyn.box(m,-h-.06,-.06,-.02,h+.06,.3,.02,BAR_BG);
    if(f>0)dyn.box(m,-h,0,-.04,-h+w*f,.24,.04,lit(f>.5?BAR_OK:f>.25?BAR_MID:BAR_LOW));
  }
  /* Risse an den Hauswänden: [Seite (0 Norden, 1 Osten, 2 Süden, 3 Westen), Stelle 0..1, Höhe] */
  const CRACKS=[];
  for(let i=0;i<20;i++){const side=i%4,u=.07+.86*G.hash(i*3+1,i+7),y=.35+2.1*G.hash(i+11,i*5+2);if(side===2&&u>.34&&u<.66)continue;CRACKS.push([side,u,y]);}
  const MARK=[1,.85,.2],SMOKE=[[5.6,57.2],[10.4,60.8],[8,58.6]],SM_C=[.2,.2,.22],CRACK_C=[.1,.07,.05],POLE=[.3,.2,.12],FLAG1=[.09,.09,.11],FLAG2=[.6,.2,.8],FLAG_W=[.95,.95,.92],NOTCH=[.2,.13,.08];
  HOOK.render.push((dyn,dynT,camYaw)=>{
    const c=cfgNow();if(!c)return;
    const t=G.time;
    if(!rd){
      /* Zeichen über dem Horn, solange das Lager hier noch nie verteidigt wurde */
      if(!G.S[c.flag]){const r=.13,m=M.mul(M.tr(c.horn[0],4.35+.08*Math.sin(t*3),c.horn[1]),M.mul(M.ry(t*2),M.rz(.785)));dyn.box(m,-r,-r,-r,r,r,r,lit(MARK));}
      return;
    }
    /* Wellen-Zombies tragen eine Fahne auf dem Rücken, die über den Kopf ragt: schwarz, die starken lila */
    for(const z of mine){if(!alive(z))continue;const s=z.grow*(z.t.size||1),b=M.mul(M.tr(z.x,z.y,z.z),M.ry(z.yaw));
      dyn.box(b,-.03*s,1*s,-.24*s,.03*s,3.3*s,-.18*s,POLE);dyn.box(b,.03*s,2.8*s,-.225*s,.56*s,3.26*s,-.195*s,z.mul>1?FLAG2:FLAG1);
      dyn.box(b,.2*s,2.94*s,-.232*s,.38*s,3.12*s,-.188*s,FLAG_W);}
    /* Lebensbalken des Zauns über dem Tor, Kerben im Zaun */
    if(!rd.fell){
      worldBar(dyn,G.GATE.x,4.3,(G.GATE.z0+G.GATE.z1)/2,4,rd.fence/rd.fenceMax,camYaw);
      const n=Math.floor((1-rd.fence/rd.fenceMax)*36);
      const LX=G.LX||28;for(let i=0;i<n;i++){const u=G.hash(i+2,i*9+4)*(LX+24),y=G.hash(i*7+3,i+1)<.5?.66:1.56,w=.1+.12*G.hash(i,i+5);
        if(u<LX)dyn.box(null,u-w,y,51.9,u+w,y+.36,52.1,NOTCH);
        else{const zz=u<LX+16?52+(u-LX):72+(u-LX-16);dyn.box(null,LX-.1,y,zz-w,LX+.1,y+.36,zz+w,NOTCH);}}
    }
    /* Haus: Balken über dem Dach, Risse und Rauch */
    const hf=rd.house/rd.houseMax;
    if(rd.fell||hf<1)worldBar(dyn,8,6.1,59,5,hf,camYaw);
    if(hf<1){
      const n=Math.min(CRACKS.length,Math.ceil(CRACKS.length*(1-hf)));
      for(let i=0;i<n;i++){const k=CRACKS[i],ns=k[0]%2===0,a=ns?3+10*k[1]:55+8*k[1],f=k[0]===0?54.985:k[0]===1?13.015:k[0]===2?63.015:2.985;
        for(let j=0;j<3;j++){const o=a+(j===1?.09:j===2?-.03:-.06),y=k[2]+j*.3;
          if(ns)dyn.box(null,o-.04,y,f-.02,o+.04,y+.34,f+.02,CRACK_C);else dyn.box(null,f-.02,y,o-.04,f+.02,y+.34,o+.04,CRACK_C);}}
      const cols=hf<.25?3:hf<.5?2:hf<.8?1:0;
      for(let ci=0;ci<cols;ci++)for(let j=0;j<6;j++){const u=(t*.28+j/6+ci*.37)%1,s=.28+.62*u,x=SMOKE[ci][0]+Math.sin(t*.8+j*2+ci)*.5*u+u*.8,z=SMOKE[ci][1]+Math.cos(t*.6+j)*.3*u,y=4.9+u*5.5;
        dynT.box(null,x-s,y-s,z-s,x+s,y+s,z+s,SM_C,.6*(1-u)*Math.min(1,u*8));}
    }
  });

  /* ================= Tafeln ================= */
  /* Die Wellen-Tafel (#tdPlate) liegt rechts unter den Aufgaben. Oben in der Mitte sind die Tafeln von Events und Mini-Boss.
     Die Erklärung (#tdInfo) erscheint wie die Tafel des Zauberers oben in der Mitte und rutscht unter alles, was dort schon steht. */
  G.css('#tdPlate{position:absolute;z-index:-1;right:10px;top:230px;width:min(300px,42vw);padding:7px 12px 9px;font-size:15px;border-left:5px solid var(--gold)}'+   // z-index: wie die Aufgaben unter Bannern und Schadenszahlen

    '#tdPlate h3{margin:0 0 2px;font:400 12px var(--f-display);color:var(--gold);letter-spacing:.04em}'+
    '#tdPlate .tw{white-space:nowrap}'+
    '#tdPlate .tb{position:relative;height:18px;margin-top:5px;background:#17100a;border:2px solid #000}'+
    '#tdPlate .tb i{position:absolute;inset:0 auto 0 0;width:100%;background:#3fae52}'+
    '#tdPlate .tb.mid i{background:#d39f17}#tdPlate .tb.low i{background:var(--heart)}'+
    '#tdPlate .tb span{position:absolute;inset:0;display:grid;place-items:center;font-size:13px;line-height:1;text-shadow:0 1px 0 #000;white-space:nowrap}'+
    '#tdPlate .tb.gone span{color:#ff8a80}'+
    '#tdPlate .ta{margin-top:5px;font-size:13px;color:var(--muted)}#tdPlate .ta.hot{color:#ff8a80}'+
    'body.touch #tdPlate{right:4px;top:112px;width:min(230px,36vw);padding:2px 7px 3px;font-size:11px;line-height:1.25;border-left-width:4px}'+
    'body.touch #tdPlate h3{display:none}'+
    'body.touch #tdPlate .tbs{display:flex;gap:4px}'+
    'body.touch #tdPlate .tb{flex:1;height:12px;margin-top:1px;border-width:1px}'+
    'body.touch #tdPlate .tb span{font-size:9px}'+
    'body.touch #tdPlate .ta{margin-top:1px;font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
    '#tdInfo{position:absolute;left:50%;top:146px;transform:translateX(-50%);width:max-content;max-width:min(600px,64vw);padding:10px 16px;font-size:16px;line-height:1.35;text-align:center;border-color:var(--gold);z-index:6}'+
    '#tdInfo b{display:block;font:700 15px var(--f-display);color:var(--gold);margin-bottom:4px}'+
    '#tdInfo small{display:block;font-size:14px;color:var(--gold);margin-top:6px}'+
    'body.touch #tdInfo{top:98px;max-width:54vw;font-size:12px;padding:5px 10px}body.touch #tdInfo b{font-size:11px;margin-bottom:2px}body.touch #tdInfo small{font-size:11px;margin-top:3px}');
  const plateEl=G.hud('<div id="tdPlate" class="plate" hidden><h3>Lager verteidigen</h3><div class="tw"></div><div class="tbs"><div class="tb"><i></i><span></span></div><div class="tb"><i></i><span></span></div></div><div class="ta"></div></div>');
  const elW=plateEl.querySelector('.tw'),elBars=plateEl.querySelectorAll('.tb'),elA=plateEl.querySelector('.ta');
  const infoEl=G.hud('<div id="tdInfo" class="plate" hidden></div>');
  const cls=f=>f>.5?'tb':f>.25?'tb mid':'tb low';
  function setBar(el,f,txt,gone){const c=gone?'tb gone':cls(f);if(el.className!==c)el.className=c;el.firstChild.style.width=(clamp(f,0,1)*100)+'%';el.lastChild.textContent=txt;}
  function plate(){
    if(!rd){if(sig!=='-'){sig='-';plateEl.hidden=true;}return;}
    const tc=G.touch,left=rd.queue.length+mine.length,sec=Math.max(0,Math.ceil(rd.t));
    const w=rd.phase==='pause'?(tc?'Welle '+rd.n+'/'+rd.total+' in '+sec+' s':'Welle '+rd.n+' von '+rd.total+' kommt in '+sec+' s')
      :(tc?'Welle '+rd.n+'/'+rd.total+' · noch '+left:'Welle '+rd.n+' von '+rd.total+' · noch '+left+(left===1?' Zombie':' Zombies'));
    const fh=Math.max(0,Math.ceil(rd.fence)),hh=Math.max(0,Math.ceil(rd.house));
    const ft=rd.fell?'Zaun zerstört':tc?'Zaun '+num(fh):'Zaun '+num(fh)+' / '+num(rd.fenceMax),ht=tc?'Haus '+num(hh):'Haus '+num(hh)+' / '+num(rd.houseMax);
    /* Wo wird gerade angegriffen? */
    let a='',hot=false;
    if(rd.phase==='pause')a=rd.fell?'Der Zaun ist weg. Beschütze das Haus!':'Sie kommen von Norden und Osten.';
    else if(rd.fell){const n=rd.atHNow;hot=n>0;a=n?(n===1?'1 Zombie schlägt aufs Haus!':n+' Zombies schlagen aufs Haus!'):'Sie laufen zum Haus. Halte sie auf!';}
    else{const at=rd.atNow,g={};let any=0;for(let i=0;i<4;i++)if(at[i]){g[SIDES[i]]=(g[SIDES[i]]||0)+at[i];any+=at[i];}
      if(any){hot=true;a='Am Zaun: '+Object.keys(g).map(k=>k+' '+g[k]).join(' · ');}
      else{let n=0,e=0;for(const z of mine)if(z.x<(G.LX||28))n++;else e++;a=n+e?'Sie kommen: '+(n?'Norden '+n:'')+(n&&e?' · ':'')+(e?'Osten '+e:''):'Gleich kommen die nächsten.';}}
    const s=tc+'|'+w+'|'+ft+'|'+ht+'|'+a+'|'+hot;
    if(s!==sig){sig=s;plateEl.hidden=false;elW.textContent=w;
      setBar(elBars[0],rd.fence/rd.fenceMax,ft,rd.fell);setBar(elBars[1],rd.house/rd.houseMax,ht,false);
      elA.textContent=a;const ac=hot?'ta hot':'ta';if(elA.className!==ac)elA.className=ac;}
    /* direkt unter die Aufgaben-Tafel, egal wie hoch sie gerade ist */
    const q=G.$('quest'),top=q?Math.round(q.getBoundingClientRect().bottom+(tc?4:8)):-1;
    if(top>0&&top!==plateTop){plateTop=top;plateEl.style.top=top+'px';}
  }
  function showInfo(c){
    const first=!D().w[G.S.world],k=first?1:c.again,tc=G.touch;
    const body=tc?'Zombies greifen in '+c.waves+' Wellen an. Zaun und Haus haben Leben. Fällt der Zaun, kommen '+c.extra+' stärkere Wellen dazu. Ist das Haus kaputt, hast du verloren.'
      :'In '+c.waves+' Wellen greifen Zombies das Lager an. Sie kommen von Norden und Osten. Zaun und Haus haben Leben. Fällt der Zaun, kommen '+c.extra+' stärkere Wellen dazu. Ist das Haus kaputt, hast du verloren.';
    const best=D().best,prize='Belohnung: '+num(c.coins*k)+' Münzen und viel XP.'+(first?' Danach ist Welt '+(c.next+1)+' offen.':best>0?' Deine beste Zeit: '+Math.floor(best/60)+':'+String(best%60).padStart(2,'0')+'.':'');
    infoEl.innerHTML='<b>Lager verteidigen</b>'+G.esc(body)+' '+G.esc(prize)+'<small>'+(tc?'Nochmal antippen zum Starten.':'Nochmal benutzen zum Starten.')+'</small>';
    infoEl.hidden=false;armed=true;infoT=INFO_T;infoAt=G.time;infoTop=-1;placeInfo();promptText();
    G.beep(196,.25,'triangle',.05,60);
  }
  function hideInfo(){if(!infoEl.hidden)infoEl.hidden=true;infoT=0;if(armed){armed=false;promptText();}}
  /* Steht oben in der Mitte schon eine andere Tafel (Zauberer, Event, Mini-Boss), rutscht die Erklärung darunter */
  function placeInfo(){
    if(infoEl.hidden)return;
    let top=0;
    for(const id of['wiz','evPlate','bossBar']){const e=G.$(id);if(!e||e.hidden)continue;const r=e.getBoundingClientRect();if(r.height>1)top=Math.max(top,r.bottom+6);}
    const base=G.touch?98:146;top=top>base?Math.round(top):0;
    if(top!==infoTop){infoTop=top;infoEl.style.top=top?top+'px':'';}
  }
  HOOK.hud.push(()=>{plate();placeInfo();});

  /* ================= Erfolge ================= */
  if(G.achDef){
    G.achDef('td3','Lagerwächter','Verteidige das Lager in Welt 3 gegen alle Zombie-Wellen',()=>D().w[2]>0,5);
    G.achDef('td3zaun','Unzerstörbar','Verteidige das Lager, ohne dass der Zaun fällt',()=>D().clean>0,3);
  }

  /* ================= Schalter für Tests und andere Mods ================= */
  G.shared.defense={
    ROUNDS,MAXZ,HOUSE,
    get active(){return!!rd;},
    get phase(){return rd?rd.phase:'idle';},              // 'idle', 'pause' oder 'wave'
    get wave(){return rd?rd.n:0;},get waves(){return rd?rd.total:0;},
    get left(){return rd?rd.queue.length+mine.length:0;}, // Zombies, die in dieser Welle noch zu besiegen sind
    get queue(){return rd?rd.queue:[];},                  // warten noch auf ihren Auftritt
    get zombies(){return mine;},                          // lebende Wellen-Zombies
    get pauseT(){return rd&&rd.phase==='pause'?rd.t:0;},set pauseT(v){if(rd&&rd.phase==='pause')rd.t=+v||0;},
    get fenceHp(){return rd?rd.fence:0;},set fenceHp(v){if(rd&&!rd.fell)rd.fence=Math.max(0,+v||0);},
    get houseHp(){return rd?rd.house:0;},set houseHp(v){if(rd)rd.house=Math.max(0,+v||0);},
    get fenceMax(){return rd?rd.fenceMax:0;},get houseMax(){return rd?rd.houseMax:0;},
    get fenceFell(){return!!(rd&&rd.fell);},get mul(){return rd?rd.mul:1;},
    get time(){return rd?rd.time:0;},get round(){return rd;},
    get armed(){return armed;},get info(){return!infoEl.hidden;},get horn(){return IT;},get door(){return door;},
    get spots(){return{n:spotsN.slice(),e:spotsE.slice()};},get heaps(){return heaps;},get data(){return D();},
    costAt(x,z){return flowOk?cost[clamp(Math.floor(z),0,GH-1)*GW+clamp(Math.floor(x),0,GW-1)]:-1;},
    use(){return useHorn();},                             // wie ein Klick aufs Horn (mit Level-Prüfung und Erklärung)
    start(){return start();},                             // startet sofort, ohne Level-Prüfung. Falsch, wenn es hier keine Verteidigung gibt
    stop(){return stop();},                               // bricht ohne Strafe ab
    skip(){if(rd&&rd.phase==='pause'){rd.t=0;return true;}return false;},   // Pause überspringen
    plan(n){const c=cfgNow();return c?makeQueue(c,n):[];},                  // Zombie-Typen von Welle n (gemischt)
    spawn(key,x,z){return rd&&G.ZT[key]?spawnOne(key,x,z):null;},           // setzt in einer laufenden Runde einen Wellen-Zombie
    win(){return win();},lose(){return lose();}
  };
});
