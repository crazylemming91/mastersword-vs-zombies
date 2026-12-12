/* Mieper-Update (9.12., Erfindung von teejay, Wünsche Abschnitt 6).
   - Mieper: kleiner, runder, blauer Zombie mit Zündschnur-Antenne (eigenes Aussehen). Er sieht dich ab 15 Blöcken und läuft zu dir,
     ab 10 Blöcken piepst er 3-mal „miep“ und blinkt rot, ab 3 Blöcken zündet er: roter Ring am Boden, dann Explosion.
     Leben: doppelt so viel wie die Zombies der Welt (stärkste normale Spawner-Sorte der Welt, Beispiel des Erfinders: Welt 2 = 800).
   - Schaden in Prozent vom MAXIMALEN Leben, nach Mieper-Rüstungsteilen. Explosionen kurz nacheinander (CFG.combo Sekunden) zählen
     „zusammen“: die k-te Explosion bringt den Gesamtschaden auf den k-ten Wert der Tabelle.
   - 3 blaue Mieper-Spawner pro Hauptwelt (Welt 1 bis 9), weit weg vom Lager. Sie sind echte Kern-Spawner (G.spawners): Schwert, Pfeile,
     Karte, Spawner-Zähler und Mehrspieler-Abgleich gehen wie bei allen Spawnern. Die Mieper selbst setzt dieser Mod (der Kern spawnt dort nichts).
   - Sind alle 3 zerstört, kommt der Riesen-Mieper (Leben 4-mal so viel wie die Zombies der Welt). Er explodiert, verschwindet aber nicht.
     Phase 1: ruft alle 30 s 3 Mieper. Phase 2 (ab halbem Leben, Vorschlag): alle 10 s 3 Mieper und alle 50 s ein Sprung auf dich (+5 %).
   - Belohnungen: Sieg über den Riesen-Mieper +50 % der Münzen, die du gerade hast. 3 Riesen-Mieper hintereinander ohne zu sterben: 100 Mio.
     Beide gehen immer ganz an der Münz-Tasche vorbei (Entscheidung des Vaters). Altes „Mieper-Guthaben“ kann man im Shop abholen.
   - Mieper-Rüstung: Helm, Brustplatte, Hose, Stiefel sind Material 7 „Mieper“ im Kern (AMATS, so stark wie Diamant, 150.000 pro Teil).
     Das Halsband ist neu und gehört diesem Mod (G.data('mieper').collar): es zählt als 5. Teil gegen Mieper, gegen normale Zombies gibt es nichts extra.
   - Mehrspieler: Der Gastgeber rechnet Mieper und Riesen-Mieper. Ringe und Explosionen gehen über G.shared.mp.send('mieper',…) an die Gäste.
     Jeder Spieler rechnet seinen eigenen Schaden (eigene Rüstung, eigene „zusammen“-Zählung).
   Test-Schalter und Schnittstelle: G.shared.mieper (am Dateiende). */
MVZ.mod('mieper',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const T=1/0;   // „tot“
  const CFG={
    see:15,beep:10,boom:3,             // Erfinder
    fuse:1.2,radius:4.5,                // Vorschlag: Zündzeit und Explosions-Radius (fair: man kann aus dem Ring laufen)
    combo:2,                            // Vorschlag (Auftrag): Explosionen innerhalb 2 s zählen zusammen
    hpMul:2,giantHpMul:4,               // Erfinder
    spEvery:8,spMax:2,maxMieper:14,     // Vorschlag: pro Spawner alle 8 s ein Mieper, höchstens 2 gleichzeitig; höchstens 14 Mieper insgesamt
    spHp:300,                           // wie die anderen Spawner
    speed:3,                            // Vorschlag
    giant:{near:5,radius:7,fuse:1.6,cd:6,size:2.6,speed:2.2,
      call1:30,call2:10,callN:3,jump:50,jumpFirst:6,jumpWarn:1.6,jumpBonus:5,phase2:.5,delay:2.5},
    armorPrice:150000,                  // Erfinder: 150.000 pro Teil (gilt auch fürs Halsband)
    giantCoins:.5,streakN:3,streakCoins:100e6,
  };
  /* Schaden in % vom maximalen Leben. Index = Anzahl Mieper-Rüstungsteile (0 bis 5). Eintrag k-1 = k Explosionen zusammen. T = tot. */
  const TABLE=[
    [50,75,T],                                   // Erfinder
    [44.5,69.6,96.9,T],                          // Erfinder
    [39.5,58.9,89.7,98.3,T],                     // Erfinder
    [30.6,49.6,66.2,91.4,99.8,T],                // Erfinder (91,4 war unsicher)
    [22,40,55,72,88,97,T],                       // Vorschlag: fehlte, liegt zwischen 3 und 5 Teilen
    [15,30,45,60,75,90,99,T]];                   // Erfinder (1 bis 7), 8 zusammen = tot ist Vorschlag
  const GIANT=[T,75,50,25,15,10];                // Riesen-Mieper, Erfinder
  const PIECES=['Helm','Halsband','Brustplatte','Hose','Stiefel'];

  /* ---------- Typen ---------- */
  G.ZT.MIEP={k:'MIEP',name:'Mieper',hp:100,dmg:0,roll:1,coins:8,xp:25,speed:CFG.speed,size:.8,mieper:1,draw:drawM};
  G.ZT.MPR={k:'MPR',name:'Riesen-Mieper',hp:100,dmg:0,roll:1,coins:400,xp:1500,speed:CFG.giant.speed,size:CFG.giant.size,mieper:2,draw:drawM};
  G.ZCOLS.MIEP={leg:[.2,.26,.4],arm:[.36,.5,.78],body:[.36,.5,.78],head:[.36,.5,.78]};
  G.ZCOLS.MPR={leg:[.14,.18,.3],arm:[.24,.33,.58],body:[.24,.33,.58],head:[.24,.33,.58]};
  G.ZFACES.MIEP=G.ZFACES.MPR=()=>{};

  const data=()=>G.data('mieper',{collar:0,giantKills:0,streak:0,bestStreak:0,streakWins:0,bank:0,hints:{},booms:0});
  const sh=()=>G.shared.mp;
  const isHost=()=>{const m=sh();return !m||m.role!=='guest'||!(G.NET&&G.NET.guest);};
  const isMain=()=>{const W=G.W;if(!W)return false;return (G.S.world<6||!!W.main)&&!W.uw&&!W.abyss&&!W.noLager&&!W.dungeon&&W.dungeon!==0;};
  const hint=(k,t)=>{const d=data();if(d.hints[k])return;d.hints[k]=1;G.toast(t);};
  const mieperT=()=>{const i=G.AMATS.findIndex(m=>m[0]==='Mieper');return i+1;};

  /* ---------- Rüstung ---------- */
  function pieces(){let n=0;const t=mieperT();if(t>0)for(let s=0;s<4;s++)if(G.S.armor[s]===t)n++;if(data().collar===2)n++;return n;}
  const pctTxt=v=>v===T?'tot':String(v).replace('.',',')+' %';

  /* ---------- Welt-Bezug ---------- */
  let REF=100;   // Leben der Zombies dieser Welt
  function calcRef(){let r=0;for(const s of G.spawners){if(s.msp||s.once||!s.type)continue;if((s.type.size||1)>=2)continue;r=Math.max(r,s.type.hp||0);}return r>0?r:100;}

  /* ---------- Spawner-Plätze: weit weg vom Lager, zu Fuß erreichbar ---------- */
  let SP=[],round={giant:null,state:'none',t:0,last:null};
  function place(mg,cl){mg=mg===undefined?3:mg;cl=cl===undefined?2:cl;
    const WX=G.WX,WZ=G.WZ,N=WX*WZ,solid=new Uint8Array(N),near=new Uint8Array(N);
    for(const s of G.solids){if(s.dead||s.zOnly)continue;
      const x0=Math.max(0,Math.floor(s.x0)),x1=Math.min(WX-1,Math.floor(s.x1)),z0=Math.max(0,Math.floor(s.z0)),z1=Math.min(WZ-1,Math.floor(s.z1));
      for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++)solid[z*WX+x]=1;
      const m=mg,a0=Math.max(0,x0-m),a1=Math.min(WX-1,x1+m),b0=Math.max(0,z0-m),b1=Math.min(WZ-1,z1+m);
      for(let z=b0;z<=b1;z++)for(let x=a0;x<=a1;x++)near[z*WX+x]=1;}
    const gr=new Float32Array(N),ok=new Uint8Array(N);
    for(let z=0;z<WZ;z++)for(let x=0;x<WX;x++){const i=z*WX+x,cx=x+.5,cz=z+.5,t=G.tileAt(cx,cz);gr[i]=G.groundAt(cx,cz);ok[i]=t!=='W'&&!solid[i]&&gr[i]>-.5?1:0;}
    const dist=new Int32Array(N).fill(-1),q=new Int32Array(N);let h=0,tl=0;
    const sx=Math.min(WX-1,Math.floor(G.GATE.x+1.5)),sz=70;let st=sz*WX+sx;
    if(!ok[st]){for(let r=1;r<8&&!ok[st];r++)for(let dz=-r;dz<=r&&!ok[st];dz++)for(let dx=-r;dx<=r;dx++){const x=sx+dx,z=sz+dz;if(x>=0&&z>=0&&x<WX&&z<WZ&&ok[z*WX+x]){st=z*WX+x;break;}}}
    if(ok[st]){dist[st]=0;q[tl++]=st;}
    while(h<tl){const i=q[h++],x=i%WX,z=(i-x)/WX;
      for(let k=0;k<4;k++){const nx=x+(k===0?1:k===1?-1:0),nz=z+(k===2?1:k===3?-1:0);if(nx<0||nz<0||nx>=WX||nz>=WZ)continue;const j=nz*WX+nx;
        if(!ok[j]||dist[j]>=0||Math.abs(gr[j]-gr[i])>1.05)continue;dist[j]=dist[i]+1;q[tl++]=j;}}
    const other=G.spawners.filter(s=>!s.msp),por=(G.W.portals||[]);
    const cand=[];
    for(let z=4;z<WZ-4;z++)for(let x=4;x<WX-4;x++){const i=z*WX+x;if(dist[i]<0||near[i])continue;const cx=x+.5,cz=z+.5;
      if(G.tileAt(cx,cz)!=='G'||Math.abs(gr[i])>.01||G.inLager(cx,cz)||Math.hypot(cx-G.GATE.x,cz-70)<40||(cx<G.LX+8&&cz>44)||(G.onPath&&G.onPath(cx,cz,1)))continue;
      let good=true;for(let dz=-cl;dz<=cl&&good;dz++)for(let dx=-cl;dx<=cl;dx++){const j=(z+dz)*WX+x+dx;if(!ok[j]||Math.abs(gr[j])>.01||G.tileAt(cx+dx,cz+dz)!=='G'){good=false;break;}}
      if(!good)continue;
      if(other.some(s=>Math.hypot(s.x-cx,s.z-cz)<7)||por.some(p=>Math.hypot(p.x-cx,p.z-cz)<8))continue;
      cand.push([dist[i],cx,cz]);}
    cand.sort((a,b)=>b[0]-a[0]||a[1]-b[1]||a[2]-b[2]);
    const out=[];
    for(const minD of[30,20,12,6]){for(const c of cand){if(out.length>=3)break;if(out.some(o=>Math.hypot(o[1]-c[1],o[2]-c[2])<minD))continue;out.push(c);}if(out.length>=3)break;}
    return out.map(c=>({x:c[1],z:c[2],walk:c[0]}));
  }
  function buildSpawners(){
    SP=[];round={giant:null,state:'none',t:0,last:null};
    if(!isMain())return;
    REF=calcRef();
    let spots=[];try{spots=place();if(spots.length<3)spots=place(1,1);}catch(e){console.error('Mod-Fehler',e);}
    for(const p of spots){const r=.8;
      const sp={x:p.x,z:p.z,type:G.ZT.MIEP,hp:CFG.spHp,max:CFG.spHp,big:false,r,once:true,spent:true,dead:false,t:999,count:999,flash:0,msp:true,walk:p.walk,
        col:[.42,.6,1],mc:'#2f6bff',gem:pu=>[.25,.5+.25*pu,1],sT:2+SP.length*1.5,home:null,wasDead:false};
      sp.home={x:sp.x,z:sp.z,count:0,free:true,msp:sp};
      sp.solid={x0:p.x-r,z0:p.z-r,x1:p.x+r,z1:p.z+r,top:1.7,sp};
      G.solids.push(sp.solid);G.spawners.push(sp);SP.push(sp);}
    if(SP.length)G.refresh();
  }
  HOOK.world.push(()=>{try{buildSpawners();}catch(e){console.error('Mod-Fehler',e);}rings.length=0;waves.length=0;});
  HOOK.reset.push(()=>{for(const s of SP){s.spent=true;s.count=999;s.t=999;s.wasDead=false;s.sT=3;}round={giant:null,state:'none',t:0,last:null};});

  /* ---------- Mieper setzen ---------- */
  const mul=k=>(k==='MPR'?CFG.giantHpMul:CFG.hpMul)*REF/100;
  const alive=z=>z&&!z.dead&&!(z.dying>0);
  const count=()=>{let n=0;for(const z of G.zombies)if(alive(z)&&z.t.k==='MIEP')n++;return n;};
  function spawnMieper(x,z,home,extra){
    if(count()>=CFG.maxMieper||G.zombies.length>=38)return null;
    const zo=G.spawnFree('MIEP',x,z,mul('MIEP'),Object.assign({aggro:false,noCorpse:true,home:home||{x,z,count:1,free:true}},extra||{}));
    zo.atkCd=99;G.puff(x,.6,z,[.35,.55,1],8);return zo;}
  function spawnGiant(x,z){
    const g=G.spawnFree('MPR',x,z,mul('MPR'),{aggro:true,gS:4,gJ:0,gCd:2,gPh:1,noCorpse:true,mBig:true});
    g.atkCd=99;round.giant=g;round.state='alive';
    G.puff(x,2,z,[.3,.5,1],40);G.puff(x,1,z,[1,.4,.2],20);G.beep(110,.8,'sawtooth',.08,-50);
    G.banner('Der Riesen-Mieper kommt!');
    hint('giant','Der Riesen-Mieper explodiert immer wieder, verschwindet aber nicht. Lauf aus dem roten Ring!');
    return g;}

  /* ---------- Ringe, Wellen, Töne ---------- */
  const rings=[],waves=[];
  function addRing(x,z,r,dur,nid,jump){rings.push({x,z,r,dur,t:dur,nid:nid||0});}
  function send(m){try{const mp=sh();if(mp&&mp.role==='host')mp.send('mieper',m);}catch(e){}}
  let miepQ=[];
  function miep(vol){for(let i=0;i<3;i++)miepQ.push({t:G.time+i*.24,v:vol});}
  function tick(){G.beep(2300,.03,'square',.03);}
  function boomFx(x,z,r,big){
    G.puff(x,1,z,[1,.55,.15],big?40:22);G.puff(x,1.4,z,[.35,.55,1],big?30:14);G.puff(x,.5,z,[.3,.3,.32],big?20:10);
    waves.push({x,z,r,t:0,dur:.45});
    const d=Math.hypot(P.x-x,P.z-z),v=Math.max(.25,1-d/40);
    G.noise(big?.8:.5,.24*v,big?500:800);G.beep(big?55:80,big?.7:.45,'sawtooth',.08*v,-30);
    try{const f=G.shared.feel;if(f&&f.kick&&d<r+8)f.kick(Math.min(1,(big?1:.6)*(1-d/(r+8))));}catch(e){}
  }

  /* ---------- Schaden am eigenen Spieler ---------- */
  const C={n:0,last:-99};   // „zusammen“-Zählung
  function hitMe(kind,bonus){
    const S=G.S;if(G.state!=='play'||S.hp<=0)return 0;
    if(P.protect>0||P.inv>0){G.floatText(P.x,P.y+2.2,P.z,'Ausgewichen!','gain');return 0;}
    const n=pieces(),mx=G.maxHp();let pct,label;
    if(kind==='g'){pct=GIANT[n];if(pct!==T)pct+=bonus||0;label=pct===T?'tot':pctTxt(pct);}
    else{
      const now=G.time;C.n=now-C.last<=CFG.combo?C.n+1:1;C.last=now;
      const tab=TABLE[n],cur=C.n<=tab.length?tab[C.n-1]:T,prev=C.n>=2?(C.n-1<=tab.length?tab[C.n-2]:T):0;
      pct=cur===T?T:cur-prev;label=(C.n>1?C.n+' zusammen: ':'')+pctTxt(cur);
      if(cur!==T)pct=(Math.round(mx*cur/100)-Math.round(mx*prev/100))/mx*100;}   // so ergibt die Summe genau den Tabellenwert
    const d=pct===T?S.hp+(S.bonus||0)+1:Math.max(1,Math.round(mx*pct/100));
    data().booms++;
    G.floatText(P.x,P.y+2.3,P.z,'Mieper! '+label,'dmg');
    const r=G.damagePlayer(d,true,{x:P.x,z:P.z,mieper:kind==='g'?2:1});
    if(n<5)hint('armor','Mieper-Explosionen tun weh! Mieper-Rüstung im Shop (Rüstung) schützt dich. Mehrere Explosionen kurz nacheinander zählen zusammen.');
    return r;}

  /* ---------- Explosion (Gastgeber oder allein) ---------- */
  function boom(x,z,r,kind,bonus){
    boomFx(x,z,r,kind==='g');
    if(Math.hypot(P.x-x,P.z-z)<=r)hitMe(kind,bonus);
    send({ty:'boom',x:+x.toFixed(2),z:+z.toFixed(2),r,k:kind,b:bonus||0});}
  G.mpChans=G.mpChans||{};
  G.mpChans.mieper=(m)=>{if(!m)return;
    if(m.ty==='ring'){addRing(m.x,m.z,m.r,m.d,m.n);
      try{const z=sh().byNid.get(m.n);if(z){if(m.j){z.jT=z.jDur=m.d;z.jSX=z.x;z.jSZ=z.z;}else z.mF=m.d;}}catch(e){}
      if(Math.hypot(P.x-m.x,P.z-m.z)<m.r+6)tick();}
    else if(m.ty==='boom'){boomFx(m.x,m.z,m.r,m.k==='g');if(Math.hypot(P.x-m.x,P.z-m.z)<=m.r)hitMe(m.k,m.b);}};

  /* ---------- Ziele (eigener Spieler und Mitspieler) ---------- */
  function nearest(z){let best=null,bd=1e9;
    if(G.state==='play'&&G.S.hp>0&&!(P.invis>0)){const d=Math.hypot(P.x-z.x,P.z-z.z);if(Math.abs(P.y-z.y)<3.5){bd=d;best=P;}}
    try{for(const r of (G.NET&&G.NET.remotes)||[]){if(!r.alive)continue;const d=Math.hypot(r.x-z.x,r.z-z.z);if(d<bd){bd=d;best=r;}}}catch(e){}
    return [best,bd];}

  /* ---------- Verhalten ---------- */
  function small(z,dt){
    z.atkCd=99;z.wind=0;
    if(z.mBeep>0)z.mBeep-=dt;
    if(z.mF>0){if(z.frozen>0)return;z.speed=0;z.mF-=dt;
      if(Math.random()<dt*12)G.puff(z.x+Math.sin(z.yaw)*.1,z.y+1.5,z.z,[1,.7,.2],1);
      if(z.mF<=0){z.dead=true;z.hp=0;boom(z.x,z.z,CFG.radius,'m');}
      return;}
    const [tg,d]=nearest(z);if(!tg){if(z.mSeen&&!z.aggro)z.mSeen=false;return;}
    if(!z.mSeen){if(d<=CFG.see){z.mSeen=true;z.aggro=true;}else if(z.aggro&&!z.mCall){z.aggro=false;}}
    if(d>CFG.beep+4)z.mBeeped=false;
    if(z.mSeen&&d<=CFG.beep&&!z.mBeeped){z.mBeeped=true;z.mBeep=1.2;if(tg===P||Math.hypot(P.x-z.x,P.z-z.z)<16)miep(Math.max(.4,1-d/16));
      hint('mieper','Ein Mieper! Wenn er „miep, miep, miep“ macht, ist er nah. Bei 3 Blöcken zündet er: lauf aus dem roten Ring!');}
    if(z.mSeen&&d<=CFG.boom+.3&&!(z.frozen>0)){z.mF=CFG.fuse;z.speed=0;addRing(z.x,z.z,CFG.radius,CFG.fuse,z.nid);
      send({ty:'ring',x:+z.x.toFixed(2),z:+z.z.toFixed(2),r:CFG.radius,d:CFG.fuse,n:z.nid||0});}
  }
  function giant(z,dt){
    const g=CFG.giant;z.atkCd=99;z.wind=0;
    const ph=z.hp/z.max>g.phase2?1:2;
    if(ph>z.gPh){z.gPh=ph;z.gJ=g.jumpFirst;z.gS=Math.min(z.gS,2);G.toast('Phase 2! Der Riesen-Mieper ruft jetzt alle 10 s Mieper und springt auf dich.');}
    if(z.mBeep>0)z.mBeep-=dt;
    /* Sprung */
    if(z.jT>0){z.jT-=dt;z.speed=0;const k=1-Math.max(0,z.jT)/z.jDur;z.x=z.jSX+(z.jTX-z.jSX)*k;z.z=z.jSZ+(z.jTZ-z.jSZ)*k;z.kx=z.kz=0;z.jy=Math.sin(k*Math.PI)*7;
      if(z.jT<=0){z.jy=0;z.speed=z.spd0||z.t.speed;boom(z.x,z.z,g.radius,'g',g.jumpBonus);z.gCd=g.cd*.6;}
      return;}
    /* Zünden */
    if(z.mF>0){if(z.frozen>0)return;z.speed=0;z.mF-=dt;if(Math.random()<dt*20)G.puff(z.x,z.y+4,z.z,[1,.7,.2],1);
      if(z.mF<=0){z.speed=z.spd0||z.t.speed;boom(z.x,z.z,g.radius,'g',0);z.gCd=g.cd;}
      return;}
    if(z.gCd>0)z.gCd-=dt;
    z.gS-=dt;
    if(z.gS<=0){z.gS=ph===1?g.call1:g.call2;
      let n=0;const a0=Math.random()*6.283;
      for(let i=0;i<16&&n<g.callN;i++){const a=a0+i*2.4,rr=3.5+(i%3),x=z.x+Math.cos(a)*rr,zz=z.z+Math.sin(a)*rr;
        if(x<1||zz<1||x>G.WX-1||zz>G.WZ-1||G.tileAt(x,zz)==='W'||G.inLager(x,zz))continue;if(spawnMieper(x,zz,null,{aggro:true,mSeen:true,mCall:1}))n++;else break;}
      G.beep(300,.25,'square',.05,400);}
    const [tg,d]=nearest(z);if(!tg)return;
    if(ph===2){z.gJ-=dt;if(z.gJ<=0&&d<30){z.gJ=g.jump;z.spd0=z.t.speed;z.jT=z.jDur=g.jumpWarn;z.jSX=z.x;z.jSZ=z.z;z.jTX=tg.x;z.jTZ=tg.z;
      addRing(tg.x,tg.z,g.radius,g.jumpWarn,z.nid);send({ty:'ring',x:+tg.x.toFixed(2),z:+tg.z.toFixed(2),r:g.radius,d:g.jumpWarn,n:z.nid||0,j:1});
      G.beep(200,.5,'triangle',.06,300);return;}}
    if(d<=CFG.beep+5&&!z.mBeeped){z.mBeeped=true;z.mBeep=1.2;miep(1);}
    if(d>CFG.beep+10)z.mBeeped=false;
    if(d<=g.near&&z.gCd<=0){z.spd0=z.t.speed;z.mF=g.fuse;z.speed=0;addRing(z.x,z.z,g.radius,g.fuse,z.nid);
      send({ty:'ring',x:+z.x.toFixed(2),z:+z.z.toFixed(2),r:g.radius,d:g.fuse,n:z.nid||0});}
  }
  function spawnerLogic(dt){
    for(const s of SP){
      if(s.dead){if(!s.wasDead){s.wasDead=true;round.last={x:s.x,z:s.z};const left=SP.filter(q=>!q.dead).length;
          if(left>0)G.toast('Mieper-Spawner zerstört! Noch '+left+' von '+SP.length+'.');
          else if(round.state==='none'){round.state='wait';round.t=CFG.giant.delay;G.toast('Alle Mieper-Spawner sind zerstört. Da kommt etwas Großes ...');G.beep(90,1,'sawtooth',.06,-20);}}
        continue;}
      s.wasDead=false;if(!isHost())continue;
      s.sT-=dt;if(s.sT>0)continue;s.sT=CFG.spEvery;
      let n=0;for(const z of G.zombies)if(alive(z)&&z.home===s.home)n++;
      if(n<CFG.spMax){const a=Math.random()*6.283;spawnMieper(s.x+Math.cos(a)*(s.r+.7),s.z+Math.sin(a)*(s.r+.7),s.home);}
    }
    if(round.state==='wait'&&isHost()){let bf=false;try{bf=!!(G.shared.bossfilm&&G.shared.bossfilm.busy);}catch(e){}if(!bf)round.t-=dt;if(round.t<=0){const l=round.last||{x:SP[0].x,z:SP[0].z};spawnGiant(l.x,l.z);}}
    if(round.state==='alive'&&round.giant&&(round.giant.dead||round.giant.dying>0||G.zombies.indexOf(round.giant)<0)&&round.giant.hp>0){round.state='none';}   // verschwunden (z. B. Map-Reset): beim nächsten Mal wieder
  }

  HOOK.update.push(dt=>{
    for(let i=miepQ.length-1;i>=0;i--){const q=miepQ[i];if(G.time>=q.t){miepQ.splice(i,1);G.beep(1500,.06,'square',.045*q.v,700);setTimeout(()=>G.beep(2100,.05,'square',.03*q.v,-500),60);}}
    for(let i=rings.length-1;i>=0;i--){const r=rings[i];r.t-=dt;if(r.t<=0)rings.splice(i,1);}
    for(let i=waves.length-1;i>=0;i--){const w=waves[i];w.t+=dt;if(w.t>=w.dur)waves.splice(i,1);}
    if(!isMain()&&!G.zombies.some(z=>z.t&&z.t.mieper))return;
    spawnerLogic(dt);
    const guest=!isHost();
    for(const z of G.zombies){if(!z.t||!z.t.mieper||!alive(z))continue;
      if(z.net){ // Gast: piepsen, blinken und Sprung selbst darstellen
        if(z.mBeep>0)z.mBeep-=dt;if(z.mF>0)z.mF-=dt;
        if(z.jT>0){z.jT-=dt;const k=1-Math.max(0,z.jT)/z.jDur;z.jy=Math.sin(k*Math.PI)*7;}else z.jy=0;
        const d=Math.hypot(P.x-z.x,P.z-z.z);if(d>CFG.beep+4)z.mBeeped=false;else if(d<=CFG.beep&&!z.mBeeped){z.mBeeped=true;z.mBeep=1.2;miep(1-d/16);}
        continue;}
      if(guest)continue;
      try{if(z.t.k==='MPR')giant(z,dt);else small(z,dt);}catch(e){console.error('Mod-Fehler',e);}}
    if(C.n>0&&G.time-C.last>CFG.combo)C.n=0;
  });

  /* ---------- Belohnungen ---------- */
  /* Entscheidung des Vaters (9.12.): große Mieper-Belohnungen gehen immer ganz an der Münz-Tasche vorbei (keine Grenze durch die Taschengröße).
     Der Kern (addCoins) kürzt Münzen über der Tasche danach nicht mehr weg. */
  function give(n){const S=G.S;n=Math.floor(n);if(!(n>0))return 0;S.coins+=n;S.earned=(S.earned||0)+n;return n;}
  HOOK.kill.push((z,reward)=>{
    if(!z.t||z.t.k!=='MPR')return;
    if(round.giant===z)round.state='done';
    if(!reward)return;
    const d=data(),S=G.S,plus=Math.floor(S.coins*CFG.giantCoins);
    d.giantKills++;d.streak++;d.bestStreak=Math.max(d.bestStreak,d.streak);
    G.banner('Riesen-Mieper besiegt!');
    if(plus>0){give(plus);G.toast('+50 % Münzen: +'+G.fmt(plus)+' Münzen!');}
    if(d.streak>=CFG.streakN){d.streak=0;d.streakWins++;give(CFG.streakCoins);G.banner('3 Riesen-Mieper ohne zu sterben!');G.toast('+100 Mio Münzen!');G.SND&&G.SND.quest&&G.SND.quest();}
    else G.toast('Riesen-Mieper ohne zu sterben: '+d.streak+' von '+CFG.streakN+'. Tipp: Keine Mieper-Spawner mehr da? Besuch eine andere Welt und komm zurück.');
    G.save();
  });
  HOOK.hurt.push(z=>{if(z&&z.t&&z.t.mieper){z.mSeen=true;z.aggro=true;}});
  HOOK.death.push(()=>{const d=data();if(d.streak>0)setTimeout(()=>G.toast('Deine Riesen-Mieper-Serie ist vorbei. Fang wieder bei 0 an.'),50);d.streak=0;C.n=0;});

  /* ---------- Zeichnen ---------- */
  const BODY=[.36,.5,.78],BODYG=[.22,.31,.56],BELLY=[.66,.77,.94],PATCH=[.45,.62,.6],EYE=[.96,.95,.8],PUP=[.08,.08,.14],DARK=[.12,.12,.2],ROPE=[.3,.22,.14],FEET=[.18,.22,.36];
  function drawM(dyn,dynT,z,x,y,zz,s,col){
    const big=z.t.k==='MPR',t=G.time;
    const blink=z.mF>0?(Math.sin(t*30)>0):(z.mBeep>0?Math.sin(t*14)>0:false);
    const red=[1,.16,.1];let b=big?BODYG:BODY,bel=BELLY;
    if(blink){const k=z.mF>0?.65:.42;b=G.tint(b,red,k);bel=G.tint(bel,red,k*.8);}
    if(z.flash>0){b=G.tint(b,[1,.3,.25],.6);}else if(z.frozen>0){b=G.tint(b,[.6,.85,1],.6);}
    const bob=Math.abs(Math.sin(z.walk*3))*.05,sq=z.mF>0?1+.06*Math.sin(t*30):1;
    const m=G.M.mul(G.M.tr(x,y+(z.jy||0)+bob*s,zz),G.M.ry(z.yaw));
    const B=(x0,y0,z0,x1,y1,z1,c,a)=>dyn.box(m,x0*s*sq,y0*s,z0*s*sq,x1*s*sq,y1*s,z1*s*sq,c,a);
    const ph=Math.sin(z.walk*3)*.12;
    B(-.32,0,-.15+ph,-.08,.22,.2+ph,FEET);B(.08,0,-.15-ph,.32,.22,.2-ph,FEET);
    B(-.55,.2,-.45,.55,1.2,.45,b);B(-.45,.1,-.55,.45,1.3,.55,b);B(-.62,.35,-.35,.62,1.05,.35,b);B(-.35,.05,-.35,.35,1.38,.35,b);
    B(-.3,.3,.5,.3,.75,.57,bel);
    B(.28,.95,.42,.48,1.12,.56,PATCH);B(-.63,.55,-.15,-.6,.8,.1,PATCH);B(-.2,1.3,-.3,.05,1.4,-.05,PATCH);
    B(-.75,.48,-.1,-.6,.75,.15,b);B(.6,.48,-.1,.75,.75,.15,b);
    B(-.38,.8,.55,-.08,1.08,.6,EYE);B(.08,.8,.55,.38,1.08,.6,EYE);
    const look=z.mF>0?.04:0;B(-.29+look,.86,.6,-.15+look,1.0,.62,PUP);B(.15+look,.86,.6,.29+look,1.0,.62,PUP);
    B(-.24,.53,.55,.24,.59,.58,DARK);for(const u of[-.17,-.04,.09])B(u,.47,.55,u+.05,.65,.59,DARK);
    const lamp=blink?red:[1,.62,.22];
    const fuse=ox=>{B(ox-.04,1.36,-.04,ox+.04,1.58,.04,ROPE);B(ox,1.52,-.04,ox+.18,1.6,.04,ROPE);B(ox+.13,1.56,-.04,ox+.21,1.76,.04,ROPE);B(ox+.1,1.74,-.07,ox+.24,1.88,.07,lamp);
      if(blink||z.mF>0){const lm=G.M.mul(m,G.M.tr((ox+.17)*s,1.81*s,0));dynT.box(lm,-.14*s,-.14*s,-.14*s,.14*s,.14*s,.14*s,[1,.3,.15],.45);}};
    if(big){fuse(-.35);fuse(-.09);fuse(.17);B(-.5,.7,.5,-.42,1.15,.57,[.4,.75,1]);B(.42,.4,.5,.5,.8,.57,[.4,.75,1]);}else fuse(-.09);
    return true;}
  function ringDraw(dynT,x,z,r,col,a,th){const n=Math.max(18,Math.round(r*7)),y=Math.max(0,G.groundAt(x,z))+.06,h=th||.17;
    for(let i=0;i<n;i++){const an=i/n*6.283,cx=x+Math.cos(an)*r,cz=z+Math.sin(an)*r;dynT.box(null,cx-h,y,cz-h,cx+h,y+.07,cz+h,col,a);}}
  HOOK.render.push((dyn,dynT)=>{
    for(const r of rings){const k=1-r.t/r.dur,pu=.5+.5*Math.sin(G.time*18);
      ringDraw(dynT,r.x,r.z,r.r,[1,.15,.1],.75+.25*pu,.2);
      ringDraw(dynT,r.x,r.z,Math.max(.3,r.r*k),[1,.75,.2],.85,.14);
      ringDraw(dynT,r.x,r.z,r.r*.5,[1,.3,.2],.25,.12);}
    for(const w of waves){const k=w.t/w.dur;ringDraw(dynT,w.x,w.z,.5+w.r*1.1*k,[1,.8,.4],.7*(1-k),.25);}
    /* Halsband am eigenen Spieler (Außenansicht) */
    if(data().collar===2&&G.camMode&&G.state!=='menu'){const py=P.y-(P.sit?P.sit.h:0)+(P.eyeUp||0);const m=G.M.mul(G.M.tr(P.x,py,P.z),G.M.ry(-P.yaw+Math.PI));
      dyn.box(m,-.27,1.4,-.2,.27,1.5,.2,[.3,.52,.9]);dyn.box(m,-.06,1.32,.18,.06,1.44,.23,[1,.62,.22]);}
  });

  /* ---------- Anzeige ---------- */
  HOOK.hud.push(st=>{
    if(C.n>0&&G.time-C.last<=CFG.combo)st.push('Mieper-Explosionen zusammen: '+C.n);
    const g=round.giant;
    if(round.state==='alive'&&g&&alive(g))st.push('Riesen-Mieper · Phase '+(g.hp/g.max>CFG.giant.phase2?1:2));
    else if(SP.length&&SP.some(s=>s.dead)&&SP.some(s=>!s.dead))st.push('Mieper-Spawner: '+SP.filter(s=>s.dead).length+' von '+SP.length+' zerstört');
    if(SP.some(s=>!s.dead&&Math.hypot(s.x-P.x,s.z-P.z)<18))hint('spawner','Ein blauer Mieper-Spawner! Zerstöre alle 3 in dieser Welt, dann kommt der Riesen-Mieper.');
  });

  /* ---------- Shop und Inventar ---------- */
  const price=()=>G.cp(CFG.armorPrice);
  function tableRows(){const n=pieces(),t=TABLE[n];
    let h=G.grp('Mieper-Schutz · du trägst '+n+' von 5 Mieper-Teilen');
    h+=G.row(false,G.swt('#e5413c'),'Mieper-Explosion',t.map((v,i)=>(i+1)+(i?' zusammen':'')+': '+pctTxt(v)).join(' · '),'');
    h+=G.row(false,G.swt('#2f6bff'),'Riesen-Mieper','pro Explosion: '+pctTxt(GIANT[n])+(GIANT[n]===T?'':' · Sprung: '+pctTxt(GIANT[n]+CFG.giant.jumpBonus)),'');
    return h;}
  function collarRow(){const d=data(),on=d.collar===2,own=d.collar>=1,c=price();
    return G.row(on,G.swt('#4f86d9'),'Mieper-Halsband','neu · zählt als Mieper-Teil gegen Explosionen',
      own?G.act(on?'Ausziehen':'Anziehen','mieper:wear'):G.price(c)+G.btn('Kaufen','mieper:buy',c));}
  function extraRows(){const d=data();let h='';
    h+=G.row(false,G.swt('#f4c430'),'Riesen-Mieper besiegt: '+d.giantKills,'ohne zu sterben: '+d.streak+' von '+CFG.streakN+' (dann 100 Mio Münzen) · Sieg: +50 % deiner Münzen','');
    if(d.bank>0)h+=G.row(false,G.swt('#f4c430'),'Mieper-Guthaben: '+G.fmt(d.bank)+' Münzen','geht an der Tasche vorbei',G.act('Abholen','mieper:bank'));
    h+=G.row(false,'','Tipp vom Erfinder','Keine Mieper-Spawner da? Besuch eine andere Welt und komm zurück.','');
    return h;}
  G.tabExt('armor',()=>G.grp('Mieper-Halsband (5. Mieper-Teil)')+collarRow()+tableRows()+extraRows());
  G.tabExt('iarmor',()=>{const d=data();return d.collar?G.grp('Mieper')+collarRow()+tableRows():tableRows();});
  HOOK.shopAct.push((k,a)=>{if(k!=='mieper')return false;const d=data();
    if(a[1]==='buy'){if(d.collar)return true;if(G.pay(price())){d.collar=2;G.toast('Mieper-Halsband gekauft und angezogen.');}return true;}
    if(a[1]==='wear'){if(d.collar)d.collar=d.collar===2?1:2;return true;}
    if(a[1]==='bank'){const n=d.bank;d.bank=0;const got=give(n);if(got>0)G.toast('+'+G.fmt(got)+' Münzen abgeholt.');return true;}
    return false;});
  try{
    G.achDef('mieper1','Mieper-Meister','Besiege den Riesen-Mieper',()=>data().giantKills>=1,3);
    G.achDef('mieper3','Unbesiegbar','Besiege 3 Riesen-Mieper hintereinander, ohne zu sterben',()=>data().streakWins>=1,5);
  }catch(e){}

  G.shared.mieper={CFG,TABLE,GIANT,PIECES,data,pieces,hitMe,boom,combo:C,isMain,
    get spawners(){return SP;},get round(){return round;},get ref(){return REF;},get rings(){return rings;},
    spawnMieper:(x,z,ex)=>spawnMieper(x,z,null,Object.assign({aggro:true,mSeen:true},ex||{})),spawnGiant,mieperT,place,rebuild:buildSpawners};
});
