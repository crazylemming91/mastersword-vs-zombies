/* Mod „cam“ (4.12.): Kamera für Mini-Spiele, Fokus-Modus und Gegner-Stufe.
   G.shared.cam
     top({bounds:{x0,z0,x1,z1}, yaw, pitch, fit, dist, maxDist, alive, owner, focus, tap, targets, keepHp})
         Vogelperspektive von schräg oben. Laufen in Bildschirmrichtung (W oder Steuerkreuz hoch = auf dem Bildschirm nach oben),
         die Figur dreht sich in Laufrichtung. Maus-Umschauen ist aus, am Computer ist die Maus frei: Klick auf den Boden dreht
         die Figur dorthin und löst die Aktion aus. Am Handy dreht ein Tipp auf den Boden die Figur (mit tap:true auch Aktion).
         fit: 'auto' (Standard) zeigt das ganze Feld, wenn es dabei nicht zu klein wird, sonst folgt die Kamera dem Spieler.
     chase({dist, pitch, yaw, alive, owner, focus, keepHp})  Schulterblick von hinten oben, Umschauen bleibt an.
     reset()  alles zurück. Passiert auch von selbst bei Tod, Weltwechsel, Hauptmenü, wenn alive() falsch wird
              oder ein anderer Mod G.CAMK.ov überschreibt.
     focus(an, {owner})  nur Fokus-Modus (zum Beispiel beim Zielschießen in der Ego-Sicht).
     aim(ziele, {cone, range})  Blickwinkel (P.yaw) zum besten Ziel: zuerst ein frischer Tipp/Klick, dann das nächste Ziel in Laufrichtung.
     tapPoint(alter)  letzter Tipp/Klick auf den Boden {x,z} oder null.  mode, opt.
   Fokus-Modus (an bei top und chase, wenn focus nicht false ist): blendet Aufgaben-Box, Karte, Uhr, Wetter, Tanz-, Spaß-,
     Bau- und Reittier-Knöpfe aus. Meldungen (G.toast, G.banner) anderer Mods und des Kerns warten bis nach dem Spiel und
     kommen dann gesammelt. Meldungen des Spiel-Mods selbst (owner, Anfang des Dateinamens) und dringende kommen sofort.
   G.shared.diff  Gegner-Stufe für Party-Bots, Lasso-Ranch und Fußball: level() 0 leicht (Standard), 1 mittel, 2 schwer,
     set(n), NAMES, k(tabelle) wählt aus [leicht, mittel, schwer]. Gespeichert in G.data('stufe').
   Alle Zahlen sind Vorschläge. */
MVZ.mod('cam',function(G){
  'use strict';
  const {HOOK,P}=G,K=G.CAMK,SH=G.shared,clamp=G.clamp,hyp=Math.hypot;
  const err=e=>console.error('Mod-Fehler',e);
  const FOV=1.22,TH=Math.tan(FOV/2);
  if(!K)return;

  /* ================= Gegner-Stufe ================= */
  const DNAMES=['leicht','mittel','schwer'];
  const dd=()=>G.data('stufe',{lv:0});
  const diff={NAMES:DNAMES,
    level(){try{const v=dd().lv|0;return v<0?0:v>2?2:v;}catch(e){return 0;}},
    set(n){try{dd().lv=clamp(n|0,0,2);G.save&&G.save();}catch(e){}return diff.level();},
    k(t){return t[diff.level()];},
    name(){return DNAMES[diff.level()];}};
  SH.diff=diff;
  /* Auswahl unter „Modi“ (falls es den Reiter gibt) */
  let extDone=false;HOOK.start.push(()=>{if(extDone)return;extDone=true;try{if(G.tabExt)G.tabExt('modes',()=>G.grp('Zombie-Gegner in Mini-Spielen')+
    '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:2px 0 8px">'+DNAMES.map((t,i)=>G.act((diff.level()===i?'● ':'')+t,'diff:'+i)).join('')+'</div>'+
    '<div style="font-size:13px;opacity:.8;margin-bottom:6px">Gilt für Party-Bots, Lasso-Ranch und Zombie-Fußball.</div>');}catch(e){err(e);}});
  HOOK.shopAct.push((k,a)=>{if(k!=='diff')return;diff.set(+a[1]);G.toast('Zombie-Gegner: '+diff.name());return true;});

  /* ================= Kamera ================= */
  let C=null;            // {mode,o,fit,tx,tz,cam:{x,y,z,yaw,pitch,asp,F,R,U}}
  let lastTap=null;      // {x,z,t}
  const now=()=>performance.now()/1000;
  const isTouch=()=>!!G.touch||document.body.classList.contains('touch');
  /* Bildschirmbereich ohne Knöpfe (Anteile von links/oben) */
  function safe(){const t=isTouch();
    let top=t?.2:.1;try{const b=document.querySelector('#ptOv .bar');if(b&&b.offsetParent!==null){const r=b.getBoundingClientRect();if(r.height>0)top=Math.max(top,(r.bottom+6)/window.innerHeight);}}catch(e){}
    return t?{l:.03,r:.68,t:Math.min(.32,top),b:.94}:{l:.03,r:.97,t:Math.min(.3,top),b:.86};}
  function basis(yaw,a){const ca=Math.cos(a),F=[Math.sin(yaw)*ca,-Math.sin(a),-Math.cos(yaw)*ca],R=[Math.cos(yaw),0,Math.sin(yaw)];
    const U=[R[1]*F[2]-R[2]*F[1],R[2]*F[0]-R[0]*F[2],R[0]*F[1]-R[1]*F[0]];return{F,R,U};}
  function proj(E,B,asp,p){const r=[p[0]-E[0],p[1]-E[1],p[2]-E[2]],zc=r[0]*B.F[0]+r[1]*B.F[1]+r[2]*B.F[2];if(zc<.1)return null;
    return[(r[0]*B.R[0]+r[2]*B.R[2])/(zc*TH*asp),(r[0]*B.U[0]+r[1]*B.U[1]+r[2]*B.U[2])/(zc*TH)];}
  const eye=(tx,ty,tz,d,B)=>[tx-B.F[0]*d,ty-B.F[1]*d,tz-B.F[2]*d];
  /* Feld ganz zeigen: Abstand und Mittelpunkt suchen, so dass alle Ecken in den freien Bereich passen */
  function fitField(bd,yaw,a,asp){
    const B=basis(yaw,a),S=safe(),sx0=-1+2*S.l,sx1=-1+2*S.r,sy0=1-2*S.b,sy1=1-2*S.t;
    const pts=[];for(const x of[bd.x0,bd.x1])for(const z of[bd.z0,bd.z1])for(const y of[0,2.2])pts.push([x,y,z]);
    let tx=(bd.x0+bd.x1)/2,tz=(bd.z0+bd.z1)/2,d=Math.max(bd.x1-bd.x0,bd.z1-bd.z0);
    for(let it=0;it<60;it++){const E=eye(tx,0,tz,d,B);let mnx=9,mxx=-9,mny=9,mxy=-9,bad=false;
      for(const p of pts){const q=proj(E,B,asp,p);if(!q){bad=true;break;}mnx=Math.min(mnx,q[0]);mxx=Math.max(mxx,q[0]);mny=Math.min(mny,q[1]);mxy=Math.max(mxy,q[1]);}
      if(bad){d*=1.3;continue;}
      const sc=Math.max((mxx-mnx)/(sx1-sx0),(mxy-mny)/(sy1-sy0));d*=Math.pow(sc,.8);
      const ex=(mnx+mxx)/2-(sx0+sx1)/2,ey=(mny+mxy)/2-(sy0+sy1)/2,w=d*TH;
      tx+=(ex*w*asp*B.R[0])*.8;tz+=(ex*w*asp*B.R[2])*.8;
      const gf=[Math.sin(yaw),-Math.cos(yaw)];tx+=gf[0]*ey*w/Math.sin(a)*.8;tz+=gf[1]*ey*w/Math.sin(a)*.8;}
    return{tx,tz,d};}
  function ovTop(asp){
    if(!C||C.mode!=='top')return null;const o=C.o,a=o.pitch||1.05,key=asp.toFixed(3)+'|'+isTouch();
    let yaw=o.yaw||0;
    if(o.orbit){const ty=Math.atan2(o.orbit.x-P.x,-(o.orbit.z-P.z));if(C.oy==null||C.snap)C.oy=ty;else{let d=ty-C.oy;d=Math.atan2(Math.sin(d),Math.cos(d));C.oy+=d*Math.min(1,(C.dt||.016)*3);}
      yaw=C.oy;K.mv=yaw;}
    if(C.key!==key){C.key=key;C.fitR=o.bounds&&!o.orbit?fitField(o.bounds,yaw,a,asp):null;
      const lim=o.maxDist||(isTouch()?24:28);C.fit=!!C.fitR&&(o.fit===true||(o.fit!==false&&C.fitR.d<=lim));}
    const B=basis(yaw,a);let tx,tz,d,ty=o.followY?(P.y||0)+.8:(o.y||0);
    if(C.fit){tx=C.fitR.tx;tz=C.fitR.tz;d=C.fitR.d;}
    else{d=o.dist||(isTouch()?15:17);const S=safe(),cx=(S.l+S.r)-1,cy=1-(S.t+S.b),w=d*TH,gf=[Math.sin(yaw),-Math.cos(yaw)];
      let px=P.x,pz=P.z;const bd=o.bounds;if(bd&&!o.orbit){const m=o.edge!=null?o.edge:3;px=clamp(px,bd.x0+m,bd.x1-m);pz=clamp(pz,bd.z0+m,bd.z1-m);}
      const wx=px-cx*w*asp*B.R[0]-gf[0]*cy*w/Math.sin(a),wz=pz-cx*w*asp*B.R[2]-gf[1]*cy*w/Math.sin(a);
      if(o.orbit||C.tx==null||C.snap){C.tx=wx;C.tz=wz;}else{const k=Math.min(1,(C.dt||.016)*6);C.tx+=(wx-C.tx)*k;C.tz+=(wz-C.tz)*k;}
      if(o.followY){if(C.ty==null||C.snap)C.ty=ty;else C.ty+=(ty-C.ty)*Math.min(1,(C.dt||.016)*5);ty=C.ty;}
      C.snap=false;tx=C.tx;tz=C.tz;}
    const E=eye(tx,ty,tz,d,B);C.cam={E,B,asp,yaw,a};
    return{x:E[0],y:E[1],z:E[2],yaw,pitch:-a};}
  function ovChase(asp){
    if(!C||C.mode!=='chase')return null;const o=C.o,yaw=o.yaw!=null?o.yaw:P.yaw,
      a=clamp((o.pitch||.42)-(o.look===false?0:(P.pitch||0)*.6),.12,1.2),d=o.dist||5.5,B=basis(yaw,a);
    const sd=o.side||0,ty=P.y+(P.eyeUp||0)+1.3,E=eye(P.x+B.R[0]*sd,ty,P.z+B.R[2]*sd,d,B);
    if(E[1]<P.y+.6)E[1]=P.y+.6;C.cam={E,B,asp,yaw,a};
    return{x:E[0],y:E[1],z:E[2],yaw,pitch:-a};}
  const ovFn=asp=>{try{return C?(C.mode==='top'?ovTop(asp):ovChase(asp)):null;}catch(e){err(e);return null;}};

  /* Bildschirm-Punkt auf den Boden (Höhe des Spielers) */
  function ground(sx,sy){const c=C&&C.cam;if(!c)return null;const nx=sx/window.innerWidth*2-1,ny=1-sy/window.innerHeight*2;
    const B=c.B,dir=[0,1,2].map(j=>B.F[j]+B.R[j]*nx*TH*c.asp+B.U[j]*ny*TH);if(dir[1]>-.01)return null;
    const gy=P.y||0,t=(gy-c.E[1])/dir[1];return{x:c.E[0]+dir[0]*t,z:c.E[2]+dir[2]*t};}
  const faceTo=(x,z)=>{if(hyp(x-P.x,z-P.z)>.2)P.yaw=Math.atan2(x-P.x,-(z-P.z));};
  function onTap(sx,sy,act){const g=ground(sx,sy);if(!g)return;lastTap={x:g.x,z:g.z,t:now()};faceTo(g.x,g.z);
    const tp=C&&C.o.tap;if(typeof tp==='function'){try{tp(g.x,g.z);}catch(e){err(e);}}else if(tp&&act){try{MVZ.attack();}catch(e){err(e);}}}
  /* Handy: kurzer Tipp außerhalb des Steuerkreuzes */
  let tdn=null;const cv=document.getElementById('gl');
  if(cv){cv.addEventListener('pointerdown',e=>{if(!C||C.mode!=='top'||e.pointerType==='mouse'||G.state!=='play')return;
      if(e.clientX<window.innerWidth*.42&&e.clientY>window.innerHeight*.3)return;tdn={id:e.pointerId,x:e.clientX,y:e.clientY,t:now()};});
    cv.addEventListener('pointerup',e=>{if(!tdn||e.pointerId!==tdn.id)return;const q=tdn;tdn=null;if(!C||C.mode!=='top')return;
      if(now()-q.t<.35&&hyp(e.clientX-q.x,e.clientY-q.y)<14)onTap(e.clientX,e.clientY,true);});}

  function aim(list,opt){opt=opt||{};const tp=lastTap&&now()-lastTap.t<(opt.age||.5)?lastTap:null;
    const cone=opt.cone||1.1,range=opt.range||14,fx=Math.sin(P.yaw),fz=-Math.cos(P.yaw);
    if(tp){let best=null,bd=opt.snap||2.2;for(const q of list||[]){if(!q)continue;const d=hyp(q.x-tp.x,q.z-tp.z);if(d<bd){bd=d;best=q;}}
      const t=best||tp;return Math.atan2(t.x-P.x,-(t.z-P.z));}
    let best=null,bs=1e9;for(const q of list||[]){if(!q)continue;const dx=q.x-P.x,dz=q.z-P.z,d=hyp(dx,dz);if(d>range||d<.2)continue;
      const an=Math.acos(clamp((dx*fx+dz*fz)/d,-1,1));if(an>cone)continue;const sc=d*(1+an*1.5);if(sc<bs){bs=sc;best=q;}}
    return best?Math.atan2(best.x-P.x,-(best.z-P.z)):P.yaw;}

  /* ================= Fokus-Modus ================= */
  G.css('body.camFocus #quest,body.camFocus #miniWrap,body.camFocus #mText,body.camFocus #reset,body.camFocus #combo,body.camFocus #abil,body.camFocus #status,'+
    'body.camFocus #dnClock,body.camFocus #evWrap,body.camFocus #evDot,body.camFocus #wxT,body.camFocus #fishHint,body.camFocus #hwFind,body.camFocus #qHome,'+
    'body.camFocus #holyB,body.camFocus #gdWrap,body.camFocus #cmBub,body.camFocus #stSay,body.camFocus #wiz,body.camFocus #frMp,body.camFocus #qLow,body.camFocus #kpBox,'+
    'body.camFocus #hgBar,body.camFocus #mdBox,body.camFocus #tDance,body.camFocus #tFun,body.camFocus #tFunMenu,body.camFocus #tEmote,body.camFocus #emWheel,'+
    'body.camFocus #tBuild,body.camFocus #tMount,body.camFocus #tSuper,body.camFocus #tDolphin,body.camFocus #tEat,body.camFocus #tInv,body.camFocus #clBar,'+
    'body.camFocus #lbBar,body.camFocus #mnBar,body.camFocus #bnBar,body.camFocus #emSay,body.camFocus.camNoHp #who,'+
    'body.camTop #cross,body.camChase #cross,body.camTop #tCam,body.camChase #tCam,body.camTop #tDL,body.camTop #tDR,body.camFocus.touch #hotbar{display:none!important}'+
    'body.camFocus.camNoCross #cross{display:none!important}body.camFree #gl{cursor:crosshair}body.camFocus.camNoPrompt #prompt{display:none!important}');
  let F=null;                 // {owners:[...]}
  const queue=[];
  const URGENT=/Lava|schwimmen|ertrink|Gift|Achtung|Vorsicht/i;
  function srcMod(){const old=Error.stackTraceLimit;let st='';try{Error.stackTraceLimit=50;st=String(new Error().stack||'');}catch(e){}finally{Error.stackTraceLimit=old;}
    /* Hüllen um G.toast und G.banner (jingle.js und andere) überspringen: es zählt, wer die Meldung geschickt hat */
    let L=st.split('\n');const k=L.findIndex(ln=>/at (\S+\.)?(toast|banner) \(.*index\.html/.test(ln));if(k>=0)L=L.slice(k+1);   // Kette über G.CAMK.qt (zum Beispiel bossfilm.js) überspringen
    for(const ln of L){if(/at (\S+\.)?(toast|banner) \(/.test(ln))continue;const m=/mods\/([a-z0-9_]+)\.js/.exec(ln);if(m&&m[1]!=='cam')return m[1];}return'';}
  function qt(t,kind){if(!F)return false;const s=String(t==null?'':t);
    try{const src=srcMod();if(src&&F.owners.some(o=>src.indexOf(o)===0))return false;
      if(!src&&URGENT.test(s)&&!/Level|Erfolg|Sticker|Truhe|Kapitel|Tipp|Psst/.test(s))return false;}catch(e){return false;}
    if(!queue.some(q=>q[0]===s))queue.push([s,kind]);return true;}   /* Feinschliff: nichts mehr wegwerfen (vorher höchstens 20) */
  K.qt=qt;
  let flushT=null;
  function flush(delay){if(flushT)clearTimeout(flushT);if(!queue.length)return;
    flushT=setTimeout(()=>{flushT=null;if(F||!queue.length)return;const list=queue.splice(0);
      const ban=list.filter(q=>q[1]===1).pop();if(ban)try{G.banner(ban[0]);}catch(e){}
      /* Feinschliff: höchstens eine Meldung einzeln, der Rest kommt gesammelt („Außerdem: …“), lange Listen in mehreren Teilen. Nichts geht verloren */
      const ts=list.filter(q=>q!==ban).map(q=>q[0]);const msgs=ts.slice(0,1);let part=[];
      for(const t of ts.slice(1)){if(part.length&&(part.join(' · ').length+t.length>220)){msgs.push('Außerdem: '+part.join(' · '));part=[];}part.push(t);}
      if(part.length)msgs.push('Außerdem: '+part.join(' · '));
      msgs.forEach((m,i)=>setTimeout(()=>{if(!F)try{G.toast(m);}catch(e){}else if(!queue.some(q=>q[0]===m))queue.push([m,0]);},i*2600));},delay==null?1500:delay);}
  function focus(on,opt){opt=opt||{};
    if(on){const own=[].concat(opt.owner||[]).filter(Boolean);F={owners:own};document.body.classList.add('camFocus');
      document.body.classList.toggle('camNoHp',!opt.keepHp);document.body.classList.toggle('camNoCross',!!opt.noCross);try{const w=document.getElementById('tFunMenu');if(w)w.hidden=true;}catch(e){}}
    else if(F){F=null;document.body.classList.remove('camFocus','camNoHp','camNoCross');flush(opt.delay);}
    return !!F;}

  /* ================= Ein- und Ausschalten ================= */
  function begin(mode,o){
    if(C)end(true);
    o=o||{};C={mode,o,key:'',snap:true};
    K.ov=ovFn;
    if(mode==='top'){K.mv=o.yaw||0;P.pitch=0;
      K.free=!isTouch();if(K.free){try{if(document.pointerLockElement)document.exitPointerLock();}catch(e){}}
      K.click=e=>{if(e.button===0)onTap(e.clientX,e.clientY,false);};
      K.aim=()=>{if(!C||C.mode!=='top')return;const tp=lastTap&&now()-lastTap.t<.5;if(tp){faceTo(lastTap.x,lastTap.z);return;}
        let L=null;try{L=typeof o.targets==='function'?o.targets():null;}catch(e){}
        if(!L)L=(G.zombies||[]).filter(z=>!z.dead&&!(z.dying>0));if(L&&L.length)P.yaw=aim(L,{cone:1.2,range:o.aimR||3.6});};}
    else{K.mv=null;K.free=false;K.click=null;K.aim=null;}
    document.body.classList.toggle('camTop',mode==='top');document.body.classList.toggle('camChase',mode==='chase');document.body.classList.toggle('camFree',!!K.free);
    if(o.focus!==false)focus(true,{owner:o.owner,keepHp:o.keepHp});
    document.body.classList.toggle('camNoPrompt',!!o.noPrompt);
    return true;}
  function end(quiet){
    const had=!!C;C=null;lastTap=null;tdn=null;
    if(K.ov===ovFn)K.ov=null;K.mv=null;K.free=false;K.click=null;K.aim=null;
    document.body.classList.remove('camTop','camChase','camFree','camNoPrompt');
    if(!quiet)focus(false);
    return had;}
  function reset(){const r=end(false);if(F)focus(false);return r;}
  /* Wachhund: Kamera und Fokus nie hängen lassen */
  function watch(dt){if(!C&&!F)return;
    if(G.state==='menu'||G.state==='dead'){reset();return;}
    if(C){C.dt=dt||.016;
      if(K.ov!==ovFn){reset();return;}
      let ok=true;try{if(typeof C.o.alive==='function')ok=!!C.o.alive();}catch(e){ok=false;}
      if(!ok){reset();return;}}
    else if(F&&F.alive){let ok=true;try{ok=!!F.alive();}catch(e){ok=false;}if(!ok)focus(false);}}
  HOOK.update.push(dt=>{try{watch(dt);}catch(e){err(e);}});
  let lt=0;(function raf(t){requestAnimationFrame(raf);if(t-lt<250)return;lt=t;if(G.state!=='play')try{watch(.25);}catch(e){err(e);}})(0);
  HOOK.world.push(()=>{if(C&&!(C.o&&C.o.keepWorld))reset();});
  HOOK.death.push(()=>reset());
  HOOK.start.push(()=>{reset();queue.length=0;});
  /* Von oben sieht man Sonne und Mond unter dem Horizont als dunkle Kästchen: Himmels-Dinge in der Vogelperspektive weglassen */
  let skyWrapped=false;HOOK.start.push(()=>{if(skyWrapped)return;skyWrapped=true;
    for(let i=0;i<HOOK.sky.length;i++){const f=HOOK.sky[i];HOOK.sky[i]=function(){if(C&&C.mode==='top')return;return f.apply(this,arguments);};}});
  /* Eigene Figur von oben gut erkennbar: heller Ring mit Pfeil in Blickrichtung und ein Zeiger über dem Kopf */
  HOOK.render.push(dyn=>{if(!C||C.mode!=='top'||G.state==='menu'||(C.o&&C.o.marker===false))return;
    const y=(P.y||0)+.07,M=G.M,b=M.mul(M.tr(P.x,y,P.z),M.ry(Math.PI-P.yaw)),W=[1,1,1],Y=[1,.85,.15],r=.78,t=.1;
    dyn.box(b,-r,0,-r,r,.03,-r+t,W);dyn.box(b,-r,0,r-t,r,.03,r,W);dyn.box(b,-r,0,-r,-r+t,.03,r,W);dyn.box(b,r-t,0,-r,r,.03,r,W);
    for(let k=0;k<4;k++){const w=.34-k*.08,z=r+.08+k*.14;dyn.box(b,-w,0,z,w,.04,z+.14,Y);}
    const h=(P.y||0)+2.75+Math.sin(G.time*5)*.12+(P.eyeUp||0);for(let k=0;k<3;k++){const w=.08+k*.09;dyn.box(null,P.x-w,h+k*.13,P.z-w,P.x+w,h+k*.13+.13,P.z+w,Y);}});

  SH.cam={
    top(o){return begin('top',o);},
    chase(o){return begin('chase',o);},
    reset,
    focus(on,o){const r=focus(on,o);if(on&&F&&o&&o.alive)F.alive=o.alive;return r;},
    aim,ground,
    tapPoint(age){return lastTap&&now()-lastTap.t<(age||.5)?{x:lastTap.x,z:lastTap.z}:null;},
    tap(sx,sy,act){onTap(sx,sy,act!==false);},       // für Tests
    get mode(){return C?C.mode:null;},get opt(){return C?C.o:null;},get fit(){return C?!!C.fit:false;},
    get focused(){return !!F;},get queue(){return queue.slice();},flush(){flush(0);},
    get view(){return C&&C.cam?{x:C.cam.E[0],y:C.cam.E[1],z:C.cam.E[2],yaw:C.cam.yaw,pitch:-C.cam.a}:null;}
  };
});
