/* Oberfläche aufräumen und neue Startseite.
   - Drei-Punkte-Knopf oben rechts öffnet ein Menü (Inventar, Mitspielen, Tagebuch, Figur, Ansicht, Pause) und die Anzeige-Schalter.
   - Standard: weniger Anzeigen (Uhr, Wetter und Hinweiszeile aus, Aufgabe kurz). Alles lässt sich im Menü wieder einschalten.
   - Kleinere Kästen in der Schnellleiste.
   - Startseite: Held, großer Spielen-Knopf, Zusammen spielen mit Code, Spielstand per Code, Steuerung zum Aufklappen.
   Muss als letzte Mod geladen werden. Für Tests: G.shared.ui */
MVZ.mod('ui',function(G){
  'use strict';
  const {HOOK,$}=G;
  const DEF={quest:'kurz',mini:true,miniTouch:false,clock:false,weather:false,status:false};
  const data=()=>{const d=G.data('ui',{show:{}});for(const k in DEF)if(!(k in d.show))d.show[k]=DEF[k];return d;};
  function apply(){const s=data().show,b=document.body.classList;
    b.toggle('ui-qshort',s.quest==='kurz');b.toggle('ui-qoff',s.quest==='aus');b.toggle('ui-nomini',!s.mini);b.toggle('ui-minitouch',!!s.miniTouch);
    b.toggle('ui-noclock',!s.clock);b.toggle('ui-nowx',!s.weather);b.toggle('ui-nostatus',!s.status);}

  G.css(`
body.ui-qshort #quest h3:not(:first-of-type),body.ui-qshort #mText,body.ui-qshort #reset{display:none}
body.ui-qoff #quest,body.ui-nomini #miniWrap,body.touch:not(.ui-minitouch) #miniWrap,body.ui-noclock #dnClock,body.ui-nowx #wxT,body.ui-nostatus #status{display:none!important}
.slot{width:42px;height:42px;background-size:28px 28px;border-width:2px;margin-left:-2px}
.slot em{font-size:12px;right:2px}
body.touch .slot{width:36px;height:36px;background-size:24px 24px}
body.touch .slot em{font-size:10px}
body.touch.slots-many #hotbar{width:206px}
#top{padding-right:52px}
#uiDots{position:absolute;top:13px;right:14px;width:38px;height:34px;pointer-events:auto;padding:0;border-radius:9px;border:2px solid #0b0f0c;background:rgba(31,42,35,.92);color:var(--paper);font:700 22px/1 var(--f-body);letter-spacing:1px;z-index:6}
#uiDots:hover{background:#2c3b31}
body.touch #top{padding-right:4px}
body.touch:not(.ui-minitouch) #who{left:8px}
body.touch #uiDots{top:5px;right:6px;width:34px;height:30px;font-size:18px;border-radius:7px}
body.touch #touch #tPause,body.touch #touch #tInv,body.touch #touch #tCam{display:none}
body.touch #tEat{right:46px}
#uiMenu{position:fixed;inset:0;z-index:35;display:flex;justify-content:flex-end;align-items:flex-start;padding:56px 14px 14px;background:rgba(8,12,9,.35)}
#uiMenu[hidden]{display:none}
#uiMenu .card{width:min(330px,92vw);max-height:100%;overflow:auto;background:#1b241e;border:2px solid #0b0f0c;border-radius:14px;padding:12px;box-shadow:0 14px 40px rgba(0,0,0,.5)}
#uiMenu h4{margin:10px 2px 6px;font:400 11px var(--f-display);color:var(--muted);letter-spacing:.06em}
#uiMenu h4:first-child{margin-top:0}
#uiMenu .grid{display:grid;grid-template-columns:1fr 1fr;gap:6px}
#uiMenu .grid button{border-radius:10px;border:0;border-bottom:3px solid #0b0f0c;background:#2c3b31;color:var(--paper);font:600 14px var(--f-body);padding:10px 8px;text-align:left}
#uiMenu .grid button.main{grid-column:1/-1;background:var(--grass);color:#10240a;text-align:center;font-weight:700}
#uiMenu .tg{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 4px;border-top:1px solid #2c3b31;font-size:14px}
#uiMenu .tg button{min-width:70px;border-radius:8px;border:0;border-bottom:3px solid #0b0f0c;padding:5px 10px;font:600 13px var(--f-body);background:#3a4a3f;color:var(--paper)}
#uiMenu .tg button.on{background:var(--grass);color:#10240a}
body.touch #uiMenu{padding:40px 8px 8px}
body.touch #uiMenu .grid button{padding:8px 6px;font-size:13px}
`);

  /* ---------- Drei-Punkte-Menü ---------- */
  const hud=$('hud'),dots=document.createElement('button');dots.id='uiDots';dots.type='button';dots.title='Menü';dots.setAttribute('aria-label','Menü');dots.textContent='⋯';
  hud.appendChild(dots);
  const menu=document.createElement('div');menu.id='uiMenu';menu.hidden=true;document.body.appendChild(menu);
  const SH=G.shared;
  const ITEMS=[
    ['inv','Inventar',()=>true],['mp','Mitspielen',()=>SH.mp],['diary','Tagebuch',()=>SH.diary],['looks','Figur gestalten',()=>SH.looks],
    ['cam','Ansicht wechseln',()=>true],['pause','Pause und Einstellungen',()=>true]];
  /* Andere Mods (vor ui geladen) hängen Knöpfe an: G.shared.uiMenuItems.push({id,label,show(),run()}) */
  const EXTRA=SH.uiMenuItems||(SH.uiMenuItems=[]);
  const TOG=[['quest','Aufgabe',['kurz','ganz','aus']],['mini','Minikarte'],['miniTouch','Minikarte am Handy'],['clock','Uhr'],['weather','Wetter'],['status','Hinweiszeile']];
  function draw(){const s=data().show;let h='<div class="card"><h4>Menü</h4><div class="grid"><button class="main" data-a="close">Weiterspielen</button>';
    for(const it of ITEMS)if(it[2]())h+='<button data-a="'+it[0]+'">'+it[1]+'</button>';
    for(const it of EXTRA){let v=true;try{v=!it.show||it.show();}catch(e){v=false;}if(v)h+='<button data-a="x:'+it.id+'">'+it.label+'</button>';}
    h+='</div><h4>Anzeige</h4>';
    for(const t of TOG){if(t[0]==='miniTouch'&&!G.touch)continue;if(t[0]==='mini'&&G.touch)continue;const v=s[t[0]];const lbl=t[2]?(v==='kurz'?'Kurz':v==='ganz'?'Ganz':'Aus'):(v?'An':'Aus');
      h+='<div class="tg"><span>'+t[1]+'</span><button data-t="'+t[0]+'" class="'+(v&&v!=='aus'?'on':'')+'">'+lbl+'</button></div>';}
    menu.innerHTML=h+'</div>';}
  let wasPlay=false;
  function open(){if(!menu.hidden)return true;if(G.state!=='play')return false;wasPlay=true;G.setState('modal');draw();menu.hidden=false;return true;}
  function close(resume){if(menu.hidden)return;menu.hidden=true;if(resume!==false&&G.state==='modal')G.setState('play');}
  function act(a){
    close(true);
    if(a==='close')return;
    if(a.startsWith('x:')){const it=EXTRA.find(x=>'x:'+x.id===a);if(it)try{it.run();}catch(e){console.error('Mod-Fehler',e);}return;}
    if(a==='inv')G.openShop('inv');
    else if(a==='mp'&&SH.mp)SH.mp.open();
    else if(a==='diary'&&SH.diary)SH.diary.open();
    else if(a==='looks'&&SH.looks)SH.looks.open();
    else if(a==='cam')$('tCam').click();
    else if(a==='pause')G.setState('pause');}
  dots.addEventListener('click',e=>{e.stopPropagation();if(menu.hidden)open();else close(true);});
  dots.addEventListener('pointerdown',e=>e.stopPropagation());dots.addEventListener('touchstart',e=>e.stopPropagation(),{passive:true});
  menu.addEventListener('click',e=>{const b=e.target.closest('button');if(!b){if(e.target===menu)close(true);return;}
    if(b.dataset.t){const k=b.dataset.t,s=data().show,t=TOG.find(x=>x[0]===k);s[k]=t[2]?t[2][(t[2].indexOf(s[k])+1)%t[2].length]:!s[k];apply();draw();G.save&&G.save();return;}
    act(b.dataset.a);});
  addEventListener('keydown',e=>{if(!menu.hidden&&(e.code==='Escape'||e.code==='Tab')){e.preventDefault();e.stopImmediatePropagation();close(true);}
    else if(e.code==='Tab'&&G.state==='play'){e.preventDefault();open();}},true);
  HOOK.start.push(apply);apply();

  /* ---------- Startseite ---------- */
  G.css(`
#menu .panel.mstart{width:min(720px,100%);border-radius:18px;border:2px solid #0b0f0c;background:linear-gradient(180deg,#22302699,#1b241eee),#1b241e;box-shadow:0 20px 60px rgba(0,0,0,.55);padding:22px 24px}
#menu .mstart .ms-hero{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap}
#menu .mstart .ver{margin:2px 0 0;color:var(--gold);font:400 11px var(--f-display)}
#menu .mstart .sub{margin:8px 0 14px}
.ms-grid{display:grid;grid-template-columns:1.3fr 1fr;gap:12px}
.ms-card{background:#243128;border:2px solid #0b0f0c;border-radius:14px;padding:12px 14px}
.ms-card h3{margin:0 0 8px;font:400 12px var(--f-display);color:var(--muted);letter-spacing:.06em}
.ms-card p{margin:0 0 8px;color:var(--muted);font-size:14px}
.ms-card .skins{margin:8px 0 6px;gap:6px}
.ms-card .skin{padding:6px 8px 4px;font-size:12px;border-radius:9px}
.ms-card .fig{transform:scale(.8);margin:-5px 0}
.ms-card #lkMenu{margin:6px 0 0;border-radius:9px}
.ms-play{display:flex;flex-direction:column;gap:8px;justify-content:center}
.ms-play #btnPlay{font-size:24px;padding:16px;border-radius:12px}
.ms-play button.ghost,.ms-row button{border-radius:10px}
.ms-row{display:flex;gap:8px;flex-wrap:wrap}
.ms-row button{flex:1;min-width:130px;font-size:15px;padding:9px 10px;background:#3f8fe0;border-bottom-color:#2a62a0;color:#fff}
.ms-row button.alt{background:#2c3b31;border-bottom-color:#0b0f0c;color:var(--paper)}
#menu details.ms-keys{margin-top:12px;background:#243128;border:2px solid #0b0f0c;border-radius:14px;padding:8px 14px}
#menu details.ms-keys summary{cursor:pointer;font:400 12px var(--f-display);color:var(--muted);letter-spacing:.06em;padding:4px 0}
#menu details.ms-keys dl{margin:8px 0 4px}
@media (max-width:640px){.ms-grid{grid-template-columns:1fr}}
body.touch #menu .panel.mstart{padding:12px 14px}
body.touch .ms-grid{grid-template-columns:1.25fr 1fr 1fr;gap:8px}body.touch .ms-grid>.ms-card[style]{grid-column:auto!important}body.touch .ms-row{flex-direction:column}body.touch .ms-row button{min-width:0}body.touch .ms-card p{font-size:12px}body.touch .ms-card .skins{flex-wrap:nowrap;gap:4px;margin:6px 0 4px}body.touch .ms-card .skin{padding:3px 4px;font-size:0;gap:0}body.touch .ms-card .fig{transform:scale(.62);margin:-9px -6px}body.touch .ms-card #lkMenu{padding:5px 10px;font-size:13px}body.touch .ms-card input[type=text]{font-size:15px;padding:5px 8px}body.touch .rowf label{display:none}
body.touch .ms-card{padding:8px 10px}
body.touch .ms-play #btnPlay{font-size:20px;padding:10px}
body.touch #menu .mstart .sub{display:none}
`);
  try{
    const panel=document.querySelector('#menu .panel'),setup=panel&&panel.querySelector('.setup');
    if(panel&&setup){panel.classList.add('mstart');
      const h1=panel.querySelector('h1'),ver=panel.querySelector('.ver'),sub=panel.querySelector('.sub');
      if(ver)ver.textContent='Alpha 1.3 · Version '+(window.MVZ_VERSION||'?')+' · erfunden von Teejay';
      const hero=document.createElement('div');hero.className='ms-hero';const ht=document.createElement('div');if(h1)ht.appendChild(h1);if(ver)ht.appendChild(ver);hero.appendChild(ht);
      panel.insertBefore(hero,panel.firstChild);if(sub)sub.textContent='Rette Schloss Berzom! Besiege Zombies, sammle Münzen und spiel mit Freunden zusammen.';
      const grid=document.createElement('div');grid.className='ms-grid';
      // Karte 1: dein Held
      const c1=document.createElement('div');c1.className='ms-card';c1.innerHTML='<h3>Dein Held</h3>';
      const rowf=setup.querySelector('.rowf'),skins=setup.querySelector('#skins'),lk=document.getElementById('lkMenu');
      if(rowf)c1.appendChild(rowf);if(skins)c1.appendChild(skins);if(lk)c1.appendChild(lk);
      // Karte 2: Spielen
      const c2=document.createElement('div');c2.className='ms-card ms-play';
      const btns=setup.querySelector('.btns');if(btns){for(const b of [...btns.children])c2.appendChild(b);btns.remove();}
      const relabel=()=>{const imp=document.getElementById('btnImport');if(imp&&imp.textContent!=='Spielstand mit Code laden'){imp.textContent='Spielstand mit Code laden';if(imp.parentNode!==c2)c2.appendChild(imp);}};relabel();setTimeout(relabel,0);setTimeout(relabel,500);
      grid.appendChild(c1);grid.appendChild(c2);
      // Karte 3: Zusammen spielen
      const c3=document.createElement('div');c3.className='ms-card';c3.style.gridColumn='1/-1';
      c3.innerHTML='<h3>Zusammen spielen</h3><p>Bis zu 4 Spieler. Einer erstellt ein Spiel und zeigt seinen QR-Code, die anderen scannen ihn mit der Handy-Kamera.</p>'+
        '<div class="ms-row"><button type="button" id="msHost">Spiel erstellen</button><button type="button" id="msJoin" class="alt">Mit Code beitreten</button></div>';
      grid.appendChild(c3);
      setup.replaceWith(grid);
      // Steuerung zum Aufklappen
      const kb=panel.querySelector('dl.keys.kb'),tc=panel.querySelector('dl.keys.tc');
      if(kb||tc){const d=document.createElement('details');d.className='ms-keys';d.innerHTML='<summary>Steuerung anzeigen</summary>';if(kb)d.appendChild(kb);if(tc)d.appendChild(tc);grid.after(d);}
      let pend=null;
      const go=k=>{pend=k;const p=document.getElementById('btnPlay');if(p&&!p.disabled)p.click();};
      document.getElementById('msHost').addEventListener('click',()=>go('host'));
      document.getElementById('msJoin').addEventListener('click',()=>go('join'));
      HOOK.update.push(()=>{if(!pend||G.state!=='play'||!SH.mp)return;const k=pend;pend=null;SH.mp.open();
        if(k==='host'){const b=document.querySelector('#mpBox [data-a="inv"]');if(b)b.click();}
        else setTimeout(()=>{const t=document.getElementById('mpIn');if(t)t.focus();},50);});
    }
  }catch(e){console.error('ui Startseite',e);}

  /* Handy: Der Antipp-Hinweis (z. B. „Portal benutzen“) steht immer über der Gegenstands-Leiste.
     Mit hohem Level hat die Leiste 2 Reihen und hat den Hinweis vorher verdeckt (Fehler 5.12.). */
  try{let lastB='';
    const fitPrompt=()=>{try{const pr=document.getElementById('prompt'),hb=document.getElementById('hotbar');if(!pr||!hb)return;
      if(!document.body.classList.contains('touch')||!hb.offsetHeight){if(lastB){pr.style.bottom='';lastB='';}return;}
      let top=hb.getBoundingClientRect().top;const ri=document.getElementById('right');if(ri&&ri.offsetHeight){const rr=ri.getBoundingClientRect();if(rr.height>4&&rr.top<top)top=rr.top;}/* 12.12.: Faehigkeiten-Knoepfe sitzen am Handy ueber der Leiste */const b=Math.max(62,Math.round(window.innerHeight-top+8))+'px';
      if(b!==lastB){pr.style.bottom=b;lastB=b;}}catch(e){}};
    setInterval(fitPrompt,250);window.addEventListener('resize',fitPrompt);G.shared.fitPrompt=fitPrompt;
  }catch(e){console.error('ui Hinweis',e);}

  G.shared.ui={data,apply,open,close,get isOpen(){return!menu.hidden;}};
});
