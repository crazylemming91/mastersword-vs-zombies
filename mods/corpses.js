/* Leichen und Skelette: Besiegte Zombies bleiben als Leichen liegen, bis die nächste Nacht vorbei ist.
   Nachts stehen aus den Leichen Skelette auf. Bei Sonnenaufgang zerfallen Leichen und Skelette zu Staub.
   Tag und Nacht kommen aus G.shared.clock (Mod daynight). Fehlt die Uhr, ist immer Tag. */
MVZ.mod('corpses',function(G){
  'use strict';
  const {HOOK,P,M}=G;

  /* ================= Werte (Vorschläge) ================= */
  const MAX_CORPSES=50;                       // so viele Leichen liegen höchstens gleichzeitig
  const DRAW_DIST=70,PARTS=5;                 // Leichen nur im Umkreis zeichnen, 5 Blöcke pro Leiche
  const NO_CLOCK_TIME=600;                    // ohne Uhr verschwindet eine Leiche nach 10 Minuten
  const RISE=[15,30],RISE_BLOOD=[8,15];       // Sekunden zwischen zwei Skeletten, bei Blutmond schneller
  const RISE_MIN=6,RISE_MAX=60;               // Abstand der Leiche zum Spieler
  const MAX_SKEL=8,ZOMBIE_LIMIT=44;           // höchstens 8 Skelette und 44 Zombies insgesamt
  const SK_HP=.6,SK_DMG=1.3,SK_XP=.6,SK_COINS=.5,SK_SPEED=3.3;   // Skelett im Vergleich zum Zombie der Leiche
  const PUFF_MAX=10;                          // Staubwolken am Morgen nur bei den nächsten Leichen
  const ACH_KILLS=25;
  const HINT='Nachts stehen aus Zombie-Leichen Skelette auf. Am Morgen zerfallen sie wieder.';
  const DUST=[.62,.6,.52],BONE_DUST=[.9,.88,.8];

  /* ================= Skelett als Zombie-Typ ================= */
  const skType=src=>({k:'K',name:'Skelett',hp:Math.round(src.hp*SK_HP),dmg:src.dmg*SK_DMG,roll:src.roll||2,coins:src.coins*SK_COINS,xp:src.xp*SK_XP,speed:SK_SPEED,skel:true});
  G.ZT.K=skType(G.ZT.N);
  G.ZCOLS.K={leg:[.8,.78,.7],arm:[.88,.86,.77],body:[.15,.14,.17],head:[.94,.92,.84]};
  const SOCKET=[.05,.05,.07],RIB=[.92,.9,.81],TOOTH=[.98,.97,.9];
  G.ZFACES.K=(mesh,b,s,al)=>{
    /* dunkle Augenhöhlen, Nasenloch, schmaler Kiefer */
    mesh.box(b,-.21*s,1.73*s,.26*s,-.05*s,1.91*s,.275*s,SOCKET,al);mesh.box(b,.05*s,1.73*s,.26*s,.21*s,1.91*s,.275*s,SOCKET,al);
    mesh.box(b,-.035*s,1.65*s,.26*s,.035*s,1.71*s,.275*s,SOCKET,al);
    mesh.box(b,-.265*s,1.5*s,.2*s,-.2*s,1.62*s,.268*s,SOCKET,al);mesh.box(b,.2*s,1.5*s,.2*s,.265*s,1.62*s,.268*s,SOCKET,al);
    /* Zahnreihe */
    mesh.box(b,-.19*s,1.52*s,.26*s,.19*s,1.62*s,.272*s,SOCKET,al);
    for(let i=0;i<4;i++){const x=(-.17+i*.09)*s;mesh.box(b,x,1.535*s,.262*s,x+.07*s,1.605*s,.28*s,TOOTH,al);}
    /* Rippen, Wirbelsäule und Becken über dem dunklen Rumpf: so wirkt das Skelett dünn */
    for(let i=0;i<3;i++){const y=(1.33-i*.17)*s;mesh.box(b,-.305*s,y,-.17*s,.305*s,y+.08*s,.17*s,RIB,al);}
    mesh.box(b,-.05*s,.75*s,.16*s,.05*s,1.5*s,.178*s,RIB,al);mesh.box(b,-.05*s,.75*s,-.178*s,.05*s,1.5*s,-.16*s,RIB,al);
    mesh.box(b,-.2*s,.75*s,-.172*s,.2*s,.86*s,.172*s,RIB,al);
  };
  const isSkel=z=>!!(z&&(z.skel||(z.t&&(z.t.skel||z.t.k==='K'))));
  const alive=z=>!z.dead&&!(z.dying>0);

  /* ================= Zustand ================= */
  const corpses=[];                           // wird nicht gespeichert
  let forced=null;                            // Test-Schalter: true Nacht, false Tag, null nach der Uhr
  let was=null,riseT=0,ageT=0;
  const DEF={seen:false,kills:0};
  /* Gespeicherte Daten immer frisch holen: G.data legt bei jedem Aufruf ein neues Objekt an */
  function data(){const d=G.data('corpses',DEF);if(!(d.kills>=0))d.kills=0;return d;}
  const clock=()=>G.shared.clock||null;
  const hasClock=()=>forced!==null||!!clock();
  function isNight(){if(forced!==null)return forced;const c=clock();return !!(c&&c.night);}
  const isBlood=()=>{const c=clock();return !!(c&&c.bloodMoon);};
  const nextRise=()=>{const r=isBlood()?RISE_BLOOD:RISE;return G.rnd(r[0],r[1]);};

  /* ================= Leichen ================= */
  const DARK={};
  const dk=c=>[(c[0]*.85+.04)*.72,(c[1]*.85+.04)*.72,(c[2]*.85+.04)*.72];   // etwas grauer und dunkler als lebende Zombies
  function darkCols(k){
    if(DARK[k])return DARK[k];
    const c=G.ZCOLS[k]||G.ZCOLS.N;
    return DARK[k]={leg:dk(c.leg),arm:dk(c.arm),body:dk(c.body),head:dk(c.head)};
  }
  /* Fünf Blöcke: zwei Beine, beide Arme als ein Balken quer unter dem Rumpf, Rumpf, Kopf.
     Die Leiche liegt auf dem Rücken: z zeigt zum Kopf, x quer über die Schultern. */
  function drawParts(mesh,c){
    const m=c.m,s=c.s,col=c.col;
    mesh.box(m[1],-.125*s,0,-.75*s,.125*s,.24*s,0,col.leg);
    mesh.box(m[2],-.125*s,0,-.75*s,.125*s,.24*s,0,col.leg);
    mesh.box(m[3],-.98*s,0,-.1*s,.98*s,.2*s,.1*s,col.arm);
    mesh.box(m[0],-.3*s,0,-.25*s,.3*s,.32*s,.5*s,col.body);
    mesh.box(m[4],-.26*s,0,0,.26*s,.5*s,.52*s,col.head);
  }
  /* Matrizen und Eckpunkte einer Leiche werden nur einmal gerechnet. In jedem Bild werden die fertigen Eckpunkte nur kopiert. */
  const VSZ=G.Mesh?new G.Mesh(1).a.length:0;
  function build(c){
    const s=c.s,b=M.mul(M.tr(c.x,c.y,c.z),M.ry(c.yaw));
    const part=(x,z,a)=>M.mul(b,M.mul(M.tr(x*s,0,z*s),M.ry(a)));
    c.m=[b,part(-.15,-.25,G.rnd(.02,.3)),part(.15,-.25,G.rnd(-.3,-.02)),part(0,.36,G.rnd(.18,.5)*(Math.random()<.5?-1:1)),part(0,.5,G.rnd(-.35,.35))];
    c.col=darkCols(c.k);c.v=null;c.vn=0;
    if(VSZ){const tmp=new G.Mesh(PARTS*36);drawParts(tmp,c);c.vn=tmp.n;c.v=tmp.a.subarray(0,tmp.n*VSZ);}
  }
  function addCorpse(z){
    const t=z.t,wet=G.tileAt(z.x,z.z)==='W';
    const c={x:z.x,z:z.z,y:(wet?-.45:0)-G.rnd(0,.03),k:t.k,mul:z.mul||1,yaw:(z.yaw||0)+Math.PI+G.rnd(-.6,.6),born:G.time,
      day:clock()?clock().day:0,t,hp:z.max>0?z.max:t.hp*(z.mul||1),s:t.size||1,m:null,col:null};
    build(c);
    corpses.push(c);
    while(corpses.length>MAX_CORPSES)corpses.shift();
    return c;
  }
  HOOK.kill.push((z,reward)=>{
    const t=z&&z.t;if(!t)return;
    if(isSkel(z)){if(reward&&!z.dust)data().kills++;return;}     // Skelette hinterlassen keine Leiche
    if(z.noCorpse||z.boss||t.flee||(t.size||1)>1.5)return;            // besondere Gegner bleiben nicht liegen
    addCorpse(z);
  });

  /* ================= Skelette ================= */
  function skeletons(){const r=[];for(const z of G.zombies)if(isSkel(z)&&alive(z))r.push(z);return r;}
  function rattle(dist){
    const v=.012+.04*Math.max(0,1-dist/RISE_MAX);
    for(let i=0;i<6;i++)setTimeout(()=>G.beep(G.rnd(700,1500),.035,'square',v,-220),i*55+Math.random()*25);
    G.noise(.2,v*1.6,2600);
  }
  /* Lässt aus einer zufälligen passenden Leiche ein Skelett aufstehen. Gibt das Skelett zurück oder null. */
  function rise(){
    if(!corpses.length||G.zombies.length>=ZOMBIE_LIMIT)return null;
    let n=0;for(const z of G.zombies)if(isSkel(z)&&alive(z))n++;
    if(n>=MAX_SKEL)return null;
    const ok=[];
    for(let i=0;i<corpses.length;i++){const c=corpses[i],d=Math.hypot(c.x-P.x,c.z-P.z);if(d>=RISE_MIN&&d<=RISE_MAX&&!G.inLager(c.x,c.z))ok.push(i);}
    if(!ok.length)return null;
    const i=ok[Math.floor(Math.random()*ok.length)],c=corpses[i];
    corpses.splice(i,1);
    const zt=G.ZT[c.k],src=c.t&&c.t.hp>0&&!c.t.skel?c.t:zt&&!zt.skel?zt:G.ZT.N;
    const t=skType(src),hp=Math.max(1,Math.round((c.hp>0?c.hp:src.hp*c.mul)*SK_HP));
    const z=G.spawnFree('K',c.x,c.z,c.mul,{t,hp,max:hp,skel:true,noCorpse:true,from:c.k});
    G.puff(c.x,c.y+.4,c.z,BONE_DUST,8);rattle(Math.hypot(c.x-P.x,c.z-P.z));
    const d=data();if(!d.seen){d.seen=true;G.toast(HINT);}
    return z;
  }
  /* Zerfällt zu Staub: keine XP, keine Münzen. Die anderen Mods erfahren es über HOOK.kill mit reward=false. */
  function crumble(z){
    if(!alive(z))return;
    z.dying=.35;z.hp=0;z.dust=true;if(z.home)z.home.count=Math.max(0,z.home.count-1);
    G.puff(z.x,z.y+1,z.z,BONE_DUST,8);
    for(const f of HOOK.kill){try{f(z,false,false);}catch(e){console.error('Mod-Fehler',e);}}
  }
  function morning(){
    if(corpses.length){
      const near=[];
      for(const c of corpses){const dx=c.x-P.x,dz=c.z-P.z,d2=dx*dx+dz*dz;if(d2<=DRAW_DIST*DRAW_DIST)near.push([d2,c]);}
      near.sort((a,b)=>a[0]-b[0]);
      for(let i=0;i<near.length&&i<PUFF_MAX;i++){const c=near[i][1];G.puff(c.x,c.y+.3,c.z,DUST,6);}
      corpses.length=0;
    }
    let n=0,best=1e9;
    for(const z of G.zombies)if(isSkel(z)&&alive(z)){best=Math.min(best,Math.hypot(z.x-P.x,z.z-P.z));crumble(z);n++;}
    if(n&&best<40){G.noise(.5,.02+.05*(1-best/40),1400);G.beep(520,.3,'triangle',.02,-380);}
  }

  /* ================= Ablauf ================= */
  HOOK.world.push(()=>{corpses.length=0;was=null;ageT=0;});
  HOOK.update.push(dt=>{
    const n=isNight();
    if(was===null){was=n;if(n)riseT=nextRise();}
    else if(n!==was){was=n;if(n)riseT=nextRise();else morning();}
    if(n){
      if(riseT>RISE_BLOOD[1]&&isBlood())riseT=nextRise();
      riseT-=dt;if(riseT<=0){riseT=nextRise();rise();}
    }else if(corpses.length&&!hasClock()){
      ageT-=dt;if(ageT>0)return;ageT=1;
      while(corpses.length&&G.time-corpses[0].born>=NO_CLOCK_TIME){
        const c=corpses.shift();
        if(Math.hypot(c.x-P.x,c.z-P.z)<DRAW_DIST)G.puff(c.x,c.y+.3,c.z,DUST,6);
      }
    }
  });

  /* ================= Zeichnen ================= */
  HOOK.render.push((dyn,dynT,camYaw)=>{
    const n=corpses.length;if(!n)return;
    const fx=Math.sin(camYaw),fz=-Math.cos(camYaw),px=P.x,pz=P.z,t=G.time,far=DRAW_DIST*DRAW_DIST;
    for(let i=0;i<n;i++){
      const c=corpses[i],dx=c.x-px,dz=c.z-pz;
      if(dx*dx+dz*dz>far||dx*fx+dz*fz<-7||t-c.born<.25)continue;       // zu weit weg, hinter der Kamera oder der Zombie fällt noch um
      if(c.v&&dyn.a&&dyn.need){dyn.need(c.vn);dyn.a.set(c.v,dyn.n*VSZ);dyn.n+=c.vn;}
      else drawParts(dyn,c);
    }
  });

  if(G.achDef)G.achDef('corpses_k25','Knochenbrecher','Besiege '+ACH_KILLS+' Skelette',()=>data().kills>=ACH_KILLS,2);

  /* ================= Für andere Mods und Tests ================= */
  G.shared.corpses={
    get list(){return corpses;},
    get skeletons(){return skeletons();},
    get night(){return isNight();},
    get nextIn(){return riseT;},
    setNight(v){forced=v===null||v===undefined?null:!!v;},   // true Nacht, false Tag, null: nach G.shared.clock (ohne Uhr immer Tag)
    rise,                                                    // lässt sofort ein Skelett aufstehen (Regeln für Abstand und Grenzen gelten)
    /* Nimmt die nächste Leiche im Umkreis r (Standard 1) weg, zum Beispiel wenn ein anderer Mod den Zombie wiederbelebt. Gibt wahr zurück, wenn eine da war. */
    take(x,z,r){
      let best=-1,bd=r>0?r:1;
      for(let i=0;i<corpses.length;i++){const d=Math.hypot(corpses[i].x-x,corpses[i].z-z);if(d<=bd){bd=d;best=i;}}
      if(best<0)return false;
      corpses.splice(best,1);return true;
    },
    VALUES:{MAX_CORPSES,DRAW_DIST,PARTS,NO_CLOCK_TIME,RISE,RISE_BLOOD,RISE_MIN,RISE_MAX,MAX_SKEL,ZOMBIE_LIMIT,SK_HP,SK_DMG,SK_XP,SK_COINS,SK_SPEED,PUFF_MAX,ACH_KILLS}
  };
});
