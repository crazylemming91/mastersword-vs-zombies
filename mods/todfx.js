/* Tod-Animationen je Waffe (Wunsch von teejay, 9.12., Foto 17870). Kindgerecht und bunt, kein Blut.
   Je nachdem, womit ein Zombie besiegt wurde:
   - schwert: kippt nach hinten um, liegt kurz mit Sternchen am Boden und verblasst (dann liegt dort die Leiche aus corpses.js)
   - bogen:   wird nach hinten gestoßen, fällt um, bunte Pfeile stecken in ihm
   - magie:   (Quallen-Stab, Masterschwert-Strahl, Fähigkeit „Auflösen“, „Tot“) löst sich in bunte Pixel auf
   - eis:     (Eisblick) zerfällt in Eis-Pixel
   - blitz:   (Blitz-Fähigkeiten, Blitz-Schwert-Sprung, Gewitter) Blitz von oben, zuckt, wird schwarz, zerfällt
   - feuer:   (Brennen, Feuerblick, Feuer-Schwert, Feuerpfeile) verbrennt zu einem glühenden Asche-Häufchen
   Andere Ursachen und Bosse: bisherige Animation des Kerns.
   Kern-Haken: z.fxOwn (der Kern zeichnet den sterbenden Zombie dann nicht), P.abilNow (gerade benutzte Kern-Fähigkeit).
   Mehrspieler: mp.js schickt die Ursache (z._fxC) bei Treffern und beim Tod mit. Alle Zahlen sind Vorschläge. Für Tests: G.shared.todfx */
MVZ.mod('todfx',function(G){
  'use strict';
  const {HOOK,P,M}=G;
  const err=e=>console.error('Mod-Fehler',e);

  /* ================= Werte (Vorschläge) ================= */
  const CFG={
    max:18,maxTouch:8,          // so viele Tod-Animationen gleichzeitig (Handy weniger), danach die alte Animation
    dist:45,                    // weiter weg: alte Animation
    dur:{schwert:2.4,bogen:2.4,magie:1.7,eis:1.7,blitz:1.7,feuer:2.9},
    on:true                     // Test-Schalter
  };
  const KINDS=Object.keys(CFG.dur);
  const RAIN=[[1,.27,.27],[1,.6,.15],[1,.9,.2],[.35,.95,.35],[.25,.85,1],[.45,.45,1],[.95,.4,.95]];
  const ICE=[[.85,.97,1],[.55,.85,1],[.35,.7,1],[1,1,1],[.6,1,.95]];
  const CHAR=[[.1,.1,.12],[.18,.17,.2],[.06,.06,.08],[.28,.26,.3]];
  const FIRE=[[1,.85,.2],[1,.55,.1],[1,.3,.08],[1,.95,.55]];
  const FEATHER=[[1,.25,.25],[.25,.6,1],[1,.85,.15],[.3,.9,.4]];

  /* ================= Helfer ================= */
  const clamp=(v,a,b)=>v<a?a:v>b?b:v,ease=t=>t<=0?0:t>=1?1:1-(1-t)*(1-t);
  const mix=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k];
  const mixCol=(c,t,k)=>({leg:mix(c.leg,t,k),arm:mix(c.arm,t,k),body:mix(c.body,t,k),head:mix(c.head,t,k)});
  const ap=(m,x,y,z)=>[m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]];
  const scl=(x,y,z)=>[x,0,0,0,0,y,0,0,0,0,z,0,0,0,0,1];
  const isTouch=()=>{try{return !!G.touch;}catch(e){return false;}};
  /* Figur wie der Zweibeiner des Kerns, aber mit beliebiger Grund-Matrix (zum Umkippen) */
  function figure(mesh,b,s,col,legA,armA,armB,face,al){
    for(const sd of[-1,1]){
      let m=M.mul(b,M.mul(M.tr(sd*.15*s,.75*s,0),M.rx(sd*legA)));
      mesh.box(m,-.125*s,-.75*s,-.125*s,.125*s,0,.125*s,col.leg,al);
      m=M.mul(b,M.mul(M.tr(sd*.41*s,1.42*s,0),M.rx(sd<0?armA:armB)));
      mesh.box(m,-.1*s,-.68*s,-.1*s,.1*s,.06*s,.1*s,col.arm,al);
    }
    mesh.box(b,-.3*s,.75*s,-.16*s,.3*s,1.5*s,.16*s,col.body,al);
    mesh.box(b,-.26*s,1.5*s,-.26*s,.26*s,2.02*s,.26*s,col.head,al);
    if(face)try{face(mesh,b,s,al);}catch(e){}
  }
  /* Punkte auf der Figur (für Pixel und Brocken): [x,y,z] im Figur-Raum, mit Farbe des Körperteils */
  function samples(s,col,step){
    const out=[],arm=-1.45;
    const part=(m,x0,x1,y0,y1,nx,ny,c)=>{for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){if((i+j)%step)continue;
      const x=x0+(x1-x0)*(i+.5)/nx,y=y0+(y1-y0)*(j+.5)/ny;out.push({p:ap(m,x,y,0),c});}};
    for(const sd of[-1,1]){
      part(M.mul(M.tr(sd*.15*s,.75*s,0),M.rx(0)),-.125*s,.125*s,-.75*s,0,2,3,col.leg);
      part(M.mul(M.tr(sd*.41*s,1.42*s,0),M.rx(arm)),-.1*s,.1*s,-.68*s,.06*s,2,3,col.arm);
    }
    part(M.tr(0,0,0),-.3*s,.3*s,.75*s,1.5*s,3,4,col.body);
    part(M.tr(0,0,0),-.26*s,.26*s,1.5*s,2.02*s,3,3,col.head);
    return out;
  }

  /* ================= Zustand ================= */
  const fx=[];let seedN=1,swingT=-1,count=0,force=null;
  const rnd=(f,i)=>{const v=Math.sin(f.seed*12.9898+i*78.233)*43758.5453;return v-Math.floor(v);};
  HOOK.attack.push(()=>{swingT=G.time;});

  /* ================= Woran ist er gestorben? ================= */
  function causeNow(z,byPlayer,burn){
    if(!z)return null;
    if(z._fxG!==undefined)return z._fxG||null;              // vom Mitspieler mitgeschickt
    if(force)return force;                                   // Fähigkeiten setzen das kurz (mods/faehig.js)
    if(burn)return 'feuer';
    if(z.byBow)return 'bogen';
    if(z._chain)return 'blitz';                              // Blitz-Schwert springt über (elements.js)
    const w=G.shared.weather;
    if(!byPlayer&&w&&w.bolt&&w.BOLT&&w.bolt.life>=w.BOLT.life-1e-6&&Math.hypot(z.x-w.bolt.x,z.z-w.bolt.z)<=(w.BOLT.zr||3)+.6)return 'blitz';
    if(!byPlayer)return null;
    if(P.abilNow===0||P.abilNow===4)return 'magie';          // Kern-Fähigkeiten „Auflösen“ und „Alle auflösen“
    const h=G.shared.holy;if(h&&h.beams&&h.beams.some(b=>b.hit&&b.hit.has&&b.hit.has(z)))return 'magie';   // Strahl des Masterschwerts
    const sel=G.sel;
    if(sel==='sword'&&G.time===swingT)return 'schwert';
    if(sel==='meerwaffe'&&P.swing===.0001){const m=G.shared.meer,wp=m&&m.weapon&&m.weapon();if(wp){if(wp.id==='stab')return 'magie';if(wp.kind==='melee')return 'schwert';}}
    return null;
  }
  /* Manche Mods schlagen im selben Augenblick noch einmal zu (Bonus-Treffer): dann bleibt die genauere Ursache stehen */
  HOOK.hurt.push((z,d,byPlayer,head,burn)=>{const c=causeNow(z,byPlayer,burn||z.hitBurn);
    if(z._fxT===G.time&&z._fxC&&(!c||c==='schwert'))return;z._fxC=c;z._fxT=G.time;});

  /* ================= Start einer Animation ================= */
  function skip(z){
    const t=z.t;if(!t)return true;
    if(t.draw||t.ghost||z.hidden||z.boss||(t.size||1)>1.5||z.dg||z.twBoss||z.arBoss||z.msMb||z.mfBoss||t.uwBoss)return true;
    const bf=G.shared.bossfilm;if(bf&&bf.classify){try{if(bf.classify(z))return true;}catch(e){}}
    return false;
  }
  function start(kind,z){
    if(!CFG.on||!KINDS.includes(kind))return null;
    if(fx.length>=(isTouch()?CFG.maxTouch:CFG.max))return null;
    if(Math.hypot(z.x-P.x,z.z-P.z)>CFG.dist)return null;
    const t=z.t||G.ZT.N,s=(z.grow||1)*((t&&t.size)||1),col=z.col||G.ZCOLS[t.k]||G.ZCOLS.N;
    const f={kind,x:z.x,y:z.y||0,z:z.z,yaw:z.yaw||0,s,col,face:G.ZFACES[t.k]||null,t:0,dur:CFG.dur[kind],seed:seedN++,born:G.time};
    let dx=z.x-P.x,dz=z.z-P.z;const l=Math.hypot(dx,dz)||1;f.px=dx/l;f.pz=dz/l;
    if(kind==='bogen'){f.yaw=Math.atan2(-f.px,-f.pz);}       // schaut zum Schützen, fällt von ihm weg
    if(kind==='magie'||kind==='eis'||kind==='blitz'){
      const pal=kind==='magie'?RAIN:kind==='eis'?ICE:CHAR,base=M.mul(M.tr(f.x,f.y,f.z),M.ry(f.yaw));
      f.bits=samples(s,col,kind==='blitz'?2:1).map((q,i)=>{const w=ap(base,q.p[0],q.p[1],q.p[2]);
        const a=rnd(f,i)*6.283,sp=(kind==='blitz'?.5:1.2)*(.4+rnd(f,i+50));
        return{x:w[0],y:w[1],z:w[2],vx:Math.cos(a)*sp,vz:Math.sin(a)*sp,vy:(kind==='blitz'?0:.8)+rnd(f,i+90)*(kind==='blitz'?.8:2.2),
          c:kind==='blitz'?pal[i%pal.length]:mix(pal[i%pal.length],q.c,.18),d:rnd(f,i+130)*(kind==='blitz'?.3:.25),h:(kind==='blitz'?.12:.1)*s};});
    }
    if(kind==='blitz'){const n=8;f.bolt=[];for(let i=0;i<=n;i++){const k=i/n;f.bolt.push([f.x+(i&&i<n?(rnd(f,200+i)-.5)*1.4:0),f.y+1.3*s+(14-1.3*s)*(1-k),f.z+(i&&i<n?(rnd(f,220+i)-.5)*1.4:0)]);}
      f.bolt.reverse();}
    fx.push(f);count++;
    z.fxOwn=true;
    /* Leiche aus corpses.js: bei Schwert und Bogen erst zeigen, wenn die Figur verblasst; sonst bleibt nichts übrig */
    const cs=G.shared.corpses,list=cs&&cs.list;
    if(list)for(let i=list.length-1;i>=0;i--){const c=list[i];if(c.x===z.x&&c.z===z.z){
      if(kind==='schwert'||kind==='bogen')c.born=G.time+f.dur-.7-.25;else list.splice(i,1);break;}}
    return f;
  }
  HOOK.kill.push((z,reward)=>{
    if(!z||z.dust||skip(z))return;
    const k=z._fxC;if(!k)return;
    if(z.fxOwn)return;
    start(k,z);
  });
  HOOK.update.push(dt=>{
    if(P.abilNow!==undefined&&P.abilNow!==-1)P.abilNow=-1;
    for(let i=fx.length-1;i>=0;i--){const f=fx[i];f.t+=dt;if(f.t>=f.dur)fx.splice(i,1);}
  });
  HOOK.world.push(()=>{fx.length=0;});

  /* ================= Zeichnen ================= */
  function drawFall(dyn,dynT,f,back){
    const t=f.t,s=f.s,lie=f.dur-.7;
    let a=ease(clamp(t/(back?.42:.5),0,1))*Math.PI/2;
    if(t>.5&&t<.72)a-=Math.sin((t-.5)/.22*Math.PI)*.12;      // kleiner Hüpfer beim Aufprall
    let ox=0,oz=0;if(back){const k=ease(clamp(t/.4,0,1))*.7;ox=f.px*k;oz=f.pz*k;}
    const al=t<lie?1:clamp(1-(t-lie)/.7,0,1),mesh=al<1?dynT:dyn;
    const lift=.2*s*Math.sin(a);
    const b=M.mul(M.mul(M.tr(f.x+ox,f.y+lift,f.z+oz),M.ry(f.yaw)),M.rx(-a));
    const arm=-1.45+Math.min(1,t*3)*.5;
    figure(mesh,b,s,f.col,.18*Math.sin(a),arm,arm+.1,f.face,al);
    if(back){   /* bunte Pfeile stecken vorne in Brust und Kopf */
      for(let i=0;i<3;i++){const y=(1.05+i*.3)*s,x=(rnd(f,i)-.5)*.35*s;
        const m=M.mul(b,M.mul(M.tr(x,y,.12*s),M.mul(M.ry((rnd(f,i+5)-.5)*.5),M.rx((rnd(f,i+9)-.5)*.5))));
        mesh.box(m,-.025,-.025,0,.025,.025,.62,[.55,.36,.18],al);
        mesh.box(m,-.07,-.012,.5,.07,.012,.66,FEATHER[(f.seed+i)%4],al);mesh.box(m,-.012,-.07,.5,.012,.07,.66,FEATHER[(f.seed+i+1)%4],al);}
    }else if(t>.45&&t<lie+.4){   /* Sternchen über dem Kopf */
      const h=ap(b,0,1.8*s,0);
      for(let i=0;i<3;i++){const q=G.time*4+i*2.094,r=.38*s,x=h[0]+Math.cos(q)*r,y=h[1]+.42+Math.sin(q*2)*.06,zz=h[2]+Math.sin(q)*r,e=.07;
        dynT.box(null,x-e,y-e,zz-e,x+e,y+e,zz+e,i===1?[1,.6,.9]:[1,.92,.3],al);}
    }
  }
  function drawBits(dyn,dynT,f,t0,g){
    const t=f.t-t0;if(t<0)return;
    const end=f.dur-t0,fade=clamp((end-t)/.45,0,1);
    for(const q of f.bits){const u=Math.max(0,t-q.d);
      const h=q.h*(.6+.4*fade)*fade;if(h<=.004)continue;
      const fl=q.h+f.y;let y=q.y+q.vy*u-3.2*u*u,ue=u;
      if(y<fl){const A=3.2,B=-q.vy,C=fl-q.y,disc=B*B-4*A*C;ue=disc>0?(-B+Math.sqrt(disc))/(2*A):u;if(!(ue>=0)||ue>u)ue=u;y=fl;}
      const x=q.x+q.vx*ue,z=q.z+q.vz*ue;
      const c=f.kind==='magie'?mix(q.c,[1,1,1],.25*Math.max(0,Math.sin(G.time*9+q.x*5))):q.c;
      dyn.box(null,x-h,y-h,z-h,x+h,y+h,z+h,c);}
  }
  function drawMagic(dyn,dynT,f){
    const t=f.t,s=f.s;
    if(t<.3){const k=t/.3,b=M.mul(M.tr(f.x,f.y,f.z),M.ry(f.yaw+Math.sin(t*40)*.05));
      const tc=f.kind==='eis'?[.8,.95,1]:RAIN[Math.floor(G.time*14)%RAIN.length];
      figure(dyn,b,s*(1+.06*k),mixCol(f.col,tc,.35+.5*k),0,-1.45,-1.35,f.face,1);return;}
    drawBits(dyn,dynT,f,.3);
    if(t<.55){const n=6;for(let i=0;i<n;i++){const a=i/n*6.283+t*6,r=.5*s+t*2,y=f.y+1.1*s;const e=.05;
      dynT.box(null,f.x+Math.cos(a)*r-e,y-e,f.z+Math.sin(a)*r-e,f.x+Math.cos(a)*r+e,y+e,f.z+Math.sin(a)*r+e,f.kind==='eis'?[.8,.95,1]:RAIN[i%RAIN.length],.9);}}
  }
  function drawBolt(dyn,dynT,f){
    const t=f.t,s=f.s;
    if(t<.22&&f.bolt){const al=1-t/.22;for(let i=0;i+1<f.bolt.length;i++){const a=f.bolt[i],b=f.bolt[i+1],n=Math.max(2,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])/.35));
      for(let j=0;j<n;j++){const k=j/n,x=a[0]+(b[0]-a[0])*k,y=a[1]+(b[1]-a[1])*k,z=a[2]+(b[2]-a[2])*k,e=.07,g=.2;dyn.box(null,x-e,y-e,z-e,x+e,y+e,z+e,[1,1,.75]);dynT.box(null,x-g,y-g,z-g,x+g,y+g,z+g,[1,.95,.35],.45*al);}}}
    if(t<.75){
      const k=clamp(t/.6,0,1),j=t<.65?.07*s:0,jx=(Math.random()-.5)*j,jz=(Math.random()-.5)*j;
      const b=M.mul(M.tr(f.x+jx,f.y+(Math.random()<.3?.05:0),f.z+jz),M.ry(f.yaw+(Math.random()-.5)*.25*(1-k*.5)));
      const arm=-2.6+(Math.random()-.5)*1.2;
      figure(dyn,b,s,mixCol(f.col,[.07,.07,.09],k),(Math.random()-.5)*.6,arm,-2.6+(Math.random()-.5)*1.2,f.face,1);
      const n=5;for(let i=0;i<n;i++){const x=f.x+(Math.random()-.5)*.9*s,y=f.y+Math.random()*2.1*s,z=f.z+(Math.random()-.5)*.9*s,e=.05+.03*Math.random();
        dynT.box(null,x-e,y-e,z-e,x+e,y+e,z+e,Math.random()<.5?[1,1,.5]:[.6,.9,1],.95);}
      return;}
    drawBits(dyn,dynT,f,.75);
    if(f.t<1.2){const x=f.x+(Math.random()-.5)*.8,z=f.z+(Math.random()-.5)*.8,y=f.y+.2,e=.05;dynT.box(null,x-e,y-e,z-e,x+e,y+e,z+e,[1,.95,.4],.9);}
  }
  function drawFire(dyn,dynT,f){
    const t=f.t,s=f.s,burnT=1;
    if(t<burnT){
      const k=t/burnT,sy=1-.75*ease(k),b=M.mul(M.mul(M.tr(f.x,f.y,f.z),M.ry(f.yaw)),scl(1-.25*k,sy,1-.25*k));
      figure(dyn,b,s,mixCol(f.col,[.13,.11,.1],clamp(k*1.3,0,1)),0,-1.45+k*.8,-1.35+k*.8,f.face,1);
      const n=14;for(let i=0;i<n;i++){const ph=(G.time*1.7+i/n)%1,a=i*2.4+f.seed,r=(.22+.17*Math.sin(i*3.1))*s;
        const x=f.x+Math.cos(a)*r,z=f.z+Math.sin(a)*r,y=f.y+(.1+ph*2.4*sy)*s,e=(.17-.12*ph)*s;
        dynT.box(null,x-e,y-e,z-e,x+e,y+e,z+e,FIRE[i%FIRE.length],.9);}
      return;}
    /* Asche-Häufchen mit Glut, das am Ende kleiner wird */
    const u=t-burnT,end=f.dur-burnT,fade=clamp((end-u)/.6,0,1),gr=ease(clamp(u/.25,0,1))*fade,s2=s*gr*1.3;
    if(s2<.01)return;
    const ash=[.42,.4,.4],ash2=[.3,.29,.3],y=f.y;
    dyn.box(null,f.x-.42*s2,y,f.z-.38*s2,f.x+.42*s2,y+.12*s2,f.z+.38*s2,ash2);
    dyn.box(null,f.x-.3*s2,y+.12*s2,f.z-.27*s2,f.x+.28*s2,y+.24*s2,f.z+.27*s2,ash);
    dyn.box(null,f.x-.16*s2,y+.24*s2,f.z-.15*s2,f.x+.15*s2,y+.34*s2,f.z+.14*s2,[.5,.48,.47]);
    for(let i=0;i<5;i++){const fl=.5+.5*Math.sin(G.time*(5+i)+i*2),x=f.x+(rnd(f,i)-.5)*.6*s2,z=f.z+(rnd(f,i+20)-.5)*.55*s2,yy=y+(.12+rnd(f,i+40)*.16)*s2,e=.045*s2+.01;
      dyn.box(null,x-e,yy-e,z-e,x+e,yy+e,z+e,mix([.55,.12,.05],[1,.6,.15],fl));}
    for(let i=0;i<3;i++){const ph=(G.time*.6+i/3)%1,yy=y+.4*s+ph*1.6,e=(.06+ph*.12)*s;   // dünner Rauch
      dynT.box(null,f.x-e+Math.sin(ph*6+i)*.1,yy-e,f.z-e,f.x+e+Math.sin(ph*6+i)*.1,yy+e,f.z+e,[.75,.75,.78],.35*(1-ph)*fade);}
  }
  HOOK.render.push((dyn,dynT)=>{
    for(const f of fx){try{
      if(f.kind==='schwert')drawFall(dyn,dynT,f,false);
      else if(f.kind==='bogen')drawFall(dyn,dynT,f,true);
      else if(f.kind==='magie'||f.kind==='eis')drawMagic(dyn,dynT,f);
      else if(f.kind==='blitz')drawBolt(dyn,dynT,f);
      else if(f.kind==='feuer')drawFire(dyn,dynT,f);
    }catch(e){err(e);f.t=f.dur;}}
  });

  /* ================= Für andere Mods und Tests ================= */
  G.shared.todfx={CFG,KINDS,get list(){return fx;},get count(){return count;},causeNow,
    get force(){return force;},set force(v){force=v||null;},
    /* führt fn aus und lässt Zombies, die dabei sterben, mit dieser Animation sterben */
    withCause(kind,fn){const o=force;force=kind;try{return fn();}finally{force=o;}},
    /* Test: Animation an einem Zombie zeigen, ohne ihn zu besiegen */
    play(kind,z){return start(kind,z);}};
});
