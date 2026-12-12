/* Wöchentliches Gemeinschaftsziel: In jeder Kalenderwoche gibt es ein großes Ziel für alle zusammen.
   Es zählt alle Spielstände auf diesem Gerät (extra gespeichert im Gerät, localStorage 'mvz_gemeinschaft', wie die Wochenrekorde)
   und beim Mitspielen die Beiträge aller Mitspieler (Kanal 'gemeinsam' über mods/mp.js).
   Stufen bei 25, 50, 75 und 100 Prozent. Jede Stufe gibt jedem Spielstand eine Belohnung.
   Anzeige: unten im Reiter „Heute“ und im Drei-Punkte-Menü. Alle Ziele und Belohnungen sind Vorschläge. Für Tests: G.shared.community */
MVZ.mod('community',function(G){
  'use strict';
  const {HOOK}=G;
  const KEY='mvz_gemeinschaft',CH='gemeinsam',MAXE=40;
  /* ---------- Ziele (Vorschlag), eins pro Woche, der Reihe nach ---------- */
  const GOALS=[
    {id:'zombies',name:'Zombie-Woche',txt:'Besiegt zusammen {n} Zombies',goal:10000,col:'#5fb03c',unit:'Zombies'},
    {id:'bosse',name:'Boss-Woche',txt:'Besiegt zusammen {n} große Bosse',goal:50,col:'#e0453c',unit:'Bosse'},
    {id:'spawner',name:'Spawner-Woche',txt:'Zerstört zusammen {n} Spawner',goal:300,col:'#8a5cf0',unit:'Spawner'},
    {id:'kopf',name:'Kopftreffer-Woche',txt:'Besiegt zusammen {n} Zombies mit einem Kopftreffer',goal:2500,col:'#f4c430',unit:'Kopftreffer'},
    {id:'truhen',name:'Truhen-Woche',txt:'Öffnet zusammen {n} Truhen',goal:30,col:'#c98a3a',unit:'Truhen'}];
  const STAGES=[.25,.5,.75,1];
  /* Belohnung je Stufe: Münzen-Faktor wie beim Pass (Faktor mal (40 + 20 mal Level)), dazu Extras */
  const REW=[{k:2},{k:3,pass:50},{k:4,stone:1},{k:6,sticker:true}];
  const coinsFor=k=>Math.round(k*(40+20*Math.max(1,G.S.level|0)));
  for(const g of GOALS)if(G.shared.album)G.shared.album.def('gz_'+g.id,'Gemeinschaft: '+g.name,g.col,true,'Glitzer');

  /* ---------- Zeit ---------- */
  let nowFn=()=>new Date();
  const pad=n=>String(n).padStart(2,'0');
  function weekInfo(){const d=new Date(nowFn().getTime());d.setHours(0,0,0,0);d.setDate(d.getDate()+3-(d.getDay()+6)%7);
    const w1=new Date(d.getFullYear(),0,4),n=1+Math.round(((d-w1)/864e5-3+(w1.getDay()+6)%7)/7);
    return{key:d.getFullYear()+'-W'+pad(n),num:d.getFullYear()*53+n};}
  const goalOf=wk=>GOALS[((wk.num%GOALS.length)+GOALS.length)%GOALS.length];

  /* ---------- Gerätespeicher ---------- */
  let R=null,dirty=false;
  const isO=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
  function read(){let r=null;try{r=JSON.parse(localStorage.getItem(KEY)||'null');}catch(e){r=null;}if(!isO(r))r={};if(!isO(r.c))r.c={};if(!isO(r.hist))r.hist={};if(typeof r.wk!=='string')r.wk='';return r;}
  function merge(into,c,max){for(const k in c){const e=clean(k,c[k]);if(!e)continue;const o=into[e.key];
    if(!o){if(Object.keys(into).length>=MAXE)continue;into[e.key]={n:e.n,v:Math.min(max,e.v)};}else{o.v=Math.min(max,Math.max(o.v,e.v));if(e.n)o.n=e.n;}}}
  function clean(k,e){k=String(k||'').replace(/[^a-z0-9_-]/gi,'').slice(0,24);if(!k||!isO(e))return null;const v=Math.floor(+e.v||0);if(!(v>=0))return null;
    return{key:k,n:String(e.n||'').replace(/[<>]/g,'').slice(0,16),v};}
  function roll(r){const wk=weekInfo();if(r.wk!==wk.key){
      if(r.wk){const g=r.g&&GOALS.find(x=>x.id===r.g);if(g)r.hist[r.wk]={g:g.id,total:sum(r.c),goal:g.goal};}
      r.wk=wk.key;r.g=goalOf(wk).id;r.c={};dirty=true;
      const ks=Object.keys(r.hist).sort();while(ks.length>4)delete r.hist[ks.shift()];}
    return r;}
  function load(){if(!R)R=read();return roll(R);}
  function flush(){if(!R||!dirty)return;dirty=false;
    try{const disk=roll(read());if(disk.wk===R.wk){merge(R.c,disk.c,cap());}for(const w in disk.hist)if(!R.hist[w])R.hist[w]=disk.hist[w];
      localStorage.setItem(KEY,JSON.stringify(R));}catch(e){}}
  const sum=c=>{let s=0;for(const k in c)s+=Math.max(0,+c[k].v||0);return s;};
  const cur=()=>{const r=load();return GOALS.find(g=>g.id===r.g)||GOALS[0];};
  const cap=()=>cur().goal*3;                                              // Schutz gegen kaputte Zahlen

  /* ---------- Spielstand: eigene Id und abgeholte Stufen ---------- */
  const data=()=>{const d=G.data('community',{id:'',got:{},seen:{}});
    if(!d.id)d.id='s'+Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);
    if(!isO(d.got))d.got={};if(!isO(d.seen))d.seen={};return d;};
  function mine(){const r=load(),d=data();let e=r.c[d.id];if(!e)e=r.c[d.id]={n:String(G.S.name||'Spieler').slice(0,16),v:0};return e;}
  function add(kind,n){
    if(G.state==='menu')return 0;
    const g=cur();if(g.id!==kind||!(n>0))return 0;
    const e=mine(),before=total();e.v=Math.min(cap(),e.v+n);e.n=String(G.S.name||'Spieler').slice(0,16);dirty=true;
    if(total()!==before)check();
    return n;}
  const total=()=>sum(load().c);
  const progress=()=>{const g=cur();return Math.min(1,total()/g.goal);};

  /* ---------- Zählen ---------- */
  HOOK.kill.push((z,reward,head)=>{if(!reward||!z||!z.t)return;
    add('zombies',1);if(head)add('kopf',1);if((z.t.size||1)>=1.5)add('bosse',1);});
  let spBase=-1;
  function spPoll(){const n=G.S.spawnersKilled|0;if(spBase<0||n<spBase){spBase=n;return;}if(n>spBase){add('spawner',n-spBase);spBase=n;}}
  if(G.SND&&typeof G.SND.chest==='function'){const orig=G.SND.chest;G.SND.chest=lv=>{try{add('truhen',1);}catch(e){}return orig(lv);};}

  /* ---------- Stufen und Belohnungen ---------- */
  function stageNow(){const p=progress();let s=0;for(let i=0;i<STAGES.length;i++)if(p>=STAGES[i]-1e-9)s=i+1;return s;}
  function rewardTxt(i){const r=REW[i],a=[G.fmt(coinsFor(r.k))+' Münzen'];
    if(r.pass)a.push(r.pass+' Pass-Punkte');if(r.stone)a.push(G.shared.forge?'1 Rüstungsstein':G.fmt(coinsFor(2))+' Münzen extra');
    if(r.sticker)a.push('Glitzer-Sticker');return a.join(' und ');}
  function give(i,wkKey,goalId){
    const r=REW[i],n=coinsFor(r.k)+(r.stone&&!G.shared.forge?coinsFor(2):0),S=G.S;
    if(S.coins+n>G.bagCap()+1e-6)return false;                             // wartet, bis Platz in der Tasche ist
    G.addCoins(n);
    if(r.pass&&G.shared.pass)try{G.shared.pass.addPoints(r.pass);}catch(e){}
    if(r.stone&&G.shared.forge)G.mat('rstein',1);
    if(r.sticker&&G.shared.album)G.shared.album.give('gz_'+goalId);
    return true;}
  let tipT=0;
  function check(){
    if(G.state==='menu'||!G.S)return;
    const r=load(),d=data(),wk=r.wk,g=cur(),s=stageNow();
    const got=d.got[wk]=d.got[wk]||{};
    for(let i=0;i<s;i++){if(got[i])continue;
      if(!d.seen[wk+':'+i]){d.seen[wk+':'+i]=1;G.banner('Gemeinschaft '+Math.round(STAGES[i]*100)+' %!');}
      if(give(i,wk,g.id)){got[i]=1;G.toast('Gemeinschaftsziel '+Math.round(STAGES[i]*100)+' %: '+rewardTxt(i)+' für dich!');G.SND.quest&&G.SND.quest();G.save();}
      else if(G.time>tipT){tipT=G.time+30;G.toast('Gemeinschaftsziel: Deine Belohnung wartet. Deine Tasche ist zu voll.');}
      break;}                                                               // eine Stufe nach der anderen
    /* letzte Woche: noch nicht abgeholte Stufen nachreichen */
    for(const w in r.hist){if(w===wk)continue;const hst=r.hist[w],gg=d.got[w]=d.got[w]||{};const ss=STAGES.filter(x=>hst.total>=x*hst.goal-1e-9).length;
      for(let i=0;i<ss;i++)if(!gg[i]){if(give(i,w,hst.g)){gg[i]=1;G.toast('Gemeinschaftsziel der letzten Woche: '+rewardTxt(i)+'!');}break;}}
    for(const w in d.got)if(w!==wk&&!r.hist[w])delete d.got[w];
  }

  /* ---------- Mitspieler ---------- */
  const online=()=>{const m=G.shared.mp;return !!(m&&m.role);};
  function send(){if(!online())return false;const r=load();mine();try{return G.shared.mp.send(CH,{wk:r.wk,g:r.g,c:r.c});}catch(e){return false;}}
  function got(m){if(!isO(m)||!isO(m.c))return false;const r=load();if(m.wk!==r.wk||m.g!==r.g)return false;
    const before=total();merge(r.c,m.c,cap());if(total()!==before){dirty=true;check();}return true;}
  G.mpChans=G.mpChans||{};G.mpChans[CH]=d=>got(d);

  let pollT=0,sendT=0,flushT=0;
  HOOK.start.push(()=>{R=null;load();data();mine();spBase=-1;dirty=true;flush();check();});
  HOOK.update.push(dt=>{
    pollT-=dt;if(pollT<=0){pollT=.5;spPoll();check();}
    sendT-=dt;if(sendT<=0){sendT=3;send();}
    flushT-=dt;if(flushT<=0){flushT=5;flush();}
  });
  addEventListener('beforeunload',()=>{try{flush();}catch(e){}});

  /* ---------- Anzeige ---------- */
  G.css('.gzBar{position:relative;display:block;height:16px;background:#0c100d;border:2px solid #0b0f0c;border-radius:8px;overflow:hidden;margin:4px 0;max-width:460px}'+
    '.gzBar i{display:block;height:100%;background:linear-gradient(90deg,#3f8fe0,#5fd25a)}.gzBar.done i{background:linear-gradient(90deg,#f4c430,#fff1a8)}'+
    '.gzBar s{position:absolute;top:0;bottom:0;width:2px;background:#ffffffaa}'+
    '.gzSt{display:flex;gap:6px;flex-wrap:wrap;margin-top:4px}.gzSt span{font-size:12px;border-radius:7px;padding:2px 7px;background:#2c3b31;color:#cfd8cf}.gzSt span.ok{background:#5fb03c;color:#10240a}.gzSt span.wait{background:#f4c430;color:#2a1d00}');
  function html(){
    const r=load(),g=cur(),t=total(),p=progress(),d=data(),got=d.got[r.wk]||{},s=stageNow();
    let h=G.grp('Gemeinschaftsziel dieser Woche · '+g.name);
    let bar='<span class="gzBar'+(p>=1?' done':'')+'"><i style="width:'+(p*100).toFixed(1)+'%"></i>'+STAGES.slice(0,3).map(x=>'<s style="left:'+(x*100)+'%"></s>').join('')+'</span>';
    bar+=G.fmt(Math.min(t,g.goal))+' von '+G.fmt(g.goal)+' '+g.unit+' · '+Math.floor(p*100)+' %';
    bar+='<span class="gzSt">'+STAGES.map((x,i)=>'<span class="'+(got[i]?'ok':i<s?'wait':'')+'">'+Math.round(x*100)+' %: '+(got[i]?'abgeholt':i<s?'wartet':rewardTxt(i))+'</span>').join('')+'</span>';
    h+=G.row(p>=1,G.swt(g.col),g.txt.replace('{n}',G.fmt(g.goal)),bar,'');
    const list=Object.entries(r.c).filter(([,e])=>e.v>0).sort((a,b)=>b[1].v-a[1].v);
    const me=d.id;
    h+=G.row(false,G.swt('#3f8fe0'),'Wer hilft mit?',list.length?list.slice(0,8).map(([k,e])=>G.esc(e.n||'Spieler')+(k===me?' (du)':'')+': '+G.fmt(e.v)).join(' · '):'Noch niemand. Fang an!',
      '');
    h+=G.row(false,'','So geht es','Alle Spielstände auf diesem Gerät und alle Mitspieler zählen zusammen. Jede Woche gibt es ein neues Ziel. Jede Stufe gibt jedem eine Belohnung.','');
    return h;}
  const where=G.tabExt('heute',html)?'heute':(G.invTab({id:'gemeinsam',label:'Gemeinsam',render:html}),'gemeinsam');
  (G.shared.uiMenuItems=G.shared.uiMenuItems||[]).push({id:'community',get label(){try{return'Gemeinschaft '+Math.floor(progress()*100)+' %';}catch(e){return'Gemeinschaft';}},
    show:()=>true,run(){G.openInv(where);}});

  if(G.achDef)G.achDef('gz_full','Gemeinsam stark','Schafft ein Gemeinschaftsziel zu 100 %',()=>Object.values(data().got).some(o=>o&&o[3]),3);

  G.shared.community={GOALS,STAGES,REW,load,flush,add,total,progress,stageNow,cur,data,send,got,check,html,coinsFor,where,
    setNow(f){nowFn=f||(()=>new Date());R=null;},weekInfo,reset(){R=null;try{localStorage.removeItem(KEY);}catch(e){}},
    get mine(){return mine().v;}};
});
