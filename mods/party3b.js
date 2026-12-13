/* Mod „party3b“ (13.12.): Party-Spiele 40 bis 45 (Paket 3, zweiter Teil). Braucht mods/party.js (G.shared.party).
   40 Kraken-Arme, 41 Treibsand, 42 Mumien-Wickeln, 43 Raketen-Start, 44 Gold-Waage, 45 Wind-Ballon.
   Alle Zahlen sind Vorschläge. Bauplan eines Spiels: siehe MODS.md „Party-Insel“. Belohnung kommt wie immer vom Gerüst (party.js). */
MVZ.mod('party3b',function(G){
  'use strict';
  const PT=G.shared.party;if(!PT)return;
  const {P,M}=G,SH=G.shared,hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd,PI=Math.PI;
  const FC=PT.FC;
  const pick=a=>a[Math.floor(Math.random()*a.length)];
  const wrapA=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const facing=(x,z,tx,tz)=>Math.atan2(tx-x,-(tz-z));    // Spieler-Blick (P.yaw): vorwärts ist (sin, -cos)
  const zyaw=(x,z,tx,tz)=>Math.atan2(tx-x,tz-z);         // Figuren-Blick (Modell schaut nach +z)
  const data=()=>PT.data();
  const give=id=>{try{SH.album&&SH.album.give(id);}catch(e){}};
  const PRGB=PT.PRGB;
  function remotePose(ctx,fn){try{ctx.pl.forEach((p,i)=>{if(p.bot||i===ctx.me)return;const r=G.NET.remotes.find(x=>x.id===p.id);if(!r)return;const q=fn(i);r.pose=q?Object.assign({},q):null;r._ptPose=true;});}catch(e){}}
  /* Fenster mit festen Knöpfen: frame (HTML mit data-k="name") wird nur neu gebaut, wenn er sich ändert. parts füllt die Stellen mit data-k. */
  function panel(ctx,frame,parts){if(ctx._frame!==frame||!ctx.el||!ctx.el.firstChild){ctx._frame=frame;ctx._parts={};ctx.ui(frame);}const el=ctx.el;if(!el)return;
    for(const k in parts){if(ctx._parts[k]===parts[k])continue;ctx._parts[k]=parts[k];const e=el.querySelector('[data-k="'+k+'"]');if(e)e.innerHTML=parts[k];}}
  const bar=(v,n)=>{const k=clamp(Math.round(v*n),0,n);return'■'.repeat(k)+'□'.repeat(n-k);};
  const DUCK={la:-1.5,ra:-1.5,dy:-.45,ll:.7,rl:.7};
  const DIZZY={la:-2.8,ra:-2.8};

  /* ============================================================
     40  Kraken-Arme: in der Mitte sitzt eine Riesen-Krake. Ihre Arme drehen sich über das runde Feld.
     Lila Arme liegen unten: drüber springen. Rote Arme sind oben: ducken. Getroffen = kurz starr und ein Punkt weg.
     Die Arme werden schneller, es kommen Arme dazu, und zweimal dreht die Krake um.
     Jedes Gerät prüft seinen eigenen Spieler (wie beim Zombie-Tanz), der Gastgeber die Bots.
     ============================================================ */
  const KR={T:60,R:10.2,r0:2.7,w0:.72,wk:.011,rev:[24,44],warn:1.6,stun:1,inv:1.3,duck:.65,dcd:.25,pen:1,
    arms:[[0,0,0],[PI,1,0],[PI/2,1,14],[PI*1.5,0,32]]};   // [Winkel am Anfang, 0 unten / 1 oben, ab Sekunde]
  const krW=t=>KR.w0*t+KR.wk*t*t/2;
  function krPhi(t){let ph=0,a=0,sg=1;for(const r of KR.rev){if(t<=r)break;ph+=sg*(krW(r)-krW(a));a=r;sg=-sg;}return ph+sg*(krW(t)-krW(a));}
  const krSign=t=>{let sg=1;for(const r of KR.rev)if(t>r)sg=-sg;return sg;};
  const krAng=(j,t)=>KR.arms[j][0]+krPhi(t);
  const krOn=(j,t)=>t>=KR.arms[j][2];
  /* Zeit, bis Arm j über den Winkel th kommt (in Drehrichtung) */
  function krTtc(j,th,t){const sg=krSign(t),d=wrapA((th-krAng(j,t))*sg);const dd=d<0?d+2*PI:d;return dd/(KR.w0+KR.wk*t);}
  let KL=null;   // lokaler Stand {dk, dcd, inv, prev:[], msg}
  PT.add({id:'kraken',nr:40,name:'Kraken-Arme',col:'#9b59d0',time:KR.T,actName:'Ducken',
    area:{x0:FC.x-KR.R,z0:FC.z-KR.R,x1:FC.x+KR.R,z1:FC.z+KR.R},
    sight:{mode:'top',bounds:{x0:FC.x-KR.R-.6,z0:FC.z-KR.R-.6,x1:FC.x+KR.R+.6,z1:FC.z+KR.R+.6}},
    goal:'Spring über die lila Arme und duck dich unter den roten.',
    short:'Über Krakenarme springen und ducken',desc:'In der Mitte sitzt eine Riesen-Krake. Ihre Arme drehen sich über das Feld. Lila Arme liegen unten: spring drüber! Rote Arme sind oben: duck dich! Jeder geschaffte Arm bringt einen Punkt. Wer getroffen wird, ist kurz starr und verliert einen Punkt. Die Krake wird immer schneller und dreht manchmal um.',
    pc:'Laufen mit W A S D. Springen mit der Leertaste. Ducken mit E oder Klick.',touch:'Laufen mit dem Steuerkreuz. Springen mit „Sprung“, ducken mit „Schlag“.',
    fmt(v,i,ctx){return ctx&&ctx.s.ok?v+' Punkte ('+ctx.s.ok[i]+' geschafft, '+ctx.s.ht[i]+'× getroffen)':v+' Punkte';},
    startPos(ctx,i){const a=PI/2+(i-1.5)*.55,x=FC.x+Math.cos(a)*7,z=FC.z+Math.sin(a)*7;return{x,z,yaw:facing(x,z,FC.x,FC.z)};},
    start(ctx){const n=ctx.pl.length;ctx.s.p=ctx.pl.map((p,i)=>{const q=this.startPos(ctx,i);return{x:q.x,z:q.z,y:0,yaw:zyaw(q.x,q.z,FC.x,FC.z),w:0};});
      ctx.s.ok=new Array(n).fill(0);ctx.s.ht=new Array(n).fill(0);ctx.s.dk=new Array(n).fill(-9);ctx.s.hz=new Array(n).fill(-9);
      ctx.H={said:{},prev:ctx.pl.map(()=>KR.arms.map(()=>null))};
      ctx.B=ctx.pl.map(()=>({tx:FC.x,tz:FC.z+7,tt:0,j:-1,ju:0,dk:0,st:0,inv:0,plan:{}}));},
    ttc:(j,th,t)=>krTtc(j,th,t),arms:KR.arms,
    enter(){KL={dk:0,dcd:0,inv:0,prev:KR.arms.map(()=>null)};},
    leave(){KL=null;P.pose=null;},
    localAct(ctx,a){if(a!=='a')return false;if(ctx.me<0||PT.auto||!KL)return true;
      if(KL.dcd<=0&&P.root<=0){KL.dk=KR.duck;KL.dcd=KR.duck+KR.dcd;ctx.act('k',1);}return true;},
    score(ctx,i){ctx.s.sc[i]=Math.max(0,ctx.s.ok[i]-KR.pen*ctx.s.ht[i]);},
    input(ctx,i,a){const s=ctx.s;
      if(a==='k')s.dk[i]=+ctx.t.toFixed(2);
      else if(a==='o'){s.ok[i]++;this.score(ctx,i);}
      else if(a==='h'){s.ht[i]++;s.hz[i]=+ctx.t.toFixed(2);this.score(ctx,i);ctx.fx({k:'hit',i});}},
    /* Kreuzt ein Arm den Spieler? cb(j) für jeden Arm, der gerade über ihn streicht */
    cross(prev,x,z,t,cb){const dx=x-FC.x,dz=z-FC.z,r=hyp(dx,dz),th=Math.atan2(dz,dx);
      for(let j=0;j<KR.arms.length;j++){if(!krOn(j,t)){prev[j]=null;continue;}const d=wrapA(krAng(j,t)-th),o=prev[j];prev[j]=d;
        if(o==null||r<KR.r0-.4||r>KR.R+.5)continue;if(Math.abs(d)<1&&Math.abs(o)<1&&((o<0&&d>=0)||(o>0&&d<=0)))cb(j);}},
    update(ctx,dt){const s=ctx.s,t=ctx.t,H=ctx.H;
      /* Ansagen: neuer Arm, Umdrehen */
      for(let j=0;j<KR.arms.length;j++){const t0=KR.arms[j][2];if(t0>0&&t>=t0-1.2&&!H.said['a'+j]){H.said['a'+j]=1;ctx.fx({k:'arm',ty:KR.arms[j][1]});}}
      for(const r of KR.rev)if(t>=r-KR.warn&&!H.said['r'+r]){H.said['r'+r]=1;ctx.fx({k:'rev'});}
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const b=s.p[i],B=ctx.B[i],sk=ctx.skill(i);
        if(B.st>0){B.st-=dt;b.w=0;}
        else{B.tt-=dt;if(B.tt<=0||hyp(B.tx-b.x,B.tz-b.z)<.5){B.tt=rnd(1.5,3.5);const a=rnd(0,2*PI),r=rnd(4.2,8.8);B.tx=FC.x+Math.cos(a)*r;B.tz=FC.z+Math.sin(a)*r;}
          if(B.dk<=0)PT.moveTo(b,B.tx,B.tz,1.9+.8*sk,dt);}
        if(B.inv>0)B.inv-=dt;if(B.dk>0)B.dk-=dt;
        if(B.ju>0){B.ju-=dt;const u=1-B.ju/.62;b.y=+(Math.sin(clamp(u,0,1)*PI)*1.05).toFixed(2);}else b.y=0;
        /* Vorausschauen: in 0,3 s kommt ein Arm, dann springen oder ducken (oder auch nicht) */
        const th=Math.atan2(b.z-FC.z,b.x-FC.x);
        for(let j=0;j<KR.arms.length;j++){if(!krOn(j,t))continue;const tc=krTtc(j,th,t);
          if(tc<.32+rnd(-.04,.04)&&tc>.05){const key=j+':'+Math.floor((t+tc)*4);if(B.plan[j]===key)continue;B.plan[j]=key;
            if(B.st>0||Math.random()>.7+.27*sk)continue;
            if(KR.arms[j][1]===0){if(B.ju<=0)B.ju=.62;}else{B.dk=KR.duck;s.dk[i]=+t.toFixed(2);}}}
        this.cross(H.prev[i],b.x,b.z,t,j=>{if(B.inv>0||B.st>0)return;const low=KR.arms[j][1]===0,safe=low?b.y>.3:B.dk>0;
          if(safe){this.input(ctx,i,'o');}else{B.st=KR.stun;B.inv=KR.inv;B.ju=0;B.dk=0;this.input(ctx,i,'h');}});});},
    local(ctx,dt){if(!KL)return;const s=ctx.s,t=ctx.t;
      remotePose(ctx,i=>t-s.hz[i]<KR.stun?DIZZY:t-s.dk[i]<KR.duck?DUCK:null);
      if(ctx.me<0||PT.auto){ctx.ui('');return;}
      if(KL.dk>0)KL.dk-=dt;if(KL.dcd>0)KL.dcd-=dt;if(KL.inv>0)KL.inv-=dt;
      /* rundes Feld: nicht in die Krake und nicht hinaus */
      const dx=P.x-FC.x,dz=P.z-FC.z,r=hyp(dx,dz)||1;if(r<KR.r0){P.x=FC.x+dx/r*KR.r0;P.z=FC.z+dz/r*KR.r0;}else if(r>KR.R-.3){P.x=FC.x+dx/r*(KR.R-.3);P.z=FC.z+dz/r*(KR.R-.3);}
      this.cross(KL.prev,P.x,P.z,t,j=>{if(KL.inv>0)return;const low=KR.arms[j][1]===0,safe=low?P.y>.3:KL.dk>0;
        if(safe){ctx.act('o',j);G.beep(low?880:700,.06,'triangle',.04);}
        else{KL.inv=KR.inv;KL.dk=0;P.root=Math.max(P.root||0,KR.stun);const k=hyp(dx,dz)||1;P.kx+=dx/k*3;P.kz+=dz/k*3;ctx.act('h',j);
          G.toast(low?'Autsch! Lila Arm: spring drüber!':'Autsch! Roter Arm: duck dich!');}});
      P.pose=t-s.hz[ctx.me]<KR.stun&&KL.inv>KR.inv-KR.stun?DIZZY:KL.dk>0?DUCK:null;
      /* Hinweis: welcher Arm kommt als Nächstes? */
      const th=Math.atan2(P.z-FC.z,P.x-FC.x);let best=-1,bt=9;for(let j=0;j<KR.arms.length;j++){if(!krOn(j,t))continue;const tc=krTtc(j,th,t);if(tc<bt){bt=tc;best=j;}}
      const nx=best>=0&&bt<1.3?KR.arms[best][1]:-1;
      ctx.ui('<div class="ptSmall'+(nx===1?' kr1':nx===0?' kr0':'')+'">'+(nx===0?'Lila Arm kommt: <b>SPRINGEN!</b>':nx===1?'Roter Arm kommt: <b>DUCKEN!</b>':'Geschafft: <b>'+(s.ok?s.ok[ctx.me]:0)+'</b> · lila = springen, rot = ducken')+'</div>');},
    onEv(ctx,ev){
      if(ev.k==='hit'){const q=ctx.pos(ev.i);G.noise(.25,ev.i===ctx.me?.16:.05,500);if(q){G.puff(q.x,1,q.z,[.6,.35,.75],12);if(ev.i===ctx.me)G.floatText(q.x,2.4,q.z,'-'+KR.pen,'dmg');}}
      else if(ev.k==='arm'){G.banner(ev.ty?'Noch ein roter Arm!':'Noch ein lila Arm!');G.beep(110,.5,'sawtooth',.05,-30);}
      else if(ev.k==='rev'){G.banner('Achtung! Die Krake dreht um!');G.beep(300,.3,'square',.04,-150);}},
    render(ctx,m,mt){const s=ctx.s;if(!s.ok)return;const t=ctx.t,gt=G.time;
      /* Feld: Wasserrand und Pfosten */
      for(let k=0;k<40;k++){const a=k/40*2*PI,x=FC.x+Math.cos(a)*(KR.R+.7),z=FC.z+Math.sin(a)*(KR.R+.7),b=M.mul(M.tr(x,0,z),M.ry(PI/2-a));m.box(b,-.85,0,-.12,.85,.1,.12,k%2?[.35,.6,.85]:[.3,.52,.78]);if(k%5===0)m.box(b,-.12,0,-.12,.12,.9,.12,[.55,.38,.2]);}
      /* Krake */
      const pu=1+Math.sin(gt*2)*.04;m.box(null,FC.x-2.2,0,FC.z-2.2,FC.x+2.2,.25,FC.z+2.2,[.25,.45,.7]);
      for(let k=0;k<4;k++){const w=(2-k*.42)*pu,y=.2+k*.55;m.box(null,FC.x-w,y,FC.z-w,FC.x+w,y+.6,FC.z+w,k%2?[.58,.32,.72]:[.66,.38,.8]);}
      for(const sd of[-1,1]){m.box(null,FC.x+sd*.75-.3,1.5,FC.z+1.45,FC.x+sd*.75+.3,2.1,FC.z+1.62,[1,1,.9]);m.box(null,FC.x+sd*.75-.12,1.62,FC.z+1.6,FC.x+sd*.75+.12,1.92,FC.z+1.68,[.1,.05,.1]);}
      /* Arme */
      for(let j=0;j<KR.arms.length;j++){const t0=KR.arms[j][2],hi=KR.arms[j][1]===1;let al=1;
        if(t<t0){if(t<t0-2)continue;al=.3+.3*Math.sin(gt*12);}
        const a=krAng(j,Math.max(t,0)),yw=PI/2-a,ca=Math.cos(a),sa=Math.sin(a);
        const c=hi?[.9,.3,.22]:[.6,.3,.75],c2=hi?[1,.75,.65]:[.85,.7,.95];
        for(let k=0;k<14;k++){const u=k/13,r=KR.r0-.4+u*(KR.R+.6-KR.r0+.4),wv=Math.sin(gt*3+k*.6+j)*.18*u,x=FC.x+ca*r-sa*wv,z=FC.z+sa*r+ca*wv,w=.5-.3*u,th=.55-.3*u,y0=hi?1.28:.04;
          const b=M.mul(M.tr(x,0,z),M.ry(yw));
          if(al<1)mt.box(b,-w,y0,-.45,w,y0+th,.45,c,al);
          else{m.box(b,-w,y0,-.45,w,y0+th,.45,c);if(k%2===0)m.box(b,-w*.45,y0+th,-.12,w*.45,y0+th+.04,.12,c2);
            if(hi){m.box(b,-.06,0,-.06,.06,y0,.06,[.5,.18,.15]);mt.box(b,-w,.03,-.45,w,.05,.45,[0,0,0],.28);}}}}
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const b=s.p[i],st=t-s.hz[i]<KR.stun,dk=t-s.dk[i]<KR.duck;
        const o=st?{la:-2.8,ra:-2.8}:dk?{la:-1.5,ra:-1.5}:{walk:b.w};PT.drawBot(m,i,b.x,(b.y||0)+(dk?-.45:0),b.z,b.yaw,o);
        if(st)for(let k=0;k<3;k++){const aa=gt*4+k*2.1;m.box(null,b.x+Math.sin(aa)*.5-.08,2.6,b.z+Math.cos(aa)*.5-.08,b.x+Math.sin(aa)*.5+.08,2.76,b.z+Math.cos(aa)*.5+.08,[1,.9,.3]);}});},
    reward(ctx,res,me){if(ctx.s.ht[me]===0&&ctx.s.ok[me]>=15){data().krakenClean=(data().krakenClean||0)+1;give('pty_krake');}}
  });

  /* ============================================================
     41  Treibsand: wer stehen bleibt, sinkt ein. Immer weiterlaufen und Sterne sammeln!
     Graue Steine sind sicher, aber sie versinken nach einer Weile. Zwei Strudel ziehen dich an.
     Ganz versunken = kurz stecken und zwei Sterne weg. Der Gastgeber rechnet alles.
     ============================================================ */
  const TS={T:50,area:{x0:52,z0:14,x1:76,z1:34},vMin:1.3,sink:.42,up:.6,stoneUp:1.3,stones:4,stoneR:1.35,life:[7,11],blink:1.8,
    wps:2,wpR:2.2,wpPull:3.3,wpPullR:3.6,wpSink:1.15,wpSp:.9,stuck:1.6,lose:2,stars:3,gold:.15,reach:1.35,depth:.9};
  const tsIn=(x,z,c,r)=>hyp(x-c.x,z-c.z)<r;
  PT.add({id:'treibsand',nr:41,name:'Treibsand',col:'#d8b56a',time:TS.T,area:TS.area,sight:'top',
    goal:'Bleib in Bewegung und sammle die meisten Sterne.',
    short:'Nicht stehen bleiben, sonst versinkst du',desc:'Die ganze Wiese ist Treibsand! Wer stehen bleibt, sinkt langsam ein. Ganz versunken steckst du kurz fest und verlierst zwei Sterne. Lauf herum und sammle Sterne, ein goldener zählt drei. Auf grauen Steinen bist du sicher, aber sie versinken irgendwann. Vorsicht vor den Strudeln, die ziehen dich an!',
    pc:'Laufen mit W A S D. Rennen mit Umschalt.',touch:'Laufen mit dem Steuerkreuz.',
    fmt:v=>v+(v===1?' Stern':' Sterne'),
    startPos(ctx,i){const q=[[56,30],[72,30],[56,18],[72,18]][i%4];return{x:q[0],z:q[1],yaw:facing(q[0],q[1],FC.x,FC.z)};},
    start(ctx){const n=ctx.pl.length;ctx.s.p=ctx.pl.map((p,i)=>{const q=this.startPos(ctx,i);return{x:q.x,z:q.z,y:0,yaw:0,w:0};});
      ctx.s.k=new Array(n).fill(0);ctx.s.st=new Array(n).fill(0);ctx.s.r=[];ctx.s.f=[];
      ctx.s.w=[{x:60,z:24},{x:68,z:24}].slice(0,TS.wps);
      ctx.H={v:new Array(n).fill(3),lp:ctx.pl.map(()=>null),rl:[],rn:0,iv:new Array(n).fill(0),wt:ctx.s.w.map(()=>({x:64,z:24,tt:0}))};
      for(let k=0;k<TS.stones;k++)this.stone(ctx,rnd(2,TS.life[1]));
      for(let k=0;k<TS.stars;k++)this.star(ctx);
      ctx.B=ctx.pl.map(()=>({rest:0,nr:rnd(1,3),tt:0,tx:64,tz:24}));},
    free(ctx,x,z,far){const s=ctx.s;if(s.w.some(w=>hyp(w.x-x,w.z-z)<TS.wpR+1.5))return false;if(s.r.some(r=>hyp(r.x-x,r.z-z)<TS.stoneR*2+(far||0)))return false;return true;},
    stone(ctx,life){const A=TS.area;let x,z,k=0;do{x=rnd(A.x0+2,A.x1-2);z=rnd(A.z0+2,A.z1-2);k++;}while(k<20&&!this.free(ctx,x,z,1.5));
      ctx.s.r.push({x:+x.toFixed(2),z:+z.toFixed(2),b:0});ctx.H.rl.push(life||rnd(TS.life[0],TS.life[1]));},
    star(ctx){const A=TS.area;let x,z,k=0;do{x=rnd(A.x0+1.2,A.x1-1.2);z=rnd(A.z0+1.2,A.z1-1.2);k++;}while(k<25&&(!this.free(ctx,x,z,0)||ctx.s.f.some(f=>hyp(f[0]-x,f[1]-z)<4)));
      ctx.s.f.push([+x.toFixed(2),+z.toFixed(2),Math.random()<TS.gold?1:0]);},
    onStone(ctx,x,z){return ctx.s.r.some(r=>tsIn(x,z,r,TS.stoneR));},
    update(ctx,dt){const s=ctx.s,H=ctx.H,A=TS.area;
      /* Steine altern, blinken, versinken; neue kommen */
      for(let k=s.r.length-1;k>=0;k--){H.rl[k]-=dt;s.r[k].b=H.rl[k]<TS.blink?1:0;if(H.rl[k]<=0){ctx.fx({k:'gone',x:s.r[k].x,z:s.r[k].z});s.r.splice(k,1);H.rl.splice(k,1);H.rn+=.8;}}
      if(H.rn>0){H.rn-=dt;if(H.rn<=0)H.rn=0;}if(s.r.length<TS.stones&&H.rn<=0)this.stone(ctx);
      /* Strudel wandern langsam */
      s.w.forEach((w,j)=>{const q=H.wt[j];q.tt-=dt;if(q.tt<=0||hyp(q.x-w.x,q.z-w.z)<.4){q.tt=rnd(4,7);q.x=rnd(A.x0+4,A.x1-4);q.z=rnd(A.z0+4,A.z1-4);}PT.moveTo(w,q.x,q.z,TS.wpSp,dt);delete w.yaw;delete w.w;});
      /* Bots */
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const b=s.p[i],B=ctx.B[i],sk=ctx.skill(i);
        if(s.st[i]>0){b.w=0;return;}
        if(B.rest>0){B.rest-=dt;if(s.k[i]>.55+.4*sk&&Math.random()<sk*.2)B.rest=0;b.w=0;}
        else{B.nr-=dt;if(B.nr<=0){B.nr=rnd(2,5);if(Math.random()<.42*(1-sk)+.06){B.rest=rnd(.8,2.4)*(1.3-sk);}}
          let tx=null,tz=null,bd=99;for(const f of s.f){const d=hyp(f[0]-b.x,f[1]-b.z)-(f[2]?3:0)+(s.w.some(w=>hyp(w.x-f[0],w.z-f[1])<TS.wpPullR)?6*sk:0);if(d<bd){bd=d;tx=f[0];tz=f[1];}}
          if(tx!=null){let ax=tx,az=tz;for(const w of s.w){const d=hyp(w.x-b.x,w.z-b.z);if(d<TS.wpPullR+.6&&Math.random()<.3+.7*sk){const l=d||1;ax=b.x+(b.x-w.x)/l*3+(tz-b.z)*.2;az=b.z+(b.z-w.z)/l*3-(tx-b.x)*.2;}}
            PT.moveTo(b,ax,az,2.3+1.7*sk,dt);}}
        for(const w of s.w){const d=hyp(w.x-b.x,w.z-b.z);if(d<TS.wpPullR&&d>.2){const k=TS.wpPull*(1-d/TS.wpPullR)*dt;b.x+=(w.x-b.x)/d*k;b.z+=(w.z-b.z)/d*k;}}
        b.x=clamp(b.x,A.x0+.4,A.x1-.4);b.z=clamp(b.z,A.z0+.4,A.z1-.4);
        b.y=+(-s.k[i]*TS.depth).toFixed(2);});
      /* Einsinken für alle (aus der Bewegung) */
      ctx.pl.forEach((p,i)=>{const q=ctx.isBot(i)?s.p[i]:ctx.pos(i);if(!q)return;const lp=H.lp[i];
        if(lp){const v=hyp(q.x-lp.x,q.z-lp.z)/Math.max(dt,1e-3);H.v[i]+=(Math.min(v,9)-H.v[i])*Math.min(1,dt/.35);}H.lp[i]={x:q.x,z:q.z};
        if(H.iv[i]>0)H.iv[i]-=dt;
        if(s.st[i]>0){s.st[i]=Math.max(0,+(s.st[i]-dt).toFixed(2));if(s.st[i]<=0){s.k[i]=0;H.iv[i]=.9;}return;}
        let k=s.k[i];const inWp=s.w.some(w=>tsIn(q.x,q.z,w,TS.wpR));
        if(inWp)k+=TS.wpSink*dt;else if(this.onStone(ctx,q.x,q.z))k-=TS.stoneUp*dt;else if(H.v[i]<TS.vMin&&H.iv[i]<=0)k+=TS.sink*dt;else k-=TS.up*dt;
        k=clamp(k,0,1);
        if(k>=1){s.st[i]=TS.stuck;s.sc[i]=Math.max(0,s.sc[i]-TS.lose);ctx.fx({k:'stuck',i,x:q.x,z:q.z});k=1;}
        s.k[i]=+k.toFixed(3);
        /* Sterne */
        if(k<.8)for(let j=s.f.length-1;j>=0;j--){const f=s.f[j];if(hyp(f[0]-q.x,f[1]-q.z)<TS.reach){s.f.splice(j,1);s.sc[i]+=f[2]?3:1;ctx.fx({k:'star',i,x:f[0],z:f[1],g:f[2]});this.star(ctx);}}});},
    local(ctx,dt){const s=ctx.s;if(!s.k||ctx.me<0)return;const me=ctx.me;
      if(!PT.auto){for(const w of s.w){const d=hyp(w.x-P.x,w.z-P.z);if(d<TS.wpPullR&&d>.2){const k=TS.wpPull*(1-d/TS.wpPullR)*dt;P.x+=(w.x-P.x)/d*k;P.z+=(w.z-P.z)/d*k;}}
        if(P.vy<=0&&P.y<=.05)P.y=-s.k[me]*TS.depth;}
      const k=s.k[me];
      ctx.ui('<div class="ptSmall'+(k>.6||s.st[me]>0?' bad':'')+'">'+(s.st[me]>0?'Du steckst fest!':'Treibsand: <b>'+bar(k,6)+'</b>'+(k>.35?' · <b>Lauf weiter!</b>':' · Sterne: <b>'+s.sc[me]+'</b>'))+'</div>');},
    onEv(ctx,ev){const me=ev.i===ctx.me;
      if(ev.k==='star'){G.puff(ev.x,1.2,ev.z,[1,.9,.3],ev.g?18:9);G.beep(ev.g?1320:1047,.08,'triangle',me?.05:.02);if(me)G.floatText(ev.x,2,ev.z,ev.g?'+3':'+1','gain');}
      else if(ev.k==='stuck'){G.puff(ev.x,.3,ev.z,[.8,.68,.42],22);G.noise(.4,me?.15:.05,300);if(me){P.root=Math.max(P.root||0,TS.stuck);G.toast('Versunken! Zwei Sterne weg. Bleib in Bewegung!');}}
      else if(ev.k==='gone'){G.puff(ev.x,.3,ev.z,[.6,.6,.62],12);G.noise(.2,.04,250);}},
    render(ctx,m,mt){const s=ctx.s;if(!s.k)return;const t=G.time,A=TS.area;
      m.box(null,A.x0,.01,A.z0,A.x1,.035,A.z1,[.84,.7,.45]);
      for(let k=0;k<14;k++){const x=A.x0+((k*7.3+t*.25)%(A.x1-A.x0)),z=A.z0+((k*5.1)%(A.z1-A.z0));m.box(null,x,.035,z,x+.7,.05,z+.18,[.74,.6,.38]);}
      for(const w of s.w){for(let k=0;k<3;k++){const r=TS.wpR*(1-k*.28),a=t*(2.4+k)+k;for(let q=0;q<6;q++){const aa=a+q*PI/3,x=w.x+Math.cos(aa)*r,z=w.z+Math.sin(aa)*r;m.box(null,x-.22,.04,z-.22,x+.22,.07,z+.22,[.6,.45,.25]);}}
        m.box(null,w.x-.45,.02,w.z-.45,w.x+.45,.06,w.z+.45,[.35,.25,.12]);}
      for(const r of s.r){const bl=r.b&&Math.sin(t*14)>0,y=r.b?.18:.32,c=bl?[.48,.46,.44]:[.66,.66,.68];
        m.box(null,r.x-TS.stoneR,0,r.z-TS.stoneR*.8,r.x+TS.stoneR,y,r.z+TS.stoneR*.8,c);m.box(null,r.x-TS.stoneR*.8,0,r.z-TS.stoneR,r.x+TS.stoneR*.8,y,r.z+TS.stoneR,c);m.box(null,r.x-.5,y,r.z-.4,r.x+.3,y+.05,r.z+.2,[.78,.78,.8]);}
      for(const f of s.f){const y=1+Math.sin(t*3+f[0])*.15,b=M.mul(M.tr(f[0],y,f[1]),M.ry(t*2)),c=f[2]?[1,.7,.1]:[1,.95,.3],r=f[2]?.42:.32;
        m.box(b,-r,-.08,-.06,r,.08,.06,c);m.box(b,-.08,-r,-.06,.08,r,.06,c);m.box(M.mul(b,M.rz(.785)),-r*.7,-.07,-.05,r*.7,.07,.05,c);m.box(M.mul(b,M.rz(-.785)),-r*.7,-.07,-.05,r*.7,.07,.05,c);}
      ctx.pl.forEach((p,i)=>{const bot=ctx.isBot(i),q=bot?s.p[i]:ctx.pos(i);if(!q)return;const k=s.k[i]||0;
        if(bot)PT.drawBot(m,i,q.x,-k*TS.depth,q.z,q.yaw,{walk:q.w,la:k>.5?-2.8:undefined,ra:k>.5?-2.8:undefined});
        if(k>.05){const y=2.55-k*TS.depth,w=.7;m.box(null,q.x-w,y,q.z-.06,q.x+w,y+.14,q.z+.06,[.15,.12,.1]);m.box(null,q.x-w+.04,y+.02,q.z-.08,q.x-w+.04+(2*w-.08)*k,y+.12,q.z+.08,k>.65?[.95,.3,.2]:[.95,.75,.25]);}
        if(k>.05)m.box(null,q.x-.6,.03,q.z-.6,q.x+.6,.05,q.z+.6,[.62,.5,.3]);});}
  });

  /* ============================================================
     42  Mumien-Wickeln: abwechselnd links und rechts tippen, so schnell du kannst. Zweimal dieselbe Seite zählt nicht.
     Achtung 1: Manchmal dreht sich die Mumie um – dann Hände weg! Achtung 2: Ein Zombie wickelt ab, scheuch ihn weg.
     Jedes Gerät zählt seine eigenen Tipper und schickt den Stand an den Gastgeber (wie bei Zombie-Musik).
     ============================================================ */
  const MU={T:45,goal:80,turn:[6,9],turnLen:1.6,warn:1.1,turnPen:3,zEvery:[7,10],zRate:.45,zMax:4.5,fin:1000};
  const MUX=[57.4,62,66.6,71.2],MUZ=15.4;
  const muTurn=(ctx,t)=>{const u=ctx.st.u||[];for(const a of u){if(t>=a&&t<a+MU.turnLen)return 2;if(t>=a-MU.warn&&t<a)return 1;}return 0;};
  let ML=null;
  PT.add({id:'mumie',nr:42,name:'Mumien-Wickeln',col:'#e8dcc0',ui:true,time:MU.T,drawBots:true,
    get spots(){return MUX.map(x=>({x:x-1.25,z:MUZ+.4,yaw:PI}));},
    goal:'Tipp abwechselnd links und rechts und wickle deine Mumie als Erster fertig.',
    short:'Abwechselnd tippen, Mumie einwickeln',desc:'Wickle deine Mumie in Binden! Tippe immer abwechselnd links und rechts, so schnell du kannst. Zweimal dieselbe Seite zählt nicht. Wenn die Mumie sich umdreht: Hände weg, sonst rutschen Binden runter! Kommt ein Zombie und wickelt ab, drück schnell „Weg da!“.',
    pc:'Abwechselnd A und D (oder Pfeil links und rechts). „Weg da!“ mit der Leertaste.',touch:'Tippe abwechselnd auf die Knöpfe links und rechts. „Weg da!“ in der Mitte.',
    keys:{KeyA:'w:L',ArrowLeft:'w:L',KeyD:'w:R',ArrowRight:'w:R',Space:'z',KeyS:'z',ArrowDown:'z',ArrowUp:'z',KeyW:'z'},
    fmt(v){return v>=MU.fin?'fertig nach '+((MU.T*10-(v-MU.fin))/10).toFixed(1)+' s':v+(v===1?' Binde':' Binden')+' von '+MU.goal;},
    chip:v=>v>=MU.fin?'fertig':v+'/'+MU.goal,
    start(ctx){const u=[];let t=rnd(5,7);while(t<MU.T-3){u.push(+t.toFixed(2));t+=rnd(MU.turn[0],MU.turn[1]);}ctx.st.u=u;
      const n=ctx.pl.length;ctx.s.w=new Array(n).fill(0);ctx.s.fin=new Array(n).fill(0);ctx.s.zi=-1;ctx.s.zt=0;
      ctx.H={zn:rnd(6,8),zk:0};ctx.B=ctx.pl.map(()=>({nt:rnd(.2,.5),last:'',zr:0,err:0}));},
    enter(){ML={last:'',w:0,fin:0,fb:'',fbC:'',fbT:0,zt:-1,zk:0,tw:-1};},
    leave(){ML=null;P.pose=null;},
    score(ctx,i){const s=ctx.s;s.sc[i]=s.fin[i]>0?MU.fin+Math.round((MU.T-s.fin[i])*10):s.w[i];},
    localAct(ctx,a,v){if(a!=='w'&&a!=='z')return false;if(ctx.me<0||PT.auto||!ML)return true;
      if(a==='z'){if(ctx.s.zi===ctx.me){ctx.act('zz');G.beep(520,.08,'square',.04);}return true;}
      if(ML.fin)return true;const fb=(x,c)=>{ML.fb=x;ML.fbC=c;ML.fbT=.6;};
      if(muTurn(ctx,ctx.t)===2){ML.w=Math.max(0,ML.w-MU.turnPen);fb('Hände weg! Sie schaut!','bad');G.beep(180,.15,'sawtooth',.04);}
      else if(v===ML.last){fb('Abwechseln!','bad');G.beep(220,.05,'triangle',.02);return true;}
      else{ML.last=v;ML.w++;G.beep(v==='L'?520:620,.03,'triangle',.025);if(ML.w>=MU.goal){ML.fin=+Math.max(.1,ctx.t).toFixed(2);fb('Fertig!','ok');G.beep(988,.2,'triangle',.05);}}
      ctx.act('r',[ML.w,ML.fin]);return true;},
    input(ctx,i,a,v){const s=ctx.s;
      if(a==='r'&&Array.isArray(v)){if(s.fin[i])return;s.w[i]=clamp(+v[0]|0,0,MU.goal);if(+v[1]>0&&s.w[i]>=MU.goal){s.fin[i]=+(+v[1]).toFixed(2);ctx.fx({k:'fin',i});}this.score(ctx,i);}
      else if(a==='zz'&&s.zi===i){s.zi=-1;ctx.fx({k:'shoo',i});}},
    unwrap(ctx,i){const s=ctx.s;s.w[i]=Math.max(0,s.w[i]-1);this.score(ctx,i);},
    update(ctx,dt){const s=ctx.s,H=ctx.H,t=ctx.t,tr=muTurn(ctx,t);
      /* Abwickel-Zombie: kommt eher zu dem, der vorne liegt */
      if(s.zi<0){H.zn-=dt;if(H.zn<=0){H.zn=rnd(MU.zEvery[0],MU.zEvery[1]);const c=[];ctx.pl.forEach((p,i)=>{if(!s.fin[i])for(let k=0;k<1+Math.floor(s.w[i]/12);k++)c.push(i);});
        if(c.length){s.zi=pick(c);s.zt=+t.toFixed(2);H.zk=0;ctx.fx({k:'zomb',i:s.zi});}}}
      else{if(s.fin[s.zi]||t-s.zt>MU.zMax){s.zi=-1;ctx.fx({k:'zgo'});}
        else if(ctx.isBot(s.zi)){const n=Math.floor((t-s.zt)/MU.zRate);while(H.zk<n){H.zk++;this.unwrap(ctx,s.zi);}}}
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i)||s.fin[i])return;const B=ctx.B[i],sk=ctx.skill(i);
        if(s.zi===i){if(!B.zr)B.zr=t+(1.7-1.3*sk)+rnd(0,.4);if(t>=B.zr){B.zr=0;this.input(ctx,i,'zz');}}else B.zr=0;
        B.nt-=dt;if(B.nt>0)return;B.nt=1/((2.4+4.2*sk)*rnd(.8,1.2));
        if(tr===2&&Math.random()<.6+.4*sk)return;   /* kluge Bots warten, bis sie wieder wegschaut */
        if(tr===2){s.w[i]=Math.max(0,s.w[i]-MU.turnPen);this.score(ctx,i);return;}
        if(Math.random()<.12*(1-sk))return;          /* daneben getippt */
        s.w[i]++;if(s.w[i]>=MU.goal){s.w[i]=MU.goal;s.fin[i]=+Math.max(.1,t).toFixed(2);ctx.fx({k:'fin',i});}this.score(ctx,i);});
      const hum=ctx.pl.map((p,i)=>i).filter(i=>!ctx.isBot(i));
      if((hum.length?hum:ctx.pl.map((p,i)=>i)).every(i=>s.fin[i]>0))ctx.finish();},
    local(ctx,dt){const s=ctx.s;if(!s.w||!ML)return;const t=ctx.t,me=ctx.me,tr=muTurn(ctx,t);
      if(me>=0&&!PT.auto){
        /* Abwickeln durch den Zombie zählt das eigene Gerät */
        if(s.zi===me&&!ML.fin){if(ML.zt!==s.zt){ML.zt=s.zt;ML.zk=0;}const n=Math.floor((t-s.zt)/MU.zRate);let ch=false;while(ML.zk<n){ML.zk++;if(ML.w>0){ML.w--;ch=true;}}if(ch)ctx.act('r',[ML.w,ML.fin]);}
        if(tr!==ML.tw){ML.tw=tr;if(tr===1)G.beep(660,.12,'square',.04);else if(tr===2)G.beep(180,.4,'sawtooth',.04,-60);}}
      if(ML.fbT>0)ML.fbT-=dt;
      const w=me>=0?(PT.auto?s.w[me]:ML.w):0;
      if(me>=0)P.pose={la:-1.4+Math.sin(t*14)*.4*(ML.fbT>0?1:0),ra:-1.4-Math.sin(t*14)*.4*(ML.fbT>0?1:0)};
      remotePose(ctx,i=>({la:-1.4,ra:-1.4}));
      if(me<0){ctx.ui('');return;}
      const zMe=s.zi===me,fin=PT.auto?s.fin[me]>0:!!ML.fin;
      const msg=fin?'<b class="ok">Fertig gewickelt!</b>':tr===2?'<b class="bad">HÄNDE WEG! Die Mumie schaut!</b>':tr===1?'<b class="bad">Achtung, sie dreht sich gleich um …</b>':zMe?'<b class="bad">Ein Zombie wickelt ab! Drück „Weg da!“</b>':
        ML.fbT>0?'<b class="'+ML.fbC+'">'+ML.fb+'</b>':'Abwechselnd links und rechts!';
      panel(ctx,'<div class="ptP2 ptMu"><div class="mi" data-k="i"></div><div class="pr"><i data-k="p"></i></div><div class="row"><button type="button" class="lr" data-pa="w:L">◀</button><button type="button" class="zz" data-pa="z">Weg da!</button><button type="button" class="lr" data-pa="w:R">▶</button></div></div>',
        {i:'Binden: <b>'+w+'</b> von '+MU.goal+' · '+msg,p:''});
      const el=ctx.el;if(el){const pi=el.querySelector('.pr i');if(pi)pi.style.width=Math.round(w/MU.goal*100)+'%';const zb=el.querySelector('.zz');if(zb)zb.classList.toggle('hot',zMe);el.firstChild&&el.firstChild.classList.toggle('stop',tr===2);}},
    onEv(ctx,ev){const me=ev.i===ctx.me;
      if(ev.k==='zomb'){G.beep(140,.3,'sawtooth',.04,-40);if(me)G.toast('Ein Zombie wickelt deine Mumie ab! Scheuch ihn weg!');}
      else if(ev.k==='shoo'){G.noise(.12,.06,900);if(me)G.floatText(MUX[ev.i%4],2.4,MUZ,'Weg da!','gain');}
      else if(ev.k==='fin'){G.beep(988,.18,'triangle',.05);G.floatText(MUX[ev.i%4],2.8,MUZ,ctx.pl[ev.i].name+' ist fertig!','gain');}},
    render(ctx,m){const s=ctx.s;if(!s.w)return;const t=ctx.t,gt=G.time,tr=muTurn(ctx,t);
      m.box(null,55,0,13.6,73.2,.18,17,[.78,.66,.42]);
      ctx.pl.forEach((p,i)=>{const x=MUX[i%4],z=MUZ,w=(!ctx.isBot(i)&&i===ctx.me&&ML&&!PT.auto)?ML.w:s.w[i],f=w/MU.goal,yw=tr===2?0:(s.fin[i]?0:w*.55);
        m.box(null,x-.75,.18,z-.75,x+.75,.32,z+.75,PRGB[i%4]);
        PT.drawZ(m,x,.32,z,yw,{la:tr===2?-2.9:-1.55,ra:tr===2?-2.9:-1.55,col:{leg:[.4,.36,.3],arm:[.46,.72,.38],body:[.5,.45,.35],head:[.46,.72,.38]}});
        const b=M.mul(M.tr(x,.32,z),M.ry(yw)),nb=Math.floor(f*15);
        for(let k=0;k<nb;k++){const y=k*.135,ww=y<.75?.33:y<1.5?.34:.29,dd=y<.75?.16:y<1.5?.2:.29,tilt=(k%2?.05:-.05);m.box(M.mul(b,M.rz(tilt)),-ww-.03,y,-dd-.03,ww+.03,y+.11,dd+.03,k%3?[.93,.9,.8]:[.86,.82,.7]);}
        if(nb>=12)for(const sd of[-1,1])m.box(b,sd*.12-.05,1.75,.27,sd*.12+.05,1.82,.31,tr===2?[1,.2,.1]:[.1,.1,.1]);
        if(nb<15&&!s.fin[i]){const y=nb*.135+.32,a=gt*8;m.box(null,x+Math.sin(a)*.5-.05,y,z+Math.cos(a)*.5-.05,x+Math.sin(a)*.5+.05,y+.11,z+Math.cos(a)*.5+.05,[.97,.95,.88]);}
        if(s.zi===i){const zx=x+1.05+Math.sin(gt*3)*.1;PT.drawZ(m,zx,.18,z+.3,-PI/2,{s:.75,walk:gt*6,la:-1.7,ra:-1.2});m.box(null,x+.35,1,z+.2,zx-.2,1.05,z+.3,[.95,.93,.85]);}
        if(ctx.isBot(i))PT.drawBot(m,i,x-1.25,.18,z+.4,PI/2,{la:-1.4+Math.sin(gt*12+i)*.4,ra:-1.4-Math.sin(gt*12+i)*.4});});},
    reward(ctx,res,me){if(res.sc[me]>=MU.fin)give('pty_mumie');}
  });

  /* ============================================================
     43  Raketen-Start: halten = pumpen. Die Rakete wackelt immer mehr. Loslassen = Start! Zu lange = Puff, 0 Meter.
     5 Runden, die Höhen werden addiert. Wo es Puff macht, ist jede Runde anders (für alle gleich).
     Jedes Gerät pumpt selbst und schickt beim Loslassen den Stand an den Gastgeber.
     ============================================================ */
  const RK={rounds:5,len:8,pump:5.5,fly:2.4,b:[.7,.97],k0:.2,k1:.6,shake:.25};
  RK.T=RK.rounds*RK.len+1;
  const RKX=[57.5,62,66.5,71],RKZ=17.2;
  const rkH=p=>Math.round(p*p*100);
  const rkShake=(p,b)=>{const u=clamp((p-(b-RK.shake))/RK.shake,0,1);return u*u;};
  let RL=null;
  PT.add({id:'rakete',nr:43,name:'Raketen-Start',col:'#ff7043',ui:true,time:RK.T,drawBots:true,
    get spots(){return RKX.map(x=>({x:x-1.3,z:RKZ+.6,yaw:PI}));},
    cam(){return G.touch?{x:64,y:2,z:35,yaw:0,pitch:.04}:{x:64,y:3,z:38,yaw:0,pitch:.1};},
    goal:'Pump deine Rakete auf und lass im richtigen Moment los. Zu lange macht Puff!',
    short:'Pumpen, loslassen, hoch hinaus',desc:'Halte den Knopf gedrückt, dann pumpst du deine Rakete auf. Je voller, desto höher fliegt sie. Aber Vorsicht: Wenn sie zu doll wackelt, macht sie gleich Puff! Dann gibt es 0 Meter. Lass rechtzeitig los. Es gibt 5 Runden, alle Meter werden zusammengezählt.',
    pc:'Leertaste (oder Enter) gedrückt halten zum Pumpen, loslassen zum Starten. Oder den Knopf mit der Maus halten.',touch:'Halte den großen Knopf gedrückt und lass los, bevor es Puff macht.',
    fmt:v=>v+' m',chip:v=>v+' m',
    where(ctx,i){return{x:RKX[i%4]-1.3,z:RKZ+.6,y:0};},
    start(ctx){const b=[];for(let k=0;k<RK.rounds;k++)b.push(+rnd(RK.b[0],RK.b[1]).toFixed(3));ctx.st.b=b;
      const n=ctx.pl.length;ctx.s.h=ctx.pl.map(()=>new Array(RK.rounds).fill(null));ctx.s.lt=new Array(n).fill(-9);ctx.s.pp=new Array(n).fill(0);
      ctx.B=ctx.pl.map(()=>({r:-1,tg:0,u0:0,p:0,on:false}));},
    rd:t=>Math.min(RK.rounds-1,Math.floor(t/RK.len)),
    enter(ctx){RL={r:-1,hold:false,p:0,done:false,fb:'',fbC:'',fbT:0};const self=this;
      const down=()=>{const c=PT.ctx;if(c!==ctx||PT.phase!=='play')return;self.press(ctx,true);},up=()=>{const c=PT.ctx;if(c!==ctx)return;self.press(ctx,false);};
      const pd=e=>{if(e.target.closest&&e.target.closest('.rkPump')){e.preventDefault();down();}};
      const kd=e=>{if(!/^(Space|Enter|ArrowUp|KeyW)$/.test(e.code)||PT.ctx!==ctx||G.state!=='modal')return;e.preventDefault();if(!e.repeat)down();};
      const ku=e=>{if(!/^(Space|Enter|ArrowUp|KeyW)$/.test(e.code)||PT.ctx!==ctx)return;up();};
      const el=ctx.el;if(el)el.addEventListener('pointerdown',pd);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up);document.addEventListener('keydown',kd,true);document.addEventListener('keyup',ku,true);
      ctx._rkOff=()=>{if(el)el.removeEventListener('pointerdown',pd);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',up);document.removeEventListener('keydown',kd,true);document.removeEventListener('keyup',ku,true);};},
    leave(ctx){if(ctx._rkOff)ctx._rkOff();ctx._rkOff=null;RL=null;P.pose=null;},
    press(ctx,on){if(!RL||ctx.me<0||PT.auto)return;const k=this.rd(ctx.t),u=ctx.t-k*RK.len;
      if(on){if(RL.r===k&&!RL.done&&u<RK.pump){if(!RL.hold)G.beep(330,.05,'square',.03);RL.hold=true;}}
      else if(RL.hold){RL.hold=false;this.launch(ctx,k);}},
    launch(ctx,k){RL.done=true;const b=ctx.st.b[k],puff=RL.p>=b;
      if(puff){RL.fb='PUFF! Zu lange gepumpt.';RL.fbC='bad';}else if(RL.p<.05){RL.fb='Zu spät! Die Rakete bleibt stehen.';RL.fbC='bad';}else{RL.fb='Start! '+rkH(RL.p)+' m';RL.fbC='ok';}RL.fbT=2;
      ctx.act('l',[k,+RL.p.toFixed(3)]);},
    input(ctx,i,a,v){if(a!=='l'||!Array.isArray(v))return;const k=+v[0]|0,s=ctx.s;if(k!==this.rd(ctx.t)||s.h[i][k]!=null)return;
      const p=clamp(+v[1]||0,0,1),b=ctx.st.b[k],puff=p>=b,h=puff?-1:rkH(p);s.h[i][k]=h;s.lt[i]=+ctx.t.toFixed(2);s.pp[i]=0;
      s.sc[i]=s.h[i].reduce((a,x)=>a+(x>0?x:0),0);ctx.fx({k:'go',i,h});},
    update(ctx,dt){const s=ctx.s,t=ctx.t,k=this.rd(t),u=t-k*RK.len,b=ctx.st.b[k];
      ctx.pl.forEach((p,i)=>{if(s.h[i][k]!=null)return;
        if(!ctx.isBot(i)){if(u>RK.pump+.8)this.input(ctx,i,'l',[k,0]);return;}
        const B=ctx.B[i],sk=ctx.skill(i);
        if(B.r!==k){B.r=k;B.p=0;B.on=false;B.u0=rnd(.4,1.6);const over=Math.random()<.27-.2*sk;B.tg=over?b+.05:b*(1-rnd(.02,.38-.3*sk));}
        if(u<B.u0)return;B.on=true;B.p+= (RK.k0+RK.k1*B.p)*dt;s.pp[i]=+B.p.toFixed(2);
        if(B.p>=B.tg||B.p>=b||u>=RK.pump){B.on=false;this.input(ctx,i,'l',[k,Math.min(B.p,1)]);}});},
    local(ctx,dt){const s=ctx.s;if(!s.h||!RL)return;const t=ctx.t,me=ctx.me,k=this.rd(t),u=t-k*RK.len,b=ctx.st.b[k];
      if(RL.fbT>0)RL.fbT-=dt;
      if(me>=0&&!PT.auto){if(RL.r!==k){RL.r=k;RL.p=0;RL.hold=false;RL.done=s.h[me][k]!=null;}
        if(RL.hold&&!RL.done){RL.p=Math.min(1,RL.p+(RK.k0+RK.k1*RL.p)*dt);if(Math.floor(RL.p*20)!==Math.floor((RL.p-(RK.k0+RK.k1*RL.p)*dt)*20))G.beep(260+RL.p*500,.04,'square',.02);
          if(RL.p>=b){RL.hold=false;this.launch(ctx,k);G.noise(.4,.15,400);}}
        if(!RL.done&&u>=RK.pump){RL.hold=false;this.launch(ctx,k);}}
      const myP=me<0?0:PT.auto?s.pp[me]:RL.p,hold=me>=0&&(PT.auto?ctx.B&&ctx.B[me]&&ctx.B[me].on:RL.hold);
      if(me>=0)P.pose=hold?{la:-1.2+Math.sin(G.time*16)*.5,ra:-1.2+Math.sin(G.time*16)*.5}:null;
      remotePose(ctx,()=>null);
      if(me<0){ctx.ui('');return;}
      const mine=s.h[me][k],left=Math.max(0,RK.pump-u),sh=rkShake(myP,b);
      const st=mine!=null?(mine<0?'<b class="bad">Puff! 0 m</b>':'<b class="ok">'+mine+' m</b>')+' · Gleich kommt die nächste Runde':u<RK.pump?(hold?(sh>.35?'<b class="bad">Sie wackelt! Loslassen?</b>':'Pumpen …'):'Halte den Knopf! Noch '+Math.ceil(left)+' s'):'';
      panel(ctx,'<div class="ptP2 ptRk"><div class="mi" data-k="i"></div><div class="mt"><i></i><span data-k="m"></span></div><button type="button" class="go rkPump">Halten: Pumpen!</button></div>',
        {i:'Runde <b>'+(k+1)+'</b> von '+RK.rounds+' · zusammen <b>'+s.sc[me]+' m</b> · '+st+(RL.fbT>0&&mine==null?'':''),m:mine==null&&myP>0?rkH(myP)+' m':''});
      const el=ctx.el;if(el){const mi=el.querySelector('.mt i');if(mi){mi.style.width=Math.round(myP*100)+'%';mi.style.background=sh>.5?'#ff5a3c':sh>.15?'#ffb13b':'#58b368';}
        const mt=el.querySelector('.mt');if(mt)mt.style.transform=sh>0?'translateX('+((Math.random()-.5)*14*sh).toFixed(1)+'px)':'';
        const btn=el.querySelector('.rkPump');if(btn){btn.disabled=mine!=null||u>=RK.pump;btn.classList.toggle('hot',hold);}}},
    onEv(ctx,ev){const me=ev.i===ctx.me,x=RKX[ev.i%4];
      if(ev.h<0){G.puff(x,1.4,RKZ,[.6,.6,.6],26);G.noise(.45,me?.18:.06,350);if(me)G.toast('Puff! Zu lange gepumpt.');}
      else if(ev.h===0){if(me)G.beep(200,.2,'triangle',.03);}
      else{G.noise(.5,me?.12:.04,1400);G.beep(300,.6,'sawtooth',me?.04:.015,600);const hh=1.4+Math.min(10,ev.h*.1);setTimeout(()=>{try{G.floatText(x,hh+1.5,RKZ,ev.h+' m','gain');}catch(e){}},RK.fly*700);}},
    rocket(m,x,y,z,i,sh,rot){const c=PRGB[i%4],b=M.mul(M.tr(x+sh,y,z),M.rz(rot!=null?rot:sh*.4));
      m.box(b,-.3,0,-.3,.3,1.5,.3,[.95,.95,.97]);m.box(b,-.31,.55,-.31,.31,.8,.31,c);m.box(b,-.22,1.5,-.22,.22,1.85,.22,[.9,.2,.15]);m.box(b,-.1,1.85,-.1,.1,2.05,.1,[.9,.2,.15]);
      m.box(b,-.55,0,-.06,-.3,.5,.06,c);m.box(b,.3,0,-.06,.55,.5,.06,c);m.box(b,-.06,0,-.55,.06,.5,-.3,c);m.box(b,-.12,1.05,.29,.12,1.3,.33,[.3,.6,.9]);},
    render(ctx,m){const s=ctx.s;if(!s.h)return;const t=ctx.t,gt=G.time,k=this.rd(t),b=ctx.st.b[k];
      ctx.pl.forEach((p,i)=>{const x=RKX[i%4],z=RKZ;m.box(null,x-.9,0,z-.9,x+.9,.25,z+.9,[.45,.45,.5]);m.box(null,x-.95,.25,z-.95,x+.95,.3,z+.95,PRGB[i%4]);
        const h=s.h[i][k],pm=(!ctx.isBot(i)&&i===ctx.me&&RL&&!PT.auto)?RL.p:s.pp[i];
        if(h==null){const sh=rkShake(pm,b),j=sh>0?Math.sin(gt*55+i)*.09*sh:0;this.rocket(m,x,.3,z,i,j);
          if(pm>0){m.box(null,x-.8,.3,z+.55,x-.6,.3+pm*1.4,z+.65,[.2,.85,.3]);}
          m.box(null,x-1.1,.3,z+.5,x-.9,1.1,z+.7,[.3,.3,.32]);}
        else if(h<0){this.rocket(m,x-.2,.6,z,i,0,-1.5);m.box(null,x-.5,.3,z-.5,x+.5,.42,z+.5,[.2,.2,.2]);}
        else{const u=clamp((t-s.lt[i])/RK.fly,0,1),e=1-(1-u)*(1-u),hh=Math.min(10,h*.1),y=.3+e*hh;if(h>0)this.rocket(m,x,y,z,i,0);
          if(h>0&&u<1){for(let q=0;q<3;q++){const fy=y-.3-q*.35-Math.random()*.2;m.box(null,x-.18+q*.03,fy,z-.18,x+.18-q*.03,fy+.3,z+.18,q?[1,.6,.15]:[1,.9,.3]);}}
          else if(h===0)this.rocket(m,x,.3,z,i,0);}
        if(ctx.isBot(i)){const on=ctx.B&&ctx.B[i]&&ctx.B[i].on,a=on?Math.sin(gt*16+i)*.5:0;PT.drawBot(m,i,x-1.3,0,z+.6,PI,{la:-1.2+a,ra:-1.2+a});}});}  ,reward(ctx,res,me){if(ctx.s.h[me].some(h=>h>=85))give('pty_rakete');}
  });

  /* ============================================================
     44  Gold-Waage: jeder hat eine eigene Waage. Leg die Gold-Säcke so, dass sie gerade bleibt.
     Je weiter außen, desto stärker kippt sie. Kippt sie: ein Herz weg und die Waage ist leer.
     Die Säcke kommen für alle in der gleichen Reihenfolge. Der Gastgeber rechnet.
     ============================================================ */
  const WG={T:60,tol:6,cap:3,hearts:3,tmr:[5,3],pause:1.2,full:5,heart:3,pos:[-4,-3,-2,-1,1,2,3,4],gap:.44};
  const WGX=[57.5,62,66.5,71],WGZ=15.8;
  const wgT=m=>m.reduce((a,w,k)=>a+w*WG.pos[k],0);
  let WL=null;
  PT.add({id:'waage',nr:44,name:'Gold-Waage',col:'#f4c430',ui:true,time:WG.T,drawBots:true,
    get spots(){return WGX.map(x=>({x,z:WGZ-1.3,yaw:PI}));},
    cam(){return G.touch?{x:64,y:2.2,z:27,yaw:0,pitch:.02}:PT.CAM_STAGE;},
    goal:'Leg die Gold-Säcke so auf deine Waage, dass sie nicht kippt.',
    short:'Gold-Säcke legen, Waage gerade halten',desc:'Jeder hat eine Waage. Du bekommst Gold-Säcke mit 1 bis 4 Kilo. Leg sie links oder rechts auf. Je weiter außen, desto stärker kippt die Waage. Der Zeiger muss im grünen Feld bleiben! Jedes Kilo bringt einen Punkt. Kippt die Waage, ist ein Herz weg. Wer am Ende noch Herzen hat, bekommt Extra-Punkte.',
    pc:'Mit der Maus auf einen Platz zeigen (dann siehst du, wie die Waage kippt) und klicken. Oder A und D wählen, Leertaste legt ab. Tasten 1 bis 8 legen sofort.',touch:'Tippe auf einen Platz: Du siehst, wie die Waage kippt. Tippe nochmal (oder „Ablegen“), dann liegt der Sack.',
    keys:{KeyA:'mv:-1',ArrowLeft:'mv:-1',KeyD:'mv:1',ArrowRight:'mv:1',Space:'go',Enter:'go',Digit1:'q:0',Digit2:'q:1',Digit3:'q:2',Digit4:'q:3',Digit5:'q:4',Digit6:'q:5',Digit7:'q:6',Digit8:'q:7'},
    fmt(v,i,ctx){return ctx&&ctx.s.h?v+' Punkte · '+ctx.s.h[i]+(ctx.s.h[i]===1?' Herz':' Herzen'):v+' Punkte';},
    chip(v,i,ctx){return ctx&&ctx.s.h?v+' '+(ctx.s.h[i]>0?'♥'.repeat(ctx.s.h[i]):'raus'):v+'';},
    start(ctx){const w=[];for(let k=0;k<160;k++)w.push(1+Math.floor(Math.random()*(k<6?3:4)));ctx.st.w=w;
      const n=ctx.pl.length;ctx.s.m=ctx.pl.map(()=>new Array(8).fill(0));ctx.s.c=ctx.pl.map(()=>new Array(8).fill(0));ctx.s.k=new Array(n).fill(0);
      ctx.s.h=new Array(n).fill(WG.hearts);ctx.s.pz=new Array(n).fill(0);ctx.s.dl=new Array(n).fill(WG.tmr[0]);ctx.s.tp=new Array(n).fill(-9);ctx.s.ls=new Array(n).fill(-1);
      ctx.B=ctx.pl.map(()=>({nt:rnd(1,2)}));},
    enter(ctx){WL={sel:-1,hov:-1,sig:''};const pv=e=>{const b=e.target.closest&&e.target.closest('[data-pa^="s:"]');if(WL)WL.hov=b?+b.dataset.pa.slice(2):-1;};
      const el=ctx.el;if(el){el.addEventListener('pointerover',pv);el.addEventListener('pointerout',pv);}ctx._wgOff=()=>{if(el){el.removeEventListener('pointerover',pv);el.removeEventListener('pointerout',pv);}};},
    leave(ctx){if(ctx._wgOff)ctx._wgOff();ctx._wgOff=null;WL=null;P.pose=null;},
    tmr(t){return WG.tmr[0]+(WG.tmr[1]-WG.tmr[0])*clamp(t/WG.T,0,1);},
    localAct(ctx,a,v){if(!/^(mv|go|s|q)$/.test(a))return false;if(ctx.me<0||PT.auto||!WL)return true;const s=ctx.s,me=ctx.me;
      if(a==='mv'){WL.sel=WL.sel<0?(+v>0?4:3):clamp(WL.sel+(+v>0?1:-1),0,7);G.beep(440,.03,'triangle',.02);return true;}
      let k=a==='go'?WL.sel:+v;if(!(k>=0&&k<8))return true;
      if(a==='s'&&G.touch&&WL.sel!==k){WL.sel=k;G.beep(440,.03,'triangle',.02);return true;}   /* Handy: erst zeigen, dann ablegen */
      if(s.c[me][k]>=WG.cap){G.toast('Da liegen schon '+WG.cap+' Säcke. Nimm einen anderen Platz.');return true;}
      WL.sel=k;ctx.act('p',k);return true;},
    place(ctx,i,k){const s=ctx.s,t=ctx.t;if(s.h[i]<=0||t<s.pz[i]||!(k>=0&&k<8)||s.c[i][k]>=WG.cap)return false;
      const w=ctx.st.w[s.k[i]%ctx.st.w.length];s.k[i]++;s.m[i][k]+=w;s.c[i][k]++;s.ls[i]=k;
      const T=wgT(s.m[i]);
      if(Math.abs(T)>WG.tol){s.h[i]--;s.tp[i]=+t.toFixed(2);s.m[i]=new Array(8).fill(0);s.c[i]=new Array(8).fill(0);s.pz[i]=+(t+WG.pause).toFixed(2);ctx.fx({k:'tip',i,d:Math.sign(T)});
        if(ctx.s.h.every(h=>h<=0))ctx.finish();}
      else{s.sc[i]+=w;ctx.fx({k:'put',i,w});if(s.c[i].every(c=>c>=WG.cap)){s.sc[i]+=WG.full;s.m[i]=new Array(8).fill(0);s.c[i]=new Array(8).fill(0);s.pz[i]=+(t+.6).toFixed(2);ctx.fx({k:'full',i});}}
      s.dl[i]=+(Math.max(t,s.pz[i])+this.tmr(t)).toFixed(2);return true;},
    input(ctx,i,a,v){if(a==='p')this.place(ctx,i,+v|0);},
    update(ctx,dt){const s=ctx.s,t=ctx.t;
      ctx.pl.forEach((p,i)=>{if(s.h[i]<=0)return;
        if(t>s.dl[i]&&t>=s.pz[i]){const free=[];for(let k=0;k<8;k++)if(s.c[i][k]<WG.cap)free.push(k);ctx.fx({k:'late',i});this.place(ctx,i,free.length?pick(free):0);return;}
        if(!ctx.isBot(i)||t<s.pz[i])return;const B=ctx.B[i],sk=ctx.skill(i);B.nt-=dt;if(B.nt>0)return;B.nt=rnd(1.1,2)*(1.6-sk);
        const w=ctx.st.w[s.k[i]%ctx.st.w.length],T=wgT(s.m[i]),opt=[];for(let k=0;k<8;k++)if(s.c[i][k]<WG.cap)opt.push(k);if(!opt.length)return;
        let k;if(Math.random()<.58+.4*sk){const safe=opt.filter(q=>Math.abs(T+w*WG.pos[q])<=WG.tol);k=safe.length?safe.sort((a,b)=>Math.abs(T+w*WG.pos[a])-Math.abs(T+w*WG.pos[b])+rnd(-1.5,1.5)*(1-sk))[0]:pick(opt);}
        else k=pick(opt);this.place(ctx,i,k);});
      if(s.h.every(h=>h<=0))ctx.finish();},
    end(ctx){return ctx.s.sc.map((v,i)=>v+WG.heart*Math.max(0,ctx.s.h[i]));},
    local(ctx){const s=ctx.s;if(!s.m||!WL)return;const me=ctx.me,t=ctx.t;
      remotePose(ctx,()=>({la:-.9,ra:-.9}));
      if(me<0){ctx.ui('');return;}
      if(PT.auto)WL.sel=s.ls[me];
      const w=ctx.st.w[s.k[me]%ctx.st.w.length],T=wgT(s.m[me]),sh=WL.hov>=0&&!G.touch?WL.hov:WL.sel,out=s.h[me]<=0,wait=t<s.pz[me];
      const gT=sh>=0&&s.c[me][sh]<WG.cap?T+w*WG.pos[sh]:null,R=WG.tol+6,pc=v=>(50+clamp(v,-R,R)/R*50).toFixed(1)+'%';
      const left=Math.max(0,s.dl[me]-Math.max(t,s.pz[me]));
      P.pose={la:-.9,ra:-.9};
      const frame='<div class="ptP2 ptWg"><div class="mi" data-k="i"></div><div class="ga"><b class="zn" style="left:'+pc(-WG.tol)+';right:calc(100% - '+pc(WG.tol)+')"></b><i class="nd"></i><i class="gh"></i></div>'+
        '<div class="sl">'+WG.pos.map((p,k)=>(k===4?'<span class="pv">▲</span>':'')+'<button type="button" data-pa="s:'+k+'"><b>'+Math.abs(p)+'</b><small data-k="c'+k+'"></small></button>').join('')+
        (G.touch?'<button type="button" class="wgGo" data-pa="go">Ab-<br>legen</button>':'')+'</div></div>';
      const parts={i:out?'<b class="bad">Keine Herzen mehr. Du bist raus!</b>':wait?'<b class="bad">Gekippt! Gleich geht es weiter …</b>':
        'Sack: <b class="wgB">'+w+' kg</b> · '+'♥'.repeat(s.h[me])+'<span style="opacity:.35">'+'♥'.repeat(WG.hearts-s.h[me])+'</span> · noch <b>'+Math.ceil(left)+' s</b>'+(gT!=null?' · '+(Math.abs(gT)>WG.tol?'<b class="bad">Da kippt sie!</b>':'<b class="ok">Da hält sie.</b>'):'')};
      for(let k=0;k<8;k++)parts['c'+k]='●'.repeat(s.c[me][k])+'<span style="opacity:.3">'+'●'.repeat(WG.cap-s.c[me][k])+'</span>';
      panel(ctx,frame,parts);
      const el=ctx.el;if(!el)return;const nd=el.querySelector('.nd'),gh=el.querySelector('.gh');if(nd)nd.style.left=pc(T);
      if(gh){gh.hidden=gT==null||out||wait;if(gT!=null){gh.style.left=pc(gT);gh.classList.toggle('bad',Math.abs(gT)>WG.tol);}}
      const sig=sh+'|'+s.c[me].join('')+'|'+out;if(sig!==WL.sig){WL.sig=sig;el.querySelectorAll('[data-pa^="s:"]').forEach((b,k)=>{b.classList.toggle('on',k===sh);b.classList.toggle('full',s.c[me][k]>=WG.cap);b.disabled=out;});}},
    onEv(ctx,ev){const me=ev.i===ctx.me,x=WGX[ev.i%4];
      if(ev.k==='tip'){G.noise(.4,me?.16:.05,350);G.puff(x+ev.d*1.5,.6,WGZ,[1,.8,.2],18);if(me)G.toast('Die Waage ist gekippt! Ein Herz weg.');}
      else if(ev.k==='put'){G.beep(500+ev.w*90,.06,'triangle',me?.04:.012);if(me)G.floatText(x,2.6,WGZ,'+'+ev.w,'gain');}
      else if(ev.k==='full'){G.beep(988,.2,'triangle',.05);if(me)G.banner('Waage voll! +'+WG.full);}
      else if(ev.k==='late'&&me)G.toast('Zu langsam! Der Sack plumpst irgendwohin.');},
    render(ctx,m){const s=ctx.s;if(!s.m)return;const t=ctx.t,gt=G.time;
      ctx.pl.forEach((p,i)=>{const x=WGX[i%4],z=WGZ,T=wgT(s.m[i]),tip=t-s.tp[i]<WG.pause,ang=tip?0:-clamp(T/WG.tol,-1.4,1.4)*.2;
        m.box(null,x-.6,0,z-.4,x+.6,.15,z+.4,[.45,.3,.15]);m.box(null,x-.12,.15,z-.12,x+.12,1.1,z+.12,[.6,.45,.2]);m.box(null,x-.25,1.05,z-.2,x+.25,1.25,z+.2,[1,.8,.2]);
        const b=M.mul(M.tr(x,1.25,z),M.rz(ang));m.box(b,-1.95,0,-.18,1.95,.12,.18,[.75,.5,.22]);
        WG.pos.forEach((q,k)=>{const xx=q*WG.gap;m.box(b,xx-.04,.12,.16,xx+.04,.15,.2,[.3,.2,.1]);for(let c=0;c<s.c[i][k];c++){const y=.12+c*.32,r=.15+Math.min(.06,s.m[i][k]/s.c[i][k]*.015);m.box(b,xx-r,y,-r,xx+r,y+.28,r,[.86,.66,.2]);m.box(b,xx-.05,y+.28,-.05,xx+.05,y+.34,.05,[.6,.4,.15]);}});
        if(tip){const u=(t-s.tp[i])/WG.pause;for(let c=0;c<4;c++){const fx=x+(c-1.5)*.7,fy=Math.max(.1,1.4-u*u*4+c*.1);m.box(null,fx-.15,fy,z+.3-.15,fx+.15,fy+.28,z+.3+.15,[.86,.66,.2]);}}
        m.box(null,x-.5,.15,z+.32,x-.5+1*(s.h[i]/WG.hearts),.22,z+.42,[.95,.25,.3]);
        if(ctx.isBot(i))PT.drawBot(m,i,x,0,z-1.3,0,{la:-.9+Math.sin(gt*2+i)*.1,ra:-.9});});},
    reward(ctx,res,me){if(ctx.s.h[me]===WG.hearts&&ctx.s.sc[me]>=30)give('pty_waage');}
  });

  /* ============================================================
     45  Wind-Ballon: jeder fliegt einen Heißluftballon. Jeder Tipp pustet ihn in eine Richtung, der Wind treibt ihn weiter.
     Flieg durch die Ringe (+1) und in den Wolken-Hafen oben (+4), dann geht es unten wieder los.
     Vögel und der Zombie auf der Wolke schubsen dich weg (−1). Der Gastgeber rechnet.
     ============================================================ */
  const WB={T:60,alt:4.2,area:{x0:51,z0:12.6,x1:77,z1:35.4},imp:3.1,cd:.22,drag:.85,vmax:5.6,ringR:1.3,rings:8,goal:{x:64,z:14.4,r:2.3},goalPts:4,stun:1.2,inv:1,
    birdR:1,birds:[[19.5,.11,0],[24.5,.085,.5],[29.5,.13,.25]],cloudR:1.8,cloudSp:1.2,wind:[.5,1.4],windEvery:7};
  const WBX=[56,61,67,72],WBZ=33.6;
  const DIRS=[[0,-1],[1,0],[0,1],[-1,0]];
  const wbBird=(k,t)=>{const b=WB.birds[k],u=(t*b[1]+b[2])%1,tri=u<.5?u*2:2-u*2;return{x:WB.area.x0+1+tri*(WB.area.x1-WB.area.x0-2),z:b[0],dir:u<.5?1:-1};};
  const wbArrow=a=>{const d=Math.round(((a%(2*PI))+2*PI)%(2*PI)/(PI/4))%8;return['↓','↘','→','↗','↑','↖','←','↙'][d];};   /* Winkel: 0 = +z (nach unten auf dem Bild) */
  PT.add({id:'wind',nr:45,name:'Wind-Ballon',col:'#7fc8f8',ui:true,time:WB.T,drawBots:true,noStage:true,
    cam(){return G.touch?{x:64,y:33,z:36.5,yaw:0,pitch:-1.28}:{x:64,y:27,z:34,yaw:0,pitch:-1.3};},
    goal:'Puste deinen Ballon durch die Ringe und in den Wolken-Hafen.',
    short:'Ballon pusten, durch Ringe fliegen',desc:'Du fliegst einen Heißluftballon. Jeder Tipp pustet ihn ein Stück in diese Richtung. Der Wind treibt ihn aber auch weg! Flieg durch die Ringe (1 Punkt) und dann in den Wolken-Hafen oben (4 Punkte). Danach startest du unten neu. Vögel und der Zombie auf der Wolke schubsen dich weg, das kostet einen Punkt.',
    pc:'Pusten mit W A S D oder den Pfeiltasten. Oder die Knöpfe klicken.',touch:'Tippe auf die Pfeil-Knöpfe, um zu pusten.',
    keys:{KeyW:'g:0',ArrowUp:'g:0',KeyD:'g:1',ArrowRight:'g:1',KeyS:'g:2',ArrowDown:'g:2',KeyA:'g:3',ArrowLeft:'g:3'},
    fmt(v,i,ctx){return ctx&&ctx.s.lp?v+' Punkte ('+ctx.s.lp[i]+'× im Hafen)':v+' Punkte';},
    where(ctx,i){const b=ctx.s.b&&ctx.s.b[i];return b?{x:b.x,z:b.z,y:WB.alt+2.4}:null;},
    start(ctx){const A=WB.area,r=[];let g=0;while(r.length<WB.rings&&g++<400){const x=rnd(A.x0+2.5,A.x1-2.5),z=rnd(17.5,31);
        if(r.some(q=>hyp(q[0]-x,q[1]-z)<4.2))continue;if(WB.birds.some(b=>Math.abs(b[0]-z)<1.1))continue;r.push([+x.toFixed(2),+z.toFixed(2)]);}
      ctx.st.r=r;const n=ctx.pl.length;
      ctx.s.b=ctx.pl.map((p,i)=>({x:WBX[i%4],z:WBZ,vx:0,vz:0,st:0,g:0}));ctx.s.lp=new Array(n).fill(0);ctx.s.wa=PI/2;ctx.s.ws=.8;ctx.s.c={x:64,z:22};ctx.s.gu=new Array(n).fill(-9);
      ctx.H={cd:new Array(n).fill(0),iv:new Array(n).fill(0),wn:WB.windEvery,ct:{x:64,z:22,tt:0}};ctx.B=ctx.pl.map(()=>({nt:rnd(.2,.6)}));},
    gust(ctx,i,d){const s=ctx.s,b=s.b[i],H=ctx.H;if(!b||b.st>0||H.cd[i]>0||!(d>=0&&d<4))return false;H.cd[i]=WB.cd;b.vx+=DIRS[d][0]*WB.imp;b.vz+=DIRS[d][1]*WB.imp;s.gu[i]=+ctx.t.toFixed(2);return true;},
    input(ctx,i,a,v){if(a==='g')this.gust(ctx,i,+v|0);},
    hit(ctx,i,fx,fz){const s=ctx.s,b=s.b[i],H=ctx.H;if(H.iv[i]>0||b.st>0)return;const dx=b.x-fx,dz=b.z-fz,l=hyp(dx,dz)||1;b.vx=dx/l*4.5;b.vz=dz/l*4.5;b.st=WB.stun;H.iv[i]=WB.stun+WB.inv;
      s.sc[i]=Math.max(0,s.sc[i]-1);ctx.fx({k:'bump',i,x:b.x,z:b.z});},
    update(ctx,dt){const s=ctx.s,H=ctx.H,A=WB.area,t=ctx.t,r=ctx.st.r;
      H.wn-=dt;if(H.wn<=0){H.wn=WB.windEvery;s.wa=+rnd(0,2*PI).toFixed(2);s.ws=+rnd(WB.wind[0],WB.wind[1]).toFixed(2);ctx.fx({k:'wind'});}
      const wx=Math.sin(s.wa)*s.ws,wz=Math.cos(s.wa)*s.ws;
      {const q=H.ct;q.tt-=dt;if(q.tt<=0||hyp(q.x-s.c.x,q.z-s.c.z)<.4){q.tt=rnd(3,6);q.x=rnd(A.x0+3,A.x1-3);q.z=rnd(18,30);}PT.moveTo(s.c,q.x,q.z,WB.cloudSp,dt);delete s.c.yaw;delete s.c.w;}
      const birds=WB.birds.map((b,k)=>wbBird(k,t));
      ctx.pl.forEach((p,i)=>{const b=s.b[i];
        if(ctx.isBot(i)&&b.st<=0){const B=ctx.B[i],sk=ctx.skill(i);B.nt-=dt;if(B.nt<=0){B.nt=WB.cd/(.32+.6*sk)*rnd(.85,1.25);
          let tx=WB.goal.x,tz=WB.goal.z,bd=99;r.forEach((q,k)=>{if(b.g&(1<<k))return;const d=hyp(q[0]-b.x,q[1]-b.z)+(q[1]>b.z+1?4:0);if(d<bd){bd=d;tx=q[0];tz=q[1];}});
          if(bd>9&&t>WB.T-8){tx=WB.goal.x;tz=WB.goal.z;}
          for(const q of birds){const d=hyp(q.x-b.x,q.z-b.z);if(d<3&&Math.random()<sk){tx=b.x+(b.x-q.x)*2;tz=b.z+(b.z-q.z)*2;}}
          {const d=hyp(s.c.x-b.x,s.c.z-b.z);if(d<3.5&&Math.random()<sk){tx=b.x+(b.x-s.c.x)*2;tz=b.z+(b.z-s.c.z)*2;}}
          const dx=tx-b.x,dz=tz-b.z,l=hyp(dx,dz)||1,want=Math.min(3.4,l*1.2),ex=dx/l*want-b.vx,ez=dz/l*want-b.vz;
          if(hyp(ex,ez)>1.1){let d=0,bv=-99;DIRS.forEach((q,k)=>{const v=q[0]*ex+q[1]*ez;if(v>bv){bv=v;d=k;}});if(Math.random()<.35*(1-sk))d=Math.floor(Math.random()*4);this.gust(ctx,i,d);}}}
        if(H.cd[i]>0)H.cd[i]-=dt;if(H.iv[i]>0)H.iv[i]-=dt;
        if(b.st>0)b.st=Math.max(0,+(b.st-dt).toFixed(2));
        b.vx+=wx*dt;b.vz+=wz*dt;const dr=Math.exp(-WB.drag*dt);b.vx*=dr;b.vz*=dr;const sp=hyp(b.vx,b.vz);if(sp>WB.vmax){b.vx*=WB.vmax/sp;b.vz*=WB.vmax/sp;}
        b.x+=b.vx*dt;b.z+=b.vz*dt;
        if(b.x<A.x0){b.x=A.x0;b.vx=Math.abs(b.vx)*.4;}if(b.x>A.x1){b.x=A.x1;b.vx=-Math.abs(b.vx)*.4;}if(b.z<A.z0){b.z=A.z0;b.vz=Math.abs(b.vz)*.4;}if(b.z>A.z1){b.z=A.z1;b.vz=-Math.abs(b.vz)*.4;}
        r.forEach((q,k)=>{if(b.g&(1<<k))return;if(hyp(q[0]-b.x,q[1]-b.z)<WB.ringR){b.g|=(1<<k);s.sc[i]++;ctx.fx({k:'ring',i,x:q[0],z:q[1]});}});
        if(hyp(WB.goal.x-b.x,WB.goal.z-b.z)<WB.goal.r){s.sc[i]+=WB.goalPts;s.lp[i]++;ctx.fx({k:'goal',i,c:b.g});b.x=WBX[i%4];b.z=WBZ;b.vx=b.vz=0;b.g=0;H.iv[i]=1;}
        for(const q of birds)if(hyp(q.x-b.x,q.z-b.z)<WB.birdR)this.hit(ctx,i,q.x,q.z);
        if(hyp(s.c.x-b.x,s.c.z-b.z)<WB.cloudR)this.hit(ctx,i,s.c.x,s.c.z);
        b.x=+b.x.toFixed(2);b.z=+b.z.toFixed(2);b.vx=+b.vx.toFixed(2);b.vz=+b.vz.toFixed(2);});},
    local(ctx){const s=ctx.s;if(!s.b)return;const me=ctx.me,b=me>=0?s.b[me]:null;
      if(b){P.x=b.x;P.z=b.z;P.y=WB.alt+.25;P.yaw=0;P.pitch=-.3;P.pose=b.st>0?DIZZY:ctx.t-s.gu[me]<.3?{la:-2.7,ra:-2.7}:{la:-.6,ra:-.6};}
      remotePose(ctx,i=>s.b[i]&&s.b[i].st>0?DIZZY:{la:-.6,ra:-.6});
      if(!b){ctx.ui('');return;}
      const got=ctx.st.r.filter((q,k)=>b.g&(1<<k)).length;
      panel(ctx,'<div class="ptP2 ptWb"><div class="mi" data-k="i"></div><div class="row"><button type="button" class="b3" data-pa="g:3">◀</button><button type="button" class="b0" data-pa="g:0">▲</button><button type="button" class="b2" data-pa="g:2">▼</button><button type="button" class="b1" data-pa="g:1">▶</button></div></div>',
        {i:(b.st>0?'<b class="bad">Bumm! Weggeschubst.</b>':'Ringe: <b>'+got+'</b> von '+WB.rings+' · dann in den Hafen oben')+' · Wind <b class="wa">'+wbArrow(s.wa)+'</b>'});},
    onEv(ctx,ev){const me=ev.i===ctx.me;
      if(ev.k==='ring'){G.beep(1047,.08,'triangle',me?.05:.015);G.puff(ev.x,WB.alt+1,ev.z,[1,.9,.3],me?12:5);if(me)G.floatText(ev.x,WB.alt+2,ev.z,'+1','gain');}
      else if(ev.k==='goal'){G.beep(784,.12,'triangle',.05);setTimeout(()=>G.beep(1175,.2,'triangle',.05),120);if(me)G.banner('Im Wolken-Hafen! +'+WB.goalPts);}
      else if(ev.k==='bump'){G.noise(.25,me?.15:.04,500);G.puff(ev.x,WB.alt+2,ev.z,[1,1,1],10);if(me)G.toast('Bumm! Weggeschubst, ein Punkt weg.');}
      else if(ev.k==='wind'){G.noise(.6,.05,900);G.toast('Der Wind dreht!');}},
    render(ctx,m,mt){const s=ctx.s;if(!s.b)return;const t=ctx.t,gt=G.time,A=WB.area,me=ctx.me,myB=me>=0?s.b[me]:null;
      /* Wiese von oben, Startlinie, Hafen */
      m.box(null,A.x0-1,.01,A.z0-1,A.x1+1,.03,A.z1+1,[.42,.72,.36]);
      for(let x=A.x0;x<A.x1;x+=2)m.box(null,x,.03,WBZ+1.2,x+1,.05,WBZ+1.5,[1,1,1]);
      const g=WB.goal;for(let k=0;k<6;k++){const a=k/6*2*PI+gt*.2,x=g.x+Math.cos(a)*1.4,z=g.z+Math.sin(a)*.9;m.box(null,x-.9,WB.alt-.6,z-.7,x+.9,WB.alt+.1,z+.7,[.97,.98,1]);}
      m.box(null,g.x-.05,WB.alt,g.z-.05,g.x+.05,WB.alt+2.4,g.z+.05,[.4,.3,.2]);m.box(null,g.x+.05,WB.alt+1.8,g.z-.03,g.x+.9,WB.alt+2.35,g.z+.03,[.95,.3,.25]);
      PT.ring(m,g.x,g.z,g.r,[1,.85,.2],.06);
      /* Ringe (eigene geholte sind blass) */
      ctx.st.r.forEach((q,k)=>{const have=myB&&(myB.g&(1<<k)),c=have?[.6,.6,.6]:[1,.8,.15],y=WB.alt+1.1+Math.sin(gt*2+k)*.12,R=WB.ringR,b=M.mul(M.tr(q[0],y,q[1]),M.ry(gt*.5+k));
        for(let j=0;j<8;j++){const a=j/8*2*PI,bb=M.mul(b,M.mul(M.tr(Math.cos(a)*R,0,Math.sin(a)*R),M.ry(-a-PI/2)));m.box(bb,-.5,-.08,-.08,.5,.08,.08,c);}
        mt.box(null,q[0]-.4,.04,q[1]-.4,q[0]+.4,.06,q[1]+.4,[0,0,0],.2);});
      /* Vögel */
      WB.birds.forEach((bd,k)=>{const q=wbBird(k,t),y=WB.alt+1.4,fl=Math.sin(gt*14+k)*.35,yw=q.dir>0?PI/2:-PI/2,b=M.mul(M.tr(q.x,y,q.z),M.ry(yw));
        m.box(b,-.18,-.15,-.4,.18,.15,.4,[.25,.25,.3]);m.box(b,-.12,-.05,.38,.12,.15,.56,[.25,.25,.3]);m.box(b,-.05,-.02,.56,.05,.05,.72,[1,.7,.1]);
        m.box(M.mul(b,M.rz(fl)),.15,0,-.2,.9,.06,.2,[.3,.3,.36]);m.box(M.mul(b,M.rz(-fl)),-.9,0,-.2,-.15,.06,.2,[.3,.3,.36]);
        mt.box(null,q.x-.6,.04,q.z-.6,q.x+.6,.06,q.z+.6,[0,0,0],.25);});
      /* Zombie auf der Wolke */
      {const c=s.c,y=WB.alt+.3;for(let k=0;k<5;k++){const a=k/5*2*PI,x=c.x+Math.cos(a)*.9,z=c.z+Math.sin(a)*.7;m.box(null,x-.8,y-.5,z-.6,x+.8,y+.2,z+.6,[.82,.84,.9]);}
        PT.drawZ(m,c.x,y+.2,c.z,Math.sin(gt)*.6,{la:-2.6+Math.sin(gt*4)*.4,ra:-2.6-Math.sin(gt*4)*.4});mt.box(null,c.x-1.6,.04,c.z-1.3,c.x+1.6,.06,c.z+1.3,[0,0,0],.25);}
      /* Ballons */
      ctx.pl.forEach((p,i)=>{const b=s.b[i];if(!b)return;const col=PRGB[i%4],wob=b.st>0?Math.sin(gt*20)*.25:0,y=WB.alt,bx=b.x,bz=b.z;
        m.box(null,bx-.5,y-.3,bz-.5,bx+.5,y+.45,bz+.5,[.6,.4,.2]);m.box(null,bx-.55,y+.35,bz-.55,bx+.55,y+.45,bz+.55,[.45,.28,.12]);
        for(const d of[[-.45,-.45],[.45,-.45],[-.45,.45],[.45,.45]])m.box(null,bx+d[0]-.02,y+.45,bz+d[1]-.02,bx+d[0]+.02,y+1.7,bz+d[1]+.02,[.3,.25,.2]);
        const eb=M.mul(M.tr(bx,y+2.9,bz),M.rz(wob));const L=[[.7,-1.2],[1.05,-.75],[1.2,-.25],[1.2,.25],[1.05,.75],[.75,1.15],[.4,1.4]];
        L.forEach((q,k)=>{const w=q[0],y0=q[1],y1=k+1<L.length?L[k+1][1]:1.55;m.box(eb,-w,y0,-w,w,y1,w,k%2?[1,1,1]:col);});
        mt.box(null,bx-1.1,.04,bz-1.1,bx+1.1,.06,bz+1.1,[0,0,0],.22);
        if(i===me)PT.ring(m,bx,bz,1.35,[1,1,1],.07);
        if(ctx.isBot(i))PT.drawBot(m,i,bx,y+.25,bz,0,{s:.8,la:ctx.t-s.gu[i]<.3?-2.7:-.6,ra:ctx.t-s.gu[i]<.3?-2.7:-.6});
        if(ctx.t-s.gu[i]<.25){for(let k=0;k<3;k++){const u=(ctx.t-s.gu[i])*4+k*.2;mt.box(null,bx-b.vx*u*.2-.2,y+2.6,bz-b.vz*u*.2-.2,bx-b.vx*u*.2+.2,y+3,bz-b.vz*u*.2+.2,[1,1,1],.4);}}});
      /* Wind-Striche */
      const wx=Math.sin(s.wa),wz=Math.cos(s.wa);for(let k=0;k<10;k++){const u=((gt*.35*(s.ws||1))+k*.137)%1,x0=A.x0+((k*7.7)%(A.x1-A.x0)),z0=A.z0+((k*4.3)%(A.z1-A.z0));
        const x=clamp(x0+wx*u*8,A.x0,A.x1),z=clamp(z0+wz*u*8,A.z0,A.z1),b=M.mul(M.tr(x,WB.alt+3.2,z),M.ry(s.wa));mt.box(b,-.04,0,-.6,.04,.04,.6,[1,1,1],.45);}},
    reward(ctx,res,me){if(ctx.s.lp[me]>=3)give('pty_ballon');}
  });

  /* ================= Aussehen ================= */
  G.css(`
#ptOv .ptSmall.kr0{background:rgba(90,40,120,.92)}#ptOv .ptSmall.kr1{background:rgba(150,40,30,.92)}
#ptOv .ptMu .pr,#ptOv .ptRk .mt{position:relative;height:16px;border-radius:9px;background:#2b2140;border:2px solid #0b0f0c;overflow:hidden;margin:0 0 6px}
#ptOv .ptMu .pr i,#ptOv .ptRk .mt i{position:absolute;left:0;top:0;bottom:0;width:0;background:#e8dcc0;transition:width .08s}
#ptOv .ptRk .mt{height:22px}#ptOv .ptRk .mt span{position:absolute;right:8px;top:0;font-size:13px;line-height:18px;font-weight:900}
#ptOv .ptMu .row,#ptOv .ptWb .row{display:flex;gap:10px;align-items:stretch;justify-content:center}
#ptOv .ptMu .lr{flex:1;min-height:76px!important;font-size:38px!important;background:#c9a96a!important;color:#2a1d00!important}
#ptOv .ptMu .zz{min-width:120px;min-height:76px!important;font-size:18px!important;background:#555!important;opacity:.6}
#ptOv .ptMu .zz.hot{background:#ffd24a!important;color:#2a1d00!important;opacity:1;animation:ptHot .3s infinite alternate}
#ptOv .ptMu.stop{box-shadow:0 0 0 4px #ff5a3c}
#ptOv .ptRk .rkPump{touch-action:none;user-select:none;-webkit-user-select:none;min-width:300px}
#ptOv .ptWg .ga{position:relative;height:22px;border-radius:9px;background:#5a2a2a;border:2px solid #0b0f0c;margin:0 0 6px;overflow:hidden}
#ptOv .ptWg .ga .zn{position:absolute;top:0;bottom:0;background:#3c8a3c}
#ptOv .ptWg .ga i{position:absolute;top:0;bottom:0;width:6px;margin-left:-3px;background:#fff;border-radius:3px}
#ptOv .ptWg .ga i.gh{background:rgba(159,232,112,.85);box-shadow:0 0 8px #9fe870}#ptOv .ptWg .ga i.gh.bad{background:rgba(255,90,60,.9);box-shadow:0 0 8px #ff5a3c}
#ptOv .ptWg .sl{display:flex;gap:5px;align-items:stretch;justify-content:center}
#ptOv .ptWg .sl button{flex:1;min-height:62px!important;padding:2px!important;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#8a6a2a!important;color:#fff!important}
#ptOv .ptWg .sl button b{font-size:22px;line-height:1}#ptOv .ptWg .sl button small{font-size:11px;letter-spacing:1px}
#ptOv .ptWg .sl button.on{background:#ffd24a!important;color:#2a1d00!important;box-shadow:0 0 0 3px #fff}
#ptOv .ptWg .sl button.full{opacity:.5}
#ptOv .ptWg .sl .pv{align-self:center;font-size:20px;color:#ffd24a}
#ptOv .ptWg .wgB{color:#ffd24a;font-size:19px}#ptOv .ptWg .sl .wgGo{flex:1.5;background:#58b368!important;color:#0d240f!important;font-size:15px!important;line-height:1.1}
#ptOv .ptWb .row button{flex:1;min-height:70px!important;font-size:34px!important;background:#3f8fe0!important}
#ptOv .ptWb .wa{font-size:20px;color:#bfe6ff}
body.touch #ptOv .ptMu .lr,body.touch #ptOv .ptMu .zz{min-height:62px!important}
body.touch #ptOv .ptWg .sl button{min-height:50px!important}body.touch #ptOv .ptWg .sl button b{font-size:18px}
body.touch #ptOv .ptWg .ga{height:16px;margin-bottom:4px}
body.touch #ptOv .ptWb{background:none;border:0;padding:0}body.touch #ptOv .ptWb .mi{display:inline-block;background:rgba(20,14,32,.88);border-radius:10px;padding:2px 10px;margin:0 0 4px}
body.touch #ptOv .ptWb .row{justify-content:space-between;gap:8px}body.touch #ptOv .ptWb .row button{flex:0 0 84px;min-height:62px!important}
body.touch #ptOv .ptWb .b3{order:1}body.touch #ptOv .ptWb .b1{order:2;margin-right:auto}body.touch #ptOv .ptWb .b0{order:3;margin-left:auto}body.touch #ptOv .ptWb .b2{order:4}
body.touch #ptOv .ptRk{display:grid;grid-template-columns:1fr auto;gap:4px 8px;align-items:center}body.touch #ptOv .ptRk .mi{grid-column:1/3}
body.touch #ptOv .ptRk .mt{margin:0}body.touch #ptOv .ptRk .rkPump{min-width:190px;min-height:56px!important}
body.touch #ptOv .ptMu .pr{height:10px;margin-bottom:4px}
`);

  /* ================= Sticker und Erfolge ================= */
  try{const A=SH.album;if(A&&A.def){A.def('pty_krake','Kraken-Tänzer','#9b59d0',false,'Party');A.def('pty_mumie','Mumien-Meister','#e8dcc0',false,'Party');
    A.def('pty_rakete','Raketen-Profi','#ff7043',false,'Party');A.def('pty_waage','Gold-Händler','#f4c430',true,'Party');A.def('pty_ballon','Ballon-Kapitän','#7fc8f8',false,'Party');}}catch(e){}
  if(G.achDef){
    G.achDef('ptKraken','Kraken-Tänzer','Schaffe 15 Krakenarme ohne einen Treffer',()=>(data().krakenClean||0)>=1,2);
    G.achDef('ptSand','Wüstenläufer','Sammle 12 Sterne beim Treibsand',()=>(data().hi.treibsand||0)>=12,2);
    G.achDef('ptMumie','Mumien-Meister','Wickle deine Mumie ganz fertig',()=>(data().hi.mumie||0)>=MU.fin,2);
    G.achDef('ptRakete','Raketen-Profi','Schaffe 300 Meter beim Raketen-Start',()=>(data().hi.rakete||0)>=300,2);
    G.achDef('ptWaage','Gold-Händler','Schaffe 40 Punkte bei der Gold-Waage',()=>(data().hi.waage||0)>=40,2);
    G.achDef('ptWind','Ballon-Kapitän','Schaffe 15 Punkte beim Wind-Ballon',()=>(data().hi.wind||0)>=15,2);
  }
});
