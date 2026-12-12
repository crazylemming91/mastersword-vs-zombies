/* Flucht vor 125 Zombies (Idee des Erfinders, Fotos 17868 und 17869 vom 9.12.) als Party-Spiel Nr. 31.
   Grund für die Party-Liste: Wunsch des Vaters, Minispiele in der Liste statt als eigene Knöpfe („nicht einzeln da stehen“).
   Ab Spieler-Level 2. Nicht im Zufallsspiel und nicht beim Party-Abend (lang, eigene große Belohnung).
   Karte nach der Zeichnung, von oben nach unten durch 3 Abschnitte: Start oben links (dort kommen die Zombies her), Schlüssel öffnen die Türen,
   wackelige Brücke über einen Abgrund, „Nicht Grün berühren“ (Gift-Boden), Ausgang unten links.
   125 Zombies in 3 Wellen. Vor jeder Welle eine Pause mit Schnellshop (Shop 1, 2, 3 genau nach Foto 17869).
   Du hast 100 Leben (nur in diesem Spiel), ein Zombie hat 200 Leben und macht 12 Schaden. +150 Spiel-Münzen pro Kill.
   Ziel erreicht: 100.000 echte Münzen. Alle Zahlen, die nicht vom Erfinder sind, sind Vorschläge (im Code markiert).
   Eigene Hochebene im Meer der Party-Insel: x 4 bis 40, z 4 bis 76. Für Tests: G.shared.flucht (ganz unten). */
MVZ.mod('flucht',function(G){
  'use strict';
  const {HOOK,M,P}=G,SH=G.shared,hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd;
  const err=e=>console.error('Mod-Fehler',e);
  const PT=SH.party;if(!PT){console.warn('flucht: Party-Insel fehlt');return;}

  /* ================= Werte ================= */
  const CFG={
    LEVEL:2,HP:100,ZHP:200,ZDMG:12,KILL:150,TOTAL:125,REWARD:100000,   // Erfinder
    WAVES:[40,40,45],            // Vorschlag: 125 Zombies in 3 Wellen
    TIME:600,                    // Vorschlag: 10 Minuten
    PAUSE:30,                    // Vorschlag: Pause mit Schnellshop, höchstens 30 s (oder alle drücken „Weiter“)
    FIST:5,                      // Vorschlag: ohne Schwert
    RANGE:2.8,MAXHIT:3,          // Vorschlag: Schlag trifft bis zu 3 Zombies vor dir
    ZCD:[1.3,1,.85],ZSP:[2.8,3.2,3.7],   // Vorschlag: Zombie-Tempo und Schlag-Pause nach Gegner-Stufe
    ALIVE:50,SPAWN:3,DELAY:3,    // Vorschlag: höchstens 50 gleichzeitig, 3 pro Sekunde, erste nach 3 s (Welle 2 und 3)
    DELAY1:[7,6,5],SPAWN1:[1.5,2,2.5],   // Vorschlag 12.12. (Prüfbericht): Welle 1 kommt später und langsamer (leicht/mittel/schwer), vorher „Lauf los!“ mit Countdown
    POISON:5,POISON_T:.5,        // Vorschlag: Gift-Boden 5 Schaden alle 0,5 s
    FALL:15,                     // Vorschlag: Sturz in den Abgrund kostet 15 Leben
    DAY_REWARD:1,LATER:5000      // Vorschlag: 100.000 Münzen einmal am Tag, danach 5.000
  };
  /* Schnellshops (Erfinder, Foto 17869) */
  const SW=[{id:'faust',name:'Faust',dmg:CFG.FIST},{id:'holz',name:'Holzschwert',dmg:10,cost:0,shop:1,col:'#a8743f'},{id:'stein',name:'Steinschwert',dmg:25,cost:100,shop:1,col:'#9a9a9a'},
    {id:'eisen',name:'Eisenschwert',dmg:50,cost:250,shop:1,col:'#dfe4ea'},{id:'dia',name:'Diamantschwert',dmg:125,cost:500,shop:2,col:'#4fe0e6'}];
  const ITEMS=[
    {id:'sw1',shop:1,sw:1},{id:'sw2',shop:1,sw:2},{id:'sw3',shop:1,sw:3},
    {id:'ap',shop:1,name:'Apfel',n:5,cost:5,heal:5,col:'#e0453c',txt:'5 Stück, heilt je 5'},
    {id:'br',shop:1,name:'Brot',n:10,cost:100,heal:20,col:'#c9873a',txt:'10 Stück, heilt je 20'},
    {id:'sw4',shop:2,sw:4},
    {id:'m2',shop:2,name:'Multiplikator x2',cost:250,mul:2,col:'#f4c430',txt:'Doppelte Münzen pro Kill'},
    {id:'m4',shop:2,name:'Multiplikator x4',cost:1000,mul:4,col:'#ff8a3d',txt:'Vierfache Münzen pro Kill'},
    {id:'ga',shop:3,name:'Goldapfel',cost:300,extra:100,col:'#ffd24a',txt:'+100 Leben extra'},
    {id:'gm',shop:3,name:'Goldmöhre',cost:500,extra:150,col:'#ff9f1a',txt:'+150 Leben extra'}];
  const DK=t=>{try{return SH.diff?SH.diff.k(t):t[0];}catch(e){return t[0];}};

  /* ================= Karte (18 mal 36 Kästchen zu 2 Blöcken) ================= */
  const W=18,H=36,CS=2,X0=4,Z0=4;
  /* # Wand, . Boden, g Gift-Boden (nicht Grün berühren!), = Abgrund, b wackelige Brücke, 1 2 3 Schlüssel, D E Türen, X Ausgang,
     S Start, Z Zombie-Tor, $ Schnellshop-Stand */
  const MAP=[
    '##################',
    '#ZZ...gggg.1.gg.$#',
    '#ZZ...gggg...gg..#',
    '#gg........gg....#',
    '#gggg..##..gg..gg#',
    '#.S...gg#......gg#',
    '#..gg.gg#..gggg..#',
    '#..gg.........g..#',
    '#gggggggg..gg....#',
    '###############DD#',
    '#.....gg.....gg..#',
    '#..2..gg..ggggg..#',
    '#Z..g...........g#',
    '#=============bb=#',
    '#=============bb=#',
    '#..gggg.....gg..Z#',
    '#..g..g..gg......#',
    '#ggg.....gg..ggg.#',
    '#Z...g.........g.#',
    '#######EE#########',
    '#Z.......ggg.....#',
    '#..gg.....g...gg.#',
    '#..gg..g..g......#',
    '#......g..gggg..g#',
    '#gggg..g.........#',
    '#......gggg..g...#',
    '#.gg.......g.g.gg#',
    '#.gg..gg.....g...#',
    '#......gg..ggg...#',
    '#..g.........g.gg#',
    '#..g..gggg.....3.#',
    '#..g.....g..ggg..#',
    '#..gggg..g.....ZZ#',
    '#.........g....ZZ#',
    '#..g.gggggg......#',
    '#XX###############'];
  if(MAP.length!==H||MAP.some(r=>r.length!==W))console.error('Mod-Fehler','flucht: Karte hat nicht 18 mal 36 Zeichen');
  const inM=(c,r)=>c>=0&&r>=0&&c<W&&r<H;
  const at=(c,r)=>inM(c,r)?MAP[r][c]:'#';
  const cOf=x=>Math.floor((x-X0)/CS),rOf=z=>Math.floor((z-Z0)/CS);
  const cxc=c=>X0+c*CS+CS/2,czc=r=>Z0+r*CS+CS/2;
  const AREA={x0:X0,z0:Z0,x1:X0+W*CS,z1:Z0+H*CS};
  const onIsle=()=>G.S&&G.S.world===PT.idx;
  const inArea=(x,z)=>x>=AREA.x0-4&&x<=AREA.x1+4&&z>=AREA.z0-4&&z<=AREA.z1+4;
  const find=ch=>{const o=[];for(let r=0;r<H;r++)for(let c=0;c<W;c++)if(MAP[r][c]===ch)o.push({c,r,x:cxc(c),z:czc(r)});return o;};
  const mid=l=>({x:l.reduce((a,q)=>a+q.x,0)/l.length,z:l.reduce((a,q)=>a+q.z,0)/l.length,c:l[0].c,r:l[0].r,cells:l});
  const KEYS=[find('1')[0],find('2')[0],find('3')[0]];
  const DOORS=[mid(find('D')),mid(find('E')),mid(find('X'))];    // Tür 1, Tür 2, Ausgang
  const DOORROW=[9,19,35];
  const START=find('S')[0];
  /* Eingang jedes Abschnitts (dorthin geht es nach einem Sturz) */
  const CP=[{x:START.x,z:START.z},{x:DOORS[0].x,z:czc(10)+.4},{x:DOORS[1].x,z:czc(20)+.4}];
  const SPAWNS=[0,1,2].map(s=>find('Z').filter(q=>secOfRow(q.r)===s));
  function secOfRow(r){return r<=9?0:r<=19?1:2;}
  const secOf=z=>secOfRow(clamp(rOf(z),0,H-1));
  const BRIDGE=find('b');
  const BZ0=Math.min(...BRIDGE.map(q=>q.z))-1,BZ1=Math.max(...BRIDGE.map(q=>q.z))+1,BX0=Math.min(...BRIDGE.map(q=>q.x))-1,BX1=Math.max(...BRIDGE.map(q=>q.x))+1;
  const NPL=8;   // Bretter der Brücke (je 0,5 lang)
  /* Wackel-Brücke: Brett k fällt kurz weg. Hängt nur von der Spielzeit ab, damit alle Geräte dasselbe sehen. Vorschlag: alle 3,2 s, 0,7 s weg, 0,6 s vorher wackeln */
  function plank(k,t){const f=((t+k*.53)/3.2)%1;return f>.78?2:f>.6?1:0;}   // 0 fest, 1 wackelt, 2 weg
  const plankOf=z=>clamp(Math.floor((z-BZ0)/((BZ1-BZ0)/NPL)),0,NPL-1);
  let tNow=()=>{const c=PT.ctx;return c&&c.id==='flucht'?c.t:G.time;};
  function floorAt(x,z,y){const c=cOf(x),r=rOf(z);if(!inM(c,r))return -Infinity;const ch=MAP[r][c];
    if(ch==='=')return -Infinity;
    if(ch==='b'){if(plank(plankOf(z),tNow())===2)return -Infinity;return y>=-.6?0:-Infinity;}
    return y>=-.6?0:-Infinity;}
  if(G.GROUNDX)G.GROUNDX.push((x,z,y)=>onIsle()&&inArea(x,z)?floorAt(x,z,y):-Infinity);

  /* Zombies laufen über alles außer Wand, Abgrund, Stand und geschlossene Türen */
  const doorIdx=ch=>ch==='D'?0:ch==='E'?1:ch==='X'?2:-1;
  function zWalk(c,r,open){if(!inM(c,r))return false;const ch=MAP[r][c];if(ch==='#'||ch==='='||ch==='$')return false;const d=doorIdx(ch);if(d>=0)return !!(open&(1<<d))&&d<2;return true;}
  const dist=new Int16Array(W*H),QQ=new Int32Array(W*H);
  function flow(targets,open){dist.fill(-1);let h=0,t=0;for(const q of targets){const c=cOf(q.x),r=rOf(q.z);if(!inM(c,r))continue;const i=r*W+c;if(dist[i]<0){dist[i]=0;QQ[t++]=i;}}
    while(h<t){const u=QQ[h++],c=u%W,r=(u/W)|0;for(const d of[[1,0],[-1,0],[0,1],[0,-1]]){const c2=c+d[0],r2=r+d[1];if(!zWalk(c2,r2,open))continue;const v=r2*W+c2;if(dist[v]<0){dist[v]=dist[u]+1;QQ[t++]=v;}}}}

  /* ================= Daten ================= */
  const DEF={games:0,wins:0,kills:0,best:0,day:'',dayWins:0};
  const D=()=>G.data('flucht',DEF);
  const two=n=>(n<10?'0':'')+n;
  function today(){try{const p=SH.progress;if(p&&p.today){const t=String(p.today());if(/^\d{4}-\d\d-\d\d$/.test(t))return t;}}catch(e){}const n=new Date();return n.getFullYear()+'-'+two(n.getMonth()+1)+'-'+two(n.getDate());}
  const mmss=s=>{s=Math.max(0,Math.ceil(s));return Math.floor(s/60)+':'+two(s%60);};

  /* ================= Spieler ================= */
  const human=(ctx,i)=>{const p=ctx.pl[i];return !!p&&(!p.bot||!!p.sim);};
  const team=ctx=>ctx.pl.map((p,i)=>i).filter(i=>human(ctx,i));
  function hpos(ctx,i){const q=ctx.pos(i);return q?{x:q.x,z:q.z,y:q.y||0}:null;}
  const newStat=()=>({hp:CFG.HP,mx:CFG.HP,co:0,sw:0,mul:1,ap:0,br:0,st:'run',k:0,sec:0});
  function startSpot(ctx,i){const k=Math.max(0,team(ctx).indexOf(i));return{x:START.x+(k%2)*1.6-.4,z:START.z+Math.floor(k/2)*1.6,y:0,yaw:Math.PI};}
  function fanSpot(j){return{x:X0+1+j*1.4,z:AREA.z1+1.6,yaw:0};}

  /* ================= Spiel-Logik (nur Gastgeber) ================= */
  function setShop(ctx,lv){const s=ctx.s;s.ph='shop';s.pt=CFG.PAUSE;s.lv=lv;s.rd=ctx.pl.map(()=>0);ctx.fx({k:'shop',lv});}
  function startWave(ctx){const s=ctx.s,X=ctx.X,first=s.sec===0;s.ph='run';X.queue=CFG.WAVES[s.sec]||0;X.spT=first?DK(CFG.DELAY1):CFG.DELAY;X.rate=first?DK(CFG.SPAWN1):CFG.SPAWN;s.zc=+X.spT.toFixed(2);
    s.wv=s.sec+1;s.wl=X.queue;s.wd=0;ctx.fx({k:'wave',w:s.sec+1,c:X.queue,d:s.zc});}
  function spawnOne(ctx){const s=ctx.s,X=ctx.X,list=SPAWNS[s.sec];if(!list||!list.length)return false;
    let alive=0;for(const z of X.Z)if(z)alive++;if(alive>=CFG.ALIVE)return false;
    const sp=list[Math.floor(Math.random()*list.length)],slot=X.Z.findIndex(z=>!z);if(slot<0)return false;
    X.Z[slot]={x:sp.x+rnd(-.6,.6),z:sp.z+rnd(-.6,.6),yaw:0,hp:CFG.ZHP,cd:.5,sp:DK(CFG.ZSP)*rnd(.9,1.1),sec:s.sec};X.queue--;s.sp++;return true;}
  function hitPlayer(ctx,i,d,kind){const st=ctx.s.h[i];if(!st||st.st!=='run')return;st.hp=Math.max(0,st.hp-d);ctx.fx({k:'hurt',i,d,w:kind||''});
    if(st.hp<=0){st.st='dead';ctx.fx({k:'dead',i});checkEnd(ctx);}}
  function checkEnd(ctx){const s=ctx.s;if(team(ctx).every(i=>s.h[i].st!=='run'))ctx.X.endT=2.2;}
  function killZ(ctx,k,by){const X=ctx.X,z=X.Z[k];if(!z)return;X.Z[k]=null;const st=by>=0?ctx.s.h[by]:null;let c=0;
    if(st){c=CFG.KILL*st.mul;st.co+=c;st.k++;}ctx.s.kl++;ctx.s.wd++;ctx.fx({k:'die',x:+z.x.toFixed(1),z:+z.z.toFixed(1),i:by,c});}
  function attack(ctx,i,px,pz,yaw){const st=ctx.s.h[i];if(!st||st.st!=='run'||ctx.s.ph!=='run')return;const X=ctx.X;
    if(ctx.t-(X.atk[i]||-9)<.28)return;X.atk[i]=ctx.t;
    const fx=Math.sin(yaw),fz=-Math.cos(yaw),dmg=SW[st.sw].dmg,hits=[];
    X.Z.forEach((z,k)=>{if(!z)return;const dx=z.x-px,dz=z.z-pz,d=hyp(dx,dz);if(d<CFG.RANGE&&(d<.9||(dx*fx+dz*fz)/d>.35))hits.push([d,k]);});
    hits.sort((a,b)=>a[0]-b[0]);
    for(const [d,k] of hits.slice(0,CFG.MAXHIT)){const z=X.Z[k];z.hp-=dmg;const l=d||1;z.x+=(z.x-px)/l*.45;z.z+=(z.z-pz)/l*.45;z.cd=Math.max(z.cd,.35);
      ctx.fx({k:'hit',x:+z.x.toFixed(1),z:+z.z.toFixed(1),d:dmg,i});if(z.hp<=0)killZ(ctx,k,i);}}
  function buy(ctx,i,id){const s=ctx.s,st=s.h[i],it=ITEMS.find(q=>q.id===id);if(!st||!it||s.ph!=='shop'||it.shop>s.lv||st.st!=='run')return;
    const cost=it.sw!=null?SW[it.sw].cost:it.cost;let why='';
    if(it.sw!=null&&st.sw>=it.sw)why='Du hast schon ein gleich gutes Schwert.';
    else if(it.mul&&st.mul>=it.mul)why='Du hast schon diesen Multiplikator.';
    else if(st.co<cost)why='Dafür fehlen dir '+(cost-st.co)+' Münzen.';
    if(why){ctx.fx({k:'no',i,t:why});return;}
    st.co-=cost;
    if(it.sw!=null)st.sw=it.sw;else if(it.mul)st.mul=it.mul;else if(it.extra){st.mx+=it.extra;st.hp+=it.extra;}else if(it.id==='ap')st.ap+=it.n;else if(it.id==='br')st.br+=it.n;
    ctx.fx({k:'buy',i,id});}
  function eat(ctx,i,what){const st=ctx.s.h[i];if(!st||st.st!=='run')return;const it=ITEMS.find(q=>q.id===what);if(!it||!it.heal)return;
    if(st[what]<=0){ctx.fx({k:'no',i,t:'Du hast kein '+it.name+'.'});return;}if(st.hp>=st.mx){ctx.fx({k:'no',i,t:'Du hast volle Leben.'});return;}
    st[what]--;st.hp=Math.min(st.mx,st.hp+it.heal);ctx.fx({k:'eat',i,id:what});}
  function zombies(ctx,dt){const s=ctx.s,X=ctx.X,open=s.open,cd=DK(CFG.ZCD);
    const tg=[];for(const i of team(ctx)){if(s.h[i].st!=='run')continue;const q=hpos(ctx,i);if(q)tg.push({i,x:q.x,z:q.z,y:q.y});}
    X.fT-=dt;if(X.fT<=0){X.fT=.3;flow(tg,open);}
    const zs=X.Z;
    for(let k=0;k<zs.length;k++){const z=zs[k];if(!z)continue;if(z.cd>0)z.cd-=dt;
      let near=null,nd=1e9;for(const q of tg){const d=hyp(q.x-z.x,q.z-z.z);if(d<nd){nd=d;near=q;}}
      if(!near){continue;}
      let tx,tz;const c=cOf(z.x),r=rOf(z.z);
      if(nd<3.2){tx=near.x;tz=near.z;}
      else{const d0=inM(c,r)?dist[r*W+c]:-1;let best=d0<0?32000:d0,bc=-1,br=-1;
        for(const d of[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){const c2=c+d[0],r2=r+d[1];if(!inM(c2,r2))continue;const v=dist[r2*W+c2];if(v<0||v>=best)continue;
          if(d[0]&&d[1]&&(!zWalk(c+d[0],r,open)||!zWalk(c,r+d[1],open)))continue;best=v;bc=c2;br=r2;}
        if(bc<0)continue;tx=cxc(bc);tz=czc(br);}
      const dx=tx-z.x,dz=tz-z.z,d=hyp(dx,dz);
      if(d>.05&&nd>.75){const st=Math.min(d,z.sp*dt),nx=z.x+dx/d*st,nz=z.z+dz/d*st;
        if(zWalk(cOf(nx),rOf(z.z),open))z.x=nx;if(zWalk(cOf(z.x),rOf(nz),open))z.z=nz;z.yaw=Math.atan2(dx,dz);}
      else z.yaw=Math.atan2(near.x-z.x,near.z-z.z);
      if(nd<1.1&&z.cd<=0&&Math.abs((near.y||0))<1){z.cd=cd;hitPlayer(ctx,near.i,CFG.ZDMG,'z');}
      /* Wackel-Brücke: fällt ein Zombie durch, ist er weg (ohne Münzen) */
      if(MAP[rOf(z.z)]&&MAP[rOf(z.z)][cOf(z.x)]==='b'&&plank(plankOf(z.z),ctx.t)===2){zs[k]=null;s.wd++;ctx.fx({k:'fall',x:+z.x.toFixed(1),z:+z.z.toFixed(1)});}}
    /* nicht ineinander laufen */
    for(let a=0;a<zs.length;a++){const p=zs[a];if(!p)continue;for(let b=a+1;b<zs.length;b++){const q=zs[b];if(!q)continue;const dx=q.x-p.x,dz=q.z-p.z,d2=dx*dx+dz*dz;
      if(d2<.49&&d2>1e-6){const d=Math.sqrt(d2),m=(.7-d)/2;const nx=dx/d*m,nz=dz/d*m;
        if(zWalk(cOf(p.x-nx),rOf(p.z-nz),open)){p.x-=nx;p.z-=nz;}if(zWalk(cOf(q.x+nx),rOf(q.z+nz),open)){q.x+=nx;q.z+=nz;}}}}}
  function syncZ(ctx){const zs=ctx.X.Z,out=ctx.s.z;let last=-1;zs.forEach((z,k)=>{if(z)last=k;});out.length=last+1;
    for(let k=0;k<=last;k++){const z=zs[k];if(!z){out[k]=null;continue;}const o=out[k]&&typeof out[k]==='object'?out[k]:(out[k]={});
      o.x=+z.x.toFixed(2);o.z=+z.z.toFixed(2);o.yaw=+z.yaw.toFixed(2);o.h=Math.ceil(z.hp/CFG.ZHP*10);}}
  function score(ctx){const s=ctx.s;s.sc=ctx.pl.map((p,i)=>{if(!human(ctx,i))return 0;const st=s.h[i];if(!st)return 0;
    return st.st==='win'?10000+st.k*10+Math.round(st.hp):st.sec*1000+st.k*10+(st.st==='run'?Math.round(st.hp/10):0);});}

  /* ================= Lokal ================= */
  const L={hurt:0,poisonT:0,fellT:0,shopSig:'',hudSig:'',lastHp:null,zw:[],zp:[],noT:0,camOn:false};
  const myStat=ctx=>ctx.me>=0&&ctx.s.h?ctx.s.h[ctx.me]:null;
  function alive(ctx){return()=>PT.ctx===ctx&&PT.phase!=='res'&&PT.phase!=='pod'&&onIsle();}
  function zTargets(ctx){const o=[];for(const z of ctx.s.z||[])if(z)o.push(z);return o;}
  function camUp(ctx){const cam=SH.cam;if(!cam||ctx.me<0)return;
    try{cam.top({bounds:AREA,fit:false,edge:0,dist:G.touch?13:15,pitch:1.0,tap:true,owner:['flucht','party'],alive:alive(ctx),targets:()=>zTargets(ctx),aimR:CFG.RANGE+.6});L.camOn=true;}catch(e){err(e);}}
  const FRAME='<div class="flP"><div class="flT"><span class="flHp"><i data-k="hpb"></i><b data-k="hp"></b></span><span data-k="co"></span><span data-k="sw"></span><span data-k="wv"></span><span data-k="key"></span><span data-k="tm"></span></div>'+
    '<div class="flB"><button type="button" data-pa="eat:ap" data-k="ap"></button><button type="button" data-pa="eat:br" data-k="br"></button></div>'+
    '<div class="flShop" data-k="shop" hidden></div><div class="flMsg" data-k="msg" hidden></div></div>';
  function shopHtml(ctx){const s=ctx.s,st=myStat(ctx);if(!st)return'';const lv=s.lv||1;
    let h='<div class="hd"><b>Schnellshop '+lv+'</b><span>Pause: '+Math.max(0,Math.ceil(s.pt))+' s</span><span class="co">'+G.fmt(st.co)+' Münzen</span></div><div class="gr">';
    for(let sh=lv;sh>=1;sh--){for(const it of ITEMS){if(it.shop!==sh)continue;const sw=it.sw!=null?SW[it.sw]:null,cost=sw?sw.cost:it.cost,name=sw?sw.name:it.name,
        txt=sw?'Schaden +'+sw.dmg:it.txt,col=sw?sw.col:it.col,have=(sw&&st.sw>=it.sw)||(it.mul&&st.mul>=it.mul),poor=st.co<cost;
      h+='<button type="button" class="it'+(have?' have':'')+(sh===lv?' new':'')+'" data-pa="buy:'+it.id+'"'+(have?' disabled':'')+'><i style="background:'+col+'"></i><b>'+G.esc(name)+'</b><small>'+G.esc(txt)+'</small><em class="'+(poor&&!have?'poor':'')+'">'+(have?'Hast du':cost?G.fmt(cost)+' Münzen':'Gratis')+'</em></button>';}}
    const rd=s.rd&&s.rd[ctx.me];h+='</div><div class="ft"><button type="button" class="go" data-pa="rd"'+(rd?' disabled':'')+'>'+(rd?'Warte auf die anderen …':'Weiter: Welle '+(s.sec+1))+'</button></div>';return h;}
  function drawHud(ctx){const el=ctx.el;if(!el)return;if(!el.querySelector('.flP')){ctx._ui='';ctx.ui(FRAME);L.shopSig='';}
    const s=ctx.s,st=myStat(ctx);
    const set=(k,v,hid)=>{const e=el.querySelector('[data-k="'+k+'"]');if(!e)return;if(e._v!==v){e._v=v;e.innerHTML=v;}const h=!!hid;if(e.hidden!==h)e.hidden=h;};
    if(!st){set('hp','Zuschauen');return;}
    set('hp',Math.ceil(st.hp)+' / '+st.mx);const hb=el.querySelector('[data-k="hpb"]');if(hb){const w=Math.round(clamp(st.hp/st.mx,0,1)*100)+'%';if(hb.style.width!==w)hb.style.width=w;}
    set('co',G.fmt(st.co)+' Münzen'+(st.mul>1?' (x'+st.mul+')':''));set('sw',SW[st.sw].name);
    set('wv',s.ph==='shop'?'Pause':s.zc>0?'<b class="flGo">Lauf los! Zombies in '+Math.ceil(s.zc)+' s</b>':'Welle '+(s.wv||1)+': '+zLeft(ctx)+' Zombies');
    set('key',s.keys?'Schlüssel: '+[0,1,2].filter(k=>s.keys&1<<k).map(k=>k+1).join(', '):'Kein Schlüssel');set('tm',mmss(ctx.T-ctx.t));
    const pc=!G.touch;set('ap','Apfel '+st.ap+(pc?' (1)':''),st.st!=='run');set('br','Brot '+st.br+(pc?' (2)':''),st.st!=='run');
    const shop=s.ph==='shop'&&st.st==='run'&&PT.phase==='play';const sh=shop?shopHtml(ctx):'',se=el.querySelector('[data-k="shop"]');if(se){if(sh!==L.shopSig){L.shopSig=sh;se.innerHTML=sh;}if(se.hidden!==!shop)se.hidden=!shop;}
    set('msg',st.st==='dead'?'K.O.! Du schaust jetzt zu.':st.st==='win'?'Entkommen! Super!':'',st.st==='run');}
  function zLeft(ctx){const s=ctx.s;return Math.max(0,(s.wl||0)-(s.wd||0));}

  G.css(`
#ptOv .flP{display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none}
#ptOv .flT{display:flex;gap:10px;align-items:center;background:rgba(20,14,32,.9);border:2px solid #0b0f0c;border-radius:12px;padding:4px 12px;font-size:14px;flex-wrap:wrap;justify-content:center}
#ptOv .flHp{position:relative;display:inline-block;width:130px;height:20px;background:#3b1414;border-radius:8px;overflow:hidden;border:2px solid #0b0f0c}
#ptOv .flHp i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(#ff6b5e,#d4372b);transition:width .2s}
#ptOv .flHp b{position:relative;display:block;text-align:center;font-size:13px;line-height:17px;text-shadow:0 1px 2px #000}
#ptOv .flB{display:flex;gap:6px}
#ptOv .flB button{pointer-events:auto;min-height:40px;padding:2px 12px;font-size:14px;background:#7a2f2a}
#ptOv .flB button[data-k="br"]{background:#8a5a2c}
#ptOv .flGo{color:#ffd24a;font-weight:700}
#ptOv .flMsg{background:rgba(20,14,32,.9);border-radius:10px;padding:4px 12px;color:#ffd24a;font-size:16px}
#ptOv .flShop{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(620px,94vw);max-height:80vh;overflow:auto;background:rgba(36,27,53,.97);border:3px solid #0b0f0c;border-radius:16px;padding:10px 12px;pointer-events:auto}
#ptOv .flShop .hd{display:flex;gap:12px;align-items:center;margin-bottom:8px}#ptOv .flShop .hd b{font:400 22px var(--f-display,system-ui);color:#ffd24a;flex:1;text-align:left}
#ptOv .flShop .hd .co{color:#9fe870}
#ptOv .flShop .gr{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:6px}
#ptOv .flShop .it{display:grid;grid-template-columns:24px 1fr;grid-template-rows:auto auto auto;column-gap:8px;text-align:left;min-height:62px;padding:6px 8px;background:#3a2d55}
#ptOv .flShop .it.new{outline:2px solid #ffd24a}
#ptOv .flShop .it i{grid-row:1/4;width:22px;height:22px;border-radius:6px;border:2px solid #0b0f0c;align-self:center}
#ptOv .flShop .it small{font:500 12px var(--f-body,system-ui);opacity:.85}#ptOv .flShop .it em{font-style:normal;color:#9fe870;font-size:13px}#ptOv .flShop .it em.poor{color:#ff8a7a}
#ptOv .flShop .it.have{opacity:.55}
#ptOv .flShop .ft{margin-top:8px;text-align:center}#ptOv .flShop .go{background:#58b368;color:#0d240f;min-height:48px;font-size:17px;padding:4px 26px}
body.fl-on #ptOv .gm{pointer-events:none;top:auto;bottom:66px;transform:none;left:0;right:0;width:auto}
body.touch.fl-on #ptOv .gm{bottom:4px}
body.fl-on #tHp{visibility:hidden}
body.fl-on #ptOv .bar .tm{display:none}
body.fl-on #ptOv .hint{display:none!important}
body.touch #ptOv .flT{font-size:11.5px;gap:6px;padding:2px 8px}body.touch #ptOv .flHp{width:96px;height:17px}body.touch #ptOv .flHp b{font-size:11px;line-height:14px}
body.touch.fl-on #ptOv .flB{position:fixed;right:8px;top:34%;flex-direction:column}
body.touch #ptOv .flB button{min-height:36px;font-size:12.5px}
body.touch #ptOv .flShop{max-height:86vh;padding:6px 8px;top:54%}body.touch #ptOv .flShop .gr{grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:4px}
body.touch #ptOv .flShop .it{min-height:50px;padding:3px 6px}body.touch #ptOv .flShop .hd b{font-size:18px}body.touch #ptOv .flShop .go{min-height:40px;font-size:15px}
`);

  /* ================= Zeichnen ================= */
  const C={floor:[.62,.72,.86],floor2:[.56,.66,.8],gift:[.3,.86,.36],gift2:[.22,.72,.3],wall:[.42,.4,.46],wall2:[.36,.34,.4],earth:[.36,.3,.26],plank:G.hex('#c27a3a'),plank2:G.hex('#8a5a2c'),
    rope:[.85,.75,.5],door:[.55,.33,.16],iron:[.25,.25,.28],gold:[1,.82,.2],red:[.9,.2,.15],white:[.96,.96,.94],zleg:[.25,.28,.4],zbody:[.35,.5,.62],zskin:[.46,.72,.38],dark:[.08,.08,.1]};
  const KCOL=[[1,.82,.2],[.8,.85,.95],[.95,.35,.3]];
  function drawStatic(m,w){
    for(let r=0;r<H;r++)for(let c=0;c<W;c++){const x0=X0+c*CS,z0=Z0+r*CS,x1=x0+CS,z1=z0+CS,ch=MAP[r][c],k=(r+c)&1;
      if(ch==='='||ch==='b')continue;
      const col=ch==='g'?(k?C.gift:C.gift2):ch==='#'?C.wall:(k?C.floor:C.floor2);
      m.box(null,x0,-1.6,z0,x1,-.12,z1,C.earth,1,G.T_ERDE);m.box(null,x0,-.12,z0,x1,0,z1,col,1,ch==='g'?undefined:G.T_STEIN);
      if(ch==='g'){if(((r*5+c*3)%4)===0)m.box(null,x0+.5,0,z0+.6,x0+.9,.06,z0+1,[.55,1,.5]);}
      if(ch==='#')m.box(null,x0,0,z0,x1,3,z1,k?C.wall:C.wall2,1,G.T_STEIN);
      if(ch==='Z'){m.box(null,x0+.3,0,z0+.3,x1-.3,.04,z1-.3,C.dark);m.box(null,x0+.5,0,z0+.5,x1-.5,.06,z1-.5,[.35,.08,.08]);}
      if(ch==='S'){m.box(null,x0+.9,0,z0+.9,x0+1.1,3.2,z0+1.1,C.dark);m.box(null,x0+1.1,2.3,z0+.95,x0+2.1,3.1,z0+1.05,[.3,.8,.3]);}
      if(ch==='$'){/* Schnellshop-Stand */m.box(null,x0+.1,0,z0+.4,x1-.1,1,z1-.1,C.plank2);m.box(null,x0+.1,1,z0+.4,x1-.1,1.1,z1-.1,C.plank);
        for(const dx of[.15,1.75])m.box(null,x0+dx,0,z0+.4,x0+dx+.1,2.6,z0+.5,C.plank2);m.box(null,x0,2.5,z0+.2,x1,2.8,z1,C.red);for(let i=0;i<4;i++)m.box(null,x0+i*.5,2.5,z0+.15,x0+i*.5+.25,2.8,z0+.2,C.white);
        m.box(null,x0+.4,1.1,z0+.8,x0+.8,1.4,z0+1.2,[.9,.25,.2]);m.box(null,x0+1.1,1.1,z0+.8,x0+1.6,1.35,z0+1.3,[.8,.55,.25]);}}
    /* Abgrund: Seiten */
    for(let r=0;r<H;r++)for(let c=0;c<W;c++){const ch=MAP[r][c];if(ch!=='='&&ch!=='b')continue;const x0=X0+c*CS,z0=Z0+r*CS;
      w.box(null,x0,-1.4,z0,x0+CS,-1.3,z0+CS,[.1,.25,.5],.6);}
    /* Brücken-Pfosten und Seile */
    for(const x of[BX0+.15,BX1-.15])for(const z of[BZ0,BZ1]){m.box(null,x-.12,-1,z-.12,x+.12,1.4,z+.12,C.plank2);}
    for(const x of[BX0+.15,BX1-.15])m.box(null,x-.04,1.05,BZ0,x+.04,1.12,BZ1,C.rope);
  }
  HOOK.stat.push((m,w,world)=>{if(world!==PT.idx)return;try{drawStatic(m,w);}catch(e){err(e);}});
  HOOK.solids.push((add,world)=>{if(world!==PT.idx)return;
    for(let r=0;r<H;r++){let c=0;while(c<W){if(MAP[r][c]==='#'){let c2=c;while(c2+1<W&&MAP[r][c2+1]==='#')c2++;add(X0+c*CS,Z0+r*CS,X0+(c2+1)*CS,Z0+(r+1)*CS,3,{opaque:true,fl:true});c=c2+1;continue;}
      if(MAP[r][c]==='$')add(X0+c*CS+.1,Z0+r*CS+.4,X0+(c+1)*CS-.1,Z0+(r+1)*CS-.1,2.8,{fl:true});c++;}}
  });
  function doorBox(k){const d=DOORS[k],xs=d.cells.map(q=>q.c),r=d.cells[0].r;return{x0:X0+Math.min(...xs)*CS,x1:X0+(Math.max(...xs)+1)*CS,z0:Z0+r*CS,z1:Z0+(r+1)*CS};}
  const DB=[0,1,2].map(doorBox);
  function drawKey(m,x,y,z,a,col){const b=M.mul(M.tr(x,y,z),M.ry(a));m.box(b,-.06,-.35,-.05,.06,.25,.05,col);m.box(b,-.22,.25,-.05,.22,.6,.05,col);m.box(b,-.1,.33,-.06,.1,.52,.06,C.dark);m.box(b,.06,-.3,-.05,.22,-.2,.05,col);m.box(b,.06,-.12,-.05,.18,-.04,.05,col);}
  function drawZ(m,z,k,ww){const b=M.mul(M.tr(z.x,0,z.z),M.ry(z.yaw||0)),sw=Math.sin(ww)*.45,fl=L.zp[k]>0;
    const sk=fl?[1,.45,.4]:C.zskin,bo=fl?[1,.5,.45]:C.zbody;
    m.box(M.mul(b,M.mul(M.tr(-.14,.8,0),M.rx(sw))),-.11,-.8,-.11,.11,0,.11,C.zleg);
    m.box(M.mul(b,M.mul(M.tr(.14,.8,0),M.rx(-sw))),-.11,-.8,-.11,.11,0,.11,C.zleg);
    m.box(b,-.27,.8,-.15,.27,1.45,.15,bo);
    m.box(b,-.42,1.25,-.08,-.28,1.38,.62,sk);m.box(b,.28,1.25,-.08,.42,1.38,.62,sk);
    m.box(b,-.22,1.45,-.2,.22,1.88,.22,sk);m.box(b,-.15,1.64,.22,-.05,1.72,.24,C.red);m.box(b,.05,1.64,.22,.15,1.72,.24,C.red);
    if(z.h<10){const hb=M.mul(M.tr(z.x,2.15,z.z),M.ry(-(G.CAMK&&G.CAMK.mv!=null?G.CAMK.mv:P.yaw)));m.box(hb,-.4,0,-.01,.4,.1,.01,C.dark);m.box(hb,-.4,0,-.02,-.4+.8*z.h/10,.1,.02,[.9,.25,.22]);}}

  /* ================= Das Party-Spiel ================= */
  const GAME={id:'flucht',nr:31,name:'Flucht vor 125 Zombies',col:'#2f9d46',time:CFG.TIME,min:1,max:4,land:true,noRing:true,noRandom:true,noEvening:true,actName:'Schlagen',
    short:'Ab Level 2. Lauf durch 3 Abschnitte zum Ausgang. Belohnung 100.000 Münzen.',
    goal:'Flieh vor 125 Zombies! Hol die Schlüssel, öffne die Türen und erreiche den Ausgang unten.',
    desc:'Du hast 100 Leben. Ein Zombie hat 200 Leben und macht 12 Schaden. Für jeden Zombie gibt es 150 Münzen für den Schnellshop. Nicht Grün berühren, das ist Gift! Die Brücke wackelt. Wer den Ausgang erreicht, bekommt 100.000 Münzen. Am Start hast du ein paar Sekunden Vorsprung: Lauf los!',
    pc:'W A S D laufen, Shift rennen, Klick schlägt (auch dorthin, wo du klickst). 1 isst einen Apfel, 2 ein Brot.',
    touch:'Steuerkreuz laufen, Schlag oder Tipp auf den Boden schlägt. Knöpfe: Apfel, Brot.',
    area:AREA,
    lock(){return (G.S&&G.S.level>=CFG.LEVEL)?'':'Ab Level '+CFG.LEVEL+' (du bist Level '+((G.S&&G.S.level)||1)+')';},
    sight(){return null;},
    chip(v,i,ctx){if(!human(ctx,i))return'Fan';const st=ctx.s.h&&ctx.s.h[i];if(!st)return'';return st.st==='win'?'raus!':st.st==='dead'?'K.O.':Math.ceil(st.hp)+' ♥';},
    fmt(v,i,ctx){const st=ctx&&ctx.s&&ctx.s.h&&ctx.s.h[i];if(!st||!human(ctx,i))return'hat angefeuert';
      return(st.st==='win'?'Entkommen!':'Abschnitt '+(st.sec+1)+(st.st==='dead'?', K.O.':''))+' · '+st.k+(st.k===1?' Zombie':' Zombies');},
    startPos(ctx,i){return human(ctx,i)?startSpot(ctx,i):fanSpot(i);},
    start(ctx){const s=ctx.s;
      s.h=ctx.pl.map((p,i)=>human(ctx,i)?newStat():null);for(const st of s.h)if(st){st.sw=1;}   /* Holzschwert gratis (Erfinder: „gratis“) */
      s.sec=0;s.keys=0;s.open=0;s.z=[];s.kl=0;s.sp=0;s.wv=1;s.wl=0;s.wd=0;s.ph='shop';s.pt=CFG.PAUSE;s.lv=1;s.rd=ctx.pl.map(()=>0);
      s.p=ctx.pl.map((p,i)=>human(ctx,i)?null:Object.assign({w:0,fan:1},fanSpot(i)));
      ctx.X={Z:new Array(CFG.ALIVE).fill(null),queue:0,spT:0,fT:0,atk:{},pz:{},endT:0};score(ctx);},
    localAct(ctx,a,v){if(a==='a'){ctx.act('k',+P.yaw.toFixed(3));return true;}},
    input(ctx,i,a,v,pos){const s=ctx.s;if(!human(ctx,i))return;
      if(a==='k'&&pos)attack(ctx,i,+pos.x,+pos.z,isFinite(+v)?+v:0);
      else if(a==='buy')buy(ctx,i,String(v||''));
      else if(a==='eat')eat(ctx,i,String(v||''));
      else if(a==='rd'&&s.ph==='shop'){s.rd[i]=1;}
      else if(a==='fall'){hitPlayer(ctx,i,CFG.FALL,'fall');}},
    update(ctx,dt){const s=ctx.s,X=ctx.X;
      if(X.endT>0){X.endT-=dt;if(X.endT<=0){ctx.done=true;return;}}
      const tm=team(ctx),live=tm.filter(i=>s.h[i].st==='run');
      if(s.ph==='shop'){s.pt-=dt;if(s.pt<=0||(live.length&&live.every(i=>s.rd[i])))startWave(ctx);}
      else{
        if(s.zc>0)s.zc=Math.max(0,+(s.zc-dt).toFixed(2));   // Countdown bis zum ersten Zombie (alle sehen ihn)
        if(X.queue>0){X.spT-=dt;if(X.spT<=0){X.spT=1/(X.rate||CFG.SPAWN);spawnOne(ctx);}}
        zombies(ctx,dt);}
      /* Schlüssel, Türen, Abschnitte, Gift, Ausgang */
      for(const i of live){const q=hpos(ctx,i);if(!q)continue;const st=s.h[i],c=cOf(q.x),r=rOf(q.z),ch=at(c,r);
        st.sec=Math.max(st.sec,secOf(q.z));
        for(let k=0;k<3;k++){if(s.keys&1<<k)continue;const K=KEYS[k];if(hyp(K.x-q.x,K.z-q.z)<1.4){s.keys|=1<<k;ctx.fx({k:'key',q:k,i});}}
        for(let k=0;k<3;k++){if(s.open&1<<k||!(s.keys&1<<k))continue;const d=DOORS[k];if(hyp(d.x-q.x,d.z-q.z)<2.8){s.open|=1<<k;ctx.fx({k:'door',q:k,i});}}
        if(ch==='g'&&q.y<.5){X.pz[i]=(X.pz[i]||0)+dt;if(X.pz[i]>=CFG.POISON_T){X.pz[i]=0;hitPlayer(ctx,i,CFG.POISON,'gift');}}else X.pz[i]=0;
        if(s.open&4&&r>=H-1&&hyp(DOORS[2].x-q.x,DOORS[2].z-q.z)<2.2){st.st='win';st.sec=3;ctx.fx({k:'win',i});checkEnd(ctx);}
        /* neuer Abschnitt: Pause mit Schnellshop, die anderen kommen mit */
        if(s.sec<2&&r>DOORROW[s.sec]&&s.open&1<<s.sec){s.sec++;for(let k=0;k<X.Z.length;k++)X.Z[k]=null;X.queue=0;
          for(const j of live)if(j!==i){const p=hpos(ctx,j);if(p&&rOf(p.z)<=DOORROW[s.sec-1])ctx.fx({k:'tp',i:j,x:+(CP[s.sec].x+rnd(-1,1)).toFixed(2),z:+(CP[s.sec].z+.8).toFixed(2),y:0});}
          setShop(ctx,s.sec+1);break;}}
      syncZ(ctx);score(ctx);
      for(const q of s.p)if(q&&q.fan)q.w=(q.w||0)+dt*3;},
    enter(ctx){document.body.classList.add('fl-on');L.shopSig='';L.lastHp=null;L.zw=[];L.zp=[];L.camOn=false;
      if(ctx.me>=0&&human(ctx,ctx.me))camUp(ctx);drawHud(ctx);},
    leave(ctx){document.body.classList.remove('fl-on');},
    local(ctx,dt){const st=myStat(ctx);
      if(ctx.me>=0&&st){
        if(st.st!=='run')P.root=Math.max(P.root||0,.3);
        /* Abgrund */
        if(L.fellT>0)L.fellT-=dt;
        if(P.y<-.3&&L.fellT<=0&&inArea(P.x,P.z)&&st.st==='run'){L.fellT=1;const cp=CP[clamp(secOf(P.z),0,2)];P.x=cp.x+rnd(-.8,.8);P.z=cp.z+.6;P.y=0;P.vy=0;P.kx=P.kz=0;ctx.act('fall');G.toast('In den Abgrund gefallen! −'+CFG.FALL+' Leben.');}
        /* Geschlossene Türen halten dich auf */
        for(let k=0;k<3;k++)if(!(ctx.s.open&1<<k))PT.pushOut(P,DB[k],.42);
        if(L.lastHp!=null&&st.hp<L.lastHp-.01){L.hurt=.35;}L.lastHp=st.hp;
        if(L.hurt>0){L.hurt-=dt;}
        document.body.classList.toggle('fl-hurt',L.hurt>0);
        if(G.touch&&!L.camOn)camUp(ctx);}
      /* Laufen der Zombies (nur Bild) */
      (ctx.s.z||[]).forEach((z,k)=>{if(!z){L.zp[k]=0;return;}const o=L.zw[k]||(L.zw[k]={x:z.x,z:z.z,w:0});o.w+=hyp(z.x-o.x,z.z-o.z)*2.4;o.x=z.x;o.z=z.z;if(L.zp[k]>0)L.zp[k]-=dt;});
      drawHud(ctx);},
    onEv(ctx,ev){const me=ctx.me,R=SH.rahmen&&!SH.rahmen.quick?SH.rahmen:null;
      if(ev.k==='hit'){G.floatText(ev.x,2.2,ev.z,'-'+ev.d,'dmg');if(ev.i===me)G.beep(200,.05,'square',.03);
        const zs=ctx.s.z||[];let bk=-1,bd=1.5;zs.forEach((z,k)=>{if(z){const d=hyp(z.x-ev.x,z.z-ev.z);if(d<bd){bd=d;bk=k;}}});if(bk>=0)L.zp[bk]=.15;}
      else if(ev.k==='die'){G.puff(ev.x,1,ev.z,[.45,.72,.38],10);if(ev.i===me){G.floatText(ev.x,2.6,ev.z,'+'+ev.c,'gain');G.beep(740,.08,'square',.04);}}
      else if(ev.k==='hurt'){if(ev.i===me){G.beep(ev.w==='gift'?300:150,.1,'sawtooth',.05,-40);if(ev.w==='gift'&&G.time-L.poisonT>3){L.poisonT=G.time;G.toast('Gift! Nicht Grün berühren!');}}}
      else if(ev.k==='dead'){if(ev.i===me){G.banner('K.O.!');G.beep(220,.5,'sawtooth',.06,-90);}else G.toast(ctx.pl[ev.i].name+' ist K.O.');}
      else if(ev.k==='key'){G.puff(KEYS[ev.q].x,1,KEYS[ev.q].z,KCOL[ev.q],18);G.beep(880,.1,'triangle',.06);setTimeout(()=>G.beep(1320,.18,'triangle',.06),110);
        const t='Schlüssel '+(ev.q+1)+'!'+(ev.q<2?' Jetzt zur Tür.':' Jetzt zum Ausgang.');if(R)R.pop(t,'gold',true);G.toast(t);}
      else if(ev.k==='door'){G.puff(DOORS[ev.q].x,1.5,DOORS[ev.q].z,[.9,.75,.4],20);G.beep(330,.25,'square',.05,60);G.toast(ev.q<2?'Die Tür ist offen!':'Der Ausgang ist offen!');}
      else if(ev.k==='shop'){if(R)R.num('Pause','go');G.toast('Pause! Schnellshop '+ev.lv+' ist offen.');G.beep(660,.15,'triangle',.05);L.shopSig='';}
      else if(ev.k==='wave'){if(R)R.num('Welle '+ev.w,'go');else G.banner('Welle '+ev.w+'!');G.beep(180,.4,'sawtooth',.05,40);L.shopSig='';
        if(ev.d>0)G.toast('Lauf los! In '+Math.ceil(ev.d)+' Sekunden kommen die Zombies.');}
      else if(ev.k==='buy'){if(ev.i===me){const it=ITEMS.find(q=>q.id===ev.id);G.toast('Gekauft: '+(it.sw!=null?SW[it.sw].name:it.name));try{G.SND.coin();}catch(e){}}L.shopSig='';}
      else if(ev.k==='eat'){if(ev.i===me){G.beep(520,.08,'triangle',.04);}}
      else if(ev.k==='no'){if(ev.i===me){G.toast(ev.t);try{G.SND.no();}catch(e){}}}
      else if(ev.k==='win'){if(ev.i===me){G.banner('Entkommen!');}else G.toast(ctx.pl[ev.i].name+' ist entkommen!');}
      else if(ev.k==='fall'){G.puff(ev.x,-.5,ev.z,[.3,.5,.9],10);}},
    where(ctx,i){return ctx.s.p&&ctx.s.p[i];},
    end(ctx){score(ctx);return ctx.s.sc;},
    reward(ctx,res,me){try{if(ctx.me<0||!human(ctx,me)||PT.auto)return;const st=ctx.s.h[me],d=D(),day=today();if(d.day!==day){d.day=day;d.dayWins=0;}
      d.games++;d.kills+=st.k;if(st.k>d.best)d.best=st.k;
      if(st.st==='win'){d.wins++;const big=d.dayWins<CFG.DAY_REWARD,c=big?CFG.REWARD:CFG.LATER;d.dayWins++;const c0=G.S.coins;G.S.coins+=c;G.S.earned=(G.S.earned||0)+c;const got=G.S.coins-c0;   /* Entscheidung Vater 9.12.: große Minispiel-Belohnung geht immer ganz an der Tasche vorbei */
        ctx.resExtra='<p class="rew">Entkommen! +'+c.toLocaleString('de-DE')+' Münzen'+(big?'':' (die 100.000 gibt es einmal am Tag)')+'</p>'+(got<c?'<p class="rew" style="color:#ffd24a">Deine Tasche ist voll: nur '+Math.max(0,got).toLocaleString('de-DE')+' Münzen passten rein. Im Shop gibt es größere Taschen.</p>':'');
        try{const A=SH.album;if(A)A.give('fl_win');}catch(e){}}
      G.save();}catch(e){err(e);}},
    render(ctx,m,mt){const s=ctx.s;if(!s.h)return;const t=ctx.t,cx=P.x,cz=P.z;
      /* Schlüssel */
      for(let k=0;k<3;k++){if(s.keys&1<<k)continue;const K=KEYS[k];drawKey(m,K.x,1+Math.sin(G.time*3+k)*.15,K.z,G.time*1.6,KCOL[k]);mt.box(null,K.x-.06,.2,K.z-.06,K.x+.06,9,K.z+.06,KCOL[k],.35);}
      /* Türen */
      for(let k=0;k<3;k++){const b=DB[k],op=s.open&1<<k;
        if(!op){m.box(null,b.x0,0,b.z0+.6,b.x1,3,b.z1-.6,k===2?[.2,.55,.25]:C.door);for(let i=1;i<4;i++)m.box(null,b.x0+i*(b.x1-b.x0)/4-.05,0,b.z0+.55,b.x0+i*(b.x1-b.x0)/4+.05,3,b.z1-.55,C.iron);
          const mx=(b.x0+b.x1)/2,mz=(b.z0+b.z1)/2;m.box(null,mx-.3,1.2,b.z0+.5,mx+.3,1.8,b.z1-.5,KCOL[k]);m.box(null,mx-.07,1.3,b.z0+.45,mx+.07,1.6,b.z1-.45,C.dark);}
        else{m.box(null,b.x0-.05,0,b.z0+.6,b.x0+.25,3,b.z1-.6,k===2?[.2,.55,.25]:C.door);m.box(null,b.x1-.25,0,b.z0+.6,b.x1+.05,3,b.z1-.6,k===2?[.2,.55,.25]:C.door);}
        if(k===2){const mx=(b.x0+b.x1)/2;m.box(null,b.x0-.3,3,b.z0+.3,b.x1+.3,3.6,b.z1-.3,[.2,.55,.25]);mt.box(null,mx-1,3.7,b.z0+.7,mx+1,4.3,b.z1-.7,[.5,1,.5],.6);}}
      /* Wackel-Brücke */
      const pl=(BZ1-BZ0)/NPL;for(let k=0;k<NPL;k++){const f=plank(k,t);if(f===2)continue;const z0=BZ0+k*pl,wob=f===1?Math.sin(G.time*40)*.08:0;
        m.box(null,BX0+.2,-.14+wob,z0+.03,BX1-.2,0+wob,z0+pl-.03,(k&1)?C.plank:C.plank2);}
      /* Zombies (nur in der Nähe) */
      const zs=s.z||[];for(let k=0;k<zs.length;k++){const z=zs[k];if(!z)continue;if(Math.abs(z.x-cx)>34||Math.abs(z.z-cz)>34)continue;drawZ(m,z,k,L.zw[k]?L.zw[k].w:0);}
      /* Fans (Bots) */
      for(let i=0;i<ctx.pl.length;i++){const q=s.p&&s.p[i];if(!q||!q.fan)continue;const bob=Math.sin(G.time*5+i)*.5;PT.drawBot(m,i,q.x,0,q.z,q.yaw,{la:-2.6+bob,ra:-2.6-bob});}
      m.box(null,X0,-1.2,AREA.z1+.4,X0+6.2,-.05,AREA.z1+3,C.wall2);}
  };
  PT.add(GAME);
  G.css('body.fl-hurt #ptOv{box-shadow:inset 0 0 90px rgba(255,30,20,.55)}');

  /* Tasten: 1 Apfel, 2 Brot (nur in diesem Spiel; sonst sind 1 bis 9 Fähigkeiten) */
  document.addEventListener('keydown',e=>{const ctx=PT.ctx;if(!ctx||ctx.id!=='flucht'||PT.phase!=='play'||G.state!=='play'||e.repeat)return;
    const a={Digit1:'ap',Digit2:'br'}[e.code];if(!a)return;e.preventDefault();e.stopPropagation();ctx.act('eat',a);},true);

  try{const A=SH.album;if(A&&A.def)A.def('fl_win','Entkommen!','#2f9d46',true,'Party');}catch(e){err(e);}
  if(G.achDef){
    G.achDef('fl_win1','Entkommen','Entkomme den 125 Zombies',()=>D().wins>=1,3);
    G.achDef('fl_k100','Zombie-Fänger','Besiege 100 Zombies bei der Flucht',()=>D().kills>=100,2);
  }

  const cur=()=>{const c=PT.ctx;return c&&c.id==='flucht'?c:null;};
  G.shared.flucht={CFG,SW,ITEMS,MAP,AREA,X0,Z0,CS,KEYS,DOORS,CP,START,SPAWNS,BRIDGE,plank,floorAt,data:D,
    get match(){return cur();},get local(){return L;},
    stat(i){const c=cur();return c&&c.s.h?c.s.h[i==null?c.me:i]:null;},
    alive(){const c=cur();return c&&c.X?c.X.Z.filter(Boolean).length:0;},
    /* Test-Schalter */
    skipShop(){const c=cur();if(c&&c.host&&c.s.ph==='shop')c.s.pt=0;},
    spawnAll(){const c=cur();if(!c||!c.host)return 0;let n=0;while(c.X.queue>0&&spawnOne(c))n++;return n;},
    give(co){const c=cur();if(c&&c.host){const st=c.s.h[c.me];if(st)st.co+=co;}},
    flowTo(x,z){flow([{x,z}],7);return dist;}};
});
