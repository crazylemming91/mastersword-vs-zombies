/* Schatzkiste: die Kiste im Haus im Lager (neben dem Bett) wird zur eigenen Schatzkiste.
   Darin liegen Sachen sicher: Was in der Kiste ist, verlierst du beim Sterben nicht.
   Hinein passen Schwerter, Bögen, Rüstungsteile, Essen, Material und Münzen (eigener Münz-Tresor, nicht an die Tasche gebunden).
   Größere Kisten gibt es direkt an der Kiste. Alle Zahlen sind Vorschläge. Für Tests: G.shared.chest */
MVZ.mod('chest',function(G){
  'use strict';
  const {HOOK,P}=G;
  const LV=[{slots:12,vault:3,price:0,name:'Holzkiste'},{slots:24,vault:10,price:5000,name:'Eisenkiste'},{slots:36,vault:30,price:60000,name:'Goldkiste'},{slots:48,vault:Infinity,price:600000,name:'Diamantkiste'}];
  // vault = so viele volle Taschen Münzen passen in den Tresor (Vorschlag)
  const X=4.8,Z=56.8;   // Kiste im Haus (steht schon im Kern)
  const data=()=>G.data('chest',{lv:0,coins:0,food:{},mats:{},sw:[],bw:[],ar:[]});
  const S=()=>G.S;
  const lvl=()=>LV[Math.min(LV.length-1,data().lv|0)];
  const vaultCap=()=>{const v=lvl().vault;return isFinite(v)?Math.round(v*Math.min(G.bagCap(),1e15)):Infinity;};
  function used(){const d=data();return Object.keys(d.food).filter(k=>d.food[k]>0).length+Object.keys(d.mats).filter(k=>d.mats[k]>0).length+d.sw.length+d.bw.length+d.ar.length;}
  const free=()=>lvl().slots-used();
  const MAT_NAME=id=>{const c=G.shared.cookbook,g=c&&c.ING.find(q=>q.id===id);if(g)return[g.name,g.col];return({stein:['Stein','#8d9296'],eisenerz:['Eisenerz','#b5562d'],golderz:['Golderz','#f4c430'],kristall:['Kristall','#8fe3ff'],getreide:['Getreide','#e3c45a'],mehl:['Mehl','#f3ead2'],wolle:['Wolle','#f1f1ea'],fleisch:['Fleisch','#c0504a'],steinblock:['Steinblock','#9aa0a6']})[id]||[id,'#9aa3a8'];};
  // ---------- hinein und heraus ----------
  function put(kind,key){const d=data(),s=S();
    const isNew=kind==='food'?!(d.food[key]>0):kind==='mat'?!(d.mats[key]>0):true;
    if(isNew&&free()<=0){G.toast('Die Kiste ist voll. Eine größere gibt es hier an der Kiste.');return false;}
    if(kind==='sword'){const i=+key;if(i===0||!s.ownS.includes(i)||(s.sword===i&&!s.disarmed)){G.toast('Das Schwert in der Hand kannst du nicht hineinlegen.');return false;}s.ownS=s.ownS.filter(q=>q!==i);d.sw.push(i);}
    else if(kind==='bow'){const i=+key;if(!s.ownB.includes(i)||s.bow===i){G.toast('Den Bogen in der Hand kannst du nicht hineinlegen.');return false;}s.ownB=s.ownB.filter(q=>q!==i);d.bw.push(i);}
    else if(kind==='armor'){const q=s.spareA[+key];if(!q)return false;s.spareA.splice(+key,1);d.ar.push(q);}
    else if(kind==='food'){const n=s.food[key]||0;if(n<=0)return false;d.food[key]=(d.food[key]||0)+n;delete s.food[key];const h=s.hot.indexOf(key);if(h>=0){s.hot[h]=null;if(s.sel===h)s.sel=0;}}
    else if(kind==='mat'){const n=G.matCount(key);if(n<=0)return false;d.mats[key]=(d.mats[key]||0)+n;G.mat(key,-n);}
    else return false;
    G.resetSig();G.SND.coin&&G.SND.coin();return true;}
  function take(kind,key){const d=data(),s=S();
    if(kind==='sword'){const k=d.sw.indexOf(+key);if(k<0)return false;d.sw.splice(k,1);if(!s.ownS.includes(+key))s.ownS.push(+key);}
    else if(kind==='bow'){const k=d.bw.indexOf(+key);if(k<0)return false;d.bw.splice(k,1);if(!s.ownB.includes(+key))s.ownB.push(+key);}
    else if(kind==='armor'){const q=d.ar[+key];if(!q)return false;d.ar.splice(+key,1);s.spareA.push(q);}
    else if(kind==='food'){const n=d.food[key]||0;if(n<=0)return false;const got=G.giveFood(key,n,true);if(!got){G.toast('In deinen Slots ist kein Platz.');return false;}d.food[key]=n-got;if(d.food[key]<=0)delete d.food[key];if(got<n)G.toast('Mehr passt nicht in deinen Slot. Der Rest bleibt in der Kiste.');}
    else if(kind==='mat'){const n=d.mats[key]||0;if(n<=0)return false;G.mat(key,n);delete d.mats[key];}
    else return false;
    G.resetSig();G.SND.coin&&G.SND.coin();return true;}
  function deposit(n){const d=data(),s=S();n=Math.min(n===undefined?s.coins:n,s.coins,vaultCap()-d.coins);n=Math.floor(n);if(n<=0){G.toast(d.coins>=vaultCap()?'Der Tresor ist voll.':'Du hast keine Münzen dabei.');return 0;}s.coins-=n;d.coins+=n;return n;}
  function withdraw(n){const d=data(),s=S();const room=Math.max(0,G.bagCap()-s.coins);n=Math.floor(Math.min(n===undefined?d.coins:n,d.coins,room));if(n<=0){G.toast(d.coins<=0?'Der Tresor ist leer.':'Deine Tasche ist voll.');return 0;}d.coins-=n;s.coins+=n;return n;}
  function upgrade(){const d=data(),nx=LV[(d.lv|0)+1];if(!nx)return false;if(S().coins<nx.price){G.toast('Dir fehlen '+G.fmt(Math.ceil(nx.price-S().coins))+' Münzen.');return false;}S().coins-=nx.price;d.lv=(d.lv|0)+1;G.toast('Deine Schatzkiste ist jetzt eine '+nx.name+'!');try{G.shared.album&&G.shared.album.give('chest'+d.lv);}catch(e){}return true;}
  // ---------- Fenster ----------
  G.css('#chestBox{position:fixed;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.55);z-index:40}#chestBox[hidden]{display:none}'+
    '#chestBox .bk{width:min(980px,96vw);max-height:92vh;display:flex;flex-direction:column;gap:8px;background:#5a3a1e;border:4px solid #2b1a0c;border-radius:10px;padding:12px;color:#f3e7c8;box-shadow:0 10px 40px #000}'+
    '#chestBox .hd{display:flex;align-items:center;gap:10px;flex-wrap:wrap}#chestBox .hd b{font-size:18px;color:#f4c430}#chestBox .hd .sp{flex:1}'+
    '#chestBox button{font:inherit;font-size:13px;padding:5px 10px;background:#a9783f;border:2px solid #2b1a0c;color:#fff;border-radius:5px;cursor:pointer}#chestBox button:disabled{opacity:.45;cursor:default}'+
    '#chestBox .cols{display:grid;grid-template-columns:1fr 1fr;gap:10px;min-height:0;overflow:auto}#chestBox .col{background:rgba(0,0,0,.25);border-radius:6px;padding:8px}#chestBox .col h4{margin:0 0 6px;font-size:14px;color:#f4c430}'+
    '#chestBox .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(74px,1fr));gap:6px}#chestBox .tl{position:relative;background:#2b1a0c;border:2px solid #8a5a2c;border-radius:6px;padding:4px;text-align:center;font-size:11px;line-height:1.15;cursor:pointer;min-height:70px}'+
    '#chestBox .tl:hover{border-color:#f4c430}#chestBox .tl i{display:block;width:34px;height:34px;margin:2px auto 3px;border-radius:4px;background-size:contain;background-repeat:no-repeat;background-position:center}#chestBox .tl em{position:absolute;right:4px;top:3px;font-style:normal;color:#f4c430;font-size:12px}'+
    '#chestBox .tl.empty{border-style:dashed;opacity:.35;cursor:default}#chestBox .vault{display:flex;gap:8px;align-items:center;flex-wrap:wrap;background:rgba(0,0,0,.25);border-radius:6px;padding:8px}'+
    '@media (max-width:700px){#chestBox .cols{grid-template-columns:1fr}}');
  const box=document.createElement('div');box.id='chestBox';box.hidden=true;document.body.appendChild(box);
  const tile=(a,icon,name,n,title)=>'<div class="tl" data-a="'+a+'" title="'+G.esc(title||name)+'"><i style="'+icon+'"></i>'+G.esc(name)+(n>1?'<em>'+G.fmt(n)+'</em>':'')+'</div>';
  const img=u=>'background-image:url('+u+')',col=c=>'background:'+c;
  function draw(){const d=data(),s=S(),L=lvl(),nx=LV[(d.lv|0)+1];
    let mine='',inb='';
    const sw=(i,a)=>tile(a+':sword:'+i,img(G.swordIcon(i)),G.SWORDS[i].name,1);
    const bw=(i,a)=>tile(a+':bow:'+i,img(G.bowIcon(i)),G.BOWS[i].name,1);
    const ar=(q,k,a)=>{const it=G.armorItem(q[0],q[1]);return tile(a+':armor:'+k,col(it.col),it.name+(q[2]?' +'+q[2]:''),1);};
    const fd=(id,n,a)=>tile(a+':food:'+id,img(G.foodIcon(id)),(G.FOODS[id]||{name:id}).name,n);
    const mt=(id,n,a)=>{const m=MAT_NAME(id);return tile(a+':mat:'+id,col(m[1]),m[0],n);};
    s.ownS.slice().sort((a,b)=>b-a).forEach(i=>{if(i>0&&!(s.sword===i&&!s.disarmed))mine+=sw(i,'put');});
    s.ownB.slice().sort((a,b)=>b-a).forEach(i=>{if(i!==s.bow)mine+=bw(i,'put');});
    s.spareA.forEach((q,k)=>mine+=ar(q,k,'put'));
    for(const id in s.food)if(s.food[id]>0)mine+=fd(id,s.food[id],'put');
    for(const id in (s.mats||{}))if(s.mats[id]>0)mine+=mt(id,s.mats[id],'put');
    d.sw.forEach(i=>inb+=sw(i,'take'));d.bw.forEach(i=>inb+=bw(i,'take'));d.ar.forEach((q,k)=>inb+=ar(q,k,'take'));
    for(const id in d.food)if(d.food[id]>0)inb+=fd(id,d.food[id],'take');for(const id in d.mats)if(d.mats[id]>0)inb+=mt(id,d.mats[id],'take');
    for(let k=used();k<L.slots;k++)inb+='<div class="tl empty"></div>';
    const cap=vaultCap();
    box.innerHTML='<div class="bk"><div class="hd"><b>'+G.esc(L.name)+'</b><span>'+used()+' von '+L.slots+' Plätzen belegt</span><span class="sp"></span>'+
      (nx?'<button data-a="up"'+(s.coins<nx.price?' disabled':'')+'>'+G.esc(nx.name)+' ('+nx.slots+' Plätze) für '+G.fmt(nx.price)+' Münzen</button>':'<span>Größte Kiste</span>')+'<button data-a="x">Zu (Esc)</button></div>'+
      '<div class="vault"><span>Münz-Tresor: <b>'+G.fmt(d.coins)+'</b>'+(isFinite(cap)?' von '+G.fmt(cap):'')+'</span><span class="sp"></span><button data-a="dep"'+(s.coins<1?' disabled':'')+'>Alles einzahlen</button><button data-a="wd"'+(d.coins<1?' disabled':'')+'>Abheben</button></div>'+
      '<div class="cols"><div class="col"><h4>In der Kiste (sicher, auch wenn du stirbst)</h4><div class="grid">'+inb+'</div></div>'+
      '<div class="col"><h4>Bei dir (antippen zum Hineinlegen)</h4><div class="grid">'+(mine||'<span>Nichts zum Hineinlegen.</span>')+'</div></div></div></div>';}
  box.addEventListener('click',e=>{const t=e.target.closest('[data-a]');if(!t){if(e.target===box)close();return;}const a=t.dataset.a.split(':');
    if(a[0]==='x')return close();if(a[0]==='up')upgrade();else if(a[0]==='dep')deposit();else if(a[0]==='wd')withdraw();
    else if(a[0]==='put')put(a[1],a[2]);else if(a[0]==='take')take(a[1],a[2]);draw();});
  function open(){if(G.state!=='play')return false;draw();box.hidden=false;G.setState('modal');try{G.shared.album&&G.shared.album.give('chest0');}catch(e){}return true;}
  function close(){box.hidden=true;if(G.state==='modal')G.setState('play');G.save&&G.save();}
  addEventListener('keydown',e=>{if(!box.hidden&&e.code==='Escape'){close();e.preventDefault();}});
  const IT={id:'chest',x:X,z:Z,r:1.6,txt:'Rechtsklick: Schatzkiste öffnen',tt:'Antippen: Schatzkiste öffnen',use:open};
  HOOK.interact.push(()=>G.inLager(P.x,P.z)?[IT]:[]);
  // Übersicht im Inventar
  G.invTab({id:'truhe',label:'Schatzkiste',render(){const d=data(),L=lvl();let h=G.grp(L.name+' im Haus · '+used()+' von '+L.slots+' Plätzen · Tresor '+G.fmt(d.coins)+' Münzen');
    const rows=[];d.sw.forEach(i=>rows.push([G.SWORDS[i].name,'Schwert']));d.bw.forEach(i=>rows.push([G.BOWS[i].name,'Bogen']));d.ar.forEach(q=>rows.push([G.armorItem(q[0],q[1]).name,'Rüstung']));
    for(const id in d.food)rows.push([d.food[id]+' × '+(G.FOODS[id]||{name:id}).name,'Essen']);for(const id in d.mats)rows.push([d.mats[id]+' × '+MAT_NAME(id)[0],'Material']);
    if(!rows.length)h+=G.row(false,'','Die Kiste ist leer.','Sie steht im Haus im Lager neben dem Bett. Was darin liegt, verlierst du nicht, wenn du stirbst.','');
    for(const r of rows)h+=G.row(true,G.swt('#a9783f'),G.esc(r[0]),r[1],'');return h;}});
  if(G.shared.album){G.shared.album.def('chest0','Schatzkiste geöffnet','#a9783f',false,'Besonderes');G.shared.album.def('chest3','Diamantkiste','#7fe3ff',true,'Besonderes');}
  G.shared.chest={LV,data,put,take,deposit,withdraw,upgrade,open,close,used,free,vaultCap,X,Z};
});
