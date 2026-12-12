/* Sammelalbum (Inventar, Reiter „Album“): Sticker für jede Zombie-Sorte (erster Sieg), jede Welt (erster Besuch)
   und die lustigen Zombies. Glitzer-Sticker sind selten: Jeder Sieg hat eine kleine Chance auf die Glitzer-Version,
   dazu gibt es Glitzer für Hardcore-Abzeichen und Boss-Siege nur mit dem Bambus.
   Chancen sind Vorschläge. Andere Mods: G.shared.album.def(id,name,farbe,glitzer) und .give(id). */
MVZ.mod('album',function(G){
  'use strict';
  const {HOOK}=G;
  const CFG={glitterChance:1/400,bossGlitter:.1};
  const data=()=>G.data('album',{got:{},newN:0});
  const EXTRA={};
  const def=(id,name,col,glitter,grp)=>{EXTRA[id]={id,name,col,glitter:!!glitter,grp:grp||(glitter?'Glitzer':'Besonderes')};};
  const hexOf=c=>Array.isArray(c)?'#'+c.map(v=>Math.round(Math.max(0,Math.min(1,v))*255).toString(16).padStart(2,'0')).join(''):(c||'#888');
  const zcol=k=>{const c=G.ZCOLS[k];return c?hexOf(c.body||c.head):'#6a9a4a';};
  for(let w=0;w<6;w++){def('hc'+w,'Hardcore-Abzeichen Welt '+(w+1),'#b3261e',true);def('glitzer_bambus'+w,'Bambus-Sieg Welt '+(w+1),'#7cb342',true);}
  if(G.shared.funny)for(const k in G.shared.funny.KINDS)def('fun_'+k,G.shared.funny.KINDS[k].name,'#ff8f00',false,'Lustige Zombies');
  function list(){const out=[];
    for(const k in G.ZT){const t=G.ZT[k];if(!t||!t.name)continue;out.push({id:'z_'+k,name:t.name,col:zcol(k),grp:'Zombies'});out.push({id:'zg_'+k,name:t.name,col:zcol(k),glitter:true,grp:'Glitzer'});}
    G.WORLDS.forEach((w,i)=>{if(w&&(i<6||w.main))out.push({id:'w'+i,name:w.name||('Welt '+(i+1)),col:w.col||'#4a8',grp:'Welten'});});
    for(const id in EXTRA)out.push(EXTRA[id]);
    return out;}
  function give(id,quiet){const d=data();if(d.got[id])return false;d.got[id]=Date.now();d.newN++;
    const s=list().find(x=>x.id===id),n=s?s.name:id;
    if(!quiet){G.toast((s&&s.glitter?'✨ Glitzer-Sticker: ':'Neuer Sticker: ')+n+'!');G.beep(s&&s.glitter?1568:988,.15,'triangle',.05);if(s&&s.glitter)setTimeout(()=>G.beep(2093,.2,'triangle',.05),140);}
    return true;}
  HOOK.kill.push((z,reward)=>{if(!reward||!z||!z.t||!z.t.k)return;const k=z.t.k;give('z_'+k);
    const boss=((z.t.size||1)>=1.5);if(Math.random()<(boss?CFG.bossGlitter:CFG.glitterChance))give('zg_'+k);
    if(z.funny)give('fun_'+z.funny);});
  HOOK.world.push(i=>{const w=typeof i==='number'?i:G.S.world;if(G.WORLDS[w]&&(w<6||G.WORLDS[w].main))give('w'+w,true);});
  HOOK.start.push(()=>{const w=G.S.world;if(w<6||(G.WORLDS[w]&&G.WORLDS[w].main))give('w'+w,true);});

  G.css('.alb{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px;margin:6px 0 12px}'+
    '.alb .st{position:relative;border-radius:10px;padding:8px 4px 6px;text-align:center;font:600 11px system-ui,sans-serif;color:#fff;background:#2b2b2b;min-height:78px;overflow:hidden}'+
    '.alb .st i{display:block;width:40px;height:40px;margin:0 auto 5px;border-radius:50%;border:3px solid rgba(255,255,255,.8)}'+
    '.alb .st.no{opacity:.45}.alb .st.no i{background:#555!important;border-color:#777}'+
    '.alb .st.gl{background:linear-gradient(120deg,#5b3a8a,#c48b1d,#2a7a8a,#8a2a6a);background-size:300% 300%;animation:albGl 4s ease infinite}'+
    '.alb .st.gl:after{content:"✨";position:absolute;top:3px;right:5px}'+
    '@keyframes albGl{0%{background-position:0 50%}50%{background-position:100% 50%}100%{background-position:0 50%}}');
  G.invTab({id:'album',label:'Album',render(){
    const d=data(),all=list(),got=all.filter(s=>d.got[s.id]).length;d.newN=0;
    let h=G.grp('Sammelalbum: '+got+' von '+all.length+' Stickern');
    for(const g of['Welten','Zombies','Lustige Zombies','Begleiter','Besonderes','Glitzer']){const xs=all.filter(s=>s.grp===g);if(!xs.length)continue;
      h+=G.grp(g+' ('+xs.filter(s=>d.got[s.id]).length+'/'+xs.length+')')+'<div class="alb">';
      for(const s of xs){const has=!!d.got[s.id];h+='<div class="st'+(has?'':' no')+(s.glitter&&has?' gl':'')+'"><i style="background:'+G.esc(s.col)+'"></i>'+(has||!s.glitter?G.esc(s.name):'???')+'</div>';}
      h+='</div>';}
    return h;}});
  HOOK.hud.push(st=>{const n=data().newN;if(n>0&&G.inLager(G.P.x,G.P.z))st.push(n===1?'1 neuer Sticker im Album':n+' neue Sticker im Album');});
  if(G.achDef){G.achDef('alb_25','Sammler','Sammle 25 Sticker',()=>Object.keys(data().got).length>=25,2);
    G.achDef('alb_gl','Es glitzert!','Finde deinen ersten Glitzer-Sticker',()=>Object.keys(data().got).some(id=>{const s=list().find(x=>x.id===id);return s&&s.glitter;}),2);}
  G.shared.album={CFG,def,give,list,data,has:id=>!!data().got[id]};
});
