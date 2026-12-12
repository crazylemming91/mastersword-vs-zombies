/* Etappe 7 Endgame, Teil 2: Meisterschmiede, Runen, Begleiter-Arena, Lager-Festung und die 100-%-Jagd.
   - Meisterschmiede (Schmiede-Ecke im Lager, nach dem Sieg über den Schwarzen Magier): Schwerter, Bögen und legendäre Teile
     bekommen Meisterstufen (bis 5). Bezahlt wird mit Münzen, Perlen und Boss-Teilen (Aufrüst-Teile aus der Tiefsee und Meister-Teile).
     Schwerter und Bögen bekommen Runen-Plätze (1 bis 3). Runen: Feuer, Eis, Blitz, Leben, Glück, Tempo, jeweils in 3 Stufen.
   - Begleiter-Arena (ab dem ersten Begleiter): Runden-Kampf im eigenen Fenster gegen Zombie-Tiere und Nachbars-Tiere, Training, Pokale, Ränge.
   - Lager-Festung (nach dem Magier): Sturmglocke im Lager. Zombiewellen greifen die Mauer an, die letzte Welle bringt den Mauerbrecher.
     Mauer, Tor, Türme und Fallen kann man ausbauen.
   - 100-%-Jagd (immer sichtbar, Inventar · Sammeln · Album): Fortschrittsbuch über alles. Bei 100 % gibt es das goldene Ritter-Outfit.
   Alle Namen und Zahlen sind Vorschläge. Regeln: MODS.md. Schnittstelle und Test-Schalter: G.shared.mastery (ganz unten). */
MVZ.mod('mastery',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const hyp=Math.hypot,err=e=>console.error('Mod-Fehler',e),fmt=n=>G.fmt(n),esc=s=>G.esc(String(s));
  const clamp=(v,a,b)=>v<a?a:v>b?b:v,rnd=(a,b)=>a+Math.random()*(b-a),pick=a=>a[Math.floor(Math.random()*a.length)];

  /* ======================= Werte (alles Vorschlag) ======================= */
  const MS_MAX=5;                                          // Meisterstufen
  const MS_COST=[[100000,10,1],[250000,20,1],[600000,35,2],[1500000,55,3],[4000000,80,4]];   // Münzen, Perlen, Boss-Teile je Stufe
  const MS_WEAPON=.12;                                     // +12 % Schaden je Meisterstufe der Waffe in der Hand
  const MS_LEG_DMG=.04,MS_LEG_COIN=.03;                    // je Meisterstufe eines angelegten legendären Teils: +4 % Schaden, +3 % Münzen
  const MS_NEED_ENH=3;                                     // Schwerter und Bögen ab Verstärkung +3 („starke Ausrüstung“)
  const SLOTS_AT=[0,1,1,2,2,3];                            // Runen-Plätze je Meisterstufe
  const RUNES={                                            // Werte für Stufe I, Stufe II und III rechnen mit TIER_MUL
    feuer:{name:'Feuerrune',col:'#ff6a2a',txt:p=>p+' % Chance: Der Zombie brennt.',p:.10},
    eis:{name:'Eisrune',col:'#8fe3ff',txt:p=>p+' % Chance: Der Zombie friert kurz ein.',p:.06},
    blitz:{name:'Blitzrune',col:'#f4d03f',txt:p=>p+' % Chance: Ein Blitz trifft noch einmal und springt weiter.',p:.08},
    leben:{name:'Lebensrune',col:'#e0453c',txt:p=>'Jeder Treffer heilt dich ein bisschen ('+p+' % des Schadens).',p:.01},
    glueck:{name:'Glücksrune',col:'#5fd25a',txt:p=>'+'+p+' % Münzen und mehr Beute.',p:.08},
    tempo:{name:'Temporune',col:'#bf7dff',txt:p=>'+'+p+' % Angriffstempo.',p:.06}};
  const RUNE_IDS=Object.keys(RUNES);
  const TIER_MUL=[0,1,1.8,3],TIER_NAME=['','I','II','III'];
  const RUNE_FORGE=[20000,12,2];                           // Rune schmieden: Münzen, Perlen, Kristall
  const RUNE_DROP=.002;                                    // nach dem Magier: Chance auf eine Rune pro besiegtem Zombie
  const BLITZ_HIT=.5,BLITZ_SPLASH=.3,BLITZ_R=2.5,EIS_T=1.2,FEUER_T=3,LEBEN_CAP=.008;

  /* Lager-Festung */
  const F_WAVES=5;                                         // normale Wellen, danach die Bosswelle
  const F_COUNT=n=>5+2*n;                                  // Zombies in Welle n
  const F_SPREAD=12,F_PAUSE=8,F_MAXZ=26,F_STAGES=10;
  const F_STAGE_MUL=s=>1+.4*(s-1);                         // Stärke je Sturm-Stufe
  const F_HP=n=>2.2+.35*n;                                 // Leben der Wellen-Zombies in „Schlägen“ deines Grundschadens
  const F_BOSS_HP=45;
  const F_HIT=.03,F_BOSS_HIT=.12;                          // Treffer am Spieler: Anteil deines Lebens (mal Wurzel der Stärke)
  const F_WALL=1500,F_WALL_LV=.7,F_GATE_LV=.1;             // Mauer-Leben: 1500 × (1 + 0,7 × Mauerstufe) × (1 + 0,1 × Torstufe)
  const F_WDPS=5,F_BOSS_WDPS=60;                           // Schaden pro Sekunde an der Mauer (mal Stärke)
  const F_THORN=.2,F_TRAP=.12,F_SLOW=.08;                  // Stacheltor und Stachelgraben: Anteil deines Grundschadens pro Sekunde und Stufe; Bremse je Stufe
  const F_TOWER=[.4,.3],F_TOWER_CD=l=>Math.max(.6,2.4-.3*l),F_TOWER_R=l=>12+1.5*l;
  const T_POS=[[9,52],[20,52],[28,60.5],[28,77.5]];       // Wachtürme auf der Mauer
  const B_MAX=5;                                           // Ausbaustufen
  const BUILD={
    wall:{name:'Steinmauer',col:'#9aa0a6',txt:'Mehr Leben für die Mauer.',cost:k=>[[30000,80000,200000,500000,1200000][k-1],{stein:[20,40,70,110,160][k-1],steinblock:[0,5,10,20,30][k-1]}]},
    gate:{name:'Stacheltor',col:'#b5562d',txt:'Zombies am Tor stechen sich. Etwas mehr Mauer-Leben.',cost:k=>[[25000,70000,180000,450000,1000000][k-1],{eisenerz:[10,20,35,55,80][k-1]}]},
    tower:{name:'Wachtürme',col:'#8fe3ff',txt:'Türme auf der Mauer schießen Zauberpfeile.',cost:k=>[[40000,100000,250000,600000,1500000][k-1],{kristall:[3,6,10,16,24][k-1],golderz:[0,5,10,15,25][k-1]}]},
    trap:{name:'Stachelgraben',col:'#6b4a2a',txt:'Stacheln vor der Mauer machen Zombies langsam und verletzen sie.',cost:k=>[[20000,60000,150000,400000,900000][k-1],{eisenerz:[5,10,20,30,45][k-1],stein:[10,20,30,45,60][k-1]}]}};
  const F_XP_FULL=2,F_XP=.3,F_XP_LATE=.06;                 // EP: die ersten 2 Siege am Tag 0,3 Level (plus 5 % je Stufe), danach 0,06 Level

  /* Begleiter-Arena */
  const PA_MAXLV=50,PA_FREE=5,PA_TP=25,PA_NEED=l=>40+10*l;   // Training: 5 freie Einheiten am Tag, je 25 Trainingspunkte
  const PA_TRAIN_COST=l=>2000*l;
  const LEAGUES=[
    {name:'Holz-Liga',col:'#a9783f',foes:[{z:'huhn',lv:2},{z:'ratte',lv:4},{p:'maus',lv:5},{z:'hase',lv:8,boss:'Hoppel der Wilde'}]},
    {name:'Bronze-Liga',col:'#c98a3a',foes:[{z:'frosch',lv:11},{z:'fuchs',lv:13},{p:'kaefer',lv:15},{z:'wolf',lv:18,boss:'Graupelz'}]},
    {name:'Silber-Liga',col:'#c0c6cc',foes:[{z:'eber',lv:21},{z:'kraehe',lv:23},{p:'kater',lv:25},{z:'baer',lv:29,boss:'Brummbart'}]},
    {name:'Gold-Liga',col:'#f4c430',foes:[{z:'krake',lv:32},{p:'eule',lv:34},{p:'molch',lv:36},{z:'drachling',lv:40,boss:'Glutzahn'}]},
    {name:'Meister-Liga',col:'#bf7dff',foes:[{p:'panther',lv:43},{p:'drache',lv:45},{z:'baer',lv:47},{z:'koenig',lv:50,boss:'König der Zombie-Tiere'}]}];
  const RANKS=['Anfänger','Holz-Trainer','Bronze-Trainer','Silber-Trainer','Gold-Trainer','Meister-Trainer'];
  const ZA={   // Zombie-Tiere für die Begleiter-Arena (Aussehen und Grundwerte)
    huhn:{name:'Zombie-Huhn',r:0,c:'#b9c98a',b:[.8,.7],ears:'kamm',tail:'feder',x:'schnabel',bon:'speed'},
    ratte:{name:'Zombie-Ratte',r:0,c:'#8a9a7a',b:[1,.55],ears:'round',tail:'thin',bon:'fight'},
    hase:{name:'Zombie-Hase',r:1,c:'#a8b89a',b:[.9,.7],ears:'long',tail:'puff',bon:'speed'},
    frosch:{name:'Zombie-Frosch',r:1,c:'#6f9a4a',b:[1,.6],ears:'none',tail:'none',x:'augen',bon:'heal'},
    fuchs:{name:'Zombie-Fuchs',r:1,c:'#b9864a',b:[1.1,.6],ears:'point',tail:'bushy',bon:'fight'},
    wolf:{name:'Zombie-Wolf',r:2,c:'#7d8a80',b:[1.2,.7],ears:'point',tail:'bushy',bon:'fight'},
    eber:{name:'Zombie-Eber',r:2,c:'#8a7a6a',b:[1.2,.8],ears:'point',tail:'thin',x:'zahn',bon:'guard'},
    kraehe:{name:'Zombie-Krähe',r:2,c:'#4a5a4a',b:[.8,.7],ears:'none',tail:'feder',x:'fluegel',bon:'speed'},
    baer:{name:'Zombie-Bär',r:3,c:'#6a7a5a',b:[1.3,1],ears:'round',tail:'none',bon:'guard'},
    krake:{name:'Zombie-Krake',r:3,c:'#8a6aa0',b:[1,1],ears:'none',tail:'none',x:'arme',bon:'heal'},
    drachling:{name:'Zombie-Drachling',r:3,c:'#6aa07a',b:[1.2,.8],ears:'point',tail:'thin',x:'fluegel',bon:'dmg'},
    koenig:{name:'König der Zombie-Tiere',r:3,c:'#7a8a5a',b:[1.4,1.05],ears:'round',tail:'none',x:'krone',bon:'dmg'}};
  const SPECIAL={coins:['Münzwurf',1.4],speed:['Doppelschlag',.75],collect:['Schnüffeln',0],heal:['Heilblatt',0],xp:['Kluger Trick',0],drop:['Buddeln',0],fight:['Wilder Biss',1.8],guard:['Schutzschild',0],dmg:['Funkenstoß',1.6]};
  const SPECIAL_TXT={coins:'Ein starker Wurf mit einer Münze.',speed:'Zwei schnelle Schläge.',collect:'Der nächste Angriff ist sicher ein Volltreffer.',heal:'Heilt 30 % Leben.',xp:'Der Gegner verliert für 2 Runden die Hälfte seiner Abwehr.',drop:'Weicht dem nächsten Angriff aus.',fight:'Ein sehr kräftiger Biss.',guard:'Fängt 70 % des nächsten Treffers ab.',dmg:'Ein Funkenstoß, der Gegner brennt 2 Runden.'};

  /* 100-%-Jagd */
  const GOLD=[1,.8,.22],GOLD2=[.78,.58,.12];

  /* ======================= Speicher ======================= */
  const DEF={ms:{},sock:{},runes:{},fort:{wall:0,gate:0,tower:0,trap:0,best:0,wins:0,runs:0,clean:0,boss:0,day:'',today:0},
    pa:{lv:{},tp:{},cups:0,champs:0,wins:0,beat:{},day:'',free:0,sel:0},hunt:{gold:false,wear:true,best:0},force:false,seen:{}};
  const copy=o=>JSON.parse(JSON.stringify(o));
  function D(){const d=G.data('mastery',DEF);
    for(const k of['ms','sock','runes','seen'])if(!d[k]||typeof d[k]!=='object'||d[k]===DEF[k])d[k]={};   // G.data übernimmt Standardwerte als Verweis: eigene Objekte anlegen
    for(const k of['fort','pa','hunt']){if(!d[k]||typeof d[k]!=='object'||d[k]===DEF[k])d[k]=copy(DEF[k]);else for(const q in DEF[k])if(!(q in d[k]))d[k][q]=copy(DEF[k][q]);}
    for(const k of['lv','tp','beat'])if(!d.pa[k]||typeof d.pa[k]!=='object')d.pa[k]={};
    return d;}
  let nowFn=()=>new Date();
  const dayKey=()=>{const n=nowFn();return n.getFullYear()+'-'+(n.getMonth()+1)+'-'+n.getDate();};
  const sh=n=>G.shared[n]||null;
  const modData=n=>{const m=G.S&&G.S.mods;return m&&m[n]&&typeof m[n]==='object'?m[n]:null;};   // nur lesen, legt nichts an
  function unlocked(){if(D().force)return true;try{const m=sh('masmia');return !!(m&&m.won());}catch(e){return false;}}
  function compList(){try{const c=sh('companions');return c&&Array.isArray(c.list)?c.list:[];}catch(e){return[];}}
  const paOpen=()=>D().force||compList().length>0;

  /* Material */
  try{G.matDef('mteil','Meister-Teil','#e0b040','Von Bossen der Festung, aus dem Abgrund und von Magier-Echos. Für die Meisterschmiede.');}catch(e){err(e);}
  const pearls=()=>G.matCount('perle'),bossParts=()=>G.matCount('mteil')+G.matCount('uwteil');
  function payParts(n){const a=Math.min(n,G.matCount('mteil'));G.mat('mteil',-a);n-=a;if(n>0)G.mat('uwteil',-n);}
  function addPart(id,n){n=Math.max(1,n|0||1);G.mat('mteil',n);
    try{G.floatText(P.x,P.y+2,P.z,'+'+n+' Meister-Teil'+(n>1?'e':''),'gain');}catch(e){}
    const s=D().seen;s[id||'teil']=(s[id||'teil']|0)+n;return G.matCount('mteil');}

  /* ======================= Runen ======================= */
  const runeName=id=>{const r=RUNES[id.slice(0,-1)];return r?r.name+' '+TIER_NAME[+id.slice(-1)]:id;};
  const runeCol=id=>(RUNES[id.slice(0,-1)]||{col:'#999'}).col;
  const runePct=id=>{const r=RUNES[id.slice(0,-1)];return Math.round(r.p*TIER_MUL[+id.slice(-1)]*1000)/10;};
  const runeTxt=id=>{const r=RUNES[id.slice(0,-1)];return r?r.txt(String(runePct(id)).replace('.',',')):'';};
  function addRune(id,n,quiet){if(!/^[a-z]+[123]$/.test(id||'')||!RUNES[id.slice(0,-1)])id=pick(RUNE_IDS)+'1';
    const d=D();d.runes[id]=(d.runes[id]|0)+(n||1);
    if(!quiet){G.toast('Neue Rune: '+runeName(id)+'! Setz sie in der Meisterschmiede in eine Waffe.');G.beep(1175,.12,'triangle',.05);}
    album('ms_rune');return id;}
  function mergeRunes(id){const d=D(),t=+id.slice(-1);if(t>=3||(d.runes[id]|0)<3)return null;d.runes[id]-=3;if(!d.runes[id])delete d.runes[id];const nx=id.slice(0,-1)+(t+1);d.runes[nx]=(d.runes[nx]|0)+1;G.SND.quest&&G.SND.quest();return nx;}
  function forgeRune(){const c=RUNE_FORGE;if(pearls()<c[1]){G.toast('Dir fehlen '+(c[1]-pearls())+' Perlen.');G.SND.no();return null;}
    if(G.matCount('kristall')<c[2]){G.toast('Dir fehlen '+(c[2]-G.matCount('kristall'))+' Kristalle. Die findest du beim Abbauen.');G.SND.no();return null;}
    if(!G.pay(G.cp(c[0])))return null;G.mat('perle',-c[1]);G.mat('kristall',-c[2]);return addRune(pick(RUNE_IDS)+'1',1);}

  /* ======================= Meisterschmiede ======================= */
  function items(){const S=G.S,out=[];
    S.ownS.slice().sort((a,b)=>b-a).forEach(i=>{const e=G.enhS(i);out.push({key:'s'+i,kind:'Schwert',name:G.SWORDS[i].name,icon:G.swordIcon(i),ok:e>=MS_NEED_ENH,why:'Erst ab Verstärkung +'+MS_NEED_ENH+'.',weapon:true,enh:e});});
    S.ownB.slice().sort((a,b)=>b-a).forEach(i=>{if(i<0)return;const e=G.enhB(i);out.push({key:'b'+i,kind:'Bogen',name:G.BOWS[i].name,icon:G.bowIcon(i),ok:e>=MS_NEED_ENH,why:'Erst ab Verstärkung +'+MS_NEED_ENH+'.',weapon:true,enh:e});});
    const lg=sh('legend');if(lg&&lg.ITEMS)for(const id of lg.IDS||Object.keys(lg.ITEMS))if(lg.has(id)){const it=lg.ITEMS[id];out.push({key:'l_'+id,kind:it.kind,name:it.name,col:it.col,ok:true,weapon:false,leg:id});}
    return out;}
  const msOf=key=>D().ms[key]|0;
  const slotsOf=key=>key[0]==='l'?0:SLOTS_AT[msOf(key)];
  function sockOf(key){const d=D();let a=d.sock[key];if(!Array.isArray(a))a=d.sock[key]=[];while(a.length<slotsOf(key))a.push(null);return a;}
  function msEffect(it,l){if(!l)return 'Noch keine Meisterstufe.';
    return it.weapon?'+'+Math.round(MS_WEAPON*l*100)+' % Schaden, wenn du es benutzt · '+SLOTS_AT[l]+(SLOTS_AT[l]===1?' Runen-Platz':' Runen-Plätze'):'Angelegt: +'+Math.round(MS_LEG_DMG*l*100)+' % Schaden und +'+Math.round(MS_LEG_COIN*l*100)+' % Münzen';}
  function canMaster(key){const it=items().find(x=>x.key===key);if(!it)return 'Das hast du nicht.';if(!it.ok)return it.why;if(msOf(key)>=MS_MAX)return 'Schon Meisterstufe '+MS_MAX+'.';
    const c=MS_COST[msOf(key)];if(G.S.coins<G.cp(c[0]))return 'Dir fehlen Münzen.';if(pearls()<c[1])return 'Dir fehlen '+(c[1]-pearls())+' Perlen.';if(bossParts()<c[2])return 'Dir fehlen '+(c[2]-bossParts())+' Boss-Teile.';return '';}
  function master(key){if(!unlocked())return false;const why=canMaster(key);if(why){G.toast(why);G.SND.no();return false;}
    const c=MS_COST[msOf(key)];if(!G.pay(G.cp(c[0])))return false;G.mat('perle',-c[1]);payParts(c[2]);
    const d=D(),l=d.ms[key]=msOf(key)+1;sockOf(key);
    const it=items().find(x=>x.key===key);G.banner('Meisterstufe '+l+'!');G.toast((it?it.name:'')+' ist jetzt Meisterstufe '+l+'. '+(it?msEffect(it,l):''));G.SND.quest&&G.SND.quest();
    album('ms_m1');if(l>=MS_MAX)album('ms_m5');G.save();return l;}
  function socket(key,rid,slot){const d=D();if(!(d.runes[rid]>0))return false;const a=sockOf(key);if(!a.length){G.toast('Diese Waffe hat noch keinen Runen-Platz. Die gibt es mit Meisterstufen.');return false;}
    const i=slot==null?a.indexOf(null):slot|0;if(i<0||i>=a.length){G.toast('Alle Runen-Plätze sind belegt. Nimm erst eine Rune heraus.');return false;}
    if(a[i])d.runes[a[i]]=(d.runes[a[i]]|0)+1;a[i]=rid;d.runes[rid]--;if(!d.runes[rid])delete d.runes[rid];G.beep(880,.1,'triangle',.05);return true;}
  function unsocket(key,i){const d=D(),a=sockOf(key),r=a[i];if(!r)return false;a[i]=null;d.runes[r]=(d.runes[r]|0)+1;return true;}
  /* aktuelle Waffe */
  function curKey(){const S=G.S,s=G.sel;if(s==='bow'&&S.bow>=0)return 'b'+S.bow;if(s==='sword'&&!S.disarmed)return 's'+S.sword;return null;}
  function runePower(key,type){if(!key)return 0;const a=D().sock[key];if(!Array.isArray(a))return 0;let p=0;const n=SLOTS_AT[msOf(key)];for(let i=0;i<Math.min(n,a.length);i++){const r=a[i];if(r&&r.slice(0,-1)===type)p+=RUNES[type].p*TIER_MUL[+r.slice(-1)];}return p;}

  let procBusy=false;
  HOOK.update.push(dt=>{
    try{const d=D(),k=curKey();
      if(k){const l=msOf(k);if(l){if(k[0]==='s')MOD.pDmg*=1+MS_WEAPON*l;else MOD.bow=(MOD.bow||1)*(1+MS_WEAPON*l);}
        const tp=runePower(k,'tempo');if(tp)MOD.atkSpeed*=1+tp;const gl=runePower(k,'glueck');if(gl){MOD.coins*=1+gl;MOD.drop*=1+gl*.6;}}
      const lg=sh('legend');if(lg&&lg.equipped)for(const id of lg.equipped){const l=d.ms['l_'+id]|0;if(l){MOD.pDmg*=1+MS_LEG_DMG*l;MOD.coins*=1+MS_LEG_COIN*l;}}
      fortUpdate(dt);hunterTick(dt);
    }catch(e){err(e);}});
  HOOK.hurt.push((z,dd,byPlayer,head,burn)=>{
    if(!byPlayer||burn||procBusy||!z||z.dead||z.dying>0)return;
    const k=curKey();if(!k||!D().sock[k])return;
    const big=(z.t&&z.t.size||1)>=2.4;
    const f=runePower(k,'feuer');if(f&&Math.random()<f)z.burn=Math.max(z.burn||0,FEUER_T);
    const e=runePower(k,'eis');if(e&&Math.random()<e){z.frozen=Math.max(z.frozen||0,big?EIS_T/3:EIS_T);G.puff(z.x,z.y+1.4,z.z,[.6,.85,1],5);}
    const l=runePower(k,'leben');if(l){const S=G.S,mx=G.maxHp();if(S.hp>0&&S.hp<mx)S.hp=Math.min(mx,S.hp+Math.min(dd*l,mx*LEBEN_CAP*TIER_MUL[3]));}
    const b=runePower(k,'blitz');if(b&&Math.random()<b){procBusy=true;try{const x=z.x,zz=z.z;G.hurtZombie(z,dd*BLITZ_HIT,true,false);
        for(const q of G.zombies){if(q===z||q.dead||q.dying>0)continue;if(hyp(q.x-x,q.z-zz)<=BLITZ_R)G.hurtZombie(q,dd*BLITZ_SPLASH,true,false);}
        bolts.push({x0:x,z0:zz,x1:x,z1:zz,y0:14,t:.3,c:[1,.95,.45]});G.noise(.15,.15,2600);}finally{procBusy=false;}}
  });
  /* Runen fallen selten nach dem Magier; Festungs-Zombies zählen */
  HOOK.kill.push((z,reward)=>{try{
    if(z&&z.mf&&F){F.killed++;if(z.mfBoss)F.bossDown=true;}
    if(!reward||!unlocked()||G.W.noReset)return;if(Math.random()<RUNE_DROP*(G.luck?G.luck():1)*(MOD.drop||1))G.dropItem(z.x,z.z,{k:'msrune',r:pick(RUNE_IDS)+'1'});
  }catch(e){err(e);}});
  HOOK.takeItem.push(it=>{if(it.k!=='msrune')return undefined;addRune(it.r,1);return true;});
  HOOK.dropDraw.push((d,dyn,dynT)=>{if(d.it.k!=='msrune')return false;const c=G.hex(runeCol(d.it.r)),m=M.mul(M.tr(d.x,.45+.08*Math.sin(G.time*3+d.x),d.z),M.ry(G.time*1.5));
    dyn.box(m,-.16,-.2,-.05,.16,.2,.05,[.45,.45,.5]);dyn.box(m,-.08,-.12,-.07,.08,.12,.07,c);dynT.box(null,d.x-.06,.8,d.z-.06,d.x+.06,10,d.z+.06,c,.35);return true;});

  /* ======================= Plätze im Lager ======================= */
  let spots={forge:null,bell:null},spotSig='';
  const mainWorld=()=>{const W=G.W;return !!W&&!W.noReset&&!W.uw&&(G.S.world<6||!!W.main);};
  function reservedPts(){const r=[[G.LAGER_SPAWN.x,G.LAGER_SPAWN.z,3],[16,60.6,1.8],[19.5,63,1.8],[12,69,2.6],[24,64,1],[22,56.4,2.5],[20,76.75,2.5],[4.5,67,1.8]];
    try{const c=sh('contest');if(c)for(const s of c.spots)r.push([s.x,s.z,s.k==='brunnen'||s.k==='statue'?1.6:1]);}catch(e){}
    try{const b=sh('banner');if(b&&b.spot)r.push([b.spot.x,b.spot.z,1.6]);}catch(e){}
    try{const z=sh('zoo');if(z&&z.pen)r.push([z.pen.x,z.pen.z,4.4]);}catch(e){}
    try{const s=sh('story');if(s)for(const v of s.villagers)r.push([v.home.x,v.home.z,1.6]);}catch(e){}
    try{const s=sh('seasons');if(s)for(const q of s.spots)r.push([q.x,q.z,2]);}catch(e){}
    try{const c=sh('camp');if(c){const sp=c.spots();for(const t of sp.towers)r.push([t.x,t.z,1.6]);for(const t of sp.traps)r.push([t.x,t.z,1.2]);}}catch(e){}
    for(const f of HOOK.interact){if(f===interactFn)continue;try{const a=f(G.S.world)||[];for(const it of a)if(it&&isFinite(it.x)&&it.x>-50&&G.inLager(it.x,it.z))r.push([it.x,it.z,1.6]);}catch(e){}}
    return r;}
  function findSpot(prefs,hw,hd,res,taken){
    const FL=sh('house')&&sh('house').field;
    const ok=(x,z)=>{const m=.4;if(!G.inLager(x-hw-.3,z-hd-.3)||!G.inLager(x+hw+.3,z+hd+.3))return false;const LX=G.LX||28;if(x-hw<.5||x+hw>LX-1.4||z-hd<52.8||z+hd>79.4)return false;if(G.onPath&&G.onPath(x,z,Math.max(hw,hd)+.2))return false;
      if(x+hw>2.6-m&&x-hw<13.4+m&&z+hd>54.6-m&&z-hd<64+m)return false;                 // Haus und Platz vor der Tür
      if(FL&&x+hw>FL.x0-m&&x-hw<FL.x1+m&&z+hd>FL.z0-m&&z-hd<FL.z1+m)return false;
      if(x+hw>LX-3.4&&z+hd>65.5&&z-hd<74.5)return false;                                  // Weg zum Tor frei lassen
      for(const q of res)if(hyp(q[0]-x,q[1]-z)<q[2]+Math.max(hw,hd)+.3)return false;
      for(const q of taken)if(q&&hyp(q.x-x,q.z-z)<3.2)return false;
      for(const s of G.solids){if(s.dead||s.top<.3||s.ms)continue;if(x+hw+m>s.x0&&x-hw-m<s.x1&&z+hd+m>s.z0&&z-hd-m<s.z1)return false;}
      return true;};
    for(const p of prefs)if(ok(p[0],p[1]))return{x:p[0],z:p[1]};
    for(let z=53.5;z<79;z+=.5)for(let x=1;x<(G.LX||28)-2;x+=.5)if(ok(x,z))return{x,z};
    return null;}
  function placeSpots(){spots={forge:null,bell:null};if(!mainWorld()||!unlocked())return;
    const res=reservedPts();
    spots.forge=findSpot([[23.6,61],[16.5,64.4],[1.6,58.5],[24.5,77]],1.3,.9,res,[]);
    spots.bell=findSpot([[1.4,62.5],[1.4,65],[14.6,64.2],[23.6,61]],.5,.5,res,[spots.forge]);}
  function setItems(){const f=spots.forge,b=spots.bell;IT_FORGE.x=f?f.x:-999;IT_FORGE.z=f?f.z:-999;IT_BELL.x=b?b.x:-999;IT_BELL.z=b?b.z:-999;}
  const solidsOf=()=>{const out=[],f=spots.forge,b=spots.bell;if(f)out.push([f.x-1.2,f.z-.75,f.x+1.2,f.z+.75,1.4]);if(b)out.push([b.x-.5,b.z-.5,b.x+.5,b.z+.5,2.6]);return out;};
  /* beim Bauen der Welt */
  HOOK.solids.push(add=>{try{T_POS[2][0]=T_POS[3][0]=G.LX||28;placeSpots();for(const q of solidsOf())add(q[0],q[1],q[2],q[3],q[4],{ms:true});setItems();spotSig=unlocked()+':'+G.S.world;}catch(e){err(e);}});
  /* zur Laufzeit (zum Beispiel gleich nach dem Sieg über den Magier): Plätze neu suchen, Hindernisse tauschen */
  function placeNow(){try{for(let i=G.solids.length-1;i>=0;i--)if(G.solids[i].ms)G.solids.splice(i,1);placeSpots();
      for(const q of solidsOf())G.solids.push({x0:q[0],z0:q[1],x1:q[2],z1:q[3],top:q[4],ms:true});setItems();spotSig=unlocked()+':'+G.S.world;G.refresh();}catch(e){err(e);}}

  /* ======================= Lager-Festung ======================= */
  let F=null,lastRes=null;            // laufender Sturm, letztes Ergebnis
  const bolts=[];                     // Zauberpfeile der Türme und Blitze der Runen (nur Bild)
  const towerCd=[0,0,0,0];
  const GW=G.WX,GH=G.WZ,N=GW*GH;
  let cost=null,fSpots=[];
  const alive=z=>z&&!z.dead&&!(z.dying>0);
  const baseDmg=()=>{const S=G.S;return (G.strength()+(S.disarmed?0:G.swDmg(S.sword)))*(S.disarmed?1:G.enhMul(G.enhS(S.sword)));};
  function wallMax(){const f=D().fort;return Math.round(F_WALL*(1+F_WALL_LV*f.wall)*(1+F_GATE_LV*f.gate));}
  function fenceNear(x,z){let bd=1e9,bi=-1,px=x,pz=z;const fb=G.fenceBoxes;for(let i=0;i<fb.length;i++){const b=fb[i];if(b.dead)continue;const cx=clamp(x,b.x0,b.x1),cz=clamp(z,b.z0,b.z1),d=hyp(x-cx,z-cz);if(d<bd){bd=d;bi=i;px=cx;pz=cz;}}return{d:bd,i:bi,x:px,z:pz};}
  /* Wege zur Mauer: kürzester Weg von jedem Block zu den Blöcken direkt außen am Zaun */
  function buildField(){
    cost=new Int32Array(N).fill(-1);const blk=new Uint8Array(N),lag=new Uint8Array(N),fb=G.fenceBoxes,lava=!!G.W.lava;
    for(const s of G.solids){if(s.dead||s.top<1||fb.indexOf(s)>=0)continue;
      const x0=Math.max(0,Math.floor(s.x0-.8)),x1=Math.min(GW-1,Math.floor(s.x1+.3)),z0=Math.max(0,Math.floor(s.z0-.8)),z1=Math.min(GH-1,Math.floor(s.z1+.3));
      for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){const cx=x+.5,cz=z+.5;if(cx>s.x0-.3&&cx<s.x1+.3&&cz>s.z0-.3&&cz<s.z1+.3)blk[z*GW+x]=1;}}
    const q=new Int32Array(N);let h=0,t=0;
    for(let z=0;z<GH;z++)for(let x=0;x<GW;x++){const i=z*GW+x,cx=x+.5,cz=z+.5;if(G.inLager(cx,cz)){lag[i]=1;continue;}if(lava&&G.tileAt(cx,cz)==='W')blk[i]=1;
      if(!blk[i]&&cx<(G.LX||28)+6&&cz>44&&fenceNear(cx,cz).d<1.3){cost[i]=0;q[t++]=i;}}
    while(h<t){const i=q[h++],x=i%GW,z=(i-x)/GW,c=cost[i]+1;
      if(x>0){const j=i-1;if(cost[j]<0&&!blk[j]&&!lag[j]){cost[j]=c;q[t++]=j;}}
      if(x<GW-1){const j=i+1;if(cost[j]<0&&!blk[j]&&!lag[j]){cost[j]=c;q[t++]=j;}}
      if(z>0){const j=i-GW;if(cost[j]<0&&!blk[j]&&!lag[j]){cost[j]=c;q[t++]=j;}}
      if(z<GH-1){const j=i+GW;if(cost[j]<0&&!blk[j]&&!lag[j]){cost[j]=c;q[t++]=j;}}}
    fSpots=[];
    for(const lim of[[12,26],[8,40]]){for(let i=0;i<N;i++){if(cost[i]<=0)continue;const cx=i%GW+.5,cz=Math.floor(i/GW)+.5;if(G.tileAt(cx,cz)!=='G')continue;
        const fd=fenceNear(cx,cz).d;if(fd<lim[0]||fd>lim[1])continue;if(G.spawners.some(s=>!s.dead&&hyp(s.x-cx,s.z-cz)<s.r+2))continue;fSpots.push(i);}
      if(fSpots.length)break;}
  }
  function zKeys(){const out=[];for(const s of G.spawners){const t=s.type;if(t&&t.k&&(t.size||1)<1.5&&G.ZT[t.k]&&out.indexOf(t.k)<0)out.push(t.k);}return out.length?out:['N','E','M'];}
  G.ZT.MFB={k:'MFB',name:'Mauerbrecher',hp:5000,dmg:200,roll:2,coins:400,xp:400,speed:1.7,size:2.3};
  G.ZCOLS.MFB={leg:[.36,.34,.32],arm:[.5,.52,.46],body:[.42,.4,.38],head:[.5,.62,.4]};
  function fortWhy(){if(!unlocked())return 'Die Festung gibt es nach dem Sieg über den Schwarzen Magier.';if(F)return 'Der Sturm läuft schon.';
    if(!mainWorld())return 'Hier gibt es keine Festung.';if(!G.inLager(P.x,P.z))return 'Geh erst ins Lager.';
    try{const df=sh('defense');if(df&&df.active)return 'Erst die Lager-Verteidigung beenden.';}catch(e){}
    if(G.fenceDown)return 'Der Zaun ist kaputt.';return '';}
  function fortStart(stage){const why=fortWhy();if(why){G.toast(why);G.SND.no&&G.SND.no();return false;}
    const f=D().fort;stage=clamp(stage|0||1,1,Math.min(F_STAGES,f.best+1));
    buildField();if(!fSpots.length){G.toast('Hier finden die Zombies keinen Weg zum Lager.');return false;}
    F={stage,mul:F_STAGE_MUL(stage),wave:0,phase:'pause',t:5,queue:[],mine:[],killed:0,wall:wallMax(),wallMax:wallMax(),bossDown:false,time:0,minWall:1};
    f.runs++;closeBox();G.banner('Sturm Stufe '+stage+'!');G.toast('Die Zombies kommen! Beschütze die Mauer. Die Türme helfen dir.');bell.t=2.5;
    for(let i=0;i<3;i++)setTimeout(()=>G.beep(392,.5,'triangle',.08),i*500);return true;}
  function nextWave(){F.wave++;const n=F.wave,boss=n>F_WAVES,ks=zKeys();F.queue=[];
    const cnt=boss?6:F_COUNT(n);for(let i=0;i<cnt;i++)F.queue.push({k:pick(ks),at:rnd(0,F_SPREAD)});
    if(boss)F.queue.push({k:'MFB',at:2,boss:true});
    F.queue.sort((a,b)=>a.at-b.at);F.phase='wave';F.t=0;
    G.banner(boss?'Bosswelle: Der Mauerbrecher!':'Welle '+n+' von '+(F_WAVES+1));G.beep(boss?220:330,.4,'sawtooth',.06,-80);}
  function spawnOne(q){const i=pick(fSpots),x=i%GW+.5,z=Math.floor(i/GW)+.5,b=baseDmg();
    const zo=G.spawnFree(q.k,x,z,1,{mf:true,mfx:x,mfz:z,mfT:0,mfpx:x,mfpz:z,mfStuck:0,aggro:true});
    const hp=Math.max(50,Math.round(b*(q.boss?F_BOSS_HP:F_HP(F.wave))*F.mul));zo.hp=zo.max=hp;if(q.boss)zo.mfBoss=true;
    F.mine.push(zo);G.puff(x,1,z,[.3,.62,.22],6);return zo;}
  function vanish(z){z.dead=true;z.hp=0;if(z.home)z.home.count=0;}
  function fortEnd(win,why){if(!F)return null;const f=D().fort,stage=F.stage,waves=Math.max(0,F.wave-(win?0:1));
    for(const z of F.mine)if(alive(z))vanish(z);
    const lv=G.S.level,coins=Math.round(1500*Math.pow(Math.max(1,lv),1.1)*F.mul*(win?1:.2*waves/(F_WAVES+1)));
    const res={win,stage,coins,xp:0,parts:0,rune:null};
    if(win){if(f.day!==dayKey()){f.day=dayKey();f.today=0;}f.today++;
      const xp=Math.round(G.xpNeed()*(f.today<=F_XP_FULL?F_XP*(1+.05*(stage-1)):F_XP_LATE));res.xp=xp;G.gainXp(xp);
      const first=stage>f.best;res.parts=1+Math.floor(stage/2)+(first?2:0);G.mat('mteil',res.parts);
      const r=Math.random(),t=stage>=8&&r<.15?3:stage>=4&&r<.35?2:1;res.rune=addRune(pick(RUNE_IDS)+t,1,true);
      f.wins++;f.boss++;if(first)f.best=stage;if(F.minWall>=.9)f.clean++;
      album('ms_fort1');if(f.best>=5)album('ms_fort5');
      G.banner('Die Festung hält!');G.toast('Sturm Stufe '+stage+' geschafft! +'+fmt(coins)+' Münzen, +'+res.parts+' Meister-Teile, '+runeName(res.rune)+'.');G.SND.quest&&G.SND.quest();
    }else{G.banner(why||'Die Mauer ist gefallen!');G.toast('Der Sturm ist vorbei. Bau die Festung aus und versuch es noch einmal.'+(coins>0?' +'+fmt(coins)+' Münzen':''));}
    if(coins>0)G.addCoins(coins);
    F=null;lastRes=res;G.save();return res;}
  function fortUpdate(dt){
    for(let i=bolts.length-1;i>=0;i--){bolts[i].t-=dt;if(bolts[i].t<=0)bolts.splice(i,1);}
    if(bell.t>0)bell.t-=dt;
    if(!F||G.state!=='play')return;
    F.time+=dt;
    if(!G.inLager(P.x,P.z)&&hyp(P.x-14,P.z-66)>45){fortEnd(false,'Du bist zu weit weg!');return;}
    if(G.fenceDown){fortEnd(false,'Der Zaun ist weg!');return;}
    F.mine=F.mine.filter(z=>alive(z)&&G.zombies.indexOf(z)>=0);
    if(F.phase==='pause'){F.t-=dt;if(F.t<=0)nextWave();}
    else{F.t+=dt;while(F.queue.length&&F.queue[0].at<=F.t&&F.mine.length<F_MAXZ)spawnOne(F.queue.shift());
      if(!F.queue.length&&!F.mine.length){if(F.wave>F_WAVES){fortEnd(true);return;}F.phase='pause';F.t=F_PAUSE;G.toast('Welle geschafft! Gleich kommt die nächste.');}}
    /* Türme */
    const f=D().fort;if(f.tower>0){const n=Math.min(4,2+Math.floor(f.tower/2)),dmg=baseDmg()*(F_TOWER[0]+F_TOWER[1]*f.tower),R=F_TOWER_R(f.tower);
      for(let i=0;i<n;i++){towerCd[i]-=dt;if(towerCd[i]>0)continue;const tp=T_POS[i];let best=null,bd=R;
        for(const z of F.mine){if(!alive(z))continue;const d=hyp(z.x-tp[0],z.z-tp[1]);if(d<bd){bd=d;best=z;}}
        if(best){towerCd[i]=F_TOWER_CD(f.tower);bolts.push({x0:tp[0],z0:tp[1],y0:3.9,x1:best.x,z1:best.z,t:.25,c:[.55,.9,1.3]});G.hurtZombie(best,dmg,false,false);G.beep(1400,.06,'sine',.025,-600);}else towerCd[i]=.3;}}
  }
  /* Steuerung der Wellen-Zombies: zur Mauer, nicht zum Spieler (außer er steht draußen ganz nah) */
  const DIR=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  HOOK.zombie.push((z,dt,sees,dist)=>{
    if(!z.mf)return;
    try{
      if(!F){vanish(z);return;}
      if(!G.inLager(P.x,P.z)&&dist<6&&G.state==='play'&&!(P.invis>0)){z.mfx=z.x;z.mfz=z.z;z.mfChase=true;return;}
      z.mfChase=false;
      let x=z.mfx+(z.kx||0)*dt,zz=z.mfz+(z.kz||0)*dt;
      const fn=fenceNear(x,zz),f=D().fort;let mx=0,mz=0;
      if(fn.d>.75){
        const cx=clamp(Math.floor(x),0,GW-1),cz=clamp(Math.floor(zz),0,GH-1),c=cost?cost[cz*GW+cx]:-1;
        let tx=fn.x,tz=fn.z;
        if(c>0){let bc=c,bx=-1,bz=-1;for(const d of DIR){const nx=cx+d[0],nz=cz+d[1];if(nx<0||nz<0||nx>=GW||nz>=GH)continue;const v=cost[nz*GW+nx];
            if(v>=0&&v<bc&&(d[0]===0||d[1]===0||(cost[cz*GW+nx]>=0&&cost[nz*GW+cx]>=0))){bc=v;bx=nx;bz=nz;}}
          if(bx>=0){tx=bx+.5;tz=bz+.5;}}
        mx=tx-x;mz=tz-zz;const md=hyp(mx,mz)||1;mx/=md;mz/=md;
        if(z.mfSide>0){z.mfSide-=dt;const a=1.2*z.mfDir,co=Math.cos(a),si=Math.sin(a),ax=mx*co-mz*si;mz=mx*si+mz*co;mx=ax;}
        let sp=z.speed*MOD.zSpeed*(G.tileAt(x,zz)==='W'?.5:1);if(f.trap>0&&fn.d<2.6)sp*=1-F_SLOW*f.trap;
        x+=mx*sp*dt;zz+=mz*sp*dt;z.walk+=dt*sp*2.6;
      }else{mx=fn.x-x;mz=fn.z-zz;}
      z.x=x;z.z=zz;G.collide(z,.4,true);z.mfx=z.x;z.mfz=z.z;
      if(mx||mz){let a=Math.atan2(mx,mz)-z.yaw;while(a>Math.PI)a-=6.2832;while(a<-Math.PI)a+=6.2832;z.yaw+=clamp(a,-7*dt,7*dt);}
      /* Mauer, Stacheln, Tor */
      if(fn.d<1.2&&F.wall>0){F.wall-=(z.mfBoss?F_BOSS_WDPS:F_WDPS)*F.mul*dt;F.minWall=Math.min(F.minWall,F.wall/F.wallMax);
        z.mfCd=(z.mfCd||0)-dt;if(z.mfCd<=0){z.mfCd=1.2;if(!(z.wind>0))z.wind=.35;G.puff(fn.x,rnd(.6,1.6),fn.z,[.62,.6,.56],2);G.noise(.08,.05,500);}
        if(F.wall<=0){fortEnd(false,'Die Mauer ist gefallen!');return;}}
      z.mfDot=(z.mfDot||0)+dt;
      if(z.mfDot>=1){z.mfDot-=1;const b=baseDmg();let d=0;
        if(f.trap>0&&fn.d<2.6)d+=b*F_TRAP*f.trap;
        if(f.gate>0&&fn.i===3&&fn.d<1.3)d+=b*F_THORN*f.gate;
        if(d>0)G.hurtZombie(z,d,false,false);}
      /* hängt fest: ausweichen, sonst neu erscheinen */
      z.mfT+=dt;if(z.mfT>=1){z.mfT=0;const mv=hyp(z.x-z.mfpx,z.z-z.mfpz);z.mfpx=z.x;z.mfpz=z.z;
        if(fn.d>1.2&&mv<.3){z.mfSide=.8;z.mfDir=Math.random()<.5?-1:1;if(++z.mfStuck>=8&&fSpots.length){const i=pick(fSpots);z.x=z.mfx=i%GW+.5;z.z=z.mfz=Math.floor(i/GW)+.5;z.mfStuck=0;}}
        else z.mfStuck=0;}
    }catch(e){err(e);}
  });
  HOOK.incoming.push((d,raw,src)=>{if(!src||!src.mf||!F)return;const mx=G.maxHp();return mx*(src.mfBoss?F_BOSS_HIT:F_HIT+.004*F.wave)*Math.sqrt(F.mul);});
  HOOK.death.push(()=>{if(F)fortEnd(false,'Du bist umgefallen!');});
  HOOK.world.push(()=>{if(F)fortEnd(false,'Der Sturm ist abgebrochen.');cost=null;});
  HOOK.hud.push(st=>{if(!F)return;const p=Math.max(0,Math.round(F.wall/F.wallMax*100));
    st.push(F.phase==='pause'?'Festung: nächste Welle in '+Math.ceil(F.t)+' s · Mauer '+p+' %':'Festung: Welle '+F.wave+' von '+(F_WAVES+1)+' · Mauer '+p+' % · '+(F.mine.length+F.queue.length)+' Zombies');});
  function buildPrice(id){const lv=D().fort[id]|0;if(lv>=B_MAX)return null;return BUILD[id].cost(lv+1);}
  const matsTxt=m=>Object.keys(m).filter(k=>m[k]>0).map(k=>m[k]+' '+G.matName(k)).join(', ');
  function buildWhy(id){const c=buildPrice(id);if(!c)return 'Ganz ausgebaut.';if(G.S.coins<G.cp(c[0]))return 'Dir fehlen Münzen.';for(const k in c[1])if(G.matCount(k)<c[1][k])return 'Dir fehlen '+(c[1][k]-G.matCount(k))+' '+G.matName(k)+'.';return '';}
  function build(id){if(!BUILD[id])return false;if(!unlocked()){G.toast('Die Festung gibt es nach dem Sieg über den Schwarzen Magier.');return false;}if(F){G.toast('Während des Sturms kannst du nicht bauen.');return false;}
    const why=buildWhy(id);if(why){G.toast(why);G.SND.no&&G.SND.no();return false;}const c=buildPrice(id);if(!G.pay(G.cp(c[0])))return false;for(const k in c[1])G.mat(k,-c[1][k]);
    const f=D().fort;f[id]=(f[id]|0)+1;G.toast(BUILD[id].name+' ist jetzt Stufe '+f[id]+'.');G.SND.quest&&G.SND.quest();try{G.refresh();}catch(e){err(e);}G.save();return f[id];}

  /* ======================= Bilder in der Welt ======================= */
  const bell={t:0};
  const fortWorld=()=>mainWorld()&&unlocked();
  HOOK.stat.push(m=>{try{
    if(!fortWorld()||G.fenceDown)return;const f=D().fort,stone=[.6,.61,.63],dark=[.45,.46,.48],moss=[.42,.5,.36];
    if(f.wall>0){const h=1.3+.12*f.wall;
      const run=(ax,c,u0,u1)=>{for(let u=u0;u<u1;u+=2){const e=Math.min(u+2,u1);
          if(ax)m.box(null,u,0,c-.42,e,h,c+.42,(u|0)%4?stone:dark);else m.box(null,c-.42,0,u,c+.42,h,e,(u|0)%4?stone:dark);
          if(ax)m.box(null,u+.2,h,c-.45,Math.min(u+.9,u1),h+.45,c+.45,stone);else m.box(null,c-.45,h,u+.2,c+.45,h+.45,Math.min(u+.9,u1),stone);}
        if(f.wall>=3)for(let u=u0+1;u<u1-.6;u+=4){if(ax)m.box(null,u,0,c-.46,u+.6,.35,c+.46,moss);else m.box(null,c-.46,0,u,c+.46,.35,u+.6,moss);}};
      const L=G.LX||28;run(1,52,0,L+.2);run(0,L,52,68);run(0,L,72,80);}
    if(f.gate>0){const ir=[.3,.3,.33],L=G.LX||28;m.box(null,L-.5,0,67.4,L+.5,3.4,68.05,stone);m.box(null,L-.5,0,71.95,L+.5,3.4,72.6,stone);m.box(null,L-.5,2.85,67.4,L+.5,3.4,72.6,dark);
      for(let k=0;k<4+f.gate;k++){const z=68.2+k*(3.6/(4+f.gate));m.box(null,L-.1,2.3,z,L+.1,2.85,z+.08,ir);m.box(null,L-.08,2.12,z+.01,L+.08,2.3,z+.07,[.75,.75,.8]);}}
    if(f.tower>0){const n=Math.min(4,2+Math.floor(f.tower/2));for(let i=0;i<n;i++){const p=T_POS[i];
      m.box(null,p[0]-.8,0,p[1]-.8,p[0]+.8,3.2,p[1]+.8,stone);m.box(null,p[0]-.95,3.2,p[1]-.95,p[0]+.95,3.45,p[1]+.95,dark);
      for(const q of[[-.95,-.95],[.55,-.95],[-.95,.55],[.55,.55]])m.box(null,p[0]+q[0],3.45,p[1]+q[1],p[0]+q[0]+.4,3.8,p[1]+q[1]+.4,stone);}}
    if(f.trap>0){const sp=[.55,.55,.6],wd=[.42,.3,.18],n=Math.min(3,f.trap),hh=.45+.05*f.trap;
      const L=G.LX||28;for(let x=.5;x<L;x+=1){if(G.tileAt(x,50.9)!=='G')continue;m.box(null,x-.3,0,50.4,x+.3,.1,51.4,wd);for(let k=0;k<n;k++)m.box(null,x-.06+(k-1)*.18,.1,50.6+k*.25,x+.06+(k-1)*.18,hh,50.72+k*.25,sp);}
      for(let z=52.5;z<80;z+=1){if(z>66.5&&z<73.5)continue;if(G.tileAt(L+1.1,z)!=='G')continue;m.box(null,L+.6,0,z-.3,L+1.6,.1,z+.3,wd);for(let k=0;k<n;k++)m.box(null,L+.78+k*.25,.1,z-.06+(k-1)*.18,L+.9+k*.25,hh,z+.06+(k-1)*.18,sp);}}
  }catch(e){err(e);}});
  HOOK.render.push((dyn,dynT)=>{try{
    for(const b of bolts){const a=b.t/.3,c=b.c;if(b.y0>10){dynT.box(null,b.x0-.1,0,b.z0-.1,b.x0+.1,b.y0,b.z0+.1,c,.8*a);continue;}
      const n=6;for(let k=0;k<=n;k++){const u=k/n,x=b.x0+(b.x1-b.x0)*u,z=b.z0+(b.z1-b.z0)*u,y=b.y0+(1.3-b.y0)*u;dynT.box(null,x-.09,y-.09,z-.09,x+.09,y+.09,z+.09,c,.85*a);}}
    if(!fortWorld()||hyp(P.x-14,P.z-66)>80)return;const t=G.time,f=D().fort;
    if(f.tower>0&&!G.fenceDown){const n=Math.min(4,2+Math.floor(f.tower/2));for(let i=0;i<n;i++){const p=T_POS[i],y=4.15+.12*Math.sin(t*2+i),mm=M.mul(M.tr(p[0],y,p[1]),M.ry(t*1.4+i));dyn.box(mm,-.2,-.2,-.2,.2,.2,.2,[.5,.9,1.3]);dynT.box(mm,-.32,-.32,-.32,.32,.32,.32,[.6,.9,1.2],.25);}}
    const fs=spots.forge;if(fs){const b=M.tr(fs.x,0,fs.z),B=(x0,y0,z0,x1,y1,z1,c)=>dyn.box(b,x0,y0,z0,x1,y1,z1,c);
      // Esse links, Amboss rechts, Runen-Bank hinten
      B(-1.2,0,-.7,-.3,1.1,.7,[.42,.36,.34]);B(-1.1,1.1,-.6,-.4,1.25,.6,[.3,.26,.25]);B(-1.0,.35,.45,-.5,.8,.72,[.12,.1,.1]);
      const gl=.75+.25*Math.sin(t*5);B(-.95,.4,.6,-.55,.7,.73,[1.6*gl,.7*gl,.2]);B(-.9,1.25,-.25,-.6,2.6,.05,[.38,.33,.31]);
      B(.15,0,-.25,.75,.45,.25,[.3,.3,.33]);B(.25,.45,-.15,.65,.7,.15,[.25,.25,.28]);B(0,.7,-.3,1.0,.95,.3,[.42,.43,.47]);B(1.0,.78,-.12,1.2,.92,.12,[.42,.43,.47]);
      B(.4,.95,.05,.46,1.25,.11,[.45,.3,.15]);B(.3,1.18,0,.56,1.32,.16,[.5,.5,.55]);
      B(-.3,0,-.75,1.15,.95,-.55,[.45,.3,.16]);
      for(let k=0;k<3;k++){const c=G.hex(RUNES[RUNE_IDS[(k+Math.floor(t/2))%6]].col),y=1.0+.05*Math.sin(t*3+k);B(-.15+k*.35,y,-.7,.05+k*.35,y+.22,-.6,c);}}
    const bs=spots.bell;if(bs){const b=M.tr(bs.x,0,bs.z),wd=[.45,.3,.16],sw=bell.t>0?Math.sin(t*12)*.35*Math.min(1,bell.t):Math.sin(t*1.3)*.03;
      dyn.box(b,-.5,0,-.08,-.38,2.6,.08,wd);dyn.box(b,.38,0,-.08,.5,2.6,.08,wd);dyn.box(b,-.6,2.5,-.12,.6,2.68,.12,wd);
      const bm=M.mul(M.mul(b,M.tr(0,2.5,0)),M.rx(sw));dyn.box(bm,-.28,-.75,-.28,.28,-.25,.28,[.95,.72,.22]);dyn.box(bm,-.2,-.25,-.2,.2,-.05,.2,[.85,.62,.18]);dyn.box(bm,-.05,-.92,-.05,.05,-.75,.05,[.3,.3,.3]);
      if(F)dynT.box(b,-.6,0,-.6,.6,.06,.6,[1,.3,.2],.3+.2*Math.sin(t*6));}
  }catch(e){err(e);}});

  /* ======================= Benutzen im Lager ======================= */
  const IT_FORGE={id:'mastery-forge',x:-999,z:-999,r:2.4,txt:'Rechtsklick: Meisterschmiede',tt:'Antippen: Meisterschmiede',use:()=>openBox('forge')};
  const IT_BELL={id:'mastery-bell',x:-999,z:-999,r:2,txt:'Rechtsklick: Sturmglocke (Lager-Festung)',tt:'Antippen: Sturmglocke',use:()=>{if(F){G.toast('Der Sturm läuft schon. Beschütze die Mauer!');return;}openBox('fort');}};
  function interactFn(){return[IT_FORGE,IT_BELL];}   // Plätze setzt placeSpots, ohne Platz stehen sie weit weg
  HOOK.interact.push(interactFn);

  /* ======================= Fenster ======================= */
  G.css('#msBox{position:fixed;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.55);z-index:40}#msBox[hidden]{display:none}'+
    '#msBox .bk{width:min(1000px,96vw);max-height:94vh;display:flex;flex-direction:column;gap:8px;background:#2a2f36;border:4px solid #0b0f0c;border-radius:10px;padding:12px;color:#eef0e8;box-shadow:0 10px 40px #000;overflow:hidden;box-sizing:border-box}'+
    '#msBox.forge .bk{background:#3b2e26}#msBox.fort .bk{background:#30363a}#msBox.arena .bk{background:#24343a}'+
    '#msBox .hd{display:flex;align-items:center;gap:10px;flex-wrap:wrap}#msBox .hd b{font-size:19px;color:#f4c430}#msBox .hd .sp{flex:1}#msBox .res{font-size:13px;opacity:.9}'+
    '#msBox button{font:inherit;font-size:13px;padding:6px 11px;background:#a9783f;border:2px solid #0b0f0c;color:#fff;border-radius:6px;cursor:pointer;min-height:34px}#msBox button:disabled{opacity:.4;cursor:default}'+
    '#msBox .cols{display:grid;grid-template-columns:1fr 1.3fr;gap:10px;min-height:0;overflow:auto}#msBox .col{background:rgba(0,0,0,.25);border-radius:6px;padding:8px;min-width:0}#msBox h4{margin:2px 0 6px;font-size:14px;color:#f4c430}'+
    '#msBox .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(78px,1fr));gap:6px}#msBox .tl{position:relative;background:#14181c;border:2px solid #555;border-radius:6px;padding:4px;text-align:center;font-size:11px;line-height:1.15;cursor:pointer;min-height:66px}'+
    '#msBox .tl.sel{border-color:#f4c430;box-shadow:0 0 0 2px #f4c43066}#msBox .tl.off{opacity:.45}#msBox .tl i{display:block;width:32px;height:32px;margin:2px auto 3px;border-radius:5px;background-size:contain;background-repeat:no-repeat;background-position:center}#msBox .tl em{position:absolute;right:4px;top:3px;font-style:normal;color:#f4c430;font-size:12px}'+
    '#msBox .ln{display:flex;align-items:center;gap:8px;padding:6px 4px;border-bottom:1px solid rgba(255,255,255,.08);flex-wrap:wrap}#msBox .ln .tx{flex:1;min-width:150px}#msBox .ln small{display:block;opacity:.75;font-size:12px}'+
    '#msBox .sw{display:inline-block;width:22px;height:22px;border:2px solid #0b0f0c;border-radius:4px;flex:none}#msBox .rslot{display:inline-flex;align-items:center;gap:6px;background:#14181c;border:2px dashed #777;border-radius:6px;padding:4px 8px;margin:3px;font-size:12px;cursor:pointer}#msBox .rslot.full{border-style:solid}'+
    '#msBox .stars{color:#f4c430;letter-spacing:2px}#msBox .scroll{overflow:auto;min-height:0}'+
    '#msBox canvas{width:100%;height:210px;background:#1b2a22;border-radius:8px;display:block}#msBox .acts{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}#msBox .acts button{font-size:15px;padding:8px 14px;min-width:110px}'+
    '#msBox .log{min-height:20px;text-align:center;font-size:14px;color:#ffe9a8}'+
    'body.touch #msBox .bk{padding:8px;gap:6px;max-height:98vh}body.touch #msBox canvas{height:130px}body.touch #msBox .hd b{font-size:16px}body.touch #msBox .acts button{min-width:80px;font-size:14px;padding:6px 10px}'+
    '@media (max-width:700px),(max-height:420px){#msBox .cols{grid-template-columns:1fr;overflow:visible}#msBox .bk{overflow:auto}#msBox canvas{height:120px}}'+
    '.msHunt{height:14px;border-radius:7px;background:#1b211d;border:2px solid #0b0f0c;overflow:hidden;margin:4px 0 8px}.msHunt i{display:block;height:100%;background:linear-gradient(90deg,#c8961a,#f4c430,#fff3b0)}');
  const box=document.createElement('div');box.id='msBox';box.hidden=true;document.body.appendChild(box);
  let mode='',sel={item:null},battle=null,raf=0,stageSel=1;
  function openBox(m){if(G.state!=='play')return false;
    if((m==='forge'||m==='fort')&&!unlocked()){G.toast(m==='forge'?'Die Meisterschmiede öffnet nach dem Sieg über den Schwarzen Magier.':'Die Festung gibt es nach dem Sieg über den Schwarzen Magier.');return false;}
    if(m==='arena'&&!paOpen()){G.toast('Die Begleiter-Arena öffnet, sobald du einen Begleiter hast.');return false;}
    if(m==='fort')stageSel=Math.min(F_STAGES,D().fort.best+1);
    mode=m;battle=null;box.className=m;draw();box.hidden=false;G.setState('modal');return true;}
  function closeBox(){if(box.hidden)return;box.hidden=true;battle=null;cancelAnimationFrame(raf);raf=0;if(G.state==='modal')G.setState('play');G.save&&G.save();}
  addEventListener('keydown',e=>{if(!box.hidden&&e.code==='Escape'){closeBox();e.preventDefault();}});
  const bt=(t,a,dis)=>'<button type="button" data-a="'+a+'"'+(dis?' disabled':'')+'>'+t+'</button>';
  const head=(title,res)=>'<div class="hd"><b>'+title+'</b><span class="res">'+res+'</span><span class="sp"></span>'+bt('Zu (Esc)','x')+'</div>';
  function draw(){try{box.innerHTML='<div class="bk">'+(mode==='forge'?drawForge():mode==='fort'?drawFort():drawArena())+'</div>';if(mode==='arena'&&battle)paintStart();}catch(e){err(e);}}
  box.addEventListener('click',e=>{const t=e.target.closest('[data-a]');if(!t){if(e.target===box&&!battle)closeBox();return;}if(t.disabled)return;const a=t.dataset.a.split(':');
    try{if(a[0]==='x'){closeBox();return;}
      if(a[0]==='it')sel.item=a[1];
      else if(a[0]==='ms')master(a[1]);
      else if(a[0]==='sock'){if(sel.item)socket(sel.item,a[1]);}
      else if(a[0]==='unsock')unsocket(a[1],+a[2]);
      else if(a[0]==='merge'){const n=mergeRunes(a[1]);if(n)G.toast('Verschmolzen! Neu: '+runeName(n)+'.');}
      else if(a[0]==='forgeRune')forgeRune();
      else if(a[0]==='build')build(a[1]);
      else if(a[0]==='start'){if(fortStart(+a[1]))return;}
      else if(a[0]==='stg')stageSel=clamp(stageSel+(+a[1]),1,Math.min(F_STAGES,D().fort.best+1));
      else if(a[0]==='pick')D().pa.sel=+a[1];
      else if(a[0]==='train')train(+a[1]);
      else if(a[0]==='fight')startBattle(a[1]==='f'?{friend:+a[2]}:{lg:+a[1],i:+a[2]});
      else if(a[0]==='do'){act(a[1]);return;}
      else if(a[0]==='back')battle=null;
    }catch(er){err(er);}if(!box.hidden)draw();});

  /* ---------- Meisterschmiede-Fenster ---------- */
  function drawForge(){const d=D(),its=items();if(!sel.item||!its.some(x=>x.key===sel.item))sel.item=(its.find(x=>x.ok)||its[0]||{}).key||null;
    let L='';for(const it of its){const l=msOf(it.key);L+='<div class="tl'+(sel.item===it.key?' sel':'')+(it.ok?'':' off')+'" data-a="it:'+it.key+'"><i style="'+(it.icon?'background-image:url('+it.icon+')':'background:'+it.col)+'"></i>'+esc(it.name)+(it.enh?' +'+it.enh:'')+(l?'<em>M'+l+'</em>':'')+'</div>';}
    const it=its.find(x=>x.key===sel.item);let R='';
    if(it){const l=msOf(it.key),c=MS_COST[l],why=canMaster(it.key);
      R+='<h4>'+esc(it.name)+' · '+esc(it.kind)+'</h4><div class="ln"><span class="tx">Meisterstufe <span class="stars">'+'★'.repeat(l)+'☆'.repeat(MS_MAX-l)+'</span><small>'+msEffect(it,l)+'</small></span></div>';
      if(l<MS_MAX)R+='<div class="ln"><span class="tx">Nächste Stufe: '+msEffect(it,l+1)+'<small>Kostet '+fmt(G.cp(c[0]))+' Münzen, '+c[1]+' Perlen, '+c[2]+' Boss-'+(c[2]>1?'Teile':'Teil')+(it.ok?'':' · '+it.why)+'</small></span>'+bt('Aufwerten','ms:'+it.key,!!why)+'</div>';
      if(it.weapon){const a=sockOf(it.key);R+='<h4>Runen-Plätze ('+a.length+' von 3)</h4>';
        if(!a.length)R+='<div class="ln"><span class="tx"><small>Mit Meisterstufe 1 bekommt die Waffe einen Runen-Platz, mit 3 zwei und mit 5 drei.</small></span></div>';
        else{R+='<div>';a.forEach((r,i)=>{R+=r?'<span class="rslot full" data-a="unsock:'+it.key+':'+i+'" title="Antippen: herausnehmen"><span class="sw" style="background:'+runeCol(r)+'"></span>'+esc(runeName(r))+' · raus</span>':'<span class="rslot">leer</span>';});R+='</div>';
          R+='<div class="ln"><span class="tx"><small>Tipp bei einer Rune auf „Einsetzen“. Sie kommt in den nächsten freien Platz.</small></span></div>';}}}
    else R+='<div class="ln"><span class="tx">Du hast noch nichts zum Aufwerten.<small>Schwerter und Bögen ab Verstärkung +'+MS_NEED_ENH+' und legendäre Teile gehen hier.</small></span></div>';
    let RU='';const ids=Object.keys(d.runes).filter(k=>d.runes[k]>0).sort();
    for(const r of ids)RU+='<div class="ln"><span class="sw" style="background:'+runeCol(r)+'"></span><span class="tx">'+esc(runeName(r))+' × '+d.runes[r]+'<small>'+esc(runeTxt(r))+'</small></span>'+(it&&it.weapon&&slotsOf(it.key)?bt('Einsetzen','sock:'+r):'')+(+r.slice(-1)<3?bt('3 verschmelzen','merge:'+r,d.runes[r]<3):'')+'</div>';
    if(!RU)RU='<div class="ln"><span class="tx">Noch keine Runen.<small>Runen gibt es vom Festungs-Sturm, aus der Begleiter-Arena, selten von Zombies, oder du schmiedest eine.</small></span></div>';
    const rf=RUNE_FORGE;
    return head('Meisterschmiede','Münzen '+fmt(G.S.coins)+' · Perlen '+pearls()+' · Boss-Teile '+bossParts()+' · Kristall '+G.matCount('kristall'))+
      '<div class="cols"><div class="col scroll"><h4>Deine Ausrüstung</h4><div class="grid">'+(L||'<span>Leer</span>')+'</div></div><div class="col scroll">'+R+
      '<h4>Deine Runen</h4>'+RU+'<div class="ln"><span class="tx">Rune schmieden<small>Eine zufällige Rune der Stufe I für '+fmt(G.cp(rf[0]))+' Münzen, '+rf[1]+' Perlen und '+rf[2]+' Kristalle.</small></span>'+bt('Schmieden','forgeRune',pearls()<rf[1]||G.matCount('kristall')<rf[2]||G.S.coins<G.cp(rf[0]))+'</div></div></div>';}

  /* ---------- Festungs-Fenster ---------- */
  function drawFort(){const f=D().fort;stageSel=clamp(stageSel,1,Math.min(F_STAGES,f.best+1));
    let h=head('Lager-Festung','Bester Sturm: Stufe '+f.best+' · Siege '+f.wins+' · Münzen '+fmt(G.S.coins));
    let A='<div class="col scroll"><h4>Ausbauen</h4>';
    for(const id in BUILD){const B=BUILD[id],lv=f[id]|0,c=buildPrice(id),why=buildWhy(id);
      A+='<div class="ln"><span class="sw" style="background:'+B.col+'"></span><span class="tx">'+B.name+' · Stufe '+lv+' von '+B_MAX+'<small>'+B.txt+(c?' Kostet '+fmt(G.cp(c[0]))+' Münzen, '+matsTxt(c[1])+'.':'')+'</small></span>'+(c?bt('Bauen','build:'+id,!!why):bt('Fertig','x',true))+'</div>';}
    const mul=F_STAGE_MUL(stageSel),why=fortWhy();
    A+='</div>';
    h+='<div class="cols"><div class="col scroll"><h4>Sturm starten</h4><div class="ln"><span class="tx">So geht es<small>'+F_WAVES+' Zombiewellen und eine Bosswelle laufen zur Mauer. Bleib im Lager und schlag sie über den Zaun. Fällt die Mauer, ist der Sturm verloren.</small></span></div>'+
      '<div class="ln"><span class="tx">Mauer-Leben: '+fmt(wallMax())+'<small>Türme: '+(f.tower?Math.min(4,2+Math.floor(f.tower/2))+' Stück':'keine')+' · Stachelgraben: '+(f.trap?'Stufe '+f.trap:'keiner')+' · Stacheltor: '+(f.gate?'Stufe '+f.gate:'keins')+'</small></span></div>'+
      '<div class="ln"><span class="tx">Stufe '+stageSel+' · Zombies '+String(Math.round(mul*100)/100).replace('.',',')+'-mal so stark<small>Belohnung: Münzen, Meister-Teile, eine Rune und EP. Neue Stufen schaltest du mit Siegen frei.</small></span>'+bt('−','stg:-1',stageSel<=1)+bt('+','stg:1',stageSel>=Math.min(F_STAGES,f.best+1))+'</div>'+
      '<div class="acts">'+bt('Sturm starten','start:'+stageSel,!!why)+'</div>'+(why?'<div class="log">'+esc(why)+'</div>':'')+'</div>'+A+'</div>';
    return h;}

  /* ---------- Begleiter-Arena ---------- */
  function kindOf(k){const c=sh('companions');return c&&c.KINDS?c.KINDS.find(q=>q.id===k):null;}
  function petImg(k){try{const c=sh('companions');return c&&c.petUrl?c.petUrl(k):'';}catch(e){return '';}}
  const paLv=id=>Math.max(1,D().pa.lv[id]|0);
  function statsOf(r,s,L,bon){return{hp:Math.round(60+22*r+8*s+7*L),atk:Math.round(10+4*r+2*s+1.7*L),def:Math.round(3+2*r+s+.8*L),bon:SPECIAL[bon]?bon:'fight'};}
  function fighter(p){const K=kindOf(p.k)||{name:p.k,rar:0,bon:'fight'},L=paLv(p.id);return Object.assign({name:K.name,lv:L,img:petImg(p.k),k:p.k,id:p.id},statsOf(K.rar,p.s|0,L,K.bon));}
  function foeOf(lg,i){const f=LEAGUES[lg].foes[i],s=Math.min(5,lg);
    if(f.p){const K=kindOf(f.p)||{name:f.p,rar:1,bon:'fight'};return Object.assign({name:f.boss||'Nachbars '+K.name,lv:f.lv,img:petImg(f.p),k:f.p},statsOf(K.rar,s,f.lv,K.bon));}
    const Z=ZA[f.z],st=statsOf(Z.r,s,f.lv,Z.bon);if(f.boss)st.hp=Math.round(st.hp*1.25);return Object.assign({name:f.boss||Z.name,lv:f.lv,za:f.z},st);}
  function curPet(){const L=compList();if(!L.length)return null;const d=D().pa;return L.find(p=>p.id===d.sel)||L[0];}
  function dayReset(){const d=D().pa;if(d.day!==dayKey()){d.day=dayKey();d.free=0;}return d;}
  function train(id){const d=dayReset(),p=compList().find(q=>q.id===id);if(!p)return false;const L=paLv(id);if(L>=PA_MAXLV){G.toast('Mehr geht nicht. Stufe '+PA_MAXLV+'.');return false;}
    if(d.free<PA_FREE)d.free++;else if(!G.pay(G.cp(PA_TRAIN_COST(L))))return false;
    giveTp(id,PA_TP);return true;}
  function giveTp(id,n){const d=D().pa;let L=paLv(id),tp=(d.tp[id]|0)+n,up=0;while(L<PA_MAXLV&&tp>=PA_NEED(L)){tp-=PA_NEED(L);L++;up++;}d.lv[id]=L;d.tp[id]=L>=PA_MAXLV?0:tp;
    const K=kindOf((compList().find(q=>q.id===id)||{}).k);if(up)G.toast((K?K.name:'Dein Begleiter')+' ist jetzt Stufe '+L+'!');else G.beep(660,.08,'triangle',.04);return up;}
  function drawArena(){const d=dayReset(),L=compList();
    const h=head('Begleiter-Arena','Rang: '+RANKS[Math.min(RANKS.length-1,d.champs)]+' · Pokale '+d.cups+' · Siege '+d.wins);
    if(battle)return h+drawBattle();
    const me=curPet();
    let T='';for(const p of L){const f=fighter(p);T+='<div class="tl'+(me&&me.id===p.id?' sel':'')+'" data-a="pick:'+p.id+'"><i style="background-image:url('+f.img+')"></i>'+esc(f.name)+'<em>'+f.lv+'</em></div>';}
    let R='';
    if(me){const f=fighter(me),free=PA_FREE-d.free;
      R+='<div class="ln"><span class="tx">'+esc(f.name)+' · Stufe '+f.lv+'<small>Leben '+f.hp+' · Angriff '+f.atk+' · Abwehr '+f.def+' · Spezial: '+SPECIAL[f.bon][0]+' ('+SPECIAL_TXT[f.bon]+')</small><small>Training '+(f.lv>=PA_MAXLV?'fertig':(d.tp[me.id]|0)+' von '+PA_NEED(f.lv))+'</small></span>'+
        bt(free>0?'Trainieren (frei '+free+')':'Trainieren ('+fmt(G.cp(PA_TRAIN_COST(f.lv)))+')','train:'+me.id,f.lv>=PA_MAXLV)+'</div>';}
    for(let lg=0;lg<LEAGUES.length;lg++){if(lg>d.champs)break;const Lg=LEAGUES[lg];R+='<h4 style="color:'+Lg.col+'">'+Lg.name+'</h4>';
      Lg.foes.forEach((q,i)=>{const fo=foeOf(lg,i),won=!!d.beat[lg+':'+i],locked=q.boss&&!Lg.foes.every((x,j)=>x.boss||d.beat[lg+':'+j]);
        R+='<div class="ln"><span class="sw" style="background:'+(q.boss?Lg.col:'#56615a')+'"></span><span class="tx">'+esc(fo.name)+(q.boss?' (Champion)':'')+' · Stufe '+fo.lv+(won?' · besiegt':'')+'<small>'+(locked?'Besiege erst die anderen in dieser Liga.':'Leben '+fo.hp+' · Angriff '+fo.atk+' · Abwehr '+fo.def)+'</small></span>'+bt('Kämpfen','fight:'+lg+':'+i,!me||locked)+'</div>';});}
    if(L.length>1&&me){R+='<h4>Freundschaftskampf</h4>';for(const p of L){if(p.id===me.id)continue;const f=fighter(p);R+='<div class="ln"><span class="tx">'+esc(f.name)+' · Stufe '+f.lv+'<small>Deine Begleiter üben gegeneinander. Beide bekommen Training.</small></span>'+bt('Üben','fight:f:'+p.id)+'</div>';}}
    if(!L.length)R+='<div class="ln"><span class="tx">Du hast noch keinen Begleiter.<small>Begleiter-Eier gibt es im Shop unter „Begleiter“.</small></span></div>';
    return h+'<div class="cols"><div class="col scroll"><h4>Dein Kämpfer</h4><div class="grid">'+T+'</div></div><div class="col scroll">'+R+'</div></div>';}
  /* Kampf */
  function startBattle(o){const me=curPet();if(!me)return false;const A=fighter(me);let B,info;
    if(o.friend!=null){const p=compList().find(q=>q.id===o.friend);if(!p||p.id===me.id)return false;B=fighter(p);info={friend:p.id};}
    else{const Lg=LEAGUES[o.lg];if(!Lg||!Lg.foes[o.i]||o.lg>D().pa.champs)return false;const q=Lg.foes[o.i];
      if(q.boss&&!Lg.foes.every((x,j)=>x.boss||D().pa.beat[o.lg+':'+j]))return false;B=foeOf(o.lg,o.i);info={lg:o.lg,i:o.i,boss:!!q.boss};}
    for(const f of[A,B]){f.max=f.hp;f.cd=0;f.guard=0;f.dodge=false;f.crit=false;f.weak=0;f.burn=0;}
    battle={A,B,info,turn:'A',log:'Du bist dran! Was soll '+A.name+' tun?',treats:2,fx:[],shake:{A:0,B:0},lunge:{A:0,B:0},over:false,t:0};
    return true;}
  const side=f=>f===battle.A?'A':'B';
  function fx(f,txt,col){battle.fx.push({s:side(f),txt,col,t:1});}
  function hit(src,dst,mul){let m=mul;const crit=src.crit||Math.random()<.1;src.crit=false;if(crit)m*=1.5;
    if(dst.dodge){dst.dodge=false;fx(dst,'Ausgewichen!','#9fe0ff');return 0;}
    const def=dst.def*(dst.weak>0?.5:1);let d=Math.max(1,Math.round(src.atk*m*rnd(.9,1.1)-def*.5));
    if(dst.guard){d=Math.max(1,Math.round(d*(1-dst.guard)));dst.guard=0;}
    dst.hp=Math.max(0,dst.hp-d);fx(dst,(crit?'Volltreffer! ':'')+'-'+d,crit?'#ffb14a':'#ffd9d6');battle.shake[side(dst)]=.35;battle.lunge[side(src)]=.3;return d;}
  function special(src,dst){const b=src.bon,S=SPECIAL[b];src.cd=3;
    if(b==='speed'){hit(src,dst,S[1]);if(dst.hp>0)hit(src,dst,S[1]);}
    else if(b==='collect'){src.crit=true;fx(src,'Schnüffelt...','#fff3b0');}
    else if(b==='heal'){const h=Math.round(src.max*.3);src.hp=Math.min(src.max,src.hp+h);fx(src,'+'+h,'#8f8');}
    else if(b==='xp'){dst.weak=2;fx(dst,'Abwehr halb!','#bf7dff');}
    else if(b==='drop'){src.dodge=true;fx(src,'Buddelt sich ein','#d9c08a');}
    else if(b==='guard'){src.guard=.7;fx(src,'Schutzschild!','#9fd8ff');}
    else if(b==='dmg'){hit(src,dst,S[1]);dst.burn=2;}
    else hit(src,dst,S[1]||1.4);
    return S[0];}
  function act(a){const B=battle;if(!B||B.over||B.turn!=='A')return false;const me=B.A,fo=B.B;let msg='';
    if(a==='atk'){hit(me,fo,1);msg=me.name+' greift an!';}
    else if(a==='sp'){if(me.cd>0)return false;msg=me.name+': '+special(me,fo)+'!';}
    else if(a==='def'){me.guard=.5;const h=Math.round(me.max*.05);me.hp=Math.min(me.max,me.hp+h);fx(me,'Abwehr','#9fd8ff');msg=me.name+' wehrt ab.';}
    else if(a==='treat'){if(B.treats<=0)return false;B.treats--;const h=Math.round(me.max*.4);me.hp=Math.min(me.max,me.hp+h);fx(me,'Leckerli +'+h,'#8f8');msg=me.name+' frisst ein Leckerli.';}
    else return false;
    if(me.cd>0&&a!=='sp')me.cd--;
    B.log=msg;tickBurn(fo);
    if(endCheck()){redrawBattle();return true;}
    B.turn='B';redrawBattle();
    setTimeout(()=>{try{if(battle!==B||B.over)return;foeTurn();if(!endCheck()){B.turn='A';B.log+=' Du bist dran!';}redrawBattle();}catch(e){err(e);}},B.fast?0:850);
    return true;}
  function tickBurn(f){if(f.burn>0){f.burn--;const d=Math.max(1,Math.round(f.max*.05));f.hp=Math.max(0,f.hp-d);fx(f,'brennt -'+d,'#ff8a3a');}if(f.weak>0)f.weak--;}
  function foeTurn(){const B=battle,fo=B.B,me=B.A;let msg;
    if(fo.cd<=0&&Math.random()<.5)msg=fo.name+': '+special(fo,me)+'!';
    else if(fo.hp<fo.max*.25&&!fo.healed&&Math.random()<.5){fo.healed=true;const h=Math.round(fo.max*.25);fo.hp=Math.min(fo.max,fo.hp+h);fx(fo,'+'+h,'#8f8');msg=fo.name+' ruht sich kurz aus.';}
    else{hit(fo,me,1);msg=fo.name+' greift an!';}
    if(fo.cd>0)fo.cd--;tickBurn(me);B.log=msg;}
  function endCheck(){const B=battle;if(B.over)return true;if(B.A.hp>0&&B.B.hp>0)return false;B.over=true;const won=B.B.hp<=0&&B.A.hp>0,d=D().pa,info=B.info;
    if(info.friend!=null){giveTp(B.A.id,10);giveTp(info.friend,10);B.log=(won?B.A.name:B.B.name)+' gewinnt das Üben!';B.res='Beide bekommen 10 Trainingspunkte.';B.won=won;return true;}
    if(won){d.wins++;const key=info.lg+':'+info.i,first=!d.beat[key];d.beat[key]=1;const coins=Math.round(300*(1+info.lg)*(1+G.S.level/20));G.addCoins(coins);
      let r='+'+fmt(coins)+' Münzen';if(first){d.cups++;r+=', +1 Pokal';}
      const up=giveTp(B.A.id,30+10*info.lg);if(up)r+=', jetzt Stufe '+paLv(B.A.id);
      if(info.boss&&first){d.champs=Math.max(d.champs,info.lg+1);G.mat('mteil',1);r+=', +1 Meister-Teil, neuer Rang: '+RANKS[Math.min(RANKS.length-1,d.champs)];
        if(info.lg>=1)r+=', '+runeName(addRune(pick(RUNE_IDS)+(info.lg>=3?2:1),1,true));G.banner('Neuer Rang!');}
      album('ms_pa1');if(d.champs>=LEAGUES.length)album('ms_pa5');
      B.log=B.A.name+' gewinnt!';B.res=r;G.SND.quest&&G.SND.quest();}
    else{giveTp(B.A.id,10);B.log=B.A.name+' hat verloren. Trainier weiter!';B.res='+10 Trainingspunkte';}
    B.won=won;G.save();return true;}
  function drawBattle(){const B=battle,me=B.A;
    const acts=B.over?bt('Zurück','back')+bt('Noch einmal','fight:'+(B.info.friend!=null?'f:'+B.info.friend:B.info.lg+':'+B.info.i)):
      bt('Angriff','do:atk',B.turn!=='A')+bt(SPECIAL[me.bon][0]+(me.cd>0?' ('+me.cd+')':''),'do:sp',B.turn!=='A'||me.cd>0)+bt('Abwehr','do:def',B.turn!=='A')+bt('Leckerli ('+B.treats+')','do:treat',B.turn!=='A'||B.treats<=0);
    return '<canvas id="msCv" width="760" height="230"></canvas><div class="log" id="msLog">'+esc(B.log)+(B.res?'<br>'+esc(B.res):'')+'</div><div class="acts" id="msActs">'+acts+'</div>';}
  function redrawBattle(){if(!battle||box.hidden)return;const l=document.getElementById('msLog'),a=document.getElementById('msActs');if(!l||!a){draw();return;}
    const tmp=document.createElement('div');tmp.innerHTML=drawBattle();l.innerHTML=tmp.querySelector('#msLog').innerHTML;a.innerHTML=tmp.querySelector('#msActs').innerHTML;}
  const imgCache={};function img(u){if(!u)return null;let i=imgCache[u];if(!i){i=imgCache[u]=new Image();i.src=u;}return i.complete&&i.naturalWidth?i:null;}
  function paintStart(){cancelAnimationFrame(raf);let last=performance.now();const loop=now=>{const dt=Math.min(.05,(now-last)/1000);last=now;if(!battle||box.hidden){raf=0;return;}try{paint(dt);}catch(e){err(e);}raf=requestAnimationFrame(loop);};raf=requestAnimationFrame(loop);}
  function paint(dt){const cv=document.getElementById('msCv');if(!cv||!battle)return;const g=cv.getContext('2d'),W=cv.width,H=cv.height,B=battle;B.t+=dt;
    const sky=g.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#2d4a5a');sky.addColorStop(1,'#1b2a22');g.fillStyle=sky;g.fillRect(0,0,W,H);
    g.fillStyle='#3a5a32';g.fillRect(0,H*.72,W,H*.28);g.fillStyle='#c9a86a';g.beginPath();g.ellipse(W/2,H*.8,W*.42,H*.13,0,0,6.283);g.fill();
    for(const s of['A','B']){B.shake[s]=Math.max(0,B.shake[s]-dt);B.lunge[s]=Math.max(0,B.lunge[s]-dt);}
    const pos={A:W*.27,B:W*.73};
    for(const s of['A','B']){const f=B[s],dir=s==='A'?1:-1,x=pos[s]+dir*Math.sin(B.lunge[s]/.3*Math.PI)*40+(B.shake[s]>0?Math.sin(B.t*80)*5:0),y=H*.78+Math.sin(B.t*3+(s==='A'?0:1))*2,sz=H*.5;
      g.save();g.globalAlpha=f.hp<=0?.35:1;
      if(f.img){const im=img(f.img);if(im){g.translate(x,y);if(s==='B')g.scale(-1,1);g.drawImage(im,-sz/2,-sz,sz,sz);}}
      else drawZA(g,f.za,x,y,sz*.5,s==='A'?1:-1,B.t);
      g.restore();
      if(f.guard){g.strokeStyle='rgba(159,216,255,.7)';g.lineWidth=3;g.beginPath();g.arc(x,y-sz*.45,sz*.55,0,6.283);g.stroke();}
      const bx=s==='A'?16:W-246,by=12;g.fillStyle='rgba(0,0,0,.55)';g.fillRect(bx,by,230,44);g.fillStyle='#fff';g.font='bold 15px sans-serif';g.textAlign='left';g.fillText(f.name.slice(0,22)+'  Stufe '+f.lv,bx+8,by+17);
      g.fillStyle='#333';g.fillRect(bx+8,by+25,214,12);const p=f.hp/f.max;g.fillStyle=p>.5?'#5fd25a':p>.25?'#f4c430':'#e0453c';g.fillRect(bx+8,by+25,214*p,12);g.fillStyle='#fff';g.font='11px sans-serif';g.fillText(f.hp+' / '+f.max,bx+10,by+35);}
    for(let i=B.fx.length-1;i>=0;i--){const e=B.fx[i];e.t-=dt*.8;if(e.t<=0){B.fx.splice(i,1);continue;}g.globalAlpha=Math.min(1,e.t*2);g.fillStyle=e.col;g.font='bold 20px sans-serif';g.textAlign='center';g.fillText(e.txt,pos[e.s],H*.4-(1-e.t)*30);g.globalAlpha=1;}
    if(B.over){g.fillStyle='rgba(0,0,0,.35)';g.fillRect(0,H*.38,W,40);g.fillStyle='#f4c430';g.font='bold 24px sans-serif';g.textAlign='center';g.fillText(B.won?'Gewonnen!':'Verloren',W/2,H*.38+28);}}
  /* Zombie-Tiere, mit Formen gemalt */
  function drawZA(g,id,x,y,s,dir,t){const Z=ZA[id]||ZA.ratte,c=Z.c,bw=Z.b[0]*s,bh=Z.b[1]*s,step=Math.sin(t*6)*s*.06,by=-s*.32;
    g.save();g.translate(x,y);g.scale(dir,1);
    g.fillStyle='#2a3a22';for(const lx of[-.55,-.2,.2,.55])g.fillRect(lx*bw-s*.07,by+(lx>0?step:-step),s*.14,-by);
    if(Z.tail==='thin'){g.strokeStyle=c;g.lineWidth=s*.07;g.beginPath();g.moveTo(-bw*.9,by-bh*.6);g.quadraticCurveTo(-bw*1.5,by-bh*1.2,-bw*1.3,by-bh*1.7+Math.sin(t*4)*s*.1);g.stroke();}
    if(Z.tail==='bushy'){g.fillStyle=c;g.beginPath();g.ellipse(-bw*1.05,by-bh*.9,s*.22,s*.45,-.8+Math.sin(t*4)*.15,0,6.283);g.fill();}
    if(Z.tail==='puff'){g.fillStyle='#e8eadf';g.beginPath();g.arc(-bw*.95,by-bh*.7,s*.16,0,6.283);g.fill();}
    if(Z.tail==='feder'){g.fillStyle='#5a6a4a';g.beginPath();g.moveTo(-bw*.8,by-bh*.8);g.lineTo(-bw*1.4,by-bh*1.7);g.lineTo(-bw*1.05,by-bh*.5);g.fill();}
    if(Z.x==='arme'){g.strokeStyle=c;g.lineWidth=s*.12;for(let k=0;k<5;k++){g.beginPath();g.moveTo(-bw*.6+k*bw*.3,by-bh*.3);g.quadraticCurveTo(-bw*.7+k*bw*.32+Math.sin(t*3+k)*s*.15,-s*.05,-bw*.55+k*bw*.3,0);g.stroke();}}
    g.fillStyle=c;g.beginPath();g.ellipse(0,by-bh*.55,bw,bh*.62,0,0,6.283);g.fill();
    g.fillStyle='rgba(60,90,40,.55)';g.beginPath();g.ellipse(-bw*.3,by-bh*.7,bw*.25,bh*.18,.4,0,6.283);g.fill();
    if(Z.x==='fluegel'){g.fillStyle='#5a6a5a';g.beginPath();g.moveTo(-bw*.2,by-bh);g.lineTo(-bw*.9,by-bh*2.1-Math.sin(t*8)*s*.2);g.lineTo(bw*.3,by-bh*1.05);g.fill();}
    const hx=bw*.85,hy=by-bh*1.05,hr=s*.42*(id==='krake'?1.3:1);
    g.fillStyle=Z.ears==='kamm'?'#c0504a':c;
    if(Z.ears==='long'){g.beginPath();g.ellipse(hx-hr*.3,hy-hr*1.3,hr*.2,hr*.7,-.2,0,6.283);g.ellipse(hx+hr*.2,hy-hr*1.3,hr*.2,hr*.7,.2,0,6.283);g.fill();}
    if(Z.ears==='point'){g.beginPath();g.moveTo(hx-hr*.7,hy-hr*.5);g.lineTo(hx-hr*.45,hy-hr*1.4);g.lineTo(hx-hr*.1,hy-hr*.7);g.moveTo(hx+hr*.1,hy-hr*.7);g.lineTo(hx+hr*.45,hy-hr*1.4);g.lineTo(hx+hr*.7,hy-hr*.5);g.fill();}
    if(Z.ears==='round'){g.beginPath();g.arc(hx-hr*.6,hy-hr*.75,hr*.32,0,6.283);g.arc(hx+hr*.6,hy-hr*.75,hr*.32,0,6.283);g.fill();}
    if(Z.ears==='kamm'){g.beginPath();g.arc(hx-hr*.2,hy-hr*.95,hr*.22,0,6.283);g.arc(hx+hr*.15,hy-hr*1.05,hr*.25,0,6.283);g.fill();}
    g.fillStyle=c;g.beginPath();g.arc(hx,hy,hr,0,6.283);g.fill();
    if(Z.x==='schnabel'){g.fillStyle='#e0a030';g.beginPath();g.moveTo(hx+hr*.85,hy-hr*.1);g.lineTo(hx+hr*1.5,hy+hr*.1);g.lineTo(hx+hr*.85,hy+hr*.3);g.fill();}
    else{g.fillStyle='rgba(30,40,25,.5)';g.beginPath();g.ellipse(hx+hr*.75,hy+hr*.2,hr*.32,hr*.22,0,0,6.283);g.fill();}
    if(Z.x==='zahn'){g.fillStyle='#f4f1e8';g.beginPath();g.moveTo(hx+hr*.7,hy+hr*.35);g.lineTo(hx+hr*.85,hy-hr*.1);g.lineTo(hx+hr*.95,hy+hr*.4);g.fill();}
    const ey=Z.x==='augen'?hy-hr*.75:hy-hr*.2,er=hr*(Z.x==='augen'?.28:.18);
    for(const ex of[hx+hr*.05,hx+hr*.5]){g.fillStyle='#fff';g.beginPath();g.arc(ex,ey,er,0,6.283);g.fill();g.fillStyle='#d01a1a';g.beginPath();g.arc(ex+er*.25,ey,er*.55,0,6.283);g.fill();}
    g.strokeStyle='#1b1b1b';g.lineWidth=Math.max(1,s*.04);g.beginPath();g.moveTo(hx+hr*.2,hy+hr*.5);for(let k=1;k<=4;k++)g.lineTo(hx+hr*.2+k*hr*.12,hy+hr*.5+(k%2?hr*.1:0));g.stroke();
    if(Z.x==='krone'){g.fillStyle='#f4c430';g.beginPath();g.moveTo(hx-hr*.6,hy-hr*.8);for(let k=0;k<=4;k++)g.lineTo(hx-hr*.6+k*hr*.3,hy-hr*(k%2?1.05:1.5));g.lineTo(hx+hr*.6,hy-hr*.8);g.fill();}
    g.restore();}

  /* ======================= 100-%-Jagd ======================= */
  const BOSS_SKIP={BR5d:1,SMAGF:1};
  function killedType(k){const pr=modData('progress'),dy=modData('diary'),al=sh('album');
    return !!((pr&&pr.kills&&pr.kills[k]>0)||(dy&&dy.kill&&dy.kill[k]>0)||(al&&al.has&&al.has('z_'+k)));}
  function huntCats(){const out=[],S=G.S;
    const add=(id,name,items)=>{if(items&&items.length)out.push({id,name,items});};
    try{const al=sh('album'),dy=modData('diary');const ws=[];G.WORLDS.forEach((w,i)=>{if(!w||!w.name||/test/i.test(w.name)||!(i<6||w.main))return;
        ws.push({n:w.name,got:i===0||S.world===i||!!(al&&al.has('w'+i))||!!(dy&&dy.place&&dy.place[w.name])||!!S['visited'+(i+1)]});});add('welt','Welten',ws);}catch(e){err(e);}
    try{const bs={},zs={};for(const k in G.ZT){const t=G.ZT[k];if(!t||!t.name||BOSS_SKIP[k])continue;const tg=(t.size||1)>=1.5?bs:zs;tg[t.name]=tg[t.name]||killedType(k);}
      try{const mm=sh('masmia');if(mm&&mm.won())bs['Schwarzer Magier']=true;}catch(e){}
      add('boss','Bosse',Object.keys(bs).map(n=>({n,got:bs[n]})));add('zomb','Zombie-Lexikon',Object.keys(zs).map(n=>({n,got:zs[n]})));}catch(e){err(e);}
    try{const al=sh('album');if(al){const L=al.list().filter(s=>!s.glitter&&s.id!=='ms_gold');add('stick','Sticker',L.map(s=>({n:s.name,got:al.has(s.id)})));}}catch(e){err(e);}
    try{add('ach','Erfolge',G.ACH.filter(a=>a[0]!=='ms_100').map(a=>({n:a[1],got:!!(S.ach&&S.ach[a[0]])})));}catch(e){err(e);}
    try{const cb=sh('cookbook');if(cb){const d=cb.data();add('rez','Rezepte',cb.DISH.map(r=>({n:r.name,got:!!(d.cooked&&d.cooked[r.id])})));}}catch(e){err(e);}
    try{if(sh('fishing')){const fi=modData('fishing'),c=(fi&&fi.caught)||{};const ids=Object.keys(c).length?Object.keys(c):['rotauge','barsch','hecht','goldfisch','zombie'];
        const nm={rotauge:'Rotauge',barsch:'Barsch',hecht:'Hecht',goldfisch:'Goldfisch',zombie:'Zombiefisch'};add('fisch','Fische',ids.map(id=>({n:nm[id]||id,got:c[id]>0})));}}catch(e){err(e);}
    try{const dy=sh('diary');if(dy){const it=[];for(const ch of dy.chapters())for(const x of ch.items)it.push({n:ch.t+': '+(x.got?x.name:'???'),got:!!x.got});add('tage','Tagebuch',it);}}catch(e){err(e);}
    try{const se=sh('secrets');if(se){const d=se.data(),it=[];for(let i=1;i<=12;i++)it.push({n:'Versteckte Truhe '+i,got:(d.chests|0)>=i});it.push({n:'Rissigen Felsen aufbrechen',got:(d.broke|0)>0},{n:'Schatz mit Schatzkarte ausgraben',got:(d.dug|0)>0});add('geh','Geheimnisse',it);}}catch(e){err(e);}
    try{const uw=sh('underwater');if(uw&&typeof uw.data==='function'){const d=uw.data(),it=[{n:'Tauchausrüstung',got:!!d.gear},{n:'Versunkenes Berzom',got:!!d.hub}];(uw.BOSSES||[]).forEach((b,i)=>it.push({n:b.name,got:!!(d.boss&&d.boss[i])}));add('uw','Unterwasser',it);}}catch(e){err(e);}
    try{const mm=sh('masmia');if(mm)add('mas','Masmia',[{n:'Der Schwarze Magier ist besiegt',got:!!mm.won()}]);}catch(e){err(e);}
    try{const lg=sh('legend');if(lg&&lg.ITEMS)add('leg','Legendäre Teile',Object.keys(lg.ITEMS).map(id=>({n:lg.has(id)?lg.ITEMS[id].name:'??? ('+lg.ITEMS[id].kind+')',got:lg.has(id)})));}catch(e){err(e);}
    try{const d=D();add('meister','Meister',[{n:'Eine Meisterstufe',got:Object.values(d.ms).some(v=>v>0)},{n:'Festung: Sturm Stufe 1',got:d.fort.best>=1},{n:'Begleiter-Arena: erster Pokal',got:d.pa.cups>0}]);}catch(e){err(e);}
    return out;}
  function huntPct(cats){cats=cats||huntCats();if(!cats.length)return 0;let s=0,all=true;for(const c of cats){const g=c.items.filter(i=>i.got).length;s+=g/c.items.length;if(g<c.items.length)all=false;}return all?100:Math.min(99,Math.floor(s/cats.length*100));}
  let huntT=3;
  function hunterTick(dt){huntT-=dt;if(huntT>0)return;huntT=6;const d=D(),p=huntPct();if(p>d.hunt.best)d.hunt.best=p;
    if(p>=100&&!d.hunt.gold){d.hunt.gold=true;d.hunt.wear=true;G.banner('100 %!');G.toast('Du hast alles geschafft! Du bekommst das goldene Ritter-Outfit.');album('ms_gold');G.SND.quest&&G.SND.quest();G.save();}}
  function huntSection(){const cats=huntCats(),p=huntPct(cats),d=D();if(p>d.hunt.best)d.hunt.best=p;
    let h=G.grp('100-%-Jagd · Fortschrittsbuch · '+p+' % geschafft')+'<div class="msHunt"><i style="width:'+p+'%"></i></div>';
    h+=G.row(d.hunt.gold,G.swt('#f4c430'),'Goldenes Ritter-Outfit',d.hunt.gold?'Gehört dir. Du kannst es an- und ausziehen.':'Belohnung bei 100 %. Jeder Bereich zählt gleich viel.',d.hunt.gold?G.act(d.hunt.wear?'Ausziehen':'Anziehen','mastery:wear'):'');
    for(const c of cats){const g=c.items.filter(i=>i.got).length,miss=c.items.filter(i=>!i.got);
      h+=G.row(g>=c.items.length,G.swt(g>=c.items.length?'#f4c430':'#56615a'),esc(c.name)+' · '+g+' von '+c.items.length,miss.length?'Es fehlt: '+esc(miss.slice(0,6).map(i=>i.n).join(', '))+(miss.length>6?' und '+(miss.length-6)+' weitere':''):'Alles geschafft!','');}
    return h;}

  /* Goldenes Ritter-Outfit (nur die eigene Figur) */
  HOOK.heroDraw.push((mesh,base,h)=>{if(!h||!h.me)return;const d=D();if(!d.hunt.gold||!d.hunt.wear)return;
    const B=(m,x0,y0,z0,x1,y1,z1,c)=>mesh.box(m,x0,y0,z0,x1,y1,z1,c);
    B(base,-.3,2.0,-.3,.3,2.13,.3,GOLD);B(base,-.3,1.52,-.31,.3,2.05,-.25,GOLD2);B(base,-.31,1.55,-.28,-.265,2.08,.27,GOLD);B(base,.265,1.55,-.28,.31,2.08,.27,GOLD);
    B(base,-.3,1.92,.26,.3,2.03,.31,GOLD);B(base,-.03,1.62,.26,.03,1.92,.3,GOLD2);B(base,-.04,2.13,-.26,.04,2.36,.18,[.85,.15,.12]);
    const f=h.look&&h.look.g==='f',bw=(f?.27:.3)+.03;B(base,-bw,.95,-.19,bw,1.52,.19,GOLD);B(base,-bw-.01,.75,-.18,bw+.01,.92,.18,GOLD2);B(base,-.08,1.15,.19,.08,1.32,.205,[.85,.15,.12]);
    const walk=h.walk||0,ps=h.pose||null,sw=h.swing>0?Math.sin(h.swing*Math.PI):0,it=h.item;
    for(const sd of[-1,1]){const ax=sd*(f?.39:.41);B(base,ax-.15,1.36,-.16,ax+.15,1.56,.16,GOLD);
      const lm=M.mul(base,M.mul(M.tr(sd*.15,.75,0),M.rx(h.sit?-1.45:ps?(sd<0?ps.rl||0:ps.ll||0):sd*walk)));B(lm,-.14,-.58,-.14,.14,-.12,.14,GOLD);
      const right=sd<0,ang=ps&&(right?ps.ra:ps.la)!==undefined?(right?ps.ra:ps.la):right?(it==='bow'?-1.45:-.25-sw*1.5):-sd*walk*.7;
      const am=M.mul(base,M.mul(M.tr(ax,1.42,0),M.rx(ang)));B(am,-.115,-.5,-.115,.115,-.22,.115,GOLD2);}
  });

  /* ======================= Reiter (an bestehende angehängt) ======================= */
  function forgeTab(){if(!unlocked()&&!Object.keys(D().ms).length)return '';const d=D(),n=Object.values(d.ms).filter(v=>v>0).length,rn=Object.values(d.runes).reduce((a,b)=>a+b,0);
    return G.grp('Meisterschmiede · '+n+(n===1?' Teil':' Teile')+' mit Meisterstufe · '+rn+(rn===1?' Rune':' Runen'))+
      G.row(n>0,G.swt('#e0b040'),'Meisterstufen und Runen','Die Meisterschmiede steht im Lager. Bezahlt wird mit Münzen, Perlen ('+pearls()+') und Boss-Teilen ('+bossParts()+').','');}
  function campTab(){if(!unlocked())return '';const f=D().fort;
    return G.grp('Lager-Festung · bester Sturm Stufe '+f.best)+G.row(f.best>0,G.swt('#9aa0a6'),'Sturmglocke im Lager','Mauer '+f.wall+' · Tor '+f.gate+' · Türme '+f.tower+' · Graben '+f.trap+'. Läute die Glocke, dann kommen die Zombies.','');}
  function petTab(){if(!paOpen())return '';const d=D().pa;
    return G.grp('Begleiter-Arena · Rang: '+RANKS[Math.min(RANKS.length-1,d.champs)]+' · '+d.cups+' Pokale')+G.row(d.cups>0,G.swt('#5aa6ff'),'Trainieren und kämpfen','Deine Begleiter kämpfen gegen Zombie-Tiere und Nachbars-Tiere. Mit Siegen steigst du in die nächste Liga auf.',G.act('Zur Arena','mastery:arena'));}
  const tabs={};
  tabs.forge=G.tabExt('forge',forgeTab)?'forge':G.tabExt('legend',forgeTab)?'legend':'';
  tabs.camp=G.tabExt('lager',campTab)?'lager':G.tabExt('camp',campTab)?'camp':'';
  tabs.pets=G.tabExt('ctiere',petTab)?'ctiere':G.tabExt('companions',petTab)?'companions':'';
  tabs.hunt=G.tabExt('album',huntSection)?'album':G.tabExt('lexikon',huntSection)?'lexikon':(G.invTab({id:'hunt',label:'100 %',render:huntSection}),'hunt');
  HOOK.shopAct.push((k,a)=>{if(k!=='mastery')return false;
    if(a[1]==='wear'){const h=D().hunt;h.wear=!h.wear;return true;}
    if(a[1]==='arena'){if(G.state!=='play')G.setState('play');openBox('arena');return true;}
    return true;});

  /* ======================= Sticker, Erfolge, Ziel ======================= */
  function album(id){try{const a=sh('album');if(a)a.give(id);}catch(e){}}
  try{const a=sh('album');if(a){a.def('ms_m1','Meisterschmied','#e0b040',false,'Besonderes');a.def('ms_m5','Meisterstufe 5','#f4c430',true);a.def('ms_rune','Erste Rune','#bf7dff',false,'Besonderes');
    a.def('ms_fort1','Die Festung hält','#9aa0a6',false,'Besonderes');a.def('ms_fort5','Festungsherr','#c0c6cc',true);a.def('ms_pa1','Arena-Sieg mit Begleiter','#5aa6ff',false,'Besonderes');a.def('ms_pa5','Meister-Trainer','#bf7dff',true);
    a.def('ms_gold','Goldener Ritter','#f4c430',true);}}catch(e){err(e);}
  if(G.achDef){
    G.achDef('ms_m1','Meisterschmied','Bring eine Waffe oder ein legendäres Teil auf Meisterstufe 1',()=>Object.values(D().ms).some(v=>v>=1),2);
    G.achDef('ms_m5','Großmeister','Bring ein Teil auf Meisterstufe 5',()=>Object.values(D().ms).some(v=>v>=MS_MAX),5);
    G.achDef('ms_r3','Runenmeister','Setz 3 Runen in eine Waffe',()=>Object.values(D().sock).some(a=>Array.isArray(a)&&a.filter(Boolean).length>=3),4);
    G.achDef('ms_f1','Festung','Überstehe einen Sturm auf die Lager-Festung',()=>D().fort.best>=1,3);
    G.achDef('ms_f5','Unbezwingbar','Überstehe Sturm Stufe 5',()=>D().fort.best>=5,5);
    G.achDef('ms_fc','Kein Kratzer','Überstehe einen Sturm, ohne dass die Mauer unter 90 % fällt',()=>D().fort.clean>0,3);
    G.achDef('ms_p1','Tiertrainer','Gewinne einen Kampf in der Begleiter-Arena',()=>D().pa.wins>0,2);
    G.achDef('ms_p5','Meister-Trainer','Besiege alle Champions der Begleiter-Arena',()=>D().pa.champs>=LEAGUES.length,5);
    G.achDef('ms_100','Alles geschafft','Erreiche 100 % in der 100-%-Jagd',()=>D().hunt.gold,5);
  }
  function goal(){try{if(F)return{txt:'Beschütze die Mauer! Welle '+F.wave+' von '+(F_WAVES+1)+'.'};
      if(!unlocked()||!mainWorld())return null;const d=D();
      if(d.fort.best<1&&spots.bell)return{txt:'Neu: die Lager-Festung. Läute die Sturmglocke im Lager.',x:spots.bell.x,z:spots.bell.z};
      if(!Object.keys(d.ms).length&&spots.forge)return{txt:'Neu: die Meisterschmiede im Lager.',x:spots.forge.x,z:spots.forge.z};
      if(d.hunt.best>=100&&!d.hunt.gold)return{txt:'Hol dir das goldene Ritter-Outfit.'};}catch(e){}
    return null;}
  /* nach dem Magier: Schmiede und Glocke tauchen auf (feste Welt einmal neu bauen) */
  let unlockSeen=null;
  HOOK.hud.push(()=>{try{const u=unlocked(),key=u+':'+G.S.world;if(spotSig&&key!==spotSig&&G.state==='play'){placeNow();if(u&&unlockSeen===false)G.toast('Neu im Lager: die Meisterschmiede und die Sturmglocke der Festung!');}unlockSeen=u;}catch(e){err(e);}});

  /* ======================= Schnittstelle ======================= */
  G.shared.mastery={
    VALUES:{MS_MAX,MS_COST,MS_WEAPON,MS_LEG_DMG,MS_LEG_COIN,MS_NEED_ENH,SLOTS_AT,TIER_MUL,RUNE_FORGE,RUNE_DROP,F_WAVES,F_STAGES,F_WALL,F_XP,F_XP_LATE,F_XP_FULL,PA_MAXLV,PA_FREE,PA_TP},
    RUNES,BUILD,LEAGUES,ZA,RANKS,data:D,unlocked,tabs,
    /* für andere Mods (Abgrund, Magier-Echos): Boss-Teile und Runen geben. addRune ohne gültige Id gibt eine zufällige Rune der Stufe I */
    addPart,addRune:(id,n)=>addRune(id,n),
    /* Schmiede */
    items,master,socket,unsocket,mergeRunes,forgeRune,runePower,curKey,ms:msOf,
    /* Festung */
    build,start:fortStart,stop:()=>fortEnd(false,'Abgebrochen.'),
    win(){if(!F)return null;for(const z of F.mine)if(alive(z))vanish(z);F.queue=[];F.wave=F_WAVES+1;return fortEnd(true);},
    killWave(){if(!F)return 0;let n=0;for(const z of F.mine)if(alive(z)){G.hurtZombie(z,z.hp+1,true);n++;}return n;},
    get fort(){return F;},get lastResult(){return lastRes;},wallMax,field:()=>({spots:fSpots.length}),
    /* Begleiter-Arena */
    open:openBox,close:closeBox,train,giveTp,startBattle,act,get battle(){return battle;},fighter,foeOf,
    /* 100-%-Jagd */
    huntCats,huntPct:()=>huntPct(),
    goal,get spots(){return spots;},
    /* Test-Schalter */
    force(v){D().force=v!==false;placeNow();return true;},
    setNow(f){nowFn=f;},giveGold(){const h=D().hunt;h.gold=true;h.wear=true;return true;}
  };
});
