/* Wöchentliche Rekorde: Papa gegen Sohn auf demselben Gerät (Inventar, Reiter „Modi“, unten).
   Gespeichert wird nicht im Spielstand, sondern extra im Gerät (localStorage 'mvz_rekorde'), damit beide Spieler dieselbe Tafel sehen.
   Rekorde: schnellster Boss-Sieg pro Welt (Zeitjagd), meiste Zombies an einem Tag, höchste Horden-Welle.
   Namen und Spieler-Anzahl sind Vorschläge. Für Tests und andere Mods: G.shared.records */
MVZ.mod('records',function(G){
  'use strict';
  const {HOOK}=G;
  const KEY='mvz_rekorde';
  const pad=n=>String(n).padStart(2,'0');
  const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());};
  function weekKey(){const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()+3-(d.getDay()+6)%7);const w1=new Date(d.getFullYear(),0,4);
    return d.getFullYear()+'-W'+pad(1+Math.round(((d-w1)/864e5-3+(w1.getDay()+6)%7)/7));}
  let R=null,dirty=false,flushT=0;
  function load(){if(R)return R;try{R=JSON.parse(localStorage.getItem(KEY)||'null');}catch(e){R=null;}
    if(!R||typeof R!=='object')R={};R.players=R.players||['Papa','Sohn'];R.cur=R.cur||0;R.week=R.week||{};R.all=R.all||{};R.day=R.day||{};R.last=R.last||null;return R;}
  function flush(){if(!dirty)return;dirty=false;try{localStorage.setItem(KEY,JSON.stringify(R));}catch(e){}}
  const name=()=>load().players[load().cur]||'Spieler';
  // Kategorie: low = kleiner ist besser
  const CAT={boss:{name:'Schnellster Boss-Sieg',low:true},kills:{name:'Meiste Zombies an einem Tag',low:false},horde:{name:'Höchste Horden-Welle',low:false}};
  const fmtT=s=>{s=Math.max(0,Math.round(s));return Math.floor(s/60)+':'+pad(s%60);};
  const show=(k,v)=>k==='boss'?fmtT(v):G.fmt(Math.round(v));
  function board(){const r=load(),wk=weekKey();if(r.last!==wk){if(r.last&&r.week[r.last])r.prev={wk:r.last,b:r.week[r.last]};r.week={};r.week[wk]={};r.last=wk;dirty=true;}return r.week[wk]||(r.week[wk]={});}
  function better(k,a,b){return b===undefined||(CAT[k].low?a<b:a>b);}
  function add(kind,val,w){const c=CAT[kind];if(!c||!(val>=0))return false;const r=load(),key=kind+(kind==='boss'?':'+(w|0):''),who=name();
    const wb=board();wb[key]=wb[key]||{};const all=r.all[key]=r.all[key]||{};let news=false;
    if(better(kind,val,wb[key][who])){
      const lead=Object.entries(wb[key]).filter(([n])=>n!==who).every(([,v])=>better(kind,val,v));
      wb[key][who]=val;news=true;if(lead&&Object.keys(wb[key]).length>1)G.toast(who+' führt jetzt bei „'+c.name+'“!');}
    if(better(kind,val,all[who]))all[who]=val;
    dirty=true;flush();return news;}
  /* Zombies pro Tag */
  HOOK.kill.push((z,reward)=>{if(!reward)return;const r=load(),who=name(),t=today();const d=r.day[who]=(r.day[who]&&r.day[who].t===t)?r.day[who]:{t,n:0};d.n++;
    const wb=board();wb.kills=wb.kills||{};if(better('kills',d.n,wb.kills[who])){wb.kills[who]=d.n;r.all.kills=r.all.kills||{};if(better('kills',d.n,r.all.kills[who]))r.all.kills[who]=d.n;}dirty=true;});
  HOOK.update.push(dt=>{flushT-=dt;if(flushT<=0){flushT=5;flush();}});
  window.addEventListener('beforeunload',flush);

  function renderRec(){
    const r=load(),wb=board();let h=G.grp('Wochenrekorde: Wer spielt gerade?');
    h+=G.row(true,G.swt('#3f7fd8'),G.esc(name()),'Neue Rekorde zählen für diesen Spieler.',r.players.map((p,i)=>G.act((i===r.cur?'✓ ':'')+G.esc(p),'rek:who:'+i)).join('')+G.act('Umbenennen','rek:ren'));
    const rows=(title,src)=>{h+=G.grp(title);let any=false;
      const keys=Object.keys(src).sort();for(const key of keys){const [k,w]=key.split(':');const c=CAT[k];if(!c)continue;const e=Object.entries(src[key]);if(!e.length)continue;any=true;
        e.sort((a,b)=>c.low?a[1]-b[1]:b[1]-a[1]);
        const label=c.name+(k==='boss'?' ('+G.esc((G.WORLDS[+w]&&G.WORLDS[+w].name)||'Welt '+(+w+1))+')':'');
        h+=G.row(true,G.swt(k==='boss'?'#f9a825':k==='horde'?'#6a1b9a':'#2e7d32'),label,e.map(([n,v],i)=>(i===0?'👑 ':'')+G.esc(n)+': '+show(k,v)).join(' · '),'');}
      if(!any)h+=G.row(false,'','Noch keine Rekorde.',title.startsWith('Diese')?'Zombies besiegen, Zeitjagd oder Horde spielen.':'','');};
    rows('Diese Woche',wb);rows('Für immer',r.all);
    return h;}
  // Die Tafel hängt unten im Reiter „Modi“ (records.js lädt nach modes.js), sonst eigener Reiter
  if(!G.tabExt('modes',renderRec))G.invTab({id:'rekorde',label:'Rekorde',render:renderRec});
  HOOK.shopAct.push((k,a)=>{if(k!=='rek')return false;const r=load();
    if(a[1]==='who'){r.cur=Math.max(0,Math.min(r.players.length-1,+a[2]||0));G.toast('Jetzt spielt '+name()+'.');}
    else if(a[1]==='ren'){const n=(window.prompt('Neuer Name für '+name()+':',name())||'').trim().slice(0,14);if(n&&!r.players.includes(n)){
      const old=name();r.players[r.cur]=n;const mv=o=>{for(const key in o)if(o[key]&&o[key][old]!==undefined){o[key][n]=o[key][old];delete o[key][old];}};
      for(const wk in r.week)mv(r.week[wk]);mv(r.all);if(r.day[old]){r.day[n]=r.day[old];delete r.day[old];}}}
    dirty=true;flush();return true;});
  G.shared.records={CAT,add,board,load,name,weekKey,flush,reset(){R=null;try{localStorage.removeItem(KEY);}catch(e){}}};
});
