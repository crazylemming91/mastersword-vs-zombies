/* Mod „party2b“ (4.12.): Party-Spiele 22 bis 28 (Paket 2, zweiter Teil). Braucht mods/party.js (G.shared.party).
   22 Spiegel-Zombie, 23 Zug-Fahrt, 24 Schneeball-Schlacht, 25 Wettrennen auf Zombies, 26 Pilz-Springen, 27 Geister-Labyrinth, 28 Zombie-Chor.
   Alle Zahlen sind Vorschläge. */
MVZ.mod('party2b',function(G){
  'use strict';
  const PT=G.shared.party;if(!PT)return;
  const {P,M}=G,SH=G.shared,hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd,PI=Math.PI,esc=G.esc;
  const FIELD=PT.FIELD,FC=PT.FC;
  const pick=a=>a[Math.floor(Math.random()*a.length)];
  const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));const t=a[i];a[i]=a[j];a[j]=t;}return a;};
  const facing=(x,z,tx,tz)=>Math.atan2(tx-x,-(tz-z));    // Spieler-Blick (P.yaw): vorwärts ist (sin, -cos)
  const zyaw=(x,z,tx,tz)=>Math.atan2(tx-x,tz-z);         // Figuren-Blick (Modell schaut nach +z)
  const LANES=[53.5,60.5,67.5,74.5];
  const data=()=>PT.data();
  const give=id=>{try{SH.album&&SH.album.give(id);}catch(e){}};
  const glow=(c,k)=>{const l=G.MOD.light,f=k||1;return[c[0]*f/Math.max(.15,l[0]),c[1]*f/Math.max(.15,l[1]),c[2]*f/Math.max(.15,l[2])];};
  function remotePose(ctx,fn){try{ctx.pl.forEach((p,i)=>{if(p.bot||i===ctx.me)return;const r=G.NET.remotes.find(x=>x.id===p.id);if(!r)return;const q=fn(i);r.pose=q?Object.assign({},q):null;r._ptPose=true;});}catch(e){}}
  /* Fenster mit festen Knöpfen: frame (HTML mit data-k="name") wird nur neu gebaut, wenn er sich ändert. parts füllt die Stellen mit data-k. */
  function panel(ctx,frame,parts){if(ctx._frame!==frame||!ctx.el||!ctx.el.firstChild){ctx._frame=frame;ctx._parts={};ctx.ui(frame);}const el=ctx.el;if(!el)return;
    for(const k in parts){if(ctx._parts[k]===parts[k])continue;ctx._parts[k]=parts[k];const e=el.querySelector('[data-k="'+k+'"]');if(e)e.innerHTML=parts[k];}}
  const SIDE=[{x:56.6,z:15.2,yaw:PI},{x:59.4,z:15.6,yaw:PI},{x:68.6,z:15.6,yaw:PI},{x:71.4,z:15.2,yaw:PI}];

  /* ============================================================
     22  Spiegel-Zombie: der große Zombie zeigt eine Folge von Bewegungen. Merk sie dir und mach sie genau nach.
     Jede Runde wird die Folge eins länger.
     ============================================================ */
  const SP={T:85,step:.8,inBase:3,inPer:.9,rev:1.8,len0:3,maxR:8};
  const POSES=[{n:'Arme hoch',k:'⇑',la:-3,ra:-3,dy:.12},{n:'Links',k:'⇐',la:-2.9,ra:-.25,dy:0},{n:'Rechts',k:'⇒',la:-.25,ra:-2.9,dy:0},{n:'Hocke',k:'⇓',la:-1.5,ra:-1.5,dy:-.45,ll:.7,rl:.7}];
  const PTONE=[784,523,659,392];
  let SPL={p:-1,t:0};
  PT.add({id:'spiegel',nr:22,name:'Spiegel-Zombie',col:'#a0b8d0',ui:true,time:SP.T,drawBots:true,spots:SIDE,
    short:'Bewegungen merken und nachmachen',desc:'Der Spiegel-Zombie zeigt dir eine Folge von Bewegungen. Merk sie dir gut! Dann bist du dran und machst sie genau nach. Jede Runde kommt eine Bewegung dazu.',
    pc:'Pfeiltasten oder W A S D: hoch heißt Arme hoch, links, rechts, runter heißt Hocke. Oder klick die Knöpfe.',touch:'Tippe die Knöpfe in der richtigen Reihenfolge.',
    keys:{ArrowUp:'p:0',KeyW:'p:0',ArrowLeft:'p:1',KeyA:'p:1',ArrowRight:'p:2',KeyD:'p:2',ArrowDown:'p:3',KeyS:'p:3'},
    fmt:v=>v+(v===1?' Punkt':' Punkte'),
    start(ctx){const q=[];for(let k=0;k<SP.len0+SP.maxR;k++){let v;do v=Math.floor(Math.random()*4);while(k>1&&v===q[k-1]&&v===q[k-2]);q.push(v);}
      ctx.st.q=q;const n=ctx.pl.length;Object.assign(ctx.s,{r:0,ph:'show',sh:.4,qe:+(.4+SP.len0*SP.step+.4).toFixed(2),k:new Array(n).fill(0),x:new Array(n).fill(0),lp:new Array(n).fill(-1),lt:new Array(n).fill(-9)});
      ctx.B=ctx.pl.map(()=>({t:0}));},
    len:(ctx)=>SP.len0+(ctx.s.r||0),
    enter(){SPL={p:-1,t:0};},
    localAct(ctx,a,v){if(a!=='p'||ctx.me<0||PT.auto)return a==='p';const s=ctx.s;if(s.ph!=='in'||s.x[ctx.me])return true;SPL={p:+v,t:.45};G.beep(PTONE[+v]||600,.18,'triangle',.05);return false;},
    press(ctx,i,v){const s=ctx.s;if(s.ph!=='in'||s.x[i]||!(v>=0&&v<4))return;const L=this.len(ctx);s.lp[i]=v;s.lt[i]=+ctx.t.toFixed(2);
      if(ctx.st.q[s.k[i]]===v){s.k[i]++;s.sc[i]++;if(s.k[i]>=L){s.x[i]=2;s.sc[i]+=2;ctx.fx({k:'done',i});}}
      else{s.x[i]=1;ctx.fx({k:'fail',i});}},
    input(ctx,i,a,v){if(a==='p')this.press(ctx,i,+v);},
    update(ctx,dt){const s=ctx.s,t=ctx.t,L=this.len(ctx);
      if(s.ph==='show'&&t>=s.qe){s.ph='in';s.qe=+(t+SP.inBase+SP.inPer*L).toFixed(2);s.k=s.k.map(()=>0);s.x=s.x.map(()=>0);ctx.B.forEach(B=>{B.t=rnd(.5,1.1);});ctx.fx({k:'go'});}
      else if(s.ph==='in'){
        ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i)||s.x[i])return;const B=ctx.B[i];B.t-=dt;if(B.t>0)return;B.t=rnd(.3,.75)*(1.3-ctx.skill(i)*.5);
          const ok=Math.random()<.985-(L-2)*(.075-.065*ctx.skill(i));const want=ctx.st.q[s.k[i]];this.press(ctx,i,ok?want:(want+1+Math.floor(Math.random()*3))%4);});
        if(t>=s.qe||s.x.every(v=>v)){s.x=s.x.map(v=>v||1);s.ph='rev';s.qe=+(t+SP.rev).toFixed(2);ctx.fx({k:'rev'});}}
      else if(s.ph==='rev'&&t>=s.qe){const nl=L+1,need=.4+nl*SP.step+.4+SP.inBase+SP.inPer*nl;
        if(s.r+1>=SP.maxR||t+need>ctx.T-.2){ctx.finish();return;}
        s.r++;s.ph='show';s.sh=+(t+.4).toFixed(2);s.qe=+(t+.4+nl*SP.step+.4).toFixed(2);}},
    onEv(ctx,ev){if(ev.k==='go')G.beep(988,.12,'square',.04);else if(ev.k==='done'){if(ev.i===ctx.me){G.beep(784,.1,'triangle',.05);setTimeout(()=>G.beep(1175,.2,'triangle',.05),110);G.toast('Richtig! Alles genau nachgemacht.');}}
      else if(ev.k==='fail'&&ev.i===ctx.me){G.beep(160,.25,'sawtooth',.04);G.toast('Ups, das war falsch. Nächste Runde klappt es!');}},
    shown(ctx){const s=ctx.s;if(s.ph!=='show')return -1;const u=ctx.t-s.sh;if(u<0)return -1;const j=Math.floor(u/SP.step);if(j>=this.len(ctx)||u-j*SP.step>SP.step*.78)return -1;return j;},
    local(ctx,dt){const s=ctx.s;if(!s.k)return;const L=this.len(ctx),j=this.shown(ctx);
      if(j>=0&&ctx._sj!==s.r*100+j){ctx._sj=s.r*100+j;G.beep(PTONE[ctx.st.q[j]],.22,'sine',.05);}
      if(SPL.t>0)SPL.t-=dt;
      if(ctx.me>=0)P.pose=SPL.t>0&&SPL.p>=0?Object.assign({},POSES[SPL.p]):null;
      remotePose(ctx,i=>ctx.t-s.lt[i]<.45&&s.lp[i]>=0?POSES[s.lp[i]]:null);
      const me=ctx.me,x=me>=0?s.x[me]:0,k=me>=0?s.k[me]:0;
      let h='Runde '+(s.r+1)+' · '+L+' Bewegungen · ';
      if(s.ph==='show')h+='<b>Schau genau hin!</b>';
      else if(s.ph==='in')h+=me<0?'Die anderen sind dran.':x===2?'<b class="ok">Geschafft!</b>':x===1?'<b class="bad">Ups! Warte auf die nächste Runde.</b>':'<b>Jetzt du!</b> '+k+' von '+L+' · noch '+Math.max(0,Math.ceil(s.qe-ctx.t))+' s';
      else h+='Die Folge war: '+ctx.st.q.slice(0,L).map(v=>POSES[v].k).join(' ');
      const dots=Array.from({length:L},(v,n)=>'<i class="'+(s.ph==='show'?(n===j?'on':n<j||(j<0&&ctx.t>s.sh+n*SP.step)?'was':''):(n<k?'ok':''))+'"></i>').join('');
      panel(ctx,'<div class="ptP2 ptSpg"><div class="mi" data-k="i"></div><div class="dots" data-k="d"></div>'+(me>=0?'<div class="ks">'+POSES.map((p,n)=>'<button type="button" data-pa="p:'+n+'"'+(s.ph!=='in'||x?' disabled':'')+'><b>'+p.k+'</b><small>'+p.n+'</small></button>').join('')+'</div>':'')+'</div>',{i:h,d:dots});},
    render(ctx,m){const s=ctx.s;if(!s.k)return;const j=this.shown(ctx),q=j>=0?POSES[ctx.st.q[j]]:null,t=G.time;
      m.box(null,61,0,10.15,67,.25,10.6,[.75,.78,.82]);m.box(null,61.2,.25,10.3,66.8,5.6,10.5,[.55,.65,.75]);m.box(null,61.6,.6,10.5,66.4,5.2,10.55,[.82,.9,1]);
      for(const x of[61,66.8])m.box(null,x,.25,10.25,x+.2,5.8,10.6,[.85,.7,.25]);m.box(null,61,5.6,10.25,67,5.8,10.6,[.85,.7,.25]);
      const b=Math.sin(t*2)*.04;PT.drawZ(m,64,.25+(q?q.dy:b),11.6,0,{s:1.7,la:q?q.la:-.3+b,ra:q?q.ra:-.3-b,walk:q&&q.ll?1.2:0,hat:[.75,.85,1]});
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const sp=SIDE[i%4],on=ctx.t-s.lt[i]<.45&&s.lp[i]>=0,o=on?POSES[s.lp[i]]:null;
        PT.drawBot(m,i,sp.x,o?Math.max(0,o.dy):0,sp.z,0,{la:o?o.la:-.3,ra:o?o.ra:-.3,walk:o&&o.ll?1.2:0});
        if(s.ph!=='show'&&s.x[i]){const c=s.x[i]===2?[.35,.9,.35]:[.95,.3,.25];m.box(null,sp.x-.18,3.05,sp.z-.18,sp.x+.18,3.4,sp.z+.18,c);}});}
  });

  /* ============================================================
     23  Zug-Fahrt: der Zombie-Zug fährt los. Leg die Schiene davor schneller, als er fährt.
     Auf Wiese kommt eine Schiene, über Wasser eine Brücke, in den Berg ein Tunnel.
     ============================================================ */
  const ZU={T:60,tile:2,zT:30.5,ahead:9,v0:.8,vk:.035,lock:.55,crash:2.2,pen:2,back:3};
  const ZK=[{n:'Schiene',g:'Wiese',c:[.42,.72,.3],b:'#58b368'},{n:'Brücke',g:'Wasser',c:[.25,.55,.9],b:'#3f8fe0'},{n:'Tunnel',g:'Berg',c:[.55,.53,.5],b:'#8a8580'}];
  let zuSent=0;
  PT.add({id:'zug',nr:23,name:'Zug-Fahrt',col:'#3d5a80',ui:true,time:ZU.T,drawBots:true,
    get spots(){return LANES.map(x=>({x,z:ZU.zT+2.2,y:1,yaw:0}));},
    cam(ctx){return ctx.me>=0?{x:LANES[ctx.me%4],y:9.5,z:ZU.zT+6.2,yaw:0,pitch:-.82}:{x:64,y:12,z:45,yaw:0,pitch:-.5};},
    short:'Schienen legen, bevor der Zug kommt',desc:'Der Zombie-Zug fährt los und wird immer schneller. Leg vor ihm die Strecke! Auf die Wiese kommt eine Schiene, aufs Wasser eine Brücke, in den Berg ein Tunnel. Holt dich der Zug ein, gibt es einen Rumms und zwei Punkte weniger.',
    pc:'Tasten 1, 2, 3 (oder A, W, D) für Schiene, Brücke, Tunnel. Oder klick die Knöpfe.',touch:'Tippe auf Schiene, Brücke oder Tunnel. Die Farbe zeigt dir, was passt.',
    keys:{Digit1:'l:0',KeyA:'l:0',ArrowLeft:'l:0',Digit2:'l:1',KeyW:'l:1',ArrowUp:'l:1',Digit3:'l:2',KeyD:'l:2',ArrowRight:'l:2'},
    fmt(v,i,ctx){return ctx&&ctx.s.Z?v+' Punkte ('+ctx.s.Z[i].n+' Stücke, '+ctx.s.Z[i].cr+' Rumms)':v+' Punkte';},
    where(ctx,i){return{x:LANES[i%4],z:ZU.zT+2.2,y:1};},
    start(ctx){let g='';while(g.length<400){const k=Math.random()<.5?0:Math.random()<.5?1:2,n=1+Math.floor(Math.random()*3);g+=String(k).repeat(n);}ctx.st.g=g;
      ctx.s.Z=ctx.pl.map(()=>({n:2,p:0,lk:0,cr:0,w:0,q:0}));ctx.s.sc=ctx.pl.map(()=>2);ctx.B=ctx.pl.map(()=>({t:rnd(.4,.9)}));},
    enter(){zuSent=0;},
    localAct(ctx,a){if(a==='l'&&ctx.me>=0&&!PT.auto)zuSent++;return false;},
    lay(ctx,i,v){const Z=ctx.s.Z[i];if(!Z)return;Z.q++;if(Z.lk>0)return;
      if(+ctx.st.g[Z.n]===v){Z.n++;ctx.fx({k:'lay',i,v});}else{Z.lk=ZU.lock;ctx.fx({k:'wrong',i});}},
    input(ctx,i,a,v){if(a==='l')this.lay(ctx,i,+v);},
    update(ctx,dt){const v=ZU.v0+ZU.vk*ctx.t;
      ctx.s.Z.forEach((Z,i)=>{if(Z.lk>0)Z.lk=Math.max(0,Z.lk-dt);
        if(Z.w>0)Z.w=Math.max(0,Z.w-dt);else{Z.p+=v*dt;if(Z.p>=Z.n-.05){Z.p=Math.max(0,Z.n-ZU.back);Z.cr++;Z.w=ZU.crash;ctx.fx({k:'crash',i});}}
        if(ctx.isBot(i)){const B=ctx.B[i],sk=ctx.skill(i);B.t-=dt;if(B.t<=0&&Z.lk<=0){B.t=rnd(.38,.7)*(1.5-sk);const ok=Math.random()>.12*(1.25-sk),want=+ctx.st.g[Z.n];this.lay(ctx,i,ok?want:(want+1)%3);}}
        ctx.s.sc[i]=Math.max(0,Z.n-ZU.pen*Z.cr);});},
    onEv(ctx,ev){const me=ev.i===ctx.me;
      if(ev.k==='lay'){if(me)G.beep([392,523,659][ev.v]||500,.05,'square',.03);}
      else if(ev.k==='wrong'){if(me){G.beep(150,.15,'sawtooth',.04);G.toast('Passt nicht! Schau auf die Farbe.');}}
      else if(ev.k==='crash'){G.noise(.4,me?.2:.05,300);if(me){G.banner('Rumms! Der Zug war schneller.');G.beep(90,.4,'sawtooth',.05,-30);}}},
    local(ctx){const s=ctx.s;if(!s.Z)return;const me=ctx.me,Z=me>=0?s.Z[me]:null;
      if(me>=0&&Z){P.x=LANES[me%4];P.z=ZU.zT+2.2;P.y=1;P.yaw=0;P.pose={la:-1.5,ra:-.3};}
      remotePose(ctx,()=>({la:-1.5,ra:-.3}));
      if(!Z){ctx.ui('');return;}
      const pend=ctx.host?0:Math.max(0,zuSent-Z.q),n=Z.n+pend,lead=Math.max(0,Math.floor(n-Z.p));
      let q='';for(let k=0;k<5;k++){const g=+ctx.st.g[n+k];q+='<span class="tl'+(k===0?' now':'')+'" style="background:'+ZK[g].b+'">'+ZK[g].g+'</span>';}
      panel(ctx,'<div class="ptP2 ptZug"><div class="mi" data-k="i"></div><div class="q" data-k="q"></div><div class="ks">'+ZK.map((k,j)=>'<button type="button" data-pa="l:'+j+'" style="background:'+k.b+'"><b>'+k.n+'</b><small>für '+k.g+'</small></button>').join('')+'</div></div>',
        {i:(Z.w>0?'<b class="bad">Rumms! Der Zug steht kurz.</b>':Z.lk>0?'<b class="bad">Passt nicht!</b>':'Vorsprung: <b class="'+(lead<3?'bad':'ok')+'">'+lead+'</b> Stücke')+' · Punkte <b>'+(s.sc[me]||0)+'</b>',q:'Als Nächstes: '+q});},
    render(ctx,m){const s=ctx.s,g=ctx.st.g;if(!s.Z||!g)return;const t=G.time;
      ctx.pl.forEach((pl,i)=>{const Z=s.Z[i];if(!Z)return;const lx=LANES[i%4],p=Z.p;
        for(let k=Math.max(0,Math.floor(p)-2);k<p+ZU.ahead;k++){const z1=ZU.zT-(k-p)*ZU.tile+1,z0=z1-ZU.tile;if(z0<12)continue;const kind=+g[k],laid=k<Z.n;
          const gc=ZK[kind].c;m.box(null,lx-3.2,0,z0,lx+3.2,kind===1?.03:.08,z1,kind===1?[.25,.5,.85]:gc);
          if(kind===2){m.box(null,lx-3.2,.08,z0,lx-1.4,.9,z1,[.5,.48,.45]);m.box(null,lx+1.4,.08,z0,lx+3.2,.9,z1,[.5,.48,.45]);m.box(null,lx-3,.9,z0+.2,lx-1.6,1.2,z1-.2,[.6,.58,.55]);m.box(null,lx-1.4,.08,z0+.3,lx+1.4,.3,z1-.3,[.45,.43,.4]);}
          if(kind===1)for(let j=0;j<2;j++)m.box(null,lx-2.6+((k*1.3+j*2.7)%5),.03,z0+.3+j*.8,lx-2.2+((k*1.3+j*2.7)%5),.05,z0+.4+j*.8,[.7,.85,1]);
          if(laid){if(kind===1){m.box(null,lx-.9,.25,z0,lx+.9,.35,z1,[.55,.38,.2]);m.box(null,lx-.95,0,z0+.9,lx-.8,.3,z0+1.1,[.4,.27,.14]);m.box(null,lx+.8,0,z0+.9,lx+.95,.3,z0+1.1,[.4,.27,.14]);}
            for(let j=0;j<3;j++)m.box(null,lx-.75,.08,z0+.2+j*.65,lx+.75,.16,z0+.4+j*.65,[.45,.3,.15]);
            for(const dx of[-.5,.5])m.box(null,lx+dx-.05,.16,z0,lx+dx+.05,.24,z1,[.6,.6,.65]);
            if(kind===2){m.box(null,lx-1.4,0,z0+.8,lx-1.1,1.8,z0+1.2,[.4,.38,.36]);m.box(null,lx+1.1,0,z0+.8,lx+1.4,1.8,z0+1.2,[.4,.38,.36]);m.box(null,lx-1.4,1.8,z0+.8,lx+1.4,2.1,z0+1.2,[.4,.38,.36]);}}
          else if(k===Z.n){const a=.5+.5*Math.sin(t*8);m.box(null,lx-1,.09,z0+.1,lx+1,.12,z1-.1,[1,.9*a+.1,.2]);}}
        const z=ZU.zT,shake=Z.w>0?Math.sin(t*40)*.06:0;
        m.box(null,lx-.8+shake,.2,z-1.2,lx+.8+shake,1.4,z+.8,[.2,.35,.25]);m.box(null,lx-.6+shake,1.4,z-.2,lx+.6+shake,2.2,z+.8,[.25,.4,.3]);m.box(null,lx-.25,1.4,z-1.1,lx+.25,2.2,z-.7,[.15,.15,.15]);
        m.box(null,lx-.85,0,z-1.25,lx+.85,.3,z+.85,[.12,.12,.12]);m.box(null,lx-.5,.5,z-1.25,lx+.5,1.1,z-1.2,[.9,.85,.3]);
        m.box(null,lx-.8,.2,z+1.4,lx+.8,1,z+3,[.5,.25,.2]);m.box(null,lx-.85,0,z+1.3,lx+.85,.25,z+3.1,[.12,.12,.12]);
        if(ctx.isBot(i))PT.drawBot(m,i,lx,1,z+2.2,PI,{la:-1.5,ra:-.3});});}
  });

  /* ============================================================
     24  Schneeball-Schlacht: zwei Teams, jedes auf seiner Hälfte. Zombies laufen in der Mitte und fangen Schneebälle ab.
     Team Feuer: Spieler 1 und 3. Team Eis: Spieler 2 und 4.
     ============================================================ */
  const SB={T:50,sp:14,cd:.65,stun:1,range:24,hitR:.75,assist:.33,mid:24,zn:3};
  const team=i=>i%2,TN=['Team Feuer','Team Eis'],TCOL=['#ff8a3d','#7fd0ff'];
  const FORT=[[55,27.6,57.6,28.2],[62.8,29.4,65.2,30],[70.4,27.6,73,28.2]];
  const FORTS=FORT.concat(FORT.map(f=>[f[0],48-f[3],f[2],48-f[1]])).map(f=>({x0:f[0],z0:f[1],x1:f[2],z1:f[3]}));
  const sbHalf=i=>team(i)?{z0:12.6,z1:23.2}:{z0:24.8,z1:35.4};
  PT.add({id:'schnee',nr:24,name:'Schneeball-Schlacht',col:'#dfefff',time:SB.T,actName:'Werfen',
    short:'Team gegen Team mit Schneebällen',desc:'Zwei Teams, jedes bleibt auf seiner Seite. Wirf Schneebälle auf die andere Seite! Ein Treffer friert kurz ein. Die Zombies in der Mitte und die Schneemauern fangen Bälle ab. Das Team mit mehr Treffern bekommt einen Bonus.',
    pc:'Laufen mit W A S D. Werfen mit E (zielt auf den nächsten Gegner vorn) oder Klick auf den Boden.',touch:'Laufen mit dem Steuerkreuz. Werfen mit „Schlag“ (zielt von selbst) oder Tipp auf den Boden.',
    fmt:v=>v>=100?'Teamsieg, '+(v-100)+' Treffer':v+(v===1?' Treffer':' Treffer'),chip:v=>(v%100)+'',
    startPos(ctx,i){return{x:i<2?58:70,z:team(i)?16:32,yaw:team(i)?PI:0};},
    start(ctx){const n=ctx.pl.length;ctx.s.p=ctx.pl.map((p,i)=>({x:i<2?58:70,z:team(i)?16:32,yaw:team(i)?0:PI,w:0}));ctx.s.b=[];ctx.s.fr=new Array(n).fill(0);ctx.s.h=new Array(n).fill(0);
      ctx.s.z=[{x:56,z:24,d:1},{x:64,z:24,d:-1},{x:72,z:24,d:1}].slice(0,SB.zn).map(q=>({x:q.x,z:q.z,yaw:q.d>0?PI/2:-PI/2,w:0,d:q.d,sn:0}));
      ctx.H={cd:new Array(n).fill(0),id:0};ctx.B=ctx.pl.map(()=>({tx:0,tz:0,tt:0,r:rnd(.5,1.2)}));},
    localAct(ctx,a,v){if(a==='a'&&v===undefined){let y=P.yaw;try{const c=SH.cam;if(c&&c.mode==='top'){const L=[];ctx.pl.forEach((p,k)=>{if(team(k)!==team(ctx.me)){const q=ctx.pos(k);if(q)L.push(q);}});y=c.aim(L,{cone:.9,range:SB.range});P.yaw=y;}}catch(e){}ctx.act('a',+y.toFixed(3));return true;}return false;},
    throw(ctx,i,pos,ang){const s=ctx.s,H=ctx.H;if(H.cd[i]>0||s.fr[i]>0)return false;H.cd[i]=SB.cd;
      let dx=Math.sin(ang),dz=-Math.cos(ang),best=-1,ba=SB.assist;
      for(let k=0;k<ctx.pl.length;k++){if(team(k)===team(i))continue;const q=ctx.pos(k);if(!q)continue;const ex=q.x-pos.x,ez=q.z-pos.z,d=hyp(ex,ez);if(d>SB.range||d<.3)continue;
        const a=Math.acos(clamp((ex*dx+ez*dz)/d,-1,1));if(a<ba){ba=a;best=k;}}
      if(best>=0){const q=ctx.pos(best),d=hyp(q.x-pos.x,q.z-pos.z);dx=(q.x-pos.x)/d;dz=(q.z-pos.z)/d;}
      s.b.push({x:+(pos.x+dx*.6).toFixed(2),z:+(pos.z+dz*.6).toFixed(2),vx:+(dx*SB.sp).toFixed(2),vz:+(dz*SB.sp).toFixed(2),o:i,a:0,id:++H.id});ctx.fx({k:'throw',i});return true;},
    input(ctx,i,a,v,pos){if(a==='a'&&pos)this.throw(ctx,i,pos,+v||0);},
    update(ctx,dt){const s=ctx.s,H=ctx.H;
      for(let i=0;i<ctx.pl.length;i++){H.cd[i]=Math.max(0,H.cd[i]-dt);if(s.fr[i]>0)s.fr[i]=Math.max(0,+(s.fr[i]-dt).toFixed(2));}
      for(const z of s.z){z.x+=z.d*1.6*dt;if(z.x>76){z.d=-1;}if(z.x<52){z.d=1;}z.yaw=z.d>0?PI/2:-PI/2;z.w+=dt*3.5;if(z.sn>0)z.sn=Math.max(0,+(z.sn-dt).toFixed(2));}
      s.b=s.b.filter(b=>{b.x+=b.vx*dt;b.z+=b.vz*dt;b.a+=dt;if(b.a*SB.sp>SB.range||b.x<FIELD.x0||b.x>FIELD.x1||b.z<FIELD.z0||b.z>FIELD.z1)return false;
        for(const f of FORTS)if(b.x>f.x0&&b.x<f.x1&&b.z>f.z0-.1&&b.z<f.z1+.1){ctx.fx({k:'wall',x:b.x,z:b.z});return false;}
        for(const z of s.z)if(hyp(z.x-b.x,z.z-b.z)<.8){z.sn=1.5;ctx.fx({k:'zomb',x:z.x,z:z.z});return false;}
        for(let k=0;k<ctx.pl.length;k++){if(team(k)===team(b.o)||s.fr[k]>0)continue;const q=ctx.isBot(k)?s.p[k]:ctx.pos(k);if(!q)continue;
          if(hyp(q.x-b.x,q.z-b.z)<SB.hitR){s.fr[k]=SB.stun;s.h[b.o]++;ctx.fx({k:'hit',i:k,o:b.o,x:q.x,z:q.z});return false;}}
        return true;});
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const b=s.p[i],B=ctx.B[i],sk=ctx.skill(i),h=sbHalf(i);if(s.fr[i]>0){b.w=0;return;}
        B.tt-=dt;if(B.tt<=0){B.tt=rnd(1,2.4);B.tx=rnd(53,75);B.tz=rnd(h.z0+.8,h.z1-.6);}
        PT.moveTo(b,B.tx,B.tz,2.2+1.2*sk,dt);for(const f of FORTS)PT.pushOut(b,f,.45);b.z=clamp(b.z,h.z0,h.z1);b.x=clamp(b.x,FIELD.x0+.5,FIELD.x1-.5);
        let best=-1,bd=99;for(let k=0;k<ctx.pl.length;k++){if(team(k)===team(i))continue;const q=ctx.pos(k);if(!q)continue;const d=hyp(q.x-b.x,q.z-b.z);if(d<bd){bd=d;best=k;}}
        if(best<0)return;const q=ctx.pos(best);b.yaw=zyaw(b.x,b.z,q.x,q.z);
        B.r-=dt;if(B.r<=0&&H.cd[i]<=0){B.r=rnd(.5,1.3)*(1.4-sk);const ang=facing(b.x,b.z,q.x,q.z)+rnd(-1,1)*(.6-.5*sk);this.throw(ctx,i,b,ang);}});
      ctx.pl.forEach((p,i)=>{s.sc[i]=s.h[i];});},
    end(ctx){const s=ctx.s,tot=[0,0];ctx.pl.forEach((p,i)=>{tot[team(i)]+=s.h[i];});const w=tot[0]>tot[1]?0:tot[1]>tot[0]?1:-1;return ctx.pl.map((p,i)=>s.h[i]+(team(i)===w?100:0));},
    onEv(ctx,ev){if(ev.k==='throw'){if(ev.i===ctx.me)G.beep(500,.06,'triangle',.03,-200);}
      else if(ev.k==='hit'){G.puff(ev.x,1.4,ev.z,[.95,.97,1],16);G.noise(.12,.1,2000);if(ev.i===ctx.me){G.toast('Brrr! Getroffen, kurz eingefroren.');if(!PT.auto)P.root=Math.max(P.root||0,SB.stun);}else if(ev.o===ctx.me)G.floatText(ev.x,2.4,ev.z,'Treffer!','gain');}
      else if(ev.k==='wall'||ev.k==='zomb'){G.puff(ev.x,1.2,ev.z,[.95,.97,1],8);G.noise(.08,.05,1500);}},
    local(ctx){if(ctx.me<0||!ctx.s.h)return;const h=sbHalf(ctx.me);if(!PT.auto){P.z=clamp(P.z,h.z0,h.z1);for(const f of FORTS)PT.pushOut(P,f,.42);}
      const tot=[0,0];ctx.pl.forEach((p,i)=>{tot[team(i)]+=ctx.s.h[i]||0;});const my=team(ctx.me);
      ctx.ui('<div class="ptSmall">Du bist im <b style="color:'+TCOL[my]+'">'+TN[my]+'</b> · <span style="color:'+TCOL[0]+'">'+tot[0]+'</span> : <span style="color:'+TCOL[1]+'">'+tot[1]+'</span>'+(ctx.s.fr[ctx.me]>0?' · <b class="bad">eingefroren!</b>':'')+'</div>');},
    render(ctx,m){const s=ctx.s;if(!s.h)return;
      m.box(null,FIELD.x0,.02,FIELD.z0,FIELD.x1,.06,FIELD.z1,[.93,.96,1]);m.box(null,FIELD.x0,.06,23.85,FIELD.x1,.09,24.15,[.4,.6,.95]);
      m.box(null,FIELD.x0,.06,FIELD.z1-.4,FIELD.x1,.1,FIELD.z1,G.hex(TCOL[0]));m.box(null,FIELD.x0,.06,FIELD.z0,FIELD.x1,.1,FIELD.z0+.4,G.hex(TCOL[1]));
      for(const f of FORTS){m.box(null,f.x0,0,f.z0,f.x1,1.1,f.z1,[.88,.93,1]);for(let x=f.x0;x<f.x1-.1;x+=.6)m.box(null,x,1.1,f.z0,x+.35,1.35,f.z1,[.92,.96,1]);}
      for(const b of s.b){const y=1.45+Math.sin(Math.min(1,b.a*SB.sp/SB.range)*PI)*.8-.4*b.a;m.box(null,b.x-.15,y,b.z-.15,b.x+.15,y+.3,b.z+.15,[1,1,1]);}
      for(const z of s.z){PT.drawZ(m,z.x,0,z.z,z.yaw,{walk:z.w});if(z.sn>0)m.box(null,z.x-.3,1.4,z.z-.3,z.x+.3,2,z.z+.3,[.95,.97,1]);}
      ctx.pl.forEach((p,i)=>{const bot=ctx.isBot(i),q=bot?s.p[i]:ctx.pos(i);if(!q)return;const fr=s.fr[i]>0;
        if(bot)PT.drawBot(m,i,q.x,0,q.z,q.yaw,{walk:fr?0:q.w,ra:ctx.H&&ctx.H.cd[i]>.4?-2.6:-.6,la:-.4});
        if(fr&&!(i===ctx.me&&!bot)){m.box(null,q.x-.5,0,q.z-.5,q.x+.5,2.2,q.z+.5,[.75,.9,1]);}
        if(!(i===ctx.me&&!bot))m.box(null,q.x-.18,2.25,q.z-.18,q.x+.18,2.5,q.z+.18,G.hex(TCOL[team(i)]));});}
  });

  /* ============================================================
     25  Wettrennen auf Zombies: jeder reitet Huckepack auf einem Zombie. Im Takt antreiben, über Hürden springen. 3 Runden.
     ============================================================ */
  const RE={T:75,laps:3,a:5,R0:5,dR:1.2,beat:.8,win:.17,vmin:1.3,vmax:5.4,boost:.6,miss:.6,decay:.32,hurd:[.18,.5,.78],jump:.7,trip:1,cx:64,cz:24,hit:.35};
  const reLen=R=>4*RE.a+2*PI*R,reR=i=>RE.R0+(i%4)*RE.dR;
  function rePos(f,R){const a=RE.a,cx=RE.cx,cz=RE.cz;let s=(f-Math.floor(f))*reLen(R);
    if(s<a)return{x:cx+s,z:cz+R,dx:1,dz:0};s-=a;
    if(s<PI*R){const g=s/R;return{x:cx+a+R*Math.sin(g),z:cz+R*Math.cos(g),dx:Math.cos(g),dz:-Math.sin(g)};}s-=PI*R;
    if(s<2*a)return{x:cx+a-s,z:cz-R,dx:-1,dz:0};s-=2*a;
    if(s<PI*R){const g=s/R;return{x:cx-a-R*Math.sin(g),z:cz-R*Math.cos(g),dx:-Math.cos(g),dz:Math.sin(g)};}s-=PI*R;
    return{x:cx-a+s,z:cz+R,dx:1,dz:0};}
  const RIDE={la:-1.3,ra:-1.3,ll:-1.2,rl:-1.2,dy:-.35};
  let REL={b:-1,fb:'',fbT:0};
  PT.add({id:'reiten',nr:25,name:'Wettrennen auf Zombies',col:'#e0a03a',ui:true,time:RE.T,drawBots:true,
    get spots(){return[0,1,2,3].map(i=>{const p=rePos(0,reR(i));return{x:p.x,z:p.z,y:1.35,yaw:PI/2};});},
    cam:{x:64,y:17,z:43.5,yaw:0,pitch:-.72},
    short:'Huckepack-Rennen auf Zombies',desc:'Du reitest Huckepack auf einem Zombie. Treib ihn im Takt an: Wenn das Hirn unten ist, drück „Antreiben“. Zu früh oder zu spät macht ihn langsam. Vor einer Hürde musst du springen. Wer zuerst drei Runden schafft, gewinnt.',
    pc:'Antreiben mit Enter, A oder Pfeil links. Springen mit der Leertaste oder Pfeil hoch.',touch:'Tippe „Antreiben“ im Takt und „Springen“ vor den Hürden.',
    keys:{Enter:'b',KeyA:'b',ArrowLeft:'b',KeyJ:'b',Space:'j',ArrowUp:'j',KeyW:'j'},
    fmt:v=>v>=4000?'im Ziel nach '+((5000-v)/10).toFixed(1)+' s':(v/1000).toFixed(1)+' Runden',chip:v=>v>=4000?'Ziel':(v/1000).toFixed(1),
    where(ctx,i){const R=ctx.s.R&&ctx.s.R[i];if(!R)return null;const p=rePos(R.u,reR(i));return{x:p.x,z:p.z,y:1.3};},
    start(ctx){ctx.s.R=ctx.pl.map(()=>({u:0,v:RE.vmin,tr:0,j:0,fin:0,hz:0}));ctx.B=ctx.pl.map(()=>({b:-1,h:-1}));},
    enter(){REL={b:-1,fb:'',fbT:0};},
    localAct(ctx,a){if(a!=='b')return false;if(ctx.me<0||PT.auto)return true;const t=ctx.t,k=Math.round(t/RE.beat),d=Math.abs(t-k*RE.beat),good=d<=RE.win&&k!==REL.b;
      if(good){REL.b=k;REL.fb=d<.08?'Super!':'Gut!';G.beep(660,.06,'square',.04);}else{REL.fb=k===REL.b?'Nicht so hetzen!':'Daneben!';G.beep(180,.1,'sawtooth',.03);}
      REL.fbT=.5;ctx.act('bb',good?1:0);return true;},
    input(ctx,i,a,v){const R=ctx.s.R[i];if(!R||R.fin)return;
      if(a==='bb'){if(+v===1)R.v=Math.min(RE.vmax,R.v+RE.boost);else{R.v=Math.max(RE.vmin,R.v-RE.miss);}}
      else if(a==='j'){if(R.j<=0&&R.tr<=0){R.j=RE.jump;ctx.fx({k:'jump',i});}}},
    update(ctx,dt){const s=ctx.s,L0=reLen(RE.R0);
      s.R.forEach((R,i)=>{if(R.fin)return;
        if(ctx.isBot(i)){const B=ctx.B[i],sk=ctx.skill(i),k=Math.floor(ctx.t/RE.beat);
          if(k!==B.b&&ctx.t-k*RE.beat>.05){B.b=k;const r=Math.random();if(r<.55+.4*sk)this.input(ctx,i,'bb',1);else if(r<.75+.1*sk)this.input(ctx,i,'bb',0);}
          const nh=this.nextH(R.u);if(nh>=0&&nh!==B.h&&(nh-R.u)*L0<R.v*.35+.1){B.h=nh;if(Math.random()<.45+.55*sk)this.input(ctx,i,'j');}}
        if(R.j>0)R.j=Math.max(0,R.j-dt);
        if(R.tr>0){R.tr=Math.max(0,R.tr-dt);return;}
        R.v=Math.max(RE.vmin,R.v-RE.decay*dt);const u0=R.u;R.u+=R.v*dt/L0;
        for(let lap=Math.floor(u0);lap<=Math.floor(R.u);lap++)for(const h of RE.hurd){const hu=lap+h;if(hu>u0&&hu<=R.u){if(R.j>0)ctx.fx({k:'hop',i});else{R.tr=RE.trip;R.v=RE.vmin;R.u=hu+.001;ctx.fx({k:'trip',i});}}}
        if(Math.floor(R.u)>Math.floor(u0)&&R.u<RE.laps)ctx.fx({k:'lap',i,lp:Math.floor(R.u)+1});
        if(R.u>=RE.laps){R.u=RE.laps;R.fin=+ctx.t.toFixed(2);ctx.fx({k:'fin',i});}
        ctx.s.sc[i]=R.fin?5000-Math.round(R.fin*10):Math.round(R.u*1000);});
      if(s.R.every(R=>R.fin))ctx.finish();},
    nextH(u){const lap=Math.floor(u);for(let k=0;k<2;k++)for(const h of RE.hurd){const hu=lap+k+h;if(hu>u)return hu;}return -1;},
    onEv(ctx,ev){const me=ev.i===ctx.me;
      if(ev.k==='trip'){G.noise(.25,me?.15:.04,400);if(me){G.toast('Stolpert! Spring vor der Hürde.');G.beep(150,.2,'sawtooth',.04);}}
      else if(ev.k==='hop'){if(me)G.beep(880,.08,'triangle',.04,300);}
      else if(ev.k==='jump'){if(me)G.beep(520,.06,'triangle',.03,400);}
      else if(ev.k==='lap'){if(me)G.banner('Runde '+ev.lp+'!');}
      else if(ev.k==='fin'){G.beep(988,.15,'triangle',.05);G.floatText(64,3,24,ctx.pl[ev.i].name+' ist im Ziel!','gain');}},
    local(ctx,dt){const s=ctx.s;if(!s.R)return;const me=ctx.me,R=me>=0?s.R[me]:null,ph=(ctx.t%RE.beat)/RE.beat;
      if(R){const p=rePos(R.u,reR(me)),jy=R.j>0?Math.sin((1-R.j/RE.jump)*PI)*.9:0;P.x=p.x;P.z=p.z;P.y=1.35+jy;P.yaw=Math.atan2(p.dx,-p.dz);P.pose=Object.assign({},RIDE);}
      remotePose(ctx,()=>RIDE);
      if(REL.fbT>0)REL.fbT-=dt;
      if(ctx._bk!==Math.floor(ctx.t/RE.beat)){ctx._bk=Math.floor(ctx.t/RE.beat);G.noise(.05,.04,180);}
      if(!R){ctx.ui('');return;}
      const nh=this.nextH(R.u),near=nh>=0&&(nh-R.u)*reLen(RE.R0)<3.5&&!R.fin,sp=Math.round((R.v-RE.vmin)/(RE.vmax-RE.vmin)*5),y=Math.abs(Math.cos(ph*PI))*100;
      panel(ctx,'<div class="ptP2 ptRace"><div class="mi" data-k="i"></div><div class="row"><button type="button" class="b" data-pa="b">Antreiben</button><div class="beat"><i></i><span data-k="n"></span></div><button type="button" class="j" data-pa="j" data-k="j"></button></div></div>',
        {i:(R.fin?'<b class="ok">Im Ziel!</b>':'Runde <b>'+Math.min(RE.laps,Math.floor(R.u)+1)+'</b> von '+RE.laps+' · Tempo '+'■'.repeat(sp)+'□'.repeat(5-sp))+(REL.fbT>0?' · <b class="'+(REL.fb==='Super!'||REL.fb==='Gut!'?'ok':'bad')+'">'+REL.fb+'</b>':''),n:y>82?'JETZT':'',j:near?'Hürde! Springen':'Springen'});
      const el=ctx.el;if(el){const bi=el.querySelector('.beat i');if(bi)bi.style.top=(100-y).toFixed(0)+'%';const jb=el.querySelector('.j');if(jb)jb.classList.toggle('hot',near);}},
    render(ctx,m){const s=ctx.s;if(!s.R)return;const t=G.time,Ri=RE.R0-.7,Ro=reR(3)+.7;
      for(let k=0;k<72;k++){const f=k/72,p=rePos(f,(Ri+Ro)/2),w=(Ro-Ri)/2;const yw=Math.atan2(p.dx,p.dz),b=M.mul(M.tr(p.x,0,p.z),M.ry(yw));m.box(b,-w,.02,-.7,w,.06,.7,k%2?[.86,.74,.5]:[.82,.7,.47]);}
      for(let i=0;i<4;i++)for(let k=0;k<36;k+=2){const R=reR(i)+RE.dR/2;if(i===3)break;const p=rePos(k/36,R);m.box(null,p.x-.05,.06,p.z-.05,p.x+.05,.08,p.z+.05,[1,1,1]);}
      {const p0=rePos(0,Ri),p1=rePos(0,Ro);m.box(null,p0.x-.15,.06,Math.min(p0.z,p1.z),p0.x+.15,.09,Math.max(p0.z,p1.z),[1,1,1]);for(let k=0;k<8;k++){const z=Math.min(p0.z,p1.z)+k*(Math.abs(p1.z-p0.z)/8);m.box(null,p0.x-.15+(k%2)*.15,.09,z,p0.x+(k%2)*.15,.1,z+Math.abs(p1.z-p0.z)/8,[.1,.1,.1]);}
        m.box(null,p0.x-.1,0,Math.min(p0.z,p1.z)-.3,p0.x+.1,3,Math.min(p0.z,p1.z)-.1,[.4,.3,.2]);m.box(null,p0.x-.1,0,Math.max(p0.z,p1.z)+.1,p0.x+.1,3,Math.max(p0.z,p1.z)+.3,[.4,.3,.2]);m.box(null,p0.x-.1,2.7,Math.min(p0.z,p1.z)-.3,p0.x+.1,3.1,Math.max(p0.z,p1.z)+.3,[.9,.2,.2]);}
      for(const h of RE.hurd){const a=rePos(h,Ri),b=rePos(h,Ro),yw=Math.atan2(a.dx,a.dz);for(const q of[a,b])m.box(null,q.x-.08,0,q.z-.08,q.x+.08,.8,q.z+.08,[.95,.95,.95]);
        const cx=(a.x+b.x)/2,cz=(a.z+b.z)/2,len=hyp(b.x-a.x,b.z-a.z)/2,bm=M.mul(M.tr(cx,0,cz),M.ry(yw+PI/2));for(let k=0;k<6;k++)m.box(bm,-len+k*len/3,.55,-.05,-len+(k+1)*len/3,.75,.05,k%2?[.95,.95,.95]:[.9,.25,.2]);}
      ctx.pl.forEach((p,i)=>{const R=s.R[i];if(!R)return;const q=rePos(R.u,reR(i)),yw=Math.atan2(q.dx,q.dz),jy=R.j>0?Math.sin((1-R.j/RE.jump)*PI)*.9:0,run=R.tr>0?0:t*(4+R.v*1.5);
        PT.drawZ(m,q.x,jy+(R.tr>0?-.3:0),q.z,yw,{walk:run,la:-.6,ra:-.6,col:{leg:[.3,.28,.25],arm:[.46,.72,.38],body:PT.PRGB[i%4].map(c=>c*.7),head:[.46,.72,.38]}});
        if(ctx.isBot(i))PT.drawBot(m,i,q.x,1.35+jy,q.z,yw,{la:-1.3,ra:-1.3,walk:0});
        if(ctx.isBot(i)||i!==ctx.me){const bx=q.x+q.dx*1.4,bz=q.z+q.dz*1.4,by=1.9+Math.abs(Math.sin(ctx.t*PI/RE.beat))*.25;m.box(null,bx-.12,by,bz-.12,bx+.12,by+.22,bz+.12,[.95,.6,.7]);}});}
  });

  /* ============================================================
     26  Pilz-Springen: hüpf von Pilz zu Pilz und sammle Sterne. Pilze wackeln und verschwinden, dann wachsen sie wieder.
     ============================================================ */
  const PZ={T:50,cols:7,rows:6,x0:53.8,z0:15.5,gap:3.4,r:1.15,h:1.1,wob:1.3,back:3.2,every:[.75,.35],keep:[26,17],stars:2,gold:.15,hop:.55};
  const pzPos=k=>({x:PZ.x0+(k%PZ.cols)*PZ.gap,z:PZ.z0+Math.floor(k/PZ.cols)*PZ.gap});
  const pzAt=(x,z)=>{const c=Math.round((x-PZ.x0)/PZ.gap),r=Math.round((z-PZ.z0)/PZ.gap);if(c<0||r<0||c>=PZ.cols||r>=PZ.rows)return -1;const k=r*PZ.cols+c,p=pzPos(k);return Math.abs(p.x-x)<=PZ.r&&Math.abs(p.z-z)<=PZ.r?k:-1;};
  const PZ_START=[[0,5],[6,5],[0,0],[6,0]].map(q=>q[1]*PZ.cols+q[0]);
  function pzGround(x,z,y){const c=PT.ctx;if(!c||c.id!=='pilz'||PT.phase==='res'||!c.s.m)return -Infinity;const k=pzAt(x,z);if(k<0||c.s.m[k]==='0')return -Infinity;return y>=PZ.h-.6?PZ.h:-Infinity;}
  if(G.GROUNDX)G.GROUNDX.push(pzGround);
  PT.add({id:'pilz',nr:26,name:'Pilz-Springen',col:'#e0453c',time:PZ.T,
    short:'Von Pilz zu Pilz hüpfen',desc:'Unter den Pilzen ist Schleim. Spring von Pilz zu Pilz und sammle die Sterne. Wackelt ein Pilz, verschwindet er gleich! Wer in den Schleim fällt, verliert einen Punkt und landet wieder auf einem Pilz.',
    pc:'Laufen mit W A S D, springen mit der Leertaste. Mit Umschalt springst du weiter.',touch:'Laufen mit dem Steuerkreuz, springen mit „Sprung“.',
    fmt:v=>v+(v===1?' Stern':' Sterne'),
    startPos(ctx,i){const p=pzPos(PZ_START[i%4]);return{x:p.x,z:p.z,y:PZ.h,yaw:facing(p.x,p.z,FC.x,FC.z)};},
    start(ctx){const n=PZ.cols*PZ.rows;ctx.s.m='1'.repeat(n);ctx.H={m:new Array(n).fill(1),t:new Array(n).fill(0),nx:1.5,fall:ctx.pl.map(()=>0)};ctx.s.st=[];
      ctx.s.p=ctx.pl.map((p,i)=>{const k=PZ_START[i%4],q=pzPos(k);return{x:q.x,z:q.z,y:PZ.h,yaw:0,w:0,k};});ctx.s.f=ctx.pl.map(()=>0);
      for(let j=0;j<PZ.stars;j++)this.star(ctx);ctx.B=ctx.pl.map(()=>({t:rnd(.3,.8),hop:null,fall:0}));},
    star(ctx,skip){const H=ctx.H,ok=[];H.m.forEach((v,k)=>{if(v===1&&k!==skip&&!ctx.s.st.some(q=>q[0]===k)&&!PZ_START.includes(k))ok.push(k);});if(!ok.length)return;ctx.s.st.push([pick(ok),Math.random()<PZ.gold?1:0]);},
    sync(ctx){ctx.s.m=ctx.H.m.join('');},
    respawn(ctx){const ok=[];ctx.H.m.forEach((v,k)=>{if(v===1)ok.push(k);});return ok.length?pick(ok):PZ_START[0];},
    input(ctx,i,a){if(a==='fall'){ctx.s.f[i]++;ctx.s.sc[i]=Math.max(0,ctx.s.sc[i]-1);}},
    update(ctx,dt){const s=ctx.s,H=ctx.H,f=ctx.t/PZ.T;let ch=false;
      H.nx-=dt;if(H.nx<=0){H.nx=PZ.every[0]+(PZ.every[1]-PZ.every[0])*f;const alive=H.m.filter(v=>v===1).length,keep=PZ.keep[0]+(PZ.keep[1]-PZ.keep[0])*f;
        if(alive>keep){const c=[];H.m.forEach((v,k)=>{if(v===1)c.push(k);});const k=pick(c);H.m[k]=2;H.t[k]=PZ.wob;ch=true;}}
      for(let k=0;k<H.m.length;k++){if(H.m[k]<2&&H.m[k]!==0)continue;H.t[k]-=dt;if(H.t[k]>0)continue;
        if(H.m[k]===2){H.m[k]=0;H.t[k]=PZ.back;ch=true;s.st=s.st.filter(q=>q[0]!==k);}
        else if(H.m[k]===0){H.m[k]=1;ch=true;}}
      while(s.st.length<PZ.stars)this.star(ctx);
      if(ch)this.sync(ctx);
      ctx.pl.forEach((p,i)=>{
        if(ctx.isBot(i)){const b=s.p[i],B=ctx.B[i],sk=ctx.skill(i);
          if(B.fall>0){B.fall-=dt;b.y=Math.max(.1,b.y-dt*5);if(B.fall<=0){const k=this.respawn(ctx),q=pzPos(k);b.x=q.x;b.z=q.z;b.y=PZ.h;b.k=k;s.f[i]++;s.sc[i]=Math.max(0,s.sc[i]-1);}return;}
          if(B.hop){const h=B.hop;h.u+=dt/PZ.hop;const a=pzPos(h.a),c=pzPos(h.b),u=Math.min(1,h.u);b.x=a.x+(c.x-a.x)*u;b.z=a.z+(c.z-a.z)*u;b.y=PZ.h+Math.sin(u*PI)*1.1;b.yaw=zyaw(a.x,a.z,c.x,c.z);
            if(u>=1){B.hop=null;b.k=h.b;b.y=PZ.h;if(H.m[h.b]===0){B.fall=1;ctx.fx({k:'splash',x:b.x,z:b.z});}}return;}
          if(H.m[b.k]===0){B.fall=1;ctx.fx({k:'splash',x:b.x,z:b.z});return;}
          B.t-=dt*(H.m[b.k]===2&&Math.random()<sk?4:1);if(B.t>0)return;B.t=rnd(.15,.5)*(1.35-sk);
          const c=b.k%PZ.cols,r=Math.floor(b.k/PZ.cols),nb=[];for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){if(!dr&&!dc)continue;const cc=c+dc,rr=r+dr;if(cc<0||rr<0||cc>=PZ.cols||rr>=PZ.rows)continue;const k=rr*PZ.cols+cc;if(H.m[k]===0)continue;if(H.m[k]===2&&Math.random()<.3+.7*sk)continue;nb.push(k);}
          if(!nb.length)return;let tgt=null,bd=99;for(const q of s.st){const sp=pzPos(q[0]),d=hyp(sp.x-b.x,sp.z-b.z)-(q[1]?3:0);if(d<bd){bd=d;tgt=sp;}}
          let k=pick(nb);if(tgt&&Math.random()<.4+.6*sk){k=nb.reduce((a,v)=>{const pa=pzPos(a),pv=pzPos(v);return hyp(pv.x-tgt.x,pv.z-tgt.z)<hyp(pa.x-tgt.x,pa.z-tgt.z)?v:a;},nb[0]);}
          B.hop={a:b.k,b:k,u:0};}
        const q=ctx.isBot(i)?s.p[i]:ctx.pos(i);if(!q||(q.y||0)<PZ.h-.4)return;const k=pzAt(q.x,q.z);if(k<0)return;
        const j=s.st.findIndex(st=>st[0]===k);if(j<0)return;const g=s.st[j][1];s.st.splice(j,1);s.sc[i]+=g?3:1;ctx.fx({k:'star',i,x:q.x,z:q.z,g});this.star(ctx,k);});},
    local(ctx){if(ctx.me<0||PT.auto||!ctx.s.m)return;
      if(P.y<.35&&P.x>FIELD.x0&&P.x<FIELD.x1&&P.z>FIELD.z0&&P.z<FIELD.z1){const ok=[];for(let k=0;k<ctx.s.m.length;k++)if(ctx.s.m[k]==='1')ok.push(k);const q=pzPos(ok.length?pick(ok):PZ_START[0]);
        G.puff(P.x,.3,P.z,[.4,.85,.3],14);G.noise(.2,.12,500);P.x=q.x;P.z=q.z;P.y=PZ.h;P.vy=0;P.kx=P.kz=0;ctx.act('fall');G.toast('Platsch! Ein Punkt weniger.');}},
    onEv(ctx,ev){if(ev.k==='star'){G.puff(ev.x,2,ev.z,[1,.9,.3],ev.g?20:10);G.beep(ev.g?1320:1047,.1,'triangle',.05);if(ev.i===ctx.me)G.floatText(ev.x,2.6,ev.z,ev.g?'+3':'+1','gain');}
      else if(ev.k==='splash'){G.puff(ev.x,.3,ev.z,[.4,.85,.3],14);G.noise(.2,.08,500);}},
    render(ctx,m){const s=ctx.s;if(!s.m)return;const t=G.time;
      m.box(null,FIELD.x0,.02,FIELD.z0,FIELD.x1,.08,FIELD.z1,[.35,.78,.28]);for(let k=0;k<8;k++){const x=FIELD.x0+((k*3.7+t*.4)%28),z=FIELD.z0+((k*5.3)%24);m.box(null,x,.08,z,x+.5,.11,z+.4,[.5,.95,.35]);}
      for(let k=0;k<s.m.length;k++){const v=s.m[k];if(v==='0')continue;const p=pzPos(k),w=v==='2'?Math.sin(t*30+k)*.12:0,cap=v==='2'?[1,.55,.3]:[.88,.2,.18];
        m.box(null,p.x-.35,0,p.z-.35,p.x+.35,PZ.h-.3,p.z+.35,[.95,.9,.8]);m.box(null,p.x-PZ.r+w,PZ.h-.3,p.z-PZ.r,p.x+PZ.r+w,PZ.h,p.z+PZ.r,cap);
        for(const d of[[-.6,-.5],[.5,.3],[-.2,.6],[.55,-.55]])m.box(null,p.x+d[0]-.13+w,PZ.h,p.z+d[1]-.13,p.x+d[0]+.13+w,PZ.h+.03,p.z+d[1]+.13,[1,1,1]);}
      for(const q of s.st){const p=pzPos(q[0]),y=PZ.h+.7+Math.sin(t*3+q[0])*.12,b=M.mul(M.tr(p.x,y,p.z),M.ry(t*2)),c=q[1]?[1,.7,.1]:[1,.95,.3],r=q[1]?.42:.32;
        m.box(b,-r,-.08,-.06,r,.08,.06,c);m.box(b,-.08,-r,-.06,.08,r,.06,c);m.box(M.mul(b,M.rz(.785)),-r*.7,-.07,-.05,r*.7,.07,.05,c);m.box(M.mul(b,M.rz(-.785)),-r*.7,-.07,-.05,r*.7,.07,.05,c);}
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const b=s.p[i];PT.drawBot(m,i,b.x,b.y,b.z,b.yaw,{walk:ctx.B&&ctx.B[i]&&ctx.B[i].hop?1:0,la:-2.2,ra:-2.2});});}
  });

  /* ============================================================
     27  Geister-Labyrinth: alle starten unten in der Mitte. Wer zuerst oben aus dem Ausgang kommt, gewinnt.
     Lila Geisterwände verschieben sich alle 8 Sekunden (vorher blinken sie). Geister erschrecken dich, dann bist du kurz starr.
     ============================================================ */
  const LB={T:75,cols:9,rows:7,cs:2.8,x0:51.4,z0:13.6,wh:1.4,th:.26,shift:8,warn:1.8,dyn:16,ghosts:2,gsp:1.2,scare:1.6,braid:.18};
  const MID=Math.floor(LB.cols/2);
  const lbC=(c,r)=>({x:LB.x0+(c+.5)*LB.cs,z:LB.z0+(r+.5)*LB.cs});
  const NC=LB.cols*LB.rows,START_C=MID+(LB.rows-1)*LB.cols,EXIT_C=MID;
  const EDGES=[];   // {a,b,box}
  for(let r=0;r<LB.rows;r++)for(let c=0;c<LB.cols-1;c++){const x=LB.x0+(c+1)*LB.cs,z=LB.z0+r*LB.cs;EDGES.push({a:r*LB.cols+c,b:r*LB.cols+c+1,box:{x0:x-LB.th/2,z0:z-LB.th/2,x1:x+LB.th/2,z1:z+LB.cs+LB.th/2}});}
  for(let r=0;r<LB.rows-1;r++)for(let c=0;c<LB.cols;c++){const x=LB.x0+c*LB.cs,z=LB.z0+(r+1)*LB.cs;EDGES.push({a:r*LB.cols+c,b:(r+1)*LB.cols+c,box:{x0:x-LB.th/2,z0:z-LB.th/2,x1:x+LB.cs+LB.th/2,z1:z+LB.th/2}});}
  const X1=LB.x0+LB.cols*LB.cs,Z1=LB.z0+LB.rows*LB.cs,EX=lbC(MID,0).x;
  const OUTER=[{x0:LB.x0-LB.th,z0:LB.z0-LB.th/2,x1:EX-LB.cs/2,z1:LB.z0+LB.th/2},{x0:EX+LB.cs/2,z0:LB.z0-LB.th/2,x1:X1+LB.th,z1:LB.z0+LB.th/2},
    {x0:LB.x0-LB.th,z0:Z1-LB.th/2,x1:X1+LB.th,z1:Z1+LB.th/2},{x0:LB.x0-LB.th/2,z0:LB.z0,x1:LB.x0+LB.th/2,z1:Z1},{x0:X1-LB.th/2,z0:LB.z0,x1:X1+LB.th/2,z1:Z1}];
  function lbWalls(ctx){const out=OUTER.slice();const w=ctx.st.w||[],d=ctx.st.d||[],c=ctx.s.c||'';for(const e of w)out.push(EDGES[e].box);d.forEach((e,j)=>{if(c[j]==='1')out.push(EDGES[e].box);});return out;}
  function lbOpen(ctx,closedStr){const shut=new Set(ctx.st.w);(ctx.st.d||[]).forEach((e,j)=>{if((closedStr||ctx.s.c||'')[j]==='1')shut.add(e);});return shut;}
  function lbBfs(shut,from){const dist=new Array(NC).fill(-1),nb=[];for(let k=0;k<NC;k++)nb.push([]);EDGES.forEach((e,j)=>{if(!shut.has(j)){nb[e.a].push(e.b);nb[e.b].push(e.a);}});
    dist[from]=0;const q=[from];while(q.length){const u=q.shift();for(const v of nb[u])if(dist[v]<0){dist[v]=dist[u]+1;q.push(v);}}return{dist,nb};}
  const lbCell=(x,z)=>{const c=clamp(Math.floor((x-LB.x0)/LB.cs),0,LB.cols-1),r=clamp(Math.floor((z-LB.z0)/LB.cs),0,LB.rows-1);return r*LB.cols+c;};
  const LB_FIN=[{x:57.5,z:11.3},{x:60,z:11.3},{x:68,z:11.3},{x:70.5,z:11.3}];
  PT.add({id:'labyrinth',nr:27,name:'Geister-Labyrinth',col:'#7a5cff',time:LB.T,area:{x0:LB.x0+.1,z0:10.6,x1:X1-.1,z1:Z1-.1},
    short:'Zuerst den Ausgang finden',desc:'Alle starten unten im Labyrinth. Der Ausgang ist oben in der Mitte beim grünen Licht. Die lila Geisterwände verschieben sich immer wieder, vorher blinken sie. Geister erschrecken dich, dann bist du kurz starr. Wer zuerst draußen ist, gewinnt.',
    pc:'Laufen mit W A S D oder den Pfeiltasten. Du siehst das Labyrinth von oben.',touch:'Laufen mit dem Steuerkreuz. Du siehst das Labyrinth von oben.',
    fmt:v=>v>=2000?'draußen nach '+((3000-v)/10).toFixed(1)+' s':'noch '+Math.max(1,Math.round((1000-v)/10))+' Felder',chip:v=>v>=2000?'draußen':'noch '+Math.max(1,Math.round((1000-v)/10)),
    startPos(ctx,i){const p=lbC(MID,LB.rows-1);return{x:p.x+(i%2?.6:-.6),z:p.z+(i<2?-.5:.6),yaw:0};},
    start(ctx){
      const shut=new Set(EDGES.map((e,j)=>j)),seen=new Array(NC).fill(false),stack=[START_C];seen[START_C]=true;
      const adj=[];for(let k=0;k<NC;k++)adj.push([]);EDGES.forEach((e,j)=>{adj[e.a].push([e.b,j]);adj[e.b].push([e.a,j]);});
      while(stack.length){const u=stack[stack.length-1],nx=shuffle(adj[u].filter(q=>!seen[q[0]]));if(!nx.length){stack.pop();continue;}const[v,j]=nx[0];seen[v]=true;shut.delete(j);stack.push(v);}
      for(const j of Array.from(shut))if(Math.random()<LB.braid)shut.delete(j);
      const d=shuffle(EDGES.map((e,j)=>j)).slice(0,LB.dyn);for(const j of d)shut.delete(j);
      ctx.st.w=Array.from(shut);ctx.st.d=d;ctx.s.c=this.pick(ctx);ctx.s.n=ctx.s.c;ctx.s.nt=LB.shift;
      const n=ctx.pl.length;ctx.s.p=ctx.pl.map((p,i)=>{const q=this.startPos(ctx,i);return{x:q.x,z:q.z,yaw:PI,w:0};});ctx.s.fin=new Array(n).fill(0);ctx.s.fr=new Array(n).fill(0);
      ctx.s.g=[{x:lbC(0,2).x,z:lbC(0,2).z,yaw:0,w:0},{x:lbC(LB.cols-1,2).x,z:lbC(LB.cols-1,2).z,yaw:0,w:0}].slice(0,LB.ghosts);ctx.Hg=ctx.s.g.map(()=>({cd:0}));
      ctx.B=ctx.pl.map(()=>({next:-1,tt:0}));},
    walls:ctx=>lbWalls(ctx),
    pick(ctx){const D=ctx.st.d;for(let k=0;k<30;k++){let c='';for(let j=0;j<D.length;j++)c+=Math.random()<.5?'1':'0';const{dist}=lbBfs(lbOpen(ctx,c),EXIT_C);if(dist.every(v=>v>=0))return c;}return'0'.repeat(D.length);},
    update(ctx,dt){const s=ctx.s,t=ctx.t;
      if(t>=s.nt-LB.warn&&s.n===s.c&&t<s.nt)s.n=this.pick(ctx);
      if(t>=s.nt){s.c=s.n;s.nt=+(s.nt+LB.shift).toFixed(2);ctx.fx({k:'shift'});
        const walls=lbWalls(ctx);ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i)||s.fin[i])return;for(const w of walls)PT.pushOut(s.p[i],w,.35);});}
      for(let i=0;i<ctx.pl.length;i++)if(s.fr[i]>0)s.fr[i]=Math.max(0,+(s.fr[i]-dt).toFixed(2));
      const shut=lbOpen(ctx),{dist,nb}=lbBfs(shut,EXIT_C);
      ctx.pl.forEach((p,i)=>{
        if(ctx.isBot(i)&&!s.fin[i]&&s.fr[i]<=0){const b=s.p[i],B=ctx.B[i],sk=ctx.skill(i),cur=lbCell(b.x,b.z);
          if(cur===EXIT_C&&dist[cur]===0){PT.moveTo(b,lbC(MID,0).x,LB.z0-1.5,1.6+1.1*sk,dt);}
          else{const sp=1.6+1.1*sk,cc=lbC(cur%LB.cols,Math.floor(cur/LB.cols));if(B.at!==cur){B.at=cur;B.cen=false;B.next=-1;}
            if(!B.cen){if(PT.moveTo(b,cc.x,cc.z,sp,dt)<.15)B.cen=true;}
            else{if(B.next<0||!nb[cur].includes(B.next)){const opts=nb[cur];let nx=opts.reduce((a,v)=>dist[v]<dist[a]?v:a,opts[0]);if(Math.random()<(1-sk)*.5&&opts.length>1)nx=pick(opts);B.next=nx;B.wait=Math.random()<.35?rnd(.2,.9)*(1.3-sk):0;}
              if(B.wait>0){B.wait-=dt;b.w=0;return;}
              const c=lbC(B.next%LB.cols,Math.floor(B.next/LB.cols));PT.moveTo(b,c.x,c.z,sp,dt);}}}
        if(s.fin[i])return;const q=ctx.isBot(i)?s.p[i]:ctx.pos(i);if(!q)return;
        if(q.z<LB.z0-.35){s.fin[i]=+t.toFixed(2);const f=LB_FIN[i%4];if(ctx.isBot(i)){s.p[i].x=f.x;s.p[i].z=f.z;s.p[i].yaw=0;}else ctx.fx({k:'tp',i,x:f.x,z:f.z,yaw:PI});ctx.fx({k:'fin',i});}
        s.sc[i]=s.fin[i]?3000-Math.round(s.fin[i]*10):1000-10*Math.max(1,(dist[lbCell(q.x,q.z)]||0)+1);});
      s.g.forEach((g,j)=>{const Hg=ctx.Hg[j];Hg.cd=Math.max(0,Hg.cd-dt);let best=-1,bd=99;
        for(let i=0;i<ctx.pl.length;i++){if(s.fin[i])continue;const q=ctx.isBot(i)?s.p[i]:ctx.pos(i);if(!q)continue;const d=hyp(q.x-g.x,q.z-g.z);if(d<bd){bd=d;best=i;}}
        if(best<0)return;const q=ctx.isBot(best)?s.p[best]:ctx.pos(best);PT.moveTo(g,q.x,q.z,LB.gsp*(Hg.cd>0?.3:1),dt);
        if(bd<.8&&Hg.cd<=0&&s.fr[best]<=0){s.fr[best]=LB.scare;Hg.cd=3;ctx.fx({k:'boo',i:best,x:g.x,z:g.z});const far=[];for(let k=0;k<NC;k++){const c=lbC(k%LB.cols,Math.floor(k/LB.cols));if(hyp(c.x-q.x,c.z-q.z)>9)far.push(c);}const f=pick(far);g.x=f.x;g.z=f.z;}});
      if(s.fin.every(v=>v))ctx.finish();},
    onEv(ctx,ev){if(ev.k==='shift'){G.beep(300,.3,'sine',.04,200);G.noise(.3,.05,250);}
      else if(ev.k==='boo'){G.puff(ev.x,1.4,ev.z,[.85,.85,1],14);if(ev.i===ctx.me){G.beep(700,.35,'sine',.05,-500);G.toast('Huuuh! Ein Geist hat dich erschreckt.');if(!PT.auto)P.root=Math.max(P.root||0,LB.scare);}}
      else if(ev.k==='fin'){G.beep(988,.15,'triangle',.05);G.banner(ev.i===ctx.me?'Du bist draußen!':ctx.pl[ev.i].name+' ist draußen!');}},
    local(ctx){const s=ctx.s;if(ctx.me<0||!s.c||PT.auto)return;if(!s.fin[ctx.me])for(const w of lbWalls(ctx))PT.pushOut(P,w,.36);
      const left=Math.max(0,Math.ceil(s.nt-ctx.t));ctx.ui('<div class="ptSmall">'+(s.fin[ctx.me]?'<b class="ok">Geschafft!</b> Schau den anderen zu.':s.fr[ctx.me]>0?'<b class="bad">Huuuh! Kurz starr …</b>':s.n!==s.c?'<b class="bad">Die Geisterwände wackeln!</b>':'Wände wechseln in '+left+' s')+'</div>');},
    render(ctx,m,mt){const s=ctx.s;if(!s.c||!ctx.st.w)return;const t=G.time,blink=s.n!==s.c&&Math.floor(t*8)%2===0;
      m.box(null,LB.x0,.02,LB.z0,X1,.06,Z1,[.28,.24,.36]);
      for(const b of OUTER)m.box(null,b.x0,0,b.z0,b.x1,LB.wh,b.z1,[.18,.42,.22]);
      for(const e of ctx.st.w){const b=EDGES[e].box;m.box(null,b.x0,0,b.z0,b.x1,LB.wh,b.z1,[.22,.5,.26]);m.box(null,b.x0-.03,LB.wh-.12,b.z0-.03,b.x1+.03,LB.wh,b.z1+.03,[.3,.62,.32]);}
      ctx.st.d.forEach((e,j)=>{const on=s.c[j]==='1',nx=s.n[j]==='1',b=EDGES[e].box;if(!on&&!nx)return;
        if(on&&(!blink||nx))m.box(null,b.x0,0,b.z0,b.x1,LB.wh,b.z1,glow([.6,.35,.95],.9));
        else if(mt)mt.box(null,b.x0,0,b.z0,b.x1,LB.wh,b.z1,[.7,.45,1],.35);});
      const ex=lbC(MID,0);m.box(null,ex.x-1.9,0,LB.z0-.3,ex.x-1.6,2.6,LB.z0+.1,[.3,.3,.35]);m.box(null,ex.x+1.6,0,LB.z0-.3,ex.x+1.9,2.6,LB.z0+.1,[.3,.3,.35]);m.box(null,ex.x-1.9,2.6,LB.z0-.3,ex.x+1.9,2.9,LB.z0+.1,[.3,.3,.35]);
      m.box(null,ex.x-.3,2.9,LB.z0-.25,ex.x+.3,3.3,LB.z0+.05,glow([.3,1,.4]));m.box(null,ex.x-1.5,.06,LB.z0-1.6,ex.x+1.5,.08,LB.z0,[.4,.85,.45]);
      const st=lbC(MID,LB.rows-1);m.box(null,st.x-1.5,.06,st.z-1.5,st.x+1.5,.08,st.z+1.5,[.55,.5,.65]);
      for(const g of s.g){const y=.25+Math.sin(t*2+g.x)*.2;PT.drawZ(mt||m,g.x,y,g.z,g.yaw,{la:-2.6,ra:-2.6,al:.5,col:{leg:[.9,.9,1],arm:[.9,.9,1],body:[.95,.95,1],head:[.95,.95,1]}});}
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const b=s.p[i],fr=s.fr[i]>0;PT.drawBot(m,i,b.x,0,b.z,b.yaw,{walk:fr?0:b.w,la:fr?-2.9:undefined,ra:fr?-2.9:undefined});});}
  });

  /* ============================================================
     28  Zombie-Chor: Der Dirigent zeigt, welche Stimme als Nächstes singt. Tippe genau auf „Eins“ (oder „Drei“) die richtige Stimme.
     Melodie und Begleitung sind selbst geschrieben. Anders als beim Zombie-Tanz: keine Pfeile, sondern Stimmen im Takt einsetzen,
     mit Pausen-Takten, in denen niemand singen darf.
     ============================================================ */
  const CH={bpm:100,bars:20,win:.22,good:.1,show:1.7};
  const BEAT=60/CH.bpm,BAR=BEAT*4,CH_T=Math.ceil((CH.bars+1)*BAR+1.2);
  const VOICES=[{n:'Bass',c:'#3f8fe0'},{n:'Tenor',c:'#58b368'},{n:'Alt',c:'#e0a020'},{n:'Sopran',c:'#e06bd8'}];
  /* Akkorde: [Bass, Tenor, Alt, Sopran] in Hertz. Folge: C, a, F, G, e, a, d, G (eigene Begleitung) */
  const CHORDS=[[130.8,196,329.6,523.3],[110,164.8,261.6,440],[87.3,174.6,220,349.2],[98,146.8,246.9,392],[82.4,164.8,246.9,392],[110,164.8,261.6,523.3],[73.4,146.8,220,349.2],[98,146.8,246.9,493.9]];
  const MELO=[[659,784,659,587],[523,659,880,784],[880,784,698,659],[587,494,587,784],[659,784,988,784],[880,659,523,659],[698,587,440,587],[784,988,587,698]];
  const CHPAUSE=[5,10,15];
  let CL=null;   // lokaler Stand {i, pts, hit, miss, fb, fbT, beat, sing:[t,t,t,t]}
  PT.add({id:'chor',nr:28,name:'Zombie-Musik',col:'#ff5f8f',ui:true,time:CH_T,drawBots:true,spots:SIDE,
    short:'Die richtige Stimme im Takt einsetzen',desc:'Du dirigierst den Zombie-Chor! Oben steht, welche Stimme als Nächstes dran ist. Tippe genau auf dem leuchtenden Schlag auf diese Stimme, dann singt sie. Bei „Pause“ darf niemand singen. Später kommen zwei Stimmen pro Takt.',
    pc:'Tasten 1 2 3 4 (oder A S D F) für Bass, Tenor, Alt, Sopran. Oder klick die Knöpfe.',touch:'Tippe auf den Knopf der Stimme, genau auf dem leuchtenden Schlag.',
    keys:{Digit1:'v:0',KeyA:'v:0',Digit2:'v:1',KeyS:'v:1',Digit3:'v:2',KeyD:'v:2',Digit4:'v:3',KeyF:'v:3'},
    fmt:v=>v+(v===1?' Chor-Punkt':' Chor-Punkte'),
    chip:(v,i,ctx)=>ctx&&ctx.s.mi?v+' · '+ctx.s.mi[i]+' F':v+'',
    start(ctx){const e=[];let last=-1;
      for(let b=1;b<=CH.bars;b++){if(CHPAUSE.includes(b))continue;const t0=b*BAR;
        if(b===CH.bars){e.push([+t0.toFixed(2),-1]);continue;}
        let v;do v=Math.floor(Math.random()*4);while(v===last);last=v;e.push([+t0.toFixed(2),v]);
        if(b>CH.bars/2){let w;do w=Math.floor(Math.random()*4);while(w===v);e.push([+(t0+2*BEAT).toFixed(2),w]);last=w;}}
      ctx.st.e=e;const n=ctx.pl.length;ctx.s.mi=new Array(n).fill(0);ctx.s.ht=new Array(n).fill(0);ctx.s.sv=ctx.pl.map(()=>[-1,0]);ctx.B=ctx.pl.map(()=>({k:0,r:rnd(-.08,.12)}));},
    enter(){CL={i:0,pts:0,hit:0,miss:0,fb:'',fbC:'',fbT:0,beat:0,sing:[-9,-9,-9,-9]};},
    sing(v,b){if(!CL)return;const c=CHORDS[Math.max(0,Math.floor(b))%8];if(v<0){for(let k=0;k<4;k++){G.beep(c[k],1.2,'sine',.035);G.beep(c[k]*1.005,1.2,'triangle',.015);CL.sing[k]=G.time;}return;}
      G.beep(c[v],1.1,'sine',.06);G.beep(c[v]*1.006,1.1,'triangle',.025);CL.sing[v]=G.time;},
    localAct(ctx,a,v){if(a!=='v')return false;if(ctx.me<0||!CL||PT.auto)return true;const e=ctx.st.e||[],t=ctx.t;v=+v;
      let best=-1,bd=9;for(let k=CL.i;k<e.length&&e[k][0]<t+CH.win+.01;k++){const d=Math.abs(e[k][0]-t);if(d<=CH.win&&d<bd){bd=d;best=k;}}
      const fb=(x,c)=>{CL.fb=x;CL.fbC=c;CL.fbT=.7;};
      if(best<0){CL.miss++;fb(this.inPause(t)?'Psst, Pause!':'Nicht jetzt!','bad');G.beep(233,.18,'sawtooth',.03);}
      else{for(let k=CL.i;k<best;k++)CL.miss++;CL.i=best+1;const want=e[best][1];
        if(want<0||want===v){const p=bd<=CH.good?3:2;CL.pts+=p;CL.hit++;fb(p===3?'Wunderschön!':'Schön!','ok');this.sing(want<0?-1:v,e[best][0]/BAR-1);}
        else{CL.miss++;fb('Falsche Stimme!','bad');G.beep(CHORDS[0][v]*1.06,.4,'sawtooth',.03);}}
      ctx.act('r',[CL.pts,CL.hit,CL.miss,v]);return true;},
    inPause(t){const b=Math.floor(t/BAR);return CHPAUSE.includes(b);},
    input(ctx,i,a,v){if(a==='r'&&Array.isArray(v)){ctx.s.sc[i]=Math.max(0,+v[0]|0);ctx.s.ht[i]=Math.max(0,+v[1]|0);ctx.s.mi[i]=Math.max(0,+v[2]|0);ctx.s.sv[i]=[clamp(+v[3]|0,-1,3),+ctx.t.toFixed(2)];}},
    update(ctx){const e=ctx.st.e,t=ctx.t;
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const B=ctx.B[i],sk=ctx.skill(i);
        while(B.k<e.length&&t>=e[B.k][0]+B.r){const hit=Math.random()<.62+.33*sk;if(hit){ctx.s.sc[i]+=Math.random()<sk*.75?3:2;ctx.s.ht[i]++;ctx.s.sv[i]=[e[B.k][1],+t.toFixed(2)];}else ctx.s.mi[i]++;B.k++;B.r=rnd(-.08,.12);}});
      if(t>(e.length?e[e.length-1][0]:0)+BAR*.9)ctx.finish();},
    local(ctx,dt){const e=ctx.st.e||[],t=ctx.t;if(!CL||!ctx.s.sv)return;
      if(ctx.me>=0&&!PT.auto){while(CL.i<e.length&&t>e[CL.i][0]+CH.win){CL.i++;CL.miss++;CL.fb='Verpasst!';CL.fbC='bad';CL.fbT=.6;ctx.act('r',[CL.pts,CL.hit,CL.miss,-1]);}}
      /* Begleitung: Bass auf 1 und 3, leiser Klick auf jedem Schlag, Melodie auf jedem Schlag */
      while(CL.beat*BEAT<=t){const bb=CL.beat,bar=Math.floor(bb/4),k=bb%4,c=CHORDS[Math.max(0,bar-1)%8],mel=MELO[Math.max(0,bar-1)%8];
        if(k%2===0)G.beep(c[0],.28,'triangle',.05);G.noise(.03,k===0?.05:.025,k===0?1800:3000);
        if(bar>=1&&!CHPAUSE.includes(bar))G.beep(mel[k],.22,'square',.012);CL.beat++;}
      if(CL.fbT>0)CL.fbT-=dt;
      const bar=Math.floor(t/BAR),beat=Math.floor((t%BAR)/BEAT);
      if(ctx.me>=0){const sv=ctx.s.sv[ctx.me],up=ctx.t-sv[1]<.5;P.pose={la:-1.6+Math.sin(t*PI/BEAT)*.5,ra:up?-2.9:-.4};}
      remotePose(ctx,i=>({la:-1.6+Math.sin(t*PI/BEAT+i)*.5,ra:ctx.t-ctx.s.sv[i][1]<.5?-2.9:-.4}));
      /* nächster Einsatz */
      const nx=CL.i<e.length&&e[CL.i][0]-t<=CH.show+BAR*.5?e[CL.i]:null;
      const pauseNow=CHPAUSE.includes(bar)||(CHPAUSE.includes(bar+1)&&t%BAR>BAR-1.2);
      let cue;if(t<BAR)cue='Gleich geht es los …';else if(pauseNow&&!nx)cue='<b class="bad">Pause! Nicht singen.</b>';
      else if(nx){const vv=nx[1],tb=Math.round(((nx[0]%BAR)/BEAT))+1;cue=vv<0?'<b>Schluss: alle zusammen!</b> Tippe eine Stimme auf <b>'+tb+'</b>':'Gleich: <b style="color:'+VOICES[vv].c+'">'+VOICES[vv].n+'</b> auf <b>'+tb+'</b>';}
      else cue='Hör zu …';
      const tgt=nx&&nx[0]-t<BAR?Math.round(((nx[0]%BAR)/BEAT)):-1,tc=nx&&nx[1]>=0?VOICES[nx[1]].c:'#ffd24a';
      panel(ctx,'<div class="ptP2 ptChor"><div class="mi" data-k="i"></div><div class="bt" data-k="b"></div>'+(ctx.me>=0?'<div class="ks">'+VOICES.map((v,k)=>'<button type="button" data-pa="v:'+k+'" style="background:'+v.c+'">'+v.n+'</button>').join('')+'</div>':'')+'</div>',
        {i:'Takt '+Math.min(CH.bars,Math.max(1,bar))+' von '+CH.bars+' · '+cue+(CL.fbT>0?' · <b class="'+CL.fbC+'">'+CL.fb+'</b>':''),
         b:[0,1,2,3].map(k=>'<i class="'+(k===beat?'on':'')+'" style="'+(k===tgt?'border-color:'+tc+';box-shadow:0 0 10px '+tc:'')+'">'+(k+1)+'</i>').join('')});},
    render(ctx,m){const s=ctx.s;if(!s.sv)return;const t=G.time,ct=ctx.t;
      m.box(null,59.4,0,10.4,68.6,.7,11.6,[.55,.35,.2]);m.box(null,59.4,.7,10.2,68.6,1.3,10.9,[.5,.32,.18]);
      for(let v=0;v<4;v++){const x=60.6+v*2.27,z=v%2?10.6:11.2,y=v%2?1.3:.7;let sing=CL?t-CL.sing[v]<1:false;
        for(let i=0;i<ctx.pl.length;i++){const sv=s.sv[i];if(sv&&(sv[0]===v||sv[0]===-1)&&ct-sv[1]<.9)sing=true;}
        const col=G.hex(VOICES[v].c);PT.drawZ(m,x,y,z,0,{s:1.05,la:sing?-2.7:-.5,ra:sing?-2.7:-.5,col:{leg:col.map(c=>c*.6),arm:[.46,.72,.38],body:col,head:[.46,.72,.38]}});
        if(sing){const b=M.mul(M.tr(x,y,z),M.ry(0));m.box(b,-.12,1.55,.27,.12,1.72,.29,[.1,.05,.05]);for(let k=0;k<2;k++){const u=((t*1.2+k*.5+v*.3)%1),nx=x+Math.sin(u*6+v)*.3,ny=y+2.4+u*1.4;m.box(null,nx-.08,ny,z-.03,nx+.08,ny+.12,z+.03,col);m.box(null,nx+.05,ny,z-.02,nx+.08,ny+.4,z+.02,col);}}}
      const bt=Math.sin(ct*PI/BEAT);PT.drawZ(m,64,0,13.6,PI,{s:.85,la:-1.2+bt*.6,ra:-2.2-bt*.5,hat:[.15,.15,.15]});
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const sp=SIDE[i%4],up=ct-s.sv[i][1]<.5;PT.drawBot(m,i,sp.x,0,sp.z,0,{la:-1.6+Math.sin(ct*PI/BEAT+i)*.5,ra:up?-2.9:-.4});});},
    leave(){P.pose=null;CL=null;},
    reward(ctx,res,me){if(ctx.s.mi[me]===0&&ctx.s.ht[me]>=10){data().perfectChor=(data().perfectChor||0)+1;give('pty_chor');}}
  });

  /* ================= Aussehen ================= */
  G.css(`
#ptOv .ptSpg .dots{display:flex;gap:6px;justify-content:center;margin:0 0 6px}#ptOv .ptSpg .dots i{width:18px;height:18px;border-radius:50%;background:#444;border:2px solid #0b0f0c}
#ptOv .ptSpg .dots i.on{background:#ffd24a;box-shadow:0 0 10px #ffd24a}#ptOv .ptSpg .dots i.was{background:#8a7a40}#ptOv .ptSpg .dots i.ok{background:#58b368}
#ptOv .ptP2 .ks{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
#ptOv .ptP2 .ks button{min-height:66px!important;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:18px!important;color:#111!important}
#ptOv .ptP2 .ks button b{font-size:28px;line-height:1}#ptOv .ptP2 .ks button small{font-size:12px;font-weight:700}
#ptOv .ptSpg .ks button{background:#a0b8d0!important}#ptOv .ptP2 .ks button:disabled{opacity:.4}
#ptOv .ptZug .ks{grid-template-columns:repeat(3,1fr)}#ptOv .ptZug .q{display:flex;gap:6px;justify-content:center;align-items:center;margin:0 0 6px;font-size:14px;flex-wrap:wrap}
#ptOv .ptZug .q .tl{padding:3px 8px;border-radius:8px;color:#fff;font-weight:800;border:2px solid #0b0f0c;opacity:.7}#ptOv .ptZug .q .tl.now{opacity:1;font-size:17px;box-shadow:0 0 0 3px #ffd24a}
#ptOv .ptRace .row{display:flex;gap:10px;align-items:stretch;justify-content:center}
#ptOv .ptRace .row button{flex:1;min-height:70px!important;font-size:22px!important}#ptOv .ptRace .b{background:#e0a03a!important;color:#2a1d00!important}#ptOv .ptRace .j{background:#3f8fe0!important}
#ptOv .ptRace .j.hot{background:#ffd24a!important;color:#2a1d00!important;animation:ptHot .3s infinite alternate}
#ptOv .ptRace .beat{position:relative;width:70px;border-radius:12px;background:#2b2140;border:2px solid #0b0f0c;overflow:hidden}
#ptOv .ptRace .beat i{position:absolute;left:50%;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;background:#f39ab5;border:3px solid #7a2f4a}
#ptOv .ptRace .beat span{position:absolute;left:0;right:0;bottom:2px;font-size:12px;color:#ffd24a;font-weight:900}
#ptOv .ptChor .bt{display:flex;gap:10px;justify-content:center;margin:0 0 6px}#ptOv .ptChor .bt i{width:38px;height:38px;border-radius:50%;background:#2b2140;border:3px solid #555;display:flex;align-items:center;justify-content:center;font:900 18px system-ui;font-style:normal}
#ptOv .ptChor .bt i.on{background:#ffd24a;color:#111}
body.touch #ptOv .ptP2 .ks button{min-height:54px!important}body.touch #ptOv .ptRace .row button{min-height:56px!important;font-size:18px!important}
body.touch #ptOv .ptChor .bt i{width:28px;height:28px;font-size:14px}body.touch #ptOv .ptSpg .dots i{width:13px;height:13px}
`);

  /* ================= Sticker und Erfolge ================= */
  try{const A=SH.album;if(A&&A.def){A.def('pty_chor','Chorleiter','#ff5f8f',false,'Party');A.def('pty_laby','Labyrinth-Profi','#7a5cff',false,'Party');A.def('pty_spiegel','Spiegel-Meister','#a0b8d0',false,'Party');}}catch(e){}
  const rw=(id,fn)=>{const g=PT.game(id);if(g&&!g.reward)g.reward=function(ctx,res,me){try{fn(ctx,res,me);}catch(e){}};};
  rw('labyrinth',(ctx,res,me)=>{if(res.rk[me]===0&&res.sc[me]>=2000)give('pty_laby');});
  rw('spiegel',(ctx,res,me)=>{if(res.sc[me]>=30)give('pty_spiegel');});
  if(G.achDef){
    G.achDef('ptChor','Chorleiter','Dirigiere den Zombie-Chor ohne Fehler',()=>(data().perfectChor||0)>=1,3);
    G.achDef('ptLaby','Labyrinth-Profi','Komm beim Geister-Labyrinth als Erster heraus',()=>(data().wins.labyrinth||0)>=1,2);
    G.achDef('ptSpiegel','Spiegel-Meister','Schaffe 30 Punkte beim Spiegel-Zombie',()=>(data().hi.spiegel||0)>=30,2);
    G.achDef('ptPilz','Pilz-Hüpfer','Sammle 10 Sterne beim Pilz-Springen',()=>(data().hi.pilz||0)>=10,2);
  }
});
