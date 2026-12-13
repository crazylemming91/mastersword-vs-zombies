/* Mini-Boss „Zombie-Drache“, ein Bruder des Zombiebosses. Er erscheint in Welt 6, sobald in einem Map-Durchgang
   alle drei Zombiebosse besiegt sind, und fliegt von Norden über die Mitte der Karte ein.
   Er ist kein Kern-Zombie, sondern eine eigene Figur: Er fliegt in weiten Kreisen um den Spieler und nur Pfeile verletzen ihn.
   Phase 1: Feuerbälle auf die Stelle, an der der Spieler steht. Phase 2 (unter 50 % Leben): dazu Tiefflüge mit Feuerspur.
   Regeln stehen in MODS.md. Für Tests und andere Mods: G.shared.dragon */
MVZ.mod('dragon',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;

  /* ================= Name und Texte (der endgültige Name ist noch offen) ================= */
  const NAME='Zombie-Drache';
  const NAME_DER='Der Zombie-Drache';                  // am Satzanfang. Bei einem Eigennamen einfach NAME eintragen
  const TITLE='ein Bruder des Zombiebosses';
  const ACH_NAME='Drachentöter',ACH_TEXT='Besiege den Zombie-Drachen';
  const TXT={
    come:NAME+', '+TITLE+', ist da!',
    hint:'Nur Pfeile können den Drachen verletzen. Bogen und Pfeile gibt es im Shop.',
    p2:'Phase 2: Feuersturm!',p2b:'Jetzt fliegt er auch tief über dich hinweg und speit Feuer!',
    heal:NAME_DER+' hat sich wieder voll geheilt.',
    win:NAME_DER+' ist besiegt!',win2:NAME_DER+' ist besiegt! Sammle deine Belohnung ein.',
    camp:NAME_DER+' kreist vor dem Lager'};
  const WARN=['','Feuerball! Lauf weg!','Du stehst im Feuer! Lauf heraus!','Tiefflug! Lauf zur Seite!'];

  /* ================= Werte ================= */
  const WORLD=5;                                       // Welt 6
  const APPEAR=3;                                      // Sekunden zwischen dem dritten Zombieboss und dem Auftritt
  const HP_MIN=60000,HP_MUL=60;                        // Leben: mindestens 60.000, sonst das 60-Fache des Bogen-Schadens
  const PHASE2=.5;                                     // Phase 2 beginnt unter 50 % Leben
  const FLY={h:[7,11],r:[12,18],speed:7.5,turn:1.5,ahead:8,wide:[.9,-.4],edge:6,round:9,hard:3,   // Höhe, Radius, Tempo, Kurven, Vorausblick; edge, round, hard: Abstand zum Kartenrand
    from:[42,13,-22],to:[42,36],inSpeed:11,            // Auftritt: von Norden zur Mitte der Karte
    camp:[50,58,13]};                                  // steht der Spieler im Lager: Kreis um diesen Punkt mit diesem Radius
  /* Prüfer 11.12.: Mittelpunkt hängt vom Lager ab (großes Lager bis x 40), sonst fliegt der Kreis über den Lagerzaun */
  const campX=()=>Math.max(FLY.camp[0],G.LX+FLY.camp[2]+4);
  const BALL={every:[3,4.5],charge:.8,slow:.55,speed:16,fly:[.9,1.6],r:2.5,dmg:300,pct:.2,range:45,max:4};
  const FIRE={life:4,r:2,dps:60,pct:.05,step:.5,max:14,high:2.5};
  const SWOOP={every:[12,16],first:[4,6],warn:1.2,h:[3,4],speed:17,half:8,gap:2,life:5,r:1.5,past:11,flat:8,side:3.5,tries:8,sparks:110};
  const HIT={body:1.6,head:.8,headMul:1.5,wing:[1.25,1.15],wingMul:.5,neck:.6,tail:.55};
  const LOOT={stones:5,coins:50000,heaps:5,armor:6,book:.5,xp:3,
    near:2.1,far:9,step:.7,apart:1.15,spots:24,edge:.9};   // Plätze: Abstand zum Spieler, zueinander und zu Lava und Hindernissen
  const HINT={every:20,low:6,near:10,first:6};         // Hinweis „Nur Pfeile …“
  const GRACE={ball:1.5,swoop:4};                      // so lange Ruhe, wenn der Spieler aus dem Lager kommt oder sein Schutz endet
  const FALL={g:16,dust:.9};

  /* ================= Zustand ================= */
  let dr=null,phase=1,armed=true,zb=0,appearT=-1,calm=false;
  let fireT=4,swoopT=8,burnT=0,hintT=0,toolT=0,prevDt=1/60,warnNow=0,inFire=false;
  const balls=[],fires=[],later=[];                    // later: Meldungen, die etwas später kommen [Sekunden, Funktion]
  let loot=[];
  const seen=new WeakSet();                            // Pfeile, die schon einmal geprüft wurden
  const alive=()=>!!dr&&dr.mode!=='fall'&&dr.mode!=='dust';
  const lerp=(a,b,t)=>a+(b-a)*t,sm=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
  const wrap=a=>{while(a>Math.PI)a-=6.2832;while(a<-Math.PI)a+=6.2832;return a;};
  const data=()=>G.data('dragon',{kills:0});
  const vol=(x,z)=>G.clamp(1.15-Math.hypot(x-P.x,z-P.z)/45,.15,1);
  const floorY=(x,z)=>Math.max(-.3,G.groundAt(x,z));   // Boden, über Lava die Oberfläche der Lava
  const nearLager=(x,z,r)=>x<28+r&&z>52-r;             // würde ins Lager reichen
  const arrowN=()=>G.arrowCount?G.arrowCount():(G.S.arrows||[]).reduce((a,b)=>a+b,0);
  const need=()=>{let n=0;for(const s of G.spawners)if(s.once&&s.type&&s.type.k==='Z')n++;return n||3;};
  const ready=()=>armed&&G.S.world===WORLD&&zb>=need();
  /* 13.12. Mehrspieler (Fehlerbericht des Vaters: „In Welt 6 tötet einer 2 Bosse, der andere 1 Boss. Dann spawnt der Drache nicht.“)
     Der Gastgeber zählt jeden Zombieboss in Welt 6, egal wer ihn besiegt hat, und nur er lässt den Drachen erscheinen und rechnet ihn.
     Die Gäste sehen eine Puppe (Kanal 'drg': Stand 10-mal pro Sekunde), ihre Pfeile treffen über den Gastgeber, Feuerbälle und Feuerspuren
     kommen bei ihnen an und treffen sie selbst. Beim Sieg bekommt jeder Spieler in Welt 6 Belohnung, Zähler, Goldenes Ei und Erfolg selbst.
     Der Drache nimmt sich alle 15 s (Vorschlag) einen anderen Spieler vor. */
  const CH='drg',FOCUS_T=15;
  const mpo=()=>G.shared.mp;
  const mpGuest=()=>{try{const m=mpo();return !!(m&&m.guestHere&&m.guestHere());}catch(e){return false;}};
  const mpLead=()=>{try{const m=mpo();return !!(m&&m.hostLead&&m.hostLead());}catch(e){return false;}};
  const mpOthers=()=>{try{const m=mpo();return !!(m&&m.othersAlive&&m.othersAlive());}catch(e){return false;}};
  function dsend(d,latest){try{const m=mpo();if(m&&m.role&&m.send)m.send(CH,d,latest?{latest:true}:undefined);}catch(e){}}
  let focus=null,focusT=0;                             // null = ich selbst, sonst ein Mitspieler aus G.NET.remotes
  const TX=()=>focus?focus.x:P.x,TZ=()=>focus?focus.z:P.z;
  function pickFocus(dt){
    let rem=[];try{rem=(G.NET&&G.NET.remotes||[]).filter(r=>r&&r.alive);}catch(e){}
    if(!rem.length){focus=null;return;}
    if(focus&&rem.indexOf(focus)<0){focus=null;focusT=0;}
    focusT-=dt;if(focusT>0)return;focusT=FOCUS_T;
    const all=[null].concat(rem),out=all.filter(q=>q?!G.inLager(q.x,q.z):G.S.hp>0&&!G.inLager(P.x,P.z)),c=out.length?out:all;
    focus=c[Math.floor(Math.random()*c.length)];
  }

  /* ================= Farben ================= */
  const BASE={skin:[.33,.58,.22],dark:[.2,.4,.16],light:[.46,.7,.3],belly:[.66,.7,.4],throat:[.66,.7,.4],rot:[.13,.08,.1],
    bone:[.93,.89,.75],bone2:[.74,.68,.52],memA:[.4,.46,.22],memB:[.29,.35,.17],finger:[.16,.3,.13],maw:[.32,.06,.07]};
  const GLOW={eye:[1,.1,.04],pup:[1,.9,.35],hot:[1,.5,.08],hot2:[1,.9,.4],fl1:[1,.36,.05],fl2:[1,.68,.12],fl3:[1,.93,.45],
    ember:[1,.42,.06],t1:[.72,.2,.02],t2:[1,.52,.08],t3:[.45,.08,.01],stripe:[1,.97,.7],stripe2:[1,.72,.2],ball:[1,.62,.1],core:[1,.95,.55],smoke:[.24,.2,.18]};
  const C={},L={};
  for(const k in BASE)C[k]=BASE[k].slice();
  for(const k in GLOW)L[k]=GLOW[k].slice();
  const FLASH=[1,.3,.24],ASH=[.5,.48,.43],DUST1=[.56,.53,.46],DUST2=[.36,.44,.3],SHADOW=[.02,.03,.02];
  /* Eigene Farben bleiben nachts zum großen Teil erhalten, Leuchtendes (Augen, Feuer, Warnungen) leuchtet immer voll */
  function tune(){
    const Lt=MOD.light,d=dr;
    const fk=d&&d.flash>0?.65:0,ak=d&&!alive()?Math.min(1,d.t*.9+.25):0,gk=d?d.glow*.75:0;
    for(const k in BASE){const b=BASE[k],o=C[k];
      for(let j=0;j<3;j++){let v=b[j];
        if(k==='throat'&&gk>0)v=lerp(v,GLOW.hot[j],gk);
        if(ak>0)v=lerp(v,ASH[j],ak);
        if(fk>0)v=lerp(v,FLASH[j],fk);
        o[j]=v/Math.pow(Math.max(.25,Lt[j]),.7);}}
    for(const k in GLOW){const b=GLOW[k],o=L[k];for(let j=0;j<3;j++)o[j]=b[j]/Math.max(.25,Lt[j]);}
  }

  /* ================= Anzeige ================= */
  G.css('#dragonBar{position:absolute;top:64px;left:calc(min(300px,42vw) + 20px);right:calc(min(300px,42vw) + 20px);display:flex;justify-content:center;transition:top .2s}'+
    '@media (max-width:940px){#dragonBar{left:218px}}'+
    '#dragonBar .plate{width:100%;max-width:460px;padding:5px 10px 8px;border-color:#7a1512}'+
    '#dragonBar .bh{display:flex;justify-content:space-between;align-items:baseline;gap:12px;white-space:nowrap}'+
    '#dragonBar .bh b{font:700 15px var(--f-display);color:#ff8a80;letter-spacing:.03em;overflow:hidden;text-overflow:ellipsis}'+
    '#dragonBar .bh span{font-size:14px;color:var(--gold)}'+
    '#dragonBar .bh span i{font-style:normal}'+
    '#dragonBar .bh small{display:none}'+
    '#dragonBar .bb{position:relative;height:18px;margin-top:3px;background:#2a0d0c;border:2px solid #000}'+
    '#dragonBar .bb i{position:absolute;inset:0 auto 0 0;width:100%;background:#c2302b}'+
    '#dragonBar.p2 .bb i{background:#e0701a}'+
    '#dragonBar .bb u{position:absolute;left:50%;top:-4px;bottom:-4px;width:2px;margin-left:-1px;background:var(--paper);opacity:.75}'+
    '#dragonBar .bb em{position:absolute;inset:0;display:grid;place-items:center;font-style:normal;font-size:13px;line-height:1;text-shadow:0 1px 0 #000}'+
    'body.touch #dragonBar{top:36px;left:252px;right:calc(min(230px,36vw) + 8px)}'+
    'body.touch #dragonBar .plate{max-width:300px;padding:2px 7px 4px}'+
    'body.touch #dragonBar .bh{gap:6px}'+
    'body.touch #dragonBar .bh b{font-size:10px}'+
    'body.touch #dragonBar .bh span{font-size:10px}'+
    'body.touch #dragonBar .bh small{display:inline;font-size:10px}'+
    'body.touch #dragonBar .bb{height:8px;margin-top:1px;border-width:1px}'+
    'body.touch #dragonBar .bb u{top:-2px;bottom:-2px}'+
    'body.touch #dragonBar .bb em{display:none}'+
    '#dragonWarn{position:absolute;left:50%;top:64%;transform:translateX(-50%);padding:5px 14px;font:700 17px var(--f-body);white-space:nowrap;color:#fff;text-shadow:0 1px 0 #000;background:rgba(190,74,10,.92);border:2px solid #000;animation:dragonBlink .5s steps(2,jump-none) infinite}'+
    '#dragonWarn.low{background:rgba(160,24,18,.94);font-size:20px}'+
    '@keyframes dragonBlink{from{opacity:1}to{opacity:.62}}'+
    'body.touch #dragonWarn{top:auto;bottom:104px;font-size:13px;padding:3px 10px}'+
    'body.touch #dragonWarn.low{font-size:15px}');
  const warnEl=G.hud('<div id="dragonWarn" hidden></div>');
  function warn(k){if(k===warnNow)return;warnNow=k;warnEl.hidden=!k;if(k){warnEl.textContent=WARN[k];warnEl.className=k===3?'low':'';}}
  const barEl=G.hud('<div id="dragonBar" hidden><div class="plate"><div class="bh"><b></b><span><i></i><small></small></span></div><div class="bb"><i></i><u></u><em></em></div></div></div>');
  const elName=barEl.querySelector('.bh b'),elPhase=barEl.querySelector('.bh span i'),elPct=barEl.querySelector('.bh small'),elFill=barEl.querySelector('.bb i'),elTxt=barEl.querySelector('.bb em');
  elName.textContent=NAME;
  const num=n=>Math.max(0,Math.ceil(n)).toLocaleString('de-DE');
  let barSig='',barTop=0;
  function bar(){
    if(!alive()){if(!barEl.hidden){barEl.hidden=true;barSig='';}return;}
    if(barEl.hidden)barEl.hidden=false;
    /* Platz machen: unter die Event-Tafel und unter Butterbirnes Leiste (gleiche Stelle), am Handy auch unter Meldungen dort oben */
    let top=0;const ev=G.shared.events,pl=ev&&ev.active?G.$('evPlate'):null,to=G.touch?G.$('toast'):null,bb=G.$('bossBar');
    if(pl&&!pl.hidden)top=pl.getBoundingClientRect().bottom+4;
    if(bb&&!bb.hidden)top=Math.max(top,bb.firstElementChild.getBoundingClientRect().bottom+4);
    if(to&&!to.hidden)top=Math.max(top,to.getBoundingClientRect().bottom+4);
    top=Math.round(top);if(top!==barTop){barTop=top;barEl.style.top=top?top+'px':'';}
    const hp=Math.max(0,Math.ceil(dr.hp)),sig=hp+'|'+dr.max+'|'+phase;
    if(sig===barSig)return;barSig=sig;
    const f=G.clamp(dr.hp/dr.max,0,1);
    elFill.style.width=(f*100)+'%';elTxt.textContent=num(dr.hp)+' / '+num(dr.max)+' ♥';
    elPhase.textContent='Phase '+phase;elPct.textContent=' · '+Math.ceil(f*100)+' %';
    const cls=phase===2?'p2':'';if(barEl.className!==cls)barEl.className=cls;
  }
  let lastHint=-1;
  function hint(){if(G.time<hintT)return false;hintT=G.time+HINT.every;lastHint=G.time;G.toast(TXT.hint);return true;}

  /* ================= Körperhaltung: Matrizen für alle Teile, auch für die Treffer-Kugeln ================= */
  const PS={b:null,n0:null,n1:null,n2:null,h:null,j:null,t:[null,null,null,null,null],wl:[null,null],wr:[null,null],
    head:[0,0,0],mouth:[0,0,0],neck:[[0,0,0],[0,0,0]],tail:[[0,0,0],[0,0,0],[0,0,0]],wing:[[0,0,0],[0,0,0],[0,0,0],[0,0,0]]};
  const TAIL_L=[1,1,1,1,.9],WING_IN=1.95;               // Länge des inneren Flügelstücks
  const MIR=M.id();MIR[0]=-1;
  function pt(m,x,y,z,o){o[0]=m[0]*x+m[4]*y+m[8]*z+m[12];o[1]=m[1]*x+m[5]*y+m[9]*z+m[13];o[2]=m[2]*x+m[6]*y+m[10]*z+m[14];return o;}
  function joint(m,x,y,z,ry,rx,rz){let r=M.mul(m,M.tr(x,y,z));if(ry)r=M.mul(r,M.ry(ry));if(rx)r=M.mul(r,M.rx(rx));if(rz)r=M.mul(r,M.rz(rz));return r;}
  function pose(d){
    let b=M.mul(M.tr(d.x,d.y,d.z),M.ry(d.yaw));
    if(d.pitch)b=M.mul(b,M.rx(d.pitch));if(d.roll)b=M.mul(b,M.rz(d.roll));
    if(d.scale!==1){const s=M.id();s[0]=s[5]=s[10]=d.scale;b=M.mul(b,s);}
    PS.b=b;
    /* Hals in drei Stücken, dann der Kopf. Der Hals dreht sich zum Ziel. */
    const ny=d.lookY*.25,np=d.lookP*.25;
    PS.n0=joint(b,0,.3,1.25,ny,-.6+np);PS.n1=joint(PS.n0,0,0,.9,ny,.1+np);PS.n2=joint(PS.n1,0,0,.9,ny,.25+np);
    PS.h=joint(PS.n2,0,0,.85,ny,.4+np);PS.j=joint(PS.h,0,-.16,-.05,0,d.jaw*.62);
    /* Schwanz schlängelt */
    let t=b;for(let i=0;i<5;i++){const s=(alive()?.22:.5)*Math.sin(d.age*2.3-i*.8)-d.vyaw*.14;t=joint(t,0,i?0:.02,i?-TAIL_L[i-1]:-1.5,s,-.07);PS.t[i]=t;}
    /* Flügel: innen und außen, der äußere Teil schlägt etwas später */
    const a1=d.wBase+d.wAmp*Math.sin(d.flap),a2=.12+d.wAmp*.8*Math.sin(d.flap-1.1);
    PS.wl[0]=joint(b,.7,.42,.5,0,0,a1);PS.wl[1]=joint(PS.wl[0],WING_IN,0,0,0,0,a2);
    PS.wr[0]=M.mul(M.mul(M.mul(b,M.tr(-.7,.42,.5)),MIR),M.rz(a1));PS.wr[1]=joint(PS.wr[0],WING_IN,0,0,0,0,a2);
    /* Punkte für Treffer und Feuer */
    pt(PS.h,0,.05,.6,PS.head);pt(PS.h,0,-.15,1.25,PS.mouth);
    pt(PS.n1,0,0,.2,PS.neck[0]);pt(PS.n2,0,0,.3,PS.neck[1]);
    pt(PS.t[1],0,0,-.2,PS.tail[0]);pt(PS.t[2],0,0,-.3,PS.tail[1]);pt(PS.t[3],0,0,-.4,PS.tail[2]);
    pt(PS.wl[0],1,0,-.8,PS.wing[0]);pt(PS.wl[1],1.05,0,-.6,PS.wing[1]);pt(PS.wr[0],1,0,-.8,PS.wing[2]);pt(PS.wr[1],1.05,0,-.6,PS.wing[3]);
  }

  /* ================= Erscheinen, aufräumen ================= */
  function clearFight(){balls.length=0;fires.length=0;burnT=0;inFire=false;warn(0);}
  function appear(){
    if(alive())return dr;
    clearFight();
    /* Leben wächst mit dem Spieler (ohne die 2,5×-Fähigkeit gerechnet, wie bei Butterbirne) */
    const base=(G.S.bow>=0?G.bowDamage():G.damage())/(P.buff>0?2.5:1),hp=Math.max(HP_MIN,Math.round(HP_MUL*base));
    const inL=G.inLager(P.x,P.z);
    dr={x:FLY.from[0],y:FLY.from[1],z:FLY.from[2],yaw:0,pitch:0,roll:0,vyaw:0,v:FLY.inSpeed,vy:0,hp,max:hp,mode:'enter',age:0,t:0,
      flap:0,rate:6.3,wAmp:.5,wBase:.1,jaw:0,glow:0,tuck:0,charge:0,lookY:0,lookP:0,flash:0,scale:1,
      cx:inL?campX():P.x,cz:inL?FLY.camp[1]:P.z,orb:0,seed:Math.random()*6.283,dir:Math.random()<.5?-1:1,
      th:null,sw:null,tries:0,hold:false,off:false,dvx:0,dvz:0,spin:0,breath:0,brT:0,flapS:0,puffT:0,id:Math.floor(Math.random()*1e9)};
    phase=1;armed=false;appearT=-1;focus=null;focusT=FOCUS_T;
    fireT=G.rnd(BALL.every[0],BALL.every[1]);swoopT=G.rnd(SWOOP.first[0],SWOOP.first[1]);
    hintT=G.time+HINT.first;toolT=HINT.first;
    G.banner('Mini-Boss!');G.toast(TXT.come);
    G.beep(66,.5,'sawtooth',.1,46);setTimeout(()=>G.beep(58,1.7,'sawtooth',.11,-20),330);setTimeout(()=>G.beep(87,1.2,'square',.035,-30),380);G.noise(1.3,.28,240);
    pose(dr);bar();
    return dr;
  }
  /* Drache ist weg (Weltwechsel, neuer Start): alles aufräumen */
  function gone(){dr=null;phase=1;clearFight();bar();}

  /* ================= Fliegen ================= */
  function turnTo(d,yaw,rate,dt){const w=G.clamp(wrap(yaw-d.yaw)*3,-rate,rate);d.vyaw+=(w-d.vyaw)*Math.min(1,dt*5);d.yaw=wrap(d.yaw+d.vyaw*dt);}
  function steer(d,dt,tx,tz,ty,speed,rate){
    turnTo(d,Math.atan2(tx-d.x,tz-d.z),rate,dt);
    d.v+=(speed-d.v)*Math.min(1,dt*1.6);
    d.x+=Math.sin(d.yaw)*d.v*dt;d.z+=Math.cos(d.yaw)*d.v*dt;
    d.vy+=(G.clamp((ty-d.y)*1.4,-5,4)-d.vy)*Math.min(1,dt*3);d.y+=d.vy*dt;
  }
  /* Ziel in die Karte holen (mit runden Ecken): Der Drache bleibt über der Karte, sonst könnten ihn Pfeile nicht erreichen */
  const TG=[0,0];
  function inMap(x,z){
    const e=FLY.edge,rc=FLY.round,x1=G.WX-e,z1=G.WZ-e;
    x=G.clamp(x,e,x1);z=G.clamp(z,e,z1);
    const cx=x<e+rc?e+rc:x>x1-rc?x1-rc:x,cz=z<e+rc?e+rc:z>z1-rc?z1-rc:z;
    if(cx!==x&&cz!==z){const dx=x-cx,dz=z-cz,l=Math.hypot(dx,dz);if(l>rc){x=cx+dx/l*rc;z=cz+dz/l*rc;}}
    TG[0]=x;TG[1]=z;
  }
  function move(d,dt){
    if(d.flash>0)d.flash-=dt;
    if(d.hold)return;
    d.age+=dt;
    const live=alive(),k4=Math.min(1,dt*4);
    let amp=.5,wb=.1,rate=6.3,jaw=0,glow=0,roll=0,pitch=0,look=.3,tuck=0;
    if(d.mode==='enter'){
      steer(d,dt,FLY.to[0],FLY.to[1],FLY.h[1],FLY.inSpeed,FLY.turn);
      if(Math.hypot(FLY.to[0]-d.x,FLY.to[1]-d.z)<9||d.age>8){d.mode='circle';d.th=null;}
      roll=-d.vyaw*.5;pitch=-d.vy/Math.max(4,d.v)*.9;
    }else if(d.mode==='circle'){
      /* weite Kreise um den Spieler. Steht er im Lager, kreist der Drache draußen. */
      const inL=G.inLager(TX(),TZ()),k=Math.min(1,dt*2.5);
      d.cx+=((inL?campX():TX())-d.cx)*k;d.cz+=((inL?FLY.camp[1]:TZ())-d.cz)*k;d.orb+=dt;
      /* der Drache schneidet die Kurve etwas, deshalb liegt das Ziel ein Stück weiter außen */
      const rm=(FLY.r[0]+FLY.r[1])/2+FLY.wide[0],ra=(FLY.r[1]-FLY.r[0])/2+FLY.wide[1],R=inL?FLY.camp[2]:rm+ra*Math.sin(d.orb*.21+d.seed);
      const H=Math.max(0,G.groundAt(d.cx,d.cz))+(FLY.h[0]+FLY.h[1])/2+(FLY.h[1]-FLY.h[0])/2*.9*Math.sin(d.orb*.33+d.seed*2);
      /* Er folgt einem Punkt, der ihm auf dem Kreis ein Stück voraus läuft. Am Kartenrand wird der Kreis abgeschnitten. */
      if(d.th===null)d.th=Math.atan2(d.z-d.cz,d.x-d.cx);
      for(let n=0;n<40;n++){inMap(d.cx+Math.cos(d.th)*R,d.cz+Math.sin(d.th)*R);if(Math.hypot(TG[0]-d.x,TG[1]-d.z)>=FLY.ahead)break;d.th+=d.dir*.04;}
      steer(d,dt,TG[0],TG[1],H,FLY.speed*(d.charge>0?BALL.slow:1),FLY.turn);
      d.x=G.clamp(d.x,FLY.hard,G.WX-FLY.hard);d.z=G.clamp(d.z,FLY.hard,G.WZ-FLY.hard);   // Pfeile fliegen nur über der Karte
      roll=-d.vyaw*.5;pitch=-d.vy/Math.max(4,d.v)*.9;
      if(d.charge>0){const c=1-d.charge/BALL.charge;jaw=.35+.65*c;glow=c;look=1;rate=8;}
    }else if(d.mode==='warn'){
      /* vor dem Tiefflug: bremsen, zum Spieler drehen, etwas sinken, Maul auf */
      const s=d.sw;d.t-=dt;
      d.x+=d.dvx*dt;d.z+=d.dvz*dt;const dec=Math.exp(-3.5*dt);d.dvx*=dec;d.dvz*=dec;
      const k=1-Math.exp(-2.2*dt);d.x+=(s.ax-d.x)*k;d.z+=(s.az-d.z)*k;
      turnTo(d,s.yaw,3.4,dt);
      d.vy=(Math.min(d.y,s.low+3.5)-d.y)*2;d.y+=d.vy*dt;d.v=Math.hypot(d.dvx,d.dvz);
      amp=.72;wb=.2;rate=11;jaw=1;glow=1-d.t/SWOOP.warn;look=1;roll=-d.vyaw*.3;pitch=-.25;tuck=1;
      if(d.t<=0){s.ox=d.x-s.ax;s.oz=d.z-s.az;s.y0=d.y;s.s=-s.D0;s.v=0;d.mode='swoop';
        const v=vol(d.x,d.z);G.beep(190,.9,'sawtooth',.07*v,-120);G.noise(1.1,.3*v,900);}
    }else if(d.mode==='swoop'){
      /* in gerader Linie tief über den Spieler hinweg, dabei brennt der Boden */
      const s=d.sw;s.v=Math.min(SWOOP.speed,s.v+SWOOP.speed*dt/.4);s.s+=s.v*dt;
      const dec=Math.exp(-5*dt);s.ox*=dec;s.oz*=dec;
      let h;if(s.s<-SWOOP.flat)h=lerp(s.y0,s.low,sm((s.s+s.D0)/(s.D0-SWOOP.flat)));else if(s.s<SWOOP.flat)h=s.low;else h=lerp(s.low,s.low+4,sm((s.s-SWOOP.flat)/5));
      d.vy=G.clamp((h-d.y)/Math.max(dt,.001),-14,10);d.y=h;d.x=s.cx+s.dx*s.s+s.ox;d.z=s.cz+s.dz*s.s+s.oz;d.v=s.v;
      turnTo(d,s.yaw,5,dt);
      const fire=s.s>-SWOOP.half-2.5&&s.s<SWOOP.half+1;
      while(s.next<s.spots.length&&s.s>=s.spots[s.next].s-1.5){const q=s.spots[s.next++];
        if(q.ok&&addFire(q.x,q.z,SWOOP.r,SWOOP.life,3)){const v=vol(q.x,q.z);G.noise(.25,.16*v,1400);if(mpLead())dsend({a:'fi',x:+q.x.toFixed(2),z:+q.z.toFixed(2)});}}
      if(fire){                                          // Feueratem: viele kleine Flammen vom Maul schräg nach vorn zum Boden
        const m=PS.mouth;d.brT+=dt*SWOOP.sparks;
        while(d.brT>=1){d.brT-=1;const q=Math.random();
          G.parts.push({x:m[0]+G.rnd(-.15,.15),y:m[1]+G.rnd(-.12,.12),z:m[2]+G.rnd(-.15,.15),vx:s.dx*s.v*.85+G.rnd(-1.3,1.3),vy:-G.rnd(6.5,10.5),vz:s.dz*s.v*.85+G.rnd(-1.3,1.3),life:G.rnd(.28,.42),c:q<.3?L.fl3:q<.7?L.fl2:L.fl1,s:G.rnd(.1,.2)});}}
      d.breath=fire?1:0;amp=.14;wb=.3;jaw=fire?1:.3;glow=fire?1:.3;look=0;tuck=1;pitch=-d.vy/Math.max(6,d.v)*.9;
      if(s.s>=s.past){d.mode='circle';d.th=null;d.sw=null;d.breath=0;d.dir=Math.random()<.5?-1:1;d.vy=G.clamp(d.vy,-2,3);fireT=Math.max(fireT,1.2);}
    }else if(d.mode==='fall'){
      /* besiegt: er stürzt trudelnd ab */
      d.t+=dt;d.vy-=FALL.g*dt;d.y+=d.vy*dt;d.x+=d.dvx*dt;d.z+=d.dvz*dt;const dec=Math.exp(-.7*dt);d.dvx*=dec;d.dvz*=dec;
      d.yaw=wrap(d.yaw+d.spin*dt);d.roll=wrap(d.roll+d.spin*.8*dt);d.pitch+=(.9-d.pitch)*k4;d.vyaw=d.spin*.3;
      d.wBase+=(.95-d.wBase)*k4;d.wAmp+=(.18-d.wAmp)*k4;d.flap+=dt*17;d.jaw+=(1-d.jaw)*k4;d.glow*=1-k4;
      d.puffT-=dt;if(d.puffT<=0){d.puffT=.07;G.puff(d.x,d.y,d.z,DUST1,2);}
      const gy=floorY(d.x,d.z);
      if(d.y<=gy+.8){d.y=gy+.8;d.mode='dust';d.t=0;d.puffT=0;
        const v=vol(d.x,d.z);G.noise(.6,.45*v,200);G.beep(52,.5,'sine',.2*v,-18);
        G.puff(d.x,gy+.5,d.z,DUST1,34);G.puff(d.x,gy+.9,d.z,DUST2,18);}
      return;
    }else if(d.mode==='dust'){
      /* am Boden zerfällt er zu Staub */
      d.t+=dt;d.scale=Math.max(.03,1-d.t/FALL.dust);d.y-=dt*.7;d.roll*=1-k4;d.pitch*=1-k4;d.vyaw=0;
      d.puffT-=dt;if(d.puffT<=0){d.puffT=.09;const a=Math.random()*6.283,r=Math.random()*3.2*d.scale;G.puff(d.x+Math.cos(a)*r,d.y+.3,d.z+Math.sin(a)*r,Math.random()<.5?DUST1:DUST2,5);}
      if(d.t>=FALL.dust){G.puff(d.x,d.y+.4,d.z,DUST1,22);dr=null;}
      return;
    }
    /* Haltung nachführen */
    d.roll+=(G.clamp(roll,-.7,.7)-d.roll)*k4;d.pitch+=(G.clamp(pitch,-.5,.7)-d.pitch)*k4;
    d.wAmp+=(amp-d.wAmp)*k4;d.wBase+=(wb-d.wBase)*k4;d.rate+=(rate-d.rate)*k4;
    d.jaw+=(jaw-d.jaw)*Math.min(1,dt*9);d.glow+=(glow-d.glow)*Math.min(1,dt*9);d.tuck+=(tuck-d.tuck)*k4;
    d.flap+=dt*d.rate;
    /* Flügelschlag hört man leise */
    const fs=Math.sin(d.flap);if(d.flapS>.9&&fs<=.9&&d.wAmp>.3){const v=vol(d.x,d.z);if(v>.3)G.noise(.2,.05*v,260);}d.flapS=fs;
    /* Der Kopf schaut zum Spieler (beim Feuerspucken ganz, sonst nur ein wenig) */
    if(live){
      const hx=d.x+Math.sin(d.yaw)*2.6,hz=d.z+Math.cos(d.yaw)*2.6,dx=P.x-hx,dz=P.z-hz;
      const lx=dx*Math.cos(d.yaw)-dz*Math.sin(d.yaw),lz=dx*Math.sin(d.yaw)+dz*Math.cos(d.yaw);
      const wy=G.clamp(Math.atan2(lx,lz),-1.5,1.5)*look,wp=G.clamp(Math.atan2(d.y+.8-P.y-1.2,Math.hypot(lx,lz))-.15,-.3,.9)*look;
      const k=Math.min(1,dt*5);d.lookY+=(wy-d.lookY)*k;d.lookP+=(wp-d.lookP)*k;
    }
  }

  /* ================= Feuerball und Brandstellen ================= */
  function burnDps(){return Math.max(FIRE.dps,FIRE.pct*G.maxHp());}
  function ballDmg(){return Math.max(BALL.dmg,BALL.pct*G.maxHp());}
  function addFire(x,z,r,life,n){
    if(nearLager(x,z,r))return null;                   // Feuer bleibt nie im Lager liegen
    while(fires.length>=FIRE.max)fires.shift();
    const fl=[];
    for(let i=0;i<n;i++){const a=i/n*6.283+G.rnd(-.4,.4),q=i===0&&n>3?0:G.rnd(.3,.72)*r;fl.push([Math.cos(a)*q,Math.sin(a)*q,G.rnd(.2,.33),G.rnd(1,1.7),G.rnd(0,6.283)]);}
    const f={x,z,r,life,max:life,gy:floorY(x,z),fl};fires.push(f);return f;
  }
  function launch(tx,tz){
    if(!alive()||G.inLager(tx,tz)||balls.length>=BALL.max)return null;
    tx=G.clamp(tx,1,G.WX-1);tz=G.clamp(tz,1,G.WZ-1);
    const m=PS.mouth,dist=Math.hypot(tx-m[0],tz-m[2],m[1]);
    const f={x0:m[0],y0:m[1],z0:m[2],x:tx,z:tz,gy:floorY(tx,tz),t:0,T:G.clamp(dist/BALL.speed,BALL.fly[0],BALL.fly[1]),pT:0};
    balls.push(f);
    if(!dr.net&&mpLead())dsend({a:'bl',x:+tx.toFixed(2),z:+tz.toFixed(2)});
    const v=vol(m[0],m[2]);G.beep(430,.4,'sawtooth',.07*v,-310);G.noise(.35,.2*v,1000);
    G.beep(900,f.T,'sine',.03,-640);                    // Pfeifen, das tiefer wird, bis der Feuerball einschlägt
    return f;
  }
  function impact(f){
    const v=vol(f.x,f.z),y=f.gy;
    G.puff(f.x,y+.4,f.z,L.fl1,16);G.puff(f.x,y+.7,f.z,L.fl3,9);G.puff(f.x,y+1,f.z,L.smoke,8);     // Feuer-Wolke
    G.beep(70,.45,'sine',.26*v,-30);G.noise(.45,.45*v,320);                                         // Knall
    addFire(f.x,f.z,FIRE.r,FIRE.life,6);
    if(G.state==='play'&&P.inv<=0&&P.protect<=0&&!G.inLager(P.x,P.z)&&Math.hypot(P.x-f.x,P.z-f.z)<BALL.r&&P.y<y+3)G.damagePlayer(ballDmg(),false);
  }

  /* ================= Tiefflug ================= */
  const walk=(x,z)=>x>1&&z>1&&x<G.WX-1&&z<G.WZ-1&&G.tileAt(x,z)==='G';
  function startSwoop(force){
    const d=dr;if(!alive()||d.mode!=='circle'||d.hold||d.net)return false;
    const cx=TX(),cz=TZ();let dx=cx-d.x,dz=cz-d.z;const l=Math.hypot(dx,dz);
    if(l<.5){dx=Math.sin(d.yaw);dz=Math.cos(d.yaw);}else{dx/=l;dz/=l;}
    /* fair bleiben: Neben der Linie muss Platz zum Weglaufen sein. Sonst wartet er, bis er besser steht. */
    if(!force&&d.tries<SWOOP.tries&&!walk(cx-dz*SWOOP.side,cz+dx*SWOOP.side)&&!walk(cx+dz*SWOOP.side,cz-dx*SWOOP.side)){d.tries++;return false;}
    d.tries=0;
    /* Anlauf und Ende bleiben über der Karte */
    const hd=FLY.hard,over=(x,z)=>x>=hd&&z>=hd&&x<=G.WX-hd&&z<=G.WZ-hd;
    let D0=Math.max(SWOOP.flat+3,l);while(D0>SWOOP.flat+1&&!over(cx-dx*D0,cz-dz*D0))D0-=.5;
    let past=SWOOP.past;while(past>1&&!over(cx+dx*past,cz+dz*past))past-=1;
    const spots=[];
    for(let s=-SWOOP.half;s<=SWOOP.half+.01&&s<=past;s+=SWOOP.gap){const x=cx+dx*s,z=cz+dz*s;spots.push({s,x,z,gy:floorY(x,z),ok:walk(x,z)&&!nearLager(x,z,SWOOP.r)});}
    d.sw={cx,cz,dx,dz,yaw:Math.atan2(dx,dz),D0,past,s:-D0,v:0,ax:cx-dx*D0,az:cz-dz*D0,ox:0,oz:0,y0:d.y,next:0,spots,
      low:Math.max(0,G.groundAt(cx,cz))+G.rnd(SWOOP.h[0],SWOOP.h[1])};
    d.mode='warn';d.t=SWOOP.warn;d.charge=0;d.dvx=Math.sin(d.yaw)*d.v;d.dvz=Math.cos(d.yaw)*d.v;
    if(mpLead()){const r=v=>Math.round(v*100)/100;dsend({a:'sw',yw:r(d.sw.yaw),dx:r(dx),dz:r(dz),sp:spots.map(q=>[r(q.s),r(q.x),r(q.z),r(q.gy),q.ok?1:0])});}
    const v=vol(d.x,d.z);G.beep(74,.45,'sawtooth',.1*v,60);setTimeout(()=>G.beep(96,.8,'sawtooth',.1*v,-40),300);
    for(let i=0;i<3;i++)setTimeout(()=>G.beep(620,.11,'square',.045),i*230);
    return true;
  }

  /* ================= Angriffe ================= */
  function attack(d,dt){
    if(d.hold)return;
    if(phase===2&&swoopT>0)swoopT-=dt;                 // läuft auch im Tiefflug weiter: alle 12 bis 16 s von Beginn zu Beginn
    if(d.mode!=='circle')return;
    const can=focus?!calm&&focus.alive&&!G.inLager(focus.x,focus.z):!calm&&G.state==='play'&&!G.inLager(P.x,P.z)&&P.protect<=0&&P.invis<=0;
    /* nach Lager oder Schutz bekommt der Spieler einen Moment Zeit */
    if(!can)d.off=true;
    else if(d.off){d.off=false;fireT=Math.max(fireT,GRACE.ball);if(phase===2)swoopT=Math.max(swoopT,GRACE.swoop);}
    if(d.charge>0){
      d.charge-=dt;
      if(d.charge<=0){d.charge=0;if(can)launch(TX(),TZ());fireT=G.rnd(BALL.every[0],BALL.every[1])-BALL.charge;}
      return;
    }
    if(phase===2&&swoopT<=0&&can){
      if(startSwoop(false)){swoopT=G.rnd(SWOOP.every[0],SWOOP.every[1]);return;}
      swoopT=.5;
    }
    fireT-=dt;
    if(fireT<=0){
      if(can&&Math.hypot(TX()-d.x,TZ()-d.z)<=BALL.range&&balls.length<BALL.max){d.charge=BALL.charge;const v=vol(d.x,d.z);G.beep(130,BALL.charge,'sawtooth',.06*v,260);}
      else fireT=.5;
    }
  }

  /* ================= Treffer: nur Pfeile ================= */
  function hurt(dmg,kind,x,y,z){
    if(!alive())return 0;
    const d=dr,n=Math.max(1,Math.round(dmg*(kind===1?HIT.headMul:kind===2?HIT.wingMul:1)));
    if(d.net){d.flash=.16;dsend({a:'hit',d:Math.round(dmg),k:kind});   // Gast: der Gastgeber zieht das Leben ab
      G.floatText(x,y+.6,z,(kind===1?'Kopftreffer! ':kind===2?'Flügel: ':'')+'−'+G.fmt(n)+' ♥',kind===1?'hs':'dmg');G.puff(x,y,z,DUST2,4);return n;}
    d.hp-=n;d.flash=.16;
    G.floatText(x,y+.6,z,(kind===1?'Kopftreffer! ':kind===2?'Flügel: ':'')+'−'+G.fmt(n)+' ♥',kind===1?'hs':'dmg');
    G.puff(x,y,z,DUST2,4);
    if(d.hp<=0){d.hp=0;win();}
    else{if(phase===1&&d.hp<d.max*PHASE2)phase2();bar();}
    return n;
  }
  /* Strecke a → a+s gegen eine Kugel */
  function segHit(ax,ay,az,sx,sy,sz,l2,c,r){
    const t=l2>1e-9?G.clamp(((c[0]-ax)*sx+(c[1]-ay)*sy+(c[2]-az)*sz)/l2,0,1):0,x=ax+sx*t-c[0],y=ay+sy*t-c[1],z=az+sz*t-c[2];
    return x*x+y*y+z*z<=r*r;
  }
  const BODY=[0,0,0];
  function arrows(dt,pd){
    const sh=window.MVZ&&window.MVZ.shots;if(!sh||!sh.length)return;
    /* Aus dem sicheren Lager heraus zählen Pfeile nicht, sonst wäre er ohne Gefahr besiegbar */
    if(G.inLager(P.x,P.z)){if(G.time-(arrows.tip||-99)>20&&sh.some(q=>q.life>0)){arrows.tip=G.time;G.toast('Vom Lager aus prallen deine Pfeile am Drachen ab. Komm heraus!');}return;}
    const d=dr;BODY[0]=d.x;BODY[1]=d.y;BODY[2]=d.z;
    for(const a of sh){
      if(!(a.life>0))continue;
      /* Weg des Pfeils in diesem Schritt, so wie der Kern ihn gleich bewegt. Ein neuer Pfeil ist im Schritt davor schon ein Stück geflogen. */
      let ax=a.x,ay=a.y,az=a.z,sx=a.vx*dt,sy=(a.vy-9*dt)*dt,sz=a.vz*dt;
      if(!seen.has(a)){seen.add(a);const bx=a.vx*pd,by=a.vy*pd,bz=a.vz*pd;ax-=bx;ay-=by;az-=bz;sx+=bx;sy+=by;sz+=bz;}
      const l2=sx*sx+sy*sy+sz*sz;
      if(Math.hypot(ax-d.x,az-d.z)>12+Math.sqrt(l2))continue;
      let kind=-1,c=null;
      if(segHit(ax,ay,az,sx,sy,sz,l2,PS.head,HIT.head)){kind=1;c=PS.head;}
      else if(segHit(ax,ay,az,sx,sy,sz,l2,BODY,HIT.body)){kind=0;c=BODY;}
      else{
        for(const q of PS.neck)if(segHit(ax,ay,az,sx,sy,sz,l2,q,HIT.neck)){kind=0;c=q;break;}
        if(kind<0)for(const q of PS.tail)if(segHit(ax,ay,az,sx,sy,sz,l2,q,HIT.tail)){kind=0;c=q;break;}
        if(kind<0)for(let i=0;i<4;i++)if(segHit(ax,ay,az,sx,sy,sz,l2,PS.wing[i],HIT.wing[i&1])){kind=2;c=PS.wing[i];break;}
      }
      if(kind<0)continue;
      a.life=0;G.SND.hit();hurt(a.dmg,kind,c[0],c[1],c[2]);
      if(!alive())return;
    }
  }

  /* ================= Phase 2, Sieg, Belohnung ================= */
  function phase2(){
    phase=2;swoopT=G.rnd(SWOOP.first[0],SWOOP.first[1]);
    G.banner(TXT.p2);G.toast(TXT.p2b);
    G.beep(70,1.1,'sawtooth',.09,70);G.noise(.8,.22,1500);
    if(dr)G.puff(dr.x,dr.y,dr.z,L.fl2,22);
    bar();
  }
  const probe={x:0,y:0,z:0};
  let grid=null;
  function lootGrid(){
    if(grid)return grid;grid=[];
    const n=Math.ceil(LOOT.far/LOOT.step);
    for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++){const x=i*LOOT.step,z=j*LOOT.step,q=Math.hypot(x,z);if(q>=LOOT.near&&q<=LOOT.far)grid.push([q,x,z]);}
    grid.sort((a,b)=>a[0]-b[0]);return grid;
  }
  function dropLoot(){
    const inL=G.inLager(P.x,P.z);
    /* Mitte der Suche: der Spieler, in der Luft über Lava sein letzter fester Platz */
    let cx=P.x,cz=P.z;if(G.tileAt(cx,cz)==='W'&&P.sx!==undefined){cx=P.sx;cz=P.sz;}
    /* begehbar: Boden (keine Lava), nicht in einem Hindernis, mit Abstand zum Rand. Ins Lager nur, wenn der Spieler selbst dort steht. */
    const fits=(x,z)=>{
      if(x<2||z<2||x>G.WX-2||z>G.WZ-2)return false;
      const t=G.tileAt(x,z);
      if(inL?!(G.inLager(x,z)&&t!=='W'):!(t==='G'&&!G.inLager(x,z)))return false;
      probe.x=x;probe.z=z;probe.y=0;G.collide(probe,LOOT.edge,true);
      return Math.hypot(probe.x-x,probe.z-z)<.02;};
    /* Plätze rund um den Spieler, die nächsten zuerst, mit etwas Abstand zueinander. Hinter einem Haus nur, wenn es sonst nicht reicht. */
    const free=[],hid=[],apart=(l,x,z)=>{for(const q of l)if(Math.hypot(q[0]-x,q[1]-z)<LOOT.apart)return false;return true;};
    for(const c of lootGrid()){
      if(free.length>=LOOT.spots)break;
      const x=cx+c[1],z=cz+c[2];
      if(!apart(free,x,z)||!fits(x,z))continue;
      if(G.losBlocked(cx,cz,x,z))hid.push([x,z]);else free.push([x,z]);}
    for(const h of hid){if(free.length>=LOOT.spots-5)break;if(apart(free,h[0],h[1]))free.push(h);}
    if(!free.length)free.push([cx,cz]);
    const items=[],refs=[];
    if(G.shared.forge){for(let i=0;i<LOOT.stones;i++)items.push({k:'stone',w:'w'});for(let i=0;i<LOOT.stones;i++)items.push({k:'stone',w:'a'});}
    if(G.shared.scrolls)for(const kind of['xp','loot','gold'])items.push({k:'scroll',kind});
    items.push({k:'armor',t:LOOT.armor,s:Math.floor(Math.random()*4)});
    if(Math.random()<LOOT.book){const miss=[];G.S.books.forEach((b,i)=>{if(!b)miss.push(i);});if(miss.length)items.push({k:'book',n:miss[Math.floor(Math.random()*miss.length)]});}
    /* Münzen in fünf Haufen, weit genug auseinander, damit sie nicht zusammenfallen */
    const heaps=[free.shift()],each=LOOT.coins/LOOT.heaps;
    while(heaps.length<LOOT.heaps){let best=-1,bd=1.5;
      for(let i=0;i<free.length;i++){let q=1e9;for(const h of heaps)q=Math.min(q,Math.hypot(h[0]-free[i][0],h[1]-free[i][1]));if(q>bd){bd=q;best=i;}}
      if(best<0)break;heaps.push(free[best]);free.splice(best,1);}
    for(let i=0;i<LOOT.heaps;i++){const p=heaps[i]||heaps[0];G.dropCoins(p[0],p[1],each);
      let best=null,bd=1.21;for(const q of G.drops){if(q.it)continue;const e=Math.hypot(q.x-p[0],q.z-p[1]);if(e<bd){bd=e;best=q;}}
      if(best&&refs.indexOf(best)<0)refs.push(best);}
    const spots=free.length?free:heaps;
    items.forEach((it,i)=>{const p=spots[i%spots.length];G.dropItem(p[0],p[1],it);
      const q=G.drops[G.drops.length-1];
      /* der Kern verschiebt Gegenstände um bis zu einen halben Block: nie in die Lava */
      if(!inL&&G.tileAt(q.x,q.z)!=='G'){q.x=p[0];q.z=p[1];q.gy=Math.max(0,G.groundAt(q.x,q.z));}
      refs.push(q);});
    loot=refs;
    return refs.length;
  }
  /* Gast: eigene Belohnung, wenn der Gastgeber den Sieg meldet (einmal je Drache) */
  let wonId=-1;
  function guestWin(id){
    if(id===wonId)return;wonId=id;
    if(dr&&dr.net&&alive()){const d=dr;d.mode='fall';d.hp=0;d.t=0;d.sw=null;d.breath=0;d.vy=Math.min(d.vy||0,1.5);d.dvx=Math.sin(d.yaw)*4;d.dvz=Math.cos(d.yaw)*4;d.spin=(Math.random()<.5?-1:1)*5;d.puffT=0;}
    clearFight();armed=false;
    const dd=data();dd.kills=(dd.kills||0)+1;
    try{const c=G.shared.companions;if(c&&c.giveEgg){c.giveEgg(1,true);G.toast('Der Drache hinterlässt ein Goldenes Ei! Du findest es im Inventar unter Tiere.');}}catch(e){console.error('Mod-Fehler',e);}
    try{dropLoot();}catch(e){console.error('Mod-Fehler',e);}
    const lv=G.S.level,xp=Math.round(LOOT.xp*G.xpNeed());
    G.floatText(P.x,P.y+2.3,P.z,'+'+G.fmt(xp)+' XP','xp');G.gainXp(xp);
    G.banner('Besiegt!');G.toast(TXT.win);
    later.push([0,()=>{G.banner('Besiegt!');if(G.S.level>lv)later.push([1.9,()=>G.banner('Level '+G.S.level+'!')]);}],[3.1,()=>G.toast(TXT.win2)]);
    for(let i=0;i<4;i++)setTimeout(()=>G.beep([392,523,659,784][i],i===3?.5:.14,'square',.06),500+i*130);
    bar();G.save();
  }
  function win(){
    const d=dr;if(!alive())return;
    if(d.net)return;
    if(mpLead())dsend({a:'win',id:d.id||0});
    d.mode='fall';d.hp=0;d.t=0;d.sw=null;d.charge=0;d.breath=0;d.hold=false;
    d.dvx=Math.sin(d.yaw)*d.v*.6;d.dvz=Math.cos(d.yaw)*d.v*.6;d.vy=Math.min(d.vy,1.5);d.spin=(Math.random()<.5?-1:1)*G.rnd(4.5,6);d.puffT=0;
    clearFight();armed=false;
    const dd=data();dd.kills=(dd.kills||0)+1;
    try{const c=G.shared.companions;if(c&&c.giveEgg){c.giveEgg(1,true);G.toast('Der Drache hinterlässt ein Goldenes Ei! Du findest es im Inventar unter Tiere.');}}catch(e){console.error('Mod-Fehler',e);}
    dropLoot();
    const lv=G.S.level,xp=Math.round(LOOT.xp*G.xpNeed());
    G.floatText(P.x,P.y+2.3,P.z,'+'+G.fmt(xp)+' XP','xp');
    G.gainXp(xp);
    /* Der Kern zeigt gleich danach „Level …!“ und den Erfolg. Deshalb kommen die eigenen Meldungen der Reihe nach. */
    G.banner('Besiegt!');G.toast(TXT.win);
    later.push([0,()=>{G.banner('Besiegt!');if(G.S.level>lv)later.push([1.9,()=>G.banner('Level '+G.S.level+'!')]);}],[3.1,()=>G.toast(TXT.win2)]);
    G.beep(120,1.4,'sawtooth',.09,-70);
    for(let i=0;i<4;i++)setTimeout(()=>G.beep([392,523,659,784][i],i===3?.5:.14,'square',.06),500+i*130);
    bar();G.save();
  }

  /* ================= Mehrspieler (Kanal 'drg') ================= */
  let netGot=false,netAge=0,helloT=0,syncT=0,syncAge=9,netT=null;
  const r2=v=>Math.round(v*100)/100;
  function snap(){
    if(!dr||dr.net)return{a:'st',n:0,zb};
    const d=dr;
    return{a:'st',n:1,id:d.id||0,m:d.mode,x:r2(d.x),y:r2(d.y),z:r2(d.z),yw:r2(d.yaw),p:r2(d.pitch),rl:r2(d.roll),hp:Math.round(d.hp),mx:Math.round(d.max),ph:phase,
      wb:r2(d.wBase),wa:r2(d.wAmp),rt:r2(d.rate),j:r2(d.jaw),gl:r2(d.glow),tk:r2(d.tuck),ly:r2(d.lookY),lp:r2(d.lookP),sc:r2(d.scale),br:d.breath?1:0,ss:d.sw?r2(d.sw.s):null,zb};
  }
  function pushState(force){const st=snap();if(!force&&!st.n&&syncAge<1.5)return;syncAge=0;dsend(st,true);}
  function leadTick(dt){if(G.S.world!==WORLD||!mpLead())return;syncT+=dt;syncAge+=dt;if(syncT>=(dr&&!dr.net?.1:1.5)){syncT=0;pushState(true);}}
  (G.mpIdle=G.mpIdle||[]).push(dt=>{try{leadTick(dt);}catch(e){console.error('Mod-Fehler',e);}});
  function mkPuppet(m){return{net:true,id:m.id,x:m.x,y:m.y,z:m.z,yaw:m.yw,pitch:m.p,roll:m.rl,vyaw:0,v:FLY.speed,vy:0,hp:m.hp,max:m.mx,mode:m.m,age:0,t:0,
    flap:0,rate:m.rt,wAmp:m.wa,wBase:m.wb,jaw:m.j,glow:m.gl,tuck:m.tk,charge:0,lookY:m.ly,lookP:m.lp,flash:0,scale:m.sc,cx:m.x,cz:m.z,orb:0,seed:0,dir:1,
    th:null,sw:null,tries:0,hold:false,off:false,dvx:0,dvz:0,spin:0,breath:m.br,brT:0,flapS:0,puffT:0};}
  /* Gast: Puppe weich zum Stand des Gastgebers führen */
  function puppet(d,dt){
    const m=netT;if(d.flash>0)d.flash-=dt;
    if(d.mode==='fall'||d.mode==='dust'){move(d,dt);return;}   // Absturz rechnet der Gast selbst (sieht gleich aus)
    if(!m)return;
    const k=Math.min(1,dt*10),ka=a=>wrap(a);
    d.x+=(m.x-d.x)*k;d.y+=(m.y-d.y)*k;d.z+=(m.z-d.z)*k;
    d.vyaw=ka(m.yw-d.yaw)/Math.max(dt,.001)*.1;d.yaw=wrap(d.yaw+ka(m.yw-d.yaw)*k);d.pitch+=(m.p-d.pitch)*k;d.roll+=(m.rl-d.roll)*k;
    d.wBase+=(m.wb-d.wBase)*k;d.wAmp+=(m.wa-d.wAmp)*k;d.rate+=(m.rt-d.rate)*k;d.jaw+=(m.j-d.jaw)*k;d.glow+=(m.gl-d.glow)*k;d.tuck+=(m.tk-d.tuck)*k;
    d.lookY+=(m.ly-d.lookY)*k;d.lookP+=(m.lp-d.lookP)*k;d.scale+=(m.sc-d.scale)*k;d.flap+=dt*d.rate;
    d.breath=m.br;if(d.sw&&m.ss!=null)d.sw.s=m.ss;
    if(d.breath>0&&d.sw){const q=PS.mouth,s=d.sw;d.brT+=dt*SWOOP.sparks*.6;
      while(d.brT>=1){d.brT-=1;const u=Math.random();G.parts.push({x:q[0],y:q[1],z:q[2],vx:s.dx*14+G.rnd(-1.3,1.3),vy:-G.rnd(6.5,10.5),vz:s.dz*14+G.rnd(-1.3,1.3),life:G.rnd(.28,.42),c:u<.3?L.fl3:u<.7?L.fl2:L.fl1,s:G.rnd(.1,.2)});}}
  }
  G.mpChans=G.mpChans||{};
  G.mpChans[CH]=(d,from)=>{try{netGot2(d,from|0);}catch(e){console.error('Mod-Fehler',e);}};
  function netGot2(d,from){
    if(!d||G.S.world!==WORLD)return;
    const m=mpo();if(!m)return;
    if(m.role==='host'){
      if(d.a==='hello')pushState(true);
      else if(d.a==='hit'&&dr&&!dr.net&&alive()){const k=d.k===1||d.k===2?d.k:0;hurt(Math.max(0,Math.min(+d.d||0,1e12)),k,dr.x,dr.y,dr.z);}
      return;}
    if(!mpGuest())return;
    if(d.a==='st'){netGot=true;netAge=0;
      if(!d.n){if(dr&&dr.net&&dr.mode!=='fall'&&dr.mode!=='dust')gone();netT=null;return;}
      netT=d;
      if(!dr||!dr.net||dr.id!==d.id){if(d.m==='fall'||d.m==='dust'){return;}
        clearFight();dr=mkPuppet(d);phase=d.ph>=2?2:1;armed=false;pose(dr);
        if(d.hp>=d.mx*.95){G.banner('Mini-Boss!');G.toast(TXT.come);}bar();return;}
      if(dr.mode!=='fall'&&dr.mode!=='dust'){dr.hp=d.hp;dr.max=d.mx;
        if(d.m!==dr.mode){if(d.m==='circle'||d.m==='enter')dr.sw=null;dr.mode=d.m==='fall'||d.m==='dust'?dr.mode:d.m;}
        if(phase===1&&d.ph>=2)phase2();bar();}
    }
    else if(d.a==='bl'){if(dr&&dr.net&&alive()){pose(dr);launch(+d.x,+d.z);}}
    else if(d.a==='fi'){addFire(+d.x,+d.z,SWOOP.r,SWOOP.life,3);}
    else if(d.a==='sw'){if(dr&&dr.net&&Array.isArray(d.sp)){dr.sw={yaw:+d.yw,dx:+d.dx,dz:+d.dz,s:-99,spots:d.sp.map(q=>({s:q[0],x:q[1],z:q[2],gy:q[3],ok:!!q[4]}))};
      const v=vol(dr.x,dr.z);G.beep(74,.45,'sawtooth',.1*v,60);for(let i=0;i<3;i++)setTimeout(()=>G.beep(620,.11,'square',.045),i*230);}}
    else if(d.a==='win'){guestWin(d.id|0);}
  }

  /* ================= Ablauf ================= */
  HOOK.update.push(dt=>{
    leadTick(dt);
    const pd=prevDt;prevDt=dt;
    for(let i=0;i<later.length;i++){const l=later[i];l[0]-=dt;if(l[0]<=0){later.splice(i--,1);l[1]();}}
    /* Auftritt: Welt 6, alle drei Zombiebosse in diesem Map-Durchgang besiegt */
    const guest=mpGuest();
    if(dr&&dr.net&&!guest)gone();                      // Gastgeber weg: die Puppe verschwindet
    if(!dr&&!guest){
      if(appearT>=0){appearT-=dt;if(appearT<=0){appearT=-1;if(ready())appear();}}
      else if(ready())appearT=APPEAR;
    }
    if(guest){appearT=-1;helloT-=dt;netAge+=dt;if((!netGot||netAge>4)&&helloT<=0){helloT=2;dsend({a:'hello'});}}
    let wk=0;
    if(dr&&dr.net){puppet(dr,dt);if(dr)pose(dr);if(alive()){arrows(dt,pd);if(dr.mode==='warn'||(dr.mode==='swoop'&&dr.sw&&dr.sw.s<2))wk=3;}}
    else if(dr){
      if(alive()&&mpLead())pickFocus(dt);else focus=null;
      move(dr,dt);
      if(dr){
        pose(dr);
        if(alive()){
          if(dr.hp<=0)win();
          else{
            if(phase===1&&dr.hp<dr.max*PHASE2)phase2();
            arrows(dt,pd);
            if(alive()){
              attack(dr,dt);
              /* Hinweis, wenn Bogen oder Pfeile fehlen */
              toolT-=dt;if(toolT<=0){toolT=1;if(G.state==='play'&&(G.S.bow<0||arrowN()<=0))hint();}
              if(dr.mode==='warn'||(dr.mode==='swoop'&&dr.sw&&dr.sw.s<2))wk=3;
            }
          }
        }
      }
    }
    /* Feuerbälle */
    for(let i=balls.length-1;i>=0;i--){const f=balls[i];f.t+=dt;
      if(f.t>=f.T){balls.splice(i,1);impact(f);if(G.state!=='play')return;continue;}
      f.pT-=dt;if(f.pT<=0){f.pT=.05;const u=f.t/f.T;G.parts.push({x:lerp(f.x0,f.x,u),y:lerp(f.y0,f.gy+.3,u),z:lerp(f.z0,f.z,u),vx:G.rnd(-.6,.6),vy:G.rnd(.8,2),vz:G.rnd(-.6,.6),life:.4,c:Math.random()<.5?L.fl1:L.fl2,s:G.rnd(.09,.16)});}
      if(!wk&&Math.hypot(P.x-f.x,P.z-f.z)<BALL.r+.3)wk=1;}
    /* Brandstellen */
    let ins=false;
    for(let i=fires.length-1;i>=0;i--){const f=fires[i];f.life-=dt;if(f.life<=0){fires.splice(i,1);continue;}
      if(f.life>.3&&Math.hypot(P.x-f.x,P.z-f.z)<f.r&&P.y<f.gy+FIRE.high)ins=true;
      if(Math.random()<dt*2.2){const q=f.fl[Math.floor(Math.random()*f.fl.length)];G.parts.push({x:f.x+q[0],y:f.gy+q[3]*.7,z:f.z+q[1],vx:G.rnd(-.4,.4),vy:G.rnd(2,3.6),vz:G.rnd(-.4,.4),life:.5,c:L.fl2,s:.06});}}
    inFire=ins&&G.state==='play'&&!G.inLager(P.x,P.z);
    if(inFire){burnT+=dt;
      if(burnT>=FIRE.step){burnT-=FIRE.step;
        if(P.protect<=0){G.damagePlayer(burnDps()*FIRE.step,true);if(G.state!=='play')return;}}}
    else burnT=0;
    warn(wk||(inFire?2:0));
    /* Belohnung merken, solange sie am Boden liegt (siehe reset) */
    if(loot.length){let n=0;for(let i=0;i<loot.length;i++)if(G.drops.indexOf(loot[i])>=0)loot[n++]=loot[i];loot.length=n;}
  });

  /* Gastgeber zählt jeden Zombieboss der Gruppe (auch vom Gast besiegt oder weit weg) */
  HOOK.kill.push((z,reward)=>{if(z&&z.t&&z.t.k==='Z'&&G.S.world===WORLD&&!z.net&&(reward||mpLead()))zb++;});

  /* Schwert in seine Richtung, während er tief fliegt: Hinweis */
  HOOK.attack.push(()=>{
    if(!alive())return;
    const d=dr,dx=d.x-P.x,dz=d.z-P.z,l=Math.hypot(dx,dz);
    if(d.y-P.y>HINT.low||l>HINT.near)return;
    if(l>2.5&&(dx*Math.sin(P.yaw)-dz*Math.cos(P.yaw))/l<.3)return;
    hint();
  });

  HOOK.death.push(()=>{
    clearFight();
    if(!alive())return;
    if(dr.net||mpOthers())return;                    // Mehrspieler: die anderen kämpfen weiter
    const d=dr;d.hp=d.max;phase=1;d.charge=0;d.breath=0;
    if(d.mode==='warn'||d.mode==='swoop'){d.mode='circle';d.th=null;d.sw=null;}
    fireT=G.rnd(BALL.every[0],BALL.every[1]);swoopT=G.rnd(SWOOP.first[0],SWOOP.first[1]);
    G.toast(TXT.heal);
    bar();
  });
  const fresh=()=>{armed=true;zb=0;appearT=-1;loot=[];later.length=0;gone();netGot=false;netAge=0;helloT=0;focus=null;};
  HOOK.world.push(fresh);
  HOOK.start.push(fresh);
  HOOK.reset.push(()=>{
    armed=true;zb=0;appearT=-1;                                       // der Drache selbst fliegt weiter
    for(const d of loot)if(G.drops.indexOf(d)<0)G.drops.push(d);      // seine Belohnung bleibt liegen
  });

  HOOK.hud.push(st=>{
    bar();
    if(alive()&&G.inLager(P.x,P.z))st.push(TXT.camp);
  });
  if(HOOK.mini)HOOK.mini.push((c,w)=>{
    c.fillStyle='#ffd23a';for(const f of fires)c.fillRect(w(f.x)-1,w(f.z)-1,3,3);
    if(!alive())return;
    const x=w(dr.x),z=w(dr.z);c.fillStyle='#10240a';c.fillRect(x-4,z-4,9,9);c.fillStyle='#7be05a';c.fillRect(x-3,z-3,7,7);c.fillStyle='#e0251c';c.fillRect(x-1,z-1,3,3);
  });

  /* ================= Zeichnen ================= */
  /* Kreis am Boden aus Streifen */
  function disc(mesh,x,y,z,r,h,c,al,n){
    const w=2*r/n;
    for(let i=0;i<n;i++){const dz=-r+w*(i+.5),hw=Math.sqrt(Math.max(0,r*r-dz*dz));mesh.box(null,x-hw,y,z+dz-w/2,x+hw,y+h,z+dz+w/2,c,al);}
  }
  const RIM=16,RC=[],RS=[];for(let i=0;i<RIM;i++){RC.push(Math.cos(i/RIM*6.2832));RS.push(Math.sin(i/RIM*6.2832));}
  function rim(mesh,x,y,z,r,q,h,c1,c2){for(let i=0;i<RIM;i++){const px=x+RC[i]*r,pz=z+RS[i]*r;mesh.box(null,px-q,y,pz-q,px+q,y+h,pz+q,i%2?c1:c2);}}

  /* Flügel in seinem eigenen Raum: x nach außen, die Haut hängt nach hinten (−z). Zerfleddert, mit Löchern. */
  function wing(mesh,m0,m1){
    const y0=-.035,y1=.035,a=C.memA,b=C.memB,f=C.finger;
    /* innen */
    mesh.box(m0,-.1,-.14,.02,2,.16,.42,C.dark);mesh.box(m0,-.25,-.2,-.1,.3,.24,.5,C.skin);
    mesh.box(m0,0,y0,-2.15,.7,y1,.1,a);
    mesh.box(m0,.7,y0,-1.75,1.35,y1,-1.1,b);mesh.box(m0,.7,y0,-.55,1.35,y1,.1,b);            // dazwischen ein Loch
    mesh.box(m0,1.35,y0,-1.35,1.95,y1,.1,a);mesh.box(m0,1.35,y0,-2.4,1.67,y1,-1.35,a);       // langer Fetzen
    mesh.box(m0,.65,-.06,-1.85,.75,.06,.1,f);mesh.box(m0,1.3,-.06,-2.45,1.4,.06,.1,f);
    /* außen */
    mesh.box(m1,-.05,-.11,.06,2.15,.12,.36,C.dark);
    mesh.box(m1,-.12,-.08,.36,.12,.1,.95,C.bone);mesh.box(m1,-.07,-.05,.95,.07,.07,1.2,C.bone2);   // Kralle am Flügelknick
    mesh.box(m1,0,y0,-2.25,.55,y1,.1,b);
    mesh.box(m1,.55,y0,-1.95,1.1,y1,-1.3,a);mesh.box(m1,.55,y0,-.7,1.1,y1,.1,a);              // Loch
    mesh.box(m1,1.1,y0,-1.5,1.6,y1,.1,b);
    mesh.box(m1,1.6,y0,-.95,2.1,y1,.1,a);mesh.box(m1,1.8,y0,-1.6,2.02,y1,-.95,a);             // Fetzen
    mesh.box(m1,2.1,y0,-.4,2.4,y1,.2,b);
    mesh.box(m1,-.05,-.06,-2.35,.05,.06,.1,f);mesh.box(m1,1.05,-.06,-1.65,1.15,.06,.1,f);mesh.box(m1,2.05,-.06,-1.05,2.15,.06,.1,f);
  }
  function drawDragon(mesh,d){
    const b=PS.b,c=C;
    const sym=(m,x0,y0,z0,x1,y1,z1,col)=>{mesh.box(m,x0,y0,z0,x1,y1,z1,col);mesh.box(m,-x1,y0,z0,-x0,y1,z1,col);};
    /* Rumpf */
    mesh.box(b,-.75,-.58,-1.5,.75,.55,1.25,c.skin);
    mesh.box(b,-.88,-.5,.3,.88,.72,1.4,c.skin);                      // Brust und Schultern
    mesh.box(b,-.5,.55,-1.45,.5,.7,.3,c.dark);                       // Rücken
    mesh.box(b,-.62,-.5,-1.75,.62,.45,-1.5,c.dark);                  // Becken
    mesh.box(b,-.52,-.7,.3,.52,-.5,1.3,c.belly);
    sym(b,.2,.72,.5,.6,.8,1.1,c.light);                              // helle Flecken
    /* offene Stellen mit Rippen: am Bauch und an beiden Seiten */
    mesh.box(b,-.6,-.66,-1.2,.6,-.58,.3,c.rot);
    sym(b,.75,-.5,-1.15,.79,.12,.25,c.rot);
    for(let i=0;i<4;i++){const z=-1.1+i*.36;mesh.box(b,-.72,-.78,z,.72,-.62,z+.17,c.bone);sym(b,.72,-.78,z,.87,.16,z+.17,c.bone);}
    /* Rückenstacheln */
    for(let i=0;i<4;i++){const z=-1.25+i*.62;mesh.box(b,-.09,.7,z,.09,1.05-(i%2)*.12,z+.3,c.bone2);}
    /* Beine mit Krallen, im Tiefflug angezogen */
    const u=d.tuck*.36;
    sym(b,.5,-1+u,-1.45,.96,-.3+u,-.8,c.dark);sym(b,.55,-1.2+u,-1.25,.92,-1+u,-.5,c.skin);
    sym(b,.57,-1.28+u,-.5,.67,-1.08+u,-.22,c.bone2);sym(b,.8,-1.28+u,-.5,.9,-1.08+u,-.22,c.bone2);
    sym(b,.55,-1+u,.55,.88,-.45+u,.98,c.dark);sym(b,.6,-1.13+u,.75,.84,-1+u,1.25,c.bone2);
    /* Hals */
    mesh.box(PS.n0,-.44,-.4,-.1,.44,.4,.95,c.skin);mesh.box(PS.n0,-.3,-.47,0,.3,-.4,.95,c.throat);mesh.box(PS.n0,-.08,.4,.25,.08,.68,.6,c.bone2);
    mesh.box(PS.n1,-.37,-.34,-.05,.37,.33,.95,c.dark);mesh.box(PS.n1,-.26,-.41,0,.26,-.34,.95,c.throat);mesh.box(PS.n1,-.07,.33,.3,.07,.58,.62,c.bone2);
    mesh.box(PS.n2,-.32,-.3,-.05,.32,.29,.92,c.skin);mesh.box(PS.n2,-.22,-.37,0,.22,-.3,.9,c.throat);mesh.box(PS.n2,-.06,.29,.3,.06,.5,.58,c.bone2);
    /* Kopf */
    const h=PS.h,j=PS.j;
    mesh.box(h,-.46,-.3,-.2,.46,.4,.72,c.skin);                      // Schädel
    mesh.box(h,-.28,-.12,.72,.28,.24,1.5,c.light);                   // Schnauze
    mesh.box(h,-.2,.24,.72,.2,.32,1.15,c.skin);
    sym(h,.1,.24,1.26,.24,.34,1.47,c.dark);                          // Nüstern
    mesh.box(h,-.2,.4,-.1,.16,.44,.45,c.bone);                       // blanker Schädel
    sym(h,.2,.27,.26,.52,.48,.78,c.dark);                            // Brauen
    sym(h,.4,.03,.28,.49,.27,.66,L.eye);sym(h,.28,.03,.66,.48,.27,.76,L.eye);                 // rote Augen, von der Seite und von vorn
    sym(h,.46,.09,.4,.51,.21,.54,L.pup);sym(h,.34,.09,.74,.42,.21,.78,L.pup);
    sym(h,.46,-.25,-.1,.74,-.08,.2,c.bone2);                         // Backenstacheln
    /* Hörner: nach hinten und oben */
    sym(h,.16,.3,-.6,.4,.54,0,c.bone);sym(h,.2,.46,-1.1,.38,.66,-.55,c.bone);sym(h,.24,.6,-1.5,.35,.76,-1.05,c.bone2);
    /* Zähne oben */
    for(let i=0;i<3;i++)sym(h,.2,-.28,.84+i*.22,.28,-.12,.95+i*.22,c.bone);
    sym(h,.08,-.32,1.4,.2,-.12,1.5,c.bone);
    mesh.box(h,-.26,-.14,.1,.26,-.12,1.45,c.maw);                      // Gaumen
    /* Unterkiefer, klappt auf */
    mesh.box(j,-.26,-.15,0,.26,0,1.38,c.dark);mesh.box(j,-.2,0,.1,.2,.03,1.25,c.maw);
    for(let i=0;i<3;i++)sym(j,.17,0,.72+i*.22,.25,.15,.82+i*.22,c.bone);
    if(d.glow>.05){const g=d.glow,q=.09+.13*g;mesh.box(j,-q*1.6,.03,.35,q*1.6,.03+q*1.5,1.2,L.hot);mesh.box(j,-q,.05,.6,q,.05+q*1.7,1.3,L.hot2);}
    /* Schwanz: ein Stück ist nur noch Knochen */
    const t=PS.t;
    mesh.box(t[0],-.52,-.42,-1,.52,.42,.1,c.skin);mesh.box(t[0],-.08,.42,-.7,.08,.72,-.4,c.bone2);
    mesh.box(t[1],-.41,-.33,-1,.41,.32,0,c.dark);mesh.box(t[1],-.07,.32,-.7,.07,.56,-.42,c.bone2);
    mesh.box(t[2],-.14,-.12,-1,.14,.12,0,c.bone);mesh.box(t[2],-.25,-.21,-.36,.25,.21,-.16,c.bone2);mesh.box(t[2],-.25,-.21,-.84,.25,.21,-.64,c.bone2);
    mesh.box(t[3],-.25,-.2,-1,.25,.2,0,c.skin);
    mesh.box(t[4],-.16,-.13,-.9,.16,.13,0,c.dark);mesh.box(t[4],-.42,-.05,-1.5,.42,.05,-.8,c.bone2);mesh.box(t[4],-.2,-.05,-1.85,.2,.05,-1.5,c.bone);
    /* Flügel */
    wing(mesh,PS.wl[0],PS.wl[1]);wing(mesh,PS.wr[0],PS.wr[1]);
  }
  const BRJ=[.13,-.21,.08,-.17,.19];
  HOOK.render.push((dyn,dynT)=>{
    if(!dr&&!balls.length&&!fires.length)return;
    const t=G.time;tune();
    if(dr){
      const d=dr;if(!PS.b)pose(d);
      drawDragon(dyn,d);
      /* Schatten am Boden: Rumpf und Flügel */
      const gy=floorY(d.x,d.z)+.05,al=G.clamp(.5-(d.y-gy)*.012,.26,.5)*d.scale,sp=4.3*Math.cos(d.wBase+d.wAmp*Math.sin(d.flap))*d.scale;
      const sm0=M.mul(M.tr(d.x,gy,d.z),M.ry(d.yaw));
      dynT.box(sm0,-.8*d.scale,0,-2.6*d.scale,.8*d.scale,.02,3.4*d.scale,SHADOW,al);
      dynT.box(sm0,-sp-.7,0,-1.3*d.scale,sp+.7,.02,.9*d.scale,SHADOW,al*.85);
      /* Feueratem im Tiefflug: Glut direkt am Maul (die Flammen selbst sind Teilchen) */
      if(d.breath>0&&d.sw){const m=PS.mouth,s=d.sw;
        for(let i=0;i<2;i++){const q=.15+.09*i,x=m[0]+s.dx*.45*i+BRJ[i]*Math.sin(t*23+i*2),y=m[1]-.3*i,z=m[2]+s.dz*.45*i+BRJ[i+2]*Math.cos(t*19+i);dyn.box(null,x-q,y-q,z-q,x+q,y+q,z+q,i?L.fl2:L.fl3);}}
      /* Tiefflug: heller Streifen am Boden, solange er noch nicht darüber hinweg ist */
      if(d.sw&&(d.mode==='warn'||d.mode==='swoop')){const s=d.sw,blink=Math.sin(t*18)>0,al2=blink?.62:.4;
        for(const q of s.spots){if(d.mode==='swoop'&&s.s>q.s-1.5)continue;
          const m=M.mul(M.tr(q.x,q.gy+.05,q.z),M.ry(s.yaw)),g=SWOOP.gap/2;
          dynT.box(m,-SWOOP.r,0,-g,SWOOP.r,.03,g,L.stripe,al2);
          dyn.box(m,-SWOOP.r-.12,0,-g,-SWOOP.r+.06,.1,g,blink?L.stripe:L.stripe2);dyn.box(m,SWOOP.r-.06,0,-g,SWOOP.r+.12,.1,g,blink?L.stripe:L.stripe2);}}
    }
    /* Feuerbälle mit Zielkreis */
    if(balls.length){const blink=Math.sin(t*16)>0;
      for(const f of balls){const u=G.clamp(f.t/f.T,0,1),x=lerp(f.x0,f.x,u),y=lerp(f.y0,f.gy+.3,u),z=lerp(f.z0,f.z,u);
        const m=M.mul(M.tr(x,y,z),M.mul(M.ry(t*9),M.rx(t*7)));
        dyn.box(m,-.42,-.42,-.42,.42,.42,.42,L.ball);dyn.box(M.mul(m,M.ry(.785)),-.36,-.5,-.36,.36,.5,.36,L.fl1);dyn.box(M.mul(M.tr(x,y,z),M.mul(M.ry(-t*11),M.rx(.6+t*5))),-.38,-.38,-.38,.38,.38,.38,L.core);
        /* Ziel: orange-roter Kreis, der sich bis zum Einschlag füllt */
        disc(dynT,f.x,f.gy+.03,f.z,BALL.r,.03,L.t1,.55,7);disc(dynT,f.x,f.gy+.07,f.z,BALL.r*u,.03,L.t2,.62,5);
        rim(dyn,f.x,f.gy+.02,f.z,BALL.r,.2,.12,blink?L.t2:L.t3,L.t3);}}
    /* Brandstellen: Flammen aus Blöcken auf einem glühenden Fleck */
    for(const f of fires){const k=Math.min(1,f.life/.5),y=f.gy+.02;
      disc(dynT,f.x,y+.02,f.z,f.r,.03,L.ember,(.4+.1*Math.sin(t*9+f.x))*k,f.r>1.7?7:5);
      for(let i=0;i<f.fl.length;i++){const q=f.fl[i],hh=q[3]*k*(.68+.32*Math.sin(t*10+q[4])),w=q[2]*(.9+.14*Math.sin(t*13+q[4]*2)),x=f.x+q[0]+.07*Math.sin(t*7+q[4]),z=f.z+q[1];
        dyn.box(null,x-w,y,z-w,x+w,y+hh*.55,z+w,L.fl1);dyn.box(null,x-w*.6,y+hh*.55,z-w*.6,x+w*.6,y+hh*(i&1?1:.85),z+w*.6,L.fl2);
        if(!(i&1))dyn.box(null,x-w*.3,y+hh*.85,z-w*.3,x+w*.3,y+hh,z+w*.3,L.fl3);}}
  });

  /* ================= Erfolg, Schalter für Tests und andere Mods ================= */
  if(G.achDef)G.achDef('dragon1',ACH_NAME,ACH_TEXT,()=>data().kills>0,5);
  G.shared.dragon={
    NAME,FLY,BALL,FIRE,SWOOP,HIT,LOOT,HP_MIN,HP_MUL,
    get active(){return alive();},
    get phase(){return alive()?phase:0;},
    get hp(){return alive()?dr.hp:0;},
    get max(){return alive()?dr.max:0;},
    get mode(){return dr?dr.mode:'';},
    get d(){return dr;},                                // die Figur selbst (x, y, z, yaw, hp, …)
    get balls(){return balls;},get fires(){return fires;},get loot(){return loot;},
    get bosses(){return zb;},get need(){return need();},get armed(){return armed;},
    get warning(){return warnNow;},get burning(){return inFire;},get lastHint(){return lastHint;},
    get dmg(){return{ball:ballDmg(),fire:burnDps()};},
    /* Treffer-Kugeln, wie sie gerade stehen: [x, y, z, Radius] */
    parts(){if(!dr)return null;pose(dr);const q=(p,r)=>[p[0],p[1],p[2],r];
      return{body:[dr.x,dr.y,dr.z,HIT.body],head:q(PS.head,HIT.head),mouth:q(PS.mouth,0),wings:PS.wing.map((p,i)=>q(p,HIT.wing[i&1])),neck:PS.neck.map(p=>q(p,HIT.neck)),tail:PS.tail.map(p=>q(p,HIT.tail))};},
    /* erzwingt den Drachen sofort in der aktuellen Welt */
    spawn(){return appear();},
    /* besiegt ihn sofort, mit allen Belohnungen */
    kill(){if(!alive())return false;dr.hp=0;win();return true;},
    /* Schaden wie von einem Pfeil in den Körper. Gibt den abgezogenen Schaden zurück. */
    hit(dmg){return alive()?hurt(dmg,0,dr.x,dr.y,dr.z):0;},
    /* Feuerball sofort auf diese Stelle (ohne Maul-Öffnen). Im Lager passiert nichts. */
    fireAt(x,z){if(!alive())return null;pose(dr);return launch(x,z);},
    /* Tiefflug jetzt (mit Warnung), auch in Phase 1 */
    swoop(){if(!alive())return false;if(dr.mode==='enter'){dr.mode='circle';dr.th=null;}return startSwoop(true);},
    /* für Tests: anhalten (keine Bewegung) und beruhigen (keine eigenen Angriffe) */
    hold(on){if(dr){dr.hold=!!on;if(on){dr.charge=0;if(dr.mode==='enter'||dr.mode==='warn'||dr.mode==='swoop'){dr.mode='circle';dr.th=null;dr.sw=null;dr.breath=0;}}}},
    calm(on){calm=!!on;},
    hintNow(){hintT=0;}
  };
});
