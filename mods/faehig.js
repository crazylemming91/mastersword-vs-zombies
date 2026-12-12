/* Neue Fähigkeiten (Wunsch von teejay, 9.12., Foto 17871). Sie hängen sich an die Fähigkeiten-Leiste des Kerns (G.ABIL).
   - Lv 200   Blitz (Taste 6): 1.500 Schaden an Zombies in der Nähe, danach 60 s elektrisiert (alle 2 s, 50 ♥ pro Sekunde). Abklingzeit 80 s.
   - Lv 300   Eisblick (Taste 7, an/aus): Zombies, die du anschaust, bekommen 50 ♥ pro Sekunde und frieren mit 75 % Chance 5 s ein.
   - Lv 400   Blitzblick (Taste 8, an/aus): 1.005 ♥ pro Sekunde; 35 % 5 s angriffsunfähig, 15 % elektrisiert (15 ♥ pro 0,01 s = 1.500/s),
              75 % brennen (25 ♥ pro Sekunde, 10 s).
   - Lv 1.000 Pfeileblick (Taste 9, an/aus): alle 0,25 s 5.000 Schaden, 75 % Wund-Effekt 10 s (0,5 ♥ pro 0,00001 s = 50.000/s, rote Funken).
   - Lv 1.500 Boss rufen (Taste 0): ruft den Boss dieser Welt (Warnung 3 s). Abklingzeit 300 s (Vorschlag).
   - Lv 10.000 Tot (Taste ß): alle Spawner, Zombies und Bosse der Welt sind besiegt. Abklingzeit 60 s.
   Sehr kleine Abstände (0,01 s, 0,00001 s) rechnen wir in Schaden pro Sekunde um und teilen ihn in 4 Treffer pro Sekunde,
   sonst würde das Spiel ruckeln. Werte des Erfinders stehen in CFG, eigene sind als Vorschlag markiert. Für Tests: G.shared.faehig */
MVZ.mod('faehig',function(G){
  'use strict';
  const {HOOK,P,M}=G;
  const err=e=>console.error('Mod-Fehler',e);

  /* ================= Werte ================= */
  const CFG={
    blitz:{lv:200,dmg:1500,r:8/*Vorschlag*/,elT:60,elStep:2,elDps:50,cd:80},
    eis:{lv:300,dps:50,chance:.75,freeze:5,step:1/*Vorschlag*/},
    bblick:{lv:400,dmg:1005,step:1/*Vorschlag: 1.005 einmal pro Sekunde*/,stunP:.35,stunT:5,elP:.15,elDps:1500/*15 pro 0,01 s*/,elT:5/*Vorschlag*/,burnP:.75,burnDps:25,burnT:10},
    pblick:{lv:1000,dmg:5000,step:.25,woundP:.75,woundT:10,woundDps:50000/*0,5 pro 0,00001 s*/},
    boss:{off:true/*Vater 9.12.: vorerst raus*/,lv:1500,cd:300/*Vorschlag*/,warn:3/*Vorschlag*/},
    tot:{lv:10000,cd:60},
    gaze:{range:16,rangeArrow:22/*Vorschlag*/,cos:.965},   // wie der Feuerblick im Kern
    tick:.25,                                               // Schaden über Zeit: 4 Treffer pro Sekunde
    bossStun:false                                          // Vorschlag: Bosse werden von Blicken nicht eingefroren oder gelähmt (Schaden bekommen sie)
  };
  const ABIL=G.ABIL;
  const D=()=>G.data('faehig',{on:{},used:0,tot:0,called:0});
  const tf=()=>G.shared.todfx||null;
  const withCause=(k,fn)=>{const t=tf();return t&&t.withCause?t.withCause(k,fn):fn();};
  const alive=z=>z&&!z.dead&&!(z.dying>0)&&!z.hidden;
  const isBoss=z=>{if(!z||!z.t)return false;if(z.boss||(z.t.size||1)>=1.8)return true;const bf=G.shared.bossfilm;try{return !!(bf&&bf.classify&&bf.classify(z));}catch(e){return false;}};
  const hurt=(z,d,cause,burn)=>{if(!alive(z))return;withCause(cause,()=>G.hurtZombie(z,d,true,false,!!burn));};
  const lvOk=c=>G.S.level>=c.lv;

  /* ================= Zustände an Zombies (Schaden über Zeit) ================= */
  const aff=new Set();
  function dot(z,key,dps,dur,cause,burn,step){
    if(!alive(z))return;const st=z._fh||(z._fh={});const o=st[key];
    if(o){o.t=Math.max(o.t,dur);o.dps=Math.max(o.dps,dps);}else st[key]={t:dur,dps,acc:0,step:step||CFG.tick,cause,burn:!!burn};
    aff.add(z);
  }
  function stun(z,t){if(!alive(z)||(!CFG.bossStun&&isBoss(z)))return;const st=z._fh||(z._fh={});st.noAtk=Math.max(st.noAtk||0,t);z.wind=0;aff.add(z);}
  HOOK.zombie.push((z,dt)=>{const st=z._fh;if(st&&st.noAtk>0){st.noAtk-=dt;z.atkCd=Math.max(z.atkCd||0,.2);z.wind=0;}});
  function updDots(dt){
    for(const z of aff){
      if(!alive(z)||!z._fh){aff.delete(z);continue;}
      const st=z._fh;let any=st.noAtk>0;
      for(const k of['el','el2','brand','wund']){const o=st[k];if(!o)continue;
        o.t-=dt;o.acc+=dt;
        while(o.acc>=o.step&&alive(z)){o.acc-=o.step;hurt(z,o.dps*o.step,o.cause,o.burn);}
        if(o.t<=0||!alive(z))delete st[k];else any=true;}
      if(!any){delete z._fh;aff.delete(z);}
    }
  }

  /* ================= Blick (wie der Feuerblick) ================= */
  function looked(range){
    const gq=Math.cos(P.pitch),gx=Math.sin(P.yaw)*gq,gy=Math.sin(P.pitch),gz=-Math.cos(P.yaw)*gq,out=[];
    for(const z of G.zombies){if(!alive(z)||z.ghostT>0)continue;const s=(z.t&&z.t.size)||1;
      const hx=z.x-P.x,hy=z.y+1.2*s-P.y-1.7,hz=z.z-P.z,d=Math.hypot(hx,hy,hz);
      if(d>range+.5*s||d<.05)continue;
      const c=(hx*gx+hy*gy+hz*gz)/d,need=Math.min(CFG.gaze.cos,Math.cos(Math.atan2(.6*s,d)));
      if(c<need)continue;if(G.losBlocked(P.x,P.z,z.x,z.z))continue;out.push(z);}
    return out;
  }
  const tk={eis:0,bblick:0,pblick:0};
  const zaps=[],arrows=[],bolts=[];
  function gazeTick(dt){
    const d=D(),can=G.state==='play'&&P.laugh<=0&&G.S.hp>0;
    if(!can)return;
    if(d.on.eis&&lvOk(CFG.eis)){tk.eis+=dt;if(tk.eis>=CFG.eis.step){tk.eis-=CFG.eis.step;
      for(const z of looked(CFG.gaze.range)){hurt(z,CFG.eis.dps*CFG.eis.step,'eis');
        if(alive(z)&&Math.random()<CFG.eis.chance&&(CFG.bossStun||!isBoss(z))){z.frozen=Math.max(z.frozen||0,CFG.eis.freeze);G.puff(z.x,z.y+1.2,z.z,[.6,.88,1],6);}}}}
    else tk.eis=0;
    if(d.on.bblick&&lvOk(CFG.bblick)){tk.bblick+=dt;if(tk.bblick>=CFG.bblick.step){tk.bblick-=CFG.bblick.step;const c=CFG.bblick;
      for(const z of looked(CFG.gaze.range)){zaps.push({z,t:.14});hurt(z,c.dmg,'blitz');if(!alive(z))continue;
        if(Math.random()<c.stunP)stun(z,c.stunT);
        if(Math.random()<c.elP)dot(z,'el2',c.elDps,c.elT,'blitz');
        if(Math.random()<c.burnP)dot(z,'brand',c.burnDps,c.burnT,'feuer',true,1);}}}
    else tk.bblick=0;
    if(d.on.pblick&&lvOk(CFG.pblick)){tk.pblick+=dt;if(tk.pblick>=CFG.pblick.step){tk.pblick-=CFG.pblick.step;const c=CFG.pblick;
      for(const z of looked(CFG.gaze.rangeArrow)){if(arrows.length<24)arrows.push({x:P.x,y:P.y+1.45,z:P.z,z0:z,t:0,col:[[1,.3,.3],[.3,.6,1],[1,.85,.2]][Math.floor(Math.random()*3)]});
        z.byBow=true;try{hurt(z,c.dmg,'bogen');}finally{z.byBow=false;}
        if(alive(z)&&Math.random()<c.woundP)dot(z,'wund',c.woundDps,c.woundT,'bogen');}}}
    else tk.pblick=0;
  }

  /* ================= Die Fähigkeiten ================= */
  function useBlitz(){
    const c=CFG.blitz,t=G.zombies.filter(z=>alive(z)&&Math.hypot(z.x-P.x,z.z-P.z)<c.r+((z.t&&z.t.size)||1)*.4);
    if(!t.length){G.toast('Kein Zombie in der Nähe.');return false;}
    G.beep(1600,.18,'sawtooth',.05,-1300);G.noise(.35,.12,2400);
    for(const z of t){bolts.push({x:z.x,y:z.y,z:z.z,t:.25,seed:Math.random()*99});hurt(z,c.dmg,'blitz');
      if(alive(z))dot(z,'el',c.elDps,c.elT,'blitz',false,c.elStep);}
    G.toast('Blitz! '+t.length+(t.length===1?' Zombie':' Zombies')+' getroffen.');D().used++;
    return true;
  }
  function toggle(key,name){
    const d=D();d.on[key]=!d.on[key];
    G.toast(name+(d.on[key]?' an. Schau Zombies an!':' aus.'));G.beep(d.on[key]?880:440,.1,'triangle',.04,d.on[key]?300:-200);
    return false;
  }
  /* ---- Boss rufen ---- */
  const BAD_WORLD=/Arena|Entwickler|Party|Ranch/;
  const mainW=()=>G.S.world<6||!!G.W.main;
  function bossAlive(){for(const z of G.zombies)if(alive(z)&&isBoss(z))return true;const dr=G.shared.dragon;return !!(dr&&dr.active);}
  function bossCaller(){
    const w=G.S.world,SH=G.shared;
    if(G.W.uw>=2&&G.W.uw<=7&&SH.underwater&&SH.underwater.spawnBoss)return()=>SH.underwater.spawnBoss();
    if(SH.frost&&SH.frost.idx===w&&SH.frost.spawnBoss)return()=>SH.frost.spawnBoss();
    if(SH.swamp&&SH.swamp.idx===w&&SH.swamp.spawnBoss)return()=>SH.swamp.spawnBoss();
    if(!mainW()||G.W.noReset&&!G.W.main)return null;
    if(w===1&&SH.boss&&SH.boss.spawn)return()=>SH.boss.spawn();
    if(w===5&&SH.dragon&&SH.dragon.spawn&&!G.inLager(P.x,P.z))return()=>SH.dragon.spawn();
    if(SH.brothers&&SH.brothers.DEFS&&SH.brothers.DEFS[w]&&SH.brothers.spawn)return()=>SH.brothers.spawn();
    return zombieBoss;
  }
  function zombieBoss(){   /* Vorschlag: sonst kommt der Zombieboss aus dem Kern */
    for(let i=0;i<24;i++){const a=P.yaw+(i%2?1:-1)*Math.floor(i/2)*.4,r=9+(i%3)*2,x=P.x+Math.sin(a)*r,z=P.z-Math.cos(a)*r;
      if(x<2||z<2||x>G.WX-2||z>G.WZ-2||G.tileAt(x,z)!=='G'||G.inLager(x,z)||G.losBlocked(P.x,P.z,x,z))continue;
      const b=G.spawnFree('Z',x,z,1,{aggro:true,yaw:Math.atan2(P.x-x,P.z-z)});if(b){G.puff(x,1,z,[.8,.15,.15],30);G.banner('Zombieboss!');}return b;}
    return null;
  }
  let callT=-1,callFn=null;
  function useBoss(){
    if(G.NET&&G.NET.guest){G.toast('Nur der Gastgeber kann einen Boss rufen.');return false;}
    if(BAD_WORLD.test(G.W.name||'')){G.toast('Hier kann kein Boss gerufen werden.');return false;}
    if(G.inLager(P.x,P.z)){G.toast('Geh zuerst aus dem Lager. Dann kannst du einen Boss rufen.');return false;}
    if(bossAlive()||callT>=0){G.toast('Es ist schon ein Boss da.');return false;}
    const fn=bossCaller();if(!fn){G.toast('In dieser Welt gibt es keinen Boss zum Rufen.');return false;}
    callFn=fn;callT=CFG.boss.warn;
    G.banner('Achtung, Boss kommt!');G.toast('In '+CFG.boss.warn+' Sekunden kommt ein Boss. Mach dich bereit!');
    G.beep(110,.8,'sawtooth',.07,-40);D().called++;
    return true;
  }
  function bossTick(dt){
    if(callT<0)return;callT-=dt;
    if(callT<=0){callT=-1;const fn=callFn;callFn=null;let r=null;try{r=fn();}catch(e){err(e);}
      if(!r){try{r=zombieBoss();}catch(e){err(e);}}
      if(!r)G.toast('Der Boss hat keinen Platz gefunden. Versuch es woanders.');}
  }
  /* ---- Tot ---- */
  function useTot(){
    if(BAD_WORLD.test(G.W.name||'')||(G.shared.arena&&G.shared.arena.active)){G.toast('Hier wirkt „Tot“ nicht.');return false;}
    const bf=G.shared.bossfilm;if(bf&&bf.busy){G.toast('Warte, bis der Film vorbei ist.');return false;}
    let nz=0,ns=0,nb=0;
    G.beep(70,1.2,'sawtooth',.09,-30);G.noise(.9,.2,500);
    withCause('magie',()=>{
      for(let pass=0;pass<3;pass++){   // manche Bosse wechseln erst die Phase: dann noch einmal
        for(const z of G.zombies.slice()){if(!alive(z))continue;const b=isBoss(z);
          G.hurtZombie(z,Math.max(z.hp,1)+1,true,false);if(!alive(z)){if(b)nb++;else nz++;}}
        if(!G.zombies.some(alive))break;}
    });
    const dr=G.shared.dragon;if(dr&&dr.active&&dr.kill){try{if(dr.kill())nb++;}catch(e){err(e);}}
    for(const sp of G.spawners.slice()){if(sp.dead)continue;try{G.hitSpawner(sp,Math.max(1,sp.hp)+1);ns++;}catch(e){err(e);}}
    G.banner('Tot!');
    G.toast((nz+nb)+(nz+nb===1?' Zombie':' Zombies')+(nb?' (davon '+nb+(nb===1?' Boss':' Bosse')+')':'')+' und '+ns+' Spawner besiegt.');
    const d=D();d.tot++;
    return true;
  }

  /* ================= In die Leiste ================= */
  const ON=k=>()=>!!D().on[k];
  const LIST=[
    {id:'blitz',lv:CFG.blitz.lv,name:'Blitz',short:'Blitz',cd:CFG.blitz.cd,key:'6',mod:true,use:useBlitz},
    {id:'eis',lv:CFG.eis.lv,name:'Eisblick',short:'Eis&shy;blick',key:'7',mod:true,tog:true,on:ON('eis'),use:()=>toggle('eis','Eisblick')},
    {id:'bblick',lv:CFG.bblick.lv,name:'Blitzblick',short:'Blitz&shy;blick',key:'8',mod:true,tog:true,on:ON('bblick'),use:()=>toggle('bblick','Blitzblick')},
    {id:'pblick',lv:CFG.pblick.lv,name:'Pfeileblick',short:'Pfeile&shy;blick',key:'9',mod:true,tog:true,on:ON('pblick'),use:()=>toggle('pblick','Pfeileblick')},
    {id:'boss',lv:CFG.boss.lv,name:'Boss rufen',short:'Boss rufen',cd:CFG.boss.cd,key:'0',mod:true,use:useBoss},
    {id:'tot',lv:CFG.tot.lv,name:'Tot',short:'Tot',cd:CFG.tot.cd,key:'ß',mod:true,use:useTot}];
  if(ABIL&&ABIL.push){for(const a of LIST.filter(a=>!(CFG[a.id]&&CFG[a.id].off))){ABIL.push(a);while(P.acd.length<ABIL.length)P.acd.push(0);}}
  const idx=id=>ABIL.findIndex(a=>a.id===id);

  /* Handy: Leiste breiter statt höher, damit sie nicht über den Bildschirm wächst */
  G.css(`
#abil{flex-wrap:wrap-reverse;justify-content:flex-end;max-width:290px}
.ab.tog{border-style:dashed}
.ab.tog.on{border-style:solid;border-color:#7fe0ff;box-shadow:0 0 0 2px rgba(127,224,255,.35) inset;color:#fff}
.ab.tog.on::after{content:'an';position:absolute;right:2px;bottom:0;font-size:8px;color:#7fe0ff}
body.touch.abMany #abil{max-width:146px;gap:3px}
body.touch.abMany #abil .ab{width:34px;height:34px;font-size:7.5px;border-width:2px}
body.touch.abMany #abil .ab kbd{font-size:9px}
body.touch.abMany #abil .ab .cd{font-size:12px}
`);
  /* Handy: ab 7 freien Knöpfen kleiner, 4 nebeneinander (höchstens 3 Reihen) */
  let manyN=-1;
  function many(){let n=G.S.level>=150?1:0;for(const a of ABIL)if(G.S.level>=a.lv)n++;if(n!==manyN){manyN=n;document.body.classList.toggle('abMany',n>6);}}

  /* ================= Ablauf ================= */
  HOOK.update.push(dt=>{
    try{updDots(dt);gazeTick(dt);bossTick(dt);}catch(e){err(e);}
    for(let i=zaps.length-1;i>=0;i--){zaps[i].t-=dt;if(zaps[i].t<=0)zaps.splice(i,1);}
    for(let i=bolts.length-1;i>=0;i--){bolts[i].t-=dt;if(bolts[i].t<=0)bolts.splice(i,1);}
    for(let i=arrows.length-1;i>=0;i--){const a=arrows[i];a.t+=dt;if(a.t>=.16||!a.z0)arrows.splice(i,1);}
    /* Funken an Zombies mit Zustand (nur in der Nähe) */
    for(const z of aff){const st=z._fh;if(!st||Math.abs(z.x-P.x)>30||Math.abs(z.z-P.z)>30)continue;
      if(st.wund&&Math.random()<dt*9)G.puff(z.x+G.rnd(-.25,.25),z.y+G.rnd(.6,1.7),z.z+G.rnd(-.25,.25),Math.random()<.6?[1,.18,.15]:[1,.55,.2],1);
      if((st.el||st.el2)&&Math.random()<dt*6)G.puff(z.x+G.rnd(-.3,.3),z.y+G.rnd(.4,1.9),z.z+G.rnd(-.3,.3),Math.random()<.5?[1,1,.45]:[.6,.9,1],1);
      if(st.brand&&Math.random()<dt*7)G.puff(z.x+G.rnd(-.25,.25),z.y+G.rnd(.5,1.8),z.z+G.rnd(-.25,.25),[1,.5+Math.random()*.35,.1],1);}
  });
  HOOK.world.push(()=>{aff.clear();zaps.length=0;arrows.length=0;bolts.length=0;callT=-1;callFn=null;});
  HOOK.death.push(()=>{callT=-1;callFn=null;});
  HOOK.hud.push(st=>{try{many();}catch(e){}const d=D(),n=[];if(d.on.eis&&lvOk(CFG.eis))n.push('Eisblick');if(d.on.bblick&&lvOk(CFG.bblick))n.push('Blitzblick');if(d.on.pblick&&lvOk(CFG.pblick))n.push('Pfeileblick');
    if(n.length)st.push(n.join(', ')+' an');if(callT>=0)st.push('Boss kommt in '+Math.ceil(callT)+' s');});

  /* ================= Zeichnen ================= */
  HOOK.render.push((dyn,dynT)=>{
    try{
      for(const q of zaps){const z=q.z;if(!z)continue;const a=[P.x+Math.sin(P.yaw)*.6,P.y+1.3,P.z-Math.cos(P.yaw)*.6],b=[z.x,z.y+1.2*((z.t&&z.t.size)||1),z.z],n=8;
        for(let i=1;i<n;i++){const k=i/n,x=a[0]+(b[0]-a[0])*k+(Math.random()-.5)*.35,y=a[1]+(b[1]-a[1])*k+(Math.random()-.5)*.35,zz=a[2]+(b[2]-a[2])*k+(Math.random()-.5)*.35,e=.05;
          dyn.box(null,x-e,y-e,zz-e,x+e,y+e,zz+e,[1,1,.7]);const g=.14;dynT.box(null,x-g,y-g,zz-g,x+g,y+g,zz+g,[1,.95,.35],.4);}}
      for(const q of bolts){const al=Math.min(1,q.t/.25),n=9;let px=q.x,py=q.y+14,pz=q.z;   /* Zickzack-Blitz von oben: dünne helle Kette */
        for(let i=1;i<=n;i++){const k=i/n,nx=q.x+(i<n?Math.sin(q.seed+i*2.1)*.7:0),ny=q.y+14-(14-1.3)*k,nz=q.z+(i<n?Math.cos(q.seed+i*1.7)*.7:0),m=Math.ceil(Math.hypot(nx-px,ny-py,nz-pz)/.3);
          for(let j=0;j<m;j++){const u=j/m,x=px+(nx-px)*u,y=py+(ny-py)*u,z=pz+(nz-pz)*u,e=.06,g=.17;dyn.box(null,x-e,y-e,z-e,x+e,y+e,z+e,[1,1,.75]);dynT.box(null,x-g,y-g,z-g,x+g,y+g,z+g,[1,.95,.35],.4*al);}
          px=nx;py=ny;pz=nz;}}
      for(const a of arrows){const z=a.z0,k=Math.min(1,a.t/.16),tx=z.x,ty=z.y+1.2*((z.t&&z.t.size)||1),tz=z.z;
        const x=a.x+(tx-a.x)*k,y=a.y+(ty-a.y)*k,zz=a.z+(tz-a.z)*k,yaw=Math.atan2(tx-a.x,tz-a.z);
        const m=M.mul(M.tr(x,y,zz),M.ry(yaw));dyn.box(m,-.025,-.025,-.4,.025,.025,.4,[.55,.36,.18]);dyn.box(m,-.06,-.012,-.42,.06,.012,-.28,a.col);}
      /* Gelähmt: kleine graue Kringel über dem Kopf */
      for(const z of aff){const st=z._fh;if(!st||!(st.noAtk>0)||!alive(z))continue;const s=(z.t&&z.t.size)||1,y=z.y+2.35*s;
        for(let i=0;i<3;i++){const q=G.time*3+i*2.094,x=z.x+Math.cos(q)*.3*s,zz=z.z+Math.sin(q)*.3*s,e=.06;dynT.box(null,x-e,y-e,zz-e,x+e,y+e,zz+e,[.85,.85,.95],.9);}}
    }catch(e){err(e);}
  });

  /* ================= Erfolge ================= */
  if(G.achDef){
    G.achDef('fh_tot','Alles auf einmal','Benutze die Fähigkeit „Tot“',()=>D().tot>=1,5);
  }

  G.shared.faehig={CFG,LIST,data:D,idx,looked,dot,stun,get aff(){return aff;},get callT(){return callT;},fx:{zaps,arrows,bolts},
    use(id){const i=idx(id);if(i>=0)G.P.acd[i]=0;const a=ABIL[i];if(!a)return false;const r=a.use(i);if(r&&a.cd)G.P.acd[i]=a.cd;return r;},
    setOn(id,v){D().on[id]=v!==false;},bossCaller,zombieBoss,bossAlive};
});
