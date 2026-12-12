/* Mod „party2“ (4.12.): Party-Spiele 15 bis 21 (Paket 2, erster Teil). Braucht mods/party.js (G.shared.party).
   15 Zombie-Rodeln, 16 Laternen-Jagd, 17 Turm-Stapeln, 18 Ballon-Platzen, 19 Farb-Feld, 20 Zombie-Angeln, 21 Bomben-Fangen.
   Alle Zahlen sind Vorschläge. Bauplan eines Spiels: siehe MODS.md „Party-Insel“. */
MVZ.mod('party2',function(G){
  'use strict';
  const PT=G.shared.party;if(!PT)return;
  const {P,M,HOOK}=G,SH=G.shared,hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd,PI=Math.PI,esc=G.esc;
  const FIELD=PT.FIELD;
  const pick=a=>a[Math.floor(Math.random()*a.length)];
  const facing=(x,z,tx,tz)=>Math.atan2(tx-x,-(tz-z));    // Spieler-Blick (P.yaw): vorwärts ist (sin, -cos)
  const LANES=[53.5,60.5,67.5,74.5];
  const CORNER=[[55,32],[73,32],[55,16],[73,16]];
  const SIT={la:-.7,ra:-.7,ll:-1.45,rl:-1.45,dy:-.5};
  /* Leuchtfarbe: wird durch das Licht geteilt, damit sie auch im Dunkeln hell bleibt */
  const glow=(c,k)=>{const l=G.MOD.light,f=k||1;return[c[0]*f/Math.max(.15,l[0]),c[1]*f/Math.max(.15,l[1]),c[2]*f/Math.max(.15,l[2])];};
  const data=()=>PT.data();
  const give=id=>{try{SH.album&&SH.album.give(id);}catch(e){}};
  /* Mitspieler (echte Menschen) bekommen eine Haltung, solange das Spiel läuft */
  function remotePose(ctx,pose){try{ctx.pl.forEach((p,i)=>{if(p.bot||i===ctx.me)return;const r=G.NET.remotes.find(x=>x.id===p.id);if(!r)return;r.pose=Object.assign({},pose);r._ptPose=true;});}catch(e){}}
  /* Fenster mit festen Knöpfen: frame (HTML mit data-k="name") wird nur neu gebaut, wenn er sich ändert. parts füllt die Stellen mit data-k. */
  function panel(ctx,frame,parts){if(ctx._frame!==frame||!ctx.el||!ctx.el.firstChild){ctx._frame=frame;ctx._parts={};ctx.ui(frame);}const el=ctx.el;if(!el)return;
    for(const k in parts){if(ctx._parts[k]===parts[k])continue;ctx._parts[k]=parts[k];const e=el.querySelector('[data-k="'+k+'"]');if(e)e.innerHTML=parts[k];}}
  function startPos(i){const q=CORNER[i%4];return{x:q[0],z:q[1],yaw:facing(q[0],q[1],PT.FC.x,PT.FC.z)};}
  function bot3d(ctx){return ctx.pl.map((p,i)=>{const q=CORNER[i%4];return{x:q[0],z:q[1],yaw:0,w:0};});}

  /* ============================================================
     15  Zombie-Rodeln: jeder hat eine Rodelbahn. Zombies stehen im Weg, Geschenke geben Schwung. Wer am weitesten kommt, gewinnt.
     Die Bahn ist für alle gleich (Liste in ctx.st.p: [Meter, Spur 0 bis 4, Art 0 Zombie / 1 Geschenk]).
     ============================================================ */
  const RO={T:45,zS:31,ahead:19,sub:1.25,v0:6,vmax:15,acc:.45,stun:1.1,gift:12,len:900};
  const roX=(i,k)=>LANES[i%4]+(k-2)*RO.sub;
  function roPattern(){const p=[];let d=16;
    while(d<RO.len){const f=Math.min(1,d/450),gap=rnd(7,10)-3.4*f,a=Math.floor(Math.random()*5),dd=+d.toFixed(1);p.push([dd,a,0]);
      if(Math.random()<.2+.4*f)p.push([dd,(a+1+Math.floor(Math.random()*4))%5,0]);
      if(Math.random()<.2)p.push([+(d+gap/2).toFixed(1),Math.floor(Math.random()*5),1]);
      d+=gap;}
    return p;}
  function roScan(ctx,i,from,to,fn){const p=ctx.st.p,n=ctx.H?ctx.H.n[i]:0;for(let j=n;j<p.length&&p[j][0]<to;j++){if(p[j][0]>from&&fn(p[j],j))return p[j];}return null;}
  PT.add({id:'rodeln',nr:15,name:'Zombie-Rodeln',col:'#8fd3ff',ui:true,time:RO.T,drawBots:true,
    get spots(){return LANES.map(x=>({x,z:RO.zS,yaw:0}));},
    cam(ctx){return ctx.me>=0?{x:LANES[ctx.me%4],y:6.6,z:RO.zS+6.4,yaw:0,pitch:-.52}:{x:64,y:12,z:46,yaw:0,pitch:-.45};},
    short:'Den Schneehang runter, Zombies ausweichen',desc:'Jeder hat eine eigene Rodelbahn. Lenke nach links und rechts. Weich den Zombies aus, sonst bremst du. Geschenke geben Schwung. Wer am weitesten rodelt, gewinnt.',
    pc:'Links und rechts mit A und D oder den Pfeiltasten. Du kannst auch die Knöpfe klicken.',touch:'Tippe auf die Knöpfe links und rechts.',
    keys:{ArrowLeft:'m:-1',KeyA:'m:-1',ArrowRight:'m:1',KeyD:'m:1'},
    fmt:v=>v+' m',chip:v=>v+' m',
    where(ctx,i){const L=ctx.s.L&&ctx.s.L[i];return L?{x:roX(i,L.k),z:RO.zS,y:.3}:null;},
    start(ctx){ctx.st.p=roPattern();ctx.s.L=ctx.pl.map(()=>({k:2,d:0,v:RO.v0,st:0,h:-1,c:[]}));ctx.H={n:ctx.pl.map(()=>0)};ctx.B=ctx.pl.map(()=>({t:.5}));},
    input(ctx,i,a,v){if(a!=='m')return;const L=ctx.s.L[i];if(L)L.k=clamp(L.k+(+v>0?1:-1),0,4);},
    bot(ctx,i,L,dt){const B=ctx.B[i];B.t-=dt;if(B.t>0)return;const sk=ctx.skill(i),look=4+7*sk;
      const danger=k=>!!roScan(ctx,i,L.d,L.d+look,q=>q[2]===0&&q[1]===k);
      let tgt=L.k;
      if(danger(L.k)){if(Math.random()<.4+.6*sk){const o=[L.k-1,L.k+1].filter(k=>k>=0&&k<5&&!danger(k));if(o.length)tgt=pick(o);}}
      else{const g=roScan(ctx,i,L.d+1.5,L.d+look,q=>q[2]===1);if(g&&g[1]!==L.k&&Math.random()<.3+.7*sk){const k=L.k+Math.sign(g[1]-L.k);if(!danger(k))tgt=k;}}
      if(tgt!==L.k){L.k=tgt;B.t=rnd(.16,.32)*(1.4-sk);}else B.t=rnd(.08,.2);},
    update(ctx,dt){const p=ctx.st.p,H=ctx.H;
      ctx.s.L.forEach((L,i)=>{
        if(ctx.isBot(i))this.bot(ctx,i,L,dt);
        if(L.st>0)L.st=Math.max(0,L.st-dt);
        else L.v=Math.min(RO.vmax,L.v+(RO.acc+(RO.vmax-L.v)*.07)*dt);
        L.d+=L.v*dt;
        while(H.n[i]<p.length&&p[H.n[i]][0]<=L.d){const j=H.n[i]++,q=p[j];if(q[1]!==L.k)continue;
          if(q[2]===0){if(L.st>0)continue;L.st=RO.stun;L.v=Math.max(4,L.v*.45);L.h=j;ctx.fx({k:'bump',i});}
          else{L.d+=RO.gift;L.c=L.c.concat([j]).slice(-3);ctx.fx({k:'gift',i});while(H.n[i]<p.length&&p[H.n[i]][0]<=L.d)H.n[i]++;}}
        ctx.s.sc[i]=Math.floor(L.d);});},
    onEv(ctx,ev){const me=ev.i===ctx.me;
      if(ev.k==='bump'){G.noise(.22,me?.16:.05,600);if(me){G.beep(150,.2,'sawtooth',.05,-60);G.toast('Bumm! Ein Zombie war im Weg.');}}
      else if(ev.k==='gift'){if(me){G.beep(880,.08,'triangle',.05);setTimeout(()=>G.beep(1320,.12,'triangle',.05),80);G.floatText(P.x,2.4,P.z-1,'+'+RO.gift+' m Schwung!','gain');}}},
    local(ctx,dt){const L=ctx.s.L&&ctx.me>=0?ctx.s.L[ctx.me]:null;
      if(L){const tx=roX(ctx.me,L.k);P.x+=(tx-P.x)*Math.min(1,dt*12);P.z=RO.zS;P.y=.32;P.yaw=0;P.pitch=-.2;P.pose=Object.assign({},SIT,L.st>0?{la:-2.8,ra:-2.8}:{});}
      remotePose(ctx,SIT);
      if(ctx.me<0||!L){ctx.ui('');return;}
      const sp=Math.round(L.v/RO.vmax*5);
      panel(ctx,'<div class="ptP2 ptLR"><button type="button" data-pa="m:-1">◀</button><div class="mi" data-k="i"></div><button type="button" data-pa="m:1">▶</button></div>',
        {i:'<b>'+Math.floor(L.d)+' m</b><small>Tempo '+'■'.repeat(sp)+'□'.repeat(5-sp)+'</small>'+(L.st>0?'<small class="bad">Bumm!</small>':'<small>&nbsp;</small>')});},
    render(ctx,m){const s=ctx.s,p=ctx.st.p;if(!s.L||!p)return;const t=G.time;
      ctx.pl.forEach((pl,i)=>{const L=s.L[i];if(!L)return;const lx=LANES[i%4],x0=lx-3.5,x1=lx+3.5;
        m.box(null,x0,0,12,x1,.07,36.5,[.94,.97,1]);m.box(null,x0,.07,12,x0+.12,.12,36.5,PT.PRGB[i%4]);m.box(null,x1-.12,.07,12,x1,.12,36.5,PT.PRGB[i%4]);
        for(let k=0;k<6;k++){const z=12+((k*4.3+L.d)%25);m.box(null,lx-2.8+((k*1.7)%5.5),.07,z,lx-2.4+((k*1.7)%5.5),.13,z+.3,[.82,.88,.98]);}
        for(let j=ctx.H?ctx.H.n[i]-3:0,n=0;j<p.length&&n<14;j++){if(j<0)continue;const q=p[j],dz=q[0]-L.d;if(dz>RO.ahead)break;if(dz<-5)continue;n++;
          const x=roX(i,q[1]),z=RO.zS-dz;if(z<12.3)continue;
          if(q[2]===0){if(j===L.h&&dz<0){PT.drawZ(m,x+.6,-.5,z,0,{la:-.2,ra:-2.9,al:.9});continue;}PT.drawZ(m,x,0,z,0,{walk:t*3+j,la:-1.5,ra:-1.5});}
          else if(!L.c.includes(j)){const y=.4+Math.sin(t*3+j)*.12;m.box(null,x-.32,y,z-.32,x+.32,y+.6,z+.32,[.85,.2,.25]);m.box(null,x-.34,y,z-.07,x+.34,y+.62,z+.07,[1,.85,.2]);m.box(null,x-.07,y,z-.34,x+.07,y+.62,z+.34,[1,.85,.2]);}}
        const q=ctx.isBot(i)?null:ctx.pos(i),sx=q?q.x:roX(i,L.k),z=RO.zS;
        m.box(null,sx-.45,.12,z-.8,sx+.45,.3,z+.8,[.62,.38,.18]);m.box(null,sx-.5,0,z-.9,sx-.38,.14,z+.9,[.35,.2,.1]);m.box(null,sx+.38,0,z-.9,sx+.5,.14,z+.9,[.35,.2,.1]);
        m.box(null,sx-.5,.14,z-1.05,sx+.5,.38,z-.9,[.35,.2,.1]);
        if(ctx.isBot(i))PT.drawBot(m,i,sx,-.25,z+.1,PI,{la:L.st>0?-2.8:-.7,ra:L.st>0?-2.8:-.7,walk:0});});
      for(const x of[49.2,78.8])for(let z=13;z<37;z+=4.5){m.box(null,x-.15,0,z-.15,x+.15,.8,z+.15,[.4,.27,.15]);for(let k=0;k<3;k++){const w=.9-k*.25;m.box(null,x-w,.8+k*.55,z-w,x+w,1.35+k*.55,z+w,k%2?[.95,.97,1]:[.18,.45,.3]);}}}
  });

  /* ============================================================
     16  Laternen-Jagd: im Dunkeln Glühwürmchen fangen. Hungrige Zombies fressen sie auch.
     ============================================================ */
  const LJ={T:45,n:10,zn:3,reach:2.1,eat:.9,zsp:1.5,fly:1.1,flee:1.9,gold:.12,area:{x0:52,z0:14,x1:76,z1:34}};
  const newFly=ctx=>{let x,z,k=0;do{x=rnd(LJ.area.x0+1,LJ.area.x1-1);z=rnd(LJ.area.z0+1,LJ.area.z1-1);k++;}while(k<8&&ctx.s.z&&ctx.s.z.some(q=>hyp(q.x-x,q.z-z)<4));return{x,z,g:Math.random()<LJ.gold?1:0};};
  PT.add({id:'laterne',nr:16,name:'Laternen-Jagd',col:'#ffe066',time:LJ.T,actName:'Fangen',area:LJ.area,
    short:'Glühwürmchen im Dunkeln fangen',desc:'Es ist Nacht auf der Insel. Fang mit deiner Laterne die Glühwürmchen. Hungrige Zombies wollen sie auch fressen, sei schneller! Ein goldenes zählt drei.',
    pc:'Laufen mit W A S D. Fangen mit Klick oder E, wenn ein Glühwürmchen nah ist.',touch:'Laufen mit dem Steuerkreuz. Fangen mit „Schlag“.',
    fmt:v=>v+(v===1?' Glühwürmchen':' Glühwürmchen'),
    startPos:(ctx,i)=>startPos(i),
    start(ctx){ctx.s.p=bot3d(ctx);ctx.s.z=[[58,24],[70,24],[64,18]].slice(0,LJ.zn).map(q=>({x:q[0],z:q[1],yaw:0,w:0}));ctx.s.f=[];for(let k=0;k<LJ.n;k++)ctx.s.f.push(newFly(ctx));
      ctx.H={f:ctx.s.f.map(()=>({tx:0,tz:0,tt:0}))};ctx.B=ctx.pl.map(()=>({r:0}));},
    grab(ctx,i,pos){let best=-1,bd=LJ.reach;ctx.s.f.forEach((f,k)=>{const d=hyp(f.x-pos.x,f.z-pos.z);if(d<bd){bd=d;best=k;}});
      if(best<0){ctx.fx({k:'miss',i});return false;}const f=ctx.s.f[best];ctx.s.sc[i]+=f.g?3:1;ctx.fx({k:'got',i,x:f.x,z:f.z,g:f.g});ctx.s.f[best]=newFly(ctx);ctx.H.f[best].tt=0;return true;},
    input(ctx,i,a,v,pos){if(a==='a'&&pos)this.grab(ctx,i,pos);},
    update(ctx,dt){const s=ctx.s,H=ctx.H,A=LJ.area,k=1+.5*ctx.t/LJ.T;
      s.f.forEach((f,j)=>{const h=H.f[j];let nx=0,nz=0,nd=99;for(let i=0;i<ctx.pl.length;i++){const q=ctx.pos(i);if(!q)continue;const d=hyp(q.x-f.x,q.z-f.z);if(d<nd){nd=d;nx=q.x;nz=q.z;}}
        if(nd<2.6){const dx=f.x-nx,dz=f.z-nz,l=hyp(dx,dz)||1;PT.moveTo(f,f.x+dx/l,f.z+dz/l,LJ.flee,dt);}
        else{h.tt-=dt;if(h.tt<=0||hyp(h.tx-f.x,h.tz-f.z)<.3){h.tt=rnd(1.5,3.5);h.tx=clamp(f.x+rnd(-5,5),A.x0+1,A.x1-1);h.tz=clamp(f.z+rnd(-5,5),A.z0+1,A.z1-1);}PT.moveTo(f,h.tx,h.tz,LJ.fly,dt);}
        f.x=clamp(f.x,A.x0+.5,A.x1-.5);f.z=clamp(f.z,A.z0+.5,A.z1-.5);delete f.yaw;delete f.w;});
      for(const z of s.z){let best=-1,bd=99;s.f.forEach((f,j)=>{const d=hyp(f.x-z.x,f.z-z.z);if(d<bd){bd=d;best=j;}});if(best<0)continue;const f=s.f[best];
        PT.moveTo(z,f.x,f.z,LJ.zsp*k,dt);if(bd<LJ.eat){ctx.fx({k:'eat',x:f.x,z:f.z});s.f[best]=newFly(ctx);}}
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const b=s.p[i],B=ctx.B[i],sk=ctx.skill(i);let best=-1,bd=99;
        s.f.forEach((f,j)=>{const d=hyp(f.x-b.x,f.z-b.z)-(f.g?4:0);if(d<bd){bd=d;best=j;}});if(best<0)return;const f=s.f[best];
        const d=PT.moveTo(b,f.x,f.z,2.6+1.6*sk,dt);if(d<1.7){B.r-=dt;if(B.r<=0){B.r=rnd(.2,.55)*(1.35-sk);this.grab(ctx,i,b);}}});},
    onEv(ctx,ev){if(ev.k==='got'){G.puff(ev.x,1.3,ev.z,ev.g?[1,.8,.2]:[.8,1,.4],ev.g?16:8);G.beep(ev.g?1320:990,.08,'triangle',.05);if(ev.i===ctx.me)G.floatText(ev.x,1.8,ev.z,ev.g?'+3 Gold!':'+1','gain');}
      else if(ev.k==='eat'){G.beep(140,.12,'sawtooth',.03,-40);G.floatText(ev.x,1.6,ev.z,'Mampf!','dmg');}
      else if(ev.k==='miss'&&ev.i===ctx.me)G.beep(220,.05,'triangle',.02);},
    render(ctx,m,mt){const s=ctx.s;if(!s.f)return;const t=G.time;
      for(const f of s.f){const y=1.2+Math.sin(t*3+f.x)*.3,r=f.g?.16:.11,c=f.g?[1,.75,.15]:[.85,1,.35];m.box(null,f.x-r,y-r,f.z-r,f.x+r,y+r,f.z+r,glow(c,1.2));
        if(mt){const h=f.g?.5:.36;mt.box(null,f.x-h,y-h,f.z-h,f.x+h,y+h,f.z+h,glow(c,.9),.22);}
        const wv=Math.sin(t*30+f.z)*.08;m.box(null,f.x-.22,y+.02+wv,f.z-.03,f.x+.22,y+.05+wv,f.z+.03,glow([.9,.95,1],.6));}
      for(const z of s.z){PT.drawZ(m,z.x,0,z.z,z.yaw,{walk:z.w,la:-1.6,ra:-1.6});const b=M.mul(M.tr(z.x,0,z.z),M.ry(z.yaw));m.box(b,-.17,1.77,.27,-.07,1.85,.3,glow([1,.2,.1]));m.box(b,.07,1.77,.27,.17,1.85,.3,glow([1,.2,.1]));}
      ctx.pl.forEach((p,i)=>{const q=ctx.isBot(i)?s.p[i]:ctx.pos(i);if(!q)return;
        if(ctx.isBot(i))PT.drawBot(m,i,q.x,0,q.z,q.yaw,{walk:q.w,ra:-1.3});
        if(!(i===ctx.me&&!ctx.isBot(i))){const yw=q.yaw||0,lx=q.x+Math.sin(yw)*.55,lz=q.z+(ctx.isBot(i)?Math.cos(yw):-Math.cos(yw))*.55;
          m.box(null,lx-.02,1.1,lz-.02,lx+.02,1.5,lz+.02,[.2,.2,.2]);m.box(null,lx-.17,.75,lz-.17,lx+.17,1.12,lz+.17,glow([1,.85,.45]));m.box(null,lx-.2,1.1,lz-.2,lx+.2,1.16,lz+.2,PT.PRGB[i%4]);}
        if(mt)mt.box(null,q.x-1.6,.05,q.z-1.6,q.x+1.6,.07,q.z+1.6,glow([1,.85,.45],.55),.18);});}
  });
  /* Nacht für die Laternen-Jagd: läuft nach dem Party-Gerüst (das stellt den Himmel jedes Mal auf Tag) */
  HOOK.update.push(()=>{const c=PT.ctx;if(!c||c.id!=='laterne'||PT.phase==='res'||!PT.onIsle())return;const D=G.MOD;D.fog[0]=12;D.fog[1]=60;
    const sk=[.04,.05,.14],li=[.3,.32,.5];for(let j=0;j<3;j++){D.sky[j]=sk[j];D.light[j]=li[j];}});

  /* ============================================================
     17  Turm-Stapeln: eine Kiste schwingt hin und her. Lass sie im richtigen Moment fallen.
     Alle 7 Sekunden rüttelt ein Zombie: schiefe Kisten fallen herunter. Der höchste Turm gewinnt.
     ============================================================ */
  const TU={T:50,xs:[55,61,67,73],z:21,h:.6,w:1.1,amp:1.7,w0:2.3,wk:.13,land:.8,perf:.13,cd:1,shake:7,warn:2.2,tip:.36,max:24};
  const tuOff=(T,t)=>Math.sin(Math.max(0,t-T.t0)*(TU.w0+TU.wk*T.o.length)-PI/2)*TU.amp;
  PT.add({id:'turm',nr:17,name:'Turm-Stapeln',col:'#c98a4a',ui:true,time:TU.T,drawBots:true,
    get spots(){return TU.xs.map(x=>({x:x-1.7,z:TU.z+.4,yaw:PI}));},
    cam:{x:64,y:5.4,z:37.5,yaw:0,pitch:-.1},
    short:'Kisten stapeln, der Zombie rüttelt',desc:'Über deinem Turm schwingt eine Kiste hin und her. Lass sie genau über dem Turm fallen. Achtung: Ein Zombie rüttelt immer wieder am Turm. Kisten, die zu weit überstehen, fallen dann heraus. Der höchste Turm gewinnt.',
    pc:'Leertaste, Enter oder der Knopf „Fallen lassen“.',touch:'Tippe auf „Fallen lassen“.',
    keys:{Space:'drop',Enter:'drop',ArrowDown:'drop',KeyS:'drop'},
    fmt:v=>v+(v===1?' Kiste':' Kisten'),chip:v=>v+' K',
    where(ctx,i){const T=ctx.s.T&&ctx.s.T[i];return T?{x:TU.xs[i%4]-1.7,z:TU.z+.4,y:0}:null;},
    start(ctx){ctx.s.T=ctx.pl.map(()=>({o:[],t0:0,cd:0,fl:null}));ctx.s.wr=0;ctx.s.sk=-9;ctx.H={sh:TU.shake};ctx.B=ctx.pl.map(()=>({e:0,t0:-1}));},
    localAct(ctx,a){if(a!=='drop')return false;if(ctx.me<0||PT.auto)return true;const T=ctx.s.T&&ctx.s.T[ctx.me];if(!T||T.cd>0)return true;ctx.act('d',+tuOff(T,ctx.t).toFixed(3));return true;},
    drop(ctx,i,x){const T=ctx.s.T[i];if(!T||T.cd>0||T.o.length>=TU.max)return false;x=clamp(+x||0,-TU.amp,TU.amp);
      const top=T.o.length?T.o[T.o.length-1]:0,rel=x-top;
      if(Math.abs(rel)<TU.perf){T.o.push(top);ctx.fx({k:'perf',i});}
      else if(Math.abs(rel)<TU.land){T.o.push(+x.toFixed(2));ctx.fx({k:'land',i});}
      else{T.fl=[+x.toFixed(2),+ctx.t.toFixed(2),T.o.length];ctx.fx({k:'miss',i});}
      T.cd=TU.cd;T.t0=+(ctx.t+TU.cd).toFixed(2);ctx.s.sc[i]=T.o.length;return true;},
    input(ctx,i,a,v){if(a==='d')this.drop(ctx,i,v);},
    update(ctx,dt){const s=ctx.s,H=ctx.H;
      H.sh-=dt;s.wr=H.sh<TU.warn?1:0;
      if(H.sh<=0){H.sh=TU.shake;s.sk=+ctx.t.toFixed(2);let lost=0;
        /* Jede Kiste, die zu weit über die Kiste darunter ragt, fällt heraus. Die Kisten darüber rutschen nach. */
        s.T.forEach((T,i)=>{const keep=[];let n=0;for(let j=0;j<T.o.length;j++){const below=keep.length?keep[keep.length-1]:0;if(Math.abs(T.o[j]-below)>TU.tip)n++;else keep.push(T.o[j]);}
          if(n){T.o=keep;lost+=n;ctx.fx({k:'fall',i,c:n});}s.sc[i]=T.o.length;});
        ctx.fx({k:'shake',lost});}
      s.T.forEach((T,i)=>{if(T.cd>0)T.cd=Math.max(0,T.cd-dt);if(T.fl&&ctx.t-T.fl[1]>1)T.fl=null;
        if(!ctx.isBot(i)||T.cd>0||T.o.length>=TU.max)return;const B=ctx.B[i],sk=ctx.skill(i);
        if(B.t0!==T.t0){B.t0=T.t0;B.e=rnd(-1,1)*(.95-.82*sk);}
        if(ctx.t-T.t0<.4)return;const top=T.o.length?T.o[T.o.length-1]:0,want=clamp(top+B.e,-TU.amp,TU.amp),off=tuOff(T,ctx.t);
        if(Math.abs(off-want)<.09)this.drop(ctx,i,off);});},
    onEv(ctx,ev){const me=ev.i===ctx.me,x=TU.xs[(ev.i||0)%4];
      if(ev.k==='perf'){G.beep(1175,.1,'triangle',me?.06:.02);if(me)G.floatText(x,1+((ctx.s.T&&ctx.s.T[ev.i])?ctx.s.T[ev.i].o.length:1)*TU.h,TU.z,'Perfekt!','gain');}
      else if(ev.k==='land')G.beep(520,.07,'square',me?.04:.015);
      else if(ev.k==='miss'){G.noise(.15,me?.12:.04,700);if(me)G.toast('Daneben!');}
      else if(ev.k==='fall'){G.puff(x,2,TU.z,[.8,.6,.35],14);G.noise(.35,.14,400);if(me)G.toast('Rumms! '+ev.c+(ev.c===1?' Kiste ist':' Kisten sind')+' heruntergefallen.');}
      else if(ev.k==='shake'){G.beep(90,.5,'sawtooth',.06,-30);G.banner(ev.lost?'Der Zombie rüttelt!':'Gerüttelt, aber alles hält!');}},
    local(ctx){const s=ctx.s,T=s.T&&ctx.me>=0?s.T[ctx.me]:null;if(!s.T)return;
      if(T)P.pose=T.cd>0?{la:-.3,ra:-2.4}:ctx.t-s.sk<1?{la:-2.8,ra:-2.8}:null;
      const can=T&&T.cd<=0&&T.o.length<TU.max;
      panel(ctx,'<div class="ptP2"><div class="mi" data-k="i"></div>'+(ctx.me>=0?'<button type="button" class="go" data-pa="drop"'+(can?'':' disabled')+'>'+(T&&T.o.length>=TU.max?'Turm fertig!':'Fallen lassen')+'</button>':'')+'</div>',
        {i:s.wr?'<b class="bad">Achtung, gleich rüttelt der Zombie!</b>':'Dein Turm: <b>'+(T?T.o.length:0)+'</b> Kisten'});},
    crate(m,x,y,z,c,b){m.box(b||null,x-TU.w/2,y,z-TU.w/2,x+TU.w/2,y+TU.h,z+TU.w/2,c);m.box(b||null,x-TU.w/2-.01,y+.24,z-TU.w/2-.01,x+TU.w/2+.01,y+.36,z+TU.w/2+.01,[.45,.28,.12]);},
    render(ctx,m){const s=ctx.s;if(!s.T)return;const t=ctx.t,shk=t-s.sk<1.1?(1.1-(t-s.sk)):0;
      s.T.forEach((T,i)=>{const bx=TU.xs[i%4],z=TU.z;m.box(null,bx-1.1,0,z-1.1,bx+1.1,.12,z+1.1,PT.PRGB[i%4]);
        T.o.forEach((o,k)=>{const w=shk?Math.sin(G.time*35+k)*.06*shk*(k+1)/3:0;this.crate(m,bx+o+w,.12+k*TU.h,z,(k%2)?[.78,.55,.3]:[.68,.47,.24]);});
        const n=T.o.length,yt=.12+n*TU.h;
        if(T.cd<=0&&n<TU.max){const ox=tuOff(T,t);const y=yt+1.4;m.box(null,bx-2.2,y+TU.h+1,z-.05,bx+2.2,y+TU.h+1.1,z+.05,[.3,.3,.32]);
          m.box(null,bx+ox-.02,y+TU.h,z-.02,bx+ox+.02,y+TU.h+1,z+.02,[.2,.2,.2]);this.crate(m,bx+ox,y,z,[.9,.66,.35]);
          if(i===ctx.me){const top=n?T.o[n-1]:0;m.box(null,bx+top-.05,yt+.02,z-.6,bx+top+.05,yt+.04,z+.6,[1,1,1]);}}
        if(T.fl){const u=t-T.fl[1],y0=.12+T.fl[2]*TU.h+1.4,y=Math.max(0,y0-u*u*14);this.crate(m,bx+T.fl[0]+Math.sign(T.fl[0]||1)*u*1.2,y,z+u*.8,[.9,.66,.35]);}
        if(ctx.isBot(i))PT.drawBot(m,i,bx-1.7,0,z+.4,0,{la:-.3,ra:T.cd>0?-2.4:-.3});});
      const sh=s.wr?Math.sin(G.time*20)*.4:0;PT.drawZ(m,64,0,TU.z-2.8,0,{s:1.45,la:-2.6+sh+(shk?Math.sin(G.time*40)*.5:0),ra:-2.6-sh-(shk?Math.sin(G.time*40)*.5:0),walk:shk?G.time*12:0});}
  });

  /* ============================================================
     18  Ballon-Platzen: jeder hat drei Ballons. Pikse die Ballons der anderen, schütze deine eigenen.
     ============================================================ */
  const BA={T:45,n:3,reach:1.9,cd:.7,shield:2.5,back:3.5,re:2,area:{x0:53,z0:14,x1:75,z1:34}};
  PT.add({id:'ballon',nr:18,name:'Ballon-Platzen',col:'#ff6fa8',time:BA.T,actName:'Piksen',area:BA.area,
    short:'Ballons der anderen platzen lassen',desc:'Jeder hat drei Ballons über dem Kopf. Lauf zu den anderen und piks ihre Ballons kaputt. Pass auf deine eigenen auf! Jeder geplatzte Ballon bringt zwei Punkte, jeder heile Ballon am Ende einen.',
    pc:'Laufen mit W A S D. Piksen mit Klick oder E, wenn jemand nah ist.',touch:'Laufen mit dem Steuerkreuz. Piksen mit „Schlag“.',
    fmt(v,i,ctx){return ctx&&ctx.s.pk?ctx.s.pk[i]+' geplatzt, '+ctx.s.b[i]+' Ballons übrig':v+' Punkte';},
    chip(v,i,ctx){return ctx&&ctx.s.b?v+' P · '+ctx.s.b[i]+' B':v+'';},
    startPos:(ctx,i)=>startPos(i),
    start(ctx){ctx.s.p=ctx.pl.map((p,i)=>{const q=CORNER[i%4];return{x:clamp(q[0],56,72),z:clamp(q[1],17,31),yaw:0,w:0};});const n=ctx.pl.length;
      ctx.s.b=new Array(n).fill(BA.n);ctx.s.sh=new Array(n).fill(0);ctx.s.pk=new Array(n).fill(0);ctx.s.sc=ctx.s.b.slice();ctx.H={cd:new Array(n).fill(0),rt:new Array(n).fill(0)};ctx.B=ctx.pl.map(()=>({r:.3,tt:0,tx:64,tz:24}));},
    poke(ctx,i,pos){const s=ctx.s,H=ctx.H;if(H.cd[i]>0)return false;H.cd[i]=BA.cd;let best=-1,bd=BA.reach;
      for(let k=0;k<ctx.pl.length;k++){if(k===i||s.b[k]<=0||s.sh[k]>0)continue;const q=ctx.pos(k);if(!q)continue;const d=hyp(q.x-pos.x,q.z-pos.z);if(d<bd){bd=d;best=k;}}
      if(best<0){ctx.fx({k:'swing',i});return false;}
      const q=ctx.pos(best);s.b[best]--;s.sh[best]=BA.shield;s.pk[i]++;if(s.b[best]<=0)H.rt[best]=BA.back;
      ctx.fx({k:'pop',i,o:best,x:q.x,z:q.z});
      if(!ctx.isBot(best)){const dx=q.x-pos.x,dz=q.z-pos.z,l=hyp(dx,dz)||1;ctx.fx({k:'kick',i:best,vx:dx/l*5,vz:dz/l*5});}
      return true;},
    input(ctx,i,a,v,pos){if(a==='a'&&pos)this.poke(ctx,i,pos);},
    update(ctx,dt){const s=ctx.s,H=ctx.H,A=BA.area;
      for(let i=0;i<ctx.pl.length;i++){H.cd[i]=Math.max(0,H.cd[i]-dt);s.sh[i]=Math.max(0,+(s.sh[i]-dt).toFixed(2));if(H.rt[i]>0){H.rt[i]-=dt;if(H.rt[i]<=0){s.b[i]=BA.re;s.sh[i]=BA.shield;ctx.fx({k:'new',i});}}}
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const b=s.p[i],B=ctx.B[i],sk=ctx.skill(i),sp=2.4+1.3*sk;
        if(s.b[i]<=0||B.fl>0){B.fl=(B.fl||0)-dt;B.tt-=dt;if(B.tt<=0){B.tt=1.5;B.tx=rnd(A.x0+2,A.x1-2);B.tz=rnd(A.z0+2,A.z1-2);}PT.moveTo(b,B.tx,B.tz,sp*.8,dt);return;}
        let best=-1,bd=99;for(let k=0;k<ctx.pl.length;k++){if(k===i||s.b[k]<=0)continue;const q=ctx.pos(k);if(!q)continue;const d=hyp(q.x-b.x,q.z-b.z)+(s.sh[k]>0?3:0);if(d<bd){bd=d;best=k;}}
        if(best<0)return;const q=ctx.pos(best);
        if(H.cd[i]>.15&&bd<2.5){const dx=b.x-q.x,dz=b.z-q.z,l=hyp(dx,dz)||1;PT.moveTo(b,b.x+dx/l*2-dz/l,b.z+dz/l*2+dx/l,sp*.7,dt);}
        else PT.moveTo(b,q.x,q.z,sp,dt);
        b.x=clamp(b.x,A.x0+.5,A.x1-.5);b.z=clamp(b.z,A.z0+.5,A.z1-.5);
        if(hyp(q.x-b.x,q.z-b.z)<BA.reach-.3&&s.sh[best]<=0){B.r-=dt;if(B.r<=0){B.r=rnd(.3,.8)*(1.4-sk);if(this.poke(ctx,i,b)){B.fl=rnd(1,2);B.tt=0;}}}});
      ctx.pl.forEach((p,i)=>{s.sc[i]=s.pk[i]*2+s.b[i];});},
    onEv(ctx,ev){if(ev.k==='pop'){G.puff(ev.x,3,ev.z,PT.PRGB[ev.o%4],14);G.noise(.12,.2,2500);G.beep(1600,.04,'square',.03,-900);
        if(ev.o===ctx.me)G.toast('Peng! '+ctx.pl[ev.i].name+' hat deinen Ballon erwischt.');else if(ev.i===ctx.me)G.floatText(ev.x,3.2,ev.z,'+2','gain');}
      else if(ev.k==='new'&&ev.i===ctx.me){G.toast('Du hast zwei neue Ballons!');G.beep(660,.1,'triangle',.04);}
      else if(ev.k==='swing'&&ev.i===ctx.me)G.beep(300,.04,'triangle',.02);},
    local(ctx){if(ctx.me<0||!ctx.s.b)return;const n=ctx.s.b[ctx.me];ctx.ui('<div class="ptSmall">Deine Ballons: <b>'+(n>0?'●'.repeat(n):'keine, gleich kommen neue')+'</b>'+(ctx.s.sh[ctx.me]>0?' · Schutz':'')+'</div>');},
    render(ctx,m){const s=ctx.s;if(!s.b)return;const t=G.time;
      ctx.pl.forEach((p,i)=>{const bot=ctx.isBot(i),q=bot?s.p[i]:ctx.pos(i);if(!q)return;
        if(bot)PT.drawBot(m,i,q.x,0,q.z,q.yaw,{walk:q.w,ra:ctx.H&&ctx.H.cd[i]>.35?-1.6:undefined});
        if(i===ctx.me&&!bot)return;if(s.sh[i]>0&&Math.floor(t*10)%2)return;
        for(let k=0;k<s.b[i];k++){const bx=q.x+(k-1)*.42,by=2.75+(k%2)*.3+Math.sin(t*2+k+i)*.06,bz=q.z;
          m.box(null,bx-.01,2.1,bz-.01,bx+.01,by,bz+.01,[.95,.95,.95]);m.box(null,bx-.2,by,bz-.2,bx+.2,by+.5,bz+.2,PT.PRGB[i%4]);m.box(null,bx-.14,by+.5,bz-.14,bx+.14,by+.58,bz+.14,PT.PRGB[i%4]);m.box(null,bx-.06,by+.32,bz+.2,bx+.02,by+.44,bz+.21,[1,1,1]);}});
      for(const c of[[BA.area.x0,BA.area.z0],[BA.area.x1,BA.area.z0],[BA.area.x0,BA.area.z1],[BA.area.x1,BA.area.z1]])m.box(null,c[0]-.15,0,c[1]-.15,c[0]+.15,1.2,c[1]+.15,[.95,.45,.7]);
      const A=BA.area;m.box(null,A.x0,.03,A.z0,A.x1,.05,A.z0+.1,[1,.6,.8]);m.box(null,A.x0,.03,A.z1-.1,A.x1,.05,A.z1,[1,.6,.8]);m.box(null,A.x0,.03,A.z0,A.x0+.1,.05,A.z1,[1,.6,.8]);m.box(null,A.x1-.1,.03,A.z0,A.x1,.05,A.z1,[1,.6,.8]);}
  });

  /* ============================================================
     19  Farb-Feld: über die Felder laufen färbt sie in deiner Farbe. Zombies mit Wischmopp machen sie wieder sauber.
     ============================================================ */
  const FF={T:45,cols:14,rows:12,x0:50,z0:12,cw:2,zsp:2.2,bucket:7,bR:2};
  const ffIdx=(x,z)=>{const c=Math.floor((x-FF.x0)/FF.cw),r=Math.floor((z-FF.z0)/FF.cw);return c<0||r<0||c>=FF.cols||r>=FF.rows?-1:r*FF.cols+c;};
  const ffPos=k=>({x:FF.x0+(k%FF.cols+.5)*FF.cw,z:FF.z0+(Math.floor(k/FF.cols)+.5)*FF.cw});
  PT.add({id:'farbe',nr:19,name:'Farb-Feld',col:'#b46ce0',time:FF.T,
    short:'Felder in deiner Farbe anmalen',desc:'Lauf über die Felder, dann werden sie in deiner Farbe bunt. Zombies mit Wischmopp machen sie wieder sauber. Ein Farbeimer malt viele Felder auf einmal. Wer am Ende die meisten Felder hat, gewinnt.',
    pc:'Laufen mit W A S D. Rennen mit Umschalt.',touch:'Laufen mit dem Steuerkreuz.',
    fmt:v=>v+(v===1?' Feld':' Felder'),
    startPos:(ctx,i)=>startPos(i),
    start(ctx){const n=FF.cols*FF.rows;ctx.H={g:new Array(n).fill(0),bk:FF.bucket*.6,zt:ctx.pl.map(()=>0),more:0};ctx.s.g='0'.repeat(n);ctx.s.p=bot3d(ctx);
      ctx.s.z=[{x:60,z:22,yaw:0,w:0},{x:68,z:26,yaw:0,w:0}];ctx.Z=ctx.s.z.map(()=>({k:-1,tt:0}));ctx.s.k=null;ctx.B=ctx.pl.map(()=>({k:-1,tt:0}));},
    paint(ctx,k,v){const g=ctx.H.g;if(k<0||g[k]===v)return false;g[k]=v;ctx.H.dirty=1;return true;},
    update(ctx,dt){const s=ctx.s,H=ctx.H,n=FF.cols*FF.rows;
      ctx.pl.forEach((p,i)=>{const q=ctx.isBot(i)?s.p[i]:ctx.pos(i);if(!q)return;this.paint(ctx,ffIdx(q.x,q.z),i+1);
        if(s.k&&hyp(s.k.x-q.x,s.k.z-q.z)<1.3){const c0=ffIdx(s.k.x,s.k.z),cc=c0%FF.cols,rr=Math.floor(c0/FF.cols);for(let dr=-FF.bR;dr<=FF.bR;dr++)for(let dc=-FF.bR;dc<=FF.bR;dc++){const c=cc+dc,r=rr+dr;if(c>=0&&r>=0&&c<FF.cols&&r<FF.rows)this.paint(ctx,r*FF.cols+c,i+1);}
          ctx.fx({k:'bucket',i,x:s.k.x,z:s.k.z});s.k=null;H.bk=FF.bucket;}});
      H.bk-=dt;if(!s.k&&H.bk<=0){const k=Math.floor(Math.random()*n),p=ffPos(k);s.k={x:p.x,z:p.z};H.bk=99;}
      if(ctx.t>20&&s.z.length<3){s.z.push({x:64,z:13,yaw:0,w:0});ctx.Z.push({k:-1,tt:0});ctx.fx({k:'zomb'});}
      s.z.forEach((z,j)=>{const Z=ctx.Z[j];Z.tt-=dt;
        if(Z.k<0||Z.tt<=0||hyp(ffPos(Z.k).x-z.x,ffPos(Z.k).z-z.z)<.4){const col=[];H.g.forEach((v,k)=>{if(v)col.push(k);});Z.k=col.length?pick(col):Math.floor(Math.random()*n);Z.tt=rnd(2,4);}
        const tp=ffPos(Z.k);PT.moveTo(z,tp.x,tp.z,FF.zsp*(1+.3*ctx.t/FF.T),dt);const k=ffIdx(z.x,z.z);this.paint(ctx,k,0);});
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const b=s.p[i],B=ctx.B[i],sk=ctx.skill(i);B.tt-=dt;
        if(s.k&&hyp(s.k.x-b.x,s.k.z-b.z)<9*sk+2){PT.moveTo(b,s.k.x,s.k.z,2.8+1.6*sk,dt);return;}
        if(B.k<0||B.tt<=0||hyp(ffPos(B.k).x-b.x,ffPos(B.k).z-b.z)<.5){let best=-1,bv=-99;for(let c=0;c<10;c++){const k=Math.floor(Math.random()*n),q=ffPos(k);const v=(H.g[k]===i+1?-6:H.g[k]?2*sk:1)-hyp(q.x-b.x,q.z-b.z)*.15;if(v>bv){bv=v;best=k;}}B.k=best;B.tt=rnd(1.2,2.5);}
        const tp=ffPos(B.k);PT.moveTo(b,tp.x,tp.z,2.8+1.6*sk,dt);b.x=clamp(b.x,FIELD.x0+.4,FIELD.x1-.4);b.z=clamp(b.z,FIELD.z0+.4,FIELD.z1-.4);});
      if(H.dirty){H.dirty=0;s.g=H.g.join('');ctx.pl.forEach((p,i)=>{let c=0;for(const v of H.g)if(v===i+1)c++;s.sc[i]=c;});}},
    onEv(ctx,ev){if(ev.k==='bucket'){G.puff(ev.x,.8,ev.z,PT.PRGB[ev.i%4],30);G.beep(700,.1,'triangle',.05,500);if(ev.i===ctx.me)G.toast('Farbeimer! Viele Felder auf einmal.');}
      else if(ev.k==='zomb')G.toast('Noch ein Wisch-Zombie kommt!');},
    local(ctx){if(ctx.me<0||!ctx.s.g)return;ctx.ui('<div class="ptSmall">Deine Felder: <b style="color:'+PT.PCOL[ctx.me%4]+'">'+(ctx.s.sc[ctx.me]||0)+'</b></div>');},
    render(ctx,m){const s=ctx.s;if(!s.g)return;const t=G.time;
      for(let k=0;k<s.g.length;k++){const v=+s.g[k];if(!v)continue;const q=ffPos(k),c=PT.PRGB[(v-1)%4];m.box(null,q.x-.96,.03,q.z-.96,q.x+.96,.07,q.z+.96,c);}
      if(s.k){const y=.2+Math.abs(Math.sin(t*3))*.3,x=s.k.x,z=s.k.z;m.box(null,x-.35,y,z-.35,x+.35,y+.6,z+.35,[.85,.85,.9]);for(let j=0;j<4;j++)m.box(null,x-.32+j*.16,y+.6,z-.32,x-.16+j*.16,y+.68,z+.32,PT.PRGB[j]);m.box(null,x-.38,y+.66,z-.03,x+.38,y+.72,z+.03,[.3,.3,.3]);}
      for(const z of s.z){PT.drawZ(m,z.x,0,z.z,z.yaw,{walk:z.w,la:-.9,ra:-.9,col:{leg:[.3,.3,.45],arm:[.46,.72,.38],body:[.85,.85,.92],head:[.46,.72,.38]}});
        const b=M.mul(M.tr(z.x,0,z.z),M.ry(z.yaw)),sw=Math.sin(t*8)*.3;m.box(M.mul(b,M.ry(sw)),-.04,.1,.4,.04,1.2,.48,[.6,.4,.2]);m.box(M.mul(b,M.ry(sw)),-.35,0,.3,.35,.12,.65,[.92,.92,.95]);}
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const b=s.p[i];PT.drawBot(m,i,b.x,0,b.z,b.yaw,{walk:b.w});});}
  });

  /* ============================================================
     20  Zombie-Angeln: im Sumpf liegen alte Stiefel. Auswerfen, warten, wenn die Zombie-Hand zieht: schnell hochziehen.
     Eigene Party-Mechanik (nicht die Angel aus mods/fishing.js).
     ============================================================ */
  const AN={T:60,docks:[55,61,67,73],dz:25.6,wait:[1.6,4.2],win:1.05,show:1.3,pause:.8,catch:[['Stiefel',1,.58],['Goldstiefel',3,.1],['Alge',0,.17],['Dose',0,.15]]};
  const ITEM_COL=[[.42,.27,.15],[1,.8,.2],[.3,.6,.25],[.65,.68,.72]];
  function drawCatch(m,k,x,y,z,r){const b=M.mul(M.tr(x,y,z),M.ry(r||0)),c=ITEM_COL[k]||ITEM_COL[0];
    if(k<=1){m.box(b,-.14,0,-.14,.14,.6,.14,c);m.box(b,-.14,-.28,-.14,.14,0,.42,c);m.box(b,-.15,-.34,-.16,.15,-.26,.44,k?[.85,.6,.1]:[.25,.16,.09]);m.box(b,-.15,.52,-.15,.15,.62,.15,k?[.85,.6,.1]:[.25,.16,.09]);}
    else if(k===2){for(let j=0;j<4;j++)m.box(b,-.25+j*.14,-.3,-.03,-.19+j*.14,.4-j%2*.15,.03,c);}
    else{m.box(b,-.16,-.25,-.16,.16,.25,.16,c);m.box(b,-.17,-.05,-.17,.17,.1,.17,[.8,.25,.2]);}}
  PT.add({id:'angeln',nr:20,name:'Zombie-Angeln',col:'#6b8e3a',ui:true,time:AN.T,drawBots:true,
    get spots(){return AN.docks.map(x=>({x,z:AN.dz,y:.35,yaw:0}));},
    cam(ctx){return ctx.me>=0?{x:AN.docks[ctx.me%4],y:5.4,z:AN.dz+6,yaw:0,pitch:-.5}:{x:64,y:9,z:42,yaw:0,pitch:-.42};},
    short:'Alte Stiefel aus dem Sumpf angeln',desc:'Im Sumpf liegen alte Stiefel. Wirf die Angel aus und warte. Wenn eine Zombie-Hand am Schwimmer zieht, zieh schnell hoch! Zu früh ziehen geht nicht. Ein Goldstiefel zählt drei.',
    pc:'Leertaste, Enter oder der große Knopf: erst auswerfen, dann beim Ziehen hochziehen.',touch:'Tippe auf den großen Knopf: erst auswerfen, dann beim Ziehen hochziehen.',
    keys:{Space:'go',Enter:'go',ArrowUp:'go',KeyW:'go'},
    fmt:v=>v+(v===1?' Stiefel':' Stiefel'),
    where(ctx,i){return{x:AN.docks[i%4],z:AN.dz,y:.3};},
    start(ctx){ctx.s.A=ctx.pl.map((p,i)=>({st:0,bx:AN.docks[i%4],bz:22,c:-1}));ctx.H={t:ctx.pl.map(()=>0)};ctx.B=ctx.pl.map(()=>({t:rnd(.3,.9),r:-1}));},
    go(ctx,i){const A=ctx.s.A[i],H=ctx.H;if(!A)return false;
      if(A.st===0){A.st=1;H.t[i]=rnd(AN.wait[0],AN.wait[1]);A.bx=+(AN.docks[i%4]+rnd(-2,2)).toFixed(2);A.bz=+rnd(17,23).toFixed(2);A.c=-1;ctx.fx({k:'cast',i});return true;}
      if(A.st===1){A.st=5;A.c=-2;H.t[i]=AN.pause;ctx.fx({k:'early',i});return true;}
      if(A.st===2){let r=Math.random(),k=0;for(;k<AN.catch.length-1;k++){r-=AN.catch[k][2];if(r<0)break;}
        A.st=4;A.c=k;H.t[i]=AN.show;ctx.s.sc[i]+=AN.catch[k][1];ctx.fx({k:'got',i,c:k});return true;}
      return false;},
    input(ctx,i,a){if(a==='go')this.go(ctx,i);},
    update(ctx,dt){const s=ctx.s,H=ctx.H;
      s.A.forEach((A,i)=>{if(A.st){H.t[i]-=dt;if(H.t[i]<=0){if(A.st===1){A.st=2;H.t[i]=AN.win;ctx.fx({k:'bite',i});}else if(A.st===2){A.st=5;A.c=-1;H.t[i]=AN.pause;ctx.fx({k:'gone',i});}else{A.st=0;A.c=-1;}}}
        if(!ctx.isBot(i))return;const B=ctx.B[i],sk=ctx.skill(i);
        if(A.st===0){B.t-=dt;if(B.t<=0){B.t=rnd(.3,.9);this.go(ctx,i);}}
        else if(A.st===2){if(B.r<0)B.r=rnd(.2,.45)+(1-sk)*rnd(0,1.1);B.r-=dt;if(B.r<=0){B.r=-1;this.go(ctx,i);}}
        else B.r=-1;});},
    onEv(ctx,ev){const me=ev.i===ctx.me,A=ctx.s.A&&ctx.s.A[ev.i];
      if(ev.k==='cast'){if(me){G.noise(.2,.06,1200);setTimeout(()=>G.noise(.15,.08,500),350);}}
      else if(ev.k==='bite'){if(me){G.noise(.25,.16,600);G.beep(420,.12,'square',.05);}}
      else if(ev.k==='got'){const c=AN.catch[ev.c];if(A)G.puff(A.bx,.3,A.bz,[.45,.6,.3],10);
        if(me){if(c[1]>1){G.beep(988,.12,'triangle',.06);setTimeout(()=>G.beep(1319,.25,'triangle',.06),120);G.banner('Goldstiefel!');PT.data().goldBoot=(PT.data().goldBoot||0)+1;}
          else if(c[1])G.beep(660,.12,'triangle',.05);else G.beep(260,.15,'triangle',.04);G.floatText(AN.docks[ev.i%4],2.6,AN.dz-1.2,c[1]?c[0]+'! +'+c[1]:'Nur '+(ev.c===2?'eine Alge':'eine Dose'),c[1]?'gain':'dmg');}}
      else if(ev.k==='early'&&me){G.toast('Zu früh! Warte, bis die Hand zieht.');G.beep(200,.1,'triangle',.03);}
      else if(ev.k==='gone'&&me){G.toast('Zu spät, der Stiefel ist weg.');}},
    local(ctx){const s=ctx.s;if(!s.A)return;const A=ctx.me>=0?s.A[ctx.me]:null;
      if(ctx.me>=0&&A)P.pose=A.st===4?{la:-2.8,ra:-2.8}:{la:-1.2,ra:-1.2};
      remotePose(ctx,{la:-1.2,ra:-1.2});
      if(!A){ctx.ui('');return;}
      const lab=['Auswerfen','Warten …','Jetzt ziehen!','','Gefangen!','Moment …'][A.st]||'';
      const msg=A.st===4&&A.c>=0?AN.catch[A.c][0]:A.st===5?(A.c===-2?'Zu früh!':'Weg!'):A.st===1?'Pssst, warte auf die Hand.':A.st===2?'<b class="ok">Die Hand zieht!</b>':'Wirf die Angel aus.';
      panel(ctx,'<div class="ptP2"><div class="mi" data-k="i"></div><button type="button" class="go" data-pa="go" data-k="b"></button></div>',{i:msg+' · Stiefel: <b>'+(s.sc[ctx.me]||0)+'</b>',b:lab});
      const gb=ctx.el&&ctx.el.querySelector('.go');if(gb)gb.classList.toggle('hot',A.st===2);},
    render(ctx,m,mt){const s=ctx.s;if(!s.A)return;const t=G.time;
      m.box(null,51,0,14,77,.1,27,[.24,.33,.16]);if(mt)mt.box(null,51,.1,14,77,.13,27,[.35,.5,.25],.55);
      for(let k=0;k<6;k++){const u=(t*.5+k*.37)%1,x=53+((k*7.1)%22),z=15+((k*4.3)%10);m.box(null,x-.08*u,.12,z-.08*u,x+.08*u,.12+.16*u,z+.08*u,[.5,.65,.35]);}
      for(let k=0;k<9;k++){const x=52+((k*5.3)%24),z=15+((k*3.7)%11);m.box(null,x-.4,.11,z-.4,x+.4,.14,z+.4,[.3,.6,.25]);}
      for(let k=0;k<14;k++){const x=51.3+k*1.9,z=14.3+(k%3)*.25;m.box(null,x-.05,0,z-.05,x+.05,1.4+(k%3)*.3,z+.05,[.45,.55,.25]);m.box(null,x-.08,1.1+(k%3)*.3,z-.08,x+.08,1.5+(k%3)*.3,z+.08,[.45,.3,.15]);}
      ctx.pl.forEach((p,i)=>{const dx=AN.docks[i%4],A=s.A[i];
        const dz=AN.dz;m.box(null,dx-.8,.2,dz-1.2,dx+.8,.35,30,[.6,.42,.22]);for(let z=dz-1;z<30;z+=.5)m.box(null,dx-.8,.35,z,dx+.8,.36,z+.05,[.45,.3,.15]);for(const x of[dx-.7,dx+.7])for(const z of[dz-1,dz+1.5,28.5])m.box(null,x-.08,0,z-.08,x+.08,.35,z+.08,[.4,.27,.14]);
        const tx=dx+.6,ty=3.1,tz=dz-2.2;m.box(null,dx+.55,.35,dz-.4,dx+.65,.9,dz-.3,[.3,.3,.3]);
        const rb=M.mul(M.tr(dx+.6,.9,dz-.35),M.rx(-.72));m.box(rb,-.03,0,-.03,.03,2.9,.03,[.5,.32,.15]);
        if(A&&A.st>=1&&A.st<=2){const by=A.st===2?.02+Math.sin(t*20)*.04:.16+Math.sin(t*3+i)*.04,bx=A.bx,bz=A.bz;
          for(let k=0;k<=24;k++){const u=k/24,x=tx+(bx-tx)*u,y=ty+(by+.25-ty)*u-Math.sin(u*PI)*.5,z=tz+(bz-tz)*u;m.box(null,x-.025,y-.025,z-.025,x+.025,y+.025,z+.025,[.95,.95,.95]);}
          m.box(null,bx-.12,by,bz-.12,bx+.12,by+.12,bz+.12,[.95,.95,.95]);m.box(null,bx-.12,by+.12,bz-.12,bx+.12,by+.25,bz+.12,[.9,.15,.15]);
          if(A.st===2){const hb=M.mul(M.tr(bx+.3,0,bz),M.rz(Math.sin(t*12)*.2));m.box(hb,-.09,0,-.09,.09,.7,.09,[.46,.72,.38]);for(let f=0;f<3;f++)m.box(hb,-.09+f*.07,.7,-.03,-.05+f*.07,.85,.03,[.46,.72,.38]);}}
        if(A&&A.st===4&&A.c>=0)drawCatch(m,A.c,dx,3.3+Math.sin(t*5)*.08,AN.dz-1.8,t*2);
        if(ctx.isBot(i))PT.drawBot(m,i,dx,.35,AN.dz,PI,{la:A&&A.st===4?-2.8:-1.2,ra:A&&A.st===4?-2.8:-1.2});
        const n=Math.min(10,s.sc[i]||0);for(let k=0;k<n;k++)drawCatch(m,0,dx-.55+((k%5)*.25),.7+Math.floor(k/5)*.7,AN.dz+3,0);});}
  });

  /* ============================================================
     21  Bomben-Fangen: ein Zombie wirft Früchte hoch. Fang sie mit dem Korb auf dem Kopf. Stinkbomben lieber nicht!
     ============================================================ */
  const BF={T:45,fall:2.3,y0:11,every:[.62,.3],bomb:[.2,.36],r:1.35,stun:1.4,area:{x0:52,z0:15,x1:76,z1:34},
    kinds:[{n:'Apfel',c:[.9,.15,.15],p:1},{n:'Banane',c:[1,.88,.25],p:1},{n:'Birne',c:[.6,.85,.25],p:1},{n:'Goldmelone',c:[1,.78,.15],p:3},{n:'Stinkbombe',c:[.25,.18,.3],p:-2}]};
  PT.add({id:'fangen',nr:21,name:'Bomben-Fangen',col:'#7ed957',time:BF.T,area:BF.area,
    short:'Früchte fangen, Stinkbomben meiden',desc:'Ein Zombie auf der Bühne wirft Früchte in die Luft. Stell dich unter den Schatten und fang sie mit deinem Korb. Stinkbomben (lila mit rotem Ring) kosten zwei Punkte und machen dich kurz schwindelig.',
    pc:'Laufen mit W A S D. Rennen mit Umschalt. Fangen geht von selbst.',touch:'Laufen mit dem Steuerkreuz. Fangen geht von selbst.',
    fmt:v=>v+(v===1?' Punkt':' Punkte'),
    startPos:(ctx,i)=>startPos(i),
    start(ctx){ctx.s.p=ctx.pl.map((p,i)=>{const q=CORNER[i%4];return{x:q[0],z:clamp(q[1],17,32),yaw:0,w:0};});ctx.s.o=[];ctx.s.st=ctx.pl.map(()=>0);ctx.H={sp:.6,id:0};ctx.B=ctx.pl.map(()=>({tt:0}));},
    spawn(ctx){const f=ctx.t/BF.T,b=Math.random()<BF.bomb[0]+(BF.bomb[1]-BF.bomb[0])*f;const A=BF.area;
      ctx.s.o.push({x:+rnd(A.x0+1,A.x1-1).toFixed(2),z:+rnd(A.z0+1,A.z1-1).toFixed(2),k:b?4:Math.random()<.1?3:Math.floor(Math.random()*3),ts:+ctx.t.toFixed(2),id:++ctx.H.id});},
    update(ctx,dt){const s=ctx.s,H=ctx.H,f=ctx.t/BF.T;
      H.sp-=dt;if(H.sp<=0){H.sp=BF.every[0]+(BF.every[1]-BF.every[0])*f;this.spawn(ctx);}
      for(let i=0;i<ctx.pl.length;i++)if(s.st[i]>0)s.st[i]=Math.max(0,+(s.st[i]-dt).toFixed(2));
      s.o=s.o.filter(o=>{if(ctx.t-o.ts<BF.fall)return true;let best=-1,bd=BF.r;
        for(let i=0;i<ctx.pl.length;i++){const q=ctx.isBot(i)?s.p[i]:ctx.pos(i);if(!q)continue;const d=hyp(q.x-o.x,q.z-o.z);if(d<bd){bd=d;best=i;}}
        const K=BF.kinds[o.k];
        if(best<0){ctx.fx({k:o.k===4?'poof':'splat',x:o.x,z:o.z,c:o.k});return false;}
        s.sc[best]=Math.max(0,s.sc[best]+K.p);
        if(o.k===4){s.st[best]=BF.stun;ctx.fx({k:'stink',i:best,x:o.x,z:o.z});}else ctx.fx({k:'catch',i:best,x:o.x,z:o.z,c:o.k});
        return false;});
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const b=s.p[i],sk=ctx.skill(i),sp=2.8+1.6*sk;if(s.st[i]>0){b.w=0;return;}
        let fx=0,fz=0;for(const o of s.o){if(o.k!==4)continue;const left=BF.fall-(ctx.t-o.ts),d=hyp(o.x-b.x,o.z-b.z);if(left<1&&d<BF.r+.6&&Math.random()<.4+.6*sk){fx+=(b.x-o.x)/(d||1);fz+=(b.z-o.z)/(d||1);}}
        if(fx||fz){PT.moveTo(b,b.x+fx,b.z+fz,sp,dt);return;}
        let best=null,bv=-99;for(const o of s.o){if(o.k===4)continue;const left=BF.fall-(ctx.t-o.ts),d=hyp(o.x-b.x,o.z-b.z);if(d/sp>left+.15)continue;const v=BF.kinds[o.k].p*2-left-d*.1+(Math.random()<.02?5:0);if(v>bv){bv=v;best=o;}}
        if(best)PT.moveTo(b,best.x,best.z,sp,dt);else b.w=0;
        b.x=clamp(b.x,BF.area.x0+.4,BF.area.x1-.4);b.z=clamp(b.z,BF.area.z0+.4,BF.area.z1-.4);});},
    onEv(ctx,ev){const me=ev.i===ctx.me;
      if(ev.k==='catch'){G.beep(ev.c===3?1320:880,.07,'triangle',me?.05:.02);if(me)G.floatText(ev.x,2.6,ev.z,ev.c===3?'+3':'+1','gain');}
      else if(ev.k==='stink'){G.puff(ev.x,1.8,ev.z,[.5,.8,.25],26);G.noise(.4,.12,350);if(me){G.toast('Pfui, eine Stinkbombe! Minus zwei.');if(!PT.auto){P.root=Math.max(P.root||0,BF.stun);}}}
      else if(ev.k==='splat'){G.puff(ev.x,.2,ev.z,BF.kinds[ev.c].c,8);G.noise(.08,.04,800);}
      else if(ev.k==='poof'){G.puff(ev.x,.4,ev.z,[.5,.8,.25],16);G.noise(.25,.06,300);}},
    local(ctx){if(ctx.me<0||!ctx.s.st)return;ctx.ui(ctx.s.st[ctx.me]>0?'<div class="ptSmall bad">Pfui! Kurz schwindelig …</div>':'');},
    fruit(m,k,x,y,z){const K=BF.kinds[k],c=K.c;
      if(k===4){m.box(null,x-.3,y,z-.3,x+.3,y+.6,z+.3,c);m.box(null,x-.03,y+.6,z-.03,x+.03,y+.85,z+.03,[.6,.5,.3]);m.box(null,x-.06,y+.85,z-.06,x+.06,y+.95,z+.06,[1,.6,.1]);m.box(null,x-.32,y+.2,z-.32,x-.12,y+.4,z+.32,[.45,.75,.2]);}
      else if(k===1){m.box(null,x-.4,y+.1,z-.1,x+.4,y+.3,z+.1,c);m.box(null,x+.3,y+.25,z-.1,x+.45,y+.5,z+.1,c);}
      else if(k===3){m.box(null,x-.4,y,z-.4,x+.4,y+.7,z+.4,c);m.box(null,x-.42,y+.2,z-.42,x+.42,y+.3,z+.42,[.4,.65,.2]);}
      else{m.box(null,x-.25,y,z-.25,x+.25,y+.45,z+.25,c);m.box(null,x-.03,y+.45,z-.03,x+.03,y+.6,z+.03,[.4,.25,.1]);m.box(null,x+.03,y+.5,z-.02,x+.2,y+.56,z+.04,[.3,.7,.2]);}},
    render(ctx,m){const s=ctx.s;if(!s.o)return;const t=G.time;
      for(const o of s.o){const u=clamp((ctx.t-o.ts)/BF.fall,0,1),y=Math.max(.6,BF.y0*(1-u*u)),r=.4+.8*u,c=o.k===4?[.85,.15,.15]:[.15,.15,.2];
        PT.ring(m,o.x,o.z,r,c,.05);if(o.k===4)PT.ring(m,o.x,o.z,r*.6,c,.05);this.fruit(m,o.k,o.x,y,o.z);}
      ctx.pl.forEach((p,i)=>{const bot=ctx.isBot(i),q=bot?s.p[i]:ctx.pos(i);if(!q)return;
        if(bot)PT.drawBot(m,i,q.x,0,q.z,q.yaw,{walk:q.w,la:-2.9,ra:-2.9,hat:null});
        if(!bot&&i===ctx.me)return;const y=(q.y||0)+2.05;m.box(null,q.x-.5,y,q.z-.5,q.x+.5,y+.08,q.z+.5,[.62,.42,.2]);for(const d of[[-.5,-.5,-.42,.5],[.42,-.5,.5,.5],[-.5,-.5,.5,-.42],[-.5,.42,.5,.5]])m.box(null,q.x+d[0],y,q.z+d[1],q.x+d[2],y+.4,q.z+d[3],[.7,.5,.25]);
        if(s.st[i]>0)for(let k=0;k<3;k++){const a=t*4+k*2.1;m.box(null,q.x+Math.sin(a)*.5-.08,y+.6,q.z+Math.cos(a)*.5-.08,q.x+Math.sin(a)*.5+.08,y+.76,q.z+Math.cos(a)*.5+.08,[.55,.85,.3]);}});
      const a=Math.sin(t*5);PT.drawZ(m,64,.12,11.4,0,{s:1.5,la:-2.6+a*.6,ra:-2.6-a*.6,hat:[.9,.3,.3]});}
  });

  /* ================= Aussehen ================= */
  G.css(`
#ptOv .ptP2{background:rgba(20,14,32,.88);border:3px solid #0b0f0c;border-radius:16px;padding:8px;text-align:center}
#ptOv .ptP2 .mi{font-size:16px;margin:2px 0 6px}#ptOv .ptP2 .mi small{display:block;font-size:13px;opacity:.85}
#ptOv .ptP2 .bad,#ptOv .ptSmall.bad{color:#ff8a7a}#ptOv .ptP2 .ok{color:#9fe870}
#ptOv .ptP2 .go{min-height:66px!important;min-width:240px;font-size:24px!important;background:#58b368!important;color:#0d240f!important}
#ptOv .ptP2 .go:disabled{opacity:.45}#ptOv .ptP2 .go.hot{background:#ffd24a!important;color:#2a1d00!important;animation:ptHot .3s infinite alternate}
@keyframes ptHot{from{transform:scale(1)}to{transform:scale(1.06)}}
#ptOv .ptLR{display:flex;align-items:center;justify-content:space-between;gap:10px}
#ptOv .ptLR button{min-height:76px!important;min-width:130px;font-size:38px!important;background:#3f8fe0!important}
#ptOv .ptLR .mi b{font-size:26px}
body.touch #ptOv .ptP2{padding:5px}body.touch #ptOv .ptP2 .mi{font-size:13px;margin:0 0 3px}
body.touch #ptOv .ptP2 .go{min-height:56px!important;font-size:20px!important}body.touch #ptOv .ptLR button{min-height:64px!important;min-width:120px}
`);

  /* ================= Sticker und Erfolge ================= */
  try{const A=SH.album;if(A&&A.def){A.def('pty_rodel','Rodel-Ass','#8fd3ff',false,'Party');A.def('pty_stiefel','Goldstiefel','#f4c430',true,'Party');A.def('pty_turm','Turm-Meister','#c98a4a',false,'Party');}}catch(e){}
  const rw=(id,fn)=>{const g=PT.game(id);if(g)g.reward=function(ctx,res,me){try{fn(ctx,res,me);}catch(e){}};};
  rw('rodeln',(ctx,res,me)=>{if(res.sc[me]>=400)give('pty_rodel');});
  rw('turm',(ctx,res,me)=>{if(res.sc[me]>=12)give('pty_turm');});
  rw('angeln',()=>{if((data().goldBoot||0)>0)give('pty_stiefel');});
  if(G.achDef){
    G.achDef('ptRodel','Rodel-Ass','Rodle 400 Meter beim Zombie-Rodeln',()=>(data().hi.rodeln||0)>=400,2);
    G.achDef('ptTurm','Turm-Meister','Staple 12 Kisten beim Turm-Stapeln',()=>(data().hi.turm||0)>=12,2);
    G.achDef('ptFarbe','Farbkünstler','Male 40 Felder beim Farb-Feld',()=>(data().hi.farbe||0)>=40,2);
    G.achDef('ptStiefel','Goldstiefel','Angle einen Goldstiefel',()=>(data().goldBoot||0)>=1,1);
  }
});
