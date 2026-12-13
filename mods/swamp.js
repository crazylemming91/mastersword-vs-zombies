/* Welt 8: Gruselsumpf und Geisterdorf. Eine echte Welt (main:true) mit Nebel, Moorwasser (bremst stark), einem verlassenen
   Dorf mit Häusern, Truhen und Fallen, zwei eigenen Zombies (Moorzombie taucht aus dem Moor auf, Spukzombie) und dem Mini-Boss
   Sumpfhexe (Name ist ein Platzhalter). Nachts ist es dort besonders gefährlich. Die Hexe kommt, wenn alle Spawner zerstört sind,
   und macht Zombies in ihrer Nähe unsichtbar. Ihr Sieg öffnet Welt 9. Regeln: siehe MODS.md. Für Tests: G.shared.swamp */
MVZ.mod('swamp',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const err=e=>console.error('Mod-Fehler',e);
  const rnd=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>v<a?a:v>b?b:v;

  /* ================= Werte (alles Vorschlag) ================= */
  const LV=240;
  const MOOR={slow:.45,zSlow:.55};                          // Moorwasser: Spieler- und Zombie-Tempo
  const FOG={day:[12,58],night:[5,30]};
  const NIGHT={zDmg:1.25,zSpeed:1.08,every:14,max:5};     // nachts: stärker, und alle 14 s ein Spukzombie dazu (höchstens 5)
  const RISE={every:[18,30],warn:1.2,time:1.3,max:4,r:[4,10]};  // Moorzombie taucht auf
  const TRAP={root:1.6,dmgF:.08,dmg:200,re:25};
  const CHEST={coins:6000};
  const BOSS={id:'HX',name:'Sumpfhexe',size:1.9,speed:2,hp:280000,hpK:160,dmg:1100,dmgF:.32,xp:22000,xpF:.65,coins:30000,
    every:[6,8],every2:[5,6.5],warn:1.7,warn2:1.3,hexR:14,hexR2:18,hexT:8,hexT2:12,selfT:5,summon:2,summon2:3,pass:45};

  /* ================= Karte ================= */
  const MAP=[
"WWWWWWWWWWWWWWWWWWWWW",
"WGGGOOOGGGGGOOOGGGGGW",
"WGGGOOOGGGGGOOOGGGGGW",
"WGGGGGGGGOOGGGGGGWWGW",
"WOOGGGGGGOOGGGGGGWWGW",
"WOOGGWWGGGGGGOOOGGGGW",
"WGGGGWWGGGGGGOOOGGGGW",
"WGGGGGGGOGGGGGGGGGOOW",
"WGGOOGGGODDDDGGGGGOOW",
"WGGOOGGGGDDDDGGWWGGGW",
"WGGGGGGGGDDDDGGWWGGGW",
"WGGGGGOOGDDDDGGGGOOGW",
"WGGGGGOOGGGGGGGGGOOGW",
"SSSSSSSGGGGGOOGGGGGGW",
"SSSSSSSGGGGGOOGGGGGGW",
"SSSSSSSGGGGGGGGGGGGGW",
"SSSSSSSGGOOGGGGGGWWGW",
"SSSSSSSGGOOGGGGGGWWGW",
"SSSSSSSGGGGGGGGGGGGGW",
"SSSSSSSWWWWWWWWWWWWWW"];
  const WDEF={name:'Welt 8: Gruselsumpf',label:'8',main:true,lv:LV,col:'#3f5a36',mapPrice:400000000,walls:false,swamp:true,
    need(){const f=G.shared.frost,m=G.S.mods&&G.S.mods.frost;return (f?f.won:m&&m.won>0)?'':'erst den Eisriesen in Welt 7 besiegen';},
    spawn:{x:40,z:58.5,yaw:Math.PI/2},
    hint:'Gruselsumpf! Im Moor kommst du kaum voran, und dort tauchen Moorzombies auf. Nachts ist es hier besonders gefährlich. Zerstöre alle Spawner, dann kommt die Sumpfhexe.',
    map:MAP,
    spawners:[[2,1,'MZ'],[8,2,'SK'],[16,1,'MZ'],[19,4,'G'],[2,6,'SK'],[7,8,'MZ'],[14,7,'SK'],[18,10,'MZ'],[4,11,'G'],[15,13,'SK'],[11,17,'MZ'],[19,17,'T'],[16,15,'MZ','big']],
    trees:[],
    portals:[{x:40,z:62,ax:'x'}]};
  const idx=G.WORLDS.push(WDEF)-1;
  const here=()=>G.S.world===idx;

  /* Geisterdorf: vier Häuser auf dem Pflaster (x 36 bis 52, z 32 bis 48). door: Seite der Tür. trap: Falle im Haus */
  const HOUSES=[{x0:37,z0:33,x1:42,z1:38,door:'s',trap:true},{x0:46,z0:33,x1:51,z1:38,door:'w',trap:false},
                {x0:37,z0:42,x1:42,z1:47,door:'e',trap:true},{x0:46,z0:42,x1:51,z1:47,door:'n',trap:true}];
  const DIR={s:[0,1],n:[0,-1],e:[1,0],w:[-1,0]};
  for(const h of HOUSES){const cx=(h.x0+h.x1)/2,cz=(h.z0+h.z1)/2,d=DIR[h.door];h.cx=cx;h.cz=cz;
    h.chest={x:cx-d[0]*1.3,z:cz-d[1]*1.3};h.plate=h.trap?{x:cx+d[0]*.7,z:cz+d[1]*.7,armed:true,t:0,snap:0}:null;}
  const TREES=[[10,6],[30,14],[62,10],[74,24],[16,40],[30,26],[58,30],[70,50],[34,58],[58,74],[78,66],[46,56]];
  const STONES=[[22,42],[22,48],[20,46],[58,52],[56,54]];   // Grabsteine

  /* ================= Zombies ================= */
  G.ZT.MZ={k:'MZ',name:'Moorzombie',hp:16000,dmg:600,roll:3,coins:1300,xp:1700,speed:2.5};
  G.ZCOLS.MZ={leg:[.22,.24,.12],arm:[.3,.38,.18],body:[.26,.32,.16],head:[.34,.44,.22]};
  G.ZFACES.MZ=(mesh,b,s,al)=>{const k=[.9,.85,.3],mud=[.2,.16,.08],wd=[.2,.42,.14];
    mesh.box(b,-.18*s,1.74*s,.26*s,-.06*s,1.86*s,.275*s,k,al);mesh.box(b,.06*s,1.74*s,.26*s,.18*s,1.86*s,.275*s,k,al);
    mesh.box(b,-.14*s,1.56*s,.26*s,.14*s,1.63*s,.275*s,[.06,.08,.04],al);
    mesh.box(b,-.27*s,1.95*s,-.27*s,.27*s,2.04*s,.27*s,wd,al);mesh.box(b,.12*s,2.02*s,-.1*s,.18*s,2.25*s,-.04*s,wd,al);   // Seegras auf dem Kopf
    mesh.box(b,-.31*s,.75*s,-.17*s,.31*s,.95*s,.17*s,mud,al);};
  G.ZT.SK={k:'SK',name:'Spukzombie',hp:11000,dmg:520,roll:3,coins:1100,xp:1400,speed:3.1};
  G.ZCOLS.SK={leg:[.6,.62,.66],arm:[.78,.8,.84],body:[.7,.72,.76],head:[.86,.88,.9]};
  G.ZFACES.SK=(mesh,b,s,al)=>{const k=[.03,.03,.05],g=[.5,1,.55];
    mesh.box(b,-.2*s,1.7*s,.26*s,-.05*s,1.88*s,.275*s,k,al);mesh.box(b,.05*s,1.7*s,.26*s,.2*s,1.88*s,.275*s,k,al);
    mesh.box(b,-.14*s,1.77*s,.27*s,-.1*s,1.81*s,.28*s,g,al);mesh.box(b,.1*s,1.77*s,.27*s,.14*s,1.81*s,.28*s,g,al);
    mesh.box(b,-.08*s,1.52*s,.26*s,.08*s,1.64*s,.275*s,k,al);
    mesh.box(b,-.32*s,.7*s,-.18*s,.32*s,.8*s,.18*s,[.5,.52,.56],al);};   // zerrissenes Tuch
  const T=G.ZT[BOSS.id]={k:BOSS.id,name:BOSS.name,hp:BOSS.hp,dmg:BOSS.dmg,roll:3,coins:BOSS.coins,xp:BOSS.xp,speed:BOSS.speed,size:BOSS.size};
  G.ZCOLS[BOSS.id]={leg:[.22,.14,.3],arm:[.42,.62,.3],body:[.3,.18,.4],head:[.46,.68,.32]};
  G.ZFACES[BOSS.id]=(mesh,b,s,al)=>{try{const bx=(x0,y0,z0,x1,y1,z1,c)=>mesh.box(b,x0*s,y0*s,z0*s,x1*s,y1*s,z1*s,c,al);
    const hat=[.12,.08,.16],band=[.55,.85,.25],eye=[.85,1,.3],k=[.04,.04,.04];
    bx(-.4,2.0,-.4,.4,2.07,.4,hat);bx(-.24,2.07,-.24,.24,2.4,.24,hat);bx(-.15,2.4,-.15,.15,2.7,.15,hat);bx(-.07,2.7,-.12,.07,2.9,0,hat);   // Spitzhut
    bx(-.25,2.07,-.25,.25,2.13,.25,band);
    bx(-.18,1.76,.26,-.06,1.85,.275,eye);bx(.06,1.76,.26,.18,1.85,.275,eye);
    bx(-.04,1.6,.26,.04,1.74,.4,[.36,.56,.26]);bx(-.03,1.6,.38,.03,1.64,.42,[.3,.2,.1]);   // krumme Nase mit Warze
    bx(-.14,1.53,.26,.14,1.57,.275,k);
    bx(-.3,1.4,-.28,.3,1.8,-.24,[.2,.2,.22]);   // Haare hinten
  }catch(e){}};

  /* ================= Daten ================= */
  let dc=null;
  function D(){const m=G.S.mods;if(dc&&m&&m.swamp===dc)return dc;dc=G.data('swamp',{visited:false,won:0,chests:0,trapHint:false,nightHint:false});return dc;}
  const won=()=>(D().won||0)>0;

  /* ================= Anzeige ================= */
  G.css('#swBar{position:absolute;top:64px;left:calc(min(300px,42vw) + 20px);right:calc(min(300px,42vw) + 20px);display:flex;justify-content:center;pointer-events:none}'+
    '@media (max-width:940px){#swBar{left:218px}}'+
    '#swBar .swB{width:100%;max-width:460px;padding:5px 10px 8px;background:rgba(16,24,12,.9);border:2px solid #3c5a1c}'+
    '#swBar .swH{display:flex;justify-content:space-between;align-items:baseline;gap:12px;white-space:nowrap;color:#fff}'+
    '#swBar .swH b{font-weight:700;font-size:15px;color:#b8f07a}#swBar .swH span{font-size:14px;color:#f4c430}'+
    '#swBar .swL{position:relative;height:16px;margin-top:3px;background:#122008;border:2px solid #000}'+
    '#swBar .swL i{position:absolute;inset:0 auto 0 0;width:100%;background:#6bbf2e}#swBar.p2 .swL i{background:#9a3fc0}'+
    '#swBar .swL u{position:absolute;left:50%;top:-4px;bottom:-4px;width:2px;margin-left:-1px;background:#fff;opacity:.7}'+
    'body.touch #swBar{top:36px;left:252px;right:calc(min(230px,36vw) + 8px)}body.touch #swBar .swB{max-width:300px;padding:2px 7px 4px}'+
    'body.touch #swBar .swH b,body.touch #swBar .swH span{font-size:10px}body.touch #swBar .swL{height:8px;margin-top:1px;border-width:1px}'+
    '#swWarn{position:absolute;left:50%;top:64%;transform:translateX(-50%);padding:5px 14px;font-weight:700;font-size:17px;white-space:nowrap;color:#fff;text-shadow:0 1px 0 #000;background:rgba(70,120,30,.92);border:2px solid #000;pointer-events:none;animation:swBlink .5s steps(2,jump-none) infinite}'+
    '#swWarn.v{background:rgba(110,40,150,.92)}#swWarn.r{background:rgba(160,24,18,.9)}'+
    '@keyframes swBlink{from{opacity:1}to{opacity:.62}}'+
    'body.touch #swWarn{top:auto;bottom:104px;font-size:13px;padding:3px 10px}');
  const barEl=G.hud('<div id="swBar" hidden><div class="swB"><div class="swH"><b></b><span></span></div><div class="swL"><i></i><u></u></div></div></div>');
  const warnEl=G.hud('<div id="swWarn" hidden></div>');
  const elName=barEl.querySelector('.swH b'),elPh=barEl.querySelector('.swH span'),elFill=barEl.querySelector('.swL i');
  let barSig='',warnKey='',barTop=0;
  function warn(txt,cls){const k=txt?txt+'|'+(cls||''):'';if(k===warnKey)return;warnKey=k;warnEl.hidden=!txt;if(txt){warnEl.textContent=txt;warnEl.className=cls||'';}}

  /* ================= Zustand ================= */
  let riseT=rnd(RISE.every[0],RISE.every[1]),nightT=NIGHT.every,wasNight=false;
  const bubbles=[],later=[];
  let boss=null,phase=1,armed=true,appearT=-1,checkT=0,trickT=5,tk=null,selfT=0;
  const alive=()=>!!boss&&!boss.dead&&!(boss.dying>0);
  const isNight=()=>{const c=G.shared.clock;return !!(c&&c.night);};
  const moorAt=(x,z)=>G.tileAt(x,z)==='O';
  const kick=v=>{try{const f=G.shared.feel;if(f&&f.kick)f.kick(v);}catch(e){}};
  const vol=(x,z)=>clamp(1.15-Math.hypot(x-P.x,z-P.z)/40,.15,1);
  const inHouse=(x,z)=>{for(const h of HOUSES)if(x>h.x0&&x<h.x1&&z>h.z0&&z<h.z1)return h;return null;};
  const probe={x:0,y:0,z:0};
  function fits(x,z,r,moor){
    if(x<2||z<2||x>G.WX-2||z>G.WZ-2)return false;
    const t=G.tileAt(x,z);if(t==='W'||t==='S'||G.inLager(x,z)||inHouse(x,z))return false;
    if(moor!==undefined&&(t==='O')!==moor)return false;
    probe.x=x;probe.z=z;probe.y=0;G.collide(probe,r,true);
    return Math.hypot(probe.x-x,probe.z-z)<.02;
  }

  /* ================= Hexerei: Zombies unsichtbar machen ================= */
  const GHOSTS={};
  function ghostOf(t){return GHOSTS[t.k]||(GHOSTS[t.k]=Object.assign({},t,{ghost:true,hexed:true}));}
  function hexZ(z,sec){
    if(!z||z.dead||z.dying>0)return false;
    if(z.t.ghost&&!z.hexT0){z.ghostT=Math.max(z.ghostT||0,sec);return true;}
    if(!z.hexT0){z.hexT0=z.t;z.hexAb=z.abT;z.t=ghostOf(z.t);}
    z.ghostT=Math.max(z.ghostT||0,sec);z.abT=1e6;z.hexEnd=sec;
    G.puff(z.x,z.y+1.2,z.z,[.55,1,.45],8);
    return true;
  }
  function unhex(z){if(!z.hexT0)return;z.t=z.hexT0;z.abT=z.hexAb||5;z.hexT0=null;z.ghostT=0;G.puff(z.x,z.y+1.2,z.z,[.55,1,.45],6);}

  /* ================= Boss ================= */
  function spot(){
    let sp=null,bd=1e9;for(const s of G.spawners){if(s.msp)continue;const d=Math.hypot(s.x-P.x,s.z-P.z);if(d<bd){bd=d;sp=s;}}
    const tries=[];if(sp)tries.push([sp.x,sp.z,[3,4,5,6,8,10]]);tries.push([P.x,P.z,[8,10,12,15,20]]);
    for(const [cx,cz,rs] of tries){const a0=Math.random()*6.283;
      for(const r of rs)for(let i=0;i<12;i++){const a=a0+i/12*6.283,x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r;
        if(fits(x,z,.8)&&!G.losBlocked(cx,cz,x,z)&&Math.hypot(x-P.x,z-P.z)>=5)return[x,z];}}
    return null;
  }
  function bar(){
    if(!alive()){if(!barEl.hidden){barEl.hidden=true;barSig='';}return;}
    if(barEl.hidden)barEl.hidden=false;
    /* Platz machen: unter die Event-Tafel und am Handy unter Meldungen oben */
    let top=0;try{const ev=G.shared.events,pl=ev&&ev.active?G.$('evPlate'):null,to=G.touch?G.$('toast'):null;
      if(pl&&!pl.hidden)top=pl.getBoundingClientRect().bottom+4;
      if(to&&!to.hidden)top=Math.max(top,to.getBoundingClientRect().bottom+4);}catch(e){}
    top=Math.round(top);if(top!==barTop){barTop=top;barEl.style.top=top?top+'px':'';}
    const sig=Math.ceil(boss.hp)+'|'+phase;if(sig===barSig)return;barSig=sig;
    const f=clamp(boss.hp/boss.max,0,1);
    elName.textContent=BOSS.name;elPh.textContent='Phase '+phase+' · '+Math.ceil(f*100)+' %';elFill.style.width=(f*100)+'%';
    const c=phase===2?'p2':'';if(barEl.className!==c)barEl.className=c;
  }
  /* 13.12. Mehrspieler: nur der Gastgeber lässt den Boss erscheinen. Ein Gast in derselben Welt nimmt den Spiegel als seinen Boss (Leiste, Phase)
     und bekommt beim Sieg Zähler, Beute, Pass-Punkte und die nächste Welt selbst. Stirbt nur einer, heilt sich der Boss nicht. */
  const mpGuest=()=>{try{const m=G.shared.mp;return !!(m&&m.guestHere&&m.guestHere());}catch(e){return false;}};
  const mpOthers=()=>{try{const m=G.shared.mp;return !!(m&&m.othersAlive&&m.othersAlive());}catch(e){return false;}};
  const mirror=()=>{for(const z of G.zombies)if(z.net&&z.t&&z.t.k===BOSS.id&&!z.dead&&!(z.dying>0))return z;return null;};
  function appear(){
    if(alive())return boss;if(!here())return null;
    const p=spot();if(!p)return null;
    tk=null;warn('');
    const mh=G.maxHp();T.dmg=Math.max(BOSS.dmg,Math.round(BOSS.dmgF*mh));T.xp=Math.max(BOSS.xp,Math.round(BOSS.xpF*G.xpNeed()));
    boss=G.spawnFree(BOSS.id,p[0],p[1],1,{swampBoss:true,boss:true,noCorpse:true,speed:BOSS.speed,yaw:Math.atan2(P.x-p[0],P.z-p[1])});
    if(!boss)return null;
    const hp=Math.max(BOSS.hp,Math.round(BOSS.hpK*G.damage()/(P.buff>0?2.5:1)));boss.hp=boss.max=hp;
    phase=1;trickT=rnd(3,4.5);appearT=-1;barSig='';selfT=0;
    G.banner('Mini-Boss!');G.toast('Die '+BOSS.name+' ist da! Wenn sie zaubert, leuchtet ein grüner Kreis. Danach werden Zombies darin unsichtbar.');
    G.beep(180,.9,'sine',.07,-120);setTimeout(()=>G.beep(240,1,'sine',.06,-180),300);setTimeout(()=>G.beep(120,1.2,'sawtooth',.06,-40),650);
    G.puff(p[0],.6,p[1],[.5,.9,.3],34);kick(.5);
    bar();return boss;
  }
  function gone(){if(boss&&boss.hexT0)unhex(boss);boss=null;phase=1;tk=null;selfT=0;warn('');bar();}
  function nextTrick(){const e=phase===2?BOSS.every2:BOSS.every;trickT=rnd(e[0],e[1]);}
  function startTrick(){
    if(G.inLager(P.x,P.z))return false;
    const wt=phase===2?BOSS.warn2:BOSS.warn;
    /* abwechselnd: Unsichtbar-Zauber und Moorzombies rufen */
    const k=(tk&&tk.last==='hex')||(!tk&&Math.random()<.35)?'call':'hex';
    if(k==='hex'){tk={k,t:wt,tt:wt,r:phase===2?BOSS.hexR2:BOSS.hexR};G.beep(300,1.2,'sine',.06*vol(boss.x,boss.z),500);G.noise(1,.1*vol(boss.x,boss.z),2000);}
    else{const n=phase===2?BOSS.summon2:BOSS.summon,pts=[];
      for(let i=0;i<n;i++){const p=riseSpot(boss.x,boss.z,[3,4,5,6,7],true)||riseSpot(boss.x,boss.z,[3,4,5],false);if(p)pts.push(p);}
      if(!pts.length)return false;
      for(const p of pts)bubbles.push({x:p[0],z:p[1],t:wt,boss:true});
      tk={k,t:wt,tt:wt};G.beep(110,1,'sawtooth',.06*vol(boss.x,boss.z),-30);}
    return true;
  }
  function castHex(){
    const r=tk.r,sec=phase===2?BOSS.hexT2:BOSS.hexT;let n=0;
    for(const z of G.zombies){if(z===boss||z.dead||z.dying>0)continue;if(Math.hypot(z.x-boss.x,z.z-boss.z)>r)continue;if(hexZ(z,sec))n++;}
    if(phase===2){hexZ(boss,BOSS.selfT);selfT=BOSS.selfT;}
    G.puff(boss.x,boss.y+2,boss.z,[.5,1,.4],30);G.beep(900,.6,'sine',.05,-700);
    G.toast(phase===2?'Die Hexe und '+n+' Zombies sind unsichtbar! Achte auf die grünen Funken.':n?n+' Zombies sind unsichtbar geworden! Sie sind noch da.':'Der Zauber hat keinen Zombie getroffen.');
  }

  /* ================= Moorzombie taucht auf ================= */
  function riseSpot(cx,cz,rs,moor){
    const a0=Math.random()*6.283;
    for(const r of rs)for(let i=0;i<10;i++){const a=a0+i/10*6.283,x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r;
      if(fits(x,z,.5,moor)&&Math.hypot(x-P.x,z-P.z)>2.5&&!G.losBlocked(cx,cz,x,z))return[x,z];}
    return null;
  }
  function riseNow(x,z,fromBoss){
    if(G.zombies.length>=42)return null;
    const zo=G.spawnFree('MZ',x,z,1,{rise:RISE.time,y:-2.2,risen:true,aggro:true,yaw:Math.atan2(P.x-x,P.z-z),fromBoss:!!fromBoss});
    G.puff(x,.2,z,[.25,.3,.15],18);G.noise(.5,.18*vol(x,z),400);
    return zo;
  }

  /* ================= Ablauf ================= */
  HOOK.update.push(dt=>{
    for(let i=0;i<later.length;i++){const l=later[i];l[0]-=dt;if(l[0]<=0){later.splice(i--,1);try{l[1]();}catch(e){err(e);}}}
    if(!here()){if(boss)gone();warn('');return;}
    if(G.state!=='play')return;
    const d=D(),night=isNight(),camp=G.inLager(P.x,P.z);
    /* Nebel und Farbe */
    const f=night?FOG.night:FOG.day;
    MOD.fog[0]=Math.min(MOD.fog[0],f[0]);MOD.fog[1]=Math.min(MOD.fog[1],f[1]);
    MOD.sky[0]*=.62;MOD.sky[1]*=.78;MOD.sky[2]*=.62;MOD.light[0]*=.86;MOD.light[2]*=.84;
    /* Moorwasser bremst */
    if(moorAt(P.x,P.z)&&P.y<.4&&!(P.eyeUp>0))MOD.pSpeed*=MOOR.slow;
    /* Nacht */
    if(night){MOD.zDmg*=NIGHT.zDmg;MOD.zSpeed*=NIGHT.zSpeed;
      if(!wasNight){if(!d.nightHint){d.nightHint=true;G.toast('Es wird Nacht im Gruselsumpf. Jetzt sind die Zombies stärker, und Spukzombies kommen aus dem Nebel!');}else G.toast('Nacht im Gruselsumpf. Pass auf!');}
      nightT-=dt;if(nightT<=0){nightT=NIGHT.every;let n=0;for(const z of G.zombies)if(z.nightSK&&!z.dead&&!(z.dying>0))n++;
        if(n<NIGHT.max&&!camp&&G.zombies.length<40){const a0=Math.random()*6.283;
          for(let i=0;i<10;i++){const a=a0+i*.63,r=rnd(12,18),x=P.x+Math.cos(a)*r,z=P.z+Math.sin(a)*r;if(!fits(x,z,.5))continue;
            G.spawnFree('SK',x,z,1,{nightSK:true,aggro:true});G.puff(x,1,z,[.8,.85,.9],12);break;}}}}
    wasNight=night;
    /* Blasen: gleich taucht etwas auf */
    for(let i=bubbles.length-1;i>=0;i--){const b=bubbles[i];b.t-=dt;if(Math.random()<dt*14)G.puff(b.x+rnd(-.4,.4),.05,b.z+rnd(-.4,.4),[.35,.42,.22],1);
      if(b.t<=0){bubbles.splice(i,1);riseNow(b.x,b.z,b.boss);}}
    if(!camp){riseT-=dt*(night?2:1);
      if(riseT<=0){riseT=rnd(RISE.every[0],RISE.every[1]);let n=0;for(const z of G.zombies)if(z.risen&&!z.dead&&!(z.dying>0))n++;
        if(n<RISE.max){const p=riseSpot(P.x,P.z,[RISE.r[0],6,8,RISE.r[1]],true);if(p){bubbles.push({x:p[0],z:p[1],t:RISE.warn});G.beep(90,.5,'sine',.05,-20);}}}}
    /* Fallen */
    for(const h of HOUSES){const p=h.plate;if(!p)continue;if(p.snap>0)p.snap-=dt;
      if(!p.armed){p.t-=dt;if(p.t<=0)p.armed=true;continue;}
      const dd=Math.hypot(P.x-p.x,P.z-p.z);
      if(dd<3.5&&!d.trapHint&&!camp){d.trapHint=true;G.toast('Vorsicht! Die rostige Platte im Haus ist eine Falle. Geh drumherum.');}
      if(dd<.75&&P.y<.3&&P.protect<=0&&P.inv<=0){p.armed=false;p.t=TRAP.re;p.snap=.5;P.root=Math.max(P.root,TRAP.root);
        G.damagePlayer(Math.max(TRAP.dmg,G.maxHp()*TRAP.dmgF),false,{x:p.x,z:p.z,trap:true});G.floatText(P.x,P.y+2.2,P.z,'Falle!','dmg');
        G.beep(220,.12,'square',.08);G.noise(.25,.25,1800);kick(.4);if(G.state!=='play')return;}}
    /* Boss */
    if(boss&&(boss.dead||G.zombies.indexOf(boss)<0))gone();
    if(!boss&&mpGuest()){appearT=-1;const m=mirror();
      if(m){boss=m;armed=false;phase=m.hp<m.max*.5?2:1;barSig='';if(m.hp>=m.max*.95){G.banner('Mini-Boss!');G.toast('Die '+BOSS.name+' ist da! Wenn sie zaubert, leuchtet ein grüner Kreis. Danach werden Zombies darin unsichtbar.');}bar();}}
    else if(!boss){checkT-=dt;
      const ready=()=>armed&&here()&&G.spawners.length>0&&G.spawners.every(s=>s.dead||s.msp);
      if(appearT>=0){appearT-=dt;if(appearT<=0){appearT=-1;if(ready()){armed=false;appear();}}}
      else if(checkT<=0){checkT=.5;if(ready()){appearT=2.5;G.toast('Ein Kichern im Nebel. Da kommt jemand!');G.beep(500,.8,'sine',.05,300);}}}
    if(!alive()){warn('');return;}
    if(selfT>0){selfT-=dt;if(selfT<=0&&boss.hexT0)unhex(boss);}
    if(phase===1&&boss.hp<boss.max*.5){phase=2;boss.speed=BOSS.speed*1.2;G.banner('Phase 2: Hexen-Nebel!');
      G.toast('Jetzt wird auch die Hexe selbst kurz unsichtbar, und sie ruft mehr Moorzombies.');G.beep(140,1,'sawtooth',.08,80);G.puff(boss.x,boss.y+2,boss.z,[.6,.3,.8],26);if(!tk)trickT=Math.min(trickT,2);bar();}
    const near=Math.hypot(boss.x-P.x,boss.z-P.z)<28;let wt='',wc='';
    if(tk&&near&&tk.t>0){if(tk.k==='hex')wt='Die Hexe zaubert! Raus aus dem grünen Kreis!',wc='';else wt='Blasen im Moor! Gleich kommen Moorzombies!',wc='v';}
    else if(selfT>0&&near)wt='Die Hexe ist unsichtbar! Folge den grünen Funken.',wc='v';
    warn(camp?'':wt,wc);
  });

  HOOK.zombie.push((z,dt,sees,dist)=>{
    try{
      /* Moorzombie taucht auf */
      if(z.rise>0){z.rise-=dt;z.y=-2.2*Math.max(0,z.rise/RISE.time);z.wind=0;z.atkCd=Math.max(z.atkCd,.5);z.kx=z.kz=0;if(z.rx0===undefined){z.rx0=z.x;z.rz0=z.z;}z.x=z.rx0;z.z=z.rz0;
        if(Math.random()<dt*10)G.puff(z.x,.1,z.z,[.3,.36,.18],1);return;}
      /* unsichtbar, bis der Zauber endet */
      if(z.hexT0&&z!==boss){if(!(z.ghostT>0))unhex(z);else if(Math.random()<dt*3)G.puff(z.x,z.y+.4,z.z,[.55,1,.45],1);}
      if(z===boss&&z.hexT0&&Math.random()<dt*8)G.puff(z.x+rnd(-.5,.5),z.y+rnd(.5,3),z.z+rnd(-.5,.5),[.55,1,.45],1);
      /* Moor bremst alle außer Moorzombies */
      if(here()&&z.mx!==undefined&&z.t.k!=='MZ'&&z!==boss&&moorAt(z.x,z.z)){z.x=z.mx+(z.x-z.mx)*MOOR.zSlow;z.z=z.mz+(z.z-z.mz)*MOOR.zSlow;}
      z.mx=z.x;z.mz=z.z;
      if(z!==boss){if(z.t&&(z.t.k===BOSS.id))z.dead=true;return;}
      z.kx=z.kz=0;
      const camp=G.inLager(P.x,P.z),hunt=G.state==='play'&&P.invis<=0&&!camp;
      if(G.inLager(z.x,z.z)&&z.px!==undefined&&!G.inLager(z.px,z.pz)){z.x=z.px;z.z=z.pz;}
      if(camp){z.wind=0;z.atkCd=Math.max(z.atkCd,1);}
      if(tk&&tk.t>0){if(z.px!==undefined){z.x=z.px;z.z=z.pz;z.walk=z.pwalk;}z.wind=0;z.atkCd=Math.max(z.atkCd,.6);
        tk.t-=dt;if(tk.t<=0){if(tk.k==='hex')castHex();tk={last:tk.k,t:0,done:true};nextTrick();}}
      else{trickT-=dt;if(trickT<=0){if(!(hunt&&dist<24&&startTrick()))trickT=.6;}}
      G.collide(z,.6,true);
      z.px=z.x;z.pz=z.z;z.pwalk=z.walk;
    }catch(e){err(e);}
  });
  HOOK.hurt.push((z,d,byPlayer)=>{if(z!==boss)return;z.kx=z.kz=0;if(!byPlayer&&z.hp<1)z.hp=1;});

  function dropLoot(x,z){
    const items=[];
    if(G.shared.scrolls)items.push({k:'scroll',kind:'xp'},{k:'scroll',kind:'loot'},{k:'scroll',kind:'gold'},{k:'scroll',kind:'xp'});
    if(G.shared.forge){for(let i=0;i<5;i++)items.push({k:'stone',w:'w'});for(let i=0;i<5;i++)items.push({k:'stone',w:'a'});}
    for(let i=0;i<3;i++)items.push({k:'food',id:'steak'});
    items.forEach((it,i)=>{const a=i/items.length*6.283;let px=x+Math.cos(a)*1.8,pz=z+Math.sin(a)*1.8;if(!fits(px,pz,.3)){px=x;pz=z;}G.dropItem(px,pz,it);});
  }
  HOOK.kill.push((z,reward)=>{
    if(z.hexT0&&z!==boss){z.t=z.hexT0;}
    if(z!==boss&&!(z.net&&z.t&&z.t.k===BOSS.id&&here()))return;
    const d=D(),first=!d.won;d.won=(d.won||0)+1;
    try{dropLoot(z.x,z.z);}catch(e){err(e);}
    try{const ps=G.shared.pass;if(ps&&ps.addPoints)ps.addPoints(BOSS.pass);}catch(e){err(e);}
    for(const q of G.zombies)if(q.hexT0)unhex(q);
    G.puff(z.x,2,z.z,[.6,1,.4],40);kick(.7);
    G.banner('Sumpfhexe besiegt!');
    G.toast(first?'Die Sumpfhexe ist besiegt! Der Weg nach Schloss Berzom ist jetzt frei.':'Die Sumpfhexe ist wieder besiegt! Sammle deine Belohnung ein.');
    later.push([3.2,()=>G.toast('Sammle deine Belohnung ein.')]);
    for(let i=0;i<6;i++)setTimeout(()=>G.beep([330,440,554,659,880,1109][i],i===5?.7:.14,'square',.06),i*120);
    armed=false;gone();G.save();
  });
  HOOK.death.push(()=>{
    bubbles.length=0;
    if(!alive())return;
    if(boss.net||mpOthers())return;                  // Mehrspieler: die anderen kämpfen weiter
    if(boss.hexT0)unhex(boss);
    boss.hp=boss.max;boss.burn=0;phase=1;boss.speed=BOSS.speed;tk=null;selfT=0;nextTrick();
    G.toast('Die '+BOSS.name+' hat sich wieder voll geheilt.');bar();
  });
  HOOK.world.push(i=>{
    armed=true;appearT=-1;checkT=0;later.length=0;bubbles.length=0;gone();wasNight=isNight();nightT=NIGHT.every;
    riseT=rnd(RISE.every[0],RISE.every[1]);
    for(const h of HOUSES){h.opened=false;if(h.plate){h.plate.armed=true;h.plate.t=0;}}
    if(i===idx)D().visited=true;
  });
  HOOK.start.push(()=>{dc=null;D();});
  HOOK.reset.push(()=>{armed=true;appearT=-1;checkT=0;gone();bubbles.length=0;for(const h of HOUSES){h.opened=false;}syncChests();});
  HOOK.hud.push(st=>{
    bar();if(!here())return;
    if(alive()){const d=Math.hypot(boss.x-P.x,boss.z-P.z);if(d>22)st.push(BOSS.name+': '+Math.round(d)+' Blöcke entfernt');}
    if(moorAt(P.x,P.z))st.push('Moor: du kommst kaum voran');
    if(P.root>0&&HOUSES.some(h=>h.plate&&h.plate.snap>-TRAP.root&&!h.plate.armed&&Math.hypot(P.x-h.plate.x,P.z-h.plate.z)<1.2))st.push('In der Falle!');
  });

  /* ================= Häuser, Truhen ================= */
  const ITS=HOUSES.map((h,i)=>({id:'swamp-chest',x:h.chest.x,z:h.chest.z,r:1.8,txt:'Rechtsklick: Truhe öffnen',tt:'Antippen: Truhe öffnen',use(){openChest(i);}}));
  function syncChests(){HOUSES.forEach((h,i)=>{ITS[i].x=h.opened?-999:h.chest.x;ITS[i].z=h.opened?-999:h.chest.z;});}
  function openChest(i){
    const h=HOUSES[i];if(!h||h.opened)return;
    if(G.losBlocked(P.x,P.z,h.chest.x,h.chest.z)){G.toast('Geh ins Haus, dann kommst du an die Truhe.');return;}
    h.opened=true;syncChests();const d=D();d.chests=(d.chests||0)+1;
    const dx=P.x-h.chest.x,dz=P.z-h.chest.z,l=Math.hypot(dx,dz)||1,ox=h.chest.x+dx/l*.8,oz=h.chest.z+dz/l*.8;
    G.dropCoins(ox,oz,CHEST.coins);
    const r=Math.random();
    if(r<.4)G.dropItem(ox,oz,{k:'food',id:'steak'});else if(r<.75&&G.shared.scrolls)G.dropItem(ox,oz,{k:'scroll',kind:Math.random()<.5?'xp':'loot'});
    else if(G.shared.forge)G.dropItem(ox,oz,{k:'stone',w:Math.random()<.5?'w':'a'});
    G.toast('Eine alte Truhe! Darin liegt etwas.');if(!(G.SND.chest&&G.SND.chest(1)))G.SND.coin();G.puff(h.chest.x,1,h.chest.z,[1,.85,.3],14);G.save();
  }
  HOOK.interact.push(w=>w===idx?ITS:[]);
  let deco=[];
  HOOK.solids.push((add,world)=>{
    deco=[];if(world!==idx)return;
    const op={opaque:true},W=.3,top=3.2;
    for(const h of HOUSES){const {x0,z0,x1,z1}=h,cx=h.cx,cz=h.cz,g=.9;
      const side=(s,a0,a1,b0,b1)=>{if(h.door===s){if(s==='s'||s==='n'){add(a0,b0,cx-g,b1,top,op);add(cx+g,b0,a1,b1,top,op);}else{add(a0,b0,a1,cz-g,top,op);add(a0,cz+g,a1,b1,top,op);}}else add(a0,b0,a1,b1,top,op);};
      side('n',x0,x1,z0,z0+W);side('s',x0,x1,z1-W,z1);side('w',x0,x0+W,z0,z1);side('e',x1-W,x1,z0,z1);}
    const free=(x0,z0,x1,z1)=>{for(const s of G.solids){if(s.dead||s.top<1)continue;if(x0<s.x1+.6&&x1>s.x0-.6&&z0<s.z1+.6&&z1>s.z0-.6)return false;}
      for(const t of WDEF.spawners){const x=t[0]*4+2,z=t[1]*4+2;if(Math.hypot(x-(x0+x1)/2,z-(z0+z1)/2)<3.2)return false;}
      for(let x=x0;x<=x1;x+=.5)for(let z=z0;z<=z1;z+=.5){const t=G.tileAt(x,z);if(t!=='G'||G.inLager(x,z))return false;}
      if(Math.hypot(WDEF.spawn.x-(x0+x1)/2,WDEF.spawn.z-(z0+z1)/2)<4)return false;
      for(const p of WDEF.portals)if(Math.hypot(p.x-(x0+x1)/2,p.z-(z0+z1)/2)<4)return false;
      return true;};
    for(const t of TREES){const [x,z]=t;if(!free(x-.4,z-.4,x+.4,z+.4))continue;add(x-.35,z-.35,x+.35,z+.35,4.5);deco.push({k:'tree',x,z});}
    for(const t of STONES){const [x,z]=t;if(!free(x-.4,z-.2,x+.4,z+.2))continue;add(x-.4,z-.15,x+.4,z+.15,1.2);deco.push({k:'stone',x,z});}
  });

  /* ================= Feste Welt zeichnen ================= */
  HOOK.stat.push((m,w,world)=>{
    if(world!==idx)return;
    const TL=G.TILE;
    for(let tz=0;tz<20;tz++)for(let tx=0;tx<21;tx++){const t=(G.W.map||MAP)[tz][tx],x=tx*TL,z=tz*TL,v=G.hash(tx*1.7,tz*2.3);
      if(t==='G'){const c=.36+.07*v;m.top(x,z,x+TL,z+TL,.025,[c*.82,c,c*.6],1,G.T_GRASS);}
      else if(t==='W')w.top(x,z,x+TL,z+TL,-.27,[.14,.18,.09],.8);
      else if(t==='O'){m.top(x,z,x+TL,z+TL,.02,[.16,.18,.09]);w.top(x,z,x+TL,z+TL,.07,[.38,.48,.26],.82,G.T_WASSER);
        for(let i=0;i<3;i++){const a=G.hash(tx*3+i,tz*5),b=G.hash(tx*11,tz*7+i);m.box(null,x+a*3.4,0,z+b*3.4,x+a*3.4+.12,.9+a*.5,z+b*3.4+.12,[.36,.42,.18]);}}   // Schilf
      else if(t==='D'){const c=.42+.06*v;m.top(x,z,x+TL,z+TL,.02,[c,c*.97,c*.9],1,G.T_STEIN);}}
    /* Häuser: dunkles Holz, schiefes Dach, kaputte Fenster */
    const wd=[.3,.22,.15],wd2=[.24,.17,.11],rf=[.2,.16,.14],win=[.05,.06,.04];
    for(const h of HOUSES){const {x0,z0,x1,z1}=h,cx=h.cx,cz=h.cz,g=.9,W=.3,top=3.2;
      const wall=(a0,b0,a1,b1)=>{for(let y=0,i=0;y<top-.01;y+=.8,i++)m.box(null,a0,y,b0,a1,Math.min(top,y+.8),b1,i%2?wd:wd2);};
      const side=(s,a0,a1,b0,b1)=>{if(h.door===s){if(s==='s'||s==='n'){wall(a0,b0,cx-g,b1);wall(cx+g,b0,a1,b1);m.box(null,cx-g,2.4,b0,cx+g,top,b1,wd2);}
        else{wall(a0,b0,a1,cz-g);wall(a0,cz+g,a1,b1);m.box(null,a0,2.4,cz-g,a1,top,cz+g,wd2);}}else wall(a0,b0,a1,b1);};
      side('n',x0,x1,z0,z0+W);side('s',x0,x1,z1-W,z1);side('w',x0,x0+W,z0,z1);side('e',x1-W,x1,z0,z1);
      m.box(null,x0+.3,0,z0+.3,x1-.3,.03,z1-.3,[.26,.2,.14]);
      m.box(null,x0-.4,top,z0-.4,x1+.4,top+.3,z1+.4,rf);m.box(null,x0+.4,top+.3,z0+.6,x1-.4,top+.8,z1-.6,rf);m.box(null,x0+1.2,top+.8,z0+1.4,x1-1.2,top+1.2,z1-1.4,rf);
      m.box(null,x0+.9,top+.3,z0+.9,x0+1.9,top+.34,z0+1.9,[.06,.05,.05]);   // Loch im Dach
      if(h.door!=='n')m.box(null,cx-.6,1.3,z0-.02,cx+.6,2.1,z0+.01,win);if(h.door!=='s')m.box(null,cx-.6,1.3,z1-.01,cx+.6,2.1,z1+.02,win);
      if(h.door!=='w')m.box(null,x0-.02,1.3,cz-.6,x0+.01,2.1,cz+.6,win);if(h.door!=='e')m.box(null,x1-.01,1.3,cz-.6,x1+.02,2.1,cz+.6,win);
      /* Spinnweben in den Ecken */
      m.box(null,x0+.3,top-.5,z0+.3,x0+.8,top-.45,z0+.8,[.8,.8,.82]);m.box(null,x1-.8,top-.5,z1-.8,x1-.3,top-.45,z1-.3,[.8,.8,.82]);}
    /* Brunnen in der Dorfmitte */
    m.box(null,43,0,39,45,.9,41,[.4,.4,.42],1,G.T_STEIN);m.box(null,43.3,.9,39.3,44.7,.92,40.7,[.1,.14,.08]);
    m.box(null,43,0,39,43.2,2.4,39.2,wd);m.box(null,44.8,0,40.8,45,2.4,41,wd);m.box(null,42.8,2.4,38.8,45.2,2.6,41.2,rf);
    for(const o of deco){
      if(o.k==='tree'){const x=o.x,z=o.z,b=[.22,.18,.14];
        m.box(null,x-.3,0,z-.3,x+.3,4.4,z+.3,b);m.box(null,x+.3,2.4,z-.1,x+1.6,2.6,z+.1,b);m.box(null,x+1.4,2.6,z-.1,x+1.6,3.4,z+.1,b);
        m.box(null,x-1.4,3.2,z-.1,x-.3,3.4,z+.1,b);m.box(null,x-.1,3.6,z-1.2,x+.1,3.8,z-.3,b);
        m.box(null,x-1.42,2.2,z-.03,x-1.38,3.2,z+.03,[.3,.42,.2]);}   // hängendes Moos
      else{const x=o.x,z=o.z,c=[.44,.45,.48];m.box(null,x-.4,0,z-.15,x+.4,.9,z+.15,c,1,G.T_STEIN);m.box(null,x-.3,.9,z-.15,x+.3,1.15,z+.15,c,1,G.T_STEIN);
        m.box(null,x-.05,.45,z+.15,x+.05,.75,z+.17,[.2,.2,.22]);m.box(null,x-.15,.55,z+.15,x+.15,.63,z+.17,[.2,.2,.22]);}}
  });

  /* ================= Bewegtes zeichnen ================= */
  const RIM=36,RC=[],RS=[];for(let i=0;i<RIM;i++){RC.push(Math.cos(i/RIM*6.2832));RS.push(Math.sin(i/RIM*6.2832));}
  function lit(c){const L=MOD.light;return[Math.min(1.6,c[0]/Math.max(.25,L[0])),Math.min(1.6,c[1]/Math.max(.25,L[1])),Math.min(1.6,c[2]/Math.max(.25,L[2]))];}
  function ring(mesh,x,y,z,r,q,h,c,al){const n=Math.max(12,Math.min(RIM,Math.round(r*3)));
    for(let i=0;i<n;i++){const k=Math.round(i*RIM/n)%RIM,px=x+RC[k]*r,pz=z+RS[k]*r;mesh.box(null,px-q,y,pz-q,px+q,y+h,pz+q,c,al);}}
  const Q=new Float32Array(12);
  HOOK.render.push((dyn,dynT,camYaw)=>{
    if(!here())return;
    const t=G.time,blink=Math.sin(t*12)>0;
    /* Fallen: rostige Platte mit Zähnen, schnappt zu */
    for(const h of HOUSES){const p=h.plate;if(!p)continue;const c=p.armed?lit([.55,.28,.14]):[.3,.18,.1];
      dyn.box(null,p.x-.55,.03,p.z-.55,p.x+.55,.09,p.z+.55,c);
      const up=p.armed?.12:p.snap>0?.6:.35,tc=[.7,.7,.72];
      for(const s of[-1,1])for(let i=-2;i<=2;i++)dyn.box(null,p.x+i*.2-.04,.09,p.z+s*.5-.04,p.x+i*.2+.04,.09+up,p.z+s*.5+.04,tc);
      if(p.armed)dynT.box(null,p.x-.6,.1,p.z-.6,p.x+.6,.12,p.z+.6,lit([1,.3,.15]),.18+.12*Math.sin(t*4));}
    /* Truhen */
    for(const h of HOUSES){const c=h.chest,o=h.opened;dyn.box(null,c.x-.45,0,c.z-.3,c.x+.45,.55,c.z+.3,[.4,.25,.12]);
      if(o)dyn.box(null,c.x-.45,.55,c.z-.35,c.x+.45,.62,c.z-.28,[.4,.25,.12]);else{dyn.box(null,c.x-.47,.55,c.z-.32,c.x+.47,.68,c.z+.32,[.46,.3,.14]);dyn.box(null,c.x-.07,.35,c.z+.3,c.x+.07,.5,c.z+.33,G.hex('#f4c430'));}}
    /* Blasen im Moor */
    for(const b of bubbles){const k=1-b.t/RISE.warn;for(let i=0;i<5;i++){const a=t*3+i*1.26,r=.3+.5*k,s=.06+.05*Math.sin(t*9+i);dyn.box(null,b.x+Math.cos(a)*r-s,.08,b.z+Math.sin(a)*r-s,b.x+Math.cos(a)*r+s,.08+s*2,b.z+Math.sin(a)*r+s,lit([.4,.5,.25]));}
      ring(dynT,b.x,.08,b.z,1.1,.08,.04,lit(blink?[.75,.4,1]:[.45,.2,.6]),.6);}
    /* Hexen-Zauber: grüner Kreis */
    if(alive()&&tk&&tk.k==='hex'&&tk.t>0){const k=1-tk.t/tk.tt,c=lit(blink?[.5,1,.35]:[.25,.7,.2]);
      ring(dynT,boss.x,.06,boss.z,tk.r,.16,.08,c,.75);ring(dynT,boss.x,.06,boss.z,Math.max(.6,tk.r*k),.12,.05,c,.45);
      for(let i=0;i<6;i++){const a=t*2.5+i*1.05,x=boss.x+Math.cos(a)*1.6,z=boss.z+Math.sin(a)*1.6;dyn.box(null,x-.1,boss.y+2.2+.4*Math.sin(t*5+i),z-.1,x+.1,boss.y+2.4+.4*Math.sin(t*5+i),z+.1,c);}}
    /* Irrlichter über dem Moor, nachts heller */
    const n=isNight()?10:5;
    for(let i=0;i<n;i++){const tx=Math.floor(G.hash(i*3.1,7)*21),tz=Math.floor(G.hash(i*1.7,3)*20);if((G.W.map||MAP)[tz]&&(G.W.map||MAP)[tz][tx]!=='O')continue;
      const x=tx*4+2+Math.sin(t*.4+i)*1.5,z=tz*4+2+Math.cos(t*.3+i*2)*1.5,y=1.2+.4*Math.sin(t*1.3+i);if(Math.hypot(x-P.x,z-P.z)>40)continue;
      dyn.box(null,x-.09,y-.09,z-.09,x+.09,y+.09,z+.09,lit([.7,1,.6]));dynT.box(null,x-.22,y-.22,z-.22,x+.22,y+.22,z+.22,lit([.5,1,.45]),.25);}
    /* Ohne Wetter-Mod: Nebel-Ring gegen das helle Meer am Rand */
    if(!G.shared.weather&&MOD.fog[1]<60){const r=MOD.fog[1]+2,y0=P.y-3,y1=P.y+7,c=[0,0,0],N=24;
      for(let i=0;i<3;i++)c[i]=MOD.sky[i]/(.9777*Math.max(.05,MOD.light[i]));
      for(let i=0;i<N;i++){const a0=i/N*6.2832,a1=(i+1)/N*6.2832,x0=P.x+Math.cos(a0)*r,z0=P.z+Math.sin(a0)*r,x1=P.x+Math.cos(a1)*r,z1=P.z+Math.sin(a1)*r;
        Q[0]=x0;Q[1]=y0;Q[2]=z0;Q[3]=x1;Q[4]=y0;Q[5]=z1;Q[6]=x1;Q[7]=y1;Q[8]=z1;Q[9]=x0;Q[10]=y1;Q[11]=z0;dyn.quad(Q,0,1,0,c,1);}}
  });
  if(HOOK.mini)HOOK.mini.push((c,w)=>{
    if(!here())return;const k=w(G.TILE);
    for(let tz=0;tz<20;tz++)for(let tx=0;tx<21;tx++){const t=(G.W.map||MAP)[tz][tx];if(t!=='G'&&t!=='O'&&t!=='D')continue;
      c.fillStyle=t==='G'?'#3e5a2c':t==='O'?'#5b5a2a':'#6d6a62';c.fillRect(tx*k,tz*k,k,k);}
    c.fillStyle='#3a2a1c';for(const h of HOUSES)c.fillRect(w(h.x0),w(h.z0),w(h.x1-h.x0),w(h.z1-h.z0));
    c.fillStyle='#8a5cf0';for(const p of WDEF.portals)c.fillRect(w(p.x-1.7),w(p.z)-1,w(3.4),4);
    for(const s of G.spawners){c.fillStyle=s.dead?'rgba(0,0,0,.25)':'#000';const q=s.big?5:3;c.fillRect(w(s.x)-q,w(s.z)-q,q*2,q*2);}
    c.fillStyle='#d21f1f';for(const z of G.zombies)if(!(z.dying>0)&&!(z.ghostT>0))c.fillRect(w(z.x)-1,w(z.z)-1,3,3);
  });

  /* ================= Aufgaben und Erfolge ================= */
  try{
    const Q2=G.QUESTS;
    if(Q2&&Q2.push){
      Q2.push({t:'Reise in Welt 8, den Gruselsumpf. Das geht ab Level '+LV+', wenn der Eisriese besiegt ist.',ok:()=>!!D().visited,rw:{xp:250000}});
      Q2.push({t:'Zerstöre alle Spawner in Welt 8 und besiege die Sumpfhexe.',ok:()=>won(),rw:{xp:600000}});
    }
  }catch(e){err(e);}
  if(G.achDef){
    G.achDef('swamp_go','Moorläufer','Reise in Welt 8',()=>!!D().visited,4);
    G.achDef('swamp_boss','Hexenjäger','Besiege die Sumpfhexe',()=>won(),5);
    G.achDef('swamp_loot','Geisterdorf-Entdecker','Öffne 4 Truhen im Geisterdorf',()=>(D().chests||0)>=4,2);
  }

  /* ================= Schnittstelle ================= */
  function nearestAlive(){let b=null,bd=1e9;for(const s of G.spawners){if(s.dead||s.msp)continue;const d=Math.hypot(s.x-P.x,s.z-P.z);if(d<bd){bd=d;b=s;}}return b;}
  G.shared.swamp={
    idx,BOSS,MOOR,NIGHT,RISE,TRAP,HOUSES,MAP,
    get boss(){return alive()?boss:null;},
    get phase(){return alive()?phase:0;},get trick(){return tk;},get selfT(){return selfT;},
    get armed(){return armed;},get pending(){return appearT>=0;},
    get won(){return won();},get visited(){return !!D().visited;},get unlocked(){return !WDEF.need();},
    get night(){return isNight();},get bubbles(){return bubbles;},
    hexed(){return G.zombies.filter(z=>z.hexT0&&z!==boss).length;},
    /* Test-Schalter */
    spawnBoss(){if(!here())G.travel(idx);armed=false;return appear();},
    kill(){if(!alive())return false;G.hurtZombie(boss,boss.hp+1,true);return true;},
    trickNow(k){if(!alive())return;if(k)tk={last:k==='hex'?'call':'hex',t:0,done:true};trickT=0;},
    riseNow(){const p=riseSpot(P.x,P.z,[3,4,6,8,10],true)||riseSpot(P.x,P.z,[3,4,6],false);if(!p)return null;return riseNow(p[0],p[1]);},
    openChest,
    goal(){
      try{
        if(alive())return{txt:'Besiege die '+BOSS.name+'!',x:boss.x,z:boss.z};
        if(appearT>=0&&here())return{txt:'Die '+BOSS.name+' kommt gleich!'};
        if(here()){if(!won()){const s=nearestAlive();if(s)return{txt:'Zerstöre alle Spawner, dann kommt die '+BOSS.name+'.',x:s.x,z:s.z};}return null;}
        const f=G.shared.frost;
        if(!D().visited&&!WDEF.need()&&(G.S.level>=LV||G.S.test)&&(G.S.world<6||(f&&G.S.world===f.idx)))return{txt:'Welt 8 ist offen. Reise durch ein Portal in den Gruselsumpf.'};
      }catch(e){}
      return null;
    }
  };
});
