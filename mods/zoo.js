/* Haustier-Tricks und Zombie-Zoo (Inventar, Reiter „Zoo“).
   - Füttern bringt Tieren Kunststücke bei: Hund, Begleiter und Mini-Zombies. Jedes Füttern kostet ein Brot
     (oder ein Leckerli für 20 Münzen). Nach 3, 8, 15, 25 und 40 Mal Füttern lernt das Tier einen neuen Trick.
   - Taste T (oder „Vorführen“ im Reiter): Dein Hund oder Begleiter zeigt einen Trick.
   - Mini-Zombies: Selten bleibt nach einem Sieg ein kleiner, zahmer Zombie zurück. Heb ihn auf, dann wohnt er im Gehege im Lager
     (höchstens 8). Dort läuft er herum und zeigt seine Tricks.
   Alle Zahlen und Namen sind Vorschläge. Für Tests: G.shared.zoo */
MVZ.mod('zoo',function(G){
  'use strict';
  const {HOOK,P,M}=G;
  const CFG={treatPrice:20,perDay:10,need:[3,8,15,25,40],miniChance:.015,maxMini:8,pen:4};
  const TRICKS=[
    {id:'hop',name:'Hüpfen',dur:1.2,f:t=>({dy:Math.abs(Math.sin(t*Math.PI*2.5))*.5})},
    {id:'spin',name:'Drehen',dur:1.2,f:t=>({dyaw:t/1.2*Math.PI*2})},
    {id:'dance',name:'Tanzen',dur:2,f:t=>({ox:Math.sin(t*9)*.25,dyaw:Math.sin(t*6)*.8,dy:Math.abs(Math.sin(t*9))*.15})},
    {id:'circle',name:'Kreis laufen',dur:2.4,f:t=>{const a=t/2.4*Math.PI*2;return{ox:Math.sin(a)*1.1,oz:Math.cos(a)*1.1-1.1,dyaw:a+Math.PI/2};}},
    {id:'big',name:'Riesensprung',dur:1.6,f:t=>{const k=t/1.6;return{dy:Math.sin(k*Math.PI)*2.2,dyaw:k*Math.PI*4};}}];
  const data=()=>G.data('zoo',{fed:{},day:'',today:{},minis:[],shows:0,caught:0});
  const today=()=>{const d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();};
  const known=key=>{const n=data().fed[key]||0;return TRICKS.filter((t,i)=>n>=CFG.need[i]);};
  const nextNeed=key=>{const n=data().fed[key]||0;const i=CFG.need.findIndex(x=>n<x);return i<0?null:{trick:TRICKS[i],left:CFG.need[i]-n};};

  function feed(key,label){
    const d=data(),t=today();if(d.day!==t){d.day=t;d.today={};}
    if((d.today[key]||0)>=CFG.perDay){G.toast(label+' ist für heute satt. Morgen geht es weiter.');G.SND.no();return false;}
    const S=G.S;if(S.food&&S.food.brot>0){S.food.brot--;if(S.food.brot<=0){delete S.food.brot;const i=S.hot.indexOf('brot');if(i>=0)S.hot[i]=null;G.resetSig();}}
    else if(!G.pay(CFG.treatPrice)){G.toast('Du brauchst ein Brot oder '+CFG.treatPrice+' Münzen für ein Leckerli.');G.SND.no();return false;}
    const before=known(key).length;d.fed[key]=(d.fed[key]||0)+1;d.today[key]=(d.today[key]||0)+1;
    const k=known(key);G.SND.eat&&G.SND.eat();
    if(k.length>before){const tr=k[k.length-1];G.banner('Neuer Trick!');G.toast(label+' kann jetzt „'+tr.name+'“!');perform(key,tr.id);}
    return true;}

  /* ---------- Vorführen ---------- */
  const acts={}; // key -> {tr,t}
  function perform(key,id){const k=known(key);if(!k.length)return false;const tr=id?TRICKS.find(x=>x.id===id):k[Math.floor(Math.random()*k.length)];if(!tr)return false;acts[key]={tr,t:0};return tr;}
  function petKey(){const c=G.shared.companions&&G.shared.companions.active;if(c)return{key:'comp:'+c.id,obj:G.shared.companions.pet,label:'Dein Begleiter'};
    const dog=G.shared.pets&&G.shared.pets.dog;if(dog)return{key:'dog',obj:dog,label:'Dein Hund'};return null;}
  function show(){const p=petKey();if(!p){G.toast('Du hast noch kein Tier dabei.');return false;}
    const tr=perform(p.key);if(!tr){const n=nextNeed(p.key);G.toast(p.label+' kann noch keinen Trick. Füttere es im Inventar unter „Zoo“'+(n?' ('+n.left+' Mal)':'')+'.');return false;}
    const d=data();d.shows++;G.floatText(p.obj.x,(p.obj.y||0)+1.6,p.obj.z,tr.name+'!','gain');G.beep(660,.08,'triangle',.04);setTimeout(()=>G.beep(990,.1,'triangle',.04),90);return tr;}
  let applied=[];
  HOOK.update.push(dt=>{
    for(const k in acts){acts[k].t+=dt;if(acts[k].t>=acts[k].tr.dur)delete acts[k];}
    const p=petKey();if(p&&p.obj&&acts[p.key]){const a=acts[p.key],o=a.tr.f(a.t),ob=p.obj,dx=o.ox||0,dz=o.oz||0;
      ob.x+=dx;ob.z+=dz;ob.y=(ob.y||0)+(o.dy||0);ob.yaw+=(o.dyaw||0);applied.push([ob,dx,dz,o.dy||0,o.dyaw||0]);}
    updateMinis(dt);
  });
  // nach dem Zeichnen wieder zurücksetzen (damit die Tier-Mods ungestört weiterrechnen)
  HOOK.render.push(dyn=>{for(const[ob,dx,dz,dy,dyaw]of applied){ob.x-=dx;ob.z-=dz;ob.y-=dy;ob.yaw-=dyaw;}applied=[];drawZoo(dyn);});
  addEventListener('keydown',e=>{if(e.code==='KeyT'&&!e.repeat&&G.state==='play')show();});

  /* ---------- Mini-Zombies und Gehege ---------- */
  let pen=null;const minis=[]; // Laufzustand
  HOOK.solids.push((add,w)=>{pen=null;if(w>=6&&!(G.WORLDS[w]&&G.WORLDS[w].main))return;const R=CFG.pen/2;
    const ok=(x,z)=>{if(!G.inLager(x-R-1,z-R-1)||!G.inLager(x+R+1,z+R+1)||x+R>(G.LX||28)-1)return false;if(G.onPath&&G.onPath(x,z,R+.4))return false;for(const s of G.solids){if(s.dead||s.top<.3)continue;if(x+R+.6>s.x0&&x-R-.6<s.x1&&z+R+.6>s.z0&&z-R-.6<s.z1)return false;}
      for(let i=-R;i<=R;i+=1)for(let j=-R;j<=R;j+=1)if(G.tileAt(x+i,z+j)==='W')return false;return Math.hypot(x-G.LAGER_SPAWN.x,z-G.LAGER_SPAWN.z)>R+2.5;};
    for(const c of G.W.bigLager?[[34,76.4],[30.6,76.4]]:[[13,75],[13,76]])if(!pen&&ok(c[0],c[1]))pen={x:c[0],z:c[1]};   // großes Lager: Gehege auf der neuen Fläche unten rechts (Vorschlag)
    for(let x=4;x<25&&!pen;x+=1)for(let z=55;z<82&&!pen;z+=1)if(ok(x,z))pen={x,z};
    if(pen)syncMinis();});
  const IT={id:'zoo',x:-999,z:-999,r:CFG.pen/2+1.2,txt:'Rechtsklick: Zoo ansehen',tt:'Antippen: Zoo ansehen',use(){G.openInv('zoo');}};
  HOOK.interact.push(()=>{if(pen&&data().minis.length){IT.x=pen.x;IT.z=pen.z;}else IT.x=IT.z=-999;return[IT];});
  function syncMinis(){const L=data().minis;minis.length=0;if(!pen)return;
    L.forEach((m,i)=>minis.push({i,x:pen.x+G.rnd(-1.5,1.5),z:pen.z+G.rnd(-1.5,1.5),yaw:Math.random()*6.28,tx:pen.x,tz:pen.z,wait:Math.random()*3,walk:0,trickT:3+Math.random()*6}));}
  function updateMinis(dt){if(!pen)return;const L=data().minis,R=CFG.pen/2-.6;
    for(const m of minis){const key='mini:'+m.i;
      if(acts[key])continue;
      m.trickT-=dt;if(m.trickT<=0){m.trickT=6+Math.random()*8;if(Math.hypot(P.x-pen.x,P.z-pen.z)<25&&perform(key))continue;}
      if(m.wait>0){m.wait-=dt;continue;}
      const dx=m.tx-m.x,dz=m.tz-m.z,l=Math.hypot(dx,dz);
      if(l<.15){m.tx=pen.x+G.rnd(-R,R);m.tz=pen.z+G.rnd(-R,R);m.wait=1+Math.random()*3;continue;}
      const sp=1.1*dt;m.x+=dx/l*Math.min(sp,l);m.z+=dz/l*Math.min(sp,l);m.yaw=Math.atan2(dx,dz);m.walk+=dt*8;}
  }
  function drawZoo(dyn){
    if(!pen||Math.abs(P.x-pen.x)>70||Math.abs(P.z-pen.z)>70)return;
    const R=CFG.pen/2,wood=[.55,.38,.2],I=M.tr(0,0,0);
    for(let i=-R;i<=R+.01;i+=1){for(const[x,z]of[[pen.x+i,pen.z-R],[pen.x+i,pen.z+R],[pen.x-R,pen.z+i],[pen.x+R,pen.z+i]])dyn.box(I,x-.07,0,z-.07,x+.07,.8,z+.07,wood);}
    dyn.box(I,pen.x-R,.55,pen.z-R-.03,pen.x+R,.65,pen.z-R+.03,wood);dyn.box(I,pen.x-R,.55,pen.z+R-.03,pen.x+R,.65,pen.z+R+.03,wood);
    dyn.box(I,pen.x-R-.03,.55,pen.z-R,pen.x-R+.03,.65,pen.z+R,wood);dyn.box(I,pen.x+R-.03,.55,pen.z-R,pen.x+R+.03,.65,pen.z+R,wood);
    const L=data().minis;
    for(const m of minis){const md=L[m.i];if(!md)continue;const col=G.ZCOLS[md.t]||G.ZCOLS.N;if(!col)continue;
      const a=acts['mini:'+m.i],o=a?a.tr.f(a.t):{},sw=a?0:Math.sin(m.walk)*.5,arm=a?-2.6+Math.sin(a.t*10)*.3:-1.4;
      G.biped(dyn,m.x+(o.ox||0),o.dy||0,m.z+(o.oz||0),m.yaw+(o.dyaw||0),.42,col,sw,arm,arm+.08,G.ZFACES[md.t]);}
  }
  HOOK.kill.push((z,reward)=>{
    if(!reward||!z||!z.t||z.horde||z.dg||(z.home&&z.home.free)||((z.t.size||1)>=1.3))return;
    if(G.S.world>=6&&!G.W.main)return;if(!G.ZCOLS[z.t.k])return;
    if(Math.random()<CFG.miniChance)G.dropItem(z.x,z.z,{k:'minizombie',t:z.t.k});
  });
  HOOK.takeItem.push(it=>{if(it.k!=='minizombie')return undefined;const d=data();
    if(d.minis.length>=CFG.maxMini){G.addCoins(100);G.toast('Dein Zoo ist voll. Der kleine Zombie läuft weg und lässt 100 Münzen da.');return true;}
    const nm=(G.ZT[it.t]&&G.ZT[it.t].name)||'Zombie';d.minis.push({t:it.t,name:'Mini-'+nm.split(/[ -]/)[0]});d.caught++;syncMinis();
    G.SND.quest&&G.SND.quest();G.banner('Mini-Zombie!');G.toast('Ein zahmer Mini-Zombie! Er wohnt jetzt im Gehege im Lager. Füttere ihn im Inventar unter „Zoo“, dann lernt er Tricks.');
    try{G.shared.album&&G.shared.album.give('zoo_first');}catch(e){}
    return true;});
  HOOK.dropDraw.push((d,dyn)=>{if(d.it.k!=='minizombie')return false;const col=G.ZCOLS[d.it.t]||G.ZCOLS.N;
    G.biped(dyn,d.x,Math.abs(Math.sin(G.time*4))*.2,d.z,G.time*1.5,.4,col,0,-2.6,-2.5,G.ZFACES[d.it.t]);return true;});
  if(G.shared.album)G.shared.album.def('zoo_first','Erster Mini-Zombie','#7cb342',false,'Besonderes');

  /* ---------- Reiter ---------- */
  function line(key,label,col,extra){const k=known(key),n=nextNeed(key),d=data();
    const txt=(k.length?'Kann: '+k.map(t=>t.name).join(', '):'Kann noch keinen Trick')+' · '+(n?'Noch '+n.left+' Mal füttern bis „'+n.trick.name+'“':'Kann alle Tricks!')+' · heute '+(d.day===today()?(d.today[key]||0):0)+'/'+CFG.perDay;
    return G.row(k.length>0,G.swt(col),G.esc(label),txt,G.act('Füttern','zoo:feed:'+key)+(extra||''));}
  G.invTab({id:'zoo',label:'Zoo',render(){
    const d=data();let h=G.grp('Tricks (Taste T: dein Tier zeigt einen Trick)');
    const p=petKey();
    if(G.shared.pets&&G.shared.pets.dog)h+=line('dog','Hund','#c98a3a');
    const c=G.shared.companions&&G.shared.companions.active;if(c){const K=G.shared.companions.KINDS,kd=Array.isArray(K)?K.find(x=>x.id===c.k):null,nm=(kd&&kd.name)||'Begleiter';h+=line('comp:'+c.id,nm+' (Begleiter)','#8e6bd8');}
    if(p)h+=G.row(false,'','Vorführen',p.label+' zeigt einen Trick.',G.act('Trick!','zoo:show'));
    else h+=G.row(false,'','Noch kein Tier','Einen Hund gibt es im Shop unter „Tiere“.','');
    h+=G.grp('Zombie-Zoo ('+d.minis.length+' von '+CFG.maxMini+')');
    if(!d.minis.length)h+=G.row(false,'','Noch leer','Manchmal bleibt nach einem Sieg ein kleiner, zahmer Zombie zurück. Heb ihn auf!','');
    d.minis.forEach((m,i)=>{const col=G.ZCOLS[m.t],hx=col&&Array.isArray(col.body)?'#'+col.body.map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join(''):'#6a9a4a';h+=line('mini:'+i,m.name,hx,G.act('Freilassen','zoo:free:'+i));});
    return h;}});
  HOOK.shopAct.push((k,a)=>{if(k!=='zoo')return false;const d=data();
    if(a[1]==='feed'){const key=a.slice(2).join(':');const lb=key==='dog'?'Dein Hund':key.startsWith('comp:')?'Dein Begleiter':((d.minis[+key.split(':')[1]]||{}).name||'Der Mini-Zombie');feed(key,lb);}
    else if(a[1]==='show'){G.setState('play');show();}
    else if(a[1]==='free'){const i=+a[2];if(d.minis[i]){const m=d.minis.splice(i,1)[0];
      const fed={};for(const kk in d.fed){if(!kk.startsWith('mini:'))fed[kk]=d.fed[kk];else{const j=+kk.split(':')[1];if(j<i)fed[kk]=d.fed[kk];else if(j>i)fed['mini:'+(j-1)]=d.fed[kk];}}d.fed=fed;
      syncMinis();G.toast(m.name+' winkt zum Abschied und läuft davon.');}}
    return true;});
  if(G.achDef){G.achDef('zoo_trick','Dompteur','Bring einem Tier seinen ersten Trick bei',()=>Object.keys(data().fed).some(k=>known(k).length>0),1);
    G.achDef('zoo_all','Zirkusdirektor','Ein Tier kann alle 5 Tricks',()=>Object.keys(data().fed).some(k=>known(k).length>=5),3);
    G.achDef('zoo_mini','Zoowärter','Fang deinen ersten Mini-Zombie',()=>data().caught>0,1);}
  G.shared.zoo={CFG,TRICKS,data,feed,known,show,perform,get pen(){return pen;},get minis(){return minis;},giveMini(t){return HOOK.takeItem.length&&G.shared.zoo._take({k:'minizombie',t:t||'N'});},
    _take(it){for(const f of HOOK.takeItem){const r=f(it);if(r!==undefined)return r;}return false;}};
});
