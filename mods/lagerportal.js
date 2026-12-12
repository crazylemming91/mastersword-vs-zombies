/* Lager-Portal (3.12.): Im großen Lager steht hinten rechts ein Portal. Damit reist du direkt in das Lager
   einer anderen Hauptwelt, in der du schon warst. Nicht während Boss-Kämpfen, Verteidigung, Invasion oder wenn Zombies dich jagen.
   Kostet nichts (Vorschlag). Für Tests: G.shared.lagerportal */
MVZ.mod('lagerportal',function(G){
  'use strict';
  const {HOOK,P,M}=G;
  const hyp=Math.hypot,err=e=>console.error('Mod-Fehler',e);
  const SPOT={x:34,z:54.4};                    // Mitte des Portals (Vorschlag), Öffnung nach Süden zum Weg
  const FIGHT=9;                               // so nah darf kein jagender Zombie sein
  const BOSS=['brothers','boss','dragon','frost','swamp','castle','tower','underwater','masmia','mastery','arena','dungeon','defense','invasion','abyss','soccer'];
  const mainIdx=i=>{const w=G.WORLDS[i];return !!w&&(i<6||!!w.main);};
  const here=()=>!!(G.W&&G.W.bigLager);
  const data=()=>G.data('lagerportal',{seen:[],trips:0});

  /* ---------- Welche Lager kann man besuchen? ---------- */
  function seen(i){const S=G.S;if(i===0||i===S.world)return true;if(i>=1&&i<=5&&S['visited'+(i+1)])return true;return data().seen.indexOf(G.WORLDS[i].name)>=0;}
  function list(){const S=G.S,out=[];
    G.WORLDS.forEach((w,i)=>{if(!mainIdx(i))return;
      const lv=i<6?(G.WORLD_LV[i]||1):(w.lv||1),lk=w.need?(()=>{try{return w.need()||'';}catch(e){return'';}})():'';
      const ok=seen(i)&&(S.level>=lv||S.test)&&!lk;
      out.push({i,name:w.name||('Welt '+(i+1)),col:w.col||['#5fb03c','#8d9296','#3f8fe0','#e0453c','#777c80','#b03a2e'][i]||'#9aa3a8',here:i===S.world,ok,why:!seen(i)?'Noch nie dort gewesen':lk?lk:(S.level<lv&&!S.test)?'Ab Level '+lv:''});});
    return out;}
  function busy(){
    if(G.state!=='play'&&G.state!=='modal')return 'Jetzt nicht.';
    for(const k of BOSS){const m=G.shared[k];try{if(m&&(m.active===true||(k==='soccer'&&m.match)))return 'Nicht während eines Kampfs oder Spiels!';}catch(e){}}
    if(G.fenceDown)return 'Erst den Zaun reparieren!';
    for(const z of G.zombies){if(z.dead||z.dying>0||!z.aggro)continue;if(hyp(z.x-P.x,z.z-P.z)<FIGHT)return 'Nicht im Kampf! Erst die Zombies besiegen.';}
    return '';}
  function go(i){
    const why=busy()||(here()&&G.inLager(P.x,P.z)?'':'Geh erst zum Lager-Portal.');
    const e=list().find(x=>x.i===i);
    if(why||!e||!e.ok||e.here){G.toast(why||(!e?'Diese Welt gibt es nicht.':e.here?'Hier bist du schon.':e.why+'.'));G.SND.no&&G.SND.no();return false;}
    closeBox();
    try{G.puff(P.x,1,P.z,[.4,.9,1],18);}catch(x){}
    G.travel(i);G.placeAt(G.LAGER_SPAWN);data().trips++;
    if(G.setState&&G.state!=='play')G.setState('play');
    G.toast('Willkommen im Lager von '+(G.W.name||'Welt '+(i+1))+'!');
    try{G.puff(P.x,1,P.z,[.4,.9,1],18);}catch(x){}
    return true;}

  /* ---------- Fenster ---------- */
  G.css('#lpBox{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:10px}#lpBox[hidden]{display:none}'+
    '#lpBox .bx{width:min(440px,94vw);max-height:90vh;overflow:auto;background:rgba(20,26,22,.95);color:#fff;border:3px solid #4fd6c8;border-radius:12px;padding:12px 14px;box-shadow:0 10px 30px rgba(0,0,0,.5)}'+
    '#lpBox h3{margin:0 0 4px;text-align:center;font:700 20px var(--f-display,system-ui);color:#7ff0e2}#lpBox p{margin:0 0 10px;text-align:center;font-size:14px;opacity:.85}'+
    '#lpBox .w{display:flex;align-items:center;gap:10px;padding:6px 4px;border-top:1px solid rgba(255,255,255,.12)}#lpBox .w s{width:18px;height:18px;border-radius:4px;flex:none}#lpBox .w b{flex:1;font-size:15px}#lpBox .w small{display:block;font-weight:400;font-size:12px;opacity:.7}'+
    '#lpBox button{min-height:40px;min-width:84px;padding:4px 12px;border-radius:9px;border:2px solid #7ff0e2;background:#1f7a72;color:#fff;font:700 14px var(--f-body,system-ui);cursor:pointer}#lpBox button:disabled{opacity:.4;border-color:#777;background:#333;cursor:default}'+
    '#lpBox .cl{display:block;margin:10px auto 0;background:#444;border-color:#999}');
  let box=null,boxFromPlay=false;
  function boxEl(){if(box)return box;box=document.createElement('div');box.id='lpBox';box.hidden=true;box.innerHTML='<div class="bx"><h3>Lager-Portal</h3><p>Reise direkt in das Lager einer anderen Welt.</p><div class="ls"></div><button type="button" class="cl" data-w="x">Schließen</button></div>';
    document.body.appendChild(box);
    for(const ev of['mousedown','mouseup','click','touchstart','touchend','touchmove','pointerdown','pointerup','contextmenu'])box.addEventListener(ev,e=>e.stopPropagation());
    box.addEventListener('click',e=>{const b=e.target.closest('button[data-w]');if(!b)return;e.preventDefault();try{if(b.dataset.w==='x')closeBox();else go(+b.dataset.w);}catch(x){err(x);}});
    return box;}
  function openBox(){
    const why=busy();if(why){G.toast(why);G.SND.no&&G.SND.no();return false;}
    const e=boxEl();let h='';
    for(const w of list())h+='<div class="w"><s style="background:'+w.col+'"></s><b>'+G.esc(w.name)+(w.here?'<small>Du bist hier</small>':!w.ok?'<small>'+G.esc(w.why)+'</small>':'')+'</b><button type="button" data-w="'+w.i+'"'+(w.ok&&!w.here?'':' disabled')+'>'+(w.here?'Hier':'Reisen')+'</button></div>';
    e.querySelector('.ls').innerHTML=h;
    if(e.hidden){boxFromPlay=G.state==='play';if(boxFromPlay)G.setState('modal');}
    e.hidden=false;try{document.exitPointerLock&&document.exitPointerLock();}catch(x){}
    return true;}
  function closeBox(){if(!box||box.hidden)return;box.hidden=true;if(boxFromPlay&&G.state==='modal')G.setState('play');boxFromPlay=false;}
  window.addEventListener('keydown',e=>{if(!box||box.hidden)return;if(e.code==='Escape'||e.code==='KeyE'){closeBox();e.preventDefault();e.stopImmediatePropagation();}},true);

  /* ---------- Welt ---------- */
  HOOK.world.push(i=>{try{if(mainIdx(i)){const d=data(),n=G.WORLDS[i].name;if(n&&d.seen.indexOf(n)<0)d.seen.push(n);}closeBox();}catch(e){err(e);}});
  HOOK.start.push(()=>{try{const i=G.S.world;if(mainIdx(i)){const d=data(),n=G.WORLDS[i].name;if(n&&d.seen.indexOf(n)<0)d.seen.push(n);}}catch(e){err(e);}});
  HOOK.solids.push((add,w)=>{if(!G.WORLDS[w]||!G.WORLDS[w].bigLager)return;const x=SPOT.x,z=SPOT.z;add(x-1.75,z-.32,x+1.75,z+.32,4.4,{lp:true});});
  const IT={id:'lagerportal',x:SPOT.x,z:SPOT.z+1.2,r:2.8,txt:'Rechtsklick: Lager-Portal',tt:'Antippen: Lager-Portal',use(){openBox();}};
  HOOK.interact.push(w=>G.WORLDS[w]&&G.WORLDS[w].bigLager?[IT]:[]);
  const C={st:G.hex('#8d9296'),st2:G.hex('#6f7479'),dk:G.hex('#3f4448'),gold:G.hex('#f4c430'),glow:[.35,.95,.9]};
  HOOK.stat.push((m,w,world)=>{if(!G.W.bigLager)return;const x=SPOT.x,z=SPOT.z;
    m.box(null,x-2.3,0,z-.75,x+2.3,.22,z+.75,C.st2);m.box(null,x-1.9,.22,z-.6,x+1.9,.3,z+.6,C.st);
    for(const s of[-1,1]){const px=x+s*1.45;m.box(null,px-.32,.3,z-.38,px+.32,3.7,z+.38,C.st,1,G.T_STEIN);m.box(null,px-.4,3.7,z-.46,px+.4,3.95,z+.46,C.dk);}
    m.box(null,x-1.85,3.95,z-.42,x+1.85,4.4,z+.42,C.st,1,G.T_STEIN);m.box(null,x-.35,4.4,z-.3,x+.35,4.75,z+.3,C.dk);m.box(null,x-.18,4.48,z+.3,x+.18,4.66,z+.36,C.gold);});
  HOOK.render.push((dyn,dynT)=>{if(!G.W.bigLager||Math.abs(P.x-SPOT.x)>60||Math.abs(P.z-SPOT.z)>60)return;const x=SPOT.x,z=SPOT.z,t=G.time;
    dynT.box(null,x-1.13,.3,z-.08,x+1.13,3.95,z+.08,C.glow,.42+.1*Math.sin(t*2.2));
    for(let i=0;i<5;i++){const u=(t*.35+i/5)%1,y=.4+u*3.4,w=.9*Math.sin(u*Math.PI)+.15;dynT.box(null,x-w,y,z-.1,x+w,y+.08,z+.1,[.75,1,1],.55*(1-u));}
    const b=M.mul(M.tr(x,5.25+.1*Math.sin(t*2),z),M.ry(t*1.6));dyn.box(b,-.16,-.16,-.16,.16,.16,.16,[.5,1.4,1.3]);});
  HOOK.hud.push(st=>{if(here()&&hyp(P.x-SPOT.x,P.z-SPOT.z-1.2)<4&&G.state==='play')st.push('Lager-Portal: Reise in das Lager einer anderen Welt.');});

  G.shared.lagerportal={SPOT,list,busy,go,open:openBox,close:closeBox,data,get spot(){return here()?SPOT:null;},get isOpen(){return !!box&&!box.hidden;}};
});
