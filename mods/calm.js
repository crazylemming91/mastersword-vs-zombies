/* Schutz gegen Lachen und Betäubung (Idee des Erfinders, alle Zahlen Vorschlag):
   - Jedes Rüstungsteil ab +1 kürzt Lachen und Festhalten um 0,25 s, ab +5 um 0,5 s (alle 4 Teile: 1 s bzw. 2 s).
   - Ohrstöpsel von der Werkbank: beim nächsten Witz gehen sie von selbst rein und halbieren 60 s lang jedes Lachen.
   - Abschütteln: Wer beim Lachen auf „Schlag“ drückt, ist pro Druck 0,15 s früher frei.
   Für Tests: G.shared.calm */
MVZ.mod('calm',function(G){
  'use strict';
  const {HOOK,P}=G;
  const CFG={per1:.25,per5:.5,plugT:60,plugMul:.5,shake:.15,shakeGap:.08,min:.6,cost:{wolle:2,stein:2},n:2};
  const data=()=>G.data('calm',{plugs:0,auto:true,made:0});
  function armorCut(){let c=0;for(let s=0;s<4;s++){if(!G.S.armor[s])continue;const l=G.enhA?G.enhA(s):0;if(l>=5)c+=CFG.per5;else if(l>=1)c+=CFG.per1;}return c;}
  let plugLeft=0,prevL=0,prevR=0,lastShake=-9;
  function shorten(v,kind){
    let n=v-armorCut();
    if(kind==='laugh'){const d=data();if(plugLeft<=0&&d.auto!==false&&d.plugs>0){d.plugs--;plugLeft=CFG.plugT;G.toast('Ohrstöpsel rein! 60 Sekunden lang lachst du nur halb so lange.');}}
    if(plugLeft>0)n*=CFG.plugMul;
    return Math.max(Math.min(v,CFG.min),n);}
  HOOK.update.push(dt=>{
    if(plugLeft>0&&G.state==='play')plugLeft=Math.max(0,plugLeft-dt);
    if(P.laugh>0&&prevL<=0){const v=shorten(P.laugh,'laugh');P.laughImm=Math.max(0,P.laughImm-(P.laugh-v));P.laugh=v;}
    if(P.root>0&&prevR<=0)P.root=shorten(P.root,'root');
    prevL=P.laugh;prevR=P.root||0;});
  G.shake=()=>{if(G.time-lastShake<CFG.shakeGap)return;lastShake=G.time;P.laugh=Math.max(0,P.laugh-CFG.shake);P.laughImm=Math.max(0,P.laughImm-CFG.shake);
    if(P.laugh<=0)G.toast('Abgeschüttelt! Du kannst wieder kämpfen.');};
  HOOK.hud.push(st=>{if(plugLeft>0)st.push('Ohrstöpsel '+Math.ceil(plugLeft)+' s');if(P.laugh>0)st.push(G.touch?'Tippe „Schlag“ zum Abschütteln':'Klicke zum Abschütteln');});
  const MN=G.shared.mining;
  if(MN&&MN.RECIPES)MN.RECIPES.push({id:'plugs',col:'#f1efe6',name:()=>CFG.n+' Ohrstöpsel',txt:'Gegen Witze von Mannfreds',cost:CFG.cost,
    make(n){const d=data();d.plugs=(d.plugs|0)+CFG.n*n;d.made=(d.made|0)+CFG.n*n;return'+'+CFG.n*n+' Ohrstöpsel. Beim nächsten Witz gehen sie von selbst rein.';}});
  const row=()=>{const d=data(),c=armorCut();return G.grp('Schutz gegen Lachen')+
    G.row(c>0,G.swt('#8a5cf0'),'Rüstung: Lachen '+String(c).replace('.',',')+' s kürzer','Jedes Rüstungsteil ab +1 macht Lachen und Festhalten 0,25 s kürzer, ab +5 sogar 0,5 s.','')+
    G.row(d.plugs>0,G.swt('#f1efe6'),'Ohrstöpsel: '+d.plugs+(plugLeft>0?' · gerade drin ('+Math.ceil(plugLeft)+' s)':''),'Werkbank im Lager: 2 Wolle und 2 Stein für 2 Stück. Halbieren 60 s lang jedes Lachen.',G.act(d.auto!==false?'Nicht automatisch':'Automatisch','calm:auto'));};
  if(G.tabExt)G.tabExt('istuff',row);
  HOOK.shopAct.push(k=>{if(k!=='calm')return false;const d=data();d.auto=d.auto===false;G.toast(d.auto?'Ohrstöpsel gehen beim nächsten Witz von selbst rein.':'Ohrstöpsel bleiben in der Tasche.');return true;});
  G.shared.calm={CFG,data,armorCut,get plug(){return plugLeft;},set plug(v){plugLeft=+v||0;},shorten};
});
