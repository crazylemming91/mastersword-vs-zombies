/* Mod „minispiele“ (3.12.): drei kurze Spiele im großen Lager, mit Rekord und kleinen Münz-Belohnungen.
   Alle drei stehen am Südzaun des Lagers (z 73 bis 80), links und rechts vom Zoo-Gehege:
   Zombie-Kegeln (x 26,6 bis 28,6): 3 Würfe auf 6 Zombie-Kegel. Rollen mit E oder Schlag (Handy: gelber Hinweis oder „Schlag“).
   Merk-Spiel (Tafel bei G.LX - 14): 6 Paare finden, je weniger Züge, desto mehr Punkte.
   Zielschießen (Scheibe bei G.LX - 7,5): 6 Übungspfeile auf eine wandernde Zielscheibe, Punkte 10 / 5 / 2.
   Belohnung (Vorschlag): Münzen nach Punkten, höchstens 8 belohnte Runden am Tag für alle Spiele zusammen.
   Daten: G.data('minispiele'). Für Tests: G.shared.minispiele */
MVZ.mod('minispiele',function(G){
  'use strict';
  const {HOOK,P,M}=G,hyp=Math.hypot,SH=G.shared;

  /* ================= Stellschrauben (Vorschlag) ================= */
  const CFG={
    perDay:8,                                                     // belohnte Runden pro Tag (alle Spiele zusammen)
    coins:{ziel:10,kegeln:10,merken:8},                           // Münzen bei voller Punktzahl: so oft die Münzen eines Zombies der Welt
    hiBonus:1.5,                                                  // neuer Rekord: Münzen mal 1,5
    ziel:{mark:{x:48.5,z:73.9},board:{x:48.5,z:79.05,y:1.35},dx:7.5,   // x = G.LX - 7,5 (Lager-Streifen hinten rechts, seit dem Fußballplatz im Lager)
      swing:.85,speed:1.3,arrows:6,time:45,ring:[.22,.48,.8],pts:[10,5,2],stay:3.2},
    kegeln:{lane:{x0:26.6,z0:73.2,x1:28.6,z1:79.35},ball:{x:27.6,z:74.1},throws:3,speed:6.5,maxAng:.38,
      pins:[[27.6,77.4],[27.33,77.9],[27.87,77.9],[27.06,78.4],[27.6,78.4],[28.14,78.4]]},
    merken:{x:42,z:79.2,dx:14,pairs:6,flip:.85}                    // x = G.LX - 14, Tafel am Südzaun, schaut nach Norden
  };
  const NAMES={ziel:'Zielschießen',kegeln:'Zombie-Kegeln',merken:'Merk-Spiel'};
  const MAX={ziel:CFG.ziel.arrows*10,kegeln:CFG.kegeln.throws*6,merken:100};
  const DEF={hi:{ziel:0,kegeln:0,merken:0},plays:{ziel:0,kegeln:0,merken:0},day:'',dayN:0,strike:0,perfect:0};
  const data=()=>{const d=G.data('minispiele',DEF);for(const k of['hi','plays'])if(!d[k]||typeof d[k]!=='object')d[k]={ziel:0,kegeln:0,merken:0};return d;};
  const mainW=()=>!!G.W&&(G.S.world<6||!!G.W.main)&&!!G.W.bigLager;
  const two=n=>(n<10?'0':'')+n;
  function today(){try{const p=SH.progress;if(p&&p.today){const t=String(p.today());if(/^\d{4}-\d\d-\d\d$/.test(t))return t;}}catch(e){}const n=new Date();return n.getFullYear()+'-'+two(n.getMonth()+1)+'-'+two(n.getDate());}
  const base=()=>{const k=['N','E','M','G','T','Z'][Math.min(5,G.S.world)]||'N',t=G.ZT[k]||G.ZT.N;return Math.max(1,(t.coins||5)*(G.mgCoinMul?G.mgCoinMul():G.coinMul?G.coinMul():1));};
  function left(){const d=data();return d.day===today()?Math.max(0,CFG.perDay-d.dayN):CFG.perDay;}

  /* Ende einer Runde: Rekord, Münzen */
  function settle(game,score){
    const d=data(),hi=score>(d.hi[game]||0),old=d.hi[game]||0;
    if(hi)d.hi[game]=score;d.plays[game]=(d.plays[game]||0)+1;
    let coins=0;const day=today();if(d.day!==day){d.day=day;d.dayN=0;}
    if(score>0&&d.dayN<CFG.perDay){d.dayN++;coins=Math.max(1,Math.round(base()*CFG.coins[game]*score/MAX[game]*(hi&&old>0?CFG.hiBonus:1)));G.addCoins(coins);G.SND.coin();}
    const msg=NAMES[game]+': '+score+' Punkte.'+(hi?' Neuer Rekord!':' Rekord: '+old+'.')+(coins?' +'+G.fmt(coins)+' Münzen.':score>0?' Heute gibt es keine Münzen mehr, nur Rekorde.':'')+(SH.party&&game!=='ziel'?' Mit Freunden geht es auf der Party-Insel.':'');
    if(!SR()||SR().quick){G.banner(hi?'Neuer Rekord: '+score:score+' Punkte');G.toast(msg);}
    if(hi){G.beep(660,.1,'triangle',.05);setTimeout(()=>G.beep(990,.16,'triangle',.05),120);}
    return{score,hi,coins,old};
  }
  let last=null;      // letztes Ergebnis (Tests)
  /* Feinschliff: Start-Hinweis mit Countdown und Ergebnis-Bildschirm mit „Nochmal“ (mods/spielrahmen.js, fehlt er, geht es wie vorher) */
  const SR=()=>SH.rahmen||null;
  const INFO={
    ziel:{title:'Zielschießen',col:'#f4c430',goal:'Triff mit 6 Pfeilen die Mitte der wandernden Scheibe.',pc:'Linke Maustaste halten zum Spannen, loslassen zum Schießen.',touch:'„Schlag“ halten zum Spannen, loslassen zum Schießen.'},
    kegeln:{title:'Zombie-Kegeln',col:'#e0623a',goal:'Wirf mit 3 Würfen möglichst viele Zombie-Kegel um.',pc:'Zu den Kegeln schauen, dann E oder Klick zum Rollen.',touch:'Zu den Kegeln drehen, dann „Schlag“ zum Rollen.'},
    merken:{title:'Merk-Spiel',col:'#9c6ad8',goal:'Finde alle 6 Paare mit möglichst wenig Zügen.',pc:'Klicke zwei Karten an.',touch:'Tippe zwei Karten an.'}};
  function showRes(game,r){const R=SR();if(!R||!r)return;const d=data();
    const unit=game==='kegeln'?' Kegel':' Punkte';
    R.result({title:r.hi?'Neuer Rekord!':'Geschafft!',badge:String(r.score),score:NAMES[game]+': '+r.score+unit,
      lines:[r.hi?(r.old>0?{t:'Alter Rekord: '+r.old,rec:true}:{t:'Dein erster Rekord!',rec:true}):'Dein Rekord: '+(d.hi[game]||0)+unit,game==='merken'&&r.score>=100?'Ohne einen Fehler!':''],
      reward:r.coins?'+'+G.fmt(r.coins)+' Münzen':r.score>0&&left()<=0?'Heute gibt es keine Münzen mehr, nur Rekorde.':'',
      sound:r.hi?'win':'good',
      again:()=>{setTimeout(()=>{if(game==='ziel')startZiel();else if(game==='kegeln')startKegeln();else startMerken();},30);}});}

  /* ================= Anzeige ================= */
  G.css('#msHud{position:absolute;left:50%;top:64px;transform:translateX(-50%);z-index:30;pointer-events:auto;padding:6px 12px;display:flex;gap:12px;align-items:center;font:700 15px var(--f-body,system-ui);color:var(--paper,#fff);border-color:var(--gold,#f4c430);white-space:nowrap}'+
    '#msHud[hidden]{display:none}#msHud b{color:var(--gold,#f4c430)}#msHud button{min-height:36px;padding:2px 10px;font:700 12px var(--f-body,system-ui);border-radius:9px;border:2px solid rgba(255,255,255,.35);background:#7a2f2a;color:#fff;cursor:pointer}'+
    'body.touch #msHud{top:40px;padding:3px 8px;gap:8px;font-size:12px}'+
    '#msMem .panel{max-width:560px}#msMem .msGrid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:6px 2px}'+
    '#msMem .msCard{aspect-ratio:1.25;border-radius:10px;border:3px solid #0b0f0c;background:#2b4a33;color:#d9e8d0;font:700 26px var(--f-display,system-ui);display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;min-height:56px;text-align:center;line-height:1.1}'+
    '#msMem .msCard.up{font:700 14px var(--f-body,system-ui);color:#10140f}#msMem .msCard.ok{opacity:.55;cursor:default}#msMem .msInfo{display:flex;justify-content:space-between;font-size:15px;padding:2px 4px 6px}'+
    'body.touch #msMem .msGrid{grid-template-columns:repeat(6,1fr);gap:5px}body.touch #msMem .msCard{min-height:44px;font-size:18px}body.touch #msMem .msCard.up{font-size:11px}');
  let hud=null,hudSig='';
  function drawHud(txt){
    if(!txt){if(hud&&!hud.hidden){hud.hidden=true;hudSig='';}return;}
    if(!hud){hud=G.hud('<div id="msHud" class="plate" hidden><span id="msTxt"></span><button type="button" id="msQuit">Aufhören</button></div>');
      hud.querySelector('#msQuit').addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();stopAll();});hud.addEventListener('mousedown',e=>e.stopPropagation());}
    hud.hidden=false;if(txt===hudSig)return;hudSig=txt;hud.querySelector('#msTxt').innerHTML=txt;
  }
  const busy=()=>Z||K||memOpen||memGo;
  function why(){if(busy())return'Erst das andere Spiel fertig spielen.';if(!mainW())return'Hier gibt es keine Mini-Spiele.';
    try{const pk=SH.parkour;if(pk&&pk.active)return'Du bist gerade im Parkour-Rennen.';}catch(e){}return'';}
  function stopAll(){if(Z)endZiel(true);if(K)endKegeln(true);}
  /* Sicht (mods/cam.js): Kegeln mit Schulterblick hinter der Kugel (zielen mit Blickrichtung), Zielschießen in der Ego-Sicht mit Fokus-Modus */
  function camOff(){try{const c=SH.cam;if(c)c.reset();}catch(e){}}

  /* ================= Zielschießen ================= */
  let Z=null;   // {t,left,score,shots:[],flying}
  const ZC=CFG.ziel;
  const boardX=()=>ZC.board.x+(Z?Math.sin(Z.t*ZC.speed)*ZC.swing:0);
  /* Übungspfeile: der Kern fragt G.ARROW_X, solange das Spiel läuft, gibt es eigene Pfeile */
  const AX=G.ARROW_X;
  if(AX){const oc=AX.count,op=AX.pick;
    AX.count=()=>Z&&Z.left>0?(Z.wait?0:Z.left):(oc?oc():0);
    AX.pick=()=>{if(Z&&Z.wait)return null;if(Z&&Z.left>0)return{mul:.01,col:[1,.85,.25],home:0,ms:true,use(){Z.left--;Z.flying++;}};return op?op():null;};}
  const mpGate=(n,a,o)=>{try{const m=G.shared.mp;return !!(m&&m.gate&&m.gate(n,a,o));}catch(e){return false;}};   // 13.12.: im Mehrspieler für alle starten (mods/mp.js)
  const mpWho=id=>{try{return G.shared.mp.nameOf(id);}catch(e){return'Ein Mitspieler';}};
  {const ME=G.mpEvents=G.mpEvents||{},NM={ziel:'Zielschießen',kegeln:'Zombie-Kegeln',merken:'Merk-Spiel'},hi=(i,k)=>{if(!i.mine)G.toast(mpWho(i.from)+' startet '+NM[k]+'. Du spielst mit!');};
    ME['ms:ziel']={fn:(d,i)=>{if(!i.mine&&(Z||busy()))return;hi(i,'ziel');startZiel();}};
    ME['ms:kegeln']={fn:(d,i)=>{if(!i.mine&&(K||busy()))return;hi(i,'kegeln');
      if(!i.mine&&!why()&&hyp(P.x-KC.ball.x,P.z-KC.ball.z)>6){P.x=KC.ball.x+((i.from+G.S.level)%2?.9:-.9);P.z=KC.ball.z-1.6;P.kx=P.kz=0;P.y=Math.max(0,G.groundAt(P.x,P.z));}   // an die Kegelbahn holen
      startKegeln();}};
    ME['ms:merken']={fn:(d,i)=>{if(!i.mine&&busy())return;hi(i,'merken');startMerken();}};}
  function startZiel(){
    const w=why();if(w){G.toast(w);G.SND.no();return false;}
    if(!(G.S.bow>=0)){G.toast('Dafür brauchst du einen Bogen. Den gibt es im Shop.');G.SND.no();return false;}
    const i=G.S.hot.indexOf('bow');if(i<0){G.toast('Leg deinen Bogen in die Leiste, dann geht es los.');G.SND.no();return false;}
    if(mpGate('ms:ziel',[]))return false;
    G.S.sel=i;G.resetSig();
    Z={t:0,left:ZC.arrows,flying:0,score:0,hits:[],seen:new WeakSet(),wait:!!SR()};
    P.x=ZC.mark.x;P.z=ZC.mark.z;P.yaw=Math.PI;P.pitch=0;P.kx=P.kz=0;
    try{const c=SH.cam;if(c)c.focus(true,{owner:'minispiele',alive:()=>!!Z});}catch(e){}
    const zz=Z;if(SR())SR().intro(Object.assign({id:'ziel',alive:()=>Z===zz,onCancel:()=>{if(Z===zz)Z.wait=false;},go:()=>{if(Z===zz)Z.wait=false;}},INFO.ziel));
    else G.toast(G.touch?'Halte „Schlag“, um den Bogen zu spannen. Triff die Mitte!':'Halte die linke Maustaste, um den Bogen zu spannen. Triff die Mitte!');
    G.beep(520,.08,'triangle',.05);return true;
  }
  function endZiel(quit){if(!Z)return null;camOff();const s=Z.score;Z=null;drawHud('');if(SR())SR().cancel();if(quit&&s===0){G.toast('Zielschießen beendet.');return null;}last=settle('ziel',s);showRes('ziel',last);return last;}
  function scoreHit(dx,dy){const r=Math.max(Math.abs(dx),Math.abs(dy));for(let i=0;i<ZC.ring.length;i++)if(r<=ZC.ring[i])return ZC.pts[i];return 0;}
  function zielHit(x,y){
    const dx=x-boardX(),dy=y-ZC.board.y,p=scoreHit(dx,dy);Z.score+=p;Z.hits.push([dx,dy,p]);
    G.floatText(x,y+.3,ZC.board.z-.2,p?'+'+p:'daneben',p?'gain':'dmg');if(SR())SR().pop(p?'+'+p:'daneben',p===10?'gold':p?'good':'bad',true);
    if(p){G.beep(p===10?1200:p===5?900:650,.1,'triangle',.05);G.puff(x,y,ZC.board.z-.1,[1,.9,.4],p===10?14:6);}else G.noise(.06,.08,800);
  }
  function updZiel(dt){
    if(Z.wait){P.x=ZC.mark.x;P.z=ZC.mark.z;drawHud(NAMES.ziel+' · Pfeile <b>'+Z.left+'</b> · Gleich geht es los');return;}
    Z.t+=dt;
    const bz=ZC.board.z,sh=MVZ.shots||[];
    for(const a of sh){if(Z.seen.has(a)||!(a.vz>0)||a.life<=0)continue;
      const tt=(bz-a.z)/a.vz;if(tt<0){Z.seen.add(a);continue;}
      if(tt<=.06){Z.seen.add(a);const x=a.x+a.vx*tt,y=a.y+a.vy*tt-10*tt*tt;
        if(Math.abs(x-boardX())<1.2&&y>ZC.board.y-1.2&&y<ZC.board.y+1.2){a.life=0;zielHit(x,y);}}}
    Z.flying=sh.filter(a=>a.life>0&&a.col&&a.col[0]===1&&a.col[1]===.85).length;
    if(hyp(P.x-ZC.mark.x,P.z-ZC.mark.z)>ZC.stay){G.toast('Du bist von der Markierung weggegangen.');endZiel(false);return;}
    const rest=Math.max(0,ZC.time-Z.t);
    if((Z.left<=0&&Z.flying===0&&Z.t>.3)||rest<=0){endZiel(false);return;}
    drawHud(NAMES.ziel+' · Pfeile <b>'+Z.left+'</b> · Punkte <b>'+Z.score+'</b> · '+Math.ceil(rest)+' s');
  }

  /* ================= Zombie-Kegeln ================= */
  let K=null;   // {n,score,ball:{x,z,vx,vz,roll},pins:[{x,z,vx,vz,down,tilt}],settle}
  const KC=CFG.kegeln,L=KC.lane;
  const newPins=()=>KC.pins.map(p=>({x:p[0],z:p[1],vx:0,vz:0,down:false,tilt:0,yaw:Math.PI}));
  function startKegeln(){const w=why();if(w){G.toast(w);G.SND.no();return false;}
    if(mpGate('ms:kegeln',[]))return false;   // falsch: roll() wartet, bis das Spiel bei allen begonnen hat
    K={n:0,score:0,ball:{x:KC.ball.x,z:KC.ball.z,vx:0,vz:0,roll:false},pins:newPins(),settle:0,throwPins:0,strikes:0,wait:!!SR()};
    const kk=K;if(SR())SR().intro(Object.assign({id:'kegeln',freeze:false,alive:()=>K===kk,onCancel:()=>{if(K===kk)K.wait=false;},go:()=>{if(K===kk)K.wait=false;}},INFO.kegeln));
    else G.toast('Schau zu den Kegeln und roll die Kugel: E oder Schlag. Drei Würfe.');
    try{const c=SH.cam;if(c)c.chase({dist:4.6,pitch:.55,side:.9,owner:'minispiele',keepHp:true,alive:()=>!!K});}catch(e){}
    return true;}
  function roll(){
    if(!K&&!startKegeln())return false;
    const b=K.ball;if(b.roll||K.settle>0||K.wait)return false;
    if(hyp(P.x-b.x,P.z-b.z)>2.6){G.toast('Geh näher an die Kugel.');return false;}
    let dx=Math.sin(P.yaw),dz=-Math.cos(P.yaw);
    if(dz<.2){dx=0;dz=1;}
    let ang=Math.atan2(dx,dz);ang=G.clamp(ang,-KC.maxAng,KC.maxAng);
    b.vx=Math.sin(ang)*KC.speed;b.vz=Math.cos(ang)*KC.speed;b.roll=true;K.n++;
    G.noise(.25,.12,300);G.beep(110,.25,'triangle',.04,40);P.swing=.0001;
    return true;
  }
  function endKegeln(quit){if(!K)return null;camOff();const s=K.score;K=null;drawHud('');if(SR())SR().cancel();if(quit&&s===0){G.toast('Kegeln beendet.');return null;}last=settle('kegeln',s);showRes('kegeln',last);return last;}
  function updKegeln(dt){
    const b=K.ball,R=.26,PR=.2;
    if(b.roll){
      b.x+=b.vx*dt;b.z+=b.vz*dt;const f=Math.exp(-.22*dt);b.vx*=f;b.vz*=f;
      if(b.x<L.x0+R){b.x=L.x0+R;b.vx=Math.abs(b.vx)*.3;}if(b.x>L.x1-R){b.x=L.x1-R;b.vx=-Math.abs(b.vx)*.3;}
      for(const p of K.pins){const d=hyp(p.x-b.x,p.z-b.z);if(d<R+PR&&d>1e-4){const nx=(p.x-b.x)/d,nz=(p.z-b.z)/d,sp=hyp(b.vx,b.vz);
        if(!p.down){p.down=true;G.noise(.12,.18,1400);G.beep(300+Math.random()*200,.06,'square',.03);}
        p.vx+=nx*sp*.75+b.vx*.25;p.vz+=nz*sp*.75+b.vz*.25;b.vx*=.86;b.vz*=.86;p.x=b.x+nx*(R+PR);p.z=b.z+nz*(R+PR);}}
      if(b.z>L.z1-R||hyp(b.vx,b.vz)<.3){b.roll=false;K.settle=1.6;b.vx=b.vz=0;}
    }
    for(const p of K.pins){
      if(!p.down)continue;
      p.tilt=Math.min(1.45,p.tilt+dt*7);
      p.x+=p.vx*dt;p.z+=p.vz*dt;const f=Math.exp(-2.4*dt);p.vx*=f;p.vz*=f;
      p.x=G.clamp(p.x,L.x0+.15,L.x1-.15);p.z=G.clamp(p.z,L.z0+.15,L.z1-.12);
      if(hyp(p.vx,p.vz)>.4)p.yaw=Math.atan2(p.vx,p.vz);
      for(const q of K.pins){if(q===p||q.down)continue;const d=hyp(q.x-p.x,q.z-p.z);if(d<PR*2.2&&hyp(p.vx,p.vz)>.35){q.down=true;q.vx=p.vx*.7;q.vz=p.vz*.7;G.noise(.1,.14,1600);}}
    }
    if(K.settle>0){K.settle-=dt;if(K.settle<=0){
      const n=K.pins.filter(p=>p.down).length;K.score+=n;if(SR())SR().pop(n?'+'+n:'0',n===6?'gold':n?'good':'bad',n===6);
      if(n===6){K.strikes++;data().strike++;G.banner('Alle sechs!');G.beep(880,.12,'triangle',.05);setTimeout(()=>G.beep(1320,.2,'triangle',.05),120);}
      else G.floatText(27.6,1.4,78,n+(n===1?' Kegel':' Kegel'),'gain');
      if(K.n>=KC.throws){endKegeln(false);return;}
      K.pins=newPins();K.ball={x:KC.ball.x,z:KC.ball.z,vx:0,vz:0,roll:false};
    }}
    if(hyp(P.x-KC.ball.x,P.z-KC.ball.z)>14){G.toast('Du bist von der Kegelbahn weggegangen.');endKegeln(false);return;}
    if(K.wait){drawHud(NAMES.kegeln+' · Gleich geht es los');return;}
    drawHud(NAMES.kegeln+' · Wurf <b>'+Math.min(KC.throws,K.n+(K.ball.roll||K.settle>0?0:1))+'</b> von '+KC.throws+' · Kegel <b>'+K.score+'</b>');
  }
  HOOK.attack.push(()=>{
    if(!mainW()||Z)return;const bx=K?K.ball.x:KC.ball.x,bz=K?K.ball.z:KC.ball.z,d=hyp(P.x-bx,P.z-bz);
    if(d>1.9)return;const fx=Math.sin(P.yaw),fz=-Math.cos(P.yaw);if(((bx-P.x)*fx+(bz-P.z)*fz)/(d||1)<.4)return;
    if(K&&(K.ball.roll||K.settle>0))return;
    roll();
  });

  /* ================= Merk-Spiel ================= */
  const MC=CFG.merken;
  const CARDS=[['Normalo','#58b368'],['Neid','#e0d23a'],['Mannfred','#e0623a'],['Geist','#c8d8ff'],['Riese','#9c6ad8'],['Boss','#d8344a'],['Kevin','#5ab4f0'],['Drache','#3ad0a0']];
  let mem=null,memOpen=false,memEl=null,memT=0,memGo=false;
  function startMerken(direct){
    const w=why();if(w){G.toast(w);G.SND.no();return false;}
    if(direct!==true&&mpGate('ms:merken',[]))return false;
    if(G.state!=='play')return false;
    if(SR()&&!SR().quick&&direct!==true){memGo=true;const R=SR();R.intro(Object.assign({id:'merken',alive:()=>memGo,onCancel:()=>{memGo=false;},go:()=>{if(!memGo)return;memGo=false;if(G.state==='play')startMerken(true);}},INFO.merken));return true;}
    memGo=false;
    try{const c=SH.cam;if(c)c.focus(true,{owner:'minispiele',noCross:true,alive:()=>memOpen});}catch(e){}
    const pick=CARDS.slice().sort(()=>Math.random()-.5).slice(0,MC.pairs),deck=[];
    pick.forEach((c,i)=>{deck.push(i);deck.push(i);});
    for(let i=deck.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));const t=deck[i];deck[i]=deck[j];deck[j]=t;}
    mem={pick,deck,up:[],ok:new Set(),moves:0,lock:0};
    if(!memEl){memEl=document.createElement('div');memEl.id='msMem';memEl.className='overlay';memEl.hidden=true;
      memEl.innerHTML='<div class="panel"><div class="head"><h2>Merk-Spiel</h2><button type="button" class="ghost" id="msClose">Aufhören</button></div><div class="msInfo"><span id="msMoves"></span><span id="msHi"></span></div><div class="msGrid" id="msGrid"></div>'+(SH.party?'<div style="opacity:.7;font-size:12.5px;margin-top:4px">Zu zweit, zu dritt oder zu viert: Hirn-Memory auf der Party-Insel (Party-Tor im Lager).</div>':'')+'</div>';
      document.body.appendChild(memEl);
      memEl.querySelector('#msClose').addEventListener('click',()=>closeMem(true));
      memEl.addEventListener('click',e=>{const b=e.target.closest('button[data-c]');if(!b)return;try{flip(+b.dataset.c);}catch(err){console.error('Mod-Fehler',err);}});}
    drawMem();memEl.hidden=false;memOpen=true;memT=performance.now();G.setState('modal');
    return true;
  }
  function drawMem(){
    if(!memEl||!mem)return;
    memEl.querySelector('#msGrid').innerHTML=mem.deck.map((c,i)=>{const up=mem.up.includes(i)||mem.ok.has(i),cd=mem.pick[c];
      return'<button type="button" class="msCard'+(up?' up':'')+(mem.ok.has(i)?' ok':'')+'" data-c="'+i+'"'+(up?' style="background:'+cd[1]+'"':'')+'>'+(up?cd[0]:'?')+'</button>';}).join('');
    memEl.querySelector('#msMoves').textContent='Züge: '+mem.moves+' · Paare: '+mem.ok.size/2+' von '+MC.pairs;
    memEl.querySelector('#msHi').textContent='Rekord: '+(data().hi.merken||0)+' Punkte';
  }
  function flip(i){
    if(!mem||mem.lock>0||mem.ok.has(i)||mem.up.includes(i)||i<0||i>=mem.deck.length)return false;
    mem.up.push(i);G.beep(700,.04,'triangle',.03);
    if(mem.up.length===2){mem.moves++;const[a,b]=mem.up;
      if(mem.deck[a]===mem.deck[b]){mem.ok.add(a);mem.ok.add(b);mem.up=[];G.beep(990,.1,'triangle',.05);if(SR())SR().pop('Paar!','good',true);
        if(mem.ok.size===mem.deck.length){drawMem();const score=Math.max(10,100-8*(mem.moves-MC.pairs));if(mem.moves===MC.pairs)data().perfect++;setTimeout(()=>closeMem(false,score),500);return true;}}
      else{mem.lock=MC.flip;setTimeout(()=>{if(mem){mem.up=[];mem.lock=0;drawMem();}},MC.flip*1000);}}
    drawMem();return true;
  }
  function closeMem(quit,score){
    if(!memOpen)return null;memOpen=false;if(memEl)memEl.hidden=true;mem=null;camOff();
    if(G.state==='modal')G.setState('play');
    if(quit){G.toast('Merk-Spiel beendet.');return null;}
    last=settle('merken',score);showRes('merken',last);return last;
  }
  document.addEventListener('keydown',e=>{if(!memOpen||e.repeat||performance.now()-memT<250)return;if(e.code==='Escape'){e.preventDefault();closeMem(true);}});

  /* ================= Plätze, Hindernisse, Hinweise ================= */
  /* Plätze hängen vom Ostrand des Lagers ab (G.LX) */
  function spots(){const lx=G.LX||56;ZC.mark.x=ZC.board.x=lx-ZC.dx;MC.x=lx-MC.dx;IT.ziel.x=ZC.mark.x;IT.merken.x=MC.x;IT.merken.z=MC.z-1.2;}
  HOOK.solids.unshift((add,world)=>{
    if(!(world<6||(G.WORLDS[world]&&G.WORLDS[world].main)))return;
    spots();
    const b=ZC.board;for(const dx of[-1.85,1.85])add(b.x+dx-.12,b.z-.12,b.x+dx+.12,b.z+.12,2.4,{ms:true});    // Pfosten der Zielscheibe
    add(L.x0,L.z0,L.x1,L.z1,.4,{zOnly:true,ms:true});                                                      // Kegelbahn freihalten
    add(MC.x-1.05,MC.z-.15,MC.x+1.05,MC.z+.15,2.3,{opaque:true,ms:true});                                    // Tafel
  });
  const IT={
    ziel:{id:'ms-ziel',x:ZC.mark.x,z:ZC.mark.z,r:2.2,txt:'',tt:'',use(){if(!Z)startZiel();}},
    kegeln:{id:'ms-kegeln',x:KC.ball.x,z:KC.ball.z-.4,r:2.4,txt:'',tt:'',use(){if(!K)startKegeln();roll();}},
    merken:{id:'ms-merken',x:MC.x,z:MC.z-1.2,r:2.4,txt:'',tt:'',use(){startMerken();}}};
  function texts(){const d=data();
    const set=(it,t)=>{it.txt='Rechtsklick: '+t;it.tt='Antippen: '+t;};
    set(IT.ziel,Z?'Zielschießen läuft':'Zielschießen (Rekord '+(d.hi.ziel||0)+')');
    set(IT.kegeln,K?'Kugel rollen':'Zombie-Kegeln (Rekord '+(d.hi.kegeln||0)+')');
    set(IT.merken,'Merk-Spiel (Rekord '+(d.hi.merken||0)+')');
    if(K){IT.kegeln.x=K.ball.x;IT.kegeln.z=K.ball.z-.4;}else{IT.kegeln.x=KC.ball.x;IT.kegeln.z=KC.ball.z-.4;}
  }
  texts();
  HOOK.interact.push(w=>(w<6||(G.WORLDS[w]&&G.WORLDS[w].main))?[IT.ziel,IT.kegeln,IT.merken]:[]);

  HOOK.update.push(dt=>{
    if(!Z&&!K){texts();return;}
    if(!mainW()){Z=null;K=null;drawHud('');return;}
    if(Z)updZiel(dt);
    if(K)updKegeln(dt);
    texts();
  });
  HOOK.death.push(()=>{Z=null;K=null;drawHud('');});
  HOOK.world.push(()=>{Z=null;K=null;drawHud('');});

  /* ================= Zeichnen ================= */
  const WOOD=G.hex('#8a5a2c'),WOOD2=G.hex('#6b4526'),LANE=G.hex('#c99a5b'),LANE2=G.hex('#b8894c');
  function drawStatic(m){
    /* Zielscheiben-Gestell */
    const b=ZC.board;
    for(const dx of[-1.85,1.85])m.box(null,b.x+dx-.1,0,b.z-.1,b.x+dx+.1,2.4,b.z+.1,WOOD2);
    m.box(null,b.x-1.95,2.25,b.z-.1,b.x+1.95,2.45,b.z+.1,WOOD);m.box(null,b.x-1.85,.12,b.z-.06,b.x+1.85,.22,b.z+.06,WOOD);
    /* Strohballen hinter der Scheibe */
    m.box(null,b.x-1.7,0,b.z+.12,b.x+1.7,2.1,b.z+.35,[.86,.74,.36]);
    /* Markierung zum Schießen */
    const k=ZC.mark;m.box(null,k.x-.6,0,k.z-.06,k.x+.6,.03,k.z+.06,[.95,.95,.95]);m.box(null,k.x-.06,0,k.z-.6,k.x+.06,.03,k.z+.6,[.95,.95,.95]);
    /* Kegelbahn */
    m.box(null,L.x0,0,L.z0,L.x1,.04,L.z1,LANE);
    for(let x=L.x0+.25;x<L.x1-.1;x+=.5)m.box(null,x,.04,L.z0,x+.02,.045,L.z1,LANE2);
    m.box(null,L.x0-.1,0,L.z0,L.x0,.18,L.z1,WOOD2);m.box(null,L.x1,0,L.z0,L.x1+.1,.18,L.z1,WOOD2);m.box(null,L.x0-.1,0,L.z1,L.x1+.1,.5,L.z1+.1,WOOD2);
    for(const p of KC.pins)m.box(null,p[0]-.1,.04,p[1]-.1,p[0]+.1,.05,p[1]+.1,[.95,.95,.95]);
    m.box(null,KC.ball.x-.15,.04,KC.ball.z-.15,KC.ball.x+.15,.05,KC.ball.z+.15,[.9,.3,.25]);
    /* Merk-Tafel (schaut nach Norden ins Lager); gezeichnet im eigenen Raum, Vorderseite bei -x */
    const T=M.mul(M.tr(MC.x,0,MC.z),M.ry(-Math.PI/2)),m0=m,mm={box:(n,a,b,c,d,e,f,col,al,t)=>m0.box(T,a,b,c,d,e,f,col,al,t)},x=0,z=0;m=mm;
    for(const dz of[-1,1])m.box(null,x-.06,0,z+dz-.06,x+.06,2.3,z+dz+.06,WOOD2);
    m.box(null,x-.1,.85,z-1.05,x+.12,2.2,z+1.05,WOOD);m.box(null,x-.13,.92,z-.97,x-.08,2.13,z+.97,[.16,.3,.22]);
    const cols=[[.35,.7,.4],[.88,.82,.23],[.88,.38,.23],[.78,.85,1],[.61,.42,.85],[.85,.2,.29]];
    for(let i=0;i<12;i++){const c=i%4,r=Math.floor(i/4),cz=z-.75+c*.5,cy=1.82-r*.36,up=i===2||i===7;m.box(null,x-.15,cy-.13,cz-.17,x-.12,cy+.13,cz+.17,up?cols[(i*7)%6]:[.92,.92,.86]);}
    m.box(null,x-.2,.85,z-1,x-.05,.9,z+1,WOOD2);
  }
  HOOK.stat.push((m,w,world)=>{if(mainW())drawStatic(m);});
  function drawTarget(m){
    const b=ZC.board,x=boardX(),y=b.y,z=b.z-.02;
    const rings=[[.8,[.95,.95,.92]],[.64,[.2,.2,.22]],[.48,[.85,.18,.15]],[.34,[.95,.95,.92]],[.22,[.98,.8,.15]],[.08,[.85,.18,.15]]];
    m.box(null,x-.84,y-.84,z,x+.84,y+.84,z+.08,WOOD);
    rings.forEach((r,i)=>m.box(null,x-r[0],y-r[0],z-.01-i*.005,x+r[0],y+r[0],z,r[1]));
    m.box(null,x-.04,y+.84,z+.02,x+.04,2.25,z+.06,[.4,.4,.42]);                 // Schiene oben
    if(Z)for(const h of Z.hits)if(h[2])m.box(null,x+h[0]-.03,y+h[1]-.03,z-.35,x+h[0]+.03,y+h[1]+.03,z,[1,.85,.25]);
  }
  function drawPin(m,p){
    const B=M.mul(M.mul(M.tr(p.x,.05,p.z),M.ry(p.yaw)),M.rx(p.tilt));
    m.box(B,-.1,0,-.07,-.02,.22,.07,[.2,.3,.55]);m.box(B,.02,0,-.07,.1,.22,.07,[.2,.3,.55]);
    m.box(B,-.12,.22,-.08,.12,.5,.08,[.35,.55,.75]);
    m.box(B,-.1,.5,-.1,.1,.7,.1,[.45,.72,.4]);
    m.box(B,-.06,.6,.1,-.02,.64,.11,[.1,.1,.1]);m.box(B,.02,.6,.1,.06,.64,.11,[.1,.1,.1]);
    m.box(B,-.16,.4,-.03,-.12,.46,.18,[.45,.72,.4]);m.box(B,.12,.4,-.03,.16,.46,.18,[.45,.72,.4]);
  }
  function drawBall(m,x,z){const r=.26,c=[.85,.32,.18],c2=[.62,.2,.1];
    m.box(null,x-r,0,z-r*.7,x+r,r*2,z+r*.7,c);m.box(null,x-r*.7,0,z-r,x+r*.7,r*2,z+r,c);m.box(null,x-r*.7,-.0,z-r*.7,x+r*.7,r*2+.04,z+r*.7,c);
    m.box(null,x-.03,r*2+.04,z-.03,x+.03,r*2+.12,z+.03,[.3,.5,.2]);m.box(null,x-.18,r*1.2,z-r-.01,x-.08,r*1.4,z-r,c2);m.box(null,x+.08,r*1.2,z-r-.01,x+.18,r*1.4,z-r,c2);}
  HOOK.render.push(dyn=>{
    if(!mainW()||Math.abs(P.x-28)>60||Math.abs(P.z-70)>60)return;
    drawTarget(dyn);
    const pins=K?K.pins:IDLE;for(const p of pins)drawPin(dyn,p);
    const b=K?K.ball:KC.ball;drawBall(dyn,b.x,b.z);
  });
  const IDLE=newPins();

  /* ================= Rekorde ================= */
  const recHtml=()=>{const d=data();let h=G.grp('Mini-Spiele im Lager');
    const where={ziel:'Zielscheibe am Südzaun, rechts vom Zoo',kegeln:'Kegelbahn am Südzaun, links vom Zoo',merken:'Tafel am Südzaun, rechts vom Zoo'};
    for(const g of['ziel','kegeln','merken'])h+=G.row(d.hi[g]>0,G.swt(g==='ziel'?'#e0623a':g==='kegeln'?'#c99a5b':'#2b4a33'),NAMES[g]+' · Rekord '+(d.hi[g]||0)+' von '+MAX[g],where[g]+' · gespielt: '+(d.plays[g]||0),'');
    h+='<div style="opacity:.75;font-size:13px;margin:4px 2px">Belohnte Runden heute noch: '+left()+' von '+CFG.perDay+'.'+(SH.party?' Kegeln und Merken gibt es auch für 2 bis 4 Spieler auf der Party-Insel (Kürbis-Kegeln, Hirn-Memory).':'')+'</div>';return h;};
  /* Rekorde stehen im Reiter „Modi“ (records.js hängt sich dort an), sonst im eigenen Reiter „Rekorde“ */
  if(G.tabExt&&!G.tabExt('rekorde',recHtml))G.tabExt('modes',recHtml);
  if(G.achDef){
    G.achDef('msStrike','Kegelkönig','Wirf beim Zombie-Kegeln alle sechs auf einmal um',()=>data().strike>0,2);
    G.achDef('msMerk','Gutes Gedächtnis','Schaffe das Merk-Spiel ohne Fehler',()=>data().perfect>0,3);
    G.achDef('msZiel','Meisterschütze','Hol beim Zielschießen 40 Punkte',()=>(data().hi.ziel||0)>=40,2);
  }

  G.shared.minispiele={CFG,MAX,data,settle,left,CARDS,drawPin,drawBall,   // CARDS, drawPin, drawBall nutzt auch mods/party1.js
    startZiel,endZiel,startKegeln,roll,endKegeln,startMerken,flip,closeMem,
    get ziel(){return Z;},get kegeln(){return K;},get mem(){return mem;},get memOpen(){return memOpen;},get last(){return last;},boardX,scoreHit};
});
