/* Kochbuch (Inventar, Reiter „Küche“, unten): Jede Welt hat eine eigene Zutat. Sie wächst als kleine Pflanze auf der Karte
   und manchmal lassen Zombies sie fallen. Im Haus am Herd kochst du daraus Gerichte. Jedes Gericht heilt, gibt Ausdauer
   und einen kurzen Bonus. Ein Rezept steht im Buch, sobald du seine Welt-Zutat einmal gefunden hast.
   Namen, Rezepte und Zahlen sind Vorschläge. Für Tests und andere Mods: G.shared.cookbook */
MVZ.mod('cookbook',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const CFG={dropChance:.04,plants:3,plantMax:6};
  // Zutat je Hauptwelt (in der Reihenfolge der Welten)
  const ING=[
    {id:'z_kraut',name:'Wiesenkraut',col:'#6fbf4a'},{id:'z_pilz',name:'Waldpilz',col:'#b07a4a'},{id:'z_honig',name:'Honigwabe',col:'#f2b632'},
    {id:'z_pfeffer',name:'Feuerpfeffer',col:'#e5532d'},{id:'z_nebel',name:'Nebelbeere',col:'#7f6bd1'},{id:'z_drache',name:'Drachenfrucht',col:'#e04a8a'},
    {id:'z_minze',name:'Frostminze',col:'#8fe3ff'},{id:'z_moor',name:'Moorknolle',col:'#6b7a3a'},{id:'z_kirsche',name:'Schlosskirsche',col:'#b3261e'}];
  ING.forEach((g,i)=>G.matDef(g.id,g.name,g.col,'Zutat für das Kochbuch (Welt '+(i+1)+')'));
  // Gerichte: need = {mat:anzahl}, buff = was es für eine Weile macht
  const DISH=[
    {id:'g_suppe',name:'Kräutersuppe',w:0,need:{z_kraut:2,mehl:1},heal:150,t:120,buff:'regen',txt:'Heilung doppelt so schnell',col:'#6fbf4a'},
    {id:'g_pfanne',name:'Pilzpfanne',w:1,need:{z_pilz:2,fleisch:1},heal:250,t:120,buff:'dmg',txt:'20 % mehr Schaden',col:'#b07a4a'},
    {id:'g_honig',name:'Honigbrot',w:2,need:{z_honig:1,mehl:1},heal:200,t:120,buff:'stam',txt:'Ausdauer lädt doppelt so schnell',col:'#f2b632'},
    {id:'g_chili',name:'Feuer-Chili',w:3,need:{z_pfeffer:2,fleisch:1},heal:300,t:90,buff:'dmg2',txt:'30 % mehr Schaden',col:'#e5532d'},
    {id:'g_kuchen',name:'Nebelbeeren-Kuchen',w:4,need:{z_nebel:2,mehl:1},heal:300,t:180,buff:'xp',txt:'25 % mehr XP',col:'#7f6bd1'},
    {id:'g_saft',name:'Drachenfrucht-Saft',w:5,need:{z_drache:2},heal:200,t:120,buff:'speed',txt:'20 % schneller laufen',col:'#e04a8a'},
    {id:'g_tee',name:'Frostminz-Tee',w:6,need:{z_minze:2},heal:250,t:150,buff:'armor',txt:'15 % weniger Schaden von Zombies, hält warm',col:'#8fe3ff'},
    {id:'g_eintopf',name:'Moorknollen-Eintopf',w:7,need:{z_moor:2,fleisch:1},heal:400,t:180,buff:'coins',txt:'30 % mehr Münzen',col:'#6b7a3a'},
    {id:'g_torte',name:'Schlosskirschen-Torte',w:8,need:{z_kirsche:2,mehl:1,z_honig:1},heal:600,t:180,buff:'all',txt:'10 % mehr Schaden, XP und Münzen',col:'#b3261e'},
    // Neu 2.12. (Vorschlag): Werte in Prozent, damit sie in jedem Level gleich gut sind. now = sofort, over = über Zeit (heilt auch im Kampf)
    {id:'g_kraft',name:'Kraftbrei',w:0,need:{z_kraut:1,mehl:1},heal:0,now:{hp:.35,st:1},t:0,buff:'',txt:'sofort 35 % Leben und volle Ausdauer',col:'#d9c36a'},
    {id:'g_bruehe',name:'Heilbrühe',w:1,need:{z_pilz:1,z_kraut:1,fleisch:1},heal:0,over:{hp:.6,st:0},t:30,buff:'hotHp',txt:'60 % Leben über 30 Sekunden, auch mitten im Kampf',col:'#c98a5a'},
    {id:'g_riegel',name:'Honig-Riegel',w:2,need:{z_honig:1,mehl:1},heal:0,over:{hp:.3,st:3},t:45,buff:'hotAll',txt:'30 % Leben und dreimal volle Ausdauer über 45 Sekunden',col:'#e0a040'}];
  const data=()=>G.data('cookbook',{found:{},cooked:{},buffs:{},eaten:0});
  const mainList=()=>{const out=[];G.WORLDS.forEach((w,i)=>{if(w&&(i<6||w.main))out.push(i);});return out;};
  const ordOf=w=>mainList().indexOf(w);
  /* Gerichte als echtes Essen (kommt in die Slots) */
  const icons={};
  function icon(d){if(icons[d.id])return icons[d.id];const c=document.createElement('canvas');c.width=c.height=32;const x=c.getContext('2d');
    x.fillStyle='#e8e2d6';x.beginPath();x.ellipse(16,20,13,8,0,0,Math.PI*2);x.fill();x.fillStyle=d.col;x.beginPath();x.ellipse(16,18,10,5,0,0,Math.PI*2);x.fill();
    x.fillStyle='rgba(255,255,255,.55)';x.fillRect(11,15,3,2);x.fillStyle='#8a8478';x.fillRect(4,22,24,2);return icons[d.id]=c.toDataURL();}
  for(const d of DISH)G.FOODS[d.id]={name:d.name,heal:d.heal,extra:0,price:0,max:20,found:true,icon:()=>icon(d),desc:(d.now||d.over)?d.txt:undefined};
  if(G.BAL)for(const d of DISH)G.BAL.stam[d.id]=Math.round(d.heal*.6);
  HOOK.eat.push(id=>{const d=DISH.find(x=>x.id===id);if(!d)return;const b=data();b.eaten++;
    if(d.now){const mx=G.maxHp(),sm=G.stamMax();G.S.hp=Math.min(mx,G.S.hp+mx*d.now.hp);P.stam=Math.min(sm,P.stam+sm*d.now.st);G.toast(d.name+': '+d.txt+'.');return;}
    b.buffs[d.buff]=d.t;
    G.toast(d.name+': '+d.txt+(d.over?'':' für '+(d.t>=120?Math.round(d.t/60)+' Minuten':d.t+' Sekunden'))+'.');});
  const OVER={};for(const d of DISH)if(d.over)OVER[d.buff]=d;
  HOOK.update.push(dt=>{const b=data().buffs;for(const k in b){
      if(k==='regen')MOD.regen*=2;else if(k==='dmg')MOD.pDmg*=1.2;else if(k==='dmg2')MOD.pDmg*=1.3;else if(k==='xp')MOD.xp*=1.25;else if(k==='speed')MOD.pSpeed*=1.2;
      else if(k==='armor')MOD.zDmg*=.85;else if(k==='coins')MOD.coins*=1.3;else if(k==='all'){MOD.pDmg*=1.1;MOD.xp*=1.1;MOD.coins*=1.1;}
      else if(OVER[k]){const o=OVER[k];if(G.state==='play'&&G.S.hp>0){const mx=G.maxHp(),sm=G.stamMax();
          if(o.over.hp&&G.S.hp<mx)G.S.hp=Math.min(mx,G.S.hp+mx*o.over.hp/o.t*dt);if(o.over.st&&P.stam<sm)P.stam=Math.min(sm,P.stam+sm*o.over.st/o.t*dt);}}
      else if(k==='stam'){const sm=G.stamMax();if(P.stam<sm)P.stam=Math.min(sm,P.stam+Math.max(15,sm*.08)*dt);}
      if(G.state==='play'){b[k]-=dt;if(b[k]<=0)delete b[k];}}});
  HOOK.hud.push(st=>{const b=data().buffs;for(const k in b){const d=DISH.find(x=>x.buff===k);if(d)st.push(d.name+' '+Math.ceil(b[k])+' s');}});

  /* ---------- Zutaten finden ---------- */
  function freeSpot(){for(let i=0;i<40;i++){const x=G.rnd(3,G.WX-3),z=G.rnd(3,G.WZ-3);if(G.inLager(x,z)||G.tileAt(x,z)==='W')continue;
      let bad=false;for(const s of G.solids){if(s.dead||s.top<.3)continue;if(x>s.x0-.8&&x<s.x1+.8&&z>s.z0-.8&&z<s.z1+.8){bad=true;break;}}if(!bad)return[x,z];}return null;}
  HOOK.world.push(i=>{const o=ordOf(typeof i==='number'?i:G.S.world);if(o<0||!ING[o])return;
    setTimeout(()=>{if(ordOf(G.S.world)!==o)return;const have=G.drops.filter(d=>d.it&&d.it.k==='zutat').length;
      for(let n=have;n<CFG.plants;n++){const p=freeSpot();if(p)G.dropItem(p[0],p[1],{k:'zutat',id:ING[o].id,plant:true});}},50);});
  HOOK.kill.push((z,reward)=>{if(!reward)return;const o=ordOf(G.S.world);if(o<0||!ING[o])return;if(Math.random()<CFG.dropChance)G.dropItem(z.x,z.z,{k:'zutat',id:ING[o].id});});
  HOOK.takeItem.push((it,x,z)=>{if(it.k!=='zutat')return undefined;const g=ING.find(q=>q.id===it.id);if(!g)return true;
    G.mat(g.id,1);G.floatText(x,1.2,z,'+1 '+g.name,'gain');G.SND.coin();const d=data();
    if(!d.found[g.id]){d.found[g.id]=1;const r=DISH.find(q=>q.need[g.id]);G.toast('Neue Zutat: '+g.name+'! '+(r?'Im Kochbuch steht jetzt „'+r.name+'“.':''));}
    return true;});
  HOOK.dropDraw.push((d,dyn)=>{if(!d.it||d.it.k!=='zutat')return false;const g=ING.find(q=>q.id===d.it.id);if(!g)return true;
    const c=G.hex(g.col),b=M.mul(M.tr(d.x,d.gy||0,d.z),M.ry(G.time*(d.it.plant?.3:1.4)));
    dyn.box(b,-.03,0,-.03,.03,.35,.03,[.25,.55,.2]);dyn.box(b,-.18,.25,-.05,.0,.32,.05,[.3,.65,.25]);dyn.box(b,0,.3,-.05,.18,.37,.05,[.3,.65,.25]);
    dyn.box(b,-.12,.38+.04*Math.sin(G.time*3),-.12,.12,.6+.04*Math.sin(G.time*3),.12,c);return true;});

  /* ---------- Kochen ---------- */
  const has=r=>Object.entries(r.need).every(([k,n])=>G.matCount(k)>=n);
  function cook(id){const r=DISH.find(x=>x.id===id);if(!r)return false;
    const H=G.shared.house;if(H&&!H.inHouse()){G.toast('Kochen kannst du im Haus im Lager, am Herd.');G.SND.no();return false;}
    if(!has(r)){G.toast('Dir fehlen Zutaten für '+r.name+'.');G.SND.no();return false;}
    if(G.giveFood(r.id,1,true)<=0){G.toast('Kein Platz in deinen Slots. Iss erst etwas auf.');G.SND.no();return false;}
    for(const k in r.need)G.mat(k,-r.need[k]);const d=data();d.cooked[r.id]=(d.cooked[r.id]||0)+1;
    G.toast(r.name+' ist fertig und liegt in deinen Slots.');G.beep(520,.1,'triangle',.05);setTimeout(()=>G.beep(780,.14,'triangle',.05),100);return true;}
  const matName=k=>{const g=ING.find(q=>q.id===k);return g?g.name:k==='mehl'?'Mehl':k==='fleisch'?'Fleisch':k;};
  function renderBook(){
    const d=data(),inH=!G.shared.house||G.shared.house.inHouse();let h='';
    h+=G.grp('Kochbuch: Rezepte ('+DISH.filter(r=>d.found[ING[r.w].id]).length+' von '+DISH.length+')');
    for(const r of DISH){const g=ING[r.w];
      if(!d.found[g.id]){h+=G.row(false,G.swt('#3a3a3a'),'???','Finde zuerst die Zutat aus Welt '+(r.w+1)+'.','');continue;}
      const need=Object.entries(r.need).map(([k,n])=>n+' '+matName(k)+' ('+G.matCount(k)+')').join(', ');
      h+=G.row(has(r),G.ic(icon(r)),G.esc(r.name),'Braucht: '+need+((r.now||r.over)?' · '+r.txt:' · heilt '+r.heal+' ♥ · '+r.txt+' für '+r.t+' s')+(d.cooked[r.id]?' · schon '+d.cooked[r.id]+' Mal gekocht':''),G.act('Kochen','cook:'+r.id,!inH||!has(r)));}
    h+=G.grp('Zutaten');
    ING.forEach((g,i)=>{h+=G.row(false,G.swt(d.found[g.id]?g.col:'#3a3a3a'),d.found[g.id]?g.name:'???','Wächst in Welt '+(i+1)+' und fällt manchmal von Zombies dort · du hast '+G.matCount(g.id),'');});
    return h;}
  if(!G.tabExt('kueche',renderBook))G.invTab({id:'kochbuch',label:'Kochbuch',render:renderBook});
  HOOK.shopAct.push((k,a)=>{if(k!=='cook')return false;cook(a[1]);return true;});
  if(G.achDef){G.achDef('ck_first','Hobbykoch','Koch dein erstes Gericht aus dem Kochbuch',()=>Object.keys(data().cooked).length>0,1);
    G.achDef('ck_all','Meisterkoch','Koch jedes Gericht aus dem Kochbuch einmal',()=>DISH.every(r=>data().cooked[r.id]),3);}
  G.shared.cookbook={ING,DISH,CFG,data,cook,has,buffs:()=>data().buffs,warm:()=>!!data().buffs.armor};
});
