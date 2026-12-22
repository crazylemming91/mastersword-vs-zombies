/* Die Höhle der Hardcore-Welt (Wunsch des Erfinders, WUENSCHE.md vom 21.12. Abschnitt 4, Fotos 18746 und 18743: „Nicht anders machen“).
   Vier Stockwerke als abgetrennte, dunkle Bereiche rechts in der Hardcore-Welt (x 136 bis 192), Treppen bringen dich hin und zurück:
   EG:  Gänge mit Zombies, Truhen TE1 und TE2. Erst alle Zombies töten, dann ist die Wache (300 Leben) frei. Sie lässt 300 Münzen fallen. Dann Treppe nach unten.
   UG1: Räume mit Zombies, ein Gang mit Blut. Die Treppe öffnet sich, wenn die Zombies tot sind.
   UG2: großer Raum mit Lava, die Zombies laufen nur 0,5 Blöcke pro Sekunde. Treppe hinten rechts.
   UG3: der Boss mit Totenkopf (Name Platzhalter). Er kommt 3 Spieltage nach seinem Tod wieder. Teleport zurück nach oben.
   Braucht mods/hcwelt.js (G.shared.hcwelt). Zahlen des Erfinders stehen mit „Erfinder“, alles andere ist Vorschlag (CFG). */
MVZ.mod('hchoehle',function(G){
  'use strict';
  const {HOOK,P,M}=G,SH=G.shared,HC=SH.hcwelt;
  const err=e=>console.error('Mod-Fehler',e);
  if(!HC){console.error('Mod-Fehler','hchoehle.js braucht hcwelt.js');return;}
  const hyp=Math.hypot,clamp=(v,a,b)=>v<a?a:v>b?b:v;

  /* ================= Werte ================= */
  const CFG={
    GUARD_HP:300,GUARD_COINS:300,     // Erfinder: Wache 300 Leben, lässt 300 Münzen fallen
    UG2_SPEED:.5,                     // Erfinder: in UG2 laufen die Zombies 0,5 Blöcke pro Sekunde
    BOSS_NAME:'Der Unbekannte',       // Platzhalter (Name noch beim Erfinder)
    BOSS_HP:500,                      // vom Blatt („500 ♥“), noch beim Vater angefragt
    BOSS_BACK:3,                      // Erfinder: taucht 3 Tage nach seinem Tod wieder auf
    BOSS_COINS:150,BOSS_STAGES:2,BOSS_SIZE:1.6,BOSS_SPEED:2.4,   // Vorschlag: Münzen, sein Treffer macht 2 Stufen, Größe, Tempo
    TP_TO:'haus',                     // Ziel des Teleports. Blatt: „TP zur Stadt“. Eine Stadt gibt es noch nicht, darum das Haus (Platzhalter)
    TP_NEEDS_BOSS:true,               // Vorschlag: der Teleport geht erst, wenn der Boss besiegt ist
    LAVA_T:2,LAVA_R:.6,               // Vorschlag: wer direkt an der Lava steht, dem werden alle 2 s die Füße eine Stufe schlechter
    WALL_H:4
  };
  HC.defZ('HCW','wache',{name:'Höhlenwache',hp:CFG.GUARD_HP,size:1.2,speed:2});
  HC.defZ('HCB','boss',{name:CFG.BOSS_NAME,hp:CFG.BOSS_HP,size:CFG.BOSS_SIZE,speed:CFG.BOSS_SPEED,hcBoss:true,hcStages:CFG.BOSS_STAGES});

  /* ================= Grundriss (Blöcke). free: begehbare Rechtecke [x0,z0,x1,z1]. Alles andere in x 136 bis 192 ist Fels ================= */
  const R2=Math.PI/2;
  const FL={
    eg:{n:0,name:'Höhle EG',z0:0,z1:21,
      free:[[138,3,150,18],[150,8,164,12],[164,2,168,19],[168,2,190,7],[168,9,190,11],[168,13,176,19],[178,13,184,19],[179,11,183,13],[186,11,190,19]],
      zs:[[143,6],[146,15],[155,10],[160,9.5],[166,4],[180,4],[185,5.5],[174,10],[188,12.5],[171,16]],
      guard:[181,16.5],up:{x:138.9,z:10.5},down:{x:188,z:17.6},arrive:{x:141.2,z:10.5,yaw:R2},back:{x:188,z:13.2,yaw:0}},
    ug1:{n:1,name:'Höhle UG1',z0:21,z1:41,
      free:[[138,23,144,29],[144,25,146,27],[146,23,152,29],[152,25,162,27],[160,27,162,33],[160,31,172,33],[172,27,190,39],[140,29,142,33],[138,33,154,39]],
      zs:[[141,27],[149,24.5],[149,27.5],[156,26],[166,32],[176,30],[184,30],[186,36],[180,35],[142,36],[146,35],[150,37]],
      blood:[[152,25,162,27],[160,27,162,33],[160,31,172,33]],
      up:{x:138.9,z:24},down:{x:175,z:37.4},arrive:{x:141.4,z:26,yaw:R2},back:{x:177.5,z:37.4,yaw:R2}},
    ug2:{n:2,name:'Höhle UG2',z0:41,z1:61,
      free:[[138,43,170,59],[170,50,174,54],[174,46,190,59]],
      lava:[[138,47,152,59],[156,47,164,55],[164,47,170,50]],
      inner:[[178,46,178.6,55],[182,50,182.6,59],[186,46,186.6,55]],
      zs:[[145,45],[160,45],[154,52],[154,57],[160,57],[167,52],[176,57],[180,48],[184,57],[188,52]],
      up:{x:138.9,z:44.4},down:{x:188.3,z:47.4},arrive:{x:141.4,z:45,yaw:R2},back:{x:188.3,z:50,yaw:0}},
    ug3:{n:3,name:'Höhle UG3',z0:61,z1:80,
      free:[[138,63,166,77],[166,68,168,72],[168,63,190,77]],
      zs:[],boss:[150,70],tp:{x:141.2,z:65.6},
      up:{x:189.1,z:64.4},arrive:{x:186,z:66.5,yaw:-R2}}};
  const KEYS=['eg','ug1','ug2','ug3'];
  /* bigmap: der Eingang ist jetzt in einer Bucht am Felsgebirge links oben (vorher x 126,4, z 67,25). Die Höhle selbst bleibt, wo sie war */
  const EDX=-24,EDZ=32; /* bigmap */
  const ENT={x:126.4+EDX,z:67.25+EDZ,out:{x:123.6+EDX,z:67.25+EDZ,yaw:-R2}};          // Höhleneingang in der Felswand /* bigmap */
  const GATES={cage:{x0:179,z0:12.4,x1:183,z1:12.8},stairs:{x0:186,z0:14.8,x1:190,z1:15.2}};
  const TORCH={eg:[[138.15,6],[138.15,15],[157,8.15],[165,2.15],[178,2.15],[189.85,9.8],[172,18.85],[150,3.15]],
    ug1:[[138.15,26],[151.85,24],[157,25.15],[180,27.15],[189.85,33],[146,38.85],[167,31.15]],
    ug2:[[150,43.15],[165,43.15],[173,50.15],[189.85,57],[176,46.15]],
    ug3:[[138.15,70],[160,63.15],[178,63.15],[189.85,72],[150,76.85]]};
  ['TE1','TE2'].forEach((id,i)=>HC.addChest({id,x:i?169.6:187,z:i?17.6:3.7,yaw:i?R2:Math.PI}));

  /* Fels-Raster: alles, was nicht frei ist, wird zu möglichst großen Wand-Rechtecken zusammengefasst (einmal beim Laden) */
  const GX0=136,GX1=192,GZ=80,GWc=GX1-GX0;
  const free=new Uint8Array(GWc*GZ);
  for(const k of KEYS)for(const r of FL[k].free)for(let z=r[1];z<r[3];z++)for(let x=r[0];x<r[2];x++)free[z*GWc+x-GX0]=1;
  const WALLS=[];
  {const act=new Map();
    for(let z=0;z<=GZ;z++){const runs=[];if(z<GZ){let s=-1;for(let x=0;x<=GWc;x++){const wall=x<GWc&&!free[z*GWc+x];if(wall&&s<0)s=x;if(!wall&&s>=0){runs.push(s+','+x);s=-1;}}}
      const seen=new Set();
      for(const key of runs){seen.add(key);const a=act.get(key);if(a)a.z1=z+1;else{const [s,e]=key.split(',').map(Number);act.set(key,{x0:GX0+s,z0:z,x1:GX0+e,z1:z+1});}}
      for(const [key,a] of act)if(!seen.has(key)){WALLS.push(a);act.delete(key);}}}
  for(const r of FL.ug2.inner)WALLS.push({x0:r[0],z0:r[1],x1:r[2],z1:r[3]});
  const floorOf=(x,z)=>{if(x<136||x>192||z>80)return null;   /* bigmap: nur im Höhlen-Bereich */
  for(const k of KEYS){const f=FL[k];if(z>=f.z0&&z<f.z1)return k;}return null;}; /* bigmap */

  /* ================= Zustand ================= */
  function C(){const r=HC.run();let c=r.cave;if(!c||typeof c!=='object')c=r.cave={};
    if(!c.eg)c.eg={dead:[],guard:0,open:0};if(!c.ug1)c.ug1={dead:[],open:0};if(!c.ug2)c.ug2={dead:[]};if(!c.ug3)c.ug3={boss:0};
    for(const k of['eg','ug1','ug2'])if(!Array.isArray(c[k].dead))c[k].dead=[];return c;}
  const guest=()=>HC.guestHere();
  const gOpen=()=>guest()&&!(SH.hcmp&&SH.hcmp.caveSynced&&SH.hcmp.caveSynced());   /* hcmp: im gemeinsamen Lauf kommt der Höhlen-Stand vom Gastgeber */
  const cageOpen=()=>gOpen()||!!C().eg.open;
  const egStairs=()=>gOpen()||!!C().eg.guard;
  const ug1Open=()=>gOpen()||!!C().ug1.open;
  const bossDead=()=>gOpen()||C().ug3.boss>0;
  const tpOpen=()=>!CFG.TP_NEEDS_BOSS||bossDead();
  const leftOf=k=>FL[k].zs.filter((_,i)=>!C()[k].dead[i]).length;
  let activeF=null,gs={},gateSig='',heatT=0,chkT=0;
  const kindAt=(k,i)=>{const v=Math.sin((i+1)*127.1+(FL[k].n+1)*311.7)*43758.5453;return HC.pickKind(v-Math.floor(v));};

  /* ================= Stockwerke betreten ================= */
  function despawn(keep){for(const z of G.zombies){if(z.dead||z.net||!HC.isHc(z))continue;if(z.hcFloor?z.hcFloor!==keep:!!keep)z.dead=true;}}
  function spawnFloor(k){
    if(guest())return;const f=FL[k],c=C();
    if(k!=='ug3')f.zs.forEach((p,i)=>{if(c[k].dead[i])return;const z=HC.spawnHC(kindAt(k,i),p[0],p[1],{hcFloor:k,hcIdx:i,aggro:false});if(z&&k==='ug2'){z.speed=CFG.UG2_SPEED;z.hcSlow=true;}});
    if(k==='eg'&&!c.eg.guard)HC.spawnKey('HCW',f.guard[0],f.guard[1],{hcFloor:'eg',hcGuard:true,aggro:false,yaw:Math.PI});
    if(k==='ug3')bossCheck(true);
  }
  function bossCheck(entering){const c=C(),r=HC.run();
    if(c.ug3.boss>0&&r.day>=c.ug3.boss+CFG.BOSS_BACK){c.ug3.boss=0;if(!entering)HC.say(CFG.BOSS_NAME+' ist zurück!');}
    if(c.ug3.boss>0||guest())return;
    if(G.zombies.some(z=>z.hcBoss&&!z.dead&&!(z.dying>0)))return;
    const b=FL.ug3.boss,z=HC.spawnKey('HCB',b[0],b[1],{hcFloor:'ug3',hcBoss:true,aggro:false,yaw:R2});
    if(z&&entering){try{G.banner(CFG.BOSS_NAME);}catch(e){}G.beep(70,1.2,'sawtooth',.07,-20);}}
  function go(k,back){
    const f=FL[k],p=back&&f.back?f.back:f.arrive;HC.placeP(p.x,p.z,p.yaw);
    try{G.banner(f.name);}catch(e){}G.beep(196,.3,'triangle',.05,-60);
  }
  function toOw(){const o=ENT.out;HC.placeP(o.x,o.z,o.yaw);G.beep(330,.2,'triangle',.05,120);}

  /* ================= Treppen, Teleport, Eingang ================= */
  function interact(){
    const L=[],mk=(id,x,z,txt,tt,use,r)=>{const it={id:'hcw-'+id,x,z,r:r||2.8,txt:'Rechtsklick: '+txt,tt:'Antippen: '+tt,use};L.push(it);return it;};
    mk('cave-in',ENT.x,ENT.z,'In die Höhle','In die Höhle',()=>go('eg'),3);
    mk('eg-up',FL.eg.up.x,FL.eg.up.z,'Hinauf zur Wiese','Hinauf zur Wiese',toOw);
    mk('eg-down',FL.eg.down.x,FL.eg.down.z,'Treppe nach unten (UG1)','Treppe nach unten',()=>{if(!egStairs()){HC.say(cageOpen()?'Besiege erst die Wache.':'Erst alle Zombies, dann die Wache.');return;}go('ug1');});
    mk('ug1-up',FL.ug1.up.x,FL.ug1.up.z,'Treppe hinauf (EG)','Treppe hinauf',()=>go('eg',true));
    mk('ug1-down',FL.ug1.down.x,FL.ug1.down.z,'Treppe nach unten (UG2)','Treppe nach unten',()=>{if(!ug1Open()){HC.say('Die Treppe ist zu. Besiege erst alle Zombies hier ('+leftOf('ug1')+' übrig).');G.SND.no();return;}go('ug2');});
    mk('ug2-up',FL.ug2.up.x,FL.ug2.up.z,'Treppe hinauf (UG1)','Treppe hinauf',()=>go('ug1',true));
    mk('ug2-down',FL.ug2.down.x,FL.ug2.down.z,'Treppe nach unten (UG3)','Treppe nach unten',()=>go('ug3'));
    mk('ug3-up',FL.ug3.up.x,FL.ug3.up.z,'Treppe hinauf (UG2)','Treppe hinauf',()=>go('ug2',true));
    mk('ug3-tp',FL.ug3.tp.x,FL.ug3.tp.z,'Teleport nach oben','Teleport nach oben',()=>{
      if(!tpOpen()){HC.say('Der Teleport geht erst, wenn '+CFG.BOSS_NAME+' besiegt ist.');G.SND.no();return;}
      G.puff(P.x,1,P.z,[.7,.3,1],20);if(!HC.tp(CFG.TP_TO))HC.tp('haus');G.beep(440,.2,'sine',.05,600);setTimeout(()=>G.beep(880,.25,'sine',.05),180);HC.say('Zack! Du bist wieder oben.');},2);
    return L;
  }

  /* ================= Hindernisse ================= */
  function solids(add){
    const op={opaque:true};
    for(const w of WALLS)add(w.x0,w.z0,w.x1,w.z1,CFG.WALL_H+.5,op);
    for(const l of FL.ug2.lava)add(l[0],l[1],l[2],l[3],3,{lava:true});
    gs.cage=add(GATES.cage.x0,GATES.cage.z0,GATES.cage.x1,GATES.cage.z1,CFG.WALL_H,{opaque:true,hcGate:1});
    gs.stairs=add(GATES.stairs.x0,GATES.stairs.z0,GATES.stairs.x1,GATES.stairs.z1,CFG.WALL_H,{opaque:true,hcGate:1});
    /* Höhleneingang: zwei Felspfeiler vor der Wand */
    add(125.8+EDX,64.3+EDZ,128.6+EDX,65.4+EDZ,5,op);add(125.8+EDX,69.1+EDZ,128.6+EDX,70.2+EDZ,5,op);   /* bigmap */
    gs.cage.dead=cageOpen();gs.stairs.dead=egStairs();gateSig=gs.cage.dead+'|'+gs.stairs.dead;
  }
  function gates(){if(!gs.cage)return;const a=cageOpen(),b=egStairs(),s=a+'|'+b;if(s===gateSig)return;gateSig=s;gs.cage.dead=a;gs.stairs.dead=b;try{G.refresh();}catch(e){err(e);}}

  /* ================= Boden ================= */
  const hsh=(a,b)=>{const v=Math.sin(a*12.9898+b*78.233)*43758.5453;return v-Math.floor(v);};
  const inR=(x,z,r)=>x>=r[0]&&x<r[2]&&z>=r[1]&&z<r[3];
  function ground(bx,bz,v){const k=floorOf(bx+.5,bz+.5),T=G.T_STEIN,S=[.3,.28,.27];
    if(k==='ug1'){for(const b of FL.ug1.blood)if(inR(bx+.5,bz+.5,b)&&hsh(bx,bz)<.34)return[[.42*v,.08,.07],T,T,S];return[[.36*v,.32*v,.31*v],T,T,S];}
    if(k==='ug2')return[[.25*v,.23*v,.24*v],T,T,S];
    if(k==='ug3')return[[.32*v,.25*v,.24*v],T,T,S];
    return[[.38*v,.35*v,.33*v],T,T,S];}

  /* ================= Zeichnen ================= */
  const ROCK=[.4,.37,.35],ROCK2=[.34,.31,.3],DARK=[.06,.05,.05];
  function stat(m,w){
    const T=G.T_STEIN;
    for(const r of WALLS){const v=.92+.16*hsh(r.x0,r.z0);m.box(null,r.x0,0,r.z0,r.x1,CFG.WALL_H+.5,r.z1,[ROCK[0]*v,ROCK[1]*v,ROCK[2]*v],1,T);}
    m.box(null,GX0,CFG.WALL_H,0,GX1,CFG.WALL_H+.6,GZ,ROCK2,1,T);                       // Decke
    /* Lava (UG2) */
    for(const l of FL.ug2.lava){m.box(null,l[0],-.3,l[1],l[2],.08,l[3],[1,1,1],1,G.T_LAVA);
      for(let i=0;i<4;i++){const x=l[0]+.6+hsh(i,l[0])*(l[2]-l[0]-1.2),z=l[1]+.6+hsh(l[1],i)*(l[3]-l[1]-1.2);m.box(null,x-.4,.08,z-.4,x+.4,.16,z+.4,[1,.75,.2]);}}
    /* Blut im Gang (UG1) */
    for(const b of FL.ug1.blood)for(let i=0;i<9;i++){const x=b[0]+.4+hsh(i,b[0]+b[1])*(b[2]-b[0]-.8),z=b[1]+.4+hsh(b[2],i)*(b[3]-b[1]-.8),s=.18+hsh(i,7)*.35;m.box(null,x-s,.01,z-s*.7,x+s,.03,z+s*.7,[.5,.04,.03]);}
    /* Risse mit Glut (UG3) */
    for(let i=0;i<14;i++){const x=169+hsh(i,3)*20,z=64+hsh(4,i)*12,l=.8+hsh(i,9)*1.8,a=hsh(i,11)>.5;m.box(null,x,.01,z,a?x+l:x+.12,.04,a?z+.12:z+l,[.9,.25,.08]);}
    for(let i=0;i<6;i++){const x=140+hsh(i,21)*24,z=64+hsh(22,i)*12;m.box(null,x-.25,0,z-.12,x+.25,.18,z+.12,[.88,.86,.8]);m.box(null,x-.1,0,z-.3,x+.1,.14,z+.3,[.88,.86,.8]);}   // Knochen
    /* Treppen nach unten: dunkles Loch mit Stufen. Nach oben: Stufen an der Wand */
    const down=(p)=>{m.box(null,p.x-1.1,-.02,p.z-1.1,p.x+1.1,.04,p.z+1.1,DARK);for(let i=0;i<4;i++)m.box(null,p.x-.9,.04,p.z-.9+i*.45,p.x+.9,.06,p.z-.75+i*.45,[.28,.26,.25]);
      m.box(null,p.x-1.25,0,p.z-1.25,p.x+1.25,.12,p.z-1.1,ROCK);m.box(null,p.x-1.25,0,p.z+1.1,p.x+1.25,.12,p.z+1.25,ROCK);};
    const up=(p,dir)=>{for(let i=0;i<4;i++){const h=.25+i*.25,o=1-i*.3;if(dir==='w')m.box(null,p.x-1.05,0,p.z-.9,p.x-1.05+o,h,p.z+.9,ROCK);else m.box(null,p.x-.9,0,p.z-1.05,p.x+.9,h,p.z-1.05+o,ROCK);}};
    down(FL.eg.down);down(FL.ug1.down);down(FL.ug2.down);
    up(FL.eg.up,'w');up(FL.ug1.up,'w');up(FL.ug2.up,'w');up(FL.ug3.up,'n');
    /* Teleport-Platte (UG3) */
    {const p=FL.ug3.tp;m.box(null,p.x-1.1,0,p.z-1.1,p.x+1.1,.14,p.z+1.1,[.32,.28,.36]);m.box(null,p.x-.8,.14,p.z-.8,p.x+.8,.18,p.z+.8,[.45,.3,.6]);}
    /* Fackeln */
    for(const k of KEYS)for(const t of TORCH[k]){m.box(null,t[0]-.06,1.6,t[1]-.06,t[0]+.06,2.3,t[1]+.06,[.42,.28,.15]);m.box(null,t[0]-.11,2.3,t[1]-.11,t[0]+.11,2.55,t[1]+.11,[1,.62,.15]);}
    /* Höhleneingang draußen: Felsbogen mit schwarzer Öffnung */
    {const X=EDX,Z=EDZ;   /* bigmap */
    m.box(null,125.8+X,0,64.3+Z,128.6+X,5,65.4+Z,ROCK,1,T);m.box(null,125.8+X,0,69.1+Z,128.6+X,5,70.2+Z,ROCK,1,T);m.box(null,125.6+X,3.6,64.1+Z,128.6+X,5.4,70.4+Z,ROCK2,1,T); /* bigmap */
    m.box(null,127.4+X,0,65.4+Z,128.2+X,3.6,69.1+Z,DARK); /* bigmap */
    for(let i=0;i<5;i++){const x=126.9-i*.02+X,z=65.6+i*.8+Z;m.box(null,x-.04,3.2,z,x+.04,3.6,z+.06,[.9,.9,.85]);}}   // spitze Steine oben /* bigmap */
  }
  const bars=(dyn,g,col)=>{const n=Math.round((g.x1-g.x0)/.5);for(let i=0;i<=n;i++){const x=g.x0+i*(g.x1-g.x0)/n;dyn.box(null,x-.05,0,(g.z0+g.z1)/2-.05,x+.05,CFG.WALL_H,(g.z0+g.z1)/2+.05,col);}
    dyn.box(null,g.x0,1.1,g.z0+.08,g.x1,1.25,g.z1-.08,col);dyn.box(null,g.x0,2.7,g.z0+.08,g.x1,2.85,g.z1-.08,col);};
  function render(dyn,dynT){
    if(P.x<120)return;const t=G.time;
    if(!cageOpen())bars(dyn,GATES.cage,[.3,.3,.33]);
    if(!egStairs())bars(dyn,{x0:GATES.stairs.x0,z0:GATES.stairs.z0,x1:GATES.stairs.x1,z1:GATES.stairs.z1},[.3,.3,.33]);
    if(!ug1Open()){const p=FL.ug1.down;for(let i=0;i<5;i++)dyn.box(null,p.x-1.1+i*.5,.06,p.z-1.1,p.x-1+i*.5,.16,p.z+1.1,[.3,.3,.33]);for(let i=0;i<3;i++)dyn.box(null,p.x-1.1,.1,p.z-.8+i*.8,p.x+1.1,.18,p.z-.7+i*.8,[.3,.3,.33]);}
    /* Teleport leuchtet, wenn er geht */
    {const p=FL.ug3.tp;if(tpOpen()){dynT.box(null,p.x-.75,.2,p.z-.75,p.x+.75,3.4,p.z+.75,[.7,.35,1],.22);const y=.3+(t*1.3)%3;dynT.box(null,p.x-.9,y,p.z-.9,p.x+.9,y+.12,p.z+.9,[.85,.6,1],.5);}}
    /* Fackel-Flackern */
    const fk=floorOf(P.x,P.z);if(fk)for(const tc of TORCH[fk]){const f=.12+Math.sin(t*13+tc[0])*.04;dynT.box(null,tc[0]-f,2.5,tc[1]-f,tc[0]+f,2.85+Math.sin(t*9+tc[1])*.08,tc[1]+f,[1,.8,.25],.6);}
    /* Pfeil-Markierung an offenen Treppen */
    const mark=(p,on)=>{if(!on)return;const y=1.4+Math.sin(t*3)*.15;dynT.box(null,p.x-.12,y,p.z-.12,p.x+.12,y+.5,p.z+.12,[.4,1,.5],.55);};
    if(fk==='eg'){mark(FL.eg.down,egStairs());}else if(fk==='ug1')mark(FL.ug1.down,ug1Open());else if(fk==='ug2')mark(FL.ug2.down,true);
  }

  /* ================= Pro Bild ================= */
  HOOK.update.push(dt=>{
    if(!HC.inWorld()||G.state!=='play')return;
    gates();
    const k=floorOf(P.x,P.z);
    if(k!==activeF){despawn(k);activeF=k;if(k)spawnFloor(k);}
    if(!k)return;
    chkT-=dt;if(chkT<=0){chkT=1;if(k==='ug3')bossCheck(false);}
    /* Lava ist heiß */
    if(k==='ug2'){let near=false;for(const l of FL.ug2.lava){const dx=P.x-clamp(P.x,l[0],l[2]),dz=P.z-clamp(P.z,l[1],l[3]);if(hyp(dx,dz)<CFG.LAVA_R+.4){near=true;break;}}
      if(near){heatT+=dt;if(heatT>=CFG.LAVA_T){heatT=0;HC.bodyHit(null,{part:4,say:'Au, heiß! Weg von der Lava!',noPush:true});}}else heatT=0;}
  });
  /* Die Wache steht im Käfig, bis alle Zombies im EG besiegt sind */
  HOOK.zombie.push(z=>{
    if(!z.hcGuard||cageOpen())return;const g=FL.eg.guard;
    z.x=g[0];z.z=g[1];z.wind=0;z.atkCd=1;z.kx=z.kz=0;
  });
  HOOK.kill.push(z=>{
    if(!HC.inWorld()||!z.hcFloor||z.net)return;const c=C(),k=z.hcFloor;
    if(z.hcGuard){c.eg.guard=1;HC.dropCoins(z.x,z.z,CFG.GUARD_COINS);try{G.banner('Wache besiegt!');}catch(e){}HC.say('Die Wache lässt '+CFG.GUARD_COINS+' Münzen fallen. Die Treppe nach unten ist offen!');gates();return;}
    if(z.hcBoss){c.ug3.boss=Math.max(1,HC.run().day);HC.dropCoins(z.x,z.z,CFG.BOSS_COINS);const d=HC.data();d.bossWins=(d.bossWins||0)+1;
      try{G.banner(CFG.BOSS_NAME+' besiegt!');}catch(e){}HC.say('Geschafft! Er kommt in '+CFG.BOSS_BACK+' Tagen wieder. Der Teleport links oben bringt dich nach oben.');G.save();return;}
    if(z.hcIdx>=0&&c[k]&&c[k].dead){c[k].dead[z.hcIdx]=1;
      const left=leftOf(k);
      if(k==='eg'&&!left&&!c.eg.open){c.eg.open=1;try{G.banner('Die Wache ist frei!');}catch(e){}HC.say('Alle Zombies im EG sind besiegt. Jetzt kommt die Wache (300 Leben)!');gates();}
      else if(k==='ug1'&&!left&&!c.ug1.open){c.ug1.open=1;try{G.banner('Die Treppe ist offen!');}catch(e){}HC.say('Alle Zombies in UG1 sind besiegt. Die Treppe nach unten ist offen.');}
      else if(left&&left<=2&&(k==='eg'||k==='ug1'))HC.say('Noch '+left+(left===1?' Zombie':' Zombies')+' hier.');}
  });
  HOOK.world.push(()=>{activeF=null;heatT=0;});

  function goal(){const k=floorOf(P.x,P.z);if(!k)return '';const c=C();
    if(k==='eg'){if(!cageOpen())return 'Höhle EG: Besiege alle Zombies ('+leftOf('eg')+' übrig). Dann ist die Wache frei. Truhen: TE1, TE2.';
      if(!egStairs())return 'Die Wache ist frei! Besiege sie (300 Leben). Sie hat 300 Münzen.';return 'Die Treppe nach unten ist offen (rechts unten).';}
    if(k==='ug1')return ug1Open()?'UG1: Die Treppe nach unten ist offen.':'UG1: Besiege alle Zombies ('+leftOf('ug1')+' übrig). Dann öffnet sich die Treppe.';
    if(k==='ug2')return 'UG2: Vorsicht, Lava! Die Zombies hier sind langsam. Die Treppe ist hinten rechts.';
    if(bossDead()){const back=Math.max(0,c.ug3.boss+CFG.BOSS_BACK-HC.run().day);return 'UG3: Geschafft! Der Teleport links oben bringt dich hinauf. '+CFG.BOSS_NAME+' kommt in '+back+(back===1?' Tag':' Tagen')+' wieder.';}
    return 'UG3: '+CFG.BOSS_NAME+' wartet ('+CFG.BOSS_HP+' Leben). Besiege ihn!';}
  function tp(ort){
    if(KEYS.includes(ort)){go(ort);return true;}
    const T={eingang:[ENT.out.x,ENT.out.z,R2],boss:[156,70,-R2],wache:[181,10,Math.PI],te1:[185,4,R2],te2:[171.6,17.6,-R2],lava:[154,48,Math.PI],tp:[143,65.6,-R2],
      'eg-down':[188,16,Math.PI],'ug1-down':[177.4,37.4,-R2],'ug2-down':[188.3,49.4,0]};
    const t=T[ort];if(!t)return false;HC.placeP(t[0],t[1],t[2]);return true;}
  function reset(){activeF=null;heatT=0;for(const z of G.zombies)if(z.hcFloor)z.dead=true;gates();}

  HC.cave={CFG,FL,KEYS,ENT,GATES,WALLS,floorOf,interact,solids,stat,render,ground,goal,tp,reset,
    get active(){return activeF;},state:C,cageOpen,egStairs,ug1Open,bossDead,tpOpen,leftOf,
    killFloor(k){for(const z of G.zombies)if(z.hcFloor===k&&!z.hcGuard&&!z.hcBoss&&!z.dead&&!(z.dying>0))HC.hitZ(z,z.hp+1,'messer');},
    killGuard(){for(const z of G.zombies)if(z.hcGuard&&!z.dead&&!(z.dying>0))HC.hitZ(z,z.hp+1,'messer');},
    killBoss(){for(const z of G.zombies)if(z.hcBoss&&!z.dead&&!(z.dying>0))HC.hitZ(z,z.hp+1,'messer');}};
});
