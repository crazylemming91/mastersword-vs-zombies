/* Mod „party5“ (31.12.): Party-Spiele 48 bis 51 (Paket 5, erster Teil). Braucht mods/party.js (G.shared.party).
   48 Burg-Sturm, 49 Schatten-Fangen, 50 Zombie-Friseur, 51 Eis-Scholle. Teil 2 steht in mods/party5b.js (52 bis 55).
   Alle Zahlen sind Vorschläge. Bauplan eines Spiels: siehe MODS.md „Party-Insel“. Belohnung kommt wie immer vom Gerüst (party.js). */
MVZ.mod('party5',function(G){
  'use strict';
  const PT=G.shared.party;if(!PT)return;
  const {P,M}=G,SH=G.shared,hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd,PI=Math.PI;
  const FC=PT.FC,FIELD=PT.FIELD,PRGB=PT.PRGB;
  const pick=a=>a[Math.floor(Math.random()*a.length)];
  const facing=(x,z,tx,tz)=>Math.atan2(tx-x,-(tz-z));    // Spieler-Blick (P.yaw): vorwärts ist (sin, -cos)
  const zyaw=(x,z,tx,tz)=>Math.atan2(tx-x,tz-z);         // Figuren-Blick (Modell schaut nach +z)
  const data=()=>PT.data();
  const give=id=>{try{SH.album&&SH.album.give(id);}catch(e){}};
  const tri=u=>{u=((u%2)+2)%2;return u<1?u:2-u;};
  function remotePose(ctx,fn){try{ctx.pl.forEach((p,i)=>{if(p.bot||i===ctx.me)return;const r=G.NET.remotes.find(x=>x.id===p.id);if(!r)return;const q=fn(i);r.pose=q?Object.assign({},q):null;r._ptPose=true;});}catch(e){}}
  /* Fenster mit festen Knöpfen: frame (HTML mit data-k="name") wird nur neu gebaut, wenn er sich ändert. parts füllt die Stellen mit data-k. */
  function panel(ctx,frame,parts){if(ctx._frame!==frame||!ctx.el||!ctx.el.firstChild){ctx._frame=frame;ctx._parts={};ctx.ui(frame);}const el=ctx.el;if(!el)return;
    for(const k in parts){if(ctx._parts[k]===parts[k])continue;ctx._parts[k]=parts[k];const e=el.querySelector('[data-k="'+k+'"]');if(e)e.innerHTML=parts[k];}}
  const DIZZY={la:-2.8,ra:-2.8};
  const TN=['Team Rot','Team Blau'],TCOL=['#ff8a3d','#7fd0ff'],team=i=>i%2;

  /* ============================================================
     48  Burg-Sturm: zwei Teams bauen je eine Burg und schießen sie mit Katapulten um.
     Erst bauen (jeder legt 8 Steine), dann schießen: Knopf halten = spannen, loslassen = Schuss.
     Holz hält einen Treffer aus, Stein zwei. Wessen Burg am Ende mehr Steine hat, gewinnt.
     ============================================================ */
  const BU={T:80,build:22,n:8,cols:6,max:5,cd:1.5,v0:8.6,v1:5.4,ang:.98,g:12,per:1.5,z:18,kind:[1,2,1,1,2,1,2,1]};
  BU.cos=Math.cos(BU.ang);BU.sin=Math.sin(BU.ang);
  const buX=(tm,c)=>tm?69.5+c:58.5-c;                    // Mitte der Spalte c, 0 ist vorne (zum Gegner hin)
  const buCat=i=>({x:team(i)?66.4:61.6,z:i<2?16.3:19.9});
  const buPos=(i,p,t)=>{const v=BU.v0+BU.v1*p,c=buCat(i),d=team(i)?-1:1;return{x:c.x+d*v*BU.cos*t,y:1.3+v*BU.sin*t-BU.g*t*t/2};};
  /* Trifft der Punkt x,y die Burg von Team tm? {c Spalte, r Reihe, king} oder null */
  function buHit(s,tm,x,y){const f=tm?x-69:59-x;if(f<0||f>=BU.cols)return null;const c=Math.floor(f),n=s.c[tm][c].length;
    if(y<n)return{c,r:Math.max(0,Math.min(n-1,Math.floor(y)))};if(s.k[tm]===c&&y<n+1.6)return{c,king:true};return null;}
  function buSim(s,i,p){const tm=1-team(i);for(let t=.1;t<3.2;t+=.025){const q=buPos(i,p,t),h=buHit(s,tm,q.x,q.y);if(h)return h;if(q.y<0)return null;}return null;}
  const buLeft=(s,tm)=>s.c[tm].reduce((a,c)=>a+c.length,0);
  const buScreen=(tm,k)=>tm?k:BU.cols-1-k;               // k-ter Knopf von links -> Spalte
  let BL=null;                                            // lokal {hold, h (Zeit gehalten)}
  PT.add({id:'burg',nr:48,name:'Burg-Sturm',col:'#c98f4a',ui:true,time:BU.T,drawBots:true,
    get spots(){return[0,1,2,3].map(i=>{const c=buCat(i);return{x:c.x+(team(i)?.9:-.9),z:c.z+.7,yaw:team(i)?-PI/2:PI/2};});},
    cam(){return G.touch?{x:64,y:2.1,z:30.5,yaw:0,pitch:-.02}:{x:64,y:3,z:33,yaw:0,pitch:-.03};},
    goal:'Baut zusammen eine Burg und schießt dann die andere Burg um.',
    short:'Burg bauen, Katapult schießen, Team gegen Team',desc:'Zwei Teams! Zuerst baut ihr eure Burg: Jeder legt 8 Steine. Holz hält einen Treffer aus, grauer Stein zwei. Danach wird geschossen: Halte den Knopf, dann spannt sich das Katapult. Lass los, dann fliegt die Kugel. Wer den Zombie-König trifft, bekommt 2 Treffer. Das Team mit mehr Steinen am Ende gewinnt.',
    pc:'Bauen: Knopf klicken oder Tasten 1 bis 6. Schießen: Leertaste halten und loslassen.',touch:'Bauen: Tippe auf einen Platz. Schießen: Knopf halten und loslassen.',
    keys:{Digit1:'n:0',Digit2:'n:1',Digit3:'n:2',Digit4:'n:3',Digit5:'n:4',Digit6:'n:5'},
    fmt:v=>(v>=100?'Teamsieg, ':v>=50?'Unentschieden, ':'')+(v%50)+' Treffer',
    chip(v,i,ctx){return ctx&&ctx.s.q&&ctx.t<BU.build?(BU.n-ctx.s.q[i])+' Steine':v+'';},
    start(ctx){const n=ctx.pl.length,mk=()=>{const a=[];for(let k=0;k<BU.cols;k++)a.push([]);return a;};
      ctx.s.c=[mk(),mk()];ctx.s.k=[3,3];ctx.s.q=new Array(n).fill(0);ctx.s.h=new Array(n).fill(0);ctx.s.ls=new Array(n).fill(-9);
      ctx.H={sh:[],id:0,go:false};ctx.B=ctx.pl.map(()=>({t:rnd(.6,1.8)}));},
    enter(ctx){BL={hold:false,h:0,sh:[]};const self=this,ok=()=>PT.ctx===ctx&&PT.phase==='play'&&ctx.t>=BU.build&&ctx.me>=0&&!PT.auto;
      const down=()=>{if(BL&&ok()&&!BL.hold&&ctx.t-ctx.s.ls[ctx.me]>=BU.cd){BL.hold=true;BL.h=0;G.beep(200,.06,'square',.03);}};
      const up=()=>{if(BL&&BL.hold){BL.hold=false;if(ok()){ctx.act('f',+tri(BL.h/BU.per).toFixed(3));}}};
      ctx._off=hold(ctx,'.buFire',down,up);},
    leave(ctx){if(ctx._off)ctx._off();ctx._off=null;BL=null;P.pose=null;},
    localAct(ctx,a,v){if(a==='n'){if(ctx.t<BU.build&&ctx.me>=0&&!PT.auto)ctx.act('b',buScreen(team(ctx.me),+v|0));return true;}return false;},
    put(ctx,i,c){const s=ctx.s,tm=team(i);if(s.q[i]>=BU.n||!(c>=0&&c<BU.cols)||s.c[tm][c].length>=BU.max)return false;s.c[tm][c].push(BU.kind[s.q[i]%BU.kind.length]);s.q[i]++;ctx.fx({k:'put',i,c});return true;},
    fire(ctx,i,p){const s=ctx.s,H=ctx.H;if(ctx.t<BU.build||ctx.t-s.ls[i]<BU.cd)return false;s.ls[i]=+ctx.t.toFixed(2);p=clamp(p,0,1);const id=++H.id;H.sh.push({id,i,p,t:0});ctx.fx({k:'shot',i,p,id});return true;},
    input(ctx,i,a,v){if(a==='b'&&ctx.t<BU.build){if(!this.put(ctx,i,+v|0)&&ctx.s.q[i]<BU.n)ctx.fx({k:'full',i});}else if(a==='f')this.fire(ctx,i,+v||0);},
    update(ctx,dt){const s=ctx.s,H=ctx.H,t=ctx.t;
      if(t<BU.build){ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i)||s.q[i]>=BU.n)return;const B=ctx.B[i],sk=ctx.skill(i),st=s.c[team(i)];B.t-=dt;if(B.t>0)return;B.t=rnd(1,2.2);
          const free=st.map((c,k)=>k).filter(k=>st[k].length<BU.max);if(!free.length)return;
          this.put(ctx,i,Math.random()<sk?free.sort((a,b)=>st[a].length+a*.5-st[b].length-b*.5)[0]:pick(free));});
        if(s.q.every(q=>q>=BU.n)&&t<BU.build-1.5)ctx.t=BU.build-1.5;return;}
      if(!H.go){H.go=true;ctx.pl.forEach((p,i)=>{let g=0;while(s.q[i]<BU.n&&g++<60)this.put(ctx,i,Math.floor(Math.random()*BU.cols));});ctx.B.forEach(b=>{b.t=rnd(.6,1.6);});ctx.fx({k:'go'});}
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const B=ctx.B[i],sk=ctx.skill(i);B.t-=dt;if(B.t>0||t-s.ls[i]<BU.cd)return;B.t=BU.cd+rnd(.5,1.6)*(1.6-sk);
        const good=[];for(let q=0;q<=1;q+=.05)if(buSim(s,i,q))good.push(q);this.fire(ctx,i,(good.length?pick(good):Math.random())+rnd(-1,1)*(.03+.3*(1-sk)));});
      H.sh=H.sh.filter(b=>{const tm=1-team(b.i);for(let k=0;k<3;k++){b.t+=dt/3;const q=buPos(b.i,b.p,b.t),h=buHit(s,tm,q.x,q.y);
          if(h){const st=s.c[tm][h.c];let br=0;
            if(h.king){s.h[b.i]+=2;if(st.length){st.pop();br=1;}let c;do{c=Math.floor(Math.random()*BU.cols);}while(c===h.c);s.k[tm]=c;}
            else{s.h[b.i]++;st[h.r]--;if(st[h.r]<=0){st.splice(h.r,1);br=1;}}
            ctx.fx({k:'hit',i:b.i,id:b.id,x:+q.x.toFixed(2),y:+q.y.toFixed(2),br,kg:h.king?1:0});return false;}
          if(q.y<=0){ctx.fx({k:'miss',i:b.i,id:b.id,x:+q.x.toFixed(2)});return false;}}
        return true;});
      ctx.pl.forEach((p,i)=>{s.sc[i]=s.h[i];});
      if(!buLeft(s,0)||!buLeft(s,1))ctx.finish();},
    end(ctx){const s=ctx.s,a=buLeft(s,0),b=buLeft(s,1);return ctx.pl.map((p,i)=>Math.min(49,s.h[i])+(a===b?50:(a>b?0:1)===team(i)?100:0));},
    local(ctx,dt){const s=ctx.s;if(!s.c||!BL)return;const me=ctx.me,t=ctx.t;
      BL.sh.forEach(b=>{b.t+=dt;});BL.sh=BL.sh.filter(b=>b.t<3.5);if(BL.hold)BL.h+=dt;
      remotePose(ctx,i=>({la:-1.2,ra:-1.2}));if(me<0){ctx.ui('');return;}
      const tm=team(me),pw=BL.hold?tri(BL.h/BU.per):0;P.pose={la:-1.1-pw*1.2,ra:-1.1-pw*1.2};
      const nm='<b style="color:'+TCOL[tm]+'">'+TN[tm]+'</b> · Eure Burg steht '+(tm?'rechts':'links');
      if(t<BU.build){const left=BU.n-s.q[me],kd=BU.kind[s.q[me]%BU.kind.length];
        let b='';for(let k=0;k<BU.cols;k++)b+='<button type="button" data-pa="n:'+k+'"><b>'+(k+1)+'</b><small data-k="c'+k+'"></small></button>';
        const parts={i:nm+' · '+(left>0?'Noch <b>'+left+'</b> · Du legst: <b class="'+(kd===2?'buS':'buH')+'">'+(kd===2?'Stein':'Holz')+'</b>':'<b class="ok">Fertig gebaut!</b>')+' · Schießen in <b>'+Math.ceil(BU.build-t)+' s</b>'};
        for(let k=0;k<BU.cols;k++){const q=s.c[tm][buScreen(tm,k)].length;parts['c'+k]=q>=BU.max?'voll':q+' hoch';}
        panel(ctx,'<div class="ptP2 ptBu"><div class="mi" data-k="i"></div><div class="row">'+b+'</div></div>',parts);return;}
      const cd=BU.cd-(t-s.ls[me]);
      panel(ctx,'<div class="ptP2 ptBu ptBu2"><div class="mi" data-k="i"></div><div class="mt"><i></i></div><button type="button" class="go buFire">Halten: Spannen!</button></div>',
        {i:'Eure Burg: <b style="color:'+TCOL[tm]+'">'+buLeft(s,tm)+' Steine</b> · Gegner: <b style="color:'+TCOL[1-tm]+'">'+buLeft(s,1-tm)+' Steine</b>'+(BL.hold?' · Loslassen = Schuss!':'')});
      const el=ctx.el;if(el){const mi=el.querySelector('.mt i');if(mi)mi.style.width=Math.round(pw*100)+'%';const bt=el.querySelector('.buFire');if(bt){bt.disabled=cd>0&&!BL.hold;bt.classList.toggle('hot',BL.hold);}}},
    onEv(ctx,ev){const me=ev.i===ctx.me,tm=ev.i!=null?team(ev.i):0;
      if(ev.k==='put'){G.beep(260+ctx.s.c[tm][ev.c].length*50,.06,'square',me?.035:.012);}
      else if(ev.k==='full'){if(me)G.toast('Dieser Turm ist schon hoch genug.');}
      else if(ev.k==='go'){G.banner('Feuer frei!');G.beep(520,.25,'square',.05);}
      else if(ev.k==='shot'){if(BL)BL.sh.push({id:ev.id,i:ev.i,p:ev.p,t:0});G.noise(.15,me?.1:.04,900);}
      else{if(BL)BL.sh=BL.sh.filter(b=>b.id!==ev.id);
        if(ev.k==='hit'){G.puff(ev.x,ev.y,BU.z,ev.kg?[1,.8,.2]:[.7,.6,.45],ev.br?18:9);G.noise(ev.br?.35:.18,me?.15:.07,ev.br?350:700);
          if(ev.kg){G.floatText(ev.x,ev.y+1,BU.z,'Aua! Der König!','gain');G.beep(700,.25,'sawtooth',.03,-400);}else if(me)G.floatText(ev.x,ev.y+1,BU.z,ev.br?'Kaputt!':'Riss!','gain');}
        else if(ev.k==='miss')G.puff(ev.x,.2,BU.z,[.5,.75,.4],6);}},
    render(ctx,m,mt){const s=ctx.s;if(!s.c)return;const gt=G.time,t=ctx.t,z=BU.z,flag=[G.hex(TCOL[0]),G.hex(TCOL[1])];
      for(let tm=0;tm<2;tm++){const x0=tm?69:53;m.box(null,x0-.2,0,z-1.3,x0+6.2,.06,z+1.3,[.6,.5,.35]);m.box(null,x0-.2,.06,z+1.2,x0+6.2,.12,z+1.3,flag[tm]);
        for(let c=0;c<BU.cols;c++){const x=buX(tm,c),st=s.c[tm][c];
          st.forEach((v,r)=>{const wood=r%2,g=v>=2;m.box(null,x-.48,r+.06,z-.9,x+.48,r+1.02,z+.9,g?[.62,.63,.68]:[.72-.05*wood,.5,.27]);
            if(g){m.box(null,x-.3,r+.3,z+.9,x+.1,r+.5,z+.93,[.5,.5,.56]);m.box(null,x,r+.62,z+.9,x+.35,r+.8,z+.93,[.5,.5,.56]);}else for(const y of[.35,.68])m.box(null,x-.48,r+y,z+.9,x+.48,r+y+.05,z+.93,[.45,.29,.13]);});
          if(!st.length&&t<BU.build)PT.ring(m,x,z,.4,flag[tm],.08);
          if(s.k[tm]===c&&t>BU.build-3){const y=st.length+.06+Math.abs(Math.sin(gt*3))*.08;PT.drawZ(m,x,y,z,0,{s:.8,la:-2.6+Math.sin(gt*5)*.3,ra:-2.6});for(let k=0;k<4;k++){const a=k*PI/2+PI/4;m.box(null,x+Math.sin(a)*.16-.06,y+1.6,z+Math.cos(a)*.16-.06,x+Math.sin(a)*.16+.06,y+1.92,z+Math.cos(a)*.16+.06,[1,.8,.15]);}m.box(null,x-.22,y+1.58,z-.22,x+.22,y+1.68,z+.22,[1,.8,.15]);}}}
      /* Katapulte */
      ctx.pl.forEach((p,i)=>{const c=buCat(i),d=team(i)?-1:1,since=t-s.ls[i],pw=i===ctx.me&&BL&&BL.hold?tri(BL.h/BU.per):0,a=since<.35?1.1:since<1?1.1-(since-.35)*2.4:-.45-pw*.5;
        m.box(null,c.x-.8,0,c.z-.4,c.x+.8,.35,c.z+.4,[.5,.33,.16]);for(const w of[-.6,.6])m.box(null,c.x+w-.22,0,c.z-.5,c.x+w+.22,.44,c.z+.5,[.3,.2,.12]);m.box(null,c.x-.1,.35,c.z-.35,c.x+.1,.95,c.z+.35,PRGB[i%4]);
        const b=M.mul(M.tr(c.x,.9,c.z),M.rz(-d*a));m.box(b,-.07,0,-.07,.07,1.3,.07,[.62,.42,.2]);m.box(b,-.22,1.25,-.22,.22,1.4,.22,[.4,.27,.13]);if(t>=BU.build&&since>1)m.box(b,-.18,1.4,-.18,.18,1.74,.18,[.35,.35,.4]);
        if(ctx.isBot(i))PT.drawBot(m,i,c.x-d*.9,0,c.z+.7,d*PI/2,{la:-1.1,ra:-1.1});});
      if(BL)for(const b of BL.sh){const q=buPos(b.i,b.p,b.t),c=buCat(b.i),zz=c.z+(z-c.z)*Math.min(1,b.t);m.box(M.mul(M.tr(q.x,q.y,zz),M.rz(b.t*7)),-.22,-.22,-.22,.22,.22,.22,[.3,.3,.35]);}
      /* Flugbahn beim Spannen (nur der Anfang) */
      if(BL&&BL.hold&&ctx.me>=0){const p=tri(BL.h/BU.per),v=BU.v0+BU.v1*p,te=2*v*BU.sin/BU.g*.62;for(let k=1;k<12;k++){const q=buPos(ctx.me,p,te*k/11);m.box(null,q.x-.07,q.y-.07,z+.1,q.x+.07,q.y+.07,z+.24,[1,1,.6]);}}},
    reward(ctx,res,me){if(res.sc[me]>=100){data().burgWin=(data().burgWin||0)+1;give('pty_burg');}}
  });
  /* Halten und Loslassen (Knopf oder Leertaste): gibt eine Funktion zum Abmelden zurück */
  function hold(ctx,sel,down,up){const el=ctx.el,K=/^(Space|Enter)$/;
    const pd=e=>{if(e.target.closest&&e.target.closest(sel)){e.preventDefault();down();}},kd=e=>{if(!K.test(e.code)||PT.ctx!==ctx||PT.phase!=='play'||G.state!=='modal')return;e.preventDefault();if(!e.repeat)down();},ku=e=>{if(K.test(e.code))up();};
    if(el)el.addEventListener('pointerdown',pd);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up);window.addEventListener('blur',up);document.addEventListener('keydown',kd,true);document.addEventListener('keyup',ku,true);
    return()=>{if(el)el.removeEventListener('pointerdown',pd);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',up);window.removeEventListener('blur',up);document.removeEventListener('keydown',kd,true);document.removeEventListener('keyup',ku,true);};}

  /* ============================================================
     49  Schatten-Fangen: es ist dunkel. Nur wer die Fackel trägt, sieht viel. Fackel = 1 Punkt pro Sekunde.
     Edelsteine (+2) liegen im Dunkeln. Schatten-Zombies erschrecken alle ohne Fackel und fürchten das Licht.
     Die Dunkelheit malt jedes Gerät selbst (kleine Leinwand über dem Bild, Löcher für das Licht).
     ============================================================ */
  const SF={T:60,area:{x0:52,z0:14,x1:76,z1:34},reach:2.2,safe:1.5,slow:.86,gems:5,gem:2,gemR:1.2,zn:2,zsp:1.9,scare:1,seeT:7.5,seeN:3,glow:2.1};
  const SFW=[[57,18.4,59.4,19.4],[68.6,18.4,71,19.4],[57,28.6,59.4,29.6],[68.6,28.6,71,29.6],[63.4,21,64.6,22.2],[63.4,26,64.6,27.2]].map(b=>({x0:b[0],z0:b[1],x1:b[2],z1:b[3]}));
  const sfFree=(x,z)=>!SFW.some(b=>x>b.x0-.7&&x<b.x1+.7&&z>b.z0-.7&&z<b.z1+.7);
  const sfSpot=()=>{let x,z,k=0;do{x=rnd(SF.area.x0+1,SF.area.x1-1);z=rnd(SF.area.z0+1,SF.area.z1-1);}while(!sfFree(x,z)&&k++<30);return[+x.toFixed(2),+z.toFixed(2)];};
  let dark=null,dctx=null;
  function drawDark(ctx){const s=ctx.s,me=ctx.me,on=PT.phase==='play'&&!!s.g;
    if(!on){if(dark)dark.hidden=true;return;}
    if(!dark){dark=document.createElement('canvas');dark.id='ptDark';dark.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';document.body.appendChild(dark);dctx=dark.getContext('2d');}
    dark.hidden=false;const W=240,Hh=Math.max(60,Math.round(W*window.innerHeight/window.innerWidth)),f=W/window.innerWidth;if(dark.width!==W||dark.height!==Hh){dark.width=W;dark.height=Hh;}
    const c=dctx;c.globalCompositeOperation='source-over';c.clearRect(0,0,W,Hh);c.fillStyle='rgba(6,6,22,.955)';c.fillRect(0,0,W,Hh);c.globalCompositeOperation='destination-out';
    const hole=(x,z,r,a)=>{const p=G.toScreen(x,1,z),q=G.toScreen(x+r,1,z);if(!p||!q)return;const R=Math.abs(q.x-p.x)*f;if(R<1)return;const g=c.createRadialGradient(p.x*f,p.y*f,0,p.x*f,p.y*f,R);g.addColorStop(0,'rgba(0,0,0,'+a+')');g.addColorStop(.6,'rgba(0,0,0,'+a*.95+')');g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(0,0,W,Hh);};
    const fl=1+Math.sin(G.time*11)*.03+Math.sin(G.time*17)*.02,q=me>=0?ctx.pos(me):null;
    if(s.o===me&&q)hole(q.x,q.z,SF.seeT*fl,1);else{if(q)hole(q.x,q.z,SF.seeN,.8);const h=s.o>=0?ctx.pos(s.o):s.f;if(h)hole(h.x,h.z,(me<0?SF.seeT:SF.glow)*fl,.95);}}
  PT.add({id:'schatten',nr:49,name:'Schatten-Fangen',col:'#4b3f8f',time:SF.T,actName:'Fackel schnappen',area:SF.area,
    sight:{mode:'top',bounds:{x0:SF.area.x0,z0:SF.area.z0,x1:SF.area.x1,z1:SF.area.z1}},
    goal:'Schnapp dir die Fackel und halte sie so lange du kannst.',
    short:'Im Dunkeln um die Fackel jagen',desc:'Es ist stockdunkel! Nur wer die Fackel trägt, sieht richtig viel und bekommt jede Sekunde einen Punkt. Alle anderen sehen nur ganz wenig, aber die Fackel leuchtet von weitem. Schnapp sie dir! Im Dunkeln liegen Edelsteine, jeder bringt 2 Punkte. Schatten-Zombies erschrecken alle, die keine Fackel haben.',
    pc:'Laufen mit W A S D, rennen mit Umschalt. Fackel schnappen mit Klick oder E.',touch:'Laufen mit dem Steuerkreuz. Fackel schnappen mit „Schlag“.',
    where(ctx,i){const q=ctx.isBot(i)?ctx.s.p&&ctx.s.p[i]:ctx.pos(i);if(!q||PT.phase!=='play'||ctx.s.o===i)return q;const me=ctx.me>=0?ctx.pos(ctx.me):null;return me&&hyp(me.x-q.x,me.z-q.z)<(ctx.s.o===ctx.me?SF.seeT-1:SF.seeN-.5)?q:null;},
    startPos(ctx,i){const q=[[54,16],[74,16],[54,32],[74,32]][i%4];return{x:q[0],z:q[1],yaw:facing(q[0],q[1],FC.x,FC.z)};},
    start(ctx){const n=ctx.pl.length;ctx.s.p=ctx.pl.map((p,i)=>{const q=this.startPos(ctx,i);return{x:q.x,z:q.z,yaw:0,w:0};});ctx.s.o=-1;ctx.s.f={x:FC.x,z:FC.z};ctx.s.g=[];for(let k=0;k<SF.gems;k++)ctx.s.g.push(sfSpot());
      ctx.s.st=new Array(n).fill(0);ctx.s.z=[{x:60,z:16},{x:68,z:32}].slice(0,SF.zn).map(q=>({x:q.x,z:q.z,yaw:0,w:0}));ctx.s.hd=new Array(n).fill(0);
      ctx.H={safe:0,cd:new Array(n).fill(0),iv:new Array(n).fill(3),zt:ctx.s.z.map(()=>({x:64,z:24,tt:0}))};ctx.B=ctx.pl.map(()=>({r:rnd(.2,.6),tx:64,tz:24,tt:0}));},
    grab(ctx,i,pos){const s=ctx.s,H=ctx.H;if(s.o===i||s.st[i]>0||H.cd[i]>0||!pos)return false;H.cd[i]=.5;const o=s.o,q=o>=0?ctx.pos(o):s.f;if(!q||hyp(q.x-pos.x,q.z-pos.z)>SF.reach){ctx.fx({k:'miss',i});return false;}
      if(o>=0){if(H.safe>0)return false;const l=hyp(q.x-pos.x,q.z-pos.z)||1;if(!ctx.isBot(o))ctx.fx({k:'kick',i:o,vx:(q.x-pos.x)/l*7,vz:(q.z-pos.z)/l*7});}
      s.o=i;H.safe=SF.safe;ctx.fx({k:'got',i,o,x:q.x,z:q.z});return true;},
    input(ctx,i,a,v,pos){if(a==='a')this.grab(ctx,i,pos);},
    update(ctx,dt){const s=ctx.s,H=ctx.H,A=SF.area;if(H.safe>0)H.safe-=dt;
      const lt=s.o>=0?ctx.pos(s.o):s.f;
      /* Schatten-Zombies: jagen den nächsten ohne Fackel, fliehen vor dem Licht */
      s.z.forEach((z,j)=>{let tx,tz;const dl=lt?hyp(lt.x-z.x,lt.z-z.z):99;if(dl<4.6){tx=z.x+(z.x-lt.x)*2;tz=z.z+(z.z-lt.z)*2;}
        else{let bd=9,b=null;for(let i=0;i<ctx.pl.length;i++){if(i===s.o||H.iv[i]>0)continue;const q=ctx.pos(i);if(!q)continue;const d=hyp(q.x-z.x,q.z-z.z);if(d<bd){bd=d;b=q;}}
          if(b){tx=b.x;tz=b.z;}else{const w=H.zt[j];w.tt-=dt;if(w.tt<=0){w.tt=rnd(2,4);const q=sfSpot();w.x=q[0];w.z=q[1];}tx=w.x;tz=w.z;}}
        PT.moveTo(z,tx,tz,SF.zsp*(dl<4.6?1.7:1),dt);for(const b of SFW)PT.pushOut(z,b,.4);z.x=clamp(z.x,A.x0+.4,A.x1-.4);z.z=clamp(z.z,A.z0+.4,A.z1-.4);});
      ctx.pl.forEach((p,i)=>{const bot=ctx.isBot(i);H.cd[i]=Math.max(0,H.cd[i]-dt);if(H.iv[i]>0)H.iv[i]-=dt;if(s.st[i]>0)s.st[i]=Math.max(0,+(s.st[i]-dt).toFixed(2));
        if(bot&&s.st[i]<=0){const b=s.p[i],B=ctx.B[i],sk=ctx.skill(i);
          if(s.o===i){B.tt-=dt;if(B.tt<=0){B.tt=.35+.6*(1-sk);let bs=-1e9;for(let k=0;k<9;k++){const q=k<SF.gems&&s.g[k]?s.g[k]:sfSpot();let v=-hyp(q[0]-b.x,q[1]-b.z)*.35+(k<SF.gems?3:0)+rnd(0,6)*(1-sk);
                for(let j=0;j<ctx.pl.length;j++){if(j===i)continue;const e=ctx.pos(j);if(!e)continue;const mx=b.x+(q[0]-b.x)*.35,mz=b.z+(q[1]-b.z)*.35;v+=Math.min(5,hyp(e.x-mx,e.z-mz))*1.2;}
                if(v>bs){bs=v;B.tx=q[0];B.tz=q[1];}}}
            PT.moveTo(b,B.tx,B.tz,(2.9+1.2*sk)*SF.slow,dt);}
          else{const q=s.o>=0?ctx.pos(s.o):s.f;if(q){const d=hyp(q.x-b.x,q.z-b.z);PT.moveTo(b,q.x,q.z,2.7+1.2*sk,dt);if(d<SF.reach-.3){B.r-=dt;if(B.r<=0){B.r=rnd(.4,1.1)*(1.5-sk);this.grab(ctx,i,b);}}}}
          for(const w of SFW)PT.pushOut(b,w,.45);b.x=clamp(b.x,A.x0+.4,A.x1-.4);b.z=clamp(b.z,A.z0+.4,A.z1-.4);}
        const q=bot?s.p[i]:ctx.pos(i);if(!q)return;
        if(s.o<0&&hyp(s.f.x-q.x,s.f.z-q.z)<1)this.grab(ctx,i,q);
        if(s.o===i)s.hd[i]=+(s.hd[i]+dt).toFixed(3);
        for(let k=0;k<s.g.length;k++)if(hyp(s.g[k][0]-q.x,s.g[k][1]-q.z)<SF.gemR){ctx.fx({k:'gem',i,x:s.g[k][0],z:s.g[k][1]});s.g[k]=sfSpot();H.gm=H.gm||[];H.gm[i]=(H.gm[i]||0)+1;}
        if(s.o!==i&&H.iv[i]<=0&&s.st[i]<=0)for(const z of s.z)if(hyp(z.x-q.x,z.z-q.z)<.95){s.st[i]=SF.scare;H.iv[i]=SF.scare+2.2;ctx.fx({k:'boo',i,x:q.x,z:q.z});break;}
        s.sc[i]=Math.floor(s.hd[i])+SF.gem*((H.gm&&H.gm[i])||0);});},
    enter(){},leave(){if(dark)dark.hidden=true;P.pose=null;},
    local(ctx){const s=ctx.s,me=ctx.me;if(!s.g)return;const D=G.MOD;D.fog[0]=30;D.fog[1]=90;const li=[.62,.6,.85];for(let j=0;j<3;j++){D.light[j]=li[j];D.sky[j]=.05;}
      if(me<0)return;if(!PT.auto){for(const w of SFW)PT.pushOut(P,w,.42);if(s.o===me)D.pSpeed*=SF.slow;}
      P.pose=s.st[me]>0?DIZZY:s.o===me?{ra:-2.6}:null;remotePose(ctx,i=>s.st[i]>0?DIZZY:s.o===i?{ra:-2.6}:null);
      ctx.ui('<div class="ptSmall'+(s.st[me]>0?' bad':'')+'">'+(s.st[me]>0?'Buh! Ein Schatten-Zombie!':s.o===me?'<b style="color:#ffd24a">Du hast die Fackel!</b> Lauf weg!':s.o<0?'Hol dir die Fackel in der Mitte!':'<b>'+G.esc(ctx.pl[s.o].name)+'</b> hat die Fackel. Schnapp sie dir!')+'</div>');},
    onEv(ctx,ev){const me=ev.i===ctx.me;
      if(ev.k==='got'){G.puff(ev.x,1.6,ev.z,[1,.7,.2],14);G.beep(me?880:440,.14,'triangle',.05);if(me)G.floatText(ev.x,2.6,ev.z,'Fackel!','gain');else if(ev.o===ctx.me&&ev.o>=0)G.toast('Deine Fackel ist weg! Hol sie dir zurück.');}
      else if(ev.k==='gem'){G.puff(ev.x,1,ev.z,[.4,.9,1],10);if(me){G.beep(1180,.09,'triangle',.05);G.floatText(ev.x,1.8,ev.z,'+'+SF.gem,'gain');}}
      else if(ev.k==='boo'){G.puff(ev.x,1.3,ev.z,[.3,.2,.45],16);if(me){G.beep(150,.35,'sawtooth',.05,-60);if(!PT.auto)P.root=Math.max(P.root||0,SF.scare);}}
      else if(ev.k==='miss'&&me)G.beep(190,.05,'triangle',.02);},
    render(ctx,m,mt){const s=ctx.s;drawDark(ctx);if(!s.g)return;const t=G.time,A=SF.area;
      for(let x=A.x0;x<A.x1;x+=3)for(let z=A.z0;z<A.z1;z+=2.5)m.box(null,x,.03,z,Math.min(A.x1,x+3),.05,Math.min(A.z1,z+2.5),((x-A.x0)/3+(z-A.z0)/2.5)&1?[.42,.4,.5]:[.36,.34,.45]);
      for(const b of SFW){m.box(null,b.x0,0,b.z0,b.x1,1.5,b.z1,[.5,.47,.55]);m.box(null,b.x0-.08,1.5,b.z0-.08,b.x1+.08,1.68,b.z1+.08,[.62,.58,.68]);}
      for(const g of s.g){const y=.6+Math.sin(t*3+g[0])*.12,b=M.mul(M.tr(g[0],y,g[1]),M.ry(t*2));m.box(b,-.2,-.2,-.2,.2,.2,.2,[.35,1.2,1.5]);m.box(b,-.12,.2,-.12,.12,.36,.12,[.6,1.4,1.6]);m.box(b,-.12,-.36,-.12,.12,-.2,.12,[.3,.9,1.2]);}
      const torch=(x,y,z)=>{m.box(null,x-.06,y,z-.06,x+.06,y+.7,z+.06,[.5,.32,.16]);const f=Math.sin(t*19)*.05;m.box(null,x-.16,y+.66,z-.16,x+.16,y+1+f,z+.16,[1.9,1,.25]);m.box(null,x-.09,y+.95,z-.09,x+.09,y+1.25+f,z+.09,[2,1.6,.5]);};
      if(s.o<0)torch(s.f.x,.05,s.f.z);
      for(const z of s.z){PT.drawZ(m,z.x,0,z.z,z.yaw,{walk:z.w,la:-1.6,ra:-1.6,col:{leg:[.1,.08,.16],arm:[.16,.12,.26],body:[.13,.1,.2],head:[.18,.14,.28]}});const b=M.mul(M.tr(z.x,0,z.z),M.ry(z.yaw));for(const q of[-.12,.12])m.box(b,q-.05,1.76,.27,q+.05,1.85,.31,[2,.3,.2]);}
      ctx.pl.forEach((p,i)=>{const bot=ctx.isBot(i),q=bot?s.p[i]:ctx.pos(i);if(!q)return;if(bot)PT.drawBot(m,i,q.x,0,q.z,q.yaw,s.st[i]>0?DIZZY:{walk:q.w,ra:s.o===i?-2.6:undefined});
        if(s.o===i){const yw=bot?q.yaw:PI-(q.yaw||0),sx=Math.cos(yw)*.42,sz=-Math.sin(yw)*.42;torch(q.x+sx,(q.y||0)+1.75,q.z+sz);if(mt)mt.box(null,q.x-2,.05,q.z-2,q.x+2,.07,q.z+2,[1.4,.9,.3],.2);}});},
    reward(ctx,res,me){if(ctx.s.hd[me]>=20){data().fackel=(data().fackel||0)+1;give('pty_fackel');}}
  });

  /* ============================================================
     50  Zombie-Friseur: schneide die Frisur vom Bild so genau wie möglich nach.
     Das Bild ist nur kurz zu sehen. Haare wachsen nicht nach! „Spicken“ zeigt das Bild noch einmal und kostet 2 Punkte.
     Jedes Gerät schneidet selbst und schickt den Stand, der Gastgeber bewertet am Ende jeder Runde.
     ============================================================ */
  const FR={rounds:4,len:18,show:4.5,rate:3,cols:7,rows:5,peek:1.6,peekPay:2,colPt:3,perfect:3};
  FR.T=FR.rounds*FR.len;FR.cut=FR.len-FR.rate;
  const FRC=['#e8489a','#4fc04a','#3f8fe0','#ff8a2d'],FRN=['Pink','Grün','Blau','Orange'],FRB='#7a4a22',FRG=FRC.map(c=>G.hex(c)),FRBG=G.hex(FRB);
  const FRX=[57.5,62,66.5,71],FRZ=15.4;
  const FRS=[[0,0,2,5,2,0,0],[5,4,3,2,3,4,5],[1,2,3,4,3,2,1],[5,1,5,1,5,1,5],[0,1,2,3,4,5,5],[5,3,1,0,1,3,5],[3,3,0,0,0,3,3],[4,1,1,5,1,1,4],[5,5,1,1,1,2,2],[2,5,2,0,2,5,2]];
  const frPts=(h,c,r)=>{let v=0;for(let k=0;k<FR.cols;k++){const d=Math.abs(h[k]-r.h[k]);v+=d===0?2:d===1?1:0;}const full=v===FR.cols*2&&c===r.c;return v+(c===r.c?FR.colPt:0)+(full?FR.perfect:0);};
  const frHair=(h,c)=>h.map(v=>'<i style="height:'+(v/FR.rows*100)+'%;background:'+c+'"></i>').join('');
  let FL=null;
  PT.add({id:'friseur',nr:50,name:'Zombie-Friseur',col:'#e8489a',ui:true,time:FR.T,drawBots:true,
    get spots(){return FRX.map(x=>({x:x-1.25,z:FRZ+.3,yaw:PI}));},
    cam(){return G.touch?{x:64,y:2.4,z:25,yaw:0,pitch:-.27}:{x:64,y:3.1,z:26,yaw:0,pitch:-.2};},
    goal:'Merk dir das Bild und schneide die Frisur genau so nach.',
    short:'Frisur vom Bild nachschneiden',desc:'Ein Zombie sitzt auf deinem Stuhl. Du siehst kurz ein Bild mit seiner Wunsch-Frisur. Merk sie dir gut! Dann schneide jede Strähne auf die richtige Länge und such die richtige Farbe aus. Vorsicht: Abgeschnittene Haare wachsen nicht nach! Mit „Spicken“ siehst du das Bild nochmal, das kostet 2 Punkte. Es gibt 4 Zombies.',
    pc:'Mit der Maus auf die Haare zeigen und klicken zum Schneiden. Farben mit 1 bis 4.',touch:'Finger auf die Haare legen, zur richtigen Höhe schieben und loslassen: Schnipp!',
    keys:{Digit1:'col:0',Digit2:'col:1',Digit3:'col:2',Digit4:'col:3',KeyA:'mv:-1,0',ArrowLeft:'mv:-1,0',KeyD:'mv:1,0',ArrowRight:'mv:1,0',KeyW:'mv:0,1',ArrowUp:'mv:0,1',KeyS:'mv:0,-1',ArrowDown:'mv:0,-1',Space:'snip',KeyR:'peek'},
    start(ctx){const L=FRS.slice().sort(()=>Math.random()-.5);ctx.st.r=[];for(let k=0;k<FR.rounds;k++){const h=(Math.random()<.5?L[k].slice().reverse():L[k].slice());const q=Math.floor(Math.random()*FR.cols);h[q]=clamp(h[q]+pick([-1,1]),0,FR.rows);ctx.st.r.push({h,c:Math.floor(Math.random()*4)});}
      const n=ctx.pl.length;ctx.s.h=ctx.pl.map(()=>new Array(FR.cols).fill(FR.rows));ctx.s.c=new Array(n).fill(-1);ctx.s.rp=new Array(n).fill(0);ctx.s.pf=new Array(n).fill(0);
      ctx.H={r:0,done:false,pk:new Array(n).fill(0)};ctx.B=ctx.pl.map(()=>this.plan(ctx,0,0));},
    plan(ctx,i,r){const w=ctx.st.r[r],sk=ctx.skill(i);return{t:FR.show+rnd(.3,1.2),q:[0,1,2,3,4,5,6].sort(()=>Math.random()-.5),h:w.h.map(v=>{const u=Math.random();return clamp(v+(u<.14+.5*(1-sk)?pick([-1,1]):u<.2+.66*(1-sk)?pick([-2,2]):0),0,FR.rows);}),c:Math.random()<.5+.48*sk?w.c:Math.floor(Math.random()*4)};},
    rd:t=>Math.min(FR.rounds-1,Math.floor(t/FR.len)),
    enter(ctx){FL={r:-1,h:[],c:-1,col:3,lv:3,on:false,pk:-9,pn:0};const self=this,el=ctx.el;
      const at=e=>{const p=el&&el.querySelector('.frPad');if(!p||!FL)return false;const r=p.getBoundingClientRect();FL.col=clamp(Math.floor((e.clientX-r.left)/r.width*FR.cols),0,FR.cols-1);FL.lv=clamp(Math.round((1-(e.clientY-r.top)/r.height)*FR.rows),0,FR.rows);return true;};
      const pd=e=>{if(e.target.closest&&e.target.closest('.frPad')){e.preventDefault();at(e);FL.on=true;FL.show=true;}},mv=e=>{if(!FL||PT.ctx!==ctx)return;if(FL.on||(e.target.closest&&e.target.closest('.frPad'))){at(e);FL.show=true;}else if(e.pointerType==='mouse')FL.show=false;},
        up=()=>{if(FL&&FL.on){FL.on=false;self.snip(ctx);if(G.touch)FL.show=false;}},ca=()=>{if(FL)FL.on=false;};
      if(el)el.addEventListener('pointerdown',pd);window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',ca);
      ctx._off=()=>{if(el)el.removeEventListener('pointerdown',pd);window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',ca);};},
    leave(ctx){if(ctx._off)ctx._off();ctx._off=null;FL=null;P.pose=null;},
    can(ctx){if(!FL||ctx.me<0||PT.auto||PT.ctx!==ctx||PT.phase!=='play')return false;const u=ctx.t-this.rd(ctx.t)*FR.len;return u>=FR.show&&u<FR.cut&&FL.r===this.rd(ctx.t);},
    send(ctx){ctx.act('c',[FL.r,FL.h.slice(),FL.c,FL.pn]);},
    snip(ctx){if(!this.can(ctx))return;const k=FL.col;if(FL.lv>=FL.h[k]){if(FL.lv>FL.h[k])G.toast('Haare wachsen nicht nach!');return;}FL.h[k]=FL.lv;FL.sn=.3;G.noise(.07,.09,4200);G.beep(1500,.03,'square',.02);this.send(ctx);},
    localAct(ctx,a,v){if(!/^(col|mv|snip|peek)$/.test(a))return false;if(!this.can(ctx))return true;
      if(a==='col'){FL.c=+v|0;G.noise(.15,.05,2500);this.send(ctx);}
      else if(a==='mv'){const q=String(v).split(',');FL.show=true;FL.col=clamp(FL.col+(+q[0]),0,FR.cols-1);FL.lv=clamp(FL.lv+(+q[1]),0,FR.rows);G.beep(440,.03,'triangle',.02);}
      else if(a==='snip')this.snip(ctx);
      else if(ctx.t-FL.pk>FR.peek){FL.pk=ctx.t;FL.pn++;G.beep(620,.08,'triangle',.03);this.send(ctx);}
      return true;},
    input(ctx,i,a,v){if(a!=='c'||!Array.isArray(v)||!Array.isArray(v[1]))return;const s=ctx.s,H=ctx.H;if((+v[0]|0)!==H.r||H.done)return;s.h[i]=s.h[i].map((o,k)=>clamp(Math.min(o,+v[1][k]|0),0,FR.rows));const c=+v[2];s.c[i]=c>=0&&c<4?c|0:-1;H.pk[i]=clamp(+v[3]|0,0,9);},
    update(ctx,dt){const s=ctx.s,H=ctx.H,r=this.rd(ctx.t),u=ctx.t-r*FR.len;
      if(r!==H.r){H.r=r;H.done=false;H.pk.fill(0);s.h=ctx.pl.map(()=>new Array(FR.cols).fill(FR.rows));s.c.fill(-1);ctx.B=ctx.pl.map((p,i)=>this.plan(ctx,i,r));}
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i)||u<FR.show||u>=FR.cut)return;const B=ctx.B[i];B.t-=0;if(u<B.t)return;B.t=u+(FR.cut-FR.show)/9*rnd(.7,1.15);if(B.q.length){const k=B.q.pop();s.h[i][k]=B.h[k];}else s.c[i]=B.c;});
      if(u>=FR.cut&&!H.done){H.done=true;const w=ctx.st.r[r];ctx.pl.forEach((p,i)=>{const v=Math.max(0,frPts(s.h[i],s.c[i],w)-FR.peekPay*H.pk[i]);s.rp[i]=v;s.sc[i]+=v;if(frPts(s.h[i],s.c[i],w)>=FR.cols*2+FR.colPt+FR.perfect){s.pf[i]++;}ctx.fx({k:'rate',i,v});});}},
    local(ctx,dt){const s=ctx.s;if(!s.h||!FL)return;const me=ctx.me,r=this.rd(ctx.t),u=ctx.t-r*FR.len,w=ctx.st.r[r];
      if(FL.r!==r){FL.r=r;FL.h=new Array(FR.cols).fill(FR.rows);FL.c=-1;FL.pn=0;FL.pk=-9;FL.on=false;}
      if(FL.sn>0)FL.sn-=dt;remotePose(ctx,()=>({la:-1.5,ra:-1.7}));if(me<0){ctx.ui('');return;}
      P.pose={la:-1.4,ra:-1.6+(FL.sn>0?Math.sin(G.time*40)*.3:0)};
      const h=PT.auto?s.h[me]:FL.h,c=PT.auto?s.c[me]:FL.c,see=u<FR.show||u>=FR.cut||ctx.t-FL.pk<FR.peek,cut=u>=FR.show&&u<FR.cut;
      const msg=u<FR.show?'Merk dir das Bild! Noch <b>'+Math.ceil(FR.show-u)+' s</b>':cut?'Schneiden und färben! Noch <b>'+Math.ceil(FR.cut-u)+' s</b>':'<b class="ok">'+(s.rp[me]>=FR.cols*2+FR.colPt+FR.perfect?'Perfekt! ':'')+'+'+s.rp[me]+' Punkte</b>';
      const face='<div class="fc"><b></b><b></b><u></u></div>';
      panel(ctx,'<div class="ptP2 ptFr"><div class="mi" data-k="i"></div><div class="rw"><div class="bx"><small>Bild</small><div class="hr" data-k="w"></div>'+face+'</div><div class="bx"><small>Dein Zombie</small><div class="hr frPad"><div class="in" data-k="h"></div><em></em></div>'+face+'</div><div class="cs">'+
        FRC.map((q,k)=>'<button type="button" data-pa="col:'+k+'" style="background:'+q+'!important" aria-label="'+FRN[k]+'">'+(k+1)+'</button>').join('')+'<button type="button" class="pk" data-pa="peek">Spicken<br>−'+FR.peekPay+'</button></div></div></div>',
        {i:'Zombie <b>'+(r+1)+'</b> von '+FR.rounds+' · '+msg,w:see?frHair(w.h,FRC[w.c]):'<span>?</span>',h:frHair(h,c>=0?FRC[c]:FRB)});
      const el=ctx.el,e=el&&el.querySelector('.frPad em');if(e){const on=cut&&(FL.show||FL.on);e.hidden=!on;if(on){e.style.left=(FL.col/FR.cols*100)+'%';e.style.width=(100/FR.cols)+'%';e.style.bottom=(FL.lv/FR.rows*100)+'%';}}
      if(el&&FL.sig!==c+'|'+cut){FL.sig=c+'|'+cut;el.querySelectorAll('.cs button').forEach((b,k)=>{b.classList.toggle('on',k===c);b.disabled=!cut;});}},
    onEv(ctx,ev){if(ev.k==='rate'){const me=ev.i===ctx.me;G.floatText(FRX[ev.i%4],3.6,FRZ,'+'+ev.v,'gain');if(me)G.beep(ev.v>=16?988:660,.2,'triangle',.05);}},
    render(ctx,m){const s=ctx.s;if(!s.h)return;const gt=G.time,r=this.rd(ctx.t),u=ctx.t-r*FR.len;
      ctx.pl.forEach((p,i)=>{const x=FRX[i%4],z=FRZ,mine=i===ctx.me&&FL&&!PT.auto&&FL.r===r,h=mine?FL.h:s.h[i],c=mine?FL.c:s.c[i],S=1.35,y=.2,cc=c>=0?FRG[c]:FRBG;
        m.box(null,x-.6,0,z-.6,x+.6,.2,z+.6,PRGB[i%4]);m.box(null,x-.55,.2,z-.75,x+.55,2,z-.6,[.3,.2,.3]);
        const jy=u>=FR.cut&&s.rp[i]>=12?Math.abs(Math.sin(gt*6))*.2:0;const nh=G.biped.noHat;G.biped.noHat=true;PT.drawZ(m,x,y+jy,z,0,{s:S,la:-.2,ra:-.2});G.biped.noHat=nh;m.box(null,x-.5,y+jy+.7,z-.4,x+.5,y+jy+1.95,z+.4,[.93,.93,.96]);
        const top=y+jy+2.02*S,w=.82/FR.cols;for(let k=0;k<FR.cols;k++){if(h[k]>0)m.box(null,x-.41+k*w+.008,top-.06,z-.32,x-.41+(k+1)*w-.008,top+h[k]*.17,z+.32,k%2?cc:[cc[0]*.88,cc[1]*.88,cc[2]*.88]);}
        if(ctx.isBot(i))PT.drawBot(m,i,x-1.25,0,z+.3,PI/2,{la:-1.5+Math.sin(gt*9+i)*.25,ra:-1.7-Math.sin(gt*9+i)*.25});});},
    reward(ctx,res,me){if(ctx.s.pf[me]>0){data().frisur=(data().frisur||0)+1;give('pty_frisur');}}
  });

  /* ============================================================
     51  Eis-Scholle: die Scholle schmilzt Stück für Stück und kippt dahin, wo viel Gewicht steht.
     Auf der schiefen Scholle rutscht man. „Festkrallen“ hält kurz fest. Wer zuletzt draufsteht, gewinnt.
     Welches Stück wann schmilzt, steht in ctx.st (für alle gleich). Der Gastgeber rechnet das Kippen.
     ============================================================ */
  const ES={T:62,R:7.8,c:1.5,N:12,base:1.35,first:5,last:56,warn:2.2,k:.013,cap:.2,rate:1.5,slide:14,claw:1.3,clawCd:3.5,zEvery:9,zStay:5,zW:2.6,wave:30,waveA:.17,waveS:1.5};
  const esIdx=(x,z)=>{const i=Math.floor((x-FC.x)/ES.c)+ES.N/2,j=Math.floor((z-FC.z)/ES.c)+ES.N/2;return i<0||j<0||i>=ES.N||j>=ES.N?-1:j*ES.N+i;};
  const esMid=k=>({x:(k%ES.N-ES.N/2+.5)*ES.c,z:(Math.floor(k/ES.N)-ES.N/2+.5)*ES.c});
  const esLeft=(ctx,x,z)=>{const k=esIdx(x,z),g=ctx.st.g;return k<0||!g||!g[k]?-1:g[k]-ctx.t;};   // Sekunden, bis das Stück weg ist
  const esH=(ctx,x,z)=>ES.base+(ctx.s.l?ctx.s.l.x*(x-FC.x)+ctx.s.l.z*(z-FC.z):0);
  if(G.GROUNDX)G.GROUNDX.push((x,z)=>{const c=PT.ctx;if(!c||c.id!=='scholle'||!PT.onIsle()||PT.phase==='res')return -99;return esLeft(c,x,z)>0?esH(c,x,z):-99;});
  const ES_BENCH=i=>({x:52.5+i*1.6,z:35.2});
  let EL=null;
  PT.add({id:'scholle',nr:51,name:'Eis-Scholle',col:'#9fdcff',time:ES.T,actName:'Festkrallen',
    sight:{mode:'top',pitch:.9,bounds:{x0:FC.x-9,z0:FC.z-8.6,x1:FC.x+9,z1:FC.z+9}},
    goal:'Bleib auf der Scholle. Sie schmilzt und kippt!',
    short:'Schmelzende, kippende Scholle: wer bleibt oben?',desc:'Ihr steht alle auf einer Eisscholle. Sie schmilzt Stück für Stück: Dunkle, wackelnde Stücke sind gleich weg! Und sie kippt dahin, wo viele stehen, dann rutscht ihr. Verteilt euch gut! Mit „Festkrallen“ hältst du dich kurz fest. Manchmal springt ein dicker Zombie auf die Scholle. Wer zuletzt draufsteht, gewinnt.',
    pc:'Laufen mit W A S D, springen mit der Leertaste. Festkrallen mit Klick oder E.',touch:'Laufen mit dem Steuerkreuz, „Sprung“ zum Springen. Festkrallen mit „Schlag“.',
    fmt:v=>v>=10?'bis zum Schluss':v===0?'als Erster im Wasser':'länger als '+v,chip(v,i,ctx){return ctx&&ctx.s.out&&ctx.s.out[i]?'nass':'dabei';},
    startPos(ctx,i){const a=i*PI/2+PI/4,x=FC.x+Math.sin(a)*4,z=FC.z+Math.cos(a)*4;return{x,z,y:ES.base,yaw:facing(x,z,FC.x,FC.z)};},
    start(ctx){const L=[],g=new Array(ES.N*ES.N).fill(0);for(let k=0;k<ES.N*ES.N;k++){const q=esMid(k),d=hyp(q.x,q.z);if(d<ES.R)L.push([k,d+rnd(-1.7,1.7)]);}
      L.sort((a,b)=>b[1]-a[1]);L.forEach((q,n)=>{const u=n/(L.length-1);g[q[0]]=n===L.length-1?ES.T+9:+(ES.first+(ES.last-ES.first)*Math.pow(u,.85)).toFixed(1);});ctx.st.g=g;
      const n=ctx.pl.length;ctx.s.p=ctx.pl.map((p,i)=>{const q=this.startPos(ctx,i);return{x:q.x,z:q.z,y:ES.base,yaw:zyaw(q.x,q.z,FC.x,FC.z),w:0};});ctx.s.l={x:0,z:0};ctx.s.out=new Array(n).fill(0);ctx.s.ord=[];ctx.s.cl=new Array(n).fill(-9);ctx.s.z=null;
      ctx.H={zt:8,off:new Array(n).fill(0),n:L.length};ctx.B=ctx.pl.map(()=>({tt:0,tx:FC.x,tz:FC.z}));},
    enter(){EL={x:0};},leave(){EL=null;P.pose=null;},
    left:(ctx,x,z)=>esLeft(ctx,x,z),
    claw(ctx,i){const s=ctx.s;if(s.out[i]||ctx.t-s.cl[i]<ES.clawCd)return false;s.cl[i]=+ctx.t.toFixed(2);ctx.fx({k:'claw',i});return true;},
    input(ctx,i,a){if(a==='a')this.claw(ctx,i);},
    update(ctx,dt){const s=ctx.s,H=ctx.H,t=ctx.t,g=ctx.st.g;
      /* dicker Zombie */
      if(!s.z){if(t>H.zt&&t<ES.T-12){const L=[];for(let k=0;k<g.length;k++)if(g[k]-t>ES.zStay+1){const q=esMid(k);L.push([q,hyp(q.x,q.z)]);}if(L.length>5){L.sort((a,b)=>b[1]-a[1]);const q=pick(L.slice(0,Math.ceil(L.length*.3)))[0];s.z={x:+(FC.x+q.x).toFixed(2),z:+(FC.z+q.z).toFixed(2),e:+(t+ES.zStay).toFixed(2)};ctx.fx({k:'fat',x:s.z.x,z:s.z.z});}H.zt=t+ES.zEvery;}}
      else if(t>s.z.e){s.z=null;H.zt=t+ES.zEvery-ES.zStay;}
      /* Gewicht -> Kippen */
      let wx=0,wz=0;for(let i=0;i<ctx.pl.length;i++){if(s.out[i])continue;const q=ctx.pos(i);if(!q)continue;wx+=q.x-FC.x;wz+=q.z-FC.z;}if(s.z){wx+=(s.z.x-FC.x)*ES.zW;wz+=(s.z.z-FC.z)*ES.zW;}
      let gx=-wx*ES.k*(1+t/ES.T*.6),gz=-wz*ES.k*(1+t/ES.T*.6);if(t>ES.wave){const w=ES.waveA*(t-ES.wave)/(ES.T-ES.wave);gx+=Math.sin(t*ES.waveS)*w;gz+=Math.cos(t*ES.waveS*.73)*w;if(!H.wv){H.wv=1;ctx.fx({k:'wave'});}}
      const l=hyp(gx,gz);if(l>ES.cap){gx*=ES.cap/l;gz*=ES.cap/l;}const e=Math.min(1,dt*ES.rate);s.l.x=+(s.l.x+(gx-s.l.x)*e).toFixed(4);s.l.z=+(s.l.z+(gz-s.l.z)*e).toFixed(4);
      ctx.pl.forEach((p,i)=>{if(s.out[i])return;
        if(ctx.isBot(i)){const b=s.p[i],B=ctx.B[i],sk=ctx.skill(i);B.tt-=dt;
          if(B.tt<=0||esLeft(ctx,B.tx,B.tz)<1){B.tt=rnd(.3,.7)+.8*(1-sk);let bs=-1e9;for(let k=0;k<g.length;k++){const rem=g[k]-t;if(rem<=.6)continue;const q=esMid(k),x=FC.x+q.x,z=FC.z+q.z,d=hyp(x-b.x,z-b.z);if(d>6)continue;
              const v=Math.min(rem,5+9*sk)*1-d*.8+(q.x*s.l.x+q.z*s.l.z)*6*sk-hyp(q.x,q.z)*.12+rnd(0,7)*(1-sk);if(v>bs){bs=v;B.tx=x;B.tz=z;}}}
          const cl=t-s.cl[i]<ES.claw;if(!cl){PT.moveTo(b,B.tx,B.tz,2.4+1.3*sk,dt);b.x-=s.l.x*ES.slide*dt;b.z-=s.l.z*ES.slide*dt;
            if(hyp(s.l.x,s.l.z)>.11&&esLeft(ctx,b.x-s.l.x*9,b.z-s.l.z*9)<=0&&esLeft(ctx,b.x,b.z)>2&&Math.random()<sk*.12)this.claw(ctx,i);}
          const on=esLeft(ctx,b.x,b.z)>0;b.y=on?+esH(ctx,b.x,b.z).toFixed(2):Math.max(0,b.y-4*dt);H.off[i]=on?0:H.off[i]+dt;if(H.off[i]>.22)this.fall(ctx,i,b);}
        else{const q=ctx.pos(i);if(q&&t>.5&&q.y<.45&&esLeft(ctx,q.x,q.z)<=0)this.fall(ctx,i,q);}});
      /* Bots schieben sich nicht ineinander */
      for(let i=0;i<ctx.pl.length;i++)for(let k=0;k<ctx.pl.length;k++){if(i===k||!ctx.isBot(i)||s.out[i]||s.out[k])continue;const a=s.p[i],q=ctx.pos(k);if(!q)continue;const d=hyp(a.x-q.x,a.z-q.z);if(d<.8&&d>1e-3){a.x+=(a.x-q.x)/d*(.8-d)*.5;a.z+=(a.z-q.z)/d*(.8-d)*.5;}}
      if(s.out.filter(v=>!v).length<=1)ctx.finish();},
    fall(ctx,i,q){const s=ctx.s,b=ES_BENCH(i);s.out[i]=1;s.ord.push(i);ctx.fx({k:'out',i,x:q.x,z:q.z});if(ctx.isBot(i)){Object.assign(s.p[i],{x:b.x,z:b.z,y:0,yaw:PI,w:0});}else ctx.fx({k:'tp',i,x:b.x,z:b.z,y:0,yaw:0});},
    end(ctx){const s=ctx.s;return ctx.pl.map((p,i)=>s.out[i]?s.ord.indexOf(i):10);},
    local(ctx,dt){const s=ctx.s,me=ctx.me,t=ctx.t;if(!s.l)return;remotePose(ctx,i=>t-s.cl[i]<ES.claw?{la:-.4,ra:-.4,dy:-.4}:null);if(me<0)return;
      const cl=t-s.cl[me]<ES.claw,out=s.out[me];
      if(!PT.auto&&!out){if(cl)P.root=Math.max(P.root||0,.12);else if(P.ground&&esLeft(ctx,P.x,P.z)>0){P.x-=s.l.x*ES.slide*dt;P.z-=s.l.z*ES.slide*dt;const h=esH(ctx,P.x,P.z);if(P.vy<=0&&P.y>h&&P.y<h+.35)P.y=h;}}
      if(!PT.auto&&out&&P.z<33.6)P.z=33.6;
      P.pose=cl&&!out?{la:-.4,ra:-.4,dy:-.4}:null;
      const rem=esLeft(ctx,P.x,P.z),tilt=hyp(s.l.x,s.l.z),cd=ES.clawCd-(t-s.cl[me]);
      ctx.ui('<div class="ptSmall'+(!out&&rem<ES.warn?' bad':'')+'">'+(out?'Du bist nass! Schau den anderen zu.':rem<ES.warn?'<b>Dein Stück schmilzt! Lauf weg!</b>':tilt>.1?'Die Scholle kippt! <b>Lauf nach oben!</b>'+(cd<=0?' Oder festkrallen.':''):'Verteilt euch gut!'+(cd>0?' · Krallen in '+Math.ceil(cd)+' s':''))+'</div>');},
    onEv(ctx,ev){const me=ev.i===ctx.me;
      if(ev.k==='out'){G.puff(ev.x,.6,ev.z,[.5,.8,1],24);G.noise(.4,me?.18:.1,700);G.toast(me?'Platsch! Das war kalt.':ctx.pl[ev.i].name+' ist ins Wasser gefallen!');}
      else if(ev.k==='fat'){G.banner('Dicker Zombie!');G.noise(.5,.14,200);G.puff(ev.x,ES.base+.4,ev.z,[.9,.97,1],20);}
      else if(ev.k==='wave'){G.banner('Achtung, Wellen!');G.noise(.7,.1,400);}
      else if(ev.k==='claw'&&me)G.beep(300,.1,'square',.03);},
    render(ctx,m,mt){const s=ctx.s,g=ctx.st.g;if(!s.l||!g)return;const t=ctx.t,gt=G.time;
      m.box(null,FIELD.x0+1,.03,FIELD.z0+.4,FIELD.x1-1,.12,33.4,[.16,.42,.68]);
      for(let k=0;k<16;k++){const x=FIELD.x0+2+((k*6.1+gt*.5)%23),z=FIELD.z0+1.5+(k*3.7)%19;m.box(null,x,.12,z,x+1,.15,z+.12,[.4,.66,.88]);}
      const b=[1,s.l.x,0,0,0,1,0,0,0,s.l.z,1,0,FC.x,ES.base,FC.z,1];
      for(let k=0;k<g.length;k++){if(!g[k])continue;const rem=g[k]-t,q=esMid(k);if(rem<=0){if(rem>-1.2)mt.box(null,FC.x+q.x-.5,.13,FC.z+q.z-.5,FC.x+q.x+.5,.17,FC.z+q.z+.5,[.85,.95,1],.5*(1+rem/1.2));continue;}
        const w=rem<ES.warn,f=w?Math.sin(gt*22+k)*.05:0,h=ES.c/2-(w?.1:.015),c=w?(Math.sin(gt*12)>0?[.45,.66,.85]:[.55,.75,.92]):(k+Math.floor(k/ES.N))&1?[.88,.96,1]:[.82,.92,.99];
        m.box(b,q.x-h,-.5,q.z-h+f,q.x+h,f*.6,q.z+h+f,c);}
      if(s.z){const y=esH(ctx,s.z.x,s.z.z);PT.drawZ(m,s.z.x,y,s.z.z,gt*.8,{s:1.5,la:-2.4+Math.sin(gt*8)*.3,ra:-2.4-Math.sin(gt*8)*.3});const q=M.mul(M.tr(s.z.x,y,s.z.z),M.ry(gt*.8));m.box(q,-.8,1.05,-.65,.8,2.05,.65,[.4,.55,.62]);m.box(q,-.95,1.3,-.8,.95,1.6,.8,[.95,.4,.35]);}
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const q=s.p[i],cl=t-s.cl[i]<ES.claw;PT.drawBot(m,i,q.x,(q.y||0)+(cl?-.35:0),q.z,q.yaw,cl?{la:-.4,ra:-.4}:s.out[i]?{la:-.3,ra:-.3}:{walk:q.w});});},
    reward(ctx,res,me){if(!ctx.s.out[me]){data().scholle=(data().scholle||0)+1;give('pty_scholle');}}
  });

  /* ================= Aussehen ================= */
  G.css(`
#ptOv .ptBu .row{display:flex;gap:6px}#ptOv .ptBu .row button{flex:1 1 0;min-width:0!important;min-height:58px!important;padding:2px!important;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#8a5a2c!important}
#ptOv .ptBu .row button b{font-size:22px;line-height:1}#ptOv .ptBu .row button small{font-size:11.5px}
#ptOv .ptBu .buH{color:#e0a45c}#ptOv .ptBu .buS{color:#c8ccd8}
#ptOv .ptBu .mt{position:relative;height:20px;border-radius:9px;background:#2b2140;border:2px solid #0b0f0c;overflow:hidden;margin:0 0 6px}
#ptOv .ptBu .mt i{position:absolute;left:0;top:0;bottom:0;width:0;background:linear-gradient(90deg,#58b368,#ffd24a,#ff5a3c);background-size:700px 100%}
#ptOv .buFire{touch-action:none;user-select:none;-webkit-user-select:none;min-width:300px}
#ptOv .ptFr .rw{display:flex;gap:16px;justify-content:center;align-items:flex-end}
#ptOv .ptFr .bx{position:relative;width:230px;display:flex;flex-direction:column;align-items:center}#ptOv .ptFr .bx:first-child{width:170px}
#ptOv .ptFr .bx small{font-size:12px;opacity:.85}
#ptOv .ptFr .hr{position:relative;width:100%;height:150px;display:flex;align-items:flex-end;background:rgba(255,255,255,.08);border-radius:8px 8px 0 0}
#ptOv .ptFr .hr .in{position:absolute;inset:0;display:flex;align-items:flex-end;pointer-events:none}
#ptOv .ptFr .hr i{flex:1;margin:0 1px;border-radius:5px 5px 0 0}#ptOv .ptFr .hr span{margin:auto;font-size:60px;opacity:.4}
#ptOv .ptFr .frPad{touch-action:none;cursor:crosshair;user-select:none;-webkit-user-select:none;background-image:repeating-linear-gradient(to top,rgba(255,255,255,.22) 0 1px,transparent 1px 20%)}
#ptOv .ptFr .frPad em{position:absolute;height:0;border-top:4px solid #ffd24a;box-shadow:0 0 6px #000;pointer-events:none}#ptOv .ptFr .frPad em[hidden]{display:none}
#ptOv .ptFr .fc{width:100%;height:46px;background:#75b861;border-radius:0 0 12px 12px;position:relative}
#ptOv .ptFr .fc b{position:absolute;top:9px;width:14px;height:11px;background:#1b2a16;left:28%}#ptOv .ptFr .fc b+b{left:auto;right:28%}#ptOv .ptFr .fc u{position:absolute;left:36%;right:36%;bottom:8px;height:6px;background:#1b2a16}
#ptOv .ptFr .cs{display:grid;grid-template-columns:1fr 1fr;gap:6px;width:130px}#ptOv .ptFr .cs button{min-height:52px!important;padding:2px!important}
#ptOv .ptFr .cs button.on{box-shadow:0 0 0 3px #fff}#ptOv .ptFr .cs .pk{grid-column:1/3;background:#55606e!important;font-size:13px!important;line-height:1.1}#ptOv .ptFr .cs button:disabled{opacity:.45}
body.touch #ptOv .ptBu .row button{min-height:48px!important}body.touch #ptOv .ptBu .mt{height:12px;margin-bottom:4px}
body.touch #ptOv .ptFr .hr{height:112px}body.touch #ptOv .ptFr .fc{height:26px}body.touch #ptOv .ptFr .fc b{top:5px;height:7px}body.touch #ptOv .ptFr .fc u{bottom:4px;height:4px}
body.touch #ptOv .ptFr .cs button{min-height:44px!important}body.touch #ptOv .ptFr .bx small{line-height:1.1}
`);

  /* ================= Sticker und Erfolge ================= */
  try{const A=SH.album;if(A&&A.def){A.def('pty_burg','Burg-Stürmer','#c98f4a',false,'Party');A.def('pty_fackel','Fackel-Hüter','#ffb13b',false,'Party');
    A.def('pty_frisur','Star-Friseur','#e8489a',true,'Party');A.def('pty_scholle','Eis-König','#9fdcff',false,'Party');}}catch(e){}
  if(G.achDef){
    G.achDef('ptBurg','Burg-Stürmer','Gewinne Burg-Sturm mit deinem Team',()=>(data().burgWin||0)>=1,2);
    G.achDef('ptFackel','Fackel-Hüter','Halte die Fackel 20 Sekunden in einem Spiel',()=>(data().fackel||0)>=1,2);
    G.achDef('ptFrisur','Star-Friseur','Schneide eine perfekte Frisur',()=>(data().frisur||0)>=1,2);
    G.achDef('ptScholle','Eis-König','Bleib bis zum Schluss auf der Eis-Scholle',()=>(data().scholle||0)>=1,2);
  }
});
