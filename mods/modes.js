/* Spielmodi (Inventar, Reiter „Modi“). Alle Grenzen und Zahlen sind Vorschläge.
   - Zombie-Hardcore (ab Wiedergeburt 1): Zombies 1,5× Leben und Schaden, im Lager heilt nichts, doppelte Münzen und Beute.
     Ein Leben: Wer stirbt, für den ist Hardcore vorbei. Wer einen Boss im Hardcore besiegt, bekommt das Abzeichen dieser Welt.
   - Horden-Modus (ab Level 30): endlose Wellen vor dem Lager. Wer fällt, verliert nichts. Rekord = höchste Welle.
   - Zeitjagd (ab Level 20): Die Karte startet neu, die Uhr läuft, bis der Boss der Welt besiegt ist. Bestzeit pro Welt.
   - Nur Bambus (ab Level 10): nur die Startwaffe, kein Bogen. 1,5× XP und Münzen, Boss-Sieg gibt einen Glitzer-Sticker.
   Für Tests und andere Mods: G.shared.modes */
MVZ.mod('modes',function(G){
  'use strict';
  const {HOOK,MOD,P}=G;
  const CFG={hcLv:1,hordeLv:30,huntLv:20,bambusLv:10,
    hcHp:1.5,hcDmg:1.5,hcLoot:2,bambusMul:1.5,
    hordeR:[11,16],hordeBase:3,hordeAdd:2,hordeMax:24,hordeMul:.2,hordeBreak:4,huntMax:20*60};
  const data=()=>G.data('modes',{hc:false,hcBadge:{},hcRuns:0,bambus:false,prev:0,horde:0,hunt:{},bambusWins:{}});
  const stars=()=>((G.S.mods&&G.S.mods.progress)||{}).stars||0;
  const isBoss=z=>((z.t&&z.t.size)||1)>=1.5;
  const hiddenWorld=()=>G.S.world>=6&&!G.W.main;
  const wName=w=>(G.WORLDS[w]&&G.WORLDS[w].name)||('Welt '+(w+1));
  const fmtT=s=>{s=Math.max(0,Math.round(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
  const rec=(...a)=>{try{G.shared.records&&G.shared.records.add(...a);}catch(e){console.error(e);}};
  const sticker=id=>{try{G.shared.album&&G.shared.album.give(id);}catch(e){console.error(e);}};
  const err=e=>console.error('Mod-Fehler',e);

  /* ---------- Bedingungen ---------- */
  const NEED={
    hc:()=>stars()>=CFG.hcLv?'':'Ab der ersten Wiedergeburt',
    horde:()=>G.S.level>=CFG.hordeLv?'':'Ab Level '+CFG.hordeLv,
    hunt:()=>G.S.level>=CFG.huntLv?'':'Ab Level '+CFG.huntLv,
    bambus:()=>G.S.level>=CFG.bambusLv?'':'Ab Level '+CFG.bambusLv};

  /* ---------- Hardcore ---------- */
  function setHc(on){const d=data();
    if(on){if(NEED.hc())return G.toast(NEED.hc());if(!G.inLager(P.x,P.z)){G.SND.no();return G.toast('Hardcore startest du nur im Lager.');}
      d.hc=true;d.hcRuns++;G.banner('Zombie-Hardcore!');G.toast('Hardcore an: Zombies sind stärker, im Lager heilt nichts, aber es gibt doppelte Beute. Du hast nur ein Leben!');}
    else if(d.hc){d.hc=false;G.toast('Hardcore aus.');}
  }
  /* ---------- Nur Bambus ---------- */
  function setBambus(on){const d=data(),S=G.S;
    if(on){if(NEED.bambus())return G.toast(NEED.bambus());if(d.bambus)return;
      d.bambus=true;d.prev=S.disarmed?0:S.sword;if(!S.disarmed)S.sword=0;if(S.hot[S.sel]==='bow')S.sel=0;G.resetSig();
      G.toast('Nur Bambus: Du kämpfst nur mit dem Bambus. Dafür gibt es mehr XP und Münzen, und ein Boss-Sieg bringt einen Glitzer-Sticker.');}
    else if(d.bambus){d.bambus=false;if(!S.disarmed&&d.prev&&S.ownS.includes(d.prev))S.sword=d.prev;d.prev=0;G.resetSig();G.toast('Nur Bambus aus. Du hast dein Schwert wieder.');}
  }
  /* ---------- Horde ---------- */
  let H=null; // {wave,left,breakT,zs:[]}
  function freeSpot(x,z,m){if(x<1.5||z<1.5||x>G.WX-1.5||z>G.WZ-1.5)return false;
    for(const s of G.solids){if(s.dead||s.top<1)continue;if(x>s.x0-m&&x<s.x1+m&&z>s.z0-m&&z<s.z1+m)return false;}return true;}
  function hordeTypes(){const ks=[];for(const sp of G.spawners)if(sp.type&&!ks.includes(sp.type.k))ks.push(sp.type.k);return ks.length?ks:['N'];}
  function startHorde(){
    if(NEED.horde())return G.toast(NEED.horde());if(H)return;
    if(hiddenWorld()||G.W.noReset){G.SND.no();return G.toast('Die Horde kommt nur in den normalen Welten.');}
    if(huntOn())return G.toast('Erst die Zeitjagd beenden.');
    H={wave:0,breakT:2,zs:[],kills:0,types:hordeTypes()};G.setState('play');
    G.banner('Horden-Modus!');G.toast('Die Horde kommt! Halte so viele Wellen durch, wie du kannst. Wer fällt, verliert nichts.');
  }
  function spawnWave(){
    H.wave++;const n=Math.min(CFG.hordeMax,CFG.hordeBase+CFG.hordeAdd*H.wave),mul=1+CFG.hordeMul*(H.wave-1);
    let made=0;
    for(let tries=0;tries<n*8&&made<n;tries++){
      const a=Math.random()*6.283,r=G.rnd(CFG.hordeR[0],CFG.hordeR[1]),x=P.x+Math.cos(a)*r,z=P.z+Math.sin(a)*r;
      if(!freeSpot(x,z,.6)||G.inLager(x,z)||G.tileAt(x,z)==='W')continue;
      const k=H.types[Math.floor(Math.random()*H.types.length)];
      const zo=G.spawnFree(k,x,z,mul,{horde:true,aggro:true});zo.funny=null;H.zs.push(zo);made++;G.puff(x,.8,z,[.5,.2,.2],6);}
    if(!made){const zo=G.spawnFree(H.types[0],P.x+3,P.z+3,mul,{horde:true});H.zs.push(zo);}
    G.banner('Welle '+H.wave);G.beep(330,.2,'sawtooth',.05);
  }
  function endHorde(why){if(!H)return;const w=H.wave,d=data();
    for(const z of H.zs)if(!z.dead&&!(z.dying>0)){z.dying=.35;z.hp=0;}
    const best=w-1>d.horde;if(w-1>d.horde)d.horde=w-1;H=null;
    G.banner('Horde vorbei');G.toast((why||'Die Horde ist vorbei.')+' Du hast '+(w-1)+(w-1===1?' Welle':' Wellen')+' geschafft.'+(best?' Neuer Rekord!':' Rekord: '+d.horde+'.'));
    rec('horde',w-1);G.save();
  }
  /* ---------- Zeitjagd ---------- */
  let T=null; // {w,t}
  const huntOn=()=>!!T;
  function startHunt(){
    if(NEED.hunt())return G.toast(NEED.hunt());if(T)return;
    if(hiddenWorld()||G.W.noReset){G.SND.no();return G.toast('Die Zeitjagd geht nur in den normalen Welten.');}
    if(H)return G.toast('Erst die Horde beenden.');
    try{window.MVZ.mapReset();}catch(e){err(e);}
    T={w:G.S.world,t:0};G.setState('play');
    const b=data().hunt[G.S.world];
    G.banner('Zeitjagd!');G.toast('Die Uhr läuft! Zerstör die Spawner und besiege den Boss von '+wName(G.S.world)+'.'+(b?' Deine Bestzeit: '+fmtT(b)+'.':''));
  }
  function endHunt(msg){if(!T)return;T=null;G.toast(msg||'Zeitjagd abgebrochen.');}

  /* ---------- Hooks ---------- */
  HOOK.update.push(dt=>{
    const d=data(),S=G.S;
    if(d.hc){MOD.zDmg*=CFG.hcDmg;MOD.coins*=CFG.hcLoot;MOD.drop*=CFG.hcLoot;if(G.inLager(P.x,P.z))MOD.regen=0;}
    if(d.bambus){MOD.xp*=CFG.bambusMul;MOD.coins*=CFG.bambusMul;
      if(S.sword!==0&&!S.disarmed){if(S.sword>d.prev)d.prev=S.sword;S.sword=0;G.resetSig();G.toast('Im Nur-Bambus-Modus kämpfst du nur mit dem Bambus. Dein Schwert wartet auf dich.');}
      if(S.hot[S.sel]==='bow'){S.sel=0;G.resetSig();G.toast('Im Nur-Bambus-Modus gibt es keinen Bogen.');}}
    if(G.state!=='play')return;
    if(H){
      if(hiddenWorld())return endHorde('Du hast die Welt gewechselt.');
      H.zs=H.zs.filter(z=>!z.dead&&!(z.dying>0)&&G.zombies.includes(z));
      if(!H.zs.length){H.breakT-=dt;if(H.breakT<=0){spawnWave();H.breakT=CFG.hordeBreak;}}}
    if(T){if(S.world!==T.w)return endHunt('Zeitjagd abgebrochen, du hast die Welt gewechselt.');
      T.t+=dt;if(T.t>CFG.huntMax)endHunt('Die Zeit ist um. Versuch es noch einmal!');}
  });
  HOOK.zombie.push(z=>{if(z._md)return;z._md=1;if(data().hc){z.hp*=CFG.hcHp;z.max*=CFG.hcHp;}});
  HOOK.incoming.push((d,raw)=>{
    if(!H||!(d>0))return;
    const eff=raw?d:d*(1-G.armorRed());
    if(eff>=G.S.hp+(G.S.bonus||0)){G.S.hp=Math.max(1,Math.round(G.maxHp()*.3));endHorde('Du bist gefallen, aber in der Horde verlierst du nichts.');P.protect=3;return 0;}
  });
  HOOK.death.push(()=>{const d=data();
    if(T)endHunt('Zeitjagd vorbei, du bist gestorben.');
    if(d.hc){d.hc=false;setTimeout(()=>G.toast('Hardcore ist vorbei, du hattest nur ein Leben. Deine Abzeichen behältst du.'),1500);}
  });
  HOOK.kill.push((z,reward)=>{
    if(!reward||!z||!isBoss(z)||hiddenWorld()||z.horde)return;
    const d=data(),w=G.S.world;
    if(d.hc&&!d.hcBadge[w]){d.hcBadge[w]=true;G.toast('Hardcore-Abzeichen für '+wName(w)+'!');sticker('hc'+w);}
    if(d.bambus&&!d.bambusWins[w]){d.bambusWins[w]=true;G.toast('Glitzer-Sticker: Boss mit dem Bambus besiegt!');sticker('glitzer_bambus'+w);}
    if(T&&T.w===w){const t=T.t,b=d.hunt[w],best=!b||t<b;if(best)d.hunt[w]=t;T=null;
      setTimeout(()=>{G.banner(fmtT(t));G.toast('Zeitjagd geschafft in '+fmtT(t)+'!'+(best?' Neue Bestzeit!':' Bestzeit: '+fmtT(b)+'.'));},1800);
      rec('boss',t,w);}
  });

  /* ---------- Anzeige ---------- */
  G.css('#mdBox{position:absolute;top:56px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,.55);color:#fff;font:700 15px system-ui,sans-serif;padding:5px 12px;border-radius:10px;pointer-events:none;display:none;white-space:nowrap}#mdBox.hc{border:2px solid #d33}');
  const box=G.hud('<div id="mdBox"></div>');let sig='';
  HOOK.hud.push(st=>{const d=data();let t='';
    if(H)t='Horde: Welle '+H.wave+' · noch '+H.zs.length+' Zombies';
    else if(T)t='Zeitjagd '+fmtT(T.t);
    const s=t+'|'+(d.hc?1:0);if(s!==sig){sig=s;box.textContent=t||(d.hc?'Hardcore':'');box.style.display=(t||d.hc)?'block':'none';box.className=d.hc?'hc':'';}
    if(d.hc)st.push('Hardcore: doppelte Beute');if(d.bambus)st.push('Nur Bambus: 1,5× XP und Münzen');
  });

  /* ---------- Reiter ---------- */
  G.invTab({id:'modes',label:'Modi',render(){
    const d=data();let h=G.grp('Spielmodi');
    const line=(id,col,name,txt,on,btns)=>{const lock=NEED[id]();h+=G.row(!lock&&on,G.swt(col),name+(on?' (an)':''),lock?lock+'. '+txt:txt,lock?'<span class="pr">'+lock+'</span>':btns);};
    line('hc','#b3261e','Zombie-Hardcore','Zombies sind stärker, im Lager heilt nichts, doppelte Beute. Nur ein Leben. Boss-Sieg bringt ein Abzeichen.',d.hc,G.act(d.hc?'Aus':'An','modes:hc'));
    line('bambus','#7cb342','Nur Bambus','Nur die Startwaffe, kein Bogen. 1,5× XP und Münzen. Boss-Sieg bringt einen Glitzer-Sticker.',d.bambus,G.act(d.bambus?'Aus':'An','modes:bambus'));
    line('hunt','#f9a825','Zeitjagd','Die Karte startet neu. Wie schnell besiegst du den Boss dieser Welt?',!!T,G.act(T?'Abbrechen':'Starten','modes:hunt'));
    line('horde','#6a1b9a','Horden-Modus','Endlose Wellen um dich herum. Wer fällt, verliert nichts.',!!H,G.act(H?'Beenden':'Starten','modes:horde'));
    h+=G.grp('Rekorde');
    h+=G.row(false,G.swt('#6a1b9a'),'Horde','Höchste Welle: '+(d.horde||0),'');
    for(let w=0;w<G.WORLDS.length;w++){const wd=G.WORLDS[w];if(!wd||(w>=6&&!wd.main))continue;
      const parts=[];if(d.hunt[w])parts.push('Bestzeit '+fmtT(d.hunt[w]));if(d.hcBadge[w])parts.push('Hardcore-Abzeichen');if(d.bambusWins[w])parts.push('Bambus-Sieg');
      if(parts.length)h+=G.row(true,G.swt('#f9a825'),G.esc(wName(w)),parts.join(' · '),'');}
    return h;}});
  HOOK.shopAct.push((k,a)=>{if(k!=='modes')return false;const d=data();
    if(a[1]==='hc')setHc(!d.hc);else if(a[1]==='bambus')setBambus(!d.bambus);
    else if(a[1]==='hunt'){if(T)endHunt();else startHunt();}
    else if(a[1]==='horde'){if(H)endHorde('Du hast die Horde beendet.');else startHorde();}
    return true;});

  if(G.achDef){
    G.achDef('md_hc','Hardcore-Held','Besiege einen Boss im Zombie-Hardcore',()=>Object.keys(data().hcBadge).length>0,3);
    G.achDef('md_horde10','Hordenbrecher','Schaffe 10 Wellen im Horden-Modus',()=>data().horde>=10,2);
    G.achDef('md_hunt','Blitzjäger','Schaffe eine Zeitjagd',()=>Object.keys(data().hunt).length>0,1);
    G.achDef('md_bambus','Bambus-Meister','Besiege einen Boss nur mit dem Bambus',()=>Object.keys(data().bambusWins).length>0,2);}

  G.shared.modes={CFG,NEED,data,setHc,setBambus,startHorde,endHorde,startHunt,endHunt,
    noHeal:()=>data().hc&&G.inLager(P.x,P.z),get horde(){return H;},get hunt(){return T;},spawnWave};
});
