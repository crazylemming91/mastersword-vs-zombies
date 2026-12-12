/* Bestenliste mit Freunden (Idee des Erfinders).
   Beim Mitspielen schickt jedes Spiel seine Werte (Level, Kills, besiegte Bosse, Abgrund-Tiefe, 100-%-Jagd) über den Mitspiel-Funk.
   Die letzten Werte der Freunde bleiben im Spielstand (nach Name), so sieht man sie auch später.
   Tabelle im Mitspielen-Fenster und im Inventar unter „Mitspielen“. Zahlen sind Vorschläge. Für Tests: G.shared.friends */
MVZ.mod('friends',function(G){
  'use strict';
  const {HOOK}=G;
  const SH=G.shared;
  const CH='fr',EVERY=10,MAX=12,ONLINE=40;          // Vorschlag: alle 10 s senden, höchstens 12 Freunde merken, 40 s gilt als „gerade da“
  const data=()=>G.data('friends',{list:{},bosses:0,seeded:false});
  const int=v=>Math.max(0,Math.floor(+v||0));
  const isBoss=z=>!!(z&&(z.boss||(z.t&&(z.t.boss||z.t.k==='Z'||(z.t.size||1)>=1.5))));
  function myName(){return String(G.S.name||'Spieler').slice(0,20);}
  function mine(){const S=G.S;let ab=0,h=0;
    try{if(SH.abyss&&SH.abyss.data)ab=int(SH.abyss.data().best);}catch(e){}
    try{if(SH.mastery&&SH.mastery.data){const d=SH.mastery.data();h=int(d.hunt&&d.hunt.best);}}catch(e){}
    return{n:myName(),lv:int(S.level),k:int(S.kills),b:int(data().bosses),ab,h};}
  HOOK.start.push(()=>{const d=data();if(!d.seeded){d.seeded=true;let b=int(G.S.zbKills);try{if(SH.boss)b+=int(G.data('boss',{kills:0}).kills);}catch(e){}d.bosses=Math.max(int(d.bosses),b);}});
  HOOK.kill.push((z,reward)=>{if(reward&&!z.net&&isBoss(z)){const d=data();d.bosses=int(d.bosses)+1;}});
  /* Empfangen */
  const seenNow=new Set();
  function got(m){if(!m||typeof m!=='object')return false;const n=String(m.n||'').trim().slice(0,20);if(!n||n===myName())return false;
    const d=data(),first=!seenNow.has(n);seenNow.add(n);
    d.list[n]={n,lv:int(m.lv),k:int(m.k),b:int(m.b),ab:int(m.ab),h:Math.min(100,int(m.h)),t:Date.now()};
    const keys=Object.keys(d.list);if(keys.length>MAX){keys.sort((a,b)=>d.list[a].t-d.list[b].t);for(const k of keys.slice(0,keys.length-MAX))delete d.list[k];}
    if(first)send();      // Neuer Freund: sofort zurückschicken
    redraw();return true;}
  G.mpChans=G.mpChans||{};G.mpChans[CH]=d=>got(d);
  function online(){const mp=SH.mp;return !!(mp&&mp.role);}
  function send(){if(!online())return false;try{return SH.mp.send(CH,mine());}catch(e){return false;}}
  let tm=2;
  HOOK.update.push(dt=>{if(!online())return;tm-=dt;if(tm<=0){tm=EVERY;send();}});
  HOOK.world.push(()=>{tm=1.5;});
  /* Tabelle */
  const COLS=[['lv','Level'],['k','Kills'],['b','Bosse'],['ab','Abgrund'],['h','100 %']];
  function rows(){const d=data(),me=Object.assign(mine(),{me:true,t:Date.now()});return[me].concat(Object.values(d.list)).sort((a,b)=>b.lv-a.lv||b.k-a.k);}
  function best(rs,k){let m=-1;for(const r of rs)if(r[k]>m)m=r[k];return m;}
  function table(){const rs=rows(),nowT=Date.now();
    let h='<table class="frTab"><tr><th>#</th><th>Name</th>'+COLS.map(c=>'<th>'+c[1]+'</th>').join('')+'</tr>';
    rs.forEach((r,i)=>{const on=r.me||nowT-r.t<ONLINE*1000;
      h+='<tr class="'+(r.me?'me':'')+'"><td>'+(i+1)+'</td><td>'+G.esc(r.n)+(r.me?' <small>(du)</small>':on?' <small class="on">da</small>':' <small>'+ago(r.t)+'</small>')+'</td>'+
        COLS.map(c=>{const v=c[0]==='h'?r[c[0]]+' %':c[0]==='ab'?(r[c[0]]?'Ebene '+r[c[0]]:'-'):G.fmt(r[c[0]]);return'<td'+(rs.length>1&&r[c[0]]>0&&r[c[0]]===best(rs,c[0])&&rs.filter(q=>q[c[0]]===r[c[0]]).length===1?' class="top"':'')+'>'+v+'</td>';}).join('')+'</tr>';});
    return h+'</table>';}
  function ago(t){const m=Math.floor((Date.now()-t)/60000);if(m<60)return'vor '+Math.max(1,m)+' min';const h=Math.floor(m/60);if(h<48)return'vor '+h+' h';return'vor '+Math.floor(h/24)+' Tagen';}
  function html(){const n=Object.keys(data().list).length;
    return'<div class="frBox"><h4>Bestenliste mit Freunden</h4>'+table()+'<div class="frNote">'+(n?'Gold heißt: Bester in dieser Spalte. Werte kommen beim Mitspielen an.':'Spiel mit Freunden zusammen, dann tauchen ihre Werte hier auf.')+'</div></div>';}
  G.css('.frBox{margin-top:10px}.frBox h4{margin:8px 0 4px}.frTab{width:100%;border-collapse:collapse;font-size:13px}.frTab th,.frTab td{padding:3px 5px;text-align:right;border-bottom:1px solid #ffffff1a;white-space:nowrap}'+
    '.frTab th:nth-child(2),.frTab td:nth-child(2){text-align:left;white-space:normal}.frTab th{opacity:.75;font-weight:600}.frTab tr.me td{background:#3f8fe022}.frTab td.top{color:#ffd84a;font-weight:700}'+
    '.frTab small{opacity:.7}.frTab small.on{color:#5fd06a;opacity:1}.frNote{opacity:.7;font-size:12px;margin-top:4px}body.touch .frTab{font-size:11px}body.touch .frTab th,body.touch .frTab td{padding:2px 3px}');
  /* Inventar-Reiter „Mitspielen“ */
  if(G.tabExt)G.tabExt('mp',()=>html());
  /* Mitspielen-Fenster: nach jedem Neuzeichnen unten anhängen */
  function inject(){const box=document.getElementById('mpBox');if(!box||box.hidden)return;const bk=box.querySelector('.bk');if(!bk)return;
    let el=bk.querySelector('#frMp');if(!el){el=document.createElement('div');el.id='frMp';bk.appendChild(el);}const h=html();if(el._h!==h){el._h=h;el.innerHTML=h;}}
  function redraw(){try{inject();}catch(e){}}
  let obs=null;
  function watch(){const box=document.getElementById('mpBox');if(!box||obs)return!!obs;obs=new MutationObserver(()=>{const bk=box.querySelector('.bk');if(bk&&!bk.querySelector('#frMp'))inject();});
    obs.observe(box,{childList:true,attributes:true,attributeFilter:['hidden']});return true;}
  watch();HOOK.start.push(watch);
  G.shared.friends={CH,data,mine,got,send,rows,table,html,inject};
});
