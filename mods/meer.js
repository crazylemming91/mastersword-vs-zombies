/* Mod „meer“ (6.12., Wunsch des Erfinders): Meerestiere und Meereswaffen für die Unterwasserwelt (mods/underwater.js).
   - Unter Wasser gibt es keine Schafe und Kühe mehr (mods/pets.js lässt die Unterwasser-Welten aus). Stattdessen leben dort
     sechs Meerestiere: Krabbe, Seepferdchen, Qualle, Tintenfisch, Schildkröte und Kugelfisch. Jedes gibt ein eigenes Material.
     Sie schwimmen oder krabbeln, manche wehren sich (Zwicken, Nesseln, Tinte, Stacheln). Nach dem Einsammeln kommen sie wieder.
   - Aus dem Material baut man an der Werkbank (Rezeptbuch aus mods/mining.js und mods/handwerk.js, Gruppe „Meeres-Schmiede“)
     fünf Meereswaffen und zwei Ausrüstungsteile. Unter Wasser steht dafür im Lager eine Korallen-Werkbank.
   - Die Meereswaffe liegt nur unter Wasser in der Leiste (ein Platz, Werkzeug „meerwaffe“). Welche es ist, wählt man im Inventar
     unter „Verstärken“ (Abschnitt Meereswaffen).
   - Mehr farmen, um weiterzukommen: Die Tore zu U2 bis U6 im versunkenen Berzom brauchen außer dem Boss auch eine Meereswaffe
     (oder den Schildkröten-Panzer). Wer ein Tor schon offen hatte (alter Spielstand), behält es.
   - Mehrspieler: Die Tiere gibt es bei jedem Spieler einzeln (wie Schafe). Treffer auf Zombies laufen über G.hurtZombie,
     also rechnet weiter der Gastgeber.
   Alle Zahlen, Namen und Texte sind Vorschläge. Für Tests und andere Mods: G.shared.meer (ganz unten). */
MVZ.mod('meer',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const hyp=Math.hypot,TAU=Math.PI*2,err=e=>console.error('Mod-Fehler',e);
  const rnd=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>v<a?a:v>b?b:v;
  const U=()=>G.shared.underwater;
  const MN=()=>G.shared.mining;

  /* ================= Material (Vorschlag) ================= */
  const MATS={
    krabbenpanzer:{name:'Krabbenpanzer',col:'#e0673a',t:'Von Krabben unter Wasser. Für Meereswaffen an der Werkbank.'},
    glitzerschuppe:{name:'Glitzerschuppe',col:'#ffcf5a',t:'Von Seepferdchen unter Wasser. Für Meereswaffen an der Werkbank.'},
    glibber:{name:'Glibber',col:'#d99cff',t:'Von Quallen unter Wasser. Für Meereswaffen an der Werkbank.'},
    tinte:{name:'Tinte',col:'#4a3a6a',t:'Von Tintenfischen unter Wasser. Für Meereswaffen an der Werkbank.'},
    schildpatt:{name:'Schildpatt',col:'#7aa84a',t:'Von Schildkröten unter Wasser. Für Meereswaffen an der Werkbank.'},
    kstachel:{name:'Kugelfisch-Stachel',col:'#e8dc9a',t:'Von Kugelfischen unter Wasser. Für Meereswaffen an der Werkbank.'}};
  for(const id in MATS)try{G.matDef(id,MATS[id].name,MATS[id].col,MATS[id].t);}catch(e){err(e);}

  /* ================= Meerestiere (Vorschlag) =================
     hits: so viele Schläge braucht man (egal wie stark das Schwert ist), give: Material pro Tier [min,max],
     sp: Tempo, fly: Schwimmhöhe [von,bis] (fehlt = krabbelt am Boden), back: Sekunden, bis ein neues Tier kommt. */
  const LUCK=.15;          // Chance auf 1 Stück extra
  const BACK=70;           // Sekunden, bis ein eingesammeltes Tier wieder da ist
  const KINDS={
    krabbe:{pl:'Krabben',ein:'eine Krabbe',name:'Krabbe',mat:'krabbenpanzer',hits:3,give:[1,2],sp:1.1,r:.55,
      tip:'Eine Krabbe! Schlag sie 3-mal, dann gibt sie Krabbenpanzer. Vorsicht: Wenn sie wütend ist, zwickt sie dich.'},
    seepferd:{pl:'Seepferdchen',ein:'ein Seepferdchen',name:'Seepferdchen',mat:'glitzerschuppe',hits:1,give:[1,2],sp:.9,flee:3.4,r:.35,fly:[.8,2.1],
      tip:'Ein Seepferdchen! Es ist scheu und schwimmt weg. Schwimm hinterher und tipp es mit dem Schwert an. Es gibt Glitzerschuppen.'},
    qualle:{pl:'Quallen',ein:'eine Qualle',name:'Qualle',mat:'glibber',hits:2,give:[1,2],sp:.5,r:.5,fly:[1,2.4],
      tip:'Eine Qualle! Schlag sie 2-mal, dann gibt sie Glibber. Nicht berühren, sie nesselt!'},
    tinte:{pl:'Tintenfische',ein:'ein Tintenfisch',name:'Tintenfisch',mat:'tinte',hits:2,give:[1,2],sp:1,r:.5,fly:[.6,1.8],
      tip:'Ein Tintenfisch! Schlag ihn 2-mal, dann gibt er Tinte. Er spritzt dir aber Tinte ins Gesicht.'},
    schildi:{pl:'Schildkröten',ein:'eine Schildkröte',name:'Schildkröte',mat:'schildpatt',hits:4,give:[1,2],sp:.6,r:.7,fly:[.4,1.4],
      tip:'Eine Schildkröte! Sie gibt Schildpatt. Nach jedem Schlag versteckt sie sich im Panzer. Warte kurz, dann schlag wieder.'},
    kugel:{pl:'Kugelfische',ein:'ein Kugelfisch',name:'Kugelfisch',mat:'kstachel',hits:2,give:[1,2],sp:.8,r:.45,fly:[.5,1.8],
      tip:'Ein Kugelfisch! Er gibt Stacheln. Bläst er sich auf, nicht schlagen! Warte, bis er wieder klein ist.'}};
  const KORDER=['krabbe','seepferd','qualle','tinte','schildi','kugel'];
  /* Wie viele Tiere pro Welt: Index 0 ist das versunkene Berzom (Hub), 1 bis 6 sind U1 bis U6 (Vorschlag) */
  const PER=[{seepferd:2},
    {krabbe:4,seepferd:3},
    {qualle:4,seepferd:3,krabbe:1},
    {tinte:4,krabbe:3},
    {schildi:3,qualle:3,tinte:1},
    {kugel:4,schildi:2,tinte:2},
    {kugel:3,qualle:3,tinte:2,schildi:1}];
  const DEF_={pinch:.025,sting:.03,stingTouch:.02,spike:.03,ink:2.2};   // Anteil deines Lebens beim Zwicken, Nesseln, Stacheln; Tinte: Sekunden Nebel

  /* ================= Meereswaffen und Ausrüstung (Vorschlag) =================
     mul: Schaden = dein Schwert-Schaden mal mul, cd: Sekunden zwischen zwei Schlägen, n: so viele Ziele auf einmal,
     gate: dieses Tor im versunkenen Berzom braucht das Teil. */
  const WEAP=[
    {id:'saebel',name:'Scheren-Säbel',kind:'melee',mul:1.3,reach:3.4,n:3,cd:.38,crab:true,gate:2,col:'#e0673a',
      cost:{krabbenpanzer:30,glitzerschuppe:15,perle:5},where:'Krabben und Seepferdchen leben in U1.',
      txt:'Nahkampf · Schaden ×1,3 · Krabben-Scheren blocken ihn nicht'},
    {id:'stab',name:'Quallen-Stab',kind:'melee',mul:1.1,reach:3.8,n:5,cd:.5,stun:.8,gate:3,col:'#c58cff',
      cost:{glibber:30,glitzerschuppe:12,perle:10},where:'Quallen und Seepferdchen leben in U2.',
      txt:'Nahkampf · Schaden ×1,1 · trifft bis zu 5 Zombies und lähmt sie kurz'},
    {id:'schleuder',name:'Tinten-Schleuder',kind:'ink',mul:1.4,range:18,cd:.7,splash:2.2,splashK:.5,gate:4,col:'#5a4a8a',
      cost:{tinte:30,krabbenpanzer:15,perle:12},where:'Tintenfische und Krabben leben in U3.',
      txt:'Fernkampf · Tintenkugel mit Schaden ×1,4 · spritzt auch auf Zombies daneben'},
    {id:'werfer',name:'Stachel-Werfer',kind:'spike',mul:.45,shots:5,spread:.42,range:16,cd:.8,gate:6,col:'#d8c66a',
      cost:{kstachel:30,tinte:12,schildpatt:8,perle:18},where:'Kugelfische leben in U5, Tintenfische und Schildkröten auch.',
      txt:'Fernkampf · 5 Stacheln im Fächer, jeder Schaden ×0,45'},
    {id:'dreizack',name:'Perlen-Dreizack',kind:'melee',mul:1.8,reach:4.2,n:3,cd:.42,wave:3,waveR:4.5,waveK:.8,gate:0,col:'#f3eefa',
      cost:{kstachel:20,glibber:20,schildpatt:15,krabbenpanzer:15,perle:40},where:'Kugelfische und Quallen leben in U6, dazu brauchst du alles andere.',
      txt:'Stärkste Meereswaffe · Schaden ×1,8 · jeder 3. Stoß macht eine Perlen-Welle'}];
  const GEAR=[
    {id:'panzer',name:'Schildkröten-Panzer',gate:5,col:'#7aa84a',red:.15,cost:{schildpatt:28,glibber:12,perle:15},
      where:'Schildkröten und Quallen leben in U4.',txt:'Rüstung: 15 % weniger Schaden unter Wasser'},
    {id:'beutel',name:'Luftblasen-Beutel',gate:0,col:'#9fe0ff',air:40,cost:{glibber:15,glitzerschuppe:10,perle:8},
      where:'Quallen und Seepferdchen leben in U2.',txt:'40 Sekunden mehr Luft'}];
  const ALL=WEAP.concat(GEAR),BYID={};for(const w of ALL)BYID[w.id]=w;
  /* Artikel für die Texte: die Tinten-Schleuder ist weiblich, alles andere männlich */
  for(const w of ALL){const f=w.id==='schleuder';w.den=f?'die':'den';w.einen=f?'eine':'einen';w.er=f?'sie':'er';w.ihn=f?'sie':'ihn';}
  const GATE={};for(const w of ALL)if(w.gate)GATE[w.gate]=w.id;
  const BENCH={x:4.6,z:67,r:2.8};      // Korallen-Werkbank im Lager unter Wasser (dort, wo oben die Werkbank steht)

  /* ================= Daten ================= */
  const mkDef=()=>({own:{},sel:'',free:null,seen:{},got:{},made:0,intro:false,wtip:{},opened:{}});
  let dc=null;
  function D(){const m=G.S&&G.S.mods;if(dc&&m&&m.meer===dc)return dc;dc=G.data('meer',mkDef());
    for(const k of['own','seen','got','wtip','opened'])if(!dc[k]||typeof dc[k]!=='object'||Array.isArray(dc[k]))dc[k]={};
    if(typeof dc.sel!=='string'||!BYID[dc.sel])dc.sel='';return dc;}
  const uwD=()=>{try{const u=U();return u&&u.data?u.data():null;}catch(e){return null;}};
  /* Alte Spielstände: Tore, die schon offen waren (Boss davor besiegt), bleiben offen. Einmal beim ersten Laden gemerkt. */
  function migrate(){const d=D();if(Array.isArray(d.free))return;const ud=uwD();d.free=[0,0,0,0,0,0,0];
    if(ud&&Array.isArray(ud.boss))for(let n=2;n<=6;n++)if(ud.boss[n-2]>0)d.free[n]=1;}
  const owns=id=>!!D().own[id];
  const weapon=()=>{const d=D();return d.sel&&owns(d.sel)&&BYID[d.sel].kind?BYID[d.sel]:null;};

  /* ================= Wo sind wir? ================= */
  const uwOf=()=>{const W=G.W;return W&&W.uw&&W.uw<=7?W.uw:0;};       // 1 Hub, 2..7 = U1..U6 (8 ist Masmia)
  const wet=()=>{const W=G.W;return !!(W&&(W.uw||W.abyss));};          // alle Welten unter Wasser (auch Masmia und Abgrund)
  const under=()=>wet()&&!G.inLager(P.x,P.z)&&G.state!=='menu';
  const canHurt=()=>G.state==='play'&&P.inv<=0&&P.protect<=0&&!G.inLager(P.x,P.z);

  /* ================= Sperre der Tore (Fortschritt) ================= */
  function needSea(n){
    const id=GATE[n];if(!id)return null;const d=D();migrate();
    if(owns(id)||(d.free&&d.free[n]))return null;
    const ud=uwD();if(ud&&ud.visit&&ud.visit[n-1])return null;      // war schon drin: bleibt offen
    return BYID[id];
  }
  function lockOf(n){
    const w=needSea(n);if(!w)return null;
    return{short:w.name+' fehlt',txt:'Das Tor zu U'+n+' bleibt zu. Der Tor-Wächter will '+w.einen+' '+w.name+' sehen. Bau '+w.ihn+' an der Korallen-Werkbank im Lager. '+w.where,
      goal:'Bau '+w.den+' '+w.name+' an der Korallen-Werkbank im Lager.',x:BENCH.x+1.5,z:BENCH.z};
  }
  let lockAdded=false;
  function hookUnderwater(){
    if(lockAdded)return;const u=U();if(!u)return;
    if(u.addLock){u.addLock(lockOf);lockAdded=true;}
    if(u.addAir)u.addAir(()=>owns('beutel')?GEAR[1].air:0);
  }
  hookUnderwater();
  /* Aufgabe: das nächste Teil, das ein Tor braucht */
  function task(){
    for(let n=2;n<=6;n++){const w=needSea(n);if(w)return{n,w};}
    return null;
  }
  const missing=w=>{const out=[];for(const id in w.cost){const h=have(id),nd=w.cost[id];if(h<nd)out.push([id,h,nd]);}return out;};
  const have=id=>G.matCount(id);
  const matName=id=>MATS[id]?MATS[id].name:G.matName(id);

  /* ================= Tiere ================= */
  const animals=[];
  let spawnT=0;
  function tileOk(map,tx,tz){for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){const r=map[tz+dz];if(!r||r[tx+dx]!=='G')return false;}return true;}
  const tmp={x:0,z:0,y:0};
  function freeAt(x,z,r){tmp.x=x;tmp.z=z;tmp.y=0;G.collide(tmp,r,true);return hyp(tmp.x-x,tmp.z-z)<.02;}
  function spots(){
    const W=G.W,map=W&&W.map;if(!map)return[];const TL=G.TILE,u=uwOf(),out=[];
    const f=W.uwf||{};const ax=u>=2&&f.arena?f.arena-6:1e9;
    for(let tz=1;tz<map.length-1;tz++)for(let tx=2;tx<map[0].length-2;tx++){
      const x=tx*TL+2,z=tz*TL+2;
      if(x<30||x>ax||G.inLager(x,z))continue;
      if(u===1&&(z>60||x>176))continue;                               // Hub: nicht vor die Tore
      if(!tileOk(map,tx,tz))continue;
      out.push([x,z]);}
    return out;
  }
  function placeOne(a,list,first){
    for(let k=0;k<60;k++){
      const s=list[Math.floor(Math.random()*list.length)];if(!s)return false;
      const x=s[0]+rnd(-1.5,1.5),z=s[1]+rnd(-1.5,1.5);
      if(G.inLager(x,z)||hyp(x-P.x,z-P.z)<(first?6:14))continue;
      let bad=false;for(const sp of G.spawners)if(hyp(sp.x-x,sp.z-z)<4){bad=true;break;}
      if(!bad)for(const b of animals)if(b!==a&&!b.gone&&hyp(b.x-x,b.z-z)<4){bad=true;break;}
      if(bad||!freeAt(x,z,.7))continue;
      const K=KINDS[a.k];a.x=x;a.z=z;a.hp=K.hits;a.gone=false;a.back=0;a.dying=0;a.flash=0;a.mad=0;a.hide=0;a.puff=0;a.puffCd=0;a.flee=0;a.dart=0;
      a.h=K.fly?rnd(K.fly[0],K.fly[1]):0;a.y=a.h;a.yaw=rnd(0,TAU);a.go=false;a.t=rnd(1,4);a.ph=rnd(0,6);a.sting=0;a.pinchCd=0;a.tired=0;a.fx=0;a.fz=0;
      return true;
    }
    return false;
  }
  function spawnAll(){
    animals.length=0;const u=uwOf();if(!u)return;
    const per=PER[u-1];if(!per)return;const list=spots();if(!list.length)return;
    for(const k of KORDER){const n=per[k]|0;for(let i=0;i<n;i++){const a={k,x:-99,z:-99,y:0,walk:0,moving:false};if(placeOne(a,list,true))animals.push(a);}}
    spawnT=0;
  }
  function okMove(x,z){return G.tileAt(x,z)==='G'&&!G.inLager(x,z);}
  function step(a,ux,uz,sp,dt){
    const st=sp*dt,nx=a.x+ux*st,nz=a.z+uz*st;
    if(!okMove(nx,nz)||!okMove(nx+ux*.9,nz+uz*.9))return false;
    const ox=a.x,oz=a.z;a.x=nx;a.z=nz;G.collide(a,KINDS[a.k].r,true);
    if(!okMove(a.x,a.z)){a.x=ox;a.z=oz;return false;}
    const mv=hyp(a.x-ox,a.z-oz);a.walk+=mv*7;a.moving=true;
    if(a.k!=='krabbe'){let d=Math.atan2(ux,uz)-a.yaw;while(d>Math.PI)d-=TAU;while(d<-Math.PI)d+=TAU;a.yaw+=clamp(d,-4*dt,4*dt);}
    return mv>st*.3;
  }
  function hurtP(frac,a,txt){
    if(!canHurt())return false;
    const r=G.damagePlayer(G.maxHp()*frac*(MOD.zDmg||1),false,{x:a.x,z:a.z,meer:true});
    if(r!==0){G.floatText(P.x,P.y+2.2,P.z,txt,'dmg');return true;}return false;
  }
  let fogT=0;
  function tick(a,dt){
    const K=KINDS[a.k];
    if(a.gone){a.back-=dt;if(a.back<=0){const list=spots();if(!placeOne(a,list,false))a.back=5;else G.puff(a.x,a.y+.5,a.z,[.85,.95,1],6);}return;}
    if(a.dying>0){a.dying-=dt;if(a.dying<=0){a.gone=true;a.back=BACK;}return;}
    if(a.flash>0)a.flash-=dt;if(a.hide>0)a.hide-=dt;if(a.mad>0)a.mad-=dt;if(a.pinchCd>0)a.pinchCd-=dt;if(a.puffCd>0)a.puffCd-=dt;if(a.sting>0)a.sting-=dt;
    a.ph+=dt;a.moving=false;
    const dx=a.x-P.x,dz=a.z-P.z,pd=hyp(dx,dz);
    /* eigene Art */
    if(a.k==='seepferd'&&pd<K.flee&&a.flee<=0&&a.tired<=0){a.flee=2.4;a.tired=4.5;}
    if(a.tired>0)a.tired-=dt;else a.tired=0;
    if(a.k==='kugel'){if(a.puff>0)a.puff-=dt;else if(pd<2.6&&a.puffCd<=0&&a.hide<=0){a.puff=2.6;a.puffCd=6;G.beep(300,.25,'sine',.04,500);G.floatText(a.x,a.y+1.4,a.z,'Puff!','hs');}}
    if(a.k==='krabbe'&&a.mad>0&&pd<1.6&&a.pinchCd<=0&&Math.abs(P.y-a.y)<1.5){a.pinchCd=1.2;G.beep(1500,.05,'square',.03,-800);hurtP(DEF_.pinch,a,'Zwick!');}
    if(a.k==='qualle'&&pd<1.1&&Math.abs(P.y+1-(a.y+.6))<1.3&&a.sting<=0){a.sting=1.2;hurtP(DEF_.stingTouch,a,'Autsch, Nesseln!');}
    if(a.k==='kugel'&&a.puff>0&&pd<1.3&&a.sting<=0&&Math.abs(P.y+1-(a.y+.5))<1.4){a.sting=1.2;hurtP(DEF_.spike,a,'Autsch, Stacheln!');}
    /* bewegen */
    const sp=K.sp*(a.hide>0?0:1)*(a.k==='kugel'&&a.puff>0?.3:1);
    if(a.dart>0){a.dart-=dt;if(!step(a,a.fx,a.fz,6,dt)){const t=a.fx;a.fx=-a.fz;a.fz=t;}}
    else if(a.flee>0){a.flee-=dt;const l=pd||1;if(!step(a,dx/l,dz/l,K.flee,dt)){a.flee=0;a.go=false;}}
    else if(a.k==='krabbe'&&a.mad>0&&pd>1.2&&pd<7){const l=pd||1;step(a,-dx/l,-dz/l,sp*1.3,dt);}
    else if(a.go&&sp>0){const ex=a.tx-a.x,ez=a.tz-a.z,d=hyp(ex,ez);
      if(d<.3||a.t<=0||!step(a,ex/d,ez/d,sp,dt)){a.go=false;a.t=rnd(1.5,5);}a.t-=dt;}
    else{a.t-=dt;if(a.t<=0&&sp>0){const an=rnd(0,TAU),r=rnd(2,6);a.tx=a.x+Math.sin(an)*r;a.tz=a.z+Math.cos(an)*r;a.go=true;a.t=rnd(4,8);}}
    if(a.k==='krabbe'&&a.moving){/* seitwärts krabbeln: schaut quer zur Laufrichtung */}
    /* Höhe */
    if(K.fly){const g=Math.max(0,G.groundAt(a.x,a.z));let ty=a.h+Math.sin(a.ph*(a.k==='qualle'?1.1:1.6))*.25;if(a.k==='qualle')ty+=.15*Math.sin(a.ph*3);a.y+=(g+ty-a.y)*Math.min(1,dt*2);}
    else a.y=Math.max(0,G.groundAt(a.x,a.z));
    /* dem Spieler aus dem Weg */
    if(pd<K.r+.45&&pd>1e-3&&Math.abs(P.y-a.y)<1.4){const k=K.r+.45-pd,nx=a.x+dx/pd*k,nz=a.z+dz/pd*k;if(okMove(nx,nz)){a.x=nx;a.z=nz;}}
  }
  function harvest(a){
    const K=KINDS[a.k],d=D();
    let n=K.give[0]+Math.floor(Math.random()*(K.give[1]-K.give[0]+1));const lucky=Math.random()<LUCK;if(lucky)n++;
    G.mat(K.mat,n);d.got[K.mat]=(d.got[K.mat]||0)+n;d.seen[a.k]=1;
    G.floatText(a.x,a.y+1.5,a.z,'+'+n+' '+MATS[K.mat].name+(lucky?' (Glück!)':''),'gain');
    G.puff(a.x,a.y+.5,a.z,G.hex(MATS[K.mat].col),14);G.SND.coin();
    a.dying=.3;a.flash=0;
    if(!d.seen['got_'+a.k]){d.seen['got_'+a.k]=1;G.toast(MATS[K.mat].name+'! Daraus baust du an der Werkbank Meereswaffen. Das Tier kommt bald wieder.');}
    checkReady();
  }
  /* Ein Schlag auf ein Tier. strong: zwei Treffer auf einmal (starke Meereswaffen) */
  function hitAnimal(a,strong){
    if(!a||a.gone||a.dying>0)return false;const K=KINDS[a.k];
    if(a.k==='schildi'&&a.hide>0){G.floatText(a.x,a.y+1.4,a.z,'Klonk!','hs');G.beep(900,.06,'square',.03,-300);hintOnce('schildi_hide','Die Schildkröte hat sich im Panzer versteckt. Warte kurz, bis der Kopf wieder rauskommt.');return true;}
    if(a.k==='kugel'&&a.puff>0){G.floatText(a.x,a.y+1.4,a.z,'Pieks!','dmg');if(a.sting<=0){a.sting=1;hurtP(DEF_.spike,a,'Autsch, Stacheln!');}
      hintOnce('kugel_puff','Aufgeblasen piekst der Kugelfisch. Warte, bis er wieder klein ist.');return true;}
    a.hp-=strong?2:1;a.flash=.18;G.SND.hit();G.puff(a.x,a.y+.6,a.z,[.9,.95,1],5);
    if(a.k==='krabbe')a.mad=5;
    if(a.k==='schildi')a.hide=1.6;
    if(a.k==='qualle'&&hyp(a.x-P.x,a.z-P.z)<2.2&&a.sting<=0){a.sting=1;hurtP(DEF_.sting,a,'Autsch, Nesseln!');}
    if(a.k==='tinte'){fogT=Math.max(fogT,DEF_.ink);G.puff(a.x,a.y+.8,a.z,[.08,.06,.12],26);G.noise(.4,.12,500);const dx=a.x-P.x,dz=a.z-P.z,l=hyp(dx,dz)||1;a.fx=dx/l;a.fz=dz/l;a.dart=.9;
      hintOnce('tinte_ink','Tinte! Du siehst kurz fast nichts. Gleich wird es wieder klar.');}
    if(a.k==='seepferd'){a.flee=0;}
    if(a.hp<=0)harvest(a);
    else{G.floatText(a.x,a.y+1.5,a.z,'noch '+a.hp+'-mal','hs');if(a.k!=='krabbe'&&a.k!=='schildi'){const dx=a.x-P.x,dz=a.z-P.z,l=hyp(dx,dz)||1;a.fx=dx/l;a.fz=dz/l;a.dart=Math.max(a.dart||0,.35);}}
    return true;
  }
  const hinted={};
  function hintOnce(k,t){const d=D();if(d.seen[k])return;d.seen[k]=1;G.toast(t);}
  function hintSoft(k,t){if(hinted[k]&&G.time<hinted[k])return;hinted[k]=G.time+15;G.toast(t);}
  /* nächstes Tier im Schlag-Kegel */
  function aimAnimal(reach){
    const fx=Math.sin(P.yaw),fz=-Math.cos(P.yaw);let best=null,bd=reach;
    for(const a of animals){if(a.gone||a.dying>0)continue;const dx=a.x-P.x,dz=a.z-P.z,d=hyp(dx,dz);
      if(d>bd+KINDS[a.k].r*.5||Math.abs(a.y-P.y)>2.6)continue;if(d>.7&&(dx*fx+dz*fz)/d<.5)continue;if(G.losBlocked(P.x,P.z,a.x,a.z))continue;bd=d;best=a;}
    return best;
  }
  HOOK.attack.push(()=>{if(!animals.length)return;const a=aimAnimal(3.3);if(a)hitAnimal(a,false);});

  /* ================= Meereswaffen: benutzen ================= */
  const shots=[];let swingN=0;
  function meleeHit(w){
    const fx=Math.sin(P.yaw),fz=-Math.cos(P.yaw),dmg=G.damage()*w.mul,c=[];
    for(const z of G.zombies){if(z.dying>0||z.dead)continue;const dx=z.x-P.x,dz=z.z-P.z,d=hyp(dx,dz),s=z.t&&z.t.size||1;
      if(d>w.reach+.3*s||Math.abs(z.y-P.y)>2.5*Math.max(1,s*.8))continue;if(d>.7&&(dx*fx+dz*fz)/d<.5)continue;if(G.losBlocked(P.x,P.z,z.x,z.z))continue;c.push([d,z]);}
    c.sort((a,b)=>a[0]-b[0]);let any=false;
    for(const e of c.slice(0,w.n)){const z=e[1];any=true;
      if(w.crab)z.open=Math.max(z.open||0,.05);                    // Krabben-Schild greift nicht
      G.hurtZombie(z,dmg,true,false);
      if(w.stun&&!(z.t&&(z.t.uwBoss||z.boss))&&(z.t.size||1)<1.8&&!(z.dying>0))z.frozen=Math.max(z.frozen||0,w.stun);}
    if(w.wave){swingN++;if(swingN%w.wave===0){wave(w);any=true;}}
    const a=aimAnimal(w.reach);if(a){hitAnimal(a,w.mul>=1.3);any=true;}
    if(any)G.SND.hit();
    return any;
  }
  const waves=[];
  function wave(w){waves.push({x:P.x,z:P.z,r:.4,max:w.waveR,t:0});G.beep(1046,.2,'sine',.05,600);G.beep(1568,.25,'triangle',.03,400);
    const dmg=G.damage()*w.waveK;for(const z of G.zombies){if(z.dying>0||z.dead)continue;if(hyp(z.x-P.x,z.z-P.z)<w.waveR+.3*((z.t&&z.t.size)||1)&&!G.losBlocked(P.x,P.z,z.x,z.z))G.hurtZombie(z,dmg,true,false);}}
  function shoot(w){
    const dmg=G.damage()*w.mul,y=P.y+1.25;
    if(w.kind==='ink'){const a=P.yaw;shots.push({x:P.x+Math.sin(a)*.6,y,z:P.z-Math.cos(a)*.6,vx:Math.sin(a)*15,vz:-Math.cos(a)*15,life:w.range/15,dmg,k:'ink',w});G.beep(260,.12,'sine',.05,-120);G.noise(.12,.08,900);}
    else{for(let i=0;i<w.shots;i++){const a=P.yaw+(i-(w.shots-1)/2)*(w.spread/(w.shots-1));shots.push({x:P.x+Math.sin(a)*.6,y,z:P.z-Math.cos(a)*.6,vx:Math.sin(a)*18,vz:-Math.cos(a)*18,life:w.range/18,dmg,k:'spike',w});}
      G.beep(1300,.06,'square',.025,-500);}
  }
  function useWeapon(){
    const w=weapon();if(!w)return;
    if(P.atkCd>0)return;
    if(G.useStam&&!G.useStam(w.kind==='melee'?3:4))return;
    P.atkCd=w.cd/(MOD.atkSpeed||1);P.swing=.0001;G.SND.swing();
    if(w.kind==='melee')meleeHit(w);else shoot(w);
  }
  function updShots(dt){
    for(let i=shots.length-1;i>=0;i--){const s=shots[i];s.life-=dt;const ox=s.x,oz=s.z;s.x+=s.vx*dt;s.z+=s.vz*dt;
      let dead=s.life<=0||G.tileAt(s.x,s.z)==='R'||G.losBlocked(ox,oz,s.x,s.z);
      if(!dead)for(const z of G.zombies){if(z.dying>0||z.dead)continue;const sz=(z.t&&z.t.size)||1;
        if(hyp(z.x-s.x,z.z-s.z)<.6+.35*sz&&s.y>z.y-.3&&s.y<z.y+2.3*sz){G.hurtZombie(z,s.dmg,true,false);dead=true;
          if(s.k==='ink'){G.puff(s.x,s.y,s.z,[.1,.08,.16],16);const w=s.w;for(const q of G.zombies)if(q!==z&&!(q.dying>0)&&!q.dead&&hyp(q.x-s.x,q.z-s.z)<w.splash)G.hurtZombie(q,s.dmg*w.splashK,true,false);}
          break;}}
      if(!dead)for(const a of animals){if(a.gone||a.dying>0)continue;if(hyp(a.x-s.x,a.z-s.z)<KINDS[a.k].r+.3&&Math.abs(a.y+.5-s.y)<1.5){hitAnimal(a,false);dead=true;break;}}
      if(dead){shots.splice(i,1);if(s.k==='spike')G.puff(s.x,s.y,s.z,[.9,.85,.5],3);}}
    for(let i=waves.length-1;i>=0;i--){const q=waves[i];q.t+=dt;q.r+=dt*14;if(q.r>q.max)waves.splice(i,1);}
  }

  /* Werkzeug für die Leiste: liegt nur unter Wasser dort */
  const ICONS={
    saebel:["......cc",".....ccc","....ccc.","...ccc..","h.ccc...",".hcc....",".gh.....","g..h...."],
    stab:  ["..pppp..",".pppppp.",".pkppkp.","..pppp..","...gg...","...gg...","...gg...","...gg..."],
    schleuder:["k.....k.","k.....k.",".k...k..","..kik...","...b....","...b....","...b....","...b...."],
    werfer:["y.y.y...",".yyy....","yyyyy...",".yyy....","y.yby...","...b....","...bb...","....b..."],
    dreizack:["w..w..w.","w..w..w.","wwwwwww.","...w....","...w....","...g....","...g....","...g...."]};
  const IPAL={saebel:{c:'#e0673a',h:'#3a3a3a',g:'#8a5a2c'},stab:{p:'#d99cff',k:'#ffffff',g:'#5a7a8a'},schleuder:{k:'#6b4526',i:'#4a3a6a',b:'#6b4526'},
    werfer:{y:'#e8dc9a',b:'#6b4526'},dreizack:{w:'#f3eefa',g:'#c9a14a'}};
  const icon=id=>G.sprite('meer-'+id,ICONS[id],IPAL[id]);
  const swDmg=()=>{try{return G.damage();}catch(e){return 0;}};
  G.toolDef('meerwaffe',{get name(){const w=weapon();return w?w.name:'Meereswaffe';},
    icon(){const w=weapon();return icon(w?w.id:'saebel');},
    use(){try{useWeapon();}catch(e){err(e);}},
    own(){return wet()&&!!weapon();},
    dmg(){const w=weapon();return w?Math.round(swDmg()*w.mul*(w.kind==='spike'?w.shots:1)):0;},
    hand(mesh,m,a){const w=weapon();if(!w)return;drawHand(mesh,m,w,a);}});
  function drawHand(mesh,m,w,a){
    const hx=G.hex,c=hx(w.col),wood=hx('#6b4526');
    if(w.id==='saebel'){mesh.box(m,-.03,-.06,-.03,.03,.14,.03,wood);mesh.box(m,-.12,.14,-.04,.12,.19,.04,hx('#b04a2a'));
      mesh.box(m,-.05,.19,-.016,.05,.8,.016,c);mesh.box(m,-.05,.8,-.016,.16,.92,.016,c);mesh.box(m,.08,.66,-.016,.16,.8,.016,hx('#f08a5a'));}
    else if(w.id==='stab'){mesh.box(m,-.025,-.06,-.025,.025,.86,.025,hx('#5a7a8a'));const p=1+.06*Math.sin(G.time*5);
      mesh.box(m,-.14*p,.86,-.14*p,.14*p,1.04,.14*p,hx('#d99cff'));for(const q of[-.09,0,.09])mesh.box(m,q-.015,.7,-.015,q+.015,.86,.015,hx('#f0c8ff'));}
    else if(w.id==='schleuder'){mesh.box(m,-.03,-.06,-.03,.03,.4,.03,wood);mesh.box(m,-.2,.4,-.03,.2,.46,.03,wood);mesh.box(m,-.2,.46,-.03,-.14,.7,.03,wood);mesh.box(m,.14,.46,-.03,.2,.7,.03,wood);
      mesh.box(m,-.14,.62,-.01,.14,.64,.01,hx('#2a2a2a'));mesh.box(m,-.06,.58,-.06,.06,.7,.06,hx('#4a3a6a'));}
    else if(w.id==='werfer'){mesh.box(m,-.06,-.06,-.06,.06,.3,.06,wood);mesh.box(m,-.13,.3,-.13,.13,.56,.13,hx('#c9b45a'));
      for(let i=0;i<5;i++){const x=-.1+i*.05;mesh.box(m,x-.012,.56,-.012,x+.012,.72,.012,c);}}
    else{mesh.box(m,-.025,-.06,-.025,.025,1.02,.025,hx('#c9a14a'));mesh.box(m,-.16,1.02,-.025,.16,1.07,.025,c);
      for(const x of[-.16,0,.16])mesh.box(m,x-.022,1.07,-.022,x+.022,1.3,.022,c);mesh.box(m,-.04,.98,-.04,.04,1.06,.04,hx('#ffffff'));}
    void a;
  }
  function syncTool(){
    if(wet()&&weapon()){if(G.S.hot.indexOf('meerwaffe')<0){if(!G.giveTool('meerwaffe'))hintSoft('slot','Deine Meereswaffe hat keinen Platz in der Leiste. Iss etwas auf, dann kommt sie hinein.');}}
    else if(G.S.hot.indexOf('meerwaffe')>=0)G.takeTool('meerwaffe');
    G.resetSig&&G.resetSig();
  }
  function select(id){
    const d=D();if(!owns(id)||!BYID[id].kind)return false;d.sel=id;syncTool();
    if(wet()){const i=G.S.hot.indexOf('meerwaffe');if(i>=0){G.S.sel=i;G.resetSig&&G.resetSig();}}
    return true;
  }

  /* ================= Rezepte an der Werkbank ================= */
  let readyTold='';
  function checkReady(){const t=task();if(!t)return;const m=missing(t.w);const key=t.w.id;
    if(!m.length&&readyTold!==key){readyTold=key;G.SND.quest&&G.SND.quest();G.toast('Du hast alles für '+t.w.den+' '+t.w.name+'! Bau '+t.w.ihn+' an der Korallen-Werkbank im Lager.');}}
  function made(w){
    const d=D();if(d.own[w.id])return'Den hast du schon.';
    d.own[w.id]=1;d.made=(d.made||0)+1;
    let msg=w.name+' gebaut!';
    if(w.kind){if(!weapon()||WEAP.indexOf(w)>WEAP.indexOf(weapon()))d.sel=w.id;syncTool();
      if(wet()){const i=G.S.hot.indexOf('meerwaffe');if(i>=0&&d.sel===w.id)G.S.sel=i;}
      msg+=wet()?' '+w.er[0].toUpperCase()+w.er.slice(1)+' liegt jetzt in deiner Leiste.':' Unter Wasser liegt '+w.er+' in deiner Leiste.';}
    else msg+=w.air?' Du hast jetzt '+w.air+' Sekunden mehr Luft.':' Unter Wasser bekommst du jetzt weniger Schaden.';
    if(w.gate){const ud=uwD();const bossOk=ud&&ud.boss&&ud.boss[w.gate-2]>0;
      later.push([2.2,()=>{G.banner(bossOk?'Tor zu U'+w.gate+' offen!':'Tor-Schlüssel!');
        G.toast(bossOk?'Das Tor zu U'+w.gate+' im versunkenen Berzom ist jetzt offen!':'Damit öffnet sich das Tor zu U'+w.gate+', sobald du den Boss in U'+(w.gate-1)+' besiegt hast.');}]);}
    try{G.shared.album&&G.shared.album.give('meer_'+w.id);}catch(e){}
    G.save();return msg;
  }
  const RECIPES=ALL.map(w=>({id:'meer_'+w.id,grp:'meer',col:w.col,meer:w,name:()=>w.name,hx:12,
    get txt(){return w.txt+(D().own[w.id]?' · gehört dir':'');},cost:w.cost,
    on:()=>{try{const u=U();return !!(u&&u.unlocked&&u.unlocked());}catch(e){return false;}},
    room:()=>D().own[w.id]?0:1,full:'Den hast du schon.',
    make(){return made(w);}}));
  (function addRecipes(){
    const mn=MN();if(!mn||!mn.RECIPES){console.error('Erweiterung meer: mods/mining.js fehlt, keine Rezepte.');return;}
    for(const r of RECIPES)mn.RECIPES.push(r);
    const g=mn.GROUPS;if(g&&!g.some(x=>x[0]==='meer')){const i=g.findIndex(x=>x[0]==='mehr');g.splice(i<0?g.length:i,0,['meer','Meeres-Schmiede: Waffen aus Meerestieren']);}
    for(const id in MATS){if(mn.MATNAME)mn.MATNAME[id]=MATS[id].name;if(mn.MATCOL)mn.MATCOL[id]=MATS[id].col;}
  })();
  /* Rezeptbuch (mods/handwerk.js): eigener Hinweis für geheime Meeres-Rezepte. handwerk lädt nach uns, darum erst beim Start. */
  let hintWrapped=false;
  function wrapHint(){
    if(hintWrapped)return;const mn=MN();if(!mn||!mn.WX)return;hintWrapped=true;const h0=mn.WX.hint;
    mn.WX.hint=r=>{if(r&&r.meer){for(const id in r.cost)if(MATS[id]&&!have(id)&&!(D().got[id]>0))return'Dafür brauchst du '+MATS[id].name+'. '+r.meer.where;
        if(r.cost.perle&&!have('perle'))return'Dafür brauchst du auch Perlen. Die gibt es in Muscheln, Schiffstruhen und von Wasser-Zombies.';
        return h0?h0(r):'';}return h0?h0(r):'';};
  }
  /* Korallen-Werkbank im Lager unter Wasser */
  const IT_BENCH={id:'meer-bench',x:BENCH.x+.4,z:BENCH.z,r:BENCH.r,txt:'Rechtsklick: Korallen-Werkbank benutzen',tt:'Antippen: Korallen-Werkbank benutzen',use(){openBench();}};
  function openBench(){const mn=MN();if(!mn||!mn.open){G.toast('Die Werkbank fehlt.');return false;}const ok=mn.open(true);
    if(ok)hintOnce('bench','Unten in der Werkbank steht die Meeres-Schmiede. Dort baust du Meereswaffen aus dem Material der Meerestiere.');return ok;}
  HOOK.interact.push(w=>{const W=G.WORLDS[w];return W&&W.uw&&W.uw<=7?[IT_BENCH]:[];});
  HOOK.stat.push((m,wm,world)=>{
    const W=G.WORLDS[world];if(!W||!W.uw||W.uw>7)return;
    try{const x=BENCH.x,z=BENCH.z,st=[.62,.6,.58],co=[1,.5,.55],co2=[1,.7,.35],sh=[.95,.88,.92];
      m.box(null,x-.9,0,z-.6,x+.9,.82,z+.6,st,1,G.T_STEIN);m.box(null,x-1,.82,z-.7,x+1,.95,z+.7,[.72,.7,.66],1,G.T_STEIN);
      m.box(null,x-.75,.95,z-.5,x-.55,1.45,z-.3,co);m.box(null,x-.85,1.2,z-.42,x-.45,1.3,z-.38,co);m.box(null,x+.5,.95,z+.25,x+.68,1.3,z+.43,co2);
      m.box(null,x-.1,.95,z-.2,x+.3,1.02,z+.2,sh);m.box(null,x-.05,1.02,z-.15,x+.25,1.06,z+.15,[1,.95,.98]);
      m.box(null,x+.3,.95,z-.55,x+.75,1.05,z-.25,[.5,.45,.4]);}catch(e){err(e);}
  });

  /* ================= Schaden abhalten (Schildkröten-Panzer) ================= */
  HOOK.incoming.push((d,raw)=>{if(raw||!owns('panzer')||!under())return;return d*(1-GEAR[0].red);});

  /* ================= Hauptschleife ================= */
  const later=[];
  let lastW=-1,taskSig='',taskTxt='';
  HOOK.world.push(i=>{try{shots.length=0;waves.length=0;fogT=0;spawnAll();lastW=i;syncTool();}catch(e){err(e);}});
  HOOK.start.push(()=>{try{dc=null;migrate();wrapHint();hookUnderwater();if(!animals.length)spawnAll();syncTool();}catch(e){err(e);}});
  HOOK.death.push(()=>{shots.length=0;waves.length=0;fogT=0;});
  HOOK.update.push(dt=>{
    for(let i=0;i<later.length;i++){const l=later[i];l[0]-=dt;if(l[0]<=0){later.splice(i--,1);try{l[1]();}catch(e){err(e);}}}
    if(G.state!=='play')return;
    if(fogT>0){fogT-=dt;const k=Math.min(1,fogT);MOD.fog[0]=Math.min(MOD.fog[0],1+3*(1-k));MOD.fog[1]=Math.min(MOD.fog[1],5+40*(1-k));for(let i=0;i<3;i++)MOD.sky[i]*=1-.7*k;}
    if(!animals.length&&!shots.length&&!waves.length)return;
    let r=dt,n=0;while(r>1e-6&&n++<20){const s=Math.min(.05,r);r-=s;for(const a of animals)tick(a,s);}
    updShots(dt);
    /* erster Blick auf ein Tier: kurz erklären */
    const d=D();
    for(const a of animals){if(a.gone||a.dying>0)continue;if(d.seen[a.k])continue;if(hyp(a.x-P.x,a.z-P.z)<9&&!G.inLager(P.x,P.z)){d.seen[a.k]=1;G.toast(KINDS[a.k].tip);break;}}
  });
  /* Einführung beim ersten Tauchen mit diesem Mod, und welche Tiere in einer Welt leben */
  HOOK.update.push(dt=>{
    if(G.state!=='play')return;const u=uwOf();if(!u)return;const d=D();
    if(!d.intro&&u>=1){d.intro=true;
      later.push([3,()=>G.toast('Neu im Meer: Meerestiere! Sie geben Material für Meereswaffen. Schlag sie mit dem Schwert.')],
        [7,()=>{const t=task();if(t)G.toast('Das Tor zu U'+t.n+' öffnet sich erst mit '+(t.w.id==='schleuder'?'einer':'einem')+' '+t.w.name+'. '+(t.w.id==='schleuder'?'Die':'Den')+' baust du an der Korallen-Werkbank im Lager.');}]);}
    const key='w'+u;if(u>=2&&!d.wtip[key]){d.wtip[key]=1;const per=PER[u-1],names=Object.keys(per).map(k=>per[k]>1?KINDS[k].pl:KINDS[k].ein);
      later.push([4.5,()=>G.toast('Hier leben '+names.join(', ').replace(/, ([^,]*)$/,' und $1')+'.')]);}
  });
  /* Statuszeile: der Meer-Auftrag */
  function taskLine(){
    const t=task();if(!t)return'';const m=missing(t.w);
    if(!m.length)return'Meer-Auftrag: Alles da! Bau den '+t.w.name+' an der Korallen-Werkbank im Lager';
    return'Meer-Auftrag: '+t.w.name+' für Tor U'+t.n+' · '+Object.keys(t.w.cost).map(id=>Math.min(have(id),t.w.cost[id])+'/'+t.w.cost[id]+' '+matName(id)).join(' · ');
  }
  /* Anzeige unter der Luft-Anzeige: der Meer-Auftrag (die Statuszeile ist oft ausgeblendet) */
  G.css('#meerTask{position:absolute;top:116px;left:calc(min(300px,42vw) + 20px);right:calc(min(300px,42vw) + 20px);display:flex;justify-content:center;pointer-events:none}'+
    '@media (max-width:940px){#meerTask{left:218px}}'+
    '#meerTask div{max-width:460px;padding:4px 10px 5px;background:rgba(8,26,44,.86);border:2px solid #12406a;color:#e8f6ff;font-size:13px;line-height:1.35;text-align:center}'+
    '#meerTask b{color:#ffcf6a;font-weight:700}#meerTask i{font-style:normal;white-space:nowrap;margin:0 3px;color:#ffb0a0}#meerTask i.ok{color:#8fe08f}#meerTask .rd{color:#8fe08f}'+
    'body.touch #meerTask{top:66px;left:296px;right:calc(min(230px,36vw) + 8px)}body.touch #meerTask div{max-width:300px;font-size:10px;padding:2px 6px 3px;line-height:1.3}');
  const taskEl=G.hud('<div id="meerTask" hidden><div></div></div>'),taskIn=taskEl.querySelector('div');
  function drawTask(){
    let html='';
    try{const u=uwOf(),t=u&&G.state!=='menu'?task():null,bossOn=(()=>{try{return !!U().boss;}catch(e){return false;}})();
      if(t&&!bossOn){const m=missing(t.w);
        html='<b>Meer-Auftrag:</b> '+t.w.name+' bauen, '+t.w.er+' öffnet das Tor zu U'+t.n+'<br>'+(m.length?Object.keys(t.w.cost).map(id=>{const h=have(id),n=t.w.cost[id];return'<i class="'+(h>=n?'ok':'')+'">'+matName(id)+' '+Math.min(h,n)+'/'+n+'</i>';}).join(''):
          '<span class="rd">Alles da! Bau '+t.w.ihn+' an der Korallen-Werkbank im Lager.</span>');}}catch(e){err(e);}
    if(html===taskSig)return;taskSig=html;taskEl.hidden=!html;if(html)taskIn.innerHTML=html;
  }
  HOOK.hud.push(st=>{
    try{drawTask();const u=uwOf();if(!u)return;
      for(const a of animals){if(a.gone||a.dying>0)continue;if(hyp(a.x-P.x,a.z-P.z)<4){const K=KINDS[a.k];
        st.push(K.name+(a.k==='schildi'&&a.hide>0?': versteckt sich':a.k==='kugel'&&a.puff>0?': aufgeblasen, warte!':': noch '+a.hp+'-mal schlagen'));break;}}
    }catch(e){err(e);}
  });

  /* ================= Zeichnen ================= */
  const C={crab:[.88,.38,.2],crab2:[.98,.55,.3],eye:[.05,.05,.07],wh:[.97,.97,.95],
    sea:[1,.78,.28],sea2:[.95,.55,.2],jel:[.95,.6,.95],jel2:[1,.8,1],ink:[.5,.32,.62],ink2:[.66,.45,.78],
    shell:[.36,.52,.24],shell2:[.5,.66,.3],skin:[.56,.7,.42],puf:[.92,.8,.38],puf2:[.98,.92,.6],spk:[1,1,.9]};
  const flashC=(c,a)=>a.flash>0?G.tint(c,[1,.3,.25],.6):c;
  function bar(mesh,a,y,camYaw){const K=KINDS[a.k];if(K.hits<2||a.hp>=K.hits)return;const m=M.mul(M.tr(a.x,y,a.z),M.ry(-camYaw)),w=.8,h=w/2,f=a.hp/K.hits;
    mesh.box(m,-h-.03,-.03,-.01,h+.03,.11,.01,[.05,.05,.05]);mesh.box(m,-h,0,-.02,-h+w*f,.08,.02,[.95,.3,.25]);}
  function drawCrab(mesh,a,lod){
    const s=a.dying>0?Math.max(.05,a.dying/.3):1,b=M.mul(M.tr(a.x,a.y,a.z),M.mul(M.ry(a.yaw),M.tr(0,0,0)));
    const c=flashC(C.crab,a),c2=flashC(C.crab2,a),k=s;
    mesh.box(b,-.42*k,.18*k,-.3*k,.42*k,.42*k,.3*k,c);mesh.box(b,-.32*k,.42*k,-.22*k,.32*k,.5*k,.22*k,c2);
    if(lod)return;
    const sw=a.moving?Math.sin(a.walk*2)*.08:0;
    for(const sd of[-1,1])for(let i=0;i<3;i++){const z=(-.18+i*.18)*k,o=(i%2?sw:-sw)*k;mesh.box(b,sd*.4*k,0,z-.04*k+o,sd*.62*k,.24*k,z+.04*k+o,c);}
    const snap=a.mad>0?Math.abs(Math.sin(G.time*10))*.08:0;
    for(const sd of[-1,1]){mesh.box(b,sd*.25*k-.08*k,.22*k,.3*k,sd*.25*k+.08*k,.34*k,.5*k,c);mesh.box(b,sd*.25*k-.13*k,.2*k,.5*k,sd*.25*k+.13*k,.42*k,.72*k,c2);
      mesh.box(b,sd*.25*k-.12*k,.31*k+snap,.68*k,sd*.25*k+.12*k,.36*k+snap,.78*k,c2);
      mesh.box(b,sd*.12*k-.025*k,.5*k,.12*k,sd*.12*k+.025*k,.7*k,.17*k,c);mesh.box(b,sd*.12*k-.05*k,.68*k,.1*k,sd*.12*k+.05*k,.78*k,.2*k,C.wh);mesh.box(b,sd*.12*k-.03*k,.7*k,.19*k,sd*.12*k+.03*k,.76*k,.21*k,C.eye);}
  }
  function drawSea(mesh,a,lod){
    const s=a.dying>0?Math.max(.05,a.dying/.3):1,b=M.mul(M.tr(a.x,a.y,a.z),M.ry(a.yaw)),c=flashC(C.sea,a),c2=flashC(C.sea2,a),k=s*1.1;
    mesh.box(b,-.12*k,.5*k,-.1*k,.12*k,.95*k,.14*k,c);                 // Bauch
    mesh.box(b,-.1*k,.95*k,-.02*k,.1*k,1.2*k,.2*k,c);                  // Hals
    mesh.box(b,-.1*k,1.12*k,.12*k,.1*k,1.3*k,.3*k,c);                  // Kopf
    if(lod)return;
    mesh.box(b,-.04*k,1.16*k,.3*k,.04*k,1.24*k,.5*k,c2);                // Schnauze
    mesh.box(b,-.08*k,1.3*k,.1*k,.08*k,1.42*k,.2*k,c2);                 // Krönchen
    for(const sd of[-1,1]){mesh.box(b,sd*.1*k-.02*k,1.2*k,.2*k,sd*.1*k+.02*k,1.26*k,.26*k,C.eye);}
    mesh.box(b,-.08*k,.3*k,-.12*k,.08*k,.5*k,.06*k,c);mesh.box(b,-.07*k,.15*k,-.16*k,.07*k,.3*k,-.02*k,c2);mesh.box(b,-.06*k,.08*k,-.06*k,.06*k,.18*k,.08*k,c2);   // Schwanz, eingerollt
    const fl=Math.sin(G.time*18)*.06;mesh.box(b,-.02*k,.65*k,-.2*k-fl,.02*k,.9*k,-.1*k,c2);   // Rückenflosse
    for(let i=0;i<3;i++)mesh.box(b,-.125*k,(.55+i*.13)*k,.02*k,.125*k,(.58+i*.13)*k,.15*k,c2);
  }
  function drawJelly(mesh,meshT,a,lod){
    const s=a.dying>0?Math.max(.05,a.dying/.3):1,p=1+.12*Math.sin(a.ph*3),x=a.x,y=a.y,z=a.z,c=flashC(C.jel,a),r=.45*s*p;
    meshT.box(null,x-r,y+.55*s,z-r,x+r,y+.95*s,z+r,c,.7);meshT.box(null,x-r*.7,y+.95*s,z-r*.7,x+r*.7,y+1.08*s,z+r*.7,c,.7);
    mesh.box(null,x-.14*s,y+.65*s,z-.14*s,x+.14*s,y+.85*s,z+.14*s,C.jel2);
    if(lod)return;
    for(let i=0;i<6;i++){const an=i/6*TAU,tx=x+Math.cos(an)*.28*s,tz=z+Math.sin(an)*.28*s,w=Math.sin(a.ph*4+i)*.06;
      meshT.box(null,tx-.025+w,y,tz-.025,tx+.025+w,y+.55*s,tz+.025,C.jel2,.65);}
  }
  function drawSquid(mesh,a,lod){
    const s=a.dying>0?Math.max(.05,a.dying/.3):1,b=M.mul(M.tr(a.x,a.y,a.z),M.mul(M.ry(a.yaw),M.rx(a.dart>0?1.1:.35))),c=flashC(C.ink,a),c2=flashC(C.ink2,a),k=s;
    mesh.box(b,-.22*k,.45*k,-.5*k,.22*k,.85*k,.15*k,c);mesh.box(b,-.16*k,.5*k,-.75*k,.16*k,.8*k,-.5*k,c2);mesh.box(b,-.3*k,.62*k,-.8*k,.3*k,.68*k,-.6*k,c2);
    if(lod)return;
    for(const sd of[-1,1]){mesh.box(b,sd*.2*k-.06*k,.62*k,.05*k,sd*.2*k+.06*k,.76*k,.16*k,C.wh);mesh.box(b,sd*.2*k-.03*k,.65*k,.14*k,sd*.2*k+.03*k,.72*k,.17*k,C.eye);}
    for(let i=0;i<8;i++){const an=i/8*TAU,tx=Math.cos(an)*.14*k,ty=.65*k+Math.sin(an)*.14*k,w=Math.sin(a.ph*5+i)*.05*k;
      mesh.box(b,tx-.03*k+w,ty-.03*k,.15*k,tx+.03*k+w,ty+.03*k,.6*k,c2);}
  }
  function drawTurtle(mesh,a,lod){
    const s=a.dying>0?Math.max(.05,a.dying/.3):1,b=M.mul(M.tr(a.x,a.y,a.z),M.ry(a.yaw)),c=flashC(C.shell,a),c2=flashC(C.shell2,a),sk=flashC(C.skin,a),k=s,hid=a.hide>0;
    mesh.box(b,-.5*k,.25*k,-.55*k,.5*k,.55*k,.55*k,c);mesh.box(b,-.38*k,.55*k,-.42*k,.38*k,.7*k,.42*k,c2);mesh.box(b,-.46*k,.18*k,-.5*k,.46*k,.27*k,.5*k,[.85,.8,.55]);
    if(lod)return;
    for(let i=0;i<3;i++)mesh.box(b,-.12*k,.7*k,(-.3+i*.22)*k,.12*k,.74*k,(-.18+i*.22)*k,[.3,.42,.2]);
    if(!hid){mesh.box(b,-.14*k,.3*k,.55*k,.14*k,.5*k,.85*k,sk);for(const sd of[-1,1])mesh.box(b,sd*.09*k-.03*k,.42*k,.8*k,sd*.09*k+.03*k,.47*k,.86*k,C.eye);
      const fl=Math.sin(G.time*3+a.x)*.35;
      for(const sd of[-1,1]){const fm=M.mul(b,M.mul(M.tr(sd*.45*k,.38*k,.25*k),M.rz(sd*fl)));mesh.box(fm,sd>0?0:-.5*k,-.03*k,-.15*k,sd>0?.5*k:0,.03*k,.15*k,sk);
        const bm=M.mul(b,M.mul(M.tr(sd*.4*k,.34*k,-.4*k),M.rz(-sd*fl*.6)));mesh.box(bm,sd>0?0:-.3*k,-.03*k,-.1*k,sd>0?.3*k:0,.03*k,.1*k,sk);}}
  }
  function drawPuffer(mesh,a,lod){
    const s=a.dying>0?Math.max(.05,a.dying/.3):1,big=a.puff>0?Math.min(1,(2.6-a.puff)*4,a.puff*3):0,r=(.28+.3*big)*s,b=M.mul(M.tr(a.x,a.y,a.z),M.ry(a.yaw)),c=flashC(C.puf,a),c2=flashC(C.puf2,a);
    const q=r*.78;mesh.box(b,-r,.6-q,-q,r,.6+q,q,c);mesh.box(b,-q,.6-r,-q,q,.6+r,q,c);mesh.box(b,-q,.6-q,-r,q,.6+q,r,c);   // rund: drei Kästen über Kreuz
    mesh.box(b,-q*.9,.6-r*1.01,-q*.9,q*.9,.6-r*.55,q*.9,c2);
    if(lod)return;
    for(const sd of[-1,1]){mesh.box(b,sd*r*.55-.05,.68,r-.02,sd*r*.55+.05,.78,r+.02,C.wh);mesh.box(b,sd*r*.55-.025,.7,r+.01,sd*r*.55+.025,.76,r+.03,C.eye);}
    mesh.box(b,-.07,.48,r-.02,.07,.58,r+.06,[.85,.45,.3]);mesh.box(b,-.04,.51,r+.05,.04,.55,r+.07,[.3,.12,.08]);   // Mund
    for(const q of[[-.5,.55],[.3,.6],[-.1,.3],[.45,.15],[-.4,-.3],[.15,-.45]])mesh.box(b,q[0]*r-.05,.6+r-.01,q[1]*r-.05,q[0]*r+.05,.6+r+.015,q[1]*r+.05,[.55,.4,.2]);   // Flecken
    const pf=Math.sin(G.time*10+a.ph)*.25;for(const sd of[-1,1]){const fm=M.mul(b,M.mul(M.tr(sd*r,.6,.05),M.ry(sd*(.4+pf))));mesh.box(fm,sd>0?0:-.2,-.08,-.03,sd>0?.2:0,.08,.03,c2);}
    mesh.box(b,-.02,.6-r*.3,-r-.18,.02,.6+r*.3,-r,c2);const w=Math.sin(G.time*14)*.04;mesh.box(b,-.02,.6-.1,-r-.3+w,.02,.6+.1,-r-.16,c2);
    if(big>.2){const L=.08+.16*big,w=.035;for(let i=0;i<8;i++){const an=i/8*TAU+.2;for(const yy of[-1,0,1]){const f=yy?.72:1,cx=Math.cos(an)*(r*f+L*.5),cz=Math.sin(an)*(r*f+L*.5),cy=.6+yy*r*.62;
      mesh.box(b,cx-w-Math.abs(Math.cos(an))*L*.5,cy-w,cz-w-Math.abs(Math.sin(an))*L*.5,cx+w+Math.abs(Math.cos(an))*L*.5,cy+w,cz+w+Math.abs(Math.sin(an))*L*.5,C.spk);}}
      for(const sy of[-1,1])mesh.box(b,-w,.6+sy*(r+L*.5)-L*.5,-w,w,.6+sy*(r+L*.5)+L*.5,w,C.spk);}
  }
  HOOK.render.push((dyn,dynT,camYaw)=>{
    try{
      if(!animals.length&&!shots.length&&!waves.length)return;
      const far=Math.min(110,(MOD.fog&&MOD.fog[1]||80)+4),cs=Math.sin(camYaw),cc=Math.cos(camYaw);
      for(const a of animals){if(a.gone)continue;const dx=a.x-P.x,dz=a.z-P.z,d2=dx*dx+dz*dz;if(d2>far*far||dx*cs-dz*cc<-6)continue;
        const lod=d2>30*30;
        if(a.k==='krabbe'){drawCrab(dyn,a,lod);bar(dyn,a,a.y+1.1,camYaw);}
        else if(a.k==='seepferd')drawSea(dyn,a,lod);
        else if(a.k==='qualle'){drawJelly(dyn,dynT,a,lod);bar(dyn,a,a.y+1.35,camYaw);}
        else if(a.k==='tinte'){drawSquid(dyn,a,lod);bar(dyn,a,a.y+1.3,camYaw);}
        else if(a.k==='schildi'){drawTurtle(dyn,a,lod);bar(dyn,a,a.y+1.1,camYaw);}
        else if(a.k==='kugel'){drawPuffer(dyn,a,lod);bar(dyn,a,a.y+1.4,camYaw);}}
      for(const s of shots){if(s.k==='ink'){dyn.box(null,s.x-.16,s.y-.16,s.z-.16,s.x+.16,s.y+.16,s.z+.16,[.22,.16,.32]);dynT.box(null,s.x-.26,s.y-.1,s.z-.26,s.x+.26,s.y+.1,s.z+.26,[.3,.2,.4],.4);}
        else{const m=M.mul(M.tr(s.x,s.y,s.z),M.ry(Math.atan2(s.vx,s.vz)));dyn.box(m,-.025,-.025,-.25,.025,.025,.25,C.spk);}}
      for(const q of waves){const n=24;for(let i=0;i<n;i++){const an=i/n*TAU,x=q.x+Math.cos(an)*q.r,z=q.z+Math.sin(an)*q.r;dynT.box(null,x-.12,.1,z-.12,x+.12,.5,z+.12,[.97,.95,1],.7);}}
    }catch(e){err(e);}
  });
  HOOK.mini.push((c,w)=>{try{if(!animals.length)return;c.fillStyle='#ffd36a';for(const a of animals)if(!a.gone)c.fillRect(w(a.x)-1,w(a.z)-1,2,2);}catch(e){}});

  /* ================= Inventar: Meereswaffen ================= */
  function costTxt(w){return Object.keys(w.cost).map(id=>{const h=have(id),n=w.cost[id];return(h>=n?n:Math.min(h,n)+'/'+n)+' '+matName(id);}).join(', ');}
  function invHtml(){
    let unl=false;try{const u=U();unl=!!(u&&u.unlocked&&u.unlocked());}catch(e){}if(!unl)return'';
    const d=D(),t=task();let h=G.grp('Meereswaffen · nur unter Wasser in der Leiste · bauen an der Werkbank (Meeres-Schmiede)');
    if(t){const m=missing(t.w);h+=G.row(false,G.swt(t.w.col),'Meer-Auftrag: '+t.w.name+' für das Tor zu U'+t.n,
      (m.length?'Dir fehlen noch: '+m.map(q=>(q[2]-q[1])+' '+matName(q[0])).join(', ')+'. ':'Du hast alles! ')+t.w.where,'');}
    for(const w of WEAP){const o=owns(w.id),on=o&&d.sel===w.id;
      h+=G.row(on,G.ic(icon(w.id)),w.name+(o?'':' (noch nicht gebaut)'),w.txt+(o?'':' · Kostet: '+costTxt(w))+(w.gate?' · öffnet das Tor zu U'+w.gate:''),
        o?G.act(on?'In der Hand':'Nehmen','meer:sel:'+w.id,on):'');}
    for(const w of GEAR){const o=owns(w.id);h+=G.row(o,G.swt(w.col),w.name+(o?'':' (noch nicht gebaut)'),w.txt+(o?' · wirkt immer unter Wasser':' · Kostet: '+costTxt(w))+(w.gate?' · öffnet das Tor zu U'+w.gate:''),'');}
    h+=G.grp('Meerestiere');
    for(const k of KORDER){const K=KINDS[k],mt=MATS[K.mat];h+=G.row(!!d.seen[k],G.swt(mt.col),K.name+' gibt '+mt.name,(d.seen[k]?K.tip.replace(/^[^!]*! /,''):'Noch nicht gesehen.')+' Du hast '+have(K.mat)+'.','');}
    return h;
  }
  if(!G.tabExt('forge',invHtml))if(!G.tabExt('iclothes',invHtml))G.invTab({id:'meer',label:'Meer',render:invHtml});
  HOOK.shopAct.push((k,a)=>{if(k!=='meer')return false;if(a[1]==='sel'){if(select(a[2]))G.toast(BYID[a[2]].name+(wet()?' ist jetzt in der Hand.':' ist jetzt deine Meereswaffe. Unter Wasser liegt sie in der Leiste.'));}return true;});

  /* ================= Album und Erfolge ================= */
  try{const al=G.shared.album;if(al&&al.def){for(const w of ALL)al.def('meer_'+w.id,w.name,w.col,false,'Besonderes');}}catch(e){err(e);}
  if(G.achDef){
    G.achDef('meer_tier','Meeresforscher','Sammle Material von allen sechs Meerestieren',()=>KORDER.every(k=>D().got[KINDS[k].mat]>0),2);
    G.achDef('meer_waffe','Meeresschmied','Baue deine erste Meereswaffe',()=>WEAP.some(w=>owns(w.id)),2);
    G.achDef('meer_alle','Herr der Meereswaffen','Baue alle Meereswaffen und Meeres-Ausrüstung',()=>ALL.every(w=>owns(w.id)),4);
  }

  /* ================= Schnittstelle ================= */
  G.shared.meer={
    KINDS,MATS,WEAP,GEAR,PER,GATE,BENCH,LUCK,BACK,
    get animals(){return animals;},get shots(){return shots;},data:D,
    weapon,owns,lockOf,task,taskLine,needSea,
    /* Test-Schalter */
    respawn:spawnAll,hit:hitAnimal,use:useWeapon,select,openBench,
    give(id,on){const d=D();if(on===false)delete d.own[id];else d.own[id]=1;if(on!==false&&BYID[id]&&BYID[id].kind&&!d.sel)d.sel=id;syncTool();return true;},
    near(k){let b=null,bd=1e9;for(const a of animals){if(a.gone||a.dying>0||(k&&a.k!==k))continue;const q=hyp(a.x-P.x,a.z-P.z);if(q<bd){bd=q;b=a;}}return b;}
  };
});
