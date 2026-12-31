/* Panzerschlacht: Party-Spiel Nr. 46 (Wunsch des Erfinders, Zettel vom 31.12., wuensche-teejay-31-12/46-panzerschlacht.jpg).
   Vom Zettel: man schießt Farben, 6 Farben zum Auswählen (Lila, Blau, Grün, Gelb, Orange, Rot), 5 Kugeln = Herzen, ein Schuss nimmt
   ein halbes bis anderthalb Herzen, 5 Zombies spielen mit, die Karte mit 6 festen Startplätzen (wer wo startet, ist Zufall),
   links die Liste mit den Kugeln von allen (eigene Zeile „du“, wer verloren hat: „raus“), Blick von hinten auf den eigenen Panzer.
   Läuft über G.shared.party (1 bis 4 Spieler, zusammen immer 6 Panzer, Gastgeber rechnet Treffer und Bots, Gäste schicken nur Schüsse).
   Die Arena schwebt auf Y0 = 90 (x 104 bis 152, z 14 bis 58) und ist nur während des Spiels da.
   Winkel in dieser Datei wie P.yaw: vorwärts = (sin, -cos). Für Tests: G.shared.panzer (ganz unten). */
MVZ.mod('panzer',function(G){
  'use strict';
  const {HOOK,M,P}=G,SH=G.shared,hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd;
  const err=e=>console.error('Mod-Fehler',e);
  const PT=SH.party;if(!PT){console.warn('panzer: Party-Insel fehlt');return;}

  /* ================= Werte (HP, N und DMG vom Erfinder, der Rest Vorschlag) ================= */
  const CFG={
    N:6,HP:5,
    DMG:[1.5,1,.5],ZONE:[.4,.8,1.15],   // genau in die Mitte 1,5 Herzen, daneben 1, Rand ein halbes (Abstand der Kugel zur Panzer-Mitte)
    TIME:150,
    SPEED:6,ACC:7,R:1,                  // Tempo, Anfahren, Größe des Panzers
    SHOT:17,RELOAD:1,LIFE:3.2,
    ASSIST:[.07,.2],ASSIST_R:22,        // Zielhilfe am Computer und am Handy (Bogenmaß)
    BOT_SP:[3.2,2.6],BOT_RL:[3.2,1.8],BOT_ERR:.38,   // Bot-Tempo und Nachladen (Grundwert, mal Stärke), Zielfehler
    OUT_T:6                             // sind alle echten Spieler raus, geht es noch so lange weiter
  };
  const COL=[['Lila','#9b4de0'],['Blau','#2f7de8'],['Grün','#3fb54a'],['Gelb','#f7d02c'],['Orange','#ff8a1f'],['Rot','#e23a34']];
  const RGB=COL.map(c=>G.hex(c[1]));

  /* ================= Karte: Kästchen für Kästchen vom Zettel (12 mal 11) =================
     # dunkle Mauer   h helle, schnell gemalte Mauer (hier eine Hecke, hält Farbe genauso auf)   S Startplatz */
  const MAP=[
    'S#.#..#...#S',
    '.#.hhh..#.#.',
    '............',
    '#.#...#....#',
    '#....#S.#..#',
    '......#.#...',
    '............',
    'hh#.#......#',
    '.S#.S#....#S',
    '.....#......',
    '...#........'];
  const W=12,H=11,CS=4,X0=104,Z0=14,Y0=90,WH=1.6;
  if(MAP.length!==H||MAP.some(r=>r.length!==W))console.error('Mod-Fehler','panzer: Karte hat nicht 12 mal 11 Zeichen');
  const AREA={x0:X0,z0:Z0,x1:X0+W*CS,z1:Z0+H*CS};
  const at=(c,r)=>c>=0&&r>=0&&c<W&&r<H?MAP[r][c]:'#';
  const solid=(c,r)=>{const t=at(c,r);return t==='#'||t==='h';};
  const cOf=x=>Math.floor((x-X0)/CS),rOf=z=>Math.floor((z-Z0)/CS),cx=c=>X0+(c+.5)*CS,cz=r=>Z0+(r+.5)*CS;
  const wallAt=(x,z)=>solid(cOf(x),rOf(z));
  const WALLS=[],STARTS=[];
  for(let r=0;r<H;r++)for(let c=0;c<W;c++){if(solid(c,r))WALLS.push({x0:X0+c*CS,z0:Z0+r*CS,x1:X0+(c+1)*CS,z1:Z0+(r+1)*CS,c,r,t:at(c,r)});if(at(c,r)==='S')STARTS.push({c,r,x:cx(c),z:cz(r),y:Y0});}
  for(const s of STARTS)s.yaw=!solid(s.c,s.r+1)?Math.PI:!solid(s.c+1,s.r)?Math.PI/2:!solid(s.c-1,s.r)?-Math.PI/2:0;
  /* freie Sicht für eine Kugel (mit etwas Breite) */
  function ray(ax,az,bx,bz){const dx=bx-ax,dz=bz-az,n=Math.ceil(hyp(dx,dz)/.3);for(let i=1;i<n;i++)if(wallAt(ax+dx*i/n,az+dz*i/n))return false;return true;}
  function los(ax,az,bx,bz){const d=hyp(bx-ax,bz-az)||1,ox=-(bz-az)/d*.25,oz=(bx-ax)/d*.25;return ray(ax+ox,az+oz,bx+ox,bz+oz)&&ray(ax-ox,az-oz,bx-ox,bz-oz);}
  function keep(o){for(const b of WALLS)PT.pushOut(o,b,CFG.R);o.x=clamp(o.x,AREA.x0+CFG.R,AREA.x1-CFG.R);o.z=clamp(o.z,AREA.z0+CFG.R,AREA.z1-CFG.R);}
  /* nächstes Kästchen auf dem kürzesten Weg (Breitensuche vom Ziel aus) */
  const D4=[[1,0],[-1,0],[0,1],[0,-1]];
  function nextCell(c,r,tc,tr){if(c===tc&&r===tr)return[c,r];const seen=new Int8Array(W*H),q=[[tc,tr]];seen[tr*W+tc]=1;
    for(let k=0;k<q.length;k++){const u=q[k];for(const d of D4){const a=u[0]+d[0],b=u[1]+d[1];if(a<0||b<0||a>=W||b>=H||solid(a,b)||seen[b*W+a])continue;if(a===c&&b===r)return u;seen[b*W+a]=1;q.push([a,b]);}}return[c,r];}

  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),dirTo=(dx,dz)=>Math.atan2(dx,-dz);
  const cur=()=>{const c=PT.ctx;return c&&c.id==='panzer'?c:null;};
  const human=(ctx,i)=>{const p=ctx.pl[i];return !!p&&(!p.bot||!!p.sim);};
  const alive=(ctx,i)=>!!ctx.s.h&&ctx.s.h[i]>0;
  const posOf=(ctx,i)=>ctx.pos(i);
  const colI=(ctx,i)=>ctx.s.c?ctx.s.c[i]:i%6;
  const DEF={games:0,wins:0,out:0,col:-1};
  const D=()=>G.data('panzer',DEF);
  const herz=v=>String(v).replace('.',',')+(v===1?' Herz':' Herzen');

  /* ================= Boden und Aufbau (nur während des Spiels) ================= */
  let ON=false;
  const onIsle=()=>G.S&&G.S.world===PT.idx;
  function floorAt(x,z,y){return ON&&onIsle()&&y>Y0-4&&x>AREA.x0-1&&x<AREA.x1+1&&z>AREA.z0-1&&z<AREA.z1+1?Y0:-Infinity;}
  G.GROUNDX.push(floorAt);
  function setOn(on){if(on===ON)return;ON=on;try{G.refresh();}catch(e){err(e);}}
  HOOK.world.push(()=>{ON=false;});

  /* ================= Gastgeber: Schüsse, Treffer, Zombies ================= */
  function fire(ctx,i,x,z,a){const X=ctx.X,id=++X.id;X.rl[i]=CFG.RELOAD;const o={id,i,x:x+Math.sin(a)*.6,z:z-Math.cos(a)*.6,a,t:0};X.sh.push(o);
    ctx.fx({k:'shot',i,q:id,x:+o.x.toFixed(2),z:+o.z.toFixed(2),a:+a.toFixed(3)});}
  function hit(ctx,o,j,off){const s=ctx.s,z=CFG.ZONE.findIndex(v=>off<v),d=CFG.DMG[z<0?2:z];
    s.h[j]=Math.max(0,Math.round((s.h[j]-d)*2)/2);const X=ctx.X;if(X.B[j])X.B[j].mad=o.i;
    ctx.fx({k:'hit',q:o.id,i:o.i,j,d,x:+o.x.toFixed(2),z:+o.z.toFixed(2)});
    if(s.h[j]<=0)out(ctx,j,o.i);}
  function out(ctx,j,by){const s=ctx.s;s.h[j]=0;s.o[j]=s.o.filter(v=>v>=0).length;if(by>=0&&by!==j)s.k[by]++;ctx.fx({k:'out',j,i:by});}
  function shots(ctx,dt){const X=ctx.X,n=Math.max(1,Math.ceil(CFG.SHOT*dt/.25)),st=CFG.SHOT*dt/n;
    X.sh=X.sh.filter(o=>{o.t+=dt;if(o.t>CFG.LIFE)return false;const sx=Math.sin(o.a),sz=-Math.cos(o.a);
      for(let k=0;k<n;k++){o.x+=sx*st;o.z+=sz*st;if(wallAt(o.x,o.z))return false;
        for(let j=0;j<ctx.pl.length;j++){if(j===o.i||!alive(ctx,j))continue;const q=X.ps[j];if(!q)continue;const dx=q.x-o.x,dz=q.z-o.z;
          if(dx*sx+dz*sz>0&&hyp(dx,dz)>.35)continue;   // erst zählen, wenn die Kugel auf Höhe der Mitte ist (sonst gäbe es nur Rand-Treffer)
          const off=Math.abs(dx*sz-dz*sx);if(off<CFG.ZONE[2]&&hyp(dx,dz)<CFG.ZONE[2]+.3){hit(ctx,o,j,off);return false;}}}
      return true;});}
  function bot(ctx,i,dt){const s=ctx.s,X=ctx.X,b=s.p[i],B=X.B[i],sk=ctx.skill(i),c=cOf(b.x),r=rOf(b.z);
    /* Ziel suchen */
    B.rt-=dt;if(B.rt<=0||B.tg<0||!alive(ctx,B.tg)){B.rt=rnd(1.4,2.6);let best=-1,bv=1e9;
      for(let j=0;j<ctx.pl.length;j++){if(j===i||!alive(ctx,j)||!X.ps[j])continue;const q=X.ps[j];let v=hyp(q.x-b.x,q.z-b.z)*rnd(.75,1.3)+(los(b.x,b.z,q.x,q.z)?0:9);if(j===B.mad)v*=.7;if(human(ctx,j))v*=1.75-sk;   /* schwache Bots jagen lieber andere Zombies */ if(v<bv){bv=v;best=j;}}
      B.tg=best;B.mad=-1;}
    const q=B.tg>=0?X.ps[B.tg]:null,d=q?hyp(q.x-b.x,q.z-b.z):99,vis=!!q&&d<CFG.ASSIST_R&&los(b.x,b.z,q.x,q.z);
    B.see=vis?B.see+dt:0;
    /* Fahren von Kästchen zu Kästchen: Ziel verfolgen, bei freier Sicht hin und her */
    B.wt-=dt;const wd=hyp(B.wx-b.x,B.wz-b.z);
    if(wd<.45||B.wt<=0){let n=null;
      if(q&&!(vis&&d<15))n=nextCell(c,r,cOf(q.x),rOf(q.z));
      if(!n||(n[0]===c&&n[1]===r)){const free=D4.map(e=>[c+e[0],r+e[1]]).filter(e=>!solid(e[0],e[1]));
        const good=q?free.filter(e=>hyp(cx(e[0])-q.x,cz(e[1])-q.z)>5):free;const L0=good.length?good:free;n=L0.length?L0[Math.floor(Math.random()*L0.length)]:[c,r];}
      B.wx=cx(n[0])+rnd(-.6,.6);B.wz=cz(n[1])+rnd(-.6,.6);B.wt=2.4;}
    const dx=B.wx-b.x,dz=B.wz-b.z,l=hyp(dx,dz)||1,sp=Math.min(CFG.BOT_SP[0]+CFG.BOT_SP[1]*sk,l/dt);
    b.x+=dx/l*sp*dt;b.z+=dz/l*sp*dt;b.h.yaw+=wrap(dirTo(dx,dz)-b.h.yaw)*Math.min(1,dt*6);
    for(let j=0;j<ctx.pl.length;j++){if(j===i||!alive(ctx,j)||!X.ps[j])continue;const o=X.ps[j],ex=b.x-o.x,ez=b.z-o.z,e=hyp(ex,ez);if(e<2*CFG.R&&e>.01){b.x+=ex/e*(2*CFG.R-e);b.z+=ez/e*(2*CFG.R-e);B.wt=Math.min(B.wt,.6);}}
    keep(b);
    /* Turm drehen und schießen */
    let want=b.h.yaw;if(vis){const t=d/CFG.SHOT*sk,v=X.v[B.tg];want=dirTo(q.x+v.x*t-b.x,q.z+v.z*t-b.z)+B.er;}
    const df=wrap(want-b.yaw),mx=(1.8+3*sk)*dt;b.yaw+=clamp(df,-mx,mx);
    if(vis&&X.rl[i]<=0&&B.see>.9-.6*sk&&Math.abs(df)<.06){fire(ctx,i,b.x,b.z,b.yaw);X.rl[i]=(CFG.BOT_RL[0]-CFG.BOT_RL[1]*sk)*rnd(.9,1.25);B.er=(Math.random()+Math.random()-1)*CFG.BOT_ERR*(1.1-sk);}
  }
  function score(ctx){const s=ctx.s;s.sc=ctx.pl.map((p,i)=>s.h[i]>0?100+s.h[i]*10:s.o[i]*10);}

  /* ================= Jedes Gerät: Kugeln, Farbkleckse, eigener Panzer ================= */
  const L={sh:[],sp:[],hl:[],lp:[],rc:[],fl:[],tw:[],rl:0,vx:0,vz:0,spec:false,splT:0,smT:0};
  function clear(ctx){L.sh=[];L.sp=[];L.rl=0;L.vx=L.vz=0;L.spec=false;L.splT=0;const st=ctx?ctx.pl.map((p,i)=>STARTS[ctx.st.sp[i]].yaw):[];L.hl=st;L.lp=[];L.rc=st.map(()=>0);L.fl=st.map(()=>0);L.tw=st.map(()=>0);}
  /* Klecks: k 0 = Boden, 1 = Wand in x-Richtung, 2 = Wand in z-Richtung */
  function splat(x,z,c,k,sd,y){const q=[];for(let i=0;i<5;i++){const a=i?.18+Math.random()*.22:.42;q.push([i?rnd(-.6,.6):0,i?rnd(-.5,.5):0,a]);}
    L.sp.push({x,z,y:y||0,c,k,sd,q});const mx=G.touch?60:130;if(L.sp.length>mx)L.sp.splice(0,L.sp.length-mx);}
  const near=(x,z)=>clamp(1-hyp(x-P.x,z-P.z)/45,.1,1);
  function wallSplat(o){/* letzte freie Stelle suchen, dann die getroffene Seite */
    const sx=Math.sin(o.a),sz=-Math.cos(o.a);let x=o.x,z=o.z;for(let k=0;k<12&&wallAt(x,z);k++){x-=sx*.1;z-=sz*.1;}
    const c=RGB[o.c];if(wallAt(x+sx*.3,z)){const e=sx>0?X0+(cOf(x)+1)*CS:X0+cOf(x)*CS;splat(e,z,c,1,sx>0?-1:1,Y0+1);}
    else{const e=sz>0?Z0+(rOf(z)+1)*CS:Z0+rOf(z)*CS;splat(x,e,c,2,sz>0?-1:1,Y0+1);}
    splat(x-sx*.7,z-sz*.7,c,0);G.puff(x,Y0+1,z,c,6);G.noise(.08,.05*near(x,z),500);}
  function localShots(ctx,dt){const n=Math.max(1,Math.ceil(CFG.SHOT*dt/.25)),st=CFG.SHOT*dt/n;
    L.sh=L.sh.filter(o=>{o.t+=dt;if(o.t>CFG.LIFE)return false;for(let k=0;k<n;k++){o.x+=Math.sin(o.a)*st;o.z-=Math.cos(o.a)*st;if(wallAt(o.x,o.z)){wallSplat(o);return false;}}return true;});}
  /* Zielhilfe: Gegner mit freier Sicht, der fast schon im Ziel ist */
  function assist(ctx){const cone=CFG.ASSIST[G.touch?1:0];let best=P.yaw,bv=cone;for(let j=0;j<ctx.pl.length;j++){if(j===ctx.me||!alive(ctx,j))continue;const q=posOf(ctx,j);if(!q)continue;
      const d=hyp(q.x-P.x,q.z-P.z);if(d>CFG.ASSIST_R||d<.5)continue;const a=dirTo(q.x-P.x,q.z-P.z),e=Math.abs(wrap(a-P.yaw));if(e<bv&&los(P.x,P.z,q.x,q.z)){bv=e;best=a;}}return best;}
  function drive(ctx,dt){
    P.root=Math.max(P.root||0,.2);P.dash=0;P.dodgeCd=Math.max(P.dodgeCd,.3);P.kx=P.kz=0;P.y=Y0;P.vy=0;
    const K=G.keys||{},J=MVZ.joy||{x:0,y:0};let f=0,r=0;
    if(G.state==='play'){if(K.KeyW||K.ArrowUp)f+=1;if(K.KeyS||K.ArrowDown)f-=1;if(K.KeyD)r+=1;if(K.KeyA)r-=1;f-=J.y;r+=J.x;}
    const l=hyp(f,r),m=l>1?1/l:1,sn=Math.sin(P.yaw),cs=Math.cos(P.yaw),tx=(sn*f+cs*r)*m*CFG.SPEED,tz=(-cs*f+sn*r)*m*CFG.SPEED,k=Math.min(1,dt*CFG.ACC);
    L.vx+=(tx-L.vx)*k;L.vz+=(tz-L.vz)*k;const ox=P.x,oz=P.z;P.x+=L.vx*dt;P.z+=L.vz*dt;
    for(let j=0;j<ctx.pl.length;j++){if(j===ctx.me||!alive(ctx,j))continue;const q=posOf(ctx,j);if(!q)continue;const ex=P.x-q.x,ez=P.z-q.z,e=hyp(ex,ez);if(e<2*CFG.R&&e>.01){P.x+=ex/e*(2*CFG.R-e);P.z+=ez/e*(2*CFG.R-e);}}
    keep(P);if(dt>0){const ax=(P.x-ox)/dt,az=(P.z-oz)/dt;if(Math.abs(ax)<Math.abs(L.vx))L.vx=ax;if(Math.abs(az)<Math.abs(L.vz))L.vz=az;}}
  /* Wannen-Richtung, Ketten: aus der Bewegung (für echte Spieler, Bots schicken ihre mit) */
  function bodies(ctx,dt){for(let i=0;i<ctx.pl.length;i++){const q=posOf(ctx,i);if(!q)continue;const o=L.lp[i]||(L.lp[i]={x:q.x,z:q.z}),dx=q.x-o.x,dz=q.z-o.z,d=hyp(dx,dz);o.x=q.x;o.z=q.z;if(d>3)continue;
      L.tw[i]=(L.tw[i]||0)+d;if(q.h){L.hl[i]=q.h.yaw;}
      else if(d>.008){let e=wrap(dirTo(dx,dz)-L.hl[i]);if(Math.abs(e)>Math.PI/2)e=wrap(e+Math.PI);L.hl[i]+=e*Math.min(1,dt*7);}   // rückwärts fahren, ohne zu wenden
      if(L.rc[i]>0)L.rc[i]=Math.max(0,L.rc[i]-dt*5);if(L.fl[i]>0)L.fl[i]-=dt;}}
  function pose(ctx){try{const mk=(a,o)=>a?{dy:.6,la:-.9,ra:-.9,pz:1}:{dy:.6,la:-2.8+Math.sin(G.time*7+o)*.25,ra:-2.8-Math.sin(G.time*7+o)*.25,pz:1};
      ctx.pl.forEach((p,i)=>{if(p.bot)return;if(i===ctx.me){P.pose=mk(alive(ctx,i),i);return;}const r=G.NET.remotes.find(x=>x.id===p.id);if(r){r.pose=mk(alive(ctx,i),i);r._ptPose=true;}});}catch(e){err(e);}}

  /* ================= Liste links wie auf dem Zettel ================= */
  const splE=document.createElement('div');splE.id='pzSpl';document.body.appendChild(splE);
  function hud(ctx){
    const s=ctx.s,ph=ctx.ph,pick=ph==='intro'||ph==='count';if(!s.h)return;let h='<div class="pzL'+(pick?' pick':'')+'">'+(pick&&ctx.me>=0?'<div class="pzH">Deine Farbe'+(G.touch?'':' (Taste 1 bis 6)')+'</div>':'');
    for(let c=0;c<6;c++){const i=s.c.indexOf(c);if(i<0)continue;const me=i===ctx.me,v=s.h[i];let dots='';for(let k=0;k<CFG.HP;k++){const f=v-k;dots+='<i class="'+(f>=1?'f':f>0?'v':'')+'"></i>';}
      const nm=me?'du':human(ctx,i)&&!pick?ctx.pl[i].name:COL[c][0];
      h+=(pick?'<button type="button" data-pa="c:'+c+'"':'<div')+' class="pzR'+(me?' me':'')+(v<=0?' out':'')+'" style="--c:'+COL[c][1]+'"><b>'+(pick?(G.touch?'':'<u>'+(c+1)+'</u> ')+COL[c][0]+(me?' = du':''):G.esc(nm))+'</b><span>'+dots+'</span>'+(v<=0?'<em>raus</em>':'')+(pick?'</button>':'</div>');}
    h+='</div>';const live=ctx.me>=0&&alive(ctx,ctx.me);
    if(ph==='play')h+=live?'<div class="pzG"><i></i></div>':ctx.me>=0?'<div class="pzO">Du bist raus. Schau zu, wer gewinnt!</div>':'';
    ctx.ui(h);
    const g=ctx.el&&ctx.el.querySelector('.pzG i');if(g){const w=Math.round(100*(1-clamp(L.rl/CFG.RELOAD,0,1)));if(g._w!==w){g._w=w;g.style.width=w+'%';g.parentNode.classList.toggle('ok',w>=100);}}}
  G.css(`
body.pz-on #ptOv .gm{left:0;right:0;top:0;bottom:0;width:auto;transform:none;pointer-events:none}
body.pz-on #ptOv .bar .chip,body.pz-on #ptOv .card .pls,body.pz-on #ptOv .hint{display:none}
body.pz-on #hotbar,body.pz-on #stam,body.pz-on #tSchlag,body.pz-on #tJump,body.pz-on #tDL,body.pz-on #tDR{display:none!important}
#ptOv .pzL{position:absolute;left:12px;top:64px;display:flex;flex-direction:column;gap:3px}
#ptOv .pzH{font-size:14px;color:#ffd24a;text-shadow:0 1px 3px #000;margin-bottom:2px}
#ptOv .pzR{position:relative;display:flex;align-items:center;gap:8px;min-height:0;padding:4px 9px;border-radius:9px;border:0;border-left:6px solid var(--c);background:rgba(20,14,32,.8);font:700 14px var(--f-body,system-ui);color:#fff;text-align:left}
#ptOv .pzR b{min-width:64px;max-width:96px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#ptOv .pzR span{display:flex;gap:4px}
#ptOv .pzR i{width:14px;height:14px;border-radius:50%;border:2px solid var(--c);box-sizing:border-box}
#ptOv .pzR i.f{background:var(--c)}#ptOv .pzR i.v{background:linear-gradient(90deg,var(--c) 50%,transparent 50%)}
#ptOv .pzR.me{outline:2px solid #fff;background:rgba(60,46,90,.94)}
#ptOv .pzR.out{opacity:.6}#ptOv .pzR em{position:absolute;right:12px;font-style:normal;color:#fff;background:#0b0f0c;border-radius:6px;padding:0 10px}
#ptOv .pick .pzR{pointer-events:auto;cursor:pointer;min-height:42px;font-size:15px}#ptOv .pick .pzR b{min-width:104px;max-width:none}
#ptOv .pick .pzR span{display:none}#ptOv .pick .pzR u{opacity:.6;text-decoration:none}
#ptOv .pick .pzR{background:linear-gradient(90deg,var(--c) 0 26px,rgba(20,14,32,.88) 26px);border-left-width:0;padding-left:36px}
#ptOv .pzG{position:absolute;left:50%;bottom:26px;transform:translateX(-50%);width:150px;height:12px;border-radius:7px;background:rgba(20,14,32,.8);border:2px solid #0b0f0c;overflow:hidden}
#ptOv .pzG i{display:block;height:100%;width:0;background:#ff8a1f}#ptOv .pzG.ok i{background:#8fe870}
#ptOv .pzO{position:absolute;left:50%;bottom:26px;transform:translateX(-50%);background:rgba(20,14,32,.88);border-radius:10px;padding:6px 14px;font-size:15px}
#pzSpl{position:fixed;inset:0;pointer-events:none;z-index:6;opacity:0}
body.touch #ptOv .pzL{left:8px;top:44px;gap:2px}body.touch #ptOv .pzL .pzR{padding:2px 7px;font-size:12px;gap:5px}body.touch #ptOv .pzL:not(.pick) .pzR b{min-width:46px;max-width:64px}
body.touch #ptOv .pzL:not(.pick) .pzR i{width:11px;height:11px}
body.touch #ptOv .pick .pzR{min-height:38px;padding-left:34px;font-size:13.5px}body.touch #ptOv .pick .pzR b{min-width:92px}
body.touch #ptOv .pzG{width:110px;bottom:14px}
@media (max-width:900px){body.pz-pick #ptOv .card{left:auto;right:10px;transform:translateY(-50%);width:min(560px,calc(100vw - 180px));box-sizing:border-box}}
@media (max-height:400px){body.touch #ptOv .pick .pzR{min-height:34px}}
`);

  /* ================= Zeichnen ================= */
  const mix=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k];
  const C={dark:[.13,.13,.15],trk:[.2,.2,.22],trk2:[.36,.36,.38],white:[.96,.96,.94],wall:[1.25,1.2,1.12],wall2:[1.12,1.08,1.02],cap:[.55,.53,.52],hedge:[.3,.6,.28],hedge2:[.36,.68,.32],
    floor:[.8,.79,.76],floor2:[.75,.74,.71],line:[.62,.61,.6],side:[.4,.38,.42],black:[.1,.1,.1],grey:[.34,.33,.33]};
  function drawTank(m,x,y,z,hull,tur,c,o){o=o||{};const dead=!!o.dead,co=dead?mix(C.grey,c,.25):o.flash>0?mix(c,C.white,.6):c,dk=mix(co,C.black,.35),li=mix(co,C.white,.25);
    const b=M.mul(M.tr(x,y,z),M.ry(Math.PI-hull));
    for(const s of[-1,1]){const a=s*.86;m.box(b,a-.21,.06,-1.2,a+.21,.56,1.2,C.trk);m.box(b,a-.2,0,-.95,a+.2,.62,.95,C.dark);
      const off=((o.tw||0)%.4);for(let k=0;k<6;k++){const q=-1.1+k*.4+off;if(q<1.12)m.box(b,a-.23,.55,q-.07,a+.23,.64,q+.07,C.trk2);}
      for(let k=0;k<3;k++)m.box(b,s>0?1.06:-1.1,.16,-.85+k*.6,s>0?1.1:-1.06,.46,-.5+k*.6,li);}
    m.box(b,-.66,.24,-1.12,.66,.78,1.12,co);m.box(b,-.6,.3,1.12,.6,.62,1.24,dk);m.box(b,-.5,.78,-1.05,.5,.86,-.62,dk);
    m.box(b,-.55,.42,1.24,-.35,.56,1.28,[1,1,.75]);m.box(b,.35,.42,1.24,.55,.56,1.28,[1,1,.75]);
    const t=M.mul(M.tr(x,y+.78,z),M.ry(Math.PI-tur)),re=(o.rc||0)*.3;
    m.box(t,-.56,0,-.62,.56,.52,.56,li);m.box(t,-.42,.52,-.42,.42,.6,.3,dk);
    m.box(t,-.13,.14,.5-re,.13,.4,1.7-re,dk);m.box(t,-.19,.08,1.55-re,.19,.46,1.85-re,dead?C.grey:C.white);
    for(const s of[-1,1])m.box(t,s*.7-.15,.05,-.5,s*.7+.15,.5,.1,co);   // Farbtanks
  }
  function drawSplats(m){let n=0;for(const s of L.sp){n++;const e=.012+(n%9)*.004;for(const q of s.q){const r=q[2];
      if(!s.k)m.top(s.x+q[0]-r,s.z+q[1]-r*.8,s.x+q[0]+r,s.z+q[1]+r*.8,Y0+.01+e,s.c);
      else{const y=clamp(s.y+q[1],Y0+r,Y0+WH-r);if(s.k===1)m.box(null,s.x+Math.min(0,s.sd*(.02+e)),y-r,s.z+q[0]-r,s.x+Math.max(0,s.sd*(.02+e)),y+r,s.z+q[0]+r,s.c);
        else m.box(null,s.x+q[0]-r,y-r,s.z+Math.min(0,s.sd*(.02+e)),s.x+q[0]+r,y+r,s.z+Math.max(0,s.sd*(.02+e)),s.c);}}}}
  function drawStatic(m){
    for(let r=0;r<H;r++)for(let c=0;c<W;c++){const x=X0+c*CS,z=Z0+r*CS,t=at(c,r);
      if(!solid(c,r)){m.top(x,z,x+CS,z+CS,Y0,(c+r)&1?C.floor:C.floor2);if(t==='S')for(const k of[[1.25,C.black],[1,C.floor]])m.top(x+2-k[0],z+2-k[0],x+2+k[0],z+2+k[0],Y0+.006+(k[0]<1.2?.004:0),k[1]);}
      else if(t==='h'){m.box(null,x,Y0,z,x+CS,Y0+WH-.15,z+CS,C.hedge);for(let k=0;k<4;k++)m.box(null,x+.2+(k&1)*2,Y0+WH-.15,z+.2+(k>>1)*2,x+1.8+(k&1)*2,Y0+WH,z+1.8+(k>>1)*2,C.hedge2);}
      else{m.box(null,x,Y0,z,x+CS,Y0+WH-.2,z+CS,(c+r)&1?C.wall:C.wall2,1,G.T_STEIN);m.box(null,x-.04,Y0+WH-.2,z-.04,x+CS+.04,Y0+WH,z+CS+.04,C.cap);}}
    /* Rand: Mauer mit bunten Kappen, darunter der Sockel */
    const a=AREA,e=.7;for(const b of[[a.x0-e,a.z0-e,a.x1+e,a.z0],[a.x0-e,a.z1,a.x1+e,a.z1+e],[a.x0-e,a.z0,a.x0,a.z1],[a.x1,a.z0,a.x1+e,a.z1]]){m.box(null,b[0],Y0-3,b[1],b[2],Y0+WH-.4,b[3],C.side);
      const hz=b[2]-b[0]>b[3]-b[1],len=hz?b[2]-b[0]:b[3]-b[1],n=Math.round(len/2);for(let k=0;k<n;k++){const p=len*k/n,q=len*(k+1)/n,c=RGB[k%6];
        if(hz)m.box(null,b[0]+p,Y0+WH-.4,b[1],b[0]+q,Y0+WH-.1,b[3],c);else m.box(null,b[0],Y0+WH-.4,b[1]+p,b[2],Y0+WH-.1,b[1]+q,c);}}
    m.box(null,a.x0-e,Y0-3.2,a.z0-e,a.x1+e,Y0-3,a.z1+e,C.side);
  }
  HOOK.stat.push((m,w,world)=>{if(world!==PT.idx||!ON)return;try{drawStatic(m);}catch(e){err(e);}});

  /* ================= Das Party-Spiel ================= */
  const GAME={id:'panzer',nr:46,name:'Panzerschlacht',col:'#9b4de0',time:CFG.TIME,min:1,max:4,n:CFG.N,intro:20,land:true,noRing:true,noEvening:true,anyPhase:true,actName:'Farbe schießen',area:AREA,
    goal:'Schieß Farbe auf die anderen Panzer. Der letzte Panzer gewinnt!',
    short:'6 Panzer schießen mit Farbe. Wer bleibt übrig?',
    desc:'Such dir links eine Farbe aus. Jeder Panzer hat 5 Herzen. Ein Schuss nimmt ein halbes Herz bis anderthalb Herzen: Genau in die Mitte tut am meisten weh. Hinter Mauern und Hecken bist du sicher.',
    pc:'W A S D: fahren. Maus: zielen. Klick oder Leertaste: schießen. Tasten 1 bis 6: Farbe wählen.',touch:'Links: fahren. Rechts wischen: zielen. Schuss: schießen. Farbe links antippen.',
    sight:{mode:'chase',dist:8.6,pitch:.6,look:false},
    color(i,ctx){return COL[colI(ctx,i)][1];},
    chip(){return'';},
    fmt(v,i,ctx){const k=ctx&&ctx.s&&ctx.s.k?ctx.s.k[i]:0;return(v>=100?herz((v-100)/10)+' übrig':'Platz '+Math.round(CFG.N-v/10))+(k?' · '+k+' abgeschossen':'');},
    startPos(ctx,i){const q=STARTS[ctx.st.sp[i]];return{x:q.x,z:q.z,y:Y0,yaw:q.yaw};},
    start(ctx){const s=ctx.s,n=ctx.pl.length,mixd=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1)),t=a[i];a[i]=a[j];a[j]=t;}return a;};
      ctx.st.sp=mixd([0,1,2,3,4,5]);s.c=mixd([0,1,2,3,4,5]).slice(0,n);s.h=ctx.pl.map(()=>CFG.HP);s.k=ctx.pl.map(()=>0);s.o=ctx.pl.map(()=>-1);
      s.p=ctx.pl.map((p,i)=>{const q=STARTS[ctx.st.sp[i]];return ctx.isBot(i)?{x:q.x,z:q.z,y:Y0,yaw:q.yaw,h:{yaw:q.yaw}}:null;});
      ctx.X={sh:[],id:0,rl:ctx.pl.map((p,i)=>ctx.isBot(i)?rnd(.6,1.6):0),ps:[],v:ctx.pl.map(()=>({x:0,z:0})),gone:ctx.pl.map(()=>0),pk:ctx.pl.map(()=>0),endT:0,outT:0,
        B:ctx.pl.map((p,i)=>{const q=STARTS[ctx.st.sp[i]];return{tg:-1,rt:0,mad:-1,see:0,wt:0,wx:q.x,wz:q.z,er:rnd(-.1,.1)};})};
      score(ctx);},
    enter(ctx){document.body.classList.add('pz-on');btnTxt(true);clear(ctx);setOn(true);const c=D().col;if(ctx.me>=0&&c>=0&&c<6)ctx.act('c',c);frame();},
    leave(){document.body.classList.remove('pz-on','pz-pick');btnTxt(false);setOn(false);clear(null);P.root=0;splE.style.opacity=0;if(P.pose&&P.pose.pz)P.pose=null;},
    localAct(ctx,a,v){if(a==='c'){if(ctx.ph!=='intro'&&ctx.ph!=='count')return true;return false;}
      if(a==='a'){if(ctx.ph==='play'&&alive(ctx,ctx.me)&&L.rl<=0&&!ctx.isBot(ctx.me)){L.rl=CFG.RELOAD;ctx.act('k',+assist(ctx).toFixed(3));}return true;}},
    input(ctx,i,a,v,pos){const s=ctx.s;
      if(a==='c'){if(ctx.ph!=='intro'&&ctx.ph!=='count')return;const c=+v;if(!(c>=0&&c<6)||c%1)return;if(s.c[i]===c){ctx.X.pk[i]=1;return;}const j=s.c.indexOf(c);
        if(j>=0){if(human(ctx,j)&&ctx.X.pk[j]){ctx.fx({k:'taken',i});return;}s.c[j]=s.c[i];}s.c[i]=c;ctx.X.pk[i]=1;}   // wer zuerst wählt, behält die Farbe; Bots tauschen
      else if(a==='k'&&ctx.ph==='play'&&alive(ctx,i)&&ctx.X.rl[i]<=.15&&isFinite(+v)){const q=posOf(ctx,i);let x=pos?+pos.x:NaN,z=pos?+pos.z:NaN;if(!isFinite(x)||!isFinite(z)||(q&&hyp(x-q.x,z-q.z)>4)){if(!q)return;x=q.x;z=q.z;}
        if(!wallAt(x,z))fire(ctx,i,x,z,+v);}},
    update(ctx,dt){const s=ctx.s,X=ctx.X,n=ctx.pl.length;
      if(X.endT>0){X.endT-=dt;shots(ctx,dt);if(X.endT<=0)ctx.done=true;return;}
      for(let i=0;i<n;i++){const q=posOf(ctx,i),o=X.ps[i];if(X.rl[i]>0)X.rl[i]-=dt;
        if(!q){X.gone[i]+=dt;if(X.gone[i]>5&&alive(ctx,i))out(ctx,i,-1);continue;}X.gone[i]=0;
        if(o&&dt>0){const k=Math.min(1,dt*6),vx=clamp((q.x-o.x)/dt,-7,7),vz=clamp((q.z-o.z)/dt,-7,7);X.v[i].x+=(vx-X.v[i].x)*k;X.v[i].z+=(vz-X.v[i].z)*k;}X.ps[i]={x:q.x,z:q.z};}
      for(let i=0;i<n;i++)if(ctx.isBot(i)&&alive(ctx,i)){bot(ctx,i,dt);X.ps[i].x=s.p[i].x;X.ps[i].z=s.p[i].z;}
      shots(ctx,dt);score(ctx);
      const live=s.h.filter(v=>v>0).length,hum=ctx.pl.filter((p,i)=>human(ctx,i)&&!ctx.isBot(i)),humLive=ctx.pl.some((p,i)=>human(ctx,i)&&!ctx.isBot(i)&&alive(ctx,i));
      if(live<=1)X.endT=1.6;
      else if(hum.length&&!humLive){X.outT+=dt;if(X.outT>=CFG.OUT_T)X.endT=.1;}},
    local(ctx,dt){const me=ctx.me;if(!ctx.s.h)return;if(L.rl>0)L.rl-=dt;
      if(me>=0){if(ctx.isBot(me)){const q=ctx.s.p&&ctx.s.p[me];if(q)P.yaw=q.yaw;P.root=.2;}
        else if(alive(ctx,me)){drive(ctx,dt);if(L.rl>0)P.atkCd=Math.max(P.atkCd,L.rl);}
        else{P.root=Math.max(P.root||0,.3);P.kx=P.kz=0;P.atkCd=.5;if(!L.spec){L.spec=true;const my=ctx;try{SH.cam.top({bounds:AREA,fit:true,y:Y0,maxDist:70,pitch:1.15,owner:'party',marker:false,alive:()=>cur()===my&&PT.phase==='play'});}catch(e){err(e);}}}}
      localShots(ctx,dt);bodies(ctx,dt);
      L.smT-=dt;if(L.smT<=0){L.smT=.5;ctx.pl.forEach((p,i)=>{const q=posOf(ctx,i);if(q&&!alive(ctx,i))G.puff(q.x,Y0+1.6,q.z,[.45,.45,.47],2);});}},
    onEv(ctx,ev){const me=ctx.me,R=SH.rahmen&&!SH.rahmen.quick?SH.rahmen:null;
      if(ev.k==='shot'){L.sh.push({id:ev.q,i:ev.i,x:ev.x,z:ev.z,a:ev.a,c:colI(ctx,ev.i),t:0});L.rc[ev.i]=1;const v=near(ev.x,ev.z);G.beep(ev.i===me?190:150,.12,'square',.05*v,-90);G.noise(.06,.05*v,900);
        G.puff(ev.x+Math.sin(ev.a)*1.4,Y0+1.1,ev.z-Math.cos(ev.a)*1.4,RGB[colI(ctx,ev.i)],4);}
      else if(ev.k==='hit'){L.sh=L.sh.filter(o=>o.id!==ev.q);const c=RGB[colI(ctx,ev.i)],q=posOf(ctx,ev.j)||ev;L.fl[ev.j]=.18;G.puff(q.x,Y0+1.2,q.z,c,14);for(let k=0;k<3;k++)splat(q.x+rnd(-1.3,1.3),q.z+rnd(-1.3,1.3),c,0);
        G.floatText(q.x,Y0+2.6,q.z,'-'+String(ev.d).replace('.',','),'dmg');G.beep(ev.j===me?130:420,.12,'square',.05*near(q.x,q.z),ev.j===me?-50:120);
        if(ev.i===me&&ev.d===CFG.DMG[0]&&R)R.pop('Volltreffer!','gold');
        if(ev.j===me&&!ctx.isBot(me)){const h=COL[colI(ctx,ev.i)][1],b=[];for(let k=0;k<5;k++){const x=rnd(5,95),y=rnd(8,90),r=rnd(5,11);b.push('radial-gradient(circle at '+x.toFixed(0)+'% '+y.toFixed(0)+'%,'+h+' 0 '+r.toFixed(1)+'vmin,transparent '+(r+.4).toFixed(1)+'vmin)');}splE.style.background=b.join(',');L.splT=1.1;}}
      else if(ev.k==='out'){const q=posOf(ctx,ev.j);if(q){G.puff(q.x,Y0+1.4,q.z,RGB[ev.i>=0?colI(ctx,ev.i):colI(ctx,ev.j)],30);}G.noise(.3,.08,220);
        const nm=i=>i===me?'Du':human(ctx,i)?ctx.pl[i].name:COL[colI(ctx,i)][0];
        if(ev.j===me)G.banner('Du bist raus!');else if(ev.i===me){if(R)R.pop(nm(ev.j)+' ist raus!','gold');else G.toast(nm(ev.j)+' ist raus!');G.beep(880,.15,'triangle',.05);}else G.toast(nm(ev.j)+' ist raus!');}
      else if(ev.k==='taken'&&ev.i===me){G.toast('Diese Farbe hat schon ein Mitspieler.');}},
    where(ctx,i){const q=posOf(ctx,i);return q?{x:q.x,y:q.y+.75,z:q.z,hide:!alive(ctx,i)}:null;},
    end(ctx){score(ctx);return ctx.s.sc;},
    reward(ctx,res,me){if(PT.auto)return;const d=D();d.games++;d.out+=ctx.s.k[me]||0;if(res.rk[me]===0&&ctx.s.h[me]>0){d.wins++;try{const A=SH.album;if(A){A.give('pty_panzer');if(ctx.s.h[me]===CFG.HP)A.give('pty_panzerg');}}catch(e){err(e);}}},
    render(ctx,m,mt){const s=ctx.s;if(!s.h||!ON)return;drawSplats(m);
      const cam=G.CAMK&&G.CAMK.mv!=null?G.CAMK.mv:P.yaw;
      for(let i=0;i<ctx.pl.length;i++){const q=posOf(ctx,i);if(!q)continue;const a=alive(ctx,i),c=RGB[colI(ctx,i)];
        drawTank(m,q.x,Y0,q.z,L.hl[i]!=null?L.hl[i]:q.yaw,q.yaw,c,{dead:!a,rc:L.rc[i],flash:L.fl[i],tw:L.tw[i]});
        if(ctx.isBot(i)){const w=a?0:Math.sin(G.time*7+i)*.25;PT.drawZ(m,q.x,Y0+.6,q.z,Math.PI-q.yaw,{col:Object.assign(PT.botCol(0),{body:c}),hat:c,la:a?-.9:-2.8+w,ra:a?-.9:-2.8-w});}
        /* Herz-Kugeln über den anderen Panzern */
        if(a&&i!==ctx.me){const b=M.mul(M.tr(q.x,Y0+3.05,q.z),M.ry(-cam));for(let k=0;k<CFG.HP;k++){const f=s.h[i]-k,x=(k-2)*.34;m.box(b,x-.14,-.14,-.03,x+.14,.14,.03,C.dark);if(f>0)m.box(b,x-.11,-.11,.02,f>=1?x+.11:x,.11,.06,c);}}}
      for(const o of L.sh){const c=RGB[o.c],x=o.x,z=o.z,y=Y0+1.06;m.box(null,x-.2,y-.2,z-.2,x+.2,y+.2,z+.2,c);m.box(null,x-.26,y-.12,z-.12,x+.26,y+.12,z+.12,c);m.box(null,x-.12,y-.12,z-.26,x+.12,y+.12,z+.26,c);
        for(let k=1;k<4;k++){const r=.15-k*.03,px=x-Math.sin(o.a)*k*.4,pz=z+Math.cos(o.a)*k*.4;mt.box(null,px-r,y-r,pz-r,px+r,y+r,pz+r,c,.6-k*.13);}}
      /* Ziel-Punkte vor dem eigenen Panzer */
      if(ctx.me>=0&&alive(ctx,ctx.me)&&ctx.ph==='play'){const a=assist(ctx),sx=Math.sin(a),sz=-Math.cos(a),c=mix(RGB[colI(ctx,ctx.me)],C.white,.35);
        for(let d=2.4;d<CFG.ASSIST_R;d+=1.1){const x=P.x+sx*d,z=P.z+sz*d;if(wallAt(x,z))break;mt.box(null,x-.12,Y0+.07,z-.12,x+.12,Y0+.1,z+.12,c,.85);}}}
  };
  PT.add(GAME);

  /* Anzeige und Figuren in allen Phasen (auch Anleitung und Countdown) */
  function btnTxt(on){const b=document.getElementById('tAtk');if(b)b.textContent=on?'Schuss':'Schlag';}
  const VIEW_END={x:AREA.x0+W*CS/2,y:Y0+30,z:AREA.z1+20,yaw:0,pitch:-.75};   // Ergebnis: Blick auf die ganze bunte Arena
  function frame(){const ctx=cur();if(!ctx)return;const ph=PT.phase;document.body.classList.toggle('pz-pick',ph==='intro');
    if(ph==='res'||ph==='pod'){splE.style.opacity=0;if(ph==='res'&&ON&&G.CAMK&&!G.CAMK.ov)G.CAMK.ov=VIEW_END;return;}hud(ctx);pose(ctx);}
  HOOK.update.push(dt=>{const ctx=cur();if(!ctx)return;try{frame();
      if(L.splT>0){L.splT-=dt;splE.style.opacity=clamp(L.splT*.8,0,.75).toFixed(2);}
      if(PT.phase==='intro'||PT.phase==='count'){P.y=Y0;P.vy=0;}}catch(e){err(e);}});
  /* Tasten: Leertaste schießt, 1 bis 6 wählt die Farbe (sonst sind 1 bis 9 Fähigkeiten und Leiste) */
  document.addEventListener('keydown',e=>{const ctx=cur();if(!ctx||G.state!=='play'&&G.state!=='modal'||(e.target&&e.target.tagName==='INPUT'))return;const ph=PT.phase;if(ph!=='intro'&&ph!=='count'&&ph!=='play')return;
    const n=/^(?:Digit|Numpad)([0-9])$/.exec(e.code);
    if(n){e.preventDefault();e.stopPropagation();if(ph!=='play'&&+n[1]>=1&&+n[1]<=6&&!e.repeat)choose(+n[1]-1);return;}
    if(e.code==='Space'){e.preventDefault();e.stopPropagation();if(ph==='play'&&!e.repeat&&G.state==='play'&&ctx.me>=0)ctx.act('a');}},true);
  function choose(c){const ctx=cur();if(!ctx||ctx.me<0)return;D().col=c;ctx.act('c',c);frame();}
  { const b=document.getElementById('tAtk');if(b)b.addEventListener('pointerdown',()=>{const c=cur();if(c&&c.ph==='play'&&G.state==='play'&&c.me>=0)c.act('a');}); }   // auch ein ganz kurzer Tipp schießt
  document.addEventListener('pointerdown',e=>{const b=e.target&&e.target.closest&&e.target.closest('.pzL [data-pa]');if(b&&cur())D().col=+b.dataset.pa.split(':')[1];},true);   // Lieblingsfarbe merken

  try{const A=SH.album;if(A&&A.def){A.def('pty_panzer','Farb-Panzer','#9b4de0',false,'Party');A.def('pty_panzerg','Blitzblanker Panzer','#ffd24a',true,'Party');}}catch(e){err(e);}
  if(G.achDef){G.achDef('ptPanzer','Letzter Panzer','Gewinne eine Panzerschlacht',()=>D().wins>=1,2);G.achDef('ptPanzer20','Farb-Meister','Schieß 20 Panzer in der Panzerschlacht ab',()=>D().out>=20,3);}

  SH.panzer={CFG,COL,MAP,AREA,STARTS,WALLS,Y0,GAME,data:D,los,wallAt,nextCell,choose,assist,local:L,get on(){return ON;},get match(){return cur();}};
});
