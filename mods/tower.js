/* Turm der Prüfungen (Endgame): 50 Stockwerke mit Kämpfen, kleinen Rätseln und alle 10 Stockwerke einem Wächter-Boss.
   Im Lager jeder Welt steht ein kleiner Turm mit Tür (links neben dem Arena-Tor). Ab Level 150 öffnet er sich (Vorschlag).
   Der Turm ist eine eigene, versteckte Welt (noReset). Jedes Stockwerk ist derselbe runde Saal, nur Aufgabe und Farbe wechseln:
   Kampf (Wellen), Schalter in der richtigen Farb-Reihenfolge, Druckplatten auf Zeit, „finde den echten Ausgang“, Wächter-Boss.
   Ist die Aufgabe geschafft, erscheint die Treppe nach oben. Belohnungen gibt es pro Stockwerk nur beim ersten Mal,
   alle 10 Stockwerke eine große (Münzen, XP, Pass-Punkte, Verstärkungssteine, ein legendäres Teil aus mods/legend.js).
   Wer im Turm stirbt, verliert nichts und landet wieder im Lager. Das höchste Stockwerk bleibt gespeichert,
   gestartet wird an einem Checkpoint (Stockwerk 1, 6, 11, … bis zum höchsten erreichten).
   Die Stärke der Zombies richtet sich wie in der Arena nach dem Schaden und dem Leben des Spielers.
   Alle Zahlen, Namen und Texte sind Vorschläge. Für Tests und andere Mods: G.shared.tower (ganz unten). */
MVZ.mod('tower',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd,fmt=G.fmt,hex=G.hex,TAU=Math.PI*2;
  const err=e=>console.error('Mod-Fehler',e);

  /* ================= Werte (Vorschläge) ================= */
  const LV=150;                               // ab Level 150 offen
  const TOP=50,CP=5;                          // 50 Stockwerke, Checkpoint alle 5
  const KIND=['fight','seq','fight','plates','fight','doors','fight','plates','seq','boss'];   // Stockwerk 1 bis 10, dann wieder von vorn
  const HITS=n=>1.5+n*.07;                    // so viele Schläge hält ein Normalo aus (Stockwerk 1: 1,6, Stockwerk 50: 5)
  const DMGF=n=>.035+n*.0012;                 // Anteil vom Leben des Spielers pro Zombie-Schlag (Stockwerk 1: 3,6 %, Stockwerk 50: 9,5 %)
  const TF={N:{h:1,d:1},E:{h:1.3,d:1.1},M:{h:1.5,d:1.1},G:{h:1.5,d:1.2},T:{h:2.5,d:1.5}};   // Typ-Faktoren für Leben und Schaden
  const TF0={h:1.4,d:1.2};                    // alle anderen Typen (Welt 7 bis 9)
  const WAVES=n=>2+(n>=20?1:0)+(n>=40?1:0);   // Wellen auf Kampf-Etagen
  const WAVE_N=n=>Math.min(12,3+Math.floor(n/5));   // Zombies pro Welle
  const XPF=.3;                               // XP und Münzen eines Turm-Zombies: 30 % eines Frostzombies
  const SEQ_LEN=n=>Math.min(6,3+Math.floor(n/15));  // Länge der Farb-Reihenfolge
  const SEQ_PEN=2,SEQ_PEN_MAX=6,SEQ_LOCK=.8;  // falscher Schalter: 2 Zombies (höchstens 6), kurze Sperre
  const PLATES=n=>Math.min(5,3+Math.floor(n/20));   // Druckplatten
  const PLATE_T=n=>Math.max(8,16-n*.15),PLATE_R=1;  // Sekunden für alle Platten, Abstand zum Auslösen
  const PLATE_GUARDS=n=>n>=20?2:0;            // ab Stockwerk 20 stören 2 Zombies auf Platten-Etagen
  const DOOR_PEN=2;                           // falsche Tür: 2 Zombies
  /* Mehrspieler (Vorschlag): Index = Spieler im Turm (1 bis 4), gilt für jedes neue Stockwerk. Allein bleibt alles wie vorher.
     Schalter: so viele Farben mehr (höchstens 9). Platten: so viele mehr (höchstens 5) und weniger Zeit (mindestens 6 s). */
  const MP={seq:[0,1,2,3],plates:[0,1,1,2],time:[1,.85,.75,.7]};
  /* Mehrspieler (13.12., Fehlerbericht des Vaters): Ist der Gastgeber im Turm, gilt SEIN Stockwerk für alle. Er schickt den Stand auf Kanal 'tw'
     (bei jeder Änderung, sonst alle 1,5 s). Gäste schicken nur Wünsche (Schalter, Tür, Treppe). Geht er die Treppe hinauf, kommen alle mit. */
  const TCH='twr';   // 'tw' gehört schon tageswerk.js
  const mpo=()=>G.shared.mp;
  const role=()=>{try{const m=mpo();return m&&m.role||null;}catch(e){return null;}};
  const hostHere=()=>!!(G.NET&&G.NET.guest);
  const leadHere=()=>role()==='host'&&!!(G.NET&&G.NET.remotes&&G.NET.remotes.length);
  function tsend(d,latest){try{const m=mpo();if(m&&m.role&&m.send)m.send(TCH,d,latest?{latest:true}:undefined);}catch(e){}}
  const bodies=()=>{const a=[P];try{for(const r of G.NET.remotes||[])if(r&&r.alive!==false)a.push(r);}catch(e){}return a;};
  const np=()=>{try{if(role()==='guest'&&!hostHere())return 1;return G.players?Math.max(1,Math.min(4,G.players()|0)):1;}catch(e){return 1;}};
  const HEAL_DONE=.25;                        // nach jeder Etage: 25 % Leben zurück
  const BOSS_DELAY=2.2;
  /* Wächter alle 10 Stockwerke (Namen sind Platzhalter / Vorschlag) */
  const BOSSES=[
    {name:'Grollbart',title:'der Steinwächter',size:2,col:[.55,.55,.6],hits:38,aF:.14,stomp:.22,every:[6,8],sum:0},
    {name:'Rostzahn',title:'der Kettenwächter',size:2.2,col:[.72,.4,.2],hits:46,aF:.16,stomp:.25,every:[6,7.5],sum:14},
    {name:'Frostmähne',title:'die Eiswächterin',size:2.4,col:[.6,.85,1],hits:54,aF:.18,stomp:.28,every:[5.5,7],sum:13},
    {name:'Schattenkralle',title:'der Nachtwächter',size:2.6,col:[.35,.22,.55],hits:62,aF:.2,stomp:.31,every:[5,6.5],sum:12},
    {name:'Ombrax',title:'der Herr des Turms',size:2.9,col:[1,.78,.2],hits:72,aF:.22,stomp:.34,every:[4.5,6],sum:11}];
  const STOMP={warn:1.4,warn2:1.1,r:4.5,rest:1};
  const XP_BOSS=12;                           // Boss gibt 12-mal so viel wie ein Turm-Zombie
  /* Belohnungen beim ersten Mal */
  const R_COIN=n=>2000+400*n;                 // jedes Stockwerk
  const R_XP=.1;                              // jedes Stockwerk: 10 % eines Levels
  const R10={coin:25000,xp:1,pass:15,stones:2}; // alle 10 Stockwerke, mal (Stockwerk / 10): Münzen, Levels, Pass-Punkte, Steine je Sorte
  const ACH=[[10,'twA','Turmstürmer','Schaffe Stockwerk 10 im Turm der Prüfungen',2],[25,'twB','Turmkletterer','Schaffe Stockwerk 25 im Turm der Prüfungen',3],[50,'twC','Herr des Turms','Schaffe alle 50 Stockwerke im Turm der Prüfungen',5]];
  const QUIT_T=4;
  const DECO=['#3f7fd8','#2fa35a','#d8862f','#8f4fd8','#d84a3f'];   // Farbe der Banner je 10 Stockwerke
  const LIGHT=[.95,.9,1],SKY=[.06,.05,.12],FOG=[28,85];

  /* ================= Die Turm-Welt ================= */
  const ROOM={x0:40,z0:8,x1:68,z1:36},CX=54,CZ=22;
  const IN={x0:41.4,z0:9.4,x1:66.6,z1:34.6};
  const START={x:54,z:32.2,yaw:0};
  const EXIT={x:47.5,z:33.2};                 // Stein „Turm verlassen“
  const STAIRS={x:54,z:13.6};                 // Treppe nach oben
  const SW=[[46,18],[62,18],[46,27],[62,27]]; // vier Schalter
  const COL=[[.92,.22,.18],[.22,.48,.98],[.22,.82,.32],[.98,.84,.16]],CNAME=['Rot','Blau','Grün','Gelb'],CHEX=['#e5413c','#3a7af0','#38c452','#f6d23a'];
  const PL=[[46,14],[62,14],[46,29],[62,29],[54,22.5]];   // Druckplatten
  const DOORX=[46,54,62],DOORZ=8.98;          // drei Türen in der Nordwand
  const GATE={x0:7.2,z0:67.4,x1:9.2,z1:69.6,x:9.95,z:68.5};   // Turm im Lager (Tür nach Osten)
  const rowW='W'.repeat(21),rowT='W'.repeat(10)+'S'.repeat(7)+'W'.repeat(4),rowC='S'.repeat(7)+'W'.repeat(14);
  const map=[rowW,rowW];for(let i=0;i<7;i++)map.push(rowT);for(let i=0;i<4;i++)map.push(rowW);for(let i=0;i<7;i++)map.push(rowC);
  const idx=G.WORLDS.push({name:'Turm der Prüfungen',label:'Turm',mapPrice:0,walls:false,noReset:true,tower:true,spawn:START,
    hint:'Schaffe die Aufgabe jedes Stockwerks, dann geht es die Treppe hinauf.',map,spawners:[],trees:[],portals:[]})-1;

  /* ================= Zustand ================= */
  let R=null;                                 // laufender Besuch: {from,n,F,dref,href,kills,start}
  let back=null,leaving=false,quitT=0,strandT=0,hintT=3;
  let modal='';                               // '' | 'gate' | 'box'
  const later=[],fx=[];
  const snap={hot:[],sel:0,sword:0,ok:false};
  const probe={x:0,y:0,z:0};
  const api={rng:Math.random};
  const rng=()=>api.rng();
  const DEF={best:0,runs:0,from:0,run:0,deaths:0,seen:false,owed:[],bossWins:0,coinsOwed:0};
  let d=null;
  function D(){const m=G.S.mods;if(!d||!m||m.tower!==d){d=G.data('tower',DEF);if(!Array.isArray(d.owed))d.owed=[];}return d;}
  const peek=()=>(G.S.mods&&G.S.mods.tower)||DEF;
  const on=()=>!!R&&G.S.world===idx;
  const alive=z=>!!z&&!z.dead&&!(z.dying>0);
  const hasGate=w=>w!==idx&&(w<G.WORLD_LV.length||!!(G.WORLDS[w]&&G.WORLDS[w].main));
  const kindOf=n=>KIND[(n-1)%10];
  const cps=()=>{const out=[],b=Math.min(TOP,peek().best||0);for(let c=1;c<=TOP;c+=CP)if(c<=b+1)out.push(c);return out;};
  const lit=(()=>{const lc=[0,0,0];return(c,k)=>{const L=MOD.light,q=k===undefined?1:k;lc[0]=c[0]*q/Math.max(.3,L[0]);lc[1]=c[1]*q/Math.max(.3,L[1]);lc[2]=c[2]*q/Math.max(.3,L[2]);return lc;};})();

  /* ================= Stärke passend zum Spieler ================= */
  function baseDmg(){
    try{const a=G.shared.arena;if(a&&a.baseDmg)return Math.max(1,a.baseDmg());}catch(e){}
    return Math.max(1,G.damage()/(P.buff>0?2.5:1));
  }
  const refZ=()=>G.ZT.FZ||G.ZT.T||G.ZT.N;
  function pool(n){
    const ks=['N','E'];if(n>10)ks.push('M','G');if(n>20)ks.push('T');
    if(n>30){for(const k of['FZ','YT'])if(G.ZT[k])ks.push(k);}
    if(n>40){for(const k of['CW','CB'])if(G.ZT[k])ks.push(k);}
    return ks.filter(k=>G.ZT[k]);
  }

  /* ================= Zombies setzen ================= */
  function okSpot(x,z){
    if(x<IN.x0+.8||x>IN.x1-.8||z<IN.z0+.8||z>IN.z1-.8||G.tileAt(x,z)!=='S')return false;
    probe.x=x;probe.z=z;probe.y=0;G.collide(probe,.5,true);
    return hyp(probe.x-x,probe.z-z)<.02;
  }
  function ringSpot(r0,r1){
    for(let i=0;i<40;i++){const a=rng()*TAU,r=r0+rng()*(r1-r0),x=P.x+Math.cos(a)*r,z=P.z+Math.sin(a)*r;if(okSpot(x,z))return[x,z];}
    for(let i=0;i<60;i++){const x=rnd(IN.x0+1,IN.x1-1),z=rnd(IN.z0+1,IN.z1-1);if(hyp(x-P.x,z-P.z)>=5&&okSpot(x,z))return[x,z];}
    return[CX,ROOM.z0+4];
  }
  function put(k,x,z,ex,boss){
    const base=G.ZT[k]||G.ZT.N,n=R.n,tf=TF[k]||TF0;
    R.dref=Math.max(R.dref,baseDmg());R.href=Math.max(R.href,G.maxHp());
    const o=Object.assign({tw:1,aggro:true,yaw:Math.atan2(P.x-x,P.z-z),speed:base.speed*rnd(.95,1.1)*(1+n*.006)},ex||{});
    if(boss)o.t=Object.assign({},base,{size:boss.size,name:boss.name});
    const zo=G.spawnFree(base.k,x,z,1,o);
    const hp=Math.max(1,Math.round((boss?boss.hits*(1+n*.02):HITS(n)*tf.h)*R.dref));
    zo.max=hp;zo.hp=hp;
    zo.twA=boss?boss.aF:DMGF(n)*tf.d;
    zo.mul=XPF*(boss?XP_BOSS:1)*(refZ().xp||1)/Math.max(1,base.xp||1);
    G.puff(x,.8,z,[.5,.3,.7],boss?26:6);
    return zo;
  }
  function spawnSome(cnt,flag,r0,r1){
    const ks=pool(R.n);let made=0;
    for(let i=0;i<cnt;i++){if(G.zombies.length>=40)break;const c=ringSpot(r0||8,r1||14);put(ks[Math.floor(rng()*ks.length)],c[0],c[1],flag);made++;}
    return made;
  }
  const countTw=key=>{let n=0;for(const z of G.zombies)if(z.tw&&alive(z)&&(!key||z[key]))n++;return n;};

  /* ================= Stockwerke ================= */
  let solW=null;const solSw=[];                // Hindernisse, die je Stockwerk an oder aus sind
  function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1)),q=a[i];a[i]=a[j];a[j]=q;}return a;}
  function makeFloor(n){
    const kind=kindOf(n),F={kind,n,done:false,t:0,intro:''};
    if(kind==='fight'){F.waves=WAVES(n);F.wave=0;F.breakT=1.6;F.intro='Besiege alle Zombies! Es kommen '+F.waves+' Wellen.';}
    else if(kind==='seq'){const pn=np(),L=Math.min(9,SEQ_LEN(n)+MP.seq[pn-1]),s=[];for(let i=0;i<L;i++){let c;do c=Math.floor(rng()*4);while(i&&c===s[i-1]);s.push(c);}
      F.seq=s;F.step=0;F.lock=0;F.flash=[0,0,0,0];F.intro='Triff die bunten Schalter in der richtigen Reihenfolge. Die Tafel an der Säule zeigt sie dir, von links nach rechts.';}
    else if(kind==='plates'){const pn=np(),N=Math.min(PL.length,PLATES(n)+MP.plates[pn-1]),ps=shuffle(PL.slice()).slice(0,N);F.pl=ps.map(p=>({x:p[0],z:p[1],on:0}));
      F.T=pn<2?Math.round(PLATE_T(n)):Math.max(6,Math.round(PLATE_T(n)*MP.time[pn-1]));F.left=0;F.sec=0;
      F.intro='Tritt auf alle '+N+' Druckplatten, bevor die Zeit um ist. Du hast '+F.T+' Sekunden.';}
    else if(kind==='doors'){
      const cols=shuffle([0,1,2,3]).slice(0,3),ok=Math.floor(rng()*3),few=shuffle([1,2]);
      const ctype=['flag','not','lamps'][Math.floor(n/10+rng()*3)%3];
      F.doors=DOORX.map((x,i)=>({x,col:cols[i],ok:i===ok,bad:false,lamps:0}));
      if(ctype==='lamps'){let j=0;F.doors.forEach(q=>{q.lamps=q.ok?3:few[j++];});
        F.clue='Der echte Ausgang hat die meisten Lichter.';}
      else if(ctype==='not'){const o=F.doors.filter(q=>!q.ok).map(q=>CNAME[q.col]);F.clue='Der echte Ausgang ist nicht '+o[0]+' und nicht '+o[1]+'.';}
      else{F.flag=F.doors[ok].col;F.clue='Der echte Ausgang hat die Farbe der Fahne an der Säule.';}
      F.ctype=ctype;F.intro='Nur eine Tür ist der echte Ausgang. '+F.clue;}
    else{const k=Math.min(BOSSES.length,Math.max(1,Math.round(n/10)));F.b=BOSSES[k-1];F.k=k;F.delay=BOSS_DELAY;F.z=null;F.mode='walk';F.st=rnd(3,4);F.sumT=F.b.sum||0;
      F.intro=F.b.name+', '+F.b.title+', bewacht dieses Stockwerk! Weich dem roten Kreis aus.';}
    return F;
  }
  function setFix(F){
    const pil=F.kind==='seq'||F.kind==='doors';
    let ch=false;
    if(solW&&solW.dead===pil){solW.dead=!pil;ch=true;}
    for(const s of solSw){const want=F.kind!=='seq';if(s.dead!==want){s.dead=want;ch=true;}}
    return ch;
  }
  function setupFloor(n){
    n=clamp(n|0,1,TOP);
    for(const z of G.zombies)if(z.tw)z.dead=true;
    G.drops.length=0;
    R.n=n;R.F=makeFloor(n);R.dref=baseDmg();R.href=G.maxHp();quitT=0;
    setFix(R.F);
    try{G.refresh();}catch(e){err(e);}
    P.x=START.x;P.z=START.z;P.y=0;P.vy=0;P.yaw=START.yaw;P.pitch=0;P.kx=P.kz=0;P.protect=Math.max(P.protect,2);
    fx.length=0;barSig='';texts();
    G.banner('Stockwerk '+n);
    later.push([.9,()=>{if(on()&&R.n===n)G.toast(R.F.intro);}]);
    if(R.F.kind==='plates'){const g=PLATE_GUARDS(n);if(g)later.push([2,()=>{if(on()&&R.n===n&&!R.F.done)spawnSome(g,{twG:1},9,14);}]);}
    G.beep(330,.12,'square',.05);setTimeout(()=>G.beep(494,.18,'square',.05),120);
  }
  /* Stockwerk geschafft */
  function complete(){
    const F=R.F;if(F.done)return;
    F.done=true;barSig='';
    for(const z of G.zombies)if(z.tw&&alive(z)){z.dying=.35;z.hp=0;G.puff(z.x,1,z.z,[.5,.3,.7],6);}
    const S=G.S;S.hp=Math.min(G.maxHp(),S.hp+G.maxHp()*HEAL_DONE);
    const dd=D(),n=R.n,first=n>(dd.best||0);
    if(first){dd.best=n;reward(n);}
    texts();G.SND.quest();
    if(!first||n%10){G.banner('Geschafft!');G.toast(n>=TOP?'Du hast das letzte Stockwerk geschafft! Die Treppe führt nach draußen.':'Die Treppe nach oben ist offen!');}
    G.save();
  }
  /* Münzen, die nicht mehr in den Beutel passen, bewahrt der Turm auf (am Tor abholen) */
  function pay(c){const S=G.S,room=Math.max(0,Math.floor(G.bagCap()-S.coins)),take=Math.min(room,c);if(take>0)G.addCoins(take);if(c>take){const dd=D();dd.coinsOwed=(dd.coinsOwed||0)+(c-take);}return take;}
  function collect(){const dd=D(),S=G.S,room=Math.max(0,Math.floor(G.bagCap()-S.coins)),take=Math.min(room,dd.coinsOwed||0);
    if(take<=0){G.toast('Dein Beutel ist voll. Im Shop gibt es einen größeren.');G.SND.no();return 0;}
    G.addCoins(take);dd.coinsOwed-=take;G.SND.coin();G.toast('+'+fmt(take)+' Münzen abgeholt.'+(dd.coinsOwed>0?' Es liegen noch '+fmt(dd.coinsOwed)+' im Turm.':''));G.save();return take;}
  function reward(n){
    const S=G.S,sh=G.shared,lines=[];
    const c=R_COIN(n),xp=Math.round(R_XP*G.xpNeed());
    pay(c);G.gainXp(xp);
    if(n%10){later.push([1.6,()=>G.toast('Erstes Mal auf Stockwerk '+n+': +'+fmt(c)+' Münzen und +'+fmt(xp)+' XP')]);return;}
    const k=n/10,bc=R10.coin*k,bx=Math.round(R10.xp*k*G.xpNeed());
    pay(bc);G.gainXp(bx);
    lines.push('+'+fmt(c+bc)+' Münzen','+'+fmt(xp+bx)+' XP');
    if(sh.pass&&sh.pass.addPoints){try{sh.pass.addPoints(R10.pass*k);lines.push('+'+R10.pass*k+' Pass-Punkte');}catch(e){err(e);}}
    if(D().coinsOwed>0)lines.push('Dein Beutel ist voll. '+fmt(D().coinsOwed)+' Münzen kannst du am Turm-Tor abholen.');
    const st=R10.stones*k;G.mat('wstein',st);G.mat('rstein',st);lines.push('+'+st+' Waffensteine und +'+st+' Rüstungssteine');
    const L=sh.legend;let it=null;
    if(L&&L.forTower){const id=L.forTower(n);if(id&&!L.has(id)){L.give(id,true);it=L.ITEMS[id];}}
    else{const dd=D();if(dd.owed.indexOf(n)<0)dd.owed.push(n);}
    if(it)lines.push('Legendär: '+it.name+' ('+it.kind+'). '+it.txt);
    D().bossWins=(D().bossWins||0)+1;
    later.push([1.2,()=>showBox(n>=TOP?'Turm geschafft!':'Stockwerk '+n+' geschafft!',n>=TOP?'Du hast alle 50 Stockwerke bezwungen. Unglaublich!':'Der Wächter ist besiegt. Hier ist deine Belohnung:',
      lines.map(t=>'<div class="twRw">'+G.esc(t)+'</div>').join('')+(it?'<div class="twNote">Anlegen kannst du es im Inventar unter „Verstärken“.</div>':''),[{t:'Weiter',fn:closeBox}])]);
  }
  function climb(net){
    if(!on()||!R.F.done||(!net&&G.state!=='play'))return false;
    if(hostHere()&&!net){if(R.n>=TOP){leave(true);return true;}tsend({a:'act',k:'up'});G.toast('Alle gehen zusammen die Treppe hinauf.');return true;}
    if(R.n>=TOP){leave(true);return true;}
    setupFloor(R.n+1);return true;
  }

  /* ---------- Rätsel ---------- */
  function press(j,net){
    if(!on()||(!net&&G.state!=='play'))return false;
    const F=R.F;if(F.kind!=='seq'||F.done||F.lock>0)return false;
    if(hostHere()&&!net){F.flash[j]=.35;tsend({a:'act',k:'sw',j});G.beep(392+j*98,.08,'square',.03);return true;}
    F.flash[j]=.35;
    if(F.seq[F.step]===j){F.step++;G.beep(392+j*98,.16,'square',.06);barSig='';
      if(F.step>=F.seq.length){G.toast('Richtig! Alle Schalter in der richtigen Reihenfolge.');complete();}
      return true;}
    F.step=0;F.lock=SEQ_LOCK;barSig='';
    G.beep(110,.4,'sawtooth',.08,-30);G.toast('Falsch! Fang von vorn an. Schau auf die Tafel an der Säule.');
    const live=countTw('twPen');spawnSome(Math.min(SEQ_PEN,SEQ_PEN_MAX-live),{twPen:1},6,10);
    return false;
  }
  function door(i,net){
    if(!on()||(!net&&G.state!=='play'))return false;
    const F=R.F;if(F.kind!=='doors'||F.done)return false;
    const dd=F.doors[i];if(!dd||dd.bad)return false;
    if(hostHere()&&!net){tsend({a:'act',k:'door',i});return true;}
    if(dd.ok){G.toast('Richtig! Das ist der echte Ausgang.');complete();return true;}
    dd.bad=true;barSig='';texts();G.beep(110,.4,'sawtooth',.08,-30);G.noise(.3,.2,400);
    G.toast('Das war eine Scheintür! Lies den Hinweis noch einmal.');
    spawnSome(DOOR_PEN,{twPen:1},5,9);
    return false;
  }
  /* Schalter kann man auch mit dem Schwert treffen */
  HOOK.attack.push(()=>{
    if(!on()||R.F.kind!=='seq'||R.F.done)return;
    const fx0=Math.sin(P.yaw),fz0=-Math.cos(P.yaw);let best=-1,bd=3.3;
    SW.forEach((s,j)=>{const dx=s[0]-P.x,dz=s[1]-P.z,l=hyp(dx,dz);if(l<bd&&(l<.7||(dx*fx0+dz*fz0)/l>.5)){bd=l;best=j;}});
    if(best>=0)press(best);
  });

  /* ---------- Wächter ---------- */
  function bossAI(dt){
    const F=R.F,b=F.b;
    if(!F.z){F.delay-=dt;if(F.delay<=0){F.z=put('T',CX,ROOM.z0+6,{twBoss:1,boss:true,noCorpse:true},b);
      G.banner(b.name+'!');G.beep(62,1.1,'sawtooth',.09,-16);G.noise(.7,.2,220);}return;}
    const z=F.z;if(!alive(z))return;
    if(b.sum>0){F.sumT-=dt;if(F.sumT<=0){F.sumT=b.sum;if(countTw('twMin')<4){spawnSome(2,{twMin:1},5,9);G.toast(b.name+' ruft Hilfe!');}}}
    F.st-=dt;
    if(F.mode==='walk'){if(F.st<=0){F.mode='warn';F.st=F.k>=4?STOMP.warn2:STOMP.warn;F.cx=z.x;F.cz=z.z;G.beep(90,F.st,'sawtooth',.06,60);}return;}
    z.atkCd=Math.max(z.atkCd||0,.5);z.wind=0;
    if(F.mode==='warn'){z.x=F.cx;z.z=F.cz;if(F.st>0)return;
      fx.push({k:'s',x:F.cx,z:F.cz,t:0});G.noise(.5,.35,160);G.beep(55,.5,'sawtooth',.1,-20);G.puff(F.cx,.3,F.cz,[.6,.5,.7],20);
      if(hyp(P.x-F.cx,P.z-F.cz)<=STOMP.r&&P.y<1.2&&P.inv<=0&&P.protect<=0){
        if(G.damagePlayer(b.stomp*R.href,true,{x:F.cx,z:F.cz,tw:1,stomp:1})!==0){const dx=P.x-F.cx,dz=P.z-F.cz,l=hyp(dx,dz)||1;P.kx+=dx/l*10;P.kz+=dz/l*10;}}
      F.mode='rest';F.st=STOMP.rest;return;}
    if(F.st<=0){F.mode='walk';F.st=rnd(b.every[0],b.every[1]);}
  }

  /* ================= Mehrspieler: Stockwerk teilen ================= */
  let syncT=0,syncAge=0,syncSig='',helloT=0;
  function snapshot(){
    const F=R.F,o={n:R.n,rid:R.rid,k:F.kind,dn:F.done?1:0};
    if(F.kind==='seq'){o.sq=F.seq.join('');o.st=F.step;o.lk=F.lock>0?1:0;}
    else if(F.kind==='plates'){o.pl=F.pl.map(p=>[p.x,p.z,p.on]);o.T=F.T;o.lf=Math.ceil(F.left);}
    else if(F.kind==='doors'){o.dr=F.doors.map(q=>[q.col,q.ok?1:0,q.bad?1:0,q.lamps|0]);o.fl=F.flag===undefined?-1:F.flag;o.ct=F.ctype;o.cl=F.clue;}
    else if(F.kind==='fight'){o.wv=F.wave;o.ws=F.waves;}
    else if(F.kind==='boss'){o.bm=F.z&&alive(F.z)?[F.mode,Math.round((F.cx||0)*10)/10,Math.round((F.cz||0)*10)/10]:null;}
    return o;
  }
  function pushState(force){
    if(!R||!on()||!R.F)return;const st=snapshot(),sig=JSON.stringify(st);
    if(!force&&sig===syncSig&&syncAge<1.5)return;syncSig=sig;syncAge=0;st.a='st';tsend(st,!force);
  }
  G.mpChans=G.mpChans||{};
  G.mpChans[TCH]=(d,from)=>{try{tgot(d,from|0);}catch(e){err(e);}};
  function tgot(d,from){
    if(!d||!R||!on())return;
    if(role()==='host'){
      if(d.a==='hello'){pushState(true);return;}
      if(d.a!=='act')return;
      if(d.k==='sw')press(d.j|0,true);else if(d.k==='door')door(d.i|0,true);else if(d.k==='up')climb(true);
      pushState(true);return;}
    if(d.a==='st'&&hostHere())apply(d);
  }
  /* Gast: Stockwerk und Aufgabe des Gastgebers übernehmen */
  function apply(d){
    const n=clamp(d.n|0,1,TOP);
    if(R.n!==n||R.hostRid!==d.rid||!R.F||R.F.kind!==d.k){
      R.hostRid=d.rid;R.synced=true;
      for(const z of G.zombies)if(z.tw)z.dead=true;
      R.n=n;R.F=makeFloor(n);setFix(R.F);try{G.refresh();}catch(e){err(e);}
      P.x=START.x;P.z=START.z;P.y=0;P.vy=0;P.yaw=START.yaw;P.kx=P.kz=0;P.protect=Math.max(P.protect,2);
      G.banner('Stockwerk '+n);later.push([.9,()=>{if(on()&&R.n===n&&R.F)G.toast(R.F.intro);}]);}
    R.synced=true;R.syncT=0;
    const F=R.F;
    if(F.kind==='seq'&&d.sq){const s=String(d.sq).split('').map(Number);if(s.join('')!==F.seq.join(''))F.seq=s;
      if((d.st|0)>F.step)G.beep(392+F.seq[(d.st|0)-1]*98,.16,'square',.06);if(d.lk&&!(F.lock>0)){G.beep(110,.4,'sawtooth',.08,-30);G.toast('Falsch! Fangt von vorn an. Schaut auf die Tafel an der Säule.');}
      F.step=d.st|0;F.lock=d.lk?SEQ_LOCK:0;}
    else if(F.kind==='plates'&&Array.isArray(d.pl)){F.pl=d.pl.map(p=>({x:+p[0],z:+p[1],on:p[2]?1:0}));F.T=d.T|0;F.left=+d.lf||0;}
    else if(F.kind==='doors'&&Array.isArray(d.dr)){const was=F.doors?F.doors.filter(q=>q.bad).length:0;
      F.doors=d.dr.map((q,i)=>({x:DOORX[i],col:q[0]|0,ok:!!q[1],bad:!!q[2],lamps:q[3]|0}));F.flag=d.fl>=0?d.fl:undefined;F.ctype=d.ct;F.clue=d.cl;F.intro='Nur eine Tür ist der echte Ausgang. '+d.cl;
      if(F.doors.filter(q=>q.bad).length>was)G.toast('Das war eine Scheintür! Lest den Hinweis noch einmal.');}
    else if(F.kind==='fight'){F.wave=d.wv|0;F.waves=d.ws|0;}
    else if(F.kind==='boss'){const bm=d.bm,gw=R.gw;
      if(bm&&bm[0]==='warn'&&!gw)R.gw={cx:+bm[1],cz:+bm[2],t:F.k>=4?STOMP.warn2:STOMP.warn};
      else if(gw&&(!bm||bm[0]!=='warn'))guestStomp();}
    if(d.dn&&!F.done)complete();
    barSig='';texts();
  }
  /* Gast: Stampfer des Wächters, ausweichen und getroffen werden auf dem eigenen Gerät */
  function guestStomp(){
    const g=R&&R.gw;if(!g)return;R.gw=null;const F=R.F;if(!F||!F.b)return;
    fx.push({k:'s',x:g.cx,z:g.cz,t:0});G.noise(.5,.35,160);G.puff(g.cx,.3,g.cz,[.6,.5,.7],20);
    if(hyp(P.x-g.cx,P.z-g.cz)<=STOMP.r&&P.y<1.2&&P.inv<=0&&P.protect<=0){
      if(G.damagePlayer(F.b.stomp*R.href,true,{x:g.cx,z:g.cz,tw:1,stomp:1})!==0){const dx=P.x-g.cx,dz=P.z-g.cz,l=hyp(dx,dz)||1;P.kx+=dx/l*10;P.kz+=dz/l*10;}}
  }
  function netTick(dt){
    if(hostHere()){helloT-=dt;R.syncT=(R.syncT||0)+dt;if((!R.synced||R.syncT>4)&&helloT<=0){helloT=2;tsend({a:'hello'});}return;}   // Vorschlag: alle 2 s nachfragen
    if(R.synced){R.synced=false;R.gw=null;const F=R.F;
      /* Gastgeber weg: Kampf und Wächter fangen auf meinem Gerät neu an */
      if(F&&!F.done){if(F.kind==='fight'){F.wave=0;F.breakT=1.6;}else if(F.kind==='boss'){F.z=null;F.delay=BOSS_DELAY;F.mode='walk';}}
      G.toast('Der Gastgeber ist nicht mehr im Turm. Du spielst hier allein weiter.');}
    if(leadHere()){syncT+=dt;syncAge+=dt;if(syncT>=.15){syncT=0;pushState(false);}}
  }
  /* 13.12.: auch wenn beim Gastgeber ein Fenster offen ist (HOOK.update ruht), geht der Stand weiter an die Gäste (mods/mp.js ruft G.mpIdle) */
  (G.mpIdle=G.mpIdle||[]).push(dt=>{try{if(R&&leadHere()){syncT+=dt;syncAge+=dt;if(syncT>=.15){syncT=0;pushState(false);}}}catch(e){console.error('Mod-Fehler',e);}});

  /* ================= Hooks im Kampf ================= */
  HOOK.kill.push(z=>{
    if(!on()||!z.tw)return;
    R.kills++;barSig='';
    if(z.twBoss&&R.F.kind==='boss'){G.banner(R.F.b.name+' besiegt!');for(let i=0;i<4;i++)setTimeout(()=>G.beep([392,523,659,784][i],i===3?.5:.14,'square',.06),i*130);complete();}
  });
  HOOK.incoming.push((dmg,raw,src)=>{
    if(G.S.world!==idx)return;
    if(raw&&!src)return 0;                     // Wetter und Ähnliches zählt im Turm nicht
    if(src&&src.tw&&src.twA>0&&!raw&&R)return src.twA*R.href/Math.max(.2,1-G.armorRed());
  });
  HOOK.zombie.push(z=>{if(z.tw&&on())z.aggro=true;});

  /* ================= Ablauf ================= */
  function canEnter(){
    if(R||back||modal||G.state!=='play'||!hasGate(G.S.world))return 'x';
    if(G.S.level<LV&&!G.S.test)return 'Der Turm öffnet sich ab Level '+LV+'.';
    const sh=G.shared;
    if(sh.arena&&sh.arena.active)return 'Bring erst die Arena zu Ende.';
    if(sh.defense&&sh.defense.active)return 'Bring erst die Verteidigung zu Ende.';
    if((sh.boss&&sh.boss.active)||(sh.dragon&&sh.dragon.active))return 'Besiege erst den Boss, dann kannst du in den Turm.';
    try{for(const k of['frost','swamp','castle'])if(sh[k]&&sh[k].boss)return 'Besiege erst den Boss, dann kannst du in den Turm.';}catch(e){}
    const ev=sh.events&&sh.events.event;if(ev&&ev.id==='wanderer'&&ev.w&&ev.w.follow)return 'Bring erst den Wanderer ins Lager.';
    return '';
  }
  function enter(n){
    const why=canEnter();if(why){if(why!=='x'){G.toast(why);G.SND.no();}return false;}
    const ok=cps();n=n===undefined?ok[ok.length-1]:n|0;if(ok.indexOf(n)<0)n=ok[ok.length-1];
    const S=G.S,dd=D(),from=S.world;
    dd.from=from;dd.run=1;dd.runs=(dd.runs||0)+1;dd.seen=true;S.maps[idx]=true;
    S.hp=G.maxHp();P.stam=G.stamMax();
    leaving=true;try{G.travel(idx);}finally{leaving=false;}
    R={from,n,F:null,dref:baseDmg(),href:G.maxHp(),kills:0,start:n,rid:Math.random().toString(36).slice(2,8),hostRid:null,synced:false,gw:null,syncT:0};
    snap.ok=false;later.length=0;clearAnimals();
    setupFloor(n);
    return true;
  }
  function toCamp(){
    const L=G.LAGER_SPAWN,S=G.S;
    P.x=L.x;P.z=L.z;P.y=0;P.vy=0;P.yaw=L.yaw;P.pitch=0;P.kx=P.kz=0;P.protect=Math.max(P.protect,4);
    S.hp=G.maxHp();P.stam=G.stamMax();D().run=0;
  }
  function outside(){P.x=GATE.x+1.4;P.z=GATE.z;P.y=0;P.vy=0;P.yaw=Math.PI/2;P.pitch=0;P.kx=P.kz=0;P.protect=Math.max(P.protect,3);D().run=0;}
  function goHome(from,camp){
    const to=hasGate(from)?from:0;
    if(G.S.world!==to){leaving=true;try{G.travel(to);}finally{leaving=false;}}
    if(camp)toCamp();else outside();
  }
  function endRun(){R=null;fx.length=0;quitT=0;barSig='';D().run=0;}
  function leave(won){
    if(!on())return false;
    const from=R.from;
    endRun();goHome(from,false);
    const b=peek().best||0;
    later.push([2.4,()=>G.toast(won?'Du hast den ganzen Turm geschafft!':'Du hast den Turm verlassen. Dein höchstes Stockwerk: '+b+'. Nächstes Mal startest du bei Stockwerk '+cps().slice(-1)[0]+'.')]);
    G.save();
    return true;
  }
  function askLeave(){
    if(!on()||G.state!=='play')return false;
    if(quitT>0||R.F.done){quitT=0;return leave(false);}
    quitT=QUIT_T;barSig='';texts();G.SND.no();
    G.toast('Wirklich gehen? Dein höchstes Stockwerk bleibt gespeichert. '+(G.touch?'Tipp':'Klick')+' noch einmal.');
    return false;
  }
  function abort(){if(!R)return;endRun();later.push([3,()=>G.toast('Du hast den Turm verlassen.')]);}
  function giveBack(){
    const S=G.S;let any=false;
    for(let i=S.corpses.length-1;i>=0;i--){const c=S.corpses[i];if((c.w||0)!==idx)continue;
      S.corpses.splice(i,1);any=true;
      S.coins+=c.coins||0;
      if(c.sword>0){if(!S.ownS.includes(c.sword))S.ownS.push(c.sword);if(c.sword>S.sword)S.sword=c.sword;}
      for(const id in c.food){if(!G.FOODS[id])continue;S.food[id]=(S.food[id]||0)+c.food[id];}}
    if(snap.ok){
      if(snap.sword>0&&S.ownS.includes(snap.sword)){S.sword=snap.sword;S.disarmed=false;}
      const hot=snap.hot.slice();
      for(let i=0;i<hot.length;i++){const h=hot[i];if(h&&G.FOODS[h]&&!(S.food[h]>0))hot[i]=null;}
      if(hot.indexOf('sword')>=0){S.hot=hot;S.sel=S.hot[snap.sel]?snap.sel:0;}
      snap.ok=false;
    }
    for(const id in S.food){if(S.hot.indexOf(id)>=0)continue;for(let i=1;i<G.slotCount();i++)if(!S.hot[i]){S.hot[i]=id;break;}}
    if(G.resetSig)G.resetSig();
    return any;
  }
  function clearAnimals(){try{const p=G.shared.pets;if(p&&p.animals&&p.animals.length)p.animals.length=0;}catch(e){}}

  HOOK.death.push(()=>{
    if(G.S.world!==idx)return;
    giveBack();
    const from=R?R.from:(peek().from||0),n=R?R.n:0;
    D().deaths=(D().deaths||0)+1;
    endRun();
    back={from,n};
    const e=G.$('deadTxt');if(e)e.textContent='Du bist auf Stockwerk '+n+' gefallen. Du hast nichts verloren: Münzen, Schwert und Essen sind noch da. Dein höchstes Stockwerk bleibt gespeichert.';
  });
  HOOK.respawn.push(()=>{
    if(!back)return;
    const b=back;back=null;
    goHome(b.from,true);
    later.push([2.4,()=>G.toast('Du bist wieder im Lager. Im Turm startest du bei Stockwerk '+cps().slice(-1)[0]+'.')]);
  });
  HOOK.world.push(i=>{
    fx.length=0;strandT=0;
    if(i===idx)clearAnimals();
    else if(R&&!leaving)abort();
  });
  HOOK.start.push(()=>{
    d=null;const dd=D(),S=G.S;
    R=null;back=null;later.length=0;fx.length=0;snap.ok=false;quitT=0;barSig='';modal='';ov.hidden=true;
    giveBack();
    if(dd.run||S.world===idx){
      if(S.sword>0&&!S.ownS.includes(S.sword))S.ownS.push(S.sword);
      goHome(dd.from,true);P.protect=6;
      later.push([2.5,()=>G.toast('Du bist wieder im Lager. Dein höchstes Stockwerk im Turm bleibt gespeichert.')]);
    }
    /* legendäre Teile nachreichen, falls der Legenden-Mod früher fehlte */
    const L=G.shared.legend;
    if(L&&L.forTower&&dd.owed.length){for(const n of dd.owed){const id=L.forTower(n);if(id&&!L.has(id))L.give(id,true);}dd.owed.length=0;}
    texts();bar();
  });

  HOOK.update.push(dt=>{
    if(G.state!=='play')return;
    const S=G.S;
    for(let i=0;i<later.length;i++){const l=later[i];l[0]-=dt;if(l[0]<=0){later.splice(i--,1);try{l[1]();}catch(e){err(e);}}}
    for(let i=fx.length-1;i>=0;i--){fx[i].t+=dt;if(fx[i].t>=.5)fx.splice(i,1);}
    if(quitT>0){quitT-=dt;if(quitT<=0){texts();barSig='';}}
    if(S.world!==idx){
      if(R)abort();
      hintT-=dt;
      if(hintT<=0){hintT=.5;if(!peek().seen&&hasGate(S.world)&&G.inLager(P.x,P.z)&&hyp(P.x-GATE.x,P.z-GATE.z)<6){D().seen=true;
        G.toast(S.level>=LV||S.test?'Das ist der Turm der Prüfungen. 50 Stockwerke voller Kämpfe und Rätsel warten oben.':'Das ist der Turm der Prüfungen. Er öffnet sich ab Level '+LV+'.');}}
      return;
    }
    /* Stimmung im Turm: immer gleich, egal ob draußen Tag oder Nacht ist */
    MOD.fog[0]=FOG[0];MOD.fog[1]=FOG[1];for(let j=0;j<3;j++){MOD.sky[j]=SKY[j];MOD.light[j]=LIGHT[j];}
    if(!R){if(!back){strandT+=dt;if(strandT>1.5){strandT=0;goHome(peek().from||0,true);G.toast('Der Turm ist gerade geschlossen.');}}return;}
    P.x=clamp(P.x,IN.x0,IN.x1);P.z=clamp(P.z,IN.z0,IN.z1);
    for(const z of G.zombies)if(!z.tw&&!z.net&&!z.dead)z.dead=true;
    {const h=S.hot,sh=snap.hot;sh.length=h.length;for(let i=0;i<h.length;i++)sh[i]=h[i];snap.sel=S.sel;snap.sword=S.disarmed&&S.drop?S.drop.sword:S.sword;snap.ok=true;}
    const F=R.F;F.t+=dt;
    netTick(dt);
    if(F.done)return;
    MOD.regen=0;                               // während der Aufgabe heilt nur Essen (und die Belohnung nach der Etage)
    if(hostHere()){if(F.kind==='seq'){if(F.lock>0)F.lock-=dt;for(let j=0;j<4;j++)if(F.flash[j]>0)F.flash[j]-=dt;}if(R.gw){R.gw.t-=dt;if(R.gw.t<-.6)guestStomp();}}
    else if(F.kind==='fight'){
      if(countTw('twW')===0){F.breakT-=dt;if(F.breakT<=0){
        if(F.wave>=F.waves){complete();return;}
        F.wave++;spawnSome(WAVE_N(R.n),{twW:1},9,15);F.breakT=2;barSig='';
        if(F.wave>1)G.toast('Welle '+F.wave+' von '+F.waves+'!');G.beep(330,.2,'sawtooth',.05);}}
    }else if(F.kind==='seq'){
      if(F.lock>0)F.lock-=dt;for(let j=0;j<4;j++)if(F.flash[j]>0)F.flash[j]-=dt;
    }else if(F.kind==='plates'){
      let n=0;
      for(let j=0;j<F.pl.length;j++){const p=F.pl[j];
        if(!p.on&&bodies().some(b=>(b.y||0)<.5&&hyp(b.x-p.x,b.z-p.z)<PLATE_R)){if(!n&&!F.pl.some(q=>q.on)){F.left=F.T;F.sec=F.T;}p.on=1;G.beep(523+j*110,.16,'square',.06);barSig='';}
        n+=p.on;}
      if(n>=F.pl.length){G.toast('Alle Platten! Gut gemacht.');complete();return;}
      if(n>0){F.left-=dt;const sec=Math.ceil(F.left);if(sec!==F.sec){F.sec=sec;barSig='';if(sec>0&&sec<=3)G.beep(1100,.05,'square',.05);}
        if(F.left<=0){for(const p of F.pl)p.on=0;F.left=0;barSig='';G.beep(110,.4,'sawtooth',.08,-30);G.toast('Zu langsam! Die Platten sind wieder aus. Versuch es noch einmal.');}}
    }else if(F.kind==='boss')bossAI(dt);
  });

  /* ================= Dinge zum Benutzen und Hindernisse ================= */
  const IT_GATE={id:'tower',x:GATE.x,z:GATE.z,r:2.6,txt:'',tt:'',use(){openGate();}};
  const IT_EXIT={id:'towerExit',x:EXIT.x,z:EXIT.z,r:2.4,txt:'',tt:'',use(){askLeave();}};
  const IT_UP={id:'towerUp',x:-999,z:-999,r:2.8,txt:'',tt:'',use(){climb();}};
  const IT_SW=SW.map((s,j)=>({id:'towerSw'+j,x:-999,z:-999,r:2.2,txt:'Rechtsklick: Schalter drücken ('+CNAME[j]+')',tt:'Antippen: Schalter ('+CNAME[j]+')',use(){press(j);}}));
  const IT_DOOR=DOORX.map((x,i)=>({id:'towerDoor'+i,x:-999,z:-999,r:2.3,txt:'',tt:'',use(){door(i);}}));
  const LIST_IN=[IT_EXIT,IT_UP,...IT_SW,...IT_DOOR];
  function texts(){
    const lock=G.S&&G.S.level<LV&&!G.S.test;
    IT_GATE.txt=lock?'Turm der Prüfungen (ab Level '+LV+')':'Rechtsklick: Turm der Prüfungen';IT_GATE.tt=lock?'Turm (ab Level '+LV+')':'Antippen: Turm der Prüfungen';
    IT_EXIT.txt=quitT>0?'Rechtsklick: Wirklich verlassen':'Rechtsklick: Turm verlassen';IT_EXIT.tt=quitT>0?'Antippen: Wirklich verlassen':'Antippen: Turm verlassen';
    const F=R&&R.F,top=R&&R.n>=TOP;
    IT_UP.txt=top?'Rechtsklick: Nach draußen':'Rechtsklick: Treppe hinauf zu Stockwerk '+(R?R.n+1:'');IT_UP.tt=top?'Antippen: Nach draußen':'Antippen: Treppe hinauf';
    const up=!!(F&&F.done);IT_UP.x=up?STAIRS.x:-999;IT_UP.z=up?STAIRS.z:-999;
    const sq=!!(F&&F.kind==='seq'&&!F.done);IT_SW.forEach((it,j)=>{it.x=sq?SW[j][0]:-999;it.z=sq?SW[j][1]:-999;});
    const dr=!!(F&&F.kind==='doors'&&!F.done);
    IT_DOOR.forEach((it,i)=>{const q=dr&&F.doors[i];it.x=q&&!q.bad?DOORX[i]:-999;it.z=q&&!q.bad?DOORZ+1.5:-999;
      if(q){it.txt='Rechtsklick: Durch die Tür ('+CNAME[q.col]+')';it.tt='Antippen: Tür ('+CNAME[q.col]+')';}});
  }
  HOOK.interact.push(w=>{texts();return w===idx?LIST_IN:hasGate(w)?[IT_GATE]:[];});
  HOOK.solids.push((add,world)=>{
    if(world===idx){
      const o={opaque:true};
      add(ROOM.x0-6,ROOM.z0-6,ROOM.x1+6,ROOM.z0+1,5,o);add(ROOM.x0-6,ROOM.z1-1,ROOM.x1+6,ROOM.z1+6,5,o);
      add(ROOM.x0-6,ROOM.z0-6,ROOM.x0+1,ROOM.z1+6,5,o);add(ROOM.x1-1,ROOM.z0-6,ROOM.x1+6,ROOM.z1+6,5,o);
      add(EXIT.x-.45,EXIT.z-.45,EXIT.x+.45,EXIT.z+.45,1.4);
      solW=add(CX-.55,CZ-.55,CX+.55,CZ+.55,3.4,{opaque:true})||null;
      solSw.length=0;for(const s of SW){const q=add(s[0]-.3,s[1]-.3,s[0]+.3,s[1]+.3,1.2);if(q)solSw.push(q);}
      if(R&&R.F)setFix(R.F);else{if(solW)solW.dead=true;for(const s of solSw)s.dead=true;}
    }else if(hasGate(world)){
      add(GATE.x0,GATE.z0,GATE.x1,GATE.z1,6,{opaque:true});
    }
  });

  /* ================= Aussehen ================= */
  const C={stone:[.6,.6,.64],dark:[.08,.07,.1],gold:[.96,.77,.19],wood:[.42,.27,.13],rune:[.75,.5,1],red:[.9,.2,.16],plate:[.4,.4,.44],roof:[.42,.24,.6],roof2:[.32,.17,.48]};
  function drawGateTower(m){
    const st=G.T_STEIN,h=G.hash,x0=GATE.x0,z0=GATE.z0,x1=GATE.x1,z1=GATE.z1;
    for(let y=0;y<6;y++)for(let i=0;i<2;i++)for(let j=0;j<2;j++){
      if(i===1&&y<2)continue;                                     // Ostseite: Tür-Nische
      const v=.55+.2*h(x0*3+i*7+y,z0+j*5+y);m.box(null,x0+i*.9+(i?.1:0),y?y:-.2,z0+j*1.1,x0+(i+1)*.9+(i?.1:0),y+1,z0+(j+1)*1.1,[v,v,v*1.06],1,st);}
    m.box(null,x0+.9,0,z0+.35,x1-.05,2,z1-.35,C.dark);           // Türöffnung
    m.box(null,x1-.12,0,z0+.25,x1+.02,2.15,z0+.35,[.5,.5,.55],1,st);m.box(null,x1-.12,0,z1-.35,x1+.02,2.15,z1-.25,[.5,.5,.55],1,st);
    m.box(null,x1-.12,2,z0+.25,x1+.02,2.15,z1-.25,[.5,.5,.55],1,st);
    m.box(null,x0-.15,6,z0-.15,x1+.15,6.3,z1+.15,[.3,.3,.34]);
    for(const c of[[0,0],[1.5,0],[0,1.7],[1.5,1.7]])m.box(null,x0+c[0],6.3,z0+c[1],x0+c[0]+.5,6.75,z0+c[1]+.5,[.36,.36,.4],1,st);
    for(let i=0;i<4;i++){const s=.95-i*.22;m.box(null,(x0+x1)/2-s,6.3+i*.45,(z0+z1)/2-s*1.1,(x0+x1)/2+s,6.75+i*.45,(z0+z1)/2+s*1.1,i%2?C.roof2:C.roof);}
    const fx0=(x0+x1)/2;m.box(null,fx0-.04,8,(z0+z1)/2-.04,fx0+.04,9.4,(z0+z1)/2+.04,C.wood);m.box(null,fx0+.04,8.8,(z0+z1)/2-.02,fx0+.9,9.35,(z0+z1)/2+.02,C.gold);
    /* Schild über der Tür: 50 Stufen */
    m.box(null,x1+.02,2.3,(z0+z1)/2-.45,x1+.08,2.75,(z0+z1)/2+.45,C.wood);
  }
  function drawTower(m){
    const st=G.T_STEIN,h=G.hash,n=R?R.n:1,dc=hex(DECO[Math.floor((n-1)/10)%DECO.length]);
    const wall=(x,z)=>{for(let y=0;y<5;y++){const v=.5+.18*h(x*3+y,z*5+y*7);m.box(null,x,y?y:-.3,z,x+1,y+1,z+1,[v,v*.98,v*1.08],1,st);}
      if((x+z)%2===0)m.box(null,x+.12,5,z+.12,x+.88,5.5,z+.88,[.42,.41,.47],1,st);};
    for(let x=ROOM.x0;x<ROOM.x1;x++){wall(x,ROOM.z0);wall(x,ROOM.z1-1);}
    for(let z=ROOM.z0+1;z<ROOM.z1-1;z++){wall(ROOM.x0,z);wall(ROOM.x1-1,z);}
    /* Teppich von der Tür bis zur Treppe in der Farbe dieser 10 Stockwerke */
    m.top(CX-1.2,ROOM.z0+1,CX+1.2,ROOM.z1-1,.02,dc);m.top(CX-1,ROOM.z0+1,CX+1,ROOM.z1-1,.03,G.tint?G.tint(dc,[0,0,0],.25):dc);
    /* Banner an den Seitenwänden */
    for(let z=ROOM.z0+5;z<ROOM.z1-3;z+=6)for(const sx of[ROOM.x0+1.02,ROOM.x1-1.06]){m.box(null,sx,2,z,sx+.04,4.2,z+1.2,dc);m.box(null,sx-.01,3.6,z+.4,sx+.05,4,z+.8,C.gold);}
    /* Feuerschalen in den Ecken */
    for(const c of[[ROOM.x0+2,ROOM.z0+2],[ROOM.x1-2,ROOM.z0+2],[ROOM.x0+2,ROOM.z1-2],[ROOM.x1-2,ROOM.z1-2]]){
      m.box(null,c[0]-.15,0,c[1]-.15,c[0]+.15,1.1,c[1]+.15,[.3,.28,.3]);m.box(null,c[0]-.4,1.1,c[1]-.4,c[0]+.4,1.35,c[1]+.4,[.25,.22,.24]);}
    /* Säule in der Mitte (Schalter- und Türen-Stockwerke) */
    const F=R&&R.F;
    if(F&&(F.kind==='seq'||F.kind==='doors')){for(let y=0;y<3;y++)m.box(null,CX-.5,y?y:-.2,CZ-.5,CX+.5,y+1,CZ+.5,[.55+.05*y,.55+.05*y,.6],1,st);m.box(null,CX-.62,3,CZ-.62,CX+.62,3.3,CZ+.62,[.3,.28,.34]);}
    if(F&&F.kind==='seq')for(const s of SW){m.box(null,s[0]-.3,0,s[1]-.3,s[0]+.3,.9,s[1]+.3,[.45,.45,.5],1,st);}
    /* Ausgangs-Stein */
    m.box(null,EXIT.x-.5,0,EXIT.z-.5,EXIT.x+.5,.15,EXIT.z+.5,[.3,.3,.34]);m.box(null,EXIT.x-.38,.15,EXIT.z-.38,EXIT.x+.38,1.25,EXIT.z+.38,[.2,.19,.26]);
  }
  HOOK.stat.push((m,w,world)=>{if(world===idx)drawTower(m);else if(hasGate(world))drawGateTower(m);});

  function drawDoors(dyn,dynT,F,t){
    F.doors.forEach((q,i)=>{const x=q.x,z=DOORZ+.03,c=COL[q.col];
      dyn.box(null,x-1.1,0,z,x+1.1,2.8,z+.06,q.bad?[.25,.25,.27]:lit(c,.8));
      dyn.box(null,x-.8,0,z+.06,x+.8,2.4,z+.1,q.bad?[.12,.12,.14]:C.dark);
      if(!q.bad)dynT.box(null,x-.75,.05,z+.1,x+.75,2.35,z+.12,lit(c,.6+.2*Math.sin(t*2+i)),.35);
      else{for(const s of[-1,1])dyn.box(M.mul(M.tr(x,1.2,z+.13),M.rz(s*.75)),-.08,-1,0,.08,1,.03,C.red);}
      for(let l=0;l<q.lamps;l++){const lx=x-.5+l*.5;dyn.box(null,lx-.12,2.95,z,lx+.12,3.2,z+.2,lit([1,.9,.45],.8+.2*Math.sin(t*4+l)));}
    });
    if(F.ctype==='flag'){const c=COL[F.flag],w=.1*Math.sin(t*3);dyn.box(null,CX-.04,3.3,CZ-.04,CX+.04,5.4,CZ+.04,C.wood);
      dyn.box(M.mul(M.tr(CX+.04,5.35,CZ),M.ry(w)),0,-.7,-.03,1.1,0,.03,lit(c));}
  }
  HOOK.render.push((dyn,dynT)=>{
    const t=G.time;
    if(G.S.world!==idx){
      if(!hasGate(G.S.world)||hyp(P.x-GATE.x,P.z-GATE.z)>90)return;
      const open=G.S.level>=LV||G.S.test;
      dynT.box(null,GATE.x1-.2,.05,GATE.z0+.4,GATE.x1-.14,1.95,GATE.z1-.4,lit(open?C.rune:[.4,.4,.45],.7+.3*Math.sin(t*2)),open?.45:.25);
      if(!open)for(let i=0;i<4;i++){const z=GATE.z0+.55+i*.37;dyn.box(null,GATE.x1-.08,0,z-.04,GATE.x1,2,z+.04,[.35,.35,.38]);}
      for(let i=0;i<5;i++)dyn.box(null,GATE.x1+.08,2.38+i*.07,(GATE.z0+GATE.z1)/2-.35+i*.15,GATE.x1+.1,2.43+i*.07,(GATE.z0+GATE.z1)/2-.25+i*.15,lit(C.gold));
      return;
    }
    /* Feuer in den Schalen */
    for(const c of[[ROOM.x0+2,ROOM.z0+2],[ROOM.x1-2,ROOM.z0+2],[ROOM.x0+2,ROOM.z1-2],[ROOM.x1-2,ROOM.z1-2]]){const f=.85+.15*Math.sin(t*9+c[0]);
      dyn.box(null,c[0]-.28*f,1.35,c[1]-.28*f,c[0]+.28*f,1.35+.5*f,c[1]+.28*f,lit([1,.55,.15]));dyn.box(null,c[0]-.14,1.4,c[1]-.14,c[0]+.14,1.6+.4*f,c[1]+.14,lit([1,.9,.4]));}
    /* Rune am Ausgangs-Stein */
    {const c=lit(quitT>0?C.red:C.rune,.75+.25*Math.sin(t*2.6));dyn.box(null,EXIT.x-.2,1.25,EXIT.z-.2,EXIT.x+.2,1.3,EXIT.z+.2,c);dyn.box(null,EXIT.x-.22,.5,EXIT.z+.38,EXIT.x+.22,.9,EXIT.z+.4,c);}
    if(!R||!R.F)return;
    const F=R.F;
    if(F.kind==='seq'){
      SW.forEach((s,j)=>{const fl=F.flash[j]>0?1.4:1,c=lit(COL[j],F.done?.5:fl*(.8+.2*Math.sin(t*3+j)));dyn.box(null,s[0]-.22,.9,s[1]-.22,s[0]+.22,1.35,s[1]+.22,c);});
      /* Tafel an der Säule (Südseite): Farben von links nach rechts, geschaffte leuchten mit Rahmen */
      const L=F.seq.length,w=.32,x0=CX-L*w/2;
      dyn.box(null,x0-.12,1.3,CZ+.5,x0+L*w+.12,2.1,CZ+.56,[.15,.12,.1]);
      for(let i=0;i<L;i++){const x=x0+i*w,done=i<F.step;dyn.box(null,x+.04,1.45,CZ+.56,x+w-.04,1.95,CZ+.62,lit(COL[F.seq[i]],done?.45:1));
        if(done)dyn.box(null,x+.1,1.38,CZ+.56,x+w-.1,1.43,CZ+.63,lit([1,1,1]));}
    }else if(F.kind==='plates'){
      for(const p of F.pl){const c=p.on?lit([.35,1,.5]):C.plate;dyn.box(null,p.x-.8,0,p.z-.8,p.x+.8,p.on?.04:.1,p.z+.8,c);if(!p.on)dyn.box(null,p.x-.2,.1,p.z-.2,p.x+.2,.13,p.z+.2,lit([1,.85,.3],.6+.4*Math.sin(t*4)));}
    }else if(F.kind==='doors')drawDoors(dyn,dynT,F,t);
    else if(F.kind==='boss'){
      const z=F.z;
      if(z&&alive(z)&&F.mode==='warn'){const u=1-F.st/(F.k>=4?STOMP.warn2:STOMP.warn),r=STOMP.r;dynT.box(null,F.cx-r,.04,F.cz-r,F.cx+r,.08,F.cz+r,lit([1,.15,.1]),.18+.25*u);
        dynT.box(null,F.cx-r*u,.06,F.cz-r*u,F.cx+r*u,.1,F.cz+r*u,lit([1,.3,.15]),.3);}
      if(z&&!z.dead&&!G.S.xmas){const s=z.grow*F.b.size*(z.dying>0?Math.max(.05,z.dying/.35):1),mm=M.mul(M.tr(z.x,z.y,z.z),M.ry(z.yaw)),c=F.b.col;
        dyn.box(mm,-.29*s,2.02*s,-.29*s,.29*s,2.12*s,.29*s,c);
        for(const q of[[-.29,-.29],[.17,-.29],[-.29,.17],[.17,.17]])dyn.box(mm,q[0]*s,2.12*s,q[1]*s,(q[0]+.12)*s,2.3*s,(q[1]+.12)*s,c);}
    }
    for(const f of fx){const u=f.t/.5,r=STOMP.r*(.3+.7*u);dynT.box(null,f.x-r,.05,f.z-r,f.x+r,.12,f.z+r,lit([.8,.6,1]),.5*(1-u));}
    /* Treppe nach oben */
    if(F.done){const x=STAIRS.x,z=STAIRS.z;
      for(let i=0;i<4;i++)dyn.box(null,x-1,i*.25,z+.9-i*.5,x+1,(i+1)*.25,z+1.4-i*.5,[.62-i*.04,.6-i*.04,.66]);
      dyn.box(null,x-1.1,0,z-1.3,x-.9,3,z-.9,[.5,.48,.55]);dyn.box(null,x+.9,0,z-1.3,x+1.1,3,z-.9,[.5,.48,.55]);dyn.box(null,x-1.1,3,z-1.3,x+1.1,3.25,z-.9,lit(C.gold));
      dynT.box(null,x-.9,1,z-1.2,x+.9,3,z-1,lit(C.rune,.8+.2*Math.sin(t*3)),.45);
      for(let i=0;i<3;i++){const u=(t*.5+i/3)%1;dynT.box(null,x-.8,1+u*2,z-1.15,x+.8,1.1+u*2,z-1.05,lit([1,.9,.5]),.5*(1-u));}}
  });
  if(HOOK.mini)HOOK.mini.push((c,w)=>{
    try{
      if(G.S.world===idx){c.fillStyle='#b48cff';c.fillRect(w(EXIT.x)-1,w(EXIT.z)-1,3,3);if(R&&R.F&&R.F.done){c.fillStyle='#f4c430';c.fillRect(w(STAIRS.x)-2,w(STAIRS.z)-2,5,5);}}
      else if(hasGate(G.S.world)){c.fillStyle='#7d4fb5';c.fillRect(w(GATE.x0),w(GATE.z0),Math.max(2,w(2)),Math.max(2,w(2)));}
    }catch(e){}
  });

  /* ================= Anzeige ================= */
  G.css(
    '#twBar{position:absolute;top:62px;left:calc(min(300px,42vw) + 20px);right:calc(min(300px,42vw) + 20px);display:flex;justify-content:center;z-index:-1}'+
    '@media (max-width:940px){#twBar{left:218px}}'+
    '#twBar .plate{min-width:300px;max-width:100%;padding:5px 12px 6px;font-size:15px;border-left:5px solid #8f4fd8}'+
    '#twBar .t1{display:flex;align-items:center;gap:12px;white-space:nowrap}'+
    '#twBar .tn{font:700 18px var(--f-display);color:var(--gold)}'+
    '#twBar .tg{flex:1;white-space:normal;line-height:1.25}'+
    '#twBar .tq{pointer-events:auto;font:700 12px var(--f-body);padding:3px 8px;border-bottom-width:3px;background:var(--panel-2);color:var(--paper);border-bottom-color:#0b0f0c}'+
    '#twBar .tq.sure{background:#b9352f;color:#fff;border-bottom-color:#6e1b17}'+
    '#twBar .t2{display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin-top:4px}#twBar .t2:empty{display:none}'+
    '.twC{display:inline-block;width:18px;height:18px;border:2px solid #0b0f0c}.twC.ok{outline:2px solid #fff;outline-offset:-5px;opacity:.55}'+
    'body.touch #twBar{top:36px;left:252px;right:calc(min(230px,36vw) + 8px)}'+
    'body.touch #twBar .plate{min-width:0;padding:1px 6px 3px;font-size:11px;line-height:1.25;border-width:1px 1px 1px 4px}'+
    'body.touch #twBar .t1{gap:6px}body.touch #twBar .tn{font-size:12px}'+
    'body.touch #twBar .tq{font-size:10px;padding:2px 6px;border-bottom-width:2px}'+
    'body.touch #twBar .t2{margin-top:2px;gap:2px}body.touch .twC{width:11px;height:11px;border-width:1px}'+
    'body.tower-on #reset{display:none}'+
    '.twOv{position:fixed;inset:0;z-index:40;display:grid;place-items:center;padding:14px;background:rgba(10,14,11,.62);overflow:auto;touch-action:manipulation}'+
    '.twBox{background:var(--panel);border:3px solid #0b0f0c;box-shadow:inset 0 0 0 3px var(--panel-2),0 10px 0 rgba(0,0,0,.35);padding:18px 22px 20px;max-width:min(640px,100%);text-align:center;border-top:6px solid #8f4fd8}'+
    '.twBox h2{color:var(--gold);font-size:24px}'+
    '.twBox .ts{margin:6px 0 12px;color:var(--paper);line-height:1.35}'+
    '.twRw{background:var(--panel-2);border-left:5px solid var(--gold);padding:7px 12px;margin:0 0 6px;font-size:16px;text-align:left}'+
    '.twNote{color:var(--muted);font-size:14px;margin:6px 0 10px}'+
    '.twBtns{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:12px}'+
    '.twBtns button{font:700 15px var(--f-body);padding:8px 14px}.twBtns button.alt{background:var(--panel-2);color:var(--paper)}'+
    'body.touch .twBox{padding:8px 12px 10px}body.touch .twBox h2{font-size:17px}body.touch .twBox .ts{font-size:12px;margin:2px 0 6px}'+
    'body.touch .twRw{font-size:12px;padding:3px 8px;margin-bottom:3px}body.touch .twNote{font-size:11px;margin:3px 0 5px}'+
    'body.touch .twBtns{gap:5px;margin-top:6px}body.touch .twBtns button{font-size:13px;padding:6px 10px}');
  const barEl=G.hud('<div id="twBar" hidden><div class="plate"><div class="t1"><b class="tn"></b><span class="tg"></span><button type="button" class="tq">Verlassen</button></div><div class="t2"></div></div></div>');
  const elN=barEl.querySelector('.tn'),elG=barEl.querySelector('.tg'),elQ=barEl.querySelector('.tq'),el2=barEl.querySelector('.t2');
  let barSig='',barTop=0;
  function goal(){
    if(!R||!R.F)return '';
    const F=R.F;
    if(F.done)return R.n>=TOP?'Geschafft! Die Treppe führt nach draußen.':'Geschafft! Nimm die Treppe nach oben.';
    if(F.kind==='fight')return 'Besiege alle Zombies. Welle '+Math.max(1,F.wave)+' von '+F.waves+', noch '+countTw('twW');
    if(F.kind==='seq')return 'Triff die Schalter in dieser Reihenfolge ('+F.step+' von '+F.seq.length+'):';
    if(F.kind==='plates'){const n=F.pl.filter(p=>p.on).length;return 'Tritt auf alle Druckplatten: '+n+' von '+F.pl.length+(n?' · noch '+Math.max(0,F.sec)+' s':' · '+F.T+' s Zeit');}
    if(F.kind==='doors')return 'Finde den echten Ausgang. '+F.clue;
    if(F.kind==='boss')return F.z&&alive(F.z)?'Besiege '+F.b.name+', '+F.b.title+'!':'Gleich kommt '+F.b.name+'!';
    return '';
  }
  function bar(){
    if(!on()){if(barSig!=='-'){barSig='-';barEl.hidden=true;document.body.classList.remove('tower-on');}return;}
    const g=goal(),q=quitT>0,F=R.F,extra=F.kind==='seq'&&!F.done?F.seq.map((c,i)=>i+':'+c).join(','):'';
    const s=R.n+'|'+g+'|'+q+'|'+extra+'|'+F.step;
    if(s!==barSig){
      if(barSig==='-'||barSig===''){barEl.hidden=false;document.body.classList.add('tower-on');}
      barSig=s;
      elN.textContent=(G.touch?'St. ':'Stockwerk ')+R.n+'/'+TOP;elG.textContent=g;
      elQ.textContent=q?'Wirklich?':'Verlassen';elQ.className=q?'tq sure':'tq';
      el2.innerHTML=F.kind==='seq'&&!F.done?F.seq.map((c,i)=>'<span class="twC'+(i<F.step?' ok':'')+'" title="'+CNAME[c]+'" style="background:'+CHEX[c]+'"></span>').join(''):'';
    }
    let top=0;const pl=G.$('evPlate'),to=G.touch?G.$('toast'):null;
    if(pl&&!pl.hidden&&pl.style.visibility!=='hidden'){const r=pl.getBoundingClientRect();if(r.height>1)top=r.bottom+4;}
    if(to&&!to.hidden)top=Math.max(top,to.getBoundingClientRect().bottom+4);
    top=Math.round(top);if(top!==barTop){barTop=top;barEl.style.top=top?top+'px':'';}
  }
  elQ.addEventListener('click',e=>{e.stopPropagation();askLeave();bar();});
  elQ.addEventListener('mousedown',e=>e.stopPropagation());
  elQ.addEventListener('touchstart',e=>e.stopPropagation(),{passive:true});
  HOOK.hud.push(st=>{bar();if(on()&&R.F&&R.F.kind==='plates'&&!R.F.done&&R.F.pl.some(p=>p.on))st.push('Druckplatten: noch '+Math.max(0,R.F.sec)+' s');});

  /* ---------- Fenster (Tor-Auswahl und Belohnung) ---------- */
  const ov=(()=>{const e=document.createElement('div');e.innerHTML='<div id="twOv" class="twOv" hidden><div class="twBox"><h2></h2><p class="ts"></p><div class="tr"></div><div class="twBtns"></div></div></div>';const n=e.firstElementChild;document.body.appendChild(n);return n;})();
  let btns=[],openAt=0;
  function showBox(title,sub,html,list,kind){
    if(modal||G.state!=='play'){later.push([.4,()=>showBox(title,sub,html,list,kind)]);return false;}
    ov.querySelector('h2').textContent=title;ov.querySelector('.ts').textContent=sub;ov.querySelector('.tr').innerHTML=html||'';
    btns=list;ov.querySelector('.twBtns').innerHTML=list.map((b,i)=>'<button type="button" data-i="'+i+'"'+(b.alt?' class="alt"':'')+'>'+G.esc(b.t)+'</button>').join('');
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

  function openGate(){
    if(!hasGate(G.S.world)||R)return false;
    const why=canEnter();if(why){if(why!=='x'){G.toast(why);G.SND.no();}return false;}
    const dd=peek(),best=Math.min(TOP,dd.best||0),list=cps();
    const rows='<div class="twRw">50 Stockwerke: Kämpfe, Rätsel und alle 10 Stockwerke ein Wächter.</div>'+
      '<div class="twRw">Belohnung beim ersten Mal auf jedem Stockwerk. Alle 10 Stockwerke gibt es Münzen, Steine'+(G.shared.pass?', Pass-Punkte':'')+(G.shared.legend?' und ein legendäres Teil':'')+'.</div>'+
      '<div class="twRw">Im Turm heilst du dich nur mit Essen. Nimm genug mit! Fällst du, verlierst du nichts.</div>'+
      '<div class="twNote">'+(best?'Dein höchstes Stockwerk: '+best+(best>=TOP?' (alle geschafft!)':''):'Du warst noch nie im Turm.')+' Wähle, wo du startest:</div>';
    const b=list.slice().reverse().map((c,i)=>({t:'Stockwerk '+c,alt:i>0,fn:()=>{closeBox();enter(c);}}));
    if(dd.coinsOwed>0)b.push({t:'Münzen abholen ('+fmt(dd.coinsOwed)+')',alt:true,fn:()=>{closeBox();collect();}});
    b.push({t:'Abbrechen',alt:true,fn:closeBox});
    return showBox('Turm der Prüfungen','Klettere Stockwerk für Stockwerk nach oben.',rows,b,'gate');
  }

  /* ---------- Reiter „Modi“: kurze Zeile mit dem Rekord ---------- */
  G.tabExt('modes',()=>{const b=peek().best||0;if(!b&&G.S.level<LV)return '';
    return G.grp('Turm der Prüfungen')+G.row(b>=TOP,G.swt('#8f4fd8'),'Höchstes Stockwerk: '+b+' von '+TOP,b?'Nächster Start bei Stockwerk '+cps().slice(-1)[0]+'. Der Turm steht im Lager.':'Der Turm steht im Lager neben dem Arena-Tor.','');});

  /* ================= Erfolge ================= */
  if(G.achDef)for(const a of ACH)G.achDef(a[1],a[2],a[3],()=>(peek().best||0)>=a[0],a[4]);

  /* ================= Schalter für Tests und andere Mods ================= */
  Object.assign(api,{
    idx,LV,TOP,KIND,BOSSES,ROOM,GATE,STAIRS,EXIT,SW,PL,DOORX,
    VALUES:{LV,TOP,CP,XPF,SEQ_PEN,SEQ_LOCK,PLATE_R,DOOR_PEN,HEAL_DONE,STOMP,XP_BOSS,R10,R_XP,MP},
    HITS,DMGF,WAVES,WAVE_N,SEQ_LEN,PLATES,PLATE_T,R_COIN,kindOf,cps,baseDmg,
    open(){return openGate();},collect(){return collect();},enter(n){return enter(n);},leave(){return leave(false);},quit(){return askLeave();},
    climb(){return climb();},solve(){if(!on())return false;complete();return true;},go(n){if(!on())return false;setupFloor(n);return true;},
    press(j){return press(j);},door(i){return door(i);},closeBox(){return closeBox();},
    killAll(){for(const z of G.zombies)if(z.tw&&alive(z))G.hurtZombie(z,z.hp+1,true);},
    goal(){try{if(on())return{txt:goal()};}catch(e){}return null;}
  });
  Object.defineProperties(api,{
    active:{get:on},run:{get:()=>R},floor:{get:()=>R?R.n:0},F:{get:()=>R?R.F:null},
    best:{get:()=>peek().best||0},modal:{get:()=>modal},data:{get:()=>D()},synced:{get:()=>!!(R&&R.synced)},
    gateIt:{get:()=>IT_GATE},exitIt:{get:()=>IT_EXIT},upIt:{get:()=>IT_UP},doorIts:{get:()=>IT_DOOR},swIts:{get:()=>IT_SW}
  });
  G.shared.tower=api;
});
