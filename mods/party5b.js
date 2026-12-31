/* Mod „party5b“ (31.12.): Party-Spiele 52 bis 55 (Paket 5, zweiter Teil). Braucht mods/party.js (G.shared.party).
   52 Monster-Mixer, 53 Tresor-Knacker, 54 Riesen-Zombie, 55 Drachen-Rennen. Teil 1 steht in mods/party5.js.
   Alle Zahlen sind Vorschläge. Bauplan eines Spiels: siehe MODS.md „Party-Insel“. Belohnung kommt wie immer vom Gerüst (party.js). */
MVZ.mod('party5b',function(G){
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
  function panel(ctx,frame,parts){if(ctx._frame!==frame||!ctx.el||!ctx.el.firstChild){ctx._frame=frame;ctx._parts={};ctx.ui(frame);}const el=ctx.el;if(!el)return;
    for(const k in parts){if(ctx._parts[k]===parts[k])continue;ctx._parts[k]=parts[k];const e=el.querySelector('[data-k="'+k+'"]');if(e)e.innerHTML=parts[k];}}
  const DIZZY={la:-2.8,ra:-2.8};
  const TN=['Team Rot','Team Blau'],TCOL=['#ff8a3d','#7fd0ff'],team=i=>i%2;

  /* ============================================================
     52  Monster-Mixer: Kopf, Bauch und Beine aussuchen, dann kämpfen die Monster von selbst.
     Stein schlägt Blitz, Blitz schlägt Glibber, Glibber schlägt Stein. Drei Runden, jeder gegen jeden.
     Im Kampf bringt „Jetzt!“ im grünen Feld einen Extra-Treffer. Den Kopf der anderen sieht man schon beim Bauen.
     ============================================================ */
  const MX={rounds:3,pick:11,clash:3,hit:2.3,end:2,win:2,tie:1,bonus:1,rwin:3,sp:.85,g0:.36,g1:.64};
  MX.len=MX.pick+3*MX.clash+MX.end;MX.T=MX.rounds*MX.len;
  const MT=['Stein','Blitz','Glibber'],MTC=['#9aa0ad','#f4c430','#58b368'],MTG=MTC.map(c=>G.hex(c)),MP=['Kopf','Bauch','Beine'];
  const mxBeats=(a,b)=>(a+1)%3===b,mxBest=t=>(t+2)%3;    // mxBest(t): womit man t schlägt
  const MXP=[[[0,1],[2,3]],[[0,2],[1,3]],[[0,3],[1,2]]],MXF=[59,61.8,66.2,69],MXS=[57.5,62,66.5,71],MXZ=16.4;
  const mxRd=t=>Math.min(MX.rounds-1,Math.floor(t/MX.len));
  const mxFoe=(r,i)=>{for(const p of MXP[r]){if(p[0]===i)return p[1];if(p[1]===i)return p[0];}return -1;};
  const mxSpot=(r,i,f)=>{if(!f)return{x:MXS[i%4],yaw:0};const a=MXP[r];for(let k=0;k<2;k++)for(let q=0;q<2;q++)if(a[k][q]===i)return{x:MXF[k*2+q],yaw:q?-PI/2:PI/2};return{x:MXS[i%4],yaw:0};};
  const mxPtr=t=>tri(t*MX.sp);
  let XL=null;
  PT.add({id:'mixer',nr:52,name:'Monster-Mixer',col:'#7ac74f',ui:true,time:MX.T,drawBots:true,
    get spots(){return MXS.map(x=>({x,z:13.4,yaw:PI}));},
    cam(){return G.touch?{x:64,y:2.6,z:26,yaw:0,pitch:-.22}:{x:64,y:3.2,z:27,yaw:0,pitch:-.18};},
    where(ctx,i){return{x:MXS[i%4],z:13.4,y:0};},
    goal:'Misch dir ein Monster, das die anderen besiegt.',
    short:'Kopf, Bauch, Beine: bau dein Kampf-Monster',desc:'Such für dein Monster Kopf, Bauch und Beine aus: Stein, Blitz oder Glibber. Stein schlägt Blitz, Blitz schlägt Glibber und Glibber schlägt Stein. Dann kämpft es: Kopf gegen Kopf, Bauch gegen Bauch, Beine gegen Beine. Drück „Jetzt!“, wenn der Zeiger im grünen Feld ist, dann haut dein Monster fester zu. Tipp: Den Kopf vom Gegner siehst du schon beim Bauen!',
    pc:'Teile anklicken oder Tasten 1 bis 9. Im Kampf Leertaste, wenn der Zeiger im grünen Feld ist.',touch:'Teile antippen. Im Kampf „Jetzt!“ tippen, wenn der Zeiger im grünen Feld ist.',
    keys:{Digit1:'m:0,0',Digit2:'m:0,1',Digit3:'m:0,2',Digit4:'m:1,0',Digit5:'m:1,1',Digit6:'m:1,2',Digit7:'m:2,0',Digit8:'m:2,1',Digit9:'m:2,2',Space:'j',Enter:'j'},
    fmt:v=>v+(v===1?' Punkt':' Punkte'),
    start(ctx){const n=ctx.pl.length,r3=()=>[0,1,2].map(()=>Math.floor(Math.random()*3));ctx.s.m=ctx.pl.map(r3);ctx.s.d=new Array(n).fill(0);ctx.s.w=new Array(n).fill(0);ctx.s.rw=new Array(n).fill(0);ctx.s.lh=new Array(n).fill(0);
      ctx.H={r:0,c:0,ok:new Array(n).fill(0),e:false};ctx.B=ctx.pl.map(()=>({t:rnd(1,3)}));},
    enter(){XL={k:-1,ok:0};},leave(){XL=null;P.pose=null;},
    phase(t){const r=mxRd(t),u=t-r*MX.len;if(u<MX.pick)return{r,f:0,u};const q=u-MX.pick,c=Math.floor(q/MX.clash);return c<3?{r,f:1,c,u:q-c*MX.clash}:{r,f:2,u:q-3*MX.clash};},
    localAct(ctx,a,v){if(a!=='m'&&a!=='j')return false;if(ctx.me<0||PT.auto||!XL)return true;const f=this.phase(ctx.t);
      if(a==='m'){if(f.f)return true;const q=String(v).split(',').map(Number);if(!(q[0]>=0&&q[0]<3&&q[1]>=0&&q[1]<3))return true;ctx.act('s',[f.r,q[0],q[1]]);G.beep(420+q[1]*110,.06,'square',.03);return true;}
      if(f.f!==1||f.u>=MX.hit)return true;const k=f.r*3+f.c;if(XL.k===k)return true;XL.k=k;const p=mxPtr(ctx.t);XL.ok=p>=MX.g0&&p<=MX.g1?1:-1;ctx.act('h',[k,XL.ok]);G.beep(XL.ok>0?880:200,.09,XL.ok>0?'triangle':'sawtooth',.04);return true;},
    input(ctx,i,a,v){if(!Array.isArray(v))return;const f=this.phase(ctx.t),s=ctx.s;
      if(a==='s'&&!f.f&&+v[0]===f.r&&v[1]>=0&&v[1]<3&&v[2]>=0&&v[2]<3)s.m[i][v[1]|0]=v[2]|0;
      else if(a==='h'&&f.f===1&&+v[0]===f.r*3+f.c)ctx.H.ok[i]=v[1]>0?1:0;},
    update(ctx,dt){const s=ctx.s,H=ctx.H,f=this.phase(ctx.t);
      if(f.r!==H.r){H.r=f.r;H.c=0;H.e=false;s.d.fill(0);s.rw.fill(0);s.lh.fill(0);ctx.B.forEach(b=>{b.t=rnd(1,3);b.z=0;});}
      if(!f.f)ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i))return;const B=ctx.B[i],sk=ctx.skill(i);B.t-=dt;if(B.t>0)return;B.t=rnd(1.2,3);s.m[i][Math.floor(Math.random()*3)]=Math.floor(Math.random()*3);
        if(f.u>MX.pick-3&&!B.z){B.z=1;B.t=9;if(Math.random()<.1+.65*sk)s.m[i][0]=mxBest(s.m[mxFoe(f.r,i)][0]);}});
      if(f.f===1&&f.c===H.c&&f.u>=MX.hit){H.c++;
        ctx.pl.forEach((p,i)=>{if(ctx.isBot(i))H.ok[i]=Math.random()<.35+.5*ctx.skill(i)?1:0;});
        for(const p of MXP[f.r]){const a=s.m[p[0]][f.c],b=s.m[p[1]][f.c];[[p[0],p[1],a,b],[p[1],p[0],b,a]].forEach(q=>{const v=(mxBeats(q[2],q[3])?MX.win:q[2]===q[3]?MX.tie:0)+(H.ok[q[0]]?MX.bonus:0);s.d[q[0]]+=v;s.sc[q[0]]+=v;s.lh[q[1]]=v;ctx.fx({k:'bam',i:q[0],o:q[1],v,ok:H.ok[q[0]],c:f.c});});}
        H.ok.fill(0);}
      if(f.f===2&&!H.e){H.e=true;for(const p of MXP[f.r]){const a=s.d[p[0]],b=s.d[p[1]];if(a===b){s.rw[p[0]]=s.rw[p[1]]=2;continue;}const w=a>b?p[0]:p[1];s.rw[w]=1;s.w[w]++;s.sc[w]+=MX.rwin;ctx.fx({k:'win',i:w});}}},
    local(ctx){const s=ctx.s;if(!s.m||!XL)return;const me=ctx.me,t=ctx.t,f=this.phase(t);remotePose(ctx,()=>({la:-2.2+Math.sin(G.time*8)*.4,ra:-2.2-Math.sin(G.time*8)*.4}));if(me<0){ctx.ui('');return;}
      P.pose={la:-2.2+Math.sin(G.time*8)*.4,ra:-2.2-Math.sin(G.time*8)*.4};const foe=mxFoe(f.r,me),nm=G.esc(ctx.pl[foe].name),my=s.m[me],his=s.m[foe];
      const tag=k=>'<b class="mxT" style="background:'+MTC[k]+'">'+MT[k]+'</b>';
      if(!f.f){let h='';for(let a=0;a<3;a++){h+='<div class="gr"><small>'+MP[a]+'</small><div>';for(let k=0;k<3;k++)h+='<button type="button" data-pa="m:'+a+','+k+'" style="background:'+MTC[k]+'!important">'+MT[k]+'</button>';h+='</div></div>';}
        panel(ctx,'<div class="ptP2 ptMx"><div class="mi" data-k="i"></div><div class="rw">'+h+'</div></div>',{i:'Runde <b>'+(f.r+1)+'</b> von '+MX.rounds+' gegen <b>'+nm+'</b> · Kopf vom Gegner: '+tag(his[0])+' · Kampf in <b>'+Math.ceil(MX.pick-f.u)+' s</b><small>Stein schlägt Blitz · Blitz schlägt Glibber · Glibber schlägt Stein</small>'});
        const sig=my.join('')+f.r,el=ctx.el;if(el&&(XL.sig!==sig||!el.querySelector('.on'))){XL.sig=sig;el.querySelectorAll('.ptMx button').forEach((b,n)=>b.classList.toggle('on',my[Math.floor(n/3)]===n%3));}return;}
      XL.sig='';
      const a=f.f===1?my[f.c]:0,b=f.f===1?his[f.c]:0,dn=f.f===1&&XL.k===f.r*3+f.c;
      const msg=f.f===2?(s.rw[me]===1?'<b class="ok">Dein Monster hat gewonnen! +'+MX.rwin+'</b>':s.rw[me]===2?'Unentschieden!':'<b class="bad">'+nm+' war stärker.</b>'):
        '<b>'+MP[f.c]+'</b>: '+tag(a)+' gegen '+tag(b)+' '+(mxBeats(a,b)?'<b class="ok">Super!</b>':a===b?'Gleich stark.':'<b class="bad">Oh nein!</b>');
      panel(ctx,'<div class="ptP2 ptMx ptMx2"><div class="mi" data-k="i"></div><div class="mt"><u style="left:'+MX.g0*100+'%;right:'+(1-MX.g1)*100+'%"></u><i></i></div><button type="button" class="go" data-pa="j">Jetzt!</button></div>',
        {i:'Treffer: <b>'+s.d[me]+'</b> : <b>'+s.d[foe]+'</b> · '+msg+(dn?(XL.ok>0?' · <b class="ok">Volltreffer!</b>':' · <b class="bad">Daneben!</b>'):'')});
      const el=ctx.el;if(el){const i=el.querySelector('.mt i'),p=mxPtr(t);if(i&&!dn)i.style.left=(p*100).toFixed(1)+'%';const g=el.querySelector('.go');if(g){g.disabled=dn||f.f!==1||f.u>=MX.hit;g.classList.toggle('hot',!g.disabled&&p>=MX.g0&&p<=MX.g1);}}},
    onEv(ctx,ev){const f=this.phase(ctx.t),q=mxSpot(f.r,ev.i,1);
      if(ev.k==='bam'){const o=mxSpot(f.r,ev.o,1);if(ev.v>0){G.puff(o.x,1.6-.5*ev.c,MXZ,MTG[ctx.s.m[ev.i]?ctx.s.m[ev.i][ev.c]:0],ev.v*6);G.floatText(o.x,3.2,MXZ,'-'+ev.v,'dmg');}if(ev.i===ctx.me)G.noise(.2,.05+ev.v*.03,500);}
      else if(ev.k==='win'){G.floatText(q.x,3.6,MXZ,'Gewonnen!','gain');if(ev.i===ctx.me)G.beep(880,.25,'triangle',.05);}},
    monster(m,x,y,z,yaw,p,o){const b=M.mul(M.tr(x,y,z),M.mul(M.ry(yaw),M.rx(o.lean||0))),w=o.w||0,sq=o.sq||0,gt=G.time,dk=c=>[c[0]*.7,c[1]*.7,c[2]*.7];
      const L=MTG[p[2]],B=MTG[p[1]],H=MTG[p[0]];
      /* Beine */
      if(p[2]===0)for(const s of[-1,1])m.box(b,s*.42-.24,0,-.28+Math.sin(w)*.15*s,s*.42+.24,.75,.28+Math.sin(w)*.15*s,s>0?L:dk(L));
      else if(p[2]===1)for(let k=0;k<4;k++){const s=k&1?1:-1,f=k&2?1:-1,q=Math.sin(w*1.6+k)*.12;m.box(b,s*.5-.08,0,f*.3-.08+q,s*.5+.08,.45,f*.3+.08+q,dk(L));m.box(b,s*.36-.08,.4,f*.3-.08,s*.36+.08,.78,f*.3+.08,L);}
      else{const v=Math.sin(gt*5+x)*.05;m.box(b,-.75-v,0,-.55-v,.75+v,.3,.55+v,dk(L));m.box(b,-.55,.3,-.42,.55,.75,.42,L);}
      /* Bauch und Arme */
      const y0=.75,y1=1.75-sq*.2;if(p[1]===0){m.box(b,-.62,y0,-.42,.62,y1,.42,B);m.box(b,-.4,y0+.2,.42,.1,y0+.4,.46,dk(B));m.box(b,0,y0+.6,.42,.45,y0+.75,.46,dk(B));}
      else if(p[1]===1){m.box(b,-.5,y0,-.32,.5,y1,.32,B);for(let k=0;k<3;k++)m.box(b,-.12+(k&1?.14:-.02),y0+.12+k*.28,.32,.14+(k&1?.14:-.02),y0+.4+k*.28,.37,[1,1,.8]);}
      else{const v=Math.sin(gt*4+x)*.05;m.box(b,-.68-v,y0,-.5-v,.68+v,y1-.25,.5+v,B);m.box(b,-.5,y1-.25,-.38,.5,y1,.38,B);for(const s of[-.3,.2])m.box(b,s,y0+.25,.5,s+.18,y0+.43,.56,[.75,1,.7]);}
      for(const s of[-1,1]){const a=M.mul(b,M.mul(M.tr(s*.75,y1-.1,0),M.rx(o.arm!=null?(s>0?o.arm:-.5):-.6+Math.sin(w+s)*.3)));m.box(a,-.14,-.85,-.14,.14,.05,.14,dk(B));m.box(a,-.19,-1.05,-.19,.19,-.75,.19,B);}
      /* Kopf */
      const h=y1;if(p[0]===0){m.box(b,-.5,h,-.42,.5,h+.75,.42,H);for(let k=0;k<4;k++)m.box(b,-.46+k*.26,h+.75,-.12,-.32+k*.26,h+.95,.12,dk(H));m.box(b,-.45,h+.5,.42,.45,h+.6,.5,dk(H));}
      else if(p[0]===1){m.box(b,-.38,h,-.34,.38,h+.65,.34,H);for(const s of[-1,1]){m.box(b,s*.42-.08,h+.45,-.08,s*.42+.08,h+.8,.08,[1,1,.8]);m.box(b,s*.55-.08,h+.75,-.08,s*.55+.08,h+1.1,.08,H);}}
      else{m.box(b,-.55,h,-.45,.55,h+.45,.45,H);m.box(b,-.38,h+.45,-.32,.38,h+.72,.32,H);m.box(b,-.04,h+.72,-.04,.04,h+1,.04,dk(H));m.box(b,-.12,h+.98,-.12,.12,h+1.2,.12,[1,.5,.6]);}
      const fz=p[0]===1?.34:p[0]===0?.42:.45;for(const s of[-.2,.2]){m.box(b,s-.1,h+.24,fz,s+.1,h+.44,fz+.05,[1,1,1]);m.box(b,s-.05,h+.27,fz+.04,s+.05,h+.38,fz+.08,[.1,.1,.1]);}m.box(b,-.2,h+.08,fz,.2,h+.16,fz+.05,[.25,.08,.1]);},
    render(ctx,m){const s=ctx.s;if(!s.m)return;const gt=G.time,f=this.phase(ctx.t);
      for(let k=0;k<2;k++){const c=k?67.6:60.4;if(f.f)m.box(null,c-3,0,MXZ-1.6,c+3,.1,MXZ+1.6,[.75,.6,.42]);}
      ctx.pl.forEach((p,i)=>{const q=mxSpot(f.r,i,f.f>0),y=f.f?.1:.25,o={w:gt*4};if(!f.f){m.box(null,q.x-1,0,MXZ-.8,q.x+1,.25,MXZ+.8,PRGB[i%4]);}
        let dx=0,yy=y;const d=q.yaw>0?1:-1;
        if(f.f===1){const v=f.u;if(v<MX.hit-.35)o.w=gt*7;else if(v<MX.hit){dx=(v-MX.hit+.35)/.35*.8*d;o.arm=-2.6;}else{const e=(v-MX.hit)/(MX.clash-MX.hit);dx=.8*d*(1-e);o.arm=-1.2;o.sq=s.lh[i]>0?Math.sin(e*PI)*1.4:0;o.lean=s.lh[i]>1?-.35*(1-e):0;}}
        else if(f.f===2){if(s.rw[i]===1){yy+=Math.abs(Math.sin(gt*7))*.5;o.arm=-2.8;}else if(!s.rw[i])o.lean=-.5;}
        this.monster(m,q.x+dx,yy,MXZ,q.yaw,s.m[i],o);if(f.f)PT.ring(m,q.x,MXZ,.8,PRGB[i%4],.12);
        if(ctx.isBot(i))PT.drawBot(m,i,MXS[i%4],0,13.4,0,{s:.9,la:-2.2+Math.sin(gt*8+i)*.4,ra:-2.2-Math.sin(gt*8+i)*.4});});},
    reward(ctx,res,me){if(ctx.s.w[me]>=MX.rounds){data().mixer=(data().mixer||0)+1;give('pty_mixer');}}
  });

  /* ============================================================
     53  Tresor-Knacker: ein Team knackt drei Tresore, das andere bewacht sie. Nach der Halbzeit wird getauscht.
     Knacker: neben einem Tresor stehen. „Schlag“ wirft Rauch, darin können Wächter nicht fangen.
     Wächter: „Schlag“ fängt einen Knacker, er muss zurück ins Versteck. Mehr geknackte Tresore gewinnen.
     ============================================================ */
  const TR={half:38,swap:4,need:3,near:2.1,decay:.04,open:4,reach:2.3,cd:.9,smR:2.4,smT:4,smCd:9,stun:2.5,inv:2,pt:3,area:{x0:51,z0:13,x1:77,z1:35}};
  TR.T=TR.half*2+TR.swap;
  const TRS=[{x:56,z:17.5},{x:64,z:22},{x:72,z:17.5}];
  const TRW=[[58.8,20,61,21],[67,20,69.2,21],[54.2,24.6,57.4,25.6],[70.6,24.6,73.8,25.6],[62.6,28,65.4,29]].map(b=>({x0:b[0],z0:b[1],x1:b[2],z1:b[3]}));
  const TRB=TRS.map(s=>({x0:s.x-.8,z0:s.z-.8,x1:s.x+.8,z1:s.z+.8})),TRA=TRW.concat(TRB);
  const trHalf=t=>t<TR.half?0:t<TR.half+TR.swap?1:2,trCrack=(t,i)=>team(i)===(t<TR.half?0:1);
  const trStart=(cr,i)=>{const b=i<2?-1:1;return cr?{x:64+b*4,z:33.6}:{x:64+b*4,z:15};};
  PT.add({id:'tresor',nr:53,name:'Tresor-Knacker',col:'#d9b13b',time:TR.T,actName:'Fangen oder Rauch werfen',area:TR.area,sight:{mode:'top',bounds:{x0:TR.area.x0,z0:TR.area.z0,x1:TR.area.x1,z1:TR.area.z1}},
    goal:'Knackt die Tresore! Nach der Halbzeit bewacht ihr sie.',
    short:'Ein Team knackt, das andere bewacht',desc:'Zwei Teams und drei Tresore! Das eine Team knackt: Stell dich neben einen Tresor und bleib dort, bis er aufspringt. Das andere Team bewacht: Lauf zu den Knackern und fang sie, dann müssen sie zurück ins Versteck. Knacker können Rauch werfen, im Rauch kann keiner gefangen werden. Nach der Halbzeit wird getauscht. Wer mehr Tresore knackt, gewinnt.',
    pc:'Laufen mit W A S D, rennen mit Umschalt. Klick oder E: Wächter fangen, Knacker werfen Rauch.',touch:'Laufen mit dem Steuerkreuz. „Schlag“: Wächter fangen, Knacker werfen Rauch.',
    fmt:v=>(v>=100?'Teamsieg, ':v>=50?'Unentschieden, ':'')+(v%50)+' Punkte',
    startPos(ctx,i){const q=trStart(team(i)===0,i);return{x:q.x,z:q.z,yaw:team(i)===0?0:PI};},
    start(ctx){const n=ctx.pl.length;ctx.s.p=ctx.pl.map((p,i)=>{const q=this.startPos(ctx,i);return{x:q.x,z:q.z,yaw:0,w:0};});ctx.s.g=[0,0,0];ctx.s.op=[0,0,0];ctx.s.tm=[0,0];ctx.s.st=new Array(n).fill(0);ctx.s.sm=[];ctx.s.cd=new Array(n).fill(0);ctx.s.ch=new Array(n).fill(0);
      ctx.H={ph:0,iv:new Array(n).fill(0)};ctx.B=ctx.pl.map(()=>({s:Math.floor(Math.random()*3),t:0,r:rnd(.3,.8)}));},
    smoky(ctx,q){return ctx.s.sm.some(c=>hyp(c[0]-q.x,c[1]-q.z)<TR.smR);},
    doAct(ctx,i,pos){const s=ctx.s,H=ctx.H,t=ctx.t;if(!pos||trHalf(t)===1||s.st[i]>0||s.cd[i]>0)return false;
      if(trCrack(t,i)){s.cd[i]=TR.smCd;s.sm.push([+pos.x.toFixed(2),+pos.z.toFixed(2),+(t+TR.smT).toFixed(2)]);ctx.fx({k:'smoke',i,x:pos.x,z:pos.z});return true;}
      s.cd[i]=TR.cd;let best=-1,bd=TR.reach;for(let k=0;k<ctx.pl.length;k++){if(!trCrack(t,k)||s.st[k]>0||H.iv[k]>0)continue;const q=ctx.pos(k);if(!q||this.smoky(ctx,q))continue;const d=hyp(q.x-pos.x,q.z-pos.z);if(d<bd){bd=d;best=k;}}
      if(best<0){ctx.fx({k:'swing',i});return false;}const q=ctx.pos(best),h=trStart(true,best);s.sc[i]++;s.ch[i]++;s.st[best]=TR.stun;H.iv[best]=TR.stun+TR.inv;ctx.fx({k:'caught',i:best,o:i,x:q.x,z:q.z});
      if(ctx.isBot(best))Object.assign(s.p[best],{x:h.x,z:h.z});else ctx.fx({k:'tp',i:best,x:h.x,z:h.z,yaw:0});return true;},
    input(ctx,i,a,v,pos){if(a==='a')this.doAct(ctx,i,pos);},
    update(ctx,dt){const s=ctx.s,H=ctx.H,t=ctx.t,A=TR.area,ph=trHalf(t);
      if(ph!==H.ph){H.ph=ph;if(ph===1){s.g=[0,0,0];s.op=[0,0,0];s.sm=[];s.st.fill(0);s.cd.fill(0);ctx.fx({k:'swap'});ctx.pl.forEach((p,i)=>{const q=trStart(team(i)===1,i);if(ctx.isBot(i))Object.assign(s.p[i],{x:q.x,z:q.z,w:0});else ctx.fx({k:'tp',i,x:q.x,z:q.z,yaw:team(i)===1?0:PI});});}else ctx.fx({k:'go2'});}
      for(let i=0;i<ctx.pl.length;i++){if(s.st[i]>0)s.st[i]=Math.max(0,+(s.st[i]-dt).toFixed(2));if(s.cd[i]>0)s.cd[i]=Math.max(0,+(s.cd[i]-dt).toFixed(2));if(H.iv[i]>0)H.iv[i]-=dt;}
      s.sm=s.sm.filter(c=>c[2]>t);if(ph===1)return;
      const P0=ctx.pl.map((p,i)=>ctx.pos(i)),cr=ctx.pl.map((p,i)=>trCrack(t,i));
      /* Bots */
      ctx.pl.forEach((p,i)=>{if(!ctx.isBot(i)||s.st[i]>0)return;const b=s.p[i],B=ctx.B[i],sk=ctx.skill(i);B.t-=dt;
        if(cr[i]){let gd=99,gq=null;P0.forEach((q,k)=>{if(!q||cr[k])return;const d=hyp(q.x-b.x,q.z-b.z);if(d<gd){gd=d;gq=q;}});
          if(B.t<=0||s.op[B.s]>0){B.t=rnd(1.5,3.5);let bs=-99;TRS.forEach((q,k)=>{if(s.op[k]>0)return;let g=99;P0.forEach((w,j)=>{if(w&&!cr[j])g=Math.min(g,hyp(w.x-q.x,w.z-q.z));});const v=s.g[k]*6+Math.min(g,9)*(.4+.6*sk)-hyp(q.x-b.x,q.z-b.z)*.25+rnd(0,4)*(1-sk);if(v>bs){bs=v;B.s=k;}});}
          const T=TRS[B.s],d=hyp(T.x-b.x,T.z-b.z),safe=this.smoky(ctx,b);
          if(gq&&gd<2.8+1.2*sk&&!safe){if(s.cd[i]<=0&&d<TR.near+.6&&Math.random()<.02+.1*sk)this.doAct(ctx,i,b);const l=gd||1;PT.moveTo(b,b.x+(b.x-gq.x)/l*3+(64-b.x)*.1,b.z+(b.z-gq.z)/l*3+.6,2.7+1.1*sk,dt);}
          else if(d>TR.near-.45)PT.moveTo(b,T.x+(b.x>T.x?.6:-.6),T.z+1.3,2.7+1.1*sk,dt);else{b.yaw=zyaw(b.x,b.z,T.x,T.z);b.w=0;}}
        else{let best=-1,bs=-99;P0.forEach((q,k)=>{if(!q||!cr[k]||s.st[k]>0||H.iv[k]>0)return;const d=hyp(q.x-b.x,q.z-b.z),ns=Math.min(...TRS.map(w=>hyp(w.x-q.x,w.z-q.z)));let v=-d-ns*.8;P0.forEach((w,j)=>{if(j!==i&&w&&!cr[j]&&hyp(w.x-q.x,w.z-q.z)<d)v-=4*sk;});if(v>bs){bs=v;best=k;}});
          const q=best>=0?P0[best]:null;if(q&&bs>-15){const d=PT.moveTo(b,q.x,q.z,2.5+1.15*sk,dt);if(d<TR.reach-.4){B.r-=dt;if(B.r<=0){B.r=rnd(.35,1)*(1.5-sk);this.doAct(ctx,i,b);}}}
          else{if(B.t<=0){B.t=rnd(2,4);B.s=Math.floor(Math.random()*3);}PT.moveTo(b,TRS[B.s].x+(i<2?1.8:-1.8),TRS[B.s].z+1.8,2,dt);}}
        for(const w of TRA)PT.pushOut(b,w,.45);b.x=clamp(b.x,A.x0+.4,A.x1-.4);b.z=clamp(b.z,A.z0+.4,A.z1-.4);});
      /* Tresore */
      TRS.forEach((T,k)=>{if(s.op[k]>0){s.op[k]=Math.max(0,+(s.op[k]-dt).toFixed(2));return;}const who=[];P0.forEach((q,i)=>{if(q&&cr[i]&&s.st[i]<=0&&hyp(q.x-T.x,q.z-T.z)<TR.near)who.push(i);});
        s.g[k]=clamp(+(s.g[k]+(who.length?who.length/TR.need:-TR.decay)*dt).toFixed(4),0,1);
        if(s.g[k]>=1){s.g[k]=0;s.op[k]=TR.open;s.tm[team(who[0])]++;who.forEach(i=>{s.sc[i]+=TR.pt;});ctx.fx({k:'open',x:T.x,z:T.z,tm:team(who[0])});}});},
    end(ctx){const s=ctx.s,w=s.tm[0]===s.tm[1]?-1:s.tm[0]>s.tm[1]?0:1;return ctx.pl.map((p,i)=>Math.min(49,s.sc[i])+(w<0?50:team(i)===w?100:0));},
    leave(){P.pose=null;},
    local(ctx){const s=ctx.s,me=ctx.me,t=ctx.t;if(!s.g)return;remotePose(ctx,i=>s.st[i]>0?DIZZY:null);if(me<0)return;const ph=trHalf(t),cr=trCrack(t,me);
      if(!PT.auto){for(const w of TRA)PT.pushOut(P,w,.42);if(ph===1||s.st[me]>0)P.root=Math.max(P.root||0,.12);}P.pose=s.st[me]>0?DIZZY:null;
      const tot='<span style="color:'+TCOL[0]+'">'+s.tm[0]+'</span> : <span style="color:'+TCOL[1]+'">'+s.tm[1]+'</span>',cd=s.cd[me];
      ctx.ui('<div class="ptSmall'+(s.st[me]>0?' bad':'')+'">'+(ph===1?'<b>Tausch!</b> '+(team(me)===1?'Jetzt knackst du!':'Jetzt bewachst du!'):s.st[me]>0?'Erwischt! Zurück ins Versteck.':cr?'Du bist <b style="color:#ffd24a">Knacker</b>: Stell dich an einen Tresor!'+(cd>0?' Rauch in '+Math.ceil(cd)+' s':' Rauch ist bereit.'):'Du bist <b style="color:#7fd0ff">Wächter</b>: Fang die Knacker!')+' · Tresore '+tot+'</div>');},
    onEv(ctx,ev){const me=ev.i===ctx.me;
      if(ev.k==='smoke'){G.puff(ev.x,1,ev.z,[.8,.8,.85],26);G.noise(.4,.08,600);}
      else if(ev.k==='caught'){G.puff(ev.x,1.3,ev.z,[1,.5,.4],14);G.beep(me?180:660,.2,'square',.04);if(me)G.toast('Erwischt! Du musst zurück ins Versteck.');else if(ev.o===ctx.me)G.floatText(ev.x,2.4,ev.z,'Gefangen! +1','gain');}
      else if(ev.k==='open'){G.puff(ev.x,1.6,ev.z,[1,.85,.2],30);G.beep(784,.12,'triangle',.05);setTimeout(()=>G.beep(1047,.2,'triangle',.05),120);G.toast(TN[ev.tm]+' hat einen Tresor geknackt!');}
      else if(ev.k==='swap'){G.banner('Halbzeit! Jetzt wird getauscht.');G.beep(440,.3,'square',.04);}
      else if(ev.k==='go2'){G.banner('Weiter geht es!');G.beep(880,.25,'square',.05);}
      else if(ev.k==='swing'&&me)G.beep(170,.05,'triangle',.02);},
    render(ctx,m,mt){const s=ctx.s;if(!s.g)return;const t=ctx.t,A=TR.area,gt=G.time;
      for(let x=A.x0;x<A.x1;x+=2)for(let z=A.z0;z<A.z1;z+=2)m.box(null,x,.03,z,Math.min(A.x1,x+2),.05,Math.min(A.z1,z+2),((x-A.x0)/2+(z-A.z0)/2)&1?[.72,.66,.58]:[.8,.75,.66]);
      m.box(null,58,.05,32,70,.08,35,[.35,.28,.42]);m.box(null,58,.05,13,70,.08,16,[.45,.6,.75]);
      for(const b of TRW){m.box(null,b.x0,0,b.z0,b.x1,1.1,b.z1,[.55,.36,.18]);m.box(null,b.x0+.12,1.1,b.z0+.1,b.x1-.12,1.18,b.z1-.1,[.68,.47,.25]);}
      TRS.forEach((T,k)=>{const o=s.op[k]>0;PT.ring(m,T.x,T.z,TR.near,o?[.6,.6,.6]:[1,.82,.2],.07);m.box(null,T.x-.8,0,T.z-.8,T.x+.8,1.7,T.z+.55,[.42,.45,.52]);
        if(o){m.box(null,T.x-.65,.15,T.z+.4,T.x+.65,1.55,T.z+.58,[.1,.1,.12]);for(let q=0;q<5;q++)m.box(null,T.x-.5+q*.22,.15,T.z+.5,T.x-.34+q*.22,.4+(q%2)*.2,T.z+.7,[1,.82,.2]);m.box(null,T.x+.8,.1,T.z+.5,T.x+.95,1.6,T.z+1.8,[.5,.53,.6]);}
        else{m.box(null,T.x-.7,.1,T.z+.55,T.x+.7,1.6,T.z+.72,[.52,.55,.62]);const b=M.mul(M.tr(T.x,.9,T.z+.75),M.rz(s.g[k]*14));m.box(b,-.32,-.05,0,.32,.05,.1,[1,.82,.2]);m.box(b,-.05,-.32,0,.05,.32,.1,[1,.82,.2]);}
        if(s.g[k]>0){m.box(null,T.x-1,2.2,T.z-.1,T.x+1,2.45,T.z+.1,[.15,.12,.1]);m.box(null,T.x-.95,2.24,T.z+.08,T.x-.95+1.9*s.g[k],2.41,T.z+.14,[.4,.95,.35]);}});
      for(const c of s.sm)if(mt){const a=Math.min(1,(c[2]-t)*1.5);for(let k=0;k<9;k++){const u=k*.7+gt*.4,r=k%3*.8+.2,x=c[0]+Math.cos(u)*r,z=c[1]+Math.sin(u)*r,w=.7+.15*Math.sin(gt*2+k);mt.box(null,x-w,.15+k%2*.4,z-w,x+w,1.3+k%2*.4,z+w,[.85,.85,.9],.32*a);}}
      ctx.pl.forEach((p,i)=>{const bot=ctx.isBot(i),q=bot?s.p[i]:ctx.pos(i);if(!q)return;if(bot)PT.drawBot(m,i,q.x,0,q.z,q.yaw,s.st[i]>0?DIZZY:{walk:q.w});const y=(q.y||0)+2.75,cr=trCrack(t,i);
        if(cr){m.box(null,q.x-.2,y,q.z-.2,q.x+.2,y+.34,q.z+.2,[.95,.78,.2]);m.box(null,q.x-.08,y+.34,q.z-.08,q.x+.08,y+.46,q.z+.08,[.6,.42,.15]);}else{m.box(null,q.x-.26,y,q.z-.26,q.x+.26,y+.1,q.z+.26,[.15,.25,.6]);m.box(null,q.x-.18,y+.1,q.z-.18,q.x+.18,y+.32,q.z+.18,[.25,.45,.95]);}});},
    reward(ctx,res,me){if(res.sc[me]>=100){data().tresor=(data().tresor||0)+1;give('pty_tresor');}}
  });

  /* ============================================================
     54  Riesen-Zombie: einer ist der Riese, die anderen fesseln ihn zusammen.
     An vier Pflöcken liegen Seile. Seil holen, zum Riesen laufen, festmachen. Drei Seile gleichzeitig = gefesselt.
     Der Riese stampft (Springen hilft!) und zerreißt Seile, wenn er am Pflock stampft. Seile reißen auch nach einer Weile.
     ============================================================ */
  const RI={T:75,need:3,s:2.6,life:13,shake:4,reach:2.7,grab:1.6,stR:4.4,wind:.55,cd:2.2,stun:2,inv:.7,brk:3.4,gsp:.62,slow:.16,carry:.86,ride:2.02*2.6};
  const RIP=[{x:54,z:16},{x:74,z:16},{x:54,z:32},{x:74,z:32}];
  const riMe=ctx=>ctx.me>=0&&ctx.st.g===ctx.me&&!PT.auto;
  /* Ein Mensch als Riese reitet oben auf dem Kopf */
  if(G.GROUNDX)G.GROUNDX.push(()=>{const c=PT.ctx;return c&&c.id==='riese'&&PT.onIsle()&&PT.phase!=='res'&&riMe(c)?RI.ride:-99;});
  const riTurn={};                                        // wie oft war wer schon Riese (nur diese Sitzung)
  PT.add({id:'riese',nr:54,name:'Riesen-Zombie',col:'#e0453c',time:RI.T,actName:'Seil festmachen oder stampfen',sight:'top',noRing:true,
    goal:'Einer ist der Riese. Alle anderen fesseln ihn zusammen!',
    short:'Alle zusammen gegen einen Riesen',desc:'Einer von euch ist der Riesen-Zombie! Die anderen holen Seile von den Pflöcken an den Ecken, laufen zum Riesen und machen sie an ihm fest. Hängen drei Seile gleichzeitig an ihm, ist er gefesselt. Aber Vorsicht: Der Riese stampft! Spring hoch, wenn der rote Kreis kommt. Beim Stampfen werden die Seile dünner, und direkt an einem Pflock reißen sie sofort. Der Riese gewinnt, wenn er bis zum Schluss frei bleibt.',
    pc:'Laufen mit W A S D, springen mit der Leertaste. Klick oder E: Seil festmachen. Als Riese: stampfen.',touch:'Laufen mit dem Steuerkreuz, „Sprung“ gegen das Stampfen. „Schlag“: Seil festmachen. Als Riese: stampfen.',
    fmt:v=>(v>=100?'Gewonnen, ':'')+(v%100)+' Punkte',chip(v,i,ctx){return ctx&&ctx.st.g===i?'Riese':v+'';},
    where(ctx,i){const q=ctx.s.p&&ctx.s.p[i];return q&&ctx.st.g===i?{x:q.x,z:q.z,y:RI.ride+.6}:q;},
    startPos(ctx,i){if(i===ctx.st.g)return{x:FC.x,z:FC.z,y:RI.ride,yaw:PI};const k=ctx.pl.map((p,j)=>j).filter(j=>j!==ctx.st.g).indexOf(i);return{x:59+k*5,z:33.5,yaw:0};},
    start(ctx){const n=ctx.pl.length,key=p=>p.bot?'bot':String(p.id),w=ctx.pl.map(p=>(riTurn[key(p)]||0)*(p.bot?.34:1)+(p.bot?rnd(0,.4):.5+rnd(0,.4)));let g=0;w.forEach((v,i)=>{if(v<w[g])g=i;});riTurn[key(ctx.pl[g])]=(riTurn[key(ctx.pl[g])]||0)+1;ctx.st.g=g;
      ctx.s.p=ctx.pl.map((p,i)=>{const q=this.startPos(ctx,i);return{x:q.x,z:q.z,y:0,yaw:PI,w:0};});
      ctx.s.r=RIP.map(()=>[0,-1,0]);                      // Seil je Pflock: [0 frei, 1 getragen, 2 fest], wer, reißt um
      ctx.s.st=new Array(n).fill(0);ctx.s.sw=-9;ctx.s.ls=-9;ctx.s.won=0;
      ctx.H={iv:new Array(n).fill(0),pend:0,wt:0};ctx.B=ctx.pl.map(()=>({r:rnd(.2,.6),j:0,k:-1,t:0,a:rnd(0,6)}));},
    enter(){},leave(){P.pose=null;},
    ropes:s=>s.r.filter(q=>q[0]===2).length,
    carry:(s,i)=>s.r.findIndex(q=>q[0]===1&&q[1]===i),
    stomp(ctx){const s=ctx.s,H=ctx.H,t=ctx.t;if(s.won||t-s.ls<RI.cd||H.pend>0)return false;s.ls=+t.toFixed(2);H.pend=RI.wind;ctx.fx({k:'wind'});return true;},
    boom(ctx){const s=ctx.s,H=ctx.H,g=ctx.st.g,q=ctx.pos(g);if(!q)return;s.sw=+ctx.t.toFixed(2);ctx.fx({k:'boom',x:q.x,z:q.z});
      ctx.pl.forEach((p,i)=>{if(i===g||s.st[i]>0||H.iv[i]>0)return;const o=ctx.pos(i);if(!o)return;const dx=o.x-q.x,dz=o.z-q.z,d=hyp(dx,dz)||1;if(d>RI.stR||(o.y||0)>.3)return;
        s.st[i]=RI.stun;H.iv[i]=RI.stun+RI.inv;s.sc[g]++;const k=this.carry(s,i);if(k>=0)s.r[k]=[0,-1,0];ctx.fx({k:'hit',i,x:o.x,z:o.z});
        if(ctx.isBot(i)){const b=s.p[i];b.x=clamp(b.x+dx/d*2,FIELD.x0+.5,FIELD.x1-.5);b.z=clamp(b.z+dz/d*2,FIELD.z0+.5,FIELD.z1-.5);}else ctx.fx({k:'kick',i,vx:dx/d*14,vz:dz/d*14});});
      s.r.forEach((r,k)=>{if(r[0]===2&&hyp(RIP[k].x-q.x,RIP[k].z-q.z)<RI.brk){s.r[k]=[0,-1,0];s.sc[g]++;ctx.fx({k:'snap',x:RIP[k].x,z:RIP[k].z});}else if(r[0]===2)r[2]=+(r[2]-RI.shake).toFixed(1);});},
    tie(ctx,i,pos){const s=ctx.s,k=this.carry(s,i),q=ctx.pos(ctx.st.g);if(k<0||!pos||!q||s.st[i]>0||s.won||hyp(q.x-pos.x,q.z-pos.z)>RI.reach)return false;
      s.r[k]=[2,i,+(ctx.t+RI.life).toFixed(1)];s.sc[i]+=2;ctx.fx({k:'tie',i,x:q.x,z:q.z,c:this.ropes(s)});if(this.ropes(s)>=RI.need){s.won=1;ctx.H.wt=2.2;ctx.fx({k:'bound',x:q.x,z:q.z});}return true;},
    input(ctx,i,a,v,pos){if(a!=='a')return;if(i===ctx.st.g)this.stomp(ctx);else this.tie(ctx,i,pos);},
    update(ctx,dt){const s=ctx.s,H=ctx.H,t=ctx.t,g=ctx.st.g,gq=ctx.pos(g),n=this.ropes(s);
      if(s.won){H.wt-=dt;if(H.wt<=0)ctx.finish();return;}
      for(let i=0;i<ctx.pl.length;i++){if(s.st[i]>0)s.st[i]=Math.max(0,+(s.st[i]-dt).toFixed(2));if(H.iv[i]>0)H.iv[i]-=dt;}
      if(H.pend>0){H.pend-=dt;if(H.pend<=0){H.pend=0;this.boom(ctx);}}
      s.r.forEach((r,k)=>{if(r[0]===2&&t>r[2]){s.r[k]=[0,-1,0];ctx.fx({k:'snap',x:RIP[k].x,z:RIP[k].z});}});
      ctx.pl.forEach((p,i)=>{const bot=ctx.isBot(i),sk=ctx.skill(i),B=ctx.B[i],b=s.p[i];
        if(i===g){if(!bot){const q=ctx.pos(i);if(q){b.x=+q.x.toFixed(2);b.z=+q.z.toFixed(2);const y=PI-(q.yaw||0);b.w=(b.w||0)+hyp(q.x-(B.lx==null?q.x:B.lx),q.z-(B.lz==null?q.z:B.lz))*1.1;B.lx=q.x;B.lz=q.z;b.yaw=+y.toFixed(2);}return;}
          if(H.pend>0){b.w=b.w;return;}
          /* Riesen-Bot: zu Läufern mit Seil, sonst zu festen Seilen am Pflock */
          let bs=-99,tx=FC.x,tz=FC.z,nd=99;ctx.pl.forEach((o,k)=>{if(k===g||s.st[k]>0)return;const q=ctx.pos(k);if(!q)return;const d=hyp(q.x-b.x,q.z-b.z);nd=Math.min(nd,d);const v=-d+(this.carry(s,k)>=0?5:0);if(v>bs){bs=v;tx=q.x;tz=q.z;}});
          B.t-=dt;if(n>=2||B.k>=0){if(B.k<0||s.r[B.k][0]!==2){B.k=-1;let bd=99;s.r.forEach((r,k)=>{if(r[0]!==2)return;const d=hyp(RIP[k].x-b.x,RIP[k].z-b.z);if(d<bd){bd=d;B.k=k;}});}if(B.k>=0&&Math.random()<.9){tx=RIP[B.k].x;tz=RIP[B.k].z;}}
          const d=PT.moveTo(b,tx,tz,(1.8+2.2*sk)*(1-RI.slow*n),dt);b.x=clamp(b.x,FIELD.x0+1.4,FIELD.x1-1.4);b.z=clamp(b.z,FIELD.z0+1.4,FIELD.z1-1.4);
          B.r-=dt;if(B.r<=0&&(nd<RI.stR-.4||n>0||(B.k>=0&&d<RI.brk-1))){B.r=rnd(.1,.8)*(1.5-sk);this.stomp(ctx);}return;}
        /* Seil aufheben (alle) */
        const q=bot?b:ctx.pos(i);if(!q)return;const ck=this.carry(s,i);
        if(ck<0&&s.st[i]<=0)for(let k=0;k<4;k++)if(s.r[k][0]===0&&hyp(RIP[k].x-q.x,RIP[k].z-q.z)<RI.grab){s.r[k]=[1,i,0];ctx.fx({k:'rope',i,x:q.x,z:q.z});break;}
        if(!bot)return;
        if(B.j>0){B.j-=dt;b.y=+(Math.sin(clamp(1-B.j/.62,0,1)*PI)*1.05).toFixed(2);}else b.y=0;
        if(s.st[i]>0||!gq){b.w=0;return;}
        if(H.pend>0&&H.pend<.42&&B.jp!==s.ls&&hyp(gq.x-b.x,gq.z-b.z)<RI.stR+.6){B.jp=s.ls;if(Math.random()<.3+.3*sk)B.j=.62;}
        const sp=(2.7+1.2*sk)*(ck>=0?RI.carry:1),gd=hyp(gq.x-b.x,gq.z-b.z);
        if(ck>=0){const ready=t-s.ls>.7&&t-s.ls<RI.cd-.3||n>=RI.need-1||Math.random()<.01;if(gd>RI.stR+1.2||ready||B.go>0){B.go=ready?1.4:(B.go||0)-dt;PT.moveTo(b,gq.x,gq.z,sp,dt);}else{B.a+=dt*.6;PT.moveTo(b,gq.x+Math.cos(B.a+i)*(RI.stR+1.6),gq.z+Math.sin(B.a+i)*(RI.stR+1.6),sp,dt);}
          if(gd<RI.reach-.4){B.r-=dt;if(B.r<=0){B.r=rnd(.15,.7)*(1.5-sk);this.tie(ctx,i,b);}}}
        else{let best=-1,bd=99;s.r.forEach((r,k)=>{if(r[0]!==0)return;let v=hyp(RIP[k].x-b.x,RIP[k].z-b.z)+Math.max(0,7-hyp(RIP[k].x-gq.x,RIP[k].z-gq.z))*1.5;ctx.pl.forEach((o,j)=>{if(j===i||j===g||this.carry(s,j)>=0)return;const w=ctx.pos(j);if(w&&hyp(w.x-RIP[k].x,w.z-RIP[k].z)<hyp(b.x-RIP[k].x,b.z-RIP[k].z))v+=6;});if(v<bd){bd=v;best=k;}});
          if(best>=0)PT.moveTo(b,RIP[best].x,RIP[best].z,sp,dt);else{B.a+=dt*.5;PT.moveTo(b,gq.x+Math.cos(B.a+i)*7,gq.z+Math.sin(B.a+i)*6,sp,dt);}}
        b.x=clamp(b.x,FIELD.x0+.5,FIELD.x1-.5);b.z=clamp(b.z,FIELD.z0+.5,FIELD.z1-.5);});
      },
    end(ctx){const s=ctx.s,g=ctx.st.g;return ctx.pl.map((p,i)=>Math.min(99,s.sc[i])+((i===g)===!s.won?100:0));},
    local(ctx){const s=ctx.s,me=ctx.me,t=ctx.t;if(!s.r)return;const g=ctx.st.g,n=this.ropes(s);
      remotePose(ctx,i=>s.st[i]>0?DIZZY:i===g?{la:-1,ra:-1}:this.carry(s,i)>=0?{la:-1.4,ra:-1.4}:null);if(me<0)return;
      const ck=this.carry(s,me);
      if(!PT.auto){if(me===g){G.MOD.pSpeed*=RI.gsp*(1-RI.slow*n);if(s.won||t-s.ls<RI.wind)P.root=Math.max(P.root||0,.1);}else if(ck>=0)G.MOD.pSpeed*=RI.carry;if(s.st[me]>0)P.root=Math.max(P.root||0,.12);}
      P.pose=s.st[me]>0?DIZZY:me===g?{la:-1,ra:-1}:ck>=0?{la:-1.4,ra:-1.4}:null;
      const gq=ctx.pos(g),near=gq&&hyp(gq.x-P.x,gq.z-P.z)<RI.reach,rp='Seile am Riesen: <b>'+'●'.repeat(n)+'○'.repeat(Math.max(0,RI.need-n))+'</b>';
      ctx.ui('<div class="ptSmall'+(s.st[me]>0?' bad':'')+'">'+(s.won?'<b>Der Riese ist gefesselt!</b>':me===g?'<b style="color:#ff8a7a">Du bist der RIESE!</b> '+(t-s.ls<RI.cd?'Gleich wieder stampfen …':'Stampfen bereit!')+' · '+rp:s.st[me]>0?'Autsch! Spring beim nächsten Stampfen hoch.':ck>=0?(near?'<b>Jetzt festmachen!</b>':'Bring das Seil zum Riesen!')+' · '+rp:'Hol ein Seil von einem Pflock! · '+rp)+'</div>');},
    onEv(ctx,ev){const me=ev.i===ctx.me;
      if(ev.k==='wind'){G.beep(90,.5,'sawtooth',.05,60);}
      else if(ev.k==='boom'){G.noise(.5,.2,160);for(let k=0;k<8;k++){const a=k*PI/4;G.puff(ev.x+Math.cos(a)*RI.stR*.7,.3,ev.z+Math.sin(a)*RI.stR*.7,[.75,.65,.45],5);}}
      else if(ev.k==='hit'){G.puff(ev.x,1.2,ev.z,[1,.8,.4],10);if(me){G.toast('Bumm! Umgeworfen.');if(!PT.auto)P.root=Math.max(P.root||0,RI.stun);}else if(ctx.st.g===ctx.me)G.floatText(ev.x,2.4,ev.z,'+1','gain');}
      else if(ev.k==='rope'){if(me){G.beep(520,.1,'triangle',.04);G.floatText(ev.x,2.4,ev.z,'Seil!','gain');}}
      else if(ev.k==='tie'){G.beep(500+ev.c*160,.18,'triangle',.05);G.floatText(ev.x,6,ev.z,ev.c+' von '+RI.need+' Seilen!','gain');}
      else if(ev.k==='snap'){G.noise(.15,.12,2600);G.floatText(ev.x,2,ev.z,'Ratsch! Gerissen!','dmg');}
      else if(ev.k==='bound'){G.banner('Gefesselt! Der Riese fällt um!');G.noise(.7,.2,140);[523,659,784,1047].forEach((f,i)=>setTimeout(()=>G.beep(f,.15,'triangle',.05),i*130));}},
    render(ctx,m,mt){const s=ctx.s,g=ctx.st.g;if(!s.r||g==null)return;const t=ctx.t,gt=G.time,bot=ctx.isBot(g),gp=s.p[g],lq=bot||g!==ctx.me?gp:{x:P.x,z:P.z,yaw:PI-P.yaw,w:P.walkT*1.1};
      const wn=t-s.ls,wind=wn>=0&&wn<RI.wind;
      /* Pflöcke und Seile */
      const rope=(ax,ay,az,bx,by,bz,sag)=>{const n=12;for(let k=0;k<n;k++){const f=u=>[ax+(bx-ax)*u,ay+(by-ay)*u-Math.sin(u*PI)*sag,az+(bz-az)*u],a=f(k/n),b=f((k+1)/n),x=(a[0]+b[0])/2,y=(a[1]+b[1])/2,z=(a[2]+b[2])/2,dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],l=hyp(dx,dz),L=hyp(l,dy)/2+.03;m.box(M.mul(M.tr(x,y,z),M.mul(M.ry(Math.atan2(dx,dz)),M.rx(-Math.atan2(dy,l)))),-.07,-.07,-L,.07,.07,L,k%2?[.85,.68,.38]:[.72,.55,.28]);}};
      RIP.forEach((p,k)=>{const r=s.r[k];m.box(null,p.x-.28,0,p.z-.28,p.x+.28,1.3,p.z+.28,[.5,.33,.17]);m.box(null,p.x-.36,1.3,p.z-.36,p.x+.36,1.5,p.z+.36,r[0]===2?[.4,.9,.35]:[.9,.75,.25]);
        if(r[0]===0){for(let q=0;q<3;q++)m.box(null,p.x-.45,.35+q*.2,p.z-.45,p.x+.45,.47+q*.2,p.z+.45,[.85,.68,.38]);PT.ring(m,p.x,p.z,RI.grab-.3+Math.sin(gt*4)*.08,[1,.9,.4],.06);}
        else if(r[0]===1){const q=ctx.pos(r[1]);if(q)rope(p.x,1,p.z,q.x,(q.y||0)+1.1,q.z,.7);}
        else{const bl=r[2]-t<4&&Math.sin(gt*14)>0;if(!bl)rope(p.x,1,p.z,lq.x,s.won?.8:3,lq.z,.2);}});
      /* Riese */
      const col={leg:[.32,.25,.42],arm:[.42,.68,.34],body:PRGB[g%4],head:[.42,.68,.34]},S=RI.s;
      if(s.won){const b=M.mul(M.tr(lq.x,.65,lq.z),M.mul(M.ry(lq.yaw||0),M.rx(-PI/2)));m.box(b,-.75,0,-.4,.75,3.8,.4,PRGB[g%4]);m.box(b,-.65,3.8,-.6,.65,5.1,.6,col.head);for(let k=0;k<6;k++)m.box(b,-.85,.5+k*.55,-.5,.85,.7+k*.55,.5,[.85,.68,.38]);}
      else{const up=wind?Math.sin(wn/RI.wind*PI)*.5:0;PT.drawZ(m,lq.x,up,lq.z,lq.yaw||0,{s:S,col,walk:(lq.w||0)*.5,la:wind?-2.8:undefined,ra:wind?-2.8:undefined,hat:bot?PRGB[g%4]:null});for(let k=0;k<this.ropes(s);k++)m.box(M.mul(M.tr(lq.x,up,lq.z),M.ry(lq.yaw||0)),-.86,2.2+k*.5,-.5,.86,2.4+k*.5,.5,[.85,.68,.38]);}
      if(wind&&mt){const u=wn/RI.wind;for(let k=0;k<28;k++){const a=k/28*2*PI,x=lq.x+Math.cos(a)*RI.stR,z=lq.z+Math.sin(a)*RI.stR;m.box(null,x-.22,.05,z-.22,x+.22,.12,z+.22,[1,.25,.15]);}mt.box(null,lq.x-RI.stR*u*.7,.05,lq.z-RI.stR*u*.7,lq.x+RI.stR*u*.7,.08,lq.z+RI.stR*u*.7,[1,.3,.2],.3);}
      const bt=t-s.sw;if(bt>=0&&bt<.5){const r=1+bt*2*RI.stR;for(let k=0;k<32;k++){const a=k/32*2*PI,x=lq.x+Math.cos(a)*r,z=lq.z+Math.sin(a)*r;m.box(null,x-.2,0,z-.2,x+.2,.5*(1-bt*2)+.1,z+.2,[.8,.7,.5]);}}
      ctx.pl.forEach((p,i)=>{if(i===g)return;const b=ctx.isBot(i),q=b?s.p[i]:ctx.pos(i);if(!q)return;PT.ring(m,q.x,q.z,.55,PRGB[i%4],.05);if(b)PT.drawBot(m,i,q.x,q.y||0,q.z,q.yaw,s.st[i]>0?DIZZY:{walk:q.w,la:this.carry(s,i)>=0?-1.4:undefined,ra:this.carry(s,i)>=0?-1.4:undefined});
        if(s.st[i]>0)for(let k=0;k<3;k++){const a=gt*4+k*2.1;m.box(null,q.x+Math.sin(a)*.5-.08,2.6,q.z+Math.cos(a)*.5-.08,q.x+Math.sin(a)*.5+.08,2.76,q.z+Math.cos(a)*.5+.08,[1,.9,.3]);}});},
    reward(ctx,res,me){if(res.sc[me]>=100){const d=data();if(ctx.st.g===me){d.riese=(d.riese||0)+1;give('pty_riese');}else{d.fessler=(d.fessler||0)+1;give('pty_fessler');}}}
  });

  /* ============================================================
     55  Drachen-Rennen: drei Runden um die Insel fliegen. Ringe geben Schwung und Turbo, Feuerbälle bremsen.
     Jedes Gerät fliegt seinen eigenen Drachen (u Strecke, o seitlich, h Höhe) und meldet ihn etwa 10-mal pro Sekunde.
     Feuerbälle wandern nach fester Formel, sind also überall gleich.
     ============================================================ */
  const DR={T:80,laps:3,v:12.5,boost:4.5,boostT:1,turbo:8,turboT:2.2,need:3,slow:4,slowT:1.5,inv:1.6,side:7,vert:5.5,oM:5,h0:6,h1:13.5,rings:12,balls:15,ringR:1.75,ballR:1.35,cx:64,cz:28,rx:36,rz:23,fin:10000};
  const DRT=(()=>{const N=360,a=[];let L=0,px,pz;for(let k=0;k<=N;k++){const w=k/N*2*PI,x=DR.cx+DR.rx*Math.sin(w),z=DR.cz+DR.rz*Math.cos(w);if(k)L+=hyp(x-px,z-pz);a.push({x,z,l:L});px=x;pz=z;}return{a,L,N};})();
  const DLEN=DRT.L,DTOT=DLEN*DR.laps;
  const dmod=u=>((u%DLEN)+DLEN)%DLEN;
  /* Punkt der Strecke: u entlang, o seitlich (rechts positiv), h Höhe */
  function drAt(u,o,h){const q=dmod(u),a=DRT.a;let lo=0,hi=DRT.N;while(hi-lo>1){const c=(lo+hi)>>1;if(a[c].l<=q)lo=c;else hi=c;}const A=a[lo],B=a[hi],f=(q-A.l)/((B.l-A.l)||1),x=A.x+(B.x-A.x)*f,z=A.z+(B.z-A.z)*f;
    const w0=Math.atan2(A.x-DR.cx,(A.z-DR.cz)*DR.rx/DR.rz),w=w0+f*2*PI/DRT.N,dx=DR.rx*Math.cos(w),dz=-DR.rz*Math.sin(w),l=hyp(dx,dz),fx=dx/l,fz=dz/l;return{x:x-fz*o,z:z+fx*o,y:h,yaw:Math.atan2(fx,-fz)};}
  const drBall=(b,t)=>{const s=Math.sin(t*b[4]+b[5])*b[3];return b[6]?{o:b[1],h:clamp(b[2]+s,DR.h0,DR.h1)}:{o:clamp(b[1]+s,-DR.oM,DR.oM),h:b[2]};};
  let DL=null;
  PT.add({id:'drachen',nr:55,name:'Drachen-Rennen',col:'#ff6a3d',ui:true,time:DR.T,drawBots:true,noStage:true,
    get spots(){return[0,1,2,3].map(i=>{const q=drAt(0,-3+i*2,9);return{x:q.x,z:q.z,y:q.y,yaw:q.yaw};});},
    cam(ctx){const i=ctx.me>=0?ctx.me:0,d=(i===ctx.me&&DL&&!PT.auto)?DL:ctx.s.d&&ctx.s.d[i];if(!d)return{x:64,y:14,z:60,yaw:0,pitch:-.2};
      const u=d.x!=null?d.x:0,q=drAt(u-7.5,(d.z||0)*.75,0),f=drAt(u+5,(d.z||0)*.75,0);return{x:q.x,y:(d.y||9)*.8+4.3,z:q.z,yaw:Math.atan2(f.x-q.x,-(f.z-q.z)),pitch:-.17};},
    goal:'Flieg durch die Ringe und sei als Erster im Ziel.',
    short:'Drachen fliegen, Ringe holen, Feuerbällen ausweichen',desc:'Du fliegst auf einem Drachen drei Runden um die Party-Insel. Jeder Ring gibt Schwung. Mit drei Ringen ist dein Turbo voll! Weich den Feuerbällen aus, sie bremsen dich. Wer zuerst im Ziel ist, gewinnt.',
    pc:'Lenken mit W A S D oder den Pfeiltasten (hoch, runter, links, rechts). Turbo mit der Leertaste.',touch:'Lenken: Finger links auf das Lenk-Feld legen und schieben. Turbo mit dem Knopf rechts.',
    keys:{Space:'t',Enter:'t'},
    fmt:v=>v>=DR.fin?'im Ziel nach '+(DR.T-(v-DR.fin)/10).toFixed(1)+' s':v+' m',
    chip(v,i,ctx){return v>=DR.fin?'Ziel':'Runde '+Math.min(DR.laps,Math.floor(v/DLEN)+1);},
    where(ctx,i){const d=ctx.s.d&&ctx.s.d[i];if(!d)return null;const me=ctx.me>=0?(DL&&!PT.auto?DL:ctx.s.d[ctx.me]):ctx.s.d[0],df=d.x-me.x;if(df<-6||df>70)return{hide:true};const q=drAt(d.x,d.z,d.y);return{x:q.x,z:q.z,y:q.y-.4};},
    start(ctx){const r=[],b=[];let o=0,h=9;for(let k=0;k<DR.rings;k++){o=clamp(o+rnd(-4,4),-4,4);h=clamp(h+rnd(-2.6,2.6),DR.h0+1,DR.h1-1);r.push([+((k+.8)*DLEN/DR.rings).toFixed(1),+o.toFixed(1),+h.toFixed(1)]);}
      for(let k=0;k<DR.balls;k++){const q=r[k%DR.rings],u=k<DR.rings?q[0]-DLEN/DR.rings/2:r[(k*5)%DR.rings][0]-DLEN/DR.rings*.25;if(u<14)continue;b.push([+u.toFixed(1),+rnd(-3,3).toFixed(1),+rnd(7.5,12).toFixed(1),+rnd(1.5,3.5).toFixed(1),+rnd(.9,1.8).toFixed(2),+rnd(0,6).toFixed(1),Math.random()<.4?1:0]);}
      ctx.st.r=r;ctx.st.b=b;const n=ctx.pl.length;ctx.s.d=ctx.pl.map((p,i)=>({x:0,z:-3+i*2,y:9}));ctx.s.f=new Array(n).fill(0);ctx.s.tb=new Array(n).fill(0);
      ctx.B=ctx.pl.map((p,i)=>this.mk(-3+i*2));ctx.H={tg:ctx.pl.map(()=>null)};},
    mk:o=>({x:0,z:o,y:9,vz:0,vy:0,v:0,b:0,tb:0,sl:0,iv:2,e:0,got:{},rc:0,sx:0,sy:0,ex:0,ey:0,et:0,fin:0}),
    /* Ein Schritt für einen Drachen q: sx, sy lenken (−1 bis 1). ev(name) meldet Ring und Treffer */
    fly(ctx,q,dt,t,mul,ev){if(q.b>0)q.b-=dt;if(q.tb>0)q.tb-=dt;if(q.sl>0)q.sl-=dt;if(q.iv>0)q.iv-=dt;
      const want=(q.sl>0?DR.slow:DR.v*mul+(q.tb>0?DR.turbo:0)+(q.b>0?DR.boost:0));q.v+=(want-q.v)*Math.min(1,dt*(q.sl>0?6:2.2));
      const k=Math.min(1,dt*7);q.vz+=(q.sx*DR.side-q.vz)*k;q.vy+=(q.sy*DR.vert-q.vy)*k;q.z=clamp(q.z+q.vz*dt,-DR.oM,DR.oM);q.y=clamp(q.y+q.vy*dt,DR.h0,DR.h1);
      const u0=q.x;q.x+=q.v*dt;const lap=Math.floor(q.x/DLEN);
      ctx.st.r.forEach((r,j)=>{for(const L of[lap-1,lap]){if(L<0)continue;const u=r[0]+L*DLEN;if(u0<u&&q.x>=u){const id=L*100+j;if(!q.got[id]&&hyp(r[1]-q.z,r[2]-q.y)<DR.ringR){q.got[id]=1;q.rc++;q.b=DR.boostT;q.e=Math.min(DR.need,q.e+1);ev('ring',r);}}}});
      if(q.iv<=0)for(const b of ctx.st.b){let du=dmod(q.x)-b[0];if(du>DLEN/2)du-=DLEN;if(Math.abs(du)>1.1)continue;const p=drBall(b,t);if(hyp(p.o-q.z,p.h-q.y)<DR.ballR){q.sl=DR.slowT;q.tb=0;q.b=0;q.iv=DR.slowT+DR.inv;q.e=Math.max(0,q.e-1);ev('ball',b);break;}}
      if(!q.fin&&q.x>=DTOT){q.fin=+Math.max(.1,t).toFixed(2);ev('fin');}},
    enter(ctx){DL=ctx.me>=0?this.mk(-3+ctx.me*2):null;const self=this,el=ctx.el,K={KeyW:[0,1],ArrowUp:[0,1],KeyS:[0,-1],ArrowDown:[0,-1],KeyA:[-1,0],ArrowLeft:[-1,0],KeyD:[1,0],ArrowRight:[1,0]},dn={};let pid=null;
      const upd=()=>{if(!DL)return;let x=0,y=0;for(const c in dn)if(dn[c]){x+=K[c][0];y+=K[c][1];}DL.kx=clamp(x,-1,1);DL.ky=clamp(y,-1,1);};
      const kd=e=>{if(!K[e.code]||PT.ctx!==ctx||G.state!=='modal')return;e.preventDefault();dn[e.code]=1;upd();},ku=e=>{if(K[e.code]){dn[e.code]=0;upd();}},bl=()=>{for(const c in dn)dn[c]=0;upd();};
      const mv=e=>{if(pid===null||e.pointerId!==pid||!DL)return;const p=el&&el.querySelector('.drPad');if(!p)return;const r=p.getBoundingClientRect(),R=r.width*.36;let x=(e.clientX-r.left-r.width/2)/R,y=-(e.clientY-r.top-r.height/2)/R;const l=hyp(x,y);if(l>1){x/=l;y/=l;}DL.px=Math.abs(x)<.15?0:x;DL.py=Math.abs(y)<.15?0:y;const b=p.querySelector('b');if(b)b.style.transform='translate('+(x*R).toFixed(0)+'px,'+(-y*R).toFixed(0)+'px)';};
      const pd=e=>{if(e.target.closest&&e.target.closest('.drPad')){e.preventDefault();pid=e.pointerId;mv(e);}},pu=e=>{if(e.pointerId!==pid)return;pid=null;if(DL)DL.px=DL.py=0;const b=el&&el.querySelector('.drPad b');if(b)b.style.transform='';};
      if(el)el.addEventListener('pointerdown',pd);window.addEventListener('pointermove',mv);window.addEventListener('pointerup',pu);window.addEventListener('pointercancel',pu);window.addEventListener('blur',bl);document.addEventListener('keydown',kd,true);document.addEventListener('keyup',ku,true);
      ctx._off=()=>{if(el)el.removeEventListener('pointerdown',pd);window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',pu);window.removeEventListener('pointercancel',pu);window.removeEventListener('blur',bl);document.removeEventListener('keydown',kd,true);document.removeEventListener('keyup',ku,true);};},
    leave(ctx){if(ctx._off)ctx._off();ctx._off=null;DL=null;P.pose=null;},
    localAct(ctx,a){if(a!=='t')return false;if(!DL||PT.auto)return true;if(DL.e>=DR.need&&DL.sl<=0&&!DL.fin){DL.e=0;DL.tb=DR.turboT;G.noise(.6,.14,1200);G.beep(200,.6,'sawtooth',.04,500);}else G.beep(170,.06,'triangle',.02);return true;},
    input(ctx,i,a,v){if(a!=='m'||!Array.isArray(v))return;const s=ctx.s,n=v.map(Number);if(n.some(q=>!Number.isFinite(q))||s.f[i])return;const H=ctx.H;H.tg[i]={x:clamp(n[0],0,DTOT+30),z:clamp(n[1],-DR.oM,DR.oM),y:clamp(n[2],0,20),v:clamp(n[3],0,40)};s.tb[i]=n[4]?1:0;if(n[5]>0&&n[0]>=DTOT)this.goal(ctx,i,n[5]);},
    goal(ctx,i,t){if(ctx.s.f[i])return;ctx.s.f[i]=+t.toFixed(2);ctx.fx({k:'fin',i,c:ctx.s.f.filter(v=>v>0).length});},
    update(ctx,dt){const s=ctx.s,H=ctx.H,t=ctx.t;
      ctx.pl.forEach((p,i)=>{const d=s.d[i];
        if(ctx.isBot(i)){const q=ctx.B[i],sk=ctx.skill(i);q.et-=dt;if(q.et<=0){q.et=rnd(.5,1.1);const er=2.6*(1-sk);q.ex=rnd(-er,er);q.ey=rnd(-er,er)*.7;q.av=Math.random()<.25+.7*sk;}
          let r=null,bd=1e9;const m=dmod(q.x);for(const w of ctx.st.r){let du=w[0]-m;if(du<0)du+=DLEN;if(du<bd){bd=du;r=w;}}
          let tz=r[1]+q.ex,ty=r[2]+q.ey;if(q.av)for(const b of ctx.st.b){let du=b[0]-m;if(du<0)du+=DLEN;if(du>13)continue;const w=drBall(b,t+du/Math.max(6,q.v)),dz=q.z-w.o,dy=q.y-w.h;if(hyp(dz,dy)<2.6){tz=q.z+(dz>=0?3:-3);ty=q.y+(dy>=0?2:-2);if(Math.abs(tz)>DR.oM)tz=q.z-(dz>=0?6:-6);}}
          q.sx=clamp((tz-q.z)*.9,-1,1);q.sy=clamp((ty-q.y)*.9,-1,1);if(q.e>=DR.need&&Math.random()<dt*(.3+sk)){q.e=0;q.tb=DR.turboT;}
          if(!q.fin||q.x<DTOT+25)this.fly(ctx,q,q.fin?Math.min(dt,.02):dt,t,.84+.14*sk,(k)=>{if(k==='fin')this.goal(ctx,i,q.fin);});d.x=+q.x.toFixed(2);d.z=+q.z.toFixed(2);d.y=+q.y.toFixed(2);s.tb[i]=q.tb>0?1:0;}
        else{const g=H.tg[i];if(g){g.x+=g.v*dt;const k=i===ctx.me?1:Math.min(1,dt*9);d.x+=(g.x-d.x)*k;d.z+=(g.z-d.z)*k;d.y+=(g.y-d.y)*k;}}
        s.sc[i]=s.f[i]?DR.fin+Math.round((DR.T-s.f[i])*10):Math.round(Math.min(DTOT-1,Math.max(0,d.x)));});
      const hum=ctx.pl.map((p,i)=>i).filter(i=>!ctx.isBot(i));if((hum.length?hum:ctx.pl.map((p,i)=>i)).every(i=>s.f[i]>0)){H.w=(H.w||0)+dt;if(H.w>1.8)ctx.finish();}},
    local(ctx,dt){const s=ctx.s;if(!s.d)return;const me=ctx.me,t=ctx.t;remotePose(ctx,()=>({la:-1.3,ra:-1.3,ll:-1.2,rl:-1.2}));if(me<0){ctx.ui('');return;}
      if(DL&&!PT.auto){DL.sx=clamp((DL.kx||0)+(DL.px||0),-1,1);DL.sy=clamp((DL.ky||0)+(DL.py||0),-1,1);
        if(!DL.fin||DL.x<DTOT+25)this.fly(ctx,DL,dt,t,1,(k)=>{
          if(k==='ring'){G.beep(880+DL.e*120,.1,'triangle',.05);DL.fb='Ring!';DL.ft=.7;if(DL.e>=DR.need&&!DL.full){DL.full=1;G.toast('Turbo ist voll!');}}
          else if(k==='ball'){G.noise(.4,.18,400);DL.fb='Autsch!';DL.ft=1;}});
        if(DL.e<DR.need)DL.full=0;if(DL.ft>0)DL.ft-=dt;DL.st=(DL.st||0)-dt;if(DL.st<=0||(DL.fin&&!DL.sent)){DL.st=.1;if(DL.fin)DL.sent=1;ctx.act('m',[+DL.x.toFixed(2),+DL.z.toFixed(2),+DL.y.toFixed(2),+DL.v.toFixed(1),DL.tb>0?1:0,DL.fin]);}}
      const d=DL&&!PT.auto?DL:s.d[me],q=drAt(d.x,d.z,d.y);P.x=q.x;P.z=q.z;P.y=q.y+.45;P.vy=0;P.kx=P.kz=0;P.yaw=q.yaw;P.pitch=-.1;P.pose={la:-1.3,ra:-1.3,ll:-1.2,rl:-1.2};
      const pos=1+s.d.filter((o,i)=>i!==me&&(s.f[i]&&!s.f[me]||(!s.f[me]&&o.x>d.x)||(s.f[i]&&s.f[me]&&s.f[i]<s.f[me]))).length,e=DL?DL.e:0,fin=s.f[me]>0;
      panel(ctx,'<div class="ptDr"><div class="drPad"><b></b></div><div class="mi" data-k="i"></div><button type="button" class="drTb" data-pa="t">Turbo</button></div>',
        {i:fin?'<b class="ok">Im Ziel! Platz '+pos+'</b>':'Platz <b>'+pos+'</b> · Runde <b>'+Math.min(DR.laps,Math.floor(d.x/DLEN)+1)+'</b> von '+DR.laps+' · Turbo <b>'+'●'.repeat(e)+'○'.repeat(DR.need-e)+'</b>'+(DL&&DL.ft>0?' · <b class="'+(DL.fb==='Ring!'?'ok':'bad')+'">'+DL.fb+'</b>':'')});
      const el=ctx.el;if(el){const b=el.querySelector('.drTb');if(b)b.classList.toggle('hot',e>=DR.need);}},
    onEv(ctx,ev){if(ev.k==='fin'){const me=ev.i===ctx.me;G.beep(988,.25,'triangle',.05);if(me)G.banner('Im Ziel!');else G.toast(ctx.pl[ev.i].name+' ist im Ziel!');}},
    dragon(m,q,c,t,o){const b=M.mul(M.tr(q.x,q.y,q.z),M.mul(M.ry(PI-q.yaw),M.rz(o.roll||0))),d=[c[0]*.65,c[1]*.65,c[2]*.65],fl=Math.sin(t*(o.tb?15:8))*.55;   // Modell schaut nach +z
      m.box(b,-.42,-.35,-1,.42,.35,.9,c);m.box(b,-.3,-.42,-.8,.3,-.35,.8,[.98,.9,.65]);m.box(b,-.2,-.05,.9,.2,.35,1.6,c);m.box(b,-.32,.05,1.5,.32,.6,2.3,c);m.box(b,-.24,.05,2.3,.24,.3,2.6,d);
      for(const s of[-1,1]){m.box(b,s*.2-.07,.45,2.05,s*.2+.07,.62,2.33,[1,1,.85]);m.box(b,s*.22-.06,.6,1.5,s*.22+.06,.95,1.62,[1,.95,.8]);const w=M.mul(b,M.mul(M.tr(s*.4,.2,.1),M.rz(s*fl)));m.box(w,s>0?0:-1.5,-.04,-.5,s>0?1.5:0,.04,.6,d);m.box(w,s>0?1.5:-2.4,-.03,-.7,s>0?2.4:-1.5,.03,.25,c);}
      for(let k=0;k<5;k++){const w=.28-k*.05,x=Math.sin(t*4-k*.7)*.1*k;m.box(b,x-w,-.2,-1.5-k*.5,x+w,.2-k*.03,-1-k*.5,k%2?d:c);}for(let k=0;k<4;k++)m.box(b,-.06,.35,-.9+k*.42,.06,.6,-.68+k*.42,[1,.85,.3]);
      if(o.tb)for(let k=0;k<4;k++){const r=.3-k*.05;m.box(b,-r,-r,-3.6-k*.5-Math.random()*.2,r,r,-3.2-k*.5,k%2?[1,.55,.1]:[1,.9,.3]);}},
    render(ctx,m,mt){const s=ctx.s;if(!s.d||!ctx.st.r)return;const t=ctx.t,gt=G.time,mine=DL&&!PT.auto&&ctx.me>=0,me=mine?DL:s.d[ctx.me>=0?ctx.me:0],mu=dmod(me.x),lap=Math.floor(me.x/DLEN);
      const near=u=>{let du=u-mu;if(du<-12)du+=DLEN;return du<95;};
      ctx.st.r.forEach((r,j)=>{if(!near(r[0]))return;const l=r[0]<mu-12?lap+1:lap,got=mine&&DL.got[l*100+j],q=drAt(r[0],r[1],r[2]),b=M.mul(M.tr(q.x,q.y,q.z),M.ry(PI-q.yaw)),R=DR.ringR,c=got?[.55,.55,.6]:[1.1,.85,.2];
        for(let k=0;k<14;k++){const e=M.mul(b,M.rz(k/14*2*PI));m.box(e,-.42,R-.02,-.12,.42,R+.24,.12,k%2&&!got?[1.2,1,.5]:c);}});
      for(const w of ctx.st.b){if(!near(w[0]))continue;const p=drBall(w,t),q=drAt(w[0],p.o,p.h),r=.62+Math.sin(gt*13+w[5])*.06;m.box(M.mul(M.tr(q.x,q.y,q.z),M.mul(M.ry(gt*3),M.rx(gt*2))),-r*.8,-r*.8,-r*.8,r*.8,r*.8,r*.8,[1.5,.45,.1]);m.box(M.mul(M.tr(q.x,q.y,q.z),M.rz(gt*4)),-r*.5,-r*.5,-r*.95,r*.5,r*.5,r*.95,[1.8,1.2,.3]);if(mt)mt.box(null,q.x-1.05,q.y-1.05,q.z-1.05,q.x+1.05,q.y+1.05,q.z+1.05,[1.5,.4,.1],.22);}
      /* Ziel-Bogen und Boje je Runde */
      {const q=drAt(0,0,0),b=M.mul(M.tr(q.x,0,q.z),M.ry(PI-q.yaw));for(const x of[-7,7])for(let k=0;k<8;k++)m.box(b,x-.35,k*2,-.35,x+.35,k*2+2,.35,k%2?[.95,.95,.95]:[.85,.2,.2]);for(let k=0;k<14;k++)for(let z=0;z<2;z++)m.box(b,-7+k,15.5+z*.8,-.2,-6+k,16.3+z*.8,.2,(k+z)%2?[.1,.1,.1]:[1,1,1]);}
      for(let k=0;k<24;k++){const u=k*DLEN/24;if(!near(u))continue;for(const o of[-7,7]){const q=drAt(u,o,0);m.box(null,q.x-.35,0,q.z-.35,q.x+.35,.8+Math.sin(gt*2+k)*.1,q.z+.35,k%2?[1,.5,.2]:[1,1,1]);}}
      /* Wolken-Fetzen für das Tempo-Gefühl */
      if(mt)for(let k=0;k<16;k++){const u=(k*37.7)%DLEN;if(!near(u))continue;const q=drAt(u,((k*5.3)%15)-7.5,2+(k*3.1)%11);mt.box(null,q.x-.9,q.y-.2,q.z-.9,q.x+.9,q.y+.2,q.z+.9,[1,1,1],.35);}
      ctx.pl.forEach((p,i)=>{const own=i===ctx.me&&mine,d=own?DL:s.d[i];if(!d)return;const q=drAt(d.x,d.z,d.y);if(own)q.y+=0;this.dragon(m,q,PRGB[i%4],gt+i,{tb:own?DL.tb>0:s.tb[i],roll:own?DL.vz*.05:0});if(ctx.isBot(i))PT.drawBot(m,i,q.x,q.y+.05,q.z,PI-q.yaw,{s:.75,la:-1.3,ra:-1.3});});},
    reward(ctx,res,me){if(ctx.s.f[me]>0){data().drachen=(data().drachen||0)+1;give('pty_drachen');}}
  });

  /* ================= Aussehen ================= */
  G.css(`
#ptOv .ptMx .mxT{color:#16120a;border-radius:7px;padding:0 7px}
#ptOv .ptMx .rw{display:flex;gap:10px;justify-content:center}#ptOv .ptMx .gr{flex:1}#ptOv .ptMx .gr small{font-size:13px}
#ptOv .ptMx .gr div{display:flex;gap:4px}#ptOv .ptMx .gr button{flex:1;min-height:58px!important;padding:2px!important;font-size:14px!important;color:#16120a!important;opacity:.6}
#ptOv .ptMx .gr button.on{opacity:1;box-shadow:0 0 0 3px #fff}
#ptOv .ptMx .mt{position:relative;height:22px;border-radius:9px;background:#5a2a2a;border:2px solid #0b0f0c;overflow:hidden;margin:0 0 6px}
#ptOv .ptMx .mt u{position:absolute;top:0;bottom:0;background:#3c8a3c}#ptOv .ptMx .mt i{position:absolute;top:0;bottom:0;width:8px;margin-left:-4px;background:#fff;border-radius:3px}
#ptOv .ptDr{display:flex;align-items:flex-end;justify-content:center;gap:12px;pointer-events:none}
#ptOv .ptDr .mi{background:rgba(20,14,32,.88);border-radius:10px;padding:5px 14px;font-size:16px}#ptOv .ptDr .mi .ok{color:#9fe870}#ptOv .ptDr .mi .bad{color:#ff8a7a}
#ptOv .ptDr .drPad{display:none}#ptOv .ptDr .drTb{pointer-events:auto;min-width:110px;background:#55606e!important;opacity:.75}
#ptOv .ptDr .drTb.hot{background:#ffd24a!important;color:#2a1d00!important;opacity:1;animation:ptHot .3s infinite alternate}
body.touch #ptOv .ptDr{justify-content:space-between}
body.touch #ptOv .ptDr .drPad{display:flex;align-items:center;justify-content:center;pointer-events:auto;touch-action:none;width:148px;height:148px;border-radius:50%;background:rgba(20,26,22,.4);border:3px solid rgba(255,255,255,.55)}
body.touch #ptOv .ptDr .drPad b{width:56px;height:56px;border-radius:50%;background:rgba(255,255,255,.6);pointer-events:none}
body.touch #ptOv .ptDr .mi{font-size:12.5px;padding:3px 10px}body.touch #ptOv .ptDr .drTb{width:104px;height:104px;border-radius:50%!important;min-width:0;font-size:18px!important}
body.touch #ptOv .ptMx .gr button{min-height:50px!important;font-size:12px!important}body.touch #ptOv .ptMx .rw{gap:6px}body.touch #ptOv .ptMx .gr small{font-size:11px}body.touch #ptOv .ptMx .mt{height:16px;margin-bottom:4px}
`);

  /* ================= Sticker und Erfolge ================= */
  try{const A=SH.album;if(A&&A.def){A.def('pty_mixer','Monster-Meister','#7ac74f',true,'Party');A.def('pty_tresor','Tresor-Profi','#d9b13b',false,'Party');
    A.def('pty_riese','Freier Riese','#e0453c',true,'Party');A.def('pty_fessler','Riesen-Fessler','#c9a26a',false,'Party');A.def('pty_drachen','Drachen-Pilot','#ff6a3d',false,'Party');}}catch(e){}
  if(G.achDef){
    G.achDef('ptMixer','Monster-Meister','Gewinne beim Monster-Mixer alle 3 Kämpfe',()=>(data().mixer||0)>=1,2);
    G.achDef('ptTresor','Tresor-Profi','Gewinne Tresor-Knacker mit deinem Team',()=>(data().tresor||0)>=1,2);
    G.achDef('ptRiese','Riesen-Fessler','Fessle den Riesen-Zombie mit den anderen',()=>(data().fessler||0)>=1,2);
    G.achDef('ptDrachen','Drachen-Pilot','Flieg beim Drachen-Rennen ins Ziel',()=>(data().drachen||0)>=1,2);
  }
});
