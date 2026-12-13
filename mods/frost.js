/* Welt 7: Frostgipfel. Eine echte Welt (main:true) mit Schnee, Eisflächen zum Rutschen, Schneestürmen, Kälte,
   zwei eigenen Zombies (Frostzombie, Schneestampfer) und dem Mini-Boss Eisriese (Name ist ein Platzhalter).
   Der Eisriese kommt, wenn alle Spawner zerstört sind, und löst Lawinen aus: erst leuchten Bahnen am Boden, dann rollt Schnee.
   Sein Sieg öffnet Welt 8. Regeln: siehe MODS.md. Für Tests und andere Mods: G.shared.frost */
MVZ.mod('frost',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const err=e=>console.error('Mod-Fehler',e);
  const rnd=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t;

  /* ================= Werte (alles Vorschlag) ================= */
  const LV=180;
  const ICE={grip:1.5,ctrl:.12};                          // Rutschen: wie schnell man Schwung ändert, wie viel direkte Steuerung bleibt
  const STORM={every:[120,240],warn:12,len:40,fog:[3,20]}; // Schneesturm
  const FOG=[45,160];                                     // Sicht in Welt 7 ohne Sturm
  const COLD={base:-8,slow:.85,chill:2.5,chillSlow:.6,noModHurt:.004};
  const SUMMIT={coins:8000};
  const BOSS={id:'ER',name:'Eisriese',acc:'Eisriesen',size:2.6,speed:1.7,hp:200000,hpK:140,dmg:900,dmgF:.3,tdmg:1100,tdmgF:.35,xp:15000,xpF:.6,coins:20000,
    every:[5,7],every2:[4.5,6],warn:1.7,warn2:1.25,lanes:[-3.6,0,3.6],lanes2:[-6.4,-3.2,0,3.2,6.4],laneW:1.05,ball:13,ball2:16,back:13,ahead:9,pass:40};

  /* ================= Karte ================= */
  const MAP=[
"WWWWWWWWWWWWWWWWWWWWW",
"WGGGGGGGGWWWGHHHHHHHW",
"WGGIIIGGGWWWGHHHHHHHW",
"WGGIIIGGGGGGGHHHHHHHW",
"WGGIIIGGGGGGGHHHHHHHW",
"WGGGGGGGWWGGGHHHHHHHW",
"WGGGGGGGWWGGGGGG^GGGW",
"WWWGGGGGGGGGGGGGGGGGW",
"WGGGGGGIIIIGGGWWGGGGW",
"WGGGGGGIIIIGGGWWGGGGW",
"WGGGWWGIIIIGGGGGGIIGW",
"WGGGWWGGGGGGGGGGGIIGW",
"WGGGGGGGGGGGGGWWGGGGW",
"SSSSSSSGGGGGGGWWGGGGW",
"SSSSSSSGGGIIGGGGGGGGW",
"SSSSSSSGGGIIGGGGGGGGW",
"SSSSSSSGGGGGGGGWWGGGW",
"SSSSSSSGGGGGGGGWWGGGW",
"SSSSSSSGGGGGGGGGGGGGW",
"SSSSSSSWWWWWWWWWWWWWW"];
  const WDEF={name:'Welt 7: Frostgipfel',label:'7',main:true,lv:LV,col:'#cfe8ff',mapPrice:200000000,walls:false,frost:true,
    need(){return (G.S.zbKills||0)>=3?'':'erst die drei Zombiebosse in Welt 6 besiegen';},
    spawn:{x:36,z:65.5,yaw:Math.PI/2},
    hint:'Brr, Frostgipfel! Ohne Winterjacke und Strumpfhose frierst du. Auf dem Eis rutschst du. Zerstöre alle Spawner, dann kommt der Eisriese.',
    map:MAP,
    spawners:[[2,1,'FZ'],[7,3,'FZ'],[10,4,'YT'],[1,8,'FZ'],[5,6,'T'],[9,7,'YT'],[12,10,'FZ'],[18,8,'FZ'],[18,12,'YT'],[10,17,'FZ'],[18,17,'G'],[12,3,'FZ'],[16,15,'YT','big']],
    trees:[],
    portals:[{x:36,z:62,ax:'x'}]};
  const idx=G.WORLDS.push(WDEF)-1;
  const here=()=>G.S.world===idx;

  /* Felsen und Tannen (Mitte x,z, halbe Breite). Fällt eins auf ein anderes Hindernis, bleibt es weg */
  const ROCKS=[[26,10,1.1],[30,22,1.3],[42,18,1],[22,50,1.2],[54,29,1.4],[76,46,1.1],[70,66,1.2],[49,62,1],[12,26,1.2],[60,42,1]];
  const FIRS=[[6,22],[18,6],[26,30],[38,26],[50,22],[58,44],[70,34],[78,28],[66,58],[78,74],[34,74],[50,70],[12,46],[40,46]];
  const SUMMIT_POS={x:66.5,z:14};

  /* ================= Zombies ================= */
  G.ZT.FZ={k:'FZ',name:'Frostzombie',hp:9000,dmg:380,roll:3,coins:800,xp:1000,speed:2.6};
  G.ZCOLS.FZ={leg:[.42,.58,.74],arm:[.62,.8,.95],body:[.5,.7,.88],head:[.7,.86,.98]};
  G.ZFACES.FZ=(mesh,b,s,al)=>{const k=[.05,.12,.3],ic=[.85,.95,1];
    mesh.box(b,-.18*s,1.74*s,.26*s,-.06*s,1.87*s,.275*s,[.2,.55,1],al);mesh.box(b,.06*s,1.74*s,.26*s,.18*s,1.87*s,.275*s,[.2,.55,1],al);
    mesh.box(b,-.13*s,1.57*s,.26*s,.13*s,1.62*s,.275*s,k,al);
    for(const x of[-.2,-.05,.1])mesh.box(b,x*s,1.42*s,.26*s,(x+.05)*s,1.57*s,.28*s,ic,al);   // Eiszapfen am Kinn
    mesh.box(b,-.27*s,1.98*s,-.27*s,.27*s,2.04*s,.27*s,[.95,.98,1],al);};
  G.ZT.YT={k:'YT',name:'Schneestampfer',hp:14000,dmg:480,roll:4,coins:1000,xp:1300,speed:2.3,size:1.4};
  G.ZCOLS.YT={leg:[.86,.88,.92],arm:[.9,.92,.96],body:[.94,.95,.98],head:[.9,.93,.97]};
  G.ZFACES.YT=(mesh,b,s,al)=>{const k=[.06,.06,.1];
    mesh.box(b,-.2*s,1.72*s,.26*s,-.07*s,1.84*s,.275*s,k,al);mesh.box(b,.07*s,1.72*s,.26*s,.2*s,1.84*s,.275*s,k,al);
    mesh.box(b,-.16*s,1.53*s,.26*s,.16*s,1.63*s,.275*s,[.35,.5,.7],al);
    mesh.box(b,-.12*s,1.6*s,.27*s,-.06*s,1.66*s,.29*s,[.98,.98,1],al);mesh.box(b,.06*s,1.6*s,.27*s,.12*s,1.66*s,.29*s,[.98,.98,1],al);};
  const T=G.ZT[BOSS.id]={k:BOSS.id,name:BOSS.name,hp:BOSS.hp,dmg:BOSS.dmg,roll:3,coins:BOSS.coins,xp:BOSS.xp,speed:BOSS.speed,size:BOSS.size};
  G.ZCOLS[BOSS.id]={leg:[.55,.7,.85],arm:[.68,.84,.97],body:[.6,.76,.92],head:[.75,.88,1]};
  G.ZFACES[BOSS.id]=(mesh,b,s,al)=>{try{const bx=(x0,y0,z0,x1,y1,z1,c)=>mesh.box(b,x0*s,y0*s,z0*s,x1*s,y1*s,z1*s,c,al);
    const ic=[.9,.97,1],eye=[.15,.75,1],k=[.04,.08,.2];
    bx(-.21,1.76,.26,-.06,1.86,.275,eye);bx(.06,1.76,.26,.21,1.86,.275,eye);
    bx(-.24,1.86,.26,-.04,1.9,.3,k);bx(.04,1.86,.26,.24,1.9,.3,k);
    bx(-.24,1.5,.26,.24,1.66,.31,ic);for(const x of[-.2,-.1,0,.1])bx(x,1.32,.27,x+.07,1.5,.31,ic);   // Eis-Bart
    for(const x of[-.22,-.04,.14])bx(x,2.02,-.1,x+.08,2.3,0,ic);                                    // Eiskrone
    bx(-.36,1.4,-.14,-.3,1.6,.14,ic);bx(.3,1.4,-.14,.36,1.6,.14,ic);
  }catch(e){}};

  /* ================= Daten ================= */
  let dc=null;
  function D(){const m=G.S.mods;if(dc&&m&&m.frost===dc)return dc;dc=G.data('frost',{visited:false,won:0,summit:0,best:0,coldHint:false});return dc;}
  const won=()=>(D().won||0)>0;

  /* ================= Anzeige ================= */
  G.css('#frBar{position:absolute;top:64px;left:calc(min(300px,42vw) + 20px);right:calc(min(300px,42vw) + 20px);display:flex;justify-content:center;pointer-events:none}'+
    '@media (max-width:940px){#frBar{left:218px}}'+
    '#frBar .frB{width:100%;max-width:460px;padding:5px 10px 8px;background:rgba(14,22,34,.88);border:2px solid #1b3a5c}'+
    '#frBar .frH{display:flex;justify-content:space-between;align-items:baseline;gap:12px;white-space:nowrap;color:#fff}'+
    '#frBar .frH b{font-weight:700;font-size:15px;color:#9fd8ff}#frBar .frH span{font-size:14px;color:#f4c430}'+
    '#frBar .frL{position:relative;height:16px;margin-top:3px;background:#0b1a2a;border:2px solid #000}'+
    '#frBar .frL i{position:absolute;inset:0 auto 0 0;width:100%;background:#4aa8e8}#frBar.p2 .frL i{background:#2c6fd1}'+
    '#frBar .frL u{position:absolute;left:50%;top:-4px;bottom:-4px;width:2px;margin-left:-1px;background:#fff;opacity:.7}'+
    'body.touch #frBar{top:36px;left:252px;right:calc(min(230px,36vw) + 8px)}body.touch #frBar .frB{max-width:300px;padding:2px 7px 4px}'+
    'body.touch #frBar .frH b,body.touch #frBar .frH span{font-size:10px}body.touch #frBar .frL{height:8px;margin-top:1px;border-width:1px}'+
    '#frWarn{position:absolute;left:50%;top:64%;transform:translateX(-50%);padding:5px 14px;font-weight:700;font-size:17px;white-space:nowrap;color:#fff;text-shadow:0 1px 0 #000;background:rgba(30,90,170,.92);border:2px solid #000;pointer-events:none;animation:frBlink .5s steps(2,jump-none) infinite}'+
    '#frWarn.s{background:rgba(120,130,150,.92)}'+
    '@keyframes frBlink{from{opacity:1}to{opacity:.62}}'+
    'body.touch #frWarn{top:auto;bottom:104px;font-size:13px;padding:3px 10px}');
  const barEl=G.hud('<div id="frBar" hidden><div class="frB"><div class="frH"><b></b><span></span></div><div class="frL"><i></i><u></u></div></div></div>');
  const warnEl=G.hud('<div id="frWarn" hidden></div>');
  const elName=barEl.querySelector('.frH b'),elPh=barEl.querySelector('.frH span'),elFill=barEl.querySelector('.frL i');
  let barSig='',warnKey='',barTop=0;
  function warn(txt,cls){const k=txt?txt+'|'+(cls||''):'';if(k===warnKey)return;warnKey=k;warnEl.hidden=!txt;if(txt){warnEl.textContent=txt;warnEl.className=cls||'';}}

  /* ================= Welt-Zustand ================= */
  let storm=null,stormK=0,stormNext=rnd(STORM.every[0],STORM.every[1]),stormWarned=false;
  let chill=0,forced=false,coldT=0,coldAcc=0;
  const iv={x:0,z:0},iSet={x:0,z:0,on:false};let iLast=null,iDt=1/60;
  let summitT=0;

  /* ================= Boss-Zustand ================= */
  let boss=null,phase=1,armed=true,appearT=-1,checkT=0,trickT=5,tk=null,tdmg=0;
  const lanes=[],later=[];
  const alive=()=>!!boss&&!boss.dead&&!(boss.dying>0);
  const canHurt=()=>G.state==='play'&&P.inv<=0&&P.protect<=0&&!G.inLager(P.x,P.z);
  const vol=(x,z)=>clamp(1.15-Math.hypot(x-P.x,z-P.z)/40,.15,1);
  const kick=v=>{try{const f=G.shared.feel;if(f&&f.kick)f.kick(v);}catch(e){}};
  function hit(d,sx,sz,push){
    if(!canHurt())return false;
    const r=G.damagePlayer(d*MOD.zDmg,false,{x:sx,z:sz,frost:true});
    if(r!==0&&push){const dx=P.x-sx,dz=P.z-sz,l=Math.hypot(dx,dz)||1;P.kx+=dx/l*push;P.kz+=dz/l*push;}
    if(r!==0)kick(.35);
    return r!==0;
  }
  const probe={x:0,y:0,z:0};
  function fits(x,z,r){
    if(x<2||z<2||x>G.WX-2||z>G.WZ-2)return false;
    const t=G.tileAt(x,z);if(t==='W'||t==='S'||t==='H'||G.inLager(x,z))return false;
    probe.x=x;probe.z=z;probe.y=Math.max(0,G.groundAt(x,z));G.collide(probe,r,true);
    return Math.hypot(probe.x-x,probe.z-z)<.02;
  }
  function spot(){
    let sp=null,bd=1e9;for(const s of G.spawners){if(s.msp)continue;const d=Math.hypot(s.x-P.x,s.z-P.z);if(d<bd){bd=d;sp=s;}}
    const tries=[];if(sp)tries.push([sp.x,sp.z,[3,4,5,6,8,10]]);tries.push([P.x,P.z,[8,10,12,15,20]]);
    for(const [cx,cz,rs] of tries){const a0=Math.random()*6.283;
      for(const r of rs)for(let i=0;i<12;i++){const a=a0+i/12*6.283,x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r;
        if(fits(x,z,.9)&&!G.losBlocked(cx,cz,x,z)&&Math.hypot(x-P.x,z-P.z)>=5)return[x,z];}}
    return null;
  }

  /* 13.12. Mehrspieler: nur der Gastgeber lässt den Boss erscheinen. Ein Gast in derselben Welt nimmt den Spiegel als seinen Boss (Leiste, Phase)
     und bekommt beim Sieg Zähler, Beute, Pass-Punkte und die nächste Welt selbst. Stirbt nur einer, heilt sich der Boss nicht. */
  const mpGuest=()=>{try{const m=G.shared.mp;return !!(m&&m.guestHere&&m.guestHere());}catch(e){return false;}};
  const mpOthers=()=>{try{const m=G.shared.mp;return !!(m&&m.othersAlive&&m.othersAlive());}catch(e){return false;}};
  const mirror=()=>{for(const z of G.zombies)if(z.net&&z.t&&z.t.k===BOSS.id&&!z.dead&&!(z.dying>0))return z;return null;};
  /* ================= Boss: Erscheinen ================= */
  function clearFight(){lanes.length=0;tk=null;warn('');}
  function appear(){
    if(alive())return boss;
    if(!here())return null;
    const p=spot();if(!p)return null;
    clearFight();
    const mh=G.maxHp();
    T.dmg=Math.max(BOSS.dmg,Math.round(BOSS.dmgF*mh));tdmg=Math.max(BOSS.tdmg,Math.round(BOSS.tdmgF*mh));
    T.xp=Math.max(BOSS.xp,Math.round(BOSS.xpF*G.xpNeed()));
    boss=G.spawnFree(BOSS.id,p[0],p[1],1,{frostBoss:true,boss:true,noCorpse:true,speed:BOSS.speed,yaw:Math.atan2(P.x-p[0],P.z-p[1])});
    if(!boss)return null;
    const hp=Math.max(BOSS.hp,Math.round(BOSS.hpK*G.damage()/(P.buff>0?2.5:1)));boss.hp=boss.max=hp;
    phase=1;trickT=rnd(3,4.5);appearT=-1;barSig='';
    G.banner('Mini-Boss!');G.toast('Der '+BOSS.name+' ist da! Er löst Lawinen aus. Wo Bahnen am Boden leuchten, rollt gleich Schnee. Geh zur Seite!');
    G.beep(65,1.3,'sawtooth',.09,-20);setTimeout(()=>G.beep(48,1.4,'sawtooth',.09,-8),380);G.noise(1,.25,180);
    G.puff(p[0],.5,p[1],[.95,.97,1],34);kick(.6);
    bar();return boss;
  }
  function gone(){boss=null;phase=1;clearFight();bar();}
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

  /* ================= Lawinen ================= */
  function castLanes(dirAngle){
    const n=phase===2?BOSS.lanes2:BOSS.lanes,wt=phase===2?BOSS.warn2:BOSS.warn;
    const dx=Math.sin(dirAngle),dz=Math.cos(dirAngle),px=-dz,pz=dx,out=[];
    for(const o of n){const pts=[];let started=false;
      for(let s=-BOSS.back;s<=BOSS.ahead;s+=.5){const x=P.x+dx*s+px*o,z=P.z+dz*s+pz*o;
        const bad=x<1||z<1||x>G.WX-1||z>G.WZ-1||G.tileAt(x,z)==='W'||G.inLager(x,z);
        if(bad){if(started)break;continue;}started=true;pts.push([x,z,Math.max(0,G.groundAt(x,z))]);}
      if(pts.length>=6)out.push({pts,warn:wt,pos:0,hit:false,dx,dz,px,pz,spd:phase===2?BOSS.ball2:BOSS.ball,done:false});}
    for(const l of out)lanes.push(l);
    return out.length;
  }
  function startTrick(){
    if(G.inLager(P.x,P.z))return false;
    const a=Math.atan2(P.x-boss.x,P.z-boss.z);
    if(!castLanes(a))return false;
    tk={k:'lanes',n:phase===2?2:1,a,t:0};
    G.beep(140,.8,'sawtooth',.06*vol(boss.x,boss.z),-60);G.noise(.8,.14*vol(boss.x,boss.z),500);
    return true;
  }
  function nextTrick(){const iv2=phase===2?BOSS.every2:BOSS.every;trickT=rnd(iv2[0],iv2[1]);}

  /* ================= Welt-Effekte ================= */
  function weatherCtl(){
    const w=G.shared.weather;if(!w)return;
    try{if(w.kind!=='schnee'){w.set('schnee',true);w.base=COLD.base;forced=true;}
      if(w.base>COLD.base)w.base=COLD.base;
      if(w.left<120)w.left=600;forced=true;}catch(e){err(e);}
  }
  function release(){const w=G.shared.weather;if(forced&&w){try{w.left=Math.min(w.left,4);}catch(e){}}forced=false;}
  function onIce(){return G.tileAt(P.x,P.z)==='I'&&P.y<.4&&!P.inWater&&!(P.eyeUp>0);}
  function slide(dt){
    const keys=G.keys,joy=(window.MVZ&&MVZ.joy)||{x:0,y:0};
    /* Schwung an Mauern abbremsen: wie weit kam er wirklich? */
    if(iLast&&iSet.on){const ax=(P.x-iLast.x)/iDt,az=(P.z-iLast.z)/iDt;
      if(iv.x>0&&ax<iv.x*.5)iv.x=Math.max(0,ax);else if(iv.x<0&&ax>iv.x*.5)iv.x=Math.min(0,ax);
      if(iv.z>0&&az<iv.z*.5)iv.z=Math.max(0,az);else if(iv.z<0&&az>iv.z*.5)iv.z=Math.min(0,az);}
    let fx=0,fz=0;
    if(P.exhaust<=0&&P.laugh<=0&&P.root<=0&&!P.sit){if(keys.KeyW)fz+=1;if(keys.KeyS)fz-=1;if(keys.KeyD)fx+=1;if(keys.KeyA)fx-=1;fx+=joy.x||0;fz-=joy.y||0;}
    const sn=Math.sin(P.yaw),cs=Math.cos(P.yaw);let dx=sn*fz+cs*fx,dz=-cs*fz+sn*fx;const l=Math.hypot(dx,dz);
    const run=(keys.ShiftLeft||keys.ShiftRight||joy.run)&&P.stam>0&&P.exhaust<=0,sp=(run?7.2:4.6)*Math.min(1,l);
    const tx=l>.1?dx/l*sp:0,tz=l>.1?dz/l*sp:0,k=Math.min(1,ICE.grip*dt);
    iv.x+=(tx-iv.x)*k;iv.z+=(tz-iv.z)*k;
    MOD.pSpeed*=ICE.ctrl;
    const dec=Math.exp(-8*iDt);
    const ex=iSet.on?P.kx-iSet.x*dec:P.kx,ez=iSet.on?P.kz-iSet.z*dec:P.kz;
    P.kx=iv.x+ex;P.kz=iv.z+ez;iSet.x=iv.x;iSet.z=iv.z;iSet.on=true;
  }
  function noSlide(){iSet.on=false;iv.x=0;iv.z=0;}   // beim Verlassen des Eises klingt der Schwung im Kern über P.kx ab

  /* 13.12. Mehrspieler: der Schneesturm kommt beim Gastgeber und gilt für alle im Frostgipfel */
  const NETS={ch:'frs',every:1.5,min:.25,
    get(){return here()?{s:storm?Math.max(.01,Math.round(storm.t*10)/10):0,n:Math.round(stormNext*10)/10,w:stormWarned?1:0}:null;},
    set(v){if(!v||!here())return;
      if(v.s>0&&!storm){storm={t:v.s};G.noise(2,.2,250);}
      else if(!(v.s>0)&&storm){storm=null;G.toast('Der Schneesturm ist vorbei.');}
      if(storm)storm.t=v.s;stormNext=+v.n||0;
      if(v.w&&!stormWarned&&!storm){stormWarned=true;G.banner('Schneesturm zieht auf!');G.toast('Gleich kommt ein Schneesturm. Dann siehst du fast nichts mehr. Bleib in der Nähe des Lagers oder kämpfe vorsichtig.');G.noise(1.5,.12,300);}
      else if(!v.w)stormWarned=false;}};
  (G.mpStates=G.mpStates||[]).push(NETS);
  const stormFollow=()=>!!(NETS.h&&NETS.h.got);
  HOOK.update.push(dt=>{
    for(let i=0;i<later.length;i++){const l=later[i];l[0]-=dt;if(l[0]<=0){later.splice(i--,1);try{l[1]();}catch(e){err(e);}}}
    if(!here()){if(forced)release();if(boss)gone();warn('');return;}
    if(G.state!=='play')return;
    const d=D();
    /* Kälte über den Wetter-Mod */
    weatherCtl();
    const w=G.shared.weather,camp=G.inLager(P.x,P.z);
    if(w){if(w.exposed){MOD.pSpeed*=COLD.slow;if(!d.coldHint){d.coldHint=true;G.toast('Hier ist es eiskalt! Mit Winterjacke und Strumpfhose frierst du nicht. Die gibt es im Shop unter „Kleidung“.');}}}
    else if(!camp&&G.elemRes()<40){MOD.pSpeed*=COLD.slow;coldT+=dt;if(coldT>=1){coldT-=1;coldAcc+=G.maxHp()*COLD.noModHurt;const n=Math.floor(coldAcc);if(n>=1){coldAcc-=n;G.damagePlayer(n,true);if(G.state!=='play')return;}}}
    if(chill>0){chill-=dt;MOD.pSpeed*=COLD.chillSlow;}
    /* Sicht: Schnee-Nebel des Wetter-Mods durch die Gipfel-Sicht ersetzen */
    if(w&&w.vis){MOD.fog[0]*=FOG[0]/Math.max(1,w.vis.fog[0]);MOD.fog[1]*=FOG[1]/Math.max(1,w.vis.fog[1]);}
    else{MOD.fog[0]=Math.min(MOD.fog[0],FOG[0]);MOD.fog[1]=Math.min(MOD.fog[1],FOG[1]);}
    MOD.light[0]*=.97;MOD.light[2]*=1.03;
    /* Schneesturm */
    if(storm){storm.t-=dt;if(storm.t<=0&&stormFollow())storm.t=.01;else if(storm.t<=0){storm=null;stormNext=rnd(STORM.every[0],STORM.every[1]);stormWarned=false;G.toast('Der Schneesturm ist vorbei.');}}
    else{stormNext-=dt;
      if(stormFollow()&&stormNext<.5)stormNext=.5;   // Gast: der Sturm beginnt erst, wenn der Gastgeber es sagt
      if(!stormWarned&&stormNext<=STORM.warn){stormWarned=true;G.banner('Schneesturm zieht auf!');G.toast('Gleich kommt ein Schneesturm. Dann siehst du fast nichts mehr. Bleib in der Nähe des Lagers oder kämpfe vorsichtig.');G.noise(1.5,.12,300);}
      if(stormNext<=0){storm={t:STORM.len};G.noise(2,.2,250);}}
    stormK=clamp(stormK+(storm?.5:-.5)*dt,0,1);
    if(stormK>0){const k=stormK*stormK*(3-2*stormK);
      MOD.fog[0]=lerp(MOD.fog[0],STORM.fog[0],k);MOD.fog[1]=lerp(MOD.fog[1],STORM.fog[1],k);
      const lm=Math.max(.25,(MOD.light[0]+MOD.light[1]+MOD.light[2])/3),tg=[.86*lm,.89*lm,.94*lm];
      for(let i=0;i<3;i++)MOD.sky[i]=lerp(MOD.sky[i],tg[i],k);
      if(Math.random()<dt*.6)G.noise(.8,.05*k,400);}
    /* Rutschen auf Eis */
    if(onIce())slide(dt);else noSlide();
    iLast={x:P.x,z:P.z};iDt=dt;
    /* Gipfel-Truhe zählt herunter */
    if(summitT>0)summitT-=dt;
    /* Boss */
    if(boss&&(boss.dead||G.zombies.indexOf(boss)<0))gone();
    if(!boss&&mpGuest()){appearT=-1;const m=mirror();
      if(m){boss=m;armed=false;phase=m.hp<m.max*.5?2:1;barSig='';if(m.hp>=m.max*.95){G.banner('Mini-Boss!');G.toast('Der '+BOSS.name+' ist da! Er löst Lawinen aus. Wo Bahnen am Boden leuchten, rollt gleich Schnee. Geh zur Seite!');}bar();}}
    else if(!boss){
      checkT-=dt;
      const ready=()=>armed&&here()&&G.spawners.length>0&&G.spawners.every(s=>s.dead||s.msp);
      if(appearT>=0){appearT-=dt;if(appearT<=0){appearT=-1;if(ready()){armed=false;appear();}}}
      else if(checkT<=0){checkT=.5;if(ready()){appearT=2.5;G.toast('Der Berg grollt. Da kommt etwas Riesiges!');G.noise(1.4,.2,110);kick(.3);}}
    }
    updLanes(dt);
    if(!alive()){warn(lanes.length&&!G.inLager(P.x,P.z)?'Der Schnee rollt!':'');return;}
    if(phase===1&&boss.hp<boss.max*.5){
      phase=2;boss.speed=BOSS.speed*1.2;G.banner('Phase 2: Lawinen von zwei Seiten!');G.toast('Jetzt kommen mehr Lawinen, und gleich danach noch welche quer dazu.');
      G.beep(70,1,'sawtooth',.08,60);G.puff(boss.x,boss.y+3,boss.z,[.9,.95,1],30);if(!tk)trickT=Math.min(trickT,2);bar();}
    const near=Math.hypot(boss.x-P.x,boss.z-P.z)<30;
    let wt='';
    if(lanes.some(l=>l.warn>0)&&near)wt='Lawine! Geh weg von den Bahnen!';
    else if(lanes.length&&near)wt='Der Schnee rollt!';
    warn(G.inLager(P.x,P.z)?'':wt);
  });

  function updLanes(dt){
    for(let i=lanes.length-1;i>=0;i--){const q=lanes[i];
      if(q.warn>0){q.warn-=dt;if(q.warn<=0){const p=q.pts[0];G.noise(.9,.25*vol(p[0],p[1]),250);}continue;}
      const len=(q.pts.length-1)*.5;q.pos+=q.spd*dt;
      if(q.pos>len+1){lanes.splice(i,1);continue;}
      const j=Math.min(q.pts.length-1,Math.max(0,Math.floor(q.pos/.5))),p=q.pts[j];
      if(Math.random()<dt*20)G.puff(p[0],p[2]+.3,p[1],[.95,.97,1],2);
      if(!q.hit&&q.pos<=len&&Math.hypot(P.x-p[0],P.z-p[1])<BOSS.laneW+.45&&Math.abs(P.y-p[2])<1.9){
        q.hit=true;for(const o of lanes)if(o.warn<=0&&Math.abs(o.pos-q.pos)<2)o.hit=true;
        const side=(P.x-p[0])*q.px+(P.z-p[1])*q.pz>=0?1:-1;
        if(hit(tdmg,p[0],p[1],0)){P.kx+=(q.px*side*.8+q.dx*.6)*11;P.kz+=(q.pz*side*.8+q.dz*.6)*11;chill=Math.max(chill,COLD.chill);
          G.floatText(P.x,P.y+2.2,P.z,'Lawine!','dmg');if(G.state!=='play')return;}}}
    if(tk&&!lanes.length){
      if(tk.n>1&&alive()&&!G.inLager(P.x,P.z)){tk.n--;const a=tk.a+Math.PI/2*(Math.random()<.5?1:-1);if(castLanes(a)){tk.a=a;G.beep(150,.6,'sawtooth',.06,-50);}else{tk=null;nextTrick();}}
      else{tk=null;nextTrick();}}
  }

  HOOK.zombie.push((z,dt,sees,dist)=>{
    try{
      if(!z.t||z.t.k!==BOSS.id)return;
      if(z!==boss){z.dead=true;return;}
      z.kx=z.kz=0;
      const camp=G.inLager(P.x,P.z),hunt=G.state==='play'&&P.invis<=0&&!camp;
      if(G.inLager(z.x,z.z)&&z.px!==undefined&&!G.inLager(z.px,z.pz)){z.x=z.px;z.z=z.pz;}
      if(camp){z.wind=0;z.atkCd=Math.max(z.atkCd,1);}
      if(tk&&lanes.some(l=>l.warn>0)&&z.px!==undefined){z.x=z.px;z.z=z.pz;z.walk=z.pwalk;z.wind=0;z.atkCd=Math.max(z.atkCd,.6);
        z.yaw=Math.atan2(P.x-z.x,P.z-z.z);}
      if(!tk){trickT-=dt;if(trickT<=0){if(!(hunt&&dist<26&&startTrick()))trickT=.6;}}
      G.collide(z,.7,true);
      z.px=z.x;z.pz=z.z;z.pwalk=z.walk;
    }catch(e){err(e);}
  });
  HOOK.hurt.push((z,d,byPlayer)=>{if(z!==boss)return;z.kx=z.kz=0;if(!byPlayer&&z.hp<1)z.hp=1;});

  /* Frostzombie: Treffer machen kurz langsam */
  HOOK.incoming.push((d,raw,src)=>{
    if(!here()||!src||!src.t)return;
    if(src.t.k==='FZ'){if(chill<=0)G.floatText(P.x,P.y+2.2,P.z,'Eiskalt!','dmg');chill=Math.max(chill,COLD.chill);}
  });

  function dropLoot(x,z){
    const items=[];
    if(G.shared.scrolls)items.push({k:'scroll',kind:'xp'},{k:'scroll',kind:'loot'},{k:'scroll',kind:'gold'});
    if(G.shared.forge){for(let i=0;i<4;i++)items.push({k:'stone',w:'w'});for(let i=0;i<4;i++)items.push({k:'stone',w:'a'});}
    for(let i=0;i<3;i++)items.push({k:'food',id:'steak'});
    items.forEach((it,i)=>{const a=i/items.length*6.283;let px=x+Math.cos(a)*1.8,pz=z+Math.sin(a)*1.8;if(!fits(px,pz,.3)){px=x;pz=z;}G.dropItem(px,pz,it);});
  }
  HOOK.kill.push((z,reward)=>{
    if(z!==boss&&!(z.net&&z.t&&z.t.k===BOSS.id&&here()))return;
    const d=D(),first=!d.won;d.won=(d.won||0)+1;
    try{dropLoot(z.x,z.z);}catch(e){err(e);}
    try{const ps=G.shared.pass;if(ps&&ps.addPoints)ps.addPoints(BOSS.pass);}catch(e){err(e);}
    G.puff(z.x,3,z.z,[.9,.96,1],40);kick(.7);
    G.banner('Eisriese besiegt!');
    G.toast(first?'Der Eisriese ist besiegt! Welt 8, der Gruselsumpf, ist jetzt offen. Reise durchs Portal!':'Der Eisriese ist wieder besiegt! Sammle deine Belohnung ein.');
    later.push([3.2,()=>G.toast('Sammle deine Belohnung ein.')]);
    for(let i=0;i<6;i++)setTimeout(()=>G.beep([392,523,659,784,1047,1319][i],i===5?.7:.14,'square',.06),i*120);
    armed=false;gone();G.save();
  });
  HOOK.death.push(()=>{
    lanes.length=0;tk=null;warn('');chill=0;
    if(!alive())return;
    if(boss.net||mpOthers())return;                  // Mehrspieler: die anderen kämpfen weiter
    boss.hp=boss.max;boss.burn=0;phase=1;boss.speed=BOSS.speed;nextTrick();
    G.toast('Der '+BOSS.name+' hat sich wieder voll geheilt.');bar();
  });
  HOOK.world.push(i=>{
    armed=true;appearT=-1;checkT=0;later.length=0;gone();chill=0;iSet.on=false;iv.x=iv.z=0;iLast=null;
    storm=null;stormK=0;stormWarned=false;stormNext=rnd(60,STORM.every[1]);
    if(i===idx){const d=D();if(!d.visited){d.visited=true;}weatherCtl();}
    else if(forced)release();
  });
  HOOK.start.push(()=>{dc=null;D();});
  HOOK.reset.push(()=>{armed=true;appearT=-1;checkT=0;gone();summitT=0;});
  HOOK.hud.push(st=>{
    bar();
    if(!here())return;
    if(alive()){const d=Math.hypot(boss.x-P.x,boss.z-P.z);if(d>22)st.push(BOSS.name+': '+Math.round(d)+' Blöcke entfernt');}
    if(chill>0)st.push('Eiskalt: du bist langsamer');
    if(onIce())st.push('Eis! Du rutschst');
    if(storm)st.push('Schneesturm');
    if(!G.shared.weather&&!G.inLager(P.x,P.z)&&G.elemRes()<40)st.push('Du frierst');
  });

  /* ================= Hindernisse, Truhe ================= */
  let deco=[];
  HOOK.solids.push((add,world)=>{
    deco=[];if(world!==idx)return;
    const free=(x0,z0,x1,z1)=>{for(const s of G.solids){if(s.dead||s.top<1)continue;if(x0<s.x1+.6&&x1>s.x0-.6&&z0<s.z1+.6&&z1>s.z0-.6)return false;}
      for(const t of WDEF.spawners){const x=t[0]*4+2,z=t[1]*4+2;if(Math.hypot(x-(x0+x1)/2,z-(z0+z1)/2)<3.2)return false;}
      for(let x=x0;x<=x1;x+=.5)for(let z=z0;z<=z1;z+=.5){const t=G.tileAt(x,z);if(t!=='G'||G.inLager(x,z))return false;}
      if(Math.hypot(WDEF.spawn.x-(x0+x1)/2,WDEF.spawn.z-(z0+z1)/2)<4)return false;
      for(const p of WDEF.portals)if(Math.hypot(p.x-(x0+x1)/2,p.z-(z0+z1)/2)<4)return false;
      return true;};
    for(const r of ROCKS){const [x,z,h]=r;if(!free(x-h,z-h,x+h,z+h))continue;add(x-h,z-h,x+h,z+h,1.6+h*.6);deco.push({k:'rock',x,z,h});}
    for(const f of FIRS){const [x,z]=f;if(!free(x-.4,z-.4,x+.4,z+.4))continue;add(x-.35,z-.35,x+.35,z+.35,5);deco.push({k:'fir',x,z});}
    /* Gipfel: Fahnenmast */
    add(SUMMIT_POS.x+1.6,SUMMIT_POS.z-.15,SUMMIT_POS.x+1.9,SUMMIT_POS.z+.15,G.HIGH+5);
  });
  const IT_SUMMIT={id:'frost-summit',x:SUMMIT_POS.x,z:SUMMIT_POS.z,r:2.6,txt:'Rechtsklick: Gipfel-Truhe öffnen',tt:'Antippen: Gipfel-Truhe öffnen',use(){
    if(P.y<G.HIGH-.5)return;
    if(summitT>0){G.toast('Die Gipfel-Truhe ist leer. Nach dem nächsten Map-Reset ist sie wieder voll.');return;}
    summitT=1e9;const d=D();d.summit=(d.summit||0)+1;
    G.dropCoins(SUMMIT_POS.x+1,SUMMIT_POS.z+1,SUMMIT.coins);
    G.dropItem(SUMMIT_POS.x-1,SUMMIT_POS.z+1,{k:'food',id:'steak'});
    if(G.shared.scrolls)G.dropItem(SUMMIT_POS.x,SUMMIT_POS.z+1.5,{k:'scroll',kind:'gold'});
    G.banner('Ganz oben!');G.toast('Du hast die Gipfel-Truhe gefunden!');G.SND.quest();G.puff(SUMMIT_POS.x,G.HIGH+1,SUMMIT_POS.z,[1,.85,.3],24);G.save();
  }};
  HOOK.interact.push(w=>w===idx?[IT_SUMMIT]:[]);

  /* ================= Feste Welt zeichnen ================= */
  HOOK.stat.push((m,w,world)=>{
    if(world!==idx)return;
    const TL=G.TILE;
    for(let tz=0;tz<20;tz++)for(let tx=0;tx<21;tx++){const t=(G.W.map||MAP)[tz][tx],x=tx*TL,z=tz*TL,v=G.hash(tx*1.3,tz*2.1);
      if(t==='G'){const c=.9+.08*v;m.top(x,z,x+TL,z+TL,.025,[c,c+.02,c+.06]);
        for(let i=0;i<3;i++){const a=G.hash(tx*7+i,tz*3+i),b=G.hash(tx*5+i*3,tz*9+i);m.top(x+a*3.2,z+b*3.2,x+a*3.2+.7,z+b*3.2+.5,.035,[.82,.87,.96]);}}
      else if(t==='H'){const c=.92+.06*v;m.top(x,z,x+TL,z+TL,G.HIGH+.025,[c,c+.02,c+.05]);}
      else if(t==='I'){m.top(x,z,x+TL,z+TL,.02,[.62,.84,.98]);w.top(x,z,x+TL,z+TL,.05,[.92,.98,1],.35);
        for(let i=0;i<2;i++){const a=G.hash(tx*3+i,tz*5),b=G.hash(tx*11,tz*7+i);m.top(x+a*3,z+b*3,x+a*3+1,z+b*3+.08,.04,[.95,.99,1]);}}}
    /* Eisschollen auf dem Wasser */
    for(let tz=0;tz<20;tz++)for(let tx=0;tx<21;tx++){if((G.W.map||MAP)[tz][tx]!=='W')continue;const v=G.hash(tx*2.7,tz*1.9);if(v>.45)continue;
      const x=tx*TL+.6+v*1.6,z=tz*TL+.5+G.hash(tz,tx)*1.8;w.top(x,z,x+1.4+v,z+1.1+v,-.26,[.9,.96,1],.92);}
    for(const o of deco){
      if(o.k==='rock'){const h=o.h,r=[.55,.57,.6],r2=[.48,.5,.53],sn=[.95,.97,1];
        m.box(null,o.x-h,-.2,o.z-h,o.x+h,1+h*.4,o.z+h,r,1,G.T_STEIN);m.box(null,o.x-h*.7,1+h*.4,o.z-h*.6,o.x+h*.6,1.6+h*.6,o.z+h*.7,r2,1,G.T_STEIN);
        m.box(null,o.x-h*.75,1.6+h*.6,o.z-h*.65,o.x+h*.65,1.75+h*.6,o.z+h*.75,sn);m.box(null,o.x-h-.02,1+h*.4,o.z-h-.02,o.x+h+.02,1.1+h*.4,o.z+h+.02,sn);}
      else{const x=o.x,z=o.z,g=[.12,.32,.2],g2=[.16,.38,.24],sn=[.96,.98,1];
        m.box(null,x-.3,0,z-.3,x+.3,1.4,z+.3,[.42,.28,.16]);
        m.box(null,x-1.7,1.4,z-1.7,x+1.7,2.4,z+1.7,g);m.box(null,x-1.8,2.4,z-1.8,x+1.8,2.55,z+1.8,sn);
        m.box(null,x-1.2,2.55,z-1.2,x+1.2,3.5,z+1.2,g2);m.box(null,x-1.3,3.5,z-1.3,x+1.3,3.62,z+1.3,sn);
        m.box(null,x-.7,3.62,z-.7,x+.7,4.5,z+.7,g);m.box(null,x-.75,4.5,z-.75,x+.75,4.6,z+.75,sn);m.box(null,x-.25,4.6,z-.25,x+.25,5.2,z+.25,sn);}}
    /* Gipfel: Truhe und Fahne */
    const H=G.HIGH,sx=SUMMIT_POS.x,sz=SUMMIT_POS.z;
    m.box(null,sx-.6,H,sz-.4,sx+.6,H+.7,sz+.4,G.hex('#7a4a2a'));m.box(null,sx-.62,H+.7,sz-.42,sx+.62,H+.85,sz+.42,G.hex('#f4c430'));
    m.box(null,sx+1.65,H,sz-.1,sx+1.85,H+5,sz+.1,[.75,.75,.78]);m.box(null,sx+1.85,H+3.6,sz-.05,sx+3.6,H+4.8,sz+.05,G.hex('#3d6fb8'));
    m.box(null,sx+2.4,H+3.9,sz-.07,sx+3.1,H+4.5,sz+.07,[.96,.98,1]);
  });

  /* ================= Bewegtes zeichnen ================= */
  const FL=150,FLR=new Float32Array(FL*4);for(let i=0;i<FLR.length;i++)FLR[i]=Math.random();
  const mod=(v,l)=>((v%l)+l)%l;
  const LANE=[.35,.75,1],LANE2=[.15,.45,.9],WHITE=[1.4,1.42,1.48],SNOW=[.96,.98,1];
  function lit(c){const L=MOD.light;return[Math.min(1.6,c[0]/Math.max(.25,L[0])),Math.min(1.6,c[1]/Math.max(.25,L[1])),Math.min(1.6,c[2]/Math.max(.25,L[2]))];}
  HOOK.render.push((dyn,dynT,camYaw)=>{
    if(!here())return;
    const t=G.time,blink=Math.sin(t*14)>0;
    /* Lawinen-Bahnen und Schneebälle */
    for(const q of lanes){
      if(q.warn>0){const c=lit(blink?LANE:LANE2),w=BOSS.laneW;
        for(let i=0;i<q.pts.length;i+=1){const p=q.pts[i],g=p[2]+.05;
          dynT.box(null,p[0]-.25,g,p[1]-.25,p[0]+.25,g+.04,p[1]+.25,c,.35);
          if(i%2===0){dynT.box(null,p[0]+q.px*w-.12,g,p[1]+q.pz*w-.12,p[0]+q.px*w+.12,g+.06,p[1]+q.pz*w+.12,c,.75);
            dynT.box(null,p[0]-q.px*w-.12,g,p[1]-q.pz*w-.12,p[0]-q.px*w+.12,g+.06,p[1]-q.pz*w+.12,c,.75);}}}
      else{const len=(q.pts.length-1)*.5;if(q.pos>len)continue;
        const j=Math.min(q.pts.length-1,Math.floor(q.pos/.5)),p=q.pts[j],r=BOSS.laneW,rot=q.pos*1.4;
        const mm=G.M.mul(G.M.tr(p[0],p[2]+r,p[1]),G.M.mul(G.M.ry(Math.atan2(q.dx,q.dz)),G.M.rx(rot)));
        dyn.box(mm,-r,-r,-r,r,r,r,SNOW);dyn.box(mm,-r*.8,-r*1.08,-r*.8,r*.8,r*1.08,r*.8,[.88,.92,.98]);
        for(let k=1;k<4;k++){const jj=Math.max(0,j-k*2),pp=q.pts[jj],s=.35-k*.07;dyn.box(null,pp[0]-s,pp[2],pp[1]-s,pp[0]+s,pp[2]+s*1.5,pp[1]+s,SNOW);}}}
    /* Schneesturm-Flocken fliegen quer */
    if(stormK>.02){const n=Math.round(FL*stormK),R=10,L=20,H=8,fx=Math.sin(camYaw),fz=-Math.cos(camYaw),lx=P.x+fx*5-R,lz=P.z+fz*5-R;
      for(let i=0;i<n;i++){const j=i*4,x=lx+mod(FLR[j]*L+9*t*(.8+.4*FLR[j+3])-lx,L),z=lz+mod(FLR[j+1]*L+3*t-lz,L),y=P.y+mod(FLR[j+2]*H-1.5*t,H)-1;
        const dxp=x-P.x,dzp=z-P.z;if(dxp*dxp+dzp*dzp<1.6)continue;
        const s=.04+.04*FLR[j+3];dyn.box(null,x-s*2,y-s,z-s,x+s*2,y+s,z+s,WHITE);}}
  });

  /* Mini-Karte: Schnee und Eis einfärben, danach Spawner, Zombies und Portal neu darüber */
  if(HOOK.mini)HOOK.mini.push((c,w)=>{
    if(!here())return;const k=w(G.TILE);
    for(let tz=0;tz<20;tz++)for(let tx=0;tx<21;tx++){const t=(G.W.map||MAP)[tz][tx];if(t!=='G'&&t!=='I'&&t!=='H')continue;
      c.fillStyle=t==='G'?'#e6eef5':t==='I'?'#9fd8f5':'#b9c4cf';c.fillRect(tx*k,tz*k,k,k);}
    c.fillStyle='#8a5cf0';for(const p of WDEF.portals)c.fillRect(w(p.x-1.7),w(p.z)-1,w(3.4),4);
    for(const s of G.spawners){c.fillStyle=s.dead?'rgba(0,0,0,.25)':'#000';const q=s.big?5:3;c.fillRect(w(s.x)-q,w(s.z)-q,q*2,q*2);}
    c.fillStyle='#d21f1f';for(const z of G.zombies)if(!(z.dying>0)&&!(z.ghostT>0))c.fillRect(w(z.x)-1,w(z.z)-1,3,3);
    c.fillStyle='#f4c430';c.fillRect(w(SUMMIT_POS.x)-2,w(SUMMIT_POS.z)-2,4,4);
  });

  /* ================= Aufgaben und Erfolge ================= */
  try{
    const Q=G.QUESTS;
    if(Q&&Q.push){
      Q.push({t:'Reise in Welt 7, den Frostgipfel. Das geht ab Level '+LV+', wenn die drei Zombiebosse besiegt sind.',ok:()=>!!D().visited,rw:{xp:150000}});
      Q.push({t:'Zerstöre alle Spawner in Welt 7 und besiege den Eisriesen.',ok:()=>won(),rw:{xp:400000}});
    }
  }catch(e){err(e);}
  if(G.achDef){
    G.achDef('frost_go','Gipfelstürmer','Reise in Welt 7',()=>!!D().visited,4);
    G.achDef('frost_boss','Eisbrecher','Besiege den Eisriesen',()=>won(),5);
    G.achDef('frost_top','Ganz oben','Öffne die Gipfel-Truhe in Welt 7',()=>(D().summit||0)>0,2);
  }

  /* ================= Schnittstelle ================= */
  function nearestAlive(){let b=null,bd=1e9;for(const s of G.spawners){if(s.dead||s.msp)continue;const d=Math.hypot(s.x-P.x,s.z-P.z);if(d<bd){bd=d;b=s;}}return b;}
  G.shared.frost={
    idx,BOSS,ICE,STORM,COLD,MAP,
    get boss(){return alive()?boss:null;},
    get phase(){return alive()?phase:0;},
    get lanes(){return lanes;},get trick(){return tk;},
    get armed(){return armed;},get pending(){return appearT>=0;},
    get won(){return won();},get visited(){return !!D().visited;},
    get storm(){return storm?storm.t:0;},get stormK(){return stormK;},get stormNext(){return stormNext;},set stormNext(v){stormNext=v;stormWarned=v>STORM.warn?false:stormWarned;},
    get chill(){return chill;},get iceV(){return{x:iv.x,z:iv.z};},get onIce(){return onIce();},
    get summitOpen(){return summitT<=0;},
    get unlocked(){return !WDEF.need();},
    /* Test-Schalter */
    spawnBoss(){if(!here())G.travel(idx);armed=false;return appear();},
    kill(){if(!alive())return false;G.hurtZombie(boss,boss.hp+1,true);return true;},
    trickNow(){if(alive()&&!tk)trickT=0;},
    stormNow(sec){stormNext=0;stormWarned=true;if(sec)STORM.len=sec;},
    goal(){
      try{
        if(alive())return{txt:'Besiege den '+BOSS.acc+'!',x:boss.x,z:boss.z};
        if(appearT>=0&&here())return{txt:'Der '+BOSS.name+' kommt gleich!'};
        if(here()){if(!won()){const s=nearestAlive();if(s)return{txt:'Zerstöre alle Spawner, dann kommt der '+BOSS.name+'.',x:s.x,z:s.z};}return null;}
        if(!D().visited&&!WDEF.need()&&(G.S.level>=LV||G.S.test)&&G.S.world<6)return{txt:'Welt 7 ist offen. Reise durch ein Portal zum Frostgipfel.'};
      }catch(e){}
      return null;
    }
  };
});
