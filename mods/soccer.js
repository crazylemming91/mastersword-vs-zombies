/* Zombie-Fußball (Idee des Erfinders) als Party-Spiel Nr. 29 (seit 5.12., Wunsch des Erfinders: „soll den Minispielen hinzugefügt werden und nicht einzeln da stehen“).
   Gespielt wird auf dem normalen Party-Spielfeld der Party-Insel (mods/party.js), mit Anleitung, Countdown, Ergebnis, „Nochmal“,
   Zufallsspiel und Party-Abend wie bei allen Party-Spielen. Ein Kürbis ist der Ball.
   Regel des Erfinders: so viele Fußball-Zombies wie echte Spieler (allein 1 gegen 1, zu zweit 2 gegen 2 ...).
   Die Party-Bots (Plätze, die keine echten Spieler sind) gehören zur Zombie-Mannschaft: so viele, wie gebraucht werden, laufen als
   Fußball-Zombies auf dem Platz mit (mit ihrem Hut und Namen), die übrigen feuern am Rand an. Auf der Spieler-Seite gibt es keine Bots,
   sonst wären es mehr Spieler als Zombies.
   Wertung für Platz 1 bis 4: Sieger-Mannschaft vor Verlierer-Mannschaft (Sieg 100, Unentschieden 50), dazu 10 je Tor der Mannschaft
   und bei echten Spielern 1 je eigenem Tor. Zuschauende Bots bekommen 0. Alle Zahlen sind Vorschläge.
   Schießen: Schlag/Klick (in Blickrichtung) oder einfach in den Kürbis laufen; am Handy auch Tipp auf den Boden.
   Für Tests: G.shared.soccer (ganz unten). */
MVZ.mod('soccer',function(G){
  'use strict';
  const {HOOK,M,P}=G,SH=G.shared;
  const hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd;
  const err=e=>console.error('Mod-Fehler',e);
  const PT=SH.party;if(!PT){console.warn('soccer: Party-Insel fehlt');return;}
  const FC=PT.FC;

  /* ================= Werte (Vorschläge) ================= */
  const CFG={
    L:16,D:10,                 // Spielfeld auf dem Party-Feld: Länge (x) mal Breite (z), Mitte = Mitte des Party-Felds
    GW:3,GD:1.2,GH:2,          // Tor: Breite, Tiefe, Höhe
    TIME:90,WIN:3,             // 90 Sekunden oder 3 Tore
    PAUSE:2.2,KICKOFF:1.2,     // Pause nach einem Tor, kurze Wartezeit beim Anstoß
    R:.4,FRIC:.9,BOUNCE:.72,   // Ball: Radius, Bremsen, Abprall an der Bande
    KICK:12,PUSH:4.2,KICK_R:2.6,
    ZKICK:7.2,ZSPD:3.2,ZSPD2:2.8,KSPD:1.9,KSAVE:.55,ZCD:.9,
    STUN:1.2,
    PTS:{win:100,draw:50,goal:10,own:1}   // Wertung für die Platzierung
  };
  const S0=(()=>{const L=CFG.L,D=CFG.D,x0=FC.x-L/2,z0=FC.z-D/2;return{x0,z0,x1:x0+L,z1:z0+D,cx:FC.x,cz:FC.z,L,D};})();
  const ROLES={1:['st'],2:['st','df'],3:['st','df','tw'],4:['st','st','df','tw']};
  const DIFF=[{sp:.72,save:.55,kick:.85},{sp:.8,save:.65,kick:.9},{sp:.93,save:.85,kick:.97}];
  const DK=()=>{try{const d=SH.diff;return d?d.k(DIFF):DIFF[0];}catch(e){return DIFF[0];}};

  /* ================= Daten (Siege, Erfolge) ================= */
  const DEF={games:0,wins:0,draws:0,goals:0,best:0,zero:0};
  let dd=null;
  function D(){const m=G.S.mods;if(!dd||!m||m.soccer!==dd)dd=G.data('soccer',DEF);return dd;}
  HOOK.start.push(()=>{dd=null;});

  /* ================= Mannschaften ================= */
  const human=(ctx,i)=>{const p=ctx.pl[i];return !!p&&(!p.bot||!!p.sim);};
  const team=ctx=>ctx.pl.map((p,i)=>i).filter(i=>human(ctx,i));
  const zbots=ctx=>ctx.pl.map((p,i)=>i).filter(i=>!human(ctx,i));
  function kickPos(ctx,i){const t=team(ctx),k=Math.max(0,t.indexOf(i)),n=t.length,dz=n===1?0:(k/(n-1)-.5)*2*Math.min(3,1.4*(n-1));
    return{x:S0.cx-3.4-(k%2)*1.2,z:S0.cz+dz,yaw:Math.PI/2};}
  function fanPos(j){return{x:S0.x0+2+j*3.2,z:S0.z1+3.2,yaw:Math.PI};}
  function homePos(ctx){const n=ctx.st.n||1,r=ROLES[n]||ROLES[1],out=[];let f=0;const nf=r.filter(x=>x!=='tw').length;
    for(const ro of r){if(ro==='tw'){out.push({x:S0.x1-.6,z:S0.cz,role:'tw'});continue;}
      const dz=nf===1?0:(f/(nf-1)-.5)*2.8*(nf>2?1.2:1);out.push({x:ro==='df'?S0.cx+2.4:S0.cx-2.2,z:S0.cz+dz,role:ro});f++;}
    return out;}

  /* ================= Ball und Spiel (nur Gastgeber) ================= */
  function kickBall(b,dx,dz,sp,hop){const l=hyp(dx,dz)||1;b.vx=dx/l*sp;b.vz=dz/l*sp;b.vy=hop||0;}
  function physics(b,h){
    const s=S0,R=CFG.R,top=s.cz-CFG.GW/2,bot=s.cz+CFG.GW/2;
    b.x+=b.vx*h;b.z+=b.vz*h;
    if(b.y>0||b.vy>0){b.vy-=18*h;b.y+=b.vy*h;if(b.y<=0){b.y=0;b.vy=b.vy<-2?-b.vy*.35:0;}}
    const f=Math.exp(-CFG.FRIC*h);b.vx*=f;b.vz*=f;
    if(b.z-R<s.z0){b.z=s.z0+R;b.vz=Math.abs(b.vz)*CFG.BOUNCE;}
    if(b.z+R>s.z1){b.z=s.z1-R;b.vz=-Math.abs(b.vz)*CFG.BOUNCE;}
    const inMouth=b.z>top+.12&&b.z<bot-.12;
    if(!inMouth){if(b.x-R<s.x0){b.x=s.x0+R;b.vx=Math.abs(b.vx)*CFG.BOUNCE;}if(b.x+R>s.x1){b.x=s.x1-R;b.vx=-Math.abs(b.vx)*CFG.BOUNCE;}}
    else{if(b.x<s.x0-CFG.GD+R){b.x=s.x0-CFG.GD+R;b.vx=Math.abs(b.vx)*.2;}if(b.x>s.x1+CFG.GD-R){b.x=s.x1+CFG.GD-R;b.vx=-Math.abs(b.vx)*.2;}}
    for(const px of[s.x0,s.x1])for(const pz of[top,bot]){const dx=b.x-px,dz=b.z-pz,d=hyp(dx,dz),m=R+.1;
      if(d<m&&d>1e-6){const nx=dx/d,nz=dz/d,vn=b.vx*nx+b.vz*nz;b.x=px+nx*m;b.z=pz+nz*m;if(vn<0){b.vx-=1.8*vn*nx;b.vz-=1.8*vn*nz;}}}
    if(b.x<s.x0||b.x>s.x1)b.z=clamp(b.z,top+R*.6,bot-R*.6);
  }
  function touchBall(b,ox,oz,r,minSp,vx,vz){
    const dx=b.x-ox,dz=b.z-oz,d=hyp(dx,dz),m=r+CFG.R;
    if(d>=m||b.y>.8)return false;
    const nx=d>1e-6?dx/d:1,nz=d>1e-6?dz/d:0;b.x=ox+nx*m;b.z=oz+nz*m;
    const want=Math.max(minSp,Math.min(10,(vx*nx+vz*nz)*1.25)),vn=b.vx*nx+b.vz*nz;
    if(vn<want){b.vx+=(want-vn)*nx;b.vz+=(want-vn)*nz;}
    return true;
  }
  function moveTo(z,tx,tz,sp,dt){const dx=tx-z.x,dz=tz-z.z,d=hyp(dx,dz);
    if(d<.08){z.vx=z.vz=0;return;}const v=Math.min(sp,d/dt);z.vx=dx/d*v;z.vz=dz/d*v;z.x+=z.vx*dt;z.z+=z.vz*dt;z.yaw=Math.atan2(dx,dz);z.w=(z.w||0)+v*dt*2.2;}
  function ai(ctx,dt){
    const s=S0,X=ctx.X,b=ctx.s.b,zs=ctx.s.z,gx=s.x0-.6,gz=s.cz;
    X.roleT-=dt;
    if(X.roleT<=0){X.roleT=.5;const fl=zs.filter(z=>z.role!=='tw').sort((a,c)=>hyp(a.x-b.x,a.z-b.z)-hyp(c.x-b.x,c.z-b.z));fl.forEach((z,i)=>{z.role=i<X.nSt?'st':'df';});}
    const bodies=team(ctx).map(i=>ctx.pos(i)).filter(Boolean);
    zs.forEach((z,k)=>{const Z=X.z[k];
      if(Z.cd>0)Z.cd-=dt;
      if(z.st>0){z.st=Math.max(0,z.st-dt);z.vx=z.vz=0;return;}
      const db=hyp(b.x-z.x,b.z-z.z);
      if(z.role==='tw'){
        X.keepZ+=(clamp(b.z,s.cz-CFG.GW/2+.45,s.cz+CFG.GW/2-.45)-X.keepZ)*Math.min(1,dt*3);
        moveTo(z,s.x1-.6,X.keepZ,CFG.KSPD*DK().sp,dt);
        if(db<.85&&Z.cd<=0&&b.y<1.2){const fast=hyp(b.vx,b.vz)>7;
          if(!fast||Math.random()<CFG.KSAVE*DK().save){kickBall(b,-1,rnd(-.7,.7),CFG.ZKICK*DK().kick*.9,2);Z.cd=CFG.ZCD;ctx.fx({k:'save',x:z.x,z:z.z});}else Z.cd=.5;}
        z.yaw=-Math.PI/2;return;}
      let gdx=gx-b.x,gdz=gz-b.z;const gl=hyp(gdx,gdz)||1;gdx/=gl;gdz/=gl;
      if(z.role==='st'){
        let tx=b.x-gdx*.7,tz=b.z-gdz*.7;const ahead=(z.x-b.x)*gdx+(z.z-b.z)*gdz;
        if(ahead>-.2&&db<2.2){const side=((z.x-b.x)*-gdz+(z.z-b.z)*gdx)>=0?1:-1;tx=b.x-gdx*.9-gdz*side*1.1;tz=b.z-gdz*.9+gdx*side*1.1;}
        moveTo(z,tx,tz,CFG.ZSPD*DK().sp*(ctx.s.sZ>ctx.s.sP?.93:1),dt);
        if(db<.95&&Z.cd<=0&&((b.x-z.x)*gdx+(b.z-z.z)*gdz)/(db||1)>.3){const a=rnd(-.22,.22),c=Math.cos(a),sn=Math.sin(a);
          kickBall(b,gdx*c-gdz*sn,gdx*sn+gdz*c,CFG.ZKICK*DK().kick*rnd(.85,1.1),1.5);Z.cd=CFG.ZCD;X.last=-1;}
      }else{
        const tx=clamp((b.x+s.x1-2)/2,s.cx,s.x1-2),tz=clamp(b.z*.6+s.cz*.4,s.z0+.6,s.z1-.6);
        moveTo(z,tx,tz,CFG.ZSPD2*DK().sp,dt);
        if(db<.95&&Z.cd<=0){kickBall(b,gdx,gdz+rnd(-.3,.3),CFG.ZKICK*DK().kick*.85,1.5);Z.cd=CFG.ZCD;X.last=-1;}
      }
      z.x=clamp(z.x,s.x0+.3,s.x1-.3);z.z=clamp(z.z,s.z0+.3,s.z1-.3);
      for(const q of bodies){const px=z.x-q.x,pz=z.z-q.z,pd=hyp(px,pz);if(pd<.75&&pd>1e-6){z.x=q.x+px/pd*.75;z.z=q.z+pz/pd*.75;}}
    });
    for(let i=0;i<zs.length;i++)for(let j=i+1;j<zs.length;j++){const a=zs[i],c=zs[j],dx=c.x-a.x,dz=c.z-a.z,d=hyp(dx,dz);if(d<.7&&d>1e-6){const k=(.7-d)/2;a.x-=dx/d*k;a.z-=dz/d*k;c.x+=dx/d*k;c.z+=dz/d*k;}}
    for(const z of zs)if(z.role!=='tw'&&!(z.st>0)&&touchBall(b,z.x,z.z,.35,2.2,z.vx||0,z.vz||0))X.last=-1;
  }
  /* Spieler-Seite im Test (Bot spielt für dich, PT.auto) und Test-Mitspieler: hinter den Ball laufen und aufs Zombie-Tor schießen */
  function autoPlay(ctx,i,dt){const q=ctx.s.p[i],b=ctx.s.b,X=ctx.X;if(!q)return;
    const gx=S0.x1+1,gz=S0.cz,dx=gx-b.x,dz=gz-b.z,l=hyp(dx,dz)||1,tx=b.x-dx/l*.9,tz=b.z-dz/l*.9,ox=q.x,oz=q.z;
    PT.moveTo(q,tx,tz,3.6+1.6*ctx.skill(i),dt);q.vx=(q.x-ox)/Math.max(dt,1e-3);q.vz=(q.z-oz)/Math.max(dt,1e-3);
    X.cd[i]=(X.cd[i]||0)-dt;if(hyp(b.x-q.x,b.z-q.z)<.8&&X.cd[i]<=0){X.cd[i]=.45;shoot(ctx,i,q.x,q.z,Math.atan2(dx,-dz));}}
  function shoot(ctx,i,px,pz,yaw){const b=ctx.s.b,fx=Math.sin(yaw),fz=-Math.cos(yaw),dx=b.x-px,dz=b.z-pz,d=hyp(dx,dz);
    if(d>CFG.KICK_R)return false;
    if(!(d<.9||(dx*fx+dz*fz)/d>.3)){return false;}
    const l=d||1;kickBall(b,fx*.8+dx/l*.2,fz*.8+dz/l*.2,CFG.KICK,3);ctx.X.last=i;ctx.fx({k:'kick',x:b.x,z:b.z});return true;}
  function attack(ctx,i,px,pz,yaw){
    if(ctx.s.ph!=='play'||!isFinite(px)||!isFinite(pz)||!isFinite(yaw))return;
    if(shoot(ctx,i,px,pz,yaw))return;
    const fx=Math.sin(yaw),fz=-Math.cos(yaw);
    for(const z of ctx.s.z){const ex=z.x-px,ez=z.z-pz,e=hyp(ex,ez);if(e<2.6&&(e<.8||(ex*fx+ez*fz)/e>.5)&&!(z.st>0)){z.st=CFG.STUN;z.x+=ex/(e||1)*.6;z.z+=ez/(e||1)*.6;ctx.fx({k:'oops',x:z.x,z:z.z});}}
  }
  function resetPlay(ctx){const b=ctx.s.b;b.x=S0.cx;b.z=S0.cz;b.y=b.vx=b.vz=b.vy=0;
    const h=homePos(ctx);ctx.s.z.forEach((z,k)=>{z.x=h[k].x;z.z=h[k].z;z.vx=z.vz=0;z.st=0;z.yaw=-Math.PI/2;ctx.X.z[k].cd=.6;});ctx.X.keepZ=S0.cz;
    team(ctx).forEach(i=>{if(ctx.isBot(i)&&ctx.s.p[i]){const q=kickPos(ctx,i);Object.assign(ctx.s.p[i],{x:q.x,z:q.z,yaw:q.yaw,vx:0,vz:0});}});
    ctx.X.last=-1;}
  function goal(ctx,mine){
    const s=ctx.s;if(s.ph!=='play')return;
    if(mine){s.sP++;const w=ctx.X.last;if(w>=0&&human(ctx,w))s.g[w]=(s.g[w]||0)+1;}else s.sZ++;
    score(ctx);ctx.fx({k:'goal',m:mine?1:0,x:s.b.x,z:s.b.z,w:mine?ctx.X.last:-1});
    s.ph='goal';ctx.X.pt=CFG.PAUSE;
  }
  /* laufende Punkte (für die Leiste und für end) */
  function score(ctx,fin){const s=ctx.s,n=ctx.st.n||1,zb=zbots(ctx).slice(0,n),P_=CFG.PTS;
    const rH=s.sP>s.sZ?P_.win:s.sP===s.sZ?P_.draw:0,rZ=s.sZ>s.sP?P_.win:s.sP===s.sZ?P_.draw:0;
    s.sc=ctx.pl.map((p,i)=>human(ctx,i)?(fin?rH:0)+s.sP*P_.goal+(s.g[i]||0)*P_.own:zb.indexOf(i)>=0?(fin?rZ:0)+s.sZ*P_.goal:0);}

  /* ================= Anzeige-Hilfen ================= */
  const SR=()=>{const r=SH.rahmen;return r&&!r.quick?r:null;};
  const C={line:[.95,.95,.92],board:[.6,.38,.18],post:[.97,.97,.97],net:[.95,.95,.95],pk:[.95,.52,.1],pk2:[.8,.38,.05],stem:[.25,.5,.15],g1:[.36,.66,.3],g2:[.32,.6,.27]};
  const ZCOL=[{leg:[.2,.25,.55],arm:[.46,.72,.38],body:[.88,.42,.12],head:[.5,.78,.42]},{leg:[.15,.15,.15],arm:[.46,.72,.38],body:[.95,.85,.2],head:[.5,.78,.42]}];
  const goalBoxes=()=>{const s=S0,t=CFG.GW/2,GD=CFG.GD,o=[];
    for(const[xa,xb]of[[s.x0-GD-.12,s.x0-GD],[s.x1+GD,s.x1+GD+.12]])o.push({x0:xa,z0:s.cz-t,x1:xb,z1:s.cz+t});
    for(const[xa,xb]of[[s.x0-GD,s.x0],[s.x1,s.x1+GD]]){o.push({x0:xa,z0:s.cz-t-.1,x1:xb,z1:s.cz-t});o.push({x0:xa,z0:s.cz+t,x1:xb,z1:s.cz+t+.1});}
    return o;};
  const GB=goalBoxes();
  function drawPitch(m,mt){
    const s=S0,y=.06,t=CFG.GW/2,GD=CFG.GD,H=CFG.GH,l=.07;
    for(let x=s.x0,i=0;x<s.x1-.01;x+=2,i++)m.box(null,x,.035,s.z0,Math.min(s.x1,x+2),y-.01,s.z1,i%2?C.g1:C.g2);
    const ln=(x0,z0,x1,z1)=>m.box(null,x0,y,z0,x1,y+.012,z1,C.line);
    ln(s.x0,s.z0,s.x1,s.z0+l);ln(s.x0,s.z1-l,s.x1,s.z1);ln(s.x0,s.z0,s.x0+l,s.z1);ln(s.x1-l,s.z0,s.x1,s.z1);ln(s.cx-l/2,s.z0,s.cx+l/2,s.z1);
    for(let i=0;i<20;i++){const a=i/20*Math.PI*2,r=1.8;ln(s.cx+Math.cos(a)*r-.08,s.cz+Math.sin(a)*r-.08,s.cx+Math.cos(a)*r+.08,s.cz+Math.sin(a)*r+.08);}
    for(const[gx,sd]of[[s.x0,1],[s.x1,-1]]){const bx=gx+sd*2.2;ln(Math.min(gx,bx),s.cz-t-1,Math.max(gx,bx),s.cz-t-1+l);ln(Math.min(gx,bx),s.cz+t+1-l,Math.max(gx,bx),s.cz+t+1);ln(bx-l/2,s.cz-t-1,bx+l/2,s.cz+t+1);}
    const bd=(x0,z0,x1,z1)=>m.box(null,x0,0,z0,x1,.32,z1,C.board);
    bd(s.x0-.12,s.z0-.12,s.x1+.12,s.z0);bd(s.x0-.12,s.z1,s.x1+.12,s.z1+.12);
    for(const gx of[s.x0,s.x1]){bd(gx-.06,s.z0,gx+.06,s.cz-t);bd(gx-.06,s.cz+t,gx+.06,s.z1);}
    for(const[gx,sd]of[[s.x0,-1],[s.x1,1]]){const bx=gx+sd*GD,xa=Math.min(gx,bx),xb=Math.max(gx,bx);
      for(const pz of[s.cz-t,s.cz+t]){m.box(null,gx-.07,0,pz-.07,gx+.07,H,pz+.07,C.post);m.box(null,bx-.05,0,pz-.05,bx+.05,H*.7,pz+.05,C.post);m.box(null,xa,H*.7-.05,pz-.04,xb,H*.7+.02,pz+.04,C.post);}
      m.box(null,gx-.07,H-.07,s.cz-t-.07,gx+.07,H+.07,s.cz+t+.07,C.post);
      const w=mt||m;w.box(null,bx-.02,0,s.cz-t,bx+.02,H*.7,s.cz+t,C.net,.35);w.box(null,xa,0,s.cz-t-.02,xb,H*.7,s.cz-t+.02,C.net,.35);w.box(null,xa,0,s.cz+t-.02,xb,H*.7,s.cz+t+.02,C.net,.35);
      for(let k=1;k<6;k++){const z=s.cz-t+k*CFG.GW/6;m.box(null,bx-.03,0,z-.015,bx+.03,H*.7,z+.015,[.85,.85,.85]);}}
  }
  function drawBall(m,b){const r=CFG.R,q=M.mul(M.mul(M.tr(b.x,(b.y||0)+r,b.z),M.ry(b.rot||0)),M.rx(b.roll||0));
    m.box(q,-r,-r*.85,-r,r,r*.85,r,C.pk);for(const k of[-.55,0,.55])m.box(q,k*r-.04,-r*.86,-r*1.02,k*r+.04,r*.86,r*1.02,C.pk2);
    m.box(q,-r*1.02,-r*.86,-.04,r*1.02,r*.86,.04,C.pk2);m.box(q,-.05,r*.85,-.05,.05,r*1.2,.05,C.stem);
    m.box(q,-.15,0,r+.01,-.05,.12,r+.03,[.15,.08,0]);m.box(q,.05,0,r+.01,.15,.12,r+.03,[.15,.08,0]);m.box(q,-.16,-.2,r+.01,.16,-.12,r+.03,[.15,.08,0]);}

  /* ================= Das Party-Spiel ================= */
  const GAME={id:'fussball',nr:29,name:'Zombie-Fußball',col:'#f08a24',time:CFG.TIME,actName:'Schießen',min:1,max:4,
    short:'Kürbis ins Tor, so viele Zombies wie Spieler',
    goal:'Schieß den Kürbis ins rechte Tor. Wer zuerst '+CFG.WIN+' Tore hat, gewinnt.',
    desc:'Ihr spielt gegen genauso viele Fußball-Zombies, wie ihr Spieler seid. Schießt den Kürbis ins rechte Tor. Wer zuerst '+CFG.WIN+' Tore hat, gewinnt, sonst zählt der Stand nach '+CFG.TIME+' Sekunden.',
    pc:'Laufen mit W A S D. Klick oder E schießt, auch einfach in den Kürbis laufen.',touch:'Laufen mit dem Steuerkreuz. „Schlag“ schießt, oder tipp dorthin, wohin der Ball soll.',
    sight:{mode:'top',bounds:{x0:S0.x0-CFG.GD-.6,z0:S0.z0-.6,x1:S0.x1+CFG.GD+.6,z1:S0.z1+.6},pitch:1.0,tap:true},
    area:{x0:S0.x0-CFG.GD,z0:S0.z0,x1:S0.x1+CFG.GD,z1:S0.z1},
    chip(v,i,ctx){const s=ctx.s;if(s.sP==null)return'';return human(ctx,i)?String(s.sP):zbots(ctx).slice(0,ctx.st.n||1).indexOf(i)>=0?String(s.sZ):'Fan';},
    fmt(v,i,ctx){const s=ctx&&ctx.s;if(!s||s.sP==null)return String(v);
      if(human(ctx,i)){const r=s.sP>s.sZ?'Gewonnen':s.sP===s.sZ?'Unentschieden':'Verloren',g=s.g[i]||0;return r+' '+s.sP+':'+s.sZ+(g?' · '+g+(g===1?' Tor':' Tore'):'');}
      if(zbots(ctx).slice(0,ctx.st.n||1).indexOf(i)>=0)return'Zombie-Team '+s.sZ+':'+s.sP;return'hat angefeuert';},
    startPos(ctx,i){return kickPos(ctx,i);},
    start(ctx){
      const n=clamp(team(ctx).length,1,4);ctx.st.n=n;
      const zb=zbots(ctx);
      ctx.s.b={x:S0.cx,z:S0.cz,y:0,vx:0,vz:0,vy:0,rot:0,roll:0};ctx.s.sP=0;ctx.s.sZ=0;ctx.s.g=ctx.pl.map(()=>0);ctx.s.ph='play';
      const h=homePos(ctx);ctx.s.z=h.map((q,k)=>({x:q.x,z:q.z,yaw:-Math.PI/2,w:0,st:0,role:q.role,bi:k<zb.length?zb[k]:-1}));
      ctx.s.p=ctx.pl.map((p,i)=>{if(human(ctx,i)){const q=kickPos(ctx,i);return{x:q.x,z:q.z,yaw:q.yaw,w:0};}const j=zb.indexOf(i)-n;return j>=0?Object.assign({w:0,fan:1},fanPos(j)):{x:0,z:0,yaw:0,w:0};});
      ctx.X={z:ctx.s.z.map(()=>({cd:.6})),roleT:0,nSt:ROLES[n].filter(r=>r==='st').length,keepZ:S0.cz,last:-1,pt:0,pv:{},cd:{}};
      score(ctx);},
    localAct(ctx,a,v){if(a==='a'){ctx.act('k',+P.yaw.toFixed(3));return true;}},
    input(ctx,i,a,v,pos){if(a!=='k'||!pos)return;const yaw=isFinite(+v)?+v:(ctx.pos(i)||{}).yaw||0;attack(ctx,i,+pos.x,+pos.z,yaw);},
    update(ctx,dt){
      const s=ctx.s,X=ctx.X,b=s.b;if(!b)return;
      /* Tempo der echten Spieler (für Schubser am Ball) */
      const vel={};for(const i of team(ctx)){const q=ctx.pos(i);if(!q)continue;const o=X.pv[i];vel[i]=o?{vx:(q.x-o.x)/Math.max(dt,1e-3),vz:(q.z-o.z)/Math.max(dt,1e-3)}:{vx:0,vz:0};X.pv[i]={x:q.x,z:q.z};}
      if(s.ph==='goal'){X.pt-=dt;physics(b,dt);
        if(X.pt<=0){if(s.sP>=CFG.WIN||s.sZ>=CFG.WIN){ctx.done=true;return;}resetPlay(ctx);s.ph='kick';X.pt=CFG.KICKOFF;ctx.fx({k:'kickoff'});}
        this.sync(ctx);return;}
      if(s.ph==='kick'){X.pt-=dt;if(X.pt<=0)s.ph='play';this.sync(ctx);return;}
      for(const i of team(ctx))if(ctx.isBot(i))autoPlay(ctx,i,dt);
      const nn=Math.max(1,Math.ceil(hyp(b.vx,b.vz)*dt/.25));
      for(let k=0;k<nn;k++){physics(b,dt/nn);
        for(const i of team(ctx)){const q=ctx.pos(i);if(!q||(q.y||0)>1.2)continue;const v=ctx.isBot(i)?{vx:q.vx||0,vz:q.vz||0}:vel[i]||{vx:0,vz:0};if(touchBall(b,q.x,q.z,.4,CFG.PUSH,v.vx,v.vz))X.last=i;}
        const top=S0.cz-CFG.GW/2,bot=S0.cz+CFG.GW/2;
        if(b.z>top&&b.z<bot){if(b.x<S0.x0-.15){goal(ctx,false);break;}if(b.x>S0.x1+.15){goal(ctx,true);break;}}}
      if(s.ph==='play')ai(ctx,dt);
      const r=hyp(b.vx,b.vz);b.roll=(b.roll||0)+r*dt/CFG.R;if(r>.3)b.rot=Math.atan2(b.vx,b.vz);
      this.sync(ctx);},
    /* Bots der Zombie-Mannschaft stehen dort, wo ihr Fußball-Zombie läuft (Namensschild, Ring) */
    sync(ctx){for(const z of ctx.s.z)if(z.bi>=0&&ctx.s.p[z.bi]){const q=ctx.s.p[z.bi];q.x=z.x;q.z=z.z;q.yaw=z.yaw;q.w=z.w||0;}},
    local(ctx,dt){if(ctx.me<0||(ctx.isBot&&ctx.isBot(ctx.me)))return;for(const g of GB)PT.pushOut(P,g,.35);},
    onEv(ctx,ev){const sr=SR();
      if(ev.k==='goal'){if(ev.m){if(sr){sr.num('Tor!','go');if(ev.w===ctx.me)sr.pop('+1','gold',true);}else G.banner('Tor!');G.beep(784,.12,'square',.06);setTimeout(()=>G.beep(1047,.25,'square',.06),120);G.puff(ev.x,1,ev.z,[1,.6,.1],22);}
        else{if(sr)sr.num('Tor für Zombies');else G.banner('Tor für die Zombies!');G.beep(220,.35,'sawtooth',.06,-60);G.puff(ev.x,1,ev.z,[.4,.8,.3],16);}}
      else if(ev.k==='kickoff'){if(ctx.me>=0&&!ctx.isBot(ctx.me)){const q=kickPos(ctx,ctx.me);P.x=q.x;P.z=q.z;P.yaw=q.yaw;P.kx=P.kz=0;}G.toast('Anstoß!');}
      else if(ev.k==='kick'){G.beep(180,.08,'square',.06);G.puff(ev.x,.4,ev.z,[.95,.55,.12],5);}
      else if(ev.k==='save'){G.beep(420,.08,'square',.04);G.floatText(ev.x,2.3,ev.z,'Gehalten!','xp');}
      else if(ev.k==='oops')G.floatText(ev.x,2.3,ev.z,'Hoppla!','dmg');},
    where(ctx,i){return ctx.s.p&&ctx.s.p[i];},
    end(ctx){score(ctx,true);return ctx.s.sc;},
    reward(ctx,res,me){try{if(ctx.me<0||!human(ctx,me)||PT.auto)return;const s=ctx.s,d=D();d.games++;d.goals+=s.g[me]||0;
      if(s.sP>s.sZ){d.wins++;if(s.sP-s.sZ>d.best)d.best=s.sP-s.sZ;if(s.sZ===0)d.zero++;const A=SH.album;if(A){A.give('fb_win');if(s.sZ===0)A.give('fb_zero');}}
      else if(s.sP===s.sZ)d.draws++;}catch(e){err(e);}},
    render(ctx,m,mt){
      drawPitch(m,mt);const s=ctx.s;if(!s.b)return;drawBall(m,s.b);
      const face=G.ZFACES&&G.ZFACES.N;
      s.z.forEach((z,k)=>{const st=z.st>0,sw=Math.sin(z.w||0)*.6,tw=z.role==='tw';
        if(z.bi>=0)PT.drawBot(m,z.bi,z.x,0,z.z,st?z.yaw+Math.sin(G.time*14)*.4:z.yaw,{walk:z.w,la:st?-2.6:tw?-1.2:undefined,ra:st?-2.6:tw?-1.2:undefined});
        else G.biped(m,z.x,0,z.z,st?z.yaw+Math.sin(G.time*14)*.4:z.yaw,1,tw?ZCOL[1]:ZCOL[0],sw,st?-2.6:-sw*.7+(tw?-1.2:0),st?-2.6:sw*.7+(tw?-1.2:0),face);});
      ctx.pl.forEach((p,i)=>{const q=s.p&&s.p[i];if(!q)return;
        if(q.fan){const bob=Math.sin(G.time*5+i)*.5;PT.drawBot(m,i,q.x,0,q.z,q.yaw,{la:-2.6+bob,ra:-2.6-bob});}
        else if(human(ctx,i)&&ctx.isBot(i))PT.drawBot(m,i,q.x,0,q.z,q.yaw,{walk:q.w});});}
  };
  PT.add(GAME);

  /* ================= Sticker und Erfolge ================= */
  try{const A=SH.album;if(A&&A.def){A.def('fb_win','Kürbis-Kicker','#f08a24',false,'Besonderes');A.def('fb_zero','Zu null gewonnen','#f08a24',true);}}catch(e){err(e);}
  if(G.achDef){
    G.achDef('fb_win1','Kürbis-Kicker','Gewinne ein Spiel Zombie-Fußball',()=>D().wins>=1,1);
    G.achDef('fb_zero','Die Null steht','Gewinne Zombie-Fußball, ohne ein Tor zu kassieren',()=>D().zero>=1,2);
    G.achDef('fb_win10','Fußball-Held','Gewinne 10 Spiele Zombie-Fußball',()=>D().wins>=10,3);
  }

  const cur=()=>{const c=PT.ctx;return c&&c.id==='fussball'?c:null;};
  G.shared.soccer={CFG,ROLES,GAME,FIELD:S0,data:D,team,zbots,
    get spot(){return cur()?S0:null;},
    get match(){return cur();},
    get ball(){const c=cur();return c&&c.s.b;},
    /* Test: Ball direkt vor ein Tor legen. mine=true: Tor der Zombies (rechts) */
    testGoal(mine){const c=cur();if(!c||!c.s.b)return;c.s.ph='play';const b=c.s.b;b.x=mine?S0.x1-.2:S0.x0+.2;b.z=S0.cz;b.vx=mine?6:-6;b.vz=0;}};
});
