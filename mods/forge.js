/* Verstärkungssteine: einer für Waffen, einer für Rüstung. Im Inventar unter „Verstärken“ kombiniert man Teil und Steine.
   Steine pro Stufe: 1, 2, 4, 8, 16 bis +5, danach 20, 25, 30, 40, 50. Bis +5 klappt ein Versuch zu 75 %, danach bis +10 nur noch zu 33 %.
   Geht er schief, zerbricht das Teil. Die Verstärkung der Waffe in der Hand vervielfacht den ganzen Schaden: +5 ist 5-fach, +10 ist 100-fach. Die Stufen selbst rechnet der Kern (G.enh, G.enhMul, G.elemRes). */
MVZ.mod('forge',function(G){
  'use strict';
  const {HOOK,MOD,M}=G;
  const CHANCE=.01;                           // Vorschlag: 1 % pro besiegtem Zombie, für jede Stein-Sorte einzeln
  const STONES={w:{id:'wstein',name:'Waffenstein',col:'#ff7a3c',rgb:[1,.48,.24]},a:{id:'rstein',name:'Rüstungsstein',col:'#4fc3f7',rgb:[.31,.76,.97]}};
  G.matDef('wstein','Waffenstein','#ff7a3c','Verstärkungsstein für Schwerter und Bögen');
  G.matDef('rstein','Rüstungsstein','#4fc3f7','Verstärkungsstein für Rüstungsteile');
  if(!G.enh){console.error('Erweiterung forge: Der Kern kennt noch keine Verstärkung.');return;}
  const MAX=G.ENH.MAX,SOFT=G.ENH.SOFT,RES=G.ENH.RES,chance=G.ENH.chance,pc=l=>Math.round(chance(l)*100)+' %';
  const api={rng:Math.random,CHANCE,STONES};
  let armed='',seen=false;

  /* fallen lassen, aufheben, am Boden zeichnen */
  HOOK.kill.push((z,reward)=>{
    if(!reward)return;
    const p=CHANCE*G.luck()*(MOD.drop||1);
    if(Math.random()<p)G.dropItem(z.x,z.z,{k:'stone',w:'w'});
    if(Math.random()<p)G.dropItem(z.x,z.z,{k:'stone',w:'a'});});
  HOOK.takeItem.push((it,x,z)=>{
    if(it.k!=='stone')return undefined;
    const s=STONES[it.w]||STONES.w;G.mat(s.id,1);
    G.floatText(x,1.2,z,'+1 '+s.name,'gain');G.SND.coin();
    if(!seen&&G.matCount('wstein')+G.matCount('rstein')<=1){seen=true;G.toast('Verstärkungsstein gefunden! Im Inventar unter „Verstärken“ machst du damit Waffen und Rüstung stärker.');}
    return true;});
  HOOK.dropDraw.push((d,dyn,dynT)=>{
    if(d.it.k!=='stone')return false;
    const s=STONES[d.it.w]||STONES.w,m=M.mul(M.mul(M.tr(d.x,.5+.08*Math.sin(G.time*3+d.z),d.z),M.ry(G.time*1.8)),M.rx(.78));
    dyn.box(m,-.15,-.15,-.15,.15,.15,.15,s.rgb);dyn.box(m,-.08,-.08,-.17,.08,.08,.17,[1,1,1]);
    dynT.box(null,d.x-.07,.85,d.z-.07,d.x+.07,16,d.z+.07,s.rgb,.4);
    return true;});

  /* Texte */
  const mulTxt=l=>(''+Math.round(G.enhMul(l)*10)/10).replace('.',',')+'-fach';
  const stoneTxt=n=>n+(n===1?' Stein':' Steine');
  function line(lvl,now,next,unit,extra){
    if(lvl>=MAX)return 'voll verstärkt · '+now+unit+' ('+mulTxt(lvl)+')'+(extra||'');
    return now+unit+' → '+next+unit+' ('+mulTxt(lvl+1)+')'+(extra||'');}
  function wline(l,base){const tot=m=>G.fmt(Math.round((G.strength()+base)*m));
    return l>=MAX?'voll verstärkt · ganzer Schaden '+mulTxt(l)+' ('+tot(G.enhMul(l))+')':'ganzer Schaden '+mulTxt(l)+' → '+mulTxt(l+1)+' ('+tot(G.enhMul(l))+' → '+tot(G.enhMul(l+1))+')';}
  function button(key,lvl,have,blocked){
    if(lvl>=MAX)return '<span class="pr">+'+MAX+'</span>';
    const need=G.enhNeed(lvl),miss=have<need;
    return '<span class="pr">'+stoneTxt(need)+' · '+pc(lvl)+'</span>'+G.act(blocked?blocked:miss?'Zu wenig Steine':armed===key?'Wirklich? Kann zerbrechen':'Verstärken auf +'+(lvl+1),'forge:'+key,!!blocked||miss);}

  G.invTab({id:'forge',label:'Verstärken',render(){
    const S=G.S,e=G.enh(),ws=G.matCount('wstein'),rs=G.matCount('rstein');
    let h=G.grp('Du hast '+ws+(ws===1?' Waffenstein':' Waffensteine')+' und '+rs+(rs===1?' Rüstungsstein':' Rüstungssteine')+'. Zombies lassen sie selten fallen.');
    h+=G.row(false,'','So geht es','Bis +'+SOFT+' klappt ein Versuch zu '+pc(0)+', danach bis +'+MAX+' nur noch zu '+pc(SOFT)+'. Geht er schief, zerbricht das Teil und die Steine sind weg. Eine Waffe mit +'+SOFT+' macht deinen ganzen Schaden '+mulTxt(SOFT)+', mit +'+MAX+' sogar '+mulTxt(MAX)+'.','');
    h+=G.grp('Schwerter · brauchen Waffensteine');
    S.ownS.slice().sort((a,b)=>b-a).forEach(i=>{const w=G.SWORDS[i],l=G.enhS(i),on=S.sword===i&&!S.disarmed,lost=S.sword===i&&S.disarmed;
      h+=G.row(on,G.ic(G.swordIcon(i)),w.name+(l?' +'+l:''),wline(l,w.dmg),button('s:'+i,l,ws,lost?'Liegt am Boden':''));});
    if(S.ownB.length){h+=G.grp('Bögen · brauchen Waffensteine');
      S.ownB.slice().sort((a,b)=>b-a).forEach(i=>{const b=G.BOWS[i],l=G.enhB(i);
        h+=G.row(S.bow===i,G.ic(G.bowIcon(i)),b.name+(l?' +'+l:''),wline(l,b.dmg),button('b:'+i,l,ws,''));});}
    h+=G.grp('Angezogene Rüstung · braucht Rüstungssteine · Elementarwiderstand '+G.elemRes()+' von 100');
    h+=G.row(false,'','Elementarwiderstand','Jede Stufe eines Rüstungsteils gibt '+RES+', zusammen höchstens 100. Ab 40 hältst du leichte Kälte und Hitze ohne passende Kleidung aus, ab 100 jedes Wetter.','');
    let any=false;
    for(let sl=0;sl<4;sl++){const t=S.armor[sl];if(!t)continue;any=true;const a=G.armorItem(t,sl),l=G.enhA(sl);
      h+=G.row(true,G.swt(a.col),a.name+(l?' +'+l:''),line(l,'+'+G.fmt(Math.round(a.hp*G.enhMul(l))),'+'+G.fmt(Math.round(a.hp*G.enhMul(l+1))),' ♥',l>=MAX?' · Elementarwiderstand '+l*RES:' · Elementarwiderstand '+l*RES+' → '+(l+1)*RES),button('a:'+sl,l,rs,''));}
    if(!any)h+=G.row(false,'','Du trägst keine Rüstung.','Zieh erst ein Rüstungsteil an.','');
    return h;}});

  function forge(type,i){
    const S=G.S,e=G.enh();
    let l,name,stone;
    if(type==='s'){if(!S.ownS.includes(i)||(S.sword===i&&S.disarmed))return null;l=G.enhS(i);name=G.SWORDS[i].name;stone='wstein';}
    else if(type==='b'){if(!S.ownB.includes(i))return null;l=G.enhB(i);name=G.BOWS[i].name;stone='wstein';}
    else if(type==='a'){if(!S.armor[i])return null;l=G.enhA(i);name=G.armorItem(S.armor[i],i).name;stone='rstein';}
    else return null;
    const need=G.enhNeed(l);
    if(l>=MAX||G.matCount(stone)<need)return null;
    G.mat(stone,-need);
    if(api.rng()<chance(l)){
      if(type==='s')e.s[i]=l+1;else if(type==='b')e.b[i]=l+1;
      else{const before=G.maxHp();e.a[i]=l+1;S.hp=Math.max(1,Math.min(G.maxHp(),S.hp+G.maxHp()-before));}
      G.banner('Geschafft!');G.toast(name+' ist jetzt +'+(l+1)+'.');G.SND.quest();
      return true;}
    /* zerbrochen */
    if(type==='s'){
      delete e.s[i];
      if(i===0)G.toast('Der Bambus ist zerbrochen. Zum Glück wächst gleich ein neuer nach.');
      else{S.ownS=S.ownS.filter(x=>x!==i);if(S.sword===i)S.sword=S.ownS.reduce((a,b)=>Math.max(a,b),0);G.toast(name+' ist zerbrochen.');}}
    else if(type==='b'){
      delete e.b[i];S.ownB=S.ownB.filter(x=>x!==i);
      if(S.bow===i){S.bow=S.ownB.length?S.ownB.reduce((a,b)=>Math.max(a,b),-1):-1;
        if(S.bow<0){const k=S.hot.indexOf('bow');if(k>=0){S.hot[k]=null;if(S.sel===k)S.sel=0;}}}
      G.toast(name+' ist zerbrochen.');}
    else{const before=G.maxHp();S.armor[i]=0;e.a[i]=0;S.hp=Math.max(1,Math.min(G.maxHp(),S.hp+G.maxHp()-before));G.toast(name+' ist zerbrochen.');}
    G.resetSig();G.banner('Zerbrochen!');G.noise(.35,.5,900);G.beep(180,.3,'sawtooth',.25,70);
    return false;}
  api.forge=forge;

  HOOK.shopAct.push((k,a)=>{
    if(k!=='forge')return false;
    const key=a[1]+':'+a[2];
    if(armed!==key){armed=key;return true;}      // erster Klick fragt nach, zweiter Klick versucht es
    armed='';forge(a[1],+a[2]);return true;});

  HOOK.update.push(()=>{armed='';});
  G.shared.forge=api;
});
