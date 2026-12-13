/* Invasion aus dem Riss (Idee des Sohnes): Ganz selten (0,1 %) lässt ein Zombie einen Riss-Splitter fallen.
   Benutzt man ihn (in der Leiste oder im Inventar unter „Modi“), öffnet sich ein Riss zu einer unheimlichen, versteckten Welt.
   Ein Durchlauf hat vier Abschnitte: 1) Hordenfeld (Wellen), 2) Riss-Verlies (enge Gänge, Stachelfallen, Schlüssel, Hinterhalt),
   3) Rätselhalle (Zahlen-Tafel mit Zeitdruck, Spiegel und Licht, Druckplatten mit Gewicht), 4) Thronriss (Anführer mit Schild).
   Die Zombies richten sich wie im Turm nach Schaden und Leben des Spielers. Im Riss heilt man sich nicht von selbst,
   es gibt 3 Risstränke, Essen wirkt nur begrenzt. Wer fällt, landet im Lager (der Splitter ist zerfallen, sonst geht nichts verloren).
   Der erste Sieg gibt das Riss-Herz: dauerhafte Immunität gegen Statuseffekte (Liste EFFECTS unten).
   Alle Zahlen, Namen und Texte sind Vorschläge. Der Anführer heißt vorerst „Rissfürst“ (Platzhalter, der Sohn gibt ihm einen Namen).
   Für Tests und andere Mods: G.shared.invasion (ganz unten). */
MVZ.mod('invasion',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd,fmt=G.fmt,TAU=Math.PI*2;
  const err=e=>console.error('Mod-Fehler',e);

  /* ================= Werte (alles Vorschläge) ================= */
  const LV=40;                                  // ab Level 40 lässt sich der Riss öffnen
  const DROP=.001;                              // 0,1 % pro Zombie-Sieg (nur Hauptwelten, nicht im Lager)
  const PORTAL_T=60;                            // so lange bleibt der geöffnete Riss offen (Sekunden)
  const HEAL_DONE=.2;                           // nach jedem Abschnitt 20 % Leben zurück
  const POTIONS=3,POT_HEAL=.4;                  // 3 Risstränke, je 40 % Leben
  const FOOD_CAP=.2,FOOD_CD=10;                 // Essen heilt im Riss höchstens 20 % und nur alle 10 Sekunden
  const TYPES={                                 // hits: so viele Schläge hält er aus, aF: Anteil vom Leben des Spielers pro Treffer
    RZ:{name:'Risszombie',hits:3,aF:.06,speed:2.7,size:1,xp:1},
    RL:{name:'Rissflitzer',hits:1.6,aF:.045,speed:4,size:.85,xp:.7},
    RG:{name:'Rissbrocken',hits:10,aF:.12,speed:2.1,size:1.35,xp:3}};
  const SEC_UP=.08;                             // jeder Abschnitt: Zombies 8 % zäher
  const XP_Z=.004;                              // XP eines Riss-Zombies: 0,4 % eines Levels (mal xp des Typs)
  const WAVES=[{RZ:6,RL:2},{RZ:7,RL:3},{RZ:8,RL:3,RG:1},{RZ:9,RL:4,RG:2}];   // Hordenfeld
  const WAVE_BREAK=3;
  const SPIKE={T:3.2,down:1.7,warn:.6,dmg:.12,cd:.8};   // Stachelfallen: Takt, unten, Warnung, Schaden (Anteil Leben), Pause
  const AMBUSH={RZ:4,RG:1,RL:1},KEYTRAP={RL:4,RZ:3};   // Hinterhalt im Verlies und Falle am Schlüssel
  const QN=3,QT=15,Q_PEN=2,Q_LOCK=.8;           // Zahlen-Tafel: 3 richtige nacheinander, 15 s pro Aufgabe, falsch: 2 Flitzer
  const MIR_N=6;                                // Spiegel
  const PEST={mir:[12,2,6],wgt:[14,2,5]};       // Störer in der Rätselhalle: alle n s, so viele, höchstens so viele
  const CARRY_SLOW=.8,P_WEIGHT=2;               // Stein tragen bremst, der Spieler wiegt 2 Steine
  const NEEDS=[[3,1,2],[2,3,1],[1,2,3],[3,2,2],[2,1,3],[2,2,3]];
  /* Mehrspieler in der Rätselhalle (Vorschlag): Index = Spieler in der Risswelt (1 bis 4), gilt ab Beginn der Rätselhalle. Allein bleibt alles wie vorher.
     qn: richtige Antworten nacheinander, qt: Sekunden pro Aufgabe, mir: Spiegel (höchstens 9), refl: so oft muss das Licht mindestens abprallen,
     wgt: so viel mehr braucht jede Platte, pest: Störer kommen öfter (Faktor auf die Pause). */
  const MP={qn:[3,4,5,6],qt:[15,12,10,9],mir:[6,7,8,9],refl:[2,2,3,3],wgt:[0,1,1,2],pest:[1,.85,.75,.7]};
  const MIR_MAX=9;
  const np=()=>{try{return G.players?Math.max(1,Math.min(4,G.players()|0)):1;}catch(e){return 1;}};
  const BOSS={name:'Rissfürst',title:'Anführer der Invasion',size:2.6,hits:110,aF:.15,speed:2.4,   // Name ist ein Platzhalter
    stomp:{every:[5,7],warn:1.3,r:4.6,f:.3,rest:1},sum:{every:14,n:3,max:6},shieldAt:[.66,.33],pyHits:3,stun:3,
    jump:{every:[8,11],warn:1.2,r:3.2,f:.22,rest:1.2}};
  const REWARD={coins:50000,lv:3,pass:30,stones:3},AGAIN={coins:20000,lv:1};
  const QUIT_T=4;
  const SKY=[.09,.03,.15],LIGHT=[.72,.56,.95],FOG=[26,95],DARK=[.6,.5,.78],FOG_D=[10,42];
  const NAMES=['Das Hordenfeld','Das Riss-Verlies','Die Rätselhalle','Der Thronriss'];
  const ITEM='rissSplitter',TOOL='riss',POT='risstrank';

  /* ================= Die Risswelt =================
     Vier Bereiche, getrennt durch Wasser. Man reist durch Riss-Tore von einem zum nächsten. */
  const Z1={x0:4,z0:4,x1:36,z1:44},Z2={x0:40,z0:4,x1:80,z1:32},Z3={x0:40,z0:36,x1:60,z1:72},Z4={x0:64,z0:36,x1:80,z1:72};
  const ZONES=[Z1,Z2,Z3,Z4];
  const STARTS=[{x:20,z:41,yaw:0},{x:43,z:29,yaw:Math.PI/2},{x:50,z:70,yaw:0},{x:72,z:69,yaw:0}];
  const EXITS=[{x:20,z:8.5},{x:45,z:9},{x:50,z:38.8},{x:72,z:39.8}];
  const RIFTS=[[8,10],[32,10],[6.5,27],[33.5,27],[20,6.5]];
  /* Verlies: Kästchen zu 2 mal 2 Blöcken ab x 40, z 4. # Mauer, . Gang, ^ Stacheln, S Start, K Schlüssel, D Tor, P Riss-Tor */
  const DGRID=[
    '####################',
    '#...##########.....#',
    '#.P.D..^^........K.#',
    '#...##########.....#',
    '###############....#',
    '##################.#',
    '##################.#',
    '##################^#',
    '##################^#',
    '#######.....######.#',
    '#######.....######.#',
    '#######.....######.#',
    '#S...^^.....^^.....#',
    '####################'];
  const cx2=c=>40+2*c+1,cz2=r=>4+2*r+1;
  const SPIKES=[{c:5,r:12,n:2,v:0,off:0},{c:12,r:12,n:2,v:0,off:1.1},{c:18,r:7,n:2,v:1,off:2},{c:7,r:2,n:2,v:0,off:.6}]
    .map(s=>Object.assign(s,{x0:40+2*s.c,z0:4+2*s.r,x1:40+2*s.c+(s.v?2:2*s.n),z1:4+2*s.r+(s.v?2*s.n:2),hitT:0}));
  const KEY={x:cx2(17),z:cz2(2)},GATE={x0:48,z0:8,x1:50,z1:10};
  const AMB={x0:55.5,z0:22,x1:62.5,z1:30};       // Raum für den Hinterhalt
  const BARS=[{x0:53.85,z0:28,x1:54.15,z1:30},{x0:63.85,z0:28,x1:64.15,z1:30}];
  const D_START=[[18,6],[18,5],[11,2],[12,2]];  // Zombies, die schon im Verlies warten (Kästchen c, r)
  const AMB_AT=[[7,9],[11,9],[9,9],[7,10],[11,10],[9,10]],KEY_AT=[[14,1],[18,1],[14,3],[18,3],[16,4],[13,2],[18,4]];
  const TORCH=[[cx2(1)-.9,cz2(12)],[cx2(9),cz2(9)-.9],[cx2(18)+.9,cz2(9)],[cx2(16),cz2(1)-.9],[cx2(10),cz2(2)-.9],[cx2(2),cz2(1)-.9]];
  /* Rätselhalle */
  const B1={x0:40,z0:58,x1:60,z1:59},B2={x0:40,z0:46.5,x1:60,z1:47.5};
  const AREA={num:{z0:59.5,z1:71},mir:{z0:48,z1:57.5},wgt:{z0:37.5,z1:46}};
  const NUMP=[[44,63],[48,63],[52,63],[56,63]];
  const MX=[44,48,52,56],MZ=[50,53,56];
  const PLW=[[44,41.5],[50,41.5],[56,41.5]],PILE={x:57.6,z:45};
  /* Thronriss */
  const BOSS_AT={x:72,z:44},PY=[[67,52],[77,52],[72,63]];

  const rowOf=r=>{let s='';for(let c=0;c<21;c++){let t='W';
    if(c<=6&&r>=13)t='S';else if(c>=1&&c<=8&&r>=1&&r<=10)t='G';else if(c>=10&&c<=19&&r>=1&&r<=7)t='S';
    else if(c>=10&&c<=14&&r>=9&&r<=17)t='S';else if(c>=16&&c<=19&&r>=9&&r<=17)t='S';s+=t;}return s;};
  const map=[];for(let r=0;r<20;r++)map.push(rowOf(r));
  const idx=G.WORLDS.push({name:'Die Risswelt',label:'Riss',mapPrice:0,walls:false,noReset:true,invasion:true,spawn:STARTS[0],
    hint:'Überlebe die Invasion: Horde, Verlies, Rätsel und am Ende ihr Anführer.',map,spawners:[],trees:[],portals:[]})-1;

  /* ================= Zombie-Typen ================= */
  G.ZT.RZ={k:'RZ',name:'Risszombie',hp:100,dmg:20,roll:2,coins:10,xp:20,speed:2.7};
  G.ZT.RL={k:'RL',name:'Rissflitzer',hp:60,dmg:15,roll:2,coins:8,xp:20,speed:4,size:.85};
  G.ZT.RG={k:'RG',name:'Rissbrocken',hp:300,dmg:40,roll:3,coins:30,xp:20,speed:2.1,size:1.35};
  G.ZT.RB={k:'RB',name:BOSS.name,hp:5000,dmg:80,roll:3,coins:200,xp:20,speed:2.4,size:BOSS.size};
  G.ZCOLS.RZ={leg:[.2,.15,.3],arm:[.42,.3,.6],body:[.3,.2,.46],head:[.5,.38,.68]};
  G.ZCOLS.RL={leg:[.15,.25,.35],arm:[.3,.55,.72],body:[.22,.42,.58],head:[.38,.62,.8]};
  G.ZCOLS.RG={leg:[.18,.14,.22],arm:[.32,.26,.4],body:[.26,.2,.34],head:[.38,.3,.46]};
  G.ZCOLS.RB={leg:[.1,.06,.14],arm:[.24,.12,.32],body:[.18,.08,.26],head:[.3,.18,.4]};
  const lit=(()=>{const lc=[0,0,0];return(c,k)=>{const L=MOD.light,q=k===undefined?1:k;lc[0]=c[0]*q/Math.max(.3,L[0]);lc[1]=c[1]*q/Math.max(.3,L[1]);lc[2]=c[2]*q/Math.max(.3,L[2]);return lc;};})();
  const EYE=[1,.35,1],EYE2=[.4,1,1];
  function rissFace(eye){return(mesh,b,s,al)=>{const e=lit(eye,.9+.1*Math.sin(G.time*6));
    mesh.box(b,-.19*s,1.73*s,.26*s,-.05*s,1.85*s,.28*s,e,al);mesh.box(b,.05*s,1.73*s,.26*s,.19*s,1.85*s,.28*s,e,al);
    mesh.box(b,-.14*s,1.56*s,.26*s,.14*s,1.62*s,.275*s,[.08,.02,.1],al);
    mesh.box(b,-.03*s,1.89*s,.26*s,.03*s,1.99*s,.275*s,lit([.75,.4,1],.7),al);};}
  G.ZFACES.RZ=rissFace(EYE);G.ZFACES.RL=rissFace(EYE2);G.ZFACES.RG=rissFace([1,.55,.2]);G.ZFACES.RB=rissFace([1,.2,.3]);

  /* ================= Risstrank (nur im Riss) ================= */
  const potIcon=()=>G.sprite('ivPot',['...cc...','...ww...','..wppw..','.wppppw.','.wpPPpw.','.wpPPpw.','.wppppw.','..wwww..'],{c:'#7a4a22',w:'#e8e0ff',p:'#9b59ff',P:'#e0b0ff'});
  G.FOODS[POT]={name:'Risstrank',heal:100,extra:0,price:0,max:9,found:true,col:'#9b59ff',icon:potIcon};
  if(G.BAL&&G.BAL.stam)G.BAL.stam[POT]=60;

  /* ================= Zustand ================= */
  let R=null;                                   // laufender Durchlauf
  let back=null,leaving=false,quitT=0,strandT=0,modal='',portal=null,pend=[],pendT=0,hintT=2;
  const later=[],fx=[];
  const snap={hot:[],sel:0,sword:0,ok:false};
  const probe={x:0,y:0,z:0};
  const api={rng:Math.random};
  const rng=()=>api.rng();
  const ri=n=>Math.floor(rng()*n);
  const DEF={shards:0,immune:false,best:0,last:0,runs:0,wins:0,deaths:0,run:0,from:0,found:0,coinsOwed:0,seen:false};
  let d=null;
  function D(){const m=G.S.mods;if(!d||!m||m.invasion!==d)d=G.data('invasion',DEF);return d;}
  const peek=()=>(G.S.mods&&G.S.mods.invasion)||DEF;
  const on=()=>!!R&&G.S.world===idx;
  const alive=z=>!!z&&!z.dead&&!(z.dying>0);
  const isMain=w=>w!==idx&&(w<G.WORLD_LV.length||!!(G.WORLDS[w]&&G.WORLDS[w].main));
  const immune=()=>!!peek().immune;
  const countIv=key=>{let n=0;for(const z of G.zombies)if(z.iv&&alive(z)&&(!key||z[key]))n++;return n;};
  function shuffle(a){for(let i=a.length-1;i>0;i--){const j=ri(i+1),q=a[i];a[i]=a[j];a[j]=q;}return a;}

  /* ================= Stärke passend zum Spieler ================= */
  function baseDmg(){
    try{const a=G.shared.arena;if(a&&a.baseDmg)return Math.max(1,a.baseDmg());}catch(e){}
    return Math.max(1,G.damage()/(P.buff>0?2.5:1));
  }
  function okSpot(x,z,Z,a){
    const q=Z||ZONES[R?R.sec:0];
    if(x<q.x0+1.8||x>q.x1-1.8||z<q.z0+1.8||z>q.z1-1.8||G.tileAt(x,z)==='W')return false;
    if(a&&(z<a.z0+.6||z>a.z1-.6))return false;
    probe.x=x;probe.z=z;probe.y=0;G.collide(probe,.5,true);
    return hyp(probe.x-x,probe.z-z)<.02;
  }
  function put(k,x,z,ex){
    const T=k==='RB'?BOSS:TYPES[k],base=G.ZT[k];
    R.dref=Math.max(R.dref,baseDmg());R.href=Math.max(R.href,G.maxHp());
    const o=Object.assign({iv:1,aggro:true,yaw:Math.atan2(P.x-x,P.z-z),speed:T.speed*rnd(.95,1.08),noCorpse:k==='RB'},ex||{});
    const zo=G.spawnFree(k,x,z,1,o);
    const hp=Math.max(1,Math.round(T.hits*R.dref*(k==='RB'?1:1+R.sec*SEC_UP)));
    zo.max=hp;zo.hp=hp;zo.ivA=T.aF;
    zo.mul=Math.max(.05,XP_Z*(k==='RB'?40:T.xp)*G.xpNeed()/Math.max(1,base.xp));
    G.puff(x,.9,z,[.6,.3,.9],k==='RB'?28:7);
    return zo;
  }
  function spawnMix(mix,flag,spot){
    let n=0;
    for(const k in mix)for(let i=0;i<mix[k];i++){if(G.zombies.length>=42)return n;const c=spot(n);if(!c)continue;put(k,c[0],c[1],flag);n++;}
    return n;
  }
  function riftSpot(){
    const ok=RIFTS.filter(r=>hyp(r[0]-P.x,r[1]-P.z)>7);const list=ok.length?ok:RIFTS;
    for(let i=0;i<30;i++){const r=list[ri(list.length)],x=r[0]+rnd(-2.2,2.2),z=r[1]+rnd(-2.2,2.2);if(okSpot(x,z,Z1))return[x,z];}
    return null;
  }
  function areaSpot(a){
    for(let i=0;i<40;i++){const x=rnd(Z3.x0+2,Z3.x1-2),z=rnd(a.z0+.8,a.z1-.8);if(hyp(x-P.x,z-P.z)>=5&&okSpot(x,z,Z3,a))return[x,z];}
    return null;
  }
  const cellSpot=list=>n=>{const c=list[n%list.length];const x=cx2(c[0])+rnd(-.4,.4),z=cz2(c[1])+rnd(-.4,.4);return[x,z];};

  /* ================= Abschnitte ================= */
  function makeQ(){
    const k=ri(3);let a,b,ans,op;
    if(k===0){a=6+ri(20);b=6+ri(20);ans=a+b;op='+';}
    else if(k===1){a=20+ri(40);b=5+ri(a-9);ans=a-b;op='-';}
    else{a=2+ri(8);b=2+ri(8);ans=a*b;op='x';}
    const opts=[ans],dd=[1,-1,2,-2,10,-10,3,-3];
    for(let i=0;opts.length<4&&i<60;i++){const v=ans+dd[ri(dd.length)];if(v>0&&opts.indexOf(v)<0)opts.push(v);}
    return{a,b,op,ans,opts:shuffle(opts),txt:a+op+b+'=?'};
  }
  /* Spiegel: Licht kommt von der Westwand und läuft über ein Gitter aus 4 mal 3 Punkten */
  function trace(F,state){
    const st=state||F.mir.map(q=>q.s);
    let i=-1,j=F.src,di=1,dj=0,refl=0;const pts=[[41,MZ[j]]];
    for(let s=0;s<40;s++){
      i+=di;j+=dj;
      if(i<0||i>3||j<0||j>2){const pi=i-di,pj=j-dj;
        pts.push(di===1?[59,MZ[pj]]:di===-1?[41,MZ[pj]]:dj===-1?[MX[pi],47.5]:[MX[pi],58]);
        return{pts,key:pi+','+pj+','+di+','+dj,refl};}
      const k=F.mir.findIndex(q=>q.i===i&&q.j===j);
      if(k>=0){pts.push([MX[i],MZ[j]]);refl++;const t=di;if(st[k]===0){di=-dj;dj=-t;}else{di=dj;dj=t;}}
    }
    return{pts,key:'',refl};
  }
  function makeMirrors(cnt,minR){
    cnt=cnt||MIR_N;minR=minR||2;
    for(let tries=0;tries<80;tries++){
      const cells=shuffle([...Array(12).keys()]).slice(0,cnt);
      const F={src:ri(3),mir:cells.map(c=>({i:c%4,j:Math.floor(c/4),s:ri(2)}))};
      const goal={};
      for(let m=0;m<(1<<cnt);m++){const st=F.mir.map((q,k)=>(m>>k)&1),t=trace(F,st);
        if(t.key&&t.refl>=minR&&t.key!=='0,'+F.src+',-1,0'){(goal[t.key]=goal[t.key]||[]).push(m);}}
      const keys=Object.keys(goal);if(!keys.length)continue;
      const cur=trace(F).key,cand=keys.filter(k=>k!==cur);if(!cand.length)continue;
      cand.sort((a,b)=>goal[a].length-goal[b].length);          // seltene Ziele sind schwerer
      F.target=cand[Math.min(cand.length-1,ri(Math.min(3,cand.length)))];
      const p=F.target.split(',').map(Number);
      F.tx=p[2]===1?58.7:p[2]===-1?41.3:MX[p[0]];F.tz=p[3]===-1?47.8:p[3]===1?57.7:MZ[p[1]];
      return F;
    }
    return{src:0,mir:[{i:1,j:0,s:1},{i:1,j:2,s:1}],target:'1,2,0,1',tx:MX[1],tz:57.7};
  }
  function makeSection(n){
    const F={n,done:false,t:0};
    if(n===0){F.wave=0;F.breakT=1.8;F.intro='Die Horde kommt aus den Rissen! Halte '+WAVES.length+' Wellen durch.';}
    else if(n===1){F.key=false;F.open=false;F.amb=0;F.intro='Hol den Schlüssel ganz hinten im Verlies. Achte auf die Stacheln am Boden!';}
    else if(n===2){const pn=np(),pf=MP.pest[pn-1];F.np=pn;F.qN=MP.qn[pn-1];F.qT=MP.qt[pn-1];
      F.pMir=[PEST.mir[0]*pf,PEST.mir[1],PEST.mir[2]];F.pWgt=[PEST.wgt[0]*pf,PEST.wgt[1],PEST.wgt[2]];
      F.sub='num';F.subI=0;F.q=makeQ();F.qn=0;F.qLeft=F.qT;F.qSec=F.qT;F.qOn=false;F.lock=0;F.pT=6;
      Object.assign(F,makeMirrors(MP.mir[pn-1],MP.refl[pn-1]));F.beam=trace(F);F.hitT=0;
      const need=shuffle(NEEDS[ri(NEEDS.length)].slice()).map(v=>v+MP.wgt[pn-1]);F.pl=PLW.map((p,i)=>({x:p[0],z:p[1],need:need[i],st:0}));
      F.pile=need.reduce((a,b)=>a+b,0)-P_WEIGHT;F.carry=false;
      F.intro='Drei Rätsel! Zuerst die Zahlen-Tafel: Tippe die richtige Zahl, bevor die Zeit um ist.'+(pn>1?' Zu '+['','','zweit','dritt','viert'][pn]+' braucht ihr '+F.qN+' richtige.':'');}
    else{F.z=null;F.delay=2.2;F.mode='walk';F.st=rnd(3,4);F.sumT=BOSS.sum.every;F.shield=0;F.shielded=false;F.py=[];F.jumpT=rnd(BOSS.jump.every[0],BOSS.jump.every[1]);F.phase=1;
      F.intro=BOSS.name+', der Anführer der Invasion! Weich den roten Kreisen aus.';}
    return F;
  }
  let sol={gate:null,bars:[],b1:null,b2:null,mir:[],py:[]};
  function setFix(){
    let ch=false;const set=(s,dead)=>{if(s&&s.dead!==dead){s.dead=dead;ch=true;}};
    const F=R&&R.F,sec=R?R.sec:-1;
    set(sol.gate,!!(sec===1&&F&&F.open));
    for(const b of sol.bars)set(b,!(sec===1&&F&&F.amb===1));
    set(sol.b1,!!(sec===2&&F&&(F.subI>=1||F.done)));
    set(sol.b2,!!(sec===2&&F&&(F.subI>=2||F.done)));
    sol.mir.forEach((s,k)=>set(s,!(sec===2&&F&&F.mir.some(q=>q.i+q.j*4===k))));
    sol.py.forEach((s,k)=>set(s,!(sec===3&&F&&F.py[k]&&F.py[k].hp>0)));
    return ch;
  }
  function refresh(){if(setFix())try{G.refresh();}catch(e){err(e);}}
  function setupSection(n){
    for(const z of G.zombies)if(z.iv)z.dead=true;
    G.drops.length=0;fx.length=0;
    R.sec=n;R.F=makeSection(n);R.rid=(Math.random()*1e9)|0;R.dref=Math.max(R.dref,baseDmg());R.href=Math.max(R.href,G.maxHp());quitT=0;
    const dd=D();dd.best=Math.max(dd.best||0,n+1);dd.last=n+1;
    setFix();try{G.refresh();}catch(e){err(e);}
    const s=STARTS[n];P.x=s.x;P.z=s.z;P.y=0;P.vy=0;P.yaw=s.yaw;P.pitch=0;P.kx=P.kz=0;P.protect=Math.max(P.protect,2.5);
    barSig='';texts();
    G.banner('Abschnitt '+(n+1)+': '+NAMES[n]);
    later.push([1,()=>{if(on()&&R.sec===n)G.toast(R.F.intro);}]);
    if(n===1&&!hostHereI()){const F=R.F;spawnMix({RZ:4},{ivD:1},cellSpot(D_START));F.t=0;}
    if(leadHereI())pushI(true);
    G.beep(220,.2,'sawtooth',.05,-60);setTimeout(()=>G.beep(330,.25,'square',.05),160);
  }
  function complete(){
    const F=R.F;if(F.done)return;
    F.done=true;barSig='';
    for(const z of G.zombies)if(z.iv&&alive(z)){z.dying=.35;z.hp=0;G.puff(z.x,1,z.z,[.6,.3,.9],6);}
    const S=G.S;S.hp=Math.min(G.maxHp(),S.hp+G.maxHp()*HEAL_DONE);
    R.carry=false;if(F.carry)F.carry=false;
    refresh();texts();G.SND.quest();
    if(R.sec<3){G.banner('Geschafft!');G.toast('Ein Riss-Tor ist offen. Geh hindurch zum nächsten Abschnitt.');}
    G.save();
  }
  function next(net){
    if(!on()||!R.F.done||(G.state!=='play'&&!net))return false;
    if(R.sec>=3){if(net)return false;leave(true);return true;}
    if(hostHereI()&&!net){if(!R.F.asked){R.F.asked=true;isend({a:'act',k:'next',s:R.sec});G.toast('Alle gehen zusammen weiter.');}return true;}   // 13.12.: alle gehen zusammen
    setupSection(R.sec+1);return true;
  }

  /* ---------- Abschnitt 2: Verlies ---------- */
  function takeKey(net){
    if(!on()||R.sec!==1||R.F.key||(G.state!=='play'&&!net))return false;
    if(hostHereI()&&!net){isend({a:'act',k:'key'});return true;}
    const F=R.F;F.key=true;barSig='';texts();
    G.banner('Schlüssel!');G.SND.coin();
    G.toast('Du hast den Schlüssel! Oh nein, eine Falle! Lauf zurück zum Tor oben links.');
    later.push([.6,()=>{if(on()&&R.sec===1)spawnMix(KEYTRAP,{ivK:1},cellSpot(KEY_AT));}]);
    G.beep(110,.5,'sawtooth',.08,-30);
    return true;
  }
  function openGate(net){
    if(!on()||R.sec!==1||R.F.open||(G.state!=='play'&&!net))return false;
    if(hostHereI()&&!net){if(!R.F.key){G.toast('Das Tor ist verschlossen. Den Schlüssel findest du ganz hinten im Verlies.');G.SND.no();return false;}isend({a:'act',k:'gate'});return true;}
    const F=R.F;
    if(!F.key){G.toast('Das Tor ist verschlossen. Den Schlüssel findest du ganz hinten im Verlies.');G.SND.no();return false;}
    F.open=true;G.puff((GATE.x0+GATE.x1)/2,1.2,(GATE.z0+GATE.z1)/2,[.9,.8,.3],14);G.beep(392,.15,'square',.06);
    complete();return true;
  }
  function spikes(dt){
    const t=G.time;
    for(const s of SPIKES){if(s.hitT>0)s.hitT-=dt;
      const u=(t+s.off)%SPIKE.T;s.st=u<SPIKE.down?0:u<SPIKE.down+SPIKE.warn?1:2;
      if(s.st===2&&s.hitT<=0&&P.y<.6&&P.x>s.x0+.15&&P.x<s.x1-.15&&P.z>s.z0+.15&&P.z<s.z1-.15&&P.protect<=0&&P.inv<=0){
        s.hitT=SPIKE.cd;G.damagePlayer(SPIKE.dmg*R.href,true,{x:(s.x0+s.x1)/2,z:(s.z0+s.z1)/2,iv:1,spike:1});G.floatText(P.x,P.y+2.2,P.z,'Stacheln!','dmg');
        if(G.state!=='play')return;}}
  }
  /* ---------- Abschnitt 3: Rätsel ---------- */
  function newQ(){const F=R.F,qt=F.qT||QT;F.q=makeQ();F.qLeft=qt;F.qSec=qt;barSig='';}
  function answer(i,net){
    if(!on()||R.sec!==2||(G.state!=='play'&&!net))return false;
    const F=R.F;if(F.sub!=='num'||F.done||F.lock>0)return false;
    if(hostHereI()&&!net){isend({a:'act',k:'ans',i,q:F.q.txt});G.beep(600,.06,'square',.04);return true;}
    F.qOn=true;
    if(F.q.opts[i]===F.q.ans){F.qn++;G.beep(523+F.qn*110,.16,'square',.06);
      if(F.qn>=(F.qN||QN)){G.toast('Richtig! Die Tafel ist gelöst. Das Gitter geht auf.');nextSub();}
      else{G.toast('Richtig! Noch '+((F.qN||QN)-F.qn)+'.');newQ();}
      return true;}
    wrongQ('Falsch! Das war nicht '+F.q.opts[i]+'. Fang von vorn an.');return false;
  }
  function wrongQ(msg){
    const F=R.F;F.qn=0;F.lock=Q_LOCK;newQ();
    G.beep(110,.4,'sawtooth',.08,-30);G.toast(msg);
    const live=countIv('ivP');spawnMix({RL:Math.max(0,Math.min(Q_PEN,6-live))},{ivP:1},()=>areaSpot(AREA.num));
  }
  function nextSub(){
    const F=R.F;
    if(F.sub==='num'){F.sub='mir';F.subI=1;F.pT=(F.pMir||PEST.mir)[0];G.toast('Jetzt die Spiegel: Dreh sie so, dass das Licht den Kristall trifft. Tippe einen Spiegel an oder schlag ihn.');}
    else if(F.sub==='mir'){F.sub='wgt';F.subI=2;F.pT=(F.pWgt||PEST.wgt)[0];G.toast('Letztes Rätsel: Leg Steine auf die Platten. Jede Platte braucht genau ihre Zahl. Ein Stein wiegt 1, du wiegst 2.');}
    else{complete();return;}
    G.SND.quest();barSig='';refresh();texts();
  }
  function turn(k,net){
    if(!on()||R.sec!==2||(G.state!=='play'&&!net))return false;
    const F=R.F;if(F.sub!=='mir'||F.done)return false;
    const m=F.mir[k];if(!m)return false;
    if(hostHereI()&&!net){isend({a:'act',k:'turn',j:k});m.fl=.3;G.beep(600+k*60,.08,'triangle',.05);return true;}
    m.s=1-m.s;m.fl=.3;F.beam=trace(F);F.hitT=0;G.beep(600+k*60,.08,'triangle',.05);barSig='';
    if(F.beam.key===F.target){G.toast('Das Licht trifft den Kristall!');G.beep(880,.3,'sine',.06,300);}
    return true;
  }
  const onPlate=p=>hyp(P.x-p.x,P.z-p.z)<1.1&&P.y<.6;
  /* 13.12.: auch Mitspieler auf den Platten wiegen 2 (vorher zählte nur der Gastgeber selbst) */
  function plateW(p){let w=p.st+(onPlate(p)?P_WEIGHT:0);try{if(roleI()==='host'&&G.NET&&G.NET.remotes)for(const r of G.NET.remotes)if(r&&r.alive!==false&&hyp(r.x-p.x,r.z-p.z)<1.1&&(r.y||0)<.6)w+=P_WEIGHT;}catch(e){}return w;}
  /* Gast: Steine tragen bleibt auf dem eigenen Gerät, Haufen und Platten zählt der Gastgeber */
  function guestStone(k,i){const F=R.F;
    if(k==='pile'){if(F.carry){F.carry=false;isend({a:'act',k:'pile',c:1});G.beep(300,.08,'square',.04);}
      else if(F.pile>0){F.carry=true;F.pile--;isend({a:'act',k:'pile',c:0});G.beep(400,.08,'square',.04);}
      else{G.toast('Hier liegen keine Steine mehr. Nimm einen von einer Platte.');G.SND.no();return false;}}
    else{const p=F.pl[i];if(!p)return false;
      if(F.carry){F.carry=false;p.st++;isend({a:'act',k:'plate',i,c:1});G.beep(520,.1,'square',.05);}
      else if(p.st>0){p.st--;F.carry=true;isend({a:'act',k:'plate',i,c:0});G.beep(400,.08,'square',.04);}
      else{G.toast('Erst einen Stein vom Haufen nehmen.');G.SND.no();return false;}}
    barSig='';texts();return true;}
  function pile(){
    if(!on()||R.sec!==2||G.state!=='play')return false;
    const F=R.F;if(F.sub!=='wgt'||F.done)return false;
    if(hostHereI())return guestStone('pile');
    if(F.carry){F.carry=false;F.pile++;G.beep(300,.08,'square',.04);}
    else if(F.pile>0){F.carry=true;F.pile--;G.beep(400,.08,'square',.04);}
    else{G.toast('Hier liegen keine Steine mehr. Nimm einen von einer Platte.');G.SND.no();return false;}
    barSig='';texts();return true;
  }
  function plate(i){
    if(!on()||R.sec!==2||G.state!=='play')return false;
    const F=R.F,p=F.pl[i];if(F.sub!=='wgt'||F.done||!p)return false;
    if(hostHereI())return guestStone('plate',i);
    if(F.carry){F.carry=false;p.st++;G.beep(520,.1,'square',.05);}
    else if(p.st>0){p.st--;F.carry=true;G.beep(400,.08,'square',.04);}
    else{G.toast('Erst einen Stein vom Haufen nehmen.');G.SND.no();return false;}
    barSig='';texts();return true;
  }
  function pest(dt,a,cfg){
    const F=R.F;F.pT-=dt;if(F.pT>0)return;F.pT=cfg[0];
    const live=countIv('ivP');if(live>=cfg[2])return;
    spawnMix({RL:Math.min(cfg[1],cfg[2]-live)},{ivP:1},()=>areaSpot(a));
  }
  /* ---------- Abschnitt 4: Anführer ---------- */
  function shieldOn(z){
    const F=R.F;F.shielded=true;F.shield++;F.phase=2;
    F.py=PY.map(p=>({x:p[0],z:p[1],hp:BOSS.pyHits,fl:0}));refresh();
    z.hp=Math.max(z.hp,1);barSig='';texts();
    G.banner('Schild!');G.toast(BOSS.name+' hat einen Schild! Zerschlag die 3 Kristalle mit dem Schwert.');
    G.beep(180,.6,'sawtooth',.07,200);
  }
  function hitPylon(k,net){
    if(!on()||R.sec!==3)return false;
    const F=R.F,p=F.py[k];if(!F.shielded||!p||p.hp<=0)return false;
    if(hostHereI()&&!net){isend({a:'act',k:'py',j:k});p.fl=.2;G.beep(700,.1,'square',.05);return true;}
    p.hp--;p.fl=.2;G.puff(p.x,1.4,p.z,[.8,.4,1],8);G.beep(700,.1,'square',.05);
    if(p.hp<=0){G.noise(.3,.25,2000);refresh();
      if(F.py.every(q=>q.hp<=0)){F.shielded=false;barSig='';const z=F.z;
        if(alive(z)){z.frozen=BOSS.stun;F.mode='walk';F.st=BOSS.stun+rnd(1,2);}
        G.banner('Schild weg!');G.toast(BOSS.name+' ist benommen. Schlag zu!');}}
    barSig='';return true;
  }
  function stompAt(F,x,z,r,f){
    fx.push({x,z,t:0,r});G.noise(.5,.35,160);G.beep(55,.5,'sawtooth',.1,-20);G.puff(x,.3,z,[.6,.4,.8],20);
    if(hyp(P.x-x,P.z-z)<=r&&P.y<1.2&&P.inv<=0&&P.protect<=0){
      if(G.damagePlayer(f*R.href,true,{x,z,iv:1,stomp:1})!==0){const dx=P.x-x,dz=P.z-z,l=hyp(dx,dz)||1;P.kx+=dx/l*10;P.kz+=dz/l*10;}}
  }
  function bossAI(dt){
    const F=R.F,B=BOSS;
    if(!F.z){F.delay-=dt;if(F.delay<=0){F.z=put('RB',BOSS_AT.x,BOSS_AT.z,{ivBoss:1,boss:true});
      G.banner(B.name+'!');G.beep(62,1.1,'sawtooth',.09,-16);G.noise(.7,.2,220);barSig='';}return;}
    const z=F.z;if(!alive(z))return;
    for(const p of F.py)if(p.fl>0)p.fl-=dt;
    F.sumT-=dt;if(F.sumT<=0){F.sumT=B.sum.every;const live=countIv('ivMin');
      if(live<B.sum.max){spawnMix({RZ:Math.min(B.sum.n,B.sum.max-live)},{ivMin:1},()=>{for(let i=0;i<20;i++){const a=rng()*TAU,x=z.x+Math.cos(a)*4,zz=z.z+Math.sin(a)*4;if(okSpot(x,zz,Z4))return[x,zz];}return null;});
        G.toast(B.name+' ruft Hilfe aus dem Riss!');}}
    if(z.frozen>0)return;
    F.st-=dt;
    if(F.mode==='walk'){
      if(F.phase>=2&&!F.shielded){F.jumpT-=dt;if(F.jumpT<=0){F.mode='jwarn';F.st=B.jump.warn;F.cx=P.x;F.cz=P.z;G.beep(300,F.st,'sine',.05,-200);
        G.toast('Riss-Sprung! Lauf aus dem lila Kreis!');return;}}
      if(F.st<=0){F.mode='warn';F.st=B.stomp.warn;F.cx=z.x;F.cz=z.z;G.beep(90,F.st,'sawtooth',.06,60);}
      return;}
    z.atkCd=Math.max(z.atkCd||0,.5);z.wind=0;
    if(F.mode==='warn'){z.x=F.cx;z.z=F.cz;if(F.st>0)return;stompAt(F,F.cx,F.cz,B.stomp.r,B.stomp.f);F.mode='rest';F.st=B.stomp.rest;return;}
    if(F.mode==='jwarn'){if(F.st>0)return;G.puff(z.x,1.5,z.z,[.5,.2,.7],16);z.x=F.cx;z.z=F.cz;z.kx=z.kz=0;
      stompAt(F,F.cx,F.cz,B.jump.r,B.jump.f);F.mode='rest';F.st=B.jump.rest;F.jumpT=rnd(B.jump.every[0],B.jump.every[1]);return;}
    if(F.st<=0){F.mode='walk';F.st=rnd(B.stomp.every[0],B.stomp.every[1]);}
  }
  function bossDown(){
    G.banner(BOSS.name+' besiegt!');
    for(let i=0;i<5;i++)setTimeout(()=>G.beep([392,494,587,784,988][i],i===4?.6:.14,'square',.06),i*130);
    complete();reward();
  }

  /* ================= 13.12.: Mehrspieler im Riss (Kanal 'ivs') =================
     Vorher lief der Riss auf jedem Gerät für sich: eigene Wellen, eigene Zahlen-Tafel, eigene Spiegel und Platten.
     Die Zombies des Gasts entfernte mp.js, die Spiegel-Zombies des Gastgebers entfernte dieser Mod beim Gast: der Gast
     kam nie weiter. Jetzt führt der Gastgeber: er schickt Abschnitt und Rätsel-Stand, der Gast schickt Antworten, Spiegel,
     Steine, Schlüssel, Tor, Pylonen und „weiter“. Alle gehen zusammen in den nächsten Abschnitt (Vorschlag).
     Mitspieler auf den Platten wiegen mit. Den Sieg bekommt jeder selbst. Gastgeber weg: der Abschnitt beginnt für den Gast neu. */
  const ICH='ivs';
  const roleI=()=>{try{const m=G.shared.mp;return m&&m.role||null;}catch(e){return null;}};
  const hostHereI=()=>!!(G.NET&&G.NET.guest)&&on();
  const leadHereI=()=>roleI()==='host'&&on()&&!!(G.NET&&G.NET.remotes&&G.NET.remotes.length);
  function isend(d,latest){try{const m=G.shared.mp;if(m&&m.role&&m.send)m.send(ICH,d,latest?{latest:true}:undefined);}catch(e){}}
  const bodiesI=()=>{const o=[{x:P.x,z:P.z}];try{if(roleI()==='host'&&G.NET&&G.NET.remotes)for(const r of G.NET.remotes)if(r&&r.alive!==false)o.push({x:r.x,z:r.z});}catch(e){}return o;};
  let iSig='',iAge=0,iT=0,iHello=0,iSyncT=0,netI=null;
  function snapI(){const F=R.F,o={a:'st',rid:R.rid||0,s:R.sec,dn:F.done?1:0};
    if(R.sec===0)o.wv=F.wave;
    else if(R.sec===1){o.k=F.key?1:0;o.o=F.open?1:0;o.am=F.amb|0;}
    else if(R.sec===2){Object.assign(o,{sub:F.sub,si:F.subI,q:[F.q.a,F.q.b,F.q.op,F.q.ans,F.q.opts],qn:F.qn,qN:F.qN,ql:Math.round(F.qLeft*10)/10,qo:F.qOn?1:0,lk:F.lock>0?1:0,
      src:F.src,mir:F.mir.map(m=>[m.i,m.j,m.s]),tg:F.target,tx:F.tx,tz:F.tz,pl:F.pl.map(p=>[p.need,p.st,p.w|0]),pile:F.pile});}
    else{o.sh=F.shielded?1:0;o.py=(F.py||[]).map(p=>[p.x,p.z,p.hp]);}
    return o;}
  function pushI(force){
    if(!leadHereI()||!R.F)return;const st=snapI(),sig=JSON.stringify(st);
    if(!force&&sig===iSig&&iAge<1.5)return;iSig=sig;iAge=0;isend(st,!force);
  }
  G.mpChans=G.mpChans||{};
  G.mpChans[ICH]=(d,from)=>{try{igot(d,from|0);}catch(e){err(e);}};
  function igot(d,from){
    if(!d||!on()||!R.F)return;
    if(roleI()==='host'){
      if(d.a==='hello'){pushI(true);return;}
      if(d.a!=='act')return;const F=R.F;
      if(d.k==='next'&&(d.s|0)===R.sec)next(true);
      else if(d.k==='key')takeKey(true);
      else if(d.k==='gate')openGate(true);
      else if(d.k==='ans'&&R.sec===2&&F.q&&d.q===F.q.txt)answer(d.i|0,true);
      else if(d.k==='turn')turn(d.j|0,true);
      else if(d.k==='py')hitPylon(d.j|0,true);
      else if(d.k==='pile'&&R.sec===2&&F.sub==='wgt'){if(d.c)F.pile++;else if(F.pile>0)F.pile--;barSig='';texts();}
      else if(d.k==='plate'&&R.sec===2&&F.sub==='wgt'){const p=F.pl[d.i|0];if(p){if(d.c)p.st++;else if(p.st>0)p.st--;barSig='';texts();}}
      pushI(true);return;}
    if(d.a==='st'&&hostHereI())applyI(d);
  }
  function applyI(d){
    const n=clamp(d.s|0,0,3);
    if(!netI||netI.rid!==d.rid||R.sec!==n){
      for(const z of G.zombies)if(z.iv&&!z.net)z.dead=true;
      R.sec=n;R.F=makeSection(n);R.F.adopt=true;const dd=D();dd.best=Math.max(dd.best||0,n+1);dd.last=n+1;
      const st=STARTS[n];P.x=st.x;P.z=st.z;P.y=0;P.vy=0;P.yaw=st.yaw;P.kx=P.kz=0;P.protect=Math.max(P.protect,2.5);
      G.banner('Abschnitt '+(n+1)+': '+NAMES[n]);later.push([1,()=>{if(on()&&R.sec===n)G.toast(R.F.intro);}]);}
    const was=netI;netI={rid:d.rid,s:n};iSyncT=0;
    const F=R.F;
    if(n===0)F.wave=d.wv|0;
    else if(n===1){if(d.k&&!F.key&&was)G.toast('Ein Mitspieler hat den Schlüssel!');F.key=!!d.k;F.open=!!d.o;F.amb=d.am|0;}
    else if(n===2){const oldSub=F.sub,oldQn=F.qn;
      F.sub=d.sub;F.subI=d.si|0;if(Array.isArray(d.q))F.q={a:d.q[0],b:d.q[1],op:d.q[2],ans:d.q[3],opts:d.q[4],txt:d.q[0]+d.q[2]+d.q[1]+'=?'};
      F.qn=d.qn|0;F.qN=d.qN|0;F.qLeft=+d.ql||0;F.qOn=!!d.qo;F.lock=d.lk?Q_LOCK:0;
      F.src=d.src|0;if(Array.isArray(d.mir))F.mir=d.mir.map((m,k)=>({i:m[0]|0,j:m[1]|0,s:m[2]|0,fl:F.mir&&F.mir[k]?F.mir[k].fl:0}));F.target=d.tg;F.tx=+d.tx;F.tz=+d.tz;F.beam=trace(F);
      if(Array.isArray(d.pl))d.pl.forEach((q,i)=>{const p=F.pl[i];if(p){p.need=q[0]|0;p.st=q[1]|0;p.w=q[2]|0;}});F.pile=Math.max(0,(d.pile|0)-(F.carry?0:0));
      if(was&&oldSub!==F.sub){G.SND.quest();G.toast(F.sub==='mir'?'Die Tafel ist gelöst! Jetzt die Spiegel.':F.sub==='wgt'?'Das Licht trifft den Kristall! Jetzt die Platten.':'');}
      else if(was&&F.qn>oldQn)G.beep(523+F.qn*110,.16,'square',.06);
      else if(was&&F.qn<oldQn&&F.lock>0)G.beep(110,.4,'sawtooth',.08,-30);}
    else{F.shielded=!!d.sh;if(Array.isArray(d.py))F.py=d.py.map((q,k)=>({x:+q[0],z:+q[1],hp:q[2]|0,fl:F.py&&F.py[k]?F.py[k].fl:0}));}
    refresh();barSig='';texts();
    if(d.dn&&!F.done){complete();if(n===3&&was){G.banner(BOSS.name+' besiegt!');reward();}}
  }
  function netTickI(dt){
    if(hostHereI()){iHello-=dt;iSyncT+=dt;if((!netI||iSyncT>4)&&iHello<=0){iHello=2;isend({a:'hello'});}return;}
    if(netI){netI=null;
      /* Gastgeber weg: der Abschnitt beginnt auf meinem Gerät neu, damit niemand feststeckt */
      if(R.F&&!R.F.done)setupSection(R.sec);
      G.toast('Der Gastgeber ist nicht mehr im Riss. Du spielst allein weiter.');}
    if(leadHereI()){iT+=dt;iAge+=dt;if(iT>=.2){iT=0;pushI(false);}}
  }
  /* 13.12.: auch wenn beim Gastgeber ein Fenster offen ist (HOOK.update ruht), geht der Stand weiter an die Gäste (mods/mp.js ruft G.mpIdle) */
  (G.mpIdle=G.mpIdle||[]).push(dt=>{try{if(R&&leadHereI()){iT+=dt;iAge+=dt;if(iT>=.2){iT=0;pushI(false);}}}catch(e){console.error('Mod-Fehler',e);}});

  /* ================= Belohnung ================= */
  function pay(c){const S=G.S,room=Math.max(0,Math.floor(G.bagCap()-S.coins)),take=Math.min(room,c);if(take>0)G.addCoins(take);if(c>take){const dd=D();dd.coinsOwed=(dd.coinsOwed||0)+(c-take);}return take;}
  function collect(){const dd=D(),S=G.S,room=Math.max(0,Math.floor(G.bagCap()-S.coins)),take=Math.min(room,dd.coinsOwed||0);
    if(take<=0){G.toast('Dein Beutel ist voll. Im Shop gibt es einen größeren.');G.SND.no();return 0;}
    G.addCoins(take);dd.coinsOwed-=take;G.SND.coin();G.toast('+'+fmt(take)+' Münzen abgeholt.');G.save();return take;}
  function reward(){
    const dd=D(),sh=G.shared,first=!dd.immune,lines=[];
    dd.wins=(dd.wins||0)+1;dd.best=5;
    const R0=first?REWARD:AGAIN,c=R0.coins,xp=Math.round(R0.lv*G.xpNeed());
    if(first){dd.immune=true;lines.push('Riss-Herz: Statuseffekte wirken nicht mehr auf dich!');
      try{sh.album&&sh.album.give('inv_herz');}catch(e){err(e);}}
    pay(c);G.gainXp(xp);lines.push('+'+fmt(c)+' Münzen','+'+fmt(xp)+' XP');
    if(first){
      if(sh.pass&&sh.pass.addPoints){try{sh.pass.addPoints(REWARD.pass);lines.push('+'+REWARD.pass+' Pass-Punkte');}catch(e){err(e);}}
      if(sh.forge){G.mat('wstein',REWARD.stones);G.mat('rstein',REWARD.stones);lines.push('+'+REWARD.stones+' Waffensteine und +'+REWARD.stones+' Rüstungssteine');}}
    if(dd.coinsOwed>0)lines.push('Dein Beutel ist voll. Den Rest holst du im Inventar unter „Modi“ ab.');
    const list=first?'<div class="ivNote">Das hält dein Riss-Herz ab: '+G.esc(EFFECTS.filter(e=>e.ok).map(e=>e.short).join(', '))+'.</div>':'';
    later.push([1.2,()=>showBox(first?'Die Invasion ist besiegt!':'Wieder gewonnen!',first?'Du hast den Riss bezwungen. Das ist deine Belohnung:':'Du hast die Invasion noch einmal geschafft.',
      lines.map(t=>'<div class="ivRw">'+G.esc(t)+'</div>').join('')+list,[{t:'Super!',fn:closeBox}])]);
    G.save();
  }

  /* ================= Hooks im Kampf ================= */
  HOOK.kill.push((z,reward0)=>{
    if(z&&z.iv){if(!on())return;R.kills++;barSig='';
      if(z.ivBoss&&R.sec===3)bossDown();
      return;}
    tryDrop(z,reward0);
  });
  HOOK.hurt.push((z,dd)=>{
    if(!z||!z.ivBoss||!on()||R.sec!==3)return;
    const F=R.F;
    if(F.shielded){z.hp=Math.min(z.max,z.hp+dd);G.floatText(z.x,z.y+BOSS.size*2.3,z.z,'Schild!','hs');return;}
    const at=BOSS.shieldAt[F.shield];
    if(at!==undefined&&z.hp<z.max*at){z.hp=Math.ceil(z.max*at);shieldOn(z);}
  });
  HOOK.incoming.push((dmg,raw,src)=>{
    if(G.S.world===idx){
      if(raw&&!src)return 0;                    // Wetter und Ähnliches zählt im Riss nicht
      if(src&&src.iv&&src.ivA>0&&!raw&&R)return src.ivA*R.href/Math.max(.2,1-G.armorRed());
      return;}
    if(!immune()||!raw||src)return;
    const why=statusDmg();if(why){blocked(why);return 0;}
  });
  HOOK.zombie.push(z=>{
    if(z.iv&&on())z.aggro=true;
    if(immNow&&(z.t.neid||z.t.laugh)&&!(z.abT>=1))z.abT=1;   // Riss-Herz: Neidzombie und Mannfred kommen nicht mehr zum Zug
  });
  HOOK.attack.push(()=>{
    if(!on())return;
    const F=R.F,fx0=Math.sin(P.yaw),fz0=-Math.cos(P.yaw);
    const near=(x,z,r)=>{const dx=x-P.x,dz=z-P.z,l=hyp(dx,dz);return l<r&&(l<.8||(dx*fx0+dz*fz0)/l>.45)?l:-1;};
    if(R.sec===2&&F.sub==='mir'&&!F.done){let best=-1,bd=9;F.mir.forEach((q,k)=>{const l=near(MX[q.i],MZ[q.j],2.4);if(l>=0&&l<bd){bd=l;best=k;}});if(best>=0)turn(best);}
    else if(R.sec===2&&F.sub==='num'&&!F.done){let best=-1,bd=9;NUMP.forEach((p,k)=>{const l=near(p[0],p[1],2);if(l>=0&&l<bd){bd=l;best=k;}});if(best>=0)answer(best);}
    else if(R.sec===3&&F.shielded){F.py.forEach((p,k)=>{if(p.hp>0&&near(p.x,p.z,3.3)>=0)hitPylon(k);});}
  });
  HOOK.eat.push(id=>{
    if(!on())return;
    if(id===POT){R.hpPrev=G.S.hp;return;}
    const S=G.S,f=G.FOODS[id],mx=G.maxHp();
    const pre=S.hp<mx&&f?S.hp-f.heal:Math.min(R.hpPrev,mx);
    S.bonus=Math.min(S.bonus||0,R.bonusPrev||0);
    if(G.time-R.lastEat<FOOD_CD){S.hp=Math.max(1,pre);G.giveFood(id,1,true);
      G.toast('Im Riss kannst du nur alle '+FOOD_CD+' Sekunden essen. Noch '+Math.ceil(FOOD_CD-(G.time-R.lastEat))+' s. Ein Risstrank geht immer.');G.SND.no();R.hpPrev=S.hp;return;}
    S.hp=Math.min(S.hp,pre+mx*FOOD_CAP);R.lastEat=G.time;R.hpPrev=S.hp;
  });

  /* ================= Riss-Splitter: Fund, Leiste, Riss öffnen ================= */
  function tryDrop(z,reward0){
    if(!reward0||!z||z.iv)return false;
    if(!isMain(G.S.world)||G.inLager(z.x,z.z))return false;
    if(rng()>=DROP)return false;
    G.dropItem(z.x,z.z,{k:ITEM});const dr=G.drops[G.drops.length-1];if(dr&&dr.it&&dr.it.k===ITEM)pend.push(dr);
    G.beep(1320,.3,'sine',.05,400);G.floatText(z.x,z.y+2.6,z.z,'Etwas glitzert!','gain');
    return true;
  }
  function give(n){
    const dd=D();n=Math.max(1,n|0||1);dd.shards=(dd.shards||0)+n;dd.found=(dd.found||0)+n;
    G.giveTool(TOOL);try{G.shared.album&&G.shared.album.give('inv_splitter');}catch(e){err(e);}
    return dd.shards;
  }
  HOOK.takeItem.push(it=>{
    if(!it||it.k!==ITEM)return undefined;
    it.taken=true;const n=give(1);
    G.banner('Riss-Splitter!');G.SND.quest();
    G.toast(n>1?'Noch ein Riss-Splitter! Du hast jetzt '+n+'.':G.S.level>=LV||G.S.test?'Ein Riss-Splitter! Er summt. Nimm ihn in die Hand und benutz ihn, dann öffnet sich ein Riss.':'Ein Riss-Splitter! Er summt. Ab Level '+LV+' kannst du den Riss öffnen.');
    G.save();return true;
  });
  HOOK.dropDraw.push((dr,dyn,dynT)=>{
    if(!dr.it||dr.it.k!==ITEM)return false;
    const t=G.time,m=M.mul(M.tr(dr.x,.55+.1*Math.sin(t*3),dr.z),M.ry(t*1.8)),c=lit([.75,.4,1],.85+.15*Math.sin(t*5));
    dyn.box(m,-.1,-.25,-.1,.1,.25,.1,c);dyn.box(M.mul(m,M.rz(.5)),-.05,.1,-.05,.05,.4,.05,lit([1,.75,1]));
    dynT.box(null,dr.x-.12,0,dr.z-.12,dr.x+.12,3.2,dr.z+.12,lit([.7,.4,1]),.25+.1*Math.sin(t*4));
    return true;
  });
  const icon=()=>G.sprite('ivShard',['....p...','...pPp..','...pPp..','..pPPPp.','..pPwPp.','...pPp..','...pp...','....p...'],{p:'#7b3fd1',P:'#c79bff',w:'#ffffff'});
  G.toolDef(TOOL,{name:'Riss-Splitter',icon,
    use(){P.atkCd=.5;P.swing=.0001;ask();},
    hand(mesh,m,a){const t=G.time,c=lit([.75,.4,1],.85+.15*Math.sin(t*5));mesh.box(m,-.06,.05,-.06,.06,.42,.06,c);mesh.box(M.mul(m,M.rz(.4)),-.035,.25,-.035,.035,.55,.035,lit([1,.8,1]));},
    own(){return(peek().shards||0)>0;}});

  function canEnter(){
    if(R||back||modal||G.state!=='play'||!isMain(G.S.world))return 'x';
    if(G.S.level<LV&&!G.S.test)return 'Du bist noch zu schwach für den Riss. Ab Level '+LV+' kannst du ihn öffnen.';
    const sh=G.shared;
    if(sh.arena&&sh.arena.active)return 'Bring erst die Arena zu Ende.';
    if(sh.defense&&sh.defense.active)return 'Bring erst die Verteidigung zu Ende.';
    if((sh.boss&&sh.boss.active)||(sh.dragon&&sh.dragon.active))return 'Besiege erst den Boss, dann kannst du in den Riss.';
    try{for(const k of['frost','swamp','castle'])if(sh[k]&&sh[k].boss)return 'Besiege erst den Boss, dann kannst du in den Riss.';}catch(e){}
    const ev=sh.events&&sh.events.event;if(ev&&ev.id==='wanderer'&&ev.w&&ev.w.follow)return 'Bring erst den Wanderer ins Lager.';
    return '';
  }
  function ask(){
    if((peek().shards||0)<=0){G.toast('Du hast keinen Riss-Splitter.');G.SND.no();return false;}
    if(portal){G.toast('Der Riss ist schon offen. Geh hinein!');return false;}
    const why=canEnter();if(why){if(why!=='x'){G.toast(why);G.SND.no();}return false;}
    const rows='<div class="ivRw">Hinter dem Riss wartet eine unheimliche Welt: eine Zombie-Horde, ein Verlies, drei Rätsel und ihr Anführer.</div>'+
      '<div class="ivRw">Es wird sehr schwer. Dort heilst du dich nicht von selbst. Du bekommst '+POTIONS+' Risstränke, Essen hilft nur wenig.</div>'+
      '<div class="ivRw">Wer alles schafft, bekommt das Riss-Herz: Statuseffekte wirken nicht mehr auf dich.</div>'+
      '<div class="ivNote">Fällst du, zerfällt der Splitter. Alles andere behältst du.'+(peek().best?' Dein bester Versuch: '+bestTxt()+'.':'')+'</div>';
    return showBox('Riss-Splitter','Der Splitter summt und wird warm in deiner Hand.',rows,[{t:'Riss öffnen',fn:()=>{closeBox();openPortal();}},{t:'Noch nicht',alt:true,fn:closeBox}],'ask');
  }
  function openPortal(){
    if(portal||!isMain(G.S.world))return false;
    let x=P.x+Math.sin(P.yaw)*3,z=P.z-Math.cos(P.yaw)*3;
    if(G.tileAt(x,z)==='W'||G.losBlocked(P.x,P.z,x,z)){x=P.x;z=P.z;}
    portal={x,z,t:PORTAL_T,w:G.S.world};texts();
    G.toast('Der Riss ist offen! Geh hinein, bevor er sich schließt.');G.noise(.8,.25,900);G.beep(120,1,'sawtooth',.07,300);
    return true;
  }
  const bestTxt=()=>{const b=peek().best||0;return b>=5?'alles geschafft':'Abschnitt '+Math.min(4,b)+' von 4';};

  /* ================= Ablauf ================= */
  function givePotions(){const S=G.S;if(S.food[POT])return;const n=G.giveFood(POT,POTIONS,true);if(!n)G.toast('Kein Platz in der Leiste für die Risstränke! Mach einen Platz frei.');}
  function removePotions(){
    const S=G.S;delete S.food[POT];
    for(let i=0;i<S.hot.length;i++)if(S.hot[i]===POT){S.hot[i]=null;if(S.sel===i)S.sel=0;}
    if(G.resetSig)G.resetSig();
  }
  function enter(){
    const why=canEnter();if(why){if(why!=='x'){G.toast(why);G.SND.no();}return false;}
    const S=G.S,dd=D(),from=S.world;
    if((dd.shards||0)<=0)return false;
    dd.shards--;if(dd.shards<=0)G.takeTool(TOOL);
    dd.from=from;dd.run=1;dd.runs=(dd.runs||0)+1;dd.seen=true;S.maps[idx]=true;
    portal=null;
    S.hp=G.maxHp();P.stam=G.stamMax();
    leaving=true;try{G.travel(idx);}finally{leaving=false;}
    R={from,sec:0,F:null,dref:baseDmg(),href:G.maxHp(),kills:0,start:G.time,lastEat:-99,hpPrev:G.maxHp(),bonusPrev:S.bonus||0};
    snap.ok=false;later.length=0;clearAnimals();
    givePotions();
    setupSection(0);
    G.save();
    return true;
  }
  function toCamp(){
    const L=G.LAGER_SPAWN,S=G.S;
    P.x=L.x;P.z=L.z;P.y=0;P.vy=0;P.yaw=L.yaw;P.pitch=0;P.kx=P.kz=0;P.protect=Math.max(P.protect,4);
    S.hp=G.maxHp();P.stam=G.stamMax();D().run=0;
  }
  function goHome(from){
    const to=isMain(from)?from:0;
    if(G.S.world!==to){leaving=true;try{G.travel(to);}finally{leaving=false;}}
    toCamp();
  }
  function endRun(){R=null;fx.length=0;quitT=0;barSig='';D().run=0;removePotions();}
  function leave(won){
    if(!on())return false;
    const from=R.from,sec=R.sec;
    endRun();goHome(from);
    later.push([2.4,()=>G.toast(won?'Du bist zurück im Lager. Die Invasion ist besiegt!':'Du hast den Riss verlassen. Du bist bis Abschnitt '+(sec+1)+' gekommen. Der Splitter ist zerfallen.')]);
    G.save();return true;
  }
  function askLeave(){
    if(!on()||G.state!=='play')return false;
    if(quitT>0){quitT=0;return leave(false);}
    quitT=QUIT_T;barSig='';G.SND.no();
    G.toast('Wirklich aufgeben? Der Splitter zerfällt dann. '+(G.touch?'Tipp':'Klick')+' noch einmal.');
    return false;
  }
  function abort(){if(!R)return;endRun();later.push([3,()=>G.toast('Der Riss hat sich geschlossen.')]);}
  function giveBack(){
    const S=G.S;let any=false;
    for(let i=S.corpses.length-1;i>=0;i--){const c=S.corpses[i];if((c.w||0)!==idx)continue;
      S.corpses.splice(i,1);any=true;
      S.coins+=c.coins||0;
      if(c.sword>0){if(!S.ownS.includes(c.sword))S.ownS.push(c.sword);if(c.sword>S.sword)S.sword=c.sword;}
      for(const id in c.food){if(!G.FOODS[id]||id===POT)continue;S.food[id]=(S.food[id]||0)+c.food[id];}}
    delete S.food[POT];
    if(snap.ok){
      if(snap.sword>0&&S.ownS.includes(snap.sword)){S.sword=snap.sword;S.disarmed=false;}
      const hot=snap.hot.slice();
      for(let i=0;i<hot.length;i++){const h=hot[i];if(h===POT||(h&&G.FOODS[h]&&!(S.food[h]>0)))hot[i]=null;}
      if(hot.indexOf('sword')>=0){S.hot=hot;S.sel=S.hot[snap.sel]?snap.sel:0;}
      snap.ok=false;
    }
    for(const id in S.food){if(S.hot.indexOf(id)>=0)continue;for(let i=1;i<G.slotCount();i++)if(!S.hot[i]){S.hot[i]=id;break;}}
    for(let i=0;i<S.hot.length;i++){const h=S.hot[i];if(h&&G.TOOLS[h]){let own=true;try{own=!G.TOOLS[h].own||G.TOOLS[h].own();}catch(e){}if(!own)S.hot[i]=null;}}
    if((peek().shards||0)>0)G.giveTool(TOOL);
    if(G.resetSig)G.resetSig();
    return any;
  }
  function clearAnimals(){try{const p=G.shared.pets;if(p&&p.animals&&p.animals.length)p.animals.length=0;}catch(e){}}

  HOOK.death.push(()=>{
    portal=null;
    if(G.S.world!==idx)return;
    giveBack();
    const from=R?R.from:(peek().from||0),n=R?R.sec+1:0;
    D().deaths=(D().deaths||0)+1;
    endRun();
    back={from,n};
    const e=G.$('deadTxt');if(e)e.textContent='Der Riss hat dich besiegt. Du bist bis Abschnitt '+n+' von 4 gekommen. Der Splitter ist zerfallen, aber deine Sachen behältst du.';
  });
  HOOK.respawn.push(()=>{
    if(!back)return;
    const b=back;back=null;
    goHome(b.from);
    later.push([2.4,()=>G.toast('Du bist wieder im Lager. Mit einem neuen Riss-Splitter kannst du es noch einmal versuchen.')]);
  });
  HOOK.world.push(i=>{
    fx.length=0;strandT=0;pend.length=0;
    if(portal&&portal.w!==i)portal=null;
    if(i===idx)clearAnimals();
    else if(R&&!leaving)abort();
  });
  HOOK.start.push(()=>{
    d=null;const dd=D(),S=G.S;
    R=null;back=null;later.length=0;fx.length=0;snap.ok=false;quitT=0;barSig='';modal='';ov.hidden=true;portal=null;pend.length=0;
    giveBack();removePotions();
    if(dd.run||S.world===idx){
      if(S.sword>0&&!S.ownS.includes(S.sword))S.ownS.push(S.sword);
      goHome(dd.from);P.protect=6;
      later.push([2.5,()=>G.toast('Du bist wieder im Lager. Der Riss hat sich geschlossen.')]);
    }
    if((dd.shards||0)>0)G.giveTool(TOOL);else G.takeTool(TOOL);
    texts();bar();
  });

  /* ================= Riss-Herz: Immunität gegen Statuseffekte =================
     Abgedeckt (siehe Bericht): Lachen (Mannfred), Schwert wegwerfen (Neidzombie), Festhalten (Zombie-Schreier, Falle im Geisterdorf),
     Eiskalt (Frostzombie), Kälte auf dem Frostgipfel, Klebrige Pfütze, Regen und Gewitter bremsen, Wetter ohne passende Kleidung,
     Gift (Giftwolken) samt Sicht, Feuer am Boden (Drache). */
  const EFFECTS=[
    {id:'laugh',name:'Lachen (Mannfred)',short:'Lachen',src:'Kern',ok:true},
    {id:'disarm',name:'Schwert wegwerfen (Neidzombie)',short:'Schwert wegwerfen',src:'Kern',ok:true},
    {id:'root',name:'Festhalten (Zombie-Schreier, Falle im Geisterdorf)',short:'Festhalten',src:'events, swamp',ok:true},
    {id:'chill',name:'Eiskalt: langsam nach Frostzombie-Treffer',short:'Eiskälte',src:'frost',ok:true},
    {id:'cold',name:'Kälte auf dem Frostgipfel (langsam, Schaden)',short:'Kälte',src:'frost',ok:true},
    {id:'puddle',name:'Klebrige Pfütze (langsam)',short:'klebrige Pfützen',src:'maker',ok:true},
    {id:'rain',name:'Regen und Gewitter bremsen',short:'Regen-Bremse',src:'weather',ok:true},
    {id:'clothes',name:'Wetter ohne passende Kleidung (schwächer, Schaden)',short:'falsche Kleidung',src:'weather',ok:true},
    {id:'poison',name:'Gift in den Giftwolken (Schaden und keine Sicht)',short:'Gift',src:'boss',ok:true},
    {id:'fire',name:'Feuer am Boden (Drache)',short:'Feuer am Boden',src:'dragon',ok:true}];
  let immNow=false,immCls=null,ownRes=false,pudT=0,lastWhy='',shownT=-9;const told={},floatT={};
  function blocked(why){
    const t=G.time;lastWhy=why;shownT=t+2;
    if(!(floatT[why]>t)){floatT[why]=t+1.5;G.floatText(P.x,P.y+2.3,P.z,'Immun!','gain');}
    if(!told[why]){told[why]=true;G.toast('Dein Riss-Herz schützt dich: '+why+' wirkt nicht.');}
  }
  function statusDmg(){
    const sh=G.shared;
    try{
      if(sh.boss&&sh.boss.inCloud)return 'Gift';
      if(sh.dragon&&sh.dragon.burning)return 'Feuer';
      const fr=sh.frost;if(fr&&G.S.world===fr.idx&&!sh.weather&&!G.inLager(P.x,P.z)&&G.elemRes()<40)return 'Kälte';
      if(sh.weather&&sh.weather.exposed)return 'Falsche Kleidung';
    }catch(e){}
    return '';
  }
  function immuneTick(dt){
    const sh=G.shared;
    if(P.laugh>0){P.laugh=0;blocked('Lachen');}
    if(!(P.laughImm>=.5))P.laughImm=.5;
    if(P.root>0){P.root=0;blocked('Festhalten');}
    {const S=G.S;if(S.disarmed&&S.drop){const sw=S.drop.sword;if(!S.ownS.includes(sw))S.ownS.push(sw);S.sword=sw;S.disarmed=false;S.drop=null;if(G.resetSig)G.resetSig();blocked('Schwert wegwerfen');}}
    const w=sh.weather;
    try{if(w){if(w.resOverride===null||w.resOverride===undefined||ownRes){if(w.resOverride!==100)w.resOverride=100;ownRes=true;}
      const k=w.KINDS&&w.KINDS[w.kind];if(k&&k.slow>0)MOD.pSpeed/=k.slow;}}catch(e){err(e);}
    try{const fr=sh.frost;if(fr&&G.S.world===fr.idx){
      if(fr.chill>0&&fr.COLD){MOD.pSpeed/=fr.COLD.chillSlow;blocked('Eiskälte');}
      if(!w&&!G.inLager(P.x,P.z)&&G.elemRes()<40&&fr.COLD)MOD.pSpeed/=fr.COLD.slow;}}catch(e){err(e);}
    if(pudT>0){pudT-=dt;try{const mk=sh.maker;if(mk&&mk.CFG&&mk.CFG.pudSlow>0)MOD.pSpeed/=mk.CFG.pudSlow;}catch(e){}}
    try{const b=sh.boss;if(b&&(b.active||(b.clouds&&b.clouds.length))&&MOD.fog[1]<40){MOD.fog[0]=Math.max(MOD.fog[0],10);MOD.fog[1]=Math.max(MOD.fog[1],40);}}catch(e){}
  }
  function releaseRes(){try{const w=G.shared.weather;if(w&&ownRes&&w.resOverride===100)w.resOverride=null;}catch(e){}ownRes=false;}
  const HIDE={'Eiskalt: du bist langsamer':1,'Du frierst':1,'In der Falle!':1,'Du kannst dich nicht bewegen':1};

  /* ================= Jedes Bild ================= */
  HOOK.update.push(dt=>{
    if(G.state!=='play')return;
    const S=G.S;
    immNow=immune();if(immNow)immuneTick(dt);else if(ownRes)releaseRes();
    if(immNow!==immCls){immCls=immNow;document.body.classList.toggle('iv-imm',immNow);}
    for(let i=0;i<later.length;i++){const l=later[i];l[0]-=dt;if(l[0]<=0){later.splice(i--,1);try{l[1]();}catch(e){err(e);}}}
    for(let i=fx.length-1;i>=0;i--){fx[i].t+=dt;if(fx[i].t>=.5)fx.splice(i,1);}
    if(quitT>0){quitT-=dt;if(quitT<=0)barSig='';}
    if(S.world!==idx){
      if(R)abort();
      if(portal){portal.t-=dt;
        if(portal.t<=0){portal=null;texts();G.toast('Der Riss hat sich wieder geschlossen. Dein Splitter ist noch da.');}
        else{const inP=hyp(P.x-portal.x,P.z-portal.z)<1.1&&P.y<1.5;if(inP&&!portal.inside){portal.inside=true;enter();}else if(!inP)portal.inside=false;}}
      if(pend.length){pendT-=dt;if(pendT<=0){pendT=1;for(let i=pend.length-1;i>=0;i--){const p=pend[i];
        if(p.it.taken){pend.splice(i,1);continue;}if(G.drops.indexOf(p)<0)G.drops.push(p);}}}
      return;
    }
    /* Stimmung im Riss */
    const dk=R&&R.sec===1,L=dk?DARK:LIGHT,FG=dk?FOG_D:FOG;
    MOD.fog[0]=FG[0];MOD.fog[1]=FG[1];for(let j=0;j<3;j++){MOD.sky[j]=SKY[j];MOD.light[j]=L[j];}
    if(!R){if(!back){strandT+=dt;if(strandT>1.5){strandT=0;goHome(peek().from||0);G.toast('Der Riss ist geschlossen.');}}return;}
    const Z=ZONES[R.sec];P.x=clamp(P.x,Z.x0+1,Z.x1-1);P.z=clamp(P.z,Z.z0+1,Z.z1-1);
    for(const z of G.zombies)if(!z.iv&&!z.net&&!z.dead)z.dead=true;   // 13.12.: Spiegel-Zombies des Gastgebers (z.net) bleiben
    {const h=S.hot,sh=snap.hot;sh.length=h.length;for(let i=0;i<h.length;i++)sh[i]=h[i];snap.sel=S.sel;snap.sword=S.disarmed&&S.drop?S.drop.sword:S.sword;snap.ok=true;}
    R.hpPrev=S.hp;R.bonusPrev=S.bonus||0;
    G.FOODS[POT].heal=Math.max(1,Math.round(G.maxHp()*POT_HEAL));
    const F=R.F;F.t+=dt;
    netTickI(dt);
    if(F.done){const e=EXITS[R.sec];if(hyp(P.x-e.x,P.z-e.z)<1.1&&P.y<1.5)next();return;}
    MOD.regen=0;
    if(hostHereI()){   // 13.12.: Gast mit Gastgeber im Riss: Ablauf, Zombies und Rätsel-Stand kommen vom Gastgeber
      if(R.sec===1){spikes(dt);}
      else if(R.sec===2){if(F.lock>0)F.lock-=dt;if(F.sub==='num'&&F.qOn){F.qLeft-=dt;const sc=Math.ceil(F.qLeft);if(sc!==F.qSec){F.qSec=sc;barSig='';}}
        for(const m of F.mir||[])if(m.fl>0)m.fl-=dt;if(F.sub==='wgt'&&F.carry)MOD.pSpeed*=CARRY_SLOW;}
      else if(R.sec===3){for(const q of F.py||[])if(q.fl>0)q.fl-=dt;}
      return;}                               // keine Heilung von selbst, nur Tränke, Essen und die Belohnung nach jedem Abschnitt
    if(R.sec===0){
      if(countIv('ivW')===0){F.breakT-=dt;if(F.breakT<=0){
        if(F.wave>=WAVES.length){complete();return;}
        F.wave++;spawnMix(WAVES[F.wave-1],{ivW:1},riftSpot);F.breakT=WAVE_BREAK;barSig='';
        G.toast('Welle '+F.wave+' von '+WAVES.length+'!');G.beep(330,.2,'sawtooth',.05);}}
    }else if(R.sec===1){
      spikes(dt);if(G.state!=='play')return;
      if(!F.amb&&bodiesI().some(q=>q.x>AMB.x0&&q.x<AMB.x1&&q.z>AMB.z0&&q.z<AMB.z1)){F.amb=1;refresh();barSig='';
        spawnMix(AMBUSH,{ivAmb:1},cellSpot(AMB_AT));G.banner('Hinterhalt!');G.toast('Die Gitter sind zu! Besiege alle Zombies im Raum.');G.noise(.4,.3,300);}
      else if(F.amb===1&&countIv('ivAmb')===0){F.amb=2;refresh();barSig='';G.toast('Die Gitter sind wieder offen. Weiter!');G.SND.quest();}
    }else if(R.sec===2){
      if(F.sub==='num'){
        if(F.lock>0)F.lock-=dt;
        if(!F.qOn&&P.z<67.5){F.qOn=true;barSig='';}
        if(F.qOn){F.qLeft-=dt;const s=Math.ceil(F.qLeft);if(s!==F.qSec){F.qSec=s;barSig='';if(s>0&&s<=3)G.beep(1100,.05,'square',.05);}
          if(F.qLeft<=0)wrongQ('Zu langsam! Fang von vorn an.');}
      }else if(F.sub==='mir'){
        pest(dt,AREA.mir,F.pMir||PEST.mir);for(const m of F.mir)if(m.fl>0)m.fl-=dt;
        if(F.beam.key===F.target){F.hitT+=dt;if(F.hitT>=.6)nextSub();}
      }else if(F.sub==='wgt'){
        pest(dt,AREA.wgt,F.pWgt||PEST.wgt);if(F.carry)MOD.pSpeed*=CARRY_SLOW;
        let ok=true;for(const p of F.pl){const w=plateW(p);if(w!==p.need)ok=false;if(w!==p.w){p.w=w;barSig='';}}
        if(ok){G.toast('Alle Platten sind richtig!');nextSub();}
      }
    }else bossAI(dt);
  });

  /* ================= Dinge zum Benutzen und Hindernisse ================= */
  const IT_PORTAL={id:'ivPortal',x:-999,z:-999,r:2.4,txt:'Rechtsklick: In den Riss gehen',tt:'Antippen: In den Riss',use(){enter();}};
  const IT_GO={id:'ivGo',x:-999,z:-999,r:2.6,txt:'',tt:'',use(){next();}};
  const IT_KEY={id:'ivKey',x:-999,z:-999,r:2.2,txt:'Rechtsklick: Schlüssel nehmen',tt:'Antippen: Schlüssel',use(){takeKey();}};
  const IT_GATE={id:'ivGate',x:-999,z:-999,r:2.4,txt:'',tt:'',use(){openGate();}};
  const IT_NUM=NUMP.map((p,k)=>({id:'ivNum'+k,x:-999,z:-999,r:2,txt:'',tt:'',use(){answer(k);}}));
  const IT_MIR=[...Array(MIR_MAX).keys()].map(k=>({id:'ivMir'+k,x:-999,z:-999,r:1.9,txt:'Rechtsklick: Spiegel drehen',tt:'Antippen: Spiegel drehen',use(){turn(k);}}));
  const IT_PILE={id:'ivPile',x:-999,z:-999,r:2.2,txt:'',tt:'',use(){pile();}};
  const IT_PL=PLW.map((p,k)=>({id:'ivPl'+k,x:-999,z:-999,r:1.9,txt:'',tt:'',use(){plate(k);}}));
  const LIST_IN=[IT_GO,IT_KEY,IT_GATE,...IT_NUM,...IT_MIR,IT_PILE,...IT_PL];
  const put2=(it,x,z,show)=>{it.x=show?x:-999;it.z=show?z:-999;};
  function texts(){
    put2(IT_PORTAL,portal?portal.x:0,portal?portal.z:0,!!portal&&G.S.world===portal.w);
    const F=R&&R.F,sec=R?R.sec:-1;
    const e=sec>=0?EXITS[sec]:null;put2(IT_GO,e?e.x:0,e?e.z:0,!!(F&&F.done));
    IT_GO.txt=sec>=3?'Rechtsklick: Zurück nach Hause':'Rechtsklick: Durch das Riss-Tor';IT_GO.tt=sec>=3?'Antippen: Nach Hause':'Antippen: Riss-Tor';
    put2(IT_KEY,KEY.x,KEY.z,sec===1&&!F.key);
    put2(IT_GATE,GATE.x1+.9,(GATE.z0+GATE.z1)/2,sec===1&&!F.open);
    IT_GATE.txt=F&&F.key?'Rechtsklick: Tor aufschließen':'Tor (verschlossen)';IT_GATE.tt=F&&F.key?'Antippen: Aufschließen':'Tor (verschlossen)';
    const num=sec===2&&F.sub==='num'&&!F.done;
    IT_NUM.forEach((it,k)=>{put2(it,NUMP[k][0],NUMP[k][1],num);if(num){it.txt='Rechtsklick: '+F.q.opts[k]+' wählen';it.tt='Antippen: '+F.q.opts[k];}});
    const mir=sec===2&&F.sub==='mir'&&!F.done;
    IT_MIR.forEach((it,k)=>{const q=mir&&F.mir[k];put2(it,q?MX[q.i]:0,q?MZ[q.j]:0,!!q);});
    const wg=sec===2&&F.sub==='wgt'&&!F.done;
    put2(IT_PILE,PILE.x,PILE.z,wg);
    if(wg){IT_PILE.txt=F.carry?'Rechtsklick: Stein zurücklegen':'Rechtsklick: Stein nehmen ('+F.pile+' da)';IT_PILE.tt=F.carry?'Antippen: Zurücklegen':'Antippen: Stein nehmen';}
    IT_PL.forEach((it,k)=>{const p=wg&&F.pl[k];put2(it,PLW[k][0],PLW[k][1]+1.3,!!p);
      if(p){it.txt=F.carry?'Rechtsklick: Stein ablegen ('+p.st+' liegen, '+p.need+' nötig)':'Rechtsklick: Stein nehmen ('+p.st+' liegen)';it.tt=F.carry?'Antippen: Ablegen':'Antippen: Stein nehmen';}});
  }
  HOOK.interact.push(w=>{texts();return w===idx?LIST_IN:isMain(w)?[IT_PORTAL]:[];});
  HOOK.solids.push((add,world)=>{
    if(world!==idx)return;
    const o={opaque:true},wb=Z=>{add(Z.x0-4,Z.z0-4,Z.x1+4,Z.z0+1,4,o);add(Z.x0-4,Z.z1-1,Z.x1+4,Z.z1+4,4,o);add(Z.x0-4,Z.z0-4,Z.x0+1,Z.z1+4,4,o);add(Z.x1-1,Z.z0-4,Z.x1+4,Z.z1+4,4,o);};
    wb(Z1);wb(Z3);wb(Z4);
    DGRID.forEach((row,r)=>{let c=0;while(c<20){if(row[c]!=='#'){c++;continue;}let e=c;while(e<20&&row[e]==='#')e++;add(40+2*c,4+2*r,40+2*e,6+2*r,3.6,o);c=e;}});
    sol={gate:add(GATE.x0,GATE.z0,GATE.x1,GATE.z1,3.6,o)||null,bars:BARS.map(b=>add(b.x0,b.z0,b.x1,b.z1,3,{})).filter(Boolean),
      b1:add(B1.x0,B1.z0,B1.x1,B1.z1,4,o)||null,b2:add(B2.x0,B2.z0,B2.x1,B2.z1,4,o)||null,
      mir:[...Array(12).keys()].map(k=>add(MX[k%4]-.32,MZ[Math.floor(k/4)]-.32,MX[k%4]+.32,MZ[Math.floor(k/4)]+.32,1.7,{})||null),
      py:PY.map(p=>add(p[0]-.5,p[1]-.5,p[0]+.5,p[1]+.5,2.6,{})||null)};
    for(const p of NUMP)add(p[0]-.35,p[1]-.35,p[0]+.35,p[1]+.35,1.2);
    add(PILE.x-.6,PILE.z-.6,PILE.x+.6,PILE.z+.6,.7);
    setFix();
  });

  /* ================= Aussehen ================= */
  const C={st:[.34,.29,.42],st2:[.27,.22,.34],top:[.2,.16,.26],gold:[.96,.77,.19],iron:[.32,.32,.36],dark:[.06,.04,.08],cry:[.55,.3,.85],wood:[.4,.26,.14]};
  function wallRun(m,x0,z0,x1,z1,h){
    const st=G.T_STEIN,H=G.hash,ax=x1-x0>=z1-z0,n=Math.max(1,Math.round((ax?x1-x0:z1-z0)/2));
    for(let i=0;i<n;i++){const a=ax?x0+(x1-x0)*i/n:x0,b=ax?x0+(x1-x0)*(i+1)/n:x1,c=ax?z0:z0+(z1-z0)*i/n,e=ax?z1:z0+(z1-z0)*(i+1)/n;
      for(let y=0;y<h;y+=2){const v=.8+.25*H(Math.round(a*3+y),Math.round(c*5+y));m.box(null,a,y?y:-.3,c,b,Math.min(h,y+2),e,[C.st[0]*v,C.st[1]*v,C.st[2]*v],1,st);}}
    m.box(null,x0-.05,h,z0-.05,x1+.05,h+.15,z1+.05,C.top);
  }
  function drawZoneWalls(m,Z){
    wallRun(m,Z.x0,Z.z0,Z.x1,Z.z0+1,4);wallRun(m,Z.x0,Z.z1-1,Z.x1,Z.z1,4);
    wallRun(m,Z.x0,Z.z0+1,Z.x0+1,Z.z1-1,4);wallRun(m,Z.x1-1,Z.z0+1,Z.x1,Z.z1-1,4);
    for(let x=Z.x0+3;x<Z.x1-2;x+=5)for(const z of[Z.z0+1.01,Z.z1-1.05])m.box(null,x,.4,z,x+.25,3.2,z+.04,C.cry);
  }
  function drawMaze(m){
    const st=G.T_STEIN,H=G.hash;
    DGRID.forEach((row,r)=>{for(let c=0;c<20;c++){if(row[c]!=='#')continue;
      const open=(rr,cc)=>{const q=DGRID[rr];return q&&q[cc]&&q[cc]!=='#';};
      if(!(open(r-1,c)||open(r+1,c)||open(r,c-1)||open(r,c+1)))continue;   // ganz innen sieht man nichts
      const x=40+2*c,z=4+2*r,v=.75+.3*H(c*7+r,r*3+c);
      m.box(null,x,-.3,z,x+2,1.8,z+2,[C.st2[0]*v,C.st2[1]*v,C.st2[2]*v],1,st);m.box(null,x,1.8,z,x+2,3.6,z+2,[C.st[0]*v,C.st[1]*v,C.st[2]*v],1,st);
      m.box(null,x-.02,3.6,z-.02,x+2.02,3.75,z+2.02,C.top);}});
    /* Fackelhalter */
    for(const t of TORCH)m.box(null,t[0]-.08,1.6,t[1]-.08,t[0]+.08,2.3,t[1]+.08,C.wood);
  }
  function drawHall(m){
    const st=G.T_STEIN;
    if(!sol.b1||!sol.b1.dead)wallRun(m,B1.x0,B1.z0,B1.x1,B1.z1,4);
    if(!sol.b2||!sol.b2.dead)wallRun(m,B2.x0,B2.z0,B2.x1,B2.z1,4);
    /* Tafel-Rahmen an der Südseite der ersten Wand */
    if(!sol.b1||!sol.b1.dead){m.box(null,45.6,1.2,59,54.4,3.5,59.08,C.wood);m.box(null,45.8,1.35,59.05,54.2,3.35,59.12,[.08,.1,.09]);}
    for(const p of NUMP){m.box(null,p[0]-.35,0,p[1]-.35,p[0]+.35,1.05,p[1]+.35,[.4,.36,.46],1,st);m.box(null,p[0]-.45,1.05,p[1]-.45,p[0]+.45,1.2,p[1]+.45,C.top);}
    /* Lichtquelle in der Westwand, Steinhaufen-Sockel */
    m.box(null,PILE.x-.7,0,PILE.z-.7,PILE.x+.7,.15,PILE.z+.7,C.st2);
  }
  HOOK.stat.push((m,w,world)=>{
    if(world!==idx)return;
    drawZoneWalls(m,Z1);drawZoneWalls(m,Z3);drawZoneWalls(m,Z4);drawMaze(m);drawHall(m);
    if(!sol.gate||!sol.gate.dead){for(let i=0;i<5;i++){const z=GATE.z0+.2+i*.4;m.box(null,GATE.x0+.85,0,z-.05,GATE.x0+1.15,3.4,z+.05,C.iron);}
      m.box(null,GATE.x0+.8,1.2,GATE.z0,GATE.x0+1.2,1.4,GATE.z1,C.iron);m.box(null,GATE.x0+.8,2.6,GATE.z0,GATE.x0+1.2,2.8,GATE.z1,C.iron);
      m.box(null,GATE.x1-.6,1,8.85,GATE.x1-.4,1.4,9.15,C.gold);}
    /* dunkle Kristalle im Hordenfeld */
    const H=G.hash;for(let i=0;i<26;i++){const x=Z1.x0+2+H(i,3)*(Z1.x1-Z1.x0-4),z=Z1.z0+2+H(7,i)*(Z1.z1-Z1.z0-4);if(hyp(x-STARTS[0].x,z-STARTS[0].z)<4)continue;
      const h=.4+H(i,i)*1.1;m.box(M.mul(M.tr(x,0,z),M.ry(H(i,9)*3)),-.18,0,-.18,.18,h,.18,[.3,.16,.42]);}
  });
  /* 7-Segment-Zeichen für Tafel, Säulen und Platten (schauen nach Süden) */
  const SEG={0:'abcdef',1:'bc',2:'abged',3:'abgcd',4:'fgbc',5:'afgcd',6:'afgedc',7:'abc',8:'abcdefg',9:'abcdfg','-':'g'};
  function glyph(m,ch,x,y,z,s,c){
    const w=.6*s,h=s,t=.13*s,B=(a,b,e,f)=>m.box(null,x+a,y+b,z,x+e,y+f,z+.03,c);
    if(ch==='+'){B(0,h/2-t/2,w,h/2+t/2);B(w/2-t/2,h*.2,w/2+t/2,h*.8);return;}
    if(ch==='x'){for(const r of[.785,-.785])m.box(M.mul(M.tr(x+w/2,y+h/2,z),M.rz(r)),-w*.5,-t/2,0,w*.5,t/2,.03,c);return;}
    if(ch==='='){B(0,h*.3,w,h*.3+t);B(0,h*.62,w,h*.62+t);return;}
    if(ch==='?'){B(0,h-t,w,h);B(w-t,h/2,w,h);B(w/2-t/2,h/2-t/2,w,h/2+t/2);B(w/2-t/2,h*.25,w/2+t/2,h/2);B(w/2-t/2,0,w/2+t/2,t*1.2);return;}
    const sg=SEG[ch];if(!sg)return;
    for(const k of sg){if(k==='a')B(0,h-t,w,h);else if(k==='b')B(w-t,h/2,w,h);else if(k==='c')B(w-t,0,w,h/2);else if(k==='d')B(0,0,w,t);
      else if(k==='e')B(0,0,t,h/2);else if(k==='f')B(0,h/2,t,h);else B(0,h/2-t/2,w,h/2+t/2);}
  }
  function text7(m,str,cx,y,z,s,c){const cw=.6*s,gap=.25*s,W=str.length*cw+(str.length-1)*gap;let x=cx-W/2;for(const ch of str){glyph(m,ch,x,y,z,s,c);x+=cw+gap;}}
  function drawPortal(dyn,dynT,x,z,t,k){
    const c=lit([.7,.35,1],.8+.2*Math.sin(t*4));
    for(let i=0;i<2;i++){const mm=M.mul(M.tr(x,0,z),M.ry(t*1.4+i*Math.PI/2));dynT.box(mm,-.85*k,.1,-.05,.85*k,2.6*k,.05,c,.45);}
    dynT.box(M.mul(M.tr(x,0,z),M.ry(-t*2)),-.35*k,.3,-.35*k,.35*k,2.2*k,.35*k,lit([1,.8,1]),.35);
    for(let i=0;i<10;i++){const a=t*2.2+i*TAU/10,y=.3+((t*.8+i*.37)%1)*2.4*k;dyn.box(null,x+Math.cos(a)*1.1*k-.06,y,z+Math.sin(a)*1.1*k-.06,x+Math.cos(a)*1.1*k+.06,y+.12,z+Math.sin(a)*1.1*k+.06,lit([.9,.6,1]));}
    dynT.box(null,x-1.3*k,.02,z-1.3*k,x+1.3*k,.06,z+1.3*k,lit([.6,.3,.9]),.35);
  }
  HOOK.render.push((dyn,dynT)=>{
    const t=G.time;
    if(R)R.hpPrev=Math.min(R.hpPrev,G.S.hp);
    if(G.S.world!==idx){if(portal&&portal.w===G.S.world&&hyp(P.x-portal.x,P.z-portal.z)<120)drawPortal(dyn,dynT,portal.x,portal.z,t,1);return;}
    if(!R||!R.F)return;
    const F=R.F,sec=R.sec;
    if(sec===0){
      for(const r of RIFTS){const k=.8+.2*Math.sin(t*3+r[0]),mm=M.mul(M.tr(r[0],0,r[1]),M.ry(r[0]*.7));
        dynT.box(mm,-.12,.05,-.9*k,.12,2.8*k,.9*k,lit([.8,.35,1],k),.55);dyn.box(mm,-.04,.2,-.3,.04,2.3*k,.3,lit([1,.8,1]));}
    }else if(sec===1){
      for(const s of SPIKES){const up=s.st===2?.7:s.st===1?.18:.05,col=s.st===1?lit([1,.25,.2],.7+.3*Math.sin(t*20)):s.st===2?[.75,.75,.8]:[.4,.4,.45];
        dyn.box(null,s.x0+.05,0,s.z0+.05,s.x1-.05,.04,s.z1-.05,[.12,.1,.14]);
        for(let a=s.x0+.35;a<s.x1;a+=.7)for(let b=s.z0+.35;b<s.z1;b+=.7)dyn.box(null,a-.08,0,b-.08,a+.08,up,b+.08,col);}
      for(const q of TORCH){const f=.85+.15*Math.sin(t*9+q[0]);dyn.box(null,q[0]-.13*f,2.3,q[1]-.13*f,q[0]+.13*f,2.3+.35*f,q[1]+.13*f,lit([.8,.4,1]));}
      if(!F.key){const mm=M.mul(M.tr(KEY.x,1+.12*Math.sin(t*3),KEY.z),M.ry(t*2));
        dyn.box(null,KEY.x-.4,0,KEY.z-.4,KEY.x+.4,.8,KEY.z+.4,[.3,.26,.36],1,G.T_STEIN);
        dyn.box(mm,-.04,-.05,-.04,.04,.4,.04,lit(C.gold));dyn.box(mm,-.14,.4,-.04,.14,.62,.04,lit(C.gold));dyn.box(mm,.04,-.05,-.04,.14,.05,.04,lit(C.gold));
        dynT.box(null,KEY.x-.15,.8,KEY.z-.15,KEY.x+.15,3,KEY.z+.15,lit([1,.85,.3]),.2);}
      if(F.amb===1)for(const b of BARS)for(let i=0;i<5;i++){const z=b.z0+.2+i*.4;dyn.box(null,b.x0,0,z-.05,b.x1,3,z+.05,C.iron);}
    }else if(sec===2){
      /* Tafel */
      if(F.sub==='num'){const c=lit([.95,1,.9],F.lock>0?.5:1);text7(dyn,F.q.txt,50,1.9,59.12,.95,c);
        const qN=F.qN||QN,qx=48.6-(qN-3)*.55;for(let i=0;i<qN;i++)dyn.box(null,qx+i*1.1,1.5,59.12,qx+.8+i*1.1,1.7,59.16,i<F.qn?lit([.3,1,.4]):[.2,.2,.22]);
        NUMP.forEach((p,k)=>{const v=String(F.q.opts[k]);text7(dyn,v,p[0],.42,p[1]+.36,.44,lit([1,.9,.4]));});}
      /* Spiegel */
      if(F.subI<=1){
        dyn.box(null,40.9,.8,MZ[F.src]-.3,41.2,1.4,MZ[F.src]+.3,lit([1,.95,.6]));
        const hit=F.sub==='mir'&&F.beam.key===F.target;
        dyn.box(null,F.tx-.3,.6,F.tz-.3,F.tx+.3,1.6,F.tz+.3,lit(hit?[1,1,.6]:[.55,.3,.85],hit?1:.7+.3*Math.sin(t*3)));
        F.mir.forEach(q=>{const x=MX[q.i],z=MZ[q.j];dyn.box(null,x-.3,0,z-.3,x+.3,.6,z+.3,[.4,.36,.46],1,G.T_STEIN);
          const mm=M.mul(M.tr(x,1.1,z),M.ry(q.s===0?Math.PI/4:-Math.PI/4));dyn.box(mm,-.52,-.46,-.05,.52,.46,.05,[.62,.5,.2]);dyn.box(mm,-.45,-.39,-.08,.45,.39,.08,q.fl>0?lit([1,1,1]):lit([.72,.88,1],.9));
          dyn.box(mm,-.3,-.25,-.09,-.1,-.05,.09,lit([1,1,1],.8));});
        if(F.sub==='mir'){const p=F.beam.pts;for(let i=0;i+1<p.length;i++){const a=p[i],b=p[i+1];
          dyn.box(null,Math.min(a[0],b[0])-.05,1.06,Math.min(a[1],b[1])-.05,Math.max(a[0],b[0])+.05,1.16,Math.max(a[1],b[1])+.05,lit([1,.95,.55]));}}}
      /* Platten und Steine */
      const sh=F.sub==='wgt';
      F.pl.forEach(p=>{const w=sh?plateW(p):0,good=sh&&w===p.need;
        dyn.box(null,p.x-.9,0,p.z-.9,p.x+.9,.12,p.z+.9,good?lit([.35,1,.5]):w>p.need?lit([1,.4,.3]):[.42,.4,.46]);
        dyn.box(null,p.x-.5,0,p.z-1.3,p.x+.5,1.2,p.z-1.1,[.3,.26,.34]);text7(dyn,String(p.need),p.x,.3,p.z-1.08,.6,lit(good?[.4,1,.5]:[1,.9,.4]));
        for(let i=0;i<p.st;i++){const a=(i%3-1)*.45,b=Math.floor(i/3)*.4;dyn.box(null,p.x+a-.18,.12+b*.9,p.z-.18,p.x+a+.18,.48+b*.9,p.z+.18,[.5,.48,.52],1,G.T_STEIN);}});
      if(sh||F.pile>0)for(let i=0;i<F.pile;i++){const a=(i%2)*.45-.2,b=Math.floor(i/2)*.36;dyn.box(null,PILE.x+a-.18,.15+b,PILE.z-.18,PILE.x+a+.18,.5+b,PILE.z+.18,[.5,.48,.52],1,G.T_STEIN);}
    }else{
      const z=F.z;
      if(z&&alive(z)&&(F.mode==='warn'||F.mode==='jwarn')){const W=F.mode==='warn'?BOSS.stomp:BOSS.jump,u=1-F.st/W.warn,r=W.r,c=F.mode==='warn'?[1,.15,.1]:[.75,.2,1];
        dynT.box(null,F.cx-r,.04,F.cz-r,F.cx+r,.08,F.cz+r,lit(c),.18+.25*u);dynT.box(null,F.cx-r*u,.06,F.cz-r*u,F.cx+r*u,.1,F.cz+r*u,lit(c),.3);}
      if(z&&!z.dead&&!G.S.xmas){const s=z.grow*BOSS.size*(z.dying>0?Math.max(.05,z.dying/.35):1),mm=M.mul(M.tr(z.x,z.y,z.z),M.ry(z.yaw)),c=lit([.9,.3,1],.8);
        dyn.box(mm,-.29*s,2.02*s,-.29*s,.29*s,2.1*s,.29*s,c);
        for(const q of[[-.29,-.29],[.17,-.29],[-.29,.17],[.17,.17]])dyn.box(mm,q[0]*s,2.1*s,q[1]*s,(q[0]+.12)*s,2.32*s,(q[1]+.12)*s,c);
}
      if(z&&alive(z)&&F.shielded){const s=BOSS.size;dynT.box(null,z.x-1.1*s/2.6*2,z.y,z.z-1.1*s/2.6*2,z.x+1.1*s/2.6*2,z.y+2.5*s,z.z+1.1*s/2.6*2,lit([.6,.4,1],.8+.2*Math.sin(t*5)),.22);}
      F.py.forEach(p=>{if(p.hp<=0)return;const k=p.hp/BOSS.pyHits,c=p.fl>0?lit([1,1,1]):lit([.8,.4,1],.7+.3*Math.sin(t*4));
        dyn.box(null,p.x-.5,0,p.z-.5,p.x+.5,.3,p.z+.5,[.25,.2,.3]);dyn.box(M.mul(M.tr(p.x,.3,p.z),M.ry(t)),-.3,0,-.3,.3,1.4+.8*k,.3,c);
        if(z&&alive(z)){const dx=z.x-p.x,dz=z.z-p.z,l=hyp(dx,dz)||1,n=Math.min(10,Math.floor(l/1.2));
          for(let i=1;i<n;i++){const u=i/n;dynT.box(null,p.x+dx*u-.06,1.8+Math.sin(t*6+i)*.1,p.z+dz*u-.06,p.x+dx*u+.06,1.92+Math.sin(t*6+i)*.1,p.z+dz*u+.06,lit([.8,.5,1]),.5);}}});
      for(const f of fx){const u=f.t/.5,r=f.r*(.3+.7*u);dynT.box(null,f.x-r,.05,f.z-r,f.x+r,.12,f.z+r,lit([.8,.6,1]),.5*(1-u));}
    }
    if(F.done){const e=EXITS[sec];drawPortal(dyn,dynT,e.x,e.z,t,1);}
    else if(sec===1){drawPortal(dyn,dynT,EXITS[1].x,EXITS[1].z,t,.55);}
  });
  HOOK.hand.push((mesh,sw)=>{
    if(!on()||R.sec!==2||!R.F.carry)return;
    mesh.box(M.tr(-.35,-.55,-.9),-.2,-.2,-.2,.2,.2,.2,[.5,.48,.52],1,G.T_STEIN);
  });
  /* Ein Riss am Himmel */
  const CRACK=[[0,0],[6,4],[3,9],[10,14],[7,20],[14,25],[11,31]];
  HOOK.sky.push((mesh,ex,ey,ez)=>{
    if(G.S.world!==idx)return;
    const t=G.time,k=.8+.2*Math.sin(t*1.3);
    for(let i=0;i+1<CRACK.length;i++){const a=CRACK[i],b=CRACK[i+1],n=4;
      for(let j=0;j<n;j++){const u=j/n,x=ex-12+a[0]+(b[0]-a[0])*u,y=ey+40+a[1]+(b[1]-a[1])*u,w=1.6-i*.15;
        mesh.box(null,x-w,y,ez-150,x+w,y+1.8,ez-149,[.85*k,.45*k,1.2*k]);mesh.box(null,x-w*.4,y,ez-150.5,x+w*.4,y+1.8,ez-149.5,[1.4,1.1,1.5]);}}
  });
  if(HOOK.mini)HOOK.mini.push((c,w)=>{
    try{
      if(G.S.world===idx&&R){const e=R.F&&R.F.done?EXITS[R.sec]:R.sec===1?(R.F.key?{x:GATE.x1,z:9}:KEY):null;if(e){c.fillStyle='#c79bff';c.fillRect(w(e.x)-2,w(e.z)-2,5,5);}}
      else if(portal&&portal.w===G.S.world){c.fillStyle='#b06cff';c.fillRect(w(portal.x)-2,w(portal.z)-2,5,5);}
      else for(const p of pend)if(G.drops.indexOf(p)>=0){c.fillStyle='#e0b0ff';c.fillRect(w(p.x)-1,w(p.z)-1,4,4);}
    }catch(e){}
  });

  /* ================= Anzeige ================= */
  G.css(
    '#ivBar{position:absolute;top:62px;left:calc(min(300px,42vw) + 20px);right:calc(min(300px,42vw) + 20px);display:flex;justify-content:center;z-index:-1}'+
    '@media (max-width:940px){#ivBar{left:218px}}'+
    '#ivBar .plate{min-width:300px;max-width:100%;padding:5px 12px 6px;font-size:15px;border-left:5px solid #9b59ff}'+
    '#ivBar .t1{display:flex;align-items:center;gap:12px;white-space:nowrap}'+
    '#ivBar .tn{font:700 18px var(--f-display);color:#d8b4ff}'+
    '#ivBar .tg{flex:1;white-space:normal;line-height:1.25}'+
    '#ivBar .tq{pointer-events:auto;font:700 12px var(--f-body);padding:3px 8px;border-bottom-width:3px;background:var(--panel-2);color:var(--paper);border-bottom-color:#0b0f0c}'+
    '#ivBar .tq.sure{background:#b9352f;color:#fff;border-bottom-color:#6e1b17}'+
    '#ivBar .t2{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px;margin-top:5px}#ivBar .t2:empty{display:none}'+
    '#ivBar .ivA{pointer-events:auto;font:700 20px var(--f-display);min-width:58px;padding:6px 10px;background:#4a2a78;color:#fff;border-bottom-color:#22113a}'+
    '#ivBar .ivA:disabled{opacity:.5}'+
    '#ivBar .ivC{display:inline-block;padding:2px 8px;border:2px solid #0b0f0c;background:var(--panel-2);font-weight:700}#ivBar .ivC.ok{background:#2f8f4a;color:#fff}#ivBar .ivC.no{background:#8f2f2f;color:#fff}'+
    'body.touch #ivBar{top:36px;left:252px;right:calc(min(230px,36vw) + 8px)}'+
    'body.touch #ivBar .plate{min-width:0;padding:1px 6px 3px;font-size:11px;line-height:1.25;border-width:1px 1px 1px 4px}'+
    'body.touch #ivBar .t1{gap:6px}body.touch #ivBar .tn{font-size:12px}'+
    'body.touch #ivBar .tq{font-size:10px;padding:2px 6px;border-bottom-width:2px}'+
    'body.touch #ivBar .ivA{font-size:16px;min-width:48px;padding:6px 8px}body.touch #ivBar .ivC{font-size:10px;padding:1px 5px}'+
    'body.iv-on #reset{display:none}'+
    'body.iv-imm #bossFog.on{opacity:.18}'+
    '.ivOv{position:fixed;inset:0;z-index:40;display:grid;place-items:center;padding:14px;background:rgba(14,8,22,.66);overflow:auto;touch-action:manipulation}'+
    '.ivBox{background:var(--panel);border:3px solid #0b0f0c;box-shadow:inset 0 0 0 3px var(--panel-2),0 10px 0 rgba(0,0,0,.35);padding:18px 22px 20px;max-width:min(640px,100%);text-align:center;border-top:6px solid #9b59ff}'+
    '.ivBox h2{color:#d8b4ff;font-size:24px}'+
    '.ivBox .ts{margin:6px 0 12px;color:var(--paper);line-height:1.35}'+
    '.ivRw{background:var(--panel-2);border-left:5px solid #9b59ff;padding:7px 12px;margin:0 0 6px;font-size:16px;text-align:left}'+
    '.ivNote{color:var(--muted);font-size:14px;margin:6px 0 10px}'+
    '.ivBtns{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:12px}'+
    '.ivBtns button{font:700 15px var(--f-body);padding:8px 14px}.ivBtns button.alt{background:var(--panel-2);color:var(--paper)}'+
    'body.touch .ivBox{padding:8px 12px 10px}body.touch .ivBox h2{font-size:17px}body.touch .ivBox .ts{font-size:12px;margin:2px 0 6px}'+
    'body.touch .ivRw{font-size:12px;padding:3px 8px;margin-bottom:3px}body.touch .ivNote{font-size:11px;margin:3px 0 5px}'+
    'body.touch .ivBtns{gap:5px;margin-top:6px}body.touch .ivBtns button{font-size:13px;padding:6px 10px}');
  const barEl=G.hud('<div id="ivBar" hidden><div class="plate"><div class="t1"><b class="tn"></b><span class="tg"></span><button type="button" class="tq">Aufgeben</button></div><div class="t2"></div></div></div>');
  const elN=barEl.querySelector('.tn'),elG=barEl.querySelector('.tg'),elQ=barEl.querySelector('.tq'),el2=barEl.querySelector('.t2');
  let barSig='',barTop=0,row2='';
  function goal(){
    if(!R||!R.F)return '';
    const F=R.F,sec=R.sec;
    if(F.done)return sec>=3?'Gewonnen! Das Riss-Tor bringt dich nach Hause.':'Geschafft! Geh durch das Riss-Tor.';
    if(sec===0)return F.wave?'Halte die Horde auf! Welle '+F.wave+' von '+WAVES.length+', noch '+countIv('ivW'):'Gleich kommt die Horde aus den Rissen!';
    if(sec===1){if(F.amb===1)return 'Hinterhalt! Besiege alle Zombies im Raum, noch '+countIv('ivAmb')+'.';
      return F.key?'Du hast den Schlüssel! Lauf zurück zum Tor oben links.':'Finde den Schlüssel ganz hinten im Verlies. Pass auf die Stacheln auf!';}
    if(sec===2){if(F.sub==='num'){const q=F.q;return 'Rechne: '+q.a+' '+(q.op==='x'?'×':q.op==='-'?'−':'+')+' '+q.b+' = ?  ('+F.qn+' von '+(F.qN||QN)+')'+(F.qOn?' · noch '+Math.max(0,F.qSec)+' s':' · Geh zu den Säulen');}
      if(F.sub==='mir')return 'Dreh die Spiegel, bis das Licht den lila Kristall trifft.';
      return 'Jede Platte braucht genau ihre Zahl. Ein Stein wiegt 1, du wiegst 2.'+(F.carry?' Du trägst einen Stein.':'');}
    if(!F.z||!alive(F.z))return 'Gleich kommt '+BOSS.name+'!';
    if(F.shielded)return 'Schild! Zerschlag die Kristalle, noch '+F.py.filter(p=>p.hp>0).length+'.';
    if(F.z.frozen>0)return BOSS.name+' ist benommen. Schlag zu!';
    return 'Besiege '+BOSS.name+'! Noch '+Math.max(0,Math.ceil(F.z.hp/F.z.max*100))+' %';
  }
  function bar(){
    if(!on()){if(barSig!=='-'){barSig='-';barEl.hidden=true;document.body.classList.remove('iv-on');}return;}
    const F=R.F,g=goal(),q=quitT>0;
    const ex=R.sec===2&&!F.done?(F.sub==='num'?F.q.opts.join(',')+'|'+F.lock:F.sub==='wgt'?F.pl.map(p=>plateW(p)+'/'+p.need).join(','):''):'';
    const s=R.sec+'|'+g+'|'+q+'|'+ex;
    if(s!==barSig){
      if(barSig==='-'||barSig===''){barEl.hidden=false;document.body.classList.add('iv-on');row2='';}
      barSig=s;
      elN.textContent=(G.touch?'Riss ':'Riss · Abschnitt ')+(R.sec+1)+'/4';elG.textContent=g;
      elQ.textContent=q?'Wirklich?':'Aufgeben';elQ.className=q?'tq sure':'tq';
      const s2=R.sec+'|'+F.done+'|'+(F.sub||'')+'|'+ex;
      if(s2!==row2){row2=s2;let h='';
      if(R.sec===2&&!F.done&&F.sub==='num')h=F.q.opts.map((v,i)=>'<button type="button" class="ivA" data-i="'+i+'"'+(F.lock>0?' disabled':'')+'>'+v+'</button>').join('');
      else if(R.sec===2&&!F.done&&F.sub==='wgt')h=F.pl.map((p,i)=>{const w=plateW(p);return '<span class="ivC'+(w===p.need?' ok':w>p.need?' no':'')+'">Platte '+(i+1)+': '+w+' von '+p.need+'</span>';}).join('')+'<span class="ivC">Haufen: '+F.pile+'</span>';
      el2.innerHTML=h;}
    }
    let top=0;const pl=G.$('evPlate'),to=G.touch?G.$('toast'):null;
    if(pl&&!pl.hidden&&pl.style.visibility!=='hidden'){const r=pl.getBoundingClientRect();if(r.height>1)top=r.bottom+4;}
    if(to&&!to.hidden)top=Math.max(top,to.getBoundingClientRect().bottom+4);
    top=Math.round(top);if(top!==barTop){barTop=top;barEl.style.top=top?top+'px':'';}
  }
  const stop=e=>e.stopPropagation();
  elQ.addEventListener('click',e=>{e.stopPropagation();askLeave();bar();});
  el2.addEventListener('click',e=>{const b=e.target.closest('button[data-i]');if(!b)return;e.stopPropagation();answer(+b.dataset.i);bar();});
  el2.addEventListener('touchstart',e=>{e.stopPropagation();const b=e.target.closest('button[data-i]');if(!b||b.disabled)return;e.preventDefault();answer(+b.dataset.i);bar();},{passive:false});
  elQ.addEventListener('touchstart',e=>{e.stopPropagation();e.preventDefault();askLeave();bar();},{passive:false});
  for(const el of[elQ,el2])el.addEventListener('mousedown',stop);
  HOOK.hud.push(st=>{
    texts();bar();
    if(immNow){for(let i=st.length-1;i>=0;i--){const s=st[i];if(s==='Klebrige Pfütze! Du bist langsam.'){pudT=.15;st.splice(i,1);blocked('Klebrige Pfütze');}else if(HIDE[s])st.splice(i,1);}
      if(G.time<shownT)st.push('Riss-Herz: '+lastWhy+' wirkt nicht');}
    if(on()&&R.sec===2&&R.F.sub==='num'&&R.F.qOn&&!R.F.done)st.push('Tafel: noch '+Math.max(0,R.F.qSec)+' s');
    if(portal&&G.S.world===portal.w)st.push('Der Riss ist offen: noch '+Math.ceil(portal.t)+' s');
  });

  /* ---------- Fenster ---------- */
  const ov=(()=>{const e=document.createElement('div');e.innerHTML='<div id="ivOv" class="ivOv" hidden><div class="ivBox"><h2></h2><p class="ts"></p><div class="tr"></div><div class="ivBtns"></div></div></div>';const n=e.firstElementChild;document.body.appendChild(n);return n;})();
  let btns=[],openAt=0;
  function showBox(title,sub,html,list,kind){
    if(modal||G.state!=='play'){later.push([.4,()=>showBox(title,sub,html,list,kind)]);return false;}
    ov.querySelector('h2').textContent=title;ov.querySelector('.ts').textContent=sub;ov.querySelector('.tr').innerHTML=html||'';
    btns=list;ov.querySelector('.ivBtns').innerHTML=list.map((b,i)=>'<button type="button" data-i="'+i+'"'+(b.alt?' class="alt"':'')+'>'+G.esc(b.t)+'</button>').join('');
    modal=kind||'box';ov.hidden=false;openAt=performance.now();G.setState('modal');
    return true;
  }
  function closeBox(){if(!modal)return false;ov.hidden=true;modal='';btns=[];if(G.state==='modal')G.setState('play');P.protect=Math.max(P.protect,1.5);return true;}
  ov.addEventListener('click',e=>{const b=e.target.closest('button[data-i]');if(!b||performance.now()-openAt<250)return;const f=btns[+b.dataset.i];if(f&&f.fn)f.fn();});
  document.addEventListener('keydown',e=>{
    if(!modal||e.repeat||G.state!=='modal')return;
    if(e.code==='Escape'){e.preventDefault();closeBox();}
    else if(e.code==='Enter'||e.code==='NumpadEnter'){e.preventDefault();const f=btns[0];if(f&&f.fn)f.fn();}
  });
  document.addEventListener('pointerlockchange',()=>{if(modal&&document.pointerLockElement){try{document.exitPointerLock();}catch(e){}}});

  /* ---------- Reiter „Modi“ ---------- */
  const tabFn=()=>{
    const dd=peek(),n=dd.shards||0,lv=G.S.level>=LV||G.S.test;
    if(!n&&!dd.runs&&!dd.immune&&!dd.found)return '';
    let h=G.grp('Invasion aus dem Riss');
    h+=G.row(n>0,G.swt('#9b59ff'),'Riss-Splitter: '+n,lv?'Benutz ihn, dann öffnet sich ein Riss zur Risswelt.':'Ab Level '+LV+' kannst du den Riss öffnen.',G.act('Riss öffnen','inv:open',!n||!lv||!isMain(G.S.world)));
    h+=G.row(!!dd.immune,G.swt(dd.immune?'#e0b0ff':'#3a2a4a'),'Riss-Herz'+(dd.immune?': immun gegen Statuseffekte':''),
      dd.immune?EFFECTS.filter(e=>e.ok).map(e=>e.short).join(', '):'Schaffe die Invasion einmal. Dann wirken Statuseffekte nicht mehr auf dich.','');
    if(dd.runs)h+=G.row(false,'','Bester Versuch: '+bestTxt(),'Versuche: '+dd.runs+' · Siege: '+(dd.wins||0)+(dd.last&&dd.last<5?' · Letztes Mal bis Abschnitt '+dd.last:''),'');
    if(dd.coinsOwed>0)h+=G.row(false,'','Münzen aus dem Riss: '+fmt(dd.coinsOwed),'Sie passten nicht in deinen Beutel.',G.act('Abholen','inv:coins'));
    return h;
  };
  if(!G.tabExt('modes',tabFn))G.tabExt('ach',tabFn);
  HOOK.shopAct.push((k,a)=>{
    if(k!=='inv')return false;
    if(a[1]==='coins'){collect();return true;}
    if(a[1]==='open'){G.setState('play');later.push([.05,()=>ask()]);return true;}
    return false;
  });

  /* ================= Album und Erfolge ================= */
  try{const A=G.shared.album;if(A&&A.def){A.def('inv_splitter','Riss-Splitter','#8f5fe0',false,'Besonderes');A.def('inv_herz','Riss-Herz','#c79bff',true,'Besonderes');}}catch(e){err(e);}
  if(G.achDef){
    G.achDef('invIn','Durch den Riss','Betritt die Risswelt mit einem Riss-Splitter',()=>(peek().runs||0)>0,2);
    G.achDef('invWin','Riss-Bezwinger','Schaffe die ganze Invasion und besiege ihren Anführer',()=>!!peek().immune,5);
  }

  /* ================= Schalter für Tests und andere Mods ================= */
  Object.assign(api,{
    idx,LV,DROP,ZONES,STARTS,EXITS,DGRID,SPIKES,KEY,GATE,NUMP,MX,MZ,PLW,PILE,PY,BOSS,TYPES,WAVES,NAMES,EFFECTS,
    VALUES:{LV,DROP,PORTAL_T,HEAL_DONE,POTIONS,POT_HEAL,FOOD_CAP,FOOD_CD,SEC_UP,XP_Z,SPIKE,QN,QT,Q_PEN,MIR_N,PEST,CARRY_SLOW,P_WEIGHT,REWARD,AGAIN,MP},
    give(n){const r=give(n||1);G.save();return r;},tryDrop(z,rw){return tryDrop(z,rw===undefined?true:rw);},
    ask(){return ask();},open(){return openPortal();},enter(){return enter();},leave(){return leave(false);},quit(){return askLeave();},
    next(){return next();},go(n){if(!on())return false;setupSection(clamp(n|0,0,3));return true;},
    solve(){if(!on())return false;const F=R.F;if(R.sec===2&&F.sub!=='wgt'&&!F.done){nextSub();return true;}if(R.sec===1){F.key=true;F.open=true;}complete();if(R.sec===3)reward();return true;},
    answer(i){return answer(i);},turn(k){return turn(k);},pile(){return pile();},plate(i){return plate(i);},takeKey(){return takeKey();},openGate(){return openGate();},
    hitPylon(k){return hitPylon(k);},closeBox(){return closeBox();},collect(){return collect();},trace(){return R&&R.F&&R.F.mir?trace(R.F):null;},
    killAll(){for(const z of G.zombies)if(z.iv&&alive(z)&&!z.ivBoss)G.hurtZombie(z,z.hp+1,true);},
    setImmune(v){D().immune=!!v;immNow=!!v;if(!v)releaseRes();return D().immune;},
    goal(){try{if(on())return{txt:goal()};}catch(e){}return null;},
    pushState(){pushI(true);}
  });
  Object.defineProperties(api,{
    active:{get:on},synced:{get:()=>!!netI},run:{get:()=>R},section:{get:()=>R?R.sec:-1},F:{get:()=>R?R.F:null},
    shards:{get:()=>peek().shards||0},immune:{get:immune},best:{get:()=>peek().best||0},modal:{get:()=>modal},data:{get:()=>D()},
    portal:{get:()=>portal},pending:{get:()=>pend},portalIt:{get:()=>IT_PORTAL},goIt:{get:()=>IT_GO},numIts:{get:()=>IT_NUM},mirIts:{get:()=>IT_MIR},plIts:{get:()=>IT_PL}
  });
  G.shared.invasion=api;
});
