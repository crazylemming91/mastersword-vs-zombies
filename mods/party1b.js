/* Mod „party1b“ (4.12.): Party-Spiele 8 bis 14 (Paket 1, zweiter Teil). Braucht mods/party.js (G.shared.party).
   8 Schatz-Buddeln, 9 Sumo-Insel, 10 Schnell-Koch, 11 Versteck-Spiel, 12 Glocken-Lauf, 13 Zombie-Fotograf, 14 Seil-Ziehen.
   Alle Zahlen sind Vorschläge. */
MVZ.mod('party1b',function(G){
  'use strict';
  const PT=G.shared.party;if(!PT)return;
  const {P,M}=G,SH=G.shared,hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd,PI=Math.PI;
  const FC=PT.FC,FIELD=PT.FIELD,esc=G.esc;
  const pick=a=>a[Math.floor(Math.random()*a.length)];
  const active=(ctx,i)=>!(ctx.s.out&&ctx.s.out[i]);
  const BENCH=i=>({x:52+i*1.6,z:35.2,yaw:PI});
  const facing=(x,z,tx,tz)=>Math.atan2(tx-x,-(tz-z));    // Spieler-Blick (P.yaw): vorwärts ist (sin, -cos)
  const zyaw=(x,z,tx,tz)=>Math.atan2(tx-x,tz-z);         // Figuren-Blick (Modell schaut nach +z)

  /* ============================================================
     8  Schatz-Buddeln: alle graben gleichzeitig. Nur ein Hügel hat den Schatz. Leere Löcher zeigen heiß oder kalt.
     ============================================================ */
  const DIG={T:60,rounds:3,need:3,r:1.7,pause:2.2,hot:6.5,warm:13,xs:[55,61,67,73],zs:[17,24,31]};
  const JUNK=['einen alten Schuh','einen Knochen','eine Socke','einen Stein','eine Gabel','eine leere Dose','einen Wurm'];
  const HINT=[[.6,.6,.6],[.3,.55,1],[1,.6,.15],[1,.2,.15]];
  const D0=[[55,33.5],[73,33.5],[55,14.5],[73,14.5]];
  function newMounds(ctx){ctx.s.m=[];for(const z of DIG.zs)for(const x of DIG.xs)ctx.s.m.push({x:x+rnd(-.8,.8),z:z+rnd(-.8,.8),st:0,h:0});
    ctx.H.tr=Math.floor(Math.random()*ctx.s.m.length);ctx.H.dig=ctx.pl.map(()=>({k:-1,n:0}));ctx.s.d=ctx.pl.map(()=>0);ctx.B=ctx.pl.map(()=>({k:-1,t:0}));}
  const gDig={id:'buddeln',nr:8,name:'Schatz-Buddeln',col:'#c9a020',time:DIG.T,actName:'Graben',
    short:'Wer findet den Schatz?',desc:'Auf dem Feld sind Sandhügel. Nur in einem liegt der Schatz. Alle graben gleichzeitig. Leere Löcher zeigen eine Fahne: rot heißt heiß, ganz nah. Blau heißt kalt. Drei Runden.',
    pc:'Laufen mit W A S D. Auf einem Hügel dreimal klicken oder E drücken.',touch:'Laufen mit dem Steuerkreuz. Auf einem Hügel dreimal „Schlag“ drücken.',
    fmt:v=>v+(v===1?' Schatz':' Schätze'),
    startPos(ctx,i){const q=D0[i%4];return{x:q[0],z:q[1],yaw:facing(q[0],q[1],FC.x,FC.z)};},
    start(ctx){ctx.H={};ctx.s.r=0;ctx.s.p=ctx.pl.map((p,i)=>({x:D0[i%4][0],z:D0[i%4][1],yaw:0,w:0}));newMounds(ctx);ctx.H.pause=0;},
    dig(ctx,i,pos){const s=ctx.s,H=ctx.H;if(H.pause>0)return false;let best=-1,bd=DIG.r;
      s.m.forEach((m,k)=>{if(m.st)return;const d=hyp(m.x-pos.x,m.z-pos.z);if(d<bd){bd=d;best=k;}});
      if(best<0)return false;const g=H.dig[i];if(g.k!==best){g.k=best;g.n=0;}g.n++;s.d[i]=+(g.n/DIG.need).toFixed(2);ctx.fx({k:'dig',x:s.m[best].x,z:s.m[best].z});
      /* Feinschliff (Vorschlag): Schon der erste Spatenstich verrät, wie warm der Hügel ist. Wer das nutzt, verschwendet keine Zeit an kalten Hügeln */
      if(g.n===1){const t=s.m[H.tr],q=s.m[best],dd=hyp(t.x-q.x,t.z-q.z),lv=best===H.tr?4:dd<=DIG.hot?3:dd<=DIG.warm?2:1;
        if(ctx.isBot(i)){const B=ctx.B[i];if(lv<=1&&Math.random()<.15+.75*ctx.skill(i)){(B.no=B.no||[]).push(best);B.k=-1;g.k=-1;g.n=0;s.d[i]=0;return true;}}
        else ctx.fx({k:'feel',i,lv,x:q.x,z:q.z});}
      if(g.n<DIG.need)return true;
      const m=s.m[best];g.k=-1;g.n=0;s.d[i]=0;
      if(best===H.tr){m.st=2;s.sc[i]++;ctx.fx({k:'gold',i,x:m.x,z:m.z});s.r++;H.pause=DIG.pause;}
      else{m.st=1;const t=s.m[H.tr],d=hyp(t.x-m.x,t.z-m.z);m.h=d<=DIG.hot?3:d<=DIG.warm?2:1;ctx.fx({k:'junk',i,x:m.x,z:m.z,j:Math.floor(Math.random()*JUNK.length)});}
      return true;},
    input(ctx,i,a,v,pos){if(a==='a'&&pos)this.dig(ctx,i,pos);},
    update(ctx,dt){const s=ctx.s,H=ctx.H;
      if(H.pause>0){H.pause-=dt;if(H.pause<=0){if(s.r>=DIG.rounds){ctx.finish();return;}newMounds(ctx);ctx.fx({k:'round',r:s.r});}return;}
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const b=s.p[i],B=ctx.B[i],sk=ctx.skill(i);
        if(B.k<0||s.m[B.k].st){let free=[];s.m.forEach((m,k)=>{if(!m.st)free.push(k);});if(!free.length)return;if(B.no&&B.no.length){const f2=free.filter(k=>!B.no.includes(k));if(f2.length)free=f2;}
          const hints=s.m.filter(m=>m.st===1);let score=k=>-hyp(s.m[k].x-b.x,s.m[k].z-b.z)*.15+rnd(0,1.5);
          if(hints.length&&Math.random()<.2+.75*sk)score=k=>{let v=0;for(const h of hints){const d=hyp(h.x-s.m[k].x,h.z-s.m[k].z);v+=h.h===3?(d<=DIG.hot?4:-2):h.h===2?(d<=DIG.warm&&d>DIG.hot?1.5:d<=DIG.hot?.8:-1):(d>DIG.warm?1:-2);}return v-hyp(s.m[k].x-b.x,s.m[k].z-b.z)*.08+rnd(0,.6);};
          B.k=free.reduce((a,k)=>score(k)>score(a)?k:a,free[0]);}
        const m=s.m[B.k],d=PT.moveTo(b,m.x,m.z+.6,3+1.3*sk,dt);
        if(d<.9){b.w=0;B.t-=dt;if(B.t<=0){B.t=.42/(.6+.6*sk)*rnd(.8,1.2);this.dig(ctx,i,{x:b.x,z:b.z});}}});},
    onEv(ctx,ev){if(ev.k==='dig'){G.puff(ev.x,.4,ev.z,[.85,.75,.45],5);G.noise(.06,.06,700);}
      else if(ev.k==='gold'){G.puff(ev.x,1,ev.z,[1,.85,.2],30);G.banner(ctx.pl[ev.i].name+' hat den Schatz!');G.beep(784,.12,'triangle',.06);setTimeout(()=>G.beep(1175,.25,'triangle',.06),130);}
      else if(ev.k==='junk'){if(ev.i===ctx.me)G.toast('Nur '+JUNK[ev.j]+'. Schau auf die Fahne!');G.floatText(ev.x,1.4,ev.z,'nichts','dmg');}
      else if(ev.k==='round')G.toast('Neue Runde! Ein neuer Schatz ist versteckt.');
      else if(ev.k==='feel'&&ev.i===ctx.me){const t=['','kalt','warm','heiß!','Hier glitzert es!'][ev.lv]||'';G.floatText(ev.x,1.6,ev.z,t,ev.lv>=3?'gain':'dmg');G.beep(ev.lv>=3?880:330,.08,'triangle',.04);}},
    local(ctx){if(ctx.me<0)return;const d=ctx.s.d?ctx.s.d[ctx.me]:0;ctx.ui(d>0?'<div class="ptSmall">Graben: '+'■'.repeat(Math.round(d*DIG.need))+'□'.repeat(DIG.need-Math.round(d*DIG.need))+' · Runde '+Math.min(DIG.rounds,(ctx.s.r||0)+1)+' von '+DIG.rounds+'</div>':'<div class="ptSmall">Runde '+Math.min(DIG.rounds,(ctx.s.r||0)+1)+' von '+DIG.rounds+' · Ein Stich zeigt: kalt, warm oder heiß</div>');},
    render(ctx,m){const s=ctx.s;if(!s.m)return;
      for(const q of s.m){if(!q.st){for(let k=0;k<3;k++){const r=.95-k*.28;m.box(null,q.x-r,0,q.z-r,q.x+r,.22+k*.2,q.z+r,[.92-k*.04,.8-k*.04,.5]);}}
        else{m.box(null,q.x-.7,.02,q.z-.7,q.x+.7,.06,q.z+.7,[.32,.24,.14]);m.box(null,q.x-.9,0,q.z+.7,q.x+.9,.35,q.z+1,[.85,.74,.45]);
          if(q.st===2){m.box(null,q.x-.4,.06,q.z-.3,q.x+.4,.5,q.z+.3,[.6,.35,.12]);m.box(null,q.x-.42,.5,q.z-.32,q.x+.42,.62,q.z+.32,[1,.82,.2]);}
          else{m.box(null,q.x+.6,0,q.z-.6,q.x+.66,1.6,q.z-.54,[.9,.9,.9]);m.box(null,q.x+.66,1.15,q.z-.58,q.x+1.2,1.55,q.z-.56,HINT[q.h]);}}}
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const b=s.p[i],dg=s.d[i]>0||(ctx.B&&ctx.B[i]&&b.w===0);PT.drawBot(m,i,b.x,0,b.z,b.yaw,{walk:b.w,ra:dg?-1.2+Math.sin(G.time*14)*.6:undefined,la:dg?-1.2+Math.sin(G.time*14)*.6:undefined});});}
  };
  PT.add(gDig);

  /* ============================================================
     9  Sumo-Insel: andere von der schrumpfenden Eisscholle schubsen. Wer zuletzt übrig ist, gewinnt.
     ============================================================ */
  const SU={T:45,R0:8.5,R1:1.8,grow:4,push:2.3,force:9.5,cd:.8,start:5};
  const suR=t=>t<SU.grow?SU.R0:Math.max(SU.R1,SU.R0-(SU.R0-SU.R1)*(t-SU.grow)/(SU.T-SU.grow-5));
  const suStart=i=>{const a=i*PI/2+PI/4;return{x:FC.x+Math.sin(a)*SU.start,z:FC.z+Math.cos(a)*SU.start};};
  const gSumo={id:'sumo',nr:9,name:'Sumo-Insel',col:'#7fd0ff',time:SU.T,actName:'Schubsen',
    short:'Schubs die anderen ins Wasser',desc:'Alle stehen auf einer Eisscholle, die immer kleiner wird. Schubs die anderen herunter! Wer in den Schleim fällt, ist raus. Wer zuletzt noch steht, gewinnt.',
    pc:'Laufen mit W A S D. Schubsen mit Klick oder E, wenn jemand nah ist.',touch:'Laufen mit dem Steuerkreuz. Schubsen mit „Schlag“.',
    fmt:v=>v>=10?'bis zum Schluss':v===0?'als Erster raus':'länger als '+v,
    chip(v,i,ctx){return ctx&&ctx.s.out&&ctx.s.out[i]?'raus':'dabei';},
    startPos(ctx,i){const q=suStart(i);return{x:q.x,z:q.z,yaw:facing(q.x,q.z,FC.x,FC.z)};},
    start(ctx){ctx.s.R=SU.R0;ctx.s.out=ctx.pl.map(()=>0);ctx.s.ord=[];ctx.s.p=ctx.pl.map((p,i)=>{const q=suStart(i);return{x:q.x,z:q.z,yaw:zyaw(q.x,q.z,FC.x,FC.z),w:0,vx:0,vz:0};});
      ctx.H={cd:ctx.pl.map(()=>0)};ctx.B=ctx.pl.map(()=>({t:rnd(.2,.8)}));},
    push(ctx,i,pos){const s=ctx.s,H=ctx.H;if(!active(ctx,i)||H.cd[i]>0)return false;let best=-1,bd=SU.push;
      for(let k=0;k<ctx.pl.length;k++){if(k===i||!active(ctx,k))continue;const q=ctx.pos(k);if(!q)continue;const d=hyp(q.x-pos.x,q.z-pos.z);if(d<bd){bd=d;best=k;}}
      H.cd[i]=SU.cd;if(best<0){ctx.fx({k:'swing',i});return false;}
      const q=ctx.pos(best),dx=q.x-pos.x,dz=q.z-pos.z,l=hyp(dx,dz)||1,vx=dx/l*SU.force,vz=dz/l*SU.force;
      if(ctx.isBot(best)){const b=s.p[best];b.vx+=vx;b.vz+=vz;}else ctx.fx({k:'kick',i:best,vx,vz});
      ctx.fx({k:'push',x:q.x,z:q.z});return true;},
    input(ctx,i,a,v,pos){if(a==='a'&&pos)this.push(ctx,i,pos);},
    update(ctx,dt){const s=ctx.s,H=ctx.H;s.R=+suR(ctx.t).toFixed(2);
      H.cd=H.cd.map(c=>Math.max(0,c-dt));
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const b=s.p[i],sk=ctx.skill(i);
        b.x+=b.vx*dt;b.z+=b.vz*dt;const f=Math.exp(-2.6*dt);b.vx*=f;b.vz*=f;
        if(!active(ctx,i)){b.w=0;return;}
        const rc=hyp(b.x-FC.x,b.z-FC.z);
        if(rc>s.R-1.3&&Math.random()<.5+.5*sk){PT.moveTo(b,FC.x,FC.z,3+1.2*sk,dt);return;}
        let best=-1,bd=99;for(let k=0;k<ctx.pl.length;k++){if(k===i||!active(ctx,k))continue;const q=ctx.pos(k);if(!q)continue;const d=hyp(q.x-b.x,q.z-b.z);if(d<bd){bd=d;best=k;}}
        if(best<0)return;const q=ctx.pos(best);
        if(bd>1.6)PT.moveTo(b,q.x,q.z,2.4+1.4*sk,dt);else{b.yaw=zyaw(b.x,b.z,q.x,q.z);b.w=0;}
        const B=ctx.B[i];B.t-=dt;if(bd<1.9&&B.t<=0){B.t=rnd(.25,.9)*(1.3-sk);this.push(ctx,i,b);}});
      /* Bots weichen einander aus */
      for(let i=0;i<ctx.pl.length;i++)for(let k=0;k<ctx.pl.length;k++){if(i===k||!ctx.isBot(i)||!active(ctx,i)||!active(ctx,k))continue;const a=s.p[i],q=ctx.pos(k);if(!q)continue;const d=hyp(a.x-q.x,a.z-q.z);if(d<.8&&d>1e-3){a.x+=(a.x-q.x)/d*(.8-d)*.5;a.z+=(a.z-q.z)/d*(.8-d)*.5;}}
      ctx.pl.forEach((p,i)=>{if(!active(ctx,i))return;const q=ctx.pos(i);if(!q)return;if(hyp(q.x-FC.x,q.z-FC.z)>s.R+.35){s.out[i]=1;s.ord.push(i);const bn=BENCH(i);
        ctx.fx({k:'out',i,x:q.x,z:q.z});if(ctx.isBot(i)){const b=s.p[i];b.x=bn.x;b.z=bn.z;b.vx=b.vz=0;b.yaw=PI;}else ctx.fx({k:'tp',i,x:bn.x,z:bn.z,yaw:0});}});
      if(s.out.filter(v=>!v).length<=1)ctx.finish();},
    end(ctx){const s=ctx.s;return ctx.pl.map((p,i)=>s.out[i]?s.ord.indexOf(i):10);},
    onEv(ctx,ev){if(ev.k==='push'){G.puff(ev.x,1,ev.z,[.85,.95,1],8);G.beep(220,.08,'square',.04);}else if(ev.k==='out'){G.puff(ev.x,.3,ev.z,[.4,.85,.3],20);G.noise(.3,.14,500);G.toast(ev.i===ctx.me?'Platsch! Du bist raus.':ctx.pl[ev.i].name+' ist raus!');}
      else if(ev.k==='swing'&&ev.i===ctx.me)G.beep(160,.05,'triangle',.02);},
    render(ctx,m){const s=ctx.s;if(!s.p)return;const R=s.R||SU.R0;
      m.box(null,FIELD.x0+.5,.03,FIELD.z0+.5,FIELD.x1-.5,.07,FIELD.z1-1.6,[.35,.78,.28]);
      for(let z=-R;z<R;z+=.5){const zc=z+.25,w=Math.sqrt(Math.max(0,R*R-zc*zc));if(w<.05)continue;m.box(null,FC.x-w,.07,FC.z+z,FC.x+w,.22,FC.z+z+.5,((z*2)&1)?[.86,.95,1]:[.8,.92,1]);}
      for(let a=0;a<6.28;a+=.4){const x=FC.x+Math.sin(a)*R*.55,z=FC.z+Math.cos(a)*R*.55;m.box(null,x-.4,.22,z-.02,x+.4,.23,z+.02,[.65,.8,.95]);}
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const b=s.p[i],out=!active(ctx,i);PT.drawBot(m,i,b.x,out?0:.22,b.z,b.yaw,{walk:b.w,ra:ctx.H&&ctx.H.cd&&ctx.H.cd[i]>.5?-1.6:undefined,la:out?-.3:undefined,al:out?.6:undefined});});}
  };
  PT.add(gSumo);

  /* ============================================================
     10  Schnell-Koch: hungrige Zombies wollen ein bestimmtes Essen. Hol es an der Theke und bring es hin.
     ============================================================ */
  const KO={T:60,reach:2.1,eat:1.6,next:.8};
  const FOOD=[{n:'Matschkuchen',c:[.45,.28,.15],t:[.95,.55,.7]},{n:'Wurmnudeln',c:[.95,.85,.35],t:[.85,.4,.5]},{n:'Glibberpudding',c:[.35,.85,.35],t:[.7,1,.6]}];
  const COUNTER=[{x:57,z:14.2},{x:64,z:14.2},{x:71,z:14.2}];
  const TABLE=[{x:55,z:31},{x:61,z:31},{x:67,z:31},{x:73,z:31}];
  const K0=[[57,24],[62,24],[66,24],[71,24]];
  function drawFood(m,f,x,y,z,s){s=s||1;const F=FOOD[f];if(!F)return;
    if(f===0){m.box(null,x-.22*s,y,z-.22*s,x+.22*s,y+.2*s,z+.22*s,F.c);m.box(null,x-.22*s,y+.2*s,z-.22*s,x+.22*s,y+.26*s,z+.22*s,F.t);m.box(null,x-.04*s,y+.26*s,z-.04*s,x+.04*s,y+.34*s,z+.04*s,[.9,.15,.15]);}
    else if(f===1){m.box(null,x-.24*s,y,z-.24*s,x+.24*s,y+.14*s,z+.24*s,[.9,.9,.92]);for(let k=0;k<4;k++)m.box(null,x-.2*s+k*.1*s,y+.14*s,z-.18*s,x-.16*s+k*.1*s,y+.2*s,z+.18*s,F.c);m.box(null,x-.05*s,y+.18*s,z-.05*s,x+.12*s,y+.23*s,z,F.t);}
    else{m.box(null,x-.2*s,y,z-.2*s,x+.2*s,y+.3*s,z+.2*s,F.c);m.box(null,x-.14*s,y+.3*s,z-.14*s,x+.14*s,y+.38*s,z+.14*s,F.t);}}
  const gKoch={id:'koch',nr:10,name:'Schnell-Koch',col:'#e0453c',time:KO.T,actName:'Nehmen oder Geben',
    short:'Hungrige Zombies füttern',desc:'Hungrige Zombies sitzen an den Tischen. Über ihrem Kopf siehst du, was sie wollen. Hol das Essen an der Theke und bring es zum richtigen Zombie. Falsches Essen spucken sie aus.',
    pc:'Laufen mit W A S D. Nehmen und Geben mit Klick oder E.',touch:'Laufen mit dem Steuerkreuz. Nehmen und Geben mit „Schlag“.',
    fmt:v=>v+(v===1?' Zombie satt':' Zombies satt'),
    startPos(ctx,i){const q=K0[i%4];return{x:q[0],z:q[1],yaw:0};},
    start(ctx){ctx.s.c=ctx.pl.map(()=>-1);ctx.s.w=TABLE.map(()=>Math.floor(Math.random()*3));ctx.s.e=TABLE.map(()=>0);
      ctx.s.p=ctx.pl.map((p,i)=>({x:K0[i%4][0],z:K0[i%4][1],yaw:PI,w:0}));ctx.B=ctx.pl.map(()=>({tab:-1,t:0}));},
    use(ctx,i,pos){const s=ctx.s;
      for(let f=0;f<3;f++){const c=COUNTER[f];if(hyp(c.x-pos.x,c.z-pos.z)<KO.reach){s.c[i]=f;ctx.fx({k:'take',i,f});return true;}}
      if(s.c[i]<0)return false;let best=-1,bd=KO.reach;TABLE.forEach((t,k)=>{const d=hyp(t.x-pos.x,t.z-pos.z);if(d<bd){bd=d;best=k;}});
      if(best<0)return false;const t=TABLE[best];
      if(s.w[best]===s.c[i]&&s.e[best]<=0){s.sc[i]++;s.e[best]=KO.eat;s.w[best]=-1;ctx.fx({k:'yum',x:t.x,z:t.z,i});}
      else ctx.fx({k:'baeh',x:t.x,z:t.z,i});
      s.c[i]=-1;return true;},
    input(ctx,i,a,v,pos){if(a==='a'&&pos)this.use(ctx,i,pos);},
    update(ctx,dt){const s=ctx.s;
      s.e.forEach((e,k)=>{if(e>0){s.e[k]=Math.max(0,e-dt);if(s.e[k]<=0){s.e[k]=-KO.next;}}else if(e<0){s.e[k]=Math.min(0,e+dt);if(s.e[k]===0&&s.w[k]<0)s.w[k]=Math.floor(Math.random()*3);}});
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const b=s.p[i],B=ctx.B[i],sk=ctx.skill(i),sp=2.7+1.4*sk;
        if(B.tab<0||s.w[B.tab]<0||(s.c[i]>=0&&s.w[B.tab]!==s.c[i])){const taken=ctx.B.filter((q,k)=>k!==i).map(q=>q.tab);
          const opts=TABLE.map((t,k)=>k).filter(k=>s.w[k]>=0&&(s.c[i]<0||s.w[k]===s.c[i]));const free=opts.filter(k=>!taken.includes(k));
          B.tab=free.length?pick(free):opts.length?pick(opts):-1;if(B.tab<0){if(s.c[i]>=0&&Math.random()<.02)s.c[i]=-1;b.w=0;return;}}
        const want=s.w[B.tab];
        if(s.c[i]!==want){const c=COUNTER[want];if(PT.moveTo(b,c.x,c.z+1.3,sp,dt)<.4){B.t-=dt;if(B.t<=0){B.t=rnd(.2,.5)*(1.3-sk);this.use(ctx,i,b);}}}
        else{const t=TABLE[B.tab];if(PT.moveTo(b,t.x,t.z-1.3,sp,dt)<.4){B.t-=dt;if(B.t<=0){B.t=rnd(.2,.5)*(1.3-sk);this.use(ctx,i,b);}}}});},
    onEv(ctx,ev){if(ev.k==='take'){if(ev.i===ctx.me){G.beep(700,.06,'triangle',.04);}}
      else if(ev.k==='yum'){G.puff(ev.x,1.8,ev.z,[1,.8,.4],10);G.floatText(ev.x,2.6,ev.z,'Mampf! +1','gain');G.beep(880,.1,'triangle',.05);}
      else if(ev.k==='baeh'){G.puff(ev.x,1.6,ev.z,[.5,.8,.3],10);G.floatText(ev.x,2.6,ev.z,'Bäh!','dmg');G.beep(180,.15,'sawtooth',.04);}},
    local(ctx){if(ctx.me<0)return;const c=ctx.s.c?ctx.s.c[ctx.me]:-1;ctx.ui('<div class="ptSmall">'+(c>=0?'Du trägst: <b>'+FOOD[c].n+'</b>':'Hol Essen an der Theke!')+'</div>');},
    render(ctx,m){const s=ctx.s;if(!s.c)return;
      COUNTER.forEach((c,f)=>{m.box(null,c.x-1.4,0,c.z-.6,c.x+1.4,1,c.z+.6,[.92,.92,.95]);m.box(null,c.x-1.5,1,c.z-.7,c.x+1.5,1.1,c.z+.7,FOOD[f].c);
        for(let k=-1;k<=1;k++)drawFood(m,f,c.x+k*.8,1.1,c.z,1);m.box(null,c.x-.1,1.1,c.z-.65,c.x+.1,2.6,c.z-.55,[.4,.3,.2]);m.box(null,c.x-.9,2.2,c.z-.66,c.x+.9,2.8,c.z-.6,FOOD[f].c);});
      TABLE.forEach((t,k)=>{m.box(null,t.x-.9,0,t.z-1.5,t.x+.9,.85,t.z-.6,[.6,.4,.22]);m.box(null,t.x-1,.85,t.z-1.6,t.x+1,.95,t.z-.5,[.95,.9,.85]);
        const eat=s.e[k]>0;PT.drawZ(m,t.x,-.45,t.z,PI,{la:eat?-1.9+Math.sin(G.time*16)*.4:-1.3,ra:eat?-1.9-Math.sin(G.time*16)*.4:-1.3});
        m.box(null,t.x-.45,0,t.z-.2,t.x+.45,.5,t.z+.4,[.5,.32,.18]);
        if(s.w[k]>=0){const y=2.4+Math.sin(G.time*3+k)*.08;m.box(null,t.x-.45,y,t.z-.45,t.x+.45,y+.7,t.z+.45,[.97,.97,.97]);drawFood(m,s.w[k],t.x,y+.15,t.z-.47,1.1);
          m.box(null,t.x-.08,y-.2,t.z-.08,t.x+.08,y,t.z+.08,[.97,.97,.97]);}
        else if(eat)drawFood(m,0+((k)%3),t.x,.95,t.z-1.1,.8);});
      ctx.pl.forEach((p,i)=>{const bot=ctx.isBot(i),q=bot?s.p[i]:(i===ctx.me?null:ctx.pos(i));if(bot)PT.drawBot(m,i,q.x,0,q.z,q.yaw,{walk:q.w,la:s.c[i]>=0?-1.5:undefined,ra:s.c[i]>=0?-1.5:undefined});
        if(q&&s.c[i]>=0)drawFood(m,s.c[i],q.x+Math.sin(q.yaw||0)*.5,1.35,q.z+Math.cos(q.yaw||0)*.5,.9);});}
  };
  PT.add(gKoch);

  /* ============================================================
     11  Versteck-Spiel: Ein Such-Zombie zählt bis 10, dann sucht er. Versteck dich hinter den Kisten!
     ============================================================ */
  const VS={T:50,hide:10,range:11,half:.62,see:.45,bump:1.6,speed:2.4,speed2:3.2,orbit:2.3};
  const CRATES=[[54,16],[60,14.6],[69,15.6],[75,19],[53,24.5],[58.5,28.5],[70.5,27],[75,31.5],[55.5,33],[65.5,32.5],[64.5,18.5],[59,21]].map(q=>({x0:q[0]-.9,z0:q[1]-.9,x1:q[0]+.9,z1:q[1]+.9,x:q[0],z:q[1]}));
  const V0=[[61,24],[67,24],[64,21],[64,27]];
  const seen=(sk,q)=>{const dx=q.x-sk.x,dz=q.z-sk.z,d=hyp(dx,dz);if(d<VS.bump)return true;if(d>VS.range)return false;
    let a=Math.atan2(dx,dz)-sk.yaw;while(a>PI)a-=2*PI;while(a<-PI)a+=2*PI;if(Math.abs(a)>VS.half)return false;
    for(const c of CRATES)if(PT.segBox(sk.x,sk.z,q.x,q.z,c))return false;return true;};
  const gVer={id:'verstecken',nr:11,name:'Versteck-Spiel',col:'#6b4526',time:VS.T,
    short:'Versteck dich vor dem Such-Zombie',desc:'Der Such-Zombie hält sich die Augen zu und zählt bis 10. Versteck dich schnell hinter einer Kiste! Dann sucht er. Sieht er dich im Lichtkegel, bist du gefunden. Wer am längsten versteckt bleibt, gewinnt.',
    pc:'Laufen mit W A S D. Bleib hinter den Kisten, weg vom Lichtkegel.',touch:'Laufen mit dem Steuerkreuz. Bleib hinter den Kisten.',
    fmt:v=>v>=100?'nicht gefunden':'nach '+Math.round(v)+' s gefunden',
    chip(v,i,ctx){return ctx&&ctx.s.out&&ctx.s.out[i]?'gefunden':'versteckt';},
    startPos(ctx,i){const q=V0[i%4];return{x:q[0],z:q[1],yaw:facing(FC.x,FC.z,q[0],q[1])};},
    start(ctx){ctx.s.sk={x:FC.x,z:FC.z,yaw:PI,w:0};ctx.s.out=ctx.pl.map(()=>0);ctx.s.ft=ctx.pl.map(()=>0);ctx.s.see=ctx.pl.map(()=>0);
      ctx.s.p=ctx.pl.map((p,i)=>({x:V0[i%4][0],z:V0[i%4][1],yaw:0,w:0}));ctx.H={wp:null,look:0,chase:-1};
      const cs=CRATES.map((c,k)=>k).sort(()=>Math.random()-.5);ctx.B=ctx.pl.map((p,i)=>({c:cs[i],t:0,tx:null,tz:null}));},
    update(ctx,dt){const s=ctx.s,H=ctx.H,sk=s.sk,t=ctx.t;
      /* Bots verstecken sich: immer auf der Seite der Kiste, die vom Such-Zombie weg zeigt */
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i)||s.out[i])return;const b=s.p[i],B=ctx.B[i],k=ctx.skill(i);
        B.t-=dt;
        if(B.t<=0||B.tx==null){B.t=t<VS.hide?.3:rnd(.35,.9)*(1.4-k);
          if(!(t>VS.hide&&Math.random()<.2*(1-k))){const c=CRATES[B.c],from=t<VS.hide?FC:sk,dx=c.x-from.x,dz=c.z-from.z,l=hyp(dx,dz)||1;B.tx=c.x+dx/l*1.55;B.tz=c.z+dz/l*1.55;}}
        if(B.tx==null)return;
        if(hyp(b.x-B.tx,b.z-B.tz)<.3)b.w=0;else PT.moveTo(b,B.tx,B.tz,t<VS.hide?3.2+k:2.2+1.4*k,dt);
        for(const cc of CRATES)PT.pushOut(b,cc,.45);});
      if(t<VS.hide){sk.yaw=PI;sk.w=0;return;}
      if(!H.started){H.started=1;ctx.fx({k:'seek'});}
      /* Such-Zombie: geht zu einer Kiste und läuft einmal um sie herum (oft zu einer, hinter der jemand steckt) */
      const sp=VS.speed+(VS.speed2-VS.speed)*(t-VS.hide)/(VS.T-VS.hide);
      if(!H.orb||H.orb.t<=0){let c=pick(CRATES);if(Math.random()<.55){const al=ctx.pl.map((p,i)=>i).filter(i=>!s.out[i]);if(al.length){const q=ctx.pos(pick(al));if(q)c=CRATES.reduce((a,b)=>hyp(b.x-q.x,b.z-q.z)<hyp(a.x-q.x,a.z-q.z)?b:a,CRATES[0]);}}
        H.orb={c,a:Math.atan2(sk.x-c.x,sk.z-c.z),dir:Math.random()<.5?1:-1,t:rnd(4,6.5)};}
      const O=H.orb;let tgt;
      if(H.chase>=0&&!s.out[H.chase]&&ctx.pos(H.chase))tgt=ctx.pos(H.chase);
      else{const ox=O.c.x+Math.sin(O.a)*VS.orbit,oz=O.c.z+Math.cos(O.a)*VS.orbit;if(hyp(ox-sk.x,oz-sk.z)<1){O.a+=O.dir*sp/VS.orbit*dt;O.t-=dt;}tgt={x:clamp(ox,FIELD.x0+.8,FIELD.x1-.8),z:clamp(oz,FIELD.z0+.8,FIELD.z1-.8)};}
      PT.moveTo(sk,tgt.x,tgt.z,sp,dt);for(const c of CRATES)PT.pushOut(sk,c,.5);
      if(!(H.chase>=0)&&hyp(tgt.x-sk.x,tgt.z-sk.z)<1.2){H.look+=dt;sk.yaw=zyaw(sk.x,sk.z,O.c.x,O.c.z)+O.dir*.9+Math.sin(H.look*2.5)*.35;}
      H.chase=-1;
      ctx.pl.forEach((p,i)=>{if(s.out[i])return;const q=ctx.pos(i);if(!q)return;
        if(seen(sk,q)){s.see[i]=+(s.see[i]+dt).toFixed(2);H.chase=i;if(s.see[i]>=VS.see){s.out[i]=1;s.ft[i]=+(t-VS.hide).toFixed(1);const bn=BENCH(i);ctx.fx({k:'found',i,x:q.x,z:q.z});
          if(ctx.isBot(i)){const b=s.p[i];b.x=bn.x;b.z=bn.z;b.yaw=PI;}else ctx.fx({k:'tp',i,x:bn.x,z:bn.z,yaw:0});}}
        else s.see[i]=Math.max(0,+(s.see[i]-dt*.5).toFixed(2));});
      ctx.pl.forEach((p,i)=>{s.sc[i]=s.out[i]?s.ft[i]:+(t-VS.hide).toFixed(1);});
      if(s.out.every(v=>v))ctx.finish();},
    end(ctx){const s=ctx.s;return ctx.pl.map((p,i)=>s.out[i]?s.ft[i]:100);},
    onEv(ctx,ev){if(ev.k==='seek'){G.banner('Ich komme!');G.beep(330,.3,'sawtooth',.05,-60);}
      else if(ev.k==='found'){G.puff(ev.x,1.2,ev.z,[1,.95,.5],14);G.beep(523,.1,'square',.05);setTimeout(()=>G.beep(392,.2,'square',.05),110);G.toast(ev.i===ctx.me?'Gefunden! Du schaust jetzt von der Bank aus zu.':ctx.pl[ev.i].name+' ist gefunden!');}},
    local(ctx){if(ctx.me<0||PT.auto)return;if(!ctx.s.out||!ctx.s.out[ctx.me])for(const c of CRATES)PT.pushOut(P,c,.45);
      const t=ctx.t,se=ctx.s.see?ctx.s.see[ctx.me]:0;
      ctx.ui(t<VS.hide?'<div class="ptSmall">Der Zombie zählt: <b>'+Math.min(10,Math.floor(t)+1)+'</b> … Versteck dich!</div>':se>0&&!ctx.s.out[ctx.me]?'<div class="ptSmall" style="background:#a2261e">Achtung, er sieht dich!</div>':'');},
    render(ctx,m,mt){const s=ctx.s;if(!s.sk)return;
      for(const c of CRATES){for(const y of[0,1.1]){m.box(null,c.x0,y,c.z0,c.x1,y+1.08,c.z1,[.62,.42,.22]);m.box(null,c.x0-.02,y+.45,c.z0-.02,c.x1+.02,y+.6,c.z1+.02,[.48,.3,.15]);}}
      const sk=s.sk,cnt=ctx.t<VS.hide;PT.drawZ(m,sk.x,0,sk.z,sk.yaw,{s:1.2,walk:sk.w,la:cnt?-2.9:-1.3,ra:cnt?-2.9:-1.3,col:{leg:[.2,.2,.3],arm:[.46,.72,.38],body:[.35,.2,.45],head:[.46,.72,.38]}});
      if(!cnt&&mt){const B=M.mul(M.tr(sk.x,0,sk.z),M.ry(sk.yaw));for(let k=1;k<=5;k++){const d=k*2,w=Math.tan(VS.half)*d;mt.box(B,-w,.05,d-1,w,.08,d+1,[1,.95,.5],.22);}}
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const b=s.p[i];PT.drawBot(m,i,b.x,0,b.z,b.yaw,{walk:b.w,al:s.out[i]?.6:undefined});});}
  };
  PT.add(gVer);

  /* ============================================================
     12  Glocken-Lauf: die Wendeltreppe hoch, oben die Glocke läuten. Wer zuerst läutet, gewinnt.
     ============================================================ */
  const GL={T:60,n:18,r:4.3,da:.56,dy:.5,y0:.45,hs:.8,edge:.15,ring:1.6,pil:.7};
  const PLATS=[];for(let i=0;i<=GL.n;i++){const a=PI*.75+i*GL.da,big=i===0||i===GL.n;PLATS.push({x:FC.x+Math.sin(a)*GL.r,z:FC.z+Math.cos(a)*GL.r,y:GL.y0+i*GL.dy,h:big?1.3:GL.hs});}
  const TOP=PLATS[GL.n],BELL={x:TOP.x,z:TOP.z};
  const G0=[[-1.8,1.8],[1.8,1.8],[-1.8,-1.8],[1.8,-1.8]].map(q=>[PLATS[0].x+q[0]*1.4,PLATS[0].z+q[1]*.8+1.6]);
  function glGround(x,z,y){const ctx=PT.ctx;if(!ctx||ctx.id!=='glocke'||PT.phase==='res')return -Infinity;let g=-Infinity;
    for(const q of PLATS){if(Math.abs(x-q.x)>q.h+GL.edge||Math.abs(z-q.z)>q.h+GL.edge)continue;if(y>=q.y-.6&&q.y>g)g=q.y;}return g;}
  if(G.GROUNDX)G.GROUNDX.push(glGround);
  const PIL={x0:FC.x-GL.pil,z0:FC.z-GL.pil,x1:FC.x+GL.pil,z1:FC.z+GL.pil};
  const gGlocke={id:'glocke',nr:12,name:'Glocken-Lauf',col:'#ffd24a',time:GL.T,actName:'Glocke läuten',
    short:'Wer läutet zuerst die Glocke?',desc:'Lauf und spring die Wendeltreppe um den Turm hoch. Ganz oben hängt die Glocke. Wer sie zuerst läutet, gewinnt. Wer herunterfällt, fängt unten wieder an.',
    pc:'Laufen mit W A S D, springen mit der Leertaste. Oben Klick oder E zum Läuten.',touch:'Laufen mit dem Steuerkreuz, springen mit „Sprung“. Oben „Schlag“ zum Läuten.',
    fmt:v=>v>=1000?'Glocke geläutet':'bis '+(v/10).toFixed(1)+' m hoch',
    chip(v){return v>=1000?'Glocke!':(v/10).toFixed(1)+' m';},
    startPos(ctx,i){const q=G0[i%4];return{x:q[0],z:q[1],yaw:facing(q[0],q[1],PLATS[0].x,PLATS[0].z)};},
    start(ctx){ctx.s.p=ctx.pl.map((p,i)=>({x:G0[i%4][0],z:G0[i%4][1],y:0,yaw:0,w:0}));ctx.s.hi=ctx.pl.map(()=>0);ctx.s.win=-1;ctx.s.rg=0;
      ctx.B=ctx.pl.map(()=>({k:0,fall:0,t:0}));ctx.H={end:0};},
    ring(ctx,i,pos){const s=ctx.s;if(s.win>=0)return false;if(hyp(pos.x-BELL.x,pos.z-BELL.z)>GL.ring||(pos.y||0)<TOP.y-.4)return false;
      s.win=i;s.sc[i]=1000;ctx.fx({k:'ring',i});ctx.H.end=1.6;return true;},
    input(ctx,i,a,v,pos){if(a==='a'&&pos)this.ring(ctx,i,pos);},
    update(ctx,dt){const s=ctx.s,H=ctx.H;
      if(s.win>=0){H.end-=dt;s.rg=+(s.rg+dt).toFixed(2);if(H.end<=0)ctx.finish();return;}
      ctx.pl.forEach((p,i)=>{if(ctx.isBot(i)){const b=s.p[i],B=ctx.B[i],sk=ctx.skill(i);
          if(B.fall>0){B.fall-=dt;b.y=Math.max(0,b.y-dt*9);b.w=0;if(B.fall<=0){B.k=0;}return;}
          const q=PLATS[B.k];const d=PT.moveTo(b,q.x,q.z,(B.k===0?3:2.4)+1.3*sk,dt);
          if(B.k>0){const pq=PLATS[B.k-1];const tot=hyp(q.x-pq.x,q.z-pq.z)||1,f=clamp(1-d/tot,0,1);b.y=pq.y+(q.y-pq.y)*f+Math.sin(f*PI)*.5;}else b.y=d<1.2?PLATS[0].y:0;
          if(d<.1){B.t-=dt;if(B.t<=0){B.t=rnd(.05,.3)*(1.4-sk);
            if(B.k===GL.n){this.ring(ctx,i,{x:b.x,z:b.z,y:b.y});return;}
            if(B.k>0&&Math.random()<(1-sk)*.1){B.fall=.8;ctx.fx({k:'fall',x:b.x,y:b.y,z:b.z});return;}
            B.k++;}}}
        const q=ctx.pos(i);if(q)s.hi[i]=Math.max(s.hi[i],+(q.y||0).toFixed(1));
        if(s.win<0)s.sc[i]=Math.round(s.hi[i]*10);});},
    local(ctx){if(ctx.me<0||PT.auto)return;PT.pushOut(P,PIL,.4);},
    onEv(ctx,ev){if(ev.k==='ring'){const f=[1047,784,1047,784,1319];f.forEach((v,k)=>setTimeout(()=>G.beep(v,.35,'sine',.07),k*180));G.banner(ctx.pl[ev.i].name+' läutet die Glocke!');G.puff(BELL.x,TOP.y+3,BELL.z,[1,.85,.2],30);}
      else if(ev.k==='fall'){G.puff(ev.x,ev.y,ev.z,[.9,.9,.9],6);}},
    render(ctx,m){const s=ctx.s;
      m.box(null,PIL.x0,0,PIL.z0,PIL.x1,TOP.y+3.2,PIL.z1,[.72,.7,.75]);for(let y=1;y<TOP.y+3;y+=1.5)m.box(null,PIL.x0-.03,y,PIL.z0-.03,PIL.x1+.03,y+.15,PIL.z1+.03,PT.PRGB[Math.floor(y)%4]);
      PLATS.forEach((q,i)=>{m.box(null,q.x-q.h,q.y-.22,q.z-q.h,q.x+q.h,q.y,q.z+q.h,PT.PRGB[i%4]);m.box(null,q.x-.06,0,q.z-.06,q.x+.06,q.y-.22,q.z+.06,[.5,.5,.55]);
        const dx=FC.x-q.x,dz=FC.z-q.z,l=hyp(dx,dz);m.box(null,Math.min(q.x+dx/l*q.h,FC.x)-.05,q.y-.4,Math.min(q.z+dz/l*q.h,FC.z)-.05,Math.max(q.x+dx/l*q.h,FC.x)+.05,q.y-.25,Math.max(q.z+dz/l*q.h,FC.z)+.05,[.55,.52,.6]);});
      const by=TOP.y+2.2,sw=s.rg>0?Math.sin(s.rg*14)*.5:Math.sin(G.time*1.5)*.05,B=M.mul(M.tr(BELL.x,by+.9,BELL.z),M.rz(sw));
      m.box(null,BELL.x-1.1,TOP.y,BELL.z-.1,BELL.x-.95,by+1.1,BELL.z+.1,[.45,.3,.16]);m.box(null,BELL.x+.95,TOP.y,BELL.z-.1,BELL.x+1.1,by+1.1,BELL.z+.1,[.45,.3,.16]);m.box(null,BELL.x-1.1,by+.9,BELL.z-.12,BELL.x+1.1,by+1.1,BELL.z+.12,[.45,.3,.16]);
      m.box(B,-.35,-.7,-.35,.35,-.1,.35,[1,.8,.2]);m.box(B,-.5,-.95,-.5,.5,-.7,.5,[.95,.72,.15]);m.box(B,-.08,-1.15,-.08,.08,-.95,.08,[.5,.4,.2]);m.box(B,-.12,-.1,-.12,.12,0,.12,[.6,.5,.2]);
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const b=s.p[i];PT.drawBot(m,i,b.x,b.y,b.z,b.yaw,{walk:b.w,la:s.win===i?-2.9:undefined,ra:s.win===i?-2.9:undefined});});}
  };
  gGlocke.bell={x:BELL.x,z:BELL.z,y:TOP.y};
  PT.add(gGlocke);

  /* ============================================================
     13  Zombie-Fotograf: Die Zombies machen lustige Sachen. Drück im besten Moment auf den Auslöser. 3 Fotos.
     Punkte nach Pose und Zeitpunkt; mehrere lustige Sachen gleichzeitig geben Extra-Punkte.
     ============================================================ */
  const FO={T:40,shots:3,z:[60.5,64,67.5],zz:15.5};
  const KIND=[{n:'Hüpfer',w:60,pk:.5,wd:.25,d:1.4},{n:'Stolperer',w:80,pk:.62,wd:.18,d:1.8},{n:'Wackeltanz',w:45,pk:.5,wd:.4,d:2.4},{n:'Pirouette',w:40,pk:.5,wd:.3,d:1.6},{n:'Torte ins Gesicht',w:100,pk:.55,wd:.12,d:2.2}];
  function foScore(ev,t){let sum=0,peaks=0,best='';for(const e of ev){const k=KIND[e[2]],u=(t-e[0])/e[3];if(u<0||u>1)continue;const v=Math.pow(Math.max(0,1-Math.abs(u-k.pk)/k.wd),1.5);if(v>.5){peaks++;if(!best||v*k.w>sum)best=k.n;}sum+=k.w*v;}
    if(peaks>1)sum*=1.3;return{pts:Math.min(100,Math.round(sum)),best};}
  let shotsLocal=[];
  const gFoto={id:'foto',nr:13,name:'Zombie-Fotograf',col:'#5ab4f0',ui:true,time:FO.T,noStage:true,
    spots:[{x:58,z:38.5},{x:61,z:38.5},{x:67,z:38.5},{x:70,z:38.5}],
    cam:{x:64,y:2.3,z:22,yaw:0,pitch:-.06},
    short:'Das lustigste Foto im richtigen Moment',desc:'Die Zombies auf der Bühne machen lustige Sachen: hüpfen, stolpern, tanzen, eine Torte ins Gesicht. Drück im lustigsten Moment auf den Auslöser! Du hast 3 Fotos. Zwei lustige Sachen gleichzeitig geben Extra-Punkte.',
    pc:'Leertaste, Enter oder der Knopf „Klick!“.',touch:'Tippe auf „Klick!“.',
    keys:{Space:'snap',Enter:'snap'},
    fmt:v=>v+' Foto-Punkte',
    start(ctx){const ev=[];let t=2;while(t<FO.T-3){const k=Math.random()<.12?4:Math.floor(Math.random()*4),z=Math.floor(Math.random()*3);ev.push([+t.toFixed(2),z,k,KIND[k].d]);
        if(Math.random()<.3){const k2=Math.floor(Math.random()*4),z2=(z+1+Math.floor(Math.random()*2))%3;ev.push([+(t+rnd(-.3,.3)).toFixed(2),z2,k2,KIND[k2].d]);}t+=rnd(1.6,3.2);}
      ctx.st.ev=ev;ctx.s.n=ctx.pl.map(()=>0);
      ctx.B=ctx.pl.map((p,i)=>{const sk=ctx.skill(i),cand=ev.map(e=>({t:e[0]+e[3]*KIND[e[2]].pk,w:KIND[e[2]].w*rnd(.5,1.5)*(.5+sk)})).sort((a,b)=>b.w-a.w);
        const pl=cand.slice(0,Math.max(3,Math.round(10-8*sk))).sort(()=>Math.random()-.5).slice(0,3).map(c=>c.t+rnd(-1,1)*.9*(1-sk)*(1-sk)).sort((a,b)=>a-b);return{plan:pl};});},   /* Feinschliff (Vorschlag): schwache Bots wählen öfter schlechte Momente und drücken ungenauer: Zeitfehler .9*(1-Stärke)² (vorher 8-6*Stärke und .45*(1.1-Stärke)) */
    view(ctx){},
    enter(ctx){shotsLocal=[];ctx.resExtra='';},
    localAct(ctx,a){if(a!=='snap')return false;if(ctx.me<0||PT.auto)return true;if(shotsLocal.length>=FO.shots)return true;
      const r=foScore(ctx.st.ev||[],ctx.t),shot={pts:r.pts,best:r.best,img:''};shotsLocal.push(shot);
      try{const url=G.snap('image/jpeg');const im=new Image();im.onload=()=>{try{const c=document.createElement('canvas');c.width=192;c.height=Math.round(192*im.height/im.width);c.getContext('2d').drawImage(im,0,0,c.width,c.height);shot.img=c.toDataURL('image/jpeg',.7);}catch(e){}};im.src=url;}catch(e){}
      G.beep(1600,.04,'square',.05);G.noise(.08,.1,3000);flashT=.25;
      ctx.act('p',[r.pts,shotsLocal.length]);return true;},
    input(ctx,i,a,v){if(a!=='p'||!Array.isArray(v))return;const s=ctx.s;if(s.n[i]>=FO.shots)return;s.n[i]++;s.sc[i]+=clamp(+v[0]|0,0,100);},
    update(ctx,dt){const s=ctx.s;
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const B=ctx.B[i];while(B.plan.length&&ctx.t>=B.plan[0]&&s.n[i]<FO.shots){B.plan.shift();s.n[i]++;s.sc[i]+=foScore(ctx.st.ev,ctx.t).pts;}});
      if(s.n.every(n=>n>=FO.shots))ctx.finish();},
    local(ctx,dt){if(flashT>0)flashT-=dt;const n=ctx.me>=0?(ctx.s.n?ctx.s.n[ctx.me]:0):FO.shots;
      const left=Math.max(0,FO.shots-Math.max(n,shotsLocal.length));
      /* Feinschliff: Lach-Meter zeigt, wie lustig ein Foto jetzt wäre. Wer wartet, bis es voll ist, macht die besten Fotos */
      const lm=ctx.st.ev?foScore(ctx.st.ev,ctx.t).pts:0;
      let h='<div class="ptFoto"><div class="vf'+(flashT>0?' fl':'')+'"><i></i><i></i><i></i><i></i></div><div class="lm"><span>Lach-Meter</span><b><i style="width:'+lm+'%;background:'+(lm>=70?'#8fe870':lm>=40?'#ffd24a':'#e0623a')+'"></i></b></div><div class="row">'+
        shotsLocal.map(s=>'<span class="ph">'+s.pts+'</span>').join('')+'<button type="button" class="go" data-pa="snap"'+(left?'':' disabled')+'>'+(left?'Klick! ('+left+')':'Alle Fotos gemacht')+'</button></div></div>';
      ctx.ui(h);
      ctx.resExtra=shotsLocal.length?'<div class="ptPhotos">'+shotsLocal.map(s=>'<figure>'+(s.img?'<img src="'+s.img+'" alt="">':'<div class="noimg"></div>')+'<figcaption>'+s.pts+' Punkte'+(s.best?' · '+esc(s.best):'')+'</figcaption></figure>').join('')+'</div>':'';},
    render(ctx,m){const ev=ctx.st.ev||[],t=ctx.t;
      m.box(null,57,0,13,71,.4,18.5,[.55,.35,.2]);m.box(null,57,.4,18.3,71,.55,18.5,[.9,.75,.3]);
      for(let k=0;k<3;k++){const x=FO.z[k];let y=.4,yaw=0,la=-.3,ra=-.3,walk=0,tilt=0,cake=-1;
        for(const e of ev){if(e[1]!==k)continue;const u=(t-e[0])/e[3];if(u<0||u>1)continue;const s=Math.sin(u*PI);
          if(e[2]===0){y+=Math.sin(u*PI)*1.5;la=ra=-2.9;}
          else if(e[2]===1){tilt=Math.min(1.35,Math.max(0,(u-.3)*4))*(u>.85?(1-u)/.15:1);la=ra=-2.2;}
          else if(e[2]===2){yaw+=Math.sin(u*30)*.5;la=-1.5+Math.sin(u*40)*1.2;ra=-1.5-Math.sin(u*40)*1.2;walk=u*30;}
          else if(e[2]===3){yaw+=u*PI*2;la=ra=-1.6;y+=s*.3;}
          else if(e[2]===4){cake=u;la=ra=u>.55?-2.6:-.3;}}
        const B0=M.mul(M.tr(x,y,FO.zz),M.rx(tilt));
        if(tilt>0){const mm={box:(B,...a)=>m.box(B?M.mul(B0,B):B0,...a)};G.biped(mm,0,0,0,yaw,1,G.ZCOLS.N||PT.botCol(k),Math.sin(walk)*.6,la,ra,G.ZFACES&&G.ZFACES.N);}
        else PT.drawZ(m,x,y,FO.zz,yaw,{la,ra,walk,hat:PT.PRGB[(k+1)%4]});
        if(cake>=0){const u=Math.min(1,cake/.55),cx=x+6*(1-u),cy=y+1.75+Math.sin(u*PI)*.8,cz=FO.zz+.35;m.box(null,cx-.28,cy-.25,cz-.05,cx+.28,cy+.25,cz+.15,[.95,.95,.92]);if(u>=1)m.box(null,cx-.32,cy-.32,cz+.12,cx+.32,cy+.3,cz+.18,[.98,.85,.9]);}}},
    leave(){}
  };
  let flashT=0;
  PT.add(gFoto);

  /* ============================================================
     14  Seil-Ziehen: euer Team gegen das Zombie-Team. Tippen, so schnell du kannst!
     ============================================================ */
  const SZ={T:30,win:3.2,k:.045,zRate:21,rate:16,send:.25};
  const SPOT_L=[0,1,2,3].map(k=>({x:60.6-k*1.35,z:24,yaw:PI/2}));
  let tapN=0,tapSent=0,tapT=0;
  const gSeil={id:'seil',nr:14,name:'Seil-Ziehen',col:'#3d9150',ui:true,time:SZ.T,drawBots:true,spots:SPOT_L,
    cam:{x:64,y:3.4,z:33.5,yaw:0,pitch:-.14},
    short:'Team gegen Zombie-Team',desc:'Euer Team zieht am Seil gegen vier starke Zombies. Tippe so schnell du kannst! Ist die rote Fahne über eurer Linie, gewinnt euer Team. Wer am meisten zieht, bekommt die meisten Punkte.',
    pc:'Leertaste oder Enter ganz schnell drücken, oder auf „Ziehen!“ klicken.',touch:'Tippe ganz schnell auf „Ziehen!“.',
    keys:{Space:'tap',Enter:'tap',ArrowLeft:'tap',KeyA:'tap'},
    fmt:v=>(v>=1000?'Team gewinnt, ':'')+(v%1000)+' mal gezogen',
    chip(v){return v%1000+'';},
    start(ctx){ctx.s.rope=0;ctx.s.tp=ctx.pl.map(()=>0);ctx.s.win=0;ctx.B=ctx.pl.map((p,i)=>({acc:0,rate:(2.6+4.6*ctx.skill(i))*rnd(.9,1.1)}));   /* Vorschlag 5.12.: leicht 3,3 / mittel 4,7 / schwer 6,5 Züge pro s (vorher 4,3 / 5,3 / 6,7) */
      const bs=ctx.pl.filter((p,i)=>ctx.isBot(i)),avg=bs.length?bs.reduce((a,p)=>a+ctx.skill(ctx.pl.indexOf(p)),0)/bs.length:.45;
      const team=ctx.pl.reduce((a,p,i)=>a+(ctx.isBot(i)?ctx.B[i].rate:5.5),0);ctx.H={z:team*(.72+.3*avg)};   /* Zombie-Team passt sich an euer Team an: leicht etwas schwächer, schwer etwas stärker (Mensch etwa 5,5 Züge/s) */},
    enter(){tapN=0;tapSent=0;tapT=0;},
    localAct(ctx,a){if(a!=='tap')return false;if(ctx.me<0||PT.auto)return true;tapN++;G.beep(300+((tapN*37)%200),.03,'square',.02);return true;},
    input(ctx,i,a,v){if(a!=='t')return;const n=clamp(+v|0,0,12);ctx.s.tp[i]+=n;ctx.s.rope=+(ctx.s.rope-n*SZ.k).toFixed(3);},
    update(ctx,dt){const s=ctx.s,H=ctx.H;if(s.win)return;
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const B=ctx.B[i];B.acc+=B.rate*dt;const n=Math.floor(B.acc);if(n>0){B.acc-=n;s.tp[i]+=n;s.rope-=n*SZ.k;}});
      const rub=s.rope<-1.5?1.2:s.rope>1.5?.85:1,zr=H.z*(1+.25*ctx.t/SZ.T)*rub;s.rope=+(s.rope+zr*SZ.k*dt).toFixed(3);
      if(s.rope<=-SZ.win){s.win=1;ctx.fx({k:'win',w:1});ctx.finish();}else if(s.rope>=SZ.win){s.win=-1;ctx.fx({k:'win',w:-1});ctx.finish();}
      ctx.pl.forEach((p,i)=>{s.sc[i]=s.tp[i];});},
    end(ctx){const s=ctx.s,won=s.win?s.win>0:s.rope<0;return ctx.pl.map((p,i)=>s.tp[i]+(won?1000:0));},
    onEv(ctx,ev){if(ev.k==='win'){G.banner(ev.w>0?'Euer Team gewinnt!':'Die Zombies gewinnen!');if(ev.w>0){G.beep(784,.12,'square',.05);setTimeout(()=>G.beep(1047,.25,'square',.05),120);}else G.beep(196,.4,'sawtooth',.05,-30);}},
    local(ctx,dt){tapT+=dt;if(ctx.me>=0&&!PT.auto&&tapT>=SZ.send&&tapN>tapSent){tapT=0;const n=tapN-tapSent;tapSent=tapN;ctx.act('t',n);}
      const r=ctx.s.rope||0,pct=50+r/SZ.win*42;
      if(ctx.me>=0){const sp=SPOT_L[ctx.me%4];P.x=sp.x+r;P.z=sp.z;P.yaw=PI/2;P.pose={la:-1.5,ra:-1.5,ll:.45,rl:-.35,dy:-.1};}
      ctx.ui('<div class="ptRope"><div class="rb"><span class="l"></span><span class="r"></span><i style="left:'+pct.toFixed(1)+'%"></i></div><div class="row"><span>Du: <b>'+(ctx.me>=0?(ctx.s.tp?ctx.s.tp[ctx.me]:0)+Math.max(0,tapN-tapSent):'-')+'</b></span>'+
        '<button type="button" class="go" data-pa="tap">Ziehen!</button><span>'+(r<0?'Ihr liegt vorn!':r>0?'Die Zombies ziehen!':'Gleichstand')+'</span></div></div>');},
    render(ctx,m){const r=ctx.s.rope||0,t=G.time;
      m.box(null,64-SZ.win-.05,.03,22,64-SZ.win+.05,.06,26,[1,1,1]);m.box(null,64+SZ.win-.05,.03,22,64+SZ.win+.05,.06,26,[1,1,1]);m.box(null,63.95,.03,22.5,64.05,.06,25.5,[.6,.6,.6]);
      m.box(null,52+r,1.05,23.95,76+r,1.15,24.05,[.85,.7,.4]);m.box(null,63.9+r,.5,23.9,64.1+r,1.1,24.1,[.9,.15,.15]);m.box(null,64.1+r,.6,23.98,64.6+r,.95,24.02,[.9,.15,.15]);
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const sp=SPOT_L[i%4],j=Math.sin(t*12+i)*.05;PT.drawBot(m,i,sp.x+r+j,0,sp.z,PI/2,{la:-1.5,ra:-1.5,walk:.6});});
      for(let k=0;k<4;k++){const x=67.4+k*1.35+r,j=Math.sin(t*10+k)*.05;PT.drawZ(m,x+j,0,24,-PI/2,{s:1.12,la:-1.5,ra:-1.5,walk:.6,col:{leg:[.2,.2,.25],arm:[.46,.72,.38],body:[.3,.3,.35],head:[.46,.72,.38]}});}},
    leave(){P.pose=null;}
  };
  PT.add(gSeil);

  G.css(`
#ptOv .ptSmall{display:inline-block;background:rgba(20,14,32,.88);border:2px solid #0b0f0c;border-radius:12px;padding:6px 14px;font-size:16px;position:relative;left:50%;transform:translateX(-50%);white-space:nowrap}
#ptOv .ptFoto .vf{position:absolute;left:6%;right:6%;bottom:100%;height:52vh;margin-bottom:14px;pointer-events:none;border-radius:10px}
#ptOv .ptFoto .vf.fl{background:rgba(255,255,255,.75)}
#ptOv .ptFoto .vf i{position:absolute;width:34px;height:34px;border:5px solid #fff}
#ptOv .ptFoto .vf i:nth-child(1){left:0;top:0;border-right:0;border-bottom:0}#ptOv .ptFoto .vf i:nth-child(2){right:0;top:0;border-left:0;border-bottom:0}
#ptOv .ptFoto .vf i:nth-child(3){left:0;bottom:0;border-right:0;border-top:0}#ptOv .ptFoto .vf i:nth-child(4){right:0;bottom:0;border-left:0;border-top:0}
#ptOv .ptFoto .row,#ptOv .ptRope .row{display:flex;gap:10px;align-items:center;justify-content:center;background:rgba(20,14,32,.88);border:3px solid #0b0f0c;border-radius:16px;padding:8px}
#ptOv .ptFoto .lm{display:flex;align-items:center;gap:8px;margin:0 auto 6px;width:min(420px,80vw);background:rgba(20,14,32,.88);border:2px solid #0b0f0c;border-radius:12px;padding:4px 10px;font-size:13px}
#ptOv .ptFoto .lm b{flex:1;height:14px;border-radius:7px;background:#333;overflow:hidden;display:block}#ptOv .ptFoto .lm b i{display:block;height:100%}
#ptOv .ptFoto .ph{background:#fff;color:#111;border-radius:8px;padding:6px 10px;font-weight:800}
#ptOv .ptFoto .go,#ptOv .ptRope .go{min-height:66px!important;min-width:200px;font-size:24px!important;background:#5ab4f0!important;color:#0c1d2a!important}
#ptOv .ptRope .go{background:#58b368!important;color:#0d240f!important}
#ptOv .ptRope .rb{position:relative;height:26px;border-radius:13px;background:#333;margin:0 0 8px;overflow:hidden;border:3px solid #0b0f0c}
#ptOv .ptRope .rb .l{position:absolute;left:0;top:0;bottom:0;width:8%;background:#58b368}#ptOv .ptRope .rb .r{position:absolute;right:0;top:0;bottom:0;width:8%;background:#8a3a3a}
#ptOv .ptRope .rb i{position:absolute;top:0;bottom:0;width:10px;margin-left:-5px;background:#e0453c}
#ptOv .ptPhotos{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:6px}#ptOv .ptPhotos figure{margin:0;background:#fff;color:#111;padding:4px;border-radius:6px;font-size:12px}
#ptOv .ptPhotos img,#ptOv .ptPhotos .noimg{width:128px;height:76px;object-fit:cover;display:block;background:#bbb}
body.touch #ptOv .ptSmall{font-size:13px;padding:4px 10px}body.touch #ptOv .ptFoto .go,body.touch #ptOv .ptRope .go{min-height:56px!important;font-size:20px!important}
`);
  if(G.achDef){
    G.achDef('ptSchatz','Schatzjäger','Finde beim Schatz-Buddeln alle 3 Schätze',()=>(PT.data().hi.buddeln||0)>=3,3);
    G.achDef('ptFoto','Super-Fotograf','Schaffe 200 Foto-Punkte beim Zombie-Fotograf',()=>(PT.data().hi.foto||0)>=200,2);
  }
});
