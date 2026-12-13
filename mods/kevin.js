/* Riesen-Kevin: Zombies lassen ganz selten eine Zombie-Schriftrolle fallen. Vier Stück rufen den Riesen-Kevin.
   Immer wenn er ein Viertel seines Lebens verloren hat (bei 75 %, 50 % und 25 %), flieht er in einer Nebel-Explosion
   in eine andere Welt und ruft Zombies. Erst nach drei Sprüngen kann man ihn besiegen. Wer das schafft, darf sich
   einen Gegenstand aussuchen, egal welchen. Das Spiel lädt immer nur eine Welt, deshalb ist Kevin ein gespeicherter Zustand. */
MVZ.mod('kevin',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  /* Vorgaben des Erfinders */
  const NEED=4,TH=[.75,.5,.25],JUMPS=TH.length;
  /* Vorschläge */
  const CHANCE=.001;                              // 0,1 % pro vom Spieler besiegtem Zombie, mal Glück
  const SIZE=2.6,SPEED=2.2;                       // Größe und Tempo
  const HP_MIN=20000,HP_HITS=120;                 // Leben: mindestens 20.000, sonst 120 Schwerthiebe des Spielers
  const DMG_MIN=60,DMG_PART=.3;                   // Schaden pro Treffer: mindestens 60, sonst 30 % vom Leben des Spielers
  const XP_LEVELS=3,COIN_PART=.05;                // XP: 3-mal die XP des aktuellen Levels. Münzen: 5 % seines Lebens
  const FOG_T=4,HELPERS=5,ZMAX=44;                // Nebel in Sekunden, Zombies pro Sprung, Obergrenze für Zombies
  const NEAR=[10,14],FAR=40,ARRIVE=25,KEEP=1.5;   // Abstände in Blöcken
  const HELP=['N','E','M'];

  const WX=G.WX,WZ=G.WZ,TILE=G.TILE,MW=Math.round(WX/TILE),MH=Math.round(WZ/TILE);
  const BOOKS=G.BOOKS||[{name:'Zauberbuch der Eile',t:'Du rennst 30 % schneller.'},{name:'Zauberbuch der Sprünge',t:'Du springst 50 % höher.'},{name:'Zauberbuch Glück I',t:'1,3-mal so viele Münzen und Drops.'},{name:'Zauberbuch Glück II',t:'1,7-mal so viele Münzen und Drops.'},{name:'Zauberbuch Glück III',t:'Doppelt so viele Münzen und Drops.'},{name:'Zauberbuch der Erfahrung',t:'5-mal so viel XP für jeden besiegten Zombie.'}];
  const api={rng:Math.random,CHANCE,NEED,TH,SIZE};
  const err=e=>console.error('Mod-Fehler',e);

  /* ---------- Aussehen: riesiger grüner Zombie mit blauer Schirmmütze und Kapuzenpulli ---------- */
  const SKIN=[.36,.67,.26],SKIN2=[.2,.42,.15],HOOD=[.93,.5,.13],HOOD2=[.72,.35,.08],JEANS=[.2,.25,.42],CAP=[.13,.34,.85],CAP2=[.08,.22,.6],WHITE=[.96,.96,.92],BLACK=[.05,.05,.05];
  G.ZT.KV={k:'KV',name:'Riesen-Kevin',hp:HP_MIN,dmg:DMG_MIN,roll:2,coins:HP_MIN*COIN_PART,xp:300,speed:SPEED,size:SIZE};
  G.ZCOLS.KV={leg:JEANS,arm:HOOD,body:HOOD,head:SKIN};
  G.ZFACES.KV=(mesh,b,s,al)=>{
    const bx=(x0,y0,z0,x1,y1,z1,c)=>mesh.box(b,x0*s,y0*s,z0*s,x1*s,y1*s,z1*s,c,al);
    /* Augen, böse Brauen, breiter Mund mit zwei Zähnen */
    bx(-.2,1.69,.26,-.05,1.83,.275,[.97,.9,.3]);bx(.05,1.69,.26,.2,1.83,.275,[.97,.9,.3]);
    bx(-.13,1.71,.262,-.07,1.79,.282,BLACK);bx(.07,1.71,.262,.13,1.79,.282,BLACK);
    bx(-.22,1.85,.26,-.12,1.89,.288,SKIN2);bx(-.13,1.82,.26,-.04,1.86,.288,SKIN2);bx(.12,1.85,.26,.22,1.89,.288,SKIN2);bx(.04,1.82,.26,.13,1.86,.288,SKIN2);
    bx(-.17,1.54,.26,.17,1.63,.275,[.09,.2,.07]);bx(-.13,1.54,.262,-.07,1.6,.283,WHITE);bx(.07,1.54,.262,.13,1.6,.283,WHITE);
    /* Schirmmütze. Mit Weihnachtsmütze schaut nur der Rand mit dem Schirm darunter hervor. */
    bx(-.275,1.91,-.275,.275,2.03,.275,CAP);bx(-.25,1.91,.275,.25,1.955,.62,CAP2);
    if(!G.S.xmas){bx(-.265,2.03,-.265,.265,2.15,.265,CAP);bx(-.2,2.15,-.2,.2,2.2,.2,CAP);bx(-.045,2.2,-.045,.045,2.235,.045,CAP2);}
    /* Kapuzenpulli: Kapuze im Nacken, Bauchtasche, Kordeln, Bund und ein K auf der Brust */
    bx(-.25,1.28,-.36,.25,1.66,-.16,HOOD2);bx(-.3,1.44,-.17,.3,1.53,.17,HOOD2);
    bx(-.19,.84,.16,.19,1.02,.18,HOOD2);bx(-.305,.75,-.165,.305,.81,.165,HOOD2);
    bx(-.21,1.3,.16,-.185,1.46,.178,WHITE);bx(.185,1.3,.16,.21,1.46,.178,WHITE);
    bx(-.1,1.08,.16,-.045,1.38,.18,WHITE);bx(-.045,1.2,.16,.005,1.26,.18,WHITE);
    bx(.005,1.26,.16,.055,1.32,.18,WHITE);bx(.055,1.32,.16,.105,1.38,.18,WHITE);bx(.005,1.14,.16,.055,1.2,.18,WHITE);bx(.055,1.08,.16,.105,1.14,.18,WHITE);
  };

  /* ---------- Daten ---------- */
  const DEF={scrolls:0,active:false,world:0,frac:1,jumps:0,maxHp:0,dmg:0,xp:0,coins:0,rewards:0,kills:0,x:0,z:0};
  let cache=null;
  function data(){
    const S=G.S;
    if(cache&&S.mods&&S.mods.kevin===cache)return cache;      // G.data legt jedes Mal ein neues Objekt an, deshalb merken
    const d=cache=G.data('kevin',DEF),n=v=>Math.max(0,Math.floor(+v||0));
    d.scrolls=n(d.scrolls);d.rewards=n(d.rewards);d.kills=n(d.kills);d.jumps=Math.min(JUMPS,n(d.jumps));d.frac=G.clamp(+d.frac||0,0,1);
    if(!G.WORLDS[d.world])d.world=0;
    if(d.active&&(!(d.maxHp>0)||!(d.frac>0)))d.active=false;
    return d;
  }
  let kev=null,fig=null,win=null,armed='',cat='s',hello=0,growlT=5,checkT=1;
  const present=()=>!!kev&&!kev.dead&&!(kev.dying>0)&&G.zombies.indexOf(kev)>=0;
  const allowed=w=>w<G.WORLD_LV.length&&!!G.WORLDS[w]&&(G.S.level>=G.WORLD_LV[w]||!!G.S.test);     // wie die Portal-Liste im Kern
  const pct=d=>Math.max(1,Math.ceil(d.frac*100-1e-6));

  /* ---------- Wege und Plätze ---------- */
  /* Dasselbe Raster wie die Wegfindung im Kern (ein Feld pro Block, gesperrt neben Hindernissen), damit Kevin
     in der Ferne dieselben Wege nimmt wie in der Nähe, wo der Kern ihn lenkt. */
  const N=WX*WZ,Q=new Int32Array(N),fGate=new Int16Array(N),fP=new Int16Array(N);
  let blk=null,blkOf=null,blkN=-1,gateOk=false,fPKey='',fPT=-9;
  function grid(){
    const so=G.solids;if(blk&&blkOf===so&&blkN===so.length)return blk;
    if(!blk)blk=new Uint8Array(N);blk.fill(0);blkOf=so;blkN=so.length;gateOk=false;fPKey='';
    for(const o of so){if(o.sp||o.top<1)continue;
      const x0=Math.max(0,Math.floor(o.x0-.8)),x1=Math.min(WX-1,Math.floor(o.x1+.3)),z0=Math.max(0,Math.floor(o.z0-.8)),z1=Math.min(WZ-1,Math.floor(o.z1+.3));
      for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){const cx=x+.5,cz=z+.5;if(cx>o.x0-.3&&cx<o.x1+.3&&cz>o.z0-.3&&cz<o.z1+.3)blk[z*WX+x]=1;}}
    return blk;
  }
  function flood(f,sx,sz){
    const b=grid();f.fill(-1);let h=0,t=0;const s=G.clamp(Math.floor(sz),0,WZ-1)*WX+G.clamp(Math.floor(sx),0,WX-1);Q[t++]=s;f[s]=0;
    while(h<t){const i=Q[h++],x=i%WX,d=f[i]+1;
      if(x>0&&f[i-1]<0&&!b[i-1]){f[i-1]=d;Q[t++]=i-1;}
      if(x<WX-1&&f[i+1]<0&&!b[i+1]){f[i+1]=d;Q[t++]=i+1;}
      if(i>=WX&&f[i-WX]<0&&!b[i-WX]){f[i-WX]=d;Q[t++]=i-WX;}
      if(i<N-WX&&f[i+WX]<0&&!b[i+WX]){f[i+WX]=d;Q[t++]=i+WX;}}
    return f;
  }
  const GX=G.GATE.x+2.5,GZ=(G.GATE.z0+G.GATE.z1)/2+.5;            // draußen vor dem Tor
  function gateField(){grid();if(!gateOk){flood(fGate,GX,GZ);gateOk=true;}return fGate;}
  /* Wegfeld zum Spieler. Steht er im Lager, führt es bis vors Tor. */
  function playerField(){
    grid();const inL=G.inLager(P.x,P.z),sx=inL?GX:P.x,sz=inL?GZ:P.z,key=G.S.world+':'+Math.floor(sx)+':'+Math.floor(sz);
    if(key!==fPKey&&(fPKey===''||G.time-fPT>.35||G.time<fPT)){flood(fP,sx,sz);fPKey=key;fPT=G.time;}
    return fP;
  }
  /* Kann ein Zombie von dieser Stelle zu Fuß bis vors Tor kommen? */
  const reach=(x,z)=>gateField()[Math.floor(z)*WX+Math.floor(x)]>=0;
  const probe={x:0,y:0,z:0};
  function okSpot(x,z){
    if(!(x>=2&&z>=2&&x<=WX-2&&z<=WZ-2)||G.tileAt(x,z)!=='G'||G.inLager(x,z))return false;
    probe.x=x;probe.z=z;probe.y=0;G.collide(probe,1,true);
    return Math.hypot(probe.x-x,probe.z-z)<.05;
  }
  /* Zufällige Gras-Stelle, für die test(x,z) stimmt. Findet sich keine, die Stelle mit der besten Note. */
  function findSpot(test,score){
    for(let i=0;i<400;i++){const x=G.rnd(2,WX-2),z=G.rnd(2,WZ-2);if(okSpot(x,z)&&reach(x,z)&&test(x,z))return{x,z};}
    let best=null,bs=-1e9;
    for(let tz=0;tz<MH;tz++)for(let tx=0;tx<MW;tx++)for(let k=0;k<4;k++){
      const x=tx*TILE+(k&1?3:1),z=tz*TILE+(k&2?3:1);if(!okSpot(x,z)||!reach(x,z))continue;
      const s=score(x,z);if(s>bs){bs=s;best={x,z};}}
    return best;
  }
  const dist=(ax,az,bx,bz)=>Math.hypot(ax-bx,az-bz);
  function arriveSpot(){
    const a=G.W.spawn,b=G.LAGER_SPAWN,sc=(x,z)=>Math.min(dist(x,z,a.x,a.z),dist(x,z,b.x,b.z));
    return findSpot((x,z)=>sc(x,z)>=ARRIVE,sc)||{x:WX/2,z:WZ/2};
  }
  function farSpot(fx,fz){
    const sc=(x,z)=>dist(x,z,fx,fz);
    return findSpot((x,z)=>sc(x,z)>=FAR,sc)||{x:fx,z:fz};
  }
  function summonSpot(){
    if(G.inLager(P.x,P.z)){                       // im Lager gerufen: draußen vor dem Tor
      const gz=(G.GATE.z0+G.GATE.z1)/2;
      for(let i=0;i<30;i++){const x=G.GATE.x+G.rnd(4,7),z=gz+G.rnd(-1.5,1.5);if(okSpot(x,z))return{x,z};}
      return{x:G.GATE.x+5,z:gz};}
    for(let i=0;i<300;i++){                      // erst vor dem Spieler suchen, damit er ihn gleich sieht, dann rundherum, dann weiter weg
      const a=i<120?P.yaw+G.rnd(-.6,.6):Math.random()*6.283,r=i>=220?G.rnd(8,22):G.rnd(NEAR[0],NEAR[1]),x=P.x+Math.sin(a)*r,z=P.z-Math.cos(a)*r;
      if(!okSpot(x,z)||(i<180&&G.losBlocked(P.x,P.z,x,z)))continue;
      return{x,z};}
    const sc=(x,z)=>-Math.abs(dist(x,z,P.x,P.z)-12);
    return findSpot(()=>false,sc)||{x:P.x,z:P.z};
  }

  /* ---------- Kevin hinstellen ---------- */
  function make(x,z){
    const d=data(),t=Object.assign({},G.ZT.KV,{dmg:d.dmg,xp:d.xp,coins:d.coins});
    slowT=slowN=0;slowX=x;slowZ=z;
    kev=fig=G.spawnFree('KV',x,z,1,{t,hp:Math.max(1,Math.round(d.frac*d.maxHp)),max:d.maxHp,speed:SPEED,kv:true,yaw:Math.atan2(P.x-x,P.z-z)});
    d.x=x;d.z=z;return kev;
  }
  /* Ist Kevin in dieser Welt, steht aber nicht da (Map-Reset, Neustart), kommt er an seinen letzten Platz zurück */
  function ensure(){
    const d=data();
    if(!d.active||d.world!==G.S.world){kev=null;return;}
    if(present())return;
    kev=fig=null;
    const ok=d.x>=1&&d.z>=1&&d.x<=WX-1&&d.z<=WZ-1&&!G.inLager(d.x,d.z)&&G.tileAt(d.x,d.z)!=='S';
    if(ok)make(d.x,d.z);else{const p=arriveSpot();make(p.x,p.z);}
  }

  /* ---------- Nebel ---------- */
  let fogT=0,fogDur=1,fogK=1;const clouds=[],GREY=[.66,.68,.71];
  function burst(x,z,dur,k,n){
    fogT=fogDur=dur;fogK=k;
    for(let i=0;i<n;i++){const a=Math.random()*6.283,v=G.rnd(1.2,7.5);
      clouds.push({x:x+Math.cos(a)*.5,y:G.rnd(.5,5),z:z+Math.sin(a)*.5,vx:Math.cos(a)*v,vy:G.rnd(-.15,1.1),vz:Math.sin(a)*v,s:G.rnd(.35,.95),g:G.rnd(.74,.92),life:0,max:dur*G.rnd(.75,1.15)});}
    if(clouds.length>96)clouds.splice(0,clouds.length-96);
    for(let i=0;i<12;i++)G.puff(x+G.rnd(-1.6,1.6),G.rnd(.4,4.5),z+G.rnd(-1.6,1.6),[.8,.82,.85],9);
  }

  /* Kommt Kevin 10 Sekunden lang nicht voran und ist weit weg, taucht er im Nebel in der Nähe des Spielers wieder auf */
  let slowT=0,slowN=0,slowX=0,slowZ=0;
  function unstick(dt){
    slowT+=dt;if(slowT<5)return;slowT=0;
    const z=kev,r=dist(z.x,z.z,P.x,P.z),moved=dist(z.x,z.z,slowX,slowZ);slowX=z.x;slowZ=z.z;
    if(z.frozen>0||P.invis>0||r<16||moved>=2){slowN=0;return;}
    if(++slowN<2)return;
    slowN=0;const p=summonSpot();if(dist(p.x,p.z,P.x,P.z)>r-6)return;
    burst(z.x,z.z,1,.3,10);z.x=p.x;z.z=p.z;z.yaw=Math.atan2(P.x-p.x,P.z-p.z);z.grow=.4;z.kvX=undefined;slowX=p.x;slowZ=p.z;burst(p.x,p.z,1.4,.5,14);
    G.noise(.7,.4,700);G.beep(70,.7,'sawtooth',.1,-20);G.toast('Kevin taucht im Nebel wieder auf!');
  }

  /* ---------- Rufen ---------- */
  function summon(){
    const d=data();if(d.active)return null;
    const base=G.damage()/(P.buff>0?2.5:1),inL=G.inLager(P.x,P.z);
    d.maxHp=Math.ceil(Math.max(HP_MIN,HP_HITS*base)/4)*4;       // durch 4 teilbar, damit die Schwellen glatt sind
    d.dmg=Math.round(Math.max(DMG_MIN,DMG_PART*G.maxHp()));
    d.xp=Math.round(XP_LEVELS*G.xpNeed());
    d.coins=Math.round(d.maxHp*COIN_PART);
    d.active=true;d.world=G.S.world;d.frac=1;d.jumps=0;
    const p=summonSpot();make(p.x,p.z);
    G.banner('Riesen-Kevin!');G.toast(inL?'Der Riesen-Kevin wartet draußen vor dem Tor!':'Der Riesen-Kevin ist da! Pass auf, er ist trickreich.');
    G.beep(58,1.5,'sawtooth',.16,-18);G.beep(87,1.1,'square',.06,-30);G.noise(.6,.35,500);
    burst(p.x,p.z,1.6,.7,18);hello=0;growlT=3;
    G.save();return kev;
  }
  function combine(){
    const d=data();if(d.active||d.scrolls<NEED)return false;
    if(mpGate('kevin:summon',[]))return true;   // 13.12.: Kevin kommt beim Gastgeber, für alle
    d.scrolls-=NEED;if(!summon()){d.scrolls+=NEED;return false;}
    return true;
  }
  /* 13.12. Mehrspieler (mods/mp.js): Kevin lebt nur beim Gastgeber (die Gäste sehen ihn als Spiegel). Wer ruft, zahlt die Rollen.
     Besiegt: jeder Mitspieler bekommt die volle Kevin-Belohnung (XP und Belohnung zum Aussuchen), auch wenn er Kevin schon einmal besiegt hat. */
  const mpGate=(n,a,o)=>{try{const m=G.shared.mp;return !!(m&&m.gate&&m.gate(n,a,o));}catch(e){return false;}};
  const mpRole=()=>{try{const m=G.shared.mp;return m&&m.online&&m.online()?m.role:null;}catch(e){return null;}};
  const mpWho=id=>{try{return G.shared.mp.nameOf(id);}catch(e){return'Ein Mitspieler';}};
  {const ME=G.mpEvents=G.mpEvents||{};
    ME['kevin:summon']={allow:()=>data().active?'Der Riesen-Kevin ist schon unterwegs.':true,
      fn:(x,i)=>{const d=data();
        if(mpRole()==='guest'){if(i.mine&&!i.late)d.scrolls=Math.max(0,d.scrolls-NEED);if(!i.late){G.banner('Riesen-Kevin!');G.toast((i.mine?'Du hast':mpWho(i.from)+' hat')+' den Riesen-Kevin gerufen! Er ist beim Gastgeber in Welt '+(G.S.world+1)+'.');}return;}
        if(i.mine)combine();else if(summon())G.toast(mpWho(i.from)+' hat den Riesen-Kevin gerufen!');}};
    ME['kevin:won']={fn:(x,i)=>{if(i.mine||mpRole()!=='guest')return;const d=data();d.kills++;d.rewards++;win={t:0,ban:false,xp:Math.round(XP_LEVELS*G.xpNeed())};G.save();}};}

  /* ---------- Sprung: Nebel-Explosion, Zombies, Kevin ist weg ---------- */
  function helpers(x,z,max){
    const key=HELP[Math.min(HELP.length-1,G.S.world)]||'N',a0=Math.random()*6.283;let live=0;
    for(const o of G.zombies)if(!o.dead)live++;
    for(let i=0;i<HELPERS&&live<max;i++){
      const a=a0+i*6.283/HELPERS;let px=x,pz=z;
      for(const r of[3.2,2.2,1.2]){const tx=x+Math.cos(a)*r,tz=z+Math.sin(a)*r;
        if(tx<1||tz<1||tx>WX-1||tz>WZ-1||G.tileAt(tx,tz)==='S'||G.inLager(tx,tz)||G.losBlocked(x,z,tx,tz))continue;
        if(G.tileAt(tx,tz)==='W'&&r>1.3)continue;
        px=tx;pz=tz;break;}
      G.spawnFree(key,px,pz,1,{yaw:Math.atan2(P.x-px,P.z-pz),kvHelp:true});G.puff(px,1,pz,[.8,.82,.85],6);live++;}
  }
  function jump(z){
    const d=data(),w=G.S.world,x=z.x,zz=z.z;
    d.jumps++;d.frac=TH[d.jumps-1];
    z.hp=d.frac*d.maxHp;z.dead=true;kev=fig=null;                 // der alte Körper verschwindet sofort
    const others=[];for(let i=0;i<G.WORLDS.length;i++)if(i!==w&&allowed(i))others.push(i);
    burst(x,zz,FOG_T,1,56);helpers(x,zz,others.length?ZMAX:ZMAX-1);   // bleibt Kevin auf dieser Karte, zählt er selbst mit
    G.noise(1.1,.55,700);G.beep(620,.9,'sine',.09,-540);G.beep(70,.8,'sawtooth',.1,-25);
    if(others.length){
      d.world=others[Math.floor(Math.random()*others.length)];d.x=d.z=0;
      G.toast('Kevin ist nach Welt '+(d.world+1)+' geflohen!');
    }else{
      const p=farSpot(x,zz);make(p.x,p.z);
      G.toast('Kevin ist ans andere Ende der Karte geflohen!');
    }
    G.save();
  }
  HOOK.hurt.push((z,dmg,byPlayer)=>{
    if(z!==kev)return;
    z.kx=z.kz=0;                                                    // lässt sich nicht wegschubsen
    const d=data();
    if(d.jumps<JUMPS){
      const floor=TH[d.jumps]*d.maxHp;
      if(z.hp<=floor){z.hp=floor;jump(z);return;}                   // bleibt genau auf der Schwelle, der Rest vom Schaden verfällt
    }else if(z.hp<=0&&!byPlayer)z.hp=1;                             // Zaun und Tiere können ihn nicht besiegen, das muss der Spieler tun
    d.frac=z.hp/d.maxHp;
  });

  /* ---------- Verhalten: nicht wegschubsen lassen, über die ganze Karte verfolgen ---------- */
  function chase(z,dt){
    z.aggro=true;
    const f=playerField(),b=blk,inL=G.inLager(P.x,P.z),cx=G.clamp(Math.floor(z.x),0,WX-1),cz=G.clamp(Math.floor(z.z),0,WZ-1),d0=f[cz*WX+cx];
    let tx=inL?GX:P.x,tz=inL?GZ:P.z;                                // ohne bekannten Weg oder kurz vor dem Ziel: geradeaus
    if(d0>2){let best=d0;
      for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
        if(!dx&&!dz)continue;const nx=cx+dx,nz=cz+dz;if(nx<0||nz<0||nx>=WX||nz>=WZ)continue;
        const v=f[nz*WX+nx];if(v<0||v>=best)continue;if(dx&&dz&&(b[cz*WX+nx]||b[nz*WX+cx]))continue;
        best=v;tx=nx+.5;tz=nz+.5;}}
    let mx=tx-z.x,mz=tz-z.z;const md=Math.hypot(mx,mz);
    if(md>.3||d0>2){
      mx/=md||1;mz/=md||1;
      if(z.kvSide>0){z.kvSide-=dt;const a=1.25*z.kvDir,c=Math.cos(a),s=Math.sin(a),ax=mx*c-mz*s;mz=mx*s+mz*c;mx=ax;}   // hängt er fest, weicht er seitlich aus
      const sp=z.speed*MOD.zSpeed*(G.tileAt(z.x,z.z)==='W'?.5:1);
      z.x+=mx*sp*dt;z.z+=mz*sp*dt;z.walk+=dt*sp*2.6;
      let a=Math.atan2(mx,mz)-z.yaw;while(a>Math.PI)a-=6.283;while(a<-Math.PI)a+=6.283;z.yaw+=G.clamp(a,-7*dt,7*dt);
      G.collide(z,.4,true);
      z.kvT=(z.kvT||0)+dt;
      if(z.kvT>=.8){if(z.kvX!==undefined&&Math.hypot(z.x-z.kvX,z.z-z.kvZ)<sp*.28&&!(z.kvSide>0)){z.kvSide=1.1;z.kvDir=Math.random()<.5?-1:1;}z.kvT=0;z.kvX=z.x;z.kvZ=z.z;}
    }
    z.wx=z.x;z.wz=z.z;z.wt=1;                                       // der Kern soll ihn nicht bummeln lassen
  }
  HOOK.zombie.push((z,dt,sees,dst)=>{
    if(!z.t||z.t.k!=='KV')return;
    try{
      if(z!==kev){if(!z.kv)z.dead=true;return;}                     // einen zweiten Kevin (etwa vom Blutmond) gibt es nicht
      z.kx=z.kz=0;
      if(sees){
        z.home.x=z.x;z.home.z=z.z;z.kvX=undefined;
        const r=Math.hypot(z.x-P.x,z.z-P.z);                         // dst ist von vor dem Schritt, deshalb neu messen
        if(r<KEEP&&r>.01){z.x=P.x+(z.x-P.x)/r*KEEP;z.z=P.z+(z.z-P.z)/r*KEEP;G.collide(z,.4,true);}   // nicht im Spieler stehen
      }else if(!(P.invis>0))chase(z,dt);
    }catch(e){err(e);}
  });

  /* Pfeile: Der Kern prüft Treffer nur bis 2,05 Blöcke Höhe. Was höher in den Riesen fliegt, trifft deshalb hier. */
  function arrows(dt){
    const sh=window.MVZ&&window.MVZ.shots,z=kev;if(!sh||!sh.length)return;
    const lo=z.y+2.05*z.grow,hi=z.y+2.05*SIZE*z.grow,top=z.y+1.5*SIZE*z.grow;
    for(const a of sh){
      if(!(a.life>0))continue;
      const dx=a.vx*dt,dz=a.vz*dt,l2=dx*dx+dz*dz;if(l2<1e-9)continue;
      const t=G.clamp(((z.x-a.x)*dx+(z.z-a.z)*dz)/l2,0,1),py=a.y+a.vy*dt*t;
      if(py<lo||py>hi||Math.hypot(a.x+dx*t-z.x,a.z+dz*t-z.z)>.7)continue;
      const head=py>top;if(a.fire)z.burn=20;
      a.life=0;z.byBow=true;G.hurtZombie(z,a.dmg*(head?1.5:1),true,head);z.byBow=false;G.SND.hit();
      if(z!==kev)return;                                            // er ist gerade gesprungen
    }
  }

  /* ---------- Zombie-Schriftrolle: fallen lassen, aufheben, zeichnen ---------- */
  const lying=[];
  function dropScroll(x,z){
    G.dropItem(x,z,{k:'zscroll'});
    const dr=G.drops[G.drops.length-1];if(dr&&dr.it&&dr.it.k==='zscroll')lying.push(dr);
    G.banner('Zombie-Schriftrolle!');G.toast('Ein Zombie hat eine Zombie-Schriftrolle verloren. Heb sie auf!');G.beep(196,.5,'triangle',.06,390);
  }
  function victory(z,reward,head){
    const d=data();
    if(!d.active||d.jumps<JUMPS){z.t=Object.assign({},z.t,{coins:0,xp:0});kev=null;return;}   // darf nicht sein: ensure() stellt ihn wieder hin
    if(reward){                                                     // genau die gemerkten XP, egal welche Boni gerade laufen
      const combo=P.comboT>0?P.combo+1:1,mul=G.xpMul()*(1+Math.min(combo-1,20)*.1)*(head?1.5:1);
      z.t=Object.assign({},z.t,{xp:mul>0?d.xp/mul:d.xp});}
    d.active=false;d.frac=0;d.kills++;d.rewards++;kev=null;
    win={t:0,ban:false,xp:reward?0:d.xp};
    try{if(mpRole()==='host')G.shared.mp.syncEvent('kevin:won',{});}catch(e){}
    burst(z.x,z.z,1.2,.4,14);
  }
  const onKill=(z,reward,head)=>{
    if(z.kv){if(z===kev)victory(z,reward,head);return;}
    if(!reward||(z.t&&z.t.k==='KV'))return;                         // Kevin selbst lässt keine Rolle fallen
    if(api.rng()<CHANCE*G.luck())dropScroll(z.x,z.z);
  };
  HOOK.kill.push(onKill);
  function addScrolls(n){const d=data();d.scrolls=Math.max(0,d.scrolls+Math.floor(n||0));return d.scrolls;}
  HOOK.takeItem.push((it,x,z)=>{
    if(!it||it.k!=='zscroll')return undefined;
    try{
      const i=lying.findIndex(l=>l.it===it);if(i>=0)lying.splice(i,1);
      const n=addScrolls(1);
      G.floatText(x,1.2,z,'+1 Zombie-Schriftrolle','gain');G.SND.quest();
      G.toast(n>=NEED?'Du hast '+n+' Zombie-Schriftrollen! Im Inventar unter „Kevin“ kannst du den Riesen-Kevin rufen.':'Zombie-Schriftrolle gefunden! Du hast jetzt '+n+' von '+NEED+'. Schau im Inventar unter „Kevin“.');
    }catch(e){err(e);}
    return true;});
  HOOK.dropDraw.push((d,dyn,dynT)=>{
    if(d.it.k!=='zscroll')return false;
    const m=M.mul(M.tr(d.x,.45+.07*Math.sin(G.time*3+d.x),d.z),M.ry(G.time*1.4)),g=[.3,.95,.32];
    dyn.box(m,-.26,-.09,-.09,.26,.09,.09,[.16,.2,.15]);dyn.box(m,-.3,-.11,-.11,-.24,.11,.11,[.06,.08,.06]);dyn.box(m,.24,-.11,-.11,.3,.11,.11,[.06,.08,.06]);
    dyn.box(m,-.05,-.1,-.1,.05,.1,.1,g);
    dynT.box(null,d.x-.07,.8,d.z-.07,d.x+.07,16,d.z+.07,g,.42);
    return true;});

  /* ---------- Belohnung geben, so wie Shop und Aufheben im Kern ---------- */
  const hasSword=i=>{const S=G.S;return S.ownS.includes(i)||(!!S.drop&&S.drop.sword===i)||S.corpses.some(c=>c.sword===i);};
  const hasBow=i=>G.S.ownB.includes(i);
  const hasArmor=(t,s)=>G.S.armor[s]===t||G.S.spareA.some(q=>q[0]===t&&q[1]===s);
  function give(kind,i,j){
    const S=G.S,d=data();if(d.rewards<1)return false;
    if(kind==='s'){
      const w=G.SWORDS[i];if(!w||hasSword(i))return false;
      const oldS=S.sword,oldD=S.disarmed,before=G.damage();
      S.ownS.push(i);S.boughtSword=true;S.sword=i;S.disarmed=false;
      const better=oldD||G.damage()>before;if(!better){S.sword=oldS;S.disarmed=oldD;}      // nur in die Hand, wenn es stärker ist
      G.toast(w.name+' gehört jetzt dir'+(better?' und ist in deiner Hand.':'. Es liegt im Inventar.'));
    }else if(kind==='b'){
      const b=G.BOWS[i];if(!b||hasBow(i))return false;
      if(!G.giveTool('bow')){G.toast('Kein Platz in deinen Slots für einen Bogen. Iss erst etwas auf.');G.SND.no();return false;}   // sucht wie der Shop einen freien Slot
      const oldB=S.bow,before=oldB>=0?G.bowDamage():-1;
      S.ownB.push(i);S.bow=i;if(G.bowDamage()<=before)S.bow=oldB;
      G.toast(b.name+' gehört jetzt dir.'+(S.arrows.reduce((a,c)=>a+c,0)?'':' Vergiss die Pfeile nicht. Die gibt es im Shop.'));
    }else if(kind==='a'){
      if(!G.AMATS[i-1]||!G.APIECES[j]||hasArmor(i,j))return false;
      if(!G.pickDrop({x:P.x,z:P.z,it:{k:'armor',t:i,s:j}}))return false;
      G.toast(G.armorItem(i,j).name+' gehört jetzt dir'+(S.armor[j]===i?' und ist gleich angezogen.':'. Es liegt im Inventar.'));
    }else if(kind==='z'){
      if(!(i>=0&&i<S.books.length)||S.books[i])return false;
      if(!G.pickDrop({x:P.x,z:P.z,it:{k:'book',n:i}}))return false;
    }else return false;
    d.rewards--;G.resetSig();G.SND.quest();G.save();
    return true;
  }

  /* ---------- Inventar-Tab ---------- */
  G.css('.kvcat{display:flex;flex-wrap:wrap;gap:6px}.kvcat button{flex:1 1 0;min-width:0;padding-left:6px;padding-right:6px}.kvcat button.on{background:var(--paper);color:#1b241d;border-bottom-color:#a59f86}.row.kvhave{opacity:.5}');
  const CATS=[['s','Schwerter'],['b','Bögen'],['a','Rüstung'],['z','Zauberbücher']];
  const icon=(key,rows,pal)=>{const u=G.sprite(key,rows,pal);return u?G.ic(u):G.swt(pal.g);};
  const scrollIcon=()=>icon('kvscroll',["........","k......k","kddggddk","kdlggldk","kddggddk","kdlggldk","k......k","........"],{k:'#161d16',d:'#4b5c49',l:'#33402f',g:'#45e04b'});
  const kevIcon=()=>icon('kvface',["..bbbb..",".bbbbbb.","bbbbbbbB",".gggggg.",".gyggyg.",".gggggg.",".gkwwkg.","..oooo.."],{b:'#2157d9',B:'#14389a',g:'#5cab42',y:'#f7e64d',k:'#17330f',w:'#f5f5eb',o:'#ed8021'});
  function rewardRows(){
    const S=G.S;let h='';
    const pick=(key,have)=>have?G.act('Hast du schon','kevin:take:'+key,true):armed===key?G.btn('Wirklich nehmen?','kevin:take:'+key):G.act('Nehmen','kevin:take:'+key);
    const line=(have,ic,name,small,key)=>{const r=G.row(false,ic,name,small,pick(key,have));return have?r.replace('class="row','class="row kvhave'):r;};
    if(cat==='b'){
      h+=G.grp('Bögen · der beste steht oben');
      for(let i=G.BOWS.length-1;i>=0;i--){const b=G.BOWS[i];h+=line(hasBow(i),G.ic(G.bowIcon(i)),b.name,'Schaden +'+G.fmt(b.dmg)+' · spannt in '+G.tr1(b.t)+' s'+(b.fire?' · Zombies brennen 20 s lang':''),'b:'+i);}
    }else if(cat==='a'){
      for(let t=G.AMATS.length;t>=1;t--){h+=G.grp('Rüstung · '+G.AMATS[t-1][0]);
        for(let s=0;s<G.APIECES.length;s++){const a=G.armorItem(t,s);h+=line(hasArmor(t,s),G.swt(a.col),a.name,'+'+G.fmt(a.hp)+' ♥ · '+G.tr1(a.red*100)+' % weniger Schaden','a:'+t+':'+s);}}
    }else if(cat==='z'){
      h+=G.grp('Zauberbücher · sie wirken für immer');
      for(let i=0;i<S.books.length;i++){const b=BOOKS[i]||{name:'Zauberbuch '+(i+1),t:''};h+=line(!!S.books[i],G.swt('#8a5cf0'),b.name,b.t,'z:'+i);}
    }else{
      h+=G.grp('Schwerter · das beste steht oben');
      for(let i=G.SWORDS.length-1;i>=0;i--){const w=G.SWORDS[i];h+=line(hasSword(i),G.ic(G.swordIcon(i)),w.name,'Schaden +'+G.fmt(w.dmg),'s:'+i);}
    }
    return h;
  }
  G.invTab({id:'kevin',label:'Kevin',render(){
    try{
      const d=data(),S=G.S,miss=NEED-d.scrolls;
      let h=G.grp('Zombies lassen ganz selten eine Zombie-Schriftrolle fallen. Mit '+NEED+' Stück rufst du den Riesen-Kevin, und wer ihn besiegt, darf sich einen Gegenstand aussuchen, egal welchen.');
      let info=G.row(d.scrolls>=NEED,scrollIcon(),'Zombie-Schriftrollen: '+d.scrolls+' von '+NEED,
        d.active?'Kevin ist schon unterwegs. Besiege ihn zuerst.':miss>0?(miss===1?'Dir fehlt noch 1 Rolle.':'Dir fehlen noch '+miss+' Rollen.'):'Das reicht. Kevin wird so stark, wie du gerade bist.',
        G.act('Kombinieren und Kevin rufen','kevin:summon',d.active||d.scrolls<NEED));
      if(d.active)info+=G.row(true,kevIcon(),'Riesen-Kevin ist in Welt '+(d.world+1)+(d.world===S.world?' · das ist deine Welt':''),
        pct(d)+' % Leben ('+G.fmt(Math.ceil(d.frac*d.maxHp))+' von '+G.fmt(d.maxHp)+' ♥) · Sprung '+d.jumps+' von '+JUMPS+(d.world===S.world?'':' · Reise durch ein Portal zu ihm.'),'');
      info+=G.row(false,d.active?'':kevIcon(),'So läuft der Kampf','Immer wenn Kevin ein Viertel seines Lebens verloren hat, flieht er im Nebel in eine andere Welt und ruft Zombies. Erst nach '+JUMPS+' Sprüngen kannst du ihn besiegen.'+(d.kills?' Du hast ihn schon '+d.kills+'-mal besiegt.':''),'');
      if(d.rewards>0){                                              // die Belohnung steht oben, damit man sie am Handy gleich sieht
        h+=G.grp('Belohnung: Wähle einen Gegenstand deiner Wahl.'+(d.rewards>1?' Du darfst noch '+d.rewards+'-mal wählen.':''));
        h+='<div class="kvcat">'+CATS.map(c=>'<button type="button" class="ghost'+(c[0]===cat?' on':'')+'" data-a="kevin:cat:'+c[0]+'">'+c[1]+'</button>').join('')+'</div>';
        h+=rewardRows()+G.grp('Zombie-Schriftrollen und Kevin');
      }
      h+=info;
      return h;
    }catch(e){err(e);return G.row(false,'','Hier ist etwas schiefgegangen.','','');}
  }});
  HOOK.shopAct.push((k,a)=>{
    if(k!=='kevin')return false;
    if(a[1]==='summon'){armed='';if(combine())G.setState('play');}
    else if(a[1]==='cat'){armed='';if(CATS.some(c=>c[0]===a[2]))cat=a[2];}
    else if(a[1]==='take'){
      const key=a.slice(2).join(':');
      if(armed!==key)armed=key;                                     // erster Klick fragt nach, zweiter Klick gibt den Gegenstand
      else{armed='';give(a[2],+a[3],+a[4]);}}
    return true;});

  /* ---------- Ablauf ---------- */
  HOOK.world.push(i=>{
    kev=fig=null;win=null;clouds.length=0;fogT=0;lying.length=0;hello=0;
    const d=data();
    if(d.active&&d.world===i){const p=arriveSpot();make(p.x,p.z);hello=2.5;}
  });
  HOOK.start.push(()=>{win=null;armed='';ensure();if(present())hello=2.5;});
  HOOK.reset.push(()=>{
    ensure();
    for(const l of lying)if(G.drops.indexOf(l)<0)G.drops.push(l);  // eine Zombie-Schriftrolle geht beim Map-Reset nicht verloren
  });
  HOOK.death.push(()=>{fogT=0;});
  HOOK.update.push(dt=>{
    armed='';
    const d=data();
    if(fogT>0){
      fogT-=dt;const k=fogK*G.clamp(Math.min((fogDur-fogT)/.2,fogT/Math.min(1.5,fogDur*.5)),0,1);
      MOD.fog[0]*=Math.min(1,1+(1.5/MOD.fog[0]-1)*k);MOD.fog[1]*=Math.min(1,1+(10/MOD.fog[1]-1)*k);
      const mx=Math.max(MOD.sky[0],MOD.sky[1],MOD.sky[2])/.95;
      for(let i=0;i<3;i++){const s=MOD.sky[i];if(s>.001)MOD.sky[i]*=1+(GREY[i]*mx/s-1)*k;}
    }
    if(clouds.length){
      const dec=Math.exp(-1.5*dt);let old=false;
      for(const c of clouds){c.life+=dt;c.x+=c.vx*dt;c.y+=c.vy*dt;c.z+=c.vz*dt;c.vx*=dec;c.vz*=dec;c.vy*=dec;c.s+=dt*.45;if(c.life>=c.max)old=true;}
      if(old)for(let i=clouds.length-1;i>=0;i--)if(clouds[i].life>=clouds[i].max)clouds.splice(i,1);
    }
    if(d.active){
      if(d.world===G.S.world){
        if(!present())ensure();
        if(kev)arrows(dt);
        if(kev){d.frac=kev.hp/d.maxHp;d.x=kev.x;d.z=kev.z;unstick(dt);
          growlT-=dt;if(growlT<=0){growlT=G.rnd(5,9);const r=dist(kev.x,kev.z,P.x,P.z);if(r<28)G.beep(G.rnd(42,56),.7,'sawtooth',.03+.05*(1-r/28),-12);}}
        if(hello>0){hello-=dt;if(hello<=0)G.toast('Der Riesen-Kevin ist in dieser Welt. Such ihn!');}
      }else{
        kev=null;checkT-=dt;
        if(checkT<=0){checkT=1;
          if(!allowed(d.world)){d.world=G.S.world;const p=arriveSpot();make(p.x,p.z);G.toast('Kevin ist zu dir nach Welt '+(d.world+1)+' gekommen!');}}   // falls der Spieler dort nicht mehr hin darf
      }
    }
    if(win){
      win.t+=dt;
      if(!win.ban&&win.t>.05){win.ban=true;G.banner('Kevin besiegt!');
        G.SND.quest();[523,659,784,1047].forEach((f,i)=>setTimeout(()=>G.beep(f,.22,'square',.05),260+i*130));
        if(win.xp)G.gainXp(win.xp);G.save();}
      if(win.t>2){win=null;if(d.rewards>0){G.toast('Wähle deine Belohnung!');G.openInv('kevin');}}
    }
  });
  HOOK.hud.push(st=>{
    const d=data();
    if(d.active)st.push('Kevin: Welt '+(d.world+1)+' · '+pct(d)+' % Leben · Sprung '+d.jumps+' von '+JUMPS);
    if(d.rewards>0&&!win)st.push('Kevin-Belohnung wartet im Inventar');
  });
  HOOK.render.push((dyn,dynT)=>{
    /* grüne Hände und Schuhe, mit denselben Winkeln wie Arme und Beine im Kern */
    const z=fig;
    if(z&&!z.dead&&G.zombies.indexOf(z)>=0){
      let s=z.grow*SIZE;if(z.dying>0)s*=Math.max(.05,z.dying/.35);
      const base=M.mul(M.tr(z.x,z.y,z.z),M.ry(z.yaw)),arm=-1.45-(z.wind>0?.7:0)+Math.sin(G.time*2+z.walk)*.06,leg=z.frozen>0?0:Math.sin(z.walk*3)*.55;
      for(const sd of[-1,1]){
        let m=M.mul(base,M.mul(M.tr(sd*.41*s,1.42*s,0),M.rx(sd<0?arm:arm+.08)));
        dyn.box(m,-.115*s,-.72*s,-.115*s,.115*s,-.52*s,.115*s,SKIN);
        m=M.mul(base,M.mul(M.tr(sd*.15*s,.75*s,0),M.rx(sd*leg)));
        dyn.box(m,-.135*s,-.75*s,-.135*s,.135*s,-.62*s,.19*s,[.12,.12,.14]);
      }
    }
    for(const c of clouds){const t=c.life/c.max,al=.46*Math.min(1,c.life/.12)*(1-t*t),g=c.g;
      if(al>.01)dynT.box(null,c.x-c.s,c.y-c.s*.7,c.z-c.s,c.x+c.s,c.y+c.s*.7,c.z+c.s,[g,g,g+.03],al);}
  });

  if(G.achDef)G.achDef('kevin1','Kevin-Jäger','Besiege den Riesen-Kevin',()=>data().kills>=1,5);

  /* Für Tests und andere Mods. give(n) schenkt Zombie-Schriftrollen, summon() ruft Kevin ohne Rollen. */
  api.summon=summon;api.combine=combine;api.onKill=onKill;api.give=n=>addScrolls(n===undefined?1:n);
  Object.defineProperties(api,{
    active:{enumerable:true,get:()=>!!data().active},
    world:{enumerable:true,get:()=>{const d=data();return d.active?d.world:-1;}},
    scrolls:{enumerable:true,get:()=>data().scrolls},
    current:{enumerable:true,get:()=>present()?kev:null},
    state:{enumerable:true,get:data}});
  G.shared.kevin=api;
});
