/* Die Brüder des Zombiebosses: je ein Mini-Boss in Welt 1, 3, 4 und 5 (Butterbirne in Welt 2 und der Drache in Welt 6 sind eigene Mods).
   Ein Bruder erscheint, sobald in einem Map-Durchgang alle Spawner seiner Welt zerstört sind. Jeder hat einen eigenen Trick
   mit sichtbarer Warnung, ab 50 % Leben wird der Trick stärker (Phase 2).
   Welt 1 Matschmelone: Stampf-Welle (Ring am Boden, drüberspringen oder weglaufen).
   Welt 3 Rumpelrübe:   Sturmlauf auf einer roten Bahn. Rennt er gegen eine Mauer, ist er benommen.
   Welt 4 Brutzelbart:  Glutrisse laufen als Linien von ihm weg und brechen dann als Feuersäulen auf.
   Welt 5 Nebelnase:    taucht ab und erscheint in einem lila Kreis neben dir. In Phase 2 mit Spiegelbild.
   Regeln stehen in MODS.md. Für Tests und andere Mods: G.shared.brothers */
MVZ.mod('brothers',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const err=e=>console.error('Mod-Fehler',e);

  /* ================= Werte (alles Vorschlag) ================= */
  const APPEAR=2.5,PHASE2=.5,BODY_R=.55,WARN_DIST=24;
  const WAVE={R:10,speed:7,w:.6};                     // Stampf-Welle: größter Radius, Tempo, halbe Breite
  const LINE={len:13,step:.5,r:.75,erupt:.55};        // Glutrisse
  const BLINK={r:2.4};                                // Kreis von Nebelnase
  const DEFS={
    0:{id:'BR1',name:'Matschmelone',trick:'stomp',size:1.7,speed:1.8,hp:1500,hpK:30,dmg:15,dmgF:.1,tdmg:20,tdmgF:.15,xp:500,xpF:.35,coins:400,
       every:[6,8],every2:[5,6.5],warn:1.3,warn2:1.1,loot:{scrolls:['xp'],ws:1,rs:0,steaks:1},pass:15,ach:['Melonen-Matscher',2],
       intro:'Er stampft Wellen in den Boden. Spring drüber oder lauf weg!',p2:'Phase 2: Doppel-Welle!',p2t:'Jetzt stampft er zweimal hintereinander.'},
    2:{id:'BR3',name:'Rumpelrübe',trick:'charge',size:1.9,speed:2,hp:25000,hpK:80,dmg:180,dmgF:.25,tdmg:220,tdmgF:.25,xp:4000,xpF:.45,coins:6000,
       every:[5,7],every2:[5,6.5],warn:1.3,warn2:.9,loot:{scrolls:['xp','loot'],ws:2,rs:2,steaks:2},pass:25,ach:['Rüben-Rempler',4],
       intro:'Er rennt auf der roten Bahn los. Geh zur Seite! Lass ihn gegen eine Mauer rennen.',p2:'Phase 2: Dreifach-Sturm!',p2t:'Jetzt rennt er dreimal hintereinander los.'},
    3:{id:'BR4',name:'Brutzelbart',trick:'lines',size:2,speed:1.7,hp:35000,hpK:95,dmg:240,dmgF:.28,tdmg:260,tdmgF:.25,xp:6000,xpF:.5,coins:9000,
       every:[5.5,7.5],every2:[5,6.5],warn:1.5,warn2:1.2,loot:{scrolls:['xp','loot','gold'],ws:3,rs:3,steaks:2},pass:30,ach:['Bartbrutzler',4],
       intro:'Er lässt Glutrisse über den Boden laufen. Wo es leuchtet, kommt gleich Feuer. Geh weg!',p2:'Phase 2: Glut-Stern!',p2t:'Jetzt kommen acht Risse und gleich danach noch mal.'},
    4:{id:'BR5',name:'Nebelnase',trick:'blink',size:1.8,speed:2.1,hp:50000,hpK:110,dmg:300,dmgF:.3,tdmg:280,tdmgF:.22,xp:8000,xpF:.55,coins:12000,
       every:[5,7],every2:[4.5,6],warn:1.4,warn2:1.2,loot:{scrolls:['xp','loot','gold'],ws:3,rs:3,steaks:3},pass:35,ach:['Nebel-Fänger',5],
       intro:'Er taucht ab und springt in einem lila Kreis wieder heraus. Geh aus dem Kreis!',p2:'Phase 2: Spiegelbild!',p2t:'Zwei Kreise! In einem kommt nur ein Spiegelbild. Ein Schlag, und es ist weg.'}
  };
  const WORLDS=[0,2,3,4];

  /* ================= Zustand ================= */
  let bro=null,def=null,phase=1,armed=true,appearT=-1,checkT=0,trickT=5,tk=null,warnKey='',hintDecoy=false;
  const waves=[],lines=[],circles=[],later=[];
  let tdmg=0;
  const alive=()=>!!bro&&!bro.dead&&!(bro.dying>0);
  const data=()=>G.data('brothers',{kills:{}});
  /* 13.12. Mehrspieler: nur der Gastgeber lässt den Bruder erscheinen. Ein Gast in derselben Welt nimmt den Spiegel als seinen Boss (Leiste, Phase)
     und bekommt beim Sieg Zähler, Beute und Pass-Punkte selbst. Stirbt nur einer, heilt sich der Bruder nicht. */
  const mpGuest=()=>{try{const m=G.shared.mp;return !!(m&&m.guestHere&&m.guestHere());}catch(e){return false;}};
  const mpOthers=()=>{try{const m=G.shared.mp;return !!(m&&m.othersAlive&&m.othersAlive());}catch(e){return false;}};
  const mirror=T=>{if(!T)return null;for(const z of G.zombies)if(z.net&&z.t===T&&!z.dead&&!(z.dying>0))return z;return null;};
  const killsOf=w=>{const d=data();if(!d.kills||typeof d.kills!=='object')d.kills={};return d.kills[w]||0;};
  const lerp=(a,b,t)=>a+(b-a)*t;
  const rnd=(a,b)=>a+Math.random()*(b-a);
  const vol=(x,z)=>G.clamp(1.15-Math.hypot(x-P.x,z-P.z)/40,.15,1);
  const canHurt=()=>G.state==='play'&&P.inv<=0&&P.protect<=0&&!G.inLager(P.x,P.z);
  const onFoot=()=>P.y-Math.max(-1,G.groundAt(P.x,P.z))<.3;
  function hit(d,sx,sz,push){
    if(!canHurt())return false;
    const r=G.damagePlayer(d*MOD.zDmg,false,{x:sx,z:sz,brother:true});
    if(r!==0&&push){const dx=P.x-sx,dz=P.z-sz,l=Math.hypot(dx,dz)||1;P.kx+=dx/l*push;P.kz+=dz/l*push;}
    return r!==0;
  }
  /* Farbe, die auch nachts und bei Blutmond leuchtet */
  const GL=[[0,0,0],[0,0,0],[0,0,0],[0,0,0]];
  function lit(i,c){const L=MOD.light,o=GL[i];o[0]=Math.min(1.6,c[0]/Math.max(.25,L[0]));o[1]=Math.min(1.6,c[1]/Math.max(.25,L[1]));o[2]=Math.min(1.6,c[2]/Math.max(.25,L[2]));return o;}

  /* ================= Aussehen ================= */
  const K=[.04,.04,.05],WH=[.96,.96,.9];
  function mkFace(fn){return(mesh,b,s,al)=>{
    const bx=(x0,y0,z0,x1,y1,z1,c)=>mesh.box(b,x0*s,y0*s,z0*s,x1*s,y1*s,z1*s,c,al);
    const sym=(x0,y0,z0,x1,y1,z1,c)=>{bx(x0,y0,z0,x1,y1,z1,c);bx(-x1,y0,z0,-x0,y1,z1,c);};
    try{fn(bx,sym,mesh,b,s,al);}catch(e){}
  };}
  const LOOK={
    BR1:{cols:{leg:[.38,.26,.14],arm:[.42,.62,.24],body:[.2,.48,.2],head:[.36,.66,.28]},
      face:mkFace((bx,sym)=>{const st=[.12,.32,.1],red=[.92,.3,.36],seed=[.08,.06,.05],mud=[.36,.24,.12];
        /* Melonen-Streifen an Seiten und oben */
        for(const q of[-.17,-.02,.13])sym(.26,1.5,q,.272,2.02,q+.06,st);
        for(const q of[-.16,-.03,.1])bx(q,2.02,-.26,q+.06,2.032,.26,st);
        /* Stiel und Blatt */
        bx(-.03,2.02,-.03,.03,2.16,.03,[.4,.28,.12]);bx(.03,2.1,-.05,.2,2.14,.07,[.3,.66,.2]);
        /* große Glubschaugen, Pupillen schielen nach innen */
        sym(.04,1.72,.26,.21,1.92,.27,WH);sym(.04,1.77,.268,.11,1.86,.282,K);
        /* breites Grinsen mit Melonen-Fruchtfleisch und Kernen */
        bx(-.2,1.54,.26,.2,1.67,.27,red);bx(-.2,1.64,.262,.2,1.67,.274,[.3,.62,.26]);
        for(const q of[-.12,-.01,.1])bx(q,1.575,.266,q+.035,1.62,.28,seed);
        /* Matschflecken */
        bx(-.22,1.1,.16,-.06,1.24,.18,mud);bx(.08,.86,.16,.24,.98,.18,mud);bx(-.29,.78,-.1,-.27,.95,.1,mud);
      })},
    BR3:{cols:{leg:[.32,.22,.14],arm:[.5,.3,.52],body:[.5,.38,.26],head:[.6,.22,.52]},
      face:mkFace((bx,sym)=>{const leaf=[.28,.62,.2],leaf2=[.2,.5,.16],iron=[.5,.52,.58],y=[1,.86,.2];
        /* Rübenblätter oben */
        bx(-.05,2.02,-.05,.05,2.5,.05,leaf);sym(.08,2.02,-.04,.16,2.36,.04,leaf2);bx(-.04,2.02,-.18,.04,2.3,-.1,leaf2);
        /* Ramm-Platte auf der Stirn */
        bx(-.25,1.87,.26,.25,1.99,.3,iron);sym(.12,1.9,.3,.18,1.96,.33,[.72,.74,.8]);
        /* wütende gelbe Augen, schräge Brauen */
        sym(.05,1.74,.26,.2,1.84,.272,y);sym(.07,1.75,.268,.13,1.82,.28,K);
        sym(.04,1.84,.26,.12,1.87,.29,K);sym(.12,1.82,.26,.22,1.85,.29,K);
        /* Unterbiss mit zwei Zähnen */
        bx(-.18,1.5,.26,.18,1.6,.32,[.42,.12,.38]);sym(.08,1.6,.29,.13,1.68,.315,WH);
        /* Flicken auf dem Bauch */
        bx(-.2,1.1,.16,-.04,1.26,.175,[.36,.6,.26]);bx(.06,.9,.16,.2,1.02,.175,[.62,.5,.32]);
      })},
    BR4:{cols:{leg:[.16,.13,.12],arm:[.26,.18,.15],body:[.2,.15,.13],head:[.3,.21,.17]},
      face:mkFace((bx,sym)=>{const t=G.time,f=Math.sin(t*9)>0,o=lit(0,f?[1,.45,.06]:[1,.62,.1]),yl=lit(1,f?[1,.8,.22]:[1,.68,.15]),ey=lit(2,[1,.9,.3]);
        /* dicke Brauen, glühende Augen */
        sym(.04,1.86,.26,.22,1.93,.3,[.08,.06,.06]);sym(.06,1.76,.26,.19,1.84,.275,ey);
        /* Glut-Bart, flackert */
        bx(-.22,1.44,.26,.22,1.62,.31,o);bx(-.18,1.3,.27,.18,1.46,.32,yl);bx(-.1,1.18,.27,.1,1.32,.32,o);
        bx(-.08,1.6,.31,.08,1.66,.33,[.08,.06,.06]);
        /* Glutrisse auf dem Körper */
        bx(-.18,1.2,.16,-.14,1.4,.172,o);bx(-.14,1.0,.16,-.02,1.04,.172,o);bx(.08,.9,.16,.12,1.2,.172,yl);bx(.12,1.2,.16,.24,1.24,.172,o);
        /* Glut-Schultern */
        sym(.3,1.42,-.12,.52,1.56,.12,[.12,.1,.1]);sym(.36,1.56,-.05,.46,1.66,.05,o);
      })},
    BR5:{cols:{leg:[.2,.18,.32],arm:[.56,.62,.72],body:[.22,.2,.38],head:[.6,.66,.76]},
      face:mkFace((bx,sym)=>{const hood=[.18,.16,.32],v=lit(0,[.85,.4,1]);
        /* Kapuze */
        bx(-.3,2.0,-.3,.3,2.12,.3,hood);sym(.26,1.48,-.3,.31,2.05,.24,hood);bx(-.3,1.48,-.31,.3,2.05,-.26,hood);bx(-.08,2.1,-.38,.08,2.26,-.18,hood);
        /* lange Nase */
        bx(-.045,1.64,.26,.045,1.74,.5,[.7,.74,.84]);bx(-.04,1.62,.46,.04,1.66,.5,[.66,.7,.8]);
        /* lila Schlitzaugen, kleiner Mund */
        sym(.07,1.8,.26,.2,1.85,.275,v);bx(-.1,1.55,.26,.1,1.58,.27,K);
        /* Umhang-Kragen */
        bx(-.33,1.4,-.2,.33,1.52,.2,hood);
      })}
  };
  const TYPES={};
  for(const w of WORLDS){const d=DEFS[w];
    TYPES[w]=G.ZT[d.id]={k:d.id,name:d.name,hp:d.hp,dmg:d.dmg,roll:3,coins:d.coins,xp:d.xp,speed:d.speed,size:d.size};
    G.ZCOLS[d.id]=LOOK[d.id].cols;G.ZFACES[d.id]=LOOK[d.id].face;}
  /* Spiegelbild von Nebelnase: ein Schlag, und es ist weg */
  const DECOY=G.ZT.BR5d={k:'BR5d',name:'Spiegelbild',hp:1,dmg:20,roll:2,coins:0,xp:0,speed:2.4,size:1.8};
  G.ZCOLS.BR5d={leg:[.32,.3,.46],arm:[.7,.74,.86],body:[.34,.32,.52],head:[.74,.78,.9]};G.ZFACES.BR5d=LOOK.BR5.face;

  /* ================= Anzeige ================= */
  G.css('#broBar{position:absolute;top:64px;left:calc(min(300px,42vw) + 20px);right:calc(min(300px,42vw) + 20px);display:flex;justify-content:center}'+
    '@media (max-width:940px){#broBar{left:218px}}'+
    '#broBar .plate{width:100%;max-width:460px;padding:5px 10px 8px;border-color:#7a1512}'+
    '#broBar .bh{display:flex;justify-content:space-between;align-items:baseline;gap:12px;white-space:nowrap}'+
    '#broBar .bh b{font:700 15px var(--f-display);color:#ffb26b;letter-spacing:.03em;overflow:hidden;text-overflow:ellipsis}'+
    '#broBar .bh span{font-size:14px;color:var(--gold)}'+
    '#broBar .bb{position:relative;height:18px;margin-top:3px;background:#2a0d0c;border:2px solid #000}'+
    '#broBar .bb i{position:absolute;inset:0 auto 0 0;width:100%;background:#c2302b}'+
    '#broBar.p2 .bb i{background:#d77a1c}'+
    '#broBar .bb u{position:absolute;left:50%;top:-4px;bottom:-4px;width:2px;margin-left:-1px;background:var(--paper);opacity:.75}'+
    '#broBar .bb em{position:absolute;inset:0;display:grid;place-items:center;font-style:normal;font-size:13px;line-height:1;text-shadow:0 1px 0 #000}'+
    'body.touch #broBar{top:36px;left:252px;right:calc(min(230px,36vw) + 8px)}'+
    'body.touch #broBar .plate{max-width:300px;padding:2px 7px 4px}'+
    'body.touch #broBar .bh b,body.touch #broBar .bh span{font-size:10px}'+
    'body.touch #broBar .bb{height:8px;margin-top:1px;border-width:1px}'+
    'body.touch #broBar .bb em{display:none}'+
    '#broWarn{position:absolute;left:50%;top:64%;transform:translateX(-50%);padding:5px 14px;font:700 17px var(--f-body);white-space:nowrap;color:#fff;text-shadow:0 1px 0 #000;background:rgba(160,24,18,.9);border:2px solid #000;animation:broBlink .5s steps(2,jump-none) infinite}'+
    '#broWarn.v{background:rgba(110,40,150,.92)}'+
    '#broWarn.g{background:rgba(60,110,30,.92)}'+
    '@keyframes broBlink{from{opacity:1}to{opacity:.62}}'+
    'body.touch #broWarn{top:auto;bottom:104px;font-size:13px;padding:3px 10px}');
  const barEl=G.hud('<div id="broBar" hidden><div class="plate"><div class="bh"><b></b><span></span></div><div class="bb"><i></i><u></u><em></em></div></div></div>');
  const warnEl=G.hud('<div id="broWarn" hidden></div>');
  const elName=barEl.querySelector('.bh b'),elPh=barEl.querySelector('.bh span'),elFill=barEl.querySelector('.bb i'),elTxt=barEl.querySelector('.bb em');
  const num=n=>Math.max(0,Math.ceil(n)).toLocaleString('de-DE');
  let barSig='',barTop=0;
  function bar(){
    if(!alive()){if(!barEl.hidden){barEl.hidden=true;barSig='';}return;}
    if(barEl.hidden)barEl.hidden=false;
    /* Platz machen: unter die Event-Tafel und am Handy unter Meldungen oben */
    let top=0;try{const ev=G.shared.events,pl=ev&&ev.active?G.$('evPlate'):null,to=G.touch?G.$('toast'):null;
      if(pl&&!pl.hidden)top=pl.getBoundingClientRect().bottom+4;
      if(to&&!to.hidden)top=Math.max(top,to.getBoundingClientRect().bottom+4);}catch(e){}
    top=Math.round(top);if(top!==barTop){barTop=top;barEl.style.top=top?top+'px':'';}
    const sig=def.name+'|'+Math.ceil(bro.hp)+'|'+phase;if(sig===barSig)return;barSig=sig;
    const f=G.clamp(bro.hp/bro.max,0,1);
    elName.textContent=def.name;elPh.textContent='Phase '+phase+' · '+Math.ceil(f*100)+' %';
    elFill.style.width=(f*100)+'%';elTxt.textContent=num(bro.hp)+' / '+num(bro.max)+' ♥';
    const c=phase===2?'p2':'';if(barEl.className!==c)barEl.className=c;
  }
  function warn(txt,cls){const k=txt?txt+'|'+(cls||''):'';if(k===warnKey)return;warnKey=k;warnEl.hidden=!txt;if(txt){warnEl.textContent=txt;warnEl.className=cls||'';}}

  /* ================= Platz suchen ================= */
  const probe={x:0,y:0,z:0};
  function fits(x,z,r,gy){
    if(x<2||z<2||x>G.WX-2||z>G.WZ-2)return false;
    const t=G.tileAt(x,z);if(t==='W'||t==='S'||G.inLager(x,z))return false;
    const g=G.groundAt(x,z);if(gy!==undefined&&Math.abs(g-gy)>.5)return false;
    probe.x=x;probe.z=z;probe.y=Math.max(0,g);G.collide(probe,r,true);
    return Math.hypot(probe.x-x,probe.z-z)<.02;
  }
  function spot(){
    /* beim Spawner, der dem Spieler am nächsten ist (meist der zuletzt zerstörte) */
    let sp=null,bd=1e9;for(const s of G.spawners){if(s.msp)continue;const d=Math.hypot(s.x-P.x,s.z-P.z);if(d<bd){bd=d;sp=s;}}
    const tries=[];
    if(sp)tries.push([sp.x,sp.z,[3,4,5,6,8,10]]);
    tries.push([P.x,P.z,[7,9,12,15,20]]);
    for(const [cx,cz,rs] of tries){const gy=G.groundAt(cx,cz),a0=Math.random()*6.283;
      for(const r of rs)for(let i=0;i<12;i++){const a=a0+i/12*6.283,x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r;
        if(fits(x,z,.8,gy)&&!G.losBlocked(cx,cz,x,z)&&Math.hypot(x-P.x,z-P.z)>=4)return[x,z];}}
    if(sp&&fits(sp.x,sp.z,.6))return[sp.x,sp.z];
    return null;
  }

  /* ================= Erscheinen und Verschwinden ================= */
  function clearFight(){waves.length=0;lines.length=0;circles.length=0;
    if(tk&&tk.k==='blink'&&alive())bro.y=Math.min(bro.y,G.groundAt(bro.x,bro.z));
    tk=null;warn('');}
  function appear(){
    if(alive())return bro;
    const w=G.S.world;def=DEFS[w];if(!def)return null;
    const p=spot();if(!p){def=null;return null;}
    clearFight();
    const T=TYPES[w],mh=G.maxHp();
    T.dmg=Math.max(def.dmg,Math.round(def.dmgF*mh));tdmg=Math.max(def.tdmg,Math.round(def.tdmgF*mh));
    T.xp=Math.max(def.xp,Math.round(def.xpF*G.xpNeed()));T.speed=def.speed;
    const gy=G.groundAt(p[0],p[1]);
    bro=G.spawnFree(def.id,p[0],p[1],1,{brother:true,speed:def.speed,y:gy-def.size*2,yaw:Math.atan2(P.x-p[0],P.z-p[1])});
    if(!bro){def=null;return null;}
    const hp=Math.max(def.hp,Math.round(def.hpK*G.damage()/(P.buff>0?2.5:1)));bro.hp=bro.max=hp;
    phase=1;trickT=rnd(3,4.5);appearT=-1;barSig='';
    G.banner('Mini-Boss!');G.toast(def.name+', ein Bruder des Zombiebosses, ist da! '+def.intro);
    G.beep(70,1.2,'sawtooth',.09,-20);setTimeout(()=>G.beep(52,1.4,'sawtooth',.09,-8),380);G.noise(.9,.22,200);
    G.puff(p[0],gy+.3,p[1],[.36,.26,.18],30);
    bar();return bro;
  }
  function gone(){bro=null;phase=1;clearFight();bar();}

  /* ================= Tricks ================= */
  function nextTrick(){const iv=phase===2?def.every2:def.every;trickT=rnd(iv[0],iv[1]);}
  function startTrick(z,dist){
    const k=def.trick,wt=phase===2?def.warn2:def.warn;
    if(k==='stomp'){tk={k,t:wt,hold:true,n:phase===2?2:1,gy:G.groundAt(z.x,z.z)};G.beep(90,.5,'sawtooth',.06*vol(z.x,z.z),60);}
    else if(k==='charge'){if(!aimCharge(z,wt))return false;tk.n=phase===2?3:1;}
    else if(k==='lines'){tk={k,t:wt,hold:true,n:phase===2?2:1,rot:0};castLines(z,wt);}
    else if(k==='blink'){if(!startBlink(z,wt))return false;}
    return true;
  }
  /* Sturmlauf: Bahn bis zur nächsten Mauer, Lava oder Kante */
  function aimCharge(z,wt){
    let dx=P.x-z.x,dz=P.z-z.z;const l=Math.hypot(dx,dz)||1;dx/=l;dz/=l;
    const max=Math.min(l+5,16);let x=z.x,zz=z.z,g=G.groundAt(z.x,z.z),wall=false,d=0;
    while(d<max){const nx=x+dx*.25,nz=zz+dz*.25,ng=G.groundAt(nx,nz),t=G.tileAt(nx,nz);
      if(t==='W'||t==='S'||G.inLager(nx,nz)||Math.abs(ng-g)>.35)break;
      probe.x=nx;probe.z=nz;probe.y=Math.max(0,ng);G.collide(probe,BODY_R,true);
      if(Math.hypot(probe.x-nx,probe.z-nz)>.02){wall=true;break;}
      x=nx;zz=nz;g=ng;d+=.25;}
    if(d<2)return false;
    tk={k:'charge',t:wt,hold:true,run:false,x0:z.x,z0:z.z,x1:x,z1:zz,dx,dz,len:d,pos:0,wall,hitP:false,n:tk&&tk.n||1};
    z.yaw=Math.atan2(dx,dz);
    G.beep(110,.4,'square',.05*vol(z.x,z.z),80);G.noise(.3,.1*vol(z.x,z.z),900);
    return true;
  }
  /* Glutrisse: Linien von ihm weg, an Mauern ist Schluss */
  function castLines(z,wt){
    const n=phase===2?8:4,a0=Math.atan2(P.x-z.x,P.z-z.z)+(tk.rot||0);
    for(let i=0;i<n;i++){const a=a0+i/n*6.283,sx=Math.sin(a),sz=Math.cos(a),pts=[];
      for(let r=1.2;r<=LINE.len;r+=LINE.step){const x=z.x+sx*r,zz=z.z+sz*r;
        if(x<1||zz<1||x>G.WX-1||zz>G.WZ-1||G.inLager(x,zz)||G.losBlocked(z.x,z.z,x,zz))break;
        pts.push([x,zz,Math.max(-.5,G.groundAt(x,zz))]);}
      if(pts.length)lines.push({pts,warn:wt,t:LINE.erupt,hit:false});}
    G.beep(180,.6,'sawtooth',.05*vol(z.x,z.z),-120);G.noise(.5,.12*vol(z.x,z.z),600);
  }
  /* Nebelnase: Platz neben dem Spieler, den man sieht */
  function blinkSpot(avoid){
    const gy=G.groundAt(P.x,P.z),a0=Math.random()*6.283;
    for(const r of avoid?[3,3.6,4.2,5,6]:[3,3.6,2.6,4.2])for(let i=0;i<10;i++){const a=a0+i/10*6.283,x=P.x+Math.cos(a)*r,z=P.z+Math.sin(a)*r;
      if(avoid&&Math.hypot(x-avoid[0],z-avoid[1])<BLINK.r*1.7)continue;
      if(fits(x,z,.6,gy)&&!G.losBlocked(P.x,P.z,x,z))return[x,z];}
    return null;
  }
  function startBlink(z,wt){
    if(G.inLager(P.x,P.z))return false;
    const a=blinkSpot(null);if(!a)return false;
    const b=phase===2?blinkSpot(a):null;
    circles.length=0;circles.push({x:a[0],z:a[1],gy:G.groundAt(a[0],a[1]),real:true});
    if(b)circles.push({x:b[0],z:b[1],gy:G.groundAt(b[0],b[1]),real:false});
    if(b&&Math.random()<.5){const c=circles[0];circles[0]=circles[1];circles[1]=c;}
    tk={k:'blink',t:wt,tt:wt,hold:true};
    G.puff(z.x,z.y+1.5,z.z,[.55,.4,.8],26);G.noise(.6,.15*vol(z.x,z.z),1500);G.beep(600,.6,'sine',.05,-450);
    return true;
  }
  function blinkLand(z){
    for(const c of circles){
      G.puff(c.x,c.gy+1,c.z,[.6,.45,.85],24);
      if(c.real){z.x=c.x;z.z=c.z;z.y=c.gy-.5;z.px=z.x;z.pz=z.z;z.yaw=Math.atan2(P.x-c.x,P.z-c.z);}
      else if(G.zombies.length<48){const d=G.spawnFree('BR5d',c.x,c.z,1,{decoy:12,y:c.gy-.5,aggro:true,yaw:Math.atan2(P.x-c.x,P.z-c.z)});if(d){d.hp=d.max=1;}
        if(!hintDecoy){hintDecoy=true;later.push([1.2,()=>G.toast('Ein Spiegelbild! Ein Schlag, und es ist weg.')]);}}
      if(c.real&&Math.hypot(P.x-c.x,P.z-c.z)<BLINK.r&&Math.abs(P.y-c.gy)<1.6)hit(tdmg,c.x,c.z,9);
    }
    G.beep(90,.4,'square',.08,-40);G.noise(.4,.25,400);
    circles.length=0;
  }

  /* ================= Ablauf ================= */
  HOOK.update.push(dt=>{
    for(let i=0;i<later.length;i++){const l=later[i];l[0]-=dt;if(l[0]<=0){later.splice(i--,1);try{l[1]();}catch(e){err(e);}}}
    if(bro&&(bro.dead||G.zombies.indexOf(bro)<0))gone();
    const w=G.S.world;
    if(!bro&&DEFS[w]&&mpGuest()){appearT=-1;const m=mirror(TYPES[w]);
      if(m){bro=m;def=DEFS[w];armed=false;phase=m.hp<m.max*PHASE2?2:1;barSig='';if(m.hp>=m.max*.95){G.banner('Mini-Boss!');G.toast(def.name+', ein Bruder des Zombiebosses, ist da! '+def.intro);}bar();}}
    else if(!bro&&DEFS[w]){
      checkT-=dt;
      const ready=()=>armed&&G.S.world===w&&G.spawners.length>0&&G.spawners.every(s=>s.dead||s.msp);
      if(appearT>=0){appearT-=dt;if(appearT<=0){appearT=-1;if(ready()){armed=false;appear();}}}
      else if(checkT<=0){checkT=.5;if(ready()){appearT=APPEAR;G.toast('Der Boden bebt. Da kommt etwas Großes!');G.noise(1.2,.15,120);}}
    }
    if(!alive())return;
    /* Phase 2 */
    if(phase===1&&bro.hp<bro.max*PHASE2){
      phase=2;bro.speed=def.speed*1.2;G.banner(def.p2);G.toast(def.p2t);G.beep(80,1,'sawtooth',.08,80);G.puff(bro.x,bro.y+2,bro.z,[1,.5,.15],24);
      if(!tk)trickT=Math.min(trickT,2);bar();}
    /* Stampf-Wellen */
    for(let i=waves.length-1;i>=0;i--){const q=waves[i];q.r+=WAVE.speed*dt;
      if(q.r>WAVE.R){waves.splice(i,1);continue;}
      if(!q.hit){const d=Math.hypot(P.x-q.x,P.z-q.z);
        if(Math.abs(d-q.r)<WAVE.w&&onFoot()&&Math.abs(P.y-q.gy)<1.5&&!G.losBlocked(q.x,q.z,P.x,P.z)){q.hit=true;if(hit(tdmg,q.x,q.z,10)&&G.state!=='play')return;}}}
    /* Glutrisse */
    for(let i=lines.length-1;i>=0;i--){const q=lines[i];
      if(q.warn>0){q.warn-=dt;if(q.warn<=0){const p=q.pts[Math.floor(q.pts.length/2)];G.noise(.5,.2*vol(p[0],p[1]),500);for(let j=0;j<q.pts.length;j+=3)G.puff(q.pts[j][0],q.pts[j][2]+.3,q.pts[j][1],[1,.5,.1],3);}continue;}
      q.t-=dt;if(q.t<=0){lines.splice(i,1);continue;}
      if(!q.hit)for(const p of q.pts){if(Math.hypot(P.x-p[0],P.z-p[1])<LINE.r&&Math.abs(P.y-p[2])<1.3){q.hit=true;
        for(const o of lines)o.hit=true;            // ein Ausbruch trifft nur einmal
        if(hit(tdmg,bro.x,bro.z,6)&&G.state!=='play')return;break;}}}
    /* Warnung unten in der Mitte */
    const near=Math.hypot(bro.x-P.x,bro.z-P.z)<WARN_DIST;
    let wt='',wc='';
    if(tk&&near){
      if(tk.k==='stomp'&&tk.t>0)wt='Stampf-Welle! Spring drüber!',wc='g';
      else if(tk.k==='charge'&&!tk.run&&!tk.stun)wt='Sturmlauf! Geh zur Seite!';
      else if(tk.k==='charge'&&tk.stun)wt=def.name+' ist benommen. Schlag zu!',wc='g';
      else if(tk.k==='blink')wt=circles.length>1?'Zwei Kreise! Geh raus!':'Lila Kreis! Geh raus!',wc='v';}
    if(!wt&&waves.length&&near)wt='Spring über die Welle!',wc='g';
    if(!wt&&lines.some(q=>q.warn>0))wt='Glutrisse! Geh weg vom Leuchten!';
    warn(G.inLager(P.x,P.z)?'':wt,wc);
  });

  HOOK.zombie.push((z,dt,sees,dist)=>{
    try{
      if(z.t===DECOY){z.kx=z.kz=0;z.decoy-=dt;if(z.decoy<=0||!alive()){G.puff(z.x,z.y+1.4,z.z,[.6,.45,.85],14);z.dead=true;}
        if(G.inLager(P.x,P.z)){z.wind=0;z.atkCd=Math.max(z.atkCd,1);}return;}
      if(!z.t||!z.brother&&!/^BR\d$/.test(z.t.k))return;
      if(z!==bro){z.dead=true;return;}              // es gibt nur einen
      z.kx=z.kz=0;
      const camp=G.inLager(P.x,P.z),hunt=G.state==='play'&&P.invis<=0&&!camp;
      /* nie ins Lager */
      if(G.inLager(z.x,z.z)&&z.px!==undefined&&!G.inLager(z.px,z.pz)){z.x=z.px;z.z=z.pz;}
      if(camp){z.wind=0;z.atkCd=Math.max(z.atkCd,1);}
      if(tk&&(tk.hold||tk.run||tk.stun)&&z.px!==undefined){z.x=z.px;z.z=z.pz;z.walk=z.pwalk;z.wind=0;z.atkCd=Math.max(z.atkCd,.6);}
      if(!tk){
        trickT-=dt;
        if(trickT<=0){const gy=G.groundAt(z.x,z.z);
          if(hunt&&dist<(def.trick==='stomp'?WAVE.R+2:22)&&z.y>gy-.3&&startTrick(z,dist)){}else trickT=.6;}
      }else runTrick(z,dt,hunt);
      if(!(tk&&tk.k==='blink'))G.collide(z,BODY_R,true);
      z.px=z.x;z.pz=z.z;z.pwalk=z.walk;
    }catch(e){err(e);}
  });
  function runTrick(z,dt,hunt){
    const gy=G.groundAt(z.x,z.z);
    if(tk.k==='stomp'){
      if(tk.t>0){tk.t-=dt;z.y=gy-.25*Math.min(1,(def.warn-tk.t)*3);   // er geht in die Knie
        if(tk.t<=0){waves.push({x:z.x,z:z.z,gy,r:.4,hit:false});z.y=gy+.9;tk.n--;
          G.beep(60,.5,'sine',.25*vol(z.x,z.z),-20);G.noise(.45,.4*vol(z.x,z.z),260);G.puff(z.x,gy+.2,z.z,[.42,.3,.16],22);
          if(tk.n>0)tk.t=.9;else{tk.hold=false;tk.after=.5;}}}
      else{tk.after-=dt;if(tk.after<=0){tk=null;nextTrick();}}
    }
    else if(tk.k==='charge'){
      if(tk.stun){tk.stun-=dt;if(Math.random()<dt*4)G.puff(z.x,z.y+def.size*2.1,z.z,[1,.9,.3],2);if(tk.stun<=0){tk=null;nextTrick();}return;}
      if(!tk.run){tk.t-=dt;z.yaw=Math.atan2(tk.dx,tk.dz);if(tk.t<=0){tk.run=true;G.noise(.5,.2*vol(z.x,z.z),700);}return;}
      const sp=15*dt;tk.pos=Math.min(tk.len,tk.pos+sp);
      z.x=tk.x0+tk.dx*tk.pos;z.z=tk.z0+tk.dz*tk.pos;z.walk+=sp*1.6;
      if(Math.random()<.5)G.puff(z.x,gy+.2,z.z,[.5,.4,.3],2);
      if(!tk.hitP&&Math.hypot(P.x-z.x,P.z-z.z)<1.25&&Math.abs(P.y-z.y)<1.6){tk.hitP=true;
        const side=(P.x-z.x)*tk.dz-(P.z-z.z)*tk.dx>=0?1:-1;
        if(hit(tdmg,z.x,z.z,0)){P.kx+=(tk.dz*side*.7+tk.dx*.7)*12;P.kz+=(-tk.dx*side*.7+tk.dz*.7)*12;}}
      if(tk.pos>=tk.len){
        if(tk.wall){tk.run=false;tk.stun=phase===2?2.2:3;G.beep(220,.15,'square',.08);G.beep(120,.5,'sine',.2*vol(z.x,z.z),-50);G.noise(.4,.35*vol(z.x,z.z),300);
          G.floatText(z.x,z.y+def.size*2.2,z.z,'Benommen!','gain');}
        else if(tk.n>1&&hunt){const n=tk.n-1;if(aimCharge(z,.8))tk.n=n;else{tk=null;nextTrick();}}
        else{tk=null;nextTrick();}}
    }
    else if(tk.k==='lines'){
      tk.t-=dt;
      if(tk.t<=0){
        if(tk.n>1&&hunt&&!lines.length){tk.n--;tk.rot=Math.PI/8;tk.t=def.warn2;castLines(z,def.warn2);}
        else if(!lines.length){tk=null;nextTrick();}}
    }
    else if(tk.k==='blink'){
      z.y=-8;z.wind=0;                                // unter der Erde: nicht zu sehen, nicht zu treffen
      tk.t-=dt;if(tk.t<=0){blinkLand(z);tk=null;nextTrick();}
    }
  }

  HOOK.hurt.push((z,d,byPlayer)=>{
    if(z!==bro)return;
    z.kx=z.kz=0;
    if(!byPlayer&&z.hp<1)z.hp=1;                     // den letzten Schlag macht der Spieler
  });

  function dropLoot(x,z){
    const L=def.loot,items=[];
    if(G.shared.scrolls)for(const kind of L.scrolls)items.push({k:'scroll',kind});
    if(G.shared.forge){for(let i=0;i<L.ws;i++)items.push({k:'stone',w:'w'});for(let i=0;i<L.rs;i++)items.push({k:'stone',w:'a'});}
    for(let i=0;i<L.steaks;i++)items.push({k:'food',id:'steak'});
    const gy=G.groundAt(x,z);
    items.forEach((it,i)=>{const a=i/items.length*6.283;let px=x+Math.cos(a)*1.6,pz=z+Math.sin(a)*1.6;
      if(!fits(px,pz,.3,gy)||G.losBlocked(x,z,px,pz)){px=x;pz=z;}G.dropItem(px,pz,it);});
  }
  HOOK.kill.push((z,reward)=>{
    if(z.t===DECOY){G.puff(z.x,z.y+1.4,z.z,[.6,.45,.85],14);return;}
    if(z!==bro){if(!(z.net&&DEFS[G.S.world]&&z.t===TYPES[G.S.world]))return;def=DEFS[G.S.world];}
    const w=G.S.world,d=data();if(!d.kills||typeof d.kills!=='object')d.kills={};d.kills[w]=(d.kills[w]||0)+1;
    try{dropLoot(z.x,z.z);}catch(e){err(e);}
    try{const ps=G.shared.pass;if(ps&&ps.addPoints)ps.addPoints(def.pass);}catch(e){err(e);}
    for(const q of G.zombies)if(q.t===DECOY)q.dead=true;
    G.puff(z.x,2,z.z,[1,.7,.2],30);
    const name=def.name;
    G.banner('Besiegt!');G.toast(name+' ist besiegt! Sammle deine Belohnung ein.');
    later.push([0,()=>G.banner('Besiegt!')],[3,()=>G.toast(name+' ist besiegt! Sammle deine Belohnung ein.')]);
    for(let i=0;i<5;i++)setTimeout(()=>G.beep([392,494,587,784,988][i],i===4?.6:.14,'square',.06),i*120);
    armed=false;gone();G.save();
  });
  HOOK.death.push(()=>{
    clearFight();
    if(!alive())return;
    if(bro.net||mpOthers())return;                   // Mehrspieler: die anderen kämpfen weiter
    bro.hp=bro.max;bro.burn=0;phase=1;bro.speed=def.speed;nextTrick();
    G.toast(def.name+' hat sich wieder voll geheilt.');bar();
  });
  const fresh=()=>{armed=true;appearT=-1;checkT=0;later.length=0;gone();};
  HOOK.world.push(fresh);HOOK.start.push(fresh);
  HOOK.reset.push(()=>{armed=true;appearT=-1;checkT=0;gone();});   // der Kern hat alle Zombies weggeräumt

  HOOK.hud.push(st=>{
    bar();
    if(alive()){const d=Math.hypot(bro.x-P.x,bro.z-P.z);if(d>20)st.push(def.name+': '+Math.round(d)+' Blöcke entfernt');}
  });

  /* ================= Zeichnen ================= */
  const RIM=32,RC=[],RS=[];for(let i=0;i<RIM;i++){RC.push(Math.cos(i/RIM*6.2832));RS.push(Math.sin(i/RIM*6.2832));}
  function ring(mesh,x,y,z,r,q,h,c,al){const n=Math.max(12,Math.min(RIM,Math.round(r*4)));
    for(let i=0;i<n;i++){const k=Math.round(i*RIM/n)%RIM,px=x+RC[k]*r,pz=z+RS[k]*r;mesh.box(null,px-q,y,pz-q,px+q,y+h,pz+q,c,al);}}
  function disc(mesh,x,y,z,r,c,al){const n=8,w=2*r/n;
    for(let i=0;i<n;i++){const dz=-r+w*(i+.5),hw=Math.sqrt(Math.max(0,r*r-dz*dz));mesh.box(null,x-hw,y,z+dz-w/2,x+hw,y+.03,z+dz+w/2,c,al);}}
  const MUD=[.5,.34,.16],MUD2=[.82,.58,.26],RED=[.95,.15,.1],ORA=[1,.5,.08],YEL=[1,.85,.25],VIO=[.75,.35,1];
  HOOK.render.push((dyn,dynT)=>{
    if(!alive()&&!waves.length&&!lines.length)return;
    const t=G.time,blink=Math.sin(t*14)>0;
    if(tk&&alive()){
      if(tk.k==='stomp'&&tk.t>0){const k=1-tk.t/def.warn;ring(dynT,bro.x,tk.gy+.02,bro.z,WAVE.R,.18,.1,lit(0,blink?MUD2:MUD),.7);
        ring(dynT,bro.x,tk.gy+.02,bro.z,Math.max(.5,WAVE.R*k),.12,.06,lit(1,MUD2),.45);}
      if(tk.k==='charge'&&!tk.run&&!tk.stun){const n=Math.ceil(tk.len/.5),c=lit(0,blink?RED:[.6,.05,.04]),px=-tk.dz*.6,pz=tk.dx*.6;
        for(let i=0;i<n;i++){const d=i*.5+.25,x=tk.x0+tk.dx*d,z=tk.z0+tk.dz*d,g=Math.max(0,G.groundAt(x,z))+.03;
          dynT.box(null,x-.22,g,z-.22,x+.22,g+.04,z+.22,c,.65);dynT.box(null,x+px-.1,g,z+pz-.1,x+px+.1,g+.05,z+pz+.1,c,.5);dynT.box(null,x-px-.1,g,z-pz-.1,x-px+.1,g+.05,z-pz+.1,c,.5);}
        if(tk.wall){const x=tk.x1+tk.dx*.5,z=tk.z1+tk.dz*.5,g=Math.max(0,G.groundAt(tk.x1,tk.z1));dyn.box(null,x-.3,g+1.2,z-.3,x+.3,g+1.8,z+.3,lit(1,YEL));}}
      if(tk.k==='charge'&&tk.stun){const c=lit(1,YEL);for(let i=0;i<4;i++){const a=t*4+i*1.57,x=bro.x+Math.cos(a)*.7,z=bro.z+Math.sin(a)*.7,y=bro.y+def.size*2.15;dyn.box(null,x-.08,y,z-.08,x+.08,y+.16,z+.08,c);}}
    }
    for(const c of circles){if(!tk||tk.k!=='blink')break;const k=1-tk.t/tk.tt,g=c.gy+.03,v=lit(2,VIO);
      disc(dynT,c.x,g,c.z,BLINK.r,v,.28+.12*Math.sin(t*10));disc(dynT,c.x,g+.03,c.z,BLINK.r*k,v,.45);ring(dyn,c.x,g,c.z,BLINK.r,.12,.12,blink?v:lit(3,[.4,.15,.6]));}
    for(const q of waves){const c=lit(0,MUD2);ring(dyn,q.x,q.gy,q.z,q.r,.22,.55,c);ring(dynT,q.x,q.gy,q.z,q.r-.35,.18,.3,lit(1,MUD),.6);}
    for(const q of lines){
      if(q.warn>0){const c=lit(0,blink?ORA:[.7,.2,.04]);for(const p of q.pts)dynT.box(null,p[0]-.2,p[2]+.02,p[1]-.2,p[0]+.2,p[2]+.06,p[1]+.2,c,.75);}
      else{const k=q.t/LINE.erupt,h=2.6*Math.sin(Math.min(1,k)*Math.PI),c1=lit(1,ORA),c2=lit(2,YEL);
        for(let i=0;i<q.pts.length;i++){const p=q.pts[i],w=.28+.06*Math.sin(t*20+i);dyn.box(null,p[0]-w,p[2],p[1]-w,p[0]+w,p[2]+h*(.7+.3*Math.sin(i*1.7)),p[1]+w,i%2?c1:c2);}}}
  });

  /* ================= Erfolge, Schnittstelle ================= */
  if(G.achDef)for(const w of WORLDS){const d=DEFS[w];G.achDef('bro_'+d.id,d.ach[0],'Besiege '+d.name+' in Welt '+(w+1),()=>killsOf(w)>0,d.ach[1]);}
  G.shared.brothers={
    DEFS,WAVE,LINE,BLINK,
    get active(){return alive()?bro:null;},
    get name(){return alive()?def.name:null;},
    get phase(){return alive()?phase:0;},
    get trick(){return tk;},get waves(){return waves;},get lines(){return lines;},get circles(){return circles;},
    get armed(){return armed;},get pending(){return appearT>=0;},
    get dmg(){return{nah:def?TYPES[G.S.world]&&TYPES[G.S.world].dmg:0,trick:tdmg};},
    get list(){return WORLDS.map(w=>({name:DEFS[w].name,world:w,welt:w+1,kills:killsOf(w)}));},
    /* erzwingt den Bruder (Welt-Index 0, 2, 3 oder 4); reist vorher hin, wenn nötig */
    spawn(w){if(w!==undefined&&w!==G.S.world){if(!DEFS[w])return null;G.travel(w);}armed=false;return appear();},
    kill(){if(!alive())return false;G.hurtZombie(bro,bro.hp+1,true);return true;},
    trickNow(){if(alive()&&!tk)trickT=0;},
    /* Hinweis für die „Was jetzt?“-Hilfe */
    goal(){
      try{
        if(alive())return{txt:'Besiege '+def.name+'!',x:bro.x,z:bro.z};
        if(appearT>=0&&DEFS[G.S.world])return{txt:DEFS[G.S.world].name+' kommt gleich!',x:P.x,z:P.z};
      }catch(e){}
      return null;
    }
  };
});
