/* Zombie-Baukasten: Der Spieler baut eigene Zombies (Name, Farben, Gesicht, Größe, eine Fähigkeit).
   Eingeschaltete eigene Zombies kommen in Welt 1 bis 6 aus den Spawnern (jeder 6. Zombie). Ihre Stärke kommt
   aus der Welt: Leben, Schaden, XP und Münzen wie der Zombie, den sie ersetzen. Inventar-Reiter „Baukasten“.
   Eigene Typen heißen MK0 bis MK5 in G.ZT / G.ZCOLS / G.ZFACES. Alle Zahlen sind Vorschläge. */
MVZ.mod('maker',function(G){
  'use strict';
  const {HOOK,P,MOD}=G;
  const CFG={max:6,every:6,nameLen:16,
    size:[{id:0,name:'Klein',s:.8,hp:.85,sp:1.12},{id:1,name:'Normal',s:1,hp:1,sp:1},{id:2,name:'Groß',s:1.25,hp:1.2,sp:.9}],
    fast:1.3,fastHp:.9,jumpCd:4,jumpH:1.3,jumpT:.55,jumpPush:22,toughT:5,toughK:.4,healWait:3,healRate:.05,
    friendAt:.5,pudCd:5,pudLife:8,pudR:1.1,pudSlow:.6,pudMax:12};
  const COLS=[['#5fa64a','Grün'],['#2e6b2e','Dunkelgrün'],['#7d5a3c','Braun'],['#2a2a30','Schwarz'],['#f0f0ea','Weiß'],['#d9475a','Rot'],
    ['#f29a2e','Orange'],['#f2d64b','Gelb'],['#ef8fc0','Rosa'],['#5ec8e6','Hellblau'],['#3b4a8c','Blau'],['#8a4fbf','Lila']];
  const PARTS=[['head','Kopf'],['body','Körper'],['arm','Arme'],['leg','Beine']];
  const K=[.05,.05,.05],WH=[.95,.95,.9],RD=[.9,.12,.1],DK=[.35,.08,.08],PK=[.95,.45,.55],GL=[.6,.85,1];
  // Gesichter: Teile [x0,y0,x1,y1,Farbe,(vorstehen)] auf der Vorderseite des Kopfes (x -.26 bis .26, y 1.5 bis 2.02)
  const FACES={
    boese:{name:'Wütend',p:[[-.18,1.72,-.06,1.82,K],[.06,1.72,.18,1.82,K],[-.14,1.75,-.1,1.79,RD],[.1,1.75,.14,1.79,RD],
      [-.23,1.87,-.12,1.91,K],[-.13,1.84,-.04,1.88,K],[.04,1.84,.13,1.88,K],[.12,1.87,.23,1.91,K],[-.12,1.58,.12,1.62,DK],[-.15,1.55,-.1,1.6,DK],[.1,1.55,.15,1.6,DK]]},
    grinsen:{name:'Grinsend',p:[[-.18,1.74,-.06,1.86,K],[.06,1.74,.18,1.86,K],[-.18,1.56,.18,1.66,K],[-.15,1.62,.15,1.66,WH],[-.22,1.63,-.17,1.7,K],[.17,1.63,.22,1.7,K]]},
    auge:{name:'Ein Auge',p:[[-.13,1.69,.13,1.91,WH],[-.06,1.74,.06,1.86,K],[-.1,1.57,.1,1.61,K]]},
    brille:{name:'Brille',p:[[-.23,1.71,-.03,1.89,K],[.03,1.71,.23,1.89,K],[-.03,1.79,.03,1.82,K],[-.2,1.74,-.06,1.86,GL],[.06,1.74,.2,1.86,GL],
      [-.15,1.77,-.1,1.83,K],[.1,1.77,.15,1.83,K],[-.08,1.58,.08,1.62,K]]},
    zunge:{name:'Zunge',p:[[-.18,1.74,-.07,1.85,K],[.07,1.74,.18,1.85,K],[-.13,1.58,.13,1.63,K],[-.06,1.48,.06,1.61,PK,.36]]},
    staunen:{name:'Staunend',p:[[-.2,1.72,-.05,1.88,WH],[.05,1.72,.2,1.88,WH],[-.15,1.75,-.09,1.83,K],[.09,1.75,.15,1.83,K],[-.06,1.54,.06,1.67,K]]}};
  const FIDS=Object.keys(FACES);
  const ABS={
    schnell:{name:'Schnell',t:'Rennt viel schneller, hat aber etwas weniger Leben.'},
    springt:{name:'Springt',t:'Macht große Sprünge auf dich zu.'},
    zaeh:{name:'Wird zäh',t:'Nach dem ersten Treffer wird er 5 Sekunden lang hart wie Stein.'},
    heilt:{name:'Heilt sich',t:'Wenn du ihn nicht triffst, bekommt er langsam Leben zurück.'},
    freund:{name:'Ruft Freund',t:'Hat er nur noch halbes Leben, ruft er einen Zombie zu Hilfe.'},
    pfuetze:{name:'Pfütze',t:'Lässt klebrige Pfützen fallen. Wer hineinläuft, wird langsam.'}};
  const AIDS=Object.keys(ABS);

  /* ================= Daten ================= */
  let cache=null;
  const int=(v,lo,hi,d)=>{v=Math.floor(+v);return v>=lo&&v<=hi?v:d;};
  function cleanName(s){s=String(s==null?'':s).replace(/[^A-Za-z0-9ÄÖÜäöüß .,!?'\-]/g,'').replace(/\s+/g,' ').trim().slice(0,CFG.nameLen).trim();return s;}
  function cleanDef(o,k){
    o=o&&typeof o==='object'?o:{};const c=Array.isArray(o.c)?o.c:[];
    return{k,name:cleanName(o.name)||'Mein Zombie',c:[0,1,2,3].map(i=>int(c[i],0,COLS.length-1,[0,0,1,2][i])),
      face:FACES[o.face]?o.face:'grinsen',size:int(o.size,0,2,1),ab:ABS[o.ab]?o.ab:'schnell',on:o.on!==false,kills:int(o.kills,0,1e9,0)};
  }
  function data(){
    const S=G.S;if(cache&&S.mods&&S.mods.maker===cache)return cache;
    const d=cache=G.data('maker',{});
    const raw=Array.isArray(d.list)?d.list:[],used={};d.list=[];
    for(const o of raw){if(d.list.length>=CFG.max)break;let k=o&&/^MK[0-5]$/.test(o.k)&&!used[o.k]?o.k:null;
      if(!k)for(let i=0;i<CFG.max;i++)if(!used['MK'+i]){k='MK'+i;break;}used[k]=true;d.list.push(cleanDef(o,k));}
    d.built=int(d.built,0,1e9,0);d.kills=int(d.kills,0,1e9,0);d.n=int(d.n,0,1e9,0);
    return d;
  }
  const byK=k=>data().list.find(o=>o.k===k)||null;
  const rgb=h=>G.hex(h);

  /* ================= Typen im Kern anmelden ================= */
  const reg={};
  function register(){
    const list=data().list,have={};
    for(const def of list){const k=def.k;have[k]=true;
      const col={head:rgb(COLS[def.c[0]][0]),body:rgb(COLS[def.c[1]][0]),arm:rgb(COLS[def.c[2]][0]),leg:rgb(COLS[def.c[3]][0])};
      if(!G.ZCOLS[k])G.ZCOLS[k]=col;else Object.assign(G.ZCOLS[k],col);
      if(!G.ZFACES[k])G.ZFACES[k]=faceFn(k);
      const n=G.ZT.N;G.ZT[k]=Object.assign(G.ZT[k]||{},{k,name:def.name,hp:n.hp,dmg:n.dmg,roll:n.roll,coins:n.coins,xp:n.xp,speed:n.speed,mk:true});reg[k]=true;}
    for(const k in reg)if(!have[k]){delete G.ZT[k];delete reg[k];}
  }
  function faceFn(k){
    return (mesh,b,s,al)=>{const def=byK(k);const f=FACES[def?def.face:'grinsen'];
      f.p.forEach((q,i)=>mesh.box(b,q[0]*s,q[1]*s,.26*s,q[2]*s,q[3]*s,(q[5]||(.275+i*.004))*s,q[4],al));};
  }

  /* ================= Auftauchen ================= */
  function sizeOf(def){return CFG.size[def.size]||CFG.size[1];}
  function convert(z,def){
    const base=z.t,sz=sizeOf(def),fast=def.ab==='schnell';
    z._mkBase=base.k;z._mk=def.k;
    z.t={k:def.k,name:def.name,hp:base.hp,dmg:base.dmg,roll:base.roll||2,coins:base.coins,xp:base.xp,
      speed:base.speed*sz.sp*(fast?CFG.fast:1),size:sz.s,mk:true,ab:def.ab};
    const k=sz.hp*(fast?CFG.fastHp:1);z.max*=k;z.hp=z.max;
    z.speed=z.t.speed*(.9+Math.random()*.2);z.abJ=1+Math.random()*2;z.abP=1+Math.random()*2;
    return z;
  }
  function okSpot(){const w=G.S.world;return w>=0&&w<6&&!G.W.noReset&&!G.W.dungeon&&!(G.shared.arena&&G.shared.arena.active)&&!(G.shared.dungeon&&G.shared.dungeon.active);}
  const told={};
  HOOK.zombie.push((z,dt,sees,dist)=>{
    if(z._mk===undefined){z._mk=null;
      const h=z.home,t=z.t;
      if(!h||h.free||h.once||h.big||!h.type||z.dg||!t||t.size>1||t.summon||t.mk||!okSpot())return;
      const on=data().list.filter(o=>o.on);if(!on.length)return;
      const d=data();d.n++;if(d.n%CFG.every)return;
      convert(z,on[Math.floor(d.n/CFG.every)%on.length]);
      return;}
    if(!z._mk||!z.t.mk)return;
    if(sees&&!z._seen&&dist<18){z._seen=true;G.floatText(z.x,z.y+2.6*(z.t.size||1),z.z,z.t.name,'gain');
      if(!told[z._mk]){told[z._mk]=true;G.toast('Dein Zombie „'+z.t.name+'“ ist da!');}}
    ability(z,dt,sees,dist);
  });

  /* ================= Fähigkeiten ================= */
  let puds=[];
  function ability(z,dt,sees,dist){
    const ab=z.t.ab;
    if(ab==='springt'){
      if(z._hop>0){z._hop-=dt;const k=Math.max(0,z._hop)/CFG.jumpT,h=Math.sin(k*Math.PI)*CFG.jumpH;z.y=Math.max(z.y,G.groundAt(z.x,z.z)+h);}
      else{z.abJ-=dt;if(sees&&z.abJ<=0&&dist>2.6&&dist<8&&!z.frozen){z.abJ=CFG.jumpCd*(.8+Math.random()*.4);z._hop=CFG.jumpT;
        const dx=P.x-z.x,dz=P.z-z.z,l=Math.hypot(dx,dz)||1;z.kx+=dx/l*CFG.jumpPush;z.kz+=dz/l*CFG.jumpPush;G.beep(260,.15,'triangle',.04,320);}}
    }else if(ab==='zaeh'){if(z._tough>0)z._tough-=dt;}
    else if(ab==='heilt'){if(z.hp<z.max&&G.time-(z._hitT||0)>CFG.healWait){z.hp=Math.min(z.max,z.hp+z.max*CFG.healRate*dt);
      if(Math.random()<dt*3)G.puff(z.x,z.y+1.4*(z.t.size||1),z.z,[.4,1,.45],1);}}
    else if(ab==='pfuetze'){z.abP-=dt;if(sees&&z.abP<=0&&dist<14){z.abP=CFG.pudCd*(.8+Math.random()*.4);
      if(puds.length>=CFG.pudMax)puds.shift();const c=G.ZCOLS[z.t.k];puds.push({x:z.x,z:z.z,y:Math.max(0,G.groundAt(z.x,z.z)),t:CFG.pudLife,c:c?c.body:[.4,.7,.3]});}}
  }
  HOOK.hurt.push((z,d,byPlayer)=>{
    if(!z.t||!z.t.mk)return;
    z._hitT=G.time;const ab=z.t.ab;
    if(ab==='zaeh'){
      if(z._tough>0){z.hp+=d*CFG.toughK;}
      else if(!z._toughUsed&&byPlayer&&z.hp>0){z._toughUsed=true;z._tough=CFG.toughT;G.floatText(z.x,z.y+2.7*(z.t.size||1),z.z,'Zäh!','hs');G.beep(140,.2,'square',.04);}
    }else if(ab==='freund'&&!z._called&&z.hp>0&&z.hp<z.max*CFG.friendAt){z._called=true;
      if(G.zombies.length<40&&G.ZT[z._mkBase]){const a=Math.random()*6.283,x=z.x+Math.cos(a)*2,zz=z.z+Math.sin(a)*2;
        if(G.tileAt(x,zz)!=='W'){G.spawnFree(z._mkBase,x,zz,1,{aggro:true});G.puff(x,1,zz,[.3,.62,.22],12);G.floatText(z.x,z.y+2.7*(z.t.size||1),z.z,'Hilfe!','hs');G.beep(330,.2,'sawtooth',.04,-120);}}}
  });
  HOOK.kill.push((z,reward)=>{
    if(!reward||!z||!z.t||!z.t.mk)return;
    const d=data();d.kills++;const def=byK(z._mk);if(def)def.kills++;
  });
  let slowed=false;
  HOOK.update.push(dt=>{
    slowed=false;if(!puds.length)return;
    for(const q of puds){q.t-=dt;if(q.t>0&&Math.hypot(q.x-P.x,q.z-P.z)<CFG.pudR&&P.y<q.y+.4)slowed=true;}
    if(slowed)MOD.pSpeed*=CFG.pudSlow;
    if(puds.some(q=>q.t<=0))puds=puds.filter(q=>q.t>0);
  });
  HOOK.hud.push(st=>{if(slowed)st.push('Klebrige Pfütze! Du bist langsam.');});
  HOOK.render.push((dyn,dynT)=>{
    for(const q of puds){if(Math.abs(q.x-P.x)>40||Math.abs(q.z-P.z)>40)continue;const r=CFG.pudR*Math.min(1,q.t*1.5,(CFG.pudLife-q.t)*4+.3),a=Math.min(.75,q.t*.5);
      dynT.box(null,q.x-r,q.y+.02,q.z-r*.8,q.x+r,q.y+.06,q.z+r*.8,q.c,a);dynT.box(null,q.x-r*.7,q.y+.02,q.z-r,q.x+r*.7,q.y+.07,q.z+r,q.c,a);}
    for(const z of G.zombies){if(!z.t||z.t.ab!=='zaeh'||!(z._tough>0)||z.dying>0||z.dead)continue;const s=(z.t.size||1)*z.grow;
      dynT.box(null,z.x-.42*s,z.y,z.z-.42*s,z.x+.42*s,z.y+2.1*s,z.z+.42*s,[.75,.78,.82],.35);}
  });
  HOOK.world.push(()=>{puds=[];});
  HOOK.reset.push(()=>{puds=[];});

  /* ================= Bild: vorne und von der Seite ================= */
  const css=c=>'rgb('+c.map(v=>Math.round(Math.max(0,Math.min(1,v))*255)).join(',')+')';
  const dark=(h,k)=>{const c=rgb(h);return css(c.map(v=>v*k));};
  function drawFig(c,def,ox,oy,U,side,sw){
    const sz=sizeOf(def).s,u=U*sz,hc=COLS[def.c[0]][0],bc=COLS[def.c[1]][0],ac=COLS[def.c[2]][0],lc=COLS[def.c[3]][0];
    const R=(x0,y0,x1,y1,col)=>{c.fillStyle=col;c.fillRect(Math.round(ox+x0*u),Math.round(oy-y1*u),Math.max(1,Math.round((x1-x0)*u)),Math.max(1,Math.round((y1-y0)*u)));};
    const ay=1.32+(sw||0)*.04;
    if(!side){
      R(-.275,0,-.025,.75,lc);R(.025,0,.275,.75,dark(lc,.85));
      R(-.3,.75,.3,1.5,bc);R(-.51,ay,-.31,ay+.2,ac);R(.31,ay,.51,ay+.2,dark(ac,.85));
      R(-.26,1.5,.26,2.02,hc);
      FACES[def.face].p.forEach(q=>R(q[0],q[1],q[2],q[3],css(q[4])));
    }else{
      R(-.125,0,.125,.75,dark(lc,.8));R(-.16,.75,.16,1.5,dark(bc,.85));R(-.26,1.5,.26,2.02,dark(hc,.85));
      R(-.1,ay,.68,ay+.2,ac);
      FACES[def.face].p.forEach(q=>{const out=q[5]?q[5]-.26:.03;R(.26,q[1],.26+out,q[3],css(q[4]));});
    }
  }
  function drawPreview(cv,def,t){
    const c=cv.getContext('2d'),W=cv.width,H=cv.height;c.clearRect(0,0,W,H);
    c.fillStyle='#22302a';c.fillRect(0,0,W,H);c.fillStyle='#3a5a32';c.fillRect(0,H*.86,W,H*.14);
    const U=H*.3,sw=Math.sin(t||0);
    drawFig(c,def,W*.28,H*.86,U,false,sw);drawFig(c,def,W*.7,H*.86,U,true,sw);
    c.fillStyle='rgba(255,255,255,.55)';c.font='bold '+Math.round(H*.065)+'px sans-serif';c.textAlign='center';
    c.fillText('vorne',W*.28,H*.97);c.fillText('Seite',W*.7,H*.97);
  }
  const thumbs={};
  function thumb(def){
    const sig=def.c.join(',')+def.face+def.size;if(thumbs[def.k]&&thumbs[def.k].sig===sig)return thumbs[def.k].url;
    let url='';try{const cv=document.createElement('canvas');cv.width=cv.height=64;const c=cv.getContext('2d');
      c.fillStyle='#22302a';c.fillRect(0,0,64,64);drawFig(c,Object.assign({},def,{size:1}),32,63,28,false,0);url=cv.toDataURL();}catch(e){}
    thumbs[def.k]={sig,url};return url;
  }
  function faceIcon(id,cv,hc){const c=cv.getContext('2d'),W=cv.width;c.clearRect(0,0,W,W);const u=W/.6;
    const R=(x0,y0,x1,y1,col)=>{c.fillStyle=col;c.fillRect(Math.round(W/2+x0*u),Math.round(W/2-(y1-1.76)*u),Math.max(1,Math.round((x1-x0)*u)),Math.max(1,Math.round((y1-y0)*u)));};
    R(-.26,1.5,.26,2.02,hc);FACES[id].p.forEach(q=>R(q[0],q[1],q[2],q[3],css(q[4])));}

  /* ================= Fenster ================= */
  G.css(`
#mkWin{z-index:60}
#mkWin .panel{width:min(760px,100%);padding:16px 18px}
#mkWin h2{margin:0 0 8px}
.mkGrid{display:grid;grid-template-columns:230px 1fr;gap:14px;align-items:start}
.mkLeft{position:sticky;top:0}
#mkCv{width:230px;height:200px;display:block;border:3px solid #0b0f0c;image-rendering:pixelated}
.mkLbl{font-weight:700;margin:10px 0 4px}
.mkLbl:first-child{margin-top:0}
#mkName{width:100%;box-sizing:border-box;font:700 18px var(--f-body);padding:6px 8px}
.mkSw{display:flex;flex-wrap:wrap;gap:5px}
.mkSw button{width:30px;height:30px;min-width:0;padding:0;border:3px solid #0b0f0c;border-bottom-width:3px}
.mkSw button.on{outline:3px solid var(--gold);outline-offset:1px}
.mkCh{display:flex;flex-wrap:wrap;gap:6px}
.mkCh button{padding:6px 10px;font-size:15px;min-width:0;display:inline-flex;align-items:center;gap:6px}
.mkCh button.on{background:var(--gold);color:#10240a;border-bottom-color:#8a6a10}
.mkCh canvas{width:26px;height:26px;image-rendering:pixelated}
#mkAbT{color:var(--muted);font-size:14px;margin:4px 0 0;min-height:1.2em}
.mkBtns{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.mkLeft .mkBtns button{flex:1}
#mkMsg{color:var(--muted);font-size:14px;margin-top:6px}
@media (max-width:560px){.mkGrid{grid-template-columns:1fr}.mkLeft{position:static}#mkCv{width:100%;height:auto}}
body.touch #mkWin .panel{padding:10px 12px}
body.touch #mkWin h2{font-size:20px;margin-bottom:4px}
body.touch .mkGrid{grid-template-columns:190px 1fr;gap:10px}
body.touch #mkCv{width:190px;height:165px}
body.touch .mkSw button{width:34px;height:34px}
body.touch .mkCh button{padding:8px 10px}
`);
  let win=null,draft=null,editK=null,winOpen=false,from='play',raf=0,t0=0,pendDel=null;
  const $w=id=>win.querySelector('#'+id);
  function build(){
    win=document.createElement('div');win.id='mkWin';win.className='overlay';win.hidden=true;
    let h='<div class="panel"><h2 id="mkTitle">Zombie bauen</h2><div class="mkGrid"><div class="mkLeft"><canvas id="mkCv" width="230" height="200"></canvas>'+
      '<div class="mkBtns"><button type="button" class="big" id="mkSave">Speichern</button><button type="button" class="ghost" id="mkCancel">Abbrechen</button></div><div id="mkMsg"></div></div><div>'+
      '<div class="mkLbl">Name</div><input id="mkName" type="text" maxlength="'+CFG.nameLen+'" autocomplete="off" spellcheck="false">';
    for(let i=0;i<4;i++){h+='<div class="mkLbl">Farbe '+PARTS[i][1]+'</div><div class="mkSw" data-p="'+i+'">';
      COLS.forEach((c,j)=>h+='<button type="button" data-c="'+j+'" title="'+c[1]+'" aria-label="'+PARTS[i][1]+': '+c[1]+'" style="background:'+c[0]+'"></button>');h+='</div>';}
    h+='<div class="mkLbl">Gesicht</div><div class="mkCh" id="mkFace">';
    for(const id of FIDS)h+='<button type="button" class="ghost" data-f="'+id+'"><canvas width="26" height="26"></canvas>'+FACES[id].name+'</button>';
    h+='</div><div class="mkLbl">Größe</div><div class="mkCh" id="mkSize">';
    for(const s of CFG.size)h+='<button type="button" class="ghost" data-s="'+s.id+'">'+s.name+'</button>';
    h+='</div><div class="mkLbl">Fähigkeit (eine)</div><div class="mkCh" id="mkAb">';
    for(const id of AIDS)h+='<button type="button" class="ghost" data-ab="'+id+'">'+ABS[id].name+'</button>';
    h+='</div><p id="mkAbT"></p></div></div></div>';
    win.innerHTML=h;document.body.appendChild(win);
    win.addEventListener('click',e=>{
      const b=e.target.closest('button');if(!b||!draft)return;
      if(b.id==='mkSave'){save();return;}if(b.id==='mkCancel'){close();return;}
      const sw=b.closest('.mkSw');
      if(sw)draft.c[+sw.dataset.p]=+b.dataset.c;
      else if(b.dataset.f)draft.face=b.dataset.f;
      else if(b.dataset.s!==undefined)draft.size=+b.dataset.s;
      else if(b.dataset.ab)draft.ab=b.dataset.ab;
      else return;
      G.beep(660,.05,'square',.025);sync();});
    $w('mkName').addEventListener('input',()=>{if(draft){draft.name=$w('mkName').value;}});
    win.addEventListener('mousedown',e=>e.stopPropagation());
    document.addEventListener('keydown',e=>{if(!winOpen)return;if(e.code==='Escape'){e.preventDefault();close();}else if(e.code==='Enter'&&e.target&&e.target.id==='mkName'){e.preventDefault();save();}});
  }
  function sync(){
    win.querySelectorAll('.mkSw').forEach(sw=>{const p=+sw.dataset.p;sw.querySelectorAll('button').forEach(b=>b.classList.toggle('on',+b.dataset.c===draft.c[p]));});
    win.querySelectorAll('#mkFace button').forEach(b=>{b.classList.toggle('on',b.dataset.f===draft.face);faceIcon(b.dataset.f,b.querySelector('canvas'),COLS[draft.c[0]][0]);});
    win.querySelectorAll('#mkSize button').forEach(b=>b.classList.toggle('on',+b.dataset.s===draft.size));
    win.querySelectorAll('#mkAb button').forEach(b=>b.classList.toggle('on',b.dataset.ab===draft.ab));
    $w('mkAbT').textContent=ABS[draft.ab].t;
    drawPreview($w('mkCv'),draft,0);
  }
  function anim(){if(!winOpen)return;try{drawPreview($w('mkCv'),draft,(performance.now()-t0)/400);}catch(e){}raf=requestAnimationFrame(anim);}
  function open(i){
    try{
      if(G.state!=='play'&&G.state!=='shop')return false;
      const d=data(),old=i!=null?d.list[i]:null;
      if(!old&&d.list.length>=CFG.max){G.toast('Du hast schon '+CFG.max+' Zombies. Lösch erst einen.');return false;}
      if(!win)build();
      editK=old?old.k:null;
      draft=old?{name:old.name,c:old.c.slice(),face:old.face,size:old.size,ab:old.ab}:{name:'',c:[Math.floor(Math.random()*12),Math.floor(Math.random()*12),Math.floor(Math.random()*12),Math.floor(Math.random()*12)],face:FIDS[Math.floor(Math.random()*FIDS.length)],size:1,ab:'schnell'};
      $w('mkName').value=draft.name;$w('mkTitle').textContent=old?'Zombie ändern':'Neuer Zombie';$w('mkMsg').textContent='';
      from=G.state;win.hidden=false;winOpen=true;G.setState('modal');
      sync();t0=performance.now();cancelAnimationFrame(raf);raf=requestAnimationFrame(anim);
      if(!G.touch)setTimeout(()=>{try{if(winOpen&&!draft.name)$w('mkName').focus();}catch(e){}},50);
      return true;
    }catch(e){console.error('Mod-Fehler',e);return false;}
  }
  function close(){
    if(!winOpen)return;winOpen=false;cancelAnimationFrame(raf);win.hidden=true;draft=null;
    try{if(document.activeElement)document.activeElement.blur();}catch(e){}
    if(G.state==='modal'){if(from==='shop')G.openInv('maker');else G.setState('play');}
  }
  function save(){
    const name=cleanName($w('mkName').value);
    if(!name){$w('mkMsg').textContent='Gib deinem Zombie erst einen Namen.';G.SND.no();try{$w('mkName').focus();}catch(e){}return;}
    draft.name=name;
    const r=editK?edit(editK,draft):add(draft);
    if(r<0){$w('mkMsg').textContent='Kein Platz mehr.';return;}
    G.SND.level&&G.SND.level();G.toast(editK?'„'+name+'“ ist geändert.':'„'+name+'“ ist fertig! Er taucht bald in den Welten auf.');
    close();
  }

  /* ================= Liste ändern ================= */
  function add(def){
    const d=data();if(d.list.length>=CFG.max)return -1;
    let k=null;for(let i=0;i<CFG.max;i++)if(!d.list.some(o=>o.k==='MK'+i)){k='MK'+i;break;}
    const o=cleanDef(Object.assign({},def,{on:true,kills:0}),k);d.list.push(o);d.built++;register();G.save();return d.list.length-1;
  }
  function edit(k,def){const d=data(),i=d.list.findIndex(o=>o.k===k);if(i<0)return -1;const o=d.list[i];
    d.list[i]=cleanDef(Object.assign({},def,{on:o.on,kills:o.kills}),k);register();
    for(const z of G.zombies)if(z._mk===k&&z.t.mk)z.t.name=d.list[i].name;G.save();return i;}
  function remove(i){
    const d=data(),o=d.list[i];if(!o)return false;d.list.splice(i,1);
    for(const z of G.zombies)if(z._mk===o.k&&z.t.mk){const b=G.ZT[z._mkBase]||G.ZT.N;z.t=b;z._mk=null;}
    register();G.save();return true;
  }
  function toggle(i){const o=data().list[i];if(!o)return false;o.on=!o.on;return o.on;}
  function spawn(i,x,z){
    const def=data().list[i];if(!def)return null;
    const sp=G.spawners&&G.spawners.find(s=>!s.big&&!s.once&&s.type&&!(s.type.size>1));
    const zo=G.spawnFree(sp?sp.type.k:'N',x,z,1);zo._mk=null;return convert(zo,def);
  }

  /* ================= Inventar-Reiter ================= */
  G.invTab({id:'maker',label:'Baukasten',render(){
    try{
      const d=data();let h=G.grp('Zombie-Baukasten: Erfinde deine eigenen Zombies!');
      h+=G.row(false,'','So geht es','Eingeschaltete Zombies kommen in Welt 1 bis 6 aus den Spawnern. Wie stark sie sind, hängt von der Welt ab. Höchstens '+CFG.max+' Zombies.',
        G.act('Neuer Zombie','mk:new',d.list.length>=CFG.max));
      if(!d.list.length)h+=G.row(false,'','Noch keine Zombies','Tipp auf „Neuer Zombie“ und leg los.','');
      d.list.forEach((o,i)=>{
        const u=thumb(o),ic=u?'<span class="ic" style="background-image:url('+u+')"></span>':G.swt(COLS[o.c[1]][0]);
        const info=FACES[o.face].name+' · '+CFG.size[o.size].name+' · '+ABS[o.ab].name+' · '+o.kills+' besiegt';
        const acts='<span class="acts">'+G.act('Taucht auf: '+(o.on?'an':'aus'),'mk:tog:'+i)+G.act('Ändern','mk:edit:'+i)+
          (pendDel===o.k?'<button type="button" class="danger" data-a="mk:del:'+i+'">Wirklich löschen?</button>':G.act('Löschen','mk:ask:'+i))+'</span>';
        h+=G.row(o.on,ic,G.esc(o.name),info,acts);});
      return h;
    }catch(e){console.error('Mod-Fehler',e);return G.row(false,'','Hier ist etwas schiefgegangen.','','');}
  }});
  HOOK.shopAct.push((k,a)=>{
    if(k!=='mk')return false;const i=+a[2];
    if(a[1]==='new'){pendDel=null;open(null);}
    else if(a[1]==='edit'){pendDel=null;open(i);}
    else if(a[1]==='tog'){pendDel=null;const on=toggle(i);G.SND.buy();G.toast(on?'Er taucht jetzt wieder auf.':'Er taucht jetzt nicht mehr auf.');}
    else if(a[1]==='ask'){const o=data().list[i];pendDel=o?o.k:null;}
    else if(a[1]==='del'){const o=data().list[i];if(o&&pendDel===o.k&&remove(i))G.toast('„'+o.name+'“ ist gelöscht.');pendDel=null;}
    return true;
  });

  /* ================= Erfolge ================= */
  G.achDef('mk_first','Erfinder','Baue deinen ersten eigenen Zombie.',()=>data().built>=1,1);
  G.achDef('mk_kill10','Gegen die eigene Erfindung','Besiege 10 deiner eigenen Zombies.',()=>data().kills>=10,2);

  HOOK.start.push(()=>{cache=null;data();register();});
  HOOK.world.push(()=>{try{register();}catch(e){}});

  G.shared.maker={get list(){return data().list;},add:d=>add(d||{}),remove,toggle,spawn,open:i=>open(i==null?null:i),close,
    get isOpen(){return winOpen;},CFG,FACES,ABS,COLS};
});
