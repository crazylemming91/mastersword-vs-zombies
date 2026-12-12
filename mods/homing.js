/* Verfolgungspfeile (Idee des Erfinders): Sie suchen sich selbst den nächsten Zombie vor dir und fliegen ihm hinterher.
   Man kann sie nicht kaufen. Man stellt sie an der Werkbank im Lager her (mods/mining.js), aus Kristall, Golderz und Federn.
   Federn lassen Zombies manchmal fallen. Ist „benutzen“ an, verschießt der Bogen zuerst Verfolgungspfeile.
   Alle Zahlen sind Vorschläge. Für Tests: G.shared.homing */
MVZ.mod('homing',function(G){
  'use strict';
  const {HOOK}=G;
  const CFG={n:10,max:300,mul:1.15,home:7,lv:20,feather:.03,cost:{kristall:2,golderz:1,feder:3},col:'#c58bff'};   // Vorschlag
  G.matDef('feder','Spürfeder','#c58bff','Fällt manchmal von Zombies. Für Verfolgungspfeile an der Werkbank');
  const data=()=>G.data('homing',{n:0,on:true,made:0});
  const count=()=>data().n|0;
  const active=()=>{const d=data();return d.on!==false&&d.n>0;};
  G.ARROW_X.count=count;
  G.ARROW_X.pick=()=>active()?{mul:CFG.mul,col:CFG.col,home:CFG.home,use(){const d=data();d.n=Math.max(0,d.n-1);}}:null;
  const reset=()=>{try{G.resetSig();}catch(e){}};
  function add(n){const d=data();d.n=Math.min(CFG.max,(d.n|0)+n);reset();return d.n;}
  /* Federn von Zombies (erst ab Level CFG.lv, damit Anfänger nicht überfüllt werden) */
  HOOK.kill.push((z,reward)=>{if(!reward||G.S.level<CFG.lv)return;if(Math.random()<CFG.feather)G.dropItem(z.x,z.z,{k:'feder'});});
  HOOK.takeItem.push((it,x,z)=>{if(it.k!=='feder')return undefined;G.mat('feder',1);G.floatText(x,1.2,z,'+1 Spürfeder','gain');G.SND.coin();
    if(!data().tipF){data().tipF=1;G.toast('Eine Spürfeder! An der Werkbank im Lager machst du daraus Verfolgungspfeile.');}return true;});
  HOOK.dropDraw.push((d,dyn)=>{if(!d.it||d.it.k!=='feder')return false;const b=G.M.mul(G.M.tr(d.x,(d.gy||0)+.35+.06*Math.sin(G.time*3),d.z),G.M.mul(G.M.ry(G.time*1.5),G.M.rz(.5)));
    dyn.box(b,-.015,-.3,-.015,.015,.3,.015,[.9,.85,1]);dyn.box(b,-.1,-.2,-.01,.1,.25,.01,G.hex(CFG.col));return true;});
  /* Rezept an der Werkbank */
  const MN=G.shared.mining;
  if(MN&&MN.RECIPES)MN.RECIPES.push({id:'homing',col:CFG.col,name:()=>CFG.n+' Verfolgungspfeile',txt:'Fliegen von selbst zum Zombie',cost:CFG.cost,
    room:()=>Math.floor((CFG.max-count())/CFG.n),full:'Mehr als '+CFG.max+' Verfolgungspfeile kannst du nicht tragen.',
    make(n){add(CFG.n*n);const d=data();d.made=(d.made|0)+CFG.n*n;return'+'+CFG.n*n+' Verfolgungspfeile. Sie fliegen von selbst zum nächsten Zombie vor dir.';}});
  /* An und aus unter Tasche · Sachen */
  const row=()=>{const d=data();return G.grp('Verfolgungspfeile')+G.row(active(),G.swt(CFG.col),'Verfolgungspfeile: '+count()+(d.on===false?' · aus':' · werden zuerst verschossen'),
    'Herstellen an der Werkbank im Lager: '+CFG.cost.kristall+' Kristall, '+CFG.cost.golderz+' Golderz, '+CFG.cost.feder+' Spürfedern für '+CFG.n+' Stück. Federn fallen von Zombies.',
    G.act(d.on===false?'Benutzen':'Nicht benutzen','homing:toggle'));};
  if(G.tabExt)G.tabExt('istuff',row);
  HOOK.shopAct.push(k=>{if(k!=='homing')return false;const d=data();d.on=d.on===false;reset();G.toast(d.on?'Der Bogen nimmt jetzt zuerst Verfolgungspfeile.':'Verfolgungspfeile sind aus. Du sparst sie auf.');return true;});
  if(G.achDef)G.achDef('hm_first','Spürnase','Stelle deine ersten Verfolgungspfeile her',()=>(data().made|0)>0,1);
  G.shared.homing={CFG,data,count,add,active};
});
