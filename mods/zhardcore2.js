/* Zombie-Hardcore, Teil 2: Spiel und Karte „Das Rostwerk“ (Wunsch des Erfinders, WUENSCHE.md Abschnitt 7, Fotos 17876 und 17877).
   Die Karten-Seite des Erfinders („Map auf S. 9“) fehlt. Der Vater: „Hardcore-Karte selbst entwerfen“. Darum eine eigene Karte:
   ein altes, dunkles Fabrik-Gelände mit Hallen, engen Gassen, Container-Stapeln, Rohren (drüberspringen, Zombies können das nicht),
   Büschen zum Verstecken, Verbands-Stationen, Essen und Verbänden zum Aufheben und einem Ausgangstor ganz im Osten.
   Ziel: Leg die 3 Strom-Schalter um, dann geht das Tor auf. Lauf hinaus! Jeder Zombie-Treffer trifft ein Körperteil (mods/zhardcore.js).
   Läuft als Party-Spiel Nr. 33 (Liste statt eigener Knopf, Wunsch des Vaters), nicht im Zufall und nicht im Party-Abend.
   Start auch über den Reiter „Modi“ (Knopf „Los“). 1 bis 4 Spieler, der Gastgeber rechnet die Zombies, jeder hat seine eigenen Körper-Treffer.
   Eigene Hochebene über der Party-Insel (Y0 = 30, x 104 bis 168, z 10 bis 70), nur während des Spiels gebaut (wie zombiehunt.js).
   Zahlen ohne „Erfinder“ sind Vorschläge. Für Tests: G.shared.zhardcore (ganz unten). */
MVZ.mod('zhardcore2',function(G){
  'use strict';
  const {HOOK,M,P}=G,SH=G.shared,hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd;
  const err=e=>console.error('Mod-Fehler',e);
  const PT=SH.party,K=SH.koerper;
  if(!PT||!K){console.warn('zhardcore2: Party-Insel oder Körper-Treffer fehlen');return;}

  /* ================= Werte (alle Vorschlag, außer K.CFG.DMG vom Erfinder) ================= */
  const CFG={
    LEVEL:2,                        // ab Level 2
    HP:100,                         // Leben im Spiel
    TIME:480,                       // 8 Minuten
    SWORD:20,ZHP:60,                // Schwert 20 Schaden, Zombie 60 Leben (3 Schläge, mit Armlähmung mehr)
    RANGE:2.8,MAXHIT:2,
    ZSP:[2.0,2.4,2.8],ZCD:[1.4,1.15,.95],   // Zombie-Tempo und Schlag-Pause (leicht, mittel, schwer)
    ALIVE:[7,10,13],ALIVE_ADD:3,ALIVE_MAX:24,SPAWN_GAP:1.3,SPAWN_FAR:10,
    SEE:[11,13,15],HIDE_R:2.2,MEM:4,ALARM_R:22,ALARM_N:3,
    PULL:1.5,                       // so lange am Schalter stehen
    START_FOOD:1,START_BAND:1,CARRY:5,ITEM_BACK:40,
    STATION_T:1,STATION_CD:45,
    REWARD:25000,LATER:2500,DAY_REWARD:1,XPF:.1,   // Ausgang: 25.000 Münzen (einmal am Tag, danach 2.500) an der Tasche vorbei, dazu 10 % der nächsten Stufe als XP
    QUICK:.1
  };
  const DK=K.DK;
  let quick=false,bright=false;

  /* ================= Karte (32 mal 30 Kästchen zu 2 Blöcken) =================
     # Mauer   . Hof (Asphalt)   : Hallen-Boden   C Container   o Fass   = Rohre (drüberspringen)   v Busch (Versteck)
     + Verbands-Station   f Essen   b Verband   1 2 3 Strom-Schalter   G Gully (Zombies)   S Start   X Ausgangstor */
  const MAP=[
    '################################',
    '#G.....#::::::::#.....o..#::::G#',
    '#......#::::1:::#.CC...v.#:::::#',
    '#..o...#::::::::#.CC.....#::3::#',
    '#......#:v::::::#........#:::::#',
    '#...f..###.######..====..##.####',
    '#......................=......b#',
    '###.#####..CC..CC......=..CC...#',
    '#b..#...#..CC..CC..o...=..CC...#',
    '#...#.v.#..........G...=.......#',
    '#...#...#..CC..CC.....###.###.##',
    '#...##.##..CC..CC.....#:::::::.#',
    '#.......=...........v.#:+:::::.#',
    '#.o.....=..####.####..#::::f::.#',
    '####.####..#:::::::#..#:::::::.#',
    '#+.......=.#::2::::#..####.#####',
    '#........=.#:::::v:#...........#',
    '#..CC....=.#:::::::#..o..CC....#',
    '#..CC.v..=.####.####.....CC..G.#',
    '#........=..........=====......#',
    '###.######..o...b...=..........#',
    '#.....#.....CC..........###.####',
    '#.S...#..v..CC..f.......#......#',
    '#.....#.........o.......#..v...X',
    '#..+..####.####...CC....#......X',
    '#.......................#..+...#',
    '#..o....=====.......G...###.####',
    '#..f....=...........v..........#',
    '#G......=....o.................#',
    '################################'];
  const W=32,H=30,CS=2,X0=104,Z0=10,Y0=30;
  if(MAP.length!==H||MAP.some(r=>r.length!==W))console.error('Mod-Fehler','zhardcore2: Karte hat nicht 32 mal 30 Zeichen');
  const inM=(c,r)=>c>=0&&r>=0&&c<W&&r<H;
  const at=(c,r)=>inM(c,r)?MAP[r][c]:'#';
  const cOf=x=>Math.floor((x-X0)/CS),rOf=z=>Math.floor((z-Z0)/CS);
  const cxc=c=>X0+c*CS+CS/2,czc=r=>Z0+r*CS+CS/2;
  const chAt=(x,z)=>at(cOf(x),rOf(z));
  const AREA={x0:X0,z0:Z0,x1:X0+W*CS,z1:Z0+H*CS};
  const find=ch=>{const o=[];for(let r=0;r<H;r++)for(let c=0;c<W;c++)if(MAP[r][c]===ch)o.push({c,r,x:cxc(c),z:czc(r)});return o;};
  const LEVERS=[find('1')[0],find('2')[0],find('3')[0]];
  const START=find('S')[0];
  const GULLY=find('G');
  const STATIONS=find('+');
  const ITEMS=find('f').map(q=>Object.assign(q,{t:'f'})).concat(find('b').map(q=>Object.assign(q,{t:'b'})));
  const EXITC=find('X');
  const EXIT={x:X0+W*CS-1,z:(EXITC[0].z+EXITC[EXITC.length-1].z)/2};
  const GATE={x0:X0+(W-1)*CS,z0:Z0+EXITC[0].r*CS,x1:X0+W*CS,z1:Z0+(EXITC[EXITC.length-1].r+1)*CS};
  const BLOCK='#Co=+X';
  const zWalk=(c,r)=>inM(c,r)&&!BLOCK.includes(MAP[r][c]);
  const losBlock=ch=>ch==='#'||ch==='C';
  function los(ax,az,bx,bz){const dx=bx-ax,dz=bz-az,d=hyp(dx,dz),n=Math.ceil(d/.6);for(let i=1;i<n;i++)if(losBlock(chAt(ax+dx*i/n,az+dz*i/n)))return false;return true;}
  const inArea=(x,z)=>x>=AREA.x0-3&&x<=AREA.x1+3&&z>=AREA.z0-3&&z<=AREA.z1+5;
  const FANS={x0:X0+4,x1:X0+18,z0:AREA.z1,z1:AREA.z1+3.2};

  /* ================= Boden, Hindernisse (nur während des Spiels) ================= */
  let ON=false;
  const onIsle=()=>G.S&&G.S.world===PT.idx;
  function floorAt(x,z,y){if(!ON||!onIsle()||!inArea(x,z))return -Infinity;
    if(at(cOf(x),rOf(z))==='='&&y>=Y0+.86)return Y0+.9;
    return y>=Y0-.6?Y0:-Infinity;}
  if(G.GROUNDX)G.GROUNDX.push(floorAt);
  function solidList(){const out=[],B=Y0-.5;
    for(let r=0;r<H;r++){let c=0;while(c<W){const ch=MAP[r][c],x0=X0+c*CS,z0=Z0+r*CS;
      if(ch==='#'||ch==='C'){let c2=c;while(c2+1<W&&MAP[r][c2+1]===ch)c2++;out.push({x0,z0,x1:X0+(c2+1)*CS,z1:z0+CS,top:Y0+(ch==='#'?3.2:2.6),bot:B,opaque:true,zhc:true});c=c2+1;continue;}
      if(ch==='o')out.push({x0:x0+.45,z0:z0+.45,x1:x0+1.55,z1:z0+1.55,top:Y0+1.2,bot:B,zhc:true});
      else if(ch==='=')out.push({x0,z0,x1:x0+CS,z1:z0+CS,top:Y0+.9,bot:B,zhc:true});
      else if(ch==='+')out.push({x0:x0+.55,z0:z0+.55,x1:x0+1.45,z1:z0+1.45,top:Y0+1.8,bot:B,zhc:true});
      c++;}}
    out.push({x0:FANS.x0-.5,z0:FANS.z1,x1:FANS.x1+.5,z1:FANS.z1+.5,top:Y0+1.2,bot:B,zhc:true});
    return out;}
  let SOL=null;
  function setOn(on){if(on===ON)return;ON=on;try{const S=G.solids;for(let i=S.length-1;i>=0;i--)if(S[i]&&S[i].zhc)S.splice(i,1);
      if(on){if(!SOL)SOL=solidList();for(const s of SOL)S.push(s);}G.refresh();}catch(e){err(e);}}
  HOOK.world.push(()=>{ON=false;});

  /* ================= Zombie-Wege (Breitensuche zu den Spielern) ================= */
  const dist=new Int16Array(W*H),QQ=new Int32Array(W*H);
  function flow(targets){dist.fill(-1);let h=0,t=0;for(const q of targets){const c=cOf(q.x),r=rOf(q.z);if(!inM(c,r))continue;const i=r*W+c;if(dist[i]<0){dist[i]=0;QQ[t++]=i;}}
    while(h<t){const u=QQ[h++],c=u%W,r=(u/W)|0;for(const d of[[1,0],[-1,0],[0,1],[0,-1]]){const c2=c+d[0],r2=r+d[1];if(!zWalk(c2,r2))continue;const v=r2*W+c2;if(dist[v]<0){dist[v]=dist[u]+1;QQ[t++]=v;}}}}

  /* ================= Daten ================= */
  const DEF={games:0,wins:0,kills:0,best:0,day:'',dayWins:0,black:0};
  const D=()=>G.data('zhardcore',DEF);
  const two=n=>(n<10?'0':'')+n;
  function today(){try{const p=SH.progress;if(p&&p.today){const t=String(p.today());if(/^\d{4}-\d\d-\d\d$/.test(t))return t;}}catch(e){}const n=new Date();return n.getFullYear()+'-'+two(n.getMonth()+1)+'-'+two(n.getDate());}
  const mmss=s=>{s=Math.max(0,Math.ceil(s));return Math.floor(s/60)+':'+two(s%60);};

  /* ================= Spieler ================= */
  const human=(ctx,i)=>{const p=ctx.pl[i];return !!p&&(!p.bot||!!p.sim);};
  const team=ctx=>ctx.pl.map((p,i)=>i).filter(i=>human(ctx,i));
  function hpos(ctx,i){const q=ctx.pos(i);return q?{x:q.x,z:q.z,y:q.y!=null?q.y:Y0}:null;}
  const newStat=()=>({hp:CFG.HP,mx:CFG.HP,bp:[0,0,0,0,0],fo:CFG.START_FOOD,vb:CFG.START_BAND,k:0,st:'run'});
  function startSpot(ctx,i){const k=Math.max(0,team(ctx).indexOf(i));return{x:START.x+(k%2)*1.6-.6,z:START.z+Math.floor(k/2)*1.4-.4,y:Y0,yaw:0};}
  const fanSpot=j=>({x:FANS.x0+1+j*2.6,z:FANS.z0+1.6,y:Y0,yaw:Math.PI});
  const kq=ctx=>ctx.st.k||1;

  /* ================= Spiel-Logik (nur Gastgeber) ================= */
  function aliveZ(X){let n=0;for(const z of X.Z)if(z)n++;return n;}
  function spawnAt(ctx,g){const X=ctx.X,slot=X.Z.findIndex(z=>!z);if(slot<0)return null;
    const z={x:g.x+rnd(-.5,.5),z:g.z+rnd(-.5,.5),yaw:0,hp:CFG.ZHP,cd:.8,sp:DK(CFG.ZSP)*rnd(.9,1.1),ag:-1,lt:0,wx:g.x,wz:g.z,wt:0,up:.8};
    X.Z[slot]=z;ctx.fx({k:'up',x:+z.x.toFixed(1),z:+z.z.toFixed(1)});return z;}
  function spawnOne(ctx,near){const X=ctx.X,tg=team(ctx).map(i=>hpos(ctx,i)).filter(Boolean);
    const far=GULLY.filter(g=>tg.every(q=>hyp(q.x-g.x,q.z-g.z)>=CFG.SPAWN_FAR));
    let list=far.length?far:GULLY;if(near){list=GULLY.slice().sort((a,b)=>hyp(a.x-near.x,a.z-near.z)-hyp(b.x-near.x,b.z-near.z)).filter(g=>hyp(g.x-near.x,g.z-near.z)>=6).slice(0,3);if(!list.length)list=GULLY;}
    return spawnAt(ctx,list[Math.floor(Math.random()*list.length)]);}
  function cap(ctx){return Math.min(CFG.ALIVE_MAX,DK(CFG.ALIVE)+CFG.ALIVE_ADD*bits(ctx.s.lv));}
  const bits=v=>(v&1)+(v>>1&1)+(v>>2&1);
  function hitPlayer(ctx,i,part){const s=ctx.s,st=s.h[i];if(!st||st.st!=='run')return;const X=ctx.X;
    const p=part!=null?part:K.pickPart(),d=K.dmg(),lv=K.hit(st.bp,X.rc[i],p);
    st.hp=Math.max(0,st.hp-d);if(lv===4)X.black[i]=1;
    const be=p===2&&K.CFG.BELLY[lv];if(be&&be.noEat)X.ne[i]=Math.max(X.ne[i]||0,be.noEat*(K.quick?K.CFG.QUICK:1));
    ctx.fx({k:'hurt',i,d,p,lv});
    if(st.hp<=0){st.st='dead';ctx.fx({k:'dead',i});checkEnd(ctx);}}
  function checkEnd(ctx){const s=ctx.s;if(team(ctx).every(i=>s.h[i].st!=='run'))ctx.X.endT=2.4;}
  function killZ(ctx,k,by){const X=ctx.X,z=X.Z[k];if(!z)return;X.Z[k]=null;const st=by>=0?ctx.s.h[by]:null;if(st)st.k++;ctx.s.kl++;ctx.fx({k:'die',x:+z.x.toFixed(1),z:+z.z.toFixed(1),i:by});}
  function attack(ctx,i,px,pz,yaw){const st=ctx.s.h[i];if(!st||st.st!=='run')return;const X=ctx.X;
    if(ctx.t-(X.atk[i]||-9)<.28)return;X.atk[i]=ctx.t;
    const fx=Math.sin(yaw),fz=-Math.cos(yaw),dmg=Math.max(1,Math.round(CFG.SWORD*K.armMul(st.bp))),hits=[];
    X.Z.forEach((z,k)=>{if(!z)return;const dx=z.x-px,dz=z.z-pz,d=hyp(dx,dz);if(d<CFG.RANGE&&(d<.9||(dx*fx+dz*fz)/d>.35))hits.push([d,k]);});
    hits.sort((a,b)=>a[0]-b[0]);
    for(const [d,k] of hits.slice(0,CFG.MAXHIT)){const z=X.Z[k];z.hp-=dmg;const l=d||1;z.x+=(z.x-px)/l*.4;z.z+=(z.z-pz)/l*.4;
      if(!zWalk(cOf(z.x),rOf(z.z))){z.x-=(z.x-px)/l*.4;z.z-=(z.z-pz)/l*.4;}
      z.cd=Math.max(z.cd,.4);z.ag=i;z.lt=CFG.MEM;
      ctx.fx({k:'hit',x:+z.x.toFixed(1),z:+z.z.toFixed(1),d:dmg,i});if(z.hp<=0)killZ(ctx,k,i);}}
  function eat(ctx,i){const st=ctx.s.h[i],X=ctx.X;if(!st||st.st!=='run')return;
    if(st.fo<=0){ctx.fx({k:'no',i,t:'Du hast kein Essen. Such die roten Kisten.'});return;}
    if((X.ne[i]||0)>0){ctx.fx({k:'no',i,t:'Dir ist zu übel zum Essen. Warte noch '+Math.ceil(X.ne[i])+' s.'});return;}
    if(st.hp>=st.mx&&!st.bp[2]){ctx.fx({k:'no',i,t:'Du bist satt und heil.'});return;}
    st.fo--;st.hp=Math.min(st.mx,st.hp+K.CFG.EAT.heal);if(st.bp[2]>0){st.bp[2]=Math.max(0,st.bp[2]-K.CFG.EAT.belly);X.rc[i][2]=0;}
    ctx.fx({k:'eat',i,lv:st.bp[2]});}
  function bandage(ctx,i){const st=ctx.s.h[i],X=ctx.X;if(!st||st.st!=='run')return;
    if(st.vb<=0){ctx.fx({k:'no',i,t:'Du hast keinen Verband. Such die weißen Rollen.'});return;}
    if(st.hp>=st.mx&&!st.bp.some(v=>v>0)){ctx.fx({k:'no',i,t:'Du bist ganz heil.'});return;}
    st.vb--;st.hp=Math.min(st.mx,st.hp+K.CFG.BANDAGE.heal);for(let p=0;p<5;p++){st.bp[p]=Math.max(0,st.bp[p]-K.CFG.BANDAGE.all);X.rc[i][p]=0;}if(K.stopBleedHost)K.stopBleedHost(X.rc[i]);
    ctx.fx({k:'vb',i});}
  function zombies(ctx,dt){const s=ctx.s,X=ctx.X,cd=DK(CFG.ZCD),see=DK(CFG.SEE);
    const tg=[];for(const i of team(ctx)){if(s.h[i].st!=='run')continue;const q=hpos(ctx,i);if(q)tg.push({i,x:q.x,z:q.z,y:q.y,hid:chAt(q.x,q.z)==='v'});}
    /* Sehen: alle 0,25 s */
    X.seeT-=dt;const look=X.seeT<=0;if(look)X.seeT=.25;
    const zs=X.Z,chase=new Set();
    for(const z of zs){if(!z)continue;if(z.up>0)continue;
      if(look){let best=-1,bd=1e9;for(const q of tg){const d=hyp(q.x-z.x,q.z-z.z);if(d>see||(q.hid&&d>CFG.HIDE_R))continue;if(d<bd&&los(z.x,z.z,q.x,q.z)){bd=d;best=q.i;}}
        if(best>=0){if(z.ag<0)ctx.fx({k:'spot',x:+z.x.toFixed(1),z:+z.z.toFixed(1)});z.ag=best;z.lt=CFG.MEM;}}
      if(z.ag>=0){z.lt-=dt;if(z.lt<=0||!tg.some(q=>q.i===z.ag))z.ag=-1;}
      if(z.ag>=0)chase.add(z.ag);}
    X.fT-=dt;if(X.fT<=0){X.fT=.3;flow(tg.filter(q=>chase.has(q.i)));}
    for(let k=0;k<zs.length;k++){const z=zs[k];if(!z)continue;if(z.cd>0)z.cd-=dt;if(z.up>0){z.up-=dt;continue;}
      let near=null,nd=1e9;for(const q of tg){const d=hyp(q.x-z.x,q.z-z.z);if(d<nd){nd=d;near=q;}}
      let tx,tz,sp=z.sp;const c=cOf(z.x),r=rOf(z.z);
      if(z.ag>=0){const q=tg.find(o=>o.i===z.ag);
        if(q&&hyp(q.x-z.x,q.z-z.z)<2.6&&los(z.x,z.z,q.x,q.z)){tx=q.x;tz=q.z;}
        else{const d0=inM(c,r)?dist[r*W+c]:-1;let best=d0<0?32000:d0,bc=-1,br=-1;
          for(const d of[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){const c2=c+d[0],r2=r+d[1];if(!inM(c2,r2))continue;const v=dist[r2*W+c2];if(v<0||v>=best)continue;
            if(d[0]&&d[1]&&(!zWalk(c+d[0],r)||!zWalk(c,r+d[1])))continue;best=v;bc=c2;br=r2;}
          if(bc<0){tx=z.x;tz=z.z;}else{tx=cxc(bc);tz=czc(br);}}}
      else{/* herumschlurfen */z.wt-=dt;if(z.wt<=0||hyp(z.wx-z.x,z.wz-z.z)<.3){z.wt=rnd(1.5,3.5);const ds=[[1,0],[-1,0],[0,1],[0,-1]].filter(d=>zWalk(c+d[0],r+d[1]));
          if(ds.length&&Math.random()<.75){const d=ds[Math.floor(Math.random()*ds.length)];z.wx=cxc(c+d[0]);z.wz=czc(r+d[1]);}else{z.wx=z.x;z.wz=z.z;}}
        tx=z.wx;tz=z.wz;sp*=.4;}
      const dx=tx-z.x,dz=tz-z.z,d=hyp(dx,dz);
      if(d>.05&&!(near&&nd<.75)){const st=Math.min(d,sp*dt),nx=z.x+dx/d*st,nz=z.z+dz/d*st;
        if(zWalk(cOf(nx),rOf(z.z)))z.x=nx;if(zWalk(cOf(z.x),rOf(nz)))z.z=nz;z.yaw=Math.atan2(dx,dz);}
      else if(near&&nd<2)z.yaw=Math.atan2(near.x-z.x,near.z-z.z);
      if(near&&nd<1.1&&z.cd<=0&&Math.abs(near.y-Y0)<1.3){z.cd=cd;z.ag=near.i;z.lt=CFG.MEM;hitPlayer(ctx,near.i);}}
    /* nicht ineinander laufen */
    for(let a=0;a<zs.length;a++){const p=zs[a];if(!p)continue;for(let b=a+1;b<zs.length;b++){const q=zs[b];if(!q)continue;const dx=q.x-p.x,dz=q.z-p.z,d2=dx*dx+dz*dz;
      if(d2<.49&&d2>1e-6){const d=Math.sqrt(d2),m=(.7-d)/2;const nx=dx/d*m,nz=dz/d*m;
        if(zWalk(cOf(p.x-nx),rOf(p.z-nz))){p.x-=nx;p.z-=nz;}if(zWalk(cOf(q.x+nx),rOf(q.z+nz))){q.x+=nx;q.z+=nz;}}}}}
  function alarm(ctx,i,q){const X=ctx.X;for(const z of X.Z){if(!z)continue;if(hyp(z.x-q.x,z.z-q.z)<CFG.ALARM_R){z.ag=i;z.lt=CFG.MEM*2;}}
    for(let n=0;n<CFG.ALARM_N&&aliveZ(X)<CFG.ALIVE_MAX;n++){const z=spawnOne(ctx,q);if(z){z.ag=i;z.lt=CFG.MEM*2;}}}
  function syncZ(ctx){const zs=ctx.X.Z,out=ctx.s.z;let last=-1;zs.forEach((z,k)=>{if(z)last=k;});out.length=last+1;
    for(let k=0;k<=last;k++){const z=zs[k];if(!z){out[k]=null;continue;}const o=out[k]&&typeof out[k]==='object'?out[k]:(out[k]={});
      o.x=+z.x.toFixed(2);o.z=+z.z.toFixed(2);o.yaw=+z.yaw.toFixed(2);o.h=Math.ceil(z.hp/CFG.ZHP*10);o.u=z.up>0?1:0;o.a=z.ag>=0?1:0;}}
  function score(ctx){const s=ctx.s;s.sc=ctx.pl.map((p,i)=>{if(!human(ctx,i))return 0;const st=s.h[i];if(!st)return 0;
    return st.st==='win'?10000+st.k*10+Math.round(st.hp):bits(s.lv)*1000+st.k*10+(st.st==='run'?Math.round(st.hp/10):0);});}

  /* ================= Lokal ================= */
  const L={hudT:0,lastHp:null,hurt:0,zw:[],zp:[],tips:{},sig:'',camOn:false,pullSnd:0};
  const myStat=ctx=>ctx.me>=0&&ctx.s.h?ctx.s.h[ctx.me]:null;
  const cur=()=>{const c=PT.ctx;return c&&c.id==='zhardcore'?c:null;};
  function tip(id,t){if(L.tips[id])return;L.tips[id]=1;setTimeout(()=>{if(cur())G.toast('Tipp: '+t);},id==='start'?1800:300);}
  const FRAME='<div class="hcP"><div class="hcT"><span class="hcHp"><i data-k="hpb"></i><b data-k="hp"></b></span><span data-k="lv"></span><span data-k="kl"></span><span data-k="tm"></span></div>'+
    '<div class="hcC" data-k="cmp"><i data-k="arr"></i><span data-k="ct"></span></div>'+
    '<div class="hcB"><button type="button" data-pa="eat" data-k="fo"></button><button type="button" data-pa="vb" data-k="vb"></button></div>'+
    '<div class="hcMsg" data-k="msg" hidden></div></div>';
  function target(ctx){const s=ctx.s;if(s.open)return{x:EXIT.x,z:EXIT.z,t:'Ausgang'};let b=null,bd=1e9;
    LEVERS.forEach((l,k)=>{if(s.lv&1<<k)return;const d=hyp(l.x-P.x,l.z-P.z);if(d<bd){bd=d;b={x:l.x,z:l.z,t:'Schalter '+(k+1)};}});return b;}
  function drawHud(ctx){const el=ctx.el;if(!el)return;if(!el.querySelector('.hcP')){ctx._ui='';ctx.ui(FRAME);}
    const s=ctx.s,st=myStat(ctx);
    const set=(k,v,hid)=>{const e=el.querySelector('[data-k="'+k+'"]');if(!e)return;if(e._v!==v){e._v=v;e.innerHTML=v;}const h=!!hid;if(e.hidden!==h)e.hidden=h;};
    if(!st){set('hp','Zuschauen');return;}
    set('hp',Math.ceil(st.hp)+' / '+st.mx);const hb=el.querySelector('[data-k="hpb"]');if(hb){const w=Math.round(clamp(st.hp/st.mx,0,1)*100)+'%';if(hb.style.width!==w)hb.style.width=w;}
    const pulling=(s.lp||[]).findIndex(v=>v>0);
    set('lv',s.open?'Tor offen!':'Schalter '+bits(s.lv)+' / 3'+(pulling>=0?' · '+Math.round(s.lp[pulling]*100)+' %':''));
    set('kl','Besiegt: '+st.k);set('tm',mmss(ctx.T-ctx.t));
    const pc=!G.touch;set('fo','Essen '+st.fo+(pc?' (1)':''),st.st!=='run');set('vb','Verband '+st.vb+(pc?' (2)':''),st.st!=='run');
    /* Wegweiser */
    const tg=st.st==='run'?target(ctx):null,cm=el.querySelector('[data-k="cmp"]');
    if(cm){if(cm.hidden!==!tg)cm.hidden=!tg;if(tg){const a=Math.atan2(tg.x-P.x,-(tg.z-P.z))-(G.CAMK&&G.CAMK.mv!=null?G.CAMK.mv:P.yaw),ar=el.querySelector('[data-k="arr"]');
      const deg=Math.round(a*180/Math.PI);if(ar&&ar._d!==deg){ar._d=deg;ar.style.transform='rotate('+deg+'deg)';}set('ct',tg.t+' · '+Math.round(hyp(tg.x-P.x,tg.z-P.z))+' m');}}
    set('msg',st.st==='dead'?'K.O.! Du schaust jetzt zu.':st.st==='win'?'Draußen! Geschafft!':'',st.st==='run');}

  G.css(`
#ptOv .hcP{display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none}
#ptOv .hcT{display:flex;gap:10px;align-items:center;background:rgba(22,18,16,.92);border:2px solid #0b0f0c;border-radius:12px;padding:4px 12px;font-size:14px;flex-wrap:wrap;justify-content:center}
#ptOv .hcHp{position:relative;display:inline-block;width:130px;height:20px;background:#3a2a10;border-radius:8px;overflow:hidden;border:2px solid #0b0f0c}
#ptOv .hcHp i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(#9fe870,#4ea83a);transition:width .2s}
#ptOv .hcHp b{position:relative;display:block;text-align:center;font-size:13px;line-height:17px;text-shadow:0 1px 2px #000}
#ptOv .hcC{display:flex;align-items:center;gap:6px;background:rgba(22,18,16,.85);border-radius:10px;padding:2px 10px 2px 4px;font-size:13px;color:#ffd23a}
#ptOv .hcC i{display:block;width:22px;height:22px;background:conic-gradient(from -20deg,#ffd23a 0 40deg,transparent 40deg);border-radius:50%;border:2px solid #ffd23a;box-sizing:border-box}
#ptOv .hcB{display:flex;gap:6px}
#ptOv .hcB button{pointer-events:auto;min-height:40px;padding:2px 12px;font-size:14px;background:#a8432f}
#ptOv .hcB button[data-k="vb"]{background:#e9e4d8;color:#1b1b1b}
#ptOv .hcMsg{background:rgba(22,18,16,.9);border-radius:10px;padding:4px 12px;color:#ffd23a;font-size:16px}
body.hc-on #ptOv .gm{pointer-events:none;top:auto;bottom:66px;transform:none;left:0;right:0;width:auto}
body.touch.hc-on #ptOv .gm{bottom:4px}
body.hc-on #tHp{visibility:hidden}
body.hc-on #ptOv .bar .tm{display:none}
body.hc-on #ptOv .hint{display:none!important}
body.touch #ptOv .hcT{font-size:11.5px;gap:6px;padding:2px 8px}body.touch #ptOv .hcHp{width:96px;height:17px}body.touch #ptOv .hcHp b{font-size:11px;line-height:14px}
body.touch #ptOv .hcC{font-size:11px}body.touch #ptOv .hcC i{width:18px;height:18px}
body.touch.hc-on #ptOv .hcB{position:fixed;right:8px;top:30%;flex-direction:column}
body.touch #ptOv .hcB button{min-height:38px;font-size:12.5px}
body.hc-hurt #ptOv{box-shadow:inset 0 0 70px rgba(255,210,60,.45)}
`);

  /* ================= Zeichnen ================= */
  const C={asph:[.25,.25,.27],asph2:[.22,.22,.24],hall:[.42,.4,.37],hall2:[.38,.36,.33],wall:G.hex('#6e4a3a'),wall2:G.hex('#5e3e31'),cap:[.3,.28,.27],
    rust:G.hex('#8a4b2a'),pipe:G.hex('#6b6f73'),pipe2:G.hex('#53575b'),dark:[.07,.07,.08],grate:[.12,.12,.13],bush:[.16,.3,.14],bush2:[.2,.36,.16],
    white:[.94,.94,.9],green:[.2,.75,.35],yellow:[1,.82,.2],lamp:[1,.86,.5],earth:[.2,.17,.15],red:G.hex('#b5462f'),
    zleg:[.24,.24,.3],zbody:[.36,.34,.3],zskin:[.52,.66,.42],zeye:[1,.9,.3]};
  const CONT=[G.hex('#8c3b2b'),G.hex('#2f5c7a'),G.hex('#3d6b3a'),G.hex('#9a6a22')];
  const vari=(c,r)=>.9+.12*(((c*73856093)^(r*19349663))%1000+1000)%1000/1000;
  const sc=(c,v)=>[c[0]*v,c[1]*v,c[2]*v];
  function drawStatic(m,w){const Y=Y0;
    for(let r=0;r<H;r++)for(let c=0;c<W;c++){const ch=MAP[r][c],x0=X0+c*CS,z0=Z0+r*CS,x1=x0+CS,z1=z0+CS,v=vari(c,r),k=(r+c)&1;
      if(ch==='#'||ch==='C')continue;
      const hall=ch===':'||(ch!=='.'&&[[1,0],[-1,0],[0,1],[0,-1]].some(d=>at(c+d[0],r+d[1])===':'));
      m.top(x0,z0,x1,z1,Y,sc(hall?(k?C.hall:C.hall2):(k?C.asph:C.asph2),v),1,hall?undefined:G.T_STEIN);
      if(!hall&&((c*5+r*3)%7)===0)m.box(null,x0+.3,Y,z0+.9,x1-.3,Y+.02,z0+1.05,[.5,.45,.2]);   // alte Markierung
      if(ch==='G'){m.box(null,x0+.4,Y,z0+.4,x1-.4,Y+.03,z1-.4,C.dark);for(let i=0;i<5;i++)m.box(null,x0+.5,Y+.03,z0+.5+i*.22,x1-.5,Y+.05,z0+.6+i*.22,C.grate);}
      else if(ch==='S'){m.box(null,x0+.2,Y,z0+.2,x1-.2,Y+.02,z0+.35,C.yellow);m.box(null,x0+.2,Y,z1-.35,x1-.2,Y+.02,z1-.2,C.yellow);}
      else if(ch==='o'){const col=(c+r)%3===0?G.hex('#c9a227'):(c+r)%3===1?G.hex('#2d5f8a'):C.rust;m.box(null,x0+.5,Y,z0+.5,x1-.5,Y+1.2,z1-.5,col);m.box(null,x0+.47,Y+.35,z0+.47,x1-.47,Y+.45,z1-.47,C.dark);m.box(null,x0+.47,Y+.8,z0+.47,x1-.47,Y+.9,z1-.47,C.dark);}
      else if(ch==='='){const hz=at(c-1,r)==='='||at(c+1,r)==='=';
        if(hz){m.box(null,x0,Y+.08,z0+.15,x1,Y+.88,z0+.95,C.pipe);m.box(null,x0,Y+.08,z0+1.05,x1,Y+.88,z1-.15,C.pipe2);m.box(null,x0,Y+.86,z0+.3,x1,Y+.9,z1-.3,sc(C.pipe,1.15));
          if(c%2===0){m.box(null,x0+.85,Y,z0,x0+1.15,Y+.9,z1,C.rust);}}
        else{m.box(null,x0+.15,Y+.08,z0,x0+.95,Y+.88,z1,C.pipe);m.box(null,x0+1.05,Y+.08,z0,x1-.15,Y+.88,z1,C.pipe2);m.box(null,x0+.3,Y+.86,z0,x1-.3,Y+.9,z1,sc(C.pipe,1.15));
          if(r%2===0){m.box(null,x0,Y,z0+.85,x1,Y+.9,z0+1.15,C.rust);}}}
      else if(ch==='v'){w.box(null,x0+.1,Y,z0+.1,x1-.1,Y+1.5,z1-.1,C.bush,.72);w.box(null,x0+.35,Y+1.4,z0+.3,x1-.3,Y+2,z1-.4,C.bush2,.72);}
      else if(ch==='+'){const mx=x0+1,mz=z0+1;m.box(null,mx-.45,Y,mz-.45,mx+.45,Y+1.8,mz+.45,C.white);
        for(const s of[-1,1]){m.box(null,mx-.12,Y+.75,mz+s*.46-.02,mx+.12,Y+1.35,mz+s*.46+.02,C.green);m.box(null,mx-.3,Y+.93,mz+s*.46-.02,mx+.3,Y+1.17,mz+s*.46+.02,C.green);
          m.box(null,mx+s*.46-.02,Y+.75,mz-.12,mx+s*.46+.02,Y+1.35,mz+.12,C.green);m.box(null,mx+s*.46-.02,Y+.93,mz-.3,mx+s*.46+.02,Y+1.17,mz+.3,C.green);}}
      else if(ch==='1'||ch==='2'||ch==='3'){m.box(null,x0+.6,Y,z0+.15,x1-.6,Y+1.5,z0+.55,G.hex('#4b5a63'));m.box(null,x0+.7,Y+1.1,z0+.55,x1-.7,Y+1.4,z0+.6,C.yellow);
        m.box(null,x0+.95,Y+1.5,z0+.3,x0+1.05,Y+4.2,z0+.4,C.dark);}
      else if(ch==='X'){/* Torrahmen */}
    }
    /* Mauern und Container (zusammengefasst je Zeile) */
    for(let r=0;r<H;r++){let c=0;while(c<W){const ch=MAP[r][c];if(ch!=='#'&&ch!=='C'){c++;continue;}let c2=c;while(c2+1<W&&MAP[r][c2+1]===ch)c2++;
      const x0=X0+c*CS,x1=X0+(c2+1)*CS,z0=Z0+r*CS,z1=z0+CS;
      if(ch==='#'){const v=vari(c,r);m.box(null,x0,Y,z0,x1,Y+3.2,z1,sc(r%2?C.wall:C.wall2,v),1,G.T_STEIN);m.box(null,x0-.03,Y+3.2,z0-.03,x1+.03,Y+3.4,z1+.03,C.cap);m.box(null,x0-.02,Y,z0-.02,x1+.02,Y+.35,z1+.02,C.dark);}
      else{for(let q=c;q<=c2;q++){const col=CONT[(q*3+r*7)%4],a=X0+q*CS;m.box(null,a+.05,Y,z0+.05,a+CS-.05,Y+2.6,z1-.05,col);
          for(let i=0;i<4;i++)m.box(null,a+.2+i*.45,Y+.1,z0+.02,a+.3+i*.45,Y+2.5,z1-.02,sc(col,.8));m.box(null,a+.02,Y+2.5,z0+.02,a+CS-.02,Y+2.6,z1-.02,sc(col,.7));}}
      c=c2+1;}}
    /* Torrahmen und Schild „Ausgang“ */
    const gx=GATE.x0+.3;m.box(null,gx-.3,Y,GATE.z0-.4,gx+.3,Y+4.2,GATE.z0+.2,C.dark);m.box(null,gx-.3,Y,GATE.z1-.2,gx+.3,Y+4.2,GATE.z1+.4,C.dark);m.box(null,gx-.3,Y+3.6,GATE.z0-.4,gx+.3,Y+4.2,GATE.z1+.4,C.dark);
    m.box(null,gx-.5,Y+3.7,GATE.z0+.6,gx-.3,Y+4.1,GATE.z1-.6,C.green);
    /* Laternen (wenig Licht) */
    for(const q of[[4,6],[12,9],[20,12],[6,19],[14,19],[24,19],[10,25],[18,27],[28,6],[28,16],[4,12]]){const c=q[0],r=q[1];if(!zWalk(c,r))continue;const x=cxc(c)+.7,z=czc(r)+.7;
      m.box(null,x-.07,Y,z-.07,x+.07,Y+3.6,z+.07,C.dark);m.box(null,x-.25,Y+3.6,z-.25,x+.25,Y+3.85,z+.25,C.lamp);w.box(null,x-.6,Y+.01,z-.6,x+.6,Y+.03,z+.6,[1,.85,.45],.18);}
    /* Hallen-Träger oben (Ich-Sicht: Dach-Gefühl, Sicht bleibt frei) */
    for(let r=0;r<H;r++){let c=0;while(c<W){if(MAP[r][c]!==':'||r%2){c++;continue;}let c2=c;while(c2+1<W&&':+vf123'.includes(MAP[r][c2+1]))c2++;
      if(c2>c)m.box(null,X0+c*CS,Y+4.6,Z0+r*CS+.9,X0+(c2+1)*CS,Y+4.85,Z0+r*CS+1.1,C.rust);c=c2+1;}}
    /* Rand der Hochebene */
    for(let x=AREA.x0;x<AREA.x1;x+=4){m.box(null,x,Y-7,AREA.z0-.3,x+4,Y,AREA.z0,C.earth);m.box(null,x,Y-7,AREA.z1+3.4,x+4,Y,AREA.z1+3.7,C.earth);}
    for(let z=AREA.z0;z<AREA.z1+3.4;z+=4){m.box(null,AREA.x0-.3,Y-7,z,AREA.x0,Y,Math.min(AREA.z1+3.7,z+4),C.earth);m.box(null,AREA.x1,Y-7,z,AREA.x1+.3,Y,Math.min(AREA.z1+3.7,z+4),C.earth);}
    /* Zuschauer-Rampe hinter der Südmauer (Fans) */
    m.top(AREA.x0,AREA.z1,AREA.x1,AREA.z1+3.4,Y,C.earth,1,G.T_ERDE);
  }
  HOOK.stat.push((m,w,world)=>{if(world!==PT.idx||!ON)return;try{drawStatic(m,w);}catch(e){err(e);}});

  function drawZ(m,z,k,ww){const b=M.mul(M.tr(z.x,Y0-(z.u?.9:0),z.z),M.ry(z.yaw||0)),sw=Math.sin(ww)*.45,fl=L.zp[k]>0;
    const sk=fl?[1,1,.7]:C.zskin,bo=fl?[1,.95,.6]:C.zbody;
    m.box(M.mul(b,M.mul(M.tr(-.14,.8,0),M.rx(sw))),-.11,-.8,-.11,.11,0,.11,C.zleg);
    m.box(M.mul(b,M.mul(M.tr(.14,.8,0),M.rx(-sw))),-.11,-.8,-.11,.11,0,.11,C.zleg);
    m.box(b,-.27,.8,-.15,.27,1.45,.15,bo);m.box(b,-.27,1.05,-.16,.05,1.25,.16,sc(bo,.8));
    m.box(b,-.42,1.25,-.08,-.28,1.38,.62,sk);m.box(b,.28,1.25,-.08,.42,1.38,.62,sk);
    m.box(b,-.22,1.45,-.2,.22,1.88,.22,sk);m.box(b,-.15,1.64,.22,-.05,1.72,.24,z.a?C.zeye:C.dark);m.box(b,.05,1.64,.22,.15,1.72,.24,z.a?C.zeye:C.dark);
    if(z.h<10){const hb=M.mul(M.tr(z.x,Y0+2.15,z.z),M.ry(-(G.CAMK&&G.CAMK.mv!=null?G.CAMK.mv:P.yaw)));m.box(hb,-.4,0,-.01,.4,.1,.01,C.dark);m.box(hb,-.4,0,-.02,-.4+.8*z.h/10,.1,.02,[.95,.8,.25]);}}
  function drawItem(m,q,t){const y=Y0+.25+Math.sin(G.time*2.4+q.c)*.08,b=M.mul(M.tr(q.x,y,q.z),M.ry(G.time*1.2+q.r));
    if(q.t==='f'){m.box(b,-.32,0,-.22,.32,.4,.22,C.red);m.box(b,-.34,.38,-.24,.34,.44,.24,G.hex('#e0c060'));m.box(b,-.1,.44,-.06,.1,.6,.06,G.hex('#e0453c'));}
    else{m.box(b,-.25,0,-.2,.25,.4,.2,C.white);m.box(b,-.05,.05,-.21,.05,.35,.21,C.green);m.box(b,-.15,.15,-.21,.15,.25,.21,C.green);}}

  /* ================= Das Party-Spiel ================= */
  const GAME={id:'zhardcore',nr:33,name:'Zombie-Hardcore: Das Rostwerk',col:'#8a4b2a',time:CFG.TIME,min:1,max:4,land:true,noRing:true,noRandom:true,noEvening:true,actName:'Schlagen',
    short:'Ab Level 2. Zombies treffen Kopf, Arme, Bauch, Beine und Füße. Leg 3 Schalter um und flieh.',
    goal:'Leg die 3 Strom-Schalter um und lauf durch das Tor hinaus!',
    desc:'Jeder Zombie-Treffer macht 8 bis 11 Schaden an einem Körperteil. Je öfter dasselbe Teil getroffen wird, desto schlimmer: Gelb, Orange, Rot, Schwarz. Essen hilft dem Bauch, Verbände und die grünen Stationen helfen allem. Über Rohre kannst du springen, Zombies nicht. In Büschen sehen sie dich schlecht.',
    pc:'W A S D laufen, Shift rennen, Leertaste springen, Klick schlägt. 1 isst, 2 nimmt einen Verband.',
    touch:'Steuerkreuz laufen, Schlag schlägt, Sprung springt. Knöpfe rechts: Essen, Verband.',
    area:AREA,
    lock(){return (G.S&&G.S.level>=CFG.LEVEL)?'':'Ab Level '+CFG.LEVEL+' (du bist Level '+((G.S&&G.S.level)||1)+')';},
    sight(){return null;},
    chip(v,i,ctx){if(!human(ctx,i))return'Fan';const st=ctx.s.h&&ctx.s.h[i];if(!st)return'';return st.st==='win'?'draußen!':st.st==='dead'?'K.O.':Math.ceil(st.hp)+' ♥';},
    fmt(v,i,ctx){const st=ctx&&ctx.s&&ctx.s.h&&ctx.s.h[i];if(!st||!human(ctx,i))return'hat angefeuert';
      return(st.st==='win'?'Entkommen!':bits(ctx.s.lv)+' von 3 Schaltern'+(st.st==='dead'?', K.O.':''))+' · '+st.k+(st.k===1?' Zombie':' Zombies');},
    startPos(ctx,i){return human(ctx,i)?startSpot(ctx,i):fanSpot(i);},
    start(ctx){const s=ctx.s,k=quick?CFG.QUICK:1;ctx.st.k=k;ctx.T=CFG.TIME*k;
      s.h=ctx.pl.map((p,i)=>human(ctx,i)?newStat():null);
      s.lv=0;s.lp=[0,0,0];s.open=0;s.z=[];s.kl=0;s.it=ITEMS.map(()=>1).join('');s.sn=STATIONS.map(()=>1).join('');
      s.p=ctx.pl.map((p,i)=>human(ctx,i)?null:Object.assign({w:0,fan:1},fanSpot(i)));
      ctx.X={Z:new Array(CFG.ALIVE_MAX).fill(null),spT:2*k,fT:0,seeT:0,atk:{},endT:0,rc:ctx.pl.map(()=>[0,0,0,0,0]),ne:ctx.pl.map(()=>0),sh:ctx.pl.map(()=>0),
        itT:ITEMS.map(()=>0),snT:STATIONS.map(()=>0),black:ctx.pl.map(()=>0)};
      /* zu Beginn ein paar Zombies weiter weg */
      for(let n=0;n<Math.ceil(DK(CFG.ALIVE)/2);n++)spawnOne(ctx);for(const z of ctx.X.Z)if(z)z.up=0;
      score(ctx);},
    localAct(ctx,a,v){if(a==='a'){ctx.act('k',+P.yaw.toFixed(3));return true;}
      if(a==='eat'&&!K.canEat()){G.toast('Dir ist zu übel zum Essen. Warte noch '+Math.ceil(K.E.noEat)+' s.');try{G.SND.no();}catch(e){}return true;}},
    input(ctx,i,a,v,pos){const s=ctx.s,X=ctx.X;if(!human(ctx,i)||!s.h)return;
      if(a==='k'&&pos)attack(ctx,i,+pos.x,+pos.z,isFinite(+v)?+v:0);
      else if(a==='eat')eat(ctx,i);
      else if(a==='vb')bandage(ctx,i);},
    update(ctx,dt){const s=ctx.s,X=ctx.X,k=kq(ctx);
      if(X.endT>0){X.endT-=dt;if(X.endT<=0){ctx.done=true;return;}}
      /* Zombies nachholen */
      X.spT-=dt;if(X.spT<=0){X.spT=CFG.SPAWN_GAP*k;if(aliveZ(X)<cap(ctx))spawnOne(ctx);}
      zombies(ctx,dt);
      const tm=team(ctx),live=tm.filter(i=>s.h[i].st==='run');
      /* Erholung, Übelkeits-Sperre */
      for(const i of tm){const st=s.h[i];if(st.st!=='run')continue;const up=K.recover(st.bp,X.rc[i],dt);for(const p of up)ctx.fx({k:'rec',i,p,lv:st.bp[p]});
        if(X.ne[i]>0)X.ne[i]-=dt;
        /* Bluten kostet Leben (neue Verletzungs-Tabelle 21.12., mods/zhardcore.js bleedHost) */
        const bl=K.bleedHost?K.bleedHost(X.rc[i],dt):0;if(bl>0){st.hp=Math.max(0,st.hp-bl);if(st.hp<=0){st.st='dead';ctx.fx({k:'dead',i});checkEnd(ctx);}}}
      /* Schalter */
      const lp=[0,0,0];
      for(let n=0;n<3;n++){if(s.lv&1<<n){lp[n]=0;continue;}const l=LEVERS[n];let who=-1;for(const i of live){const q=hpos(ctx,i);if(q&&hyp(q.x-l.x,q.z-l.z)<1.6){who=i;break;}}
        if(who<0){X['lp'+n]=0;continue;}X['lp'+n]=(X['lp'+n]||0)+dt/(CFG.PULL*k);lp[n]=+Math.min(1,X['lp'+n]).toFixed(2);
        if(X['lp'+n]>=1){s.lv|=1<<n;lp[n]=0;ctx.fx({k:'lever',q:n,i:who});alarm(ctx,who,l);if(s.lv===7&&!s.open){s.open=1;ctx.fx({k:'open'});}}}
      s.lp=lp;
      /* Sachen aufheben, Stationen, Ausgang */
      for(let n=0;n<ITEMS.length;n++)if(X.itT[n]>0){X.itT[n]-=dt;if(X.itT[n]<=0)s.it=s.it.slice(0,n)+'1'+s.it.slice(n+1);}
      for(let n=0;n<STATIONS.length;n++)if(X.snT[n]>0){X.snT[n]-=dt;if(X.snT[n]<=0)s.sn=s.sn.slice(0,n)+'1'+s.sn.slice(n+1);}
      for(const i of live){const q=hpos(ctx,i);if(!q)continue;const st=s.h[i];
        for(let n=0;n<ITEMS.length;n++){if(s.it[n]!=='1')continue;const it=ITEMS[n];if(hyp(it.x-q.x,it.z-q.z)>1.3)continue;
          const key=it.t==='f'?'fo':'vb';if(st[key]>=CFG.CARRY)continue;st[key]++;s.it=s.it.slice(0,n)+'0'+s.it.slice(n+1);X.itT[n]=CFG.ITEM_BACK*k;ctx.fx({k:'take',i,t:it.t});}
        let atSt=-1;for(let n=0;n<STATIONS.length;n++){const sq=STATIONS[n];if(s.sn[n]==='1'&&hyp(sq.x-q.x,sq.z-q.z)<1.9){atSt=n;break;}}
        const needs=st.hp<st.mx||st.bp.some(v=>v>0);
        if(atSt>=0&&needs){X.sh[i]+=dt;if(X.sh[i]>=CFG.STATION_T*k){X.sh[i]=0;st.hp=Math.min(st.mx,st.hp+K.CFG.STATION.heal);st.bp=[0,0,0,0,0];X.rc[i]=[0,0,0,0,0];X.ne[i]=0;
            s.sn=s.sn.slice(0,atSt)+'0'+s.sn.slice(atSt+1);X.snT[atSt]=CFG.STATION_CD*k;ctx.fx({k:'station',i,q:atSt});}}else X.sh[i]=0;
        if(s.open&&hyp(EXIT.x-q.x,EXIT.z-q.z)<2.4){st.st='win';ctx.fx({k:'win',i});checkEnd(ctx);}}
      syncZ(ctx);score(ctx);
      for(const q of s.p)if(q&&q.fan)q.w=(q.w||0)+dt*3;},
    enter(ctx){document.body.classList.add('hc-on');setOn(true);L.lastHp=null;L.zw=[];L.zp=[];L.tips={};L.hurt=0;
      if(ctx.me>=0&&human(ctx,ctx.me)){K.show(true);try{const c=SH.cam;if(c&&c.focus)c.focus(true,{owner:['zhardcore','party','spielrahmen'],keepHp:false,alive:()=>!!cur()&&PT.phase!=='res'&&PT.phase!=='pod'&&onIsle()});}catch(e){err(e);}
        tip('start','Spring über die Rohre. Zombies können das nicht.');}
      drawHud(ctx);},
    leave(ctx){document.body.classList.remove('hc-on','hc-hurt');K.show(false);setOn(false);P.root=0;if(P.sit&&P.sit.h===1.05)P.sit=null;},
    local(ctx,dt){const st=myStat(ctx);
      if(ctx.me>=0&&st){
        if(st.st!=='run'){P.root=Math.max(P.root||0,.3);if(K.on)K.show(false);}
        else{if(!K.on)K.show(true);
          K.tick(dt,st.bp);
          if(!ctx.s.open)PT.pushOut(P,GATE,.42);
          L.hudT-=dt;if(L.hudT<=0){L.hudT=.1;K.hud(st.bp);}}
        if(L.lastHp!=null&&st.hp<L.lastHp-.01)L.hurt=.3;L.lastHp=st.hp;
        if(L.hurt>0)L.hurt-=dt;document.body.classList.toggle('hc-hurt',L.hurt>0);
        /* Station: kurz stehen bleiben */
        if(st.st==='run'){const n=STATIONS.findIndex((q,k)=>ctx.s.sn[k]==='1'&&hyp(q.x-P.x,q.z-P.z)<1.9);if(n>=0&&(st.hp<st.mx||st.bp.some(v=>v>0)))tip('station','Bleib kurz an der grünen Station stehen. Sie macht dich wieder heil.');}}
      (ctx.s.z||[]).forEach((z,k)=>{if(!z){L.zp[k]=0;return;}const o=L.zw[k]||(L.zw[k]={x:z.x,z:z.z,w:0});o.w+=hyp(z.x-o.x,z.z-o.z)*2.4;o.x=z.x;o.z=z.z;if(L.zp[k]>0)L.zp[k]-=dt;});
      drawHud(ctx);},
    onEv(ctx,ev){const me=ctx.me,R=SH.rahmen&&!SH.rahmen.quick?SH.rahmen:null;
      if(ev.k==='hit'){G.floatText(ev.x,Y0+2.2,ev.z,'-'+ev.d,'dmg');if(ev.i===me)G.beep(200,.05,'square',.03);
        const zs=ctx.s.z||[];let bk=-1,bd=1.5;zs.forEach((z,k)=>{if(z){const d=hyp(z.x-ev.x,z.z-ev.z);if(d<bd){bd=d;bk=k;}}});if(bk>=0)L.zp[bk]=.15;}
      else if(ev.k==='die'){G.puff(ev.x,Y0+1,ev.z,[.52,.66,.42],10);if(ev.i===me)G.beep(740,.08,'square',.04);}
      else if(ev.k==='up'){G.puff(ev.x,Y0+.3,ev.z,[.3,.3,.3],6);}
      else if(ev.k==='spot'){/* Zombie hat jemanden gesehen: kurzes Knurren, nur wenn nah */if(hyp(ev.x-P.x,ev.z-P.z)<14)G.beep(95,.25,'sawtooth',.03,-20);}
      else if(ev.k==='hurt'){const q=hpos(ctx,ev.i);
        if(ev.i===me){K.apply(ev.p,ev.lv);G.beep(140,.12,'square',.05,-40);G.puff(P.x,P.y+1.9,P.z,[1,.9,.3],8);
          const t=K.PARTS[ev.p].name+': '+K.STAGE[ev.lv];if(R)R.pop(t,ev.lv>=3?'bad':'good',true);else G.toast(t);
          if(ev.p===2)tip('bauch','Essen macht den Bauch wieder besser.');else if(ev.lv>=2)tip('verband','Ein Verband macht alle Körperteile eine Stufe besser.');}
        else if(q){G.puff(q.x,q.y+1.9,q.z,[1,.9,.3],6);G.floatText(q.x,q.y+2.3,q.z,K.PARTS[ev.p].name,'dmg');}}
      else if(ev.k==='rec'){if(ev.i===me&&ev.lv===0){const R2=R;if(R2)R2.pop(K.PARTS[ev.p].name+' wieder heil','good',true);}}
      else if(ev.k==='dead'){if(ev.i===me){K.show(false);G.banner('K.O.!');G.beep(220,.5,'sawtooth',.06,-90);}else G.toast(ctx.pl[ev.i].name+' ist K.O.');}
      else if(ev.k==='lever'){const l=LEVERS[ev.q];G.puff(l.x,Y0+2,l.z,[1,.85,.3],20);G.beep(330,.2,'square',.05,80);setTimeout(()=>G.beep(110,.6,'sawtooth',.04,30),220);
        const n=bits(ctx.s.lv),t=n<3?'Schalter '+n+' von 3! Alarm, Zombies kommen!':'Alle Schalter an! Das Tor geht auf!';if(R)R.pop(t,'gold',true);G.toast(t);}
      else if(ev.k==='open'){G.banner('Das Tor ist offen!');G.beep(523,.15,'triangle',.06);setTimeout(()=>G.beep(784,.3,'triangle',.06),160);}
      else if(ev.k==='take'){if(ev.i===me){G.toast(ev.t==='f'?'Essen eingesammelt.':'Verband eingesammelt.');G.beep(880,.08,'triangle',.05);}}
      else if(ev.k==='eat'){if(ev.i===me){K.eat();G.beep(520,.08,'triangle',.04);if(R)R.pop(ev.lv>0?'Bauch: '+K.STAGE[ev.lv]:'Bauch wieder heil','good',true);}}
      else if(ev.k==='vb'){if(ev.i===me){K.bandage();G.beep(660,.1,'triangle',.04);if(R)R.pop('Verband! Alles eine Stufe besser','good',true);else G.toast('Verband! Alles eine Stufe besser.');}}
      else if(ev.k==='station'){const sq=STATIONS[ev.q];G.puff(sq.x,Y0+1.5,sq.z,[.4,1,.5],16);if(ev.i===me){K.clear();G.beep(660,.12,'triangle',.05);setTimeout(()=>G.beep(990,.2,'triangle',.05),130);G.toast('Station: Du bist wieder ganz heil!');}}
      else if(ev.k==='no'){if(ev.i===me){G.toast(ev.t);try{G.SND.no();}catch(e){}}}
      else if(ev.k==='win'){if(ev.i===me){K.show(false);G.banner('Draußen!');}else G.toast(ctx.pl[ev.i].name+' ist draußen!');}},
    where(ctx,i){return ctx.s.p&&ctx.s.p[i];},
    end(ctx){score(ctx);return ctx.s.sc;},
    reward(ctx,res,me){try{if(ctx.me<0||!human(ctx,me)||PT.auto)return;const st=ctx.s.h[me],d=D(),day=today();if(d.day!==day){d.day=day;d.dayWins=0;}
      d.games++;d.kills+=st.k;if(st.k>d.best)d.best=st.k;if(ctx.X&&ctx.X.black&&ctx.X.black[me])d.black++;
      if(st.st==='win'){d.wins++;const big=d.dayWins<CFG.DAY_REWARD,c=big?CFG.REWARD:CFG.LATER;d.dayWins++;const c0=G.S.coins;G.S.coins+=c;G.S.earned=(G.S.earned||0)+c;const got=G.S.coins-c0;   /* Entscheidung Vater 9.12.: große Minispiel-Belohnung geht immer ganz an der Tasche vorbei */
        let xp=0;try{xp=Math.round(G.xpNeed()*CFG.XPF);if(xp>0)G.gainXp(xp);}catch(e){}
        ctx.resExtra='<p class="rew">Entkommen! +'+c.toLocaleString('de-DE')+' Münzen'+(xp?' und +'+xp.toLocaleString('de-DE')+' XP':'')+(big?'':' (die 25.000 gibt es einmal am Tag)')+'</p>';
        try{const A=SH.album;if(A)A.give('zhc_win');}catch(e){}}
      G.save();}catch(e){err(e);}},
    render(ctx,m,mt){const s=ctx.s;if(!s.h)return;const cx=P.x,cz=P.z;
      /* Schalter: Hebel, Lichtsäule (gelb = noch umlegen, grün = an) */
      for(let n=0;n<3;n++){const l=LEVERS[n],on=s.lv&1<<n,x0=l.x-1,z0=l.z-1,pr=(s.lp&&s.lp[n])||0,a=on?-.9:.9-1.8*pr;
        const b=M.mul(M.tr(x0+1,Y0+.9,z0+.55),M.rx(a));m.box(b,-.05,0,-.05,.05,.55,.05,C.dark);m.box(b,-.1,.5,-.1,.1,.68,.1,on?C.green:C.red);
        m.box(null,x0+.8,Y0+4.2,z0+.2,x0+1.2,Y0+4.5,z0+.5,on?C.green:C.yellow);
        mt.box(null,l.x-.08,Y0+4.5,z0+.27,l.x+.08,Y0+14,z0+.43,on?C.green:C.yellow,.35);}
      /* Ausgangstor */
      const g=GATE,op=s.open?1:0;for(let i=0;i<7;i++){const z=g.z0+.3+i*(g.z1-g.z0-.6)/6;m.box(null,g.x0+.2,Y0+op*3.3,z-.06,g.x0+.4,Y0+3.5,z+.06,C.pipe);}
      m.box(null,g.x0+.15,Y0+1.5+op*1.9,g.z0+.2,g.x0+.45,Y0+1.65+op*1.9,g.z1-.2,C.pipe2);
      if(op)mt.box(null,g.x0+.2,Y0,g.z0+.5,g.x0+.5,Y0+9,g.z1-.5,C.green,.28);
      /* Stationen: grünes Licht, wenn bereit */
      for(let n=0;n<STATIONS.length;n++){const q=STATIONS[n],ok=s.sn&&s.sn[n]==='1';m.box(null,q.x-.15,Y0+1.8,q.z-.15,q.x+.15,Y0+2.05,q.z+.15,ok?[.45,1,.55]:[.35,.35,.35]);
        if(ok)mt.box(null,q.x-.9,Y0+.02,q.z-.9,q.x+.9,Y0+.04,q.z+.9,[.4,1,.5],.22);}
      /* Essen und Verbände */
      for(let n=0;n<ITEMS.length;n++)if(s.it&&s.it[n]==='1')drawItem(m,ITEMS[n]);
      /* Zombies (nur in der Nähe) */
      const zs=s.z||[];for(let k=0;k<zs.length;k++){const z=zs[k];if(!z)continue;if(Math.abs(z.x-cx)>40||Math.abs(z.z-cz)>40)continue;drawZ(m,z,k,L.zw[k]?L.zw[k].w:0);}
      /* Fans (Bots) */
      for(let i=0;i<ctx.pl.length;i++){const q=s.p&&s.p[i];if(!q||!q.fan)continue;const bob=Math.sin(G.time*5+i)*.5;PT.drawBot(m,i,q.x,Y0,q.z,q.yaw,{la:-2.6+bob,ra:-2.6-bob});}}
  };
  PT.add(GAME);

  /* Dunkel und neblig (nach dem Party-Licht) */
  HOOK.update.push(()=>{const c=cur();
    if(!c){if(K.on)K.show(false);return;}
    if(PT.phase==='res'||PT.phase==='pod'){if(K.on)K.show(false);}
    if(!ON||!onIsle()||bright)return;const Mo=G.MOD;
    Mo.fog[0]=G.touch?10:12;Mo.fog[1]=G.touch?40:46;const sk=[.13,.12,.15];for(let j=0;j<3;j++){Mo.sky[j]=sk[j];}Mo.light[0]*=.78;Mo.light[1]*=.76;Mo.light[2]*=.84;});
  K.alive=()=>!!cur()&&onIsle();

  /* Tasten: 1 Essen, 2 Verband (nur in diesem Spiel; sonst sind 1 bis 9 Fähigkeiten) */
  document.addEventListener('keydown',e=>{const ctx=cur();if(!ctx||PT.phase!=='play'||G.state!=='play'||e.repeat)return;
    const a={Digit1:'eat',Digit2:'vb'}[e.code];if(!a)return;e.preventDefault();e.stopPropagation();ctx.act(a);},true);

  /* ================= Start über den Reiter „Modi“ ================= */
  function go(){
    const lk=GAME.lock();if(lk){G.toast(lk);try{G.SND.no();}catch(e){}return false;}
    if(PT.session){G.toast('Es läuft schon ein Party-Spiel.');return false;}
    if(G.state==='inv'||G.state==='shop')G.setState('play');
    if(!PT.onIsle()&&!PT.goIsle())return false;
    return PT.start('zhardcore');}
  const modesHtml=()=>{const d=D(),lk=GAME.lock();let h=G.grp('Zombie-Hardcore: Körper-Treffer');
    h+=G.row(d.wins>0,G.swt('#8a4b2a'),'Das Rostwerk'+(d.wins?' (geschafft: '+d.wins+')':''),
      (lk?lk+'. ':'')+'Zombies treffen Kopf, Arme, Bauch, Beine oder Füße: erst Gelb, dann Orange, Rot und Schwarz. Leg 3 Schalter um und flieh durchs Tor. Mit Freunden bis zu 4.',
      lk?'<span class="pr">'+G.esc(lk)+'</span>':G.act('Los','zhc:go'));
    if(d.games)h+=G.row(false,G.swt('#5e3e31'),'Rekord','Meiste Zombies: '+d.best+' · gespielt: '+d.games,'');
    return h;};
  if(G.tabExt)G.tabExt('modes',modesHtml);
  HOOK.shopAct.push((k,a)=>{if(k!=='zhc')return false;if(a[1]==='go')setTimeout(go,0);return true;});

  try{const A=SH.album;if(A&&A.def)A.def('zhc_win','Rostwerk entkommen','#8a4b2a',true,'Party');}catch(e){err(e);}
  if(G.achDef){
    G.achDef('zhc_win1','Hart im Nehmen','Entkomme aus dem Rostwerk (Zombie-Hardcore)',()=>D().wins>=1,3);
    G.achDef('zhc_k50','Rostwerk-Putzer','Besiege 50 Zombies im Rostwerk',()=>D().kills>=50,2);
  }

  G.shared.zhardcore={CFG,MAP,AREA,X0,Z0,Y0,CS,W,H,LEVERS,START,GULLY,STATIONS,ITEMS,EXIT,GATE,GAME,data:D,floorAt,zWalk,los,cOf,rOf,cxc,czc,at,
    get on(){return ON;},get match(){return cur();},get local(){return L;},
    get quick(){return quick;},set quick(v){quick=!!v;K.quick=quick;},get bright(){return bright;},set bright(v){bright=!!v;},
    stat(i){const c=cur();return c&&c.s.h?c.s.h[i==null?c.me:i]:null;},
    alive(){const c=cur();return c&&c.X?c.X.Z.filter(Boolean).length:0;},
    go,
    /* Test-Schalter (nur Gastgeber) */
    hitMe(part,n){const c=cur();if(!c||!c.host)return null;for(let k=0;k<(n||1);k++)hitPlayer(c,c.me,part);return c.s.h[c.me].bp.slice();},
    hitP(i,part){const c=cur();if(c&&c.host)hitPlayer(c,i,part);},
    killAll(){const c=cur();if(!c||!c.host)return;for(let k=0;k<c.X.Z.length;k++)c.X.Z[k]=null;},
    spawn(x,z){const c=cur();if(!c||!c.host)return null;const zz=spawnAt(c,{x,z});if(zz)zz.up=0;return zz;},
    pull(n){const c=cur();if(!c||!c.host)return;for(const q of(n==null?[0,1,2]:[n])){c.s.lv|=1<<q;}if(c.s.lv===7)c.s.open=1;},
    noSpawn(){const c=cur();if(c&&c.host)c.X.spT=1e9;}};
});
