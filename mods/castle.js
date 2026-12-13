/* Welt 9: Schloss Berzom, das große Finale.
   Ablauf in Abschnitten (gespeichert in G.data('castle').stage):
   0 Burgmauer: drei Zombie-Wellen kommen aus dem Burgtor und springen von der Mauer, dann das Burgtor kaputt schlagen.
   1 Burghof:   vier Spawner im Hof zerstören, zwei Wellen kommen aus dem Thronsaal.
   2 Türme:     auf jedem der vier Türme wartet ein Bruder als Wache (Matschmelone, Rumpelrübe, Brutzelbart, Nebelnase).
   3 Thronsaal: Endboss König Kohlrabius (Name ist ein Platzhalter) mit drei Phasen.
   4 Frieden:   die Prinzessin ist frei, man kann sie im Thronsaal besuchen und die Burg noch einmal stürmen.
   Regeln stehen in MODS.md. Für Tests und andere Mods: G.shared.castle */
MVZ.mod('castle',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const err=e=>console.error('Mod-Fehler',e);
  const rnd=(a,b)=>a+Math.random()*(b-a),hyp=Math.hypot;

  /* ================= Werte (alles Vorschlag) ================= */
  const LV=320,MAXZ=40,REPLAY=.5;
  const WX=G.WX,TW=Math.round(G.WX/G.TILE);                           // Kartenbreite: das Schloss wächst mit, Thronsaal und Tor bleiben bei x 42
  const BOSS_NAME='König Kohlrabius';                                   // Platzhalter, bis der Sohn einen Namen nennt
  const WAVES_WALL=[8,12,16],WAVES_HOF=[10,14],BIG_P=[.15,.25,.35];
  const ZK={CW:{hpK:4,hpMin:20000,dmgF:.05,dmgMin:150,xpF:.04,coins:300},CB:{hpK:10,hpMin:60000,dmgF:.09,dmgMin:300,xpF:.1,coins:900}};
  const GATE={x0:40,x1:44,z0:45,z1:46.6,hpK:25,hpMin:200000};
  const HALL={x0:29,x1:55,z0:3,z1:21};
  const DOOR={x0:40,x1:44,z0:21,z1:22};
  const CAGE={x:32.5,z:5.2,y:3.2};
  const FREE_POS={x:35.5,z:9.5};
  const GUARD={hpK:50,hpMin:300000,dmgF:.18,dmgMin:300,tdmgF:.22,tdmgMin:400,xpF:1,coins:20000,pass:15,ws:2,rs:2};
  const KING={size:4,speed:1.7,hpK:180,hpMin:2000000,dmgF:.25,tdmgF:.3,xpF:1,xpBonus:5,coins:250000,heaps:5,ws:5,rs:5,pass:60,body:1.3};
  const REW={wall:{xpF:1,coins:30000,pass:20},hof:{xpF:1.5,coins:40000,pass:20}};
  const RING={speed:7,w:.6};
  const TOWERS=[
    {name:'Melonenturm',bro:'Matschmelone',look:'BR1',trick:'stomp',x0:8,x1:16,z0:4,z1:12,foot:{x:20.6,z:10},flag:[.36,.7,.28],size:1.7,
     intro:'Er stampft Wellen in den Boden. Spring drüber!'},
    {name:'Rübenturm',bro:'Rumpelrübe',look:'BR3',trick:'charge',x0:WX-16,x1:WX-8,z0:4,z1:12,foot:{x:WX-20.6,z:10},flag:[.6,.25,.56],size:1.9,
     intro:'Er rennt auf der roten Bahn los. Geh zur Seite!'},
    {name:'Glutturm',bro:'Brutzelbart',look:'BR4',trick:'lines',x0:8,x1:16,z0:28,z1:36,foot:{x:20.6,z:30},flag:[.95,.5,.1],size:2,
     intro:'Wo es leuchtet, kommt gleich Feuer. Geh weg!'},
    {name:'Nebelturm',bro:'Nebelnase',look:'BR5',trick:'blink',x0:WX-16,x1:WX-8,z0:28,z1:36,foot:{x:WX-20.6,z:30},flag:[.55,.4,.85],size:1.8,
     intro:'Er taucht ab und springt im lila Kreis heraus. Geh raus!'}];
  const HOF_SP=[[6,6],[14,6],[7.5,9],[12.5,9]];
  for(let tx=20.5,i=0;tx<=TW-9;tx+=5.5,i++)HOF_SP.push([tx,9.75]);   // breite Karte: mehr Spawner im Hof vor dem Palast (Vorschlag, 6.12.: der Palast steht jetzt bei x 60 bis 162, z 3 bis 37)

  /* ================= Welt ================= */
  /* Karte wird aus der Breite gebaut (21 oder 48 Kacheln): Türme in den vier Ecken des Hofs, Wassergraben mit Brücke bei Kachel 10 */
  const row=f=>{let r='';for(let x=0;x<TW;x++)r+=f(x);return r;};
  const tower=(ramp)=>row(x=>x===2||x===3||x===TW-4||x===TW-3?'H':ramp&&x===4?'<':ramp&&x===TW-5?'>':'G');
  const MAP=[];
  for(let z=0;z<20;z++)MAP.push(z===1||z===8?tower(false):z===2||z===7?tower(true):z===12?row(x=>x===10?'G':'W'):z>=13?row(x=>x<7?'S':'G'):row(()=>'G'));
  function need(){
    try{
      const sw=G.shared.swamp;
      if(sw)return sw.won?'':'erst die Sumpfhexe in Welt 8 besiegen';
      const b=G.shared.brothers;
      if(b&&b.list&&!b.list.every(x=>x.kills>0))return 'erst alle vier Brüder besiegen';
    }catch(e){}
    return '';
  }
  const idx=G.WORLDS.push({name:'Welt 9',label:'9',main:true,ext:false,lv:LV,col:'#b03a2e',need,mapPrice:0,walls:false,noReset:true,castle:true,lagerW:40,   /* Lager bleibt hier 40 breit: die Brücke über den Burggraben liegt bei x 40 bis 44 */
    
    spawn:{x:36,z:72,yaw:0},
    hint:'Schloss Berzom! Erst die Burgmauer stürmen, dann Hof, Türme, Palast und Thronsaal. Befreie die Prinzessin!',
    map:MAP,spawners:HOF_SP.map(s=>[s[0],s[1],'CW']),trees:[[60,62],[76,70],[52,76],[70,58],[100,62],[124,74],[150,60],[176,70],[112,56],[160,76]].filter(t=>t[0]<WX-6),portals:[{x:40,z:77,ax:'x'}]})-1;
  const here=()=>G.S.world===idx;

  /* ================= Daten ================= */
  const DEF={stage:0,visited:false,wavesDone:false,wallDone:false,towersEver:false,won:false,wins:0,letter:false,crown:false,wear:true,met:false};
  /* Mehrspieler (13.12., Fehlerbericht des Vaters): Ist der Gastgeber auch im Schloss, gilt SEIN Abschnitt (stage, Wellen, Türme) für alle.
     Der Gast sieht dann den Stand des Gastgebers (NV), sein eigener Spielstand bleibt darunter und wächst mit (Belohnungen bekommt jeder selbst). */
  let NV=null,VP=null,VR=null;
  const CH='cst';
  const mpo=()=>G.shared.mp;
  const role=()=>{try{const m=mpo();return m&&m.role||null;}catch(e){return null;}};
  const netOn=()=>here()&&!!(G.NET&&G.NET.guest);
  const leadOn=()=>here()&&role()==='host'&&!!(G.NET&&G.NET.remotes&&G.NET.remotes.length);
  function send(d,latest){try{const m=mpo();if(m&&m.role&&m.send)m.send(CH,d,latest?{latest:true}:undefined);}catch(e){}}
  const bodies=()=>{const a=[P];try{for(const r of G.NET.remotes||[])if(r&&r.alive!==false)a.push(r);}catch(e){}return a;};
  const anyBody=fn=>bodies().some(b=>fn(b));
  function data(){
    const d=realData();if(!(NV&&netOn()))return d;
    if(VR!==d){VR=d;VP=new Proxy(d,{get(t,k){return k in NV?NV[k]:t[k];},set(t,k,v){if(k in NV)NV[k]=v;else t[k]=v;return true;}});}
    return VP;
  }
  function realData(){
    /* G.data legt bei jedem Aufruf ein neues Objekt an; darum nur beim ersten Mal, danach dasselbe Objekt weiterbenutzen */
    const S=G.S;let d=S.mods&&S.mods.castle;
    if(!d||typeof d!=='object')d=G.data('castle',DEF);
    for(const k in DEF)if(d[k]===undefined)d[k]=DEF[k];
    if(!Array.isArray(d.towers)||d.towers.length!==4)d.towers=[0,0,0,0];
    if(!(d.stage>=0&&d.stage<=4))d.stage=0;
    return d;
  }
  const mul=()=>data().wins>0?REPLAY:1;
  /* Palast (mods/palast.js, 6.12.): das große Saaltor geht erst auf, wenn alle Palast-Räume geschafft sind. Ohne den Mod wie früher */
  const pal=()=>G.shared.palast||null;
  function palOk(){try{const p=pal();return !p||p.throneOpen();}catch(e){return true;}}
  function doorOpen(){const d=data();return d.stage>=4||d.stage>=3&&palOk();}

  /* ================= Zombie-Typen ================= */
  const K=[.04,.04,.05],WH=[.96,.96,.9],GOLD=[1,.8,.2],IRON=[.58,.6,.66];
  const fx=fn=>(mesh,b,s,al)=>{const bx=(x0,y0,z0,x1,y1,z1,c)=>mesh.box(b,x0*s,y0*s,z0*s,x1*s,y1*s,z1*s,c,al);
    const sym=(x0,y0,z0,x1,y1,z1,c)=>{bx(x0,y0,z0,x1,y1,z1,c);bx(-x1,y0,z0,-x0,y1,z1,c);};try{fn(bx,sym);}catch(e){}};
  G.ZT.CW={k:'CW',name:'Burgwache',hp:20000,dmg:150,roll:3,coins:300,xp:2000,speed:2.6};
  G.ZCOLS.CW={leg:[.3,.3,.34],arm:[.38,.64,.28],body:[.44,.46,.5],head:[.42,.7,.3]};
  G.ZFACES.CW=fx((bx,sym)=>{
    bx(-.29,1.88,-.29,.29,2.06,.29,IRON);bx(-.04,1.66,.26,.04,1.88,.3,IRON);sym(.22,1.6,-.29,.29,1.88,.2,IRON);   // Helm mit Nasenschutz
    sym(.08,1.72,.26,.18,1.82,.275,K);bx(-.12,1.56,.26,.12,1.6,.275,[.13,.3,.1]);
    bx(-.24,.9,.16,.24,1.4,.19,[.62,.64,.7]);bx(-.06,1.1,.19,.06,1.22,.2,[.5,.16,.5]);});                           // Brustplatte mit Wappen
  G.ZT.CB={k:'CB',name:'Burgbrocken',hp:60000,dmg:300,roll:4,coins:900,xp:5000,speed:2.2,size:1.4};
  G.ZCOLS.CB={leg:[.28,.22,.16],arm:[.34,.56,.24],body:[.36,.3,.24],head:[.36,.6,.26]};
  G.ZFACES.CB=fx((bx,sym)=>{
    bx(-.28,1.9,-.28,.28,2.04,.28,[.4,.4,.44]);sym(.22,2.0,-.06,.3,2.3,.06,[.9,.86,.7]);                           // Helm mit Hörnern
    sym(.07,1.72,.26,.2,1.84,.275,[.95,.75,.15]);bx(-.16,1.54,.26,.16,1.62,.28,K);sym(.08,1.58,.27,.12,1.64,.29,WH);
    sym(.3,1.36,-.16,.5,1.52,.16,[.4,.4,.44]);});
  const KCOL={leg:[.3,.18,.36],arm:[.62,.78,.42],body:[.42,.16,.48],head:[.7,.85,.5]};
  const KCOL3={leg:[.42,.14,.2],arm:[.86,.56,.36],body:[.62,.12,.2],head:[.9,.62,.42]};
  let kingAngry=false;
  G.ZT.CK={k:'CK',name:BOSS_NAME,hp:2000000,dmg:500,roll:4,coins:0,xp:50000,speed:KING.speed,size:KING.size};
  G.ZCOLS.CK=KCOL;
  const kingFace=fx((bx,sym)=>{
    const leaf=[.3,.62,.22],eye=kingAngry?[1,.25,.15]:[1,.92,.3];
    bx(-.05,2.02,-.05,.05,2.42,.05,leaf);sym(.1,2.02,-.03,.17,2.3,.03,leaf);                                       // Kohlrabi-Blätter
    bx(-.3,2.0,-.3,.3,2.12,.3,GOLD);for(const q of[-.3,-.1,.1])bx(q,2.12,.22,q+.1,2.28,.3,GOLD);sym(.22,2.12,-.3,.3,2.28,-.22,GOLD);   // Krone
    bx(-.04,2.04,.3,.04,2.1,.32,[.2,.8,.4]);sym(.15,2.04,.3,.21,2.1,.32,[.9,.2,.3]);
    sym(.05,1.7,.26,.21,1.9,.272,WH);sym(.08,1.74,.27,.15,1.84,.285,eye);sym(.1,1.77,.285,.13,1.81,.29,K);           // Glubschaugen
    sym(.04,1.9,.26,.22,1.94,.29,K);
    bx(-.2,1.53,.26,.2,1.64,.275,[.2,.08,.12]);for(const q of[-.16,-.06,.04,.12])bx(q,1.6,.272,q+.05,1.64,.285,WH); // Grinsen
    bx(-.36,.4,-.22,.36,1.5,-.17,[.75,.12,.16]);bx(-.4,1.38,-.24,.4,1.52,.18,[.95,.9,.8]);                          // Umhang und Kragen
    bx(-.06,.9,.16,.06,1.3,.18,GOLD);});
  G.ZFACES.CK=kingFace;
  const GTYPE=TOWERS.map((t,i)=>{const k='CG'+i,lk=t.look;
    G.ZT[k]={k,name:t.bro,hp:300000,dmg:300,roll:3,coins:0,xp:50000,speed:2,size:t.size};
    G.ZCOLS[k]=G.ZCOLS[lk]||[{leg:[.38,.26,.14],arm:[.42,.62,.24],body:[.2,.48,.2],head:[.36,.66,.28]},{leg:[.32,.22,.14],arm:[.5,.3,.52],body:[.5,.38,.26],head:[.6,.22,.52]},
      {leg:[.16,.13,.12],arm:[.26,.18,.15],body:[.2,.15,.13],head:[.3,.21,.17]},{leg:[.2,.18,.32],arm:[.56,.62,.72],body:[.22,.2,.38],head:[.6,.66,.76]}][i];
    G.ZFACES[k]=G.ZFACES[lk]||G.ZFACES.N;
    return G.ZT[k];});
  function tune(){
    try{const dmg=G.damage()/(P.buff>0?2.5:1),mh=G.maxHp(),xn=G.xpNeed();
      for(const k in ZK){const c=ZK[k],T=G.ZT[k];T.hp=Math.max(c.hpMin,Math.round(c.hpK*dmg));T.dmg=Math.max(c.dmgMin,Math.round(c.dmgF*mh));T.xp=Math.max(100,Math.round(c.xpF*xn*mul()));T.coins=Math.round(c.coins*mul());}
    }catch(e){err(e);}
  }

  /* ================= Zustand ================= */
  let R=null;
  function clearRun(){R={wave:null,wallOn:false,gateHp:0,gateMax:1,gateAnim:0,doorAnim:0,gateWarnT:0,hofOn:false,guards:[null,null,null,null],
    king:null,kingRetry:false,free:null,arriveT:0,trickle:0,kingIdle:0};
    rings.length=0;zones.length=0;later.length=0;warn('');}
  const rings=[],zones=[],later=[];
  let gateSolid=null,doorSolid=null;

  /* ================= Anzeige ================= */
  G.css('#cbBar{position:absolute;top:64px;left:calc(min(300px,42vw) + 20px);right:calc(min(300px,42vw) + 20px);display:flex;justify-content:center}'+
    '@media (max-width:940px){#cbBar{left:218px}}'+
    '#cbBar .plate{width:100%;max-width:480px;padding:5px 10px 8px;border-color:#7a1512}'+
    '#cbBar .bh{display:flex;justify-content:space-between;align-items:baseline;gap:12px;white-space:nowrap}'+
    '#cbBar .bh b{font:700 15px var(--f-display);color:#ffb26b;letter-spacing:.03em;overflow:hidden;text-overflow:ellipsis}'+
    '#cbBar .bh span{font-size:14px;color:var(--gold)}'+
    '#cbBar .bb{position:relative;height:18px;margin-top:3px;background:#2a0d0c;border:2px solid #000}'+
    '#cbBar .bb i{position:absolute;inset:0 auto 0 0;width:100%;background:#c2302b}'+
    '#cbBar.p2 .bb i{background:#d77a1c}#cbBar.p3 .bb i{background:#e0344e}'+
    '#cbBar .bb u{position:absolute;top:-4px;bottom:-4px;width:2px;margin-left:-1px;background:var(--paper);opacity:.75}'+
    '#cbBar .bb em{position:absolute;inset:0;display:grid;place-items:center;font-style:normal;font-size:13px;line-height:1;text-shadow:0 1px 0 #000}'+
    'body.touch #cbBar{top:36px;left:252px;right:calc(min(230px,36vw) + 8px)}'+
    'body.touch #cbBar .plate{max-width:300px;padding:2px 7px 4px}'+
    'body.touch #cbBar .bh b,body.touch #cbBar .bh span{font-size:10px}'+
    'body.touch #cbBar .bb{height:8px;margin-top:1px;border-width:1px}body.touch #cbBar .bb em{display:none}'+
    '#cbWarn{position:absolute;left:50%;top:64%;transform:translateX(-50%);padding:5px 14px;font:700 17px var(--f-body);white-space:nowrap;color:#fff;text-shadow:0 1px 0 #000;background:rgba(160,24,18,.9);border:2px solid #000;animation:cbBlink .5s steps(2,jump-none) infinite}'+
    '#cbWarn.v{background:rgba(110,40,150,.92)}#cbWarn.g{background:rgba(60,110,30,.92)}#cbWarn.o{background:rgba(190,100,10,.92)}'+
    '@keyframes cbBlink{from{opacity:1}to{opacity:.62}}'+
    'body.touch #cbWarn{top:auto;bottom:104px;font-size:13px;padding:3px 10px}'+
    '#cbBox{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:12px}#cbBox[hidden]{display:none}'+
    '#cbBox .bx{max-width:min(560px,94vw);max-height:92vh;overflow:auto;background:#f6e7c4;color:#3a2a14;border:4px solid #b08a3a;box-shadow:0 0 0 3px #3a2a14,0 10px 30px rgba(0,0,0,.5);padding:16px 24px;font-size:18px;line-height:1.45;text-align:left}'+
    '#cbBox h3{margin:0 0 10px;font:700 17px/1.2 var(--f-display);color:#8a1c3b;text-align:center}#cbBox p{margin:0 0 10px}#cbBox i{display:block;text-align:right;color:#6b4a24;margin-bottom:10px}'+
    '#cbBox .rw{font-size:15px;background:rgba(176,138,58,.2);border:2px solid rgba(176,138,58,.6);padding:6px 10px;margin:0 0 12px}'+
    '#cbBox .bt{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}'+
    '#cbBox button{min-width:150px;min-height:46px;font:700 15px var(--f-display);background:#8a1c3b;color:#fff;border:3px solid #3a2a14;cursor:pointer;padding:4px 12px}'+
    '#cbBox button.alt{background:#5c6b3a}'+
    'body.touch #cbBox .bx{font-size:14px;padding:8px 14px;line-height:1.35}body.touch #cbBox h3{font-size:13px;margin-bottom:5px}body.touch #cbBox p{margin-bottom:5px}'+
    'body.touch #cbBox .rw{font-size:12px;padding:3px 8px;margin-bottom:6px}body.touch #cbBox i{margin-bottom:6px}body.touch #cbBox button{min-height:40px;min-width:120px;font-size:13px}');
  const barEl=G.hud('<div id="cbBar" hidden><div class="plate"><div class="bh"><b></b><span></span></div><div class="bb"><i></i><u style="left:33.33%"></u><u style="left:66.67%"></u><em></em></div></div></div>');
  const warnEl=G.hud('<div id="cbWarn" hidden></div>');
  const elName=barEl.querySelector('.bh b'),elPh=barEl.querySelector('.bh span'),elFill=barEl.querySelector('.bb i'),elTxt=barEl.querySelector('.bb em'),elU=barEl.querySelectorAll('.bb u');
  const num=n=>Math.max(0,Math.ceil(n)).toLocaleString('de-DE');
  let barSig='',warnKey='';
  function activeBoss(){if(!R)return null;if(R.king&&alive(R.king))return R.king;for(const g of R.guards)if(g&&alive(g)&&hyp(g.z.x-P.x,g.z.z-P.z)<30)return g;return null;}
  function bar(){
    const c=here()?activeBoss():null;
    if(!c){if(!barEl.hidden){barEl.hidden=true;barSig='';}return;}
    if(barEl.hidden)barEl.hidden=false;
    const z=c.z,king=c.kind==='king',sig=c.name+'|'+Math.ceil(z.hp)+'|'+c.phase;if(sig===barSig)return;barSig=sig;
    const f=G.clamp(z.hp/z.max,0,1);
    elName.textContent=c.name;elPh.textContent=(king?'Phase '+c.phase+' von 3':'Turmwache')+' · '+Math.ceil(f*100)+' %';
    elFill.style.width=(f*100)+'%';elTxt.textContent=num(z.hp)+' / '+num(z.max)+' ♥';
    elU[0].style.display=elU[1].style.display=king?'':'none';
    const cl=c.phase===3?'p3':c.phase===2?'p2':'';if(barEl.className!==cl)barEl.className=cl;
  }
  function warn(txt,cls){const k=txt?txt+'|'+(cls||''):'';if(k===warnKey)return;warnKey=k;warnEl.hidden=!txt;if(txt){warnEl.textContent=txt;warnEl.className=cls||'';}}

  /* ================= Fenster ================= */
  let box=null,boxOpen=false,boxFromPlay=false;
  function boxEl(){
    if(box)return box;
    box=document.createElement('div');box.id='cbBox';box.hidden=true;
    box.innerHTML='<div class="bx"><h3></h3><div class="tx"></div><div class="bt"></div></div>';
    document.body.appendChild(box);
    const stop=e=>e.stopPropagation();
    for(const ev of['mousedown','mouseup','click','touchstart','touchend','touchmove','pointerdown','pointerup','contextmenu'])box.addEventListener(ev,stop);
    return box;}
  function openBox(title,html,buttons){
    const e=boxEl();e.querySelector('h3').textContent=title;e.querySelector('.tx').innerHTML=html;
    const bt=e.querySelector('.bt');bt.innerHTML='';
    for(const b of buttons){const el=document.createElement('button');el.type='button';el.textContent=b.txt;if(b.alt)el.className='alt';
      el.addEventListener('click',ev=>{ev.preventDefault();try{b.fn&&b.fn();}catch(er){err(er);}});bt.appendChild(el);}
    if(!boxOpen){boxFromPlay=G.state==='play';if(boxFromPlay)G.setState('modal');}
    e.hidden=false;boxOpen=true;
    try{bt.firstChild.focus({preventScroll:true});}catch(er){}
  }
  function closeBox(){if(!box||!boxOpen)return;box.hidden=true;boxOpen=false;if(boxFromPlay&&G.state==='modal')G.setState('play');boxFromPlay=false;}
  window.addEventListener('keydown',e=>{if(!boxOpen)return;if(e.code==='Escape'||e.code==='Enter'||e.code==='Space'||e.code==='KeyE'){closeBox();e.preventDefault();e.stopImmediatePropagation();}},true);
  const SIGN='<i>Deine Prinzessin aus Schloss Berzom</i>';
  function openLetter(){
    data().letter=true;G.save();
    openBox('Ein Brief vom Schloss','<p>Du bist da! Ich sehe dich vom Balkon im Thronsaal. Zuerst musst du die Burgmauer stürmen. Dann kommen der Burghof, die vier Türme, der Palast mit seinen Fallen und Rätseln und zuletzt der Thronsaal. Dort sitzt König Kohlrabius, der größte Zombie von allen.</p><p>Pass gut auf dich auf. Ich glaube an dich!</p>'+SIGN,[{txt:'Los geht es',fn:closeBox}]);
  }
  function openFinal(rw){
    const d=data();
    openBox('Schloss Berzom ist frei!','<p>Du hast es geschafft! König Kohlrabius ist besiegt, und alle Zombies sind aus dem Schloss geflohen. Danke, dass du mich befreit hast!</p>'+
      '<p>Ab heute bist du der Held von Berzom. Als Dank schenke ich dir meine Ersatzkrone. Komm mich im Thronsaal besuchen, wann immer du magst.</p>'+SIGN+
      (rw?'<div class="rw">'+G.esc(rw)+'</div>':''),
      [{txt:'Weiter spielen',fn:closeBox}]);
    d.met=true;
  }
  const HELLO=['Schön, dass du mich besuchst! Im Schloss ist es jetzt so ruhig.','Die Leute aus dem Dorf wollen ein Fest für dich feiern.','Ich habe das Lied über dich weitergedichtet. Es hat jetzt zehn Strophen!','Steht dir die Krone? Sie steht dir prima!'];
  function talk(){
    const d=data();
    if(d.stage<4){G.toast(d.wins?'Ich spiele noch einmal die Gefangene. Rette mich wieder!':'Hilfe! Besiege '+BOSS_NAME+', dann geht der Käfig auf!');G.beep(880,.12,'sine',.04);return;}
    d.met=true;
    const show=()=>openBox('Die Prinzessin','<p>'+HELLO[Math.floor(Math.random()*HELLO.length)]+'</p>',[
      {txt:d.crown?'Krone: '+(d.wear?'an':'aus'):'Weiter',fn:()=>{if(d.crown){d.wear=!d.wear;G.save();show();}else closeBox();}},
      {txt:'Burg noch einmal stürmen',alt:true,fn:()=>{closeBox();replay();}},
      {txt:'Tschüss',fn:closeBox}]);
    show();
  }

  /* ================= Abschnitte ================= */
  function reward(r,txt){
    const m=mul(),xp=Math.round(r.xpF*G.xpNeed()*m),c=Math.round(r.coins*m);
    G.gainXp(xp);G.addCoins(c);
    try{const ps=G.shared.pass;if(ps&&ps.addPoints)ps.addPoints(r.pass);}catch(e){err(e);}
    G.toast(txt+' +'+G.fmt(xp)+' XP und +'+G.fmt(c)+' Münzen');
  }
  function fanfare(big){const n=big?[392,523,659,784,659,784,1047]:[523,659,784,1047];
    n.forEach((f,i)=>setTimeout(()=>G.beep(f,i===n.length-1?.7:.16,'square',.06),i*(big?150:120)));}
  function kick(v){try{const f=G.shared.feel;if(f&&f.kick)f.kick(v);}catch(e){}}
  function setSpawners(on){
    for(const s of G.spawners){if(s.msp)continue;s.dead=!on;s.solid.dead=!on;s.hp=s.max;s.count=0;s.t=rnd(1,3);}
  }
  function applyStage(){
    const d=data();
    if(gateSolid)gateSolid.dead=d.stage>=1;
    if(doorSolid)doorSolid.dead=doorOpen();
    setSpawners(d.stage===1&&R.hofOn);
    G.refresh();
  }
  function setStage(n){const d=data();d.stage=n;G.save();}
  function startWaves(sizes,src){R.wave={sizes,n:0,left:0,pause:3,spawnT:0,src,done:false};}
  function startWall(){
    const d=data();R.wallOn=true;
    if(d.wavesDone){gateReady(true);return;}
    G.banner('Die Burgmauer');G.toast('Zombies stürmen aus dem Burgtor! Halte drei Wellen auf.');
    horn();startWaves(WAVES_WALL,'gate');
  }
  function horn(){G.beep(196,.5,'sawtooth',.06,-20);setTimeout(()=>G.beep(147,.8,'sawtooth',.06,-10),420);}
  function gateReady(quiet){
    const d=data();d.wavesDone=true;tune();
    const dmg=G.damage()/(P.buff>0?2.5:1);R.gateMax=R.gateHp=Math.max(GATE.hpMin,Math.round(GATE.hpK*dmg));R.trickle=6;
    if(!quiet){G.banner('Zum Burgtor!');}
    G.toast('Schlag das Burgtor kaputt! Es hält '+G.fmt(R.gateMax)+' Schaden aus.');G.save();
  }
  function hitGate(dmg,net){
    if(!R||!here()||data().stage!==0)return false;
    if(netOn()&&!net){
      if(!data().wavesDone||!R.wallOn){if(G.time>R.gateWarnT){R.gateWarnT=G.time+3;G.toast('Das Tor ist zu fest. Haltet erst die Wellen auf!');}G.beep(150,.1,'square',.04);return true;}
      send({a:'gate',d:Math.round(dmg)});R.gateAnim=Math.max(R.gateAnim,.15);
      G.floatText(42+rnd(-1,1),3+rnd(0,1.5),47.2,'−'+G.fmt(dmg),'dmg');G.puff(42+rnd(-1.5,1.5),rnd(.5,4),47,[.55,.38,.2],4);G.beep(120,.12,'square',.07,-40);kick(.12);
      return true;}
    if(!data().wavesDone||!R.wallOn){if(G.time>R.gateWarnT){R.gateWarnT=G.time+3;G.toast('Das Tor ist zu fest. Halte erst die Wellen auf!');}G.beep(150,.1,'square',.04);return true;}
    R.gateHp-=dmg;R.gateAnim=Math.max(R.gateAnim,.15);
    G.floatText(42+rnd(-1,1),3+rnd(0,1.5),47.2,'−'+G.fmt(dmg),'dmg');G.puff(42+rnd(-1.5,1.5),rnd(.5,4),47,[.55,.38,.2],4);
    G.beep(120,.12,'square',.07,-40);G.noise(.15,.15,500);kick(.12);
    if(R.gateHp<=0)breakGate();
    return true;
  }
  function breakGate(){
    const d=data();setStage(1);d.wallDone=true;R.gateHp=0;
    if(gateSolid)gateSolid.dead=true;G.refresh();
    for(let i=0;i<30;i++)G.puff(rnd(40,44),rnd(.3,5),rnd(45,47.5),i%2?[.55,.38,.2]:[.4,.4,.42],2);
    G.noise(1,.45,300);G.beep(70,1,'sawtooth',.1,-20);kick(.7);fanfare(false);
    G.banner('Das Tor ist kaputt!');
    reward(REW.wall,'Burgmauer gestürmt!');net('wall');
    later.push([3,()=>G.toast('Auf in den Burghof! Geh durch das Tor.')]);
    G.save();
  }
  function startHof(){
    R.hofOn=true;tune();setSpawners(true);G.refresh();
    G.banner('Der Burghof');G.toast('Zerstöre die Spawner im Hof! Aus dem Thronsaal kommen Wellen.');horn();
    startWaves(WAVES_HOF,'door');R.wave.pause=6;
  }
  function finishHof(){
    setStage(2);R.hofOn=false;fanfare(false);
    G.banner('Die vier Türme');reward(REW.hof,'Burghof befreit!');net('hof');
    try{if(G.shared.scrolls&&mul()===1)G.dropItem(P.x,P.z,{k:'scroll',kind:'loot'});}catch(e){err(e);}
    later.push([3,()=>G.toast('Auf jedem Turm wartet ein Bruder des Königs als Wache. Besiege alle vier!')]);
  }
  function towersDone(){
    const d=data();setStage(3);d.towersEver=true;net('towers');
    if(doorSolid)doorSolid.dead=doorOpen();G.refresh();
    fanfare(false);
    if(doorOpen()){G.banner('Der Thronsaal');later.push([2.5,()=>G.toast('Das Saaltor ist offen. '+BOSS_NAME+' wartet im Thronsaal!')]);}
    else{G.banner('Der Palast');later.push([2.5,()=>G.toast('Das Palasttor ist offen! Nur durch den Palast kommst du in den Thronsaal.')]);}
    G.save();
  }
  function replay(){
    if(netOn()){G.toast('Nur der Gastgeber kann die Burg noch einmal stürmen.');G.SND.no&&G.SND.no();return;}
    const d=data();if(d.stage<4)return;
    d.stage=0;d.wavesDone=false;d.towers=[0,0,0,0];G.save();
    clearRun();if(gateSolid)gateSolid.dead=false;if(doorSolid)doorSolid.dead=false;try{const p=pal();if(p&&p.replay)p.replay();}catch(e){err(e);}setSpawners(false);G.refresh();
    G.banner('Noch einmal!');G.toast('Die Zombies sind zurück in der Burg. Stürm sie noch einmal! Die Belohnung ist diesmal halb so groß.');horn();
  }

  /* ================= Mehrspieler: Stand teilen (Kanal 'cst') ================= */
  let syncT=0,syncAge=0,syncSig='',helloT=0;
  function snapshot(){
    const d=realData(),w=R.wave;
    return{s:d.stage,wd:d.wavesDone?1:0,tw:d.towers.slice(),gh:Math.round(R.gateHp),gm:Math.round(R.gateMax),wo:R.wallOn?1:0,ho:R.hofOn?1:0,
      wv:w&&!w.done?[w.n,w.sizes.length,w.pause>0?1:0,waveAlive()+w.left]:null,k:R.king&&alive(R.king)?1:0};
  }
  function pushState(force){
    if(!R||!here())return;const st=snapshot(),sig=JSON.stringify(st);
    if(!force&&sig===syncSig&&syncAge<1.5)return;syncSig=sig;syncAge=0;st.a='st';send(st,!force);
  }
  function net(k,i){if(leadOn()){send({a:'rw',k,i:i|0});pushState(true);}}
  G.mpChans=G.mpChans||{};
  G.mpChans[CH]=(d,from)=>{try{got(d,from|0);}catch(e){err(e);}};
  function got(d,from){
    if(!d||!R||!here())return;
    if(role()==='host'){
      if(d.a==='hello')pushState(true);
      else if(d.a==='gate'){hitGate(Math.max(0,Math.min(+d.d||0,1e12)),true);pushState(false);}
      return;}
    if(!netOn())return;
    if(d.a==='st')applyNet(d);
    else if(d.a==='rw')guestReward(d.k,d.i|0);
  }
  /* Gast: Abschnitt des Gastgebers übernehmen, Tor und Saaltor bei mir genauso offen oder zu */
  function applyNet(d){
    const first=!NV;
    NV={stage:G.clamp(d.s|0,0,4),wavesDone:!!d.wd,towers:Array.isArray(d.tw)&&d.tw.length===4?d.tw.map(v=>v?1:0):[0,0,0,0]};
    R.gateHp=+d.gh||0;R.gateMax=Math.max(1,+d.gm||1);R.wallOn=!!d.wo;R.hofOn=!!d.ho;
    if(Array.isArray(d.wv)){R.wave={n:d.wv[0]|0,sizes:new Array(Math.max(1,d.wv[1]|0)),pause:d.wv[2]?1:0,left:d.wv[3]|0,done:false,src:'net'};}else R.wave=null;
    let ch=false;
    if(gateSolid&&gateSolid.dead!==(NV.stage>=1)){gateSolid.dead=NV.stage>=1;ch=true;if(!first&&NV.stage>=1)G.noise(1,.45,300);}
    if(doorSolid&&doorSolid.dead!==doorOpen()){doorSolid.dead=doorOpen();ch=true;}
    if(ch)G.refresh();
    if(first)barSig='';
  }
  /* Gast: Belohnung für einen Abschnitt, den wir zusammen geschafft haben. Der eigene Spielstand wächst mit (nie zurück) */
  function guestReward(k,i){
    const d=realData(),m=mul(),up=n=>{if(d.stage<n)d.stage=n;if(n>=1){d.wavesDone=true;d.wallDone=true;}};
    if(k==='wall'){up(1);G.banner('Das Tor ist kaputt!');fanfare(false);reward(REW.wall,'Burgmauer gestürmt!');later.push([3,()=>G.toast('Auf in den Burghof! Geht durch das Tor.')]);}
    else if(k==='hof'){up(2);G.banner('Die vier Türme');fanfare(false);reward(REW.hof,'Burghof befreit!');}
    else if(k==='tw'&&i>=0&&i<4){up(2);if(d.stage===2)d.towers[i]=1;G.addCoins(Math.round(GUARD.coins*m));
      try{dropLoot(P.x,P.z,m<1?{ws:1,rs:1,steaks:1}:{ws:GUARD.ws,rs:GUARD.rs,steaks:1});}catch(e){err(e);}
      try{const ps=G.shared.pass;if(ps&&ps.addPoints)ps.addPoints(GUARD.pass);}catch(e){err(e);}
      G.banner(TOWERS[i].bro+' ist besiegt!');fanfare(false);G.toast('Der '+TOWERS[i].name+' ist frei! Deine Belohnung liegt bei dir.');}
    else if(k==='towers'){up(3);d.towersEver=true;d.towers=[1,1,1,1];G.banner(doorOpen()?'Der Thronsaal':'Der Palast');}
    else if(k==='king'){const first=!d.won;up(4);d.towers=[1,1,1,1];d.won=true;d.wins++;d.crown=true;
      const xp=Math.round(KING.xpBonus*G.xpNeed()*m),c=Math.round(KING.coins*m);G.gainXp(xp);G.addCoins(c);
      try{dropLoot(P.x,P.z,m<1?{ws:2,rs:2,scrolls:['xp'],steaks:2}:{ws:KING.ws,rs:KING.rs,scrolls:['xp','loot','gold'],steaks:3});}catch(e){err(e);}
      let egg=false;if(first)try{const cp=G.shared.companions;if(cp&&cp.giveEgg){cp.giveEgg(1,true);egg=true;}}catch(e){err(e);}
      try{const ps=G.shared.pass;if(ps&&ps.addPoints)ps.addPoints(KING.pass);}catch(e){err(e);}
      R.free={t:0};G.banner('Sieg!');fanfare(true);kick(1);
      const rw='+'+G.fmt(xp)+' XP · '+G.fmt(c)+' Münzen und Schätze liegen bei dir'+(first?' · Krone der Prinzessin (an- und ausziehen im Gespräch mit ihr)':'')+(egg?' · ein Goldenes Ei':'');
      later.push([3.5,function show(){if(G.state==='play')openFinal(rw);else later.push([1,show]);}]);}
    G.save();
  }
  /* 13.12.: auch wenn beim Gastgeber ein Fenster offen ist (HOOK.update ruht), geht der Stand weiter an die Gäste (mods/mp.js ruft G.mpIdle) */
  (G.mpIdle=G.mpIdle||[]).push(dt=>{try{if(R&&here()&&leadOn()){syncT+=dt;syncAge+=dt;if(syncT>=.25){syncT=0;pushState(false);}}}catch(e){console.error('Mod-Fehler',e);}});
  function guestTick(dt,d){
    helloT-=dt;if(!NV&&helloT<=0){helloT=2;send({a:'hello'});}   // Vorschlag: alle 2 s nachfragen, bis der Stand da ist
    if(NV&&d.stage===0)arrows(dt);
  }
  HOOK.update.push(dt=>{
    if(!R||!here())return;
    if(leadOn()){syncT+=dt;syncAge+=dt;if(syncT>=.25){syncT=0;pushState(false);}}
    else if(NV&&!netOn()){NV=null;VR=null;R.wave=null;R.wallOn=false;R.hofOn=false;   // Gastgeber weg: wieder der eigene Stand
      try{applyStage();if(gateSolid&&!gateSolid.dead&&P.z<46.6){gateSolid.dead=true;G.refresh();G.toast('Das Burgtor bleibt für dich offen, damit du wieder hinauskommst.');}}catch(e){err(e);}}
  });

  /* ================= Wellen ================= */
  function waveAlive(){let n=0;for(const z of G.zombies)if(z.cwv&&!z.dead&&!(z.dying>0))n++;return n;}
  function spawnWaveZ(src,bigP){
    const key=Math.random()<bigP?'CB':'CW',wall=Math.random()<.5;let x,z,y=0;
    if(src==='gate'){if(wall){x=rnd(28,56);if(x>37&&x<47)x+=x<42?-10:10;z=47.8;y=7.5;}else{x=42+rnd(-1.1,1.1);z=48.3;R.gateAnim=1.4;}}
    else{if(wall){x=rnd(31,53);if(x>38.5&&x<45.5)x+=x<42?-7:7;z=22.8;y=8;}else{x=42+rnd(-1.1,1.1);z=22.9;R.doorAnim=1.4;}}
    const zo=G.spawnFree(key,x,z,1,{cw:true,cwv:true,y,yaw:Math.atan2(P.x-x,P.z-z),aggro:true});
    if(zo)G.puff(x,y+1,z,[.45,.45,.5],6);
  }
  function runWaves(dt){
    const w=R.wave;if(!w||w.done)return;
    if(w.pause>0){w.pause-=dt;if(w.pause<=0){w.left=w.sizes[w.n];tune();G.banner('Welle '+(w.n+1)+' von '+w.sizes.length);horn();}return;}
    if(w.left>0){w.spawnT-=dt;if(w.spawnT<=0&&G.zombies.length<MAXZ){w.spawnT=.5;spawnWaveZ(w.src,BIG_P[Math.min(w.n,2)]);w.left--;}return;}
    if(waveAlive()>0)return;
    w.n++;
    if(w.n>=w.sizes.length){w.done=true;if(w.src==='gate')gateReady(false);else G.toast('Keine Wellen mehr! Jetzt noch die Spawner.');return;}
    w.pause=6;G.toast('Geschafft! Gleich kommt Welle '+(w.n+1)+'.');G.beep(660,.12,'triangle',.05);
  }

  /* ================= Bosse (Wachen und König) ================= */
  const alive=c=>!!c&&!!c.z&&!c.z.dead&&!(c.z.dying>0)&&G.zombies.indexOf(c.z)>=0;
  const canHurt=()=>G.state==='play'&&P.inv<=0&&P.protect<=0&&!G.inLager(P.x,P.z);
  const onFoot=()=>P.y-Math.max(-1,G.groundAt(P.x,P.z))<.3;
  const vol=(x,z)=>G.clamp(1.15-hyp(x-P.x,z-P.z)/40,.15,1);
  function hitP(d,sx,sz,push){
    if(!canHurt())return false;
    const r=G.damagePlayer(d*MOD.zDmg,false,{x:sx,z:sz,castle:true});
    if(r!==0&&push){const dx=P.x-sx,dz=P.z-sz,l=hyp(dx,dz)||1;P.kx+=dx/l*push;P.kz+=dz/l*push;}
    return r!==0;
  }
  const probe={x:0,y:0,z:0};
  function inRect(x,z,r,m){return x>r.x0+m&&x<r.x1-m&&z>r.z0+m&&z<r.z1-m;}
  function spawnGuard(i){
    const t=TOWERS[i],T=GTYPE[i],mh=G.maxHp(),dmg=G.damage()/(P.buff>0?2.5:1);
    T.dmg=Math.max(GUARD.dmgMin,Math.round(GUARD.dmgF*mh));T.xp=Math.round(GUARD.xpF*G.xpNeed()*mul());
    const x=(t.x0+t.x1)/2,z=(t.z0+t.z1)/2;
    const zo=G.spawnFree('CG'+i,x,z,1,{cg:i,y:4,aggro:true,yaw:Math.atan2(P.x-x,P.z-z)});if(!zo)return null;
    zo.hp=zo.max=Math.max(GUARD.hpMin,Math.round(GUARD.hpK*dmg));
    const c={kind:'guard',i,z:zo,name:t.bro,trick:t.trick,rect:{x0:t.x0,x1:t.x1,z0:t.z0,z1:t.z1},margin:.9,body:.55,size:t.size,phase:1,tk:null,trickT:rnd(2.5,3.5),
      tdmg:Math.max(GUARD.tdmgMin,Math.round(GUARD.tdmgF*mh))};
    R.guards[i]=c;barSig='';
    G.banner(t.bro+'!');G.toast(t.bro+' bewacht den '+t.name+'. '+t.intro);
    G.beep(70,1.1,'sawtooth',.09,-20);G.noise(.8,.2,200);G.puff(x,5,z,[.5,.4,.3],24);kick(.3);
    return c;
  }
  function spawnKing(){
    if(R.king&&alive(R.king))return R.king;
    const mh=G.maxHp(),dmg=G.damage()/(P.buff>0?2.5:1),T=G.ZT.CK;
    T.dmg=Math.round(KING.dmgF*mh);T.xp=Math.round(KING.xpF*G.xpNeed()*mul());T.speed=KING.speed;
    kingAngry=false;G.ZCOLS.CK=KCOL;
    const zo=G.spawnFree('CK',42,9.5,1,{ck:true,aggro:true,yaw:0});if(!zo)return null;
    zo.hp=zo.max=Math.max(KING.hpMin,Math.round(KING.hpK*dmg));zo.speed=KING.speed;
    const c={kind:'king',z:zo,name:BOSS_NAME,rect:HALL,margin:1.6,body:KING.body,size:KING.size,phase:1,tk:null,trickT:3,swipeCd:2,summonT:14,
      tdmg:Math.round(KING.tdmgF*mh),combo:[]};
    R.king=c;R.kingRetry=false;barSig='';
    G.banner(BOSS_NAME+'!');G.toast('Der Zombieboss-König! Er stampft Wellen in den Boden. Spring drüber!');
    G.beep(55,1.6,'sawtooth',.11,-10);setTimeout(()=>G.beep(45,1.6,'sawtooth',.1,-5),500);G.noise(1.3,.3,160);kick(.8);
    for(let i=0;i<20;i++)G.puff(42+rnd(-3,3),rnd(0,6),9.5+rnd(-2,2),[.42,.16,.48],2);
    return c;
  }

  /* Tricks */
  function nextTrick(c){
    if(c.kind==='guard')c.trickT=c.phase===2?rnd(4.5,6):rnd(5,7);
    else c.trickT=c.phase===3?rnd(2.6,3.4):c.phase===2?rnd(3.8,5):rnd(5,6.5);
  }
  function startTrick(c,k){
    const z=c.z,gy=G.groundAt(z.x,z.z),fast=c.phase>=2;
    if(k==='stomp'){c.tk={k,t:fast?1.1:1.4,tt:fast?1.1:1.4,n:c.kind==='guard'&&fast?2:1,gy,hold:true,R:c.kind==='king'?13:10};G.beep(90,.5,'sawtooth',.06*vol(z.x,z.z),60);return true;}
    if(k==='charge')return aimCharge(c,fast?.9:1.3);
    if(k==='lines'){c.tk={k,t:1.6,hold:true};castLines(c,fast?8:4,fast?1.2:1.5);return true;}
    if(k==='blink'){
      if(!inRect(P.x,P.z,c.rect,.3)||P.y<3)return false;
      const x=G.clamp(P.x,c.rect.x0+1.2,c.rect.x1-1.2),zz=G.clamp(P.z,c.rect.z0+1.2,c.rect.z1-1.2),w=fast?1.1:1.4;
      zones.push({kind:'blink',x,z:zz,gy:G.groundAt(x,zz),r:2.2,warn:w,tt:w,act:.25,dmg:c.tdmg,hit:false,src:c});
      c.tk={k,hold:true,t:w+.3};G.puff(z.x,z.y+1.5,z.z,[.55,.4,.8],24);G.noise(.6,.15*vol(z.x,z.z),1500);G.beep(600,.6,'sine',.05,-450);return true;}
    if(k==='throw'){const n=c.phase===3?4:3,w=c.phase===3?1.05:1.3;
      for(let i=0;i<n;i++){let x=P.x,zz=P.z;if(i>0){const a=Math.random()*6.283,r=rnd(2.5,5);x+=Math.cos(a)*r;zz+=Math.sin(a)*r;}
        x=G.clamp(x,c.rect.x0+.8,c.rect.x1-.8);zz=G.clamp(zz,c.rect.z0+.8,c.rect.z1-.8);
        zones.push({kind:'ball',x,z:zz,gy:G.groundAt(x,zz),r:2.2,warn:w+i*.15,tt:w+i*.15,act:.3,dmg:c.tdmg*.85,hit:false,sx:z.x,sy:z.y+c.size*2,sz:z.z});}
      c.tk={k,hold:true,t:.9};G.beep(240,.4,'triangle',.06,-120);return true;}
    if(k==='summon'){let n=0;for(const q of G.zombies)if(q.cka&&!q.dead&&!(q.dying>0))n++;
      const want=Math.min(c.phase===3?3:5,MAXZ-G.zombies.length,8-n);if(want<=0)return false;
      for(let i=0;i<want;i++){const x=rnd(HALL.x0+2,HALL.x1-2),zz=rnd(HALL.z0+8,HALL.z1-2.5);
        const zo=G.spawnFree(Math.random()<.25?'CB':'CW',x,zz,1,{cw:true,cka:true,y:8,aggro:true,yaw:Math.atan2(P.x-x,P.z-zz)});if(zo)G.puff(x,6,zz,[.45,.45,.5],6);}
      c.tk={k,hold:true,t:1.2};z.wind=0;G.beep(150,.6,'sawtooth',.07,-60);
      G.toast('Wachen, zu mir! Die Burgwachen springen herab.');return true;}
    return false;
  }
  function aimCharge(c,wt){
    const z=c.z;let dx=P.x-z.x,dz=P.z-z.z;const l=hyp(dx,dz)||1;dx/=l;dz/=l;
    const max=Math.min(l+5,c.kind==='king'?22:12);let x=z.x,zz=z.z,g=G.groundAt(z.x,z.z),d=0;
    while(d<max){const nx=x+dx*.25,nz=zz+dz*.25,ng=G.groundAt(nx,nz);
      if(!inRect(nx,nz,c.rect,c.margin-.2)||Math.abs(ng-g)>.35)break;
      probe.x=nx;probe.z=nz;probe.y=Math.max(0,ng);G.collide(probe,c.body,true);if(hyp(probe.x-nx,probe.z-nz)>.02)break;
      x=nx;zz=nz;d+=.25;}
    if(d<2)return false;
    c.tk={k:'charge',t:wt,tt:wt,hold:true,run:false,x0:z.x,z0:z.z,dx,dz,len:d,pos:0,hitP:false,stun:0};
    z.yaw=Math.atan2(dx,dz);G.beep(110,.4,'square',.05*vol(z.x,z.z),80);G.noise(.3,.1*vol(z.x,z.z),900);
    return true;
  }
  function castLines(c,n,wt){
    const z=c.z,a0=Math.atan2(P.x-z.x,P.z-z.z);
    for(let i=0;i<n;i++){const a=a0+i/n*6.283,sx=Math.sin(a),sz=Math.cos(a),pts=[];
      for(let r=1.2;r<=12;r+=.5){const x=z.x+sx*r,zz=z.z+sz*r;if(x<1||zz<1||x>G.WX-1||zz>G.WZ-1||G.inLager(x,zz)||G.losBlocked(z.x,z.z,x,zz))break;pts.push([x,zz,Math.max(-.5,G.groundAt(x,zz))]);}
      if(pts.length)zones.push({kind:'fire',pts,warn:wt,tt:wt,act:.55,dmg:c.tdmg,hit:false,grp:c});}
    G.beep(180,.6,'sawtooth',.05*vol(z.x,z.z),-120);G.noise(.5,.12*vol(z.x,z.z),600);
  }
  function chooseTrick(c){
    if(c.kind==='guard')return c.trick==='blink'&&!(inRect(P.x,P.z,c.rect,.3)&&P.y>3)?'lines':c.trick;
    if(c.phase===1)return 'stomp';
    if(c.phase===2){if(c.summonT<=0){c.summonT=14;return 'summon';}return Math.random()<.65?'throw':'stomp';}
    if(!c.combo.length){c.combo=['stomp','charge','throw'];if(c.summonT<=0){c.summonT=18;c.combo.push('summon');}}
    return c.combo.shift();
  }
  function runTrick(c,dt,hunt){
    const z=c.z,tk=c.tk,gy=G.groundAt(z.x,z.z);
    if(tk.k==='stomp'){
      if(tk.t>0){tk.t-=dt;z.y=gy-.25*Math.min(1,(tk.tt-tk.t)*3)*(c.size/2);
        if(tk.t<=0){rings.push({x:z.x,z:z.z,gy,r:.5,max:tk.R,hit:false,dmg:c.tdmg});z.y=gy+.6;tk.n--;
          G.beep(60,.5,'sine',.25*vol(z.x,z.z),-20);G.noise(.45,.4*vol(z.x,z.z),260);G.puff(z.x,gy+.2,z.z,[.42,.3,.16],22);kick(c.kind==='king'?.45:.25);
          if(tk.n>0){tk.t=.9;tk.tt=.9;}else{tk.hold=false;tk.after=.5;}}}
      else{tk.after-=dt;if(tk.after<=0)endTrick(c);}
    }
    else if(tk.k==='charge'){
      if(tk.stun>0){tk.stun-=dt;if(Math.random()<dt*4)G.puff(z.x,z.y+c.size*2.1,z.z,[1,.9,.3],2);if(tk.stun<=0)endTrick(c);return;}
      if(!tk.run){tk.t-=dt;z.yaw=Math.atan2(tk.dx,tk.dz);if(tk.t<=0){tk.run=true;G.noise(.5,.2*vol(z.x,z.z),700);}return;}
      const sp=(c.kind==='king'?17:15)*dt;tk.pos=Math.min(tk.len,tk.pos+sp);
      z.x=tk.x0+tk.dx*tk.pos;z.z=tk.z0+tk.dz*tk.pos;z.walk+=sp*1.6;if(Math.random()<.5)G.puff(z.x,gy+.2,z.z,[.5,.4,.3],2);
      if(!tk.hitP&&hyp(P.x-z.x,P.z-z.z)<c.body+.8&&Math.abs(P.y-z.y)<1.6){tk.hitP=true;
        const side=(P.x-z.x)*tk.dz-(P.z-z.z)*tk.dx>=0?1:-1;
        if(hitP(c.tdmg,z.x,z.z,0)){P.kx+=(tk.dz*side*.7+tk.dx*.7)*12;P.kz+=(-tk.dx*side*.7+tk.dz*.7)*12;}}
      if(tk.pos>=tk.len){tk.stun=c.phase===3?1.6:2.4;G.beep(220,.15,'square',.08);G.beep(120,.5,'sine',.2*vol(z.x,z.z),-50);kick(.3);
        G.floatText(z.x,z.y+c.size*2.2,z.z,'Benommen!','gain');}
    }
    else if(tk.k==='lines'){tk.t-=dt;if(tk.t<=0&&!zones.some(q=>q.grp===c&&q.act>0))endTrick(c);}
    else if(tk.k==='blink'){z.y=-8;z.wind=0;tk.t-=dt;if(tk.t<=0){z.y=G.groundAt(z.x,z.z);endTrick(c);}}
    else if(tk.k==='swipe'){tk.t-=dt;z.yaw=Math.atan2(P.x-z.x,P.z-z.z);
      if(tk.t<=0){const d=hyp(P.x-z.x,P.z-z.z);G.noise(.25,.25,800);G.puff(z.x+Math.sin(z.yaw)*2.5,1,z.z+Math.cos(z.yaw)*2.5,[.6,.5,.4],8);
        if(d<4.4&&Math.abs(P.y-z.y)<2.5)hitP(c.tdmg*.85,z.x,z.z,12);c.swipeCd=c.phase===3?1.6:2.4;endTrick(c,true);}}
    else if(tk.k==='roar'){tk.t-=dt;z.wind=0;if(Math.random()<dt*10)G.puff(z.x+rnd(-1,1),z.y+c.size*1.8,z.z+rnd(-1,1),kingAngry?[1,.3,.2]:[.7,.5,.9],3);
      if(tk.t<=0){rings.push({x:z.x,z:z.z,gy,r:.5,max:9,hit:false,dmg:c.tdmg*.6});G.noise(.6,.35,300);kick(.5);endTrick(c);c.trickT=1.5;}}
    else{tk.t-=dt;if(tk.t<=0)endTrick(c);}
  }
  function endTrick(c,keep){c.tk=null;if(c.kind==='king'&&c.combo.length&&!keep){c.trickT=.6;return;}if(!keep)nextTrick(c);}
  function bossTick(c,dt){
    const z=c.z,dist=hyp(P.x-z.x,P.z-z.z),camp=G.inLager(P.x,P.z),hunt=G.state==='play'&&P.invis<=0&&!camp;
    z.kx=z.kz=0;
    if(c.kind==='king'){z.atkCd=9;z.wind=0;c.swipeCd-=dt;c.summonT-=dt;}
    else if(camp){z.wind=0;z.atkCd=Math.max(z.atkCd,1);}
    if(c.tk&&(c.tk.hold||c.tk.run||c.tk.stun>0||c.tk.k==='swipe'||c.tk.k==='roar')&&z.px!==undefined&&!(c.tk.k==='charge'&&c.tk.run&&!(c.tk.stun>0))){z.x=z.px;z.z=z.pz;z.walk=z.pwalk;z.wind=0;z.atkCd=Math.max(z.atkCd,.6);}
    if(!c.tk){
      if(c.kind==='king'&&hunt&&dist<4.2&&c.swipeCd<=0&&Math.abs(P.y-z.y)<2.5){c.tk={k:'swipe',t:c.phase===3?.55:.75,hold:true};G.beep(160,.3,'sawtooth',.05,-60);}
      else{c.trickT-=dt;
        if(c.trickT<=0){const near=c.kind==='king'?inRect(P.x,P.z,HALL,0):dist<15;
          if(hunt&&near&&z.y>G.groundAt(z.x,z.z)-.4){const k=chooseTrick(c);if(!startTrick(c,k)){c.trickT=.6;if(c.kind==='king')c.combo.length=0;}}else c.trickT=.6;}}
    }else runTrick(c,dt,hunt);
    if(c.tk&&c.tk.k==='blink'){}else{
      /* auf dem Turm bzw. im Saal bleiben */
      const r=c.rect,m=c.margin;z.x=G.clamp(z.x,r.x0+m,r.x1-m);z.z=G.clamp(z.z,r.z0+m,r.z1-m);
      if(c.kind==='king')G.collide(z,c.body,true);
      z.x=G.clamp(z.x,r.x0+m,r.x1-m);z.z=G.clamp(z.z,r.z0+m,r.z1-m);}
    z.px=z.x;z.pz=z.z;z.pwalk=z.walk;
  }
  function kingPhase(c){
    const z=c.z,f=z.hp/z.max,want=f<1/3?3:f<2/3?2:1;
    if(want<=c.phase)return;
    c.phase=want;c.tk={k:'roar',t:1.8,hold:true};c.combo.length=0;barSig='';
    if(want===2){G.banner('Phase 2: Kohlkugeln und Wachen!');G.toast('Er wirft Kohlkugeln und ruft Wachen. Geh aus den Kreisen!');c.summonT=0;}
    else{kingAngry=true;G.ZCOLS.CK=KCOL3;z.speed=KING.speed*1.5;G.banner('Phase 3: Der König ist wütend!');G.toast('Jetzt ist er schneller: Stampfen, Sturmlauf und Kohlkugeln hintereinander!');c.summonT=6;}
    G.beep(50,1.4,'sawtooth',.11,30);G.noise(1.2,.3,220);kick(.6);
  }

  /* ================= Ablauf ================= */
  HOOK.update.push(dt=>{
    for(let i=0;i<later.length;i++){const l=later[i];l[0]-=dt;if(l[0]<=0){later.splice(i--,1);try{l[1]();}catch(e){err(e);}}}
    if(!R||!here())return;
    const d=data();
    /* Stimmung: dunkler Himmel, bis die Burg frei ist */
    if(d.stage<4){MOD.sky[0]*=.86;MOD.sky[1]*=.8;MOD.sky[2]*=.96;MOD.light[0]*=.94;MOD.light[1]*=.9;MOD.light[2]*=.98;}
    else{MOD.light[0]*=1.03;MOD.light[2]*=.96;}
    if(G.state!=='play')return;
    R.arriveT+=dt;if(R.free)R.free.t+=dt;
    if(!d.letter&&R.arriveT>1.6&&!G.inLager(P.x,P.z)||!d.letter&&R.arriveT>4){openLetter();return;}
    if(R.gateAnim>0)R.gateAnim-=dt;if(R.doorAnim>0)R.doorAnim-=dt;
    if(R.kingRetry&&!G.inLager(P.x,P.z)&&d.stage===3){R.kingRetry=false;G.toast(BOSS_NAME+' sitzt wieder auf seinem Thron. Versuch es noch einmal!');}
    /* Abschnitte (im Mehrspieler als Gast: nur der Gastgeber rechnet) */
    if(netOn()){guestTick(dt,d);}
    else if(d.stage===0){
      if(!R.wallOn){if(anyBody(b=>!G.inLager(b.x,b.z)&&(b.z<66||R.arriveT>6&&b.x>30)))startWall();}
      else{runWaves(dt);
        if(d.wavesDone&&R.gateHp>0){R.trickle-=dt;if(R.trickle<=0){R.trickle=8;if(G.zombies.length<20)for(let i=0;i<2;i++)spawnWaveZ('gate',.2);}}}
      arrows(dt);
    }else if(d.stage===1){
      if(!R.hofOn){if(anyBody(b=>b.z<44))startHof();}
      else{runWaves(dt);if(R.wave&&R.wave.done&&G.spawners.every(s=>s.dead||s.msp))finishHof();}
    }else if(d.stage===2){
      for(let i=0;i<4;i++){if(d.towers[i]||R.guards[i])continue;const t=TOWERS[i];
        if(anyBody(b=>{const dx=b.x-G.clamp(b.x,t.x0,t.x1),dz=b.z-G.clamp(b.z,t.z0,t.z1);return hyp(dx,dz)<7||(b.y||0)>3&&hyp(dx,dz)<2;}))spawnGuard(i);}
      for(let i=0;i<4;i++){const g=R.guards[i];if(g&&!alive(g)&&!g.z.dying)R.guards[i]=null;}
    }else if(d.stage===3){
      if(!R.king&&anyBody(b=>inRect(b.x,b.z,HALL,.5)))spawnKing();
      if(R.king&&!alive(R.king)&&!R.king.z.dying)R.king=null;
      if(R.king&&alive(R.king))kingPhase(R.king);
    }
    hazards(dt);
    for(const g of R.guards)if(g&&alive(g)&&g.phase===1&&g.z.hp<g.z.max*.5){g.phase=2;g.z.speed*=1.2;G.toast(g.name+' wird wütend! Sein Trick kommt jetzt doppelt.');barSig='';}
    /* Warnung unten */
    let wt='',wc='';
    const c=activeBoss();
    if(c&&c.tk&&hyp(c.z.x-P.x,c.z.z-P.z)<26){const k=c.tk.k;
      if(k==='stomp'&&c.tk.t>0){wt='Stampf-Welle! Spring drüber!';wc='g';}
      else if(k==='charge'&&!c.tk.run&&!(c.tk.stun>0))wt='Sturmlauf! Geh zur Seite!';
      else if(k==='charge'&&c.tk.stun>0){wt=c.name+' ist benommen. Schlag zu!';wc='g';}
      else if(k==='swipe')wt='Er holt aus! Geh weg!';
      else if(k==='roar'){wt=c.name+' brüllt!';wc='o';}
      else if(k==='summon'){wt='Wachen kommen!';wc='o';}}
    if(!wt&&zones.some(q=>q.kind==='ball'&&q.warn>0)){wt='Kohlkugeln! Geh aus den Kreisen!';wc='o';}
    if(!wt&&zones.some(q=>q.kind==='blink'&&q.warn>0)){wt='Lila Kreis! Geh raus!';wc='v';}
    if(!wt&&zones.some(q=>q.kind==='fire'&&q.warn>0))wt='Glutrisse! Geh weg vom Leuchten!';
    if(!wt&&rings.length&&c){wt='Spring über die Welle!';wc='g';}
    warn(G.inLager(P.x,P.z)?'':wt,wc);
    bar();
  });
  function hazards(dt){
    for(let i=rings.length-1;i>=0;i--){const q=rings[i];q.r+=RING.speed*dt;if(q.r>q.max){rings.splice(i,1);continue;}
      if(!q.hit){const d=hyp(P.x-q.x,P.z-q.z);if(Math.abs(d-q.r)<RING.w&&onFoot()&&Math.abs(P.y-q.gy)<1.5&&!G.losBlocked(q.x,q.z,P.x,P.z)){q.hit=true;hitP(q.dmg,q.x,q.z,10);if(G.state!=='play')return;}}}
    for(let i=zones.length-1;i>=0;i--){const q=zones[i];
      if(q.warn>0){q.warn-=dt;if(q.warn<=0)erupt(q);continue;}
      q.act-=dt;if(q.act<=0){zones.splice(i,1);continue;}
      if(q.hit)continue;
      if(q.kind==='fire'){for(const p of q.pts)if(hyp(P.x-p[0],P.z-p[1])<.75&&Math.abs(P.y-p[2])<1.3){for(const o of zones)if(o.kind==='fire'&&o.grp===q.grp)o.hit=true;hitP(q.dmg,q.pts[0][0],q.pts[0][1],6);break;}}
      else if(hyp(P.x-q.x,P.z-q.z)<q.r&&Math.abs(P.y-q.gy)<1.6){q.hit=true;hitP(q.dmg,q.x,q.z,9);}
      if(G.state!=='play')return;}
  }
  function erupt(q){
    if(q.kind==='fire'){const p=q.pts[Math.floor(q.pts.length/2)];G.noise(.5,.2*vol(p[0],p[1]),500);for(let j=0;j<q.pts.length;j+=3)G.puff(q.pts[j][0],q.pts[j][2]+.3,q.pts[j][1],[1,.5,.1],3);}
    else if(q.kind==='ball'){G.puff(q.x,q.gy+.4,q.z,[.62,.82,.42],16);G.noise(.4,.3*vol(q.x,q.z),350);kick(.15);}
    else if(q.kind==='blink'){const c=q.src;if(c&&alive(c)){const z=c.z;z.x=q.x;z.z=q.z;z.y=q.gy-.3;z.px=z.x;z.pz=z.z;z.yaw=Math.atan2(P.x-q.x,P.z-q.z);if(c.tk)c.tk.t=Math.min(c.tk.t,.25);}
      G.puff(q.x,q.gy+1,q.z,[.6,.45,.85],24);G.beep(90,.4,'square',.08,-40);G.noise(.4,.25,400);}
  }
  /* Pfeile aufs Burgtor (das Tor ist undurchsichtig, der Kern hält den Pfeil sonst ohne Schaden an) */
  function arrows(dt){
    const sh=window.MVZ&&window.MVZ.shots;if(!sh||!sh.length||!gateSolid||gateSolid.dead)return;
    for(const a of sh){if(!(a.life>0))continue;
      const nx=a.x+a.vx*dt,nz=a.z+a.vz*dt,ny=a.y+a.vy*dt;
      if(Math.max(a.y,ny)>7.5)continue;
      const xa=Math.min(a.x,nx),xb=Math.max(a.x,nx),za=Math.min(a.z,nz),zb=Math.max(a.z,nz);
      if(xb<GATE.x0-.2||xa>GATE.x1+.2||zb<GATE.z0-.2||za>GATE.z1+.6)continue;
      a.life=0;hitGate(a.dmg);}
  }

  HOOK.zombie.push((z,dt,sees)=>{
    try{
      if(!R)return;
      if(z.cg!==undefined||z.ck){const c=z.ck?R.king:R.guards[z.cg];if(!c||c.z!==z){z.dead=true;return;}bossTick(c,dt);return;}
      if(z.cw&&!sees&&here()){z.wx=P.x;z.wz=P.z;z.wt=1;}
    }catch(e){err(e);}
  });
  HOOK.hurt.push((z,d,byPlayer)=>{
    if(!R)return;
    if(z.cg!==undefined||z.ck){z.kx=z.kz=0;if(!byPlayer&&z.hp<1)z.hp=1;
      if(z.ck&&R.king&&R.king.z===z){const c=R.king,lim=c.phase===1?z.max*2/3-1:c.phase===2?z.max/3-1:-1;   // keine Phase überspringen
        if(lim>0&&z.hp<lim)z.hp=lim;
        if(c.tk&&c.tk.k==='roar')z.hp=Math.min(z.hp+d*.8,z.max);}}
  });
  HOOK.attack.push(dmg=>{
    if(!R||!here()||data().stage!==0||!gateSolid||gateSolid.dead)return;
    const fx=Math.sin(P.yaw),fz=-Math.cos(P.yaw),b={x0:GATE.x0,z0:GATE.z0,x1:GATE.x1,z1:GATE.z1};
    const d=G.distBox(P.x,P.z,b);if(d>2.8)return;
    const dx=42-P.x,dz=45.8-P.z,l=hyp(dx,dz)||1;if((dx*fx+dz*fz)/l<.3)return;
    hitGate(dmg);
  });
  function dropLoot(x,z,o){
    const items=[];
    if(G.shared.forge){for(let i=0;i<o.ws;i++)items.push({k:'stone',w:'w'});for(let i=0;i<o.rs;i++)items.push({k:'stone',w:'a'});}
    if(G.shared.scrolls)for(const k of o.scrolls||[])items.push({k:'scroll',kind:k});
    for(let i=0;i<(o.steaks||0);i++)items.push({k:'food',id:'steak'});
    items.forEach((it,i)=>{const a=i/items.length*6.283;G.dropItem(x+Math.cos(a)*1.4,z+Math.sin(a)*1.4,it);});
  }
  HOOK.kill.push((z,reward)=>{
    if(!R||!here())return;
    const d=data();
    if(z.cg!==undefined){const i=z.cg,g=R.guards[i];if(!g||g.z!==z)return;
      d.towers[i]=1;R.guards[i]=null;barSig='';net('tw',i);
      const m=mul();G.dropCoins(z.x,z.z,Math.round(GUARD.coins*m));
      try{dropLoot(z.x,z.z,m<1?{ws:1,rs:1,steaks:1}:{ws:GUARD.ws,rs:GUARD.rs,steaks:1});}catch(e){err(e);}
      try{const ps=G.shared.pass;if(ps&&ps.addPoints)ps.addPoints(GUARD.pass);}catch(e){err(e);}
      rings.length=0;for(let k=zones.length-1;k>=0;k--)if(zones[k].src===g||zones[k].grp===g)zones.splice(k,1);
      G.banner(TOWERS[i].bro+' ist besiegt!');fanfare(false);kick(.4);
      const left=d.towers.filter(v=>!v).length;
      G.toast(left?'Der '+TOWERS[i].name+' ist frei! Noch '+left+' '+(left===1?'Turm':'Türme')+'.':'Alle vier Türme sind frei!');
      G.refresh();
      if(!left)later.push([2.5,towersDone]);
      G.save();return;}
    if(z.ck&&R.king&&R.king.z===z)win(z);
  });
  function win(z){
    const d=data(),m=mul(),first=!d.won;
    R.king=null;barSig='';rings.length=0;zones.length=0;warn('');
    setStage(4);d.won=true;d.wins++;d.crown=true;net('king');
    for(const q of G.zombies)if(q!==z&&q.cw&&!q.dead&&!(q.dying>0)){G.puff(q.x,q.y+1,q.z,[.5,.5,.55],6);q.dead=true;}
    const xp=Math.round(KING.xpBonus*G.xpNeed()*m);G.gainXp(xp);
    const heap=Math.round(KING.coins*m/KING.heaps);for(let i=0;i<KING.heaps;i++){const a=i/KING.heaps*6.283;G.dropCoins(z.x+Math.cos(a)*2.5,z.z+Math.sin(a)*2.5,heap);}
    try{dropLoot(z.x,z.z,m<1?{ws:2,rs:2,scrolls:['xp'],steaks:2}:{ws:KING.ws,rs:KING.rs,scrolls:['xp','loot','gold'],steaks:3});}catch(e){err(e);}
    let egg=false;if(first)try{const cp=G.shared.companions;if(cp&&cp.giveEgg){cp.giveEgg(1,true);egg=true;}}catch(e){err(e);}
    try{const ps=G.shared.pass;if(ps&&ps.addPoints)ps.addPoints(KING.pass);}catch(e){err(e);}
    R.free={t:0};
    G.banner('Sieg!');fanfare(true);kick(1);G.noise(1.4,.4,250);
    for(let i=0;i<40;i++)G.puff(z.x+rnd(-3,3),rnd(1,8),z.z+rnd(-3,3),i%3?[1,.8,.2]:[.42,.16,.48],2);
    G.toast('Alle Zombies laufen davon! Der Käfig geht auf!');
    const rw='+'+G.fmt(xp)+' XP · '+G.fmt(heap*KING.heaps)+' Münzen und Schätze liegen im Thronsaal'+(first?' · Krone der Prinzessin (an- und ausziehen im Gespräch mit ihr)':'')+(egg?' · ein Goldenes Ei':'');
    later.push([1,()=>G.refresh()],[3.5,function show(){if(G.state==='play')openFinal(rw);else later.push([1,show]);}]);
    G.save();
  }
  HOOK.death.push(()=>{
    if(!R)return;
    rings.length=0;zones.length=0;warn('');
    /* 13.12. Mehrspieler: stirbt der Gastgeber, kämpfen die Gäste weiter (König und Wachen bleiben, wie sie sind) */
    try{const m=G.shared.mp;if(m&&m.othersAlive&&m.othersAlive())return;}catch(e){}
    if(R.king&&alive(R.king)){
      R.king.z.dead=true;R.king=null;kingAngry=false;G.ZCOLS.CK=KCOL;R.kingRetry=true;barSig='';
      for(const q of G.zombies)if(q.cka)q.dead=true;
      G.toast(BOSS_NAME+' ist zurück auf seinem Thron. Der Kampf beginnt von vorn, die Burg bleibt erobert.');}
    for(const g of R.guards)if(g&&alive(g)){g.z.hp=g.z.max;g.z.burn=0;g.tk=null;g.phase=1;nextTrick(g);g.z.y=4;}
  });
  HOOK.world.push(i=>{
    clearRun();kingAngry=false;G.ZCOLS.CK=KCOL;NV=null;
    if(i!==idx)return;
    const d=data();d.visited=true;G.S.maps[idx]=true;tune();
    setSpawners(false);G.refresh();
    if(d.stage===0&&d.wavesDone&&!netOn()){R.wallOn=true;gateReady(true);}
    setTimeout(()=>{if(here())G.banner('Schloss Berzom');},1900);
  });
  HOOK.start.push(()=>{if(!R)clearRun();});

  HOOK.hud.push(st=>{
    bar();
    if(!R||!here())return;
    const d=data();
    if(d.stage===0&&R.wave&&!R.wave.done){const w=R.wave;st.push(w.pause>0?'Burg: gleich Welle '+(w.n+1)+' von '+w.sizes.length:'Burg: Welle '+(w.n+1)+' von '+w.sizes.length+' · noch '+(waveAlive()+w.left)+' Zombies');}
    else if(d.stage===0&&d.wavesDone&&R.gateHp>0)st.push('Burgtor: '+Math.ceil(R.gateHp/R.gateMax*100)+' %');
    else if(d.stage===1&&R.hofOn){const n=G.spawners.filter(s=>!s.dead&&!s.msp).length,w=R.wave;st.push('Burghof: noch '+n+' Spawner'+(w&&!w.done?' · Welle '+(w.n+1)+' von '+w.sizes.length:''));}
    else if(d.stage===2)st.push('Türme frei: '+d.towers.filter(Boolean).length+' von 4');
  });

  /* ================= Hindernisse ================= */
  HOOK.solids.push((add,w)=>{
    gateSolid=doorSolid=null;
    if(w!==idx)return;
    const d=data(),op={opaque:true},T=9;
    add(0,44.5,40,47,T,op);add(44,44.5,WX,47,T,op);                    // Burgmauer
    add(36,43.5,40,48,T,op);add(44,43.5,48,48,T,op);                    // Torhaus
    gateSolid=add(GATE.x0,GATE.z0,GATE.x1,GATE.z1,T,op);gateSolid.dead=d.stage>=1;
    add(0,0,1.3,44.5,T,op);add(WX-1.3,0,WX,44.5,T,op);add(0,0,WX,1.3,T,op);   // Außenmauern
    add(28,2,56,3,T,op);add(28,2,29,22,T,op);                           // Thronsaal
    if(pal()){add(55,2,56,12.5,T,op);add(55,15.5,56,22,T,op);}else add(55,2,56,22,T,op);   // Ostwand, mit Palast: Durchgang z 12,5 bis 15,5
    add(28,21,40,22,T,op);add(44,21,56,22,T,op);
    doorSolid=add(DOOR.x0,DOOR.z0,DOOR.x1,DOOR.z1,T,op);doorSolid.dead=doorOpen();
    for(const p of PILLARS)add(p[0]-.6,p[1]-.6,p[0]+.6,p[1]+.6,T,op);
    add(40.4,3,43.6,5.2,5);                                              // Thron
    add(30,3,35,7.6,3.25);                                               // Balkon der Prinzessin
  });
  const PILLARS=[[32,11],[52,11],[32,17],[52,17]];
  const IT_PR={id:'castlePrincess',x:-99,z:-99,r:-1,txt:'Rechtsklick: Mit der Prinzessin sprechen',tt:'Antippen: Mit der Prinzessin sprechen',use(){talk();}};
  HOOK.interact.push(w=>w===idx?[IT_PR]:[]);
  function princessPos(){
    const d=data();
    if(d.stage<4)return{x:CAGE.x,y:CAGE.y,z:CAGE.z,caged:true};
    if(R&&R.free&&R.free.t<2.2){const t=R.free.t;if(t<1)return{x:CAGE.x,y:CAGE.y,z:CAGE.z,caged:false,open:t};
      const k=Math.min(1,(t-1)/1.2);return{x:CAGE.x+(FREE_POS.x-CAGE.x)*k,y:CAGE.y*(1-k)+Math.sin(k*Math.PI)*1.6,z:CAGE.z+2.4*Math.min(1,k*2)+(FREE_POS.z-CAGE.z-2.4)*k,caged:false,open:1};}
    return{x:FREE_POS.x,y:0,z:FREE_POS.z,caged:false,open:1};
  }

  /* ================= Zeichnen: feste Burg ================= */
  const ST=[.93,.9,.86],ST2=[.74,.72,.7],ROOF=[.42,.2,.22];
  function stone(m,x0,z0,x1,z1,y0,y1,c,noTop){
    c=c||ST;
    const side=(ax,az,bx,bz,nx,nz)=>{const L=hyp(bx-ax,bz-az),n=Math.max(1,Math.round(L));
      for(let i=0;i<n;i++){const t0=i/n,t1=(i+1)/n,xa=ax+(bx-ax)*t0,za=az+(bz-az)*t0,xb=ax+(bx-ax)*t1,zb=az+(bz-az)*t1;
        for(let y=y0,j=0;y<y1-.01;y+=1,j++){const yb=Math.min(y1,y+1),v=.84+.18*G.hash(Math.round(xa*3+za*7)+j,j*5+Math.round(za+xa));
          m.quad([xa,yb,za,xb,yb,zb,xb,y,zb,xa,y,za],nx,0,nz,[c[0]*v,c[1]*v,c[2]*v],1,G.T_STEIN,true);}}};
    side(x0,z1,x1,z1,0,1);side(x0,z0,x1,z0,0,-1);side(x0,z0,x0,z1,-1,0);side(x1,z0,x1,z1,1,0);
    if(noTop)return;
    for(let x=x0;x<x1-.01;x+=2)for(let z=z0;z<z1-.01;z+=2){const v=.8+.15*G.hash(x,z);m.top(x,z,Math.min(x1,x+2),Math.min(z1,z+2),y1,[c[0]*v,c[1]*v,c[2]*v],1,G.T_STEIN);}
  }
  function merlons(m,x0,z0,x1,z1,y,c,skip){
    const alongX=x1-x0>=z1-z0,L=alongX?x1-x0:z1-z0;
    for(let s=0;s<L-.4;s+=2){if(skip&&skip(alongX?x0+s:z0+s))continue;
      if(alongX)m.box(null,x0+s,y,z0,Math.min(x1,x0+s+1),y+1,z1,c||ST,1,G.T_STEIN);else m.box(null,x0,y,z0+s,x1,y+1,Math.min(z1,z0+s+1),c||ST,1,G.T_STEIN);}
  }
  function flag(m,x,z,y,c,dir){
    m.box(null,x-.08,y,z-.08,x+.08,y+4,z+.08,[.35,.3,.25]);m.box(null,x-.14,y+4,z-.14,x+.14,y+4.25,z+.14,GOLD);
    const s=dir||1;m.box(null,x+.08*s,y+2.6,z-.04,x+2.1*s,y+3.9,z+.04,c);m.box(null,x+.9*s,y+3.0,z-.06,x+1.3*s,y+3.5,z+.06,[c[0]*.6,c[1]*.6,c[2]*.6]);
  }
  function drawCastle(m,wt){
    const d=data(),won=d.stage>=4,BAN=won?[.9,.3,.45]:[.22,.4,.18],BAN2=won?GOLD:[.42,.16,.48];
    /* Burgmauer mit Torhaus */
    stone(m,0,44.5,36,47,-.3,7.5);stone(m,48,44.5,WX,47,-.3,7.5);
    stone(m,36,43.5,40,48,-.3,10);stone(m,44,43.5,48,48,-.3,10);
    stone(m,40,44.5,44,47,5.2,7.5);m.box(null,40,4.9,44.6,44,5.2,46.9,ST2,1,G.T_STEIN);
    merlons(m,0,46.3,36,47,7.5);merlons(m,48,46.3,WX,47,7.5);merlons(m,0,44.5,36,45.2,7.5);merlons(m,48,44.5,WX,45.2,7.5);
    merlons(m,36,47.3,40,48,10);merlons(m,44,47.3,48,48,10);merlons(m,36,43.5,36.7,48,10);merlons(m,47.3,43.5,48,48,10);
    m.box(null,40.6,6.2,47.02,43.4,7.2,47.1,BAN2);                         // Wappen über dem Tor
    for(const x of[8,20,WX-20,WX-8]){m.box(null,x-1,2.5,47.02,x+1,7,47.1,BAN);m.box(null,x-.4,4.2,47.1,x+.4,5.2,47.15,BAN2);}
    flag(m,38,45.75,10,BAN,-1);flag(m,46,45.75,10,BAN,1);
    /* Außenmauern und Ecktürme */
    stone(m,0,0,1.3,44.5,-.3,6);stone(m,WX-1.3,0,WX,44.5,-.3,6);stone(m,1.3,0,WX-1.3,1.3,-.3,6);
    merlons(m,1,1.3,1.3,44.5,6);merlons(m,WX-1.3,1.3,WX-1,44.5,6);merlons(m,1.3,1,WX-1.3,1.3,6);
    for(const p of[[0,0],[WX-3.5,0],[0,42],[WX-3.5,42]])stone(m,p[0],p[1],p[0]+3.5,p[1]+3.5,-.3,8.5);
    /* Thronsaal */
    stone(m,28,2,56,3,-.3,8);stone(m,28,3,29,22,-.3,8);
    if(pal()){stone(m,55,3,56,12.5,-.3,8);stone(m,55,15.5,56,22,-.3,8);stone(m,55,12.5,56,15.5,5.2,8);m.box(null,55,4.9,12.5,56,5.2,15.5,ST2,1,G.T_STEIN);}else stone(m,55,3,56,22,-.3,8);
    stone(m,28,21,40,22,-.3,8);stone(m,44,21,56,22,-.3,8);stone(m,40,21,44,22,5.2,8);m.box(null,40,4.9,21,44,5.2,22,ST2,1,G.T_STEIN);
    merlons(m,28,21.3,56,22,8);merlons(m,28,2,56,2.7,8);merlons(m,28,2,28.7,22,8);merlons(m,55.3,2,56,22,8);
    stone(m,37.5,20.6,46.5,22.4,8,10.5);merlons(m,37.5,21.7,46.5,22.4,10.5);   // Giebel über dem Saaltor
    m.box(null,40.5,8.6,22.41,43.5,10,22.5,BAN2);m.box(null,41.4,8.9,22.5,42.6,9.7,22.55,GOLD);
    /* Boden, Teppich, Säulen */
    for(let x=29;x<55;x+=2)for(let z=3;z<21;z+=2){const k=((x+z)/2)%2?.74:.62;m.top(x,z,Math.min(55,x+2),Math.min(21,z+2),.02,[k,k*.97,k*.95]);}
    m.top(40.8,7.5,43.2,21,.035,[.66,.12,.14]);m.top(40.5,7.5,40.8,21,.035,GOLD);m.top(43.2,7.5,43.5,21,.035,GOLD);
    for(const p of PILLARS){stone(m,p[0]-.6,p[1]-.6,p[0]+.6,p[1]+.6,0,8,[.86,.84,.8]);m.box(null,p[0]-.8,0,p[1]-.8,p[0]+.8,.4,p[1]+.8,ST2);m.box(null,p[0]-.8,7.4,p[1]-.8,p[0]+.8,7.9,p[1]+.8,ST2);}
    /* Thron auf Stufen */
    m.box(null,37.5,0,3,46.5,.3,7.5,[.5,.48,.5]);m.box(null,38.5,.3,3,45.5,.6,6.3,[.56,.54,.56]);
    m.box(null,40.4,.6,3.2,43.6,1.7,5.2,[.5,.14,.18]);m.box(null,40.4,1.7,3.1,43.6,5.2,3.8,[.5,.14,.18]);
    m.box(null,40.2,.6,3.2,40.6,2.4,5.2,GOLD);m.box(null,43.4,.6,3.2,43.8,2.4,5.2,GOLD);
    for(const q of[40.5,41.6,42.7])m.box(null,q,5.2,3.2,q+.8,5.9,3.7,GOLD);
    /* große Banner hinten im Saal */
    for(const x of[35,49]){m.box(null,x-1.4,2,3.02,x+1.4,7.4,3.12,BAN);m.box(null,x-.6,4.2,3.12,x+.6,5.4,3.18,BAN2);}
    /* Balkon der Prinzessin */
    stone(m,30,3,35,7.6,0,3.2,[.84,.8,.78]);
    for(let x=30.1;x<35;x+=.6)m.box(null,x,3.2,7.45,x+.12,4.1,7.57,[.4,.32,.26]);m.box(null,30,4.1,7.4,35,4.25,7.6,[.5,.38,.28]);
    m.box(null,30,.6,7.6,35,2.6,7.7,won?[.92,.45,.62]:[.5,.5,.52]);
    /* Türme: Zinnen und Fahnen */
    TOWERS.forEach((t,i)=>{const done=d.towers[i]||won,c=done?[.95,.92,.85]:t.flag,y=4.9;
      const ramp=t.x0<40?t.x1:t.x0,rz0=t.z0+(t.z0<20?4:0),rz1=rz0+4;
      merlons(m,t.x0,t.z0+.2,t.x1,t.z0+.5,y);merlons(m,t.x0,t.z1-.5,t.x1,t.z1-.2,y);
      merlons(m,t.x0+.2,t.z0,t.x0+.5,t.z1,y,null,z=>t.x0===ramp&&z>=rz0-.5&&z<rz1);merlons(m,t.x1-.5,t.z0,t.x1-.2,t.z1,y,null,z=>t.x1===ramp&&z>=rz0-.5&&z<rz1);
      const ox=t.x0<40?t.x0+1:t.x1-1,oz=t.z0+1;stone(m,ox-1,oz-1,ox+1,oz+1,4,8);merlons(m,ox-1,oz-1,ox+1,oz-.7,8);
      flag(m,ox,oz,8,c,t.x0<40?1:-1);});
    /* Vorfeld: Wegweiser */
    m.box(null,34.9,0,62.9,35.1,1.8,63.1,[.45,.3,.18]);m.box(null,34.2,1.2,62.95,36.8,1.7,63.05,[.62,.44,.26]);
  }
  HOOK.stat.push((m,w,world)=>{if(world===idx)try{drawCastle(m,w);}catch(e){err(e);}});

  /* ================= Zeichnen: bewegte Dinge ================= */
  const PCOL={leg:[.92,.45,.62],arm:[.95,.6,.72],body:[.93,.42,.6],head:[.98,.82,.68]};
  const HAIR=[.78,.52,.2];
  const princessFace=fx((bx,sym)=>{
    bx(-.28,1.9,-.28,.28,2.06,.28,HAIR);bx(-.28,1.1,-.3,.28,2.0,-.18,HAIR);sym(.24,1.55,-.28,.29,2.0,.12,HAIR);       // Haare
    bx(-.27,2.06,-.27,.27,2.14,.27,GOLD);for(const q of[-.27,-.05,.17])bx(q,2.14,.17,q+.1,2.3,.27,GOLD);sym(.17,2.14,-.27,.27,2.3,-.17,GOLD);bx(-.04,2.08,.27,.04,2.14,.29,[.3,.5,1]);
    sym(.07,1.74,.26,.16,1.86,.275,K);sym(.08,1.82,.27,.11,1.85,.28,WH);sym(.15,1.62,.26,.22,1.68,.272,[.98,.6,.62]);
    bx(-.07,1.58,.26,.07,1.61,.275,[.75,.25,.3]);
    bx(-.38,.05,-.26,.38,.85,.26,[.9,.42,.6]);bx(-.4,.05,-.28,.4,.18,.28,[.98,.85,.4]);bx(-.31,1.32,.16,.31,1.42,.18,GOLD);});
  const FIRE=[1,.5,.08],YEL=[1,.85,.25],VIO=[.75,.35,1],MUD=[.5,.34,.16],MUD2=[.82,.58,.26],RED=[.95,.15,.1],KOHL=[.62,.82,.42];
  const RIM=32,RC=[],RS=[];for(let i=0;i<RIM;i++){RC.push(Math.cos(i/RIM*6.2832));RS.push(Math.sin(i/RIM*6.2832));}
  function ring(mesh,x,y,z,r,q,h,c,al){const n=Math.max(12,Math.min(RIM,Math.round(r*4)));for(let i=0;i<n;i++){const k=Math.round(i*RIM/n)%RIM,px=x+RC[k]*r,pz=z+RS[k]*r;mesh.box(null,px-q,y,pz-q,px+q,y+h,pz+q,c,al);}}
  function disc(mesh,x,y,z,r,c,al){const n=8,w=2*r/n;for(let i=0;i<n;i++){const dz=-r+w*(i+.5),hw=Math.sqrt(Math.max(0,r*r-dz*dz));mesh.box(null,x-hw,y,z+dz-w/2,x+hw,y+.03,z+dz+w/2,c,al);}}
  const GL=[[0,0,0],[0,0,0],[0,0,0]];
  function lit(i,c){const L=MOD.light,o=GL[i];o[0]=Math.min(1.6,c[0]/Math.max(.25,L[0]));o[1]=Math.min(1.6,c[1]/Math.max(.25,L[1]));o[2]=Math.min(1.6,c[2]/Math.max(.25,L[2]));return o;}
  function leaf(dyn,hx,hz,dirz,a,col){/* Torflügel: Drehpunkt hx,hz; dirz Richtung in x */
    const mm=M.mul(M.tr(hx,0,hz),M.ry(a));dyn.box(mm,0,0,-.2,2*dirz,5,.2,col);
    for(const y of[1,3.6])dyn.box(mm,0,y,-.26,2*dirz,y+.3,.26,[.3,.3,.34]);dyn.box(mm,1.5*dirz,2.2,.2,1.7*dirz,2.6,.3,GOLD);}
  HOOK.render.push((dyn,dynT)=>{
    if(!R||!here())return;
    const d=data(),t=G.time,blink=Math.sin(t*14)>0;
    /* Burgtor */
    const wood=[.5,.33,.18];
    if(d.stage===0){const a=R.gateAnim>0?Math.min(1,R.gateAnim)*.7:0,sh=R.gateAnim>0&&R.gateAnim<.2?Math.sin(t*80)*.04:0;
      leaf(dyn,40+sh,46.1,1,-a,wood);leaf(dyn,44+sh,46.1,-1,a,wood);
      if(d.wavesDone&&R.gateHp<R.gateMax){const f=G.clamp(R.gateHp/R.gateMax,0,1);dyn.box(null,39.6,5.6,47.2,44.4,6.1,47.3,[.15,.05,.05]);dyn.box(null,39.7,5.65,47.3,39.7+4.6*f,6.05,47.36,[.85,.18,.15]);}}
    else{const mm=M.mul(M.tr(40.2,.1,46.9),M.rx(-1.5));dyn.box(mm,0,0,-.2,1.8,4.6,.2,[.32,.22,.14]);dyn.box(null,42.6,.05,47.5,43.9,.35,50.5,[.3,.2,.12]);}
    /* Saaltor */
    const da=doorOpen()?1.45:R.doorAnim>0?Math.min(1,R.doorAnim)*.8:0;leaf(dyn,40,21.6,1,da,[.42,.24,.14]);leaf(dyn,44,21.6,-1,-da,[.42,.24,.14]);
    /* Wartende Wachen auf den Türmen */
    if(d.stage===2)TOWERS.forEach((tw,i)=>{if(d.towers[i]||R.guards[i])return;const k='CG'+i,x=(tw.x0+tw.x1)/2,z=(tw.z0+tw.z1)/2,yy=Math.atan2(P.x-x,P.z-z);
      G.biped(dyn,x,4,z,yy,tw.size,G.ZCOLS[k],0,-1.45+Math.sin(t*2+i)*.1,-1.4,G.ZFACES[k]);});
    else if(d.stage<2)TOWERS.forEach((tw,i)=>{const k='CG'+i,x=(tw.x0+tw.x1)/2,z=(tw.z0+tw.z1)/2;G.biped(dyn,x,4,z,t*.3+i,tw.size,G.ZCOLS[k],0,-1.45,-1.45,G.ZFACES[k]);});
    /* König wartet am Thron */
    if(d.stage<4&&!(R.king&&alive(R.king))){G.biped(dyn,42,0,7.2,0,KING.size,KCOL,0,-.3+Math.sin(t*1.3)*.05,-.3,kingFace);}
    /* Prinzessin und Käfig */
    const pp=princessPos(),py=Math.max(0,pp.y);
    const yaw=pp.caged?Math.sin(t*.7)*.4:Math.atan2(P.x-pp.x,P.z-pp.z);
    const wave=pp.caged?Math.sin(t*6)*.5:-.2+Math.sin(t*3)*.15;
    G.biped(dyn,pp.x,py,pp.z,yaw,1,PCOL,0,pp.caged?-2.6+wave*.4:-.25,pp.caged?-.2:wave,princessFace);
    {const cx=CAGE.x,cz=CAGE.z,y0=CAGE.y,h=2.7,r=.95,bar=[.25,.25,.28],open=pp.caged?0:Math.min(1,pp.open||0)*1.7;
      for(let i=0;i<7;i++){const q=-r+i*r/3;dyn.box(null,cx+q-.04,y0,cz-r-.04,cx+q+.04,y0+h,cz-r+.04,bar);dyn.box(null,cx-r-.04,y0,cz+q-.04,cx-r+.04,y0+h,cz+q+.04,bar);dyn.box(null,cx+r-.04,y0,cz+q-.04,cx+r+.04,y0+h,cz+q+.04,bar);}
      dyn.box(null,cx-r-.1,y0+h,cz-r-.1,cx+r+.1,y0+h+.15,cz+r+.1,bar);dyn.box(null,cx-.06,y0+h+.15,cz-.06,cx+.06,y0+h+1.5,cz+.06,bar);
      const mm=M.mul(M.tr(cx-r,y0,cz+r),M.ry(-open));for(let i=0;i<7;i++){const q=i*r/3;mm&&dyn.box(mm,q-.04,0,-.04,q+.04,h,.04,bar);}dyn.box(mm,0,1.2,-.05,2*r,1.35,.05,bar);
    }
    IT_PR.x=pp.x;IT_PR.z=pp.z+(pp.caged?2.4:0);IT_PR.r=pp.caged?(d.stage>=3?4.5:-1):3.2;
    /* Gefahren */
    for(const c of[R.king,...R.guards]){if(!c||!alive(c)||!c.tk)continue;const z=c.z,tk=c.tk;
      if(tk.k==='stomp'&&tk.t>0){const k=1-tk.t/tk.tt;ring(dynT,z.x,tk.gy+.03,z.z,tk.R,.18,.1,lit(0,blink?MUD2:MUD),.7);ring(dynT,z.x,tk.gy+.03,z.z,Math.max(.5,tk.R*k),.12,.06,lit(1,MUD2),.45);}
      if(tk.k==='charge'&&!tk.run&&!(tk.stun>0)){const n=Math.ceil(tk.len/.5),cc=lit(0,blink?RED:[.6,.05,.04]),px=-tk.dz*c.body,pz=tk.dx*c.body;
        for(let i=0;i<n;i++){const dd=i*.5+.25,x=tk.x0+tk.dx*dd,zz=tk.z0+tk.dz*dd,g=Math.max(0,G.groundAt(x,zz))+.03;
          dynT.box(null,x-.22,g,zz-.22,x+.22,g+.04,zz+.22,cc,.65);dynT.box(null,x+px-.1,g,zz+pz-.1,x+px+.1,g+.05,zz+pz+.1,cc,.5);dynT.box(null,x-px-.1,g,zz-pz-.1,x-px+.1,g+.05,zz-pz+.1,cc,.5);}}
      if(tk.k==='charge'&&tk.stun>0){const cc=lit(1,YEL);for(let i=0;i<4;i++){const a=t*4+i*1.57,x=z.x+Math.cos(a)*.7*c.size/2,zz=z.z+Math.sin(a)*.7*c.size/2,y=z.y+c.size*2.15;dyn.box(null,x-.1,y,zz-.1,x+.1,y+.2,zz+.1,cc);}}
      if(tk.k==='swipe'){const a=z.yaw,x=z.x+Math.sin(a)*2.4,zz=z.z+Math.cos(a)*2.4;disc(dynT,x,G.groundAt(x,zz)+.04,zz,2,lit(0,blink?RED:[.6,.05,.04]),.45);}}
    for(const q of rings){ring(dyn,q.x,q.gy,q.z,q.r,.22,.55,lit(0,MUD2));ring(dynT,q.x,q.gy,q.z,Math.max(.3,q.r-.35),.18,.3,lit(1,MUD),.6);}
    for(const q of zones){
      if(q.kind==='fire'){if(q.warn>0){const cc=lit(0,blink?FIRE:[.7,.2,.04]);for(const p of q.pts)dynT.box(null,p[0]-.2,p[2]+.02,p[1]-.2,p[0]+.2,p[2]+.06,p[1]+.2,cc,.75);}
        else{const k=q.act/.55,h=2.6*Math.sin(Math.min(1,k)*Math.PI),c1=lit(1,FIRE),c2=lit(2,YEL);for(let i=0;i<q.pts.length;i++){const p=q.pts[i],w=.28+.06*Math.sin(t*20+i);dyn.box(null,p[0]-w,p[2],p[1]-w,p[0]+w,p[2]+h*(.7+.3*Math.sin(i*1.7)),p[1]+w,i%2?c1:c2);}}
        continue;}
      const col=q.kind==='blink'?VIO:KOHL,g=q.gy+.03;
      if(q.warn>0){const k=1-q.warn/q.tt;disc(dynT,q.x,g,q.z,q.r,lit(0,col),.25+.12*Math.sin(t*10));disc(dynT,q.x,g+.03,q.z,q.r*k,lit(1,col),.45);ring(dyn,q.x,g,q.z,q.r,.1,.1,blink?lit(2,col):[.3,.3,.3]);
        if(q.kind==='ball'){const x=q.sx+(q.x-q.sx)*k,zz=q.sz+(q.z-q.sz)*k,y=q.sy+(g-q.sy)*k+Math.sin(k*Math.PI)*6,r=.55,mm=M.mul(M.tr(x,y,zz),M.ry(t*5));dyn.box(mm,-r,-r,-r,r,r,r,[.55,.75,.38]);dyn.box(mm,-.15,r,-.15,.15,r+.4,.15,[.3,.62,.22]);}}
      else if(q.kind==='ball')ring(dyn,q.x,g,q.z,q.r*(1-q.act/.3)+.3,.2,.25,lit(0,col));}
    /* Krone auf dem Kopf des Spielers (nur in der Außenansicht) */
  });
  HOOK.render.push(dyn=>{
    try{if(!G.camMode||G.S.xmas||G.state==='menu')return;const d=data();if(!d.crown||!d.wear)return;
      const ps=P.pose||null,b=M.mul(M.tr(P.x,P.y-(P.sit?P.sit.h:0)+(P.eyeUp||0)+(ps&&ps.dy||0),P.z),M.ry(Math.PI-P.yaw+(ps&&ps.spin||0)));
      dyn.box(b,-.29,2.04,-.29,.29,2.14,.29,GOLD);for(const q of[-.29,-.05,.19]){dyn.box(b,q,2.14,.19,q+.1,2.32,.29,GOLD);dyn.box(b,q,2.14,-.29,q+.1,2.32,-.19,GOLD);}
      dyn.box(b,-.05,2.07,.29,.05,2.13,.31,[.3,.5,1]);dyn.box(b,-.05,2.07,-.31,.05,2.13,-.29,[.9,.2,.3]);}catch(e){}
  });
  HOOK.mini.push((c,w)=>{
    if(!here())return;const d=data();
    c.fillStyle='#4a4d52';c.fillRect(w(0),w(44.5),w(WX),Math.max(2,w(2.5)));c.fillRect(w(28),w(2),w(28),Math.max(1.5,w(1)));c.fillRect(w(28),w(2),Math.max(1.5,w(1)),w(20));c.fillRect(w(55),w(2),Math.max(1.5,w(1)),w(20));c.fillRect(w(28),w(21),w(28),Math.max(1.5,w(1)));
    c.fillStyle='#a5745a';c.fillRect(w(29),w(3),w(26),w(18));
    c.fillStyle=d.stage>=1?'#5fb03c':'#7a4a22';c.fillRect(w(40),w(44.5),w(4),Math.max(2,w(2.5)));
    c.fillStyle=doorOpen()?'#a5745a':'#7a4a22';c.fillRect(w(40),w(21),w(4),Math.max(1.5,w(1)));
    c.fillStyle='#f48fb1';const pp=princessPos();c.fillRect(w(pp.x)-2,w(pp.z)-2,5,5);
    if(R){c.fillStyle='#ff5a3c';for(const g of[R.king,...R.guards])if(g&&alive(g))c.fillRect(w(g.z.x)-3,w(g.z.z)-3,7,7);}
  });

  /* ================= Aufgaben, Erfolge ================= */
  try{
    G.QUESTS.push({t:'Reise in Welt 9 zum Schloss Berzom. Das geht ab Level '+LV+'.',ok:()=>!!data().visited,rw:{xp:300000}},
      {t:'Stürme die Burgmauer von Schloss Berzom.',ok:()=>!!data().wallDone,rw:{xp:600000}},
      {t:'Besiege '+BOSS_NAME+' und befreie die Prinzessin.',ok:()=>!!data().won,rw:{xp:1500000},done:'Die Prinzessin ist frei!'});
  }catch(e){err(e);}
  if(G.achDef){
    G.achDef('castle_wall','Mauerstürmer','Zerstöre das Burgtor von Schloss Berzom',()=>data().wallDone,2);
    G.achDef('castle_towers','Turmräumer','Besiege die vier Turmwachen in Schloss Berzom',()=>data().towersEver,3);
    G.achDef('castle_win','Retter von Berzom','Besiege '+BOSS_NAME+' und befreie die Prinzessin',()=>data().won,5);
  }

  /* ================= Schnittstelle ================= */
  function goal(){
    try{
      if(!here()||!R)return null;const d=data();
      if(d.stage===0){
        if(R.wave&&!R.wave.done){let b=null,bd=1e9;for(const z of G.zombies){if(!z.cwv||z.dead||z.dying>0)continue;const q=hyp(z.x-P.x,z.z-P.z);if(q<bd){bd=q;b=z;}}
          return b?{txt:'Halte die Zombie-Welle auf ('+(R.wave.n+1)+' von '+R.wave.sizes.length+')',x:b.x,z:b.z}:{txt:'Gleich kommt die nächste Welle aus dem Burgtor',x:42,z:50};}
        if(d.wavesDone)return{txt:'Zerstöre das Burgtor',x:42,z:48};
        return{txt:'Stürme die Burgmauer! Geh zum Burgtor',x:42,z:51};}
      if(d.stage===1){
        if(!R.hofOn)return{txt:'Geh durch das kaputte Tor in den Burghof',x:42,z:42};
        let b=null,bd=1e9;for(const s of G.spawners){if(s.dead||s.msp)continue;const q=hyp(s.x-P.x,s.z-P.z);if(q<bd){bd=q;b=s;}}
        if(b)return{txt:'Zerstöre die Spawner im Burghof (noch '+G.spawners.filter(s=>!s.dead&&!s.msp).length+')',x:b.x,z:b.z};
        for(const z of G.zombies)if(z.cwv&&!z.dead&&!(z.dying>0))return{txt:'Besiege die letzten Burgwachen',x:z.x,z:z.z};
        return{txt:'Gleich kommt noch eine Welle aus dem Thronsaal',x:42,z:26};}
      if(d.stage===2){
        for(const g of R.guards)if(g&&alive(g))return{txt:'Besiege '+g.name+' auf dem '+TOWERS[g.i].name,x:g.z.x,z:g.z.z};
        let b=-1,bd=1e9;TOWERS.forEach((t,i)=>{if(d.towers[i])return;const q=hyp(t.foot.x-P.x,t.foot.z-P.z);if(q<bd){bd=q;b=i;}});
        if(b>=0)return{txt:'Geh die Treppe auf den '+TOWERS[b].name+'. Dort wartet '+TOWERS[b].bro,x:TOWERS[b].foot.x,z:TOWERS[b].foot.z};
        return{txt:'Gleich geht das Saaltor auf'};}
      if(d.stage===3){if(R.king&&alive(R.king))return{txt:'Besiege '+BOSS_NAME+'!',x:R.king.z.x,z:R.king.z.z};
        if(!palOk()){const p=pal(),g=p&&p.goal&&p.goal();if(g)return g;}
        return{txt:'Geh in den Thronsaal zu '+BOSS_NAME,x:42,z:18};}
      if(!d.met){const pp=princessPos();return{txt:'Besuch die Prinzessin im Thronsaal',x:pp.x,z:pp.z};}
    }catch(e){}
    return null;
  }
  G.shared.castle={
    idx,LV,BOSS_NAME,TOWERS,GATE,HALL,KING,GUARD,WAVES_WALL,WAVES_HOF,need,goal,data,
    get stage(){return data().stage;},
    get boss(){return R&&R.king&&alive(R.king)?R.king.z:null;},
    get king(){return R&&R.king&&alive(R.king)?R.king:null;},
    get won(){return !!data().won;},
    get wave(){return R&&R.wave;},get gate(){return R?{hp:R.gateHp,max:R.gateMax}:null;},
    get guards(){return R?R.guards.map(g=>g&&alive(g)?g.z:null):[];},
    get rings(){return rings;},get zones(){return zones;},get modal(){return boxOpen;},
    doorOpen,applyDoor(){if(doorSolid&&doorSolid.dead!==doorOpen()){doorSolid.dead=doorOpen();return true;}return false;},   /* Palast: Saaltor neu prüfen (danach G.refresh) */
    hitGate,spawnGuard(i){return R&&data().stage===2?spawnGuard(i):null;},
    /* springt zu einem Abschnitt (0 Mauer, 1 Hof, 2 Türme, 3 Thronsaal, 4 Frieden), ohne Belohnung */
    skip(n){const d=data();n=G.clamp(n|0,0,4);d.stage=n;d.wavesDone=n>0;if(n>=1)d.wallDone=true;d.towers=n>=3?[1,1,1,1]:[0,0,0,0];if(n>=3)d.towersEver=true;if(n>=4){d.won=true;d.crown=true;}
      if(n>=3)try{const p=pal();if(p&&p.solveAll)p.solveAll(true);}catch(e){err(e);}   // Abkürzung für Tests: Palast gilt als geschafft
      if(!here())return n;clearRun();applyStage();if(n===0)R.wallOn=false;return n;},
    spawnBoss(){if(!here()||!R)return null;if(data().stage!==3)this.skip(3);const c=spawnKing();return c&&c.z;},
    trickNow(){if(R)for(const c of[R.king,...R.guards])if(c&&alive(c)&&!c.tk)c.trickT=0;},
    replay,talk,closeBox,openFinal,
    /* Mehrspieler (13.12.): eigener Spielstand ohne die Sicht des Gastgebers, Stand des Gastgebers (nur beim Gast), Test-Schalter */
    real(){return realData();},get net(){return NV;},netOn,pushState(){pushState(true);},
    wavesNow(){if(!R||!here()||netOn())return false;R.wallOn=true;gateReady(true);return true;}
  };
});
