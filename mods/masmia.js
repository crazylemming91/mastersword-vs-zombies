/* Masmia: Welt 7 der Unterwasser-Reihe. Ein versunkener Tempel mit Rätseln, Schlüsseln und dem Schwarzen Magier.
   Eingang: versiegelte Tempeltür im Hub „Versunkenes Berzom“ (mods/underwater.js, G.shared.underwater.templeDoor).
   Die Tür öffnet sich, wenn alle 6 Unterwasser-Bosse besiegt sind. Innen gibt es Luft.
   Aufbau (alles Vorschlag): Untere Halle (6 Räume), Obere Halle (6 Räume), Thronsaal.
     Rätsel: Fackeln schnell anzünden, Schiebeblöcke auf Platten, Kristalle wie auf dem Wandbild einstellen.
     Schlüssel: zwei kleine Schlüssel, dazu der Magierschlüssel für das Magiertor.
     Tempelkarte: zeigt alle Räume auf der Karte (ohne sie nur die besuchten). Muschelkompass: zeigt Truhen und Gegner.
     Zwischengegner: Muschelkoloss (stampft) und Schattenritter (rennt los).
   Endkampf: der Schwarze Magier in 5 Phasen. Wer stirbt, verliert nichts und steht wieder in der Vorhalle.
   Gelöste Rätsel, offene Türen und besiegte Wächter bleiben gespeichert.
   Nach dem Sieg: Abschluss, Belohnung, Sticker, Erfolg, Flag won() und ein Weltenportal im Lager.
   Alle Zahlen, Namen und Texte sind Vorschläge. Für Tests und andere Mods: G.shared.masmia (ganz unten). */
MVZ.mod('masmia',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd,fmt=G.fmt,TAU=Math.PI*2;
  const err=e=>console.error('Mod-Fehler',e);

  /* ================= Werte (alles Vorschlag) ================= */
  const TORCH_T=15;                                   // so lange brennt eine Fackel (Sekunden)
  /* Mehrspieler (Vorschlag): Index = Spieler im Tempel (1 bis 4). Allein bleibt alles wie vorher.
     torch: so lange brennt eine Fackel; angezündete Fackeln gelten auch bei den Mitspielern im Tempel (Rätsel-Funk aus mp.js).
     link: so viele Kristalle rechts daneben drehen sich mit (das Rätsel bleibt immer lösbar). */
  const MP={torch:[15,11,9,8],link:[0,1,2,2]};
  const np=()=>{try{return G.players?Math.max(1,Math.min(4,G.players()|0)):1;}catch(e){return 1;}};
  const mpSend=d=>{try{const m=G.shared.mp;if(m&&m.send)m.send('masmia',d);}catch(e){}};
  const GUARD={MT1:{h:3,d:.06},MT2:{h:4,d:.08}};      // Tempel-Zombies: Treffer bis besiegt, Anteil vom Leben pro Schlag
  const GUARD_XP=.4;                                  // XP und Münzen: 40 % eines Frostzombies (wie Turm-Zombies)
  const ROOM_GUARDS={R2:2,R3:2,R6:3,R8:3,R9:2,R12:3};  // Wächter beim ersten Betreten
  const MB=[
    {id:'mb1',room:'R4',k:'MKOL',name:'Muschelkoloss',hits:35,melee:.1,trick:'stomp',dmg:.22,every:[4.5,6.5],warn:1.4,r:4.6,rest:1.2,sum:2,
     intro:'Der Muschelkoloss stampft. Lauf aus dem roten Kreis!'},
    {id:'mb2',room:'R10',k:'MRIT',name:'Schattenritter',hits:45,melee:.12,trick:'charge',dmg:.25,every:[4,6],warn:1.2,len:20,w:2,v:16,rest:1.8,sum:0,
     intro:'Der Schattenritter rennt auf der roten Bahn los. Geh zur Seite!'}];
  const MB_XP=10;                                     // ein Zwischengegner gibt so viel wie 10 Tempel-Zombies
  const BOSS={hits:120,orb:.1,orbV:7,whirl:.06,ring:.15,bolt:.14,fakeOrb:.06,rage:1.2,speed:2.6,dist:7,shield:2.5};
  const REW={chest:20000,mb:50000,mbXp:1,coins:1000000,xp:5,pass:80,stones:6,again:.2,apples:3};
  const LIGHT=[.78,.9,1],SKY=[.02,.07,.11],FOG=[24,85];
  const PHASES=[
    {name:'Schattenkugeln',tip:'Weich den dunklen Kugeln aus. Wenn er sich ausruht, schlag zu!',atk:['orb']},
    {name:'Wasserstrudel',tip:'Geh aus den blauen Kreisen, bevor der Strudel kommt.',atk:['whirl','orb']},
    {name:'Doppelgänger',tip:'Nur der echte Magier wirft einen Schatten.',atk:['fake','orb','whirl']},
    {name:'Blitzringe',tip:'Spring über den Blitzring! Geh weg von den gelben Kreisen.',atk:['ring','bolt','orb']},
    {name:'Wut',tip:'Er ist wütend! Bleib immer in Bewegung.',atk:['ring','orb','whirl','bolt','fake']}];

  /* ================= Grundriss =================
     Ein Feld ist 2 mal 2 Blöcke. OX/OZ ist die linke obere Ecke des Tempels in Blöcken. */
  const OX=40,OZ=2,CW=70,CH=38;
  const bx=c=>OX+c*2,bz=c=>OZ+c*2;
  const ROOMS={
    R1:{r:[1,10,10,17],f:1,name:'Vorhalle'},R2:{r:[12,10,21,17],f:1,name:'Fackelsaal'},R3:{r:[23,10,32,17],f:1,name:'Blockkammer'},
    R4:{r:[1,1,10,8],f:1,name:'Halle des Kolosses'},R5:{r:[12,1,21,8],f:1,name:'Treppenhalle'},R6:{r:[23,1,32,8],f:1,name:'Muschelkammer'},
    R7:{r:[37,10,46,17],f:2,name:'Obere Halle'},R8:{r:[48,10,57,17],f:2,name:'Kristallsaal'},R9:{r:[59,10,68,17],f:2,name:'Doppelkammer'},
    R10:{r:[37,1,46,8],f:2,name:'Halle des Ritters'},R11:{r:[48,1,57,8],f:2,name:'Vorraum des Magiers'},R12:{r:[59,1,68,8],f:2,name:'Perlenkammer'},
    T:{r:[1,22,32,36],f:3,name:'Thronsaal'}};
  const RIDS=Object.keys(ROOMS);
  const FLOORS=['','Untere Halle','Obere Halle','Thronsaal'];
  const OPEN_CELLS=[[11,13],[11,14],[47,13],[47,14]];
  const DOORS={
    A:{c:[[5,9],[6,9]],kind:'key',col:[.72,.5,.22]},  B:{c:[[22,13],[22,14]],kind:'torch',col:[1,.55,.15]},
    C:{c:[[11,4],[11,5]],kind:'mb1',col:[.95,.25,.2]}, G:{c:[[27,9],[28,9]],kind:'blk1',col:[.35,.9,.45]},
    H:{c:[[58,13],[58,14]],kind:'crys',col:[.4,.9,1]}, I:{c:[[63,9],[64,9]],kind:'blk2',col:[.35,.9,.45]},
    J:{c:[[41,9],[42,9]],kind:'key',col:[.72,.5,.22]}, K:{c:[[47,4],[47,5]],kind:'big',col:[.55,.25,.8]}};
  const DIDS=Object.keys(DOORS);
  const DOOR_HINT={torch:'Die Tür ist zu. Zünde alle vier Fackeln im Saal an.',mb1:'Die Tür bleibt zu, solange der Muschelkoloss wacht.',
    blk1:'Die Tür ist zu. Schieb den Block auf die leuchtende Platte.',crys:'Die Tür ist zu. Stell die Kristalle so ein wie auf dem Wandbild.',
    blk2:'Die Tür ist zu. Schieb beide Blöcke auf die Platten.'};
  const PILLARS=[[24,11],[30,11],[26,13],[31,14],[66,11],[62,16]];
  for(const p of[[8,26],[24,26],[8,32],[24,32]])for(let i=0;i<2;i++)for(let j=0;j<2;j++)PILLARS.push([p[0]+i,p[1]+j]);
  const PLATES={1:[[29,11]],2:[[60,11],[67,16]]};
  const BLOCKS=[{g:1,s:[25,16]},{g:2,s:[62,12]},{g:2,s:[65,15]}];
  const LEVERS=[{g:1,x:32.6,z:17.6},{g:2,x:68.6,z:17.6}];     // in Feld-Einheiten (Kommazahl = Lage im Feld)
  const TORCHES=[[14,11],[19,11],[14,16],[19,16]];
  const CRYS=[[50,15],[53,15],[56,15]];
  const CCOL=[[.25,.5,1],[.3,.9,.4],[1,.3,.25],[1,.85,.25]],CNAME=['Blau','Grün','Rot','Gelb'],CHEX=['#3f80ff','#4ce066','#ff4d40','#ffd940'];
  const CHESTS=[
    {room:'R2',x:17,z:14,give:'map',need:'torch'},{room:'R6',x:28,z:4,give:'key'},{room:'R5',x:14,z:6.5,give:'compass'},
    {room:'R12',x:64,z:4,give:'key'},{room:'R10',x:42,z:4.5,give:'big',need:'mb2'},{room:'R11',x:51.5,z:6.5,give:'food'}];
  const STAIRS=[
    {room:'R5',x:17,z:2.2,up:true,to:{x:40.5,z:13,yaw:Math.PI/2},txt:'Treppe hinauf zur Oberen Halle'},
    {room:'R7',x:38.6,z:11.2,up:false,to:{x:17,z:4.6,yaw:Math.PI},txt:'Treppe hinab zur Unteren Halle'},
    {room:'R11',x:53,z:2.2,up:true,to:{x:17,z:33.5,yaw:0},txt:'Treppe hinauf zum Thronsaal'},
    {room:'T',x:17,z:36.3,up:false,to:{x:53,z:4.8,yaw:Math.PI},txt:'Treppe hinab zum Vorraum'}];
  const START={x:6,z:15.5,yaw:0},EXIT={x:2.6,z:16.4},SIGN={x:9.2,z:16.6},MURAL={x:53,z:10};
  const ARENA={x0:1.4,z0:22.4,x1:32.6,z1:36.6},BOSS_HOME={x:17,z:24.6},THRONE={x:17,z:22.6};

  /* Felder: 1 begehbar, 0 Wand */
  const grid=new Uint8Array(CW*CH);
  const gi=(x,z)=>z*CW+x;
  const floorAt=(x,z)=>x>=0&&z>=0&&x<CW&&z<CH&&grid[gi(x,z)]===1;
  for(const k of RIDS){const r=ROOMS[k].r;for(let z=r[1];z<=r[3];z++)for(let x=r[0];x<=r[2];x++)grid[gi(x,z)]=1;}
  for(const c of OPEN_CELLS)grid[gi(c[0],c[1])]=1;
  const DOOR_AT={};for(const id of DIDS)for(const c of DOORS[id].c){grid[gi(c[0],c[1])]=1;DOOR_AT[c[0]+','+c[1]]=id;}
  for(const c of PILLARS)grid[gi(c[0],c[1])]=0;
  function roomAt(cx,cz){for(const k of RIDS){const r=ROOMS[k].r;if(cx>=r[0]&&cx<=r[2]&&cz>=r[1]&&cz<=r[3])return k;}return'';}
  const cellOf=(x,z)=>[Math.floor((x-OX)/2),Math.floor((z-OZ)/2)];
  const roomOfPos=(x,z)=>{const c=cellOf(x,z);return roomAt(c[0],c[1]);};
  const doorCenter=id=>{const c=DOORS[id].c;let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9;for(const q of c){x0=Math.min(x0,q[0]);z0=Math.min(z0,q[1]);x1=Math.max(x1,q[0]+1);z1=Math.max(z1,q[1]+1);}return{x0:bx(x0),z0:bz(z0),x1:bx(x1),z1:bz(z1),x:(bx(x0)+bx(x1))/2,z:(bz(z0)+bz(z1))/2};};
  const DC={};for(const id of DIDS)DC[id]=doorCenter(id);
  /* Wände als wenige große Kästen (erst Zeilen, dann gleich breite Zeilen zusammenfassen) */
  const WALLBOX=(()=>{const rows=[];for(let z=0;z<CH;z++){let s=-1;for(let x=0;x<=CW;x++){const w=x<CW&&!grid[gi(x,z)];if(w&&s<0)s=x;if(!w&&s>=0){rows.push([s,z,x-1,z]);s=-1;}}}
    const out=[];for(const r of rows){const o=out.find(q=>q[0]===r[0]&&q[2]===r[2]&&q[3]===r[1]-1);if(o)o[3]=r[1];else out.push(r.slice());}return out;})();
  const EDGE=[];for(let z=0;z<CH;z++)for(let x=0;x<CW;x++){if(grid[gi(x,z)])continue;let nb=false;for(let dz=-1;dz<=1&&!nb;dz++)for(let dx=-1;dx<=1;dx++)if(floorAt(x+dx,z+dz)){nb=true;break;}if(nb)EDGE.push([x,z]);}

  /* Karte der versteckten Welt: alles Wasser, der Tempel steht auf Steinboden, das Lager bleibt abgetrennt */
  const TW=Math.round(G.WX/G.TILE),TH=Math.round(G.WZ/G.TILE);
  const map=[];for(let z=0;z<TH;z++){let r='';for(let x=0;x<TW;x++){const bxx=x*G.TILE;r+=x<7?(z>=13?'S':'W'):(bxx>=OX&&bxx<bx(CW))?'S':'W';}map.push(r);}
  const SPAWN={x:bx(START.x),z:bz(START.z),yaw:START.yaw};
  const idx=G.WORLDS.push({name:'Masmia',label:'Masmia',mapPrice:1e15,walls:false,noReset:true,ext:false,uw:8,masmia:true,spawn:SPAWN,
    hint:'Der Tempel Masmia. Löse die Rätsel und finde den Weg zum Schwarzen Magier.',map,spawners:[],trees:[],portals:[]})-1;

  /* ================= Daten ================= */
  const DEF={seen:false,force:false,from:0,in:0,open:{},keys:0,big:false,map:false,compass:false,chest:{},torch:false,crys:false,goal:null,
    blk1:false,blk2:false,mb1:false,mb2:false,cleared:{},visited:{},won:false,wins:0,deaths:0,fights:0};
  function D(){const d=G.data('masmia',DEF);for(const k of['open','chest','cleared','visited'])if(!d[k]||typeof d[k]!=='object')d[k]={};
    if(!Array.isArray(d.goal)||d.goal.length!==3){const g=[0,0,0].map(()=>Math.floor(Math.random()*4));if(g.every(v=>v===0))g[1]=2;d.goal=g;}return d;}
  const peek=()=>(G.S&&G.S.mods&&G.S.mods.masmia)||DEF;
  const here=()=>G.S.world===idx;
  const alive=z=>!!z&&!z.dead&&!(z.dying>0);
  const U=()=>{const u=G.shared.underwater;return u&&typeof u==='object'?u:null;};
  const call=(f,dflt)=>{try{const v=f();return v===undefined?dflt:v;}catch(e){return dflt;}};
  const hubIdx=()=>{const u=U();if(!u)return -1;const h=call(()=>u.hubIdx,-1);return typeof h==='number'&&G.WORLDS[h]?h:-1;};
  const bossesDone=()=>{const u=U();return u&&u.bossesDone?clamp(+call(()=>u.bossesDone(),0)||0,0,6):0;};
  const doorOpen=()=>{if(peek().force)return true;const u=U();return !!(u&&u.allBosses&&call(()=>u.allBosses(),false));};
  const lit=(()=>{const lc=[0,0,0];return(c,k)=>{const L=MOD.light,q=k===undefined?1:k;lc[0]=c[0]*q/Math.max(.3,L[0]);lc[1]=c[1]*q/Math.max(.3,L[1]);lc[2]=c[2]*q/Math.max(.3,L[2]);return lc;};})();
  const mainWorld=w=>w!==idx&&!!G.WORLDS[w]&&!G.WORLDS[w].uw&&(w<G.WORLD_LV.length||!!G.WORLDS[w].main);

  /* ================= Zombie-Typen ================= */
  const face=(eye,mouth)=>(mesh,b,s,al)=>{mesh.box(b,-.18*s,1.74*s,.26*s,-.06*s,1.86*s,.28*s,eye,al);mesh.box(b,.06*s,1.74*s,.26*s,.18*s,1.86*s,.28*s,eye,al);
    if(mouth)mesh.box(b,-.12*s,1.58*s,.26*s,.12*s,1.63*s,.275*s,mouth,al);};
  G.ZT.MT1={k:'MT1',name:'Tempelwächter',hp:1000,dmg:100,roll:3,coins:200,xp:1000,speed:2.5};
  G.ZCOLS.MT1={leg:[.3,.42,.48],arm:[.42,.58,.62],body:[.36,.5,.56],head:[.5,.66,.7]};G.ZFACES.MT1=face([.4,1,1],[.1,.2,.25]);
  G.ZT.MT2={k:'MT2',name:'Korallenzombie',hp:1000,dmg:100,roll:3,coins:200,xp:1000,speed:2.7};
  G.ZCOLS.MT2={leg:[.7,.35,.3],arm:[.95,.5,.42],body:[.9,.42,.38],head:[1,.62,.52]};G.ZFACES.MT2=face([1,.95,.4],[.4,.1,.1]);
  G.ZT.MKOL={k:'MKOL',name:'Muschelkoloss',hp:1000,dmg:100,roll:2,coins:400,xp:1000,speed:1.9,size:2.4};
  G.ZCOLS.MKOL={leg:[.55,.42,.5],arm:[.85,.62,.7],body:[.92,.7,.76],head:[.98,.8,.84]};G.ZFACES.MKOL=face([.15,.05,.2],[.4,.2,.3]);
  G.ZT.MRIT={k:'MRIT',name:'Schattenritter',hp:1000,dmg:100,roll:2,coins:400,xp:1000,speed:2.6,size:2};
  G.ZCOLS.MRIT={leg:[.12,.12,.18],arm:[.2,.2,.28],body:[.16,.16,.24],head:[.24,.24,.32]};G.ZFACES.MRIT=face([.7,.4,1],null);
  G.ZT.SMAG={k:'SMAG',name:'Schwarzer Magier',hp:1000,dmg:0,roll:0,coins:0,xp:1000,speed:0,size:1.6};
  G.ZT.SMAGF={k:'SMAGF',name:'Trugbild des Magiers',hp:1,dmg:0,roll:0,coins:0,xp:0,speed:0,size:1.6};
  G.ZCOLS.SMAG=G.ZCOLS.SMAGF={leg:[.08,.06,.12],arm:[.14,.1,.2],body:[.1,.07,.16],head:[.62,.58,.66]};
  G.ZFACES.SMAG=G.ZFACES.SMAGF=face([.75,.3,1],[.2,.1,.25]);

  /* ================= Stärke passend zum Spieler (wie im Turm) ================= */
  function baseDmg(){try{const a=G.shared.arena;if(a&&a.baseDmg)return Math.max(1,a.baseDmg());}catch(e){}return Math.max(1,G.damage()/(P.buff>0?2.5:1));}
  const refZ=()=>G.ZT.FZ||G.ZT.T||G.ZT.N;
  function put(k,x,z,hits,dmgF,xpK,ex){
    const base=G.ZT[k];
    const zo=G.spawnFree(k,x,z,1,Object.assign({ms:1,aggro:true,yaw:Math.atan2(P.x-x,P.z-z)},ex||{}));
    const hp=Math.max(1,Math.round(hits*baseDmg()));zo.max=hp;zo.hp=hp;zo.msA=dmgF;
    zo.mul=xpK*(refZ().xp||1)/Math.max(1,base.xp||1);
    G.puff(x,.8,z,[.3,.7,.8],10);return zo;
  }
  const countMs=f=>{let n=0;for(const z of G.zombies)if(z.ms&&alive(z)&&(!f||f(z)))n++;return n;};
  function freeSpot(room,minD){
    const r=ROOMS[room].r;
    for(let t=0;t<60;t++){const cx=r[0]+Math.floor(Math.random()*(r[2]-r[0]+1)),cz=r[1]+Math.floor(Math.random()*(r[3]-r[1]+1));
      if(!floorAt(cx,cz)||blockAt(cx,cz)>=0)continue;const x=bx(cx)+1,z=bz(cz)+1;if(hyp(x-P.x,z-P.z)<(minD||5))continue;return[x,z];}
    return[bx((r[0]+r[2]+1)/2),bz((r[1]+r[3]+1)/2)];
  }

  /* ================= Zustand ================= */
  let room='',back=false,leaving=false,hintT=0,later=[],bubbles=[];
  const torchT=[0,0,0,0];
  let crysNow=[0,0,0],crysTold=false;
  (G.mpChans=G.mpChans||{}).masmia=(m,from)=>{if(m&&m.t>=0&&m.t<=3)torch(m.t|0,from|0);};
  const blocks=BLOCKS.map((b,i)=>({i,g:b.g,cx:b.s[0],cz:b.s[1],ax:0,az:0,touch:0,solid:null}));
  const mbs=[null,null];                    // laufende Zwischengegner {z,mode,st,...}
  let F=null;                               // laufender Endkampf
  const fx=[];                              // kurze Effekte {k,x,z,t,...}

  /* ================= Rätsel ================= */
  function blockAt(cx,cz){for(const b of blocks)if(b.cx===cx&&b.cz===cz)return b.i;return -1;}
  function solved(g){return g===1?peek().blk1:peek().blk2;}
  function placeBlocks(){
    for(const g of[1,2]){const bs=blocks.filter(b=>b.g===g);
      if(solved(g))bs.forEach((b,k)=>{b.cx=PLATES[g][k][0];b.cz=PLATES[g][k][1];});
      else bs.forEach(b=>{b.cx=BLOCKS[b.i].s[0];b.cz=BLOCKS[b.i].s[1];});}
    for(const b of blocks){b.ax=b.az=0;b.touch=0;setBlockSolid(b);}
  }
  function setBlockSolid(b){if(!b.solid)return;b.solid.x0=bx(b.cx)+.05;b.solid.z0=bz(b.cz)+.05;b.solid.x1=bx(b.cx)+1.95;b.solid.z1=bz(b.cz)+1.95;}
  function canMove(b,cx,cz){
    if(!floorAt(cx,cz)||DOOR_AT[cx+','+cz]||blockAt(cx,cz)>=0)return false;
    if(roomAt(cx,cz)!==roomAt(b.cx,b.cz))return false;
    const x0=bx(cx),z0=bz(cz);if(P.x>x0-.35&&P.x<x0+2.35&&P.z>z0-.35&&P.z<z0+2.35)return false;
    return true;
  }
  function push(i,dx,dz,net){
    const b=blocks[i];if(!b||!here()||solved(b.g)||Math.abs(b.ax)+Math.abs(b.az)>.01)return false;
    if(hostHereM()&&!net){msend({a:'act',k:'push',i,dx,dz});b.ax=dx*.3;b.az=dz*.3;return true;}   // 13.12.: der Gastgeber schiebt, alle sehen es
    const nx=b.cx+dx,nz=b.cz+dz;
    if(!canMove(b,nx,nz)){G.beep(120,.12,'square',.04);return false;}
    b.cx=nx;b.cz=nz;b.ax=-dx*2;b.az=-dz*2;setBlockSolid(b);
    G.noise(.25,.12,220);G.beep(90,.18,'triangle',.05,-20);
    later.push([.22,()=>{try{G.refresh();}catch(e){err(e);}}]);
    const g=b.g,ps=PLATES[g];
    if(ps.every(p=>blocks.some(q=>q.g===g&&q.cx===p[0]&&q.cz===p[1]))){
      const d=D();if(g===1)d.blk1=true;else d.blk2=true;
      later.push([.35,()=>{G.toast(g===1?'Klick! Die Platte ist unten. Die Tür im Norden geht auf.':'Klick, klick! Beide Platten sind unten. Die Tür im Norden geht auf.');openDoor(g===1?'G':'I',true);}]);
    }
    return true;
  }
  function pushFrom(i){
    const b=blocks[i];if(!b)return false;
    const cx=bx(b.cx)+1,cz=bz(b.cz)+1,dx=cx-P.x,dz=cz-P.z;
    return Math.abs(dx)>=Math.abs(dz)?push(i,dx>0?1:-1,0):push(i,0,dz>0?1:-1);
  }
  function lever(k,net){
    const L=LEVERS[k];if(!L||!here())return false;
    if(solved(L.g)){if(!net)G.toast('Das Rätsel ist schon gelöst.');return false;}
    if(hostHereM()&&!net){msend({a:'act',k:'lever',j:k});G.beep(300,.1,'square',.05);return true;}
    for(const b of blocks)if(b.g===L.g){b.cx=BLOCKS[b.i].s[0];b.cz=BLOCKS[b.i].s[1];b.ax=b.az=0;setBlockSolid(b);}
    for(const b of blocks)if(b.g===L.g&&P.x>bx(b.cx)-.4&&P.x<bx(b.cx)+2.4&&P.z>bz(b.cz)-.4&&P.z<bz(b.cz)+2.4){P.x=bx(b.cx)+1;P.z=bz(b.cz)+2.6;}
    try{G.refresh();}catch(e){err(e);}
    G.beep(300,.1,'square',.05);G.beep(200,.2,'square',.04);G.toast('Die Blöcke sind wieder am Anfang.');
    return true;
  }
  function torch(j,from){
    if(!here()||j<0||j>3)return false;const d=D(),mine=from===undefined,pn=np();
    if(mine&&pn>1)mpSend({t:j});                       // auch wenn hier schon alles brennt: hilft den Mitspielern
    if(d.torch){if(mine)G.toast('Alle Fackeln brennen schon.');return false;}
    if(torchT[j]>0)return false;
    torchT[j]=pn<2?TORCH_T:MP.torch[pn-1];G.beep(330+j*80,.15,'triangle',.05);G.noise(.3,.08,900);
    const n=torchT.filter(t=>t>0).length;
    if(!mine&&n<4){G.toast('Ein Mitspieler hat eine Fackel angezündet. Noch '+(4-n)+'!');return true;}
    if(n>=4){d.torch=true;G.toast('Alle vier Fackeln brennen! Die Tür geht auf und eine Truhe erscheint.');G.SND.quest();openDoor('B',true);G.puff(bx(17),1,bz(14),[1,.8,.3],20);}
    else G.toast(n===1?'Die Fackel brennt. Schnell, zünde die anderen an!':'Noch '+(4-n)+'!');
    return true;
  }
  function crystal(j,net){
    if(!here()||j<0||j>2)return false;const d=D();
    if(d.crys){if(!net)G.toast('Die Kristalle leuchten schon richtig.');return false;}
    if(hostHereM()&&!net){msend({a:'act',k:'crys',j});G.beep(520+crysNow[j]*120,.14,'sine',.05);return true;}
    const lk=MP.link[np()-1];
    for(let k=j;k<=Math.min(2,j+lk);k++)crysNow[k]=(crysNow[k]+1)%4;G.beep(520+crysNow[j]*120,.14,'sine',.05);
    if(lk&&!crysTold){crysTold=true;G.toast(lk===1?'Zu zweit sind die Kristalle verbunden: Jeder Kristall dreht den rechts daneben mit.':'Zu mehreren sind die Kristalle verbunden: Jeder Kristall dreht alle rechts daneben mit.');}
    if(crysNow.every((c,k)=>c===d.goal[k])){d.crys=true;G.toast('Die Kristalle passen zum Wandbild! Die Tür geht auf.');G.SND.quest();openDoor('H',true);}
    return true;
  }
  function openDoor(id,quiet){
    const d=D();if(d.open[id])return false;d.open[id]=true;
    const dd=solById[id];if(dd)dd.dead=true;
    try{G.refresh();}catch(e){err(e);}
    G.noise(.6,.2,180);G.beep(70,.6,'sawtooth',.05,40);const c=DC[id];G.puff(c.x,1.5,c.z,[.6,.7,.75],18);
    if(!quiet)G.toast('Die Tür ist offen.');G.save();return true;
  }
  function useDoor(id){
    const d=D(),k=DOORS[id].kind;if(d.open[id])return false;
    if(k==='key'){if(d.keys>0){d.keys--;G.toast('Du schließt die Tür mit einem kleinen Schlüssel auf.');openDoor(id,true);msend({a:'act',k:'open',id});pushM(true);return true;}
      G.toast('Die Tür ist verschlossen. Du brauchst einen kleinen Schlüssel.');G.SND.no();return false;}
    if(k==='big'){if(d.big){G.toast('Der Magierschlüssel passt! Das Magiertor geht auf.');openDoor(id,true);msend({a:'act',k:'open',id});pushM(true);return true;}
      G.toast('Das ist das Magiertor. Du brauchst den Magierschlüssel.');G.SND.no();return false;}
    G.toast(DOOR_HINT[k]||'Die Tür ist zu.');G.SND.no();return false;
  }
  const chestShown=i=>{const c=CHESTS[i],d=peek();return !c.need||!!d[c.need];};
  function openChest(i){
    const c=CHESTS[i],d=D();if(!c||!here()||d.chest[i]||!chestShown(i))return false;
    d.chest[i]=true;if(!(G.SND.chest&&G.SND.chest(c.give==='big'?2:1)))G.SND.quest();G.puff(bx(c.x),1.2,bz(c.z),[1,.85,.3],16);
    if(c.give==='map'){d.map=true;G.banner('Tempelkarte!');G.toast('Jetzt siehst du alle Räume von Masmia auf der Karte.');}
    else if(c.give==='compass'){d.compass=true;G.banner('Muschelkompass!');G.toast('Er zeigt dir Truhen und Gegner auf der Karte.');}
    else if(c.give==='key'){d.keys++;G.addCoins(REW.chest);G.toast('Ein kleiner Schlüssel! Dazu +'+fmt(REW.chest)+' Münzen.');}
    else if(c.give==='big'){d.big=true;G.banner('Magierschlüssel!');G.toast('Damit öffnest du das Magiertor.');}
    else if(c.give==='food'){const n=G.giveFood('apfel',REW.apples,true);G.toast(n>0?n+' Goldäpfel für den großen Kampf!':'In der Truhe liegen Goldäpfel, aber deine Slots sind voll.');if(!n)d.chest[i]=false;}
    G.save();return true;
  }

  /* ================= Zwischengegner ================= */
  function spawnMb(k){
    const b=MB[k],r=ROOMS[b.room].r,x=bx((r[0]+r[2]+1)/2),z=bz((r[1]+r[3]+1)/2)-2;
    const zo=put(b.k,x,z,b.hits,b.melee,MB_XP*GUARD_XP,{msMb:k+1,msRoom:b.room,boss:true,noCorpse:true});
    mbs[k]={z:zo,mode:'walk',st:rnd(b.every[0],b.every[1]),sum:b.sum>0,cx:0,cz:0,dx:0,dz:0,hit:false,dist:0};
    G.banner(b.name+'!');G.toast(b.intro);G.beep(62,1,'sawtooth',.09,-16);G.noise(.6,.2,220);
  }
  function mbAI(k,dt){
    const s=mbs[k];if(!s)return;const z=s.z,b=MB[k];
    if(!alive(z)){mbs[k]=null;return;}
    if(z.frozen>0)return;
    if(s.sum&&z.hp<z.max*.5){s.sum=false;for(let i=0;i<b.sum;i++){const p=freeSpot(b.room,4);put('MT2',p[0],p[1],GUARD.MT2.h,GUARD.MT2.d,GUARD_XP,{msRoom:b.room,msMin:1});}G.toast(b.name+' ruft Hilfe!');}
    s.st-=dt;
    if(s.mode==='walk'){if(s.st<=0){s.mode='warn';s.st=b.warn;s.cx=z.x;s.cz=z.z;
        if(b.trick==='charge'){const dx=P.x-z.x,dz=P.z-z.z,l=hyp(dx,dz)||1;s.dx=dx/l;s.dz=dz/l;z.yaw=Math.atan2(s.dx,s.dz);}
        G.beep(90,b.warn,'sawtooth',.06,60);}return;}
    z.atkCd=Math.max(z.atkCd||0,.5);z.wind=0;
    if(s.mode==='warn'){z.x=s.cx;z.z=s.cz;if(b.trick==='charge')z.yaw=Math.atan2(s.dx,s.dz);if(s.st>0)return;
      if(b.trick==='stomp'){fx.push({k:'s',x:s.cx,z:s.cz,t:0,r:b.r});G.noise(.5,.35,160);G.beep(55,.5,'sawtooth',.1,-20);G.puff(s.cx,.3,s.cz,[.9,.7,.75],20);
        if(hyp(P.x-s.cx,P.z-s.cz)<=b.r&&P.y<1.2)hitP(b.dmg,s.cx,s.cz,10);
        s.mode='rest';s.st=b.rest;return;}
      s.mode='charge';s.dist=0;s.hit=false;s.st=3;G.noise(.4,.3,300);return;}
    if(s.mode==='charge'){
      const step=b.v*dt,ox=z.x,oz=z.z;z.x+=s.dx*step;z.z+=s.dz*step;G.collide(z,.6,true);
      const moved=hyp(z.x-ox,z.z-oz);s.dist+=step;z.yaw=Math.atan2(s.dx,s.dz);z.walk=(z.walk||0)+dt*20;s.cx=z.x;s.cz=z.z;
      if(!s.hit&&hyp(P.x-z.x,P.z-z.z)<b.w*.5+.9){s.hit=true;hitP(b.dmg,z.x,z.z,12);}
      if(moved<step*.4||s.dist>=b.len||s.st<=0){s.mode='rest';s.st=b.rest;G.noise(.4,.3,140);G.puff(z.x,1.5,z.z,[.6,.5,.8],14);z.frozen=0;
        if(moved<step*.4)G.toast(b.name+' ist gegen die Wand gerannt! Jetzt schlag zu!');}
      return;}
    if(s.mode==='rest'){z.x=s.cx;z.z=s.cz;if(s.st<=0){s.mode='walk';s.st=rnd(b.every[0],b.every[1]);}}
  }
  function hitP(frac,sx,sz,kb){
    if(P.inv>0||P.protect>0)return 0;
    const r=G.damagePlayer(frac*G.maxHp(),true,{x:sx,z:sz,ms:1});
    if(r!==0&&kb){const dx=P.x-sx,dz=P.z-sz,l=hyp(dx,dz)||1;P.kx+=dx/l*kb;P.kz+=dz/l*kb;}
    return r;
  }

  /* ================= Endkampf: der Schwarze Magier ================= */
  const fight=()=>!!(F&&F.on);
  const inArena=(x,z,m)=>{m=m||0;return x>bx(ARENA.x0)+m&&x<bx(ARENA.x1)-m&&z>bz(ARENA.z0)+m&&z<bz(ARENA.z1)-m;};
  const solidAt=(x,z)=>{const c=cellOf(x,z);return !floorAt(c[0],c[1]);};
  function arenaSpot(minP,maxP){
    for(let t=0;t<50;t++){const x=rnd(bx(ARENA.x0)+3,bx(ARENA.x1)-3),z=rnd(bz(ARENA.z0)+3,bz(ARENA.z1)-3),d=hyp(x-P.x,z-P.z);
      if(d<(minP||0)||d>(maxP||99)||solidAt(x,z)||solidAt(x+1.2,z)||solidAt(x-1.2,z)||solidAt(x,z+1.2)||solidAt(x,z-1.2))continue;return[x,z];}
    return[bx(BOSS_HOME.x),bz(BOSS_HOME.z)];
  }
  function startFight(){
    if(F||!here())return false;
    const d=D();d.fights=(d.fights||0)+1;
    F={on:true,phase:0,z:null,mode:'intro',st:2.6,atkI:0,bx:bx(BOSS_HOME.x),bz:bz(BOSS_HOME.z),tx:0,tz:0,moveT:0,cast:'',orbs:[],whirls:[],rings:[],bolts:[],fakes:[],fakeT:0,dmgK:1,ringHit:false};
    G.banner('Der Schwarze Magier');
    G.toast(d.won?'Der Magier ist zurück! Noch einmal kämpfen?':'Du bist also bis hierher gekommen. Jetzt kämpfst du gegen mich!');
    G.beep(55,1.4,'sawtooth',.09,-10);G.noise(1,.25,200);
    bar(true);return true;
  }
  function spawnBoss(){
    const z=put('SMAG',F.bx,F.bz,BOSS.hits,0,0,{msBoss:1,boss:true,noCorpse:true});z.mul=1;z.atkCd=99;
    F.z=z;F.mode='move';F.st=1.4;F.moveT=0;newTarget();G.puff(F.bx,1.5,F.bz,[.45,.2,.7],30);
    G.toast('Phase 1: '+PHASES[0].name+'. '+PHASES[0].tip);
  }
  function endFight(){
    if(!F)return;
    for(const z of G.zombies)if(z.msBoss||z.msFake||z.msBossMin)z.dead=true;
    F=null;bar(true);
  }
  function newTarget(){const p=arenaSpot(BOSS.dist-2,BOSS.dist+3);F.tx=p[0];F.tz=p[1];F.moveT=rnd(1.4,2.4);}
  const bossDmg=f=>f*(F&&F.phase>=4?BOSS.rage:1);
  function nextPhase(){
    F.phase++;F.mode='shield';F.st=BOSS.shield;F.whirls.length=0;F.bolts.length=0;F.rings.length=0;killFakes();
    F.bx=bx(BOSS_HOME.x);F.bz=bz(BOSS_HOME.z);G.puff(F.bx,1.5,F.bz,[.45,.2,.7],30);
    const ph=PHASES[F.phase];G.banner('Phase '+(F.phase+1)+': '+ph.name);G.toast(ph.tip);
    G.beep(110,.6,'sawtooth',.07,-40);setTimeout(()=>G.beep(82,.8,'sawtooth',.07,-30),250);
    if(F.phase===4){for(let i=0;i<2;i++){const p=arenaSpot(5,14);put('MT2',p[0],p[1],GUARD.MT2.h,GUARD.MT2.d,GUARD_XP,{msBossMin:1});}}
    bar(true);
  }
  function killFakes(){for(const f of F.fakes)if(f.z&&!f.z.dead){f.z.dead=true;G.puff(f.x,1.2,f.z.z,[.45,.2,.7],8);}F.fakes.length=0;}
  function castStart(){
    const list=PHASES[F.phase].atk;let a=list[F.atkI%list.length];F.atkI++;
    if(a==='fake'&&F.fakes.length)a='orb';
    F.cast=a;F.mode='cast';F.st=F.phase>=4?.65:.95;
    G.beep(a==='ring'?660:a==='bolt'?880:a==='whirl'?220:330,F.st,'sine',.05,a==='whirl'?-80:200);
    if(a==='whirl'){const n=F.phase>=4?3:2;for(let i=0;i<n;i++){const p=i===0?[P.x,P.z]:arenaSpot(2,9);F.whirls.push({x:p[0],z:p[1],t:0,warn:1.5,life:3.2,r:2.4,tick:0});}}
    if(a==='bolt'){const n=F.phase>=4?4:3;for(let i=0;i<n;i++){const p=i===0?[P.x,P.z]:[P.x+rnd(-5,5),P.z+rnd(-5,5)];F.bolts.push({x:p[0],z:p[1],t:0,warn:1.2,r:1.8,done:false});}}
  }
  function fireOrbs(x,z,n,spread,frac){
    const a0=Math.atan2(P.x-x,P.z-z);
    for(let i=0;i<n;i++){const a=a0+(i-(n-1)/2)*spread,v=BOSS.orbV*(F.phase>=4?1.2:1);F.orbs.push({x,z,y:1.4,vx:Math.sin(a)*v,vz:Math.cos(a)*v,life:5,home:1,frac});}
  }
  function castDo(){
    const a=F.cast,x=F.bx,z=F.bz;
    if(a==='orb'){fireOrbs(x,z,F.phase>=4?5:3,.28,BOSS.orb);for(const f of F.fakes)if(alive(f.z))fireOrbs(f.x,f.z0,1,0,BOSS.fakeOrb);G.beep(200,.25,'sawtooth',.05,-120);}
    else if(a==='ring'){F.rings.push({x,z,r:.6,t:0,hit:false});G.noise(.5,.3,600);G.beep(990,.3,'square',.05,-600);}
    else if(a==='fake'){
      const spots=[[bx(BOSS_HOME.x),bz(BOSS_HOME.z)]];for(let i=0;i<2;i++)spots.push(arenaSpot(6,14));
      for(let i=spots.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1)),q=spots[i];spots[i]=spots[j];spots[j]=q;}
      F.bx=spots[0][0];F.bz=spots[0][1];G.puff(F.bx,1.4,F.bz,[.45,.2,.7],16);
      for(let i=1;i<spots.length;i++){const s=spots[i],fz=G.spawnFree('SMAGF',s[0],s[1],1,{ms:1,msFake:1,aggro:true,noCorpse:true});fz.max=F.z.max;fz.hp=F.z.hp;fz.mul=0;fz.atkCd=99;
        F.fakes.push({z:fz,x:s[0],z0:s[1]});G.puff(s[0],1.4,s[1],[.45,.2,.7],16);}
      F.fakeT=14;G.beep(400,.5,'sine',.05,-300);
      if(!F.fakeHint){F.fakeHint=true;G.toast('Doppelgänger! Nur der echte Magier wirft einen Schatten.');}
      F.mode='move';F.st=.6;newTarget();return;}
    F.mode='rest';F.st=F.phase>=4?1.1:1.8;
  }
  function bossAI(dt){
    if(!F||!F.on)return;
    const ph=F.phase;
    if(F.mode==='intro'){F.st-=dt;if(F.st<=0)spawnBoss();return;}
    const z=F.z;if(!z||!alive(z))return;
    z.atkCd=99;z.wind=0;
    if(z.frozen>0)return;
    F.st-=dt;
    if(F.mode==='shield'){if(F.st<=0){F.mode='move';F.st=.8;newTarget();}}
    else if(F.mode==='move'){
      F.moveT-=dt;const dx=F.tx-F.bx,dz=F.tz-F.bz,l=hyp(dx,dz),sp=BOSS.speed*(ph>=4?1.3:1)*dt;
      if(l>.1){F.bx+=dx/l*Math.min(l,sp);F.bz+=dz/l*Math.min(l,sp);}
      if(F.moveT<=0||l<.2)newTarget();
      if(F.st<=0)castStart();
    }else if(F.mode==='cast'){if(F.st<=0)castDo();}
    else if(F.mode==='rest'){if(F.st<=0){F.mode='move';F.st=rnd(1.2,2)*(ph>=4?.7:1);newTarget();}}
    /* Trugbilder verschwinden nach einer Weile */
    if(F.fakes.length){F.fakeT-=dt;if(F.fakeT<=0)killFakes();else for(const f of F.fakes)if(f.z&&alive(f.z)){f.z.hp=z.hp;f.z.max=z.max;}}
  }
  function fxUpdate(dt){
    if(!F)return;const S=G.S;
    for(let i=F.orbs.length-1;i>=0;i--){const o=F.orbs[i];o.life-=dt;
      if(o.home>0){o.home-=dt;const a=Math.atan2(o.vx,o.vz),t=Math.atan2(P.x-o.x,P.z-o.z);let da=t-a;while(da>Math.PI)da-=TAU;while(da<-Math.PI)da+=TAU;const na=a+clamp(da,-.7*dt,.7*dt),v=hyp(o.vx,o.vz);o.vx=Math.sin(na)*v;o.vz=Math.cos(na)*v;}
      o.x+=o.vx*dt;o.z+=o.vz*dt;
      if(o.life<=0||solidAt(o.x,o.z)){F.orbs.splice(i,1);G.puff(o.x,o.y,o.z,[.4,.2,.6],5);continue;}
      if(hyp(P.x-o.x,P.z-o.z)<.75&&P.y<o.y+.4){F.orbs.splice(i,1);G.puff(o.x,o.y,o.z,[.4,.2,.6],8);hitP(bossDmg(o.frac),o.x,o.z,7);}}
    for(let i=F.whirls.length-1;i>=0;i--){const w=F.whirls[i];w.t+=dt;
      if(w.t>=w.warn+w.life){F.whirls.splice(i,1);continue;}
      if(w.t<w.warn)continue;
      const dx=w.x-P.x,dz=w.z-P.z,d=hyp(dx,dz);
      if(d<w.r){const pull=3.2*dt/(d||1);P.x+=dx*pull*.5;P.z+=dz*pull*.5;w.tick-=dt;if(w.tick<=0){w.tick=.5;hitP(bossDmg(BOSS.whirl)*.5,w.x,w.z,0);}}}
    for(let i=F.rings.length-1;i>=0;i--){const r=F.rings[i];r.t+=dt;r.r+=8*dt;
      if(r.r>26){F.rings.splice(i,1);continue;}
      const d=hyp(P.x-r.x,P.z-r.z);if(!r.hit&&Math.abs(d-r.r)<.6&&P.y<.55){r.hit=true;hitP(bossDmg(BOSS.ring),r.x,r.z,8);}}
    for(let i=F.bolts.length-1;i>=0;i--){const b=F.bolts[i];b.t+=dt;
      if(!b.done&&b.t>=b.warn){b.done=true;fx.push({k:'b',x:b.x,z:b.z,t:0});G.noise(.35,.35,1600);G.beep(1400,.15,'square',.05,-1200);
        if(hyp(P.x-b.x,P.z-b.z)<b.r)hitP(bossDmg(BOSS.bolt),b.x,b.z,6);}
      if(b.t>=b.warn+.35)F.bolts.splice(i,1);}
    void S;
  }
  function win(){
    const d=D(),first=!d.won,k=first?1:REW.again;
    d.won=true;d.wins=(d.wins||0)+1;
    const S=G.S,lines=[];
    const c=Math.round(REW.coins*k),xp=Math.round(REW.xp*k*G.xpNeed());
    G.addCoins(c);G.gainXp(xp);lines.push('+'+fmt(c)+' Münzen','+'+fmt(xp)+' XP');
    if(first){
      const sh=G.shared;
      if(sh.pass&&sh.pass.addPoints){try{sh.pass.addPoints(REW.pass);lines.push('+'+REW.pass+' Pass-Punkte');}catch(e){err(e);}}
      G.mat('wstein',REW.stones);G.mat('rstein',REW.stones);lines.push('+'+REW.stones+' Waffensteine und +'+REW.stones+' Rüstungssteine');
      if(sh.album){try{sh.album.give('ms_magier',true);sh.album.give('ms_portal',true);lines.push('2 neue Sticker im Album');}catch(e){err(e);}}
    }
    void S;
    for(const z of G.zombies)if(z.msFake||z.msBossMin)z.dead=true;
    F=null;bar(true);G.save();
    G.banner('Der Magier ist besiegt!');
    for(let i=0;i<6;i++)setTimeout(()=>G.beep([523,659,784,1047,784,1047][i],i>=4?.5:.16,'triangle',.06),i*160);
    later.push([1.6,()=>showBox(first?'Masmia ist frei!':'Wieder gewonnen!',
      first?'Der Schwarze Magier ist besiegt. Das Wasser zieht sich zurück. Berzom taucht wieder auf!':'Der Magier ist wieder besiegt. Hier ist eine kleine Belohnung:',
      lines.map(t=>'<div class="msRw">'+G.esc(t)+'</div>').join('')+(first?'<div class="msNote">Im Lager steht jetzt ein Weltenportal. Damit reist du in alle Welten.</div>':''),
      [{t:'Ins Lager',fn:()=>{closeBox();goCamp();}},{t:'Hier bleiben',alt:true,fn:closeBox}])]);
  }

  /* ================= Betreten und Verlassen ================= */
  function canEnter(){
    if(here()||G.state!=='play')return 'x';
    if(!doorOpen()){const n=bossesDone();return 'Die Tempeltür ist versiegelt. Besiege erst alle 6 Unterwasser-Bosse. Dir fehlen noch '+(6-n)+'.';}
    const sh=G.shared;
    if(sh.arena&&sh.arena.active)return 'Bring erst die Arena zu Ende.';
    if(sh.tower&&sh.tower.active)return 'Bring erst den Turm zu Ende.';
    return '';
  }
  function placeCell(c){P.x=bx(c.x);P.z=bz(c.z);P.y=0;P.vy=0;P.yaw=c.yaw||0;P.pitch=0;P.kx=P.kz=0;P.protect=Math.max(P.protect,2);P.sit=null;}
  function enter(){
    const why=canEnter();if(why){if(why!=='x'){G.toast(why);G.SND.no();}return false;}
    const d=D(),S=G.S;
    d.from=S.world;d.in=1;S.maps[idx]=true;
    leaving=true;try{G.travel(idx);}finally{leaving=false;}
    placeCell(START);S.hp=G.maxHp();P.stam=G.stamMax();
    if(!d.seen){d.seen=true;try{G.shared.album&&G.shared.album.give('ms_tempel');}catch(e){}
      later.push([2.2,()=>G.toast('Hier drin gibt es Luft. Lies die Tafel neben dir.')]);}
    return true;
  }
  function goCamp(){
    const from=peek().from,to=mainWorld(from)?from:0;
    leaving=true;try{G.travel(to);}finally{leaving=false;}
    const L=G.LAGER_SPAWN;P.x=L.x;P.z=L.z;P.y=0;P.yaw=L.yaw;P.protect=Math.max(P.protect,3);D().in=0;
  }
  function leave(){
    if(!here())return false;
    endFight();const d=D();d.in=0;
    const h=hubIdx(),u=U(),td=u&&call(()=>u.templeDoor,null);
    if(h>=0&&td){leaving=true;try{G.travel(h);}finally{leaving=false;}P.x=td.x;P.z=td.z+3.6;P.y=0;P.yaw=Math.PI;P.protect=Math.max(P.protect,3);}
    else goCamp();
    G.save();return true;
  }
  function giveBack(){
    const S=G.S;
    for(let i=S.corpses.length-1;i>=0;i--){const c=S.corpses[i];if((c.w||0)!==idx)continue;S.corpses.splice(i,1);
      S.coins+=c.coins||0;if(c.sword>0){if(!S.ownS.includes(c.sword))S.ownS.push(c.sword);if(c.sword>S.sword||!S.sword)S.sword=c.sword;}
      for(const id in c.food){if(G.FOODS[id])G.giveFood(id,c.food[id],true);}}
    if(G.resetSig)G.resetSig();
  }
  function clearAnimals(){try{const p=G.shared.pets;if(p&&p.animals&&p.animals.length)p.animals.length=0;}catch(e){}}

  HOOK.death.push(()=>{
    if(!here())return;
    giveBack();endFight();const d=D();d.deaths=(d.deaths||0)+1;back=true;
    for(let k=0;k<2;k++)mbs[k]=null;
    const e=G.$('deadTxt');if(e)e.textContent='Du bist im Tempel gefallen. Du hast nichts verloren. Gelöste Rätsel und offene Türen bleiben so. Du startest wieder in der Vorhalle.';
  });
  HOOK.respawn.push(()=>{
    if(!back)return;back=false;
    if(!here()){leaving=true;try{G.travel(idx);}finally{leaving=false;}}
    for(const z of G.zombies)if(z.ms)z.dead=true;
    placeCell(START);placeBlocks();try{G.refresh();}catch(e){err(e);}
    later.push([1.2,()=>G.toast('Du bist wieder in der Vorhalle. Dein Fortschritt ist noch da.')]);
  });
  HOOK.world.push(i=>{
    fx.length=0;room='';
    if(i===idx){clearAnimals();D().in=1;G.S.maps[idx]=true;placeBlocks();for(let j=0;j<4;j++)torchT[j]=0;crysNow=[0,0,0];crysTold=false;mbs[0]=mbs[1]=null;}
    else{if(F)F=null;mbs[0]=mbs[1]=null;}
    bar(true);
  });
  HOOK.start.push(()=>{
    const d=D();back=false;F=null;later.length=0;modal='';ov.hidden=true;mbs[0]=mbs[1]=null;
    giveBack();
    if(d.in&&!here()){d.in=0;later.push([2.5,()=>G.toast('Du bist wieder im Lager. Der Tempel Masmia merkt sich deinen Fortschritt.')]);}
    bar(true);
  });

  /* ================= Hooks im Spiel ================= */
  HOOK.incoming.push((dmg,raw,src)=>{
    if(!here())return;
    if(src&&src.msA>0&&!raw)return src.msA*G.maxHp()/Math.max(.2,1-G.armorRed());
    if(raw&&!src)return 0;                         // Wetter und Ähnliches zählt im Tempel nicht
  });
  HOOK.hurt.push((z,d)=>{
    if(!z)return;
    if(z.msFake){z.hp=0;G.floatText(z.x,z.y+3,z.z,'Falsch!','dmg');G.beep(700,.3,'sine',.05,-500);return;}
    if(!z.msBoss||!F)return;
    if(F.mode==='shield'||F.mode==='intro'){z.hp=Math.min(z.max,z.hp+d);G.floatText(z.x,z.y+3.2,z.z,'Schild!','gain');return;}
    if(F.phase<4){const lim=z.max*(1-(F.phase+1)/5);if(z.hp<=lim){z.hp=Math.max(1,lim);nextPhase();}}
    bar(true);
  });
  HOOK.kill.push(z=>{
    if(!z||!z.ms)return;
    if(z.msBoss){win();return;}
    if(z.msMb){const k=z.msMb-1,b=MB[k],d=D();d[b.id]=true;mbs[k]=null;
      for(const q of G.zombies)if(q.msMin&&q.msRoom===b.room&&alive(q))q.dying=.35;
      G.banner(b.name+' besiegt!');G.addCoins(REW.mb);const xp=Math.round(REW.mbXp*G.xpNeed());G.gainXp(xp);
      later.push([1.2,()=>G.toast('+'+fmt(REW.mb)+' Münzen und +'+fmt(xp)+' XP. '+(k===0?'Die Tür im Osten geht auf.':'Eine Truhe ist erschienen.'))]);
      if(k===0)openDoor('C',true);
      for(let i=0;i<4;i++)setTimeout(()=>G.beep([392,523,659,784][i],i===3?.5:.14,'square',.06),i*130);
      d.cleared[b.room]=true;G.save();return;}
    if(z.msRoom&&!z.msMin){const r=z.msRoom;
      if(!G.zombies.some(q=>q!==z&&q.msRoom===r&&!q.msMb&&alive(q))){D().cleared[r]=true;G.toast('Raum geschafft!');}}
  });
  HOOK.zombie.push(z=>{
    if(!z.ms||!here())return;
    if(z.msBoss&&F){z.x=F.bx;z.z=F.bz;z.kx=z.kz=0;z.yaw=Math.atan2(P.x-z.x,P.z-z.z);z.atkCd=99;z.wind=0;z.walk=0;}
    else if(z.msFake&&F){const f=F.fakes.find(q=>q.z===z);if(f){z.x=f.x;z.z=f.z0;}z.kx=z.kz=0;z.yaw=Math.atan2(P.x-z.x,P.z-z.z);z.atkCd=99;z.wind=0;z.walk=0;}
    else if(z.msMb){const s=mbs[z.msMb-1];if(s&&s.mode!=='walk'){z.x=s.cx;z.z=s.cz;z.kx=z.kz=0;z.atkCd=Math.max(z.atkCd,.4);z.wind=0;}}
    else z.aggro=true;
  });

  /* ================= 13.12.: Mehrspieler im Tempel (Kanal 'msm') =================
     Vorher hatte jeder Spieler seinen eigenen Tempel: Türen, Blöcke, Kristalle und Zwischengegner zählten nur auf dem
     eigenen Gerät, die Wächter des Gasts entfernte mp.js. Jetzt ist der Gastgeber der Chef: er schickt offene Türen,
     gelöste Rätsel, Blöcke, Kristalle und Kämpfe. Was der Gastgeber geschafft hat, kommt auch in den Spielstand des Gasts
     (Fortschritt für alle). Gast-Aktionen (Block, Hebel, Kristall, Tür mit eigenem Schlüssel, Endkampf) gehen als Wunsch
     an den Gastgeber. Truhen bleiben für jeden einzeln (jeder bekommt seine Belohnung). Gastgeber weg: allein weiter. */
  const MCH='msm';
  const roleM=()=>{try{const m=G.shared.mp;return m&&m.role||null;}catch(e){return null;}};
  const hostHereM=()=>!!(G.NET&&G.NET.guest)&&here();
  const leadHereM=()=>roleM()==='host'&&here()&&!!(G.NET&&G.NET.remotes&&G.NET.remotes.length);
  function msend(d,latest){try{const m=G.shared.mp;if(m&&m.role&&m.send)m.send(MCH,d,latest?{latest:true}:undefined);}catch(e){}}
  let netM=null,mSig='',mAge=0,mT=0,mHello=0,mSyncT=0;
  function snapM(){const d=peek();
    return{a:'st',o:DIDS.filter(id=>d.open&&d.open[id]).join(''),b1:d.blk1?1:0,b2:d.blk2?1:0,tc:d.torch?1:0,cy:d.crys?1:0,g:(d.goal||[0,0,0]).slice(),cn:crysNow.slice(),
      bl:blocks.map(b=>[b.cx,b.cz]),m:MB.map(b=>d[b.id]?1:0),cl:Object.keys(d.cleared||{}).filter(k=>d.cleared[k]),f:F&&F.on?(F.z&&alive(F.z)?2:1):0,fw:d.wins|0};}
  function pushM(force){
    if(!leadHereM())return;const st=snapM(),sig=JSON.stringify(st);
    if(!force&&sig===mSig&&mAge<1.5)return;mSig=sig;mAge=0;msend(st,!force);
  }
  G.mpChans=G.mpChans||{};
  G.mpChans[MCH]=(d,from)=>{try{mgot(d,from|0);}catch(e){err(e);}};
  function mgot(m,from){
    if(!m||!here())return;
    if(roleM()==='host'){
      if(m.a==='hello'){pushM(true);return;}
      if(m.a!=='act')return;
      if(m.k==='push')push(m.i|0,clamp(m.dx|0,-1,1),clamp(m.dz|0,-1,1),true);
      else if(m.k==='lever')lever(m.j|0,true);
      else if(m.k==='crys')crystal(m.j|0,true);
      else if(m.k==='open'&&DOORS[m.id]&&(DOORS[m.id].kind==='key'||DOORS[m.id].kind==='big')){if(openDoor(String(m.id),true))G.toast('Ein Mitspieler hat eine Tür aufgeschlossen.');}
      else if(m.k==='fight'&&!F){const r=G.NET&&G.NET.remotes&&G.NET.remotes.find(q=>q.id===from);
        /* Vorschlag: der Gastgeber wird in den Thronsaal geholt, der Kampf beginnt für alle */
        if(room!=='T'){const c=r&&roomOfPos(r.x,r.z)==='T'?[r.x,r.z]:[bx(STAIRS[2].to.x),bz(STAIRS[2].to.z)];P.x=c[0];P.z=c[1];P.y=0;P.kx=P.kz=0;P.protect=Math.max(P.protect,2);room='T';G.toast('Ein Mitspieler ist beim Magier. Du wirst in den Thronsaal geholt!');}
        startFight();}
      pushM(true);return;}
    if(m.a==='st'&&hostHereM())applyM(m);
  }
  function applyM(m){
    const d=D(),was=netM;let ref=false;
    for(const id of String(m.o||''))if(DOORS[id]&&!d.open[id]){openDoor(id,true);if(was)G.toast('Ein Mitspieler hat eine Tür geöffnet.');}
    if(m.b1&&!d.blk1){d.blk1=true;ref=true;}if(m.b2&&!d.blk2){d.blk2=true;ref=true;}
    if(m.tc&&!d.torch)d.torch=true;if(m.cy&&!d.crys)d.crys=true;
    /* Türen, die zu einem gelösten Rätsel gehören, gleich mit öffnen (der Gastgeber öffnet sie erst kurz danach) */
    for(const [f,id] of [['b1','G'],['b2','I'],['tc','B'],['cy','H']])if(m[f]&&!d.open[id])openDoor(id,true);
    if(m.m&&m.m[0]&&!d.open.C)openDoor('C',true);
    if(Array.isArray(m.g)&&m.g.length===3)d.goal=m.g.map(v=>clamp(v|0,0,3));
    if(Array.isArray(m.cn))for(let j=0;j<3;j++)crysNow[j]=clamp(m.cn[j]|0,0,3);
    if(Array.isArray(m.bl))blocks.forEach((b,i)=>{const q=m.bl[i];if(!q||solved(b.g))return;const cx=q[0]|0,cz=q[1]|0;
      if(b.cx!==cx||b.cz!==cz){const dx=cx-b.cx,dz=cz-b.cz;b.cx=cx;b.cz=cz;if(Math.abs(dx)+Math.abs(dz)===1){b.ax=-dx*2;b.az=-dz*2;G.beep(90,.18,'triangle',.05,-20);}setBlockSolid(b);ref=true;}});
    if(ref)placeBlocksKeep();
    (m.m||[]).forEach((v,k)=>{const b=MB[k];if(!b||!v||d[b.id])return;d[b.id]=true;d.cleared[b.room]=true;
      if(was&&!was.m[k]){G.banner(b.name+' besiegt!');G.addCoins(REW.mb);const xp=Math.round(REW.mbXp*G.xpNeed());G.gainXp(xp);G.toast('+'+fmt(REW.mb)+' Münzen und +'+fmt(xp)+' XP.');}});
    for(const r of m.cl||[])if(ROOMS[r]&&!d.cleared[r])d.cleared[r]=true;
    /* Magier besiegt beim Gastgeber, während ich im Tempel war: auch mein Sieg */
    if(was&&(m.fw|0)>was.fw&&was.f)win();
    netM={f:m.f|0,fw:m.fw|0,m:(m.m||[]).slice()};mSyncT=0;
  }
  function placeBlocksKeep(){for(const g of[1,2])if(solved(g)){const bs=blocks.filter(b=>b.g===g);bs.forEach((b,k)=>{b.cx=PLATES[g][k][0];b.cz=PLATES[g][k][1];setBlockSolid(b);});}try{G.refresh();}catch(e){err(e);}}
  function netTickM(dt){
    if(hostHereM()){mHello-=dt;mSyncT+=dt;if((!netM||mSyncT>4)&&mHello<=0){mHello=2;msend({a:'hello'});}return;}
    if(netM){netM=null;placeBlocks();try{G.refresh();}catch(e){err(e);}room='';
      G.toast('Der Gastgeber ist nicht mehr im Tempel. Du spielst hier allein weiter, dein Fortschritt bleibt.');}
    if(leadHereM()){
      /* Wächter und Zwischengegner auch dort, wo nur ein Mitspieler ist */
      for(const q of G.NET.remotes){const r=q&&roomOfPos(q.x,q.z);if(r&&r!=='T'&&r!==room)spawnRoom(r);}
      mT+=dt;mAge+=dt;if(mT>=.2){mT=0;pushM(false);}}
  }
  /* 13.12.: auch wenn beim Gastgeber ein Fenster offen ist (HOOK.update ruht), geht der Stand weiter an die Gäste (mods/mp.js ruft G.mpIdle) */
  (G.mpIdle=G.mpIdle||[]).push(dt=>{try{if(leadHereM()){mT+=dt;mAge+=dt;if(mT>=.2){mT=0;pushM(false);}}}catch(e){console.error('Mod-Fehler',e);}});
  function enterRoom(r){
    const d=D();if(!r)return;
    if(!d.visited[r]){d.visited[r]=true;const R=ROOMS[r];if(r!=='R1')G.toast(R.name+(R.f!==3?' ('+FLOORS[R.f]+')':''));}
    /* 13.12.: Gast mit Gastgeber im Tempel: Wächter, Zwischengegner und Magier kommen vom Gastgeber */
    if(hostHereM()){if(r==='T'&&!d.won&&!(netM&&netM.f))msend({a:'act',k:'fight'});return;}
    if(r==='T'){if(!F&&!d.won)startFight();return;}
    spawnRoom(r);
  }
  function spawnRoom(r){
    const d=D(),n=ROOM_GUARDS[r];
    if(n&&!d.cleared[r]&&!G.zombies.some(z=>z.msRoom===r&&alive(z))){
      for(let i=0;i<n;i++){const p=freeSpot(r,6),k=i%2?'MT2':'MT1';put(k,p[0],p[1],GUARD[k].h,GUARD[k].d,GUARD_XP,{msRoom:r});}}
    MB.forEach((b,k)=>{if(b.room===r&&!d[b.id]&&!mbs[k]&&!G.zombies.some(z=>z.msMb===k+1&&alive(z)))later.push([.8,()=>{if(here()&&(room===r||leadHereM())&&!mbs[k]&&!D()[b.id]&&!G.zombies.some(z=>z.msMb===k+1&&alive(z)))spawnMb(k);}]);});
  }

  HOOK.update.push(dt=>{
    if(G.state!=='play')return;
    for(let i=0;i<later.length;i++){const l=later[i];l[0]-=dt;if(l[0]<=0){later.splice(i--,1);try{l[1]();}catch(e){err(e);}}}
    for(let i=fx.length-1;i>=0;i--){fx[i].t+=dt;if(fx[i].t>=.5)fx.splice(i,1);}
    if(!here()){
      hintT-=dt;
      if(hintT<=0){hintT=.5;const h=hubIdx();if(h>=0&&G.S.world===h){const td=templeDoor();if(td&&hyp(P.x-td.x,P.z-td.z)<8&&!peek().hubHint){D().hubHint=true;
        G.toast(doorOpen()?'Die Tempeltür von Masmia ist offen!':'Eine versiegelte Tempeltür. Die sechs Lichter zeigen, wie viele Unterwasser-Bosse besiegt sind.');}}}
      itemsUpdate();return;
    }
    /* Stimmung im Tempel: blaugrün und dämmrig, Tag und Nacht spielen keine Rolle */
    MOD.fog[0]=FOG[0];MOD.fog[1]=FOG[1];for(let j=0;j<3;j++){MOD.sky[j]=SKY[j];MOD.light[j]=LIGHT[j];}
    {const u=U();if(u&&u.air&&u.air.fill){try{u.air.fill(u.air.max?u.air.max():999);}catch(e){}}}
    for(const z of G.zombies)if(!z.ms&&!z.net&&!z.dead)z.dead=true;
    const r=roomOfPos(P.x,P.z);if(r&&r!==room){room=r;enterRoom(r);}
    netTickM(dt);
    /* Fackeln */
    const d=peek();
    if(!d.torch)for(let j=0;j<4;j++)if(torchT[j]>0){torchT[j]-=dt;if(torchT[j]<=0){torchT[j]=0;G.beep(160,.25,'sine',.04,-60);if(room==='R2')G.toast('Eine Fackel ist ausgegangen! Sei schneller.');}}
    /* Blöcke schieben durch Dagegenlaufen */
    const fxw=Math.sin(P.yaw),fzw=-Math.cos(P.yaw);
    for(const b of blocks){
      if(b.ax||b.az){const k=Math.exp(-14*dt);b.ax*=k;b.az*=k;if(Math.abs(b.ax)<.02)b.ax=0;if(Math.abs(b.az)<.02)b.az=0;}
      if(solved(b.g)||roomAt(b.cx,b.cz)!==room){b.touch=0;continue;}
      const x0=bx(b.cx)+.05,x1=bx(b.cx)+1.95,z0=bz(b.cz)+.05,z1=bz(b.cz)+1.95,ex=P.x-clamp(P.x,x0,x1),ez=P.z-clamp(P.z,z0,z1);
      if(P.moving&&hyp(ex,ez)<.6){let dx=0,dz=0;if(Math.abs(ex)>Math.abs(ez))dx=ex<0?1:-1;else dz=ez<0?1:-1;
        if(dx*fxw+dz*fzw>.6){b.touch+=dt;if(b.touch>.35){b.touch=0;push(b.i,dx,dz);}}else b.touch=0;}
      else b.touch=0;
    }
    for(let k=0;k<2;k++)mbAI(k,dt);
    bossAI(dt);fxUpdate(dt);
    if(F&&F.on&&room!=='T'){endFight();G.toast('Du bist geflohen. Der Magier wartet im Thronsaal auf dich.');}
    /* Blasen */
    if(Math.random()<dt*6&&bubbles.length<26)bubbles.push({x:P.x+rnd(-9,9),z:P.z+rnd(-9,9),y:0,v:rnd(.6,1.3),s:rnd(.04,.1)});
    for(let i=bubbles.length-1;i>=0;i--){const b=bubbles[i];b.y+=b.v*dt;if(b.y>6)bubbles.splice(i,1);}
    itemsUpdate();
  });

  /* ================= Dinge zum Benutzen ================= */
  function templeDoor(){const u=U(),t=u&&call(()=>u.templeDoor,null);return t&&typeof t.x==='number'&&typeof t.z==='number'?t:null;}
  const IT_HUB={id:'masmiaDoor',x:-999,z:-999,r:3.4,txt:'',tt:'',use(){hubDoor();}};
  const IT_PORTAL={id:'masmiaPortal',x:-999,z:-999,r:3.4,txt:'Rechtsklick: Weltenportal benutzen',tt:'Antippen: Weltenportal',use(){openPortal();}};
  const IT_EXIT={id:'masmiaExit',x:bx(EXIT.x),z:bz(EXIT.z),r:2.6,txt:'Rechtsklick: Tempel verlassen',tt:'Antippen: Tempel verlassen',use(){leave();}};
  const IT_SIGN={id:'masmiaSign',x:bx(SIGN.x),z:bz(SIGN.z),r:2.6,txt:'Rechtsklick: Tafel lesen',tt:'Antippen: Tafel lesen',use(){readSign();}};
  const IT_TORCH=TORCHES.map((t,j)=>({id:'masmiaTorch'+j,x:bx(t[0])+1,z:bz(t[1])+1,r:2.4,txt:'Rechtsklick: Fackel anzünden',tt:'Antippen: Fackel anzünden',use(){torch(j);}}));
  const IT_CRYS=CRYS.map((c,j)=>({id:'masmiaCrys'+j,x:bx(c[0])+1,z:bz(c[1])+1,r:2.3,txt:'',tt:'',use(){crystal(j);}}));
  const IT_CHEST=CHESTS.map((c,i)=>({id:'masmiaChest'+i,x:-999,z:-999,r:2.4,txt:'Rechtsklick: Truhe öffnen',tt:'Antippen: Truhe öffnen',use(){openChest(i);}}));
  const IT_DOOR=DIDS.map(id=>({id:'masmiaDoor'+id,x:-999,z:-999,r:3.3,txt:'',tt:'',use(){useDoor(id);}}));
  const IT_STAIR=STAIRS.map((s,i)=>({id:'masmiaStair'+i,x:bx(s.x),z:bz(s.z),r:2.6,txt:'Rechtsklick: '+s.txt,tt:'Antippen: '+s.txt,use(){stairs(i);}}));
  const IT_BLOCK=blocks.map(b=>({id:'masmiaBlock'+b.i,x:-999,z:-999,r:2.6,txt:'Rechtsklick: Block schieben',tt:'Antippen: Block schieben',use(){pushFrom(b.i);}}));
  const IT_LEVER=LEVERS.map((L,k)=>({id:'masmiaLever'+k,x:bx(L.x),z:bz(L.z),r:2.2,txt:'Rechtsklick: Hebel (Blöcke zurück an den Anfang)',tt:'Antippen: Hebel (Blöcke zurück)',use(){lever(k);}}));
  const IT_AGAIN={id:'masmiaAgain',x:-999,z:-999,r:2.8,txt:'Rechtsklick: Noch einmal gegen den Magier kämpfen',tt:'Antippen: Noch einmal kämpfen',use(){startFight();}};
  const LIST_IN=[IT_EXIT,IT_SIGN,...IT_TORCH,...IT_CRYS,...IT_CHEST,...IT_DOOR,...IT_STAIR,...IT_BLOCK,...IT_LEVER,IT_AGAIN];
  function itemsUpdate(){
    const d=peek(),w=G.S.world;
    if(w===idx){
      IT_CHEST.forEach((it,i)=>{const c=CHESTS[i],v=!d.chest[i]&&chestShown(i);it.x=v?bx(c.x):-999;it.z=v?bz(c.z):-999;});
      IT_DOOR.forEach((it,k)=>{const id=DIDS[k],op=!!d.open[id];it.x=op?-999:DC[id].x;it.z=op?-999:DC[id].z;const kd=DOORS[id].kind;
        it.txt=kd==='key'?'Rechtsklick: Tür aufschließen'+(d.keys?' ('+d.keys+' Schlüssel)':''):kd==='big'?'Rechtsklick: Magiertor öffnen':'Rechtsklick: Tür ansehen';
        it.tt=kd==='key'?'Antippen: Tür aufschließen':kd==='big'?'Antippen: Magiertor':'Antippen: Tür ansehen';});
      IT_BLOCK.forEach((it,k)=>{const b=blocks[k],v=!solved(b.g)&&roomAt(b.cx,b.cz)===room;it.x=v?bx(b.cx)+1:-999;it.z=v?bz(b.cz)+1:-999;});
      IT_TORCH.forEach((it,j)=>{it.txt=d.torch||torchT[j]>0?'Die Fackel brennt':'Rechtsklick: Fackel anzünden';it.tt=d.torch||torchT[j]>0?'Die Fackel brennt':'Antippen: Fackel anzünden';});
      IT_CRYS.forEach((it,j)=>{it.txt='Rechtsklick: Kristall drehen (jetzt '+CNAME[crysNow[j]]+')';it.tt='Antippen: Kristall ('+CNAME[crysNow[j]]+')';});
      const ag=d.won&&!F;IT_AGAIN.x=ag?bx(BOSS_HOME.x):-999;IT_AGAIN.z=ag?bz(BOSS_HOME.z):-999;
    }else{
      const td=templeDoor(),h=hubIdx();
      if(td&&w===h){IT_HUB.x=td.x;IT_HUB.z=td.z+1.2;const o=doorOpen();IT_HUB.txt=o?'Rechtsklick: Tempel Masmia betreten':'Rechtsklick: Versiegelte Tempeltür ('+bossesDone()+' von 6)';IT_HUB.tt=o?'Antippen: Tempel Masmia betreten':'Antippen: Versiegelte Tür';}
      else{IT_HUB.x=IT_HUB.z=-999;}
      if(portal&&d.won){IT_PORTAL.x=portal.x+1.2;IT_PORTAL.z=portal.z;}else IT_PORTAL.x=IT_PORTAL.z=-999;
    }
  }
  function hubDoor(){
    if(doorOpen())return enter();
    const n=bossesDone();G.toast('Die Tür ist versiegelt. Besiege erst alle 6 Unterwasser-Bosse. Dir fehlen noch '+(6-n)+'.');G.SND.no();return false;
  }
  function stairs(i){
    const s=STAIRS[i];if(!s||!here())return false;
    if(F&&F.on&&s.room==='T'){endFight();G.toast('Du bist geflohen. Der Magier wartet im Thronsaal auf dich.');}
    placeCell(s.to);room='';G.beep(s.up?440:330,.12,'triangle',.05,s.up?220:-120);
    return true;
  }
  function readSign(){
    showBox('Tempel Masmia','Auf der alten Steintafel steht:',
      '<div class="msRw">Hinter diesen Türen wartet der Schwarze Magier.</div>'+
      '<div class="msRw">Löse die Rätsel. Finde die Schlüssel. Die Tempelkarte zeigt dir alle Räume.</div>'+
      '<div class="msRw">Fällst du, wachst du hier wieder auf. Was du geschafft hast, bleibt geschafft.</div>'+
      '<div class="msNote">Blöcke schiebst du, indem du dagegen läufst oder sie antippst.</div>',[{t:'Los geht es',fn:closeBox}]);
  }
  HOOK.interact.push(w=>{itemsUpdate();if(w===idx)return LIST_IN;const out=[];if(w===hubIdx())out.push(IT_HUB);if(mainWorld(w))out.push(IT_PORTAL);return out;});

  /* ================= Hindernisse ================= */
  const solById={};let portal=null;
  const PORTAL_CANDS=[[22,69.6],[14.6,64.8],[23.6,60.6],[10.2,65.6],[17.5,71.2]];
  HOOK.solids.push((add,world)=>{
    for(const k in solById)delete solById[k];
    for(const b of blocks)b.solid=null;
    if(world===idx){
      const o={opaque:true};
      for(const r of WALLBOX)add(bx(r[0]),bz(r[1]),bx(r[2]+1),bz(r[3]+1),6,o);
      const d=peek();
      for(const id of DIDS){const c=DC[id];const s=add(c.x0,c.z0,c.x1,c.z1,6,{opaque:true});if(d.open[id])s.dead=true;solById[id]=s;}
      for(const b of blocks){b.solid=add(0,0,0,0,1.9,{opaque:true});setBlockSolid(b);}
      for(const t of TORCHES)add(bx(t[0])+.65,bz(t[1])+.65,bx(t[0])+1.35,bz(t[1])+1.35,1.4);
      for(const c of CRYS)add(bx(c[0])+.6,bz(c[1])+.6,bx(c[0])+1.4,bz(c[1])+1.4,1.6);
      add(bx(EXIT.x)-.5,bz(EXIT.z)-.5,bx(EXIT.x)+.5,bz(EXIT.z)+.5,1.3);
      add(bx(THRONE.x)-1.6,bz(THRONE.z)-1,bx(THRONE.x)+1.6,bz(THRONE.z)+.6,3);
      return;
    }
    const h=hubIdx(),td=templeDoor();
    if(world===h&&td)add(td.x-3,td.z-3,td.x+3,td.z-.4,7,{opaque:true});
    portal=null;
    if(mainWorld(world)&&peek().won){
      const L=G.LAGER_SPAWN;
      for(const c of PORTAL_CANDS){const x=c[0],z=c[1];if(!G.inLager(x,z)||hyp(x-L.x,z-L.z)<3)continue;let ok=true;
        for(const s of G.solids){if(s.dead||s.top<.5)continue;if(x+1.6>s.x0&&x-1.6<s.x1&&z+2.4>s.z0&&z-2.4<s.z1){ok=false;break;}}
        if(ok){portal={x,z};break;}}
      if(!portal)portal={x:22,z:69.6};
      add(portal.x-.3,portal.z-1.75,portal.x+.3,portal.z+1.75,4.2);
    }
  });

  /* ================= Aussehen ================= */
  const C={wall:[.4,.54,.6],wall2:[.33,.46,.52],floor:[.56,.66,.7],floor2:[.48,.58,.64],tfloor:[.36,.3,.46],tfloor2:[.3,.24,.4],gold:[.96,.77,.19],
    dark:[.05,.06,.09],wood:[.45,.3,.16],shell:[.95,.82,.86],coral:[1,.45,.4],glow:[.45,.95,1],purple:[.5,.25,.8],red:[.95,.2,.16]};
  function drawTemple(m,w){
    const st=G.T_STEIN,h=G.hash;
    /* Boden je Feld, Thronsaal dunkler */
    for(const k of RIDS){const r=ROOMS[k].r,t=k==='T';for(let z=r[1];z<=r[3];z++)for(let x=r[0];x<=r[2];x++){const v=.9+.14*h(x,z),c=(x+z)%2?(t?C.tfloor:C.floor):(t?C.tfloor2:C.floor2);
      m.top(bx(x),bz(z),bx(x)+2,bz(z)+2,.02,[c[0]*v,c[1]*v,c[2]*v],1,st);}}
    for(const c of OPEN_CELLS)m.top(bx(c[0]),bz(c[1]),bx(c[0])+2,bz(c[1])+2,.02,C.floor2,1,st);
    for(const id of DIDS)for(const c of DOORS[id].c)m.top(bx(c[0]),bz(c[1]),bx(c[0])+2,bz(c[1])+2,.02,[.42,.5,.55],1,st);
    /* Teppich im Thronsaal */
    m.top(bx(15.6),bz(23),bx(18.4),bz(37),.04,[.32,.1,.2]);m.top(bx(15.8),bz(23),bx(18.2),bz(37),.05,[.45,.12,.25]);
    /* Wände */
    for(const e of EDGE){const x=bx(e[0]),z=bz(e[1]),pil=e[1]>=1&&e[1]<CH-1&&e[0]>=1&&e[0]<CW-1&&floorAt(e[0]-1,e[1])&&floorAt(e[0]+1,e[1])&&floorAt(e[0],e[1]-1)&&floorAt(e[0],e[1]+1);
      for(let y=0;y<2;y++){const v=.82+.2*h(e[0]*3+y,e[1]*7+y),c=y?C.wall:C.wall2;m.box(null,x,y?2.5:-.3,z,x+2,y?5:2.5,z+2,[c[0]*v,c[1]*v,c[2]*v],1,st);}
      m.box(null,x-.05,5,z-.05,x+2.05,5.35,z+2.05,pil?[.62,.55,.42]:[.3,.4,.45],1,st);
      if((e[0]*7+e[1]*3)%9===0)for(const q of[[0,1],[1,0],[0,-1],[-1,0]]){if(!floorAt(e[0]+q[0],e[1]+q[1]))continue;
        const lx=x+1+q[0]*1.03,lz=z+1+q[1]*1.03;m.box(null,lx-.16,2.8,lz-.16,lx+.16,3.3,lz+.16,C.glow);}}
    /* Türen (nur geschlossene) */
    const d=peek();
    for(const id of DIDS){if(d.open[id])continue;const c=DC[id],dd=DOORS[id],alongX=c.x1-c.x0>c.z1-c.z0,cx=c.x,cz=c.z;
      const slab=(a,b,y0,y1,col)=>{if(alongX)m.box(null,c.x0+a,y0,cz-b,c.x1-a,y1,cz+b,col);else m.box(null,cx-b,y0,c.z0+a,cx+b,y1,c.z1-a,col);};
      if(dd.kind==='key'){slab(0,.35,0,5,[.5,.34,.16]);slab(.3,.4,.2,4.6,[.62,.44,.22]);
        for(const s of[-1,1])if(alongX)m.box(null,cx-.25,1.6,cz+s*.41-.03,cx+.25,2.4,cz+s*.41+.03,C.gold);else m.box(null,cx+s*.41-.03,1.6,cz-.25,cx+s*.41+.03,2.4,cz+.25,C.gold);
        for(const s of[-1,1])if(alongX)m.box(null,cx-.06,1.75,cz+s*.45-.02,cx+.06,2.1,cz+s*.45+.02,C.dark);else m.box(null,cx+s*.45-.02,1.75,cz-.06,cx+s*.45+.02,2.1,cz+.06,C.dark);}
      else if(dd.kind==='big'){slab(0,.4,0,5,[.12,.08,.16]);slab(.4,.45,.3,4.5,[.22,.12,.3]);
        for(const s of[-1,1]){if(alongX){m.box(null,cx-.5,1.4,cz+s*.46-.04,cx+.5,2.8,cz+s*.46+.04,C.gold);m.box(null,cx-.12,1.8,cz+s*.5-.02,cx+.12,2.3,cz+s*.5+.02,C.dark);}
          else{m.box(null,cx+s*.46-.04,1.4,cz-.5,cx+s*.46+.04,2.8,cz+.5,C.gold);m.box(null,cx+s*.5-.02,1.8,cz-.12,cx+s*.5+.02,2.3,cz+.12,C.dark);}}}
      else{slab(0,.45,0,5,[.36,.42,.46]);
        for(let y=.5;y<4.8;y+=1.1)slab(.1,.47,y,y+.08,[.26,.3,.34]);
        for(const s of[-1,1])if(alongX)m.box(null,cx-.4,2,cz+s*.48-.03,cx+.4,2.8,cz+s*.48+.03,dd.col);else m.box(null,cx+s*.48-.03,2,cz-.4,cx+s*.48+.03,2.8,cz+.4,dd.col);}}
    /* Treppen */
    for(const s of STAIRS){const x=bx(s.x),z=bz(s.z),dn=!s.up;
      for(let i=0;i<4;i++){const y=dn?.0:i*.3,y1=dn?.06:(i+1)*.3,zz=s.z>20&&!s.up?z-.9+i*.45:z+1-i*.45;
        m.box(null,x-1.6,y,Math.min(zz,zz+.45),x+1.6,y1+(dn?0:0),Math.max(zz,zz+.45),dn?[.08,.1,.14]:[.6-i*.04,.66-i*.04,.7-i*.03],1,st);}
      if(dn)m.box(null,x-1.7,0,z-1.2,x+1.7,.05,z+1.2,[.05,.07,.1]);}
    /* Ausgangsstein und Tafel */
    {const x=bx(EXIT.x),z=bz(EXIT.z);m.box(null,x-.5,0,z-.5,x+.5,.15,z+.5,[.3,.34,.36]);m.box(null,x-.38,.15,z-.38,x+.38,1.25,z+.38,[.2,.26,.3]);}
    {const x=bx(SIGN.x),z=bz(SIGN.z);m.box(null,x-.06,0,z-.06,x+.06,1,z+.06,C.wood);m.box(null,x-.6,1,z-.08,x+.6,1.7,z+.08,[.55,.58,.6],1,st);
      for(let i=0;i<3;i++)m.box(null,x-.45,1.15+i*.17,z+.08,x+.45,1.2+i*.17,z+.1,[.25,.28,.3]);}
    /* Fackelbecken und Kristallsockel */
    for(const t of TORCHES){const x=bx(t[0])+1,z=bz(t[1])+1;m.box(null,x-.2,0,z-.2,x+.2,1.05,z+.2,[.32,.32,.34],1,st);m.box(null,x-.38,1.05,z-.38,x+.38,1.3,z+.38,[.25,.22,.2]);}
    for(const c of CRYS){const x=bx(c[0])+1,z=bz(c[1])+1;m.box(null,x-.4,0,z-.4,x+.4,.5,z+.4,[.4,.45,.5],1,st);}
    /* Platten */
    for(const g of[1,2])for(const p of PLATES[g]){const x=bx(p[0]),z=bz(p[1]);m.box(null,x+.15,0,z+.15,x+1.85,.06,z+1.85,[.3,.34,.38]);}
    /* Hebel-Sockel */
    for(const L of LEVERS){const x=bx(L.x),z=bz(L.z);m.box(null,x-.25,0,z-.25,x+.25,.4,z+.25,[.35,.35,.38],1,st);}
    /* Thron */
    {const x=bx(THRONE.x),z=bz(THRONE.z);m.box(null,x-1.6,0,z-1,x+1.6,.5,z+.6,[.2,.12,.26]);m.box(null,x-1.2,.5,z-1,x+1.2,1.3,z+.4,[.28,.16,.36]);
      m.box(null,x-1.2,1.3,z-1,x+1.2,4.4,z-.6,[.22,.12,.3]);m.box(null,x-1.4,4.4,z-1,x+1.4,4.8,z-.6,C.gold);for(const s of[-1,1])m.box(null,x+s*1.2-.2,.5,z-1,x+s*1.2+.2,2,z+.4,[.18,.1,.24]);}
    /* Muscheln und Korallen als Schmuck in den Ecken */
    for(const k of RIDS){if(k==='T')continue;const r=ROOMS[k].r;
      for(const q of[[r[0],r[1]],[r[2],r[3]]]){const x=bx(q[0])+1,z=bz(q[1])+1,v=G.hash(q[0],q[1]);if(blockAt(q[0],q[1])>=0||DOOR_AT[q[0]+','+q[1]])continue;
        if(v<.5){m.box(null,x-.15,0,z-.15,x+.15,1.2,z+.15,C.coral);m.box(null,x-.5,.7,z-.08,x+.5,.85,z+.08,C.coral);m.box(null,x-.5,.85,z-.08,x-.35,1.3,z+.08,C.coral);m.box(null,x+.35,.85,z-.08,x+.5,1.1,z+.08,C.coral);}
        else{m.box(null,x-.4,0,z-.3,x+.4,.25,z+.3,C.shell);m.box(null,x-.3,.25,z-.25,x+.3,.4,z+.2,[.98,.88,.9]);}}}
    void w;
  }
  function drawHubDoor(m,td){
    const st=G.T_STEIN,x=td.x,z=td.z;
    m.box(null,x-3,0,z-3,x+3,6.4,z-.6,[.32,.44,.5],1,st);
    for(const s of[-1,1]){m.box(null,x+s*2.4-.45,0,z-.8,x+s*2.4+.45,6,z-.2,[.45,.58,.62],1,st);m.box(null,x+s*2.4-.6,6,z-.9,x+s*2.4+.6,6.4,z-.1,[.62,.55,.42],1,st);}
    m.box(null,x-3.2,6.4,z-3.2,x+3.2,7,z-.1,[.38,.5,.56],1,st);
    for(let i=0;i<3;i++){const s=2.2-i*.6;m.box(null,x-s,7+i*.5,z-2.6,x+s,7.5+i*.5,z-.5,i%2?[.36,.46,.52]:[.44,.56,.6],1,st);}
    m.box(null,x-1.6,0,z-.66,x+1.6,4,z-.6,[.1,.12,.16]);                   // Türöffnung
    m.box(null,x-1.8,4,z-.7,x+1.8,4.3,z-.5,[.62,.55,.42],1,st);
  }
  function drawPortalFrame(m){
    if(!portal)return;const x=portal.x,z=portal.z,f=[.18,.42,.52],g=C.gold;
    m.box(null,x-.3,0,z-1.75,x+.3,4.4,z-1.15,f);m.box(null,x-.3,0,z+1.15,x+.3,4.4,z+1.75,f);m.box(null,x-.3,3.7,z-1.15,x+.3,4.4,z+1.15,f);
    m.box(null,x-.35,4.4,z-1.9,x+.35,4.65,z+1.9,g);m.box(null,x-.5,0,z-2,x+1.3,.12,z+2,[.25,.5,.6]);
    for(const s of[-1,1])m.box(null,x-.36,1.6,z+s*1.45-.12,x+.36,2.1,z+s*1.45+.12,C.shell);
  }
  HOOK.stat.push((m,w,world)=>{
    if(world===idx){drawTemple(m,w);return;}
    const td=templeDoor();if(world===hubIdx()&&td)drawHubDoor(m,td);
    if(mainWorld(world)&&peek().won)drawPortalFrame(m);
  });

  /* Figuren-Schmuck: Hut und Stab für den Magier, Muschel für den Koloss, Helm für den Ritter */
  /* runde Warnzeichen am Boden: Ring aus kleinen Stücken und eine Scheibe aus Streifen */
  function ring(mesh,x,z,r,col,al,y){const n=Math.max(14,Math.min(40,Math.round(r*7))),len=r*TAU/n*.56;
    for(let i=0;i<n;i++){const a=i/n*TAU;mesh.box(M.mul(M.tr(x+Math.cos(a)*r,y||.07,z+Math.sin(a)*r),M.ry(-a)),-.1,0,-len,.1,.05,len,col,al);}}
  function disc(mesh,x,z,r,col,al,y){if(r<=.05)return;const n=8,h=2*r/n,yy=y||.05;
    for(let i=0;i<n;i++){const zm=-r+h*(i+.5),hw=Math.sqrt(Math.max(0,r*r-zm*zm));mesh.box(null,x-hw,yy,z-r+h*i,x+hw,yy+.03,z-r+h*(i+1),col,al);}}
  function drawExtras(dyn,dynT,t){
    for(const z of G.zombies){if(!z.ms||z.dead)continue;const k=z.t.k;if(k!=='SMAG'&&k!=='SMAGF'&&k!=='MKOL'&&k!=='MRIT')continue;
      const s=(z.grow||1)*(z.t.size||1)*(z.dying>0?Math.max(.05,z.dying/.35):1),mm=M.mul(M.tr(z.x,z.y,z.z),M.ry(z.yaw));
      if(k==='SMAG'||k==='SMAGF'){
        dyn.box(mm,-.34*s,.25*s,-.22*s,.34*s,1.1*s,.22*s,[.08,.05,.12]);                   // Umhang unten
        dyn.box(mm,-.36*s,2.0*s,-.36*s,.36*s,2.08*s,.36*s,[.12,.08,.18]);                 // Hutkrempe
        for(let i=0;i<4;i++){const q=.24-i*.055;dyn.box(mm,-q*s,(2.08+i*.17)*s,-q*s,q*s,(2.25+i*.17)*s,q*s,i%2?[.16,.1,.24]:[.1,.06,.16]);}
        dyn.box(mm,.44*s,.1*s,.1*s,.5*s,2.3*s,.16*s,[.25,.18,.12]);                     // Stab
        const casting=F&&(F.mode==='cast'||F.mode==='shield'),gl=casting?1:.5+.2*Math.sin(t*4);
        dyn.box(mm,.38*s,2.3*s,.04*s,.56*s,2.48*s,.22*s,lit([.7,.35,1],gl));
        if(k==='SMAG'&&!(z.dying>0))dynT.box(null,z.x-.75*s,.03,z.z-.75*s,z.x+.75*s,.06,z.z+.75*s,[0,0,0],.55);   // nur der echte wirft einen Schatten
        if(k==='SMAG'&&F&&F.mode==='shield'){const r=1.3*s;dynT.box(null,z.x-r*.6,z.y,z.z-r*.6,z.x+r*.6,z.y+r*2.1,z.z+r*.6,lit([.6,.4,1]),.25+.1*Math.sin(t*8));}
        if(k==='SMAG'&&F&&F.phase>=4)dynT.box(null,z.x-.8*s,.1,z.z-.8*s,z.x+.8*s,.14+.05*Math.sin(t*10),z.z+.8*s,lit([1,.15,.1]),.35);
      }else if(k==='MKOL'){
        dyn.box(mm,-.5*s,.9*s,-.55*s,.5*s,1.6*s,-.25*s,C.shell);for(let i=-2;i<=2;i++)dyn.box(mm,(i*.2-.03)*s,.9*s,-.58*s,(i*.2+.03)*s,1.62*s,-.54*s,[.85,.62,.68]);
      }else if(k==='MRIT'){
        dyn.box(mm,-.3*s,1.98*s,-.3*s,.3*s,2.12*s,.3*s,[.1,.1,.14]);dyn.box(mm,-.04*s,2.12*s,-.3*s,.04*s,2.4*s,.1*s,[.55,.2,.75]);
        dyn.box(mm,.4*s,.6*s,.15*s,.46*s,1.9*s,.21*s,[.55,.5,.7]);dyn.box(mm,.3*s,.55*s,.1*s,.56*s,.62*s,.26*s,[.3,.3,.35]);}
    }
  }
  HOOK.render.push((dyn,dynT)=>{
    const t=G.time,w=G.S.world;
    if(w!==idx){
      const td=templeDoor();
      if(w===hubIdx()&&td&&hyp(P.x-td.x,P.z-td.z)<90){const n=bossesDone(),o=doorOpen(),x=td.x,z=td.z;
        /* Siegel: sechs Lichter, eins je besiegtem Boss */
        for(let i=0;i<6;i++){const a=i/6*TAU-Math.PI/2,lx=x+Math.cos(a)*1.05,ly=2.1+Math.sin(a)*1.05,on=o||i<n;dyn.box(null,lx-.14,ly-.14,z-.56,lx+.14,ly+.14,z-.48,on?lit([.5,1,1],.8+.2*Math.sin(t*3+i)):[.15,.18,.2]);}
        if(o)dynT.box(null,x-1.5,.05,z-.5,x+1.5,3.95,z-.46,lit([.4,.9,1],.7+.3*Math.sin(t*2)),.4);
        else{dyn.box(null,x-.3,1.8,z-.56,x+.3,2.4,z-.48,[.35,.3,.42]);for(let i=0;i<4;i++)dyn.box(null,x-1.5+i*.95,0,z-.56,x-1.38+i*.95,4,z-.5,[.3,.34,.38]);}}
      if(portal&&peek().won&&mainWorld(w)&&hyp(P.x-portal.x,P.z-portal.z)<60){const x=portal.x,z=portal.z;
        dynT.box(null,x-.08,.12,z-1.15,x+.08,3.7,z+1.15,lit([.3,.85,1],.7+.3*Math.sin(t*2.5)),.55);
        for(let i=0;i<3;i++){const u=(t*.4+i/3)%1;dynT.box(null,x-.1,.2+u*3.4,z-1.05,x+.1,.32+u*3.4,z+1.05,lit([1,.9,.5]),.5*(1-u));}}
      return;
    }
    const d=peek();
    /* Fackeln */
    TORCHES.forEach((q,j)=>{const x=bx(q[0])+1,z=bz(q[1])+1,on=d.torch||torchT[j]>0;if(!on)return;
      const f=.85+.15*Math.sin(t*9+j),low=!d.torch&&torchT[j]<4&&Math.sin(t*14)>0;
      dyn.box(null,x-.28*f,1.3,z-.28*f,x+.28*f,1.3+.55*f,z+.28*f,lit(low?[.7,.3,.1]:[1,.55,.15]));dyn.box(null,x-.13,1.35,z-.13,x+.13,1.6+.45*f,z+.13,lit([1,.92,.45]));});
    /* Kristalle und Wandbild */
    CRYS.forEach((q,j)=>{const x=bx(q[0])+1,z=bz(q[1])+1,c=CCOL[d.crys?d.goal[j]:crysNow[j]],b=.85+.15*Math.sin(t*2.5+j),mm=M.mul(M.tr(x,1.05+.08*Math.sin(t*1.6+j),z),M.ry(t*.7+j));
      dyn.box(mm,-.22,-.45,-.22,.22,.45,.22,lit(c,b));dynT.box(mm,-.32,-.3,-.32,.32,.3,.32,lit(c),.3);});
    {const x=bx(MURAL.x),z=bz(MURAL.z)+.04;dyn.box(null,x-2.4,1.6,z,x+2.4,3.6,z+.06,[.62,.56,.44]);dyn.box(null,x-2.25,1.75,z+.06,x+2.25,3.45,z+.08,[.24,.2,.16]);
      for(let j=0;j<3;j++){const cx=x-1.5+j*1.5,c=CCOL[d.goal[j]];dyn.box(null,cx-.4,2.15,z+.08,cx+.4,3.05,z+.12,lit(c,.95));dyn.box(null,cx-.1,1.85,z+.08,cx+.1,2.05,z+.11,[.7,.62,.4]);}}
    /* Platten (leuchten, wenn ein Block darauf steht) */
    for(const g of[1,2])for(const p of PLATES[g]){const x=bx(p[0]),z=bz(p[1]),on=blocks.some(b=>b.g===g&&b.cx===p[0]&&b.cz===p[1]&&!b.ax&&!b.az);
      dyn.box(null,x+.3,.06,z+.3,x+1.7,.1,z+1.7,on?lit([.35,1,.5]):lit([1,.85,.3],.55+.35*Math.sin(t*3)));}
    /* Blöcke */
    for(const b of blocks){const x=bx(b.cx)+b.ax,z=bz(b.cz)+b.az,ok=solved(b.g);
      dyn.box(null,x+.05,0,z+.05,x+1.95,1.9,z+1.95,ok?[.5,.62,.55]:[.55,.6,.66],1,G.T_STEIN);
      dyn.box(null,x+.6,.6,z+1.95,x+1.4,1.3,z+1.98,ok?lit([.35,1,.5]):[.3,.35,.4]);dyn.box(null,x+.6,.6,z+.02,x+1.4,1.3,z+.05,ok?lit([.35,1,.5]):[.3,.35,.4]);
      dyn.box(null,x+1.95,.6,z+.6,x+1.98,1.3,z+1.4,ok?lit([.35,1,.5]):[.3,.35,.4]);dyn.box(null,x+.02,.6,z+.6,x+.05,1.3,z+1.4,ok?lit([.35,1,.5]):[.3,.35,.4]);}
    /* Hebel */
    for(const L of LEVERS){const x=bx(L.x),z=bz(L.z),ok=solved(L.g);dyn.box(M.mul(M.tr(x,.4,z),M.rx(ok?.6:-.6)),-.05,0,-.05,.05,.7,.05,[.3,.25,.2]);
      dyn.box(M.mul(M.tr(x,.4,z),M.rx(ok?.6:-.6)),-.1,.65,-.1,.1,.82,.1,ok?lit([.35,1,.5]):[.9,.3,.25]);}
    /* Truhen */
    CHESTS.forEach((c,i)=>{if(!chestShown(i))return;const x=bx(c.x),z=bz(c.z),open=!!d.chest[i],big=c.give==='big';
      const cw=big?[.2,.12,.28]:[.48,.3,.14];dyn.box(null,x-.55,0,z-.38,x+.55,.62,z+.38,cw);
      if(open)dyn.box(M.mul(M.tr(x,.62,z-.38),M.rx(-1.1)),-.57,0,0,.57,.08,.78,cw);else{dyn.box(null,x-.57,.62,z-.4,x+.57,.82,z+.4,cw);dyn.box(null,x-.1,.45,z+.38,x+.1,.7,z+.42,C.gold);
        dynT.box(null,x-.08,.9,z-.08,x+.08,1.6+.15*Math.sin(t*3),z+.08,lit([1,.9,.5]),.35);}
      dyn.box(null,x-.57,.28,z-.4,x+.57,.36,z+.4,C.gold);});
    /* Ausgangsrune */
    {const x=bx(EXIT.x),z=bz(EXIT.z),c=lit([.45,.95,1],.75+.25*Math.sin(t*2.6));dyn.box(null,x-.2,1.25,z-.2,x+.2,1.3,z+.2,c);}
    /* Treppen nach oben leuchten */
    for(const s of STAIRS){if(!s.up)continue;const x=bx(s.x),z=bz(s.z);for(let i=0;i<3;i++){const u=(t*.5+i/3)%1;dynT.box(null,x-1.4,u*2.4,z-1,x+1.4,u*2.4+.08,z+1,lit([.5,.95,1]),.35*(1-u));}}
    drawExtras(dyn,dynT,t);
    /* Zwischengegner-Warnungen */
    mbs.forEach((s,k)=>{if(!s||!alive(s.z)||s.mode!=='warn')return;const b=MB[k],u=1-s.st/b.warn;
      if(b.trick==='stomp'){const r=b.r;ring(dyn,s.cx,s.cz,r,lit([1,.15,.1]),1);disc(dynT,s.cx,s.cz,r,lit([1,.15,.1]),.12+.2*u,.04);disc(dynT,s.cx,s.cz,r*u,lit([1,.35,.15]),.3,.06);}
      else{const a=Math.atan2(s.dx,s.dz),mm=M.mul(M.tr(s.cx,.05,s.cz),M.ry(a));dynT.box(mm,-b.w/2,0,0,b.w/2,.05,b.len,lit([1,.15,.1]),.2+.25*u);dynT.box(mm,-b.w/2*u,.01,0,b.w/2*u,.06,b.len*u,lit([1,.35,.15]),.3);}});
    for(const f of fx){const u=f.t/.5;
      if(f.k==='s'){const r=(f.r||4.6)*(.3+.7*u);ring(dynT,f.x,f.z,r,lit([1,.8,.85]),.6*(1-u),.1);}
      else if(f.k==='b'){dynT.box(null,f.x-.3,0,f.z-.3,f.x+.3,14,f.z+.3,lit([1,1,.6]),.8*(1-u));ring(dynT,f.x,f.z,.3+1.6*u,lit([1,1,.5]),.6*(1-u),.1);}}
    /* Endkampf */
    if(F){
      for(const o of F.orbs){const mm=M.mul(M.tr(o.x,o.y,o.z),M.ry(t*5));dyn.box(mm,-.28,-.28,-.28,.28,.28,.28,[.12,.04,.2]);dynT.box(mm,-.42,-.42,-.42,.42,.42,.42,lit([.6,.3,1]),.35);}
      for(const w2 of F.whirls){const warn=w2.t<w2.warn,u=warn?w2.t/w2.warn:1,r=w2.r;
        if(warn){ring(dyn,w2.x,w2.z,r,lit([.25,.6,1]),1);disc(dynT,w2.x,w2.z,r,lit([.2,.55,1]),.12+.2*u,.04);disc(dynT,w2.x,w2.z,r*u,lit([.3,.7,1]),.3,.06);}
        else for(let i=0;i<5;i++){const a=t*4+i*1.26,rr=r*(.3+.14*i),mm=M.mul(M.tr(w2.x,.1+i*.25,w2.z),M.ry(a));dynT.box(mm,-rr,0,-.12,rr,.12,.12,lit([.35,.75,1]),.45);dynT.box(mm,-.12,0,-rr,.12,.12,rr,lit([.6,.9,1]),.35);}}
      for(const r of F.rings){const n=28;for(let i=0;i<n;i++){const a=i/n*TAU,x=r.x+Math.cos(a)*r.r,z=r.z+Math.sin(a)*r.r;dyn.box(null,x-.22,0,z-.22,x+.22,.45+.15*Math.sin(t*20+i),z+.22,lit([1,.95,.4]));}}
      for(const b of F.bolts){if(b.done)continue;const u=b.t/b.warn,r=b.r;ring(dyn,b.x,b.z,r,lit([1,.9,.2]),1);disc(dynT,b.x,b.z,r,lit([1,.95,.3]),.12+.25*u,.04);disc(dynT,b.x,b.z,r*u,lit([1,1,.5]),.3,.06);}
      if(F.mode==='cast'&&F.z&&alive(F.z)){const a=F.cast,c=a==='ring'?[1,.9,.3]:a==='bolt'?[1,1,.5]:a==='whirl'?[.3,.7,1]:[.6,.3,1];
        ring(dynT,F.bx,F.bz,1.3,lit(c),.6+.3*Math.sin(t*20),.1);if(a==='ring')ring(dynT,F.bx,F.bz,2.2*(1-F.st),lit(c),.5,.15);}
    }
    /* Blasen */
    for(const b of bubbles)dynT.box(null,b.x-b.s,b.y,b.z-b.s,b.x+b.s,b.y+b.s*2,b.z+b.s,[.7,.9,1],.45);
  });

  /* ================= Karte ================= */
  if(HOOK.mini)HOOK.mini.push((c,w)=>{
    try{
      if(!here())return;
      const cv=c.canvas,d=peek();c.fillStyle='#071318';c.fillRect(0,0,cv.width,cv.height);
      for(const k of RIDS){const r=ROOMS[k].r,v=!!d.visited[k];if(!v&&!d.map)continue;
        c.fillStyle=k===room?'#7fb6c4':v?'#4f7f8c':'#2b4650';c.fillRect(w(bx(r[0])),w(bz(r[1])),w((r[2]-r[0]+1)*2),w((r[3]-r[1]+1)*2));}
      for(const q of OPEN_CELLS){const k=roomAt(q[0]-1,q[1])||roomAt(q[0]+1,q[1]);if(!d.map&&!d.visited[k])continue;c.fillStyle='#4f7f8c';c.fillRect(w(bx(q[0])),w(bz(q[1])),w(2),w(2));}
      for(const id of DIDS){const dc=DC[id],nb=DOORS[id].c[0],kn=[roomAt(nb[0]-1,nb[1]),roomAt(nb[0]+1,nb[1]),roomAt(nb[0],nb[1]-1),roomAt(nb[0],nb[1]+1)];
        if(!d.map&&!kn.some(k=>k&&d.visited[k]))continue;const kd=DOORS[id].kind;
        c.fillStyle=d.open[id]?'#4f7f8c':kd==='key'?'#c08a3a':kd==='big'?'#9a4fd8':'#a8b0b4';c.fillRect(w(dc.x0),w(dc.z0),Math.max(2,w(dc.x1-dc.x0)),Math.max(2,w(dc.z1-dc.z0)));}
      c.fillStyle='#1c2a30';for(const p of PILLARS){const k=roomAt(p[0],p[1]);c.fillRect(w(bx(p[0])),w(bz(p[1])),w(2),w(2));void k;}
      c.fillStyle='#ffffff';for(const s of STAIRS){if(!d.map&&!d.visited[s.room])continue;c.fillRect(w(bx(s.x))-2,w(bz(s.z))-2,5,4);}
      if(d.compass){c.fillStyle='#f4c430';CHESTS.forEach((ch,i)=>{if(d.chest[i]||!chestShown(i))return;c.fillRect(w(bx(ch.x))-2,w(bz(ch.z))-2,5,5);});
        c.fillStyle='#ff3b30';MB.forEach((b,k)=>{if(d[b.id])return;const r=ROOMS[b.room].r;c.fillRect(w(bx((r[0]+r[2]+1)/2))-3,w(bz((r[1]+r[3]+1)/2))-3,6,6);});
        if(!d.won){c.fillStyle='#b14bff';c.fillRect(w(bx(BOSS_HOME.x))-3,w(bz(BOSS_HOME.z))-3,7,7);}}
      c.fillStyle='#9fb3bb';for(const b of blocks){if(!d.map&&!d.visited[roomAt(b.cx,b.cz)])continue;c.fillRect(w(bx(b.cx)),w(bz(b.cz)),w(2),w(2));}
      c.fillStyle='#d21f1f';for(const z of G.zombies)if(z.ms&&alive(z))c.fillRect(w(z.x)-1,w(z.z)-1,3,3);
    }catch(e){}
  });

  /* ================= Anzeige ================= */
  G.css(
    '#msBar{position:absolute;top:62px;left:calc(min(300px,42vw) + 20px);right:calc(min(300px,42vw) + 20px);display:flex;flex-direction:column;align-items:center;gap:4px;z-index:-1}'+
    '@media (max-width:940px){#msBar{left:218px}}'+
    '#msBar .plate{min-width:300px;max-width:100%;padding:5px 12px 6px;font-size:15px;border-left:5px solid #2fb5c8}'+
    '#msBar .t1{display:flex;align-items:center;gap:10px;white-space:nowrap}#msBar .tn{font:700 17px var(--f-display);color:#8fe8f5}'+
    '#msBar .tg{flex:1;white-space:normal;line-height:1.25}#msBar .t2{margin-top:3px;font-size:13px;color:var(--muted)}#msBar .t2:empty{display:none}'+
    '#msBar .bb{min-width:320px;max-width:100%;padding:4px 10px 6px;border-left:5px solid #8f4fd8}#msBar .bb[hidden]{display:none}'+
    '#msBar .bn{display:flex;justify-content:space-between;gap:8px;font:700 15px var(--f-display);color:#e2c8ff;white-space:nowrap}'+
    '#msBar .bh{height:12px;background:#1a1020;border:2px solid #0b0f0c;margin-top:3px;position:relative}#msBar .bh i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(#b46cff,#6a2fb0)}'+
    '#msBar .bh u{position:absolute;top:-2px;bottom:-2px;width:2px;background:#0b0f0c}'+
    'body.touch #msBar{top:36px;left:252px;right:calc(min(230px,36vw) + 8px)}'+
    'body.touch #msBar .plate{min-width:0;padding:1px 6px 3px;font-size:11px;line-height:1.25;border-width:1px 1px 1px 4px}'+
    'body.touch #msBar .tn{font-size:12px}body.touch #msBar .t2{font-size:10px;margin-top:1px}'+
    'body.touch #msBar .bb{min-width:0;width:100%;padding:1px 6px 3px}body.touch #msBar .bn{font-size:10px;gap:5px}#msBar .bp{overflow:hidden;text-overflow:ellipsis}body.touch #msBar .bh{height:8px;margin-top:1px}'+
    'body.ms-on #reset{display:none}'+
    '.msOv{position:fixed;inset:0;z-index:40;display:grid;place-items:center;padding:14px;background:rgba(5,14,18,.66);overflow:auto;touch-action:manipulation}'+
    '.msBox{background:var(--panel);border:3px solid #0b0f0c;box-shadow:inset 0 0 0 3px var(--panel-2),0 10px 0 rgba(0,0,0,.35);padding:18px 22px 20px;max-width:min(640px,100%);text-align:center;border-top:6px solid #2fb5c8}'+
    '.msBox h2{color:#8fe8f5;font-size:24px}.msBox .ts{margin:6px 0 12px;color:var(--paper);line-height:1.35}'+
    '.msRw{background:var(--panel-2);border-left:5px solid #2fb5c8;padding:7px 12px;margin:0 0 6px;font-size:16px;text-align:left}'+
    '.msRw.go{display:flex;align-items:center;gap:10px}.msRw.go b{flex:1}.msRw.go i{display:inline-block;width:16px;height:16px;border:2px solid #0b0f0c}'+
    '.msRw.go button{font:700 13px var(--f-body);padding:4px 10px}.msGo{display:grid;grid-template-columns:1fr;gap:0 8px}'+'body.touch .msGo{grid-template-columns:1fr 1fr}'+
    '.msGrp{color:var(--gold);font-weight:700;text-align:left;margin:10px 0 4px}'+
    '.msNote{color:var(--muted);font-size:14px;margin:6px 0 10px}'+
    '.msBtns{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:12px}'+
    '.msBtns button{font:700 15px var(--f-body);padding:8px 14px}.msBtns button.alt{background:var(--panel-2);color:var(--paper)}'+
    'body.touch .msBox{padding:8px 12px 10px}body.touch .msBox h2{font-size:17px}body.touch .msBox .ts{font-size:12px;margin:2px 0 6px}'+
    'body.touch .msRw{font-size:12px;padding:3px 8px;margin-bottom:3px}body.touch .msNote{font-size:11px;margin:3px 0 5px}body.touch .msGrp{margin:5px 0 2px;font-size:12px}'+
    'body.touch .msRw.go button{font-size:11px;padding:3px 8px}'+
    'body.touch .msBtns{gap:5px;margin-top:6px}body.touch .msBtns button{font-size:13px;padding:6px 10px}');
  const barEl=G.hud('<div id="msBar" hidden><div class="plate"><div class="t1"><b class="tn"></b><span class="tg"></span></div><div class="t2"></div></div>'+
    '<div class="plate bb" hidden><div class="bn"><span class="bt">Der Schwarze Magier</span><span class="bp"></span></div><div class="bh"><i></i><u style="left:20%"></u><u style="left:40%"></u><u style="left:60%"></u><u style="left:80%"></u></div></div></div>');
  const elN=barEl.querySelector('.tn'),elG=barEl.querySelector('.tg'),el2=barEl.querySelector('.t2'),elB=barEl.querySelector('.bb'),elBP=barEl.querySelector('.bp'),elBT=barEl.querySelector('.bt'),elBH=barEl.querySelector('.bh i');
  let barSig='',barTop=0;
  function goal(){
    const d=peek();
    if(F&&F.on)return F.mode==='intro'?'Der Schwarze Magier erscheint!':'Besiege den Schwarzen Magier!';
    if(!d.torch)return 'Zünde im Fackelsaal alle vier Fackeln schnell hintereinander an.';
    if(!d.chest[0])return 'Öffne die Truhe im Fackelsaal.';
    if(!d.blk1)return 'Blockkammer: Schieb den Block auf die leuchtende Platte.';
    if(!d.chest[1]&&!d.open.A)return 'Hol den Schlüssel aus der Muschelkammer.';
    if(!d.open.A)return 'Schließ die Tür in der Vorhalle auf.';
    if(!d.mb1)return 'Besiege den Muschelkoloss.';
    if(!d.chest[2])return 'Öffne die Truhe in der Treppenhalle.';
    if(!d.crys)return 'Kristallsaal: Stell die Kristalle wie auf dem Wandbild ein.';
    if(!d.blk2)return 'Doppelkammer: Schieb beide Blöcke auf die Platten.';
    if(!d.chest[3]&&!d.open.J)return 'Hol den Schlüssel aus der Perlenkammer.';
    if(!d.open.J)return 'Schließ die Tür in der Oberen Halle auf.';
    if(!d.mb2)return 'Besiege den Schattenritter.';
    if(!d.big&&!d.open.K)return 'Hol den Magierschlüssel aus der Truhe.';
    if(!d.open.K)return 'Öffne das Magiertor.';
    if(!d.won)return 'Geh die Treppe hinauf in den Thronsaal.';
    return 'Masmia ist frei! Der Ausgang ist in der Vorhalle.';
  }
  function items(){const d=peek(),a=[];if(d.keys>0)a.push('Schlüssel: '+d.keys);if(d.big&&!d.open.K)a.push('Magierschlüssel');if(d.map)a.push('Tempelkarte');if(d.compass)a.push('Muschelkompass');return a.join(' · ');}
  function bar(force){
    if(!here()){if(barSig!=='-'){barSig='-';barEl.hidden=true;document.body.classList.remove('ms-on');}return;}
    const R=ROOMS[room],g=goal(),it=items(),fb=F&&F.on&&F.z&&alive(F.z)?F.phase+'|'+Math.ceil(F.z.hp/F.z.max*200):'';
    const s=room+'|'+g+'|'+it+'|'+fb+'|'+G.touch;
    if(s!==barSig||force){
      if(barSig==='-'||barSig===''){barEl.hidden=false;document.body.classList.add('ms-on');}
      barSig=s;
      elN.textContent=R?(G.touch||R.f===3?R.name:FLOORS[R.f]+' · '+R.name):'Masmia';elG.textContent=g;el2.textContent=it;
      elB.hidden=!fb;if(fb){elBT.textContent=G.touch?'Magier':'Der Schwarze Magier';elBP.textContent=(G.touch?'Phase '+(F.phase+1)+'/5 · ':'Phase '+(F.phase+1)+' von 5 · ')+PHASES[F.phase].name;elBH.style.width=clamp(F.z.hp/F.z.max*100,0,100)+'%';}
    }
    let top=0;const pl=G.$('evPlate'),to=G.touch?G.$('toast'):null;
    if(pl&&!pl.hidden&&pl.style.visibility!=='hidden'){const r=pl.getBoundingClientRect();if(r.height>1)top=r.bottom+4;}
    if(to&&!to.hidden)top=Math.max(top,to.getBoundingClientRect().bottom+4);
    top=Math.round(top);if(top!==barTop){barTop=top;barEl.style.top=top?top+'px':'';}
  }
  HOOK.hud.push(st=>{bar();if(here()&&!peek().torch&&torchT.some(t=>t>0))st.push('Fackeln: noch '+Math.ceil(Math.min(...torchT.filter(t=>t>0)))+' s');});

  /* ---------- Fenster ---------- */
  const ov=(()=>{const e=document.createElement('div');e.innerHTML='<div class="msOv" hidden><div class="msBox"><h2></h2><p class="ts"></p><div class="tr"></div><div class="msBtns"></div></div></div>';const n=e.firstElementChild;document.body.appendChild(n);return n;})();
  let modal='',btns=[],openAt=0,acts={};
  function showBox(title,sub,html,list,kind,actMap){
    if(modal||G.state!=='play'){later.push([.4,()=>showBox(title,sub,html,list,kind,actMap)]);return false;}
    ov.querySelector('h2').textContent=title;ov.querySelector('.ts').textContent=sub;ov.querySelector('.tr').innerHTML=html||'';
    btns=list;acts=actMap||{};ov.querySelector('.msBtns').innerHTML=list.map((b,i)=>'<button type="button" data-i="'+i+'"'+(b.alt?' class="alt"':'')+'>'+G.esc(b.t)+'</button>').join('');
    modal=kind||'box';ov.hidden=false;openAt=performance.now();G.setState('modal');return true;
  }
  function closeBox(){if(!modal)return false;ov.hidden=true;modal='';btns=[];acts={};if(G.state==='modal')G.setState('play');P.protect=Math.max(P.protect,1.5);return true;}
  ov.addEventListener('click',e=>{if(performance.now()-openAt<250)return;const a=e.target.closest('button[data-go]');if(a){const f=acts[a.dataset.go];if(f)f();return;}
    const b=e.target.closest('button[data-i]');if(!b)return;const f=btns[+b.dataset.i];if(f&&f.fn)f.fn();});
  document.addEventListener('keydown',e=>{if(!modal||e.repeat||G.state!=='modal')return;
    if(e.code==='Escape'){e.preventDefault();closeBox();}else if(e.code==='Enter'||e.code==='NumpadEnter'){e.preventDefault();const f=btns[0];if(f&&f.fn)f.fn();}});
  document.addEventListener('pointerlockchange',()=>{if(modal&&document.pointerLockElement){try{document.exitPointerLock();}catch(e){}}});

  /* ---------- Weltenportal ---------- */
  function portalList(){
    const out=[],u=U(),uw=new Set();
    G.WORLDS.forEach((w,i)=>{if(!w||w.uw)return;if(i<G.WORLD_LV.length||w.main)out.push({i,grp:'Welten',name:w.name||('Welt '+(i+1)),col:w.col||['#5fb03c','#8d9296','#3f8fe0','#e0453c','#777c80','#b03a2e'][i]||'#9aa3a8'});});
    const h=hubIdx();if(h>=0){out.push({i:h,grp:'Unterwasser',name:G.WORLDS[h].name||'Versunkenes Berzom',col:'#2f8fb5'});uw.add(h);}
    const list=u&&call(()=>u.worlds,null);
    const ws=Array.isArray(list)?list.filter(i=>G.WORLDS[i]):G.WORLDS.map((w,i)=>w&&w.uw>=2&&w.uw<=7?i:-1).filter(i=>i>=0);
    ws.forEach((i,k)=>{if(uw.has(i))return;uw.add(i);out.push({i,grp:'Unterwasser',name:G.WORLDS[i].name||('Unterwasser '+(k+1)),col:'#1f6f9a'});});
    out.push({i:idx,grp:'Masmia',name:'Tempel Masmia',col:'#2fb5c8'});
    try{const ab=G.shared.abyss;if(ab&&ab.unlocked())out.push({i:ab.idx.abyss,grp:'Abgrund',name:'Abgrund-Tor',col:'#1f4f7a'});}catch(e){}
    return out;
  }
  function travelTo(i){
    if(G.state==='modal')closeBox();
    if(G.WORLDS[i]&&G.WORLDS[i].abyss){const ab=G.shared.abyss;if(ab){if(G.state==='modal')G.setState('play');return ab.menu();}}
    if(i===G.S.world){G.toast('Da bist du schon.');return false;}
    if(i===idx){const d=D(),was=d.force;d.force=true;const ok=enter();d.force=was;return ok;}
    if(!G.WORLDS[i])return false;
    const u=U();
    if(u&&typeof u.enter==='function'&&G.WORLDS[i].uw){try{u.enter(i);return true;}catch(e){err(e);}}
    G.travel(i);return true;
  }
  function openPortal(){
    if(!peek().won){G.toast('Das Portal schläft noch.');return false;}
    const L=portalList();let h='',grp='';const map={};
    L.forEach((e,k)=>{if(e.grp!==grp){if(grp)h+='</div>';grp=e.grp;h+='<div class="msGrp">'+G.esc(grp)+'</div><div class="msGo">';}const cur=e.i===G.S.world;map['w'+k]=()=>travelTo(e.i);
      h+='<div class="msRw go"><i style="background:'+e.col+'"></i><b>'+G.esc(e.name)+'</b><button type="button" data-go="w'+k+'"'+(cur?' disabled':'')+'>'+(cur?'Du bist hier':'Reisen')+'</button></div>';});
    if(grp)h+='</div>';
    return showBox('Weltenportal','Wohin willst du reisen? Du kannst überall hin.',h,[{t:'Schließen',alt:true,fn:closeBox}],'portal',map);
  }

  /* ---------- Reiter: kurze Übersicht unter „Modi“ (sonst „Geschichte“) ---------- */
  function section(){
    const d=peek();if(!d.seen&&!d.won&&!bossesDone())return '';
    const nVis=RIDS.filter(k=>d.visited[k]).length,puz=[d.torch,d.blk1,d.crys,d.blk2].filter(Boolean).length;
    let h=G.grp('Tempel Masmia');
    h+=G.row(d.won,G.swt('#2fb5c8'),d.won?'Der Schwarze Magier ist besiegt':'Der Schwarze Magier wartet',d.won?'Siege: '+d.wins+'. Im Lager steht dein Weltenportal.':(doorOpen()?'Die Tempeltür im Versunkenen Berzom ist offen.':'Die Tempeltür öffnet sich nach allen 6 Unterwasser-Bossen ('+bossesDone()+' von 6).'),'');
    h+=G.row(nVis>=RIDS.length,G.swt('#4f7f8c'),'Räume: '+nVis+' von '+RIDS.length+' · Rätsel: '+puz+' von 4','Wächter: '+((d.mb1?1:0)+(d.mb2?1:0))+' von 2','');
    const it=[];if(d.map)it.push('Tempelkarte');if(d.compass)it.push('Muschelkompass');if(d.keys)it.push(d.keys+' kleiner Schlüssel');if(d.big&&!d.open.K)it.push('Magierschlüssel');
    if(it.length)h+=G.row(true,G.swt('#f4c430'),'Deine Tempel-Sachen',it.join(', '),'');
    return h;
  }
  if(!G.tabExt('modes',section))G.tabExt('story',section);

  /* ================= Sticker und Erfolge ================= */
  try{const al=G.shared.album;if(al&&al.def){al.def('ms_tempel','Tempel Masmia','#2fb5c8',false,'Besonderes');al.def('ms_magier','Schwarzer Magier besiegt','#5a2a8a',false,'Besonderes');al.def('ms_portal','Weltenportal','#3fc0d8',true,'Glitzer');}}catch(e){err(e);}
  if(G.achDef){
    G.achDef('ms_in','Tempeltaucher','Betritt den Tempel Masmia',()=>!!peek().seen,2);
    G.achDef('ms_puz','Tempelrätsler','Löse alle vier Rätsel in Masmia',()=>{const d=peek();return d.torch&&d.blk1&&d.crys&&d.blk2;},3);
    G.achDef('ms_win','Magierbezwinger','Besiege den Schwarzen Magier',()=>!!peek().won,5);
  }

  /* ================= Schalter für Tests und andere Mods ================= */
  function solveAll(n){
    const d=D();
    if(n>=1){d.torch=true;d.blk1=true;d.mb1=true;d.map=true;d.compass=true;for(const i of[0,1,2])d.chest[i]=true;for(const id of['A','B','C','G'])d.open[id]=true;}
    if(n>=2){d.crys=true;d.blk2=true;d.mb2=true;d.big=true;for(const i of[3,4,5])d.chest[i]=true;for(const id of['H','I','J','K'])d.open[id]=true;}
    if(here()){for(const id of DIDS)if(d.open[id]&&solById[id])solById[id].dead=true;placeBlocks();try{G.refresh();}catch(e){err(e);}}
  }
  const api={
    idx,ROOMS,DOORS,STAIRS,CHESTS,BLOCKS,PLATES,TORCHES,CRYS,PHASES,MB,OX,OZ,cell:(cx,cz)=>({x:bx(cx),z:bz(cz)}),
    VALUES:{TORCH_T,MP,GUARD,GUARD_XP,ROOM_GUARDS,MB_XP,BOSS,REW,LIGHT,FOG},
    won:()=>!!peek().won,fight,
    goal(){try{if(here())return{txt:goal()};const h=hubIdx(),td=templeDoor();if(h>=0&&G.S.world===h&&td&&doorOpen()&&!peek().won)return{txt:'Die Tempeltür von Masmia ist offen.',x:td.x,z:td.z};}catch(e){}return null;},
    /* skip(n): 0 Tür entsiegeln, 1 Untere Halle gelöst, 2 auch Obere Halle, 3 dazu hinein und Endkampf starten, 4 gewonnen */
    skip(n){n=n|0;const d=D();d.force=true;if(n>=1)solveAll(Math.min(2,n));
      if(n>=3&&!here())enter();
      if(n>=3&&here()){placeCell(STAIRS[2].to);room='';}
      if(n>=4){if(!F)startFight();if(F&&!F.z)spawnBoss();win();}
      G.save();return true;},
    enter(){return enter();},leave(){return leave();},open:hubDoor,
    go(r){if(!here()&&!enter())return false;const R=ROOMS[r];if(!R)return false;placeCell({x:(R.r[0]+R.r[2]+1)/2,z:(R.r[1]+R.r[3]+1)/2,yaw:0});room='';return true;},
    torch,crystal,push,pushFrom,lever,chest:openChest,door:useDoor,stairs,startFight,endFight,
    setCrys(a){for(let j=0;j<3;j++)crysNow[j]=a[j]|0;},
    hitBoss(frac){if(!F||!F.z||!alive(F.z))return false;G.hurtZombie(F.z,Math.max(1,F.z.max*(frac||.1)),true);return true;},
    killMb(k){const s=mbs[k];if(!s||!alive(s.z))return false;G.hurtZombie(s.z,s.z.hp+1,true);return true;},
    killAll(){for(const z of G.zombies)if(z.ms&&alive(z)&&!z.msBoss&&!z.msFake)G.hurtZombie(z,z.hp+1,true);},
    portal:openPortal,travelTo,portalList,closeBox,readSign,
    pushState(){pushM(true);},
    win(){if(!here())return false;if(!F)startFight();if(F&&!F.z)spawnBoss();win();return true;}
  };
  Object.defineProperties(api,{
    active:{get:here},room:{get:()=>room},synced:{get:()=>!!netM},data:{get:()=>D()},F:{get:()=>F},mbs:{get:()=>mbs},blocks:{get:()=>blocks},torchT:{get:()=>torchT},crysNow:{get:()=>crysNow},
    modal:{get:()=>modal},portalAt:{get:()=>portal},bossesDone:{get:bossesDone},doorOpen:{get:doorOpen},
    items:{get:()=>({hub:IT_HUB,portal:IT_PORTAL,exit:IT_EXIT,doors:IT_DOOR,chests:IT_CHEST,stairs:IT_STAIR,blocks:IT_BLOCK})}
  });
  G.shared.masmia=api;
});
