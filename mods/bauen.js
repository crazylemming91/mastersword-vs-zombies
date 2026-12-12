/* Mod „bauen“ (3.12.): Treppen, Türen und Fenster für den Bau-Modus von mods/mining.js.
   Herstellen an der Werkbank im Lager (Stein, Eisenerz, Steinblöcke). Im Bau-Modus (Taste G, Handy „Bauen“) wählt man oben
   das Teil: Block, Treppe, Tür oder Fenster. Q wechselt das Teil, R dreht es (am Handy die Knöpfe in der Leiste oben).
   Treppen kann man hochlaufen (zum Beispiel auf die eigene Mauer). Türen öffnet und schließt man mit E (Handy: gelber Hinweis).
   Durch geschlossene Türen und durch Fenster kommen Zombies nicht, sie können sie aber wie Steinblöcke einschlagen.
   Gespeichert wie die Steinblöcke: G.data('bauen').pcs[welt]. Alle Zahlen sind Vorschläge. Für Tests: G.shared.bauen */
MVZ.mod('bauen',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G,hyp=Math.hypot,H=2;
  const MN=()=>G.shared.mining;

  /* ================= Stellschrauben (Vorschlag) ================= */
  const CFG={
    max:30,                 // Bauteile pro Welt (zusätzlich zu den 40 Steinblöcken)
    hpMul:{tuer:2,fenster:1,treppe:1},   // Leben im Vergleich zu einem Steinblock dieser Welt
    step:.6,                // so hoch steigt man von selbst auf eine Kante
    refresh:.4,
    zombie:{near:1.1,still:1.5,move:.35,part:.2,big:5,melee:1.7},
    ach:{placed:10}
  };
  const KINDS={
    treppe:{id:'treppe',name:'Treppe',plural:'Treppen',col:'#b9bec4',txt:'Zwei Felder lang. Damit kommst du auf deine Mauer.',cost:{steinblock:2,stein:1}},
    tuer:{id:'tuer',name:'Tür',plural:'Türen',col:'#9a6332',txt:'Mit E auf und zu. Zombies kommen nicht durch, wenn sie zu ist.',cost:{stein:3,eisenerz:2}},
    fenster:{id:'fenster',name:'Fenster',plural:'Fenster',col:'#8fd3ff',txt:'Du siehst durch, aber niemand kommt durch.',cost:{stein:2,eisenerz:1}}};
  const ORDER=['block','treppe','tuer','fenster'];
  for(const k in KINDS){const d=KINDS[k];G.matDef(k,d.name,d.col,d.txt+' Bau-Modus: Taste G oder Knopf „Bauen“');}
  const DIR=[[0,-1],[1,0],[0,1],[-1,0]];    // Drehung 0 bis 3: Richtung, in die die Treppe nach oben geht (0 = Norden)

  const DEF={pcs:{},placed:0,made:0,opened:0};
  function data(){const d=G.data('bauen',DEF);if(!d.pcs||typeof d.pcs!=='object'||Array.isArray(d.pcs))d.pcs={};return d;}
  const hidden=()=>!G.W||G.S.world>=6;

  /* ================= Zustand ================= */
  let pieces=[];          // {k,x,z,r,open,hp,max,sol:[],ang,gone}
  let sel=0,turn=0,dirty=false,lastRef=-9,brokeT=-99;
  const touch=()=>{dirty=true;};
  const building=()=>{const m=MN();return !!(m&&m.building);};
  const blockMax=()=>{const m=MN();if(!m)return 300;return m.CFG.build.hp*(m.CFG.build.fac[G.S.world]||1);};
  const kind=()=>ORDER[sel]||'block';
  const facing=()=>((Math.round(P.yaw/(Math.PI/2))%4)+4)%4;
  const rotNow=()=>(facing()+turn)&3;

  /* Felder eines Teils: Treppe zwei, sonst eins */
  function cells(k,x,z,r){if(k!=='treppe')return[[x,z]];const d=DIR[r&3];return[[x,z],[x+d[0],z+d[1]]];}
  function foot(p){const c=cells(p.k,p.x,p.z,p.r);let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9;for(const q of c){x0=Math.min(x0,q[0]);z0=Math.min(z0,q[1]);x1=Math.max(x1,q[0]+1);z1=Math.max(z1,q[1]+1);}return{x0,z0,x1,z1};}
  function pieceAt(ix,iz){for(const p of pieces){if(p.gone)continue;for(const c of cells(p.k,p.x,p.z,p.r))if(c[0]===ix&&c[1]===iz)return p;}return null;}
  /* Treppe: wie weit (0 bis 2) ist der Punkt vom unteren Rand weg? */
  function along(p,px,pz){const r=p.r&3;if(r===0)return(p.z+1)-pz;if(r===2)return pz-p.z;if(r===1)return px-p.x;return(p.x+1)-px;}
  /* Kasten entlang der Treppe von s0 bis s1 (quer ganz) */
  function sbox(p,s0,s1){const r=p.r&3,x=p.x,z=p.z;
    if(r===0)return[x,z+1-s1,x+1,z+1-s0];if(r===2)return[x,z+s0,x+1,z+s1];if(r===1)return[x+s0,z,x+s1,z+1];return[x+1-s1,z,x+1-s0,z+1];}

  /* ================= Hindernisse ================= */
  function makeSolids(p,add){
    const mk=add||((x0,z0,x1,z1,top,o)=>{const s=Object.assign({x0,z0,x1,z1,top},o);G.solids.push(s);return s;});
    p.sol=[];
    if(p.k==='treppe'){
      const f=foot(p),b=sbox(p,1,2);
      p.sol.push(mk(f.x0,f.z0,f.x1,f.z1,H,{zOnly:true,mn:true,bn:true}));          // Zombies laufen außen herum
      p.sol.push(mk(b[0],b[1],b[2],b[3],.6,{mn:true,bn:true}));                     // von der Seite kommt man oben nicht drauf
    }else if(p.k==='tuer'){
      const s=mk(p.x,p.z,p.x+1,p.z+1,H,{opaque:true,mn:true,bn:true});s.dead=!!p.open;p.sol.push(s);
    }else p.sol.push(mk(p.x,p.z,p.x+1,p.z+1,H,{mn:true,bn:true}));
  }
  function dropSolids(p){for(const s of p.sol||[]){s.dead=true;const j=G.solids.indexOf(s);if(j>=0)G.solids.splice(j,1);}p.sol=[];}
  function store(){if(hidden())return;data().pcs[G.S.world]=pieces.filter(p=>!p.gone).map(p=>[p.k,p.x,p.z,p.r,p.open?1:0,Math.max(1,Math.round(p.hp))]);}
  HOOK.solids.push((add,world)=>{
    pieces=[];if(world>=6)return;
    const list=data().pcs[world],used={},m=MN(),mx=blockMax();
    if(!Array.isArray(list))return;
    for(const e of list){
      if(pieces.length>=CFG.max)break;
      if(!Array.isArray(e)||!KINDS[e[0]])continue;
      const p={k:e[0],x:e[1]|0,z:e[2]|0,r:(e[3]|0)&3,open:!!e[4],ang:e[4]?1:0,gone:false};
      p.max=mx*(CFG.hpMul[p.k]||1);p.hp=Math.min(p.max,e[5]>0?e[5]:p.max);
      const cs=cells(p.k,p.x,p.z,p.r);let bad=false;
      for(const c of cs){const key=c[0]+','+c[1];if(used[key]||c[0]<1||c[1]<1||c[0]>=G.WX-1||c[1]>=G.WZ-1||G.tileAt(c[0]+.5,c[1]+.5)!=='G'||G.inLager(c[0]+.5,c[1]+.5))bad=true;
        if(m&&m.blocks.some(b=>b.x===c[0]&&b.z===c[1]))bad=true;}
      if(bad)continue;
      for(const c of cs)used[c[0]+','+c[1]]=true;
      makeSolids(p,add);pieces.push(p);
    }
  });

  /* ================= Boden: Treppen hoch, oben auf Mauern laufen ================= */
  function ground(x,z,y){
    let g=-Infinity;
    if(hidden())return g;
    for(const p of pieces){
      if(p.gone||Math.abs(p.x+.5-x)>2.6||Math.abs(p.z+.5-z)>2.6)continue;
      if(p.k==='treppe'){const f=foot(p);if(x<f.x0||x>f.x1||z<f.z0||z>f.z1)continue;const h=G.clamp(along(p,x,z)/1.6,0,1)*H;if(y>=h-CFG.step&&h>g)g=h;}
      else if(x>=p.x&&x<=p.x+1&&z>=p.z&&z<=p.z+1&&!(p.k==='tuer'&&p.open)&&y>=H-CFG.step)g=Math.max(g,H);
    }
    const m=MN();
    if(m&&y>=H-CFG.step)for(const b of m.blocks)if(x>=b.x&&x<=b.x+1&&z>=b.z&&z<=b.z+1){g=Math.max(g,H);break;}
    return g;
  }
  if(G.GROUNDX)G.GROUNDX.push(ground);

  /* ================= Setzen, Abbauen, Türen ================= */
  function why(ix,iz){
    const k=kind(),K=KINDS[k],m=MN();if(!K||!m)return'Hier nicht.';
    if(G.matCount(k)<1)return'Du hast keine '+K.plural+'. An der Werkbank im Lager machst du welche.';
    if(pieces.filter(p=>!p.gone).length>=CFG.max)return'Mehr als '+CFG.max+' Bauteile gehen in einer Welt nicht.';
    for(const c of cells(k,ix,iz,rotNow())){const w=m.why(c[0],c[1],true);if(w)return w;}
    return'';
  }
  function place(ix,iz){
    const w=why(ix,iz);if(w){G.toast(w);G.SND.no();return false;}
    const k=kind(),p={k,x:ix,z:iz,r:rotNow(),open:false,ang:0,gone:false};
    p.max=blockMax()*(CFG.hpMul[k]||1);p.hp=p.max;
    makeSolids(p);pieces.push(p);G.mat(k,-1);
    const d=data();d.placed++;store();touch();
    G.beep(k==='fenster'?700:k==='tuer'?300:180,.08,'square',.05,-60);G.noise(.08,.16,k==='fenster'?2600:700);
    const f=foot(p);G.puff((f.x0+f.x1)/2,.4,(f.z0+f.z1)/2,k==='fenster'?[.7,.9,1]:k==='tuer'?[.6,.4,.2]:[.62,.64,.67],8);
    if(!G.matCount(k)){const j=ORDER.findIndex(q=>cnt(q)>0);if(j>=0)sel=j;drawBar(true);}
    return true;
  }
  function drop(p){if(!p||p.gone)return false;p.gone=true;dropSolids(p);const i=pieces.indexOf(p);if(i>=0)pieces.splice(i,1);store();touch();return true;}
  function remove(p){
    if(!drop(p))return false;G.mat(p.k,1);
    G.beep(240,.07,'square',.04,120);const f=foot(p);G.puff((f.x0+f.x1)/2,1,(f.z0+f.z1)/2,[.62,.64,.67],6);drawBar(true);
    return true;
  }
  function hurt(p,d){
    if(!p||p.gone||!(d>0))return false;
    p.hp-=d;
    if(p.hp<=0){
      drop(p);const f=foot(p);G.puff((f.x0+f.x1)/2,1,(f.z0+f.z1)/2,p.k==='fenster'?[.75,.92,1]:[.55,.38,.2],22);
      if(p.k==='fenster'){G.noise(.3,.4,3200);G.beep(1400,.2,'triangle',.05,-900);}else{G.noise(.35,.4,600);G.beep(110,.25,'sawtooth',.06,-60);}
      if(Math.abs(G.time-brokeT)>6){brokeT=G.time;G.toast(p.k==='fenster'?'Die Zombies haben ein Fenster eingeschlagen!':'Die Zombies haben eine Tür eingeschlagen!');}
      return true;
    }
    if(Math.random()<.3)store();
    return false;
  }
  function toggleDoor(p){
    if(!p||p.gone||p.k!=='tuer')return false;
    if(p.open){
      const cx=p.x+.5,cz=p.z+.5,inside=(x,z)=>Math.abs(x-cx)<.85&&Math.abs(z-cz)<.85;
      if(inside(P.x,P.z)){G.toast('Du stehst in der Tür. Geh erst einen Schritt zur Seite.');G.SND.no();return false;}
      for(const z of G.zombies)if(!z.dead&&!(z.dying>0)&&inside(z.x,z.z)){G.toast('Ein Zombie steht in der Tür!');G.SND.no();return false;}
    }
    p.open=!p.open;for(const s of p.sol)s.dead=p.open;
    if(p.open)data().opened++;
    G.beep(p.open?330:220,.09,'triangle',.05,p.open?120:-80);G.noise(.12,.12,500);
    store();touch();return true;
  }
  /* Ein Hinweis für alle Türen: er wandert zur nächsten Tür */
  const DOOR={id:'bauen-tuer',x:-999,z:-999,r:2.3,txt:'Rechtsklick: Tür öffnen',tt:'Antippen: Tür öffnen',p:null,use(it){toggleDoor(it.p);}};
  HOOK.interact.push(w=>w>=6?[]:[DOOR]);
  function nearDoor(){
    let best=null,bd=2.3;
    for(const p of pieces){if(p.gone||p.k!=='tuer')continue;const d=hyp(p.x+.5-P.x,p.z+.5-P.z);if(d<bd){bd=d;best=p;}}
    DOOR.p=best;
    if(best){DOOR.x=best.x+.5;DOOR.z=best.z+.5;const t=best.open?'Tür schließen':'Tür öffnen';DOOR.txt='Rechtsklick: '+t;DOOR.tt='Antippen: '+t;}
    else{DOOR.x=-999;DOOR.z=-999;}
  }

  /* ================= Zielen (für mining.js) ================= */
  function rayBox(ox,oy,oz,dx,dy,dz,x0,y0,z0,x1,y1,z1){
    let t0=0,t1=1e9,a,b,t;
    for(const[o,d,l,h]of[[ox,dx,x0,x1],[oy,dy,y0,y1],[oz,dz,z0,z1]]){
      if(Math.abs(d)<1e-9){if(o<l||o>h)return -1;continue;}
      a=(l-o)/d;b=(h-o)/d;if(a>b){t=a;a=b;b=t;}if(a>t0)t0=a;if(b<t1)t1=b;if(t0>t1)return -1;}
    return t0;
  }
  function aimPiece(ox,oy,oz,dx,dy,dz,maxT){
    let best=null,bt=maxT;
    for(const p of pieces){if(p.gone)continue;const f=foot(p);if(hyp((f.x0+f.x1)/2-ox,(f.z0+f.z1)/2-oz)>8)continue;
      const t=rayBox(ox,oy,oz,dx,dy,dz,f.x0,0,f.z0,f.x1,p.k==='treppe'?1.3:H,f.z1);if(t>=0&&t<bt){bt=t;best=p;}}
    return best;
  }

  /* ================= Zeichnen ================= */
  const C={st:[.74,.76,.8],st2:[.62,.64,.68],st3:[.84,.86,.9],wood:G.hex('#8a5a2c'),wood2:G.hex('#6b4526'),iron:[.25,.26,.3],glass:[.62,.85,1],frame:G.hex('#7a5230')};
  function drawStair(m,p,col,a){
    /* vier Stufen, je 0,4 tief und 0,5 hoch; die oberste ist ein Absatz (so steht man oben schon auf voller Höhe) */
    for(let i=0;i<4;i++){const s0=i*.4,s1=i<3?s0+.4:2,b=sbox(p,s0,2),top=(i+1)*.5,e=sbox(p,s0,s1);
      if(a)m.box(null,e[0],0,e[1],e[2],top,e[3],col,a);
      else{m.box(null,b[0],i*.5,b[1],b[2],top-.06,b[3],i%2?C.st:C.st2,1,G.T_STEIN);m.box(null,e[0],top-.06,e[1],e[2],top,e[3],C.st3);}}
  }
  function baseM(p){return M.mul(M.mul(M.tr(p.x+.5,0,p.z+.5),M.ry(-(p.r&3)*Math.PI/2)),M.tr(-.5,0,-.5));}
  function drawDoor(m,p,ghost,a){
    const B=baseM(p);
    if(ghost){m.box(B,0,0,.38,1,H,.62,ghost,a);return;}
    m.box(B,0,0,.36,.1,H,.64,C.frame);m.box(B,.9,0,.36,1,H,.64,C.frame);m.box(B,0,1.88,.36,1,H,.64,C.frame);
    m.box(B,0,0,.34,1,.04,.66,C.st2);
    const D=M.mul(M.mul(B,M.tr(.1,0,.5)),M.ry(-p.ang*Math.PI*.48));
    m.box(D,0,.04,-.05,.8,1.86,.05,C.wood);
    for(const y of[.3,1.5])m.box(D,.02,y,-.065,.78,y+.1,.065,C.iron);
    for(const u of[.25,.55])m.box(D,u,.08,-.06,u+.03,1.82,.06,C.wood2);
    m.box(D,.66,.92,-.1,.72,1.02,.1,[.85,.72,.3]);
    if(p.hp<p.max*.5)m.box(D,.3,1.1,-.07,.42,1.13,.07,[.1,.1,.1]);
  }
  function drawWindow(m,mt,p,ghost,a){
    const B=baseM(p);
    if(ghost){m.box(B,0,0,.38,1,H,.62,ghost,a);return;}
    m.box(B,0,0,.3,1,.55,.7,C.st2,1,G.T_STEIN);m.box(B,-.01,.5,.28,1.01,.58,.72,C.st3);
    m.box(B,0,.55,.4,.1,H,.6,C.frame);m.box(B,.9,.55,.4,1,H,.6,C.frame);m.box(B,0,1.86,.4,1,H,.6,C.frame);
    m.box(B,.47,.58,.46,.53,1.86,.54,C.frame);m.box(B,.1,1.18,.46,.9,1.24,.54,C.frame);
    const f=p.hp/p.max;mt.box(B,.1,.58,.48,.9,1.86,.52,f<.5?[.8,.9,.95]:C.glass,.32);
    if(f<.5){m.box(B,.2,1.3,.47,.45,1.33,.53,[.9,.95,1]);m.box(B,.6,.8,.47,.63,1.1,.53,[.9,.95,1]);}
  }
  function drawPiece(m,mt,p){if(p.k==='treppe')drawStair(m,p);else if(p.k==='tuer')drawDoor(m,p);else drawWindow(m,mt,p);}
  HOOK.render.push((dyn,dynT)=>{
    if(hidden()||!pieces.length)return;
    for(const p of pieces){if(p.gone||Math.abs(p.x-P.x)>90||Math.abs(p.z-P.z)>90)continue;
      if(p.k==='tuer'){const t=p.open?1:0;if(p.ang!==t)p.ang=t>p.ang?Math.min(t,p.ang+.08):Math.max(t,p.ang-.08);}
      drawPiece(dyn,dynT,p);}
  });
  /* Vorschau und Markierung, aufgerufen vom Bau-Modus (mining.js) */
  function drawAim(dyn,dynT,aim){
    if(aim.pc){const f=foot(aim.pc),h=aim.pc.k==='treppe'?2:H;dynT.box(null,f.x0-.04,0,f.z0-.04,f.x1+.04,h+.04,f.z1+.04,[1,.82,.25],.38);return;}
    const k=kind(),c=aim.why?[1,.2,.16]:[.3,1,.42],p={k,x:aim.ix,z:aim.iz,r:rotNow()};
    if(k==='treppe')drawStair(dynT,p,c,.42);else if(k==='tuer')drawDoor(dynT,p,c,.42);else drawWindow(dynT,dynT,p,c,.42);
    const f=foot(p);dyn.box(null,f.x0,0,f.z0,f.x1,.045,f.z0+.06,c);dyn.box(null,f.x0,0,f.z1-.06,f.x1,.045,f.z1,c);dyn.box(null,f.x0,0,f.z0,f.x0+.06,.045,f.z1,c);dyn.box(null,f.x1-.06,0,f.z0,f.x1,.045,f.z1,c);
    if(k==='treppe'){const d=DIR[p.r],cx=(f.x0+f.x1)/2,cz=(f.z0+f.z1)/2;dynT.box(null,cx+d[0]*.6-.1,2.1,cz+d[1]*.6-.1,cx+d[0]*.6+.1,2.3,cz+d[1]*.6+.1,[1,1,1],.8);}
  }

  /* ================= Leiste im Bau-Modus ================= */
  G.css('#bnBar{position:absolute;left:50%;top:64px;transform:translateX(-50%);z-index:30;pointer-events:auto;padding:6px 8px;max-width:calc(100vw - 24px);box-sizing:border-box;font:700 13px var(--f-body,system-ui);color:var(--paper,#fff);border-color:var(--gold,#f4c430);display:flex;gap:5px;align-items:center;flex-wrap:wrap;justify-content:center}'+
    '#bnBar[hidden]{display:none}#bnBar button{min-width:44px;min-height:40px;padding:3px 9px;font:700 13px var(--f-body,system-ui);border-radius:9px;border:2px solid rgba(255,255,255,.3);background:rgba(20,26,22,.82);color:#fff;cursor:pointer;display:flex;flex-direction:column;align-items:center;line-height:1.1}'+
    '#bnBar button small{font-size:11px;opacity:.75;font-weight:600}#bnBar button.on{border-color:var(--gold,#f4c430);background:#3d3415;color:var(--gold,#f4c430)}#bnBar button.empty{opacity:.45}#bnBar .k{font-size:11px;opacity:.6;margin-left:2px}'+
    'body.touch #bnBar{top:40px;padding:3px 4px;gap:3px;flex-wrap:nowrap}body.touch #bnBar button{min-height:38px;min-width:40px;padding:2px 6px;font-size:11px}body.touch #bnBar button small{font-size:10px}body.touch #bnBar .k{display:none}');
  let bar=null,barSig='';
  const LBL={block:'Block',treppe:'Treppe',tuer:'Tür',fenster:'Fenster'};
  function cnt(k){return G.matCount(k==='block'?'steinblock':k);}
  function drawBar(force){
    const on=building()&&!hidden();
    if(!on){if(bar&&!bar.hidden)bar.hidden=true;return;}
    if(!bar){
      bar=G.hud('<div id="bnBar" class="plate" hidden></div>');
      bar.addEventListener('pointerdown',e=>{const b=e.target.closest('button[data-a]');if(!b)return;e.preventDefault();e.stopPropagation();
        try{const a=b.dataset.a;if(a==='rot')rotate();else choose(+a);}catch(err){console.error('Mod-Fehler',err);}});
      bar.addEventListener('mousedown',e=>e.stopPropagation());
    }
    const sig=sel+'|'+turn+'|'+ORDER.map(cnt).join(',');
    bar.hidden=false;if(!force&&sig===barSig)return;barSig=sig;
    bar.innerHTML=ORDER.map((k,i)=>'<button type="button" data-a="'+i+'" class="'+(i===sel?'on':'')+(cnt(k)?'':' empty')+'">'+LBL[k]+'<small>'+cnt(k)+'</small></button>').join('')+
      '<button type="button" data-a="rot">Drehen<small>'+(G.touch?'&nbsp;':'R')+'</small></button><span class="k">Q: Teil</span>';
  }
  function choose(i){sel=((i%ORDER.length)+ORDER.length)%ORDER.length;G.beep(560,.04,'triangle',.03);drawBar(true);}
  function rotate(){turn=(turn+1)&3;G.beep(600,.05,'triangle',.03);drawBar(true);}
  addEventListener('keydown',e=>{
    if(!building()||G.state!=='play'||e.repeat||(e.target&&e.target.tagName==='INPUT'))return;
    if(e.code==='KeyQ'){choose(sel+1);e.preventDefault();e.stopImmediatePropagation();}
    else if(e.code==='KeyR'){rotate();e.preventDefault();e.stopImmediatePropagation();}
  },true);

  /* ================= Erweiterung für mining.js ================= */
  const ext={
    active(){return kind()!=='block'&&!hidden();},
    can(){return !hidden()&&(pieces.length>0||ORDER.some(k=>k!=='block'&&G.matCount(k)>0));},
    occupied(ix,iz){return !!pieceAt(ix,iz);},
    aim:aimPiece,why,place,remove,draw:drawAim,
    hud(){const m=MN();if(kind()==='block')return'Bau-Modus: Block · '+G.matCount('steinblock')+' übrig · '+(m?m.blocks.length:0)+' von '+(m?m.CFG.build.max:40)+' gesetzt';
      const K=KINDS[kind()];return'Bau-Modus: '+K.name+' · '+G.matCount(kind())+' übrig · '+pieces.length+' von '+CFG.max+' Bauteilen';}
  };

  /* ================= Rezepte an der Werkbank ================= */
  (function(){const m=MN();if(!m||!m.RECIPES)return;
    for(const k of['treppe','tuer','fenster']){const K=KINDS[k];
      m.RECIPES.push({id:k,col:K.col,name:()=>'1 '+K.name,txt:K.txt,cost:K.cost,
        make(n){G.mat(k,n);data().made+=n;return'+'+n+' '+(n===1?K.name:K.plural)+'. Im Bau-Modus oben auswählen.';}});}
  })();

  /* ================= Ablauf ================= */
  HOOK.update.push(dt=>{
    if(dirty&&Math.abs(G.time-lastRef)>=CFG.refresh){dirty=false;lastRef=G.time;G.refresh();}
    if(hidden())return;
    nearDoor();
    drawBar(false);
  });
  const ZB=CFG.zombie;
  HOOK.zombie.push((z,dt,sees,dist)=>{
    if(!pieces.length||!(z.aggro||z.td)||z.t.flee){z.bnT=0;return;}
    if(z.bnX===undefined||hyp(z.x-z.bnX,z.z-z.bnZ)>ZB.move){z.bnX=z.x;z.bnZ=z.z;z.bnT=0;return;}
    z.bnT=(z.bnT||0)+dt;if(z.bnT<ZB.still)return;
    z.bnC=(z.bnC||0)-dt;let p=z.bnP;
    if(!p||p.gone||(p.k==='tuer'&&p.open)||z.bnC<=0){
      z.bnC=.3;p=null;let bd=ZB.near;
      for(const q of pieces){if(q.gone||q.k==='treppe'||(q.k==='tuer'&&q.open))continue;const d=G.distBox(z.x,z.z,q.sol[0]);if(d<bd){bd=d;p=q;}}
      z.bnP=p;
    }
    if(!p)return;
    if(z.aggro&&dist<ZB.melee&&!G.losBlocked(z.x,z.z,P.x,P.z))return;
    const dps=ZB.part*z.t.dmg*(z.mul||1)*MOD.zDmg*((z.t.size||1)>1?ZB.big:1);
    z.bnH=(z.bnH||0)-dt;
    if(z.bnH<=0){z.bnH=.55;z.yaw=Math.atan2(p.x+.5-z.x,p.z+.5-z.z);G.puff((p.x+.5+z.x)/2,1.1,(p.z+.5+z.z)/2,p.k==='fenster'?[.75,.92,1]:[.6,.42,.25],4);if(dist<26)G.noise(.07,.14,p.k==='fenster'?2200:420);}
    if(hurt(p,dps*dt))z.bnP=null;
  });
  HOOK.world.push(()=>{dirty=false;barSig='';drawBar(true);});
  HOOK.start.push(()=>{data();turn=0;barSig='';});

  /* ================= Inventar „Sachen“ ================= */
  if(G.tabExt)G.tabExt('istuff',()=>{
    let h=G.grp('Bauteile');
    for(const k of['treppe','tuer','fenster']){const K=KINDS[k];
      h+=G.row(false,G.swt(K.col),K.name+' · '+G.matCount(k)+' Stück',K.txt+' Herstellen an der Werkbank: '+Object.keys(K.cost).map(c=>K.cost[c]+' '+G.matName(c)).join(' und ')+'.','');}
    return h;
  });
  if(G.achDef)G.achDef('bnHaus','Hausbauer','Setze '+CFG.ach.placed+' Treppen, Türen oder Fenster',()=>data().placed>=CFG.ach.placed,2);

  /* ================= Schnittstelle ================= */
  G.shared.bauen={CFG,KINDS,ORDER,ext,ground,
    get pieces(){return pieces;},get sel(){return kind();},set sel(k){const i=ORDER.indexOf(k);if(i>=0)choose(i);},
    get turn(){return turn;},set turn(v){turn=v&3;},rot:rotNow,
    why,place,remove(x,z){return remove(pieceAt(x,z));},at:pieceAt,toggle(x,z){return toggleDoor(pieceAt(x,z));},hit(x,z,d){return hurt(pieceAt(x,z),d);},
    door:DOOR,choose,rotate,data};
});
