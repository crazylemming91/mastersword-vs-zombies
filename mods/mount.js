/* mount: Reittier. Ein Pferd oder ein gezähmter Zombie-Wolf, damit die großen Karten schneller gehen.
   Auf- und Absteigen mit Taste H oder dem Handy-Knopf „Reiten“. Nicht im Haus, nicht im Wasser oder in Lava,
   nicht im Sitzen, nicht im Bau-Modus und nicht in versteckten Welten (Arena, Verliese). Kämpfen vom Sattel geht, aber jeder Treffer
   kann einen abwerfen. Der Shop-Abschnitt hängt sich an den Tab des Mods companions (oder legt einen eigenen an).
   Regeln stehen in MODS.md. Für Tests und andere Mods: G.shared.mount (ganz unten). */
MVZ.mod('mount',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const hyp=Math.hypot,clamp=G.clamp,hex=G.hex;

  /* ---------- Werte (Vorschläge, hier leicht zu ändern) ---------- */
  const CFG={
    kinds:[{id:'pferd',name:'Pferd',price:20000,speed:1.6},{id:'wolf',name:'Zombie-Wolf',price:150000,speed:1.9}],
    eye:.85,          /* so hoch sitzt man */
    up:.4,            /* Sekunden fürs Aufsteigen */
    throwChance:.35,  /* Chance, bei einem Treffer abgeworfen zu werden */
    cool:3,           /* Sekunden Sperre nach dem Abwerfen */
    goal:1000         /* Blöcke für den Erfolg „Reiter“ */
  };
  let cur=null,curS=null;
  function D(){
    const S=G.S;
    if(curS!==S||!S.mods||S.mods.mount!==cur){cur=G.data('mount',{own:[false,false],dist:0,tip:false});curS=S;if(!Array.isArray(cur.own))cur.own=[false,false];}
    return cur;
  }
  const kind=()=>{const o=D().own;return o[1]?1:o[0]?0:-1;};
  const kom=v=>String(v).replace('.',',');
  const api={rng:Math.random};

  /* ---------- Zustand ---------- */
  let on=false,upT=0,cool=0,pend=false,pendHp=0,lx=0,lz=0,thrown=0;
  const POSE={la:-.85,ll:-.3,rl:-.3};
  const inHouse=()=>G.inLager(P.x,P.z)&&P.x>3.4&&P.x<12.6&&P.z>55.4&&P.z<63.2;
  const wet=()=>G.tileAt(P.x,P.z)==='W'&&P.y<-.2;
  const building=()=>!!(G.shared.mining&&G.shared.mining.building);
  const nm=()=>{const k=kind();return k<0?'Reittier':CFG.kinds[k].name;};
  function why(){
    if(kind()<0)return'Du hast noch kein Reittier. Im Shop gibt es ein Pferd.';
    if(G.state!=='play')return' ';
    if(G.S.world>=6&&!G.W.main)return'Hier kannst du nicht reiten.';
    if(building())return'Im Bau-Modus kannst du nicht reiten.';
    if(inHouse())return'Im Haus kannst du nicht reiten.';
    if(P.inWater||wet())return G.W.lava?'In der Lava kannst du nicht reiten.':'Im Wasser kannst du nicht reiten.';
    if(P.sit)return'Steh erst auf, dann kannst du reiten.';
    if(cool>0)return'Dein '+nm()+' kommt gleich wieder. Warte noch kurz.';
    return'';
  }
  function off(msg){
    if(!on)return;
    on=false;upT=0;P.eyeUp=0;if(P.pose===POSE)P.pose=null;
    G.puff(P.x,P.y+.8,P.z,[.9,.9,.9],8);G.beep(300,.08,'triangle',.03,-120);
    if(msg)G.toast(msg);
    syncBtn();
  }
  function toggle(){
    if(on){off('');return false;}
    const w=why();if(w){if(w.trim()){G.toast(w);G.SND.no();}return false;}
    const ps=G.shared.pass;if(ps&&ps.dancing){try{ps.stop();}catch(e){}}   /* ein Tanz endet beim Aufsteigen */
    on=true;upT=0;pend=false;lx=P.x;lz=P.z;
    G.puff(P.x,P.y+.9,P.z,[.95,.95,.95],14);G.beep(kind()===1?150:380,.12,kind()===1?'sawtooth':'triangle',.04,kind()===1?-60:160);
    const d=D();if(!d.tip){d.tip=true;G.toast(G.touch?'Du reitest! Tipp noch einmal auf „Reiten“ zum Absteigen.':'Du reitest! Mit H steigst du wieder ab.');}
    syncBtn();
    return true;
  }

  HOOK.update.push(dt=>{
    if(cool>0)cool-=dt;
    const hit=pend&&(G.S.hp+(G.S.bonus||0)<pendHp-1e-6||P.hurt>.44);pend=false;
    if(!on)return;
    const k=kind();
    if(k<0){off('');return;}
    if(G.S.world>=6&&!G.W.main){off('Hier kannst du nicht reiten.');return;}
    if(building()){off('Im Bau-Modus steigst du ab.');return;}
    if(inHouse()){off('Im Haus steigst du ab.');return;}
    if(wet()){off(G.W.lava?'':'Im Wasser steigst du ab.');return;}
    if(P.sit||P.dash>0){off('');return;}
    if(hit&&api.rng()<CFG.throwChance){
      const n=nm();cool=CFG.cool;thrown++;off('Abgeworfen! Dein '+n+' kommt in '+CFG.cool+' Sekunden wieder.');
      G.floatText(P.x,P.y+2.3,P.z,'Abgeworfen!','dmg');G.noise(.15,.1,500);return;
    }
    upT=Math.min(CFG.up,upT+dt);
    const f=upT/CFG.up;P.eyeUp=CFG.eye*f*f*(3-2*f);
    if(G.camMode){if(!P.pose||P.pose===POSE)P.pose=POSE;}else if(P.pose===POSE)P.pose=null;
    if(upT>=CFG.up){
      MOD.pSpeed*=CFG.kinds[k].speed;
      const dd=hyp(P.x-lx,P.z-lz);if(dd<3)D().dist+=dd;
    }
    lx=P.x;lz=P.z;
  });
  /* Treffer merken. Ob er wirklich ankam (Schild, Wächter), zeigt sich im nächsten Frame am Leben. Schaden ohne Quelle (Kälte, Ertrinken) wirft nicht ab. */
  HOOK.incoming.push((d,raw,src)=>{if(on&&d>0&&(!raw||src)&&!pend){pend=true;pendHp=G.S.hp+(G.S.bonus||0);}});
  HOOK.world.push(()=>{on=false;upT=0;pend=false;if(P.pose===POSE)P.pose=null;syncBtn();});
  HOOK.death.push(()=>{on=false;upT=0;pend=false;P.eyeUp=0;if(P.pose===POSE)P.pose=null;syncBtn();});
  if(HOOK.respawn)HOOK.respawn.push(()=>{on=false;upT=0;cool=0;syncBtn();});
  HOOK.hud.push(st=>{syncBtn();if(on)st.push(G.touch?'Du reitest':'Du reitest · H: absteigen');});

  /* ---------- Eingabe: Taste H und Handy-Knopf ---------- */
  document.addEventListener('keydown',e=>{
    if(e.code!=='KeyH'||e.repeat||G.state!=='play'||(e.target&&e.target.tagName==='INPUT'))return;
    toggle();
  });
  G.css('#touch #tMount{right:190px;bottom:28px;width:48px;height:48px;font-size:9px}');
  const tEl=document.createElement('button');
  tEl.id='tMount';tEl.type='button';tEl.textContent='Reiten';tEl.hidden=true;tEl.setAttribute('aria-label','Auf das Reittier steigen oder absteigen');
  (function(){
    const box=G.$('touch');if(!box)return;box.appendChild(tEl);
    tEl.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(G.state==='play')toggle();});
    tEl.addEventListener('contextmenu',e=>e.preventDefault());
  })();
  let bSig='';
  function syncBtn(){
    let has=false;try{has=kind()>=0;}catch(e){}
    const s=(has?1:0)+':'+(on?1:0);if(s===bSig)return;bSig=s;
    tEl.hidden=!has;tEl.classList.toggle('on',on);
  }

  /* =====================================================================
     Aussehen. Die Figuren schauen nach +z, der Reiter sitzt bei z 0, der Sattel liegt bei y 1,6.
     ===================================================================== */
  const C=h=>hex(h),BLK=C('#141414');
  const H={coat:C('#8b5a2b'),dark:C('#33200f'),hoof:C('#1d1612'),sock:C('#efe9dc'),muz:C('#6e431e'),sad:C('#6b2f1f'),sad2:C('#4a1f14'),blank:C('#2f5fa8'),iron:C('#b9bcc0'),rein:C('#2a1a10')};
  const W={fur:C('#6f7d66'),dark:C('#46523f'),light:C('#97a488'),rot:C('#55883a'),flesh:C('#7a2f33'),bone:C('#e8e2cf'),eye:C('#ff2418'),sad:C('#3b2a22'),sad2:C('#241812'),blank:C('#5b1d1d'),iron:C('#8e9196')};
  function leg(mesh,m,x,y,z,w,len,ang,c,fn){const q=M.mul(m,M.mul(M.tr(x,y,z),M.rx(ang)));mesh.box(q,-w,-len,-w,w,0,w,c);if(fn)fn(q);}
  /* a: {sw Beinschwung, t Zeit} */
  function drawHorse(mesh,m,a){
    const s=a.sw,sym=(q,x0,y0,z0,x1,y1,z1,c)=>{mesh.box(q,x0,y0,z0,x1,y1,z1,c);mesh.box(q,-x1,y0,z0,-x0,y1,z1,c);};
    const ft=(sock)=>q=>{if(sock)mesh.box(q,-.09,-.9,-.09,.09,-.62,.09,H.sock);mesh.box(q,-.095,-.9,-.095,.095,-.8,.105,H.hoof);};
    leg(mesh,m,-.14,.9,.5,.085,.9,s,H.coat,ft(true));leg(mesh,m,.14,.9,.5,.085,.9,-s,H.coat,ft(false));
    leg(mesh,m,-.14,.9,-.62,.085,.9,-s,H.coat,ft(false));leg(mesh,m,.14,.9,-.62,.085,.9,s,H.coat,ft(true));
    mesh.box(m,-.22,.85,-.8,.22,1.5,.72,H.coat);
    /* Decke, Sattel, Gurt, Steigbügel */
    mesh.box(m,-.232,1.18,-.4,.232,1.512,.22,H.blank);mesh.box(m,-.19,1.5,-.32,.19,1.6,.16,H.sad);
    mesh.box(m,-.15,1.6,-.32,.15,1.7,-.25,H.sad2);mesh.box(m,-.09,1.6,.13,.09,1.68,.2,H.sad2);mesh.box(m,-.226,.84,-.12,.226,1.18,-.02,H.sad2);
    sym(m,.232,.98,-.08,.25,1.2,-.04,H.sad2);sym(m,.232,.93,-.13,.34,.98,.03,H.iron);
    /* Hals, Mähne, Kopf */
    const n=M.mul(m,M.mul(M.tr(0,1.32,.62),M.rx(.55)));
    mesh.box(n,-.12,0,-.17,.12,.78,.15,H.coat);mesh.box(n,-.04,.04,-.25,.04,.84,-.17,H.dark);
    const h=M.mul(n,M.mul(M.tr(0,.72,.02),M.rx(.85+Math.sin(a.t*1.3)*.03+Math.abs(s)*.08)));
    mesh.box(h,-.115,-.08,-.13,.115,.5,.14,H.coat);mesh.box(h,-.1,.36,-.12,.1,.57,.12,H.muz);
    sym(h,.03,.57,-.04,.075,.576,.03,BLK);sym(h,.115,.06,-.06,.121,.15,.02,BLK);
    mesh.box(h,-.04,.0,-.136,.04,.44,-.13,H.sock);mesh.box(h,-.045,-.1,-.2,.045,.1,-.13,H.dark);sym(h,.045,-.1,-.3,.105,-.02,-.13,H.coat);
    /* Zügel */
    sym(h,.116,.3,-.02,.125,.34,.1,H.rein);mesh.box(h,-.12,.3,-.135,.12,.34,-.13,H.rein);
    /* Schweif */
    const t=M.mul(m,M.mul(M.tr(0,1.42,-.8),M.rx(.3+Math.abs(s)*.5+Math.sin(a.t*2)*.06)));
    mesh.box(t,-.06,-.72,-.06,.06,0,.06,H.dark);mesh.box(t,-.075,-.8,-.075,.075,-.4,.075,H.dark);
  }
  function drawWolf(mesh,m,a){
    const s=a.sw,sym=(q,x0,y0,z0,x1,y1,z1,c)=>{mesh.box(q,x0,y0,z0,x1,y1,z1,c);mesh.box(q,-x1,y0,z0,-x0,y1,z1,c);};
    const paw=q=>{mesh.box(q,-.115,-.85,-.11,.115,-.74,.16,W.dark);mesh.box(q,-.105,-.3,-.16,.105,-.1,-.1,W.dark);};
    leg(mesh,m,-.15,.85,.5,.1,.85,s,W.fur,paw);leg(mesh,m,.15,.85,.5,.1,.85,-s,W.fur,paw);
    leg(mesh,m,-.15,.85,-.62,.1,.85,-s,W.fur,paw);leg(mesh,m,.15,.85,-.62,.1,.85,s,W.fur,paw);
    mesh.box(m,-.225,.8,-.85,.225,1.5,.7,W.fur);mesh.box(m,-.17,.775,-.6,.17,.8,.5,W.light);
    /* struppiges Fell: Zacken auf dem Rücken und an den Seiten */
    for(const z of[-.8,-.64,-.48])mesh.box(m,-.06,1.5,z,.06,1.6+(z===-.64?.06:0),z+.1,W.dark);
    for(const z of[.26,.42,.58])mesh.box(m,-.07,1.5,z,.07,1.64+(z===.42?.07:0),z+.1,W.dark);
    sym(m,.225,1.0,-.74,.29,1.22,-.58,W.dark);sym(m,.225,1.2,.34,.3,1.42,.52,W.dark);sym(m,.225,.86,.1,.275,1.0,.26,W.dark);sym(m,.225,1.3,-.56,.27,1.44,-.44,W.light);
    /* Zombie: offene Stelle mit Rippen rechts, grüner Fleck links */
    mesh.box(m,.226,.92,-.34,.233,1.14,.06,W.flesh);for(let i=0;i<3;i++)mesh.box(m,.23,.94,-.3+i*.13,.24,1.12,-.25+i*.13,W.bone);
    mesh.box(m,-.233,1.0,-.2,-.226,1.3,.2,W.rot);mesh.box(m,-.233,.9,.36,-.226,1.06,.56,W.rot);
    /* Decke und Sattel */
    mesh.box(m,-.236,1.2,-.38,.236,1.512,.2,W.blank);mesh.box(m,-.19,1.5,-.3,.19,1.6,.16,W.sad);
    mesh.box(m,-.15,1.6,-.3,.15,1.7,-.24,W.sad2);mesh.box(m,-.09,1.6,.12,.09,1.68,.19,W.sad2);mesh.box(m,-.23,.79,-.12,.23,1.2,-.02,W.sad2);
    sym(m,.236,.98,-.08,.254,1.2,-.04,W.sad2);sym(m,.236,.93,-.13,.34,.98,.03,W.iron);
    /* Hals mit Kragen */
    const n=M.mul(m,M.mul(M.tr(0,1.28,.6),M.rx(.8)));
    mesh.box(n,-.19,0,-.2,.19,.56,.2,W.fur);sym(n,.19,.08,-.12,.26,.42,.1,W.dark);mesh.box(n,-.06,.08,-.3,.06,.5,-.2,W.dark);mesh.box(n,-.12,.1,.2,.12,.4,.25,W.light);
    /* Kopf: rote Augen, Schnauze, Zähne, spitze Ohren (eins ist angefressen) */
    const h=M.mul(m,M.mul(M.tr(0,1.62,.95),M.rx(Math.sin(a.t*1.7)*.03-Math.abs(s)*.05)));
    mesh.box(h,-.21,-.05,-.1,.21,.4,.4,W.fur);sym(h,.21,0,.02,.275,.18,.2,W.dark);
    mesh.box(h,-.12,-.03,.4,.12,.17,.76,W.light);mesh.box(h,-.055,.1,.76,.055,.18,.79,BLK);mesh.box(h,-.1,-.11,.36,.1,-.03,.7,W.dark);
    sym(h,.065,-.1,.6,.105,-.03,.67,W.bone);sym(h,.03,-.09,.705,.06,-.03,.745,W.bone);
    sym(h,.06,.2,.4,.175,.29,.412,W.eye);sym(h,.21,.2,.28,.216,.29,.4,W.eye);sym(h,.04,.29,.4,.2,.34,.425,W.dark);mesh.box(h,-.213,.06,.1,-.207,.2,.3,W.rot);
    mesh.box(h,.08,.4,0,.2,.58,.1,W.fur);mesh.box(h,.11,.58,.02,.17,.7,.08,W.dark);mesh.box(h,-.2,.4,0,-.08,.52,.1,W.fur);mesh.box(h,-.2,.52,0,-.15,.58,.1,W.dark);
    /* buschiger, zerzauster Schwanz */
    const t=M.mul(m,M.mul(M.tr(0,1.4,-.85),M.rx(.75+Math.abs(s)*.4+Math.sin(a.t*2.2)*.08)));
    mesh.box(t,-.09,-.6,-.09,.09,0,.09,W.fur);mesh.box(t,-.11,-.78,-.11,.11,-.5,.11,W.dark);mesh.box(t,-.13,-.4,-.04,-.09,-.25,.04,W.dark);mesh.box(t,.09,-.3,-.04,.13,-.15,.04,W.dark);
  }
  const DRAW=[drawHorse,drawWolf];
  const an={sw:0,t:0};
  HOOK.render.push(dyn=>{
    if(!on)return;const k=kind();if(k<0)return;
    an.t=G.time;an.sw=P.moving&&P.ground?Math.sin(P.walkT*1.25)*.6:0;
    DRAW[k](dyn,M.mul(M.tr(P.x,P.y,P.z),M.ry(Math.PI-P.yaw)),an);
  });

  /* ---------- Bilder für den Shop: dieselben Figuren, schräg von vorn auf ein kleines Canvas gemalt ---------- */
  const FC=[[1,3,7,5],[0,4,6,2],[2,6,7,3],[0,1,5,4],[4,5,7,6],[0,2,3,1]];
  function paint(k,size){
    const q=[],mesh={box(m,x0,y0,z0,x1,y1,z1,c){const p=[];for(let i=0;i<8;i++){const x=i&1?x1:x0,y=i&2?y1:y0,z=i&4?z1:z0;p.push([m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]]);}q.push({p,c});}};
    DRAW[k](mesh,M.id(),{sw:.3,t:0});
    const yaw=-.75,pitch=.3,ca=Math.cos(yaw),sa=Math.sin(yaw),cb=Math.cos(pitch),sb=Math.sin(pitch),faces=[];
    let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
    for(const b of q){
      const v=b.p.map(p=>{const x=p[0]*ca+p[2]*sa,z=-p[0]*sa+p[2]*ca;return[x,p[1]*cb-z*sb,p[1]*sb+z*cb];});
      let mx=0,my=0,mz=0;for(const p of v){mx+=p[0]/8;my+=p[1]/8;mz+=p[2]/8;if(p[0]<x0)x0=p[0];if(p[0]>x1)x1=p[0];if(p[1]<y0)y0=p[1];if(p[1]>y1)y1=p[1];}
      for(const F of FC){
        const a=v[F[0]],bb=v[F[1]],cc=v[F[2]],d=v[F[3]],ux=bb[0]-a[0],uy=bb[1]-a[1],uz=bb[2]-a[2],wx=d[0]-a[0],wy=d[1]-a[1],wz=d[2]-a[2];
        let nx=uy*wz-uz*wy,ny=uz*wx-ux*wz,nz=ux*wy-uy*wx;const l=hyp(nx,ny,nz);if(l<1e-9)continue;nx/=l;ny/=l;nz/=l;
        const fx=(a[0]+bb[0]+cc[0]+d[0])/4,fy=(a[1]+bb[1]+cc[1]+d[1])/4,fz=(a[2]+bb[2]+cc[2]+d[2])/4;
        if(nx*(fx-mx)+ny*(fy-my)+nz*(fz-mz)<0){nx=-nx;ny=-ny;nz=-nz;}
        if(nz<=.02)continue;
        faces.push({z:fz,pts:[a,bb,cc,d],sh:clamp(.6+.3*ny+.16*nz-.12*nx,.42,1.08),c:b.c});
      }
    }
    faces.sort((a,b)=>a.z-b.z);
    const cv=document.createElement('canvas');cv.width=cv.height=size;
    const g=cv.getContext('2d'),pad=size*.06,sc=Math.min((size-2*pad)/(x1-x0),(size-2*pad)/(y1-y0)),ox=size/2-(x0+x1)/2*sc,oy=size/2+(y0+y1)/2*sc;
    g.lineJoin='round';g.lineWidth=1;g.strokeStyle='rgba(0,0,0,.28)';
    for(const f of faces){g.beginPath();f.pts.forEach((p,i)=>{const x=ox+p[0]*sc,y=oy-p[1]*sc;if(i)g.lineTo(x,y);else g.moveTo(x,y);});g.closePath();
      g.fillStyle='rgb('+f.c.map(v=>Math.round(clamp(v*f.sh,0,1)*255)).join(',')+')';g.fill();g.stroke();}
    return cv.toDataURL();
  }
  const urls=[];
  function url(k){if(urls[k]===undefined){try{urls[k]=paint(k,96);}catch(e){urls[k]='';}}return urls[k];}

  /* ---------- Shop ---------- */
  G.css('.row .ic.mti{width:46px;height:46px;background-size:44px 44px;background-position:center;background-repeat:no-repeat;image-rendering:auto;background-color:#16201a;border:2px solid #0b0f0c}'
    +'body.touch .row .ic.mti{width:38px;height:38px;background-size:36px 36px}');
  function section(){
    const d=D(),best=kind();
    let h=G.grp('Reittier · damit die großen Karten schneller gehen · '+(G.touch?'Knopf „Reiten“':'Taste H')+' zum Auf- und Absteigen');
    CFG.kinds.forEach((K,i)=>{
      const p=G.cp(K.price),own=d.own[i];
      h+=G.row(own&&best===i,'<span class="ic mti" style="background-image:url('+url(i)+')"></span>',K.name,
        (i===1?'Gezähmt, mit roten Augen. ':'')+kom(K.speed)+'-mal so schnell'+(own?(best===i?' · darauf reitest du':' · dein Zombie-Wolf ist schneller'):''),
        own?G.btn('Gekauft','mnt:buy:'+i,0,true):G.price(p)+G.btn('Kaufen','mnt:buy:'+i,p));
    });
    h+=G.row(false,'','Gut zu wissen','Kämpfen geht auch vom Sattel. Triffst dich ein Zombie, kannst du abgeworfen werden. Im Haus, im Wasser, beim Bauen, in der Arena und in Verliesen wird nicht geritten.','');
    return h;
  }
  HOOK.shopAct.push((k,a)=>{
    if(k!=='mnt')return false;
    const d=D(),i=a[2]==='1'?1:0,K=CFG.kinds[i];
    if(a[1]==='buy'&&!d.own[i]&&G.pay(G.cp(K.price))){
      d.own[i]=true;syncBtn();
      G.toast(K.name+' gekauft! '+(G.touch?'Tipp im Spiel auf „Reiten“.':'Drück im Spiel H zum Aufsteigen.'));
    }
    return true;
  });
  /* Erst beim Start entscheiden, wohin der Abschnitt kommt: dann sind alle Mods geladen. */
  let hooked=false;
  HOOK.start.push(()=>{
    cur=null;on=false;upT=0;cool=0;pend=false;bSig='';syncBtn();
    if(hooked)return;hooked=true;
    const cp=G.shared.companions;
    if(cp&&cp.shopExtra)cp.shopExtra.push(section);
    else G.shopTab({id:'mount',label:G.shared.pets?'Reittier':'Tiere',render:section});
  });

  if(G.achDef)G.achDef('mnt_ride','Reiter','Reite '+G.fmt(CFG.goal)+' Blöcke weit.',()=>D().dist>=CFG.goal,2);

  /* =====================================================================
     Für Tests und andere Mods
     ===================================================================== */
  Object.assign(api,{
    cfg:CFG,toggle,why,section,iconUrl:url,
    /* schenkt ein Reittier: 0 Pferd, 1 Zombie-Wolf */
    give(i){D().own[i===1||i==='wolf'?1:0]=true;syncBtn();return kind();},
    dismount(){off('');}
  });
  Object.defineProperties(api,{
    /* riding: sitzt oder steigt gerade auf (so sperrt pass.js Tänze sofort). ready: sitzt fest, das Tempo gilt. */
    riding:{get(){return on;}},
    ready:{get(){return on&&upT>=CFG.up;}},
    mounting:{get(){return on&&upT<CFG.up;}},
    on:{get(){return on;}},
    kind:{get(){return kind();}},
    dist:{get(){return D().dist;},set(v){D().dist=v;}},
    cool:{get(){return cool;},set(v){cool=v;}},
    thrown:{get(){return thrown;}}
  });
  G.shared.mount=api;
});
