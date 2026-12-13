/* Mini-Boss „Butterbirne“, der erste Bruder des Zombiebosses. Er erscheint in Welt 2 in der Mitte der Map,
   sobald alle Spawner zerstört sind, und bringt den Blutmond mit. Sehr langsam, sehr stark, sehr viel Leben.
   Phase 1: Er wirft Zombie-Leichen. Phase 2 (unter 50 % Leben): dazu Giftwolken, in denen man nichts sieht.
   Regeln stehen in MODS.md. Für Tests und andere Mods: G.shared.boss */
MVZ.mod('boss',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;

  /* ================= Werte ================= */
  const NAME='Butterbirne';                            // Name des Mini-Bosses
  const TITLE='der erste Bruder des Zombiebosses';
  const ACH_NAME='Butterbirnen-Bezwinger',ACH_TEXT='Besiege '+NAME+', den ersten Bruder des Zombiebosses';
  const WORLD=1;                                       // Welt 2
  const HP=40000,DMG=250,ROLL=3,SPEED=1.1,XP=5000,SIZE=2.2;
  const MID=[42,40],SPOT_R=1.2;                        // Mitte der Map und Platz, den er zum Erscheinen braucht
  const BODY_R=.75;                                    // so viel Abstand hält er zu Mauern
  const GATE_WAIT=4.5;                                 // so weit vor dem Lager-Tor wartet er (mit dem Schwert reicht man vom Lager aus nicht hin)
  const APPEAR=2.5;                                    // Sekunden zwischen dem letzten Spawner und seinem Auftritt
  const PHASE2=.5;                                     // Phase 2 beginnt unter 50 % Leben
  const THROW={p1:[4,6],p2:[5,7],lift:.7,fly:1.4,range:34,r:2.2,dmg:150,size:1.2,lie:2.5};
  const CLOUD={every:5,first:2,warn:1.5,r:4,life:12,max:6,dps:40,step:.5,near:3,fade:.8,range:34};
  const LOOT={stones:3,coins:5000,heaps:5,steaks:2,armor:3,book:.25};
  const LOOT_RINGS=[[1.7,8],[2.9,13],[4.1,18]];            // [Abstand zum Boss, Plätze]
  const BLOOD_SKY=[.36,.04,.05],POISON=[.34,.6,.18];

  /* ================= Zustand ================= */
  let boss=null,phase=1,armed=true,appearT=-1,checkT=0;
  let throwT=5,lift=0,cloudT=CLOUD.first,tickT=0,inside=false,inK=0,fogOff=0;
  let wantBlood=false,bloodK=0,bloodT=0;
  const flying=[],landed=[],clouds=[],later=[];        // later: Meldungen, die etwas später kommen [Sekunden, Funktion]
  let loot=[];
  const alive=()=>!!boss&&!boss.dead&&!(boss.dying>0);
  const lerp=(a,b,t)=>a+(b-a)*t,sm=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
  const data=()=>G.data('boss',{kills:0});
  /* 13.12. Mehrspieler: Der Gastgeber lässt den Boss erscheinen und rechnet ihn. Ein Gast in derselben Welt nimmt den Spiegel als „seinen“ Boss
     (Leiste, Phase, Blutmond) und bekommt beim Sieg Zähler, Beute und Erfolg selbst. Stirbt nur einer, heilt sich der Boss nicht. */
  const mpGuest=()=>{try{const m=G.shared.mp;return !!(m&&m.guestHere&&m.guestHere());}catch(e){return false;}};
  const mpOthers=()=>{try{const m=G.shared.mp;return !!(m&&m.othersAlive&&m.othersAlive());}catch(e){return false;}};
  const mirror=()=>{for(const z of G.zombies)if(z.net&&z.t===TYPE&&!z.dead&&!(z.dying>0))return z;return null;};

  /* ================= Aussehen ================= */
  const TYPE=G.ZT.B1={k:'B1',name:NAME,hp:HP,dmg:DMG,roll:ROLL,coins:0,xp:XP,speed:SPEED,size:SIZE};
  let throwDmg=THROW.dmg,cloudDps=CLOUD.dps;
  const BASE={leg:[.25,.16,.4],arm:[.24,.5,.24],body:[.42,.2,.56],head:[.29,.57,.26]};          // dunkelgrün und violett
  G.ZCOLS.B1={leg:BASE.leg.slice(),arm:BASE.arm.slice(),body:BASE.body.slice(),head:BASE.head.slice()};
  const C={eye:[1,.1,.05],pup:[1,.9,.4],dark:[.05,.03,.07],brow:[.13,.07,.18],bone:[.88,.84,.7],bone2:[.7,.64,.5],gold:[.86,.66,.15],gem:[.92,.1,.16],
    cape:[.27,.1,.36],cape2:[.36,.14,.48],iron:[.21,.21,.26],belt:[.1,.08,.09]};
  const CAPE_L=[.95,.7,1.05,.8];
  const glowA=[0,0,0],glowB=[0,0,0],glowC=[0,0,0],capeA=[0,0,0],capeB=[0,0,0],keep=[1,1,1];
  /* Farbe, die trotz rotem Licht so aussieht, wie sie gemeint ist (für Leuchtendes: Augen, Gift, Warnkreis) */
  function lit(out,c){const L=MOD.light;out[0]=c[0]/Math.max(.25,L[0]);out[1]=c[1]/Math.max(.25,L[1]);out[2]=c[2]/Math.max(.25,L[2]);return out;}
  /* Der Boss behält bei Blutmond zum großen Teil seine eigenen Farben, damit man ihn gut erkennt */
  function own(out,c){out[0]=c[0]*keep[0];out[1]=c[1]*keep[1];out[2]=c[2]*keep[2];return out;}
  function tune(){const L=MOD.light,z=G.ZCOLS.B1;for(let j=0;j<3;j++)keep[j]=1/Math.pow(Math.max(.25,L[j]),.7);
    for(const k in BASE)own(z[k],BASE[k]);}
  G.ZFACES.B1=(mesh,b,s,al)=>{
    const bx=(x0,y0,z0,x1,y1,z1,c)=>mesh.box(b,x0*s,y0*s,z0*s,x1*s,y1*s,z1*s,c,al);
    const sym=(x0,y0,z0,x1,y1,z1,c)=>{bx(x0,y0,z0,x1,y1,z1,c);bx(-x1,y0,z0,-x0,y1,z1,c);};
    const e=lit(glowA,C.eye),p=lit(glowB,C.pup),c1=own(capeA,C.cape),c2=own(capeB,C.cape2);
    /* Gesicht: rote Augen, böse Brauen, Maul mit Hauern */
    sym(.04,1.71,.26,.21,1.89,.268,C.dark);sym(.06,1.74,.262,.19,1.86,.282,e);sym(.11,1.77,.264,.14,1.83,.288,p);
    sym(.03,1.855,.26,.13,1.905,.3,C.brow);sym(.12,1.89,.26,.24,1.94,.3,C.brow);
    bx(-.17,1.555,.26,.17,1.66,.27,C.dark);sym(.1,1.555,.262,.15,1.63,.288,C.bone);sym(.02,1.615,.262,.07,1.66,.28,C.bone);
    /* Hörner */
    sym(.26,1.8,-.08,.42,1.95,.08,C.bone);sym(.38,1.9,-.065,.5,2.2,.065,C.bone);sym(.4,2.2,-.045,.48,2.42,.045,C.bone2);
    /* Krone (unter der Weihnachtsmütze wäre sie nicht zu sehen) */
    if(!G.S.xmas){bx(-.285,2.02,-.285,.285,2.1,.285,C.gold);sym(.19,2.1,.19,.285,2.27,.285,C.gold);sym(.19,2.1,-.285,.285,2.27,-.19,C.gold);
      bx(-.06,2.1,.2,.06,2.33,.285,C.gold);bx(-.035,2.035,.285,.035,2.09,.3,C.gem);}
    /* Schulterplatten, Gürtel, Rippen */
    sym(.28,1.38,-.2,.58,1.6,.2,C.iron);sym(.4,1.6,-.06,.5,1.78,.06,C.bone);
    bx(-.31,.74,-.17,.31,.87,.17,C.belt);bx(-.08,.76,.17,.08,.86,.19,C.bone);
    for(let i=0;i<3;i++)bx(-.14-.03*i,1.26-i*.13,.16,.14+.03*i,1.31-i*.13,.176,C.bone);
    /* zerrissener Umhang, weht leicht */
    bx(-.36,1.38,-.27,.36,1.6,-.15,c2);
    const t=G.time;
    for(let i=0;i<4;i++){const m=M.mul(b,M.mul(M.tr((-.2475+i*.165)*s,1.42*s,-.2*s),M.rx(.16+.09*Math.sin(t*1.7+i*1.3))));
      mesh.box(m,-.0825*s,-CAPE_L[i]*s,-.03*s,.0825*s,0,.03*s,i%2?c2:c1,al);}
  };

  /* ================= Anzeige ================= */
  G.css('#bossBar{position:absolute;top:64px;left:calc(min(300px,42vw) + 20px);right:calc(min(300px,42vw) + 20px);display:flex;justify-content:center;transition:top .2s}'+
    '@media (max-width:940px){#bossBar{left:218px}}'+
    '#bossBar .plate{width:100%;max-width:460px;padding:5px 10px 8px;border-color:#7a1512}'+
    '#bossBar .bh{display:flex;justify-content:space-between;align-items:baseline;gap:12px;white-space:nowrap}'+
    '#bossBar .bh b{font:700 15px var(--f-display);color:#ff8a80;letter-spacing:.03em;overflow:hidden;text-overflow:ellipsis}'+
    '#bossBar .bh span{font-size:14px;color:var(--gold)}'+
    '#bossBar .bh small{display:none}'+
    '#bossBar .bb{position:relative;height:18px;margin-top:3px;background:#2a0d0c;border:2px solid #000}'+
    '#bossBar .bb i{position:absolute;inset:0 auto 0 0;width:100%;background:#c2302b}'+
    '#bossBar.p2 .bb i{background:#5a9a2c}'+
    '#bossBar .bb u{position:absolute;left:50%;top:-4px;bottom:-4px;width:2px;margin-left:-1px;background:var(--paper);opacity:.75}'+
    '#bossBar .bb em{position:absolute;inset:0;display:grid;place-items:center;font-style:normal;font-size:13px;line-height:1;text-shadow:0 1px 0 #000}'+
    'body.touch #bossBar{top:36px;left:252px;right:calc(min(230px,36vw) + 8px)}'+
    'body.touch #bossBar .plate{max-width:300px;padding:2px 7px 4px}'+
    'body.touch #bossBar .bh{gap:6px}'+
    'body.touch #bossBar .bh b{font-size:10px}'+
    'body.touch #bossBar .bh span{font-size:10px}'+
    'body.touch #bossBar .bh small{display:inline;font-size:10px}'+
    'body.touch #bossBar .bb{height:8px;margin-top:1px;border-width:1px}'+
    'body.touch #bossBar .bb u{top:-2px;bottom:-2px}'+
    'body.touch #bossBar .bb em{display:none}'+
    '#bossWarn{position:absolute;left:50%;top:64%;transform:translateX(-50%);padding:5px 14px;font:700 17px var(--f-body);white-space:nowrap;color:#fff;text-shadow:0 1px 0 #000;background:rgba(160,24,18,.9);border:2px solid #000;animation:bossBlink .5s steps(2,jump-none) infinite}'+
    '#bossWarn.gas{background:rgba(46,112,24,.92)}'+
    '@keyframes bossBlink{from{opacity:1}to{opacity:.62}}'+
    'body.touch #bossWarn{top:auto;bottom:104px;font-size:13px;padding:3px 10px}'+
    '#bossFog{position:absolute;inset:0;z-index:-1;opacity:0;transition:opacity .4s linear;background:radial-gradient(ellipse at center,rgb(98,160,52),rgb(52,112,30))}'+
    '#bossFog.on{opacity:.8}');
  const fogEl=G.hud('<div id="bossFog" hidden></div>');
  const warnEl=G.hud('<div id="bossWarn" hidden></div>');
  const WARN=['','Achtung, Leiche! Lauf weg!','Giftwolke! Lauf heraus!','Hier kommt Gift! Lauf weg!'];
  let warnNow=0;
  function warn(k){if(k===warnNow)return;warnNow=k;warnEl.hidden=!k;if(k){warnEl.textContent=WARN[k];warnEl.className=k>1?'gas':'';}}
  const barEl=G.hud('<div id="bossBar" hidden><div class="plate"><div class="bh"><b></b><span><i></i><small></small></span></div><div class="bb"><i></i><u></u><em></em></div></div></div>');
  const elName=barEl.querySelector('.bh b'),elPhase=barEl.querySelector('.bh span i'),elPct=barEl.querySelector('.bh small'),elFill=barEl.querySelector('.bb i'),elTxt=barEl.querySelector('.bb em');
  elName.textContent=NAME;elPhase.style.fontStyle='normal';
  const num=n=>Math.max(0,Math.ceil(n)).toLocaleString('de-DE');
  let barSig='',barTop=0;
  function bar(){
    if(!alive()){if(!barEl.hidden){barEl.hidden=true;barSig='';}return;}
    if(barEl.hidden)barEl.hidden=false;
    /* Platz machen: Die Leiste rutscht unter die Event-Tafel (gleiche Stelle) und am Handy unter Meldungen, die dort oben erscheinen */
    let top=0;const ev=G.shared.events,pl=ev&&ev.active?G.$('evPlate'):null,to=G.touch?G.$('toast'):null;
    if(pl&&!pl.hidden)top=pl.getBoundingClientRect().bottom+4;
    if(to&&!to.hidden)top=Math.max(top,to.getBoundingClientRect().bottom+4);
    top=Math.round(top);if(top!==barTop){barTop=top;barEl.style.top=top?top+'px':'';}
    const hp=Math.max(0,Math.ceil(boss.hp)),sig=hp+'|'+phase;
    if(sig===barSig)return;barSig=sig;
    const f=G.clamp(boss.hp/boss.max,0,1);
    elFill.style.width=(f*100)+'%';elTxt.textContent=num(boss.hp)+' / '+num(boss.max)+' ♥';
    elPhase.textContent='Phase '+phase;elPct.textContent=' · '+Math.ceil(f*100)+' %';
    const cls=phase===2?'p2':'';if(barEl.className!==cls)barEl.className=cls;
  }
  function setFog(on){
    if(on===inside)return;inside=on;
    if(on){fogEl.hidden=false;void fogEl.offsetWidth;fogEl.className='on';fogOff=0;}
    else{fogEl.className='';fogOff=.6;tickT=0;}
  }

  /* ================= Blutmond ================= */
  function blood(on){
    wantBlood=on;bloodT=0;
    const c=G.shared.clock;if(c&&c.forceBlood){try{c.forceBlood(on);}catch(e){console.error('Mod-Fehler',e);}}
  }
  /* Ersatz, solange der Tag-Nacht-Mod forceBlood nicht kennt: ein großer roter Mond tief im Nordosten */
  const MOON=(()=>{const d=[.3,.42,-.86],l=Math.hypot(d[0],d[1],d[2]);d[0]/=l;d[1]/=l;d[2]/=l;
    const r=[-d[2],0,d[0]],rl=Math.hypot(r[0],r[2]);r[0]/=rl;r[2]/=rl;
    const u=[d[1]*r[2]-d[2]*r[1],d[2]*r[0]-d[0]*r[2],d[0]*r[1]-d[1]*r[0]];
    const m=new Float32Array(16);m[0]=r[0];m[1]=r[1];m[2]=r[2];m[4]=u[0];m[5]=u[1];m[6]=u[2];m[8]=d[0];m[9]=d[1];m[10]=d[2];m[15]=1;
    return{m,d,l:.64+.36*Math.max(0,-(d[0]*.459+d[1]*.816+d[2]*.408))-.05*d[1]};})();   // so hell zeichnet der Kern die Fläche
  const CRATERS=[[-.4,.34,.24],[.38,-.2,.2],[.1,.55,.13],[-.22,-.48,.17],[.5,.4,.1]];
  const mc=[0,0,0];
  function moonSq(mesh,cx,cy,h,r,g,b,k){const s=MOD.sky,l=MOON.l;mc[0]=lerp(s[0],r,k)/l;mc[1]=lerp(s[1],g,k)/l;mc[2]=lerp(s[2],b,k)/l;mesh.box(MOON.m,cx-h,cy-h,0,cx+h,cy+h,0,mc);}
  HOOK.sky.push((mesh,ex,ey,ez)=>{
    if(bloodK<=0)return;
    const k=sm(bloodK),m=MOON.m,d=MOON.d,R=300,sz=24;
    m[12]=ex+d[0]*R;m[13]=ey+d[1]*R;m[14]=ez+d[2]*R;
    moonSq(mesh,0,0,sz*1.5,1,.17,.12,k*.3);moonSq(mesh,0,0,sz,1,.17,.12,k);
    for(const c of CRATERS)moonSq(mesh,c[0]*sz,c[1]*sz,c[2]*sz,.66,.07,.06,k);
  });

  /* ================= Platz suchen, erscheinen, verschwinden ================= */
  const probe={x:0,y:0,z:0};
  function fits(x,z,r){
    if(x<2||z<2||x>G.WX-2||z>G.WZ-2||G.tileAt(x,z)!=='G'||G.inLager(x,z))return false;
    probe.x=x;probe.z=z;probe.y=0;G.collide(probe,r,true);
    return Math.hypot(probe.x-x,probe.z-z)<.02;
  }
  /* von der Mitte in immer größeren Ringen nach außen */
  function spot(){
    if(fits(MID[0],MID[1],SPOT_R))return[MID[0],MID[1]];
    for(let r=1;r<=70;r++){const n=Math.ceil(6.283*r);
      for(let i=0;i<n;i++){const a=i/n*6.283,x=MID[0]+Math.cos(a)*r,z=MID[1]+Math.sin(a)*r;if(fits(x,z,SPOT_R))return[x,z];}}
    return null;
  }
  function clearFight(){flying.length=0;landed.length=0;clouds.length=0;lift=0;setFog(false);warn(0);}
  function appear(){
    if(alive())return boss;
    const p=spot();if(!p)return null;
    clearFight();blkOk=false;flowT=0;
    boss=G.spawnFree('B1',p[0],p[1],1,{boss:true,speed:SPEED,y:-SIZE*2,yaw:Math.atan2(P.x-p[0],P.z-p[1])});
    /* Leben wächst mit dem Spieler wie bei Kevin: mindestens 40.000, sonst das 120-Fache seines Schadens (ohne die 2,5×-Fähigkeit) */
    if(boss){const hp=Math.max(HP,Math.round(120*G.damage()/(P.buff>0?2.5:1)));boss.hp=boss.max=hp;}
    /* Schaden wächst auch mit: Nahkampf 30 % vom Leben des Spielers, Leiche 18 %, Gift 5 % pro Sekunde, nie unter den Grundwerten */
    {const mh=G.maxHp();TYPE.dmg=Math.max(DMG,Math.round(.3*mh));throwDmg=Math.max(THROW.dmg,Math.round(.18*mh));cloudDps=Math.max(CLOUD.dps,Math.round(.05*mh));}
    phase=1;throwT=G.rnd(THROW.p1[0],THROW.p1[1]);cloudT=CLOUD.first;appearT=-1;
    blood(true);
    G.banner('Mini-Boss!');G.toast(NAME+', '+TITLE+', ist da!');
    G.beep(55,1.6,'sawtooth',.1,-14);setTimeout(()=>G.beep(41,1.9,'sawtooth',.1,-6),420);G.noise(1,.25,170);
    G.puff(p[0],.3,p[1],[.36,.26,.18],34);G.puff(p[0],.5,p[1],[.3,.1,.36],16);
    bar();
    return boss;
  }
  /* Boss ist weg (besiegt, Weltwechsel oder von außen entfernt): alles aufräumen */
  function gone(){
    boss=null;phase=1;clearFight();
    if(wantBlood)blood(false);
    bar();
  }

  /* ================= Verfolgen über die ganze Map ================= */
  /* Der Kern führt Zombies nur bis 32 Blöcke Abstand zum Spieler und mitten durch Spawner hindurch (daran bleiben sie hängen).
     Der Boss rechnet sich deshalb seinen Weg selbst: über die ganze Map und um Mauern, Bäume und Spawner herum. */
  const GW=G.WX,GH=G.WZ,blk=new Uint8Array(GW*GH),flow=new Int16Array(GW*GH),fq=new Int32Array(GW*GH),goal=[0,0];
  let blkOk=false,blkSig=-1,blkT=0,flowT=0,wasCamp=false;
  function buildBlk(){
    blk.fill(0);const m=BODY_R-.15;
    for(const s of G.solids){if(s.dead||s.top<1)continue;
      const x0=Math.max(0,Math.floor(s.x0-m-.5)),x1=Math.min(GW-1,Math.floor(s.x1+m+.5)),z0=Math.max(0,Math.floor(s.z0-m-.5)),z1=Math.min(GH-1,Math.floor(s.z1+m+.5));
      for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){const cx=x+.5,cz=z+.5;if(cx>s.x0-m&&cx<s.x1+m&&cz>s.z0-m&&cz<s.z1+m)blk[z*GW+x]=1;}}
  }
  function buildFlow(camp){
    /* Hindernisse neu aufnehmen, wenn ein Spawner fällt oder zurückkommt, sonst alle 10 Sekunden */
    let sig=0;for(const s of G.spawners)if(s.dead)sig++;
    if(!blkOk||sig!==blkSig||G.time>blkT){blkOk=true;blkSig=sig;blkT=G.time+10;buildBlk();}
    /* Ins Lager kommt kein Zombie. Steht der Spieler dort, wartet der Boss vor dem Tor. */
    if(camp){goal[0]=G.GATE.x+GATE_WAIT;goal[1]=(G.GATE.z0+G.GATE.z1)/2;}else{goal[0]=P.x;goal[1]=P.z;}
    flow.fill(-1);const sx=G.clamp(Math.floor(goal[0]),0,GW-1),sz=G.clamp(Math.floor(goal[1]),0,GH-1);
    let h=0,t=0;fq[t++]=sz*GW+sx;flow[sz*GW+sx]=0;
    while(h<t){const i=fq[h++],x=i%GW,z=(i-x)/GW,d=flow[i]+1;
      if(x>0&&flow[i-1]<0&&!blk[i-1]){flow[i-1]=d;fq[t++]=i-1;}
      if(x<GW-1&&flow[i+1]<0&&!blk[i+1]){flow[i+1]=d;fq[t++]=i+1;}
      if(z>0&&flow[i-GW]<0&&!blk[i-GW]){flow[i-GW]=d;fq[t++]=i-GW;}
      if(z<GH-1&&flow[i+GW]<0&&!blk[i+GW]){flow[i+GW]=d;fq[t++]=i+GW;}}
  }
  function chase(z,dt,dist){
    z.wx=z.x;z.wz=z.z;z.wt=9;                         // der Kern soll ihn nicht ziellos herumlaufen lassen
    const camp=G.inLager(P.x,P.z);if(camp!==wasCamp){wasCamp=camp;flowT=0;}
    flowT-=dt;if(flowT<=0||!blkOk){flowT=dist<40?.35:1;buildFlow(camp);}
    const cx=G.clamp(Math.floor(z.x),0,GW-1),cz=G.clamp(Math.floor(z.z),0,GH-1),d0=flow[cz*GW+cx];
    let tx=goal[0],tz=goal[1];
    if(!(d0>=0&&d0<=2)){let best=d0<0?32767:d0,bx=-1,bz=-1;
      for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dz)continue;const nx=cx+dx,nz=cz+dz;if(nx<0||nz<0||nx>=GW||nz>=GH)continue;
        const f=flow[nz*GW+nx];if(f<0||f>=best)continue;if(dx&&dz&&(blk[cz*GW+nx]||blk[nz*GW+cx]))continue;best=f;bx=nx;bz=nz;}
      if(bx>=0){tx=bx+.5;tz=bz+.5;}}
    let mx=tx-z.x,mz=tz-z.z;const md=Math.hypot(mx,mz),go=camp?md>=.3:dist>1.15&&md>.02;
    if(go){mx/=md;mz/=md;const sp=z.speed*MOD.zSpeed*(G.tileAt(z.x,z.z)==='W'?.5:1);z.x+=mx*sp*dt;z.z+=mz*sp*dt;z.walk+=dt*sp*2.6;}
    else{mx=P.x-z.x;mz=P.z-z.z;}                      // angekommen: er schaut zum Spieler
    let d=Math.atan2(mx,mz)-z.yaw;while(d>Math.PI)d-=6.283;while(d<-Math.PI)d+=6.283;z.yaw+=G.clamp(d,-7*dt,7*dt);
  }

  /* ================= Leichen werfen ================= */
  function vol(x,z){return G.clamp(1.15-Math.hypot(x-P.x,z-P.z)/40,.15,1);}
  function release(z){
    const d=Math.hypot(P.x-z.x,P.z-z.z);
    flying.push({x0:z.x,y0:z.y+SIZE*2.02+.75,z0:z.z,x:P.x,z:P.z,t:0,h:5.5+d*.22,yaw:z.yaw,spin:G.rnd(5,8)*(Math.random()<.5?-1:1)});
    G.beep(150,.3,'triangle',.07*vol(z.x,z.z),-90);G.noise(.25,.12*vol(z.x,z.z),700);
    G.beep(1150,THROW.fly,'sine',.035,-820);            // Pfeifen, das tiefer wird, bis die Leiche einschlägt
  }
  function impact(c){
    const v=vol(c.x,c.z);
    G.puff(c.x,.3,c.z,[.62,.56,.45],16);G.puff(c.x,.5,c.z,[.3,.56,.22],8);
    G.beep(64,.42,'sine',.24*v,-26);G.noise(.38,.4*v,240);
    landed.push({x:c.x,z:c.z,yaw:c.yaw+c.spin*THROW.fly,t:THROW.lie});
    if(G.state==='play'&&P.inv<=0&&P.protect<=0&&Math.hypot(P.x-c.x,P.z-c.z)<THROW.r)G.damagePlayer(throwDmg);
  }
  const DARK=[.05,.05,.05];
  /* liegender Zombie aus Blöcken, Mitte bei (x,y,z) */
  function corpse(mesh,x,y,z,yaw,tilt,s){
    const m=M.mul(M.tr(x,y,z),M.mul(M.ry(yaw),M.rx(tilt-1.5708))),c=G.ZCOLS.N,leg=own(glowA,c.leg),body=own(glowB,c.body),head=own(glowC,c.head);
    mesh.box(m,-.275*s,-s,-.125*s,-.025*s,-.25*s,.125*s,leg);mesh.box(m,.025*s,-s,-.125*s,.275*s,-.25*s,.125*s,leg);
    mesh.box(m,-.3*s,-.25*s,-.16*s,.3*s,.5*s,.16*s,body);
    mesh.box(m,-.51*s,-.2*s,-.1*s,-.31*s,.48*s,.1*s,head);mesh.box(m,.31*s,-.2*s,-.1*s,.51*s,.48*s,.1*s,head);
    mesh.box(m,-.26*s,.5*s,-.26*s,.26*s,1.02*s,.26*s,head);
    mesh.box(m,-.18*s,.74*s,.26*s,-.06*s,.87*s,.275*s,DARK);mesh.box(m,.06*s,.74*s,.26*s,.18*s,.87*s,.275*s,DARK);
  }
  /* Kreis am Boden aus Streifen */
  function disc(mesh,x,y,z,r,h,c,al,n){
    const w=2*r/n;
    for(let i=0;i<n;i++){const dz=-r+w*(i+.5),hw=Math.sqrt(Math.max(0,r*r-dz*dz));mesh.box(null,x-hw,y,z+dz-w/2,x+hw,y+h,z+dz+w/2,c,al);}
  }
  const RIM=24,RC=[],RS=[];for(let i=0;i<RIM;i++){RC.push(Math.cos(i/RIM*6.2832));RS.push(Math.sin(i/RIM*6.2832));}
  function rim(mesh,x,y,z,r,q,h,c1,c2){for(let i=0;i<RIM;i++){const px=x+RC[i]*r,pz=z+RS[i]*r;mesh.box(null,px-q,y,pz-q,px+q,y+h,pz+q,i%2?c1:c2);}}

  /* ================= Giftwolken ================= */
  function addCloud(x,z){
    if(clouds.length>=CLOUD.max)return null;
    x=G.clamp(x,2,G.WX-2);z=G.clamp(z,2,G.WZ-2);
    const b=[],bub=[];                                // Blöcke: [dx,dz,halbe Breite,Höhe,Takt,Boden]
    b.push([0,0,2.1,3.1,G.rnd(0,6),0]);
    for(let i=0;i<6;i++){const a=i/6*6.283+G.rnd(-.3,.3),r=G.rnd(2.1,2.5);b.push([Math.cos(a)*r,Math.sin(a)*r,G.rnd(1.3,1.6),G.rnd(2,2.8),G.rnd(0,6),0]);}
    for(let i=0;i<3;i++){const a=G.rnd(0,6.283),r=G.rnd(.4,2);b.push([Math.cos(a)*r,Math.sin(a)*r,G.rnd(.9,1.3),G.rnd(.8,1.2),G.rnd(0,6),G.rnd(2.4,2.9)]);}
    for(let i=0;i<18;i++){const a=G.rnd(0,6.283),r=Math.sqrt(Math.random())*(CLOUD.r-.4);bub.push([Math.cos(a)*r,Math.sin(a)*r,G.rnd(0,1),G.rnd(.09,.2)]);}
    const c={x,z,warn:CLOUD.warn,life:CLOUD.life,b,bub};clouds.push(c);
    const v=.05*vol(x,z);for(let i=0;i<5;i++)setTimeout(()=>G.beep(170+i*45,.09,'sine',v,160),i*230);
    return c;
  }

  /* ================= Belohnung ================= */
  function dropLoot(bx,bz){
    const items=[],refs=[];
    if(G.shared.forge){for(let i=0;i<LOOT.stones;i++)items.push({k:'stone',w:'w'});for(let i=0;i<LOOT.stones;i++)items.push({k:'stone',w:'a'});}
    if(G.shared.scrolls)for(const kind of['xp','loot','gold'])items.push({k:'scroll',kind});
    for(let i=0;i<LOOT.steaks;i++)items.push({k:'food',id:'steak'});
    items.push({k:'armor',t:LOOT.armor,s:Math.floor(Math.random()*4)});
    if(Math.random()<LOOT.book){const miss=[];G.S.books.forEach((b,i)=>{if(!b)miss.push(i);});if(miss.length)items.push({k:'book',n:miss[Math.floor(Math.random()*miss.length)]});}
    /* freie Plätze in drei Ringen um den Boss: auf Gras, nicht im Lager, nicht in oder hinter einer Mauer */
    const a0=Math.random()*6.283,free=[];
    for(const ring of LOOT_RINGS)for(let i=0;i<ring[1];i++){const a=a0+i/ring[1]*6.283,x=bx+Math.cos(a)*ring[0],z=bz+Math.sin(a)*ring[0];
      if(fits(x,z,.9)&&!G.losBlocked(bx,bz,x,z))free.push([x,z]);}
    /* Münzen: ein Haufen genau beim Boss (dort landen auch die 0 Münzen des Kerns), die anderen weit auseinander, damit sie nicht zusammenfallen */
    const heaps=[[bx,bz]],each=LOOT.coins/LOOT.heaps;
    while(heaps.length<LOOT.heaps){let best=-1,bd=1.5;
      for(let i=0;i<free.length;i++){let d=1e9;for(const h of heaps)d=Math.min(d,Math.hypot(h[0]-free[i][0],h[1]-free[i][1]));if(d>bd){bd=d;best=i;}}
      if(best<0)break;heaps.push(free[best]);free.splice(best,1);}
    for(let i=0;i<LOOT.heaps;i++){const p=heaps[i]||heaps[0];G.dropCoins(p[0],p[1],each);
      let best=null,bd=1.21;for(const d of G.drops){if(d.it)continue;const q=Math.hypot(d.x-p[0],d.z-p[1]);if(q<bd){bd=q;best=d;}}
      if(best&&refs.indexOf(best)<0)refs.push(best);}
    items.forEach((it,i)=>{const p=free.length?free[i%free.length]:heaps[0];G.dropItem(p[0],p[1],it);refs.push(G.drops[G.drops.length-1]);});
    loot=refs;
    return refs.length;
  }

  /* ================= Ablauf ================= */
  HOOK.update.push(dt=>{
    for(let i=0;i<later.length;i++){const l=later[i];l[0]-=dt;if(l[0]<=0){later.splice(i--,1);l[1]();}}
    if(boss&&(boss.dead||G.zombies.indexOf(boss)<0))gone();
    /* Erscheinen: Welt 2, alle Spawner zerstört */
    if(!boss&&mpGuest()){appearT=-1;const m=mirror();
      if(m){boss=m;armed=false;phase=m.hp<m.max*PHASE2?2:1;blood(true);if(m.hp>=m.max*.95){G.banner('Mini-Boss!');G.toast(NAME+', '+TITLE+', ist da!');}bar();}}
    else if(!boss){
      checkT-=dt;
      if(appearT>=0){appearT-=dt;if(appearT<=0){appearT=-1;if(armed&&G.S.world===WORLD&&G.spawners.length&&G.spawners.every(s=>s.dead||s.msp)){armed=false;appear();}}}
      else if(checkT<=0){checkT=.5;if(armed&&G.S.world===WORLD&&G.spawners.length&&G.spawners.every(s=>s.dead||s.msp))appearT=APPEAR;}
    }
    /* Phase 2 */
    if(alive()&&phase===1&&boss.hp<boss.max*PHASE2){
      phase=2;cloudT=CLOUD.first;
      G.banner('Phase 2: Giftwolken!');G.toast('Weich den grünen Wolken aus. Darin siehst du nichts!');
      G.beep(70,1.1,'sawtooth',.09,60);G.noise(.7,.2,1500);G.puff(boss.x,boss.y+3,boss.z,POISON,26);
      bar();
    }
    /* Blutmond: über den Tag-Nacht-Mod, sonst selbst */
    const c=G.shared.clock,ext=!!(c&&c.forceBlood);
    if(ext){bloodK=0;if(wantBlood){bloodT-=dt;if(bloodT<=0){bloodT=1;if(!c.bloodMoon)c.forceBlood(true);}}}
    else{bloodK=G.clamp(bloodK+(wantBlood?dt:-dt)/1.5,0,1);
      if(bloodK>0){const k=sm(bloodK);
        for(let j=0;j<3;j++)MOD.sky[j]=lerp(MOD.sky[j],BLOOD_SKY[j],k);
        MOD.light[1]*=lerp(1,.55,k);MOD.light[2]*=lerp(1,.5,k);
        const f=lerp(1,.75,k);MOD.fog[0]*=f;MOD.fog[1]*=f;}}
    /* fliegende und liegende Leichen */
    let wk=0;
    for(let i=flying.length-1;i>=0;i--){const f=flying[i];f.t+=dt;
      if(f.t>=THROW.fly){flying.splice(i,1);impact(f);if(G.state!=='play')return;}
      else if(Math.hypot(P.x-f.x,P.z-f.z)<THROW.r+.3)wk=1;}
    for(let i=landed.length-1;i>=0;i--){landed[i].t-=dt;if(landed[i].t<=0)landed.splice(i,1);}
    /* Giftwolken */
    let ins=false;
    for(let i=clouds.length-1;i>=0;i--){const q=clouds[i];
      if(q.warn>0){q.warn-=dt;if(q.warn<=0){const v=vol(q.x,q.z);G.noise(.6,.16*v,2200);G.beep(120,.5,'sine',.05*v,-50);}else if(!wk&&Math.hypot(P.x-q.x,P.z-q.z)<CLOUD.r)wk=3;continue;}
      q.life-=dt;if(q.life<=0){clouds.splice(i,1);continue;}
      if(q.life>CLOUD.fade&&Math.hypot(P.x-q.x,P.z-q.z)<CLOUD.r)ins=true;}
    setFog(ins);warn(wk===1?1:ins?2:wk);
    if(ins){tickT+=dt;
      if(tickT>=CLOUD.step){tickT-=CLOUD.step;if(G.state==='play'&&P.protect<=0){G.damagePlayer(cloudDps*CLOUD.step,true);if(G.state!=='play')return;}}}
    /* in der Wolke sieht man nichts */
    inK=G.clamp(inK+(inside?dt:-dt)/.3,0,1);
    if(inK>0){const k=sm(inK);MOD.fog[0]=lerp(MOD.fog[0],.5,k);MOD.fog[1]=lerp(MOD.fog[1],3,k);for(let j=0;j<3;j++)MOD.sky[j]=lerp(MOD.sky[j],POISON[j],k);}
    if(fogOff>0){fogOff-=dt;if(fogOff<=0&&!inside)fogEl.hidden=true;}
    /* Belohnung merken, solange sie am Boden liegt (siehe reset) */
    if(loot.length){let n=0;for(let i=0;i<loot.length;i++)if(G.drops.indexOf(loot[i])>=0)loot[n++]=loot[i];loot.length=n;}
  });

  HOOK.zombie.push((z,dt,sees,dist)=>{
    try{
      if(z.t!==TYPE){
        /* kleine Zombies stehen nicht im Boss */
        if(boss&&!boss.dead&&!(boss.dying>0)){const dx=z.x-boss.x,dz=z.z-boss.z,d2=dx*dx+dz*dz;if(d2<1.1&&d2>1e-4){const d=Math.sqrt(d2),p=1.05-d;z.x+=dx/d*p;z.z+=dz/d*p;}}
        return;}
      if(z!==boss){z.dead=true;return;}                // es gibt nur einen: fremde Kopien (etwa vom Blutmond geweckt) verschwinden
      z.kx=z.kz=0;                                     // lässt sich nicht wegschubsen
      const hunt=G.state==='play'&&P.invis<=0;
      if(hunt){z.aggro=true;
        /* Er läuft nach seinem eigenen Weg: Was der Kern ihn in diesem Schritt bewegt hat, wird zurückgenommen.
           Ein großer Sprung kommt nicht vom Kern (jemand hat ihn versetzt), der bleibt. */
        if(z.px!==undefined){const jx=z.x-z.px,jz=z.z-z.pz;if(jx*jx+jz*jz<.36){z.x=z.px;z.z=z.pz;z.yaw=z.pyaw;z.walk=z.pwalk;}}
        chase(z,dt,dist);}
      G.collide(z,BODY_R,true);
      z.px=z.x;z.pz=z.z;z.pyaw=z.yaw;z.pwalk=z.walk;
      /* Leichen: erst hochheben, dann werfen */
      const can=hunt&&dist<=THROW.range;
      if(lift>0){lift-=dt;if(lift<=0){lift=0;if(can)release(z);const iv=phase===2?THROW.p2:THROW.p1;throwT=G.rnd(iv[0],iv[1])-THROW.lift;}}
      else{throwT-=dt;if(throwT<=0){if(can&&z.y>-.5){lift=THROW.lift;G.beep(88,.5,'sawtooth',.06*vol(z.x,z.z),50);}else throwT=.5;}}
      /* Giftwolken nahe beim Spieler */
      if(phase===2){cloudT-=dt;
        if(cloudT<=0){if(hunt&&dist<=CLOUD.range&&clouds.length<CLOUD.max){cloudT=CLOUD.every;const a=Math.random()*6.283,r=Math.random()*CLOUD.near;addCloud(P.x+Math.cos(a)*r,P.z+Math.sin(a)*r);}else cloudT=.5;}}
    }catch(e){console.error('Mod-Fehler',e);}
  });

  HOOK.hurt.push((z,d,byPlayer)=>{
    if(z!==boss)return;
    z.kx=z.kz=0;
    if(!byPlayer&&z.hp<1)z.hp=1;                       // den letzten Schlag muss der Spieler machen (Zaun, Hund und Blitz reichen nicht)
  });

  HOOK.kill.push((z,reward)=>{
    if(z!==boss&&!(z.net&&z.t===TYPE))return;
    const d=data();d.kills=(d.kills||0)+1;
    dropLoot(z.x,z.z);
    G.puff(z.x,2,z.z,[.32,.14,.42],30);G.puff(z.x,3,z.z,[.24,.46,.22],20);
    /* Der Kern zeigt gleich danach „Level …!“ und den Erfolg. Deshalb kommen die eigenen Meldungen der Reihe nach. */
    const lv=G.S.level;
    G.banner('Besiegt!');G.toast(NAME+' ist besiegt!');
    later.push([0,()=>{G.banner('Besiegt!');if(G.S.level>lv)later.push([1.9,()=>G.banner('Level '+G.S.level+'!')]);}],[3.1,()=>G.toast(NAME+' ist besiegt! Sammle deine Belohnung ein.')]);
    for(let i=0;i<4;i++)setTimeout(()=>G.beep([392,523,659,784][i],i===3?.5:.14,'square',.06),i*130);
    armed=false;gone();G.save();
  });

  HOOK.death.push(()=>{
    clearFight();
    if(!alive())return;
    if(boss.net||mpOthers())return;                  // Mehrspieler: die anderen kämpfen weiter
    boss.hp=boss.max;boss.burn=0;phase=1;throwT=G.rnd(THROW.p1[0],THROW.p1[1]);cloudT=CLOUD.first;
    G.toast(NAME+' hat sich wieder voll geheilt.');
    bar();
  });
  HOOK.world.push(()=>{armed=true;appearT=-1;checkT=0;blkOk=false;loot=[];later.length=0;gone();bloodK=0;inK=0;});
  HOOK.start.push(()=>{armed=true;appearT=-1;checkT=0;blkOk=false;loot=[];later.length=0;gone();bloodK=0;inK=0;});
  HOOK.reset.push(()=>{
    armed=true;appearT=-1;blkOk=false;flowT=0;
    if(alive()&&G.zombies.indexOf(boss)<0)G.zombies.push(boss);       // der Kern leert die Zombie-Liste, der Boss bleibt
    for(const d of loot)if(G.drops.indexOf(d)<0)G.drops.push(d);      // seine Belohnung bleibt auch liegen
  });

  HOOK.hud.push(st=>{
    bar();
    if(alive()){const d=Math.hypot(boss.x-P.x,boss.z-P.z);if(d>20)st.push(NAME+': '+Math.round(d)+' Blöcke entfernt');}
  });

  /* ================= Zeichnen ================= */
  const RED1=[.5,.02,.03],RED2=[.95,.12,.08],RED3=[.36,0,.02],GAS=[.4,.82,.22],BUB=[.62,1,.36];
  HOOK.render.push((dyn,dynT)=>{
    const t=G.time;
    if(boss)tune();
    if(alive()&&lift>0)corpse(dyn,boss.x,boss.y+SIZE*2.02+.75,boss.z,boss.yaw,0,THROW.size);
    if(flying.length){const blink=Math.sin(t*16)>0;
      for(const f of flying){const u=G.clamp(f.t/THROW.fly,0,1),x=lerp(f.x0,f.x,u),z=lerp(f.z0,f.z,u),y=lerp(f.y0,.3,u)+f.h*4*u*(1-u);
        corpse(dyn,x,y,z,f.yaw+f.spin*f.t,.5*Math.sin(f.t*7),THROW.size);
        const r1=lit(glowA,RED1),r2=lit(glowB,RED2),r3=lit(glowC,RED3);
        /* Ziel: dunkelroter Kreis, der sich bis zum Einschlag füllt */
        disc(dynT,f.x,.03,f.z,THROW.r,.03,r1,.55,9);disc(dynT,f.x,.07,f.z,THROW.r*u,.03,r2,.6,7);
        rim(dyn,f.x,.02,f.z,THROW.r,.15,.12,blink?r2:r3,r3);}}
    for(const q of landed){const k=Math.min(1,q.t/.5);corpse(dyn,q.x,.3*THROW.size*k,q.z,q.yaw,0,THROW.size*k);}
    if(clouds.length){const g=lit(glowA,GAS),bu=lit(glowB,BUB);
      for(const q of clouds){
        if(q.warn>0){const k=1-q.warn/CLOUD.warn;
          disc(dynT,q.x,.03,q.z,CLOUD.r,.03,g,.34+.14*Math.sin(t*10),11);rim(dyn,q.x,.02,q.z,CLOUD.r,.2,.14,bu,g);
          for(const b of q.bub){const u=(t*1.3+b[2])%1,s=b[3]*(.7+.5*k)*(1-.4*u),y=u*(.6+1.6*k);dyn.box(null,q.x+b[0]-s,y,q.z+b[1]-s,q.x+b[0]+s,y+2*s,q.z+b[1]+s,bu);}
          continue;}
        const al=.25*Math.min(1,(CLOUD.life-q.life)/.6,q.life/CLOUD.fade);
        for(const b of q.b){const wob=Math.sin(t*1.1+b[4]),w=b[2]*(1+.06*wob),x=q.x+b[0]+.25*Math.sin(t*.7+b[4]*2),z=q.z+b[1]+.25*Math.cos(t*.6+b[4]),y0=b[5]+.05+.1*wob;
          dynT.box(null,x-w,y0,z-w,x+w,y0+b[3]*(1+.08*Math.sin(t*1.5+b[4])),z+w,g,al);}}}
  });

  /* ================= Erfolg, Schalter für Tests und andere Mods ================= */
  if(G.achDef)G.achDef('boss1',ACH_NAME,ACH_TEXT,()=>data().kills>0,5);
  G.shared.boss={
    NAME,TYPE,THROW,CLOUD,LOOT,get dmg(){return{nah:TYPE.dmg,leiche:throwDmg,gift:cloudDps};},
    get active(){return alive();},
    get phase(){return alive()?phase:0;},
    get z(){return alive()?boss:null;},               // der Zombie selbst
    get flying(){return flying;},get clouds(){return clouds;},get loot(){return loot;},
    get inCloud(){return inside;},get armed(){return armed;},get warning(){return warnNow;},
    /* erzwingt den Boss sofort in der aktuellen Welt */
    spawn(){return appear();},
    /* besiegt ihn sofort, mit allen Belohnungen */
    kill(){if(!alive())return false;G.hurtZombie(boss,boss.hp+1,true);return true;},
    throwNow(){if(alive()){lift=0;throwT=0;}},        // nächster Wurf sofort (er hebt erst die Leiche hoch)
    cloudAt(x,z){return addCloud(x,z);}
  };
});
