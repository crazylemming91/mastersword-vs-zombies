/* Wasserpistole: Party-Spiel Nr. 56 (Wunsch von teejay, Zettel vom 2.1., wuensche-teejay-2-1/).
   Vom Zettel: die Karte (13 mal 13 Kästchen) mit Mauern und hohen Blöcken, auf die man über graue Stufen kommt, kein Panzer, sondern
   zu Fuß mit Wasserpistole. Einstellungen mit „OK!“: Karten-Größe, Herzen, Teams (5 gegen 5 bis 4 Teams), Spieler, Schwierigkeit, Schaden.
   Teams, Farben, Herzen-Liste und Ergebnis kommen aus mods/kampf.js (wie bei der Panzerschlacht).
   Der Gastgeber rechnet Strahlen, Treffer und Bots, jedes Gerät läuft selbst. Arena auf Y0 = 90, nur während des Spiels da.
   Für Tests: G.shared.wasser */
MVZ.mod('wasser',function(G){
  'use strict';
  const {HOOK,M,P}=G,SH=G.shared,hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd;
  const err=e=>console.error('Mod-Fehler',e);
  const PT=SH.party,K=SH.kampf;if(!PT||!K){console.warn('wasser: Party-Insel oder kampf.js fehlt');return;}
  const {COL,RGB,human,alive,foe,out}=K;

  /* ================= Werte (Vorschlag, was nicht auf dem Zettel steht) ================= */
  const CFG={
    TIME:180,CS:{k:3,n:4,g:5.2},        // Runde 3:00, Kästchen-Größe klein, normal, groß
    SH:1.2,BH:2.4,WH:3,                 // Höhe von Stufe, hohem Block, Mauer
    R:.4,SPEED:6,ACC:12,JUMP:7.4,CLIMB:1.25,AIR:.35,   // so hoch kommt man im Gehen (eine Stufe) und im Sprung
    EYE:1.25,SHOT:24,LIFE:.95,RELOAD:.55,ZONE:[.26,.5,.8],
    ASSIST:[.1,.26],RANGE:21,
    SK:[.02,.2,.45,.75,1],              // sehr einfach bis unmöglich
    BOT_SP:[2.6,3],BOT_RL:[3,2.1],BOT_ERR:.34,OUT_T:6
  };
  /* ================= Karte vom Zettel =================
     # Mauer (zu hoch)   X hoher Block   s graue Stufe (führt auf den hohen Block) */
  const MAP=[
    '##...........',
    '.........#.#.',
    '..sXXXX..#.#.',
    '#...s.X..#.#.',
    '#.#.XXXXs....',
    '#.#...s......',
    '.........#.#.',
    '..#......#.#.',
    '..#sX..#...#.',
    '..#....#.###.',
    '.......#..s..',
    '..###.#..sXs.',
    '......#...s..'];
  const W=13,H=13,X0=104,Z0=10,Y0=90;let CS=4;
  if(MAP.length!==H||MAP.some(r=>r.length!==W))console.error('Mod-Fehler','wasser: Karte hat nicht 13 mal 13 Zeichen');
  const AREA={x0:X0,z0:Z0,x1:X0+W*CS,z1:Z0+H*CS},VIEW_END={yaw:0,pitch:-.8},CELLS=[],SPOT=[];
  const at=(c,r)=>c>=0&&r>=0&&c<W&&r<H?MAP[r][c]:'#',HT={'#':CFG.WH,X:CFG.BH,s:CFG.SH,'.':0},hOf=(c,r)=>HT[at(c,r)];
  const cOf=x=>Math.floor((x-X0)/CS),rOf=z=>Math.floor((z-Z0)/CS),cx=c=>X0+(c+.5)*CS,cz=r=>Z0+(r+.5)*CS;
  const top=(x,z)=>Y0+hOf(cOf(x),rOf(z));   // Oberkante an dieser Stelle
  function build(sz){CS=CFG.CS[sz]||4;AREA.x1=X0+W*CS;AREA.z1=Z0+H*CS;CELLS.length=SPOT.length=0;
    for(let r=0;r<H;r++)for(let c=0;c<W;c++)if(at(c,r)==='.'&&!(c===5&&r===3))CELLS.push({c,r,x:cx(c),z:cz(r)});
    SPOT.push(...K.spread(CELLS,8));VIEW_END.x=(AREA.x0+AREA.x1)/2;VIEW_END.y=Y0+W*CS*.7;VIEW_END.z=AREA.z1+W*CS*.35;}
  build('n');
  const midYaw=q=>dirTo((AREA.x0+AREA.x1)/2-q.x,(AREA.z0+AREA.z1)/2-q.z);
  /* freie Bahn für Wasser zwischen zwei Punkten im Raum */
  function los(a,b){const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,n=Math.ceil(hyp(dx,dy,dz)/.35);for(let i=1;i<n;i++){const k=i/n;if(a.y+dy*k<top(a.x+dx*k,a.z+dz*k))return false;}return true;}
  const gun=q=>({x:q.x,y:q.y+CFG.EYE,z:q.z}),body=q=>({x:q.x,y:q.y+1.1,z:q.z}),sees=(a,b)=>los(gun(a),body(b));
  /* aus Mauern und zu hohen Blöcken schieben. lim = so hoch darf man steigen */
  function keep(o,lim){const c=cOf(o.x),r=rOf(o.z);for(let pass=0;pass<2;pass++)for(let b=r-1;b<=r+1;b++)for(let a=c-1;a<=c+1;a++){if(a<0||b<0||a>=W||b>=H)continue;const t=at(a,b);if(t==='.'||(t!=='#'&&Y0+hOf(a,b)<=o.y+lim))continue;
      PT.pushOut(o,{x0:X0+a*CS,z0:Z0+b*CS,x1:X0+(a+1)*CS,z1:Z0+(b+1)*CS},CFG.R);}
    o.x=clamp(o.x,AREA.x0+CFG.R,AREA.x1-CFG.R);o.z=clamp(o.z,AREA.z0+CFG.R,AREA.z1-CFG.R);}
  /* Wege: hoch nur eine Stufe auf einmal, runter immer. Breitensuche vom Ziel aus */
  const D4=[[1,0],[-1,0],[0,1],[0,-1]],step=(c,r,a,b)=>{const t=at(a,b);return t!=='#'&&HT[t]-hOf(c,r)<=CFG.CLIMB;};
  function nextCell(c,r,tc,tr){if(c===tc&&r===tr)return[c,r];const seen=new Int8Array(W*H),q=[[tc,tr]];seen[tr*W+tc]=1;
    for(let k=0;k<q.length;k++){const u=q[k];for(const d of D4){const a=u[0]+d[0],b=u[1]+d[1];if(at(a,b)==='#'||seen[b*W+a]||!step(a,b,u[0],u[1]))continue;if(a===c&&b===r)return u;seen[b*W+a]=1;q.push([a,b]);}}return[c,r];}
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  function dirTo(dx,dz){return Math.atan2(dx,-dz);}
  const cur=()=>{const c=PT.ctx;return c&&c.id==='wasser'?c:null;};
  const posOf=(ctx,i)=>ctx.pos(i),colI=(ctx,i)=>ctx.s.c?ctx.s.c[i]:i%6;
  const DEF={games:0,wins:0,out:0,high:0,col:-1},D=()=>G.data('wasser',DEF);

  /* ================= Boden (nur während des Spiels) ================= */
  let ON=false;const onIsle=()=>G.S&&G.S.world===PT.idx;
  function floorAt(x,z,y){if(!ON||!onIsle()||y<Y0-4||x<AREA.x0-1||x>AREA.x1+1||z<AREA.z0-1||z>AREA.z1+1)return-Infinity;const t=at(cOf(x),rOf(z));return t==='#'?Y0:top(x,z);}
  G.GROUNDX.push(floorAt);
  function setOn(on){if(on===ON)return;ON=on;try{G.refresh();}catch(e){err(e);}}
  HOOK.world.push(()=>{ON=false;});

  /* ================= Gastgeber: Wasser, Treffer, Zombies ================= */
  const r2=v=>+v.toFixed(2);
  function fire(ctx,i,q,a,p){const X=ctx.X,id=++X.id,cp=Math.cos(p),o={id,i,x:q.x+Math.sin(a)*.5,y:q.y+CFG.EYE,z:q.z-Math.cos(a)*.5,a,p,vx:Math.sin(a)*cp,vy:Math.sin(p),vz:-Math.cos(a)*cp,t:0};X.rl[i]=CFG.RELOAD;X.sh.push(o);
    ctx.fx({k:'shot',i,q:id,x:r2(o.x),y:r2(o.y),z:r2(o.z),a:+a.toFixed(3),p:+p.toFixed(3)});}
  function fly(o,dt,each){const n=Math.max(1,Math.ceil(CFG.SHOT*dt/.25)),st=CFG.SHOT*dt/n;for(let k=0;k<n;k++){o.x+=o.vx*st;o.y+=o.vy*st;o.z+=o.vz*st;if(o.y<top(o.x,o.z))return 1;if(each&&each(o))return 2;}return 0;}
  function shots(ctx,dt){const X=ctx.X,Z=CFG.ZONE;
    X.sh=X.sh.filter(o=>{o.t+=dt;if(o.t>CFG.LIFE)return false;return !fly(o,dt,()=>{for(let j=0;j<ctx.pl.length;j++){if(!foe(ctx,o.i,j)||!alive(ctx,j))continue;const q=X.ps[j];if(!q||o.y<q.y-.1||o.y>q.y+2.15)continue;
        const dx=q.x-o.x,dz=q.z-o.z,l=hyp(o.vx,o.vz)||1,sx=o.vx/l,sz=o.vz/l,d=hyp(dx,dz);if(d>Z[2]+.25||(dx*sx+dz*sz>0&&d>.3))continue;const off=Math.abs(dx*sz-dz*sx);if(off<Z[2]){hit(ctx,o,j,off);return true;}}return false;});});}
  function hit(ctx,o,j,off){const s=ctx.s,z=CFG.ZONE.findIndex(v=>off<v),d=K.DMG[ctx.st.o.dm][z<0?2:z];s.h[j]=Math.max(0,Math.round((s.h[j]-d)*2)/2);if(ctx.X.B[j])ctx.X.B[j].mad=o.i;
    ctx.fx({k:'hit',q:o.id,i:o.i,j,d});if(s.h[j]<=0)out(ctx,j,o.i);}
  function bot(ctx,i,dt){const s=ctx.s,X=ctx.X,b=s.p[i],B=X.B[i],sk=ctx.skill(i),c=cOf(b.x),r=rOf(b.z),n=ctx.pl.length;
    B.rt-=dt;if(B.rt<=0||B.tg<0||!alive(ctx,B.tg)){B.rt=rnd(1.2,2.4);let best=-1,bv=1e9;
      for(let j=0;j<n;j++){if(!foe(ctx,i,j)||!alive(ctx,j)||!X.ps[j])continue;const q=X.ps[j];let v=hyp(q.x-b.x,q.z-b.z)*rnd(.75,1.3)+(sees(b,q)?0:9);if(j===B.mad)v*=.7;if(human(ctx,j)&&!s.t)v*=1.75-sk;if(v<bv){bv=v;best=j;}}
      B.tg=best;B.mad=-1;}
    const q=B.tg>=0?X.ps[B.tg]:null,d=q?hyp(q.x-b.x,q.z-b.z):99,vis=!!q&&d<CFG.RANGE-2&&sees(b,q);B.see=vis?B.see+dt:0;
    /* Laufen von Kästchen zu Kästchen. Wer gut ist, geht gern auf die hohen Blöcke */
    B.wt-=dt;if(hyp(B.wx-b.x,B.wz-b.z)<.4||B.wt<=0){let m=null;
      if(q&&!(vis&&d<12))m=nextCell(c,r,cOf(q.x),rOf(q.z));
      if(!m||(m[0]===c&&m[1]===r)){const fr=D4.map(e=>[c+e[0],r+e[1]]).filter(e=>step(c,r,e[0],e[1])),good=q?fr.filter(e=>hyp(cx(e[0])-q.x,cz(e[1])-q.z)>3.5):fr,up=good.filter(e=>hOf(e[0],e[1])>0),L0=up.length&&Math.random()<.3+.5*sk?up:good.length?good:fr;m=L0.length?L0[Math.floor(Math.random()*L0.length)]:[c,r];}
      const j=CS*.17;B.wx=cx(m[0])+rnd(-j,j);B.wz=cz(m[1])+rnd(-j,j);B.wt=CS*.7;}
    const dx=B.wx-b.x,dz=B.wz-b.z,l=hyp(dx,dz)||1,sp=Math.min(CFG.BOT_SP[0]+CFG.BOT_SP[1]*sk,l/dt);b.x+=dx/l*sp*dt;b.z+=dz/l*sp*dt;
    for(let j=0;j<n;j++){if(j===i||!alive(ctx,j)||!X.ps[j])continue;const o=X.ps[j],ex=b.x-o.x,ez=b.z-o.z,e=hyp(ex,ez);if(e<.9&&e>.01&&Math.abs(b.y-o.y)<1.5){b.x+=ex/e*(.9-e);b.z+=ez/e*(.9-e);}}
    keep(b,CFG.CLIMB);const g=floorAt(b.x,b.z,b.y);if(b.y<g){b.y=Math.min(g,b.y+7*dt);B.vy=0;}else{B.vy=(B.vy||0)-20*dt;b.y=Math.max(g,b.y+B.vy*dt);if(b.y<=g)B.vy=0;}
    let want=dirTo(dx,dz);if(vis){const t=d/CFG.SHOT*sk,v=X.v[B.tg];want=dirTo(q.x+v.x*t-b.x,q.z+v.z*t-b.z)+B.er;}
    const df=wrap(want-b.yaw),mx=(2.4+4*sk)*dt;b.yaw+=clamp(df,-mx,mx);
    if(vis&&X.rl[i]<=0&&B.see>.9-.65*sk&&Math.abs(df)<.07){fire(ctx,i,b,b.yaw,Math.atan2(q.y-b.y-.15,d));X.rl[i]=(CFG.BOT_RL[0]-CFG.BOT_RL[1]*sk)*rnd(.9,1.2);B.er=(Math.random()+Math.random()-1)*CFG.BOT_ERR*(1.08-sk);}
  }

  /* ================= Jedes Gerät: Strahlen, Pfützen, eigene Figur ================= */
  const L={sh:[],sp:[],lp:[],w:[],fl:[],rl:0,vx:0,vz:0,spec:false,splT:0,dr:0};
  function clear(){L.sh=[];L.sp=[];L.lp=[];L.w=[];L.fl=[];L.rl=0;L.vx=L.vz=0;L.spec=false;L.splT=0;}
  const near=(x,z)=>clamp(1-hyp(x-P.x,z-P.z)/35,.08,1),WAT=[.35,.72,1],WHI=[.9,.97,1];
  function puddle(x,y,z){L.sp.push({x,y:y+.015+Math.random()*.02,z,r:rnd(.25,.55),t:G.time});const mx=G.touch?50:110;if(L.sp.length>mx)L.sp.splice(0,L.sp.length-mx);}
  function splash(o){let x=o.x,z=o.z,y=o.y;for(let k=0;k<10&&y<top(x,z);k++){x-=o.vx*.06;y-=o.vy*.06;z-=o.vz*.06;}G.puff(x,y,z,WAT,7);puddle(x-o.vx*.3,top(x-o.vx*.3,z-o.vz*.3),z-o.vz*.3);G.noise(.06,.03*near(x,z),1600);}
  function localShots(dt){L.sh=L.sh.filter(o=>{o.t+=dt;if(o.t>CFG.LIFE){G.puff(o.x,o.y,o.z,WAT,2);return false;}if(fly(o,dt)){splash(o);return false;}return true;});}
  /* Zielhilfe: seitlich ein bisschen, nach oben und unten ganz von selbst */
  function assist(ctx){const cone=CFG.ASSIST[G.touch?1:0];let b={a:P.yaw,p:0},bv=cone;const me={x:P.x,y:P.y,z:P.z};for(let j=0;j<ctx.pl.length;j++){if(!foe(ctx,ctx.me,j)||!alive(ctx,j))continue;const q=posOf(ctx,j);if(!q)continue;
      const d=hyp(q.x-P.x,q.z-P.z);if(d>CFG.RANGE||d<.3)continue;const a=dirTo(q.x-P.x,q.z-P.z),e=Math.abs(wrap(a-P.yaw));if(e<bv&&sees(me,q)){bv=e;b={a,p:Math.atan2(q.y-P.y-.15,d),j};}}return b;}
  function walk(ctx,dt){
    P.root=Math.max(P.root||0,.2);P.dash=0;P.dodgeCd=Math.max(P.dodgeCd,.3);P.kx=P.kz=0;
    const Q=G.keys||{},J=MVZ.joy||{x:0,y:0};let f=0,r=0;
    if(G.state==='play'){if(Q.KeyW||Q.ArrowUp)f+=1;if(Q.KeyS||Q.ArrowDown)f-=1;if(Q.KeyD)r+=1;if(Q.KeyA)r-=1;f-=J.y;r+=J.x;if(Q.Space&&P.ground){P.vy=CFG.JUMP;P.ground=false;P.y+=.03;G.beep(330,.08,'triangle',.02,120);}}
    const l=hyp(f,r),m=l>1?1/l:1,sn=Math.sin(P.yaw),cs=Math.cos(P.yaw),k=Math.min(1,dt*CFG.ACC);
    L.vx+=((sn*f+cs*r)*m*CFG.SPEED-L.vx)*k;L.vz+=((-cs*f+sn*r)*m*CFG.SPEED-L.vz)*k;P.x+=L.vx*dt;P.z+=L.vz*dt;
    for(let j=0;j<ctx.pl.length;j++){if(j===ctx.me||!alive(ctx,j))continue;const q=posOf(ctx,j);if(!q||Math.abs(q.y-P.y)>1.5)continue;const ex=P.x-q.x,ez=P.z-q.z,e=hyp(ex,ez);if(e<.9&&e>.01){P.x+=ex/e*(.9-e);P.z+=ez/e*(.9-e);}}
    keep(P,P.ground?CFG.CLIMB:CFG.AIR);
    if(P.y>=Y0+CFG.BH-.05&&!L.hi){L.hi=true;if(!ctx.isBot(ctx.me))D().high++;}}
  function legs(ctx,dt){for(let i=0;i<ctx.pl.length;i++){const q=posOf(ctx,i);if(!q)continue;const o=L.lp[i]||(L.lp[i]={x:q.x,z:q.z,v:0}),d=hyp(q.x-o.x,q.z-o.z);o.x=q.x;o.z=q.z;if(d<2){L.w[i]=(L.w[i]||0)+d*2.1;o.v+=((dt>0?Math.min(1,d/dt/3):0)-o.v)*Math.min(1,dt*10);}if(L.fl[i]>0)L.fl[i]-=dt;}}
  const swing=i=>Math.sin(L.w[i]||0)*.65*((L.lp[i]||{}).v||0);
  function pose(ctx){try{const mk=(a,i)=>a?{dy:0,ra:-1.45,la:-1.15,rl:-swing(i),ll:swing(i),wp:1,noItem:true}:{dy:0,la:-2.8+Math.sin(G.time*7+i)*.25,ra:-2.8-Math.sin(G.time*7+i)*.25,wp:1,noItem:true};
      ctx.pl.forEach((p,i)=>{if(p.bot)return;if(i===ctx.me){P.pose=mk(alive(ctx,i),i);return;}const r=G.NET.remotes.find(x=>x.id===p.id);if(r){r.pose=mk(alive(ctx,i),i);r._ptPose=true;}});}catch(e){err(e);}}

  /* ================= Anzeige ================= */
  const splE=document.createElement('div');splE.id='wpSpl';document.body.appendChild(splE);
  G.css('#wpSpl{position:fixed;inset:0;pointer-events:none;z-index:6;opacity:0}body.wp-on #ptOv .pzG i{background:#2f9fe8}body.wp-on #ptOv .pzG.ok i{background:#7fd4ff}'+
    'body.wp-on #ptOv .wpX{position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px;border-radius:50%;background:#fff;box-shadow:0 0 0 2px rgba(0,0,0,.45);display:none}');
  function hud(ctx){const ph=ctx.ph;if(!ctx.s.h)return;let h=K.list(ctx);const live=ctx.me>=0&&alive(ctx,ctx.me);
    if(ph==='play')h+=live?'<div class="pzG"><i></i></div>':ctx.me>=0?'<div class="pzO">Du bist klitschnass und raus. Schau zu, wer gewinnt!</div>':'';
    ctx.ui(h);const g=ctx.el&&ctx.el.querySelector('.pzG i');if(g){const w=Math.round(100*(1-clamp(L.rl/CFG.RELOAD,0,1)));if(g._w!==w){g._w=w;g.style.width=w+'%';g.parentNode.classList.toggle('ok',w>=100);}}}

  /* ================= Zeichnen ================= */
  const mix=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k];
  const C={fl:[.93,.87,.68],fl2:[.89,.82,.62],wall:[.5,.56,.66],wall2:[.45,.51,.62],cap:[.96,.97,1],gold:[.98,.8,.28],gold2:[.94,.72,.2],goldT:[1,.88,.45],step:[.74,.75,.78],stepT:[.86,.87,.9],arr:[1,.82,.2],side:[.35,.6,.78],dark:[.13,.13,.15],white:[.97,.97,.97]};
  function drawStatic(m){
    for(let r=0;r<H;r++)for(let c=0;c<W;c++){const x=X0+c*CS,z=Z0+r*CS,x1=x+CS,z1=z+CS,t=at(c,r),o=(c+r)&1;
      if(t==='.'){m.top(x,z,x1,z1,Y0,o?C.fl:C.fl2);continue;}
      if(t==='#'){m.box(null,x,Y0,z,x1,Y0+CFG.WH-.2,z1,o?C.wall:C.wall2,1,G.T_STEIN);m.box(null,x-.04,Y0+CFG.WH-.2,z-.04,x1+.04,Y0+CFG.WH,z1+.04,C.cap);}
      else if(t==='X'){m.box(null,x,Y0,z,x1,Y0+CFG.BH-.15,z1,o?C.gold:C.gold2,1,G.T_STEIN);m.box(null,x,Y0+CFG.BH-.15,z,x1,Y0+CFG.BH,z1,C.goldT);}
      else{m.box(null,x,Y0,z,x1,Y0+CFG.SH-.1,z1,C.step,1,G.T_STEIN);m.box(null,x,Y0+CFG.SH-.1,z,x1,Y0+CFG.SH,z1,C.stepT);
        /* Pfeil zum hohen Block, kleine Trittstufe außen herum */
        for(const d of D4){const a=at(c+d[0],r+d[1]),mx=(x+x1)/2,mz=(z+z1)/2,hw=CS*.5;if(a==='X'){for(let k=0;k<4;k++){const w=(.34-k*.09)*CS*.6,q=CS*(.06+k*.09);if(d[0])m.box(null,mx+d[0]*q-CS*.045,Y0+CFG.SH,mz-w,mx+d[0]*q+CS*.045,Y0+CFG.SH+.03,mz+w,C.arr);else m.box(null,mx-w,Y0+CFG.SH,mz+d[1]*q-CS*.045,mx+w,Y0+CFG.SH+.03,mz+d[1]*q+CS*.045,C.arr);}}
          else if(a==='.'){const e=.45,bx=mx+d[0]*(hw+e/2),bz=mz+d[1]*(hw+e/2),ax=d[0]?e/2:hw*.7,az=d[0]?hw*.7:e/2;m.box(null,bx-ax,Y0,bz-az,bx+ax,Y0+CFG.SH/2,bz+az,C.stepT);}}}}
    const a=AREA,e=.7,h=1.3;for(const b of[[a.x0-e,a.z0-e,a.x1+e,a.z0],[a.x0-e,a.z1,a.x1+e,a.z1+e],[a.x0-e,a.z0,a.x0,a.z1],[a.x1,a.z0,a.x1+e,a.z1]]){m.box(null,b[0],Y0-3,b[1],b[2],Y0+h-.3,b[3],C.side);
      const hz=b[2]-b[0]>b[3]-b[1],len=hz?b[2]-b[0]:b[3]-b[1],n=Math.round(len/2);for(let k=0;k<n;k++){const p=len*k/n,q=len*(k+1)/n,c=k&1?C.white:WAT;if(hz)m.box(null,b[0]+p,Y0+h-.3,b[1],b[0]+q,Y0+h,b[3],c);else m.box(null,b[0],Y0+h-.3,b[1]+p,b[2],Y0+h,b[1]+q,c);}}
    m.box(null,a.x0-e,Y0-3.2,a.z0-e,a.x1+e,Y0-3,a.z1+e,C.side);}
  HOOK.stat.push((m,w,world)=>{if(world!==PT.idx||!ON)return;try{drawStatic(m);}catch(e){err(e);}});
  /* Wasserpistole in der rechten Hand, Tank in der Farbe des Spielers */
  function drawGun(m,q,c){const b=M.mul(M.tr(q.x,q.y+1.34,q.z),M.ry(Math.PI-q.yaw)),li=mix(c,C.white,.35);b[13]+=0;const x=-.36;
    m.box(b,x-.07,-.1,.45,x+.07,.1,1.05,c);m.box(b,x-.05,-.34,.55,x+.05,-.1,.7,mix(c,C.dark,.4));m.box(b,x-.11,.1,.5,x+.11,.34,.85,WAT);m.box(b,x-.12,.3,.55,x+.12,.38,.8,li);m.box(b,x-.04,-.04,1.05,x+.04,.05,1.3,C.white);m.box(b,x-.06,-.06,1.24,x+.06,.07,1.3,[1,.55,.15]);}

  /* ================= Das Party-Spiel ================= */
  const GAME={id:'wasser',nr:56,name:'Wasserpistole',col:'#2f9fe8',time:CFG.TIME,min:1,max:4,n:o=>o.tm?5*o.vs:o.n,intro:20,land:true,noRing:true,noEvening:true,anyPhase:true,actName:'Wasser spritzen',area:AREA,
    opts:[K.OPT.size(['k','n','g']),K.OPT.hp([3,4,5,6,7,8,9,10]),K.OPT.teams,K.OPT.vs(5,[2,3,4]),K.OPT.num([2,3,4,5,6,7,8],5),
      {k:'sk',n:'Schwierigkeit',d:1,v:[[0,'Sehr einfach'],[1,'Einfach'],[2,'Mittel'],[3,'Schwer'],[4,'Unmöglich']]},K.OPT.dmg(['a','b','e','c'])],optTxt:K.optTxt,resHtml:K.resHtml,ranks:K.ranks,fmt:K.fmt,
    goal:'Spritz die anderen nass. Wer zuletzt trocken bleibt, gewinnt!',
    short:'Wasserschlacht zu Fuß, allein oder im Team. Klettere über die Stufen nach oben!',
    desc:'Such dir links eine Farbe oder ein Team aus. Über die grauen Stufen kommst du auf die gelben Blöcke, von oben triffst du besser. Genau in die Mitte nimmt am meisten Herzen. Dein eigenes Team kannst du nicht treffen.',
    pc:'W A S D: laufen. Leertaste: springen. Maus: zielen. Klick halten: spritzen. Zahlen-Tasten: Farbe wählen.',touch:'Links: laufen. Rechts wischen: zielen. Knopf „Wasser“ halten: spritzen. Farbe links antippen.',
    sight:{mode:'chase',dist:5.6,pitch:.44,look:false},
    color(i,ctx){return COL[colI(ctx,i)][1];},chip(){return'';},
    view(ctx){build(ctx.st.o&&ctx.st.o.sz);},
    startPos(ctx,i){const q=CELLS[ctx.st.sp[i]];return{x:q.x,z:q.z,y:Y0,yaw:midYaw(q)};},
    start(ctx){const s=ctx.s,o=ctx.st.o;build(o.sz);ctx.X={};K.setup(ctx,CELLS,5,SPOT);ctx.pl.forEach(p=>{p.sk=clamp(CFG.SK[o.sk]+rnd(-.05,.05),0,1);});
      s.p=ctx.pl.map((p,i)=>{const q=CELLS[ctx.st.sp[i]];return ctx.isBot(i)?{x:q.x,z:q.z,y:Y0,yaw:midYaw(q)}:null;});
      Object.assign(ctx.X,{sh:[],id:0,rl:ctx.pl.map((p,i)=>ctx.isBot(i)?rnd(.6,1.6):0),ps:[],v:ctx.pl.map(()=>({x:0,z:0})),gone:ctx.pl.map(()=>0),endT:0,outT:0,
        B:ctx.pl.map((p,i)=>{const q=CELLS[ctx.st.sp[i]];return{tg:-1,rt:0,mad:-1,see:0,wt:0,wx:q.x,wz:q.z,er:rnd(-.1,.1),vy:0};})});K.score(ctx);},
    enter(ctx){document.body.classList.add('pz-on','wp-on');btnTxt(true);clear();L.hi=false;setOn(true);const c=D().col;if(ctx.me>=0&&c>=0&&c<8&&!ctx.s.t)ctx.act('c',c);frame();},
    leave(){document.body.classList.remove('pz-on','wp-on','pz-pick');btnTxt(false);setOn(false);clear();P.root=0;splE.style.opacity=0;if(P.pose&&P.pose.wp)P.pose=null;},
    localAct(ctx,a){if(a==='c'||a==='t')return ctx.ph!=='intro'&&ctx.ph!=='count';
      if(a==='a'){if(ctx.ph==='play'&&alive(ctx,ctx.me)&&L.rl<=0&&!ctx.isBot(ctx.me)){L.rl=CFG.RELOAD;const t=assist(ctx);ctx.act('k',[+t.a.toFixed(3),+t.p.toFixed(3)]);}return true;}},
    input(ctx,i,a,v,pos){const s=ctx.s;
      if(a==='c'||a==='t')K.pick(ctx,i,a,v,j=>{const q=CELLS[ctx.st.sp[j]],yaw=midYaw(q);if(ctx.isBot(j)){Object.assign(s.p[j],{x:q.x,z:q.z,yaw});ctx.X.B[j].wx=q.x;ctx.X.B[j].wz=q.z;}ctx.fx({k:'tp',i:j,x:q.x,z:q.z,y:Y0,yaw});});
      else if(a==='k'&&ctx.ph==='play'&&alive(ctx,i)&&ctx.X.rl[i]<=.15&&Array.isArray(v)&&isFinite(+v[0])&&isFinite(+v[1])){const q=posOf(ctx,i);if(!q)return;
        const ok=pos&&isFinite(pos.x)&&isFinite(pos.y)&&isFinite(pos.z)&&hyp(pos.x-q.x,pos.y-q.y,pos.z-q.z)<4;fire(ctx,i,ok?pos:q,+v[0],clamp(+v[1],-1.3,1.3));}},
    update(ctx,dt){const s=ctx.s,X=ctx.X,n=ctx.pl.length;
      if(X.endT>0){X.endT-=dt;shots(ctx,dt);if(X.endT<=0)ctx.done=true;return;}
      for(let i=0;i<n;i++){const q=posOf(ctx,i),o=X.ps[i];if(X.rl[i]>0)X.rl[i]-=dt;if(!q){X.gone[i]+=dt;if(X.gone[i]>5&&alive(ctx,i))out(ctx,i,-1);continue;}X.gone[i]=0;
        if(o&&dt>0){const k=Math.min(1,dt*6);X.v[i].x+=(clamp((q.x-o.x)/dt,-7,7)-X.v[i].x)*k;X.v[i].z+=(clamp((q.z-o.z)/dt,-7,7)-X.v[i].z)*k;}X.ps[i]={x:q.x,y:q.y,z:q.z};}
      for(let i=0;i<n;i++)if(ctx.isBot(i)&&alive(ctx,i)){bot(ctx,i,dt);const q=s.p[i];X.ps[i]={x:q.x,y:q.y,z:q.z};}
      shots(ctx,dt);K.score(ctx);
      const hum=ctx.pl.map((p,i)=>i).filter(i=>human(ctx,i)&&!ctx.isBot(i));
      if(K.sides(ctx)<=1)X.endT=1.4;else if(hum.length&&!hum.some(i=>alive(ctx,i))){X.outT+=dt;if(X.outT>=CFG.OUT_T)X.endT=.1;}},
    local(ctx,dt){const me=ctx.me;if(!ctx.s.h)return;if(L.rl>0)L.rl-=dt;
      if(me>=0){if(ctx.isBot(me)){const q=ctx.s.p&&ctx.s.p[me];if(q)P.yaw=q.yaw;P.root=.2;}
        else if(alive(ctx,me)){walk(ctx,dt);P.atkCd=Math.max(0,L.rl);}
        else{P.root=Math.max(P.root||0,.3);P.kx=P.kz=0;P.atkCd=.5;if(!L.spec){L.spec=true;const my=ctx;try{SH.cam.top({bounds:AREA,fit:true,y:Y0,maxDist:120,pitch:1.1,owner:'party',marker:false,alive:()=>cur()===my&&PT.phase==='play'});}catch(e){err(e);}}}}
      localShots(dt);},
    onEv(ctx,ev){const me=ctx.me,R=SH.rahmen&&!SH.rahmen.quick?SH.rahmen:null;
      if(ev.k==='shot'){const cp=Math.cos(ev.p);L.sh.push({id:ev.q,i:ev.i,x:ev.x,y:ev.y,z:ev.z,vx:Math.sin(ev.a)*cp,vy:Math.sin(ev.p),vz:-Math.cos(ev.a)*cp,t:0});const v=near(ev.x,ev.z);G.noise(.12,.06*v,2600);G.beep(ev.i===me?620:520,.08,'sine',.03*v,-260);}
      else if(ev.k==='hit'){L.sh=L.sh.filter(o=>o.id!==ev.q);const q=posOf(ctx,ev.j);L.fl[ev.j]=.2;if(q){G.puff(q.x,q.y+1.2,q.z,WAT,14);for(let k=0;k<3;k++){const x=q.x+rnd(-.9,.9),z=q.z+rnd(-.9,.9);puddle(x,top(x,z),z);}G.floatText(q.x,q.y+2.4,q.z,'-'+String(ev.d).replace('.',','),'dmg');G.noise(.15,.06*near(q.x,q.z),1200);}
        if(ev.i===me&&ev.d===K.DMG[ctx.st.o.dm][0]&&R)R.pop('Volltreffer!','gold');
        if(ev.j===me&&!ctx.isBot(me)){const b=[];for(let k=0;k<7;k++){const x=rnd(4,96),y=rnd(6,92),r=rnd(3,8);b.push('radial-gradient(circle at '+x.toFixed(0)+'% '+y.toFixed(0)+'%,rgba(190,232,255,.9) 0 '+(r*.3).toFixed(1)+'vmin,rgba(70,160,235,.75) '+r.toFixed(1)+'vmin,transparent '+(r+.4).toFixed(1)+'vmin)');}splE.style.background=b.join(',');L.splT=1;G.beep(160,.12,'square',.04,-50);}}
      else if(ev.k==='out'){const q=posOf(ctx,ev.j);if(q){G.puff(q.x,q.y+1,q.z,WAT,34);G.puff(q.x,q.y+1.4,q.z,RGB[colI(ctx,ev.j)],10);}G.noise(.35,.08,900);const nm=i=>i===me?'Du':K.nameOf(ctx,i);
        if(ev.j===me&&me>=0)G.banner('Klitschnass! Du bist raus!');else if(ev.i===me&&me>=0){if(R)R.pop(nm(ev.j)+' ist klitschnass!','gold');else G.toast(nm(ev.j)+' ist klitschnass!');G.beep(880,.15,'triangle',.05);}else if(ctx.pl.length<=9)G.toast(nm(ev.j)+' ist raus!');}
      else if(ev.k==='taken'&&ev.i===me)G.toast('Diese Farbe hat schon ein Mitspieler.');
      else if(ev.k==='full'&&ev.i===me)G.toast('In diesem Team sind schon nur echte Spieler.');
      else if(ev.k==='tp')L.lp[ev.i]=null;},
    where(ctx,i){const q=posOf(ctx,i);return q?{x:q.x,y:q.y+(ctx.s.t?-.15:.3),z:q.z,hide:!alive(ctx,i)||hyp(q.x-P.x,q.z-P.z)>26}:null;},
    end(ctx){K.score(ctx);return ctx.s.sc;},
    reward(ctx,res,me){if(PT.auto)return;const d=D();d.games++;d.out+=ctx.s.k[me]||0;if(res.rk[me]===0){d.wins++;try{const A=SH.album;if(A){A.give('pty_wasser');if(ctx.st.o.sk===4)A.give('pty_wasserg');}}catch(e){err(e);}}},
    render(ctx,m,mt){const s=ctx.s;if(!s.h||!ON)return;const cam=G.CAMK&&G.CAMK.mv!=null?G.CAMK.mv:P.yaw;
      for(const o of L.sp)mt.box(null,o.x-o.r,o.y,o.z-o.r*.8,o.x+o.r,o.y+.01,o.z+o.r*.8,WAT,.5);
      for(let i=0;i<ctx.pl.length;i++){const q=posOf(ctx,i);if(!q||!alive(ctx,i))continue;const c=RGB[colI(ctx,i)];
        if(ctx.isBot(i)){const fl=L.fl[i]>0,w=L.w[i]||0;PT.drawZ(m,q.x,q.y,q.z,Math.PI-q.yaw,{col:Object.assign(PT.botCol(0),{body:fl?mix(c,C.white,.6):c}),hat:c,walk:w*((L.lp[i]||{}).v>.15?1:0),la:-1.15,ra:-1.15});}
        drawGun(m,q,c);PT.ring(m,q.x,q.z,.55,c,q.y+.05);
        if(i!==ctx.me&&foe(ctx,Math.max(0,ctx.me),i))K.dots3(m,M.mul(M.tr(q.x,q.y+(ctx.isBot(i)?2.75:2.5),q.z),M.ry(-cam)),s.h[i],ctx.st.o.hp,c);}
      for(const o of L.sh)for(let k=0;k<7;k++){const r=.13-k*.013,d=k*.3;if(d>o.t*CFG.SHOT)break;const x=o.x-o.vx*d,y=o.y-o.vy*d,z=o.z-o.vz*d;(k?mt:m).box(null,x-r,y-r,z-r,x+r,y+r,z+r,k?WAT:WHI,.9-k*.09);}
      /* Ziel-Punkte vor der eigenen Figur */
      if(ctx.me>=0&&alive(ctx,ctx.me)&&ctx.ph==='play'){const t=assist(ctx),cp=Math.cos(t.p),vx=Math.sin(t.a)*cp,vy=Math.sin(t.p),vz=-Math.cos(t.a)*cp,c=t.j!=null?[1,.35,.25]:WHI;
        for(let d=2;d<CFG.RANGE;d+=1.1){const x=P.x+vx*d,y=P.y+CFG.EYE+vy*d,z=P.z+vz*d;if(y<top(x,z))break;mt.box(null,x-.06,y-.06,z-.06,x+.06,y+.06,z+.06,c,.75);}}}
  };
  PT.add(GAME);

  function btnTxt(on){const b=document.getElementById('tAtk');if(b)b.textContent=on?'Wasser':'Schlag';}
  function frame(){const ctx=cur();if(!ctx)return;const ph=PT.phase;document.body.classList.toggle('pz-pick',ph==='intro');
    if(ph==='res'||ph==='pod'){splE.style.opacity=0;if(ph==='res'&&ON&&G.CAMK&&!G.CAMK.ov)G.CAMK.ov=VIEW_END;return;}hud(ctx);pose(ctx);}
  HOOK.update.push(dt=>{const ctx=cur();if(!ctx)return;try{legs(ctx,dt);frame();G.MOD.fog[0]=130;G.MOD.fog[1]=320;
      if(L.splT>0){L.splT-=dt;splE.style.opacity=clamp(L.splT,0,.7).toFixed(2);}
      if(PT.phase==='intro'||PT.phase==='count'){P.y=Y0;P.vy=0;}}catch(e){err(e);}});
  function choose(c){const ctx=cur();if(!ctx||ctx.me<0)return;if(ctx.s.t)ctx.act('t',c);else{if(c>=(ctx.pl.length>6?8:6))return;D().col=c;ctx.act('c',c);}frame();}
  document.addEventListener('keydown',e=>{const ctx=cur();if(!ctx||G.state!=='play'&&G.state!=='modal'||(e.target&&e.target.tagName==='INPUT'))return;const ph=PT.phase;if(ph!=='intro'&&ph!=='count'&&ph!=='play')return;
    const n=/^(?:Digit|Numpad)([0-9])$/.exec(e.code);if(n){e.preventDefault();e.stopPropagation();if(ph!=='play'&&+n[1]>=1&&+n[1]<=8&&!e.repeat)choose(+n[1]-1);}},true);
  { const b=document.getElementById('tAtk');if(b)b.addEventListener('pointerdown',()=>{const c=cur();if(c&&c.ph==='play'&&G.state==='play'&&c.me>=0)c.act('a');}); }
  document.addEventListener('pointerdown',e=>{const c=cur(),b=c&&e.target&&e.target.closest&&e.target.closest('.pzL [data-pa]');if(b&&b.dataset.pa[0]==='c')D().col=+b.dataset.pa.split(':')[1];},true);

  try{const A=SH.album;if(A&&A.def){A.def('pty_wasser','Wasserpistole','#2f9fe8',false,'Party');A.def('pty_wasserg','Goldene Wasserpistole','#ffd24a',true,'Party');}}catch(e){err(e);}
  if(G.achDef){G.achDef('ptWasser','Staubtrocken','Gewinne eine Wasserschlacht',()=>D().wins>=1,2);G.achDef('ptWasser20','Regenmacher','Mach 20 Gegner mit der Wasserpistole klitschnass',()=>D().out>=20,3);}

  SH.wasser={CFG,MAP,AREA,CELLS,SPOT,Y0,GAME,data:D,los,top,nextCell,hOf,cx,cz,choose,assist,keep,local:L,get CS(){return CS;},get on(){return ON;},get match(){return cur();}};
});
