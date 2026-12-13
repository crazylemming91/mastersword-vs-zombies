/* Mod „parkour“ (3.12.): Parkour-Rennen auf Bestzeit.
   Drei Strecken aus schwebenden Plattformen hoch über dem Lager. Sie erscheinen nur während eines Rennens.
   Start am Parkour-Tor im Lager (hinten links neben dem Lager-Portal) oder im Drei-Punkte-Menü „Parkour-Rennen“.
   Ablauf: 3, 2, 1, los. Die Uhr läuft, bis man auf der Ziel-Plattform steht. Fahnen sind Kontrollpunkte: Wer herunterfällt,
   startet am letzten Kontrollpunkt neu, die Uhr läuft weiter. Bestzeit pro Strecke wird gespeichert. Beim Mitspielen schickt
   das Spiel die Bestzeiten an die Mitspieler (Kanal „pk“), ihre Zeiten stehen im Parkour-Fenster und unter „Rekorde“.
   Belohnung (Vorschlag): Münzen beim ersten Mal und bei neuer Bestzeit (höchstens 5-mal am Tag). Für Tests: G.shared.parkour */
MVZ.mod('parkour',function(G){
  'use strict';
  const {HOOK,P,M}=G,hyp=Math.hypot,SH=G.shared;

  /* ================= Stellschrauben (Vorschlag) ================= */
  const CFG={
    gate:{x:28.6,z:53.3,r:2.7},           // Parkour-Tor im Lager (zwischen Shop und Lager-Portal)
    count:3,                              // Sekunden Countdown
    fall:5,                               // so tief unter der niedrigsten Plattform: zurück zum Kontrollpunkt
    edge:.15,                             // Plattformen sind etwas großzügiger als sie aussehen
    step:.6,
    better:.3,                            // neue Bestzeit zählt für die Belohnung ab 0,3 s schneller
    bestPerDay:5,                         // Belohnungen für Bestzeiten pro Tag
    fight:20,                             // kein Start, wenn ein Zombie in diesem Abstand jagt
    mpEvery:30,maxFriends:12
  };
  /* Plattformen: [x, z, Höhe oben, halbe Breite x, halbe Breite z, Art] Art: s Start, c Kontrollpunkt, f Ziel */
  function spiral(){const out=[];for(let i=0;i<15;i++){const a=i*.43-1.2,x=20+8.2*Math.cos(a),z=66+8.2*Math.sin(a),y=12+.55*i,big=i===0||i===14||i===5||i===10;
    out.push([+x.toFixed(2),+z.toFixed(2),+y.toFixed(2),big?1.1:.8,big?1.1:.8,i===0?'s':i===14?'f':i===5||i===10?'c':'']);}return out;}
  const COURSES=[
    {id:'wolke',name:'Wolkenpfad',lv:'leicht',col:'#7fd0ff',rgb:[.5,.82,1],coins:60,
      p:[[5,76,12,1.5,1.5,'s'],[9,76,12,1,1],[12.5,76,12.5,1,1],[16,75,13,1,1],[19.6,74,13,1.3,1.3,'c'],[23.2,73,13.5,1,1],[26.7,72,14,1,1],[30.2,71,14,1,1],
         [33.8,69.6,14.5,1.3,1.3,'c'],[33.8,65.9,15,1,1],[33.8,62.4,15.5,1,1],[30.4,60,16,1,1],[26.6,58.4,16,1.5,1.5,'f']]},
    {id:'turm',name:'Turmsprung',lv:'mittel',col:'#ffb347',rgb:[1,.7,.28],coins:100,p:spiral()},
    {id:'leiter',name:'Himmelsleiter',lv:'schwer',col:'#e070ff',rgb:[.88,.44,1],coins:160,
      p:[[4,56,12,1.2,1.2,'s'],[7.6,56,12,.6,.6],[11,56.6,12.6,.6,.6],[14.4,57.4,12.6,.6,.6],[17.8,58,13.2,.6,.6],[21.2,58,13.2,1,1,'c'],[24.6,58.8,13.8,.6,.6],[28,59.6,13.8,.6,.6],
         [32.6,59.6,13.8,.6,.6],[35.4,62.2,14.4,.6,.6],[35.4,65.6,14.4,1,1,'c'],[32,67.4,15,.6,.6],[28.6,68.4,15,.6,.6],[25.2,69.4,15.6,.6,.6],[21.8,70.4,15.6,.6,.6],[18.4,71.6,16.2,.6,.6],[15,72.8,16.2,.6,.6],[11,72.8,16.2,1.4,1.4,'f']]}];
  for(const c of COURSES){c.cps=c.p.map((q,i)=>q[5]==='c'?i:-1).filter(i=>i>=0);c.low=Math.min(...c.p.map(q=>q[2]));}

  const DEF={best:{},first:{},runs:0,wins:0,day:'',dayN:0,friends:{}};
  const data=()=>{const d=G.data('parkour',DEF);for(const k of['best','first','friends'])if(!d[k]||typeof d[k]!=='object')d[k]={};return d;};
  const mainW=()=>!!G.W&&(G.S.world<6||!!G.W.main)&&!!G.W.bigLager;
  const two=n=>(n<10?'0':'')+n;
  function today(){try{const p=SH.progress;if(p&&p.today){const t=String(p.today());if(/^\d{4}-\d\d-\d\d$/.test(t))return t;}}catch(e){}const n=new Date();return n.getFullYear()+'-'+two(n.getMonth()+1)+'-'+two(n.getDate());}
  function fmtT(s){if(!(s>=0))return'-';const d=Math.floor(s*10+1e-6),m=Math.floor(d/600),r=d-m*600;return m+':'+two(Math.floor(r/10))+','+(r%10);}
  const base=()=>{const k=['N','E','M','G','T','Z'][Math.min(5,G.S.world)]||'N',t=G.ZT[k]||G.ZT.N;return Math.max(1,(t.coins||5)*(G.mgCoinMul?G.mgCoinMul():G.coinMul?G.coinMul():1));};
  const myName=()=>String(G.S.name||'Spieler').slice(0,20);

  /* ================= Zustand ================= */
  let R=null;     // laufendes Rennen: {c,t,cnt,cp,back:{x,z,yaw,w},falls,done,doneT,res}
  const course=()=>R?R.c:null;

  /* ================= Boden: Plattformen tragen ================= */
  function ground(x,z,y){
    if(!R)return -Infinity;let g=-Infinity;const e=CFG.edge;
    for(const q of R.c.p){if(Math.abs(x-q[0])>q[3]+e||Math.abs(z-q[1])>q[4]+e)continue;if(y>=q[2]-CFG.step&&q[2]>g)g=q[2];}
    return g;
  }
  if(G.GROUNDX)G.GROUNDX.push(ground);
  function onPlat(){
    if(!R||!P.ground)return -1;const e=CFG.edge;
    for(let i=0;i<R.c.p.length;i++){const q=R.c.p[i];if(Math.abs(P.x-q[0])<=q[3]+e&&Math.abs(P.z-q[1])<=q[4]+e&&Math.abs(P.y-q[2])<.05)return i;}
    return -1;
  }
  function putOn(i){const q=R.c.p[i],n=R.c.p[Math.min(R.c.p.length-1,i+1)];P.x=q[0];P.z=q[1];P.y=q[2];P.vy=0;P.kx=P.kz=0;P.dash=0;
    if(n!==q)P.yaw=Math.atan2(n[0]-q[0],-(n[1]-q[1]));P.pitch=-.15;}

  /* ================= Rennen ================= */
  function whyStart(){
    if(R)return'Du bist schon in einem Rennen.';
    if(G.state!=='play'&&G.state!=='modal')return'Jetzt nicht.';
    if(!mainW())return'Parkour geht nur in den Hauptwelten.';
    for(const z of G.zombies)if(!z.dead&&!(z.dying>0)&&z.aggro&&hyp(z.x-P.x,z.z-P.z)<CFG.fight)return'Nicht mitten im Kampf. Besiege erst die Zombies.';
    return'';
  }
  const mpGate=(n,a,o)=>{try{const m=G.shared.mp;return !!(m&&m.gate&&m.gate(n,a,o));}catch(e){return false;}};   // 13.12.: im Mehrspieler für alle starten (mods/mp.js)
  (G.mpEvents=G.mpEvents||{})['parkour:start']={fn:(d,i)=>{if(!i.mine&&R)return;if(!i.mine)G.toast(mpWho(i.from)+' startet ein Parkour-Rennen. Du bist dabei!');start(d.a[0]);}};
  const mpWho=id=>{try{return G.shared.mp.nameOf(id);}catch(e){return'Ein Mitspieler';}};
  function start(id){
    const c=COURSES.find(q=>q.id===id);if(!c)return false;
    const w=whyStart();if(w){G.toast(w);G.SND.no();return false;}
    if(mpGate('parkour:start',[id]))return true;   // Gastgeber verteilt, dann startet das Rennen bei allen
    closeWin();
    try{const m=SH.mining;if(m&&m.building)m.building=false;}catch(e){}
    try{const mo=SH.mount;if(mo&&mo.riding&&mo.toggle)mo.toggle();}catch(e){}
    try{const lb=SH.lagerbau;if(lb&&lb.active)lb.stop(true);}catch(e){}
    P.sit=null;P.eyeUp=0;
    R={c,t:0,cnt:CFG.count,cp:0,next:1,falls:0,back:{x:P.x,z:P.z,yaw:P.yaw,w:G.S.world},done:false,doneT:0,res:null,lastN:-1};
    putOn(0);P.root=CFG.count+.1;
    try{const cm=SH.cam;if(cm)cm.chase({dist:6,pitch:.42,side:.7,owner:'parkour',keepHp:true,noPrompt:true,alive:()=>!!R});}catch(e){}   /* Schulterblick (mods/cam.js) */
    const d=data();d.runs++;
    /* Feinschliff: Start-Hinweis und Countdown aus mods/spielrahmen.js (fehlt er, wie vorher mit Bannern) */
    const SR=SH.rahmen,rr=R;
    if(SR&&!SR.quick){R.wait=true;SR.intro({id:'parkour',title:c.name+' ('+c.lv+')',col:c.col,goal:'Spring bis zum Ziel. Fällst du, geht es an der letzten Fahne weiter.',
      pc:'Laufen mit W A S D, springen mit der Leertaste. Umschalt: weiter springen.',touch:'Laufen mit dem Steuerkreuz, springen mit „Sprung“.',
      alive:()=>R===rr,onCancel:()=>{if(R===rr){R.wait=false;R.cnt=0;P.root=0;}},go:()=>{if(R===rr){R.wait=false;R.cnt=0;P.root=0;}}});}
    else{G.banner(c.name);}
    G.beep(440,.12,'triangle',.05);
    hudSig='';drawHud();
    return true;
  }
  function leave(){
    if(!R)return;const b=R.back;R=null;try{const cm=SH.cam;if(cm&&cm.mode)cm.reset();}catch(e){}
    if(b&&b.w===G.S.world){P.x=b.x;P.z=b.z;P.yaw=b.yaw;}
    else if(G.placeAt&&G.LAGER_SPAWN)G.placeAt(G.LAGER_SPAWN);
    P.y=Math.max(0,G.groundAt(P.x,P.z));P.vy=0;P.root=0;P.protect=Math.max(P.protect,1.5);
    drawHud();
  }
  function abort(quiet){if(!R)return false;if(!quiet)G.toast('Rennen abgebrochen.');leave();return true;}
  function reward(c,t){
    const d=data(),old=d.best[c.id],first=!d.first[c.id],better=!(old>0)||t<old-1e-6,res={t,old,first,better,coins:0};
    if(better)d.best[c.id]=Math.round(t*100)/100;
    if(first){d.first[c.id]=1;res.coins=Math.round(base()*c.coins);}
    else if(better&&old-t>=CFG.better){const day=today();if(d.day!==day){d.day=day;d.dayN=0;}
      if(d.dayN<CFG.bestPerDay){d.dayN++;res.coins=Math.round(base()*c.coins/4);}else res.limit=true;}
    if(res.coins>0){G.addCoins(res.coins);G.SND.coin();}
    try{if(first&&SH.pass&&SH.pass.addPoints)SH.pass.addPoints(10);}catch(e){}
    d.wins++;
    if(better)send(c.id);
    return res;
  }
  /* Feinschliff: Ergebnis-Bildschirm mit Platz unter Freunden (Bestzeiten), Belohnung und „Nochmal“ */
  function showRes(){
    const SR=SH.rahmen;if(!SR||SR.quick||!R||!R.res)return false;
    const c=R.c,r=R.res,d=data(),fr=Object.keys(d.friends).map(n=>({n,b:(d.friends[n].b||{})[c.id]})).filter(f=>f.b>0);
    const mine=d.best[c.id]||r.t,rows=fr.concat([{n:myName()+' (du)',b:mine,me:1}]).sort((a,b)=>a.b-b.b);
    const place=fr.length?rows.findIndex(q=>q.me):null;
    let coins=r.coins?'+'+G.fmt(r.coins)+' Münzen':r.limit?'Für heute gibt es keine Münzen mehr für Bestzeiten.':'';
    const id=c.id;
    SR.result({title:r.first?'Erstes Mal geschafft!':r.better?'Neue Bestzeit!':'Im Ziel!',place,of:fr.length?rows.length:0,badge:'Ziel',score:c.name+': '+fmtT(r.t),
      rows:fr.length?rows.slice(0,5).map((q,k)=>[q.n,fmtT(q.b),!!q.me,(k+1)+'.']):null,
      lines:[r.better&&r.old>0?{t:'Alte Bestzeit: '+fmtT(r.old),rec:true}:!r.better?'Deine Bestzeit: '+fmtT(r.old):'',R.falls?'Heruntergefallen: '+R.falls+' mal':'Kein einziges Mal gefallen!'],
      reward:coins,sound:r.better||r.first?'win':'good',
      again:()=>{leave();setTimeout(()=>start(id),30);},done:()=>{leave();}});
    R.doneT=1e9;return true;}
  function finish(){
    const c=R.c,t=R.t;R.done=true;R.doneT=SH.rahmen&&!SH.rahmen.quick?1.3:3.2;
    const r=R.res=reward(c,t);
    G.banner('Ziel! '+fmtT(t));
    let msg=r.first?'Erstes Mal geschafft!':r.better?'Neue Bestzeit!':'Bestzeit: '+fmtT(r.old);
    if(r.coins)msg+=' +'+G.fmt(r.coins)+' Münzen.';else if(r.limit)msg+=' Für heute gibt es keine Münzen mehr für Bestzeiten.';
    G.toast(msg);
    G.beep(660,.1,'triangle',.06);setTimeout(()=>G.beep(880,.1,'triangle',.06),110);setTimeout(()=>G.beep(1180,.18,'triangle',.06),220);
    const q=c.p[c.p.length-1];G.puff(q[0],q[2]+1,q[1],c.rgb,30);
    hudSig='';
  }
  HOOK.update.push(dt=>{
    mpTick(dt);
    if(!R)return;
    if(!mainW()){abort(true);return;}
    P.protect=Math.max(P.protect,.5);
    if(R.done){if(R.doneT>1e8&&!(SH.rahmen&&SH.rahmen.open)){leave();return;}R.doneT-=dt;if(R.doneT<=0){if(!showRes())leave();}drawHud();return;}
    if(R.wait){P.root=Math.max(P.root,.1);drawHud();return;}
    if(R.cnt>0){
      const before=Math.ceil(R.cnt);R.cnt-=dt;const now=Math.ceil(R.cnt);P.root=Math.max(P.root,.1);
      if(now!==before){if(now>0){G.banner(String(now));G.beep(520,.1,'square',.04);}}
      if(R.cnt<=0){G.banner('Los!');G.beep(1040,.2,'square',.05);P.root=0;}
      drawHud();return;
    }
    R.t+=dt;
    /* heruntergefallen? */
    if(P.y<R.c.low-CFG.fall){R.falls++;putOn(R.cp);G.beep(200,.15,'sawtooth',.04,-80);G.toast(R.cp?'Zurück zum Kontrollpunkt.':'Zurück zum Start.');}
    const i=onPlat();
    if(i>=0&&i!==R.lastN){R.lastN=i;
      const q=R.c.p[i];
      if(q[5]==='c'&&i>R.cp){R.cp=i;const n=R.c.cps.indexOf(i)+1;if(SH.rahmen)SH.rahmen.pop('Fahne '+n+' von '+R.c.cps.length,'good',true);else G.toast('Kontrollpunkt '+n+' von '+R.c.cps.length+': '+fmtT(R.t));G.beep(880,.12,'triangle',.05);G.puff(q[0],q[2]+1,q[1],R.c.rgb,14);}
      if(i>=R.next)R.next=i+1;
      if(q[5]==='f'){finish();return;}
    }
    drawHud();
  });
  HOOK.death.push(()=>{if(R){R=null;drawHud();}});
  HOOK.world.push(()=>{if(R){R=null;drawHud();}});

  /* ================= Zeichnen ================= */
  const WOOD=G.hex('#8a5a2c'),WOOD2=G.hex('#6b4526');
  function plat(m,mt,q,c,next,t){
    const x0=q[0]-q[3],x1=q[0]+q[3],z0=q[1]-q[4],z1=q[1]+q[4],y=q[2],col=q[5]==='f'?[.95,.95,.95]:q[5]==='s'?[.45,.85,.45]:c.rgb;
    m.box(null,x0,y-.35,z0,x1,y-.08,z1,[.92,.94,.97]);
    m.box(null,x0+.06,y-.08,z0+.06,x1-.06,y,z1-.06,col);
    m.box(null,x0+.2,y-.62,z0+.2,x1-.2,y-.35,z1-.2,[.84,.87,.92]);           // Wolke unten
    if(q[5]==='f')for(let a=0;a<4;a++)for(let b=0;b<4;b++)if((a+b)%2)m.box(null,x0+.06+(x1-x0-.12)*a/4,y,z0+.06+(z1-z0-.12)*b/4,x0+.06+(x1-x0-.12)*(a+1)/4,y+.01,z0+.06+(z1-z0-.12)*(b+1)/4,[.1,.1,.12]);
    if(q[5]==='c'||q[5]==='f'||q[5]==='s'){const fx=x1-.25,fz=z0+.25,on=R&&(q[5]==='c'&&R.cp>=c.p.indexOf(q));
      m.box(null,fx-.04,y,fz-.04,fx+.04,y+1.8,fz+.04,[.85,.85,.88]);
      const fc=q[5]==='f'?[.1,.1,.12]:q[5]==='s'?[.3,.8,.35]:on?[.3,.9,.4]:[1,.82,.2],w=Math.sin(t*4+fx)*.05;
      m.box(null,fx-.6,y+1.3+w,fz-.02,fx-.04,y+1.75+w,fz+.02,fc);}
    if(next)mt.box(null,x0-.1,y,z0-.1,x1+.1,y+.06+.04*Math.sin(t*6),z1+.1,[1,1,.5],.5);
  }
  HOOK.render.push((dyn,dynT)=>{
    if(!R)return;const c=R.c,t=G.time;
    c.p.forEach((q,i)=>plat(dyn,dynT,q,c,i===R.next&&!R.done,t));
  });
  /* Parkour-Tor im Lager */
  function drawGate(m){
    const x=CFG.gate.x,z=CFG.gate.z;
    for(const dx of[-1.35,1.35]){m.box(null,x+dx-.15,0,z-.15,x+dx+.15,2.9,z+.15,WOOD2);m.box(null,x+dx-.22,0,z-.22,x+dx+.22,.25,z+.22,[.55,.57,.6],1,G.T_STEIN);}
    m.box(null,x-1.55,2.25,z-.12,x+1.55,2.95,z+.12,WOOD);
    for(let a=0;a<8;a++)for(let b=0;b<2;b++)if((a+b)%2)m.box(null,x-1.4+a*.35,2.32+b*.29,z+.12,x-1.05+a*.35,2.61+b*.29,z+.14,[.08,.08,.1]);
      else m.box(null,x-1.4+a*.35,2.32+b*.29,z+.12,x-1.05+a*.35,2.61+b*.29,z+.14,[.96,.96,.96]);
    /* drei kleine Wolken-Plattformen als Zeichen */
    COURSES.forEach((c,i)=>{const px=x-.9+i*.9,py=1.1+i*.35;m.box(null,px-.3,py,z-.18,px+.3,py+.12,z+.18,c.rgb);m.box(null,px-.22,py-.1,z-.14,px+.22,py,z+.14,[.92,.94,.97]);});
    m.box(null,x-1.4,.95,z-.03,x+1.4,1.02,z+.03,WOOD2);
  }
  HOOK.stat.push((m,w,world)=>{if(mainW())drawGate(m);});
  HOOK.solids.unshift((add,world)=>{if(!(world<6||(G.WORLDS[world]&&G.WORLDS[world].main)))return;const x=CFG.gate.x,z=CFG.gate.z;
    for(const dx of[-1.35,1.35])add(x+dx-.22,z-.22,x+dx+.22,z+.22,2.9,{pk:true});});
  const IT={id:'parkour',x:CFG.gate.x,z:CFG.gate.z+1.3,r:CFG.gate.r,txt:'Rechtsklick: Parkour-Rennen',tt:'Antippen: Parkour-Rennen',use(){openWin();}};
  HOOK.interact.push(w=>(w<6||(G.WORLDS[w]&&G.WORLDS[w].main))?[IT]:[]);

  /* ================= Anzeige im Rennen ================= */
  G.css('#pkHud{position:absolute;left:50%;top:64px;transform:translateX(-50%);z-index:30;pointer-events:auto;padding:6px 12px;display:flex;gap:12px;align-items:center;font:700 15px var(--f-body,system-ui);color:var(--paper,#fff);border-color:var(--gold,#f4c430);white-space:nowrap}'+
    '#pkHud[hidden]{display:none}#pkHud b{font:700 24px var(--f-display,system-ui);color:var(--gold,#f4c430);min-width:84px;text-align:center}#pkHud i{font-style:normal;opacity:.85;font-size:13px}'+
    '#pkHud button{min-height:36px;padding:2px 10px;font:700 12px var(--f-body,system-ui);border-radius:9px;border:2px solid rgba(255,255,255,.35);background:#7a2f2a;color:#fff;cursor:pointer}'+
    'body.touch #pkHud{top:40px;padding:3px 8px;gap:8px;font-size:12px}body.touch #pkHud b{font-size:18px;min-width:64px}body.touch #pkHud i{font-size:11px}'+
    '#pkWin .pkF{width:100%;border-collapse:collapse;font-size:13px;margin-top:4px}#pkWin .pkF td,#pkWin .pkF th{padding:3px 6px;text-align:right;border-bottom:1px solid #ffffff1a}#pkWin .pkF td:first-child,#pkWin .pkF th:first-child{text-align:left}#pkWin .pkF .top{color:#ffd84a}'+
    '#pkWin .pkNote{opacity:.75;font-size:13px;margin:6px 2px}body.touch #pkWin .row{gap:8px;padding:5px 8px}body.touch #pkWin .row button{min-width:0;padding:8px 12px;font-size:14px}');
  let hud=null,hudSig='';
  function drawHud(){
    if(!R){if(hud&&!hud.hidden)hud.hidden=true;return;}
    if(!hud){hud=G.hud('<div id="pkHud" class="plate" hidden><i id="pkName"></i><b id="pkTime"></b><i id="pkInfo"></i><button type="button" id="pkQuit">Aufgeben</button></div>');
      hud.querySelector('#pkQuit').addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();abort();});hud.addEventListener('mousedown',e=>e.stopPropagation());}
    hud.hidden=false;
    const tt=R.wait?fmtT(0):R.cnt>0?String(Math.ceil(R.cnt)):fmtT(R.t);   // im Start-Hinweis noch keine 3 zeigen
    const best=data().best[R.c.id];
    const info='Punkt '+R.c.cps.filter(i=>i<=R.cp).length+'/'+R.c.cps.length+(best?' · Bestzeit '+fmtT(best):'');
    const sig=tt+'|'+info+'|'+R.c.id;if(sig===hudSig)return;hudSig=sig;
    hud.querySelector('#pkName').textContent=R.c.name;hud.querySelector('#pkTime').textContent=tt;hud.querySelector('#pkInfo').textContent=info;
    hud.querySelector('#pkQuit').hidden=R.done;
  }

  /* ================= Fenster: Strecken und Bestzeiten ================= */
  let win=null,winOpen=false,winT=0;
  function friendsTable(){
    const d=data(),names=Object.keys(d.friends).sort((a,b)=>(d.friends[b].t||0)-(d.friends[a].t||0));
    if(!names.length)return'<div class="pkNote">Spielst du mit Freunden, siehst du hier ihre Bestzeiten.</div>';
    const rows=[{n:myName()+' (du)',b:d.best}].concat(names.map(n=>({n,b:d.friends[n].b||{}})));
    let h='<table class="pkF"><tr><th>Name</th>'+COURSES.map(c=>'<th>'+c.name+'</th>').join('')+'</tr>';
    for(const r of rows)h+='<tr><td>'+G.esc(r.n)+'</td>'+COURSES.map(c=>{const v=r.b[c.id];const top=v>0&&rows.every(o=>!(o.b[c.id]>0)||o.b[c.id]>=v);return'<td'+(top&&rows.length>1?' class="top"':'')+'>'+(v>0?fmtT(v):'-')+'</td>';}).join('')+'</tr>';
    return h+'</table>';
  }
  function listHtml(){
    const d=data(),bs=base();
    let h=G.grp('Strecken');
    for(const c of COURSES){const b=d.best[c.id],first=!d.first[c.id];
      h+=G.row(!!b,G.swt(c.col),c.name+' · '+c.lv,(b?'Deine Bestzeit: '+fmtT(b):'Noch nicht geschafft')+' · '+c.cps.length+' Kontrollpunkte · '+(first?'Erstes Mal: +'+G.fmt(Math.round(bs*c.coins))+' Münzen':'Neue Bestzeit: +'+G.fmt(Math.round(bs*c.coins/4))+' Münzen'),
        G.act('Start','pk:go:'+c.id));}
    const day=today(),left=d.day===day?Math.max(0,CFG.bestPerDay-d.dayN):CFG.bestPerDay;
    h+='<div class="pkNote">Fällst du herunter, geht es am letzten Kontrollpunkt (Fahne) weiter. Belohnungen für Bestzeiten heute noch: '+left+'.</div>';
    h+=G.grp('Bestzeiten mit Freunden')+friendsTable();
    return h;
  }
  function openWin(){
    if(G.state!=='play')return false;
    if(!mainW()){G.toast('Parkour geht nur in den Hauptwelten.');G.SND.no();return false;}
    if(R){G.toast('Du bist schon in einem Rennen.');return false;}
    if(!win){
      win=document.createElement('div');win.id='pkWin';win.className='overlay';win.hidden=true;
      win.innerHTML='<div class="panel wide"><div class="head"><h2>Parkour-Rennen</h2><button type="button" class="ghost" id="pkClose">Schließen</button></div><div class="list" id="pkList"></div></div>';
      document.body.appendChild(win);
      win.querySelector('#pkClose').addEventListener('click',()=>closeWin());
      win.addEventListener('click',e=>{const b=e.target.closest('button[data-a]');if(!b||b.disabled)return;const a=b.dataset.a.split(':');if(a[0]!=='pk')return;
        try{if(a[1]==='go')start(a[2]);}catch(err){console.error('Mod-Fehler',err);}});
    }
    win.querySelector('#pkList').innerHTML=listHtml();
    win.hidden=false;winOpen=true;winT=performance.now();G.setState('modal');
    return true;
  }
  function closeWin(){if(!winOpen)return false;winOpen=false;if(win)win.hidden=true;if(G.state==='modal')G.setState('play');return true;}
  document.addEventListener('keydown',e=>{if(!winOpen||e.repeat||performance.now()-winT<250)return;if(e.code==='Escape'||e.code==='KeyE'||e.code==='KeyF'){e.preventDefault();closeWin();}});
  HOOK.hud.push(()=>{if(winOpen&&G.state!=='modal'){winOpen=false;if(win)win.hidden=true;}});

  /* ================= Mitspieler: Bestzeiten tauschen ================= */
  const CH='pk';
  const online=()=>{const mp=SH.mp;return !!(mp&&mp.role);};
  function send(nb){if(!online())return false;try{return SH.mp.send(CH,{n:myName(),b:data().best,nb:nb||''});}catch(e){return false;}}
  function got(m){
    if(!m||typeof m!=='object')return false;const n=String(m.n||'').trim().slice(0,20);if(!n||n===myName())return false;
    const d=data(),b={};if(m.b&&typeof m.b==='object')for(const c of COURSES){const v=+m.b[c.id];if(v>0&&v<36000)b[c.id]=Math.round(v*100)/100;}
    const first=!d.friends[n];d.friends[n]={b,t:Date.now()};
    const ks=Object.keys(d.friends);if(ks.length>CFG.maxFriends){ks.sort((a,c)=>d.friends[a].t-d.friends[c].t);for(const k of ks.slice(0,ks.length-CFG.maxFriends))delete d.friends[k];}
    const c=COURSES.find(q=>q.id===m.nb);if(c&&b[c.id])G.toast(n+' hat eine neue Bestzeit auf '+c.name+': '+fmtT(b[c.id]));
    if(first)send();
    if(winOpen&&win)win.querySelector('#pkList').innerHTML=listHtml();
    return true;
  }
  G.mpChans=G.mpChans||{};G.mpChans[CH]=d=>got(d);
  let mpT=3;
  function mpTick(dt){if(!online())return;mpT-=dt;if(mpT<=0){mpT=CFG.mpEvery;send();}}

  /* ================= Menü, Rekorde, Erfolge ================= */
  const MI=SH.uiMenuItems||(SH.uiMenuItems=[]);
  MI.push({id:'parkour',label:'Parkour-Rennen',show(){return !R&&mainW();},run(){openWin();}});
  MI.push({id:'parkourQuit',label:'Rennen abbrechen',show(){return !!R;},run(){abort();}});
  const recHtml=()=>{const d=data();let h=G.grp('Parkour-Bestzeiten');
    for(const c of COURSES)h+=G.row(!!d.best[c.id],G.swt(c.col),c.name+' · '+c.lv,d.best[c.id]?'Bestzeit '+fmtT(d.best[c.id]):'Noch nicht geschafft. Start am Parkour-Tor im Lager.','');
    if(Object.keys(d.friends).length)h+=friendsTable();return h;};
  /* Rekorde stehen im Reiter „Modi“ (records.js hängt sich dort an), sonst im eigenen Reiter „Rekorde“ */
  if(G.tabExt&&!G.tabExt('rekorde',recHtml))G.tabExt('modes',recHtml);
  if(G.achDef){
    G.achDef('pkErst','Wolkenläufer','Schaffe eine Parkour-Strecke',()=>Object.keys(data().first).length>=1,1);
    G.achDef('pkAlle','Parkour-Profi','Schaffe alle drei Parkour-Strecken',()=>COURSES.every(c=>data().first[c.id]),3);
  }

  G.shared.parkour={CFG,COURSES,data,start,abort,leave,openWin,closeWin,whyStart,ground,fmtT,send,got,base,
    get active(){return R;},get winOpen(){return winOpen;},finishNow(t){if(!R)return null;R.cnt=0;R.t=t;finish();return R.res;}};
});
