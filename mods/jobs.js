/* Aufträge der Dorfbewohner: Jeder befreite Dorfbewohner hat immer einen kleinen Auftrag für dich.
   Sprich mit ihm im Lager: Ist der Auftrag erfüllt, gibt es die Belohnung und gleich einen neuen.
   Übersicht im Inventar unter „Geschichte“ (unten). Arten, Zahlen und Belohnungen sind Vorschläge. Für Tests: G.shared.jobs */
MVZ.mod('jobs',function(G){
  'use strict';
  const {HOOK}=G;
  const data=()=>G.data('jobs',{list:{},done:0,per:{}});
  const ST=()=>G.S;
  // Auftragsarten: count() liest einen Zähler, bring = Material abgeben
  const KIND={
    kill:{t:n=>'Besiege '+n+' Zombies.',stat:()=>ST().kills||0},
    head:{t:n=>'Besiege '+n+' Zombies mit einem Kopftreffer.',stat:()=>ST().headKills||0},
    bow:{t:n=>'Besiege '+n+' Zombies mit dem Bogen.',stat:()=>ST().bowKills||0},
    spawner:{t:n=>'Zerstöre '+n+' Spawner.',stat:()=>data().sp||0},
    bring:{t:(n,m)=>'Bring mir '+n+' '+matName(m)+'.'},
    cook:{t:n=>'Koch '+n+' Gerichte aus dem Kochbuch.',stat:()=>{const c=G.shared.cookbook;if(!c)return 0;let s=0;const d=c.data().cooked;for(const k in d)s+=d[k];return s;}},
    fish:{t:n=>'Fang '+n+' Fische.',stat:()=>{const f=G.S.mods&&G.S.mods.fishing;return f?(f.caught||f.total||0):0;}}};
  // was jeder Dorfbewohner gern möchte (Index wie in story.js: Gregor, Rosa, Fridolin, Malve, Bruno, Lina)
  const WANT=[
    [['kill',25],['spawner',4],['bring',3,'stein'],['bring',2,'eisenerz']],
    [['bring',4,'getreide'],['bring',2,'fleisch'],['cook',1],['bring',2,'z_kraut']],
    [['kill',40],['bring',1,'golderz'],['bring',3,'wolle'],['spawner',6]],
    [['bring',3,'z_kraut'],['bring',2,'z_pilz'],['cook',2],['kill',20]],
    [['bow',10],['head',10],['kill',30],['bring',3,'fleisch']],
    [['bring',6,'getreide'],['bring',2,'z_honig'],['bring',3,'wolle'],['spawner',3]]];
  function matName(m){const c=G.shared.cookbook,g=c&&c.ING.find(q=>q.id===m);if(g)return g.name;return({stein:'Steine',eisenerz:'Eisenerz',golderz:'Golderz',getreide:'Getreide',fleisch:'Fleisch',wolle:'Wolle'})[m]||m;}
  const story=()=>G.shared.story;
  const freed=i=>{const s=story();return !!(s&&s.villagers[i]&&s.villagers[i].freed);};
  const scale=()=>1+Math.floor(Math.min(G.S.level,400)/60)*.5; // mehr verlangen bei höherem Level (Vorschlag)
  function newJob(i){const d=data(),opts=WANT[i]||WANT[0],last=d.list[i]&&d.list[i].k;
    const pool=opts.filter(o=>{if(o[0]==='bring'&&o[2]&&o[2].startsWith('z_')&&!(G.shared.cookbook&&G.shared.cookbook.data().found[o[2]]))return false;if(o[0]==='cook'&&!G.shared.cookbook)return false;if(o[0]==='fish'&&!G.shared.fishing)return false;return o[0]+(o[2]||'')!==last;});
    const o=(pool.length?pool:opts)[Math.floor(Math.random()*(pool.length||opts.length))];
    const n=o[0]==='bring'?o[1]:Math.max(1,Math.round(o[1]*scale()));
    const j={k:o[0]+(o[2]||''),type:o[0],m:o[2]||'',n,base:o[0]==='bring'?0:KIND[o[0]].stat()};d.list[i]=j;mpShare(i,j);return j;}
  /* 13.12. Mehrspieler (mods/mp.js): Ein neuer Auftrag gilt für alle Mitspieler (gleicher Auftrag beim selben Dorfbewohner).
     Zählt der Auftrag etwas (Zombies, Spawner, Kochen, Fische), zählen die Fänge aller zusammen. Abgeben und Belohnung holt sich jeder bei seinem Dorfbewohner.
     „Bring mir …“ bleibt eigenes Material. Ein schon fertiger eigener Auftrag wird nicht ersetzt. */
  function mpShare(i,j){try{const m=G.shared.mp;if(!m||!m.online||!m.online()||m.inEvent)return;j.tid=Math.random().toString(36).slice(2,8);j.team=1;
    m.syncEvent('jobs:new',{i,k:j.k,type:j.type,m:j.m,n:j.n,tid:j.tid},{keep:'jobs:'+i});}catch(e){}}
  /* 13.12. abends: Erstellen Gastgeber und Gast gleichzeitig einen Auftrag (beide befreien den Dorfbewohner), gilt die Reihenfolge des Gastgebers bei allen.
     Darum übernimmt der Gast auch seinen eigenen Auftrag, wenn er vom Gastgeber zurückkommt (gleiche tid wird übersprungen). */
  (G.mpEvents=G.mpEvents||{})['jobs:new']={fn:(x,info)=>{const guest=(()=>{try{return!!(G.shared.mp&&G.shared.mp.isGuest());}catch(e){return false;}})();if((info.mine&&!guest)||!KIND[x.type]||!(x.i>=0&&x.i<WANT.length))return;const d=data(),cur=d.list[x.i];
    if(cur&&cur.tid===x.tid)return;if(cur&&progress(cur)>=cur.n)return;
    const j={k:String(x.k),type:x.type,m:String(x.m||''),n:Math.max(1,x.n|0),base:x.type==='bring'?0:KIND[x.type].stat(),tid:String(x.tid||''),team:1};d.list[x.i]=j;
    if(!info.late&&freed(x.i))G.toast('Gemeinsamer Auftrag für '+story().villagers[x.i].name+': '+text(j));}};
  const job=i=>{const d=data();if(!d.list[i])newJob(i);return d.list[i];};
  function progress(j){if(j.type==='bring')return Math.min(j.n,G.matCount(j.m));let v=Math.max(0,Math.min(j.n,KIND[j.type].stat()-j.base));
    if(j.team&&j.tid)try{const m=G.shared.mp;if(m&&m.teamSum)v=m.teamSum('job:'+j.tid,v);}catch(e){}   // 13.12.: alle zusammen
    return Math.min(j.n,v);}
  const text=j=>KIND[j.type].t(j.n,j.m);
  function reward(){const lv=G.S.level;return{coins:Math.round(80*Math.pow(lv,1.35))+200,xp:Math.round(G.xpNeed()*.25)};}
  function talk(i){ // von story.js beim Gespräch gerufen, gibt den Zusatz-Text zurück
    if(!freed(i))return'';const j=job(i),p=progress(j);
    if(p<j.n)return'Auftrag: '+text(j)+' ('+p+' von '+j.n+')';
    if(j.type==='bring')G.mat(j.m,-j.n);
    const r=reward(),d=data();G.addCoins(r.coins);G.gainXp(r.xp);d.done++;d.per[i]=(d.per[i]||0)+1;
    const v=story().villagers[i];G.floatText(v.home.x,2.8,v.home.z,'+'+G.fmt(r.coins)+' Münzen','gain');G.SND.quest&&G.SND.quest();
    if(d.done%10===0)try{G.shared.album&&G.shared.album.give('jobs'+d.done);}catch(e){}
    const nj=newJob(i);return'Danke! Du bekommst '+G.fmt(r.coins)+' Münzen und '+G.fmt(r.xp)+' XP. Neuer Auftrag: '+text(nj);}
  // Spawner zählen
  let spSeen=null;
  HOOK.update.push(()=>{const n=G.spawners.filter(s=>s.dead).length;if(spSeen===null||G.spawners!==spSeen.arr){spSeen={arr:G.spawners,n};return;}if(n>spSeen.n){const d=data();d.sp=(d.sp||0)+(n-spSeen.n);}spSeen.n=n;});
  // Hinweis im Lager, wenn ein Auftrag fertig ist
  HOOK.hud.push(st=>{if(!G.inLager(G.P.x,G.P.z)||!story())return;let n=0;for(let i=0;i<6;i++)if(freed(i)){const j=job(i);if(progress(j)>=j.n)n++;}
    if(n)st.push(n===1?'Ein Auftrag ist fertig: sprich mit dem Dorfbewohner':n+' Aufträge sind fertig: sprich mit den Dorfbewohnern');});
  if(G.shared.album)for(const n of[10,20,50])G.shared.album.def('jobs'+n,n+' Aufträge erledigt','#c98a3a',n===50,'Besonderes');
  function render(){const s=story();if(!s)return'';let h=G.grp('Aufträge der Dorfbewohner ('+data().done+' erledigt)'),any=false;
    s.villagers.forEach((v,i)=>{if(!v.freed)return;any=true;const j=job(i),p=progress(j);
      h+=G.row(p>=j.n,G.swt(p>=j.n?'#f4c430':'#6b4426'),G.esc(v.name),G.esc(text(j))+' · '+p+' von '+j.n+(p>=j.n?' · Fertig! Sprich mit '+v.name+' im Lager.':''),'');});
    if(!any)h+=G.row(false,'','Noch keine Aufträge','Befreie zuerst einen Dorfbewohner.','');return h;}
  G.tabExt('story',render);
  if(G.achDef){G.achDef('jb_1','Helfende Hand','Erledige einen Auftrag eines Dorfbewohners',()=>data().done>=1,1);G.achDef('jb_25','Held des Dorfes','Erledige 25 Aufträge',()=>data().done>=25,3);}
  G.shared.jobs={KIND,WANT,data,job,newJob,progress,talk,text,reward};
});
