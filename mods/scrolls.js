/* Schriftrollen für XP, Beute und Gold. Zombies lassen sie selten fallen.
   Zwei gleiche Rollen werden zu einer Rolle der nächsten Stufe, ihr Wert verdreifacht sich. Jede Rolle wirkt nur kurz. */
MVZ.mod('scrolls',function(G){
  'use strict';
  const {HOOK,MOD,M}=G;
  const KINDS=[
    {id:'xp',name:'XP-Schriftrolle',what:'XP',col:'#7bd3ff',rgb:[.48,.83,1]},
    {id:'loot',name:'Beute-Schriftrolle',what:'Chance auf Gegenstände',col:'#5fd06a',rgb:[.37,.82,.42]},
    {id:'gold',name:'Gold-Schriftrolle',what:'Münzen',col:'#f4c430',rgb:[.96,.77,.19]}];
  const BASE=.5,TIME=60,CHANCE=.02;          // Vorschlag: Stufe 1 bringt +50 % für 60 Sekunden, 2 % Chance pro besiegtem Zombie
  const kind=id=>KINDS.find(k=>k.id===id);
  const value=t=>BASE*Math.pow(3,t-1);
  const pct=t=>'+'+G.fmt(Math.round(value(t)*100))+' %';
  function data(){const d=G.data('scrolls',{have:{},act:{},seen:false});for(const k of KINDS)if(!Array.isArray(d.have[k.id]))d.have[k.id]=[];return d;}
  const count=(id,t)=>data().have[id][t-1]||0;
  function add(id,t,n){const h=data().have[id];h[t-1]=Math.max(0,(h[t-1]||0)+n);}

  /* fallen lassen, aufheben, am Boden zeichnen */
  HOOK.kill.push((z,reward)=>{
    if(!reward||Math.random()>=CHANCE*G.luck())return;
    G.dropItem(z.x,z.z,{k:'scroll',kind:KINDS[Math.floor(Math.random()*KINDS.length)].id});});
  HOOK.takeItem.push((it,x,z)=>{
    if(it.k!=='scroll')return undefined;
    const k=kind(it.kind)||KINDS[0],d=data();add(k.id,it.tier||1,1);
    G.floatText(x,1.2,z,'+1 '+k.name,'gain');G.SND.coin();
    if(!d.seen){d.seen=true;G.toast('Schriftrolle gefunden! Du benutzt sie im Inventar unter „Schriftrollen“.');}
    return true;});
  HOOK.dropDraw.push((d,dyn,dynT)=>{
    if(d.it.k!=='scroll')return false;
    const k=kind(d.it.kind)||KINDS[0],m=M.mul(M.tr(d.x,.45+.07*Math.sin(G.time*3+d.x),d.z),M.ry(G.time*1.4));
    dyn.box(m,-.26,-.09,-.09,.26,.09,.09,[.95,.9,.74]);dyn.box(m,-.3,-.11,-.11,-.24,.11,.11,[.72,.55,.3]);dyn.box(m,.24,-.11,-.11,.3,.11,.11,[.72,.55,.3]);
    dyn.box(m,-.05,-.1,-.1,.05,.1,.1,k.rgb);
    dynT.box(null,d.x-.07,.8,d.z-.07,d.x+.07,16,d.z+.07,k.rgb,.38);
    return true;});

  /* Wirkung */
  HOOK.update.push(dt=>{
    const d=data();
    for(const k of KINDS){const a=d.act[k.id];if(!a)continue;
      a.left-=dt;
      if(a.left<=0){delete d.act[k.id];G.toast('Die '+k.name+' wirkt nicht mehr.');continue;}
      const f=1+value(a.t);
      if(k.id==='xp')MOD.xp*=f;else if(k.id==='gold')MOD.coins*=f;else if(MOD.drop!==undefined)MOD.drop*=f;}
  });
  HOOK.hud.push(st=>{const d=data();for(const k of KINDS){const a=d.act[k.id];if(a)st.push(k.name.replace('-Schriftrolle','')+' '+pct(a.t)+' · '+Math.ceil(a.left)+' s');}});

  function use(id,t){
    const d=data(),k=kind(id);if(!k||count(id,t)<1)return false;
    const a=d.act[id];add(id,t,-1);
    if(a&&a.t===t){a.left+=TIME;G.toast(k.name+' verlängert: '+pct(t)+' '+k.what+' für noch '+Math.ceil(a.left)+' Sekunden.');}
    else{d.act[id]={t,left:TIME};G.toast(k.name+': '+pct(t)+' '+k.what+' für '+TIME+' Sekunden.');}
    G.SND.quest();return true;}
  function combine(id,t){if(count(id,t)<2)return false;add(id,t,-2);add(id,t+1,1);return true;}
  function combineAll(id){const h=data().have[id];let any=false;
    for(let i=0;i<h.length;i++){const p=Math.floor((h[i]||0)/2);if(p){h[i]-=p*2;h[i+1]=(h[i+1]||0)+p;any=true;}}
    return any;}

  /* Inventar */
  G.invTab({id:'scrolls',label:'Schriftrollen',render(){
    const d=data();
    let h=G.grp('Eine Schriftrolle wirkt '+TIME+' Sekunden. Zwei gleiche Rollen kannst du zu einer Rolle der nächsten Stufe kombinieren. Die ist dann dreimal so viel wert.'),total=0;
    for(const k of KINDS){
      const hv=d.have[k.id],a=d.act[k.id];let rows='',pairs=false;
      for(let i=hv.length-1;i>=0;i--){const n=hv[i]||0;if(!n)continue;const t=i+1;total+=n;if(n>=2)pairs=true;
        rows+=G.row(false,G.swt(k.col),k.name+' Stufe '+t+' · '+n+' Stück',pct(t)+' '+k.what+' für '+TIME+' Sekunden'+(t>1?' · aus '+Math.pow(2,i)+' Rollen':''),
          '<span class="acts">'+G.act(a?(a.t===t?'Verlängern':'Ersetzen'):'Benutzen','scr:use:'+k.id+':'+t)+G.act('Kombinieren','scr:mix:'+k.id+':'+t,n<2)+'</span>');}
      if(!rows&&!a)continue;
      h+=G.grp(k.name+'n'+(a?' · wirkt gerade: '+pct(a.t)+' '+k.what+', noch '+Math.ceil(a.left)+' Sekunden':''));
      h+=rows;
      if(pairs)h+=G.row(false,'','Alle '+k.name+'n kombinieren','macht aus je zwei gleichen Rollen eine stärkere, so oft es geht',G.act('Alle kombinieren','scr:all:'+k.id));}
    if(!total)h+=G.row(false,'','Du hast noch keine Schriftrollen.','Zombies lassen sie selten fallen: für XP, für Beute und für Gold. An der Werkbank stellst du sie auch selbst her, zum Beispiel aus Pergament und einem Edelstein.','');
    return h;}});
  HOOK.shopAct.push((k,a)=>{
    if(k!=='scr')return false;
    const id=a[2],t=+a[3]||1;
    if(a[1]==='use')use(id,t);
    else if(a[1]==='mix'){if(combine(id,t)){G.SND.buy();const kk=kind(id);G.toast('Neu: '+kk.name+' Stufe '+(t+1)+' mit '+pct(t+1)+' '+kk.what+'.');}}
    else if(a[1]==='all'){if(combineAll(id))G.SND.buy();}
    return true;});

  G.shared.scrolls={KINDS,BASE,TIME,CHANCE,value,data,add,use,combine,combineAll};
});
