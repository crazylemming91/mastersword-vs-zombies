/* Einstellungen im Pause-Menü: Schwierigkeit (leicht, normal, schwer), Bildschirm-Ruck an/aus
   und „Spielstand mitnehmen“: den Spielstand als Code kopieren und auf einer anderen Seite oder einem anderen Gerät einfügen.
   Im Startmenü gibt es zusätzlich „Spielstand einfügen“. Alle Zahlen sind Vorschläge. */
MVZ.mod('options',function(G){
  'use strict';
  const {HOOK,MOD,$}=G;
  const DIFF=[
    {id:'leicht',name:'leicht',t:'Zombies machen weniger Schaden, du machst mehr.',zDmg:.6,pDmg:1.3,zSpeed:.9,xp:1,coins:1},
    {id:'normal',name:'normal',t:'So ist das Spiel gedacht.',zDmg:1,pDmg:1,zSpeed:1,xp:1,coins:1},
    {id:'schwer',name:'schwer',t:'Zombies sind stärker und schneller. Dafür gibt es mehr XP und Münzen.',zDmg:1.5,pDmg:.85,zSpeed:1.1,xp:1.25,coins:1.25}];
  const data=()=>G.data('options',{diff:'normal'});
  const diff=()=>DIFF.find(d=>d.id===data().diff)||DIFF[1];
  HOOK.update.push(()=>{const d=diff();MOD.zDmg*=d.zDmg;MOD.pDmg*=d.pDmg;MOD.zSpeed*=d.zSpeed;MOD.xp*=d.xp;MOD.coins*=d.coins;});
  HOOK.hud.push(st=>{if(G.state==='play'&&data().diff!=='normal'&&G.time<8)st.push('Schwierigkeit: '+diff().name);});

  G.css(`
#optSet{margin-top:14px;padding-top:12px;border-top:2px solid var(--line)}
#optSet .btns{margin-top:4px}
#svBox{z-index:40}
#svBox textarea{width:100%;height:120px;font:13px/1.3 monospace;background:#0f1511;color:var(--paper);border:2px solid var(--line);padding:8px;resize:vertical;user-select:text;-webkit-user-select:text;word-break:break-all}
#svBox .note{min-height:1.4em}
body.touch #svBox textarea{height:80px}
`);
  /* Knöpfe im Pause-Menü */
  const pausePanel=document.querySelector('#pause .panel'),first=pausePanel&&pausePanel.querySelector('.btns');
  const box=document.createElement('div');box.id='optSet';
  box.innerHTML='<label>Einstellungen</label><div class="btns"><button class="ghost" type="button" id="optDiff">Schwierigkeit: normal</button><button class="ghost" type="button" id="optShake">Bildschirm-Ruck: an</button><button class="ghost" type="button" id="optSave">Spielstand mitnehmen</button></div><p class="note" id="optNote"></p>';
  if(first)first.after(box);
  function label(){
    const d=diff();$('optDiff').textContent='Schwierigkeit: '+d.name;$('optNote').textContent=d.t;
    const f=G.shared.feel;$('optShake').hidden=!f;if(f)$('optShake').textContent='Bildschirm-Ruck: '+(f.shake?'an':'aus');}
  $('optDiff').addEventListener('click',()=>{const i=DIFF.indexOf(diff());data().diff=DIFF[(i+1)%DIFF.length].id;label();G.save();});
  $('optShake').addEventListener('click',()=>{const f=G.shared.feel;if(f){f.setShake(!f.shake);label();G.save();}});
  // Pause-Menü wird sichtbar: Beschriftung auffrischen
  new MutationObserver(()=>{if(!$('pause').hidden)try{label();}catch(e){}}).observe($('pause'),{attributes:true,attributeFilter:['hidden']});

  /* Spielstand als Code */
  const toB64=u=>{let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s);};
  const fromB64=t=>{const s=atob(t),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u;};
  async function pipe(u,stream){const r=new Response(new Blob([u]).stream().pipeThrough(stream));return new Uint8Array(await r.arrayBuffer());}
  async function encode(obj){
    const u=new TextEncoder().encode(JSON.stringify(obj));
    if(window.CompressionStream){try{return 'MSZ1.'+toB64(await pipe(u,new CompressionStream('deflate-raw')));}catch(e){}}
    return 'MSZ0.'+toB64(u);}
  async function decode(code){
    code=String(code||'').replace(/\s+/g,'');const m=/^MSZ([01])\.(.+)$/.exec(code);if(!m)throw new Error('form');
    let u=fromB64(m[2]);if(m[1]==='1'){if(!window.DecompressionStream)throw new Error('alt');u=await pipe(u,new DecompressionStream('deflate-raw'));}
    const o=JSON.parse(new TextDecoder().decode(u));if(!o||typeof o.level!=='number'||!Array.isArray(o.hot))throw new Error('inhalt');return o;}

  const ov=document.createElement('div');ov.id='svBox';ov.className='overlay';ov.hidden=true;
  ov.innerHTML='<div class="panel"><h2>Spielstand mitnehmen</h2><p class="sub" id="svSub"></p><textarea id="svTxt" spellcheck="false" autocomplete="off"></textarea><p class="note" id="svMsg"></p><div class="btns" id="svBtns"></div></div>';
  document.body.appendChild(ov);
  let back=null,pending=null,armed=false;
  const msg=t=>{$('svMsg').textContent=t;};
  function show(mode,from){
    back=from;pending=null;armed=false;ov.hidden=false;msg('');const ta=$('svTxt');
    if(mode==='copy'){
      $('svSub').textContent='Das ist dein Spielstand als Code. Kopiere ihn und füge ihn auf der neuen Seite oder dem anderen Gerät unter „Spielstand einfügen“ ein.';
      ta.readOnly=true;ta.value='Einen Moment …';
      $('svBtns').innerHTML='<button class="big" type="button" data-sv="copy">Kopieren</button><button class="ghost" type="button" data-sv="paste">Code einfügen</button><button class="ghost" type="button" data-sv="close">Zurück</button>';
      G.save();encode(G.S).then(c=>{ta.value=c;msg('Der Code ist '+G.fmt(c.length)+' Zeichen lang.');}).catch(()=>{ta.value='';msg('Das hat leider nicht geklappt.');});
    }else{
      $('svSub').textContent='Füge hier einen Spielstand-Code ein. Achtung: Der Spielstand auf diesem Gerät wird dann ersetzt.';
      ta.readOnly=false;ta.value='';
      $('svBtns').innerHTML='<button class="big" type="button" data-sv="load">Laden</button>'+(from==='pause'?'<button class="ghost" type="button" data-sv="copy">Meinen Code zeigen</button>':'')+'<button class="ghost" type="button" data-sv="close">Zurück</button>';
      setTimeout(()=>{try{ta.focus();}catch(e){}},50);
    }
  }
  function close(){ov.hidden=true;}
  ov.addEventListener('click',async e=>{
    const b=e.target.closest('button[data-sv]');if(!b)return;const k=b.dataset.sv,ta=$('svTxt');
    if(k==='close'){close();return;}
    if(k==='paste'){show('paste',back);return;}
    if(k==='copy'&&ta.readOnly){
      if(!ta.value.startsWith('MSZ'))return;ta.focus();ta.select();let ok=false;
      try{if(navigator.clipboard&&navigator.clipboard.writeText){await navigator.clipboard.writeText(ta.value);ok=true;}}catch(err){}
      if(!ok){try{ok=document.execCommand('copy');}catch(err){}}
      msg(ok?'Kopiert! Jetzt auf der neuen Seite einfügen.':'Der Code ist markiert. Kopiere ihn mit Strg+C oder lange antippen und „Kopieren“.');return;}
    if(k==='copy'){show('copy',back);return;}
    if(k==='load'){
      if(armed&&pending){if(G.importSave(pending)){msg('Geladen! Das Spiel startet neu …');setTimeout(()=>location.reload(),300);}else msg('Das hat leider nicht geklappt.');return;}
      try{pending=await decode(ta.value);}catch(err){pending=null;msg(err.message==='alt'?'Dieser Browser kann den Code nicht lesen. Probiere einen neueren Browser.':'Das ist kein gültiger Spielstand-Code. Hast du ihn ganz kopiert?');return;}
      armed=true;b.textContent='Wirklich laden?';b.className='danger big';
      msg('Gefunden: '+(pending.name||'Spieler')+', Level '+pending.level+', Welt '+((pending.world||0)+1)+'. Noch einmal tippen zum Laden.');}
  });
  $('optSave').addEventListener('click',()=>show('copy','pause'));
  /* Im Startmenü */
  const mb=document.querySelector('#menu .btns');
  if(mb){const b=document.createElement('button');b.className='ghost';b.type='button';b.id='btnImport';b.textContent='Spielstand einfügen';b.addEventListener('click',()=>show('paste','menu'));mb.appendChild(b);}
  document.addEventListener('keydown',e=>{if(!ov.hidden&&e.code==='Escape'){close();e.stopPropagation();}},true);

  G.shared.options={DIFF,get diff(){return data().diff;},setDiff(id){if(DIFF.some(d=>d.id===id))data().diff=id;},encode,decode,show,close};
});
