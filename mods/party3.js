/* Mod „party3“ (13.12.): Party-Spiele 34 bis 39 (Paket 3, erster Teil). Braucht mods/party.js (G.shared.party).
   34 Lava-Boden, 35 Kisten-Schubser, 36 Zombie-Taxi, 37 Gehirn-Golf, 38 Paket-Band, 39 Pfannkuchen-Turm.
   Alle Zahlen sind Vorschläge. Bauplan eines Spiels: siehe MODS.md „Party-Insel“.
   Belohnung (Münzen, XP, Tageslimit) macht das Party-Gerüst (base() in party.js), hier wird nichts selbst ausgezahlt. */
MVZ.mod('party3',function(G){
  'use strict';
  const PT=G.shared.party;if(!PT)return;
  const {P,M}=G,SH=G.shared,hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd,PI=Math.PI;
  const FIELD=PT.FIELD,FC=PT.FC;
  const pick=a=>a[Math.floor(Math.random()*a.length)];
  const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));const t=a[i];a[i]=a[j];a[j]=t;}return a;};
  const facing=(x,z,tx,tz)=>Math.atan2(tx-x,-(tz-z));    // Spieler-Blick (P.yaw): vorwärts ist (sin, -cos)
  const LANES=[53.5,60.5,67.5,74.5];
  const data=()=>PT.data();
  const give=id=>{try{SH.album&&SH.album.give(id);}catch(e){}};
  const glow=(c,k)=>{const l=G.MOD.light,f=k||1;return[c[0]*f/Math.max(.15,l[0]),c[1]*f/Math.max(.15,l[1]),c[2]*f/Math.max(.15,l[2])];};
  const mix=(a,b,u)=>[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u];
  const gauss=()=>(Math.random()+Math.random()+Math.random()-1.5)/.5;
  function remotePose(ctx,pose){try{ctx.pl.forEach((p,i)=>{if(p.bot||i===ctx.me)return;const r=G.NET.remotes.find(x=>x.id===p.id);if(!r)return;r.pose=pose?Object.assign({},pose):null;r._ptPose=true;});}catch(e){}}
  /* Fenster mit festen Knöpfen (wie Paket 2): frame wird nur neu gebaut, wenn er sich ändert, parts füllt die Stellen mit data-k */
  function panel(ctx,frame,parts){if(ctx._frame!==frame||!ctx.el||!ctx.el.firstChild){ctx._frame=frame;ctx._parts={};ctx.ui(frame);}const el=ctx.el;if(!el)return;
    for(const k in parts){if(ctx._parts[k]===parts[k])continue;ctx._parts[k]=parts[k];const e=el.querySelector('[data-k="'+k+'"]');if(e)e.innerHTML=parts[k];}}
  /* Breite eines Balkens nur setzen, wenn sie sich ändert (kein Neubau des Fensters) */
  function bar(ctx,sel,v,col){const el=ctx.el&&ctx.el.querySelector(sel);if(!el)return;const w=Math.round(clamp(v,0,1)*50)*2+'%';if(el._w!==w){el._w=w;el.style.width=w;}if(col&&el._c!==col){el._c=col;el.style.background=col;}}
  const humanPos=(ctx,i)=>ctx.isBot(i)?(ctx.s.p&&ctx.s.p[i]):ctx.pos(i);
  /* Figur-Drehung (Modell schaut nach +z) aus einer Position: Bots haben schon Figur-Drehung, Menschen Spieler-Drehung */
  const figYaw=(ctx,i,q)=>ctx.isBot(i)?(q.yaw||0):PI-(q.yaw||0);
  /* Kamera für Fenster-Spiele: Punkt (x,y,z) erscheint auf Höhe f (0 oben, 1 unten), damit er über dem Knopf-Fenster liegt. Handy: Knöpfe nehmen fast die halbe Höhe */
  function camAt(x,y,z,dist,pitch,fPc,fTouch){return()=>{const f=G.touch?fTouch:fPc,al=Math.atan((1-2*f)*Math.tan(.61)),d=pitch-al;return{x,y:y+dist*Math.sin(d),z:z+dist*Math.cos(d),yaw:0,pitch:-pitch};};}

  /* ============================================================
     34  Lava-Boden: Felder leuchten rot, dann werden sie kurz zu Lava. Wer auf Lava steht, verliert ein Herz und landet auf einem sicheren Feld.
     Punkte = Sekunden mit Herzen + 5 je übriges Herz. Wird immer schneller.
     ============================================================ */
  const LV={T:60,cols:9,rows:8,cs:3,x0:50.5,z0:12,hp:3,sh:2.5,warn:[2.3,1.15],lava:[1.6,2.4],pause:[.9,.4],first:2.2,max:.62,hpPts:5};
  const LV_N=LV.cols*LV.rows,LV_AREA={x0:LV.x0,z0:LV.z0,x1:LV.x0+LV.cols*LV.cs,z1:LV.z0+LV.rows*LV.cs};
  const lvAt=(x,z)=>{const c=Math.floor((x-LV.x0)/LV.cs),r=Math.floor((z-LV.z0)/LV.cs);return c<0||r<0||c>=LV.cols||r>=LV.rows?-1:r*LV.cols+c;};
  const lvPos=k=>({x:LV.x0+(k%LV.cols+.5)*LV.cs,z:LV.z0+(Math.floor(k/LV.cols)+.5)*LV.cs});
  const LV_START=[[1,6],[7,6],[1,1],[7,1]].map(q=>q[1]*LV.cols+q[0]);
  const LV_BENCH=[{x:55,z:37.4},{x:59,z:37.4},{x:69,z:37.4},{x:73,z:37.4}];
  /* Muster: Reihen, Spalten, Schachbrett, Rand/Mitte, Hälfte, Schräg, Zufall, Kreuz, große Blöcke. Später kommen zufällige Felder dazu. */
  function lvPattern(f,last){let k;do{k=Math.floor(Math.random()*9);}while(k===last);const o=Math.random()<.5?0:1,set=new Array(LV_N).fill(0);
    for(let r=0;r<LV.rows;r++)for(let c=0;c<LV.cols;c++){let on=false;
      switch(k){case 0:on=r%2===o;break;case 1:on=c%2===o;break;case 2:on=(r+c)%2===o;break;
        case 3:on=o?(r===0||r===LV.rows-1||c===0||c===LV.cols-1):(r>=2&&r<=5&&c>=2&&c<=6);break;
        case 4:on=Math.random()<.5?(o?c<4:c>4):(o?r<4:r>=4);break;
        case 5:on=(o?(c+r):(c-r+30))%3===0;break;
        case 6:on=Math.random()<.42;break;
        case 7:on=c===4||r===3||r===4;break;
        default:on=(Math.floor(c/3)+Math.floor(r/3)+o)%2===0;}
      set[r*LV.cols+c]=on?1:0;}
    if(k===4){/* Hälfte: einmal festlegen, nicht je Feld */const side=Math.floor(Math.random()*4);for(let r=0;r<LV.rows;r++)for(let c=0;c<LV.cols;c++)set[r*LV.cols+c]=[c<4,c>4,r<4,r>=4][side]?1:0;}
    if(f>.35)for(let j=0;j<LV_N;j++)if(!set[j]&&Math.random()<.06+.12*f)set[j]=1;
    const on=[];set.forEach((v,j)=>{if(v)on.push(j);});shuffle(on);while(on.length>LV_N*LV.max)set[on.pop()]=0;
    return{k,set};}
  PT.add({id:'lava',nr:34,name:'Lava-Boden',col:'#ff5a1f',time:LV.T,area:LV_AREA,sight:'top',
    goal:'Steh nie auf Lava. Wer am längsten mit Herzen durchhält, gewinnt.',
    short:'Rote Felder werden zu Lava, schnell weg!',desc:'Der Boden hat viele Felder. Felder, die rot blinken, werden gleich zu Lava. Lauf schnell auf ein graues Feld! Lava kostet ein Herz. Du hast drei Herzen. Es wird immer schneller. Für jede Sekunde mit Herzen gibt es einen Punkt, jedes übrige Herz zählt fünf.',
    pc:'Laufen mit W A S D oder den Pfeiltasten. Rennen mit Umschalt, springen mit der Leertaste.',touch:'Laufen mit dem Steuerkreuz. Springen mit „Sprung“.',
    fmt(v,i,ctx){return ctx&&ctx.s.hp?v+' Punkte ('+(ctx.s.hp[i]>0?ctx.s.hp[i]+(ctx.s.hp[i]===1?' Herz':' Herzen')+' übrig':'raus')+')':v+' Punkte';},
    chip(v,i,ctx){return ctx&&ctx.s.hp?(ctx.s.hp[i]>0?'♥'.repeat(ctx.s.hp[i]):'raus')+' '+v:v+'';},
    startPos(ctx,i){const p=lvPos(LV_START[i%4]);return{x:p.x,z:p.z,yaw:facing(p.x,p.z,FC.x,FC.z)};},
    where(ctx,i){const q=ctx.s.p&&ctx.s.p[i];return q?{x:q.x,z:q.z,y:0}:null;},
    start(ctx){const n=ctx.pl.length;ctx.s.g='0'.repeat(LV_N);ctx.s.w=0;ctx.s.hp=new Array(n).fill(LV.hp);ctx.s.sh=new Array(n).fill(0);
      ctx.s.p=ctx.pl.map((p,i)=>{const q=lvPos(LV_START[i%4]);return{x:q.x,z:q.z,yaw:0,w:0};});
      ctx.H={ph:'p',pt:LV.first,set:null,last:-1,al:new Array(n).fill(0)};ctx.B=ctx.pl.map(()=>({w:-1,delay:0,tgt:-1,tt:0}));this.score(ctx);},
    score(ctx){const s=ctx.s;ctx.pl.forEach((p,i)=>{s.sc[i]=Math.floor(ctx.H.al[i])+LV.hpPts*Math.max(0,s.hp[i]);});},
    safe(ctx,x,z,skip){let best=-1,bd=1e9;for(let k=0;k<LV_N;k++){if(ctx.s.g[k]!=='0'||k===skip)continue;const p=lvPos(k),d=hyp(p.x-x,p.z-z);if(d<bd){bd=d;best=k;}}return best<0?LV_START[0]:best;},
    burn(ctx,i,q){const s=ctx.s;s.hp[i]--;s.sh[i]=LV.sh;ctx.fx({k:'burn',i,x:q.x,z:q.z,hp:s.hp[i]});
      if(s.hp[i]<=0){s.sh[i]=0;if(ctx.isBot(i)){const b=LV_BENCH[i%4];Object.assign(s.p[i],{x:b.x,z:b.z,yaw:PI});}ctx.fx({k:'out',i});return;}
      const k=this.safe(ctx,q.x,q.z),p=lvPos(k);
      if(ctx.isBot(i)){s.p[i].x=p.x;s.p[i].z=p.z;ctx.B[i].tgt=-1;}else ctx.fx({k:'tp',i,x:p.x,z:p.z});
},
    update(ctx,dt){const s=ctx.s,H=ctx.H,f=Math.min(1,ctx.t/LV.T),L=a=>a[0]+(a[1]-a[0])*f;
      H.pt-=dt;
      if(H.pt<=0){
        if(H.ph==='p'){const p=lvPattern(f,H.last);H.last=p.k;H.set=p.set;H.ph='w';H.pt=L(LV.warn);s.w++;s.g=p.set.map(v=>v?'1':'0').join('');ctx.fx({k:'warn'});}
        else if(H.ph==='w'){H.ph='l';H.pt=L(LV.lava);s.g=H.set.map(v=>v?'2':'0').join('');ctx.fx({k:'lava'});}
        else{H.ph='p';H.pt=L(LV.pause);s.g='0'.repeat(LV_N);}}
      const calm=s.g.indexOf('1')<0&&s.g.indexOf('2')<0;
      ctx.pl.forEach((p,i)=>{if(s.sh[i]>0)s.sh[i]=Math.max(0,+(s.sh[i]-dt).toFixed(2));if(s.hp[i]>0)H.al[i]+=dt;
        if(!ctx.isBot(i)||s.hp[i]<=0)return;
        const b=s.p[i],B=ctx.B[i],sk=ctx.skill(i),sp=2.5+1.9*sk,k=lvAt(b.x,b.z),danger=k<0||s.g[k]!=='0';
        if(B.w!==s.w){B.w=s.w;B.delay=rnd(.12,.4)+(1-sk)*rnd(.15,.85)+(Math.random()<(1-sk)*.22?1.3:0);B.tgt=-1;}
        if(calm){B.tt-=dt;if(B.tgt<0||B.tt<=0){const c=clamp(k%LV.cols+Math.round(rnd(-1.4,1.4)),1,LV.cols-2),r=clamp(Math.floor(k/LV.cols)+Math.round(rnd(-1.4,1.4)),1,LV.rows-2);B.tgt=r*LV.cols+c;B.tt=rnd(1,2.5);}
          const q=lvPos(B.tgt);if(PT.moveTo(b,q.x,q.z,sp*.45,dt)<.1)b.w=0;return;}
        if(danger||(B.tgt>=0&&s.g[B.tgt]!=='0')){B.delay-=dt;if(B.delay>0){b.w=0;return;}
          if(B.tgt<0||s.g[B.tgt]!=='0'){const opts=[];for(let j=0;j<LV_N;j++)if(s.g[j]==='0'){const q=lvPos(j);opts.push([hyp(q.x-b.x,q.z-b.z),j]);}opts.sort((a,c)=>a[0]-c[0]);
            B.tgt=opts.length?opts[Math.random()<.55+.45*sk?0:Math.min(opts.length-1,1+Math.floor(Math.random()*3))][1]:-1;}
          if(B.tgt>=0){const q=lvPos(B.tgt);PT.moveTo(b,q.x,q.z,sp,dt);}return;}
        const q=lvPos(k);if(PT.moveTo(b,q.x,q.z,sp*.4,dt)<.6)b.w=0;});
      ctx.pl.forEach((p,i)=>{if(s.hp[i]<=0||s.sh[i]>0)return;const q=humanPos(ctx,i);if(!q)return;const k=lvAt(q.x,q.z);
        if(k>=0&&s.g[k]==='2'&&(q.y||0)<.6)this.burn(ctx,i,q);});
      this.score(ctx);
      if(s.hp.every(v=>v<=0))ctx.finish();},
    end(ctx){this.score(ctx);return ctx.s.sc;},
    onEv(ctx,ev){const me=ev.i===ctx.me;
      if(ev.k==='warn')G.beep(520,.09,'square',.03,120);
      else if(ev.k==='lava'){G.noise(.35,.05,260);}
      else if(ev.k==='burn'){G.puff(ev.x,.6,ev.z,[1,.45,.1],18);G.noise(.3,me?.14:.05,700);
        if(me){G.beep(180,.25,'sawtooth',.05,-80);G.toast(ev.hp>0?'Autsch, heiß! Noch '+ev.hp+(ev.hp===1?' Herz.':' Herzen.'):'Keine Herzen mehr. Schau den anderen zu!');}}
      else if(ev.k==='out'&&!me&&ctx.pl[ev.i])G.floatText(FC.x,3,FC.z,ctx.pl[ev.i].name+' ist raus!','dmg');},
    local(ctx){const s=ctx.s;if(ctx.me<0||!s.hp)return;const h=s.hp[ctx.me],k=lvAt(P.x,P.z),st=k>=0?s.g[k]:'0';
      ctx.ui('<div class="ptSmall">'+(h>0?'Herzen: <b class="ptHeart">'+'♥'.repeat(h)+'</b>'+(st==='1'?' · <b class="bad">Weg hier, gleich Lava!</b>':st==='2'?' · <b class="bad">Heiß!</b>':s.sh[ctx.me]>0?' · Schutz':''):'<b class="bad">Du bist raus.</b> Schau den anderen zu!')+'</div>');},
    render(ctx,m,mt){const s=ctx.s;if(!s.g)return;const t=G.time,pul=.5+.5*Math.sin(t*14);
      for(let k=0;k<LV_N;k++){const v=s.g[k],p=lvPos(k),h=LV.cs/2-.06,odd=((k%LV.cols)+Math.floor(k/LV.cols))&1;
        if(v==='2'){m.box(null,p.x-h,.02,p.z-h,p.x+h,.07,p.z+h,glow([1,.42,.05]));
          for(let j=0;j<3;j++){const u=(t*.8+j*.33+k*.17)%1,bx=p.x+Math.sin(k*3.1+j*2)*.9,bz=p.z+Math.cos(k*1.7+j*2.3)*.9,r=.12+.12*u;m.box(null,bx-r,.07,bz-r,bx+r,.07+r*1.4*(1-u),bz+r,glow([1,.8,.2]));}
          if(mt)mt.box(null,p.x-h,.08,p.z-h,p.x+h,.9,p.z+h,glow([1,.35,.05],.8),.18);}
        else{const base=odd?[.6,.58,.56]:[.52,.5,.49],c=v==='1'?mix(base,[1,.3,.08],.35+.55*pul):base;
          m.box(null,p.x-h,.02,p.z-h,p.x+h,.16,p.z+h,c);if(v==='1')m.box(null,p.x-.35,.16,p.z-.35,p.x+.35,.18,p.z+.35,[1,.85,.3]);}}
      for(const b of LV_BENCH)m.box(null,b.x-1.1,0,b.z-.3,b.x+1.1,.45,b.z+.3,[.55,.36,.2]);
      ctx.pl.forEach((p,i)=>{const q=humanPos(ctx,i);if(!q)return;
        if(s.sh[i]>0&&s.hp[i]>0)PT.ring(m,q.x,q.z,.85,glow([.5,.9,1]),.2);
        if(!ctx.isBot(i))return;const b=s.p[i];if(s.hp[i]<=0){PT.drawBot(m,i,b.x,0,b.z+.5,PI,{la:-2.6+Math.sin(t*5+i)*.4,ra:-.4});return;}
        if(s.sh[i]>0&&Math.floor(t*10)%2)return;PT.drawBot(m,i,b.x,0,b.z,b.yaw,{walk:b.w});});}
  });

  /* ============================================================
     35  Kisten-Schubser: Kisten liegen in der Mitte. Schieb sie in deine farbige Ecke. Die anderen dürfen sie wieder herausschubsen.
     Punkte = Kisten in deiner Ecke am Ende (Goldkiste zählt 3).
     ============================================================ */
  const KS={T:60,r:.62,pr:.45,kick:7.5,kcd:.55,reach:1.9,fr:3,gold:3};
  const KZ=[{x0:50,z0:29,x1:57,z1:36},{x0:71,z0:29,x1:78,z1:36},{x0:50,z0:12,x1:57,z1:19},{x0:71,z0:12,x1:78,z1:19}];
  const kzC=i=>{const z=KZ[i%4];return{x:(z.x0+z.x1)/2,z:(z.z0+z.z1)/2};};
  const inZ=(c,zn)=>c.x>zn.x0&&c.x<zn.x1&&c.z>zn.z0&&c.z<zn.z1;
  const kzOf=c=>{for(let i=0;i<4;i++)if(inZ(c,KZ[i]))return i;return -1;};
  PT.add({id:'kisten',nr:35,name:'Kisten-Schubser',col:'#c58b4a',time:KS.T,area:FIELD,sight:'top',actName:'Schubsen',
    goal:'Schieb die meisten Kisten in deine farbige Ecke.',
    short:'Kisten in die eigene Ecke schieben',desc:'Jeder hat eine Ecke in seiner Farbe. Lauf gegen eine Kiste, dann schiebst du sie. Mit „Schubsen“ fliegt sie ein Stück weit. Die anderen dürfen Kisten aus deiner Ecke holen! Die goldene Kiste zählt drei. Am Ende zählen die Kisten in deiner Ecke.',
    pc:'Laufen mit W A S D. Gegen eine Kiste laufen schiebt sie. Klick oder E: schubsen.',touch:'Laufen mit dem Steuerkreuz. Gegen eine Kiste laufen schiebt sie. „Schlag“: schubsen.',
    fmt:v=>v+(v===1?' Kiste':' Kisten'),chip:v=>v+' K',
    startPos(ctx,i){const c=kzC(i);return{x:c.x,z:c.z,yaw:facing(c.x,c.z,FC.x,FC.z)};},
    start(ctx){const C=[];for(let r=0;r<3;r++)for(let c=0;c<4;c++)C.push({x:60.1+c*2.6,z:21.4+r*2.6,g:0});C.push({x:64,z:24,g:1});
      ctx.s.c=C;ctx.H={v:C.map(()=>[0,0]),cd:ctx.pl.map(()=>0)};ctx.s.p=ctx.pl.map((p,i)=>{const c=kzC(i);return{x:c.x,z:c.z,yaw:0,w:0};});
      ctx.B=ctx.pl.map(()=>({j:-1,tt:0,push:false}));},
    kick(ctx,i,pos){const H=ctx.H;if(H.cd[i]>0)return false;H.cd[i]=KS.kcd;let best=-1,bd=KS.reach;
      ctx.s.c.forEach((c,j)=>{const d=hyp(c.x-pos.x,c.z-pos.z);if(d<bd){bd=d;best=j;}});
      if(best<0){ctx.fx({k:'swing',i});return false;}
      const c=ctx.s.c[best],dx=c.x-pos.x,dz=c.z-pos.z,l=hyp(dx,dz)||1;H.v[best][0]+=dx/l*KS.kick;H.v[best][1]+=dz/l*KS.kick;ctx.fx({k:'kick',i,x:c.x,z:c.z});return true;},
    input(ctx,i,a,v,pos){if(a==='a'&&pos)this.kick(ctx,i,pos);},
    bot(ctx,i,dt){const s=ctx.s,b=s.p[i],B=ctx.B[i],sk=ctx.skill(i),sp=2.3+1.6*sk,zc=kzC(i),own=KZ[i%4];
      B.tt-=dt;let c=B.j>=0?s.c[B.j]:null;
      if(!c||B.tt<=0||inZ(c,own)&&hyp(c.x-zc.x,c.z-zc.z)<2.4){let best=-1,bv=-1e9;
        s.c.forEach((q,j)=>{if(inZ(q,own))return;const oz=kzOf(q);let v=-(hyp(q.x-b.x,q.z-b.z)+.6*hyp(q.x-zc.x,q.z-zc.z))+q.g*3+(oz>=0?(sk>.4?1.5:-4):0)+Math.random()*(1-sk)*7;if(v>bv){bv=v;best=j;}});
        B.j=best;B.tt=rnd(5,9);B.push=false;c=best>=0?s.c[best]:null;}
      if(!c){PT.moveTo(b,zc.x,zc.z,sp*.5,dt);return;}
      let dx=zc.x-c.x,dz=zc.z-c.z;const dl=hyp(dx,dz)||1;dx/=dl;dz/=dl;
      const R=KS.r+KS.pr,bx=c.x-dx*(R+.3),bz=c.z-dz*(R+.3),rx=b.x-c.x,rz=b.z-c.z,along=rx*dx+rz*dz,px=-dz,pz=dx;
      if(B.push){const ex=c.x-b.x,ez=c.z-b.z,el=hyp(ex,ez)||1;if((ex*dx+ez*dz)/el<.82||el>R+.6)B.push=false;
        else{PT.moveTo(b,c.x+dx*1.5,c.z+dz*1.5,sp,dt);if(ctx.H.cd[i]<=0&&dl>4&&el<R+.3&&Math.random()<dt*(.3+1.6*sk))this.kick(ctx,i,b);}}
      if(!B.push){if(along>-.4&&hyp(b.x-bx,b.z-bz)>.5){const sg=(rx*px+rz*pz)>=0?1:-1;PT.moveTo(b,c.x+px*sg*1.8-dx*.7,c.z+pz*sg*1.8-dz*.7,sp,dt);}
        else if(PT.moveTo(b,bx,bz,sp,dt)<.25)B.push=true;}
      b.x=clamp(b.x,FIELD.x0+.4,FIELD.x1-.4);b.z=clamp(b.z,FIELD.z0+.4,FIELD.z1-.4);},
    update(ctx,dt){const s=ctx.s,H=ctx.H,C=s.c,V=H.v,R=KS.r+KS.pr,A=FIELD;
      for(let i=0;i<ctx.pl.length;i++){H.cd[i]=Math.max(0,H.cd[i]-dt);if(ctx.isBot(i))this.bot(ctx,i,dt);}
      ctx.pl.forEach((p,i)=>{const q=humanPos(ctx,i);if(!q)return;for(const c of C){const dx=c.x-q.x,dz=c.z-q.z,d=hyp(dx,dz);if(d<R&&d>1e-3){c.x+=dx/d*(R-d);c.z+=dz/d*(R-d);}}});
      const dec=Math.exp(-KS.fr*dt);C.forEach((c,j)=>{c.x+=V[j][0]*dt;c.z+=V[j][1]*dt;V[j][0]*=dec;V[j][1]*=dec;if(Math.abs(V[j][0])+Math.abs(V[j][1])<.05)V[j][0]=V[j][1]=0;});
      for(let j=0;j<C.length;j++)for(let l=j+1;l<C.length;l++){const a=C[j],b=C[l],dx=b.x-a.x,dz=b.z-a.z,d=hyp(dx,dz),m=KS.r*2;if(d<m&&d>1e-4){const o=(m-d)/2;a.x-=dx/d*o;a.z-=dz/d*o;b.x+=dx/d*o;b.z+=dz/d*o;
        const vx=(V[j][0]+V[l][0])/2,vz=(V[j][1]+V[l][1])/2;V[j][0]=V[l][0]=vx*.8;V[j][1]=V[l][1]=vz*.8;}}
      C.forEach((c,j)=>{if(c.x<A.x0+KS.r){c.x=A.x0+KS.r;V[j][0]=Math.abs(V[j][0])*.4;}if(c.x>A.x1-KS.r){c.x=A.x1-KS.r;V[j][0]=-Math.abs(V[j][0])*.4;}
        if(c.z<A.z0+KS.r){c.z=A.z0+KS.r;V[j][1]=Math.abs(V[j][1])*.4;}if(c.z>A.z1-KS.r){c.z=A.z1-KS.r;V[j][1]=-Math.abs(V[j][1])*.4;}});
      const sc=ctx.pl.map(()=>0);C.forEach(c=>{const z=kzOf(c);if(z>=0&&z<sc.length)sc[z]+=c.g?KS.gold:1;});
      sc.forEach((v,i)=>{if(s.sc[i]!==v){if(v>s.sc[i])ctx.fx({k:'in',i});s.sc[i]=v;}});},
    onEv(ctx,ev){const me=ev.i===ctx.me;
      if(ev.k==='kick'){G.puff(ev.x,.5,ev.z,[.8,.6,.35],8);G.noise(.12,me?.12:.04,900);}
      else if(ev.k==='swing'&&me)G.beep(300,.04,'triangle',.02);
      else if(ev.k==='in'&&me){G.beep(784,.08,'triangle',.05);setTimeout(()=>G.beep(1047,.1,'triangle',.05),80);}},
    local(ctx){if(ctx.me<0||!ctx.s.c)return;ctx.ui('<div class="ptSmall">Kisten in deiner Ecke: <b style="color:'+PT.PCOL[ctx.me%4]+'">'+(ctx.s.sc[ctx.me]||0)+'</b></div>');},
    render(ctx,m){const s=ctx.s;if(!s.c)return;
      ctx.pl.forEach((p,i)=>{const z=KZ[i%4],c=PT.PRGB[i%4];m.box(null,z.x0,.03,z.z0,z.x1,.06,z.z1,mix(c,[1,1,1],.45));
        const e=.25;m.box(null,z.x0,.06,z.z0,z.x1,.09,z.z0+e,c);m.box(null,z.x0,.06,z.z1-e,z.x1,.09,z.z1,c);m.box(null,z.x0,.06,z.z0,z.x0+e,.09,z.z1,c);m.box(null,z.x1-e,.06,z.z0,z.x1,.09,z.z1,c);
        const fx=i%2?z.x1-.6:z.x0+.6,fz=i<2?z.z1-.6:z.z0+.6;m.box(null,fx-.06,0,fz-.06,fx+.06,2.2,fz+.06,[.35,.25,.15]);m.box(null,fx,1.6,fz-.04,fx+(i%2?-.9:.9),2.15,fz+.04,c);});
      for(const c of s.c){const h=KS.r*.95,col=c.g?[1,.78,.18]:[.72,.5,.27],dk=c.g?[.8,.55,.1]:[.48,.31,.15];
        m.box(null,c.x-h,0,c.z-h,c.x+h,h*2,c.z+h,col);m.box(null,c.x-h-.01,h*.8,c.z-h-.01,c.x+h+.01,h*1.2,c.z+h+.01,dk);
        m.box(null,c.x-h-.01,0,c.z-.08,c.x+h+.01,h*2+.01,c.z+.08,dk);m.box(null,c.x-.08,h*2,c.z-h,c.x+.08,h*2+.02,c.z+h,dk);}
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const b=s.p[i];PT.drawBot(m,i,b.x,0,b.z,b.yaw,{walk:b.w,la:-1.5,ra:-1.5});});}
  });

  /* ============================================================
     36  Zombie-Taxi: du fährst ein Taxi. Sammle wartende Zombies ein (höchstens 3) und bring sie zur Haltestelle in der Mitte.
     Je Zombie 1 Punkt, Gold-Zombie 3, volles Taxi +2. Wer zu lange wartet, geht zu Fuß weg.
     ============================================================ */
  const TX={T:60,cap:3,max:6,every:[1.4,.9],wait:14,reach:1.6,stop:2.4,full:2,gold:.15,gp:3,spd:1.3};
  PT.add({id:'taxi',nr:36,name:'Zombie-Taxi',col:'#ffcf33',time:TX.T,area:FIELD,sight:'top',
    goal:'Bring die meisten Zombies zur Haltestelle in der Mitte.',
    short:'Zombies einsammeln und zur Haltestelle fahren',desc:'Du fährst ein Taxi. Überall warten Zombies und winken. Fahr zu ihnen, dann steigen sie ein. Drei passen hinein. Bring sie zur Haltestelle in der Mitte. Jeder Zombie bringt einen Punkt, ein Gold-Zombie drei. Ein volles Taxi gibt zwei Punkte extra. Wer zu lange wartet, geht weg.',
    pc:'Fahren mit W A S D. Mit Umschalt gibst du Gas. Einsteigen und Aussteigen geht von selbst.',touch:'Fahren mit dem Steuerkreuz. Einsteigen und Aussteigen geht von selbst.',
    fmt:v=>v+(v===1?' Punkt':' Punkte'),
    chip(v,i,ctx){return ctx&&ctx.s.L&&ctx.s.L[i]?v+' · '+'●'.repeat(ctx.s.L[i].length)+'○'.repeat(TX.cap-ctx.s.L[i].length):v+'';},
    startPos(ctx,i){const q=[[55,32],[73,32],[55,16],[73,16]][i%4];return{x:q[0],z:q[1],yaw:facing(q[0],q[1],FC.x,FC.z)};},
    start(ctx){const n=ctx.pl.length;ctx.s.p=ctx.pl.map((p,i)=>{const q=this.startPos(ctx,i);return{x:q.x,z:q.z,yaw:0,w:0};});ctx.s.L=ctx.pl.map(()=>[]);ctx.s.w=[];ctx.s.dl=new Array(n).fill(0);
      ctx.H={sp:.2,id:0};ctx.B=ctx.pl.map(()=>({tt:0,tx:FC.x,tz:FC.z}));for(let k=0;k<4;k++)this.spawn(ctx);},
    spawn(ctx){const s=ctx.s;for(let k=0;k<12;k++){const x=+rnd(FIELD.x0+1.2,FIELD.x1-1.2).toFixed(2),z=+rnd(FIELD.z0+1.2,FIELD.z1-1.2).toFixed(2);
        if(hyp(x-FC.x,z-FC.z)<5)continue;if(s.w.some(w=>hyp(w.x-x,w.z-z)<2.5))continue;let near=false;for(let i=0;i<ctx.pl.length;i++){const q=humanPos(ctx,i);if(q&&hyp(q.x-x,q.z-z)<2.5)near=true;}if(near)continue;
        s.w.push({x,z,g:Math.random()<TX.gold?1:0,t0:+ctx.t.toFixed(2),id:++ctx.H.id,yaw:+rnd(0,6.28).toFixed(2)});return;}},
    bot(ctx,i,dt){const s=ctx.s,b=s.p[i],B=ctx.B[i],sk=ctx.skill(i),L=s.L[i],sp=3.3+3*sk;
      B.tt-=dt;if(B.tt<=0){B.tt=rnd(.35,.6);let stop=L.length>=TX.cap||(L.length&&ctx.T-ctx.t<4);
        let best=null,bv=1e9;if(!stop)for(const w of s.w){const d=hyp(w.x-b.x,w.z-b.z),left=TX.wait-(ctx.t-w.t0);if(left<d/sp)continue;const v=d-w.g*3*sk+Math.random()*(1-sk)*6;if(v<bv){bv=v;best=w;}}
        if(!stop&&L.length&&(!best||bv>(L.length>=2?6:10)*(.5+sk)))stop=true;
        if(!stop&&L.length&&Math.random()<(1-sk)*.12)stop=true;
        if(stop){B.tx=FC.x;B.tz=FC.z;}else if(best){B.tx=best.x;B.tz=best.z;}else{B.tx=FC.x+rnd(-6,6);B.tz=FC.z+rnd(-5,5);}}
      PT.moveTo(b,B.tx,B.tz,sp,dt);b.x=clamp(b.x,FIELD.x0+.5,FIELD.x1-.5);b.z=clamp(b.z,FIELD.z0+.5,FIELD.z1-.5);},
    update(ctx,dt){const s=ctx.s,H=ctx.H,f=ctx.t/TX.T;
      H.sp-=dt;if(H.sp<=0){H.sp=TX.every[0]+(TX.every[1]-TX.every[0])*f;if(s.w.length<TX.max)this.spawn(ctx);}
      s.w=s.w.filter(w=>{if(ctx.t-w.t0<TX.wait)return true;ctx.fx({k:'gone',x:w.x,z:w.z});return false;});
      for(let i=0;i<ctx.pl.length;i++){if(s.dl[i]>0)s.dl[i]=Math.max(0,+(s.dl[i]-dt).toFixed(2));if(ctx.isBot(i))this.bot(ctx,i,dt);}
      ctx.pl.forEach((p,i)=>{const q=humanPos(ctx,i);if(!q)return;const L=s.L[i];
        if(L.length<TX.cap){let best=-1,bd=TX.reach;s.w.forEach((w,j)=>{const d=hyp(w.x-q.x,w.z-q.z);if(d<bd){bd=d;best=j;}});
          if(best>=0){const w=s.w.splice(best,1)[0];L.push(w.g);ctx.fx({k:'pick',i,x:w.x,z:w.z,g:w.g,c:L.length});}}
        if(L.length&&hyp(q.x-FC.x,q.z-FC.z)<TX.stop){let pts=0;for(const g of L)pts+=g?TX.gp:1;const full=L.length>=TX.cap;if(full)pts+=TX.full;
          s.sc[i]+=pts;ctx.fx({k:'drop',i,c:L.length,p:pts,full:full?1:0});s.L[i]=[];s.dl[i]=1;}});},
    onEv(ctx,ev){const me=ev.i===ctx.me;
      if(ev.k==='pick'){G.puff(ev.x,1,ev.z,ev.g?[1,.85,.2]:[.6,.9,.5],8);G.beep(ev.g?988:660+ev.c*90,.08,'triangle',me?.05:.02);if(me)G.floatText(ev.x,2.4,ev.z,ev.c>=TX.cap?'Voll!':'Eingestiegen','gain');}
      else if(ev.k==='drop'){G.beep(523,.1,'triangle',me?.06:.02);setTimeout(()=>G.beep(784,.14,'triangle',me?.06:.02),100);if(me){G.floatText(FC.x,2.8,FC.z,'+'+ev.p+(ev.full?' Volles Taxi!':''),'gain');if(ev.full)data().taxiFull=(data().taxiFull||0)+1;}}
      else if(ev.k==='gone'){G.puff(ev.x,1,ev.z,[.7,.7,.7],6);}},
    local(ctx){const s=ctx.s;if(ctx.me<0||!s.L)return;if(!PT.auto)G.MOD.pSpeed*=TX.spd;
      const L=s.L[ctx.me];ctx.ui('<div class="ptSmall">Im Taxi: <b>'+(L.length?L.map(g=>g?'★':'●').join(' '):'niemand')+'</b> von '+TX.cap+(L.length>=TX.cap?' · <b class="ok">Voll! Ab zur Haltestelle!</b>':L.length?' · Fahr zur Haltestelle':'')+'</div>');},
    car(m,x,z,yaw,c,riders){const b=M.mul(M.tr(x,0,z),M.ry(yaw));
      m.box(b,-.68,.22,-1.35,.68,.78,1.05,c);m.box(b,-.62,.78,.45,.62,.92,1.05,mix(c,[1,1,1],.25));m.box(b,-.7,.4,1.05,.7,.62,1.15,[.25,.25,.28]);
      m.box(b,-.5,.55,1.12,-.25,.72,1.17,[1,1,.75]);m.box(b,.25,.55,1.12,.5,.72,1.17,[1,1,.75]);m.box(b,-.68,.5,-1.4,.68,.66,-1.33,[.85,.2,.2]);
      for(const w of[[-.72,.6],[.72,.6],[-.72,-.9],[.72,-.9]])m.box(b,w[0]-.12,0,w[1]-.3,w[0]+.12,.45,w[1]+.3,[.12,.12,.14]);
      m.box(b,-.3,1.95,.1,.3,2.15,.4,[1,.85,.15]);m.box(b,-.22,1.98,.39,.22,2.12,.41,[.15,.15,.15]);
      const seats=[[-.3,-.75],[.3,-.75],[0,-1.12]];(riders||[]).forEach((g,k)=>{const q=seats[k];if(!q)return;
        const wx=x+Math.cos(yaw)*q[0]+Math.sin(yaw)*q[1],wz=z-Math.sin(yaw)*q[0]+Math.cos(yaw)*q[1];PT.drawZ(m,wx,.25,wz,yaw,{s:.55,la:-2.6,ra:-.4,hat:g?[1,.8,.15]:null});});},
    render(ctx,m){const s=ctx.s;if(!s.w)return;const t=G.time;
      PT.ring(m,FC.x,FC.z,TX.stop,[1,.85,.2],.05);PT.ring(m,FC.x,FC.z,TX.stop-.35,[1,.95,.6],.05);
      m.box(null,FC.x-1.6,0,FC.z-2.95,FC.x+1.6,.1,FC.z-2.35,[.5,.5,.52]);for(const dx of[-1.5,1.5])m.box(null,FC.x+dx-.07,0,FC.z-2.85,FC.x+dx+.07,2.3,FC.z-2.75,[.3,.3,.32]);
      m.box(null,FC.x-1.7,2.3,FC.z-3.1,FC.x+1.7,2.45,FC.z-2.2,[.2,.55,.85]);m.box(null,FC.x-1.2,.5,FC.z-2.85,FC.x+1.2,.6,FC.z-2.5,[.6,.4,.2]);
      m.box(null,FC.x+2.1,0,FC.z-2.6,FC.x+2.22,2.6,FC.z-2.48,[.3,.3,.32]);m.box(null,FC.x+1.85,2.1,FC.z-2.62,FC.x+2.47,2.7,FC.z-2.46,[1,.85,.15]);m.box(null,FC.x+1.98,2.25,FC.z-2.63,FC.x+2.34,2.55,FC.z-2.61,[.1,.55,.2]);
      for(const w of s.w){const left=TX.wait-(ctx.t-w.t0);if(left<3.5&&Math.floor(t*6)%2)continue;const wave=Math.sin(t*7+w.id)*.5;
        PT.drawZ(m,w.x,0,w.z,w.yaw,{la:-.3,ra:-2.6+wave,hat:w.g?[1,.8,.15]:null});if(w.g)PT.ring(m,w.x,w.z,.75,glow([1,.85,.2]),.05);}
      ctx.pl.forEach((p,i)=>{const q=humanPos(ctx,i);if(!q)return;const bot=ctx.isBot(i),yw=figYaw(ctx,i,q);this.car(m,q.x,q.z,yw,PT.PRGB[i%4],s.L[i]);
        if(bot)PT.drawBot(m,i,q.x,-.25,q.z,q.yaw,{la:-1.3,ra:-1.3,walk:0});});}
  });

  /* ============================================================
     37  Gehirn-Golf: schlag dein Gehirn mit wenig Schlägen ins Loch. Jeder spielt den gleichen Platz, mit eigener Kugel.
     5 Löcher (danach von vorn), Rampen und Grabsteine. Punkte je Loch: 1 Schlag 5, 2 → 4, 3 → 3, 4 → 2, 5 und 6 → 1. Nach 6 Schlägen geht es weiter (0).
     Zielen und Schlagen rechnet das eigene Gerät (Halten = Kraft), der Gastgeber rollt die Kugel.
     ============================================================ */
  const GO={T:90,dt:1/60,r:.25,v0:1.5,v1:16.5,fa:2,fb:.8,stop:.12,bounce:.7,cup:.5,cupV:9,near:.75,maxK:6,wait:1.6,cycle:1.8,turn:1.5,pts:[0,5,4,3,2,1,1]};
  const GB={x0:50.5,z0:12.5,x1:77.5,z1:35.5};
  const HOLES=[
    {n:'Der Grabstein',tee:[64,33],hole:[64,16],walls:[[62.2,23.3,65.8,24.5,'g']]},
    {n:'Um die Ecke',tee:[55,33],hole:[73,16],walls:[[50.5,23.3,70,24.5,'h']]},
    {n:'Die Rampe',tee:[64,33],hole:[64,15.5],walls:[[50.5,22.4,77.5,23.6,'h']],ramps:[[61.5,24.4,66.5,27]],pass:[[61.5,22,66.5,24.4]]},
    {n:'Zickzack',tee:[55,34],hole:[56,15],walls:[[50.5,27.6,70,28.6,'h'],[58,19.6,77.5,20.6,'h']]},
    {n:'Der Friedhof',tee:[64,34],hole:[64,14.5],walls:[[56,29,57.2,29.6],[61,27,62.2,27.6],[66,27,67.2,27.6],[71,29,72.2,29.6],[58.5,23,59.7,23.6],[63.4,22,64.6,22.6],[68.3,23,69.5,23.6],[60.5,18,61.7,18.6],[66.3,18,67.5,18.6],[63.2,16.6,64.8,17.1]].map(w=>w.concat(['g'])),ramps:[]}];
  const hd=k=>HOLES[((k%HOLES.length)+HOLES.length)%HOLES.length];
  function gBox(b,w){const r=GO.r,x0=w[0]-r,z0=w[1]-r,x1=w[2]+r,z1=w[3]+r;if(b.x<=x0||b.x>=x1||b.z<=z0||b.z>=z1)return;
    const p=[b.x-x0,x1-b.x,b.z-z0,z1-b.z],mn=Math.min(p[0],p[1],p[2],p[3]);
    if(mn===p[0]){b.x=x0;if(b.vx>0)b.vx=-b.vx*GO.bounce;}else if(mn===p[1]){b.x=x1;if(b.vx<0)b.vx=-b.vx*GO.bounce;}
    else if(mn===p[2]){b.z=z0;if(b.vz>0)b.vz=-b.vz*GO.bounce;}else{b.z=z1;if(b.vz<0)b.vz=-b.vz*GO.bounce;}}
  /* Ein Schritt der Kugel b {x,z,vx,vz,h,ht}: 1 = im Loch, 2 = liegt still */
  function gStep(b,H,dt){let sp=hyp(b.vx,b.vz);
    if(b.h>0)b.h=Math.max(0,b.h-dt);
    else if(H.ramps)for(const r of H.ramps)if(b.x>r[0]&&b.x<r[2]&&b.z>r[1]&&b.z<r[3]&&b.vz<-3){b.h=b.ht=.42+sp*.035;break;}
    const dec=(b.h>0?.35:1)*(GO.fa+GO.fb*sp)*dt;if(sp<=dec||(sp<GO.stop&&b.h<=0)){b.vx=b.vz=0;sp=0;}else{const k=(sp-dec)/sp;b.vx*=k;b.vz*=k;sp-=dec;}
    b.x+=b.vx*dt;b.z+=b.vz*dt;
    if(b.h<=0)for(const w of H.walls)gBox(b,w);
    const r=GO.r;if(b.x<GB.x0+r){b.x=GB.x0+r;b.vx=Math.abs(b.vx)*GO.bounce;}if(b.x>GB.x1-r){b.x=GB.x1-r;b.vx=-Math.abs(b.vx)*GO.bounce;}
    if(b.z<GB.z0+r){b.z=GB.z0+r;b.vz=Math.abs(b.vz)*GO.bounce;}if(b.z>GB.z1-r){b.z=GB.z1-r;b.vz=-Math.abs(b.vz)*GO.bounce;}
    const d=hyp(H.hole[0]-b.x,H.hole[1]-b.z);
    if(b.h<=0&&d<GO.cup&&sp<GO.cupV)return 1;
    if(!b.vx&&!b.vz&&b.h<=0)return d<GO.near?1:2;
    return 0;}
  /* Weg-Abstand zum Loch (Raster 0,5, Wände gesperrt, über Rampen erlaubt) für die Bots */
  function gDist(H){if(H.df)return H.df;const cs=.5,nx=Math.ceil((GB.x1-GB.x0)/cs),nz=Math.ceil((GB.z1-GB.z0)/cs),df=new Float32Array(nx*nz).fill(1e9);
    const blk=(x,z)=>{for(const p of(H.pass||[]))if(x>p[0]&&x<p[2]&&z>p[1]&&z<p[3])return false;for(const w of H.walls)if(x>w[0]-.3&&x<w[2]+.3&&z>w[1]-.3&&z<w[3]+.3)return true;return false;};
    const B=new Uint8Array(nx*nz);for(let j=0;j<nz;j++)for(let i=0;i<nx;i++)B[j*nx+i]=blk(GB.x0+(i+.5)*cs,GB.z0+(j+.5)*cs)?1:0;
    const hi=clamp(Math.floor((H.hole[0]-GB.x0)/cs),0,nx-1),hj=clamp(Math.floor((H.hole[1]-GB.z0)/cs),0,nz-1),q=[hj*nx+hi];df[q[0]]=0;
    for(let h=0;h<q.length;h++){const u=q[h],ui=u%nx,uj=(u-ui)/nx;for(const d of[[1,0],[-1,0],[0,1],[0,-1]]){const vi=ui+d[0],vj=uj+d[1];if(vi<0||vj<0||vi>=nx||vj>=nz)continue;const v=vj*nx+vi;if(B[v]||df[v]<1e9)continue;df[v]=df[u]+cs;q.push(v);}}
    H.df={df,nx,nz,cs};return H.df;}
  function gCost(H,x,z){const D=gDist(H),i=clamp(Math.floor((x-GB.x0)/D.cs),0,D.nx-1),j=clamp(Math.floor((z-GB.z0)/D.cs),0,D.nz-1),v=D.df[j*D.nx+i];return v>=1e9?60+hyp(H.hole[0]-x,H.hole[1]-z):Math.max(v,hyp(H.hole[0]-x,H.hole[1]-z));}
  function gSim(H,x,z,a,pw){const sp=GO.v0+GO.v1*pw,b={x,z,vx:Math.sin(a)*sp,vz:-Math.cos(a)*sp,h:0,ht:0};for(let k=0;k<900;k++){const r=gStep(b,H,GO.dt);if(r===1)return{x:b.x,z:b.z,in:1};if(r===2)break;}return{x:b.x,z:b.z,in:0};}
  function gBest(H,x,z){const base=Math.atan2(H.hole[0]-x,-(H.hole[1]-z));let best=null,bc=1e9;
    for(let ai=0;ai<36;ai++){const a=base+(ai%2?1:-1)*Math.ceil(ai/2)*PI/18;for(const pw of[.08,.16,.25,.35,.45,.56,.68,.82,1]){const r=gSim(H,x,z,a,pw),c=r.in?-10+pw:gCost(H,r.x,r.z);if(c<bc){bc=c;best={a,pw};}}}
    return best||{a:base,pw:.5};}
  const GL={a:0,l:0,r:0,hold:0,pw:0,ph:0,sig:'',pid:{}};
  const golfOn=()=>{const c=PT.ctx;return c&&c.id==='golf'&&PT.phase==='play'&&c.me>=0&&!PT.auto?c:null;};
  function golfCan(c){const b=c.s.b&&c.s.b[c.me];return b&&!b.m&&!b.w;}
  function golfHold(on){const c=golfOn();if(!c)return;
    if(on){if(!golfCan(c)||GL.hold)return;GL.hold=1;GL.ph=0;GL.pw=0;G.beep(330,.05,'triangle',.03);}
    else if(GL.hold){GL.hold=0;if(golfCan(c)){c.act('h',GL.a.toFixed(3)+','+Math.max(.05,GL.pw).toFixed(3));}}}
  const GK={l:['ArrowLeft','KeyA'],r:['ArrowRight','KeyD'],h:['Space','Enter','ArrowUp','KeyW']};
  document.addEventListener('keydown',e=>{if(!golfOn()||G.state!=='modal')return;const k=e.code;
    if(GK.l.includes(k))GL.l=1;else if(GK.r.includes(k))GL.r=1;else if(GK.h.includes(k)){if(!e.repeat)golfHold(true);}else return;e.preventDefault();e.stopPropagation();},true);
  document.addEventListener('keyup',e=>{const k=e.code;if(GK.l.includes(k))GL.l=0;else if(GK.r.includes(k))GL.r=0;else if(GK.h.includes(k))golfHold(false);});
  document.addEventListener('pointerdown',e=>{const b=e.target&&e.target.closest&&e.target.closest('#ptOv [data-gg]');if(!b||!golfOn())return;e.preventDefault();e.stopPropagation();const k=b.dataset.gg;GL.pid[e.pointerId]=k;
    if(k==='l')GL.l=1;else if(k==='r')GL.r=1;else golfHold(true);},true);
  const gUp=e=>{const k=GL.pid[e.pointerId];if(!k)return;delete GL.pid[e.pointerId];if(k==='l')GL.l=0;else if(k==='r')GL.r=0;else golfHold(false);};
  document.addEventListener('pointerup',gUp,true);document.addEventListener('pointercancel',gUp,true);
  PT.add({id:'golf',nr:37,name:'Gehirn-Golf',col:'#f39ab5',ui:true,time:GO.T,noStage:true,drawBots:true,
    get spots(){return[0,1,2,3].map(i=>({x:HOLES[0].tee[0]+(i-1.5)*.8,z:HOLES[0].tee[1]+.9,yaw:0}));},
    cam(ctx){return asp=>{const tn=Math.tan(.61),p=1.18,touch=!!G.touch,use=touch?.67:.76,d=Math.max(14.6/(tn*asp*.96),12.6/(tn*use)*Math.sin(p))*1.02,zc=24+d*tn*(1-use)*.95/Math.sin(p);
      return{x:64,y:d*Math.sin(p),z:zc+d*Math.cos(p),yaw:0,pitch:-p};};},
    goal:'Schlag dein Gehirn mit wenig Schlägen ins Loch.',
    short:'Minigolf mit einem Zombie-Gehirn',desc:'Jeder hat ein Gehirn als Golfball. Dreh den Pfeil zum Loch. Halte „Schlag“ gedrückt, die Kraft geht hoch und runter. Lass los, dann rollt das Gehirn. Grabsteine und Hecken sind im Weg, über eine Rampe springt es. Wenig Schläge geben viele Punkte. Wer zuerst fertig ist, spielt das nächste Loch.',
    pc:'Zielen mit A und D oder den Pfeiltasten. Leertaste halten und loslassen: schlagen.',touch:'Zielen mit ◀ und ▶ (gedrückt halten). „Schlag“ halten und loslassen.',
    fmt(v,i,ctx){const b=ctx&&ctx.s.b&&ctx.s.b[i];return v+(v===1?' Punkt':' Punkte')+(b?' ('+(b.h+(b.w?1:0))+(b.h+(b.w?1:0)===1?' Loch)':' Löcher)'):'');},
    chip(v,i,ctx){const b=ctx&&ctx.s.b&&ctx.s.b[i];return b?'L'+(b.h+1)+' · '+v:v+'';},
    where(ctx,i){const b=ctx.s.b&&ctx.s.b[i],mb=ctx.s.b&&ctx.s.b[Math.max(0,ctx.me)];if(!b||!mb||b.h!==mb.h)return{hide:true};return{x:b.x,z:b.z,y:.3};},
    start(ctx){const T=HOLES[0].tee;ctx.s.b=ctx.pl.map(()=>({x:T[0],z:T[1],y:0,h:0,k:0,m:0,w:0}));ctx.H={b:ctx.pl.map(()=>({vx:0,vz:0,h:0,ht:0,acc:0,wt:0}))};ctx.B=ctx.pl.map(()=>({tt:rnd(1.2,2.4)}));ctx.s.ace=ctx.pl.map(()=>0);},
    hit(ctx,i,a,pw){const b=ctx.s.b[i],h=ctx.H.b[i];if(!b||b.m||b.w)return false;a=+a;pw=clamp(+pw||0,0,1);if(!isFinite(a))return false;const sp=GO.v0+GO.v1*pw;
      h.vx=Math.sin(a)*sp;h.vz=-Math.cos(a)*sp;h.h=0;h.ht=0;h.acc=0;b.m=1;b.k++;ctx.fx({k:'hit',i,x:b.x,z:b.z,p:+pw.toFixed(2)});return true;},
    input(ctx,i,a,v){if(a!=='h')return;const q=String(v||'').split(',');this.hit(ctx,i,q[0],q[1]);},
    update(ctx,dt){const s=ctx.s,H=ctx.H;
      s.b.forEach((b,i)=>{const h=H.b[i],HD=hd(b.h);
        if(b.w){h.wt-=dt;if(h.wt<=0){b.h++;const T=hd(b.h).tee;b.x=T[0];b.z=T[1];b.k=0;b.w=0;b.m=0;b.y=0;ctx.B[i].tt=rnd(1,2);}return;}
        if(b.m){h.acc+=dt;let r=0;while(h.acc>=GO.dt){h.acc-=GO.dt;const o={x:b.x,z:b.z,vx:h.vx,vz:h.vz,h:h.h,ht:h.ht};r=gStep(o,HD,GO.dt);b.x=o.x;b.z=o.z;h.vx=o.vx;h.vz=o.vz;h.h=o.h;h.ht=o.ht;if(r)break;}
          b.y=h.h>0?+(Math.sin(PI*(1-h.h/h.ht))*1.1).toFixed(2):0;
          if(r===1){const p=GO.pts[b.k]||1;s.sc[i]+=p;b.m=0;b.w=1;b.x=HD.hole[0];b.z=HD.hole[1];b.y=0;h.wt=GO.wait;if(b.k===1)s.ace[i]++;ctx.fx({k:'sink',i,c:b.k,p});}
          else if(r===2){b.m=0;b.y=0;if(b.k>=GO.maxK){b.w=1;h.wt=GO.wait;ctx.fx({k:'fail',i});}}
          return;}
        if(!ctx.isBot(i))return;const B=ctx.B[i];B.tt-=dt;if(B.tt>0)return;const sk=ctx.skill(i);B.tt=rnd(1,2.2)*(1.4-sk);
        const best=gBest(HD,b.x,b.z);this.hit(ctx,i,best.a+gauss()*(1-sk)*.2,clamp(best.pw+gauss()*(1-sk)*.11,.05,1));});},
    onEv(ctx,ev){const me=ev.i===ctx.me,b=ctx.s.b&&ctx.s.b[ev.i];
      if(ev.k==='hit'){G.beep(220+ev.p*300,.06,'square',me?.05:.015);G.noise(.06,me?.08:.02,1800);}
      else if(ev.k==='sink'){G.beep(784,.1,'triangle',me?.06:.02);setTimeout(()=>G.beep(1175,.18,'triangle',me?.06:.02),110);
        if(me){const t=['','Ass! Mit einem Schlag!','Super, zwei Schläge!','Drei Schläge, gut!','Geschafft!','Geschafft!','Puh, geschafft!'][ev.c]||'Geschafft!';G.banner(t);if(b)G.floatText(b.x,1.6,b.z,'+'+ev.p,'gain');if(ev.c===1)data().golfAce=(data().golfAce||0)+1;}}
      else if(ev.k==='fail'&&me){G.toast('Sechs Schläge sind vorbei. Weiter zum nächsten Loch!');G.beep(240,.2,'triangle',.04);}},
    local(ctx,dt){const s=ctx.s;if(!s.b||ctx.me<0){ctx.ui('');return;}const b=s.b[ctx.me],HD=hd(b.h);
      remotePose(ctx,{la:-.6,ra:-.6});
      const sig=b.h+'|'+b.k+'|'+b.w;if(!b.m&&!b.w&&GL.sig!==sig){GL.sig=sig;GL.a=facing(b.x,b.z,HD.hole[0],HD.hole[1]);GL.hold=0;GL.pw=0;}
      if(b.m||b.w)GL.hold=0;
      GL.a+=(GL.r-GL.l)*GO.turn*dt;
      if(GL.hold){GL.ph+=dt/GO.cycle;const u=GL.ph%1;GL.pw=u<.5?u*2:2-u*2;}
      if(!b.m&&!b.w&&!PT.auto){P.x=b.x-Math.sin(GL.a)*.85;P.z=b.z+Math.cos(GL.a)*.85;P.y=0;P.yaw=GL.a;P.pose=GL.hold?{la:-.2+GL.pw*1.2,ra:-.2+GL.pw*1.2}:{la:-.5,ra:-.5};}
      else if(b.w&&!PT.auto)P.pose={la:-2.8,ra:-2.8};
      const can=!b.m&&!b.w;
      panel(ctx,'<div class="ptP2 ptGolf"><button type="button" class="lr" data-gg="l">◀</button><div class="mid"><div class="mi" data-k="i"></div><div class="pw"><i></i></div><button type="button" class="go" data-gg="h">Schlag!</button></div><button type="button" class="lr" data-gg="r">▶</button></div>',
        {i:'Loch <b>'+(b.h+1)+'</b>: '+HD.n+' · '+(b.w?'<b class="ok">Eingelocht!</b>':b.m?'Es rollt …':'Schlag <b>'+(b.k+1)+'</b> von '+GO.maxK)});
      bar(ctx,'.pw i',GL.hold?GL.pw:0,GL.pw>.8?'#ff6a4a':GL.pw>.45?'#ffd24a':'#9fe870');
      const gb=ctx.el&&ctx.el.querySelector('.ptGolf .go');if(gb){gb.disabled=!can;gb.classList.toggle('hot',!!GL.hold);}},
    render(ctx,m,mt){const s=ctx.s;if(!s.b)return;const t=G.time,mi=Math.max(0,ctx.me),mb=s.b[mi],HD=hd(mb.h);
      m.box(null,GB.x0,.03,GB.z0,GB.x1,.06,GB.z1,[.3,.68,.3]);for(let k=0;k<14;k++){const x=GB.x0+((k*5.3)%27),z=GB.z0+((k*3.7)%23);m.box(null,x,.06,z,x+.6,.08,z+.4,[.36,.76,.34]);}
      const e=.3;for(const w of[[GB.x0-e,GB.z0-e,GB.x1+e,GB.z0],[GB.x0-e,GB.z1,GB.x1+e,GB.z1+e],[GB.x0-e,GB.z0,GB.x0,GB.z1],[GB.x1,GB.z0,GB.x1+e,GB.z1]])m.box(null,w[0],0,w[1],w[2],.45,w[3],[.55,.38,.2]);
      for(const w of HD.walls){if(w[4]==='h'){m.box(null,w[0],0,w[1],w[2],.7,w[3],[.16,.45,.2]);for(let x=w[0]+.4;x<w[2];x+=1.1)m.box(null,x-.3,.6,w[1]-.05,x+.3,.85,w[3]+.05,[.2,.55,.25]);}
        else{const cx=(w[0]+w[2])/2;m.box(null,w[0],0,w[1],w[2],.75,w[3],[.62,.62,.66]);m.box(null,w[0]+.12,.75,w[1],w[2]-.12,.95,w[3],[.62,.62,.66]);m.box(null,cx-.06,.35,w[1]-.02,cx+.06,.65,w[1],[.3,.3,.33]);m.box(null,cx-.18,.5,w[1]-.02,cx+.18,.56,w[1],[.3,.3,.33]);}}
      for(const r of(HD.ramps||[])){const n=5;for(let k=0;k<n;k++){const z0=r[3]-(r[3]-r[1])*(k+1)/n,z1=r[3]-(r[3]-r[1])*k/n;m.box(null,r[0],0,z0,r[2],.08+k*.1,z1,k%2?[.72,.5,.28]:[.64,.43,.23]);}
        for(let x=r[0]+.5;x<r[2];x+=1.2)m.box(null,x-.12,.55,r[1]+.2,x+.12,.62,r[1]+.6,[1,.9,.3]);}
      const T=HD.tee;m.box(null,T[0]-.9,.06,T[1]-.6,T[0]+.9,.09,T[1]+.6,[.45,.85,.42]);
      const ho=HD.hole;m.box(null,ho[0]-.42,.06,ho[1]-.42,ho[0]+.42,.075,ho[1]+.42,[.05,.05,.06]);m.box(null,ho[0]-.03,.06,ho[1]-.03,ho[0]+.03,2.2,ho[1]+.03,[.92,.92,.92]);
      const fw=Math.sin(t*4)*.08;m.box(null,ho[0]+.03,1.7+fw*.3,ho[1]-.03,ho[0]+.75,2.15,ho[1]+.03+fw,[.95,.25,.25]);
      ctx.pl.forEach((p,i)=>{const b=s.b[i];if(!b||b.h!==mb.h||(b.w&&i!==mi))return;const x=b.x,z=b.z,y=.06+(b.y||0),c=PT.PRGB[i%4],r=GO.r*1.4;
        if(!b.w){m.box(null,x-r,y,z-r,x+r,y+r*1.6,z+r,[.96,.62,.72]);m.box(null,x-.02,y+r*1.6,z-r,x+.02,y+r*1.62,z+r,[.8,.4,.52]);m.box(null,x-r,y+r*.8,z-.02,x+r,y+r*1.62,z+.02,[.8,.4,.52]);
          PT.ring(m,x,z,.6,c,.07);if(b.y>.05)m.box(null,x-.2,.07,z-.2,x+.2,.08,z+.2,[.15,.3,.15]);}
        if(ctx.isBot(i)&&!b.m&&!b.w){const a=facing(x,z,HD.hole[0],HD.hole[1])+((i*1.7)%1-.5)*.4;PT.drawBot(m,i,x-Math.sin(a)*.85,0,z+Math.cos(a)*.85,PI-a,{la:-.5,ra:-.5,walk:0});}});
      if(ctx.me>=0&&!mb.m&&!mb.w&&!PT.auto){const L=2+(GL.hold?GL.pw:0)*5,sn=Math.sin(GL.a),cs=-Math.cos(GL.a),c=GL.hold?(GL.pw>.8?[1,.4,.3]:[1,.85,.3]):[1,1,1];
        for(let k=1;k<=8;k++){const u=k/8*L,x=mb.x+sn*u,z=mb.z+cs*u,w=k===8?.2:.1;m.box(null,x-w,.1,z-w,x+w,.18,z+w,c);}}}
  });

  /* ============================================================
     38  Paket-Band: bunte Pakete kommen auf dem Band. Sortiere das vorderste schnell in die Kiste mit seiner Farbe.
     Richtig +1 (Gold-Paket +3, alle 8 richtige hintereinander +2), falsch −1 und kurz Pause, zu langsam: Paket fällt herunter.
     Gleiche Folge für alle (ctx.st.q). Das Band wird immer schneller.
     ============================================================ */
  const PK={T:60,life:[2.6,1],lock:.5,combo:8,cbBonus:2,gold:.08,len:300,zEnd:28.4,gap:1.45};
  const PK_COL=PT.PCOL,PK_RGB=PT.PRGB,PK_SYM=['●','■','▲','★'],PK_NAME=['Rot','Blau','Gelb','Grün'],PK_KEY=['1','2','3','4'];
  const pkLife=t=>PK.life[0]+(PK.life[1]-PK.life[0])*clamp(t/PK.T,0,1);
  const PKFLY=[];
  PT.add({id:'paket',nr:38,name:'Paket-Band',col:'#8d6e63',ui:true,time:PK.T,drawBots:true,
    get spots(){return LANES.map(x=>({x:x-2.6,z:PK.zEnd+1.4,yaw:facing(x-2.6,PK.zEnd+1.4,x,PK.zEnd)}));},
    cam(ctx){return ctx.me>=0?camAt(LANES[ctx.me%4],.8,PK.zEnd-.6,G.touch?7.4:7,.72,.4,.3):{x:64,y:11,z:44,yaw:0,pitch:-.45};},
    goal:'Sortiere die Pakete schnell in die Kiste mit der gleichen Farbe.',
    short:'Bunte Pakete schnell sortieren',desc:'Auf dem Band kommen bunte Pakete. Drück den Knopf mit der Farbe des vordersten Pakets. Richtig gibt einen Punkt, ein Gold-Paket drei. Falsch kostet einen Punkt. Bist du zu langsam, fällt das Paket herunter. Das Band wird immer schneller.',
    pc:'Tasten 1 2 3 4 (oder A S D F, oder ← ↓ ↑ →) für Rot, Blau, Gelb, Grün. Du kannst auch klicken.',touch:'Tippe auf den Knopf mit der richtigen Farbe.',
    keys:{Digit1:'s:0',KeyA:'s:0',ArrowLeft:'s:0',Digit2:'s:1',KeyS:'s:1',ArrowDown:'s:1',Digit3:'s:2',KeyD:'s:2',ArrowUp:'s:2',Digit4:'s:3',KeyF:'s:3',ArrowRight:'s:3',Numpad1:'s:0',Numpad2:'s:1',Numpad3:'s:2',Numpad4:'s:3'},
    fmt(v,i,ctx){const B=ctx&&ctx.s.B&&ctx.s.B[i];return v+(v===1?' Punkt':' Punkte')+(B?' ('+B.ok+' richtig)':'');},
    where(ctx,i){return{x:LANES[i%4]-2.6,z:PK.zEnd+1.4,y:0};},
    start(ctx){let q='',g='';for(let k=0;k<PK.len;k++){let c=Math.floor(Math.random()*4);if(k>1&&c===+q[k-1]&&c===+q[k-2])c=(c+1+Math.floor(Math.random()*3))%4;q+=c;g+=Math.random()<PK.gold?'1':'0';}
      ctx.st.q=q;ctx.st.g=g;ctx.s.B=ctx.pl.map(()=>({k:0,d:+pkLife(0).toFixed(2),lk:0,cb:0,ok:0,bad:0,dr:0}));ctx.B=ctx.pl.map(()=>({k:-1,t:0,c:0}));},
    sort(ctx,i,c){const B=ctx.s.B[i];if(!B||ctx.t<B.lk||B.k>=PK.len)return false;c=+c;if(!(c>=0&&c<4))return false;
      const want=+ctx.st.q[B.k],gold=ctx.st.g[B.k]==='1';
      if(c===want){B.cb++;B.ok++;let p=gold?3:1;if(B.cb%PK.combo===0)p+=PK.cbBonus;ctx.s.sc[i]+=p;ctx.fx({k:'ok',i,c,g:gold?1:0,b:B.cb%PK.combo===0?1:0,j:B.k});B.k++;B.d=+(ctx.t+pkLife(ctx.t)).toFixed(2);return true;}
      B.cb=0;B.bad++;B.lk=+(ctx.t+PK.lock).toFixed(2);ctx.s.sc[i]=Math.max(0,ctx.s.sc[i]-1);ctx.fx({k:'bad',i,c});return false;},
    input(ctx,i,a,v){if(a==='s')this.sort(ctx,i,v);},
    update(ctx,dt){const s=ctx.s;
      s.B.forEach((B,i)=>{if(B.k>=PK.len)return;
        if(ctx.t>=B.d){ctx.fx({k:'drop',i,c:+ctx.st.q[B.k],j:B.k});B.k++;B.cb=0;B.dr++;B.d=+(ctx.t+pkLife(ctx.t)).toFixed(2);}
        if(!ctx.isBot(i))return;const b=ctx.B[i],sk=ctx.skill(i);
        if(b.k!==B.k){b.k=B.k;b.t=rnd(.42,.9)*(1.6-sk);b.c=Math.random()<(1-sk)*.17?(+ctx.st.q[B.k]+1+Math.floor(Math.random()*3))%4:+ctx.st.q[B.k];}
        if(ctx.t<B.lk)return;b.t-=dt;if(b.t<=0){const ok=this.sort(ctx,i,b.c);if(!ok){b.c=+ctx.st.q[B.k];b.t=rnd(.3,.6)*(1.5-sk);}}});},
    onEv(ctx,ev){const me=ev.i===ctx.me;
      if(ev.k==='ok'){PKFLY.push({i:ev.i,c:ev.c,g:ev.g,t0:G.time,j:ev.j});if(PKFLY.length>24)PKFLY.shift();if(me){G.beep([523,659,784,988][ev.c],.07,'triangle',.05);if(ev.g)G.floatText(LANES[ev.i%4],2,PK.zEnd,'+3 Gold!','gain');if(ev.b)G.floatText(LANES[ev.i%4],2.4,PK.zEnd,PK.combo+' richtige! +'+PK.cbBonus,'gain');}}
      else if(ev.k==='bad'&&me){G.beep(150,.18,'sawtooth',.05);G.toast('Falsche Kiste!');}
      else if(ev.k==='drop'&&me){G.noise(.2,.1,500);}},
    local(ctx){const s=ctx.s,B=s.B&&ctx.me>=0?s.B[ctx.me]:null;
      remotePose(ctx,{la:-1.3,ra:-1.3});
      if(!B){ctx.ui('');return;}if(!PT.auto)P.pose=PKFLY.length&&G.time-PKFLY[PKFLY.length-1].t0<.25&&PKFLY[PKFLY.length-1].i===ctx.me?{la:-2.2,ra:-1}:{la:-1.3,ra:-1.3};
      const lk=ctx.t<B.lk,q=ctx.st.q||'',g=ctx.st.g||'';let nx='';for(let j=0;j<5;j++){const k=B.k+j;if(k>=q.length)break;const c=+q[k];nx+='<span class="pk'+(j?'':' now')+(g[k]==='1'?' gd':'')+'" style="background:'+PK_COL[c]+'">'+PK_SYM[c]+'</span>';}
      panel(ctx,'<div class="ptP2 ptPak"><div class="q" data-k="q"></div><div class="tb"><i></i></div><div class="ks">'+[0,1,2,3].map(c=>'<button type="button" data-pa="s:'+c+'" style="background:'+PK_COL[c]+'!important"><b>'+PK_SYM[c]+'</b><small>'+PK_NAME[c]+(G.touch?'':' · '+PK_KEY[c])+'</small></button>').join('')+'</div><div class="mi" data-k="i"></div></div>',
        {q:'Jetzt: '+nx,i:lk?'<b class="bad">Falsch! Kurz warten …</b>':'Richtig: <b>'+B.ok+'</b>'+(B.cb>=3?' · Serie: <b class="ok">'+B.cb+'</b>':'')});
      const left=clamp((B.d-ctx.t)/pkLife(ctx.t),0,1);bar(ctx,'.tb i',left,left<.3?'#ff6a4a':left<.6?'#ffd24a':'#9fe870');
      const ks=ctx.el&&ctx.el.querySelector('.ptPak .ks');if(ks&&ks._lk!==lk){ks._lk=lk;ks.classList.toggle('lk',lk);}},
    box(m,x,y,z,c,gold){const h=.38;m.box(null,x-h,y,z-h,x+h,y+h*1.7,z+h,PK_RGB[c]);m.box(null,x-h-.01,y+h*.75,z-.07,x+h+.01,y+h*.95,z+.07,gold?[1,.85,.2]:[.95,.9,.8]);m.box(null,x-.07,y+h*1.7,z-h-.01,x+.07,y+h*1.72,z+h+.01,gold?[1,.85,.2]:[.95,.9,.8]);
      const sy=y+h*1.72;if(c===0)m.box(null,x-.12,sy,z-.12,x+.12,sy+.02,z+.12,[1,1,1]);else if(c===1)m.box(null,x-.14,sy,z-.14,x+.14,sy+.02,z+.14,[.1,.1,.1]);else if(c===2){m.box(null,x-.16,sy,z+.04,x+.16,sy+.02,z+.12,[.1,.1,.1]);m.box(null,x-.06,sy,z-.14,x+.06,sy+.02,z+.04,[.1,.1,.1]);}else{m.box(null,x-.16,sy,z-.04,x+.16,sy+.02,z+.04,[1,1,1]);m.box(null,x-.04,sy,z-.16,x+.04,sy+.02,z+.16,[1,1,1]);}},
    render(ctx,m){const s=ctx.s,q=ctx.st.q;if(!s.B||!q)return;const t=G.time,y0=.8;
      ctx.pl.forEach((p,i)=>{const B=s.B[i],lx=LANES[i%4],ze=PK.zEnd;
        m.box(null,lx-.6,y0-.12,15,lx+.6,y0,ze+.2,[.22,.22,.25]);for(let k=0;k<12;k++){const z=15+((k*1.2+t*(1.2+ctx.t*.03))%(ze-14.8));m.box(null,lx-.62,y0-.02,z,lx+.62,y0+.01,z+.12,[.4,.4,.45]);}
        for(const dz of[15.5,21,27.5])for(const dx of[-.55,.55])m.box(null,lx+dx-.06,0,dz-.06,lx+dx+.06,y0-.12,dz+.06,[.3,.3,.34]);
        for(let c=0;c<4;c++){const bx=lx+(c-1.5)*1.22,bz=ze+1.25;m.box(null,bx-.55,0,bz-.5,bx+.55,.62,bz+.5,PK_RGB[c]);m.box(null,bx-.45,.4,bz-.4,bx+.45,.63,bz+.4,mix(PK_RGB[c],[0,0,0],.45));}
        if(!B||B.k>=PK.len)return;const life=pkLife(ctx.t),u=clamp(1-(B.d-ctx.t)/life,0,1),lk=ctx.t<B.lk;
        for(let j=5;j>=0;j--){const k=B.k+j;if(k>=q.length)continue;const z=j?ze-1.1-j*PK.gap:ze-1.1+u*1.1,x=lx+(lk&&!j?Math.sin(t*40)*.06:0);this.box(m,x,y0,z,+q[k],ctx.st.g[k]==='1');}
        if(ctx.isBot(i))PT.drawBot(m,i,lx-2.6,0,ze+1.4,Math.atan2(2.6,-1.4),{la:-1.3,ra:-1.3});});
      for(let k=PKFLY.length-1;k>=0;k--){const f=PKFLY[k],u=(t-f.t0)/.35;if(u>=1||u<0){if(u>=1)PKFLY.splice(k,1);continue;}const lx=LANES[f.i%4],bx=lx+(f.c-1.5)*1.22,bz=PK.zEnd+1.25;
        this.box(m,lx+(bx-lx)*u,y0+Math.sin(u*PI)*.9-u*.5,PK.zEnd+(bz-PK.zEnd)*u,f.c,f.g);}}
  });

  /* ============================================================
     39  Pfannkuchen-Turm: in deiner Pfanne brät ein Pfannkuchen. Wende ihn, wenn er goldbraun ist. Dann fliegt er hoch.
     Lauf mit der Pfanne darunter und fang ihn. Gefangene kommen auf deinen Teller-Turm. Der höchste Turm gewinnt.
     Goldbraun gewendet fliegt er fast gerade, sonst weiter zur Seite. Verbrannt zählt nicht. Der Koch-Zombie niest manchmal: dann pustet es!
     ============================================================ */
  const PF={T:45,slots:5,sub:.95,z:28.2,pz:27.3,py:1.05,ck:[2.2,1.35],air:[1.35,1],gold:[.55,.8],burn:1.15,raw:.35,minB:.12,pauseOk:.45,pauseMiss:.8,sneeze:[8,12],warn:1.2,plateX:2.95,side:.7};
  const pfX=(i,k)=>LANES[i%4]+(k-2)*PF.sub;
  const pfF=t=>clamp(t/PF.T,0,1);
  const pfBrown=(F,t)=>F.st===0?Math.max(0,(t-F.b)/F.ck):0;
  PT.add({id:'pfanne',nr:39,name:'Pfannkuchen-Turm',col:'#e8b04a',ui:true,time:PF.T,drawBots:true,
    get spots(){return LANES.map(x=>({x:x-PF.side,z:PF.z,yaw:0}));},
    cam(ctx){return ctx.me>=0?camAt(LANES[ctx.me%4]+.3,1.9,PF.pz-.2,G.touch?7.2:6.6,.62,.42,.3):{x:64,y:8,z:42,yaw:0,pitch:-.3};},
    goal:'Wende die Pfannkuchen und fang sie wieder. Der höchste Turm gewinnt.',
    short:'Pfannkuchen hochwerfen und fangen',desc:'In deiner Pfanne brät ein Pfannkuchen. Wende ihn, wenn der Balken im goldenen Teil ist. Dann fliegt er hoch. Lauf mit der Pfanne unter den hellen Ring und fang ihn. Goldbraun fliegt er fast gerade. Rohe und verbrannte Pfannkuchen zählen nicht. Achtung: Der Koch-Zombie niest manchmal!',
    pc:'A und D oder ← und →: Pfanne bewegen. Leertaste oder ↑: wenden.',touch:'Tippe ◀ und ▶ zum Bewegen und „Wenden!“ zum Hochwerfen.',
    keys:{ArrowLeft:'m:-1',KeyA:'m:-1',ArrowRight:'m:1',KeyD:'m:1',Space:'f',ArrowUp:'f',KeyW:'f',Enter:'f'},
    fmt:v=>v+(v===1?' Pfannkuchen':' Pfannkuchen'),chip:v=>v+' 🥞',
    where(ctx,i){const F=ctx.s.F&&ctx.s.F[i];return F?{x:pfX(i,F.k)-PF.side,z:PF.z,y:0}:null;},
    start(ctx){ctx.s.F=ctx.pl.map(()=>({k:2,st:0,b:0,ck:PF.ck[0],ft:0,fx:2,tx:2,at:PF.air[0],q:0,n:0,pe:0,bt:0}));ctx.s.sw=0;ctx.s.ss=-9;ctx.H={sn:rnd(PF.sneeze[0],PF.sneeze[1])};
      ctx.B=ctx.pl.map(()=>({c:-1,bt:.67,f:'',rt:0,wr:false,home:0}));ctx.s.pp=ctx.pl.map(()=>0);},
    flip(ctx,i,auto){const F=ctx.s.F[i];if(!F||F.st!==0)return false;const br=pfBrown(F,ctx.t);if(!auto&&br<PF.minB)return false;
      const q=br>=PF.burn||auto?2:br<PF.raw?3:br>=PF.gold[0]&&br<=PF.gold[1]?1:0;let d;
      if(q===1)d=Math.random()<.7?0:(Math.random()<.5?-1:1);else if(q===2)d=Math.random()<.5?-2:2;else d=(Math.random()<.45?1:2)*(Math.random()<.5?-1:1);
      let tx=F.k+d;if(tx<0||tx>=PF.slots)tx=F.k-d;tx=clamp(tx,0,PF.slots-1);
      F.st=1;F.ft=+ctx.t.toFixed(2);F.fx=F.k;F.tx=tx;F.at=+(PF.air[0]+(PF.air[1]-PF.air[0])*pfF(ctx.t)).toFixed(2);F.q=q;F.bt=+Math.min(br,1.3).toFixed(2);
      if(q===1)ctx.s.pp[i]++;ctx.fx({k:'flip',i,q});return true;},
    move(ctx,i,d){const F=ctx.s.F[i];if(!F)return;F.k=clamp(F.k+(+d>0?1:-1),0,PF.slots-1);},
    input(ctx,i,a,v){if(a==='m')this.move(ctx,i,v);else if(a==='f')this.flip(ctx,i,false);},
    update(ctx,dt){const s=ctx.s,H=ctx.H,f=pfF(ctx.t);
      H.sn-=dt;s.sw=H.sn<PF.warn?1:0;
      if(H.sn<=0){H.sn=rnd(PF.sneeze[0],PF.sneeze[1]);s.ss=+ctx.t.toFixed(2);let blown=0;
        s.F.forEach(F=>{if(F.st!==1||ctx.t-F.ft>F.at-.35)return;const d=F.tx<=0?1:F.tx>=PF.slots-1?-1:(Math.random()<.5?-1:1);F.tx+=d;blown++;});ctx.fx({k:'sneeze',c:blown});}
      s.F.forEach((F,i)=>{
        if(F.st===0&&pfBrown(F,ctx.t)>=PF.burn+.25)this.flip(ctx,i,true);
        else if(F.st===1&&ctx.t>=F.ft+F.at){if(F.k===F.tx){if(F.q>=2){ctx.fx({k:F.q===3?'raw':'burnt',i});}else{F.n++;s.sc[i]=F.n;ctx.fx({k:'catch',i,q:F.q});}F.st=2;F.pe=+(ctx.t+PF.pauseOk).toFixed(2);}
          else{ctx.fx({k:'miss',i,x:pfX(i,F.tx)});F.st=2;F.pe=+(ctx.t+PF.pauseMiss).toFixed(2);}}
        else if(F.st===2&&ctx.t>=F.pe){F.st=0;F.b=+ctx.t.toFixed(2);F.ck=+(PF.ck[0]+(PF.ck[1]-PF.ck[0])*f).toFixed(2);}
        if(!ctx.isBot(i))return;const B=ctx.B[i],sk=ctx.skill(i);
        if(F.st===0){if(B.c!==F.b){B.c=F.b;B.bt=.675+rnd(-1,1)*.55*(1-sk);if(Math.random()<(1-sk)*.12)B.bt=rnd(.2,1.12);B.home=rnd(.3,.8);}
          B.home-=dt;if(B.home<=0&&F.k!==2&&Math.random()<.5+sk*.5){this.move(ctx,i,2-F.k);B.home=rnd(.25,.5);}
          if(pfBrown(F,ctx.t)>=B.bt)this.flip(ctx,i,false);}
        else if(F.st===1){const sig=F.ft+'|'+F.tx;if(B.f!==sig){B.f=sig;B.rt=rnd(.25,.55)*(1.8-1.2*sk);B.wr=Math.random()<(1-sk)*.22;}
          B.rt-=dt;if(B.rt<=0&&F.k!==F.tx){let d=Math.sign(F.tx-F.k);if(B.wr){d=-d;B.wr=false;if(F.k+d<0||F.k+d>=PF.slots)d=-d;}this.move(ctx,i,d);B.rt=rnd(.15,.3)*(1.7-1.1*sk);}}});},
    onEv(ctx,ev){const me=ev.i===ctx.me,x=ev.i!=null?LANES[ev.i%4]:64;
      if(ev.k==='flip'){G.noise(.12,me?.1:.03,1400);if(me&&ev.q===1){G.beep(988,.08,'triangle',.05);G.floatText(x,2.6,PF.z-1,'Goldbraun!','gain');}else if(me&&ev.q>=2)G.floatText(x,2.6,PF.z-1,ev.q===3?'Noch roh!':'Verbrannt!','dmg');}
      else if(ev.k==='catch'){G.beep(ev.q===1?880:660,.09,'triangle',me?.06:.02);if(me)setTimeout(()=>G.beep(1175,.1,'triangle',.05),90);}
      else if((ev.k==='burnt'||ev.k==='raw')&&me){G.toast(ev.k==='raw'?'Der war noch roh. Der zählt nicht.':'Der war verbrannt. Der zählt nicht.');G.beep(200,.15,'triangle',.04);}
      else if(ev.k==='miss'){G.puff(ev.x,.2,PF.z,[.95,.8,.45],10);G.noise(.15,me?.12:.04,500);if(me)G.toast('Platsch! Daneben.');}
      else if(ev.k==='sneeze'){G.noise(.4,.16,1100);G.beep(500,.25,'sawtooth',.04,-300);G.banner(ev.c?'Hatschi! Der Wind pustet die Pfannkuchen weg!':'Hatschi!');}},
    local(ctx,dt){const s=ctx.s,F=s.F&&ctx.me>=0?s.F[ctx.me]:null;
      remotePose(ctx,{la:-.4,ra:-1.2});
      if(!F){ctx.ui('');return;}
      if(!PT.auto){const tx=pfX(ctx.me,F.k)-PF.side;P.x+=(tx-P.x)*Math.min(1,(dt||.03)*14);P.z=PF.z;P.y=0;P.yaw=0;P.pose={la:-.4,ra:-1.2};}
      const br=pfBrown(F,ctx.t),hot=F.st===0&&br>=PF.gold[0]&&br<=PF.gold[1];
      panel(ctx,'<div class="ptP2 ptPf"><div class="br"><span></span><i></i></div><div class="row"><button type="button" data-pa="m:-1">◀</button><button type="button" class="go" data-pa="f">Wenden!</button><button type="button" data-pa="m:1">▶</button></div><div class="mi" data-k="i"></div></div>',
        {i:s.sw?'<b class="bad">Der Koch-Zombie muss gleich niesen …</b>':F.st===1?'<b>Fang ihn!</b> Lauf unter den hellen Ring.':F.st===2?'Gleich kommt der nächste.':hot?'<b class="ok">Jetzt wenden!</b>':br>1?'<b class="bad">Er brennt an!</b>':(br<PF.raw?'Noch roh …':'Gleich goldbraun …')+' · Turm: <b>'+F.n+'</b>'});
      bar(ctx,'.br i',F.st===0?br/PF.burn:0,F.st===0?(br>PF.gold[1]?'#7a3b1a':br>=PF.gold[0]?'#ffb52e':'#ffe9a8'):'#555');
      const gb=ctx.el&&ctx.el.querySelector('.ptPf .go');if(gb){gb.disabled=F.st!==0||br<PF.minB;gb.classList.toggle('hot',hot);}},
    cake(m,b,c){m.box(b,-.36,0,-.36,.36,.09,.36,c);m.box(b,-.3,.09,-.3,.3,.1,.3,mix(c,[1,1,1],.12));},
    render(ctx,m){const s=ctx.s;if(!s.F)return;const t=G.time,warn=s.sw,sz=ctx.t-s.ss<1;
      const cx=64,cz=21.2;PT.drawZ(m,cx,0,cz,0,{s:1.6,la:warn?-1.2+Math.sin(t*3)*.2:-2.5+Math.sin(t*4)*.3,ra:-1.8,hat:[.97,.97,.97],walk:sz?t*20:0});
      m.box(null,cx-1.4,0,cz+.9,cx+1.4,1.2,cz+1.7,[.6,.62,.66]);m.box(null,cx-1.45,1.2,cz+.85,cx+1.45,1.28,cz+1.75,[.25,.25,.28]);
      if(sz)for(let k=0;k<6;k++){const u=(ctx.t-s.ss)*6+k*.5;m.box(null,cx-.1+Math.sin(k)*u*.2,2.7-u*.1,cz+1+u,cx+.1+Math.sin(k)*u*.2,2.9-u*.1,cz+1.2+u,[.85,.95,1]);}
      ctx.pl.forEach((p,i)=>{const F=s.F[i];if(!F)return;const lx=LANES[i%4];
        m.box(null,lx-2.6,.03,PF.z-1.2,lx+2.6,.05,PF.z+1,mix(PT.PRGB[i%4],[1,1,1],.6));
        for(let k=0;k<PF.slots;k++){const x=pfX(i,k);m.box(null,x-.05,.05,PF.z-1.15,x+.05,.07,PF.z-1.05,[.9,.9,.9]);}
        const px=ctx.isBot(i)||i!==ctx.me||PT.auto?pfX(i,F.k):P.x+PF.side;
        m.box(null,px-.45,PF.py-.06,PF.pz-.45,px+.45,PF.py,PF.pz+.45,[.18,.18,.2]);m.box(null,px-.45,PF.py,PF.pz-.45,px+.45,PF.py+.09,PF.pz-.4,[.25,.25,.28]);m.box(null,px-.45,PF.py,PF.pz+.4,px+.45,PF.py+.09,PF.pz+.45,[.25,.25,.28]);
        m.box(null,px-.05,PF.py-.04,PF.pz+.45,px+.05,PF.py+.02,PF.pz+.95,[.4,.25,.12]);
        const br=pfBrown(F,ctx.t),cc=b=>b<PF.gold[0]?mix([1,.93,.68],[.96,.72,.32],b/PF.gold[0]):b<=PF.gold[1]?[.96,.68,.28]:mix([.75,.42,.18],[.2,.12,.08],clamp((b-PF.gold[1])/(PF.burn-PF.gold[1]),0,1));
        if(F.st===0){this.cake(m,M.tr(px,PF.py+.01,PF.pz),cc(br));if(br>.9&&Math.floor(t*8+i)%2)m.box(null,px-.05,PF.py+.3,PF.pz-.05,px+.05,PF.py+.5,PF.pz+.05,[.5,.5,.5]);}
        else if(F.st===1){const u=clamp((ctx.t-F.ft)/F.at,0,1),x=pfX(i,F.fx)+(pfX(i,F.tx)-pfX(i,F.fx))*u,y=PF.py+.05+Math.sin(u*PI)*2.6,b=M.mul(M.tr(x,y,PF.pz),M.rx(u*PI*2*(F.q===1?1:1.5)));
          this.cake(m,b,cc(F.bt));const tx=pfX(i,F.tx);PT.ring(m,tx,PF.pz,.5,i===ctx.me?glow([1,1,.75]):[.95,.95,.85],.07);}
        const n=Math.min(40,F.n),plx=lx+PF.plateX;m.box(null,plx-.5,.75,PF.z-.5,plx+.5,.82,PF.z+.5,[.95,.95,.97]);m.box(null,plx-.3,0,PF.z-.3,plx+.3,.75,PF.z+.3,[.55,.36,.2]);
        for(let k=0;k<n;k++){const w=Math.sin(k*1.7)*.04;this.cake(m,M.tr(plx+w,.82+k*.1,PF.z),k%2?[.96,.7,.3]:[.92,.64,.26]);}
        if(n>0)m.box(null,plx-.1,.82+n*.1,PF.z-.1,plx+.1,.9+n*.1,PF.z+.1,[1,.95,.6]);
        if(ctx.isBot(i))PT.drawBot(m,i,px-PF.side,0,PF.z+.15,PI,{la:-.4,ra:-1.2,walk:0});});}
  });

  /* ================= Aussehen ================= */
  G.css(`
#ptOv .ptHeart{color:#ff5a6e;letter-spacing:2px}
#ptOv .ptGolf{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:stretch}
#ptOv .ptGolf .lr{min-width:110px;font-size:36px!important;background:#3f8fe0!important;touch-action:none;user-select:none;-webkit-user-select:none}
#ptOv .ptGolf .mid{display:flex;flex-direction:column;justify-content:flex-end}#ptOv .ptGolf .mid .mi{margin:0 0 4px}
#ptOv .ptGolf .go{min-height:62px!important;font-size:24px!important;background:#58b368!important;color:#0d240f!important;touch-action:none;user-select:none;-webkit-user-select:none}
#ptOv .ptGolf .go.hot{background:#ffd24a!important;color:#2a1d00!important}#ptOv .ptGolf .go:disabled{opacity:.45}
body.touch #ptOv .ptGolf .lr{min-width:96px}body.touch #ptOv .ptGolf .go{min-height:52px!important}body.touch #ptOv .ptGolf .mid .mi{margin:0 0 2px}
#ptOv .ptPf .row{display:flex;gap:10px;justify-content:center;align-items:stretch}
#ptOv .ptPf .row button{min-height:70px!important;min-width:110px;font-size:34px!important;background:#3f8fe0!important;touch-action:none;user-select:none;-webkit-user-select:none}
#ptOv .ptPf .row .go{min-width:200px;font-size:24px!important;background:#58b368!important;color:#0d240f!important}
#ptOv .ptPf .row .go.hot{background:#ffd24a!important;color:#2a1d00!important}
#ptOv .ptPf .row .go:disabled{opacity:.45}
#ptOv .ptGolf .pw,#ptOv .ptPak .tb{height:12px;width:100%;border-radius:6px;background:#2b2140;border:2px solid #0b0f0c;margin:0 auto 6px;max-width:420px;overflow:hidden}
#ptOv .ptGolf .pw i,#ptOv .ptPak .tb i{display:block;height:100%;width:0;background:#9fe870}
#ptOv .ptPf .br{position:relative;height:16px;border-radius:8px;background:#2b2140;border:2px solid #0b0f0c;margin:0 auto 6px;max-width:420px;overflow:hidden}
#ptOv .ptPf .br i{position:absolute;left:0;top:0;bottom:0;width:0;background:#ffe9a8}
#ptOv .ptPf .br span{position:absolute;top:0;bottom:0;left:47.8%;width:21.7%;background:rgba(255,200,60,.35);border-left:2px solid #ffd24a;border-right:2px solid #ffd24a;z-index:1}
#ptOv .ptPak .q{display:flex;gap:6px;justify-content:center;align-items:center;margin:0 0 6px;font-size:14px}
#ptOv .ptPak .q .pk{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:6px;border:2px solid #0b0f0c;color:#111;font-weight:900;opacity:.75}
#ptOv .ptPak .q .pk.now{width:38px;height:38px;font-size:20px;opacity:1;box-shadow:0 0 0 3px #fff}#ptOv .ptPak .q .pk.gd{border-color:#ffd24a;box-shadow:0 0 0 3px #ffd24a}
#ptOv .ptPak .ks{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
#ptOv .ptPak .ks button{min-height:72px!important;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#111!important}
#ptOv .ptPak .ks button b{font-size:30px;line-height:1}#ptOv .ptPak .ks button small{font-size:12.5px;font-weight:800}
#ptOv .ptPak .ks.lk button{opacity:.45}
body.touch body.touch #ptOv .ptPf .row button{min-height:58px!important;min-width:92px}
body.touch body.touch #ptOv .ptPf .row .go{min-width:150px}
body.touch #ptOv .ptPak .ks button{min-height:58px!important}body.touch #ptOv .ptPak .q .pk.now{width:30px;height:30px}
body.touch #ptOv .ptGolf .pw,body.touch #ptOv .ptPf .br,body.touch #ptOv .ptPak .tb{margin-bottom:3px}
`);

  /* ================= Sticker und Erfolge ================= */
  try{const A=SH.album;if(A&&A.def){A.def('pty_lava','Lava-Held','#ff5a1f',false,'Party');A.def('pty_golf','Gehirn-Ass','#f39ab5',true,'Party');A.def('pty_pfanne','Pfannkuchen-Profi','#e8b04a',false,'Party');A.def('pty_taxi','Taxi-Profi','#ffcf33',false,'Party');}}catch(e){}
  const rw=(id,fn)=>{const g=PT.game(id);if(g&&!g.reward)g.reward=function(ctx,res,me){try{fn(ctx,res,me);}catch(e){}};};
  rw('lava',(ctx,res,me)=>{if(ctx.s.hp&&ctx.s.hp[me]>=LV.hp){data().lavaFull=(data().lavaFull||0)+1;give('pty_lava');}});
  rw('golf',()=>{if((data().golfAce||0)>0)give('pty_golf');});
  rw('pfanne',(ctx,res,me)=>{if(res.sc[me]>=12)give('pty_pfanne');});
  rw('taxi',(ctx,res,me)=>{if(res.sc[me]>=25)give('pty_taxi');});
  if(G.achDef){
    G.achDef('ptLava','Lava-Held','Überstehe den Lava-Boden ohne ein Herz zu verlieren',()=>(data().lavaFull||0)>=1,2);
    G.achDef('ptKisten','Kisten-König','Gewinne beim Kisten-Schubser',()=>(data().wins.kisten||0)>=1,2);
    G.achDef('ptTaxi','Taxi-Profi','Hol 25 Punkte beim Zombie-Taxi',()=>(data().hi.taxi||0)>=25,2);
    G.achDef('ptGolf','Gehirn-Ass','Loche beim Gehirn-Golf mit einem Schlag ein',()=>(data().golfAce||0)>=1,2);
    G.achDef('ptPaket','Paket-Profi','Hol 40 Punkte beim Paket-Band',()=>(data().hi.paket||0)>=40,2);
    G.achDef('ptPfanne','Pfannkuchen-Profi','Staple 12 Pfannkuchen beim Pfannkuchen-Turm',()=>(data().hi.pfanne||0)>=12,2);
  }
  SH.party3={LV,KS,KZ,TX,GO,HOLES,PK,PF,GL,gSim,gBest,gStep,lvAt,lvPos,pfX};
});
