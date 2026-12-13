/* Mastersword vs Zombies · Erweiterung "events"
   1. Alle 15 Minuten startet ein zufälliges Event. Eine kleine Tafel zeigt Name und Restzeit.
      Die Tafel (#evPlate) liegt am Computer oben in der Mitte (top 62px, höchstens 72px hoch),
      am Handy in der Lücke zwischen Lebensbalken und Aufgaben (top 36px, 34px hoch).
   2. Zombie-Schreier: eigener Zombie-Typ 'S', der den Spieler festschreit und einkesseln lässt.
   Schnittstelle für Tests und andere Mods: G.shared.events (siehe ganz unten). */
MVZ.mod('events',function(G){
'use strict';
const {HOOK,MOD,P,M}=G;
const hyp=Math.hypot,fmt=G.fmt,rnd=G.rnd,clamp=G.clamp,hex=G.hex,TAU=Math.PI*2;

/* ================= Werte ================= */
const ZMAX=45;                    // Obergrenze aller Zombies auf der Karte
const EVERY=900;                  // alle 15 Minuten ein Event
const WTYPE=['N','E','M'];        // Zombie-Typ der Welt 1, 2, 3
const EV={
  doppelt:{name:'Zombies haben doppelte Stärke',short:'Zombies: doppelte Stärke',dur:600,coins:2000,col:'#e5413c',zDmg:2},
  halb:{name:'Zombies sind halb so stark',short:'Zombies: halbe Stärke',dur:300,coins:1000,col:'#4fd06f',zDmg:.5},
  mannfred:{name:'Ein Zombie aus Welt 3 ist da',short:'Zombie aus Welt 3 ist da',dur:360,coins:5000,col:'#e5413c'},
  wanderer:{name:'Ein verirrter Wanderer',short:'Ein verirrter Wanderer',dur:480,col:'#7bd3ff'}};   // short: Name am Handy, dort ist die Tafel schmal
const IDS=Object.keys(EV);
const M_EVERY=120,M_NEAR=15,M_FAR=25;          // Mannfred-Event: alle 2 Minuten einer, 15 bis 25 Blöcke entfernt
const W_MAX=5,W_RATE=10;                       // gerettete Wanderer: höchstens 5, je 10 Münzen pro Sekunde
const W_XP=.5,W_FULL=3000;                     // 50 % der XP des Levels. Arbeiten schon 5, gibt es stattdessen Münzen
const W_HP=[500,1400,2800];                    // Leben des Wanderers in Welt 1, 2, 3 (etwa 25 Treffer)
const W_SPEED=4,W_RUN=5.4,W_LOST=28;           // Tempo (etwas langsamer als der Spieler), Tempo beim Aufholen, ab hier setzt er nach
const W_WAVE=20,W_WAVE1=6,W_WAVE_N=[3,4];      // Wellen: alle 20 s, die erste nach 6 s, 3 bis 4 Zombies
const S_EVERY=[60,120],S_AWAY=[20,34];         // Schreier: alle 60 bis 120 s, 20 bis 34 Blöcke vom Spieler
const S_DIST=3,S_ROOT=3,S_CD=40,S_RUN=6.2;     // schreit ab 3 Blöcken, 3 s festhalten, 40 s Pause, Renntempo
const S_RING=6,S_RAD=[4.5,3.7,3],S_HELP=.5;    // 6 Zombies im Kreis, Radius 4,5 (sonst enger), halbe Stärke
const S_MUL=[1,4,8];                           // Stärke des Schreiers in Welt 1, 2, 3
const S_IDLE=90;                               // findet er den Spieler so lange nicht, verschwindet er

/* ================= Zustand ================= */
const DEF={saved:0,next:EVERY,last:''};
let d=null;
function D(){const m=G.S.mods;if(!d||!m||m.events!==d)d=G.data('events',DEF);return d;}
let ev=null;                      // laufendes Event: {id,t,dur,…}
let scr=null,scrNext=90,scrOpen=0;// Schreier, Zeit bis zum nächsten, Mund-Animation (Restzeit)
let fx=null;                      // Schreiwelle {x,z,t}
let sig='';                       // letzter Stand der Tafel

const later=(ms,f)=>setTimeout(()=>{try{f();}catch(e){}},ms);
const wrap=a=>{while(a>Math.PI)a-=TAU;while(a<-Math.PI)a+=TAU;return a;};
const turn=(a,b,mx)=>a+clamp(wrap(b-a),-mx,mx);
const wtype=()=>WTYPE[Math.min(2,G.S.world)]||'N';
const room=()=>ZMAX-G.zombies.length;

/* ---------- freie Stellen suchen ---------- */
function free(x,z,m){
  if(x<1.5||z<1.5||x>G.WX-1.5||z>G.WZ-1.5)return false;
  for(const s of G.solids){if(s.dead||s.top<1)continue;if(x>s.x0-m&&x<s.x1+m&&z>s.z0-m&&z<s.z1+m)return false;}
  return true;
}
const nearLager=(x,z,m)=>x<28+m&&z>52-m;
const okSpot=(x,z)=>G.tileAt(x,z)==='G'&&!nearLager(x,z,3)&&free(x,z,.6);
function ringSpot(cx,cz,r0,r1,test){
  for(let i=0;i<50;i++){const a=Math.random()*TAU,r=rnd(r0,r1),x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r;if(okSpot(x,z)&&(!test||test(x,z)))return[x,z];}
  return null;
}

/* ================= Events ================= */
/* 13.12. Mehrspieler (mods/mp.js): Events startet der Gastgeber, bei allen gleichzeitig. Jeder spielt es auf seinem Gerät zu Ende und bekommt die eigene Belohnung. */
const mpGate=(n,a,o)=>{try{const m=G.shared.mp;return !!(m&&m.gate&&m.gate(n,a,o));}catch(e){return false;}};
const mpGuest=()=>{try{const m=G.shared.mp;return !!(m&&m.isGuest&&m.isGuest());}catch(e){return false;}};
(G.mpEvents=G.mpEvents||{})['events:start']={fn:d=>{if(EV[d.a[0]])startEvent(d.a[0]);}};
function startEvent(id){
  const dd=D(),auto=!EV[id],pick=l=>l[Math.floor(Math.random()*l.length)];
  if(auto)id=pick(IDS.filter(k=>k!==dd.last));                 // zufällig, aber nicht zweimal dasselbe hintereinander
  let w=null;
  if(id==='wanderer'){
    const p=wandererSpot(),mx=W_HP[Math.min(2,G.S.world)];
    if(p)w={x:p[0],z:p[1],y:0,yaw:Math.random()*TAU,hp:mx,max:mx,world:G.S.world,follow:false,trail:[],walk:0,mv:0,flash:0,waveT:0,waves:0,jam:0,side:0,sd:1,chk:1,prog:0,stuckN:0,snap:false};
    else if(auto)id=pick(IDS.filter(k=>k!=='wanderer'&&k!==dd.last));       // kein Platz für den Wanderer: anderes Event
    else return false;
  }
  if(mpGate('events:start',[id]))return true;   // 13.12.: der Gastgeber startet das Event bei allen
  if(ev)endEvent(false,'');
  const e=EV[id];ev={id,t:e.dur,dur:e.dur,w,spawnT:0,n:0};dd.last=id;sig='';
  G.banner('Event!');
  G.toast(id==='wanderer'?'Event: Ein verirrter Wanderer! Finde ihn bei der Lichtsäule und bring ihn ins Lager.':'Event: '+e.name+'!');
  G.beep(523,.12,'square',.05);later(120,()=>G.beep(523,.12,'square',.05));later(240,()=>G.beep(784,.3,'square',.05));
  return true;
}
function endEvent(win,why){
  const e=ev;if(!e)return;ev=null;sig='';IT.x=IT.z=-999;
  if(e.id==='mannfred')for(const z of G.zombies)if(z.evM&&!(z.dying>0)&&!z.dead){z.dying=.35;z.hp=0;G.puff(z.x,z.y+1,z.z,[.6,.9,.5],10);}
  if(win){
    const c=EV[e.id].coins;G.banner('Event geschafft!');G.toast('Du hast überlebt: +'+fmt(c)+' Münzen');G.addCoins(c);G.SND.level();G.save();
  }else if(why){G.toast(why);G.beep(196,.3,'sawtooth',.05,-90);}
}
function eventUpdate(dt){
  const e=ev,def=EV[e.id];
  if(def.zDmg)MOD.zDmg*=def.zDmg;
  e.t-=dt;
  if(e.id==='mannfred'){
    e.spawnT-=dt;
    if(e.spawnT<=0&&e.n<Math.ceil(e.dur/M_EVERY)&&e.t>0){if(spawnMannfred()){e.n++;e.spawnT=M_EVERY;}else e.spawnT=1;}
  }else if(e.id==='wanderer'){
    wandererUpdate(dt);if(ev!==e)return;
    if(e.t<=0){endEvent(false,'Event vorbei: Die Zeit ist um. Der Wanderer ist weitergezogen.');return;}
  }
  if(e.t<=0)endEvent(true);
}
function spawnMannfred(){
  if(room()<1)return false;
  const p=ringSpot(P.x,P.z,M_NEAR,M_FAR);if(!p)return false;
  const z=G.spawnFree('M',p[0],p[1],G.S.world>=2?2:1,{evM:true});
  G.puff(z.x,1,z.z,[.6,.9,.5],14);G.toast('Ein Mannfred aus Welt 3 ist aufgetaucht!');G.beep(150,.4,'sawtooth',.06,-60);
  return true;
}

/* ================= Der verirrte Wanderer ================= */
const IT={id:'evWanderer',x:-999,z:-999,r:3.4,txt:'Rechtsklick: Wanderer ansprechen',tt:'Antippen: Wanderer ansprechen',use(){try{talk();}catch(e){console.error('Mod-Fehler',e);}}};
const IT2={id:'evMiner',x:-999,z:-999,r:2.4,txt:'Rechtsklick: Gerettete Wanderer',tt:'Antippen: Gerettete Wanderer',use(){try{const n=D().saved;G.toast('Gerettete Wanderer: '+n+' von '+W_MAX+'. Sie bringen dir '+fmt(n*W_RATE)+' Münzen pro Sekunde.');}catch(e){console.error('Mod-Fehler',e);}}};
const MINER_Z=[74.1,74.9,75.7,73.3,76.5],MINER_X=6.55,MINER_Y=0,MINER_YAW=Math.PI/2;   // 11.12.: Goldmine weg, die Wanderer prägen jetzt Münzen links neben der Münz-Kiste der Männchen (Kern COIN_CHEST)
function placeMinerInfo(){const on=D().saved>0;IT2.x=on?5.6:-999;IT2.z=on?75.1:-999;}

function wandererSpot(){
  /* Nur Wiesen, die man vom Tor aus zu Fuß erreicht (keine Insel), möglichst weit weg vom Lager und vom Spieler */
  const T=G.TILE,MW=Math.round(G.WX/T),MH=Math.round(G.WZ/T),map=G.W.map,seen=new Uint8Array(MW*MH),q=[Math.round((G.LX||28)/T)+17*MW];seen[q[0]]=1;
  for(let h=0;h<q.length;h++){const i=q[h],x=i%MW,z=(i-x)/MW;
    for(const n of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+n[0],nz=z+n[1];if(nx<0||nz<0||nx>=MW||nz>=MH)continue;const j=nx+nz*MW;if(seen[j]||map[nz][nx]!=='G')continue;seen[j]=1;q.push(j);}}
  for(const lim of[[38,24],[28,16],[18,8],[6,0]]){
    const c=[];for(const i of q){const tx=i%MW,x=tx*T+T/2,z=(i-tx)/MW*T+T/2;if(hyp(x-(G.LX||28),z-70)>=lim[0]&&hyp(x-P.x,z-P.z)>=lim[1])c.push([x,z]);}
    for(let k=0;k<40&&c.length;k++){const p=c[Math.floor(Math.random()*c.length)],x=p[0]+rnd(-1,1),z=p[1]+rnd(-1,1);
      if(!okSpot(x,z)||G.spawners.some(s=>hyp(s.x-x,s.z-z)<7)||G.W.portals.some(q=>hyp(q.x-x,q.z-z)<8)||G.W.trees.some(q=>hyp(q[0]-x,q[1]-z)<3))continue;return[x,z];}
  }
  return null;
}
function talk(){
  if(!ev||ev.id!=='wanderer')return;const w=ev.w;if(w.follow||w.world!==G.S.world)return;
  w.follow=true;w.waveT=W_WAVE1;w.trail=[];w.chk=1;w.prog=0;w.stuckN=0;IT.x=IT.z=-999;sig='';
  G.toast('Der Wanderer folgt dir jetzt. Bring ihn sicher ins Lager!');G.floatText(w.x,w.y+2.9,w.z,'Danke! Ich komme mit.','gain');G.SND.quest();
}
function nearPlayerSpot(){
  const a0=P.yaw+Math.PI/2,pl=G.inLager(P.x,P.z);          // zuerst hinter dem Spieler suchen
  for(const wet of[false,true])for(const r of[2.2,1.5])for(let k=0;k<9;k++){
    const a=a0+(k%2?1:-1)*Math.ceil(k/2)*.7,x=P.x+Math.cos(a)*r,z=P.z+Math.sin(a)*r;
    if(!free(x,z,.5)||G.losBlocked(P.x,P.z,x,z)||G.inLager(x,z)!==pl)continue;
    if(!wet&&G.tileAt(x,z)==='W')continue;
    return[x,z];}
  return[P.x,P.z];
}
function catchUp(w,quiet){
  const p=nearPlayerSpot();if(!quiet)G.puff(w.x,w.y+1,w.z,[1,.9,.5],8);
  w.x=p[0];w.z=p[1];w.y=G.tileAt(w.x,w.z)==='W'?-.85:0;w.trail=[];w.prog=0;w.stuckN=0;w.jam=0;w.side=0;w.chk=1;
  if(!quiet){G.puff(w.x,w.y+1,w.z,[1,.9,.5],8);G.floatText(w.x,w.y+2.9,w.z,'Warte auf mich!','gain');}
}
function wave(w){
  const n=Math.min(room(),W_WAVE_N[0]+Math.floor(Math.random()*(W_WAVE_N[1]-W_WAVE_N[0]+1)));let any=0;
  for(let i=0;i<n;i++){const p=ringSpot(w.x,w.z,10,14,(x,z)=>hyp(x-P.x,z-P.z)>7);if(!p)continue;
    G.spawnFree(wtype(),p[0],p[1],1,{evW:true});G.puff(p[0],.8,p[1],[.3,.62,.22],8);any++;}
  if(any){if(!w.waves)G.toast('Zombies kommen! Beschütze den Wanderer.');w.waves++;G.beep(220,.25,'sawtooth',.05,-80);}
}
function hitWanderer(z,w){
  const dmg=Math.max(1,Math.round(z.t.dmg*(z.mul||1)*MOD.zDmg));
  w.hp-=dmg;w.flash=.2;sig='';
  G.floatText(w.x,w.y+2.5,w.z,'−'+fmt(dmg)+' ♥','dmg');G.puff(w.x,w.y+1.2,w.z,[.9,.3,.25],4);G.beep(150,.12,'sawtooth',.05,-60);
  if(w.hp<=0){w.hp=0;G.puff(w.x,w.y+1,w.z,[.25,.45,.8],16);endEvent(false,'Event verloren: Der Wanderer wurde besiegt.');}
}
function wandererWin(){
  const dd=D(),xp=Math.round(G.xpNeed()*W_XP);let txt;
  if(dd.saved<W_MAX){dd.saved++;txt='Der Wanderer arbeitet jetzt im Lager bei den Männchen: +'+W_RATE+' Münzen pro Sekunde. +'+fmt(xp)+' XP';}
  else{G.addCoins(W_FULL);txt='Im Lager arbeiten schon '+W_MAX+' Wanderer. Dafür gibt es +'+fmt(W_FULL)+' Münzen und +'+fmt(xp)+' XP';}
  ev=null;sig='';IT.x=IT.z=-999;placeMinerInfo();
  G.gainXp(xp);G.banner('Wanderer gerettet!');G.toast(txt);G.SND.quest();G.save();
}
function wandererUpdate(dt){
  const w=ev.w;
  if(w.world!==G.S.world){IT.x=IT.z=-999;return;}
  if(w.snap){w.snap=false;catchUp(w,true);}
  if(w.flash>0)w.flash-=dt;
  const wet=G.tileAt(w.x,w.z)==='W';
  w.y+=clamp((wet?-.85:0)-w.y,-6*dt,6*dt);
  const dx=P.x-w.x,dz=P.z-w.z,dp=hyp(dx,dz);
  if(!w.follow){IT.x=w.x;IT.z=w.z;w.mv=0;if(dp<14)w.yaw=turn(w.yaw,Math.atan2(dx,dz),4*dt);return;}
  IT.x=IT.z=-999;
  /* Stand der Wellen-Zombies vor ihrem Schritt merken (siehe zombieHook) */
  for(const z of G.zombies)if(z.evW){z.evx=z.x;z.evz=z.z;z.evyaw=z.yaw;}
  /* Spur des Spielers: der Wanderer läuft genau den Weg nach, so bleibt er an keiner Mauer hängen */
  const tr=w.trail,last=tr[tr.length-1];
  if(!last||hyp(P.x-last[0],P.z-last[1])>.8){tr.push([P.x,P.z]);if(tr.length>140)tr.shift();}
  if(dp>2.3){
    let tx=P.x,tz=P.z;
    const direct=dp<9&&G.inLager(w.x,w.z)===G.inLager(P.x,P.z)&&!G.losBlocked(w.x,w.z,P.x,P.z);
    if(direct){if(tr.length>1)tr.splice(0,tr.length-1);}
    else{while(tr.length>1&&hyp(tr[0][0]-w.x,tr[0][1]-w.z)<.6)tr.shift();tx=tr[0][0];tz=tr[0][1];}
    let mx=tx-w.x,mz=tz-w.z;const ml=hyp(mx,mz);
    if(ml>.05){
      mx/=ml;mz/=ml;
      if(w.side>0){w.side-=dt;const px=-mz*w.sd,pz=mx*w.sd;mx=mx*.3+px;mz=mz*.3+pz;const l=hyp(mx,mz);mx/=l;mz/=l;}   // seitlich um ein Hindernis herum
      const sp=(dp>8?W_RUN:W_SPEED)*(wet?.55:1),ox=w.x,oz=w.z,step=w.side>0?sp*dt:Math.min(sp*dt,ml);
      w.x+=mx*step;w.z+=mz*step;G.collide(w,.35,false);
      const real=hyp(w.x-ox,w.z-oz);w.prog+=Math.max(0,ml-hyp(tx-w.x,tz-w.z));          // wie viel näher am Ziel
      if(real<step*.35){w.jam+=dt;if(w.jam>.3){w.jam=0;w.side=.5;w.sd=-w.sd;}}else w.jam=Math.max(0,w.jam-dt);
      w.walk+=real*2.6;w.mv=.15;w.yaw=turn(w.yaw,Math.atan2(mx,mz),9*dt);
    }
  }else{if(w.mv>0)w.mv-=dt;w.jam=0;}
  /* Nachsetzen, wenn er 3 Sekunden lang nicht vorankommt oder viel zu weit zurückfällt */
  w.chk-=dt;
  if(w.chk<=0){w.chk=1;w.stuckN=dp>2.3&&w.prog<.5?w.stuckN+1:0;w.prog=0;if(w.stuckN>=3||dp>W_LOST)catchUp(w);}
  w.waveT-=dt;if(w.waveT<=0){w.waveT=W_WAVE;wave(w);}
  if(G.inLager(w.x,w.z)&&w.x<27.4)wandererWin();
}

/* ================= Zombie-Schreier ================= */
G.ZT.S={k:'S',name:'Zombie-Schreier',hp:140,dmg:15,roll:2,coins:60,xp:80,speed:2.6};
G.ZCOLS.S={leg:[.33,.35,.46],arm:[.86,.9,.9],body:[.42,.3,.52],head:[.93,.96,.94]};
G.ZFACES.S=(mesh,b,s,al)=>{
  const k=[.04,.04,.06],o=scrOpen>0?1:0,jy=1.44-.1*o,pale=[.86,.9,.9];
  /* tiefe, dunkle Augen mit hellem Punkt */
  mesh.box(b,-.21*s,1.77*s,.26*s,-.06*s,1.93*s,.275*s,k,al);mesh.box(b,.06*s,1.77*s,.26*s,.21*s,1.93*s,.275*s,k,al);
  mesh.box(b,-.15*s,1.83*s,.262*s,-.11*s,1.87*s,.282*s,[1,1,1],al);mesh.box(b,.11*s,1.83*s,.262*s,.15*s,1.87*s,.282*s,[1,1,1],al);
  /* weit offener Mund: der Unterkiefer hängt unter dem Kopf */
  mesh.box(b,-.15*s,jy*s,.02*s,.15*s,(jy+.06)*s,.29*s,pale,al);
  mesh.box(b,-.13*s,(jy+.06)*s,.2*s,.13*s,1.71*s,.278*s,k,al);
  mesh.box(b,-.08*s,(jy+.06)*s,.21*s,.08*s,(jy+.11)*s,.285*s,[.78,.16,.2],al);
  mesh.box(b,-.1*s,1.67*s,.262*s,-.04*s,1.71*s,.285*s,[.97,.97,.93],al);mesh.box(b,.04*s,1.67*s,.262*s,.1*s,1.71*s,.285*s,[.97,.97,.93],al);
  /* Rippen auf dem zerrissenen Hemd */
  for(let i=0;i<3;i++)mesh.box(b,-.2*s,(1.02+i*.14)*s,.16*s,.2*s,(1.06+i*.14)*s,.172*s,pale,al);
  /* wirres dunkles Haar (unter der Weihnachtsmütze nicht nötig) */
  if(!G.S.xmas){const h=[.14,.11,.2];mesh.box(b,-.28*s,2.02*s,-.28*s,.28*s,2.08*s,.12*s,h,al);mesh.box(b,-.2*s,2.08*s,-.2*s,-.08*s,2.24*s,-.06*s,h,al);mesh.box(b,.04*s,2.08*s,-.16*s,.18*s,2.2*s,0,h,al);mesh.box(b,-.28*s,1.62*s,-.28*s,.28*s,2.02*s,-.2*s,h,al);}
};
const isScr=z=>z.t&&z.t.k==='S'&&!z.dead&&!(z.dying>0);
function initScr(z){z.base=z.speed;z.sk=z.speed/G.ZT.S.speed;z.scrCd=0;z.scrT=0;z.idle=0;z.seen=false;}
function spawnScreamer(x,z){
  if(G.zombies.some(isScr)||room()<1)return null;              // höchstens einer gleichzeitig
  let p=x!==undefined?[x,z]:ringSpot(P.x,P.z,S_AWAY[0],S_AWAY[1]);
  if(!p)for(let i=0;i<40&&!p;i++){const rx=rnd(2,G.WX-2),rz=rnd(2,G.WZ-2);if(okSpot(rx,rz)&&hyp(rx-P.x,rz-P.z)>=S_AWAY[0])p=[rx,rz];}
  if(!p)return null;
  scr=G.spawnFree('S',p[0],p[1],S_MUL[Math.min(2,G.S.world)],{aggro:false});initScr(scr);
  return scr;
}
function ringOk(x,z){return x>1&&z>1&&x<G.WX-1&&z<G.WZ-1&&G.tileAt(x,z)==='G'&&!G.inLager(x,z)&&free(x,z,.45)&&!G.losBlocked(P.x,P.z,x,z);}
function summon(){
  /* Kreis um den Spieler. Passt eine Stelle nicht (Mauer, Wasser, Lager), wird sie enger oder leicht versetzt gesucht, sonst bleibt sie leer */
  const key=wtype(),a0=Math.random()*TAU,got=[];
  for(let i=0;i<S_RING&&room()>0;i++){
    let p=null;
    for(const off of[0,.26,-.26,.52,-.52]){
      const a=a0+i*TAU/S_RING+off;
      for(const r of S_RAD){const x=P.x+Math.cos(a)*r,z=P.z+Math.sin(a)*r;if(ringOk(x,z)&&!got.some(q=>hyp(q[0]-x,q[1]-z)<1.1)){p=[x,z];break;}}
      if(p)break;
    }
    if(!p)continue;
    got.push(p);G.spawnFree(key,p[0],p[1],S_HELP,{yaw:Math.atan2(P.x-p[0],P.z-p[1]),evS:true});G.puff(p[0],.9,p[1],[.86,.9,.9],8);
  }
  return got.length;
}
function scream(z){
  z.scrCd=S_CD;z.scrT=.9;z.sx=z.x;z.sz=z.z;z.speed=z.base;z.yaw=Math.atan2(P.x-z.x,P.z-z.z);
  P.root=Math.max(P.root,S_ROOT);P.dash=0;
  fx={x:z.x,z:z.z,t:0};scrOpen=.9;
  const n=summon();
  G.toast('Der Zombie-Schreier schreit! Du kannst dich '+S_ROOT+' Sekunden nicht bewegen.');
  G.floatText(z.x,z.y+2.9,z.z,'KREISCH!','hs');
  G.beep(1050,.9,'sawtooth',.07,850);G.beep(1580,.9,'square',.03,-650);G.noise(.7,.16,3200);later(260,()=>G.beep(1400,.55,'sawtooth',.05,-800));
  return n;
}
function screamerAI(z,dt,sees,dist){
  /* Gilt für jeden Zombie vom Typ S, auch wenn ihn ein anderer Mod gesetzt hat (zum Beispiel wiederbelebt) */
  if(z.base===undefined)initScr(z);
  if(z.scrCd>0)z.scrCd-=dt;
  if(z.scrT>0){z.scrT-=dt;z.x=z.sx;z.z=z.sz;z.yaw=Math.atan2(P.x-z.x,P.z-z.z);return;}   // steht still und schreit
  if(sees&&!(z.scrCd>0)){
    z.idle=0;z.speed=S_RUN*z.sk;
    if(!z.seen){z.seen=true;G.toast('Achtung, ein Zombie-Schreier rennt auf dich zu!');G.beep(880,.22,'square',.05,520);}
    if(Math.random()<dt*9)G.puff(z.x,z.y+.1,z.z,[.78,.76,.66],1);
    if(dist<S_DIST&&G.state==='play'&&P.protect<=0&&!G.inLager(P.x,P.z)&&Math.abs(P.y-z.y)<2.5&&!G.losBlocked(z.x,z.z,P.x,P.z))scream(z);
    return;
  }
  z.speed=z.base;
  if(sees)return;
  /* Er sucht den Spieler: sein Revier wandert langsam auf ihn zu, aber nicht ans Lager */
  z.idle+=dt;
  const hx=P.x-z.home.x,hz=P.z-z.home.z,hl=hyp(hx,hz);
  if(hl>4){const nx=z.home.x+hx/hl*1.3*dt,nz=z.home.z+hz/hl*1.3*dt;if(!nearLager(nx,nz,10)){z.home.x=nx;z.home.z=nz;}}
  if(z.idle>S_IDLE&&dist>30){z.dead=true;if(z===scr)scr=null;}
}
function screamerUpdate(dt){
  if(scr&&(scr.dead||G.zombies.indexOf(scr)<0))scr=null;
  if(!scr)scr=G.zombies.find(isScr)||null;
  if(scrOpen>0)scrOpen-=dt;
  if(!scr){scrNext-=dt;if(scrNext<=0)scrNext=spawnScreamer()?rnd(S_EVERY[0],S_EVERY[1]):3;}
  if(fx){fx.t+=dt/.9;if(fx.t>=1)fx=null;}
}

/* ================= Zombies: Schreier und Angriffe auf den Wanderer ================= */
function zombieHook(z,dt,sees,dist){
  if(z.t.k==='S')screamerAI(z,dt,sees,dist);
  const w=ev&&ev.id==='wanderer'?ev.w:null;
  if(!w||!w.follow||w.world!==G.S.world)return;
  const dw=hyp(w.x-z.x,w.z-z.z);
  /* Wellen-Zombies laufen zum Wanderer, sobald sie ihn sehen. Sonst führt sie der Kern zum Spieler, der ist in der Nähe */
  if(z.evW&&z.evx!==undefined&&dw<14&&!G.losBlocked(z.x,z.z,w.x,w.z)){
    let nx=z.evx+z.kx*dt,nz=z.evz+z.kz*dt;const ex=w.x-nx,ez=w.z-nz,el=hyp(ex,ez);
    if(el>1.15){const sp=z.speed*MOD.zSpeed*(G.tileAt(nx,nz)==='W'?.5:1);nx+=ex/el*sp*dt;nz+=ez/el*sp*dt;}
    z.x=nx;z.z=nz;G.collide(z,.4,true);
    if(el>.05)z.yaw=turn(z.evyaw,Math.atan2(ex,ez),7*dt);
  }
  /* Jeder Zombie, der den Wanderer erreicht, schlägt zu */
  if(z.evCd>0)z.evCd-=dt;
  if(z.evWind>0){z.evWind-=dt;if(z.evWind<=0){z.evCd=1.3;if(hyp(w.x-z.x,w.z-z.z)<2.1)hitWanderer(z,w);}}
  else if(dw<1.6&&!(z.evCd>0)&&Math.abs(z.y-w.y)<2.2){z.evWind=.35;if(!(z.wind>0))z.wind=.35;}
}

/* ================= Zeichnen ================= */
const WCOL={leg:hex('#5b4a3a'),arm:hex('#3f7fc4'),body:hex('#3f7fc4'),head:hex('#e8b98a')};
const W_RED=[1,.25,.2],W_BAG=hex('#b5483c'),W_ROLL=hex('#d9b26b'),W_HAT=hex('#c9a15a'),W_BAND=hex('#8a5a2c'),W_STICK=hex('#7a4f2a');
const wFaceBase=(mesh,b,s,al,stick)=>{
  const k=[.1,.1,.1];
  mesh.box(b,-.16*s,1.78*s,.26*s,-.07*s,1.87*s,.275*s,k,al);mesh.box(b,.07*s,1.78*s,.26*s,.16*s,1.87*s,.275*s,k,al);
  mesh.box(b,-.22*s,1.48*s,.18*s,.22*s,1.68*s,.3*s,[.94,.94,.9],al);mesh.box(b,-.07*s,1.61*s,.3*s,.07*s,1.65*s,.306*s,[.6,.28,.22],al);   // weißer Bart, Mund
  mesh.box(b,-.25*s,.82*s,-.38*s,.25*s,1.46*s,-.16*s,W_BAG,al);mesh.box(b,-.29*s,1.46*s,-.36*s,.29*s,1.62*s,-.18*s,W_ROLL,al);              // Rucksack mit Schlafrolle
  if(!G.S.xmas){mesh.box(b,-.44*s,2.0*s,-.44*s,.44*s,2.06*s,.44*s,W_HAT,al);mesh.box(b,-.25*s,2.06*s,-.25*s,.25*s,2.3*s,.25*s,W_HAT,al);mesh.box(b,-.26*s,2.06*s,-.26*s,.26*s,2.12*s,.26*s,W_BAND,al);}
  if(stick)mesh.box(b,.53*s,0,.14*s,.59*s,1.8*s,.2*s,W_STICK,al);
};
const wFace=(mesh,b,s,al)=>wFaceBase(mesh,b,s,al,true),wFaceMiner=(mesh,b,s,al)=>wFaceBase(mesh,b,s,al,false);
function drawWanderer(dyn,dynT,camYaw,w){
  const t=G.time,col=w.flash>0?{leg:G.tint(WCOL.leg,W_RED,.7),arm:G.tint(WCOL.arm,W_RED,.7),body:G.tint(WCOL.body,W_RED,.7),head:G.tint(WCOL.head,W_RED,.7)}:WCOL;
  const leg=w.mv>0?Math.sin(w.walk*3)*.55:0;
  if(!w.follow){
    G.biped(dyn,w.x,w.y,w.z,w.yaw,1,col,0,-2.85+Math.sin(t*6)*.35,.05,wFace);                   // er winkt
    /* Lichtsäule: breit und kräftig, mit Ringen, die nach oben steigen. So sieht man sie über die ganze Karte */
    const y0=w.y+3.1,gold=[1,.72,.08];
    dynT.box(null,w.x-.75,y0,w.z-.75,w.x+.75,110,w.z+.75,gold,.28);
    dynT.box(null,w.x-.36,y0,w.z-.36,w.x+.36,110,w.z+.36,gold,.5);
    dynT.box(null,w.x-.12,y0,w.z-.12,w.x+.12,110,w.z+.12,[1,.98,.8],.9);
    for(let i=0;i<5;i++){const y=y0+(t*7+i*9)%45;dynT.box(null,w.x-1.05,y,w.z-1.05,w.x+1.05,y+.3,w.z+1.05,[1,.9,.4],.5);}
    const r=1.1+.12*Math.sin(t*3);dynT.box(null,w.x-r,.03,w.z-r,w.x+r,.07,w.z+r,gold,.4);
    return;
  }
  G.biped(dyn,w.x,w.y,w.z,w.yaw,1,col,leg,-leg*.7,leg*.7-.25,wFace);
  const r=.11,mk=M.mul(M.tr(w.x,w.y+3.25+.07*Math.sin(t*4),w.z),M.mul(M.ry(t*2),M.rz(.785)));dyn.box(mk,-r,-r,-r,r,r,r,[1,.85,.2]);   // Zeichen über dem Kopf
  /* Lebensbalken, solange er begleitet wird */
  const m=M.mul(M.tr(w.x,w.y+2.86,w.z),M.ry(-camYaw)),h=.7,f=clamp(w.hp/w.max,0,1);
  dyn.box(m,-h-.03,-.03,-.01,h+.03,.14,.01,[.05,.05,.05]);dyn.box(m,-h,0,-.02,-h+2*h*f,.11,.02,[.35,.85,.42]);
}
function drawMiners(dyn){
  const n=Math.min(W_MAX,D().saved),t=G.time,s=.62;
  for(let i=0;i<n;i++){
    const z=MINER_Z[i],a=-1.15+Math.sin(t*5+i*1.7)*.75,b=M.mul(M.tr(MINER_X,MINER_Y,z),M.ry(MINER_YAW));
    G.biped(dyn,MINER_X,MINER_Y,z,MINER_YAW,s,WCOL,0,a,.1,wFaceMiner);
    for(let k=0;k<3;k++)dyn.box(b,-.12,.0+k*.06,.42,.12,.05+k*.06,.66,k%2?[.85,.65,.13]:[.96,.77,.19]);   // Münz-Stapel vor ihm
    const m=M.mul(b,M.mul(M.tr(-.41*s,1.42*s,0),M.rx(a)));                                    // Hammer in der schwingenden Hand
    dyn.box(m,-.04*s,-1.3*s,-.04*s,.04*s,-.55*s,.04*s,W_STICK);dyn.box(m,-.06*s,-1.38*s,-.34*s,.06*s,-1.22*s,.34*s,[.8,.83,.86]);
  }
}
function drawFx(dynT){
  /* Schreiwelle: zwei Ringe, die vom Schreier aus über den Boden laufen */
  for(let k=0;k<2;k++){const t=fx.t-k*.22;if(t<=0||t>=1)continue;const r=.6+t*6.5,al=(1-t)*.6,n=22;
    for(let i=0;i<n;i++){const a=i/n*TAU;dynT.box(M.mul(M.tr(fx.x+Math.cos(a)*r,0,fx.z+Math.sin(a)*r),M.ry(-a)),-.06,.05,-r*.13,.06,.5+t*.7,r*.13,[.95,.97,1],al);}}
}

/* ================= Tafel ================= */
/* Am Computer oben in der Mitte zwischen Karte und Aufgaben, am Handy in der Lücke zwischen Lebensbalken und Aufgaben.
   Sie bleibt so flach, dass sie die Serien-Anzeige darunter nicht berührt. */
G.css(
'#evWrap{position:absolute;top:62px;left:calc(min(300px,42vw) + 20px);right:calc(min(300px,42vw) + 20px);display:flex;justify-content:center;align-items:flex-start}'+
'@media (max-width:940px){#evWrap{left:218px}}'+
'#evPlate{position:relative;min-width:250px;max-width:100%;padding:5px 12px 6px;font-size:15px;border-left:5px solid var(--gold)}'+
'@media (max-width:860px){#evPlate{min-width:0;font-size:14px;padding-left:9px;padding-right:9px}#evPlate .eh{gap:10px}}'+
'#evPlate .eh{display:flex;justify-content:space-between;align-items:baseline;gap:18px}'+
'#evPlate .et{font-size:16px;color:var(--gold);font-variant-numeric:tabular-nums}'+
'#evPlate .ei{color:var(--muted);font-size:13px}'+
'#evPlate .ehp{position:relative;height:14px;margin-top:2px;background:#0f2413;border:2px solid #000}'+
'#evPlate .ehp i{position:absolute;inset:0 auto 0 0;background:#3fae52}'+
'#evPlate .ehp span{position:absolute;inset:0;display:grid;place-items:center;font-size:11px;line-height:1;text-shadow:0 1px 0 #000}'+
'#evPlate .eb{height:3px;margin-top:5px;background:#0c100d}'+
'#evPlate .eb i{display:block;height:100%;background:var(--gold)}'+
'#evPlate.hp .eb{display:none}'+
'#evDot{position:absolute;width:9px;height:9px;margin:-5px 0 0 -5px;background:#ffe14a;border:2px solid #000;animation:evBlink 1s steps(2,jump-none) infinite}'+
'@keyframes evBlink{from{background:#ffe14a}to{background:#fff}}'+
'body.touch #evWrap{top:36px;left:252px;right:calc(min(230px,36vw) + 8px)}'+
'body.touch #evPlate{min-width:0;padding:1px 7px 5px;font-size:11px;line-height:1.25;border-width:1px 1px 1px 4px}'+
'body.touch #evPlate .eh{display:block}'+
'body.touch #evPlate .et,body.touch #evPlate .eb,body.touch #evPlate .ehp span{display:none}'+
'body.touch #evPlate .ei{font-size:10px;white-space:nowrap}'+
'body.touch #evPlate .ehp{position:absolute;left:0;right:0;bottom:0;height:4px;margin:0;border:0}'+
'body.touch #evDot{width:7px;height:7px;margin:-4px 0 0 -4px;border-width:1px}');
const wrapEl=G.hud('<div id="evWrap"><div id="evPlate" class="plate" hidden><div class="eh"><b class="en"></b><b class="et"></b></div><div class="ei"></div><div class="ehp" hidden><i></i><span></span></div><div class="eb"><i></i></div></div></div>');
const plate=wrapEl.firstElementChild,elTime=plate.querySelector('.et'),elName=plate.querySelector('.en'),elInfo=plate.querySelector('.ei'),elHp=plate.querySelector('.ehp'),elBar=plate.querySelector('.eb i');
const dot=G.hud('<div id="evDot" hidden></div>');
let duck=false,dotSig='',mapBox=null,mapT=0;
function dirWord(dx,dz){
  const s=Math.sin(P.yaw),c=Math.cos(P.yaw),a=Math.atan2(dx*c+dz*s,dx*s-dz*c);
  return Math.abs(a)<.6?'vor dir':Math.abs(a)>2.5?'hinter dir':a>0?'rechts von dir':'links von dir';
}
function plateUpdate(){
  if(!ev){if(sig!=='-'){sig='-';plate.hidden=true;dot.hidden=true;dotSig='';}return;}
  const e=EV[ev.id],tc=G.touch,t=Math.max(0,Math.ceil(ev.t)),time=Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
  let info,hp='',here=false;
  if(ev.id==='wanderer'){
    const w=ev.w;here=w.world===G.S.world;
    if(!here)info='Er wartet in Welt '+(w.world+1);
    else if(w.follow){const far=hyp(P.x-w.x,P.z-w.z)>12;hp=fmt(Math.ceil(w.hp))+' / '+fmt(w.max)+' ♥';info=far?'Bleib bei ihm!':tc?hp:'Bring ihn ins Lager';}
    else{const dx=w.x-P.x,dz=w.z-P.z;info=(tc?'':'Lichtsäule: ')+Math.round(hyp(dx,dz))+' Blöcke, '+dirWord(dx,dz);}
  }else info=tc?'+'+fmt(e.coins)+' Münzen':'Überleben bringt '+fmt(e.coins)+' Münzen';
  if(tc)info=time+' · '+info;                                  // am Handy steht die Zeit in der zweiten Zeile
  const bar=Math.round(clamp(ev.t/ev.dur,0,1)*100),s=ev.id+'|'+tc+'|'+time+'|'+info+'|'+hp+'|'+bar;
  if(s!==sig){
    sig=s;plate.hidden=false;plate.style.borderLeftColor=e.col;plate.classList.toggle('hp',!!hp);
    elTime.textContent=time;elName.textContent=tc?e.short:e.name;elInfo.textContent=info;elBar.style.width=bar+'%';
    elHp.hidden=!hp;if(hp){elHp.firstChild.style.width=clamp(ev.w.hp/ev.w.max*100,0,100)+'%';elHp.lastChild.textContent=hp;}
  }
  /* Am Handy liegt die Meldungszeile an derselben Stelle: solange eine Meldung zu sehen ist, macht die Tafel Platz */
  const dk=tc&&!G.$('toast').hidden;if(dk!==duck){duck=dk;plate.style.visibility=dk?'hidden':'';}
  /* Punkt auf der Karte, wenn der Spieler die Karte dieser Welt besitzt */
  const show=here&&!!G.S.maps[G.S.world];
  if(!show){if(dotSig){dotSig='';dot.hidden=true;}return;}
  if(!mapBox||G.time>mapT){mapT=G.time+1;mapBox=G.$('mini').getBoundingClientRect();}
  const ds=Math.round(mapBox.left+ev.w.x/G.WX*mapBox.width)+'|'+Math.round(mapBox.top+ev.w.z/G.WZ*mapBox.height);
  if(ds!==dotSig){dotSig=ds;const q=ds.split('|');dot.style.left=q[0]+'px';dot.style.top=q[1]+'px';dot.hidden=false;}
}

/* ================= Hooks ================= */
HOOK.start.push(()=>{
  d=null;const dd=D();
  dd.saved=clamp(Math.floor(+dd.saved||0),0,W_MAX);if(!(dd.next>=0&&dd.next<=EVERY))dd.next=EVERY;
  ev=null;scr=null;fx=null;scrNext=rnd(S_EVERY[0],S_EVERY[1]);sig='';mapBox=null;
  IT.x=IT.z=-999;placeMinerInfo();plateUpdate();
});
HOOK.world.push(i=>{
  scr=null;fx=null;scrOpen=0;mapBox=null;sig='';
  if(ev&&ev.id==='wanderer'&&ev.w.follow){ev.w.world=i;ev.w.snap=true;ev.w.trail=[];}   // er reist mit durchs Portal
});
HOOK.reset.push(()=>{scr=null;fx=null;scrOpen=0;});
HOOK.death.push(()=>{if(ev)endEvent(false,'Event verloren: Du wurdest besiegt. Es gibt keine Belohnung.');});
HOOK.kill.push(z=>{if(z===scr)scr=null;});
HOOK.interact.push(()=>[IT,IT2]);
HOOK.update.push(dt=>{
  const dd=D();
  if(dd.saved>0)G.addCoins(W_RATE*dd.saved*dt);
  dd.next-=dt;
  if(dd.next<=0){if(ev||G.W.castle)dd.next=20;else if(mpGuest())dd.next=EVERY;else{dd.next=EVERY;startEvent();}}   // Gäste: das Event kommt vom Gastgeber
  if(ev)eventUpdate(dt);
  screamerUpdate(dt);
});
HOOK.zombie.push((z,dt,sees,dist)=>{try{zombieHook(z,dt,sees,dist);}catch(e){console.error('Mod-Fehler',e);}});
HOOK.render.push((dyn,dynT,camYaw)=>{
  drawMiners(dyn);
  if(ev&&ev.id==='wanderer'&&ev.w.world===G.S.world)drawWanderer(dyn,dynT,camYaw,ev.w);
  if(fx)drawFx(dynT);
});
HOOK.hud.push(()=>plateUpdate());

/* ================= Schnittstelle ================= */
G.shared.events={
  get active(){return ev?ev.id:null;},        // 'doppelt', 'halb', 'mannfred', 'wanderer' oder null
  start(id){return startEvent(id);},          // ohne id: zufällig. Gibt wahr zurück, wenn das Event läuft
  stop(){endEvent(false,'');},                // bricht ohne Belohnung ab
  spawnScreamer(x,z){return spawnScreamer(x,z);},   // ohne Ort: zufällig, 20 bis 34 Blöcke vom Spieler. Gibt den Zombie zurück oder null
  scream(){return scr&&scr.base!==undefined?scream(scr):0;},   // Test: sofort schreien lassen
  get event(){return ev;},get screamer(){return scr;},get data(){return D();},
  get screamerIn(){return scrNext;},set screamerIn(v){scrNext=+v||0;},   // Sekunden bis zum nächsten Schreier (läuft nur, wenn keiner lebt)
  ids:IDS,defs:EV
};
});
