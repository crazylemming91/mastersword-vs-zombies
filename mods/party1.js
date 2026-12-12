/* Mod „party1“ (4.12.): Party-Spiele 1 bis 7 (Paket 1, erster Teil). Braucht mods/party.js (G.shared.party).
   1 Zombie-Tanz, 2 Hut-Klau, 3 Wackelbrücke, 4 Hirn-Memory, 5 Kürbis-Kegeln, 6 Heiße Kartoffel, 7 Zombie-Zählen.
   Alle Zahlen sind Vorschläge. Bauplan eines Spiels: siehe MODS.md „Party-Insel“. */
MVZ.mod('party1',function(G){
  'use strict';
  const PT=G.shared.party;if(!PT)return;
  const {P,M}=G,SH=G.shared,hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd,PI=Math.PI;
  const FC=PT.FC,FIELD=PT.FIELD;
  const pick=a=>a[Math.floor(Math.random()*a.length)];
  const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));const t=a[i];a[i]=a[j];a[j]=t;}return a;};
  const alive=(ctx,i)=>!!ctx.pl[i];
  const esc=G.esc;

  /* ============================================================
     1  Zombie-Tanz: Pfeile im Takt. Wer am wenigsten Fehler macht, gewinnt.
     Jeder bewertet die eigenen Tasten selbst (kein Netz-Verzug) und meldet Fehler und Treffer an den Gastgeber.
     ============================================================ */
  const DANCE={T:40,lead:2,win:.25,good:.1,first:2.2,gap0:.95,gap1:.55};
  const ARW=['←','↑','↓','→'];
  const POSE=[{la:-2.9,ra:-.3,ll:.25,rl:-.1,dy:0},{la:-3,ra:-3,ll:0,rl:0,dy:.3},{la:-1.4,ra:-1.4,ll:.5,rl:.5,dy:-.35},{la:-.3,ra:-2.9,ll:-.1,rl:.25,dy:0}];
  const MEL=[523,587,659,784,880,784,659,587,523,659,784,1047,880,784,659,523];
  const enc=(e,h)=>(50-Math.min(50,e))*100+Math.min(99,h),decE=v=>50-Math.floor(v/100),decH=v=>((v%100)+100)%100;
  let DL=null;   // lokaler Stand: {i, e, h, fb, fbT, poseD, poseT, beat}
  PT.add({id:'tanz',nr:1,name:'Zombie-Tanz',col:'#e06bd8',ui:true,time:DANCE.T,drawBots:true,
    short:'Pfeile im Takt drücken',desc:'Pfeile laufen zum Kreis. Wenn ein Pfeil im Kreis ist, drück genau diesen Pfeil. Wer die wenigsten Fehler macht, gewinnt.',
    pc:'Pfeiltasten oder W A S D. Du kannst auch auf die Knöpfe klicken.',touch:'Tippe auf den passenden Pfeil-Knopf.',
    keys:{ArrowLeft:'k:0',KeyA:'k:0',ArrowUp:'k:1',KeyW:'k:1',ArrowDown:'k:2',KeyS:'k:2',ArrowRight:'k:3',KeyD:'k:3'},
    fmt:v=>decE(v)+' Fehler, '+decH(v)+' Treffer',chip:(v,i,ctx)=>ctx&&ctx.s.e?ctx.s.e[i]+' F':'',
    start(ctx){const n=[];let t=DANCE.first,last=-1,rep=0;
      while(t<DANCE.T-2.5){let d=Math.floor(Math.random()*4);if(d===last&&++rep>1){d=(d+1+Math.floor(Math.random()*3))%4;rep=0;}else if(d!==last)rep=0;last=d;n.push([+t.toFixed(2),d]);
        t+=DANCE.gap0+(DANCE.gap1-DANCE.gap0)*Math.min(1,t/(DANCE.T-6));}
      ctx.st.n=n;ctx.s.e=ctx.pl.map(()=>0);ctx.s.h=ctx.pl.map(()=>0);ctx.s.pd=ctx.pl.map(()=>-1);ctx.s.sc=ctx.pl.map(()=>enc(0,0));
      ctx.B=ctx.pl.map((p,i)=>({k:0,react:rnd(.02,.12)}));},
    enter(ctx){DL={i:0,e:0,h:0,fb:'',fbT:0,poseD:-1,poseT:0,beat:0};
      ctx.ui('<div class="ptDance"><div class="trk"><div class="tgt"></div>'+'<b class="nt"></b>'.repeat(8)+'<span class="fb"></span></div>'+
        '<div class="ks">'+ARW.map((a,i)=>'<button type="button" data-pa="k:'+i+'">'+a+'</button>').join('')+'</div></div>');},
    localAct(ctx,a,v){if(a!=='k')return false;if(ctx.me<0||!DL||PT.auto)return true;const d=+v,n=ctx.st.n||[],t=ctx.t;
      let best=-1,bd=9;for(let k=DL.i;k<n.length&&n[k][0]<t+DANCE.win+.01;k++){const dd=Math.abs(n[k][0]-t);if(dd<=DANCE.win&&dd<bd){bd=dd;best=k;}}
      if(best<0){DL.e++;fb('Zu früh!','bad');}
      else{for(let k=DL.i;k<best;k++)DL.e++;DL.i=best+1;
        if(n[best][1]===d){DL.h++;fb(bd<=DANCE.good?'Super!':'Gut!','ok');G.beep(MEL[best%MEL.length]*2,.08,'triangle',.04);}
        else{DL.e++;fb('Falscher Pfeil!','bad');G.beep(180,.12,'sawtooth',.04);}}
      DL.poseD=d;DL.poseT=.35;
      ctx.act('r',[DL.e,DL.h,d]);return true;
      function fb(t,c){DL.fb=t;DL.fbC=c;DL.fbT=.6;}},
    input(ctx,i,a,v){if(a==='r'&&Array.isArray(v)){ctx.s.e[i]=Math.max(0,+v[0]|0);ctx.s.h[i]=Math.max(0,+v[1]|0);ctx.s.pd[i]=(+v[2]|0)+4*((ctx.s.h[i]+ctx.s.e[i])%2);ctx.s.sc[i]=enc(ctx.s.e[i],ctx.s.h[i]);}},
    update(ctx,dt){const n=ctx.st.n,t=ctx.t;
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const b=ctx.B[i];
        while(b.k<n.length&&t>=n[b.k][0]+b.react){const hit=Math.random()<.72+.26*ctx.skill(i);if(hit)ctx.s.h[i]++;else ctx.s.e[i]++;
          ctx.s.pd[i]=hit?n[b.k][1]+4*(b.k%2):-1;b.k++;b.react=rnd(.02,.14);}
        ctx.s.sc[i]=enc(ctx.s.e[i],ctx.s.h[i]);});
      if(t>(n.length?n[n.length-1][0]:0)+1.2)ctx.finish();},
    local(ctx,dt){
      const n=ctx.st.n||[],t=ctx.t,el=ctx.el;if(!el||!DL)return;
      if(ctx.me>=0&&!PT.auto){while(DL.i<n.length&&t>n[DL.i][0]+DANCE.win){DL.i++;DL.e++;DL.fb='Verpasst!';DL.fbC='bad';DL.fbT=.6;ctx.act('r',[DL.e,DL.h,-1]);}}
      while(DL.beat<n.length&&t>=n[DL.beat][0]){G.beep(MEL[DL.beat%MEL.length],.11,'square',.025);if(DL.beat%2===0)G.noise(.05,.05,200);DL.beat++;}
      const nts=el.querySelectorAll('.nt');let k=0;
      for(let j=Math.max(0,DL.i-1);j<n.length&&k<nts.length;j++){const dtn=n[j][0]-t;if(dtn>DANCE.lead)break;if(dtn<-.3)continue;
        const e=nts[k++],x=12+Math.max(-4,dtn)/DANCE.lead*82;e.style.left=x+'%';e.hidden=false;if(e._d!==n[j][1]){e._d=n[j][1];e.textContent=ARW[n[j][1]];e.className='nt d'+n[j][1];}
        e.style.opacity=j<DL.i?.25:1;}
      for(;k<nts.length;k++)nts[k].hidden=true;
      const f=el.querySelector('.fb');if(DL.fbT>0){DL.fbT-=dt;if(f._t!==DL.fb){f._t=DL.fb;f.textContent=DL.fb;f.className='fb '+DL.fbC;}}else if(f._t){f._t='';f.textContent='';}
      if(DL.poseT>0)DL.poseT-=dt;
      if(ctx.me>=0){const d=DL.poseT>0?DL.poseD:-1,b=Math.abs(Math.sin(t*PI*1.6));
        P.pose=d>=0?Object.assign({},POSE[d]):{la:-.3-b*.4,ra:-.3-(1-b)*.4,ll:0,rl:0,dy:b*.08};}
      /* Mitspieler tanzen auch beim Zuschauen */
      try{ctx.pl.forEach((p,i)=>{if(p.bot||i===ctx.me)return;const r=G.NET.remotes.find(x=>x.id===p.id);if(!r)return;const d=ctx.s.pd?ctx.s.pd[i]:-1;r.pose=d>=0?Object.assign({},POSE[d%4]):{la:-.4,ra:-.4,dy:0};r._ptPose=true;});}catch(e){}},
    render(ctx,m){const t=ctx.t;ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const sp=PT.SPOTS[i],d=ctx.s.pd?ctx.s.pd[i]:-1,b=Math.abs(Math.sin(t*PI*1.6+i));
      const q=d>=0?POSE[d%4]:{la:-.3-b*.5,ra:-.3-(1-b)*.5,dy:b*.1,ll:0};PT.drawBot(m,i,sp.x,Math.max(0,q.dy||0),sp.z,PI+Math.sin(t*3+i)*.25,{la:q.la,ra:q.ra,walk:(q.ll||0)*2});});
      /* Discokugel und Lichter */
      const r=t*1.5;for(let k=0;k<6;k++){const a=r+k*1.05,x=64+Math.sin(a)*7,z=12.6;m.box(null,x-.3,3.9,z,x+.3,4.4,z+.1,PT.PRGB[k%4]);}
      /* Aufhängung: Querbalken zwischen den Bühnen-Pfosten, Arm nach vorn, Kette zur Kugel */
      m.box(null,54,5.62,9.62,74,5.88,9.98,[.42,.27,.14]);m.box(null,63.85,5.62,9.8,64.15,5.88,14.15,[.42,.27,.14]);m.box(null,63.8,5.5,13.85,64.2,5.62,14.25,[.85,.7,.25]);
      for(let k=0;k<4;k++)m.box(null,63.96,5.0+k*.13,13.96,64.04,5.1+k*.13,14.04,[.55,.55,.6]);
      const kb=M.mul(M.tr(64,4.55,14),M.ry(t*1.2));m.box(kb,-.42,-.42,-.42,.42,.42,.42,[.78,.8,.88]);
      /* Spiegel-Plättchen auf allen vier Seiten, einzelne blitzen bunt */
      for(let f=0;f<4;f++){const fb=M.mul(kb,M.ry(f*PI/2));for(let r=0;r<3;r++)for(let q=0;q<3;q++){const n=f*9+r*3+q,fl=(n*7+Math.floor(t*6))%11===0,c=fl?PT.PRGB[n%4]:(r+q)%2?[.95,.96,1]:[.6,.62,.7];
        m.box(fb,-.39+q*.27,-.39+r*.27,.42,-.15+q*.27,-.15+r*.27,.44,c);}}
      m.box(null,63.9,4.97,13.9,64.1,5.02,14.1,[.3,.3,.3]);},
    leave(ctx){P.pose=null;DL=null;},
    reward(ctx,res,me){if(ctx.s.e[me]===0&&ctx.s.h[me]>10){PT.data().perfectDance++;try{SH.album&&SH.album.give('pty_tanz');}catch(e){}}}
  });

  /* ============================================================
     2  Hut-Klau: Zombies tragen Hüte. Schnapp in 30 s so viele wie möglich. Goldhut zählt 3.
     ============================================================ */
  const HAT={T:30,n:8,grab:2.1,regrow:3.5,gold:.12,speed:1.3,flee:2.3};
  const HCOL=[[.2,.2,.25],[.6,.15,.18],[.15,.35,.6],[.45,.25,.55],[.2,.45,.25]];
  const HSTART=[[56,30],[72,30],[56,18],[72,18]];
  PT.add({id:'hut',nr:2,name:'Hut-Klau',col:'#3f8fe0',time:HAT.T,actName:'Hut schnappen',
    short:'Schnapp den Zombies die Hüte',desc:'Die Zombies auf dem Feld tragen Hüte. Lauf hin und schnapp dir so viele Hüte wie möglich. Ein Goldhut zählt drei.',
    pc:'Laufen mit W A S D. Hut schnappen mit Klick oder E.',touch:'Laufen mit dem Steuerkreuz. Hut schnappen mit „Schlag“.',
    fmt:v=>v+(v===1?' Hut':' Hüte'),
    startPos(ctx,i){const q=HSTART[i%4];return{x:q[0],z:q[1],yaw:Math.atan2(FC.x-q[0],-(FC.z-q[1]))};},
    start(ctx){ctx.s.h=[];for(let k=0;k<HAT.n;k++)ctx.s.h.push({x:rnd(FIELD.x0+3,FIELD.x1-3),z:rnd(FIELD.z0+3,FIELD.z1-3),yaw:rnd(0,6.28),w:0,hat:Math.random()<HAT.gold?2:1,c:k%HCOL.length});
      ctx.H=ctx.s.h.map(()=>({tx:0,tz:0,tt:0,cd:0}));ctx.s.p=ctx.pl.map((p,i)=>{const q=HSTART[i%4];return{x:q[0],z:q[1],yaw:0,w:0};});ctx.B=ctx.pl.map(()=>({react:0}));},
    grab(ctx,i,pos){let best=-1,bd=HAT.grab;ctx.s.h.forEach((z,k)=>{if(!z.hat)return;const d=hyp(z.x-pos.x,z.z-pos.z);if(d<bd){bd=d;best=k;}});
      if(best<0)return false;const z=ctx.s.h[best],g=z.hat===2;ctx.s.sc[i]+=g?3:1;z.hat=0;ctx.H[best].cd=HAT.regrow;ctx.fx({k:'grab',i,x:z.x,z:z.z,g:g?1:0});return true;},
    input(ctx,i,a,v,pos){if(a==='a'&&pos)this.grab(ctx,i,pos);},
    update(ctx,dt){
      const hs=ctx.s.h;
      hs.forEach((z,k)=>{const H=ctx.H[k];
        if(!z.hat){H.cd-=dt;if(H.cd<=0){z.hat=Math.random()<HAT.gold?2:1;G.puff&&0;}}
        let nx=0,nz=0,nd=99;for(let i=0;i<ctx.pl.length;i++){const q=ctx.pos(i);if(!q)continue;const d=hyp(q.x-z.x,q.z-z.z);if(d<nd){nd=d;nx=q.x;nz=q.z;}}
        if(z.hat&&nd<3.2){const dx=z.x-nx,dz=z.z-nz,l=hyp(dx,dz)||1;H.tx=z.x+dx/l*3;H.tz=z.z+dz/l*3;PT.moveTo(z,H.tx,H.tz,HAT.flee,dt);}
        else{H.tt-=dt;if(H.tt<=0||hyp(H.tx-z.x,H.tz-z.z)<.4){H.tt=rnd(2,5);H.tx=rnd(FIELD.x0+2,FIELD.x1-2);H.tz=rnd(FIELD.z0+2,FIELD.z1-2);}PT.moveTo(z,H.tx,H.tz,HAT.speed,dt);}
        z.x=clamp(z.x,FIELD.x0+1,FIELD.x1-1);z.z=clamp(z.z,FIELD.z0+1,FIELD.z1-1);});
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const b=ctx.s.p[i],B=ctx.B[i];let best=-1,bd=99;
        hs.forEach((z,k)=>{if(!z.hat)return;const d=hyp(z.x-b.x,z.z-b.z)-(z.hat===2?3:0);if(d<bd){bd=d;best=k;}});
        if(best<0){b.w=0;return;}const z=hs[best],d=PT.moveTo(b,z.x,z.z,3.1+1.6*ctx.skill(i),dt);
        if(d<1.5){B.react-=dt;if(B.react<=0){B.react=rnd(.15,.45)*(1.3-ctx.skill(i));this.grab(ctx,i,b);}}});},
    onEv(ctx,ev){if(ev.k!=='grab')return;G.puff(ev.x,2.2,ev.z,ev.g?[1,.85,.2]:[.9,.9,.95],ev.g?16:8);G.floatText(ev.x,2.6,ev.z,ev.g?'+3 Goldhut!':'+1 Hut','gain');G.beep(ev.g?1200:880,.08,'triangle',.05);
      if(ev.i===ctx.me&&!PT.auto)PT.data().hats+=ev.g?3:1;},
    render(ctx,m){
      for(const z of ctx.s.h){PT.drawZ(m,z.x,0,z.z,z.yaw,{walk:z.w});if(z.hat){const b=M.mul(M.tr(z.x,0,z.z),M.ry(z.yaw)),c=z.hat===2?[1,.82,.2]:HCOL[z.c%HCOL.length];
        m.box(b,-.36,2.02,-.36,.36,2.08,.36,c);m.box(b,-.24,2.08,-.24,.24,2.5,.24,c);m.box(b,-.25,2.12,-.25,.25,2.2,.25,z.hat===2?[.9,.3,.2]:[.85,.8,.3]);}}
      ctx.pl.forEach((p,i)=>{const q=ctx.isBot(i)?ctx.s.p[i]:(i===ctx.me?null:ctx.pos(i));
        if(ctx.isBot(i))PT.drawBot(m,i,q.x,0,q.z,q.yaw,{walk:q.w,hat:null});
        if(!q)return;const n=Math.min(8,ctx.s.sc[i]||0);for(let k=0;k<n;k++){const y=2.05+k*.16;m.box(null,q.x-.3,y,q.z-.3,q.x+.3,y+.04,q.z+.3,HCOL[k%HCOL.length]);m.box(null,q.x-.2,y+.04,q.z-.2,q.x+.2,y+.16,q.z+.2,HCOL[k%HCOL.length]);}});}
  });

  /* ============================================================
     3  Wackelbrücke: über die Brücke laufen. Zombies wackeln von unten an den Brettern.
     Brett wackelt (Warnung), kippt weg, kommt wieder. Wer fällt, startet vorn neu.
     ============================================================ */
  const BR={T:45,x0:58,x1:70,lanes:4,z0:15,z1:33,seg:6,h:1,shake:.85,tip:1.7,rest:.5,every:.26,busy:12};
  const BRW=(BR.x1-BR.x0)/BR.lanes,BRL=(BR.z1-BR.z0)/BR.seg;
  const tileAt=(x,z)=>{if(x<BR.x0||x>=BR.x1||z<BR.z0||z>=BR.z1)return -1;return Math.floor((x-BR.x0)/BRW)+BR.lanes*Math.floor((z-BR.z0)/BRL);};
  const laneX=l=>BR.x0+BRW*(l+.5);
  function brGround(x,z,y){
    const ctx=PT.ctx;if(!ctx||ctx.id!=='bruecke'||PT.phase==='res')return -Infinity;
    if(x<BR.x0-.3||x>BR.x1+.3)return -Infinity;let h=-Infinity;
    if(z>=BR.z1&&z<35.3)h=BR.h;else if(z>=35.3&&z<37.6)h=.5;else if(z<BR.z0&&z>=12)h=BR.h;
    else{const k=tileAt(clamp(x,BR.x0,BR.x1-.01),z);if(k>=0&&(ctx.s.t?ctx.s.t[k]:0)!==2)h=BR.h;}
    return y>=h-.6?h:-Infinity;
  }
  if(G.GROUNDX)G.GROUNDX.push(brGround);
  PT.add({id:'bruecke',nr:3,name:'Wackelbrücke',col:'#c99a5b',time:BR.T,area:{x0:BR.x0-.2,z0:12.5,x1:BR.x1+.2,z1:37.5},
    short:'Über die wackelige Brücke',desc:'Lauf über die Brücke ans andere Ende. Zombies wackeln von unten an den Brettern. Wackelt ein Brett, kippt es gleich weg. Wer in den Schleim fällt, fängt vorn wieder an.',
    pc:'Laufen mit W A S D, springen mit der Leertaste.',touch:'Laufen mit dem Steuerkreuz, springen mit „Sprung“.',
    fmt:v=>v>=2000?'im Ziel nach '+((2000+600-v)/10).toFixed(1)+' s':Math.round(v/20*10)/10+' m weit',
    chip(v){return v>=2000?'Ziel':Math.round(v/20)+' m';},
    startPos(ctx,i){return{x:laneX(i%4),z:34.3,y:BR.h,yaw:0};},
    start(ctx){ctx.s.t=new Array(BR.lanes*BR.seg).fill(0);ctx.H={tt:new Array(BR.lanes*BR.seg).fill(0),next:1.2};
      ctx.s.p=ctx.pl.map((p,i)=>({x:laneX(i%4),z:34.3,y:BR.h,yaw:0,w:0}));ctx.s.best=ctx.pl.map(()=>BR.z1);ctx.s.fin=ctx.pl.map(()=>0);ctx.s.f=ctx.pl.map(()=>0);
      ctx.B=ctx.pl.map(()=>({fall:0,wait:0,lane:-1}));},
    view(ctx){},
    input(ctx,i,a){if(a==='fall'){ctx.s.f[i]++;}},
    update(ctx,dt){
      const s=ctx.s,H=ctx.H;
      H.next-=dt;if(H.next<=0){H.next=BR.every*(1-.35*ctx.t/BR.T);const free=[];s.t.forEach((v,k)=>{if(v===0&&H.tt[k]<=0)free.push(k);});
        const busy=s.t.filter(v=>v).length;if(free.length&&busy<BR.busy){const k=pick(free);s.t[k]=1;H.tt[k]=BR.shake;}}
      s.t.forEach((v,k)=>{if(H.tt[k]>0){H.tt[k]-=dt;if(H.tt[k]<=0){if(v===1){s.t[k]=2;H.tt[k]=BR.tip;}else if(v===2){s.t[k]=0;H.tt[k]=-BR.rest;}}}else if(H.tt[k]<0)H.tt[k]=Math.min(0,H.tt[k]+dt);});
      ctx.pl.forEach((p,i)=>{
        if(ctx.isBot(i)){const b=ctx.s.p[i],B=ctx.B[i];
          if(s.fin[i]){b.w=0;return;}
          if(B.fall>0){B.fall-=dt*(.7+.3*ctx.skill(i));   /* Vorschlag: schwache Bots brauchen nach dem Fallen länger */b.y=Math.max(-.2,b.y-dt*6);if(B.fall<=0){b.x=laneX(i%4);b.z=34.3;b.y=BR.h;s.f[i]++;}return;}
          const k=tileAt(b.x,b.z);if(k>=0&&s.t[k]===2){B.fall=.7;G.noise&&0;ctx.fx({k:'splash',x:b.x,z:b.z});return;}
          const sk=ctx.skill(i),ahead=tileAt(b.x,b.z-1.3),cur=k;
          const danger=t=>t>=0&&s.t[t]>0;
          if(B.wait>0){B.wait-=dt;b.w=0;return;}
          if(danger(ahead)&&ahead!==cur&&Math.random()<.1+.85*sk){   /* Feinschliff (Vorschlag): schwache Bots sehen Wackel-Bretter seltener (vorher .25+.6*sk) */const l=Math.floor((b.x-BR.x0)/BRW),alt=[l-1,l+1].filter(q=>q>=0&&q<BR.lanes&&!danger(tileAt(laneX(q),b.z-1.3))&&!danger(tileAt(laneX(q),b.z)));
            if(alt.length&&Math.random()<.6)B.lane=pick(alt);else{B.wait=rnd(.3,.7);return;}}
          if(cur>=0&&s.t[cur]===1&&Math.random()<.8*sk){PT.moveTo(b,b.x,b.z-3,3.6,dt);return;}
          const tx=B.lane>=0?laneX(B.lane):b.x;PT.moveTo(b,tx,b.z-2,1.25+2*sk,dt);   /* Vorschlag 5.12.: Tempo 1,25 + 2 × Stärke (leicht 1,55, schwer 2,95; vorher 1,6 + 1,6 × Stärke) */b.yaw=0;b.y=BR.h;
          if(B.lane>=0&&Math.abs(b.x-laneX(B.lane))<.1)B.lane=-1;}
        else{const q=ctx.pos(i);if(!q||s.fin[i])return;
          if(i!==ctx.me&&q.y<.35&&q.z>BR.z0&&q.z<BR.z1){ctx.fx({k:'tp',i,x:laneX(i%4),z:34.3,y:BR.h,yaw:0});ctx.fx({k:'splash',x:q.x,z:q.z});}}
        const q=ctx.pos(i);if(!q)return;
        if(q.y>.7&&q.z<s.best[i])s.best[i]=Math.max(BR.z0-1,q.z);
        if(!s.fin[i]&&q.z<BR.z0-.3&&q.y>.7){s.fin[i]=+ctx.t.toFixed(2);ctx.fx({k:'fin',i});}
        s.sc[i]=s.fin[i]?2600-Math.round(s.fin[i]*10):Math.round((BR.z1-s.best[i])*20);});
      if(s.fin.every(v=>v>0))ctx.finish();},
    local(ctx,dt){if(ctx.me<0||PT.auto)return;
      if(P.y<.35&&P.z>BR.z0&&P.z<BR.z1&&!ctx.s.fin[ctx.me]){G.puff(P.x,.3,P.z,[.4,.85,.3],14);G.noise(.2,.12,500);P.x=laneX(ctx.me%4);P.z=34.3;P.y=BR.h;P.vy=0;P.kx=P.kz=0;P.yaw=0;ctx.act('fall');G.toast('Platsch! Noch mal von vorn.');}},
    onEv(ctx,ev){if(ev.k==='splash'){G.puff(ev.x,.3,ev.z,[.4,.85,.3],14);G.noise(.2,.1,500);}else if(ev.k==='fin'){G.beep(988,.15,'triangle',.05);G.floatText(64,2.5,13.5,ctx.pl[ev.i].name+' ist drüben!','gain');}},
    render(ctx,m){
      const s=ctx.s,t=G.time;
      m.box(null,BR.x0-.6,.02,BR.z0,BR.x1+.6,.07,BR.z1,[.35,.78,.28],.95);
      for(let k=0;k<4;k++)m.box(null,BR.x0-.6+(k*3.1+t*.6)%13.2,.07,BR.z0+((k*7)%18),BR.x0-.1+(k*3.1+t*.6)%13.2,.1,BR.z0+((k*7)%18)+.5,[.5,.95,.35]);
      m.box(null,BR.x0,0,BR.z1,BR.x1,BR.h,35.3,[.55,.38,.2]);m.box(null,BR.x0,0,35.3,BR.x1,.5,37.6,[.55,.38,.2]);m.box(null,BR.x0,0,12,BR.x1,BR.h,BR.z0,[.55,.38,.2]);
      m.box(null,63.8,BR.h,12.3,64.2,3.2,12.7,[.4,.3,.2]);m.box(null,64.2,2.5,12.4,65.6,3.2,12.6,[.95,.3,.3]);
      for(const x of[BR.x0-.12,BR.x1+.12])for(let z=BR.z0;z<=BR.z1;z+=BRL){m.box(null,x-.08,0,z-.08,x+.08,BR.h+.9,z+.08,[.45,.3,.16]);}
      for(const x of[BR.x0-.12,BR.x1+.12])m.box(null,x-.04,BR.h+.75,BR.z0,x+.04,BR.h+.85,BR.z1,[.85,.75,.45]);
      for(let k=0;k<s.t.length;k++){const l=k%BR.lanes,g=Math.floor(k/BR.lanes),x0=BR.x0+l*BRW,z0=BR.z0+g*BRL,v=s.t[k];
        const cx=x0+BRW/2,cz=z0+BRL/2;let B=M.tr(cx,0,cz);
        if(v===1)B=M.mul(B,M.tr(Math.sin(t*40+k)*.06,0,0));
        if(v===2)B=M.mul(M.tr(cx,BR.h,cz),M.mul(M.rz(1.25*(l%2?1:-1)),M.tr(0,-BR.h,0)));
        const c=(l+g)%2?[.78,.58,.33]:[.7,.5,.28];m.box(B,-BRW/2+.06,BR.h-.15,-BRL/2+.05,BRW/2-.06,BR.h,BRL/2-.05,v===1?[.9,.55,.3]:c);
        if(v>0){for(const dx of[-.5,.5]){const hb=M.mul(M.tr(cx+dx,0,cz),M.rx(Math.sin(t*12+dx)*.3));m.box(hb,-.1,0,-.1,.1,BR.h-.15,.1,[.46,.72,.38]);m.box(hb,-.16,BR.h-.35,-.16,.16,BR.h-.15,.16,[.4,.66,.32]);}}}
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const b=s.p[i];PT.drawBot(m,i,b.x,b.y,b.z,PI*0+b.yaw,{walk:b.w});});}
  });

  /* ============================================================
     4  Hirn-Memory: Karten aufdecken, gleiche Zombie-Paare finden. Wer ein Paar findet, darf noch einmal.
     Karten wie beim Merk-Spiel im Lager (mods/minispiele.js).
     ============================================================ */
  const MEMO={T:90,turn:8,show:1.1,ok:.6,botT:.85};
  const CARDS0=[['Normalo','#58b368'],['Neid','#e0d23a'],['Mannfred','#e0623a'],['Geist','#c8d8ff'],['Riese','#9c6ad8'],['Boss','#d8344a'],['Kevin','#5ab4f0'],['Drache','#3ad0a0']];
  const cards=()=>{try{const c=SH.minispiele&&SH.minispiele.CARDS;if(c&&c.length>=8)return c;}catch(e){}return CARDS0;};
  PT.add({id:'memory',nr:4,name:'Hirn-Memory',col:'#9c6ad8',ui:true,time:MEMO.T,
    short:'Gleiche Zombie-Paare finden',desc:'Deckt der Reihe nach zwei Karten auf. Sind es zwei gleiche Zombies, bekommst du das Paar und darfst noch einmal.',
    pc:'Klicke auf zwei Karten, wenn du dran bist.',touch:'Tippe auf zwei Karten, wenn du dran bist.',
    fmt:v=>v+(v===1?' Paar':' Paare'),
    start(ctx){const d=[];for(let i=0;i<8;i++)d.push(i,i);ctx.st.d=shuffle(d);ctx.s.up=[];ctx.s.ok=new Array(16).fill(-1);ctx.s.cur=Math.floor(Math.random()*ctx.pl.length);ctx.s.tt=MEMO.turn;
      ctx.H={wait:0,seen:{},bt:MEMO.botT,plan:null};},
    flip(ctx,i,k){const s=ctx.s,H=ctx.H;if(i!==s.cur||H.wait>0||s.up.length>=2||!(k>=0&&k<16)||s.ok[k]>=0||s.up.includes(k))return false;
      s.up.push(k);H.seen[k]=ctx.st.d[k];s.tt=MEMO.turn;
      if(s.up.length===2){const[a,b]=s.up;if(ctx.st.d[a]===ctx.st.d[b]){s.ok[a]=s.ok[b]=i;s.sc[i]++;H.wait=MEMO.ok;H.match=true;ctx.fx({k:'pair',i});}else{H.wait=MEMO.show;H.match=false;ctx.fx({k:'miss'});}}
      return true;},
    input(ctx,i,a,v){if(a==='f')this.flip(ctx,i,+v);},
    update(ctx,dt){const s=ctx.s,H=ctx.H;
      if(H.wait>0){H.wait-=dt;if(H.wait<=0){s.up=[];if(!H.match)s.cur=(s.cur+1)%ctx.pl.length;s.tt=MEMO.turn;H.plan=null;if(s.ok.every(v=>v>=0))ctx.finish();}return;}
      const i=s.cur;
      if(ctx.isBot(i)){H.bt-=dt;if(H.bt>0)return;H.bt=MEMO.botT*rnd(.7,1.3);
        const rec=.15+.8*ctx.skill(i),   /* Feinschliff (Vorschlag): Gedächtnis der Bots 0,15 + 0,8 × Stärke (vorher 0,35 + 0,6 × Stärke) */known=k=>H.seen[k]!=null&&Math.random()<rec,free=[];for(let k=0;k<16;k++)if(s.ok[k]<0&&!s.up.includes(k))free.push(k);
        if(!free.length)return;
        if(!s.up.length){const kn=free.filter(k=>H.seen[k]!=null);let pair=null;for(const a of kn)for(const b of kn)if(a<b&&H.seen[a]===H.seen[b]&&Math.random()<rec){pair=[a,b];break;}
          const un=free.filter(k=>H.seen[k]==null);H.plan=pair;this.flip(ctx,i,pair?pair[0]:pick(un.length?un:free));}
        else{const a=s.up[0],want=ctx.st.d[a];let k=-1;if(H.plan&&H.plan[0]===a)k=H.plan[1];
          if(k<0){const m=free.filter(q=>H.seen[q]===want&&known(q));if(m.length)k=m[0];}
          if(k<0){const un=free.filter(q=>H.seen[q]==null);k=pick(un.length?un:free);}this.flip(ctx,i,k);}
        return;}
      s.tt-=dt;if(s.tt<=0){const free=[];for(let k=0;k<16;k++)if(s.ok[k]<0&&!s.up.includes(k))free.push(k);if(free.length)this.flip(ctx,i,pick(free));}},
    onEv(ctx,ev){if(ev.k==='pair')G.beep(990,.12,'triangle',.05);else G.beep(300,.1,'triangle',.03);},
    local(ctx){const s=ctx.s,C=cards(),d=ctx.st.d||[];if(!s.ok)return;
      const my=s.cur===ctx.me,cur=ctx.pl[s.cur];
      let h='<div class="ptMemo"><div class="mi">'+(my?'<b>Du bist dran!</b> Noch '+Math.max(0,Math.ceil(s.tt))+' s':'Am Zug: <b style="color:'+PT.PCOL[s.cur%4]+'">'+esc(cur?cur.name:'')+'</b>')+'</div><div class="mg">';
      for(let k=0;k<16;k++){const up=s.up.includes(k)||s.ok[k]>=0,c=C[d[k]]||['?','#888'],o=s.ok[k];
        h+='<button type="button" data-pa="f:'+k+'" class="mc'+(up?' up':'')+(o>=0?' ok':'')+'"'+(up?' style="background:'+c[1]+(o>=0?';border-color:'+PT.PCOL[o%4]:'')+'"':'')+'>'+(up?esc(c[0]):'?')+'</button>';}
      ctx.ui(h+'</div></div>');}
  });

  /* ============================================================
     5  Kürbis-Kegeln: Jeder hat eine Bahn. Der Pfeil schwingt hin und her, im richtigen Moment rollen. 3 Würfe.
     Kegel und Kürbis zeichnet mods/minispiele.js, wenn es da ist (gleiches Aussehen wie die Kegelbahn im Lager).
     ============================================================ */
  /* Feinschliff (Vorschlag): Pfeil schwingt weniger weit und langsamer (vorher ang .36, swing 2.3). Wer an die Bande rollt, landet in der Rinne (0 Kegel). So zählt gutes Zielen */
  const KG={T:50,lanes:[55,61,67,73],z0:30.5,pin:23.6,throws:3,speed:7,ang:.2,swing:1.9,idle:9,
    pins:[[0,0],[-.27,-.5],[.27,-.5],[-.54,-1],[0,-1],[.54,-1]]};
  const newPins=lx=>KG.pins.map(q=>({x:lx+q[0],z:KG.pin+q[1],d:0,tl:0,yaw:0}));
  let aimT=0;
  function drawPin(m,p){const ms=SH.minispiele;if(ms&&ms.drawPin)return ms.drawPin(m,{x:p.x,z:p.z,yaw:p.yaw||0,tilt:p.tl});PT.drawZ(m,p.x,0,p.z,0,{s:.35});}
  function drawBall(m,x,z){const ms=SH.minispiele;if(ms&&ms.drawBall)return ms.drawBall(m,x,z);m.box(null,x-.26,0,z-.26,x+.26,.52,z+.26,[.85,.32,.18]);}
  PT.add({id:'kegeln',nr:5,name:'Kürbis-Kegeln',col:'#e0623a',ui:true,time:KG.T,drawBots:true,
    get spots(){return KG.lanes.map(x=>({x:x+1.75,z:KG.z0+.5,yaw:0}));},
    cam(ctx){const l=ctx.me>=0?KG.lanes[ctx.me%4]:64;return ctx.me>=0?{x:l+.3,y:4.2,z:KG.z0+6.5,yaw:0,pitch:-.5}:{x:64,y:9,z:40,yaw:0,pitch:-.45};},
    short:'Kürbis auf die Zombie-Kegel',desc:'Jeder hat eine eigene Bahn. Der Pfeil wackelt hin und her. Roll den Kürbis im richtigen Moment, damit möglichst viele Zombie-Kegel umfallen. Drei Würfe.',
    pc:'Leertaste, Enter oder der Knopf „Rollen“.',touch:'Tippe auf „Rollen“.',
    keys:{Space:'roll',Enter:'roll',ArrowUp:'roll',KeyW:'roll'},
    fmt:v=>v+' Kegel',
    start(ctx){ctx.s.L=ctx.pl.map((p,i)=>{const lx=KG.lanes[i%4];return{b:{x:lx,z:KG.z0,vx:0,vz:0,r:0},p:newPins(lx),n:0,set:0};});
      ctx.B=ctx.pl.map(()=>({t:rnd(1.2,2.6),idle:0}));ctx.s.strike=ctx.pl.map(()=>0);},
    localAct(ctx,a){if(a!=='roll')return false;if(ctx.me<0||PT.auto)return true;ctx.act('go',+(Math.sin(aimT*KG.swing)*KG.ang).toFixed(3));return true;},
    roll(ctx,i,ang){const L=ctx.s.L[i];if(!L||L.b.r||L.set>0||L.n>=KG.throws)return false;ang=clamp(+ang||0,-KG.ang,KG.ang);
      L.b.vx=Math.sin(ang)*KG.speed;L.b.vz=-Math.cos(ang)*KG.speed;L.b.r=1;L.n++;ctx.B[i].idle=0;ctx.fx({k:'roll',i});return true;},
    input(ctx,i,a,v){if(a==='go')this.roll(ctx,i,v);},
    update(ctx,dt){const R=.26,PR=.2;let all=true;
      ctx.s.L.forEach((L,i)=>{const lx=KG.lanes[i%4],x0=lx-1,x1=lx+1,b=L.b;
        if(L.n<KG.throws||b.r||L.set>0)all=false;
        if(!b.r&&L.set<=0&&L.n<KG.throws){const B=ctx.B[i];
          if(ctx.isBot(i)){B.t-=dt;if(B.t<=0){B.t=rnd(1.3,2.8);this.roll(ctx,i,rnd(-1,1)*.21*(1.2-ctx.skill(i)));   /* Feinschliff (Vorschlag): Streuung der Bots .21*(1.2-Stärke) (vorher .32*(1.15-Stärke)) */}}
          else{B.idle+=dt;if(B.idle>KG.idle)this.roll(ctx,i,rnd(-.2,.2));}}
        if(b.r){b.x+=b.vx*dt;b.z+=b.vz*dt;const f=Math.exp(-.2*dt);b.vx*=f;b.vz*=f;
          if(b.x<x0+R||b.x>x1-R){if(!b.gut&&b.z>KG.pin+.75){b.gut=1;b.vx=0;ctx.fx({k:'gut',i});}b.x=clamp(b.x,x0+R,x1-R);b.vx=b.x<=x0+R?Math.abs(b.vx)*.3:-Math.abs(b.vx)*.3;if(b.gut)b.vx=0;}
          if(!b.gut)for(const p of L.p){const d=hyp(p.x-b.x,p.z-b.z);if(d<R+PR&&d>1e-4){const nx=(p.x-b.x)/d,nz=(p.z-b.z)/d,sp=hyp(b.vx,b.vz);if(!p.d){p.d=1;ctx.fx({k:'pin',x:p.x,z:p.z});}
            p.vx=(p.vx||0)+nx*sp*.75+b.vx*.25;p.vz=(p.vz||0)+nz*sp*.75+b.vz*.25;b.vx*=.86;b.vz*=.86;p.x=b.x+nx*(R+PR);p.z=b.z+nz*(R+PR);}}
          if(b.z<KG.pin-1.6||hyp(b.vx,b.vz)<.3){b.r=0;L.set=1.3;b.vx=b.vz=0;}}
        for(const p of L.p){if(!p.d)continue;p.tl=Math.min(1.45,p.tl+dt*7);p.x+=(p.vx||0)*dt;p.z+=(p.vz||0)*dt;const f=Math.exp(-2.4*dt);p.vx=(p.vx||0)*f;p.vz=(p.vz||0)*f;
          p.x=clamp(p.x,x0+.15,x1-.15);p.z=clamp(p.z,KG.pin-1.9,KG.z0);if(hyp(p.vx,p.vz)>.4)p.yaw=Math.atan2(p.vx,p.vz);
          for(const q of L.p){if(q===p||q.d)continue;if(hyp(q.x-p.x,q.z-p.z)<PR*2.2&&hyp(p.vx,p.vz)>.35){q.d=1;q.vx=p.vx*.7;q.vz=p.vz*.7;}}}
        if(L.set>0){L.set-=dt;if(L.set<=0){const n=L.p.filter(p=>p.d).length;ctx.s.sc[i]+=n;if(n===6){ctx.s.strike[i]++;ctx.fx({k:'strike',i});}
          L.p=newPins(lx);L.b={x:lx,z:KG.z0,vx:0,vz:0,r:0};}}});
      if(all)ctx.finish();},
    onEv(ctx,ev){if(ev.k==='pin'){G.noise(.1,.12,1400);G.beep(300+Math.random()*200,.05,'square',.02);}else if(ev.k==='roll'){if(ev.i===ctx.me)G.noise(.25,.1,300);}else if(ev.k==='gut'){if(ev.i===ctx.me){G.floatText(KG.lanes[ev.i%4],1.2,KG.pin+3,'Rinne!','dmg');G.beep(180,.2,'triangle',.04,-40);}}else if(ev.k==='strike'){G.floatText(KG.lanes[ev.i%4],1.6,KG.pin,'Alle sechs!','gain');G.beep(880,.12,'triangle',.05);}},
    local(ctx,dt){aimT+=dt;const L=ctx.me>=0&&ctx.s.L?ctx.s.L[ctx.me]:null;
      const can=L&&!L.b.r&&L.set<=0&&L.n<KG.throws;
      const h='<div class="ptKeg">'+(ctx.me<0?'<div class="mi">Zuschauen</div>':'<div class="mi">Wurf '+(L?Math.min(KG.throws,L.n+(can?1:0)):0)+' von '+KG.throws+' · Kegel <b>'+(ctx.s.sc[ctx.me]||0)+'</b></div>'+
        '<button type="button" class="go" data-pa="roll"'+(can?'':' disabled')+'>'+(L&&L.n>=KG.throws&&!L.b.r&&L.set<=0?'Fertig!':'Rollen')+'</button>')+'</div>';ctx.ui(h);},
    render(ctx,m){
      KG.lanes.forEach((lx,i)=>{if(i>=ctx.pl.length)return;const x0=lx-1,x1=lx+1;
        m.box(null,x0,0,KG.pin-2,x1,.05,KG.z0+1,[.79,.6,.36]);for(let x=x0+.25;x<x1-.1;x+=.5)m.box(null,x,.05,KG.pin-2,x+.02,.055,KG.z0+1,[.72,.54,.3]);
        m.box(null,x0-.12,0,KG.pin-2,x0,.2,KG.z0+1,PT.PRGB[i%4]);m.box(null,x1,0,KG.pin-2,x1+.12,.2,KG.z0+1,PT.PRGB[i%4]);m.box(null,x0-.12,0,KG.pin-2.12,x1+.12,.6,KG.pin-2,[.42,.27,.15]);
        const L=ctx.s.L&&ctx.s.L[i];if(!L)return;for(const p of L.p)drawPin(m,p);drawBall(m,L.b.x,L.b.z);
        if(ctx.isBot(i)){const sp={x:lx+1.75,z:KG.z0+.5},sw=L.b.r?-2.2:-.3;PT.drawBot(m,i,sp.x,0,sp.z,0,{la:-.3,ra:sw});}
        if(i===ctx.me&&!L.b.r&&L.set<=0&&L.n<KG.throws){const a=Math.sin(aimT*KG.swing)*KG.ang;for(let k=1;k<9;k++){const d=k*.42,x=L.b.x+Math.sin(a)*d,z=L.b.z-Math.cos(a)*d;m.box(null,x-.07,.06,z-.07,x+.07,.09,z+.07,Math.abs(a)<=.12?(k===8?[.2,.9,.3]:[.6,1,.5]):(k===8?[1,.3,.2]:[1,.6,.4]));   /* grün: trifft, rot: Rinne */}}});}
  });

  /* ============================================================
     6  Heiße Kartoffel: Ein Zombie-Ei geht im Kreis herum. Wer es beim Knall hält, scheidet aus.
     ============================================================ */
  const HP={T:75,boom:[5,9],fly:.55,lock:.5,pause:1.4,cx:64,cz:22,r:3.6,safe:.9};   /* safe (Feinschliff, Vorschlag): so lange nach der Fang-Sperre knallt das Ei nie. Wer schnell wirft, ist sicher */
  const HSP=[[HP.cx-HP.r,HP.cz],[HP.cx,HP.cz-HP.r],[HP.cx+HP.r,HP.cz],[HP.cx,HP.cz+HP.r]].map(q=>({x:q[0],z:q[1],yaw:Math.atan2(HP.cx-q[0],HP.cz-q[1])}));
  PT.add({id:'kartoffel',nr:6,name:'Heiße Kartoffel',col:'#f4c430',ui:true,time:HP.T,drawBots:true,spots:HSP,
    cam:{x:HP.cx,y:7.6,z:HP.cz+9.5,yaw:0,pitch:-.62},
    short:'Zombie-Ei schnell weitergeben',desc:'Ein Zombie-Ei wandert im Kreis. Gleich knallt es! Wer das Ei hält, wenn es knallt, scheidet aus. Wirf es schnell weiter. Wer übrig bleibt, gewinnt.',
    pc:'Wenn du das Ei hast: Knopf mit dem Namen klicken oder Taste 1 bis 4. Leertaste wirft zu irgendwem.',touch:'Wenn du das Ei hast: tippe auf einen Namen.',
    keys:{Digit1:'w:0',Digit2:'w:1',Digit3:'w:2',Digit4:'w:3',Space:'w:-1',Enter:'w:-1'},
    fmt:v=>v>=10?'bis zum Schluss':v===0?'als Erster raus':'länger als '+v,
    chip(v,i,ctx){return ctx&&ctx.s.out&&ctx.s.out[i]?'raus':'';},
    start(ctx){const n=ctx.pl.length;ctx.s.out=new Array(n).fill(0);ctx.s.hold=Math.floor(Math.random()*n);ctx.s.fly=null;ctx.s.lock=HP.lock;ctx.s.tick=0;ctx.s.ord=[];
      ctx.H={boom:rnd(HP.boom[0],HP.boom[1]),age:0,pause:0,bot:rnd(.6,1.6)};},
    throwTo(ctx,i,to){const s=ctx.s;if(s.hold===i&&!s.fly&&s.lock>0&&ctx.H.pause<=0&&!ctx.isBot(i)){ctx.H.q={i,to};return false;}   /* zu früh gedrückt: Wurf merken */
      if(s.hold!==i||s.fly||s.lock>0||ctx.H.pause>0)return false;ctx.H.q=null;
      const ok=ctx.pl.map((p,k)=>k).filter(k=>k!==i&&!s.out[k]);if(!ok.length)return false;if(!ok.includes(to))to=pick(ok);
      s.fly={f:i,to,t:0};s.hold=-1;ctx.fx({k:'throw',i,to});return true;},
    input(ctx,i,a,v){if(a==='w')this.throwTo(ctx,i,+v);},
    update(ctx,dt){const s=ctx.s,H=ctx.H;
      if(H.pause>0){H.pause-=dt;if(H.pause<=0){const al=ctx.pl.map((p,k)=>k).filter(k=>!s.out[k]);s.hold=pick(al);s.lock=HP.lock;H.boom=rnd(HP.boom[0],HP.boom[1]);H.age=0;H.bot=rnd(.6,1.6);H.held=0;H.q=null;}return;}
      if(s.fly){s.fly.t+=dt/HP.fly;if(s.fly.t>=1){s.hold=s.fly.to;s.fly=null;s.lock=HP.lock;H.held=0;H.bot=.2+rnd(.5,1.5)*Math.pow(1.25-ctx.skill(s.hold),1.5);}return;}   /* Feinschliff (Vorschlag): Reaktion der Bots hängt stärker von der Stärke ab (vorher rnd(.4,1.7)*(1.35-Stärke)+.25) */
      if(s.lock>0){s.lock-=dt;if(s.lock<=0&&H.q&&H.q.i===s.hold){this.throwTo(ctx,H.q.i,H.q.to);return;}}
      H.age+=dt;H.held=(H.held||0)+dt;s.tick=+Math.min(1,H.age/H.boom).toFixed(2);
      if(H.age>=H.boom&&s.hold>=0&&H.held>=HP.lock+HP.safe){const h=s.hold;s.out[h]=1;s.ord.push(h);ctx.fx({k:'boom',i:h});s.hold=-1;s.tick=0;
        if(s.out.filter(v=>!v).length<=1){ctx.finish();return;}H.pause=HP.pause;return;}
      if(s.hold>=0&&ctx.isBot(s.hold)&&s.lock<=0){H.bot-=dt;if(H.bot<=0)this.throwTo(ctx,s.hold,-1);}},
    end(ctx){const s=ctx.s,n=ctx.pl.length;return ctx.pl.map((p,i)=>s.out[i]?s.ord.indexOf(i):10+0*n);},
    onEv(ctx,ev){if(ev.k==='boom'){const sp=HSP[ev.i%4];G.puff(sp.x,1.6,sp.z,[.5,.9,.35],34);G.puff(sp.x,1.6,sp.z,[1,.9,.4],18);G.noise(.5,.25,900);G.beep(90,.4,'sawtooth',.06,-40);
        G.banner(ev.i===ctx.me?'Knall! Du bist raus.':'Knall! '+ctx.pl[ev.i].name+' ist raus.');}
      else if(ev.k==='throw')G.beep(620,.06,'triangle',.04);},
    local(ctx,dt){const s=ctx.s;if(!s.out)return;
      ctx._tk=(ctx._tk||0)-dt;if(s.hold>=0&&!s.fly&&ctx._tk<=0){ctx._tk=.6-.45*(s.tick||0);G.beep(1400,.03,'square',.02);}
      if(ctx.me>=0)P.pose=s.out[ctx.me]?{dy:-.55,la:-.2,ra:-.2,ll:-1.4,rl:-1.4}:s.hold===ctx.me?{la:-1.6,ra:-1.6}:null;
      let h='<div class="ptPot">';
      if(ctx.me>=0&&s.hold===ctx.me&&!s.fly){h+='<div class="mi"><b>'+(s.lock>0?'Du hast das Ei! Wähl, wohin es fliegt.':'Jetzt werfen! Schnell weg damit!')+'</b></div><div class="bt">';
        ctx.pl.forEach((p,k)=>{if(k===ctx.me||s.out[k])return;h+='<button type="button" data-pa="w:'+k+'" style="background:'+PT.PCOL[k%4]+';color:#111">'+(k+1)+' · '+esc(p.name)+'</button>';});h+='</div>';}
      else{const who=s.fly?ctx.pl[s.fly.to]:ctx.pl[s.hold];h+='<div class="mi">'+(ctx.me>=0&&s.out[ctx.me]?'Du bist raus. Schau zu, wer gewinnt! ':'')+(who?'<b style="color:'+PT.PCOL[(s.fly?s.fly.to:s.hold)%4]+'">'+esc(who.name)+'</b> hat das Ei.':'Gleich geht es weiter …')+'</div>';}
      ctx.ui(h+'</div>');},
    egg(ctx){const s=ctx.s;if(s.fly){const a=HSP[s.fly.f%4],b=HSP[s.fly.to%4],t=s.fly.t;return{x:a.x+(b.x-a.x)*t,y:1.7+Math.sin(t*PI)*2.2,z:a.z+(b.z-a.z)*t};}
      if(s.hold>=0){const a=HSP[s.hold%4],dx=HP.cx-a.x,dz=HP.cz-a.z,l=hyp(dx,dz)||1;return{x:a.x+dx/l*.6,y:1.75,z:a.z+dz/l*.6};}return null;},
    render(ctx,m){const s=ctx.s;if(!s.out)return;
      m.box(null,HP.cx-4.6,.03,HP.cz-4.6,HP.cx+4.6,.06,HP.cz+4.6,[.93,.82,.55]);PT.ring(m,HP.cx,HP.cz,HP.r+.6,[.9,.4,.3],.06);
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const sp=HSP[i%4],out=s.out[i],hold=s.hold===i;
        if(out)PT.drawBot(m,i,sp.x,-.55,sp.z,sp.yaw,{la:-.2,ra:-.2,walk:0,al:.55});else PT.drawBot(m,i,sp.x,0,sp.z,sp.yaw+(hold?Math.sin(G.time*20)*.15:0),{la:hold?-1.6:-.3,ra:hold?-1.6:-.3});});
      const e=this.egg(ctx);if(e){const w=(s.tick||0)*.12,j=Math.sin(G.time*50)*w,c=[.85+.15*(s.tick||0),.95-.4*(s.tick||0),.75-.4*(s.tick||0)];
        m.box(null,e.x-.2+j,e.y,e.z-.2,e.x+.2+j,e.y+.5,e.z+.2,c);m.box(null,e.x-.14+j,e.y+.5,e.z-.14,e.x+.14+j,e.y+.6,e.z+.14,c);
        m.box(null,e.x-.21+j,e.y+.2,e.z-.08,e.x-.19+j,e.y+.3,e.z+.02,[.3,.6,.25]);m.box(null,e.x+.06+j,e.y+.35,e.z-.21,e.x+.16+j,e.y+.42,e.z-.19,[.3,.6,.25]);}},
    leave(){P.pose=null;}
  });

  /* ============================================================
     7  Zombie-Zählen: Zombies laufen durchs Bild. Danach die richtige Zahl tippen. 3 Runden.
     ============================================================ */
  const ZC={show:6.5,ask:7,rev:2.6,rounds:3};
  const ZTY=['N','E','M','G'];
  const ROUND_T=ZC.show+ZC.ask+ZC.rev;
  PT.add({id:'zaehlen',nr:7,name:'Zombie-Zählen',col:'#58b368',ui:true,time:Math.ceil(ROUND_T*ZC.rounds)+1,noStage:true,
    cam:{x:64,y:9,z:38.5,yaw:0,pitch:-.55},
    short:'Wie viele Zombies waren es?',desc:'Zombies laufen über das Feld. Zähle gut mit! Danach tippst du die richtige Zahl. In der letzten Runde zählen nur die Zombies mit Hut.',
    pc:'Klicke auf die Zahl oder drück die Tasten 1 bis 6.',touch:'Tippe auf die richtige Zahl.',
    keys:{Digit1:'c:0',Digit2:'c:1',Digit3:'c:2',Digit4:'c:3',Digit5:'c:4',Digit6:'c:5'},
    fmt:v=>v+' Punkte',
    start(ctx){const R=[];
      for(let r=0;r<ZC.rounds;r++){const hatQ=r===2,n=hatQ?Math.floor(rnd(11,15)):r===0?Math.floor(rnd(5,9)):Math.floor(rnd(8,13)),z=[];let hats=0;
        for(let k=0;k<n;k++){const h=hatQ&&Math.random()<.5?1:0;hats+=h;z.push([+rnd(0,ZC.show-3.2).toFixed(2),+rnd(r===0?4.5:6,r===0?7:10).toFixed(2),+rnd(16,31).toFixed(2),Math.floor(Math.random()*4),h,Math.random()<.5?1:-1]);}
        if(hatQ&&hats<3){for(let k=0;k<3;k++)z[k][4]=1;hats=z.filter(q=>q[4]).length;}
        const ans=hatQ?hats:n,lo=Math.max(0,ans-Math.floor(Math.random()*6)),ch=[];for(let k=0;k<6;k++)ch.push(lo+k);
        R.push({q:hatQ?'hat':'all',z,ans,ch});}
      ctx.st.R=R;ctx.s.r=0;ctx.s.q='show';ctx.s.a=ctx.pl.map(()=>-1);ctx.s.at=ctx.pl.map(()=>0);ctx.s.ok=ctx.pl.map(()=>0);ctx.B=ctx.pl.map(()=>({t:rnd(1.2,4.5)}));},
    phase(ctx){const t=ctx.t,r=Math.min(ZC.rounds-1,Math.floor(t/ROUND_T)),u=t-r*ROUND_T;return{r,u,q:u<ZC.show?'show':u<ZC.show+ZC.ask?'ask':'rev',ua:u-ZC.show};},
    input(ctx,i,a,v){const s=ctx.s,ph=this.phase(ctx);if(a!=='c'||ph.q!=='ask'||s.a[i]>=0)return;const R=ctx.st.R[ph.r],k=+v;if(!(k>=0&&k<6))return;s.a[i]=R.ch[k];s.at[i]=+ph.ua.toFixed(2);},
    update(ctx,dt){const s=ctx.s,ph=this.phase(ctx),R=ctx.st.R[ph.r];
      if(ph.r!==s.r){s.r=ph.r;s.a=ctx.pl.map(()=>-1);s.at=ctx.pl.map(()=>0);s.ok=ctx.pl.map(()=>0);ctx.B=ctx.pl.map(()=>({t:rnd(1.2,4.5)}));}
      if(ph.q==='ask')ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i)||s.a[i]>=0)return;if(ph.ua<ctx.B[i].t)return;const sk=ctx.skill(i);let g=R.ans;
        if(Math.random()>.3+.62*sk)g+=pick([-2,-1,-1,1,1,2]);if(!R.ch.includes(g))g=R.ans;const k=R.ch.indexOf(g);this.input(ctx,i,'c',k);});
      if(ph.q==='rev'&&s.q!=='rev'){ctx.pl.forEach((p,i)=>{const d=Math.abs(s.a[i]-R.ans);const pts=s.a[i]<0?0:d===0?3+(s.at[i]<2.5?1:0):d===1?1:0;s.ok[i]=pts;s.sc[i]+=pts;});ctx.fx({k:'rev',r:ph.r});}
      s.q=ph.q;
      if(ctx.t>=ROUND_T*ZC.rounds)ctx.finish();},
    onEv(ctx,ev){if(ev.k==='rev'){const R=ctx.st.R[ev.r];G.banner('Es waren '+R.ans+'!');G.beep(784,.15,'triangle',.05);}},
    local(ctx){const ph=this.phase(ctx),R=ctx.st.R&&ctx.st.R[ph.r],s=ctx.s;if(!R)return;
      let h='<div class="ptCount"><div class="mi">Runde '+(ph.r+1)+' von '+ZC.rounds+' · ';
      if(ph.q==='show')h+='<b>'+(R.q==='hat'?'Zähle nur die Zombies mit Hut!':'Zähle alle Zombies!')+'</b></div>';
      else if(ph.q==='ask'){const mine=ctx.me>=0?s.a[ctx.me]:-2;h+='<b>'+(R.q==='hat'?'Wie viele hatten einen Hut?':'Wie viele Zombies waren es?')+'</b> '+Math.max(0,Math.ceil(ZC.ask-ph.ua))+' s</div>';
        h+='<div class="bt">'+R.ch.map((n,k)=>'<button type="button" data-pa="c:'+k+'"'+(mine>=0?' disabled':'')+(mine===n?' class="on"':'')+'>'+n+'</button>').join('')+'</div>';}
      else{h+='Richtig: <b>'+R.ans+'</b></div><div class="pls">'+ctx.pl.map((p,i)=>'<span class="chip" style="--c:'+PT.PCOL[i%4]+'"><i></i>'+esc(p.name)+': '+(s.a[i]>=0?s.a[i]:'-')+(s.ok[i]?' <b>+'+s.ok[i]+'</b>':'')+'</span>').join('')+'</div>';}
      ctx.ui(h+'</div>');},
    render(ctx,m){const ph=this.phase(ctx),R=ctx.st.R&&ctx.st.R[ph.r];if(!R)return;
      for(let x=50;x<78;x+=4)m.box(null,x,.03,23.4,x+2,.06,23.6,[1,1,1]);
      if(ph.q!=='show')return;
      for(const q of R.z){const[t0,sp,z,ty,h,dir]=q,u=ph.u-t0;if(u<0)continue;const x=dir>0?46+u*sp:82-u*sp;if(x<45||x>83)continue;
        const k=ZTY[ty],col=(G.ZCOLS&&G.ZCOLS[k])||undefined;PT.drawZ(m,x,0,z,dir>0?PI/2:-PI/2,{col,walk:u*sp*2.2,hat:h?PT.PRGB[(ty+1)%4]:null});}}
  });

  /* ================= Aussehen der Spiel-Fenster ================= */
  G.css(`
#ptOv .ptDance{background:rgba(20,14,32,.86);border:3px solid #0b0f0c;border-radius:16px;padding:8px}
#ptOv .ptDance .trk{position:relative;height:74px;border-radius:12px;background:linear-gradient(90deg,rgba(224,107,216,.25),rgba(63,143,224,.2));overflow:hidden}
#ptOv .ptDance .tgt{position:absolute;left:12%;top:50%;width:62px;height:62px;transform:translate(-50%,-50%);border:5px solid #ffd24a;border-radius:50%;box-shadow:0 0 14px #ffd24a}
#ptOv .ptDance .nt{position:absolute;top:50%;transform:translate(-50%,-50%);font:900 44px system-ui;width:56px;height:56px;display:flex;align-items:center;justify-content:center;border-radius:14px;color:#111}
#ptOv .ptDance .nt.d0{background:#e0453c}#ptOv .ptDance .nt.d1{background:#3f8fe0}#ptOv .ptDance .nt.d2{background:#f4c430}#ptOv .ptDance .nt.d3{background:#58b368}
#ptOv .ptDance .fb{position:absolute;right:12px;top:50%;transform:translateY(-50%);font:900 24px system-ui}#ptOv .ptDance .fb.ok{color:#9fe870}#ptOv .ptDance .fb.bad{color:#ff7a6a}
#ptOv .ptDance .ks{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:8px}
#ptOv .ptDance .ks button{min-height:64px;font:900 34px system-ui}
#ptOv .ptDance .ks button:nth-child(1){background:#e0453c}#ptOv .ptDance .ks button:nth-child(2){background:#3f8fe0}#ptOv .ptDance .ks button:nth-child(3){background:#c9a020}#ptOv .ptDance .ks button:nth-child(4){background:#3d9150}
#ptOv .ptMemo,#ptOv .ptKeg,#ptOv .ptPot,#ptOv .ptCount{background:rgba(20,14,32,.88);border:3px solid #0b0f0c;border-radius:16px;padding:8px;text-align:center}
#ptOv .ptMemo .mi,#ptOv .ptKeg .mi,#ptOv .ptPot .mi,#ptOv .ptCount .mi{font-size:16px;margin:2px 0 6px}
#ptOv .ptMemo .mg{display:grid;grid-template-columns:repeat(8,1fr);gap:6px}
#ptOv .ptMemo .mc{min-height:58px!important;padding:2px!important;font:800 13px system-ui!important;border:3px solid #0b0f0c!important;background:#2b4a33!important;color:#d9e8d0!important}
#ptOv .ptMemo .mc:not(.up){font-size:26px!important}#ptOv .ptMemo .mc.up{color:#111!important}#ptOv .ptMemo .mc.ok{border-width:4px!important;opacity:.8}
#ptOv .ptKeg .go{min-height:66px!important;min-width:220px;font-size:24px!important;background:#e0623a!important}
#ptOv .ptKeg .go:disabled{opacity:.45}
#ptOv .ptPot .bt,#ptOv .ptCount .bt{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
#ptOv .ptPot .bt button{min-height:62px!important;min-width:150px;font-size:18px!important}
#ptOv .ptCount .bt button{min-height:62px!important;min-width:70px;font-size:28px!important}#ptOv .ptCount .bt button.on{background:#ffd24a!important;color:#111!important}
#ptOv .ptCount .bt button:disabled:not(.on){opacity:.45}
#ptOv .ptCount .pls{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}
body.touch #ptOv .ptDance .trk{height:58px}body.touch #ptOv .ptDance .ks button{min-height:52px;font-size:28px}body.touch #ptOv .ptDance .nt{font-size:34px;width:46px;height:46px}
body.touch #ptOv .ptMemo .mc{min-height:42px!important;font-size:11px!important}body.touch #ptOv .ptMemo .mc:not(.up){font-size:20px!important}
body.touch #ptOv .ptMemo,body.touch #ptOv .ptKeg,body.touch #ptOv .ptPot,body.touch #ptOv .ptCount{padding:5px}body.touch #ptOv .ptMemo .mi{font-size:13px;margin:0 0 3px}
`);
  if(G.achDef){
    G.achDef('ptTanz','Tanzschuh','Tanze beim Zombie-Tanz ohne einen Fehler',()=>PT.data().perfectDance>=1,3);
    G.achDef('ptHut','Hutsammler','Schnapp 50 Hüte beim Hut-Klau',()=>PT.data().hats>=50,2);
  }
  try{const A=SH.album;if(A&&A.def)A.def('pty_tanz','Tanzschuh','#e06bd8',false,'Party');}catch(e){}
});
