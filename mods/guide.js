/* „Was jetzt?“-Hilfe: In der Aufgaben-Tafel oben rechts steht immer das nächste sinnvolle Ziel, mit einem Pfeil,
   der dorthin zeigt, und der Entfernung. Andere Mods können über G.shared.<name>.goal() ein Ziel melden
   ({txt,x,z} oder {txt}); dabei gilt die Reihenfolge in PRIO. Antippen der Zeile blendet die Hilfe aus und wieder ein.
   Die Reihenfolge der Ziele ist ein Vorschlag. */
MVZ.mod('guide',function(G){
  'use strict';
  const {HOOK,P}=G;
  const data=()=>G.data('guide',{on:true});
  const SHOP={x:22,z:58.6},GATE_ARENA={x:12,z:69},BENCH={x:4.8,z:67};
  G.css(`
#gdWrap{pointer-events:auto;cursor:pointer}
#gdWrap p{display:flex;align-items:center;gap:6px;margin:0}
#gdArr{flex:none;width:18px;height:18px;transition:transform .15s linear}
#gdArr.off{opacity:.25}
#gdTxt{flex:1;min-width:0}
#gdWrap .rw{white-space:nowrap}
body.touch #gdArr{width:13px;height:13px}
body.touch #quest.gd-on #qHead,body.touch #quest.gd-on #qText{display:none}
body.touch #gdTxt{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
#gdWrap.hide p{display:none}
#gdWrap.call{animation:gdCall .5s ease-in-out 4}@keyframes gdCall{50%{box-shadow:0 0 0 3px #f4c430,0 0 18px #f4c430}}
`);
  const q=G.$('quest');
  const wrap=document.createElement('div');wrap.id='gdWrap';
  wrap.innerHTML='<h3>Was jetzt?</h3><p><svg id="gdArr" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1 L18 17 L10 13 L2 17 Z" fill="#f4c430" stroke="#000" stroke-width="1.2"/></svg><span id="gdTxt"></span></p>';
  const rs=G.$('reset');if(q){if(rs)q.insertBefore(wrap,rs);else q.appendChild(wrap);}
  wrap.addEventListener('click',e=>{e.stopPropagation();const d=data();d.on=!d.on;wrap.classList.toggle('hide',!d.on);lastOn=null;if(d.on)call();});
  /* Hinweis-Ruf (mods/jingle.js): wenn man die Hilfe einschaltet oder lange beim selben Ziel hängt (Vorschlag: 3 Minuten) */
  const STUCK=180;let stuckT=0,stuckKey='',called='';
  function call(){try{if(G.SND.hint)G.SND.hint();}catch(e){}wrap.classList.remove('call');void wrap.offsetWidth;wrap.classList.add('call');}
  wrap.addEventListener('mousedown',e=>e.stopPropagation());

  const dist=(x,z)=>Math.hypot(x-P.x,z-P.z);
  const hidden=()=>G.W.noReset||(G.S.world>=6&&!G.W.main);  // versteckte Welten (Arena, Verlies): eigene Hinweise der Mods
  function nearestSpawner(){let b=null,bd=1e9;for(const s of G.spawners){if(s.dead)continue;const d=dist(s.x,s.z);if(d<bd){bd=d;b=s;}}return b;}
  function nearestZombie(){let b=null,bd=1e9;for(const z of G.zombies){if(z.dying>0||z.dead)continue;const d=dist(z.x,z.z);if(d<bd){bd=d;b=z;}}return b;}
  function nearestPortal(){let b=null,bd=1e9;for(const p of G.W.portals||[]){const d=dist(p.x,p.z);if(d<bd){bd=d;b=p;}}return b;}
  function fight(txt){const z=nearestZombie();if(z&&dist(z.x,z.z)<30)return{txt,x:z.x,z:z.z};const s=nearestSpawner();if(s)return{txt,x:s.x,z:s.z};return{txt};}
  const shared=(k,f)=>{try{const m=G.shared[k];return m&&m[f||'goal']?m[f||'goal']():null;}catch(e){return null;}};
  const S=()=>G.S;

  function questGoal(){
    const s=S(),i=s.quest,lv=G.WORLD_LV;
    if(i===0)return fight(s.level<2?'Besiege Zombies, dann steigst du ein Level auf':'Sammle 30 Münzen von Zombies');
    if(i===1){let best=-1,p=0;for(let k=1;k<G.SWORDS.length;k++){if(s.ownS.includes(k))continue;best=k;p=G.cp(G.SWORDS[k].price);break;}
      if(best<0)return null;return s.coins>=p?{txt:'Kauf dir im Shop ein besseres Schwert',x:SHOP.x,z:SHOP.z}:fight('Sammle '+G.fmt(Math.ceil(p-s.coins))+' Münzen für ein besseres Schwert');}
    if(i===2){let need=0;for(let k=0;k<4;k++)if(!s.armor[k])need+=G.cp(G.armorItem(1,k).price);
      return s.coins>=Math.min(need,G.cp(G.armorItem(1,1).price))?{txt:'Kauf dir im Shop Rüstung: Helm, Brustplatte, Hose, Schuhe',x:SHOP.x,z:SHOP.z}:fight('Sammle Münzen für eine Rüstung');}
    if(i===3){const sp=nearestSpawner();return sp?{txt:'Zerstöre einen Zombie-Spawner (der schwarze Kasten)',x:sp.x,z:sp.z}:null;}
    const travel=(w,lvl)=>{if(s.world===w)return null;
      if(s.level<lvl)return fight('Werde Level '+lvl+' für Welt '+(w+1)+' (noch '+(lvl-s.level)+' Level)');
      const p=nearestPortal();return p?{txt:'Geh durchs Portal und reise nach Welt '+(w+1),x:p.x,z:p.z}:{txt:'Reise nach Welt '+(w+1)};};
    if(i===4)return travel(1,lv[1]);
    if(i===5)return s.world===1?fight('Neidzombies werfen dein Schwert weg. Hol es dir dann zurück'):travel(1,lv[1]);
    if(i===6)return travel(2,lv[2]);
    if(i===7){if(s.world!==2)return travel(2,lv[2]);if(s.level<60)return fight('Werde Level 60, dann kannst du das Lager verteidigen');
      const d=G.shared.defense,h=d&&d.ROUNDS&&d.ROUNDS[2]&&d.ROUNDS[2].horn;return h?{txt:'Blas das Signalhorn im Lager und verteidige es',x:h[0],z:h[1]}:{txt:'Verteidige das Lager'};}
    if(i===8)return travel(3,lv[3]);
    if(i===9)return travel(4,lv[4]);
    if(i===10)return travel(5,lv[5]);
    if(i===11){if(s.world!==5)return travel(5,lv[5]);const z=G.zombies.find(z=>z.t.k==='Z'&&z.dying<=0);if(z)return{txt:'Besiege die Zombiebosse',x:z.x,z:z.z};
      const sp=G.spawners.find(sp=>sp.once&&!sp.spent&&!sp.dead);return sp?{txt:'Geh zu den Inseln der Zombiebosse',x:sp.x,z:sp.z}:{txt:'Warte auf den Map-Reset, dann kommen die Zombiebosse wieder'};}
    return null;
  }

  function goal(){
    const s=S();
    {const g=shared('qol','mark');if(g)return g;}   // eigene Markierung auf der Karte (mods/qol.js) hat Vorrang
    if(hidden())return null;
    const c=s.corpses.find(c=>(c.w||0)===s.world);if(c)return{txt:'Hol deine Sachen bei deiner Leiche',x:c.x,z:c.z};
    if(s.corpses.length)return{txt:'Deine Leiche liegt in Welt '+((s.corpses[0].w||0)+1)+'. Reise hin und hol deine Sachen'};
    if(s.drop&&s.drop.w===s.world)return{txt:'Heb dein Schwert auf',x:s.drop.x,z:s.drop.z};
    if(s.hp<G.maxHp()*.35&&Object.keys(s.food).some(k=>s.food[k]>0))return{txt:G.touch?'Iss etwas: Knopf „Essen“':'Iss etwas: Taste R'};
    for(const k of['brothers','boss','dragon','frost','swamp','castle','tower','underwater','masmia','mastery']){const m=G.shared[k];if(!m)continue;
      const g=shared(k);if(g)return g;
      if(m.active){const z=m.z||m.d;if(z&&typeof z.x==='number')return{txt:'Besiege '+(m.NAME||'den Mini-Boss'),x:z.x,z:z.z};}}
    {const g=shared('secrets');if(g)return g;}
    const un=G.shared.unlock&&G.shared.unlock.fresh();
    if(un&&un.length){const f=un[0];let x,z;
      if(f.id==='arena'&&s.world<6){x=GATE_ARENA.x;z=GATE_ARENA.z;}
      else if(f.id==='mining'){x=BENCH.x;z=BENCH.z;}
      else if(f.id==='dungeon'){const sp=G.shared.dungeon&&G.shared.dungeon.spots&&G.shared.dungeon.spots[s.world];if(sp){x=sp.door?sp.door.x:(sp.x0+sp.x1)/2;z=sp.door?sp.door.z:(sp.z0+sp.z1)/2;}}
      return{txt:'Neu: '+f.name+'. '+f.where,x,z};}
    const pg=G.shared.progress;
    if(pg){try{const ch=pg.chest;if(ch&&ch.ready)return{txt:'Die Tages-Truhe im Lager wartet auf dich',x:pg.CHEST.x,z:pg.CHEST.z};
      const qs=pg.quests;if(qs&&qs.some(q=>!q.got&&q.p>=q.n))return{txt:'Tagesaufgabe geschafft. Hol die Belohnung im Inventar unter „Heute“'};}catch(e){}}
    {const g=shared('story');if(g)return g;}
    {const g=shared('abyss');if(g)return g;}
    const qg=questGoal();if(qg)return qg;
    const sp=nearestSpawner();if(sp)return{txt:'Zerstöre die Zombie-Spawner',x:sp.x,z:sp.z};
    const r=Math.max(0,Math.ceil(G.resetT));return{txt:'Alle Spawner sind zerstört. In '+Math.floor(r/60)+':'+String(r%60).padStart(2,'0')+' kommen sie wieder'};
  }

  let lastOn=null,cur=null,gT=0,lastTxt='',lastRot=999,lastOff=null;
  const txtEl=G.$('gdTxt'),arr=G.$('gdArr');
  HOOK.start.push(()=>{wrap.classList.toggle('hide',!data().on);gT=0;});
  HOOK.hud.push(()=>{
    if(G.state!=='play'&&G.state!=='shop')return;
    gT-=.1;if(gT<=0){gT=.5;try{cur=goal();}catch(e){cur=null;console.error('Mod-Fehler',e);}}
    wrap.hidden=!cur;const on=!!cur&&data().on;if(on!==lastOn){lastOn=on;if(q)q.classList.toggle('gd-on',on);}if(!cur)return;
    let t=cur.txt,off=true,rot=0;
    if(typeof cur.x==='number'){const d=dist(cur.x,cur.z);if(d>2.5){off=false;rot=Math.atan2(cur.x-P.x,-(cur.z-P.z))-P.yaw;t+=' ('+Math.round(d)+' Blöcke)';}else t+=' (hier)';}
    if(t!==lastTxt){lastTxt=t;txtEl.textContent=t;}
    if(G.state==='play'){if(cur.txt!==stuckKey){stuckKey=cur.txt;stuckT=0;}else if((stuckT+=.1)>=STUCK&&called!==stuckKey){called=stuckKey;if(!data().on){data().on=true;wrap.classList.remove('hide');lastOn=null;}call();}}
    const deg=Math.round(rot*180/Math.PI);if(deg!==lastRot){lastRot=deg;arr.style.transform='rotate('+deg+'deg)';}
    if(off!==lastOff){lastOff=off;arr.classList.toggle('off',off);}
  });
  G.shared.guide={call,get stuck(){return stuckT;},goal,get current(){return cur;},setOn(v){data().on=!!v;wrap.classList.toggle('hide',!v);}};
});
