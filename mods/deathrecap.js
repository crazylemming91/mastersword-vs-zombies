/* Rückblick nach dem Tod (Idee des Erfinders): kleine Karte im „Du wurdest besiegt“-Fenster.
   Zeigt, wer oder was dich in den letzten 10 Sekunden getroffen hat, den Schaden, wie lange du überlebt hast und einen Tipp.
   Blockiert nichts: „Im Lager weiterspielen“ geht wie immer. Abschaltbar über die Karte oder das Menü (⋯).
   Zahlen sind Vorschläge. Für Tests: G.shared.deathrecap */
MVZ.mod('deathrecap',function(G){
  'use strict';
  const {HOOK,P}=G;
  const SH=G.shared;
  const WIN=10;          // Vorschlag: Sekunden Rückblick
  const data=()=>G.data('deathrecap',{on:true,deaths:0,best:0});
  let log=[],pend=null,lifeT0=0,lastFood=0,lastLaugh=0,prevLaugh=0,shown=null;
  const now=()=>G.time;
  const isBoss=z=>!!(z&&(z.boss||(z.t&&(z.t.boss||z.t.k==='Z'||(z.t.size||1)>=1.5))));
  /* Name der Quelle */
  function srcName(src){
    if(src&&src.t&&src.t.name)return{n:src.t.name,boss:isBoss(src),zid:src};
    if(src){if(src.spit)return{n:'Spucker'};if(src.brother)return{n:'Die Brüder',boss:true};if(src.trap)return{n:'Sumpf-Falle'};
      if(src.spike)return{n:'Stacheln'};if(src.stomp)return{n:'Stampfer',boss:true};if(src.frost)return{n:'Frost-Zombie'};if(src.castle)return{n:'Burg-Wächter'};
      if(src.dg)return{n:'Verlies-Wächter'};if(src.uw)return{n:'Unterwasser-Zombie'};if(src.ab)return{n:'Abgrund',boss:true};if(src.ms)return{n:'Masmia',boss:true};if(src.name)return{n:String(src.name)};}
    try{if(SH.dragon&&SH.dragon.active)return{n:'Drache',boss:true,fire:true};}catch(e){}
    try{if(SH.boss&&SH.boss.active)return{n:SH.boss.NAME||'Boss',boss:true};}catch(e){}
    const w=SH.weather;if(w&&w.cold)return{n:'Kälte',cold:true};if(w&&w.hot)return{n:'Hitze',hot:true};
    if(P.inWater)return{n:'Wasser',water:true};
    return{n:'Etwas Unbekanntes'};}
  function flush(){if(!pend)return;pend.dmg=Math.max(0,Math.round(pend.hp0-Math.max(0,G.S.hp)));if(pend.dmg>0)log.push(pend);pend=null;
    const t=now()-WIN-2;while(log.length&&log[0].t<t)log.shift();}
  function onIncoming(d,raw,src){if(!(d>0)||G.state!=='play')return undefined;flush();const s=srcName(src);pend=Object.assign({t:now(),hp0:G.S.hp},s);return undefined;}
  const foodCount=()=>{let n=0;const f=G.S.food||{};for(const k in f)n+=f[k]|0;try{const b=G.data('qol',{}).bag;if(b)for(const k in b)n+=b[k]|0;}catch(e){}return n;};
  let ft=0;
  HOOK.update.push(dt=>{flush();
    if((ft-=dt)<=0){ft=1;lastFood=foodCount();}
    if(P.laugh>0&&prevLaugh<=0){lastLaugh=now();let best=null,bd=9;for(const z of G.zombies){if(z.dead||!z.t||!z.t.laugh)continue;const dd=Math.hypot(z.x-P.x,z.z-P.z);if(dd<bd){bd=dd;best=z;}}
      log.push({t:now(),n:best?best.t.name:'Lacher-Zombie',laugh:true,dmg:0});}
    prevLaugh=P.laugh;});
  HOOK.start.push(()=>{HOOK.incoming.push(onIncoming);lifeT0=now();log=[];});   // als Letzter in der Liste: sieht den endgültigen Schaden
  HOOK.respawn.push(()=>{log=[];pend=null;lifeT0=now();lastLaugh=-99;hide();});
  HOOK.world.push(()=>{pend=null;});

  function recap(){flush();const t0=now()-WIN,list=log.filter(e=>e.t>=t0),by={};let total=0;
    for(const e of list){const k=e.n;if(!by[k])by[k]={n:k,dmg:0,hits:0,boss:!!e.boss,laugh:false};if(e.laugh)by[k].laugh=true;else{by[k].dmg+=e.dmg;by[k].hits++;total+=e.dmg;}}
    const lava=!!(G.W&&G.W.lava&&P.inWater);
    let killer=lava?{n:(G.W&&G.W.sea&&G.W.lavaMsg)?'Meer':'Lava',lava:true,sea:!!(G.W&&G.W.sea&&G.W.lavaMsg)}:null;
    if(!killer)for(let i=list.length-1;i>=0;i--)if(!list[i].laugh){killer=list[i];break;}
    const rows=Object.values(by).sort((a,b)=>b.dmg-a.dmg);
    const zs=new Set(list.filter(e=>e.zid).map(e=>e.zid)).size;
    const r={killer:killer?killer.n:'Etwas Unbekanntes',boss:!!(killer&&killer.boss)||rows.some(x=>x.boss&&x.dmg>0),rows,total,life:Math.max(0,now()-lifeT0),
      laugh:list.some(e=>e.laugh),lava,food:lastFood,many:zs>=3,fire:!!(killer&&killer.fire),cold:!!(killer&&killer.cold),hot:!!(killer&&killer.hot),water:!!(killer&&killer.water)};
    r.tip=tip(r);return r;}
  function tip(r){
    if(r.lava&&r.sea)return'Im Meer warten Haie. Geh langsam über die Stege und schau auf die Karte (M).';
    if(r.lava)return'Lava ist sofort tödlich. Geh langsam über schmale Wege und schau auf die Karte (M).';
    if(r.laugh){const calm=SH.calm;return'Ein Lacher hat dich festgehalten. '+(calm?'Ohrstöpsel von der Werkbank helfen, und jedes Rüstungsteil ab +1 macht das Lachen kürzer. ':'')+'Klick oder tipp schnell auf „Schlag“, dann bist du früher frei.';}
    if(r.boss)return'Bosse schlagen hart. Weich mit E und A oder D aus und greif mit dem Bogen aus der Ferne an.';
    if(r.fire)return'Feuer frisst Leben. Verstärk deine Rüstung, das gibt Schutz gegen Elemente.';
    if(r.cold||r.hot)return r.cold?'Dir war zu kalt. Warme Gerichte aus dem Kochbuch und ein Feuer helfen.':'Dir war zu heiß. Ruh dich im Schatten aus und verstärk deine Rüstung.';
    if(r.water)return'Im Wasser geht dir die Ausdauer aus. Schwimm nur kurze Stücke.';
    if(r.food<=2)return'Du hattest kaum Essen dabei. Koch etwas mit dem Kochbuch oder kauf Brot im Shop.';
    if(r.many)return'Zu viele Zombies auf einmal! Lauf zurück, damit sie dir einzeln folgen.';
    return'Verstärk Schwert und Rüstung in der Schmiede. Dann hältst du mehr aus.';}
  const fmtT=s=>{s=Math.round(s);const m=Math.floor(s/60);return m>0?m+' min '+(s%60)+' s':s+' s';};

  /* ---------- Karte im Tod-Fenster ---------- */
  G.css('#drCard{margin:10px auto 6px;max-width:440px;text-align:left;background:#243128;border:2px solid #0b0f0c;border-radius:12px;padding:10px 12px;font-size:14px;color:#f2ead8}#drCard[hidden]{display:none}'+
    '#drCard h4{margin:0 0 6px;font-size:15px;color:#ffd84a}#drCard .r{display:flex;justify-content:space-between;gap:8px;padding:2px 0;border-bottom:1px solid #2c3b31}#drCard .r b{color:#ff8a7a}'+
    '#drCard .tip{margin-top:8px;padding:6px 8px;background:#1b241e;border-left:4px solid #5fd06a;border-radius:6px}#drCard .ft{display:flex;gap:6px;justify-content:flex-end;margin-top:8px}'+
    '#drCard button{background:#3a4a3f;color:#f2ead8;border:0;border-bottom:3px solid #0b0f0c;border-radius:8px;padding:5px 10px;font:600 13px system-ui;cursor:pointer}'+
    'body.touch #drCard{font-size:12px;padding:6px 8px;margin:4px auto}body.touch #drCard .r{padding:1px 0}body.touch #drCard .r.x{display:none}body.touch #drCard h4{display:none}body.touch #drCard .tip{margin-top:4px;padding:3px 6px}body.touch #drCard .ft{margin-top:4px}');
  const card=document.createElement('div');card.id='drCard';card.hidden=true;
  (function mount(){const dt=document.getElementById('deadTxt');if(dt&&dt.parentNode)dt.parentNode.insertBefore(card,dt.nextSibling);else document.body.appendChild(card);})();
  function show(r){let h='<h4>Rückblick</h4><div class="r"><span>Besiegt von</span><b>'+G.esc(r.killer)+'</b></div>';
    for(const x of r.rows.slice(0,3))h+='<div class="r x"><span>'+G.esc(x.n)+'</span><span>'+(x.laugh&&!x.dmg?'hat dich zum Lachen gebracht':(x.hits+' Treffer · '+G.fmt(x.dmg)+' Schaden'+(x.laugh?' · Lachen':'')))+'</span></div>';
    h+='<div class="r"><span>Schaden in 10 s</span><span>'+G.fmt(r.total)+'</span></div><div class="r"><span>Überlebt</span><span>'+fmtT(r.life)+(r.newBest?' · neuer Rekord!':'')+'</span></div>';
    h+='<div class="tip"><b>Tipp:</b> '+G.esc(r.tip)+'</div><div class="ft"><button data-a="off">Nicht mehr zeigen</button><button data-a="x">Zu</button></div>';
    card.innerHTML=h;card.hidden=false;}
  function hide(){card.hidden=true;}
  card.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;if(b.dataset.a==='off'){data().on=false;G.toast('Rückblick aus. Im Menü (⋯) wieder einschalten.');}hide();});
  HOOK.death.push(()=>{const d=data();d.deaths=(d.deaths|0)+1;const r=recap();if(r.life>(d.best||0)){r.newBest=d.deaths>1;d.best=Math.round(r.life);}shown=r;if(d.on!==false)show(r);else hide();});
  const MI=SH.uiMenuItems||(SH.uiMenuItems=[]);
  MI.push({id:'drToggle',get label(){return'Rückblick nach dem Tod: '+(data().on!==false?'an':'aus');},run(){const d=data();d.on=d.on===false;G.toast('Rückblick nach dem Tod ist jetzt '+(d.on?'an':'aus')+'.');}});
  G.shared.deathrecap={WIN,data,recap,tip,show,hide,get last(){return shown;},get log(){return log;},card};
});
