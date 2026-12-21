/* Sterbe-Animationen im Hardcore (Wunsch des Erfinders, WUENSCHE.md vom 21.12., Abschnitt 7, Foto 18742).
   Gilt in der Hardcore-Welt (G.shared.hcwelt.inWorld(), Zombies mit z.hc) und im Rostwerk (Party-Spiel 33, mods/zhardcore2.js).
   - Jeder Treffer: der Zombie blutet 3 s (rote Comic-Tropfen).                                       (Erfinder)
   - Jeder Tod dauert 3 s, danach bleibt der Zombie 5 Minuten liegen (nicht anklickbar).              (Erfinder)
   - Messer: kippt um, der Kopf fällt ab und rollt weg.                                               (Erfinder)
   - Bogen: fällt nach hinten, die Pfeile stecken in ihm.                                             (Erfinder)
   - Hand oder Knockback-Stick: fliegt durch die Luft, liegt mit verdrehten Armen und Beinen.         (Erfinder)
   - Sonne: die Haut wird schwarz-rot verbrannt, er zerfällt zu Asche.                                (Erfinder)
   - Rostwerk: dort ist die Waffe das Schwert; wir nehmen die Messer-Animation (Vorschlag, CFG.RW).
   Kindgerecht: Blut nur als kleine rote Comic-Tropfen, kein Ekel-Detail.
   Waffe des letzten Treffers: z._hcW (setzt mods/hcwelt.js vor jedem Treffer). Der Kern zeichnet den Zombie nicht mehr (z.fxOwn),
   corpses.js legt keine zweite Leiche hin (z.noCorpse), todfx.js lässt ihn in Ruhe. Zahlen ohne „Erfinder“ sind Vorschläge. Für Tests: G.shared.hcfx */
MVZ.mod('hcfx',function(G){
  'use strict';
  const {HOOK,P,M}=G,SH=G.shared;
  const err=e=>console.error('Mod-Fehler',e);

  /* ================= Werte ================= */
  const CFG={
    BLEED:3,                 // Erfinder: jeder Treffer, der Zombie blutet 3 s
    DIE:3,                   // Erfinder: jeder Tod dauert 3 s
    LIE:300,                 // Erfinder: danach bleibt er 5 Minuten liegen
    SINK:3,                  // Vorschlag: am Ende versinkt er in 3 s im Boden
    MAX:36,MAX_TOUCH:12,     // Vorschlag: so viele liegen höchstens (Handy weniger), die ältesten verschwinden zuerst
    DIST:55,                 // Vorschlag: nur so weit weg zeichnen
    DROPS:7,DROPS_TOUCH:4,   // Vorschlag: Blut-Tropfen pro Sekunde je blutendem Zombie
    ROLL:1.7,                // Vorschlag: so weit rollt der Kopf (Blöcke)
    FLY:{hand:2,stick:3.4},  // Vorschlag: so weit fliegt er bei Hand und Knockback-Stick (Stick: Erfinder stößt 3 Blöcke weg)
    ARROWS:5,                // Vorschlag: höchstens so viele Pfeile stecken
    RW:'messer',             // Vorschlag: Rostwerk-Schwert = Messer-Animation
    on:true                  // Test-Schalter
  };
  const KINDS=['messer','bogen','hand','stick','sonne'];
  const BLOOD=[.8,.05,.07],BLOOD2=[.95,.15,.15];
  const BURNT=[.22,.05,.03],ASH=[.4,.39,.38],ASH2=[.28,.27,.27];
  const RWCOL={leg:[.3,.28,.32],arm:[.5,.62,.42],body:[.38,.33,.3],head:[.5,.62,.42]};

  /* ================= Helfer ================= */
  const clamp=(v,a,b)=>v<a?a:v>b?b:v,ease=t=>t<=0?0:t>=1?1:1-(1-t)*(1-t);
  const mix=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k];
  const mixCol=(c,t,k)=>({leg:mix(c.leg,t,k),arm:mix(c.arm,t,k),body:mix(c.body,t,k),head:mix(c.head,t,k)});
  const ap=(m,x,y,z)=>[m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]];
  const scl=(x,y,z)=>[x,0,0,0,0,y,0,0,0,0,z,0,0,0,0,1];
  const touch=()=>{try{return !!G.touch;}catch(e){return false;}};
  const HW=()=>SH.hcwelt||null;
  const inHC=()=>{const h=HW();try{return !!(h&&h.inWorld());}catch(e){return false;}};
  const isHc=z=>!!z&&(z.hc||!!(z.t&&z.t.hcw));
  const alive=z=>!!z&&!z.dead&&!(z.dying>0);
  const RW=()=>{const r=SH.zhardcore;return r&&r.on?r:null;};
  let seedN=1;
  const rnd=(f,i)=>{const v=Math.sin(f.seed*12.9898+i*78.233)*43758.5453;return v-Math.floor(v);};

  /* Puppe wie der Zweibeiner des Kerns. o: {legL,legR,armL,armR (rx), twL,twR,twaL,twaR (rz, verdreht), head:false = ohne Kopf} */
  function doll(mesh,b,s,col,o,face,al){
    for(const sd of[-1,1]){
      const L=sd<0;
      let m=M.mul(b,M.mul(M.tr(sd*.15*s,.75*s,0),M.mul(M.rx(L?o.legR||0:o.legL||0),M.rz(L?o.twR||0:o.twL||0))));
      mesh.box(m,-.125*s,-.75*s,-.125*s,.125*s,0,.125*s,col.leg,al);
      m=M.mul(b,M.mul(M.tr(sd*.41*s,1.42*s,0),M.mul(M.rx(L?o.armR:o.armL),M.rz(L?o.twaR||0:o.twaL||0))));
      mesh.box(m,-.1*s,-.68*s,-.1*s,.1*s,.06*s,.1*s,col.arm,al);
    }
    mesh.box(b,-.3*s,.75*s,-.16*s,.3*s,1.5*s,.16*s,col.body,al);
    if(o.head!==false){mesh.box(b,-.26*s,1.5*s,-.26*s,.26*s,2.02*s,.26*s,col.head,al);if(face)try{face(mesh,b,s,al);}catch(e){}}
    else mesh.box(b,-.17*s,1.5*s,-.12*s,.17*s,1.53*s,.12*s,BLOOD,al);    // Comic: kleiner roter Fleck am Hals
  }
  function head(mesh,b,s,col,face,al){
    /* Kopf allein: Mitte bei (0,0,0) */
    const hb=M.mul(b,M.tr(0,-1.76*s,0));
    mesh.box(hb,-.26*s,1.5*s,-.26*s,.26*s,2.02*s,.26*s,col.head,al);if(face)try{face(mesh,hb,s,al);}catch(e){}
    mesh.box(hb,-.17*s,1.49*s,-.12*s,.17*s,1.5*s,.12*s,BLOOD,al);
  }

  /* ================= Zustand ================= */
  const bodies=[];        // tote Zombies (Animation, danach liegen)
  const bleeders=new Set();
  const rwBleed=[];       // Rostwerk: Blut-Uhr je Zombie-Platz
  let rwCache=[];         // Rostwerk: letzte Plätze der Zombies (für die Blickrichtung beim Tod)
  let stats={made:0,byKind:{}};

  function limit(){const mx=touch()?CFG.MAX_TOUCH:CFG.MAX;while(bodies.length>mx)bodies.shift();}
  function make(kind,x,y,z,yaw,s,col,face,o){
    if(!CFG.on||!KINDS.includes(kind))return null;
    const f=Object.assign({kind,x,y,z,yaw:yaw||0,s:s||1,col,face:face||null,t:0,seed:seedN++,arr:1,rw:false},o||{});
    let dx=x-P.x,dz=z-P.z;const l=Math.hypot(dx,dz)||1;f.px=dx/l;f.pz=dz/l;            // weg vom Spieler
    if(kind==='bogen'||kind==='hand'||kind==='stick')f.yaw=Math.atan2(-f.px,-f.pz);     // schaut zum Spieler, fällt/fliegt von ihm weg
    if(kind==='messer'){const sd=rnd(f,7)<.5?-1:1;f.hx=f.px*.6+(-f.pz)*sd*.8;f.hz=f.pz*.6+f.px*sd*.8;const hl=Math.hypot(f.hx,f.hz)||1;f.hx/=hl;f.hz/=hl;}
    if(kind==='hand'||kind==='stick'){const d=CFG.FLY[kind];f.ex=f.px*d;f.ez=f.pz*d;}
    bodies.push(f);limit();stats.made++;stats.byKind[kind]=(stats.byKind[kind]||0)+1;
    return f;
  }

  /* ================= Hardcore-Welt ================= */
  HOOK.hurt.push((z,d)=>{
    if(!isHc(z)||!inHC())return;
    z._hcBl=G.time+CFG.BLEED;bleeders.add(z);
    if(z._hcW==='bogen')z._hcArr=Math.min(CFG.ARROWS,(z._hcArr||0)+1);
  });
  /* Vor todfx.js und corpses.js: wir zeichnen selbst */
  HOOK.kill.unshift((z)=>{
    try{
      if(!z||!isHc(z)||!inHC()||!CFG.on)return;
      if(Math.hypot(z.x-P.x,z.z-P.z)>CFG.DIST*1.5)return;
      const t=z.t||{},kind=KINDS.includes(z._hcW)?z._hcW:'hand';
      const col=z.col||G.ZCOLS[t.k]||G.ZCOLS.N,s=(z.grow||1)*(t.size||1);
      z.fxOwn=true;z.noCorpse=true;
      make(kind,z.x,z.y||0,z.z,z.yaw,s,col,G.ZFACES[t.k]||null,{arr:Math.max(1,z._hcArr||1)});
      bleeders.delete(z);
    }catch(e){err(e);}
  });

  /* ================= Rostwerk (Party-Spiel 33) ================= */
  function rwHook(){
    const r=SH.zhardcore,g=r&&r.GAME;if(!g||g._hcfx)return;g._hcfx=true;
    const o=g.onEv;
    g.onEv=function(ctx,ev){const res=o.apply(this,arguments);try{rwEv(ctx,ev);}catch(e){err(e);}return res;};
  }
  function nearestZ(list,x,z,maxD){let bk=-1,bd=maxD||1.6;(list||[]).forEach((q,k)=>{if(!q)return;const d=Math.hypot(q.x-x,q.z-z);if(d<bd){bd=d;bk=k;}});return bk;}
  function rwEv(ctx,ev){
    if(!CFG.on||!ev)return;const r=SH.zhardcore;if(!r)return;
    if(ev.k==='hit'){const k=nearestZ(ctx.s&&ctx.s.z,ev.x,ev.z);if(k>=0)rwBleed[k]=G.time+CFG.BLEED;}
    else if(ev.k==='die'){
      const k=nearestZ(rwCache,ev.x,ev.z,2.5),c=k>=0?rwCache[k]:null;if(k>=0)rwBleed[k]=0;
      const q=ctx.s&&ctx.s.p&&ctx.s.p[ev.i];let yaw=c?c.yaw:0;
      if(q&&q.x!==undefined)yaw=Math.atan2(q.x-ev.x,q.z-ev.z);
      const f=make(CFG.RW,ev.x,r.Y0,ev.z,yaw,1,RWCOL,null,{rw:true});
      if(f&&q&&q.x!==undefined){const dx=ev.x-q.x,dz=ev.z-q.z,l=Math.hypot(dx,dz)||1;f.px=dx/l;f.pz=dz/l;}
    }
  }

  /* ================= Ablauf ================= */
  HOOK.update.push(dt=>{
    try{
      rwHook();
      for(let i=bodies.length-1;i>=0;i--){const f=bodies[i];f.t+=dt;if(f.t>=CFG.DIE+CFG.LIE+CFG.SINK)bodies.splice(i,1);}
      const hc=inHC(),rw=RW();
      if(!hc&&!rw){if(bodies.length)bodies.length=0;bleeders.clear();rwBleed.length=0;return;}
      if(!rw&&bodies.some(f=>f.rw)){for(let i=bodies.length-1;i>=0;i--)if(bodies[i].rw)bodies.splice(i,1);}
      const rate=(touch()?CFG.DROPS_TOUCH:CFG.DROPS)*dt;
      if(hc){for(const z of bleeders){if(!alive(z)||!(z._hcBl>G.time)){bleeders.delete(z);continue;}
        if(Math.abs(z.x-P.x)>CFG.DIST||Math.abs(z.z-P.z)>CFG.DIST)continue;
        if(Math.random()<rate)drop(z.x,(z.y||0)+(1+Math.random()*.8)*((z.t&&z.t.size)||1),z.z);}}
      if(rw){const m=rw.match,zs=(m&&m.s&&m.s.z)||[];
        rwCache=zs.map(q=>q?{x:q.x,z:q.z,yaw:q.yaw||0}:null);
        zs.forEach((q,k)=>{if(q&&rwBleed[k]>G.time&&Math.random()<rate)drop(q.x,rw.Y0+1+Math.random()*.7,q.z);});}
      /* frisch Gestorbene bluten noch kurz (Comic-Tropfen) */
      for(const f of bodies){if(f.t>CFG.DIE||f.kind==='sonne')continue;if(Math.random()<rate*.6){const hp=f.kind==='messer'&&f.hp?f.hp:[f.x,f.y+.5,f.z];drop(hp[0],hp[1]+.2,hp[2]);}}
    }catch(e){err(e);}
  });
  function drop(x,y,z){G.parts.push({x:x+(Math.random()-.5)*.35,y,z:z+(Math.random()-.5)*.35,vx:(Math.random()-.5)*.6,vy:.6+Math.random(),vz:(Math.random()-.5)*.6,life:.5,c:Math.random()<.5?BLOOD:BLOOD2,s:.05});}
  HOOK.world.push(()=>{bodies.length=0;bleeders.clear();rwBleed.length=0;rwCache=[];});

  /* ================= Zeichnen ================= */
  const ZA=-1.45;   // Zombie-Arme nach vorn
  function sinkY(f){const u=f.t-CFG.DIE-CFG.LIE;return u>0?-ease(u/CFG.SINK)*.5*f.s:0;}
  function drawMesser(dyn,f){
    const t=f.t,s=f.s,y0=f.y+sinkY(f);
    const a=ease(clamp(t/.9,0,1))*Math.PI/2;let bump=0;if(t>.9&&t<1.15)bump=Math.sin((t-.9)/.25*Math.PI)*.08;
    const b=M.mul(M.mul(M.tr(f.x,y0+.2*s*Math.sin(a),f.z),M.ry(f.yaw)),M.rx(-(a-bump)));
    const arm=ZA+Math.min(1,t*2)*.9;
    const off=t>=.65;
    doll(dyn,b,s,f.col,{legL:.1,legR:-.1,armL:arm,armR:arm+.15,head:!off},f.face,1);
    /* Hals für die Tropfen */
    const nk=ap(b,0,1.55*s,0);f.hp=nk;
    if(off){
      /* Kopf fällt ab und rollt weg */
      const u=t-.65,k=ease(clamp(u/1.6,0,1)),d=CFG.ROLL*s*k,hr=.26*s;
      const n0=f.n0||(f.n0=nk.slice());
      const fallK=clamp(u/.35,0,1),hy=n0[1]+.2*s+(y0+hr-n0[1]-.2*s)*fallK*fallK;
      const hx=n0[0]+f.hx*d,hz=n0[2]+f.hz*d;
      const roll=d/hr,hb=M.mul(M.mul(M.tr(hx,hy,hz),M.ry(Math.atan2(f.hx,f.hz))),M.rx(roll));
      head(dyn,hb,s,f.col,f.face,1);
    }
  }
  function drawBogen(dyn,f){
    const t=f.t,s=f.s,y0=f.y+sinkY(f);
    const a=ease(clamp(t/.5,0,1))*Math.PI/2;let bump=0;if(t>.5&&t<.72)bump=Math.sin((t-.5)/.22*Math.PI)*.12;
    const k=ease(clamp(t/.45,0,1))*.7,ox=f.px*k,oz=f.pz*k;
    const b=M.mul(M.mul(M.tr(f.x+ox,y0+.2*s*Math.sin(a),f.z+oz),M.ry(f.yaw)),M.rx(-(a-bump)));
    const arm=ZA+Math.min(1,t*3)*.6;
    doll(dyn,b,s,f.col,{legL:.15,legR:-.05,armL:arm,armR:arm+.1},f.face,1);
    const n=clamp(f.arr|0,1,CFG.ARROWS);
    for(let i=0;i<n;i++){const y=(.95+((i*.29+rnd(f,i)*.2)%1)*.95)*s,x=(rnd(f,i+3)-.5)*.4*s;
      const m=M.mul(b,M.mul(M.tr(x,y,.12*s),M.mul(M.ry((rnd(f,i+5)-.5)*.6),M.rx((rnd(f,i+9)-.5)*.6))));
      dyn.box(m,-.022,-.022,0,.022,.022,.6,[.55,.36,.18]);dyn.box(m,-.06,-.01,.48,.06,.01,.62,[.92,.92,.9]);dyn.box(m,-.01,-.06,.48,.01,.06,.62,[.92,.92,.9]);}
    if(t<.4)f.hp=ap(b,0,1.3*s,.2*s);
  }
  function drawFly(dyn,f){
    const t=f.t,s=f.s,y0=f.y+sinkY(f),T=.9,k=clamp(t/T,0,1),e=ease(k);
    const x=f.x+f.ex*e,z=f.z+f.ez*e;
    let y=y0+(k<1?Math.sin(k*Math.PI)*1.3*s:0);
    if(t>T&&t<T+.3)y+=Math.sin((t-T)/.3*Math.PI)*.18*s;                  // kleiner Hüpfer beim Aufprall
    /* Dreht sich im Flug, landet auf dem Bauch (Gesicht nach unten) */
    const spin=k<1?k*(Math.PI*2+Math.PI/2):Math.PI/2+Math.PI*2;
    const pv=(.9-.72*k)*s;   // Drehpunkt in der Körpermitte, nach der Landung liegt sie knapp über dem Boden
    const b=M.mul(M.mul(M.tr(x,y+pv,z),M.ry(f.yaw)),M.mul(M.rx(spin),M.tr(0,-.9*s,0)));
    const w=clamp((t-T)/.4,0,1);   // Glieder verdrehen sich nach der Landung
    const fl=k<1?Math.sin(t*14)*.6:0;
    doll(dyn,b,s,f.col,{legL:fl+w*(.9+rnd(f,1)*.5),legR:-fl-w*(.7+rnd(f,2)*.6),twL:w*(.6+rnd(f,3)*.5),twR:-w*(.8+rnd(f,4)*.4),
      armL:ZA+fl*1.5-w*(1.3+rnd(f,5)*.6),armR:ZA-fl*1.5+w*(1.8+rnd(f,6)*.5),twaL:w*1.1,twaR:-w*(.5+rnd(f,8)*.7)},f.face,1);
    f.hp=[x,y+.6*s,z];
  }
  function drawSonne(dyn,dynT,f){
    const t=f.t,s=f.s,burnT=1.6,end=CFG.DIE;
    if(t<burnT){
      const k=t/burnT,b=M.mul(M.tr(f.x,f.y,f.z),M.ry(f.yaw+Math.sin(t*9)*.06*(1-k)));
      /* Haut wird schwarz-rot */
      const c=mixCol(f.col,BURNT,clamp(k*1.25,0,1));const glow=.5+.5*Math.sin(G.time*11+f.seed);
      doll(dyn,b,s,c,{legL:Math.sin(t*12)*.2,legR:-Math.sin(t*12)*.2,armL:ZA+k*1.2,armR:ZA+k*1.1},null,1);
      for(let i=0;i<6;i++){const q=ap(b,(rnd(f,i)-.5)*.5*s,(.3+rnd(f,i+10)*1.6)*s,.17*s),e=.05*s;
        dyn.box(null,q[0]-e,q[1]-e,q[2]-e,q[0]+e,q[1]+e,q[2]+e,mix([.7,.1,.04],[1,.55,.1],glow*k));}
      for(let i=0;i<8;i++){const ph=(G.time*1.6+i/8)%1,a=i*2.4+f.seed,r=(.25+.12*Math.sin(i*3.1))*s,x=f.x+Math.cos(a)*r,z=f.z+Math.sin(a)*r,y=f.y+(.2+ph*2)*s,e=(.13-.09*ph)*s;
        if(dynT)dynT.box(null,x-e,y-e,z-e,x+e,y+e,z+e,[1,.45+.4*(1-ph),.1],.85);}
      return;}
    /* Zerfällt zu Asche: wird kleiner und grau, danach ein Asche-Häufchen */
    const u=t-burnT,kk=clamp(u/(end-burnT),0,1);
    if(kk<1){const sy=1-.85*ease(kk),b=M.mul(M.mul(M.tr(f.x,f.y,f.z),M.ry(f.yaw)),scl(1+.3*kk,sy,1+.3*kk));
      doll(dyn,b,s,mixCol(mixCol(f.col,BURNT,1),ASH,ease(kk)),{armL:ZA+1.2,armR:ZA+1.1},null,1);
      if(Math.random()<.3)G.parts.push({x:f.x+(Math.random()-.5)*.6*s,y:f.y+(.3+Math.random())*s*sy,z:f.z+(Math.random()-.5)*.6*s,vx:(Math.random()-.5),vy:1.5,vz:(Math.random()-.5),life:.4,c:ASH,s:.06});}
    const g=ease(clamp(kk*1.4,0,1)),y=f.y+sinkY(f),s2=s*1.25*g;if(s2<.01)return;
    dyn.box(null,f.x-.5*s2,y,f.z-.42*s2,f.x+.5*s2,y+.13*s2,f.z+.42*s2,ASH2);
    dyn.box(null,f.x-.34*s2,y+.13*s2,f.z-.3*s2,f.x+.32*s2,y+.26*s2,f.z+.3*s2,ASH);
    dyn.box(null,f.x-.18*s2,y+.26*s2,f.z-.16*s2,f.x+.17*s2,y+.36*s2,f.z+.15*s2,[.5,.48,.47]);
    if(t<end+15)for(let i=0;i<4;i++){const fl=.5+.5*Math.sin(G.time*(5+i)+i*2),x=f.x+(rnd(f,i)-.5)*.6*s2,z=f.z+(rnd(f,i+20)-.5)*.55*s2,yy=y+(.13+rnd(f,i+40)*.16)*s2,e=.045*s2+.01;
      dyn.box(null,x-e,yy-e,z-e,x+e,yy+e,z+e,mix([.55,.12,.05],[1,.55,.15],fl*(1-(t-end)/15)));}
  }
  HOOK.render.push((dyn,dynT)=>{
    if(!bodies.length)return;
    const far=CFG.DIST;
    for(const f of bodies){if(Math.abs(f.x-P.x)>far||Math.abs(f.z-P.z)>far)continue;
      try{
        if(f.kind==='messer')drawMesser(dyn,f);
        else if(f.kind==='bogen')drawBogen(dyn,f);
        else if(f.kind==='hand'||f.kind==='stick')drawFly(dyn,f);
        else if(f.kind==='sonne')drawSonne(dyn,dynT,f);
      }catch(e){err(e);f.t=CFG.DIE+CFG.LIE+CFG.SINK;}}
  });

  /* ================= Für Tests und andere Mods ================= */
  G.shared.hcfx={CFG,KINDS,get bodies(){return bodies;},get bleeders(){return bleeders;},get stats(){return stats;},
    /* Test: eine Animation an einer Stelle zeigen */
    play(kind,x,z,o){const y=o&&o.y!=null?o.y:Math.max(0,G.groundAt(x,z));return make(kind,x,y,z,o&&o.yaw||0,o&&o.s||1,(o&&o.col)||G.ZCOLS.HCN||G.ZCOLS.N,(o&&o.face)||null,o);},
    clear(){bodies.length=0;bleeders.clear();}};
});
