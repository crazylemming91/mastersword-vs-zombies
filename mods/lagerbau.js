/* Lager gestalten (3.12.): Deko aus dem Lager-Wettbewerb selbst hinstellen, drehen, verschieben und wegräumen.
   Start: Inventar > „Lager“ > „Lager gestalten“, oder im Drei-Punkte-Menü, solange du im Lager bist.
   Das gewählte Teil schwebt vor dir her. Grün heißt: passt. Rot heißt: geht hier nicht (Weg, Haus, Hindernis).
   „Aufheben“ nimmt das Teil vor dir hoch, dann kannst du es woanders hinstellen. Bleibt es in der Hand, liegt es in der Kiste.
   Die Plätze gelten für die Lager aller Hauptwelten (Vorschlag). Passt ein Teil in einer Welt nicht, fehlt es nur dort.
   Gespeichert wird in den Daten von contest (place). Für Tests: G.shared.lagerbau */
MVZ.mod('lagerbau',function(G){
  'use strict';
  const {HOOK,P,M}=G;
  const hyp=Math.hypot;
  const CFG={reach:2.8,grab:2.2,grid:.5,undo:40};   // Vorschlag: Abstand vor dir, Greif-Weite, Raster, Schritte zum Zurücknehmen
  const C=()=>G.shared.contest;
  const mainW=()=>{const W=G.W;return !!W&&(G.S.world<6||!!W.main);};
  let on=false,sel=0,rot=0,undo=[],msgT=0;
  const ghost={x:0,z:0,ok:false,why:'',near:null};

  /* ---------- Teile ---------- */
  const types=()=>{const c=C();if(!c)return[];const own=c.data().own||{};return c.DECO.filter(it=>(own[it.id]|0)>0);};
  const keysOf=id=>{const c=C(),n=(c.data().own[id]|0),r=[];for(let k=0;k<n;k++)r.push(id+'#'+k);return r;};
  /* frei = liegt in der Kiste oder stellt sich gerade von selbst hin */
  function freeKey(id){const P_=C().pl(),ks=keysOf(id);return ks.find(k=>P_[k]&&P_[k].off)||ks.find(k=>!P_[k])||null;}
  const freeCount=id=>{const P_=C().pl();return keysOf(id).filter(k=>!P_[k]||P_[k].off).length;};
  const cur=()=>{const t=types();if(!t.length)return null;sel=((sel%t.length)+t.length)%t.length;return t[sel];};
  const boxOf=(id)=>/^(brunnen|statue)$/.test(id);

  /* ---------- Ablauf ---------- */
  function whyStart(){
    const c=C();if(!c)return 'Hier gibt es nichts zu gestalten.';
    if(G.state!=='play'&&G.state!=='shop')return 'Jetzt nicht.';
    if(!mainW())return 'Gestalten geht nur im Lager einer Hauptwelt.';
    if(!G.inLager(P.x,P.z))return 'Geh erst ins Lager.';
    if(!types().length)return 'Kauf zuerst Deko im Inventar unter „Lager“.';
    return '';}
  function start(){const w=whyStart();if(w){G.toast(w);G.SND.no&&G.SND.no();return false;}
    on=true;undo=[];const t=types();const i=t.findIndex(it=>freeCount(it.id)>0);sel=i>=0?i:0;rot=0;
    if(G.state!=='play'&&G.setState)G.setState('play');
    G.toast(G.touch?'Lauf herum. Grün heißt: passt. Dann „Hinstellen“.':'Grün heißt: passt. Linksklick stellt hin, R dreht, Q hebt auf, X ist fertig.');
    draw(true);return true;}
  function stop(quiet){if(!on)return;on=false;if(bar)bar.hidden=true;
    if(!quiet){const c=C(),P_=c.pl();const n=Object.keys(P_).filter(k=>P_[k]&&P_[k].off).length;G.toast(n?'Fertig! '+n+' Teil'+(n>1?'e liegen':' liegt')+' in der Kiste.':'Fertig! Dein Lager sieht toll aus.');}
    G.save&&G.save();}
  function snap(){return JSON.stringify(C().pl());}
  function push(){undo.push(snap());if(undo.length>CFG.undo)undo.shift();}
  function apply(){const c=C();c.relayout();G.refresh();G.save&&G.save();}
  function setPlace(o){const d=C().data();d.place=o;}

  function aim(){
    const it=cur();ghost.near=null;if(!it){ghost.ok=false;ghost.why='Keine Deko.';return;}
    const g=CFG.grid,x=Math.round((P.x+Math.sin(P.yaw)*CFG.reach)/g)*g,z=Math.round((P.z-Math.cos(P.yaw)*CFG.reach)/g)*g;
    ghost.x=x;ghost.z=z;
    if(!freeCount(it.id)){ghost.ok=false;ghost.why='Alle '+it.name+' stehen schon.';}
    else{ghost.why=C().why(it.id,x,z,rot,undefined,null);ghost.ok=!ghost.why;}
    let bd=CFG.grab;for(const s of C().spots){const d=hyp(s.x-x,s.z-z);if(d<bd){bd=d;ghost.near=s;}}
  }
  function put(){if(!on)return false;aim();const it=cur();if(!it)return false;
    if(!ghost.ok){say(ghost.why||'Hier nicht.');G.SND.no&&G.SND.no();return false;}
    const key=freeKey(it.id);if(!key)return false;
    push();const P_=C().pl();P_[key]={x:ghost.x,z:ghost.z,r:rot&3};apply();
    G.puff(ghost.x,.6,ghost.z,[1,.9,.5],12);G.beep(660,.08,'triangle',.05);setTimeout(()=>G.beep(880,.1,'triangle',.05),70);
    if(!freeCount(it.id)){const t=types(),j=t.findIndex(q=>freeCount(q.id)>0);if(j>=0)sel=j;}
    draw(true);return true;}
  function pick(){if(!on)return false;aim();const s=ghost.near;
    if(!s){say('Hier steht nichts zum Aufheben. Schau auf ein Teil.');G.SND.no&&G.SND.no();return false;}
    push();const P_=C().pl();P_[s.key]={off:1};const t=types();const j=t.findIndex(q=>q.id===s.k);if(j>=0)sel=j;rot=s.r|0;apply();
    G.puff(s.x,.6,s.z,[.8,.8,.85],10);G.beep(520,.08,'triangle',.05);
    say('Aufgehoben. Stell es woanders hin.');draw(true);return true;}
  function back(){if(!on||!undo.length){say('Nichts zum Zurücknehmen.');return false;}setPlace(JSON.parse(undo.pop()));apply();G.beep(440,.08,'triangle',.04);draw(true);return true;}
  function turn(){if(!on)return;rot=(rot+1)&3;G.beep(600,.05,'triangle',.03);draw(true);}
  function next(d){if(!on)return;sel+=d;rot=0;cur();draw(true);}
  function autoAll(){const c=C();if(!c)return;setPlace({});apply();G.toast('Alle Teile stellen sich wieder von selbst hin.');}
  function boxAll(){const c=C();if(!c)return;const P_={};for(const it of types())for(const k of keysOf(it.id))P_[k]={off:1};setPlace(P_);apply();G.toast('Alle Teile liegen jetzt in der Kiste.');}
  function say(t){const e=G.$('lbMsg');if(e){e.textContent=t;msgT=2.5;}}

  /* ---------- Anzeige ---------- */
  G.css('#lbBar{position:absolute;left:50%;top:64px;transform:translateX(-50%);z-index:30;pointer-events:auto;padding:7px 10px 8px;max-width:calc(100vw - 24px);box-sizing:border-box;text-align:center;font:700 14px var(--f-body,system-ui);color:var(--paper,#fff);border-color:var(--gold,#f4c430)}'+
    '#lbBar[hidden]{display:none}#lbBar .t{display:flex;gap:8px;align-items:center;justify-content:center;margin-bottom:6px;white-space:nowrap}#lbBar .t b{font:700 16px var(--f-display,system-ui);color:var(--gold,#f4c430)}#lbBar .t i{font-style:normal;opacity:.8;font-size:13px}'+
    '#lbBar .b{display:flex;gap:5px;flex-wrap:wrap;justify-content:center}#lbBar button{min-width:44px;min-height:38px;padding:4px 9px;font:700 13px var(--f-body,system-ui);border-radius:9px;border:2px solid rgba(255,255,255,.35);background:rgba(20,26,22,.82);color:#fff;cursor:pointer}'+
    '#lbBar button.go{background:#2f9d46;border-color:#7fd68a}#lbBar button.go.no{background:#7a2f2a;border-color:#e0453c}#lbBar button:disabled{opacity:.45}#lbBar .k{opacity:.6;font-size:11px;margin-left:3px}'+
    '#lbBar .m{min-height:16px;font-size:12px;color:#ffd36b;margin-top:4px}'+
    'body.touch #lbBar{top:40px;padding:3px 5px 4px;font-size:12px;max-width:440px}body.touch #lbBar .b{flex-wrap:nowrap;gap:3px}body.touch #lbBar button{min-height:36px;min-width:36px;padding:2px 6px;font-size:11px}body.touch #lbBar .t{margin-bottom:3px}body.touch #lbBar .t b{font-size:13px}body.touch #lbBar .m{min-height:13px;font-size:11px;margin-top:2px}body.touch #lbBar .k{display:none}');
  let bar=null,sig='';
  function draw(force){
    if(!on){if(bar)bar.hidden=true;return;}
    if(!bar){bar=G.hud('<div id="lbBar" class="plate" hidden><div class="t"><b id="lbName"></b><i id="lbInfo"></i></div><div class="b">'+
      '<button data-a="prev" aria-label="Teil davor">&lsaquo;</button><button data-a="next" aria-label="Nächstes Teil">&rsaquo;</button>'+
      '<button data-a="rot">Drehen<span class="k">R</span></button><button data-a="put" class="go">Hinstellen<span class="k">Klick</span></button>'+
      '<button data-a="pick">Aufheben<span class="k">Q</span></button><button data-a="undo">Zurück<span class="k">Z</span></button><button data-a="done">Fertig<span class="k">X</span></button></div><div class="m" id="lbMsg"></div></div>');
      bar.addEventListener('pointerdown',e=>{const b=e.target.closest('button[data-a]');if(!b)return;e.preventDefault();e.stopPropagation();
        try{const a=b.dataset.a;if(a==='prev')next(-1);else if(a==='next')next(1);else if(a==='rot')turn();else if(a==='put')put();else if(a==='pick')pick();else if(a==='undo')back();else if(a==='done')stop();}catch(err){console.error('Mod-Fehler',err);}});
      bar.addEventListener('mousedown',e=>e.stopPropagation());}
    const it=cur(),n=it?freeCount(it.id):0,own=it?(C().data().own[it.id]|0):0;
    const s=(it?it.id:'')+'|'+n+'|'+own+'|'+ghost.ok+'|'+(ghost.near?1:0)+'|'+undo.length;
    bar.hidden=false;if(!force&&s===sig)return;sig=s;
    G.$('lbName').textContent=it?it.name:'Keine Deko';
    G.$('lbInfo').textContent=it?(n?n+' von '+own+' frei':'alle stehen'):'';
    const go=bar.querySelector('[data-a="put"]');go.classList.toggle('no',!ghost.ok);go.disabled=!n;
    bar.querySelector('[data-a="pick"]').disabled=!ghost.near;bar.querySelector('[data-a="undo"]').disabled=!undo.length;
  }

  /* ---------- Eingaben ---------- */
  addEventListener('keydown',e=>{
    if(!on||G.state!=='play'||(e.target&&e.target.tagName==='INPUT'))return;
    const c=e.code;let used=true;
    if(c==='KeyR')turn();else if(c==='KeyQ')pick();else if(c==='KeyZ')back();else if(c==='KeyX'||c==='Escape')stop();
    else if(c==='Enter')put();else if(c==='Digit1'||c==='BracketLeft'||c==='ArrowLeft')next(-1);else if(c==='Digit2'||c==='BracketRight'||c==='ArrowRight')next(1);
    else used=false;
    if(used&&c!=='Escape'){e.stopImmediatePropagation();e.preventDefault();}
  },true);
  const cv=G.$('gl');
  if(cv)cv.addEventListener('mousedown',e=>{if(!on||e.button!==0||G.state!=='play'||G.touch)return;if(document.pointerLockElement!==cv)return;try{put();}catch(err){console.error('Mod-Fehler',err);}});

  /* ---------- Jeden Frame ---------- */
  HOOK.update.push(dt=>{
    if(!on)return;
    if(!C()||!mainW()||!G.inLager(P.x,P.z)){stop(true);G.toast('Du hast das Lager verlassen. Gestalten ist aus.');return;}
    P.atkCd=Math.max(P.atkCd,.15);if(P.draw>0)P.draw=0;      // kein Schwert, kein Bogen beim Gestalten
    aim();if(msgT>0){msgT-=dt;if(msgT<=0){const m=G.$('lbMsg');if(m)m.textContent='';}}
    if(!ghost.ok&&ghost.why&&msgT<=0){const m=G.$('lbMsg');if(m&&m.textContent!==ghost.why)m.textContent=ghost.why;}
    else if(ghost.ok&&msgT<=0){const m=G.$('lbMsg');if(m&&m.textContent)m.textContent='';}
    draw(false);
  });
  HOOK.death.push(()=>stop(true));
  HOOK.world.push(()=>stop(true));
  HOOK.render.push((dyn,dynT)=>{
    if(!on)return;const it=cur();if(!it)return;
    const h=C().halfOf(it.id,rot),x=ghost.x,z=ghost.z,col=ghost.ok?[.3,1,.4]:[1,.3,.25],t=G.time,hi=boxOf(it.id)?2.2:1.2;
    dynT.box(null,x-h[0]-.08,.03,z-h[1]-.08,x+h[0]+.08,.08,z+h[1]+.08,col,.55);
    dynT.box(null,x-h[0],.08,z-h[1],x+h[0],hi,z+h[1],col,.18+.06*Math.sin(t*5));
    /* Pfeil: hier ist vorne */
    const b=M.mul(M.tr(x,0,z),M.ry(rot*Math.PI/2)),fz=(rot%2?h[0]:h[1])+.25;
    dynT.box(b,-.12,.06,fz-.1,.12,.11,fz+.25,[1,1,1],.7);
    const s=ghost.near;if(s){const o=C().halfOf(s.k,s.r);dynT.box(null,s.x-o[0]-.15,.02,s.z-o[1]-.15,s.x+o[0]+.15,.05,s.z+o[1]+.15,[1,.85,.2],.5+.2*Math.sin(t*6));}
  });

  /* ---------- Knöpfe im Inventar und im Menü ---------- */
  if(G.tabExt)G.tabExt('lager',()=>{const c=C();if(!c)return'';const P_=c.pl(),own=types().reduce((a,it)=>a+(c.data().own[it.id]|0),0);
    const man=Object.keys(P_).filter(k=>P_[k]&&!P_[k].off).length,box=Object.keys(P_).filter(k=>P_[k]&&P_[k].off).length;
    let h=G.grp('Lager gestalten · Deko selbst hinstellen');
    h+=G.row(on,G.swt('#2f9d46'),'Lager gestalten',own?('Selbst gestellt: '+man+' · in der Kiste: '+box+' · von selbst: '+(own-man-box)):'Kauf zuerst Deko (unten).',G.act(on?'Läuft':'Los','lagerbau:start',!own||on));
    if(own)h+=G.row(false,G.swt('#8d9296'),'Alles von selbst','Alle Teile suchen sich wieder selbst einen Platz.',G.act('Zurücksetzen','lagerbau:auto',!(man||box)));
    return h;});
  HOOK.shopAct.push((k,a)=>{if(k!=='lagerbau')return false;if(a[1]==='start'){if(G.closeShop)G.closeShop();else if(G.setState)G.setState('play');start();}else if(a[1]==='auto')autoAll();else if(a[1]==='box')boxAll();return true;});
  const MI=G.shared.uiMenuItems||(G.shared.uiMenuItems=[]);
  MI.push({id:'lagerbau',label:'Lager gestalten',show(){return !on&&mainW()&&G.inLager(P.x,P.z)&&!!C();},run(){start();}});

  G.shared.lagerbau={CFG,start,stop,put,pick,back,turn,next,autoAll,boxAll,aim,ghost,
    get active(){return on;},get sel(){return cur();},set sel(id){const j=types().findIndex(t=>t.id===id);if(j>=0)sel=j;},get rot(){return rot;},set rot(v){rot=v&3;},
    freeKey,freeCount,whyStart};
});
