/* Jahreszeiten-Feste (nach dem Datum des Geräts, Zeiträume sind Vorschläge):
   - Weihnachten (1. bis 26. Dezember): Weihnachtsmarkt im Lager mit Lichterbaum und Adventskalender (ein Türchen pro Tag bis zum 24.).
   - Halloween (20. Oktober bis 2. November): Kürbiszombies tragen Kürbisköpfe und lassen Süßigkeiten fallen.
   - Ostern (10 Tage vor bis 7 Tage nach Ostersonntag): In jeder Welt sind bunte Eier versteckt.
   Im Reiter „Modi“ kann man jedes Fest auch außerhalb der Zeit ausprobieren. Für Tests: G.shared.seasons */
MVZ.mod('seasons',function(G){
  'use strict';
  const {HOOK,P,M}=G;
  const data=()=>G.data('seasons',{force:'',advent:{},eggs:0,eggDay:'',eggW:{},candy:0,bought:{}});
  const pad=n=>String(n).padStart(2,'0');
  const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  let now=()=>new Date();
  function easter(y){const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),mo=Math.floor((h+l-7*m+114)/31),da=(h+l-7*m+114)%31+1;return new Date(y,mo-1,da);}
  function auto(){const d=now(),m=d.getMonth()+1,day=d.getDate();
    if(m===12&&day<=26)return'xmas';
    if((m===10&&day>=20)||(m===11&&day<=2))return'halloween';
    const e=easter(d.getFullYear()),diff=(d-e)/864e5;if(diff>=-10&&diff<=7)return'easter';return'';}
  const FEST={xmas:{name:'Weihnachten',col:'#c62828'},halloween:{name:'Halloween',col:'#ef6c00'},easter:{name:'Ostern',col:'#8bc34a'}};
  const cur=()=>data().force||auto();
  const mainW=()=>{const w=G.S.world;return w<6||(G.WORLDS[w]&&G.WORLDS[w].main);};

  /* ---------- Fest-Essen ---------- */
  const icons={};
  const mkIcon=(id,draw)=>()=>{if(icons[id])return icons[id];const c=document.createElement('canvas');c.width=c.height=32;draw(c.getContext('2d'));return icons[id]=c.toDataURL();};
  const FOOD={
    lebkuchen:{name:'Lebkuchen',heal:150,stam:90,price:60,icon:x=>{x.fillStyle='#8d5524';x.beginPath();x.arc(16,16,12,0,7);x.fill();x.fillStyle='#fff';x.fillRect(9,14,14,3);x.fillStyle='#e53935';x.fillRect(14,8,4,4);}},
    punsch:{name:'Kinderpunsch',heal:80,stam:160,price:40,icon:x=>{x.fillStyle='#eee';x.fillRect(8,8,14,18);x.fillStyle='#b71c1c';x.fillRect(10,11,10,13);x.strokeStyle='#eee';x.lineWidth=3;x.strokeRect(22,12,5,8);}},
    zuckerstange:{name:'Zuckerstange',heal:60,stam:60,price:25,icon:x=>{x.lineWidth=5;x.lineCap='round';x.strokeStyle='#fff';x.beginPath();x.moveTo(14,28);x.lineTo(14,10);x.arc(19,10,5,Math.PI,0);x.stroke();x.strokeStyle='#e53935';x.setLineDash([3,4]);x.stroke();}},
    suess:{name:'Süßigkeiten',heal:50,stam:70,price:0,icon:x=>{x.fillStyle='#ab47bc';x.beginPath();x.ellipse(16,16,8,6,0,0,7);x.fill();x.fillStyle='#ffca28';x.beginPath();x.moveTo(8,16);x.lineTo(2,10);x.lineTo(2,22);x.fill();x.beginPath();x.moveTo(24,16);x.lineTo(30,10);x.lineTo(30,22);x.fill();}}};
  for(const id in FOOD){const f=FOOD[id];G.FOODS[id]={name:f.name,heal:f.heal,extra:0,price:0,max:30,found:true,icon:mkIcon(id,f.icon)};if(G.BAL)G.BAL.stam[id]=f.stam;}
  const album=(id,quiet)=>{try{G.shared.album&&G.shared.album.give(id,quiet);}catch(e){}};
  if(G.shared.album){G.shared.album.def('fest_xmas','Weihnachtsmarkt','#c62828',false,'Besonderes');G.shared.album.def('fest_advent','Alle 24 Türchen','#ffd54f',true);
    G.shared.album.def('fest_hw','Kürbiszombie','#ef6c00',false,'Besonderes');G.shared.album.def('fest_hw50','50 Süßigkeiten','#ab47bc',true);
    G.shared.album.def('fest_egg','Erstes Osterei','#8bc34a',false,'Besonderes');G.shared.album.def('fest_egg30','30 Ostereier','#f06292',true);}

  /* ---------- Weihnachtsmarkt ---------- */
  let spots=[];const reserved=()=>{const r=[[G.LAGER_SPAWN.x,G.LAGER_SPAWN.z,3]];const b=G.shared.banner&&G.shared.banner.spot;if(b)r.push([b.x,b.z,2.5]);const z=G.shared.zoo&&G.shared.zoo.pen;if(z)r.push([z.x,z.z,4]);
    const s=G.shared.story;if(s)for(const v of s.villagers)r.push([v.home.x,v.home.z,2]);r.push([22,56.4,3],[20,76.75,3]);return r;};
  HOOK.solids.push((add,w)=>{spots=[];if(cur()!=='xmas'||(w>=6&&!(G.WORLDS[w]&&G.WORLDS[w].main)))return;
    const res=reserved(),ok=(x,z,m)=>{if(!G.inLager(x-2,z-2)||!G.inLager(x+2,z+2)||x>(G.LX||28)-2)return false;if(G.onPath&&G.onPath(x,z,m*.8))return false;if(res.some(q=>Math.hypot(q[0]-x,q[1]-z)<q[2]+m))return false;if(spots.some(q=>Math.hypot(q.x-x,q.z-z)<3.2))return false;
      for(const s of G.solids){if(s.dead||s.top<.3)continue;if(x+m>s.x0&&x-m<s.x1&&z+m>s.z0&&z-m<s.z1)return false;}return true;};
    // Haus (x 1.5-13.5, z 54-63.6) und Turm-Tor freihalten
    const ok2=(x,z,m)=>!(x+m>1.5&&x-m<13.5&&z+m>54&&z-m<64.2)&&!(x+m>6.6&&x-m<9.8&&z+m>66.8&&z-m<70.2)&&ok(x,z,m);
    /* großes Lager (3.12.): der Markt steht auf der neuen Fläche rechts, links und rechts vom Weg zum Lager-Portal (Vorschlag) */
    if(G.W.bigLager){if(ok2(30.3,62.4,.9))spots.push({x:30.3,z:62.4,k:'tree'});
      for(const c of[[37.4,60.6],[37.4,64.2],[30.3,58.4]]){if(spots.filter(q=>q.k==='stall').length>=2)break;if(ok2(c[0],c[1],.9))spots.push({x:c[0],z:c[1],k:'stall'});}}
    if(!spots.some(q=>q.k==='tree')&&ok2(22,67,.9))spots.push({x:22,z:67,k:'tree'});
    for(const c of[[19.5,63],[19,71.5],[18,63],[17.5,72.5],[7.6,66.4],[7.6,69.9]]){if(spots.filter(q=>q.k==='stall').length>=2)break;if(ok2(c[0],c[1],.9))spots.push({x:c[0],z:c[1],k:'stall'});}
    for(let z=58;z<80&&spots.length<3;z+=.5)for(let x=8;x<26&&spots.length<3;x+=.5)if(ok2(x,z,1.6))spots.push({x,z,k:spots.some(q=>q.k==='tree')?'stall':'tree'});
    for(const s of spots)add(s.x-(s.k==='tree'?.5:1.1),s.z-.6,s.x+(s.k==='tree'?.5:1.1),s.z+.6,1.4,{});});
  const IT_TREE={id:'xmas-tree',x:-999,z:-999,r:2.2,txt:'Rechtsklick: Adventskalender',tt:'Antippen: Adventskalender',use:advent};
  const IT_STALL={id:'xmas-stall',x:-999,z:-999,r:2.2,txt:'Rechtsklick: Weihnachtsmarkt',tt:'Antippen: Weihnachtsmarkt',use:openMarket};
  HOOK.interact.push(()=>{const t=spots.find(s=>s.k==='tree'),s=spots.find(s=>s.k==='stall');IT_TREE.x=t?t.x:-999;IT_TREE.z=t?t.z:-999;IT_STALL.x=s?s.x:-999;IT_STALL.z=s?s.z:-999;return[IT_TREE,IT_STALL];});
  function advent(){const d=now(),day=d.getDate(),dd=data();
    if(!(d.getMonth()===11&&day<=24)&&!dd.force){G.toast('Der Adventskalender hat 24 Türchen, vom 1. bis 24. Dezember.');return;}
    const key=d.getFullYear()+'-'+(dd.force&&!(d.getMonth()===11&&day<=24)?'t'+ymd(d):day);
    if(dd.advent[key]){G.toast('Heute ist dein Türchen schon offen. Morgen gibt es das nächste!');return;}
    dd.advent[key]=1;const n=Object.keys(dd.advent).length,lv=G.S.level,c=Math.round(100*Math.pow(lv,1.2))+100;
    G.addCoins(c);const food=['lebkuchen','punsch','zuckerstange'][n%3];G.giveFood(food,2,true);
    G.banner('Türchen '+Math.min(24,day)+'!');G.toast('Im Türchen: '+G.fmt(c)+' Münzen und 2 × '+FOOD[food].name+'.');G.SND.quest&&G.SND.quest();
    if(n>=24)album('fest_advent');}
  // kleines Markt-Fenster
  G.css('#fsBox{position:fixed;inset:0;z-index:45;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center}#fsBox[hidden]{display:none}'+
    '#fsBox .pn{background:#2b1b1b;color:#fff;border:3px solid #c62828;border-radius:14px;padding:14px 18px;max-width:94vw;max-height:92vh;overflow:auto;box-sizing:border-box;font:600 14px system-ui,sans-serif;min-width:280px}'+
    '#fsBox h3{margin:0 0 8px;text-align:center;color:#ffd54f}#fsBox .it{display:flex;align-items:center;gap:10px;margin:6px 0}#fsBox .it img{width:32px;height:32px;image-rendering:pixelated}'+
    '#fsBox .it span{flex:1}#fsBox button{font:700 13px system-ui,sans-serif;padding:7px 12px;border-radius:8px;border:0;background:#c62828;color:#fff;cursor:pointer}#fsBox button.x{display:block;margin:10px auto 0;background:#555}');
  const box=document.createElement('div');box.id='fsBox';box.hidden=true;document.body.appendChild(box);
  const priceOf=id=>Math.round(FOOD[id].price*Math.max(1,Math.pow(G.S.level,.9)/4));
  const MEXT=[];   // weitere Abschnitte im Marktfenster (z. B. Weihnachtskleidung aus mods/xmas.js): {html(), click(id)}
  function drawMarket(){let h='<div class="pn"><h3>Weihnachtsmarkt</h3>';
    for(const id of['lebkuchen','punsch','zuckerstange']){const f=FOOD[id];h+='<div class="it"><img src="'+G.FOODS[id].icon()+'"><span>'+f.name+'<br><small>heilt '+f.heal+' ♥, '+f.stam+' Ausdauer</small></span><button data-b="'+id+'">'+G.fmt(priceOf(id))+' Münzen</button></div>';}
    for(const e of MEXT){try{h+=e.html()||'';}catch(er){console.error('Mod-Fehler',er);}}
    h+='<button class="x">Schließen</button></div>';const pn=box.querySelector('.pn'),sc=pn?pn.scrollTop:0;box.innerHTML=h;const p2=box.querySelector('.pn');if(p2)p2.scrollTop=sc;}
  box.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.classList.contains('x'))return closeMarket();
    if(b.dataset.x){for(const m of MEXT)if(m.click&&m.click(b.dataset.x))break;if(!box.hidden)drawMarket();return;}
    const id=b.dataset.b;if(!id)return;if(!G.pay(priceOf(id))){G.toast('Dafür hast du nicht genug Münzen.');G.SND.no();return;}
    if(G.giveFood(id,1,true)<=0){G.addCoins(priceOf(id));G.toast('Kein Platz in deinen Slots.');return;}G.SND.coin();G.toast(FOOD[id].name+' gekauft. Lecker!');data().bought[id]=(data().bought[id]||0)+1;});
  function openMarket(){drawMarket();box.hidden=false;if(G.state==='play')G.setState('modal');album('fest_xmas');}
  function closeMarket(){box.hidden=true;if(G.state==='modal')G.setState('play');}
  addEventListener('keydown',e=>{if(!box.hidden&&e.code==='Escape'){closeMarket();e.preventDefault();}});

  /* ---------- Halloween ---------- */
  HOOK.zombie.push(z=>{if(z._fs!==undefined)return;z._fs=0;if(cur()!=='halloween'||!mainW()||(z.t.size||1)>=1.5||z.dg)return;if(Math.random()<.3)z._fs=1;});
  HOOK.kill.push((z,reward)=>{if(!reward||!z._fs)return;album('fest_hw');if(Math.random()<.5)G.dropItem(z.x,z.z,{k:'food',id:'suess'});});
  HOOK.takeItem.push(it=>{if(it.k==='food'&&it.id==='suess'){const d=data();d.candy++;if(d.candy>=50)album('fest_hw50');}return undefined;});

  /* ---------- Ostereier ---------- */
  const EGGC=[[.95,.35,.45],[.35,.7,.95],[.95,.85,.3],[.5,.85,.4],[.75,.45,.9],[1,.6,.25]];
  HOOK.world.push(i=>{if(cur()!=='easter')return;const w=typeof i==='number'?i:G.S.world;if(!(w<6||(G.WORLDS[w]&&G.WORLDS[w].main)))return;
    const d=data(),t=ymd(now());if(d.eggDay!==t){d.eggDay=t;d.eggW={};}if(d.eggW[w])return;d.eggW[w]=1;
    setTimeout(()=>{let n=0;for(let k=0;k<200&&n<6;k++){const x=G.rnd(3,G.WX-3),z=G.rnd(3,G.WZ-3);if(G.inLager(x,z)||G.tileAt(x,z)!=='G')continue;
      let bad=false;for(const s of G.solids){if(s.dead||s.top<.3)continue;if(x>s.x0-.6&&x<s.x1+.6&&z>s.z0-.6&&z<s.z1+.6){bad=true;break;}}if(bad)continue;
      G.dropItem(x,z,{k:'osterei',c:n%EGGC.length});n++;}if(n)G.toast('Frohe Ostern! In dieser Welt sind heute '+n+' bunte Eier versteckt.');},60);});
  HOOK.takeItem.push((it,x,z)=>{if(it.k!=='osterei')return undefined;const d=data();d.eggs++;const c=Math.round(60*Math.pow(G.S.level,1.1))+50;G.addCoins(c);
    G.floatText(x,1.3,z,'Osterei! +'+G.fmt(c),'gain');G.SND.coin();album('fest_egg');if(d.eggs>=30)album('fest_egg30');if(d.eggs%5===0)G.giveFood('apfel',1,true);return true;});
  HOOK.dropDraw.push((d,dyn)=>{if(!d.it||d.it.k!=='osterei')return false;const c=EGGC[d.it.c||0],b=M.mul(M.tr(d.x,(d.gy||0)+.05,d.z),M.ry(G.time*.8));
    dyn.box(b,-.16,0,-.16,.16,.42,.16,c);dyn.box(b,-.12,.42,-.12,.12,.52,.12,c);dyn.box(b,-.17,.18,-.17,.17,.24,.17,[1,1,1]);return true;});

  /* ---------- Zeichnen ---------- */
  HOOK.render.push(dyn=>{
    const f=cur();
    if(f==='halloween'){for(const z of G.zombies){if(!z._fs||z.dying>0||z.dead)continue;if(Math.abs(z.x-P.x)>45||Math.abs(z.z-P.z)>45)continue;
      const s=(z.grow||1)*(z.t.size||1),b=M.mul(M.tr(z.x,z.y,z.z),M.ry(z.yaw));
      dyn.box(b,-.33*s,1.46*s,-.33*s,.33*s,2.12*s,.33*s,[.95,.5,.08]);dyn.box(b,-.05*s,2.12*s,-.05*s,.05*s,2.26*s,.05*s,[.3,.55,.15]);
      dyn.box(b,-.2*s,1.78*s,.33*s,-.08*s,1.9*s,.345*s,[.15,.08,0]);dyn.box(b,.08*s,1.78*s,.33*s,.2*s,1.9*s,.345*s,[.15,.08,0]);dyn.box(b,-.16*s,1.58*s,.33*s,.16*s,1.65*s,.345*s,[.15,.08,0]);}
      if(mainW())for(const [x,z] of [[3,60],[25,58],[24,78],[5,79]]){const b=M.tr(x,0,z);dyn.box(b,-.35,0,-.35,.35,.6,.35,[.95,.5,.08]);dyn.box(b,-.05,.6,-.05,.05,.75,.05,[.3,.55,.15]);}}
    if(f==='xmas'&&spots.length&&Math.abs(P.x-14)<80){const t=G.time;
      for(const s of spots){const b=M.tr(s.x,0,s.z);
        if(s.k==='tree'){dyn.box(b,-.15,0,-.15,.15,.6,.15,[.4,.25,.12]);for(let k=0;k<4;k++){const r=1.2-k*.27,y=.5+k*.7;dyn.box(b,-r,y,-r,r,y+.75,r,[.1,.45+k*.05,.18]);}
          dyn.box(b,-.15,3.3,-.15,.15,3.6,.15,[1,.85,.2]);
          for(let k=0;k<14;k++){const a=k*2.4,y=.7+(k%4)*.7,r=1.25-(k%4)*.27,on=Math.sin(t*3+k)>0,c=[[1,.2,.2],[1,.9,.2],[.3,.6,1]][k%3];dyn.box(b,Math.cos(a)*r-.06,y,Math.sin(a)*r-.06,Math.cos(a)*r+.06,y+.12,Math.sin(a)*r+.06,on?c.map(v=>v*1.6):c.map(v=>v*.4));}}
        else{dyn.box(b,-1.1,0,-.6,1.1,1,.6,[.55,.35,.2]);dyn.box(b,-1.05,1,-.55,-.95,2.2,-.45,[.45,.3,.15]);dyn.box(b,.95,1,-.55,1.05,2.2,-.45,[.45,.3,.15]);
          for(let k=0;k<6;k++)dyn.box(b,-1.2+k*.4,2.2,-.75,-.8+k*.4,2.4,.75,k%2?[1,1,1]:[.85,.12,.12]);
          for(let k=0;k<8;k++){const on=Math.sin(t*4+k*1.3)>0;dyn.box(b,-1+k*.28,2.1,-.8,-.92+k*.28,2.18,-.72,on?[1.6,1.4,.4]:[.4,.35,.1]);}
          dyn.box(b,-.7,1,-.3,-.4,1.25,0,[.55,.3,.12]);dyn.box(b,-.2,1,-.3,.1,1.3,0,[.9,.9,.9]);dyn.box(b,.35,1,-.3,.7,1.2,0,[.85,.15,.15]);}}}
  });
  HOOK.start.push(()=>{const f=cur();if(f&&!data().force){const k='hello'+f+now().getFullYear();if(!data()[k]){data()[k]=1;setTimeout(()=>G.toast({xmas:'Frohe Weihnachten! Im Lager gibt es jetzt einen Weihnachtsmarkt und einen Adventskalender.',halloween:'Halloween! Manche Zombies tragen Kürbisköpfe und haben Süßigkeiten dabei.',easter:'Frohe Ostern! In jeder Welt sind bunte Eier versteckt.'}[f]),2500);}}});

  /* ---------- Reiter „Modi“: Feste ---------- */
  G.tabExt('modes',()=>{const d=data(),c=cur();let h=G.grp('Feste');
    for(const k in FEST){const on=c===k;h+=G.row(on,G.swt(FEST[k].col),FEST[k].name+(on?' (jetzt)':''),{xmas:'Weihnachtsmarkt und Adventskalender im Lager.',halloween:'Kürbiszombies mit Süßigkeiten.',easter:'Bunte Eier in allen Welten.'}[k]+(d.force===k?' Zum Ausprobieren eingeschaltet.':''),
      G.act(d.force===k?'Aus':'Ausprobieren','fest:'+k));}
    return h;});
  HOOK.shopAct.push((k,a)=>{if(k!=='fest')return false;const d=data();d.force=d.force===a[1]?'':a[1];d.eggW={};try{window.MVZ.travel(G.S.world);}catch(e){}G.toast(d.force?FEST[d.force].name+' zum Ausprobieren ist an.':'Das Fest richtet sich wieder nach dem Datum.');return true;});
  G.shared.seasons={FEST,FOOD,cur,auto,easter,data,advent,openMarket,closeMarket,get spots(){return spots;},setNow(f){now=f;},marketExt(e){MEXT.push(e);},get marketOpen(){return !box.hidden;}};
});
